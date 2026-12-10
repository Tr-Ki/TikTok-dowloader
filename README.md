# TikClean — TikTok Downloader & Watermark Remover Microservice

<p align="center">
  <strong>Công cụ trích xuất video & slideshow TikTok không logo chất lượng cao — Tương thích chuẩn hệ sinh thái VietOps SuperTools.</strong>
</p>

<p align="center">
  <a href="https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FTr-Ki%2FTikTok-dowloader" target="_blank">
    <img src="https://img.shields.io/badge/🚀_Triển_khai_ứng_dụng-Deploy_to_Vercel-rose?style=for-the-badge" alt="Triển khai ứng dụng trên Vercel">
  </a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/React-19-blue" alt="React 19">
  <img src="https://img.shields.io/badge/TypeScript-Strict-blue" alt="TypeScript">
  <img src="https://img.shields.io/badge/Tailwind_CSS-v4-cyan" alt="Tailwind CSS v4">
  <img src="https://img.shields.io/badge/Node.js_%26_Express-FullStack-green" alt="Node.js & Express">
  <img src="https://img.shields.io/badge/VietOps-SuperTools_Compliant-purple" alt="VietOps SuperTools">
  <img src="https://img.shields.io/badge/License-MIT-orange" alt="License">
</p>

---

## 🔗 Triển Khai Ứng Dụng Công Khai

- 🚀 **[Triển khai TikClean trên Vercel](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FTr-Ki%2FTikTok-dowloader)** — sau khi triển khai, dùng URL `.vercel.app` được cấp để truy cập và chia sẻ ứng dụng.
- **Lưu ý:** Bản Live Demo cũ đã ngừng hoạt động. Kho mã hiện chưa có deployment công khai đang chạy; nút trên tạo deployment riêng trong tài khoản Vercel của bạn.

---

## 🌟 Tổng Quan Tính Năng

**TikClean** là microservice công cụ tích hợp trong hệ sinh thái **VietOps SuperTools**, đồng thời hoạt động độc lập như một ứng dụng web trích xuất video TikTok chuyên nghiệp.

1. **Xóa Watermark Tức Thì**: Trích xuất video không dính logo (no-watermark) ở định dạng MP4 gốc hoặc chuyển đổi sang chuẩn **H.264** giúp mở mượt mà trên mọi thiết bị Windows (khắc phục hoàn toàn lỗi thiếu codec HEVC `0xc00d5212`).
2. **Nâng Nét Độ Phân Giải Cao (4K, 2K, 1080p, 720p)**:
   - Tích hợp công cụ **FFmpeg** trên máy chủ xử lý bộ lọc **Lanczos** tăng cường độ nét lên đến **4K Ultra HD (3840 × 2160)** hoặc **2K Quad HD (1440p)**.
   - Cơ chế xử lý bất đồng bộ (`/api/transcode/start`, `/status`, `/file`) với thanh tiến trình trực tiếp và tải tệp theo từng phần HTTP Range chunks (8MB), giúp tránh nghẽn timeout hoặc quá tải bộ nhớ.
3. **Trích Xuất Slideshow & Ảnh Gốc**: Hỗ trợ tải bài đăng dạng trượt ảnh (TikTok Slideshow) với bộ chọn từng ảnh hoặc xem trước trực quan.
4. **Tải Nhạc Nền & Ảnh Bìa**: Tách file âm thanh nền MP3 và tải ảnh bìa chất lượng cao (`.jpg`/`.webp`).
5. **Xử Lý Hàng Loạt (Batch Queue)**: Dán danh sách tối đa 5 liên kết TikTok cùng lúc để trích xuất song song.
6. **Lịch Sử Lưu Cục Bộ**: Tự động lưu lịch sử trích xuất gần đây vào `localStorage` để xem lại hoặc tải nhanh bất cứ lúc nào.

---

## 🔌 Chuẩn Tích Hợp VietOps SuperTools

TikClean tuân thủ tuyệt đối các tiêu chuẩn kỹ thuật của **VietOps SuperTools**:

- **Custom Headers**:
  - `Server: VIETOPS Server`
  - `X-Powered-By: ASP.NET`
  - `Content-Language: vi` (hoặc `en`)
- **Health Check (`GET /health`)**: Kiểm tra trạng thái alive/healthy kèm chữ ký HMAC-SHA256 bảo mật từ cổng API VietOps.
- **FORM_API Execution (`POST /v1/execute`)**: Thực thi các hành động (`resolve`, `batch_resolve`, `validate`) được ký số bảo mật bằng `VIETOPS_SHARED_SECRET` (`vhmac_...`).
- **Embed Proxy & SSO (`/api/vietops/session`)**: Hỗ trợ xác thực phiên qua Cookie HttpOnly và chữ ký chống giả mạo (`X-VietOps-Proxy-Signature`).

---

## 🛠️ Công Nghệ Sử Dụng

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, Lucide React icons.
- **Backend**: Node.js, Express, FFmpeg (thư viện xử lý đa phương tiện hệ thống), Web Streams API.
- **Bảo mật**: Kiểm tra tên miền TikTok CDN nghiêm ngặt, chặn SSRF qua kiểm tra phân giải IP riêng tư/loopback, truyền tham số an toàn qua base64url.
- **Kiểm thử**: Node.js test runner tích hợp (`node:test`, `node:assert`) với hơn 20 bộ unit test và integration test.

---

## 🚀 Hướng Dẫn Cài Đặt & Chạy Phát Triển

### 1. Cài đặt thư viện
```bash
npm install
```

### 2. Chạy môi trường phát triển (Dev Server trên cổng 3000)
```bash
npm run dev
```
Truy cập ứng dụng tại: `http://localhost:3000/ui` (hoặc `http://localhost:3000/`).

### 3. Chạy bộ kiểm thử (Unit & Integration Tests)
```bash
npm run test
```

### 4. Xây dựng bản production
```bash
npm run build
```

### 5. Khởi chạy production server
```bash
npm run start
```

---

## 📦 Cấu Trúc Thư Mục

```text
├── api/
│   └── index.ts               # Điểm vào serverless cho Vercel
├── server/
│   ├── app.ts                 # Cấu hình Express app & các API routes
│   ├── tiktokService.ts       # Logic gọi Upstream TikTok, FFmpeg & Transcode jobs
│   ├── vietops.ts             # Các hàm xác thực HMAC, Health & Proxy chuẩn VietOps
│   └── vietops.test.ts        # Bộ unit & integration tests
├── src/
│   ├── components/            # Các thành phần giao diện (VideoResultCard, BatchQueuePanel, ...)
│   ├── types/                 # Định nghĩa kiểu TypeScript (tiktok.ts)
│   ├── utils/                 # Tiện ích URL, validation, file naming & client API resolver
│   ├── App.tsx                # Thành phần gốc điều phối trạng thái ứng dụng
│   ├── main.tsx               # Điểm neo React DOM
│   └── index.css              # Cấu hình Tailwind CSS v4 (@import "tailwindcss";)
├── package.json
├── vercel.json                # Cấu hình deploy Vercel & rewrites
└── server.ts                  # Điểm khởi chạy Express + Vite middleware dev server
```

---

## 📄 Giấy Phép & Bản Quyền

Phát hành dưới giấy phép MIT. Chỉ sử dụng cho mục đích lưu trữ cá nhân và tôn trọng bản quyền của nhà sáng tạo nội dung trên TikTok.
