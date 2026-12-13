import type { DownloadMode } from '../types/tiktok';
import { LiveVisitorCount } from './LiveVisitorCount';

interface HeaderProps {
  historyCount: number;
  onSelectMode: (mode: DownloadMode) => void;
  onQuickPasteFocus: () => void;
}

export function Header({
  historyCount,
  onSelectMode,
  onQuickPasteFocus,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-white/8 bg-[#0b0f19]/85 backdrop-blur-xl">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3.5 sm:gap-8 sm:px-6">
        <a
          href="#top"
          className="font-display text-xl font-bold tracking-tight text-white whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 rounded"
        >
          TikClean
        </a>

        <nav
          aria-label="Điều hướng chính"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-300"
        >
          <a
            href="#workspace"
            onClick={() => onSelectMode('single')}
            className="hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Tải video
          </a>
          <a
            href="#workspace"
            onClick={() => onSelectMode('batch')}
            className="hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Tải hàng loạt
          </a>
          <a
            href="#features"
            className="hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Tính năng
          </a>
          <a
            href="#history"
            className="hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 tabular-nums"
          >
            {historyCount > 0 ? `Lịch sử (${historyCount})` : 'Lịch sử'}
          </a>
          <a
            href="#guide"
            className="hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Hướng dẫn
          </a>
        </nav>

        <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
          <LiveVisitorCount />
          <button
            type="button"
            onClick={onQuickPasteFocus}
            className="rounded-xl bg-gradient-to-r from-rose-600 to-rose-500 px-3 py-2 text-sm font-semibold text-white shadow-md shadow-rose-600/25 hover:from-rose-500 hover:to-rose-600 active:scale-95 transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0b0f19] sm:px-4"
          >
            Dán liên kết
          </button>
        </div>
      </div>
    </header>
  );
}
