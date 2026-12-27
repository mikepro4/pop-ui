// The timeline's arithmetic, apart from React and the page: where a moment stands in the lanes and back, frames,
// the ruler's steps at the piece's own rate, keys too close to tell apart, the faint line of a value, the rows in view,
// and the easing keys that edit a key's arriving and leaving sides. What a dragged moment holds to is in snap.ts. Pure
// functions, safe on a server.

import { bezierOf, kindOf, spell } from '../time/ease.ts';
import type { Bezier, Ease, EaseKind, Key, TimeModel, Track } from '../time/types.ts';

/** Room kept in the lanes before 0 and after the length, in the timeline's own pixels. */
export const INSET = 12;
/** Keys nearer than this many pixels are drawn as one run. */
export const RUN_PX = 10;
export const ZOOM_MIN = 1;
export const ZOOM_MAX = 16;
/** −, + and the keys zoom by this much a press. */
export const ZOOM_STEP = 1.5;

export const clamp = (n: number, lo: number, hi: number): number => (n < lo ? lo : n > hi ? hi : n);

/** The lanes' width at a zoom: the room beside the names, times the zoom, never under 120 px. */
export function laneWidth(room: number, zoom: number): number {
  return Math.max(120, room) * clamp(zoom, ZOOM_MIN, ZOOM_MAX);
}

/** Pixels a second, for lanes of `width` holding `length` seconds between their two insets. */
export function pixelsPerSecond(width: number, length: number): number {
  return Math.max(1, width - 2 * INSET) / Math.max(length, 1e-6);
}

export const xOf = (t: number, pps: number): number => INSET + t * pps;
export const tOf = (x: number, pps: number): number => (x - INSET) / pps;

/** The nearest frame of `fps` to t. */
export function onFrame(t: number, fps: number): number {
  if (!(fps > 0)) return t;
  return Math.round(t * fps) / fps + 0;
}

const writers = new Map<string, Intl.NumberFormat>();
/** A number in a language's figures, with so many decimals at least and at most. (What writes it is made once: while it
 *  plays, a value of every row is written at each frame.) */
export function inFigures(n: number, least: number, most: number, locale?: string): string {
  const key = `${locale}|${least}|${most}`;
  let writer = writers.get(key);
  if (!writer) writers.set(key, (writer = new Intl.NumberFormat(locale, { minimumFractionDigits: least, maximumFractionDigits: most })));
  return writer.format(n + 0);
}

/** A moment written as the clock and the names write it: seconds to two decimals, in the document's language. */
export const seconds = (t: number, locale?: string): string => inFigures(t, 2, 2, locale);

/**
 * The whole number of frames a second that counting uses: a fractional rate (23.976, 29.97, 59.94) is counted at its
 * nominal rate (24, 30, 60), as film does, while every moment stays on the piece's own frames.
 */
export const nominal = (fps: number): number => Math.max(1, Math.round(fps));

/** mm:ss:ff, the frames counted at the nominal rate. */
export function timecode(t: number, fps: number): string {
  const rate = nominal(fps);
  const frames = Math.max(0, Math.round(t * fps));
  const pad = (n: number): string => String(n).padStart(2, '0');
  const seconds$ = Math.floor(frames / rate);
  return [Math.floor(seconds$ / 60), seconds$ % 60, frames % rate].map(pad).join(':');
}

/** The divisors of n, smallest first. */
function divisors(n: number): number[] {
  const out: number[] = [];
  for (let d = 1; d <= n; d += 1) if (n % d === 0) out.push(d);
  return out;
}

/** Steps of whole seconds the ruler counts in once a frame step would crowd it. */
const SECOND_STEPS = [1, 2, 5, 10, 30, 60, 120, 300, 600, 1800, 3600];

/** What the ruler draws at a scale: a number every `major` frames, a tick every `minor` frames; `frames` while it counts frames. */
export type RulerSteps = { major: number; minor: number; frames: boolean };

/**
 * The ruler's steps at the piece's own rate. The major step is the least divisor of the rate whose numbers stand at
 * least 150 px apart (counting frames), else the least whole-second step whose numbers stand at least 110 px apart.
 * A piece of a `length` that ends before its second number, as a short one does in a phone's lanes, has them nearer: as
 * near as 56 px. The minor step is the finest divisor of the major that is at least 5 px wide (a tick a frame once a frame is 5 px).
 */
