// The graph laid out without a DOM, in lanes far wider than their view: of a value's path only what is in view is read,
// and there it is the whole path, read for read; and the lines of the time, in view and at every scale.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Key } from '../time/types.ts';
import { lanePaths, rangeOf, trackPath, xOf, yOf, type Frame, type Seen } from './curve-layout.ts';
import { readsIn } from './ease-draw.ts';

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

test('of a lane far wider than its view only what is in view is read, and there it is the whole path, read for read', () => {
  const f: Frame = { width: 12000, height: 180, length: 9, pad: 12 };
  for (const mode of ['value', 'speed'] as const) {
    const range = rangeOf(KEYS, mode);
    const whole = points(trackPath(KEYS, f, range, mode));
    // Before the first key, over each segment and each key, after the last, and past both ends of the lanes.
    const starts = [-300, 0, 700, ...KEYS.flatMap((k) => [xOf(f, k.t) - 760, xOf(f, k.t) - 300, xOf(f, k.t)]), 9900, 11000, 11600];
    for (const from of starts) {
      const seen: Seen = [from, from + 760];
      const drawn = points(trackPath(KEYS, f, range, mode, undefined, null, undefined, seen));
      const within = (path: readonly Point[]): Point[] => path.filter(([x]) => x >= seen[0] && x <= seen[1]);
      const at = `${mode} from ${from}`;
      assert.deepEqual(within(drawn), within(whole), at);
      assert.ok(drawn.length < 760 * 2, `${at}: ${drawn.length} points for 760 px of ${whole.length}`);
      for (const x of [Math.max(0, seen[0]) + 0.37, seen[0] + 380.37, Math.min(f.width, seen[1]) - 0.37]) {
        const [here, there] = [heightAt(drawn, x), heightAt(whole, x)];
        assert.ok(Number.isNaN(there) ? Number.isNaN(here) : Math.abs(here - there) < 0.02, `${at} at ${x}: ${here} and ${there}`);
      }
    }
  }
});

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

test('the reads a view needs are those in it and one at either side; none before the first or after the last', () => {
  assert.deepEqual(readsIn(100, 200, 50), [0, 50], 'with nothing said of the view, every one');
  assert.deepEqual(readsIn(100, 200, 50, [0, 1000]), [0, 50]);
  assert.deepEqual(readsIn(100, 200, 50, [121, 160.5]), [10, 31]);
  assert.deepEqual(readsIn(100, 200, 50, [0, 121]), [0, 11]);
  assert.deepEqual(readsIn(100, 100, 50, [0, 121]), [0, 50], 'two keys at one moment');
});

test('the lines of the time in the lanes: only in view, on whole pixels, evenly apart, none twice, and no closer than 6 px', () => {
  const laneAt = (pps: number, length: number): Frame => ({ width: length * pps + 24, height: 180, length, pad: 12 });
  const xs = (d: string): number[] => {
    assert.match(d, /^(M-?\d+\.5 0V180)*$/);
    return [...d.matchAll(/M(-?[\d.]+) /g)].map((m) => Number(m[1]));
  };
  /** The lines of a path stand at every so many seconds of what is in view, but for each `but`th. */
  const stand = (f: Frame, d: string, every: number, seen: Seen, but = Infinity): void => {
    const wanted: number[] = [];
    for (let i = 0; i * every <= f.length + 1e-9; i += 1) {
      const x = xOf(f, i * every);
      if ((i % but !== 0 || but === Infinity) && x >= seen[0] - 1e-6 && x <= seen[1] + 1e-6) wanted.push(Math.round(x) + 0.5);
    }
    assert.deepEqual(xs(d), wanted, `every ${every} s of ${f.width} px`);
  };

  // A second of 80 px: a line each tenth, the whole seconds in a path of their own.
  const near = laneAt(80, 10);
  let seen: Seen = [200, 600];
  let [fine, seconds] = lanePaths(near, 24, seen);
  stand(near, fine, 0.1, seen, 10);
  stand(near, seconds, 1, seen);
  // Of 240 px a frame is 10 px: the frames have their lines instead, under the ruler's ticks, never both.
  const close = laneAt(240, 10);
  seen = [1000, 1400];
  [fine, seconds] = lanePaths(close, 24, seen);
  stand(close, fine, 1 / 24, seen, 24);
  stand(close, seconds, 1, seen);
  stand(close, lanePaths(close, 30, seen)[0], 0.1, seen, 10);
  // At 23.976 frames a second the ruler's second is its 24 frames, and so is the line's.
  const film = laneAt(480, 10);
  const rate = 24000 / 1001;
  seen = [3300, 4000];
  [fine, seconds] = lanePaths(film, rate, seen);
  stand(film, fine, 1 / rate, seen, 24);
  stand(film, seconds, 24 / rate, seen);
  stand(near, lanePaths(near, rate, [200, 600])[0], 2.4 / rate, [200, 600], 10);
  // Farther out the tenths go, then the seconds go by fives, tens, halves of a minute and minutes.
  for (const [pps, step] of [[59, 1], [6, 1], [5.9, 5], [1.2, 5], [1.1, 10], [0.59, 30], [0.19, 60], [0.05, 300], [0.004, 600]] as const) {
    const far = laneAt(pps, 3600);
    const [none, strong] = lanePaths(far, 24, [-500, far.width + 500]);
    assert.equal(none, '', `${pps} px a second`);
    stand(far, strong, step, [-500, far.width + 500]);
    if (step < 600) assert.ok(step * pps >= 6, `${pps} px a second`);
  }
  // Out of the lanes there are none.
  assert.deepEqual(lanePaths(near, 24, [900, 2000]), ['', '']);
  assert.deepEqual(lanePaths(near, 24, [-900, -100]), ['', '']);
});
