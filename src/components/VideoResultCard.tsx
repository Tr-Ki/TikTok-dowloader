import {
  Bookmark,
  BookmarkCheck,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  FileJson,
  FileSpreadsheet,
  Film,
  FolderArchive,
  Image as ImageIcon,
  Loader2,
  Music,
  User,
} from 'lucide-react';
import JSZip from 'jszip';
import { useEffect, useRef, useState } from 'react';
import type {
  ReadyDownloadInfo,
  ResolvedVideo,
  StudioProcessOptions,
  VideoResolutionOption,
} from '../types/tiktok';
import {
  buildVideoMetadataCsv,
  buildVideoMetadataJson,
  COLLECTION_FOLDERS,
  MSG_AUDIO_M4A,
  MSG_AUDIO_TAGGED,
  MSG_AUDIO_UNKNOWN,
  triggerJsonFileDownload,
  triggerTextFileDownload,
  type AudioFormat,
  type EmbedMp3TagsInput,
} from '../utils/creatorKit';
import {
  buildVideoStatsDisplay,
  DEFAULT_COLLECTION_FOLDER,
  type CollectionItem,
} from '../utils/collections';
import {
  buildDownloadFilename,
  buildFilenameFromTemplate,
  extractFilenameFromDownloadUrl,
  FILENAME_TEMPLATES,
  formatDuration,
  formatFileSize,
} from '../utils/tiktokUrl';
import { StudioToolsPanel } from './StudioToolsPanel';

interface DownloadTriggerOptions {
  isTranscode?: boolean;
  filename?: string;
  isAudio?: boolean;
  audioMeta?: EmbedMp3TagsInput;
  onAudioResolved?: (info: { format: AudioFormat; tagged: boolean }) => void;
}

interface VideoResultCardProps {
  video: ResolvedVideo;
  resolveApiUrl: (rawUrl: string) => string;
  onTriggerDownload: (url: string, label: string, options?: DownloadTriggerOptions) => void;
  onStartStudioJob: (
    options: StudioProcessOptions,
    label: string,
    filename: string
  ) => void;
  onStartSlideshowJob: (secondsPerSlide: number) => void;
  activeDownloadLabel: string | null;
  downloadElapsedSec?: number;
  downloadProgress?: number | null;
  downloadError?: string | null;
  readyDownload?: ReadyDownloadInfo | null;
  collectionFolders?: string[];
  savedCollectionItem?: CollectionItem | null;
  onSaveToCollection?: (
    video: ResolvedVideo,
    folder: string
  ) => { ok: boolean; error?: string; updatedExisting?: boolean };
}

function getDefaultResolutionId(options: VideoResolutionOption[]): string {
  const rec = options.find((opt) => opt.recommended);
  if (rec) return rec.id;
  const firstCompat = options.find((opt) => opt.isCompatibleWindows);
  return (firstCompat || options[0])?.id || '';
}

