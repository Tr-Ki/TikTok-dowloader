import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildVietOpsEnvelope,
  extractVietOpsUser,
  resolveVietOpsLang,
  signHmacSha256,
  verifyVietOpsExecuteRequest,
  verifyVietOpsHealthRequest,
  verifyVietOpsProxyRequest,
} from './vietops';

const TEST_SECRET = 'vhmac_test_unit_secret_only_1234567890';

test('resolveVietOpsLang respects X-Lang, X-Language, and Accept-Language', () => {
  assert.equal(resolveVietOpsLang({}), 'vi');
  assert.equal(resolveVietOpsLang({ 'x-lang': 'en' }), 'en');
  assert.equal(resolveVietOpsLang({ 'x-language': 'en-US' }), 'en');
  assert.equal(resolveVietOpsLang({ 'accept-language': 'en-GB,en;q=0.9' }), 'en');
  assert.equal(resolveVietOpsLang({ 'x-lang': 'vi' }), 'vi');
});

test('verifyVietOpsHealthRequest validates sha256=HMAC(timestamp + ".health")', () => {
  const ts = 1765200000;
  const sig = signHmacSha256(TEST_SECRET, `${ts}.health`);

  const ok = verifyVietOpsHealthRequest(
    {
      'x-vietops-health-check': '1',
      'x-vietops-timestamp': String(ts),
      'x-vietops-signature': sig,
    },
    TEST_SECRET,
    ts + 10
  );
  assert.equal(ok.valid, true);

  const expired = verifyVietOpsHealthRequest(
    {
      'x-vietops-timestamp': String(ts),
      'x-vietops-signature': sig,
    },
    TEST_SECRET,
    ts + 600
  );
  assert.equal(expired.valid, false);
  assert.equal(expired.reason, 'expired');
});

test('verifyVietOpsExecuteRequest validates sha256=HMAC(timestamp + "." + rawBody)', () => {
  const ts = 1765200000;
  const rawBody = JSON.stringify({
    action: 'resolve',
    input: { url: 'https://www.tiktok.com/@tiktok/video/7106594312292453675' },
  });
  const sig = signHmacSha256(TEST_SECRET, `${ts}.${rawBody}`);

  const ok = verifyVietOpsExecuteRequest(
    {
      'x-vietops-timestamp': String(ts),
      'x-vietops-signature': sig,
    },
    rawBody,
    TEST_SECRET,
    ts + 5
  );
  assert.equal(ok.valid, true);

  const tampered = verifyVietOpsExecuteRequest(
    {
      'x-vietops-timestamp': String(ts),
      'x-vietops-signature': sig,
    },
    rawBody + ' ',
    TEST_SECRET,
    ts + 5
  );
  assert.equal(tampered.valid, false);
  assert.equal(tampered.reason, 'mismatch');
});

test('verifyVietOpsProxyRequest validates proxy signature and decodes user name', () => {
  const ts = 1765200000;
  const slug = 'tikclean';
  const userId = 'cm_user_1';
  const userEmail = 'user@vietops.com';
  const sig = signHmacSha256(
    TEST_SECRET,
    `${ts}.${slug}.${userId}.${userEmail}`
  );

  const res = verifyVietOpsProxyRequest(
    {
      'x-vietops-proxy': '1',
      'x-vietops-timestamp': String(ts),
      'x-vietops-proxy-signature': sig,
      'x-vietops-user-id': userId,
      'x-vietops-user-email': userEmail,
      'x-vietops-user-name': encodeURIComponent('Nguyễn Văn A'),
      'x-vietops-user-role': 'ADMIN',
    },
    slug,
    TEST_SECRET,
    ts + 2
  );

  assert.equal(res.verified, true);
  assert.equal(res.user?.name, 'Nguyễn Văn A');
  assert.equal(res.user?.role, 'ADMIN');
});

test('extractVietOpsUser parses user headers cleanly', () => {
  const user = extractVietOpsUser({
    'x-vietops-user-id': 'u1',
    'x-vietops-user-email': 'a@b.com',
    'x-vietops-user-name': encodeURIComponent('Trần B'),
    'x-vietops-user-role': 'USER',
  });
  assert.deepEqual(user, {
    id: 'u1',
    email: 'a@b.com',
    name: 'Trần B',
    role: 'USER',
  });
  assert.equal(extractVietOpsUser({}), null);
});

test('buildVietOpsEnvelope formats ping, requestId, and timestamp', () => {
  const env = buildVietOpsEnvelope({
    code: 200,
    msg: 'Thành công',
    data: { ok: true },
    lang: 'vi',
    requestId: 'vops_123',
    startedAtNs: process.hrtime.bigint(),
  });
  assert.equal(env.code, 200);
  assert.equal(env.lang, 'vi');
  assert.equal(env.requestId, 'vops_123');
  assert.ok(env.ping.endsWith('ms'));
  assert.equal(typeof env.pingMs, 'number');
});

