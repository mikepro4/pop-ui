'use client';
// Minimap: the whole length at once and at its true scale, with the part in view as a window over it and the moment as
// a line. The window is dragged, or brought by a press; a pinch zooms about what is under it; under a finger the map
// holds the moment, and the view goes with it. In a Timeline it maps the lanes, the bars as threads in their hues; in
// a ScenesView the film, its scenes in the tones of their acts; elsewhere what it is given.
//
// The window and the moment are written to the elements as the view and the clock move (at most once a frame); React
// draws the map only when what it is of changes.
import { createElement as h, memo, useCallback, useContext, useEffect, useMemo, useRef, useState, type CSSProperties, type JSX, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent } from 'react';
import type { TimeClock } from '../time/types.ts';
import { useTouchScope } from './density.ts';
import { aboutWords } from './film-words.ts';
import { useLanguage } from './language.ts';
import { neverTheBrowsers } from './menu-host.ts';
import { BAND_TALL, bandShapes, ROWS_TALL, threadShapes, type MinimapSpan } from './minimap-draw.ts';
import { laneSpans, lanesSource, lanesView, MapContext, NONE, ownClock, ownView, type MapSource } from './minimap-source.ts';
import { joinRefs, useBrowserLayoutEffect } from './parts.ts';
import { useScenesMessages } from './scenes-messages.ts';
import { useRows, useTimeline, type TimelinePlace } from './timeline-context.ts';
import { useTimelineWords } from './timeline-messages.ts';
import { clamp } from './timeline-math.ts';
import { useLatest, usePointerDrag, type DragAt } from './use-pointer-drag.ts';
import { useTrackpad } from './use-trackpad.ts';

export type { MinimapSpan } from './minimap-draw.ts';

export type MinimapProps = {
  /** What the length holds: read from the Timeline's bars or the ScenesView's scenes, unless given here. */
  spans?: readonly MinimapSpan[];
  /** Outside a Timeline and a ScenesView: how long the whole is, in seconds. */
  length?: number;
  /** There too: the part in view, in seconds, and what moves it (never a step of history). */
  view?: { from: number; to: number };
  onView?(from: number): void;
  /** There too: the moment, and a player's clock. Neither, no line. */
  time?: number;
  clock?: TimeClock;
  /** The span in the accent: the scene that is open. */
  open?: string;
  /** Spans drawn at 30%: what Find leaves out. */
  dim?: readonly string[];
  /**
   * When it is drawn: 'zoomed', only while the view shows less than the whole (in a Timeline, the default); 'long',
   * then too, and always for a film of more than 12 scenes (in a ScenesView, the default); 'always' (elsewhere).
   */
  show?: 'zoomed' | 'long' | 'always';
  /** Its accessible name. */
  label?: string;
};

/** Drawn this wide until it is measured, and no narrower a window than this. */
const ROOM = 760;
const WINDOW_LEAST = 6;
/** What is in view is said once it has stood still for this long. */
const STILL_MS = 180;

const percent = (share: number): string => `${Math.round(share * 1e6) / 1e4}%`;
/** Where a moment stands on the map, as a share of it. */
const shareOf = ({ length, view }: MapSource, seconds: number): number => {
  const margin = view.margin();
  return margin + clamp(seconds / length, 0, 1) * (1 - 2 * margin);
};
/** The moment at a share of the map. */
const secondsAt = ({ length, view }: MapSource, share: number): number => {
  const margin = view.margin();
  return clamp((share - margin) / (1 - 2 * margin), 0, 1) * length;
};
const windowOf = ({ view }: MapSource): { from: number; to: number } => ({ from: clamp(view.share(view.start()), 0, 1), to: clamp(view.share(view.start() + view.room()), 0, 1) });
/** The farthest the view goes. */
const lastStart = ({ view }: MapSource): number => Math.max(0, view.whole() - view.room());

/**
 * What a press has in hand: how far into the view what is under the pointer stays, where the view stood, and the
 * moment, when that is what is held (and as the application had it then).
 */
type Grab = { into: number; start: number; moment: number | null; given: number | undefined };

type Words = { name: string; showing(from: string, to: string, length: string): string; length(seconds: number): string };

