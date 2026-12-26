// The curve editor's mathematics, free of React: the segments of a value, a segment's handles read both ways (the
// stored cubic-bezier, and After Effects' influence and speed at each key), the commands that ease every chosen key
// at once, a joined key's speed carried through, and a drag of keys held inside their neighbours. Every change is a
// list of KeyMove, each a key as the change leaves it.
import { bezierOf, kindOf, spell } from '../time/ease.ts';
import { stronger } from '../time/feel.ts';
import { SAME_MOMENT } from '../time/track.ts';
import type { Bezier, Ease, Key, KeyMove, Track } from '../time/types.ts';

/** The keys of a track in the order they are reached: by time, then by id. */
export function ordered(track: Track): Key[] {
  return [...track.keys].filter((k) => Number.isFinite(k.t) && Number.isFinite(k.v)).sort((a, b) => a.t - b.t || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/** A straight segment as a cubic-bezier: the handles at a third and two thirds, on the line. */
export const STRAIGHT: Bezier = [1 / 3, 1 / 3, 2 / 3, 2 / 3];
const Y_REACH = 4;
const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n));
/** Kept to four decimals, as a handle is stored. */
export const four = (n: number): number => Math.round(n * 10000) / 10000 + 0;

/** The handles a segment's easing is edited by: its own, or the straight line's for anything that has none. */
export function handlesOf(ease: Ease): Bezier {
  if (ease === 'linear') return STRAIGHT;
  return bezierOf(ease) ?? STRAIGHT;
}

/** A segment: the key it leaves, the key it arrives at (which holds its easing), and their gaps. */
export type Segment = { a: Key; b: Key; dt: number; dv: number };

export function segmentInto(keys: readonly Key[], index: number): Segment | null {
  const a = keys[index - 1];
  const b = keys[index];
  if (!a || !b) return null;
  return { a, b, dt: b.t - a.t, dv: b.v - a.v };
}

/** After Effects' pair at each end of a segment: influence (a share of its time) and speed (units a second). */
export type SpeedPair = { outInfluence: number; outSpeed: number; inInfluence: number; inSpeed: number };

export function speedsOf(seg: Segment, h: Bezier): SpeedPair {
  const rate = seg.dt > 0 ? seg.dv / seg.dt : 0;
  const outInfluence = h[0];
  const inInfluence = 1 - h[2];
  return {
    outInfluence,
    outSpeed: outInfluence > 0 ? (h[1] / outInfluence) * rate : h[1] === 0 ? 0 : Infinity * Math.sign(h[1] * rate),
    inInfluence,
    inSpeed: inInfluence > 0 ? ((1 - h[3]) / inInfluence) * rate : h[3] === 1 ? 0 : Infinity * Math.sign((1 - h[3]) * rate),
  };
}

/** The handles from an influence and a speed at either end (a segment whose value does not change keeps its heights). */
export function withSpeed(seg: Segment, h: Bezier, end: 'out' | 'in', influence: number, speed: number): Bezier {
  const share = clamp(influence, 0, 1);
  const rate = seg.dt > 0 ? seg.dv / seg.dt : 0;
  if (end === 'out') {
    const y = rate !== 0 ? (speed * share) / rate : h[1];
    return [four(share), four(clamp(y, -Y_REACH, Y_REACH)), h[2], h[3]];
  }
  const x2 = 1 - share;
  const y = rate !== 0 ? 1 - (speed * share) / rate : h[3];
  return [h[0], h[1], four(x2), four(clamp(y, -Y_REACH, Y_REACH))];
}

/** The move that sets a key's arriving easing (and, when given, its tie). */
export function easeMove(row: string, key: Key, ease: Ease, tie?: boolean): KeyMove {
  const move: KeyMove = { row, key: key.id, t: key.t, ease };
  if (tie !== undefined) move.tie = tie;
  return move;
}

/** Joins moves of one change: the later move of a key wins, its fields over the earlier one's. */
export function joinMoves(...lists: readonly (readonly KeyMove[])[]): KeyMove[] {
  const byKey = new Map<string, KeyMove>();
  for (const list of lists)
    for (const m of list) {
      const id = `${m.row}|${m.key}`;
      byKey.set(id, { ...byKey.get(id), ...m });
    }
  return [...byKey.values()];
}

/**
 * Whether a neighbour's easing can carry a joined keyframe's speed: a curve or the straight line, never a spring, steps,
 * hold or a curve through points (a grab never changes the kind of a neighbour), and never a spelling the model cannot
 * follow (read as a straight line, but not one: a join leaves it as it is written).
 */
