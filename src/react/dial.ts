'use client';
// One value at a time under a thumb: its name and number large, a ruler that slides under a still needle (8 px a
// step), finer as the finger slows or with a second finger down, a flick that runs on, minus and plus, Reset, the key
// slot, and typing on POP UI's own number pad. Every gesture is many inputs and exactly one commit; Esc and a lost
// pointer in the middle commit nothing and put the value back.
//
// The keys, Reset, typing in place and the pad's figure go through useValue, as every value of POP UI does; the ruler
// is a usePointerDrag. While a finger moves or the ruler runs, the scale, the number, the dot and the slider's value
// are written to the elements by ref: React draws at a gesture's start and end, never per move.
import { createElement, Fragment, useEffect, useId, useMemo, useRef, useState, type JSX, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type ReactNode, type Ref } from 'react';
import { flushSync } from 'react-dom';
import { announce } from './announce.ts';
import { pressKeys } from './button.ts';
import { useCommitHold } from './commit-hold.ts';
import { useTouchScope } from './density.ts';
import { nextGesture } from './gesture.ts';
import { MinusIcon, PlusIcon } from '../icons/icons.ts';
import { Glyph } from './glyphs.ts';
import { Keyframe } from './keyframe.ts';
import { OVER_LAYERS } from './layers.ts';
import { useMessages } from './messages-provider.ts';
import { stopMovedClick } from './moved-click.ts';
import { cx, joinRefs, ownEvents, useBrowserLayoutEffect } from './parts.ts';
import { Sheet } from './sheet.ts';
import { decimalsOf, goRound, nextMark, precisionOf, readTyped, roundTo, settleValue, stepFactor, writeValue } from './sums.ts';
export { nextMark };
import type { Commit, ValueEvents, ValueSpec } from './types.ts';
import { neverTheBrowsers } from './menu-host.ts';
import { placeOf as pressPlace, useOwnMenu } from './part-menu.ts';
import { useTyping } from './typing.ts';
import { useLongPress } from './use-long-press.ts';
import { useLatest, usePointerDrag, type DragAt, type DragEngineOptions } from './use-pointer-drag.ts';
import { useValueInside } from './use-value.ts';
import type { Controlled, Keyed } from './value.ts';

export type DialProps = Omit<ValueSpec, 'value'> &
  Controlled<number> &
  ValueEvents<number> & {
    keyed?: Keyed;
    onKey?: () => void;
    /** Ruler length of one step; the whole range is held between 480 and 2,400 px. Default 8. */
    pixelsPerStep?: number;
    about?: ReactNode;
    /** Only the head and the ruler: what a sheet shows at its peek. */
    compact?: boolean;
    /** A press on the figure: POP UI's pad (default under touch) or the keyboard in place. */
    typing?: 'pad' | 'keyboard';
    /** A long press on the name or the figure, and a right click: the value's menu. */
    onMenu?: () => void;
    /** A CSS paint laid along the whole range, in which the ruler's strokes are drawn (a hue's ramp, grey to full
     *  strength): it shows where a turn leads before it is turned. */
    track?: string;
    /** Several values differ: the figure says Mixed until the first move, which starts from `value`. */
    mixed?: boolean;
    disabled?: boolean | string;
    className?: string;
    ref?: Ref<HTMLDivElement>;
  };

export type NumberPadProps = {
  open: boolean;
  label: string;
  value: number;
  step: number;
  min?: number;
  max?: number;
  unit?: string;
  /** As useValue takes them. The pad has no key for a unit, so none is typed on it. */
  units?: Readonly<Record<string, number>>;
  resetValue?: number;
  /** The figure kept; note says it was out of range and set to the end. */
  onDone: (value: number, note?: string) => void;
  onClose: () => void;
};

/** Over this speed (px per ms, across the last 100 ms) a lifted finger leaves the ruler running. */
export const FLICK_SPEED = 0.5;
/** What a running ruler keeps of its speed each frame (at 60 frames a second). */
export const FRICTION = 0.95;
/** A run of minus and plus commits this long after its last press. */
export const STEP_RUN_MS = 500;
/** The figure waits this long before it types, because its double press resets. */
export const TYPE_WAIT_MS = 330;
/** Below this speed (px per ms, smoothed) a finger moves the scale at half, and slower still at a fifth. */
export const SLOW = 0.25;
export const SLOWER = 0.08;

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const inPx = (x: number): string => `${Math.round(x * 100) / 100}px`;
const clock = (): number => (typeof performance === 'undefined' ? Date.now() : performance.now());

/** The length the whole range is drawn along: pixelsPerStep for each step, held between 480 and 2,400 px. */
export function dialSpan(o: { min?: number | undefined; max?: number | undefined; step: number; pixelsPerStep: number; most?: number | undefined }): number | null {
  if (o.min === undefined || o.max === undefined || !(o.max > o.min) || !(o.step > 0)) return null;
  return clamp(((o.max - o.min) / o.step) * o.pixelsPerStep, 480, o.most ?? 2400);
}

/** What minus and plus move: a step, or a hundredth of the range when it has more than 200 steps. */
export function buttonStep(o: { min?: number | undefined; max?: number | undefined; step: number }): number {
  if (o.min === undefined || o.max === undefined) return o.step;
  return (o.max - o.min) / o.step > 200 ? (o.max - o.min) / 100 : o.step;
}

