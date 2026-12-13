import type { HistoryEntry } from '../types/tiktok.ts';

const ALLOWED_TIKTOK_HOSTS = new Set([
  'tiktok.com',
  'www.tiktok.com',
  'm.tiktok.com',
  'vt.tiktok.com',
  'vm.tiktok.com',
  'vn.tiktok.com',
  't.tiktok.com',
]);

export const SAMPLE_TIKTOK_LINKS = [
  {
    label: 'Video HD mẫu #1',
    url: 'https://www.tiktok.com/@tiktok/video/7106594312292453675',
  },
  {
    label: 'Video ảo thuật mẫu #2',
    url: 'https://www.tiktok.com/@zachking/video/6768504823336815877',
  },
];

/**
 * Extracts the first plausible http(s) URL from pasted TikTok share text
 * (users frequently paste text like "Xem ngay! https://vt.tiktok.com/ZS... #fyp").
 */
export function extractUrlFromText(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return '';
  }

  const urlMatch = trimmed.match(/https?:\/\/[^\s<>"'`]+/i);
  if (urlMatch) {
    return urlMatch[0].replace(/[),.;!?]+$/, '');
  }

  if (/^(?:www\.|m\.|vt\.|vm\.|vn\.)?tiktok\.com\//i.test(trimmed)) {
    return `https://${trimmed}`;
  }

  return trimmed;
}

export function isAllowedTikTokHost(hostname: string): boolean {
  const lower = hostname.toLowerCase().replace(/\.$/, '');
  if (ALLOWED_TIKTOK_HOSTS.has(lower)) {
    return true;
  }
  return lower.endsWith('.tiktok.com');
}

export interface UrlValidationResult {
  valid: boolean;
  normalizedUrl: string;
  error?: string;
}

export function validateTikTokUrl(rawInput: string): UrlValidationResult {
  const candidate = extractUrlFromText(rawInput);
  if (!candidate) {
    return {
      valid: false,
      normalizedUrl: '',
      error: 'Vui lòng dán liên kết video TikTok.',
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return {
      valid: false,
      normalizedUrl: '',
      error: 'Liên kết không đúng định dạng URL. Ví dụ: https://www.tiktok.com/@user/video/...',
    };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return {
      valid: false,
      normalizedUrl: '',
      error: 'Chỉ hỗ trợ liên kết HTTP hoặc HTTPS từ TikTok.',
    };
  }

  if (parsed.username || parsed.password) {
    return {
      valid: false,
      normalizedUrl: '',
      error: 'Liên kết chứa thông tin không hợp lệ.',
    };
  }

  if (!isAllowedTikTokHost(parsed.hostname)) {
    return {
      valid: false,
      normalizedUrl: '',
      error: 'Tên miền không phải TikTok. Vui lòng dùng link tiktok.com, vt.tiktok.com hoặc vm.tiktok.com.',
    };
  }

  const path = parsed.pathname;
  if (!path || path === '/') {
    return {
      valid: false,
      normalizedUrl: '',
      error: 'Liên kết chưa trỏ tới video cụ thể. Hãy sao chép link của một video TikTok.',
    };
  }

  // Strip noisy tracking query parameters while keeping essential path
  const cleanUrl = `https://${parsed.hostname.toLowerCase()}${parsed.pathname}`;
  return {
    valid: true,
    normalizedUrl: cleanUrl,
  };
}

export function parseBatchInput(rawText: string, maxItems = 5): {
  urls: string[];
  invalidLines: string[];
  truncatedCount: number;
} {
  const lines = rawText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const uniqueUrls: string[] = [];
  const seen = new Set<string>();
  const invalidLines: string[] = [];

  for (const line of lines) {
    const check = validateTikTokUrl(line);
    if (!check.valid) {
      invalidLines.push(line);
      continue;
    }
    if (!seen.has(check.normalizedUrl)) {
      seen.add(check.normalizedUrl);
      uniqueUrls.push(check.normalizedUrl);
    }
  }

  const truncatedCount = Math.max(0, uniqueUrls.length - maxItems);
  return {
    urls: uniqueUrls.slice(0, maxItems),
    invalidLines,
    truncatedCount,
  };
}

export function formatFileSize(bytes: number | null | undefined): string {
  if (bytes == null || !Number.isFinite(bytes) || bytes <= 0) {
    return 'Không rõ';
  }
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  const kb = bytes / 1024;
  if (kb < 1024) {
    return `${kb.toFixed(1)} KB`;
  }
  const mb = kb / 1024;
  return `${mb.toFixed(2)} MB`;
}

export function formatDuration(seconds: number | null | undefined): string {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0) {
    return '00:00';
  }
  const total = Math.round(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatCompactNumber(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value) || value < 0) {
    return '0';
  }
  if (value >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  }
  if (value >= 1_000) {
    return `${(value / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  }
  return String(Math.round(value));
}

export function buildDownloadFilename(
  authorHandle: string,
  videoId: string,
  suffix: string,
  extension: 'mp4' | 'mp3' | 'jpg' | 'webp' | 'gif' | 'png' | 'zip' | 'srt'
): string {
  const safeHandle = (authorHandle || 'tiktok')
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32) || 'tiktok';
  const safeId = (videoId || 'video')
    .replace(/[^a-zA-Z0-9_-]+/g, '')
    .slice(0, 32) || 'video';
  const safeSuffix = suffix.replace(/[^a-z0-9_-]+/gi, '');
  return `tikclean_${safeHandle}_${safeId}_${safeSuffix}.${extension}`;
}

export function resolveClientApiPath(
  rawUrl: string,
  currentPathname?: string,
  apiBaseUrl?: string
): string {
  if (!rawUrl || /^https?:\/\//i.test(rawUrl) || rawUrl.startsWith('/')) {
    return rawUrl;
  }
  const pathname =
    currentPathname ??
    (typeof window !== 'undefined' ? window.location.pathname : '/');
  if (rawUrl.startsWith('./') && /^\/proxy\/[^/]+$/i.test(pathname)) {
    return `${pathname}/${rawUrl.slice(2)}`;
  }
  const baseUrl = apiBaseUrl?.trim().replace(/\/+$/, '');
  if (baseUrl && (rawUrl.startsWith('./api/') || rawUrl.startsWith('api/'))) {
    return new URL(rawUrl.replace(/^\.\//, ''), `${baseUrl}/`).toString();
  }
  return rawUrl;
}

export function extractFilenameFromDownloadUrl(rawUrl: string): string {
  try {
    const qIndex = rawUrl.indexOf('?');
    if (qIndex === -1) return '';
    const params = new URLSearchParams(rawUrl.slice(qIndex + 1));
    return params.get('f') || '';
  } catch {
    return '';
  }
}

export function upsertHistoryEntry(
  existing: HistoryEntry[],
  entry: HistoryEntry,
  maxEntries = 30
): HistoryEntry[] {
  const filtered = existing.filter((item) => item.videoId !== entry.videoId);
  return [entry, ...filtered].slice(0, maxEntries);
}

export function filterHistoryEntries(
  entries: HistoryEntry[],
  query: string
): HistoryEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) {
    return entries;
  }
  return entries.filter(
    (item) =>
      item.title.toLowerCase().includes(q) ||
      item.authorHandle.toLowerCase().includes(q) ||
      item.authorNickname.toLowerCase().includes(q) ||
      item.videoId.toLowerCase().includes(q)
  );
}
