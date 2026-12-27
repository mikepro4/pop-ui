// The timeline's arithmetic: the ruler's steps at the piece's own rate, frames, timecode, runs of keys too
// close to tell apart, the faint line of a value against the model, the rows in view, stretching and the easing keys.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bezierOf } from '../time/ease.ts';
import { valueAt } from '../time/track.ts';
import type { Track } from '../time/types.ts';
import {
  arriveSlowly,
  beatLines,
  canFollow,
  leaveSlowly,
  onFrame,
  pixelsPerSecond,
  rowsInView,
  rulerLabel,
  rulerSteps,
  runsOf,
  shapeOf,
  nominal,
  onFrame as frameOf,
  phaseOf,
  stretchAnchor,
  stretchFactor,
  timecode,
  topsOf,
  valuePath,
  xOf,
} from './timeline-math.ts';

const divisors = (n: number): number[] => Array.from({ length: n }, (_, i) => i + 1).filter((d) => n % d === 0);

test('the ruler: at 24, 25, 30 and 60 and zooms of 1, 2.5 and 8 the major step is a divisor of the rate or whole seconds, and numbers stand apart', () => {
  for (const fps of [24, 25, 30, 60]) {
    for (const zoom of [1, 2.5, 8]) {
      const pps = pixelsPerSecond(900 * zoom, 3);
      const s = rulerSteps(pps, fps);
      const apart = (s.major / fps) * pps;
      if (s.frames) {
        assert.ok(divisors(fps).includes(s.major) && s.major < fps, `${fps} at ${zoom}: ${s.major}`);
        assert.ok(apart >= 150, `${fps} at ${zoom}: frames ${apart}px apart`);
      } else {
        assert.equal(s.major % fps, 0, `${fps} at ${zoom}: whole seconds`);
        assert.ok(apart >= 110, `${fps} at ${zoom}: seconds ${apart}px apart`);
      }
      assert.equal(s.major % s.minor, 0, 'the minor step divides the major');
      assert.ok((s.minor / fps) * pps >= 5 || s.minor === s.major, 'a tick at least 5 px wide');
    }
  }
  // Never a step of 5 or 15 frames at 24.
  for (let pps = 50; pps < 20000; pps *= 1.13) {
    const s = rulerSteps(pps, 24);
    assert.ok(s.major !== 5 && s.major !== 15);
  }
  // A frame 5 px wide or more: a tick every frame.
  assert.equal(rulerSteps(24 * 6, 24).minor, 1);
});

test('a short piece in narrow lanes has a second number, as near as 56 px and never nearer; a long one keeps its room', () => {
  const step = (pps: number, length?: number) => rulerSteps(pps, 30, length).major / 30;
  // Of 4 seconds on a phone: 0, 2 and 4, where the next number was 5.
  assert.deepEqual([54, 40, 28, 27].map((pps) => step(pps, 4)), [2, 2, 2, 5]);
  assert.deepEqual([step(54), step(54, 5), step(54, 60)], [5, 5, 5]);
  assert.deepEqual([step(100, 1.5), step(10, 20), step(40, 0.8)], [1, 10, 5]);
});

test('ruler labels: whole seconds, halves, frames, and timecode at 25 (1.52 s reads 00:01:13)', () => {
  const w = { s: 's', f: 'f' };
  assert.equal(rulerLabel(24, 24, 'seconds', w, 'en'), '1s');
  assert.equal(rulerLabel(36, 24, 'seconds', w, 'en'), '1.5s');
  assert.equal(rulerLabel(30, 24, 'seconds', w, 'en'), '6f');
  assert.equal(timecode(1.52, 25), '00:01:13');
  assert.equal(rulerLabel(38, 25, 'timecode', w), '00:01:13');
  assert.equal(timecode(61, 30), '01:01:00');
});

test('frames and places: on the nearest frame; x and back agree', () => {
  assert.equal(onFrame(0.51, 24), 12 / 24);
  assert.equal(onFrame(1, 24), 1);
  const pps = pixelsPerSecond(1000, 4);
  assert.equal(pps, (1000 - 24) / 4);
  assert.equal(xOf(0, pps), 12);
  assert.equal(xOf(4, pps), 988);
});

