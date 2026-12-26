// The box round several chosen keys: a side, a corner, about the middle; the limits (frames, neighbours, 0 and the
// length, the clip, never turned over); several tracks, each in its own range; and all of it moved.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boxOf, scaleKeys, shiftKeys, type BoxRow } from './curve-box.ts';
import type { HandleAt } from './canvas-transform.ts';
import type { Key, KeyMove } from '../time/types.ts';

const FPS = 24;
const TIME = [FPS, 4] as const;
const key = (id: string, frame: number, v: number): Key => ({ id, t: frame / FPS, v, ease: 'linear' });
const row = (id: string, keys: Key[], chosen: string[], more: Partial<BoxRow> = {}): BoxRow => ({
  row: id,
  keys,
  chosen: new Set(chosen),
  range: { low: Math.min(...keys.map((k) => k.v)), high: Math.max(...keys.map((k) => k.v)) },
  round: (v) => Math.round(v * 1000) / 1000,
  ...more,
});
/** Where each key is left: its frame and its value. */
const left = (moves: readonly KeyMove[]): Record<string, [number, number]> =>
  Object.fromEntries(moves.map((m) => {
    const frame = m.t * FPS;
    assert.ok(Math.abs(frame - Math.round(frame)) < 1e-6, `${m.key} on a frame: ${frame}`);
    return [m.key, [Math.round(frame), m.v!]];
  }));
const pull = (rows: BoxRow[], at: HandleAt, frame: number, y = 0, middle = false) => left(scaleKeys(rows, at, { t: frame / FPS, y }, middle, ...TIME));

const THREE = [key('a', 12, 0), key('b', 24, 100), key('c', 36, 50)];
const three = (more?: Partial<BoxRow>) => [row('o', THREE, ['a', 'b', 'c'], more)];

test('a side stretches the times about the side across from it, and leaves the values', () => {
  assert.deepEqual(pull(three(), 'e', 60), { a: [12, 0], b: [36, 100], c: [60, 50] });
  assert.deepEqual(pull(three(), 'w', 0), { a: [0, 0], b: [18, 100], c: [36, 50] });
  assert.deepEqual(scaleKeys(three(), 'e', { t: 1.5, y: 9 }, false, ...TIME).map((m) => [m.t, m.v]), THREE.map((k) => [k.t, k.v]), 'brought where it stands, nothing changes');
});

test('top and bottom scale the values about the key across from them, and leave the times', () => {
  assert.deepEqual(pull(three(), 'n', 0, 1.5), { a: [12, 0], b: [24, 150], c: [36, 75] });
  assert.deepEqual(pull(three(), 's', 0, 0.5), { a: [12, 50], b: [24, 100], c: [36, 75] });
});

test('a corner does both, and the middle is held where it is asked to be', () => {
  assert.deepEqual(pull(three(), 'ne', 60, 0.5), { a: [12, 0], b: [36, 50], c: [60, 25] });
  assert.deepEqual(pull(three(), 'e', 42, 0, true), { a: [6, 0], b: [24, 100], c: [42, 50] });
  assert.deepEqual(pull(three(), 'n', 0, 0.75, true), { a: [12, 25], b: [24, 75], c: [36, 50] });
});

test('it never turns over: keys stop a frame apart, and values at one height', () => {
  assert.deepEqual(pull(three(), 'e', -40), { a: [12, 0], b: [13, 100], c: [14, 50] });
  assert.deepEqual(pull(three(), 'w', 90), { a: [34, 0], b: [35, 100], c: [36, 50] });
  assert.deepEqual(pull(three(), 'n', 0, -3), { a: [12, 0], b: [24, 0], c: [36, 0] });
  // The nearest two stop all of them, so the shape is kept.
  assert.deepEqual(pull([row('o', [key('a', 0, 0), key('b', 2, 1), key('c', 20, 0)], ['a', 'b', 'c'])], 'e', 1), { a: [0, 0], b: [1, 1], c: [10, 0] });
});

test('no key passes one that is not chosen, 0 or the length', () => {
  const keys = [key('p', 6, 0), ...THREE, key('n', 48, 0)];
  const rows = [row('o', keys, ['a', 'b', 'c'])];
  assert.deepEqual(pull(rows, 'e', 90), { a: [12, 0], b: [30, 100], c: [47, 50] });
  assert.deepEqual(pull(rows, 'w', 0), { a: [7, 0], b: [22, 100], c: [36, 50] });
  assert.deepEqual(pull(three(), 'e', 500), { a: [12, 0], b: [54, 100], c: [96, 50] });
  assert.deepEqual(pull(three(), 'w', -500), { a: [0, 0], b: [18, 100], c: [36, 50] });
  // One between two that are chosen holds both.
  assert.deepEqual(pull([row('o', [key('a', 0, 0), key('x', 10, 0), key('b', 20, 1)], ['a', 'b'])], 'e', 2), { a: [0, 0], b: [11, 1] });
});

