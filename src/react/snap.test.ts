// What snaps to what, as a table: every kind that can hold a moment and their order of strength, how near, what wins
// at the same distance, what never holds, the keys that let go, the frame everything else lands on, and the guide. The
// timeline's own rule as it stood before this one is kept here too, so that nothing it did right has changed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { snap, SNAP_ORDER, SNAP_PX, type Dragged, type SnapKind, type SnapRules, type SnapTarget } from './snap.ts';
import { onFrame } from './timeline-math.ts';

/** The rates a piece is made in, the fractional ones with it. */
const RATES = [23.976, 24, 25, 29.97, 30, 50, 59.94, 60, 120];
const HOLD = SNAP_ORDER.filter((kind): kind is SnapTarget['kind'] => kind !== 'frame');
const target = (kind: SnapTarget['kind'], t: number, id?: string): SnapTarget => (id === undefined ? { kind, t } : { kind, t, id });

test('the table: 100 px a second and 50 frames, so a frame is 2 px and 0.01 s is a pixel', () => {
  const near: SnapTarget[] = [target('playhead', 1), target('marker', 2, 'm1'), target('work-area', 3, 'area'), target('key', 4, 'k1'), target('edge', 5, 'b1'), target('cut', 6, 'c1'), target('end', 0), target('end', 9), target('beat', 7.013), target('key', 8, 'k2'), target('beat', 8.032)];
  const table: readonly [what: Dragged, says: string, to: number, rules: Partial<SnapRules>, lands: number, kind: SnapKind][] = [
    // Each kind holds what is dragged to it.
    ['key', 'a key 5 px from the playhead lands on it', 1.05, {}, 1, 'playhead'],
    ['key', 'a key near a marker', 2.05, {}, 2, 'marker'],
    ['key', 'a key near an end of the work area', 2.95, {}, 3, 'work-area'],
    ['key', 'a key near another key', 4.04, {}, 4, 'key'],
    ['key', 'a key near a bar’s end', 4.96, {}, 5, 'edge'],
    ['key', 'a key near a cut', 6.06, {}, 6, 'cut'],
    ['key', 'a key near the start of the scene', 0.03, {}, 0, 'end'],
    ['key', 'a key near the end of the scene', 8.95, {}, 9, 'end'],
    ['key', 'a key near a beat lands on the beat’s frame, not between two', 7.05, {}, 7.02, 'beat'],
    ['bar', 'a bar near a marker', 2.05, {}, 2, 'marker'],
    ['marker', 'a marker near a key', 4.04, {}, 4, 'key'],
    ['work-area', 'an end of the work area near a beat', 6.98, {}, 7.02, 'beat'],
    ['cut', 'a cut near a marker', 1.95, {}, 2, 'marker'],
    // How near: 6 px, and no farther.
    ['key', '6 px away holds', 4.06, {}, 4, 'key'],
    ['key', '7 px away is free, on its frame', 4.072, {}, 4.08, 'frame'],
    ['key', 'a reach of its own', 4.07, { reach: 8 }, 4, 'key'],
    // Of two in reach, the nearer, whatever its strength.
    ['marker', 'a beat 1 px away before a key 2 px away', 8.02, {}, 8.04, 'beat'],
    // Never itself, nor what moves with it.
    ['key', 'never the key that is dragged', 4.04, { moving: new Set(['k1']) }, 4.04, 'frame'],
    ['bar', 'never a key the bar carries', 3.97, { moving: new Set(['b7', 'k1']) }, 3.98, 'frame'],
    ['marker', 'never the marker’s own moment', 2.02, { moving: new Set(['m1']) }, 2.02, 'frame'],
    ['work-area', 'never the span’s own other end', 3.02, { moving: new Set(['area']) }, 3.02, 'frame'],
    // The keys held, and the button.
    ['key', '⌃ lets go, on its frame', 1.056, { keys: { ctrlKey: true } }, 1.06, 'frame'],
    ['key', 'snapping off, on its frame', 1.056, { on: false }, 1.06, 'frame'],
    ['key', '⇧ holds to the playhead', 1.05, { keys: { shiftKey: true } }, 1, 'playhead'],
    ['key', '⇧ holds to nothing else', 4.04, { keys: { shiftKey: true } }, 4.04, 'frame'],
    ['marker', '⇧ and ⌃ together let go', 1.056, { keys: { shiftKey: true, ctrlKey: true } }, 1.06, 'frame'],
    // The playhead: to what is marked and to the beat, and to nothing it merely runs over.
    ['playhead', 'a scrub holds to a marker', 2.05, {}, 2, 'marker'],
    ['playhead', 'a scrub holds to an end of the work area', 2.95, {}, 3, 'work-area'],
    ['playhead', 'a scrub holds to a cut', 6.04, {}, 6, 'cut'],
    ['playhead', 'a scrub holds to a beat', 7.03, {}, 7.02, 'beat'],
    ['playhead', 'a scrub runs over a key', 4.04, {}, 4.04, 'frame'],
    ['playhead', 'a scrub runs over a bar’s end', 4.98, {}, 4.98, 'frame'],
    ['playhead', 'a scrub is not held short of the end', 8.96, {}, 8.96, 'frame'],
    ['playhead', 'a scrub never holds to itself', 1.02, {}, 1.02, 'frame'],
    ['playhead', '⌃ lets a scrub go', 2.056, { keys: { ctrlKey: true } }, 2.06, 'frame'],
  ];
  for (const [what, says, to, rules, lands, kind] of table) {
    const got = snap(to, near, { pps: 100, fps: 50, what, ...rules });
    assert.ok(Math.abs(got.t - lands) < 1e-9, `${says}: ${got.t}, not ${lands}`);
    assert.equal(got.kind, kind, says);
    // Shown: the guide runs through where it is held, and there is none on a plain frame.
    assert.equal(got.guide, kind === 'frame' ? null : got.t, `${says}: the guide`);
  }
});