test('Express app enforces VietOps headers, signed /health, signed /v1/execute, and EMBED_PROXY session', async () => {
  const prevSecret = process.env.VIETOPS_SHARED_SECRET;
  const prevSlug = process.env.VIETOPS_TOOL_SLUG;
  const prevCorsOrigins = process.env.CORS_ORIGINS;
  process.env.VIETOPS_SHARED_SECRET = TEST_SECRET;
  process.env.VIETOPS_TOOL_SLUG = 'tiktok-downloader';
  process.env.CORS_ORIGINS = 'https://tik-tok-dowloader.vercel.app';

  const { createApiApp } = await import('./app.ts');
  const app = createApiApp();

  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', () => resolve()));

  try {
    const addr = server.address();
    assert.ok(addr && typeof addr === 'object');
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    const corsRes = await fetch(`${baseUrl}/api/resolve`, {
      method: 'OPTIONS',
      headers: {
        Origin: 'https://tik-tok-dowloader.vercel.app',
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'content-type',
      },
    });
    assert.equal(corsRes.status, 204);
    assert.equal(
      corsRes.headers.get('access-control-allow-origin'),
      'https://tik-tok-dowloader.vercel.app'
    );

    // 1. Signed GET /health with X-Lang: en
    const ts = Math.floor(Date.now() / 1000);
    const healthSig = signHmacSha256(TEST_SECRET, `${ts}.health`);
    const healthRes = await fetch(`${baseUrl}/health`, {
      headers: {
        'X-VietOps-Health-Check': '1',
        'X-VietOps-Timestamp': String(ts),
        'X-VietOps-Signature': healthSig,
        'X-Lang': 'en',
      },
    });
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.headers.get('server'), 'VIETOPS Server');
    assert.equal(healthRes.headers.get('x-powered-by'), 'ASP.NET');
    assert.equal(healthRes.headers.get('content-language'), 'en');
    const healthBody = (await healthRes.json()) as Record<string, unknown>;
    assert.equal(healthBody.status, 'healthy');
    assert.equal(healthBody.service, 'tiktok-downloader');

    // 2. Signed POST /v1/execute (validate action)
    const rawBody = JSON.stringify({
      action: 'validate',
      input: { url: 'https://www.tiktok.com/@tiktok/video/7106594312292453675?foo=1' },
    });
    const execSig = signHmacSha256(TEST_SECRET, `${ts}.${rawBody}`);
    const execRes = await fetch(`${baseUrl}/v1/execute`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-VietOps-Timestamp': String(ts),
        'X-VietOps-Signature': execSig,
        'X-VietOps-Request-Id': 'vops_test_req_1',
      },
      body: rawBody,
    });
    assert.equal(execRes.status, 200);
    const execJson = (await execRes.json()) as {
      status: string;
      code: number;
      requestId: string;
      output: { valid: boolean; normalizedUrl: string };
    };
    assert.equal(execJson.status, 'ok');
    assert.equal(execJson.code, 200);
    assert.equal(execJson.requestId, 'vops_test_req_1');
    assert.equal(execJson.output.valid, true);
    assert.equal(
      execJson.output.normalizedUrl,
      'https://www.tiktok.com/@tiktok/video/7106594312292453675'
    );

    // 3. Tampered /v1/execute rejected with 401
    const badExec = await fetch(`${baseUrl}/v1/execute`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-VietOps-Timestamp': String(ts),
        'X-VietOps-Signature': 'sha256=deadbeef',
      },
      body: rawBody,
    });
    assert.equal(badExec.status, 401);

    // 4. EMBED_PROXY session verification
    const proxySig = signHmacSha256(
      TEST_SECRET,
      `${ts}.tiktok-downloader.user_1.dev@vietops.com`
    );
    const sessionRes = await fetch(`${baseUrl}/ui/api/vietops/session`, {
      headers: {
        'X-VietOps-Proxy': '1',
        'X-VietOps-Timestamp': String(ts),
        'X-VietOps-Proxy-Signature': proxySig,
        'X-VietOps-User-Id': 'user_1',
        'X-VietOps-User-Email': 'dev@vietops.com',
        'X-VietOps-User-Name': encodeURIComponent('VietOps Dev'),
        'X-VietOps-User-Role': 'ADMIN',
      },
    });
    assert.equal(sessionRes.status, 200);
    const sessionJson = (await sessionRes.json()) as {
      data: { proxied: boolean; verified: boolean; user: { name: string; role: string } };
    };
    assert.equal(sessionJson.data.proxied, true);
    assert.equal(sessionJson.data.verified, true);
    assert.equal(sessionJson.data.user.name, 'VietOps Dev');
    assert.equal(sessionJson.data.user.role, 'ADMIN');
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    if (prevSecret === undefined) delete process.env.VIETOPS_SHARED_SECRET;
    else process.env.VIETOPS_SHARED_SECRET = prevSecret;
    if (prevSlug === undefined) delete process.env.VIETOPS_TOOL_SLUG;
    else process.env.VIETOPS_TOOL_SLUG = prevSlug;
    if (prevCorsOrigins === undefined) delete process.env.CORS_ORIGINS;
    else process.env.CORS_ORIGINS = prevCorsOrigins;
  }
});

