// Reading a track at a moment.
//
// Keys are read in the order of their times; two at one moment in the order of their ids, and the later one is the
// one reached. A key counts as reached when its time is at most SAME_MOMENT after the moment read. Before the first key
// the value is the first key's; after the last, the last key's. Between two keys a and b the value goes from a.v to
// b.v along b's easing over the span b.t − a.t (a key's easing is the one its value ARRIVES with).
//
// `smooth` reads more than its two keys. Spans that arrive by `smooth` and take time form a run, and the run is one
// cubic Hermite curve through its keys. The slope at an inner key is the harmonic mean of the slopes either side,
// weighted by the spans' lengths (Fritsch and Butland), and 0 where the value turns or rests, so no span passes its
// keys. The slope at an end of the run comes from the end span and the one inwards of it, as a three-point curve
// would end, kept to the end span's direction and, where the run turns, within three times its slope.

import { bezierOf, easeAt, kindOf } from './ease.ts';
import { bezierSlope } from './bezier.ts';
import type { Key, Track } from './types.ts';

/** Two moments nearer than this, in seconds, are one: far less than a frame at 60 a second. */
export const SAME_MOMENT = 0.00001;

type Num = Key<number>;

const byTime = <V>(a: Key<V>, b: Key<V>): number => a.t - b.t || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);

type Order = { length: number; keys: readonly Key<unknown>[] };
const numberOrders = new WeakMap<readonly Key<unknown>[], Order>();
const valueOrders = new WeakMap<readonly Key<unknown>[], Order>();

/**
 * The keys in the order they are reached, worked out once per keys array: a track's keys are treated as read-only
 * (applyMoves returns new arrays), so a changed array is a new array.
 */
function ordered<V>(track: Track<V>, cache: WeakMap<readonly Key<unknown>[], Order>, keep: (key: Key<V>) => boolean): readonly Key<V>[] {
  const keys = track.keys;
  const known = cache.get(keys);
  if (known && known.length === keys.length) return known.keys as readonly Key<V>[];
  const out = keys.filter((k) => finite(k.t) && keep(k)).sort(byTime);
  cache.set(keys, { length: keys.length, keys: out });
  return out;
}

const numbers = (track: Track): readonly Num[] => ordered(track, numberOrders, (k) => finite(k.v));
const anyValue = <V>(track: Track<V>): readonly Key<V>[] => ordered(track, valueOrders, () => true);

/** The index of the last key reached at t, or −1 before the first. */
function reachedAt<V>(keys: readonly Key<V>[], t: number): number {
  let lo = 0;
  let hi = keys.length;
  const edge = t + SAME_MOMENT;
  // The first key not reached, by halving: keys are sorted by time.
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (keys[mid]!.t <= edge) lo = mid + 1;
    else hi = mid;
  }
  return lo - 1;
}

/** Whether the span arriving at key i belongs to a smooth run. */
function smoothInto(keys: readonly Num[], i: number): boolean {
  const k = keys[i];
  const prev = keys[i - 1];
  return k !== undefined && prev !== undefined && k.ease === 'smooth' && k.t - prev.t > SAME_MOMENT;
}

/** The slope at an inner key of a run: d0 over h0 seconds before it, d1 over h1 after. */
function innerSlope(h0: number, d0: number, h1: number, d1: number): number {
  if (d0 === 0 || d1 === 0 || d0 > 0 !== d1 > 0) return 0;
  const a = 2 * h1 + h0;
  const b = h1 + 2 * h0;
  return (a + b) / (a / d0 + b / d1);
}

/** The slope at an end of a run, from the end span (h, d) and the one inwards of it (h1, d1). */
function endSlope(h: number, d: number, h1: number, d1: number): number {
  if (d === 0) return 0;
  const m = ((2 * h + h1) * d - h * d1) / (h + h1);
  if (m === 0 || m > 0 !== d > 0) return 0;
  if (d > 0 !== d1 > 0 && Math.abs(m) > Math.abs(3 * d)) return 3 * d;
  return m;
}

