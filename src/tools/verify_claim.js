// verify_claim / check_facts: kiểm khẳng định bằng bằng chứng thật.
// Trạng thái: verified ("chắc chắn") / unverified ("chưa kiểm được") / contradicted ("mâu thuẫn").
// Không có bằng chứng thì KHÔNG được nói "chắc chắn".

import fs from "node:fs";
import path from "node:path";
import { norm, keyTokens, haystackHasAllTokens, clip, lineOfIndex } from "../lib/text.js";
import { runCommand, COMMAND_OFF } from "../lib/run.js";
import { safePath } from "../lib/safe_path.js";
import { webSearch, checkUrl, searchConfig } from "../lib/search.js";

export const STATUS_LABEL = {
  verified: "chắc chắn",
  unverified: "chưa kiểm được",
  contradicted: "mâu thuẫn"
};

const LIMITATIONS = [
  "Kết quả chỉ dựa trên bằng chứng đã kiểm được (file, lệnh, phép tính, link, web search nếu có cấu hình).",
  "Không tìm thấy bằng chứng không có nghĩa là khẳng định sai — khi đó trạng thái là 'chưa kiểm được'.",
  "Bằng chứng từ file/web chỉ xác nhận dữ kiện khóa (số, ngày, tên, link) xuất hiện trong nguồn, không thay thế việc đọc hiểu toàn bộ ngữ cảnh."
];

const SKIP_DIRS = new Set(["node_modules", ".git", "dist", "build", ".aicare", "coverage", ".next", ".cache", "vendor", "__pycache__"]);
const TEXT_EXT = new Set([
  ".md", ".txt", ".json", ".js", ".mjs", ".cjs", ".ts", ".tsx", ".jsx", ".html", ".css", ".csv", ".yml", ".yaml", ".toml",
  ".xml", ".svg", ".py", ".go", ".rs", ".java", ".c", ".h", ".cpp", ".sh", ".ini", ".cfg", ".env", ".sql", ".log", ".tsv"
]);

