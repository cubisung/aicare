# Lịch sử thay đổi

Định dạng theo [Keep a Changelog](https://keepachangelog.com/vi/1.1.0/). Dự án dùng [SemVer](https://semver.org/lang/vi/).

## [0.1.0] — 2026-12-30

Bản đầu tiên.

### Thêm mới

- Máy chủ MCP `aicare` viết bằng Node.js (ESM), không phụ thuộc gói ngoài. Chạy stdio mặc định; có thêm HTTP cục bộ `--http` (mặc định `127.0.0.1:3611`) với `POST /mcp`, trang sổ việc `GET /` và `GET /state.json`, `GET /tools`.
- 7 công cụ MCP:
  - `guard_text` — đánh dấu văn bản ngoài là dữ liệu, cảnh báo chỉ thị ẩn kiểu Việt/Anh, ký tự vô hình; không xóa nội dung.
  - `verify_claim` — kiểm một khẳng định: tính lại phép tính, đọc file, chạy lệnh kiểm, kiểm link, web search nếu có cấu hình; trả về `chắc chắn` / `chưa kiểm được` / `mâu thuẫn` kèm bằng chứng và trích dẫn dòng.
  - `check_facts` — kiểm nhiều khẳng định cùng lúc.
  - `task_state` — sổ việc bền trong `.aicare/state.json`: mục tiêu, yêu cầu gốc, bước, bằng chứng, điều kiện hoàn thành; `review` phát hiện dấu hiệu trôi và bước thiếu bằng chứng.
  - `self_check` — bảng kiểm trước khi báo xong: lệnh kiểm, file, mục tự đánh giá, đọc `git diff`, đối chiếu từng điều kiện; thiếu bằng chứng thì không cho báo xong.
  - `vn_context` — kho tri thức Markdown về ngữ cảnh người Việt (kế toán làm tay, giấy tờ giấy, Zalo, tiền mặt/ngân hàng, thiết kế dễ dùng, hàng xóm); mở rộng được qua `AICARE_KNOWLEDGE_DIR`.
  - `effort_hint` — ước lượng nhẹ/vừa/nặng theo từ khóa, gợi ý chỗ dùng AI nhanh, chỗ cần suy nghĩ kỹ, lệnh kiểm rẻ nhất.
- Gói skill `skills/aicare/SKILL.md` (frontmatter `name`/`description`) cho ứng dụng chỉ hỗ trợ skill chữ.
- Mẫu cấu hình: `templates/claude-code/.mcp.json`, `templates/codex/config.toml`, `templates/cursor/mcp.json`, `templates/antigravity/mcp_config.json`, `templates/AGENTS.md`, `templates/CLAUDE.md`, `templates/chatgpt-desktop.md`.
- Dòng lệnh: `aicare serve`, `aicare doctor`, `aicare tools`, `aicare state`, `aicare page` (trang HTML xem sổ việc).
- Ví dụ: `examples/prompt-injection/` và `examples/long-task/`.
- 72 test tự động bằng `node:test`.
- Tài liệu: `README.md` (tiếng Việt), `README.en.md` (tiếng Anh ngắn), `CONTRIBUTING.md`, `LICENSE` MIT.

### Giới hạn đã biết

- Nhận diện chỉ thị ẩn dựa trên mẫu từ khóa, có thể bỏ sót câu viết khéo hoặc báo nhầm.
- `verify_claim` chỉ mạnh bằng bằng chứng được cung cấp (file, lệnh, phép tính, link, web search đã cấu hình). Web search mặc định tắt.
- HTTP chưa có xác thực; chỉ nên nghe máy cục bộ.
