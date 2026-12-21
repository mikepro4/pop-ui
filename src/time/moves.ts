// The change format of keys. A change is a list of KeyMove: each says how one key is left by it. The same function
// applies a change and its undo, so undo and redo can never drift apart.

import { SAME_MOMENT, valueAt } from './track.ts';
import type { Key, KeyMove, TimeModel } from './types.ts';

type Row = { id: string; keys?: readonly Key[] };

/** Times are stored to a millionth of a second. */
const stored = (t: number): number => Math.round(t * 1e6) / 1e6 + 0;

const byTime = (a: Key, b: Key): number => a.t - b.t || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** A key as a move leaves it; tie is kept only when true. */
function moved(was: Key | undefined, move: KeyMove, v: number): Key {
  const key: Key = { id: move.key, t: stored(move.t), v, ease: move.ease ?? was?.ease ?? 'linear' };
  const tie = move.tie ?? was?.tie;
  if (tie) key.tie = true;
  return key;
}

/**
 * Applies a list of moves to tracks and returns new tracks; the given ones are not changed, and a track no move names
 * is returned as it was.
 *
 * Each move sets its key to its time and to the fields it gives, or takes it away when `deleted`. An id the row does
 * not hold adds a key: its easing is linear unless the move gives one, and its value is the track's value at that
 * moment (by `model`) unless the move gives one. A key a move puts within SAME_MOMENT of a key of its row that no move
 * names takes that key's place. Keys come back sorted by time, then id.
 */
export function applyMoves<T extends Row>(tracks: readonly T[], moves: readonly KeyMove[], model?: TimeModel): T[] {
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
    const before = track.keys ?? [];
    const keys = new Map<string, Key>(before.map((k) => [k.id, k]));
    const named = new Set<string>();
    const landed: number[] = [];
    for (const m of list) {
      named.add(m.key);
      const was = keys.get(m.key);
      if (m.deleted) {
        keys.delete(m.key);
        continue;
      }
      const v = m.v ?? was?.v ?? read.valueAt({ id: track.id, keys: [...keys.values()] }, stored(m.t));
      const key = moved(was, m, v);
      keys.set(key.id, key);
      landed.push(key.t);
    }
    // A moved key takes the place of a key it lands on, unless a move names that key too.
    for (const [id, k] of keys) {
      if (named.has(id)) continue;
      if (landed.some((t) => Math.abs(t - k.t) <= SAME_MOMENT)) keys.delete(id);
    }
    return { ...track, keys: [...keys.values()].sort(byTime) };
  });
}

/** One key as it stands, written as the move that puts it back. */
function restating(row: string, k: Key): KeyMove {
  const m: KeyMove = { row, key: k.id, t: k.t, v: k.v, ease: k.ease };
  // A false tie takes a tie away; a key without one is stored without one.
  m.tie = k.tie === true;
  return m;
}

/**
 * A change and its undo, from moves as an editor gives them: `value` is the moves with every key they replace listed as
 * deleted, `from` puts every key back as it was (a key that was added is deleted there). So applyMoves(tracks, value)
 * and then applyMoves(that, from) gives back tracks deep-equal to the start, keys sorted.
 */
export function commitMoves<T extends Row>(tracks: readonly T[], moves: readonly KeyMove[], model?: TimeModel): { value: KeyMove[]; from: KeyMove[] } {
  const after = applyMoves(tracks, moves, model);
  const value: KeyMove[] = [...moves];
  const from: KeyMove[] = [];
  tracks.forEach((track, i) => {
    const now = after[i]!;
    if (now === track) return;
    const was = new Map((track.keys ?? []).map((k) => [k.id, k]));
    const is = new Map((now.keys ?? []).map((k) => [k.id, k]));
    const named = new Set(moves.filter((m) => m.row === track.id).map((m) => m.key));
    // Keys a move replaced: the change lists them as deleted, so applying it alone says everything it does.
    for (const [id, k] of was) if (!is.has(id) && !named.has(id)) value.push({ row: track.id, key: id, t: k.t, deleted: true });
    // The undo: every key the change touched, as it was; and every untouched key standing at one of their moments,
    // restated so the undo's keys do not take its place.
    const touched = new Set([...named, ...[...was.keys()].filter((id) => !is.has(id))]);
    const moments: number[] = [];
    for (const id of touched) {
      const k = was.get(id);
      if (k) {
        from.push(restating(track.id, k));
        moments.push(k.t);
      } else {
        const added = is.get(id);
        if (added) from.push({ row: track.id, key: id, t: added.t, deleted: true });
      }
    }
    for (const [id, k] of was) {
      if (touched.has(id)) continue;
      if (moments.some((t) => Math.abs(t - k.t) <= SAME_MOMENT)) from.push(restating(track.id, k));
    }
  });
  return { value, from };
}
