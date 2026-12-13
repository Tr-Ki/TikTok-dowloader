import React from 'react';
import { ClipboardPaste, History, Layers, Link2 } from 'lucide-react';

interface MobileBottomBarProps {
  mode: 'single' | 'batch';
  historyCount: number;
  onSelectMode: (mode: 'single' | 'batch') => void;
  onQuickPaste: () => void;
  onScrollToHistory: () => void;
}

export const MobileBottomBar: React.FC<MobileBottomBarProps> = ({
  mode,
  historyCount,
  onSelectMode,
  onQuickPaste,
  onScrollToHistory,
}) => {
  return (
    <nav
      aria-label="Thanh thao tác nhanh di động"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-[#0b0f19]/95 px-2 py-1.5 backdrop-blur-xl md:hidden"
      style={{ paddingBottom: 'max(0.375rem, env(safe-area-inset-bottom))' }}
    >
      <div className="mx-auto grid max-w-md grid-cols-4 gap-1">
        <button
          type="button"
          onClick={() => {
            onSelectMode('single');
            document.getElementById('workspace')?.scrollIntoView({ behavior: 'smooth' });
          }}
          className={`flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[11px] font-medium transition cursor-pointer ${
            mode === 'single'
              ? 'bg-rose-500/15 text-rose-300'
              : 'text-slate-400 active:bg-white/5'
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
              ? 'bg-rose-500/15 text-rose-300'
              : 'text-slate-400 active:bg-white/5'
          }`}
        >
          <Layers className="h-4 w-4" />
          <span>Hàng loạt</span>
        </button>

        <button
          type="button"
          onClick={onQuickPaste}
          className="flex flex-col items-center justify-center gap-0.5 rounded-xl bg-gradient-to-r from-rose-500 to-rose-600 py-1.5 text-[11px] font-semibold text-white shadow-sm active:opacity-90 cursor-pointer"
        >
          <ClipboardPaste className="h-4 w-4" />
          <span>Dán link</span>
        </button>

        <button
          type="button"
          onClick={onScrollToHistory}
          className="relative flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[11px] font-medium text-slate-400 transition active:bg-white/5 cursor-pointer"
        >
          <History className="h-4 w-4" />
          <span>Lịch sử{historyCount > 0 ? ` (${historyCount})` : ''}</span>
        </button>
      </div>
    </nav>
  );
};
