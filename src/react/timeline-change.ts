// What a gesture of the timeline changed, as one commit, read from where the gesture began. A gesture keeps the rows
// as they stood before its first input (its start) and the keys its inputs reach: those they name, and those a
// landing takes away. Its commit is worked out from that start and from the rows as they stand when it ends, so it is
// the same whatever the consumer did with the inputs (applied them as they came, applied commits only, or neither):
// `from` puts back the start, `value` gives the end, both written whole, and undo then redo are exact.
//
// A change from outside during a gesture (the rows changed in a way that is not one of its inputs coming back: an
// undo, another person, a key added at the playhead) is read as the controls on the picture read one: by what it
// touches. To keys the gesture does not reach it stands, and the commit neither undoes nor redoes it. On a key the
// gesture holds, the hand wins on what the gesture changes and on nothing else: a drag owns the key's time, a value
// typed its value, an easing picked its easing. Those fields start where they stood before the first input and end
// where the gesture puts them; every other field of the key is carried from the rows as they stand, so an outside
// change to it survives the gesture, its undo and its redo. A key the gesture moves that is taken away from outside
// stays gone: the gesture sends nothing more for it (`stillHeld`), and commits nothing for it.
import { applyMoves } from '../time/moves.ts';
import type { Key, KeyMove, TimeModel } from '../time/types.ts';

type Row = { id: string; keys?: readonly Key[] };
type Reader = Pick<TimeModel, 'valueAt'>;

type Field = 't' | 'v' | 'ease' | 'tie';
const FIELDS: readonly Field[] = ['t', 'v', 'ease', 'tie'];

/** Where a gesture began: the rows before its first input, the keys its inputs reach ("row/key") and what it changes of each. */
export type GestureStart = {
  rows: readonly Row[];
  /** Named by an input, or taken away by an input's landing. */
  reached: Map<string, 'moved' | 'taken'>;
  /** The fields of a named key that some input changed (gave another value than the rows held as it was sent): what the gesture owns. */
  owned: Map<string, Set<Field>>;
};

const idOf = (row: string, key: string): string => `${row}/${key}`;

export function gestureStart(rows: readonly Row[]): GestureStart {
  return { rows, reached: new Map(), owned: new Map() };
}

const keyAt = (rows: readonly Row[], row: string, key: string): Key | undefined => rows.find((r) => r.id === row)?.keys?.find((k) => k.id === key);

const differsAt = (m: KeyMove, k0: Key | undefined, f: Field): boolean => {
  if (m[f] === undefined) return false;
  if (!k0) return true;
  if (f === 't') return Math.abs(Math.round(m.t * 1e6) - Math.round(k0.t * 1e6)) > 0;
  if (f === 'tie') return (m.tie === true) !== (k0.tie === true);
  return m[f] !== k0[f];
};

/**
 * The fields each named key's moves change from the rows they are sent over: those the gesture owns. A field a move
 * only restates as the rows hold it (a value typed restates the key's time) is not the gesture's.
 */
function own(rows: readonly Row[], moves: readonly KeyMove[], into: Map<string, Set<Field>>): void {
  for (const m of moves) {
    if (m.deleted) continue;
    const id = idOf(m.row, m.key);
    const k0 = keyAt(rows, m.row, m.key);
    const set = into.get(id) ?? new Set<Field>();
    for (const f of FIELDS) if (differsAt(m, k0, f)) set.add(f);
    into.set(id, set);
  }
}

/**
 * The moves of an input that may still be sent: those of keys the rows still hold. A key the gesture began with
 * that the rows no longer hold was taken away from outside, and nothing more is sent for it (a consumer that applies
 * inputs would make it again).
 */
export function stillHeld(start: GestureStart, now: readonly Row[], moves: readonly KeyMove[]): KeyMove[] {
  return moves.filter((m) => !keyAt(start.rows, m.row, m.key) || keyAt(now, m.row, m.key) !== undefined);
}

/** An input about to be sent over the rows `now`: its keys, those its landing would take away from the start, and what it changes of them, are the gesture's. */
export function noteInput(start: GestureStart, moves: readonly KeyMove[], model?: Reader, now: readonly Row[] = start.rows): void {
  for (const m of moves) start.reached.set(idOf(m.row, m.key), 'moved');
  own(now, moves, start.owned);
  const rows = new Set(moves.map((m) => m.row));
  const after = applyMoves(start.rows, moves, model);
  start.rows.forEach((row, i) => {
    if (!rows.has(row.id)) return;
    const left = new Set((after[i]!.keys ?? []).map((k) => k.id));
    for (const k of row.keys ?? []) {
      const id = idOf(row.id, k.id);
      if (!left.has(k.id) && !start.reached.has(id)) start.reached.set(id, 'taken');
    }
  });
}

