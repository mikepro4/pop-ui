'use client';
// One value at a time under a thumb: its name and number large, a ruler that slides under a still needle (8 px a
// step), finer as the finger slows or with a second finger down, a flick that runs on, minus and plus, Reset, the
// key slot, and typing on POP UI's own number pad. Every gesture is many inputs and exactly one commit; Esc and a
// lost pointer in the middle commit nothing and put the value back.
//
// While a finger moves, the ruler, the needle's number and the dot are written to the elements, outside React.
import {
  createElement,
  Fragment,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
  type Ref,
} from 'react';
import { announce } from './announce.ts';
import { Glyph } from './glyphs.ts';
import { nextGesture } from './gesture.ts';
import { useMessages } from './messages-provider.ts';
import { joinRefs, useBrowserLayoutEffect } from './parts.ts';
import { usePressHold } from './press-hold.ts';
import { Sheet } from './sheet.ts';
import { decimalsOf, precisionOf, readTyped, settleValue, stepFactor, writeValue } from './sums.ts';
import { useTouchScope } from './density.ts';
import type { ValueEvents, ValueSpec } from './types.ts';
import { createPointerDrag, useLatest, type DragAt } from './use-pointer-drag.ts';

/** The key slot: no keys, keys elsewhere (the value is animated between them), a key at the playhead. */
export type DialKeyed = 'none' | 'some' | 'here';

/** Controlled first: value, or defaultValue for the uncontrolled form. Never both. */
type Controlled<T> = { value: T; defaultValue?: undefined } | { value?: undefined; defaultValue: T };

