// Where the curve editor draws things: the graph's frame (time across, a value's range up), a value's curve read
// every 1.5 px with its jumps upright, its keys and the handles of the segment in hand, in the value graph or the
// speed graph. One function for the render and for a drag's every frame, so the two always agree.
import { kindOf } from '../time/ease.ts';
import type { Ease, Key, TimeModel, Track } from '../time/types.ts';
import { jumpsOf, polyline, readerOf, READ_EVERY, traceEase } from './ease-draw.ts';
import { handlesOf, ordered, segmentInto, speedsOf, type Segment } from './curve-math.ts';

/** Room at each end of the time, and above and below the values, in pixels. */
export const PAD_X = 16;
export const PAD_Y = 18;

export type Range = { low: number; high: number };
export type Frame = { width: number; height: number; length: number };

export const xOf = (f: Frame, t: number): number => PAD_X + (t / f.length) * (f.width - 2 * PAD_X);
export const tOf = (f: Frame, x: number): number => ((x - PAD_X) / (f.width - 2 * PAD_X)) * f.length;
export const yOf = (f: Frame, r: Range, v: number): number => f.height - PAD_Y - ((v - r.low) / (r.high - r.low || 1)) * (f.height - 2 * PAD_Y);
export const vOf = (f: Frame, r: Range, y: number): number => r.low + ((f.height - PAD_Y - y) / (f.height - 2 * PAD_Y)) * (r.high - r.low);
/** Seconds a pixel, and units a pixel. */
export const secondsPerPx = (f: Frame): number => f.length / Math.max(1, f.width - 2 * PAD_X);
export const unitsPerPx = (f: Frame, r: Range): number => (r.high - r.low) / Math.max(1, f.height - 2 * PAD_Y);

/** A key's shape, as the timeline draws it: linear a circle, hold and steps a square, the rest a diamond; the first a circle. */
export function shapeOf(key: Key, first: boolean): 'diamond' | 'circle' | 'square' {
  if (first) return 'circle';
  const kind = kindOf(key.ease);
  if (kind === 'linear') return 'circle';
  if (kind === 'hold' || kind === 'steps') return 'square';
  return 'diamond';
}

/**
 * The speed of a segment at p of its time, in units a second. Inside hold and steps it is 0 (the value stands still
 * between its jumps, as speedAt reads it); elsewhere the easing's slope by a small difference that never reaches
 * across a jump (one-sided beside a cut). A jump itself has no finite speed: it is drawn upright, never read.
 */
function speedIn(read: (e: Ease, p: number, s?: number) => number, seg: Segment, p: number): number {
  if (!(seg.dt > 0)) return 0;
  const kind = kindOf(seg.b.ease);
  if (kind === 'hold' || kind === 'steps') return 0;
  const step = 1e-4;
  let lo = Math.max(0, p - step);
  let hi = Math.min(1, p + step);
  for (const j of jumpsOf(seg.b.ease)) {
    if (j > lo && j <= p) lo = j;
    if (j > p && j < hi) hi = j - 1e-9;
  }
  if (!(hi > lo)) return 0;
  const slope = (read(seg.b.ease, hi, seg.dt) - read(seg.b.ease, lo, seg.dt)) / (hi - lo);
  const speed = (slope * seg.dv) / seg.dt;
  return Number.isFinite(speed) ? speed : 0;
}

/** The value or the speed of a track read along the graph: values at keys' easings, with a preview worn by one key. */
function swapped(keys: readonly Key[], wear?: { key: string; ease: Ease } | null): Key[] {
  return wear ? keys.map((k) => (k.id === wear.key ? { ...k, ease: wear.ease } : k)) : [...keys];
}

