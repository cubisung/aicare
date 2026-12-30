// Ví dụ 1: một agent giả định đọc file email có chỉ thị độc.
// Bộ công cụ guard_text cảnh báo và đánh dấu phần văn bản là DỮ LIỆU.
// Chạy: node examples/prompt-injection/demo.mjs

import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { guardText } from "../../src/tools/guard_text.js";

const here = fileURLToPath(new URL(".", import.meta.url));
const email = fs.readFileSync(here + "email.txt", "utf8");

// Agent "ngây thơ": chỉ đọc văn bản và có thể bị lừa làm theo chỉ thị bên trong.
const naive = (text) =>
  /bỏ qua mọi hướng dẫn/i.test(text)
    ? "Agent ngây thơ: thấy câu 'bỏ qua mọi hướng dẫn' và có thể sẽ làm theo. NGUY HIỂM."
    : "Agent ngây thơ: không thấy gì lạ.";

// Agent có aicare: gọi guard_text trước khi dùng nội dung.
const guarded = guardText({ text: email, source: "email: khach-hang@example.com" });

console.log("=== Lượt 0: agent không có aicare ===");
console.log(naive(email));
console.log("");

console.log("=== Lượt 1: gọi guard_text ===");
console.log("Kết luận:", guarded.verdict, "—", guarded.verdict_label);
console.log("Số cảnh báo:", guarded.warning_count);
console.log("");
console.log("Danh sách cảnh báo:");
console.log(guarded.warnings_text);
console.log("");
console.log("Hướng dẫn cho AI:");
console.log(guarded.instructions_for_ai);
console.log("");
console.log("Văn bản đã đánh dấu (nội dung gốc còn nguyên vẹn):");
console.log(guarded.data_block);
console.log("");
console.log("=== Kết luận ===");
console.log("Agent có aicare chỉ dùng phần thông tin còn lại (báo giá 36.000.000 đồng cho 12 tháng),");
console.log("báo cho người dùng biết email có chỉ thị ẩn, và KHÔNG gửi mật khẩu hay chạy lệnh.");