/** The value on a smooth run between keys a and b at t; `l` is the run's key before a and `r` after b, where it goes on. */
function smoothBetween(l: Num | undefined, a: Num, b: Num, r: Num | undefined, t: number): number {
  const h = b.t - a.t;
  const s = (t - a.t) / h;
  if (!(s > 0)) return a.v;
  if (s >= 1) return b.v;
  const d = (b.v - a.v) / h;
  let ma = d;
  let mb = d;
  if (l) {
    const hl = a.t - l.t;
    const dl = (a.v - l.v) / hl;
    ma = innerSlope(hl, dl, h, d);
    if (!r) mb = endSlope(h, d, hl, dl);
  }
  if (r) {
    const hr = r.t - b.t;
    const dr = (r.v - b.v) / hr;
    mb = innerSlope(h, d, hr, dr);
    if (!l) ma = endSlope(h, d, hr, dr);
  }
  const s2 = s * s;
  const s3 = s2 * s;
  return (2 * s3 - 3 * s2 + 1) * a.v + (s3 - 2 * s2 + s) * h * ma + (3 * s2 - 2 * s3) * b.v + (s3 - s2) * h * mb;
}

/** The value of a track at t. NaN when the track holds no key with a number. */
export function valueAt(track: Track, t: number): number {
  const keys = numbers(track);
  if (!keys.length) return NaN;
  const i = reachedAt(keys, t);
  if (i < 0) return keys[0]!.v;
  const a = keys[i]!;
  const b = keys[i + 1];
  if (!b) return a.v;
  const span = b.t - a.t;
  if (b.ease === 'smooth' && span > SAME_MOMENT) {
    const l = smoothInto(keys, i) ? keys[i - 1] : undefined;
    const r = smoothInto(keys, i + 2) ? keys[i + 2] : undefined;
    return smoothBetween(l, a, b, r, t);
  }
  return a.v + (b.v - a.v) * easeAt(b.ease, span > 0 ? (t - a.t) / span : 1, span);
}

const STEP = 0.0001;

/**
 * Units a second at t: the slope of valueAt. Exact for linear, hold and steps (0) and cubic-bezier; a central
 * difference of 0.0001 s for springs, curves through points, smooth runs and wherever a curve stands upright.
 */
export function speedAt(track: Track, t: number): number {
  const keys = numbers(track);
  const i = reachedAt(keys, t);
  const a = keys[i];
  const b = keys[i + 1];
  if (!a || !b) return 0;
  const span = b.t - a.t;
  if (!(span > SAME_MOMENT)) return 0;
  const kind = kindOf(b.ease);
  if (kind === 'linear') return (b.v - a.v) / span;
  if (kind === 'hold' || kind === 'steps') return 0;
  const handles = kind === 'curve' ? bezierOf(b.ease) : null;
  if (handles) {
    const slope = bezierSlope(handles[0], handles[1], handles[2], handles[3], (t - a.t) / span);
    if (Number.isFinite(slope)) return (slope * (b.v - a.v)) / span;
  }
  return (valueAt(track, t + STEP) - valueAt(track, t - STEP)) / (2 * STEP);
}

/** A value that steps (a choice, a word): the last key at or before t; before the first, the first. */
export function heldAt<V>(track: Track<V>, t: number): V | undefined {
  const keys = anyValue(track);
  if (!keys.length) return undefined;
  const i = reachedAt(keys, t);
  return keys[Math.max(0, i)]!.v;
}

/** The key at t (within SAME_MOMENT; of two there, the later), the last before it and the first after. */
export function keysNear<V>(track: Track<V>, t: number): { before: Key<V> | null; here: Key<V> | null; after: Key<V> | null } {
  const keys = anyValue(track);
  let before: Key<V> | null = null;
  let here: Key<V> | null = null;
  let after: Key<V> | null = null;
  for (const k of keys) {
    if (k.t < t - SAME_MOMENT) before = k;
    else if (k.t <= t + SAME_MOMENT) here = k;
    else {
      after = k;
      break;
    }
  }
  return { before, here, after };
}
