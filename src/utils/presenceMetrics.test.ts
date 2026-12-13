import assert from 'node:assert/strict';
import test from 'node:test';
import {
  appendPresenceHistory,
  buildSparklineGeometry,
  detectClientDevice,
  pickDeterministicColor,
  summarizePresenceState,
} from './presenceMetrics.ts';

test('summarizePresenceState handles mixed rich and legacy empty payloads safely', () => {
  const state = {
    'self-1': [
      {
        device: 'desktop',
        activity: 'studio',
        color: '#00e5c3',
        joinedAt: 1000,
      },
    ],
    'legacy-user': [{}],
    'mobile-2': [
      {
        device: 'mobile',
        activity: 'processing',
        color: '#ff2e54',
        joinedAt: 2000,
      },
    ],
    'batch-3': [
      {
        device: 'desktop',
        activity: 'batch',
        color: 'invalid-color',
        joinedAt: 1500,
      },
    ],
  };

  const summary = summarizePresenceState(state, 'self-1', 3);

  assert.equal(summary.total, 4);
  assert.equal(summary.desktopCount, 3);
  assert.equal(summary.mobileCount, 1);
  assert.equal(summary.activities.studio, 1);
  assert.equal(summary.activities.processing, 1);
  assert.equal(summary.activities.batch, 1);
  assert.equal(summary.activities.browsing, 1);
  assert.equal(summary.visibleAvatars.length, 3);
  assert.equal(summary.overflowCount, 1);
  assert.equal(summary.visitors[0].key, 'self-1');
  assert.equal(summary.visitors[1].key, 'mobile-2');
  assert.match(summary.visitors[2].color, /^#[0-9a-fA-F]{6}$/);
});

test('appendPresenceHistory caps points cleanly and clamps negatives', () => {
  let buf: number[] = [];
  for (let i = 0; i < 25; i++) {
    buf = appendPresenceHistory(buf, i - 2, 20);
  }
  assert.equal(buf.length, 20);
  assert.equal(buf[0], 3);
  assert.equal(buf[buf.length - 1], 22);
  assert.deepEqual(appendPresenceHistory([], -5), [0]);
});

test('buildSparklineGeometry produces valid SVG paths for empty, single, flat, and varying series', () => {
  const single = buildSparklineGeometry([3], 180, 44);
  assert.ok(single.linePath.startsWith('M '));
  assert.ok(single.areaPath.endsWith(' Z'));
  assert.equal(Number.isNaN(single.lastPoint.x), false);
  assert.equal(Number.isNaN(single.lastPoint.y), false);

  const flat = buildSparklineGeometry([2, 2, 2], 180, 44);
  assert.equal(flat.lastPoint.y, 22);

  const varying = buildSparklineGeometry([1, 5, 3, 7], 180, 44);
  assert.equal(varying.lastPoint.x, 176);
  assert.equal(varying.lastPoint.y, 4);
});

test('detectClientDevice & pickDeterministicColor work consistently', () => {
  assert.equal(detectClientDevice('Mozilla/5.0 (Windows NT 10.0)', 1440), 'desktop');
  assert.equal(detectClientDevice('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)', 1200), 'mobile');
  assert.equal(detectClientDevice('Mozilla/5.0 (Windows NT 10.0)', 390), 'mobile');

  const c1 = pickDeterministicColor('abc-123');
  const c2 = pickDeterministicColor('abc-123');
  assert.equal(c1, c2);
  assert.match(c1, /^#[0-9a-fA-F]{6}$/);
});
