// The box round several chosen keys: a side, a corner, about the middle; the limits (frames, neighbours, 0 and the
// length, the clip, never turned over); several tracks, each in its own range; and all of it moved.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boxOf, scaleKeys, shiftKeys, type BoxRow } from './curve-box.ts';
import type { HandleAt } from './canvas-transform.ts';
import { stored } from '../time/moves.ts';
import { SAME_MOMENT } from '../time/track.ts';
import type { Key, KeyMove } from '../time/types.ts';

const FPS = 24;
const TIME = [FPS, 4] as const;
/** A key as a commit leaves it: frame 16 is stored as 0.666667 s, a third of a millionth past it. */
const key = (id: string, frame: number, v: number): Key => ({ id, t: stored(frame / FPS), v, ease: 'linear' });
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
    const frame = Math.round(m.t * FPS);
    assert.ok(Math.abs(m.t - frame / FPS) <= SAME_MOMENT, `${m.key} on a frame: ${m.t * FPS}`);
    return [m.key, [frame, m.v!]];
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

test('a key at a length between two frames stays there while the other side is pulled, and comes to the last frame inside when its own is', () => {
  const length = 2.4; // 57.6 frames
  const keys = [key('a', 12, 0), key('b', 30, 1), { ...key('c', 0, 0), t: length }];
  const times = (at: HandleAt, to: number, middle = false, of = [row('o', keys, ['a', 'b', 'c'])]) => scaleKeys(of, at, { t: to, y: 0 }, middle, FPS, length).map((m) => Math.round(m.t * FPS * 10) / 10);
  assert.deepEqual(times('w', 18 / FPS), [18, 34, 57.6]);
  assert.deepEqual(times('w', 6 / FPS), [6, 26, 57.6]);
  assert.deepEqual(times('e', 57 / FPS), [12, 30, 57]);
  assert.deepEqual(times('e', 40 / FPS), [12, 23, 40]);
  assert.deepEqual(times('e', length - 0.003), [12, 30, 57.6], 'by less than there is to that frame: it stays');
  assert.deepEqual(times('e', 9), [12, 30, 57.6], 'there is no frame further out');
  assert.deepEqual(times('w', 14 / FPS, true), [14, 30, 56], 'about the middle both sides are pulled');
  assert.deepEqual(times('w', 9), [55, 56, 57.6], 'pulled all the way, whole frames before it');
  // However near the last frame it is: 2.3 s is 55.2 frames.
  const close = [row('o', [key('a', 12, 0), key('b', 24, 1), { ...key('c', 0, 0), t: 2.3 }], ['a', 'b', 'c'])];
  assert.deepEqual(scaleKeys(close, 'w', { t: 18 / FPS, y: 0 }, false, FPS, 2.3).map((m) => m.t), [18 / FPS, 28 / FPS, 2.3]);
  // 25 fps, the left side brought in by 0.4 s: it went past the end at the first lengths and stood still at the last.
  for (const end of [2.3, 4.1, 5.1, 8.7, 9.7, 2.32, 2.34]) {
    const rows = [row('o', [0.4, 1, end].map((t, i) => ({ id: `k${i}`, t, v: i, ease: 'linear' })), ['k0', 'k1', 'k2'])];
    const [first, , last] = scaleKeys(rows, 'w', { t: 0.8, y: 0 }, false, 25, end).map((m) => m.t);
    assert.deepEqual([first, last], [0.8, end]);
  }
});

test('a key at the side across is not pushed, though it stands nearer than a frame to one that is not chosen, or has none on either side', () => {
  for (const [other, own, more] of [[0.087, 1.16, [key('y', 2.014, 0)]], [9.5, 10, []], [9.5, 10.3, []]] as const) {
    const rows = [row('o', [key('x', other, 0), key('a', own, 0), ...more, key('b', 24, 1)], ['a', 'b'])];
    assert.deepEqual(scaleKeys(rows, 'e', { t: 35 / FPS, y: 0 }, false, ...TIME).map((m) => m.t), [stored(own / FPS), 35 / FPS]);
  }
});

