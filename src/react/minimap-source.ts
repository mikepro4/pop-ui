'use client';
// What a Minimap is a map of: a length with spans in it, the moment, and the view over it. A view has a measure of its
// own (the pixels of a timeline's lanes or of a film's strip, or seconds) and says which place of it stands where on
// the map, as a share of the whole, and back. The lanes have one scale; a film's strip has one for every scene; the
// map asks both the same, and moves both the same way.
import { createContext } from 'react';
import type { TimeClock } from '../time/types.ts';
import type { MinimapSpan } from './minimap-draw.ts';
import type { TimelineLanes, TimelineRow, TimelineShared } from './timeline-context.ts';
import { INSET, onFrame } from './timeline-math.ts';

export type MapView = {
  /** Where the view starts, how much of the whole it shows, and how long the whole is. */
  start(): number;
  room(): number;
  whole(): number;
  /** Moves the view to start there, as near as it goes. */
  go(start: number): void;
  /** Where a place stands on the map, as a share of it from 0 to 1, and the place at a share. */
  share(place: number): number;
  place(share: number): number;
  /** What the whole keeps before 0, and again after the length, as a share of it. */
  margin(): number;
  /** Nearer or farther by a factor, a place held where it is in the view; `rest`, once it is over. */
  zoomBy?(factor: number, about: number): void;
  rest?(): void;
  /** Hears it each time it is moved, zoomed or has another room. */
  listen(heard: () => void): () => void;
};

export type MapSource = {
  length: number;
  spans: readonly MinimapSpan[];
  open?: string | undefined;
  dim: ReadonlySet<string>;
  /** At rest: the view shows a part of the whole; and the length is of more things than are told apart at a glance. */
  part: boolean;
  many: boolean;
  view: MapView;
  /** The moment; null where there is none to show. */
  clock: Pick<TimeClock, 'now' | 'listen'> | null;
  /** Holds the moment there, in seconds: under a finger. Left out, a finger moves the view as a mouse does. */
  scrub?(seconds: number, how: 'input' | 'end' | 'back'): void;
  /** The moment as the application has it: one it has moved while a finger held it is not put back. */
  given?(): number;
  /** Who takes the keyboard when the map goes with the keyboard on it. */
  heir?(): HTMLElement | null | undefined;
};

/** Given by a part that holds a Minimap and is not a Timeline's lanes (a ScenesView). */
export const MapContext = createContext<MapSource | null>(null);

export const NONE: ReadonlySet<string> = new Set();
const noop = (): void => {};
const within = (n: number, most: number): number => Math.min(Math.max(0, most), Math.max(0, n));

/** The lanes of a timeline: one scale, their margins at either end part of the whole. */
export function lanesView(lanes: TimelineLanes): MapView {
  return {
    ...lanes,
    whole: lanes.width,
    share: (place) => place / lanes.width(),
    place: (share) => share * lanes.width(),
    margin: () => INSET / lanes.width(),
  };
}

/** Its bars, a row under a row, as they stand; what is hidden is dimmed. */
export function laneSpans(rows: readonly TimelineRow[]): { spans: MinimapSpan[]; dim: ReadonlySet<string> } {
  const bars = rows.filter((row) => row.kind === 'bar');
  return {
    spans: bars.map(({ id, from, to, hue }, row) => ({ id, from, to, row, ...(hue === undefined ? {} : { hue }) })),
    dim: new Set(bars.flatMap(({ id, hidden }) => (hidden ? [id] : []))),
  };
}

export function lanesSource(tl: TimelineShared, view: MapView, { spans, dim }: ReturnType<typeof laneSpans>): MapSource {
  return {
    length: tl.length,
    spans,
    dim,
    part: tl.zoom > 1.0001,
    many: false,
    view,
    clock: tl.bus,
    scrub: (seconds, how) => (how === 'end' ? tl.goTo(onFrame(seconds, tl.fps), 'scrub') : tl.show(seconds)),
    given: tl.timeAtRest,
    heir: () => tl.root()?.querySelector<HTMLElement>('.pu-timeline__ruler, [data-pu-name][tabindex="0"]'),
  };
}

/** A length and a view given by the consumer, in seconds. */
export function ownView(length: number, view: { from: number; to: number } | undefined, onView: ((from: number) => void) | undefined): MapView {
  const from = view ? within(view.from, length) : 0;
  const room = view ? within(view.to, length) - from : length;
  return {
    start: () => from,
    room: () => room,
    whole: () => length,
    go: (start) => {
      const to = within(start, length - room);
      if (to !== from) onView?.(to);
    },
    share: (place) => place / length,
    place: (share) => share * length,
    margin: () => 0,
    listen: () => noop,
  };
}

/** The moment as it is given; it moves outside React when a player's clock is given. */
export function ownClock(time: number | undefined, clock: TimeClock | undefined): MapSource['clock'] {
  if (clock) return clock;
  return time === undefined || !Number.isFinite(time) ? null : { now: () => time, listen: () => noop };
}