test('a value is held in its clip, one by one; what stood past it is not pushed', () => {
  assert.deepEqual(pull(three({ clip: [0, 100] }), 'n', 0, 1.5), { a: [12, 0], b: [24, 100], c: [36, 75] });
  assert.deepEqual(pull([row('o', [key('a', 0, 0), key('b', 10, 120)], ['a', 'b'], { clip: [0, 100] })], 'n', 0, 2), { a: [0, 0], b: [10, 120] });
});

test('several tracks: one time for all, and each value in its own range', () => {
  const rows = [row('o', THREE, ['b', 'c']), row('s', [key('x', 0, 2), key('y', 48, 4)], ['x', 'y'], { range: { low: 2, high: 4 } })];
  assert.deepEqual(boxOf(rows), { from: 0, to: 2, low: 0, high: 1 });
  // Half as high about the foot: 100 is 50 of 0 to 100, and 4 is 3 of 2 to 4.
  assert.deepEqual(pull(rows, 'n', 0, 0.5), { b: [24, 50], c: [36, 25], x: [0, 2], y: [48, 3] });
  assert.deepEqual(boxOf(rows, scaleKeys(rows, 'n', { t: 0, y: 0.5 }, false, ...TIME)).high, 0.5);
  // The key a of the first track stands at frame 12 and is not chosen: it stops the second track's too.
  assert.deepEqual(pull(rows, 'e', 4), { b: [13, 100], c: [20, 50], x: [0, 2], y: [26, 4] });
});

test('keys between frames: as they stood where nothing is asked, on frames once it is, and never nearer than they were', () => {
  const off = [key('a', 0.4, 0), key('b', 0.9, 1), key('c', 20.3, 0)];
  const rows = [row('o', off, ['a', 'b', 'c'])];
  for (let to = -10; to < 90; to += 0.37)
    for (const middle of [false, true])
      for (const at of ['e', 'w'] as const) {
        const times = scaleKeys(rows, at, { t: to / FPS, y: 0 }, middle, ...TIME).map((m) => m.t);
        assert.ok(times[1]! - times[0]! >= 0.5 / FPS - 1e-6 && times[2]! - times[1]! >= 1 / FPS - 1e-6, `${at} to ${to}: ${times}`);
        assert.ok(times[0]! >= 0 && times[2]! <= 4);
      }
});

test('any pull keeps the order, a frame apart, inside the limits', () => {
  let seed = 7;
  const next = (n: number): number => (seed = (seed * 48271) % 2147483647) % n;
  for (let run = 0; run < 400; run++) {
    const rows = ['o', 's'].map((id) => {
      let at = next(8);
      const keys = Array.from({ length: 6 }, (_, i) => key(`${id}${i}`, (at += 1 + next(9)), next(100)));
      return row(id, keys, keys.filter(() => next(3) > 0).map((k) => k.id), { clip: [0, 100], range: { low: 0, high: 100 } });
    });
    if (!rows.some((r) => r.chosen.size)) continue;
    const at = (['e', 'w', 'ne', 'sw', 'nw', 'se'] as const)[next(6)]!;
    const moves = scaleKeys(rows, at, { t: (next(140) - 20) / FPS, y: next(30) / 10 - 1 }, next(2) === 1, ...TIME);
    assert.equal(moves.length, rows.reduce((n, r) => n + r.chosen.size, 0), 'every chosen key, and no other');
    left(moves);
    for (const r of rows) {
      const times = r.keys.map((k) => moves.find((m) => m.key === k.id)?.t ?? k.t);
      times.forEach((t, i) => assert.ok(t >= -1e-9 && t <= 4 + 1e-9 && (i === 0 || t - times[i - 1]! >= 1 / FPS - 1e-6), `run ${run}: ${times.map((x) => x * FPS)}`));
    }
    for (const m of moves) assert.ok(m.v! >= 0 && m.v! <= 100);
  }
});

test('moved together: the first to reach a limit stops them all, across tracks too', () => {
  const rows = [row('o', THREE, ['a', 'b'], { clip: [0, 120] }), row('s', [key('x', 3, 0), key('y', 30, 2)], ['x', 'y'])];
  assert.deepEqual(left(shiftKeys(rows, 6 / FPS, 0.1, ...TIME)), { a: [18, 10], b: [30, 110], x: [9, 0.2], y: [36, 2.2] });
  assert.deepEqual(left(shiftKeys(rows, -1, -0.1, ...TIME)), { a: [9, 0], b: [21, 100], x: [0, 0], y: [27, 2] }, 'x comes to 0, and a stands at the end of its clip');
  assert.deepEqual(left(shiftKeys(rows, 3, 9, ...TIME)), { a: [23, 20], b: [35, 120], x: [14, 0.4], y: [41, 2.4] }, 'b a frame before c');
});
