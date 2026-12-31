#!/usr/bin/env node
// Chạy tự động sau khi npm install aicare: cài hook, quy tắc và MCP cho ứng dụng AI đang có trên máy.
// Không hỏi, không ghi đè cấu hình khác, không làm hỏng cài đặt npm, không đòi khóa API.
// Tắt bằng biến môi trường: AICARE_SKIP_POSTINSTALL=1 (hoặc AICARE_NO_AUTOINSTALL=1).

import { runSetup } from "../src/setup/index.js";

function skipped(env) {
  return ["AICARE_SKIP_POSTINSTALL", "AICARE_NO_AUTOINSTALL"].some((k) =>
    /^(1|true|yes|co|on|bat)$/i.test(String(env[k] || "").trim())
  );
}

const env = process.env;
if (skipped(env)) {
  process.exitCode = 0;
} else {
  try {
    const res = await runSetup({
      homeDir: env.AICARE_HOME || env.HOME || env.USERPROFILE || undefined,
      env
    });
    process.stdout.write("\n" + res.summary + "\n");
  } catch (e) {
    process.stdout.write(`\naicare: bỏ qua cài tự động (${e?.message || e}). Sau khi cài xong, chạy: aicare setup\n`);
  }
  process.exitCode = 0;
}
