// HTTP đơn giản cho aicare: POST /mcp (JSON-RPC), GET / (trang sổ việc), GET /state.json, GET /tools.
// Chỉ nhận yêu cầu từ máy cục bộ, hoặc có token AICARE_HTTP_TOKEN. Lệnh shell tắt trừ khi AICARE_HTTP_ALLOW_COMMAND=1.

import http from "node:http";
import { handleMessage, SERVER_NAME, SERVER_VERSION } from "./server.js";
import { listTools } from "../tools/index.js";
import { loadState } from "../lib/state.js";
import { renderStatePage } from "../lib/page.js";
import { rejectRequest } from "../lib/http_guard.js";

const MAX_BODY = 2 * 1024 * 1024;

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Content-Length": Buffer.byteLength(body) });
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

export function createHttpServer(ctx = {}) {
  const cwd = ctx.cwd || process.cwd();
  const env = ctx.env || process.env;
  const allowCommand = String(env.AICARE_HTTP_ALLOW_COMMAND || "") === "1";
  return http.createServer(async (req, res) => {
    try {
      const denied = rejectRequest(req, env);
      if (denied) return sendJson(res, denied.status, { error: denied.message });
      const url = new URL(req.url || "/", "http://localhost");
      if (req.method === "GET" && (url.pathname === "/" || url.pathname === "/state")) {
        let state = null;
        let exists = false;
        try {
          const loaded = loadState(cwd);
          state = loaded.state;
          exists = loaded.exists;
        } catch {
          /* hiện trang trống */
        }
        return sendHtml(res, 200, renderStatePage(state, { exists }));
      }
      if (req.method === "GET" && url.pathname === "/state.json") {
        try {
          const loaded = loadState(cwd);
          return sendJson(res, 200, { cwd, exists: loaded.exists, state: loaded.state });
        } catch (e) {
          return sendJson(res, 500, { error: e.message });
        }
      }
      if (req.method === "GET" && url.pathname === "/tools") {
        return sendJson(res, 200, { name: SERVER_NAME, version: SERVER_VERSION, tools: listTools() });
      }
      if (req.method === "GET" && url.pathname === "/health") {
        return sendJson(res, 200, { ok: true, name: SERVER_NAME, version: SERVER_VERSION });
      }
      if (req.method === "POST" && url.pathname === "/mcp") {
        let body;
        try {
          body = await readBody(req);
        } catch (e) {
          return sendJson(res, e.status || 400, { error: e.message });
        }
        let parsed;
        try {
          parsed = JSON.parse(body);
        } catch {
          return sendJson(res, 400, { jsonrpc: "2.0", id: null, error: { code: -32700, message: "Không phân tích được JSON." } });
        }
        if (Array.isArray(parsed)) {
          const out = [];
          for (const m of parsed) {
            const r = await handleMessage(m, { cwd, env, allowCommand });
            if (r) out.push(r);
          }
          if (!out.length) {
            res.writeHead(202);
            return res.end();
          }
          return sendJson(res, 200, out);
        }
        const result = await handleMessage(parsed, { cwd, env, allowCommand });
        if (result === null) {
          res.writeHead(202);
          return res.end();
        }
        return sendJson(res, 200, result);
      }
      return sendJson(res, 404, { error: "Không tìm thấy đường dẫn." });
    } catch (e) {
      return sendJson(res, 500, { error: String(e?.message || e) });
    }
  });
}
