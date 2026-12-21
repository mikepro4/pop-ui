import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SAME_MOMENT, TIME, easeAt, heldAt, keysNear, speedAt, valueAt, type Key, type Track } from './index.ts';

const track = (keys: Key[]): Track => ({ id: 'size', keys });

test('before the first key and after the last the values hold; between, the later key’s easing', () => {
  const t = track([
    { id: 'b', t: 2, v: 100, ease: 'cubic-bezier(0.16, 1, 0.3, 1)' },
    { id: 'a', t: 1, v: 0, ease: 'linear' },
    { id: 'c', t: 3, v: 50, ease: 'hold' },
  ]);
  assert.equal(valueAt(t, 0), 0);
  assert.equal(valueAt(t, 1), 0);
  assert.equal(valueAt(t, 1.5), 100 * easeAt('cubic-bezier(0.16, 1, 0.3, 1)', 0.5, 1));
  assert.equal(valueAt(t, 2), 100);
  assert.equal(valueAt(t, 2.99), 100);
  assert.equal(valueAt(t, 3), 50);
  assert.equal(valueAt(t, 9), 50);
  assert.ok(Number.isNaN(valueAt(track([]), 1)));
});

test('two keys at one moment are read in the order of their ids, and the later one is reached', () => {
  const t = track([
    { id: 'y', t: 1, v: 10, ease: 'linear' },
    { id: 'x', t: 1, v: 5, ease: 'linear' },
    { id: 'z', t: 0, v: 0, ease: 'linear' },
  ]);
  // From 0 to the first of the two (x, by id) along the span, and at the moment itself the later (y).
  assert.equal(valueAt(t, 0.5), 2.5);
  assert.equal(valueAt(t, 1), 10);
  assert.equal(valueAt(t, 1 - SAME_MOMENT / 2), 10);
  assert.equal(heldAt(t, 1), 10);
  assert.equal(keysNear(t, 1).here?.id, 'y');
});

test('an unknown spelling, or none, reads straight', () => {
  const keys: Key[] = [
    { id: 'a', t: 0, v: 0, ease: 'linear' },
    { id: 'b', t: 1, v: 10, ease: 'wobble(3)' },
  ];
  assert.equal(valueAt(track(keys), 0.3), 3);
  const missing = [keys[0]!, { id: 'b', t: 1, v: 10 } as unknown as Key];
  assert.equal(valueAt(track(missing), 0.3), 3);
});

test('a smooth run passes through every key, stays between neighbours and turns no corner', () => {
  const t = track([
    { id: 'a', t: 0, v: 0, ease: 'linear' },
    { id: 'b', t: 0.5, v: 10, ease: 'smooth' },
    { id: 'c', t: 1.2, v: 40, ease: 'smooth' },
    { id: 'd', t: 1.6, v: 30, ease: 'smooth' },
    { id: 'e', t: 2.4, v: 90, ease: 'smooth' },
  ]);
  for (const k of t.keys) assert.equal(valueAt(t, k.t), k.v);
  for (let i = 0; i < t.keys.length - 1; i++) {
    const a = t.keys[i]!;
    const b = t.keys[i + 1]!;
    for (let s = 0; s <= 100; s++) {
      const v = valueAt(t, a.t + ((b.t - a.t) * s) / 100);
      assert.ok(v >= Math.min(a.v, b.v) - 1e-9 && v <= Math.max(a.v, b.v) + 1e-9);
    }
  }
  // At the inner key c (where it goes on rising, from b) the speed is the same on both sides.
  const before = speedAt(t, 1.2 - 0.001);
  const after = speedAt(t, 1.2 + 0.001);
  assert.ok(Math.abs(before - after) < 1, `${before} ${after}`);
  // At d the value turns (40 to 30 to 90): it rests there.
  assert.ok(Math.abs(speedAt(t, 1.6 + 0.0002)) < 0.5);
  // Smooth alone, with no neighbour in the run, is the straight line.
  const alone = track([
    { id: 'a', t: 0, v: 0, ease: 'linear' },
    { id: 'b', t: 1, v: 10, ease: 'smooth' },
  ]);
  assert.equal(valueAt(alone, 0.25), 2.5);
});

test('speedAt: exact for linear, hold, steps and cubic-bezier; a difference elsewhere', () => {
  const t = track([
    { id: 'a', t: 0, v: 0, ease: 'linear' },
    { id: 'b', t: 2, v: 10, ease: 'linear' },
    { id: 'c', t: 3, v: 20, ease: 'hold' },
    { id: 'd', t: 4, v: 0, ease: 'in-out' },
    { id: 'e', t: 5, v: 1, ease: 'spring(0.5, 0)' },
    { id: 'f', t: 6, v: 5, ease: 'steps(4)' },
  ]);
  assert.equal(speedAt(t, 1), 5);
  assert.equal(speedAt(t, 2.5), 0);
  assert.equal(speedAt(t, 5.5), 0);
  // The slope of in-out's curve, against a difference of its values.
  const exact = speedAt(t, 3.5);
  const diff = (valueAt(t, 3.5 + 1e-4) - valueAt(t, 3.5 - 1e-4)) / 2e-4;
  assert.ok(Math.abs(exact - diff) < 1e-3, `${exact} ${diff}`);
  assert.ok(speedAt(t, 4.1) > 0);
  assert.equal(speedAt(t, -1), 0);
  assert.equal(speedAt(t, 10), 0);
});

test('heldAt and keysNear read values that step', () => {
  const words: Track<string> = {
    id: 'label',
    keys: [
      { id: 'a', t: 1, v: 'One', ease: 'hold' },
      { id: 'b', t: 2, v: 'Two', ease: 'hold' },
    ],
  };
  assert.equal(heldAt(words, 0), 'One');
  assert.equal(heldAt(words, 1.5), 'One');
  assert.equal(heldAt(words, 2), 'Two');
  assert.equal(heldAt({ id: 'x', keys: [] }, 1), undefined);
  const near = keysNear(words, 1.5);
  assert.equal(near.before?.id, 'a');
  assert.equal(near.here, null);
  assert.equal(near.after?.id, 'b');
  assert.equal(keysNear(words, 2 + SAME_MOMENT / 2).here?.id, 'b');
});

test('TIME is the model the editors read by default', () => {
  assert.equal(TIME.valueAt, valueAt);
  assert.equal(TIME.easeAt, easeAt);
  assert.equal(TIME.speedAt, speedAt);
});
