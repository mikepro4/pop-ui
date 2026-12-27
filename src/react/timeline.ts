'use client';
// Timeline: the container of time. A head with the transport in its middle, a ruler, a column of names, rows of keys
// and bars in lanes, and the playhead. The Timeline never writes rows: every change of keys or bars goes out as input
// while a gesture goes on and as one commit when it ends, so undo is the consumer's history. The moment moves outside
// React: a scrub, the clock and a drag write CSS variables and a few texts, and React draws at the press and the
// release only. Lanes place every key and bar by a CSS calc of its moment and the pixels a second, so a pinch zooms
// them without React; past 40 rows only those in view are drawn.
import {
  Children,
  createElement as h,
  isValidElement,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactElement,
  type ReactNode,
  type Ref,
  type RefCallback,
} from 'react';
import { stronger as strongerEase } from '../time/feel.ts';
import { applyMoves } from '../time/moves.ts';
import { keysNear, speedAt, valueAt } from '../time/track.ts';
import { easeAt } from '../time/ease.ts';
import type { Ease, Key, KeyMove, Player, TimeClock, TimeModel } from '../time/types.ts';
import { afterDrawing } from './after-drawing.ts';
import { announce } from './announce.ts';
import { pressKeys } from './button.ts';
import { FoldStrip, type FoldStripProps } from './fold-strip.ts';
import { nextGesture } from './gesture.ts';
import { IconButton } from './icon-button.ts';
import { KeyPopover, type KeyPopoverProps } from './key-popover.ts';
import { askKeys, hasCommand } from './match-keys.ts';
import { Menu, type MenuEntry } from './menu.ts';
import { useMessages } from './messages-provider.ts';
import { sameFields } from './same.ts';
import { useSteady } from './steady.ts';
import { namedRow, useTimelineWords } from './timeline-messages.ts';
import { guardLift, type LiftGuard } from './lift-guard.ts';
import { neverTheBrowsers, typedFieldAt } from './menu-host.ts';
import { menuNamed, type MenuNames } from './part-menu.ts';
import { joinRefs, ownEvents, useBrowserLayoutEffect } from './parts.ts';
import { peekTeller } from './peek.ts';
import { timeGlyph } from './time-glyphs.ts';
import {
  arriveSlowly,
  clamp,
  INSET,
  laneWidth,
  leaveSlowly,
  onFrame,
  phaseOf,
  pixelsPerSecond,
  rowsInView,
  seconds,
  stretchAnchor,
  sortedKeys,
  stretchFactor,
  tOf,
  topsOf,
  xOf,
  ZOOM_MAX,
  ZOOM_MIN,
  ZOOM_STEP,
} from './timeline-math.ts';
import { moveGathered, rowsByMoment, spanOf, type Gathered, type GroupMove, type TimelineGroup } from './timeline-groups.ts';
import { snap, type Dragged, type Landing, type SnapTarget } from './snap.ts';
import { givenTo, isTouchScope, PlaceContext, type BarRow, type BarSpan, type MomentsPart, type TimeBus, type TimelineAddition, type TimelineLane, type TimelinePicks, type TimelinePlace, type TimelinePull, type TimelineRow, type TimelineShared, type TimelineTarget, type TimelineView, type TrackRow } from './timeline-context.ts';
import { backTo, changeOf, gestureStart, noteInput, stillHeld, type GestureStart } from './timeline-change.ts';
import { bindLines, timelineLines } from './timeline-lines.ts';
import { at, BarPart, keyedAt, KeyPart, picksOf, RowView, TrackPart, useKept, type Below, type BarProps, type KeyProps, type TrackProps } from './timeline-rows.ts';
import { Playhead, Ruler, type PlayheadProps, type RulerProps } from './timeline-ruler.ts';
import { Transport, type TransportProps } from './transport.ts';
import { Tooltip } from './tooltip.ts';
import type { Commit } from './types.ts';
import { keepTyped } from './typing.ts';
import { useLongPress, type LongPressAt } from './use-long-press.ts';
import { createPointerDrag, useLatest, type DragAt, type PointerDragOptions } from './use-pointer-drag.ts';
import { useTrackpad, type TrackpadPoint } from './use-trackpad.ts';
import { useTouchView } from './use-touch-view.ts';

export type { BarSpan, TimelineRow, TimelineTarget } from './timeline-context.ts';
export type { GroupMove, TimelineGroup } from './timeline-groups.ts';

const TIME_MODEL: TimeModel = { valueAt, easeAt, speedAt };

export type TimelineProps = {
  /** Draws its loading state until the consumer's data is ready; the head and the transport keep working. */
  loading?: boolean;
  /** Seconds the lanes show. */
  length: number;
  /** Frames a second of the piece: every drag and every step lands on its frames. */
  fps: number;
  /** Beats a minute: faint beats on the ruler. */
  tempo?: number;
  /** The playhead at rest. */
  time: number;
  /** Once when a scrub ends (snapped to a frame), a press on a key, a step or a jump. */
  onTime(t: number, how: 'scrub' | 'jump' | 'step' | 'key'): void;
  /** At most once a frame while the playhead is dragged: draw the picture here, outside React. */
  onTimeInput?(t: number): void;
  /**
   * Where the peek line stands, over the ruler or the lanes, in seconds: a mouse only, at most once a frame, and only as
   * it changes. null at once as the mouse leaves or a press begins. It draws nothing anew by itself: show the picture of
   * that moment here, outside React, and put back the playhead's at null. An `onPeek` that is taken away while the mouse
   * rests there hears no null: whoever takes it away puts back the playhead's itself.
   */
  onPeek?(t: number | null): void;
  /** A player's moment (createClock): the playhead follows it without React while it plays. */
  clock?: TimeClock;
  /** 1 fits the length to the lanes; up to 16. */
  zoom?: number;
  defaultZoom?: number;
  /** Once, 180 ms after the last pinch event or at a press of − + ⇧ 1. Never history. */
  onZoom?(zoom: number): void;
  rows: readonly TimelineRow[];
  /**
   * How the rows stand: a row a layer, as `rows` has them (default); or `moment`, a row for each of `groups`, in the order
   * of their moments, unfolding to its layers, and under them the rows that are in none. The rows are the same either way.
   */
  rowsBy?: 'layer' | 'moment';
  /** What comes together in the scene, for the rows by moment. */
  groups?: readonly TimelineGroup[];
  /** Where a drag of a whole group has its layers now, at most once a frame. */
  onGroupInput?(move: GroupMove, gesture: string): void;
  /** Given: a group's bar can be dragged, all its layers as one gesture and one step. Apply its bars and its keys; `from`
   *  puts them back. */
  onGroupCommit?(c: Commit<GroupMove>): void;
  onGroupCancel?(from: GroupMove, gesture: string): void;
  /** A bar's or a group's twist, of `groups` too. */
  onOpen?(row: string, open: boolean): void;
  /** Key ids and bar row ids, unique across the timeline. */
  selected?: readonly string[];
  defaultSelected?: readonly string[];
  onSelect?(ids: string[]): void;
  onKeysInput?(moves: readonly KeyMove[], gesture: string): void;
  /**
   * Given: keys can be moved, added, copied, eased and deleted. Left out: the timeline only shows them. A gesture's
   * `from` puts back the rows as they stood before its first input, whether you applied its inputs or not. A key
   * committed from its popover or sheet stays drawn where it went for up to 400 ms while you have not drawn rows that
   * carry the commit; a store slower than that sees the key go back once, at 400 ms, and come forward once when it
   * draws them.
   */
  onKeysCommit?(c: Commit<readonly KeyMove[]>): void;
  /** from: the moves that put back every key the inputs moved. */
  onKeysCancel?(from: readonly KeyMove[], gesture: string): void;
  onBarInput?(bar: BarSpan, gesture: string): void;
  onBarCommit?(c: Commit<BarSpan>): void;
  onBarCancel?(from: BarSpan, gesture: string): void;
  /** The easing a key added by K, a double-click or the diamond arrives with. Default 'linear'. */
  newKeyEase?: Ease;
  /** Ids for new keys. Default crypto.randomUUID. */
  newId?(): string;
  snapping?: boolean;
  defaultSnapping?: boolean;
  onSnapping?(on: boolean): void;
  folded?: boolean;
  onFold?(folded: boolean): void;
  /** The name column's width at a desk, from 160 px to --pu-timeline-names-most; told once when its edge is let go. */
  namesWidth?: number;
  onNamesWidth?(px: number): void;
  look?: 'bars' | 'blocks' | 'dope';
  /** The menu of what was pointed at; null: the default lines. */
  menu?(target: TimelineTarget, lines: readonly MenuEntry[]): readonly MenuEntry[] | null;
  model?: TimeModel;
  /** The head's two sides; false: no head (the transport is then placed by the consumer). */
  head?: { start?: ReactNode; end?: ReactNode } | false;
  /** Its button that folds it, at the head's end, with the hairline before it. false: what it stands in folds it. */
  foldButton?: boolean;
  /** What the folded head shows where snapping and zoom were. Default a FoldStrip of the whole length. */
  strip?: ReactNode;
  /** A row of your own; null draws it as usual. */
  renderRow?(row: TimelineRow, parts: TimelineParts): ReactNode | null;
  /** Its accessible name, and the corner's words. Default: the timeline's word for it. */
  label?: string;
  /** The length after the corner's words. false where it is said elsewhere (a field that sets it). */
  cornerLength?: boolean;
  /** A line of your own under the rows, on the same seconds: words that are spoken, a waveform. */
  foot?: TimelineFoot;
  /** Drawn inside a surface of yours: no ground, ring or shadow of its own. */
  flush?: boolean;
  /** A grip on the top edge that resizes it (between --pu-timeline-height-least and -most). Left out, its height is your layout's. */
  resizable?: boolean;
  /** Its height in px while resizable; told once when the grip is let go or stepped. */
  height?: number;
  defaultHeight?: number;
  onHeight?(px: number): void;
  /** Ruler, Playhead, Transport, KeyPopover, and what stands on its moments (Markers, Beats). */
  children?: ReactNode;
  ref?: Ref<HTMLDivElement>;
};

/**
 * The line under the rows. Its name stands in the names' column; what is in its lane is yours, and so is every press on it and
 * every key pressed in it. Second `t` stands at `calc(var(--pu-timeline-inset) + var(--pu-timeline-pps) * t)` from the lane's
 * left. It is as tall as a row, or as what you put in it.
 */
export type TimelineFoot = { name: string; icon?: ReactNode; lane: ReactNode };

export type TimelineParts = {
  Ruler: (props: RulerProps) => JSX.Element | null;
  Track: (props: TrackProps) => JSX.Element;
  Bar: (props: BarProps) => JSX.Element;
  Key: (props: KeyProps) => JSX.Element;
  Playhead: (props: PlayheadProps) => JSX.Element | null;
  Transport: (props: TransportProps) => JSX.Element;
  KeyPopover: (props: KeyPopoverProps) => JSX.Element | null;
  FoldStrip: (props: FoldStripProps) => JSX.Element;
};

const PARTS: TimelineParts = { Ruler, Track: TrackPart, Bar: BarPart, Key: KeyPart, Playhead, Transport, KeyPopover, FoldStrip };

/** The rows' heights where the stylesheet cannot be read (a server, a test's small DOM): bars, blocks and dope, a row and a track. */
const HEIGHTS = { bars: [24, 20], blocks: [32, 24], dope: [20, 16] } as const;
/** The tallest a row may be that says its own height (px). */
const TALLEST = 160;
type Look = keyof typeof HEIGHTS;
/** What a finger needs of a row, worked out of its target: all of the 44 px under one, and nothing at a desk (20 and 32 px).
 *  A page that sets the rows' tokens for a desk has set them on a phone as well. */
const FINGERS = 'min(var(--pu-target), (var(--pu-target) - 32px) * 4)';
/** How tall the rows of a kind are in a look, as CSS says it. */
const kindTall = (kind: TimelineRow['kind'], look: Look): string => `max(var(--pu-timeline-${kind === 'track' ? 'sub' : 'row'}${look === 'bars' ? '' : `-${look}`}), ${FINGERS})`;
/** And one that says its own: no lower than any row, no taller than is of use. */
function ownTall(height: TimelineRow['height']): string | undefined {
  const own = typeof height === 'number' ? `${height}px` : height;
  return own && `max(var(--pu-timeline-sub-dope), min(${own}, ${TALLEST}px), ${FINGERS})`;
}
const RULER_H = 28;
const UNREAD: ReadonlyMap<string, number> = new Map();
const sameHeights = (a: ReadonlyMap<string, number>, b: ReadonlyMap<string, number>): boolean => a.size === b.size && [...a].every(([height, px]) => b.get(height) === px);
/** How far above the finger the loupe stands, and how far beside it where there is no room above. */
const LOUPE_RISE = 112;
const LOUPE_BESIDE = 56;
const NAMES = 200;
const NAMES_LEAST = 160;
const NAMES_MOST = 360;
/** How long after a scroll's last event the rows count as still again. */
const SCROLL_REST = 120;
/**
 * The longest a committed key stays drawn where it went while the consumer has not drawn rows that carry it: a store
 * slower than this shows the key go back once at this moment and come forward once when it applies the commit.
 */
const SETTLE_MOST = 400;
/** Times are stored to a millionth of a second: nearer than that, a key stands where it is drawn. */
const STORED = 1e-6;
/**
 * How far a finger on the ruler wavers, in pixels, and is still held there. The playhead goes under it at the press and
 * follows it from here on: a scrub that began with the first pixel would leave the ruler's own menu out of its reach.
 */
const WAVER = 4;

type Moving = { row: string; id: string; t0: number; el: HTMLElement | null };
/** A zoom's anchor: a moment and the place in the scroller it stays at. */
type ZoomAnchor = { t: number; at: number };
type Gesture =
  | { kind: 'scrub'; from: number; t: number; finger: boolean }
  | {
      kind: 'keys';
      grab: { row: string; id: string; t0: number };
      pressedChosen: boolean;
      toggled: boolean;
      ids: readonly string[];
      moving: Moving[];
      stretch: boolean;
      moves: KeyMove[] | null;
      sent: boolean;
      targets: SnapTarget[];
      /** The rows before its first input, and what its inputs reach. */
      start: GestureStart | null;
    }
  | {
      kind: 'bar';
      row: BarRow;
      edge: 'move' | 'start' | 'end';
      el: HTMLElement | null;
      style: string;
      span: BarSpan | null;
      sent: boolean;
      still: boolean;
      toggled: boolean;
      targets: SnapTarget[];
      /** The keys beneath it, where the drag found them. */
      under: { id: string; t: number }[];
    }
  | {
      kind: 'group';
      /** As the press found it: a consumer that applies the inputs has moved its rows since. */
      gathered: Gathered;
      el: HTMLElement;
      move: GroupMove | null;
      sent: boolean;
      still: boolean;
      pressedChosen: boolean;
      toggled: boolean;
      targets: SnapTarget[];
    }
  | { kind: 'marquee'; x0: number; y0: number; add: boolean; box: { x: number; y: number; w: number; h: number } | null };

type Shown = { row: TimelineRow; open: boolean; below: Below | null; begins: boolean; depth: number; hue: string | undefined };

/** The rows that show (those under a folded row do not), with what a folded row holds beneath it. */
function showRows(rows: readonly TimelineRow[]): Shown[] {
  const out: Shown[] = [];
  let hideBelow = Infinity;
  // The hue each depth is drawn in: a row's own, else that of the row it sits under (a track takes its bar's).
  const hues: (string | undefined)[] = [];
  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i]!;
    const depth = row.depth ?? 0;
    const own = row.kind === 'group' ? undefined : row.hue;
    hues.length = depth + 1;
    hues[depth] = own !== undefined ? String(own) : depth > 0 ? hues[depth - 1] : undefined;
    if (depth > hideBelow) continue;
    hideBelow = Infinity;
    const open = row.kind === 'track' ? true : row.kind === 'group' ? row.open : row.open ?? true;
    let below: Below | null = null;
    if (row.kind !== 'track') {
      // One mark for a moment, however many of its keys stand there: every mark is placed anew at each step of a zoom.
      const times = new Set<number>();
      let from = Infinity;
      let to = -Infinity;
      let any = false;
      for (let j = i + 1; j < rows.length && (rows[j]!.depth ?? 0) > depth; j += 1) {
        any = true;
        const r = rows[j]!;
        if (r.kind === 'track') for (const k of r.keys) times.add(k.t);
        if (r.kind === 'bar') {
          from = Math.min(from, r.from);
          to = Math.max(to, r.to);
        }
      }
      if (any) below = { times: [...times], from: Number.isFinite(from) ? from : 0, to: Number.isFinite(to) ? to : 0 };
    }
    if (!open) hideBelow = depth;
    out.push({ row, open, below, begins: row.kind !== 'track', depth, hue: hues[depth] });
  }
  return out;
}

/** A small bus: the moment and the zoom to whoever listens, outside React. */
function createBus(now: () => number): TimeBus & { tell(t: number): void; tellScale(pps: number): void } {
  const times = new Set<(t: number) => void>();
  const scales = new Set<(pps: number) => void>();
  return {
    now,
    listen(draw) {
      times.add(draw);
      return () => void times.delete(draw);
    },
    listenScale(draw) {
      scales.add(draw);
      return () => void scales.delete(draw);
    },
    tell(t) {
      for (const draw of [...times]) draw(t);
    },
    tellScale(pps) {
      for (const draw of [...scales]) draw(pps);
    },
  };
}

/**
 * What stands at one place along the lanes (the playhead and its flag; the peek and its time), each told the place itself.
 * Written on the root it would be every row's as well: all of them were styled anew at each step of a scrub.
 */
function placedBy(name: string): { ref: RefCallback<HTMLElement>; to(px: number): void } {
  const all = new Set<HTMLElement>();
  let place = '';
  return {
    ref: (el) => {
      if (!el) return;
      all.add(el);
      if (place) el.style.setProperty(name, place);
      return () => void all.delete(el);
    },
    to(px) {
      place = `${px}px`;
      for (const el of all) el.style.setProperty(name, place);
    },
  };
}

const isField = (el: EventTarget | null): boolean =>
  el instanceof Element && (el.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]') !== null);

