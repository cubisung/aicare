// Cấu hình cầu nối API aicare: đọc từ biến môi trường và/hoặc file JSON.
// Không lưu cứng khóa nào trong mã nguồn.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export const PROVIDERS = {
  openai: { label: "OpenAI", base_url: "https://api.openai.com/v1", key_required: true, key_prefix: "sk-" },
  deepseek: { label: "DeepSeek", base_url: "https://api.deepseek.com/v1", key_required: true, key_prefix: "sk-" },
  gemini: { label: "Gemini", base_url: "https://generativelanguage.googleapis.com/v1beta/openai", key_required: true, key_prefix: "AIza" },
  groq: { label: "Groq", base_url: "https://api.groq.com/openai/v1", key_required: true, key_prefix: "gsk_" },
  openrouter: { label: "OpenRouter", base_url: "https://openrouter.ai/api/v1", key_required: true, key_prefix: "sk-or-" },
  ollama: { label: "Ollama (máy nhà)", base_url: "http://127.0.0.1:11434/v1", key_required: false, key_prefix: null },
  custom: { label: "Tự cấu hình (OpenAI-compatible)", base_url: "", key_required: false, key_prefix: null }
};

const PLACEHOLDER_RE = /(khoa[-_ ]?cua[-_ ]?ban|your[-_ ]?(api[-_ ]?)?key|changeme|placeholder|example|dien[-_ ]?khoa|nhap[-_ ]?khoa|x{3,}|\.\.\.|<[^>]*>)/i;

function parseBool(v, fallback) {
  if (v === undefined || v === null || v === "") return fallback;
  if (typeof v === "boolean") return v;
  const s = String(v).trim().toLowerCase();
  if (["1", "true", "yes", "co", "bat", "on"].includes(s)) return true;
  if (["0", "false", "no", "khong", "tat", "off"].includes(s)) return false;
  return fallback;
}

function resolveHome(env) {
  return env?.AICARE_HOME || env?.HOME || env?.USERPROFILE || os.homedir();
}

/** Kiểm tra định dạng khóa API. Trả về chuỗi lỗi hoặc null nếu hợp lệ/không cần khóa. */
export function validateApiKey(key, provider) {
  const preset = PROVIDERS[provider] || {};
  const k = typeof key === "string" ? key.trim() : "";
  if (!k) {
    return preset.key_required
      ? `Thiếu khóa API cho ${preset.label || provider}. Đặt biến môi trường AICARE_BRIDGE_API_KEY hoặc "api_key" trong file cấu hình.`
      : null;
  }
  if (/\s/.test(k)) return "Khóa API sai định dạng: không được chứa khoảng trắng hay xuống dòng.";
  const min = preset.key_required ? 8 : 3;
  if (k.length < min || k.length > 512) return `Khóa API sai định dạng: cần từ ${min} đến 512 ký tự.`;
  if (!/^[A-Za-z0-9._-]+$/.test(k)) return "Khóa API sai định dạng: chỉ được chứa chữ, số và . _ - (không có ký tự lạ).";
  if (PLACEHOLDER_RE.test(k)) return "Khóa API trông như khóa mẫu/giữ chỗ, không phải khóa thật.";
  if (preset.key_prefix && !k.startsWith(preset.key_prefix)) {
    return `Khóa API cho ${preset.label} phải bắt đầu bằng "${preset.key_prefix}".`;
  }
  return null;
}

/** Che khóa khi hiển thị. */
export function redactKey(key) {
  const k = String(key || "");
  if (!k) return "(không dùng)";
  if (k.length <= 8) return k.slice(0, 1) + "***";
  return `${k.slice(0, 4)}…${k.slice(-4)}`;
}

/** Tìm file cấu hình: tham số file -> env -> .aicare/bridge.json -> ~/.aicare/bridge.json. */
export function findConfigFile({ cwd, env, file } = {}) {
  const home = resolveHome(env || {});
  const candidates = [];
  if (file) candidates.push(path.resolve(cwd || process.cwd(), file));
  else {
    if (env?.AICARE_BRIDGE_CONFIG) candidates.push(path.resolve(cwd || process.cwd(), env.AICARE_BRIDGE_CONFIG));
    candidates.push(path.join(cwd || process.cwd(), ".aicare", "bridge.json"));
    candidates.push(path.join(home, ".aicare", "bridge.json"));
  }
  for (const c of candidates) {
    try {
      if (fs.statSync(c).isFile()) return c;
    } catch {
      /* không có */
    }
  }
  return null;
}

