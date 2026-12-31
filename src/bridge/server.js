// Máy chủ cầu nối tương thích OpenAI: POST /v1/chat/completions, GET /v1/models, /health, /.
// Nhận yêu cầu từ Open WebUI / Cherry Studio / client khác, chèn chỉ thị aicare, chuyển tiếp nhà cung cấp thật,
// tự kiểm đầu ra và gửi lại yêu cầu sửa (tối đa max_revisions lần).

import http from "node:http";
import path from "node:path";
import { TOOL_MAP, callTool } from "../tools/index.js";
import { SERVER_VERSION } from "../mcp/server.js";
import { resolveBridgeConfig, validateBridgeConfig, PROVIDERS, redactKey, bridgeHelp } from "./config.js";
import {
  MANDATE_MARKER,
  injectSystemMandate,
  toOpenAiTools,
  reviewOutput,
  revisionPrompt,
  buildReport,
  hiddenReport
} from "./review.js";
import { appendJsonl } from "../lib/activity.js";
import { escapeHtml } from "../lib/text.js";
import { rejectRequest } from "../lib/http_guard.js";

const MAX_BODY = 4 * 1024 * 1024;
const MAX_TOOL_ROUNDS = 4;
const DEFAULTS = { provider: "custom", api_key: "", base_url: "", model: "", tools_enabled: true, max_revisions: 2, host: "127.0.0.1", port: 3612 };

function sendJson(res, status, obj, extraHeaders = {}) {
  const body = JSON.stringify(obj);
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Content-Length": Buffer.byteLength(body), ...extraHeaders });
  res.end(body);
}

