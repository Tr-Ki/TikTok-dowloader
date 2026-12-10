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

export interface ResolvedVideo {
  token: string;
  id: string;
  sourceUrl: string;
  title: string;
  region: string;
  duration: number;
  createdAt: number;
  isSlideshow: boolean;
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
}
