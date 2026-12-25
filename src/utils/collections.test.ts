import assert from 'node:assert/strict';
import test from 'node:test';
import type { ResolvedVideo } from '../types/tiktok.ts';
import {
  addCollectionFolder,
  addCollectionItemTag,
  buildCollectionsCsv,
  buildVideoStatsDisplay,
  COLLECTIONS_SCHEMA_VERSION,
  COLLECTIONS_STORAGE_KEY,
  createEmptyCollectionsState,
  DEFAULT_COLLECTION_FOLDER,
  deleteCollectionFolder,
  filterCollectionItems,
  formatStatValue,
  getCollectionFolderCounts,
  loadCollections,
  MAX_COLLECTION_FOLDERS,
  MAX_COLLECTION_ITEMS,
  MAX_TAG_LENGTH,
  MAX_TAGS_PER_ITEM,
  moveCollectionItemFolder,
  removeCollectionItem,
  removeCollectionItemTag,
  resetCollections,
  saveCollections,
  saveVideoToCollection,
  STAT_UNKNOWN_LABEL,
  type KeyValueStorage,
} from './collections.ts';

function createMemoryStorage(initial: Record<string, string> = {}): KeyValueStorage {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (key) => (map.has(key) ? map.get(key)! : null),
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

function makeMockVideo(overrides: Partial<ResolvedVideo> = {}): ResolvedVideo {
  const id = overrides.id || '7310000000000000001';
  return {
    id,
    sourceUrl: `https://www.tiktok.com/@creator/video/${id}`,
    title: 'Cách làm bánh mì giòn rụm #banhmi #amthuc',
    region: 'VN',
    duration: 42,
    createdAt: 1710000000,
    isSlideshow: false,
    coverUrl: 'https://p16-sign-sg.tiktokcdn.com/expired-cover.jpg',
    author: {
      id: 'author_01',
      uniqueId: 'chef_minh',
      nickname: 'Bếp Minh',
      avatarUrl: 'https://p16-sign-sg.tiktokcdn.com/expired-avatar.jpg',
    },
    stats: {
      plays: 120_000,
      likes: 12_000,
      comments: 600,
      shares: 400,
    },
    musicTitle: 'Nhạc nền vui tươi',
    musicAuthor: 'DJ Minh',
    sizes: { hd: 5_000_000, sd: 2_500_000, wm: 3_000_000 },
    variants: { hasHd: true, hasSd: true, hasWm: true, hasMusic: true },
    streamUrl: 'https://v16.tiktokcdn.com/expired-stream.mp4',
    wmStreamUrl: 'https://v16.tiktokcdn.com/expired-wm.mp4',
    downloadUrls: {
      hd: './api/download?u=expired-hd',
      sd: './api/download?u=expired-sd',
      wm: './api/download?u=expired-wm',
      music: './api/download?u=expired-music',
      cover: './api/download?u=expired-cover',
    },
    imageUrls: ['https://p16.tiktokcdn.com/expired-slide1.jpg'],
    slideDownloadUrls: ['./api/download?u=expired-slide1'],
    ...overrides,
  };
}

function countCsvColumns(csvLine: string): number {
  let count = 1;
  let inQuotes = false;
  for (let i = 0; i < csvLine.length; i++) {
    const ch = csvLine[i];
    if (ch === '"') {
      if (inQuotes && csvLine[i + 1] === '"') {
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      count++;
    }
  }
  return count;
}

function splitCsvLogicalRows(csvText: string): string[] {
  const clean = csvText.replace(/^\uFEFF/, '');
  const rows: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (ch === '"') {
      current += ch;
      if (inQuotes && clean[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (!inQuotes && (ch === '\r' || ch === '\n')) {
      if (ch === '\r' && clean[i + 1] === '\n') i++;
      if (current.length > 0) {
        rows.push(current);
        current = '';
      }
    } else {
      current += ch;
    }
  }
  if (current.length > 0) rows.push(current);
  return rows;
}

test('CRUD: add, update without duplicating (preserves folder & tags), move folder, add/remove tags, remove item', () => {
  let state = createEmptyCollectionsState();
  const video = makeMockVideo({ id: 'vid_1', title: 'Bản gốc' });

  // Add to specific folder
  const added = saveVideoToCollection(state, video, 'Ý tưởng quay');
  assert.equal(added.ok, true);
  assert.equal(added.updatedExisting, false);
  state = added.state;
  assert.equal(state.items.length, 1);
  assert.equal(state.items[0].folder, 'Ý tưởng quay');

  // Add tags (# prefix stripped, lowercased, deduplicated)
  const tag1 = addCollectionItemTag(state, 'vid_1', '#BanhMi');
  assert.equal(tag1.ok, true);
  state = tag1.state;
  const tag2 = addCollectionItemTag(state, 'vid_1', '  ##NauAn  ');
  assert.equal(tag2.ok, true);
  state = tag2.state;
  const tagDup = addCollectionItemTag(state, 'vid_1', 'banhmi');
  assert.equal(tagDup.ok, true);
  state = tagDup.state;
  assert.deepEqual(state.items[0].tags, ['banhmi', 'nauan']);

  // Update same video id: updates metadata without duplicating, preserves folder & tags
  const updated = saveVideoToCollection(
    state,
    makeMockVideo({ id: 'vid_1', title: 'Bản cập nhật mới' }),
    'Meme'
  );
  assert.equal(updated.ok, true);
  assert.equal(updated.updatedExisting, true);
  state = updated.state;
  assert.equal(state.items.length, 1);
  assert.equal(state.items[0].title, 'Bản cập nhật mới');
  assert.equal(state.items[0].folder, 'Ý tưởng quay');
  assert.deepEqual(state.items[0].tags, ['banhmi', 'nauan']);

  // Move folder
  const moved = moveCollectionItemFolder(state, 'vid_1', 'Học hỏi');
  assert.equal(moved.ok, true);
  state = moved.state;
  assert.equal(state.items[0].folder, 'Học hỏi');

  // Remove 1 tag
  const removedTag = removeCollectionItemTag(state, 'vid_1', 'banhmi');
  assert.equal(removedTag.ok, true);
  state = removedTag.state;
  assert.deepEqual(state.items[0].tags, ['nauan']);

  // Remove item
  const removedItem = removeCollectionItem(state, 'vid_1');
  assert.equal(removedItem.ok, true);
  state = removedItem.state;
  assert.equal(state.items.length, 0);
});

test('deleteCollectionFolder moves items to Chưa phân loại without deleting items, and blocks deleting default folder', () => {
  let state = createEmptyCollectionsState();
  const addFolder = addCollectionFolder(state, 'Ẩm thực');
  assert.equal(addFolder.ok, true);
  state = addFolder.state;

  state = saveVideoToCollection(state, makeMockVideo({ id: 'v1' }), 'Ẩm thực').state;
  state = saveVideoToCollection(state, makeMockVideo({ id: 'v2' }), 'Nhạc hay').state;

  // Cannot delete default folder
  const blockDefault = deleteCollectionFolder(state, DEFAULT_COLLECTION_FOLDER);
  assert.equal(blockDefault.ok, false);
  assert.ok(blockDefault.error);
  assert.ok(blockDefault.state.folders.includes(DEFAULT_COLLECTION_FOLDER));

  // Delete custom folder -> item v1 moves to Chưa phân loại, v2 stays in Nhạc hay
  const deleted = deleteCollectionFolder(state, 'Ẩm thực');
  assert.equal(deleted.ok, true);
  state = deleted.state;
  assert.equal(state.folders.includes('Ẩm thực'), false);
  assert.equal(state.items.length, 2);
  assert.equal(state.items.find((i) => i.id === 'v1')?.folder, DEFAULT_COLLECTION_FOLDER);
  assert.equal(state.items.find((i) => i.id === 'v2')?.folder, 'Nhạc hay');
});

test('search matches Vietnamese with and without accents, case-insensitively, across title, handle, tags, and id', () => {
  let state = createEmptyCollectionsState();
  state = saveVideoToCollection(
    state,
    makeMockVideo({
      id: '77210001',
      title: 'Cách làm bánh mì Đà Nẵng siêu giòn',
      author: { id: 'a1', uniqueId: 'beptruong_vn', nickname: 'Đầu Bếp Hà', avatarUrl: '' },
    }),
    'Ý tưởng quay'
  ).state;
  state = addCollectionItemTag(state, '77210001', 'monngon').state;

  state = saveVideoToCollection(
    state,
    makeMockVideo({
      id: '77210002',
      title: 'Review tai nghe bluetooth',
      author: { id: 'a2', uniqueId: 'tech_review', nickname: 'Tech VN', avatarUrl: '' },
    }),
    'Học hỏi'
  ).state;

  // "bánh mì" <-> "banh mi" & "BÁNH MÌ" <-> "banh mi"
  assert.equal(filterCollectionItems(state.items, { query: 'banh mi' }).length, 1);
  assert.equal(filterCollectionItems(state.items, { query: 'BÁNH MÌ' }).length, 1);
  assert.equal(filterCollectionItems(state.items, { query: 'da nang' }).length, 1);
  assert.equal(filterCollectionItems(state.items, { query: 'dau bep ha' }).length, 1);
  // By tag
  assert.equal(filterCollectionItems(state.items, { query: 'monngon' }).length, 1);
  // By handle
  assert.equal(filterCollectionItems(state.items, { query: 'tech_review' }).length, 1);
  // By id
  assert.equal(filterCollectionItems(state.items, { query: '77210002' }).length, 1);
  // Folder filter + counts
  assert.equal(filterCollectionItems(state.items, { folder: 'Học hỏi' }).length, 1);
  const counts = getCollectionFolderCounts(state);
  assert.equal(counts.total, 2);
  assert.equal(counts.byFolder['Ý tưởng quay'], 1);
  assert.equal(counts.byFolder['Học hỏi'], 1);
});

test('enforces caps: 500 items (501st rejected), 20 folders, 10 tags/item, 30-char tag, 40-char folder, case-insensitive folder dedupe', () => {
  let state = createEmptyCollectionsState();

  // Fill to 500 items
  for (let i = 1; i <= MAX_COLLECTION_ITEMS; i++) {
    const res = saveVideoToCollection(state, makeMockVideo({ id: `item_${i}` }));
    assert.equal(res.ok, true);
    state = res.state;
  }
  assert.equal(state.items.length, MAX_COLLECTION_ITEMS);

  // 501st rejected, no auto-deletion
  const overflow = saveVideoToCollection(state, makeMockVideo({ id: 'item_501' }));
  assert.equal(overflow.ok, false);
  assert.ok(overflow.error?.includes('500'));
  assert.equal(overflow.state.items.length, MAX_COLLECTION_ITEMS);
  assert.equal(overflow.state.items.some((i) => i.id === 'item_1'), true);

  // Folder cap = 20 (including defaults)
  let folderState = createEmptyCollectionsState();
  const dupFolder = addCollectionFolder(folderState, 'nhạc hay');
  assert.equal(dupFolder.ok, false);

  const tooLongFolder = addCollectionFolder(folderState, 'a'.repeat(41));
  assert.equal(tooLongFolder.ok, false);

  let idx = 1;
  while (folderState.folders.length < MAX_COLLECTION_FOLDERS) {
    const res = addCollectionFolder(folderState, `Thư mục ${idx++}`);
    assert.equal(res.ok, true);
    folderState = res.state;
  }
  assert.equal(folderState.folders.length, MAX_COLLECTION_FOLDERS);
  const folderOverflow = addCollectionFolder(folderState, 'Thư mục 21');
  assert.equal(folderOverflow.ok, false);

  // Tag caps: 30 chars & 10 tags per item
  let tagState = saveVideoToCollection(
    createEmptyCollectionsState(),
    makeMockVideo({ id: 'tag_vid' })
  ).state;
  const tooLongTag = addCollectionItemTag(tagState, 'tag_vid', 't'.repeat(MAX_TAG_LENGTH + 1));
  assert.equal(tooLongTag.ok, false);

  for (let t = 1; t <= MAX_TAGS_PER_ITEM; t++) {
    const res = addCollectionItemTag(tagState, 'tag_vid', `tag${t}`);
    assert.equal(res.ok, true);
    tagState = res.state;
  }
  assert.equal(tagState.items[0].tags.length, MAX_TAGS_PER_ITEM);
  const tagOverflow = addCollectionItemTag(tagState, 'tag_vid', 'tag11');
  assert.equal(tagOverflow.ok, false);
  assert.equal(tagOverflow.state.items[0].tags.length, MAX_TAGS_PER_ITEM);
});

test('handles corrupted localStorage payloads without crashing and skips malformed items accurately', () => {
  // 1. Invalid JSON
  const badJson = loadCollections(
    createMemoryStorage({ [COLLECTIONS_STORAGE_KEY]: '{invalid-json' })
  );
  assert.equal(badJson.corrupted, true);
  assert.equal(badJson.state.items.length, 0);

  // 2. Wrong root type (array instead of object)
  const wrongType = loadCollections(
    createMemoryStorage({ [COLLECTIONS_STORAGE_KEY]: '[]' })
  );
  assert.equal(wrongType.corrupted, true);
  assert.equal(wrongType.state.items.length, 0);

  // 3. Unknown schema version
  const badVersion = loadCollections(
    createMemoryStorage({
      [COLLECTIONS_STORAGE_KEY]: JSON.stringify({ version: 99, folders: [], items: [] }),
    })
  );
  assert.equal(badVersion.corrupted, true);
  assert.equal(badVersion.state.items.length, 0);

  // 4. Partially corrupted items (1 valid, 2 missing required fields)
  const partialPayload = {
    version: COLLECTIONS_SCHEMA_VERSION,
    folders: [DEFAULT_COLLECTION_FOLDER, 'Nhạc hay'],
    items: [
      {
        id: 'ok_1',
        sourceUrl: 'https://www.tiktok.com/@a/video/1',
        title: 'Hợp lệ',
        authorHandle: 'a',
        savedAt: '2026-01-01T00:00:00.000Z',
        folder: 'Nhạc hay',
        tags: ['good'],
      },
      {
        // missing id
        sourceUrl: 'https://www.tiktok.com/@b/video/2',
        title: 'Thiếu ID',
        authorHandle: 'b',
        savedAt: '2026-01-01T00:00:00.000Z',
      },
      {
        id: 'bad_date',
        sourceUrl: 'https://www.tiktok.com/@c/video/3',
        title: 'Sai ngày',
        authorHandle: 'c',
        savedAt: 'not-a-date',
      },
    ],
  };
  const partial = loadCollections(
    createMemoryStorage({ [COLLECTIONS_STORAGE_KEY]: JSON.stringify(partialPayload) })
  );
  assert.equal(partial.corrupted, false);
  assert.equal(partial.skippedCount, 2);
  assert.equal(partial.state.items.length, 1);
  assert.equal(partial.state.items[0].id, 'ok_1');

  // 5. Storage throws (private mode / quota exceeded)
  const throwingStorage: KeyValueStorage = {
    getItem: () => {
      throw new Error('SecurityError');
    },
    setItem: () => {
      throw new Error('QuotaExceededError');
    },
    removeItem: () => {
      throw new Error('SecurityError');
    },
  };
  const loadedUnavailable = loadCollections(throwingStorage);
  assert.equal(loadedUnavailable.storageUnavailable, true);
  const savedUnavailable = saveCollections(createEmptyCollectionsState(), throwingStorage);
  assert.equal(savedUnavailable.ok, false);
  assert.equal(savedUnavailable.storageUnavailable, true);

  // 6. Reset clears key cleanly
  const mem = createMemoryStorage({ [COLLECTIONS_STORAGE_KEY]: '{broken' });
  const resetRes = resetCollections(mem);
  assert.equal(resetRes.ok, true);
  assert.equal(mem.getItem(COLLECTIONS_STORAGE_KEY), null);
});

test('stats display shows "Không rõ" for null/undefined/NaN and "0" for real 0', () => {
  assert.equal(formatStatValue(null), STAT_UNKNOWN_LABEL);
  assert.equal(formatStatValue(undefined), STAT_UNKNOWN_LABEL);
  assert.equal(formatStatValue(Number.NaN), STAT_UNKNOWN_LABEL);
  assert.equal(formatStatValue('123'), STAT_UNKNOWN_LABEL);
  assert.equal(formatStatValue(0), '0');
  assert.equal(formatStatValue(1500), '1.5K');

  const missingStats = buildVideoStatsDisplay({
    plays: null,
    likes: undefined,
    comments: Number.NaN,
    shares: null,
  });
  assert.equal(missingStats.plays, 'Không rõ');
  assert.equal(missingStats.likes, 'Không rõ');
  assert.equal(missingStats.comments, 'Không rõ');
  assert.equal(missingStats.shares, 'Không rõ');
  assert.equal(missingStats.engagementRate, 'Không rõ');

  const zeroStats = buildVideoStatsDisplay({
    plays: 0,
    likes: 0,
    comments: 0,
    shares: 0,
  });
  assert.equal(zeroStats.plays, '0');
  assert.equal(zeroStats.likes, '0');
  assert.equal(zeroStats.comments, '0');
  assert.equal(zeroStats.shares, '0');
  assert.equal(zeroStats.engagementRate, '0%');
});

test('CSV export handles commas, quotes, newlines, Vietnamese, and preserves header column count', () => {
  let state = createEmptyCollectionsState();
  state = saveVideoToCollection(
    state,
    makeMockVideo({
      id: 'csv_1',
      title: 'Bánh mì "giòn rụm", thơm ngon\nDòng thứ 2 #banhmi',
      author: { id: 'a', uniqueId: 'minh.dev', nickname: 'Minh, Đầu Bếp', avatarUrl: '' },
    }),
    'Ý tưởng quay'
  ).state;

  const csv = buildCollectionsCsv(state.items);
  assert.equal(csv.startsWith('\uFEFF'), true);
  const rows = splitCsvLogicalRows(csv);
  assert.equal(rows.length, 2);
  assert.equal(countCsvColumns(rows[0]), countCsvColumns(rows[1]));
  assert.equal(csv.includes('Bánh mì ""giòn rụm"", thơm ngon\nDòng thứ 2'), true);
  assert.equal(csv.includes('"@minh.dev"'), true);
  // Numeric columns (STT, plays, likes, engagementRate, duration) must be unquoted
  assert.equal(rows[1].startsWith('1,"Ý tưởng quay",'), true);
  assert.equal(csv.includes(',120000,12000,10.83,"Video",42,'), true);
});

test('saved collection item strictly whitelists fields and never persists expiring media URLs', () => {
  const storage = createMemoryStorage();
  const state = saveVideoToCollection(
    createEmptyCollectionsState(),
    makeMockVideo({ id: 'whitelist_1' }),
    'Nhạc hay'
  ).state;

  const saved = saveCollections(state, storage);
  assert.equal(saved.ok, true);

  const rawJson = storage.getItem(COLLECTIONS_STORAGE_KEY);
  assert.ok(rawJson);
  const parsed = JSON.parse(rawJson) as { items: Array<Record<string, unknown>> };
  const persistedItem = parsed.items[0];

  const forbiddenKeys = [
    'downloadUrls',
    'streamUrl',
    'wmStreamUrl',
    'coverUrl',
    'avatarUrl',
    'imageUrls',
    'slideDownloadUrls',
  ];
  for (const key of forbiddenKeys) {
    assert.equal(
      Object.prototype.hasOwnProperty.call(persistedItem, key),
      false,
      `Persisted item must NOT contain "${key}"`
    );
  }
  assert.equal(rawJson.includes('expired-cover'), false);
  assert.equal(rawJson.includes('expired-stream'), false);
  assert.equal(rawJson.includes('expired-hd'), false);
});
