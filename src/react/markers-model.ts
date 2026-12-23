// Markers and the work area as data: what each change makes of the list, or of the span that plays, and how the flags
// share the ruler. Every moment kept here stands on a frame, inside the length, to a millionth of a second. Pure
// functions, apart from React and the page.
import { stored } from '../time/moves.ts';
import type { KindHue } from './layer-tree-model.ts';
import { clamp, INSET, onFrame } from './timeline-math.ts';

/** A named moment; `long` gives it a span. Its colour is one of the seven kind hues, or none. */
export type Marker = { id: string; t: number; name: string; long?: number; hue?: Exclude<KindHue, 'group'> };

/** The span that plays and loops, in seconds. */
export type WorkArea = { from: number; to: number };

/** Two moments nearer than this are one: what is stored to a millionth may be a millionth off at each end. */
const SAME = 2e-6;

/** A moment as it is kept: on its frame, inside the length, to a millionth of a second. */
export const momentOf = (t: number, fps: number, length: number): number => stored(clamp(onFrame(t, fps), 0, length));

/** The end of a marker: its own moment, when it is not long. */
export const endOf = (marker: Marker): number => marker.t + Math.max(0, marker.long ?? 0);

// ------------------------------------------------------------------------------------------------- the list

export const markerOf = (markers: readonly Marker[], id: string): Marker | undefined => markers.find((m) => m.id === id);

/** The list with a marker as given, where it stands in it; the list itself when there is none of its id. */
export function changed(markers: readonly Marker[], marker: Marker): readonly Marker[] {
  return markerOf(markers, marker.id) ? markers.map((m) => (m.id === marker.id ? marker : m)) : markers;
}

export const without = (markers: readonly Marker[], id: string): readonly Marker[] => markers.filter((m) => m.id !== id);

/** A marker with a length; with none (or under a frame's half) a moment again. */
export function madeLong(marker: Marker, long: number): Marker {
  const { long: _was, ...rest } = marker;
  return long > SAME ? { ...rest, long: stored(long) } : rest;
}

/** The longest a marker can be: up to the end of the length, or as long as it is already where it runs past it. */
export const longest = (marker: Marker, length: number): number => stored(Math.max(length - marker.t, marker.long ?? 0));

/** A marker in a hue; undefined takes its hue away. */
export function hued(marker: Marker, hue: Marker['hue']): Marker {
  const { hue: _was, ...rest } = marker;
  return hue === undefined ? rest : { ...rest, hue };
}

/**
 * A list as it is now, with one marker as it was: what a gesture on that marker hands back. What others have changed
 * meanwhile stays; the marker comes back where it stood, or goes when it was not there.
 */
export function putBack(now: readonly Marker[], before: readonly Marker[], id: string): readonly Marker[] {
  const was = markerOf(before, id);
  if (!was) return without(now, id);
  if (markerOf(now, id)) return changed(now, was);
  // Before the first of those that stood after it and are still there.
  const after = before.slice(before.indexOf(was) + 1).find((m) => markerOf(now, m.id));
  const at = after ? now.findIndex((m) => m.id === after.id) : now.length;
  return [...now.slice(0, at), was, ...now.slice(at)];
}

/** The name of a new marker: numbered on from how many there are, past the numbers in use. */
export function nextName(markers: readonly Marker[], named: (n: number) => string): string {
  const used = new Set(markers.map((m) => m.name));
  const first = markers.length + 1;
  // One of so many names is free, unless the words number nothing.
  for (let n = first; n <= first + markers.length; n += 1) if (!used.has(named(n))) return named(n);
  return named(first);
}

/** The markers of a length, by their moments (those of one moment as they are given). One outside it, in a scene that was
 *  made shorter, is neither drawn nor held to; it stays in the list. */
export function markersIn(markers: readonly Marker[], length: number): readonly Marker[] {
  return markers.filter((m) => m.t >= -SAME && m.t <= length + SAME).sort((a, b) => a.t - b.t);
}

/** Of things in an order, the one that takes the place of one that has gone: the next still there, else the one before. */
export function inPlaceOf(id: string, order: readonly string[], there: (id: string) => boolean): string | undefined {
  const at = order.indexOf(id);
  return order.slice(at + 1).find(there) ?? order.slice(0, Math.max(0, at)).reverse().find(there);
}

// --------------------------------------------------------------------------------------------- the work area

/** The span as it is drawn: inside the length, its start first; null for none, or for one that is all outside. */
export function areaIn(area: WorkArea | null | undefined, length: number): WorkArea | null {
  if (!area) return null;
  const from = clamp(Math.min(area.from, area.to), 0, length);
  const to = clamp(Math.max(area.from, area.to), 0, length);
  return to > from ? { from, to } : null;
}

/**
 * The span with one of its ends at `t`. Taken past the other end it is turned about, so the start is always first; and it
 * is never under a frame long: where the two would meet, the end that was not moved `stays` (a grip dragged), or the one
 * that was does (Loop from here, at the very moment it ends).
 */
