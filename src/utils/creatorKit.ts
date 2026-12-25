import type { BatchItem, HistoryEntry, ResolvedVideo, TikTokStats } from '../types/tiktok';
import {
  detectAudioFormat,
  embedMp3Tags,
  isMp3Blob,
  MSG_AUDIO_M4A,
  MSG_AUDIO_TAGGED,
  MSG_AUDIO_UNKNOWN,
  replaceFilenameExtension,
  type AudioFormat,
  type EmbedMp3TagsInput,
  type EmbedMp3TagsResult,
} from './audioMetadata';
import { safeDate, validateTikTokUrl } from './tiktokUrl';

export {
  detectAudioFormat,
  embedMp3Tags,
  isMp3Blob,
  MSG_AUDIO_M4A,
  MSG_AUDIO_TAGGED,
  MSG_AUDIO_UNKNOWN,
  replaceFilenameExtension,
};
export type { AudioFormat, EmbedMp3TagsInput, EmbedMp3TagsResult };

export const COLLECTION_FOLDERS = [
  'Chưa phân loại',
  'Ý tưởng quay',
  'Nhạc hay',
  'Meme',
  'Học hỏi',
] as const;

export type CollectionFolder = (typeof COLLECTION_FOLDERS)[number];

export interface EngagementMetrics {
  totalInteractions: number;
  engagementRate: number;
  likeRate: number;
  commentRate: number;
  shareRate: number;
  tier: 'viral' | 'strong' | 'average' | 'low';
  tierLabel: string;
}

export function calculateEngagementMetrics(stats: TikTokStats): EngagementMetrics {
  const plays = Math.max(0, Number(stats.plays) || 0);
  const likes = Math.max(0, Number(stats.likes) || 0);
  const comments = Math.max(0, Number(stats.comments) || 0);
  const shares = Math.max(0, Number(stats.shares) || 0);
  const totalInteractions = likes + comments + shares;

  if (plays <= 0) {
    return {
      totalInteractions,
      engagementRate: 0,
      likeRate: 0,
      commentRate: 0,
      shareRate: 0,
      tier: 'low',
      tierLabel: 'Chưa đủ dữ liệu',
    };
  }

  const engagementRate = Number(((totalInteractions / plays) * 100).toFixed(2));
  const likeRate = Number(((likes / plays) * 100).toFixed(2));
  const commentRate = Number(((comments / plays) * 100).toFixed(2));
  const shareRate = Number(((shares / plays) * 100).toFixed(2));

  let tier: EngagementMetrics['tier'] = 'low';
  let tierLabel = 'Trung bình thấp';
  if (engagementRate >= 12) {
    tier = 'viral';
    tierLabel = 'Cực kỳ Viral';
  } else if (engagementRate >= 6) {
    tier = 'strong';
    tierLabel = 'Tương tác tốt';
  } else if (engagementRate >= 3) {
    tier = 'average';
    tierLabel = 'Ổn định';
  }

  return {
    totalInteractions,
    engagementRate,
    likeRate,
    commentRate,
    shareRate,
    tier,
    tierLabel,
  };
}

export function extractHashtags(text: string): string[] {
  if (!text) return [];
  const matches = text.match(/#[\p{L}\p{N}_]+/gu) || [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const tag of matches) {
    const key = tag.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(tag);
    }
  }
  return result;
}

export function extractMentions(text: string): string[] {
  if (!text) return [];
  const matches = text.match(/@[a-zA-Z0-9._]{2,30}/g) || [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const m of matches) {
    const key = m.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(m);
    }
  }
  return result;
}

// Chống spreadsheet formula injection cho ô chuỗi bắt đầu bằng =, +, -, @, \t, \r
// Ngoại trừ handle dạng @username (chỉ gồm chữ cái, số, dấu chấm, gạch dưới) để Excel không hiện thừa dấu '
// Số hữu hạn không bọc ngoặc kép để Excel/Google Sheets nhận diện là số; ô trống thay cho NaN/Infinity/null/undefined để tránh hiển thị sai.
const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;
const SAFE_HANDLE_RE = /^@[a-zA-Z0-9._]+$/;