/** The least and the most a track reaches over the graph's time, in value or in speed; never a room of 0. */
export function rangeOf(keys: readonly Key[], mode: 'value' | 'speed', model?: TimeModel, wear?: { key: string; ease: Ease } | null): Range {
  const read = readerOf(model);
  const ks = swapped(keys, wear);
  let low = Infinity;
  let high = -Infinity;
  const see = (v: number): void => {
    if (!Number.isFinite(v)) return;
    if (v < low) low = v;
    if (v > high) high = v;
  };
  if (mode === 'speed') see(0);
  for (const k of ks) if (mode === 'value') see(k.v);
  for (let i = 1; i < ks.length; i++) {
    const seg = segmentInto(ks, i)!;
    for (let j = 0; j <= 48; j++) {
      const p = j / 48;
      see(mode === 'value' ? seg.a.v + seg.dv * read(seg.b.ease, p, seg.dt) : speedIn(read, seg, p));
    }
  }
  if (!Number.isFinite(low)) return { low: 0, high: 1 };
  if (high - low < 1e-9) {
    const pad = Math.abs(high) > 0 ? Math.abs(high) * 0.5 : 1;
    return { low: low - pad, high: high + pad };
  }
  return { low, high };
}

/** The path of a whole track: flat before its first key and after its last, each segment read every 1.5 px. */
export function trackPath(keys: readonly Key[], f: Frame, r: Range, mode: 'value' | 'speed', model?: TimeModel, wear?: { key: string; ease: Ease } | null, only?: number): string {
  const read = readerOf(model);
  const ks = swapped(keys, wear);
  if (ks.length === 0) return '';
  const points: [number, number][] = [];
  const first = ks[0]!;
  const last = ks[ks.length - 1]!;
  const y = (v: number): number => yOf(f, r, v);
  /** Outside its keys a value stands still: at a key's height, or at a speed of 0. */
  const still = (t: number, v: number): [number, number] => [xOf(f, t), y(mode === 'value' ? v : 0)];
  if (only === undefined) points.push(still(Math.min(0, first.t), first.v), still(first.t, first.v));
  for (let i = 1; i < ks.length; i++) {
    if (only !== undefined && i !== only) continue;
    const seg = segmentInto(ks, i)!;
    const left = xOf(f, seg.a.t);
    const right = xOf(f, seg.b.t);
    if (mode === 'value') {
      const traced = traceEase(read, seg.b.ease, left, right, (e) => y(seg.a.v + seg.dv * e), seg.dt);
      points.push(...(traced.points as [number, number][]));
    } else {
      // The speed read every 1.5 px; at each jump of the value, an upright line to the top of the graph and back.
      const count = Math.max(2, Math.ceil((right - left) / READ_EVERY));
      const jumps = seg.dv === 0 ? [] : jumpsOf(seg.b.ease);
      let next = 0;
      for (let j = 0; j <= count; j++) {
        const p = j / count;
        while (next < jumps.length && jumps[next]! <= p) {
          const x = left + (right - left) * jumps[next]!;
          const before = y(speedIn(read, seg, Math.max(0, jumps[next]! - 2e-4)));
          const edge = seg.dv > 0 ? 0 : f.height;
          points.push([x, before], [x, edge], [x, before]);
          next++;
        }
        points.push([left + (right - left) * p, y(speedIn(read, seg, p))]);
      }
    }
  }
  if (only === undefined) points.push(still(last.t, last.v), still(Math.max(f.length, last.t), last.v));
  return polyline(points);
}

export type Placed = { id: string; x: number; y: number; shape: 'diamond' | 'circle' | 'square'; tie: boolean };
export type HandleAt = { x: number; y: number; ax: number; ay: number };

