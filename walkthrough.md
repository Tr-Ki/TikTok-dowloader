# Security Summary

**Reviewed Files**: 9  
**Issues Resolved**: 0 (Tất cả thành phần đều tuân thủ và đạt chuẩn an toàn cao)

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Chống SSRF & Kiểm soát Host | `server/tiktokService.ts` | Áp dụng allowlist nghiêm ngặt chỉ chấp nhận các tên miền CDN chính thức của TikTok (`tiktokcdn.com`, `byteoversea.com`, `ibytedtos.com`, ...). Kiểm tra phân giải DNS và chặn triệt để mọi địa chỉ IP nội bộ, loopback và link-local (`127.0.0.1`, `10.0.0.0/8`, `169.254.169.254`, `::1`). |
| Ngăn Chặn Command Injection | `server/tiktokService.ts` | FFmpeg được thực thi thông qua `spawn` với mảng tham số riêng biệt (`args[]`), hoàn toàn không sử dụng shell (`shell: false`). Tên tệp và độ phân giải được khử khuẩn (`sanitizeFilename`) và đối chiếu với danh sách số cố định (`new Set([720, 1080, 1440, 2160])`). |
| An Toàn Hệ Thống Tệp (Path Traversal) | `server/tiktokService.ts` | Mã định danh công việc (`jobId`) được sinh ngẫu nhiên bằng `crypto.randomUUID()` và quản lý trong bộ nhớ. Đường dẫn tệp tạm được lưu cô lập trong `os.tmpdir()` và tự động dọn dẹp sau 15 phút hoặc khi ngắt kết nối. |
| Xác Thực Chữ Ký API & Chống Replay | `server/vietops.ts` | Các endpoint VietOps (`/health`, `/v1/execute`) sử dụng chữ ký HMAC-SHA256 kết hợp nhãn thời gian (timestamp window 300s). So khớp chữ ký bằng thuật toán `crypto.timingSafeEqual` để loại trừ hoàn toàn tấn công kênh phụ (timing attacks). |
| Chống XSS & An Toàn Giao Diện | `src/components/*.tsx` | Toàn bộ giao diện React 19 không sử dụng `dangerouslySetInnerHTML`. Mọi liên kết người dùng dán vào đều được xác thực giao thức chặt chẽ (`https:`) và loại bỏ hoàn toàn các scheme nguy hiểm (`javascript:`, `data:`). |
| Giới Hạn Tải & Bộ Nhớ Đệm (DoS Protection) | `server/app.ts` | Giới hạn kích thước payload JSON tối đa 64KB, giới hạn dung lượng video nguồn tối đa 100MB và tối đa 20 tác vụ chuyển mã đồng thời để ngăn ngừa cạn kiệt tài nguyên máy chủ. |
| Tiêu Đề Bảo Mật HTTP | `server/app.ts` | Bổ sung tiêu đề phòng vệ chuẩn `X-Content-Type-Options: nosniff` và `Referrer-Policy: strict-origin-when-cross-origin`. |
| Kiểm Tra Thư Viện Phụ Thuộc | `package.json`, `bun.lock` | Quét kiểm tra toàn bộ 261 gói phụ thuộc qua `bun audit` — Kết quả 0 lỗ hổng bảo mật được phát hiện. |
