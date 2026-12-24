/**
 * Bước 3 — Script khảo sát định dạng file nhạc thật từ các link TikTok.
 * Chỉ đọc Content-Type và 12 byte đầu (header) để xác định định dạng thực tế (MP3 vs M4A/MP4...),
 * KHÔNG lưu link hoặc dữ liệu người dùng lên server.
 *
 * Cách chạy:
 *   npx tsx scripts/inspect-audio-format.ts <url1> <url2> ...
 * Tùy chọn đổi API resolve:
 *   API_BASE=https://tik-tok-dowloader.vercel.app npx tsx scripts/inspect-audio-format.ts <url1> ...
 */

const API_BASE = (process.env.API_BASE || 'https://tik-tok-dowloader.vercel.app').replace(/\/+$/, '');

function detectFormatFromHeader(bytes: Uint8Array): { format: string; isMp3Header: boolean } {
  if (bytes.length >= 3 && bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) {
    return { format: 'MP3 (ID3)', isMp3Header: true };
  }
  if (bytes.length >= 2 && bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0) {
    return { format: 'MP3 (MPEG frame sync)', isMp3Header: true };
  }
  if (
    bytes.length >= 8 &&
    bytes[4] === 0x66 &&
    bytes[5] === 0x74 &&
    bytes[6] === 0x79 &&
    bytes[7] === 0x70
  ) {
    const brand = String.fromCharCode(...bytes.slice(8, 12)).replace(/[^\x20-\x7e]/g, '.');
    return { format: `M4A/MP4 (ftyp:${brand})`, isMp3Header: false };
  }
  if (
    bytes.length >= 4 &&
    bytes[0] === 0x4f &&
    bytes[1] === 0x67 &&
    bytes[2] === 0x67 &&
    bytes[3] === 0x53
  ) {
    return { format: 'OGG', isMp3Header: false };
  }
  return { format: 'Unknown', isMp3Header: false };
}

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
      isMp3Header: false,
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
  const { format, isMp3Header } = detectFormatFromHeader(buf);

  return {
    url: tiktokUrl,
    format,
    contentType,
    first12Hex,
    isMp3Header,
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
