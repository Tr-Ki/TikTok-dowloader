import { FileSpreadsheet, Folder, History, RotateCcw, Search, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { HistoryEntry } from '../types/tiktok';
import {
  buildHistoryCsv,
  COLLECTION_FOLDERS,
  triggerTextFileDownload,
} from '../utils/creatorKit';
import {
  filterHistoryEntries,
  formatDuration,
  formatFileSize,
} from '../utils/tiktokUrl';

interface HistoryPanelProps {
  entries: HistoryEntry[];
  onReloadEntry: (entry: HistoryEntry) => void;
  onRemoveEntry: (videoId: string) => void;
  onUpdateFolder: (videoId: string, folder: string) => void;
  onClearAll: () => void;
}

export function HistoryPanel({
  entries,
  onReloadEntry,
  onRemoveEntry,
  onUpdateFolder,
  onClearAll,
}: HistoryPanelProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFolder, setSelectedFolder] = useState<string>('Tất cả');

  const searchFiltered = filterHistoryEntries(entries, searchQuery);
  const filtered =
    selectedFolder === 'Tất cả'
      ? searchFiltered
      : searchFiltered.filter(
          (entry) => (entry.folder || 'Chưa phân loại') === selectedFolder
        );

  const handleExportCsv = () => {
    const csv = buildHistoryCsv(filtered);
    triggerTextFileDownload(
      csv,
      `tikclean_history_${new Date().toISOString().slice(0, 10)}.csv`,
      'text/csv;charset=utf-8'
    );
  };

  return (
    <section
      id="history"
      aria-label="Lịch sử tải gần đây"
      className="mx-auto max-w-6xl scroll-mt-20 px-4 py-14 sm:px-6 border-t border-white/[0.06]"
    >
      <div className="mx-auto max-w-5xl">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-[-0.03em] text-[#f5f7fa]">
              Lịch sử &amp; Bộ sưu tập nghiên cứu
            </h2>
            <p className="mt-1 text-sm text-[#949ba8]">
              Lưu cục bộ trên trình duyệt, phân loại theo thư mục ý tưởng và xuất bảng Excel/CSV bất kỳ lúc nào.
            </p>
          </div>

          {entries.length > 0 ? (
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 shrink-0">
              <div className="relative">
                <label htmlFor="history-search" className="sr-only">
                  Tìm kiếm trong lịch sử
                </label>
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#6c7382]"
                  aria-hidden="true"
                />
                <input
                  id="history-search"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tìm tác giả, tiêu đề..."
                  className="h-10 w-44 sm:w-48 rounded-xl border border-white/[0.08] bg-[#07090d] pr-3 pl-9 text-sm text-[#f5f7fa] placeholder:text-[#5b6270] focus:border-[#ff2e54]/70 focus:outline-none focus:ring-4 focus:ring-[#ff2e54]/12 transition-all"
                />
              </div>

              <button
                type="button"
                onClick={handleExportCsv}
                disabled={filtered.length === 0}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#00e5c3]/25 bg-[#00e5c3]/10 px-3 text-xs font-semibold text-[#00e5c3] hover:bg-[#00e5c3]/15 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Xuất CSV</span>
              </button>

              <button
                type="button"
                onClick={onClearAll}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 text-xs font-medium text-[#b5bcc9] hover:bg-[#ff2e54]/10 hover:border-[#ff2e54]/30 hover:text-[#ff8fa3] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Xóa tất cả</span>
              </button>
            </div>
          ) : null}
        </div>

        {/* Collection Folder Filter Bar */}
        {entries.length > 0 ? (
          <div
            role="tablist"
            aria-label="Lọc theo thư mục bộ sưu tập"
            className="mt-5 flex flex-wrap items-center gap-1.5"
          >
            {(['Tất cả', ...COLLECTION_FOLDERS] as const).map((folder) => {
              const count =
                folder === 'Tất cả'
                  ? entries.length
                  : entries.filter(
                      (e) => (e.folder || 'Chưa phân loại') === folder
                    ).length;
              const isSelected = selectedFolder === folder;
              return (
                <button
                  key={folder}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setSelectedFolder(folder)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                    isSelected
                      ? 'border-[#ff2e54]/50 bg-[#ff2e54]/12 text-[#ff8fa3]'
                      : 'border-white/[0.07] bg-white/[0.02] text-[#8a92a1] hover:text-white hover:border-white/[0.14]'
                  }`}
                >
                  <Folder className="h-3 w-3 opacity-75" aria-hidden="true" />
                  <span>{folder}</span>
                  <span className="font-mono text-[11px] opacity-70 tabular-nums">
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        ) : null}

        <div className="mt-5 studio-surface-subtle rounded-3xl overflow-hidden">
          {entries.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-white/[0.08] bg-white/[0.03]">
                <History className="h-5 w-5 text-[#6c7382]" aria-hidden="true" />
              </div>
              <p className="mt-3.5 text-sm font-semibold text-[#e6e9f0]">
                Chưa có video nào trong lịch sử
              </p>
              <p className="mt-1 text-xs text-[#7a8190]">
                Dán liên kết TikTok ở khung phía trên để trích xuất và xóa logo video đầu tiên.
              </p>
            </div>
          ) : filtered.length === 0 ? (
            <div className="px-6 py-12 text-center text-sm text-[#8a92a1]">
              Không có video nào trong mục “{selectedFolder}”
              {searchQuery ? ` khớp với “${searchQuery}”` : ''}.
            </div>
          ) : (
            <div className="divide-y divide-white/[0.05]">
              {filtered.map((entry) => (
                <div
                  key={entry.videoId}
                  className="flex flex-col gap-3 px-6 py-4 hover:bg-white/[0.02] transition-colors sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm sm:text-base font-medium text-[#f5f7fa] truncate">
                      {entry.title}
                    </p>
                    <p className="mt-1 text-xs text-[#8a92a1] font-mono tabular-nums">
                      @{entry.authorHandle} ·{' '}
                      {entry.isSlideshow ? 'Slideshow ảnh' : formatDuration(entry.duration)} ·{' '}
                      {formatFileSize(entry.hdSize || entry.sdSize)}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <select
                      aria-label={`Chọn thư mục cho video của @${entry.authorHandle}`}
                      value={entry.folder || 'Chưa phân loại'}
                      onChange={(e) => onUpdateFolder(entry.videoId, e.target.value)}
                      className="h-8 rounded-xl border border-white/[0.08] bg-[#07090d] px-2.5 text-xs text-[#d0d5df] focus:border-[#ff2e54]/70 focus:outline-none cursor-pointer"
                    >
                      {COLLECTION_FOLDERS.map((folder) => (
                        <option key={folder} value={folder}>
                          {folder}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => onReloadEntry(entry)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 text-xs font-medium text-[#e6e9f0] hover:border-[#ff2e54]/40 hover:bg-[#ff2e54]/10 hover:text-[#ff8fa3] transition-all whitespace-nowrap cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Mở lại</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveEntry(entry.videoId)}
                      aria-label={`Xóa video của @${entry.authorHandle} khỏi lịch sử`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-xl text-[#7a8190] hover:bg-[#ff2e54]/12 hover:text-[#ff5c7a] transition-colors cursor-pointer"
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
