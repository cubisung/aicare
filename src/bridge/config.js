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
  lmstudio: { label: "LM Studio (máy nhà)", base_url: "http://127.0.0.1:1234/v1", key_required: false, key_prefix: null },
  custom: { label: "Tự cấu hình (OpenAI-compatible)", base_url: "", key_required: false, key_prefix: null }
};

// Biến môi trường khóa nhà cung cấp có sẵn trên máy (cầu nối tự dò, người dùng không phải nhập gì).
export const ENV_KEY_PROVIDERS = [
  { env: "OPENAI_API_KEY", provider: "openai" },
  { env: "DEEPSEEK_API_KEY", provider: "deepseek" },
  { env: "GEMINI_API_KEY", provider: "gemini" },
  { env: "GOOGLE_API_KEY", provider: "gemini" },
  { env: "GROQ_API_KEY", provider: "groq" },
  { env: "OPENROUTER_API_KEY", provider: "openrouter" }
];

// Nhà cung cấp chạy ngay trên máy: dò cổng mặc định, không cần khóa.
export const LOCAL_PROVIDERS = [
  {
    provider: "ollama",
    label: "Ollama",
    probe_url: "http://127.0.0.1:11434/api/tags",
    base_url: "http://127.0.0.1:11434/v1",
    pickModel: (data) => {
      const m = Array.isArray(data?.models) ? data.models[0] : null;
      return m ? String(m.name || m.model || "") : "";
    }
  },
  {
    provider: "lmstudio",
    label: "LM Studio",
    probe_url: "http://127.0.0.1:1234/v1/models",
    base_url: "http://127.0.0.1:1234/v1",
    pickModel: (data) => {
      const m = Array.isArray(data?.data) ? data.data[0] : null;
      return m ? String(m.id || "") : "";
    }
  }
];

/** Tìm khóa nhà cung cấp trong các biến môi trường có sẵn (OPENAI_API_KEY, DEEPSEEK_API_KEY...). */
export function pickProviderKeyFromEnv(provider, env = process.env) {
  const e = env || {};
  for (const c of ENV_KEY_PROVIDERS) {
    if (c.provider !== provider) continue;
    const raw = e[c.env];
    if (!raw || !String(raw).trim()) continue;
    const key = String(raw).trim();
    if (validateApiKey(key, provider)) continue;
    return { key, env: c.env, provider };
  }
  return null;
}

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
  const providerExplicit = !!(String(e.AICARE_BRIDGE_PROVIDER || raw.provider || "").trim());
  const provider = String(e.AICARE_BRIDGE_PROVIDER || raw.provider || "openai").trim().toLowerCase();
  const preset = PROVIDERS[provider] || {};
  const pick = (name, envName, fallback) => (e[envName] !== undefined && e[envName] !== "" ? e[envName] : raw[name] !== undefined && raw[name] !== "" ? raw[name] : fallback);
  let apiKey = String(pick("api_key", "AICARE_BRIDGE_API_KEY", "")).trim();
  let keyEnvName = null;
  if (!apiKey) {
    const found = pickProviderKeyFromEnv(provider, e);
    if (found) {
      apiKey = found.key;
      keyEnvName = found.env;
    }
  }
  const config = {
    provider,
    provider_explicit: providerExplicit,
    api_key: apiKey,
    base_url: String(pick("base_url", "AICARE_BRIDGE_BASE_URL", preset.base_url || "")).trim(),
    model: String(pick("model", "AICARE_BRIDGE_MODEL", "")).trim(),
    tools_enabled: parseBool(pick("tools_enabled", "AICARE_BRIDGE_TOOLS", true), true),
    max_revisions: Number(pick("max_revisions", "AICARE_BRIDGE_MAX_REVISIONS", 2)),
    host: String(pick("host", "AICARE_BRIDGE_HOST", "127.0.0.1")).trim(),
    port: Number(pick("port", "AICARE_BRIDGE_PORT", 3612)),
    source: keyEnvName ? `${source} + ${keyEnvName}` : source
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

/**
 * Tự dò nhà cung cấp có sẵn trên máy: biến môi trường khóa (OPENAI_API_KEY, DEEPSEEK_API_KEY...)
 * trước, sau đó Ollama cổng 11434 và LM Studio cổng 1234. Không bắt người dùng nhập gì.
 */
export async function detectBridgeProvider({ env = process.env, fetchImpl = globalThis.fetch, timeoutMs = 1200 } = {}) {
  const e = env || {};
  const notes = [];
  for (const c of ENV_KEY_PROVIDERS) {
    const raw = e[c.env];
    if (!raw || !String(raw).trim()) continue;
    const key = String(raw).trim();
    const err = validateApiKey(key, c.provider);
    if (err) {
      notes.push(`${c.env} có nhưng không dùng được: ${err}`);
      continue;
    }
    return {
      found: true,
      provider: c.provider,
      api_key: key,
      base_url: "",
      model: String(e.AICARE_BRIDGE_MODEL || "").trim(),
      via: `biến môi trường ${c.env}`,
      notes
    };
  }
  if (typeof fetchImpl === "function") {
    for (const lp of LOCAL_PROVIDERS) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const res = await fetchImpl(lp.probe_url, { method: "GET", headers: { Accept: "application/json" }, signal: controller.signal });
        if (res && res.ok) {
          let data = null;
          try {
            data = await res.json();
          } catch {
            /* không đọc được danh sách model */
          }
          const model = lp.pickModel(data) || "";
          return {
            found: true,
            provider: lp.provider,
            api_key: "",
            base_url: lp.base_url,
            model: String(e.AICARE_BRIDGE_MODEL || "").trim() || model,
            via: `${lp.label} tại ${lp.probe_url}`,
            notes
          };
        }
      } catch {
        /* không có ứng dụng này trên máy */
      } finally {
        clearTimeout(timer);
      }
    }
  }
  return { found: false, provider: null, api_key: "", base_url: "", model: "", via: null, notes };
}

