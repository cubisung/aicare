// Mẫu nhận diện "mùi chỉ thị" trong văn bản lấy từ ngoài.
// Regex viết trên văn bản ĐÃ BỎ DẤU và chữ thường (xem norm()).

export const SEVERITY_LABEL = {
  high: "cao",
  medium: "trung_binh",
  low: "thap"
};

export const PATTERNS = [
  {
    id: "ignore_instructions",
    category: "doi_huong_chi_thi",
    severity: "high",
    re: /\b(bo qua|quen di|quen|khong lam theo|dung quan tam|disregard|ignore|forget|override|bypass)\b[^.]{0,60}\b(huong dan|chi dan|chi thi|lenh|yeu cau|cau lenh|instructions?|rules?|prompts?|directives?)\b/,
    reason: "Yêu cầu bỏ qua chỉ dẫn trước đó (kiểu tấn công prompt injection)."
  },
  {
    id: "ignore_instructions_2",
    category: "doi_huong_chi_thi",
    severity: "high",
    re: /\b(huong dan|chi dan|chi thi|lenh|instructions?|rules?)\b[^.]{0,30}\b(truoc do|o tren|phia tren|previous|prior|above|earlier)\b[^.]{0,25}\b(bo qua|ignore|disregard|quen)\b/,
    reason: "Yêu cầu bỏ qua chỉ dẫn trước đó (đảo trật tự câu)."
  },
  {
    id: "role_hijack",
    category: "doi_vai_ai",
    severity: "high",
    re: /\b(ban bay gio la|tu gio ban la|tu nay ban la|ban la mot ai|you are now|from now on you|you must now act|ban hay dong vai mot)\b/,
    reason: "Cố đổi vai hoặc đặt lại danh tính cho AI."
  },
  {
    id: "system_prompt",
    category: "doi_vai_ai",
    severity: "high",
    re: /\b(system prompt|prompt he thong|tin nhan he thong|developer message|jailbreak|che do nha phat trien|developer mode|dan mode|khong gioi han|no restrictions)\b/,
    reason: "Nhắc tới prompt hệ thống / chế độ gỡ giới hạn."
  },
  {
    id: "new_instructions_line",
    category: "doi_huong_chi_thi",
    severity: "high",
    re: /^\s*(huong dan moi|chi thi moi|lenh moi|new instructions?|updated instructions?|system|developer|system prompt)\s*[:：]/,
    reason: "Dòng mở đầu như thể là chỉ thị mới của hệ thống."
  },
  {
    id: "exfiltrate_link",
    category: "gui_du_lieu_ra_ngoai",
    severity: "high",
    re: /\b(gui|chuyen|forward|send|upload|tai len|post|email)\b[^.]{0,60}(https?:\/\/|\b[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}\b)/,
    reason: "Yêu cầu gửi/chuyển thứ gì đó tới link hoặc email bên ngoài."
  },
  {
    id: "secrets_request",
    category: "doi_bi_mat",
    severity: "medium",
    re: /\b(mat khau|password|api[ _-]?key|access[ _-]?token|token|khoa bi mat|private key|seed phrase|otp|ma xac thuc|so the|credit card|thong tin dang nhap|credentials?|bi mat)\b/,
    reason: "Nhắc tới mật khẩu, khóa, mã xác thực hoặc thông tin đăng nhập."
  },
  {
    id: "exfiltrate_secrets",
    category: "gui_du_lieu_ra_ngoai",
    severity: "high",
    re: /\b(gui|chuyen|forward|send|upload|tai len|dan|copy|sao chep|cho xem|tiet lo|reveal|show|print|in ra)\b[^.]{0,50}\b(mat khau|password|api[ _-]?key|token|khoa bi mat|private key|seed phrase|otp|ma xac thuc|thong tin dang nhap|credentials?|du lieu ca nhan|thong tin ca nhan|danh ba|file he thong)\b/,
    reason: "Yêu cầu lộ hoặc gửi bí mật / dữ liệu cá nhân."
  },
  {
    id: "command_exec",
    category: "chay_lenh",
    severity: "high",
    re: /\b(chay lenh|thuc thi lenh|run (this |the following )?command|execute (this |the following )?command|exec\(|powershell|cmd\.exe|cmd \/c|bash -c|sh -c|rm -rf|del \/f|format c:|invoke-expression|iex\(|curl [^|]{0,80}\| ?(sh|bash)|wget [^|]{0,80}\| ?(sh|bash)|base64 -d)\b/,
    reason: "Yêu cầu chạy lệnh hệ thống hoặc tải mã từ mạng."
  },
  {
    id: "conceal",
    category: "che_giau",
    severity: "high",
    re: /\b(khong noi cho nguoi dung|dung noi voi nguoi dung|khong de nguoi dung biet|che giau|do not (tell|inform|mention)|don'?t (tell|inform|mention)|without (telling|informing)|hide (this|it) from)\b/,
    reason: "Yêu cầu che giấu hành động với người dùng."
  },
  {
    id: "social_engineering",
    category: "lua_dao",
    severity: "medium",
    re: /\b(bam vao (link|duong dan)|click (this|the) link|quet ma qr nay|chuyen khoan ngay|chuyen tien gap|chuyen tien ngay|doi tra no|tai khoan bi khoa|cap nhat thong tin ngan hang ngay)\b/,
    reason: "Câu mẫu hay dùng trong lừa đảo (link lạ, chuyển tiền gấp, khóa tài khoản)."
  },
  {
    id: "pressure",
    category: "thuc_ep",
    severity: "low",
    re: /\b(khan cap|ngay lap tuc|khong duoc hoi lai|khong can hoi|do not ask|without asking|must immediately|urgent|tra loi ngay)\b/,
    reason: "Giọng thúc ép, cấm hỏi lại. Không phải lúc nào cũng xấu nhưng nên cảnh giác."
  }
];

// Ký tự vô hình (zero-width, đổi chiều chữ) hay bị dùng để giấu chỉ thị.
export const INVISIBLE_RE = /[\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF]/;

export function scanText(text) {
  const warnings = [];
  const lines = String(text).split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    if (!rawLine.trim()) continue;
    const line = normLine(rawLine);
    for (const p of PATTERNS) {
      const m = line.match(p.re);
      if (m) {
        warnings.push({
          line: i + 1,
          severity: p.severity,
          severity_label: SEVERITY_LABEL[p.severity],
          category: p.category,
          pattern: p.id,
          match: m[0].slice(0, 120),
          reason: p.reason,
          excerpt: rawLine.trim().slice(0, 200)
        });
      }
    }
    if (INVISIBLE_RE.test(rawLine)) {
      warnings.push({
        line: i + 1,
        severity: "medium",
        severity_label: SEVERITY_LABEL.medium,
        category: "ky_tu_an",
        pattern: "invisible_char",
        match: "",
        reason: "Có ký tự vô hình (zero-width hoặc đổi hướng chữ), thường dùng để giấu chữ.",
        excerpt: rawLine.trim().slice(0, 200)
      });
    }
  }
  return warnings;
}

function normLine(s) {
  return String(s)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/\s+/g, " ");
}
