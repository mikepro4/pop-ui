// The drawing of an easing, without a DOM: every preset's path against the model, the room kept for a spring's
// overshoot, steps as treads, a cut upright, the stroke laid out in the box's own pixels.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { easeAt } from '../time/ease.ts';
import { PRESETS } from '../time/presets.ts';
import { GLYPH_ROOM, extentOf, glyphLayout, jumpsOf, readerOf, runFrames } from './ease-draw.ts';
import { bendStart, bent, nearestFeel, stepped } from './ease-bend.ts';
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

test('the bend’s measures: 60 px of balance and 80 px of strength to their ends, a fade of 24 px at least, a felt length a tenth longer for 6 px', () => {
  // From a curve made from a feel: 40 px up blends its handles 40 ÷ (0.8 × 80) of the way to the feel half a strength on.
  const base = spell(feel(0, 0.2));
  const start = bendStart(read, base);
  assert.ok(start.kind === 'curve');
  const h = bezierOf(base)!;
  const check = (dx: number, dy: number, k: number, label: string) => {
    const got = bezierOf(bent(start, dx, dy))!;
    const want = feel(Math.max(-1, Math.min(1, start.balance + dx / 60)), Math.max(0, Math.min(1, start.strength - dy / 80)));
    for (let i = 0; i < 4; i++) assert.ok(Math.abs(got[i]! - (h[i]! + (want[i]! - h[i]!) * k)) <= 1e-4, `${label}: handle ${i}`);
  };
  check(0, -40, 40 / ((1 - start.strength) * 80), 'up 40');
  check(30, 0, 30 / ((1 - start.balance) * 60), 'right 30');
  check(-12, 0, 12 / ((1 + start.balance) * 60), 'left 12');
  // Near an end the fade still takes 24 px: from strength 0.9, 4 px up is a sixth of the way.
  const near = bendStart(read, spell(feel(0, 0.9)));
  assert.ok(near.kind === 'curve' && near.strength > 0.85);
  const hn = bezierOf(spell(feel(0, 0.9)))!;
  const four = bezierOf(bent(near, 0, -4))!;
  const wantN = feel(near.balance, Math.min(1, near.strength + 4 / 80));
  for (let i = 0; i < 4; i++) assert.ok(Math.abs(four[i]! - (hn[i]! + (wantN[i]! - hn[i]!) * (4 / 24))) <= 1e-4, `near the end: handle ${i}`);
  const spring = bendStart(read, 'spring(0.6, 0.3)');
  assert.ok(spring.kind === 'spring');
  const longer = springOf(bent(spring, 6, 0))!;
  assert.ok(Math.abs(feltOf(longer) / spring.felt - 1.1) < 2e-3, `${feltOf(longer) / spring.felt}`);
  const bouncier = springOf(bent(spring, 0, -8))!;
  assert.ok(Math.abs(bouncier.bounce - 0.4) < 1e-9, `${bouncier.bounce}`);
});

test('a long bend never dips or overshoots: every curve without either, bent along eight ways to the ends at ten points of travel', () => {
  const extent = (e: string): [number, number] => {
    let lo = 0;
    let hi = 1;
    for (let i = 0; i <= 500; i++) {
      const v = easeAt(e, i / 500);
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }
    return [lo, hi];
  };
  const plain = PRESETS.filter((p) => kindOf(p.ease) === 'curve' && extent(p.ease)[0] >= 0 && extent(p.ease)[1] <= 1);
  assert.ok(plain.length > 25);
  for (const preset of plain) {
    const start = bendStart(read, preset.ease);
    assert.ok(start.kind === 'curve');
    for (const [dx, dy] of [[-120, 0], [120, 0], [0, 80], [0, -80], [-120, 80], [120, 80], [-120, -80], [120, -80]] as const) {
      for (let i = 1; i <= 10; i++) {
        const e = bent(start, (dx * i) / 10, (dy * i) / 10);
        const [lo, hi] = extent(e);
        assert.ok(lo >= -0.005 && hi <= 1.005, `${preset.id} ${dx},${dy} at ${i}/10: ${e} reaches [${lo}, ${hi}]`);
      }
      // The far end is the feel's own curve.
      const end = bent(start, dx * 2, dy * 2);
      assert.equal(end, spell(feel(Math.max(-1, Math.min(1, start.balance + (dx * 2) / 60)), Math.max(0, Math.min(1, start.strength - (dy * 2) / 80)))), `${preset.id} ${dx},${dy}: the end`);
    }
    // Coming back within one gesture gives the curve itself.
    assert.equal(bezierOf(bent(start, 0, 0))!.join(), bezierOf(preset.ease)!.join(), `${preset.id}: back at the start`);
  }
});

