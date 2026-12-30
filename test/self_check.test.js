import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { selfCheck } from "../src/tools/self_check.js";
import { taskState } from "../src/tools/task_state.js";
import { runCommand } from "../src/lib/run.js";

function tmpDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "aicare-selfcheck-"));
}

const OK_CMD = ["node", "-e", "console.log('ok')"];

test("self_check: không có điều kiện và không có mục kiểm thì không được báo xong", async () => {
  const r = await selfCheck({ include_diff: false }, { cwd: tmpDir(), env: {} });
  assert.equal(r.overall, "không đạt");
  assert.equal(r.can_finish, false);
  assert.ok(r.warnings.some((w) => /Chưa có .aicare\/state.json/.test(w)));
  assert.ok(r.warnings.some((w) => /Chưa đủ căn cứ/.test(w)));
});

test("self_check: điều kiện trong sổ việc có lệnh kiểm đạt thì overall = đạt", async () => {
  const cwd = tmpDir();
  taskState({ action: "init", goal: "Sửa guard", criteria: ["Có test cho guard_text"], steps: ["Viết test"] }, { cwd });
  taskState({ action: "update_step", id: "s1", status: "done", evidence: "test/guard_text.test.js: 12 test pass" }, { cwd });
  const r = await selfCheck(
    {
      checks: [
        { name: "node --test test/guard_text.test.js", type: "command", command: OK_CMD },
        { name: "guard_text", type: "manual", passed: true, evidence: "test/guard_text.test.js" }
      ],
      include_diff: false
    },
    { cwd, env: {} }
  );
  assert.equal(r.overall, "đạt");
  assert.equal(r.can_finish, true);
  assert.match(r.table, /\| 1 \| Có test cho guard_text \| đạt \|/);
  const reqItem = r.items.find((it) => it.requirement === "Có test cho guard_text");
  assert.equal(reqItem.status, "đạt");
  assert.match(reqItem.evidence, /node --test/);
});

test("self_check: điều kiện không có bằng chứng nào khớp thì thiếu bằng chứng và không được báo xong", async () => {
  const cwd = tmpDir();
  taskState({ action: "init", goal: "Làm nút in", criteria: ["Có nút in phiếu nhập"], steps: ["Làm nút in"] }, { cwd });
  const r = await selfCheck(
    { checks: [{ name: "node -e console.log('ok')", type: "command", command: OK_CMD }], include_diff: false },
    { cwd, env: {} }
  );
  assert.equal(r.can_finish, false);
  assert.equal(r.overall, "không đạt");
  const item = r.items.find((it) => it.requirement === "Có nút in phiếu nhập");
  assert.equal(item.status, "thiếu bằng chứng");
  assert.match(r.table, /thiếu bằng chứng/);
});

test("self_check: lệnh kiểm thất bại thì điều kiện không đạt", async () => {
  const r = await selfCheck(
    {
      requirements: ["Test tính tồn kho"],
      checks: [{ name: "Test tính tồn kho", type: "command", command: ["node", "-e", "process.exit(1)"] }],
      include_diff: false
    },
    { cwd: tmpDir(), env: {} }
  );
  assert.equal(r.can_finish, false);
  assert.equal(r.checks[0].status, "không đạt");
  assert.equal(r.items.find((it) => it.requirement === "Test tính tồn kho").status, "không đạt");
  assert.equal(r.checks[0].exit_code, 1);
});

test("self_check: mục tự đánh giá không có bằng chứng thì bị từ chối", async () => {
  const r = await selfCheck(
    {
      requirements: ["Giao diện dễ dùng"],
      checks: [{ name: "Giao diện dễ dùng", type: "manual", passed: true }],
      include_diff: false
    },
    { cwd: tmpDir(), env: {} }
  );
  assert.equal(r.checks[0].status, "thiếu bằng chứng");
  assert.equal(r.can_finish, false);
  assert.match(r.checks[0].evidence, /bằng chứng/);
});

test("self_check: bước đã đánh dấu xong nhưng thiếu bằng chứng thì chặn báo xong", async () => {
  const cwd = tmpDir();
  taskState({ action: "init", goal: "Làm trang nhập hàng", criteria: ["Có trang nhập hàng"], steps: ["Làm trang nhập hàng"] }, { cwd });
  taskState({ action: "update_step", id: "s1", status: "done" }, { cwd });
  const r = await selfCheck(
    {
      checks: [{ name: "Có trang nhập hàng", type: "manual", passed: true, evidence: "src/nhap-hang.js" }],
      include_diff: false
    },
    { cwd, env: {} }
  );
  assert.equal(r.can_finish, false);
  const stepItem = r.items.find((it) => it.kind === "step");
  assert.ok(stepItem);
  assert.equal(stepItem.status, "thiếu bằng chứng");
});

test("self_check: kiểm tra file (contains) đạt và không đạt", async () => {
  const cwd = tmpDir();
  fs.writeFileSync(path.join(cwd, "README.md"), "# Dự án\nCó phần Sổ việc.\n");
  const ok = await selfCheck(
    {
      requirements: ["README có phần sổ việc"],
      checks: [{ name: "README có phần sổ việc", type: "file", path: "README.md", contains: "Sổ việc" }],
      include_diff: false
    },
    { cwd, env: {} }
  );
  assert.equal(ok.overall, "đạt");
  assert.match(ok.checks[0].evidence, /README\.md:2/);
  const bad = await selfCheck(
    {
      requirements: ["README có phần sổ việc"],
      checks: [{ name: "README có phần sổ việc", type: "file", path: "README.md", contains: "Không có dòng này" }],
      include_diff: false
    },
    { cwd, env: {} }
  );
  assert.equal(bad.overall, "không đạt");
  assert.equal(bad.checks[0].status, "không đạt");
});

test("self_check: đọc diff git và liệt kê file thay đổi", async () => {
  const cwd = tmpDir();
  const init = await runCommand(["git", "init"], { cwd, timeoutMs: 10000 });
  const canGit = init.exit_code === 0;
  if (!canGit) return;
  fs.writeFileSync(path.join(cwd, "moi.txt"), "nội dung mới\n");
  const r = await selfCheck(
    {
      requirements: ["Có file mới"],
      checks: [{ name: "Có file mới", type: "manual", passed: true, evidence: "moi.txt" }]
    },
    { cwd, env: {} }
  );
  assert.equal(r.diff.available, true);
  assert.ok(r.diff.changed_files.some((l) => l.includes("moi.txt")));
  assert.equal(r.can_finish, true);
});

test("self_check: gắn mục kiểm với điều kiện bằng số thứ tự (covers)", async () => {
  const r = await selfCheck(
    {
      requirements: ["Xuất được báo cáo Excel", "In được phiếu"],
      checks: [
        { name: "kiểm tra 1", type: "command", command: OK_CMD, covers: 1 },
        { name: "kiểm tra 2", type: "command", command: ["node", "-e", "process.exit(2)"], covers: 2 }
      ],
      include_diff: false
    },
    { cwd: tmpDir(), env: {} }
  );
  assert.equal(r.items.find((it) => it.requirement === "Xuất được báo cáo Excel").status, "đạt");
  assert.equal(r.items.find((it) => it.requirement === "In được phiếu").status, "không đạt");
  assert.equal(r.can_finish, false);
});
