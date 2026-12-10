import { History, RotateCcw, Search, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { HistoryEntry } from '../types/tiktok';
import {
  filterHistoryEntries,
  formatDuration,
  formatFileSize,
} from '../utils/tiktokUrl';

interface HistoryPanelProps {
  entries: HistoryEntry[];
  onReloadEntry: (entry: HistoryEntry) => void;
  onRemoveEntry: (videoId: string) => void;
  onClearAll: () => void;
}

export function HistoryPanel({
  entries,
  onReloadEntry,
  onRemoveEntry,
  onClearAll,
}: HistoryPanelProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const filtered = filterHistoryEntries(entries, searchQuery);

  return (
    <section
      id="history"
      aria-label="Lịch sử tải gần đây"
      className="mx-auto max-w-6xl px-4 py-12 sm:px-6"
    >
      <div className="mx-auto max-w-5xl">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
              Lịch sử trích xuất gần đây
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              Lưu cục bộ an toàn trên trình duyệt để bạn mở lại hoặc tải nhanh bất kỳ lúc nào.
            </p>
          </div>

          {entries.length > 0 ? (
            <div className="flex items-center gap-3">
              <div className="relative">
                <label htmlFor="history-search" className="sr-only">
                  Tìm kiếm trong lịch sử
                </label>
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  id="history-search"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tìm tác giả, tiêu đề..."
                  className="h-10 w-52 sm:w-60 rounded-xl border border-white/10 bg-slate-950/80 pr-3 pl-9 text-sm text-white placeholder:text-slate-500 focus:border-rose-500/80 focus:outline-none focus:ring-4 focus:ring-rose-500/15 transition-all"
                />
              </div>

              <button
                type="button"
                onClick={onClearAll}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3.5 text-xs font-medium text-slate-300 hover:bg-rose-950/40 hover:border-rose-500/30 hover:text-rose-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Xóa tất cả</span>
              </button>
            </div>
          ) : null}
        </div>

        <div className="mt-6 rounded-3xl border border-white/10 bg-slate-900/60 backdrop-blur-xl shadow-2xl shadow-black/40 overflow-hidden">
          {entries.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
              <History className="h-8 w-8 text-slate-600" aria-hidden="true" />
              <p className="mt-3 text-sm font-medium text-slate-300">
                Chưa có video nào trong lịch sử
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Dán liên kết TikTok ở khung phía trên để trích xuất và xóa logo video đầu tiên.
              </p>
            </div>
          ) : filtered.length === 0 ? (
            <div className="px-6 py-12 text-center text-sm text-slate-400">
              Không tìm thấy kết quả phù hợp với “{searchQuery}”.
            </div>
          ) : (
            <div className="divide-y divide-white/5">
              {filtered.map((entry) => (
                <div
                  key={entry.videoId}
                  className="flex flex-col gap-3 px-6 py-4 hover:bg-white/[0.02] transition-colors sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm sm:text-base font-medium text-slate-100 truncate">
                      {entry.title}
                    </p>
                    <p className="mt-1 text-xs text-slate-400 font-mono tabular-nums">
                      @{entry.authorHandle} ·{' '}
                      {entry.isSlideshow ? 'Slideshow ảnh' : formatDuration(entry.duration)} ·{' '}
                      {formatFileSize(entry.hdSize || entry.sdSize)}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onReloadEntry(entry)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-rose-500/50 hover:bg-rose-950/30 hover:text-rose-200 transition-all whitespace-nowrap cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Mở lại</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveEntry(entry.videoId)}
                      aria-label={`Xóa video của @${entry.authorHandle} khỏi lịch sử`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-xl text-slate-400 hover:bg-rose-950/40 hover:text-rose-400 transition-colors cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