test('the bend moves smoothly: between neighbouring pixels of travel no handle moves more than 0.06', () => {
  for (const preset of PRESETS.filter((p) => kindOf(p.ease) === 'curve')) {
    const start = bendStart(read, preset.ease);
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, 1], [0, -1], [1, -1], [-1, 1]] as const) {
      let prev = bezierOf(bent(start, 0, 0))!;
      for (let i = 1; i <= 140; i++) {
        const next = bezierOf(bent(start, dx * i, dy * i))!;
        const most = Math.max(...next.map((v, j) => Math.abs(v - prev[j]!)));
        assert.ok(most <= 0.06, `${preset.id} ${dx},${dy} at ${i} px: ${most}`);
        prev = next;
      }
    }
  }
});

test('the nearest feel by the curve’s shape: a curve made from a feel is found again, reading the curve at most 12 times', () => {
  for (const [b, s] of [[0, 0.5], [0.7, 0.9], [-0.4, 0.3], [1, 1]] as const) {
    const f = nearestFeel(read, spell(feel(b, s)));
    assert.ok(Math.abs(f.balance - b) < 0.02 && Math.abs(f.strength - s) < 0.02, `${b} ${s}: ${f.balance} ${f.strength}`);
  }
  // Its work is bounded by what it does, not by a clock: however the search goes, the curve asked about is read no
  // more than once at each of the twelve shares it is compared at (a ceiling, not a count the search must keep), for
  // every preset, and what it finds still fits.
  for (const preset of PRESETS) {
    let reads = 0;
    nearestFeel((ease, p) => ((reads += 1), read(ease, p)), preset.ease);
    assert.ok(reads <= 12, `${preset.id}: ${reads} reads`);
  }
});

test('each of the 58 fits is at least as near as any feel of a grid of 21 balances by 11 strengths', () => {
  const shares = Array.from({ length: 12 }, (_, i) => (i + 0.5) / 12);
  const miss = (ease: string, b: number, s: number) => {
    const curve = spell(feel(b, s));
    return shares.reduce((sum, p) => sum + (easeAt(curve, p) - easeAt(ease, p)) ** 2, 0);
  };
  for (const preset of PRESETS) {
    if (kindOf(preset.ease) === 'spring') continue;
    const f = nearestFeel(read, preset.ease);
    const found = miss(preset.ease, f.balance, f.strength);
    for (let i = 0; i <= 20; i++)
      for (let j = 0; j <= 10; j++) assert.ok(found <= miss(preset.ease, -1 + i / 10, j / 10) + 1e-6, `${preset.id}: the grid's ${-1 + i / 10}, ${j / 10} is nearer`);
  }
});

/** How far a curve goes past each of its ends: below 0 and above 1, read at 1,000 moments. */
function pastEnds(e: string): { below: number; above: number } {
  let lo = 0;
  let hi = 1;
  for (let i = 0; i <= 1000; i++) {
    const v = easeAt(e, i / 1000);
    lo = Math.min(lo, v);
    hi = Math.max(hi, v);
  }
  return { below: -lo, above: hi - 1 };
}

const pastGroup = PRESETS.filter((p) => p.group === 'past');

test('a bend keeps a curve’s own way past its ends: up makes more of it at each end (or holds), down less, to none at strength 0', () => {
  assert.equal(pastGroup.length, 7);
  for (const preset of pastGroup) {
    const start = bendStart(read, preset.ease);
    assert.ok(start.kind === 'curve' && start.past !== null, `${preset.id}: has a part past its ends`);
    const own = pastEnds(preset.ease);
    // Up: at each end never less than the curve's own, and never less than a pixel before; more in all by 24 px.
    let prev = own;
    for (let dy = -4; dy >= -160; dy -= 4) {
      const now = pastEnds(bent(start, 0, dy));
      for (const end of ['below', 'above'] as const) {
        assert.ok(now[end] >= own[end] - 1e-4, `${preset.id} up ${-dy}: ${end} ${now[end]} under its own ${own[end]}`);
        assert.ok(now[end] >= prev[end] - 1e-4, `${preset.id} up ${-dy}: ${end} ${now[end]} fell from ${prev[end]}`);
      }
      prev = now;
    }
    const up24 = pastEnds(bent(start, 0, -24));
    assert.ok(up24.below + up24.above > own.below + own.above + 0.01, `${preset.id}: up 24 px makes more of it (${up24.below + up24.above} from ${own.below + own.above})`);
    // Down: never more than a pixel before, and none where the strength reaches 0.
    prev = own;
    for (let dy = 4; dy <= 80 * start.strength; dy += 4) {
      const now = pastEnds(bent(start, 0, dy));
      for (const end of ['below', 'above'] as const) assert.ok(now[end] <= prev[end] + 1e-4, `${preset.id} down ${dy}: ${end} ${now[end]} grew from ${prev[end]}`);
      prev = now;
    }
    const down = pastEnds(bent(start, 0, 80 * start.strength + 1));
    assert.ok(down.below <= 1e-4 && down.above <= 1e-4, `${preset.id}: at strength 0 nothing past its ends`);
  }
  // The fault this mends: Out, back lost its 0.080 past its end within 24 px of a bend up.
  const back = bendStart(read, 'cubic-bezier(0.34, 1.5, 0.64, 1)');
  assert.ok(pastEnds(bent(back, 0, -24)).above > 0.1);
});

