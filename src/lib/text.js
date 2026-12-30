// Tiện ích xử lý văn bản tiếng Việt: bỏ dấu, chuẩn hóa, tách từ khóa.

const STOP_WORDS = new Set(
  (
    "va cua cac nhung duoc trong khi voi cho la co khong mot nay do de tu den theo nhu thi ma da dang se bi boi vi tai tren duoi ra vao cung hay hoac neu roi vai nhieu it hon rat qua chua phai can " +
    "the and for with that this from are was were has have had not but all any can will would should into than then them they you your our its it is to of in on at by or as be an a we i"
  ).split(/\s+/)
);

/** Bỏ dấu tiếng Việt và giữ nguyên chữ Đ -> D. */
export function stripDiacritics(s) {
  return String(s ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D");
}

/** Chuẩn hóa để so khớp: không dấu, chữ thường, gộp khoảng trắng. */
export function norm(s) {
  return stripDiacritics(s).toLowerCase().replace(/\s+/g, " ").trim();
}

/** Tách từ có nghĩa (đã bỏ dấu, bỏ từ dừng). */
export function tokenize(s) {
  const m = norm(s).match(/[a-z0-9_%][a-z0-9_%./-]*/g) || [];
  const out = new Set();
  for (const w of m) {
    const clean = w.replace(/^[./-]+|[./-]+$/g, "");
    if (clean.length < 2) continue;
    if (STOP_WORDS.has(clean)) continue;
    out.add(clean);
  }
  return [...out];
}

/** Đếm số từ khóa chung giữa hai tập. */
export function overlapCount(a, b) {
  const setB = new Set(b);
  let n = 0;
  for (const w of new Set(a)) if (setB.has(w)) n++;
  return n;
}

/** Số dòng (bắt đầu từ 1) của vị trí ký tự idx trong chuỗi. */
export function lineOfIndex(text, idx) {
  let line = 1;
  for (let i = 0; i < idx && i < text.length; i++) {
    if (text[i] === "\n") line++;
  }
  return line;
}

/** Các biến thể so khớp của một con số viết kiểu Việt Nam / Anh. */
export function numberVariants(raw) {
  const digits = raw.replace(/[^\d]/g, "");
  const set = new Set([raw, digits]);
  if (digits) {
    // 1200000 -> 1.200.000 và 1,200,000
    const withDots = digits.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
    const withCommas = digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    set.add(withDots);
    set.add(withCommas);
  }
  return [...set].filter((x) => x.length > 0);
}

/**
 * Rút "dữ kiện khóa" từ một khẳng định: link, số, ngày, tên văn bản luật,
 * cụm trong ngoặc kép. Dùng để đối chiếu với nguồn.
 * Trả về [{kind, raw, variants: [...]}]
 */
export function keyTokens(claim) {
  const text = String(claim ?? "");
  const out = [];
  const seen = new Set();
  const add = (kind, raw, variants) => {
    const vs = [...new Set(variants.map((v) => norm(v)).filter(Boolean))];
    const key = kind + "|" + vs.join("|");
    if (!vs.length || seen.has(key)) return;
    seen.add(key);
    out.push({ kind, raw: raw.trim(), variants: vs });
  };

  for (const m of text.matchAll(/https?:\/\/[^\s"'<>)\]]+/g)) {
    const u = m[0].replace(/[.,;:]+$/, "");
    add("url", u, [u, u.replace(/^https?:\/\//, ""), u.replace(/\/$/, "")]);
  }
  for (const m of text.matchAll(/["“”'‘’]([^"“”'‘’]{2,80})["“”'‘’]/g)) {
    add("quote", m[1], [m[1]]);
  }
  const lawRe =
    /\b(luật|bộ luật|nghị định|thông tư|quyết định|hiến pháp|nghị quyết|chỉ thị|luat|bo luat|nghi dinh|thong tu|quyet dinh)\b(\s+[^\s,;.]{1,20}){0,6}/gi;
  for (const m of text.matchAll(lawRe)) {
    add("law", m[0], [m[0]]);
  }
  for (const m of text.matchAll(/\b\d{1,2}[\/\-]\d{1,2}(?:[\/\-]\d{2,4})?\b/g)) {
    add("date", m[0], [m[0], m[0].replace(/[^0-9]/g, "")]);
  }
  for (const m of text.matchAll(/\b\d+(?:[.,]\d+)?\s*%/g)) {
    add("percent", m[0], [m[0].replace(/\s+/g, ""), m[0].replace(/\s*%$/, "")]);
  }
  for (const m of text.matchAll(/\b\d+(?:[.,]\d+)*\b/g)) {
    const raw = m[0];
    if (/^\d{1,2}[\/\-]\d{1,2}(?:[\/\-]\d{2,4})?$/.test(raw)) continue; // ngày tháng đã xử lý
    add("number", raw, numberVariants(raw));
  }
  return out;
}

/** Kiểm tra một chuỗi đã xem có chứa dữ kiện khóa không. */
export function haystackHasAllTokens(haystackNorm, tokens) {
  return tokens.every((t) => t.variants.some((v) => haystackNorm.includes(v)));
}

/** Rút gọn văn bản dài. */
export function clip(s, max = 240) {
  const str = String(s ?? "");
  if (str.length <= max) return str;
  return str.slice(0, max - 1) + "…";
}

/** Escape HTML. */
export function escapeHtml(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
