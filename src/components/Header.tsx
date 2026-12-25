import { ClipboardPaste } from 'lucide-react';
import type { DownloadMode } from '../types/tiktok';
import type { PresenceActivity } from '../utils/presenceMetrics';
import { LiveVisitorCount } from './LiveVisitorCount';

interface HeaderProps {
  historyCount: number;
  collectionCount?: number;
  liveActivity?: PresenceActivity;
  onSelectMode: (mode: DownloadMode) => void;
  onQuickPasteFocus: () => void;
}

export function Header({
  historyCount,
  collectionCount = 0,
  liveActivity = 'browsing',
  onSelectMode,
  onQuickPasteFocus,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-white/[0.1] bg-[#0f162e]/75 backdrop-blur-2xl">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <a
          href="#top"
          className="group inline-flex items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff2e54] shrink-0"
        >
          <span className="relative flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-[#ff2e54] to-[#c8183c] shadow-[0_4px_16px_rgba(255,46,84,0.35),inset_0_1px_0_rgba(255,255,255,0.28)] transition-transform duration-200 group-hover:scale-105">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              className="h-4 w-4 text-white"
              aria-hidden="true"
            >
              <path
                d="M7 5.5L18.5 12L7 18.5V5.5Z"
                fill="currentColor"
              />
              <path
                d="M4.5 19.5L19.5 4.5"
                stroke="#00e5c3"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
          </span>
          <span className="font-display text-lg font-bold tracking-[-0.03em] text-[#f5f7fa]">
            TikClean
          </span>
        </a>

        <nav
          aria-label="Điều hướng chính"
          className="hidden md:flex items-center gap-1 rounded-full border border-white/[0.07] bg-white/[0.025] p-1 text-[13px] font-medium text-[#949ba8]"
        >
          <a
            href="#workspace"
            onClick={() => onSelectMode('single')}
            className="rounded-full px-3.5 py-1.5 hover:bg-white/[0.06] hover:text-[#f5f7fa] transition-colors whitespace-nowrap"
          >
            Tải video
          </a>
          <a
            href="#workspace"
            onClick={() => onSelectMode('batch')}
            className="rounded-full px-3.5 py-1.5 hover:bg-white/[0.06] hover:text-[#f5f7fa] transition-colors whitespace-nowrap"
          >
            Tải hàng loạt
          </a>
          <a
            href="#features"
            className="rounded-full px-3.5 py-1.5 hover:bg-white/[0.06] hover:text-[#f5f7fa] transition-colors whitespace-nowrap"
          >
            Tính năng
          </a>
          <a
            href="#collections"
            className="rounded-full px-3.5 py-1.5 hover:bg-white/[0.06] hover:text-[#f5f7fa] transition-colors whitespace-nowrap tabular-nums"
          >
            {collectionCount > 0 ? `Bộ sưu tập (${collectionCount})` : 'Bộ sưu tập'}
          </a>
          <a
            href="#history"
            className="rounded-full px-3.5 py-1.5 hover:bg-white/[0.06] hover:text-[#f5f7fa] transition-colors whitespace-nowrap tabular-nums"
          >
            {historyCount > 0 ? `Lịch sử (${historyCount})` : 'Lịch sử'}
          </a>
          <a
            href="#guide"
            className="rounded-full px-3.5 py-1.5 hover:bg-white/[0.06] hover:text-[#f5f7fa] transition-colors whitespace-nowrap"
          >
            Hướng dẫn
          </a>
        </nav>

        <div className="flex items-center gap-2.5 shrink-0">
          <LiveVisitorCount activity={liveActivity} />
          <button
            type="button"
            onClick={onQuickPasteFocus}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#f5f7fa] px-4 py-1.5 text-xs sm:text-[13px] font-semibold text-[#06070a] shadow-[0_2px_12px_rgba(255,255,255,0.12)] hover:bg-white active:scale-[0.97] transition-all whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff2e54] focus-visible:ring-offset-2 focus-visible:ring-offset-[#06070a]"
          >
            <ClipboardPaste className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Dán liên kết</span>
          </button>
        </div>
      </div>
    </header>
  );
}
