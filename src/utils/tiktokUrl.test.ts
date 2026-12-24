import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractUrlFromText,
  validateTikTokUrl,
  parseBatchInput,
  formatFileSize,
  formatDuration,
  formatCompactNumber,
  toSafeSlug,
  safeDate,
  formatDateForFilename,
  formatTimeForFilename,
  buildDownloadFilename,
  buildFilenameFromTemplate,
  extractFilenameFromDownloadUrl,
  resolveClientApiPath,
  upsertHistoryEntry,
  filterHistoryEntries,
} from './tiktokUrl';
import type { HistoryEntry } from '../types/tiktok';

test('extractUrlFromText pulls URL out of TikTok share copy', () => {
  const raw = 'Xem clip này hay lắm! https://vt.tiktok.com/ZS2AbCdEf/ #xuhuong';
  assert.equal(extractUrlFromText(raw), 'https://vt.tiktok.com/ZS2AbCdEf/');
});

test('extractUrlFromText adds https when scheme is omitted for tiktok.com', () => {
  assert.equal(
    extractUrlFromText('www.tiktok.com/@tiktok/video/7106594312292453675'),
    'https://www.tiktok.com/@tiktok/video/7106594312292453675'
  );
});

test('validateTikTokUrl accepts valid TikTok video and short links and strips tracking params', () => {
  const full = validateTikTokUrl(
    'https://www.tiktok.com/@tiktok/video/7106594312292453675?is_from_webapp=1&sender_device=pc'
  );
  assert.equal(full.valid, true);
  assert.equal(
    full.normalizedUrl,
    'https://www.tiktok.com/@tiktok/video/7106594312292453675'
  );

  const short = validateTikTokUrl('https://vt.tiktok.com/ZS2AbCdEf/');
  assert.equal(short.valid, true);
  assert.equal(short.normalizedUrl, 'https://vt.tiktok.com/ZS2AbCdEf/');
});

test('validateTikTokUrl rejects non-TikTok domains, root URLs, and unsafe schemes', () => {
  assert.equal(validateTikTokUrl('').valid, false);
  assert.equal(validateTikTokUrl('https://example.com/@user/video/123').valid, false);
  assert.equal(validateTikTokUrl('https://127.0.0.1/video/123').valid, false);
  assert.equal(validateTikTokUrl('https://evil-tiktok.com/video/123').valid, false);
  assert.equal(validateTikTokUrl('https://www.tiktok.com/').valid, false);
  assert.equal(validateTikTokUrl('javascript:alert(1)').valid, false);
});

test('parseBatchInput deduplicates valid links, tracks invalid lines, and enforces cap', () => {
  const input = [
    'https://www.tiktok.com/@a/video/1',
    'https://www.tiktok.com/@a/video/1?foo=bar',
    'https://badsite.com/video/2',
    'https://vt.tiktok.com/abc1',
    'https://vm.tiktok.com/abc2',
    'https://www.tiktok.com/@b/video/3',
    'https://www.tiktok.com/@c/video/4',
    'https://www.tiktok.com/@d/video/5',
  ].join('\n');

  const parsed = parseBatchInput(input, 5);
  assert.equal(parsed.urls.length, 5);
  assert.deepEqual(parsed.invalidLines, ['https://badsite.com/video/2']);
  assert.equal(parsed.truncatedCount, 1);
});

test('formatters produce predictable tabular values', () => {
  assert.equal(formatFileSize(3360445), '3.20 MB');
  assert.equal(formatFileSize(null), 'Không rõ');
  assert.equal(formatDuration(24), '00:24');
  assert.equal(formatDuration(125), '02:05');
  assert.equal(formatCompactNumber(15400), '15.4K');
  assert.equal(formatCompactNumber(2000000), '2M');
});

test('buildDownloadFilename sanitizes handle and video ID', () => {
  assert.equal(
    buildDownloadFilename('@User Name!', '7106594312292453675', 'hd-nowm', 'mp4'),
    'tikclean_user_name_7106594312292453675_hd-nowm.mp4'
  );
});

test('history helpers deduplicate by videoId and filter by query', () => {
  const base: HistoryEntry[] = [
    {
      id: '1',
      videoId: 'v1',
      sourceUrl: 'https://www.tiktok.com/@a/video/v1',
      title: 'Mẹo quay video đẹp',
      authorHandle: 'creator_a',
      authorNickname: 'Creator A',
      duration: 18,
      isSlideshow: false,
      savedAt: 100,
      hdSize: 1200000,
      sdSize: 900000,
    },
    {
      id: '2',
      videoId: 'v2',
      sourceUrl: 'https://www.tiktok.com/@b/video/v2',
      title: 'Công thức nấu phở',
      authorHandle: 'chef_b',
      authorNickname: 'Chef B',
      duration: 42,
      isSlideshow: false,
      savedAt: 200,
      hdSize: 2200000,
      sdSize: 1500000,
    },
  ];

  const updated = upsertHistoryEntry(base, { ...base[0], id: '3', savedAt: 300 });
  assert.equal(updated.length, 2);
  assert.equal(updated[0].videoId, 'v1');
  assert.equal(updated[0].savedAt, 300);

  assert.equal(filterHistoryEntries(updated, 'phở').length, 1);
  assert.equal(filterHistoryEntries(updated, 'creator_a').length, 1);
});

