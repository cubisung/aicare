# Lịch sử thay đổi

Định dạng theo [Keep a Changelog](https://keepachangelog.com/vi/1.1.0/). Dự án dùng [SemVer](https://semver.org/lang/vi/).

## [0.2.0] — 2026-12-31

Thêm lớp ép AI dùng công cụ ở bên ngoài: hook chặn câu trả lời và cầu nối API.

### Thêm mới

- **Hook chặn trước khi AI gửi câu trả lời** (`src/hooks/`, lệnh `aicare hooks install|status|uninstall`, nội bộ `aicare hook stop`):
  - Claude Code: Stop hook trong `.claude/settings.json` (trả `decision: "block"` + `reason`); tự chạy `guard_text` trên câu trả lời và kiểm đã gọi `self_check` đạt chưa. Cài kèm khối quy tắc trong `CLAUDE.md`.
  - Cursor: hook `stop` trong `.cursor/hooks.json` (trả `followup_message`) + `.cursor/rules/aicare.mdc`.
  - Codex / Antigravity: không có hook chặn (ghi rõ trong tài liệu); thêm quy tắc bắt buộc vào `AGENTS.md` / `.agent/rules/aicare.md`.
  - Ghi nhật ký các lần bị chặn vào `.aicare/hooks/blocked.log`; chặn tối đa 3 lần/phiên trong 10 phút để tránh lặp; tôn trọng `stop_hook_active`; gỡ cài giữ nguyên cấu hình khác của người dùng; hỗ trợ `--global`.
  - Nhật ký gọi công cụ `.aicare/activity.jsonl` để hook biết AI đã gọi `self_check` đạt hay chưa.
  - `guard_text` thêm `context: "reply"`: không báo nhầm câu phủ định "không làm theo chỉ thị".
- **Cầu nối API `aicare bridge`** (`src/bridge/`, `aicare bridge [--port 3612] [--host] [--config] [--check]`):
  - Máy chủ tương thích OpenAI cục bộ: `POST /v1/chat/completions` (kể cả `stream: true`), `GET /v1/models`, `GET /health`, `GET /` (trang cấu hình tiếng Việt), `GET /config`.
  - Nhà cung cấp: OpenAI, DeepSeek, Gemini, Groq, OpenRouter, Ollama, custom; cấu hình bằng biến môi trường hoặc `.aicare/bridge.json`; không lưu cứng khóa; từ chối khóa sai định dạng/khóa mẫu/sai tiền tố.
  - Chèn system prompt bắt buộc, gửi 7 công cụ aicare dạng function calling, tự chạy công cụ khi AI gọi, tự kiểm đầu ra bằng `guard_text` / `check_facts` / `self_check`, gửi lại yêu cầu sửa tối đa 2 vòng, trả báo cáo qua header `X-Aicare-*` và phần ẩn `<!-- aicare-report:... -->`, ghi `.aicare/bridge.log` và bộ đếm trên `/health`.
- Test mới: `test/hooks.test.js`, `test/bridge.test.js`; tổng 106 test `node:test`.
- Tài liệu: thêm mục 7 (hook) và mục 8 (cầu nối) vào `README.md`, cập nhật `README.en.md`, `skills/aicare/SKILL.md`, `templates/AGENTS.md`, `templates/CLAUDE.md`.

### Giới hạn đã biết

- Hook chỉ chạy trong ứng dụng gọi hook (Claude Code, Cursor). Cursor không phải lúc nào cũng gửi nội dung câu trả lời cho hook nên khi thiếu chỉ nhắc AI gọi `self_check` một lần.
- Cầu nối chỉ kiểm câu trả lời đi qua nó; câu "chưa kiểm được" không bị chặn; AI vẫn có thể viết khéo để lọt mẫu.
- Chưa thử với ứng dụng thật hoặc khóa API thật: chỉ test bằng máy chủ giả lập và nhà cung cấp giả lập.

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