/** Đọc cấu hình (file rồi ghi đè bằng biến môi trường). Chưa kiểm định dạng. */
export function loadBridgeConfig({ cwd = process.cwd(), env = process.env, file } = {}) {
  let raw = {};
  let source = "biến môi trường";
  let fileError = null;
  const cfgFile = findConfigFile({ cwd, env, file });
  if (file && !cfgFile) {
    fileError = `Không tìm thấy file cấu hình: ${file}`;
  } else if (cfgFile) {
    try {
      const parsed = JSON.parse(fs.readFileSync(cfgFile, "utf8").replace(/^\uFEFF/, ""));
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        raw = parsed;
        source = cfgFile;
      } else {
        fileError = `File cấu hình không phải đối tượng JSON: ${cfgFile}`;
      }
    } catch (e) {
      fileError = `Không đọc được file cấu hình ${cfgFile}: ${e.message}`;
    }
  }
  const e = env || {};
  const provider = String(e.AICARE_BRIDGE_PROVIDER || raw.provider || "openai").trim().toLowerCase();
  const preset = PROVIDERS[provider] || {};
  const pick = (name, envName, fallback) => (e[envName] !== undefined && e[envName] !== "" ? e[envName] : raw[name] !== undefined && raw[name] !== "" ? raw[name] : fallback);
  const config = {
    provider,
    api_key: String(pick("api_key", "AICARE_BRIDGE_API_KEY", "")).trim(),
    base_url: String(pick("base_url", "AICARE_BRIDGE_BASE_URL", preset.base_url || "")).trim(),
    model: String(pick("model", "AICARE_BRIDGE_MODEL", "")).trim(),
    tools_enabled: parseBool(pick("tools_enabled", "AICARE_BRIDGE_TOOLS", true), true),
    max_revisions: Number(pick("max_revisions", "AICARE_BRIDGE_MAX_REVISIONS", 2)),
    host: String(pick("host", "AICARE_BRIDGE_HOST", "127.0.0.1")).trim(),
    port: Number(pick("port", "AICARE_BRIDGE_PORT", 3612)),
    source
  };
  return { config, file: cfgFile, file_error: fileError };
}

/** Kiểm định dạng cấu hình. Trả về mảng lỗi (rỗng = hợp lệ). */
export function validateBridgeConfig(config = {}) {
  const errors = [];
  const preset = PROVIDERS[config.provider];
  if (!preset) {
    errors.push(`Nhà cung cấp không hỗ trợ: "${config.provider}". Chọn một trong: ${Object.keys(PROVIDERS).join(", ")}.`);
  }
  const base = String(config.base_url || "").trim();
  if (!base) {
    errors.push("Thiếu base_url. Với nhà cung cấp 'custom', đặt AICARE_BRIDGE_BASE_URL hoặc \"base_url\" trong file cấu hình.");
  } else {
    try {
      const u = new URL(base);
      if (!/^https?:$/.test(u.protocol)) throw new Error("protocol");
    } catch {
      errors.push("base_url sai định dạng: phải là địa chỉ http:// hoặc https:// hợp lệ.");
    }
  }
  const keyErr = validateApiKey(config.api_key, config.provider);
  if (keyErr) errors.push(keyErr);
  const rev = config.max_revisions;
  if (!Number.isInteger(rev) || rev < 0 || rev > 5) errors.push("max_revisions phải là số nguyên từ 0 đến 5 (mặc định 2).");
  if (!Number.isInteger(config.port) || config.port < 1 || config.port > 65535) errors.push("port phải là số nguyên từ 1 đến 65535.");
  if (!config.host || typeof config.host !== "string") errors.push("host không hợp lệ.");
  return errors;
}

/** Đọc + kiểm cấu hình. */
export function resolveBridgeConfig({ cwd = process.cwd(), env = process.env, file } = {}) {
  const loaded = loadBridgeConfig({ cwd, env, file });
  const errors = [];
  if (loaded.file_error) errors.push(loaded.file_error);
  errors.push(...validateBridgeConfig(loaded.config));
  return { config: loaded.config, errors, file: loaded.file, source: loaded.config.source };
}

/** Câu hướng dẫn ngắn khi cấu hình sai. */
export function bridgeHelp() {
  return [
    "Cách cấu hình cầu nối (chọn một):",
    "  1) Biến môi trường:",
    "     AICARE_BRIDGE_PROVIDER=openai|deepseek|gemini|groq|openrouter|ollama|custom",
    "     AICARE_BRIDGE_API_KEY=<khóa của bạn>",
    "     AICARE_BRIDGE_MODEL=<tên model>            (tùy chọn; client có thể tự gửi model)",
    "     AICARE_BRIDGE_BASE_URL=<địa chỉ>          (bắt buộc với 'custom', tùy chọn với còn lại)",
    "  2) File .aicare/bridge.json trong thư mục dự án (hoặc ~/.aicare/bridge.json), ví dụ:",
    "     { \"provider\": \"deepseek\", \"api_key\": \"...\", \"model\": \"deepseek-chat\" }",
    "  Đừng đưa file chứa khóa thật lên git. Khóa chỉ đọc từ máy bạn, không gửi đi đâu khác ngoài nhà cung cấp bạn chọn."
  ].join("\n");
}
