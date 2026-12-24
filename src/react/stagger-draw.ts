// What a stagger pad draws and stores, worked out from the time model alone (no React here): when each piece starts, as
// bars or as ticks; what the pace becomes when one of them is pulled; and a stagger as text, for the clipboard.
//
// Every bar stands where staggerStarts says, so the picture and a film that reads the same function never differ.
//
// A piece pulled sideways bends the pace until it runs through that piece's new start: the pace keeps its balance (a
// spring its felt length) and gets the strength (a spring the bounce) that takes it there, found by halving; with none
// left it is a straight line, and goes on to the other side. That line of strengths is read once, as the hand takes
// hold, so a frame of the drag costs a few reads. Where nothing reaches the hand, the pace stays at the nearest it can
// be, and where all of it lies the other way, at what it was. A bend starts from the feel nearest the pace, which is
// found to about a thousandth: so a piece may drift that much against the hand before it goes with it, and still goes.
//
// A hold, steps and a curve of several pieces (a bounce) have no one strength: a bar of theirs is met by a plain curve,
// so their first move changes the pace whole. So does the first move of some bars of a spring of half a bounce or more,
// which passes a place many times, and of a pace that winds up, whose first pieces wait at the first start.
import { parseEase } from '../time/ease.ts';
import { staggerPlan, staggerRanks, staggerStarts, type Stagger, type StaggerOrder } from '../time/stagger.ts';
import type { Ease } from '../time/types.ts';
import { bendStart, bent, FADE_PX, STRENGTH_PX, type BendStart } from './ease-bend.ts';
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
/** Two starts this near one another are one to the eye, as a share of the spread: a pace that brings a piece so near to
 *  where it was sent has reached it, and one that takes it back by no more has not turned back. */
const REACHED = 0.002;
/** How much strength a curve's own shape takes to fade into its feel's: read that far past the ends of the strengths, so
 *  the least of them is a straight line however near it the pace began. */
const FADES = FADE_PX / STRENGTH_PX;
const LINE = bendStart(readerOf(), 'linear') as Extract<BendStart, { kind: 'curve' }>;

/** How much farther a way of the strengths has to take a piece to be worth a leap of the pace. */
const FARTHER = 0.1;
/** A straight pace that starts the piece this near the farthest its own balance does is the end of its reach. */
const LEVEL = 0.01;
/** A pace that starts no piece farther than this from where a straight one does is as good as straight: a piece that its
 *  own balance hardly takes along goes through the straight line, to the other side. */
const NEAR = 0.04;
/** Where a pace is held against the straight one. */
const PLACES = Array.from({ length: 19 }, (_, i) => (i + 1) / 20);

type Read = { n: number; v: number };
/** What a hand on a piece gives: the pace that starts it `to` of the way through the spread, or as near as it can. */
export type StaggerPull = (to: number) => Ease;

/**
 * The bends of a pace that keep its balance (or a spring's felt length): one for each strength (or bounce) from the
 * least to the most, `now` being the pace's own. `past` goes on from the least, where the pace is straight.
 *
 * Later or earlier, a piece goes one way from the pace's own strength, up or down, and never from one to the other: the
 * way that takes it farther. So the piece in hand goes with the hand, also where a bouncy spring passes a place many times.
 * The others need not: where a pace turns back on itself on its way (a very bouncy spring, some of the presets of several
 * bends), one step of the hand can still move them far.
 */
