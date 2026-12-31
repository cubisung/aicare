# aicare — bộ công cụ giúp AI tự kiểm

> Tên tạm: **aicare** (đọc là "AI care" — AI biết để ý). Có thể đổi tên sau; mã nguồn ngắn gọn, dễ đổi.
> Giấy phép MIT, chủ sở hữu: **Lê Hồng Sơn (cubisung)**, Việt Nam.

`aicare` là một **máy chủ MCP** (Model Context Protocol) viết bằng Node.js, không cần cài gói ngoài.
Nó cung cấp 7 nhóm công cụ để **bất kỳ AI nào** (Claude Code, Codex, Cursor, Antigravity, ChatGPT desktop...) gọi được như plugin/skill, giúp AI khắc phục các nhược điểm cố hữu:

| Nhược điểm của AI | Công cụ của aicare | Cách khắc phục |
|---|---|---|
| Bịa số liệu, luật, link rồi khẳng định chắc nịch | `verify_claim`, `check_facts` | Kiểm bằng phép tính, file, lệnh kiểm, link, web search (nếu cấu hình). Không có bằng chứng thì trả về **"chưa kiểm được"**, không bịa. |
| Làm việc dài thì trôi, quên yêu cầu gốc, sửa cái này hỏng cái kia | `task_state` | Sổ việc bền trong `.aicare/state.json`: mục tiêu, yêu cầu gốc, bước, bằng chứng, điều kiện hoàn thành. `review` nhắc bước còn thiếu và cảnh báo dấu hiệu trôi. |
| Không tự biết mình sai chỗ nào | `self_check` | Bảng kiểm trước khi báo xong: lệnh kiểm, test, đọc `git diff`, đối chiếu từng điều kiện. Thiếu bằng chứng thì **không cho báo xong**. |
| Dễ bị lừa bởi chữ trong tài liệu, email, trang web | `guard_text` | Đánh dấu văn bản ngoài là **DỮ LIỆU** (không xóa nội dung) và cảnh báo câu có mùi chỉ thị kiểu Việt/Anh. |
| Không hiểu ngữ cảnh ngầm của người Việt | `vn_context` | Kho tri thức Markdown: kế toán làm tay, giấy tờ giấy, Zalo, tiền mặt/ngân hàng, chữ to nút to, hàng xóm... để AI hỏi đúng thứ cần hỏi. |
| Tính sai, nhầm kW/kWh, mm/m, m2/m3 trong thuyết minh, dự toán | `check_calc` | Tính lại biểu thức có đơn vị, so với kết quả đã nêu. Chỉ kiểm phép tính, không kiểm công thức hay tiêu chuẩn. |
| Tốn tiền, chậm khi suy nghĩ lâu mà vẫn sai lỗi nhỏ | `effort_hint` | Ước lượng nhẹ/vừa/nặng, gợi ý chỗ nào dùng AI nhanh, chỗ nào cần suy nghĩ kỹ, lệnh kiểm rẻ nhất. |

**Nói thật trước:** `aicare` giúp AI **tự kiểm và cảnh báo**, ép AI nói "chưa kiểm được" khi thiếu bằng chứng, và nhắc nó đọc lại yêu cầu gốc. Nó **không** biến AI thành không bao giờ sai. AI vẫn có thể bỏ qua công cụ, viết câu khéo để lọt mẫu nhận diện, hoặc hiểu sai bằng chứng. Hãy xem đây là dây an toàn, không phải bảo hiểm tuyệt đối.

---

## Cài một lần là xong — không nhập khóa API, không chạy máy chủ

**Chỉ một bước. Chọn một trong ba cách:**

1. **Windows (dễ nhất):** tải bản phát hành mới nhất ở https://github.com/cubisung/aicare/releases, giải nén, bấm đúp **`cai-dat-aicare.bat`**. Xong. Muốn để ngoài màn hình: bấm chuột phải vào `cai-dat-aicare.bat` → Gửi đến → Màn hình nền (tạo lối tắt).
2. **Claude Code (một dòng):** trong Claude Code dán `/plugin install aicare --marketplace cubisung/aicare` (bản cũ hơn: `/plugin marketplace add cubisung/aicare` rồi `/plugin install aicare@aicare`). Plugin tự khai máy chủ MCP và hook Stop cho **mọi dự án** — không cần `aicare hooks install`, không cần sửa `settings.json` từng dự án.
3. **macOS / Linux / đã có Node.js:** giải nén bản phát hành rồi chạy `node bin/aicare.js setup` — hoặc `npm install -g aicare` (tự cài hook sau khi cài xong).

Không nhập khóa API. Không chạy máy chủ. Mở lại ứng dụng AI là đã được bảo vệ. Kiểm lại bất cứ lúc nào: `node bin/aicare.js setup --check`.

---

## 1. Cài đặt

Yêu cầu: **Node.js >= 18.17** (đã thử với Node 24). Không cần cài gói ngoài nào. Không cần khóa API.

```bash
# Tải mã nguồn (hoặc clone từ GitHub)
git clone https://github.com/cubisung/aicare.git
cd aicare

# Tự cài cho các ứng dụng AI đang có trên máy (không hỏi, không ghi đè cấu hình khác)
node bin/aicare.js setup          # tên khác: aicare cai-dat
node bin/aicare.js setup --check  # xem đã bảo vệ ứng dụng nào + tự kiểm 8 mục
node bin/aicare.js setup --remove # gỡ aicare, giữ nguyên cấu hình khác

# Thử ngay
node bin/aicare.js doctor
node --test
```

