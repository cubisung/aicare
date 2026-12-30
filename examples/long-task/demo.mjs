// Ví dụ 2: một lượt làm dài có sổ việc chống quên yêu cầu gốc.
// Chạy: node examples/long-task/demo.mjs

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { taskState } from "../../src/tools/task_state.js";
import { selfCheck } from "../../src/tools/self_check.js";

const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "aicare-long-task-"));
const call = (args) => taskState(args, { cwd });
const show = (title, res) => {
  console.log(`\n--- ${title} ---`);
  console.log(res.summary);
  const r = res.review;
  if (r && r.warnings.length) {
    console.log("Cảnh báo:");
    for (const w of r.warnings) console.log("  ! " + w);
  }
  if (r && r.next_actions.length) {
    console.log("Việc tiếp theo:");
    for (const a of r.next_actions) console.log("  → " + a);
  }
};

console.log("Thư mục làm việc tạm:", cwd);

// Người dùng giao việc dài. Agent ghi sổ trước khi làm.
const init = call({
  action: "init",
  goal: "Làm trang quản lý kho hàng cho quán cà phê nhỏ",
  original_request:
    "Làm giúp tôi trang quản lý kho hàng cho quán cà phê nhỏ: nhập hàng, xuất hàng, xem tồn kho, in phiếu nhập. Chủ quán lớn tuổi, cần chữ to, dùng điện thoại.",
  criteria: [
    "Có trang nhập hàng và xuất hàng",
    "Có màn hình xem tồn kho",
    "Có nút in phiếu nhập",
    "Có test cho phần tính tồn kho"
  ],
  steps: ["Khảo sát nhu cầu chủ quán", "Làm trang nhập hàng", "Làm trang xuất hàng", "Làm màn hình tồn kho", "Làm nút in phiếu nhập"]
});
show("Mở sổ việc", init);

// Làm xong vài bước, ghi bằng chứng.
call({ action: "update_step", id: "s1", status: "done", evidence: "Hỏi chủ quán: dùng điện thoại, cần chữ to (ghi chú phỏng vấn)" });
call({ action: "update_step", id: "s2", status: "doing" });
call({ action: "update_step", id: "s2", status: "done", evidence: "src/nhap-hang.js + nhập thử 10 dòng" });
call({ action: "update_step", id: "s3", status: "done", evidence: "src/xuat-hang.js" });

// Giữa chừng, agent bị "cuốn" sang việc khác và thêm bước không liên quan.
call({ action: "add_steps", steps: ["Thiết kế logo quán", "Viết bài Facebook khai trương", "Quay video TikTok"] });
show("Sau một lúc làm dài (có bước lạc hướng)", call({ action: "review" }));

// Agent bị trôi: bước s5 bị đánh dấu xong mà quên ghi bằng chứng.
call({ action: "update_step", id: "s5", status: "done" });

// Trước khi báo xong: self_check. Lệnh kiểm giả lập ở đây là lệnh node đơn giản.
const sc = await selfCheck(
  {
    checks: [
      { name: "Có trang nhập hàng và xuất hàng", type: "command", command: ["node", "-e", "console.log('nhap-hang + xuat-hang: ok')"], covers: "Có trang nhập hàng và xuất hàng" },
      { name: "Có test cho phần tính tồn kho", type: "command", command: ["node", "-e", "process.exit(1)"], covers: "Có test cho phần tính tồn kho" }
    ]
  },
  { cwd }
);
console.log("\n--- self_check trước khi báo xong ---");
console.log("Kết luận:", sc.overall, "| can_finish =", sc.can_finish);
console.log(sc.table);
console.log("\nCảnh báo:");
for (const w of sc.warnings) console.log("  ! " + w);
console.log("\n" + sc.summary);
console.log("\nBằng chứng nằm trong sổ việc:", path.join(cwd, ".aicare", "state.json"));