function pullAlong(start: BendStart, share: number, pace: Ease, past: StaggerPull | null): StaggerPull {
  const now = start.kind === 'spring' ? start.bounce : start.strength;
  const [least, most] = start.kind === 'spring' ? [0, 0.9] : [Math.min(0, now - FADES), Math.max(1, now + FADES)];
  const at = (n: number): Ease => bent(start, 0, (now - n) * STRENGTH_PX);
  const read = readerOf();
  const value = (n: number): Read => ({ n, v: read(at(n), share) });
  const own = value(now);
  const reads = Array.from({ length: READS + 1 }, (_, i) => value(least + ((most - least) * i) / READS));
  const heights = reads.map((r) => r.v);
  if (Math.max(...heights) - Math.min(...heights) < GIVES) return () => pace;

  const nearLine = past !== null && PLACES.every((p) => Math.abs(read(pace, p) - p) <= NEAR);

  /** The way for a piece that goes later (1) or earlier (-1): its reads from the pace's own to the farthest of them, and
   *  what goes on from there. */
  const wayOf = (sign: 1 | -1): { way: readonly Read[]; on: StaggerPull } => {
    const by = (r: Read): number => (r.v - own.v) * sign;
    const [down, up] = [reads.filter((r) => r.n < now).reverse(), reads.filter((r) => r.n > now)].map((rest) => {
      const way = [own, ...rest];
      // Past a place where it turns back only for a good deal more: there the pace has to leap.
      let end = 0;
      let back = false;
      for (let i = 1; i < way.length; i++) {
        const more = by(way[i]!) - by(way[end]!);
        if (more > (back ? FARTHER : 0)) [end, back] = [i, false];
        else if (more < -REACHED) back = true;
      }
      // One that takes the piece no farther than that is no way.
      if (by(way[end]!) < REACHED) end = 0;
      const last = way.length - 1;
      const straight = past !== null && way[last]!.n <= 0 && by(way[last]!) > Math.max(GIVES, by(way[end]!) - LEVEL);
      const held = at(way[end]!.n);
      const far = straight ? 1 : by(way[end]!);
      return {
        whole: way,
        way: straight ? way : way.slice(0, end + 1),
        on: straight ? past : () => held,
        far,
        goes: far > 0 && by(way[1]!) > 0 ? far + FARTHER : far,
      };
    });
    const far = Math.max(down!.far, up!.far);
    if (nearLine && far < FARTHER && (read(past!(sign > 0 ? 1 : 0), share) - own.v) * sign > far + FARTHER) return { way: down!.whole, on: past! };
    return down!.goes > up!.goes ? down! : up!;
  };
  const ways = { later: wayOf(1), earlier: wayOf(-1) };
  return (to) => {
    const { way, on } = to < own.v ? ways.earlier : ways.later;
    // The first stretch of it in which the pace passes through `to`.
    const i = way.findIndex((r, k) => k > 0 && (way[k - 1]!.v - to) * (r.v - to) <= 0);
    if (i < 0) return on(to);
    let [from, till] = [way[i - 1]!, way[i]!];
    for (let k = 0; k < HALVINGS; k++) {
      const middle = value((from.n + till.n) / 2);
      if ((middle.v - to) * (from.v - to) <= 0) till = middle;
      else from = middle;
    }
    return at((from.n + till.n) / 2);
  };
}

/**
 * A hand on a piece `share` of the way through the order: the pace that starts it `to` of the way through the spread.
 *
 * For whoever draws the starts and lets one be pulled, as the pad's bars and ticks are: call it once as the hand takes
 * hold, then what it gave for each place the hand comes to, which is seconds after the first start over the spread (with
 * no spread there is nothing to pull). The share is the piece's rank (staggerRanks) less the least of the ranks, over
 * what lies between the least and the greatest. The pieces then start where staggerStarts has them at the pace it gives.
 *
 *   const pull = pullOf(stagger.pace, share);
 *   const next = { ...stagger, pace: pull((start + dx / pixelsPerSecond) / spread) };
 *
 * Where the piece already stands, the pace is what it was, to the letter. The pace keeps its balance down to no strength
 * at all, a straight line; that one has no side, and goes to the one the piece is pulled to. So a bar taken past even by
 * one drag comes back through it by the next.
 */
export function pullOf(pace: Ease, share: number): StaggerPull {
  const read = readerOf();
  const here = startAt(pace, share);
  const start = bendStart(read, pace);
  const sides = new Map<-1 | 1, StaggerPull>();
  const side: StaggerPull = (to) => {
    const balance = to < share ? -1 : 1;
    const known = sides.get(balance) ?? pullAlong({ ...LINE, balance }, share, pace, null);
    sides.set(balance, known);
    return known(to);
  };
  const curve = start.kind === 'curve';
  const straight = curve && start.past === null && start.strength < STRAIGHT;
  const pull = straight ? side : pullAlong(start, share, pace, curve ? side : null);
  return (to) => {
    const next = pull(to);
    // Toward the hand or not at all, and back where it stood the pace is what it was: a bounce's piece may stand farther
    // along than any plain curve takes it, and one that no strength takes farther is no reason to spell the pace anew.
    return (startAt(next, share) - here) * (to - here) <= 0 ? pace : next;
  };
}

/** Where in the spread a pace starts a piece: never before the first. */
export const startAt = (pace: Ease, share: number): number => Math.max(0, readerOf()(pace, share));

/**
 * A piece walked by the keys, `unit` of the spread a step: whole steps from where it stood, so as many back give the
 * pace it had. Where the pace can follow no farther it goes on from what it reached, not from where it was sent; one at
 * the first start already is not sent before it.
 */
export function walkOf(pace: Ease, share: number, unit: number): (steps: number) => Ease {
  const pull = pullOf(pace, share);
  const here = startAt(pace, share);
  let at = 0;
  return (steps) => {
    const sent = steps < 0 && here + at * unit <= 0 ? at : at + steps;
    const to = Math.max(0, here + sent * unit);
    const next = pull(to);
    const reached = startAt(next, share);
    at = Math.abs(reached - to) < REACHED ? sent : (reached - here) / unit;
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
 * The stagger a text holds: one written by JSON, its gap no longer than the pad's own goes, or an easing alone, which is
 * a pace for the stagger there is. Null for anything else.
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
      gap: Math.min(read.gap, GAP.max),
      order,
      pace,
      ...(typeof read.seed === 'number' ? { seed: read.seed } : {}),
      ...(least(read.most) ? { most: read.most } : {}),
    };
  } catch {
    return null;
  }
}