const defaultId = (): string => {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  return c?.randomUUID ? c.randomUUID() : `k${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
};

/**
 * A drag of one of the timeline's edges (the name column's, the top's): the size it starts from, a way to draw a size
 * while the drag goes on (outside React; it returns the size it drew, held to its limits), and the size told once on
 * release. Down and to the start make a top edge larger, so `y` counts up as the pointer goes up.
 */
function edgeDrag(axis: 'x' | 'y', size: () => number, draw: (px: number) => number, tell: (px: number) => void) {
  let start = 0;
  let drawn = 0;
  return createPointerDrag(() => ({
    axis,
    onPress() {
      start = size();
      drawn = start;
    },
    onMove(at: DragAt) {
      drawn = draw(start + (axis === 'x' ? at.dx : -at.dy));
    },
    onEnd(_at: DragAt, moved: boolean) {
      if (moved) tell(Math.round(drawn));
    },
    onCancel() {
      draw(start);
    },
  }));
}

/** A drawn length read from the stylesheet (a token), or the fallback where it cannot be read. */
function cssPx(el: Element | null, name: string, fallback: number): number {
  if (!el) return fallback;
  const view = el.ownerDocument.defaultView;
  const n = parseFloat(view?.getComputedStyle(el).getPropertyValue(name) ?? '');
  return Number.isFinite(n) && n > 0 ? n : fallback;
}


const NO_TARGETS: readonly SnapTarget[] = [];
/** A row while the page's data is on its way. */
const SKELETON = h('span', { className: 'pu-timeline__skeleton' });
const NOTHING: ReadonlySet<string> = new Set();

/** Where a child says of itself (`timelinePlace` on its component) that it is drawn. */
const placeOfChild = (child: ReactNode): TimelinePlace | undefined => (isValidElement(child) ? (child.type as MomentsPart).timelinePlace : undefined);
const onMoments = (child: ReactNode): boolean => placeOfChild(child) === 'moments';
const isView = (child: ReactNode): boolean => placeOfChild(child) === 'view';
/** The sheet's width: the names, what a part has docked beside them, and the lanes. */
const sheetWidth = (lanes: string): string => `calc(var(--pu-timeline-names) + var(--pu-timeline-dock) + ${lanes})`;
const isInRows = (child: ReactNode): boolean => placeOfChild(child) === 'rows';
/** Whether an element is a part's that stands in the rows' place: what happens to it is that part's to hear. */
const ofPart = (el: Element): boolean => el.closest('.pu-timeline__part') !== null;

type Clip = { from: number; rows: { row: string; keys: { dt: number; v: number; ease: Ease }[] }[] };

function TimelineBase(props: TimelineProps): JSX.Element {
  const messages = useMessages();
  const words = useTimelineWords();
  // A rate or a length that is not a positive finite number is the empty state: the default rate, no length.
  const fps = Number.isFinite(props.fps) && props.fps > 0 ? props.fps : 30;
  const empty = !(Number.isFinite(props.length) && props.length > 0);
  const length = empty ? 1 / fps : Math.max(props.length, 1 / fps);
  const look = props.look ?? 'bars';
  const model = props.model ?? TIME_MODEL;
  const label = props.label ?? words.timeline;
  const { foldButton = true, cornerLength = true, foot } = props;
  const editable = Boolean(props.onKeysCommit);
  const barsEditable = Boolean(props.onBarCommit);
  const groupsEditable = Boolean(props.onGroupCommit);
  const newKeyEase = props.newKeyEase ?? 'linear';
  const latest = useLatest(props);

  // ------------------------------------------------------------------------------- controlled and uncontrolled
  const [zoomOwn, setZoomOwn] = useState(props.defaultZoom ?? 1);
  /** One more each time a zoom is told to an application that keeps it: what it answers is then drawn, whatever it is. */
  const [answered, setAnswered] = useState(0);
  const zoom = clamp(props.zoom ?? zoomOwn, ZOOM_MIN, ZOOM_MAX);
  const [chosenOwn, setChosenOwn] = useState<readonly string[]>(props.defaultSelected ?? []);
  const chosenList = props.selected ?? chosenOwn;
  const chosen = useMemo(() => new Set(chosenList), [chosenList]);
  const [snapOwn, setSnapOwn] = useState(props.defaultSnapping ?? true);
  const snapping = props.snapping ?? snapOwn;
  const [foldedOwn, setFoldedOwn] = useState(false);
  const folded = props.folded ?? foldedOwn;
  const [namesOwn, setNamesOwn] = useState<number | null>(null);
  const namesGiven = props.namesWidth ?? namesOwn;
  const [rulerFormat, setRulerFormat] = useState<'seconds' | 'timecode'>('seconds');
  // A view in place of the rows. It says so itself once it is mounted, so it can be wrapped in a part of the
  // consumer's; one that is a child of the Timeline is known from the first drawing, on a server too.
  const [view, setView] = useState<TimelineView | null>(null);
  const viewGiven = useMemo(() => Children.toArray(props.children).some(isView), [props.children]);
  const standing = view !== null || viewGiven;
  /** Neither the ruler nor the lanes are drawn: what stands on the moments is not seen, and its keys and its lines would
   *  change what nobody sees. */
  const bare = folded || standing;
  // A part in place of the rows alone, in the lanes: a child of the Timeline, or one that has asked for the place.
  const inRowsGiven = useMemo(() => Children.toArray(props.children).some(isInRows), [props.children]);
  const [asking, setAsking] = useState<{ give(place: HTMLElement | null): void } | null>(null);

  // ------------------------------------------------------------------------------------------------- measure
  const root = useRef<HTMLDivElement | null>(null);
  // One ref callback for the root's life: a new one each render would let go of the element in every commit, while
  // the parts inside (a popover placing itself) read it.
  const rootRef = useMemo(() => joinRefs<HTMLDivElement | null>(root, props.ref), [props.ref]);
  const scroller = useRef<HTMLDivElement | null>(null);
  const sheet = useRef<HTMLDivElement | null>(null);
  const grip = useRef<HTMLDivElement | null>(null);
  const guide = useRef<HTMLSpanElement | null>(null);
  const [box, setBox] = useState(() => {
    const names = namesGiven === null ? NAMES : clamp(namesGiven, NAMES_LEAST, NAMES_MOST);
    return { width: 960, room: 960 - names, height: 240, names, most: NAMES_MOST, touch: false, tall: UNREAD, drawn: 0, measured: false };
  });
  // Every height a row may have is drawn once by itself, unseen: there a height is read, whatever it is written in, and a token
  // that changes is heard of.
  const { rows: rowsGiven, groups } = useKept(props.rows, props.groups);
  const heightsHere = useMemo(() => [...new Set([kindTall('bar', look), kindTall('track', look), ...[...rowsGiven, ...groups].flatMap(({ height }) => ownTall(height) ?? [])])].join('\n'), [rowsGiven, groups, look]);
  const probes = useRef<HTMLDivElement | null>(null);
  const measure = useCallback(() => {
    const el = root.current;
    const sc = scroller.current;
    if (!el) return;
    const touch = isTouchScope(el);
    const most = cssPx(el, '--pu-timeline-names-most', NAMES_MOST);
    // A width that is given stands at a desk. Under a finger the stylesheet's own does, and is read with the other gone.
    if (touch) el.style.removeProperty('--pu-timeline-names');
    const names = touch || namesGiven === null ? cssPx(el, '--pu-timeline-names', NAMES) : clamp(namesGiven, NAMES_LEAST, most);
    const tall = new Map(heightsHere.split('\n').flatMap((height, i) => {
      const px = cssPx(probes.current?.children[i] ?? null, 'height', 0);
      return px ? [[height, px]] : [];
    }));
    const next = { width: el.clientWidth || 960, room: Math.max(120, (sc?.clientWidth || el.clientWidth || 960) - names), height: sc?.clientHeight || 240, names, most, touch, tall, drawn: el.offsetHeight, measured: true };
    setBox((was) => (sameFields(was, next, { tall: sameHeights }) ? was : next));
  }, [heightsHere, namesGiven]);
  useBrowserLayoutEffect(() => {
    measure();
    const el = root.current;
    const view = el?.ownerDocument.defaultView as (Window & { ResizeObserver?: typeof ResizeObserver }) | null | undefined;
    if (!el || !view?.ResizeObserver) return;
    // While the top edge or the names' is dragged the timeline is drawn outside React; it is measured again when let go.
    const watch = new view.ResizeObserver(() => {
      if (![edge, grip].some((one) => one.current?.hasAttribute('data-dragging'))) measure();
    });
    for (const one of [el, scroller.current, ...(probes.current?.children ?? [])]) if (one) watch.observe(one);
    return () => watch.disconnect();
  }, [measure, bare]);

  /** No rows are drawn: a part stands in their place. Under a finger they stay. */
  const parted = !bare && !box.touch && (inRowsGiven || asking !== null);
  const laneW = laneWidth(box.room, zoom);
  const pps = pixelsPerSecond(laneW, length);

  // ------------------------------------------------------------------------------------------------ the rows
  const [groupsOpen, setGroupsOpen] = useState<ReadonlySet<string>>(NOTHING);
  const byMoment = useMemo(
    () => (props.rowsBy === 'moment' ? rowsByMoment(rowsGiven, groups, (group) => group.open ?? groupsOpen.has(group.id)) : null),
    [props.rowsBy, rowsGiven, groups, groupsOpen],
  );
  /** The rows as they stand: as given, or by moment. */
  const rows = byMoment?.rows ?? rowsGiven;
  const gathered = byMoment?.gathered;
  const shown = useMemo(() => showRows(rows), [rows]);
  const talls = useMemo(() => shown.map(({ row }) => ownTall(row.height) ?? kindTall(row.kind, look)), [shown, look]);
  const heights = useMemo(
    () =>
      shown.map(({ row: { kind, height } }, i) => {
        const read = box.tall.get(talls[i]!);
        if (read !== undefined) return read;
        if (typeof height === 'number' && height > 0) return clamp(height, box.touch ? 44 : HEIGHTS.dope[1], TALLEST);
        return box.tall.get(kindTall(kind, look)) ?? (box.touch ? 44 : HEIGHTS[look][kind === 'track' ? 1 : 0]);
      }),
    [shown, talls, look, box.tall, box.touch],
  );
  const tops = useMemo(() => topsOf(heights), [heights]);
  // Until the page is measured (a server's drawing, and the browser's first) where a row stands is the stylesheet's to
  // say: under a finger the rows are taller, and what is under the timeline would move as they grew.
  const places = useMemo(() => {
    if (box.measured) return { top: (i: number) => `${tops[i]}px`, height: (i: number) => `${heights[i]}px` };
    const sums = ['0px'];
    /** How many of each height stand over the next. */
    const over = new Map<string, number>();
    for (const tall of talls) {
      over.set(tall, (over.get(tall) ?? 0) + 1);
      sums.push(`calc(${[...over].map(([one, count]) => `${count} * ${one}`).join(' + ')})`);
    }
    return { top: (i: number) => sums[i]!, height: (i: number) => talls[i]! };
  }, [box.measured, tops, heights, talls]);
  const rowIndex = useMemo(() => new Map(rows.map((r) => [r.id, r])), [rows]);
  const tracks = useMemo(() => rows.filter((r): r is TrackRow => r.kind === 'track'), [rows]);
  const keyIndex = useMemo(() => {
    const map = new Map<string, { row: TrackRow; key: Key }>();
    for (const r of tracks) for (const k of r.keys) map.set(k.id, { row: r, key: k });
    return map;
  }, [tracks]);

  // ------------------------------------------------------------------------------------- the moment, outside React
  const live = useRef({ t: props.time, pps, names: box.names, dock: 0, room: box.room, zoom, scrubbing: false });
  /** Where the lanes begin in the scroller, in its own pixels: past the names and what a part has docked beside them. */
  const lanesAt = (): number => live.current.names + live.current.dock;
  const busRef = useRef<ReturnType<typeof createBus> | null>(null);
  if (!busRef.current) busRef.current = createBus(() => live.current.t);
  const bus = busRef.current;
  const [playheadAt] = useState(() => placedBy('--pu-timeline-at'));
  const [peekAt] = useState(() => placedBy('--pu-timeline-peek'));
  /** The playhead, the flag, the clock and every row's value at a moment, by a CSS variable and a few texts. */
  const show = useCallback((t: number): void => {
    live.current.t = t;
    playheadAt.to(xOf(t, live.current.pps));
    bus.tell(t);
  }, [bus, playheadAt]);
  // Folded in the middle of a pinch, the lanes will be as near when they are back: what would hear its end goes with them.
  useBrowserLayoutEffect(() => {
    if (bare && pinch.current) pinchEnd();
  }, [bare]);
  // A zoom that was told and is not what is given (refused, held to a limit, taken only later): the lanes are drawn as
  // near as they are given, about the moment the zoom was about.
  useBrowserLayoutEffect(() => {
    const told = zoomTold.current;
    if (!told || pinch.current) return;
    if (live.current.zoom === zoom || (told.heard && told.zoom !== zoom)) {
      zoomTold.current = null;
      return;
    }
    told.heard = true;
    rescale(zoom, told.about);
  }, [zoom, answered]);
  // How near they are drawn is outside React until it is told: a moment given anew, as it plays, leaves that as it is.
  useBrowserLayoutEffect(() => {
    live.current.pps = pps;
    live.current.names = box.names;
    live.current.zoom = zoom;
    sheet.current?.style.setProperty('--pu-timeline-pps', `${pps}px`);
  }, [pps, box.names, zoom, bare, answered]);
  const given = useRef(props.time);
  useBrowserLayoutEffect(() => {
    given.current = props.time;
    if (!live.current.scrubbing) show(props.time);
  }, [props.time, pps, box.names, zoom]);
  // Whoever maps the lanes hears them where they come to rest and, outside React, as they scroll and zoom.
  const lanesHeard = useRef(new Set<() => void>()).current;
  const tellLanes = useCallback((): void => {
    for (const heard of [...lanesHeard]) heard();
  }, [lanesHeard]);
  useBrowserLayoutEffect(() => {
    live.current.room = box.room;
    tellLanes();
  }, [box.room, box.names, pps, tellLanes]);
  useEffect(() => {
    const sc = scroller.current;
    sc?.addEventListener('scroll', tellLanes, { passive: true });
    return () => sc?.removeEventListener('scroll', tellLanes);
  }, [bare, tellLanes]);
  // A player's moment: the playhead follows it while it plays, without React.
  useEffect(() => {
    const clock = props.clock;
    if (!clock) return;
    return clock.listen((t) => {
      if (!live.current.scrubbing) show(t);
    });
  }, [props.clock, show]);

  // ----------------------------------------------------------------------------------------- choosing and saying
  const choose = useCallback(
    (ids: readonly string[]): void => {
      const list = [...new Set(ids)];
      if (latest.current.selected === undefined) setChosenOwn(list);
      latest.current.onSelect?.(list);
      const keys = list.filter((id) => keyIndex.has(id)).length;
      if (keys) announce(words.chosen(keys), root.current?.ownerDocument);
    },
    [keyIndex, words],
  );
  // Two commands in one event (a held arrow ended by ⌫) must each see the other's result before React draws the rows
  // again: a commit's result is kept here until the event is over.
  const ahead = useRef<{ tracks: TrackRow[]; index: Map<string, { row: TrackRow; key: Key }> } | null>(null);
  const tracksNow = (): readonly TrackRow[] => ahead.current?.tracks ?? tracks;
  const keyNow = (id: string): { row: TrackRow; key: Key } | undefined => (ahead.current ? ahead.current.index.get(id) : keyIndex.get(id));
  const chosenKeys = (): { row: TrackRow; key: Key }[] => chosenList.map(keyNow).filter((x): x is { row: TrackRow; key: Key } => x !== undefined);

  /** Rows a command of this event has told (a commit, a cancel), read in place of the rows until the event is over. */
  const keepAhead = (after: TrackRow[]): void => {
    const index = new Map<string, { row: TrackRow; key: Key }>();
    for (const r of after) for (const k of r.keys) index.set(k.id, { row: r, key: k });
    ahead.current = { tracks: after, index };
    queueMicrotask(() => {
      ahead.current = null;
    });
  };
  /**
   * One commit of key moves, true when it was sent (moves that change nothing send none). A gesture's commit is read
   * from where it began (`start`), so its `from` puts back the rows as they were before its first input whether the
   * consumer applied the inputs or not; a command of one step is read from the rows now.
   */
  const commitKeys = (moves: readonly KeyMove[], label$: string, kind: 'type' | 'menu' | 'drag' | 'key' | 'set', to?: (c: Commit<readonly KeyMove[]>) => void, gesture?: string, start?: GestureStart): boolean => {
    const send = to ?? latest.current.onKeysCommit;
    if (!send || !moves.length) return false;
    const before = tracksNow();
    const { value, from } = changeOf(start ?? null, before, moves, model);
    if (!value.length) return false;
    keepAhead(applyMoves(before, value, model));
    send({ value, from, gesture: gesture ?? nextGesture(kind), label: label$ });
    announce(label$, root.current?.ownerDocument);
    return true;
  };
  // Keys drawn where a gesture's inputs put them, outside React: a held arrow, and a time typed, scrubbed or dialled in
  // the key's popover or sheet. Each element is moved by a translate from where the rows place it, worked out from the
  // rows as they are now, so a consumer that applies inputs as well as one that applies commits only sees each key
  // once, where it is going. A run whose keys all go the same way moves whole; a run of which some keys go and others
  // stay is drawn as its keys (`apart`) until the gesture ends. Runs are made from the rows at rest: a key passing a
  // neighbour, or coming within a run's reach of it, is drawn over it as itself, and joins it, or takes its place when
  // it lands on its moment, only when the commit is applied, as a drag's landing does.
  const [apart, setApart] = useState<ReadonlySet<string>>(() => new Set());
  type Settle = { before: Map<string, number | undefined>; to: Map<string, number>; until: number };
  const drawnKeys = useRef<{ moves: readonly KeyMove[] | null; els: Set<HTMLElement>; settling: Settle | null }>({ moves: null, els: new Set(), settling: null });
  const settles = useRef(0);
  const drawKeys = (moves: readonly KeyMove[] | null): void => {
    const els = new Set<HTMLElement>();
    const split: string[] = [];
    const moving = new Set<string>();
    if (moves?.length) {
      const to = new Map(moves.filter((m) => !m.deleted).map((m) => [m.key, m.t]));
      const p = live.current.pps;
      for (const el of sheet.current?.querySelectorAll<HTMLElement>('[data-pu-key]') ?? []) {
        const ids = el.getAttribute('data-pu-run')?.split(' ') ?? [el.getAttribute('data-pu-key')!];
        const by = ids.map((id) => {
          const t = to.get(id);
          const now = keyNow(id)?.key.t;
          return t === undefined || now === undefined ? null : t - now;
        });
        ids.forEach((id, i) => {
          if (by[i] !== null && Math.abs(by[i]!) >= STORED) moving.add(id);
        });
        if (by.every((d) => d === null || Math.abs(d) < STORED)) continue;
        if (by.some((d) => d === null || Math.abs(d - by[0]!) > STORED)) {
          split.push(...ids.filter((id) => to.has(id)));
          continue;
        }
        el.style.setProperty('translate', `${by[0]! * p}px 0`);
        els.add(el);
      }
    }
    for (const el of drawnKeys.current.els) if (!els.has(el)) el.style.removeProperty('translate');
    drawnKeys.current = { moves: moves?.length ? moves : null, els, settling: null };
    // Apart: the keys of a run that part of it leaves, and those already apart that are still away from their place.
    const next = new Set([...split, ...[...apart].filter((id) => moving.has(id))]);
    if (next.size !== apart.size || [...next].some((id) => !apart.has(id))) setApart(next);
  };
  /**
   * A drawn gesture committed: its keys stay drawn where they went until rows that carry the commit are drawn (so a
   * store that applies it late shows no key going back and coming again), or SETTLE_MOST after the commit for a
   * consumer that does not apply it (then they go back, once). Rows that move those keys some other way (an undo) and
   * another gesture end the hold at once. Called before the commit is sent, while the rows still read as before it.
   */
  const settleKeys = (moves: readonly KeyMove[]): void => {
    drawKeys(moves);
    const view = root.current?.ownerDocument.defaultView;
    const timed = moves.filter((m) => !m.deleted);
    const settle: Settle = {
      before: new Map(timed.map((m) => [m.key, keyNow(m.key)?.key.t])),
      to: new Map(timed.map((m) => [m.key, m.t])),
      until: performance.now() + SETTLE_MOST,
    };
    drawnKeys.current.settling = settle;
    const token = (settles.current += 1);
    const check = (): void => {
      if (settles.current !== token || drawnKeys.current.settling !== settle) return;
      if (performance.now() >= settle.until) drawKeys(null);
      else view?.requestAnimationFrame(check);
    };
    view?.requestAnimationFrame(check);
  };
  // After every render (the rows applied, a run parted or kept apart, a zoom): drawn again from the rows as they are.
  // A settling drawing is over once the rows carry it (nothing is left to draw), or once they move its keys anywhere
  // but where it put them or where they were.
  useBrowserLayoutEffect(() => {
    const d = drawnKeys.current;
    if (!d.moves) return;
    const settle = d.settling;
    drawKeys(d.moves);
    if (!settle) return;
    const elsewhere = [...settle.to].some(([id, to]) => {
      const now = keyNow(id)?.key.t;
      const was = settle.before.get(id);
      return now === undefined || (Math.abs(now - to) > 1e-9 && (was === undefined || Math.abs(now - was) > 1e-9));
    });
    if (!drawnKeys.current.els.size || elsewhere) drawKeys(null);
    else drawnKeys.current.settling = settle;
  });
  const preview = useRef<{ moves: KeyMove[]; gesture: string; start: GestureStart } | null>(null);
  const previewKeys = (moves: readonly KeyMove[] | null, gesture?: string): void => {
    const p = latest.current;
    const was = preview.current;
    // Another gesture's preview, or a cancel: what was previewed is put back, and told; until the event is over the
    // rows are read as the cancel leaves them (a consumer that applies inputs has not drawn them yet).
    if (was && (moves === null || (gesture !== undefined && gesture !== was.gesture))) {
      preview.current = null;
      drawKeys(null);
      const back = backTo(was.start, tracksNow());
      keepAhead(applyMoves(tracksNow(), back, model));
      p.onKeysCancel?.(back, was.gesture);
    }
    if (moves === null) return;
    // A gesture's start: the rows before its first input.
    const start = preview.current?.start ?? gestureStart(tracksNow());
    const id = preview.current?.gesture ?? gesture ?? nextGesture('rest');
    preview.current = { moves: [...moves], gesture: id, start };
    noteInput(start, moves, model, tracksNow());
    drawKeys(moves);
    p.onKeysInput?.(moves, id);
  };
  /** A part's commit: the one commit of the preview it ends (by its gesture), else after that preview's cancel. */
  const commitPart = (moves: readonly KeyMove[], label$: string, kind: 'type' | 'menu' | 'drag' | 'key' | 'set', to?: (c: Commit<readonly KeyMove[]>) => void, gesture?: string): void => {
    const was = preview.current;
    if (!was || gesture === undefined || was.gesture !== gesture) {
      // An easing pressed after one rested on: that preview is cancelled first, and the commit read from the rows the
      // cancel leaves (kept ahead until the event is over).
      previewKeys(null);
      commitKeys(moves, label$, kind, to, gesture);
      return;
    }
    // Drawn where the commit puts them before it is sent (the rows then read as committed), and kept so until the
    // rows that hold it are drawn. A commit that changes nothing (a time dialled back to where it was) is the
    // gesture's cancel.
    preview.current = null;
    if (changeOf(was.start, tracksNow(), moves, model).changed) {
      settleKeys(moves);
      if (commitKeys(moves, label$, kind, to, gesture, was.start)) return;
    }
    drawKeys(null);
    latest.current.onKeysCancel?.(backTo(was.start, tracksNow()), was.gesture);
  };

  const goTo = useCallback(
    (t: number, how: 'scrub' | 'jump' | 'step' | 'key', within: number = length): void => {
      const at = clamp(onFrame(t, fps), 0, within);
      show(at);
      latest.current.onTime(at, how);
    },
    [fps, length, show],
  );

  const keyBefore = (row?: string, now = live.current.t): { row: string; key: Key } | null => {
    let best: { row: string; key: Key } | null = null;
    for (const r of tracks) {
      if (row && r.id !== row) continue;
      const { before } = keysNear(r, now);
      if (before && (!best || before.t > best.key.t)) best = { row: r.id, key: before };
    }
    return best;
  };
  const keyAfter = (row?: string, now = live.current.t): { row: string; key: Key } | null => {
    let best: { row: string; key: Key } | null = null;
    for (const r of tracks) {
      if (row && r.id !== row) continue;
      const { after } = keysNear(r, now);
      if (after && (!best || after.t < best.key.t)) best = { row: r.id, key: after };
    }
    return best;
  };

  // A key at the playhead on a row, or that key taken away: the diamond's press, K, and a double-click on a lane.
  const keyAt = (rowId: string, t: number, toggle: boolean): void => {
    const row = rowIndex.get(rowId);
    if (!row || row.kind !== 'track' || !latest.current.onKeysCommit) return;
    const at = clamp(onFrame(t, fps), 0, length);
    const { here } = keysNear(row, at);
    if (here && toggle) {
      commitKeys([{ row: row.id, key: here.id, t: here.t, deleted: true }], messages.deleteKeyframe, 'key');
      return;
    }
    if (here) return;
    const v = row.keys.length ? model.valueAt(row, at) : 0;
    const id = (latest.current.newId ?? defaultId)();
    commitKeys([{ row: row.id, key: id, t: at, v, ease: newKeyEase }], messages.addKeyframe, 'key');
  };

  // -------------------------------------------------------------------------------------------- the popover
  const [popover, setPopover] = useState<{ row: string; keys: readonly string[] } | null>(null);
  // … and when the key's popover or sheet has closed and given focus back to the key it opened from, which may be gone
  // by then (its time typed onto a neighbour's, joining them in a run).
  const regainRef = useRef<() => void>(() => undefined);
  useEffect(() => {
    if (popover === null) regainRef.current();
  }, [popover]);
  // Every key the popover shows taken away from outside: it closes (its part draws nothing for keys that are gone, so
  // it sends nothing more for them), and a preview of them is over: nothing is committed, and the popover does not
  // come back if the keys do.
  useBrowserLayoutEffect(() => {
    const p = preview.current;
    if (p && !stillHeld(p.start, tracks, p.moves).length) {
      preview.current = null;
      drawKeys(null);
    }
    if (popover && !popover.keys.some((k) => keyIndex.has(k))) setPopover(null);
  }, [tracks]);
  const openPopover = (row: string, keys: readonly string[]): void => {
    if (keys.length) setPopover({ row, keys });
  };

  // -------------------------------------------------------------------------------------- focus, the grid's one stop
  const [focusId, setFocusId] = useState<string | null>(null);
  const firstStop = shown[0] ? `name:${shown[0].row.id}` : null;
  /** A stop as it can be come to: itself; the name of the group, the folder or the bar it is folded away in; null where its
   *  row has gone. (With a part in the rows' place, that part draws its keys.) */
  const reached = (id: string): string | null => {
    const value = id.slice(id.indexOf(':') + 1);
    const row = id.startsWith('key:') ? keyIndex.get(value)?.row.id : value;
    if (row === undefined || !rowIndex.has(row)) return null;
    if (bare || parted || shown.some((s) => s.row.id === row)) return id;
    let i = rows.findIndex((r) => r.id === row);
    let depth = rows[i]!.depth ?? 0;
    for (i -= 1; i >= 0; i -= 1) {
      const over = rows[i]!;
      if ((over.depth ?? 0) >= depth) continue;
      depth = over.depth ?? 0;
      if (shown.some((s) => s.row.id === over.id)) return `name:${over.id}`;
    }
    return null;
  };
  const stop = (focusId && reached(focusId)) ?? firstStop;
  const focusItem = (id: string): void => {
    setFocusId(id);
    const doc = root.current?.ownerDocument;
    // After React has drawn the row it stands in.
    doc?.defaultView?.requestAnimationFrame(() => {
      const el = itemElement(id);
      if (el && doc.activeElement !== el) el.focus({ preventScroll: false });
    });
  };
  const itemElement = (id: string): HTMLElement | null => {
    const el = sheet.current;
    if (!el) return null;
    const [kind, ...rest] = id.split(':');
    const value = rest.join(':');
    const attr = kind === 'key' ? 'data-pu-key' : kind === 'bar' ? 'data-pu-bar' : kind === 'group' ? 'data-pu-group' : 'data-pu-name';
    for (const item of el.querySelectorAll<HTMLElement>(`[${attr}]`)) {
      if (kind === 'key' && item.hasAttribute('data-pu-run') ? item.getAttribute('data-pu-run')!.split(' ').includes(value) : item.getAttribute(attr) === value) return item;
    }
    return null;
  };

  // A focused key the rows no longer hold (deleted, or replaced by a paste landing on it) leaves the keyboard on the
  // body, where no key of the timeline is heard. Focus goes on to the next key of its track, else the one before it,
  // else the track's name.
  // Where the keyboard is in the grid, kept as data (a key, its row, its moment, the row's place), so that when the
  // element it was on goes (deleted, replaced by a paste, joined into a run by a zoom or a copy beside it, its whole
  // track removed) focus goes on from there, never to the page's body.
  const lastFocus = useRef<{ key: string | null; row: string; t: number; index: number } | null>(null);
  // Whether focus is in the timeline or in a layer of its own (its popover, sheet or menu): React's focus events reach
  // the root from those layers as well, through their portals, and from nothing else on the page.
  const holding = useRef(false);
  const noteFocus = (event: { target: EventTarget | null }): void => {
    holding.current = true;
    const el = event.target instanceof Element ? event.target : null;
    const keyEl = el?.closest<HTMLElement>('[data-pu-key]');
    const nameEl = el?.closest<HTMLElement>('[data-pu-name]');
    // A part in the rows' place says whose key it is by the key alone.
    const own = keyEl && ofPart(keyEl) ? keyNow(keyEl.getAttribute('data-pu-key')!)?.row.id : null;
    const row = own ?? keyEl?.getAttribute('data-row') ?? nameEl?.getAttribute('data-pu-name') ?? null;
    if (row === null) return;
    const index = shownRef.current.findIndex((x) => x.row.id === row);
    if (keyEl) {
      // A run keeps the key of it that has the keyboard: , and . and a zoom that parts the run go on from that key.
      const run = keyEl.getAttribute('data-pu-run')?.split(' ');
      const was = lastFocus.current?.key;
      const key = run && was && run.includes(was) ? was : keyEl.getAttribute('data-pu-key');
      lastFocus.current = { key, row, t: keyNow(key ?? '')?.key.t ?? Number(keyEl.getAttribute('data-t')), index };
    } else lastFocus.current = { key: null, row, t: live.current.t, index };
  };
  // Focus leaving what the timeline holds. Taken into one of its own layers, a focus event of ours follows at once.
  // Else, once this task is over, the user has left and the timeline forgets where it was, so that it never takes focus
  // back later: for something else on the page, or for nothing (a click on the page) from the timeline. Two losses are
  // not leaving. The element going (deleted, joined into a run, its layer closed), told by its being no longer in the
  // page, since whether a browser tells of a removal at all differs. And focus put down inside a layer of its own that
  // is still open (a field's Esc in its popover): that layer's closing decides, as focus is then on the body.
  // Until that task is over the loss is undecided, and nothing takes focus back meanwhile: a rows change landing in
  // those milliseconds (from anything but the user's input) would otherwise pull focus back from the page. When the
  // decision is that the element went, focus is taken back then.
  const undecided = useRef(0);
  const noteBlur = (event: { target: EventTarget | null; relatedTarget: EventTarget | null }): void => {
    holding.current = false;
    const lost = event.target instanceof Node ? event.target : null;
    const toSomething = event.relatedTarget !== null;
    const view = root.current?.ownerDocument.defaultView;
    // Focus going on to another element of the timeline is no loss: its focus event follows at once.
    if (!view || (event.relatedTarget instanceof Node && root.current?.contains(event.relatedTarget))) return;
    undecided.current += 1;
    view.setTimeout(() => {
      undecided.current -= 1;
      if (holding.current) return;
      const inOwnLayer = lost !== null && lost.isConnected && !root.current?.contains(lost);
      if (toSomething || (lost?.isConnected && !inOwnLayer)) lastFocus.current = null;
      else if (!lost?.isConnected) regainRef.current();
    }, 0);
  };
  /**
   * Focus lost with an element (it is on the body): back to the key it was on, by its id (its own element, or the run
   * now holding it), else on from there in its track, else to the nearest row's name.
   */
  const regainFocus = (): void => {
    const was = lastFocus.current;
    const doc = root.current?.ownerDocument;
    if (!was || !doc || (undecided.current > 0 && !holding.current)) return;
    // Never from anything alive on the page: only from the body, where an element that went leaves it.
    const active = doc.activeElement;
    if (active && active !== doc.body && active.isConnected) return;
    let id: string;
    if (was.key && keyIndex.has(was.key)) id = `key:${was.key}`;
    else if (rowIndex.has(was.row)) {
      const row = rowIndex.get(was.row)!;
      const keys = row.kind === 'track' ? sortedKeys(row.keys) : [];
      const next = keys.find((k) => k.t >= was.t - 1e-9) ?? keys[keys.length - 1];
      id = was.key && next ? `key:${next.id}` : `name:${was.row}`;
    } else {
      const near = shown[Math.min(Math.max(0, was.index), shown.length - 1)];
      if (!near) return;
      id = `name:${near.row.id}`;
    }
    id = reached(id) ?? id;
    setFocusId(id);
    itemElement(id)?.focus({ preventScroll: true });
  };
  /** Whether the element the keyboard was on in the timeline has gone, and nothing on the page has taken it since. */
  const keyboardLost = (): boolean => {
    const doc = root.current?.ownerDocument;
    const active = doc?.activeElement;
    return Boolean(doc && holding.current && (!active || active === doc.body || !active.isConnected));
  };
  // When the rows, the zoom or what is shown change (a key deleted, joined into a run or parted from one by a zoom,
  // a track removed) …
  useBrowserLayoutEffect(regainFocus, [rows, pps, shown]);
  regainRef.current = regainFocus;

  // ----------------------------------------------------------------------------------------------- virtual rows
  const [range, setRange] = useState<[number, number]>(() => rowsInView(tops, 0, 400));
  // Of up to 40 rows all are drawn, wherever the lanes are scrolled to: nothing is read for that.
  const few = shown.length <= 40;
  const inView = useCallback(() => {
    const sc = few ? null : scroller.current;
    const next = rowsInView(tops, Math.max(0, (sc?.scrollTop ?? 0) - RULER_H), sc?.clientHeight ?? 400);
    return () => setRange((was) => (was[0] === next[0] && was[1] === next[1] ? was : next));
  }, [tops, few]);
  // (At first at once, with the timeline's own size; of other rows later, once they stand.)
  useBrowserLayoutEffect(() => {
    if (few || !box.measured) inView()();
    else afterDrawing(scroller, inView);
  }, [inView, box.height]);
  useEffect(() => {
    const sc = scroller.current;
    if (!sc || few) return;
    const scrolled = (): void => inView()();
    sc.addEventListener('scroll', scrolled, { passive: true });
    return () => sc.removeEventListener('scroll', scrolled);
  }, [inView, bare]);

  // A pointer resting over the rows while they scroll under it starts a hover's fade on every row that passes: work for
  // the main thread on each frame that cost a fast scroll about a fifth of its frames. For the frames a scroll runs,
  // and SCROLL_REST after its last, the rows are marked (data-scrolling) and nothing in them fades; they still take
  // the pointer, so a press during a scroll's run-out lands where it is aimed.
  useEffect(() => {
    const sc = scroller.current;
    const rows = sc?.querySelector<HTMLElement>('.pu-timeline__rows');
    const view = sc?.ownerDocument.defaultView;
    if (!sc || !rows || !view) return;
    let rest: number | undefined;
    const still = (): void => {
      rest = undefined;
      rows.removeAttribute('data-scrolling');
    };
    const scrolled = (): void => {
      if (rest === undefined) rows.setAttribute('data-scrolling', '');
      else view.clearTimeout(rest);
      rest = view.setTimeout(still, SCROLL_REST);
    };
    sc.addEventListener('scroll', scrolled, { passive: true });
    return () => {
      sc.removeEventListener('scroll', scrolled);
      if (rest !== undefined) view.clearTimeout(rest);
      still();
    };
  }, [bare, parted]);

  // ---------------------------------------------------------------------------------------------- zoom, live
  const commitZoom = (z: number): void => {
    const next = clamp(z, ZOOM_MIN, ZOOM_MAX);
    const about = zoomAbout.current;
    zoomTold.current = about && { zoom: next, about, heard: false };
    if (latest.current.zoom === undefined) setZoomOwn(next);
    else setAnswered((n) => n + 1);
    latest.current.onZoom?.(next);
  };
  /**
   * Where a zoom is anchored: a moment and the place in the scroller (its own pixels) it is to stay at. Over the lanes,
   * the moment under the fingers or the pointer; over the names or the head, or from a key, the playhead where it is.
   */
  const anchorAt = (x: number | null): ZoomAnchor => {
    const sc = scroller.current;
    const { pps: p, t } = live.current;
    const from = lanesAt();
    const scroll = sc?.scrollLeft ?? 0;
    if (x !== null && x > from) return { t: (scroll + x - from - INSET) / p, at: x };
    return { t, at: from + xOf(t, p) - scroll };
  };
  /** Draws the lanes at a zoom with the anchor's moment at the anchor's place, without React. */
  const rescale = (z: number, anchor: ZoomAnchor): void => {
    const sc = scroller.current;
    const sh = sheet.current;
    if (!sc || !sh) return;
    const zoom$ = clamp(z, ZOOM_MIN, ZOOM_MAX);
    const lanes = laneWidth(box.room, zoom$);
    const p = pixelsPerSecond(lanes, length);
    const from = lanesAt();
    zoomAbout.current = anchor;
    Object.assign(live.current, { zoom: zoom$, pps: p });
    sh.style.width = sheetWidth(`${lanes}px`);
    sh.style.setProperty('--pu-timeline-pps', `${p}px`);
    sc.scrollLeft = Math.max(0, from + INSET + anchor.t * p - anchor.at);
    show(live.current.t);
    bus.tellScale(p);
    tellLanes();
  };
  // A pinch keeps the moment it began on: each step moves only the place (the fingers' middle), so nothing drifts.
  // Two fingers' first moves come one finger at a time, so the middle has already travelled when the first step
  // comes: the moment is taken where the middle stood when the fingers landed.
  const pinch = useRef<ZoomAnchor | null>(null);
  /** What the last zoom was about; and the last one told, and whether it was answered yet. */
  const zoomAbout = useRef<ZoomAnchor | null>(null);
  const zoomTold = useRef<{ zoom: number; about: ZoomAnchor; heard: boolean } | null>(null);
  const travelled = useRef(0);
  const pinchStep = (factor: number, x: number | null): void => {
    const held = pinch.current ?? (pinch.current = anchorAt(x === null ? null : x - travelled.current));
    rescale(live.current.zoom * factor, x !== null && x > lanesAt() ? { t: held.t, at: x } : held);
  };
  const pinchEnd = (): void => {
    pinch.current = null;
    travelled.current = 0;
    commitZoom(live.current.zoom);
  };
  const zoomBy = (factor: number): void => {
    rescale(live.current.zoom * factor, anchorAt(null));
    commitZoom(live.current.zoom);
  };
  useTrackpad(root, scroller, (factor: number, at: TrackpadPoint) => pinchStep(factor, at.inside ? at.x : null), [bare], { onEnd: pinchEnd });
  useTouchView(
    scroller,
    {
      zoom: (factor, at) => pinchStep(factor, at.x),
      // Sideways the pinch's own place carries the view; up and down are the rows'.
      pan: (dx, dy) => {
        if (!pinch.current) travelled.current += dx;
        const sc = scroller.current;
        if (sc) sc.scrollTop -= dy;
      },
      start: () => {
        travelled.current = 0;
        giveUp();
      },
      end: pinchEnd,
      // A double tap on the lanes fits; on a key or a control the second tap is that thing's own (a sheet it opens).
      doubleTap: (at) => {
        if (at.x > lanesAt() && !ownTap.current) fit();
      },
    },
    // The lanes keep pan-x pan-y: one finger scrolls them, and their two fingers are kept from the page below.
    { disabled: bare, touchAction: 'pan-x pan-y' },
  );
  // Two fingers on the lanes are the view: their moves are kept from the page's own scroll while both are down.
  useEffect(() => {
    const sc = scroller.current;
    if (!sc) return;
    const keep = (event: TouchEvent): void => {
      if (event.touches.length >= 2 && event.cancelable) event.preventDefault();
    };
    sc.addEventListener('touchstart', keep, { passive: false });
    sc.addEventListener('touchmove', keep, { passive: false });
    return () => {
      sc.removeEventListener('touchstart', keep);
      sc.removeEventListener('touchmove', keep);
    };
  }, [bare]);

  // ---------------------------------------------------------------------------------------------------- gestures
  const gesture = useRef<Gesture | null>(null);
  /** What the press landed on: a lane of the application's own may hold a field. */
  const pressedOn = useRef<Element | null>(null);
  const [held, setHeld] = useState<string | null>(null);
  const loupe = useRef<HTMLDivElement | null>(null);
  const moment = useRef<HTMLDivElement | null>(null);

  /** Where a point of the sheet stands in time. */
  const timeAtSheetX = (x: number): number => (x - lanesAt() - INSET) / live.current.pps;
  /**
   * The snap guide, from where a drag landed: its place along the lanes, whether it shows and what it holds to, all
   * on the line itself (as the playhead is drawn).
   */
  const showGuide = (landing: Landing | null): void => {
    const line = guide.current;
    const at = landing?.guide ?? null;
    if (!line) return;
    line.style.setProperty('--pu-timeline-guide-on', at === null ? '0' : '1');
    if (at !== null) line.style.setProperty('--pu-timeline-guide', `${xOf(at, live.current.pps)}px`);
    line.dataset.to = at === null ? '' : landing!.kind;
  };
  /**
   * A tap that opens the key's sheet ends in the mouse events made for pages that know no touch, which would take
   * focus out of the sheet and close it on its scrim: the package's lift guard stops them. Taken off at unmount.
   */
  const liftOff = useRef<LiftGuard | null>(null);
  useEffect(() => () => liftOff.current?.off(), []);
  const swallowLift = (): void => {
    const view = root.current?.ownerDocument.defaultView;
    if (!view) return;
    liftOff.current?.off();
    liftOff.current = guardLift(view, { inside: () => [...view.document.querySelectorAll('.pu-sheet')].pop() ?? null });
  };
  /** Tells onPeek where the peek line stands: a moment with the next frame (the last of those between), its going at once. */
  const [tellPeek] = useState(() => peekTeller(() => latest.current.onPeek));
  /** The peek line and its time at a moment, or hidden (null): data-peek on the root, their place on each of them. */
  const showPeek = (t: number | null): void => {
    const r = root.current;
    tellPeek(r?.ownerDocument.defaultView, t);
    if (!r) return;
    r.toggleAttribute('data-peek', t !== null);
    if (t === null) return;
    peekAt.to(xOf(t, live.current.pps));
    const time = r.querySelector<HTMLElement>('[data-pu-peek-text]');
    if (time) time.textContent = seconds(t);
  };
  /** A bar's box for a span, in the same calc of moments its row is drawn with, so it follows a zoom as well. */
  const barBox = (from: number, to: number): { left: string; width: string } => ({
    left: at(from),
    width: `max(4px, calc(var(--pu-timeline-pps) * ${Math.max(0, to - from)}))`,
  });
  /** A group drawn where a move leaves it, and the bars of its layers that show, outside React. (Its keys go by drawKeys.) */
  const drawGroup = (g: Gathered, move: GroupMove, el: HTMLElement | null): void => {
    const span = spanOf(g, move);
    if (el) Object.assign(el.style, barBox(span.from, span.to));
    const to = new Map(move.bars.map((bar) => [bar.row, bar]));
    for (const bar of sheet.current?.querySelectorAll<HTMLElement>('[data-pu-bar]') ?? []) {
      const at = to.get(bar.getAttribute('data-pu-bar')!);
      if (at) Object.assign(bar.style, barBox(at.from, at.to));
    }
  };
  /** Back where the rows as they are now place it. */
  const settleGroup = (id: string, el: HTMLElement | null): void => {
    drawKeys(null);
    const now = byMomentNow.current?.get(id);
    if (now) drawGroup(now, moveGathered(now, 0, fps, length), el);
  };
  const isBar = (id: string): boolean => rowIndex.get(id)?.kind === 'bar';
  const isKeyOf = (row: string, key: string): boolean => rowIndex.has(row) && keyNow(key)?.row.id === row;
  /** A group as its gesture found it, without the layers and the keys that have been taken away since. */
  const present = (g: Gathered): Gathered => ({
    ...g,
    spanning: g.spanning.filter((bar) => isBar(bar.id)),
    moving: { bars: g.moving.bars.filter((bar) => isBar(bar.id)), tracks: g.moving.tracks.map((track) => ({ ...track, keys: track.keys.filter((key) => isKeyOf(track.id, key.id)) })) },
  });
  /** A move as it is committed: of what is still there. Null where there is nothing to commit: it is where it was, or the
   *  group has gone, or all that was in it. */
  const landing = (move: GroupMove | null): GroupMove | null => {
    if (!move || Math.abs(move.by) < 1e-9 || !byMomentNow.current?.has(move.group)) return null;
    const [bars, keys] = [move.bars.filter((bar) => isBar(bar.row)), move.keys.filter((key) => isKeyOf(key.row, key.key))];
    return bars.length || keys.length ? { ...move, bars, keys } : null;
  };
  const byMomentNow = useRef(gathered);
  byMomentNow.current = gathered;
  /** The marquee over the lanes (in the overlay's pixels), or hidden. */
  const drawMarquee = (box: { x: number; y: number; w: number; h: number } | null): void => {
    const el = root.current?.querySelector<HTMLElement>('[data-pu-marquee]');
    if (!el) return;
    el.hidden = box === null;
    if (box) Object.assign(el.style, { translate: `${box.x}px ${box.y}px`, width: `${box.w}px`, height: `${box.h}px` });
  };
  const writeTag = (text: string): void => {
    const tag = sheet.current?.querySelector<HTMLElement>('[data-held] [data-pu-tag]');
    if (tag) tag.textContent = text;
  };
  /**
   * Under a finger the time of what is dragged is shown in a loupe 112 px above the finger, so the finger does not
   * cover it; where there is not that room under the timeline's top, beside the finger instead: after it, or before it
   * where the timeline, which cuts what stands out of it, ends too soon. Placed in the pixels of the box it is
   * positioned in. The point is the sheet's, or `within`'s for a part's own drag.
   */
  const showLoupe = (at: DragAt | null, text: string, within?: HTMLElement): void => {
    const el = loupe.current;
    const sh = within ?? sheet.current;
    const r = root.current;
    if (!el || !sh || !r) return;
    if (!at || at.pointerType !== 'touch') {
      el.hidden = true;
      return;
    }
    el.hidden = false;
    el.textContent = text;
    const sheetBox = sh.getBoundingClientRect();
    const k = sh.offsetWidth ? sheetBox.width / sh.offsetWidth : 1;
    const finger = { x: sheetBox.left + at.x * k, y: sheetBox.top + at.y * k };
    const box = r.getBoundingClientRect();
    const [width, half] = [el.offsetWidth, el.offsetHeight / 2];
    const beside = finger.y - LOUPE_RISE - half - box.top < 4;
    const parent = (el.offsetParent ?? r).getBoundingClientRect();
    /** Whole inside the timeline, 4 px from its edges; a timeline that is not laid out has none. */
    const inside = (from: number, size: number, least: number, most: number): number => (most > least ? clamp(from, least + 4, Math.max(least + 4, most - 4 - size)) : from);
    const after = finger.x + LOUPE_BESIDE;
    const x = !beside ? finger.x - width / 2 : box.width && after + width > box.right - 4 ? finger.x - LOUPE_BESIDE - width : after;
    el.toggleAttribute('data-beside', beside);
    el.style.left = `${inside(x, width, box.left, box.right) + (beside ? 0 : width / 2) - parent.left}px`;
    el.style.top = `${inside(finger.y - (beside ? 0 : LOUPE_RISE) - half, half * 2, box.top, box.bottom) + half - parent.top}px`;
  };
  /**
   * The time of what a part drags, in a tag over the ruler at its moment (null: hidden): its flag stands at the ruler's
   * top, where a tag of its own would be cut. Without a head there is no room above, and it hangs under the ruler.
   */
  const showMoment = (t: number | null, text = ''): void => {
    const el = moment.current;
    if (!el) return;
    el.hidden = t === null;
    if (t === null) return;
    el.textContent = text;
    const half = el.offsetWidth / 2 + 4;
    const room = (el.offsetParent as HTMLElement | null)?.clientWidth ?? 0;
    const x = lanesAt() + xOf(t, live.current.pps) - (scroller.current?.scrollLeft ?? 0);
    el.style.left = `${room > half * 2 ? clamp(x, half, room - half) : x}px`;
  };
  /** What a drag may hold to, as it stands when the drag begins: the playhead, the keys, the ends of the bars and of the
   *  length. Which of them holds, and what is never held to, is one rule for every drag (snap.ts). */
  const snapTargets = (): SnapTarget[] => {
    const targets: SnapTarget[] = [{ kind: 'playhead', t: live.current.t }, { kind: 'end', t: 0 }, { kind: 'end', t: length }];
    for (const [id, { key }] of keyIndex) targets.push({ kind: 'key', t: key.t, id });
    for (const r of rows) if (r.kind === 'bar') targets.push({ kind: 'edge', t: r.from, id: r.id }, { kind: 'edge', t: r.to, id: r.id });
    return targets;
  };
  /** What the parts on the moments bring: more to hold to, more to say of a moment. */
  const additions = useRef(new Set<TimelineAddition>());
  const hearers = useRef(new Set<() => void>());
  /** Where a moment dragged to `raw` lands, by that rule: on what holds it, else on its nearest frame. */
  const landAt = (raw: number, at: DragAt, what: Dragged, targets: readonly SnapTarget[], moving: ReadonlySet<string>): Landing => {
    const brought = [...additions.current].flatMap((a) => a.targets?.(raw) ?? []);
    return snap(raw, brought.length ? targets.concat(brought) : targets, { pps: live.current.pps, fps, what, moving, on: snapRef.current, keys: at });
  };
  /** What there is to say of a moment after its time: in the tag of what is dragged to it (after a dot), or aloud. */
  const sayings = (t: number): string[] => [...additions.current].flatMap((a) => a.says?.(t) ?? []);
  const resaid = (): void => hearers.current.forEach((hear) => hear());
  const tagSays = (t: number): string => sayings(t).map((said) => ` · ${said}`).join('');
  /** A commit said aloud with where it came to. */
  const say = (label$: string, t: number): void => announce([`${label$}, ${seconds(t)} ${messages.units.s ?? ''}`.trim(), ...sayings(t)].join(', '), root.current?.ownerDocument);
  /** A bar's: where it came to is said when there is something to say of it. */
  const sayBar = (label$: string, t: number): void => (sayings(t).length ? say(label$, t) : announce(label$, root.current?.ownerDocument));
  const snapRef = useRef(snapping);
  snapRef.current = snapping;

  const clearKeyDrag = (g: Extract<Gesture, { kind: 'keys' }>): void => {
    drawKeys(null);
    for (const m of g.moving) if (m.el) m.el.style.removeProperty('translate');
    for (const el of sheet.current?.querySelectorAll<HTMLElement>('[data-pu-run]') ?? []) el.style.removeProperty('translate');
    root.current?.removeAttribute('data-drag');
    showGuide(null);
    showLoupe(null, '');
    setHeld(null);
  };
  const clearGroupDrag = (g: Extract<Gesture, { kind: 'group' }>): void => {
    settleGroup(g.gathered.group.id, g.el);
    root.current?.removeAttribute('data-drag');
    showGuide(null);
    showLoupe(null, '');
    setHeld(null);
  };
  const clearBarDrag = (g: Extract<Gesture, { kind: 'bar' }>): void => {
    // Back where the rows now place it, as React last drew it (a consumer that applies inputs has moved it there).
    const row = rowIndex.get(g.row.id);
    if (g.el) {
      if (row?.kind === 'bar') Object.assign(g.el.style, barBox(row.from, row.to));
      else g.el.setAttribute('style', g.style);
    }
    root.current?.removeAttribute('data-drag');
    showGuide(null);
    showLoupe(null, '');
    setHeld(null);
  };

  /** The playhead under the pointer: held to what the parts on the moments bring (a marker, the beat), else exactly
   *  where the pointer is, between frames too, until it is let go. */
  const scrubTo = (g: Extract<Gesture, { kind: 'scrub' }>, at: DragAt): void => {
    const raw = clamp(timeAtSheetX(at.x), 0, length);
    const landing = landAt(raw, at, 'playhead', NO_TARGETS, NOTHING);
    g.t = landing.guide === null ? raw : clamp(landing.t, 0, length);
    showGuide(landing);
    show(g.t);
    latest.current.onTimeInput?.(g.t);
  };

  /** A drag of a part's own, by the rules of the Timeline's drags and drawn as they are. */
  const pull = (what: Dragged, moving: ReadonlySet<string>, within: HTMLElement): TimelinePull => {
    const targets = snapTargets();
    root.current?.setAttribute('data-drag', what);
    showPeek(null);
    return {
      by: (at) => at.dx / live.current.pps,
      land: (t, at) => landAt(t, at, what, targets, moving),
      show(t, landing, at) {
        const said = `${seconds(t)} ${words.secondsShort}${tagSays(t)}`;
        showGuide(landing);
        showMoment(at.pointerType === 'touch' ? null : t, said);
        showLoupe(at, said, within);
      },
      end() {
        root.current?.removeAttribute('data-drag');
        showGuide(null);
        showMoment(null);
        showLoupe(null, '');
      },
    };
  };
  /** The playhead goes under the pointer at once, and follows it. What is typed is kept before it moves: it is of the
   *  moment it was typed for. */
  const scrub = (press: PointerEvent): void => {
    pressedOn.current = press.target as Element;
    keepTyped(pressedOn.current);
    if (!sheet.current) return;
    gesture.current = { kind: 'scrub', from: live.current.t, t: live.current.t, finger: press.pointerType === 'touch' };
    drag.press(press, sheet.current);
  };

  // The engine reads its handlers afresh on every event (they are made anew each render), so nothing in them is stale.
  const dragOptions: PointerDragOptions = {
        // The sheet keeps the browser's own touch-action: a finger's drag off a chosen key is the lanes' scroll, and a
        // key or a bar that a finger may drag sets none on itself.
        touchAction: 'auto',
        onPress(at: DragAt) {
          const g = gesture.current;
          if (g?.kind === 'scrub') {
            live.current.scrubbing = true;
            root.current?.setAttribute('data-scrub', '');
            showPeek(null);
            scrubTo(g, at);
          }
        },
        // Under a finger only what is chosen moves; anything else is the lanes' scroll.
        accept(at: DragAt) {
          const g = gesture.current;
          const finger = at.pointerType === 'touch';
          if (g?.kind === 'keys') return Boolean(latest.current.onKeysCommit) && !(finger && !g.pressedChosen);
          if (g?.kind === 'bar') return !g.still && Boolean(latest.current.onBarCommit) && !(finger && !chosenRef.current.has(g.row.id));
          if (g?.kind === 'group') return !g.still && !(finger && !g.pressedChosen);
          return g !== null;
        },
        onStart(at: DragAt) {
          const g = gesture.current!;
          if (g.kind === 'keys') {
            // Where it stands now: a number typed for it may have been kept since the press.
            g.grab.t0 = keyIndex.get(g.grab.id)?.key.t ?? g.grab.t0;
            const ids = g.ids.filter((id) => keyIndex.has(id));
            const moving: Moving[] = [];
            const els = new Map<string, HTMLElement>();
            for (const el of sheet.current?.querySelectorAll<HTMLElement>('[data-pu-key]') ?? []) {
              const run = el.getAttribute('data-pu-run');
              if (run) {
                for (const id of run.split(' ')) if (!els.has(id)) els.set(id, el);
              } else els.set(el.getAttribute('data-pu-key')!, el);
            }
            for (const id of ids) {
              const found = keyIndex.get(id)!;
              const el = els.get(id) ?? null;
              // A run is moved by its first key alone, so it is not moved twice.
              const first = el?.getAttribute('data-pu-run')?.split(' ')[0];
              moving.push({ row: found.row.id, id, t0: found.key.t, el: first && first !== id ? null : el });
            }
            g.moving = moving;
            g.stretch = at.altKey && moving.length >= 2;
            g.targets = snapTargets();
            g.start = gestureStart(tracksNow());
            root.current?.setAttribute('data-drag', 'keys');
            showPeek(null);
            setHeld(g.grab.id);
            return;
          }
          if (g.kind === 'bar') {
            const now = rowIndex.get(g.row.id);
            if (now?.kind === 'bar') g.row = now;
            g.targets = snapTargets();
            g.under = rowsKeys(g.row.id).map((id) => ({ id, t: keyIndex.get(id)!.key.t }));
            g.el = sheet.current ? [...sheet.current.querySelectorAll<HTMLElement>('[data-pu-bar]')].find((el) => el.getAttribute('data-pu-bar') === g.row.id) ?? null : null;
            g.style = g.el?.getAttribute('style') ?? '';
            root.current?.setAttribute('data-drag', 'bar');
            showPeek(null);
            setHeld(`bar:${g.row.id}`);
            return;
          }
          if (g.kind === 'group') {
            // Where it stands now: a number typed for one of its layers may have been kept since the press.
            g.gathered = byMomentNow.current?.get(g.gathered.group.id) ?? g.gathered;
            g.targets = snapTargets();
            root.current?.setAttribute('data-drag', 'bar');
            showPeek(null);
            setHeld(`group:${g.gathered.group.id}`);
            return;
          }
          if (g.kind === 'marquee') showPeek(null);
        },
        onMove(at: DragAt) {
          const g = gesture.current;
          if (!g) return;
          const p = live.current.pps;
          if (g.kind === 'scrub') {
            scrubTo(g, at);
            return;
          }
          if (g.kind === 'keys') {
            const raw = g.grab.t0 + at.dx / p;
            const s = landAt(raw, at, 'key', g.targets, new Set(g.moving.map((m) => m.id)));
            const target = s.t;
            const times = g.moving.map((m) => m.t0);
            const lo = Math.min(...times);
            const hi = Math.max(...times);
            // ⌥ with two or more keys: their times are scaled about the stretch's anchor; otherwise all move as one.
            const stretch = at.altKey && g.moving.length >= 2;
            g.stretch = stretch;
            root.current?.setAttribute('data-drag', stretch ? 'stretch' : 'keys');
            const anchor = stretchAnchor(times, g.grab.t0);
            const factor = stretch ? stretchFactor(times, anchor, g.grab.t0, target, length) : 1;
            const shift = clamp(target - g.grab.t0, -lo, length - hi);
            const next = (t0: number): number => clamp(onFrame(stretch ? anchor + (t0 - anchor) * factor : t0 + shift, fps), 0, length);
            const tag = stretch ? ` · ${Math.round(factor * 100)}%` : '';
            const all: KeyMove[] = [];
            for (const m of g.moving) all.push({ row: m.row, key: m.id, t: next(m.t0) });
            // A key taken away from outside during the drag is sent no more (a consumer that applies inputs would make
            // it again); when every key it held is gone, the drag sends nothing more and commits nothing.
            const moves = g.start ? stillHeld(g.start, tracksNow(), all) : all;
            g.moves = moves;
            if (!moves.length) {
              drawKeys(null);
              showGuide(null);
              return;
            }
            // Drawn where they go, from where the rows place them now (a consumer may be applying these inputs).
            drawKeys(moves);
            if (g.start) noteInput(g.start, moves, model, tracksNow());
            showGuide(s);
            const words$ = `${seconds(next(g.grab.t0))} ${words.secondsShort}${tag}${tagSays(next(g.grab.t0))}`;
            writeTag(words$);
            showLoupe(at, words$);
            g.sent = true;
            latest.current.onKeysInput?.(moves, at.gesture);
            return;
          }
          if (g.kind === 'bar') {
            const { from, to } = g.row;
            const edgeT = g.edge === 'end' ? to : from;
            const raw = edgeT + at.dx / p;
            // Whether a bar's keys follow it is the consumer's: those that have moved with the inputs of this drag are
            // carried by the bar, and it holds to what it carries no more than to itself.
            const carried = g.under.filter((k) => keyNow(k.id)?.key.t !== k.t).map((k) => k.id);
            const s = landAt(raw, at, 'bar', g.targets, new Set([g.row.id, ...carried]));
            const target = s.t;
            const frame = 1 / fps;
            let span: BarSpan;
            if (g.edge === 'move') {
              const dt = clamp(target - from, -from, length - to);
              span = { row: g.row.id, from: onFrame(from + dt, fps), to: onFrame(to + dt, fps), edge: 'move' };
            } else if (g.edge === 'start') span = { row: g.row.id, from: clamp(target, 0, to - frame), to, edge: 'start' };
            else span = { row: g.row.id, from, to: clamp(target, from + frame, length), edge: 'end' };
            g.span = span;
            if (g.el) Object.assign(g.el.style, barBox(span.from, span.to));
            showGuide(s);
            const edge = g.edge === 'end' ? span.to : span.from;
            const words$ = `${seconds(edge)} ${words.secondsShort}${tagSays(edge)}`;
            writeTag(words$);
            showLoupe(at, words$);
            g.sent = true;
            latest.current.onBarInput?.(span, at.gesture);
            return;
          }
          if (g.kind === 'group') {
            const { gathered: from } = g;
            // Held to anything but what goes with it.
            const own = [from.group.id, ...from.bars.map((bar) => bar.id), ...from.moving.tracks.flatMap((track) => track.keys.map((key) => key.id))];
            const s = landAt(from.from + at.dx / p, at, 'bar', g.targets, new Set(own));
            if (!byMomentNow.current?.has(from.group.id)) return;
            const move = moveGathered(present(from), s.t - from.from, fps, length);
            g.move = move;
            drawGroup(from, move, g.el);
            drawKeys(move.keys);
            showGuide(s);
            const start = spanOf(from, move).from;
            const words$ = `${seconds(start)} ${words.secondsShort}${tagSays(start)}`;
            writeTag(words$);
            showLoupe(at, words$);
            g.sent = true;
            latest.current.onGroupInput?.(move, at.gesture);
            return;
          }
          if (g.kind === 'marquee') {
            const x = Math.min(at.x, g.x0);
            const y = Math.min(at.y, g.y0);
            g.box = { x, y, w: Math.abs(at.x - g.x0), h: Math.abs(at.y - g.y0) };
            drawMarquee({ ...g.box, x: x - live.current.names });
          }
        },
        onEnd(at: DragAt, moved: boolean) {
          const g = gesture.current;
          gesture.current = null;
          if (!g) return;
          // A tap acts as it lifts: what is typed is kept first.
          if (!moved) keepTyped(pressedOn.current);
          const p = latest.current;
          if (g.kind === 'scrub') {
            live.current.scrubbing = false;
            root.current?.removeAttribute('data-scrub');
            showGuide(null);
            goTo(g.t, 'scrub');
            return;
          }
          if (g.kind === 'keys') {
            if (!moved) {
              if (g.toggled) return;
              // Under a finger a tap on what is already chosen opens its popover.
              if (at.pointerType === 'touch' && g.pressedChosen) {
                swallowLift();
                openPopover(g.grab.row, g.ids.filter((k) => keyIndex.get(k)?.row.id === g.grab.row));
                return;
              }
              // A press without travel: this key alone (a run: all of it), and the playhead to it.
              choose(g.ids.length && g.ids.includes(g.grab.id) && runIds.current.has(g.grab.id) ? g.ids : [g.grab.id]);
              goTo(calls.current.keyIndex.get(g.grab.id)?.key.t ?? g.grab.t0, 'key');
              return;
            }
            clearKeyDrag(g);
            const moves = g.moves;
            const t0 = new Map(g.moving.map((m) => [m.id, m.t0]));
            if (!moves || moves.every((m) => Math.abs(m.t - (t0.get(m.key) ?? m.t)) < 1e-9)) {
              if (g.sent) p.onKeysCancel?.(g.start ? backTo(g.start, tracksNow()) : g.moving.map((m) => ({ row: m.row, key: m.id, t: m.t0 })), at.gesture);
              return;
            }
            const label$ = g.stretch ? words.stretchKeys : words.moveKeys;
            commitKeys(moves, label$, 'drag', undefined, at.gesture, g.start ?? undefined);
            const held$ = moves.find((m) => m.key === g.grab.id);
            if (held$) say(label$, held$.t);
            return;
          }
          if (g.kind === 'bar') {
            if (!moved) {
              if (!g.toggled) chooseAlone([g.row.id]);
              return;
            }
            clearBarDrag(g);
            const span = g.span;
            const from: BarSpan = { row: g.row.id, from: g.row.from, to: g.row.to, edge: g.edge };
            if (!span || (Math.abs(span.from - from.from) < 1e-9 && Math.abs(span.to - from.to) < 1e-9)) {
              if (g.sent) p.onBarCancel?.(from, at.gesture);
              return;
            }
            const label$ = g.edge === 'move' ? words.moveBar : g.edge === 'start' ? words.barStart : words.barEnd;
            p.onBarCommit?.({ value: span, from, gesture: at.gesture, label: label$ });
            sayBar(label$, g.edge === 'end' ? span.to : span.from);
            return;
          }
          if (g.kind === 'group') {
            const { gathered: from, move } = g;
            if (!moved) {
              if (!g.toggled) chooseAlone(from.bars.map((bar) => bar.id));
              return;
            }
            clearGroupDrag(g);
            const back = moveGathered(present(from), 0, fps, length);
            const value = landing(move);
            if (!value) {
              if (g.sent) p.onGroupCancel?.(back, at.gesture);
              return;
            }
            p.onGroupCommit?.({ value, from: back, gesture: at.gesture, label: words.moveGroup });
            sayBar(words.moveGroup, spanOf(present(from), value).from);
            return;
          }
          if (g.kind === 'marquee') {
            drawMarquee(null);
            if (!moved || !g.box) {
              if (!g.add) choose([]);
              return;
            }
            const b = g.box;
            const found: string[] = [];
            const near = 5;
            shownRef.current.forEach((s, i) => {
              if (s.row.kind !== 'track') return;
              const mid = RULER_H$.current + tops[i]! + heights[i]! / 2;
              if (mid < b.y - near || mid > b.y + b.h + near) return;
              for (const k of s.row.keys) {
                const x = live.current.names + xOf(k.t, live.current.pps);
                if (x >= b.x - near && x <= b.x + b.w + near) found.push(k.id);
              }
            });
            choose(g.add ? [...chosenRef.current, ...found] : found);
          }
        },
        onCancel(id: string) {
          const g = gesture.current;
          gesture.current = null;
          if (!g) return;
          const p = latest.current;
          if (g.kind === 'scrub') {
            live.current.scrubbing = false;
            root.current?.removeAttribute('data-scrub');
            showGuide(null);
            show(g.from);
            p.onTimeInput?.(g.from);
            return;
          }
          if (g.kind === 'keys') {
            clearKeyDrag(g);
            if (g.sent) p.onKeysCancel?.(g.start ? backTo(g.start, tracksNow()) : g.moving.map((m) => ({ row: m.row, key: m.id, t: m.t0 })), id);
            return;
          }
          if (g.kind === 'bar') {
            clearBarDrag(g);
            if (g.sent) p.onBarCancel?.({ row: g.row.id, from: g.row.from, to: g.row.to, edge: g.edge }, id);
            return;
          }
          if (g.kind === 'group') {
            clearGroupDrag(g);
            if (g.sent) p.onGroupCancel?.(moveGathered(present(g.gathered), 0, fps, length), id);
            return;
          }
          drawMarquee(null);
        },
  };
  const dragRef = useRef(dragOptions);
  dragRef.current = dragOptions;
  const drag = useMemo(
    () =>
      createPointerDrag(() => ({
        ...dragRef.current,
        ...(gesture.current?.kind === 'scrub' ? { slop: gesture.current.finger ? WAVER : 0 } : {}),
        // A press that comes to nothing is taken back as a drag is: a scrub moves the playhead from the press itself.
        onLapse: () => dragRef.current.onCancel?.(''),
      })),
    [],
  );
  /** What is in hand is given up: a second finger has made the gesture the view's, or a hold has opened a menu while the
   *  finger is still down. */
  const giveUp = (): void => {
    drag.cancel();
    for (const a of additions.current) a.giveUp?.();
  };
  const chosenRef = useRef(chosen);
  chosenRef.current = chosen;
  /** Chooses these and nothing else, and tells it only where it is not so already: a press has chosen as it landed. */
  const chooseAlone = (ids: readonly string[]): void => {
    if (chosenRef.current.size !== ids.length || ids.some((id) => !chosenRef.current.has(id))) choose(ids);
  };
  const shownRef = useRef(shown);
  shownRef.current = shown;
  const runIds = useRef(new Set<string>());
  const RULER_H$ = useRef(0);

  /**
   * The key a press means: of the keys of the lane pressed, the one whose drawn mark is nearest the pointer, within
   * half a target of it (targets of near keys overlap under a finger, and the one drawn last would take every press).
   * A run is as near as the pointer is to its span. Null where there is no layout to measure, or no key in reach.
   */
  const keyUnder = (event: PointerEvent): HTMLElement | null => {
    const lane = (event.target as Element).closest('[data-pu-lane]');
    if (!lane) return null;
    let best: HTMLElement | null = null;
    let nearest = Infinity;
    for (const el of lane.querySelectorAll<HTMLElement>('[data-pu-key]')) {
      const b = el.getBoundingClientRect();
      if (!b.width) return null;
      const reach = b.height / 2;
      const run = el.hasAttribute('data-pu-run');
      const [lo, hi] = run ? [b.left + reach / 2, b.right - reach / 2] : [b.left + b.width / 2, b.left + b.width / 2];
      const off = Math.max(lo - event.clientX, event.clientX - hi, 0);
      if (off <= reach && off < nearest) {
        best = el;
        nearest = off;
      }
    }
    return best;
  };
  /** Whether the last press landed on a thing with a second tap of its own: a key, a control, something of a part's. */
  const ownTap = useRef(false);
  // The press: what it landed on decides the gesture; the engine measures it in the sheet's own pixels.
  const handlers = useRef({
    down: (_event: PointerEvent): void => undefined,
  });
  handlers.current.down = (event: PointerEvent): void => {
    const el = sheet.current;
    const target = event.target as Element;
    const taken = fromParts((a) => a.press?.(event) || null) !== null;
    ownTap.current = taken || target.closest('[data-pu-key], .pu-timeline__foot, button') !== null;
    if (!el || taken || event.button !== 0) return;
    const touch = event.pointerType === 'touch';
    const adding = event.shiftKey || event.metaKey || (event.ctrlKey && !hasCommand(el.ownerDocument));
    RULER_H$.current = el.querySelector<HTMLElement>('.pu-timeline__ruler-row')?.offsetHeight ?? 0;
    if (ofPart(target) || target.closest('[data-pu-name], [data-pu-twist], .pu-timeline__foot, button, input')) return;
    if (target.closest('[data-pu-ruler]')) {
      scrub(event);
      return;
    }
    // What is typed is kept before the press chooses: it is of the keys it was typed for. (A finger's press on the lanes
    // may be a scroll, and chooses as it lifts.)
    pressedOn.current = target;
    if (!touch) keepTyped(target);
    const keyEl = keyUnder(event) ?? target.closest<HTMLElement>('[data-pu-key]');
    if (keyEl) {
      const run = keyEl.getAttribute('data-pu-run');
      const id = keyEl.getAttribute('data-pu-key')!;
      const found = keyIndex.get(id);
      if (!found) return;
      const own = run ? run.split(' ') : [id];
      runIds.current = new Set(run ? own : []);
      const was = chosenRef.current;
      const pressedChosen = own.every((k) => was.has(k));
      let ids = [...was];
      let toggled = false;
      if (!touch) {
        if (adding) {
          toggled = true;
          ids = pressedChosen ? ids.filter((k) => !own.includes(k)) : [...ids, ...own];
          choose(ids);
        } else if (!pressedChosen) {
          ids = own;
          choose(ids);
        }
        setFocusId(`key:${id}`);
      }
      gesture.current = { kind: 'keys', grab: { row: found.row.id, id, t0: found.key.t }, pressedChosen, toggled, ids: pressedChosen || !touch ? ids.filter((k) => keyIndex.has(k)) : own, moving: [], stretch: false, moves: null, sent: false, targets: [], start: null };
      drag.press(event, el);
      return;
    }
    const groupEl = target.closest<HTMLElement>('[data-pu-group]');
    if (groupEl) {
      const found = gathered?.get(groupEl.getAttribute('data-pu-group')!);
      if (!found) return;
      const ids = found.bars.map((bar) => bar.id);
      const was = chosenRef.current;
      const pressedChosen = ids.length > 0 && ids.every((id) => was.has(id));
      const toggled = !touch && adding;
      if (!touch) {
        if (toggled) choose(pressedChosen ? [...was].filter((id) => !ids.includes(id)) : [...was, ...ids]);
        else if (!pressedChosen) choose(ids);
        setFocusId(`group:${found.group.id}`);
      }
      const still = !latest.current.onGroupCommit || !(found.moving.bars.length || found.moving.tracks.some((track) => track.keys.length));
      gesture.current = { kind: 'group', gathered: found, el: groupEl, move: null, sent: false, still, pressedChosen, toggled, targets: [] };
      drag.press(event, el);
      return;
    }
    const barEl = target.closest<HTMLElement>('[data-pu-bar]');
    if (barEl) {
      const row = rowIndex.get(barEl.getAttribute('data-pu-bar')!);
      if (!row || row.kind !== 'bar') return;
      const edgeEl = target.closest<HTMLElement>('[data-edge]');
      const edge = (edgeEl?.getAttribute('data-edge') as 'start' | 'end' | null) ?? 'move';
      let toggled = false;
      if (!touch) {
        if (adding) {
          toggled = true;
          choose(chosenRef.current.has(row.id) ? [...chosenRef.current].filter((k) => k !== row.id) : [...chosenRef.current, row.id]);
        } else if (!chosenRef.current.has(row.id)) choose([row.id]);
        setFocusId(`bar:${row.id}`);
      }
      gesture.current = { kind: 'bar', row, edge, el: null, style: '', span: null, sent: false, still: Boolean(row.locked), toggled, targets: [], under: [] };
      drag.press(event, el);
      return;
    }
    if (target.closest('[data-pu-lane]') && !touch) {
      const box$ = el.getBoundingClientRect();
      const scale = el.offsetWidth ? box$.width / el.offsetWidth : 1;
      gesture.current = { kind: 'marquee', x0: (event.clientX - box$.left) / scale, y0: (event.clientY - box$.top) / scale, add: event.shiftKey, box: null };
      drag.press(event, el);
    }
  };
  const [tip, setTip] = useState<{ id: string; label: string; more: string[]; box: { left: number; top: number; width: number; height: number } } | null>(null);
  const tipTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const restOn = useRef<HTMLElement | null>(null);
  const rest = (keyEl: HTMLElement | null): void => {
    if (keyEl === restOn.current) return;
    restOn.current = keyEl;
    clearTimeout(tipTimer.current);
    setTip((was) => (was ? null : was));
    if (!keyEl) return;
    tipTimer.current = setTimeout(() => {
      if (restOn.current !== keyEl || !keyEl.isConnected || gesture.current) return;
      const b = keyEl.getBoundingClientRect();
      const box = { left: b.left, top: b.top, width: b.width, height: b.height };
      // What a part on the moments says of a thing of its own, a line to each line.
      const own = keyEl.getAttribute('data-pu-tip');
      if (own !== null) {
        const [label = '', ...more] = own.split('\n');
        setTip({ id: keyEl.id || own, label, more, box });
        return;
      }
      const cannot = keyEl.hasAttribute('data-cannot');
      const label = keyEl.getAttribute('aria-label') ?? '';
      setTip({ id: keyEl.getAttribute('data-pu-key')!, label: cannot ? label.slice(0, label.length - words.cannotFollow.length - 2) : label, more: cannot ? [words.cannotFollow] : [], box });
    }, 350);
  };
  useEffect(() => () => clearTimeout(tipTimer.current), []);
  // Folded or taken away under the mouse, there are no lanes for it to leave.
  useEffect(() => () => showPeek(null), [bare]);
  // The lanes' listeners: the press, and the peek line while the pointer rests over them (a mouse only).
  useLayoutEffect(() => {
    const el = sheet.current;
    if (!el) return;
    const down = (event: PointerEvent): void => {
      rest(null);
      handlers.current.down(event);
    };
    const lost = (event: PointerEvent): void => drag.lost(event);
    // A mouse resting over the lanes: the moment under it (null over the names, and over what is docked beside them).
    const momentUnder = (clientX: number): number | null => {
      const b = el.getBoundingClientRect();
      const x = (clientX - b.left) / (el.offsetWidth ? b.width / el.offsetWidth : 1) - lanesAt();
      return x < (scroller.current?.scrollLeft ?? 0) ? null : clamp((x - INSET) / live.current.pps, 0, length);
    };
    const move = (event: PointerEvent): void => {
      if (event.pointerType !== 'mouse' || gesture.current) return;
      // Held (by a part in the rows' place), it says nothing of where it rested before. Over what says its own moment
      // there is no peek either: its time would lie over the name.
      showPeek(event.buttons || (event.target as Element).closest('[data-pu-tip]') ? null : momentUnder(event.clientX));
    };
    const leave = (): void => {
      showPeek(null);
      rest(null);
    };
    // Any press of the mouse ends it, on a key or a part of the rows' as well, before the press is anybody's.
    const pressed = (event: PointerEvent): void => {
      if (event.pointerType === 'mouse') showPeek(null);
    };
    // A key rested on with a mouse: its name (row, moment, value, how it arrives) after 350 ms, from one tooltip.
    const over = (event: PointerEvent): void => {
      if (event.pointerType !== 'mouse') return;
      const keyEl = (event.target as Element).closest<HTMLElement>('[data-pu-key], [data-pu-tip]');
      rest(keyEl && !gesture.current && !ofPart(keyEl) ? keyEl : null);
    };
    el.addEventListener('pointerover', over);
    el.addEventListener('pointerdown', pressed, true);
    el.addEventListener('pointerdown', down);
    el.addEventListener('lostpointercapture', lost);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerleave', leave);
    return () => {
      rest(null);
      el.removeEventListener('pointerover', over);
      el.removeEventListener('pointerdown', pressed, true);
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('lostpointercapture', lost);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerleave', leave);
    };
  }, [drag, bare, length]);
  // Unmounted mid-gesture: the engine lets go of the pointer and its listeners, and nothing is told.
  useEffect(
    () => () => {
      gesture.current = null;
      drag.dispose();
    },
    [drag],
  );
  // A view takes the rows' place: a drag of theirs is over (a cancel), a held arrow's nudge ends as its release would.
  // When it goes, the lanes are drawn anew: they stand where they were left, or, if that no longer shows the moment
  // (another scene was opened meanwhile), with the moment in the middle.
  const leftAt = useRef<{ x: number; y: number; first: boolean; back: boolean }>({ x: 0, y: 0, first: true, back: false });
  useBrowserLayoutEffect(() => {
    const was = leftAt.current;
    if (standing) {
      was.back = true;
      drag.cancel();
      endNudge();
      return;
    }
    const sc = scroller.current;
    if (!sc) return;
    if (was.back) {
      const x = was.first ? 0 : was.x + live.current.dock;
      sc.scrollTop = was.y;
      sc.scrollLeft = x;
      const at = xOf(live.current.t, live.current.pps) - x;
      if (at < 0 || at > box.room) sc.scrollLeft = Math.max(0, x + at - box.room / 2);
      was.back = false;
    }
    // Along the lanes themselves, whatever a part has docked at their start meanwhile.
    const note = (): void => {
      was.x = sc.scrollLeft - live.current.dock;
      was.first = sc.scrollLeft <= 0;
      was.y = sc.scrollTop;
    };
    sc.addEventListener('scroll', note, { passive: true });
    return () => sc.removeEventListener('scroll', note);
  }, [standing, folded]);
  // A part mounted with the Timeline docks before the Timeline's own elements are known to it.
  useBrowserLayoutEffect(() => {
    if (live.current.dock) root.current?.style.setProperty('--pu-timeline-dock', `${live.current.dock}px`);
  }, []);
  // A part takes the rows' place in the lanes: a drag of theirs is over too (the playhead's goes on), and how far down
  // they were waits for their return. The lanes themselves stand as they are.
  const rowsAt = useRef<number | null>(null);
  useBrowserLayoutEffect(() => {
    if (parted) {
      rowsAt.current = leftAt.current.y;
      if (gesture.current?.kind !== 'scrub') drag.cancel();
      endNudge();
      return;
    }
    if (rowsAt.current === null) return;
    // Also for a view that takes the place after the part: the rows return from that one as they went under this.
    leftAt.current.y = rowsAt.current;
    if (scroller.current) scroller.current.scrollTop = rowsAt.current;
    rowsAt.current = null;
    // The keyboard returns with them: to the key it was on in the part, else to the grid's one stop.
    const key = lastFocus.current?.key;
    const to = key && keyIndex.has(key) ? `key:${key}` : stop;
    if (keyboardLost() && to) focusItem(to);
  }, [parted]);

  // ------------------------------------------------------------------------------------------ the names' edge
  const namesMost = useRef(box.most);
  namesMost.current = box.most;
  const namesDrag = useMemo(
    () =>
      edgeDrag('x', () => live.current.names, (px) => {
        const w = clamp(px, NAMES_LEAST, namesMost.current);
        root.current?.style.setProperty('--pu-timeline-names', `${w}px`);
        live.current.names = w;
        return w;
      }, (w) => {
        setNamesRef.current(w);
        measureRef.current();
      }),
    [],
  );
  useLayoutEffect(() => {
    const el = grip.current;
    if (!el) return;
    const down = (event: PointerEvent): void => namesDrag.press(event, el);
    const lost = (event: PointerEvent): void => namesDrag.lost(event);
    el.addEventListener('pointerdown', down);
    el.addEventListener('lostpointercapture', lost);
    return () => {
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('lostpointercapture', lost);
      namesDrag.dispose();
    };
  }, [namesDrag, bare]);
  /** The name column's width set by a key on its edge (a separator), told at once: a key press is a whole gesture. */
  const setNames = (px: number): void => {
    const w = clamp(Math.round(px), NAMES_LEAST, box.most);
    if (latest.current.namesWidth === undefined) setNamesOwn(w);
    else {
      // Controlled, it is drawn at its prop until the consumer takes the width told.
      root.current?.style.setProperty('--pu-timeline-names', `${box.names}px`);
      live.current.names = box.names;
    }
    latest.current.onNamesWidth?.(w);
  };
  const setNamesRef = useRef(setNames);
  setNamesRef.current = setNames;
  const onNamesKey = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    const by = event.shiftKey ? 40 : 8;
    const now = live.current.names;
    const to = { ArrowLeft: now - by, ArrowRight: now + by, Home: NAMES_LEAST, End: box.most, Enter: NAMES }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    event.stopPropagation();
    setNames(to);
  };

  // ------------------------------------------------------------------------------- the top edge: the height
  // An optional grip on the top edge (resizable): dragged up the timeline grows by as much, between the least and the
  // most its tokens give; written to the root while the drag goes on and told once on release. A double press, or ↵,
  // returns it to its first height; ↑ ↓ (⇧ more) step it.
  const [heightOwn, setHeightOwn] = useState<number | null>(props.defaultHeight ?? null);
  const height = props.height ?? heightOwn;
  const edge = useRef<HTMLDivElement | null>(null);
  /** The least and the most it may be (its tokens, and never more than its parent gives), and its first height. */
  const bounds = (): [number, number, number] => {
    const el = root.current;
    const least = cssPx(el, '--pu-timeline-height-least', 120);
    const room = el?.parentElement?.clientHeight ?? 0;
    const most = cssPx(el, '--pu-timeline-height-most', 720);
    return [least, room > least ? Math.min(most, room) : most, cssPx(el, '--pu-timeline-height', 280)];
  };
  /** A height asked for, held to its bounds, drawn, and told as it is drawn (a parent may give it less). */
  const setHeight = (px: number): void => {
    const [least, most] = bounds();
    const el = root.current;
    let h$ = clamp(Math.round(px), least, most);
    if (el) {
      el.style.height = `${h$}px`;
      h$ = el.offsetHeight || h$;
      // Controlled, it is drawn at its prop until the consumer takes the height told.
      const given = latest.current.height;
      if (given !== undefined) el.style.height = `${given}px`;
    }
    if (latest.current.height === undefined) setHeightOwn(h$);
    latest.current.onHeight?.(h$);
  };
  const heightDrag = useMemo(
    () =>
      edgeDrag('y', () => root.current?.offsetHeight ?? 0, (px) => {
        const [least, most] = boundsRef.current();
        const h$ = clamp(px, least, most);
        root.current?.style.setProperty('height', `${h$}px`);
        return h$;
      }, (h$) => {
        setHeightRef.current(h$);
        measureRef.current();
      }),
    [],
  );
  const measureRef = useRef(measure);
  measureRef.current = measure;
  const setHeightRef = useRef(setHeight);
  setHeightRef.current = setHeight;
  const boundsRef = useRef(bounds);
  boundsRef.current = bounds;
  useLayoutEffect(() => {
    const el = edge.current;
    if (!el) return;
    const down = (event: PointerEvent): void => heightDrag.press(event, el);
    const lost = (event: PointerEvent): void => heightDrag.lost(event);
    el.addEventListener('pointerdown', down);
    el.addEventListener('lostpointercapture', lost);
    return () => {
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('lostpointercapture', lost);
      heightDrag.dispose();
    };
  }, [heightDrag, props.resizable]);
  const onHeightKey = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    const by = event.shiftKey ? 80 : 16;
    const now = height ?? root.current?.offsetHeight ?? 0;
    const [least, most, first] = bounds();
    const to = { ArrowUp: now + by, ArrowDown: now - by, Home: least, End: most, Enter: props.defaultHeight ?? first }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    event.stopPropagation();
    setHeight(to);
  };

  // --------------------------------------------------------------------------------------------------- menus
  const [menu, setMenu] = useState<{ target: TimelineTarget; x: number; y: number; how: 'keyboard' | 'pointer' | 'hold'; from: HTMLElement | null } | null>(null);
  const clip = useRef<Clip | null>(null);
  const easeClip = useRef<Ease | null>(null);
  const heldBefore = useRef(new Map<string, Ease>());

  /** What of the Timeline's own an element is; a key among the chosen stands for them all. */
  const targetOf = (el: Element, clientX: number): TimelineTarget | null => {
    if (ofPart(el)) return null;
    const sh = sheet.current;
    const keyEl = el.closest<HTMLElement>('[data-pu-key]');
    if (keyEl) {
      const run = keyEl.getAttribute('data-pu-run');
      const own = run ? run.split(' ') : [keyEl.getAttribute('data-pu-key')!];
      const row = keyEl.getAttribute('data-row')!;
      return { on: 'key', row, keys: own.every((k) => chosenRef.current.has(k)) ? [...chosenRef.current].filter((k) => keyIndex.has(k)) : own };
    }
    const barEl = el.closest<HTMLElement>('[data-pu-bar]');
    if (barEl) return { on: 'bar', row: barEl.getAttribute('data-pu-bar')! };
    const groupEl = el.closest<HTMLElement>('[data-pu-group]');
    if (groupEl) return { on: 'bar', row: groupEl.getAttribute('data-pu-group')! };
    const nameEl = el.closest<HTMLElement>('[data-pu-name]');
    if (nameEl) return { on: 'name', row: nameEl.getAttribute('data-pu-name')! };
    const at = (): number => {
      if (!sh) return 0;
      const b = sh.getBoundingClientRect();
      const scale = sh.offsetWidth ? b.width / sh.offsetWidth : 1;
      return clamp(onFrame(timeAtSheetX((clientX - b.left) / scale), fps), 0, length);
    };
    const laneEl = el.closest<HTMLElement>('[data-pu-lane]');
    if (laneEl) return { on: 'lane', row: laneEl.getAttribute('data-pu-lane')!, t: at() };
    if (el.closest('[data-pu-ruler], [data-pu-transport], [data-pu-strip]')) return { on: 'ruler', t: el.closest('[data-pu-ruler]') ? at() : live.current.t };
    return null;
  };
  /** What of its own a part on the moments says of something: the first of them that has a word for it. */
  const fromParts = <T>(ask: (a: TimelineAddition) => T | null | undefined): T | null => {
    for (const a of additions.current) {
      const answer = ask(a);
      if (answer !== null && answer !== undefined) return answer;
    }
    return null;
  };
  /** What a menu opened from here is of; null where there is none, or no line to put in it. */
  const menuFrom = (el: Element, x: number): TimelineTarget | null => {
    const target = fromParts((a) => a.target?.(el)) ?? targetOf(el, x);
    return target && linesFor(target).length ? target : null;
  };
  const openMenuAt = (el: Element, x: number, y: number, how: 'keyboard' | 'pointer' | 'hold'): boolean => {
    const target = menuFrom(el, x);
    if (!target) return false;
    giveUp();
    // A key or a bar that is not chosen is, as its menu opens.
    const of = target.on === 'key' ? target.keys : target.on === 'bar' ? (gathered?.get(target.row)?.bars.map((bar) => bar.id) ?? [target.row]) : [];
    if (of.some((id) => !chosenRef.current.has(id))) choose(of);
    setMenu({ target, x, y, how, from: (el.closest('[tabindex], button') as HTMLElement | null) ?? root.current });
    return true;
  };
  const press = useLongPress(
    (at: LongPressAt) => {
      openMenuAt(at.target, at.x, at.y, at.pointerType === 'mouse' ? 'pointer' : 'hold');
    },
    // The corner, the playhead and the ground under the rows have no menu, nor has a place the application gives no line for:
    // a press that asks for one there is let go by, for what is round the timeline. A row's diamond has a menu of its own,
    // and an icon of the strip of play its name; what a finger holds in the strip's clock, a field, is the system's.
    // A part in the rows' place answers for itself.
    { yieldInside: true, accept: (at) => !typedFieldAt(at.target) && menuFrom(at.target, at.x) !== null },
  );
  /** What is held, on the sheet, on the strip of play over it and on what stands between them, opens what a right click opens there. */
  const holds = ownEvents({
    ...press.handlers,
    onContextMenu: (event: ReactMouseEvent<HTMLElement>) => {
      if (menuFrom(event.target as Element, event.clientX)) press.handlers.onContextMenu(event);
    },
  });

  // ---------------------------------------------------------------------------------------- what the keys do
  const rowsKeys = (rowId: string): string[] => {
    const row = rowIndex.get(rowId);
    if (!row) return [];
    if (row.kind === 'track') return row.keys.map((k) => k.id);
    // A bar or a group: every key of the rows beneath it.
    const start = rows.indexOf(row);
    const depth = row.depth ?? 0;
    const out: string[] = [];
    for (let j = start + 1; j < rows.length && (rows[j]!.depth ?? 0) > depth; j += 1) {
      const r = rows[j]!;
      if (r.kind === 'track') out.push(...r.keys.map((k) => k.id));
    }
    return out;
  };
  const deleteChosen = (): void => {
    const list = chosenKeys();
    commitKeys(list.map(({ row, key }) => ({ row: row.id, key: key.id, t: key.t, deleted: true as const })), words.deleteKeys, 'key');
  };
  const copyChosen = (): void => {
    const list = chosenKeys();
    if (!list.length) return;
    const first = Math.min(...list.map((x) => x.key.t));
    const byRow = new Map<string, Clip['rows'][number]>();
    for (const { row, key } of list) {
      const r = byRow.get(row.id) ?? { row: row.id, keys: [] };
      r.keys.push({ dt: key.t - first, v: key.v, ease: key.ease });
      byRow.set(row.id, r);
    }
    clip.current = { from: first, rows: [...byRow.values()] };
    const nav = root.current?.ownerDocument.defaultView?.navigator;
    void nav?.clipboard?.writeText(JSON.stringify(clip.current)).catch(() => undefined);
  };
  /** The keys kept by ⌘ C, the first on the playhead. A duplicate whose first would land on its own source (the
   *  playhead still on the key just pressed) lands a frame on, so it never replaces what it copies. */
  const pasteAt = (label$: string, duplicate = false): void => {
    const c = clip.current;
    if (!c) return;
    const here = onFrame(live.current.t, fps);
    const t0 = duplicate && Math.abs(here - c.from) < 1e-9 ? onFrame(here + 1 / fps, fps) : here;
    const moves: KeyMove[] = [];
    const ids: string[] = [];
    const make = latest.current.newId ?? defaultId;
    for (const r of c.rows) {
      if (rowIndex.get(r.row)?.kind !== 'track') continue;
      for (const k of r.keys) {
        const t = onFrame(t0 + k.dt, fps);
        if (t > length + 1e-9) continue;
        const id = make();
        ids.push(id);
        moves.push({ row: r.row, key: id, t, v: k.v, ease: k.ease });
      }
    }
    commitKeys(moves, label$, 'key');
    if (ids.length) choose(ids);
  };
  /** The chosen keys' arriving easings, or the next key's, changed by `edit`, as one commit. */
  const easeChosen = (label$: string, edit: (row: TrackRow, key: Key, index: number, sorted: Key[]) => KeyMove[]): void => {
    const moves: KeyMove[] = [];
    const seen = new Set<string>();
    for (const { row, key } of chosenKeys()) {
      const sorted = sortedKeys(row.keys);
      for (const m of edit(row, key, sorted.findIndex((k) => k.id === key.id), sorted)) {
        const id = `${m.row}/${m.key}`;
        const at = moves.findIndex((x) => `${x.row}/${x.key}` === id);
        if (at >= 0) moves[at] = { ...moves[at]!, ...m };
        else moves.push(m);
        seen.add(id);
      }
    }
    commitKeys(moves, label$, 'key');
  };
  const arriving = (row: TrackRow, key: Key, ease: Ease): KeyMove => ({ row: row.id, key: key.id, t: key.t, ease });
  const actions = {
    easy: () =>
      easeChosen(words.easyEase, (row, key, i, sorted) => {
        const next = sorted[i + 1];
        const out = [arriving(row, key, arriveSlowly(key.ease))];
        if (next) out.push(arriving(row, next, leaveSlowly(chosen.has(next.id) ? arriveSlowly(next.ease) : next.ease)));
        return out;
      }),
    easeIn: () => easeChosen(words.easeIn, (row, key) => [arriving(row, key, arriveSlowly(key.ease))]),
    easeOut: () =>
      easeChosen(words.easeOut, (row, _key, i, sorted) => {
        const next = sorted[i + 1];
        return next ? [arriving(row, next, leaveSlowly(next.ease))] : [];
      }),
    hold: () => {
      const list = chosenKeys();
      const allHeld = list.length > 0 && list.every(({ key }) => key.ease === 'hold');
      easeChosen(words.hold, (row, key) => {
        if (allHeld) return [arriving(row, key, heldBefore.current.get(key.id) ?? 'linear')];
        if (key.ease !== 'hold') heldBefore.current.set(key.id, key.ease);
        return [arriving(row, key, 'hold')];
      });
    },
    stronger: () => easeChosen(words.stronger, (row, key) => [arriving(row, key, strongerEase(key.ease, 1))]),
    softer: () => easeChosen(words.softer, (row, key) => [arriving(row, key, strongerEase(key.ease, -1))]),
    copyEasing: () => {
      const first = chosenKeys()[0];
      if (!first) return;
      easeClip.current = first.key.ease;
      void root.current?.ownerDocument.defaultView?.navigator?.clipboard?.writeText(first.key.ease).catch(() => undefined);
    },
    pasteEasing: () => {
      const ease = easeClip.current;
      if (ease !== null) easeChosen(words.pasteEasing, (row, key) => [arriving(row, key, ease)]);
    },
  };
  const fit = (): void => {
    rescale(1, anchorAt(null));
    commitZoom(1);
  };
  /** The zoom in the head, and its keys: the lanes', or that of the view in their place. */
  const lens: Pick<TimelineView, 'zoom' | 'most' | 'zoomBy' | 'fit'> = view ?? { zoom: standing ? 1 : zoom, most: ZOOM_MAX, zoomBy, fit };
  const linesFor = (target: TimelineTarget): MenuEntry[] => {
    const act: Record<string, (() => void) | undefined> = {};
    if (target.on === 'key') {
      const keys = target.keys;
      act.popover = () => openPopover(target.row, keys.filter((k) => keyIndex.get(k)?.row.id === target.row));
      Object.assign(act, {
        easy: actions.easy,
        'ease-in': actions.easeIn,
        'ease-out': actions.easeOut,
        hold: actions.hold,
        stronger: actions.stronger,
        softer: actions.softer,
        'copy-easing': actions.copyEasing,
        'paste-easing': easeClip.current !== null ? actions.pasteEasing : undefined,
        copy: copyChosen,
        duplicate: () => {
          copyChosen();
          pasteAt(words.duplicateKeys, true);
        },
        delete: deleteChosen,
      });
    }
    if (target.on === 'bar' || target.on === 'name') {
      const ids = rowsKeys(target.row);
      act['select-row'] = ids.length ? () => choose(ids) : undefined;
    }
    if (target.on === 'name') {
      const row = rowIndex.get(target.row);
      if (row?.kind === 'track') {
        act['add-key'] = () => keyAt(row.id, live.current.t, true);
        const b = keyBefore(row.id);
        const a = keyAfter(row.id);
        act.before = b ? () => goTo(b.key.t, 'key') : undefined;
        act.after = a ? () => goTo(a.key.t, 'key') : undefined;
      }
    }
    if (target.on === 'lane') {
      const row = rowIndex.get(target.row);
      if (row?.kind === 'track') act['add-here'] = () => keyAt(row.id, target.t, false);
      act.paste = clip.current ? () => pasteAt(words.pasteKeys) : undefined;
    }
    if (target.on === 'bar' || target.on === 'lane') act['select-all'] = () => choose([...keyIndex.keys()]);
    if (target.on === 'bar' || target.on === 'ruler') act.fit = lens.fit;
    const checked: Record<string, boolean> = {};
    if (target.on === 'ruler') {
      act.seconds = () => setFormat('seconds');
      act.timecode = () => setFormat('timecode');
      checked.seconds = rulerFormat === 'seconds';
      checked.timecode = rulerFormat === 'timecode';
    }
    const reasons: Record<string, string> = target.on === 'key' ? { 'paste-easing': words.noEasingCopied } : {};
    const own = bare ? [] : [...additions.current].flatMap((a) => a.lines?.(target) ?? []);
    const bound = bindLines(timelineLines(target, words, messages), act, editable, checked, reasons);
    const lines: MenuEntry[] = own.length && bound.length ? [...own, { type: 'separator' }, ...bound] : [...own, ...bound];
    return [...(latest.current.menu?.(target, lines) ?? lines)];
  };
  const rulerElement = useRef<ReactElement<RulerProps> | null>(null);
  const setFormat = (format: 'seconds' | 'timecode'): void => {
    setRulerFormat(format);
    rulerElement.current?.props.onFormat?.(format);
  };

  // ------------------------------------------------------------------------------------------- the key table
  const transport = useRef<TimelineShared['transport']['current']>(null);
  // A nudge reads every place from where it began (the rows before its first press, the bar's span then), never from
  // the rows as a consumer that applies its inputs has moved them since.
  const nudging = useRef<{ gesture: string; what: string; by: number; keys: KeyMove[]; start: GestureStart; span: { from: number; to: number } | null; bar: { value: BarSpan; from: BarSpan } | null; group: { gathered: Gathered; move: GroupMove; el: HTMLElement } | null; drawn: HTMLElement[] } | null>(null);
  /** A held arrow whose keys were all taken away: its repeats are swallowed until it is let go. */
  const spent = useRef(false);
  const pointerRow = useRef<string | null>(null);
  const focusedRow = (el: Element | null): string | null => (el?.closest('[data-row]') as HTMLElement | null)?.getAttribute('data-row') ?? null;

  /**
   * ← → on a chosen key moves every chosen key; on a bar, that bar. One gesture from the press to the key's release,
   * whatever repeats between: each press and repeat moves them a frame (⇧ ten) as input, drawn at once outside React;
   * the release, or any other command, commits once. Nothing that may change there: false (the playhead steps).
   */
  const nudge = (by: number, on: Element): boolean => {
    const p = latest.current;
    const barEl = on.closest<HTMLElement>('[data-pu-bar]');
    const bar = barEl ? rowIndex.get(barEl.getAttribute('data-pu-bar')!) : undefined;
    const groupEl = on.closest<HTMLElement>('[data-pu-group]');
    const group = groupEl && !groupEl.hasAttribute('data-still') ? gathered?.get(groupEl.getAttribute('data-pu-group')!) : undefined;
    if (groupEl && !group) return false;
    const keys = !barEl && !groupEl && p.onKeysCommit ? chosenKeys() : [];
    const movable = bar?.kind === 'bar' && !bar.locked && p.onBarCommit ? bar : null;
    if (!keys.length && !movable && !group) {
      // A held arrow whose keys were all taken away from outside: it ends, with nothing to commit.
      // The arrow's repeats until its release are that gesture's, and do nothing more.
      if (nudging.current?.what === 'keys') {
        endNudge();
        spent.current = true;
        return true;
      }
      return false;
    }
    const what = group ? `group:${group.group.id}` : movable ? `bar:${movable.id}` : 'keys';
    if (nudging.current && nudging.current.what !== what) endNudge();
    const n = nudging.current ?? (nudging.current = { gesture: nextGesture('key'), what, by: 0, keys: [], start: gestureStart(tracksNow()), span: null, bar: null, group: null, drawn: [] });
    n.by += by;
    if (group && groupEl) {
      const from = n.group?.gathered ?? group;
      const move = moveGathered(present(from), n.by, fps, length);
      n.by = move.by;
      n.group = { gathered: from, move, el: groupEl };
      drawGroup(from, move, groupEl);
      drawKeys(move.keys);
      p.onGroupInput?.(move, n.gesture);
      return true;
    }
    if (movable) {
      const s0 = (n.span ??= { from: movable.from, to: movable.to });
      const dt = clamp(n.by, -s0.from, length - s0.to);
      const value: BarSpan = { row: movable.id, from: onFrame(s0.from + dt, fps), to: onFrame(s0.to + dt, fps), edge: 'move' };
      n.bar = { value, from: { row: movable.id, from: s0.from, to: s0.to, edge: 'move' } };
      if (barEl) {
        if (!n.drawn.includes(barEl)) n.drawn.push(barEl);
        Object.assign(barEl.style, barBox(value.from, value.to));
      }
      p.onBarInput?.(value, n.gesture);
      return true;
    }
    const was = new Map<string, number>();
    for (const r of n.start.rows) for (const k of r.keys ?? []) was.set(k.id, k.t);
    const t0 = (key: Key): number => was.get(key.id) ?? key.t;
    const lo = Math.min(...keys.map((k) => t0(k.key)));
    const hi = Math.max(...keys.map((k) => t0(k.key)));
    const dt = clamp(n.by, -lo, length - hi);
    n.keys = keys.map(({ row, key }) => ({ row: row.id, key: key.id, t: onFrame(t0(key) + dt, fps) }));
    noteInput(n.start, n.keys, model, tracksNow());
    // Drawn where they will land, as a drag draws them.
    drawKeys(n.keys);
    p.onKeysInput?.(n.keys, n.gesture);
    return true;
  };
  /** The arrow let go, focus gone, or another command: the nudge's one commit, of what still exists. */
  const endNudge = (): void => {
    const n = nudging.current;
    nudging.current = null;
    if (!n) return;
    // A bar drawn back where the rows now place it (where React last drew it): the commit then moves it.
    for (const el of n.drawn) {
      const row = rowIndex.get(el.getAttribute('data-pu-bar') ?? '');
      if (row?.kind === 'bar') Object.assign(el.style, barBox(row.from, row.to));
    }
    if (n.keys.length) drawKeys(null);
    const p = latest.current;
    if (n.group) {
      const { gathered: from, move, el } = n.group;
      settleGroup(from.group.id, el);
      const back = moveGathered(present(from), 0, fps, length);
      const value = landing(move);
      if (!value) p.onGroupCancel?.(back, n.gesture);
      else {
        p.onGroupCommit?.({ value, from: back, gesture: n.gesture, label: words.moveGroup });
        sayBar(words.moveGroup, spanOf(present(from), value).from);
      }
      return;
    }
    const keys = n.keys.filter((m) => keyNow(m.key) !== undefined);
    if (keys.length && commitKeys(keys, words.moveKeys, 'key', undefined, n.gesture, n.start)) {
      // Where the key under the keyboard has come to is said when there is something to say of it.
      const { t } = keys.find((m) => m.key === lastFocus.current?.key) ?? keys[0]!;
      if (sayings(t).length) say(words.moveKeys, t);
    }
    const bar = n.bar && rowIndex.has(n.bar.value.row) && n.bar.value.from !== n.bar.from.from ? n.bar : null;
    if (bar) {
      p.onBarCommit?.({ value: bar.value, from: bar.from, gesture: n.gesture, label: words.moveBar });
      sayBar(words.moveBar, bar.value.from);
    }
  };
  const onKeyUp = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      spent.current = false;
      endNudge();
    }
  };
  const toKey = (dir: -1 | 1, row: string | null): void => {
    const found = dir < 0 ? keyBefore(row ?? undefined) ?? (row ? keyBefore() : null) : keyAfter(row ?? undefined) ?? (row ? keyAfter() : null);
    if (!found) return;
    goTo(found.key.t, 'key');
    focusItem(`key:${found.key.id}`);
  };
  const moveRow = (dir: -1 | 1, from: string | null): void => {
    const at = from ? shown.findIndex((s) => s.row.id === from) : -1;
    const next = shown[clamp(at + dir, 0, shown.length - 1)];
    if (!next) return;
    const sc = scroller.current;
    const i = shown.indexOf(next);
    if (sc) {
      const top = tops[i]!;
      const bottom = tops[i + 1]!;
      const ruler = RULER_H$.current || 0;
      if (top < sc.scrollTop) sc.scrollTop = top;
      else if (bottom + ruler > sc.scrollTop + sc.clientHeight) sc.scrollTop = bottom + ruler - sc.clientHeight;
    }
    focusItem(`name:${next.row.id}`);
  };

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    const target = event.target as Element;
    // Keys typed in what the timeline opened (a menu, the popover) are theirs: React carries them up from the portal. Those
    // pressed in the line under the rows are the application's.
    if (event.defaultPrevented || isField(target) || target.closest('.pu-timeline__foot')) return;
    // Any other key than the held arrow (but a modifier on its own) ends the nudge first, as its release would.
    if (nudging.current && event.key !== 'ArrowLeft' && event.key !== 'ArrowRight' && !['Shift', 'Alt', 'Meta', 'Control'].includes(event.key)) endNudge();
    const el = root.current;
    if (!el) return;
    const native = event.nativeEvent as KeyboardEvent;
    const is = askKeys(native, el.ownerDocument);
    const onButton = target.closest('button, [role="button"], a[href]') !== null && target.closest('[data-pu-twist]') === null;
    // What a part in the rows' place draws is no row of the Timeline's, even with a row's attributes.
    const foreign = ofPart(target);
    const row = focusedRow(target) ?? pointerRow.current;
    const run = (fn: () => void): void => {
      event.preventDefault();
      event.stopPropagation();
      fn();
    };
    if (!bare && fromParts((a) => a.onKey?.(event, is) || null)) return run(() => undefined);
    const now = live.current.t;
    const step = (event.shiftKey ? 10 : 1) / fps;
    // Space plays from anywhere in the timeline; a focused button keeps its own key.
    if ((is('Space') || is('⇧ Space') || native.key === ' ') && !onButton) {
      const t = transport.current;
      if (!t) return;
      return run(() => (event.shiftKey ? t.fromStart() : t.press()));
    }
    if (onButton && (native.key === 'Enter' || native.key === ' ')) return;
    if (is('⇧ L')) return run(() => transport.current?.loop());
    if (is('⇧ F10') || native.key === 'ContextMenu') {
      if (foreign) return;
      // What a right click opens there; where it has no menu, the key is for what is round it.
      const b = (target as HTMLElement).getBoundingClientRect();
      if (openMenuAt(target, b.left + b.width / 2, b.bottom + 4, 'keyboard')) run(() => undefined);
      return;
    }
    // On a row's name, the tree's keys: → opens a folded row, ← folds an open one, or goes to the row it sits under.
    const nameEl = foreign ? null : target.closest<HTMLElement>('[data-pu-name]');
    if (nameEl && (native.key === 'ArrowLeft' || native.key === 'ArrowRight') && !event.shiftKey && !event.metaKey && !event.ctrlKey && !event.altKey) {
      const id = nameEl.getAttribute('data-pu-name')!;
      const at = shown.findIndex((x) => x.row.id === id);
      const here = shown[at];
      if (here?.below && native.key === 'ArrowRight' && !here.open) return run(() => twistRow(id, false));
      if (here?.below && native.key === 'ArrowLeft' && here.open) return run(() => twistRow(id, false));
      if (here && native.key === 'ArrowLeft' && here.depth > 0) {
        const parent = shown.slice(0, at).reverse().find((x) => x.depth < here.depth);
        if (parent) return run(() => focusItem(`name:${parent.row.id}`));
      }
    }
    // ↵ on a group's name takes the group itself in hand, for the arrows to move.
    const groupOf = nameEl ? gathered?.get(nameEl.getAttribute('data-pu-name')!) : undefined;
    if (groupOf && is('Enter')) {
      return run(() => {
        choose(groupOf.bars.map((bar) => bar.id));
        focusItem(`group:${groupOf.group.id}`);
      });
    }
    if (native.key === 'ArrowLeft' || native.key === 'ArrowRight') {
      const by = (native.key === 'ArrowLeft' ? -1 : 1) * step;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (spent.current && native.repeat) return run(() => undefined);
      spent.current = false;
      if (!foreign && target.closest('[data-pu-key], [data-pu-bar], [data-pu-group]') && nudge(by, target)) return run(() => undefined);
      return run(() => goTo(now + by, 'step'));
    }
    if (native.key === 'PageUp' || native.key === 'PageDown') return run(() => goTo(now + (native.key === 'PageUp' ? -1 : 1), 'step'));
    if (native.key === 'Home' && !event.shiftKey) return run(() => goTo(0, 'jump'));
    if (native.key === 'End' && !event.shiftKey) return run(() => goTo(length, 'jump'));
    const zoomKeys = (): void => {
      if (is('⇧ 1')) return run(lens.fit);
      if (is('⌘ +') || is('+')) return run(() => lens.zoomBy(ZOOM_STEP));
      if (is('⌘ −') || is('−')) return run(() => lens.zoomBy(1 / ZOOM_STEP));
    };
    // With a view or a part in the rows' place, the rest would act on rows nobody sees.
    if (standing || parted) return zoomKeys();
    if (is(',')) return run(() => toKey(-1, row));
    if (is('.')) return run(() => toKey(1, row));
    if (native.key === 'ArrowUp' || native.key === 'ArrowDown') {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      return run(() => moveRow(native.key === 'ArrowUp' ? -1 : 1, row));
    }
    if (is('Escape') && !menu && !popover) {
      if (!chosenList.length) return;
      return run(() => choose([]));
    }
    if (is('K')) {
      if (!row) return;
      return run(() => keyAt(row, now, true));
    }
    if (is('⌘ A')) return run(() => choose([...keyIndex.keys()]));
    if (is('Backspace') || is('Delete')) return run(deleteChosen);
    if (is('⌃ ⌘ C')) return run(actions.copyEasing);
    if (is('⌃ ⌘ V')) return run(actions.pasteEasing);
    if (is('⌘ C')) return run(copyChosen);
    if (is('⌘ V')) return run(() => pasteAt(words.pasteKeys));
    if (is('⌘ D'))
      return run(() => {
        copyChosen();
        pasteAt(words.duplicateKeys, true);
      });
    if (native.key === 'Enter' && !onButton) {
      const keyEl = target.closest<HTMLElement>('[data-pu-key]');
      if (!keyEl) return;
      const run$ = keyEl.getAttribute('data-pu-run');
      const own = run$ ? run$.split(' ') : [keyEl.getAttribute('data-pu-key')!];
      const rowId = keyEl.getAttribute('data-row')!;
      const ids = own.every((k) => chosen.has(k)) ? chosenList.filter((k) => keyIndex.get(k)?.row.id === rowId) : own;
      if (!own.every((k) => chosen.has(k))) choose(own);
      return run(() => openPopover(rowId, ids));
    }
    if (!editable) {
      if (is('⇧ 1')) return run(fit);
    } else {
      if (is('F9')) return run(actions.easy);
      if (is('⇧ F9')) return run(actions.easeIn);
      if (is('⇧ ⌘ F9')) return run(actions.easeOut);
      if (is('H')) return run(actions.hold);
      if (is(']')) return run(actions.stronger);
      if (is('[')) return run(actions.softer);
    }
    zoomKeys();
  };

  // A double-click: a key's popover, or a key added on an empty stretch of a track's lane.
  const onDoubleClick = (event: ReactMouseEvent<HTMLDivElement>): void => {
    const target = event.target as Element;
    if (ofPart(target)) return;
    const keyEl = target.closest<HTMLElement>('[data-pu-key]');
    if (keyEl) {
      const rowId = keyEl.getAttribute('data-row')!;
      const run$ = keyEl.getAttribute('data-pu-run');
      const ids = run$ ? run$.split(' ') : chosenList.filter((k) => keyIndex.get(k)?.row.id === rowId);
      openPopover(rowId, ids.length ? ids : [keyEl.getAttribute('data-pu-key')!]);
      return;
    }
    if (target.closest('[data-pu-bar], [data-pu-group]')) return;
    const laneEl = target.closest<HTMLElement>('[data-pu-lane]');
    if (laneEl) {
      const t = targetOf(laneEl, event.clientX);
      if (t?.on === 'lane') keyAt(t.row, t.t, false);
    }
  };
  const onClick = (event: ReactMouseEvent<HTMLDivElement>): void => {
    const target = event.target as Element;
    if (ofPart(target)) return;
    const twist = target.closest<HTMLElement>('[data-pu-twist]');
    if (twist) {
      twistRow(twist.getAttribute('data-pu-twist')!, event.altKey);
      return;
    }
    const name = target.closest<HTMLElement>('[data-pu-name]');
    if (name && !target.closest('button')) {
      const rowId = name.getAttribute('data-pu-name')!;
      setFocusId(`name:${rowId}`);
      // ⌥ Click on a row's name: every key of the row.
      if (event.altKey) choose(rowsKeys(rowId));
    }
  };
  const twistRow = (rowId: string, all: boolean): void => {
    const row = rowIndex.get(rowId);
    if (!row || row.kind === 'track') return;
    const open = row.kind === 'group' ? row.open : row.open ?? true;
    const group = gathered?.get(rowId)?.group;
    if (group) {
      // ⌥ on a group's twist: every group, and their layers as they are.
      const those = all ? groups : [group];
      setGroupsOpen((was) => new Set([...[...was].filter((id) => !those.some((g) => g.id === id)), ...(open ? [] : those.map((g) => g.id))]));
      for (const g of those) latest.current.onOpen?.(g.id, !open);
      return;
    }
    const on = latest.current.onOpen;
    if (!on) return;
    if (all) {
      for (const r of rows) if (r.kind !== 'track' && !gathered?.has(r.id)) on(r.id, !open);
      return;
    }
    // Under a finger one bar is open at a time.
    if (!open && box.touch) for (const r of rows) if (r.kind === 'bar' && r.id !== rowId && (r.open ?? true)) on(r.id, false);
    on(rowId, !open);
  };

  // --------------------------------------------------------------------------------------------- what is shown
  const sorted = useMemo(() => {
    let ruler: ReactElement<RulerProps> | null = null;
    let playhead: ReactElement<PlayheadProps> | null = null;
    let transportEl: ReactElement<TransportProps> | null = null;
    const over: ReactNode[] = [];
    const inRows: ReactNode[] = [];
    const rest: ReactNode[] = [];
    // Drawn in several places at once: with keys of their own, so each keeps its state while another comes and goes.
    const moments = Children.toArray(props.children).filter(onMoments);
    Children.forEach(props.children, (child) => {
      if (onMoments(child)) return;
      if (isValidElement(child) && child.type === Ruler) ruler = child as ReactElement<RulerProps>;
      else if (isValidElement(child) && child.type === Playhead) playhead = child as ReactElement<PlayheadProps>;
      else if (isValidElement(child) && child.type === Transport) transportEl = child as ReactElement<TransportProps>;
      else if (placeOfChild(child) === 'over') over.push(child);
      else if (isInRows(child)) inRows.push(child);
      else rest.push(child);
    });
    return { ruler: ruler as ReactElement<RulerProps> | null, playhead: playhead as ReactElement<PlayheadProps> | null, transport: transportEl as ReactElement<TransportProps> | null, moments, over, inRows, rest };
  }, [props.children]);
  rulerElement.current = sorted.ruler;
  const format = sorted.ruler?.props.format ?? rulerFormat;
  // The beats one of them brings, the same object while its numbers are the same.
  const brought = useMemo(() => {
    for (const el of sorted.moments as ReactElement[]) {
      const beatsOf = (el.type as MomentsPart).timelineBeats;
      if (beatsOf) return beatsOf(el.props as never, props.tempo);
    }
    return null;
  }, [sorted, props.tempo]);
  const beats = useMemo(() => brought, [brought?.bpm, brought?.first, brought?.perBar]);

  const snapTo = (on: boolean): void => {
    if (latest.current.snapping === undefined) setSnapOwn(on);
    latest.current.onSnapping?.(on);
  };

  // What the parts call, read afresh at each call; the context object itself changes only when what the parts draw
  // from changes, so rows that scroll into view or out of it draw no other row again.
  const now$ = { time: props.time, clock: props.clock, chosenKeys, rowIndex, keyIndex, keyAt, twistRow, goTo, show, keyBefore, keyAfter, openPopover, setFormat, commitPart, previewKeys, pull, scrub, say, rescale, commitZoom, openMenuAt, fit, snapTo, keyboardLost };
  const calls = useRef(now$);
  calls.current = now$;
  const stable = useMemo(
    () => ({
      timeAtRest: () => calls.current.time,
      playing: () => Boolean(transport.current?.playing || (calls.current.clock as Partial<Player> | undefined)?.playing),
      keyChosen: () => calls.current.chosenKeys().length > 0,
      rowOf: (id: string) => calls.current.rowIndex.get(id),
      toggleKeyHere: (row: string) => calls.current.keyAt(row, live.current.t, true),
      twist: (row: string, all: boolean) => calls.current.twistRow(row, all),
      goTo: (t: number, how: 'scrub' | 'jump' | 'step' | 'key', within?: number) => calls.current.goTo(t, how, within),
      show: (t: number) => {
        calls.current.show(t);
        latest.current.onTimeInput?.(t);
      },
      keyBefore: (row?: string) => calls.current.keyBefore(row),
      keyAfter: (row?: string) => calls.current.keyAfter(row),
      openPopover: (row: string, keys: readonly string[]) => calls.current.openPopover(row, keys),
      setRulerFormat: (format$: 'seconds' | 'timecode') => calls.current.setFormat(format$),
      commitKeys: (moves: readonly KeyMove[], label$: string, kind: 'type' | 'menu' | 'drag' | 'key' | 'set', to?: (c: Commit<readonly KeyMove[]>) => void, gesture?: string) => calls.current.commitPart(moves, label$, kind, to, gesture),
      previewKeys: (moves: readonly KeyMove[] | null, gesture?: string) => calls.current.previewKeys(moves, gesture),
      transport,
      lanes: {
        start: () => scroller.current?.scrollLeft ?? 0,
        room: () => live.current.room - live.current.dock,
        width: () => laneWidth(live.current.room, live.current.zoom),
        go: (start: number) => {
          if (scroller.current) scroller.current.scrollLeft = Math.max(0, start);
        },
        zoomBy: (factor: number, about: number) => {
          const { pps: p, zoom: z } = live.current;
          calls.current.rescale(z * factor, { t: tOf(about, p), at: lanesAt() + about - (scroller.current?.scrollLeft ?? 0) });
        },
        rest: () => calls.current.commitZoom(live.current.zoom),
        fit: () => calls.current.fit(),
        listen: (heard: () => void) => {
          lanesHeard.add(heard);
          return () => void lanesHeard.delete(heard);
        },
        dock: (width: number) => {
          const { dock: was, t, pps: p } = live.current;
          const sc = scroller.current;
          if (width === was) return;
          live.current.dock = width;
          root.current?.style.setProperty('--pu-timeline-dock', `${width}px`);
          if (sc) {
            const start = sc.scrollLeft;
            const at = xOf(t, p);
            // What began at the beginning begins there still, beside what is docked.
            const left = start > 0 ? start + width - was : 0;
            sc.scrollLeft = Math.max(0, at >= start && at < left ? at - INSET : left);
          }
          tellLanes();
        },
      },
      root: () => root.current,
      add: (addition: TimelineAddition) => {
        additions.current.add(addition);
        return () => {
          additions.current.delete(addition);
          resaid();
        };
      },
      pull: (what: Dragged, moving: ReadonlySet<string>, within: HTMLElement) => calls.current.pull(what, moving, within),
      scrub: (press: PointerEvent) => calls.current.scrub(press),
      say: (label$: string, t: number) => calls.current.say(label$, t),
      says: sayings,
      resaid,
      listenResaid: (hear: () => void) => {
        hearers.current.add(hear);
        return () => void hearers.current.delete(hear);
      },
      menuAt: (on: Element, x: number, y: number, how: 'keyboard' | 'pointer' | 'hold') => void calls.current.openMenuAt(on, x, y, how),
      kept: new Map<string, unknown>(),
      stand: (next: TimelineView) => {
        setView(next);
        return () => setView((now) => (now === next ? null : now));
      },
      takeRows: (give: (place: HTMLElement | null) => void) => {
        const next = { give };
        setAsking(next);
        return () => setAsking((now) => (now === next ? null : now));
      },
      takeKeyboard: (to: (key: string | null) => HTMLElement | SVGElement | null | undefined) => {
        if (calls.current.keyboardLost()) to(lastFocus.current?.key ?? null)?.focus({ preventScroll: true });
      },
      newKey: () => (latest.current.newId ?? defaultId)(),
      setSnapping: (on: boolean) => calls.current.snapTo(on),
    }),
    [],
  );
  // Apart, by how often each changes: what a row is drawn from, whatever is chosen in it and wherever the playhead is; all
  // that is picked; and the rest of what the parts are given.
  const lane: TimelineLane = useMemo(() => ({ ...stable, messages, words, model, pps, length, look, editable, barsEditable, groupsEditable, bus }), [stable, messages, words, model, pps, length, look, editable, barsEditable, groupsEditable, bus]);
  const picks: TimelinePicks = useMemo(() => ({ chosen, held, apart, focusId: stop }), [chosen, held, apart, stop]);
  // (Of a key drawn where a page wants it: its row's name is said with it, so it is drawn again as the rows change.)
  const laneAndPicks = useMemo(() => ({ ...lane, ...picks }), [lane, picks, rows]);
  const shared: TimelineShared = useMemo(
    () => ({ ...stable, ...lane, fps, tempo: props.tempo, beats, zoom, playheadAt: playheadAt.ref, peekAt: peekAt.ref, rulerFormat: format, newKeyEase, snapping, resizable: Boolean(props.resizable), folded }),
    [stable, lane, fps, props.tempo, beats, zoom, format, newKeyEase, snapping, props.resizable, folded],
  );

  // Whether there is a key before the playhead and after it: where that will stand once this is drawn.
  const stands = given.current === props.time ? live.current.t : props.time;
  const [before, after] = [keyBefore(undefined, stands) !== null, keyAfter(undefined, stands) !== null];
  const beside = useMemo(() => ({ before, after }), [before, after]);

  // The rows drawn: all up to 40, else those in view and six either side, and the focused row wherever it is.
  const drawn: ReactNode[] = [];
  const picksIn = useMemo(() => picksOf(picks, (key) => keyIndex.get(key)?.row.id), [picks, keyIndex]);
  const focusRow = stop ? (stop.startsWith('key:') ? keyIndex.get(stop.slice(4))?.row.id : stop.slice(stop.indexOf(':') + 1)) : undefined;
  shown.forEach((s, i) => {
    if ((i < range[0] || i >= range[1]) && s.row.id !== focusRow) return;
    const custom = props.loading ? SKELETON : (props.renderRow?.(s.row, PARTS) ?? null);
    const held$ = gathered?.get(s.row.id);
    drawn.push(
      h(RowView, { key: s.row.id, row: s.row, index: i, top: places.top(i), height: places.height(i), begins: s.begins && i > 0, open: s.open, below: s.below, hue: s.hue, gathered: held$, custom, lane, picks: picksIn(s.row, held$), keyed: keyedAt(s.row, props.time) }),
    );
  });

  // Until the page is measured the lanes take the room the stylesheet finds beside the names, by the arithmetic of laneWidth
  // and pixelsPerSecond, and the playhead stands at its moment in them.
  const room = `max(120px, 100cqi - var(--pu-timeline-names)) * ${clamp(zoom, ZOOM_MIN, ZOOM_MAX)}`;
  const sheetStyle = {
    ...(box.measured
      ? { width: sheetWidth(`${laneW}px`), '--pu-timeline-pps': `${pps}px` }
      : { width: sheetWidth(room), '--pu-timeline-pps': `calc((${room} - 2 * var(--pu-timeline-inset)) / ${length})`, '--pu-timeline-at': at(props.time) }),
    // The tempo in seconds, for whatever draws it through the lanes: a beat's length, and the first bar's moment.
    ...(beats ? { '--pu-beats-step': 60 / beats.bpm, '--pu-beats-phase': phaseOf(beats.first, (beats.perBar * 60) / beats.bpm) } : {}),
  } as CSSProperties;
  // The names' width as it is given is written as the timeline is drawn, its first time and on a server too: the lanes
  // begin where they stay. Until the page is measured only the stylesheet knows whether a finger is there, where the names
  // are as wide as it says: they may be made no wider.
  const namesWritten =
    namesGiven === null || box.touch
      ? {}
      : { '--pu-timeline-names': box.measured ? `${clamp(namesGiven, NAMES_LEAST, box.most)}px` : `min(${Math.max(NAMES_LEAST, namesGiven)}px, var(--pu-timeline-names-most))` };
  const glyph = timeGlyph;
  const narrow = box.width < 780;
  const narrower = box.width < 700;
  const zoomWords = lens.zoom <= 1.0001 ? words.fit : `${Math.round(lens.zoom * 100)}%`;
  const tp = sorted.transport?.props;
  // Under a finger the row of tools holds Add a keyframe, Delete and Easing; the keys before and after stand there too
  // only while the head has room (from 780 px). Narrower, they are lines of More, so no target runs into another.
  const stepsInMore = box.touch && narrow && !standing;
  const foldTo = (next: boolean): void => {
    if (latest.current.folded === undefined) setFoldedOwn(next);
    latest.current.onFold?.(next);
  };
  // The head's buttons are kept, with what they do the same functions while the timeline stands: they are drawn again as
  // what they say or whether they can be pressed changes, not at every step and every press in the lanes.
  const acts = useSteady({
    addKey: () => void (focusRow && keyAt(focusRow, live.current.t, true)),
    removeKeys: deleteChosen,
    ease() {
      const first = chosenKeys()[0];
      if (first) openPopover(first.row.id, chosenKeys().filter((k) => k.row.id === first.row.id).map((k) => k.key.id));
    },
    before: () => toKey(-1, focusRow ?? null),
    after: () => toKey(1, focusRow ?? null),
    snap: () => snapTo(!snapping),
    farther: () => lens.zoomBy(1 / ZOOM_STEP),
    nearer: () => lens.zoomBy(ZOOM_STEP),
    fit: () => lens.fit(),
    rate: (to: number) => tp?.onRate?.(to),
    fold: () => foldTo(!folded),
  });
  const canAdd = editable && focusRow !== undefined && rowIndex.get(focusRow)?.kind === 'track';
  const picked = chosenKeys().length > 0;
  const [farthest, nearest] = [lens.zoom <= ZOOM_MIN, lens.zoom >= lens.most];
  const tools = useMemo(
    () =>
      h(
        'div',
        { className: 'pu-timeline__tools' },
        h(
          'div',
          { className: 'pu-timeline__toolrow', role: 'toolbar', 'aria-label': words.timeline },
          h(IconButton, { icon: glyph('add-key'), label: messages.addKeyframe, keys: 'K', disabled: !canAdd, onClick: acts.addKey }),
          h(IconButton, { icon: glyph('delete'), label: words.deleteKeys, keys: '⌫', tone: 'danger', disabled: !editable || !picked, onClick: acts.removeKeys }),
          h(IconButton, { icon: glyph('easing'), label: words.easing, keys: '↵', disabled: !picked, onClick: acts.ease }),
          stepsInMore ? null : h(IconButton, { icon: glyph('key-before'), label: words.previousKey, keys: ',', onClick: acts.before }),
          stepsInMore ? null : h(IconButton, { icon: glyph('key-after'), label: words.nextKey, keys: '.', onClick: acts.after }),
        ),
      ),
    [words, messages, editable, canAdd, picked, stepsInMore, acts],
  );
  const viewTools = useMemo(
    () =>
      h(
        'div',
        { className: 'pu-timeline__view' },
        h(
          'div',
          { className: 'pu-timeline__viewrow' },
          // What snaps are the lanes' keys and bars.
          standing ? null : h(IconButton, { icon: glyph('snap'), label: snapping ? words.snappingOn : words.snappingOff, pressed: snapping, onClick: acts.snap, className: 'pu-timeline__snap' }),
          standing ? null : h('span', { className: 'pu-timeline__divider', 'data-wide': '', 'aria-hidden': true }),
          h(IconButton, { icon: glyph('minus'), label: words.zoomOut, keys: '−', disabled: farthest, onClick: acts.farther, className: 'pu-timeline__zoom' }),
          h(Tooltip, { label: words.fit, keys: '⇧ 1', children: h('button', { type: 'button', className: 'pu-timeline__readout', ...pressKeys, onClick: acts.fit, 'aria-label': `${words.fit}: ${zoomWords}` }, zoomWords) }),
          h(IconButton, { icon: glyph('plus'), label: words.zoomIn, keys: '+', disabled: nearest, onClick: acts.nearer, className: 'pu-timeline__zoom' }),
        ),
      ),
    [words, standing, snapping, farthest, nearest, zoomWords, acts],
  );
  const speed = tp?.onRate ? (tp.rate ?? 1) : null;
  const more = useMemo(() => {
    if (!narrow) return null;
    const items: MenuEntry[] = [
      ...(stepsInMore
        ? [
            { id: 'key-before', label: words.previousKey, keys: ',', onSelect: acts.before },
            { id: 'key-after', label: words.nextKey, keys: '.', onSelect: acts.after },
            { type: 'separator' } as const,
          ]
        : []),
      ...(narrower
        ? [
            ...(standing ? [] : [{ id: 'snap', label: words.snapping, checked: snapping, onSelect: acts.snap }]),
            { id: 'zoom-out', label: words.zoomOut, keys: '−', disabled: farthest, onSelect: acts.farther },
            { id: 'zoom-in', label: words.zoomIn, keys: '+', disabled: nearest, onSelect: acts.nearer },
          ]
        : []),
      { id: 'fit', label: words.fit, keys: '⇧ 1', hint: zoomWords, onSelect: acts.fit },
      ...(speed === null ? [] : [{ id: 'speed', label: words.speed, hint: `${speed}×`, items: [0.25, 0.5, 1, 2].map((r) => ({ id: `rate-${r}`, label: `${r}×`, checked: speed === r, onSelect: () => acts.rate(r) })) }]),
    ];
    return h(Menu, { label: words.more, items, trigger: h(IconButton, { icon: glyph('more'), label: words.more, className: 'pu-timeline__more' }) });
  }, [words, narrow, narrower, stepsInMore, standing, snapping, farthest, nearest, zoomWords, speed, acts]);
  const foldTool = useMemo(
    () => h(IconButton, { icon: glyph(folded ? 'unfold' : 'fold'), label: folded ? words.unfold : words.fold, pressed: folded, onClick: acts.fold, className: 'pu-timeline__fold' }),
    [words, folded, acts],
  );
  const head =
    props.head === false
      ? null
      : h(
          'div',
          { className: 'pu-timeline__head' },
          h('div', { className: 'pu-timeline__start' }, props.head?.start, standing || parted ? null : tools),
          h('div', { className: 'pu-timeline__middle', ...holds }, sorted.transport),
          h(
            'div',
            { className: 'pu-timeline__end' },
            props.head?.end,
            folded ? h('div', { className: 'pu-timeline__strip', ...holds }, props.strip ?? view?.strip ?? h(FoldStrip, {})) : viewTools,
            more,
            foldButton ? h('span', { className: 'pu-timeline__divider', 'aria-hidden': true }) : null,
            foldButton && foldTool,
          ),
        );

  const playheadEl = sorted.playhead;
  /** Gives the place to the part that has asked for it, and takes it back when the lanes go. */
  const placeRef = useMemo(() => asking?.give, [asking]);
  const body = bare
    ? null
    : h(
        'div',
        {
          className: 'pu-timeline__body',
          ref: scroller,
          onPointerMove: (event: ReactPointerEvent<HTMLDivElement>) => {
            pointerRow.current = focusedRow(event.target as Element);
          },
        },
        h(
          'div',
          {
            className: 'pu-timeline__sheet',
            'data-parted': parted || undefined,
            ref: sheet,
            style: sheetStyle,
            // A menu or a popover the timeline opened is drawn at the end of the page, but React carries its events up
            // through the timeline: only events from the timeline's own elements are heard.
            ...ownEvents({ onDoubleClick, onClick }),
            ...holds,
          },
          sorted.ruler
            ? h(
                'div',
                { className: 'pu-timeline__ruler-row' },
                h('div', { className: 'pu-timeline__corner' }, h('span', { className: 'pu-timeline__label' }, label), cornerLength ? h('span', { className: 'pu-timeline__length' }, `${seconds(length)} ${words.secondsShort}`) : null),
                h('div', { className: 'pu-timeline__ruler-lane' }, h(PlaceContext.Provider, { value: 'ruler' }, sorted.ruler, sorted.moments, playheadEl)),
              )
            : null,
          sorted.moments.length ? h('div', { className: 'pu-timeline__under', 'aria-hidden': true }, h(PlaceContext.Provider, { value: 'under' }, sorted.moments)) : null,
          parted
            ? h('div', { key: 'part', className: 'pu-timeline__part', ref: placeRef }, h(PlaceContext.Provider, { value: 'rows' }, sorted.inRows))
            : h(
                'div',
                {
                  key: 'rows',
                  className: 'pu-timeline__rows',
                  role: 'treegrid',
                  'aria-label': label,
                  'aria-rowcount': shown.length,
                  'aria-multiselectable': true,
                  'aria-busy': props.loading || undefined,
                  style: { height: places.top(shown.length) } as CSSProperties,
                },
                drawn,
              ),
          foot
            ? h(
                'div',
                { className: 'pu-timeline__foot', role: 'group', 'aria-label': foot.name },
                h(
                  'div',
                  { className: 'pu-timeline__name', 'aria-hidden': true },
                  h('span', { className: 'pu-timeline__twist', 'data-empty': '' }),
                  foot.icon ? h('span', { className: 'pu-timeline__icon', 'data-pu-kind-hue': 'group' }, foot.icon) : null,
                  h('span', { className: 'pu-timeline__title', 'data-kind': 'bar' }, foot.name),
                ),
                h('div', { className: 'pu-timeline__lane' }, foot.lane),
              )
            : null,
          h(
            'div',
            { className: 'pu-timeline__overlay', 'aria-hidden': true },
            h(PlaceContext.Provider, { value: 'lanes' }, sorted.moments, playheadEl),
            h('span', { ref: guide, className: 'pu-timeline__guide' }),
            h('span', { className: 'pu-timeline__marquee', 'data-pu-marquee': '', hidden: true }),
          ),
        ),
      );

  /** A menu's names, the one that is said and its sheet's title under a finger: a key's menu is named as its key's sheet is
   *  (its track and its time, or how many keys of which track), a bar's and a row's by its row, anything else's as the timeline's. */
  const menuNames = (target: TimelineTarget): MenuNames => {
    const own = fromParts((a) => a.title?.(target));
    if (own !== null) return { label: own, title: own };
    const found = target.on === 'key' ? target.keys.map((id) => keyIndex.get(id)).filter((k) => k !== undefined && k.row.id === target.row) : [];
    const row = 'row' in target ? rowIndex.get(target.row) : undefined;
    const [first] = found;
    if (!first || !row) return menuNamed(messages, row ? namedRow(row, words) : label);
    const title = found.length > 1 ? `${words.keyframes(found.length)} · ${namedRow(row, words)}` : `${namedRow(row, words)} · ${seconds(first.key.t)} ${words.secondsShort}`;
    return { label: title, title };
  };
  // What it was opened on may go (a marker taken out from outside), and leave nothing to say of it: the menu goes then.
  // Asked once the parts have drawn: they answer by what they last drew.
  useBrowserLayoutEffect(() => {
    if (menu && !linesFor(menu.target).length) setMenu(null);
  });
  const menuEl = menu
    ? h(Menu, {
        items: linesFor(menu.target),
        ...menuNames(menu.target),
        open: true,
        anchor: { x: menu.x, y: menu.y, from: menu.from },
        openedBy: menu.how,
        onOpenChange: (open: boolean) => {
          if (!open) setMenu(null);
        },
      })
    : null;
  const popoverEl = useMemo(() => popover && h(KeyPopover, { row: popover.row, keys: popover.keys, open: true, onOpenChange: (open: boolean) => !open && setPopover(null) }), [popover]);

  return givenTo(
    { shared, moment: props.time, beside, lane: laneAndPicks, rows },
    h(
      'div',
      {
        ref: rootRef,
        className: 'pu-timeline',
        role: 'group',
        style: { ...namesWritten, ...(props.resizable && !folded && height !== null ? { height: `${height}px` } : {}) } as CSSProperties,
        'aria-label': label,
        'data-look': look,
        'data-folded': folded || undefined,
        'data-flush': props.flush || undefined,
        'data-loading': props.loading || undefined,
        'data-empty': empty || undefined,
        'data-beats': beats ? '' : undefined,
        'data-pu-timeline': '',
        ...ownEvents({
          onKeyDown,
          onKeyUp,
          onContextMenu: (event: ReactMouseEvent<HTMLDivElement>) => {
            // Where it has no menu, what is round it answers, and never the browser's, but in a field.
            if (!typedFieldAt(event.target as Element)) neverTheBrowsers(event, true);
          },
        }),
        onFocus: noteFocus,
        // Focus leaving the timeline ends a held arrow's nudge as its release would.
        onBlur: (event: { target: EventTarget | null; relatedTarget: EventTarget | null }) => {
          if (!(event.relatedTarget instanceof Node && root.current?.contains(event.relatedTarget))) endNudge();
          noteBlur(event);
        },
      },
      props.resizable && !folded
        ? h('div', {
            className: 'pu-timeline__edge',
            ref: edge,
            role: 'separator',
            tabIndex: 0,
            'aria-orientation': 'horizontal',
            'aria-label': words.height,
            'aria-valuemin': Math.round(cssPx(root.current, '--pu-timeline-height-least', 120)),
            'aria-valuemax': Math.round(cssPx(root.current, '--pu-timeline-height-most', 720)),
            'aria-valuenow': Math.round(box.drawn || height || cssPx(root.current, '--pu-timeline-height', 280)),
            onKeyDown: onHeightKey,
            onDoubleClick: () => {
              const [, , first] = bounds();
              setHeight(props.defaultHeight ?? first);
            },
          })
        : null,
      head,
      bare || !sorted.over.length ? null : h('div', { className: 'pu-timeline__over', ...holds }, sorted.over),
      bare
        ? null
        : h(
            'div',
            { className: 'pu-timeline__frame' },
            body,
            h('div', {
              className: 'pu-timeline__grip',
              ref: grip,
              role: 'separator',
              tabIndex: 0,
              'aria-orientation': 'vertical',
              'aria-label': words.namesWidth,
              'aria-valuemin': NAMES_LEAST,
              'aria-valuemax': Math.round(box.most),
              'aria-valuenow': Math.round(box.names),
              onKeyDown: onNamesKey,
              onDoubleClick: () => setNames(NAMES),
            }),
            h('div', { className: 'pu-timeline__loupe', ref: loupe, hidden: true, 'aria-hidden': true }),
            sorted.moments.length || parted ? h('div', { className: 'pu-timeline__moment', ref: moment, hidden: true, 'aria-hidden': true }) : null,
          ),
      menuEl,
      popoverEl,
      tip && !held && !menu
        ? h(Tooltip, {
            key: tip.id,
            label: tip.label,
            more: tip.more,
            open: true,
            children: h('span', { className: 'pu-timeline__tipat', 'aria-hidden': true, style: { left: `${tip.box.left}px`, top: `${tip.box.top}px`, width: `${tip.box.width}px`, height: `${tip.box.height}px` } as CSSProperties }),
          })
        : null,
      bare || !sorted.ruler ? sorted.moments : null,
      sorted.rest,
      h('div', { ref: probes, className: 'pu-timeline__heights', 'aria-hidden': true }, heightsHere.split('\n').map((height) => h('i', { key: height, style: { height } }))),
    ),
  );
}

/** The Timeline, with its parts as Timeline.Ruler, Timeline.Track, Timeline.Bar, Timeline.Key, Timeline.Playhead, Timeline.Transport, Timeline.KeyPopover and Timeline.FoldStrip. */
export const Timeline: ((props: TimelineProps) => JSX.Element) & TimelineParts = Object.assign(TimelineBase, PARTS);

export { timelineLines };
