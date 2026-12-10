import { ClipboardPaste, Download, Loader2, X } from 'lucide-react';
import type { FormEvent, RefObject } from 'react';
import type { DownloadMode } from '../types/tiktok';
import { SAMPLE_TIKTOK_LINKS } from '../utils/tiktokUrl';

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
      className="mx-auto max-w-6xl px-4 pt-10 pb-8 sm:px-6 sm:pt-14"
    >
      <div className="mx-auto max-w-3xl text-center">
        <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900 sm:text-5xl text-balance leading-[1.12]">
          Tải video TikTok sắc nét, xóa logo tức thì
        </h1>
        <p className="mt-4 text-base text-slate-600 sm:text-lg leading-relaxed max-w-2xl mx-auto">
          Dán liên kết video hoặc slideshow TikTok để tải MP4 nguyên gốc không dính watermark, giữ trọn độ phân giải HD và tách nhạc MP3.
        </p>
      </div>

      <div className="mx-auto mt-8 max-w-3xl rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div
            role="tablist"
            aria-label="Chế độ tải"
            className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'single'}
              onClick={() => onModeChange('single')}
              className={`rounded-md px-3.5 py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'single'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Tải đơn
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'batch'}
              onClick={() => onModeChange('batch')}
              className={`rounded-md px-3.5 py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'batch'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Tải hàng loạt
            </button>
          </div>

          <label className="inline-flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={preferHd}
              onChange={(e) => onPreferHdChange(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 accent-rose-600 focus:ring-rose-500 cursor-pointer"
            />
            <span className="whitespace-nowrap">Ưu tiên chất lượng HD gốc</span>
          </label>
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
                  className="h-12 w-full rounded-xl border border-slate-300 bg-white pr-28 pl-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-rose-500 focus:outline-none focus:ring-2 focus:ring-rose-500/20"
                />
                <div className="absolute inset-y-0 right-2 flex items-center gap-1">
                  {singleUrl ? (
                    <button
                      type="button"
                      onClick={() => onSingleUrlChange('')}
                      aria-label="Xóa liên kết đang nhập"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors cursor-pointer"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={onPasteClipboard}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <ClipboardPaste className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Dán</span>
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-rose-600 px-6 text-sm font-semibold text-white hover:bg-rose-700 active:bg-rose-800 disabled:opacity-60 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:ring-offset-2"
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
                className="mt-3 text-sm font-medium text-rose-700"
              >
                {errorMessage}
              </p>
            ) : null}

            <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-slate-500">
              <span>Hỗ trợ link tiktok.com, vt.tiktok.com, vm.tiktok.com</span>
              <span aria-hidden="true">·</span>
              <span>Dùng thử nhanh:</span>
              {SAMPLE_TIKTOK_LINKS.map((sample, index) => (
                <button
                  key={sample.url}
                  type="button"
                  disabled={isLoading}
                  onClick={() => {
                    onSingleUrlChange(sample.url);
                    onSubmitSingle(sample.url);
                  }}
                  className="font-medium text-slate-700 underline decoration-slate-300 underline-offset-3 hover:text-rose-600 hover:decoration-rose-500 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
                >
                  {sample.label}
                  {index < SAMPLE_TIKTOK_LINKS.length - 1 ? '' : ''}
                </button>
              ))}
            </div>
          </form>
        ) : (
          <form onSubmit={handleBatchFormSubmit} className="mt-5" noValidate>
            <label
              htmlFor="tiktok-batch-urls"
              className="block text-sm font-medium text-slate-700 mb-2"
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
              className="w-full rounded-xl border border-slate-300 bg-white p-3.5 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-rose-500 focus:outline-none focus:ring-2 focus:ring-rose-500/20 font-mono"
            />
            {errorMessage ? (
              <p role="alert" className="mt-2.5 text-sm font-medium text-rose-700">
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
                className="text-xs font-medium text-slate-600 underline decoration-slate-300 underline-offset-3 hover:text-rose-600 transition-colors cursor-pointer"
              >
                Điền 2 liên kết mẫu
              </button>
              <div className="flex items-center gap-3">
                {batchText.trim() ? (
                  <button
                    type="button"
                    onClick={() => onBatchTextChange('')}
                    className="rounded-lg border border-slate-200 px-3.5 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Xóa danh sách
                  </button>
                ) : null}
                <button
                  type="submit"
                  disabled={isLoading}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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
