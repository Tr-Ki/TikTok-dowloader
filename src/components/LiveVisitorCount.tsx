import { createClient, type RealtimeChannel } from '@supabase/supabase-js';
import { ChevronDown, Monitor, Radio, Smartphone, Sparkles, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  appendPresenceHistory,
  buildSparklineGeometry,
  detectClientDevice,
  pickDeterministicColor,
  summarizePresenceState,
  WAVE_REACTIONS,
  type PresenceActivity,
  type PresenceSummary,
  type WaveReactionKind,
} from '../utils/presenceMetrics';

type PresenceStatus = 'connecting' | 'online' | 'error' | 'unconfigured';

interface FloatingParticle {
  id: string;
  emoji: string;
  xOffset: number;
}

interface LiveVisitorCountProps {
  activity?: PresenceActivity;
}

const SPARKLINE_WIDTH = 264;
const SPARKLINE_HEIGHT = 44;

export function LiveVisitorCount({ activity = 'browsing' }: LiveVisitorCountProps) {
  const [status, setStatus] = useState<PresenceStatus>('connecting');
  const [summary, setSummary] = useState<PresenceSummary>(() =>
    summarizePresenceState({}, 'self')
  );
  const [peakCount, setPeakCount] = useState(0);
  const [history, setHistory] = useState<number[]>([]);
  const [deltaDirection, setDeltaDirection] = useState<1 | -1>(1);
  const [justIncreased, setJustIncreased] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [particles, setParticles] = useState<FloatingParticle[]>([]);
  const [latestWaveNotice, setLatestWaveNotice] = useState<string | null>(null);
  const [waveCooldown, setWaveCooldown] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const isSubscribedRef = useRef(false);
  const prevCountRef = useRef(0);
  const activityRef = useRef<PresenceActivity>(activity);
  const sessionKeyRef = useRef<string>(
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `v_${Math.random().toString(36).slice(2, 10)}`
  );
  const joinedAtRef = useRef<number>(Date.now());
  const selfColorRef = useRef<string>(pickDeterministicColor(sessionKeyRef.current));
  const selfDeviceRef = useRef<'desktop' | 'mobile'>(
    typeof window !== 'undefined'
      ? detectClientDevice(navigator.userAgent, window.innerWidth)
      : 'desktop'
  );

  activityRef.current = activity;

  const spawnWaveParticle = (kind: WaveReactionKind, fromSelf: boolean) => {
    const reaction = WAVE_REACTIONS.find((r) => r.kind === kind) ?? WAVE_REACTIONS[0];
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const xOffset = Math.round((Math.random() - 0.5) * 34);

    setParticles((prev) => [...prev.slice(-5), { id, emoji: reaction.emoji, xOffset }]);
    setLatestWaveNotice(
      fromSelf
        ? `Bạn ${reaction.shortText} ${reaction.emoji}`
        : `Một khách đang truy cập ${reaction.shortText} ${reaction.emoji}`
    );

    window.setTimeout(() => {
      setParticles((prev) => prev.filter((item) => item.id !== id));
    }, 1350);
  };

  // Close popover on outside click or Escape key
  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  // Connect Supabase Realtime Presence + Broadcast
  useEffect(() => {
    const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim();
    const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();
    if (!supabaseUrl || !supabaseAnonKey) {
      setStatus('unconfigured');
      const localFallback = summarizePresenceState(
        {
          [sessionKeyRef.current]: [
            {
              device: selfDeviceRef.current,
              activity: activityRef.current,
              color: selfColorRef.current,
              joinedAt: joinedAtRef.current,
            },
          ],
        },
        sessionKeyRef.current
      );
      setSummary(localFallback);
      setPeakCount(1);
      setHistory([1]);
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
      config: {
        presence: { key: sessionKeyRef.current },
        broadcast: { self: false },
      },
    });
    channelRef.current = channel;

    channel.on('presence', { event: 'sync' }, () => {
      if (!active) return;
      const nextSummary = summarizePresenceState(
        channel.presenceState() as Record<string, unknown[]>,
        sessionKeyRef.current,
        3
      );
      const prev = prevCountRef.current;
      if (nextSummary.total !== prev) {
        setDeltaDirection(nextSummary.total >= prev ? 1 : -1);
        if (nextSummary.total > prev && prev > 0) {
          setJustIncreased(true);
          window.setTimeout(() => {
            if (active) setJustIncreased(false);
          }, 900);
        }
        prevCountRef.current = nextSummary.total;
      }

      setSummary(nextSummary);
      setPeakCount((currentPeak) => Math.max(currentPeak, nextSummary.total));
      setHistory((prevHistory) =>
        appendPresenceHistory(prevHistory, nextSummary.total, 20)
      );
    });

    channel.on('broadcast', { event: 'wave' }, ({ payload }) => {
      if (!active || !payload || typeof payload !== 'object') return;
      const kind = (payload as { kind?: unknown }).kind;
      if (kind === 'wave' || kind === 'fast' || kind === 'fire') {
        spawnWaveParticle(kind, false);
      }
    });

    channel.subscribe((event) => {
      if (!active) return;

      if (event === 'SUBSCRIBED') {
        isSubscribedRef.current = true;
        setStatus('online');
        channel
          .track({
            device: selfDeviceRef.current,
            activity: activityRef.current,
            color: selfColorRef.current,
            joinedAt: joinedAtRef.current,
          })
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
        isSubscribedRef.current = false;
        setSummary(summarizePresenceState({}, sessionKeyRef.current));
        console.error(`[TikClean] Live visitor channel ${event.toLowerCase()}.`);
        setStatus('error');
      }
    });

    return () => {
      active = false;
      isSubscribedRef.current = false;
      channelRef.current = null;
      supabase.removeChannel(channel).catch((error: unknown) => {
        console.error('[TikClean] Failed to close live visitor channel:', error);
      });
    };
  }, []);

  // Re-track real activity changes without reconnecting
  useEffect(() => {
    if (status === 'unconfigured') {
      setSummary(
        summarizePresenceState(
          {
            [sessionKeyRef.current]: [
              {
                device: selfDeviceRef.current,
                activity,
                color: selfColorRef.current,
                joinedAt: joinedAtRef.current,
              },
            ],
          },
          sessionKeyRef.current
        )
      );
      return;
    }

    if (!isSubscribedRef.current || !channelRef.current) return;
    void channelRef.current.track({
      device: selfDeviceRef.current,
      activity,
      color: selfColorRef.current,
      joinedAt: joinedAtRef.current,
    });
  }, [activity, status]);

  const handleSendWave = (kind: WaveReactionKind) => {
    if (waveCooldown) return;
    setWaveCooldown(true);
    spawnWaveParticle(kind, true);

    if (isSubscribedRef.current && channelRef.current) {
      void channelRef.current.send({
        type: 'broadcast',
        event: 'wave',
        payload: { kind },
      });
    }

    window.setTimeout(() => {
      setWaveCooldown(false);
    }, 1100);
  };

  const visitorCount = summary.total;
  const sparkline = useMemo(
    () =>
      buildSparklineGeometry(
        history.length > 0 ? history : [visitorCount],
        SPARKLINE_WIDTH,
        SPARKLINE_HEIGHT,
        5
      ),
    [history, visitorCount]
  );

  const desktopPct =
    summary.total > 0 ? Math.round((summary.desktopCount / summary.total) * 100) : 0;
  const mobilePct = summary.total > 0 ? 100 - desktopPct : 0;

  const isLiveRealtime = status === 'online';
  const dotClass =
    isLiveRealtime || status === 'unconfigured'
      ? 'bg-[#00e5c3] shadow-[0_0_10px_rgba(0,229,195,0.75)]'
      : status === 'error'
        ? 'bg-[#ff2e54] shadow-[0_0_8px_rgba(255,46,84,0.65)]'
        : 'bg-slate-400';

  const activityRows: Array<{
    key: PresenceActivity;
    label: string;
    count: number;
    accent: string;
  }> = [
    {
      key: 'processing',
      label: 'Đang tải & xử lý video',
      count: summary.activities.processing,
      accent: 'text-[#ff6b86]',
    },
    {
      key: 'studio',
      label: 'Đang xem trong Studio',
      count: summary.activities.studio,
      accent: 'text-[#00e5c3]',
    },
    {
      key: 'batch',
      label: 'Chế độ tải hàng loạt',
      count: summary.activities.batch,
      accent: 'text-indigo-300',
    },
    {
      key: 'browsing',
      label: 'Đang khám phá trang',
      count: summary.activities.browsing,
      accent: 'text-[#cbd2df]',
    },
  ];

  return (
    <div ref={containerRef} className="relative">
      {/* Floating realtime wave particles */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-2 right-3 z-50 h-0 w-0 overflow-visible"
      >
        <AnimatePresence>
          {particles.map((particle) => (
            <motion.span
              key={particle.id}
              initial={{ opacity: 0, y: 6, x: particle.xOffset, scale: 0.65 }}
              animate={{ opacity: [0, 1, 1, 0], y: -42, x: particle.xOffset, scale: [0.7, 1.15, 0.95] }}
              exit={{ opacity: 0 }}
              transition={{ duration: 1.25, ease: [0.16, 1, 0.3, 1] }}
              className="absolute text-base select-none drop-shadow-[0_2px_10px_rgba(0,229,195,0.45)]"
            >
              {particle.emoji}
            </motion.span>
          ))}
        </AnimatePresence>
      </div>

      {/* Interactive Live Trigger Button */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        aria-label={
          isLiveRealtime
            ? `${visitorCount} người đang truy cập trực tuyến. Nhấn để xem chi tiết.`
            : 'Xem trạng thái truy cập trực tiếp'
        }
        className={`group relative inline-flex items-center gap-2 rounded-full border px-2.5 sm:px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00e5c3] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0f162e] ${
          isOpen
            ? 'border-[#00e5c3]/45 bg-[#00e5c3]/[0.1] text-[#f5f7fa] shadow-[0_0_24px_rgba(0,229,195,0.18)]'
            : justIncreased
              ? 'border-[#00e5c3]/40 bg-[#00e5c3]/[0.08] text-[#f5f7fa]'
              : 'border-white/[0.1] bg-white/[0.04] text-[#b4bccb] hover:border-white/[0.2] hover:bg-white/[0.07] hover:text-[#f5f7fa]'
        }`}
      >
        {/* Real-time radar dot (only pings on active live presence) */}
        <span className="relative flex h-2 w-2 shrink-0 items-center justify-center" aria-hidden="true">
          {isLiveRealtime ? (
            <span className="absolute inline-flex h-full w-full rounded-full bg-[#00e5c3] opacity-60 motion-safe:animate-ping" />
          ) : null}
          <span className={`relative inline-flex h-1.5 w-1.5 rounded-full ${dotClass}`} />
        </span>

        {/* Mini stacked presence orbs when >= 2 live visitors */}
        {isLiveRealtime && summary.visibleAvatars.length >= 2 ? (
          <span className="hidden lg:inline-flex items-center pl-0.5" aria-hidden="true">
            {summary.visibleAvatars.map((visitor, idx) => (
              <span
                key={visitor.key}
                style={{ backgroundColor: visitor.color }}
                className={`h-3 w-3 rounded-full ring-[1.5px] ring-[#0f162e] ${
                  idx > 0 ? '-ml-1' : ''
                }`}
              />
            ))}
          </span>
        ) : null}

        {/* Rolling tabular counter */}
        {isLiveRealtime ? (
          <span className="inline-flex items-center gap-1.5">
            <span className="relative inline-flex h-4 min-w-[1ch] items-center justify-center overflow-hidden font-mono font-semibold text-[#f5f7fa] tabular-nums">
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span
                  key={visitorCount}
                  initial={{ y: deltaDirection * 12, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={{ y: deltaDirection * -12, opacity: 0 }}
                  transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                  className="inline-block"
                >
                  {visitorCount}
                </motion.span>
              </AnimatePresence>
            </span>
            <span className="hidden sm:inline">đang truy cập</span>
          </span>
        ) : status === 'connecting' ? (
          <span className="hidden sm:inline">Đang kết nối</span>
        ) : status === 'unconfigured' ? (
          <span className="inline-flex items-center gap-1">
            <span className="font-mono font-semibold text-[#f5f7fa] tabular-nums">1</span>
            <span className="hidden sm:inline">phiên trực tiếp</span>
          </span>
        ) : (
          <span className="hidden sm:inline text-[#ff8aa0]">Ngoại tuyến</span>
        )}

        <ChevronDown
          aria-hidden="true"
          className={`h-3 w-3 text-[#7d8699] transition-transform duration-200 ${
            isOpen ? 'rotate-180 text-[#00e5c3]' : 'group-hover:text-[#cbd2df]'
          }`}
        />
      </button>

      {/* Interactive Live Pulse Glassmorphic Popover */}
      <AnimatePresence>
        {isOpen ? (
          <motion.div
            role="dialog"
            aria-label="Chi tiết người đang truy cập trực tuyến"
            initial={{ opacity: 0, y: 8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.98 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="fixed left-3 right-3 top-[64px] mx-auto max-w-[360px] sm:mx-0 sm:max-w-none sm:absolute sm:left-auto sm:right-0 sm:top-[calc(100%+10px)] sm:w-[328px] z-50 rounded-2xl border border-white/[0.12] bg-[#0d1326]/[0.96] backdrop-blur-2xl shadow-[0_28px_72px_-12px_rgba(0,0,0,0.88),0_0_42px_-14px_rgba(0,229,195,0.22),inset_0_1px_0_rgba(255,255,255,0.12)] p-4 text-left"
          >
            {/* Header row */}
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-1.5 text-[11px] font-mono text-[#00e5c3]">
                  <Radio className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    {isLiveRealtime
                      ? 'Trực tuyến thời gian thực'
                      : status === 'unconfigured'
                        ? 'Phiên cục bộ (Realtime chưa bật)'
                        : status === 'connecting'
                          ? 'Đang đồng bộ kết nối'
                          : 'Mất kết nối tạm thời'}
                  </span>
                </div>

                <div className="mt-1.5 flex items-baseline gap-2.5">
                  <span className="font-display text-3xl font-bold tracking-tight text-white tabular-nums">
                    {visitorCount}
                  </span>
                  <span className="text-xs text-[#949ba8]">
                    người đang trên TikClean
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Đóng bảng truy cập trực tiếp"
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[#7d8699] hover:bg-white/[0.06] hover:text-white transition-colors cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            {/* Session peak & self-session note */}
            <div className="mt-2 flex items-center justify-between text-[11px] font-mono text-[#8e97a8] tabular-nums">
              <span>Đỉnh phiên này: {Math.max(peakCount, visitorCount)}</span>
              <span>
                {summary.visibleAvatars.length > 0
                  ? `${summary.total} phiên đang mở`
                  : 'Đang chờ tín hiệu'}
              </span>
            </div>

            {/* Live Activity Waveform Sparkline */}
            <div className="mt-3 rounded-xl border border-white/[0.07] bg-[#0b1020]/70 px-2.5 py-2">
              <div className="mb-1 flex items-center justify-between text-[10px] font-mono text-[#7d8699]">
                <span>Biến động truy cập phiên</span>
                <span className="text-[#00e5c3] tabular-nums">
                  {history.length} mẫu
                </span>
              </div>
              <svg
                viewBox={`0 0 ${SPARKLINE_WIDTH} ${SPARKLINE_HEIGHT}`}
                className="h-11 w-full overflow-visible"
                role="img"
                aria-label="Biểu đồ biến động số người truy cập trong phiên"
              >
                <defs>
                  <linearGradient id="tikcleanLiveSparkFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#00e5c3" stopOpacity="0.34" />
                    <stop offset="100%" stopColor="#00e5c3" stopOpacity="0" />
                  </linearGradient>
                </defs>
                <path d={sparkline.areaPath} fill="url(#tikcleanLiveSparkFill)" />
                <path
                  d={sparkline.linePath}
                  fill="none"
                  stroke="#00e5c3"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle
                  cx={sparkline.lastPoint.x}
                  cy={sparkline.lastPoint.y}
                  r="3"
                  fill="#00e5c3"
                />
              </svg>
            </div>

            {/* Device Breakdown Bar */}
            <div className="mt-3.5">
              <div className="flex items-center justify-between text-[11px] text-[#949ba8] tabular-nums">
                <span className="inline-flex items-center gap-1.5">
                  <Monitor className="h-3.5 w-3.5 text-[#00e5c3]" aria-hidden="true" />
                  <span>Máy tính: {summary.desktopCount}</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Smartphone className="h-3.5 w-3.5 text-indigo-400" aria-hidden="true" />
                  <span>Điện thoại: {summary.mobileCount}</span>
                </span>
              </div>
              <div className="mt-1.5 flex h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
                {summary.total > 0 ? (
                  <>
                    <div
                      style={{ width: `${desktopPct}%` }}
                      className="h-full bg-[#00e5c3] transition-[width] duration-300"
                    />
                    <div
                      style={{ width: `${mobilePct}%` }}
                      className="h-full bg-indigo-400 transition-[width] duration-300"
                    />
                  </>
                ) : null}
              </div>
            </div>

            {/* Live Activity Breakdown */}
            <div className="mt-3.5 border-t border-white/[0.07] pt-3">
              <p className="text-[11px] font-medium text-[#8e97a8]">
                Hoạt động hiện tại trên trang
              </p>
              <div className="mt-2 space-y-1.5">
                {activityRows.map((row) => (
                  <div
                    key={row.key}
                    className="flex items-center justify-between text-xs"
                  >
                    <span className={row.count > 0 ? 'text-[#e2e7f0]' : 'text-[#6c7587]'}>
                      {row.label}
                    </span>
                    <span
                      className={`font-mono font-semibold tabular-nums ${
                        row.count > 0 ? row.accent : 'text-[#555e70]'
                      }`}
                    >
                      {row.count}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Realtime Broadcast Reaction Bar */}
            <div className="mt-3.5 border-t border-white/[0.07] pt-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#b4bccb]">
                  <Sparkles className="h-3 w-3 text-[#ff6b86]" aria-hidden="true" />
                  <span>Gửi sóng tương tác trực tiếp</span>
                </span>
                <span className="font-mono text-[10px] text-[#6c7587]">
                  Realtime
                </span>
              </div>

              <div className="mt-2 grid grid-cols-3 gap-1.5">
                {WAVE_REACTIONS.map((reaction) => (
                  <button
                    key={reaction.kind}
                    type="button"
                    disabled={waveCooldown}
                    onClick={() => handleSendWave(reaction.kind)}
                    className="inline-flex items-center justify-center gap-1 rounded-xl border border-white/[0.08] bg-white/[0.04] px-2 py-1.5 text-[11px] font-medium text-[#e2e7f0] hover:border-[#00e5c3]/40 hover:bg-[#00e5c3]/[0.09] hover:text-white active:scale-95 disabled:opacity-50 transition-all whitespace-nowrap cursor-pointer"
                  >
                    <span aria-hidden="true">{reaction.emoji}</span>
                    <span>
                      {reaction.kind === 'wave'
                        ? 'Chào'
                        : reaction.kind === 'fast'
                          ? 'Nhanh'
                          : 'Nét căng'}
                    </span>
                  </button>
                ))}
              </div>

              {latestWaveNotice ? (
                <p className="mt-2 text-[11px] text-[#00e5c3] leading-snug">
                  {latestWaveNotice}
                </p>
              ) : (
                <p className="mt-2 text-[11px] text-[#6c7587] leading-snug">
                  Tương tác sẽ bay nổi đồng thời trên màn hình của mọi người đang mở TikClean.
                </p>
              )}
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