export function VideoResultCard({
  video,
  resolveApiUrl,
  onTriggerDownload,
  onStartStudioJob,
  onStartSlideshowJob,
  activeDownloadLabel,
  downloadElapsedSec = 0,
  downloadProgress = null,
  downloadError = null,
  readyDownload = null,
  collectionFolders,
  savedCollectionItem = null,
  onSaveToCollection,
}: VideoResultCardProps) {
  const [previewMode, setPreviewMode] = useState<'clean' | 'watermark'>('clean');
  const [slideIndex, setSlideIndex] = useState(0);
  const [coverFailed, setCoverFailed] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [copiedSource, setCopiedSource] = useState(false);
  const [videoCodecIssue, setVideoCodecIssue] = useState(false);

  // Frame Grabber state
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [capturedFrame, setCapturedFrame] = useState<{
    url: string;
    filename: string;
    width: number;
    height: number;
    timestamp: string;
  } | null>(null);
  const [frameError, setFrameError] = useState<string | null>(null);

  // Slideshow ZIP & MP4 stitcher state
  const [zipProgress, setZipProgress] = useState<string | null>(null);
  const [coverZipProgress, setCoverZipProgress] = useState<string | null>(null);
  const [secondsPerSlide, setSecondsPerSlide] = useState<number>(2.5);
  const [filenameTemplate, setFilenameTemplate] = useState<string>('default');
  const [audioStatus, setAudioStatus] = useState<{
    format: AudioFormat;
    tagged: boolean;
  } | null>(null);
  const availableFolders =
    collectionFolders && collectionFolders.length > 0
      ? collectionFolders
      : [...COLLECTION_FOLDERS];
  const [selectedSaveFolder, setSelectedSaveFolder] = useState<string>(
    () => savedCollectionItem?.folder || DEFAULT_COLLECTION_FOLDER
  );
  const [saveFeedback, setSaveFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const statsDisplay = buildVideoStatsDisplay(video.stats);

  const resolutionOptions = video.resolutionOptions || [];
  const [selectedResId, setSelectedResId] = useState<string>(() =>
    getDefaultResolutionId(resolutionOptions)
  );

  useEffect(() => {
    setSelectedResId(getDefaultResolutionId(video.resolutionOptions || []));
    setSlideIndex(0);
    setCoverFailed(false);
    setVideoCodecIssue(false);
    setFrameError(null);
    setAudioStatus(null);
    setSaveFeedback(null);
    setSelectedSaveFolder(savedCollectionItem?.folder || DEFAULT_COLLECTION_FOLDER);
    setCapturedFrame((prev) => {
      if (prev?.url) URL.revokeObjectURL(prev.url);
      return null;
    });
  }, [video.id, video.resolutionOptions]);

  useEffect(() => {
    return () => {
      if (capturedFrame?.url) {
        URL.revokeObjectURL(capturedFrame.url);
      }
    };
  }, [capturedFrame]);

  const selectedResolution =
    resolutionOptions.find((opt) => opt.id === selectedResId) ||
    resolutionOptions[0] ||
    null;

  const isHdHevc = video.codecs?.hd === 'hevc';
  const activeVideoSrc =
    previewMode === 'watermark' && video.wmStreamUrl
      ? video.wmStreamUrl
      : video.streamUrl;

  const handleCopySource = async () => {
    try {
      await navigator.clipboard.writeText(video.sourceUrl);
      setCopiedSource(true);
      setTimeout(() => setCopiedSource(false), 1800);
    } catch {
      // Ignore clipboard permission denial
    }
  };

  const handleStepFrame = (deltaSec: number) => {
    const el = videoRef.current;
    if (!el) return;
    const maxDur = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : video.duration || 60;
    el.pause();
    el.currentTime = Math.min(maxDur, Math.max(0, el.currentTime + deltaSec));
  };

  const handleCaptureFrame = () => {
    const el = videoRef.current;
    if (!el || el.videoWidth === 0 || el.videoHeight === 0) {
      setFrameError('Hãy nhấn phát hoặc đợi video tải xong khung hình đầu tiên trước khi chụp.');
      return;
    }
    setFrameError(null);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = el.videoWidth;
      canvas.height = el.videoHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        setFrameError('Trình duyệt không hỗ trợ dựng ảnh Canvas.');
        return;
      }
      ctx.drawImage(el, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((blob) => {
        if (!blob) {
          setFrameError('Không thể trích xuất khung hình PNG.');
          return;
        }
        const sec = Number((el.currentTime || 0).toFixed(1));
        const filename = buildDownloadFilename(
          video.author.uniqueId,
          video.id,
          `frame-${sec}s`,
          'png'
        );
        const url = URL.createObjectURL(blob);
        setCapturedFrame((prev) => {
          if (prev?.url) URL.revokeObjectURL(prev.url);
          return {
            url,
            filename,
            width: canvas.width,
            height: canvas.height,
            timestamp: `${sec.toFixed(1)}s`,
          };
        });
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      }, 'image/png');
    } catch {
      setFrameError('Không thể chụp khung hình do hạn chế bảo mật trình phát.');
    }
  };

  const handleDownloadSlidesZip = async () => {
    const urls =
      video.slideDownloadUrls && video.slideDownloadUrls.length > 0
        ? video.slideDownloadUrls
        : video.imageUrls;
    if (!urls.length || zipProgress) return;

    try {
      const zip = new JSZip();
      for (let i = 0; i < urls.length; i++) {
        setZipProgress(`Đang tải ảnh ${i + 1}/${urls.length}...`);
        const res = await fetch(resolveApiUrl(urls[i]));
        if (!res.ok) continue;
        const buf = await res.arrayBuffer();
        zip.file(`slide_${String(i + 1).padStart(2, '0')}.jpg`, buf);
      }
      setZipProgress('Đang nén tệp ZIP...');
      const blob = await zip.generateAsync({ type: 'blob' });
      const filename = buildFilenameFromTemplate(video, {
        template: filenameTemplate,
        suffix: 'slides',
        extension: 'zip',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } finally {
      setZipProgress(null);
    }
  };

  const handleDownloadCoverAndSlidesZip = async () => {
    const slideUrls =
      video.slideDownloadUrls && video.slideDownloadUrls.length > 0
        ? video.slideDownloadUrls
        : video.imageUrls;
    const coverSource = video.downloadUrls.cover || video.coverUrl;
    if ((!coverSource && !slideUrls.length) || coverZipProgress) return;

    try {
      const zip = new JSZip();
      if (coverSource) {
        setCoverZipProgress('Đang tải ảnh bìa...');
        const coverRes = await fetch(resolveApiUrl(coverSource));
        if (coverRes.ok) {
          const buf = await coverRes.arrayBuffer();
          zip.file('00_cover.jpg', buf);
        }
      }
      for (let i = 0; i < slideUrls.length; i++) {
        setCoverZipProgress(`Đang tải ảnh ${i + 1}/${slideUrls.length}...`);
        const res = await fetch(resolveApiUrl(slideUrls[i]));
        if (!res.ok) continue;
        const buf = await res.arrayBuffer();
        const orderPrefix = String(i + 1).padStart(2, '0');
        const slideNum = String(i + 1).padStart(2, '0');
        zip.file(`${orderPrefix}_slide_${slideNum}.jpg`, buf);
      }
      setCoverZipProgress('Đang nén tệp ZIP...');
      const blob = await zip.generateAsync({ type: 'blob' });
      const filename = buildFilenameFromTemplate(video, {
        template: filenameTemplate,
        suffix: 'cover-slides',
        extension: 'zip',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } finally {
      setCoverZipProgress(null);
    }
  };

  const handleExportMetadataJson = () => {
    const json = buildVideoMetadataJson(
      video,
      audioStatus ? { format: audioStatus.format, tagged: audioStatus.tagged } : undefined
    );
    const filename = buildFilenameFromTemplate(video, {
      template: filenameTemplate,
      suffix: 'metadata',
      extension: 'json',
    });
    triggerJsonFileDownload(json, filename);
  };

  const handleExportMetadataCsv = () => {
    const csv = buildVideoMetadataCsv(video);
    const filename = buildFilenameFromTemplate(video, {
      template: filenameTemplate,
      suffix: 'metadata',
      extension: 'csv',
    });
    triggerTextFileDownload(csv, filename, 'text/csv;charset=utf-8');
  };

  return (
    <section
      aria-label="Kết quả trích xuất video"
      className="mx-auto max-w-6xl px-4 pb-10 sm:px-6"
    >
      <div className="mx-auto max-w-5xl studio-surface rounded-[28px] p-5 sm:p-8">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
          {/* Left column: Interactive 9:16 video player or photo slideshow */}
          <div className="lg:col-span-5 flex flex-col items-center">
            <div className="relative w-full max-w-[300px] overflow-hidden rounded-2xl border border-white/10 bg-black aspect-[9/16] shadow-2xl shadow-black/60">
              {video.isSlideshow && video.imageUrls.length > 0 ? (
                <>
                  <img
                    src={video.imageUrls[slideIndex]}
                    alt={`Ảnh ${slideIndex + 1} trong slideshow của ${video.author.nickname}`}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-contain bg-black"
                  />
                  {video.imageUrls.length > 1 ? (
                    <div className="absolute inset-x-3 bottom-3 flex items-center justify-between rounded-xl border border-white/10 bg-slate-950/85 px-3 py-1.5 text-xs text-white backdrop-blur-md">
                      <button
                        type="button"
                        aria-label="Ảnh trước"
                        onClick={() =>
                          setSlideIndex((prev) =>
                            prev === 0 ? video.imageUrls.length - 1 : prev - 1
                          )
                        }
                        className="p-1 hover:text-rose-400 transition-colors cursor-pointer"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <span className="font-mono tabular-nums">
                        {slideIndex + 1} / {video.imageUrls.length}
                      </span>
                      <button
                        type="button"
                        aria-label="Ảnh tiếp theo"
                        onClick={() =>
                          setSlideIndex((prev) =>
                            prev === video.imageUrls.length - 1 ? 0 : prev + 1
                          )
                        }
                        className="p-1 hover:text-rose-400 transition-colors cursor-pointer"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>
                  ) : null}
                </>
              ) : (
                <>
                  <video
                    ref={videoRef}
                    key={activeVideoSrc}
                    src={activeVideoSrc}
                    poster={!coverFailed && video.coverUrl ? video.coverUrl : undefined}
                    crossOrigin="anonymous"
                    controls
                    playsInline
                    preload="metadata"
                    aria-label={`Trình phát video của ${video.author.nickname}`}
                    className="h-full w-full object-contain bg-black"
                    onLoadedMetadata={(e) => {
                      if (e.currentTarget.videoWidth === 0 || e.currentTarget.videoHeight === 0) {
                        setVideoCodecIssue(true);
                      } else {
                        setVideoCodecIssue(false);
                      }
                    }}
                    onError={() => setCoverFailed(true)}
                  />
                  {videoCodecIssue ? (
                    <div className="pointer-events-none absolute inset-x-2 top-2 rounded-xl border border-amber-500/20 bg-slate-950/90 px-3 py-2 text-[11px] text-amber-200 leading-snug backdrop-blur-md">
                      Trình duyệt không giải mã được hình ảnh của luồng này. Hãy chọn bản H.264 bên cạnh để tải về.
                    </div>
                  ) : null}
                </>
              )}

              {video.isSlideshow && video.imageUrls.length === 0 && (
                <div className="flex h-full w-full flex-col items-center justify-center gap-2 p-6 text-center text-slate-500">
                  <Film className="h-8 w-8" aria-hidden="true" />
                  <p className="text-xs">Không có bản xem trước</p>
                </div>
              )}
            </div>

            {!video.isSlideshow && video.wmStreamUrl ? (
              <div
                role="group"
                aria-label="So sánh bản xem trước"
                className="mt-3.5 inline-flex items-center gap-1 rounded-xl border border-white/10 bg-slate-950/80 p-1"
              >
                <button
                  type="button"
                  onClick={() => setPreviewMode('clean')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                    previewMode === 'clean'
                      ? 'bg-white/10 text-white shadow-xs'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Bản đã xóa logo
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode('watermark')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                    previewMode === 'watermark'
                      ? 'bg-white/10 text-white shadow-xs'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Bản gốc có logo
                </button>
              </div>
            ) : null}

            {/* 4K Frame Grabber toolbar */}
            {!video.isSlideshow ? (
              <div className="mt-3 w-full max-w-[300px] rounded-2xl border border-white/10 bg-slate-950/75 p-2.5 space-y-2">
                <div className="grid grid-cols-4 gap-1">
                  {([-1, -0.1, 0.1, 1] as const).map((delta) => (
                    <button
                      key={delta}
                      type="button"
                      onClick={() => handleStepFrame(delta)}
                      className="rounded-lg border border-white/5 bg-white/[0.04] py-1 font-mono text-[11px] text-slate-300 hover:bg-white/10 hover:text-white transition cursor-pointer"
                    >
                      {delta > 0 ? `+${delta}s` : `${delta}s`}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={handleCaptureFrame}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-cyan-400/30 bg-cyan-500/10 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/20 transition cursor-pointer"
                >
                  <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Chụp khung hình nét (PNG)</span>
                </button>
                {frameError ? (
                  <p className="text-[11px] text-amber-300 leading-snug">{frameError}</p>
                ) : null}
                {capturedFrame ? (
                  <div className="flex items-center gap-2.5 rounded-xl border border-emerald-500/25 bg-emerald-950/30 p-2">
                    <img
                      src={capturedFrame.url}
                      alt="Khung hình vừa chụp"
                      className="h-11 w-8 rounded-md object-cover border border-white/10 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="font-mono text-[11px] text-emerald-300 tabular-nums">
                        {capturedFrame.width} × {capturedFrame.height} PNG
                      </p>
                      <p className="text-[10px] text-slate-400">
                        Mốc {capturedFrame.timestamp}
                      </p>
                    </div>
                    <a
                      href={capturedFrame.url}
                      download={capturedFrame.filename}
                      className="rounded-lg bg-emerald-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-emerald-500 shrink-0"
                    >
                      Lưu
                    </a>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>

          {/* Right column: Creator info, clean unboxed metadata, and resolution picker */}
          <div className="lg:col-span-7 flex flex-col">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                {!avatarFailed && video.author.avatarUrl ? (
                  <img
                    src={video.author.avatarUrl}
                    alt={`Ảnh đại diện của ${video.author.nickname}`}
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarFailed(true)}
                    className="h-12 w-12 rounded-full border border-white/15 object-cover shrink-0 bg-slate-800 shadow-md"
                  />
                ) : (
                  <div className="flex h-12 w-12 items-center justify-center rounded-full border border-white/15 bg-slate-800 text-slate-400 shrink-0 shadow-md">
                    <User className="h-5 w-5" aria-hidden="true" />
                  </div>
                )}
                <div className="min-w-0">
                  <p className="font-display text-base sm:text-lg font-semibold text-white truncate">
                    {video.author.nickname}
                  </p>
                  <p className="text-sm text-slate-400 truncate">
                    @{video.author.uniqueId}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleCopySource}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/10 hover:text-white transition-colors whitespace-nowrap cursor-pointer"
                >
                  {copiedSource ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                      <span>Đã chép</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Chép link</span>
                    </>
                  )}
                </button>
                <a
                  href={video.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Mở bài đăng gốc trên TikTok"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-slate-400 hover:bg-white/10 hover:text-white transition-colors"
                >
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </div>
            </div>

            <h2 className="mt-4 text-base sm:text-lg font-medium text-slate-200 leading-relaxed">
              {video.title}
            </h2>

            {/* Unboxed typographic metadata separated by · */}
            <div className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-400 font-mono tabular-nums">
              <span className="font-sans font-medium text-emerald-400">
                {video.isSlideshow ? 'Ảnh gốc không logo' : 'Đã xóa logo'}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {video.isSlideshow
                  ? `Slideshow ${video.imageUrls.length} ảnh`
                  : `Thời lượng ${formatDuration(video.duration)}`}
              </span>
            </div>

            {/* Video stats summary (no charts; missing values show "Không rõ", real 0 shows "0") */}
            <div
              aria-label="Thống kê video"
              className="mt-3.5 grid grid-cols-2 gap-2 sm:grid-cols-3"
            >
              <div className="rounded-xl border border-white/[0.08] bg-slate-950/60 px-3 py-2">
                <p className="text-[11px] text-slate-400">Lượt xem</p>
                <p className="mt-0.5 font-mono text-sm font-semibold text-white tabular-nums">
                  {statsDisplay.plays}
                </p>
              </div>
              <div className="rounded-xl border border-white/[0.08] bg-slate-950/60 px-3 py-2">
                <p className="text-[11px] text-slate-400">Lượt thích</p>
                <p className="mt-0.5 font-mono text-sm font-semibold text-white tabular-nums">
                  {statsDisplay.likes}
                </p>
              </div>
              <div className="rounded-xl border border-white/[0.08] bg-slate-950/60 px-3 py-2">
                <p className="text-[11px] text-slate-400">Bình luận</p>
                <p className="mt-0.5 font-mono text-sm font-semibold text-white tabular-nums">
                  {statsDisplay.comments}
                </p>
              </div>
              <div className="rounded-xl border border-white/[0.08] bg-slate-950/60 px-3 py-2">
                <p className="text-[11px] text-slate-400">Chia sẻ</p>
                <p className="mt-0.5 font-mono text-sm font-semibold text-white tabular-nums">
                  {statsDisplay.shares}
                </p>
              </div>
              <div className="rounded-xl border border-white/[0.08] bg-slate-950/60 px-3 py-2">
                <p className="text-[11px] text-slate-400">Tỷ lệ tương tác</p>
                <p className="mt-0.5 font-mono text-sm font-semibold text-cyan-300 tabular-nums">
                  {statsDisplay.engagementRate}
                </p>
              </div>
              <div className="rounded-xl border border-white/[0.08] bg-slate-950/60 px-3 py-2">
                <p className="text-[11px] text-slate-400">Mức tương tác</p>
                <p className="mt-0.5 text-sm font-semibold text-emerald-300 truncate">
                  {statsDisplay.tierLabel}
                </p>
              </div>
            </div>

            {onSaveToCollection ? (
              <div className="mt-3.5 rounded-2xl border border-white/10 bg-slate-950/60 p-3 space-y-2">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <label htmlFor="save-collection-folder" className="sr-only">
                    Chọn thư mục bộ sưu tập
                  </label>
                  <select
                    id="save-collection-folder"
                    value={
                      availableFolders.includes(selectedSaveFolder)
                        ? selectedSaveFolder
                        : DEFAULT_COLLECTION_FOLDER
                    }
                    onChange={(e) => setSelectedSaveFolder(e.target.value)}
                    disabled={Boolean(savedCollectionItem)}
                    title={
                      savedCollectionItem
                        ? 'Video đã có trong bộ sưu tập — đổi thư mục trong panel Bộ sưu tập'
                        : 'Chọn thư mục để lưu'
                    }
                    className="h-9 flex-1 rounded-xl border border-white/10 bg-slate-900 px-3 text-xs text-slate-200 focus:outline-none focus:ring-1 focus:ring-rose-500 disabled:opacity-70"
                  >
                    {availableFolders.map((folder) => (
                      <option key={folder} value={folder}>
                        {folder}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      const targetFolder = availableFolders.includes(selectedSaveFolder)
                        ? selectedSaveFolder
                        : DEFAULT_COLLECTION_FOLDER;
                      const res = onSaveToCollection(video, targetFolder);
                      if (res.ok) {
                        setSaveFeedback({
                          type: 'success',
                          text: res.updatedExisting
                            ? `Đã cập nhật metadata (giữ nguyên thư mục "${savedCollectionItem?.folder || targetFolder}").`
                            : `Đã lưu vào thư mục "${targetFolder}".`,
                        });
                      } else {
                        setSaveFeedback({
                          type: 'error',
                          text: res.error || 'Không thể lưu vào bộ sưu tập.',
                        });
                      }
                    }}
                    className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                      savedCollectionItem
                        ? 'border border-emerald-500/35 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                        : 'border border-rose-500/40 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25'
                    }`}
                  >
                    {savedCollectionItem ? (
                      <>
                        <BookmarkCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Đã lưu · Cập nhật</span>
                      </>
                    ) : (
                      <>
                        <Bookmark className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Lưu vào bộ sưu tập</span>
                      </>
                    )}
                  </button>
                </div>
                {saveFeedback ? (
                  <p
                    role="status"
                    className={`text-[11px] leading-snug ${
                      saveFeedback.type === 'error'
                        ? 'text-rose-300'
                        : 'text-emerald-300'
                    }`}
                  >
                    {saveFeedback.text}
                  </p>
                ) : null}
              </div>
            ) : null}

            <div className="mt-4 flex items-center gap-2 border-y border-white/5 py-3 text-sm text-slate-300">
              <Music className="h-4 w-4 text-rose-400 shrink-0" aria-hidden="true" />
              <span className="truncate">
                {video.musicTitle} — {video.musicAuthor}
              </span>
            </div>

            {/* Download options */}
            <div className="mt-5 space-y-3.5">
              {/* Filename template selector */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-slate-950/60 px-3.5 py-2.5">
                <label
                  htmlFor="filename-template-select"
                  className="text-xs font-medium text-slate-400"
                >
                  Mẫu tên file tải về
                </label>
                <select
                  id="filename-template-select"
                  value={filenameTemplate}
                  onChange={(e) => setFilenameTemplate(e.target.value)}
                  className="rounded-xl border border-white/10 bg-slate-900 px-2.5 py-1.5 font-mono text-xs text-slate-200 focus:outline-none focus:ring-1 focus:ring-rose-500"
                >
                  {FILENAME_TEMPLATES.map((tpl) => (
                    <option key={tpl.id} value={tpl.id}>
                      {tpl.label}
                    </option>
                  ))}
                </select>
              </div>

              {!video.isSlideshow ? (
                selectedResolution ? (
                  <>
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-2.5">
                        <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                          Chọn độ phân giải tải xuống
                        </span>
                        <span className="font-mono text-xs text-slate-400 tabular-nums">
                          {selectedResolution.resolutionText} · {selectedResolution.codec}
                        </span>
                      </div>

                      <div
                        role="radiogroup"
                        aria-label="Chọn độ phân giải video"
                        className="grid grid-cols-1 gap-2.5 sm:grid-cols-2"
                      >
                        {resolutionOptions.map((opt) => {
                          const isSelected = opt.id === selectedResolution.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              role="radio"
                              aria-checked={isSelected}
                              onClick={() => setSelectedResId(opt.id)}
                              className={`flex flex-col items-start rounded-2xl border p-3.5 text-left transition-all cursor-pointer ${
                                isSelected
                                  ? 'border-rose-500/80 bg-rose-950/30 ring-1 ring-rose-500/80 shadow-lg shadow-rose-950/40'
                                  : 'border-white/10 bg-slate-950/60 hover:border-white/20 hover:bg-slate-950/90'
                              }`}
                            >
                              <div className="flex w-full items-center justify-between gap-2">
                                <span className="text-sm font-semibold text-white">
                                  {opt.shortLabel}
                                </span>
                                <span
                                  className={`text-[11px] font-medium ${
                                    opt.recommended
                                      ? 'text-rose-400'
                                      : opt.isNative
                                        ? 'text-emerald-400'
                                        : 'text-slate-400'
                                  }`}
                                >
                                  {opt.recommended
                                    ? 'Khuyên dùng'
                                    : opt.isNative
                                      ? 'Tải ngay'
                                      : 'Chuyển mã H.264'}
                                </span>
                              </div>
                              <div className="mt-1 flex w-full items-center justify-between gap-2 font-mono text-xs text-slate-400 tabular-nums">
                                <span>
                                  {opt.resolutionText} · {opt.codec}
                                </span>
                                <span>
                                  {opt.sizeBytes ? formatFileSize(opt.sizeBytes) : 'MP4'}
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={Boolean(activeDownloadLabel)}
                      onClick={() =>
                        onTriggerDownload(
                          selectedResolution.downloadUrl,
                          selectedResolution.shortLabel,
                          {
                            isTranscode: !selectedResolution.isNative,
                            filename:
                              filenameTemplate === 'default'
                                ? selectedResolution.filename
                                : buildFilenameFromTemplate(video, {
                                    template: filenameTemplate,
                                    suffix: selectedResolution.id,
                                    extension: 'mp4',
                                  }),
                          }
                        )
                      }
                      className="flex w-full items-center justify-between gap-4 rounded-2xl bg-gradient-to-r from-rose-600 via-rose-500 to-rose-600 px-5 py-4 text-left text-white shadow-xl shadow-rose-600/30 hover:opacity-95 active:scale-[0.99] disabled:opacity-75 disabled:cursor-wait transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0b0f19]"
                    >
                      <span className="inline-flex items-center gap-2.5 text-sm sm:text-base font-semibold whitespace-nowrap">
                        {activeDownloadLabel === selectedResolution.shortLabel ? (
                          <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
                        ) : (
                          <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                        )}
                        <span>
                          {activeDownloadLabel === selectedResolution.shortLabel
                            ? selectedResolution.isNative
                              ? `Đang tải ${selectedResolution.shortLabel}...`
                              : `Đang chuyển mã ${selectedResolution.shortLabel}${
                                  downloadProgress !== null
                                    ? ` · ${downloadProgress}%`
                                    : downloadElapsedSec > 0
                                      ? ` (${downloadElapsedSec}s)`
                                      : ''
                                }...`
                            : `Tải Video · ${selectedResolution.label}`}
                        </span>
                      </span>
                      <span className="font-mono text-xs sm:text-sm text-rose-100 tabular-nums whitespace-nowrap">
                        {selectedResolution.sizeBytes
                          ? formatFileSize(selectedResolution.sizeBytes)
                          : selectedResolution.resolutionText}
                      </span>
                    </button>

                    <p
                      className={`rounded-2xl border px-4 py-3 text-xs leading-relaxed ${
                        !selectedResolution.isCompatibleWindows
                          ? 'border-amber-500/30 bg-amber-950/30 text-amber-200/90'
                          : 'border-white/5 bg-slate-950/60 text-slate-400'
                      }`}
                    >
                      {!selectedResolution.isCompatibleWindows ? (
                        <>
                          <strong className="text-amber-200">Lưu ý trên Windows:</strong> Bản gốc này dùng nén{' '}
                          <strong className="text-amber-200">HEVC (H.265)</strong>. Nếu Windows báo thiếu codec{' '}
                          <span className="font-mono text-amber-300">0xc00d5212</span> (chỉ có tiếng, mất hình), hãy chọn{' '}
                          <strong className="text-white">1080p H.264</strong> ở trên để mở xem ngay không cần cài thêm codec.
                        </>
                      ) : (
                        <>
                          {selectedResolution.note}
                          {isHdHevc && !selectedResolution.isNative
                            ? ' (Quá trình chuyển mã độ phân giải cao diễn ra trên máy chủ trong khoảng 5–20 giây).'
                            : '.'}
                        </>
                      )}
                    </p>
                  </>
                ) : null
              ) : (
                <div className="space-y-2.5">
                  <button
                    type="button"
                    disabled={Boolean(activeDownloadLabel)}
                    onClick={() => {
                      const url =
                        video.slideDownloadUrls?.[slideIndex] ||
                        video.imageUrls[slideIndex];
                      if (url) {
                        onTriggerDownload(url, `Ảnh #${slideIndex + 1}`, {
                          filename:
                            extractFilenameFromDownloadUrl(url) ||
                            `tikclean_${video.id}_slide-${slideIndex + 1}.jpg`,
                        });
                      }
                    }}
                    className="flex w-full items-center justify-between gap-4 rounded-2xl bg-gradient-to-r from-rose-600 to-rose-500 px-5 py-3.5 text-left text-white shadow-xl shadow-rose-600/30 hover:opacity-95 disabled:opacity-60 transition-all cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2.5 text-sm font-semibold whitespace-nowrap">
                      <ImageIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Tải Ảnh Đang Xem (#{slideIndex + 1})</span>
                    </span>
                    <span className="font-mono text-xs text-rose-100 whitespace-nowrap">
                      JPG Gốc
                    </span>
                  </button>
                  {/* Complete Slideshow Suite: 1-click ZIP + Cover+Slides ZIP + Stitch Slideshow to MP4 */}
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <button
                      type="button"
                      disabled={Boolean(zipProgress)}
                      onClick={() => void handleDownloadSlidesZip()}
                      className="inline-flex items-center justify-center gap-2 rounded-2xl border border-cyan-400/30 bg-cyan-500/10 px-4 py-3 text-xs sm:text-sm font-semibold text-cyan-200 hover:bg-cyan-500/20 disabled:opacity-60 transition cursor-pointer"
                    >
                      {zipProgress ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
                          <span>{zipProgress}</span>
                        </>
                      ) : (
                        <>
                          <FolderArchive className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span>Tải toàn bộ {video.imageUrls.length} ảnh (.ZIP)</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={Boolean(coverZipProgress)}
                      onClick={() => void handleDownloadCoverAndSlidesZip()}
                      className="inline-flex items-center justify-center gap-2 rounded-2xl border border-indigo-400/30 bg-indigo-500/10 px-4 py-3 text-xs sm:text-sm font-semibold text-indigo-200 hover:bg-indigo-500/20 disabled:opacity-60 transition cursor-pointer"
                    >
                      {coverZipProgress ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
                          <span>{coverZipProgress}</span>
                        </>
                      ) : (
                        <>
                          <FolderArchive className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span>Tải ZIP Ảnh bìa + Slideshow</span>
                        </>
                      )}
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5 rounded-2xl border border-white/10 bg-slate-950/75 p-1.5">
                    <select
                      aria-label="Thời gian mỗi ảnh"
                      value={secondsPerSlide}
                      onChange={(e) => setSecondsPerSlide(Number(e.target.value))}
                      className="rounded-xl border border-white/10 bg-slate-900 px-2 py-2 text-xs font-mono text-slate-200 focus:outline-none"
                    >
                      <option value={2}>2s/ảnh</option>
                      <option value={2.5}>2.5s/ảnh</option>
                      <option value={3.5}>3.5s/ảnh</option>
                    </select>
                    <button
                      type="button"
                      disabled={Boolean(activeDownloadLabel) || !video.ffmpegAvailable}
                      onClick={() => onStartSlideshowJob(secondsPerSlide)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-600 disabled:opacity-50 disabled:cursor-not-allowed transition cursor-pointer"
                    >
                      <Film className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>Ghép Video MP4</span>
                    </button>
                  </div>

                  {video.imageUrls.length > 1 ? (
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                      {video.imageUrls.map((_, idx) => (
                        <button
                          key={idx}
                          type="button"
                          disabled={Boolean(activeDownloadLabel)}
                          onClick={() => {
                            const url =
                              video.slideDownloadUrls?.[idx] ||
                              video.imageUrls[idx];
                            if (url) {
                              onTriggerDownload(url, `Ảnh #${idx + 1}`, {
                                filename:
                                  extractFilenameFromDownloadUrl(url) ||
                                  `tikclean_${video.id}_slide-${idx + 1}.jpg`,
                              });
                            }
                          }}
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-slate-950/60 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-white/10 hover:text-white disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
                        >
                          <Download className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Ảnh {idx + 1}</span>
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {video.downloadUrls.music ? (
                  <button
                    type="button"
                    disabled={Boolean(activeDownloadLabel)}
                    onClick={() =>
                      onTriggerDownload(video.downloadUrls.music!, 'Nhạc nền', {
                        isAudio: true,
                        audioMeta: {
                          title: video.musicTitle,
                          artist: `${video.author.nickname} (@${video.author.uniqueId})`,
                          comment: video.sourceUrl,
                        },
                        onAudioResolved: (info) => setAudioStatus(info),
                        filename:
                          filenameTemplate === 'default'
                            ? extractFilenameFromDownloadUrl(video.downloadUrls.music!) ||
                              buildDownloadFilename(video.author.uniqueId, video.id, 'audio', 'mp3')
                            : buildFilenameFromTemplate(video, {
                                template: filenameTemplate,
                                suffix: 'audio',
                                extension: 'mp3',
                              }),
                      })
                    }
                    className="inline-flex items-center justify-center gap-2 rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-3.5 text-sm font-medium text-slate-200 hover:bg-white/5 hover:border-white/20 hover:text-white disabled:opacity-60 disabled:cursor-wait transition-all whitespace-nowrap cursor-pointer shadow-md"
                  >
                    {activeDownloadLabel === 'Nhạc nền' ? (
                      <Loader2 className="h-4 w-4 text-rose-400 shrink-0 animate-spin" aria-hidden="true" />
                    ) : (
                      <Music className="h-4 w-4 text-slate-400 shrink-0" aria-hidden="true" />
                    )}
                    <span>
                      {activeDownloadLabel === 'Nhạc nền'
                        ? 'Đang tải nhạc...'
                        : 'Tải Nhạc Nền'}
                    </span>
                  </button>
                ) : null}

                {video.downloadUrls.cover ? (
                  <button
                    type="button"
                    disabled={Boolean(activeDownloadLabel)}
                    onClick={() =>
                      onTriggerDownload(video.downloadUrls.cover!, 'Ảnh bìa', {
                        filename:
                          filenameTemplate === 'default'
                            ? extractFilenameFromDownloadUrl(video.downloadUrls.cover!) ||
                              buildDownloadFilename(video.author.uniqueId, video.id, 'cover', 'jpg')
                            : buildFilenameFromTemplate(video, {
                                template: filenameTemplate,
                                suffix: 'cover',
                                extension: 'jpg',
                              }),
                      })
                    }
                    className="inline-flex items-center justify-center gap-2 rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-3.5 text-sm font-medium text-slate-200 hover:bg-white/5 hover:border-white/20 hover:text-white disabled:opacity-60 disabled:cursor-wait transition-all whitespace-nowrap cursor-pointer shadow-md"
                  >
                    {activeDownloadLabel === 'Ảnh bìa' ? (
                      <Loader2 className="h-4 w-4 text-rose-400 shrink-0 animate-spin" aria-hidden="true" />
                    ) : (
                      <ImageIcon className="h-4 w-4 text-slate-400 shrink-0" aria-hidden="true" />
                    )}
                    <span>
                      {activeDownloadLabel === 'Ảnh bìa'
                        ? 'Đang tải ảnh bìa...'
                        : 'Tải Ảnh Bìa'}
                    </span>
                  </button>
                ) : null}
              </div>

              {/* Metadata export (JSON / CSV) */}
              <div className="rounded-2xl border border-white/10 bg-slate-950/50 p-3 space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleExportMetadataJson}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10 hover:text-white transition cursor-pointer"
                  >
                    <FileJson className="h-3.5 w-3.5 text-cyan-400 shrink-0" aria-hidden="true" />
                    <span>Xuất Metadata JSON</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportMetadataCsv}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10 hover:text-white transition cursor-pointer"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
                    <span>Xuất Metadata CSV</span>
                  </button>
                </div>
                <p className="text-[11px] text-slate-500">
                  Lưu ý: Các URL tải video/nhạc/ảnh trong file metadata có thể hết hạn sau một thời gian.
                </p>
                {audioStatus ? (
                  <p
                    role="status"
                    className={`rounded-xl border px-3 py-2 text-[11px] leading-snug ${
                      audioStatus.format === 'mp3' && audioStatus.tagged
                        ? 'border-emerald-500/25 bg-emerald-950/30 text-emerald-200'
                        : 'border-amber-500/25 bg-amber-950/30 text-amber-200'
                    }`}
                  >
                    {audioStatus.format === 'mp3' && audioStatus.tagged
                      ? MSG_AUDIO_TAGGED
                      : audioStatus.format === 'm4a'
                        ? MSG_AUDIO_M4A
                        : MSG_AUDIO_UNKNOWN}
                  </p>
                ) : null}
              </div>

              {downloadError ? (
                <p
                  role="alert"
                  className="rounded-2xl border border-rose-500/30 bg-rose-950/50 px-4 py-3 text-xs font-medium text-rose-300"
                >
                  {downloadError}
                </p>
              ) : null}

              {readyDownload ? (
                <div
                  role="status"
                  className="flex flex-col gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-950/40 p-4 text-xs text-emerald-100 backdrop-blur-md shadow-xl shadow-emerald-950/20 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-emerald-300">
                      Đã sẵn sàng lưu về máy ({formatFileSize(readyDownload.sizeBytes)})
                    </p>
                    <p className="mt-0.5 truncate font-mono text-[11px] text-emerald-200/80">
                      {readyDownload.filename}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <a
                      href={readyDownload.blobUrl}
                      download={readyDownload.filename}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-md shadow-emerald-600/30 hover:bg-emerald-500 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Lưu tệp về máy</span>
                    </a>
                    <a
                      href={readyDownload.directUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-xl border border-emerald-500/30 bg-emerald-900/40 px-3 py-2 text-xs font-medium text-emerald-200 hover:bg-emerald-900/60 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      <span>Mở tab mới</span>
                    </a>
                  </div>
                </div>
              ) : null}

              {video.downloadUrls.wm ? (
                <div className="pt-1 flex justify-end">
                  <button
                    type="button"
                    disabled={Boolean(activeDownloadLabel)}
                    onClick={() =>
                      onTriggerDownload(video.downloadUrls.wm!, 'Bản gốc có logo', {
                        filename:
                          extractFilenameFromDownloadUrl(video.downloadUrls.wm!) ||
                          `tikclean_${video.id}_watermark.mp4`,
                      })
                    }
                    className="text-xs text-slate-500 underline decoration-slate-700 underline-offset-3 hover:text-slate-300 disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    Tải bản gốc có watermark TikTok ({formatFileSize(video.sizes.wm)})
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </div>

        <StudioToolsPanel
          video={video}
          videoRef={videoRef}
          activeDownloadLabel={activeDownloadLabel}
          downloadProgress={downloadProgress}
          resolveApiUrl={resolveApiUrl}
          onStartStudioJob={onStartStudioJob}
        />
      </div>
    </section>
  );
}