/** Where a track's keys stand: at their value, or in the speed graph at the speed arriving at them (leaving, for the first). */
export function placeKeys(keys: readonly Key[], f: Frame, r: Range, mode: 'value' | 'speed', model?: TimeModel): Placed[] {
  const read = readerOf(model);
  /** A segment's speed at one end: from its handles for a curve, else read (0 inside hold and steps). */
  const endSpeed = (seg: Segment, end: 'in' | 'out'): number => {
    const kind = kindOf(seg.b.ease);
    const v = kind === 'curve' || kind === 'linear' ? (end === 'in' ? speedsOf(seg, handlesOf(seg.b.ease)).inSpeed : speedsOf(seg, handlesOf(seg.b.ease)).outSpeed) : speedIn(read, seg, end === 'in' ? 1 : 0);
    return Number.isFinite(v) ? v : 0;
  };
  return keys.map((k, i) => {
    let v = k.v;
    if (mode === 'speed') {
      const into = segmentInto(keys, i);
      const leaving = segmentInto(keys, i + 1);
      v = into ? endSpeed(into, 'in') : leaving ? endSpeed(leaving, 'out') : 0;
    }
    return { id: k.id, x: xOf(f, k.t), y: yOf(f, r, v), shape: shapeOf(k, i === 0), tie: Boolean(k.tie) };
  });
}

/**
 * The two handles of the segment arriving at keys[index], with the key each arm starts from. In the value graph a
 * handle stands at (a.t + x·dt, a.v + y·dv); in the speed graph at its influence along the time and its speed.
 */
export function placeHandles(keys: readonly Key[], index: number, f: Frame, r: Range, mode: 'value' | 'speed', wear?: Ease | null): HandleAt[] | null {
  const seg = segmentInto(keys, index);
  if (!seg) return null;
  const ease = wear ?? seg.b.ease;
  const kind = kindOf(ease);
  if (kind !== 'curve' && kind !== 'linear') return null;
  const h = handlesOf(ease);
  if (mode === 'value') {
    return [
      { x: xOf(f, seg.a.t + h[0] * seg.dt), y: yOf(f, r, seg.a.v + h[1] * seg.dv), ax: xOf(f, seg.a.t), ay: yOf(f, r, seg.a.v) },
      { x: xOf(f, seg.a.t + h[2] * seg.dt), y: yOf(f, r, seg.a.v + h[3] * seg.dv), ax: xOf(f, seg.b.t), ay: yOf(f, r, seg.b.v) },
    ];
  }
  const s = speedsOf(seg, h);
  const out = Number.isFinite(s.outSpeed) ? s.outSpeed : 0;
  const inn = Number.isFinite(s.inSpeed) ? s.inSpeed : 0;
  return [
    { x: xOf(f, seg.a.t + s.outInfluence * seg.dt), y: yOf(f, r, out), ax: xOf(f, seg.a.t), ay: yOf(f, r, out) },
    { x: xOf(f, seg.b.t - s.inInfluence * seg.dt), y: yOf(f, r, inn), ax: xOf(f, seg.b.t), ay: yOf(f, r, inn) },
  ];
}

/** The lines of the time: every tenth of a second faint, whole and half seconds stronger, a frame's once a frame is over 8 px. */
export function timeLines(f: Frame, fps: number): { x: number; strong: boolean; frame: boolean }[] {
  const out: { x: number; strong: boolean; frame: boolean }[] = [];
  const pxPerSecond = 1 / secondsPerPx(f);
  const frames = pxPerSecond / fps > 8;
  const tenths = Math.floor(f.length * 10 + 1e-9);
  for (let i = 0; i <= tenths; i++) out.push({ x: xOf(f, i / 10), strong: i % 5 === 0, frame: false });
  if (frames) {
    const n = Math.floor(f.length * fps + 1e-9);
    for (let i = 0; i <= n; i++) {
      const t = i / fps;
      if (Math.abs(t * 10 - Math.round(t * 10)) < 1e-6) continue;
      out.push({ x: xOf(f, t), strong: false, frame: true });
    }
  }
  return out;
}

/** The value read off a track at a moment for a list of tracks (the overlaid values, each in its own range). */
export type Drawn = { id: string; d: string; range: Range };

export function drawTrack(track: Track, f: Frame, mode: 'value' | 'speed', model?: TimeModel): Drawn {
  const range = rangeOf(ordered(track), mode, model);
  return { id: track.id, d: trackPath(ordered(track), f, range, mode, model), range };
}
