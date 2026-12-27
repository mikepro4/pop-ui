'use client';
// What the timeline's parts share: the rows' shapes, what a gesture leaves, what a menu landed on, and the contexts the
// Timeline gives the parts drawn inside it. There are four, by how often each changes, so that a part is drawn again for
// what it draws and for nothing else: the scale, the words and what can be done there (TimelineContext, with a bus that
// carries the moment outside React); the moment at rest; what a row is drawn from, with what is chosen in it; and the rows.
import { createContext, createElement as h, useContext, type JSX, type KeyboardEvent as ReactKeyboardEvent, type ReactNode, type RefCallback } from 'react';
import type { Ease, Key, TimeModel } from '../time/types.ts';
import type { KindSlot } from '../styles/kinds.ts';
import type { MenuEntry } from './menu.ts';
import type { Messages } from './messages.ts';
import type { Dragged, Landing, SnapTarget } from './snap.ts';
import type { TimelineWords } from './timeline-messages.ts';
import type { TransportControl } from './transport.ts';
import type { Commit } from './types.ts';
import type { DragAt } from './use-pointer-drag.ts';
import type { KeyMove } from '../time/types.ts';

/** A row's kind hue: one of the foundations' slots (styles/kinds.ts), as its attribute value or as a number. */
type Hue = KindSlot | 1 | 2 | 3 | 4 | 5 | 6 | 7;

/** A value over time. Here as on a bar and a group:
 *  `ordinal`: the number that tells a row from the others of its name, drawn after the name ("#2") and said with it. It is yours to
 *  count; left out, the name stands alone.
 *  `height`: a height of the row's own, in px or as a length of CSS ("var(--strip)"), from --pu-timeline-sub-dope (16 px, 44 under a
 *  finger) to 160. Left out, it is as tall as its kind is in the look. */
export type TrackRow = { kind: 'track'; id: string; name: string; ordinal?: number; height?: number | string; depth?: number; hue?: Hue; keys: readonly Key[]; unit?: string; format?(value: number): string };
export type BarRow = {
  kind: 'bar';
  id: string;
  name: string;
  ordinal?: number;
  height?: number | string;
  depth?: number;
  hue?: Hue;
  icon?: ReactNode;
  from: number;
  to: number;
  open?: boolean;
  locked?: boolean;
  /**
   * What a move of its group leaves in place, with the rows by moment. `end`, for a layer that lasts to the scene's end: it
   * begins later or earlier with its keys, and its end stays and holds nothing back, down to a bar of one frame. Its keys
   * hold the group as any others do: one that stands at the scene's end lets nothing go later. `both`, for what repeats
   * under a layer: it stays whole, with its keys, and is not counted as a layer, nor in the group's span. By itself a
   * pinned bar is dragged as any other.
   */
  pinned?: 'end' | 'both';
  hidden?: boolean;
  actions?: ReactNode;
};
export type GroupRow = { kind: 'group'; id: string; name: string; ordinal?: number; height?: number | string; icon?: ReactNode; depth?: number; open: boolean };

export type TimelineRow = TrackRow | BarRow | GroupRow;

/** A bar as a gesture leaves it; edge says which part was dragged. */
export type BarSpan = { row: string; from: number; to: number; edge: 'move' | 'start' | 'end' };

/** What a right click, ⇧ F10 or a long press landed on. */
export type TimelineTarget =
  | { on: 'key'; row: string; keys: readonly string[] }
  | { on: 'bar'; row: string }
  | { on: 'lane'; row: string; t: number }
  | { on: 'name'; row: string }
  | { on: 'ruler'; t: number }
  /** A marker's flag (Markers), and its moment. */
  | { on: 'marker'; marker: string; t: number };

/** Hears the moment as it moves (a scrub, a key step, the clock), outside React. */
export type TimeBus = {
  /** The moment shown now (it may be ahead of the time prop while a gesture goes on). */
  now(): number;
  listen(draw: (t: number) => void): () => void;
  /** Hears the zoom while a pinch goes on (pixels a second), outside React. */
  listenScale(draw: (pps: number) => void): () => void;
};

/**
 * Where the Timeline draws a part given to it as a child: a part says so on its component (`timelinePlace`), so the
 * Timeline imports none of them, and a component of yours that draws one says the same. With none it is drawn after
 * everything else.
 * `moments`: on the ruler's row beneath the playhead's flag, through the lanes under the rows, and over them (markers,
 * the span that loops, beats); one instance in each place (PlaceContext says which), and one that draws nothing while
 * there is no ruler to stand on, so its acts and its keys go on.
 * `view`: in place of the ruler and the rows (the scenes of a film).
 * `rows`: in place of the rows alone, under the ruler and the playhead and at the lanes' zoom (the curves of the values).
 * At a desk only: under a finger the rows stay.
 * `over`: over the ruler, beside the names and as wide as the lanes, while there are lanes (a map of the whole of them).
 */
