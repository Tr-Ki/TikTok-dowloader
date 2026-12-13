import { execFileSync, spawn } from 'node:child_process';
import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import type { ReadableStream as WebReadableStream } from 'node:stream/web';
import type { Request, Response } from 'express';
import { buildDownloadFilename, validateTikTokUrl } from '../src/utils/tiktokUrl.ts';
import type {
  ResolvedVideo,
  StudioAspectRatio,
  StudioFormat,
  StudioProcessOptions,
  VideoCodec,
  VideoDimensions,
  VideoResolutionOption,
} from '../src/types/tiktok.ts';
import type { VietOpsLang } from './vietops.ts';

const UPSTREAM_TIMEOUT_MS = 18_000;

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

export function isPrivateOrLoopbackIp(ip: string): boolean {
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

export function isAllowedCdnHost(hostname: string): boolean {
  const lower = hostname.toLowerCase().replace(/\.$/, '');
  if (net.isIP(lower)) {
    return false;
  }
  return ALLOWED_CDN_SUFFIXES.some(
    (suffix) => lower === suffix || lower.endsWith(`.${suffix}`)
  );
}

export function normalizeUpstreamMediaUrl(rawUrl: unknown): string | null {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    return null;
  }
  const trimmed = rawUrl.trim();
  const candidate = trimmed.startsWith('/')
    ? `https://www.tikwm.com${trimmed}`
    : trimmed;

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

export async function assertSafeUpstreamUrl(urlString: string): Promise<URL> {
  const parsed = new URL(urlString);
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Invalid URL protocol.');
  }
  if (!isAllowedCdnHost(parsed.hostname)) {
    throw new Error('Media CDN host is not allowlisted.');
  }

  const records = await dns.lookup(parsed.hostname, { all: true });
  if (!records.length) {
    throw new Error('Could not resolve media host.');
  }
  for (const record of records) {
    if (isPrivateOrLoopbackIp(record.address)) {
      throw new Error('Target IP address rejected.');
    }
  }
  return parsed;
}

function sanitizeFilename(rawName: unknown, fallback = 'tikclean_media.mp4'): string {
  if (typeof rawName !== 'string') return fallback;
  const cleaned = rawName.replace(/[^a-zA-Z0-9._-]+/g, '_').replace(/^[._]+/, '');
  if (!cleaned || cleaned.length > 100) return fallback;
  return cleaned;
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

let tikwmQueueTail: Promise<void> = Promise.resolve();
let lastTikwmRequestAt = 0;
const TIKWM_MIN_INTERVAL_MS = 1150;

function runPacedTikwm<T>(task: () => Promise<T>): Promise<T> {
  const next = tikwmQueueTail.then(async () => {
    const elapsed = Date.now() - lastTikwmRequestAt;
    if (elapsed < TIKWM_MIN_INTERVAL_MS) {
      await new Promise((resolve) =>
        setTimeout(resolve, TIKWM_MIN_INTERVAL_MS - elapsed)
      );
    }
    lastTikwmRequestAt = Date.now();
    return task();
  });
  tikwmQueueTail = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

function localizeUpstreamError(rawMsg: string | undefined, lang: VietOpsLang): string {
  const msg = (rawMsg || '').trim();
  const lower = msg.toLowerCase();
  if (lower.includes('url parsing is failed') || lower.includes('invalid url')) {
    return lang === 'en'
      ? 'Unable to parse this TikTok URL. Please check that the video exists and is public.'
      : 'Không thể phân tích liên kết TikTok này. Video có thể không tồn tại, đã bị xóa hoặc ở chế độ riêng tư.';
  }
  if (lower.includes('limit') || lower.includes('too many')) {
    return lang === 'en'
      ? 'Upstream service is busy. Please try again in a moment.'
      : 'Máy chủ trích xuất đang bận, vui lòng thử lại sau vài giây.';
  }
  if (msg) {
    return msg;
  }
  return lang === 'en'
    ? 'Unable to extract video from this link. It may be private or deleted.'
    : 'Không thể trích xuất video từ liên kết này. Video có thể ở chế độ riêng tư hoặc đã bị xóa.';
}

async function resolveWithTikwm(
  tiktokUrl: string,
  preferHd: boolean,
  lang: VietOpsLang
): Promise<TikwmData> {
  const maxAttempts = 3;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const result = await runPacedTikwm(async () => {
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

        const rawText = await response.text();
        if (!response.ok || !rawText.trim() || rawText.trim().startsWith('<')) {
          return {
            retryable: true,
            error:
              lang === 'en'
                ? `Extraction upstream returned HTTP ${response.status}.`
                : `Máy chủ trích xuất phản hồi mã lỗi ${response.status}.`,
          };
        }

        let payload: TikwmResponse;
        try {
          payload = JSON.parse(rawText) as TikwmResponse;
        } catch {
          return {
            retryable: true,
            error:
              lang === 'en'
                ? 'Invalid response from extraction server.'
                : 'Phản hồi từ máy chủ trích xuất không hợp lệ.',
          };
        }

        if (payload.code !== 0 || !payload.data) {
          const isRateLimit = (payload.msg || '').toLowerCase().includes('limit');
          return {
            retryable: isRateLimit,
            error: localizeUpstreamError(payload.msg, lang),
          };
        }

        return { retryable: false, data: payload.data };
      } finally {
        clearTimeout(timeout);
      }
    });

    if (result.data) {
      return result.data;
    }

    if (!result.retryable || attempt === maxAttempts) {
      throw new Error(result.error);
    }
  }

  throw new Error(localizeUpstreamError(undefined, lang));
}

let cachedFfmpegAvailable: boolean | null = null;

export function getFfmpegBinary(): string {
  if (process.env.FFMPEG_PATH && process.env.FFMPEG_PATH.trim()) {
    return process.env.FFMPEG_PATH.trim();
  }
  return 'ffmpeg';
}

export function isFfmpegAvailable(): boolean {
  if (cachedFfmpegAvailable !== null) {
    return cachedFfmpegAvailable;
  }
  try {
    execFileSync(getFfmpegBinary(), ['-version'], { stdio: 'ignore', timeout: 3_000 });
    cachedFfmpegAvailable = true;
  } catch {
    cachedFfmpegAvailable = false;
  }
  return cachedFfmpegAvailable;
}

export function detectMp4CodecFromBuffer(buf: Buffer): VideoCodec {
  if (!buf || buf.length === 0) {
    return 'unknown';
  }
  const ascii = buf.toString('latin1');
  if (ascii.includes('hvc1') || ascii.includes('hev1')) {
    return 'hevc';
  }
  if (ascii.includes('avc1') || ascii.includes('avc3')) {
    return 'h264';
  }
  return 'unknown';
}

export function parseMp4DimensionsFromBuffer(buf: Buffer): VideoDimensions | null {
  if (!buf || buf.length < 96) {
    return null;
  }
  let pos = 0;
  while (true) {
    const idx = buf.indexOf('tkhd', pos, 'latin1');
    if (idx === -1 || idx + 84 > buf.length) {
      break;
    }
    const version = buf[idx + 4];
    const widthOffset = version === 1 ? idx + 4 + 88 : idx + 4 + 76;
    const heightOffset = widthOffset + 4;
    if (heightOffset + 4 <= buf.length) {
      const w = buf.readUInt32BE(widthOffset) >> 16;
      const h = buf.readUInt32BE(heightOffset) >> 16;
      if (w > 0 && h > 0 && w <= 8192 && h <= 8192) {
        return { width: w, height: h };
      }
    }
    pos = idx + 4;
  }
  return null;
}

export function computeScaledDimensions(
  src: VideoDimensions | null,
  targetShortEdge: number
): { width: number; height: number; filter: string; text: string } {
  if (!src || src.width <= 0 || src.height <= 0) {
    const estHeight = Math.round((targetShortEdge * 16) / 9 / 2) * 2;
    return {
      width: targetShortEdge,
      height: estHeight,
      filter: `scale=${targetShortEdge}:-2:flags=lanczos`,
      text: `${targetShortEdge} × ${estHeight}`,
    };
  }

  if (src.width <= src.height) {
    const scaledHeight = Math.max(
      2,
      Math.round((src.height * targetShortEdge) / src.width / 2) * 2
    );
    return {
      width: targetShortEdge,
      height: scaledHeight,
      filter: `scale=${targetShortEdge}:-2:flags=lanczos`,
      text: `${targetShortEdge} × ${scaledHeight}`,
    };
  }

  const scaledWidth = Math.max(
    2,
    Math.round((src.width * targetShortEdge) / src.height / 2) * 2
  );
  return {
    width: scaledWidth,
    height: targetShortEdge,
    filter: `scale=-2:${targetShortEdge}:flags=lanczos`,
    text: `${scaledWidth} × ${targetShortEdge}`,
  };
}

