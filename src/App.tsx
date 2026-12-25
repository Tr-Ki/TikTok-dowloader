import { MotionConfig } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { BatchQueuePanel } from './components/BatchQueuePanel';
import { CollectionsPanel } from './components/CollectionsPanel';
import { FeaturesShowcase } from './components/FeaturesShowcase';
import { GuideAndFaq } from './components/GuideAndFaq';
import { Header } from './components/Header';
import { HistoryPanel } from './components/HistoryPanel';
import { MobileBottomBar } from './components/MobileBottomBar';
import { OfflineIndicator } from './components/OfflineIndicator';
import { UrlWorkspace } from './components/UrlWorkspace';
import { VideoResultCard } from './components/VideoResultCard';
import type {
  BatchItem,
  DownloadMode,
  HistoryEntry,
  ReadyDownloadInfo,
  ResolvedVideo,
  StudioProcessOptions,
} from './types/tiktok';
import {
  addCollectionFolder,
  addCollectionItemTag,
  deleteCollectionFolder,
  loadCollections,
  moveCollectionItemFolder,
  removeCollectionItem,
  removeCollectionItemTag,
  resetCollections,
  saveCollections,
  saveVideoToCollection,
  type CollectionItem,
  type CollectionsMutationResult,
  type CollectionsState,
} from './utils/collections';
import {
  embedMp3Tags,
  extractShareTargetUrl,
  MSG_AUDIO_M4A,
  MSG_AUDIO_TAGGED,
  MSG_AUDIO_UNKNOWN,
  replaceFilenameExtension,
  type AudioFormat,
  type EmbedMp3TagsInput,
} from './utils/creatorKit';
import {
  buildDownloadFilename,
  extractFilenameFromDownloadUrl,
  formatFileSize,
  parseBatchInput,
  resolveClientApiPath,
  SAMPLE_TIKTOK_LINKS,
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
  const [initialCollections] = useState(() => loadCollections());
  const [collections, setCollections] = useState<CollectionsState>(
    initialCollections.state
  );
  const [collectionsCorrupted, setCollectionsCorrupted] = useState<boolean>(
    initialCollections.corrupted
  );
  const [collectionsSkippedCount, setCollectionsSkippedCount] = useState<number>(
    initialCollections.skippedCount
  );
  const [collectionsWarning, setCollectionsWarning] = useState<string | null>(
    initialCollections.error || null
  );
  const [activeDownloadLabel, setActiveDownloadLabel] = useState<string | null>(null);
  const [downloadElapsedSec, setDownloadElapsedSec] = useState<number>(0);
  const [downloadProgress, setDownloadProgress] = useState<number | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [readyDownload, setReadyDownload] = useState<ReadyDownloadInfo | null>(null);
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const activeBlobUrlRef = useRef<string | null>(null);
  const resolveApiUrl = (rawUrl: string) =>
    resolveClientApiPath(rawUrl, window.location.pathname, import.meta.env.VITE_API_BASE_URL);

  useEffect(() => {
    return () => {
      if (activeBlobUrlRef.current) {
        URL.revokeObjectURL(activeBlobUrlRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!activeDownloadLabel) {
      setDownloadElapsedSec(0);
      return;
    }
    const timer = window.setInterval(() => {
      setDownloadElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeDownloadLabel]);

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
    setHistory((prev) => {
      const existing = prev.find((item) => item.videoId === video.id);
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
        folder: existing?.folder || 'Chưa phân loại',
        stats: video.stats,
      };
      return upsertHistoryEntry(prev, entry);
    });
  };

  const handleUpdateHistoryFolder = (videoId: string, folder: string) => {
    setHistory((prev) =>
      prev.map((item) =>
        item.videoId === videoId ? { ...item, folder } : item
      )
    );
  };

  const commitCollectionsMutation = (
    res: CollectionsMutationResult
  ): CollectionsMutationResult => {
    if (!res.ok) {
      if (res.error) showNotice(res.error);
      return res;
    }
    setCollections(res.state);
    setCollectionsCorrupted(false);
    setCollectionsSkippedCount(0);
    const saved = saveCollections(res.state);
    if (!saved.ok && saved.error) {
      setCollectionsWarning(saved.error);
      showNotice(saved.error);
    } else {
      setCollectionsWarning(null);
    }
    return res;
  };

  const handleSaveToCollection = (video: ResolvedVideo, folder: string) =>
    commitCollectionsMutation(saveVideoToCollection(collections, video, folder));

  const handleRemoveCollectionItem = (itemId: string) => {
    commitCollectionsMutation(removeCollectionItem(collections, itemId));
  };

  const handleMoveCollectionItemFolder = (itemId: string, folder: string) =>
    commitCollectionsMutation(moveCollectionItemFolder(collections, itemId, folder));

  const handleAddCollectionTag = (itemId: string, rawTag: string) =>
    commitCollectionsMutation(addCollectionItemTag(collections, itemId, rawTag));

  const handleRemoveCollectionTag = (itemId: string, tag: string) => {
    commitCollectionsMutation(removeCollectionItemTag(collections, itemId, tag));
  };

  const handleAddCollectionFolder = (rawName: string) =>
    commitCollectionsMutation(addCollectionFolder(collections, rawName));

  const handleDeleteCollectionFolder = (folderName: string) => {
    const res = commitCollectionsMutation(
      deleteCollectionFolder(collections, folderName)
    );
    if (res.ok) {
      showNotice(
        `Đã xóa thư mục "${folderName}". Các mục bên trong đã chuyển về "Chưa phân loại".`
      );
    }
    return res;
  };

  const handleResetCollections = () => {
    const res = resetCollections();
    setCollections(res.state);
    setCollectionsCorrupted(false);
    setCollectionsSkippedCount(0);
    setCollectionsWarning(res.ok ? null : res.error || null);
    showNotice('Đã đặt lại bộ sưu tập về trạng thái mặc định.');
  };

  const resolveSingleLink = async (rawInput: string): Promise<ResolvedVideo> => {
    const response = await fetch(resolveApiUrl('./api/resolve'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: rawInput, preferHd }),
    });
    const payload = (await response.json()) as {
      video?: ResolvedVideo;
      data?: { video?: ResolvedVideo } | null;
      error?: string;
      msg?: string;
    };

    const resolved = payload.video || payload.data?.video;
    if (!response.ok || !resolved) {
      throw new Error(
        payload.error ||
          payload.msg ||
          'Không thể trích xuất video từ liên kết này.'
      );
    }
    return resolved;
  };

  const handleSubmitSingle = async (urlOverride?: string) => {
    const targetInput = urlOverride !== undefined ? urlOverride : singleUrl;
    const validation = validateTikTokUrl(targetInput);
    if (!validation.valid) {
      setErrorMessage(validation.error || 'Liên kết TikTok không hợp lệ.');
      return;
    }

    setErrorMessage(null);
    setDownloadError(null);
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

  // Auto-resolve TikTok link shared via PWA Web Share Target (?url=&text=&title=)
  const shareHandledRef = useRef(false);
  useEffect(() => {
    if (shareHandledRef.current) return;
    shareHandledRef.current = true;
    const sharedUrl = extractShareTargetUrl(window.location.search);
    if (sharedUrl) {
      setSingleUrl(sharedUrl);
      const cleanUrl = `${window.location.pathname}${window.location.hash}`;
      window.history.replaceState({}, '', cleanUrl);
      void handleSubmitSingle(sharedUrl);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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

  const extractHttpErrorMessage = async (
    response: Response,
    label: string
  ): Promise<string> => {
    const errPayload = (await response.json().catch(() => ({}))) as {
      error?: string;
      msg?: string;
      message?: string;
    };
    return (
      errPayload.error ||
      errPayload.msg ||
      errPayload.message ||
      `Không thể tải ${label} (HTTP ${response.status}).`
    );
  };

  const handleTriggerDownload = async (
    rawUrl: string,
    label: string,
    options?: {
      isTranscode?: boolean;
      filename?: string;
      isAudio?: boolean;
      audioMeta?: EmbedMp3TagsInput;
      onAudioResolved?: (info: { format: AudioFormat; tagged: boolean }) => void;
    }
  ) => {
    const resolvedUrl = resolveApiUrl(rawUrl);
    let desiredFilename =
      options?.filename || extractFilenameFromDownloadUrl(resolvedUrl) || 'tikclean_media.mp4';

    setActiveDownloadLabel(label);
    setDownloadProgress(null);
    setDownloadError(null);
    setNoticeMessage(
      options?.isTranscode
        ? `Đang chuẩn bị chuyển mã ${label} trên máy chủ...`
        : `Đang tải xuống ${label}...`
    );

    try {
      let blob: Blob | null = null;
      let downloadResponse: Response | null = null;
      let directDownloadUrl = resolvedUrl;

      const isTranscodeUrl =
        Boolean(options?.isTranscode) || resolvedUrl.includes('/api/transcode?');

      if (isTranscodeUrl) {
        const qIndex = resolvedUrl.indexOf('?');
        const params = new URLSearchParams(qIndex !== -1 ? resolvedUrl.slice(qIndex + 1) : '');
        const u = params.get('u');
        const targetRes = params.get('res');
        const fileParam = params.get('f') || desiredFilename;

        if (u && targetRes) {
          const startRes = await fetch(resolveApiUrl('./api/transcode/start'), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ u, res: targetRes, f: fileParam }),
          });

          if (startRes.status !== 404) {
            if (!startRes.ok) {
              throw new Error(await extractHttpErrorMessage(startRes, label));
            }
            const startData = (await startRes.json()) as {
              jobId?: string;
              status?: string;
              stage?: string;
              progress?: number;
              sizeBytes?: number | null;
              statusUrl?: string;
              fileUrl?: string;
              error?: string;
            };

            if (startData.jobId) {
              const statusEndpoint = resolveApiUrl(
                startData.statusUrl || `./api/transcode/status/${startData.jobId}`
              );
              let finalFileUrl = startData.fileUrl || `./api/transcode/file/${startData.jobId}`;
              let finalSizeBytes: number | null = startData.sizeBytes ?? null;
              let jobStatus = startData.status || 'queued';
              if (typeof startData.progress === 'number') {
                setDownloadProgress(startData.progress);
              }

              for (let attempt = 0; attempt < 180; attempt++) {
                if (jobStatus === 'ready') break;
                if (jobStatus === 'error') {
                  throw new Error(startData.error || `Không thể chuyển mã ${label}.`);
                }
                await new Promise((resolve) => window.setTimeout(resolve, 900));
                const pollRes = await fetch(statusEndpoint, { cache: 'no-store' });
                if (pollRes.status === 404) {
                  // Fallback cleanly if routed to another worker without shared /tmp
                  jobStatus = 'fallback';
                  break;
                }
                if (!pollRes.ok) {
                  throw new Error(await extractHttpErrorMessage(pollRes, label));
                }
                const pollData = (await pollRes.json()) as {
                  status?: string;
                  stage?: string;
                  progress?: number;
                  sizeBytes?: number | null;
                  fileUrl?: string;
                  error?: string;
                };
                jobStatus = pollData.status || jobStatus;
                if (pollData.fileUrl) {
                  finalFileUrl = pollData.fileUrl;
                }
                if (typeof pollData.sizeBytes === 'number') {
                  finalSizeBytes = pollData.sizeBytes;
                }
                if (typeof pollData.progress === 'number') {
                  setDownloadProgress(pollData.progress);
                }
                if (pollData.stage) {
                  setNoticeMessage(
                    `${pollData.stage}${typeof pollData.progress === 'number' ? ` (${pollData.progress}%)` : ''}`
                  );
                }
                if (jobStatus === 'error') {
                  throw new Error(pollData.error || `Không thể chuyển mã ${label}.`);
                }
              }

              if (jobStatus === 'ready') {
                const resolvedFileUrl = resolveApiUrl(finalFileUrl);
                directDownloadUrl = resolvedFileUrl;
                const CHUNK_SIZE = 8 * 1024 * 1024;
                if (finalSizeBytes && finalSizeBytes > CHUNK_SIZE) {
                  const chunks: BlobPart[] = [];
                  let offset = 0;
                  while (offset < finalSizeBytes) {
                    const end = Math.min(finalSizeBytes - 1, offset + CHUNK_SIZE - 1);
                    const chunkRes = await fetch(resolvedFileUrl, {
                      headers: { Range: `bytes=${offset}-${end}` },
                    });
                    const chunkCt = chunkRes.headers.get('content-type') || '';
                    if (!chunkRes.ok || chunkCt.includes('application/json')) {
                      throw new Error(await extractHttpErrorMessage(chunkRes, label));
                    }
                    const buf = await chunkRes.arrayBuffer();
                    if (buf.byteLength === 0) break;
                    chunks.push(buf);
                    offset += buf.byteLength;
                    if (chunkRes.status === 200) {
                      break;
                    }
                  }
                  blob = new Blob(chunks, { type: 'video/mp4' });
                } else {
                  downloadResponse = await fetch(resolvedFileUrl);
                }
              } else if (jobStatus !== 'fallback') {
                throw new Error(`Quá thời gian xử lý ${label}. Vui lòng thử lại.`);
              }
            }
          }
        }
      }

      if (!blob) {
        if (!downloadResponse) {
          downloadResponse = await fetch(resolvedUrl);
        }

        const contentType = downloadResponse.headers.get('content-type') || '';
        if (!downloadResponse.ok || contentType.includes('application/json')) {
          throw new Error(await extractHttpErrorMessage(downloadResponse, label));
        }

        blob = await downloadResponse.blob();
      }
      if (blob.size === 0) {
        throw new Error(`Tệp ${label} tải về bị rỗng. Vui lòng thử lại.`);
      }

      let audioNotice: string | null = null;
      const shouldInspectAudio =
        !isTranscodeUrl &&
        (Boolean(options?.isAudio) || desiredFilename.toLowerCase().endsWith('.mp3'));

      if (shouldInspectAudio) {
        const audioResult = await embedMp3Tags(blob, options?.audioMeta || {});
        blob = audioResult.blob;
        options?.onAudioResolved?.({
          format: audioResult.format,
          tagged: audioResult.tagged,
        });

        if (audioResult.format === 'mp3') {
          desiredFilename = replaceFilenameExtension(desiredFilename, 'mp3');
          audioNotice = audioResult.tagged ? MSG_AUDIO_TAGGED : MSG_AUDIO_UNKNOWN;
        } else if (audioResult.format === 'm4a') {
          desiredFilename = replaceFilenameExtension(desiredFilename, 'm4a');
          audioNotice = MSG_AUDIO_M4A;
        } else {
          audioNotice = MSG_AUDIO_UNKNOWN;
        }
      }

      if (activeBlobUrlRef.current) {
        URL.revokeObjectURL(activeBlobUrlRef.current);
      }
      const blobUrl = URL.createObjectURL(blob);
      activeBlobUrlRef.current = blobUrl;

      setReadyDownload({
        label,
        filename: desiredFilename,
        blobUrl,
        directUrl: directDownloadUrl,
        sizeBytes: blob.size,
      });

      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = desiredFilename;
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      window.setTimeout(() => {
        if (link.parentNode) {
          link.parentNode.removeChild(link);
        }
      }, 2500);

      showNotice(
        audioNotice
          ? `${audioNotice} (${formatFileSize(blob.size)}: ${desiredFilename})`
          : `Đã sẵn sàng (${formatFileSize(blob.size)}): ${desiredFilename}. Nếu máy chưa tự lưu, nhấn nút Lưu tệp bên dưới.`
      );
    } catch (error) {
      const msg =
        error instanceof Error
          ? error.message
          : `Không thể tải tệp ${label}. Vui lòng thử lại.`;
      setDownloadError(msg);
      setErrorMessage(msg);
    } finally {
      setDownloadProgress(null);
      setActiveDownloadLabel((curr) => (curr === label ? null : curr));
    }
  };

  const handleModeChange = (nextMode: DownloadMode) => {
    setMode(nextMode);
    setErrorMessage(null);
  };

  const runAsyncMediaJob = async (params: {
    startEndpoint: string;
    payload: Record<string, unknown>;
    label: string;
    filename: string;
    mimeType: string;
  }) => {
    const { startEndpoint, payload, label, filename, mimeType } = params;
    setActiveDownloadLabel(label);
    setDownloadProgress(2);
    setDownloadError(null);
    setNoticeMessage(`Đang khởi tạo tác vụ ${label}...`);

    try {
      const startRes = await fetch(resolveApiUrl(startEndpoint), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!startRes.ok) {
        throw new Error(await extractHttpErrorMessage(startRes, label));
      }
      const startData = (await startRes.json()) as {
        jobId?: string;
        status?: string;
        stage?: string;
        progress?: number;
        sizeBytes?: number | null;
        statusUrl?: string;
        fileUrl?: string;
        error?: string;
      };
      if (!startData.jobId) {
        throw new Error(`Máy chủ không trả về mã tác vụ cho ${label}.`);
      }

      const statusEndpoint = resolveApiUrl(
        startData.statusUrl || `./api/transcode/status/${startData.jobId}`
      );
      let finalFileUrl = startData.fileUrl || `./api/transcode/file/${startData.jobId}`;
      let finalSizeBytes: number | null = startData.sizeBytes ?? null;
      let jobStatus = startData.status || 'queued';
      if (typeof startData.progress === 'number') {
        setDownloadProgress(startData.progress);
      }

      for (let attempt = 0; attempt < 180; attempt++) {
        if (jobStatus === 'ready') break;
        if (jobStatus === 'error') {
          throw new Error(startData.error || `Không thể xử lý ${label}.`);
        }
        await new Promise((resolve) => window.setTimeout(resolve, 900));
        const pollRes = await fetch(statusEndpoint, { cache: 'no-store' });
        if (!pollRes.ok) {
          throw new Error(await extractHttpErrorMessage(pollRes, label));
        }
        const pollData = (await pollRes.json()) as {
          status?: string;
          stage?: string;
          progress?: number;
          sizeBytes?: number | null;
          fileUrl?: string;
          error?: string;
        };
        jobStatus = pollData.status || jobStatus;
        if (pollData.fileUrl) finalFileUrl = pollData.fileUrl;
        if (typeof pollData.sizeBytes === 'number') finalSizeBytes = pollData.sizeBytes;
        if (typeof pollData.progress === 'number') setDownloadProgress(pollData.progress);
        if (pollData.stage) {
          setNoticeMessage(
            `${pollData.stage}${typeof pollData.progress === 'number' ? ` (${pollData.progress}%)` : ''}`
          );
        }
        if (jobStatus === 'error') {
          throw new Error(pollData.error || `Không thể xử lý ${label}.`);
        }
      }

      if (jobStatus !== 'ready') {
        throw new Error(`Quá thời gian xử lý ${label}. Vui lòng thử lại.`);
      }

      const resolvedFileUrl = resolveApiUrl(finalFileUrl);
      const CHUNK_SIZE = 8 * 1024 * 1024;
      let blob: Blob;
      if (finalSizeBytes && finalSizeBytes > CHUNK_SIZE) {
        const chunks: BlobPart[] = [];
        let offset = 0;
        while (offset < finalSizeBytes) {
          const end = Math.min(finalSizeBytes - 1, offset + CHUNK_SIZE - 1);
          const chunkRes = await fetch(resolvedFileUrl, {
            headers: { Range: `bytes=${offset}-${end}` },
          });
          const chunkCt = chunkRes.headers.get('content-type') || '';
          if (!chunkRes.ok || chunkCt.includes('application/json')) {
            throw new Error(await extractHttpErrorMessage(chunkRes, label));
          }
          const buf = await chunkRes.arrayBuffer();
          if (buf.byteLength === 0) break;
          chunks.push(buf);
          offset += buf.byteLength;
          if (chunkRes.status === 200) break;
        }
        blob = new Blob(chunks, { type: mimeType });
      } else {
        const fileRes = await fetch(resolvedFileUrl);
        const ct = fileRes.headers.get('content-type') || '';
        if (!fileRes.ok || ct.includes('application/json')) {
          throw new Error(await extractHttpErrorMessage(fileRes, label));
        }
        blob = await fileRes.blob();
      }

      if (blob.size === 0) {
        throw new Error(`Tệp ${label} đầu ra bị rỗng.`);
      }

      if (activeBlobUrlRef.current) {
        URL.revokeObjectURL(activeBlobUrlRef.current);
      }
      const blobUrl = URL.createObjectURL(blob);
      activeBlobUrlRef.current = blobUrl;

      setReadyDownload({
        label,
        filename,
        blobUrl,
        directUrl: resolvedFileUrl,
        sizeBytes: blob.size,
      });

      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = filename;
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      window.setTimeout(() => {
        if (link.parentNode) link.parentNode.removeChild(link);
      }, 2500);

      showNotice(
        `Đã sẵn sàng (${formatFileSize(blob.size)}): ${filename}. Nếu máy chưa tự lưu, nhấn nút Lưu tệp bên dưới.`
      );
    } catch (error) {
      const msg =
        error instanceof Error ? error.message : `Không thể xử lý ${label}.`;
      setDownloadError(msg);
      setErrorMessage(msg);
    } finally {
      setDownloadProgress(null);
      setActiveDownloadLabel((curr) => (curr === label ? null : curr));
    }
  };

  const handleStartStudioJob = (
    options: StudioProcessOptions,
    label: string,
    filename: string
  ) => {
    if (!resolvedVideo?.bestSourceEncodedUrl) {
      setDownloadError('Không tìm thấy luồng video nguồn để xử lý Studio.');
      return;
    }
    const mimeType =
      options.format === 'gif'
        ? 'image/gif'
        : options.format === 'mp3'
          ? 'audio/mpeg'
          : 'video/mp4';

    void runAsyncMediaJob({
      startEndpoint: './api/transcode/start',
      payload: {
        u: resolvedVideo.bestSourceEncodedUrl,
        res: options.targetRes || 1080,
        f: filename,
        format: options.format,
        start: options.startSec,
        end: options.endSec,
        mute: options.mute,
        aspect: options.aspect,
      },
      label,
      filename,
      mimeType,
    });
  };

  const handleStartSlideshowJob = (secondsPerSlide: number) => {
    if (!resolvedVideo?.slideEncodedUrls?.length) {
      setDownloadError('Không tìm thấy danh sách ảnh Slideshow để ghép video.');
      return;
    }
    const filename = buildDownloadFilename(
      resolvedVideo.author.uniqueId,
      resolvedVideo.id,
      'slideshow-1080p',
      'mp4'
    );
    void runAsyncMediaJob({
      startEndpoint: './api/slideshow/start',
      payload: {
        slides: resolvedVideo.slideEncodedUrls,
        audio: resolvedVideo.audioEncodedUrl || undefined,
        secondsPerSlide,
        f: filename,
      },
      label: 'Video Slideshow MP4',
      filename,
      mimeType: 'video/mp4',
    });
  };

  // Global Ctrl+K / '/' shortcut to focus URL workspace
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        target?.isContentEditable;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setMode('single');
        document.getElementById('workspace')?.scrollIntoView({ behavior: 'smooth' });
        window.setTimeout(() => inputRef.current?.focus(), 120);
      } else if (e.key === '/' && !isTyping) {
        e.preventDefault();
        setMode('single');
        document.getElementById('workspace')?.scrollIntoView({ behavior: 'smooth' });
        window.setTimeout(() => inputRef.current?.focus(), 120);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <MotionConfig reducedMotion="user">
    <div id="top" className="min-h-screen flex flex-col bg-gradient-to-b from-[#111936] via-[#0e1428] to-[#0b1020] text-[#f5f7fa] selection:bg-[#ff2e54]/30 selection:text-white relative pb-20 md:pb-0 overflow-x-clip">
      <OfflineIndicator />
      {/* Luminous Aurora Mesh Orbs + Studio Grid */}
      <div className="fixed inset-0 pointer-events-none studio-grid-bg -z-20" aria-hidden="true" />
      <div className="fixed inset-0 pointer-events-none studio-dots-bg -z-20" aria-hidden="true" />
      <div className="fixed inset-0 pointer-events-none overflow-hidden -z-10" aria-hidden="true">
        <div className="animate-aurora-slow absolute -top-32 left-1/2 -translate-x-[70%] h-[520px] w-[780px] rounded-full bg-[radial-gradient(circle,rgba(255,46,84,0.34)_0%,rgba(255,46,84,0.1)_45%,transparent_72%)] blur-3xl" />
        <div className="animate-aurora-slower absolute -top-20 left-1/2 translate-x-[0%] h-[480px] w-[720px] rounded-full bg-[radial-gradient(circle,rgba(99,102,241,0.34)_0%,rgba(139,92,246,0.14)_45%,transparent_72%)] blur-3xl" />
        <div className="animate-aurora-slow absolute top-[240px] left-1/2 -translate-x-1/2 h-[380px] w-[640px] rounded-full bg-[radial-gradient(circle,rgba(0,229,195,0.22)_0%,transparent_70%)] blur-3xl" />
      </div>

      <Header
        historyCount={history.length}
        collectionCount={collections.items.length}
        liveActivity={
          isLoading || activeDownloadLabel
            ? 'processing'
            : mode === 'batch'
              ? 'batch'
              : resolvedVideo
                ? 'studio'
                : 'browsing'
        }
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
            <div className="rounded-2xl border border-white/10 bg-slate-900/80 backdrop-blur-md px-4 py-3 text-center text-xs sm:text-sm font-medium text-slate-200 shadow-xl shadow-black/30">
              {noticeMessage}
            </div>
          </div>
        ) : null}

        {isLoading && mode === 'single' ? (
          <section
            aria-label="Đang tải dữ liệu video"
            className="mx-auto max-w-6xl px-4 pb-10 sm:px-6"
          >
            <div className="mx-auto max-w-5xl studio-surface rounded-[28px] p-6 sm:p-8">
              <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
                <div className="lg:col-span-5 flex justify-center">
                  <div className="w-full max-w-[300px] aspect-[9/16] rounded-2xl border border-white/[0.08] bg-[#07090d] animate-pulse" />
                </div>
                <div className="lg:col-span-7 space-y-4">
                  <div className="flex items-center gap-3">
                    <div className="h-11 w-11 rounded-full bg-white/[0.06] animate-pulse" />
                    <div className="space-y-2 flex-1">
                      <div className="h-4 w-40 rounded bg-white/[0.06] animate-pulse" />
                      <div className="h-3 w-24 rounded bg-white/[0.06] animate-pulse" />
                    </div>
                  </div>
                  <div className="h-5 w-4/5 rounded bg-white/[0.06] animate-pulse" />
                  <div className="h-4 w-3/5 rounded bg-white/[0.06] animate-pulse" />
                  <div className="pt-4 space-y-3">
                    <div className="h-14 w-full rounded-2xl bg-white/[0.06] animate-pulse" />
                    <div className="h-12 w-full rounded-2xl bg-white/[0.06] animate-pulse" />
                    <div className="h-11 w-full rounded-xl bg-white/[0.06] animate-pulse" />
                  </div>
                </div>
              </div>
            </div>
          </section>
        ) : null}

        {!isLoading && mode === 'single' && resolvedVideo ? (
          <VideoResultCard
            video={resolvedVideo}
            resolveApiUrl={resolveApiUrl}
            onTriggerDownload={handleTriggerDownload}
            onStartStudioJob={handleStartStudioJob}
            onStartSlideshowJob={handleStartSlideshowJob}
            activeDownloadLabel={activeDownloadLabel}
            downloadElapsedSec={downloadElapsedSec}
            downloadProgress={downloadProgress}
            downloadError={downloadError}
            readyDownload={readyDownload}
            collectionFolders={collections.folders}
            savedCollectionItem={
              collections.items.find((item) => item.id === resolvedVideo.id) || null
            }
            onSaveToCollection={handleSaveToCollection}
          />
        ) : null}

        {mode === 'batch' && batchItems.length > 0 ? (
          <BatchQueuePanel
            items={batchItems}
            onTriggerDownload={handleTriggerDownload}
            activeDownloadLabel={activeDownloadLabel}
            downloadError={downloadError}
            readyDownload={readyDownload}
            onSelectForPreview={(item) => {
              if (item.video) {
                setResolvedVideo(item.video);
                setMode('single');
                setSingleUrl(item.video.sourceUrl);
              }
            }}
          />
        ) : null}

        <FeaturesShowcase
          onTrySampleVideo={() => {
            const sample = SAMPLE_TIKTOK_LINKS[0]?.url;
            if (!sample) return;
            setMode('single');
            setSingleUrl(sample);
            document.getElementById('workspace')?.scrollIntoView({ behavior: 'smooth' });
            void handleSubmitSingle(sample);
          }}
          onSwitchToBatch={() => {
            setMode('batch');
            setErrorMessage(null);
            document.getElementById('workspace')?.scrollIntoView({ behavior: 'smooth' });
          }}
        />

        <CollectionsPanel
          state={collections}
          storageWarning={collectionsWarning}
          corrupted={collectionsCorrupted}
          skippedCount={collectionsSkippedCount}
          onReloadItem={(item: CollectionItem) => {
            setMode('single');
            setSingleUrl(item.sourceUrl);
            window.scrollTo({ top: 0, behavior: 'smooth' });
            void handleSubmitSingle(item.sourceUrl);
          }}
          onRemoveItem={handleRemoveCollectionItem}
          onMoveItemFolder={handleMoveCollectionItemFolder}
          onAddTag={handleAddCollectionTag}
          onRemoveTag={handleRemoveCollectionTag}
          onAddFolder={handleAddCollectionFolder}
          onDeleteFolder={handleDeleteCollectionFolder}
          onResetAll={handleResetCollections}
        />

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
          onUpdateFolder={handleUpdateHistoryFolder}
          onClearAll={() => setHistory([])}
        />

        <GuideAndFaq />
      </main>

      <MobileBottomBar
        mode={mode}
        historyCount={history.length}
        collectionCount={collections.items.length}
        onSelectMode={handleModeChange}
        onQuickPaste={() => {
          setMode('single');
          document.getElementById('workspace')?.scrollIntoView({ behavior: 'smooth' });
          void handlePasteClipboard();
        }}
        onScrollToCollections={() => {
          document.getElementById('collections')?.scrollIntoView({ behavior: 'smooth' });
        }}
        onScrollToHistory={() => {
          document.getElementById('history')?.scrollIntoView({ behavior: 'smooth' });
        }}
      />
    </div>
    </MotionConfig>
  );
}
