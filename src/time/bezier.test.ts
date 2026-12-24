// cubic-bezier against an independent port of WebKit's UnitBezier (Source/WebCore/platform/graphics/UnitBezier.h):
// the solver browsers have used for CSS timing functions, here with a tight epsilon; and against nothing but halving, 200
// times over, which has no stop to be wrong about. The model solves to 1e-14 in time, so its value is off by about
// slope × 1e-14: within 1e-12 on the presets and on curves of ordinary slope; the last test holds the whole legal range
// to that slope-scaled bound.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cubicAt, parameterAt } from './bezier.ts';
import { bezier, easeAt, PRESETS, bezierOf } from './index.ts';

class UnitBezier {
  ax: number;
  bx: number;
  cx: number;
  ay: number;
  by: number;
  cy: number;
  constructor(p1x: number, p1y: number, p2x: number, p2y: number) {
    this.cx = 3 * p1x;
    this.bx = 3 * (p2x - p1x) - this.cx;
    this.ax = 1 - this.cx - this.bx;
    this.cy = 3 * p1y;
    this.by = 3 * (p2y - p1y) - this.cy;
    this.ay = 1 - this.cy - this.by;
  }
  sampleCurveX(t: number): number {
    return ((this.ax * t + this.bx) * t + this.cx) * t;
  }
  sampleCurveY(t: number): number {
    return ((this.ay * t + this.by) * t + this.cy) * t;
  }
  sampleCurveDerivativeX(t: number): number {
    return (3 * this.ax * t + 2 * this.bx) * t + this.cx;
  }
  solveCurveX(x: number, epsilon: number): number {
    let t2 = x;
    for (let i = 0; i < 8; i++) {
      const x2 = this.sampleCurveX(t2) - x;
      if (Math.abs(x2) < epsilon) return t2;
      const d2 = this.sampleCurveDerivativeX(t2);
      if (Math.abs(d2) < 1e-6) break;
      t2 = t2 - x2 / d2;
    }
    let t0 = 0;
    let t1 = 1;
    t2 = x;
    if (t2 < t0) return t0;
    if (t2 > t1) return t1;
    while (t0 < t1) {
      const x2 = this.sampleCurveX(t2);
      if (Math.abs(x2 - x) < epsilon) return t2;
      if (x > x2) t0 = t2;
      else t1 = t2;
      t2 = (t1 - t0) * 0.5 + t0;
      if (t1 - t0 < 1e-15) break;
    }
    return t2;
  }
  solve(x: number, epsilon: number): number {
    return this.sampleCurveY(this.solveCurveX(x, epsilon));
  }
}

/** The parameter found by halving alone, 200 times over: long before that its two ends are neighbouring numbers. */
function halved(x1: number, x2: number, p: number): number {
  let lo = 0;
  let hi = 1;
  for (let n = 0; n < 200; n++) {
    const t = (lo + hi) / 2;
    if (cubicAt(x1, x2, t) < p) lo = t;
    else hi = t;
  }
  return hi;
}

/** The most a curve is off by that halving, at `count` moments. */
function offHalved(handles: readonly [number, number, number, number], count: number): number {
  const [x1, y1, x2, y2] = handles;
  const ours = bezier(x1, y1, x2, y2);
  let worst = 0;
  for (let i = 1; i < count; i++) worst = Math.max(worst, Math.abs(ours(i / count) - cubicAt(y1, y2, halved(x1, x2, i / count))));
  return worst;
}

