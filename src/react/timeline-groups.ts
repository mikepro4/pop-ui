// A timeline's rows by moment: the layers that come together in a scene stand under one row, which holds the span of
// them all, their keys and how many they are, and unfolds to them. Worked out here from the rows as they are given and
// from the groups; pure functions, apart from React and the page.
import type { ReactNode } from 'react';
import type { KeyMove } from '../time/types.ts';
import type { BarRow, BarSpan, TimelineRow, TrackRow } from './timeline-context.ts';

/** Layers of one moment: one row while the rows are by moment. */
export type TimelineGroup = {
  /** Unique among the rows' ids too. */
  id: string;
  name: string;
  /** Beside another group of its name: a row's number. */
  ordinal?: number;
  /** Its row's own height, as a row says it. */
  height?: number | string;
  icon?: ReactNode;
  /** Its moment, in seconds: the groups stand in the order of their moments. */
  t: number;
  /** The rows in it, by id: bars, tracks that stand by themselves, folders. What stands under one of them comes with it.
   *  One that two groups name is the earlier one's. */
  ids: readonly string[];
  /** Whether its layers show. Left out, the timeline keeps it, folded at first. */
  open?: boolean;
};

/** A whole group as a gesture leaves it: its layers, all of them moved by as much. */
export type GroupMove = {
  group: string;
  /** Seconds it has moved. */
  by: number;
  /** Where each of its bars now stands: one pinned at its end has its `to` as it was. A locked bar and one pinned at both
   *  ends stay, and are not here. */
  bars: readonly BarSpan[];
  /** Where each key of its tracks now stands, for `applyMoves`: leave them out if your keys follow their bar. */
  keys: readonly KeyMove[];
};

/** What a group's row holds. */
export type Gathered = {
  group: TimelineGroup;
  /** How many layers: its bars but those pinned at both ends, and its tracks that stand under none. */
  count: number;
  from: number;
  to: number;
  /** Its keys' moments, each once: not those under a bar pinned at both ends. */
  times: readonly number[];
  bars: readonly BarRow[];
  /** The bars its span is that of: those pinned at both ends only where there are no others. */
  spanning: readonly BarRow[];
  /** What a drag of it moves: all but the bars that stay, and what stands under them. */
  moving: { bars: readonly BarRow[]; tracks: readonly TrackRow[] };
};

const depthOf = (row: TimelineRow): number => row.depth ?? 0;
const copies = new WeakMap<TimelineRow, TimelineRow>();
/** A row at the depth it stands at in its group: itself where it was given so, else the one copy made of it. */
function standing(row: TimelineRow, depth: number): TimelineRow {
  if (row.depth === depth) return row;
  const was = copies.get(row);
  if (was?.depth === depth) return was;
  const copy = { ...row, depth };
  copies.set(row, copy);
  return copy;
}
/** What is nearer to a frame than this is on it: what a sum of seconds leaves. */
const DUST = 1e-6;

