# Lịch sử thay đổi

Định dạng theo [Keep a Changelog](https://keepachangelog.com/vi/1.1.0/). Dự án dùng [SemVer](https://semver.org/lang/vi/).

## [0.4.0] — 2026-12-31

Bản an toàn: sửa các lỗi tìm thấy khi chạy thử 0.3.0.

### Thay đổi hành vi

- **Hook mặc định chỉ nhắc** (`nhac`), không chặn, không tốn thêm lượt AI. Bật lại bằng `aicare mode chan`.
- Lệnh shell qua HTTP và cầu nối tắt sẵn (`AICARE_HTTP_ALLOW_COMMAND=1`, `AICARE_BRIDGE_ALLOW_COMMAND=1` để bật).

### Sửa lỗi

- HTTP và cầu nối: trang web lạ gọi được công cụ và chạy lệnh trên máy. Nay kiểm Host, Origin, Content-Type; ra ngoài máy cục bộ thì bắt buộc `AICARE_HTTP_TOKEN`.
- `verify_claim`, `check_facts`, `self_check` đọc được file ngoài dự án (kể cả qua symlink). Nay từ chối; thêm thư mục bằng `AICARE_ALLOWED_DIRS`.
- `self_check` chỉ có mục tự khai vẫn được hook coi là đã kiểm, và dùng lại được cho phiên khác, việc khác. Nay cần có máy kiểm, vé dùng một lần, đúng phiên.
- Hook chặn nhầm câu phủ định, mô tả quy trình, hướng dẫn chạy lệnh, địa chỉ email.
- Hook bỏ qua `stop_hook_active` dù nhật ký 0.2.0 ghi là đã tôn trọng.
- Hook và máy chủ MCP ghi khác thư mục khi phiên chuyển vào thư mục con.
- `0,125` và `0.125` bị đọc thành 125.

### Thêm mới

- `check_calc`: tính lại biểu thức có đơn vị cho kỹ thuật, dự toán.
- `aicare mode [tat|nhac|chan] [--global]`.
- 13 test mới, tổng 148.

### Giới hạn đã biết

- Giới hạn đọc file không áp dụng cho lệnh kiểm: lệnh shell vẫn đọc được mọi thứ mà tài khoản của bạn đọc được.

## [0.3.0] — 2026-12-31

Cài một lần là chạy: giao AI cài là dùng được ngay — không cần gõ lệnh, không cần nhập khóa API, không cần chạy máy chủ.

### Thêm mới

- **Plugin Claude Code** (`.claude-plugin/plugin.json`, `.claude-plugin/marketplace.json`, `hooks/hooks.json`, `.mcp.json`): cài bằng một dòng `/plugin install aicare --marketplace cubisung/aicare` (hoặc `/plugin marketplace add cubisung/aicare` rồi `/plugin install aicare@aicare`). Plugin tự khai máy chủ MCP aicare (`node` + `${CLAUDE_PLUGIN_ROOT}/bin/aicare.js serve`) và hook Stop dạng exec form (`node` + args, không qua shell) cho mọi dự án — không cần `aicare hooks install` và không sửa `settings.json` từng dự án. Cú pháp manifest theo tài liệu chính thức Claude Code (plugin manifest reference, components, hooks, marketplace reference).
- **Tự cài sau khi cài npm** (`scripts/postinstall.js`, `src/setup/index.js`): phát hiện Claude Code (`~/.claude`), Cursor (`~/.cursor`), Codex (`~/.codex`), Antigravity (`~/.gemini/config`), rồi cài hook, quy tắc (toàn máy: `~/.claude/CLAUDE.md`, `~/.cursor/rules/aicare.mdc`, `~/.codex/AGENTS.md`, `~/.gemini/config/rules/aicare.md`) và đăng ký MCP (`~/.claude.json`, `~/.cursor/mcp.json`, `~/.codex/config.toml`, `~/.gemini/config/mcp_config.json`). Không hỏi, không ghi đè cấu hình khác, cấu hình hỏng thì giữ nguyên và báo. Tắt bằng `AICARE_SKIP_POSTINSTALL=1` / `AICARE_NO_AUTOINSTALL=1`.
- **Lệnh `aicare setup`** (tên khác `aicare cai-dat`; `--check`, `--remove`): tự cài cho ứng dụng đang có, tự kiểm 8 mục công cụ tại máy (với môi trường rỗng, chặn mạng), in một dòng tiếng Việt: đã bảo vệ ứng dụng nào, chưa bảo vệ ứng dụng nào. Gỡ cài chỉ xoá mục của aicare.
- **Cài một cú bấm cho Windows**: `cai-dat-aicare.bat` (CRLF, `chcp 65001`, mọi đường dẫn đặt trong nháy kép, tìm `node` trong PATH và các thư mục cài mặc định, gọi `aicare setup`, tự mở nodejs.org nếu chưa có Node.js) — chạy đúng khi đường dẫn có khoảng trắng hoặc tiếng Việt. Có hướng dẫn tạo lối tắt ngoài màn hình trong README.
- **Không cần khóa API**: 7 công cụ bảo vệ chính (`guard_text`, `self_check`, `task_state`, `check_facts` phần cục bộ, `verify_claim` phần cục bộ, `vn_context`, `effort_hint`) chạy tại máy, không gọi mạng, không đòi biến môi trường nào; mặc định sau khi cài là dùng bản tại máy. Có test tiến trình con với môi trường trống (chỉ có `PATH`).
- **Cầu nối tự dò nhà cung cấp**: khi không chỉ định, cầu nối tự tìm `OPENAI_API_KEY`, `DEEPSEEK_API_KEY`, `GEMINI_API_KEY`/`GOOGLE_API_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY` có sẵn, rồi Ollama cổng 11434, LM Studio cổng 1234 (thêm nhà cung cấp `lmstudio`). Thêm `aicare bridge --ensure` tự chạy nền khi cần; không tìm thấy thì báo rõ "cầu nối không cần thiết", phần còn lại vẫn tự chạy. Cầu nối KHÔNG bắt buộc.
- **Máy chủ MCP trong plugin** dùng `CLAUDE_PROJECT_DIR` (nếu có) để ghi nhật ký hoạt động vào đúng dự án của phiên; `hook stop` cũng nhận `CLAUDE_PROJECT_DIR`.
- **Test mới** (tổng 135 test `node:test`, giữ 106 test cũ đạt hết): `test/plugin.test.js` (manifest, marketplace, hooks, MCP, chạy thật hook và máy chủ MCP từ manifest), `test/setup.test.js` (postinstall, phát hiện ứng dụng, không ghi đè cấu hình khác, tắt bằng biến môi trường, cấu hình hỏng, gỡ cài rồi kiểm lại, selfTest 8/8), `test/local.test.js` (7 công cụ với môi trường rỗng, chặn mạng), `test/bridge-autodetect.test.js` (tự dò nhà cung cấp, CLI), `test/windows.test.js` (cú pháp tĩnh `.bat`, đường dẫn có khoảng trắng và tiếng Việt).
- Tài liệu: thêm mục "Cài một lần là xong" ở đầu `README.md`, cập nhật mục cài đặt, plugin Claude Code, cấu trúc thư mục, hook, cầu nối, giới hạn; cập nhật `README.en.md`, `templates/claude-code/.mcp.json`; `package.json` 0.3.0 (thêm `postinstall`, `files` cho plugin/hooks/bat).

### Giới hạn đã biết

- `cai-dat-aicare.bat` chưa chạy thử trên cmd.exe Windows thật; mới kiểm cú pháp tĩnh và chạy phần Node với đường dẫn có khoảng trắng/tiếng Việt.
- Chưa thử plugin, postinstall hay cầu nối với ứng dụng thật hoặc khóa API thật.
- Codex và Antigravity vẫn chỉ có quy tắc chữ (không có hook chặn mà aicare dùng). Cầu nối vẫn tùy chọn và không cần khóa nếu máy có Ollama/LM Studio.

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
