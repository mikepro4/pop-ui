// cubic-bezier against an independent port of WebKit's UnitBezier (Source/WebCore/platform/graphics/UnitBezier.h):
// the solver browsers have used for CSS timing functions, here with a tight epsilon as the reference.
import assert from 'node:assert/strict';
import { test } from 'node:test';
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
    worst = Math.max(worst, Math.abs(ours(p) - theirs.solve(p, 1e-12)));
  }
  return worst;
}

test('the presets’ cubic-beziers and the words agree with UnitBezier within 1e-7 at 1,001 points', () => {
  const curves = PRESETS.map((p) => bezierOf(p.ease)).filter((b) => b !== null && !(b[0] === 0 && b[1] === 0 && b[2] === 1 && b[3] === 1));
  assert.equal(curves.length, 40);
  for (const b of curves) assert.ok(compare(b!) <= 1e-7, `${b!.join(', ')}: ${compare(b!)}`);
});

test('1,000 random curves agree with UnitBezier within 1e-7 at 1,001 points', () => {
  const random = generator(2026);
  let worst = 0;
  for (let n = 0; n < 1000; n++) {
    const b = [random(), random() * 3 - 1, random(), random() * 3 - 1] as const;
    worst = Math.max(worst, compare(b));
  }
  assert.ok(worst <= 1e-7, `worst ${worst}`);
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