export type TimelinePlace = 'moments' | 'view' | 'rows' | 'over';

/** A tempo as the ruler draws it: beats a minute, where beat 1 falls in the timeline's own seconds, beats to a bar. */
export type TimelineBeats = { bpm: number; first: number; perBar: number };

/** What a component on the moments says of itself, read before anything is drawn (on a server too). */
export type MomentsPart = {
  timelinePlace?: TimelinePlace;
  /** The beats it brings the ruler, from its own props and the Timeline's tempo; null for none. */
  timelineBeats?(props: never, bpm: number | undefined): TimelineBeats | null;
};

/**
 * What a part on the moments brings to the Timeline for as long as it is there (`add`). The Timeline asks when it needs
 * to know, outside React, and each answers with what is so at that moment.
 */
export type TimelineAddition = {
  /** A press on the ruler or the lanes, with any button, heard before the Timeline looks at it: true when it was the
   *  part's, and the Timeline then leaves it alone. */
  press?(event: PointerEvent): boolean;
  /** Moments a drag may hold to near `t`, besides the Timeline's own; the scrubbed playhead holds to these alone. Which
   *  of them all holds is the one rule's to say (snap.ts). */
  targets?(t: number): readonly SnapTarget[];
  /** What there is to say of a moment after its time ("on the beat"), in the tag of a drag and once it has landed. */
  says?(t: number): string | null;
  /** What it has in hand is given up: a second finger has landed, or a hold has opened a menu. */
  giveUp?(): void;
  /** What of its own an element is, for the menu of a right click, ⇧ F10 or a hold; asked before the Timeline looks. */
  target?(el: Element): TimelineTarget | null;
  /** Its lines in the menu of what was landed on: above the Timeline's own, with a line between them. Asked for only
   *  while the lanes are drawn. */
  lines?(target: TimelineTarget): readonly MenuEntry[];
  /** The name of the menu of something of its own (its sheet's title, under a finger). */
  title?(target: TimelineTarget): string | null;
  /** A key pressed in the Timeline, heard before the Timeline's own table (as `is` reads it); true when it was the part's.
   *  With no lane drawn it is not asked: such a key is the page's. */
  onKey?(event: ReactKeyboardEvent<HTMLElement>, is: (keys: string) => boolean): boolean;
};

/** A drag of a part's own (a marker, an end of the loop), kept to the Timeline's rules and drawn as its own drags are. */
export type TimelinePull = {
  /** Seconds the pointer has travelled since the press, at the zoom of now. */
  by(at: DragAt): number;
  /** Where a moment brought to `t` lands: by the one rule (snap.ts), beside every key, bar and part there is. */
  land(t: number, at: DragAt): Landing;
  /** Draws it at `t`: the guide while something holds it, and the time in a tag over it (under a finger, in the loupe). */
  show(t: number, landing: Landing, at: DragAt): void;
  /** Let go or given up: the guide and the tag go. */
  end(): void;
};

/**
 * A view drawn in place of the Timeline's rows (the scenes of a film, the curves of a track). While one stands the
 * Timeline draws neither its ruler nor its lanes; the zoom in its head, and the zoom's keys, are the view's; and the
 * keys that act on rows have nothing to act on. Its rows, their choice, its zoom and its moment wait for their return.
 */
export type TimelineView = {
  /** How near it is drawn (1: the whole of it in its room), and the nearest it goes. */
  zoom: number;
  most: number;
  /** Nearer or farther by a factor (− and +), and the whole of it (⇧ 1). */
  zoomBy(factor: number): void;
  fit(): void;
  /** What the folded head draws for it, where the Timeline is given no strip of its own. */
  strip?: ReactNode;
};

/**
 * The lanes as they stand in view, for a part that maps the whole of them: read and moved outside React, in the pixels
 * of the lanes themselves (their two margins of 12 px among them).
 */
export type TimelineLanes = {
  /** Where the view starts on the lanes, how much of them it shows, and how wide they are drawn. */
  start(): number;
  room(): number;
  width(): number;
  /** Moves the view to start there, as near as it goes. */
  go(start: number): void;
  /** Nearer or farther by a factor, a place of the lanes held where it is in the view; `rest`, once it is over. */
  zoomBy(factor: number, about: number): void;
  rest(): void;
  /** The whole length in their room (⇧ 1). */
  fit(): void;
  /** Hears them each time they scroll, are drawn at another zoom or have another room. */
  listen(heard: () => void): () => void;
  /**
   * The width a part in the rows' place keeps for itself at the start of the lanes (a list docked there). They keep
   * their scale and show that much less, and what is in view stays where it was on the screen. Two things come out
   * beside the part, which would cover them: the beginning, where the lanes stood at it, and the playhead.
   */
  dock(width: number): void;
};

