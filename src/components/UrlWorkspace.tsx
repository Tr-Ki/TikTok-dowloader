import { ArrowRight, Camera, ClipboardPaste, Film, Layers, Link2, Loader2, Music, Scissors, Sparkles, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { FormEvent, MouseEvent, RefObject } from 'react';
import type { DownloadMode } from '../types/tiktok';
import { SAMPLE_TIKTOK_LINKS } from '../utils/tiktokUrl';
import { PWAInstallButton } from './PWAInstallButton';

interface UrlWorkspaceProps {
  mode: DownloadMode;
  onModeChange: (mode: DownloadMode) => void;
  singleUrl: string;
  onSingleUrlChange: (value: string) => void;
  batchText: string;
  onBatchTextChange: (value: string) => void;
  preferHd: boolean;
  onPreferHdChange: (value: boolean) => void;
  isLoading: boolean;
  errorMessage: string | null;
  onSubmitSingle: (urlOverride?: string) => void;
  onSubmitBatch: () => void;
  onPasteClipboard: () => void;
  inputRef: RefObject<HTMLInputElement | null>;
}

function handleSpotlightMove(e: MouseEvent<HTMLDivElement>) {
  const rect = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty('--mouse-x', `${e.clientX - rect.left}px`);
  e.currentTarget.style.setProperty('--mouse-y', `${e.clientY - rect.top}px`);
}

export function UrlWorkspace({
  mode,
  onModeChange,
  singleUrl,
  onSingleUrlChange,
  batchText,
  onBatchTextChange,
  preferHd,
  onPreferHdChange,
  isLoading,
  errorMessage,
  onSubmitSingle,
  onSubmitBatch,
  onPasteClipboard,
  inputRef,
}: UrlWorkspaceProps) {
  const handleSingleFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSubmitSingle();
  };

  const handleBatchFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSubmitBatch();
  };

  return (
    <section
      id="workspace"
      aria-label="Khu vực nhập liên kết TikTok"
      className="relative mx-auto max-w-6xl px-4 pt-12 pb-10 sm:px-6 sm:pt-18 sm:pb-14"
    >
      {/* Floating Decorative Studio Chips (Desktop) */}
      <motion.div
        aria-hidden="true"
        initial={{ opacity: 0, x: -18 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.6, delay: 0.15 }}
        className="hidden xl:flex flex-col gap-3 absolute left-4 top-10 pointer-events-none select-none"
      >
        <div className="inline-flex items-center gap-2 rounded-2xl border border-[#ff2e54]/25 bg-[#14182b]/85 backdrop-blur-xl px-3.5 py-2 text-xs font-medium text-[#e6e9f0] shadow-[0_12px_32px_rgba(0,0,0,0.4)] -rotate-3">
          <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#ff2e54]/15 text-[#ff4d6d]">
            <Film className="h-3.5 w-3.5" />
          </span>
          <span>1080p H.264 Clean</span>
        </div>
        <div className="inline-flex items-center gap-2 rounded-2xl border border-indigo-400/25 bg-[#14182b]/85 backdrop-blur-xl px-3.5 py-2 text-xs font-medium text-[#e6e9f0] shadow-[0_12px_32px_rgba(0,0,0,0.4)] rotate-2">
          <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-indigo-500/20 text-indigo-300">
            <Scissors className="h-3.5 w-3.5" />
          </span>
          <span>Trim &amp; GIF 12fps</span>
        </div>
      </motion.div>

      <motion.div
        aria-hidden="true"
        initial={{ opacity: 0, x: 18 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.6, delay: 0.2 }}
        className="hidden xl:flex flex-col gap-3 absolute right-4 top-10 pointer-events-none select-none"
      >
        <div className="inline-flex items-center gap-2 rounded-2xl border border-[#00e5c3]/25 bg-[#14182b]/85 backdrop-blur-xl px-3.5 py-2 text-xs font-medium text-[#e6e9f0] shadow-[0_12px_32px_rgba(0,0,0,0.4)] rotate-3">
          <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#00e5c3]/15 text-[#00e5c3]">
            <Music className="h-3.5 w-3.5" />
          </span>
          <span>MP3 192kbps</span>
        </div>
        <div className="inline-flex items-center gap-2 rounded-2xl border border-amber-400/25 bg-[#14182b]/85 backdrop-blur-xl px-3.5 py-2 text-xs font-medium text-[#e6e9f0] shadow-[0_12px_32px_rgba(0,0,0,0.4)] -rotate-2">
          <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-amber-400/15 text-amber-300">
            <Camera className="h-3.5 w-3.5" />
          </span>
          <span>Frame PNG 0.1s</span>
        </div>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        className="mx-auto max-w-3xl text-center"
      >
        <div className="inline-flex items-center gap-2 rounded-full border border-white/[0.12] bg-white/[0.05] backdrop-blur-md px-3.5 py-1 text-xs font-medium text-[#c8cdd6] mb-6 shadow-[0_4px_20px_rgba(0,0,0,0.25)]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#00e5c3] shadow-[0_0_8px_rgba(0,229,195,0.85)]" aria-hidden="true" />
          <span>Không logo · Chuẩn H.264 tương thích Windows · Tách MP3 &amp; Slideshow</span>
        </div>

        <h1 className="font-display text-4xl font-bold tracking-[-0.035em] text-[#f5f7fa] sm:text-6xl lg:text-[62px] text-balance leading-[1.06]">
          Tải video TikTok nguyên bản,{' '}
          <span className="bg-gradient-to-r from-[#ff4d6d] via-[#ff8fa3] to-[#00e5c3] bg-clip-text text-transparent">
            sạch logo trong một chạm.
          </span>
        </h1>

        <p className="mt-5 text-sm text-[#a6aebd] sm:text-[17px] leading-relaxed max-w-xl mx-auto">
          Trích xuất MP4 độ phân giải gốc, chuyển đổi H.264 mượt mà trên mọi thiết bị, cắt clip, tải trọn bộ ảnh Slideshow và tách nhạc MP3 ngay trên trình duyệt.
        </p>
      </motion.div>

      {/* Luminous Gradient-Rimmed Studio Command Surface */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
        className="mx-auto mt-10 max-w-3xl rounded-[29px] p-[1px] bg-gradient-to-br from-[#ff2e54]/45 via-indigo-400/25 to-[#00e5c3]/40 shadow-[0_24px_80px_-20px_rgba(255,46,84,0.28),0_20px_60px_-20px_rgba(99,102,241,0.24)]"
      >
      <div
        onMouseMove={handleSpotlightMove}
        className="studio-surface spotlight-card rounded-[28px] p-4 sm:p-6 border-0"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/[0.06]">
          <div
            role="tablist"
            aria-label="Chế độ tải"
            className="relative inline-flex items-center gap-1 rounded-xl bg-[#07090d] border border-white/[0.06] p-1"
          >
            {(
              [
                { id: 'single', label: 'Tải đơn', icon: Link2 },
                { id: 'batch', label: 'Tải hàng loạt', icon: Layers },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const isSelected = mode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => onModeChange(tab.id)}
                  className={`relative inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs sm:text-[13px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    isSelected ? 'text-[#f5f7fa]' : 'text-[#6c7382] hover:text-[#d0d5df]'
                  }`}
                >
                  {isSelected ? (
                    <motion.span
                      layoutId="workspace-mode-pill"
                      transition={{ type: 'spring', stiffness: 440, damping: 34 }}
                      className="absolute inset-0 rounded-lg bg-[#1a1f2b] shadow-[inset_0_1px_0_rgba(255,255,255,0.09)]"
                      aria-hidden="true"
                    />
                  ) : null}
                  <Icon className="relative z-10 h-3.5 w-3.5" aria-hidden="true" />
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <label className="inline-flex items-center gap-2 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-1.5 text-xs font-medium text-[#c8cdd6] cursor-pointer select-none hover:bg-white/[0.04] transition-colors">
              <input
                type="checkbox"
                checked={preferHd}
                onChange={(e) => onPreferHdChange(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-white/20 bg-[#07090d] accent-[#ff2e54] cursor-pointer"
              />
              <span className="whitespace-nowrap">Ưu tiên HD gốc</span>
            </label>
            <PWAInstallButton />
          </div>
        </div>

        <AnimatePresence mode="wait" initial={false}>
          {mode === 'single' ? (
            <motion.form
              key="single-form"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              onSubmit={handleSingleFormSubmit}
              className="mt-4"
              noValidate
            >
              <label htmlFor="tiktok-single-url" className="sr-only">
                Liên kết video TikTok
              </label>
              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-stretch">
                <div className="group relative flex-1">
                  <input
                    ref={inputRef}
                    id="tiktok-single-url"
                    type="url"
                    inputMode="url"
                    value={singleUrl}
                    onChange={(e) => onSingleUrlChange(e.target.value)}
                    placeholder="Dán liên kết TikTok (tiktok.com/@user/video/... hoặc vt.tiktok.com/...)"
                    aria-invalid={Boolean(errorMessage)}
                    aria-describedby={errorMessage ? 'url-error-message' : undefined}
                    className="h-[54px] w-full rounded-2xl border border-white/[0.09] bg-[#07090d] pr-36 pl-4 text-sm sm:text-[15px] text-[#f5f7fa] placeholder:text-[#5b6270] focus:border-[#ff2e54]/70 focus:outline-none focus:ring-4 focus:ring-[#ff2e54]/12 transition-all"
                  />
                  <div className="absolute inset-y-0 right-2 flex items-center gap-1.5">
                    {!singleUrl ? (
                      <span className="hidden sm:inline-flex items-center gap-1 pr-1 pointer-events-none select-none" aria-hidden="true">
                        <kbd className="kbd-cap">Ctrl</kbd>
                        <kbd className="kbd-cap">K</kbd>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onSingleUrlChange('')}
                        aria-label="Xóa liên kết đang nhập"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-xl text-[#7a8190] hover:bg-white/[0.08] hover:text-white transition-colors cursor-pointer"
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={onPasteClipboard}
                      className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.04] px-2.5 text-xs font-medium text-[#d0d5df] hover:bg-white/[0.09] hover:text-white active:scale-95 transition-all whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <ClipboardPaste className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Dán</span>
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isLoading}
                  className="inline-flex h-[54px] items-center justify-center gap-2 rounded-2xl bg-[#ff2e54] px-6 text-sm font-semibold text-white shadow-[0_8px_28px_-6px_rgba(255,46,84,0.55),inset_0_1px_0_rgba(255,255,255,0.22)] hover:bg-[#ff3f63] active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff2e54] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0c0e14]"
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      <span>Đang phân tích...</span>
                    </>
                  ) : (
                    <>
                      <span>Trích xuất</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </>
                  )}
                </button>
              </div>

              {errorMessage ? (
                <p
                  id="url-error-message"
                  role="alert"
                  className="mt-3 rounded-xl border border-[#ff2e54]/25 bg-[#ff2e54]/10 px-3.5 py-2.5 text-xs sm:text-sm font-medium text-[#ff8fa3]"
                >
                  {errorMessage}
                </p>
              ) : null}

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-[#6c7382]">
                <span className="font-mono text-[11px] tracking-tight text-[#767e8f]">
                  tiktok.com · vt.tiktok.com · vm.tiktok.com
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 text-[#767e8f]">
                    <Sparkles className="h-3 w-3 text-[#00e5c3]" aria-hidden="true" />
                    Thử nhanh:
                  </span>
                  {SAMPLE_TIKTOK_LINKS.map((sample) => (
                    <button
                      key={sample.url}
                      type="button"
                      disabled={isLoading}
                      onClick={() => {
                        onSingleUrlChange(sample.url);
                        onSubmitSingle(sample.url);
                      }}
                      className="rounded-lg border border-white/[0.07] bg-white/[0.025] px-2.5 py-1 text-[11px] font-medium text-[#b5bcc9] hover:border-white/[0.16] hover:bg-white/[0.06] hover:text-white active:scale-95 transition-all whitespace-nowrap cursor-pointer disabled:opacity-50"
                    >
                      {sample.label}
                    </button>
                  ))}
                </div>
              </div>
            </motion.form>
          ) : (
            <motion.form
              key="batch-form"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              onSubmit={handleBatchFormSubmit}
              className="mt-4"
              noValidate
            >
              <label
                htmlFor="tiktok-batch-urls"
                className="block text-xs sm:text-sm font-medium text-[#c8cdd6] mb-2"
              >
                Danh sách liên kết TikTok (mỗi dòng 1 liên kết, tối đa 5 video mỗi lượt)
              </label>
              <textarea
                id="tiktok-batch-urls"
                rows={4}
                value={batchText}
                onChange={(e) => onBatchTextChange(e.target.value)}
                placeholder={
                  'https://www.tiktok.com/@tiktok/video/7106594312292453675\nhttps://vt.tiktok.com/ZS2AbCdEf/'
                }
                aria-invalid={Boolean(errorMessage)}
                className="w-full rounded-2xl border border-white/[0.09] bg-[#07090d] p-3.5 text-xs sm:text-sm text-[#f5f7fa] placeholder:text-[#5b6270] focus:border-[#ff2e54]/70 focus:outline-none focus:ring-4 focus:ring-[#ff2e54]/12 font-mono transition-all"
              />
              {errorMessage ? (
                <p
                  role="alert"
                  className="mt-2.5 rounded-xl border border-[#ff2e54]/25 bg-[#ff2e54]/10 px-3.5 py-2.5 text-xs sm:text-sm font-medium text-[#ff8fa3]"
                >
                  {errorMessage}
                </p>
              ) : null}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() =>
                    onBatchTextChange(
                      SAMPLE_TIKTOK_LINKS.map((s) => s.url).join('\n')
                    )
                  }
                  className="rounded-lg border border-white/[0.07] bg-white/[0.025] px-2.5 py-1 text-xs font-medium text-[#b5bcc9] hover:bg-white/[0.06] hover:text-white active:scale-95 transition-all cursor-pointer"
                >
                  Điền 2 liên kết mẫu
                </button>
                <div className="flex items-center gap-2.5">
                  {batchText.trim() ? (
                    <button
                      type="button"
                      onClick={() => onBatchTextChange('')}
                      className="rounded-xl border border-white/[0.08] bg-white/[0.03] px-3.5 py-2 text-xs sm:text-sm font-medium text-[#c8cdd6] hover:bg-white/[0.07] hover:text-white transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Xóa danh sách
                    </button>
                  ) : null}
                  <button
                    type="submit"
                    disabled={isLoading}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#ff2e54] px-5 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-[0_8px_24px_-6px_rgba(255,46,84,0.5)] hover:bg-[#ff3f63] active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed transition-all whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {isLoading ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        <span>Đang phân tích...</span>
                      </>
                    ) : (
                      <>
                        <span>Phân tích danh sách</span>
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </>
                    )}
                  </button>
                </div>
              </div>
            </motion.form>
          )}
        </AnimatePresence>
      </div>
      </motion.div>
    </section>
  );
}
