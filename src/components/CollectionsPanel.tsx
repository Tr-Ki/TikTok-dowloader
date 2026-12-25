import {
  AlertTriangle,
  Bookmark,
  FileSpreadsheet,
  Folder,
  FolderPlus,
  Plus,
  RotateCcw,
  Search,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { useState } from 'react';
import {
  buildCollectionsCsv,
  buildVideoStatsDisplay,
  DEFAULT_COLLECTION_FOLDER,
  filterCollectionItems,
  getCollectionFolderCounts,
  MAX_COLLECTION_FOLDERS,
  MAX_COLLECTION_ITEMS,
  MAX_TAGS_PER_ITEM,
  type CollectionItem,
  type CollectionsMutationResult,
  type CollectionsState,
} from '../utils/collections';
import { triggerTextFileDownload } from '../utils/creatorKit';
import { formatDuration } from '../utils/tiktokUrl';

interface CollectionsPanelProps {
  state: CollectionsState;
  storageWarning: string | null;
  corrupted: boolean;
  skippedCount: number;
  onReloadItem: (item: CollectionItem) => void;
  onRemoveItem: (itemId: string) => void;
  onMoveItemFolder: (itemId: string, folder: string) => CollectionsMutationResult;
  onAddTag: (itemId: string, rawTag: string) => CollectionsMutationResult;
  onRemoveTag: (itemId: string, tag: string) => void;
  onAddFolder: (rawName: string) => CollectionsMutationResult;
  onDeleteFolder: (folderName: string) => CollectionsMutationResult;
  onResetAll: () => void;
}

export function CollectionsPanel({
  state,
  storageWarning,
  corrupted,
  skippedCount,
  onReloadItem,
  onRemoveItem,
  onMoveItemFolder,
  onAddTag,
  onRemoveTag,
  onAddFolder,
  onDeleteFolder,
  onResetAll,
}: CollectionsPanelProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFolder, setSelectedFolder] = useState<string>('Tất cả');
  const [newFolderName, setNewFolderName] = useState('');
  const [folderError, setFolderError] = useState<string | null>(null);
  const [tagDrafts, setTagDrafts] = useState<Record<string, string>>({});
  const [tagErrors, setTagErrors] = useState<Record<string, string | null>>({});
  const [confirmResetStep, setConfirmResetStep] = useState(false);

  const counts = getCollectionFolderCounts(state);
  const activeFolder =
    selectedFolder !== 'Tất cả' && !state.folders.includes(selectedFolder)
      ? 'Tất cả'
      : selectedFolder;

  const filteredItems = filterCollectionItems(state.items, {
    query: searchQuery,
    folder: activeFolder,
  });

  const isFiltered = activeFolder !== 'Tất cả' || searchQuery.trim().length > 0;
  const exportScopeLabel = isFiltered
    ? `Đang xuất ${filteredItems.length} mục đang lọc${
        activeFolder !== 'Tất cả' ? ` (thư mục "${activeFolder}")` : ''
      }${searchQuery.trim() ? ` · từ khóa "${searchQuery.trim()}"` : ''}`
    : `Đang xuất toàn bộ ${filteredItems.length} mục`;

  const handleExportCsv = () => {
    if (filteredItems.length === 0) return;
    const csv = buildCollectionsCsv(filteredItems);
    const dateStamp = new Date().toISOString().slice(0, 10);
    triggerTextFileDownload(
      csv,
      `tikclean_collections_${dateStamp}.csv`,
      'text/csv;charset=utf-8'
    );
  };

  const handleCreateFolder = (e: React.FormEvent) => {
    e.preventDefault();
    const res = onAddFolder(newFolderName);
    if (!res.ok) {
      setFolderError(res.error || 'Không thể tạo thư mục.');
      return;
    }
    setFolderError(null);
    setNewFolderName('');
  };

  const handleDeleteFolderClick = (folderName: string) => {
    const res = onDeleteFolder(folderName);
    if (!res.ok) {
      setFolderError(res.error || 'Không thể xóa thư mục.');
      return;
    }
    setFolderError(null);
    if (selectedFolder === folderName) {
      setSelectedFolder('Tất cả');
    }
  };

  const handleAddTagSubmit = (itemId: string) => {
    const raw = tagDrafts[itemId] || '';
    const res = onAddTag(itemId, raw);
    if (!res.ok) {
      setTagErrors((prev) => ({
        ...prev,
        [itemId]: res.error || 'Thẻ không hợp lệ.',
      }));
      return;
    }
    setTagErrors((prev) => ({ ...prev, [itemId]: null }));
    setTagDrafts((prev) => ({ ...prev, [itemId]: '' }));
  };

  return (
    <section
      id="collections"
      aria-label="Bộ sưu tập đã lưu"
      className="mx-auto max-w-6xl scroll-mt-20 px-4 py-12 sm:px-6 border-t border-white/[0.06]"
    >
      <div className="mx-auto max-w-5xl space-y-5">
        {/* Header & summary */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-2">
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-[-0.03em] text-[#f5f7fa]">
                Bộ sưu tập của bạn
              </h2>
              <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 font-mono text-xs text-slate-300 tabular-nums">
                {counts.total}/{MAX_COLLECTION_ITEMS}
              </span>
            </div>
            <p className="mt-1 text-xs sm:text-sm text-[#949ba8]">
              Lưu cục bộ trên trình duyệt theo thư mục và thẻ. Không lưu link tải hết hạn và không gửi lên máy chủ.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filteredItems.length === 0}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#00e5c3]/25 bg-[#00e5c3]/10 px-3 text-xs font-semibold text-[#00e5c3] hover:bg-[#00e5c3]/15 disabled:opacity-45 transition-colors whitespace-nowrap cursor-pointer"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Xuất CSV ({filteredItems.length})</span>
            </button>

            {!confirmResetStep ? (
              <button
                type="button"
                onClick={() => setConfirmResetStep(true)}
                disabled={state.items.length === 0 && !corrupted && state.folders.length <= 5}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 text-xs font-medium text-[#b5bcc9] hover:bg-[#ff2e54]/10 hover:border-[#ff2e54]/30 hover:text-[#ff8fa3] disabled:opacity-45 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Đặt lại</span>
              </button>
            ) : (
              <div
                role="group"
                aria-label="Xác nhận đặt lại bộ sưu tập"
                className="flex flex-wrap items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-950/40 px-2.5 py-1.5"
              >
                <span className="text-[11px] font-medium text-rose-200">
                  Xóa toàn bộ bộ sưu tập?
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onResetAll();
                    setSelectedFolder('Tất cả');
                    setSearchQuery('');
                    setConfirmResetStep(false);
                  }}
                  className="rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-rose-500 cursor-pointer"
                >
                  Xác nhận xóa
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmResetStep(false)}
                  className="rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:bg-white/10 cursor-pointer"
                >
                  Hủy
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Storage / corruption warnings */}
        {storageWarning ? (
          <div
            role="alert"
            className="flex flex-col gap-2.5 rounded-2xl border border-amber-500/35 bg-amber-950/35 px-4 py-3 text-xs text-amber-200 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400 mt-0.5" aria-hidden="true" />
              <span>{storageWarning}</span>
            </div>
            {corrupted ? (
              <button
                type="button"
                onClick={() => setConfirmResetStep(true)}
                className="self-start sm:self-auto rounded-lg border border-amber-400/40 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-100 hover:bg-amber-500/25 whitespace-nowrap cursor-pointer"
              >
                Đặt lại bộ sưu tập
              </button>
            ) : null}
          </div>
        ) : null}

        {skippedCount > 0 ? (
          <p
            role="status"
            className="rounded-2xl border border-amber-500/25 bg-amber-950/20 px-4 py-2.5 text-xs text-amber-200"
          >
            Đã bỏ qua {skippedCount} mục bị thiếu dữ liệu hoặc không hợp lệ khi tải bộ sưu tập.
          </p>
        ) : null}

        {/* Search + CSV scope note + Create custom folder */}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="md:col-span-7 space-y-1.5">
            <div className="relative">
              <label htmlFor="collections-search" className="sr-only">
                Tìm kiếm bộ sưu tập
              </label>
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#6c7382]"
                aria-hidden="true"
              />
              <input
                id="collections-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm tiêu đề, tác giả, thẻ, ID (hỗ trợ không dấu)..."
                className="h-10 w-full rounded-xl border border-white/[0.08] bg-[#07090d] pr-3 pl-9 text-sm text-[#f5f7fa] placeholder:text-[#5b6270] focus:border-[#ff2e54]/70 focus:outline-none focus:ring-4 focus:ring-[#ff2e54]/12 transition-all"
              />
            </div>
            <p className="text-[11px] text-[#7a8190]">{exportScopeLabel}</p>
          </div>

          <form
            onSubmit={handleCreateFolder}
            className="md:col-span-5 flex flex-col gap-1.5"
          >
            <div className="flex items-center gap-2">
              <label htmlFor="new-collection-folder" className="sr-only">
                Tạo thư mục mới
              </label>
              <input
                id="new-collection-folder"
                type="text"
                maxLength={40}
                value={newFolderName}
                onChange={(e) => {
                  setNewFolderName(e.target.value);
                  if (folderError) setFolderError(null);
                }}
                placeholder={`Thư mục mới (${state.folders.length}/${MAX_COLLECTION_FOLDERS})...`}
                className="h-10 min-w-0 flex-1 rounded-xl border border-white/[0.08] bg-[#07090d] px-3 text-xs sm:text-sm text-[#f5f7fa] placeholder:text-[#5b6270] focus:border-[#ff2e54]/70 focus:outline-none"
              />
              <button
                type="submit"
                disabled={state.folders.length >= MAX_COLLECTION_FOLDERS}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.05] px-3 text-xs font-semibold text-white hover:bg-white/10 disabled:opacity-45 whitespace-nowrap cursor-pointer shrink-0"
              >
                <FolderPlus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Thêm</span>
              </button>
            </div>
            {folderError ? (
              <p role="alert" className="text-[11px] text-rose-300">
                {folderError}
              </p>
            ) : null}
          </form>
        </div>

        {/* Folder tabs with counts & delete action for non-default folders */}
        <div
          role="tablist"
          aria-label="Lọc bộ sưu tập theo thư mục"
          className="flex flex-wrap items-center gap-1.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeFolder === 'Tất cả'}
            onClick={() => setSelectedFolder('Tất cả')}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
              activeFolder === 'Tất cả'
                ? 'border-[#ff2e54]/50 bg-[#ff2e54]/12 text-[#ff8fa3]'
                : 'border-white/[0.07] bg-white/[0.02] text-[#8a92a1] hover:text-white hover:border-white/[0.14]'
            }`}
          >
            <Bookmark className="h-3 w-3 opacity-80" aria-hidden="true" />
            <span>Tất cả</span>
            <span className="font-mono text-[11px] opacity-75 tabular-nums">
              {counts.total}
            </span>
          </button>

          {state.folders.map((folder) => {
            const count = counts.byFolder[folder] ?? 0;
            const isSelected = activeFolder === folder;
            const canDelete = folder !== DEFAULT_COLLECTION_FOLDER;

            return (
              <div
                key={folder}
                className={`inline-flex items-center rounded-xl border text-xs font-medium transition ${
                  isSelected
                    ? 'border-[#ff2e54]/50 bg-[#ff2e54]/12 text-[#ff8fa3]'
                    : 'border-white/[0.07] bg-white/[0.02] text-[#8a92a1] hover:text-white hover:border-white/[0.14]'
                }`}
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setSelectedFolder(folder)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 cursor-pointer"
                >
                  <Folder className="h-3 w-3 opacity-75 shrink-0" aria-hidden="true" />
                  <span className="max-w-[140px] truncate">{folder}</span>
                  <span className="font-mono text-[11px] opacity-75 tabular-nums">
                    {count}
                  </span>
                </button>
                {canDelete ? (
                  <button
                    type="button"
                    aria-label={`Xóa thư mục ${folder}`}
                    title={`Xóa thư mục "${folder}" (mục bên trong sẽ chuyển về "${DEFAULT_COLLECTION_FOLDER}")`}
                    onClick={() => handleDeleteFolderClick(folder)}
                    className="mr-1 inline-flex h-5 w-5 items-center justify-center rounded-md text-slate-400 hover:bg-rose-500/20 hover:text-rose-200 transition-colors cursor-pointer"
                  >
                    <X className="h-3 w-3" aria-hidden="true" />
                  </button>
                ) : null}
              </div>
            );
          })}
        </div>

        {/* Items list */}
        <div className="studio-surface-subtle rounded-3xl overflow-hidden">
          {state.items.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-white/[0.08] bg-white/[0.03]">
                <Bookmark className="h-5 w-5 text-[#6c7382]" aria-hidden="true" />
              </div>
              <p className="mt-3 text-sm font-semibold text-[#e6e9f0]">
                Bộ sưu tập đang trống
              </p>
              <p className="mt-1 text-xs text-[#7a8190]">
                Trích xuất một video TikTok rồi nhấn “Lưu vào bộ sưu tập” để phân loại theo thư mục và thẻ.
              </p>
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="px-6 py-10 text-center text-sm text-[#8a92a1]">
              Không có mục nào trong “{activeFolder}”
              {searchQuery.trim() ? ` khớp với “${searchQuery.trim()}”` : ''}.
            </div>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {filteredItems.map((item) => {
                const statsDisplay = buildVideoStatsDisplay(item.stats);
                const draftTag = tagDrafts[item.id] || '';
                const tagErr = tagErrors[item.id];

                return (
                  <article
                    key={item.id}
                    className="p-4 sm:px-6 sm:py-5 space-y-3 hover:bg-white/[0.02] transition-colors"
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0 flex-1 space-y-1">
                        <h3 className="text-sm sm:text-base font-medium text-[#f5f7fa] leading-snug break-words">
                          {item.title || '(Không có tiêu đề)'}
                        </h3>
                        <p className="text-xs text-[#8a92a1] font-mono tabular-nums flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="font-sans text-slate-300">
                            {item.authorNickname}
                          </span>
                          <span>@{item.authorHandle}</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {item.isSlideshow ? 'Slideshow' : formatDuration(item.duration)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{statsDisplay.plays} xem</span>
                          <span aria-hidden="true">·</span>
                          <span>{statsDisplay.likes} thích</span>
                          <span aria-hidden="true">·</span>
                          <span className="text-cyan-300">
                            {statsDisplay.engagementRate}
                          </span>
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <select
                          aria-label={`Đổi thư mục cho ${item.title}`}
                          value={item.folder}
                          onChange={(e) => onMoveItemFolder(item.id, e.target.value)}
                          className="h-8 max-w-[165px] rounded-xl border border-white/[0.08] bg-[#07090d] px-2.5 text-xs text-[#d0d5df] focus:border-[#ff2e54]/70 focus:outline-none cursor-pointer"
                        >
                          {state.folders.map((folder) => (
                            <option key={folder} value={folder}>
                              {folder}
                            </option>
                          ))}
                        </select>

                        <button
                          type="button"
                          onClick={() => onReloadItem(item)}
                          className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.03] px-2.5 text-xs font-medium text-[#e6e9f0] hover:border-[#ff2e54]/40 hover:bg-[#ff2e54]/10 hover:text-[#ff8fa3] transition-all whitespace-nowrap cursor-pointer"
                        >
                          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Mở lại</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onRemoveItem(item.id)}
                          aria-label={`Xóa ${item.title} khỏi bộ sưu tập`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-xl text-[#7a8190] hover:bg-[#ff2e54]/12 hover:text-[#ff5c7a] transition-colors cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    {/* Tags row */}
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {item.tags.map((tag) => (
                          <span
                            key={tag}
                            className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/25 bg-cyan-500/10 px-2 py-0.5 text-[11px] font-medium text-cyan-200"
                          >
                            <Tag className="h-2.5 w-2.5 opacity-75" aria-hidden="true" />
                            <span>#{tag}</span>
                            <button
                              type="button"
                              aria-label={`Bỏ thẻ ${tag}`}
                              onClick={() => onRemoveTag(item.id, tag)}
                              className="ml-0.5 rounded hover:bg-cyan-400/20 p-0.5 cursor-pointer"
                            >
                              <X className="h-2.5 w-2.5" aria-hidden="true" />
                            </button>
                          </span>
                        ))}

                        {item.tags.length < MAX_TAGS_PER_ITEM ? (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              handleAddTagSubmit(item.id);
                            }}
                            className="inline-flex items-center gap-1"
                          >
                            <input
                              type="text"
                              maxLength={31}
                              value={draftTag}
                              onChange={(e) => {
                                setTagDrafts((prev) => ({
                                  ...prev,
                                  [item.id]: e.target.value,
                                }));
                                if (tagErr) {
                                  setTagErrors((prev) => ({
                                    ...prev,
                                    [item.id]: null,
                                  }));
                                }
                              }}
                              placeholder="+ thêm thẻ..."
                              aria-label={`Thêm thẻ cho ${item.title}`}
                              className="h-7 w-28 rounded-lg border border-white/10 bg-[#07090d] px-2 text-[11px] text-slate-200 placeholder:text-slate-500 focus:border-cyan-400/60 focus:outline-none"
                            />
                            <button
                              type="submit"
                              aria-label="Gắn thẻ"
                              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
                            >
                              <Plus className="h-3 w-3" aria-hidden="true" />
                            </button>
                          </form>
                        ) : (
                          <span className="text-[11px] text-slate-500">
                            Đã đủ {MAX_TAGS_PER_ITEM} thẻ
                          </span>
                        )}
                      </div>
                      {tagErr ? (
                        <p role="alert" className="text-[11px] text-rose-300">
                          {tagErr}
                        </p>
                      ) : null}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
