// Giới hạn việc đọc file trong thư mục dự án (đã giải symlink).
// Thêm thư mục khác: AICARE_ALLOWED_DIRS, cách nhau bằng ":" (Linux/macOS) hoặc ";" (Windows).

import fs from "node:fs";
import path from "node:path";

function real(p) {
  try {
    return fs.realpathSync(p);
  } catch {
    return path.resolve(p);
  }
}

function inside(root, target) {
  const rel = path.relative(root, target);
  return rel === "" || (rel !== ".." && !rel.startsWith(".." + path.sep) && !path.isAbsolute(rel));
}

/** Trả về đường dẫn thật nếu nằm trong phạm vi cho phép; ném lỗi OUTSIDE_PROJECT nếu không. */
export function safePath(cwd, rel, env = process.env) {
  const target = real(path.resolve(cwd, rel));
  const extra = String(env?.AICARE_ALLOWED_DIRS || "").split(path.delimiter).map((s) => s.trim()).filter(Boolean);
  // So cả gốc đã giải symlink lẫn gốc nguyên dạng: file chưa tồn tại thì không giải symlink được.
  const roots = [cwd, ...extra].map(real);
  const exists = fs.existsSync(target);
  if (roots.some((r) => inside(r, target)) || (!exists && inside(path.resolve(cwd), target))) return target;
  throw Object.assign(new Error("nằm ngoài thư mục dự án (thêm thư mục bằng AICARE_ALLOWED_DIRS)"), { code: "OUTSIDE_PROJECT" });
}
