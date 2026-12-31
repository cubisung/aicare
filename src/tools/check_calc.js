// check_calc: tính lại biểu thức CÓ ĐƠN VỊ (kỹ thuật, dự toán) và so với kết quả đã nêu.
// Bắt lỗi tính sai, nhầm kW/kWh, mm/m, m2/m3. Không dùng eval.

const POW = { L: [1, 0, 0, 0], M: [0, 1, 0, 0], T: [0, 0, 1, 0], D: [0, 0, 0, 1], N: [0, 0, 0, 0] };
const FORCE = [1, 1, -2, 0];
const PRESS = [-1, 1, -2, 0];
const POWER = [2, 1, -3, 0];
const ENERGY = [2, 1, -2, 0];
const AREA = [2, 0, 0, 0];
const VOL = [3, 0, 0, 0];

// Đơn vị SI phân biệt hoa thường (mW khác MW).
const UNITS = {
  mm: [1e-3, POW.L], cm: [1e-2, POW.L], dm: [0.1, POW.L], m: [1, POW.L], km: [1e3, POW.L],
  mm2: [1e-6, AREA], cm2: [1e-4, AREA], dm2: [1e-2, AREA], m2: [1, AREA], km2: [1e6, AREA], ha: [1e4, AREA],
  mm3: [1e-9, VOL], cm3: [1e-6, VOL], dm3: [1e-3, VOL], m3: [1, VOL], l: [1e-3, VOL], L: [1e-3, VOL],
  g: [1e-3, POW.M], kg: [1, POW.M], t: [1e3, POW.M],
  s: [1, POW.T], min: [60, POW.T], h: [3600, POW.T],
  N: [1, FORCE], kN: [1e3, FORCE], MN: [1e6, FORCE],
  Pa: [1, PRESS], kPa: [1e3, PRESS], MPa: [1e6, PRESS], GPa: [1e9, PRESS],
  W: [1, POWER], kW: [1e3, POWER], MW: [1e6, POWER], GW: [1e9, POWER],
  Wp: [1, POWER], kWp: [1e3, POWER], MWp: [1e6, POWER], GWp: [1e9, POWER],
  J: [1, ENERGY], kJ: [1e3, ENERGY], MJ: [1e6, ENERGY],
  Wh: [3600, ENERGY], kWh: [3.6e6, ENERGY], MWh: [3.6e9, ENERGY], GWh: [3.6e12, ENERGY],
  "%": [0.01, POW.N], "đ": [1, POW.D], VND: [1, POW.D], "VNĐ": [1, POW.D]
};
// Chữ tiếng Việt và cách viết hay gặp: không phân biệt hoa thường.
const WORDS = {
  "tấn": UNITS.t, "giây": UNITS.s, "phút": UNITS.min, "giờ": UNITS.h, "ngày": [86400, POW.T], "năm": [8760 * 3600, POW.T],
  "lít": UNITS.l, "đồng": UNITS["đ"], vnd: UNITS["đ"], "vnđ": UNITS["đ"],
  "nghìn": [1e3, POW.N], "ngàn": [1e3, POW.N], "triệu": [1e6, POW.N], "tỷ": [1e9, POW.N], "tỉ": [1e9, POW.N],
  kwh: UNITS.kWh, kw: UNITS.kW, kwp: UNITS.kWp
};

const DIM_NAMES = [
  [POW.N, "số thuần"], [POW.L, "chiều dài"], [AREA, "diện tích"], [VOL, "thể tích"], [POW.M, "khối lượng"], [POW.T, "thời gian"],
  [FORCE, "lực"], [PRESS, "áp suất/ứng suất"], [POWER, "công suất"], [ENERGY, "năng lượng hoặc mô men"], [POW.D, "tiền"]
];

const sameDim = (a, b) => a.every((x, i) => Math.abs(x - b[i]) < 1e-9);
const addDim = (a, b, k = 1) => a.map((x, i) => x + k * b[i]);

function dimName(d) {
  const hit = DIM_NAMES.find(([x]) => sameDim(x, d));
  if (hit) return hit[1];
  return ["m", "kg", "s", "đồng"].map((u, i) => (d[i] ? `${u}^${d[i]}` : "")).filter(Boolean).join("·");
}

function unitOf(word) {
  const w = word.replace("²", "2").replace("³", "3");
  if (Object.hasOwn(UNITS, w)) return UNITS[w];
  const lower = w.toLowerCase();
  return Object.hasOwn(WORDS, lower) ? WORDS[lower] : null;
}