test('a key is on its frame as it is stored, a part of a millionth of a second beside it, and as the arrows leave it, some millionths', () => {
  const rows = (b: number, by: readonly number[] = [0, 0, 0]) => [row('o', [key('a', 16, 0), key('b', b, 1), key('c', 40, 0)].map((k, i) => ({ ...k, t: k.t + by[i]! / 1e6 })), ['a', 'b', 'c'])];
  for (const by of [[0, 0, 0], [1, 1, 1], [4, -4, 4], [-4, 4, -4], [9, 9, 9]]) {
    assert.deepEqual(pull(rows(17, by), 'e', 44), { a: [16, 0], b: [17, 1], c: [44, 0] }, `17 is free, a frame after 16: ${by}`);
    assert.deepEqual(pull(rows(20, by), 'e', 0), { a: [16, 0], b: [17, 1], c: [22, 0] }, `a frame between the nearest two: ${by}`);
    assert.deepEqual(pull(rows(39, by), 'w', 12), { a: [12, 0], b: [39, 1], c: [40, 0] }, `39 is free, a frame before 40: ${by}`);
  }
});

test('nothing moves until the side comes to another frame, a key between two frames inside the box neither', () => {
  const stay = (rows: BoxRow[], to: number) => assert.deepEqual(scaleKeys(rows, 'e', { t: to / FPS, y: 0 }, false, ...TIME).map((m) => m.t), rows[0]!.keys.filter((k) => rows[0]!.chosen.has(k.id)).map((k) => k.t));
  const loose = [row('o', [key('a', 16, 0), key('b', 17.3, 1), key('c', 40, 0)], ['a', 'b', 'c'])];
  stay(loose, 40);
  stay(loose, 40.4);
  assert.deepEqual(pull(loose, 'e', 41), { a: [16, 0], b: [17, 1], c: [41, 0] });
  // Stopped by b, which has a key that is not chosen a frame after it.
  stay([row('o', [key('a', 16, 0), key('b', 17, 1), key('x', 18, 0), key('c', 30.4, 0), key('d', 90, 1)], ['a', 'b', 'c', 'd'])], 95);
});

test('the side comes to the last frame of a length as it is stored; none goes past the length or before 0, though another key stands there', () => {
  // 65 frames are 2.708333 s, a third of a millionth short of the frame; 64 are as much past theirs, 66 are on it.
  for (const frames of [64, 65, 66]) {
    const length = stored(frames / FPS);
    const to = scaleKeys([row('o', [key('a', 16, 0), key('b', 40, 1)], ['a', 'b'])], 'e', { t: 9, y: 0 }, false, FPS, length)[1]!.t;
    assert.ok(to <= length && length - to < 1e-6, `${to} of ${length}`);
  }
  // A film of 60 frames that was longer.
  const pulled = (frames: number[], chosen: string[], at: HandleAt, to: number) => Object.values(left(scaleKeys([row('o', frames.map((f, i) => key('abcd'[i]!, f, i)), chosen)], at, { t: to / FPS, y: 0 }, false, FPS, 60 / FPS))).map(([frame]) => frame);
  assert.deepEqual(pulled([-5, 3, 50, 70], ['b', 'c'], 'e', 66), [3, 60]);
  assert.deepEqual(pulled([-5, 3, 50, 70], ['b', 'c'], 'w', -3), [0, 50]);
  assert.deepEqual(pulled([50, 52, 70], ['a', 'b', 'c'], 'w', 64), [59, 60, 70]);
});

