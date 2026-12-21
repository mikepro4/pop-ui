// The drawing of an easing, without a DOM: every preset's path against the model, the room kept for a spring's
// overshoot, steps as treads, a cut upright, the stroke laid out in the box's own pixels.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { easeAt } from '../time/ease.ts';
import { PRESETS } from '../time/presets.ts';
import { GLYPH_ROOM, extentOf, glyphLayout, jumpsOf, readerOf, runFrames } from './ease-draw.ts';
import { bendStart, bent, nearestFeel } from './ease-bend.ts';
import { feel } from '../time/feel.ts';
import { feltOf } from '../time/felt.ts';
import { springOf } from '../time/spring.ts';
import { bezierOf, kindOf, spell } from '../time/ease.ts';

const read = readerOf();

test('for each of the 58 presets, the path’s points lie within 0.5 px of easeAt at every 1.5 px', () => {
  assert.equal(PRESETS.length, 58);
  for (const preset of PRESETS) {
    const w = 36;
    const h = 22;
    const g = glyphLayout(read, preset.ease, w, h);
    const span = w - 2 * GLYPH_ROOM;
    const y = (v: number) => h - GLYPH_ROOM - ((v - g.low) / (g.high - g.low)) * (h - 2 * GLYPH_ROOM);
    const jumps = jumpsOf(preset.ease);
    for (const [px, py] of g.points) {
      const p = (px - GLYPH_ROOM) / span;
      // A point at a jump is either side of it.
      const at = jumps.some((j) => Math.abs(j - p) < 1e-9) ? [y(easeAt(preset.ease, p - 1e-9)), y(easeAt(preset.ease, p))] : [y(easeAt(preset.ease, p))];
      assert.ok(at.some((v) => Math.abs(v - py) <= 0.5), `${preset.id} at ${p}: ${py} not near ${at.join(' or ')}`);
    }
    // Read at least every 1.5 px.
    const xs = g.points.map((pt) => pt[0]);
    for (let i = 1; i < xs.length; i++) assert.ok(xs[i]! - xs[i - 1]! <= 1.5 + 1e-9, `${preset.id}: a gap of ${xs[i]! - xs[i - 1]!}`);
  }
});

test('a spring with overshoot stays inside its box; steps(4) draws four treads; a cut is upright', () => {
  const spring = glyphLayout(read, 'spring(1.2, 0.6)', 36, 22);
  for (const [x, y] of spring.points) {
    assert.ok(x >= GLYPH_ROOM - 1e-9 && x <= 36 - GLYPH_ROOM + 1e-9);
    assert.ok(y >= GLYPH_ROOM - 1e-9 && y <= 22 - GLYPH_ROOM + 1e-9, `y ${y}`);
  }
  assert.ok(spring.high > 1.08, 'room above 1 for the overshoot');
  const steps = glyphLayout(read, 'steps(4)', 36, 22);
  const heights = new Set(steps.points.map((p) => Math.round(p[1] * 1000)));
  assert.equal(heights.size, 5, 'four treads and the start');
  const upright = steps.points.filter((p, i) => i > 0 && p[0] === steps.points[i - 1]![0]);
  assert.equal(upright.length, 4, 'four upright jumps');
  const cut = PRESETS.find((p) => p.id === 'cut-through')!;
  const c = glyphLayout(read, cut.ease, 36, 22);
  assert.ok(c.points.some((p, i) => i > 0 && p[0] === c.points[i - 1]![0] && Math.abs(p[1] - c.points[i - 1]![1]) > 1), 'the cut drawn upright');
  const hold = glyphLayout(read, 'hold', 36, 22);
  const last = hold.points.at(-1)!;
  const before = hold.points.at(-2)!;
  assert.equal(last[0], before[0], 'hold ends upright');
});

test('resized from 36 × 22 to 128 × 56 the path is laid out in the box’s own pixels (the stroke never scales)', () => {
  const small = glyphLayout(read, 'out', 36, 22);
  const big = glyphLayout(read, 'out', 128, 56);
  assert.ok(Math.max(...big.points.map((p) => p[0])) <= 128 - GLYPH_ROOM + 1e-9);
  assert.ok(big.points.length > small.points.length * 3, 'read more often in the bigger box');
});

test('the dot’s frames: 80% moving, then resting at the end, offsets never going back', () => {
  const g = glyphLayout(read, 'steps(4)', 36, 22);
  const frames = runFrames(g.points, 2.5);
  assert.equal(frames.at(-1)!.offset, 1);
  assert.equal(frames.at(-2)!.offset, 0.8);
  for (let i = 1; i < frames.length; i++) assert.ok((frames[i]!.offset as number) >= (frames[i - 1]!.offset as number));
});