export function withEnd(area: WorkArea, end: 'from' | 'to', t: number, fps: number, length: number, stays: 'other' | 'moved' = 'other'): WorkArea {
  const frame = 1 / fps;
  const at = momentOf(t, fps, length);
  const other = end === 'from' ? area.to : area.from;
  if (Math.abs(at - other) > frame - SAME) return at < other ? { from: at, to: other } : { from: other, to: at };
  // Which way the end that gives way lies from the one that stays; the other way where there is no frame left.
  const [still, way] = stays === 'other' ? [other, end === 'from' ? -1 : 1] : [at, end === 'from' ? 1 : -1];
  const next = momentOf(still + way * frame, fps, length);
  const gives = Math.abs(next - still) > SAME ? next : momentOf(still - way * frame, fps, length);
  return { from: Math.min(still, gives), to: Math.max(still, gives) };
}

/** Which end of the span now is the one that was taken hold of: past the other end, it has become that one. */
export function movedEnd(began: WorkArea, end: 'from' | 'to', now: WorkArea): 'from' | 'to' {
  const still = end === 'from' ? began.to : began.from;
  if (Math.abs(now.to - still) < SAME) return 'from';
  return Math.abs(now.from - still) < SAME ? 'to' : end;
}

/** The whole span moved: as long as it was, and no farther than the length lets it. */
export function movedArea(area: WorkArea, by: number, fps: number, length: number): WorkArea {
  const from = momentOf(area.from + clamp(by, -area.from, length - area.to), fps, length);
  return { from, to: momentOf(area.to + from - area.from, fps, length) };
}

export const sameArea = (a: WorkArea | null, b: WorkArea | null): boolean => a === b || (a !== null && b !== null && Math.abs(a.from - b.from) < SAME && Math.abs(a.to - b.to) < SAME);

// ------------------------------------------------------------------------------------- the flags on the ruler

/** How a flag's tab stands on the ruler, beside those near it. */
export type Tab = {
  /** The room for its name: to the next flag, or its share of the gap, in seconds (it widens with the zoom). */
  room: number;
  /** Too little room for a word: a mark of its hue alone. */
  nub: boolean;
  /** Near the end of the lanes it stands before its line. */
  before: boolean;
  /** How many marks of the same moment stand between it and its line: they are drawn side by side. */
  step: number;
};

/** Flags nearer than this stand on one moment to the eye, and their marks side by side. */
const ONE_PX = 3;
/** The least room a word is worth drawing in, and what a tab near the lanes' end should have to stand after its line. */
const WORD_PX = 34;
const TAIL_PX = 56;
/** A mark's width, with the gap after it. */
export const NUB_PX = 9;
/** No more marks than this side by side: past it they lie on one another. */
const MOST = 8;

/**
 * How the tabs share the ruler at a scale: each has the room up to the next flag, so no name runs into another; a name
 * with no room for a word is a small mark (its name is in its tooltip and said aloud); those of one moment stand side by
 * side; and near the end of the lanes, where a name would be cut, it stands before its line if there is more room there.
 */
export function tabsOf(markers: readonly Marker[], pps: number, length: number): Tab[] {
  const tabs: Tab[] = [];
  const near = (a: Marker, b: Marker): boolean => (b.t - a.t) * pps < ONE_PX;
  for (let i = 0; i < markers.length; ) {
    const here = markers[i]!;
    let n = 1;
    while (i + n < markers.length && near(here, markers[i + n]!)) n += 1;
    const next = markers[i + n];
    const last = markers[i - 1];
    const ahead = (next?.t ?? length) - here.t;
    const behind = here.t - (last?.t ?? 0);
    const tail = next ? Infinity : ahead * pps + INSET;
    const before = tail < TAIL_PX && behind * pps > tail;
    // Before its line it takes half the gap, and the tabs of the flag there keep the other half.
    const room = before ? behind / (last ? 2 : 1) : ahead;
    if (before && last) for (let j = i - 1; j >= 0 && near(markers[j]!, last); j -= 1) tabs[j] = shared(tabs[j]!, room, pps);
    for (let k = 0; k < n; k += 1) {
      const step = Math.min(k, MOST - 1);
      tabs.push(shared({ room, nub: k < n - 1, before, step }, room, pps));
    }
    i += n;
  }
  return tabs;
}

/** A tab in the room it has, `aside` pixels from its line: a mark, once that is too little for a word. */
const shared = (tab: Tab, room: number, pps: number, aside = 0): Tab => ({ ...tab, room, nub: tab.nub || room * pps - tab.step * NUB_PX - aside < WORD_PX });

/** A tab that stands `aside` pixels from its line, clear of something over it; null where there is no room for a mark. */
export const asideOf = (tab: Tab, aside: number, pps: number): Tab | null => (tab.room * pps - tab.step * NUB_PX - aside < NUB_PX ? null : shared(tab, tab.room, pps, aside));
