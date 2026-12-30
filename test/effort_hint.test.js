import test from "node:test";
import assert from "node:assert/strict";
import { effortHint } from "../src/tools/effort_hint.js";

test("effort_hint: thiếu mô tả thì trả về khong_ro và câu hỏi cần hỏi", () => {
  const r = effortHint({});
  assert.equal(r.level, "khong_ro");
  assert.equal(r.score, null);
  assert.ok(r.questions.length >= 2);
});

test("effort_hint: sửa chính tả / đổi tên là việc nhẹ, chi phí tương đối 1", () => {
  const r = effortHint({ task: "Sửa lỗi chính tả và đổi tên nút Lưu trong README" });
  assert.equal(r.level, "nhe");
  assert.equal(r.relative_cost, 1);
  assert.match(r.model_hint, /nhanh|nhỏ/);
  assert.ok(r.cheap_checks.some((c) => /Đọc lại/.test(c)));
});

test("effort_hint: sửa lỗi thường là việc vừa, gợi ý chạy một test nhỏ", () => {
  const r = effortHint({ task: "Sửa lỗi đăng nhập bị crash khi bấm nút Lưu" });
  assert.equal(r.level, "vua");
  assert.equal(r.relative_cost, 2);
  assert.ok(r.cheap_checks.some((c) => /test|biên dịch|typecheck/.test(c)));
});

test("effort_hint: refactor kiến trúc, bảo mật, schema là việc nặng trở lên", () => {
  const r = effortHint({ task: "Refactor toàn bộ kiến trúc bảo mật và đổi schema dữ liệu thanh toán", risk: "high", files_changed: 14 });
  assert.ok(["nang", "rat_nang"].includes(r.level));
  assert.ok(r.relative_cost >= 4);
  assert.ok(r.plan.length >= 3);
  assert.ok(r.warnings.some((w) => /Việc lớn|Rủi ro cao/.test(w)));
});

test("effort_hint: số file nhiều và rủi ro cao đẩy mức lên", () => {
  const low = effortHint({ task: "Thêm nút In phiếu", files_changed: 1 });
  const high = effortHint({ task: "Thêm nút In phiếu", files_changed: 12, risk: "high" });
  assert.ok(high.score > low.score);
  assert.notEqual(high.level, "nhe");
});

test("effort_hint: yêu cầu mơ hồ thì cảnh báo hỏi lại trước khi làm", () => {
  const r = effortHint({ task: "Làm cái gì đó cho web", unknown_scope: true });
  assert.ok(r.warnings.some((w) => /hỏi người dùng/.test(w)));
  assert.ok(r.plan.some((p) => /chốt yêu cầu/.test(p)));
});

test("effort_hint: việc có số liệu thì gợi ý kiểm bằng verify_claim", () => {
  const r = effortHint({ task: "Làm báo cáo doanh thu có bảng số liệu và phép tính" });
  assert.ok(r.cheap_checks.some((c) => /verify_claim/.test(c)));
});