test('the order of strength: of two at one moment the earlier in the order holds, whichever is given first', () => {
  assert.deepEqual([...SNAP_ORDER], ['playhead', 'marker', 'work-area', 'key', 'edge', 'cut', 'end', 'beat', 'frame']);
  for (const [i, strong] of HOLD.entries())
    for (const weak of HOLD.slice(i + 1)) {
      const both = [target(strong, 3), target(weak, 3)];
      const rules = { pps: 100, fps: 50 };
      assert.equal(snap(3.02, both, rules).kind, strong, `${strong} before ${weak}`);
      assert.equal(snap(3.02, [...both].reverse(), rules).kind, strong, `${strong} before ${weak}, given last`);
      // As near on the two sides of it.
      assert.equal(snap(3.02, [target(weak, 3), target(strong, 3.04)], rules).kind, strong, `${strong} on one side, ${weak} on the other`);
      // The weaker a pixel nearer holds: strength settles a tie and nothing else.
      assert.equal(snap(3.02, [target(strong, 3.05), target(weak, 3)], rules).kind, weak, `${weak} a pixel nearer than ${strong}`);
    }
});

test('of two of one kind at one distance the first given holds; what float arithmetic leaves never decides', () => {
  const rules = { pps: 100, fps: 50 };
  assert.equal(snap(3.02, [target('key', 3, 'a'), target('key', 3.04, 'b')], rules).t, 3);
  assert.equal(snap(3.02, [target('key', 3.04, 'b'), target('key', 3, 'a')], rules).t, 3.04);
  // 0.1 + 0.2 is a hair past 0.3: the key is the nearer by that hair, and the playhead still holds.
  assert.equal(snap(0.28, [target('key', 0.3), target('playhead', 0.1 + 0.2)], rules).kind, 'playhead');
  assert.equal(snap(0.28, [target('playhead', 0.1 + 0.2), target('key', 0.3)], rules).kind, 'playhead', 'given first or last');
  assert.equal(snap(0.32, [target('beat', 0.1 + 0.2), target('key', 0.3)], rules).kind, 'key');
  // 6 px, reached by a sum that comes out a hair over.
  for (let k = 1; k < 200; k += 1) assert.equal(snap(k / 7 + 6 / 184, [target('key', k / 7)], { pps: 184, fps: 24 }).kind, 'key', `${k}`);
});

test('a moment that is no number holds nothing, and nothing in reach is no hold', () => {
  const rules = { pps: 100, fps: 50 };
  assert.equal(snap(3.02, [target('key', NaN), target('edge', Infinity)], rules).kind, 'frame');
  assert.equal(snap(3.02, [], rules).kind, 'frame');
  assert.equal(snap(3.02, [target('key', 3)], rules).kind, 'key');
  assert.equal(SNAP_PX, 6);
});

test('what holds gives its own moment, off the frames too, so two things touch; a beat gives its frame', () => {
  const rules = { pps: 184, fps: 24 };
  // The end of a length that is not on a frame, and a bar's end there: a bar let go on it touches it.
  assert.equal(snap(3.01, [target('end', 3.02)], rules).t, 3.02);
  assert.equal(snap(1.34, [target('edge', 1.333333)], rules).t, 1.333333);
  // A beat at 128 a minute from 0.12 falls between frames.
  const beat = 0.12 + 7 * (60 / 128);
  const got = snap(beat + 4 / 184, [target('beat', beat)], rules);
  assert.equal(got.kind, 'beat');
  assert.equal(got.t, Math.round(beat * 24) / 24);
  assert.equal(got.guide, got.t);
});