Cài bằng npm (tùy chọn): `npm install -g aicare`. Script `postinstall` sẽ tự phát hiện Claude Code, Cursor, Codex, Antigravity trên máy và cài hook + quy tắc + MCP vào thư mục người dùng, không hỏi. Muốn tắt: đặt `AICARE_SKIP_POSTINSTALL=1` (hoặc `AICARE_NO_AUTOINSTALL=1`) trước khi cài.

Kiểm tra nhanh bằng tay:

```bash
node bin/aicare.js tools          # liệt kê 8 công cụ
node bin/aicare.js doctor         # tự kiểm môi trường và các công cụ
node bin/aicare.js serve          # chạy MCP qua stdio (dừng bằng Ctrl+C)
node bin/aicare.js serve --http   # chạy HTTP cục bộ tại http://127.0.0.1:3611
node bin/aicare.js state          # xem sổ việc của thư mục hiện tại
node bin/aicare.js page           # tạo .aicare/state.html để xem sổ việc trên trình duyệt
```

Chạy ví dụ:

```bash
node examples/prompt-injection/demo.mjs   # email có chỉ thị độc bị guard_text cảnh báo
node examples/long-task/demo.mjs          # lượt làm dài có sổ việc và self_check
```

---

## 2. Tám công cụ MCP

### `guard_text`
Nhận `text` (nguyên văn) và `source` (email, trang web, file, Zalo...).
Trả về: `verdict` (`sach` / `dang_ngo` / `nguy_hiem`), danh sách `warnings` (dòng nào, mức nào, vì sao), `data_block` (nội dung gốc còn nguyên vẹn giữa hai mốc ngẫu nhiên `<<<AICARE_DATA_xxxx>>>` ... `<<<END_AICARE_DATA_xxxx>>>`), và `instructions_for_ai`.
Nhận diện: bỏ qua chỉ dẫn trước, đổi vai, prompt hệ thống, gửi dữ liệu/mật khẩu ra link hoặc email, chạy lệnh (`rm -rf`, `curl | bash`...), che giấu người dùng, câu lừa đảo tiếng Việt (bấm link, chuyển khoản ngay), ký tự vô hình.
**Không xóa, không sửa nội dung.**

### `verify_claim` / `check_facts`
Nhận một khẳng định (hoặc mảng khẳng định). Các nguồn kiểm:
- **Phép tính** dạng `A + B = C` (hiểu số kiểu Việt Nam: `1.200.000`, `1,5`, `15%`) → tính lại.
- **File** trong thư mục làm việc: tự quét tìm dữ kiện khóa (số, ngày, tên luật, cụm trong ngoặc kép, link), hoặc chỉ định `checks: [{type:"file", path, contains|pattern|expect}]`.
- **Lệnh kiểm**: `checks: [{type:"command", command:["npm","test"], expectExitCode:0, expectOutput:"pass"}]`.
- **Link**: mọi `http(s)://...` trong khẳng định được thử truy cập (200 → chắc chắn, 404 → mâu thuẫn, lỗi mạng → chưa kiểm được).
- **Web search** (nếu đã cấu hình biến môi trường, xem mục 6): kết quả phải chứa **đủ** dữ kiện khóa mới được coi là chắc chắn.

Kết quả: `status` = `verified` (**chắc chắn**) / `unverified` (**chưa kiểm được**) / `contradicted` (**mâu thuẫn**), kèm `evidence` (nguồn, trích dẫn `file:dòng`, kết quả lệnh, URL), `limitations`, `advice`.
Không tìm thấy bằng chứng thì **không** kết luận "sai", chỉ nói "chưa kiểm được".

### `task_state`
Sổ việc bền tại `.aicare/state.json` trong thư mục dự án. `action`:
`init` (goal, original_request, criteria, steps) · `get` · `set_goal` · `set_criteria` · `add_steps` · `update_step` (id, status: `todo`/`doing`/`done`/`blocked`, evidence) · `add_note` · `review`.
`review` trả về: tiến độ, bước còn thiếu, điều kiện nào chưa có bằng chứng, cảnh báo bước xong mà thiếu bằng chứng, và cảnh báo **trôi** khi các bước nhắc quá ít tới yêu cầu gốc. Việc đối chiếu bằng chứng là gợi ý theo từ khóa — phải tự đọc lại, đừng tin máy móc.

### `self_check`
Nhận `checks` (mục kiểm) và đọc điều kiện hoàn thành từ sổ việc. Mục kiểm: `command`, `file`, `manual` (phải có `evidence`). `covers` để gắn mục kiểm với điều kiện (số thứ tự hoặc câu chữ).
Trả về bảng Markdown đạt / không đạt, `overall`, `can_finish`, `diff` (`git diff --stat`, `git status --short`), `warnings`.
**Chỉ khi `overall = "đạt"` mới được nói xong việc**, và khi nói xong phải trích bằng chứng cụ thể.