function MapOf({ source, words, alone }: { source: MapSource; words: Words; alone: boolean }): JSX.Element {
  const root = useRef<HTMLDivElement | null>(null);
  const line = useRef<HTMLSpanElement | null>(null);
  const now = useLatest({ source, words });
  const touch = useTouchScope(() => root.current);
  const [wide, setWide] = useState(ROOM);
  const { view, clock, length } = source;

  // ------------------------------------------------------------------------------------- what moves outside React
  const showMoment = useCallback((): void => {
    const { source: of } = now.current;
    if (of.clock) line.current?.style.setProperty('--pu-minimap-at', percent(shareOf(of, of.clock.now())));
  }, [now]);
  const paint = useCallback((): void => {
    const el = root.current;
    if (!el) return;
    const { source: of } = now.current;
    const { from, to } = windowOf(of);
    el.style.setProperty('--pu-minimap-from', percent(from));
    el.style.setProperty('--pu-minimap-width', percent(to - from));
    el.style.setProperty('--pu-minimap-margin', percent(of.view.margin()));
    showMoment();
  }, [now, showMoment]);
  /** The slider's value and its words: where the view starts, and what it shows. */
  const say = useCallback((): void => {
    const { source: of, words: said } = now.current;
    for (const [name, value] of Object.entries(valueOf(of, said))) root.current?.setAttribute(name, String(value));
  }, [now]);
  const [first] = useState(() => {
    const { from, to } = windowOf(source);
    return {
      value: valueOf(source, words),
      style: { '--pu-minimap-from': percent(from), '--pu-minimap-width': percent(to - from), '--pu-minimap-margin': percent(view.margin()) } as CSSProperties,
      line: { '--pu-minimap-at': percent(shareOf(source, clock?.now() ?? 0)) } as CSSProperties,
    };
  });
  const grab = useRef<Grab | null>(null);
  useBrowserLayoutEffect(() => {
    paint();
    // While it is held, what is in view is said where it is let go.
    if (!grab.current) say();
  });
  // Heard from the first drawing on: what holds the map puts its view and its moment in place just after it.
  useBrowserLayoutEffect(() => {
    const page = root.current?.ownerDocument.defaultView;
    if (!page) return;
    let frame = 0;
    let still: ReturnType<typeof setTimeout> | undefined;
    const stop = view.listen(() => {
      frame ||= page.requestAnimationFrame(() => {
        frame = 0;
        paint();
      });
      clearTimeout(still);
      still = setTimeout(say, STILL_MS);
    });
    return () => {
      stop();
      page.cancelAnimationFrame(frame);
      clearTimeout(still);
    };
  }, [view, paint, say]);
  useBrowserLayoutEffect(() => clock?.listen(showMoment), [clock, showMoment]);

  // ------------------------------------------------------------------------------------------------- the pointer
  const shareUnder = (at: { x: number }): number => clamp(at.x / (root.current?.clientWidth || wide), 0, 1);
  const move = (at: DragAt): void => {
    const g = grab.current;
    if (!g) return;
    const share = shareUnder(at);
    view.go(view.place(share) - g.into);
    if (g.moment !== null) source.scrub?.(secondsAt(source, share), 'input');
    paint();
  };
  /** The moment, when that is what is held: under a finger. */
  const held = (at: DragAt): MapSource['clock'] => (at.pointerType === 'touch' && source.scrub ? clock : null);
  const drag = usePointerDrag<HTMLDivElement>({
    axis: 'x',
    fromPress: true,
    touchAction: 'none',
    // With the whole in view there is nowhere to move it.
    accept: (at) => source.part || held(at) !== null,
    onStart(at) {
      const holds = held(at);
      const start = view.start();
      const room = view.room();
      const x = shareUnder(at);
      const under = view.place(x);
      const { from, to } = windowOf(source);
      const drawn = Math.max(to - from, WINDOW_LEAST / wide);
      const left = Math.min(from, 1 - drawn);
      const inside = !holds && x >= left && x <= left + drawn;
      // What is under the pointer stays where it is in the view; from outside the window, the middle of the view comes to it.
      grab.current = { into: inside ? clamp(under - start, 0, room) : room / 2, start, moment: holds ? holds.now() : null, given: source.given?.() };
    },
    onMove: move,
    onEnd(at) {
      const g = grab.current;
      grab.current = null;
      if (g?.moment != null) source.scrub?.(secondsAt(source, shareUnder(at)), 'end');
      say();
    },
    onCancel() {
      const g = grab.current;
      grab.current = null;
      if (!g) return;
      view.go(g.start);
      const given = source.given?.();
      if (g.moment !== null) source.scrub?.(given === undefined || given === g.given ? g.moment : given, 'back');
      paint();
      say();
    },
  });

  // A pinch or ⌘ with the wheel zooms about what is under it on the map: held where it is in the view, or brought to
  // the middle of it first. Two fingers sideways move the view as they would over the lanes. The part round the map
  // hears neither again.
  useTrackpad(
    root,
    root,
    (factor, at) => {
      if (!view.zoomBy) return;
      const under = view.place(shareUnder(at));
      const room = view.room();
      if (under < view.start() || under > view.start() + room) view.go(under - room / 2);
      view.zoomBy(factor, under);
    },
    [],
    { onEnd: () => now.current.source.view.rest?.() },
  );
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const own = (event: Event): void => event.stopPropagation();
    const wheel = (event: WheelEvent): void => {
      own(event);
      if (event.ctrlKey || event.metaKey || Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
      const { view: over } = now.current.source;
      over.go(over.start() + (event.deltaX * (event.deltaMode === 1 ? 16 : 1) * over.room()) / (el.clientWidth || ROOM));
    };
    const gestures = ['gesturestart', 'gesturechange', 'gestureend'];
    el.addEventListener('wheel', wheel, { passive: true });
    for (const name of gestures) el.addEventListener(name, own);
    return () => {
      el.removeEventListener('wheel', wheel);
      for (const name of gestures) el.removeEventListener(name, own);
    };
  }, [now]);

  // ---------------------------------------------------------------------------------------------------- the keys
  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || !source.part) return;
    const { key, shiftKey } = event;
    const by = key === 'ArrowLeft' ? -1 : key === 'ArrowRight' ? 1 : 0;
    const room = view.room();
    let to: number;
    if (by) to = clamp(view.start() + by * room * (shiftKey ? 1 : 0.1), 0, lastStart(source));
    else if (shiftKey) return;
    else if (key === 'Home') to = 0;
    else if (key === 'End') to = lastStart(source);
    else if (key === 'Enter' && clock) to = view.place(shareOf(source, clock.now())) - room / 2;
    else return;
    event.preventDefault();
    event.stopPropagation();
    // While a hand has the map its keys wait (Esc is the hand's own).
    if (grab.current) return;
    view.go(to);
    paint();
    say();
  };

  // --------------------------------------------------------------------------------------- its size, and its end
  useBrowserLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const measure = (): void => setWide((was) => el.clientWidth || was);
    measure();
    const page = el.ownerDocument.defaultView as (Window & { ResizeObserver?: typeof ResizeObserver }) | null;
    const watch = page?.ResizeObserver ? new page.ResizeObserver(measure) : undefined;
    watch?.observe(el);
    return () => watch?.disconnect();
  }, []);
  const { ref: dragRef, cancel } = drag;
  useBrowserLayoutEffect(() => {
    const el = root.current;
    return () => {
      cancel();
      // It goes with the keyboard on it (the whole is in view again): the keyboard goes on, never to the page's body.
      if (el && el.ownerDocument.activeElement === el) now.current.source.heir?.()?.focus({ preventScroll: true });
    };
  }, [cancel, now]);
  const rootRef = useMemo(() => joinRefs<HTMLDivElement>(root, dragRef), [dragRef]);

  return h(
    'div',
    {
      ref: rootRef,
      className: 'pu-minimap',
      role: 'slider',
      tabIndex: source.part ? 0 : -1,
      'aria-label': words.name,
      'aria-orientation': 'horizontal',
      'aria-disabled': source.part ? undefined : true,
      ...first.value,
      style: first.style,
      // The timeline round it answers a right click here with the menu of its ruler.
      'data-pu-strip': '',
      onKeyDown,
      onContextMenu: (event: ReactMouseEvent<HTMLDivElement>) => void (alone && neverTheBrowsers(event, true)),
    },
    h('span', { className: 'pu-minimap__band', 'aria-hidden': true }),
    h(Shapes, { spans: source.spans, open: source.open, dim: source.dim, length, wide: wide * (1 - 2 * view.margin()), joined: touch }),
    h('span', { className: 'pu-minimap__window', 'aria-hidden': true }),
    clock ? h('span', { className: 'pu-minimap__playhead', ref: line, 'aria-hidden': true, style: first.line }) : null,
  );
}