/** The rows by moment: each group with its layers under it, then what is in none. */
export function rowsByMoment(rows: readonly TimelineRow[], groups: readonly TimelineGroup[], isOpen: (group: TimelineGroup) => boolean): { rows: TimelineRow[]; gathered: Map<string, Gathered> } {
  const at = new Map(rows.map((row, i) => [row.id, i]));
  /** Past the last row that stands under the one at `i`. */
  const pastOf = (i: number): number => {
    let j = i + 1;
    while (j < rows.length && depthOf(rows[j]!) > depthOf(rows[i]!)) j += 1;
    return j;
  };
  const taken = new Set<number>();
  const gathered = new Map<string, Gathered>();
  const out: TimelineRow[] = [];
  for (const group of [...groups].sort((a, b) => a.t - b.t)) {
    out.push({ kind: 'group', id: group.id, name: group.name, open: isOpen(group), ...(group.ordinal !== undefined ? { ordinal: group.ordinal } : {}), ...(group.height !== undefined ? { height: group.height } : {}), ...(group.icon !== undefined ? { icon: group.icon } : {}) });
    const [bars, movingBars, movingTracks, times] = [[] as BarRow[], [] as BarRow[], [] as TrackRow[], new Set<number>()];
    let count = 0;
    for (const id of group.ids) {
      const start = at.get(id);
      if (start === undefined || taken.has(start)) continue;
      const up = depthOf(rows[start]!) - 1;
      const past = pastOf(start);
      // A track is as still as the bar it stands under.
      let stillAt = Infinity;
      let barAt = Infinity;
      // What repeats under a layer has its keys on its own bar alone.
      let wholeAt = Infinity;
      for (let i = start; i < past; i += 1) {
        if (taken.has(i)) continue;
        taken.add(i);
        const row = rows[i]!;
        const depth = depthOf(row);
        if (depth <= stillAt) stillAt = Infinity;
        if (depth <= barAt) barAt = Infinity;
        if (depth <= wholeAt) wholeAt = Infinity;
        if (row.kind === 'bar' ? row.pinned !== 'both' : row.kind === 'track' && barAt === Infinity) count += 1;
        if (row.kind === 'bar') barAt = Math.min(barAt, depth);
        if (row.kind === 'bar') {
          bars.push(row);
          if (row.pinned === 'both') wholeAt = Math.min(wholeAt, depth);
          if (row.locked || row.pinned === 'both') stillAt = Math.min(stillAt, depth);
          else if (stillAt === Infinity) movingBars.push(row);
        } else if (row.kind === 'track') {
          if (wholeAt === Infinity) for (const key of row.keys) times.add(key.t);
          if (stillAt === Infinity) movingTracks.push(row);
        }
        out.push(standing(row, depth - up));
      }
    }
    const layers = bars.filter((bar) => bar.pinned !== 'both');
    const spanning = layers.length ? layers : bars;
    const spans = spanning.length ? spanning.flatMap((bar) => [bar.from, bar.to]) : times.size ? [...times] : [group.t];
    gathered.set(group.id, { group, count, from: Math.min(...spans), to: Math.max(...spans), times: [...times], bars, spanning, moving: { bars: movingBars, tracks: movingTracks } });
  }
  // What is in no group keeps its place and its folder; a folder with nothing left in it goes.
  rows.forEach((row, i) => {
    if (taken.has(i)) return;
    if (row.kind === 'group') {
      const past = pastOf(i);
      let left = past === i + 1;
      for (let j = i + 1; j < past && !left; j += 1) left = !taken.has(j) && rows[j]!.kind !== 'group';
      if (!left) return;
    }
    out.push(row);
  });
  return { rows: out, gathered };
}

/** Where a group's layers stand once it has moved by so many seconds; none of them leaves the length, nor begins later than
 *  a frame before an end that is pinned. What stood on a frame stands on one, and what did not keeps its place among the
 *  others. */
export function moveGathered({ group, moving }: Gathered, by: number, fps: number, length: number): GroupMove {
  const pinned = moving.bars.filter((bar) => bar.pinned === 'end');
  const times = [...moving.bars.flatMap((bar) => (bar.pinned === 'end' ? [bar.from] : [bar.from, bar.to])), ...moving.tracks.flatMap((track) => track.keys.map((key) => key.t))];
  // One that stands outside the length already holds nothing back but what would take it farther out.
  const least = Math.min(0, -Math.min(...times));
  const most = Math.max(0, Math.min(length - Math.max(...times), ...pinned.map((bar) => bar.to - 1 / fps - bar.from)));
  const held = times.length ? Math.min(most, Math.max(least, by)) : 0;
  const to = (t: number): number => {
    const next = t + held;
    const frame = Math.round(next * fps) / fps;
    return Math.abs(frame - next) < DUST ? frame + 0 : next;
  };
  return {
    group: group.id,
    by: held + 0,
    bars: moving.bars.map((bar) => ({ row: bar.id, from: to(bar.from), to: bar.pinned === 'end' ? bar.to : to(bar.to), edge: 'move' })),
    keys: moving.tracks.flatMap((track) => track.keys.map((key) => ({ row: track.id, key: key.id, t: to(key.t) }))),
  };
}

/** A group's span with its layers where a move leaves them: one that stays still stands where it did. */
export function spanOf(gathered: Gathered, move: GroupMove): { from: number; to: number } {
  if (!gathered.spanning.length) return { from: gathered.from + move.by, to: gathered.to + move.by };
  const moved = new Map(move.bars.map((bar) => [bar.row, bar]));
  const spans = gathered.spanning.map((bar) => moved.get(bar.id) ?? bar);
  return { from: Math.min(...spans.map((s) => s.from)), to: Math.max(...spans.map((s) => s.to)) };
}