export const canCarry = (ease: Ease): boolean => ease === 'linear' || kindOf(ease) === 'curve';

/** Speeds nearer than this, in units a second, are the same: a flat neighbour meets only a speed of 0. */
const STILL = 1e-9;
/** The least influence a handle is shortened to, so the speed can still be met when its height would pass ±4. */
const LEAST_SHARE = 0.0001;

/**
 * The handles of `seg` with the speed at one end set to `speed`, keeping that end's influence; when the height that
 * needs would pass ±4, the influence is shortened until it does not. Null when the speed cannot be met there (a flat
 * segment and a speed that is not 0, or an influence that would have to be shorter than a ten-thousandth). The share is
 * rounded first and the height worked out from it, so only the height's own rounding (5e-5) is left: the speeds meet
 * within 5e-5 × |rate| ÷ influence.
 */
export function carrySpeed(seg: Segment, h: Bezier, end: 'out' | 'in', speed: number): Bezier | null {
  if (!Number.isFinite(speed)) return null;
  const rate = seg.dt > 0 ? seg.dv / seg.dt : 0;
  if (rate === 0) return Math.abs(speed) <= STILL ? h : null;
  let share = end === 'out' ? h[0] : 1 - h[2];
  if (!(share > 0)) share = 1 / 3;
  // The height at this end for a share: out y1 = speed · share ÷ rate; in y2 = 1 − speed · share ÷ rate.
  const height = (s: number): number => (end === 'out' ? (speed * s) / rate : 1 - (speed * s) / rate);
  let y = height(share);
  if (Math.abs(y) > Y_REACH) {
    const limit = Math.sign(y) * Y_REACH;
    share = end === 'out' ? (limit * rate) / speed : ((1 - limit) * rate) / speed;
  }
  // Rounded towards the shorter side, so a share shortened to meet ±4 never lands just past it.
  share = Math.min(1, Math.floor(share * 10000) / 10000);
  if (!(share >= LEAST_SHARE)) return null;
  y = four(height(share));
  if (Math.abs(y) > Y_REACH) return null;
  return end === 'out' ? [share, y, h[2], h[3]] : [h[0], h[1], four(1 - share), y];
}

/**
 * Sets the handles of the segment arriving at keys[index]. Across a joined keyframe (tie) at either end, the
 * neighbouring segment's handle at that keyframe is moved so the speed carries through (carrySpeed); `alone` breaks
 * the keyframe instead (⌥ Drag). A neighbour that cannot carry it (not a curve or a straight line, or a speed it
 * cannot meet) is left exactly as it is, and the keyframe is no longer joined: its id is put in `unjoined`, so the
 * editor says so.
 */
export function setSegment(row: string, keys: readonly Key[], index: number, h: Bezier, moved: 'out' | 'in' | 'both', alone = false, unjoined?: string[]): KeyMove[] {
  const seg = segmentInto(keys, index);
  if (!seg) return [];
  const moves: KeyMove[] = [easeMove(row, seg.b, spell(h))];
  const pair = speedsOf(seg, h);
  const breakAt = (key: Key, said: boolean): void => {
    moves.push({ row, key: key.id, t: key.t, tie: false });
    if (said) unjoined?.push(key.id);
  };
  // The keyframe the segment leaves: the segment arriving at it takes the speed leaving it.
  if (moved !== 'in' && seg.a.tie) {
    const before = segmentInto(keys, index - 1);
    if (alone) breakAt(seg.a, false);
    else if (before) {
      const carried = canCarry(before.b.ease) ? carrySpeed(before, handlesOf(before.b.ease), 'in', pair.outSpeed) : null;
      if (carried) moves.push(easeMove(row, before.b, spell(carried)));
      else breakAt(seg.a, true);
    }
  }
  // The keyframe it arrives at: the segment leaving it takes the speed arriving.
  if (moved !== 'out' && seg.b.tie) {
    const after = segmentInto(keys, index + 1);
    if (alone) breakAt(seg.b, false);
    else if (after) {
      const carried = canCarry(after.b.ease) ? carrySpeed(after, handlesOf(after.b.ease), 'out', pair.inSpeed) : null;
      if (carried) moves.push(easeMove(row, after.b, spell(carried)));
      else breakAt(seg.b, true);
    }
  }
  return joinMoves(moves);
}

/** Which ends of a chosen key's segments a command changes: the one arriving, the one leaving, or both. */
export type Ends = 'both' | 'in' | 'out';

/**
 * A command on the segments round every chosen key: `edit` gets each touched segment's handles and which of its ends
 * belong to a chosen key, and returns the new handles. One move per segment, however many of its keys are chosen.
 */