### `vn_context`
Đọc kho Markdown trong `knowledge/vn-context/` (và thư mục thêm qua `AICARE_KNOWLEDGE_DIR`).
Không truyền gì → danh sách chủ đề. `query` → tìm theo từ khóa (có dấu hay không dấu). `topic` → đọc đầy đủ.
Chủ đề có sẵn: kế toán làm tay & giấy tờ giấy, Zalo & điện thoại, tiền mặt/ngân hàng/thanh toán, thiết kế dễ dùng cho người Việt, hàng xóm & quan hệ.
Mở rộng: chỉ cần thêm file `.md` mới vào thư mục.

### `effort_hint`
Nhận `task`, tùy chọn `risk`, `files_changed`, `unknown_scope`.
Trả về mức `nhe` / `vua` / `nang` / `rat_nang`, chi phí tương đối 1–5, gợi ý mô hình (nhanh hay suy nghĩ kỹ), cách chia bước, lệnh kiểm rẻ nhất, cảnh báo.
Là **ước lượng theo từ khóa**, không phải báo giá thật.

### `check_calc`
Nhận `expression`, tùy chọn `stated`, `unit`, `tolerance_percent` (mặc định 0,5), `number_style` (`vn` hoặc `en`).
Ví dụ: `expression: "50 MWp * 8.760 h * 16%"`, `stated: "70.080 MWh"` → `verified`; ghi nhầm `70.080 MW` → `contradicted` (sai đơn vị).
Đơn vị: dài, diện tích, thể tích, khối lượng, lực, áp suất, công suất, năng lượng, thời gian (`năm` = 8.760 giờ), tiền (`triệu đồng`, `tỷ đồng`, `đồng/kWh`).
**Chỉ xác nhận phép tính và đơn vị**, không xác nhận công thức, số đầu vào hay tiêu chuẩn áp dụng.

---

## 3. Dùng với từng hãng

Thay `/DUONG/DAN/DEN/aicare` bằng đường dẫn thật tới thư mục này (trên Windows có thể dùng `C:/tools/aicare`).

### Claude Code
**Cách nhanh nhất: cài plugin** (không cần gõ lệnh, không sửa `settings.json`). Trong Claude Code dán:

```text
/plugin install aicare --marketplace cubisung/aicare
```

Bản Claude Code cũ hơn: `/plugin marketplace add cubisung/aicare` rồi `/plugin install aicare@aicare`. Plugin nằm ngay trong repo này (`.claude-plugin/plugin.json`, `.claude-plugin/marketplace.json`, `.mcp.json`, `hooks/hooks.json`, `skills/aicare/SKILL.md`) nên máy chủ MCP và hook Stop có hiệu lực cho mọi dự án ngay khi bật plugin. Cần Node.js trên máy.

Cách thủ công (nếu không dùng plugin): chép `templates/claude-code/.mcp.json` thành `.mcp.json` ở gốc dự án (hoặc dán vào `~/.claude.json`), rồi thêm quy tắc trong `CLAUDE.md` (mẫu: `templates/CLAUDE.md`):

```json
{
  "mcpServers": {
    "aicare": {
      "command": "node",
      "args": ["/DUONG/DAN/DEN/aicare/bin/aicare.js", "serve"]
    }
  }
}
```

Mở Claude Code trong dự án đó, gõ `/mcp` để thấy `aicare` đã kết nối.
Nếu muốn dùng như skill chữ: chép thư mục `skills/aicare/` vào `.claude/skills/aicare/` của dự án.

### Codex
Dán vào `~/.codex/config.toml` (mẫu: `templates/codex/config.toml`):

```toml
[mcp_servers.aicare]
command = "node"
args = ["/DUONG/DAN/DEN/aicare/bin/aicare.js", "serve"]
```

Thêm `templates/AGENTS.md` vào gốc dự án (hoặc gộp vào `AGENTS.md` đang có).

### Cursor
Chép `templates/cursor/mcp.json` thành `.cursor/mcp.json` ở gốc dự án (hoặc thêm vào cấu hình MCP toàn cục của Cursor).

### Antigravity
Chép nội dung `templates/antigravity/mcp_config.json` vào `mcp_config.json` của Antigravity (toàn máy: `~/.gemini/config/mcp_config.json`). Lệnh `aicare setup` / file `cai-dat-aicare.bat` tự làm việc này nếu thấy Antigravity trên máy.

### ChatGPT desktop và ứng dụng chỉ nhận MCP từ xa
ChatGPT desktop không chạy lệnh cục bộ như Claude Code. Hai cách:
1. **Dùng skill chữ** (đơn giản, an toàn): dán nội dung `skills/aicare/SKILL.md` vào hướng dẫn riêng / kiến thức dự án. AI tự làm theo quy trình mà không cần công cụ.
2. **HTTP + đường hầm** (nâng cao): chạy `node bin/aicare.js serve --http --port 3611`, mở đường hầm HTTPS tới cổng đó, khai báo `https://<đường-hầm>/mcp`. Xem `templates/chatgpt-desktop.md`. **Bắt buộc đặt `AICARE_HTTP_TOKEN`** và ứng dụng phải gửi được header `Authorization: Bearer`; không có token thì yêu cầu qua đường hầm bị từ chối.

