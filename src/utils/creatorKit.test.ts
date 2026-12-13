import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildBatchCsv,
  buildHistoryCsv,
  calculateEngagementMetrics,
  extractHashtags,
  extractMentions,
  extractShareTargetUrl,
  sanitizeCsvCell,
} from './creatorKit.ts';
import type { BatchItem, HistoryEntry } from '../types/tiktok.ts';

test('calculateEngagementMetrics computes accurate rates and tiers', () => {
  const viral = calculateEngagementMetrics({
    plays: 100_000,
    likes: 12_000,
    comments: 1_500,
    shares: 1_500,
  });
  assert.equal(viral.totalInteractions, 15_000);
  assert.equal(viral.engagementRate, 15);
  assert.equal(viral.likeRate, 12);
  assert.equal(viral.tier, 'viral');

  const zero = calculateEngagementMetrics({
    plays: 0,
    likes: 10,
    comments: 0,
    shares: 0,
  });
  assert.equal(zero.engagementRate, 0);
  assert.equal(zero.tier, 'low');
});

test('extractHashtags and extractMentions deduplicate case-insensitively with Unicode support', () => {
  const caption =
    'Học làm video #TikTok #xuhuong #tiktok #ĐồĂnNgon cùng @creator_vn và @Creator_VN!';
  assert.deepEqual(extractHashtags(caption), ['#TikTok', '#xuhuong', '#ĐồĂnNgon']);
  assert.deepEqual(extractMentions(caption), ['@creator_vn']);
});

test('sanitizeCsvCell prevents spreadsheet formula injection and escapes quotes', () => {
  assert.equal(sanitizeCsvCell('=HYPERLINK("http://evil")'), `"'=HYPERLINK(""http://evil"")"`);
  assert.equal(sanitizeCsvCell('+1+1'), `"'` + `+1+1"`);
  assert.equal(sanitizeCsvCell('@SUM(A1)'), `"'@SUM(A1)"`);
  assert.equal(sanitizeCsvCell('Normal "quoted" text'), `"Normal ""quoted"" text"`);
});

test('buildBatchCsv and buildHistoryCsv include UTF-8 BOM and expected columns', () => {
  const batch: BatchItem[] = [
    {
      id: '1',
      inputUrl: 'https://www.tiktok.com/@demo/video/123',
      status: 'success',
      video: {
        id: '123',
        sourceUrl: 'https://www.tiktok.com/@demo/video/123',
        title: '=Test video #fyp',
        region: 'VN',
        duration: 15,
        createdAt: 1700000000,
        isSlideshow: false,
        coverUrl: '',
        author: { id: '1', uniqueId: 'demo', nickname: 'Demo Creator', avatarUrl: '' },
        stats: { plays: 1000, likes: 100, comments: 10, shares: 10 },
        musicTitle: 'Nhạc gốc',
        musicAuthor: 'demo',
        sizes: { hd: null, sd: null, wm: null },
        variants: { hasHd: true, hasSd: true, hasWm: true, hasMusic: true },
        streamUrl: '',
        wmStreamUrl: null,
        downloadUrls: { hd: null, sd: null, wm: null, music: null, cover: null },
        imageUrls: [],
        slideDownloadUrls: [],
      },
    },
  ];
  const csv = buildBatchCsv(batch);
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes('"' + "'=Test video #fyp" + '"'));
  assert.ok(csv.includes('"#fyp"'));
  assert.ok(csv.includes('"12"'));

  const history: HistoryEntry[] = [
    {
      id: '123_1',
      videoId: '123',
      sourceUrl: 'https://www.tiktok.com/@demo/video/123',
      title: 'Clip mẫu #xuhuong',
      authorHandle: 'demo',
      authorNickname: 'Demo',
      duration: 20,
      isSlideshow: false,
      savedAt: 1700000000000,
      hdSize: null,
      sdSize: null,
      folder: 'Ý tưởng quay',
      stats: { plays: 2000, likes: 200, comments: 0, shares: 0 },
    },
  ];
  const historyCsv = buildHistoryCsv(history);
  assert.ok(historyCsv.startsWith('\uFEFF'));
  assert.ok(historyCsv.includes('"Ý tưởng quay"'));
  assert.ok(historyCsv.includes('"10"'));
});

test('extractShareTargetUrl extracts TikTok URL from Web Share Target query params', () => {
  assert.equal(
    extractShareTargetUrl(
      '?title=Check+this&text=Xem+video+nay+https%3A%2F%2Fvm.tiktok.com%2FZM9abc123%2F'
    ),
    'https://vm.tiktok.com/ZM9abc123/'
  );
  assert.equal(extractShareTargetUrl('?text=hello+world'), null);
});