function eachSegment(row: string, keys: readonly Key[], chosen: ReadonlySet<string>, ends: Ends, edit: (h: Bezier, sides: { start: boolean; end: boolean }) => Bezier): KeyMove[] {
  const moves: KeyMove[] = [];
  for (let i = 1; i < keys.length; i++) {
    const a = keys[i - 1]!;
    const b = keys[i]!;
    const start = ends !== 'in' && chosen.has(a.id);
    const end = ends !== 'out' && chosen.has(b.id);
    if (!start && !end) continue;
    moves.push(easeMove(row, b, spell(edit(handlesOf(b.ease), { start, end }))));
  }
  return moves;
}

/** Easy ease (F9), ease in (⇧ F9, the arriving side) and ease out (⇧ ⌘ F9, the leaving side): speed 0, influence a third. */
export function easyEase(row: string, keys: readonly Key[], chosen: ReadonlySet<string>, ends: Ends): KeyMove[] {
  return eachSegment(row, keys, chosen, ends, (h, s) => [s.start ? 1 / 3 : h[0], s.start ? 0 : h[1], s.end ? 2 / 3 : h[2], s.end ? 1 : h[3]]);
}

/** Flatten: both handles of every chosen key laid level (speed 0 there), each keeping its influence. */
export function flatten(row: string, keys: readonly Key[], chosen: ReadonlySet<string>): KeyMove[] {
  return eachSegment(row, keys, chosen, 'both', (h, s) => [h[0], s.start ? 0 : h[1], h[2], s.end ? 1 : h[3]]);
}

/** One easing for every chosen key's arriving segment (the first key arrives with nothing and is left as it is). */
export function easeEvery(row: string, keys: readonly Key[], chosen: ReadonlySet<string>, ease: Ease | ((was: Ease) => Ease)): KeyMove[] {
  return easeKeys(keys, chosen).flatMap((k) => {
    const next = typeof ease === 'function' ? ease(k.ease) : ease;
    return next === k.ease ? [] : [easeMove(row, k, next)];
  });
}

/** The keys of those chosen that have an easing to arrive by: all but the first of the track. */
export function easeKeys(keys: readonly Key[], chosen: ReadonlySet<string>): Key[] {
  return keys.filter((k, i) => i > 0 && chosen.has(k.id));
}

/** ] and [: a step stronger or softer for every chosen key's arriving easing. */
export function strongerEvery(row: string, keys: readonly Key[], chosen: ReadonlySet<string>, by: 1 | -1): KeyMove[] {
  return easeEvery(row, keys, chosen, (was) => stronger(was, by));
}

/**
 * Hold (H): every chosen key's arriving segment held; again, back to what they were (`kept` holds those, by key id).
 * Returns the moves and what to keep for the next press.
 */
export function toggleHold(row: string, keys: readonly Key[], chosen: ReadonlySet<string>, kept: ReadonlyMap<string, Ease>): { moves: KeyMove[]; kept: Map<string, Ease> } {
  const touched = keys.filter((k, i) => i > 0 && chosen.has(k.id));
  const allHeld = touched.length > 0 && touched.every((k) => k.ease === 'hold');
  const next = new Map<string, Ease>();
  if (allHeld) {
    return { moves: touched.map((k) => easeMove(row, k, kept.get(k.id) ?? 'linear')), kept: next };
  }
  for (const k of touched) next.set(k.id, k.ease === 'hold' ? (kept.get(k.id) ?? 'linear') : k.ease);
  return { moves: touched.filter((k) => k.ease !== 'hold').map((k) => easeMove(row, k, 'hold')), kept: next };
}

/**
 * Joins a key (its speed carried through: both sides take the mean of the two speeds, each keeping its influence) or
 * breaks it.
 */
export function joinKey(row: string, keys: readonly Key[], id: string, join: boolean, unjoined?: string[]): KeyMove[] {
  const index = keys.findIndex((k) => k.id === id);
  const key = keys[index];
  if (!key) return [];
  if (!join) return [{ row, key: id, t: key.t, tie: false }];
  const into = segmentInto(keys, index);
  const leaving = segmentInto(keys, index + 1);
  if (!into || !leaving) return [{ row, key: id, t: key.t, tie: true }];
  const cannot = (): KeyMove[] => {
    unjoined?.push(id);
    return [];
  };
  if (!canCarry(into.b.ease) || !canCarry(leaving.b.ease)) return cannot();
  const hi = handlesOf(into.b.ease);
  const ho = handlesOf(leaving.b.ease);
  // A flat side can only be still at the keyframe; otherwise both sides take the mean of their two speeds.
  const flat = into.dv === 0 || leaving.dv === 0;
  const speeds = [speedsOf(into, hi).inSpeed, speedsOf(leaving, ho).outSpeed].filter(Number.isFinite);
  const target = flat || speeds.length === 0 ? 0 : speeds.reduce((sum, x) => sum + x, 0) / speeds.length;
  const a = carrySpeed(into, hi, 'in', target);
  const b = carrySpeed(leaving, ho, 'out', target);
  if (!a || !b) return cannot();
  return joinMoves([easeMove(row, key, spell(a), true), easeMove(row, leaving.b, spell(b))]);
}

