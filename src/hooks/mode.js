// Chế độ hook: tat (không làm gì) / nhac (hiện nhắc cho người dùng, không tốn lượt AI) / chan (bắt AI sửa, tốn thêm lượt AI).
// Thứ tự ưu tiên: AICARE_HOOK_MODE -> <dự án>/.aicare/config.json -> ~/.aicare/config.json -> nhac.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { stripDiacritics } from "../lib/text.js";

export const DEFAULT_MODE = "nhac";
const ALIASES = { tat: "tat", off: "tat", nhac: "nhac", warn: "nhac", chan: "chan", block: "chan" };

export function parseMode(v) {
  return ALIASES[stripDiacritics(String(v ?? "")).trim().toLowerCase()] || null;
}

function homeOf(env) {
  return env?.AICARE_HOME || env?.HOME || env?.USERPROFILE || os.homedir();
}

export function configFile(dir) {
  return path.join(dir, ".aicare", "config.json");
}

function readConfig(file) {
  try {
    const d = JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
    return d && typeof d === "object" && !Array.isArray(d) ? d : {};
  } catch {
    return {};
  }
}

export function resolveMode({ cwd, env = process.env } = {}) {
  const fromEnv = parseMode(env?.AICARE_HOOK_MODE);
  if (fromEnv) return { mode: fromEnv, source: "AICARE_HOOK_MODE" };
  for (const file of [configFile(cwd), configFile(homeOf(env))]) {
    const m = parseMode(readConfig(file).hook_mode);
    if (m) return { mode: m, source: file };
  }
  return { mode: DEFAULT_MODE, source: "mặc định" };
}

export function saveMode({ mode, cwd, env = process.env, global: isGlobal = false }) {
  const file = configFile(isGlobal ? homeOf(env) : cwd);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ ...readConfig(file), hook_mode: mode }, null, 2) + "\n", "utf8");
  return file;
}