/** The most a drawing's chords stray from the curve, in pixels, read at the quarters of each chord. */
function stray(ease: string, w: number, h: number): number {
  const g = glyphLayout(read, ease, w, h);
  const y = (v: number) => h - GLYPH_ROOM - ((v - g.low) / (g.high - g.low)) * (h - 2 * GLYPH_ROOM);
  let most = 0;
  for (let i = 1; i < g.points.length; i++) {
    const [x0, y0] = g.points[i - 1]!;
    const [x1, y1] = g.points[i]!;
    if (x1 === x0) continue;
    for (const k of [0.25, 0.5, 0.75]) {
      const x = x0 + (x1 - x0) * k;
      most = Math.max(most, Math.abs(y0 + (y1 - y0) * k - y(easeAt(ease, (x - GLYPH_ROOM) / (w - 2 * GLYPH_ROOM)))));
    }
  }
  return most;
}

test('the bounciest springs the model allows are drawn within 0.5 px of easeAt between their reads, at 36 by 22', () => {
  for (const ease of ['spring(0.6, 0.9)', 'spring(10, 0.9)', 'spring(1.2, 0.6)', 'spring(0.05, 0.9)']) {
    const most = stray(ease, 36, 22);
    assert.ok(most <= 0.5, `${ease}: ${most.toFixed(3)} px`);
  }
});

test('the room kept: from the least of −0.08 and the lowest less 0.06 to the most of 1.08 and the highest plus 0.06', () => {
  const [lo, hi] = extentOf(read, 'cubic-bezier(0.34, 1.96, 0.64, 1)');
  const g = glyphLayout(read, 'cubic-bezier(0.34, 1.96, 0.64, 1)', 36, 22);
  assert.ok(hi > 1.02);
  assert.ok(Math.abs(g.high - (hi + 0.06)) < 1e-12, `${g.high} vs ${hi + 0.06}`);
  assert.equal(g.low, Math.min(-0.08, lo - 0.06));
  const plain = glyphLayout(read, 'out', 36, 22);
  assert.equal(plain.high, 1.08);
  assert.equal(plain.low, -0.08);
});

test('a model of one’s own that reads NaN or Infinity: nothing but numbers is written', () => {
  for (const bad of [NaN, Infinity, -Infinity]) {
    const model = (_e: string, p: number) => (p > 0.5 ? bad : p);
    const g = glyphLayout(model, 'linear', 36, 22);
    assert.ok(!/NaN|Infinity/.test(g.d), g.d.slice(0, 80));
    assert.ok(g.points.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y)));
  }
});

test('a bend starts where the curve is: with no travel every curve, line and spring of the 58 is as it was (within 1e-6)', () => {
  const gap = (a: string, b: string) => {
    let most = 0;
    for (let i = 0; i <= 400; i++) most = Math.max(most, Math.abs(easeAt(a, i / 400) - easeAt(b, i / 400)));
    return most;
  };
  for (const preset of PRESETS) {
    const kind = kindOf(preset.ease);
    if (kind !== 'curve' && kind !== 'linear' && kind !== 'spring') continue;
    const start = bendStart(read, preset.ease);
    assert.ok(gap(bent(start, 0, 0), preset.ease) <= 1e-6, `${preset.id}: ${gap(bent(start, 0, 0), preset.ease)}`);
  }
});

test('the bend’s measures: 60 px of balance, 80 px of strength, a felt length a tenth longer for 6 px', () => {
  // From a curve that is exactly a feel, 40 px up is half the strength more.
  const base = spell(feel(0, 0.2));
  const start = bendStart(read, base);
  assert.ok(start.kind === 'curve');
  const up = bezierOf(bent(start, 0, -40))!;
  const want = feel(start.balance, start.strength + 0.5);
  const from = feel(start.balance, start.strength);
  const h = bezierOf(base)!;
  for (let i = 0; i < 4; i++) assert.ok(Math.abs(up[i]! - (h[i]! + want[i]! - from[i]!)) <= 1e-4, `handle ${i}`);
  const right = bezierOf(bent(start, 30, 0))!;
  const wantR = feel(start.balance + 0.5, start.strength);
  for (let i = 0; i < 4; i++) assert.ok(Math.abs(right[i]! - (h[i]! + wantR[i]! - from[i]!)) <= 1e-4, `handle ${i} sideways`);
  const spring = bendStart(read, 'spring(0.6, 0.3)');
  assert.ok(spring.kind === 'spring');
  const longer = springOf(bent(spring, 6, 0))!;
  assert.ok(Math.abs(feltOf(longer) / spring.felt - 1.1) < 2e-3, `${feltOf(longer) / spring.felt}`);
  const bouncier = springOf(bent(spring, 0, -8))!;
  assert.ok(Math.abs(bouncier.bounce - 0.4) < 1e-9, `${bouncier.bounce}`);
});

test('the nearest feel by the curve’s shape: a curve made from a feel is found again, in under a millisecond', () => {
  for (const [b, s] of [[0, 0.5], [0.7, 0.9], [-0.4, 0.3], [1, 1]] as const) {
    const f = nearestFeel(read, spell(feel(b, s)));
    assert.ok(Math.abs(f.balance - b) < 0.02 && Math.abs(f.strength - s) < 0.02, `${b} ${s}: ${f.balance} ${f.strength}`);
  }
  const t = performance.now();
  for (let i = 0; i < 100; i++) nearestFeel(read, PRESETS[i % PRESETS.length]!.ease);
  assert.ok((performance.now() - t) / 100 < 1, 'under a millisecond each');
});