function sendHtml(res, status, html) {
  res.writeHead(status, { "Content-Type": "text/html; charset=utf-8", "Content-Length": Buffer.byteLength(html) });
  res.end(html);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (c) => {
      size += c.length;
      if (size > MAX_BODY) {
        reject(Object.assign(new Error("Body quá lớn."), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

function messageText(content) {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((b) => (typeof b === "string" ? b : b && b.type === "text" && typeof b.text === "string" ? b.text : ""))
      .filter(Boolean)
      .join("\n");
  }
  return content == null ? "" : String(content);
}

function nowSec() {
  return Math.floor(Date.now() / 1000);
}

export function createBridgeServer(ctx = {}) {
  const cwd = ctx.cwd || process.cwd();
  const env = ctx.env || process.env;
  const fetchImpl = ctx.fetchImpl || globalThis.fetch;

  let config;
  let configErrors;
  if (ctx.config) {
    config = { ...DEFAULTS, ...ctx.config };
    configErrors = validateBridgeConfig(config);
  } else {
    const resolved = resolveBridgeConfig({ cwd, env, file: ctx.configFile });
    config = resolved.config;
    configErrors = resolved.errors;
  }

  const stats = {
    started_at: new Date().toISOString(),
    requests: 0,
    checked: 0,
    blocked: 0,
    revisions: 0,
    tool_calls: 0,
    last: null
  };

  async function callUpstream(messages, requestBase, { tools = true } = {}) {
    const base = String(config.base_url || "").replace(/\/+$/, "");
    const headers = { "Content-Type": "application/json", Accept: "application/json" };
    if (config.api_key) headers.Authorization = `Bearer ${config.api_key}`;
    const payload = { ...requestBase, messages, stream: false };
    delete payload.stream_options;
    if (tools && requestBase.__tools) payload.tools = requestBase.__tools;
    else {
      delete payload.tools;
      delete payload.tool_choice;
    }
    const clean = { ...payload };
    delete clean.__tools;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 120000);
    try {
      const res = await fetchImpl(`${base}/chat/completions`, {
        method: "POST",
        headers,
        body: JSON.stringify(clean),
        signal: controller.signal
      });
      const textBody = await res.text();
      if (!res.ok) {
        let detail = textBody.slice(0, 300);
        try {
          const j = JSON.parse(textBody);
          detail = j?.error?.message || (typeof j?.error === "string" ? j.error : detail);
        } catch {
          /* giữ textBody */
        }
        throw Object.assign(new Error(`Nhà cung cấp trả về mã ${res.status}: ${detail}`), { status: 502 });
      }
      let data;
      try {
        data = JSON.parse(textBody);
      } catch {
        throw Object.assign(new Error("Nhà cung cấp trả về JSON không hợp lệ."), { status: 502 });
      }
      if (!data?.choices?.[0]?.message) {
        throw Object.assign(new Error("Nhà cung cấp trả về thiếu choices[0].message."), { status: 502 });
      }
      return data;
    } catch (e) {
      if (e?.name === "AbortError") throw Object.assign(new Error("Nhà cung cấp phản hồi quá lâu (quá 120 giây)."), { status: 504 });
      if (e?.status) throw e;
      throw Object.assign(new Error(`Không gọi được nhà cung cấp (${config.base_url}): ${e?.message || e}`), { status: 502 });
    } finally {
      clearTimeout(timer);
    }
  }

  async function handleChat(body) {
    stats.requests++;
    const started = Date.now();
    const messages = Array.isArray(body.messages) ? body.messages : [];
    if (!messages.length) return { status: 400, error: "Thiếu 'messages' (mảng tin nhắn)." };

    const model = body.model || config.model || "";
    if (!model) return { status: 400, error: "Thiếu 'model'. Gửi model trong yêu cầu hoặc đặt AICARE_BRIDGE_MODEL." };

    const clientTools = Array.isArray(body.tools) ? body.tools : [];
    const ourTools = toOpenAiTools();
    const ourNames = new Set(ourTools.map((t) => t.function.name));
    const tools = config.tools_enabled !== false ? [...clientTools, ...ourTools] : clientTools;

    const requestBase = { ...body };
    delete requestBase.messages;
    delete requestBase.stream;
    delete requestBase.stream_options;
    requestBase.model = model;
    if (tools.length) requestBase.__tools = tools;
    else requestBase.tools = false;

    let conv = injectSystemMandate(messages);
    let finalMessage = null;
    let passthrough = null;
    let toolCallsExecuted = 0;

    for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
      const data = await callUpstream(conv, requestBase, { tools: tools.length > 0 });
      const msg = data.choices[0].message;
      const toolCalls = Array.isArray(msg.tool_calls) ? msg.tool_calls : [];
      if (!toolCalls.length) {
        finalMessage = msg;
        break;
      }
      const unknown = toolCalls.some((tc) => !ourNames.has(tc?.function?.name));
      if (unknown) {
        passthrough = data;
        break;
      }
      conv.push({ role: "assistant", content: msg.content ?? null, tool_calls: toolCalls });
      for (const tc of toolCalls) {
        const name = tc.function.name;
        let args = {};
        try {
          args = tc.function.arguments ? JSON.parse(tc.function.arguments) : {};
        } catch {
          args = {};
        }
        let result;
        let isError = false;
        try {
          result = await callTool(name, args, { cwd, env, allowCommand: String(env.AICARE_BRIDGE_ALLOW_COMMAND || "") === "1" });
        } catch (e) {
          result = { error: String(e?.message || e) };
          isError = true;
        }
        toolCallsExecuted++;
        stats.tool_calls++;
        conv.push({
          role: "tool",
          tool_call_id: tc.id || `aicare_${toolCallsExecuted}`,
          content: JSON.stringify(isError ? result : result)
        });
      }
    }

    if (passthrough) {
      appendJsonl(path.join(cwd, ".aicare", "bridge.log"), { type: "passthrough", provider: config.provider, reason: "client-tool" });
      return { status: 200, raw: passthrough, headers: { "X-Aicare-Verdict": "bo_qua", "X-Aicare-Reason": "client-tool" } };
    }

    if (!finalMessage) finalMessage = { role: "assistant", content: "" };
    let content = messageText(finalMessage.content);

    const maxRevisions = Number.isInteger(config.max_revisions) ? config.max_revisions : 2;
    let revisions = 0;
    let blocked = 0;
    let review = await reviewOutput(content, { cwd, env, fetchImpl });
    stats.checked++;
    if (!review.ok) {
      blocked++;
      stats.blocked++;
    }
    while (!review.ok && revisions < maxRevisions) {
      revisions++;
      stats.revisions++;
      const revisionMessages = [...conv, { role: "assistant", content }, { role: "user", content: revisionPrompt(review.issues) }];
      const data = await callUpstream(revisionMessages, requestBase, { tools: false });
      content = messageText(data.choices[0].message.content);
      review = await reviewOutput(content, { cwd, env, fetchImpl });
      stats.checked++;
      if (!review.ok) {
        blocked++;
        stats.blocked++;
      }
    }

    const report = buildReport({ revisions, blocked, review, provider: config.provider, model });
    let finalContent = content;
    if (!review.ok) {
      finalContent +=
        `\n\n> ⚠ **aicare**: câu trả lời vẫn còn ${review.issues.length} cảnh báo sau ${revisions} lần sửa: ${review.issues.join("; ")}`;
    }
    finalContent += `\n\n${hiddenReport(report)}`;

    const headers = {
      "X-Aicare-Verdict": review.ok ? "ok" : "canh_bao",
      "X-Aicare-Revisions": String(revisions),
      "X-Aicare-Blocked": String(blocked),
      "X-Aicare-Report": Buffer.from(JSON.stringify(report), "utf8").toString("base64url")
    };
    const ms = Date.now() - started;
    stats.last = { at: new Date().toISOString(), ok: review.ok, revisions, blocked, tool_calls: toolCallsExecuted, ms };
    appendJsonl(path.join(cwd, ".aicare", "bridge.log"), {
      type: "request",
      provider: config.provider,
      model,
      ok: review.ok,
      blocked,
      revisions,
      tool_calls: toolCallsExecuted,
      guard: review.guard.verdict,
      facts: review.facts.counts,
      ms
    });

    return { status: 200, content: finalContent, report, headers, model };
  }

  function streamReply(res, { model, content, headers }) {
    res.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
      ...headers
    });
    const id = `chatcmpl-aicare-${Date.now().toString(36)}`;
    const created = nowSec();
    const send = (obj) => res.write(`data: ${JSON.stringify(obj)}\n\n`);
    send({ id, object: "chat.completion.chunk", created, model, choices: [{ index: 0, delta: { role: "assistant", content }, finish_reason: null }] });
    send({ id, object: "chat.completion.chunk", created, model, choices: [{ index: 0, delta: {}, finish_reason: "stop" }] });
    res.write("data: [DONE]\n\n");
    res.end();
  }

  function configPage() {
    const preset = PROVIDERS[config.provider] || { label: config.provider };
    const p = config.provider;
    const rows = Object.entries(PROVIDERS)
      .map(([id, pr]) => `<tr><td><code>${escapeHtml(id)}</code></td><td>${escapeHtml(pr.label)}</td><td><code>${escapeHtml(pr.base_url || "(bạn tự điền)")}</code></td><td>${pr.key_required ? "bắt buộc" : "không bắt buộc"}</td></tr>`)
      .join("\n");
    const errHtml = configErrors.length
      ? `<div class="bad"><b>Chưa cấu hình được:</b><ul>${configErrors.map((e) => `<li>${escapeHtml(e)}</li>`).join("")}</ul><pre>${escapeHtml(bridgeHelp())}</pre></div>`
      : `<div class="ok">Cấu hình hợp lệ. Nhà cung cấp: <b>${escapeHtml(preset.label || p)}</b> — <code>${escapeHtml(config.base_url)}</code></p></div>`;
    return `<!doctype html>
<html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>aicare bridge — cấu hình</title>
<style>
  body { font-family: system-ui, -apple-system, "Segoe UI", sans-serif; font-size: 18px; line-height: 1.55; max-width: 860px; margin: 24px auto; padding: 0 16px; color: #1b1b1b; }
  h1 { font-size: 26px; } h2 { font-size: 21px; margin-top: 28px; }
  code, pre { font-family: ui-monospace, Consolas, monospace; font-size: 15px; }
  pre { background: #f4f4f4; padding: 12px; border-radius: 8px; overflow-x: auto; white-space: pre-wrap; word-break: break-word; }
  table { border-collapse: collapse; width: 100%; font-size: 15px; } td, th { border: 1px solid #ccc; padding: 6px 8px; text-align: left; }
  .ok { background: #e8f6ea; border: 1px solid #7cbf86; padding: 12px; border-radius: 8px; }
  .bad { background: #fdecea; border: 1px solid #e59a92; padding: 12px; border-radius: 8px; }
  .note { background: #fff8e1; border: 1px solid #e0c36a; padding: 12px; border-radius: 8px; }
</style></head><body>
<h1>aicare bridge — cầu nối API (phiên bản ${escapeHtml(SERVER_VERSION)})</h1>
${errHtml}
<h2>1. Trạng thái hiện tại</h2>
<table>
  <tr><th>Mục</th><th>Giá trị</th></tr>
  <tr><td>Nhà cung cấp</td><td><code>${escapeHtml(p)}</code> — ${escapeHtml(preset.label || "")}</td></tr>
  <tr><td>Địa chỉ nhà cung cấp</td><td><code>${escapeHtml(config.base_url || "(chưa có)")}</code></td></tr>
  <tr><td>Model mặc định</td><td><code>${escapeHtml(config.model || "(client tự gửi)")}</code></td></tr>
  <tr><td>Khóa API</td><td>${escapeHtml(config.api_key ? redactKey(config.api_key) : "(không dùng)")}</td></tr>
  <tr><td>Function calling aicare</td><td>${config.tools_enabled !== false ? "bật" : "tắt"}</td></tr>
  <tr><td>Số vòng sửa tối đa</td><td>${escapeHtml(String(config.max_revisions))}</td></tr>
  <tr><td>Nguồn cấu hình</td><td>${escapeHtml(config.source || "biến môi trường")}</td></tr>
</table>

<h2>2. Số liệu kiểm</h2>
<table>
  <tr><th>Yêu cầu</th><th>Đã kiểm</th><th>Đầu ra bị chặn</th><th>Vòng sửa đã gửi</th><th>Lượt gọi công cụ</th></tr>
  <tr><td>${stats.requests}</td><td>${stats.checked}</td><td>${stats.blocked}</td><td>${stats.revisions}</td><td>${stats.tool_calls}</td></tr>
</table>
<p>Nhật ký chi tiết: <code>.aicare/bridge.log</code> (JSONL).</p>

<h2>3. Cấu hình (không lưu khóa trong mã nguồn)</h2>
<p>Đặt biến môi trường trước khi chạy <code>aicare bridge</code>, hoặc tạo file <code>.aicare/bridge.json</code> (đừng đưa file chứa khóa thật lên git):</p>
<pre>{
  "provider": "deepseek",
  "api_key": "khoa-that-cua-ban",
  "model": "deepseek-chat",
  "max_revisions": 2,
  "tools_enabled": true
}</pre>
<pre># Biến môi trường:
AICARE_BRIDGE_PROVIDER=${escapeHtml(p)}
AICARE_BRIDGE_API_KEY=...
AICARE_BRIDGE_MODEL=...
AICARE_BRIDGE_BASE_URL=${escapeHtml(config.base_url || "...")}
AICARE_BRIDGE_MAX_REVISIONS=${escapeHtml(String(config.max_revisions))}
AICARE_BRIDGE_PORT=${escapeHtml(String(config.port))}</pre>
<p>Các nhà cung cấp hỗ trợ:</p>
<table><tr><th>Mã</th><th>Tên</th><th>Địa chỉ mặc định</th><th>Khóa API</th></tr>
${rows}
</table>

<h2>4. Nối vào Open WebUI / Cherry Studio / ứng dụng chat</h2>
<pre>Base URL (API endpoint): http://${escapeHtml(config.host)}:${escapeHtml(String(config.port))}/v1
API Key: điền một chuỗi bất kỳ (ví dụ: aicare) — cầu nối không dùng khóa này; khóa thật nằm ở cấu hình phía trên.
Model: chọn model bạn đã cấu hình (${escapeHtml(config.model || "hoặc model bất kỳ nhà cung cấp hỗ trợ")})</pre>

<h2>5. Giới hạn cần biết</h2>
<div class="note">Cầu nối chỉ kiểm những câu trả lời đi qua nó. Mẫu nhận diện chỉ bắt câu có mùi quen thuộc; AI vẫn có thể viết khéo để lọt. Cầu nối không bảo vệ máy bạn khỏi mã độc nếu AI gọi công cụ chạy lệnh kiểm tra — chỉ dùng với nhà cung cấp và ứng dụng bạn tin. Máy chủ chỉ nghe máy cục bộ (${escapeHtml(config.host)}), không có xác thực.</div>
<p><a href="/health">/health</a> · <a href="/v1/models">/v1/models</a>. Chạy lại trang này sau khi đổi cấu hình để xem trạng thái mới.</p>
</body></html>`;
  }

  const server = http.createServer(async (req, res) => {
    try {
      const denied = rejectRequest(req, env);
      if (denied) return sendJson(res, denied.status, { error: { message: denied.message, type: "aicare_denied" } });
      const url = new URL(req.url || "/", "http://localhost");
      const p = url.pathname;

      if (req.method === "GET" && (p === "/" || p === "/cau-hinh" || p === "/config")) {
        if (p === "/config" && (req.headers.accept || "").includes("application/json")) {
          return sendJson(res, 200, publicStatus());
        }
        return sendHtml(res, 200, configPage());
      }
      if (req.method === "GET" && p === "/health") {
        return sendJson(res, 200, { ok: true, name: "aicare-bridge", version: SERVER_VERSION, ...publicStatus() });
      }
      if (req.method === "GET" && (p === "/v1/models" || p === "/models")) {
        return await handleModels(res);
      }
      if (req.method === "POST" && (p === "/v1/chat/completions" || p === "/chat/completions")) {
        if (configErrors.length) {
          return sendJson(res, 503, { error: { message: `Cầu nối chưa cấu hình được: ${configErrors.join(" ")}`, type: "aicare_config" } });
        }
        let body;
        try {
          body = await readBody(req);
        } catch (e) {
          return sendJson(res, e.status || 400, { error: { message: e.message, type: "aicare_body" } });
        }
        let parsed;
        try {
          parsed = JSON.parse(body);
        } catch {
          return sendJson(res, 400, { error: { message: "Không phân tích được JSON.", type: "invalid_request_error" } });
        }
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
          return sendJson(res, 400, { error: { message: "Body phải là một đối tượng JSON.", type: "invalid_request_error" } });
        }
        try {
          const result = await handleChat(parsed);
          if (result.error) {
            return sendJson(res, result.status || 400, { error: { message: result.error, type: "invalid_request_error" } });
          }
          if (result.raw) {
            res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", ...result.headers });
            return res.end(JSON.stringify(result.raw));
          }
          if (parsed.stream === true) {
            return streamReply(res, { model: result.model, content: result.content, headers: result.headers });
          }
          const payload = {
            id: `chatcmpl-aicare-${Date.now().toString(36)}`,
            object: "chat.completion",
            created: nowSec(),
            model: result.model,
            choices: [{ index: 0, message: { role: "assistant", content: result.content }, finish_reason: "stop" }],
            usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 },
            aicare_report: result.report
          };
          return sendJson(res, 200, payload, result.headers);
        } catch (e) {
          return sendJson(res, e?.status || 502, { error: { message: String(e?.message || e), type: "aicare_upstream" } });
        }
      }
      return sendJson(res, 404, { error: { message: "Không tìm thấy đường dẫn.", type: "not_found" } });
    } catch (e) {
      return sendJson(res, 500, { error: { message: String(e?.message || e), type: "aicare_internal" } });
    }
  });

  function publicStatus() {
    return {
      configured: configErrors.length === 0,
      errors: configErrors,
      provider: config.provider,
      provider_label: PROVIDERS[config.provider]?.label || config.provider,
      base_url: config.base_url,
      model: config.model || null,
      key: redactKey(config.api_key),
      key_present: !!config.api_key,
      tools_enabled: config.tools_enabled !== false,
      max_revisions: config.max_revisions,
      port: config.port,
      host: config.host,
      mandate: MANDATE_MARKER,
      stats
    };
  }

  async function handleModels(res) {
    if (configErrors.length) {
      return sendJson(res, 200, { object: "list", data: config.model ? [{ id: config.model, object: "model", owned_by: "aicare" }] : [] });
    }
    const base = String(config.base_url || "").replace(/\/+$/, "");
    {
      try {
        const headers = { Accept: "application/json" };
        if (config.api_key) headers.Authorization = `Bearer ${config.api_key}`;
        const r = await fetchImpl(`${base}/models`, { method: "GET", headers });
        if (r.ok) {
          const data = await r.json();
          if (data && Array.isArray(data.data)) return sendJson(res, 200, { object: "list", data: data.data });
        }
      } catch {
        /* dùng danh sách dự phòng */
      }
    }
    return sendJson(res, 200, { object: "list", data: config.model ? [{ id: config.model, object: "model", owned_by: "aicare" }] : [] });
  }

  server.aicare = { config, configErrors, stats };
  return server;
}
