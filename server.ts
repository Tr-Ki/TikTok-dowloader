import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import net from 'node:net';
import path from 'node:path';
import { Readable } from 'node:stream';
import type { ReadableStream as WebReadableStream } from 'node:stream/web';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import type { Request, Response } from 'express';
import { buildDownloadFilename, validateTikTokUrl } from './src/utils/tiktokUrl.ts';
import type { ResolvedVideo } from './src/types/tiktok.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

const CACHE_TTL_MS = 30 * 60 * 1000;
const MAX_CACHE_ENTRIES = 300;
const UPSTREAM_TIMEOUT_MS = 18_000;

interface CachedMediaEntry {
  createdAt: number;
  videoId: string;
  authorHandle: string;
  hdUrl: string | null;
  sdUrl: string | null;
  wmUrl: string | null;
  musicUrl: string | null;
  coverUrl: string | null;
  avatarUrl: string | null;
  imageUrls: string[];
}

const mediaCache = new Map<string, CachedMediaEntry>();

const ALLOWED_CDN_SUFFIXES = [
  'tikwm.com',
  'tiktokcdn.com',
  'tiktokcdn-us.com',
  'tiktokcdn-eu.com',
  'tiktokcdn-in.com',
  'tiktokv.com',
  'tiktok.com',
  'byteoversea.com',
  'ibytedtos.com',
  'ibyteimg.com',
  'byteimg.com',
  'muscdn.com',
  'musical.ly',
  'ttwstatic.com',
  'akamaized.net',
];

function isPrivateOrLoopbackIp(ip: string): boolean {
  if (!net.isIP(ip)) {
    return true;
  }
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }

  const lower = ip.toLowerCase();
  if (lower === '::1' || lower === '::') return true;
  if (lower.startsWith('fe80:') || lower.startsWith('fc') || lower.startsWith('fd')) {
    return true;
  }
  if (lower.startsWith('::ffff:')) {
    return isPrivateOrLoopbackIp(lower.slice(7));
  }
  return false;
}

function isAllowedCdnHost(hostname: string): boolean {
  const lower = hostname.toLowerCase().replace(/\.$/, '');
  if (net.isIP(lower)) {
    return false;
  }
  return ALLOWED_CDN_SUFFIXES.some(
    (suffix) => lower === suffix || lower.endsWith(`.${suffix}`)
  );
}

function normalizeUpstreamMediaUrl(rawUrl: unknown): string | null {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    return null;
  }
  const trimmed = rawUrl.trim();
  let candidate: string;
  if (trimmed.startsWith('/')) {
    candidate = `https://www.tikwm.com${trimmed}`;
  } else {
    candidate = trimmed;
  }

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return null;
  }
  if (!isAllowedCdnHost(parsed.hostname)) {
    return null;
  }
  return parsed.toString();
}

async function assertSafeUpstreamUrl(urlString: string): Promise<URL> {
  const parsed = new URL(urlString);
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Giao thức URL không hợp lệ.');
  }
  if (!isAllowedCdnHost(parsed.hostname)) {
    throw new Error('Máy chủ nguồn tải không nằm trong danh sách cho phép.');
  }

  const records = await dns.lookup(parsed.hostname, { all: true });
  if (!records.length) {
    throw new Error('Không phân giải được địa chỉ máy chủ.');
  }
  for (const record of records) {
    if (isPrivateOrLoopbackIp(record.address)) {
      throw new Error('Địa chỉ đích bị từ chối vì lý do bảo mật.');
    }
  }
  return parsed;
}

function pruneCache(): void {
  const now = Date.now();
  for (const [key, entry] of mediaCache.entries()) {
    if (now - entry.createdAt > CACHE_TTL_MS) {
      mediaCache.delete(key);
    }
  }
  while (mediaCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = mediaCache.keys().next().value;
    if (!oldestKey) break;
    mediaCache.delete(oldestKey);
  }
}

interface TikwmAuthor {
  id?: string;
  unique_id?: string;
  nickname?: string;
  avatar?: string;
}

interface TikwmMusicInfo {
  title?: string;
  author?: string;
}

