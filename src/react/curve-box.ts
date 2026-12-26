// The box round several chosen keys, free of React: what it holds, and where each key is left when a side or a corner
// of it is pulled, or all of it moved. Times are the same for every track. A value is read as a share of its own track's
// height as drawn (0 at the foot of its range, 1 at the top), so keys of several tracks, each in its own unit, keep to
// one box. Everything is worked out from where the keys stood when the hand took hold.
import { pullOf, type HandleAt } from './canvas-transform.ts';
import type { Range } from './curve-layout.ts';
import { beside, moveKeys } from './curve-math.ts';
import { SAME_MOMENT } from '../time/track.ts';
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
 * Times come on frames, but for a key at what all is scaled about, which stands. Two keys of a row are never brought
 * nearer than a frame, none past a key that is not chosen, before 0 or past the last frame inside the length: the scale
 * stops there, for all of them, so the box keeps its shape, and never turns over. What stood nearer, or outside, before is
 * not pushed. Values are held one by one in their clip.
 *
 * Moments are told apart by SAME_MOMENT, as everywhere. Times are stored to a millionth of a second, so a key on a frame
 * stands a part of one beside it, and some millionths once it was moved with others or by the arrows: it is on that frame
 * all the same.
 */
export function scaleKeys(rows: readonly BoxRow[], at: HandleAt, to: { t: number; y: number }, middle: boolean, fps: number, length: number): KeyMove[] {
  const box = boxOf(rows);
  const pull = pullOf(at);
  const near = pull.x < 0 ? box.from : box.to;
  const far = pull.x < 0 ? box.to : box.from;
  const edge = pull.y > 0 ? box.low : box.high;
  const across = pull.y > 0 ? box.high : box.low;
  const about = middle ? (near + far) / 2 : far;
  const aboutY = middle ? (edge + across) / 2 : across;
  let sx = pull.x && near !== far ? (to.t - about) / (near - about) : 1;
  const sy = pull.y && edge !== across ? Math.max(0, (to.y - aboutY) / (edge - aboutY)) : 1;
  const frameAt = (t: number, way: 'round' | 'ceil' | 'floor'): number => Math[way](t * fps) / fps;
  // The first and the last moment a key may stand at.
  const spanOf = (keys: readonly Key[], moving: ReadonlySet<string>, i: number): [number, number] => {
    const [before, after] = [beside(keys, moving, i, -1), beside(keys, moving, i, 1)];
    return [
      Math.max(0, frameAt((before ? before.t + 1 / fps : 0) - SAME_MOMENT, 'ceil')),
      Math.min(length, frameAt((after ? after.t - 1 / fps : length) + SAME_MOMENT, 'floor')),
    ];
  };
  let least = 0;
  let most = Infinity;
  // Where each key that goes with the pull may stand.
  const spans = rows.map(({ keys, chosen }) => {
    // A key that all is scaled about stands exactly where it stood, between two frames too, and holds the others as a key
    // that is not chosen does.
    const moving = new Set(keys.filter((k) => chosen.has(k.id) && Math.abs(k.t - about) > SAME_MOMENT).map((k) => k.id));
    return keys.map((k, i) => {
      if (!moving.has(k.id)) return undefined;
      const span = spanOf(keys, moving, i);
      const next = keys[i + 1];
      if (next && moving.has(next.id)) least = Math.max(least, 1 / fps / (next.t - k.t));
      const arm = k.t - about;
      // The scale that brings it to the first of them, and to the last.
      const ends = span.map((t) => (t - about) / arm);
      if (arm < 0) ends.reverse();
      least = Math.max(least, ends[0]!);
      most = Math.min(most, ends[1]!);
      return span;
    });
  });
  const brought = (t: number): number => frameAt(about + (t - about) * sx + SAME_MOMENT, 'round');
  // As they stood is always allowed, also where they stood nearer than a frame, or past the last; and so they stay until
  // the side that is pulled comes to another frame.
  sx = clamp(sx, Math.min(1, least), Math.max(1, most));
  if (sx < least - 1e-9 || sx > most + 1e-9 || Math.abs(brought(near) - near) <= SAME_MOMENT) sx = 1;

  return rows.flatMap(({ row, keys, chosen, range, clip, round }, n) =>
    keys.flatMap((k, i) => {
      if (!chosen.has(k.id)) return [];
      const span = spans[n]![i];
      const t = sx === 1 || !span ? k.t : clamp(brought(k.t), ...span);
      const y = shareOf(range, k.v);
      const scaled = aboutY + (y - aboutY) * sy;
      let v = Math.abs(scaled - y) < 1e-9 ? k.v : round(range.low + scaled * (range.high - range.low));
      if (clip) v = clamp(v, Math.min(clip[0], k.v), Math.max(clip[1], k.v));
      return [{ row, key: k.id, t, v }];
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