test('resolveClientApiPath and extractFilenameFromDownloadUrl handle proxy paths safely', () => {
  assert.equal(
    resolveClientApiPath('./api/download?u=abc', '/proxy/tiktok-downloader'),
    '/proxy/tiktok-downloader/api/download?u=abc'
  );
  assert.equal(
    resolveClientApiPath('./api/download?u=abc', '/proxy/tiktok-downloader/ui'),
    './api/download?u=abc'
  );
  assert.equal(
    resolveClientApiPath('./api/resolve', '/', 'https://api.example.com/'),
    'https://api.example.com/api/resolve'
  );
  assert.equal(
    resolveClientApiPath(
      './api/resolve',
      '/proxy/tiktok-downloader',
      'https://api.example.com'
    ),
    '/proxy/tiktok-downloader/api/resolve'
  );
  assert.equal(
    extractFilenameFromDownloadUrl('./api/download?u=abc&f=tikclean_tiktok_1_audio.mp3'),
    'tikclean_tiktok_1_audio.mp3'
  );
});

test('toSafeSlug normalizes Vietnamese diacritics, Đ/đ, emojis, empty strings, and maxLen', () => {
  assert.equal(toSafeSlug('Cách làm bánh mì ngon'), 'Cach_lam_banh_mi_ngon');
  assert.equal(toSafeSlug('Đường đi Đà Lạt rất đẹp'), 'Duong_di_Da_Lat_rat_dep');
  assert.equal(toSafeSlug('Hello 🔥🎉 World!'), 'Hello_World');
  assert.equal(toSafeSlug(''), '');
  assert.equal(toSafeSlug('🔥🔥🔥'), '');
  assert.equal(toSafeSlug('abcdefghij', 5), 'abcde');
  assert.equal(toSafeSlug('abc___def', 4), 'abc');
});

test('safeDate handles valid timestamps, undefined, and NaN without throwing', () => {
  const fromSec = safeDate(1700000000);
  assert.ok(fromSec instanceof Date);
  assert.equal(fromSec?.getTime(), 1700000000 * 1000);

  const fromMs = safeDate(1700000000000);
  assert.ok(fromMs instanceof Date);
  assert.equal(fromMs?.getTime(), 1700000000000);

  assert.equal(safeDate(undefined), null);
  assert.equal(safeDate(null), null);
  assert.equal(safeDate(Number.NaN), null);
  assert.equal(safeDate('not-a-date'), null);
});

test('formatDateForFilename and formatTimeForFilename use local time (00:30 does not shift back a day)', () => {
  const earlyMorning = new Date(2026, 4, 15, 0, 30, 5); // 2026-05-15 00:30:05 local time
  assert.equal(formatDateForFilename(earlyMorning), '2026-05-15');
  assert.equal(formatTimeForFilename(earlyMorning), '00-30-05');
  assert.equal(formatDateForFilename(undefined), '');
  assert.equal(formatTimeForFilename(Number.NaN), '');
});

test('buildFilenameFromTemplate replaces repeated placeholders, avoids trailing underscore, handles Vietnamese and missing createdAt', () => {
  const video = {
    id: '7106594312292453675',
    title: 'Cách làm bánh mì ngon #fyp',
    createdAt: undefined as unknown as number,
    author: {
      id: '1',
      uniqueId: 'chef.vn',
      nickname: 'Đầu Bếp Việt',
      avatarUrl: '',
    },
  };

  // Repeated {author} placeholder must be replaced everywhere, empty suffix must not leave trailing '_'
  assert.equal(
    buildFilenameFromTemplate(video, {
      template: '{author}_vs_{author}',
      suffix: '',
      extension: 'mp4',
    }),
    'chef.vn_vs_chef.vn.mp4'
  );

  // Vietnamese title + author template
  assert.equal(
    buildFilenameFromTemplate(video, {
      template: '{title}_{author}',
      suffix: '',
      extension: 'mp4',
    }),
    'Cach_lam_banh_mi_ngon_fyp_chef.vn.mp4'
  );

  // Missing createdAt must not crash and must not leave double underscores
  assert.equal(
    buildFilenameFromTemplate(video, {
      template: '{author}_{date}_{id}',
      suffix: 'hd',
      extension: 'mp4',
    }),
    'chef.vn_7106594312292453675_hd.mp4'
  );

  // Default template with empty suffix has no trailing '_'
  assert.equal(
    buildFilenameFromTemplate(video, {
      template: 'default',
      suffix: '',
      extension: 'mp3',
    }),
    'tikclean_chef.vn_7106594312292453675.mp3'
  );
});