async function probeRemoteMp4Metadata(
  mediaUrl: string | null
): Promise<{ codec: VideoCodec; dimensions: VideoDimensions | null }> {
  if (!mediaUrl) {
    return { codec: 'unknown', dimensions: null };
  }
  try {
    await assertSafeUpstreamUrl(mediaUrl);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 2_500);
    try {
      const response = await fetch(mediaUrl, {
        method: 'GET',
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
          Referer: 'https://www.tiktok.com/',
          Range: 'bytes=0-65535',
        },
        redirect: 'follow',
        signal: controller.signal,
      });
      if (response.url) {
        await assertSafeUpstreamUrl(response.url);
      }
      if (!response.ok && response.status !== 206) {
        return { codec: 'unknown', dimensions: null };
      }
      const chunk = Buffer.from(await response.arrayBuffer());
      return {
        codec: detectMp4CodecFromBuffer(chunk),
        dimensions: parseMp4DimensionsFromBuffer(chunk),
      };
    } finally {
      clearTimeout(timeout);
    }
  } catch {
    return { codec: 'unknown', dimensions: null };
  }
}

export async function resolveTikTokVideo(params: {
  rawUrl: string;
  preferHd: boolean;
  lang: VietOpsLang;
  publicBaseUrl?: string;
}): Promise<ResolvedVideo> {
  const validation = validateTikTokUrl(params.rawUrl);
  if (!validation.valid) {
    throw new Error(
      validation.error ||
        (params.lang === 'en' ? 'Invalid TikTok URL.' : 'Liên kết TikTok không hợp lệ.')
    );
  }

  const data = await resolveWithTikwm(validation.normalizedUrl, params.preferHd, params.lang);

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
    throw new Error(
      params.lang === 'en'
        ? 'No downloadable video stream found for this link.'
        : 'Không tìm thấy luồng video khả dụng cho liên kết này.'
    );
  }

  const videoId = String(data.id || Date.now());
  const authorHandle = String(data.author?.unique_id || 'tiktok');
  const basePrefix = params.publicBaseUrl ? params.publicBaseUrl.replace(/\/$/, '') : '.';

  const makeProxyUrl = (
    route: 'api/stream' | 'api/download' | 'api/media',
    upstreamUrl: string,
    filename?: string
  ) => {
    const encodedUrl = Buffer.from(upstreamUrl, 'utf8').toString('base64url');
    const qs = new URLSearchParams({ u: encodedUrl });
    if (filename) {
      qs.set('f', filename);
    }
    return `${basePrefix}/${route}?${qs.toString()}`;
  };

  const makeTranscodeUrl = (
    upstreamUrl: string,
    targetRes: 720 | 1080 | 1440 | 2160,
    filename: string
  ) => {
    const encodedUrl = Buffer.from(upstreamUrl, 'utf8').toString('base64url');
    const qs = new URLSearchParams({
      u: encodedUrl,
      res: String(targetRes),
      f: filename,
    });
    return `${basePrefix}/api/transcode?${qs.toString()}`;
  };

  const [hdMeta, sdMeta] = isSlideshow
    ? [
        { codec: 'unknown' as VideoCodec, dimensions: null },
        { codec: 'unknown' as VideoCodec, dimensions: null },
      ]
    : await Promise.all([
        probeRemoteMp4Metadata(hdUrl),
        probeRemoteMp4Metadata(sdUrl),
      ]);

  const hdCodec = hdMeta.codec;
  const sdCodec = sdMeta.codec;
  const hdDims = hdMeta.dimensions;
  const sdDims = sdMeta.dimensions;
  const ffmpegReady = isFfmpegAvailable();
  const bestSourceUrl = hdUrl || sdUrl || wmUrl;
  const bestDims = hdDims || sdDims;

  const formatDimsText = (dims: VideoDimensions | null, fallback: string) =>
    dims ? `${dims.width} × ${dims.height}` : fallback;

  const shortEdge = (dims: VideoDimensions | null) =>
    dims ? Math.min(dims.width, dims.height) : null;

  const resolutionOptions: VideoResolutionOption[] = [];
  if (!isSlideshow) {
    if (ffmpegReady && bestSourceUrl) {
      const uhd4k = computeScaledDimensions(bestDims, 2160);
      const uhd4kFile = buildDownloadFilename(authorHandle, videoId, '4k-2160p-h264', 'mp4');
      resolutionOptions.push({
        id: 'uhd_2160p',
        label: '4K Ultra HD (2160p · H.264)',
        shortLabel: '4K 2160p',
        resolutionText: uhd4k.text,
        codec: 'H.264',
        note: 'Nâng nét Lanczos lên 4K · Phát mượt trên mọi máy',
        sizeBytes: null,
        isNative: false,
        isCompatibleWindows: true,
        filename: uhd4kFile,
        downloadUrl: makeTranscodeUrl(bestSourceUrl, 2160, uhd4kFile),
      });

      const qhd2k = computeScaledDimensions(bestDims, 1440);
      const qhd2kFile = buildDownloadFilename(authorHandle, videoId, '2k-1440p-h264', 'mp4');
      resolutionOptions.push({
        id: 'uhd_1440p',
        label: '2K Quad HD (1440p · H.264)',
        shortLabel: '2K 1440p',
        resolutionText: qhd2k.text,
        codec: 'H.264',
        note: 'Nâng nét Lanczos lên 2K · Tương thích Windows & CapCut',
        sizeBytes: null,
        isNative: false,
        isCompatibleWindows: true,
        filename: qhd2kFile,
        downloadUrl: makeTranscodeUrl(bestSourceUrl, 1440, qhd2kFile),
      });
    }

    if (hdUrl && hdCodec !== 'hevc') {
      const hdNativeFile = buildDownloadFilename(authorHandle, videoId, 'hd-nowm', 'mp4');
      const hdEdge = shortEdge(hdDims);
      resolutionOptions.push({
        id: 'hd_1080p_native',
        label: `Full HD ${hdEdge ? `${hdEdge}p` : '1080p'} Gốc (H.264)`,
        shortLabel: `${hdEdge ? `${hdEdge}p` : '1080p'} Gốc`,
        resolutionText: formatDimsText(hdDims, '1080p HD'),
        codec: 'H.264',
        note: 'Bản gốc sắc nét · Tải ngay, phát được mọi máy',
        sizeBytes: typeof data.hd_size === 'number' && data.hd_size > 0 ? data.hd_size : null,
        isNative: true,
        isCompatibleWindows: true,
        recommended: true,
        filename: hdNativeFile,
        downloadUrl: makeProxyUrl('api/download', hdUrl, hdNativeFile),
      });
    } else if (ffmpegReady && bestSourceUrl) {
      const fhd1080 = computeScaledDimensions(bestDims, 1080);
      const fhdFile = buildDownloadFilename(authorHandle, videoId, '1080p-h264', 'mp4');
      resolutionOptions.push({
        id: 'hd_1080p_h264',
        label: 'Full HD 1080p (H.264 · Chuẩn Windows)',
        shortLabel: '1080p H.264',
        resolutionText: fhd1080.text,
        codec: 'H.264',
        note: 'Giữ nét 1080p & chuyển sang H.264 để Windows mở không lỗi',
        sizeBytes: null,
        isNative: false,
        isCompatibleWindows: true,
        recommended: true,
        filename: fhdFile,
        downloadUrl: makeTranscodeUrl(bestSourceUrl, 1080, fhdFile),
      });
    }

    if (ffmpegReady && bestSourceUrl && (shortEdge(sdDims) ?? 576) < 720) {
      const hd720 = computeScaledDimensions(bestDims, 720);
      const hd720File = buildDownloadFilename(authorHandle, videoId, '720p-h264', 'mp4');
      resolutionOptions.push({
        id: 'hd_720p',
        label: 'HD 720p (H.264 · Gọn nhẹ)',
        shortLabel: '720p HD',
        resolutionText: hd720.text,
        codec: 'H.264',
        note: 'Nét hơn bản chuẩn, dung lượng vừa phải, mở mọi máy',
        sizeBytes: null,
        isNative: false,
        isCompatibleWindows: true,
        filename: hd720File,
        downloadUrl: makeTranscodeUrl(bestSourceUrl, 720, hd720File),
      });
    }

    if (sdUrl) {
      const sdEdge = shortEdge(sdDims);
      const sdFile = buildDownloadFilename(authorHandle, videoId, 'nowm', 'mp4');
      resolutionOptions.push({
        id: 'sd_native',
        label: `Bản Gốc Nhanh (${sdEdge ? `${sdEdge}p` : 'SD'} · H.264)`,
        shortLabel: `${sdEdge ? `${sdEdge}p` : 'SD'} Nhanh`,
        resolutionText: formatDimsText(sdDims, 'Chuẩn H.264'),
        codec: 'H.264',
        note: 'Tải tức thì 0 giây · Mở xem ngay trên Windows & điện thoại',
        sizeBytes: typeof data.size === 'number' && data.size > 0 ? data.size : null,
        isNative: true,
        isCompatibleWindows: true,
        recommended: !ffmpegReady && hdCodec === 'hevc',
        filename: sdFile,
        downloadUrl: makeProxyUrl('api/download', sdUrl, sdFile),
      });
    }

    if (hdUrl && hdCodec === 'hevc') {
      const hevcEdge = shortEdge(hdDims);
      const hevcFile = buildDownloadFilename(authorHandle, videoId, 'hd-nowm', 'mp4');
      resolutionOptions.push({
        id: 'hd_1080p_native',
        label: `Bản ${hevcEdge ? `${hevcEdge}p` : '1080p'} Gốc (HEVC / H.265)`,
        shortLabel: `${hevcEdge ? `${hevcEdge}p` : '1080p'} HEVC`,
        resolutionText: formatDimsText(hdDims, '1080p HEVC'),
        codec: 'HEVC',
        note: 'Tải nhanh 0 giây · Cần VLC/PotPlayer hoặc codec HEVC trên Windows',
        sizeBytes: typeof data.hd_size === 'number' && data.hd_size > 0 ? data.hd_size : null,
        isNative: true,
        isCompatibleWindows: false,
        filename: hevcFile,
        downloadUrl: makeProxyUrl('api/download', hdUrl, hevcFile),
      });
    }
  }

  // Prioritize H.264 stream for browser <video> preview so HEVC never triggers black-screen/audio-only playback
  const primaryStreamUrl =
    sdUrl && sdCodec === 'h264'
      ? sdUrl
      : hdUrl && hdCodec === 'h264'
        ? hdUrl
        : sdUrl || hdUrl || wmUrl!;

  return {
    id: videoId,
    sourceUrl: validation.normalizedUrl,
    title:
      (data.title || '').trim() ||
      (params.lang === 'en' ? 'TikTok video' : 'Video TikTok không có mô tả'),
    region: data.region || '',
    duration: Number(data.duration) || 0,
    createdAt: Number(data.create_time) || Math.floor(Date.now() / 1000),
    isSlideshow,
    coverUrl: coverUrl ? makeProxyUrl('api/media', coverUrl) : '',
    author: {
      id: String(data.author?.id || ''),
      uniqueId: authorHandle,
      nickname: (data.author?.nickname || authorHandle).trim(),
      avatarUrl: avatarUrl ? makeProxyUrl('api/media', avatarUrl) : '',
    },
    stats: {
      plays: Number(data.play_count) || 0,
      likes: Number(data.digg_count) || 0,
      comments: Number(data.comment_count) || 0,
      shares: Number(data.share_count) || 0,
    },
    musicTitle:
      (data.music_info?.title || '').trim() ||
      (params.lang === 'en' ? 'Original sound' : 'Âm thanh gốc'),
    musicAuthor: (data.music_info?.author || authorHandle).trim(),
    sizes: {
      hd: typeof data.hd_size === 'number' && data.hd_size > 0 ? data.hd_size : null,
      sd: typeof data.size === 'number' && data.size > 0 ? data.size : null,
      wm: typeof data.wm_size === 'number' && data.wm_size > 0 ? data.wm_size : null,
    },
    codecs: {
      hd: hdCodec,
      sd: sdCodec,
    },
    dimensions: {
      hd: hdDims,
      sd: sdDims,
    },
    resolutionOptions,
    variants: {
      hasHd: Boolean(hdUrl),
      hasSd: Boolean(sdUrl),
      hasWm: Boolean(wmUrl),
      hasMusic: Boolean(musicUrl),
    },
    streamUrl: makeProxyUrl('api/stream', primaryStreamUrl),
    wmStreamUrl: wmUrl ? makeProxyUrl('api/stream', wmUrl) : null,
    downloadUrls: {
      hd: hdUrl
        ? makeProxyUrl(
            'api/download',
            hdUrl,
            buildDownloadFilename(authorHandle, videoId, 'hd-nowm', 'mp4')
          )
        : null,
      sd: sdUrl
        ? makeProxyUrl(
            'api/download',
            sdUrl,
            buildDownloadFilename(authorHandle, videoId, 'nowm', 'mp4')
          )
        : null,
      wm: wmUrl
        ? makeProxyUrl(
            'api/download',
            wmUrl,
            buildDownloadFilename(authorHandle, videoId, 'watermark', 'mp4')
          )
        : null,
      music: musicUrl
        ? makeProxyUrl(
            'api/download',
            musicUrl,
            buildDownloadFilename(authorHandle, videoId, 'audio', 'mp3')
          )
        : null,
      cover: coverUrl
        ? makeProxyUrl(
            'api/download',
            coverUrl,
            buildDownloadFilename(
              authorHandle,
              videoId,
              'cover',
              coverUrl.toLowerCase().includes('.webp') ? 'webp' : 'jpg'
            )
          )
        : null,
    },
    imageUrls: imageUrls.map((imgUrl) => makeProxyUrl('api/media', imgUrl)),
    slideDownloadUrls: imageUrls.map((imgUrl, idx) =>
      makeProxyUrl(
        'api/download',
        imgUrl,
        buildDownloadFilename(authorHandle, videoId, `slide-${idx + 1}`, 'jpg')
      )
    ),
    ffmpegAvailable: ffmpegReady,
    bestSourceEncodedUrl: bestSourceUrl
      ? Buffer.from(bestSourceUrl, 'utf8').toString('base64url')
      : null,
    audioEncodedUrl: musicUrl
      ? Buffer.from(musicUrl, 'utf8').toString('base64url')
      : null,
    slideEncodedUrls: imageUrls.map((imgUrl) =>
      Buffer.from(imgUrl, 'utf8').toString('base64url')
    ),
  };
}

