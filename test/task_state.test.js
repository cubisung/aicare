import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { taskState } from "../src/tools/task_state.js";
import { loadState } from "../src/lib/state.js";

function tmpDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "aicare-state-"));
}

test("task_state: chưa có sổ thì get trả về sổ trống, add_steps báo cần init", () => {
  const cwd = tmpDir();
  const g = taskState({ action: "get" }, { cwd });
  assert.equal(g.ok, true);
  assert.equal(g.existed, false);
  assert.equal(g.state.goal, "");
  const a = taskState({ action: "add_steps", steps: ["Làm A"] }, { cwd });
  assert.equal(a.ok, false);
  assert.match(a.error, /init/);
});

test("task_state: init tạo .aicare/state.json với mục tiêu, yêu cầu gốc, điều kiện, bước", () => {
  const cwd = tmpDir();
  const r = taskState(
    {
      action: "init",
      goal: "Làm trang quản lý kho",
      original_request: "Làm giúp tôi trang quản lý kho cho quán cà phê nhỏ, chữ to, dùng điện thoại.",
      criteria: ["Có trang nhập hàng", "Có test tính tồn kho"],
      steps: ["Khảo sát", "Làm trang nhập hàng"]
    },
    { cwd }
  );
  assert.equal(r.ok, true);
  assert.equal(r.created, true);
  assert.equal(r.state.steps.length, 2);
  assert.equal(r.state.steps[0].id, "s1");
  const file = path.join(cwd, ".aicare", "state.json");
  assert.ok(fs.existsSync(file));
  const raw = JSON.parse(fs.readFileSync(file, "utf8"));
  assert.equal(raw.goal, "Làm trang quản lý kho");
  assert.equal(raw.original_request, "Làm giúp tôi trang quản lý kho cho quán cà phê nhỏ, chữ to, dùng điện thoại.");
});

test("task_state: init lần hai không ghi đè, force thì ghi đè", () => {
  const cwd = tmpDir();
  taskState({ action: "init", goal: "Việc cũ" }, { cwd });
  const again = taskState({ action: "init", goal: "Việc mới" }, { cwd });
  assert.equal(again.created, false);
  assert.equal(again.state.goal, "Việc cũ");
  assert.match(again.message, /đã tồn tại/);
  const forced = taskState({ action: "init", goal: "Việc mới", force: true }, { cwd });
  assert.equal(forced.created, true);
  assert.equal(forced.state.goal, "Việc mới");
});

test("task_state: init thiếu goal thì báo lỗi", () => {
  const r = taskState({ action: "init" }, { cwd: tmpDir() });
  assert.equal(r.ok, false);
  assert.match(r.error, /goal/);
});

test("task_state: cập nhật bước xong kèm bằng chứng, review tính đúng tiến độ và điều kiện", () => {
  const cwd = tmpDir();
  taskState({ action: "init", goal: "Sửa lỗi đăng nhập", criteria: ["Có test cho đăng nhập", "Chạy test toàn bộ dự án"], steps: ["Tìm lỗi", "Sửa lỗi", "Viết test"] }, { cwd });
  const added = taskState({ action: "add_steps", steps: ["Chạy test toàn bộ"] }, { cwd });
  assert.equal(added.added[0].id, "s4");
  taskState({ action: "update_step", id: "s1", status: "done", evidence: "log lỗi ở auth.js:42" }, { cwd });
  taskState({ action: "update_step", id: "s2", status: "done", evidence: "sửa auth.js:42" }, { cwd });
  taskState({ action: "update_step", id: "s3", status: "done", evidence: "thêm test đăng nhập, 5 test pass" }, { cwd });
  const rv = taskState({ action: "review" }, { cwd });
  assert.equal(rv.review.progress.done, 3);
  assert.equal(rv.review.progress.total, 4);
  assert.equal(rv.review.progress.percent, 75);
  const cTest = rv.review.criteria_status.find((c) => c.criterion === "Có test cho đăng nhập");
  assert.equal(cTest.covered, true);
  const cRun = rv.review.criteria_status.find((c) => c.criterion === "Chạy test toàn bộ dự án");
  assert.equal(cRun.covered, false, "chưa chạy test toàn bộ thì chưa được coi là xong");
  assert.ok(rv.review.next_actions.some((a) => a.includes("Chạy test toàn bộ dự án")));
});

