import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import { parseBatchInput, validateTikTokUrl } from '../src/utils/tiktokUrl.ts';
import {
  handleMediaProxy,
  handleSlideshowStart,
  handleTranscodeDownload,
  handleTranscodeFile,
  handleTranscodeStart,
  handleTranscodeStatus,
  resolveTikTokVideo,
} from './tiktokService.ts';
import { handleTranscribeRequest } from './transcribeService.ts';
import {
  buildVietOpsEnvelope,
  extractVietOpsUser,
  resolveRequestId,
  resolveVietOpsLang,
  verifyVietOpsExecuteRequest,
  verifyVietOpsHealthRequest,
  verifyVietOpsProxyRequest,
} from './vietops.ts';
import type { VietOpsLang } from './vietops.ts';

interface RequestWithMeta extends Request {
  rawBody?: string;
  vopsLang?: VietOpsLang;
  vopsRequestId?: string;
  vopsStartedAt?: bigint;
}

const PROCESS_STARTED_AT = Date.now();
const TOOL_VERSION = process.env.VIETOPS_TOOL_VERSION || '1.0.0';

export function getToolSlug(): string {
  return process.env.VIETOPS_TOOL_SLUG || 'tiktok-downloader';
}

export function getVietOpsSharedSecret(): string {
  return process.env.VIETOPS_SHARED_SECRET || '';
}

function getPublicBaseUrl(req: Request): string {
  const protoHeader = req.headers['x-forwarded-proto'];
  const proto = Array.isArray(protoHeader)
    ? protoHeader[0]
    : typeof protoHeader === 'string'
      ? protoHeader.split(',')[0].trim()
      : req.protocol || 'https';
  const hostHeader = req.headers['x-forwarded-host'] || req.get('host') || '';
  const host = Array.isArray(hostHeader) ? hostHeader[0] : hostHeader;
  if (!host) return '.';
  return `${proto}://${host}`;
}

function attachVietOpsHeaders(req: RequestWithMeta, res: Response, next: NextFunction): void {
  const lang = resolveVietOpsLang(req.headers);
  const requestId = resolveRequestId(req.headers);
  req.vopsLang = lang;
  req.vopsRequestId = requestId;
  req.vopsStartedAt = process.hrtime.bigint();

  res.setHeader('Server', 'VIETOPS Server');
  res.setHeader('X-Powered-By', 'ASP.NET');
  res.setHeader('Content-Language', lang);
  res.setHeader('X-VietOps-Request-Id', requestId);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
}

function sendApiSuccess<T>(
  req: RequestWithMeta,
  res: Response,
  data: T,
  msgVi = 'Thành công',
  msgEn = 'Success',
  status = 200
): void {
  const lang = req.vopsLang || 'vi';
  const envelope = buildVietOpsEnvelope({
    code: status,
    msg: lang === 'en' ? msgEn : msgVi,
    data,
    lang,
    requestId: req.vopsRequestId || resolveRequestId(req.headers),
    startedAtNs: req.vopsStartedAt || process.hrtime.bigint(),
  });
  res.status(status).json(envelope);
}

function sendApiError(
  req: RequestWithMeta,
  res: Response,
  status: number,
  msgVi: string,
  msgEn?: string
): void {
  const lang = req.vopsLang || 'vi';
  const message = lang === 'en' && msgEn ? msgEn : msgVi;
  const envelope = buildVietOpsEnvelope({
    code: status,
    msg: message,
    data: null,
    lang,
    requestId: req.vopsRequestId || resolveRequestId(req.headers),
    startedAtNs: req.vopsStartedAt || process.hrtime.bigint(),
  });
  res.status(status).json({
    ...envelope,
    error: message,
  });
}

