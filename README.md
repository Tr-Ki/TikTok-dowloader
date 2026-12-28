# TikClean — TikTok Downloader & Watermark Remover Microservice

<p align="center">
  <strong>High-quality watermark-free TikTok video & slideshow extractor — compatible with the VietOps SuperTools ecosystem.</strong>
</p>

<p align="center">
  <a href="https://tik-tok-dowloader.vercel.app/" target="_blank">
    <img src="https://img.shields.io/badge/🚀_Try_It_Now-Live_App-rose?style=for-the-badge" alt="Try Live App">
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

## 🔗 Live Demo

- 🌐 **[Open TikClean (Live Demo)](https://tik-tok-dowloader.vercel.app/)**

---

## 🌟 Feature Overview

**TikClean** is a tool microservice built for the **VietOps SuperTools** ecosystem that also works standalone as a clean web app for extracting TikTok media.

1. **Instant Watermark Removal**: Extract no-watermark videos in original MP4 or optionally transcode to **H.264** for smooth playback on Windows devices (avoiding missing HEVC codec error `0xc00d5212`).
2. **Up to Full HD 1080p**:
   - Download TikTok videos at their original resolution up to **1080p**, with optional H.264 conversion for broader device compatibility.
   - Also supports lower-resolution streams, photo slideshows, and MP3 audio extraction.
3. **Slideshow & Original Image Extraction**: Download TikTok photo slideshows with previews and per-image selection.
4. **Audio & Cover Art**: Extract background MP3 audio and high-quality cover images (`.jpg`/`.webp`).
5. **Batch Queue**: Paste up to 5 TikTok links at once to resolve them in parallel.
6. **Local History**: Automatically saves recent extractions to `localStorage` for quick review and re-download.

---

## 🔌 VietOps SuperTools Integration

TikClean implements the **VietOps SuperTools** integration standards:

- **Custom Headers**:
  - `Server: VIETOPS Server`
  - `X-Powered-By: ASP.NET`
  - `Content-Language: vi` (or `en`)
- **Health Check (`GET /health`)**: Liveness/health status with HMAC-SHA256 verification from the VietOps API gateway.
- **FORM_API Execution (`POST /v1/execute`)**: Signed action execution (`resolve`, `batch_resolve`, `validate`) using `VIETOPS_SHARED_SECRET` (`vhmac_...`).
- **Embed Proxy & SSO (`/api/vietops/session`)**: Session verification via `HttpOnly` cookie and anti-tamper signature (`X-VietOps-Proxy-Signature`).

---

## 🛠️ Tech Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, Lucide React icons.
- **Backend**: Node.js, Express, FFmpeg (system media processor), Web Streams API.
- **Security**: Strict TikTok CDN hostname validation, SSRF protection by blocking private/loopback IP resolution, and safe base64url parameter encoding.
- **Testing**: Built-in Node.js test runner (`node:test`, `node:assert`) with 20+ unit and integration tests.

---

## 🚀 Installation & Development

### 1. Install dependencies
```bash
npm install
```

### 2. Run the development server (port 3000)
```bash
npm run dev
```
Open `http://localhost:3000/ui` (or `http://localhost:3000/`).

### 3. Run unit & integration tests
```bash
npm run test
```

### 4. Build for production
```bash
npm run build
```

### 5. Start the production server
```bash
npm run start
```

### Public Deployment

TikClean downloads videos up to **Full HD 1080p** (there is no 2K/4K upscaling). If you need optional HEVC → H.264 transcoding, deploy a backend with FFmpeg:

1. Deploy [Dockerfile](./Dockerfile) to a Docker/Node host with system FFmpeg installed.
2. Set `CORS_ORIGINS` on the backend to `https://tik-tok-dowloader.vercel.app`.
3. In **Vercel → Settings → Environment Variables**, set `VITE_API_BASE_URL` to the backend URL (no trailing `/`), then redeploy the frontend.
4. Run the backend on a single instance without scale-to-zero, as the transcode queue and temp files are stored in that instance's memory/disk.

### Online Session Counter

The public online counter uses Supabase Realtime Presence to count connected browser sessions (not unique individuals; counts may fluctuate or be spoofed). TikClean sends only a random temporary session ID and does not store IPs or identities. Supabase may still receive standard connection metadata per its privacy policy.

1. Create a Supabase project and copy the **Project URL** and **anon/publishable key**.
2. In **Vercel → Settings → Environment Variables**, add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
3. Enable Realtime in the Supabase project and redeploy. Never expose a `service_role` key in the frontend.

---

## 🌐 Resolution Limit

TikClean fetches the original resolution provided by TikTok, capped at **Full HD 1080p**. It does not upscale or output 2K/4K video. FFmpeg is used only for optional H.264 transcoding while keeping the 1080p cap.

---

## 📦 Project Structure

```text
├── api/
│   └── index.ts               # Vercel serverless entry point
├── server/
│   ├── app.ts                 # Express app configuration & API routes
│   ├── tiktokService.ts       # Upstream TikTok resolver, FFmpeg & transcode jobs
│   ├── vietops.ts             # VietOps HMAC auth, health & proxy helpers
│   └── vietops.test.ts        # Unit & integration tests
├── src/
│   ├── components/            # UI components (VideoResultCard, BatchQueuePanel, ...)
│   ├── types/                 # TypeScript definitions (tiktok.ts)
│   ├── utils/                 # URL validation, file naming & API client resolver
│   ├── App.tsx                # Root app state orchestration
│   ├── main.tsx               # React DOM entry point
│   └── index.css              # Tailwind CSS v4 (@import "tailwindcss";)
├── package.json
├── Dockerfile                 # Backend container with system FFmpeg
├── vercel.json                # Vercel deploy config & rewrites
└── server.ts                  # Express + Vite middleware dev server
```

---

## 👤 Author & License

- **Author & Developer**: **Phan Trung Kiên**
- **Email**: [phantrungkien216@gmail.com](mailto:phantrungkien216@gmail.com)
- **License**: © 2026 **TikClean** & **Phan Trung Kiên**. Released under the MIT License. Intended for personal archiving only — please respect TikTok content creators' copyrights.