const same = (a: Key | undefined, b: Key | undefined): boolean =>
  a === b || (a !== undefined && b !== undefined && Math.abs(a.t - b.t) <= 1e-9 && a.v === b.v && a.ease === b.ease && (a.tie === true) === (b.tie === true));

const whole = (row: string, k: Key): KeyMove => ({ row, key: k.id, t: k.t, v: k.v, ease: k.ease, tie: k.tie === true });

const keysOf = (row: Row | undefined): Map<string, Key> => new Map((row?.keys ?? []).map((k) => [k.id, k]));

/**
 * The rows the gesture is read against: the rows now, with what it reaches as it stood at its start: a key it took
 * away on the way whole, a key it moves in the fields it owns (the others as they stand now).
 */
function startNow(start: GestureStart | null, now: readonly Row[], owned: Map<string, Set<Field>> = start?.owned ?? new Map()): { rows: Row[]; gone: Set<string> } {
  const gone = new Set<string>();
  if (!start || !start.reached.size) return { rows: [...now], gone };
  const was = new Map(start.rows.map((r) => [r.id, r]));
  const rows = now.map((row) => {
    const before = was.get(row.id);
    if (!before) return row;
    const keys = keysOf(row);
    const old = keysOf(before);
    let changed = false;
    for (const [id, how] of start.reached) {
      const at = id.indexOf('/');
      if (id.slice(0, at) !== row.id) continue;
      const key = id.slice(at + 1);
      const k0 = old.get(key);
      if (how === 'moved' && k0 && !keys.has(key)) {
        // Moved by the gesture and taken away from outside: it stays gone.
        gone.add(id);
        continue;
      }
      const k = keys.get(key);
      let back: Key | undefined = k0;
      if (how === 'moved' && k0 && k) {
        back = { ...k };
        for (const f of owned.get(id) ?? []) {
          if (f === 'tie') {
            if (k0.tie) back.tie = true;
            else delete back.tie;
          } else (back as Record<Field, unknown>)[f] = k0[f];
        }
      }
      if (same(k, back)) continue;
      changed = true;
      if (back) keys.set(key, back);
      else keys.delete(key);
    }
    return changed ? { ...row, keys: [...keys.values()].sort((a, b) => a.t - b.t || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)) } : row;
  });
  return { rows, gone };
}

/**
 * The commit of moves ending a gesture that began at `start` (null: a command of one step, read from the rows now).
 * `value` and `from` name every key the moves name, and every other key that differs between the start and the end,
 * or between the rows now and the end; `changed` is whether the end differs from the start at all (a gesture brought back to where it began has not).
 */
export function changeOf(start: GestureStart | null, now: readonly Row[], moves: readonly KeyMove[], model?: Reader): { value: KeyMove[]; from: KeyMove[]; changed: boolean } {
  const owned = new Map<string, Set<Field>>();
  if (start) {
    for (const [id, set] of start.owned) owned.set(id, new Set(set));
    own(now, moves, owned);
  }
  const { rows: begin, gone } = startNow(start, now, owned);
  const kept = gone.size ? moves.filter((m) => !gone.has(idOf(m.row, m.key))) : moves;
  const end = applyMoves(begin, kept, model);
  const named = new Set(kept.map((m) => idOf(m.row, m.key)));
  const value: KeyMove[] = [];
  const from: KeyMove[] = [];
  let changed = false;
  begin.forEach((row, i) => {
    const a = keysOf(row);
    const b = keysOf(end[i]);
    const n = keysOf(now[i]);
    for (const id of new Set([...a.keys(), ...b.keys(), ...n.keys()])) {
      const s = a.get(id);
      const e = b.get(id);
      const differs = !same(s, e);
      if (differs) changed = true;
      // A key the moves name is written even where it does not change (an anchor of a stretch), as it always was.
      if (!differs && same(n.get(id), e) && !(e && named.has(idOf(row.id, id)))) continue;
      value.push(e ? whole(row.id, e) : { row: row.id, key: id, t: (s ?? n.get(id))!.t, deleted: true });
      from.push(s ? whole(row.id, s) : { row: row.id, key: id, t: (e ?? n.get(id))!.t, deleted: true });
    }
  });
  return { value, from, changed };
}

/** A gesture cancelled: the moves that put back, from the rows now, every key it reached as it stood at its start. */
export function backTo(start: GestureStart, now: readonly Row[]): KeyMove[] {
  const { rows: begin } = startNow(start, now);
  const out: KeyMove[] = [];
  begin.forEach((row, i) => {
    const a = keysOf(row);
    const n = keysOf(now[i]);
    for (const id of new Set([...a.keys(), ...n.keys()])) {
      const s = a.get(id);
      const m = n.get(id);
      if (same(s, m) && !start.reached.has(idOf(row.id, id))) continue;
      if (s) out.push(whole(row.id, s));
      else if (m) out.push({ row: row.id, key: id, t: m.t, deleted: true });
    }
  });
  return out;
}
