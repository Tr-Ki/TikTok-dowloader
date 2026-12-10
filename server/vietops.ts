import crypto from 'node:crypto';
import type { IncomingHttpHeaders } from 'node:http';

export type VietOpsLang = 'vi' | 'en';

export interface VietOpsUser {
  id: string;
  email: string;
  name: string;
  role: string;
}

export interface VietOpsEnvelope<T = unknown> {
  code: number;
  msg: string;
  data: T;
  ping: string;
  pingMs: number;
  lang: VietOpsLang;
  requestId: string;
  timestamp: string;
}

function getHeaderString(headers: IncomingHttpHeaders, name: string): string {
  const val = headers[name.toLowerCase()];
  if (Array.isArray(val)) {
    return val[0] ?? '';
  }
  return typeof val === 'string' ? val : '';
}

export function resolveVietOpsLang(headers: IncomingHttpHeaders): VietOpsLang {
  const xLang =
    getHeaderString(headers, 'x-lang') ||
    getHeaderString(headers, 'x-language') ||
    getHeaderString(headers, 'accept-language');

  const normalized = xLang.trim().toLowerCase();
  if (normalized.startsWith('en')) {
    return 'en';
  }
  return 'vi';
}

export function resolveRequestId(headers: IncomingHttpHeaders): string {
  const existing = getHeaderString(headers, 'x-vietops-request-id').trim();
  if (existing) {
    return existing;
  }
  const tsPart = Date.now().toString(36);
  const randPart = crypto.randomBytes(5).toString('hex');
  return `vops_${tsPart}_${randPart}`;
}

export function buildVietOpsEnvelope<T>(params: {
  code: number;
  msg: string;
  data: T;
  lang: VietOpsLang;
  requestId: string;
  startedAtNs: bigint;
}): VietOpsEnvelope<T> {
  const elapsedNs = Number(process.hrtime.bigint() - params.startedAtNs);
  const pingMs = Math.max(0.01, Number((elapsedNs / 1_000_000).toFixed(2)));
  return {
    code: params.code,
    msg: params.msg,
    data: params.data,
    ping: `${pingMs}ms`,
    pingMs,
    lang: params.lang,
    requestId: params.requestId,
    timestamp: new Date().toISOString(),
  };
}

export function signHmacSha256(secret: string, message: string): string {
  const hex = crypto.createHmac('sha256', secret).update(message).digest('hex');
  return `sha256=${hex}`;
}

export function timingSafeCompareSignature(expected: string, actual: string): boolean {
  if (!expected || !actual) {
    return false;
  }
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(actual, 'utf8');
  if (a.length !== b.length) {
    return false;
  }
  return crypto.timingSafeEqual(a, b);
}

export interface VerifyHmacResult {
  valid: boolean;
  reason?: 'missing_secret' | 'missing_headers' | 'invalid_timestamp' | 'expired' | 'mismatch';
}

export function verifyHmacPayload(params: {
  secret: string;
  timestampHeader: string;
  signatureHeader: string;
  messageBody: string;
  maxSkewSeconds?: number;
  nowSeconds?: number;
}): VerifyHmacResult {
  if (!params.secret) {
    return { valid: false, reason: 'missing_secret' };
  }
  const tsStr = params.timestampHeader.trim();
  const sig = params.signatureHeader.trim();
  if (!tsStr || !sig) {
    return { valid: false, reason: 'missing_headers' };
  }

  const ts = Number(tsStr);
  if (!Number.isFinite(ts) || ts <= 0) {
    return { valid: false, reason: 'invalid_timestamp' };
  }

  const now = params.nowSeconds ?? Math.floor(Date.now() / 1000);
  const maxSkew = params.maxSkewSeconds ?? 300;
  if (Math.abs(now - ts) > maxSkew) {
    return { valid: false, reason: 'expired' };
  }

  const expected = signHmacSha256(params.secret, `${tsStr}.${params.messageBody}`);
  if (!timingSafeCompareSignature(expected, sig)) {
    return { valid: false, reason: 'mismatch' };
  }
  return { valid: true };
}

export function verifyVietOpsHealthRequest(
  headers: IncomingHttpHeaders,
  secret: string,
  nowSeconds?: number
): VerifyHmacResult {
  const timestamp = getHeaderString(headers, 'x-vietops-timestamp');
  const signature = getHeaderString(headers, 'x-vietops-signature');
  return verifyHmacPayload({
    secret,
    timestampHeader: timestamp,
    signatureHeader: signature,
    messageBody: 'health',
    nowSeconds,
  });
}

export function verifyVietOpsExecuteRequest(
  headers: IncomingHttpHeaders,
  rawBody: string,
  secret: string,
  nowSeconds?: number
): VerifyHmacResult {
  const timestamp = getHeaderString(headers, 'x-vietops-timestamp');
  const signature = getHeaderString(headers, 'x-vietops-signature');
  return verifyHmacPayload({
    secret,
    timestampHeader: timestamp,
    signatureHeader: signature,
    messageBody: rawBody,
    nowSeconds,
  });
}

export function verifyVietOpsProxyRequest(
  headers: IncomingHttpHeaders,
  slug: string,
  secret: string,
  nowSeconds?: number
): { verified: boolean; user: VietOpsUser | null; reason?: VerifyHmacResult['reason'] } {
  const isProxy = getHeaderString(headers, 'x-vietops-proxy') === '1';
  if (!isProxy) {
    return { verified: false, user: null };
  }

  const timestamp = getHeaderString(headers, 'x-vietops-timestamp');
  const signature = getHeaderString(headers, 'x-vietops-proxy-signature');
  const userId = getHeaderString(headers, 'x-vietops-user-id');
  const userEmail = getHeaderString(headers, 'x-vietops-user-email');
  const rawName = getHeaderString(headers, 'x-vietops-user-name');
  const userRole = getHeaderString(headers, 'x-vietops-user-role') || 'USER';

  let decodedName = rawName;
  try {
    decodedName = rawName ? decodeURIComponent(rawName) : '';
  } catch {
    decodedName = rawName;
  }

  const message = `${slug}.${userId || 'guest'}.${userEmail}`;
  const check = verifyHmacPayload({
    secret,
    timestampHeader: timestamp,
    signatureHeader: signature,
    messageBody: message,
    nowSeconds,
  });

  if (!check.valid) {
    return { verified: false, user: null, reason: check.reason };
  }

  if (!userId && !userEmail) {
    return { verified: true, user: null };
  }

  return {
    verified: true,
    user: {
      id: userId,
      email: userEmail,
      name: decodedName || userEmail || 'VietOps User',
      role: userRole,
    },
  };
}

export function extractVietOpsUser(headers: IncomingHttpHeaders): VietOpsUser | null {
  const id = getHeaderString(headers, 'x-vietops-user-id').trim();
  const email = getHeaderString(headers, 'x-vietops-user-email').trim();
  const rawName = getHeaderString(headers, 'x-vietops-user-name').trim();
  const role = getHeaderString(headers, 'x-vietops-user-role').trim() || 'USER';

  if (!id && !email) {
    return null;
  }

  let name = rawName;
  try {
    name = rawName ? decodeURIComponent(rawName) : '';
  } catch {
    name = rawName;
  }

  return {
    id,
    email,
    name: name || email || 'VietOps User',
    role,
  };
}