export type DialProps = Omit<ValueSpec, 'value'> &
  Controlled<number> &
  ValueEvents<number> & {
    keyed?: DialKeyed;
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
    /** A CSS paint laid along the whole range, in which the ruler's strokes are drawn (a hue's ramp). */
    track?: string;
    mixed?: boolean;
    disabled?: boolean | string;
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

const now = (): number => (typeof performance === 'undefined' ? Date.now() : performance.now());
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** The span the whole range is drawn along: pixelsPerStep for each step, held between 480 and 2,400 px. */
export function dialSpan(o: { min?: number | undefined; max?: number | undefined; step: number; pixelsPerStep: number }): number | null {
  if (o.min === undefined || o.max === undefined || !(o.max > o.min) || !(o.step > 0)) return null;
  return clamp(((o.max - o.min) / o.step) * o.pixelsPerStep, 480, 2400);
}

/** What minus and plus move: a step, or a hundredth of the range when it has more than 200 steps. */
export function buttonStep(o: { min?: number | undefined; max?: number | undefined; step: number }): number {
  if (o.min === undefined || o.max === undefined) return o.step;
  const steps = (o.max - o.min) / o.step;
  return steps > 200 ? (o.max - o.min) / 100 : o.step;
}

/** How much finer a slow finger moves the scale: 1 at speed, down to a fifth when it barely moves. */
export function slowFactor(speed: number): number {
  return clamp(Math.abs(speed) / 0.25, 0.2, 1);
}

function vibrate(): void {
  try {
    (globalThis.navigator as Navigator | undefined)?.vibrate?.(8);
  } catch {
    // No tick here: the dot growing says it as well.
  }
}

function lessMotion(): boolean {
  return typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
}

type Live = {
  gesture: string;
  from: number;
  current: number;
  lastDx: number;
  samples: { x: number; t: number }[];
  speed: number;
  fine10: boolean;
  shownFine: 0.1 | 0.5 | null;
};

function DialBase(props: DialProps): JSX.Element {
  const {
    label,
    step,
    resetValue,
    min,
    max,
    unit,
    units,
    precision: givenPrecision,
    format,
    keyed = 'none',
    onKey,
    pixelsPerStep = 8,
    about,
    compact = false,
    typing,
    onMenu,
    track,
    mixed = false,
    disabled = false,
  } = props;
  const messages = useMessages();
  const reasonId = useId();
  const [own, setOwn] = useState<number>(props.value ?? props.defaultValue ?? resetValue);
  const value = props.value ?? own;
  const [fine, setFine] = useState<0.1 | 0.5 | null>(null);
  const [running, setRunning] = useState(false);
  const [typingNow, setTypingNow] = useState<'pad' | 'keyboard' | null>(null);
  const [draft, setDraft] = useState('');
  const root = useRef<HTMLDivElement | null>(null);
  const ruler = useRef<HTMLDivElement | null>(null);
  const figure = useRef<HTMLSpanElement | null>(null);
  const live = useRef<Live | null>(null);
  const run = useRef<{ frame: number; gesture: string; from: number; detach: () => void } | null>(null);
  const keyRun = useRef<{ gesture: string; from: number; current: number } | null>(null);
  const stepRun = useRef<{ gesture: string; from: number; current: number; timer: ReturnType<typeof setTimeout> } | null>(null);
  const typeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const off = disabled !== false;
  const reason = typeof disabled === 'string' ? disabled : undefined;
  const touch = useTouchScope(() => root.current);
  const typingMode = typing ?? (touch ? 'pad' : 'keyboard');

  const precision = givenPrecision ?? precisionOf(step);
  const decimals = decimalsOf(step);
  const settle = useCallback((v: number) => settleValue(v, { min, max, precision }), [min, max, precision]);
  const write = useCallback(
    (v: number): string => (format ? format(v) : writeValue(v, { decimals, precision })),
    [format, decimals, precision],
  );
  const unitName = unit ? (messages.units[unit] ?? unit) : '';
  const sayOf = (v: number): string => (unitName ? `${write(v)} ${unitName}` : write(v));
  const span = dialSpan({ min, max, step, pixelsPerStep });

  const latest = useLatest({ props, value, settle, write, min, max, step, pixelsPerStep, span, resetValue, label, messages, unitName, off });

  /** Where the scale stands for `v`, and the dot and the figure, written to the elements. */
  const draw = useCallback((v: number) => {
    const l = latest.current;
    const el = root.current;
    if (!el) return;
    const offset = ((v - (l.min ?? 0)) / l.step) * l.pixelsPerStep;
    const scaled = l.span !== null && l.max !== undefined && l.min !== undefined ? ((v - l.min) / (l.max - l.min)) * l.span : offset;
    el.style.setProperty('--pu-dial-x', `${Math.round(scaled * 100) / 100}px`);
    const reset = l.span !== null && l.max !== undefined && l.min !== undefined ? ((l.resetValue - l.min) / (l.max - l.min)) * l.span : ((l.resetValue - (l.min ?? 0)) / l.step) * l.pixelsPerStep;
    el.style.setProperty('--pu-dial-reset', `${Math.round(reset * 100) / 100}px`);
    if (Math.abs(v - l.resetValue) < l.step / 2) el.setAttribute('data-at-reset', '');
    else el.removeAttribute('data-at-reset');
    const mixedNow = l.props.mixed && !live.current && !run.current && !keyRun.current && !stepRun.current;
    if (figure.current) figure.current.textContent = mixedNow ? l.messages.mixed : l.write(v);
    const slider = ruler.current;
    if (slider && !mixedNow) {
      slider.setAttribute('aria-valuenow', String(v));
      slider.setAttribute('aria-valuetext', l.unitName ? `${l.write(v)} ${l.unitName}` : l.write(v));
    }
  }, []);

  useBrowserLayoutEffect(() => {
    if (!live.current && !run.current) draw(value);
  });

  const commit = useCallback((v: number, from: number, gesture: string, words?: string) => {
    const l = latest.current;
    if (!Number.isFinite(v) || v === from) return;
    if (l.props.value === undefined) setOwn(v);
    l.props.onCommit({ value: v, from, gesture, label: words ?? l.label });
  }, []);
  const input = (v: number, gesture: string): void => {
    draw(v);
    latest.current.props.onInput?.(v, gesture);
  };
  const cancel = (from: number, gesture: string): void => {
    draw(from);
    latest.current.props.onCancel?.(from, gesture);
  };

  /** A step of the gesture: the tick when it crosses the reset value or reaches an end. */
  const crossed = (before: number, after: number): boolean => {
    const l = latest.current;
    const r = l.resetValue;
    return (before < r && after >= r) || (before > r && after <= r) || (after !== before && (after === l.min || after === l.max));
  };

  // ------------------------------------------------------------------------------------------------ the run
  const stopRun = useCallback((how: 'commit' | 'cancel' | 'drop') => {
    const r = run.current;
    if (!r) return;
    run.current = null;
    cancelAnimationFrame(r.frame);
    r.detach();
    setRunning(false);
    const at = live.current?.current ?? latest.current.value;
    live.current = null;
    if (how === 'commit') commit(at, r.from, r.gesture);
    else if (how === 'cancel') cancel(r.from, r.gesture);
  }, []);

  const startRun = (s: Live, speed: number): void => {
    let v = speed;
    let last = now();
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopImmediatePropagation();
      stopRun('cancel');
    };
    window.addEventListener('keydown', onKey, true);
    const tick = (): void => {
      const t = now();
      const dt = Math.max(1, t - last);
      last = t;
      v *= FRICTION ** (dt / (1000 / 60));
      const l = latest.current;
      const before = s.current;
      const next = l.settle(before - ((v * dt) / l.pixelsPerStep) * l.step);
      s.current = next;
      if (next !== before) input(next, s.gesture);
      if (crossed(before, next)) vibrate();
      const atEnd = next === l.min || next === l.max;
      if (Math.abs(v) < 0.02 || atEnd || next === before) {
        stopRun('commit');
        return;
      }
      if (run.current) run.current.frame = requestAnimationFrame(tick);
    };
    run.current = { frame: requestAnimationFrame(tick), gesture: s.gesture, from: s.from, detach: () => window.removeEventListener('keydown', onKey, true) };
    setRunning(true);
  };

  // ------------------------------------------------------------------------------------------------ the drag
  const [drag] = useState(() =>
    createPointerDrag(
      () => ({
        axis: 'x',
        disabled: latest.current.off,
        onPress: () => {
          // A finger landing on a running ruler stops it there: the run commits, a new gesture begins.
          if (run.current) stopRun('commit');
        },
        onStart: (at: DragAt) => {
          const v = latest.current.value;
          live.current = { gesture: at.gesture, from: v, current: v, lastDx: 0, samples: [{ x: at.dx, t: now() }], speed: 0, fine10: false, shownFine: null };
          return true;
        },
        onMove: (at: DragAt) => {
          const s = live.current;
          const l = latest.current;
          if (!s) return;
          const t = now();
          const delta = at.dx - s.lastDx;
          s.lastDx = at.dx;
          s.samples.push({ x: at.dx, t });
          while (s.samples.length > 2 && (s.samples[0]?.t ?? t) < t - 100) s.samples.shift();
          const first = s.samples[0];
          const raw = first && t > first.t ? (at.dx - first.x) / (t - first.t) : 0;
          s.speed = s.speed * 0.6 + raw * 0.4;
          let factor = at.pointerType === 'mouse' || at.pointerType === 'pen' ? stepFactor(at) : 1;
          if (at.pointerType === 'touch') factor = s.fine10 ? 0.1 : slowFactor(s.speed);
          const shown: 0.1 | 0.5 | null = factor <= 0.1 ? 0.1 : factor < 0.75 ? 0.5 : null;
          if (shown !== s.shownFine) {
            s.shownFine = shown;
            setFine(shown);
          }
          const before = s.current;
          const next = l.settle(before - (delta / l.pixelsPerStep) * l.step * factor);
          s.current = next;
          input(next, s.gesture);
          if (crossed(before, next)) vibrate();
        },
        onEnd: (_at: DragAt, moved: boolean) => {
          const s = live.current;
          if (!moved || !s) return;
          setFine(null);
          const t = now();
          const first = s.samples.find((p) => p.t >= t - 100) ?? s.samples[s.samples.length - 1];
          const last = s.samples[s.samples.length - 1];
          const speed = first && last && last.t > first.t ? (last.x - first.x) / (last.t - first.t) : 0;
          // A finger (or a pen) lifted with speed leaves the ruler running; a mouse's release is where it stops.
          if (_at.pointerType !== 'mouse' && Math.abs(speed) > FLICK_SPEED && !lessMotion() && !s.fine10) {
            startRun(s, speed);
            return;
          }
          live.current = null;
          commit(s.current, s.from, s.gesture);
        },
        onCancel: (gesture: string) => {
          const s = live.current;
          live.current = null;
          setFine(null);
          cancel(s?.from ?? latest.current.value, gesture);
        },
        secondPointer: () => {
          const s = live.current;
          if (!s) return;
          s.fine10 = true;
          const view = root.current?.ownerDocument.defaultView;
          const lifted = (): void => {
            if (live.current) live.current.fine10 = false;
            view?.removeEventListener('pointerup', lifted, true);
            view?.removeEventListener('pointercancel', lifted, true);
          };
          view?.addEventListener('pointerup', lifted, true);
          view?.addEventListener('pointercancel', lifted, true);
        },
      }),
      'dial',
    ),
  );
  useEffect(
    () => () => {
      drag.dispose();
      const r = run.current;
      if (r) {
        run.current = null;
        cancelAnimationFrame(r.frame);
        r.detach();
      }
      if (stepRun.current) clearTimeout(stepRun.current.timer);
      if (typeTimer.current) clearTimeout(typeTimer.current);
    },
    [drag],
  );
  const rulerRef = useCallback(
    (el: HTMLDivElement | null) => {
      ruler.current = el;
      if (!el) return;
      const down = (e: PointerEvent): void => drag.press(e, el);
      const move = (e: PointerEvent): void => drag.move(e);
      const up = (e: PointerEvent): void => drag.release(e);
      const abort = (e: PointerEvent): void => drag.abort(e);
      const lost = (e: PointerEvent): void => drag.lost(e);
      el.addEventListener('pointerdown', down);
      el.addEventListener('pointermove', move);
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', abort);
      el.addEventListener('lostpointercapture', lost);
      return () => {
        el.removeEventListener('pointerdown', down);
        el.removeEventListener('pointermove', move);
        el.removeEventListener('pointerup', up);
        el.removeEventListener('pointercancel', abort);
        el.removeEventListener('lostpointercapture', lost);
      };
    },
    [drag],
  );

  // ------------------------------------------------------------------------------------------------ keys
  const onRulerKey = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    if (off) return;
    const l = latest.current;
    const k = event.key;
    let by = 0;
    let to: number | null = null;
    const f = stepFactor(event);
    if (k === 'ArrowRight' || k === 'ArrowUp') by = step * f;
    else if (k === 'ArrowLeft' || k === 'ArrowDown') by = -step * f;
    else if (k === 'PageUp') by = step * 10;
    else if (k === 'PageDown') by = -step * 10;
    else if (k === 'Home' && min !== undefined) to = min;
    else if (k === 'End' && max !== undefined) to = max;
    else if (k === 'Escape' && keyRun.current) {
      event.preventDefault();
      event.stopPropagation();
      const r = keyRun.current;
      keyRun.current = null;
      cancel(r.from, r.gesture);
      return;
    } else return;
    event.preventDefault();
    if (live.current || run.current) return;
    if (!keyRun.current) keyRun.current = { gesture: nextGesture('key'), from: l.value, current: l.value };
    const r = keyRun.current;
    const before = r.current;
    r.current = l.settle(to ?? before + by);
    input(r.current, r.gesture);
    if (crossed(before, r.current)) vibrate();
  };
  const onRulerKeyUp = (): void => {
    const r = keyRun.current;
    if (!r) return;
    keyRun.current = null;
    commit(r.current, r.from, r.gesture);
  };

  // ------------------------------------------------------------------------------------- minus, plus, reset
  const bump = (sign: 1 | -1): void => {
    if (off) return;
    const l = latest.current;
    if (run.current) stopRun('commit');
    if (!stepRun.current) stepRun.current = { gesture: nextGesture('step'), from: l.value, current: l.value, timer: setTimeout(() => {}, 0) };
    const r = stepRun.current;
    clearTimeout(r.timer);
    const before = r.current;
    r.current = l.settle(before + sign * buttonStep({ min, max, step }));
    input(r.current, r.gesture);
    if (crossed(before, r.current)) vibrate();
    r.timer = setTimeout(() => {
      const done = stepRun.current;
      stepRun.current = null;
      if (done) commit(done.current, done.from, done.gesture);
    }, STEP_RUN_MS);
  };
  const reset = (): void => {
    if (off) return;
    const l = latest.current;
    if (run.current) stopRun('commit');
    const from = l.value;
    commit(l.resetValue, from, nextGesture('reset'), l.messages.reset(l.label));
    draw(l.resetValue);
  };

  // -------------------------------------------------------------------------------------------- typing
  const onFigurePress = (event: ReactMouseEvent<HTMLButtonElement>): void => {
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
      setDraft(mixed ? '' : write(latest.current.value));
      setTypingNow(typingMode);
    }, TYPE_WAIT_MS);
  };
  const keep = (text: string, gestureKind: 'type' | 'pad'): void => {
    const l = latest.current;
    const read = readTyped(text, { current: l.value, unit, units, min, max });
    setTypingNow(null);
    if (read === null) {
      if (text.trim() !== '') announce(l.messages.notANumber, root.current?.ownerDocument);
      return;
    }
    const kept = l.settle(read);
    if (kept !== read && min !== undefined && max !== undefined) announce(l.messages.outOfRange(min, max, kept), root.current?.ownerDocument);
    commit(kept, l.value, nextGesture(gestureKind));
    draw(kept);
  };

  const hold = usePressHold(onMenu && !off ? () => onMenu() : undefined);
  const onContextMenu = (event: ReactMouseEvent<HTMLElement>): void => {
    if (!onMenu || event.defaultPrevented) return;
    event.preventDefault();
    onMenu();
  };

  const shown = mixed ? messages.mixed : write(value);
  const keyWords = keyed === 'here' ? messages.deleteKeyframe : messages.addKeyframe;
  const byWords = write(buttonStep({ min, max, step }));
  const head = createElement(
    'div',
    { className: 'pu-dial__head' },
    createElement(
      'div',
      { className: 'pu-dial__name', onContextMenu, ...(hold ?? {}) },
      createElement('span', { className: 'pu-dial__label' }, label),
      about !== undefined ? createElement('span', { className: 'pu-dial__about' }, about) : null,
      reason ? createElement('span', { id: reasonId, className: 'pu-dial__reason' }, reason) : null,
    ),
    typingNow === 'keyboard'
      ? createElement('input', {
          className: 'pu-dial__input pu-type-field',
          autoFocus: true,
          defaultValue: draft,
          inputMode: 'decimal',
          'aria-label': label,
          onKeyDown: (e: ReactKeyboardEvent<HTMLInputElement>) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              keep(e.currentTarget.value, 'type');
            } else if (e.key === 'Escape') {
              e.preventDefault();
              e.stopPropagation();
              setTypingNow(null);
            }
          },
          onBlur: (e: { currentTarget: HTMLInputElement }) => {
            if (typingNow === 'keyboard') keep(e.currentTarget.value, 'type');
          },
        })
      : createElement(
          'button',
          {
            type: 'button',
            className: 'pu-dial__figure',
            'aria-label': messages.dialFigure(label, mixed ? messages.mixed : sayOf(value)),
            'aria-disabled': off || undefined,
            onClick: onFigurePress,
            onContextMenu,
            ...(hold ?? {}),
          },
          createElement('span', { ref: figure, className: 'pu-dial__number' }, shown),
          unit && !mixed ? createElement('span', { className: 'pu-dial__unit' }, unit) : null,
        ),
    onKey
      ? createElement(
          'button',
          {
            type: 'button',
            className: 'pu-dial__key',
            'data-keyed': keyed === 'none' ? undefined : keyed,
            'aria-label': keyWords,
            'aria-pressed': keyed === 'here',
            disabled: off || undefined,
            onClick: onKey,
          },
          createElement('span', { className: 'pu-dial__diamond', 'aria-hidden': true }),
        )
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
      'aria-valuenow': mixed ? undefined : value,
      'aria-valuetext': mixed ? messages.mixed : sayOf(value),
      'aria-disabled': off || undefined,
      'aria-describedby': reason ? reasonId : undefined,
      'data-bounded': span !== null || undefined,
      onKeyDown: onRulerKey,
      onKeyUp: onRulerKeyUp,
    },
    createElement(
      'div',
      { className: 'pu-dial__range', style: span !== null ? { width: `${span}px` } : undefined },
      track ? createElement('div', { className: 'pu-dial__paint', style: { background: track } }) : null,
    ),
    createElement('span', { className: 'pu-dial__dot', 'data-pu-round': '', 'aria-hidden': true }),
    createElement('span', { className: 'pu-dial__needle', 'aria-hidden': true }),
  );

  const foot = compact
    ? null
    : createElement(
        'div',
        { className: 'pu-dial__foot' },
        createElement(
          'button',
          { type: 'button', className: 'pu-dial__step', 'aria-label': messages.less(label, byWords), disabled: off || undefined, onClick: () => bump(-1) },
          createElement(Glyph, { name: 'minus' }),
        ),
        createElement(
          'button',
          { type: 'button', className: 'pu-dial__step', 'aria-label': messages.more(label, byWords), disabled: off || undefined, onClick: () => bump(1) },
          createElement(Glyph, { name: 'plus' }),
        ),
        createElement('span', { className: 'pu-dial__fine', 'aria-live': 'polite' }, fine ? messages.fineChip(fine) : ''),
        createElement('button', { type: 'button', className: 'pu-dial__reset', disabled: off || undefined, onClick: reset }, messages.resetWord),
      );

  const pad =
    typingNow === 'pad'
      ? createElement(NumberPad, {
          open: true,
          label,
          value,
          step,
          ...(min !== undefined ? { min } : {}),
          ...(max !== undefined ? { max } : {}),
          ...(unit !== undefined ? { unit } : {}),
          ...(units !== undefined ? { units } : {}),
          resetValue,
          onDone: (v: number) => {
            setTypingNow(null);
            commit(v, latest.current.value, nextGesture('pad'));
            draw(v);
          },
          onClose: () => setTypingNow(null),
        })
      : null;

  return createElement(
    Fragment,
    null,
    createElement(
      'div',
      {
        ref: joinRefs<HTMLDivElement | null>(root, props.ref),
        className: 'pu-dial',
        'data-keyed': keyed === 'none' ? undefined : keyed,
        'data-fine': fine ?? undefined,
        'data-running': running || undefined,
        'data-mixed': mixed || undefined,
        'data-disabled': off || undefined,
        'data-compact': compact || undefined,
      },
      head,
      ruler$,
      foot,
    ),
    pad,
  );
}

