// What a stagger pad draws and stores, worked out from the time model alone (no React here): when each piece starts, as
// bars or as ticks; what the pace becomes when one of them is pulled; and a stagger as text, for the clipboard.
//
// Every bar stands where staggerStarts says, so the picture and a film that reads the same function never differ.
//
// A piece pulled sideways bends the pace until it runs through that piece's new start: the pace keeps its balance (a
// spring its felt length) and gets the strength (a spring the bounce) that takes it there, found by halving. That line
// of strengths is read once, as the hand takes hold, so a frame of the drag costs a few reads. Where no strength
// reaches the hand, the pace stays at the nearest it can be.
import { parseEase } from '../time/ease.ts';
import { staggerPlan, staggerRanks, staggerStarts, type Stagger, type StaggerOrder } from '../time/stagger.ts';
import type { Ease } from '../time/types.ts';
import { bendStart, bent, STRENGTH_PX, type BendStart } from './ease-bend.ts';
import { readerOf } from './ease-draw.ts';

export const ORDERS: readonly StaggerOrder[] = ['forward', 'backward', 'middle', 'ends', 'random'];
/** The gap's ends in seconds, its step, and what a reset gives. */
export const GAP = { min: 0, max: 0.5, step: 0.005, reset: 0.04 } as const;
/** The seconds a piece takes when nothing says so. */
const EACH = 0.6;
/** With more pieces than this a bar each has no room: their starts are ticks on one line. */
export const BARS_MOST = 40;

// ------------------------------------------------------------------------------------------- when each piece starts

export type Bars = {
  /** Each piece's start, in seconds after the first, by its index. */
  starts: readonly number[];
  /** Where each stands in the order, from the first to start (0) to the last (1). */
  shares: readonly number[];
  spread: number;
  /** The seconds the whole width stands for: to the last start, and what a piece takes after it. */
  total: number;
};

export function barsOf(stagger: Stagger, count: number, each: number | undefined): Bars {
  const { shares, spread } = staggerPlan(stagger, count);
  const starts = staggerStarts(stagger, count);
  let last = spread;
  for (const start of starts) last = Math.max(last, start);
  return { starts, shares, spread, total: last + eachOf(each) || 1 };
}

export const eachOf = (each: number | undefined): number => (each !== undefined && each >= 0 && Number.isFinite(each) ? each : EACH);

/** A moment as a place across the bars, in the form a style takes. */
export const across = (seconds: number, bars: Bars): string => `${Math.round((seconds / bars.total) * 1e5) / 1e3}%`;

/** Ticks nearer than their own width lie over one another, this many deep: a deeper one could not be told from these. */
const DEEP = 4;

/**
 * The starts as upright ticks 1 px wide over a line of `width` pixels, `height` tall: paths to be laid over one another
 * in the same half-clear ink, each holding only ticks that stand clear of one another. So the line is stronger where
 * more pieces start, and four hundred still read as fewer here and more there.
 */
export function ticksOf(bars: Bars, width: number, height: number): string[] {
  const layers = Array.from({ length: DEEP }, () => ({ d: '', last: -Infinity }));
  const places = bars.starts.map((start) => (start / bars.total) * width).sort((a, b) => a - b);
  for (const x of places) {
    const layer = layers.find((l) => x - l.last >= 1);
    if (!layer) continue;
    layer.last = x;
    layer.d += `M${Math.round((x + 0.5) * 100) / 100} 0V${height}`;
  }
  return layers.map((l) => l.d);
}

/** The piece that starts nearest a moment; of several that start together, the first. */
export function pieceNear(bars: Bars, seconds: number): number {
  let near = 0;
  let off = Infinity;
  bars.starts.forEach((start, i) => {
    const d = Math.abs(start - seconds);
    if (d < off - 1e-9) [near, off] = [i, d];
  });
  return near;
}

// ------------------------------------------------------------------------------------------- a bar that bends the pace

/** A piece whose start can move over less of the spread than this stands still: the first and the last to start, and
 *  the middle one of a pace that is slow at both ends. */
const GIVES = 0.02;
/** A pace this weak has no side of its own: a bar takes it to the side it is pulled to. */
const STRAIGHT = 0.02;
const READS = 64;
const HALVINGS = 14;
/** How near a start comes to where it was sent for the pace to have reached it, as a share of the spread. */
const REACHED = 0.002;

type Read = { n: number; v: number };

/** The bends of a pace that keep its balance (or a spring's felt length): one for each strength (or bounce) from 0 to
 *  the most, `now` being the pace's own. */