test('the stretch’s anchor: the earliest chosen key; held on the earliest, the chosen key farthest from it', () => {
  assert.equal(stretchAnchor([1, 2, 3], 3), 1);
  assert.equal(stretchAnchor([1, 2, 3], 2), 1);
  assert.equal(stretchAnchor([1, 2, 3], 1), 3);
  assert.equal(stretchAnchor([1, 1.5, 4], 1), 4);
});

test('fractional rates: labels and timecode count whole frames at the nominal rate; moments stay on the piece’s frames', () => {
  const w = { s: 's', f: 'f' };
  for (const fps of [23.976, 29.97, 59.94]) {
    assert.equal(nominal(fps), Math.round(fps));
    for (let pps = 40; pps < 40000; pps *= 1.7) {
      const steps = rulerSteps(pps, fps);
      for (let f = 0; f <= 300; f += steps.major) {
        const label = rulerLabel(f, fps, 'seconds', w, 'en');
        assert.match(label, /^(\d+(\.5)?s|\d+f)$/, `${fps} at ${pps.toFixed(0)}: ${label}`);
        assert.match(rulerLabel(f, fps, 'timecode', w), /^\d\d:\d\d:\d\d$/);
      }
    }
  }
  assert.equal(timecode(1.001, 23.976), '00:01:00');
  assert.equal(timecode(0.96, 23.976), '00:00:23');
  assert.equal(timecode(10, 29.97), '00:10:00');
  // 100,000 frames at 23.976 land on frames exactly: no drift.
  let worst = 0;
  for (let n = 0; n <= 100000; n += 1) {
    const t = frameOf(n / 23.976, 23.976);
    worst = Math.max(worst, Math.abs(t * 23.976 - n));
  }
  assert.ok(worst < 1e-6, `${worst}`);
});

test('a key’s shape comes from the kind of its easing; text that cannot be followed is marked', () => {
  assert.equal(shapeOf('linear'), 'circle');
  assert.equal(shapeOf('hold'), 'square');
  assert.equal(shapeOf('steps'), 'square');
  for (const k of ['curve', 'spring', 'points', 'smooth'] as const) assert.equal(shapeOf(k), 'diamond');
  assert.equal(canFollow('linear'), true);
  assert.equal(canFollow('out'), true);
  assert.equal(canFollow('spring(0.4, 0.2)'), true);
  assert.equal(canFollow('wobble(3)'), false);
});

test('runs: keys nearer than 10 px are one run', () => {
  const keys = [{ t: 0 }, { t: 0.05 }, { t: 0.08 }, { t: 1 }, { t: 1.2 }];
  assert.deepEqual(runsOf(keys, 100).map((r) => r.length), [3, 1, 1]);
  assert.deepEqual(runsOf(keys, 1000).map((r) => r.length), [1, 1, 1, 1, 1]);
});

test('the faint line equals valueAt at 100 points within 0.5 px of a 20 px row', () => {
  const track: Track = {
    id: 'o',
    keys: [
      { id: 'a', t: 0.4, v: 0, ease: 'linear' },
      { id: 'b', t: 0.9, v: 100, ease: 'cubic-bezier(0.16, 1, 0.3, 1)' },
      { id: 'c', t: 1.6, v: 40, ease: 'spring(0.6, 0.3)' },
      { id: 'd', t: 2.6, v: 70, ease: 'hold' },
    ],
  };
  const length = 3;
  const pps = 300;
  const d = valuePath(track, length, pps, { valueAt });
  const points = [...d.matchAll(/[ML]([\d.]+) ([\d.-]+)/g)].map((m) => [Number(m[1]), Number(m[2])] as const);
  const lo = Math.min(...points.map((p) => p[1]));
  const hi = Math.max(...points.map((p) => p[1]));
  assert.ok(lo >= 0 && hi <= 1);
  // Read the drawn line back at a moment (straight between its points) and compare with the model.
  const at = (t: number): number => {
    for (let i = 1; i < points.length; i += 1) {
      const [t0, y0] = points[i - 1]!;
      const [t1, y1] = points[i]!;
      if (t >= t0 && t <= t1) return t1 - t0 < 1e-9 ? y1 : y0 + ((y1 - y0) * (t - t0)) / (t1 - t0);
    }
    return points[points.length - 1]![1];
  };
  let vMin = Infinity;
  let vMax = -Infinity;
  for (let t = 0; t <= length; t += 0.001) {
    const v = valueAt(track, t);
    vMin = Math.min(vMin, v);
    vMax = Math.max(vMax, v);
  }
  for (let i = 0; i <= 100; i += 1) {
    const t = (i / 100) * length;
    if (Math.abs(t - 2.6) < 0.01) continue;
    const want = (vMax - valueAt(track, t)) / (vMax - vMin);
    assert.ok(Math.abs(at(t) - want) * 20 < 0.5, `at ${t}: ${at(t)} against ${want}`);
  }
});

