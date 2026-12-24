import type { HistoryEntry, ResolvedVideo } from '../types/tiktok.ts';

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

export const FILENAME_TEMPLATES = [
  { id: 'default', label: 'Mặc định (tikclean_author_id)' },
  { id: '{author}_{date}_{id}', label: '{author}_{date}_{id}' },
  { id: '{nickname}_{datetime}_{id}', label: '{nickname}_{datetime}_{id}' },
  { id: '{title}_{author}', label: '{title}_{author}' },
] as const;

export function toSafeSlug(input: string, maxLen = 64): string {
  if (!input) return '';
  const stripped = String(input)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (!stripped) return '';
  const limit = Number.isFinite(maxLen) && maxLen > 0 ? Math.floor(maxLen) : 64;
  return stripped.slice(0, limit).replace(/^_+|_+$/g, '');
}

export function safeDate(ts: number | string | Date | null | undefined): Date | null {
  if (ts === null || ts === undefined || ts === '') return null;
  if (ts instanceof Date) {
    return Number.isNaN(ts.getTime()) ? null : ts;
  }
  if (typeof ts === 'number') {
    if (!Number.isFinite(ts)) return null;
    // TikTok createdAt dùng Unix seconds (~1e9), trong khi JS timestamp dùng milliseconds (~1e12)
    const ms = Math.abs(ts) < 1e12 ? ts * 1000 : ts;
    const d = new Date(ms);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const parsed = new Date(ts);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function formatDateForFilename(
  ts: number | string | Date | null | undefined
): string {
  const d = safeDate(ts);
  if (!d) return '';
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function formatTimeForFilename(
  ts: number | string | Date | null | undefined
): string {
  const d = safeDate(ts);
  if (!d) return '';
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${hh}-${mi}-${ss}`;
}

export function buildDownloadFilename(
  authorHandle: string,
  videoId: string,
  suffix: string,
  extension: 'mp4' | 'mp3' | 'jpg' | 'webp' | 'gif' | 'png' | 'zip' | 'srt' | 'json' | 'csv'
): string {
  const safeHandle = toSafeSlug(authorHandle || '', 32).toLowerCase() || 'tiktok';
  const safeId = (videoId || 'video')
    .replace(/[^a-zA-Z0-9_-]+/g, '')
    .slice(0, 32) || 'video';
  const safeSuffix = toSafeSlug(suffix || '', 32);
  const base = ['tikclean', safeHandle, safeId, safeSuffix].filter(Boolean).join('_');
  return `${base}.${extension}`;
}

export interface FilenameTemplateOptions {
  template?: string;
  suffix?: string;
  extension: 'mp4' | 'mp3' | 'jpg' | 'webp' | 'gif' | 'png' | 'zip' | 'srt' | 'json' | 'csv';
}

export function buildFilenameFromTemplate(
  video: Partial<ResolvedVideo> & {
    id?: string;
    title?: string;
    createdAt?: number;
    author?: Partial<ResolvedVideo['author']>;
  },
  options: FilenameTemplateOptions
): string {
  const template = (options.template || 'default').trim() || 'default';
  const safeSuffix = toSafeSlug(options.suffix || '', 32);
  const ext = options.extension;

  if (template === 'default') {
    return buildDownloadFilename(
      video.author?.uniqueId || 'tiktok',
      video.id || 'video',
      safeSuffix,
      ext
    );
  }

  const author = toSafeSlug(video.author?.uniqueId || '', 32).toLowerCase() || 'tiktok';
  const nickname = toSafeSlug(video.author?.nickname || '', 36) || author;
  const id = toSafeSlug(video.id || '', 32) || 'video';
  const title = toSafeSlug(video.title || '', 60) || 'video';
  const dateStr = formatDateForFilename(video.createdAt);
  const timeStr = formatTimeForFilename(video.createdAt);
  const datetimeStr = [dateStr, timeStr].filter(Boolean).join('_');
  const region = toSafeSlug(video.region || '', 16);

  const replacements: Array<[string, string]> = [
    ['{author}', author],
    ['{nickname}', nickname],
    ['{id}', id],
    ['{title}', title],
    ['{datetime}', datetimeStr],
    ['{date}', dateStr],
    ['{time}', timeStr],
    ['{region}', region],
  ];

  // Thay mọi lần xuất hiện bằng split/join; mỗi giá trị đã được làm sạch riêng ở trên
  let rendered = template;
  for (const [token, value] of replacements) {
    rendered = rendered.split(token).join(value);
  }

  // Loại bỏ dấu '_' rỗng khi date/time bị thiếu (createdAt undefined) và ghép suffix an toàn
  const normalizedBase = rendered
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
  const stem = [normalizedBase || `tikclean_${author}_${id}`, safeSuffix]
    .filter(Boolean)
    .join('_');
  return `${stem}.${ext}`;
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