function pullAlong(start: BendStart, share: number, pace: Ease): (to: number) => Ease {
  const now = start.kind === 'spring' ? start.bounce : start.strength;
  const most = start.kind === 'spring' ? 0.9 : 1;
  const at = (n: number): Ease => bent(start, 0, (now - n) * STRENGTH_PX);
  const read = readerOf();
  const value = (n: number): Read => ({ n, v: read(at(n), share) });
  const reads = [value(now), ...Array.from({ length: READS + 1 }, (_, i) => value((most * i) / READS))].sort((a, b) => a.n - b.n);
  const heights = reads.map((r) => r.v);
  if (Math.max(...heights) - Math.min(...heights) < GIVES) return () => pace;
  const away = (r: Read): number => Math.abs(r.n - now);
  return (to) => {
    // The stretch nearest the pace's own strength in which it passes through `to`.
    let from: Read | undefined;
    let till: Read | undefined;
    for (let i = 1; i < reads.length; i++) {
      const [a, b] = [reads[i - 1]!, reads[i]!];
      if ((a.v - to) * (b.v - to) > 0) continue;
      if (!from || !till || Math.min(away(a), away(b)) < Math.min(away(from), away(till))) [from, till] = [a, b];
    }
    if (from && till) {
      for (let i = 0; i < HALVINGS; i++) {
        const middle = value((from.n + till.n) / 2);
        if ((middle.v - to) * (from.v - to) <= 0) till = middle;
        else from = middle;
      }
      return at((from.n + till.n) / 2);
    }
    let near = reads[0]!;
    for (const r of reads) {
      const nearer = Math.abs(near.v - to) - Math.abs(r.v - to);
      if (nearer > 1e-6 || (nearer > -1e-6 && away(r) < away(near))) near = r;
    }
    return at(near.n);
  };
}

/**
 * A hand on a piece `share` of the way through the order: the pace that starts it `to` of the way through the spread.
 * Where the piece already stands, the pace is what it was, to the letter. A straight pace has no side: it bends to the
 * one the piece is pulled to.
 */
export function pullOf(pace: Ease, share: number): (to: number) => Ease {
  const read = readerOf();
  const here = startAt(pace, share);
  const start = bendStart(read, pace);
  const straight = start.kind === 'curve' && start.past === null && start.strength < STRAIGHT;
  const along = straight ? null : pullAlong(start, share, pace);
  const sides = new Map<-1 | 1, (to: number) => Ease>();
  const side = (balance: -1 | 1): ((to: number) => Ease) => {
    const known = sides.get(balance) ?? pullAlong({ ...(start as Extract<BendStart, { kind: 'curve' }>), balance, strength: 0 }, share, pace);
    sides.set(balance, known);
    return known;
  };
  return (to) => (to === here ? pace : (along ?? side(to < here ? -1 : 1))(to));
}

/** Where in the spread a pace starts a piece: never before the first. */
export const startAt = (pace: Ease, share: number): number => Math.max(0, readerOf()(pace, share));

/**
 * A piece walked by the keys, `unit` of the spread a step: whole steps from where it stood, so as many back give the
 * pace it had. Where the pace can follow no farther it goes on from what it reached, not from where it was sent.
 */
export function walkOf(pace: Ease, share: number, unit: number): (steps: number) => Ease {
  const pull = pullOf(pace, share);
  const here = startAt(pace, share);
  let at = 0;
  return (steps) => {
    const to = at + steps === 0 ? here : Math.max(0, here + (at + steps) * unit);
    const next = pull(to);
    const reached = startAt(next, share);
    at = Math.abs(reached - to) < REACHED ? at + steps : (reached - here) / unit;
    return next;
  };
}

// ----------------------------------------------------------------------------------------------- a seed, and text

/** A seed for another random order: one that puts the pieces in an order they do not have (where there is another). */
export function otherSeed(stagger: Stagger, count: number): number {
  const order = (seed: number | undefined): string => staggerRanks(count, 'random', seed).join();
  const now = order(stagger.seed);
  let seed = 0;
  for (let tries = 0; tries < 20; tries++) {
    seed = Math.floor(Math.random() * 1e6);
    if (order(seed) !== now) break;
  }
  return seed;
}

const least = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0;

/**
 * The stagger a text holds: one written by JSON, or an easing alone, which is a pace for the stagger there is. Null for
 * anything else.
 */
export function readStagger(text: string, now: Stagger): Stagger | null {
  const alone = parseEase(text);
  if (alone !== null) return { ...now, pace: alone };
  try {
    const read = JSON.parse(text) as Partial<Record<keyof Stagger, unknown>> | null;
    const pace = typeof read?.pace === 'string' ? parseEase(read.pace) : null;
    const order = ORDERS.find((o) => o === read?.order);
    if (!read || pace === null || !order || !least(read.gap)) return null;
    return {
      gap: read.gap,
      order,
      pace,
      ...(typeof read.seed === 'number' ? { seed: read.seed } : {}),
      ...(least(read.most) ? { most: read.most } : {}),
    };
  } catch {
    return null;
  }
}