test('rows in view: all up to 40, past that those in view and six either side', () => {
  const tops = topsOf(Array.from({ length: 133 }, () => 20));
  assert.deepEqual(rowsInView(topsOf([20, 20, 20]), 0, 10), [0, 3]);
  const [from, to] = rowsInView(tops, 0, 300);
  assert.equal(from, 0);
  assert.ok(to - from <= 30, `${to - from} rows drawn in a 300 px body`);
  const [f2, t2] = rowsInView(tops, 1000, 300);
  assert.equal(f2, 50 - 6);
  assert.equal(t2, 65 + 1 + 6);
});

test('stretch: about the anchor, nothing past 0 or the length', () => {
  assert.equal(stretchFactor([1, 2, 3], 1, 3, 5, 10), 2);
  // Held to the length.
  assert.equal(stretchFactor([1, 2, 3], 1, 3, 20, 5), 2);
});

test('ease in and ease out bend one side of a curve and keep the other', () => {
  const inBent = bezierOf(arriveSlowly('cubic-bezier(0.1, 0.2, 0.9, 0.8)'))!;
  assert.deepEqual([inBent[0], inBent[1]], [0.1, 0.2]);
  assert.ok(inBent[3] === 1 && inBent[2] < 1);
  const outBent = bezierOf(leaveSlowly('linear'))!;
  assert.deepEqual([outBent[2], outBent[3]], [1, 1]);
  assert.ok(outBent[1] === 0 && outBent[0] > 0);
});

test('the beats are drawn while there is room for them; past that the bars alone thin as music counts, never nearer than 24 px', () => {
  // A beat 6 px wide shows, a hair narrower does not.
  assert.deepEqual(beatLines(6, 4), { beats: true, bars: 1 });
  assert.deepEqual(beatLines(5.99, 4), { beats: false, bars: 2 });
  assert.deepEqual(beatLines(5.99, 7), { beats: false, bars: 1 });
  assert.deepEqual(beatLines(3, 4), { beats: false, bars: 2 });
  assert.deepEqual(beatLines(2.9, 4), { beats: false, bars: 4 });
  assert.deepEqual(beatLines(0.1, 4), { beats: false, bars: 64 });
  for (const perBar of [1, 2, 3, 4, 5, 7, 12]) {
    for (let px = 0.01; px < 60; px *= 1.07) {
      const { beats, bars } = beatLines(px, perBar);
      const apart = px * perBar * bars;
      const what = `${px} px a beat, ${perBar} to a bar: every ${bars} bars, ${apart} px apart`;
      assert.equal(beats, px >= 6);
      if (beats) assert.equal(bars, 1, `${what}: no bar is left out where the beats between are drawn`);
      else {
        assert.ok(Math.log2(bars) % 1 === 0, `${what}: a power of two`);
        assert.ok(apart >= 24, what);
        assert.ok(bars === 1 || apart < 48, `${what}: more than it needs`);
      }
    }
  }
  // No scale yet (nothing measured, no tempo): it ends, and draws no beat.
  assert.deepEqual(beatLines(0, 4), { beats: false, bars: 1 });
  assert.deepEqual(beatLines(NaN, 4), { beats: false, bars: 1 });
});

test('the phase of what comes back: its first moment from nought on, wherever it was first', () => {
  for (const [first, period, want] of [[0.12, 2, 0.12], [-0.5, 2, 1.5], [7, 2, 1], [-4, 2, 0], [0, 2, 0], [-10.25, 0.5, 0.25]] as const) {
    assert.ok(Math.abs(phaseOf(first, period) - want) < 1e-9, `${first} every ${period}`);
    assert.ok(!Object.is(phaseOf(first, period), -0));
  }
  assert.equal(phaseOf(0.12, 1.875), 0.12, 'as it was given, with no dust');
});
