import { useEffect, useRef, useState } from 'react';
import { BatchQueuePanel } from './components/BatchQueuePanel';
import { GuideAndFaq } from './components/GuideAndFaq';
import { Header } from './components/Header';
import { HistoryPanel } from './components/HistoryPanel';
import { UrlWorkspace } from './components/UrlWorkspace';
import { VideoResultCard } from './components/VideoResultCard';
import type {
  BatchItem,
  DownloadMode,
  HistoryEntry,
  ResolvedVideo,
} from './types/tiktok';
import {
  parseBatchInput,
  upsertHistoryEntry,
  validateTikTokUrl,
} from './utils/tiktokUrl';

const HISTORY_STORAGE_KEY = 'tikclean_history_v1';

function loadSavedHistory(): HistoryEntry[] {
  try {
    const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as HistoryEntry[]) : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [mode, setMode] = useState<DownloadMode>('single');
  const [singleUrl, setSingleUrl] = useState('');
  const [batchText, setBatchText] = useState('');
  const [preferHd, setPreferHd] = useState(true);

  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [resolvedVideo, setResolvedVideo] = useState<ResolvedVideo | null>(null);
  const [batchItems, setBatchItems] = useState<BatchItem[]>([]);
  const [history, setHistory] = useState<HistoryEntry[]>(() => loadSavedHistory());
  const [activeDownloadLabel, setActiveDownloadLabel] = useState<string | null>(null);
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history));
    } catch {
      // Ignore quota exceeded errors
    }
  }, [history]);

  const showNotice = (message: string) => {
    setNoticeMessage(message);
    window.setTimeout(() => {
      setNoticeMessage((current) => (current === message ? null : current));
    }, 3200);
  };

  const recordHistory = (video: ResolvedVideo) => {
    const entry: HistoryEntry = {
      id: `${video.id}_${Date.now()}`,
      videoId: video.id,
      sourceUrl: video.sourceUrl,
      title: video.title,
      authorHandle: video.author.uniqueId,
      authorNickname: video.author.nickname,
      duration: video.duration,
      isSlideshow: video.isSlideshow,
      savedAt: Date.now(),
      hdSize: video.sizes.hd,
      sdSize: video.sizes.sd,
    };
    setHistory((prev) => upsertHistoryEntry(prev, entry));
  };

  const resolveSingleLink = async (rawInput: string): Promise<ResolvedVideo> => {
    const response = await fetch('/api/resolve', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: rawInput, preferHd }),
    });
    const payload = (await response.json()) as {
      video?: ResolvedVideo;
      error?: string;
    };

    if (!response.ok || !payload.video) {
      throw new Error(
        payload.error || 'Không thể trích xuất video từ liên kết này.'
      );
    }
    return payload.video;
  };

  const handleSubmitSingle = async (urlOverride?: string) => {
    const targetInput = urlOverride !== undefined ? urlOverride : singleUrl;
    const validation = validateTikTokUrl(targetInput);
    if (!validation.valid) {
      setErrorMessage(validation.error || 'Liên kết TikTok không hợp lệ.');
      return;
    }

    setErrorMessage(null);
    setIsLoading(true);

    try {
      const video = await resolveSingleLink(validation.normalizedUrl);
      setResolvedVideo(video);
      recordHistory(video);
    } catch (error) {
      const msg =
        error instanceof Error
          ? error.message
          : 'Không thể kết nối máy chủ xử lý. Vui lòng thử lại.';
      setErrorMessage(msg);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmitBatch = async () => {
    const parsed = parseBatchInput(batchText, 5);
    if (parsed.urls.length === 0) {
      setErrorMessage(
        parsed.invalidLines.length > 0
          ? 'Không có liên kết TikTok hợp lệ nào trong danh sách.'
          : 'Vui lòng nhập ít nhất 1 liên kết TikTok hợp lệ.'
      );
      return;
    }

    if (parsed.truncatedCount > 0) {
      showNotice(`Đã giới hạn 5 liên kết đầu tiên (bỏ qua ${parsed.truncatedCount} liên kết thừa).`);
    }

    setErrorMessage(null);
    setIsLoading(true);

    const initialQueue: BatchItem[] = parsed.urls.map((url, idx) => ({
      id: `batch_${idx}_${Date.now()}`,
      inputUrl: url,
      status: 'pending',
    }));
    setBatchItems(initialQueue);

    for (const item of initialQueue) {
      setBatchItems((prev) =>
        prev.map((row) =>
          row.id === item.id ? { ...row, status: 'loading' } : row
        )
      );
      try {
        const video = await resolveSingleLink(item.inputUrl);
        recordHistory(video);
        setBatchItems((prev) =>
          prev.map((row) =>
            row.id === item.id ? { ...row, status: 'success', video } : row
          )
        );
      } catch (error) {
        const errText =
          error instanceof Error ? error.message : 'Lỗi xử lý liên kết.';
        setBatchItems((prev) =>
          prev.map((row) =>
            row.id === item.id
              ? { ...row, status: 'error', error: errText }
              : row
          )
        );
      }
    }

    setIsLoading(false);
  };

  const handlePasteClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text.trim()) {
        setSingleUrl(text.trim());
        setErrorMessage(null);
      }
    } catch {
      inputRef.current?.focus();
      showNotice('Trình duyệt chưa cấp quyền đọc clipboard, hãy nhấn Ctrl+V để dán.');
    }
  };

  const handleQuickPasteFocus = () => {
    setMode('single');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    window.setTimeout(() => {
      inputRef.current?.focus();
    }, 150);
  };

  const handleTriggerDownload = (url: string, label: string) => {
    setActiveDownloadLabel(label);
    const link = document.createElement('a');
    link.href = url;
    link.download = '';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showNotice(`Đang bắt đầu tải xuống: ${label}`);
    window.setTimeout(() => {
      setActiveDownloadLabel((curr) => (curr === label ? null : curr));
    }, 1800);
  };

  const handleModeChange = (nextMode: DownloadMode) => {
    setMode(nextMode);
    setErrorMessage(null);
  };

  return (
    <div id="top" className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <Header
        historyCount={history.length}
        onSelectMode={handleModeChange}
        onQuickPasteFocus={handleQuickPasteFocus}
      />

      <main className="flex-1">
        <UrlWorkspace
          mode={mode}
          onModeChange={handleModeChange}
          singleUrl={singleUrl}
          onSingleUrlChange={(val) => {
            setSingleUrl(val);
            if (errorMessage) setErrorMessage(null);
          }}
          batchText={batchText}
          onBatchTextChange={(val) => {
            setBatchText(val);
            if (errorMessage) setErrorMessage(null);
          }}
          preferHd={preferHd}
          onPreferHdChange={setPreferHd}
          isLoading={isLoading}
          errorMessage={errorMessage}
          onSubmitSingle={handleSubmitSingle}
          onSubmitBatch={handleSubmitBatch}
          onPasteClipboard={handlePasteClipboard}
          inputRef={inputRef}
        />

        {noticeMessage ? (
          <div
            role="status"
            className="mx-auto mb-6 max-w-3xl px-4 sm:px-6"
          >
            <div className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-center text-xs font-medium text-slate-700">
              {noticeMessage}
            </div>
          </div>
        ) : null}

        {isLoading && mode === 'single' ? (
          <section
            aria-label="Đang tải dữ liệu video"
            className="mx-auto max-w-6xl px-4 pb-10 sm:px-6"
          >
            <div className="mx-auto max-w-5xl rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
              <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
                <div className="lg:col-span-5 flex justify-center">
                  <div className="w-full max-w-[300px] aspect-[9/16] rounded-xl bg-slate-100 animate-pulse" />
                </div>
                <div className="lg:col-span-7 space-y-4">
                  <div className="flex items-center gap-3">
                    <div className="h-11 w-11 rounded-full bg-slate-100 animate-pulse" />
                    <div className="space-y-2 flex-1">
                      <div className="h-4 w-40 rounded bg-slate-100 animate-pulse" />
                      <div className="h-3 w-24 rounded bg-slate-100 animate-pulse" />
                    </div>
                  </div>
                  <div className="h-5 w-4/5 rounded bg-slate-100 animate-pulse" />
                  <div className="h-4 w-3/5 rounded bg-slate-100 animate-pulse" />
                  <div className="pt-4 space-y-3">
                    <div className="h-12 w-full rounded-xl bg-slate-100 animate-pulse" />
                    <div className="h-12 w-full rounded-xl bg-slate-100 animate-pulse" />
                    <div className="h-11 w-full rounded-xl bg-slate-100 animate-pulse" />
                  </div>
                </div>
              </div>
            </div>
          </section>
        ) : null}

        {!isLoading && mode === 'single' && resolvedVideo ? (
          <VideoResultCard
            video={resolvedVideo}
            onTriggerDownload={handleTriggerDownload}
            activeDownloadLabel={activeDownloadLabel}
          />
        ) : null}

        {mode === 'batch' && batchItems.length > 0 ? (
          <BatchQueuePanel
            items={batchItems}
            onTriggerDownload={handleTriggerDownload}
            onSelectForPreview={(item) => {
              if (item.video) {
                setResolvedVideo(item.video);
                setMode('single');
                setSingleUrl(item.video.sourceUrl);
              }
            }}
          />
        ) : null}

        <HistoryPanel
          entries={history}
          onReloadEntry={(entry) => {
            setMode('single');
            setSingleUrl(entry.sourceUrl);
            window.scrollTo({ top: 0, behavior: 'smooth' });
            void handleSubmitSingle(entry.sourceUrl);
          }}
          onRemoveEntry={(videoId) => {
            setHistory((prev) => prev.filter((item) => item.videoId !== videoId));
          }}
          onClearAll={() => setHistory([])}
        />

        <GuideAndFaq />
      </main>
    </div>
  );
}
