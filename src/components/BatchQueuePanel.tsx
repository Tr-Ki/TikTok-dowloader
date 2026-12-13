import { Download, ExternalLink, FileSpreadsheet, Loader2, Music } from 'lucide-react';
import type { BatchItem, ReadyDownloadInfo } from '../types/tiktok';
import { buildBatchCsv, triggerTextFileDownload } from '../utils/creatorKit';
import { formatDuration, formatFileSize } from '../utils/tiktokUrl';

interface BatchQueuePanelProps {
  items: BatchItem[];
  onTriggerDownload: (
    url: string,
    label: string,
    options?: { isTranscode?: boolean; filename?: string }
  ) => void;
  activeDownloadLabel?: string | null;
  downloadError?: string | null;
  readyDownload?: ReadyDownloadInfo | null;
  onSelectForPreview: (item: BatchItem) => void;
}

export function BatchQueuePanel({
  items,
  onTriggerDownload,
  activeDownloadLabel = null,
  downloadError = null,
  readyDownload = null,
  onSelectForPreview,
}: BatchQueuePanelProps) {
  if (items.length === 0) {
    return null;
  }

  const succeededCount = items.filter((i) => i.status === 'success').length;

  const handleExportCsv = () => {
    const csv = buildBatchCsv(items);
    triggerTextFileDownload(
      csv,
      `tikclean_batch_research_${new Date().toISOString().slice(0, 10)}.csv`,
      'text/csv;charset=utf-8'
    );
  };

  return (
    <section
      aria-label="Hàng đợi tải hàng loạt"
      className="mx-auto max-w-6xl px-4 pb-10 sm:px-6"
    >
      <div className="mx-auto max-w-5xl rounded-3xl border border-white/10 bg-slate-900/60 backdrop-blur-xl shadow-2xl shadow-black/40 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/5 px-6 py-4">
          <h2 className="font-display text-lg font-semibold text-white">
            Kết quả xử lý hàng loạt ({items.length})
          </h2>
          <div className="flex items-center gap-3">
            <span className="text-xs font-mono tabular-nums text-slate-400">
              Hoàn tất {succeededCount}/{items.length}
            </span>
            {succeededCount > 0 ? (
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20 transition cursor-pointer"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Xuất CSV / Excel</span>
              </button>
            ) : null}
          </div>
        </div>

        {downloadError ? (
          <div
            role="alert"
            className="border-b border-rose-500/20 bg-rose-950/40 px-6 py-3 text-xs font-medium text-rose-300"
          >
            {downloadError}
          </div>
        ) : null}

        {readyDownload ? (
          <div
            role="status"
            className="flex flex-col gap-2 border-b border-emerald-500/30 bg-emerald-950/40 px-6 py-3 text-xs text-emerald-100 sm:flex-row sm:items-center sm:justify-between"
          >
            <span className="truncate font-medium">
              Đã sẵn sàng ({formatFileSize(readyDownload.sizeBytes)}):{' '}
              <span className="font-mono text-emerald-300">{readyDownload.filename}</span>
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <a
                href={readyDownload.blobUrl}
                download={readyDownload.filename}
                className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 font-semibold text-white shadow-md shadow-emerald-600/30 hover:bg-emerald-500 transition-colors"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Lưu tệp về máy</span>
              </a>
              <a
                href={readyDownload.directUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-xl border border-emerald-500/30 bg-emerald-900/40 px-2.5 py-1.5 font-medium text-emerald-200 hover:bg-emerald-900/60 transition-colors"
              >
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
                <span>Mở tab mới</span>
              </a>
            </div>
          </div>
        ) : null}

        <div className="divide-y divide-white/5">
          {items.map((item) => (
            <div
              key={item.id}
              className="flex flex-col gap-3 px-6 py-4.5 hover:bg-white/[0.02] transition-colors sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 flex-1">
                {item.status === 'success' && item.video ? (
                  <div>
                    <button
                      type="button"
                      onClick={() => onSelectForPreview(item)}
                      className="text-left font-medium text-sm sm:text-base text-slate-100 hover:text-rose-400 transition-colors line-clamp-1 cursor-pointer"
                    >
                      {item.video.title}
                    </button>
                    <p className="mt-1 text-xs text-slate-400 font-mono tabular-nums">
                      @{item.video.author.uniqueId} · {formatDuration(item.video.duration)} ·{' '}
                      {formatFileSize(item.video.sizes.hd || item.video.sizes.sd)}
                    </p>
                  </div>
                ) : (
                  <div>
                    <p className="text-sm font-mono text-slate-300 truncate">
                      {item.inputUrl}
                    </p>
                    {item.status === 'error' ? (
                      <p className="mt-1 text-xs text-rose-400">{item.error}</p>
                    ) : null}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {item.status === 'pending' || item.status === 'loading' ? (
                  <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    <span>Đang trích xuất...</span>
                  </span>
                ) : item.status === 'success' && item.video ? (
                  (() => {
                    const isHdHevc = item.video.codecs?.hd === 'hevc';
                    const primaryUrl =
                      isHdHevc && item.video.downloadUrls.sd
                        ? item.video.downloadUrls.sd
                        : item.video.downloadUrls.hd || item.video.downloadUrls.sd;
                    const opt1080H264 = item.video.resolutionOptions?.find(
                      (opt) => opt.id === 'hd_1080p_h264'
                    );

                    return (
                      <>
                        {primaryUrl ? (
                          <button
                            type="button"
                            disabled={Boolean(activeDownloadLabel)}
                            onClick={() =>
                              onTriggerDownload(
                                primaryUrl,
                                isHdHevc ? `H.264 ${item.video!.id}` : `Batch ${item.video!.id}`
                              )
                            }
                            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-rose-600 to-rose-500 px-3.5 py-2 text-xs font-semibold text-white shadow-md shadow-rose-600/25 hover:from-rose-500 hover:to-rose-600 disabled:opacity-60 transition-all whitespace-nowrap cursor-pointer"
                          >
                            <Download className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{isHdHevc ? 'Tải Nhanh (H.264)' : 'Tải MP4 Không Logo'}</span>
                          </button>
                        ) : null}
                        {opt1080H264 ? (
                          <button
                            type="button"
                            disabled={Boolean(activeDownloadLabel)}
                            onClick={() =>
                              onTriggerDownload(opt1080H264.downloadUrl, `1080p H.264 ${item.video!.id}`, {
                                isTranscode: true,
                                filename: opt1080H264.filename,
                              })
                            }
                            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 py-2 text-xs font-medium text-white hover:bg-white/15 disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
                          >
                            <Download className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>1080p H.264</span>
                          </button>
                        ) : null}
                        {item.video.downloadUrls.music ? (
                          <button
                            type="button"
                            disabled={Boolean(activeDownloadLabel)}
                            onClick={() =>
                              onTriggerDownload(
                                item.video!.downloadUrls.music!,
                                `MP3 ${item.video!.id}`
                              )
                            }
                            aria-label={`Tải nhạc MP3 của @${item.video.author.uniqueId}`}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-white/10 hover:text-white disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
                          >
                            <Music className="h-3.5 w-3.5 text-rose-400" aria-hidden="true" />
                            <span>MP3</span>
                          </button>
                        ) : null}
                      </>
                    );
                  })()
                ) : (
                  <span className="text-xs font-medium text-rose-400">Thất bại</span>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
