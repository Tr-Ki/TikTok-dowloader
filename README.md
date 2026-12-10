# TikClean — TikTok Downloader & Watermark Remover Microservice

<p align="center">
  <strong>Công cụ trích xuất video & slideshow TikTok không logo chất lượng cao — Tương thích chuẩn hệ sinh thái VietOps SuperTools.</strong>
</p>

<p align="center">
  <a href="https://tik-tok-dowloader.vercel.app/" target="_blank">
    <img src="https://img.shields.io/badge/🚀_Trải_nghiệm_ngay-Live_App-rose?style=for-the-badge" alt="Trải nghiệm ứng dụng">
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

## 🔗 Trải Nghiệm Trực Tuyến

- 🌐 **[Truy cập ứng dụng TikClean (Live Demo)](https://tik-tok-dowloader.vercel.app/)**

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

### 5. Khởi chạy production server (kèm FFmpeg cho 2K / 4K)
```bash
npm run start
```

### Chạy ứng dụng công khai với xử lý 2K/4K

Vercel không cung cấp FFmpeg trong Node.js serverless function. Để bật chuyển mã 2K/4K:

1. Deploy [Dockerfile](./Dockerfile) lên một dịch vụ Docker/Node luôn hoạt động có cài FFmpeg.
2. Cấu hình `CORS_ORIGINS` ở backend thành `https://tik-tok-dowloader.vercel.app`.
3. Trong **Vercel → Settings → Environment Variables**, đặt `VITE_API_BASE_URL` thành URL backend (không có dấu `/` cuối), rồi redeploy frontend.
4. Chạy backend trên một instance duy nhất, không scale về 0. Hàng đợi chuyển mã và tệp tạm hiện được lưu trong bộ nhớ/đĩa của instance đó.

Sau khi cấu hình, giao diện Vercel sẽ gọi API backend riêng; các tùy chọn 2K/4K chỉ hiện khi backend xác nhận FFmpeg sẵn sàng.

### Bộ đếm phiên đang online

Bộ đếm công khai dùng Supabase Realtime Presence và đếm các phiên trình duyệt đang kết nối, không xác định người duy nhất; số liệu có thể dao động hoặc bị giả mạo. TikClean chỉ gửi một mã phiên ngẫu nhiên tạm thời, không lưu IP hoặc danh tính. Supabase vẫn có thể nhận metadata kết nối cần thiết để cung cấp dịch vụ theo chính sách riêng tư của họ.

1. Tạo project Supabase và lấy **Project URL** cùng **anon/publishable key** trong phần API keys.
2. Trong **Vercel → Settings → Environment Variables**, thêm `VITE_SUPABASE_URL` và `VITE_SUPABASE_ANON_KEY`.
3. Đảm bảo Realtime được bật trong project Supabase, rồi redeploy ứng dụng. Không dùng `service_role` key ở frontend.

---

## 🌐 Lưu Ý Triển Khai (Deployment) & Tính Năng 2K / 4K

TikTok chỉ lưu trữ video gốc tối đa **Full HD 1080p** hoặc **SD 576p**. Các tùy chọn **4K (2160p)** và **2K (1440p)** là tính năng **nâng nét (Lanczos upscale)** do hệ thống thực hiện trực tiếp trên máy chủ bằng thư viện **FFmpeg**.

- **Khi triển khai lên VPS, Render, Railway, Fly.io hoặc Docker**:
  - Máy chủ có sẵn công cụ `ffmpeg` (ví dụ trên Ubuntu: `sudo apt install ffmpeg`).
  - Hệ thống sẽ **tự động kích hoạt toàn bộ tùy chọn 4K và 2K**.
  - Có thể cấu hình đường dẫn binary tùy chỉnh qua biến môi trường: `FFMPEG_PATH=/path/to/ffmpeg`.
- **Khi triển khai lên Vercel Serverless**:
  - Môi trường Serverless Lambda của Vercel mặc định không cài đặt sẵn `ffmpeg` CLI và giới hạn thời gian chạy function (10–15s).
  - Hệ thống sẽ tự động phát hiện và chuyển sang chế độ tải video nguyên bản (Full HD 1080p Gốc, SD Nhanh, Slideshow ảnh, Nhạc MP3, Ảnh bìa) để đảm bảo không bị gián đoạn hay lỗi timeout.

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
├── Dockerfile                 # Backend container with system FFmpeg
├── vercel.json                # Cấu hình deploy Vercel & rewrites
└── server.ts                  # Điểm khởi chạy Express + Vite middleware dev server
```

---

## 👤 Tác Giả & Bản Quyền

- **Tác giả & Nhà phát triển**: **Phan Trung Kiên**
- **Email liên hệ**: [phantrungkien216@gmail.com](mailto:phantrungkien216@gmail.com)
- **Bản quyền**: © 2026 **TikClean** & **Phan Trung Kiên**. Toàn bộ mã nguồn phát hành dưới giấy phép MIT. Chỉ sử dụng cho mục đích lưu trữ cá nhân và tôn trọng bản quyền của nhà sáng tạo nội dung trên TikTok.
