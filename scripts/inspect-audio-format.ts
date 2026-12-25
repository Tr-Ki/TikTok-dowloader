/**
 * CÔNG CỤ DEV — KHÔNG NẰM TRONG BUNDLE PRODUCTION.
 * Khảo sát định dạng file nhạc thật từ các link TikTok (chỉ đọc Content-Type và 12 byte đầu).
 * Dùng chung detectAudioFormat với ứng dụng để không lặp logic.
 * KHÔNG lưu link hoặc dữ liệu người dùng lên server.
 *
 * Cách chạy:
 *   npx tsx scripts/inspect-audio-format.ts <url1> <url2> ...
 * Tùy chọn đổi API resolve:
 *   API_BASE=https://tik-tok-dowloader.vercel.app npx tsx scripts/inspect-audio-format.ts <url1> ...
 */

import { detectAudioFormat } from '../src/utils/audioMetadata';

const API_BASE = (process.env.API_BASE || 'https://tik-tok-dowloader.vercel.app').replace(/\/+$/, '');

async function inspectUrl(tiktokUrl: string) {
  const resolveRes = await fetch(`${API_BASE}/api/resolve`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: tiktokUrl, preferHd: true }),
  });
  const payload = (await resolveRes.json()) as {
    video?: { downloadUrls?: { music?: string | null } };
    data?: { video?: { downloadUrls?: { music?: string | null } } };
    error?: string;
  };
  const musicPath = payload.video?.downloadUrls?.music || payload.data?.video?.downloadUrls?.music;
  if (!resolveRes.ok || !musicPath) {
    return {
      url: tiktokUrl,
      format: `Resolve failed (${resolveRes.status}: ${payload.error || 'no music URL'})`,
      contentType: '-',
      first12Hex: '-',
      isMp3: false,
    };
  }

  const musicUrl = /^https?:\/\//i.test(musicPath)
    ? musicPath
    : `${API_BASE}/${musicPath.replace(/^\.?\//, '')}`;

  const audioRes = await fetch(musicUrl, { headers: { Range: 'bytes=0-11' } });
  const contentType = audioRes.headers.get('content-type') || '(empty)';
  const buf = new Uint8Array(await audioRes.arrayBuffer()).slice(0, 12);
  const first12Hex = Array.from(buf)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join(' ');
  const format = detectAudioFormat(buf);

  return {
    url: tiktokUrl,
    format,
    contentType,
    first12Hex,
    isMp3: format === 'mp3',
  };
}

async function main() {
  const urls = process.argv.slice(2).filter(Boolean);
  if (urls.length === 0) {
    console.log('Usage: npx tsx scripts/inspect-audio-format.ts <tiktok-url-1> [tiktok-url-2 ...]');
    process.exit(0);
  }
  const results = [];
  for (const url of urls) {
    results.push(await inspectUrl(url));
  }
  console.table(results);
}

void main();
