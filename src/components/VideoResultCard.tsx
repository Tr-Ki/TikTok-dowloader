import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  Film,
  Image as ImageIcon,
  Loader2,
  Music,
  User,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type {
  ReadyDownloadInfo,
  ResolvedVideo,
  VideoResolutionOption,
} from '../types/tiktok';
import {
  extractFilenameFromDownloadUrl,
  formatCompactNumber,
  formatDuration,
  formatFileSize,
} from '../utils/tiktokUrl';

interface DownloadTriggerOptions {
  isTranscode?: boolean;
  filename?: string;
}

interface VideoResultCardProps {
  video: ResolvedVideo;
  onTriggerDownload: (url: string, label: string, options?: DownloadTriggerOptions) => void;
  activeDownloadLabel: string | null;
  downloadElapsedSec?: number;
  downloadProgress?: number | null;
  downloadError?: string | null;
  readyDownload?: ReadyDownloadInfo | null;
}

function getDefaultResolutionId(options: VideoResolutionOption[]): string {
  const rec = options.find((opt) => opt.recommended);
  if (rec) return rec.id;
  const firstCompat = options.find((opt) => opt.isCompatibleWindows);
  return (firstCompat || options[0])?.id || '';
}

export function VideoResultCard({
  video,
  onTriggerDownload,
  activeDownloadLabel,
  downloadElapsedSec = 0,
  downloadProgress = null,
  downloadError = null,
  readyDownload = null,
}: VideoResultCardProps) {
  const [previewMode, setPreviewMode] = useState<'clean' | 'watermark'>('clean');
  const [slideIndex, setSlideIndex] = useState(0);
  const [coverFailed, setCoverFailed] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [copiedSource, setCopiedSource] = useState(false);
  const [videoCodecIssue, setVideoCodecIssue] = useState(false);

  const resolutionOptions = video.resolutionOptions || [];
  const [selectedResId, setSelectedResId] = useState<string>(() =>
    getDefaultResolutionId(resolutionOptions)
  );

  useEffect(() => {
    setSelectedResId(getDefaultResolutionId(video.resolutionOptions || []));
    setSlideIndex(0);
    setCoverFailed(false);
    setVideoCodecIssue(false);
  }, [video.id, video.resolutionOptions]);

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

  return (
    <section
      aria-label="Kết quả trích xuất video"
      className="mx-auto max-w-6xl px-4 pb-10 sm:px-6"
    >
      <div className="mx-auto max-w-5xl rounded-2xl border border-slate-200 bg-white p-5 sm:p-8">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
          {/* Left column: Interactive 9:16 video player or photo slideshow */}
          <div className="lg:col-span-5 flex flex-col items-center">
            <div className="relative w-full max-w-[300px] overflow-hidden rounded-xl border border-slate-200 bg-slate-950 aspect-[9/16]">
              {video.isSlideshow && video.imageUrls.length > 0 ? (
                <>
                  <img
                    src={video.imageUrls[slideIndex]}
                    alt={`Ảnh ${slideIndex + 1} trong slideshow của ${video.author.nickname}`}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-contain bg-slate-950"
                  />
                  {video.imageUrls.length > 1 ? (
                    <div className="absolute inset-x-3 bottom-3 flex items-center justify-between rounded-lg bg-slate-950/75 px-2.5 py-1.5 text-xs text-white backdrop-blur-xs">
                      <button
                        type="button"
                        aria-label="Ảnh trước"
                        onClick={() =>
                          setSlideIndex((prev) =>
                            prev === 0 ? video.imageUrls.length - 1 : prev - 1
                          )
                        }
                        className="p-1 hover:text-rose-400 cursor-pointer"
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
                        className="p-1 hover:text-rose-400 cursor-pointer"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>
                  ) : null}
                </>
              ) : (
                <>
                  <video
                    key={activeVideoSrc}
                    src={activeVideoSrc}
                    poster={!coverFailed && video.coverUrl ? video.coverUrl : undefined}
                    controls
                    playsInline
                    preload="metadata"
                    aria-label={`Trình phát video của ${video.author.nickname}`}
                    className="h-full w-full object-contain bg-slate-950"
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
                    <div className="pointer-events-none absolute inset-x-2 top-2 rounded-lg bg-slate-950/85 px-3 py-2 text-[11px] text-amber-200 leading-snug">
                      Trình duyệt không giải mã được hình ảnh của luồng này. Hãy chọn bản H.264 bên cạnh để tải về.
                    </div>
                  ) : null}
                </>
              )}

              {video.isSlideshow && video.imageUrls.length === 0 && (
                <div className="flex h-full w-full flex-col items-center justify-center gap-2 p-6 text-center text-slate-400">
                  <Film className="h-8 w-8" aria-hidden="true" />
                  <p className="text-xs">Không có bản xem trước</p>
                </div>
              )}
            </div>

            {!video.isSlideshow && video.wmStreamUrl ? (
              <div
                role="group"
                aria-label="So sánh bản xem trước"
                className="mt-3 inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1"
              >
                <button
                  type="button"
                  onClick={() => setPreviewMode('clean')}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    previewMode === 'clean'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Bản đã xóa logo
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode('watermark')}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    previewMode === 'watermark'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Bản gốc có logo
                </button>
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
                    className="h-11 w-11 rounded-full border border-slate-200 object-cover shrink-0 bg-slate-100"
                  />
                ) : (
                  <div className="flex h-11 w-11 items-center justify-center rounded-full border border-slate-200 bg-slate-100 text-slate-500 shrink-0">
                    <User className="h-5 w-5" aria-hidden="true" />
                  </div>
                )}
                <div className="min-w-0">
                  <p className="font-display text-base font-semibold text-slate-900 truncate">
                    {video.author.nickname}
                  </p>
                  <p className="text-sm text-slate-500 truncate">
                    @{video.author.uniqueId}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleCopySource}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
                >
                  {copiedSource ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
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
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors"
                >
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </div>
            </div>

            <h2 className="mt-4 text-base font-medium text-slate-800 leading-relaxed">
              {video.title}
            </h2>

            {/* Unboxed typographic metadata separated by · */}
            <div className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 font-mono tabular-nums">
              <span className="font-sans font-medium text-emerald-700">
                {video.isSlideshow ? 'Ảnh gốc không logo' : 'Đã xóa logo'}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {video.isSlideshow
                  ? `Slideshow ${video.imageUrls.length} ảnh`
                  : `Thời lượng ${formatDuration(video.duration)}`}
              </span>
              <span aria-hidden="true">·</span>
              <span>{formatCompactNumber(video.stats.plays)} lượt xem</span>
              <span aria-hidden="true">·</span>
              <span>{formatCompactNumber(video.stats.likes)} tim</span>
              <span aria-hidden="true">·</span>
              <span>{formatCompactNumber(video.stats.comments)} bình luận</span>
            </div>

            <div className="mt-4 flex items-center gap-2 border-y border-slate-100 py-3 text-sm text-slate-600">
              <Music className="h-4 w-4 text-slate-400 shrink-0" aria-hidden="true" />
              <span className="truncate">
                {video.musicTitle} — {video.musicAuthor}
              </span>
            </div>

            {/* Download options */}
            <div className="mt-5 space-y-3">
              {!video.isSlideshow ? (
                selectedResolution ? (
                  <>
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-2.5">
                        <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                          Chọn độ phân giải tải xuống
                        </span>
                        <span className="font-mono text-xs text-slate-500 tabular-nums">
                          {selectedResolution.resolutionText} · {selectedResolution.codec}
                        </span>
                      </div>

                      <div
                        role="radiogroup"
                        aria-label="Chọn độ phân giải video"
                        className="grid grid-cols-1 gap-2 sm:grid-cols-2"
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
                              className={`flex flex-col items-start rounded-xl border px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                                isSelected
                                  ? 'border-rose-500 bg-rose-50/60 ring-1 ring-rose-500'
                                  : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70'
                              }`}
                            >
                              <div className="flex w-full items-center justify-between gap-2">
                                <span className="text-sm font-semibold text-slate-900">
                                  {opt.shortLabel}
                                </span>
                                <span
                                  className={`text-[11px] font-medium ${
                                    opt.recommended
                                      ? 'text-rose-600'
                                      : opt.isNative
                                        ? 'text-emerald-700'
                                        : 'text-slate-500'
                                  }`}
                                >
                                  {opt.recommended
                                    ? 'Khuyên dùng'
                                    : opt.isNative
                                      ? 'Tải ngay'
                                      : 'Nâng nét H.264'}
                                </span>
                              </div>
                              <div className="mt-1 flex w-full items-center justify-between gap-2 font-mono text-xs text-slate-500 tabular-nums">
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
                            filename: selectedResolution.filename,
                          }
                        )
                      }
                      className="flex w-full items-center justify-between gap-4 rounded-xl bg-rose-600 px-5 py-3.5 text-left text-white hover:bg-rose-700 active:bg-rose-800 disabled:opacity-75 disabled:cursor-wait transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:ring-offset-2"
                    >
                      <span className="inline-flex items-center gap-2.5 text-sm font-semibold whitespace-nowrap">
                        {activeDownloadLabel === selectedResolution.shortLabel ? (
                          <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
                        ) : (
                          <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                        )}
                        <span>
                          {activeDownloadLabel === selectedResolution.shortLabel
                            ? selectedResolution.isNative
                              ? `Đang tải ${selectedResolution.shortLabel}...`
                              : `Đang nâng nét ${selectedResolution.shortLabel}${
                                  downloadProgress !== null
                                    ? ` · ${downloadProgress}%`
                                    : downloadElapsedSec > 0
                                      ? ` (${downloadElapsedSec}s)`
                                      : ''
                                }...`
                            : `Tải Video · ${selectedResolution.label}`}
                        </span>
                      </span>
                      <span className="font-mono text-xs text-rose-100 tabular-nums whitespace-nowrap">
                        {selectedResolution.sizeBytes
                          ? formatFileSize(selectedResolution.sizeBytes)
                          : selectedResolution.resolutionText}
                      </span>
                    </button>

                    <p
                      className={`rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed ${
                        !selectedResolution.isCompatibleWindows
                          ? 'border-amber-200/80 bg-amber-50/70 text-amber-950'
                          : 'border-slate-200 bg-slate-50 text-slate-600'
                      }`}
                    >
                      {!selectedResolution.isCompatibleWindows ? (
                        <>
                          <strong>Lưu ý trên Windows:</strong> Bản gốc này dùng nén{' '}
                          <strong>HEVC (H.265)</strong>. Nếu Windows báo thiếu codec{' '}
                          <span className="font-mono">0xc00d5212</span> (chỉ có tiếng, mất hình), hãy chọn{' '}
                          <strong>1080p H.264</strong> hoặc <strong>2K / 4K H.264</strong> ở trên để mở xem ngay không cần cài thêm codec.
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
                    className="flex w-full items-center justify-between gap-4 rounded-xl bg-rose-600 px-5 py-3.5 text-left text-white hover:bg-rose-700 disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2.5 text-sm font-semibold whitespace-nowrap">
                      <ImageIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Tải Ảnh Đang Xem (#{slideIndex + 1})</span>
                    </span>
                    <span className="font-mono text-xs text-rose-100 whitespace-nowrap">
                      JPG Gốc
                    </span>
                  </button>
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
                          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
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
                      onTriggerDownload(video.downloadUrls.music!, 'Nhạc MP3', {
                        filename:
                          extractFilenameFromDownloadUrl(video.downloadUrls.music!) ||
                          `tikclean_${video.id}_audio.mp3`,
                      })
                    }
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-60 disabled:cursor-wait transition-colors whitespace-nowrap cursor-pointer"
                  >
                    {activeDownloadLabel === 'Nhạc MP3' ? (
                      <Loader2 className="h-4 w-4 text-rose-600 shrink-0 animate-spin" aria-hidden="true" />
                    ) : (
                      <Music className="h-4 w-4 text-slate-500 shrink-0" aria-hidden="true" />
                    )}
                    <span>
                      {activeDownloadLabel === 'Nhạc MP3'
                        ? 'Đang tải MP3...'
                        : 'Tải Nhạc Nền (MP3)'}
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
                          extractFilenameFromDownloadUrl(video.downloadUrls.cover!) ||
                          `tikclean_${video.id}_cover.jpg`,
                      })
                    }
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-60 disabled:cursor-wait transition-colors whitespace-nowrap cursor-pointer"
                  >
                    {activeDownloadLabel === 'Ảnh bìa' ? (
                      <Loader2 className="h-4 w-4 text-rose-600 shrink-0 animate-spin" aria-hidden="true" />
                    ) : (
                      <ImageIcon className="h-4 w-4 text-slate-500 shrink-0" aria-hidden="true" />
                    )}
                    <span>
                      {activeDownloadLabel === 'Ảnh bìa'
                        ? 'Đang tải ảnh bìa...'
                        : 'Tải Ảnh Bìa'}
                    </span>
                  </button>
                ) : null}
              </div>

              {downloadError ? (
                <p
                  role="alert"
                  className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
                >
                  {downloadError}
                </p>
              ) : null}

              {readyDownload ? (
                <div
                  role="status"
                  className="flex flex-col gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs text-emerald-950 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-emerald-900">
                      Đã sẵn sàng lưu về máy ({formatFileSize(readyDownload.sizeBytes)})
                    </p>
                    <p className="mt-0.5 truncate font-mono text-[11px] text-emerald-800">
                      {readyDownload.filename}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <a
                      href={readyDownload.blobUrl}
                      download={readyDownload.filename}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 transition-colors whitespace-nowrap"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Lưu tệp về máy</span>
                    </a>
                    <a
                      href={readyDownload.directUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1.5 text-xs font-medium text-emerald-900 hover:bg-emerald-100 transition-colors whitespace-nowrap"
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
                    className="text-xs text-slate-500 underline decoration-slate-300 underline-offset-3 hover:text-slate-800 disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    Tải bản gốc có watermark TikTok ({formatFileSize(video.sizes.wm)})
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