export function rulerSteps(pps: number, fps: number, length = Infinity): RulerSteps {
  const rate = nominal(fps);
  const frame = pps / fps;
  let major = 0;
  let frames = false;
  for (const d of divisors(rate)) {
    if (d === rate) break;
    if (d * frame >= 150) {
      major = d;
      frames = true;
      break;
    }
  }
  if (!major) {
    const s = SECOND_STEPS.find((n) => n * pps >= 110) ?? SECOND_STEPS[SECOND_STEPS.length - 1]!;
    major = ((s > length && SECOND_STEPS.findLast((n) => n <= length && n * pps >= 56)) || s) * rate;
  }
  const minor = divisors(major).find((d) => d * frame >= 5) ?? major;
  return { major, minor, frames };
}

/** A number of the ruler at a frame, as a label: "1s", "1.5s", "12f", or timecode. */
export function rulerLabel(frame: number, fps: number, format: 'seconds' | 'timecode', words: { s: string; f: string }, locale?: string): string {
  if (format === 'timecode') return timecode(frame / fps, fps);
  const rate = nominal(fps);
  const second = Math.floor(frame / rate);
  const within = frame % rate;
  const n = (v: number, digits = 0): string => inFigures(v, 0, digits, locale);
  if (within === 0) return `${n(second)}${words.s}`;
  return within * 2 === rate ? `${n(second + 0.5, 1)}${words.s}` : `${within}${words.f}`;
}

/** Beats are drawn while one is at least this wide, in pixels: nearer, their lines are a wash. */
const BEAT_LEAST = 6;
/** With the beats gone, the bars' lines stand at least this far apart: as four beats to a bar did just before. */
const BARS_LEAST = 24;

/**
 * What is drawn of a tempo whose beat is `beatPx` wide: every beat and every bar while there is room for the beats, and
 * past that the bars alone, each, or every second, fourth, eighth …, the first that leaves room between two lines. So
 * the grid thins as music counts, and at no scale does it fill the lanes.
 */
export function beatLines(beatPx: number, perBar: number): { beats: boolean; bars: number } {
  const beats = beatPx >= BEAT_LEAST;
  let bars = 1;
  if (!beats && beatPx > 0) while (beatPx * perBar * bars < BARS_LEAST) bars *= 2;
  return { beats, bars };
}

/** The first moment at or after 0 of something that comes back every `period` seconds and was at `first`. */
export function phaseOf(first: number, period: number): number {
  const over = first % period;
  return over < 0 ? over + period : over + 0;
}

/** A key's shape, from the kind of the easing it arrives with: the value jumps (square), runs straight (circle) or eases (diamond). */
export type KeyShape = 'diamond' | 'circle' | 'square';

export function shapeOf(kind: EaseKind): KeyShape {
  if (kind === 'linear') return 'circle';
  if (kind === 'hold' || kind === 'steps') return 'square';
  return 'diamond';
}

/** Whether the model can follow a spelling (text it cannot read plays straight and is marked). */
export function canFollow(ease: Ease): boolean {
  return typeof ease === 'string' && (ease === 'linear' || kindOf(ease) !== 'linear');
}

/** Keys in a row of the lanes, grouped where neighbours stand nearer than RUN_PX: a group of one is a key alone. */
export function runsOf<K extends { t: number }>(sorted: readonly K[], pps: number): K[][] {
  const out: K[][] = [];
  let run: K[] = [];
  for (const k of sorted) {
    const last = run[run.length - 1];
    if (last && (k.t - last.t) * pps < RUN_PX) run.push(k);
    else {
      if (run.length) out.push(run);
      run = [k];
    }
  }
  if (run.length) out.push(run);
  return out;
}

/**
 * The faint line of how a track's value runs, as an SVG path in seconds across (0 to length) and shares up (0 at the
 * top, 1 at the foot), from its least value to its most. Read from the model: two points for a straight stretch, an
 * upright jump for a held one, and a point every 1.5 px of the lanes elsewhere, so it shows exactly what plays.
 */
