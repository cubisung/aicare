// Chạy lệnh kiểm tra (test, git diff...) có giới hạn thời gian và bộ nhớ đệm đầu ra.

import { spawn } from "node:child_process";

export const COMMAND_OFF = "Lệnh kiểm bị tắt trên cổng HTTP/cầu nối (bật bằng AICARE_HTTP_ALLOW_COMMAND=1 hoặc AICARE_BRIDGE_ALLOW_COMMAND=1).";

/**
 * @param {string|string[]} command Chuỗi lệnh (chạy qua sh) hoặc mảng [lệnh, ...tham số].
 * @param {{cwd?: string, timeoutMs?: number, env?: object, maxOutput?: number}} opts
 * @returns {Promise<{exit_code: number|null, timed_out: boolean, output: string, output_tail: string, error?: string}>}
 */
export function runCommand(command, opts = {}) {
  const { cwd = process.cwd(), timeoutMs = 60000, env = process.env, maxOutput = 20000 } = opts;
  return new Promise((resolve) => {
    const childEnv = { ...process.env, ...env };
    const isArr = Array.isArray(command);
    if (!isArr && (typeof command !== "string" || !command.trim())) {
      resolve({ exit_code: null, timed_out: false, output: "", output_tail: "", error: "Lệnh rỗng." });
      return;
    }
    if (isArr && (!command.length || !command[0])) {
      resolve({ exit_code: null, timed_out: false, output: "", output_tail: "", error: "Lệnh rỗng." });
      return;
    }
    let child;
    try {
      child = isArr
        ? spawn(command[0], command.slice(1).map(String), { cwd, env: childEnv, shell: false, windowsHide: true })
        : spawn(command, { cwd, env: childEnv, shell: true, windowsHide: true });
    } catch (e) {
      resolve({ exit_code: null, timed_out: false, output: "", output_tail: "", error: String(e.message || e) });
      return;
    }
    let out = "";
    let done = false;
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      try {
        child.kill("SIGKILL");
      } catch {
        /* bỏ qua */
      }
    }, timeoutMs);
    if (timer.unref) timer.unref();

    const append = (chunk) => {
      if (out.length < maxOutput * 2) out += chunk.toString("utf8");
    };
    child.stdout.on("data", append);
    child.stderr.on("data", append);

    const finish = (code, error) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      const text = out.length > maxOutput ? out.slice(-maxOutput) : out;
      resolve({
        exit_code: code,
        timed_out: timedOut,
        output: text,
        output_tail: text.slice(-1500),
        ...(error ? { error } : {}),
        ...(timedOut ? { error: `Hết thời gian ${timeoutMs}ms.` } : {})
      });
    };
    child.on("error", (e) => finish(null, String(e.message || e)));
    child.on("close", (code) => finish(code));
  });
}
