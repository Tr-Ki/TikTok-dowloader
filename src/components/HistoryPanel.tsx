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
      className="mx-auto max-w-6xl px-4 py-10 sm:px-6"
    >
      <div className="mx-auto max-w-5xl">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900">
              Lịch sử trích xuất gần đây
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Lưu cục bộ trên trình duyệt để bạn mở lại hoặc tải nhanh bất kỳ lúc nào.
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
                  placeholder="Tìm tác giả, nội dung..."
                  className="h-9 w-52 rounded-lg border border-slate-200 bg-white pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-rose-500 focus:outline-none focus:ring-2 focus:ring-rose-500/20"
                />
              </div>

              <button
                type="button"
                onClick={onClearAll}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-rose-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Xóa tất cả</span>
              </button>
            </div>
          ) : null}
        </div>

        <div className="mt-5 rounded-2xl border border-slate-200 bg-white overflow-hidden">
          {entries.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
              <History className="h-7 w-7 text-slate-300" aria-hidden="true" />
              <p className="mt-3 text-sm font-medium text-slate-700">
                Chưa có video nào trong lịch sử
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Dán liên kết TikTok ở khung phía trên để trích xuất và xóa logo video đầu tiên.
              </p>
            </div>
          ) : filtered.length === 0 ? (
            <div className="px-6 py-10 text-center text-sm text-slate-500">
              Không tìm thấy kết quả phù hợp với “{searchQuery}”.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {filtered.map((entry) => (
                <div
                  key={entry.videoId}
                  className="flex flex-col gap-3 px-5 py-3.5 hover:bg-slate-50/70 transition-colors sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-slate-900 truncate">
                      {entry.title}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500 font-mono tabular-nums">
                      @{entry.authorHandle} ·{' '}
                      {entry.isSlideshow ? 'Slideshow ảnh' : formatDuration(entry.duration)} ·{' '}
                      {formatFileSize(entry.hdSize || entry.sdSize)}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onReloadEntry(entry)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-rose-300 hover:text-rose-700 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Mở lại</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveEntry(entry.videoId)}
                      aria-label={`Xóa video của @${entry.authorHandle} khỏi lịch sử`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-700 transition-colors cursor-pointer"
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