/** What the Timeline gives every part inside it: nothing here changes as it plays, at a step or as something is chosen. */
export type TimelineShared = {
  messages: Messages;
  words: TimelineWords;
  length: number;
  fps: number;
  tempo: number | undefined;
  /** The beats a part on the moments brings, drawn on the ruler in place of the tempo's own. */
  beats: TimelineBeats | null;
  model: TimeModel;
  /** Pixels a second at rest (React's), for what is worked out once per render. */
  pps: number;
  /** How near the lanes are drawn, at rest (1: the whole length in their room). */
  zoom: number;
  lanes: TimelineLanes;
  look: 'bars' | 'blocks' | 'dope';
  /** Keys and bars can be moved, added and eased. */
  editable: boolean;
  /** Groups can be moved, by moment. */
  groupsEditable: boolean;
  barsEditable: boolean;
  bus: TimeBus;
  /** Refs for what stands at the playhead and at the peek: each is told its place itself, by --pu-timeline-at or -peek. */
  playheadAt: RefCallback<HTMLElement>;
  peekAt: RefCallback<HTMLElement>;
  /** The playhead at rest, asked outside a drawing: what draws it takes `useMoment`, and is drawn as it changes. */
  timeAtRest(): number;
  /** Whether it plays now: by its Transport, or by its clock. */
  playing(): boolean;
  /** Whether a key is chosen. */
  keyChosen(): boolean;
  /** Rows by id. What draws one takes `useRows` too, and is drawn as they change. */
  rowOf(id: string): TimelineRow | undefined;
  /** The press on a track's diamond, or K. */
  toggleKeyHere(row: string): void;
  /** A twist pressed. `all`: ⌥ Click, every row at once. */
  twist(row: string, all: boolean): void;
  /**
   * The playhead to a moment ('scrub' | 'jump' | 'step' | 'key'), told to the consumer. A view that has just opened
   * another scene says how long that one is (`within`): the length given is still the one before it.
   */
  goTo(t: number, how: 'scrub' | 'jump' | 'step' | 'key', within?: number): void;
  /** A scrub's live moment: the playhead, the flag and the clock, outside React. */
  show(t: number): void;
  /** Keys before and after the playhead on any row (or a row), for the transport and the diamond's menu. */
  keyBefore(row?: string): { row: string; key: Key } | null;
  keyAfter(row?: string): { row: string; key: Key } | null;
  /** Opens a key's popover. */
  openPopover(row: string, keys: readonly string[]): void;
  /** Ruler format, as the Ruler last told it. */
  rulerFormat: 'seconds' | 'timecode';
  setRulerFormat(format: 'seconds' | 'timecode'): void;
  /**
   * Commits key moves made by a part (the KeyPopover) as one step. Given the gesture of the preview it ends (a time
   * dialled, then let go), it is that gesture's one commit; any other preview is cancelled first.
   */
  commitKeys(moves: readonly KeyMove[], label: string, kind: 'type' | 'menu' | 'drag' | 'key' | 'set', to?: (c: Commit<readonly KeyMove[]>) => void, gesture?: string): void;
  /**
   * A preview of keys (an easing rested on, a value or a time typed, scrubbed or dialled) and its end (null: a
   * cancel). Keys whose time it changes are drawn there, as a held arrow draws them. A gesture of the part's own keeps
   * its inputs and its commit under one id.
   */
  previewKeys(moves: readonly KeyMove[] | null, gesture?: string): void;
  newKeyEase: Ease;
  /** An id for a key made by a part. */
  newKey(): string;
  /** Whether drags hold to what is near them: the one switch, in the head. */
  snapping: boolean;
  setSnapping(on: boolean): void;
  /** Whether its height is dragged by its top edge. */
  resizable: boolean;
  /** The Transport drawn inside it, for Space, ⇧ Space and ⇧ L. */
  transport: { current: TransportControl | null };
  /** Folded to its head: a view draws nothing but its strip. */
  folded: boolean;
  /**
   * A view stands in place of the rows. It says so itself, in a layout effect, and again when its zoom or its strip
   * changes; the function given back ends it (nothing, if another has taken its place meanwhile).
   */
  stand(view: TimelineView): () => void;
  /** Opens the menu of what was held there as a right click on it does: a view's own ruler has the ruler's. */
  menuAt(on: Element, x: number, y: number, how: 'keyboard' | 'pointer' | 'hold'): void;
  /**
   * A part that belongs in the rows' place and is not a child of the Timeline's own asks for it, once it is mounted:
   * it is given the element to draw in while there are lanes, and null while there are none. The function given back
   * ends it.
   */
  takeRows(give: (place: HTMLElement | null) => void): () => void;
  /**
   * For a part as it takes the rows' place: the keyboard, when it was on one of them, goes on to what `to` finds (it is
   * told the id of the key the keyboard was on). Nothing happens when it was not.
   */
  takeKeyboard(to: (key: string | null) => HTMLElement | SVGElement | null | undefined): void;
  /** What a view leaves for its return (its zoom, how far along it was), by its own name, for the Timeline's life. */
  kept: Map<string, unknown>;
  /** Where the Timeline is in its document, for parts that write the moment themselves. */
  root(): HTMLElement | null;
  /** A part on the moments joins the Timeline, in a layout effect; the function given back takes it out again. */
  add(addition: TimelineAddition): () => void;
  /** A part's own drag has begun: what is dragged, the ids that move with it, and the element its points are measured in. */
  pull(what: Dragged, moving: ReadonlySet<string>, within: HTMLElement): TimelinePull;
  /** Hands a press to the scrub: a finger that travels from something of the part's that it does not move. */
  scrub(press: PointerEvent): void;
  /** Says a commit of the part's own aloud as the Timeline says its own: its label, the moment it came to, and what
   *  there is to say of that moment ("Move marker, 2.50 seconds, on the beat"). */
  say(label: string, t: number): void;
  /** What the parts on the moments have to say of a moment ("at Lands", "on the beat"), for what tells a moment itself. */
  says(t: number): readonly string[];
  /** A part on the moments tells, after each drawing of its own, that what it says of one may be another thing now. */
  resaid(): void;
  /** Hears of it; the function given back stops that. */
  listenResaid(hear: () => void): () => void;
};

