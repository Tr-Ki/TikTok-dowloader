import { ClipboardPaste, Download, Loader2, X } from 'lucide-react';
import type { FormEvent, RefObject } from 'react';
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
      className="relative mx-auto max-w-6xl px-4 pt-10 pb-8 sm:px-6 sm:pt-16"
    >
      <div className="mx-auto max-w-3xl text-center">
        <h1 className="font-display text-3xl font-bold tracking-tight text-white sm:text-5xl lg:text-6xl text-balance leading-[1.1]">
          Tải video TikTok sắc nét,{' '}
          <span className="bg-gradient-to-r from-rose-400 via-rose-300 to-amber-200 bg-clip-text text-transparent">
            xóa logo tức thì
          </span>
        </h1>
        <p className="mt-4 text-sm text-slate-400 sm:text-base leading-relaxed max-w-2xl mx-auto">
          Dán liên kết video hoặc slideshow TikTok để tải MP4 nguyên gốc không dính watermark, giữ trọn độ phân giải HD và tách nhạc MP3 chuẩn studio.
        </p>
      </div>

      <div className="mx-auto mt-8 max-w-3xl rounded-3xl border border-white/10 bg-slate-900/60 backdrop-blur-xl p-5 sm:p-7 shadow-2xl shadow-black/40">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-white/5">
          <div
            role="tablist"
            aria-label="Chế độ tải"
            className="inline-flex items-center gap-1 rounded-xl bg-slate-950/80 border border-white/5 p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'single'}
              onClick={() => onModeChange('single')}
              className={`rounded-lg px-3.5 py-1.5 text-xs sm:text-sm font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'single'
                  ? 'bg-rose-600 text-white shadow-sm shadow-rose-600/30'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Tải đơn
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'batch'}
              onClick={() => onModeChange('batch')}
              className={`rounded-lg px-3.5 py-1.5 text-xs sm:text-sm font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'batch'
                  ? 'bg-rose-600 text-white shadow-sm shadow-rose-600/30'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Tải hàng loạt
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 text-xs sm:text-sm text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={preferHd}
                onChange={(e) => onPreferHdChange(e.target.checked)}
                className="h-4 w-4 rounded border-slate-700 bg-slate-950 accent-rose-500 focus:ring-rose-500 cursor-pointer"
              />
              <span className="whitespace-nowrap font-medium">Ưu tiên HD gốc</span>
            </label>
            <PWAInstallButton />
          </div>
        </div>

        {mode === 'single' ? (
          <form onSubmit={handleSingleFormSubmit} className="mt-5" noValidate>
            <label htmlFor="tiktok-single-url" className="sr-only">
              Liên kết video TikTok
            </label>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-stretch">
              <div className="relative flex-1">
                <input
                  ref={inputRef}
                  id="tiktok-single-url"
                  type="url"
                  inputMode="url"
                  value={singleUrl}
                  onChange={(e) => onSingleUrlChange(e.target.value)}
                  placeholder="Dán link TikTok (tiktok.com/@user/video/... hoặc vt.tiktok.com/...)"
                  aria-invalid={Boolean(errorMessage)}
                  aria-describedby={errorMessage ? 'url-error-message' : undefined}
                  className="h-13 w-full rounded-2xl border border-white/10 bg-slate-950/80 pr-28 pl-4 text-sm sm:text-base text-white placeholder:text-slate-500 focus:border-rose-500/80 focus:outline-none focus:ring-4 focus:ring-rose-500/15 transition-all"
                />
                <div className="absolute inset-y-0 right-2 flex items-center gap-1.5">
                  {singleUrl ? (
                    <button
                      type="button"
                      onClick={() => onSingleUrlChange('')}
                      aria-label="Xóa liên kết đang nhập"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-xl text-slate-400 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={onPasteClipboard}
                    className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-2.5 text-xs font-medium text-slate-200 hover:bg-white/10 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <ClipboardPaste className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Dán</span>
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="inline-flex h-13 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-rose-600 via-rose-500 to-rose-600 px-6 text-sm font-semibold text-white shadow-lg shadow-rose-600/25 hover:opacity-95 active:scale-[0.99] disabled:opacity-60 disabled:cursor-not-allowed transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0b0f19]"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Đang xử lý...</span>
                  </>
                ) : (
                  <>
                    <Download className="h-4 w-4" aria-hidden="true" />
                    <span>Tải &amp; Xóa Logo</span>
                  </>
                )}
              </button>
            </div>

            {errorMessage ? (
              <p
                id="url-error-message"
                role="alert"
                className="mt-3 rounded-xl border border-rose-500/20 bg-rose-950/40 px-3.5 py-2 text-xs sm:text-sm font-medium text-rose-300"
              >
                {errorMessage}
              </p>
            ) : null}

            <div className="mt-4 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs text-slate-400">
              <span>Hỗ trợ link tiktok.com, vt.tiktok.com, vm.tiktok.com</span>
              <span aria-hidden="true">·</span>
              <span>Dùng thử nhanh:</span>
              {SAMPLE_TIKTOK_LINKS.map((sample) => (
                <button
                  key={sample.url}
                  type="button"
                  disabled={isLoading}
                  onClick={() => {
                    onSingleUrlChange(sample.url);
                    onSubmitSingle(sample.url);
                  }}
                  className="font-medium text-slate-300 underline decoration-slate-600 underline-offset-3 hover:text-rose-400 hover:decoration-rose-400 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
                >
                  {sample.label}
                </button>
              ))}
            </div>
          </form>
        ) : (
          <form onSubmit={handleBatchFormSubmit} className="mt-5" noValidate>
            <label
              htmlFor="tiktok-batch-urls"
              className="block text-xs sm:text-sm font-medium text-slate-300 mb-2"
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
              className="w-full rounded-2xl border border-white/10 bg-slate-950/80 p-3.5 text-xs sm:text-sm text-white placeholder:text-slate-500 focus:border-rose-500/80 focus:outline-none focus:ring-4 focus:ring-rose-500/15 font-mono transition-all"
            />
            {errorMessage ? (
              <p role="alert" className="mt-2.5 rounded-xl border border-rose-500/20 bg-rose-950/40 px-3.5 py-2 text-xs sm:text-sm font-medium text-rose-300">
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
                className="text-xs font-medium text-slate-400 underline decoration-slate-600 underline-offset-3 hover:text-rose-400 transition-colors cursor-pointer"
              >
                Điền 2 liên kết mẫu
              </button>
              <div className="flex items-center gap-3">
                {batchText.trim() ? (
                  <button
                    type="button"
                    onClick={() => onBatchTextChange('')}
                    className="rounded-xl border border-white/10 bg-white/5 px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-300 hover:bg-white/10 hover:text-white transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Xóa danh sách
                  </button>
                ) : null}
                <button
                  type="submit"
                  disabled={isLoading}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-rose-600 to-rose-500 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-md shadow-rose-600/25 hover:from-rose-500 hover:to-rose-600 disabled:opacity-60 disabled:cursor-not-allowed transition-all whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      <span>Đang phân tích...</span>
                    </>
                  ) : (
                    <>
                      <Download className="h-4 w-4" aria-hidden="true" />
                      <span>Phân tích danh sách</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </section>
  );
}
