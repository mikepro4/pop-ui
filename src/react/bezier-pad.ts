'use client';
// BezierPad: one curve's two handles on a square, with its four numbers under it. A handle's drag is many inputs and
// one commit, measured in the pad's own pixels (whatever scale it is drawn at), snapping to thirds of the time and to
// its key's level within 6 px (⌃ frees the drag); the keys move a handle as finely as the pointer; each number is a
// Value. A spring, steps, hold or a curve through points is drawn without handles, with a line that says what it is.
// During a drag the curve, the arms, the handles and the numbers are drawn by ref; React draws its start and its end.
import { createElement as h, Fragment, useId, useMemo, useRef, useState, type JSX, type KeyboardEvent as ReactKeyboardEvent, type Ref } from 'react';
import { bezierOf, kindOf, spell } from '../time/ease.ts';
import { useCommitHold } from './commit-hold.ts';
import type { Bezier, Ease } from '../time/types.ts';
import { readerOf, extentOf, traceEase, watchBox } from './ease-draw.ts';
import { easeLines, isKeys, EASE_KEYS, copyText, pasteEase } from './ease-menu.ts';
import { keySteps } from './key-steps.ts';
import type { MenuEntry } from './menu-lines.ts';
import { useEaseWords } from './use-ease-words.ts';
import { useMessages } from './messages-provider.ts';
import { joinRefs, ownEvents, useBrowserLayoutEffect } from './parts.ts';
import { DialField, type DialFieldProps } from './dial-field.ts';
import { writeValue } from './sums.ts';
import type { Commit } from './types.ts';
import { useLongPress } from './use-long-press.ts';
import { keepTyped } from './typing.ts';
import { useLatest, usePointerDrag, type DragAt, type DragEngineOptions } from './use-pointer-drag.ts';
import { isMenuKey, menuNamed, partMenu, placeAt, placeOf, useMenuPlace, Value } from './value.ts';
import { nextGesture } from './gesture.ts';
import { announce } from './announce.ts';

export type BezierPadProps = {
  ease: Ease;
  onInput?(ease: Ease, gesture: string): void;
  /** One gesture's end; see `ValueEvents.onCommit` (return `false` when you do not apply it). */
  onCommit(c: Commit<Ease>): void;
  onCancel?(from: Ease, gesture: string): void;
  /** Its accessible name. Default "Curve". */
  label?: string;
  /** Snap to thirds and level within 6 px. Default true; ⌃ frees one drag. */
  snap?: boolean;
  /** The four numbers under the pad. Default true. */
  numbers?: boolean;
  /** Several curves at once: the pad stands empty and says so. */
  mixed?: boolean;
  /** Its right-click menu; a default is given; false: none of its own. */
  menu?: readonly MenuEntry[] | false;
  /** Which easings may be pasted here, or set by a line of its own menu. Left out, every one. */
  allows?(ease: Ease): boolean;
  disabled?: boolean | string;
  ref?: Ref<HTMLDivElement>;
};

/** The pad's room inside its box, the default box, and how near a snap takes hold, in pixels. */
const ROOM = 12;
const FIRST = { w: 200, h: 132 } as const;
const SNAP_PX = 6;
/** The values the pad always shows past 0 and 1, and the margin kept round the curve and its handles. */
const PAST = 0.35;
const MARGIN = 0.1;
const LEAST_HIT = 11;
const Y_REACH = 4;

type Which = 0 | 1;
type Range = { low: number; high: number };
type Frame = { w: number; h: number; range: Range };
type Snapped = { x: number | null; y: number | null };

const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n));
const four = (n: number): number => Math.round(n * 10000) / 10000 + 0;
const two = (n: number): string => n.toFixed(2);

/** The values a pad shows for a curve: room past 0 and 1, and past the curve and its handles. */
function rangeFor(ease: Ease, handles: Bezier | null): Range {
  const [lo, hi] = extentOf(readerOf(), ease);
  const ys = handles ? [handles[1], handles[3]] : [];
  return { low: Math.min(-PAST, lo - MARGIN, ...ys.map((y) => y - MARGIN)), high: Math.max(1 + PAST, hi + MARGIN, ...ys.map((y) => y + MARGIN)) };
}

