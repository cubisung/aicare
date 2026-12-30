// Trang HTML nhỏ xem trạng thái sổ việc (tiếng Việt, chữ to, một file).

import { escapeHtml } from "./text.js";
import { progressOf } from "./state.js";

const STATUS_LABEL = { todo: "Chưa làm", doing: "Đang làm", done: "Xong", blocked: "Bị chặn" };
const STATUS_ICON = { todo: "○", doing: "◐", done: "●", blocked: "✕" };

export function renderStatePage(state, opts = {}) {
  const exists = opts.exists !== false && state;
  const s = state || { goal: "", original_request: "", criteria: [], steps: [], notes: [], updated_at: "" };
  const p = progressOf(s);
  const rows = (s.steps || [])
    .map(
      (st) => `<tr>
      <td class="st st-${escapeHtml(st.status)}">${STATUS_ICON[st.status] || "?"} ${escapeHtml(STATUS_LABEL[st.status] || st.status)}</td>
      <td><b>${escapeHtml(st.id)}</b> ${escapeHtml(st.title)}</td>
      <td>${escapeHtml(st.evidence || "—")}</td>
    </tr>`
    )
    .join("\n");
  const criteria = (s.criteria || []).map((c) => `<li>${escapeHtml(c)}</li>`).join("\n");
  const notes = (s.notes || [])
    .slice(-20)
    .map((n) => `<li>${escapeHtml(n.text)} <small>(${escapeHtml(String(n.at || "").slice(0, 16).replace("T", " "))})</small></li>`)
    .join("\n");

  return `<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>aicare — Sổ việc</title>
<style>
  body { font-family: system-ui, "Segoe UI", Arial, sans-serif; font-size: 18px; line-height: 1.55; margin: 0; background: #f6f7f9; color: #1b1f24; }
  main { max-width: 900px; margin: 0 auto; padding: 20px 16px 48px; }
  h1 { font-size: 28px; margin: 8px 0 4px; }
  h2 { font-size: 22px; margin: 28px 0 8px; }
  .card { background: #fff; border: 1px solid #d9dde3; border-radius: 12px; padding: 16px 18px; margin: 12px 0; }
  .big { font-size: 22px; font-weight: 600; }
  .bar { height: 18px; background: #e3e6ea; border-radius: 9px; overflow: hidden; margin: 10px 0 4px; }
  .bar > div { height: 100%; background: #1a7f37; }
  .muted { color: #5b6570; }
  table { width: 100%; border-collapse: collapse; }
  th, td { text-align: left; padding: 10px 8px; border-bottom: 1px solid #e3e6ea; vertical-align: top; }
  th { font-size: 15px; color: #5b6570; font-weight: 600; }
  .st { white-space: nowrap; font-weight: 600; }
  .st-done { color: #1a7f37; } .st-doing { color: #9a6700; } .st-todo { color: #5b6570; } .st-blocked { color: #b42318; }
  ul, ol { padding-left: 24px; }
  code { background: #eef0f3; padding: 1px 5px; border-radius: 4px; }
  @media (max-width: 600px) { body { font-size: 17px; } th:nth-child(3), td:nth-child(3) { display: none; } }
</style>
</head>
<body>
<main>
  <h1>aicare — Sổ việc</h1>
  <p class="muted">Cập nhật lần cuối: ${escapeHtml(String(s.updated_at || "").slice(0, 19).replace("T", " ")) || "—"}${exists ? "" : " · Chưa có sổ việc trong dự án này"}</p>

  <div class="card">
    <div class="muted">Mục tiêu</div>
    <div class="big">${escapeHtml(s.goal || "(chưa có mục tiêu)")}</div>
    ${
      s.original_request && s.original_request !== s.goal
        ? `<p class="muted" style="margin-bottom:0">Yêu cầu gốc: ${escapeHtml(s.original_request)}</p>`
        : ""
    }
  </div>

  <div class="card">
    <div>Tiến độ: <b>${p.done}/${p.total}</b> bước xong (${p.percent}%)${p.doing ? ` · ${p.doing} đang làm` : ""}${p.blocked ? ` · ${p.blocked} bị chặn` : ""}</div>
    <div class="bar"><div style="width:${p.percent}%"></div></div>
  </div>

  <h2>Các bước</h2>
  <div class="card" style="padding:4px 12px">
    ${
      rows
        ? `<table><thead><tr><th>Trạng thái</th><th>Việc</th><th>Bằng chứng</th></tr></thead><tbody>${rows}</tbody></table>`
        : `<p class="muted">Chưa có bước nào.</p>`
    }
  </div>

  <h2>Điều kiện hoàn thành</h2>
  <div class="card">${criteria ? `<ol>${criteria}</ol>` : `<p class="muted" style="margin:0">Chưa có điều kiện hoàn thành.</p>`}</div>

  ${notes ? `<h2>Ghi chú</h2><div class="card"><ul>${notes}</ul></div>` : ""}

  <p class="muted">Trang này chỉ đọc file <code>.aicare/state.json</code>. Chạy <code>aicare page</code> để tạo lại, hoặc <code>aicare serve --http</code> rồi mở trang này.</p>
</main>
</body>
</html>
`;
}
