// Ghi nhật ký hoạt động của aicare trong .aicare/ (JSONL).
// Dùng để hook biết AI đã gọi self_check chưa, và để lưu log các lần bị chặn.

import fs from "node:fs";
import path from "node:path";

export function aicareDir(cwd) {
  return path.join(cwd, ".aicare");
}

/** Ghi thêm một dòng JSON vào file. Trả về true/false, không ném lỗi. */
export function appendJsonl(file, obj) {
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.appendFileSync(file, JSON.stringify({ at: new Date().toISOString(), ...obj }) + "\n", "utf8");
    return true;
  } catch {
    return false;
  }
}

/** Đọc tối đa `limit` dòng JSON cuối. Bỏ qua dòng hỏng. */
export function readJsonl(file, limit = 500) {
  try {
    const lines = fs.readFileSync(file, "utf8").split(/\r?\n/).filter(Boolean);
    const out = [];
    for (const l of lines.slice(-limit)) {
      try {
        out.push(JSON.parse(l));
      } catch {
        /* bỏ dòng hỏng */
      }
    }
    return out;
  } catch {
    return [];
  }
}

export function activityFile(cwd) {
  return path.join(aicareDir(cwd), "activity.jsonl");
}

export function logActivity(cwd, event) {
  if (!cwd) return false;
  return appendJsonl(activityFile(cwd), event);
}

export function readActivity(cwd) {
  if (!cwd) return [];
  return readJsonl(activityFile(cwd));
}
