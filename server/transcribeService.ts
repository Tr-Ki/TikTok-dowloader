import { GoogleGenAI } from '@google/genai';
import type { Request, Response } from 'express';
import {
  assertSafeUpstreamUrl,
  normalizeUpstreamMediaUrl,
} from './tiktokService.ts';

const MAX_TRANSCRIBE_AUDIO_BYTES = 12 * 1024 * 1024; // 12 MB cap

let sharedAiClient: GoogleGenAI | null = null;

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return null;
  if (!sharedAiClient) {
    sharedAiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return sharedAiClient;
}

function formatSrtTimestamp(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = Math.floor(safe % 60);
  const ms = Math.round((safe - Math.floor(safe)) * 1000);
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')},${String(Math.min(999, ms)).padStart(3, '0')}`;
}

export function buildSrtFromTranscript(transcript: string, totalDurationSec: number): string {
  const cleaned = transcript.replace(/\r/g, '').trim();
  if (!cleaned) return '';

  const rawLines = cleaned
    .split(/\n+|(?<=[.!?。！？])\s+/)
    .map((line) => line.trim())
    .filter(Boolean);

  const lines = rawLines.length > 0 ? rawLines : [cleaned];
  const duration = Math.max(lines.length * 2, Number.isFinite(totalDurationSec) && totalDurationSec > 0 ? totalDurationSec : lines.length * 3);
  const totalChars = lines.reduce((acc, l) => acc + Math.max(1, l.length), 0);

  let cursor = 0;
  const blocks: string[] = [];
  lines.forEach((line, idx) => {
    const share = Math.max(1, line.length) / totalChars;
    const segDuration = Math.max(1.2, duration * share);
    const start = cursor;
    const end = idx === lines.length - 1 ? Math.max(start + 1, duration) : Math.min(duration, start + segDuration);
    cursor = end;
    blocks.push(
      `${idx + 1}\n${formatSrtTimestamp(start)} --> ${formatSrtTimestamp(end)}\n${line}`
    );
  });

  return blocks.join('\n\n') + '\n';
}

export function extractOpeningHook(transcript: string): string {
  const cleaned = transcript.replace(/\s+/g, ' ').trim();
  if (!cleaned) {
    return 'Video chủ yếu dùng nhạc nền hoặc không có lời thoại rõ ràng.';
  }
  const firstSentence = cleaned.split(/(?<=[.!?])\s+/)[0] || cleaned;
  return firstSentence.length > 160 ? `${firstSentence.slice(0, 157)}...` : firstSentence;
}

export async function handleTranscribeRequest(req: Request, res: Response): Promise<void> {
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error:
        'Tính năng bóc tách lời thoại chưa khả dụng vì máy chủ chưa cấu hình GEMINI_API_KEY.',
    });
    return;
  }

  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const encoded = typeof body.u === 'string' ? body.u.trim() : '';
  const durationSec = typeof body.duration === 'number' && Number.isFinite(body.duration) ? body.duration : 30;

  if (!encoded) {
    res.status(400).json({ error: 'Thiếu tham số âm thanh để bóc tách lời thoại.' });
    return;
  }

  let decodedUrl = '';
  try {
    decodedUrl = Buffer.from(encoded, 'base64url').toString('utf8');
  } catch {
    res.status(400).json({ error: 'Liên kết âm thanh không hợp lệ.' });
    return;
  }

  const normalizedUrl = normalizeUpstreamMediaUrl(decodedUrl);
  if (!normalizedUrl) {
    res.status(403).json({
      error: 'Máy chủ âm thanh không nằm trong danh sách TikTok CDN được phép.',
    });
    return;
  }

  try {
    await assertSafeUpstreamUrl(normalizedUrl);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 25_000);
    let upstream: globalThis.Response;
    try {
      upstream = await fetch(normalizedUrl, {
        method: 'GET',
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
          Referer: 'https://www.tiktok.com/',
        },
        redirect: 'follow',
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeout);
    }

    if (upstream.url) {
      await assertSafeUpstreamUrl(upstream.url);
    }

    if (!upstream.ok) {
      res.status(502).json({ error: 'Không thể tải luồng âm thanh từ TikTok CDN.' });
      return;
    }

    const declaredLen = Number(upstream.headers.get('content-length') || 0);
    if (declaredLen > MAX_TRANSCRIBE_AUDIO_BYTES) {
      res.status(413).json({ error: 'Tệp âm thanh vượt quá giới hạn 12 MB để tách lời thoại.' });
      return;
    }

    const arrayBuf = await upstream.arrayBuffer();
    if (arrayBuf.byteLength === 0) {
      res.status(502).json({ error: 'Tệp âm thanh bị rỗng.' });
      return;
    }
    if (arrayBuf.byteLength > MAX_TRANSCRIBE_AUDIO_BYTES) {
      res.status(413).json({ error: 'Tệp âm thanh vượt quá giới hạn 12 MB để tách lời thoại.' });
      return;
    }

    const ctHeader = (upstream.headers.get('content-type') || 'audio/mp3').split(';')[0].trim().toLowerCase();
    const mimeType =
      ctHeader.startsWith('audio/') || ctHeader.startsWith('video/')
        ? ctHeader
        : 'audio/mp3';

    const base64Audio = Buffer.from(arrayBuf).toString('base64');

    const response = await ai.models.generateContent({
      model: 'gemini-3.5-transcribe',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType,
              data: base64Audio,
            },
          },
          {
            text: 'Transcribe the spoken words accurately in the original language. Separate natural sentences with line breaks.',
          },
        ],
      },
    });

    const transcript = (response.text || '').trim();
    const srt = buildSrtFromTranscript(transcript, durationSec);
    const hookSummary = extractOpeningHook(transcript);

    res.status(200).json({
      transcript: transcript || 'Không phát hiện lời thoại rõ ràng trong bản âm thanh này.',
      srt,
      hookSummary,
    });
  } catch (err) {
    console.error('[TikClean] Transcription failed:', err);
    const msg =
      err instanceof Error ? err.message : 'Không thể bóc tách lời thoại từ video này.';
    res.status(502).json({ error: msg });
  }
}