test('detectMp4CodecFromBuffer identifies HEVC (hvc1/hev1) and H.264 (avc1)', async () => {
  const { detectMp4CodecFromBuffer } = await import('./tiktokService.ts');
  assert.equal(detectMp4CodecFromBuffer(Buffer.from('ftypmp42moovtrakmdiaavc1')), 'h264');
  assert.equal(detectMp4CodecFromBuffer(Buffer.from('ftypisommoovtrakmdiahvc1')), 'hevc');
  assert.equal(detectMp4CodecFromBuffer(Buffer.from('ftypisommoovtrakmdiahev1')), 'hevc');
  assert.equal(detectMp4CodecFromBuffer(Buffer.from('ftypmp42moov')), 'unknown');
  assert.equal(detectMp4CodecFromBuffer(Buffer.alloc(0)), 'unknown');
});

test('parseMp4DimensionsFromBuffer and computeScaledDimensions handle portrait and landscape', async () => {
  const { parseMp4DimensionsFromBuffer, computeScaledDimensions } = await import(
    './tiktokService.ts'
  );
  const fakeTkhd = Buffer.alloc(100);
  fakeTkhd.write('tkhd', 0, 'latin1');
  fakeTkhd[4] = 0;
  fakeTkhd.writeUInt32BE(1080 << 16, 80);
  fakeTkhd.writeUInt32BE(1920 << 16, 84);
  assert.deepEqual(parseMp4DimensionsFromBuffer(fakeTkhd), { width: 1080, height: 1920 });

  const portrait1080 = computeScaledDimensions({ width: 720, height: 1280 }, 1080);
  assert.equal(portrait1080.width, 1080);
  assert.equal(portrait1080.height, 1920);
  assert.equal(portrait1080.filter, 'scale=1080:-2:flags=lanczos');

  const landscape1080 = computeScaledDimensions({ width: 1920, height: 1080 }, 1080);
  assert.equal(landscape1080.width, 1920);
  assert.equal(landscape1080.height, 1080);
  assert.equal(landscape1080.filter, 'scale=-2:1080:flags=lanczos');
});

test('parseFfmpegDurationSeconds, parseFfmpegTimeSeconds, and buildTranscodeFfmpegArgs work cleanly', async () => {
  const {
    buildTranscodeFfmpegArgs,
    parseFfmpegDurationSeconds,
    parseFfmpegTimeSeconds,
  } = await import('./tiktokService.ts');

  assert.equal(
    parseFfmpegDurationSeconds('  Duration: 00:00:24.53, start: 0.000000, bitrate: 1200 kb/s'),
    24.53
  );
  assert.equal(parseFfmpegDurationSeconds('no duration here'), null);
  assert.equal(
    parseFfmpegTimeSeconds('frame= 120 fps= 30 q=28.0 size= 512kB time=00:00:04.00 time=00:00:12.25 bitrate=342.1kbits/s'),
    12.25
  );
  assert.equal(parseFfmpegTimeSeconds('frame= 0'), null);

  const args = buildTranscodeFfmpegArgs(1080, '/tmp/in.mp4', '/tmp/out.mp4');
  assert.ok(args.includes('-threads') && args[args.indexOf('-threads') + 1] === '3');
  assert.ok(args.includes('0:a?'));
  assert.ok(args.includes('-maxrate') && args[args.indexOf('-maxrate') + 1] === '5M');
  assert.ok(args.some((a) => a.includes("scale='if(gt(iw,ih),-2,1080)':'if(gt(iw,ih),1080,-2)':flags=lanczos,setsar=1")));
});