function valueOf(source: MapSource, words: Words): Record<'aria-valuemin' | 'aria-valuemax' | 'aria-valuenow', number> & { 'aria-valuetext': string } {
  const { view, length } = source;
  const { from, to } = windowOf(source);
  const rounded = (share: number): number => Math.round(secondsAt(source, share) * 1000) / 1000;
  return {
    'aria-valuemin': 0,
    'aria-valuemax': rounded(clamp(view.share(lastStart(source)), 0, 1)),
    'aria-valuenow': rounded(from),
    'aria-valuetext': words.showing(words.length(secondsAt(source, from)), words.length(secondsAt(source, to)), words.length(length)),
  };
}

/** The spans, a path for each tone: drawn again only when they change or the map has another width. */
const Shapes = memo(function Shapes(props: { spans: readonly MinimapSpan[]; open: string | undefined; dim: ReadonlySet<string>; length: number; wide: number; joined: boolean }): JSX.Element {
  const { spans, open, dim, length, wide, joined } = props;
  const threads = spans.some((span) => span.row !== undefined);
  const at = (t: number): number => clamp(t / length, 0, 1) * wide;
  const shapes = threads ? threadShapes(spans, at, { open, dim }) : bandShapes(spans, at, { open, dim, joined });
  return h(
    'svg',
    // Stretched over a width that is not measured yet, or that a zoom changes by a few pixels as it goes.
    { className: 'pu-minimap__spans', viewBox: `0 0 ${Math.max(1, wide)} ${threads ? ROWS_TALL : BAND_TALL}`, preserveAspectRatio: 'none', 'data-threads': threads || undefined, 'aria-hidden': true },
    shapes.map(({ tone, dim: dimmed, d }) => h('path', { key: `${tone}${dimmed}`, d, 'data-tone': tone, 'data-pu-kind-hue': threads && tone !== 'open' && tone !== 'rest' ? tone : undefined, 'data-dim': dimmed || undefined })),
  );
});

