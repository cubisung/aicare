import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { detectApps, registerMcp, removeMcp, hasMcp, selfTest, runSetup, removeSetup } from "../src/setup/index.js";
import { runCli } from "../src/cli.js";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const POSTINSTALL = path.join(ROOT, "scripts", "postinstall.js");

function tmpDir(prefix = "aicare-setup-") {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function runPostinstall(home, extraEnv = {}) {
  const env = { PATH: process.env.PATH, AICARE_HOME: home, HOME: home, USERPROFILE: home, ...extraEnv };
  return spawnSync(process.execPath, [POSTINSTALL], { env, encoding: "utf8" });
}

function collectIo() {
  const io = { out: "", err: "" };
  return { io, stdout: { write: (s) => (io.out += s) }, stderr: { write: (s) => (io.err += s) } };
}

/** Dựng thư mục người dùng giả có cấu hình mẫu của cả 4 ứng dụng. */
function fakeHomeWithAllApps() {
  const home = tmpDir();
  fs.mkdirSync(path.join(home, ".claude"), { recursive: true });
  fs.writeFileSync(
    path.join(home, ".claude", "settings.json"),
    JSON.stringify({ model: "opus", hooks: { Stop: [{ hooks: [{ type: "command", command: "echo hook-cua-toi" }] }] } }, null, 2)
  );
  fs.writeFileSync(path.join(home, ".claude", "CLAUDE.md"), "# CLAUDE.md của tôi\n\nNội dung có sẵn.\n");
  fs.writeFileSync(
    path.join(home, ".claude.json"),
    JSON.stringify({ numStartups: 7, mcpServers: { khac: { command: "x", args: [] } } }, null, 2)
  );

  fs.mkdirSync(path.join(home, ".cursor"), { recursive: true });
  fs.writeFileSync(
    path.join(home, ".cursor", "hooks.json"),
    JSON.stringify({ version: 1, hooks: { stop: [{ command: "./cua-toi.sh" }] } }, null, 2)
  );
  fs.writeFileSync(path.join(home, ".cursor", "mcp.json"), JSON.stringify({ mcpServers: { khac: { command: "y" } } }, null, 2));

  fs.mkdirSync(path.join(home, ".codex"), { recursive: true });
  fs.writeFileSync(
    path.join(home, ".codex", "config.toml"),
    'model = "gpt-5"\n\n[mcp_servers.khac]\ncommand = "z"\n'
  );
  fs.writeFileSync(path.join(home, ".codex", "AGENTS.md"), "# AGENTS của tôi\n\nGiữ nguyên dòng này.\n");

  fs.mkdirSync(path.join(home, ".gemini", "config"), { recursive: true });
  fs.writeFileSync(
    path.join(home, ".gemini", "config", "mcp_config.json"),
    JSON.stringify({ mcpServers: { khac: { command: "w" } } }, null, 2)
  );
  fs.writeFileSync(path.join(home, ".gemini", "config", "rules-other.md"), "quy tắc khác\n");
  return home;
}

test("detectApps: phát hiện đúng ứng dụng theo thư mục cấu hình, không nhầm ứng dụng chưa cài", () => {
  const empty = tmpDir();
  const none = detectApps({ homeDir: empty });
  assert.equal(Object.values(none).every((x) => !x.detected), true);

  const home = fakeHomeWithAllApps();
  const all = detectApps({ homeDir: home });
  for (const id of ["claude", "cursor", "codex", "antigravity"]) {
    assert.equal(all[id].detected, true, `${id} phải được phát hiện`);
    assert.ok(all[id].evidence.startsWith(home));
  }

  const onlyCursor = tmpDir();
  fs.mkdirSync(path.join(onlyCursor, ".cursor"));
  const some = detectApps({ homeDir: onlyCursor });
  assert.equal(some.cursor.detected, true);
  assert.equal(some.claude.detected, false);
  assert.equal(some.codex.detected, false);
  assert.equal(some.antigravity.detected, false);
});

test("postinstall: tự cài hook + quy tắc + MCP cho ứng dụng có trên máy, không ghi đè cấu hình khác", () => {
  const home = fakeHomeWithAllApps();
  const r = runPostinstall(home);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /aicare: đã bảo vệ Claude Code, Cursor, Codex, Antigravity/);
  assert.match(r.stdout, /chưa bảo vệ/);
  assert.match(r.stdout, /tự kiểm 8\/8 đạt/);
  assert.match(r.stdout, /Không cần khóa API/);

  // Claude Code: giữ model + hook lạ, thêm hook aicare; giữ CLAUDE.md cũ, thêm khối quy tắc.
  const settings = JSON.parse(fs.readFileSync(path.join(home, ".claude", "settings.json"), "utf8"));
  assert.equal(settings.model, "opus");
  assert.equal(settings.hooks.Stop.length, 2);
  assert.ok(settings.hooks.Stop.some((e) => e.hooks?.some((h) => h.command === "echo hook-cua-toi")));
  assert.ok(settings.hooks.Stop.some((e) => e.hooks?.some((h) => /bin[\\/]aicare\.js"? hook stop/.test(h.command))));
  const claudeMd = fs.readFileSync(path.join(home, ".claude", "CLAUDE.md"), "utf8");
  assert.match(claudeMd, /Nội dung có sẵn/);
  assert.match(claudeMd, /BẮT BUỘC dùng công cụ aicare/);
  assert.ok(fs.existsSync(path.join(home, ".claude", "CLAUDE.md")));

  // ~/.claude.json: giữ dữ liệu cũ + MCP lạ, thêm mcpServers.aicare.
  const claudeJson = JSON.parse(fs.readFileSync(path.join(home, ".claude.json"), "utf8"));
  assert.equal(claudeJson.numStartups, 7);
  assert.equal(claudeJson.mcpServers.khac.command, "x");
  assert.deepEqual(claudeJson.mcpServers.aicare.args, [path.join(ROOT, "bin", "aicare.js"), "serve"]);

  // Cursor: giữ hook lạ, thêm stop hook; giữ MCP lạ, thêm aicare; có rules.
  const cursorHooks = JSON.parse(fs.readFileSync(path.join(home, ".cursor", "hooks.json"), "utf8"));
  assert.equal(cursorHooks.version, 1);
  assert.equal(cursorHooks.hooks.stop.length, 2);
  assert.equal(cursorHooks.hooks.stop[0].command, "./cua-toi.sh");
  assert.match(cursorHooks.hooks.stop[1].command, /aicare\.js" hook stop --platform cursor/);
  assert.ok(fs.existsSync(path.join(home, ".cursor", "rules", "aicare.mdc")));
  const cursorMcp = JSON.parse(fs.readFileSync(path.join(home, ".cursor", "mcp.json"), "utf8"));
  assert.equal(cursorMcp.mcpServers.khac.command, "y");
  assert.ok(cursorMcp.mcpServers.aicare);

  // Codex: giữ model + bảng MCP lạ, thêm bảng aicare; giữ AGENTS.md cũ, thêm khối quy tắc.
  const toml = fs.readFileSync(path.join(home, ".codex", "config.toml"), "utf8");
  assert.match(toml, /model = "gpt-5"/);
  assert.match(toml, /\[mcp_servers\.khac\]/);
  assert.match(toml, /# aicare:bat-dau/);
  assert.match(toml, /\[mcp_servers\.aicare\]/);
  assert.match(toml, /startup_timeout_sec = 20/);
  assert.match(toml, /# aicare:ket-thuc/);
  const codexAgents = fs.readFileSync(path.join(home, ".codex", "AGENTS.md"), "utf8");
  assert.match(codexAgents, /Giữ nguyên dòng này/);
  assert.match(codexAgents, /BẮT BUỘC dùng công cụ aicare/);

  // Antigravity: giữ MCP lạ, thêm aicare; có quy tắc toàn máy.
  const agMcp = JSON.parse(fs.readFileSync(path.join(home, ".gemini", "config", "mcp_config.json"), "utf8"));
  assert.equal(agMcp.mcpServers.khac.command, "w");
  assert.ok(agMcp.mcpServers.aicare);
  assert.ok(fs.existsSync(path.join(home, ".gemini", "config", "rules", "aicare.md")));
  assert.equal(fs.readFileSync(path.join(home, ".gemini", "config", "rules-other.md"), "utf8"), "quy tắc khác\n");

  // Chạy lại lần nữa: không nhân đôi.
  const r2 = runPostinstall(home);
  assert.equal(r2.status, 0, r2.stderr);
  const settings2 = JSON.parse(fs.readFileSync(path.join(home, ".claude", "settings.json"), "utf8"));
  assert.equal(settings2.hooks.Stop.length, 2);
  assert.equal((fs.readFileSync(path.join(home, ".claude", "CLAUDE.md"), "utf8").match(/aicare:bat-dau/g) || []).length, 1);
  const toml2 = fs.readFileSync(path.join(home, ".codex", "config.toml"), "utf8");
  assert.equal((toml2.match(/# aicare:bat-dau/g) || []).length, 1);
  assert.equal((toml2.match(/\[mcp_servers\.aicare\]/g) || []).length, 1);
});

test("postinstall: chỉ cài cho ứng dụng đang có; ứng dụng chưa cài không bị tạo thư mục", () => {
  const home = tmpDir();
  fs.mkdirSync(path.join(home, ".cursor"));
  const r = runPostinstall(home);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /đã bảo vệ Cursor/);
  assert.match(r.stdout, /Claude Code \(chưa thấy cài\)/);
  assert.match(r.stdout, /Codex \(chưa thấy cài\)/);
  assert.ok(fs.existsSync(path.join(home, ".cursor", "hooks.json")));
  assert.ok(fs.existsSync(path.join(home, ".cursor", "mcp.json")));
  assert.equal(fs.existsSync(path.join(home, ".claude")), false);
  assert.equal(fs.existsSync(path.join(home, ".claude.json")), false);
  assert.equal(fs.existsSync(path.join(home, ".codex")), false);
  assert.equal(fs.existsSync(path.join(home, ".gemini")), false);
});

test("postinstall: tắt được bằng AICARE_SKIP_POSTINSTALL / AICARE_NO_AUTOINSTALL", () => {
  for (const key of ["AICARE_SKIP_POSTINSTALL", "AICARE_NO_AUTOINSTALL"]) {
    const home = tmpDir();
    fs.mkdirSync(path.join(home, ".claude"));
    const r = runPostinstall(home, { [key]: "1" });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stdout.trim(), "");
    assert.equal(fs.existsSync(path.join(home, ".claude", "settings.json")), false);
    assert.equal(fs.existsSync(path.join(home, ".claude.json")), false);
    assert.equal(fs.existsSync(path.join(home, ".claude", "CLAUDE.md")), false);
  }
});

test("postinstall: cấu hình hỏng thì giữ nguyên, không ghi đè, không làm hỏng npm install", () => {
  const home = tmpDir();
  fs.mkdirSync(path.join(home, ".claude"));
  fs.writeFileSync(path.join(home, ".claude", "settings.json"), "{hỏng");
  fs.writeFileSync(path.join(home, ".claude.json"), "{cũng hỏng");
  const r = runPostinstall(home);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /MCP bỏ qua: không đọc được cấu hình/);
  assert.match(r.stdout, /chưa bảo vệ Claude Code \(có trên máy, chưa cài được\)/);
  assert.match(r.stdout, /tự kiểm 8\/8 đạt/);
  assert.equal(fs.readFileSync(path.join(home, ".claude", "settings.json"), "utf8"), "{hỏng");
  assert.equal(fs.readFileSync(path.join(home, ".claude.json"), "utf8"), "{cũng hỏng");
  assert.match(r.stdout, /tự kiểm 8\/8 đạt/);
});

test("gỡ cài: chỉ gỡ mục của aicare, giữ nguyên cấu hình khác; kiểm lại trạng thái", async () => {
  const home = fakeHomeWithAllApps();
  const r = runPostinstall(home);
  assert.equal(r.status, 0, r.stderr);

  const io = collectIo();
  const code = await runCli(["setup", "--remove"], { cwd: tmpDir(), env: { AICARE_HOME: home }, stdout: io.stdout, stderr: io.stderr });
  assert.equal(code, 0);
  assert.match(io.io.out, /Đã gỡ aicare khỏi/);

  const settings = JSON.parse(fs.readFileSync(path.join(home, ".claude", "settings.json"), "utf8"));
  assert.equal(settings.hooks.Stop.length, 1);
  assert.equal(settings.hooks.Stop[0].hooks[0].command, "echo hook-cua-toi");
  const claudeMd = fs.readFileSync(path.join(home, ".claude", "CLAUDE.md"), "utf8");
  assert.doesNotMatch(claudeMd, /aicare:bat-dau/);
  assert.match(claudeMd, /Nội dung có sẵn/);
  const claudeJson = JSON.parse(fs.readFileSync(path.join(home, ".claude.json"), "utf8"));
  assert.equal(claudeJson.mcpServers.aicare, undefined);
  assert.equal(claudeJson.mcpServers.khac.command, "x");
  assert.equal(claudeJson.numStartups, 7);
  const cursorHooks = JSON.parse(fs.readFileSync(path.join(home, ".cursor", "hooks.json"), "utf8"));
  assert.equal(cursorHooks.hooks.stop.length, 1);
  assert.equal(fs.existsSync(path.join(home, ".cursor", "rules", "aicare.mdc")), false);
  const cursorMcp = JSON.parse(fs.readFileSync(path.join(home, ".cursor", "mcp.json"), "utf8"));
  assert.equal(cursorMcp.mcpServers.aicare, undefined);
  assert.equal(cursorMcp.mcpServers.khac.command, "y");
  const toml = fs.readFileSync(path.join(home, ".codex", "config.toml"), "utf8");
  assert.doesNotMatch(toml, /aicare/);
  assert.match(toml, /\[mcp_servers\.khac\]/);
  assert.match(toml, /model = "gpt-5"/);
  const agents = fs.readFileSync(path.join(home, ".codex", "AGENTS.md"), "utf8");
  assert.doesNotMatch(agents, /aicare:bat-dau/);
  assert.match(agents, /Giữ nguyên dòng này/);
  const agMcp = JSON.parse(fs.readFileSync(path.join(home, ".gemini", "config", "mcp_config.json"), "utf8"));
  assert.equal(agMcp.mcpServers.aicare, undefined);
  assert.equal(agMcp.mcpServers.khac.command, "w");
  assert.equal(fs.existsSync(path.join(home, ".gemini", "config", "rules", "aicare.md")), false);

  // Kiểm lại: không còn mục nào của aicare.
  for (const id of ["claude", "cursor", "codex", "antigravity"]) {
    assert.equal(hasMcp({ platform: id, homeDir: home }), false, `${id} vẫn còn MCP aicare`);
  }
  const chk = collectIo();
  const code2 = await runCli(["setup", "--check"], { cwd: tmpDir(), env: { AICARE_HOME: home }, stdout: chk.stdout, stderr: chk.stderr });
  assert.equal(code2, 0);
  assert.match(chk.io.out, /Claude Code: có trên máy; hook: không, quy tắc: không, MCP: không/);
  assert.match(chk.io.out, /8\/8 đạt/);
});

test("setup trên máy chưa có ứng dụng AI nào: báo rõ, vẫn tự kiểm đạt, không tạo thư mục lạ", async () => {
  const home = tmpDir();
  const cwd = tmpDir();
  const io = collectIo();
  const code = await runCli(["setup"], { cwd, env: { AICARE_HOME: home }, stdout: io.stdout, stderr: io.stderr });
  assert.equal(code, 0, io.io.err);
  assert.match(io.io.out, /Chưa thấy ứng dụng AI nào trên máy/);
  assert.match(io.io.out, /8\/8 đạt/);
  assert.match(io.io.out, /Không cần nhập khóa API/);
  assert.deepEqual(fs.readdirSync(home), []);
  // Tên khác cai-dat cũng chạy được.
  const io2 = collectIo();
  const code2 = await runCli(["cai-dat", "--check"], { cwd, env: { AICARE_HOME: home }, stdout: io2.stdout, stderr: io2.stderr });
  assert.equal(code2, 0);
  assert.match(io2.io.out, /Trạng thái aicare/);
});

test("registerMcp: không đọc được JSON thì giữ nguyên file; hasMcp phản ánh đúng", () => {
  const home = tmpDir();
  fs.mkdirSync(path.join(home, ".cursor"), { recursive: true });
  fs.writeFileSync(path.join(home, ".cursor", "mcp.json"), "không phải json");
  const res = registerMcp({ platforms: ["cursor"], homeDir: home, binPath: "/x/bin/aicare.js", nodePath: "/usr/bin/node" });
  assert.equal(res[0].registered, false);
  assert.match(res[0].note, /không đọc được/);
  assert.equal(fs.readFileSync(path.join(home, ".cursor", "mcp.json"), "utf8"), "không phải json");
  assert.equal(hasMcp({ platform: "cursor", homeDir: home }), false);

  fs.rmSync(path.join(home, ".cursor", "mcp.json"));
  const ok = registerMcp({ platforms: ["cursor"], homeDir: home, binPath: "/x/bin/aicare.js", nodePath: "/usr/bin/node" });
  assert.equal(ok[0].registered, true);
  assert.equal(hasMcp({ platform: "cursor", homeDir: home }), true);
  const data = JSON.parse(fs.readFileSync(path.join(home, ".cursor", "mcp.json"), "utf8"));
  assert.deepEqual(data.mcpServers.aicare, { command: "/usr/bin/node", args: ["/x/bin/aicare.js", "serve"] });
  removeMcp({ platforms: ["cursor"], homeDir: home });
  assert.equal(fs.existsSync(path.join(home, ".cursor", "mcp.json")), false);
});

test("selfTest: 8/8 đạt khi chặn mạng và không có biến API nào", async () => {
  const r = await selfTest();
  assert.equal(r.total, 8);
  assert.equal(r.passed, 8);
  assert.equal(r.ok, true);
  const names = r.checks.map((c) => c.name);
  for (const n of ["guard_text", "verify_claim (phép tính đúng)", "verify_claim (phép tính sai)", "check_facts", "task_state", "self_check", "vn_context", "effort_hint"]) {
    assert.ok(names.includes(n), `thiếu mục tự kiểm ${n}`);
  }
});

test("runSetup: trả về tóm tắt một dòng và danh sách bảo vệ đúng", async () => {
  const home = tmpDir();
  fs.mkdirSync(path.join(home, ".claude"));
  const res = await runSetup({ homeDir: home, cwd: tmpDir(), binPath: path.join(ROOT, "bin", "aicare.js") });
  assert.deepEqual(res.targets, ["claude"]);
  assert.match(res.summary, /^aicare: đã bảo vệ Claude Code; chưa bảo vệ Cursor \(chưa thấy cài\), Codex \(chưa thấy cài\), Antigravity \(chưa thấy cài\); tự kiểm 8\/8 đạt\. Không cần khóa API, không cần chạy máy chủ\.$/);
  const removed = removeSetup({ homeDir: home });
  assert.ok(removed.hooks.some((x) => x.platform === "claude" && x.removed));
});