test("task_state: bước xong thiếu bằng chứng bị cảnh báo", () => {
  const cwd = tmpDir();
  taskState({ action: "init", goal: "Việc A", steps: ["Bước 1"] }, { cwd });
  const u = taskState({ action: "update_step", id: "s1", status: "done" }, { cwd });
  assert.ok(u.warnings.some((w) => /chưa có bằng chứng/.test(w)));
  const rv = taskState({ action: "review" }, { cwd });
  assert.ok(rv.review.warnings.some((w) => /thiếu bằng chứng/.test(w)));
});

test("task_state: cập nhật bước không tồn tại hoặc trạng thái sai thì báo lỗi", () => {
  const cwd = tmpDir();
  taskState({ action: "init", goal: "Việc A", steps: ["Bước 1"] }, { cwd });
  const bad1 = taskState({ action: "update_step", id: "s99", status: "done" }, { cwd });
  assert.equal(bad1.ok, false);
  assert.deepEqual(bad1.step_ids, ["s1"]);
  const bad2 = taskState({ action: "update_step", id: "s1", status: "xong-roi" }, { cwd });
  assert.equal(bad2.ok, false);
  assert.match(bad2.error, /todo, doing, done, blocked/);
});

test("task_state: phát hiện dấu hiệu trôi khi các bước lạc khỏi yêu cầu gốc", () => {
  const cwd = tmpDir();
  taskState(
    {
      action: "init",
      goal: "Làm nội dung mạng xã hội",
      original_request: "Làm giúp trang quản lý kho hàng cho quán cà phê nhỏ",
      steps: ["Thiết kế logo quán", "Viết bài Facebook khai trương", "Quay video TikTok"]
    },
    { cwd }
  );
  const rv = taskState({ action: "review" }, { cwd });
  assert.ok(rv.review.drift, "phải có thông tin drift");
  assert.ok(rv.review.drift.overlap_ratio < 0.3);
  assert.ok(rv.review.warnings.some((w) => /dấu hiệu trôi/.test(w)));
});

test("task_state: điều kiện có số (ví dụ '30 test') phải khớp đúng số", () => {
  const cwd = tmpDir();
  taskState({ action: "init", goal: "Viết test", criteria: ["Có 30 test", "Có 25 test"], steps: ["Viết test"] }, { cwd });
  taskState({ action: "update_step", id: "s1", status: "done", evidence: "node --test: 30 test pass" }, { cwd });
  const rv = taskState({ action: "review" }, { cwd });
  assert.equal(rv.review.criteria_status[0].covered, true);
  assert.equal(rv.review.criteria_status[1].covered, false);
  assert.deepEqual(rv.review.criteria_status[1].missing_numbers, ["25"]);
});

test("task_state: ghi chú, set_goal, set_criteria hoạt động và giữ nguyên yêu cầu gốc", () => {
  const cwd = tmpDir();
  taskState({ action: "init", goal: "Mục tiêu cũ", original_request: "Yêu cầu gốc của người dùng" }, { cwd });
  const sg = taskState({ action: "set_goal", goal: "Mục tiêu mới" }, { cwd });
  assert.equal(sg.state.goal, "Mục tiêu mới");
  assert.equal(sg.state.original_request, "Yêu cầu gốc của người dùng");
  const sc = taskState({ action: "set_criteria", criteria: ["Điều kiện 1", "  ", "Điều kiện 2"] }, { cwd });
  assert.deepEqual(sc.state.criteria, ["Điều kiện 1", "Điều kiện 2"]);
  const nt = taskState({ action: "add_note", text: "Chủ quán dùng điện thoại, cần chữ to" }, { cwd });
  assert.equal(nt.state.notes.length, 1);
  assert.equal(loadState(cwd).state.notes[0].text, "Chủ quán dùng điện thoại, cần chữ to");
});

test("task_state: action sai trả về danh sách action hợp lệ", () => {
  const cwd = tmpDir();
  taskState({ action: "init", goal: "A" }, { cwd });
  const r = taskState({ action: "lam-gi-do" }, { cwd });
  assert.equal(r.ok, false);
  assert.ok(r.valid_actions.includes("review"));
});

test("task_state: file sổ việc hỏng thì báo lỗi rõ, không ghi đè mủ quáng", () => {
  const cwd = tmpDir();
  fs.mkdirSync(path.join(cwd, ".aicare"), { recursive: true });
  fs.writeFileSync(path.join(cwd, ".aicare", "state.json"), "{ hỏng json");
  const r = taskState({ action: "get" }, { cwd });
  assert.equal(r.ok, false);
  assert.match(r.error, /Không đọc được state\.json/);
  assert.ok(fs.readFileSync(path.join(cwd, ".aicare", "state.json"), "utf8").includes("hỏng"));
});