// A small generator of its own, so every run reads the same curves.
function generator(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

function compare(handles: readonly [number, number, number, number]): number {
  const ours = bezier(...handles);
  const theirs = new UnitBezier(...handles);
  let worst = 0;
  for (let i = 1; i < 1000; i++) {
    const p = i / 1000;
    worst = Math.max(worst, Math.abs(ours(p) - theirs.solve(p, 1e-14)));
  }
  return worst;
}

const curves = PRESETS.map((p) => bezierOf(p.ease)).filter((b) => b !== null && !(b[0] === 0 && b[1] === 0 && b[2] === 1 && b[3] === 1));

test('the presets’ cubic-beziers and the words agree with UnitBezier within 1e-12 at 1,001 points', () => {
  assert.equal(curves.length, 40);
  for (const b of curves) assert.ok(compare(b!) <= 1e-12, `${b!.join(', ')}: ${compare(b!)}`);
});

test('against a halving of 200 steps: within 1e-12 on the presets and the words, within 1e-9 on a steep curve', () => {
  for (const b of curves) assert.ok(offHalved(b!, 1000) <= 1e-12, `${b!.join(', ')}: ${offHalved(b!, 1000)}`);
  const steep = offHalved([0.99, 0, 0.01, 1], 10_000);
  assert.ok(steep <= 1e-9, String(steep));
});

test('round the middle of a curve that stands upright there the value is still the curve’s', () => {
  // Newton's steps cannot go on here: its first guess is where the curve has no slope.
  const steep = [1, 0, 0, 1] as const;
  const ours = bezier(...steep);
  for (let i = -200; i <= 200; i++) {
    const p = 0.5 + i * 1e-6;
    const off = Math.abs(ours(p) - cubicAt(steep[1], steep[3], halved(steep[0], steep[2], p)));
    assert.ok(off <= 2e-5, `at ${p}: ${off}`);
  }
});

test('a curve reads the same as a cubic-bezier and as a stretch of curve(…)', () => {
  const random = generator(31);
  let worst = 0;
  for (let n = 0; n < 1000; n++) {
    const handles = [random(), random() * 8 - 4, random(), random() * 8 - 4].map((v) => v.toFixed(4)).join(', ');
    for (let i = 0; i <= 100; i++) worst = Math.max(worst, Math.abs(easeAt(`cubic-bezier(${handles})`, i / 100) - easeAt(`curve(${handles})`, i / 100)));
  }
  assert.ok(worst <= 1e-14, `worst ${worst}`);
});

test('1,000 random curves agree with UnitBezier within 1e-12 at 1,001 points', () => {
  const random = generator(2026);
  let worst = 0;
  for (let n = 0; n < 1000; n++) {
    const b = [random(), random() * 3 - 1, random(), random() * 3 - 1] as const;
    worst = Math.max(worst, compare(b));
  }
  assert.ok(worst <= 1e-12, `worst ${worst}`);
});

test('ends are exact and the curve is read through easeAt the same', () => {
  const f = bezier(0.16, 1, 0.3, 1);
  assert.equal(f(0), 0);
  assert.equal(f(1), 1);
  assert.equal(f(-3), 0);
  assert.equal(f(7), 1);
  assert.equal(f(Number.NaN), 0);
  for (let i = 0; i <= 100; i++) assert.equal(easeAt('cubic-bezier(0.16, 1, 0.3, 1)', i / 100), f(i / 100));
});

test('the full legal range: y from −4 to 4, x at and near 0 and 1, solved to 1e-14 in time', () => {
  const xs = [0, 1e-4, 0.001, 0.01, 0.5, 0.99, 0.999, 1];
  const ys = [-4, -1, 0, 1, 4];
  let worstTime = 0;
  let worstValue = 0;
  for (const x1 of xs)
    for (const y1 of ys)
      for (const x2 of xs)
        for (const y2 of ys) {
          const ours = bezier(x1, y1, x2, y2);
          const theirs = new UnitBezier(x1, y1, x2, y2);
          for (let i = 1; i < 1000; i++) {
            const p = i / 1000;
            // In time: the parameter found puts x within 1e-14 of p.
            worstTime = Math.max(worstTime, Math.abs(cubicAt(x1, x2, parameterAt(x1, x2, p)) - p));
            // In value: within the slope times that, against UnitBezier solved tightly.
            const t = theirs.solveCurveX(p, 1e-14);
            const dx = theirs.sampleCurveDerivativeX(t);
            const dy = (3 * theirs.ay * t + 2 * theirs.by) * t + theirs.cy;
            const slope = Math.abs(dx) > 1e-9 ? Math.abs(dy / dx) : Infinity;
            const off = Math.abs(ours(p) - theirs.solve(p, 1e-14));
            if (Number.isFinite(slope)) assert.ok(off <= 2e-14 * slope + 1e-12, `${x1}, ${y1}, ${x2}, ${y2} at ${p}: ${off}, slope ${slope}`);
            worstValue = Math.max(worstValue, off);
          }
          assert.equal(ours(0), 0);
          assert.equal(ours(1), 1);
        }
  assert.ok(worstTime < 2e-14, String(worstTime));
  assert.ok(worstValue < 2e-11, String(worstValue));
});