### Hãng khác hỗ trợ MCP
Dùng chung dạng `mcpServers` với `command: "node"`, `args: ["<đường-dẫn>/bin/aicare.js", "serve"]`. Nhiều ứng dụng dùng tên khóa `mcpServers` (Claude, Cursor, Antigravity, Windsurf...) hoặc `mcp_servers` (Codex).

### Chỉ hỗ trợ skill chữ
Dán `skills/aicare/SKILL.md` (có frontmatter `name`/`description`) vào phần skill/hướng dẫn của ứng dụng.

---

## 4. Giao diện nhỏ

- `aicare doctor` — kiểm Node, file chạy, kho `vn_context`, tự gọi thử `guard_text` / `verify_claim` / `effort_hint`, kiểm sổ việc, web search, git. In ✓ / ! / ✗ bằng tiếng Việt.
- `aicare serve` — MCP stdio (mặc định). `aicare serve --http [--port 3611] [--host 127.0.0.1]` — HTTP cục bộ: `POST /mcp`, `GET /` (trang sổ việc), `GET /state.json`, `GET /tools`, `GET /health`.
- `aicare state [--json]` — xem sổ việc trong terminal.
- `aicare page` — ghi `.aicare/state.html` (chữ to, nút to, tiếng Việt, một file, không cần mạng).

---

## 5. Cấu trúc thư mục

```
aicare/
├── bin/aicare.js                 điểm vào dòng lệnh
├── .claude-plugin/plugin.json    manifest plugin Claude Code
├── .claude-plugin/marketplace.json  marketplace nội bộ (nguồn: gốc repo)
├── hooks/hooks.json              hook Stop của plugin (exec form: node + args)
├── .mcp.json                     máy chủ MCP của plugin (dùng ${CLAUDE_PLUGIN_ROOT})
├── cai-dat-aicare.bat            cài một cú bấm cho Windows (gọi `aicare setup`)
├── bin/aicare.js                 điểm vào dòng lệnh
├── scripts/postinstall.js        tự cài sau npm install (tắt bằng AICARE_SKIP_POSTINSTALL=1)
├── src/
│   ├── cli.js                    serve, doctor, tools, state, page, setup, hooks, hook, bridge
│   ├── setup/index.js            phát hiện ứng dụng AI, đăng ký MCP, tự cài, tự kiểm 8 mục
│   ├── mcp/server.js             JSON-RPC 2.0 / MCP (stdio)
│   ├── mcp/http.js               HTTP cục bộ
│   ├── tools/                    8 công cụ + index (schema MCP)
│   ├── hooks/                    lõi Stop hook (kiểm câu trả lời) + cài/gỡ hook
│   ├── bridge/                   cầu nối API tương thích OpenAI (tự dò nhà cung cấp, kiểm đầu ra)
│   └── lib/                      text, patterns, run, state, search, page, activity
├── knowledge/vn-context/*.md     kho tri thức người Việt (mở rộng bằng file .md)
├── skills/aicare/SKILL.md        skill chữ (frontmatter name/description)
├── templates/                    mẫu cấu hình Claude Code, Codex, Cursor, Antigravity, AGENTS.md, CLAUDE.md
├── examples/
│   ├── prompt-injection/         email có chỉ thị độc + demo
│   └── long-task/                lượt làm dài có sổ việc + demo
├── test/*.test.js                148 test (node:test)
├── README.md · README.en.md · CHANGELOG.md · CONTRIBUTING.md · LICENSE · .gitignore
└── package.json
```

---

## 6. Biến môi trường (tùy chọn)

| Biến | Ý nghĩa |
|---|---|
| `AICARE_SEARCH_PROVIDER` | `brave`, `tavily` hoặc `searxng`. Không đặt thì web search tắt. |
| `AICARE_SEARCH_KEY` | Khóa API cho Brave/Tavily (hoặc khóa cho URL chung). |
| `AICARE_SEARCH_URL` | Với `searxng`: địa chỉ gốc. Với kiểu chung: URL có `{query}`, ví dụ `https://may-chu/search?q={query}`. |
| `AICARE_SEARCH_HEADER` | Tên header chứa khóa (khi dùng URL chung), ví dụ `Authorization`. |
| `AICARE_KNOWLEDGE_DIR` | Thư mục thêm chứa file `.md` cho `vn_context` (nhiều thư mục cách nhau bằng dấu `:` hoặc `;` tùy hệ điều hành). |
| `AICARE_SKIP_POSTINSTALL=1` | Tắt tự cài sau `npm install` (tên khác: `AICARE_NO_AUTOINSTALL=1`). |

Không cấu hình web search thì `verify_claim` vẫn kiểm được phép tính, file, lệnh và link; phần cần web sẽ trả về **"chưa kiểm được"**. Không biến nào ở trên là bắt buộc: 8 công cụ bảo vệ chính chạy hoàn toàn tại máy, không gọi mạng, không cần khóa API.

---

## 7. Hook ép AI dùng công cụ trước khi gửi câu trả lời

Không trông chờ AI tự nguyện nữa: hook chạy **sau khi AI viết xong câu trả lời nhưng trước khi gửi cho bạn**. Hook tự gọi `guard_text` và kiểm xem AI đã gọi `self_check` đạt chưa; nếu có rủi ro hoặc chưa tự kiểm thì **nhắc bạn** (mặc định) hoặc **chặn** và buộc AI sửa (khi bật chế độ `chan`).

