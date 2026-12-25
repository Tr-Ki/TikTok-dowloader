import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  buildBatchCsv,
  buildHistoryCsv,
  buildVideoMetadataCsv,
  buildVideoMetadataJson,
  calculateEngagementMetrics,
  detectAudioFormat,
  embedMp3Tags,
  extractHashtags,
  extractMentions,
  extractShareTargetUrl,
  isMp3Blob,
  METADATA_URL_EXPIRY_NOTE,
  replaceFilenameExtension,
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

test('sanitizeCsvCell prevents spreadsheet formula injection, allows @username handles, escapes quotes, and leaves finite numbers unquoted', () => {
  assert.equal(sanitizeCsvCell('=HYPERLINK("http://evil")'), `"'=HYPERLINK(""http://evil"")"`);
  assert.equal(sanitizeCsvCell('=1+1'), `"'=1+1"`);
  assert.equal(sanitizeCsvCell('+1+1'), `"'` + `+1+1"`);
  assert.equal(sanitizeCsvCell('-5'), `"'-5"`);
  assert.equal(sanitizeCsvCell('@SUM(A1)'), `"'@SUM(A1)"`);
  assert.equal(sanitizeCsvCell('@username'), `"@username"`);
  assert.equal(sanitizeCsvCell('@creator_vn.99'), `"@creator_vn.99"`);
  assert.equal(sanitizeCsvCell('Normal "quoted" text'), `"Normal ""quoted"" text"`);

  // Finite numbers (including 0, decimals, and negative numbers) are unquoted without formula prefix
  assert.equal(sanitizeCsvCell(607671), '607671');
  assert.equal(sanitizeCsvCell(16.71), '16.71');
  assert.equal(sanitizeCsvCell(0), '0');
  assert.equal(sanitizeCsvCell(-5), '-5');

  // Non-finite numbers and null/undefined become empty unquoted cells
  assert.equal(sanitizeCsvCell(Number.NaN), '');
  assert.equal(sanitizeCsvCell(Number.POSITIVE_INFINITY), '');
  assert.equal(sanitizeCsvCell(Number.NEGATIVE_INFINITY), '');
  assert.equal(sanitizeCsvCell(null), '');
  assert.equal(sanitizeCsvCell(undefined), '');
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
  assert.ok(csv.includes(',1000,100,10,10,12,15,'));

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
  assert.ok(historyCsv.includes(',2000,200,10,"Video",20,'));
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
  assert.ok(csv.includes(',50000,5000,500,500,12,'));
  assert.ok(csv.includes(',32,"",'));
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
    audio: { format: string | null; tagged: boolean; musicTitle: string; musicAuthor: string };
  };
  assert.equal(parsedJson.id, '999888');
  assert.equal(parsedJson.createdAt, '');
  assert.equal(parsedJson.note, METADATA_URL_EXPIRY_NOTE);
  assert.deepEqual(parsedJson.hashtags, ['#amthuc', '#fyp']);
  assert.deepEqual(parsedJson.audio, {
    format: null,
    tagged: false,
    musicTitle: 'Nhạc nền gốc',
    musicAuthor: 'Chef Việt',
  });

  const parsedJsonWithAudio = JSON.parse(
    buildVideoMetadataJson(video, { format: 'm4a', tagged: false })
  ) as { audio: { format: string | null; tagged: boolean } };
  assert.equal(parsedJsonWithAudio.audio.format, 'm4a');
  assert.equal(parsedJsonWithAudio.audio.tagged, false);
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

test('detectAudioFormat distinguishes ID3 MP3, MPEG sync MP3, ftyp M4A, random, empty, and short buffers', () => {
  const id3Header = new Uint8Array([0x49, 0x44, 0x33, 0x04, 0x00, 0x00, 0x00, 0x00, 0x00, 0x23, 0x54, 0x53]);
  assert.equal(detectAudioFormat(id3Header), 'mp3');

  const mpegSync = new Uint8Array([0xff, 0xfb, 0x90, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00]);
  assert.equal(detectAudioFormat(mpegSync), 'mp3');

  // Invalid layer bits (layer === 00) must NOT be misclassified as mp3
  const invalidSync = new Uint8Array([0xff, 0xe0, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00]);
  assert.equal(detectAudioFormat(invalidSync), 'unknown');

  const m4aHeader = new Uint8Array([0x00, 0x00, 0x00, 0x1c, 0x66, 0x74, 0x79, 0x70, 0x4d, 0x34, 0x41, 0x20]);
  assert.equal(detectAudioFormat(m4aHeader), 'm4a');

  const randomBytes = new Uint8Array([0x12, 0x34, 0x56, 0x78, 0x9a, 0xbc, 0xde, 0xf0, 0x11, 0x22, 0x33, 0x44]);
  assert.equal(detectAudioFormat(randomBytes), 'unknown');

  assert.equal(detectAudioFormat(new Uint8Array(0)), 'unknown');
  assert.equal(detectAudioFormat(new Uint8Array([0x00, 0x01, 0x02])), 'unknown');
  assert.equal(replaceFilenameExtension('tikclean_demo_123_audio.mp3', 'm4a'), 'tikclean_demo_123_audio.m4a');
});

test('embedMp3Tags leaves M4A blob completely untouched (exact SHA-256 match) and never throws', async () => {
  const m4aBytes = new Uint8Array([
    0x00, 0x00, 0x00, 0x1c, 0x66, 0x74, 0x79, 0x70, 0x4d, 0x34, 0x41, 0x20,
    0x00, 0x00, 0x00, 0x00, 0x4d, 0x34, 0x41, 0x20, 0x6d, 0x70, 0x34, 0x32,
  ]);
  const originalBlob = new Blob([m4aBytes], { type: 'audio/mp4' });
  const beforeHash = crypto.createHash('sha256').update(m4aBytes).digest('hex');

  assert.equal(await isMp3Blob(originalBlob), false);

  const res = await embedMp3Tags(originalBlob, {
    title: 'Nhạc gốc tiếng Việt 🎵',
    artist: 'Tác giả (@demo)',
    comment: 'https://www.tiktok.com/@demo/video/123',
  });

  assert.equal(res.tagged, false);
  assert.equal(res.format, 'm4a');
  assert.equal(res.error, undefined);
  assert.equal(res.blob, originalBlob);

  const afterBytes = new Uint8Array(await res.blob.arrayBuffer());
  const afterHash = crypto.createHash('sha256').update(afterBytes).digest('hex');
  assert.equal(afterHash, beforeHash);
});

function parseId3v23Frames(bytes: Uint8Array): Map<string, string> {
  assert.equal(String.fromCharCode(bytes[0], bytes[1], bytes[2]), 'ID3');
  assert.equal(bytes[3], 3); // ID3v2.3
  const tagSize =
    ((bytes[6] & 0x7f) << 21) |
    ((bytes[7] & 0x7f) << 14) |
    ((bytes[8] & 0x7f) << 7) |
    (bytes[9] & 0x7f);

  const decoder = new TextDecoder('utf-16le');
  const frames = new Map<string, string>();
  let offset = 10;
  const end = 10 + tagSize;
  while (offset + 10 <= end) {
    const id = String.fromCharCode(bytes[offset], bytes[offset + 1], bytes[offset + 2], bytes[offset + 3]);
    const size =
      ((bytes[offset + 4] << 24) >>> 0) +
      (bytes[offset + 5] << 16) +
      (bytes[offset + 6] << 8) +
      bytes[offset + 7];
    if (size <= 0 || offset + 10 + size > end) break;
    const payload = bytes.subarray(offset + 10, offset + 10 + size);
    if (id === 'TIT2' || id === 'TPE1') {
      // [encoding=1][BOM FF FE][utf-16le text]
      frames.set(id, decoder.decode(payload.subarray(3)));
    } else if (id === 'COMM') {
      // [encoding=1][lang=3][short desc BOM+NUL=4][BOM FF FE][utf-16le text]
      frames.set(id, decoder.decode(payload.subarray(10)));
    }
    offset += 10 + size;
  }
  return frames;
}

test('embedMp3Tags writes valid ID3v2.3 UTF-16 frames for minimal MP3 with Vietnamese and emoji', async () => {
  // Minimal MPEG1 Layer III frame sync + payload bytes
  const minimalMp3 = new Uint8Array(64);
  minimalMp3[0] = 0xff;
  minimalMp3[1] = 0xfb;
  minimalMp3[2] = 0x90;
  minimalMp3[3] = 0x00;
  for (let i = 4; i < minimalMp3.length; i++) minimalMp3[i] = i;

  const mp3Blob = new Blob([minimalMp3], { type: 'audio/mpeg' });
  assert.equal(await isMp3Blob(mp3Blob), true);

  const expectedTitle = 'Nhạc nền Đường Về Nhà 🎵🔥';
  const expectedArtist = 'Đầu Bếp Việt (@chef_vn)';
  const expectedComment = 'https://www.tiktok.com/@chef_vn/video/7722724026845596936';

  const res = await embedMp3Tags(mp3Blob, {
    title: expectedTitle,
    artist: expectedArtist,
    comment: expectedComment,
  });

  assert.equal(res.tagged, true);
  assert.equal(res.format, 'mp3');
  assert.equal(res.error, undefined);

  const outBytes = new Uint8Array(await res.blob.arrayBuffer());
  assert.equal(detectAudioFormat(outBytes), 'mp3');

  const frames = parseId3v23Frames(outBytes);
  assert.equal(frames.get('TIT2'), expectedTitle);
  assert.equal(frames.get('TPE1'), expectedArtist);
  assert.equal(frames.get('COMM'), expectedComment);

  // Original MPEG audio payload must be preserved intact right after ID3v2 header
  const tagSize =
    ((outBytes[6] & 0x7f) << 21) |
    ((outBytes[7] & 0x7f) << 14) |
    ((outBytes[8] & 0x7f) << 7) |
    (outBytes[9] & 0x7f);
  const trailingAudio = outBytes.subarray(10 + tagSize);
  assert.deepEqual(trailingAudio, minimalMp3);
});

test('embedMp3Tags replaces existing ID3v2.4 on ffmpeg MP3 fixture, uses non-synchsafe big-endian frame sizes (>128B), and preserves MPEG payload SHA-256', async () => {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const fixturePath = path.join(__dirname, 'fixtures', 'sample-sine.mp3');
  const rawBytes = new Uint8Array(fs.readFileSync(fixturePath));

  // Fixture gốc có sẵn ID3v2.4 do ffmpeg tạo
  assert.equal(String.fromCharCode(rawBytes[0], rawBytes[1], rawBytes[2]), 'ID3');
  assert.equal(rawBytes[3], 4);
  const oldTagSize =
    ((rawBytes[6] & 0x7f) << 21) |
    ((rawBytes[7] & 0x7f) << 14) |
    ((rawBytes[8] & 0x7f) << 7) |
    (rawBytes[9] & 0x7f);
  const originalPayload = rawBytes.subarray(10 + oldTagSize);
  const originalPayloadSha = crypto.createHash('sha256').update(originalPayload).digest('hex');

  // Dùng tiêu đề dài > 100 ký tự để payload frame UTF-16LE > 200 byte (vượt 127, phân biệt rõ big-endian thường vs synchsafe)
  const longTitle =
    'Bản nhạc kiểm thử tiếng Việt có dấu đầy đủ 🎵🔥 — ' +
    'Đường về nhà thật đẹp cùng âm thanh trong trẻo không bị lỗi mã hóa ký tự đặc biệt';
  const artist = 'Tác giả mẫu (@fixture_vn)';
  const comment = 'https://www.tiktok.com/@fixture_vn/video/7722724026845596936';

  const res = await embedMp3Tags(new Blob([rawBytes], { type: 'audio/mpeg' }), {
    title: longTitle,
    artist,
    comment,
  });

  assert.equal(res.tagged, true);
  assert.equal(res.format, 'mp3');

  const outBytes = new Uint8Array(await res.blob.arrayBuffer());
  assert.equal(String.fromCharCode(outBytes[0], outBytes[1], outBytes[2]), 'ID3');
  assert.equal(outBytes[3], 3); // ID3v2.3

  // Bộ đọc độc lập: tag header = synchsafe 7-bit, frame header = uint32 big-endian thường (DataView.getUint32)
  const tagSize =
    ((outBytes[6] & 0x7f) << 21) |
    ((outBytes[7] & 0x7f) << 14) |
    ((outBytes[8] & 0x7f) << 7) |
    (outBytes[9] & 0x7f);
  const view = new DataView(outBytes.buffer, outBytes.byteOffset, outBytes.byteLength);
  let pos = 10;
  let sumFrameBytes = 0;
  const decoded = new Map<string, string>();
  const utf16Decoder = new TextDecoder('utf-16le');

  while (pos + 10 <= 10 + tagSize) {
    const id = String.fromCharCode(outBytes[pos], outBytes[pos + 1], outBytes[pos + 2], outBytes[pos + 3]);
    const frameSize = view.getUint32(pos + 4, false); // big-endian thường, KHÔNG synchsafe
    assert.ok(frameSize > 0);
    if (id === 'TIT2') {
      assert.ok(frameSize > 128, 'TIT2 frame payload must exceed 128 bytes to verify non-synchsafe big-endian');
    }
    const body = outBytes.subarray(pos + 10, pos + 10 + frameSize);
    assert.equal(body[0], 0x01); // UTF-16 with BOM
    if (id === 'TIT2' || id === 'TPE1') {
      assert.equal(body[1], 0xff);
      assert.equal(body[2], 0xfe);
      decoded.set(id, utf16Decoder.decode(body.subarray(3)));
    } else if (id === 'COMM') {
      const lang = String.fromCharCode(body[1], body[2], body[3]);
      assert.equal(lang, 'eng');
      assert.equal(body[6], 0x00);
      assert.equal(body[7], 0x00);
      assert.equal(body[8], 0xff);
      assert.equal(body[9], 0xfe);
      decoded.set(id, utf16Decoder.decode(body.subarray(10)));
    }
    pos += 10 + frameSize;
    sumFrameBytes += 10 + frameSize;
  }

  assert.equal(sumFrameBytes, tagSize);
  assert.equal(decoded.get('TIT2'), longTitle);
  assert.equal(decoded.get('TPE1'), artist);
  assert.equal(decoded.get('COMM'), comment);

  // Ngay sau ID3v2.3 không được có thêm header "ID3" nhân đôi và SHA-256 phần MPEG phải khớp 100%
  const newPayload = outBytes.subarray(10 + tagSize);
  assert.notEqual(String.fromCharCode(newPayload[0], newPayload[1], newPayload[2]), 'ID3');
  const newPayloadSha = crypto.createHash('sha256').update(newPayload).digest('hex');
  assert.equal(newPayloadSha, originalPayloadSha);
});
