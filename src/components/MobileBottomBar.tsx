import React from 'react';
import { Bookmark, ClipboardPaste, History, Layers, Link2 } from 'lucide-react';

interface MobileBottomBarProps {
  mode: 'single' | 'batch';
  historyCount: number;
  collectionCount?: number;
  onSelectMode: (mode: 'single' | 'batch') => void;
  onQuickPaste: () => void;
  onScrollToCollections?: () => void;
  onScrollToHistory: () => void;
}

export const MobileBottomBar: React.FC<MobileBottomBarProps> = ({
  mode,
  historyCount,
  collectionCount = 0,
  onSelectMode,
  onQuickPaste,
  onScrollToCollections,
  onScrollToHistory,
}) => {
  return (
    <nav
      aria-label="Thanh thao tác nhanh di động"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-white/[0.08] bg-[#06070a]/92 px-2 py-1.5 backdrop-blur-2xl md:hidden"
      style={{ paddingBottom: 'max(0.375rem, env(safe-area-inset-bottom))' }}
    >
      <div className="mx-auto grid max-w-md grid-cols-5 gap-1">
        <button
          type="button"
          onClick={() => {
            onSelectMode('single');
            document.getElementById('workspace')?.scrollIntoView({ behavior: 'smooth' });
          }}
          className={`flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[11px] font-medium transition cursor-pointer ${
            mode === 'single'
              ? 'bg-[#ff2e54]/14 text-[#ff8fa3]'
              : 'text-[#8a92a1] active:bg-white/5'
          }`}
        >
          <Link2 className="h-4 w-4" />
          <span>Tải đơn</span>
        </button>

        <button
          type="button"
          onClick={() => {
            onSelectMode('batch');
            document.getElementById('workspace')?.scrollIntoView({ behavior: 'smooth' });
          }}
          className={`flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[11px] font-medium transition cursor-pointer ${
            mode === 'batch'
              ? 'bg-[#ff2e54]/14 text-[#ff8fa3]'
              : 'text-[#8a92a1] active:bg-white/5'
          }`}
        >
          <Layers className="h-4 w-4" />
          <span>Hàng loạt</span>
        </button>

        <button
          type="button"
          onClick={onQuickPaste}
          className="flex flex-col items-center justify-center gap-0.5 rounded-xl bg-[#ff2e54] py-1.5 text-[11px] font-semibold text-white shadow-[0_4px_16px_rgba(255,46,84,0.4)] active:opacity-90 cursor-pointer"
        >
          <ClipboardPaste className="h-4 w-4" />
          <span>Dán link</span>
        </button>

        <button
          type="button"
          onClick={
            onScrollToCollections ||
            (() =>
              document
                .getElementById('collections')
                ?.scrollIntoView({ behavior: 'smooth' }))
          }
          className="relative flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[11px] font-medium text-[#8a92a1] transition active:bg-white/5 cursor-pointer"
        >
          <Bookmark className="h-4 w-4" />
          <span className="truncate">
            Lưu{collectionCount > 0 ? ` (${collectionCount})` : ''}
          </span>
        </button>

        <button
          type="button"
          onClick={onScrollToHistory}
          className="relative flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[11px] font-medium text-[#8a92a1] transition active:bg-white/5 cursor-pointer"
        >
          <History className="h-4 w-4" />
          <span className="truncate">
            Lịch sử{historyCount > 0 ? ` (${historyCount})` : ''}
          </span>
        </button>
      </div>
    </nav>
  );
};
