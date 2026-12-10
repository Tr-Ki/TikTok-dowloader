import { useEffect, useState } from 'react';
import { createClient } from '@supabase/supabase-js';

type PresenceStatus = 'connecting' | 'online' | 'error' | 'unconfigured';

export function LiveVisitorCount() {
  const [status, setStatus] = useState<PresenceStatus>('connecting');
  const [visitorCount, setVisitorCount] = useState(0);

  useEffect(() => {
    const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim();
    const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();
    if (!supabaseUrl || !supabaseAnonKey) {
      setStatus('unconfigured');
      return;
    }

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(supabaseUrl);
    } catch (error) {
      console.error('[TikClean] Invalid Supabase project URL:', error);
      setStatus('error');
      return;
    }
    if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
      console.error('[TikClean] Supabase project URL must use HTTP or HTTPS.');
      setStatus('error');
      return;
    }

    let active = true;
    const supabase = createClient(supabaseUrl, supabaseAnonKey);
    const channel = supabase.channel('tikclean-live-visitors', {
      config: { presence: { key: crypto.randomUUID() } },
    });

    channel.on('presence', { event: 'sync' }, () => {
      if (active) {
        setVisitorCount(Object.keys(channel.presenceState()).length);
      }
    });

    channel.subscribe((event) => {
      if (!active) return;

      if (event === 'SUBSCRIBED') {
        setStatus('online');
        channel
          .track({})
          .then((result) => {
            if (active && result !== 'ok') {
              console.error('[TikClean] Live visitor presence failed:', result);
              setStatus('error');
            }
          })
          .catch((error: unknown) => {
            if (active) {
              console.error('[TikClean] Live visitor presence failed:', error);
              setStatus('error');
            }
          });
      } else if (
        event === 'CHANNEL_ERROR' ||
        event === 'TIMED_OUT' ||
        event === 'CLOSED'
      ) {
        setVisitorCount(0);
        console.error(`[TikClean] Live visitor channel ${event.toLowerCase()}.`);
        setStatus('error');
      }
    });

    return () => {
      active = false;
      supabase.removeChannel(channel).catch((error: unknown) => {
        console.error('[TikClean] Failed to close live visitor channel:', error);
      });
    };
  }, []);

  const statusLabel =
    status === 'online'
      ? `${visitorCount} online`
      : status === 'connecting'
        ? 'Đang kết nối'
        : status === 'unconfigured'
          ? 'Chưa cấu hình'
          : 'Không kết nối';

  return (
    <div
      role="status"
      aria-live="polite"
      title="Số phiên trình duyệt đang hoạt động; không phải số người duy nhất. Bộ đếm có thể dao động và TikClean không lưu IP hoặc danh tính."
      className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-2 text-xs font-medium text-slate-300 whitespace-nowrap"
    >
      <span
        aria-hidden="true"
        className={`h-2 w-2 rounded-full ${
          status === 'online'
            ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.65)]'
            : status === 'error'
              ? 'bg-rose-400'
              : 'bg-slate-500'
        }`}
      />
      {statusLabel}
    </div>
  );
}
