import {
  BarChart3,
  Check,
  Copy,
  Download,
  FileText,
  Hash,
  Loader2,
  Scissors,
  Sparkles,
  VolumeX,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { RefObject } from 'react';
import type {
  ResolvedVideo,
  StudioAspectRatio,
  StudioFormat,
  StudioProcessOptions,
  TranscriptResult,
} from '../types/tiktok';
import {
  calculateEngagementMetrics,
  extractHashtags,
  extractMentions,
  triggerTextFileDownload,
} from '../utils/creatorKit';
import { buildDownloadFilename, formatCompactNumber } from '../utils/tiktokUrl';

interface StudioToolsPanelProps {
  video: ResolvedVideo;
  videoRef: RefObject<HTMLVideoElement | null>;
  activeDownloadLabel: string | null;
  downloadProgress: number | null;
  resolveApiUrl: (rawUrl: string) => string;
  onStartStudioJob: (
    options: StudioProcessOptions,
    label: string,
    filename: string
  ) => void;
}

export function StudioToolsPanel({
  video,
  videoRef,
  activeDownloadLabel,
  downloadProgress,
  resolveApiUrl,
  onStartStudioJob,
}: StudioToolsPanelProps) {
  const maxDuration = Math.max(1, Math.ceil(video.duration || 30));
  const [activeTab, setActiveTab] = useState<'studio' | 'creator'>(
    video.isSlideshow ? 'creator' : 'studio'
  );

  // Studio Trim / GIF / MP3 / B-Roll state
  const [format, setFormat] = useState<StudioFormat>('mp4');
  const [targetRes, setTargetRes] = useState<720 | 1080 | 1440 | 2160>(1080);
  const [startSec, setStartSec] = useState<number>(0);
  const [endSec, setEndSec] = useState<number>(maxDuration);
  const [mute, setMute] = useState<boolean>(false);
  const [aspect, setAspect] = useState<StudioAspectRatio>('original');

  // Creator Kit & AI Transcript state
  const [copiedTags, setCopiedTags] = useState(false);
  const [copiedTranscript, setCopiedTranscript] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [transcriptError, setTranscriptError] = useState<string | null>(null);
  const [transcriptResult, setTranscriptResult] = useState<TranscriptResult | null>(null);

  useEffect(() => {
    const dur = Math.max(1, Math.ceil(video.duration || 30));
    setStartSec(0);
    setEndSec(dur);
    setFormat('mp4');
    setMute(false);
    setAspect('original');
    setActiveTab(video.isSlideshow ? 'creator' : 'studio');
    setTranscriptResult(null);
    setTranscriptError(null);
  }, [video.id, video.duration, video.isSlideshow]);

  const metrics = calculateEngagementMetrics(video.stats);
  const hashtags = extractHashtags(video.title);
  const mentions = extractMentions(video.title);

  const safeEndSec = Math.max(Number((startSec + 0.5).toFixed(1)), Math.min(maxDuration, endSec));
  const clipDuration = Number(Math.max(0.5, safeEndSec - startSec).toFixed(1));
  const isTrimmed = startSec > 0 || safeEndSec < maxDuration;
  const gifClamped = format === 'gif' && clipDuration > 15;

  const setMarkFromPlayer = (which: 'start' | 'end') => {
    const current = videoRef.current?.currentTime;
    if (typeof current !== 'number' || !Number.isFinite(current)) return;
    const rounded = Number(current.toFixed(1));
    if (which === 'start') {
      const nextStart = Math.max(0, Math.min(maxDuration - 0.5, rounded));
      setStartSec(nextStart);
      if (endSec <= nextStart) {
        setEndSec(Math.min(maxDuration, Number((nextStart + 5).toFixed(1))));
      }
    } else {
      const nextEnd = Math.min(maxDuration, Math.max(startSec + 0.5, rounded));
      setEndSec(nextEnd);
    }
  };

  const handleRunStudioExport = () => {
    const suffixParts: string[] = [];
    if (format === 'gif') suffixParts.push('gif');
    else if (format === 'mp3') suffixParts.push('ringtone');
    else {
      suffixParts.push(`${targetRes}p`);
      if (aspect !== 'original') suffixParts.push(aspect.replace(':', 'x'));
      if (mute) suffixParts.push('mute');
    }
    if (isTrimmed) suffixParts.push(`${Math.floor(startSec)}s-${Math.ceil(safeEndSec)}s`);

    const filename = buildDownloadFilename(
      video.author.uniqueId,
      video.id,
      suffixParts.join('-'),
      format
    );

    const label =
      format === 'gif'
        ? 'Ảnh động GIF'
        : format === 'mp3'
          ? 'Nhạc chuông MP3'
          : `Studio MP4 ${targetRes}p`;

    onStartStudioJob(
      {
        format,
        targetRes,
        startSec: isTrimmed || format === 'gif' ? startSec : undefined,
        endSec: isTrimmed || format === 'gif' ? safeEndSec : undefined,
        mute: format === 'mp4' ? mute : false,
        aspect: format === 'mp4' ? aspect : 'original',
      },
      label,
      filename
    );
  };

  const handleCopyHashtags = async () => {
    if (hashtags.length === 0) return;
    try {
      await navigator.clipboard.writeText(hashtags.join(' '));
      setCopiedTags(true);
      window.setTimeout(() => setCopiedTags(false), 1800);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const handleTranscribe = async () => {
    const encodedTarget = video.audioEncodedUrl || video.bestSourceEncodedUrl;
    if (!encodedTarget) {
      setTranscriptError('Không tìm thấy luồng âm thanh để bóc tách lời thoại.');
      return;
    }

    setIsTranscribing(true);
    setTranscriptError(null);

    try {
      const res = await fetch(resolveApiUrl('./api/transcribe'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          u: encodedTarget,
          duration: video.duration || 15,
        }),
      });
      const payload = (await res.json().catch(() => ({}))) as Partial<TranscriptResult> & {
        error?: string;
      };
      if (!res.ok || !payload.transcript) {
        throw new Error(payload.error || 'Không thể bóc tách lời thoại từ video này.');
      }
      setTranscriptResult({
        transcript: payload.transcript,
        srt: payload.srt || '',
        hookSummary: payload.hookSummary || '',
      });
    } catch (err) {
      setTranscriptError(
        err instanceof Error ? err.message : 'Lỗi bóc tách lời thoại bằng AI.'
      );
    } finally {
      setIsTranscribing(false);
    }
  };

  const handleCopyTranscript = async () => {
    if (!transcriptResult?.transcript) return;
    try {
      await navigator.clipboard.writeText(transcriptResult.transcript);
      setCopiedTranscript(true);
      window.setTimeout(() => setCopiedTranscript(false), 1800);
    } catch {
      // Ignore clipboard errors
    }
  };

  const handleDownloadSrt = () => {
    if (!transcriptResult?.srt) return;
    const filename = buildDownloadFilename(video.author.uniqueId, video.id, 'subtitles', 'srt');
    triggerTextFileDownload(transcriptResult.srt, filename, 'application/x-subrip;charset=utf-8');
  };

  const isStudioBusy = Boolean(activeDownloadLabel);

  return (
    <div className="mt-6 border-t border-white/10 pt-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Công cụ Studio nâng cao"
          className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-slate-950/80 p-1"
        >
          {!video.isSlideshow ? (
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'studio'}
              onClick={() => setActiveTab('studio')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                activeTab === 'studio'
                  ? 'bg-rose-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Scissors className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Cắt Clip · GIF · B-Roll</span>
            </button>
          ) : null}
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'creator'}
            onClick={() => setActiveTab('creator')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
              activeTab === 'creator'
                ? 'bg-rose-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Creator Kit · Lời thoại SRT</span>
          </button>
        </div>

        <span className="font-mono text-[11px] text-slate-400 tabular-nums">
          {activeTab === 'studio'
            ? `Đoạn chọn: ${startSec.toFixed(1)}s → ${safeEndSec.toFixed(1)}s (${clipDuration}s)`
            : `Tương tác: ${metrics.engagementRate}% · ${metrics.tierLabel}`}
        </span>
      </div>

      {activeTab === 'studio' && !video.isSlideshow ? (
        <div className="mt-4 space-y-4 rounded-2xl border border-white/10 bg-slate-950/60 p-4 sm:p-5">
          {!video.ffmpegAvailable ? (
            <p className="rounded-xl border border-amber-500/25 bg-amber-950/30 px-3.5 py-2.5 text-xs text-amber-200/90">
              Tính năng Cắt video, xuất GIF, cắt nhạc chuông MP3 và đổi khung hình 16:9 / 1:1 cần máy chủ Backend có FFmpeg (Docker / Render / VPS).
            </p>
          ) : null}

          {/* Format selector */}
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: 'mp4', label: 'Video MP4', sub: 'Cắt + B-Roll' },
                { id: 'gif', label: 'Ảnh động GIF', sub: 'Tối đa 15 giây' },
                { id: 'mp3', label: 'Nhạc chuông MP3', sub: 'Cắt 192kbps' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFormat(opt.id)}
                className={`rounded-xl border px-3 py-2.5 text-left transition cursor-pointer ${
                  format === opt.id
                    ? 'border-rose-500/80 bg-rose-950/30 text-white'
                    : 'border-white/10 bg-slate-900/60 text-slate-300 hover:border-white/20'
                }`}
              >
                <div className="text-xs font-semibold">{opt.label}</div>
                <div className="mt-0.5 text-[11px] text-slate-400">{opt.sub}</div>
              </button>
            ))}
          </div>

          {/* Trim Range Controls */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-white/5 bg-slate-900/50 p-3">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="studio-trim-start" className="font-medium text-slate-300">
                  Bắt đầu (giây)
                </label>
                <button
                  type="button"
                  onClick={() => setMarkFromPlayer('start')}
                  className="text-[11px] font-medium text-cyan-400 hover:text-cyan-300 cursor-pointer"
                >
                  Lấy mốc đang xem
                </button>
              </div>
              <div className="mt-2 flex items-center gap-2.5">
                <input
                  id="studio-trim-start"
                  type="range"
                  min={0}
                  max={Math.max(0.5, maxDuration - 0.5)}
                  step={0.5}
                  value={startSec}
                  onChange={(e) => {
                    const next = Number(e.target.value);
                    setStartSec(next);
                    if (endSec <= next) {
                      setEndSec(Math.min(maxDuration, next + 1));
                    }
                  }}
                  className="w-full accent-rose-500 cursor-pointer"
                />
                <span className="w-12 text-right font-mono text-xs text-white tabular-nums">
                  {startSec.toFixed(1)}s
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-white/5 bg-slate-900/50 p-3">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="studio-trim-end" className="font-medium text-slate-300">
                  Kết thúc (giây)
                </label>
                <button
                  type="button"
                  onClick={() => setMarkFromPlayer('end')}
                  className="text-[11px] font-medium text-cyan-400 hover:text-cyan-300 cursor-pointer"
                >
                  Lấy mốc đang xem
                </button>
              </div>
              <div className="mt-2 flex items-center gap-2.5">
                <input
                  id="studio-trim-end"
                  type="range"
                  min={0.5}
                  max={maxDuration}
                  step={0.5}
                  value={safeEndSec}
                  onChange={(e) => {
                    const next = Number(e.target.value);
                    setEndSec(Math.max(startSec + 0.5, next));
                  }}
                  className="w-full accent-rose-500 cursor-pointer"
                />
                <span className="w-12 text-right font-mono text-xs text-white tabular-nums">
                  {safeEndSec.toFixed(1)}s
                </span>
              </div>
            </div>
          </div>

          {gifClamped ? (
            <p className="text-[11px] text-amber-300">
              GIF tự động giới hạn tối đa 15 giây đầu tính từ điểm bắt đầu ({startSec.toFixed(1)}s →{' '}
              {Math.min(maxDuration, startSec + 15).toFixed(1)}s) để đảm bảo mượt và nhẹ.
            </p>
          ) : null}

          {/* B-Roll Toggles (only for MP4) */}
          {format === 'mp4' ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-white/5 bg-slate-900/50 p-3">
                <label
                  htmlFor="studio-mp4-res"
                  className="block text-[11px] font-medium text-slate-400"
                >
                  Độ phân giải xuất
                </label>
                <select
                  id="studio-mp4-res"
                  value={targetRes}
                  onChange={(e) =>
                    setTargetRes(Number(e.target.value) as 720 | 1080 | 1440 | 2160)
                  }
                  className="mt-1.5 w-full rounded-lg border border-white/10 bg-slate-950 px-2.5 py-1.5 text-xs font-medium text-white focus:border-rose-500 focus:outline-none"
                >
                  <option value={720}>720p HD (Nhanh)</option>
                  <option value={1080}>1080p Full HD</option>
                  <option value={1440}>2K Quad HD (1440p)</option>
                  <option value={2160}>4K Ultra HD (2160p)</option>
                </select>
              </div>

              <div className="rounded-xl border border-white/5 bg-slate-900/50 p-3">
                <label
                  htmlFor="studio-aspect"
                  className="block text-[11px] font-medium text-slate-400"
                >
                  Khung hình (Editor)
                </label>
                <select
                  id="studio-aspect"
                  value={aspect}
                  onChange={(e) => setAspect(e.target.value as StudioAspectRatio)}
                  className="mt-1.5 w-full rounded-lg border border-white/10 bg-slate-950 px-2.5 py-1.5 text-xs font-medium text-white focus:border-rose-500 focus:outline-none"
                >
                  <option value="original">Giữ nguyên gốc (9:16)</option>
                  <option value="16:9">16:9 YouTube (Nền mờ)</option>
                  <option value="1:1">1:1 Vuông (Nền mờ)</option>
                </select>
              </div>

              <label className="flex items-center justify-between gap-2 rounded-xl border border-white/5 bg-slate-900/50 p-3 cursor-pointer select-none">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-white">
                    <VolumeX className="h-3.5 w-3.5 text-rose-400" aria-hidden="true" />
                    <span>Tắt tiếng B-Roll</span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    Xóa track âm thanh (-an)
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={mute}
                  onChange={(e) => setMute(e.target.checked)}
                  className="h-4 w-4 accent-rose-500 cursor-pointer"
                />
              </label>
            </div>
          ) : null}

          <button
            type="button"
            disabled={isStudioBusy || !video.ffmpegAvailable || !video.bestSourceEncodedUrl}
            onClick={handleRunStudioExport}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-white/10 border border-white/15 px-4 py-3 text-xs sm:text-sm font-semibold text-white hover:bg-rose-600 hover:border-rose-500 disabled:opacity-50 disabled:cursor-not-allowed transition-all cursor-pointer"
          >
            {isStudioBusy ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>
                  Đang xử lý Studio
                  {downloadProgress !== null ? ` (${downloadProgress}%)` : '...'}
                </span>
              </>
            ) : (
              <>
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>
                  {format === 'gif'
                    ? `Tạo & Tải Ảnh Động GIF (${Math.min(15, clipDuration)}s)`
                    : format === 'mp3'
                      ? `Cắt & Tải Nhạc Chuông MP3 (${clipDuration}s)`
                      : `Xuất Studio MP4 ${targetRes}p${aspect !== 'original' ? ` · ${aspect}` : ''}${mute ? ' · Không tiếng' : ''}`}
                </span>
              </>
            )}
          </button>
        </div>
      ) : (
        <div className="mt-4 space-y-4 rounded-2xl border border-white/10 bg-slate-950/60 p-4 sm:p-5">
          {/* Engagement Rate Breakdown */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-white/5 bg-slate-900/60 p-3">
              <p className="text-[11px] text-slate-400">Tỷ lệ tương tác (ER)</p>
              <p className="mt-1 font-mono text-lg font-bold text-emerald-400 tabular-nums">
                {metrics.engagementRate}%
              </p>
              <p className="text-[11px] text-slate-400">{metrics.tierLabel}</p>
            </div>
            <div className="rounded-xl border border-white/5 bg-slate-900/60 p-3">
              <p className="text-[11px] text-slate-400">Tỷ lệ Tim / View</p>
              <p className="mt-1 font-mono text-base font-semibold text-white tabular-nums">
                {metrics.likeRate}%
              </p>
              <p className="font-mono text-[11px] text-slate-500 tabular-nums">
                {formatCompactNumber(video.stats.likes)} tim
              </p>
            </div>
            <div className="rounded-xl border border-white/5 bg-slate-900/60 p-3">
              <p className="text-[11px] text-slate-400">Bình luận / View</p>
              <p className="mt-1 font-mono text-base font-semibold text-white tabular-nums">
                {metrics.commentRate}%
              </p>
              <p className="font-mono text-[11px] text-slate-500 tabular-nums">
                {formatCompactNumber(video.stats.comments)} cmt
              </p>
            </div>
            <div className="rounded-xl border border-white/5 bg-slate-900/60 p-3">
              <p className="text-[11px] text-slate-400">Chia sẻ / View</p>
              <p className="mt-1 font-mono text-base font-semibold text-white tabular-nums">
                {metrics.shareRate}%
              </p>
              <p className="font-mono text-[11px] text-slate-500 tabular-nums">
                {formatCompactNumber(video.stats.shares)} share
              </p>
            </div>
          </div>

          {/* Hashtags & Mentions Extractor */}
          <div className="rounded-xl border border-white/5 bg-slate-900/50 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                <Hash className="h-3.5 w-3.5 text-rose-400" aria-hidden="true" />
                <span>Hashtag &amp; Nhắc tên ({hashtags.length + mentions.length})</span>
              </div>
              {hashtags.length > 0 ? (
                <button
                  type="button"
                  onClick={() => void handleCopyHashtags()}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:bg-white/10 transition cursor-pointer"
                >
                  {copiedTags ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-400" aria-hidden="true" />
                      <span>Đã chép Hashtag</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" aria-hidden="true" />
                      <span>Chép toàn bộ Hashtag</span>
                    </>
                  )}
                </button>
              ) : null}
            </div>
            {hashtags.length > 0 || mentions.length > 0 ? (
              <p className="mt-2 font-mono text-xs leading-relaxed text-cyan-300/90 break-words">
                {[...hashtags, ...mentions].join(' · ')}
              </p>
            ) : (
              <p className="mt-1.5 text-xs text-slate-500">
                Video này không gắn hashtag hoặc nhắc tên trong phần mô tả.
              </p>
            )}
          </div>

          {/* AI Speech-to-Text & SRT Subtitle Extractor */}
          <div className="rounded-xl border border-white/10 bg-slate-900/60 p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                  <Sparkles className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                  <span>Bóc tách lời thoại &amp; Xuất phụ đề chuẩn CapCut (.SRT)</span>
                </div>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  Tự động nhận diện giọng nói trong video để nghiên cứu kịch bản Hook và tạo tệp phụ đề .SRT.
                </p>
              </div>
              <button
                type="button"
                disabled={isTranscribing}
                onClick={() => void handleTranscribe()}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-rose-600 to-rose-500 px-3.5 py-2 text-xs font-semibold text-white shadow-md shadow-rose-600/20 hover:opacity-95 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isTranscribing ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    <span>Đang bóc tách...</span>
                  </>
                ) : (
                  <>
                    <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{transcriptResult ? 'Bóc tách lại' : 'Bóc tách lời thoại & SRT'}</span>
                  </>
                )}
              </button>
            </div>

            {transcriptError ? (
              <p className="mt-3 rounded-lg border border-rose-500/30 bg-rose-950/40 px-3 py-2 text-xs text-rose-300">
                {transcriptError}
              </p>
            ) : null}

            {transcriptResult ? (
              <div className="mt-3.5 space-y-3 border-t border-white/10 pt-3.5">
                {transcriptResult.hookSummary ? (
                  <div className="rounded-lg border border-amber-400/20 bg-amber-950/25 px-3 py-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-300">
                      Câu mở đầu (Hook):
                    </span>
                    <p className="mt-0.5 text-xs text-amber-100">
                      “{transcriptResult.hookSummary}”
                    </p>
                  </div>
                ) : null}

                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Nội dung lời thoại
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleCopyTranscript()}
                        className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:bg-white/10 cursor-pointer"
                      >
                        {copiedTranscript ? (
                          <>
                            <Check className="h-3 w-3 text-emerald-400" aria-hidden="true" />
                            <span>Đã chép</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" aria-hidden="true" />
                            <span>Chép lời thoại</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={handleDownloadSrt}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600/90 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-500 cursor-pointer"
                      >
                        <Download className="h-3 w-3" aria-hidden="true" />
                        <span>Tải phụ đề .SRT</span>
                      </button>
                    </div>
                  </div>
                  <div className="max-h-40 overflow-y-auto rounded-xl border border-white/5 bg-slate-950/80 p-3 text-xs leading-relaxed text-slate-200 whitespace-pre-wrap">
                    {transcriptResult.transcript}
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
