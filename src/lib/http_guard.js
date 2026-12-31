// Chặn trang web lạ / DNS rebinding gọi vào máy chủ HTTP cục bộ của aicare.
// Không có token: chỉ nhận Host và Origin là máy cục bộ. Có AICARE_HTTP_TOKEN: bắt buộc Bearer đúng token.

import crypto from "node:crypto";

const LOOPBACK = new Set(["localhost", "127.0.0.1", "::1"]);

function hostnameOf(value) {
  try {
    return new URL(value).hostname.replace(/^\[|\]$/g, "").toLowerCase();
  } catch {
    return "";
  }
}

export function isLoopbackHost(host) {
  return LOOPBACK.has(String(host || "").replace(/^\[|\]$/g, "").toLowerCase());
}

export function httpToken(env = process.env) {
  return String(env?.AICARE_HTTP_TOKEN || "").trim();
}

/** Lý do không được mở cổng, hoặc null nếu được. */
export function bindError(host, env = process.env) {
  if (isLoopbackHost(host)) return null;
  if (httpToken(env).length >= 16) return null;
  return `Từ chối nghe tại "${host}": ra ngoài máy cục bộ thì phải đặt AICARE_HTTP_TOKEN (ít nhất 16 ký tự).`;
}

function sameToken(a, b) {
  const ha = crypto.createHash("sha256").update(a).digest();
  const hb = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}

/** Kiểm một yêu cầu HTTP. Trả về {status, message} nếu phải từ chối, null nếu cho qua. */
export function rejectRequest(req, env = process.env) {
  const headers = req.headers || {};
  const token = httpToken(env);
  if (token) {
    const m = /^Bearer\s+(.+)$/i.exec(String(headers.authorization || ""));
    if (!m || !sameToken(m[1].trim(), token)) return { status: 401, message: "Thiếu hoặc sai token (Authorization: Bearer ...)." };
  } else if (!isLoopbackHost(hostnameOf(`http://${headers.host || ""}`))) {
    return { status: 403, message: "Host không phải máy cục bộ. Muốn gọi từ xa phải đặt AICARE_HTTP_TOKEN." };
  }
  const origin = headers.origin;
  if (origin !== undefined && !token) {
    // file:// và app:// là ứng dụng trên máy (Electron); "null" và http(s) lạ thì từ chối.
    const local = /^(file|app):\/\//i.test(origin) || isLoopbackHost(hostnameOf(origin));
    if (!local) return { status: 403, message: "Origin không được phép." };
  }
  if (req.method === "POST" && !/^application\/json\b/i.test(String(headers["content-type"] || ""))) {
    return { status: 415, message: "Chỉ nhận Content-Type: application/json." };
  }
  return null;
}
