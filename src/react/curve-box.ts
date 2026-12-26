// The box round several chosen keys, free of React: what it holds, and where each key is left when a side or a corner
// of it is pulled, or all of it moved. Times are the same for every track. A value is read as a share of its own track's
// height as drawn (0 at the foot of its range, 1 at the top), so keys of several tracks, each in its own unit, keep to
// one box. Everything is worked out from where the keys stood when the hand took hold.
import { pullOf, type HandleAt } from './canvas-transform.ts';
import type { Range } from './curve-layout.ts';
import { beside, moveKeys, onFrame } from './curve-math.ts';
import type { Key, KeyMove } from '../time/types.ts';

/** A track with keys in the box: all its keys in order, which are chosen, its range as drawn and how its values are kept. */
export type BoxRow = {
  row: string;
  keys: readonly Key[];
  chosen: ReadonlySet<string>;
  range: Range;
  clip?: readonly [number, number] | undefined;
  round(v: number): number;
};
/** From the first moment to the last, and from the lowest share of the height to the highest. */
export type KeyBox = { from: number; to: number; low: number; high: number };

/** Two moments, or two shares of a height, nearer than this are one. */
const SAME = 1e-6;
const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n));
const shareOf = (r: Range, v: number): number => (v - r.low) / (r.high - r.low);

/** The box round the chosen keys, or round where the moves of these rows (scaleKeys, shiftKeys) leave them. */
export function boxOf(rows: readonly BoxRow[], moves?: readonly KeyMove[]): KeyBox {
  const times: number[] = [];
  const shares: number[] = [];
  for (const { keys, chosen, range } of rows)
    for (const k of keys) {
      if (!chosen.has(k.id)) continue;
      const { t, v = k.v } = moves?.[times.length] ?? k;
      times.push(t);
      shares.push(shareOf(range, v));
    }
  return { from: Math.min(...times), to: Math.max(...times), low: Math.min(...shares), high: Math.max(...shares) };
}

/**
 * The keys left by a handle brought to the moment `t` and the share of the height `y` (a side minds only its own of the
 * two): times and values scaled about the side across from it, or about the middle.
 *
 * Times come on frames. Two keys of a row are never brought nearer than a frame, none past a key that is not chosen,
 * before 0 or past the length: the scale stops there, for all of them, so the box keeps its shape, and never turns over.
 * What stood nearer, or outside, before is not pushed. Values are held one by one inside their clip.
 */
export function scaleKeys(rows: readonly BoxRow[], at: HandleAt, to: { t: number; y: number }, middle: boolean, fps: number, length: number): KeyMove[] {
  const box = boxOf(rows);
  const pull = pullOf(at);
  const [near, far] = pull.x < 0 ? [box.from, box.to] : [box.to, box.from];
  const [edge, across] = pull.y > 0 ? [box.low, box.high] : [box.high, box.low];
  const about = middle ? (near + far) / 2 : far;
  const aboutY = middle ? (edge + across) / 2 : across;
  const frame = 1 / fps;
  let sx = pull.x && near !== far ? (to.t - about) / (near - about) : 1;
  const sy = pull.y && edge !== across ? Math.max(0, (to.y - aboutY) / (edge - aboutY)) : 1;
  let [least, most] = [0, Infinity];
  for (const { keys, chosen } of rows)
    keys.forEach((k, i) => {
      if (!chosen.has(k.id)) return;
      const [before, after, next] = [beside(keys, chosen, i, -1), beside(keys, chosen, i, 1), keys[i + 1]];
      if (next && chosen.has(next.id)) least = Math.max(least, frame / (next.t - k.t));
      // The frames it may stand on, and the scale that brings it to the first and to the last of them.
      const first = before ? Math.ceil((before.t + frame) * fps - SAME) / fps : 0;
      const last = Math.floor((after ? after.t - frame : length) * fps + SAME) / fps;
      const arm = k.t - about;
      if (Math.abs(arm) < SAME) {
        // What all is scaled about comes on a frame too: where there is none for it, nothing moves.
        const on = onFrame(k.t, fps);
        if (Math.abs(on - k.t) > SAME && (on < first || on > last)) [least, most] = [Infinity, 0];
        return;
      }
      const [low, high] = [(first - about) / arm, (last - about) / arm];
      least = Math.max(least, Math.min(low, high));
      most = Math.min(most, Math.max(low, high));
    });
  // As they stood is always allowed, also where they stood nearer than a frame.
  sx = clamp(sx, Math.min(1, least), Math.max(1, most));
  if (sx > 1 && sx < least) sx = 1;
  const timeAt = (t: number): number => (Math.abs(sx - 1) < 1e-9 ? t : Math.round((about + (t - about) * sx) * fps + SAME) / fps);

  return rows.flatMap(({ row, keys, chosen, range, clip, round }) =>
    keys.flatMap((k) => {
      if (!chosen.has(k.id)) return [];
      const y = shareOf(range, k.v);
      const scaled = aboutY + (y - aboutY) * sy;
      let v = Math.abs(scaled - y) < 1e-9 ? k.v : round(range.low + scaled * (range.high - range.low));
      if (clip) v = clamp(v, Math.min(clip[0], k.v), Math.max(clip[1], k.v));
      return [{ row, key: k.id, t: timeAt(k.t), v }];
    }),
  );
}

/**
 * The keys moved together by `dt` seconds and `dy` of the height, as a drag of one key moves the chosen ones: each stays
 * a frame inside the keys beside it that are not chosen, and inside 0 and the length. The first to reach its limit, or
 * the end of its clip, stops them all.
 */
export function shiftKeys(rows: readonly BoxRow[], dt: number, dy: number, fps: number, length: number): KeyMove[] {
  const by = (row: BoxRow, t: number, v: number): KeyMove[] => moveKeys(row.row, row.keys, row.chosen, t, v, 1 / fps, length, row.round);
  let shift = dt;
  let [least, most] = [-Infinity, Infinity];
  for (const row of rows) {
    const moved = by(row, dt, 0)[0]!;
    const own = moved.t - row.keys.find((k) => k.id === moved.key)!.t;
    if (Math.abs(own) < Math.abs(shift) - 1e-9) shift = own;
    if (!row.clip) continue;
    const { low, high } = boxOf([row]);
    least = Math.max(least, shareOf(row.range, row.clip[0]) - low);
    most = Math.min(most, shareOf(row.range, row.clip[1]) - high);
  }
  const up = clamp(dy, Math.min(0, least), Math.max(0, most));
  return rows.flatMap((row) => by(row, shift, up * (row.range.high - row.range.low)));
}