const xOf = (f: Frame, x: number): number => ROOM + x * (f.w - 2 * ROOM);
const yOf = (f: Frame, v: number): number => f.h - ROOM - ((v - f.range.low) / (f.range.high - f.range.low)) * (f.h - 2 * ROOM);
const shareX = (f: Frame, px: number): number => (px - ROOM) / (f.w - 2 * ROOM);
const shareY = (f: Frame, px: number): number => f.range.low + ((f.h - ROOM - px) / (f.h - 2 * ROOM)) * (f.range.high - f.range.low);

/** What the pad draws for a curve in a frame. */
function drawingOf(f: Frame, ease: Ease, handles: Bezier | null) {
  const curve = traceEase(readerOf(), ease, xOf(f, 0), xOf(f, 1), (v) => yOf(f, v)).d;
  if (!handles) return { curve, handles: null };
  return {
    curve,
    handles: [
      { x: xOf(f, handles[0]), y: yOf(f, handles[1]), cx: xOf(f, 0), cy: yOf(f, 0) },
      { x: xOf(f, handles[2]), y: yOf(f, handles[3]), cx: xOf(f, 1), cy: yOf(f, 1) },
    ] as const,
  };
}

/** Moves one handle of a curve to (x, y), held within 0 to 1 in time and ±4 in value. */
export function moveHandle(curve: Bezier, which: Which, x: number, y: number): Bezier {
  const nx = four(clamp(x, 0, 1));
  const ny = four(clamp(y, -Y_REACH, Y_REACH));
  return which === 0 ? [nx, ny, curve[2], curve[3]] : [curve[0], curve[1], nx, ny];
}

type Painter = (ease: Ease | null) => void;
/** Each pad's painter, by its root: a part that holds one draws a drag made beside it into it without a render. */
const painters = new WeakMap<Element, Painter>();

/**
 * Draws `ease` into the pad whose root is `root` now, outside React (every frame of a drag made beside the pad); null
 * draws what its props say again. Handles it shows follow a curve that has them. The next render draws from the props.
 */
export function paintPad(root: Element | null | undefined, ease: Ease | null): void {
  if (root) painters.get(root)?.(ease);
}

const NO_SNAP: Snapped = { x: null, y: null };

