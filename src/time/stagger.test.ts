// A stagger's arithmetic: the ranks of every order, the starts the pace gives, the random order's seed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { easeAt } from './ease.ts';
import { staggerPlan, staggerRanks, staggerStarts, type Stagger, type StaggerOrder } from './stagger.ts';

const near = (a: number, b: number, by = 1e-12): void => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`);

test('ranks: pieces equally far from the middle share one', () => {
  assert.deepEqual(staggerRanks(5, 'forward'), [0, 1, 2, 3, 4]);
  assert.deepEqual(staggerRanks(5, 'backward'), [4, 3, 2, 1, 0]);
  assert.deepEqual(staggerRanks(5, 'middle'), [2, 1, 0, 1, 2]);
  assert.deepEqual(staggerRanks(5, 'ends'), [0, 1, 2, 1, 0]);
  assert.deepEqual(staggerRanks(4, 'middle'), [1.5, 0.5, 0.5, 1.5]);
  assert.deepEqual(staggerRanks(4, 'ends'), [0, 1, 1, 0]);
});

test('starts: 13 pieces 0.05 s apart end at 0.6 s; held to 0.4 s every start scales to fit; one piece starts at 0', () => {
  const stagger: Stagger = { gap: 0.05, order: 'forward', pace: 'linear' };
  const free = staggerStarts(stagger, 13);
  near(free[12]!, 0.6);
  near(free[1]!, 0.05);
  const held = staggerStarts({ ...stagger, most: 0.4 }, 13);
  held.forEach((start, i) => near(start, (free[i]! * 0.4) / 0.6));
  assert.deepEqual(staggerStarts(stagger, 1), [0]);
  assert.deepEqual(staggerPlan(stagger, 1), { shares: [0], spread: 0 });
  assert.deepEqual(staggerStarts({ ...stagger, gap: 0 }, 4), [0, 0, 0, 0]);
  // A most longer than the spread changes nothing.
  assert.deepEqual(staggerStarts({ ...stagger, most: 2 }, 13), free);
});

test('the first piece to start starts at 0 in every order, for even counts and odd ones, and ranks stay a gap apart', () => {
  for (const order of ['forward', 'backward', 'middle', 'ends', 'random'] as const)
    for (const count of [2, 3, 4, 5, 12, 13, 400]) {
      const starts = staggerStarts({ gap: 0.1, order, pace: 'linear', seed: 3 }, count);
      assert.equal(Math.min(...starts), 0, `${count} pieces, ${order}`);
      const apart = [...new Set(starts.map((s) => Math.round(s * 1e6)))].sort((a, b) => a - b);
      apart.slice(1).forEach((s, i) => assert.equal(s - apart[i]!, 100_000, `${count} pieces, ${order}`));
    }
  // Two pieces from the middle are equally far from it: both start at once.
  assert.deepEqual(staggerStarts({ gap: 0.1, order: 'middle', pace: 'linear' }, 2), [0, 0]);
});

test('the pace is the easing read at each share of the order: in slows, out quickens, a spring goes past the spread', () => {
  const at = (pace: string): number[] => staggerStarts({ gap: 0.1, order: 'forward', pace }, 11);
  for (const pace of ['in', 'out', 'in-out', 'cubic-bezier(0.16, 1, 0.3, 1)', 'steps(4)', 'hold', 'spring(0.6, 0.6)']) at(pace).forEach((start, i) => near(start, Math.max(0, easeAt(pace, i / 10)) * 1));
  const gaps = (starts: number[]): number[] => starts.slice(1).map((s, i) => s - starts[i]!);
  const slowing = gaps(at('in'));
  const quickening = gaps(at('out'));
  assert.ok(slowing[0]! < slowing[9]! / 5, 'slowing: the first starts are close together, the last far apart');
  assert.ok(quickening[9]! < quickening[0]! / 5, 'quickening: the other way round');
  assert.ok(Math.max(...at('spring(0.6, 0.6)')) > 1.2);
});

test('a pace that winds up never starts a piece before the first', () => {
  const starts = staggerStarts({ gap: 0.1, order: 'forward', pace: 'cubic-bezier(0.36, 0, 0.66, -0.56)' }, 11);
  assert.ok(easeAt('cubic-bezier(0.36, 0, 0.66, -0.56)', 0.4) < 0);
  assert.equal(Math.min(...starts), 0);
  assert.equal(starts[4], 0);
});

test('random: every rank once, the same seed the same order, another seed another', () => {
  for (const count of [1, 2, 7, 40, 400]) assert.deepEqual([...staggerRanks(count, 'random', 11)].sort((a, b) => a - b), Array.from({ length: count }, (_, i) => i));
  assert.deepEqual(staggerRanks(12, 'random', 7), staggerRanks(12, 'random', 7));
  assert.notDeepEqual(staggerRanks(12, 'random', 7), staggerRanks(12, 'random', 8));
  // A share of 1 is a seed too (what Math.random gives), and no seed is seed 0.
  assert.notDeepEqual(staggerRanks(12, 'random', 0.25), staggerRanks(12, 'random', 0.5));
  assert.deepEqual(staggerRanks(12, 'random'), staggerRanks(12, 'random', 0));
});

test('random orders are pinned, so a saved stagger plays the same in every later version', () => {
  assert.deepEqual(staggerRanks(12, 'random', 0), [9, 4, 6, 11, 7, 0, 2, 10, 5, 1, 8, 3]);
  assert.deepEqual(staggerRanks(12, 'random', 7), [0, 7, 10, 2, 3, 1, 9, 8, 4, 6, 11, 5]);
  assert.deepEqual(staggerRanks(6, 'random', 0.5), [2, 1, 5, 4, 0, 3]);
});

test('random is fair: over many seeds each piece stands in each place about as often', () => {
  const seen = Array.from({ length: 5 }, () => [0, 0, 0, 0, 0]);
  for (let seed = 0; seed < 5000; seed++) staggerRanks(5, 'random', seed).forEach((rank, piece) => void seen[piece]![rank]!++);
  for (const places of seen) for (const times of places) assert.ok(times > 850 && times < 1150, `${times} times of about 1,000`);
});

test('numbers that are not usable: no count is no pieces, a gap below 0 or none is 0, a most below 0 is 0', () => {
  for (const count of [0, -3, NaN, Infinity]) assert.deepEqual(staggerRanks(count, 'middle'), [], String(count));
  assert.deepEqual(staggerRanks(3.9, 'forward'), [0, 1, 2]);
  const spread = (over: Partial<Stagger>): number => staggerPlan({ gap: 0.1, order: 'forward' as StaggerOrder, pace: 'linear', ...over }, 11).spread;
  near(spread({}), 1);
  for (const gap of [-1, NaN, Infinity]) assert.equal(spread({ gap }), 0, String(gap));
  assert.equal(spread({ most: -1 }), 0);
  near(spread({ most: NaN }), 1);
  near(spread({ most: Infinity }), 1);
});
