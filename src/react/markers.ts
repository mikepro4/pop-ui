'use client';
// Markers and the work area: named moments as flags on the Timeline's ruler, each with a line through its lanes, and
// the span that loops as a band between two grips, with the lanes outside it shaded. Both are the application's data.
// Every change is one gesture and one commit (use-kept.ts), wherever it was made: by a drag, the arrows, a field of the
// popover, a line of a menu, or an act called from outside. What a drag holds to is the one rule's (snap.ts).
//
// The Timeline draws this component in three places at once (PlaceContext). The one on the ruler's row is the owner: it
// answers the hand and the keys; the lines under the rows and the shades over them only draw, from what it tells them.
// While a gesture goes on, every place is written to the page directly: React draws as it starts and as it ends.
import {
  createElement as h,
  Fragment,
  memo,
  useContext,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type FocusEvent as ReactFocusEvent,
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type Ref,
} from 'react';
import { afterDrawing } from './after-drawing.ts';
import { announce } from './announce.ts';
import { sameData } from './commit-hold.ts';
import { focusIsIn, inItsPlace } from './focus.ts';
import { nextGesture } from './gesture.ts';
import { keySteps } from './key-steps.ts';
import { byPointer, guardLift, type LiftGuard } from './lift-guard.ts';
import { MarkerPopover, type MarkerField } from './marker-popover.ts';
import { Flag, flagBox, Lines, Loop, LOOP, place, placeTab, Shades, spotOf, stageOf, type LoopPart, type Piece, type Spot } from './markers-drawn.ts';
import {
  areaIn,
  asideOf,
  changed,
  endOf,
  inPlaceOf,
  madeLong,
  markerOf,
  markersIn,
  momentOf,
  movedArea,
  movedEnd,
  nextName,
  putBack,
  sameArea,
  tabsOf,
  withEnd,
  without,
  type Marker,
  type Tab,
  type WorkArea,
} from './markers-model.ts';
import type { MenuEntry } from './menu.ts';
import { useMomentsWords, type MomentsMessages } from './moments-messages.ts';
import { useBrowserLayoutEffect } from './parts.ts';
import { guardHeldKey, SECOND_MS } from './second-press.ts';
import type { Landing, SnapTarget } from './snap.ts';
import { PlaceContext, useTimeline, type TimelinePull, type TimelineTarget } from './timeline-context.ts';
import { clamp, INSET, seconds } from './timeline-math.ts';
import { at } from './timeline-rows.ts';
import type { Commit, GestureKind } from './types.ts';
import { keepTyped } from './typing.ts';
import { createPointerDrag, useLatest, type DragEngineOptions } from './use-pointer-drag.ts';
import { useKept } from './use-kept.ts';

export type { Marker, WorkArea } from './markers-model.ts';

/**
 * What an application calls for keys or buttons of its own (POP UI binds no key on the page: M, B and N are heard inside
 * the Timeline only; bind them with `useKeys` to have them anywhere: what the Timeline has heard is not heard again).
 * Each is one commit, and does nothing without the commit it needs. `t` is left out for the playhead.
 *
 * While the Timeline draws no lane (it is folded, or a view stands in the rows' place) nothing of the markers is seen:
 * their keys are the page's, the menu has none of their lines, and what is asked for here is done all the same.
 */
export type MarkersActs = {
  /** Adds a marker, chooses it and opens its popover at its name. While it plays (the `playing` of the Timeline's clock,
   *  or of the Transport in it) nothing opens: who sets markers to the beat would type the next M into the name. */
  add(t?: number): void;
  /** Opens a marker's popover, at one of its fields. */
  edit(id: string, field?: MarkerField): void;
  remove(id: string): void;
  /** The span that loops begins here, or ends here; the other end stays (that of the whole length, when there is none). */
  loopFrom(t?: number): void;
  loopTo(t?: number): void;
  clearLoop(): void;
};

export type MarkersProps = {
  markers: readonly Marker[];
  onMarkersInput?(markers: readonly Marker[], gesture: string): void;
  /** Given: markers can be added, moved, named, coloured and deleted. Left out: they are drawn and held to only. */
  onMarkersCommit?(c: Commit<readonly Marker[]>): void;
  onMarkersCancel?(from: readonly Marker[], gesture: string): void;
  /** The span that plays and loops; null or left out: the whole length. Playing it is your player's (createClock's `setRange`). */
  workArea?: WorkArea | null;
  onWorkAreaInput?(area: WorkArea | null, gesture: string): void;
  /** Given: its grips drag, and its ends can be set at the playhead and cleared. */
  onWorkAreaCommit?(c: Commit<WorkArea | null>): void;
  onWorkAreaCancel?(from: WorkArea | null, gesture: string): void;
  /** Ids for new markers. Default crypto.randomUUID. */
  newId?(): string;
  /** What is dragged, the scrubbed playhead too, holds to the markers and to the span's ends within 6 px. Default true. */
  snap?: boolean;
  /** Its acts, for keys and buttons outside the Timeline. */
  ref?: Ref<MarkersActs>;
};

