export type AudioFormat = 'mp3' | 'm4a' | 'unknown';

export const MSG_AUDIO_TAGGED = 'Đã ghi thẻ ID3 vào file MP3.';
export const MSG_AUDIO_M4A =
  'File nhạc này là M4A nên chưa gắn được thẻ ID3. Đã tải file gốc. Thông tin video được lưu trong file JSON.';
export const MSG_AUDIO_UNKNOWN =
  'Không nhận dạng được định dạng nhạc. Đã tải file gốc.';

const MAX_TAG_FIELD_CHARS = 200;

const VALID_MP4_BRANDS = new Set([
  'M4A ',
  'M4B ',
  'M4P ',
  'M4V ',
  'isom',
  'iso2',
  'iso5',
  'iso6',
  'mp41',
  'mp42',
  'dash',
  'f4a ',
  'f4v ',
  'qt  ',
]);

/**
 * Phát hiện định dạng file nhạc dựa trên magic bytes (header 12 byte đầu).
 */
export function detectAudioFormat(bytes: Uint8Array): AudioFormat {
  if (!bytes || bytes.byteLength < 2) {
    return 'unknown';
  }

  // 1. MP3 có header ID3 ("ID3")
  if (
    bytes.byteLength >= 3 &&
    bytes[0] === 0x49 &&
    bytes[1] === 0x44 &&
    bytes[2] === 0x33
  ) {
    return 'mp3';
  }

  // 2. MP3 không có ID3: MPEG Audio frame sync (11 bit 1 liên tiếp + version & layer hợp lệ)
  if (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0) {
    const versionBits = (bytes[1] >> 3) & 0x03; // 01 = reserved
    const layerBits = (bytes[1] >> 1) & 0x03; // 00 = reserved
    if (versionBits !== 0x01 && layerBits !== 0x00) {
      return 'mp3';
    }
  }

  // 3. M4A / MP4 ISO Base Media container: bytes[4..7] === "ftyp"
  if (
    bytes.byteLength >= 12 &&
    bytes[4] === 0x66 &&
    bytes[5] === 0x74 &&
    bytes[6] === 0x79 &&
    bytes[7] === 0x70
  ) {
    const brand = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
    if (
      VALID_MP4_BRANDS.has(brand) ||
      brand.startsWith('M4A') ||
      brand.startsWith('M4B') ||
      brand.startsWith('mp4') ||
      brand.startsWith('iso')
    ) {
      return 'm4a';
    }
  }

  return 'unknown';
}

export async function isMp3Blob(blob: Blob): Promise<boolean> {
  try {
    if (!blob || blob.size < 2) return false;
    const buf = await blob.slice(0, 12).arrayBuffer();
    return detectAudioFormat(new Uint8Array(buf)) === 'mp3';
  } catch {
    return false;
  }
}

export function replaceFilenameExtension(filename: string, nextExt: string): string {
  const cleanExt = nextExt.replace(/^\.+/, '');
  if (!filename) return `tikclean_audio.${cleanExt}`;
  if (/\.[a-zA-Z0-9]{2,5}$/.test(filename)) {
    return filename.replace(/\.[a-zA-Z0-9]{2,5}$/, `.${cleanExt}`);
  }
  return `${filename}.${cleanExt}`;
}

export interface EmbedMp3TagsInput {
  title?: string;
  artist?: string;
  comment?: string;
}

export interface EmbedMp3TagsResult {
  blob: Blob;
  tagged: boolean;
  format: AudioFormat;
  error?: string;
}

function truncateUnicode(text: string | undefined, maxChars = MAX_TAG_FIELD_CHARS): string {
  if (!text) return '';
  const trimmed = String(text).trim();
  if (!trimmed) return '';
  return Array.from(trimmed).slice(0, maxChars).join('');
}

function encodeUtf16LeWithBom(text: string): Uint8Array {
  const out = new Uint8Array(2 + text.length * 2);
  out[0] = 0xff;
  out[1] = 0xfe;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    out[2 + i * 2] = code & 0xff;
    out[2 + i * 2 + 1] = (code >> 8) & 0xff;
  }
  return out;
}

function encodeSynchsafeInt(size: number): Uint8Array {
  return new Uint8Array([
    (size >> 21) & 0x7f,
    (size >> 14) & 0x7f,
    (size >> 7) & 0x7f,
    size & 0x7f,
  ]);
}

function buildId3v23Frame(frameId: string, payload: Uint8Array): Uint8Array {
  const frame = new Uint8Array(10 + payload.byteLength);
  for (let i = 0; i < 4; i++) {
    frame[i] = frameId.charCodeAt(i);
  }
  const len = payload.byteLength;
  frame[4] = (len >>> 24) & 0xff;
  frame[5] = (len >>> 16) & 0xff;
  frame[6] = (len >>> 8) & 0xff;
  frame[7] = len & 0xff;
  frame[8] = 0x00;
  frame[9] = 0x00;
  frame.set(payload, 10);
  return frame;
}

