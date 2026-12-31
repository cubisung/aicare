# Dùng aicare với ChatGPT desktop / ứng dụng chỉ nhận MCP từ xa

ChatGPT desktop (và một số ứng dụng khác) thường nhận MCP qua **HTTP/HTTPS công khai**, không chạy lệnh cục bộ như Claude Code hay Codex. Có hai cách:

## Cách 1: Dùng skill chữ (đơn giản nhất)

Dán nội dung `skills/aicare/SKILL.md` vào phần hướng dẫn riêng (custom instructions) hoặc phần kiến thức của dự án. AI sẽ tự làm theo quy trình mà không cần công cụ.

## Cách 2: Chạy HTTP cục bộ + đường hầm (nâng cao)

1. Đặt biến `AICARE_HTTP_TOKEN` (chuỗi ngẫu nhiên từ 16 ký tự), rồi chạy `aicare serve --http --port 3611` trên máy bạn.
2. Mở một đường hầm HTTPS tới cổng đó (ví dụ cloudflared, ngrok — tự cài và tự chịu trách nhiệm bảo mật).
3. Khai báo địa chỉ `https://<địa-chỉ-đường-hầm>/mcp` trong phần MCP/Connector của ứng dụng.

**Cảnh báo thật thà:** yêu cầu qua đường hầm phải gửi `Authorization: Bearer <token>`; không có token thì bị từ chối. Ứng dụng không cho đặt header này thì không dùng được cách 2. Ai có cả link lẫn token đều gọi được công cụ; lệnh shell tắt sẵn, đừng bật khi dùng đường hầm. Với ChatGPT desktop, cách 1 an toàn và đơn giản hơn.
