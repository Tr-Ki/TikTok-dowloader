export type DownloadMode = 'single' | 'batch';

export type MediaVariant = 'hd' | 'sd' | 'wm' | 'music';

export interface TikTokAuthor {
  id: string;
  uniqueId: string;
  nickname: string;
  avatarUrl: string;
}

export interface TikTokStats {
  plays: number;
  likes: number;
  comments: number;
  shares: number;
}

export type VideoCodec = 'h264' | 'hevc' | 'unknown';

export type ResolutionOptionId =
  | 'uhd_2160p'
  | 'uhd_1440p'
  | 'hd_1080p_h264'
  | 'hd_1080p_native'
  | 'hd_720p'
  | 'sd_native';

export interface VideoResolutionOption {
  id: ResolutionOptionId;
  label: string;
  shortLabel: string;
  resolutionText: string;
  codec: 'H.264' | 'HEVC';
  note: string;
  sizeBytes: number | null;
  isNative: boolean;
  isCompatibleWindows: boolean;
  recommended?: boolean;
  filename: string;
  downloadUrl: string;
}

export interface VideoDimensions {
  width: number;
  height: number;
}

export type StudioFormat = 'mp4' | 'gif' | 'mp3';
export type StudioAspectRatio = 'original' | '16:9' | '1:1';

export interface StudioProcessOptions {
  format: StudioFormat;
  targetRes?: 720 | 1080 | 1440 | 2160;
  startSec?: number;
  endSec?: number;
  mute?: boolean;
  aspect?: StudioAspectRatio;
}

export interface TranscriptResult {
  transcript: string;
  srt: string;
  hookSummary: string;
}

export interface ResolvedVideo {
  id: string;
  sourceUrl: string;
  title: string;
  region: string;
  duration: number;
  createdAt: number;
  isSlideshow: boolean;
  ffmpegAvailable?: boolean;
  bestSourceEncodedUrl?: string | null;
  audioEncodedUrl?: string | null;
  slideEncodedUrls?: string[];
  coverUrl: string;
  author: TikTokAuthor;
  stats: TikTokStats;
  musicTitle: string;
  musicAuthor: string;
  sizes: {
    hd: number | null;
    sd: number | null;
    wm: number | null;
  };
  codecs?: {
    hd: VideoCodec;
    sd: VideoCodec;
  };
  dimensions?: {
    hd: VideoDimensions | null;
    sd: VideoDimensions | null;
  };
  resolutionOptions?: VideoResolutionOption[];
  variants: {
    hasHd: boolean;
    hasSd: boolean;
    hasWm: boolean;
    hasMusic: boolean;
  };
  streamUrl: string;
  wmStreamUrl: string | null;
  downloadUrls: {
    hd: string | null;
    sd: string | null;
    wm: string | null;
    music: string | null;
    cover: string | null;
  };
  imageUrls: string[];
  slideDownloadUrls?: string[];
}

export interface VietOpsSessionInfo {
  proxied: boolean;
  verified: boolean;
  toolSlug: string;
  lang: 'vi' | 'en';
  user: {
    id: string;
    email: string;
    name: string;
    role: string;
  } | null;
}

export interface BatchItem {
  id: string;
  inputUrl: string;
  status: 'pending' | 'loading' | 'success' | 'error';
  video?: ResolvedVideo;
  error?: string;
}

export interface HistoryEntry {
  id: string;
  videoId: string;
  sourceUrl: string;
  title: string;
  authorHandle: string;
  authorNickname: string;
  duration: number;
  isSlideshow: boolean;
  savedAt: number;
  hdSize: number | null;
  sdSize: number | null;
  folder?: string;
  stats?: TikTokStats;
}

export interface ReadyDownloadInfo {
  label: string;
  filename: string;
  blobUrl: string;
  directUrl: string;
  sizeBytes: number;
}
