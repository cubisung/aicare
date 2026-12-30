# Đóng góp cho aicare

Cảm ơn anh/chị quan tâm. Dự án nhỏ, giữ đơn giản.

## Quy ước chung

- Node.js >= 18.17, ESM (`import`), **không thêm gói ngoài** nếu chưa thật sự cần. Ưu tiên thư viện chuẩn của Node.
- Giao diện, thông báo lỗi và tài liệu chính viết bằng tiếng Việt, câu ngắn, rõ. Thuật ngữ tiếng Anh phải giải thích.
- Không hứa quá khả năng: công cụ giúp AI tự kiểm và cảnh báo, không làm AI không bao giờ sai.

## Chạy và kiểm

```bash
node bin/aicare.js doctor
node --test
```

Mọi thay đổi hành vi phải có test trong `test/`. Chạy `node --test` trước khi gửi.

## Thêm chủ đề ngữ cảnh Việt Nam

Thêm file `.md` mới vào `knowledge/vn-context/`, theo mẫu các file có sẵn:

```
# Tên chủ đề
Một đoạn tóm tắt ngắn.
## Thói quen thường gặp
## Câu hỏi nên hỏi trước khi làm
## Thiết kế nên tránh
## Gợi ý thiết kế
```

Không cần sửa mã. `vn_context` tự đọc file mới.

## Thêm mẫu nhận diện chỉ thị ẩn

Sửa `src/lib/patterns.js`. Mẫu viết trên văn bản **đã bỏ dấu, chữ thường** (hàm `norm`). Thêm test cả câu bình thường để tránh báo nhầm.

## Gửi thay đổi

1. Tạo nhánh mới: `git checkout -b ten-thay-doi`.
2. Commit ngắn gọn, nói rõ vì sao.
3. Ghi mục vào `CHANGELOG.md` nếu thay đổi hành vi.
4. Mở pull request, nêu rõ phần nào chưa kiểm được.