export function valuePath(track: Track, length: number, pps: number, model: Pick<TimeModel, 'valueAt'>): string {
  const keys = track.keys.filter((k) => Number.isFinite(k.t) && Number.isFinite(k.v)).slice().sort((a, b) => a.t - b.t);
  if (!keys.length) return '';
  const points: [number, number][] = [];
  const first = keys[0]!;
  points.push([0, first.v], [clamp(first.t, 0, length), first.v]);
  for (let i = 1; i < keys.length; i += 1) {
    const a = keys[i - 1]!;
    const b = keys[i]!;
    const kind = kindOf(b.ease);
    if (b.t - a.t <= 0) {
      points.push([b.t, b.v]);
      continue;
    }
    if (kind === 'linear' && b.ease !== 'smooth' && !isNaN(a.v)) {
      points.push([b.t, b.v]);
    } else if (kind === 'hold') {
      points.push([b.t, a.v], [b.t, b.v]);
    } else {
      const n = Math.max(2, Math.ceil(((b.t - a.t) * pps) / 1.5));
      for (let j = 1; j <= n; j += 1) {
        const t = a.t + ((b.t - a.t) * j) / n;
        points.push([t, j === n ? b.v : model.valueAt(track, t)]);
      }
    }
  }
  const last = keys[keys.length - 1]!;
  points.push([Math.max(length, last.t), last.v]);
  let lo = Infinity;
  let hi = -Infinity;
  for (const [, v] of points) {
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  const up = (v: number): number => (hi - lo > 1e-12 ? (hi - v) / (hi - lo) : 0.5);
  const r = (n: number): string => String(Math.round(n * 1e4) / 1e4);
  return points.map(([t, v], i) => `${i ? 'L' : 'M'}${r(t)} ${r(up(v))}`).join('');
}

/** Rows' tops from their heights: tops[i] is where row i starts, tops[n] the whole height. */
export function topsOf(heights: readonly number[]): number[] {
  const tops = [0];
  for (const h of heights) tops.push(tops[tops.length - 1]! + h);
  return tops;
}

/**
 * The rows to draw: all of them up to 40, else those in view and `extra` either side. Returns [from, to) indexes.
 */
export function rowsInView(tops: readonly number[], scrollTop: number, height: number, extra = 6, all = 40): [number, number] {
  const n = tops.length - 1;
  if (n <= all) return [0, n];
  const find = (y: number): number => {
    let lo = 0;
    let hi = n;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (tops[mid + 1]! <= y) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  };
  const from = Math.max(0, find(scrollTop) - extra);
  const to = Math.min(n, find(scrollTop + Math.max(height, 0)) + 1 + extra);
  return [from, to];
}

/**
 * The moment a ⌥ drag stretches the chosen keys about: the earliest of them (the key table's rule). When the key held
 * is itself the earliest, stretching about it could change nothing, so the stretch is about the chosen key farthest
 * in time from the one held.
 */
export function stretchAnchor(times: readonly number[], held: number): number {
  const earliest = Math.min(...times);
  if (Math.abs(held - earliest) > 1e-9) return earliest;
  return times.reduce((far, t) => (Math.abs(t - held) > Math.abs(far - held) ? t : far), held);
}

/**
 * Times of keys stretched about `anchor` so the key held lands at `to`: every other chosen key keeps its share of the
 * distance, and none passes 0 or `length`. Returns the factor used.
 */
export function stretchFactor(times: readonly number[], anchor: number, held: number, to: number, length: number): number {
  const span = held - anchor;
  if (Math.abs(span) < 1e-9) return 1;
  let factor = (to - anchor) / span;
  // No key crosses the anchor or leaves the length.
  factor = Math.max(factor, 1e-3);
  for (const t of times) {
    const d = t - anchor;
    if (d > 0) factor = Math.min(factor, (length - anchor) / d);
    if (d < 0) factor = Math.min(factor, anchor / -d);
  }
  return factor;
}

/** How far a handle reaches along time for the easing keys' ease in and ease out: a third of the gap. */
const REACH = 1 / 3;

/** The handles of an easing to bend, or the straight line for one that has none (a spring, steps, a curve of points). */
const handlesOf = (ease: Ease): Bezier => bezierOf(ease) ?? [0, 0, 1, 1];

/** The side arriving at a key slows into it: the second handle flat at the end. */
export function arriveSlowly(ease: Ease): Ease {
  const b = handlesOf(ease);
  return spell([b[0], b[1], 1 - REACH, 1]);
}

/** The side leaving a key slows out of it: the first handle flat at the start (written on the next key's easing). */
export function leaveSlowly(ease: Ease): Ease {
  const b = handlesOf(ease);
  return spell([REACH, 0, b[2], b[3]]);
}

/** Keys of a track sorted by time, then id: how the model reads them. */
export function sortedKeys(keys: readonly Key[]): Key[] {
  return keys.filter((k) => Number.isFinite(k.t)).slice().sort((a, b) => a.t - b.t || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}