/** POP UI's own number pad (a phone's decimal pad has no minus): a modal sheet fitted to its keys. */
function NumberPad(props: NumberPadProps): JSX.Element | null {
  const { open, label, value, step, min, max, unit, units, resetValue, onDone, onClose } = props;
  const messages = useMessages();
  const [text, setText] = useState('');
  const decimals = decimalsOf(step);
  const precision = precisionOf(step);
  const write = (v: number): string => writeValue(v, { decimals, precision });
  const read = text === '' ? null : readTyped(text, { current: value, unit, units, min, max });
  const kept = read === null ? null : settleValue(read, { min, max, precision });
  const outside = read !== null && kept !== null && kept !== read && min !== undefined && max !== undefined;

  const press = (key: string): void => {
    if (key === 'delete') setText((t) => t.slice(0, -1));
    else if (key === 'minus') setText((t) => (t.startsWith('-') ? t.slice(1) : `-${t}`));
    else if (key === 'point') setText((t) => (t.includes('.') ? t : `${t === '' || t === '-' ? `${t}0` : t}.`));
    else if (key === 'reset') setText(resetValue === undefined ? '' : write(resetValue));
    else if (key === 'done') finish();
    else setText((t) => t + key);
  };
  const finish = (): void => {
    if (kept === null) {
      onClose();
      return;
    }
    const note = outside ? messages.outOfRange(min as number, max as number, kept) : undefined;
    if (note) announce(note);
    onDone(kept, note);
  };

  const keys: readonly (readonly [string, string, string?])[] = [
    ['1', '1'],
    ['2', '2'],
    ['3', '3'],
    ['delete', '⌫', messages.padDelete],
    ['4', '4'],
    ['5', '5'],
    ['6', '6'],
    ['minus', '−', messages.padMinus],
    ['7', '7'],
    ['8', '8'],
    ['9', '9'],
    ['point', '.', messages.padPoint],
    ['reset', messages.resetWord],
    ['0', '0'],
    ['done', messages.done],
  ];
  if (!open) return null;
  return createElement(Sheet, {
    modal: true,
    closable: true,
    detents: ['fit'],
    detent: 'fit',
    title: label,
    done: false,
    onDetent: (d) => {
      if (d === 'closed') onClose();
    },
    children: createElement(
      'div',
      {
        className: 'pu-pad',
        'data-error': outside || undefined,
        onKeyDown: (e: ReactKeyboardEvent<HTMLDivElement>) => {
          if (/^[0-9]$/.test(e.key)) press(e.key);
          else if (e.key === 'Backspace') press('delete');
          else if (e.key === '-') press('minus');
          else if (e.key === '.' || e.key === ',') press('point');
          else if (e.key === 'Enter') {
            e.preventDefault();
            finish();
          } else return;
          e.preventDefault();
        },
      },
      createElement(
        'div',
        { className: 'pu-pad__figure', role: 'status', 'aria-live': 'polite' },
        createElement('span', { className: 'pu-pad__number' }, text === '' ? write(value) : text),
        unit ? createElement('span', { className: 'pu-dial__unit' }, unit) : null,
      ),
      createElement(
        'div',
        { className: 'pu-pad__line' },
        outside && kept !== null
          ? messages.outOfRange(min as number, max as number, kept)
          : messages.padRange(min === undefined ? '−∞' : write(min), max === undefined ? '∞' : write(max), write(value)),
      ),
      createElement(
        'div',
        { className: 'pu-pad__keys' },
        keys.map(([key, face, name]) =>
          createElement(
            'button',
            {
              key,
              type: 'button',
              className: 'pu-pad__key',
              'data-key': key,
              'data-done': key === 'done' || undefined,
              'aria-label': name,
              onClick: () => press(key),
            },
            face,
          ),
        ),
      ),
    ),
  });
}

export const Dial: ((props: DialProps) => JSX.Element) & { Pad: (props: NumberPadProps) => JSX.Element | null } = Object.assign(DialBase, { Pad: NumberPad });
