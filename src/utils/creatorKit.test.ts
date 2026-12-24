import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildBatchCsv,
  buildHistoryCsv,
  buildVideoMetadataCsv,
  buildVideoMetadataJson,
  calculateEngagementMetrics,
  extractHashtags,
  extractMentions,
  extractShareTargetUrl,
  METADATA_URL_EXPIRY_NOTE,
  sanitizeCsvCell,
} from './creatorKit.ts';
import type { BatchItem, HistoryEntry, ResolvedVideo } from '../types/tiktok.ts';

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

test('sanitizeCsvCell prevents spreadsheet formula injection, allows @username handles, and escapes quotes', () => {
  assert.equal(sanitizeCsvCell('=HYPERLINK("http://evil")'), `"'=HYPERLINK(""http://evil"")"`);
  assert.equal(sanitizeCsvCell('=1+1'), `"'=1+1"`);
  assert.equal(sanitizeCsvCell('+1+1'), `"'` + `+1+1"`);
  assert.equal(sanitizeCsvCell('@SUM(A1)'), `"'@SUM(A1)"`);
  assert.equal(sanitizeCsvCell('@username'), `"@username"`);
  assert.equal(sanitizeCsvCell('@creator_vn.99'), `"@creator_vn.99"`);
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

function parseCsvRows(csv: string): string[][] {
  const text = csv.startsWith('\uFEFF') ? csv.slice(1) : csv;
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\r' && text[i + 1] === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      i++;
    } else if (ch === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

test('buildVideoMetadataCsv and buildVideoMetadataJson handle special chars, column parity, and missing createdAt', () => {
  const video: ResolvedVideo = {
    id: '999888',
    sourceUrl: 'https://www.tiktok.com/@chef_vn/video/999888',
    title: 'Món "ngon", cực dễ\nDòng 2 #amthuc #fyp',
    region: 'VN',
    duration: 32,
    createdAt: undefined as unknown as number,
    isSlideshow: false,
    coverUrl: 'https://cdn.example/cover.jpg',
    author: { id: '42', uniqueId: 'chef_vn', nickname: 'Chef Việt', avatarUrl: '' },
    stats: { plays: 50_000, likes: 5_000, comments: 500, shares: 500 },
    musicTitle: 'Nhạc nền gốc',
    musicAuthor: 'Chef Việt',
    sizes: { hd: 1024, sd: 512, wm: null },
    variants: { hasHd: true, hasSd: true, hasWm: false, hasMusic: true },
    streamUrl: '',
    wmStreamUrl: null,
    downloadUrls: {
      hd: 'https://cdn.example/hd.mp4',
      sd: 'https://cdn.example/sd.mp4',
      wm: null,
      music: 'https://cdn.example/audio.mp3',
      cover: 'https://cdn.example/cover.jpg',
    },
    imageUrls: [],
  };

  const csv = buildVideoMetadataCsv(video);
  assert.ok(csv.startsWith('\uFEFF'));
  const rows = parseCsvRows(csv);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].length, rows[1].length);
  assert.equal(rows[1][1], 'Món "ngon", cực dễ\nDòng 2 #amthuc #fyp');
  assert.equal(rows[1][4], '@chef_vn');
  assert.equal(rows[1][13], '');
  assert.equal(rows[1][19], METADATA_URL_EXPIRY_NOTE);

  const parsedJson = JSON.parse(buildVideoMetadataJson(video)) as {
    id: string;
    createdAt: string;
    note: string;
    hashtags: string[];
  };
  assert.equal(parsedJson.id, '999888');
  assert.equal(parsedJson.createdAt, '');
  assert.equal(parsedJson.note, METADATA_URL_EXPIRY_NOTE);
  assert.deepEqual(parsedJson.hashtags, ['#amthuc', '#fyp']);
});

test('buildHistoryCsv does not crash on invalid savedAt and keeps header/row column counts equal', () => {
  const entries: HistoryEntry[] = [
    {
      id: 'h1',
      videoId: 'v1',
      sourceUrl: 'https://www.tiktok.com/@demo/video/v1',
      title: 'Clip 1',
      authorHandle: 'demo',
      authorNickname: 'Demo',
      duration: 15,
      isSlideshow: false,
      savedAt: Number.NaN,
      hdSize: null,
      sdSize: null,
    },
    {
      id: 'h2',
      videoId: 'v2',
      sourceUrl: 'https://www.tiktok.com/@demo2/video/v2',
      title: 'Clip 2',
      authorHandle: 'demo2',
      authorNickname: 'Demo 2',
      duration: 25,
      isSlideshow: true,
      savedAt: undefined as unknown as number,
      hdSize: null,
      sdSize: null,
    },
  ];

  const csv = buildHistoryCsv(entries);
  const rows = parseCsvRows(csv);
  assert.equal(rows.length, 3);
  assert.equal(rows[0].length, rows[1].length);
  assert.equal(rows[0].length, rows[2].length);
  assert.equal(rows[1][3], '@demo');
  assert.equal(rows[1][11], '');
  assert.equal(rows[2][11], '');
});