function readNumber(raw, style, warnings) {
  let s = raw;
  if (style === "en") s = s.replace(/,/g, "");
  else {
    const dots = (s.match(/\./g) || []).length;
    const commas = (s.match(/,/g) || []).length;
    if (commas > 1 && !dots) throw new Error(`Số "${raw}" viết kiểu Anh; hãy truyền number_style:"en".`);
    if (commas > 1 || (commas && dots && s.lastIndexOf(",") < s.lastIndexOf("."))) {
      throw new Error(`Số "${raw}" không đúng kiểu Việt Nam; nếu là kiểu Anh hãy truyền number_style:"en".`);
    }
    if (/^[1-9]\d{0,2}(\.\d{3})+(,|$)/.test(s)) {
      if (dots === 1 && !commas) warnings.push(`"${raw}" được hiểu là ${s.replace(".", "")} (dấu chấm ngăn hàng nghìn).`);
      s = s.replace(/\./g, "");
    } else if (dots > 1 || (dots && commas)) throw new Error(`Không đọc được số "${raw}".`);
    s = s.replace(",", ".");
  }
  const n = Number(s);
  if (!Number.isFinite(n)) throw new Error(`Không đọc được số "${raw}".`);
  return n;
}

const TOKEN_RE = /\s*(?:(\d+(?:[.,]\d+)*)|([\p{L}]+[23²³]?|%)|([-+*/^().·×÷−]))/uy;

function tokenizeExpr(src, style, warnings) {
  const text = src.normalize("NFC");
  if (text.length > 500) throw new Error("Biểu thức quá dài (tối đa 500 ký tự).");
  const out = [];
  TOKEN_RE.lastIndex = 0;
  let pos = 0;
  while (text.slice(pos).trim()) {
    TOKEN_RE.lastIndex = pos;
    const m = TOKEN_RE.exec(text);
    if (!m) throw new Error(`Không hiểu ký tự tại: "${text.slice(pos, pos + 12).trim()}".`);
    pos = TOKEN_RE.lastIndex;
    if (m[1]) out.push({ t: "num", v: readNumber(m[1], style, warnings) });
    else if (m[2]) {
      const u = unitOf(m[2]);
      if (u) out.push({ t: "unit", u });
      else if (/^x$/i.test(m[2])) out.push({ t: "*" });
      else throw new Error(`Không biết đơn vị "${m[2]}".`);
    } else out.push({ t: { "×": "*", "·": "*", ".": "*", "÷": "/", "−": "-" }[m[3]] || m[3] });
  }
  return out;
}

function parseExpr(src, style, warnings) {
  const tk = tokenizeExpr(src, style, warnings);
  let i = 0;
  const peek = (k = 0) => tk[i + k]?.t;

  // Đơn vị dính vào số: "kN/m2", "triệu đồng", "đồng/kWh". Dấu / hoặc . trước một SỐ là phép tính, không thuộc đơn vị.
  function units(q) {
    let { v, d } = q;
    const apply = (u, k) => {
      v *= u[0] ** k;
      d = addDim(d, u[1], k);
    };
    while (true) {
      if (peek() === "unit") apply(tk[i++].u, 1);
      else if ((peek() === "/" || peek() === "*") && peek(1) === "unit") {
        const k = peek() === "/" ? -1 : 1;
        i++;
        apply(tk[i++].u, k);
      } else return { v, d };
    }
  }
  function atom() {
    if (peek() === "num") return units({ v: tk[i++].v, d: POW.N });
    if (peek() === "(") {
      i++;
      const q = sum();
      if (peek() !== ")") throw new Error("Thiếu dấu đóng ngoặc.");
      i++;
      return units(q);
    }
    throw new Error("Biểu thức thiếu số hoặc sai cú pháp.");
  }
  function power() {
    const base = atom();
    if (peek() !== "^") return base;
    i++;
    const neg = peek() === "-";
    if (neg) i++;
    const e = atom();
    if (!sameDim(e.d, POW.N)) throw new Error("Số mũ không được có đơn vị.");
    const k = neg ? -e.v : e.v;
    return { v: base.v ** k, d: base.d.map((x) => x * k) };
  }
  function unary() {
    if (peek() === "-") {
      i++;
      const q = unary();
      return { v: -q.v, d: q.d };
    }
    if (peek() === "+") {
      i++;
      return unary();
    }
    return power();
  }
  function product() {
    let a = unary();
    while (peek() === "*" || peek() === "/") {
      const op = tk[i++].t;
      const b = unary();
      if (op === "/" && b.v === 0) throw new Error("Chia cho 0.");
      a = op === "*" ? { v: a.v * b.v, d: addDim(a.d, b.d) } : { v: a.v / b.v, d: addDim(a.d, b.d, -1) };
    }
    return a;
  }
  function sum() {
    let a = product();
    while (peek() === "+" || peek() === "-") {
      const op = tk[i++].t;
      const b = product();
      if (!sameDim(a.d, b.d)) throw Object.assign(new Error(`Cộng/trừ hai đại lượng khác loại: ${dimName(a.d)} và ${dimName(b.d)}.`), { code: "UNIT_MISMATCH" });
      a = { v: op === "+" ? a.v + b.v : a.v - b.v, d: a.d };
    }
    return a;
  }
  const q = sum();
  if (i < tk.length) throw new Error("Biểu thức thừa phần cuối hoặc sai cú pháp.");
  if (!Number.isFinite(q.v)) throw new Error("Kết quả không phải số hữu hạn.");
  return q;
}