function buildTextFrame(frameId: string, value: string): Uint8Array {
  const utf16 = encodeUtf16LeWithBom(value);
  const payload = new Uint8Array(1 + utf16.byteLength);
  payload[0] = 0x01; // UTF-16 with BOM
  payload.set(utf16, 1);
  return buildId3v23Frame(frameId, payload);
}

function buildCommentFrame(value: string): Uint8Array {
  const utf16 = encodeUtf16LeWithBom(value);
  // [encoding=0x01][lang="eng"][empty short desc: BOM + 0x00 0x00][text UTF-16LE with BOM]
  const payload = new Uint8Array(1 + 3 + 4 + utf16.byteLength);
  payload[0] = 0x01;
  payload[1] = 0x65; // 'e'
  payload[2] = 0x6e; // 'n'
  payload[3] = 0x67; // 'g'
  payload[4] = 0xff;
  payload[5] = 0xfe;
  payload[6] = 0x00;
  payload[7] = 0x00;
  payload.set(utf16, 8);
  return buildId3v23Frame('COMM', payload);
}

function stripExistingId3v2(bytes: Uint8Array): Uint8Array {
  if (
    bytes.byteLength >= 10 &&
    bytes[0] === 0x49 &&
    bytes[1] === 0x44 &&
    bytes[2] === 0x33
  ) {
    const flags = bytes[5];
    const tagSize =
      ((bytes[6] & 0x7f) << 21) |
      ((bytes[7] & 0x7f) << 14) |
      ((bytes[8] & 0x7f) << 7) |
      (bytes[9] & 0x7f);
    const hasFooter = (flags & 0x10) !== 0;
    const totalSkip = 10 + tagSize + (hasFooter ? 10 : 0);
    if (totalSkip > 0 && totalSkip < bytes.byteLength) {
      return bytes.subarray(totalSkip);
    }
  }
  return bytes;
}

/**
 * Ghi thẻ ID3v2.3 (UTF-16LE hỗ trợ tiếng Việt & emoji) CHỈ KHI file là MP3 thật.
 * Với M4A hoặc định dạng khác: giữ nguyên blob gốc, không sửa bytes, không ném lỗi.
 */
export async function embedMp3Tags(
  blob: Blob,
  tags: EmbedMp3TagsInput
): Promise<EmbedMp3TagsResult> {
  let detectedFormat: AudioFormat = 'unknown';
  try {
    if (!blob || blob.size === 0) {
      return { blob, tagged: false, format: 'unknown', error: 'Empty audio blob' };
    }

    const headBuf = await blob.slice(0, 12).arrayBuffer();
    detectedFormat = detectAudioFormat(new Uint8Array(headBuf));
    if (detectedFormat !== 'mp3') {
      return { blob, tagged: false, format: detectedFormat };
    }

    const title = truncateUnicode(tags.title);
    const artist = truncateUnicode(tags.artist);
    const comment = truncateUnicode(tags.comment);

    const frames: Uint8Array[] = [];
    if (title) frames.push(buildTextFrame('TIT2', title));
    if (artist) frames.push(buildTextFrame('TPE1', artist));
    if (comment) frames.push(buildCommentFrame(comment));

    if (frames.length === 0) {
      return { blob, tagged: false, format: 'mp3' };
    }

    const fullBytes = new Uint8Array(await blob.arrayBuffer());
    const audioPayload = stripExistingId3v2(fullBytes);

    let framesTotalLen = 0;
    for (const f of frames) framesTotalLen += f.byteLength;

    const header = new Uint8Array(10);
    header[0] = 0x49; // 'I'
    header[1] = 0x44; // 'D'
    header[2] = 0x33; // '3'
    header[3] = 0x03; // ID3v2.3
    header[4] = 0x00;
    header[5] = 0x00;
    header.set(encodeSynchsafeInt(framesTotalLen), 6);

    const out = new Uint8Array(header.byteLength + framesTotalLen + audioPayload.byteLength);
    let offset = 0;
    out.set(header, offset);
    offset += header.byteLength;
    for (const f of frames) {
      out.set(f, offset);
      offset += f.byteLength;
    }
    out.set(audioPayload, offset);

    return {
      blob: new Blob([out], { type: 'audio/mpeg' }),
      tagged: true,
      format: 'mp3',
    };
  } catch (err) {
    return {
      blob,
      tagged: false,
      format: detectedFormat,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