const freshId = (): string => {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  return c?.randomUUID ? c.randomUUID() : `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
};

// ------------------------------------------------------------------------------------------------------ the owner

/** A press, until it is let go: what it is on, and what a tap there does. */
type Press = {
  spot: Spot;
  /** What a drag of it takes: under a finger only what is chosen, or a grip of the span; null: it scrubs. */
  takes: Spot | null;
  event: PointerEvent;
  touch: boolean;
  /** Under the ruler, over an empty lane: a finger reaches a flag from there, as a target is taller than the ruler. */
  lane: boolean;
  /** It was chosen before this press. */
  was: boolean;
  /** The second of a double press. */
  twice: boolean;
};

/** A piece taken in hand, by a drag or by the arrows. It is told by one moment: a flag's, an end's own, the span's start. */
type Taken = {
  spot: Spot;
  /** Where it stood, and (of something long that goes whole) where its other end did. */
  from: number;
  to: number;
  /** How far it may go. */
  most: number;
  /** Brings it to a moment. False: this gesture is over, and nothing more of it is heard. */
  put(t: number, gesture: string): boolean;
  /** Where it stands now, and its other end. */
  at(): { from: number; to: number };
  /** What it is now: an end of the span taken past the other end has become that one. */
  now(): Spot;
  end(): void;
  back(gesture: string): void;
};

/** What the root's `data-dragging` says of a piece. */
const DRAGGED: Record<Piece, string> = { flag: 'marker', end: 'marker', from: 'work-start', to: 'work-end', area: 'work' };
/** How large a finger's target is over each piece, in pixels, however small it is drawn: across, and down from the ruler's top. */
const FINGER = 44;
/** How near its first the second press of a double press lands, in pixels: a mouse's, a finger's. */
const TWICE = { mouse: 4, touch: 24 };
/** How far a finger wavers that means one place, in pixels. */
const WAVERS = 8;
/** What the span is called among the ids that a drag holds to. */
const SPAN = 'work-area';
/** The room between the playhead's flag and a name that stands clear of it, in pixels. */
const CLEAR = 2;
/** The longest a popover waits for the marker it was opened for, from a store that applies its commit late (ms). */
const WAIT_MOST = 1000;

function Owner(props: MarkersProps): JSX.Element | null {
  const tl = useTimeline()!;
  const words = useMomentsWords();
  const onRuler = useContext(PlaceContext) === 'ruler';
  const { fps, length, bus } = tl;
  const editable = Boolean(props.onMarkersCommit);
  const loopable = Boolean(props.onWorkAreaCommit);
  const can = (spot: Spot): boolean => (spot.id === null ? loopable : editable);
  const home = useRef<HTMLDivElement | null>(null);
  // In the first layout effects the Timeline has no root yet: it is found from the flags.
  const root = (): HTMLElement | null => tl.root() ?? home.current?.closest<HTMLElement>('.pu-timeline') ?? null;
  const view = (): Window | null | undefined => root()?.ownerDocument.defaultView;
  /** What is chosen: a marker, or the span (null). */
  const [chosen, setChosen] = useState<{ id: string | null } | null>(null);
  /** What the pointer drags. */
  const [held, setHeld] = useState<Spot | null>(null);
  /** The marker whose popover is open, at which field; and whether that field was asked for, not come to by itself. */
  const [open, setOpen] = useState<{ id: string; field: MarkerField; asked: boolean } | null>(null);
  /** The flag that ⇥ comes to. */
  const [stop, setStop] = useState<string | null>(null);
  const choose = (id: string | null): void => {
    handed.current = null;
    setChosen((was) => (was && was.id === id ? was : { id }));
    if (id !== null) setStop(id);
  };

  // --------------------------------------------------------------------------------------- the list and the span
  /** The marker a commit is about: it is not said to stand on itself. */
  const quiet = useRef<string | null>(null);
  /** A commit said aloud, with the moment it came to, or with whatever else of the marker it changed. */
  const aloud = ({ label, value, from }: Commit<readonly Marker[]>, id: string): void => {
    const now = markerOf(value, id);
    const was = markerOf(from, id);
    const what = !now ? was?.name : now.t !== was?.t ? undefined : now.name !== was.name ? now.name : String(now.hue) !== String(was.hue) ? (now.hue ? words.hues[now.hue] : words.noHue) : now.long && words.markerLong(seconds(now.long));
    if (what) return announce(`${label}, ${what}`, root()?.ownerDocument);
    quiet.current = id;
    tl.say(label, now?.t ?? 0);
    quiet.current = null;
  };
  const list = useKept<readonly Marker[]>({
    given: props.markers,
    onInput: props.onMarkersInput,
    onCommit(commit, id) {
      if (!props.onMarkersCommit) return false;
      const answer: unknown = props.onMarkersCommit(commit);
      if (answer !== false) aloud(commit, id);
      return answer;
    },
    onCancel: props.onMarkersCancel,
    same: (a, b, id) => sameData(markerOf(a, id), markerOf(b, id)),
    has: (markers, id) => markerOf(markers, id) !== undefined,
    back: putBack,
    ended(id, gesture) {
      drawMarker(markerOf(list.drawn, id));
      ended(gesture);
    },
    view,
  });
  const loop = useKept<WorkArea | null>({
    given: props.workArea ?? null,
    onInput: props.onWorkAreaInput,
    onCommit(commit) {
      if (!props.onWorkAreaCommit) return false;
      const answer: unknown = props.onWorkAreaCommit(commit);
      const { value, label } = commit;
      if (answer !== false) announce(value ? words.loops(seconds(value.from), seconds(value.to)) : label, root()?.ownerDocument);
      return answer;
    },
    onCancel: props.onWorkAreaCancel,
    same: sameArea,
    has: (span) => span !== null,
    back: (_now, before) => before,
    ended(_of, gesture) {
      drawLoop(area);
      ended(gesture);
    },
    view,
  });
  const shown = useMemo(() => markersIn(list.drawn, length), [list.drawn, length]);
  const order = useMemo(() => shown.map((m) => m.id), [shown]);
  const area = areaIn(loop.drawn, length);
  const isThere = (id: string | null): boolean => (id === null ? area !== null : order.includes(id));
  const edit = (id: string, to: (marker: Marker) => Marker) => (now: readonly Marker[]): readonly Marker[] => {
    const marker = markerOf(now, id);
    return marker ? changed(now, to(marker)) : now;
  };
  /** The moments that hold what is dragged: each marker, both ends of a long one, both ends of the span. */
  const holds = useMemo(() => {
    const targets: SnapTarget[] = [];
    for (const m of shown) for (const t of m.long ? [m.t, endOf(m)] : [m.t]) if (t <= length) targets.push({ kind: 'marker', t, id: `marker:${m.id}` });
    if (area) targets.push({ kind: 'work-area', t: area.from, id: SPAN }, { kind: 'work-area', t: area.to, id: SPAN });
    return targets;
  }, [shown, length, area?.from, area?.to]);

  // ---------------------------------------------------------------------------------- what they are changed by
  const add = (t: number, kind: GestureKind): void => {
    const id = (props.newId ?? freshId)();
    const marker: Marker = { id, t: momentOf(t, fps, length), name: nextName(list.now(), words.markerNamed) };
    if (!list.commit((now) => [...now, marker], { gesture: nextGesture(kind), label: words.addMarker, of: id })) return;
    // As it plays the next M comes with the next beat, and would be typed into a name: only a line of a menu opens it.
    if (tl.playing() && kind !== 'menu') choose(id);
    else openAt(id);
  };
  const remove = (id: string, kind: GestureKind): void => void list.commit((now) => without(now, id), { gesture: nextGesture(kind), label: words.deleteMarker, of: id });
  /** Chooses a marker and opens its popover; with no ruler there is no flag for it to stand beside, and none is drawn. */
  const openAt = (id: string, field?: MarkerField): void => {
    if (!editable) return;
    choose(id);
    setOpen({ id, field: field ?? 'name', asked: field !== undefined });
  };
  const setLoop = (end: 'from' | 'to', t: number, kind: GestureKind): void => {
    const label = end === 'from' ? words.loopFromHere : words.loopToHere;
    if (loopable) loop.commit((now) => withEnd(areaIn(now, length) ?? { from: 0, to: length }, end, t, fps, length, 'moved'), { gesture: nextGesture(kind), label, of: SPAN });
  };
  const clearLoop = (kind: GestureKind): void => {
    if (loopable) loop.commit(() => null, { gesture: nextGesture(kind), label: words.clearLoop, of: SPAN });
  };

  // ---------------------------------------------------------------------------------- drawn outside React, in hand
  const drawMarker = (marker: Marker | undefined): void => {
    for (const el of root()?.querySelectorAll<HTMLElement>('[data-pu-marker]') ?? []) {
      if (!marker || el.getAttribute('data-pu-marker') !== marker.id) continue;
      place(el, flagBox(marker));
      const name = el.querySelector('.pu-markers__name');
      if (!name) continue;
      el.toggleAttribute('data-long', endOf(marker) > marker.t);
      if (name.textContent !== marker.name) name.textContent = marker.name;
    }
  };
  const drawLoop = (to: WorkArea | null): void => {
    if (to) for (const el of root()?.querySelectorAll<HTMLElement>('[data-pu-loop]') ?? []) place(el, LOOP[el.getAttribute('data-pu-loop') as LoopPart](to));
  };
  /** What a gesture has reached, in every place: as it moves, and after anything else has been drawn meanwhile. */
  const drawHand = (): void => {
    const marker = list.hand();
    if (marker) drawMarker(markerOf(marker.value, marker.of));
    const span = loop.hand();
    if (span) drawLoop(areaIn(span.value, length));
  };
  /** The scale the lanes are drawn at: a pinch goes ahead of React. */
  const scale = useRef({ react: tl.pps, live: tl.pps });
  const flags = (): HTMLElement[] => [...(home.current?.querySelectorAll<HTMLElement>('.pu-markers__flag') ?? [])];
  /** How the tabs share the ruler. The one the pointer drags lies over the others, which stand as they would without it. */
  const tabsAt = (pps: number): Map<string, Tab> => {
    const hand = held?.id;
    const rest = shown.filter((m) => m.id !== hand);
    const tabs = new Map(tabsOf(rest, pps, length).map((tab, i) => [rest[i]!.id, tab]));
    const lifted = markerOf(list.hand()?.value ?? shown, hand ?? '');
    if (lifted) tabs.set(lifted.id, tabsOf([lifted], pps, length)[0]!);
    return tabs;
  };
  /** Whether tabs were laid outside React: they are laid by hand again, once, after it has drawn. */
  const strayed = useRef(false);
  const lay = (pps: number, only?: string): void => {
    strayed.current = true;
    const tabs = tabsAt(pps);
    for (const el of flags()) {
      const id = el.getAttribute('data-pu-marker')!;
      const tab = tabs.get(id);
      if (tab && (only === undefined || only === id)) placeTab(el, tab);
    }
  };
  /** The tabs that stand clear of the playhead's flag, each with how it stands else, how far aside it is, and whether it
   *  is a nub there. */
  const clear = useRef<{ el: HTMLElement; tab: Tab; aside: string; nub: boolean }[]>([]);
  /**
   * While the playhead rests on a marker its own flag, which nothing covers, lies over the start of the name: that tab
   * then stands beside it. It goes back against its line as the playhead leaves, or as the marker is moved. This and the
   * two after it read, and give back what is to be written.
   */
  const standClear = (now: number): (() => void) | undefined => {
    const was = clear.current;
    const next: typeof was = [];
    const flag = root()?.querySelector<HTMLElement>('.pu-timeline__flag');
    const half = now === tl.timeAtRest() && flag ? flag.offsetWidth / 2 : 0;
    const pps = scale.current.live;
    const under = shown.filter((m) => Math.abs(now - m.t) * pps < half);
    const tabs = under.length ? tabsAt(pps) : null;
    const moving = pulling.current?.taken.spot.id ?? (steps.live() ? stepping.current?.spot.id : null);
    for (const m of under) {
      const el = pieceOf({ piece: 'flag', id: m.id })?.parentElement;
      const tab = tabs!.get(m.id);
      if (!el || !tab || m.id === moving) continue;
      const aside = half + CLEAR + (now - m.t) * pps * (tab.before ? -1 : 1);
      const stands = asideOf(tab, aside, pps);
      if (stands) next.push({ el, tab, aside: `${aside}px`, nub: stands.nub });
    }
    clear.current = next;
    const stays = next.length === was.length && next.every(({ el, aside, nub }, i) => el === was[i]!.el && el.style.getPropertyValue('--pu-markers-aside') === aside && el.hasAttribute('data-nub') === nub);
    if (stays) return undefined;
    return () => {
      for (const { el, tab } of was) {
        el.style.removeProperty('--pu-markers-aside');
        el.toggleAttribute('data-nub', tab.nub);
      }
      for (const { el, aside, nub } of next) {
        el.style.setProperty('--pu-markers-aside', aside);
        el.toggleAttribute('data-nub', nub);
      }
    };
  };

  /** A number of the ruler, a second's or a bar's, that a name or a grip lies over is not drawn: what showed beside them
   *  would read as another. (A text's box is a little taller than its figures, at the top and at the foot.) */
  const veil = (): (() => void) | undefined => {
    const lane = home.current?.parentElement;
    if (!lane) return undefined;
    const over = [...home.current!.querySelectorAll('[data-pu-moment]:not([data-pu-moment="area"])')].map((el) => el.getBoundingClientRect()).filter((box) => box.width > 0);
    const text = lane.ownerDocument.createRange();
    const numbers = [...lane.querySelectorAll('.pu-timeline__count, .pu-timeline__measure')].map((el) => {
      text.selectNodeContents(el);
      const box = text.getBoundingClientRect();
      return { el, covered: over.some((by) => by.left < box.right && by.right > box.left && by.bottom > box.top + 2.5 && by.top < box.bottom - 2.5) };
    });
    return () => {
      for (const { el, covered } of numbers) el.toggleAttribute('data-covered', covered);
    };
  };

  const stand = (now: number): (() => void) | undefined => {
    const aside = standClear(now);
    // What the names cover is read of the tabs as they stand then.
    return aside
      ? () => {
          aside();
          veil()?.();
        }
      : veil();
  };
  /** When all that is being drawn stands: every tab and number as they are to be then, in one reading. */
  const standThen = (): void => afterDrawing(home, () => latest.current.stand(bus.now()));

  // -------------------------------------------------------------------------------------- a piece taken in hand
  const take = ({ piece, id }: Spot): Taken | null => {
    if (id !== null) {
      const began = markerOf(list.now(), id);
      if (!began) return null;
      const far = endOf(began);
      const end = piece === 'end';
      const doing = { label: end ? words.lengthenMarker : words.moveMarker, of: id };
      const to = (t: number) => edit(id, (m) => (end ? madeLong(m, momentOf(t, fps, length) - m.t) : { ...m, t: momentOf(t, fps, length) }));
      return {
        spot: { piece, id },
        from: end ? far : began.t,
        to: far,
        // One that goes whole keeps its end inside the length, unless it stood out of it already.
        most: end ? length : Math.max(began.t, length - (far - began.t)),
        put: (t, gesture) => list.input(to(t), { gesture, ...doing }),
        at() {
          const now = markerOf(list.hand()?.value ?? list.now(), id) ?? began;
          return { from: end ? endOf(now) : now.t, to: endOf(now) };
        },
        now: () => ({ piece, id }),
        end: () => list.finish(),
        back: (gesture) => list.cancel(gesture),
      };
    }
    const began = areaIn(loop.now(), length);
    if (!began) return null;
    const end = piece === 'from' || piece === 'to' ? piece : null;
    const doing = { label: end === null ? words.moveLoop : end === 'from' ? words.loopStart : words.loopEnd, of: SPAN };
    const hand = (): WorkArea => loop.hand()?.value ?? began;
    return {
      spot: { piece, id },
      from: end === null ? began.from : began[end],
      to: end === null ? began.to : began[end],
      most: end === null ? length - (began.to - began.from) : length,
      put: (t, gesture) => loop.input(() => (end === null ? movedArea(began, t - began.from, fps, length) : withEnd(began, end, t, fps, length)), { gesture, ...doing }),
      at() {
        const now = hand();
        const t = end && now[movedEnd(began, end, now)];
        return t === null ? now : { from: t, to: t };
      },
      now: () => ({ piece: end === null ? piece : movedEnd(began, end, hand()), id }),
      end: () => loop.finish(),
      back: (gesture) => loop.cancel(gesture),
    };
  };

  // --------------------------------------------------------------------------------------------- the keyboard's place
  const pieceOf = ({ piece, id }: Spot): HTMLElement | null => [...(home.current?.querySelectorAll<HTMLElement>(`[data-pu-moment="${piece}"]`) ?? [])].find((el) => spotOf(el)!.id === id) ?? null;
  /** Gives a piece the keyboard: with no ring round it where a hand did, which a browser draws all the same when nothing
   *  on the page had the focus before. */
  const focusOn = (spot: Spot, byHand = false, scroll = false): void => {
    pieceOf(spot)?.focus({ preventScroll: !scroll, ...(byHand && { focusVisible: false }) } as FocusOptions);
  };
  /** The piece that has, or last had, the keyboard; the flags as they stood while it was there; whether it is on it still. */
  const memory = useRef<{ spot: Spot; order: readonly string[]; on: boolean } | null>(null);
  /** The pieces that went with the keyboard on them, the last one last, and the flag that has it in their place: until a
   *  person goes on to another, or chooses one. */
  const handed = useRef<{ from: readonly Spot[]; to: Element } | null>(null);
  /** What has the keyboard in the place of a piece that has gone: of an end its flag, of a flag the next, else the one
   *  before it, and with none left the ruler. */
  const inPlace = (): HTMLElement | null => {
    const was = memory.current;
    if (!was) return null;
    const { spot, order: stood } = was;
    const next = spot.id === null ? undefined : isThere(spot.id) ? spot.id : inPlaceOf(spot.id, stood, isThere);
    const flag = next === undefined ? null : pieceOf({ piece: 'flag', id: next });
    if (flag) handed.current = { from: [...(handed.current?.from ?? []), spot], to: flag };
    return flag ?? root()?.querySelector<HTMLElement>('.pu-timeline__ruler') ?? null;
  };
  /**
   * After each drawing. A piece has gone with the keyboard on it, whoever took it away: the one in its place has it. One
   * that went so has come back (an undo): it has it again, so that what is drawn as chosen is what the keys are of.
   */
  const regain = (): void => {
    const was = memory.current;
    const doc = root()?.ownerDocument;
    if (!was || !doc) return;
    if (was.spot.id !== null && order.includes(was.spot.id)) was.order = order;
    const gone = handed.current;
    if (gone && doc.activeElement === gone.to && !steps.live()) {
      const back = gone.from.findIndex((spot) => pieceOf(spot) !== null);
      if (back < 0) return;
      const to = pieceOf(gone.from[back]!)!;
      handed.current = { from: gone.from.slice(0, back), to };
      to.focus({ preventScroll: true });
    } else if (was.on && !pieceOf(was.spot) && focusIsIn(doc, null)) {
      // Handed on once: the ruler may be left since for nothing at all.
      was.on = false;
      inPlace()?.focus({ preventScroll: true });
    }
  };

  // -------------------------------------------------------------------------------------------------- the pointer
  const pressed = useRef<Press | null>(null);
  const pulling = useRef<{ taken: Taken; pull: TimelinePull; gesture: string } | null>(null);
  const tapped = useRef<{ id: string; x: number; y: number; time: number } | null>(null);
  /** The piece that the last tap was of, and brought the playhead to; and where the finger was, by that piece's moment. */
  const brought = useRef<{ spot: Spot; at: readonly [number, number] | null } | null>(null);
  const lift = useRef<LiftGuard | null>(null);

  /** The drag is over: its guide, its tag and its marks go. */
  const drop = (): Taken | undefined => {
    const p = pulling.current;
    pulling.current = null;
    pressed.current = null;
    if (!p) return undefined;
    p.pull.end();
    root()?.removeAttribute('data-dragging');
    setHeld(null);
    return p.taken;
  };
  /** A gesture has ended: when it was not by its release (another command took its place), the drag ends with it. */
  const ended = (gesture: string): void => {
    if (pulling.current?.gesture === gesture) drag.cancel();
  };
  /** Where a press is: how far from a moment along the ruler, and from the ruler's top, in pixels. */
  const placeBy = (event: PointerEvent, t: number): readonly [number, number] => {
    const { left, top } = home.current!.getBoundingClientRect();
    return [event.clientX - left - INSET - t * scale.current.live, event.clientY - top];
  };
  /**
   * A press let go where it was made, or a press by the keys: it is chosen and the playhead goes to it, on the span to
   * where the pointer is. A press of what `opens` opens the popover instead.
   */
  const tap = (spot: Spot, opens: boolean, by?: PointerEvent): void => {
    const t = take(spot)?.from ?? bus.now();
    choose(spot.id);
    focusOn(spot, by !== undefined);
    brought.current = { spot, at: by ? placeBy(by, t) : null };
    if (opens && editable && spot.id !== null) openAt(spot.id);
    else if (by && spot.piece === 'area') tl.goTo(clamp(placeBy(by, 0)[0] / scale.current.live, 0, length), 'scrub');
    else tl.goTo(t, 'jump');
  };
  const options: DragEngineOptions = {
    // The box the drag is measured in takes no press of its own, and leaves the lanes under it to the browser's scroll:
    // a finger's drag that begins there is kept from it as it first moves.
    touchAction: 'auto',
    // What it does not take is the playhead's on the ruler, and over the lanes the browser's scroll. A finger takes
    // hold of nothing by going up or down: from a piece, as from a lane, that scrolls the rows.
    accept(at) {
      const press = pressed.current;
      if (!press) return false;
      const along = !press.touch || Math.abs(at.dx) >= Math.abs(at.dy);
      if (along && press.takes && take(press.takes)) return true;
      if (!press.lane && (along || !spotOf(press.event.target as Element))) tl.scrub(press.event);
      return false;
    },
    onStart(at) {
      const el = home.current;
      const spot = pressed.current?.takes;
      // What was typed has been kept since: it is taken as it now stands, if it is still there.
      const taken = spot && take(spot);
      if (!el || !spot || !taken) return false;
      steps.settle();
      pulling.current = { taken, gesture: at.gesture, pull: tl.pull(spot.id === null ? 'work-area' : 'marker', new Set([spot.id === null ? SPAN : `marker:${spot.id}`]), el) };
      root()?.setAttribute('data-dragging', DRAGGED[spot.piece]);
      setHeld(spot);
      return undefined;
    },
    onMove(at) {
      if (!pulling.current) return;
      const { taken, pull } = pulling.current;
      const by = pull.by(at);
      // Something long that goes whole is held by either of its ends: by the one that is nearer to what holds it.
      const [a, b] = [taken.from + by, taken.to + by];
      const first = pull.land(a, at);
      const last = a === b ? first : pull.land(b, at);
      const off = (landing: Landing, t: number): number => (landing.guide === null ? Infinity : Math.abs(landing.t - t));
      const byLast = off(last, b) < off(first, a);
      const landing = byLast ? last : first;
      const to = byLast ? landing.t - (taken.to - taken.from) : landing.t;
      if (!taken.put(clamp(to, 0, taken.most), at.gesture)) return;
      drawHand();
      const now = taken.at();
      const spot = taken.now();
      // Kept from it by a limit (a frame, the length's end), it is not shown to be held.
      const holds = landing.guide !== null && Math.abs((byLast ? now.to : now.from) - landing.guide) * fps < 0.51;
      pull.show(now.from, holds ? landing : { ...landing, guide: null }, at);
      root()?.setAttribute('data-dragging', DRAGGED[spot.piece]);
      if (spot.id !== null) lay(scale.current.live, spot.id);
      veil()?.();
    },
    onEnd(_at, moved) {
      const press = pressed.current;
      if (moved) {
        const taken = drop();
        const spot = taken?.now();
        taken?.end();
        if (spot) focusOn(spot, true);
        return;
      }
      pressed.current = null;
      if (!press) return;
      const { spot, event, touch, twice } = press;
      // A tap acts as it lifts: what is typed is kept first.
      keepTyped(event.target as Element);
      const flag = spot.piece === 'flag' ? spot.id : null;
      const opens = flag !== null && editable && (touch ? press.was : twice);
      tapped.current = flag !== null && !opens ? { id: flag, x: event.clientX, y: event.clientY, time: event.timeStamp } : null;
      tap(spot, opens, event);
      const win = view();
      if (!touch || !win) return;
      // The mouse events made of the tap are still to come, and would take the focus: from the flag (the playhead's may
      // be over it by now), or out of the sheet, and close it.
      lift.current?.off();
      lift.current = guardLift(win, opens ? { inside: () => [...win.document.querySelectorAll('.pu-sheet')].pop() ?? null } : { regain: () => focusOn(spot, true) });
    },
    onCancel(gesture) {
      drop()?.back(gesture);
    },
    onLapse() {
      pressed.current = null;
    },
  };
  /** How far under the ruler a press is, in pixels. */
  const under = (event: PointerEvent): number => event.clientY - (home.current?.getBoundingClientRect().bottom ?? 0);
  /**
   * What a mouse means beside them all: the nearest, as far as the scope asks of a target. A name is reached from the
   * ruler's top, a grip from its foot.
   */
  const beside = (event: PointerEvent): Spot | null => {
    const el = home.current;
    if (!el || !(event.target as Element).closest('.pu-timeline__ruler-lane') || (event.target as Element).closest('.pu-timeline__flag')) return null;
    const far = Number.parseFloat(getComputedStyle(el).getPropertyValue('--pu-target')) || 0;
    const { top, bottom } = el.getBoundingClientRect();
    let [found, least]: [Spot | null, number] = [null, Infinity];
    for (const piece of el.querySelectorAll('[data-pu-moment]:not([data-pu-moment="area"])')) {
      const spot = spotOf(piece)!;
      const { left, width } = piece.getBoundingClientRect();
      const off = Math.abs(event.clientX - (left + width / 2));
      const down = spot.piece === 'flag' ? event.clientY - top : bottom - event.clientY;
      if (!width || down > far || off > Math.max(width, far) / 2 || off - width / 2 >= least) continue;
      [found, least] = [spot, off - width / 2];
    }
    return found;
  };
  /** Whether a finger's drag moves it: a grip of the span, and of anything else only what is chosen, as in the lanes. */
  const moves = ({ piece, id }: Spot): boolean => (id === null && piece !== 'area') || chosen?.id === id;
  /**
   * What a finger means: of the pieces within its reach, the one that is seen under it, else the nearest along time. The
   * playhead's own flag counts with them, and where it is that one the press is the ruler's. (The targets of near flags
   * overlap, and a press would go to the one drawn last.) A drag takes the nearest of those it can move, so a grip under a
   * name is not out of reach. Under the ruler a finger reaches them over an empty lane only. (Where it is says whether it
   * is under it: a browser may give the press to a flag near it.)
   *
   * A tap brings the playhead under the finger, and a name steps aside for it. What the tap was of is still what the finger
   * is on: while the playhead stands there its flag is that piece's, and so is the place of the tap, whatever has come to
   * it. The foot of a chosen span is not under the playhead's flag.
   */
  const reached = (event: PointerEvent): { spot: Spot; takes: Spot | null; lane: boolean } | null => {
    const el = home.current;
    const target = event.target as Element;
    if (!el || under(event) > Math.max(0, FINGER - el.getBoundingClientRect().height)) return null;
    if (!target.closest('.pu-timeline__ruler-lane') && (!target.closest('[data-pu-lane]') || target.closest('[data-pu-key], [data-pu-bar], button'))) return null;
    // `on`: whether the finger is on it, and how high it is drawn: the playhead's flag over the names, and they over the
    // grips, which stand at the ruler's foot.
    const near: { spot: Spot | null; on: number; away: number; off: number }[] = [];
    const weigh = (piece: Element, spot: Spot | null, drawn: number): void => {
      const box = piece.getBoundingClientRect();
      const off = Math.abs(event.clientX - (box.left + box.width / 2));
      const away = Math.max(0, off - box.width / 2);
      if (box.width && off <= Math.max(box.width, spot ? FINGER : 0) / 2) near.push({ spot, on: away === 0 && event.clientY < box.bottom ? drawn : 0, away, off });
    };
    let foot: Spot | null = null;
    for (const piece of el.querySelectorAll('[data-pu-moment]')) {
      const spot = spotOf(piece)!;
      if (spot.piece !== 'area') weigh(piece, spot, spot.piece === 'flag' ? 2 : 1);
      // The span whole goes by its foot, as it does under a mouse: the rest of the band is the ruler's.
      else if (piece.contains(target)) foot = spot;
    }
    const playhead = root()?.querySelector('.pu-timeline__flag');
    const last = brought.current;
    const t = last ? take(last.spot)?.from : undefined;
    const beneath = last && t !== undefined && Math.abs(bus.now() - t) * fps < 0.5 ? last.spot : null;
    if (playhead && !(foot && moves(foot))) weigh(playhead, beneath, 3);
    near.sort((a, b) => b.on - a.on || a.away - b.away || a.off - b.off);
    if (foot) near.push({ spot: foot, on: 1, away: 0, off: 0 });
    if (beneath && last!.at) {
      const [x, y] = placeBy(event, t!);
      if (Math.hypot(x - last!.at[0], y - last!.at[1]) <= WAVERS) near.unshift({ spot: beneath, on: 3, away: 0, off: 0 });
    }
    const spot = near[0]?.spot;
    return spot ? { spot, takes: near.find((n) => n.spot && can(n.spot) && moves(n.spot))?.spot ?? null, lane: under(event) > 0 } : null;
  };
  const press = (event: PointerEvent): boolean => {
    const last = tapped.current;
    pressed.current = null;
    tapped.current = null;
    // A second finger is the view's.
    if (event.isPrimary === false || !home.current) return false;
    const target = event.target as Element;
    const touch = event.pointerType === 'touch';
    const lane = touch && under(event) > 0;
    const whole = (spot: Spot | null) => spot && { spot, takes: can(spot) ? spot : null, lane };
    let found = touch ? reached(event) : whole(spotOf(target) ?? beside(event));
    const again = event.button === 0 && last !== null && isThere(last.id) && event.timeStamp - last.time <= SECOND_MS && Math.hypot(event.clientX - last.x, event.clientY - last.y) <= TWICE[touch ? 'touch' : 'mouse'];
    // The playhead has come to the flag with the first press, and its own flag may be what the second one lands on.
    const twice = again && (!touch || !found);
    if (twice) found = whole({ piece: 'flag', id: last.id });
    if (!found) {
      if (event.button === 0 && !lane) setChosen(null);
      return false;
    }
    const { spot } = found;
    // Another button opens its menu.
    if (event.button !== 0) {
      if (can(spot)) choose(spot.id);
      return true;
    }
    pressed.current = { ...found, event, touch, was: chosen?.id === spot.id, twice };
    if (!touch) choose(spot.id);
    drag.press(event, home.current);
    return true;
  };

  // ----------------------------------------------------------------------------------------------------- the keys
  const stepping = useRef<Taken | null>(null);
  /** An arrow on a piece: one gesture from its press to its release, whatever repeats between. */
  const step = (spot: Spot, key: string, by: number, repeat: boolean): void => {
    const live = steps.live();
    const taken = live ? stepping.current : take(spot);
    if (!taken) return;
    const next = (now: number): number => momentOf(clamp(now + by, 0, taken.most), fps, length);
    // At the end of its way nothing begins.
    if (!live && next(taken.from) === taken.from) return;
    stepping.current = taken;
    steps.step(key, taken.from, next, repeat);
  };
  const onKey = (event: ReactKeyboardEvent<HTMLElement>, is: (keys: string) => boolean): boolean => {
    const { key, repeat } = event;
    const spot = spotOf(event.target as Element);
    /** A key that does one thing: once a press, however long it is held, and after what the arrows have in hand. */
    const once = (act: () => void): boolean => {
      if (!repeat) {
        guardHeldKey(event.nativeEvent);
        steps.settle();
        act();
      }
      return true;
    };
    if (editable && is('M')) return once(() => add(bus.now(), 'key'));
    if (loopable && is('B')) return once(() => setLoop('from', bus.now(), 'key'));
    if (loopable && is('N')) return once(() => setLoop('to', bus.now(), 'key'));
    // A chosen marker answers from anywhere in the timeline, unless keys are chosen too (an id may outlive its key):
    // then the one with the keyboard.
    const mine = spot !== null || (chosen !== null && isThere(chosen.id) && !tl.keyChosen());
    if (mine && (is('Backspace') || is('Delete'))) {
      const id = spot ? spot.id : chosen!.id;
      return id === null ? spot !== null : once(() => remove(id, 'key'));
    }
    if (mine && is('Escape')) {
      const taken = steps.cancel();
      if (!taken) setChosen(null);
      return taken || chosen !== null;
    }
    if (!spot || event.metaKey || event.ctrlKey || event.altKey) return false;
    if (key === 'Enter') return once(() => tap(spot, true));
    if (key === ' ') return once(() => tap(spot, chosen?.id === spot.id));
    const flag = spot.piece === 'flag';
    if (flag && (key === 'ArrowUp' || key === 'ArrowDown')) {
      const id = order[order.indexOf(spot.id!) + (key === 'ArrowUp' ? -1 : 1)];
      if (id !== undefined) focusOn({ piece: 'flag', id }, false, true);
      return true;
    }
    const frames = (event.shiftKey ? 10 : 1) / fps;
    const by: Record<string, number> = { ArrowLeft: -frames, ArrowRight: frames, ...(flag ? {} : { ArrowDown: -frames, ArrowUp: frames, PageUp: -1, PageDown: 1, Home: -length, End: length }) };
    if (by[key] === undefined || !can(spot)) return false;
    step(spot, key, by[key], repeat);
    return true;
  };

  // ----------------------------------------------------------------------------------------------------- the menus
  const lines = (target: TimelineTarget): MenuEntry[] => {
    if (target.on === 'marker') {
      const id = target.marker;
      if (!isThere(id)) return [];
      return [
        { id: 'rename-marker', label: words.rename, keys: '↵', onSelect: () => openAt(id, 'name') },
        { id: 'colour-marker', label: words.markerColour, onSelect: () => openAt(id, 'hue') },
        { id: 'lengthen-marker', label: words.lengthen, onSelect: () => openAt(id, 'long') },
        { type: 'separator' },
        { id: 'delete-marker', label: words.deleteMarker, keys: '⌫', danger: true, onSelect: () => remove(id, 'menu') },
      ];
    }
    if (target.on !== 'ruler') return [];
    const { t } = target;
    return [
      ...(editable ? [{ id: 'add-marker', label: words.addMarkerHere, keys: 'M', onSelect: () => add(t, 'menu') }] : []),
      ...(loopable
        ? [
            { id: 'loop-from', label: words.loopFromHere, keys: 'B', onSelect: () => setLoop('from', t, 'menu') },
            { id: 'loop-to', label: words.loopToHere, keys: 'N', onSelect: () => setLoop('to', t, 'menu') },
            { id: 'loop-clear', label: words.clearLoop, disabled: loop.drawn === null, onSelect: () => clearLoop('menu') },
          ]
        : []),
    ];
  };

  // ------------------------------------------------------------------------------------- the Timeline, and React
  const latest = useLatest({
    options,
    press,
    lines,
    onKey,
    add,
    remove,
    openAt,
    setLoop,
    clearLoop,
    drawHand,
    inPlace,
    regain,
    stand,
    targets: () => (props.snap === false ? [] : holds),
    says(t: number): string | null {
      const near = (other: number): boolean => Math.abs(other - t) * fps < 0.5;
      const self = quiet.current ?? list.hand()?.of;
      const on = shown.find((m) => m.id !== self && near(m.t));
      if (on) return words.atMarker(on.name);
      return !area || loop.hand() ? null : near(area.from) ? words.atLoopStart : near(area.to) ? words.atLoopEnd : null;
    },
    target(el: Element): TimelineTarget | null {
      const spot = pressed.current?.event.target === el ? pressed.current.spot : spotOf(el);
      const marker = editable && spot && spot.id !== null ? markerOf(shown, spot.id) : undefined;
      if (!marker) return null;
      choose(marker.id);
      // Its menu may take it away: the keyboard goes to the one in its place, not to where it was before.
      if (memory.current?.spot.id !== marker.id) memory.current = { spot: { piece: 'flag', id: marker.id }, order, on: false };
      return { on: 'marker', marker: marker.id, t: marker.t };
    },
    title(target: TimelineTarget): string | null {
      const marker = target.on === 'marker' ? markerOf(shown, target.marker) : undefined;
      return marker ? `${marker.name} · ${seconds(marker.t)} ${tl.words.secondsShort}` : null;
    },
    step(t: number, gesture: string): void {
      if (!stepping.current?.put(t, gesture)) return;
      drawHand();
      stand(bus.now())?.();
    },
    stepped(): void {
      const taken = stepping.current;
      if (!taken) return;
      const spot = taken.now();
      const on = pieceOf(taken.spot) === root()?.ownerDocument.activeElement;
      taken.end();
      // An end taken past the other has become that one: the keyboard goes on with what it was moving.
      if (on) focusOn(spot);
    },
    pinched(pps: number): void {
      scale.current.live = pps;
      lay(pps);
      standThen();
    },
    moment(t: number): void {
      if (t === tl.timeAtRest() || clear.current.length) standThen();
    },
    /** Whether a finger's move is a drag's, not the browser's scroll: once it has taken something, and before that while
     *  it goes along. (Some browsers settle whose a finger is by its first move, short of a drag's slop.) */
    keeps(event: TouchEvent): boolean {
      const p = pressed.current;
      const finger = event.touches[0];
      if (!p?.takes || !event.cancelable || !finger) return false;
      return pulling.current !== null || Math.abs(finger.clientX - p.event.clientX) > Math.abs(finger.clientY - p.event.clientY);
    },
  });
  const [drag] = useState(() => createPointerDrag(() => latest.current.options));
  const [steps] = useState(() =>
    keySteps<number>(() => ({
      input: (t, gesture) => latest.current.step(t, gesture),
      commit: () => latest.current.stepped(),
      cancel: (_from, gesture) => stepping.current?.back(gesture),
      label: () => '',
    })),
  );
  useBrowserLayoutEffect(
    () =>
      tl.add({
        press: (event) => latest.current.press(event),
        targets: () => latest.current.targets(),
        says: (t) => latest.current.says(t),
        giveUp: drag.cancel,
        target: (el) => latest.current.target(el),
        lines: (target) => latest.current.lines(target),
        title: (target) => latest.current.title(target),
        onKey: (event, is) => latest.current.onKey(event, is),
      }),
    [tl.add],
  );
  useImperativeHandle(
    props.ref,
    () => {
      const moment = (t: number | undefined): number => (Number.isFinite(t) ? t! : bus.now());
      return {
        add: (t) => latest.current.add(moment(t), 'set'),
        edit: (id, field) => latest.current.openAt(id, field),
        remove: (id) => latest.current.remove(id, 'set'),
        loopFrom: (t) => latest.current.setLoop('from', moment(t), 'set'),
        loopTo: (t) => latest.current.setLoop('to', moment(t), 'set'),
        clearLoop: () => latest.current.clearLoop('set'),
      };
    },
    [bus],
  );
  const stage = stageOf(bus);
  const [again] = useState(() => () => latest.current.drawHand());
  useBrowserLayoutEffect(() => {
    stage.tell({ markers: list.drawn, area: loop.drawn, chosen: chosen?.id ?? null, again });
  });
  // After every drawing: the tabs as they stand at the scale of now, the keyboard goes on from a piece that has gone, and
  // the ruler's value says what the playhead rests on now.
  // (What is in hand is drawn again over it by the parts in the lanes, which draw after this one.)
  useBrowserLayoutEffect(() => {
    if (scale.current.react !== tl.pps) scale.current = { react: tl.pps, live: tl.pps };
    if (strayed.current) lay(scale.current.live);
    strayed.current = Boolean(list.hand());
    standThen();
    regain();
    tl.resaid();
  });
  useBrowserLayoutEffect(() => bus.listenScale((pps) => latest.current.pinched(pps)), [bus]);
  useBrowserLayoutEffect(() => bus.listen((t) => latest.current.moment(t)), [bus]);
  useEffect(() => {
    const el = root();
    if (!onRuler || !el) return;
    // Over a lane the browser scrolls with a finger, unless it is told as the finger first moves that it is taken. (The
    // pointer's move, by which a drag begins, is heard before the touch's.) Told as it lands, no swipe from there scrolled.
    const keep = (event: TouchEvent): void => {
      if (latest.current.keeps(event)) event.preventDefault();
    };
    el.addEventListener('touchmove', keep, { passive: false });
    return () => el.removeEventListener('touchmove', keep);
  }, [bus, onRuler]);
  // Taken off the page in the middle of a drag: the Timeline, which stays, is left as it was found.
  useBrowserLayoutEffect(
    () => () => {
      pulling.current?.pull.end();
      if (pulling.current) tl.root()?.removeAttribute('data-dragging');
      pulling.current = null;
      // (Nothing is read here: React is in the middle of taking the page's elements away.)
      for (const el of home.current?.parentElement?.querySelectorAll('[data-covered]') ?? []) el.removeAttribute('data-covered');
      drag.dispose();
      lift.current?.off();
    },
    [],
  );
  // The popover closes with its marker. One added a moment ago may still be on its way from a slow store.
  const marker = open ? (markerOf(shown, open.id) ?? null) : null;
  const seen = useRef<string | null>(null);
  useEffect(() => {
    if (!open || marker) {
      seen.current = open?.id ?? null;
      return;
    }
    if (seen.current === open.id) return setOpen(null);
    const wait = setTimeout(() => setOpen(null), WAIT_MOST);
    return () => clearTimeout(wait);
  }, [open, marker === null]);
  const homeRef = useMemo(
    () => (el: HTMLDivElement | null): void => {
      home.current = el;
      // A menu or a popover opened from a flag that has gone since gives the keyboard to the one in its place.
      if (el) inItsPlace.set(el, () => latest.current.inPlace());
    },
    [],
  );
  if (!onRuler) return null;

  const tabs = tabsAt(tl.pps);
  const at$ = stop !== null && order.includes(stop) ? stop : order[0];
  return h(
    Fragment,
    null,
    h(
      'div',
      {
        ref: homeRef,
        className: 'pu-markers',
        onLostPointerCapture: (event: ReactPointerEvent) => drag.lost(event.nativeEvent),
        onKeyDownCapture: (event: ReactKeyboardEvent) => steps.heed(event),
        onKeyUp: (event: ReactKeyboardEvent) => {
          steps.heed(event);
          steps.release(event.key);
          // The press was the keydown's: a browser that clicks a button as Space comes up is kept from a second one.
          if (event.key === ' ') event.preventDefault();
        },
        // A press by a screen reader names no pointer. One of the pointer's was heard as it was let go.
        onClick: (event: ReactMouseEvent) => {
          const spot = spotOf(event.target as Element);
          if (spot && !byPointer(event.nativeEvent)) tap(spot, chosen?.id === spot.id);
        },
        onFocus: (event: ReactFocusEvent) => {
          const spot = spotOf(event.target);
          if (!spot) return;
          if (handed.current?.to !== event.target) handed.current = null;
          memory.current = { spot, order, on: true };
          if (spot.id !== null) setStop(spot.id);
        },
        onBlur: (event: ReactFocusEvent) => {
          steps.leave();
          const was = memory.current;
          const lost = event.target;
          if (!was) return;
          was.on = false;
          // Left, or lost with its element: that is told once this task is over.
          view()?.setTimeout(() => {
            if (lost.isConnected || memory.current !== was) return;
            was.on = true;
            latest.current.regain();
          }, 0);
        },
      },
      shown.length
        ? h(
            'div',
            { className: 'pu-markers__flags', role: 'group', 'aria-label': words.markers },
            shown.map((m) =>
              h(Flag, {
                key: m.id,
                ...tabs.get(m.id)!,
                id: m.id,
                t: m.t,
                long: m.long ?? 0,
                name: m.name,
                hue: m.hue === undefined ? undefined : String(m.hue),
                chosen: chosen?.id === m.id,
                held: held?.id === m.id,
                editable,
                stop: m.id === at$,
                most: length,
                words,
                said: tl.words.atFrame,
                fps,
              }),
            ),
          )
        : null,
      area ? h(Loop, { from: area.from, to: area.to, chosen: chosen !== null && chosen.id === null, editable: loopable, words, said: tl.words.atFrame, fps, length }) : null,
    ),
    editable
      ? h(MarkerPopover, {
          marker,
          field: open?.field ?? 'name',
          asked: open?.asked ?? false,
          fps,
          length,
          words,
          // On its way out it has no flag to stand beside, and keeps its form by the ruler's scope.
          anchor: () => (open && pieceOf({ piece: 'flag', id: open.id })) || home.current,
          root,
          input(to, gesture, label) {
            if (!open) return;
            list.input(edit(open.id, to), { gesture, label, of: open.id });
            drawHand();
          },
          commit: (to, gesture, label) => open !== null && list.commit(edit(open.id, to), { gesture: gesture ?? nextGesture('menu'), label, of: open.id }),
          cancel: (gesture) => list.cancel(gesture),
          busy: () => list.hand() !== null,
          remove: () => open && remove(open.id, 'menu'),
          close() {
            // A field still in hand as the place closes is kept, as a press elsewhere keeps it.
            list.finish();
            setOpen(null);
          },
        })
      : null,
  );
}

// What each place draws is drawn again for what it is given and for what the Timeline has for it, not with the Timeline.
const OwnerOf = /* @__PURE__ */ memo(Owner);
const LinesOf = /* @__PURE__ */ memo(Lines);
const ShadesOf = /* @__PURE__ */ memo(Shades);

/** Inside a Timeline only, one to a Timeline: flags on its ruler, lines through its lanes, the span that loops and the
 *  shade over what is outside it. */
export const Markers: (props: MarkersProps) => JSX.Element | null = Object.assign(
  function Markers(props: MarkersProps): JSX.Element | null {
    const place$ = useContext(PlaceContext);
    if (!useTimeline()) return null;
    return place$ === 'under' ? h(LinesOf, props) : place$ === 'lanes' ? h(ShadesOf, props) : h(OwnerOf, props);
  },
  { timelinePlace: 'moments' as const },
);