interface TikwmData {
  id?: string;
  region?: string;
  title?: string;
  cover?: string;
  origin_cover?: string;
  duration?: number;
  play?: string;
  wmplay?: string;
  hdplay?: string;
  size?: number;
  wm_size?: number;
  hd_size?: number;
  music?: string;
  music_info?: TikwmMusicInfo;
  play_count?: number;
  digg_count?: number;
  comment_count?: number;
  share_count?: number;
  create_time?: number;
  images?: string[];
  author?: TikwmAuthor;
}

interface TikwmResponse {
  code: number;
  msg?: string;
  data?: TikwmData;
}

async function resolveWithTikwm(tiktokUrl: string, preferHd: boolean): Promise<TikwmData> {
  const body = new URLSearchParams({
    url: tiktokUrl,
    hd: preferHd ? '1' : '0',
  });

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);

  try {
    const response = await fetch('https://www.tikwm.com/api/', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        Accept: 'application/json',
      },
      body: body.toString(),
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`Máy chủ trích xuất phản hồi mã lỗi ${response.status}.`);
    }

    const payload = (await response.json()) as TikwmResponse;
    if (payload.code !== 0 || !payload.data) {
      throw new Error(
        payload.msg || 'Không thể trích xuất video từ liên kết này. Video có thể ở chế độ riêng tư hoặc đã bị xóa.'
      );
    }

    return payload.data;
  } finally {
    clearTimeout(timeout);
  }
}

