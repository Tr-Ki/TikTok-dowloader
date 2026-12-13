export type PresenceActivity = 'browsing' | 'studio' | 'batch' | 'processing';
export type PresenceDevice = 'desktop' | 'mobile';
export type WaveReactionKind = 'wave' | 'fast' | 'fire';

export interface PresenceMeta {
  device?: PresenceDevice;
  activity?: PresenceActivity;
  color?: string;
  joinedAt?: number;
}

export interface PresenceVisitor {
  key: string;
  device: PresenceDevice;
  activity: PresenceActivity;
  color: string;
  joinedAt: number;
  isSelf: boolean;
}

export interface PresenceSummary {
  total: number;
  desktopCount: number;
  mobileCount: number;
  activities: Record<PresenceActivity, number>;
  visitors: PresenceVisitor[];
  visibleAvatars: PresenceVisitor[];
  overflowCount: number;
}

export const AVATAR_PALETTE = [
  '#00e5c3',
  '#ff2e54',
  '#818cf8',
  '#38bdf8',
  '#f472b6',
  '#fbbf24',
] as const;

export const WAVE_REACTIONS: ReadonlyArray<{
  kind: WaveReactionKind;
  emoji: string;
  label: string;
  shortText: string;
}> = [
  { kind: 'wave', emoji: '👋', label: 'Chào mọi người', shortText: 'vừa vẫy tay chào' },
  { kind: 'fast', emoji: '⚡', label: 'Tải cực nhanh', shortText: 'vừa khen tốc độ tải' },
  { kind: 'fire', emoji: '🔥', label: 'Video nét căng', shortText: 'vừa thả lửa chất lượng' },
];

export function pickDeterministicColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  const index = Math.abs(hash) % AVATAR_PALETTE.length;
  return AVATAR_PALETTE[index];
}

export function detectClientDevice(userAgent: string, viewportWidth: number): PresenceDevice {
  if (viewportWidth > 0 && viewportWidth < 768) {
    return 'mobile';
  }
  return /Android|iPhone|iPad|iPod|Mobile/i.test(userAgent) ? 'mobile' : 'desktop';
}

function isValidActivity(value: unknown): value is PresenceActivity {
  return (
    value === 'browsing' ||
    value === 'studio' ||
    value === 'batch' ||
    value === 'processing'
  );
}

function isValidDevice(value: unknown): value is PresenceDevice {
  return value === 'desktop' || value === 'mobile';
}

function isValidHexColor(value: unknown): value is string {
  return typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value);
}

export function summarizePresenceState(
  rawState: Record<string, unknown[]>,
  selfKey: string,
  maxVisibleAvatars = 3
): PresenceSummary {
  const visitors: PresenceVisitor[] = [];
  let desktopCount = 0;
  let mobileCount = 0;
  const activities: Record<PresenceActivity, number> = {
    browsing: 0,
    studio: 0,
    batch: 0,
    processing: 0,
  };

  for (const [key, entries] of Object.entries(rawState)) {
    const latest =
      Array.isArray(entries) && entries.length > 0
        ? (entries[entries.length - 1] as PresenceMeta | null)
        : null;

    const device: PresenceDevice = isValidDevice(latest?.device) ? latest.device : 'desktop';
    const activity: PresenceActivity = isValidActivity(latest?.activity)
      ? latest.activity
      : 'browsing';
    const color = isValidHexColor(latest?.color)
      ? latest.color
      : pickDeterministicColor(key);
    const joinedAt =
      typeof latest?.joinedAt === 'number' && Number.isFinite(latest.joinedAt)
        ? latest.joinedAt
        : 0;

    if (device === 'mobile') {
      mobileCount += 1;
    } else {
      desktopCount += 1;
    }
    activities[activity] += 1;

    visitors.push({
      key,
      device,
      activity,
      color,
      joinedAt,
      isSelf: key === selfKey,
    });
  }

  // Keep current user first, then most recently joined visitors
  visitors.sort((a, b) => {
    if (a.isSelf !== b.isSelf) return a.isSelf ? -1 : 1;
    return b.joinedAt - a.joinedAt;
  });

  const visibleAvatars = visitors.slice(0, Math.max(0, maxVisibleAvatars));
  const overflowCount = Math.max(0, visitors.length - visibleAvatars.length);

  return {
    total: visitors.length,
    desktopCount,
    mobileCount,
    activities,
    visitors,
    visibleAvatars,
    overflowCount,
  };
}

export function appendPresenceHistory(
  history: number[],
  nextCount: number,
  maxPoints = 20
): number[] {
  const safeCount = Math.max(0, Math.round(nextCount));
  const updated = [...history, safeCount];
  if (updated.length > maxPoints) {
    return updated.slice(updated.length - maxPoints);
  }
  return updated;
}

export interface SparklineGeometry {
  linePath: string;
  areaPath: string;
  lastPoint: { x: number; y: number };
}

export function buildSparklineGeometry(
  points: number[],
  width: number,
  height: number,
  padding = 4
): SparklineGeometry {
  const safePoints = points.length === 0 ? [0] : points;
  const usableW = Math.max(1, width - padding * 2);
  const usableH = Math.max(1, height - padding * 2);

  const minVal = Math.min(...safePoints);
  const maxVal = Math.max(...safePoints);
  const span = maxVal - minVal;

  const coords = safePoints.map((val, idx) => {
    const x =
      safePoints.length === 1
        ? padding + usableW
        : padding + (idx / (safePoints.length - 1)) * usableW;
    const normalized = span === 0 ? 0.5 : (val - minVal) / span;
    const y = padding + usableH - normalized * usableH;
    return {
      x: Number(x.toFixed(2)),
      y: Number(y.toFixed(2)),
    };
  });

  if (coords.length === 1) {
    const only = coords[0];
    const startX = Number(padding.toFixed(2));
    const bottomY = Number((height - padding).toFixed(2));
    return {
      linePath: `M ${startX} ${only.y} L ${only.x} ${only.y}`,
      areaPath: `M ${startX} ${bottomY} L ${startX} ${only.y} L ${only.x} ${only.y} L ${only.x} ${bottomY} Z`,
      lastPoint: only,
    };
  }

  const linePath = coords
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x} ${pt.y}`)
    .join(' ');
  const first = coords[0];
  const last = coords[coords.length - 1];
  const bottomY = Number((height - padding).toFixed(2));
  const areaPath = `${linePath} L ${last.x} ${bottomY} L ${first.x} ${bottomY} Z`;

  return {
    linePath,
    areaPath,
    lastPoint: last,
  };
}