function MinimapBase(props: MinimapProps): JSX.Element | null {
  const held = useContext(MapContext);
  const tl = useTimeline();
  const messages = useScenesMessages();
  const language = useLanguage();
  const second = useTimelineWords().secondsShort;

  const lanes = tl?.lanes;
  const rows = useRows();
  const lanesOver = useMemo(() => (lanes ? lanesView(lanes) : null), [lanes]);
  const bars = useMemo(() => (lanes && !held ? laneSpans(rows) : null), [lanes, rows, held]);
  const { from, to } = props.view ?? { from: undefined, to: undefined };
  const whole = props.length !== undefined && Number.isFinite(props.length) && props.length > 0 ? props.length : 0;
  const own = useMemo(() => ownView(whole, from === undefined ? undefined : { from, to }, props.onView), [whole, from, to, props.onView]);
  const clock = useMemo(() => ownClock(props.time, props.clock), [props.time, props.clock]);

  const given: MapSource = held ?? (tl && lanesOver && bars ? lanesSource(tl, lanesOver, bars) : { length: whole, spans: NO_SPANS, dim: NONE, part: own.room() < whole - 1e-9, many: false, view: own, clock });
  const dim = useMemo(() => (props.dim ? new Set(props.dim) : null), [props.dim]);
  const source: MapSource = { ...given, spans: props.spans ?? given.spans, open: props.open ?? given.open, dim: dim ?? (props.spans ? NONE : given.dim) };
  const words = useMemo<Words>(() => ({ name: props.label ?? messages.wholeLength, showing: messages.showing, length: (seconds) => aboutWords(seconds, second, language) }), [props.label, messages, second, language]);

  const show = props.show ?? (held ? 'long' : tl ? 'zoomed' : 'always');
  const shown = source.length > 0 && (show === 'always' || source.part || (show === 'long' && source.many));
  return shown ? h(MapOf, { source, words, alone: !tl }) : null;
}
const NO_SPANS: readonly MinimapSpan[] = [];

/** The whole length at its true scale, with a window over the part in view: in a Timeline over the ruler, in a ScenesView by its strip. */
export const Minimap: ((props: MinimapProps) => JSX.Element | null) & { timelinePlace: TimelinePlace } = Object.assign(MinimapBase, { timelinePlace: 'over' as const });
