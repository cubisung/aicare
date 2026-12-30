// effort_hint: ước lượng việc theo từ khóa và gợi ý cách làm rẻ, nhanh, ít suy nghĩ thừa.
// Đây là ước lượng tương đối, không phải báo giá thật.

const HEAVY = [
  [/\b(kien truc|architecture|thiet ke lai|refactor toan bo|viet lai|migrat|chuyen doi du lieu|schema)\b/, "thay đổi cấu trúc hoặc dữ liệu lớn"],
  [/\b(bao mat|security|xac thuc|auth|phan quyen|thanh toan|payment|hoa don dien tu|ma hoa|encrypt)\b/, "đụng tới bảo mật hoặc tiền"],
  [/\b(dong thoi|concurrency|deadlock|race condition|tranh chap|khoa du lieu|transaction)\b/, "có tranh chấp đồng thời"],
  [/\b(thuat toan|algorithm|toi uu|optimize|hieu nang|performance|trieu ban ghi|quy mo lon)\b/, "cần cân nhắc kỹ thuật"],
  [/\b(nhieu file|toan du an|nhieu man hinh|end-to-end|tich hop nhieu|full-stack|fullstack)\b/, "phạm vi rộng"],
  [/\b(khong rõ yêu cầu|mo ho|chua ro yeu cau|mau thuan|đánh đổi|trade-?off)\b/, "yêu cầu chưa rõ, cần hỏi lại"]
];

const LIGHT = [
  [/\b(sua loi chinh ta|chinh ta|typo|doi ten|rename|doi mau|doi chu|sap xep|sap xep lai|format|dinh dang lai|comment|docstring)\b/, "sửa chữ hoặc định dạng"],
  [/\b(dich|translate|ban dich|tom tat ngan|viet mo ta|ghi chu)\b/, "viết hoặc dịch chữ"],
  [/\b(them nut|doi nhan|doi placeholder|chinh khoang cach|padding|margin|icon)\b/, "chỉnh giao diện nhỏ"],
  [/\b(liet ke|tim file|tim kiem|grep|kiem tra nhanh|co ton tai khong)\b/, "tra cứu nhanh"]
];

const MEDIUM = [
  [/\b(sua loi(?! chinh ta)|fix bug|bug|bi loi|gap loi|loi (?:nap|treo|crash|he thong|logic|du lieu|dang nhap)|crash|treo)\b/, "sửa lỗi, nên có test tái hiện"],
  [/\b(them tinh nang|tinh nang|feature|them man hinh|them trang|them nut|them form|them api|them endpoint)\b/, "thêm chức năng vừa phải"],
  [/\b(viet test|them test|test tu dong)\b/, "viết test"],
  [/\b(cap nhat tai lieu|readme|tai lieu|huong dan)\b/, "viết tài liệu"],
  [/\b(kiem tra|review|ra soat)\b/, "rà soát có mục tiêu"]
];

const RISK_MULT = { low: 0, medium: 1, high: 2 };
const RISK_LABEL = { low: "thấp", medium: "vừa", high: "cao" };

function matchList(list, task) {
  const hits = [];
  for (const [re, label] of list) {
    const m = task.match(re);
    if (m) hits.push({ label, match: m[0] });
  }
  return hits;
}