const LABEL = { verified: "chắc chắn", unverified: "chưa kiểm được", contradicted: "mâu thuẫn" };
const round = (n) => Number(n.toPrecision(10));

export function checkCalc({ expression, stated, unit, tolerance_percent, number_style } = {}) {
  if (typeof expression !== "string" || !expression.trim()) throw new Error("Thiếu 'expression'.");
  const style = number_style === "en" ? "en" : "vn";
  const tol = Number(tolerance_percent) >= 0 && tolerance_percent !== null ? Number(tolerance_percent) : 0.5;
  const warnings = [];
  const done = (status, note, extra = {}) => ({
    tool: "check_calc", expression, ...(stated !== undefined ? { stated: String(stated) } : {}),
    status, status_label: LABEL[status], note, ...extra, warnings: [...new Set(warnings)],
    limitations: ["Chỉ xác nhận phép tính và đơn vị. Không xác nhận công thức, số đầu vào hay tiêu chuẩn áp dụng là đúng."]
  });

  let q;
  try {
    q = parseExpr(expression, style, warnings);
  } catch (e) {
    return done(e.code === "UNIT_MISMATCH" ? "contradicted" : "unverified", e.message);
  }
  const extra = { quantity: dimName(q.d), value_si: round(q.v) };
  if (unit) {
    try {
      const u = parseExpr(`1 ${unit}`, style, []);
      if (sameDim(u.d, q.d)) extra.computed = `${round(q.v / u.v)} ${unit}`;
      else warnings.push(`Không đổi được ra "${unit}": kết quả là ${dimName(q.d)}, còn "${unit}" là ${dimName(u.d)}.`);
    } catch (e) {
      warnings.push(`Đơn vị "${unit}": ${e.message}`);
    }
  }
  if (stated === undefined || stated === null || !String(stated).trim()) {
    return done("unverified", "Đã tính lại, nhưng không có 'stated' để so.", extra);
  }
  let s;
  try {
    s = parseExpr(String(stated), style, warnings);
  } catch (e) {
    return done("unverified", `Không đọc được 'stated': ${e.message}`, extra);
  }
  if (!sameDim(s.d, q.d)) {
    if (sameDim(s.d, POW.N)) return done("unverified", `Kết quả nêu ra thiếu đơn vị; biểu thức cho ${dimName(q.d)}.`, extra);
    return done("contradicted", `Sai đơn vị: biểu thức cho ${dimName(q.d)}, kết quả nêu là ${dimName(s.d)}.`, extra);
  }
  const diff = q.v === 0 ? (s.v === 0 ? 0 : Infinity) : (Math.abs(s.v - q.v) / Math.abs(q.v)) * 100;
  extra.difference_percent = Number.isFinite(diff) ? round(diff) : null;
  // Kết quả đúng tính theo đơn vị mà người viết đã dùng.
  const m = /^\s*[-+−]?\s*\d+(?:[.,]\d+)*\s*(\D.*)?$/u.exec(String(stated));
  if (m && !extra.computed) {
    const label = (m[1] || "").trim();
    try {
      const u = label ? parseExpr(`1 ${label}`, style, []) : { v: 1 };
      extra.computed = `${round(q.v / u.v)}${label ? ` ${label}` : ""}`;
    } catch {
      /* giữ value_si */
    }
  }
  if (diff <= tol) return done("verified", `Khớp (lệch ${round(diff)}%, cho phép ${tol}%).`, extra);
  const ratio = s.v / q.v;
  const p = Math.log10(Math.abs(ratio));
  const hint = ratio > 0 && Math.abs(p) > 0.9 && Math.abs(p - Math.round(p)) < 0.003 ? ` Lệch đúng 10^${Math.round(p)} lần, hay do nhầm đơn vị hoặc dấu phẩy.` : "";
  return done("contradicted", `Không khớp: kết quả đúng là ${extra.computed || extra.value_si}.${hint}`, extra);
}
