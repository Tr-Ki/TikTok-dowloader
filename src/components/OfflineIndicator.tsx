import React, { useEffect, useState } from 'react';
import { Wifi, WifiOff } from 'lucide-react';

export const OfflineIndicator: React.FC = () => {
  const [isOffline, setIsOffline] = useState(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [justReconnected, setJustReconnected] = useState(false);

  useEffect(() => {
    const onOffline = () => {
      setIsOffline(true);
      setJustReconnected(false);
    };
    const onOnline = () => {
      setIsOffline(false);
      setJustReconnected(true);
      window.setTimeout(() => setJustReconnected(false), 3000);
    };
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, []);

  if (!isOffline && !justReconnected) return null;

  return (
    <div
      className={`fixed top-16 left-1/2 z-50 -translate-x-1/2 flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-medium shadow-xl backdrop-blur-md ${
        isOffline
          ? 'border-amber-500/30 bg-amber-950/90 text-amber-200'
          : 'border-emerald-500/30 bg-emerald-950/90 text-emerald-200'
      }`}
      role="status"
      aria-live="polite"
    >
      {isOffline ? (
        <>
          <WifiOff className="h-3.5 w-3.5 shrink-0" />
          <span>Bạn đang ngoại tuyến — vẫn xem được Lịch sử đã lưu.</span>
        </>
      ) : (
        <>
          <Wifi className="h-3.5 w-3.5 shrink-0" />
          <span>Đã khôi phục kết nối mạng.</span>
        </>
      )}
    </div>
  );
};
