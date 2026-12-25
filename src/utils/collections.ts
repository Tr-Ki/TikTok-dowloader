import type { HistoryEntry, ResolvedVideo, TikTokStats } from '../types/tiktok';
import {
  buildHistoryCsv,
  calculateEngagementMetrics,
  COLLECTION_FOLDERS,
} from './creatorKit';
import { formatCompactNumber, safeDate } from './tiktokUrl';

export const COLLECTIONS_STORAGE_KEY = 'tikclean.collections.v1';
export const COLLECTIONS_SCHEMA_VERSION = 1 as const;
export const DEFAULT_COLLECTION_FOLDER = COLLECTION_FOLDERS[0]; // 'Chưa phân loại'

export const MAX_COLLECTION_ITEMS = 500;
export const MAX_COLLECTION_FOLDERS = 20;
export const MAX_FOLDER_NAME_LENGTH = 40;
export const MAX_TAG_LENGTH = 30;
export const MAX_TAGS_PER_ITEM = 10;

export const STAT_UNKNOWN_LABEL = 'Không rõ';

export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface CollectionItemStats {
  plays: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
}

/**
 * Dữ liệu một mục trong bộ sưu tập (chỉ whitelist metadata công khai).
 * KHÔNG lưu downloadUrls, streamUrl, wmStreamUrl, coverUrl, avatarUrl, imageUrls,
 * hay slideDownloadUrls vì các URL CDN của TikTok sẽ hết hạn sau một thời gian.
 */
export interface CollectionItem {
  id: string;
  sourceUrl: string;
  title: string;
  isSlideshow: boolean;
  duration: number;
  authorId: string;
  authorHandle: string;
  authorNickname: string;
  stats: CollectionItemStats;
  musicTitle: string;
  musicAuthor: string;
  createdAt: number | null;
  savedAt: string;
  folder: string;
  tags: string[];
}

export interface CollectionsState {
  version: typeof COLLECTIONS_SCHEMA_VERSION;
  folders: string[];
  items: CollectionItem[];
}

export interface CollectionsLoadResult {
  state: CollectionsState;
  corrupted: boolean;
  skippedCount: number;
  storageUnavailable: boolean;
  error?: string;
}

export interface CollectionsMutationResult {
  ok: boolean;
  state: CollectionsState;
  error?: string;
  updatedExisting?: boolean;
}

export interface CollectionsSaveResult {
  ok: boolean;
  storageUnavailable?: boolean;
  error?: string;
}

export interface VideoStatsDisplay {
  plays: string;
  likes: string;
  comments: string;
  shares: string;
  engagementRate: string;
  tierLabel: string;
}

function isValidStatNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

export function toNullableStat(value: unknown): number | null {
  return isValidStatNumber(value) ? value : null;
}

export function formatStatValue(value: unknown): string {
  if (!isValidStatNumber(value)) {
    return STAT_UNKNOWN_LABEL;
  }
  return formatCompactNumber(value);
}

export function buildVideoStatsDisplay(
  stats?: Partial<Record<keyof TikTokStats, number | null | undefined>> | null
): VideoStatsDisplay {
  const playsVal = toNullableStat(stats?.plays);
  const likesVal = toNullableStat(stats?.likes);
  const commentsVal = toNullableStat(stats?.comments);
  const sharesVal = toNullableStat(stats?.shares);

  const plays = formatStatValue(playsVal);
  const likes = formatStatValue(likesVal);
  const comments = formatStatValue(commentsVal);
  const shares = formatStatValue(sharesVal);

  const hasAnyInteraction =
    likesVal !== null || commentsVal !== null || sharesVal !== null;

  if (playsVal === null || (!hasAnyInteraction && playsVal > 0)) {
    return {
      plays,
      likes,
      comments,
      shares,
      engagementRate: STAT_UNKNOWN_LABEL,
      tierLabel: 'Chưa đủ dữ liệu',
    };
  }

  const metrics = calculateEngagementMetrics({
    plays: playsVal,
    likes: likesVal ?? 0,
    comments: commentsVal ?? 0,
    shares: sharesVal ?? 0,
  });

  return {
    plays,
    likes,
    comments,
    shares,
    engagementRate: playsVal === 0 ? '0%' : `${metrics.engagementRate}%`,
    tierLabel: metrics.tierLabel,
  };
}

