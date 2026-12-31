// Máy chủ MCP cho aicare: JSON-RPC 2.0 qua stdio (mỗi dòng một JSON) hoặc HTTP.
// Chỉ ghi log ra stderr để không làm hỏng luồng stdio.

import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { listTools, callTool } from "../tools/index.js";

export const SERVER_NAME = "aicare";
export const SERVER_VERSION = (() => {
  try {
    const p = fileURLToPath(new URL("../../package.json", import.meta.url));
    return JSON.parse(fs.readFileSync(p, "utf8")).version || "0.1.0";
  } catch {
    return "0.1.0";
  }
})();

const SUPPORTED_PROTOCOLS = ["2025-06-18", "2025-03-26", "2024-11-05"];

function errorRes(id, code, message, data) {
  return { jsonrpc: "2.0", id: id ?? null, error: { code, message, ...(data ? { data } : {}) } };
}

function okRes(id, result) {
  return { jsonrpc: "2.0", id, result };
}

/**
 * Xử lý một thông điệp JSON-RPC. Trả về phản hồi hoặc null (với thông báo).
 * @param {any} msg
 * @param {{cwd?: string, env?: object}} ctx
 */
export async function handleMessage(msg, ctx = {}) {
  if (!msg || typeof msg !== "object" || Array.isArray(msg)) {
    return errorRes(null, -32600, "Thông điệp JSON-RPC không hợp lệ.");
  }
  const { id, method, params } = msg;
  const isNotification = id === undefined || id === null;

  if (typeof method !== "string") {
    return isNotification ? null : errorRes(id, -32600, "Thiếu 'method'.");
  }

  try {
    if (method === "initialize") {
      const requested = params?.protocolVersion;
      const protocolVersion = SUPPORTED_PROTOCOLS.includes(requested) ? requested : SUPPORTED_PROTOCOLS[0];
      return okRes(id, {
        protocolVersion,
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: SERVER_NAME, title: "aicare — bộ công cụ tự kiểm cho AI", version: SERVER_VERSION },
        instructions:
          "Bộ công cụ giúp AI tự kiểm và cảnh báo. Quy trình gợi ý: (1) guard_text cho mọi văn bản lấy từ ngoài; " +
          "(2) task_state để ghi mục tiêu, bước và điều kiện hoàn thành khi làm việc dài; " +
          "(3) verify_claim / check_facts cho số liệu, ngày, tên luật, link; " +
          "(4) vn_context khi làm sản phẩm cho người Việt; (5) effort_hint khi cần ước lượng việc; " +
          "(6) self_check trước khi báo xong. Không có bằng chứng thì nói 'chưa kiểm được'."
      });
    }

    if (method.startsWith("notifications/")) {
      return null;
    }

    if (method === "ping") {
      return okRes(id, {});
    }

    if (method === "tools/list") {
      return okRes(id, { tools: listTools() });
    }

    if (method === "tools/call") {
      const name = params?.name;
      const args = params?.arguments ?? {};
      if (typeof name !== "string" || !name) {
        return errorRes(id, -32602, "Thiếu tên công cụ (params.name).");
      }
      try {
        const result = await callTool(name, args, { cwd: ctx.cwd, env: ctx.env || process.env, allowCommand: ctx.allowCommand });
        return okRes(id, {
          content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
          structuredContent: result,
          isError: false
        });
      } catch (e) {
        if (e && e.code === "UNKNOWN_TOOL") {
          return errorRes(id, -32602, e.message);
        }
        return okRes(id, {
          content: [{ type: "text", text: `Lỗi công cụ ${name}: ${e?.message || e}` }],
          isError: true
        });
      }
    }

    if (method === "resources/list") {
      return okRes(id, { resources: [] });
    }
    if (method === "prompts/list") {
      return okRes(id, { prompts: [] });
    }

    return isNotification ? null : errorRes(id, -32601, `Không hỗ trợ method "${method}".`);
  } catch (e) {
    return isNotification ? null : errorRes(id, -32603, `Lỗi nội bộ: ${e?.message || e}`);
  }
}

/** Xử lý một dòng JSON (có thể là batch). Trả về chuỗi JSON để ghi ra, hoặc null. */
export async function handleLine(line, ctx = {}) {
  const trimmed = String(line || "").trim();
  if (!trimmed) return null;
  let parsed;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return JSON.stringify(errorRes(null, -32700, "Không phân tích được JSON."));
  }
  if (Array.isArray(parsed)) {
    if (!parsed.length) return JSON.stringify(errorRes(null, -32600, "Batch rỗng."));
    const out = [];
    for (const m of parsed) {
      const r = await handleMessage(m, ctx);
      if (r) out.push(r);
    }
    return out.length ? JSON.stringify(out) : null;
  }
  const res = await handleMessage(parsed, ctx);
  return res ? JSON.stringify(res) : null;
}

/** Chạy máy chủ stdio. Trả về promise kết thúc khi stdin đóng. */
export function startStdio(ctx = {}) {
  const input = ctx.input || process.stdin;
  const output = ctx.output || process.stdout;
  return new Promise((resolve) => {
    let buf = "";
    let chain = Promise.resolve();
    input.setEncoding("utf8");
    input.on("data", (chunk) => {
      buf += chunk;
      let idx;
      while ((idx = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, idx).replace(/\r$/, "");
        buf = buf.slice(idx + 1);
        if (!line.trim()) continue;
        chain = chain.then(async () => {
          const out = await handleLine(line, ctx);
          if (out !== null) output.write(out + "\n");
        });
      }
    });
    const done = () => {
      chain.then(() => {
        const rest = buf.trim();
        buf = "";
        if (rest) {
          return handleLine(rest, ctx).then((out) => {
            if (out !== null) output.write(out + "\n");
          });
        }
      }).finally(resolve);
    };
    input.on("end", done);
    input.on("close", done);
  });
}