export function createApiApp(): express.Express {
  const app = express();
  const corsOrigins = new Set(
    (process.env.CORS_ORIGINS || 'https://tik-tok-dowloader.vercel.app')
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean)
  );
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use((req, res, next) => {
    const origin = req.get('origin');
    const allowAnyOrigin = corsOrigins.has('*');
    if (origin && (allowAnyOrigin || corsOrigins.has(origin))) {
      res.setHeader('Access-Control-Allow-Origin', allowAnyOrigin ? '*' : origin);
      if (!allowAnyOrigin) res.vary('Origin');
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Range');
    res.setHeader(
      'Access-Control-Expose-Headers',
      'Accept-Ranges, Content-Disposition, Content-Length, Content-Range'
    );
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.use(
    express.json({
      limit: '64kb',
      verify: (req, _res, buf) => {
        (req as RequestWithMeta).rawBody = buf.toString('utf8');
      },
    })
  );

  // Apply VietOps mandatory headers across all API & microservice paths
  app.use(['/health', '/v1', '/api', '/ui/health', '/ui/v1', '/ui/api'], attachVietOpsHeaders);

  // 1. Microservice Health Check (VietOps Spec Section 2)
  const handleHealth = (req: RequestWithMeta, res: Response) => {
    const lang = req.vopsLang || 'vi';
    const isVietOpsProbe = req.headers['x-vietops-health-check'] === '1';
    const sharedSecret = getVietOpsSharedSecret();

    if (isVietOpsProbe && sharedSecret) {
      const check = verifyVietOpsHealthRequest(req.headers, sharedSecret);
      if (!check.valid) {
        sendApiError(
          req,
          res,
          401,
          'Chữ ký xác thực VietOps Health Check không hợp lệ hoặc đã hết hạn.',
          'Invalid or expired VietOps Health Check signature.'
        );
        return;
      }
    }

    const uptimeSeconds = Math.floor((Date.now() - PROCESS_STARTED_AT) / 1000);
    const envelope = buildVietOpsEnvelope({
      code: 200,
      msg: lang === 'en' ? 'Healthy' : 'Sẵn sàng',
      data: {
        status: 'healthy',
        service: getToolSlug(),
        version: TOOL_VERSION,
        uptimeSeconds,
        capabilities: ['FORM_API', 'EMBED_PROXY'],
      },
      lang,
      requestId: req.vopsRequestId || resolveRequestId(req.headers),
      startedAtNs: req.vopsStartedAt || process.hrtime.bigint(),
    });

    res.status(200).json({
      status: 'healthy',
      service: getToolSlug(),
      version: TOOL_VERSION,
      uptimeSeconds,
      capabilities: ['FORM_API', 'EMBED_PROXY'],
      ...envelope,
    });
  };

  app.get(['/health', '/api/health', '/ui/health', '/ui/api/health'], handleHealth);

  // 2. VietOps FORM_API Execution Endpoint (VietOps Spec Section 3)
  const handleExecute = async (req: RequestWithMeta, res: Response) => {
    const lang = req.vopsLang || 'vi';
    const sharedSecret = getVietOpsSharedSecret();
    if (!sharedSecret) {
      sendApiError(
        req,
        res,
        503,
        'Chưa cấu hình VIETOPS_SHARED_SECRET trên máy chủ.',
        'VIETOPS_SHARED_SECRET is not configured on the server.'
      );
      return;
    }

    const rawBody = req.rawBody ?? JSON.stringify(req.body ?? {});
    const sigCheck = verifyVietOpsExecuteRequest(req.headers, rawBody, sharedSecret);
    if (!sigCheck.valid) {
      sendApiError(
        req,
        res,
        401,
        'Chữ ký HMAC-SHA256 không hợp lệ hoặc đã quá thời gian cho phép.',
        'Invalid or expired VietOps HMAC-SHA256 signature.'
      );
      return;
    }

    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const action = typeof body.action === 'string' ? body.action.trim().toLowerCase() : 'resolve';
    const input = body.input && typeof body.input === 'object' ? body.input : body;
    const publicBaseUrl = getPublicBaseUrl(req);
    const callerUser = extractVietOpsUser(req.headers);

    try {
      if (action === 'validate') {
        const rawUrl = typeof input.url === 'string' ? input.url : '';
        const check = validateTikTokUrl(rawUrl);
        const output = {
          valid: check.valid,
          normalizedUrl: check.normalizedUrl,
          error: check.error || null,
        };
        const envelope = buildVietOpsEnvelope({
          code: 200,
          msg: lang === 'en' ? 'Validated' : 'Đã kiểm tra liên kết',
          data: output,
          lang,
          requestId: req.vopsRequestId || resolveRequestId(req.headers),
          startedAtNs: req.vopsStartedAt || process.hrtime.bigint(),
        });
        res.status(200).json({
          status: 'ok',
          summary: check.valid
            ? lang === 'en'
              ? 'Valid TikTok URL'
              : 'Liên kết TikTok hợp lệ'
            : check.error || 'Invalid URL',
          output,
          ...envelope,
        });
        return;
      }

      if (action === 'batch_resolve') {
        const rawUrls: string[] = Array.isArray(input.urls)
          ? input.urls.filter((u: unknown): u is string => typeof u === 'string')
          : typeof input.urls === 'string'
            ? parseBatchInput(input.urls, 5).urls
            : typeof input.text === 'string'
              ? parseBatchInput(input.text, 5).urls
              : [];

        if (rawUrls.length === 0) {
          sendApiError(
            req,
            res,
            400,
            'Vui lòng cung cấp danh sách urls TikTok hợp lệ.',
            'Please provide a non-empty list of TikTok URLs.'
          );
          return;
        }

        const preferHd = input.preferHd !== false;
        const limited = rawUrls.slice(0, 5);
        const results: Array<{
          inputUrl: string;
          ok: boolean;
          video?: unknown;
          error?: string;
        }> = [];
        for (const u of limited) {
          try {
            const video = await resolveTikTokVideo({
              rawUrl: u,
              preferHd,
              lang,
              publicBaseUrl,
            });
            results.push({ inputUrl: u, ok: true, video });
          } catch (err) {
            results.push({
              inputUrl: u,
              ok: false,
              error: err instanceof Error ? err.message : 'Extraction failed',
            });
          }
        }

        const successCount = results.filter((r) => r.ok).length;
        const output = {
          total: results.length,
          succeeded: successCount,
          items: results,
          requestedBy: callerUser,
        };
        const envelope = buildVietOpsEnvelope({
          code: 200,
          msg: lang === 'en' ? 'Batch completed' : 'Đã xử lý danh sách video',
          data: output,
          lang,
          requestId: req.vopsRequestId || resolveRequestId(req.headers),
          startedAtNs: req.vopsStartedAt || process.hrtime.bigint(),
        });

        res.status(200).json({
          status: 'ok',
          summary:
            lang === 'en'
              ? `Extracted ${successCount}/${results.length} TikTok videos without watermark`
              : `Đã trích xuất ${successCount}/${results.length} video TikTok không logo`,
          output,
          ...envelope,
        });
        return;
      }

      // Default / 'resolve' / 'download' / 'remove_watermark'
      const rawUrl =
        (typeof input.url === 'string' && input.url) ||
        (typeof input.link === 'string' && input.link) ||
        (typeof input.tiktokUrl === 'string' && input.tiktokUrl) ||
        (typeof input.videoUrl === 'string' && input.videoUrl) ||
        '';
      const preferHd = input.preferHd !== false;

      if (!rawUrl.trim()) {
        sendApiError(
          req,
          res,
          400,
          'Thiếu tham số input.url liên kết TikTok.',
          'Missing input.url TikTok link.'
        );
        return;
      }

      const video = await resolveTikTokVideo({
        rawUrl,
        preferHd,
        lang,
        publicBaseUrl,
      });

      const output = {
        id: video.id,
        title: video.title,
        duration: video.duration,
        isSlideshow: video.isSlideshow,
        author: video.author,
        stats: video.stats,
        sizes: video.sizes,
        videoNoWatermarkHdUrl: video.downloadUrls.hd,
        videoNoWatermarkUrl: video.downloadUrls.sd,
        videoWithWatermarkUrl: video.downloadUrls.wm,
        audioMp3Url: video.downloadUrls.music,
        coverUrl: video.coverUrl,
        imageUrls: video.slideDownloadUrls || [],
        requestedBy: callerUser,
      };

      const envelope = buildVietOpsEnvelope({
        code: 200,
        msg: lang === 'en' ? 'Success' : 'Thành công',
        data: output,
        lang,
        requestId: req.vopsRequestId || resolveRequestId(req.headers),
        startedAtNs: req.vopsStartedAt || process.hrtime.bigint(),
      });

      res.status(200).json({
        status: 'ok',
        summary: video.isSlideshow
          ? lang === 'en'
            ? `Extracted ${video.imageUrls.length} watermark-free photos from @${video.author.uniqueId}`
            : `Đã trích xuất ${video.imageUrls.length} ảnh gốc của @${video.author.uniqueId}`
          : lang === 'en'
            ? `Extracted watermark-free MP4 from @${video.author.uniqueId}`
            : `Đã trích xuất video không logo của @${video.author.uniqueId}`,
        output,
        ...envelope,
      });
    } catch (error) {
      const msg =
        error instanceof Error
          ? error.message
          : lang === 'en'
            ? 'Unable to process TikTok link.'
            : 'Không thể xử lý liên kết TikTok này.';
      sendApiError(req, res, 422, msg, msg);
    }
  };

  app.post(['/v1/execute', '/ui/v1/execute'], handleExecute);

  // 3. Frontend UI Extraction API (Relative './api/resolve' compatible with EMBED_PROXY)
  const handleResolve = async (req: RequestWithMeta, res: Response) => {
    const lang = req.vopsLang || 'vi';
    const rawUrl = typeof req.body?.url === 'string' ? req.body.url : '';
    const preferHd = req.body?.preferHd !== false;

    const validation = validateTikTokUrl(rawUrl);
    if (!validation.valid) {
      sendApiError(
        req,
        res,
        400,
        validation.error || 'Liên kết TikTok không hợp lệ.',
        validation.error || 'Invalid TikTok link.'
      );
      return;
    }

    try {
      const video = await resolveTikTokVideo({
        rawUrl: validation.normalizedUrl,
        preferHd,
        lang,
      });

      const envelope = buildVietOpsEnvelope({
        code: 200,
        msg: lang === 'en' ? 'Success' : 'Thành công',
        data: { video },
        lang,
        requestId: req.vopsRequestId || resolveRequestId(req.headers),
        startedAtNs: req.vopsStartedAt || process.hrtime.bigint(),
      });

      res.status(200).json({
        ...envelope,
        video,
      });
    } catch (error) {
      const isAbort = error instanceof Error && error.name === 'AbortError';
      const message = isAbort
        ? lang === 'en'
          ? 'Timed out connecting to TikTok. Please try again.'
          : 'Quá thời gian kết nối tới TikTok. Vui lòng thử lại.'
        : error instanceof Error
          ? error.message
          : lang === 'en'
            ? 'Unable to process TikTok link.'
            : 'Không thể xử lý liên kết TikTok này.';
      sendApiError(req, res, 502, message, message);
    }
  };

  app.post(['/api/resolve', '/ui/api/resolve'], handleResolve);

  // 4. CDN Media Proxy Endpoints (No media token required; strict TikTok CDN allowlist + SSRF guard)
  app.get(['/api/stream', '/ui/api/stream'], (req, res) => {
    void handleMediaProxy(req, res, 'stream');
  });

  app.get(['/api/download', '/ui/api/download'], (req, res) => {
    void handleMediaProxy(req, res, 'download');
  });

  app.get(['/api/media', '/ui/api/media'], (req, res) => {
    void handleMediaProxy(req, res, 'media');
  });

  app.post(['/api/transcode/start', '/ui/api/transcode/start'], (req, res, next) => {
    void handleTranscodeStart(req, res).catch(next);
  });

  app.get(['/api/transcode/status/:jobId', '/ui/api/transcode/status/:jobId'], (req, res) => {
    handleTranscodeStatus(req, res);
  });

  app.get(['/api/transcode/file/:jobId', '/ui/api/transcode/file/:jobId'], (req, res, next) => {
    void handleTranscodeFile(req, res).catch(next);
  });

  app.get(['/api/transcode', '/ui/api/transcode'], (req, res, next) => {
    void handleTranscodeDownload(req, res).catch(next);
  });

  app.post(['/api/slideshow/start', '/ui/api/slideshow/start'], (req, res, next) => {
    void handleSlideshowStart(req, res).catch(next);
  });

  app.post(['/api/transcribe', '/ui/api/transcribe'], (req, res, next) => {
    void handleTranscribeRequest(req, res).catch(next);
  });

  // 5. VietOps Embed Proxy Session & Integration Info
  app.get(['/api/vietops/session', '/ui/api/vietops/session'], (req: RequestWithMeta, res) => {
    const lang = req.vopsLang || 'vi';
    const slug = getToolSlug();
    const sharedSecret = getVietOpsSharedSecret();
    const isProxied = req.headers['x-vietops-proxy'] === '1';

    if (!isProxied) {
      sendApiSuccess(req, res, {
        proxied: false,
        verified: false,
        toolSlug: slug,
        lang,
        user: null,
      });
      return;
    }

    const proxyCheck = sharedSecret
      ? verifyVietOpsProxyRequest(req.headers, slug, sharedSecret)
      : { verified: false, user: extractVietOpsUser(req.headers) };

    sendApiSuccess(req, res, {
      proxied: true,
      verified: proxyCheck.verified,
      toolSlug: slug,
      lang,
      user: proxyCheck.verified ? proxyCheck.user : null,
    });
  });

  app.get(['/api/vietops/manifest', '/ui/api/vietops/manifest'], (req: RequestWithMeta, res) => {
    const baseUrl = getPublicBaseUrl(req);
    sendApiSuccess(req, res, {
      slug: getToolSlug(),
      version: TOOL_VERSION,
      baseUrl,
      healthEndpoint: '/health',
      executeEndpoint: '/v1/execute',
      uiPath: '/ui',
      capabilities: ['FORM_API', 'EMBED_PROXY'],
      actions: [
        {
          name: 'resolve',
          description: 'Trích xuất video hoặc slideshow TikTok không logo (HD/MP4/MP3)',
          inputSchema: {
            url: 'string (required)',
            preferHd: 'boolean (optional, default true)',
          },
        },
        {
          name: 'batch_resolve',
          description: 'Trích xuất tối đa 5 liên kết TikTok cùng lúc',
          inputSchema: {
            urls: 'string[] (max 5)',
            preferHd: 'boolean (optional, default true)',
          },
        },
        {
          name: 'validate',
          description: 'Kiểm tra và chuẩn hóa định dạng liên kết TikTok',
          inputSchema: {
            url: 'string (required)',
          },
        },
      ],
    });
  });

  app.use((err: unknown, req: RequestWithMeta, res: Response, _next: NextFunction) => {
    if (res.headersSent) {
      return;
    }
    const lang = req.vopsLang || 'vi';
    const message =
      err instanceof Error && err.message
        ? err.message
        : lang === 'en'
          ? 'Internal server error.'
          : 'Lỗi xử lý trên máy chủ.';
    sendApiError(req, res, 500, message, message);
  });

  return app;
}