test('Transcode endpoints return structured JSON errors (never opaque 500) for invalid inputs and missing jobs', async () => {
  const { createApiApp } = await import('./app.ts');
  const app = createApiApp();
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', () => resolve()));

  try {
    const addr = server.address();
    assert.ok(addr && typeof addr === 'object');
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    // Invalid resolution on POST /api/transcode/start
    for (const unsupportedRes of [1440, 2160]) {
      const badRes = await fetch(`${baseUrl}/api/transcode/start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          u: 'aHR0cHM6Ly92MTYudGlrdG9rY2RuLmNvbS9hLm1wNA',
          res: unsupportedRes,
        }),
      });
      assert.equal(badRes.status, 400);
      const badResJson = (await badRes.json()) as { error?: string };
      assert.ok(badResJson.error && badResJson.error.length > 0);
    }

    // Disallowed host on POST /api/transcode/start
    const badHostUrl = Buffer.from('https://evil.example.com/video.mp4', 'utf8').toString('base64url');
    const badHost = await fetch(`${baseUrl}/api/transcode/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ u: badHostUrl, res: 1080 }),
    });
    assert.equal(badHost.status, 403);
    const badHostJson = (await badHost.json()) as { error?: string };
    assert.ok(badHostJson.error && badHostJson.error.length > 0);

    // Missing job on /api/transcode/status & /api/transcode/file
    const missingStatus = await fetch(`${baseUrl}/api/transcode/status/nonexistent-job`);
    assert.equal(missingStatus.status, 404);
    const missingStatusJson = (await missingStatus.json()) as { code?: string; error?: string };
    assert.equal(missingStatusJson.code, 'JOB_NOT_FOUND');

    const missingFile = await fetch(`${baseUrl}/api/transcode/file/nonexistent-job`);
    assert.equal(missingFile.status, 404);
    const missingFileJson = (await missingFile.json()) as { code?: string; error?: string };
    assert.equal(missingFileJson.code, 'JOB_NOT_FOUND');

    // Slideshow validation: empty slides -> 400
    const badSlides = await fetch(`${baseUrl}/api/slideshow/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slides: [] }),
    });
    assert.equal(badSlides.status, 400);

    // Slideshow validation: disallowed CDN host -> 403
    const badSlideHost = await fetch(`${baseUrl}/api/slideshow/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slides: [badHostUrl] }),
    });
    assert.equal(badSlideHost.status, 403);

    // Transcribe validation: missing u -> 400
    const badTranscribe = await fetch(`${baseUrl}/api/transcribe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(badTranscribe.status, 400);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('buildTranscodeFfmpegArgs supports trim, GIF cap, MP3 ringtone, mute, and 16:9 / 1:1 aspect', async () => {
  const { buildTranscodeFfmpegArgs } = await import('./tiktokService.ts');

  const gifArgs = buildTranscodeFfmpegArgs(720, '/tmp/in.mp4', '/tmp/out.gif', {
    format: 'gif',
    startSec: 2,
    endSec: 30,
  });
  assert.ok(gifArgs.includes('-ss') && gifArgs[gifArgs.indexOf('-ss') + 1] === '2');
  assert.ok(gifArgs.includes('-t') && gifArgs[gifArgs.indexOf('-t') + 1] === '15');
  assert.ok(gifArgs.some((a) => a.includes('palettegen')));

  const mp3Args = buildTranscodeFfmpegArgs(720, '/tmp/in.mp4', '/tmp/out.mp3', {
    format: 'mp3',
    startSec: 5,
    endSec: 20,
  });
  assert.ok(mp3Args.includes('-vn'));
  assert.ok(mp3Args.includes('libmp3lame'));
  assert.ok(mp3Args.includes('-t') && mp3Args[mp3Args.indexOf('-t') + 1] === '15');

  const brollArgs = buildTranscodeFfmpegArgs(1080, '/tmp/in.mp4', '/tmp/out.mp4', {
    format: 'mp4',
    mute: true,
    aspect: '16:9',
  });
  assert.ok(brollArgs.includes('-an'));
  assert.ok(!brollArgs.includes('0:a?'));
  assert.ok(brollArgs.includes('-filter_complex'));
  assert.ok(brollArgs.some((a) => a.includes('1920:1080') && a.includes('boxblur')));

  const squareArgs = buildTranscodeFfmpegArgs(720, '/tmp/in.mp4', '/tmp/out.mp4', {
    format: 'mp4',
    aspect: '1:1',
  });
  assert.ok(squareArgs.some((a) => a.includes('720:720')));
});

test('buildSrtFromTranscript and extractOpeningHook produce valid SRT and opening hook', async () => {
  const { buildSrtFromTranscript, extractOpeningHook } = await import('./transcribeService.ts');
  const transcript = 'Xin chào mọi người! Hôm nay mình sẽ chia sẻ mẹo quay video cực nét. Đừng quên lưu lại nhé.';
  const srt = buildSrtFromTranscript(transcript, 12);
  assert.ok(srt.includes('1\n00:00:00,000 -->'));
  assert.ok(srt.includes('Xin chào mọi người!'));
  assert.equal(extractOpeningHook(transcript), 'Xin chào mọi người!');
});



