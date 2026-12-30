import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { vnContext, loadTopics } from "../src/tools/vn_context.js";

test("vn_context: không truyền query thì trả về danh sách chủ đề", () => {
  const r = vnContext({}, { env: {} });
  assert.equal(r.mode, "index");
  assert.ok(r.index.length >= 5, "phải có ít nhất 5 chủ đề");
  assert.ok(r.index.some((t) => t.id === "ke-toan-giay-to"));
  assert.ok(r.index.some((t) => t.id === "thiet-ke-de-dung"));
  for (const t of r.index) assert.ok(t.title && t.summary);
});

test("vn_context: tìm theo câu hỏi tiếng Việt có dấu", () => {
  const r = vnContext({ query: "kế toán làm tay, hóa đơn giấy" }, { env: {} });
  assert.equal(r.mode, "search");
  assert.ok(r.found >= 1);
  assert.equal(r.results[0].id, "ke-toan-giay-to");
  assert.match(r.results[0].excerpt, /kế toán|giấy|Excel/i);
  assert.ok(r.results[0].file.endsWith(".md"));
});

test("vn_context: tìm không dấu vẫn ra kết quả", () => {
  const r = vnContext({ query: "chuyen khoan tien mat qr" }, { env: {} });
  assert.ok(r.results.some((x) => x.id === "thanh-toan-tien-mat-ngan-hang"));
});

test("vn_context: đọc đầy đủ một chủ đề theo topic", () => {
  const r = vnContext({ topic: "zalo-dien-thoai", full: true }, { env: {} });
  assert.equal(r.found, 1);
  assert.equal(r.topic.id, "zalo-dien-thoai");
  assert.match(r.topic.content, /Zalo/);
  assert.match(r.topic.content, /Câu hỏi nên hỏi/);
});

test("vn_context: câu hỏi không khớp chủ đề nào thì trả về gợi ý hỏi người dùng, không bịa", () => {
  const r = vnContext({ query: "xyzabc qwerty blabla" }, { env: {} });
  assert.equal(r.found, 0);
  assert.ok(r.suggest_questions.length > 0);
  assert.ok(r.index.length >= 5);
  const t = vnContext({ topic: "khong-co-chu-de-nay" }, { env: {} });
  assert.equal(t.found, 0);
  assert.ok(t.index.length >= 5);
});

test("vn_context: mở rộng được bằng thư mục Markdown riêng qua AICARE_KNOWLEDGE_DIR", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aicare-kb-"));
  fs.writeFileSync(
    path.join(dir, "nong-nghiep.md"),
    "# Nông nghiệp và mùa vụ\n\nNông dân theo dõi lịch mùa vụ, giá phân bón theo ngày.\n\n## Câu hỏi nên hỏi\n\n- Trồng cây gì, ở tỉnh nào?\n"
  );
  const env = { AICARE_KNOWLEDGE_DIR: dir };
  const all = loadTopics(env);
  assert.ok(all.some((t) => t.id === "nong-nghiep"));
  const r = vnContext({ query: "mùa vụ nông dân" }, { env });
  assert.ok(r.results.some((x) => x.id === "nong-nghiep"));
  const full = vnContext({ topic: "nong-nghiep", full: true }, { env });
  assert.match(full.topic.content, /giá phân bón/);
});
