// A stagger: which of several things goes when. Each has a rank in an order (as they are read, backwards, from the
// middle, from the ends, at random); the ranks are a gap apart, and an easing, the pace, says how the starts lie along
// the whole spread (linear is even; in slows, its first starts close together; out quickens).

import { easeAt } from './ease.ts';
import type { Ease } from './types.ts';

export type StaggerOrder = 'forward' | 'backward' | 'middle' | 'ends' | 'random';

/** A stagger: seconds between two ranks, the order, the pace of the starts, the random order's seed, and `most`, the
 *  longest the spread may be in seconds. A pace that goes past its end (a spring that bounces) starts some pieces later
 *  than the spread is long, whatever `most` says. */
export type Stagger = { gap: number; order: StaggerOrder; pace: Ease; seed?: number; most?: number };

/** How many pieces a count is: whole, never below 0; a count that is no finite number is none. */
const whole = (count: number): number => (Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0);

/** A stream of whole numbers of 32 bits from a seed: the same in every engine, since only whole numbers are multiplied
 *  and shifted. Any number is a seed (a share of 1 too): it is read by its written digits. */
function stream(seed: number): () => number {
  let state = 0x9dc5;
  for (const digit of String(seed)) state = Math.imul(state ^ digit.charCodeAt(0), 0x01000193);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 16), 0x21f0aaad);
    mixed = Math.imul(mixed ^ (mixed >>> 15), 0x735a2d97);
    return (mixed ^ (mixed >>> 15)) >>> 0;
  };
}

/** Each piece's place in an order drawn by lot, by its index: places are given out piece by piece, each a fair draw of
 *  the ones left. */
function drawn(count: number, seed: number): number[] {
  const next = stream(seed);
  const left = Array.from({ length: count }, (_, rank) => rank);
  return Array.from({ length: count }, () => {
    const at = next() % left.length;
    const rank = left[at]!;
    // The last one left takes the place of the one given out, so a draw costs the same however many there are.
    left[at] = left[left.length - 1]!;
    left.pop();
    return rank;
  });
}

/**
 * Each piece's rank in the order, by its index. From the middle, and from the ends, pieces equally far share a rank, so
 * they start together (halves, for an even count from the middle: 1.5, 0.5, 0.5, 1.5). A random order is the seed's:
 * the same seed gives the same order everywhere.
 */
export function staggerRanks(count: number, order: StaggerOrder, seed = 0): number[] {
  const n = whole(count);
  if (order === 'random') return drawn(n, seed);
  const middle = (n - 1) / 2;
  return Array.from({ length: n }, (_, i) => {
    if (order === 'backward') return n - 1 - i;
    if (order === 'middle') return Math.abs(i - middle);
    if (order === 'ends') return middle - Math.abs(i - middle);
    return i;
  });
}

/** Where each piece's rank stands between the first to start (0) and the last (1), and how long the starts are spread. */
export type StaggerPlan = { shares: number[]; spread: number };

/** The ranks as shares of the way from the first to the last, and the spread they lie along: a gap for each rank
 *  between them, held to `most`. */
export function staggerPlan(stagger: Stagger, count: number): StaggerPlan {
  const ranks = staggerRanks(count, stagger.order, stagger.seed);
  let first = Infinity;
  let last = 0;
  for (const rank of ranks) {
    first = Math.min(first, rank);
    last = Math.max(last, rank);
  }
  const between = Math.max(0, last - first);
  const gap = Number.isFinite(stagger.gap) ? Math.max(0, stagger.gap) : 0;
  const most = stagger.most === undefined || Number.isNaN(stagger.most) ? Infinity : Math.max(0, stagger.most);
  return { shares: ranks.map((rank) => (between > 0 ? (rank - first) / between : 0)), spread: Math.min(gap * between, most) };
}

/**
 * Each piece's start, in seconds after the first start, by its index: the pace read at the piece's share of the way
 * through the order, times the spread. One piece, or a gap of 0, and all start at once. A pace that winds up (goes
 * below 0) never starts a piece before the first: it starts with it. One that goes past 1 starts pieces after the
 * spread's end.
 */
export function staggerStarts(stagger: Stagger, count: number): number[] {
  const { shares, spread } = staggerPlan(stagger, count);
  return shares.map((share) => Math.max(0, easeAt(stagger.pace, share)) * spread);
}