export function normalizeSearchText(input: string): string {
  if (!input) return '';
  return String(input)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .trim();
}

export function normalizeFolderName(raw: string): {
  valid: boolean;
  name: string;
  error?: string;
} {
  const name = typeof raw === 'string' ? raw.trim() : '';
  if (!name) {
    return { valid: false, name: '', error: 'Tên thư mục không được để trống.' };
  }
  if (name.length > MAX_FOLDER_NAME_LENGTH) {
    return {
      valid: false,
      name: '',
      error: `Tên thư mục tối đa ${MAX_FOLDER_NAME_LENGTH} ký tự.`,
    };
  }
  return { valid: true, name };
}

export function normalizeTag(raw: string): {
  valid: boolean;
  tag: string;
  error?: string;
} {
  const cleaned = (typeof raw === 'string' ? raw : '')
    .trim()
    .replace(/^#+/, '')
    .trim()
    .toLowerCase();

  if (!cleaned) {
    return { valid: false, tag: '', error: 'Thẻ không được để trống.' };
  }
  if (cleaned.length > MAX_TAG_LENGTH) {
    return {
      valid: false,
      tag: '',
      error: `Mỗi thẻ tối đa ${MAX_TAG_LENGTH} ký tự.`,
    };
  }
  return { valid: true, tag: cleaned };
}

function sanitizeTagsList(rawTags: unknown): string[] {
  if (!Array.isArray(rawTags)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const entry of rawTags) {
    if (typeof entry !== 'string') continue;
    const normalized = normalizeTag(entry);
    if (!normalized.valid) continue;
    if (!seen.has(normalized.tag)) {
      seen.add(normalized.tag);
      result.push(normalized.tag);
      if (result.length >= MAX_TAGS_PER_ITEM) break;
    }
  }
  return result;
}

export function createEmptyCollectionsState(): CollectionsState {
  return {
    version: COLLECTIONS_SCHEMA_VERSION,
    folders: [...COLLECTION_FOLDERS],
    items: [],
  };
}

function resolveDefaultStorage(
  storage?: KeyValueStorage | null
): { storage: KeyValueStorage | null; unavailable: boolean } {
  if (storage !== undefined) {
    return { storage, unavailable: storage === null };
  }
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return { storage: window.localStorage, unavailable: false };
    }
  } catch {
    return { storage: null, unavailable: true };
  }
  return { storage: null, unavailable: true };
}

function sanitizeFolderList(rawFolders: unknown): string[] {
  const seen = new Set<string>();
  const folders: string[] = [];

  const pushUnique = (candidate: string) => {
    const check = normalizeFolderName(candidate);
    if (!check.valid) return;
    const key = check.name.toLowerCase();
    if (!seen.has(key) && folders.length < MAX_COLLECTION_FOLDERS) {
      seen.add(key);
      folders.push(check.name);
    }
  };

  // Luôn đảm bảo thư mục mặc định 'Chưa phân loại' đứng đầu
  pushUnique(DEFAULT_COLLECTION_FOLDER);

  if (Array.isArray(rawFolders)) {
    for (const f of rawFolders) {
      if (typeof f === 'string') {
        pushUnique(f);
      }
    }
  } else {
    for (const f of COLLECTION_FOLDERS) {
      pushUnique(f);
    }
  }

  return folders;
}