export function BezierPad(props: BezierPadProps): JSX.Element {
  const { snap = true, numbers = true, mixed = false, disabled = false } = props;
  // Drawn, and begun from: the easing given, or a commit of the pad's the application has not applied yet.
  const kept = useCommitHold<Ease>(() => pad.current?.ownerDocument.defaultView);
  const ease = kept.read(props.ease);
  const messages = useMessages();
  const words = useEaseWords();
  const label = props.label ?? words.curve;
  const latest = useLatest(props);
  const reason = useId();
  const kind = kindOf(ease);
  const handles = mixed ? null : bezierOf(ease);
  const off = Boolean(disabled);

  const root = useRef<HTMLDivElement | null>(null);
  // One for its life, so a ref of the consumer's is called as the pad comes and goes, not at every drawing.
  const rootRef = useMemo(() => joinRefs<HTMLDivElement | null>(root, props.ref), [props.ref]);
  const pad = useRef<HTMLDivElement | null>(null);
  const square = useRef<SVGRectElement | null>(null);
  const thirds = useRef<(SVGLineElement | null)[]>([null, null]);
  const curvePath = useRef<SVGPathElement | null>(null);
  const arms = useRef<(SVGLineElement | null)[]>([null, null]);
  const knobs = useRef<(SVGGElement | null)[]>([null, null]);
  const snapLine = useRef<SVGLineElement | null>(null);
  const numbersBox = useRef<HTMLDivElement | null>(null);
  const [box, setBox] = useState<{ w: number; h: number }>(FIRST);
  const boxNow = useRef(box);
  boxNow.current = box;
  const labelNow = useRef(label);
  labelNow.current = label;
  // Bumped at the end of every gesture, so what a drag drew by ref is drawn again from the props.
  const [, setSettled] = useState(0);
  const [held, setHeld] = useState<Which | null>(null);
  const menu = useMenuPlace();
  // With none, or none with a line in it, a hold, a right click and the menu keys are for what is round the pad.
  const noMenu = props.menu === false || props.menu?.length === 0;

  const range = useMemo(() => rangeFor(mixed ? 'linear' : ease, handles), [ease, mixed]);
  // While a handle moves, the range stands still, so the handle stays under the pointer.
  const frozen = useRef<Range | null>(null);
  const frame: Frame = { w: box.w, h: box.h, range: frozen.current ?? range };
  const drawing = drawingOf(frame, ease, handles);
  const curveDrawn = mixed ? '' : drawing.curve;

  useBrowserLayoutEffect(() => {
    const el = pad.current;
    if (!el) return;
    return watchBox(el, (w, hh) => {
      if (w > 0 && hh > 0) setBox((now) => (now.w === w && now.h === hh ? now : { w, h: hh }));
    });
  }, []);

  const doc = (): Document | undefined => pad.current?.ownerDocument;

  /** Draws the square and its thirds by ref: they stand where the range puts 0 and 1. */
  const paintSquare = (f: Frame): void => {
    const [top, foot] = [yOf(f, 1), yOf(f, 0)];
    square.current?.setAttribute('y', String(top));
    square.current?.setAttribute('height', String(Math.max(0, foot - top)));
    for (const line of thirds.current) {
      line?.setAttribute('y1', String(top));
      line?.setAttribute('y2', String(foot));
    }
  };
  /** Draws a curve by ref: the square it stands on, the path, the arms, the handles, the snap line and the numbers. */
  const paint = (curve: Bezier, f: Frame, snapped: Snapped, numbers = true): void => {
    const spelled = spell(curve);
    const d = drawingOf(f, spelled, curve);
    paintSquare(f);
    curvePath.current?.setAttribute('d', d.curve);
    d.handles?.forEach((p, i) => {
      const arm = arms.current[i];
      for (const [name, at] of [['x1', p.cx], ['y1', p.cy], ['x2', p.x], ['y2', p.y]] as const) arm?.setAttribute(name, String(at));
      knobs.current[i]?.setAttribute('transform', `translate(${p.x} ${p.y})`);
    });
    const line = snapLine.current;
    if (line) {
      if (snapped.x !== null) {
        const x = String(xOf(f, snapped.x));
        for (const [n, v] of [['x1', x], ['x2', x], ['y1', '0'], ['y2', String(f.h)]] as const) line.setAttribute(n, v);
        line.removeAttribute('data-off');
      } else if (snapped.y !== null) {
        const y = String(yOf(f, snapped.y));
        for (const [n, v] of [['x1', '0'], ['x2', String(f.w)], ['y1', y], ['y2', y]] as const) line.setAttribute(n, v);
        line.removeAttribute('data-off');
      } else line.setAttribute('data-off', '');
    }
    // Written as the fields write them at rest, so no figure changes its form as a gesture ends.
    const inputs = numbers ? numbersBox.current?.querySelectorAll('input') : undefined;
    const locale = doc()?.documentElement.lang;
    inputs?.forEach((input, i) => {
      input.value = writeValue(curve[i]!, { locale, decimals: 2, precision: 4 });
    });
    knobs.current.forEach((knob, i) => knob?.setAttribute('aria-valuetext', words.handleAt(two(curve[i * 2]!), two(curve[i * 2 + 1]!))));
  };

  // ------------------------------------------------------------------------------------- a handle's drag
  const drag = useRef<{ which: Which; from: Ease; back: () => Ease; start: Bezier; now: Bezier; frame: Frame } | null>(null);
  const hitRadius = (): number => {
    const el = pad.current;
    const hit = el ? parseFloat(el.ownerDocument.defaultView?.getComputedStyle(el).getPropertyValue('--pu-handle-hit') ?? '') : NaN;
    return Math.max(LEAST_HIT, Number.isFinite(hit) ? hit / 2 : 0);
  };
  const nearest = (at: DragAt): Which | null => {
    const d = drawingOf(frame, ease, handles);
    if (!d.handles) return null;
    const reach = hitRadius();
    let best: Which | null = null;
    let bestD = Infinity;
    d.handles.forEach((p, i) => {
      const dist = Math.hypot(at.x - p.x, at.y - p.y);
      if (dist <= reach && dist < bestD) {
        best = i as Which;
        bestD = dist;
      }
    });
    return best;
  };
  const end = (): void => {
    drag.current = null;
    frozen.current = null;
    setHeld(null);
    setSettled((n) => n + 1);
  };
  const taking: DragEngineOptions = {
    disabled: off || !handles,
    onPress: (at) => {
      const which = nearest(at);
      // What is typed (a number of its own above all) is kept first: the handle pressed is taken from where that leaves it.
      keepTyped(pad.current);
      const from = kept.read(latest.current.ease);
      const start = bezierOf(from);
      if (which === null || !start) return;
      const standing = from === ease ? frame.range : rangeFor(from, start);
      frozen.current = standing;
      drag.current = { which, from, back: kept.start(from), start, now: start, frame: { ...frame, range: standing } };
      setHeld(which);
    },
    onStart: () => drag.current !== null,
    onMove: (at) => {
      const d = drag.current;
      if (!d) return;
      const p = latest.current;
      let x = shareX(d.frame, at.x);
      let y = shareY(d.frame, at.y);
      const snapped: Snapped = { x: null, y: null };
      if ((p.snap ?? true) && !at.ctrlKey) {
        const unitX = d.frame.w - 2 * ROOM;
        for (const third of [1 / 3, 2 / 3]) if (Math.abs(x - third) * unitX <= SNAP_PX) snapped.x = x = third;
        const level = d.which === 0 ? 0 : 1;
        if (Math.abs(yOf(d.frame, y) - yOf(d.frame, level)) <= SNAP_PX) snapped.y = y = level;
      }
      d.now = moveHandle(d.start, d.which, x, y);
      paint(d.now, d.frame, snapped);
      p.onInput?.(spell(d.now), at.gesture);
    },
    onEnd: (at, moved) => {
      const d = drag.current;
      if (!d) return;
      end();
      if (!moved) return;
      const value = spell(d.now);
      // A drag that came back where it began is told as a cancel: one commit or one cancel a gesture.
      if (value === d.from) latest.current.onCancel?.(d.back(), at.gesture);
      else {
        kept.keep({ value, from: d.from });
        const taken = latest.current.onCommit({ value, from: d.from, gesture: at.gesture, label }) as unknown;
        kept.answer(taken);
        if (taken !== false) announce(words.handleAt(two(d.now[d.which * 2]!), two(d.now[d.which * 2 + 1]!)), doc());
      }
    },
    onCancel: (gesture) => {
      const d = drag.current;
      if (!d) return;
      paint(d.start, d.frame, NO_SNAP);
      end();
      latest.current.onCancel?.(d.back(), gesture);
    },
    // A handle is held from the press: let go when the press was a menu's, a swipe or a second finger's.
    onLapse: () => {
      if (drag.current) end();
    },
  };
  const dragging = usePointerDrag<HTMLDivElement>(taking);
  // After every render with no gesture going on, what a gesture painted by ref is painted again from the easing drawn
  // (what the application gives, or inside <HoldCommits> a commit it has not applied yet), as Value, the Dial and Handle
  // do: React redraws only what its props change, so a commit refused by leaving the easing as it was, or not applied,
  // would leave the handle where the gesture left it. Every gesture's end renders once, so this runs after it.
  const paintDrawn = (numbers: boolean): void => {
    if (handles) paint(handles, frame, NO_SNAP, numbers);
    else {
      paintSquare(frame);
      curvePath.current?.setAttribute('d', curveDrawn);
    }
  };
  useBrowserLayoutEffect(() => {
    if (!drag.current && !steps.live()) paintDrawn(false);
  });
  const painter = useLatest<Painter>((next) => {
    if (next === null) {
      paintDrawn(true);
      return;
    }
    const own = bezierOf(next);
    const f = { ...frame, range: rangeFor(next, own) };
    if (own) paint(own, f, NO_SNAP);
    else {
      paintSquare(f);
      curvePath.current?.setAttribute('d', drawingOf(f, next, null).curve);
    }
  });
  useBrowserLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    painters.set(el, (next) => painter.current(next));
    return () => void painters.delete(el);
  }, []);
  const padRef = useMemo(
    () => (el: HTMLDivElement | null) => {
      pad.current = el;
      return dragging.ref(el);
    },
    [dragging.ref],
  );

  // ------------------------------------------------------------------------------------------- the keys
  const steps = useMemo(
    () =>
      keySteps<Ease>(() => ({
        input: (value, gesture) => {
          const b = bezierOf(value);
          if (b) paint(b, { ...boxNow.current, range: frozen.current ?? rangeFor(value, b) }, NO_SNAP);
          latest.current.onInput?.(value, gesture);
        },
        commit: (c) => {
          setSettled((n) => n + 1);
          return latest.current.onCommit(c);
        },
        cancel: (from, gesture) => {
          setSettled((n) => n + 1);
          latest.current.onCancel?.(from, gesture);
        },
        label: () => labelNow.current,
        hold: kept,
      })),
    [],
  );
  const commitSet = (value: Ease, kindOfSet: 'set' | 'menu' = 'set'): void => {
    const from = kept.read(latest.current.ease);
    if (value === from || off) return;
    kept.keep({ value, from });
    kept.answer(props.onCommit({ value, from, gesture: nextGesture(kindOfSet), label }));
  };
  const onHandleKey = (which: Which) => (event: ReactKeyboardEvent<SVGGElement>) => {
    steps.heed(event);
    if (isMenuKey(event)) {
      if (noMenu) return;
      event.preventDefault();
      openMenu(placeAt(event.currentTarget));
      return;
    }
    if (event.key === 'Escape') {
      if (steps.cancel()) event.preventDefault();
      return;
    }
    if (off || !handles) return;
    if (isKeys(event, EASE_KEYS.copy, doc())) {
      event.preventDefault();
      copyText(ease, doc(), words.copied);
      return;
    }
    if (isKeys(event, EASE_KEYS.paste, doc())) {
      event.preventDefault();
      pasteEase(doc(), words, (e) => commitSet(e, 'menu'), props.allows);
      return;
    }
    const arrows: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
    const dir = arrows[event.key];
    if (!dir || event.metaKey || event.ctrlKey) return;
    event.preventDefault();
    const by = event.shiftKey ? 0.1 : event.altKey ? 0.001 : 0.01;
    steps.step(event.key, ease, (now) => {
      const b = bezierOf(now) ?? handles;
      return spell(moveHandle(b, which, b[which * 2]! + dir[0] * by, b[which * 2 + 1]! + dir[1] * by));
    }, event.repeat);
  };
  const onHandleKeyUp = (event: ReactKeyboardEvent<SVGGElement>) => {
    steps.heed(event);
    steps.release(event.key);
  };
  const toCorner = (which: Which): void => {
    if (!handles || off) return;
    commitSet(spell(moveHandle(handles, which, which, which)));
  };

  // ------------------------------------------------------------------------------------------- the menu
  const opener = useRef<HTMLElement | null>(null);
  const openMenu = (place: Parameters<typeof menu.open>[0]): void => {
    opener.current = doc()?.activeElement instanceof HTMLElement ? (doc()!.activeElement as HTMLElement) : pad.current;
    menu.open(place);
  };
  // A number of its own is a value inside it, the deeper thing: its press, its hold and its right click are the
  // number's (its menu, or the field's while it is typed in), never the pad's as well.
  const inNumber = (target: EventTarget | null): boolean => Boolean((target as Element | null)?.closest?.('.pu-value'));
  const { handlers: hold } = useLongPress(
    (at) => {
      if (at.pointerType !== 'mouse') dragging.cancel();
      openMenu(placeOf(at));
    },
    { accept: (at) => !inNumber(at.target) },
  );
  const press = {
    ...hold,
    onContextMenu: (event: Parameters<typeof hold.onContextMenu>[0]) => {
      if (event.defaultPrevented || inNumber(event.target)) return;
      hold.onContextMenu(event);
    },
  };

  // ------------------------------------------------------------------------------------------- drawing
  // A number's gesture began from the easing in force at its first input: what its commit names as from.
  const numberFrom = useRef<{ gesture: string; ease: Ease; back: () => Ease } | null>(null);
  const withNumber = (i: number, v: number): Ease => {
    const next = [...(handles ?? [0, 0, 1, 1])] as [number, number, number, number];
    next[i] = v;
    return spell(next);
  };
  const value4 = (i: number, prefix: string, min: number, max: number) => {
    const given: DialFieldProps = {
      label: `${label} ${prefix}`,
      prefix,
      value: handles ? handles[i]! : 0,
      min,
      max,
      step: 0.01,
      precision: 4,
      resetValue: [0, 0, 1, 1][i]!,
      onInput: (v, gesture) => {
        if (numberFrom.current?.gesture !== gesture) {
          const ease = kept.read(latest.current.ease);
          numberFrom.current = { gesture, ease, back: kept.start(ease) };
        }
        latest.current.onInput?.(withNumber(i, v), gesture);
      },
      onCommit: (c) => {
        const begun = numberFrom.current?.gesture === c.gesture ? numberFrom.current : null;
        const from = begun ? begun.ease : kept.read(latest.current.ease);
        numberFrom.current = null;
        const value = withNumber(i, c.value);
        if (value === from) {
          if (begun) latest.current.onCancel?.(begun.back(), c.gesture);
        } else {
          kept.keep({ value, from });
          const answer = latest.current.onCommit({ value, from, gesture: c.gesture, label });
          kept.answer(answer);
          // The number's own field hears the answer too.
          return answer;
        }
      },
      onCancel: (_from, gesture) => {
        const begun = numberFrom.current?.gesture === gesture ? numberFrom.current : null;
        numberFrom.current = null;
        latest.current.onCancel?.(begun ? begun.back() : kept.read(latest.current.ease), gesture);
      },
    };
    if (disabled) given.disabled = disabled;
    return h(DialField, { key: prefix, ...given });
  };

  const handleNames = [words.handleLeaving, words.handleArriving];
  const svgChildren = [
    h('rect', { key: 'box', ref: square, className: 'pu-bezierpad__box', x: xOf(frame, 0), y: yOf(frame, 1), width: Math.max(0, xOf(frame, 1) - xOf(frame, 0)), height: Math.max(0, yOf(frame, 0) - yOf(frame, 1)) }),
    ...[1 / 3, 2 / 3].map((t, i) => h('line', { key: `grid${t}`, ref: (el: SVGLineElement | null) => void (thirds.current[i] = el), className: 'pu-bezierpad__grid', x1: xOf(frame, t), x2: xOf(frame, t), y1: yOf(frame, 1), y2: yOf(frame, 0) })),
    h('line', { key: 'snap', ref: snapLine, className: 'pu-bezierpad__snap', 'data-off': '', x1: 0, x2: 0, y1: 0, y2: 0 }),
    ...(drawing.handles
      ? drawing.handles.map((p, i) =>
          h('line', { key: `arm${i}`, ref: (el: SVGLineElement | null) => void (arms.current[i] = el), className: 'pu-bezierpad__arm', x1: p.cx, y1: p.cy, x2: p.x, y2: p.y }),
        )
      : []),
    h('path', { key: 'curve', ref: curvePath, className: 'pu-bezierpad__curve', d: curveDrawn }),
    ...(drawing.handles && handles
      ? drawing.handles.map((p, i) => {
          const which = i as Which;
          return h(
            'g',
            {
              key: `handle${i}`,
              ref: (el: SVGGElement | null) => void (knobs.current[i] = el),
              className: 'pu-bezierpad__handle',
              transform: `translate(${p.x} ${p.y})`,
              role: 'slider',
              tabIndex: disabled === true ? -1 : 0,
              'aria-label': handleNames[i],
              'aria-valuemin': 0,
              'aria-valuemax': 1,
              'aria-valuenow': handles[which * 2],
              'aria-valuetext': words.handleAt(two(handles[which * 2]!), two(handles[which * 2 + 1]!)),
              'aria-disabled': off || undefined,
              'aria-describedby': typeof disabled === 'string' ? reason : undefined,
              'data-held': held === which ? '' : undefined,
              'data-pu-cursor': off ? undefined : 'arrow',
              onKeyDown: onHandleKey(which),
              onKeyUp: onHandleKeyUp,
              onBlur: () => steps.leave(),
              onDoubleClick: () => toCorner(which),
            },
            h('circle', { className: 'pu-bezierpad__hit' }),
            h('circle', { className: 'pu-bezierpad__ring' }),
            h('circle', { className: 'pu-bezierpad__knob' }),
          );
        })
      : []),
  ];

  const menuLines = props.menu || easeLines({
    ease,
    words,
    doc,
    disabled: off,
    mixed,
    set: (e) => commitSet(e, 'menu'),
    allows: props.allows,
  });

  const note = h('p', { className: 'pu-bezierpad__note' }, mixed ? messages.mixed : (words.notACurve[kind as keyof typeof words.notACurve] ?? words.kindNames[kind]));
  return h(
    Fragment,
    null,
    h(
      'div',
      {
        ref: rootRef,
        className: 'pu-bezierpad',
        role: 'group',
        'aria-label': label,
        'aria-describedby': typeof disabled === 'string' ? reason : undefined,
        'data-kind': mixed ? undefined : kind,
        'data-mixed': mixed ? '' : undefined,
        'data-dragging': held !== null ? '' : undefined,
        'data-disabled': off ? '' : undefined,
        // Only its own: a press or a right click inside a number's dial (drawn elsewhere) is not the pad's.
        ...(off || noMenu ? {} : ownEvents(press)),
      },
      h(
        'div',
        { ref: padRef, className: 'pu-bezierpad__pad' },
        h('svg', { className: 'pu-bezierpad__svg', viewBox: `0 0 ${box.w} ${box.h}`, 'aria-hidden': drawing.handles ? undefined : true }, svgChildren),
        handles || numbers ? null : note,
      ),
      // The numbers' row keeps its room whatever the easing is: a spring, steps or hold say what they are in it, so
      // nothing below the pad moves when it shows another easing (a preset rested on in a library under it).
      numbers
        ? h(
            'div',
            // Left to right in any page, and told so: its fields put their letters and their room where the page's direction says.
            { ref: numbersBox, className: 'pu-bezierpad__numbers', dir: 'ltr', 'data-note': handles ? undefined : '' },
            handles ? [value4(0, 'x1', 0, 1), value4(1, 'y1', -Y_REACH, Y_REACH), value4(2, 'x2', 0, 1), value4(3, 'y2', -Y_REACH, Y_REACH)] : note,
          )
        : null,
      typeof disabled === 'string' ? h('span', { id: reason, className: 'pu-bezierpad__reason' }, disabled) : null,
    ),
    menu.place ? partMenu(menuLines, menu.place, menuNamed(messages, label), opener.current, menu.close) : null,
  );
}
