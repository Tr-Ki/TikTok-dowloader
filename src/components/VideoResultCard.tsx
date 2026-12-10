import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  Film,
  Image as ImageIcon,
  Music,
  User,
} from 'lucide-react';
import { useState } from 'react';
import type { ResolvedVideo } from '../types/tiktok';
import {
  formatCompactNumber,
  formatDuration,
  formatFileSize,
} from '../utils/tiktokUrl';

interface VideoResultCardProps {
  video: ResolvedVideo;
  onTriggerDownload: (url: string, label: string) => void;
  activeDownloadLabel: string | null;
}

export function VideoResultCard({
  video,
  onTriggerDownload,
  activeDownloadLabel,
}: VideoResultCardProps) {
  const [previewMode, setPreviewMode] = useState<'clean' | 'watermark'>('clean');
  const [slideIndex, setSlideIndex] = useState(0);
  const [coverFailed, setCoverFailed] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [copiedSource, setCopiedSource] = useState(false);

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
                <video
                  key={activeVideoSrc}
                  src={activeVideoSrc}
                  poster={!coverFailed && video.coverUrl ? video.coverUrl : undefined}
                  controls
                  playsInline
                  preload="metadata"
                  aria-label={`Trình phát video của ${video.author.nickname}`}
                  className="h-full w-full object-contain bg-slate-950"
                  onError={() => setCoverFailed(true)}
                />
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

          {/* Right column: Creator info, clean unboxed metadata, and download stack */}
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
              <span>{video.isSlideshow ? `Slideshow ${video.imageUrls.length} ảnh` : `Thời lượng ${formatDuration(video.duration)}`}</span>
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
            <div className="mt-6 space-y-3">
              {!video.isSlideshow ? (
                <>
                  {video.downloadUrls.hd ? (
                    <button
                      type="button"
                      onClick={() =>
                        onTriggerDownload(
                          video.downloadUrls.hd!,
                          'MP4 Không Logo (HD)'
                        )
                      }
                      className="flex w-full items-center justify-between gap-4 rounded-xl bg-rose-600 px-5 py-3.5 text-left text-white hover:bg-rose-700 active:bg-rose-800 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:ring-offset-2"
                    >
                      <span className="inline-flex items-center gap-2.5 text-sm font-semibold whitespace-nowrap">
                        <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>
                          {activeDownloadLabel === 'MP4 Không Logo (HD)'
                            ? 'Đang tải bản HD...'
                            : 'Tải Video Không Logo (HD)'}
                        </span>
                      </span>
                      <span className="font-mono text-xs text-rose-100 tabular-nums whitespace-nowrap">
                        {formatFileSize(video.sizes.hd || video.sizes.sd)}
                      </span>
                    </button>
                  ) : null}

                  {video.downloadUrls.sd ? (
                    <button
                      type="button"
                      onClick={() =>
                        onTriggerDownload(
                          video.downloadUrls.sd!,
                          'MP4 Không Logo (Chuẩn)'
                        )
                      }
                      className="flex w-full items-center justify-between gap-4 rounded-xl bg-slate-900 px-5 py-3.5 text-left text-white hover:bg-slate-800 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2"
                    >
                      <span className="inline-flex items-center gap-2.5 text-sm font-semibold whitespace-nowrap">
                        <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>
                          {activeDownloadLabel === 'MP4 Không Logo (Chuẩn)'
                            ? 'Đang tải bản chuẩn...'
                            : 'Tải Video Không Logo (Chuẩn)'}
                        </span>
                      </span>
                      <span className="font-mono text-xs text-slate-300 tabular-nums whitespace-nowrap">
                        {formatFileSize(video.sizes.sd)}
                      </span>
                    </button>
                  ) : null}
                </>
              ) : (
                <div className="space-y-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      onTriggerDownload(
                        `/api/download/${video.token}?variant=slide&index=${slideIndex}`,
                        `Ảnh #${slideIndex + 1}`
                      )
                    }
                    className="flex w-full items-center justify-between gap-4 rounded-xl bg-rose-600 px-5 py-3.5 text-left text-white hover:bg-rose-700 transition-colors cursor-pointer"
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
                          onClick={() =>
                            onTriggerDownload(
                              `/api/download/${video.token}?variant=slide&index=${idx}`,
                              `Ảnh #${idx + 1}`
                            )
                          }
                          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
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
                    onClick={() =>
                      onTriggerDownload(video.downloadUrls.music!, 'Nhạc MP3')
                    }
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Music className="h-4 w-4 text-slate-500 shrink-0" aria-hidden="true" />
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
                    onClick={() =>
                      onTriggerDownload(video.downloadUrls.cover!, 'Ảnh bìa JPG')
                    }
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <ImageIcon className="h-4 w-4 text-slate-500 shrink-0" aria-hidden="true" />
                    <span>Tải Ảnh Bìa (JPG)</span>
                  </button>
                ) : null}
              </div>

              {video.downloadUrls.wm ? (
                <div className="pt-1 flex justify-end">
                  <button
                    type="button"
                    onClick={() =>
                      onTriggerDownload(video.downloadUrls.wm!, 'Bản gốc có logo')
                    }
                    className="text-xs text-slate-500 underline decoration-slate-300 underline-offset-3 hover:text-slate-800 transition-colors cursor-pointer"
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