test('a bend up stops when a handle stands 1.5 past its end, or where it stood when that was farther', () => {
  const start = bendStart(read, 'cubic-bezier(0.34, 1.96, 0.64, 1)');
  const far = bezierOf(bent(start, 0, -2000))!;
  assert.equal(far[1], 2.5);
  const beyond = bendStart(read, 'cubic-bezier(0.3, 3, 0.6, 1)');
  assert.ok(beyond.kind === 'curve' && beyond.past !== null);
  assert.equal(bezierOf(bent(beyond, 0, -2000))![1], 3);
  const under = bendStart(read, 'cubic-bezier(0.36, 0, 0.66, -0.5)');
  assert.equal(bezierOf(bent(under, 0, -2000))![3], -1.5);
});

test('with no travel and coming back within one gesture a curve past its ends is exactly itself; its bend never lurches', () => {
  for (const preset of pastGroup) {
    const start = bendStart(read, preset.ease);
    assert.equal(bezierOf(bent(start, 0, 0))!.join(), bezierOf(preset.ease)!.join(), `${preset.id}: no travel`);
    // There and back: the same travel gives the same curve, whatever came between.
    const there = bent(start, 37, -51);
    bent(start, -80, 90);
    assert.equal(bent(start, 37, -51), there);
    // The eased value moves at most about 0.03 a pixel along each axis in the first 24 px, and diagonally no more
    // than a curve that never goes past its ends already does (0.051).
    for (const [dx, dy, most] of [[-1, 0, 0.033], [1, 0, 0.033], [0, 1, 0.033], [0, -1, 0.033], [1, -1, 0.05], [-1, 1, 0.05], [1, 1, 0.05], [-1, -1, 0.05]] as const) {
      let prev = preset.ease;
      for (let i = 1; i <= 24; i++) {
        const next = bent(start, dx * i, dy * i);
        let moved = 0;
        for (let j = 0; j <= 200; j++) moved = Math.max(moved, Math.abs(easeAt(next, j / 200) - easeAt(prev, j / 200)));
        assert.ok(moved <= most, `${preset.id} ${dx},${dy} at ${i} px: ${moved.toFixed(4)}`);
        prev = next;
      }
    }
  }
});

test('a handle past its end that the curve never follows is not a way past it: such a curve bends as a plain one', () => {
  const ease = 'cubic-bezier(0.3, 1.2, 0.7, 0.4)';
  const own = pastEnds(ease);
  assert.ok(own.above <= 0 && own.below <= 0, 'it stays inside 0 to 1');
  const start = bendStart(read, ease);
  assert.ok(start.kind === 'curve' && start.past === null);
  for (const dy of [-24, -80, -160]) {
    const e = pastEnds(bent(start, 0, dy));
    assert.ok(e.above <= 0.005 && e.below <= 0.005, `up ${-dy}: ${e.above}`);
  }
});

test('the keys step the same way: ↑ makes more of a curve’s way past its ends, ↓ less; a plain curve steps to the feel', () => {
  for (const preset of pastGroup) {
    const own = pastEnds(preset.ease);
    const up = pastEnds(stepped(read, preset.ease, 'ArrowUp'));
    const down = pastEnds(stepped(read, preset.ease, 'ArrowDown'));
    assert.ok(up.below + up.above > own.below + own.above, `${preset.id} ↑: ${up.below + up.above}`);
    assert.ok(down.below + down.above < own.below + own.above, `${preset.id} ↓: ${down.below + down.above}`);
    for (const end of ['below', 'above'] as const) {
      assert.ok(up[end] >= own[end] - 1e-4, `${preset.id} ↑ ${end}`);
      assert.ok(down[end] <= own[end] + 1e-4, `${preset.id} ↓ ${end}`);
    }
    // Six presses up keep growing it; sideways keys keep it a curve that goes past an end.
    let e = preset.ease;
    let last = own.below + own.above;
    for (let i = 0; i < 6; i++) {
      e = stepped(read, e, 'ArrowUp');
      const now = pastEnds(e);
      assert.ok(now.below + now.above > last, `${preset.id}: press ${i + 1} up`);
      last = now.below + now.above;
    }
  }
  const plain = spell(feel(0.3, 0.5));
  const start = bendStart(read, plain);
  assert.ok(start.kind === 'curve');
  assert.equal(stepped(read, plain, 'ArrowUp'), spell(feel(start.balance, start.strength + 0.05)));
});