/** Đọc số kiểu Việt Nam/Anh: 1.200.000 = 1200000; 1,5 = 1.5; 15% = 15. */
export function parseVnNumber(raw) {
  let s = String(raw ?? "").replace(/\s/g, "");
  s = s.replace(/(vnd|đ|%)$/i, "");
  const hasDot = s.includes(".");
  const hasComma = s.includes(",");
  if (hasDot && hasComma) {
    if (s.lastIndexOf(",") > s.lastIndexOf(".")) s = s.replace(/\./g, "").replace(",", ".");
    else s = s.replace(/,/g, "");
  } else if (hasDot) {
    if (/^[1-9]\d{0,2}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  } else if (hasComma) {
    if (/^[1-9]\d{0,2}(,\d{3})+$/.test(s)) s = s.replace(/,/g, "");
    else s = s.replace(",", ".");
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

const NUM_SRC = "(\\d[\\d.,]*\\d|\\d)";
const EQ_RE = new RegExp(`${NUM_SRC}\\s*(\\+|-|−|×|\\*|/|x|X)\\s*${NUM_SRC}\\s*=\\s*${NUM_SRC}`, "g");

/** Tìm và tính lại các phép tính dạng "A + B = C" trong khẳng định. */
export function checkEquations(claim) {
  const found = [];
  for (const m of String(claim).matchAll(EQ_RE)) {
    const [, aRaw, opRaw, bRaw, cRaw] = m;
    const a = parseVnNumber(aRaw);
    const b = parseVnNumber(bRaw);
    const c = parseVnNumber(cRaw);
    if (a === null || b === null || c === null) continue;
    const op = opRaw === "−" ? "-" : opRaw === "x" || opRaw === "X" ? "*" : opRaw;
    let real;
    if (op === "+") real = a + b;
    else if (op === "-") real = a - b;
    else if (op === "*") real = a * b;
    else if (op === "/") {
      if (b === 0) continue;
      real = a / b;
    }
    const ok = Math.abs(real - c) <= Math.max(1e-9, Math.abs(c) * 1e-9);
    found.push({ expression: m[0].trim(), a, op, b, stated: c, computed: real, ok });
  }
  return found;
}

function makeAccumulator() {
  const evidence = [];
  const notes = [];
  const state = { contradicted: false, verified: false };
  const add = (status, ev) => {
    evidence.push({ status, status_label: STATUS_LABEL[status], ...ev });
    if (status === "contradicted") state.contradicted = true;
    if (status === "verified") state.verified = true;
  };
  return { evidence, notes, state, add };
}

function findLineFor(content, needleNorm) {
  const lines = content.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    if (norm(lines[i]).includes(needleNorm)) return i + 1;
  }
  return null;
}

function readTextFile(abs) {
  const st = fs.statSync(abs);
  if (!st.isFile()) return null;
  if (st.size > 2 * 1024 * 1024) return null;
  return fs.readFileSync(abs, "utf8").replace(/^\uFEFF/, "");
}

function checkFileContent(content, relPath, tokens, acc) {
  const hay = norm(content);
  const found = [];
  const missing = [];
  for (const t of tokens) {
    const variant = t.variants.find((v) => hay.includes(v));
    if (variant) {
      const line = findLineFor(content, variant);
      found.push({ token: t.raw, line });
    } else {
      missing.push(t.raw);
    }
  }
  if (tokens.length && !missing.length) {
    acc.add("verified", {
      type: "file",
      source: relPath,
      citations: found.map((f) => `${relPath}:${f.line ?? "?"}`),
      lines: found.map((f) => f.line),
      matched_tokens: found.map((f) => f.token),
      note: "Tất cả dữ kiện khóa của khẳng định đều có trong file này."
    });
  } else if (found.length) {
    acc.add("unverified", {
      type: "file",
      source: relPath,
      citations: found.map((f) => `${relPath}:${f.line ?? "?"}`),
      matched_tokens: found.map((f) => f.token),
      missing_tokens: missing,
      note: "Chỉ tìm thấy một phần dữ kiện khóa; chưa đủ để khẳng định."
    });
  } else {
    acc.add("unverified", { type: "file", source: relPath, note: "Không tìm thấy dữ kiện khóa nào trong file." });
  }
}

async function handleFileCheck(check, claimText, cwd, env, acc) {
  const rel = check.path;
  if (!rel || typeof rel !== "string") {
    acc.add("unverified", { type: "file", note: "Thiếu đường dẫn file trong checks." });
    return;
  }
  let content;
  try {
    content = readTextFile(safePath(cwd, rel, env));
  } catch (e) {
    acc.add("unverified", { type: "file", source: rel, note: `Không đọc được file: ${e.code === "OUTSIDE_PROJECT" ? e.message : e.code || e.message}` });
    return;
  }
  if (content === null) {
    acc.add("unverified", { type: "file", source: rel, note: "File không tồn tại hoặc quá lớn/không phải file chữ." });
    return;
  }
  if (check.pattern) {
    let re;
    try {
      re = new RegExp(check.pattern, check.flags || "i");
    } catch (e) {
      acc.add("unverified", { type: "file", source: rel, note: `Regex không hợp lệ: ${e.message}` });
      return;
    }
    const m = re.exec(content);
    if (m) {
      const line = lineOfIndex(content, m.index);
      acc.add("verified", { type: "file", source: rel, citation: `${rel}:${line}`, line, match: clip(m[0], 160), note: `Khớp mẫu /${check.pattern}/.` });
    } else {
      acc.add("contradicted", { type: "file", source: rel, note: `File không khớp mẫu /${check.pattern}/.` });
    }
    return;
  }
  if (typeof check.contains === "string" && check.contains.trim()) {
    const needle = norm(check.contains);
    if (norm(content).includes(needle)) {
      const line = findLineFor(content, needle);
      acc.add("verified", { type: "file", source: rel, citation: `${rel}:${line ?? "?"}`, line, note: `File có chứa "${clip(check.contains, 80)}".` });
    } else {
      acc.add("contradicted", { type: "file", source: rel, note: `File KHÔNG chứa "${clip(check.contains, 80)}".` });
    }
    return;
  }
  const tokens = keyTokens(check.expect || claimText).filter((t) => t.kind !== "url");
  if (!tokens.length) {
    acc.add("verified", { type: "file", source: rel, note: "File tồn tại và đọc được (không có dữ kiện khóa để đối chiếu thêm)." });
    return;
  }
  checkFileContent(content, rel, tokens, acc);
}

async function handleCommandCheck(check, cwd, env, acc, allowCommand) {
  if (allowCommand === false) {
    acc.add("unverified", { type: "command", note: COMMAND_OFF });
    return;
  }
  const cmd = check.command;
  if (!cmd || (Array.isArray(cmd) && !cmd.length)) {
    acc.add("unverified", { type: "command", note: "Thiếu lệnh trong checks." });
    return;
  }
  const res = await runCommand(cmd, {
    cwd: check.cwd ? path.resolve(cwd, check.cwd) : cwd,
    timeoutMs: Number(check.timeout_ms) > 0 ? Number(check.timeout_ms) : 60000,
    env
  });
  const expect = Number.isInteger(check.expectExitCode) ? check.expectExitCode : Number.isInteger(check.expect_exit_code) ? check.expect_exit_code : 0;
  let pass = res.exit_code === expect && !res.timed_out;
  let failReason = "";
  if (!pass) failReason = res.timed_out ? "hết thời gian" : `mã thoát ${res.exit_code} (mong đợi ${expect})`;
  else if (check.expectOutput && !res.output.includes(check.expectOutput)) {
    pass = false;
    failReason = `đầu ra không chứa "${clip(check.expectOutput, 60)}"`;
  } else if (check.expect_output && !res.output.includes(check.expect_output)) {
    pass = false;
    failReason = `đầu ra không chứa "${clip(check.expect_output, 60)}"`;
  }
  const ev = {
    type: "command",
    command: Array.isArray(cmd) ? cmd.join(" ") : String(cmd),
    exit_code: res.exit_code,
    timed_out: res.timed_out,
    output_tail: clip(res.output_tail || res.output || "", 1200)
  };
  if (pass) acc.add("verified", { ...ev, note: "Lệnh kiểm chạy đúng mong đợi." });
  else acc.add("contradicted", { ...ev, note: `Lệnh kiểm thất bại: ${failReason}.` });
}

async function handleUrlCheck(url, ctx, acc) {
  const res = await checkUrl(url, { fetchImpl: ctx.fetchImpl, timeoutMs: ctx.timeoutMs || 8000 });
  if (res.status && res.ok) {
    acc.add("verified", { type: "url", url, status: res.status, final_url: res.final_url, note: "Link truy cập được." });
  } else if (res.status) {
    acc.add("contradicted", { type: "url", url, status: res.status, note: `Link trả về mã ${res.status}.` });
  } else {
    acc.add("unverified", { type: "url", url, note: `Không truy cập được link: ${res.error || "lỗi mạng"}.` });
  }
}

async function handleSearchCheck(query, claimText, ctx, acc, opts = {}) {
  const env = ctx.env || process.env;
  if (!searchConfig(env)) {
    acc.add("unverified", { type: "search", query, note: "Chưa cấu hình web search (AICARE_SEARCH_*)." });
    return;
  }
  const res = await webSearch(query, { env, fetchImpl: ctx.fetchImpl, timeoutMs: ctx.timeoutMs || 8000 });
  if (!res.ok) {
    acc.add("unverified", { type: "search", query, engine: res.engine, note: `Web search lỗi: ${res.error}` });
    return;
  }
  const results = res.results || [];
  const tokens = keyTokens(claimText);
  if (!results.length) {
    acc.add("unverified", { type: "search", query, engine: res.engine, note: "Web search không trả về kết quả." });
    return;
  }
  const refs = results.slice(0, 3).map((r) => ({ title: r.title, url: r.url, snippet: clip(r.snippet, 240) }));
  if (!tokens.length) {
    acc.add("unverified", { type: "search", query, engine: res.engine, references: refs, note: "Có kết quả nhưng khẳng định không có dữ kiện khóa để đối chiếu; cần người đọc." });
    return;
  }
  const hit = results.find((r) => haystackHasAllTokens(norm(r.title + " " + r.snippet), tokens));
  if (hit) {
    acc.add("verified", {
      type: "search",
      query,
      engine: res.engine,
      url: hit.url,
      title: hit.title,
      citation: `${hit.title} — ${hit.url}`,
      snippet: clip(hit.snippet, 400),
      matched_tokens: tokens.map((t) => t.raw),
      note: opts.auto ? "Tự động tìm trên web và thấy nguồn chứa đủ dữ kiện khóa." : "Nguồn tìm được chứa đủ dữ kiện khóa."
    });
  } else {
    acc.add("unverified", {
      type: "search",
      query,
      engine: res.engine,
      references: refs,
      note: "Không kết quả nào chứa đủ dữ kiện khóa của khẳng định. Các link chỉ để tham khảo, chưa đủ để khẳng định."
    });
  }
}

/** Quét file trong thư mục làm việc để tìm nơi chứa đủ dữ kiện khóa. */
export function scanWorkspace(cwd, tokens, files, env = process.env) {
  const want = tokens.map((t) => norm(t.raw));
  const targets = [];
  const limit = 400;
  if (Array.isArray(files) && files.length) {
    for (const f of files) {
      if (typeof f !== "string") continue;
      try {
        targets.push(safePath(cwd, f, env));
      } catch {
        /* ngoài dự án: bỏ qua */
      }
    }
  } else {
    const stack = [cwd];
    while (stack.length && targets.length < limit) {
      const dir = stack.pop();
      let entries = [];
      try {
        entries = fs.readdirSync(dir, { withFileTypes: true });
      } catch {
        continue;
      }
      for (const ent of entries) {
        if (targets.length >= limit) break;
        const abs = path.join(dir, ent.name);
        if (ent.isDirectory()) {
          if (!SKIP_DIRS.has(ent.name)) stack.push(abs);
        } else if (ent.isFile()) {
          const ext = path.extname(ent.name).toLowerCase();
          if (ext === ".md" || ext === ".txt" || ext === ".json" || TEXT_EXT.has(ext) || ext === "") {
            try {
              if (fs.statSync(abs).size <= 512 * 1024) targets.push(abs);
            } catch {
              /* bỏ qua */
            }
          }
        }
      }
    }
  }
  const matches = [];
  for (const abs of targets) {
    let content;
    try {
      content = readTextFile(abs);
    } catch {
      continue;
    }
    if (content === null || content.includes("\u0000")) continue;
    const hay = norm(content);
    if (want.every((w) => hay.includes(w))) {
      const rel = path.relative(cwd, abs) || path.basename(abs);
      matches.push({ file: rel, lines: want.map((w) => findLineFor(content, w)) });
      if (matches.length >= 3) break;
    }
  }
  return matches;
}

function normalizeClaim(input) {
  if (typeof input === "string") return { text: input };
  if (input && typeof input === "object") {
    const text = input.text ?? input.claim ?? input.khang_dinh ?? "";
    return { ...input, text: typeof text === "string" ? text : String(text ?? "") };
  }
  return { text: "" };
}

/**
 * @param {{text?: string, claim?: string, checks?: Array, files?: string[], path?: string, query?: string}} rawClaim
 * @param {{cwd?: string, env?: object, fetchImpl?: Function, timeoutMs?: number}} ctx
 */
export async function verifyClaim(rawClaim, ctx = {}) {
  const cwd = ctx.cwd || process.cwd();
  const env = ctx.env || process.env;
  const claim = normalizeClaim(rawClaim);
  const text = claim.text.trim();
  const acc = makeAccumulator();

  if (!text) {
    return {
      tool: "verify_claim",
      claim: "",
      status: "unverified",
      status_label: STATUS_LABEL.unverified,
      evidence: [],
      notes: ["Khẳng định rỗng, không có gì để kiểm."],
      limitations: LIMITATIONS,
      advice: "Hãy đưa vào một khẳng định cụ thể cần kiểm."
    };
  }

  // 1) Phép tính trong khẳng định.
  const equations = checkEquations(text);
  for (const eq of equations) {
    if (eq.ok) {
      acc.add("verified", {
        type: "math",
        expression: eq.expression,
        computed: eq.computed,
        note: `Tính lại: ${eq.a} ${eq.op} ${eq.b} = ${eq.computed}. Khớp với khẳng định.`
      });
    } else {
      acc.add("contradicted", {
        type: "math",
        expression: eq.expression,
        stated: eq.stated,
        computed: eq.computed,
        note: `Tính lại: ${eq.a} ${eq.op} ${eq.b} = ${eq.computed}, nhưng khẳng định ghi ${eq.stated}.`
      });
    }
  }
  if (acc.state.contradicted) {
    return finish(text, acc, cwd);
  }

  // 2) Các kiểm tra người gọi chỉ định.
  const explicitChecks = Array.isArray(claim.checks) ? claim.checks : [];
  let explicitFile = false;
  let explicitSearch = false;
  for (const chk of explicitChecks) {
    if (!chk || typeof chk !== "object") continue;
    const type = chk.type || (chk.command ? "command" : chk.path ? "file" : chk.url ? "url" : chk.query ? "search" : "");
    if (type === "file") {
      explicitFile = true;
      await handleFileCheck(chk, chk.expect || text, cwd, env, acc);
    } else if (type === "command") {
      await handleCommandCheck(chk, cwd, env, acc, ctx.allowCommand);
    } else if (type === "url") {
      await handleUrlCheck(chk.url, ctx, acc);
    } else if (type === "search") {
      explicitSearch = true;
      await handleSearchCheck(chk.query || text, text, ctx, acc);
    } else {
      acc.add("unverified", { type: String(type || "khong_ro"), note: "Loại kiểm tra không hỗ trợ (hỗ trợ: file, command, url, search)." });
    }
  }

  // 3) Link trong khẳng định: kiểm tra link có truy cập được không.
  const urls = [...new Set((text.match(/https?:\/\/[^\s"'<>)\]]+/g) || []).map((u) => u.replace(/[.,;:]+$/, "")))];
  const urlFromExplicit = new Set(explicitChecks.filter((c) => c && c.type === "url").map((c) => c.url));
  for (const u of urls) {
    if (!urlFromExplicit.has(u)) await handleUrlCheck(u, ctx, acc);
  }

  // 4) Đọc file trong thư mục làm việc (nếu chưa có kiểm tra file chỉ định).
  const tokensForFiles = keyTokens(text).filter((t) => t.kind !== "url");
  const files = claim.files || claim.path || [];
  if (!explicitFile && !acc.state.verified && tokensForFiles.length && !acc.state.contradicted) {
    const explicitFiles = typeof files === "string" ? [files] : Array.isArray(files) ? files : [];
    const matches = scanWorkspace(cwd, tokensForFiles, explicitFiles, env);
    if (matches.length) {
      acc.add("verified", {
        type: "file",
        source: matches[0].file,
        citations: matches[0].lines.map((l) => `${matches[0].file}:${l ?? "?"}`),
        lines: matches[0].lines,
        other_files: matches.slice(1).map((m) => m.file),
        matched_tokens: tokensForFiles.map((t) => t.raw),
        note: "Tìm thấy đủ dữ kiện khóa trong file của thư mục làm việc (quét tự động)."
      });
    } else {
      acc.notes.push("Không tìm thấy dữ kiện khóa trong file của thư mục làm việc.");
    }
  }

  // 5) Web search tự động nếu đã cấu hình và chưa có kết luận.
  if (!explicitSearch && !acc.state.verified && !acc.state.contradicted && searchConfig(env)) {
    const needSearch = claim.query || tokensForFiles.length;
    if (needSearch) {
      await handleSearchCheck(claim.query || clip(text, 200), text, ctx, acc, { auto: true });
    }
  }

  return finish(text, acc, cwd);
}

function finish(text, acc, cwd) {
  const status = acc.state.contradicted ? "contradicted" : acc.state.verified ? "verified" : "unverified";
  let advice;
  if (status === "verified") advice = "Được phép trình bày, nhưng phải kèm nguồn/trích dẫn trong evidence (file:dòng, kết quả lệnh, link...).";
  else if (status === "contradicted") advice = "KHÔNG được trình bày như hiện tại. Sửa lại theo bằng chứng trong evidence hoặc bỏ khẳng định.";
  else advice = "Chưa kiểm được. Phải nói rõ là chưa kiểm được hoặc bỏ khẳng định; không được khẳng định chắc nịch.";
  return {
    tool: "verify_claim",
    claim: text,
    status,
    status_label: STATUS_LABEL[status],
    evidence: acc.evidence,
    notes: acc.notes,
    cwd: cwd ? path.basename(cwd) : undefined,
    limitations: LIMITATIONS,
    advice
  };
}

/** check_facts: kiểm nhiều khẳng định cùng lúc. */
export async function checkFacts(params = {}, ctx = {}) {
  const cwd = ctx.cwd || process.cwd();
  const raw = Array.isArray(params.claims) ? params.claims : [];
  if (!raw.length) {
    return {
      tool: "check_facts",
      total: 0,
      counts: { verified: 0, unverified: 0, contradicted: 0 },
      results: [],
      message: "Danh sách 'claims' rỗng. Hãy đưa vào ít nhất một khẳng định."
    };
  }
  const results = [];
  for (const item of raw) {
    const claim = typeof item === "string" ? { text: item, files: params.files, checks: params.checks } : item;
    const needsMerge = claim && typeof claim === "object";
    const merged = needsMerge
      ? { ...claim, files: claim.files ?? params.files, checks: claim.checks ?? params.checks }
      : claim;
    results.push(await verifyClaim(merged, ctx));
  }
  const counts = { verified: 0, unverified: 0, contradicted: 0 };
  for (const r of results) counts[r.status]++;
  return {
    tool: "check_facts",
    total: results.length,
    counts,
    summary: `chắc chắn: ${counts.verified}, chưa kiểm được: ${counts.unverified}, mâu thuẫn: ${counts.contradicted}`,
    results,
    limitations: LIMITATIONS
  };
}
