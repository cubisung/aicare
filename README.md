# aicare — bộ công cụ giúp AI tự kiểm

> Tên tạm: **aicare** (đọc là "AI care" — AI biết để ý). Có thể đổi tên sau; mã nguồn ngắn gọn, dễ đổi.
> Giấy phép MIT, chủ sở hữu: **Lê Hồng Sơn (cubisung)**, Việt Nam.

`aicare` là một **máy chủ MCP** (Model Context Protocol) viết bằng Node.js, không cần cài gói ngoài.
Nó cung cấp 6 nhóm công cụ để **bất kỳ AI nào** (Claude Code, Codex, Cursor, Antigravity, ChatGPT desktop...) gọi được như plugin/skill, giúp AI khắc phục các nhược điểm cố hữu:

| Nhược điểm của AI | Công cụ của aicare | Cách khắc phục |
|---|---|---|
| Bịa số liệu, luật, link rồi khẳng định chắc nịch | `verify_claim`, `check_facts` | Kiểm bằng phép tính, file, lệnh kiểm, link, web search (nếu cấu hình). Không có bằng chứng thì trả về **"chưa kiểm được"**, không bịa. |
| Làm việc dài thì trôi, quên yêu cầu gốc, sửa cái này hỏng cái kia | `task_state` | Sổ việc bền trong `.aicare/state.json`: mục tiêu, yêu cầu gốc, bước, bằng chứng, điều kiện hoàn thành. `review` nhắc bước còn thiếu và cảnh báo dấu hiệu trôi. |
| Không tự biết mình sai chỗ nào | `self_check` | Bảng kiểm trước khi báo xong: lệnh kiểm, test, đọc `git diff`, đối chiếu từng điều kiện. Thiếu bằng chứng thì **không cho báo xong**. |
| Dễ bị lừa bởi chữ trong tài liệu, email, trang web | `guard_text` | Đánh dấu văn bản ngoài là **DỮ LIỆU** (không xóa nội dung) và cảnh báo câu có mùi chỉ thị kiểu Việt/Anh. |
| Không hiểu ngữ cảnh ngầm của người Việt | `vn_context` | Kho tri thức Markdown: kế toán làm tay, giấy tờ giấy, Zalo, tiền mặt/ngân hàng, chữ to nút to, hàng xóm... để AI hỏi đúng thứ cần hỏi. |
| Tốn tiền, chậm khi suy nghĩ lâu mà vẫn sai lỗi nhỏ | `effort_hint` | Ước lượng nhẹ/vừa/nặng, gợi ý chỗ nào dùng AI nhanh, chỗ nào cần suy nghĩ kỹ, lệnh kiểm rẻ nhất. |

**Nói thật trước:** `aicare` giúp AI **tự kiểm và cảnh báo**, ép AI nói "chưa kiểm được" khi thiếu bằng chứng, và nhắc nó đọc lại yêu cầu gốc. Nó **không** biến AI thành không bao giờ sai. AI vẫn có thể bỏ qua công cụ, viết câu khéo để lọt mẫu nhận diện, hoặc hiểu sai bằng chứng. Hãy xem đây là dây an toàn, không phải bảo hiểm tuyệt đối.

---

## 1. Cài đặt

Yêu cầu: **Node.js >= 18.17** (đã thử với Node 24). Không cần `npm install` — dự án không có gói ngoài.

```bash
# Tải mã nguồn (hoặc clone từ GitHub sau khi đẩy lên)
git clone <địa-chỉ-repo> aicare
cd aicare

# Thử ngay
node bin/aicare.js doctor
node --test
```

Có thể cài lệnh `aicare` cho tiện (tùy chọn):

```bash
npm link          # sau đó gõ: aicare doctor
# hoặc chỉ cần: node /duong/dan/toi/aicare/bin/aicare.js doctor
```

Kiểm tra nhanh bằng tay:

