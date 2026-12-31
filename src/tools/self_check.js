// self_check: bảng kiểm trước khi báo xong. Phải có bằng chứng mới được nói xong việc.

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { runCommand, COMMAND_OFF } from "../lib/run.js";
import { safePath } from "../lib/safe_path.js";
import { loadState } from "../lib/state.js";
import { tokenize, overlapCount, clip } from "../lib/text.js";

function checkTokens(check) {
  return tokenize([check.name || "", check.covers || ""].join(" "));
}

function mapsToRequirement(check, reqTokens, index1) {
  const covers = check.covers;
  if (typeof covers === "number") return covers === index1;
  const need = reqTokens.length <= 2 ? 1 : Math.ceil(reqTokens.length * 0.5);
  if (typeof covers === "string" && covers.trim()) {
    const ct = tokenize(covers);
    if (!ct.length) return false;
    return overlapCount(reqTokens, ct) >= need;
  }
  const ct = checkTokens(check);
  return overlapCount(reqTokens, ct) >= need;
}

// Lệnh luôn thành công, không kiểm được gì: không tính là bằng chứng máy.
const EMPTY_COMMAND_RE = /^\s*(true|:|echo\b[^&|;]*|exit(\s+0)?|cd\b[^&|;]*|ver)\s*$/i;

async function runCheck(raw, idx, cwd, env, allowCommand) {
  const c = raw && typeof raw === "object" ? raw : {};
  let type = c.type;
  if (!type) type = c.command ? "command" : c.path ? "file" : "manual";
  const name =
    String(c.name ?? "").trim() ||
    (type === "command" ? `${Array.isArray(c.command) ? c.command.join(" ") : c.command}` : type === "file" ? `file: ${c.path}` : `mục ${idx + 1}`);
  const out = { index: idx + 1, name, type, covers: c.covers };

  if (type === "command") {
    if (!c.command || (Array.isArray(c.command) && !c.command.length)) {
      return { ...out, status: "không đạt", evidence: "Thiếu lệnh.", output_tail: "" };
    }
    if (allowCommand === false) return { ...out, status: "không đạt", evidence: COMMAND_OFF, output_tail: "" };
    const flat = Array.isArray(c.command) ? c.command.join(" ") : String(c.command);
    out.machine = !EMPTY_COMMAND_RE.test(flat);
    const res = await runCommand(c.command, {
      cwd: c.cwd ? path.resolve(cwd, c.cwd) : cwd,
      timeoutMs: Number(c.timeout_ms) > 0 ? Number(c.timeout_ms) : 120000,
      env
    });
    const expect = Number.isInteger(c.expectExitCode) ? c.expectExitCode : Number.isInteger(c.expect_exit_code) ? c.expect_exit_code : 0;
    let pass = res.exit_code === expect && !res.timed_out;
    let why = "";
    if (!pass) why = res.timed_out ? "hết thời gian" : `mã thoát ${res.exit_code}, mong đợi ${expect}`;
    const expectOut = c.expectOutput ?? c.expect_output;
    if (pass && expectOut && !res.output.includes(expectOut)) {
      pass = false;
      why = `đầu ra không chứa "${clip(expectOut, 60)}"`;
    }
    return {
      ...out,
      status: pass ? "đạt" : "không đạt",
      evidence: pass ? `lệnh \`${out.name}\` thoát mã ${res.exit_code}` : `lệnh \`${out.name}\` thất bại: ${why}`,
      exit_code: res.exit_code,
      output_tail: clip(res.output_tail || "", 800)
    };
  }

  if (type === "file") {
    if (!c.path) return { ...out, status: "không đạt", evidence: "Thiếu đường dẫn file." };
    out.machine = true;
    let abs;
    let content;
    try {
      abs = safePath(cwd, c.path, env);
      const st = fs.statSync(abs);
      if (!st.isFile()) throw new Error("không phải file");
      if (st.size > 2 * 1024 * 1024) throw new Error("file quá lớn");
      content = fs.readFileSync(abs, "utf8");
    } catch (e) {
      return { ...out, status: "không đạt", evidence: `không đọc được ${c.path}: ${e.code === "OUTSIDE_PROJECT" ? e.message : e.code || e.message}` };
    }
    if (typeof c.contains === "string" && c.contains) {
      const line = content.split(/\r?\n/).findIndex((l) => l.includes(c.contains));
      return line >= 0
        ? { ...out, status: "đạt", evidence: `${c.path}:${line + 1} có chứa "${clip(c.contains, 60)}"` }
        : { ...out, status: "không đạt", evidence: `${c.path} không chứa "${clip(c.contains, 60)}"` };
    }
    if (c.pattern) {
      let re;
      try {
        re = new RegExp(c.pattern, c.flags || "i");
      } catch (e) {
        return { ...out, status: "không đạt", evidence: `regex không hợp lệ: ${e.message}` };
      }
      const m = re.exec(content);
      return m
        ? { ...out, status: "đạt", evidence: `${c.path} khớp /${c.pattern}/` }
        : { ...out, status: "không đạt", evidence: `${c.path} không khớp /${c.pattern}/` };
    }
    return { ...out, status: "đạt", evidence: `${c.path} tồn tại (${fs.statSync(abs).size} byte)` };
  }

  if (type === "manual") {
    const ev = String(c.evidence ?? "").trim();
    if (!ev) return { ...out, status: "thiếu bằng chứng", evidence: "Mục tự đánh giá phải ghi rõ bằng chứng (tên file, kết quả, trích dẫn)." };
    if (c.passed === true) return { ...out, status: "đạt", evidence: clip(ev, 400) };
    if (c.passed === false) return { ...out, status: "không đạt", evidence: clip(ev, 400) };
    return { ...out, status: "thiếu bằng chứng", evidence: "Thiếu 'passed' (true/false)." };
  }

  return { ...out, status: "không đạt", evidence: `Loại kiểm tra không hỗ trợ: ${type} (hỗ trợ: command, file, manual).` };
}

