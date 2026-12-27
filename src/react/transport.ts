'use client';
// Transport: Play and its neighbours in the middle of the timeline's head. To the start, the keyframe before, Play (a
// true circle that turns into Pause in place, with a whole ring while getting ready), the keyframe after, loop, the
// clock you can type and scrub, and the speed. Under a finger it is the play strip: Play, the scrub and the time.
import {
  createElement as h,
  Fragment,
  memo,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import type { TimeClock } from '../time/types.ts';

import { pressKeys } from './button.ts';
import { isComposed } from './composed.ts';
import { IconButton } from './icon-button.ts';
import { Menu } from './menu.ts';
import { neverTheBrowsers, typedFieldAt } from './menu-host.ts';
import { useMessages } from './messages-provider.ts';
import { useTimelineWords, type TimelineWords } from './timeline-messages.ts';
import { Figures, roomOf, writeFigures } from './figures.ts';
import { FoldStrip } from './fold-strip.ts';
import { useTouchScope } from './density.ts';
import { useBrowserLayoutEffect } from './parts.ts';
import { readTyped } from './sums.ts';
import { timeGlyph } from './time-glyphs.ts';
import { clamp, onFrame, seconds } from './timeline-math.ts';
import { BesideContext, useMoment, useTimeline } from './timeline-context.ts';
import { useSteady } from './steady.ts';
import { Tooltip } from './tooltip.ts';
import { createPointerDrag, useLatest, type DragAt } from './use-pointer-drag.ts';

/** Play's five states, written as data-play on Play: ready, getting ready, plays when ready, playing, waiting mid-play. */
export type PlayState = 'ready' | 'getting' | 'when-ready' | 'playing' | 'waiting';

/** The three numbers of loading Play reads: every soon need ready, the share loaded (0 to 1), the seconds left or null. */
export type TransportReady = { soonReady: boolean; share: number; left: number | null };

export type TransportProps = {
  playing: boolean;
  onPlay(playing: boolean): void;
  loop?: boolean;
  onLoop?(loop: boolean): void;
  /** 0.25, 0.5, 1 or 2. Without onRate the speed is not shown. */
  rate?: number;
  onRate?(rate: number): void;
  /** Read from the Timeline inside one; required outside. */
  time?: number;
  length?: number;
  fps?: number;
  onTime?(t: number, how: 'scrub' | 'jump' | 'step' | 'key'): void;
  clock?: TimeClock;
  /** The keyframes before and after; inside a Timeline, its own. */
  onPreviousKey?(): void;
  onNextKey?(): void;
  /** Under the touch scope: what stands before Play in the play strip (Undo, Redo). */
  start?: ReactNode;
  /** What Play needs to know of loading. Absent, everything is ready. */
  ready?: TransportReady;
};

const RATES = [0.25, 0.5, 1, 2] as const;
/** Pixels of scrub on the clock for one frame. */
const PX_PER_FRAME = 4;


/** What a Timeline asks of the Transport inside it: Space, ⇧ Space and ⇧ L, and whether it plays. */
export type TransportControl = { readonly playing: boolean; press(): void; fromStart(): void; loop(): void };

/** How Play looks in each of its states: the word it is named by, its icon, and whether the loading ring shows. */
const PLAY_LOOK: Readonly<Record<PlayState, { word: 'play' | 'pause' | 'playWhenReady'; icon: 'play' | 'pause'; ring: boolean }>> = {
  ready: { word: 'play', icon: 'play', ring: false },
  getting: { word: 'play', icon: 'play', ring: true },
  'when-ready': { word: 'playWhenReady', icon: 'play', ring: true },
  playing: { word: 'pause', icon: 'pause', ring: false },
  waiting: { word: 'pause', icon: 'pause', ring: true },
};

/** The state Play is drawn in, from what the consumer says (playing, ready) and whether it is armed. */
export function playState(playing: boolean, armed: boolean, ready: TransportReady | undefined): PlayState {
  const soon = ready ? ready.soonReady : true;
  if (playing) return soon ? 'playing' : 'waiting';
  if (armed) return 'when-ready';
  return soon ? 'ready' : 'getting';
}

/**
 * What happens to Play: `press` (Play or Space), `ready` (everything soon needed has become ready), `ended` (playing
 * stopped: the end, or a pause), `stop` (the consumer started or stopped playing some other way).
 */
export type PlayEvent = 'press' | 'ready' | 'ended' | 'stop';

/**
 * Play's machine: from a state and an event, whether Play stays armed (plays when ready) and what to tell the consumer
 * (onPlay(true), onPlay(false) or nothing). Only `press` while getting ready arms it; only `ready` while armed plays.
 */
export function playStep(state: PlayState, event: PlayEvent): { armed: boolean; play?: boolean } {
  if (event === 'press') {
    if (state === 'ready') return { armed: false, play: true };
    if (state === 'getting') return { armed: true };
    if (state === 'when-ready') return { armed: false };
    return { armed: false, play: false };
  }
  if (event === 'ready' && state === 'when-ready') return { armed: false, play: true };
  return { armed: false };
}

/** The whole ring inside Play's circle: a track all round, and over it the share loaded, measured as a length of 1. */
function Ring(props: { share: number }): JSX.Element {
  const loaded = clamp(Number.isFinite(props.share) ? props.share : 0, 0, 1);
  const circle = { cx: 16, cy: 16, r: 15, pathLength: 1 };
  return h(
    'svg',
    { className: 'pu-transport__ring', viewBox: '0 0 32 32', 'aria-hidden': true, focusable: 'false' },
    h('circle', { ...circle, className: 'pu-transport__ring-track' }),
    h('circle', { ...circle, className: 'pu-transport__ring-share', strokeDasharray: '1 1', strokeDashoffset: 1 - loaded }),
  );
}

/** The moment it is given, where it is given one. */
type Given = { time: number | undefined; clock: TimeClock | undefined };
type ClockProps = Given & { length: number; fps: number; tell(t: number, how: 'scrub' | 'jump' | 'step' | 'key'): void };

/** The moment at rest: as it is given, else the Timeline's. */
function useRest(given: number | undefined): number {
  const tl = useTimeline();
  const moment = useMoment();
  return Number.isFinite(given ?? NaN) ? given! : tl ? moment : 0;
}

/** Writes the moment as it is at rest, and as it moves, outside React. */
function useWritten(write: (t: number, still: boolean) => void, time: number, clock: TimeClock | undefined): void {
  const tl = useTimeline();
  useBrowserLayoutEffect(() => write(time, true), [time]);
  useEffect(() => {
    const move = (t: number): void => write(t, false);
    return tl ? tl.bus.listen(move) : clock?.listen(move);
  }, [tl?.bus, clock]);
}

/** The clock at a desk: typed, stepped and scrubbed. It is drawn at each moment the playhead comes to rest at, and the
 *  buttons beside it are not. */
function Clock(props: ClockProps): JSX.Element {
  const tl = useTimeline();
  const messages = useMessages();
  const words = useTimelineWords();
  const { length, fps, tell } = props;
  const time = useRest(props.time);
  const latest = useLatest({ tl, time, length, fps });
  const field = useRef<HTMLInputElement | null>(null);
  const write = (t: number): void => {
    const el = field.current;
    const text = seconds(t);
    if (el && el.value !== text && el.ownerDocument.activeElement !== el) el.value = text;
  };
  useWritten(write, time, props.clock);

  // A press on the clock focuses its field as any field does; once it travels sideways it becomes a scrub, the field
  // lets go of the typing, and the moment follows a frame per 4 px; let go, it is told once.
  const scrub = useRef<{ from: number; t: number } | null>(null);
  const clockBox = useRef<HTMLLabelElement | null>(null);
  const [drag] = useState(() =>
    createPointerDrag(() => ({
      axis: 'x',
      onPress() {
        const { tl: timeline, time: now } = latest.current;
        const from = timeline?.bus.now() ?? now;
        scrub.current = { from, t: from };
      },
      onStart() {
        field.current?.blur();
        clockBox.current?.setAttribute('data-scrubbing', '');
      },
      onMove(at: DragAt) {
        const s = scrub.current;
        if (!s) return;
        const { tl: timeline, fps: rate$, length: total } = latest.current;
        s.t = clamp(s.from + Math.round(at.dx / PX_PER_FRAME) / rate$, 0, total);
        timeline?.show(s.t);
        if (field.current) field.current.value = seconds(s.t);
      },
      onEnd(_at: DragAt, moved: boolean) {
        const s = scrub.current;
        scrub.current = null;
        clockBox.current?.removeAttribute('data-scrubbing');
        if (s && moved) tell(s.t, 'scrub');
        else if (s && field.current && field.current.ownerDocument.activeElement !== field.current) field.current.focus();
      },
      onCancel() {
        const s = scrub.current;
        scrub.current = null;
        clockBox.current?.removeAttribute('data-scrubbing');
        if (!s) return;
        latest.current.tl?.show(s.from);
        write(s.from);
      },
      onLapse() {
        scrub.current = null;
      },
    })),
  );
  useEffect(() => () => drag.dispose(), [drag]);
  const onClockDown = (event: ReactPointerEvent<HTMLLabelElement>): void => {
    // Typing already: the field's own press (a caret, a selection).
    if (field.current && field.current.ownerDocument.activeElement === field.current) return;
    drag.press(event.nativeEvent, event.currentTarget);
  };
  const onClockKey = (event: ReactKeyboardEvent<HTMLInputElement>): void => {
    if (isComposed(event.nativeEvent)) return;
    const el = event.currentTarget;
    const { time: now, fps: rate$, length: total } = latest.current;
    const current = latest.current.tl?.bus.now() ?? now;
    if (event.key === 'Enter') {
      event.preventDefault();
      const worked = readTyped(el.value, { current, unit: 's', units: { f: 1 / rate$ }, min: 0, max: total });
      if (worked === null) write(current);
      else {
        el.value = seconds(clamp(onFrame(worked, rate$), 0, total));
        tell(worked, 'jump');
      }
      el.select();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      el.blur();
      write(current);
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      const by = ((event.key === 'ArrowUp' ? 1 : -1) * (event.shiftKey ? 10 : 1)) / rate$;
      const next = clamp(onFrame(current + by, rate$), 0, total);
      el.value = seconds(next);
      tell(next, 'step');
    }
  };
  return h(
    'label',
    { className: 'pu-transport__clock', ref: clockBox, onPointerDown: onClockDown, onLostPointerCapture: (event: ReactPointerEvent<HTMLLabelElement>) => drag.lost(event.nativeEvent) },
    h(
      'span',
      // As wide as the last moment there is: no other is wider, so the clock is as wide as it plays as it is at rest.
      { className: 'pu-transport__field', 'data-room': roomOf(seconds(length)) },
      h('input', {
        ref: field,
        className: 'pu-transport__time',
        type: 'text',
        inputMode: 'decimal',
        role: 'spinbutton',
        'aria-label': words.timeAtPlayhead,
        'aria-valuemin': 0,
        'aria-valuemax': length,
        'aria-valuenow': Math.round(time * 1000) / 1000,
        'aria-valuetext': `${seconds(time)} ${messages.units.s ?? 's'}`,
        defaultValue: seconds(time),
        spellCheck: false,
        autoComplete: 'off',
        onFocus: (event: { currentTarget: HTMLInputElement }) => event.currentTarget.select(),
        onKeyDown: onClockKey,
        onBlur: () => write(latest.current.tl?.bus.now() ?? latest.current.time),
      }),
    ),
    // The same space on both sides of the stroke, in every typeface.
    h('span', { className: 'pu-transport__total', 'aria-hidden': true }, `\u00a0/ ${seconds(length)}`),
    h('span', { className: 'pu-transport__suffix', 'aria-hidden': true }, words.secondsShort),
  );
}

/** Play, which turns into Pause in place, with its ring while it gets ready. */
const Play = /* @__PURE__ */ memo(function Play(props: { where: 'desk' | 'strip'; state: PlayState; share: number; words: TimelineWords; onPress(): void }): JSX.Element {
  const { where, state, share, words, onPress } = props;
  const look = PLAY_LOOK[state];
  const name = words[look.word];
  return h(Tooltip, {
    label: name,
    keys: 'Space',
    kind: 'label',
    children: h(
      'button',
      { type: 'button', className: 'pu-transport__play', ...pressKeys, 'aria-label': name, 'aria-keyshortcuts': 'Space', 'data-play': state, 'data-pu-play': where, onClick: onPress },
      timeGlyph(look.icon),
      look.ring ? h(Ring, { share }) : null,
    ),
  });
});

/** The time in the play strip, under a finger. */
function Now(props: Given): JSX.Element {
  const time = useRest(props.time);
  const shown = useRef<HTMLSpanElement | null>(null);
  useWritten((t, still) => writeFigures(shown.current, seconds(t), still), time, props.clock);
  return h(Figures, { className: 'pu-transport__now', ref: shown, 'aria-hidden': true, text: seconds(time) });
}

export function Transport(props: TransportProps): JSX.Element {
  const tl = useTimeline();
  const beside = useContext(BesideContext);
  const words = useTimelineWords();
  const { playing, loop = false, rate = 1, ready, start, clock } = props;
  const length = Number.isFinite(props.length ?? NaN) && props.length! >= 0 ? props.length! : (tl?.length ?? 0);
  const fps = Number.isFinite(props.fps ?? NaN) && props.fps! > 0 ? props.fps! : (tl?.fps ?? 30);
  const [armed, setArmed] = useState(false);
  const state = playState(playing, armed, ready);
  const latest = useLatest({ props, state });
  const own = useRef<HTMLDivElement | null>(null);
  // Which form it is drawn in: the desk's row, or the play strip under a finger, read from the scope it sits in. A
  // server (and the first render in the browser, which must match it) draws both, the scope's tokens showing one;
  // before the first paint only the one in force stays.
  const touch = useTouchScope(() => own.current);
  const [settled, setSettled] = useState(false);
  useBrowserLayoutEffect(() => setSettled(true), []);

  const tell = (t: number, how: 'scrub' | 'jump' | 'step' | 'key'): void => {
    const at = clamp(onFrame(t, fps), 0, length);
    if (props.onTime) props.onTime(at, how);
    else tl?.goTo(at, how);
  };
  const happen = (event: PlayEvent): void => {
    const step = playStep(latest.current.state, event);
    setArmed(step.armed);
    if (step.play !== undefined) latest.current.props.onPlay(step.play);
  };
  // The same functions while it stands: its buttons are kept, and drawn again for what they say alone.
  const acts = useSteady({
    tell,
    press: () => happen('press'),
    toStart: () => tell(0, 'jump'),
    // To the key there is before the playhead, or after it, as the press comes: it may have moved on since this was drawn.
    before() {
      const to = props.onPreviousKey ? null : tl?.keyBefore();
      props.onPreviousKey?.();
      if (to) tl!.goTo(to.key.t, 'key');
    },
    after() {
      const to = props.onNextKey ? null : tl?.keyAfter();
      props.onNextKey?.();
      if (to) tl!.goTo(to.key.t, 'key');
    },
    loop: () => props.onLoop?.(!loop),
    rate: (to: number) => props.onRate?.(to),
  });
  useEffect(() => {
    if (!ready || ready.soonReady) happen('ready');
  }, [ready?.soonReady]);
  useEffect(() => happen(playing ? 'stop' : 'ended'), [playing]);

  // The Timeline's Space, ⇧ Space and ⇧ L run through here.
  useLayoutEffect(() => {
    if (!tl) return;
    const control: TransportControl = {
      playing,
      press: acts.press,
      fromStart: () => {
        acts.toStart();
        if (!latest.current.props.playing) acts.press();
      },
      loop: acts.loop,
    };
    tl.transport.current = control;
    return () => {
      if (tl.transport.current === control) tl.transport.current = null;
    };
  });

  const noBefore = props.onPreviousKey ? false : !(tl && beside.before);
  const noAfter = props.onNextKey ? false : !(tl && beside.after);
  const offBefore = noBefore && (tl ? words.noKeyBefore : true);
  const offAfter = noAfter && (tl ? words.noKeyAfter : true);
  const [loops, rates] = [Boolean(props.onLoop), Boolean(props.onRate)];
  const beforePlay = useMemo(
    () =>
      h(
        Fragment,
        null,
        h(IconButton, { icon: timeGlyph('to-start'), label: words.toStart, keys: 'Home', onClick: acts.toStart }),
        h(IconButton, { icon: timeGlyph('key-before'), label: words.previousKey, keys: ',', disabled: offBefore, onClick: acts.before }),
      ),
    [words, offBefore, acts],
  );
  const afterPlay = useMemo(
    () =>
      h(
        Fragment,
        null,
        h(IconButton, { icon: timeGlyph('key-after'), label: words.nextKey, keys: '.', disabled: offAfter, onClick: acts.after }),
        loops ? h(IconButton, { icon: timeGlyph('loop'), label: loop ? words.loopOn : words.loopOff, keys: '⇧ L', pressed: loop, onClick: acts.loop }) : null,
      ),
    [words, offAfter, loops, loop, acts],
  );
  const speed = useMemo(
    () =>
      rates
        ? h(Menu, {
            label: words.speed,
            items: RATES.map((r) => ({ id: `rate-${r}`, label: `${r}×`, checked: r === rate, onSelect: () => acts.rate(r) })),
            trigger: h('button', { type: 'button', className: 'pu-transport__speed', ...pressKeys, 'aria-label': `${words.speed}: ${rate}×`, 'data-pu-speed': '' }, `${rate}×`),
          })
        : null,
    [words, rates, rate, acts],
  );
  const play = (where: 'desk' | 'strip'): JSX.Element => h(Play, { where, state, share: ready?.share ?? 0, words, onPress: acts.press });

  const desk = (): JSX.Element =>
    h('div', { className: 'pu-transport__row' }, beforePlay, play('desk'), afterPlay, h(Clock, { time: props.time, clock, length, fps, tell: acts.tell }), speed);

  const strip = (): JSX.Element =>
    h(
      'div',
      { className: 'pu-transport__row' },
      start ? h('div', { className: 'pu-transport__start' }, start) : null,
      play('strip'),
      h(FoldStrip, { ...(props.time !== undefined ? { time: props.time } : {}), ...(props.length !== undefined ? { length: props.length } : {}), ...(props.fps !== undefined ? { fps: props.fps } : {}), ...(props.onTime ? { onTime: props.onTime } : {}), ...(clock ? { clock } : {}) }),
      h(Now, { time: props.time, clock }),
    );

  return h(
    'div',
    {
      ref: own,
      className: 'pu-transport',
      role: 'toolbar',
      'aria-label': words.transport,
      'data-form': !settled ? undefined : touch ? 'strip' : 'desk',
      'data-playing': playing || undefined,
      'data-loop': loop || undefined,
      'data-pu-transport': '',
      // Alone it has no menu: a right click is for what is round it (in its clock, the field's), and never the browser's.
      onContextMenu: tl ? undefined : (event: ReactMouseEvent<HTMLElement>) => void (typedFieldAt(event.target as Element) || neverTheBrowsers(event, true)),
    },
    !settled || !touch ? h('div', { className: 'pu-transport__desk' }, desk()) : null,
    !settled || touch ? h('div', { className: 'pu-transport__strip' }, strip()) : null,
  );
}