test('frames without float dust: at every rate, wherever a drag is let go, the moment is k ÷ rate to the last bit', () => {
  for (const fps of RATES) {
    const last = Math.floor(600 * fps);
    for (let k = 0; k <= last; k += k < 500 ? 1 : 97) {
      const t = k / fps;
      for (const off of [-0.49, -0.2, 0, 0.2, 0.49]) {
        const got = snap(Math.max(0, t + off / fps), [], { pps: 100, fps });
        assert.ok(Object.is(got.t, t), `${fps}: frame ${k} ${off} gives ${got.t}, not ${t}`);
      }
      // Kept to a millionth of a second, as keys are, and read again: the same frame.
      const stored = Math.round(t * 1e6) / 1e6;
      assert.ok(Object.is(snap(stored, [], { pps: 100, fps }).t, t), `${fps}: frame ${k} stored`);
      // Written to three decimals, as a field writes it, and typed again: the same frame.
      assert.ok(Object.is(snap(Number(t.toFixed(3)), [], { pps: 100, fps }).t, t), `${fps}: frame ${k} typed`);
    }
  }
});

test('a drag by one frame is one frame, at every rate and every zoom', () => {
  for (const fps of RATES)
    for (const zoom of [1, 1.5, 2.25, 4, 7.3, 11, 16]) {
      const pps = (736 / 4) * zoom;
      const px = pps / fps;
      let t = 0;
      for (let k = 1; k <= 300; k += 1) {
        t = snap(t + px / pps, [], { pps, fps }).t;
        assert.ok(Object.is(t, k / fps), `${fps} at ${zoom}: ${k} drags of a frame give ${t}, not ${k / fps}`);
      }
      for (let k = 299; k >= 0; k -= 1) t = snap(t - px / pps, [], { pps, fps }).t;
      assert.ok(Object.is(t, 0), `${fps} at ${zoom}: and back, ${t}`);
    }
});

/** The timeline's rule as it stood before this one: nearest first, a tie by the kinds' order, ⌃ free, ⇧ the playhead. */
function before(raw: number, marks: readonly SnapTarget[], keys: { ctrlKey: boolean; shiftKey: boolean }, on: boolean, pps: number, fps: number): { t: number; kind: SnapKind; guide: number | null } {
  const order = ['playhead', 'key', 'edge', 'end', 'beat'];
  let mark: SnapTarget | null = null;
  if (!keys.ctrlKey && on) {
    const near: { mark: SnapTarget; px: number }[] = [];
    for (const m of keys.shiftKey ? marks.filter((x) => x.kind === 'playhead') : marks) {
      const px = Number.isFinite(m.t) ? Math.abs(m.t - raw) * pps : Infinity;
      if (px <= 6) near.push({ mark: m, px });
    }
    near.sort((a, b) => a.px - b.px || order.indexOf(a.mark.kind) - order.indexOf(b.mark.kind));
    mark = near[0]?.mark ?? null;
  }
  return mark ? { t: mark.t, kind: mark.kind, guide: mark.t } : { t: onFrame(raw, fps), kind: 'frame', guide: null };
}

test('nothing that was right before has changed: 40,000 drags among a playhead, keys, bars’ ends and the length’s', () => {
  // A generator of its own, so that every run is the same; moments in 1024ths of a second, which floats hold exactly,
  // so that a tie is a tie in both.
  let seed = 7;
  const random = (n: number): number => (seed = (seed * 48271) % 2147483647) % n;
  const kinds: SnapTarget['kind'][] = ['playhead', 'key', 'key', 'key', 'edge', 'edge', 'end'];
  let held = 0;
  let ties = 0;
  for (let i = 0; i < 40_000; i += 1) {
    const pps = [96, 184, 368, 736, 2944][random(5)]!;
    const fps = [24, 25, 30, 60][random(4)]!;
    const span = Math.max(32, Math.round((40 / pps) * 1024));
    const near = Array.from({ length: 1 + random(6) }, () => target(kinds[random(kinds.length)]!, (512 + random(span)) / 1024));
    const raw = (512 + random(span)) / 1024;
    const keys = { ctrlKey: random(10) === 0, shiftKey: random(6) === 0 };
    const on = random(12) !== 0;
    const was = before(raw, near, keys, on, pps, fps);
    const now = snap(raw, near, { pps, fps, what: random(2) ? 'key' : 'bar', on, keys });
    assert.deepEqual(now, was, `${raw} among ${JSON.stringify(near)} at ${pps}`);
    if (was.kind !== 'frame') held += 1;
    if (new Set(near.filter((m) => Math.abs(m.t - raw) === Math.abs(was.t - raw)).map((m) => m.kind)).size > 1) ties += 1;
  }
  assert.ok(held > 10_000 && ties > 100, `${held} were held, ${ties} of them settled by strength`);
});

test('it knows nothing of React nor of a page', () => {
  const text = readFileSync(new URL('./snap.ts', import.meta.url), 'utf8');
  assert.deepEqual([...text.matchAll(/\bfrom\s+'([^']+)'/g)].map((m) => m[1]), ['./timeline-math.ts']);
  assert.doesNotMatch(text, /use client|\bdocument\b|\bwindow\b/);
});