async function gitDiffInfo(cwd, env) {
  const stat = await runCommand(["git", "diff", "--stat"], { cwd, env, timeoutMs: 15000 });
  if (stat.exit_code !== 0) {
    return { available: false, note: "Không đọc được git diff (có thể không phải repo git hoặc chưa có git)." };
  }
  const status = await runCommand(["git", "status", "--short"], { cwd, env, timeoutMs: 15000 });
  const cached = await runCommand(["git", "diff", "--cached", "--stat"], { cwd, env, timeoutMs: 15000 });
  const changed = (status.output || "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  return {
    available: true,
    changed_files: changed,
    diff_stat: (stat.output || "").trim(),
    staged_diff_stat: (cached.output || "").trim(),
    excerpt: clip([(stat.output || "").trim(), (cached.output || "").trim(), (status.output || "").trim()].filter(Boolean).join("\n"), 1500),
    note: "Hãy đọc lại excerpt (và tự xem diff đầy đủ nếu cần) để chắc không sửa nhầm thứ ngoài yêu cầu."
  };
}

function esc(s) {
  return String(s ?? "").replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
}

export async function selfCheck(params = {}, ctx = {}) {
  const cwd = ctx.cwd || process.cwd();
  const env = ctx.env || process.env;
  const warnings = [];
  const items = [];
  const checksRaw = Array.isArray(params.checks) ? params.checks : [];
  const requirements = [];
  let stateSteps = [];

  if (params.load_state !== false) {
    try {
      const { exists, state } = loadState(cwd);
      if (exists) {
        for (const c of state.criteria || []) {
          if (typeof c === "string" && c.trim()) requirements.push({ text: c.trim(), from: "state" });
        }
        stateSteps = state.steps || [];
      } else {
        warnings.push("Chưa có .aicare/state.json. Không có điều kiện hoàn thành từ sổ việc; chỉ kiểm các mục được truyền vào.");
      }
    } catch (e) {
      warnings.push(`Không đọc được sổ việc: ${e.message}`);
    }
  }
  if (Array.isArray(params.requirements)) {
    for (const r of params.requirements) {
      if (typeof r === "string" && r.trim() && !requirements.some((x) => x.text === r.trim())) {
        requirements.push({ text: r.trim(), from: "input" });
      }
    }
  }

  const checks = [];
  for (let i = 0; i < checksRaw.length; i++) {
    checks.push(await runCheck(checksRaw[i], i, cwd, env, ctx.allowCommand));
  }

  // Đối chiếu từng yêu cầu với bằng chứng.
  requirements.forEach((req, i) => {
    const reqTokens = tokenize(req.text);
    const mapped = checks.filter((c) => mapsToRequirement(c, reqTokens, i + 1));
    const passing = mapped.filter((c) => c.status === "đạt" && c.evidence);
    if (passing.length) {
      items.push({ kind: "requirement", requirement: req.text, from: req.from, status: "đạt", evidence: passing.map((c) => c.evidence).join("; ") });
    } else if (mapped.length) {
      items.push({ kind: "requirement", requirement: req.text, from: req.from, status: "không đạt", evidence: mapped.map((c) => `${c.name}: ${c.evidence}`).join("; ") });
    } else {
      items.push({ kind: "requirement", requirement: req.text, from: req.from, status: "thiếu bằng chứng", evidence: "Không có lệnh kiểm / bằng chứng nào khớp với yêu cầu này." });
    }
  });

  // Bước trong sổ việc đã đánh dấu xong phải có bằng chứng.
  for (const s of stateSteps) {
    if (s.status === "done" && !(s.evidence && String(s.evidence).trim())) {
      items.push({ kind: "step", requirement: `Bước ${s.id} đã xong: ${s.title}`, from: "state", status: "thiếu bằng chứng", evidence: "Bước đã đánh dấu xong nhưng chưa ghi bằng chứng." });
    }
  }

  // Mục kiểm không gắn với yêu cầu nào vẫn phải đạt.
  const reqTokenSets = requirements.map((r) => tokenize(r.text));
  checks.forEach((c) => {
    const mappedAny = reqTokenSets.some((rt, i) => mapsToRequirement(c, rt, i + 1));
    if (!mappedAny) {
      items.push({ kind: "check", requirement: c.name, from: "check", status: c.status, evidence: c.evidence });
    }
  });

  let diff = null;
  if (params.include_diff !== false) {
    diff = await gitDiffInfo(cwd, env);
  }

  const hasSomething = requirements.length > 0 || checks.length > 0;
  const allItemsPass = items.length > 0 && items.every((it) => it.status === "đạt");
  const allChecksPass = checks.every((c) => c.status === "đạt");
  const can_finish = hasSomething && allItemsPass && allChecksPass;

  // Mục "manual" chỉ là AI tự khai: hook không coi đó là đã kiểm.
  const machine_checked = checks.some((c) => c.machine === true && c.status === "đạt");
  if (can_finish && !machine_checked) warnings.push("Chỉ có mục tự khai, chưa có lệnh kiểm hay file nào chứng minh. Phải nói rõ là tự đánh giá.");

  if (!hasSomething) warnings.push("Không có điều kiện hoàn thành hay mục kiểm nào. Chưa đủ căn cứ để nói xong việc.");
  if (items.some((it) => it.status === "thiếu bằng chứng")) warnings.push("Có mục thiếu bằng chứng. Bổ sung bằng chứng hoặc nói rõ là chưa kiểm.");
  if (items.some((it) => it.status === "không đạt")) warnings.push("Có mục không đạt. Sửa trước khi báo xong.");
  if (checks.length === 0 && requirements.length > 0) warnings.push("Không có lệnh kiểm hay bằng chứng nào được truyền vào.");

  const lines = ["| # | Yêu cầu / mục kiểm | Trạng thái | Bằng chứng |", "|---|---|---|---|"];
  items.forEach((it, i) => lines.push(`| ${i + 1} | ${esc(it.requirement)} | ${it.status} | ${esc(it.evidence)} |`));
  const table = lines.join("\n");

  const overall = can_finish ? "đạt" : "không đạt";
  const summary = can_finish
    ? "ĐẠT: mọi yêu cầu và mục kiểm đều có bằng chứng đạt. Được phép báo xong, kèm bằng chứng." + (machine_checked ? "" : " Lưu ý: chỉ là tự khai, chưa có máy kiểm.")
    : "KHÔNG ĐẠT: chưa đủ bằng chứng hoặc còn mục không đạt. Không được nói xong việc.";

  return {
    tool: "self_check",
    overall,
    can_finish,
    evidence_level: machine_checked ? "may_kiem" : "tu_khai",
    ticket: `ve-${crypto.randomBytes(8).toString("hex")}`,
    summary,
    table,
    items,
    checks,
    diff,
    warnings,
    rule: "Chỉ được báo xong khi overall = 'đạt'. Khi báo xong, trích bằng chứng cụ thể (kết quả lệnh, tên file, số test)."
  };
}