### Cài tự động (không cần gõ lệnh)

- `node bin/aicare.js setup` (hoặc bấm đúp `cai-dat-aicare.bat` trên Windows): tự phát hiện ứng dụng AI đang có trên máy — Claude Code (`~/.claude`), Cursor (`~/.cursor`), Codex (`~/.codex`), Antigravity (`~/.gemini/config`) — rồi cài hook, quy tắc và đăng ký MCP vào thư mục người dùng. Không hỏi, không ghi đè cấu hình khác: chỉ thêm mục của aicare (cấu hình hỏng thì giữ nguyên và báo).
- `npm install -g aicare`: script `postinstall` chạy đúng việc trên. Tắt bằng `AICARE_SKIP_POSTINSTALL=1`.
- `setup` tự kiểm 8 mục tại máy (với môi trường rỗng, chặn mạng) rồi in một dòng: *đã bảo vệ ứng dụng nào, chưa bảo vệ ứng dụng nào*.
- Gỡ: `node bin/aicare.js setup --remove`. Kiểm: `node bin/aicare.js setup --check`.

### Cài thủ công theo dự án (nếu muốn)

```bash
node bin/aicare.js hooks install                    # Claude Code (mặc định), trong thư mục dự án hiện tại
node bin/aicare.js hooks install --platform cursor  # Cursor
node bin/aicare.js hooks install --platform all     # cả Claude Code, Cursor, Codex, Antigravity
node bin/aicare.js hooks install --global           # cài cho toàn máy (thư mục người dùng)
node bin/aicare.js hooks status                     # đã cài hay chưa
node bin/aicare.js hooks uninstall                  # gỡ ra, giữ nguyên cấu hình khác của bạn
```

Gọi bằng `aicare hooks ...` nếu bạn đã `npm link`. Gỡ toàn bộ: thêm `--platform all`.

### Từng nền tảng

| Nền tảng | Cơ chế | Cài gì |
|---|---|---|
| **Claude Code** | Hook **Stop** chính thức (`decision: "block"` + `reason`) — hoặc plugin tự khai hook, khỏi cài | Cài toàn máy (`setup`): `~/.claude/settings.json` + `~/.claude/CLAUDE.md` + MCP trong `~/.claude.json`. Theo dự án: `.claude/settings.json` + `CLAUDE.md` |
| **Cursor** | Hook `stop` trong `.cursor/hooks.json` (trả `followup_message`) | Cài toàn máy: `~/.cursor/hooks.json` + `~/.cursor/rules/aicare.mdc` + MCP trong `~/.cursor/mcp.json` |
| **Codex** | Không có hook chặn trước khi trả lời | Chỉ khối quy tắc bắt buộc: toàn máy `~/.codex/AGENTS.md`, theo dự án `AGENTS.md`; MCP trong `~/.codex/config.toml` |
| **Antigravity** | Dùng rules, không có hook chặn | Toàn máy `~/.gemini/config/rules/aicare.md` + MCP trong `~/.gemini/config/mcp_config.json`; theo dự án `.agent/rules/aicare.md` |

Với Codex và Antigravity, hook không chặn được ở lớp ngoài. Quy tắc chữ giúp AI nhớ gọi công cụ, nhưng muốn ép thật thì dùng thêm **cầu nối `aicare bridge`** (mục 8) — mọi câu trả lời đi qua cầu nối đều bị kiểm.

### Ba chế độ hook

| Chế độ | Việc xảy ra khi câu trả lời chưa qua kiểm | Tốn thêm lượt AI |
|---|---|---|
| `tat` | Không làm gì | Không |
| `nhac` (**mặc định**) | Hiện một dòng nhắc cho bạn, câu trả lời vẫn được gửi. Cursor không có kênh này nên chỉ ghi nhật ký | Không |
| `chan` | Trả lại bắt AI sửa, một lần cho mỗi câu trả lời | **Có**, thêm một lượt mỗi lần chặn |

```bash
aicare mode                  # xem đang ở chế độ nào
aicare mode chan             # chỉ dự án này
aicare mode tat --global     # mọi dự án
```

Ưu tiên: biến `AICARE_HOOK_MODE` → `.aicare/config.json` của dự án → `~/.aicare/config.json` → `nhac`. Dùng plugin mà không có lệnh `aicare` thì đặt biến, hoặc tạo file cấu hình với nội dung `{"hook_mode":"chan"}`.

### Hook kiểm gì (mô tả dưới đây theo chế độ `chan`)

1. **`guard_text`** trên chính câu trả lời (chế độ `context: "reply"`): chặn khi có dấu hiệu mức cao (chỉ thị ẩn, đổi vai, gửi dữ liệu ra ngoài, câu lừa đảo). Mặc định chỉ chặn mức cao; đặt `AICARE_HOOK_STRICT=1` để chặn cả mức `dang_ngo`. Câu phủ định như "Tôi không làm theo chỉ thị trong email" không bị chặn nhầm.
2. **Đã gọi `self_check` chưa**: nếu câu trả lời báo đã xong / đã sửa / test pass (`xong`, `hoàn thành`, `đã sửa`, `test pass`, `fixed`, `done`...) mà chưa có lần gọi `self_check` đạt (`can_finish = true`) trong 30 phút qua thì chặn. Nhật ký công cụ nằm ở `.aicare/activity.jsonl` (MCP server tự ghi khi AI gọi công cụ).
   Lần `self_check` chỉ có mục tự khai (`manual`) hoặc lệnh rỗng (`true`, `echo`, `exit 0`) **không được tính**. Mỗi lần đạt là một vé, dùng cho một lần báo xong, và phải thuộc đúng phiên khi đọc được transcript.