export const TimelineContext = createContext<TimelineShared | null>(null);

/** The Timeline a part is drawn in, or null outside one. */
export function useTimeline(): TimelineShared | null {
  return useContext(TimelineContext);
}

export const MomentContext = createContext<number>(0);
/** The playhead at rest, for what draws it: such a part is drawn again at every step and as a play ends. */
export const useMoment = (): number => useContext(MomentContext);

/** Whether any row has a key before the playhead at rest, and after it: what the buttons that go there say. */
export type KeysBeside = { before: boolean; after: boolean };
export const BesideContext = createContext<KeysBeside>({ before: false, after: false });

export const RowsContext = createContext<readonly TimelineRow[]>([]);
/** The rows as they stand, for what draws them. */
export const useRows = (): readonly TimelineRow[] => useContext(RowsContext);

/** What of the rows is picked. */
export type TimelinePicks = {
  chosen: ReadonlySet<string>;
  /** The key, the bar or the group held by a drag, for its tag. */
  held: string | null;
  /** Keys drawn apart from the run they stand in while a preview moves some of the run and not the rest. */
  apart: ReadonlySet<string>;
  /** The item that holds the grid's one tab stop. */
  focusId: string | null;
};

/** What a row is drawn from beside itself and what is picked in it. */
export type TimelineLane = Pick<
  TimelineShared,
  'messages' | 'words' | 'model' | 'pps' | 'length' | 'look' | 'editable' | 'barsEditable' | 'groupsEditable' | 'bus' | 'timeAtRest' | 'rowOf' | 'toggleKeyHere' | 'goTo' | 'keyBefore' | 'keyAfter' | 'openPopover'
>;

/** What a key, a track and a bar are drawn from. The Timeline gives it with all that is picked, for one drawn wherever a
 *  page wants it; each of its own rows gives it with what is picked in that row. */
export const LaneContext = createContext<(TimelineLane & TimelinePicks) | null>(null);

/** What a Timeline draws, with what it gives the parts in it. */
export function givenTo(given: { shared: TimelineShared; moment: number; beside: KeysBeside; lane: TimelineLane & TimelinePicks; rows: readonly TimelineRow[] }, drawn: ReactNode): JSX.Element {
  const { shared, moment, beside, lane, rows } = given;
  const rowsIn = h(LaneContext.Provider, { value: lane }, h(RowsContext.Provider, { value: rows }, drawn));
  return h(TimelineContext.Provider, { value: shared }, h(MomentContext.Provider, { value: moment }, h(BesideContext.Provider, { value: beside }, rowsIn)));
}

/** Where a part is being drawn inside the Timeline: on the ruler's row, through the lanes under the rows, over them
 *  (`lanes`), or in place of the rows; null: nowhere in particular. */
export const PlaceContext = createContext<'ruler' | 'under' | 'lanes' | 'rows' | null>(null);

/** Whether the density scope an element sits in is touch (the scopes' own switch, --pu-touch-only). */
export function isTouchScope(el: Element | null): boolean {
  if (!el) return false;
  return el.ownerDocument.defaultView?.getComputedStyle(el).getPropertyValue('--pu-touch-only').trim() === 'block';
}