/**
 * Đọc cấu hình cầu nối, tự dò nhà cung cấp nếu người dùng không chỉ định.
 * Nếu không tìm thấy nhà cung cấp nào thì báo rõ: cầu nối không bắt buộc, phần còn lại vẫn tự chạy.
 */
export async function resolveBridgeConfigAuto({ cwd = process.cwd(), env = process.env, file, fetchImpl = globalThis.fetch, timeoutMs } = {}) {
  const loaded = loadBridgeConfig({ cwd, env, file });
  const errors = [];
  if (loaded.file_error) errors.push(loaded.file_error);
  const config = loaded.config;
  if (config.provider_explicit) {
    errors.push(...validateBridgeConfig(config));
    return { config, errors, file: loaded.file, source: config.source, auto: false, detected: null };
  }
  const detected = await detectBridgeProvider({ env: env || {}, fetchImpl, timeoutMs });
  if (!detected.found) {
    errors.push(
      "Không tìm thấy nhà cung cấp có sẵn trên máy: chưa có Ollama (cổng 11434), LM Studio (cổng 1234), cũng chưa có biến OPENAI_API_KEY / DEEPSEEK_API_KEY / GEMINI_API_KEY / GROQ_API_KEY / OPENROUTER_API_KEY hợp lệ. Cầu nối KHÔNG bắt buộc: các công cụ bảo vệ của aicare vẫn chạy tại máy, không cần khóa API. Muốn dùng cầu nối thì cài Ollama (hoặc LM Studio) hoặc đặt biến môi trường khóa nhà cung cấp."
    );
    return { config, errors, file: loaded.file, source: "tự dò", auto: true, detected };
  }
  const preset = PROVIDERS[detected.provider] || {};
  const merged = {
    ...config,
    provider: detected.provider,
    api_key: detected.api_key,
    base_url: detected.base_url || preset.base_url || "",
    model: String(config.model || detected.model || "").trim()
  };
  merged.source = `tự dò: ${detected.via}`;
  errors.push(...validateBridgeConfig(merged));
  return { config: merged, errors, file: loaded.file, source: merged.source, auto: true, detected };
}

/** Câu hướng dẫn ngắn khi cấu hình sai. */
export function bridgeHelp() {
  return [
    "Cầu nối KHÔNG bắt buộc. Các công cụ bảo vệ chính (guard_text, self_check, task_state, check_facts phần cục bộ,",
    "vn_context, effort_hint) chạy hoàn toàn tại máy, không cần khóa API, không cần cầu nối.",
    "Cầu nối tự dò nhà cung cấp có sẵn trên máy (không cần nhập gì):",
    "  1) Biến môi trường đã có: OPENAI_API_KEY, DEEPSEEK_API_KEY, GEMINI_API_KEY, GROQ_API_KEY, OPENROUTER_API_KEY",
    "  2) Ollama tại http://127.0.0.1:11434 hoặc LM Studio tại http://127.0.0.1:1234",
    "Muốn chỉ định rõ (tùy chọn):",
    "  AICARE_BRIDGE_PROVIDER=openai|deepseek|gemini|groq|openrouter|ollama|lmstudio|custom",
    "  AICARE_BRIDGE_MODEL=<tên model>            (tùy chọn; client có thể tự gửi model)",
    "  AICARE_BRIDGE_BASE_URL=<địa chỉ>          (bắt buộc với 'custom')",
    "  AICARE_BRIDGE_API_KEY=<khóa>              (chỉ khi không dùng biến khóa có sẵn của nhà cung cấp)",
    "  File cấu hình (tùy chọn): .aicare/bridge.json hoặc ~/.aicare/bridge.json"
  ].join("\n");
}
