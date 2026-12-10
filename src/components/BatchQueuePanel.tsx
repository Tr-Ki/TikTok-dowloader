import { Download, Loader2, Music } from 'lucide-react';
import type { BatchItem } from '../types/tiktok';
import { formatDuration, formatFileSize } from '../utils/tiktokUrl';

interface BatchQueuePanelProps {
  items: BatchItem[];
  onTriggerDownload: (url: string, label: string) => void;
  onSelectForPreview: (item: BatchItem) => void;
}

export function BatchQueuePanel({
  items,
  onTriggerDownload,
  onSelectForPreview,
}: BatchQueuePanelProps) {
  if (items.length === 0) {
    return null;
  }

  return (
    <section
      aria-label="Hàng đợi tải hàng loạt"
      className="mx-auto max-w-6xl px-4 pb-10 sm:px-6"
    >
      <div className="mx-auto max-w-5xl rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-5 py-4">
          <h2 className="font-display text-lg font-semibold text-slate-900">
            Kết quả xử lý hàng loạt ({items.length})
          </h2>
          <span className="text-xs font-mono tabular-nums text-slate-500">
            Hoàn tất {items.filter((i) => i.status === 'success').length}/{items.length}
          </span>
        </div>

        <div className="divide-y divide-slate-100">
          {items.map((item) => (
            <div
              key={item.id}
              className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 flex-1">
                {item.status === 'success' && item.video ? (
                  <div>
                    <button
                      type="button"
                      onClick={() => onSelectForPreview(item)}
                      className="text-left font-medium text-sm text-slate-900 hover:text-rose-600 transition-colors line-clamp-1 cursor-pointer"
                    >
                      {item.video.title}
                    </button>
                    <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
                      @{item.video.author.uniqueId} · {formatDuration(item.video.duration)} ·{' '}
                      {formatFileSize(item.video.sizes.hd || item.video.sizes.sd)}
                    </p>
                  </div>
                ) : (
                  <div>
                    <p className="text-sm font-mono text-slate-700 truncate">
                      {item.inputUrl}
                    </p>
                    {item.status === 'error' ? (
                      <p className="mt-1 text-xs text-rose-700">{item.error}</p>
                    ) : null}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {item.status === 'pending' || item.status === 'loading' ? (
                  <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    <span>Đang trích xuất...</span>
                  </span>
                ) : item.status === 'success' && item.video ? (
                  <>
                    {(item.video.downloadUrls.hd || item.video.downloadUrls.sd) ? (
                      <button
                        type="button"
                        onClick={() =>
                          onTriggerDownload(
                            (item.video!.downloadUrls.hd || item.video!.downloadUrls.sd)!,
                            `Batch ${item.video!.id}`
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-700 transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Tải MP4 Không Logo</span>
                      </button>
                    ) : null}
                    {item.video.downloadUrls.music ? (
                      <button
                        type="button"
                        onClick={() =>
                          onTriggerDownload(
                            item.video!.downloadUrls.music!,
                            `MP3 ${item.video!.id}`
                          )
                        }
                        aria-label={`Tải nhạc MP3 của @${item.video.author.uniqueId}`}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <Music className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>MP3</span>
                      </button>
                    ) : null}
                  </>
                ) : (
                  <span className="text-xs font-medium text-rose-700">Thất bại</span>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