async function streamRemoteMedia(
  req: Request,
  res: Response,
  targetUrl: string,
  options: {
    disposition: 'attachment' | 'inline';
    filename?: string;
    fallbackContentType: string;
  }
): Promise<void> {
  try {
    await assertSafeUpstreamUrl(targetUrl);

    const headers: Record<string, string> = {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
      Referer: 'https://www.tiktok.com/',
    };

    if (typeof req.headers.range === 'string' && req.headers.range.startsWith('bytes=')) {
      headers.Range = req.headers.range;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30_000);
    req.on('close', () => controller.abort());

    let upstream: globalThis.Response;
    try {
      upstream = await fetch(targetUrl, {
        method: 'GET',
        headers,
        redirect: 'follow',
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeout);
    }

    // Re-validate final URL after any CDN redirects
    if (upstream.url) {
      await assertSafeUpstreamUrl(upstream.url);
    }

    if (!upstream.ok && upstream.status !== 206) {
      res.status(502).json({
        error: 'Không thể tải tệp phương tiện từ máy chủ CDN TikTok.',
      });
      return;
    }

    const contentType = upstream.headers.get('content-type') || options.fallbackContentType;
    res.status(upstream.status);
    res.setHeader('Content-Type', contentType);
    res.setHeader('Accept-Ranges', upstream.headers.get('accept-ranges') || 'bytes');

    const contentLength = upstream.headers.get('content-length');
    if (contentLength) {
      res.setHeader('Content-Length', contentLength);
    }
    const contentRange = upstream.headers.get('content-range');
    if (contentRange) {
      res.setHeader('Content-Range', contentRange);
    }

    if (options.disposition === 'attachment' && options.filename) {
      res.setHeader('Content-Disposition', `attachment; filename="${options.filename}"`);
    } else {
      res.setHeader('Cache-Control', 'public, max-age=900');
    }

    if (!upstream.body) {
      res.end();
      return;
    }

    const nodeStream = Readable.fromWeb(upstream.body as unknown as WebReadableStream);
    nodeStream.on('error', () => {
      if (!res.headersSent) {
        res.status(502).end();
      } else {
        res.end();
      }
    });
    nodeStream.pipe(res);
  } catch (error) {
    if (!res.headersSent) {
      const message = error instanceof Error ? error.message : 'Lỗi tải tệp phương tiện.';
      res.status(502).json({ error: message });
    }
  }
}

async function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '32kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'tikclean' });
  });

  app.post('/api/resolve', async (req, res) => {
    const rawUrl = typeof req.body?.url === 'string' ? req.body.url : '';
    const preferHd = req.body?.preferHd !== false;

    const validation = validateTikTokUrl(rawUrl);
    if (!validation.valid) {
      res.status(400).json({ error: validation.error || 'Liên kết TikTok không hợp lệ.' });
      return;
    }

    try {
      const data = await resolveWithTikwm(validation.normalizedUrl, preferHd);

      const hdUrl = normalizeUpstreamMediaUrl(data.hdplay);
      const sdUrl = normalizeUpstreamMediaUrl(data.play);
      const wmUrl = normalizeUpstreamMediaUrl(data.wmplay);
      const musicUrl = normalizeUpstreamMediaUrl(data.music);
      const coverUrl = normalizeUpstreamMediaUrl(data.origin_cover || data.cover);
      const avatarUrl = normalizeUpstreamMediaUrl(data.author?.avatar);
      const imageUrls = Array.isArray(data.images)
        ? data.images
            .map((img) => normalizeUpstreamMediaUrl(img))
            .filter((img): img is string => Boolean(img))
        : [];

      const isSlideshow = imageUrls.length > 0;
      if (!isSlideshow && !hdUrl && !sdUrl && !wmUrl) {
        res.status(422).json({
          error: 'Không tìm thấy luồng video khả dụng cho liên kết này.',
        });
        return;
      }

      pruneCache();
      const token = crypto.randomUUID();
      const videoId = String(data.id || Date.now());
      const authorHandle = String(data.author?.unique_id || 'tiktok');

      mediaCache.set(token, {
        createdAt: Date.now(),
        videoId,
        authorHandle,
        hdUrl,
        sdUrl,
        wmUrl,
        musicUrl,
        coverUrl,
        avatarUrl,
        imageUrls,
      });

      const primaryStreamVariant = preferHd && hdUrl ? 'hd' : sdUrl ? 'sd' : hdUrl ? 'hd' : 'wm';

      const result: ResolvedVideo = {
        token,
        id: videoId,
        sourceUrl: validation.normalizedUrl,
        title: (data.title || '').trim() || 'Video TikTok không có mô tả',
        region: data.region || '',
        duration: Number(data.duration) || 0,
        createdAt: Number(data.create_time) || Math.floor(Date.now() / 1000),
        isSlideshow,
        coverUrl: coverUrl ? `/api/media/${token}?kind=cover` : '',
        author: {
          id: String(data.author?.id || ''),
          uniqueId: authorHandle,
          nickname: (data.author?.nickname || authorHandle).trim(),
          avatarUrl: avatarUrl ? `/api/media/${token}?kind=avatar` : '',
        },
        stats: {
          plays: Number(data.play_count) || 0,
          likes: Number(data.digg_count) || 0,
          comments: Number(data.comment_count) || 0,
          shares: Number(data.share_count) || 0,
        },
        musicTitle: (data.music_info?.title || 'Âm thanh gốc').trim(),
        musicAuthor: (data.music_info?.author || authorHandle).trim(),
        sizes: {
          hd: typeof data.hd_size === 'number' && data.hd_size > 0 ? data.hd_size : null,
          sd: typeof data.size === 'number' && data.size > 0 ? data.size : null,
          wm: typeof data.wm_size === 'number' && data.wm_size > 0 ? data.wm_size : null,
        },
        variants: {
          hasHd: Boolean(hdUrl),
          hasSd: Boolean(sdUrl),
          hasWm: Boolean(wmUrl),
          hasMusic: Boolean(musicUrl),
        },
        streamUrl: `/api/stream/${token}?variant=${primaryStreamVariant}`,
        wmStreamUrl: wmUrl ? `/api/stream/${token}?variant=wm` : null,
        downloadUrls: {
          hd: hdUrl ? `/api/download/${token}?variant=hd` : null,
          sd: sdUrl ? `/api/download/${token}?variant=sd` : null,
          wm: wmUrl ? `/api/download/${token}?variant=wm` : null,
          music: musicUrl ? `/api/download/${token}?variant=music` : null,
          cover: coverUrl ? `/api/download/${token}?variant=cover` : null,
        },
        imageUrls: imageUrls.map((_, idx) => `/api/media/${token}?kind=slide&index=${idx}`),
      };

      res.json({ video: result });
    } catch (error) {
      const isAbort = error instanceof Error && error.name === 'AbortError';
      const message = isAbort
        ? 'Quá thời gian kết nối tới TikTok. Vui lòng thử lại.'
        : error instanceof Error
          ? error.message
          : 'Không thể xử lý liên kết TikTok này.';
      res.status(502).json({ error: message });
    }
  });

  app.get('/api/stream/:token', async (req, res) => {
    const entry = mediaCache.get(req.params.token);
    if (!entry) {
      res.status(404).json({ error: 'Phiên xem trước đã hết hạn. Vui lòng dán lại liên kết.' });
      return;
    }

    const variant = String(req.query.variant || 'sd');
    const targetUrl =
      variant === 'hd'
        ? entry.hdUrl || entry.sdUrl
        : variant === 'wm'
          ? entry.wmUrl
          : variant === 'music'
            ? entry.musicUrl
            : entry.sdUrl || entry.hdUrl;

    if (!targetUrl) {
      res.status(404).json({ error: 'Định dạng xem trước không khả dụng.' });
      return;
    }

    await streamRemoteMedia(req, res, targetUrl, {
      disposition: 'inline',
      fallbackContentType: variant === 'music' ? 'audio/mpeg' : 'video/mp4',
    });
  });

  app.get('/api/download/:token', async (req, res) => {
    const entry = mediaCache.get(req.params.token);
    if (!entry) {
      res.status(404).json({ error: 'Liên kết tải đã hết hạn. Vui lòng trích xuất lại video.' });
      return;
    }

    const variant = String(req.query.variant || 'hd');
    const slideIndex = Number(req.query.index);

    let targetUrl: string | null = null;
    let filename = '';
    let fallbackContentType = 'video/mp4';

    if (variant === 'hd') {
      targetUrl = entry.hdUrl || entry.sdUrl;
      filename = buildDownloadFilename(entry.authorHandle, entry.videoId, 'hd-nowm', 'mp4');
    } else if (variant === 'sd') {
      targetUrl = entry.sdUrl || entry.hdUrl;
      filename = buildDownloadFilename(entry.authorHandle, entry.videoId, 'nowm', 'mp4');
    } else if (variant === 'wm') {
      targetUrl = entry.wmUrl;
      filename = buildDownloadFilename(entry.authorHandle, entry.videoId, 'watermark', 'mp4');
    } else if (variant === 'music') {
      targetUrl = entry.musicUrl;
      filename = buildDownloadFilename(entry.authorHandle, entry.videoId, 'audio', 'mp3');
      fallbackContentType = 'audio/mpeg';
    } else if (variant === 'cover') {
      targetUrl = entry.coverUrl;
      filename = buildDownloadFilename(entry.authorHandle, entry.videoId, 'cover', 'jpg');
      fallbackContentType = 'image/jpeg';
    } else if (
      variant === 'slide' &&
      Number.isInteger(slideIndex) &&
      slideIndex >= 0 &&
      slideIndex < entry.imageUrls.length
    ) {
      targetUrl = entry.imageUrls[slideIndex];
      filename = buildDownloadFilename(
        entry.authorHandle,
        entry.videoId,
        `slide-${slideIndex + 1}`,
        'jpg'
      );
      fallbackContentType = 'image/jpeg';
    }

    if (!targetUrl) {
      res.status(404).json({ error: 'Tệp tải xuống không khả dụng.' });
      return;
    }

    await streamRemoteMedia(req, res, targetUrl, {
      disposition: 'attachment',
      filename,
      fallbackContentType,
    });
  });

  app.get('/api/media/:token', async (req, res) => {
    const entry = mediaCache.get(req.params.token);
    if (!entry) {
      res.status(404).end();
      return;
    }

    const kind = String(req.query.kind || 'cover');
    const slideIndex = Number(req.query.index);
    let targetUrl: string | null = null;

    if (kind === 'cover') {
      targetUrl = entry.coverUrl;
    } else if (kind === 'avatar') {
      targetUrl = entry.avatarUrl;
    } else if (
      kind === 'slide' &&
      Number.isInteger(slideIndex) &&
      slideIndex >= 0 &&
      slideIndex < entry.imageUrls.length
    ) {
      targetUrl = entry.imageUrls[slideIndex];
    }

    if (!targetUrl) {
      res.status(404).end();
      return;
    }

    await streamRemoteMedia(req, res, targetUrl, {
      disposition: 'inline',
      fallbackContentType: 'image/jpeg',
    });
  });

  if (!IS_PRODUCTION) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TikClean server listening on http://0.0.0.0:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