export async function handleMediaProxy(
  req: Request,
  res: Response,
  mode: 'stream' | 'download' | 'media'
): Promise<void> {
  const encoded = typeof req.query.u === 'string' ? req.query.u : '';
  if (!encoded) {
    res.status(400).json({
      error: 'Thiếu tham số liên kết phương tiện.',
    });
    return;
  }

  let decodedUrl = '';
  try {
    decodedUrl = Buffer.from(encoded, 'base64url').toString('utf8');
  } catch {
    res.status(400).json({ error: 'Liên kết phương tiện không hợp lệ.' });
    return;
  }

  const normalized = normalizeUpstreamMediaUrl(decodedUrl);
  if (!normalized) {
    res.status(403).json({
      error: 'Máy chủ phương tiện không nằm trong danh sách TikTok CDN được phép.',
    });
    return;
  }

  try {
    await assertSafeUpstreamUrl(normalized);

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
    res.on('close', () => {
      if (!res.writableFinished) {
        controller.abort();
      }
    });

    let upstream: globalThis.Response;
    try {
      upstream = await fetch(normalized, {
        method: 'GET',
        headers,
        redirect: 'follow',
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeout);
    }

    if (upstream.url) {
      await assertSafeUpstreamUrl(upstream.url);
    }

    if (!upstream.ok && upstream.status !== 206) {
      res.status(502).json({
        error: 'Không thể tải tệp phương tiện từ máy chủ CDN TikTok.',
      });
      return;
    }

    const fallbackType =
      mode === 'media'
        ? 'image/jpeg'
        : sanitizeFilename(req.query.f).endsWith('.mp3')
          ? 'audio/mpeg'
          : sanitizeFilename(req.query.f).endsWith('.webp')
            ? 'image/webp'
            : sanitizeFilename(req.query.f).endsWith('.jpg')
              ? 'image/jpeg'
              : 'video/mp4';

    const contentType = upstream.headers.get('content-type') || fallbackType;
    if (
      !contentType.startsWith('video/') &&
      !contentType.startsWith('audio/') &&
      !contentType.startsWith('image/') &&
      !contentType.startsWith('application/octet-stream')
    ) {
      res.status(502).json({ error: 'Định dạng phản hồi từ CDN không phải tệp phương tiện.' });
      return;
    }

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

    if (mode === 'download') {
      const safeName = sanitizeFilename(req.query.f, 'tikclean_media.mp4');
      res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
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
        res.status(502).json({ error: 'Luồng tải tệp phương tiện bị gián đoạn.' });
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

const ALLOWED_TRANSCODE_RES = new Set([720, 1080, 1440, 2160]);
const ALLOWED_STUDIO_FORMATS = new Set<StudioFormat>(['mp4', 'gif', 'mp3']);
const ALLOWED_STUDIO_ASPECTS = new Set<StudioAspectRatio>(['original', '16:9', '1:1']);
const MAX_TRANSCODE_INPUT_BYTES = 100 * 1024 * 1024;
const TRANSCODE_TIMEOUT_MS = 120_000;
const TRANSCODE_JOB_TTL_MS = 5 * 60 * 1000;
const MAX_TRANSCODE_JOBS = 6;
const MAX_GIF_DURATION_SECONDS = 15;
const MAX_SLIDESHOW_IMAGES = 20;

type TargetTranscodeRes = 720 | 1080 | 1440 | 2160;
type TranscodeJobStatus = 'queued' | 'downloading' | 'transcoding' | 'ready' | 'error';

interface TranscodeJob {
  id: string;
  cacheKey: string;
  targetRes: TargetTranscodeRes;
  format: StudioFormat;
  contentType: string;
  studioOptions?: StudioProcessOptions;
  filename: string;
  status: TranscodeJobStatus;
  stage: string;
  progress: number;
  sizeBytes: number | null;
  error: string | null;
  inPath: string;
  outPath: string;
  tempDir?: string;
  createdAt: number;
  expiresAt: number;
  cleanupTimer?: ReturnType<typeof setTimeout>;
}

const transcodeJobs = new Map<string, TranscodeJob>();

export function getContentTypeForFormat(format: StudioFormat): string {
  if (format === 'gif') return 'image/gif';
  if (format === 'mp3') return 'audio/mpeg';
  return 'video/mp4';
}

export function parseFfmpegDurationSeconds(stderrChunk: string): number | null {
  const match = stderrChunk.match(/Duration:\s*(\d{2}):(\d{2}):(\d{2}(?:\.\d+)?)/);
  if (!match) return null;
  const hours = Number(match[1]);
  const mins = Number(match[2]);
  const secs = Number(match[3]);
  const total = hours * 3600 + mins * 60 + secs;
  return Number.isFinite(total) && total > 0 ? total : null;
}

export function parseFfmpegTimeSeconds(stderrChunk: string): number | null {
  const matches = [...stderrChunk.matchAll(/time=(\d{2}):(\d{2}):(\d{2}(?:\.\d+)?)/g)];
  if (!matches.length) return null;
  const last = matches[matches.length - 1];
  const hours = Number(last[1]);
  const mins = Number(last[2]);
  const secs = Number(last[3]);
  const total = hours * 3600 + mins * 60 + secs;
  return Number.isFinite(total) && total >= 0 ? total : null;
}

export function buildTranscodeFfmpegArgs(
  targetRes: TargetTranscodeRes,
  inPath: string,
  outPath: string,
  studioOptions?: StudioProcessOptions
): string[] {
  const format: StudioFormat = studioOptions?.format ?? 'mp4';
  const mute = Boolean(studioOptions?.mute);
  const aspect: StudioAspectRatio = studioOptions?.aspect ?? 'original';

  const startSec =
    typeof studioOptions?.startSec === 'number' &&
    Number.isFinite(studioOptions.startSec) &&
    studioOptions.startSec > 0
      ? Number(studioOptions.startSec.toFixed(2))
      : null;

  const rawEndSec =
    typeof studioOptions?.endSec === 'number' &&
    Number.isFinite(studioOptions.endSec) &&
    studioOptions.endSec > (startSec ?? 0)
      ? Number(studioOptions.endSec.toFixed(2))
      : null;

  let durationSec: number | null =
    rawEndSec !== null ? Number((rawEndSec - (startSec ?? 0)).toFixed(2)) : null;

  if (format === 'gif') {
    durationSec =
      durationSec !== null
        ? Math.min(durationSec, MAX_GIF_DURATION_SECONDS)
        : MAX_GIF_DURATION_SECONDS;
  }

  const seekArgs = startSec !== null ? ['-ss', String(startSec)] : [];
  const durArgs = durationSec !== null && durationSec > 0 ? ['-t', String(durationSec)] : [];

  if (format === 'mp3') {
    return [
      '-y',
      ...seekArgs,
      '-i',
      inPath,
      ...durArgs,
      '-vn',
      '-c:a',
      'libmp3lame',
      '-b:a',
      '192k',
      '-threads',
      '3',
      outPath,
    ];
  }

  if (format === 'gif') {
    return [
      '-y',
      ...seekArgs,
      '-i',
      inPath,
      ...durArgs,
      '-vf',
      'fps=12,scale=480:-1:flags=lanczos,split[s0][s1];[s0]palettegen=stats_mode=diff[p];[s1][p]paletteuse=dither=bayer:bayer_scale=3',
      '-loop',
      '0',
      '-threads',
      '3',
      outPath,
    ];
  }

  const preset = targetRes >= 1440 ? 'ultrafast' : 'superfast';
  const crf =
    targetRes >= 2160
      ? '27'
      : targetRes >= 1440
        ? '24'
        : '22';
  const maxrate =
    targetRes >= 2160
      ? '8M'
      : targetRes >= 1440
        ? '6M'
        : targetRes >= 1080
          ? '5M'
          : '3.5M';
  const bufsize =
    targetRes >= 2160
      ? '12M'
      : targetRes >= 1440
        ? '9M'
        : targetRes >= 1080
          ? '8M'
          : '5M';

  const audioArgs = mute
    ? ['-an']
    : ['-map', '0:a?', '-c:a', 'aac', '-b:a', '128k'];

  if (aspect === '16:9' || aspect === '1:1') {
    const outW = aspect === '16:9' ? (targetRes <= 720 ? 1280 : 1920) : targetRes <= 720 ? 720 : 1080;
    const outH = aspect === '16:9' ? (targetRes <= 720 ? 720 : 1080) : outW;
    const filterComplex = `[0:v]scale=${outW}:${outH}:force_original_aspect_ratio=increase,crop=${outW}:${outH},boxblur=20:5[bg];[0:v]scale=${outW}:${outH}:force_original_aspect_ratio=decrease:flags=lanczos[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2,setsar=1[vout]`;

    return [
      '-y',
      ...seekArgs,
      '-i',
      inPath,
      ...durArgs,
      '-filter_complex',
      filterComplex,
      '-map',
      '[vout]',
      '-c:v',
      'libx264',
      '-preset',
      preset,
      '-crf',
      crf,
      '-maxrate',
      maxrate,
      '-bufsize',
      bufsize,
      '-threads',
      '3',
      '-pix_fmt',
      'yuv420p',
      ...audioArgs,
      '-max_muxing_queue_size',
      '1024',
      '-movflags',
      '+faststart',
      outPath,
    ];
  }

  // Use decoded frame dimensions (iw, ih) so rotation metadata or portrait/landscape clips always scale short edge cleanly
  const scaleFilter = `scale='if(gt(iw,ih),-2,${targetRes})':'if(gt(iw,ih),${targetRes},-2)':flags=lanczos,setsar=1`;

  return [
    '-y',
    ...seekArgs,
    '-i',
    inPath,
    ...durArgs,
    '-map',
    '0:v:0',
    ...(mute ? [] : ['-map', '0:a?']),
    '-c:v',
    'libx264',
    '-vf',
    scaleFilter,
    '-preset',
    preset,
    '-crf',
    crf,
    '-maxrate',
    maxrate,
    '-bufsize',
    bufsize,
    '-threads',
    '3',
    '-pix_fmt',
    'yuv420p',
    ...(mute ? ['-an'] : ['-c:a', 'aac', '-b:a', '128k']),
    '-max_muxing_queue_size',
    '1024',
    '-movflags',
    '+faststart',
    outPath,
  ];
}

async function unlinkIfExists(filePath: string): Promise<void> {
  if (!filePath) return;
  await fsp.unlink(filePath).catch(() => undefined);
}

async function removeDirIfExists(dirPath?: string): Promise<void> {
  if (!dirPath) return;
  await fsp.rm(dirPath, { recursive: true, force: true }).catch(() => undefined);
}

function scheduleJobExpiration(job: TranscodeJob): void {
  if (job.cleanupTimer) {
    clearTimeout(job.cleanupTimer);
  }
  job.expiresAt = Date.now() + TRANSCODE_JOB_TTL_MS;
  job.cleanupTimer = setTimeout(() => {
    transcodeJobs.delete(job.id);
    void unlinkIfExists(job.inPath);
    void unlinkIfExists(job.outPath);
    void removeDirIfExists(job.tempDir);
  }, TRANSCODE_JOB_TTL_MS);
  job.cleanupTimer.unref?.();
}

function pruneOldTranscodeJobs(): void {
  const now = Date.now();
  for (const [id, job] of transcodeJobs.entries()) {
    if (job.status === 'ready' || job.status === 'error') {
      if (job.expiresAt <= now) {
        if (job.cleanupTimer) clearTimeout(job.cleanupTimer);
        transcodeJobs.delete(id);
        void unlinkIfExists(job.inPath);
        void unlinkIfExists(job.outPath);
        void removeDirIfExists(job.tempDir);
      }
    }
  }
  if (transcodeJobs.size <= MAX_TRANSCODE_JOBS) {
    return;
  }
  const finished = [...transcodeJobs.values()]
    .filter((j) => j.status === 'ready' || j.status === 'error')
    .sort((a, b) => a.createdAt - b.createdAt);
  while (transcodeJobs.size > MAX_TRANSCODE_JOBS && finished.length > 0) {
    const oldest = finished.shift()!;
    if (oldest.cleanupTimer) clearTimeout(oldest.cleanupTimer);
    transcodeJobs.delete(oldest.id);
    void unlinkIfExists(oldest.inPath);
    void unlinkIfExists(oldest.outPath);
    void removeDirIfExists(oldest.tempDir);
  }
}

interface RawStudioParams {
  format?: unknown;
  start?: unknown;
  end?: unknown;
  mute?: unknown;
  aspect?: unknown;
}

async function validateAndNormalizeTranscodeParams(
  rawEncoded: unknown,
  rawRes: unknown,
  rawFilename: unknown,
  rawStudio?: RawStudioParams
): Promise<
  | {
      ok: true;
      normalizedUrl: string;
      targetRes: TargetTranscodeRes;
      filename: string;
      format: StudioFormat;
      studioOptions: StudioProcessOptions;
    }
  | { ok: false; status: number; error: string }
> {
  if (!isFfmpegAvailable()) {
    return {
      ok: false,
      status: 501,
      error: 'Máy chủ hiện tại chưa cài đặt FFmpeg để chuyển mã độ phân giải cao.',
    };
  }

  const rawFormat =
    typeof rawStudio?.format === 'string'
      ? (rawStudio.format.trim().toLowerCase() as StudioFormat)
      : 'mp4';
  if (!ALLOWED_STUDIO_FORMATS.has(rawFormat)) {
    return {
      ok: false,
      status: 400,
      error: 'Định dạng xuất Studio không hợp lệ (chỉ hỗ trợ mp4, gif, mp3).',
    };
  }
  const format = rawFormat;

  const encoded = typeof rawEncoded === 'string' ? rawEncoded.trim() : '';
  const targetResRaw =
    rawRes === undefined || rawRes === null || rawRes === ''
      ? format === 'mp4'
        ? NaN
        : 720
      : Number(rawRes);
  if (!encoded || !ALLOWED_TRANSCODE_RES.has(targetResRaw)) {
    return {
      ok: false,
      status: 400,
      error: 'Tham số độ phân giải hoặc liên kết video không hợp lệ.',
    };
  }
  const targetRes = targetResRaw as TargetTranscodeRes;

  const rawAspect =
    typeof rawStudio?.aspect === 'string'
      ? (rawStudio.aspect.trim() as StudioAspectRatio)
      : 'original';
  if (!ALLOWED_STUDIO_ASPECTS.has(rawAspect)) {
    return {
      ok: false,
      status: 400,
      error: 'Tỉ lệ khung hình không hợp lệ (chỉ hỗ trợ original, 16:9, 1:1).',
    };
  }

  let startSec: number | undefined;
  if (rawStudio?.start !== undefined && rawStudio?.start !== null && rawStudio?.start !== '') {
    const parsedStart = Number(rawStudio.start);
    if (!Number.isFinite(parsedStart) || parsedStart < 0 || parsedStart > 600) {
      return {
        ok: false,
        status: 400,
        error: 'Thời điểm bắt đầu cắt không hợp lệ.',
      };
    }
    startSec = Number(parsedStart.toFixed(2));
  }

  let endSec: number | undefined;
  if (rawStudio?.end !== undefined && rawStudio?.end !== null && rawStudio?.end !== '') {
    const parsedEnd = Number(rawStudio.end);
    if (
      !Number.isFinite(parsedEnd) ||
      parsedEnd <= (startSec ?? 0) ||
      parsedEnd > 600
    ) {
      return {
        ok: false,
        status: 400,
        error: 'Thời điểm kết thúc phải lớn hơn thời điểm bắt đầu.',
      };
    }
    endSec = Number(parsedEnd.toFixed(2));
  }

  const mute = rawStudio?.mute === true || rawStudio?.mute === 'true' || rawStudio?.mute === '1';

  let decodedUrl = '';
  try {
    decodedUrl = Buffer.from(encoded, 'base64url').toString('utf8');
  } catch {
    return {
      ok: false,
      status: 400,
      error: 'Liên kết phương tiện không hợp lệ.',
    };
  }

  const normalizedUrl = normalizeUpstreamMediaUrl(decodedUrl);
  if (!normalizedUrl) {
    return {
      ok: false,
      status: 403,
      error: 'Máy chủ phương tiện không nằm trong danh sách TikTok CDN được phép.',
    };
  }

  try {
    await assertSafeUpstreamUrl(normalizedUrl);
  } catch (err) {
    return {
      ok: false,
      status: 403,
      error: err instanceof Error ? err.message : 'Máy chủ phương tiện không hợp lệ.',
    };
  }

  const ext = format;
  const fallbackName =
    format === 'mp4' ? `tikclean_${targetRes}p_h264.mp4` : `tikclean_studio.${ext}`;
  const filename = sanitizeFilename(rawFilename, fallbackName);

  const studioOptions: StudioProcessOptions = {
    format,
    startSec,
    endSec,
    mute: format === 'mp4' ? mute : false,
    aspect: format === 'mp4' ? rawAspect : 'original',
  };

  return { ok: true, normalizedUrl, targetRes, filename, format, studioOptions };
}

async function downloadUpstreamToFile(
  normalizedUrl: string,
  inPath: string,
  options: {
    externalSignal?: AbortSignal;
    onProgress?: (writtenBytes: number, totalBytes: number) => void;
  } = {}
): Promise<void> {
  const controller = new AbortController();
  const fetchTimeout = setTimeout(() => controller.abort(), 35_000);
  const onExternalAbort = () => controller.abort();
  if (options.externalSignal) {
    if (options.externalSignal.aborted) {
      controller.abort();
    } else {
      options.externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  let upstream: globalThis.Response;
  try {
    upstream = await fetch(normalizedUrl, {
      method: 'GET',
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        Referer: 'https://www.tiktok.com/',
      },
      redirect: 'follow',
      signal: controller.signal,
    });
  } finally {
    clearTimeout(fetchTimeout);
    options.externalSignal?.removeEventListener('abort', onExternalAbort);
  }

  if (upstream.url) {
    await assertSafeUpstreamUrl(upstream.url);
  }

  if (!upstream.ok || !upstream.body) {
    throw new Error('Không thể tải video nguồn từ máy chủ CDN TikTok.');
  }

  const declaredLength = Number(upstream.headers.get('content-length') || 0);
  if (declaredLength > MAX_TRANSCODE_INPUT_BYTES) {
    throw new Error('Video nguồn vượt quá giới hạn dung lượng xử lý (100 MB).');
  }

  const writer = fs.createWriteStream(inPath);
  let writeError: Error | null = null;
  writer.on('error', (err) => {
    writeError = err;
  });

  let writtenBytes = 0;
  const reader = (upstream.body as unknown as WebReadableStream<Uint8Array>).getReader();
  try {
    while (true) {
      if (options.externalSignal?.aborted) {
        throw new Error('Đã hủy kết nối tải xuống.');
      }
      if (writeError) {
        throw writeError;
      }
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        writtenBytes += value.byteLength;
        if (writtenBytes > MAX_TRANSCODE_INPUT_BYTES) {
          throw new Error('Video nguồn vượt quá giới hạn dung lượng 100 MB.');
        }
        options.onProgress?.(writtenBytes, declaredLength);
        if (!writer.write(value)) {
          await new Promise<void>((resolve, reject) => {
            const onDrain = () => {
              writer.off('error', onErr);
              resolve();
            };
            const onErr = (err: Error) => {
              writer.off('drain', onDrain);
              reject(err);
            };
            writer.once('drain', onDrain);
            writer.once('error', onErr);
          });
        }
      }
    }
    await new Promise<void>((resolve, reject) => {
      if (writeError) {
        reject(writeError);
        return;
      }
      writer.once('error', reject);
      writer.end(() => resolve());
    });
  } catch (err) {
    writer.destroy();
    throw err;
  } finally {
    reader.releaseLock();
  }
}

async function runFfmpegTranscode(params: {
  targetRes: TargetTranscodeRes;
  inPath: string;
  outPath: string;
  studioOptions?: StudioProcessOptions;
  externalSignal?: AbortSignal;
  onProgress?: (percent: number) => void;
}): Promise<void> {
  const args = buildTranscodeFfmpegArgs(
    params.targetRes,
    params.inPath,
    params.outPath,
    params.studioOptions
  );

  await new Promise<void>((resolve, reject) => {
    const child = spawn(getFfmpegBinary(), args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let stderrTail = '';
    let durationSec: number | null = null;
    let settled = false;

    const finishError = (err: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(killTimer);
      params.externalSignal?.removeEventListener('abort', onExternalAbort);
      reject(err);
    };

    const onExternalAbort = () => {
      if (!child.killed) {
        child.kill('SIGKILL');
      }
      finishError(new Error('Đã hủy tiến trình chuyển mã.'));
    };

    if (params.externalSignal) {
      if (params.externalSignal.aborted) {
        onExternalAbort();
        return;
      }
      params.externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }

    child.stderr?.on('data', (chunk: Buffer) => {
      const text = chunk.toString('utf8');
      stderrTail = (stderrTail + text).slice(-1200);
      if (durationSec === null) {
        durationSec = parseFfmpegDurationSeconds(stderrTail);
      }
      if (durationSec && durationSec > 0) {
        const currentSec = parseFfmpegTimeSeconds(text);
        if (currentSec !== null) {
          const pct = Math.min(99, Math.max(1, Math.round((currentSec / durationSec) * 100)));
          params.onProgress?.(pct);
        }
      }
    });

    const killTimer = setTimeout(() => {
      if (!child.killed) {
        child.kill('SIGKILL');
      }
      finishError(new Error('Quá thời gian xử lý độ phân giải video.'));
    }, TRANSCODE_TIMEOUT_MS);

    child.on('error', (err) => {
      finishError(err);
    });

    child.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(killTimer);
      params.externalSignal?.removeEventListener('abort', onExternalAbort);
      if (code === 0) {
        resolve();
      } else {
        const lastLine =
          stderrTail
            .trim()
            .split(/\r?\n/)
            .filter(Boolean)
            .pop() || `code ${code}`;
        reject(
          new Error(
            `Không thể chuyển mã video sang ${params.targetRes}p H.264 (${lastLine}).`
          )
        );
      }
    });
  });
}

async function processTranscodeJob(job: TranscodeJob, normalizedUrl: string): Promise<void> {
  try {
    job.status = 'downloading';
    job.stage = 'Đang tải video nguồn từ TikTok CDN...';
    job.progress = 5;

    await downloadUpstreamToFile(normalizedUrl, job.inPath, {
      onProgress: (written, total) => {
        if (total > 0) {
          const dlPct = Math.min(18, 5 + Math.round((written / total) * 13));
          job.progress = dlPct;
        }
      },
    });

    job.status = 'transcoding';
    job.stage =
      job.format === 'gif'
        ? 'Đang tạo ảnh động GIF sắc nét...'
        : job.format === 'mp3'
          ? 'Đang cắt nhạc chuông MP3 192kbps...'
          : job.studioOptions?.aspect && job.studioOptions.aspect !== 'original'
            ? `Đang dựng khung hình ${job.studioOptions.aspect} (${job.targetRes}p)...`
            : `Đang nâng nét ${job.targetRes}p H.264...`;
    job.progress = 20;

    await runFfmpegTranscode({
      targetRes: job.targetRes,
      inPath: job.inPath,
      outPath: job.outPath,
      studioOptions: job.studioOptions,
      onProgress: (encodePct) => {
        job.progress = Math.min(99, 20 + Math.round(encodePct * 0.79));
      },
    });

    await unlinkIfExists(job.inPath);
    const stat = await fsp.stat(job.outPath);
    if (stat.size <= 0) {
      throw new Error('Tệp đầu ra bị rỗng.');
    }

    job.sizeBytes = stat.size;
    job.status = 'ready';
    job.stage = 'Hoàn tất xử lý';
    job.progress = 100;
    scheduleJobExpiration(job);
  } catch (err) {
    console.error('[TikClean] Transcode job failed:', err);
    await unlinkIfExists(job.inPath);
    await unlinkIfExists(job.outPath);
    job.status = 'error';
    job.stage = 'Thất bại';
    job.error =
      err instanceof Error ? err.message : 'Lỗi xử lý tệp phương tiện trên máy chủ.';
    scheduleJobExpiration(job);
  }
}

export async function handleTranscodeStart(req: Request, res: Response): Promise<void> {
  const source = req.body && typeof req.body === 'object' ? req.body : {};
  const rawEncoded = source.u ?? req.query.u;
  const rawRes = source.res ?? req.query.res;
  const rawFilename = source.f ?? req.query.f;

  const check = await validateAndNormalizeTranscodeParams(rawEncoded, rawRes, rawFilename, {
    format: source.format ?? req.query.format,
    start: source.start ?? req.query.start,
    end: source.end ?? req.query.end,
    mute: source.mute ?? req.query.mute,
    aspect: source.aspect ?? req.query.aspect,
  });
  if (!check.ok) {
    res.status(check.status).json({ error: check.error });
    return;
  }

  pruneOldTranscodeJobs();

  const opts = check.studioOptions;
  const cacheKey = `${check.normalizedUrl}::${check.targetRes}::${check.format}::${opts.startSec ?? ''}::${opts.endSec ?? ''}::${opts.mute ? 1 : 0}::${opts.aspect ?? 'original'}`;
  for (const existing of transcodeJobs.values()) {
    if (existing.cacheKey === cacheKey && existing.status !== 'error') {
      if (existing.status === 'ready') {
        scheduleJobExpiration(existing);
      }
      res.status(202).json({
        jobId: existing.id,
        status: existing.status,
        stage: existing.stage,
        progress: existing.progress,
        sizeBytes: existing.sizeBytes,
        filename: existing.filename,
        statusUrl: `./api/transcode/status/${existing.id}`,
        fileUrl: `./api/transcode/file/${existing.id}?f=${encodeURIComponent(existing.filename)}`,
      });
      return;
    }
  }

  const jobId = crypto.randomUUID();
  const job: TranscodeJob = {
    id: jobId,
    cacheKey,
    targetRes: check.targetRes,
    format: check.format,
    contentType: getContentTypeForFormat(check.format),
    studioOptions: check.studioOptions,
    filename: check.filename,
    status: 'queued',
    stage: 'Đang khởi tạo...',
    progress: 2,
    sizeBytes: null,
    error: null,
    inPath: path.join(os.tmpdir(), `tikclean_in_${jobId}.mp4`),
    outPath: path.join(os.tmpdir(), `tikclean_out_${jobId}.${check.format}`),
    createdAt: Date.now(),
    expiresAt: Date.now() + TRANSCODE_JOB_TTL_MS,
  };

  transcodeJobs.set(jobId, job);
  void processTranscodeJob(job, check.normalizedUrl);

  res.status(202).json({
    jobId: job.id,
    status: job.status,
    stage: job.stage,
    progress: job.progress,
    sizeBytes: job.sizeBytes,
    filename: job.filename,
    statusUrl: `./api/transcode/status/${job.id}`,
    fileUrl: `./api/transcode/file/${job.id}?f=${encodeURIComponent(job.filename)}`,
  });
}

export function handleTranscodeStatus(req: Request, res: Response): void {
  const jobId = typeof req.params.jobId === 'string' ? req.params.jobId : '';
  const job = transcodeJobs.get(jobId);
  res.setHeader('Cache-Control', 'no-store');
  if (!job) {
    res.status(404).json({
      code: 'JOB_NOT_FOUND',
      error: 'Tác vụ chuyển mã không tồn tại hoặc đã hết hạn.',
    });
    return;
  }

  res.status(200).json({
    jobId: job.id,
    status: job.status,
    stage: job.stage,
    progress: job.progress,
    sizeBytes: job.sizeBytes,
    filename: job.filename,
    error: job.error,
    fileUrl: `./api/transcode/file/${job.id}?f=${encodeURIComponent(job.filename)}`,
  });
}

export async function handleTranscodeFile(req: Request, res: Response): Promise<void> {
  const jobId = typeof req.params.jobId === 'string' ? req.params.jobId : '';
  const job = transcodeJobs.get(jobId);
  if (!job) {
    res.status(404).json({
      code: 'JOB_NOT_FOUND',
      error: 'Tệp chuyển mã đã hết hạn. Vui lòng nhấn tải lại.',
    });
    return;
  }
  if (job.status === 'error') {
    res.status(502).json({
      error: job.error || 'Chuyển mã video thất bại.',
    });
    return;
  }
  if (job.status !== 'ready') {
    res.status(409).json({
      error: 'Video vẫn đang trong quá trình chuyển mã.',
    });
    return;
  }

  try {
    const stat = await fsp.stat(job.outPath);
    scheduleJobExpiration(job);
    const safeName = sanitizeFilename(req.query.f, job.filename);
    const totalSize = stat.size;

    res.setHeader('Content-Type', job.contentType || 'video/mp4');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
    res.setHeader('Cache-Control', 'no-store');

    let start = 0;
    let end = totalSize - 1;
    let isRange = false;

    const rangeHeader = typeof req.headers.range === 'string' ? req.headers.range : '';
    const rangeMatch = rangeHeader.match(/^bytes=(\d+)-(\d*)$/);
    if (rangeMatch && totalSize > 0) {
      start = Number(rangeMatch[1]);
      end = rangeMatch[2] ? Math.min(totalSize - 1, Number(rangeMatch[2])) : totalSize - 1;
      if (start >= totalSize || end < start) {
        res.status(416);
        res.setHeader('Content-Range', `bytes */${totalSize}`);
        res.json({ error: 'Khoảng byte yêu cầu không hợp lệ.' });
        return;
      }
      isRange = true;
    }

    if (isRange) {
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${totalSize}`);
      res.setHeader('Content-Length', String(end - start + 1));
    } else {
      res.status(200);
      res.setHeader('Content-Length', String(totalSize));
    }

    const stream = fs.createReadStream(job.outPath, isRange ? { start, end } : undefined);
    stream.on('error', () => {
      if (!res.headersSent) {
        res.status(502).json({ error: 'Không thể đọc tệp video đã chuyển mã.' });
      } else {
        res.end();
      }
    });
    res.on('close', () => {
      if (!res.writableFinished) {
        stream.destroy();
      }
    });
    stream.pipe(res);
  } catch {
    res.status(404).json({
      code: 'JOB_NOT_FOUND',
      error: 'Tệp video đã bị dọn dẹp. Vui lòng nhấn tải lại.',
    });
  }
}

export async function handleTranscodeDownload(
  req: Request,
  res: Response
): Promise<void> {
  const check = await validateAndNormalizeTranscodeParams(
    req.query.u,
    req.query.res,
    req.query.f,
    {
      format: req.query.format,
      start: req.query.start,
      end: req.query.end,
      mute: req.query.mute,
      aspect: req.query.aspect,
    }
  );
  if (!check.ok) {
    res.status(check.status).json({ error: check.error });
    return;
  }

  const uid = crypto.randomUUID();
  const inPath = path.join(os.tmpdir(), `tikclean_in_${uid}.mp4`);
  const outPath = path.join(os.tmpdir(), `tikclean_out_${uid}.${check.format}`);
  const abortController = new AbortController();

  const cleanupTempFiles = async () => {
    await Promise.allSettled([unlinkIfExists(inPath), unlinkIfExists(outPath)]);
  };

  res.on('close', () => {
    if (!res.writableFinished) {
      abortController.abort();
    }
  });

  try {
    await downloadUpstreamToFile(check.normalizedUrl, inPath, {
      externalSignal: abortController.signal,
    });

    if (abortController.signal.aborted) {
      await cleanupTempFiles();
      if (!res.writableEnded) {
        res.end();
      }
      return;
    }

    await runFfmpegTranscode({
      targetRes: check.targetRes,
      inPath,
      outPath,
      studioOptions: check.studioOptions,
      externalSignal: abortController.signal,
    });

    await unlinkIfExists(inPath);

    if (abortController.signal.aborted) {
      await cleanupTempFiles();
      if (!res.writableEnded) {
        res.end();
      }
      return;
    }

    const stat = await fsp.stat(outPath);

    res.status(200);
    res.setHeader('Content-Type', getContentTypeForFormat(check.format));
    res.setHeader('Content-Length', String(stat.size));
    res.setHeader('Content-Disposition', `attachment; filename="${check.filename}"`);
    res.setHeader('Cache-Control', 'no-store');

    const stream = fs.createReadStream(outPath);
    stream.on('close', () => {
      void cleanupTempFiles();
    });
    stream.on('error', () => {
      void cleanupTempFiles();
      if (!res.headersSent) {
        res.status(502).json({ error: 'Không thể gửi tệp video đã chuyển mã.' });
      } else {
        res.end();
      }
    });
    stream.pipe(res);
  } catch (error) {
    console.error('[TikClean] Direct transcode failed:', error);
    await cleanupTempFiles();
    if (!res.headersSent) {
      const message =
        error instanceof Error ? error.message : 'Lỗi xử lý độ phân giải video.';
      res.status(502).json({ error: message });
    }
  }
}

async function processSlideshowJob(
  job: TranscodeJob,
  slideUrls: string[],
  audioUrl: string | null,
  secondsPerSlide: number
): Promise<void> {
  const workDir = job.tempDir!;
  try {
    await fsp.mkdir(workDir, { recursive: true });
    job.status = 'downloading';
    job.stage = `Đang tải ${slideUrls.length} ảnh gốc từ TikTok CDN...`;
    job.progress = 5;

    const slideFiles: string[] = [];
    for (let i = 0; i < slideUrls.length; i++) {
      const slidePath = path.join(workDir, `slide_${String(i).padStart(3, '0')}.jpg`);
      await downloadUpstreamToFile(slideUrls[i], slidePath);
      slideFiles.push(slidePath);
      job.progress = Math.min(32, 5 + Math.round(((i + 1) / slideUrls.length) * 27));
    }

    let audioPath: string | null = null;
    if (audioUrl) {
      job.stage = 'Đang tải nhạc nền gốc...';
      audioPath = path.join(workDir, 'audio.mp3');
      try {
        await downloadUpstreamToFile(audioUrl, audioPath);
      } catch {
        audioPath = null;
      }
    }

    const listPath = path.join(workDir, 'slides.txt');
    const lines: string[] = [];
    for (const file of slideFiles) {
      const escaped = file.replace(/'/g, "'\\''");
      lines.push(`file '${escaped}'`);
      lines.push(`duration ${secondsPerSlide}`);
    }
    if (slideFiles.length > 0) {
      const lastEscaped = slideFiles[slideFiles.length - 1].replace(/'/g, "'\\''");
      lines.push(`file '${lastEscaped}'`);
    }
    await fsp.writeFile(listPath, `${lines.join('\n')}\n`, 'utf8');

    job.status = 'transcoding';
    job.stage = 'Đang ghép Slideshow & nhạc nền thành video MP4 1080p...';
    job.progress = 38;

    const totalExpectedSec = Math.max(1, slideFiles.length * secondsPerSlide);
    const ffmpegArgs: string[] = [
      '-y',
      '-f',
      'concat',
      '-safe',
      '0',
      '-i',
      listPath,
      ...(audioPath ? ['-i', audioPath] : []),
      '-vf',
      'scale=1080:1920:force_original_aspect_ratio=decrease:flags=lanczos,pad=1080:1920:(ow-iw)/2:(oh-ih)/2:color=#0b0f19,setsar=1,fps=30',
      '-c:v',
      'libx264',
      '-preset',
      'superfast',
      '-crf',
      '23',
      '-pix_fmt',
      'yuv420p',
      '-threads',
      '3',
      ...(audioPath
        ? ['-map', '0:v:0', '-map', '1:a:0?', '-c:a', 'aac', '-b:a', '128k', '-shortest']
        : ['-an']),
      '-movflags',
      '+faststart',
      job.outPath,
    ];

    await new Promise<void>((resolve, reject) => {
      const child = spawn(getFfmpegBinary(), ffmpegArgs, {
        stdio: ['ignore', 'ignore', 'pipe'],
      });
      let stderrTail = '';
      let settled = false;
      const killTimer = setTimeout(() => {
        if (!child.killed) child.kill('SIGKILL');
        if (!settled) {
          settled = true;
          reject(new Error('Quá thời gian ghép video Slideshow.'));
        }
      }, TRANSCODE_TIMEOUT_MS);

      child.stderr?.on('data', (chunk: Buffer) => {
        const text = chunk.toString('utf8');
        stderrTail = (stderrTail + text).slice(-1200);
        const currentSec = parseFfmpegTimeSeconds(text);
        if (currentSec !== null) {
          const ratio = Math.min(1, currentSec / totalExpectedSec);
          job.progress = Math.min(98, 38 + Math.round(ratio * 60));
        }
      });

      child.on('error', (err) => {
        if (settled) return;
        settled = true;
        clearTimeout(killTimer);
        reject(err);
      });

      child.on('close', (code) => {
        if (settled) return;
        settled = true;
        clearTimeout(killTimer);
        if (code === 0) {
          resolve();
        } else {
          const lastLine =
            stderrTail
              .trim()
              .split(/\r?\n/)
              .filter(Boolean)
              .pop() || `code ${code}`;
          reject(new Error(`Không thể ghép Slideshow thành MP4 (${lastLine}).`));
        }
      });
    });

    await removeDirIfExists(workDir);
    const stat = await fsp.stat(job.outPath);
    if (stat.size <= 0) {
      throw new Error('Tệp video Slideshow đầu ra bị rỗng.');
    }

    job.sizeBytes = stat.size;
    job.status = 'ready';
    job.stage = 'Hoàn tất ghép video Slideshow';
    job.progress = 100;
    scheduleJobExpiration(job);
  } catch (err) {
    console.error('[TikClean] Slideshow job failed:', err);
    await removeDirIfExists(workDir);
    await unlinkIfExists(job.outPath);
    job.status = 'error';
    job.stage = 'Thất bại';
    job.error =
      err instanceof Error ? err.message : 'Lỗi ghép ảnh Slideshow thành video MP4.';
    scheduleJobExpiration(job);
  }
}

export async function handleSlideshowStart(req: Request, res: Response): Promise<void> {
  if (!isFfmpegAvailable()) {
    res.status(501).json({
      error: 'Máy chủ hiện tại chưa cài đặt FFmpeg để ghép Slideshow thành MP4.',
    });
    return;
  }

  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const rawSlides = Array.isArray(body.slides) ? body.slides : [];
  if (rawSlides.length === 0 || rawSlides.length > MAX_SLIDESHOW_IMAGES) {
    res.status(400).json({
      error: `Slideshow cần từ 1 đến ${MAX_SLIDESHOW_IMAGES} ảnh hợp lệ.`,
    });
    return;
  }

  const slideUrls: string[] = [];
  for (const encoded of rawSlides) {
    if (typeof encoded !== 'string' || !encoded.trim()) {
      res.status(400).json({ error: 'Danh sách liên kết ảnh không hợp lệ.' });
      return;
    }
    let decoded = '';
    try {
      decoded = Buffer.from(encoded.trim(), 'base64url').toString('utf8');
    } catch {
      res.status(400).json({ error: 'Không thể giải mã liên kết ảnh.' });
      return;
    }
    const normalized = normalizeUpstreamMediaUrl(decoded);
    if (!normalized) {
      res.status(403).json({
        error: 'Ảnh Slideshow không thuộc máy chủ TikTok CDN được phép.',
      });
      return;
    }
    try {
      await assertSafeUpstreamUrl(normalized);
    } catch (err) {
      res.status(403).json({
        error: err instanceof Error ? err.message : 'Máy chủ ảnh không hợp lệ.',
      });
      return;
    }
    slideUrls.push(normalized);
  }

  let audioUrl: string | null = null;
  if (typeof body.audio === 'string' && body.audio.trim()) {
    try {
      const decodedAudio = Buffer.from(body.audio.trim(), 'base64url').toString('utf8');
      const normalizedAudio = normalizeUpstreamMediaUrl(decodedAudio);
      if (normalizedAudio) {
        await assertSafeUpstreamUrl(normalizedAudio);
        audioUrl = normalizedAudio;
      }
    } catch {
      res.status(403).json({ error: 'Liên kết nhạc nền không hợp lệ.' });
      return;
    }
  }

  const rawSec = Number(body.secondsPerSlide ?? 2.5);
  const secondsPerSlide = Number.isFinite(rawSec)
    ? Math.min(6, Math.max(1, Number(rawSec.toFixed(1))))
    : 2.5;
  const filename = sanitizeFilename(body.f, 'tikclean_slideshow.mp4');

  pruneOldTranscodeJobs();

  const cacheKey = `slideshow::${slideUrls.join('|')}::${audioUrl ?? ''}::${secondsPerSlide}`;
  for (const existing of transcodeJobs.values()) {
    if (existing.cacheKey === cacheKey && existing.status !== 'error') {
      if (existing.status === 'ready') {
        scheduleJobExpiration(existing);
      }
      res.status(202).json({
        jobId: existing.id,
        status: existing.status,
        stage: existing.stage,
        progress: existing.progress,
        sizeBytes: existing.sizeBytes,
        filename: existing.filename,
        statusUrl: `./api/transcode/status/${existing.id}`,
        fileUrl: `./api/transcode/file/${existing.id}?f=${encodeURIComponent(existing.filename)}`,
      });
      return;
    }
  }

  const jobId = crypto.randomUUID();
  const job: TranscodeJob = {
    id: jobId,
    cacheKey,
    targetRes: 1080,
    format: 'mp4',
    contentType: 'video/mp4',
    filename,
    status: 'queued',
    stage: 'Đang chuẩn bị ghép Slideshow...',
    progress: 2,
    sizeBytes: null,
    error: null,
    inPath: '',
    outPath: path.join(os.tmpdir(), `tikclean_slide_out_${jobId}.mp4`),
    tempDir: path.join(os.tmpdir(), `tikclean_slide_${jobId}`),
    createdAt: Date.now(),
    expiresAt: Date.now() + TRANSCODE_JOB_TTL_MS,
  };

  transcodeJobs.set(jobId, job);
  void processSlideshowJob(job, slideUrls, audioUrl, secondsPerSlide);

  res.status(202).json({
    jobId: job.id,
    status: job.status,
    stage: job.stage,
    progress: job.progress,
    sizeBytes: job.sizeBytes,
    filename: job.filename,
    statusUrl: `./api/transcode/status/${job.id}`,
    fileUrl: `./api/transcode/file/${job.id}?f=${encodeURIComponent(job.filename)}`,
  });
}