/** How fine a finger moves the scale at a speed (px per ms, smoothed): 1, a half, or a fifth. */
export function fineFor(speed: number): 1 | 0.5 | 0.2 {
  const s = Math.abs(speed);
  return s >= SLOW ? 1 : s >= SLOWER ? 0.5 : 0.2;
}

function tick(view: Window | null | undefined): void {
  try {
    view?.navigator?.vibrate?.(8);
  } catch {
    // No tick here (Safari on iPhone has none for a page): the dot growing says it as well.
  }
}

type Live = {
  gesture: string;
  from: number;
  /** What its cancel hands back (commit-hold.ts): decided as it began. */
  back: () => number;
  current: number;
  /** Where the scale stands, in px along the range: follows the finger exactly, the value is snapped from it. */
  x: number;
  lastDx: number;
  samples: { x: number; t: number }[];
  speed: number;
  /** A second finger is down: ten times finer. */
  second: boolean;
  fine: number;
};

type Run = { view: Window; el: HTMLElement; frame: number };
type StepRun = { gesture: string; from: number; back: () => number; current: number; timer: ReturnType<typeof setTimeout> };

/** What a part of POP UI's that opens the Dial for a number of its own kind (degrees) asks beyond its props. */
export type DialInside = {
  /** What minus and plus move. */
  by?: number;
  /** The most the whole range is drawn along, in px. */
  most?: number;
  /** Steps from one long tick to the next. Default 5. */
  long?: number;
  /** Where the steps are counted from, when it is not the least the Dial may be. */
  from?: number;
  /** A range that closes on itself: brings a value past an end in at the other, however it got there. */
  bring?: (value: number) => number;
  /** Filled by the Dial: lets go of whatever it has in hand (a running scale, a finger's turn, a run of minus and
   *  plus), for a part that has ended that gesture itself and hears no more of it. */
  letGo?: { current: (() => void) | null };
};