export function sanitizeCsvCell(value: unknown): string {
  if (value === null || value === undefined) {
    return '';
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : '';
  }
  const raw = String(value);
  const shouldNeutralize = FORMULA_PREFIX_RE.test(raw) && !SAFE_HANDLE_RE.test(raw);
  const neutralized = shouldNeutralize ? `'${raw}` : raw;
  const escaped = neutralized.replace(/"/g, '""');
  return `"${escaped}"`;
}

export const METADATA_URL_EXPIRY_NOTE =
  'Lưu ý: Các URL tải video/nhạc/ảnh từ TikTok có thể hết hạn sau một khoảng thời gian.';

export interface VideoMetadataAudioInfo {
  format?: AudioFormat | null;
  tagged?: boolean;
}

export function buildVideoMetadataJson(
  video: ResolvedVideo,
  audioInfo?: VideoMetadataAudioInfo
): string {
  const stats: TikTokStats = video.stats || {
    plays: 0,
    likes: 0,
    comments: 0,
    shares: 0,
  };
  const metrics = calculateEngagementMetrics(stats);
  const hashtags = extractHashtags(video.title || '');
  const createdDate = safeDate(video.createdAt);

  const payload = {
    id: video.id,
    title: video.title,
    hashtags,
    author: {
      id: video.author.id,
      uniqueId: video.author.uniqueId,
      nickname: video.author.nickname,
      avatarUrl: video.author.avatarUrl,
    },
    stats,
    engagement: metrics,
    music: {
      title: video.musicTitle,
      author: video.musicAuthor,
    },
    audio: {
      format: audioInfo?.format ?? null,
      tagged: Boolean(audioInfo?.tagged),
      musicTitle: video.musicTitle || '',
      musicAuthor: video.musicAuthor || '',
    },
    duration: video.duration,
    isSlideshow: video.isSlideshow,
    region: video.region,
    createdAt: createdDate ? createdDate.toISOString() : '',
    sourceUrl: video.sourceUrl,
    downloadUrls: video.downloadUrls,
    imageUrls: video.imageUrls || [],
    note: METADATA_URL_EXPIRY_NOTE,
  };

  return JSON.stringify(payload, null, 2);
}

export function buildVideoMetadataCsv(video: ResolvedVideo): string {
  const stats: TikTokStats = video.stats || {
    plays: 0,
    likes: 0,
    comments: 0,
    shares: 0,
  };
  const metrics = calculateEngagementMetrics(stats);
  const hashtags = extractHashtags(video.title || '').join(' ');
  const createdDate = safeDate(video.createdAt);

  const header = [
    'ID',
    'Tiêu đề',
    'Hashtags',
    'Tác giả',
    'Handle',
    'Lượt xem',
    'Lượt thích',
    'Bình luận',
    'Chia sẻ',
    'Tỷ lệ tương tác (%)',
    'Nhạc nền',
    'Tác giả nhạc',
    'Thời lượng (s)',
    'Ngày đăng',
    'Liên kết gốc',
    'URL Video HD',
    'URL Video SD',
    'URL Nhạc',
    'URL Ảnh bìa',
    'Ghi chú',
  ];

  const row = [
    video.id,
    video.title || '',
    hashtags,
    video.author?.nickname || '',
    video.author?.uniqueId ? `@${video.author.uniqueId}` : '',
    stats.plays,
    stats.likes,
    stats.comments,
    stats.shares,
    metrics.engagementRate,
    video.musicTitle || '',
    video.musicAuthor || '',
    video.duration ?? 0,
    createdDate ? createdDate.toISOString() : '',
    video.sourceUrl || '',
    video.downloadUrls?.hd || '',
    video.downloadUrls?.sd || '',
    video.downloadUrls?.music || '',
    video.downloadUrls?.cover || '',
    METADATA_URL_EXPIRY_NOTE,
  ];

  const csvLines = [header, row].map((r) => r.map((cell) => sanitizeCsvCell(cell)).join(','));
  return `\uFEFF${csvLines.join('\r\n')}\r\n`;
}

export function buildBatchCsv(items: BatchItem[]): string {
  const header = [
    'STT',
    'Trạng thái',
    'Tác giả',
    'Handle',
    'Tiêu đề',
    'Hashtags',
    'Lượt xem',
    'Lượt thích',
    'Bình luận',
    'Chia sẻ',
    'Tỷ lệ tương tác (%)',
    'Thời lượng (s)',
    'Âm thanh',
    'Liên kết gốc',
  ];

  const rows = items.map((item, idx) => {
    const v = item.video;
    if (!v) {
      return [
        idx + 1,
        item.status === 'error' ? `Lỗi: ${item.error || ''}` : item.status,
        '',
        '',
        '',
        '',
        0,
        0,
        0,
        0,
        0,
        0,
        '',
        item.inputUrl,
      ];
    }
    const metrics = calculateEngagementMetrics(v.stats);
    const hashtags = extractHashtags(v.title).join(' ');
    return [
      idx + 1,
      'Thành công',
      v.author.nickname,
      `@${v.author.uniqueId}`,
      v.title,
      hashtags,
      v.stats.plays,
      v.stats.likes,
      v.stats.comments,
      v.stats.shares,
      metrics.engagementRate,
      v.duration,
      v.musicTitle,
      v.sourceUrl,
    ];
  });

  const csvLines = [header, ...rows].map((row) =>
    row.map((cell) => sanitizeCsvCell(cell)).join(',')
  );
  return `\uFEFF${csvLines.join('\r\n')}\r\n`;
}

export function buildHistoryCsv(entries: HistoryEntry[]): string {
  const header = [
    'STT',
    'Thư mục',
    'Tác giả',
    'Handle',
    'Tiêu đề',
    'Hashtags',
    'Lượt xem',
    'Lượt thích',
    'Tỷ lệ tương tác (%)',
    'Loại',
    'Thời lượng (s)',
    'Ngày lưu',
    'Liên kết gốc',
  ];

  const rows = entries.map((entry, idx) => {
    const stats: TikTokStats = entry.stats || {
      plays: 0,
      likes: 0,
      comments: 0,
      shares: 0,
    };
    const metrics = calculateEngagementMetrics(stats);
    return [
      idx + 1,
      entry.folder || 'Chưa phân loại',
      entry.authorNickname,
      `@${entry.authorHandle}`,
      entry.title,
      extractHashtags(entry.title).join(' '),
      stats.plays,
      stats.likes,
      metrics.engagementRate,
      entry.isSlideshow ? 'Slideshow' : 'Video',
      entry.duration,
      safeDate(entry.savedAt)?.toISOString() ?? '',
      entry.sourceUrl,
    ];
  });

  const csvLines = [header, ...rows].map((row) =>
    row.map((cell) => sanitizeCsvCell(cell)).join(',')
  );
  return `\uFEFF${csvLines.join('\r\n')}\r\n`;
}

export function extractShareTargetUrl(search: string): string | null {
  if (!search) return null;
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const candidates = [params.get('url'), params.get('text'), params.get('title')].filter(
    (v): v is string => Boolean(v && v.trim())
  );

  for (const candidate of candidates) {
    const check = validateTikTokUrl(candidate);
    if (check.valid) {
      return check.normalizedUrl;
    }
  }
  return null;
}

export function triggerTextFileDownload(
  content: string,
  filename: string,
  mimeType = 'text/plain;charset=utf-8'
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function triggerJsonFileDownload(content: string, filename: string): void {
  triggerTextFileDownload(content, filename, 'application/json;charset=utf-8');
}