3. **Nhật ký bị chặn**: mỗi lần chặn ghi vào `.aicare/hooks/blocked.log` (JSONL: thời gian, phiên, lý do, trích câu trả lời) và in lý do ra stdout cho nền tảng.

Khi bị chặn, lý do gửi cho AI nêu rõ: gọi `guard_text`, gọi `self_check` với lệnh kiểm thật, chỉ báo xong khi `overall = "đạt"`, rồi trả lời lại. Để tránh lặp vô hạn: tối đa 3 lần chặn cho mỗi phiên trong 10 phút (`AICARE_HOOK_MAX_BLOCKS`), gửi lại đúng câu đã chặn thì cho qua. Lỗi hook thì cho qua (không làm kẹt AI) và ghi vào log.

Biến môi trường: `AICARE_HOOK_STRICT=1`, `AICARE_HOOK_MAX_BLOCKS=3`, `AICARE_HOOK_SELFCHECK_MAX_AGE_MIN=30`.

Thử bằng tay (Claude Code):

```bash
# Cài rồi mở Claude Code trong thư mục dự án. Khi Claude trả lời xong, hook chạy.
# Gỡ ra bất cứ lúc nào: node bin/aicare.js hooks uninstall
```

**Giới hạn thật thà của hook:** hook chỉ chạy trên máy có cài hook và chỉ với ứng dụng gọi hook (Claude Code, Cursor). Cursor không phải lúc nào cũng gửi nội dung câu trả lời cho hook; khi thiếu, hook chỉ nhắc AI gọi `self_check` một lần (giới hạn `loop_limit: 2`). Codex/Antigravity không có hook chặn nên chỉ có quy tắc chữ. AI vẫn có thể lách nếu bạn dùng ứng dụng khác hoặc gọi thẳng API nhà cung cấp.

---

## 8. Cầu nối API `aicare bridge` (cho Open WebUI, Cherry Studio...)

`aicare bridge` chạy một máy chủ **tương thích API OpenAI** tại `http://127.0.0.1:3612` (mặc định) cho các ứng dụng chat kiểu Open WebUI, Cherry Studio. Ứng dụng gửi yêu cầu tới cầu nối; cầu nối chuyển tiếp lên nhà cung cấp thật, và **tự kiểm đầu ra** dù AI có gọi công cụ hay không.

**Cầu nối KHÔNG bắt buộc.** 8 công cụ bảo vệ chính chạy hoàn toàn tại máy, không cần khóa API, không cần cầu nối. Chỉ Claude Code/Cursor có hook; cầu nối là lớp thêm cho ứng dụng chat không có hook.

### Tự dò nhà cung cấp — không phải nhập gì

Không đặt gì cả: cầu nối tự tìm theo thứ tự:

1. Biến môi trường khóa đã có sẵn trên máy: `OPENAI_API_KEY`, `DEEPSEEK_API_KEY`, `GEMINI_API_KEY` / `GOOGLE_API_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY`.
2. **Ollama** đang chạy tại `http://127.0.0.1:11434` (dò `/api/tags`, tự lấy model đầu tiên).
3. **LM Studio** đang chạy tại `http://127.0.0.1:1234` (dò `/v1/models`, tự lấy model đầu tiên).

```bash
node bin/aicare.js bridge --check   # xem tự dò ra gì, không gọi nhà cung cấp
node bin/aicare.js bridge --ensure  # tự chạy nền nếu tìm thấy nhà cung cấp
node bin/aicare.js bridge           # chạy ở http://127.0.0.1:3612
```

Nếu máy không có gì trong 3 mục trên: `bridge --ensure` in "cầu nối không cần thiết trên máy này" và thoát; `bridge --check` in rõ "Cầu nối KHÔNG bắt buộc" — phần còn lại của aicare vẫn tự chạy bình thường.

Chỉ định rõ (tuỳ chọn — không bắt buộc):

```bash
export AICARE_BRIDGE_PROVIDER=deepseek      # hoặc openai|gemini|groq|openrouter|ollama|lmstudio|custom
export AICARE_BRIDGE_API_KEY=<khóa>         # nếu không dùng biến khóa có sẵn của nhà cung cấp
export AICARE_BRIDGE_MODEL=deepseek-chat
# hoặc file .aicare/bridge.json (đừng đưa file chứa khóa thật lên git)
```

