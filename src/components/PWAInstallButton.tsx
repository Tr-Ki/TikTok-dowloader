import React, { useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { canInstallNative, isIos, isInstalled, promptInstall } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (canInstallNative) {
      await promptInstall();
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:border-cyan-400/40 hover:bg-cyan-500/10 hover:text-cyan-200 cursor-pointer"
        title="Cài đặt TikClean như ứng dụng trên điện thoại để chia sẻ trực tiếp từ TikTok"
      >
        <Smartphone className="h-3.5 w-3.5 text-cyan-400" />
        <span>{canInstallNative ? 'Cài App vào máy' : 'Cài App & Chia sẻ nhanh'}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Hướng dẫn cài đặt ứng dụng TikClean"
        >
          <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#111827] p-5 text-left shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-semibold text-white">
                  Cài TikClean vào màn hình chính
                </h3>
                <p className="mt-1 text-xs text-slate-400">
                  Mở toàn màn hình không thanh địa chỉ và nhận link trực tiếp từ nút Chia sẻ của TikTok.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
                aria-label="Đóng hướng dẫn"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-xs text-slate-300">
              {isIos ? (
                <>
                  <div className="flex items-start gap-3 rounded-xl border border-white/5 bg-white/[0.03] p-3">
                    <Share className="mt-0.5 h-4 w-4 shrink-0 text-cyan-400" />
                    <p>
                      <strong className="text-white">Bước 1 (iPhone/Safari):</strong> Nhấn biểu tượng{' '}
                      <span className="text-cyan-300 font-medium">Chia sẻ</span> ở thanh dưới cùng Safari.
                    </p>
                  </div>
                  <div className="flex items-start gap-3 rounded-xl border border-white/5 bg-white/[0.03] p-3">
                    <Download className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                    <p>
                      <strong className="text-white">Bước 2:</strong> Chọn{' '}
                      <span className="text-white font-medium">Thêm vào Màn hình chính (Add to Home Screen)</span> rồi nhấn Thêm.
                    </p>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex items-start gap-3 rounded-xl border border-white/5 bg-white/[0.03] p-3">
                    <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-cyan-400" />
                    <p>
                      <strong className="text-white">Android (Chrome / Edge):</strong> Mở menu góc phải trình duyệt (⋮) → chọn{' '}
                      <span className="text-white font-medium">Cài đặt ứng dụng / Thêm vào màn hình chính</span>.
                    </p>
                  </div>
                  <div className="flex items-start gap-3 rounded-xl border border-white/5 bg-white/[0.03] p-3">
                    <Share className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                    <p>
                      <strong className="text-white">Chia sẻ trực tiếp từ TikTok:</strong> Sau khi cài, nhấn{' '}
                      <span className="text-white font-medium">Chia sẻ → Khác → TikClean</span> trong app TikTok để tự động phân tích video.
                    </p>
                  </div>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-4 w-full rounded-xl bg-white/10 py-2.5 text-xs font-semibold text-white transition hover:bg-white/15 cursor-pointer"
            >
              Đã hiểu
            </button>
          </div>
        </div>
      )}
    </>
  );
};