export function DialBase(props: DialProps & DialInside): JSX.Element {
  const { label, step, min, max, unit, units, precision: givenPrecision, format, keyed = 'none', onKey, pixelsPerStep = 8, about, compact = false, typing, onMenu, track, mixed = false, disabled = false, className } = props;
  const messages = useMessages();
  const reasonId = useId();
  const aboutId = useId();
  // With nothing to go back to, Reset is off, and the scale is counted from what it first showed.
  const resets = Number.isFinite(props.resetValue);
  const [first] = useState(props.value ?? props.defaultValue ?? 0);
  const resetValue = resets ? props.resetValue : Number.isFinite(first) ? first : 0;
  const [own, setOwn] = useState<number>(props.value ?? props.defaultValue ?? resetValue);
  // Drawn, and begun from: the value given, or a commit of the Dial's the application has not applied yet.
  const kept = useCommitHold<number>(() => root.current?.ownerDocument.defaultView);
  const given = props.value ?? own;
  const value = kept.read(given);
  const [typingNow, setTypingNow] = useState<'pad' | 'keyboard' | null>(null);
  const root = useRef<HTMLDivElement | null>(null);
  const ruler = useRef<HTMLDivElement | null>(null);
  const number = useRef<HTMLSpanElement | null>(null);
  const chip = useRef<HTMLSpanElement | null>(null);
  const figureEl = useRef<HTMLButtonElement | null>(null);
  const live = useRef<Live | null>(null);
  const run = useRef<Run | null>(null);
  /** The gestures that have sent input and not ended yet. */
  const sent = useRef(new Set<string>());
  const stepRun = useRef<StepRun | null>(null);
  const typeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const primary = useRef<number | null>(null);
  const off = disabled !== false;
  const reason = typeof disabled === 'string' ? disabled : undefined;
  const touch = useTouchScope(() => root.current);
  const typingMode = typing ?? (touch ? 'pad' : 'keyboard');
  const precision = givenPrecision ?? precisionOf(step);
  const span = dialSpan({ min, max, step, pixelsPerStep, most: props.most });
  const pressBy = props.by ?? buttonStep({ min, max, step });
  const bounded = span !== null && min !== undefined && max !== undefined;
  const { bring } = props;
  // Its ticks are counted, as its steps are, from another place than its least.
  const counted = bounded && props.from !== undefined && props.from !== min;
  // Pixels of the scale per unit of the value.
  const perUnit = bounded ? span / (max - min) : pixelsPerStep / step;
  const origin = bounded ? min : resetValue;
  const xOf = (v: number): number => (v - origin) * perUnit;
  // Where the scale stands for a value: a missing one (not a finite number) leaves it at the middle of its range, or
  // at the reset value when it has none, with the needle over no number.
  const placeOf = (v: number): number => (Number.isFinite(v) ? xOf(v) : bounded ? span / 2 : 0);
  // Where the reset value stands, with the scale at x: in a range that closes on itself, the nearer way round.
  const resetFrom = (x: number): number => (bring && span !== null ? x + goRound(xOf(resetValue) - x, -span / 2, span / 2) : xOf(resetValue));

  const commitOut = (c: Commit<number>): void => {
    if (latest.current.props.value === undefined) setOwn(c.value);
    kept.keep(c);
    const answer = latest.current.props.onCommit(c);
    kept.answer(answer);
    // Its figure's field hears the answer too.
    return answer;
  };
  /** Where a gesture begins: read when it begins, through the hold. */
  const startValue = (): number => kept.read(latest.current.given);
  // The keys and the field are useValue's, which holds nothing of the Dial's: inside <HoldCommits>, what one of their
  // gestures hands back if cancelled is decided by the Dial's hold, at its first input (where it began).
  const valueBack = useRef<{ gesture: string; back: () => number } | null>(null);
  const valueInput = (at: number, gesture: string): void => {
    if (kept.inside && valueBack.current?.gesture !== gesture) valueBack.current = { gesture, back: kept.start(startValue()) };
    latest.current.props.onInput?.(at, gesture);
  };
  const valueCancel = (from: number, gesture: string): void => {
    const b = kept.inside && valueBack.current?.gesture === gesture ? valueBack.current.back() : from;
    valueBack.current = null;
    latest.current.props.onCancel?.(b, gesture);
  };

  const v = useValueInside({
    label,
    value,
    step,
    resetValue: props.resetValue,
    ...(min !== undefined ? { min } : {}),
    ...(max !== undefined ? { max } : {}),
    ...(unit !== undefined ? { unit } : {}),
    ...(units !== undefined ? { units } : {}),
    ...(givenPrecision !== undefined ? { precision: givenPrecision } : {}),
    ...(format !== undefined ? { format } : {}),
    disabled: off,
    mixed,
    onInput: valueInput,
    onCommit: commitOut,
    onCancel: valueCancel,
    draw: (at) => draw(at),
  }, bring ? { bring } : {});

  const latest = useLatest({ bring, resetFrom, countFrom: props.from ?? min, props, value, given, min, max, step, resetValue, label, messages, unit, off, xOf, perUnit, origin, bounded, precision, format, mixed, pressBy });

  const write = (at: number): string => {
    const l = latest.current;
    if (!Number.isFinite(at)) return '–';
    if (l.format) return l.format(at);
    const locale = root.current?.ownerDocument.documentElement.lang || 'en';
    return writeValue(at, { locale, decimals: decimalsOf(l.step), precision: l.precision });
  };
  const settle = (at: number): number => settleValue(latest.current.bring?.(at) ?? at, { min: latest.current.min, max: latest.current.max, precision: latest.current.precision });

  /** The scale, the dot, the number and the slider's value, written to the elements: no render. */
  function draw(at: number, x?: number): void {
    const l = latest.current;
    const el = root.current;
    if (!el) return;
    const busy = live.current !== null || run.current !== null || stepRun.current !== null;
    const stands = x ?? placeOf(at);
    el.style.setProperty('--pu-dial-x', inPx(stands));
    if (l.bring) el.style.setProperty('--pu-dial-reset', inPx(l.resetFrom(stands)));
    if (Math.abs(at - l.resetValue) < l.step / 2) el.setAttribute('data-at-reset', '');
    else el.removeAttribute('data-at-reset');
    const text = l.mixed && !busy ? l.messages.mixed : write(at);
    const node = number.current?.firstChild;
    if (node && node.nodeValue !== text) node.nodeValue = text;
    const slider = ruler.current;
    if (slider && !(l.mixed && !busy)) {
      const unitName = l.unit ? (l.messages.units[l.unit] ?? l.unit) : '';
      // What a reader hears is the number shown: rounded as it is written, never with a binary fraction's dust.
      slider.setAttribute('aria-valuenow', String(roundTo(at, l.precision)));
      slider.setAttribute('aria-valuetext', !Number.isFinite(at) ? l.messages.noValue : unitName ? `${write(at)} ${unitName}` : write(at));
    }
  }

  // After every render, what a gesture wrote by ref is drawn again from the props (never while one of its own is
  // live); the end of each gesture renders once, so a value the consumer kept as it was is put right.
  const [, setSettled] = useState(0);
  useBrowserLayoutEffect(() => {
    if (live.current || run.current || stepRun.current) return;
    draw(value);
  });

  const input = (at: number, gesture: string, x?: number): void => {
    draw(at, x);
    sent.current.add(gesture);
    latest.current.props.onInput?.(at, gesture);
  };
  // What goes on once the hand is off it, a scale let go with speed or a run of minus and plus, is kept where it stands by
  // the next act on anything but that minus and plus and the Dial's name: a press, as it begins, or a key. Kept, and drawn,
  // before anyone hears that act, which may close what the Dial stands in, or give it another thing's number. What closes a
  // sheet with neither (the system's Back) asks for it, as for a text that is being typed (typing.ts). So does what a toast
  // does, once it is right: after an Undo, for kept before it the number would stand over the very act (toast.ts).
  const keepOn = (): void => {
    stopRun('commit');
    endSteps();
  };
  // (Some browsers make a click of a pen's flick. It lands on the Dial, and ends nothing.)
  const listed = useTyping({ keep: keepOn, holds: (at) => Boolean(root.current?.contains(at)), runs: true });
  /** Stops listening for what ends it; null while nothing goes on. */
  const goesOn = useRef<(() => void) | null>(null);
  const goOn = (view: Window): void => {
    // Two hands may have both going on: it listens once, until the last of them has ended.
    if (goesOn.current) return;
    const next = (event: Event): void => {
      const { key } = event as KeyboardEvent;
      const at = event.composedPath()[0] as Element;
      /** The minus or the plus, pressed once more while they go on; or its name, where a tap does nothing (on a link in its sentence it may). */
      const own = at.matches?.('.pu-dial__name, .pu-dial__name > *') ? at : stepRun.current && at.closest?.('.pu-dial__step');
      const again = own?.closest('.pu-dial') === root.current && (!key || key === 'Enter' || key === ' ');
      if (key === 'Escape' && run.current) {
        event.preventDefault();
        event.stopImmediatePropagation();
        stopRun('cancel');
      } else if (!again && !at.closest?.(`[${OVER_LAYERS}]`)) {
        // What the page draws for it may stand under the finger by the click of this very press.
        if (!key) stopMovedClick(view, event as PointerEvent);
        flushSync(keepOn);
      }
    };
    view.addEventListener('pointerdown', next, true);
    view.addEventListener('keydown', next, true);
    listed.begin(root.current);
    goesOn.current = () => {
      if (run.current || stepRun.current) return;
      view.removeEventListener('pointerdown', next, true);
      view.removeEventListener('keydown', next, true);
      listed.end();
      goesOn.current = null;
    };
  };
  // A gesture that sent input ends in one commit, or one cancel when it came back where it began.
  const finish = (g: { current: number; from: number; back: () => number; gesture: string }): void => {
    goesOn.current?.();
    setSettled((n) => n + 1);
    const told = sent.current.delete(g.gesture);
    if (Number.isFinite(g.current) && g.current !== g.from) commitOut({ value: g.current, from: g.from, gesture: g.gesture, label: latest.current.label });
    else if (told) latest.current.props.onCancel?.(g.back(), g.gesture);
  };
  const cancel = (g: { from: number; back: () => number; gesture: string }): void => {
    goesOn.current?.();
    setSettled((n) => n + 1);
    draw(g.from);
    sent.current.delete(g.gesture);
    latest.current.props.onCancel?.(g.back(), g.gesture);
  };
  /** The tick: when a change crosses the reset value or reaches an end. */
  const ticks = (before: number, after: number): void => {
    const l = latest.current;
    const r = l.resetValue;
    // Past the seam of a scale that closes on itself, nothing was crossed on the way.
    if (l.bring && l.min !== undefined && l.max !== undefined && Math.abs(after - before) > (l.max - l.min) / 2) return;
    if ((before < r && after >= r) || (before > r && after <= r) || (after !== before && (after === l.min || after === l.max))) tick(root.current?.ownerDocument.defaultView);
  };
  const setFine = (fine: number | null): void => {
    const el = root.current;
    if (!el) return;
    const now = el.getAttribute('data-fine');
    const next = fine === null || fine >= 1 ? null : String(fine);
    if (now === next) return;
    if (next === null) el.removeAttribute('data-fine');
    else el.setAttribute('data-fine', next);
    if (chip.current) chip.current.textContent = next === null ? '' : latest.current.messages.fineChip(Number(next));
  };
  /** The value at a place of the scale: snapped to the step, or to a share of it while fine. */
  const valueAt = (x: number, fine: number): number => {
    const l = latest.current;
    const raw = l.origin + x / l.perUnit;
    const grid = l.step * Math.min(1, fine);
    const base = l.bounded ? (l.countFrom as number) : l.resetValue;
    return settle(grid > 0 ? base + Math.round((raw - base) / grid) * grid : raw);
  };
  const limitX = (x: number): number => {
    const l = latest.current;
    // A scale that closes on itself goes on from its other end.
    if (l.bring && l.min !== undefined && l.max !== undefined) return goRound(x, l.xOf(l.min), l.xOf(l.max));
    return clamp(x, l.min === undefined ? -Infinity : l.xOf(l.min), l.max === undefined ? Infinity : l.xOf(l.max));
  };

  // ---------------------------------------------------------------------------------------- the run (a flick)
  const stopRun = (how: 'commit' | 'cancel'): void => {
    const r = run.current;
    const s = live.current;
    if (!r) return;
    run.current = null;
    live.current = null;
    r.view.cancelAnimationFrame(r.frame);
    r.el.removeAttribute('data-running');
    if (!s) return;
    if (how === 'commit') finish(s);
    else cancel(s);
  };
  const startRun = (s: Live, speed: number): void => {
    const el = root.current;
    const view = el?.ownerDocument.defaultView;
    if (!el || !view) return;
    let velocity = speed;
    let last = clock();
    const frame = (): void => {
      if (!run.current) return;
      const t = clock();
      // A frame that came late (a busy page, a tab put away) moves as far as two frames, never a jump.
      const dt = Math.min(32, Math.max(1, t - last));
      last = t;
      velocity *= FRICTION ** (dt / (1000 / 60));
      const before = s.current;
      const to = s.x - velocity * dt;
      const x = limitX(to);
      const atEnd = x !== to && !latest.current.bring;
      s.x = x;
      const next = valueAt(x, 1);
      s.current = next;
      if (next !== before) input(next, s.gesture, x);
      // The page may have ended it as it heard that (keepEdits).
      if (!run.current) return;
      ticks(before, next);
      if (Math.abs(velocity) < 0.02 || atEnd) {
        stopRun('commit');
        return;
      }
      run.current.frame = view.requestAnimationFrame(frame);
    };
    run.current = { view, el, frame: view.requestAnimationFrame(frame) };
    el.setAttribute('data-running', '');
    goOn(view);
  };

  // ------------------------------------------------------------------------------------- minus and plus
  const endSteps = (): void => {
    const r = stepRun.current;
    if (!r) return;
    clearTimeout(r.timer);
    stepRun.current = null;
    finish(r);
  };
  const bump = (sign: 1 | -1): void => {
    // A press has stopped the scale already. A click that no press made (a screen reader's) does it here: drawn too, for
    // the step begins from where that leaves it.
    if (run.current) flushSync(() => stopRun('commit'));
    const l = latest.current;
    const view = root.current?.ownerDocument.defaultView;
    if (l.off || !view) return;
    let r = stepRun.current;
    if (!r) {
      const at = startValue();
      r = { gesture: nextGesture('step'), from: at, back: kept.start(at), current: Number.isFinite(at) ? at : l.resetValue, timer: setTimeout(() => {}, 0) };
      stepRun.current = r;
      goOn(view);
    }
    clearTimeout(r.timer);
    const before = r.current;
    r.current = settle(nextMark(before, sign, l.pressBy, l.countFrom ?? 0));
    input(r.current, r.gesture);
    ticks(before, r.current);
    if (stepRun.current === r) r.timer = setTimeout(endSteps, STEP_RUN_MS);
  };

  // ------------------------------------------------------------------------------------------- the drag
  const secondUp = useRef<(() => void) | null>(null);
  const turning: DragEngineOptions = {
    axis: 'x',
    units: 'px',
    disabled: off,
    // A hold that was answered, by its own menu or by what is round it, turns nothing as the finger goes on.
    onLapse: () => {},
    onPress: () => {
      // A finger landing on a running ruler stops it there: the run commits, a new gesture begins.
      if (run.current) stopRun('commit');
      endSteps();
    },
    // The slop's travel counts: the scale follows the finger from where it pressed.
    onStart: () => {
      const l = latest.current;
      const at = startValue();
      const from = Number.isFinite(at) ? at : l.resetValue;
      live.current = { gesture: nextGesture('dial'), from: at, back: kept.start(at), current: from, x: l.xOf(from), lastDx: 0, samples: [{ x: 0, t: clock() }], speed: 0, second: false, fine: 1 };
    },
    onMove: (at: DragAt) => {
      const s = live.current;
      if (!s) return;
      const t = clock();
      const delta = at.dx - s.lastDx;
      s.lastDx = at.dx;
      s.samples.push({ x: at.dx, t });
      while (s.samples.length > 2 && (s.samples[0]?.t ?? t) < t - 100) s.samples.shift();
      const first = s.samples[0];
      const raw = first && t > first.t ? (at.dx - first.x) / (t - first.t) : 0;
      s.speed = s.speed * 0.6 + raw * 0.4;
      // A mouse or a pen: ⇧ ten times, ⌥ a tenth. A finger: finer as it slows, ten times finer with a second down.
      const fine = at.pointerType === 'touch' ? (s.second ? 0.1 : fineFor(s.speed)) : stepFactor(at);
      s.fine = fine;
      setFine(fine);
      // The scale slides with the finger, so the number under the still needle goes down as the finger goes right.
      const before = s.current;
      s.x = limitX(s.x - delta * fine);
      const next = valueAt(s.x, fine);
      s.current = next;
      if (next !== before || !Number.isFinite(latest.current.value)) input(next, s.gesture, s.x);
      else draw(next, s.x);
      ticks(before, next);
    },
    onEnd: (at: DragAt, moved: boolean) => {
      const s = live.current;
      secondUp.current?.();
      setFine(null);
      if (!moved || !s) return;
      const t = clock();
      const recent = s.samples.filter((p) => p.t >= t - 100);
      const first = recent[0];
      const last = recent[recent.length - 1];
      const speed = first && last && last.t > first.t ? (last.x - first.x) / (last.t - first.t) : 0;
      const view = root.current?.ownerDocument.defaultView;
      const still = Boolean(view?.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
      // A finger (or a pen) lifted with speed leaves the ruler running; a mouse's release is where it stops.
      if (at.pointerType !== 'mouse' && Math.abs(speed) > FLICK_SPEED && !still && !s.second) {
        startRun(s, speed);
        return;
      }
      live.current = null;
      finish(s);
    },
    onCancel: () => {
      const s = live.current;
      live.current = null;
      secondUp.current?.();
      setFine(null);
      if (s) cancel(s);
    },
    // A second finger held anywhere on the dial: ten times finer until it lifts.
    secondPointer: (at: DragAt) => {
      const s = live.current;
      const el = root.current;
      const bar = ruler.current;
      if (!s || !el || !bar) return;
      const box = bar.getBoundingClientRect();
      const outer = el.getBoundingClientRect();
      const x = box.left + at.x;
      const y = box.top + at.y;
      if (x < outer.left || x > outer.right || y < outer.top || y > outer.bottom) return;
      s.second = true;
      const view = el.ownerDocument.defaultView;
      if (!view || secondUp.current) return;
      const lifted = (e: PointerEvent): void => {
        if (e.pointerId === primary.current) return;
        if (live.current) live.current.second = false;
        secondUp.current?.();
      };
      view.addEventListener('pointerup', lifted, true);
      view.addEventListener('pointercancel', lifted, true);
      secondUp.current = () => {
        view.removeEventListener('pointerup', lifted, true);
        view.removeEventListener('pointercancel', lifted, true);
        secondUp.current = null;
      };
    },
  };
  const drag = usePointerDrag<HTMLDivElement>(turning);
  if (props.letGo)
    props.letGo.current = () => {
      stopRun('cancel');
      drag.cancel();
      const steps = stepRun.current;
      if (!steps) return;
      clearTimeout(steps.timer);
      stepRun.current = null;
      cancel(steps);
    };
  // One ref for the ruler for as long as the dial lives: a new one each render would hand the element to the drag
  // again, and the drag listens to it natively (its listeners would pile up with every render).
  const rulerRef = useMemo(() => joinRefs<HTMLDivElement | null>(ruler, drag.ref), [drag.ref]);

  // Unmounting ends everything silently: no frame, timer or listener is left, nothing is committed.
  useEffect(
    () => () => {
      const r = run.current;
      run.current = null;
      r?.view.cancelAnimationFrame(r.frame);
      live.current = null;
      secondUp.current?.();
      if (stepRun.current) clearTimeout(stepRun.current.timer);
      stepRun.current = null;
      goesOn.current?.();
      if (typeTimer.current) clearTimeout(typeTimer.current);
    },
    [],
  );

  // ----------------------------------------------------------------------------------------------- keys
  const busy = (): boolean => live.current !== null || run.current !== null;
  const onRulerKey = (event: ReactKeyboardEvent<HTMLElement>): void => {
    if (busy()) return;
    endSteps();
    v.trackProps.onKeyDown(event);
  };

  // ------------------------------------------------------------------------------------- reset and typing
  const reset = (): void => {
    if (latest.current.off) return;
    if (run.current) stopRun('commit');
    endSteps();
    v.reset();
  };
  const onFigureClick = (event: ReactMouseEvent<HTMLButtonElement>): void => {
    if (off) return;
    if (event.detail >= 2 || typeTimer.current) {
      // The second press of a double press.
      if (typeTimer.current) clearTimeout(typeTimer.current);
      typeTimer.current = null;
      reset();
      return;
    }
    typeTimer.current = setTimeout(() => {
      typeTimer.current = null;
      if (run.current) stopRun('commit');
      endSteps();
      setTypingNow(typingMode);
    }, TYPE_WAIT_MS);
  };
  // Typing in place ends with ↵, Esc or leaving the field: focus comes back to the figure.
  const wasTyping = useRef(false);
  useBrowserLayoutEffect(() => {
    if (typingNow === 'keyboard') wasTyping.current = true;
    else if (wasTyping.current && typingNow === null) {
      wasTyping.current = false;
      const at = root.current?.ownerDocument.activeElement;
      if (!at || at === root.current?.ownerDocument.body) figureEl.current?.focus({ preventScroll: true });
    }
  }, [typingNow]);
  const fieldKeys = (event: ReactKeyboardEvent<HTMLInputElement>): void => {
    const l = latest.current;
    if (event.key === 'Enter' && !bring) {
      const typed = readTyped(event.currentTarget.value, { current: l.value, unit: l.unit, units, min: l.min, max: l.max });
      if (typed !== null && l.min !== undefined && l.max !== undefined && (typed < l.min || typed > l.max)) {
        announce(l.messages.outOfRange(l.min, l.max, settle(typed)), root.current?.ownerDocument);
      }
    }
    v.inputProps.onKeyDown?.(event);
    if (event.key === 'Enter') setTypingNow(null);
  };

  // A long press on the name or the figure, or a right click: the value's menu. Inside a context-menu provider, a
  // dial with no onMenu names its kind (data-menu="value"), and the registry's value menu answers there.
  const owned = useOwnMenu(root, onMenu ? [] : false, 'value', { name: label });
  /** Whether asking for a menu here opens one. A dial that is off asks for none: what is round it answers. */
  const asks = (how: 'pointer' | 'touch', at: Element): boolean => (onMenu ? !off : owned.opens(how, at));
  const { handlers: hold } = useLongPress(
    (at) => {
      // Not while the ruler is dragged or runs: a second finger resting on the name is the fine finger, not a menu (nor
      // the menu of what is round the dial, so the hold is answered all the same).
      if (live.current || run.current) return;
      if (onMenu) onMenu();
      else owned.show(pressPlace(at), at.target);
    },
    { accept: (at) => asks('touch', at.target) },
  );
  const menuHandlers = onMenu || owned.joined
    ? ownEvents({
        onPointerDown: hold.onPointerDown,
        onPointerMove: hold.onPointerMove,
        onPointerUp: hold.onPointerUp,
        onPointerCancel: hold.onPointerCancel,
        onPointerLeave: hold.onPointerLeave,
        onContextMenu: (event: ReactMouseEvent<HTMLElement>) => (asks('pointer', event.target as Element) ? hold.onContextMenu(event) : neverTheBrowsers(event)),
      })
    : {};

  const shown = mixed ? messages.mixed : v.shown || '–';
  const byWords = write(pressBy);
  const said = mixed ? messages.mixed : v.said;
  const head = createElement(
    'div',
    { className: 'pu-dial__head' },
    createElement(
      'div',
      { className: 'pu-dial__name', ...menuHandlers },
      createElement('span', { className: 'pu-dial__label', dir: 'auto' }, label),
      about !== undefined ? createElement('span', { id: aboutId, className: 'pu-dial__about' }, about) : null,
      reason ? createElement('span', { id: reasonId, className: 'pu-dial__reason' }, reason) : null,
    ),
    typingNow === 'keyboard'
      ? createElement('input', {
          ...v.inputProps,
          className: 'pu-dial__input',
          autoFocus: true,
          'aria-label': label,
          onKeyDown: fieldKeys,
          onBlur: () => {
            v.inputProps.onBlur?.({} as never);
            setTypingNow(null);
          },
        })
      : createElement(
          'button',
          {
            ref: figureEl,
            type: 'button',
            className: 'pu-dial__figure',
            ...pressKeys,
            'aria-label': messages.dialFigure(label, said),
            'aria-haspopup': typingMode === 'pad' ? 'dialog' : undefined,
            'aria-disabled': off || undefined,
            onClick: onFigureClick,
            ...menuHandlers,
          },
          createElement('span', { ref: number, className: 'pu-dial__number' }, shown),
          unit && !mixed ? createElement('span', { className: 'pu-dial__unit' }, unit) : null,
        ),
    onKey || keyed !== 'none'
      ? createElement('span', { className: 'pu-dial__key' }, createElement(Keyframe, { state: keyed, label, disabled: off || !onKey, ...(onKey ? { onToggle: onKey } : {}) }))
      : null,
  );

  const ruler$ = createElement(
    'div',
    {
      ref: rulerRef,
      className: 'pu-dial__ruler',
      role: 'slider',
      tabIndex: off ? -1 : 0,
      'aria-label': label,
      'aria-valuemin': min,
      'aria-valuemax': max,
      'aria-valuenow': mixed || !Number.isFinite(value) ? undefined : roundTo(value, precision),
      'aria-valuetext': said,
      'aria-orientation': 'horizontal',
      'aria-disabled': off || undefined,
      'aria-describedby': [about !== undefined ? aboutId : '', reason ? reasonId : ''].filter(Boolean).join(' ') || undefined,
      // With no end to its scale the ticks run the whole ruler.
      'data-bounded': (bounded && !bring) || undefined,
      'data-counted': counted || undefined,
      'data-pu-no-drag': '',
      ...ownEvents({ onKeyDown: onRulerKey, onKeyUp: v.trackProps.onKeyUp }),
      onPointerDown: (event: ReactPointerEvent<HTMLDivElement>) => {
        primary.current = event.pointerId;
      },
    },
    createElement(
      'div',
      { className: 'pu-dial__scale', style: span !== null && !bring ? { width: `${span}px` } : undefined },
      track ? createElement('div', { className: 'pu-dial__paint', style: { background: track } }) : null,
      resets ? createElement('span', { className: 'pu-dial__dot', 'aria-hidden': true }) : null,
    ),
    createElement('span', { className: 'pu-dial__needle', 'aria-hidden': true }),
  );

  const foot = compact
    ? null
    : createElement(
        'div',
        { className: 'pu-dial__foot' },
        createElement(
          'button',
          { type: 'button', className: 'pu-dial__step', ...pressKeys, 'aria-label': messages.less(label, byWords), disabled: off || undefined, onClick: () => bump(-1) },
          createElement(MinusIcon, {}),
        ),
        createElement(
          'button',
          { type: 'button', className: 'pu-dial__step', ...pressKeys, 'aria-label': messages.more(label, byWords), disabled: off || undefined, onClick: () => bump(1) },
          createElement(PlusIcon, {}),
        ),
        createElement('span', { ref: chip, className: 'pu-dial__fine', 'aria-live': 'polite' }),
        createElement('button', { type: 'button', className: 'pu-dial__reset', ...pressKeys, disabled: off || !resets || undefined, onClick: reset }, messages.resetWord),
      );

  const pad = createElement(NumberPad, {
    open: typingNow === 'pad',
    label,
    value: Number.isFinite(value) ? value : resetValue,
    step,
    ...(min !== undefined ? { min } : {}),
    ...(max !== undefined ? { max } : {}),
    ...(unit !== undefined ? { unit } : {}),
    ...(units !== undefined ? { units } : {}),
    ...(resets ? { resetValue } : {}),
    ...(bring ? { bring } : {}),
    onDone: (at: number) => {
      setTypingNow(null);
      v.set(at, undefined, 'pad');
    },
    onClose: () => setTypingNow(null),
  });

  return createElement(
    Fragment,
    null,
    createElement(
      'div',
      {
        ref: joinRefs<HTMLDivElement | null>(root, props.ref),
        className: cx('pu-dial', className),
        style: { '--pu-dial-x': inPx(placeOf(value)), '--pu-dial-reset': inPx(resetFrom(placeOf(value))), ...(props.long ? { '--pu-dial-long': String(props.long) } : {}), ...(counted ? { '--pu-dial-from': inPx(xOf(props.from as number)) } : {}) } as Record<string, string>,
        'data-keyed': keyed === 'none' ? undefined : keyed,
        'data-mixed': mixed || undefined,
        'data-disabled': off || undefined,
        'data-compact': compact || undefined,
        'data-at-reset': Math.abs(value - resetValue) < step / 2 || undefined,
        ...owned.attributes,
      },
      head,
      ruler$,
      foot,
    ),
    pad,
  );
}

/** A figure on the pad, held as its sign and the characters after it (digits and at most one point). */
export type Figure = { negative: boolean; digits: string };
const BLANK: Figure = { negative: false, digits: '' };

/** The pad's keys, row by row, as the spec lays them out; every one but a digit says what it does. */
export type PadKey = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | 'erase' | 'sign' | 'point' | 'reset' | 'done';
const KEY_ROWS: readonly (readonly PadKey[])[] = [
  ['1', '2', '3', 'erase'],
  ['4', '5', '6', 'sign'],
  ['7', '8', '9', 'point'],
  ['reset', '0', 'done'],
];

/** The figure after one key ('done' is the pad's, not the figure's). */
export function typedOn(figure: Figure, key: PadKey, resetValue?: number): Figure {
  switch (key) {
    case 'sign':
      return { ...figure, negative: !figure.negative };
    case 'erase':
      return figure.digits ? { ...figure, digits: figure.digits.slice(0, -1) } : BLANK;
    case 'point':
      return figure.digits.includes('.') ? figure : { ...figure, digits: `${figure.digits || '0'}.` };
    case 'reset':
      return resetValue === undefined ? BLANK : { negative: resetValue < 0, digits: String(Math.abs(resetValue)) };
    case 'done':
      return figure;
    default:
      return { ...figure, digits: figure.digits + key };
  }
}

/** POP UI's own number pad (a phone's decimal pad has no minus): a modal sheet fitted to its keys. */
function NumberPad(props: NumberPadProps & Pick<DialInside, 'bring'>): JSX.Element {
  const { bring, open, label, value, step, min, max, unit, units, resetValue, onDone, onClose } = props;
  const messages = useMessages();
  const [figure, setFigure] = useState<Figure>(BLANK);
  const home = useRef<HTMLDivElement | null>(null);
  // A fresh figure each time it opens.
  useEffect(() => {
    if (open) setFigure(BLANK);
  }, [open]);
  const precision = precisionOf(step);
  const locale = (): string => home.current?.ownerDocument.documentElement.lang || 'en';
  const write = (at: number): string => writeValue(at, { locale: locale(), decimals: decimalsOf(step), precision });
  const typed = figure.digits === '' ? null : `${figure.negative ? '-' : ''}${figure.digits}`;
  const read = typed === null ? null : readTyped(typed, { current: value, unit, units, min, max });
  const kept = read === null ? null : settleValue(bring?.(read) ?? read, { min, max, precision });
  const outside = !bring && read !== null && kept !== null && kept !== read && min !== undefined && max !== undefined;
  const note = outside && kept !== null ? messages.outOfRange(min as number, max as number, kept) : undefined;

  const finish = (): void => {
    if (kept === null) {
      onClose();
      return;
    }
    if (note) announce(note, home.current?.ownerDocument);
    onDone(kept, note);
  };
  const press = (key: PadKey): void => {
    if (key === 'done') finish();
    else setFigure((now) => typedOn(now, key, resetValue));
  };
  const faces: Partial<Record<PadKey, () => ReactNode>> = {
    erase: () => createElement(Glyph, { name: 'delete-back' }),
    sign: () => createElement(MinusIcon, {}),
    point: () => '.',
    reset: () => messages.resetWord,
    done: () => messages.done,
  };
  const names: Partial<Record<PadKey, string>> = { erase: messages.padDelete, sign: messages.padMinus, point: messages.padPoint };
  const shown = figure.digits === '' && !figure.negative ? null : `${figure.negative ? '−' : ''}${figure.digits}`;

  return createElement(Sheet, {
    modal: true,
    closable: true,
    detents: ['fit'],
    detent: open ? 'fit' : 'closed',
    title: label,
    done: false,
    onDetent: (d) => {
      if (d === 'closed') onClose();
    },
    children: createElement(
      'div',
      {
        ref: home,
        className: 'pu-pad',
        'data-error': outside || undefined,
        onKeyDown: (e: ReactKeyboardEvent<HTMLDivElement>) => {
          if (e.metaKey || e.ctrlKey || e.altKey) return;
          let key: PadKey | null = null;
          if (/^[0-9]$/.test(e.key)) key = e.key as PadKey;
          else if (e.key === 'Backspace') key = 'erase';
          else if (e.key === '-') key = 'sign';
          else if (e.key === '.' || e.key === ',') key = 'point';
          else if (e.key === 'Enter' && !(e.target as Element).closest?.('button')) key = 'done';
          if (!key) return;
          e.preventDefault();
          press(key);
        },
      },
      createElement(
        'div',
        { className: 'pu-pad__figure' },
        createElement('span', { className: 'pu-pad__number', 'data-empty': shown === null || undefined }, shown ?? write(value)),
        unit ? createElement('span', { className: 'pu-pad__unit' }, unit) : null,
      ),
      createElement(
        'div',
        { className: 'pu-pad__line', 'aria-live': 'polite' },
        note ?? messages.padRange(min === undefined ? '−∞' : write(min), max === undefined ? '∞' : write(max), write(value)),
      ),
      createElement(
        'div',
        { className: 'pu-pad__keys' },
        KEY_ROWS.flat().map((key) =>
          createElement(
            'button',
            { key, type: 'button', className: 'pu-pad__key', ...pressKeys, 'data-key': key, 'data-done': key === 'done' || undefined, 'aria-label': names[key], onClick: () => press(key) },
            faces[key]?.() ?? key,
          ),
        ),
      ),
    ),
  });
}

export const Dial: ((props: DialProps) => JSX.Element) & { Pad: (props: NumberPadProps) => JSX.Element } = Object.assign(DialBase, { Pad: NumberPad });