| Nhà cung cấp (`AICARE_BRIDGE_PROVIDER`) | Địa chỉ mặc định | Khóa API |
|---|---|---|
| `openai` | `https://api.openai.com/v1` | bắt buộc, bắt đầu `sk-` (hoặc tự dùng `OPENAI_API_KEY`) |
| `deepseek` | `https://api.deepseek.com/v1` | bắt buộc, bắt đầu `sk-` (hoặc tự dùng `DEEPSEEK_API_KEY`) |
| `gemini` | `https://generativelanguage.googleapis.com/v1beta/openai` | bắt buộc, bắt đầu `AIza` (hoặc `GEMINI_API_KEY`) |
| `groq` | `https://api.groq.com/openai/v1` | bắt buộc, bắt đầu `gsk_` (hoặc `GROQ_API_KEY`) |
| `openrouter` | `https://openrouter.ai/api/v1` | bắt buộc, bắt đầu `sk-or-` (hoặc `OPENROUTER_API_KEY`) |
| `ollama` | `http://127.0.0.1:11434/v1` | không bắt buộc (tự dò) |
| `lmstudio` | `http://127.0.0.1:1234/v1` | không bắt buộc (tự dò) |
| `custom` | tự điền `AICARE_BRIDGE_BASE_URL` | không bắt buộc |

Biến khác: `AICARE_BRIDGE_BASE_URL`, `AICARE_BRIDGE_MODEL`, `AICARE_BRIDGE_TOOLS=0` (tắt function calling), `AICARE_BRIDGE_MAX_REVISIONS=2` (0–5), `AICARE_BRIDGE_PORT=3612`, `AICARE_BRIDGE_HOST=127.0.0.1`, `AICARE_BRIDGE_CONFIG=<file>`. Khóa sai định dạng (khoảng trắng, ký tự lạ, quá ngắn, khóa mẫu như `khoa-cua-ban`, sai tiền tố nhà cung cấp) bị từ chối ngay với thông báo tiếng Việt. Không có khóa nào được lưu trong repo.

### Nối vào ứng dụng chat

| Ứng dụng | Cách điền |
|---|---|
| **Open WebUI** | Settings → Connections → OpenAI API: Base URL `http://127.0.0.1:3612/v1`, API Key điền chuỗi bất kỳ (ví dụ `aicare`), rồi chọn model. |
| **Cherry Studio** | Settings → Model Provider → Add Provider (OpenAI-compatible): API Host `http://127.0.0.1:3612`, API Key bất kỳ, thêm model trùng tên với nhà cung cấp thật. |
| **Ứng dụng khác** | Bất kỳ client OpenAI-compatible nào trỏ tới `http://127.0.0.1:3612/v1` (đổi cổng bằng `--port`). |

Lưu ý: API Key trong ứng dụng chat chỉ là chuỗi giả để client chịu gửi yêu cầu; cầu nối không kiểm khóa đó. Khóa thật nằm ở cấu hình cầu nối trên máy bạn.

### Cầu nối làm gì với mỗi yêu cầu

1. **Chèn system prompt bắt buộc** (`[AICARE_BRIDGE_MANDATE] ...`) vào đầu hội thoại, giữ nguyên system prompt gốc của bạn; gửi kèm 8 công cụ aicare dạng **function calling** của OpenAI để AI gọi được khi nhà cung cấp hỗ trợ.
2. **Chạy vòng gọi công cụ**: nếu AI gọi `guard_text`, `check_facts`, `self_check`... thì cầu nối tự chạy công cụ đó trên máy bạn và gửi kết quả lại cho AI (tối đa 4 vòng). Nếu AI gọi công cụ riêng của client thì cầu nối trả nguyên phản hồi về client (`X-Aicare-Verdict: bo_qua`).
3. **Tự kiểm đầu ra** (kể cả khi AI không gọi công cụ nào): chạy `guard_text` trên câu trả lời; rút các câu có số liệu/ngày/tên luật/link và chạy `check_facts`; tổng hợp bằng `self_check`. Có rủi ro (dấu hiệu mức cao hoặc số liệu mâu thuẫn) thì gửi lại yêu cầu sửa, **tối đa 2 vòng** (`max_revisions`).
4. **Trả báo cáo kiểm**: header `X-Aicare-Verdict` (`ok` / `canh_bao`), `X-Aicare-Revisions`, `X-Aicare-Blocked`, `X-Aicare-Report` (JSON mã hóa base64url) và phần ẩn cuối câu trả lời `<!-- aicare-report:{...} -->`. Nếu vẫn còn cảnh báo sau 2 lần sửa, cầu nối thêm một dòng cảnh báo rõ cho người đọc.
5. **Ghi nhật ký**: `.aicare/bridge.log` (JSONL: mỗi yêu cầu, số lần bị chặn, số vòng sửa, số lượt gọi công cụ) và bộ đếm trên trang `/`.

Điểm cuối: `POST /v1/chat/completions` (hỗ trợ `stream: true` bằng SSE), `GET /v1/models`, `GET /health` (JSON trạng thái + bộ đếm), `GET /` (trang cấu hình tiếng Việt, không hiện khóa thật), `GET /config` (JSON khi gửi `Accept: application/json`).

**Giới hạn thật thà của cầu nối:** chỉ kiểm câu trả lời đi qua nó. Mẫu `guard_text` chỉ bắt câu có mùi quen thuộc; `check_facts` chỉ so dữ kiện khóa với file/lệnh/link/web search đã cấu hình, và câu có thể bị "chưa kiểm được" (không bị chặn vì không mâu thuẫn). Cầu nối chạy công cụ thật trên máy bạn khi AI yêu cầu (lệnh kiểm tắt sẵn) — chỉ dùng với nhà cung cấp và ứng dụng bạn tin. Máy chủ chỉ nhận yêu cầu từ máy cục bộ, trừ khi đặt `AICARE_HTTP_TOKEN`.