function parseCollectionItem(
  raw: unknown,
  validFolders: Set<string>
): CollectionItem | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  const id = typeof obj.id === 'string' ? obj.id.trim() : '';
  const sourceUrl = typeof obj.sourceUrl === 'string' ? obj.sourceUrl.trim() : '';
  const title = typeof obj.title === 'string' ? obj.title : null;
  const authorHandle =
    typeof obj.authorHandle === 'string' ? obj.authorHandle.trim() : null;
  const savedAtRaw = typeof obj.savedAt === 'string' ? obj.savedAt.trim() : '';
  const parsedSavedDate = safeDate(savedAtRaw);

  if (!id || !sourceUrl || title === null || authorHandle === null || !parsedSavedDate) {
    return null;
  }

  const rawStats =
    obj.stats && typeof obj.stats === 'object' && !Array.isArray(obj.stats)
      ? (obj.stats as Record<string, unknown>)
      : {};

  const folderCandidate =
    typeof obj.folder === 'string' ? obj.folder.trim() : DEFAULT_COLLECTION_FOLDER;
  const folder = validFolders.has(folderCandidate)
    ? folderCandidate
    : DEFAULT_COLLECTION_FOLDER;

  const duration =
    typeof obj.duration === 'number' && Number.isFinite(obj.duration) && obj.duration >= 0
      ? obj.duration
      : 0;

  const createdAt =
    typeof obj.createdAt === 'number' && Number.isFinite(obj.createdAt)
      ? obj.createdAt
      : null;

  // Chỉ giữ đúng các trường trong whitelist, loại bỏ mọi URL hết hạn nếu dữ liệu cũ có lẫn
  return {
    id,
    sourceUrl,
    title,
    isSlideshow: Boolean(obj.isSlideshow),
    duration,
    authorId: typeof obj.authorId === 'string' ? obj.authorId : '',
    authorHandle,
    authorNickname:
      typeof obj.authorNickname === 'string' && obj.authorNickname
        ? obj.authorNickname
        : authorHandle,
    stats: {
      plays: toNullableStat(rawStats.plays),
      likes: toNullableStat(rawStats.likes),
      comments: toNullableStat(rawStats.comments),
      shares: toNullableStat(rawStats.shares),
    },
    musicTitle: typeof obj.musicTitle === 'string' ? obj.musicTitle : '',
    musicAuthor: typeof obj.musicAuthor === 'string' ? obj.musicAuthor : '',
    createdAt,
    savedAt: parsedSavedDate.toISOString(),
    folder,
    tags: sanitizeTagsList(obj.tags),
  };
}

/**
 * Hàm migrate & validate schema dữ liệu bộ sưu tập.
 * Hiện hỗ trợ version 1; khi nâng schema lên v2+ sẽ bổ sung nhánh chuyển đổi tại đây.
 */
export function migrateCollectionsPayload(raw: unknown): {
  state: CollectionsState;
  corrupted: boolean;
  skippedCount: number;
  error?: string;
} {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      state: createEmptyCollectionsState(),
      corrupted: true,
      skippedCount: 0,
      error: 'Dữ liệu bộ sưu tập trong trình duyệt bị hỏng (không phải đối tượng hợp lệ).',
    };
  }

  const record = raw as Record<string, unknown>;
  const version = record.version;

  if (version !== COLLECTIONS_SCHEMA_VERSION) {
    return {
      state: createEmptyCollectionsState(),
      corrupted: true,
      skippedCount: 0,
      error: `Phiên bản dữ liệu bộ sưu tập không được hỗ trợ (version: ${String(version)}).`,
    };
  }

  if (!Array.isArray(record.items)) {
    return {
      state: createEmptyCollectionsState(),
      corrupted: true,
      skippedCount: 0,
      error: 'Danh sách mục trong bộ sưu tập bị hỏng.',
    };
  }

  const folders = sanitizeFolderList(record.folders);
  const validFolderSet = new Set(folders);
  const seenIds = new Set<string>();
  const items: CollectionItem[] = [];
  let skippedCount = 0;

  for (const rawItem of record.items) {
    if (items.length >= MAX_COLLECTION_ITEMS) {
      skippedCount += 1;
      continue;
    }
    const parsed = parseCollectionItem(rawItem, validFolderSet);
    if (!parsed || seenIds.has(parsed.id)) {
      skippedCount += 1;
      continue;
    }
    seenIds.add(parsed.id);
    items.push(parsed);
  }

  return {
    state: {
      version: COLLECTIONS_SCHEMA_VERSION,
      folders,
      items,
    },
    corrupted: false,
    skippedCount,
  };
}

