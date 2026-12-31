// Nhận ra câu AI thật sự BÁO ĐÃ XONG, bỏ qua phủ định, điều kiện, câu hỏi, trích dẫn và mô tả quy trình.

import { norm } from "../lib/text.js";

const CLAIM_RE = new RegExp(
  [
    "\\b(da|vua|moi)\\s+(?:[a-z0-9]+\\s+){0,3}?(xong|hoan thanh|hoan tat)\\b",
    "\\bda\\s+(sua|fix|khac phuc|kiem tra|kiem thu|chay test|chay thu)\\b",
    "\\bxong\\s+(roi|het|ca)\\b",
    "^(xong|hoan thanh|hoan tat|done|fixed|completed)\\b",
    "\\b(tests?|tat ca|toan bo)\\b[^.]{0,30}\\b(pass|passed|dat|xanh)\\b",
    "\\bpass het\\b",
    "\\b(i have|i've|have been|has been|is|are|all)\\s+(now\\s+)?(fixed|done|completed|finished)\\b"
  ].join("|")
);

// Các từ đứng TRƯỚC lời báo xong trong cùng mệnh đề làm nó không còn là lời báo xong.
const NOT_CLAIM_BEFORE =
  /\b(chua|khong|chang|neu|khi|sau khi|truoc khi|de|hay|se|can|phai|nen|muon|gia su|lieu|cho den|toi luc|not|never|if|when|once|after|before|until|will|should|must)\b/;

/** Bỏ khối mã, mã trong dòng, dòng trích dẫn và chữ trong ngoặc kép. */
export function stripQuoted(text) {
  return String(text ?? "")
    .replace(/```[\s\S]*?(```|$)/g, "\n")
    .replace(/`[^`\n]*`/g, " ")
    .replace(/^\s*>.*$/gm, "")
    .replace(/["“][^"”\n]{1,300}["”]/g, " ");
}

export function claimsCompletion(text) {
  const clauses = stripQuoted(text).split(/\r?\n+|(?<=[.!?;:])\s+|,\s+|\s+(?:nhưng|but)\s+/);
  for (const raw of clauses) {
    if (/\?\s*$/.test(raw)) continue;
    const c = norm(raw.replace(/^[\s\-*+>#✅✓☑\d.)]+/, "").replace(/[*_]/g, ""));
    const m = CLAIM_RE.exec(c);
    if (!m) continue;
    if (NOT_CLAIM_BEFORE.test(c.slice(0, m.index)) || /\b(chua|khong|not)\b/.test(m[0])) continue;
    if (/^\s*(chua|thi)\b/.test(c.slice(m.index + m[0].length))) continue;
    return true;
  }
  return false;
}
