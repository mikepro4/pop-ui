// The change format of keys. A change is a list of KeyMove: each says how one key is left by it. The same function
// applies a change and its undo, so undo and redo can never drift apart.

import { SAME_MOMENT, valueAt } from './track.ts';
import type { Key, KeyMove, TimeModel } from './types.ts';

type Row = { id: string; keys?: readonly Key[] };
/** All applyMoves needs of a model: the value a track has at a moment, for a key added without one. */
type Reader = Pick<TimeModel, 'valueAt'>;

/** Times are stored to a millionth of a second. */
export const stored = (t: number): number => Math.round(t * 1e6) / 1e6 + 0;

const byTime = (a: Key, b: Key): number => a.t - b.t || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/**
 * Applies a list of moves to tracks and returns new tracks; the given ones are not changed, and a track no move names
 * is returned as it was.
 *
 * Moves are applied in their order. Each sets its key to its time and to the fields it gives (the others stay as the
 * key had them), or takes the key away when `deleted`. An id the row does not hold adds a key: its easing is linear
 * unless the move gives one, and its value is the track's value at that moment (by `model`) unless the move gives one.
 * When neither gives a finite number (an add to a track with no value yet), that move is skipped: a key without a
 * value is never stored.
 *
 * Once every move is applied, a key whose final place is within SAME_MOMENT of a key of its row that no move names
 * takes that key's place. Keys come back sorted by time, then id.
 */
export function applyMoves<T extends Row>(tracks: readonly T[], moves: readonly KeyMove[], model?: Reader): T[] {
  const byRow = new Map<string, KeyMove[]>();
  for (const m of moves) {
    const list = byRow.get(m.row);
    if (list) list.push(m);
    else byRow.set(m.row, [m]);
  }
  const read = model ?? { valueAt };
  return tracks.map((track) => {
    const list = byRow.get(track.id);
    if (!list) return track;
    const keys = new Map<string, Key>((track.keys ?? []).map((k) => [k.id, k]));
    const named = new Set<string>();
    for (const m of list) {
      named.add(m.key);
      if (m.deleted) {
        keys.delete(m.key);
        continue;
      }
      const was = keys.get(m.key);
      const t = stored(m.t);
      const v = m.v ?? was?.v ?? read.valueAt({ id: track.id, keys: [...keys.values()] }, t);
      if (!Number.isFinite(t) || !Number.isFinite(v)) continue;
      const key: Key = { id: m.key, t, v, ease: m.ease ?? was?.ease ?? 'linear' };
      if (m.tie ?? was?.tie) key.tie = true;
      keys.set(key.id, key);
    }
    // Where the named keys finally stand: an unnamed key there gives way.
    const places: number[] = [];
    for (const id of named) {
      const k = keys.get(id);
      if (k) places.push(k.t);
    }
    for (const [id, k] of keys) {
      if (!named.has(id) && places.some((t) => Math.abs(t - k.t) <= SAME_MOMENT)) keys.delete(id);
    }
    return { ...track, keys: [...keys.values()].sort(byTime) };
  });
}

/** A key written whole, as the move that leaves it exactly so (a false tie takes a tie away). */
function whole(row: string, k: Key): KeyMove {
  return { row, key: k.id, t: k.t, v: k.v, ease: k.ease, tie: k.tie === true };
}

/**
 * A change and its undo, from moves as an editor gives them. Both are written whole, so neither depends on the model
 * or on anything else at the time they are applied:
 *
 *   value  every key the moves touch as they leave it (an added key with the value and easing it was given), and
 *          every key they take away, the keys landed on included, as deleted;
 *   from   every one of those keys as it was (a key that was added, deleted), and every untouched key standing at one
 *          of their old moments, restated so that putting the keys back does not take its place.
 *
 * So applyMoves(tracks, value) and then applyMoves(that, from) gives back tracks deep-equal to the start, keys sorted;
 * and value applied again redoes the change. Deep-equal holds for keys stored the way applyMoves stores them: times to
 * a millionth, and `tie` present only when true (a key holding `tie: false`, or a time with more digits, comes back in
 * that stored form).
 */
export function commitMoves<T extends Row>(tracks: readonly T[], moves: readonly KeyMove[], model?: Reader): { value: KeyMove[]; from: KeyMove[] } {
  const after = applyMoves(tracks, moves, model);
  const value: KeyMove[] = [];
  const from: KeyMove[] = [];
  tracks.forEach((track, i) => {
    const now = after[i]!;
    if (now === track) return;
    const row = track.id;
    const was = new Map((track.keys ?? []).map((k) => [k.id, k]));
    const is = new Map((now.keys ?? []).map((k) => [k.id, k]));
    const touched = new Set<string>();
    for (const m of moves) if (m.row === row) touched.add(m.key);
    for (const id of was.keys()) if (!is.has(id)) touched.add(id);
    const moments: number[] = [];
    for (const id of touched) {
      const before = was.get(id);
      const later = is.get(id);
      if (!before && !later) continue;
      if (later) value.push(whole(row, later));
      else value.push({ row, key: id, t: before!.t, deleted: true });
      if (before) {
        from.push(whole(row, before));
        moments.push(before.t);
      } else from.push({ row, key: id, t: later!.t, deleted: true });
    }
    for (const [id, k] of was) {
      if (!touched.has(id) && moments.some((t) => Math.abs(t - k.t) <= SAME_MOMENT)) from.push(whole(row, k));
    }
  });
  return { value, from };
}