/** The nearest key on one side of a key that is not chosen: what it may not pass. */
export function beside(keys: readonly Key[], chosen: ReadonlySet<string>, i: number, by: 1 | -1): Key | undefined {
  do i += by;
  while (keys[i] && chosen.has(keys[i]!.id));
  return keys[i];
}

/**
 * The chosen keys moved together by dt seconds and dv units, each held at least a frame inside the keys beside it that
 * are not chosen (so none passes a neighbour) and inside 0 and the length.
 *
 * One that comes within SAME_MOMENT of a frame stands on it: a time is stored to a millionth of a second and a frame is
 * seldom a whole number of those, so what each of many steps is rounded by would add up.
 */
export function moveKeys(row: string, keys: readonly Key[], chosen: ReadonlySet<string>, dt: number, dv: number, frame: number, length: number, round: (v: number) => number = (v) => v): KeyMove[] {
  let lo = -Infinity;
  let hi = Infinity;
  keys.forEach((k, i) => {
    if (!chosen.has(k.id)) return;
    const [before, after] = [beside(keys, chosen, i, -1), beside(keys, chosen, i, 1)];
    lo = Math.max(lo, (before ? before.t + frame : 0) - k.t);
    hi = Math.min(hi, (after ? after.t - frame : length) - k.t);
  });
  // Only the shift asked for is bounded: a keyframe already past the length (or before 0) keeps its time when only its
  // value moves, and is never pushed against the way it was asked to go.
  const shift = dt === 0 || lo > hi ? 0 : dt > 0 ? Math.max(0, Math.min(dt, hi)) : Math.min(0, Math.max(dt, lo));
  return keys.filter((k) => chosen.has(k.id)).map((k) => {
    const t = k.t + shift;
    const on = Math.min(length, onFrame(t, 1 / frame));
    return { row, key: k.id, t: shift && Math.abs(on - t) < SAME_MOMENT ? on : t, v: dv === 0 ? k.v : round(k.v + dv) };
  });
}

/** A time on the frames of `fps`. */
export const onFrame = (t: number, fps: number): number => Math.round(t * fps) / fps;

/** A step of a value's unit: the power of ten nearest a hundredth of the room its keys span (1 for 0 to 100). */
export function stepOf(keys: readonly Key[], clip?: readonly [number, number]): number {
  const vs = keys.map((k) => k.v);
  const room = clip ? clip[1] - clip[0] : vs.length > 1 ? Math.max(...vs) - Math.min(...vs) : Math.abs(vs[0] ?? 1);
  if (!(room > 0)) return 1;
  return 10 ** Math.round(Math.log10(room / 100));
}

/** The decimals a number needs to be written to its last significant digit (0 for 100, 5 for 0.00001). */
const decimalsOf = (n: number): number => (n > 0 && Number.isFinite(n) ? Math.max(0, -Math.floor(Math.log10(n) + 1e-9)) : 0);

/**
 * How a value a keyframe is moved to is written: to whichever is finer, the step's own decimals or four significant
 * digits of the room the track spans (its clip when given, else its keyframes' range). A value is not a spelling:
 * there is no cap at four decimals, so a track from 0 to 0.001 keeps its steps of 0.00001.
 */
export function valueRounder(keys: readonly Key[], clip?: readonly [number, number], step = stepOf(keys, clip)): (v: number) => number {
  const vs = keys.map((k) => k.v);
  const room = clip ? Math.abs(clip[1] - clip[0]) : vs.length > 1 ? Math.max(...vs) - Math.min(...vs) : Math.abs(vs[0] ?? 0);
  const places = Math.min(15, Math.max(decimalsOf(step), room > 0 ? 3 - Math.floor(Math.log10(room) + 1e-9) : decimalsOf(step), 0));
  const scale = 10 ** places;
  return (v) => Math.round(v * scale) / scale + 0;
}