test('any pull, at 24, 25, 30 and 60 frames a second, with lengths and keys on frames and between them, as given, as stored and some millionths of a second beside', () => {
  let seed = 11;
  const next = (n: number): number => (seed = (seed * 48271) % 2147483647) % n;
  let [moved, held] = [0, 0];
  for (let run = 0; run < 8000; run++) {
    const fps = [24, 25, 30, 60][run % 4]!;
    const [asStored, beside] = [next(3) > 0, next(2) === 0];
    const kept = (t: number): number => (asStored ? stored(t) : t);
    const length = kept(next(2) ? (30 + next(200)) / fps : (12 + next(90)) / 10);
    const end = Math.floor((length + SAME_MOMENT) * fps);
    const loose = next(4) === 0;
    const crowded = next(4) === 0;
    const rows = ['o', 's'].map((id) => {
      let at = next(6);
      const times: number[] = [];
      while (times.length < 5 && at <= end - 2) {
        times.push(Math.max(0, kept((at + (loose ? next(100) / 100 : 0)) / fps) + (asStored && beside ? (next(9) - 4) / 1e6 : 0)));
        at += (crowded ? 1 : 2) + next(12);
      }
      if (next(2)) times.push(length);
      const keys = times.map((t, i) => ({ id: `${id}${i}`, t, v: next(100), ease: 'linear' as const }));
      return row(id, keys, keys.filter(() => next(3) > 0).map((k) => k.id), { range: { low: 0, high: 100 } });
    });
    if (!rows.some((r) => r.chosen.size)) continue;
    const box = boxOf(rows);
    const at = next(2) ? 'e' : 'w';
    const middle = next(4) === 0;
    const by = (next(41) - 20) / (next(3) ? 1 : 3.7);
    const [near, far] = at === 'e' ? [box.to, box.from] : [box.from, box.to];
    const to = Math.round(near * fps + by) / fps + (next(8) ? 0 : 0.003);
    const moves = scaleKeys(rows, at, { t: to, y: 0 }, middle, fps, length);
    const said = (): string => `run ${run}: ${fps} fps, ${length} s, ${at} to ${to}${middle ? ' about the middle' : ''}: ${JSON.stringify(rows.map((r) => r.keys.map((k) => [k.t * fps, r.chosen.has(k.id), moves.find((m) => m.key === k.id)?.t! * fps])))}`;
    const changed = moves.some((m) => Math.abs(m.t - rows.flatMap((r) => r.keys).find((k) => k.id === m.key)!.t) > SAME_MOMENT);
    for (const { keys, chosen } of rows) {
      const times = keys.map((k) => moves.find((m) => m.key === k.id)?.t ?? k.t);
      times.forEach((t, i) => {
        const was = keys[i]!.t;
        assert.ok(t >= 0 && t <= length, said());
        assert.ok(t === was || Math.abs(t - Math.round(t * fps) / fps) < 1e-6, said());
        // Nearer than a frame only where they stood so.
        if (i) assert.ok(t - times[i - 1]! >= Math.min(1 / fps, was - keys[i - 1]!.t) - SAME_MOMENT, said());
        if (!chosen.has(keys[i]!.id)) assert.equal(t, was);
        else if (!middle && Math.abs(was - far) <= SAME_MOMENT) assert.equal(t, was, `the side across stays. ${said()}`);
      });
    }
    const side = boxOf(rows, moves);
    if (Math.abs((at === 'e' ? side.to : side.from) - near) <= SAME_MOMENT) assert.ok(!changed, `the side stays, and all with it. ${said()}`);
    // Room: the side brought to some frame on its way, every key scaled with it whole frames inside what holds it.
    if (Math.abs(near - far) <= SAME_MOMENT) continue;
    const about = middle ? (near + far) / 2 : far;
    const way = Math.sign(to - near);
    const room = Array.from({ length: 21 }, (_, n) => (way > 0 ? Math.floor((near + SAME_MOMENT) * fps) + n : Math.ceil((near - SAME_MOMENT) * fps) - n) / fps).some((t) => {
      const sx = (t - about) / (near - about);
      if ((t - near) * way <= SAME_MOMENT || (to - t) * way < -1e-6 || sx < 0) return false;
      return rows.every(({ keys, chosen }) => {
        const stands = (k: Key): boolean => !chosen.has(k.id) || Math.abs(k.t - about) <= SAME_MOMENT;
        const placed = keys.map((k) => (stands(k) ? k.t : about + (k.t - about) * sx) * fps);
        return placed.every((p, i) => {
          if (stands(keys[i]!)) return true;
          const low = i ? (stands(keys[i - 1]!) ? Math.ceil(placed[i - 1]! + 1 - SAME_MOMENT * fps) : placed[i - 1]! + 1) : 0;
          const high = i < keys.length - 1 ? (stands(keys[i + 1]!) ? Math.floor(placed[i + 1]! - 1 + SAME_MOMENT * fps) : placed[i + 1]! - 1) : end;
          return p >= low - 1e-9 && p <= high + 1e-9;
        });
      });
    });
    if (room) assert.ok(changed, `it could have moved. ${said()}`);
    if (changed) moved++;
    else held++;
  }
  assert.ok(moved > 3000 && held > 300, `${moved} moved, ${held} held`);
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
