import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { detectBridgeProvider, resolveBridgeConfigAuto, resolveBridgeConfig } from "../src/bridge/config.js";
import { runCli } from "../src/cli.js";

function tmpDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "aicare-bridge-auto-"));
}

function collectIo() {
  const io = { out: "", err: "" };
  return { io, stdout: { write: (s) => (io.out += s) }, stderr: { write: (s) => (io.err += s) } };
}

const OFFLINE = async () => {
  const e = new Error("ECONNREFUSED");
  e.code = "ECONNREFUSED";
  throw e;
};

/** Máy chủ giả lập chỉ trả lời ở một địa chỉ (ví dụ Ollama hoặc LM Studio). */
function onlyAt(urlPart, body) {
  return async (url) => {
    if (String(url).includes(urlPart)) {
      return new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    throw new Error("ECONNREFUSED");
  };
}

test("tự dò nhà cung cấp: nhận biến môi trường khóa có sẵn (OPENAI_API_KEY, DEEPSEEK_API_KEY...)", async () => {
  const openai = await detectBridgeProvider({ env: { OPENAI_API_KEY: "sk-proj-AbC123xyz789" }, fetchImpl: OFFLINE });
  assert.equal(openai.found, true);
  assert.equal(openai.provider, "openai");
  assert.equal(openai.api_key, "sk-proj-AbC123xyz789");
  assert.match(openai.via, /OPENAI_API_KEY/);

  const ds = await detectBridgeProvider({ env: { DEEPSEEK_API_KEY: "sk-deepseek1234567890" }, fetchImpl: OFFLINE });
  assert.equal(ds.found, true);
  assert.equal(ds.provider, "deepseek");

  const gem = await detectBridgeProvider({ env: { GEMINI_API_KEY: "AIzaSyA1234567890abcd" }, fetchImpl: OFFLINE });
  assert.equal(gem.provider, "gemini");

  const groq = await detectBridgeProvider({ env: { GROQ_API_KEY: "gsk_abc123456789" }, fetchImpl: OFFLINE });
  assert.equal(groq.provider, "groq");

  const or = await detectBridgeProvider({ env: { OPENROUTER_API_KEY: "sk-or-v1-abc123456789" }, fetchImpl: OFFLINE });
  assert.equal(or.provider, "openrouter");
});

test("tự dò nhà cung cấp: bỏ qua khóa mẫu/sai định dạng, dùng khóa hợp lệ kế tiếp", async () => {
  const r = await detectBridgeProvider({
    env: { OPENAI_API_KEY: "khoa-cua-ban", DEEPSEEK_API_KEY: "sk-deepseek1234567890" },
    fetchImpl: OFFLINE
  });
  assert.equal(r.found, true);
  assert.equal(r.provider, "deepseek");
  assert.ok(r.notes.some((n) => /OPENAI_API_KEY có nhưng không dùng được/.test(n)));
});

test("tự dò nhà cung cấp: tìm Ollama cổng 11434 và LM Studio cổng 1234 trên máy", async () => {
  const ollama = await detectBridgeProvider({
    env: {},
    fetchImpl: onlyAt("127.0.0.1:11434/api/tags", { models: [{ name: "qwen2.5:7b" }, { name: "llama3" }] })
  });
  assert.equal(ollama.found, true);
  assert.equal(ollama.provider, "ollama");
  assert.equal(ollama.base_url, "http://127.0.0.1:11434/v1");
  assert.equal(ollama.api_key, "");
  assert.equal(ollama.model, "qwen2.5:7b");
  assert.match(ollama.via, /Ollama/);

  const lm = await detectBridgeProvider({
    env: {},
    fetchImpl: onlyAt("127.0.0.1:1234/v1/models", { object: "list", data: [{ id: "local-model-7b" }] })
  });
  assert.equal(lm.found, true);
  assert.equal(lm.provider, "lmstudio");
  assert.equal(lm.base_url, "http://127.0.0.1:1234/v1");
  assert.equal(lm.model, "local-model-7b");
  assert.match(lm.via, /LM Studio/);
});

test("tự dò nhà cung cấp: máy không có gì thì báo không tìm thấy", async () => {
  const none = await detectBridgeProvider({ env: {}, fetchImpl: OFFLINE });
  assert.equal(none.found, false);
  assert.equal(none.provider, null);
});

test("resolveBridgeConfigAuto: không chỉ định thì tự dò; không thấy thì nói rõ cầu nối không bắt buộc", async () => {
  const cwd = tmpDir();
  const found = await resolveBridgeConfigAuto({
    cwd,
    env: { AICARE_HOME: cwd, DEEPSEEK_API_KEY: "sk-deepseek1234567890" },
    fetchImpl: OFFLINE
  });
  assert.deepEqual(found.errors, []);
  assert.equal(found.auto, true);
  assert.equal(found.config.provider, "deepseek");
  assert.equal(found.config.base_url, "https://api.deepseek.com/v1");
  assert.match(found.config.source, /tự dò/);

  const none = await resolveBridgeConfigAuto({ cwd, env: { AICARE_HOME: cwd }, fetchImpl: OFFLINE });
  assert.equal(none.auto, true);
  assert.equal(none.errors.length, 1);
  assert.match(none.errors[0], /Cầu nối KHÔNG bắt buộc/);
  assert.match(none.errors[0], /Ollama/);
  assert.match(none.errors[0], /LM Studio/);

  // Chỉ định rõ nhà cung cấp thì không dò, và nhận khóa từ biến môi trường của nhà cung cấp.
  const explicit = await resolveBridgeConfigAuto({
    cwd,
    env: { AICARE_HOME: cwd, AICARE_BRIDGE_PROVIDER: "openai", OPENAI_API_KEY: "sk-proj-AbC123xyz789", AICARE_BRIDGE_MODEL: "gpt-4o-mini" },
    fetchImpl: OFFLINE
  });
  assert.equal(explicit.auto, false);
  assert.deepEqual(explicit.errors, []);
  assert.equal(explicit.config.api_key, "sk-proj-AbC123xyz789");
  assert.match(explicit.config.source, /OPENAI_API_KEY/);

  // resolveBridgeConfig đồng bộ vẫn giữ hành vi cũ (mặc định openai).
  const sync = resolveBridgeConfig({ cwd, env: { AICARE_HOME: cwd } });
  assert.equal(sync.config.provider, "openai");
});

test("CLI bridge: tự dò, tự chạy nền khi cần (--ensure), báo cầu nối không cần thiết khi máy trống", async () => {
  const cwd = tmpDir();
  const env = { AICARE_HOME: cwd };

  const check = collectIo();
  const code1 = await runCli(["bridge", "--check"], { cwd, env, fetchImpl: OFFLINE, stdout: check.stdout, stderr: check.stderr });
  assert.equal(code1, 1);
  assert.match(check.io.out, /không tìm thấy nhà cung cấp có sẵn trên máy/);
  assert.match(check.io.out, /KHÔNG bắt buộc/);

  const ensure = collectIo();
  const code2 = await runCli(["bridge", "--ensure"], { cwd, env, fetchImpl: OFFLINE, stdout: ensure.stdout, stderr: ensure.stderr });
  assert.equal(code2, 0);
  assert.match(ensure.io.out, /cầu nối không cần thiết trên máy này/);
  assert.match(ensure.io.out, /Mở ứng dụng AI dùng MCP\/hook là đã được bảo vệ/);

  // Có khóa sẵn trong biến môi trường: --check hợp lệ, không cần nhập gì.
  const ok = collectIo();
  const code3 = await runCli(["bridge", "--check"], {
    cwd,
    env: { AICARE_HOME: cwd, OPENAI_API_KEY: "sk-proj-AbC123xyz789", AICARE_BRIDGE_MODEL: "gpt-4o-mini" },
    fetchImpl: OFFLINE,
    stdout: ok.stdout,
    stderr: ok.stderr
  });
  assert.equal(code3, 0, ok.io.err);
  assert.match(ok.io.out, /cấu hình hợp lệ/);
  assert.match(ok.io.out, /OpenAI/);
  assert.match(ok.io.out, /tự dò/);
  assert.doesNotMatch(ok.io.out, /sk-proj-AbC123xyz789/);
});

test("CLI bridge: --check với nhà cung cấp chỉ định rõ vẫn báo lỗi khi khóa sai định dạng", async () => {
  const cwd = tmpDir();
  const io = collectIo();
  const code = await runCli(["bridge", "--check"], {
    cwd,
    env: { AICARE_HOME: cwd, AICARE_BRIDGE_PROVIDER: "openai", AICARE_BRIDGE_API_KEY: "khoa cua ban" },
    fetchImpl: OFFLINE,
    stdout: io.stdout,
    stderr: io.stderr
  });
  assert.equal(code, 1);
  assert.match(io.io.err, /Khóa API sai định dạng/);
});