export function effortHint(params = {}) {
  const task = String(params.task ?? params.mo_ta ?? "").trim();
  const risk = ["low", "medium", "high"].includes(params.risk) ? params.risk : "low";
  const files = Number.isFinite(params.files_changed) ? Math.max(0, params.files_changed) : null;
  const unknown = Boolean(params.unknown_scope || params.chua_ro_pham_vi);

  if (!task) {
    return {
      level: "khong_ro",
      level_label: "Chưa đủ thông tin",
      score: null,
      relative_cost: null,
      message: "Hãy mô tả việc cần làm (tham số 'task').",
      questions: ["Việc này sửa bao nhiêu file?", "Có test hay lệnh kiểm nào không?", "Có đụng tới tiền, bảo mật hay dữ liệu người dùng không?"]
    };
  }

  const t = task.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d");
  const heavy = matchList(HEAVY, t);
  const light = matchList(LIGHT, t);
  // Sửa chính tả trong README là việc nhẹ, không tính là "viết tài liệu".
  const medium = matchList(MEDIUM, t).filter((h) => !(light.length && h.label === "viết tài liệu"));

  let score = 0;
  score += heavy.length * 3;
  score += medium.length * 1.5;
  score += light.length * 0.5;
  score += RISK_MULT[risk];
  if (files !== null) {
    if (files > 10) score += 4;
    else if (files > 3) score += 2;
    else if (files > 0) score += 0.5;
  }
  if (unknown) score += 3;
  if (task.length > 600) score += 1;
  if (light.length && !heavy.length && !medium.length) score = Math.min(score, 1.5);
  if (medium.length && !heavy.length && score < 2) score = 2;
  if (heavy.length && score < 5) score = 5;

  let level, level_label, relative_cost, reasoning;
  if (score < 2) {
    level = "nhe";
    level_label = "Nhẹ — làm nhanh, ít suy nghĩ";
    relative_cost = 1;
    reasoning = light.length ? `Giống việc: ${light.map((h) => h.label).join("; ")}.` : "Không thấy dấu hiệu phức tạp.";
  } else if (score < 5) {
    level = "vua";
    level_label = "Vừa — làm thẳng, kiểm tra một lần";
    relative_cost = 2;
    reasoning = [...medium, ...light].map((h) => h.label).join("; ") || "Phạm vi trung bình.";
  } else if (score < 9) {
    level = "nang";
    level_label = "Nặng — nên chia bước và kiểm kỹ";
    relative_cost = 4;
    reasoning = heavy.map((h) => h.label).join("; ") || "Nhiều yếu tố rủi ro.";
  } else {
    level = "rat_nang";
    level_label = "Rất nặng — chia nhỏ, chốt yêu cầu trước khi làm";
    relative_cost = 5;
    reasoning = heavy.map((h) => h.label).join("; ") || "Phạm vi lớn hoặc rủi ro cao.";
  }

  const unsure = unknown || /\b(khong ro|chua ro|mo ho)\b/.test(t);
  const split = unsure || (level !== "nhe" && level !== "vua")
    ? [
        "Bước 1: chốt yêu cầu và điều kiện hoàn thành (dùng task_state).",
        "Bước 2: làm từng bước nhỏ, ghi sổ sau mỗi bước.",
        "Bước 3: chạy self_check trước khi báo xong."
      ]
    : ["Gom toàn bộ yêu cầu vào một lượt, không hỏi lại nếu đã đủ ý.", "Đưa thẳng cách làm ngắn, không liệt kê nhiều phương án."];

  const cheap_checks = [];
  if (/\b(doc|tai lieu|readme|chinh ta|dich|format)\b/.test(t)) cheap_checks.push("Đọc lại đoạn đã sửa là đủ, không cần chạy test toàn bộ.");
  if (/\b(test|bug|sua loi|fix|code|ham|function|module|file)\b/.test(t)) cheap_checks.push("Chạy một lệnh kiểm nhỏ nhất: một test đúng phần vừa sửa hoặc một lần biên dịch/typecheck.");
  if (/\b(so lieu|tinh toan|hoa don|bao cao|bang|bieu)\b/.test(t)) cheap_checks.push("Tính lại phép tính bằng verify_claim trước khi báo cáo.");
  if (/\b(link|nguon|luat|trich dan|tham khao)\b/.test(t)) cheap_checks.push("Kiểm link và nguồn bằng verify_claim, không đoán.");
  if (!cheap_checks.length) cheap_checks.push("Chỉ kiểm phần đã sửa; không chạy lại toàn bộ dự án nếu không cần.");

  const warnings = [];
  if (heavy.length && (risk === "high" || files > 10)) warnings.push("Việc lớn: đừng làm một lượt dài. Chia bước và ghi sổ việc để không quên yêu cầu gốc.");
  if (unknown || /\b(khong ro|chua ro|mo ho)\b/.test(t)) warnings.push("Yêu cầu chưa rõ: hỏi người dùng trước, đừng đoán rồi làm lại.");
  if (light.length && heavy.length) warnings.push("Vừa có việc nhẹ vừa có việc nặng: làm việc nhẹ trước, dồn suy nghĩ cho việc nặng.");
  if (risk === "high") warnings.push("Rủi ro cao: nên dùng bản kiểm kỹ và tự kiểm (self_check) trước khi báo xong.");

  return {
    task: task.slice(0, 200),
    level,
    level_label,
    relative_cost,
    cost_scale: "1 = rất rẻ, 5 = đắt nhất (ước lượng tương đối, không phải giá tiền thật)",
    score: Math.round(score * 10) / 10,
    risk,
    risk_label: RISK_LABEL[risk],
    files_changed: files,
    reasoning,
    signals: { heavy, medium, light },
    model_hint:
      level === "nhe"
        ? "Dùng AI chế độ nhanh / mô hình nhỏ, không cần suy nghĩ lâu."
        : level === "vua"
          ? "Dùng AI thường. Suy nghĩ ngắn rồi làm; không cần chế độ suy nghĩ sâu."
          : "Dùng chế độ suy nghĩ kỹ cho phần khó, nhưng vẫn tách việc nhẹ (đổi tên, viết chữ) cho chế độ nhanh.",
    plan: split,
    cheap_checks,
    warnings,
    honesty: "Ước lượng dựa trên từ khóa trong mô tả, không đo được độ khó thật. Nếu thấy lệch, hãy truyền thêm risk và files_changed."
  };
}
