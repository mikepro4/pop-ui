// The graph laid out without a DOM: outside its keys a value stands still, in both graphs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Key } from '../time/types.ts';
import { rangeOf, trackPath, xOf, yOf, type Frame } from './curve-layout.ts';

type Point = [number, number];
const points = (d: string): Point[] => [...d.matchAll(/[ML]([-\d.]+) ([-\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
/** How high a path of straight strokes stands at an x (the later of two strokes that meet there). */
const heightAt = (path: readonly Point[], x: number): number => {
  for (let i = path.length - 1; i > 0; i -= 1) {
    const [[x0, y0], [x1, y1]] = [path[i - 1]!, path[i]!];
    if (x0 <= x && x <= x1 && x1 > x0) return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
  }
  return NaN;
};

const KEYS: Key[] = [
  { id: 'a', t: 1, v: 0, ease: 'linear' },
  { id: 'b', t: 2, v: 100, ease: 'cubic-bezier(0.25, 0.1, 0.25, 1)' },
  { id: 'c', t: 3.5, v: 20, ease: 'steps(5)' },
  { id: 'd', t: 4, v: 90, ease: 'hold' },
  { id: 'e', t: 5.5, v: 10, ease: 'spring(0.8, 0.5)' },
  { id: 'f', t: 7, v: 60, ease: 'cubic-bezier(0.7, 0, 0.6, 0.8)' },
];

test('outside its keys a value stands still: at a key’s own height, and in the speed graph at a speed of 0, whatever speed it leaves or comes with', () => {
  const f: Frame = { width: 640, height: 180, length: 9 };
  for (const mode of ['value', 'speed'] as const) {
    const range = rangeOf(KEYS, mode);
    const path = points(trackPath(KEYS, f, range, mode));
    const still = (v: number): number => Number(yOf(f, range, mode === 'value' ? v : 0).toFixed(2));
    for (const [from, to, v] of [[0, 1, 0], [7, 9, 60]] as const) {
      const heights = [from, (from + to) / 2, to].map((t) => heightAt(path, xOf(f, t) + (t === from ? 0.01 : t === to ? -0.01 : 0)));
      for (const high of heights) assert.ok(Math.abs(high - still(v)) < 0.02, `${mode} from ${from} to ${to}: ${heights} for ${still(v)}`);
    }
  }
  const one = points(trackPath(KEYS.slice(0, 1), f, { low: -1, high: 1 }, 'value'));
  assert.deepEqual([one[0], one.at(-1)], [[16, 90], [624, 90]], 'a value of one key is one level line');
  assert.ok(one.every(([, high]) => high === 90));
});