export function loadCollections(
  storage?: KeyValueStorage | null
): CollectionsLoadResult {
  const resolved = resolveDefaultStorage(storage);
  if (resolved.unavailable || !resolved.storage) {
    return {
      state: createEmptyCollectionsState(),
      corrupted: false,
      skippedCount: 0,
      storageUnavailable: true,
      error: 'Trình duyệt đang chặn hoặc không hỗ trợ localStorage. Bộ sưu tập sẽ không được lưu sau khi tải lại trang.',
    };
  }

  let rawText: string | null = null;
  try {
    rawText = resolved.storage.getItem(COLLECTIONS_STORAGE_KEY);
  } catch {
    return {
      state: createEmptyCollectionsState(),
      corrupted: false,
      skippedCount: 0,
      storageUnavailable: true,
      error: 'Không thể đọc bộ sưu tập từ localStorage (có thể đang ở chế độ riêng tư).',
    };
  }

  if (!rawText) {
    return {
      state: createEmptyCollectionsState(),
      corrupted: false,
      skippedCount: 0,
      storageUnavailable: false,
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return {
      state: createEmptyCollectionsState(),
      corrupted: true,
      skippedCount: 0,
      storageUnavailable: false,
      error: 'Dữ liệu bộ sưu tập trong localStorage bị lỗi JSON. Bạn có thể đặt lại bộ sưu tập để tiếp tục.',
    };
  }

  const migrated = migrateCollectionsPayload(parsed);
  return {
    ...migrated,
    storageUnavailable: false,
  };
}

export function saveCollections(
  state: CollectionsState,
  storage?: KeyValueStorage | null
): CollectionsSaveResult {
  const resolved = resolveDefaultStorage(storage);
  if (resolved.unavailable || !resolved.storage) {
    return {
      ok: false,
      storageUnavailable: true,
      error: 'Không thể lưu bộ sưu tập vì localStorage không khả dụng.',
    };
  }

  try {
    resolved.storage.setItem(COLLECTIONS_STORAGE_KEY, JSON.stringify(state));
    return { ok: true };
  } catch {
    return {
      ok: false,
      storageUnavailable: true,
      error: 'Không thể lưu bộ sưu tập vào trình duyệt (bộ nhớ localStorage đã đầy hoặc bị chặn).',
    };
  }
}

export function resetCollections(
  storage?: KeyValueStorage | null
): { state: CollectionsState; ok: boolean; error?: string } {
  const empty = createEmptyCollectionsState();
  const resolved = resolveDefaultStorage(storage);
  if (resolved.unavailable || !resolved.storage) {
    return {
      state: empty,
      ok: false,
      error: 'localStorage không khả dụng, đã đặt lại dữ liệu tạm trong phiên hiện tại.',
    };
  }
  try {
    resolved.storage.removeItem(COLLECTIONS_STORAGE_KEY);
    return { state: empty, ok: true };
  } catch {
    return {
      state: empty,
      ok: false,
      error: 'Không thể xóa dữ liệu cũ trong localStorage.',
    };
  }
}

/**
 * Tạo CollectionItem chỉ gồm các trường whitelist từ ResolvedVideo.
 * KHÔNG lưu downloadUrls, streamUrl, wmStreamUrl, coverUrl, avatarUrl, imageUrls,
 * slideDownloadUrls vì các đường dẫn này có thời hạn và sẽ hết hạn.
 */
export function buildCollectionItemFromVideo(
  video: ResolvedVideo,
  folder: string = DEFAULT_COLLECTION_FOLDER,
  existing?: CollectionItem
): CollectionItem {
  const nowIso = new Date().toISOString();
  return {
    id: video.id,
    sourceUrl: video.sourceUrl,
    title: video.title || '',
    isSlideshow: Boolean(video.isSlideshow),
    duration:
      typeof video.duration === 'number' && Number.isFinite(video.duration) && video.duration >= 0
        ? video.duration
        : 0,
    authorId: video.author?.id || '',
    authorHandle: video.author?.uniqueId || '',
    authorNickname: video.author?.nickname || video.author?.uniqueId || '',
    stats: {
      plays: toNullableStat(video.stats?.plays),
      likes: toNullableStat(video.stats?.likes),
      comments: toNullableStat(video.stats?.comments),
      shares: toNullableStat(video.stats?.shares),
    },
    musicTitle: video.musicTitle || '',
    musicAuthor: video.musicAuthor || '',
    createdAt:
      typeof video.createdAt === 'number' && Number.isFinite(video.createdAt)
        ? video.createdAt
        : null,
    savedAt: existing?.savedAt || nowIso,
    folder: existing ? existing.folder : folder,
    tags: existing ? [...existing.tags] : [],
  };
}

export function saveVideoToCollection(
  state: CollectionsState,
  video: ResolvedVideo,
  folder?: string
): CollectionsMutationResult {
  const existingIndex = state.items.findIndex((item) => item.id === video.id);

  if (existingIndex !== -1) {
    const existing = state.items[existingIndex];
    const updatedItem = buildCollectionItemFromVideo(video, existing.folder, existing);
    const nextItems = [...state.items];
    nextItems[existingIndex] = updatedItem;
    return {
      ok: true,
      updatedExisting: true,
      state: {
        ...state,
        items: nextItems,
      },
    };
  }

  if (state.items.length >= MAX_COLLECTION_ITEMS) {
    return {
      ok: false,
      state,
      error: `Bộ sưu tập đã đạt giới hạn tối đa ${MAX_COLLECTION_ITEMS} mục. Vui lòng xóa bớt mục cũ trước khi lưu thêm.`,
    };
  }

  const targetFolder =
    folder && state.folders.includes(folder) ? folder : DEFAULT_COLLECTION_FOLDER;
  const newItem = buildCollectionItemFromVideo(video, targetFolder);

  return {
    ok: true,
    updatedExisting: false,
    state: {
      ...state,
      items: [newItem, ...state.items],
    },
  };
}

export function removeCollectionItem(
  state: CollectionsState,
  itemId: string
): CollectionsMutationResult {
  const nextItems = state.items.filter((item) => item.id !== itemId);
  return {
    ok: true,
    state: {
      ...state,
      items: nextItems,
    },
  };
}

export function moveCollectionItemFolder(
  state: CollectionsState,
  itemId: string,
  targetFolder: string
): CollectionsMutationResult {
  if (!state.folders.includes(targetFolder)) {
    return {
      ok: false,
      state,
      error: 'Thư mục đích không tồn tại.',
    };
  }
  const found = state.items.some((item) => item.id === itemId);
  if (!found) {
    return {
      ok: false,
      state,
      error: 'Không tìm thấy mục cần đổi thư mục.',
    };
  }
  return {
    ok: true,
    state: {
      ...state,
      items: state.items.map((item) =>
        item.id === itemId ? { ...item, folder: targetFolder } : item
      ),
    },
  };
}

export function addCollectionItemTag(
  state: CollectionsState,
  itemId: string,
  rawTag: string
): CollectionsMutationResult {
  const normalized = normalizeTag(rawTag);
  if (!normalized.valid) {
    return { ok: false, state, error: normalized.error };
  }

  const target = state.items.find((item) => item.id === itemId);
  if (!target) {
    return { ok: false, state, error: 'Không tìm thấy mục cần gắn thẻ.' };
  }

  if (target.tags.includes(normalized.tag)) {
    return { ok: true, state };
  }

  if (target.tags.length >= MAX_TAGS_PER_ITEM) {
    return {
      ok: false,
      state,
      error: `Mỗi mục chỉ được gắn tối đa ${MAX_TAGS_PER_ITEM} thẻ.`,
    };
  }

  return {
    ok: true,
    state: {
      ...state,
      items: state.items.map((item) =>
        item.id === itemId
          ? { ...item, tags: [...item.tags, normalized.tag] }
          : item
      ),
    },
  };
}

export function removeCollectionItemTag(
  state: CollectionsState,
  itemId: string,
  tagToRemove: string
): CollectionsMutationResult {
  const normalized = normalizeTag(tagToRemove);
  const needle = normalized.valid ? normalized.tag : tagToRemove.toLowerCase();
  return {
    ok: true,
    state: {
      ...state,
      items: state.items.map((item) =>
        item.id === itemId
          ? { ...item, tags: item.tags.filter((t) => t !== needle) }
          : item
      ),
    },
  };
}

export function addCollectionFolder(
  state: CollectionsState,
  rawName: string
): CollectionsMutationResult {
  const check = normalizeFolderName(rawName);
  if (!check.valid) {
    return { ok: false, state, error: check.error };
  }

  if (state.folders.length >= MAX_COLLECTION_FOLDERS) {
    return {
      ok: false,
      state,
      error: `Chỉ được tạo tối đa ${MAX_COLLECTION_FOLDERS} thư mục (bao gồm thư mục mặc định).`,
    };
  }

  const duplicate = state.folders.some(
    (f) => f.toLowerCase() === check.name.toLowerCase()
  );
  if (duplicate) {
    return {
      ok: false,
      state,
      error: `Thư mục "${check.name}" đã tồn tại.`,
    };
  }

  return {
    ok: true,
    state: {
      ...state,
      folders: [...state.folders, check.name],
    },
  };
}

export function deleteCollectionFolder(
  state: CollectionsState,
  folderName: string
): CollectionsMutationResult {
  if (folderName === DEFAULT_COLLECTION_FOLDER) {
    return {
      ok: false,
      state,
      error: `Không thể xóa thư mục mặc định "${DEFAULT_COLLECTION_FOLDER}".`,
    };
  }

  if (!state.folders.includes(folderName)) {
    return {
      ok: false,
      state,
      error: 'Thư mục không tồn tại.',
    };
  }

  const nextFolders = state.folders.filter((f) => f !== folderName);
  const nextItems = state.items.map((item) =>
    item.folder === folderName
      ? { ...item, folder: DEFAULT_COLLECTION_FOLDER }
      : item
  );

  return {
    ok: true,
    state: {
      ...state,
      folders: nextFolders,
      items: nextItems,
    },
  };
}

export function filterCollectionItems(
  items: CollectionItem[],
  options: { query?: string; folder?: string } = {}
): CollectionItem[] {
  const folder = options.folder?.trim();
  const normalizedQuery = normalizeSearchText(options.query || '');

  return items.filter((item) => {
    if (folder && folder !== 'Tất cả' && item.folder !== folder) {
      return false;
    }
    if (!normalizedQuery) {
      return true;
    }
    const haystack = [
      item.title,
      item.authorHandle,
      item.authorNickname,
      item.id,
      ...item.tags,
    ];
    return haystack.some((field) =>
      normalizeSearchText(field).includes(normalizedQuery)
    );
  });
}

export function getCollectionFolderCounts(state: CollectionsState): {
  total: number;
  byFolder: Record<string, number>;
} {
  const byFolder: Record<string, number> = {};
  for (const folder of state.folders) {
    byFolder[folder] = 0;
  }
  for (const item of state.items) {
    const key = item.folder || DEFAULT_COLLECTION_FOLDER;
    byFolder[key] = (byFolder[key] || 0) + 1;
  }
  return {
    total: state.items.length,
    byFolder,
  };
}

export function collectionItemsToHistoryEntries(
  items: CollectionItem[]
): HistoryEntry[] {
  return items.map((item) => ({
    id: item.id,
    videoId: item.id,
    sourceUrl: item.sourceUrl,
    title: item.title,
    authorHandle: item.authorHandle,
    authorNickname: item.authorNickname,
    duration: item.duration,
    isSlideshow: item.isSlideshow,
    savedAt: safeDate(item.savedAt)?.getTime() ?? Date.now(),
    hdSize: null,
    sdSize: null,
    folder: item.folder,
    stats: {
      plays: item.stats.plays ?? 0,
      likes: item.stats.likes ?? 0,
      comments: item.stats.comments ?? 0,
      shares: item.stats.shares ?? 0,
    },
  }));
}

export function buildCollectionsCsv(items: CollectionItem[]): string {
  return buildHistoryCsv(collectionItemsToHistoryEntries(items));
}