```bash
node bin/aicare.js tools          # liệt kê 7 công cụ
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

## 2. Bảy công cụ MCP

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

---

## 3. Dùng với từng hãng

Thay `/DUONG/DAN/DEN/aicare` bằng đường dẫn thật tới thư mục này (trên Windows có thể dùng `C:/tools/aicare`).

### Claude Code
Chép `templates/claude-code/.mcp.json` thành `.mcp.json` ở gốc dự án bạn làm việc (hoặc dán vào `~/.claude.json`), rồi thêm quy tắc trong `CLAUDE.md` (mẫu: `templates/CLAUDE.md`):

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
Chép nội dung `templates/antigravity/mcp_config.json` vào `mcp_config.json` của Antigravity (thường ở `~/.gemini/antigravity/mcp_config.json`).

### ChatGPT desktop và ứng dụng chỉ nhận MCP từ xa
ChatGPT desktop không chạy lệnh cục bộ như Claude Code. Hai cách:
1. **Dùng skill chữ** (đơn giản, an toàn): dán nội dung `skills/aicare/SKILL.md` vào hướng dẫn riêng / kiến thức dự án. AI tự làm theo quy trình mà không cần công cụ.
2. **HTTP + đường hầm** (nâng cao): chạy `node bin/aicare.js serve --http --port 3611`, mở đường hầm HTTPS tới cổng đó, khai báo `https://<đường-hầm>/mcp`. Xem `templates/chatgpt-desktop.md`. **Máy chủ HTTP chưa có xác thực** — ai có link đều gọi được công cụ, kể cả lệnh kiểm tra. Chỉ làm khi hiểu rủi ro.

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
├── src/
│   ├── cli.js                    serve, doctor, tools, state, page
│   ├── mcp/server.js             JSON-RPC 2.0 / MCP (stdio)
│   ├── mcp/http.js               HTTP cục bộ
│   ├── tools/                    7 công cụ + index (schema MCP)
│   └── lib/                      text, patterns, run, state, search, page
├── knowledge/vn-context/*.md     kho tri thức người Việt (mở rộng bằng file .md)
├── skills/aicare/SKILL.md        skill chữ (frontmatter name/description)
├── templates/                    mẫu cấu hình Claude Code, Codex, Cursor, Antigravity, AGENTS.md, CLAUDE.md
├── examples/
│   ├── prompt-injection/         email có chỉ thị độc + demo
│   └── long-task/                lượt làm dài có sổ việc + demo
├── test/*.test.js                72 test (node:test)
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

Không cấu hình web search thì `verify_claim` vẫn kiểm được phép tính, file, lệnh và link; phần cần web sẽ trả về **"chưa kiểm được"**.

---

## 7. Giới hạn thật thà

1. **`guard_text` chỉ nhận diện theo mẫu.** Câu viết khéo, dịch máy, hoặc chia nhỏ ý có thể lọt. Ngược lại, văn bản hợp pháp nhắc tới "mật khẩu" có thể bị cảnh báo — cảnh báo không phải kết luận tội.
2. **`verify_claim` không biết mọi thứ.** Nó chỉ mạnh bằng bằng chứng được cung cấp. Quét file có thể tìm thấy số liệu trùng nhưng không hiểu ngữ cảnh câu. Web search chỉ xác nhận mức "có nguồn chứa đủ dữ kiện", không xác nhận nguồn đó đáng tin.
3. **`task_state` / `self_check` dùng từ khóa để đối chiếu** các điều kiện với bằng chứng. Đây là gợi ý để AI nhớ kiểm, không phải giám khảo hoàn hảo. `covers` giúp gắn chính xác hơn.
4. **`vn_context` là kiến thức tham khảo**, không phải sự thật cho mọi người Việt. Mỗi người mỗi khác — hãy hỏi lại người dùng.
5. **`effort_hint` là ước lượng theo từ khóa**, không phải báo giá tiền thật. Không có số đo thời gian thật.
6. **AI có thể bỏ qua công cụ.** Muốn hiệu quả, phải thêm `AGENTS.md`/`CLAUDE.md` nhắc AI gọi công cụ (mẫu có sẵn).
7. **Máy chủ HTTP không có xác thực.** Chỉ nghe `127.0.0.1`. Đừng mở ra mạng công khai nếu chưa tự thêm lớp bảo vệ.
8. **Công cụ `command` của `verify_claim`/`self_check` chạy lệnh thật** trong thư mục dự án. Chỉ dùng với dự án bạn tin cậy và AI bạn kiểm soát.
9. **Bỏ dấu tiếng Việt** hoạt động với chữ Quốc ngữ hiện đại; một số chữ cổ hoặc ký tự lạ có thể không khớp mẫu.
10. **Chưa thử với ứng dụng thật nào** (Claude Code, Codex, Cursor, Antigravity, ChatGPT) trong môi trường tạo mã này: giao thức MCP chỉ được kiểm bằng test cục bộ (stdio + HTTP). Hãy báo lại nếu hãng nào cần điều chỉnh.

---

## 8. Đẩy lên GitHub

Repo đã có commit đầu tiên. Khi anh chủ kết nối tài khoản GitHub:

```bash
# Tạo repo rỗng trên GitHub (không thêm README/LICENSE) rồi:
git remote add origin https://github.com/<tai-khoan>/aicare.git
git branch -M main
git push -u origin main
```

## 9. Giấy phép

MIT — xem [LICENSE](LICENSE). Chủ sở hữu: Lê Hồng Sơn (cubisung).
Đóng góp: xem [CONTRIBUTING.md](CONTRIBUTING.md). Phiên bản: xem [CHANGELOG.md](CHANGELOG.md).
English summary: [README.en.md](README.en.md).