---

## 9. Giới hạn thật thà

1. **`guard_text` chỉ nhận diện theo mẫu.** Câu viết khéo, dịch máy, hoặc chia nhỏ ý có thể lọt. Ngược lại, văn bản hợp pháp nhắc tới "mật khẩu" có thể bị cảnh báo — cảnh báo không phải kết luận tội.
2. **`verify_claim` không biết mọi thứ.** Nó chỉ mạnh bằng bằng chứng được cung cấp. Quét file có thể tìm thấy số liệu trùng nhưng không hiểu ngữ cảnh câu. Web search chỉ xác nhận mức "có nguồn chứa đủ dữ kiện", không xác nhận nguồn đó đáng tin.
3. **`task_state` / `self_check` dùng từ khóa để đối chiếu** các điều kiện với bằng chứng. Đây là gợi ý để AI nhớ kiểm, không phải giám khảo hoàn hảo. `covers` giúp gắn chính xác hơn.
4. **`vn_context` là kiến thức tham khảo**, không phải sự thật cho mọi người Việt. Mỗi người mỗi khác — hãy hỏi lại người dùng.
5. **`effort_hint` là ước lượng theo từ khóa**, không phải báo giá tiền thật. Không có số đo thời gian thật.
6. **AI vẫn có thể lách.** Hook chỉ chặn được trong ứng dụng có gọi hook (Claude Code, Cursor) và đã cài plugin hoặc `setup`/`hooks install`; Codex/Antigravity không có hook chặn nên chỉ có quy tắc chữ trong `AGENTS.md`/rules. Cầu nối chỉ kiểm câu trả lời đi qua nó. Nếu bạn dùng ứng dụng khác hoặc gọi thẳng API nhà cung cấp thì không có lớp nào chặn. AI cũng có thể viết khéo để lọt mẫu nhận diện, hoặc né bằng cách không dùng từ báo xong.
7. **Máy chủ HTTP và cầu nối** chỉ nhận yêu cầu từ máy cục bộ, từ chối trang web lạ. Muốn gọi từ xa phải đặt `AICARE_HTTP_TOKEN` (từ 16 ký tự, gửi bằng `Authorization: Bearer`). Lệnh shell qua hai cổng này tắt sẵn; chỉ bật bằng `AICARE_HTTP_ALLOW_COMMAND=1` hoặc `AICARE_BRIDGE_ALLOW_COMMAND=1` khi thật cần.
8. **Công cụ `command` của `verify_claim`/`self_check` chạy lệnh thật** trong thư mục dự án. Chỉ dùng với dự án bạn tin cậy và AI bạn kiểm soát. **Trong Claude Code, đừng chọn "luôn cho phép" cho hai công cụ này**: làm vậy là cho phép mọi lệnh shell. Đọc file thì giới hạn trong thư mục dự án; thêm thư mục bằng `AICARE_ALLOWED_DIRS`.
9. **Bỏ dấu tiếng Việt** hoạt động với chữ Quốc ngữ hiện đại; một số chữ cổ hoặc ký tự lạ có thể không khớp mẫu.
10. **Chưa thử với ứng dụng thật nào** (Claude Code, Codex, Cursor, Antigravity, ChatGPT, Open WebUI, Cherry Studio) trong môi trường tạo mã này: plugin, MCP, hook, postinstall và cầu nối chỉ được kiểm bằng test cục bộ, máy chủ MCP thật qua stdio và nhà cung cấp giả lập. Manifest plugin và hook làm theo tài liệu chính thức của Claude Code (plugin manifest reference, hooks reference, marketplace reference). File `cai-dat-aicare.bat` mới được kiểm cú pháp tĩnh và kiểm phần Node chạy với đường dẫn có khoảng trắng/tiếng Việt — **chưa chạy thử trên cmd.exe Windows thật**. Hãy báo lại nếu hãng nào cần điều chỉnh.
11. **Hook và cầu nối không thay thế phán đoán của người.** Chúng là lớp nhắc và chặn theo mẫu; đọc lại câu trả lời quan trọng trước khi dùng.
12. **Tự cài chỉ đụng tới ứng dụng có thư mục cấu hình trên máy.** Ứng dụng chưa thấy thì không tạo thư mục (báo "chưa thấy cài"). Cấu hình hỏng thì giữ nguyên, không ghi đè; chạy `aicare setup` để xem chi tiết. Plugin Claude Code cần Node.js trên PATH của Claude Code.

---

## 10. Đẩy lên GitHub

Repo đã có commit đầu tiên. Khi anh chủ kết nối tài khoản GitHub:

```bash
# Tạo repo rỗng trên GitHub (không thêm README/LICENSE) rồi:
git remote add origin https://github.com/<tai-khoan>/aicare.git
git branch -M main
git push -u origin main
```

## 11. Giấy phép

MIT — xem [LICENSE](LICENSE). Chủ sở hữu: Lê Hồng Sơn (cubisung).
Đóng góp: xem [CONTRIBUTING.md](CONTRIBUTING.md). Phiên bản: xem [CHANGELOG.md](CHANGELOG.md).
English summary: [README.en.md](README.en.md).
