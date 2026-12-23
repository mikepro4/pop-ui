'use client';
// The bars of a stagger's pad: one a piece, from its start for as long as a piece takes, under a line as long as the
// spread. Past forty pieces they have no room, and each is a tick on one line, so four hundred still read. One listbox:
// ↑ ↓ choose a piece, and so does a press. A bar pulled sideways, or walked by ← →, bends the pace through its piece's
// start (stagger-draw.ts); the others follow, and the one in hand carries its start in a tag.
//
// The whole of it is one target, so a finger needs no aim: a press is the piece's whose row is nearest, or past forty
// the tick's nearest across. Up and down a finger scrolls the page through it. While a gesture goes on the bars are
// moved by ref, and the seconds they are drawn over stand still, so the one in hand stays under the pointer.
import { createElement as h, useEffect, useId, useMemo, useRef, useState, type JSX, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import type { Stagger } from '../time/stagger.ts';
import type { Ease } from '../time/types.ts';
import { sameData } from './commit-hold.ts';
import { watchBox } from './ease-draw.ts';
import { keySteps } from './key-steps.ts';
import { useMotionMessages } from './motion-messages.ts';
import { useBrowserLayoutEffect } from './parts.ts';
import { across, barsOf, BARS_MOST, eachOf, pieceNear, pullOf, startAt, ticksOf, walkOf, type Bars } from './stagger-draw.ts';
import { stepFactor } from './sums.ts';
import { Tooltip } from './tooltip.ts';
import { useLatest, usePointerDrag } from './use-pointer-drag.ts';
import type { Whole, WholeValue } from './whole-value.ts';

export type StaggerBarsProps = {
  run: Whole<Stagger>;
  reached: WholeValue<Stagger>['reached'];
  /** What is drawn with no gesture in hand. */
  stagger: Stagger;
  count: number;
  each: number | undefined;
  nameOf(piece: number): string;
  /** A start in the page's own figures: "0.12". */
  written(seconds: number): string;
  /** Several staggers at once: no bars, and no room for them. */
  mixed: boolean;
  off: boolean;
  describedBy: string | undefined;
  /** Where the pad tells the bars what a gesture has reached, whichever control it is made in. */
  hears: { current: (next: Stagger) => void };
  /** Where the pad takes back a press on the bars that turned out to be a hold for its menu. */
  letGo: { current: () => void };
  /** The piece whose bar made the commit being told: its start is said with it. */
  moved: { current: number | null };
};

/** One frame at the timeline's own rate when nothing says another: a key's step. */
const FRAME = 1 / 30;
/** The rest before a bar's name shows, as every tooltip's. */
const NAME_MS = 350;
/** How near across a tick has to be to the pointer, or to a finger, in pixels. */
const NEAR = { mouse: 11, finger: 22 } as const;
/** The width ticks are drawn for until their own is known. */
const FIRST_W = 320;
/** A bar is this wide at the least, and a tick always, in pixels: also for pieces that take no time. */
const LEAST = { bar: 4, tick: 1 } as const;

/** Whether what has the focus was reached by the keyboard. */
function byKeyboard(el: Element): boolean {
  try {
    return el.matches(':focus-visible');
  } catch {
    return false;
  }
}

type Hand = { piece: number; finger: boolean };
type Grip = { from: Stagger; now: Stagger; pull: (to: number) => Ease; here: number; spread: number; x: number; dx: number };

export function StaggerBars(props: StaggerBarsProps): JSX.Element {
  const { run, count, each, mixed, off } = props;
  // Read at every drawing of its own: the bars are drawn again as one is taken in hand, with the gesture under way.
  const stagger = props.reached.current ?? props.stagger;
  const words = useMotionMessages();
  const id = useId();
  const whole = useRef<HTMLDivElement | null>(null);
  const box = useRef<HTMLDivElement | null>(null);
  const rows = useRef<HTMLDivElement | null>(null);
  const line = useRef<HTMLDivElement | null>(null);
  const tag = useRef<HTMLSpanElement | null>(null);
  const paths = useRef<(SVGPathElement | null)[]>([]);
  const [width, setWidth] = useState(FIRST_W);
  const [chosenAt, setChosen] = useState<number | null>(null);
  /** The piece under the pointer, and whether it has rested there for its name. */
  const [over, setOver] = useState<number | null>(null);
  const [rested, setRested] = useState(false);
  /** The keyboard is on the bars: the chosen one says its name at once. */
  const [byKeys, setByKeys] = useState(false);
  const [hand, setHand] = useState<Hand | null>(null);
  const latest = useLatest(props);

  const ticks = count > BARS_MOST;
  const still = off || mixed || count === 0;
  const chosen = chosenAt !== null && chosenAt < count ? chosenAt : null;
  /** The seconds the width stands for, kept while a bar is in the pointer's hand. */
  const axis = useRef<number | null>(null);
  const barsNow = (at: Stagger): Bars => {
    const bars = barsOf(at, count, each);
    return axis.current === null ? bars : { ...bars, total: axis.current };
  };
  const bars = barsNow(stagger);
  const long = across(eachOf(each), bars);
  /** The room at the right for what the least width of the last bar takes over its length: it ends inside the edge. */
  const spare = (length: string): string => `max(0px, ${ticks ? LEAST.tick : LEAST.bar}px - ${length})`;

  // --------------------------------------------------------------------------------------------- drawing by ref
  const draw = (next: Stagger): void => {
    if (mixed) return;
    const at = barsNow(next);
    const length = across(eachOf(each), at);
    if (whole.current) whole.current.style.paddingInlineEnd = spare(length);
    if (line.current) line.current.style.width = across(at.spread, at);
    for (const el of rows.current?.querySelectorAll<HTMLElement>('[data-piece]') ?? []) {
      el.style.left = across(at.starts[Number(el.dataset.piece)] ?? 0, at);
      if (!ticks) el.style.width = length;
    }
    if (ticks) ticksOf(at, width, 1).forEach((d, i) => paths.current[i]?.setAttribute('d', d));
    if (tag.current && hand) {
      tag.current.style.left = across(at.starts[hand.piece] ?? 0, at);
      tag.current.textContent = words.startTag(props.written(at.starts[hand.piece] ?? 0));
    }
  };
  const drawer = useLatest(draw);
  // After every render, as every part whose gestures are drawn by ref: React writes only what its props change.
  useBrowserLayoutEffect(() => {
    props.hears.current = (next) => drawer.current(next);
    props.letGo.current = drag.cancel;
    draw(stagger);
  });
  useBrowserLayoutEffect(() => (rows.current && ticks ? watchBox(rows.current, (w) => w > 0 && setWidth(w)) : undefined), [ticks]);

  // -------------------------------------------------------------------------------------------- the piece in hand
  /** The piece a press or a rest is on; null where a tick is not near enough. */
  const pieceAt = (event: { clientX: number; clientY: number; pointerType: string }): number | null => {
    const edge = rows.current?.getBoundingClientRect();
    if (still || !edge) return null;
    if (!ticks) return Math.max(0, Math.min(count - 1, Math.floor(((event.clientY - edge.top) / (edge.height || 1)) * count)));
    const seconds = ((event.clientX - edge.left) / (edge.width || 1)) * bars.total;
    const near = pieceNear(bars, seconds);
    const reach = event.pointerType === 'touch' ? NEAR.finger : NEAR.mouse;
    return (Math.abs(bars.starts[near]! - seconds) / bars.total) * edge.width <= reach ? near : null;
  };
  /** The piece under the last press, and the one of the press that is being followed: another pointer's is not. */
  const under = useRef<number | null>(null);
  const pressed = useRef<number | null>(null);
  const grip = useRef<Grip | null>(null);
  const open = (): void => {
    grip.current = null;
    axis.current = null;
    setHand(null);
  };
  /** A bar's own commit: what is said of it begins with the piece. */
  const commit = (next: Stagger, gesture: string, piece: number): unknown => {
    props.moved.current = piece;
    const result = run.commit(next, gesture);
    if (result === false) props.moved.current = null;
    return result;
  };

  const drag = usePointerDrag<HTMLDivElement>({
    axis: 'x',
    disabled: still,
    onPress: () => {
      pressed.current = under.current;
    },
    // Pressed near no tick, a drag is nobody's: it keeps nothing still being typed.
    accept: () => pressed.current !== null,
    onStart: (at) => {
      const piece = pressed.current;
      const from = piece === null ? null : run.take(at.gesture);
      if (piece === null || from === null) return false;
      const { shares, spread, total } = barsOf(from, count, each);
      grip.current = { from, now: from, pull: pullOf(from.pace, shares[piece]!), here: startAt(from.pace, shares[piece]!), spread, x: 0, dx: 0 };
      axis.current = total;
      setChosen(piece);
      setHand({ piece, finger: at.pointerType === 'touch' });
      return true;
    },
    onMove: (at) => {
      const g = grip.current;
      const wide = box.current?.offsetWidth;
      // No width: several staggers are shown since the press, and no bars.
      if (!g || g.spread <= 0 || !wide) return;
      // ⌥ makes the travel ten times finer.
      g.x += (at.dx - g.dx) * Math.min(1, stepFactor(at));
      g.dx = at.dx;
      const seconds = (g.x / wide) * axis.current!;
      const pace = g.pull(Math.max(0, g.here + seconds / g.spread));
      if (pace === g.now.pace) return;
      g.now = { ...g.from, pace };
      run.input(g.now, at.gesture);
    },
    onEnd: (at, moved) => {
      const g = grip.current;
      const piece = pressed.current;
      open();
      if (!moved) setChosen(piece);
      else if (g && piece !== null) commit(g.now, at.gesture, piece);
    },
    onCancel: (gesture) => {
      open();
      run.cancel(gesture);
    },
  });
  const boxRef = useMemo(
    () => (el: HTMLDivElement | null) => {
      box.current = el;
      return drag.ref(el);
    },
    [drag.ref],
  );

  // ------------------------------------------------------------------------------------------------- the keys
  const walk = useRef<{ from: Stagger; by: ((steps: number) => Ease) | null }>({ from: stagger, by: null });
  const steps = useMemo(
    () =>
      keySteps<Stagger>(() => ({
        input: (next, gesture) => run.input(next, gesture),
        commit: (c) => {
          open();
          return commit(c.value, c.gesture, walked.current);
        },
        cancel: (_from, gesture) => {
          open();
          run.cancel(gesture);
        },
        label: () => '',
        same: sameData,
      })),
    [],
  );
  /** The piece the keys last walked. */
  const walked = useRef(0);
  const choose = (piece: number): void => {
    steps.leave();
    setChosen(Math.max(0, Math.min(count - 1, piece)));
  };
  const onKeyDown = (event: ReactKeyboardEvent<HTMLElement>): void => {
    steps.heed(event);
    const { key } = event;
    if (key === 'Escape') {
      // A held key taken back; or the name put away, which a control's own tooltip gives Esc first.
      if (steps.cancel() || byKeys) event.preventDefault();
      setByKeys(false);
      return;
    }
    if (still || event.defaultPrevented || event.metaKey || event.ctrlKey || !/^(Arrow|Home$|End$)/.test(key)) return;
    event.preventDefault();
    setByKeys(true);
    const at = chosen ?? -1;
    const to = { ArrowUp: at - 1, ArrowDown: at + 1, Home: 0, End: count - 1 }[key];
    if (to !== undefined || at < 0) {
      choose(to ?? 0);
      return;
    }
    if (!steps.live()) {
      const from = run.now();
      const { shares, spread } = barsOf(from, count, each);
      walk.current = { from, by: spread > 0 ? walkOf(from.pace, shares[at]!, FRAME / spread) : null };
    }
    const pace = walk.current.by?.((key === 'ArrowRight' ? 1 : -1) * stepFactor(event));
    // A piece the pace cannot move (the first and the last to start): nothing begins.
    if (pace === undefined || (!steps.live() && pace === walk.current.from.pace)) return;
    walked.current = at;
    steps.step(key, walk.current.from, (now) => ({ ...now, pace }), event.repeat);
    if (steps.live()) setHand({ piece: at, finger: false });
  };

  // ------------------------------------------------------------------------------------------- a rest, a name
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const rest = (piece: number | null): void => {
    if (piece !== over) setOver(piece);
    if (piece !== null) timer.current ??= setTimeout(() => setRested(true), NAME_MS);
    else {
      clearTimeout(timer.current);
      timer.current = undefined;
      setRested(false);
    }
  };
  const hover = (event: ReactPointerEvent<HTMLElement>): void => {
    if (event.pointerType !== 'touch' && !hand) rest(pieceAt(event));
  };
  const named = hand ? null : byKeys ? chosen : rested ? over : null;

  // --------------------------------------------------------------------------------------------------- drawing
  const optionId = (piece: number): string => `${id}-${piece}`;
  const said = (piece: number): string => props.written(bars.starts[piece] ?? 0);
  const bar = (piece: number, more: Record<string, unknown> = {}): JSX.Element =>
    h('span', {
      className: 'pu-staggerpad__bar',
      'data-piece': piece,
      'data-chosen': piece === chosen ? '' : undefined,
      'data-over': piece === over ? '' : undefined,
      style: { left: across(bars.starts[piece] ?? 0, bars), ...(ticks ? {} : { width: long }) },
      ...more,
    });
  const option = (piece: number): JSX.Element =>
    h(
      'div',
      {
        key: piece,
        id: optionId(piece),
        className: 'pu-staggerpad__piece',
        role: 'option',
        'aria-label': words.pieceStarts(props.nameOf(piece), said(piece)),
        'aria-selected': piece === chosen,
        ...(ticks ? { 'aria-posinset': piece + 1, 'aria-setsize': count } : {}),
      },
      // Ticks are drawn as one: the piece's own is there only once it is chosen.
      !ticks || piece === chosen ? bar(piece) : null,
    );
  /** Where a piece's row stands down the rows, as a share of them. */
  const down = (piece: number): { top?: string; height?: string } => (ticks ? {} : { top: `${(piece / count) * 100}%`, height: `${100 / count}%` });
  const pieces = mixed ? [] : ticks ? [chosen ?? 0] : Array.from({ length: count }, (_, i) => i);

  return h(
    'div',
    { ref: whole, className: 'pu-staggerpad__starts', 'data-form': ticks ? 'ticks' : 'bars', hidden: mixed, style: { paddingInlineEnd: spare(long) } },
    h('div', { ref: line, className: 'pu-staggerpad__spread', 'aria-hidden': true, style: { width: across(bars.spread, bars) } }),
    h(
      'div',
      {
        ref: boxRef,
        className: 'pu-staggerpad__bars',
        role: 'listbox',
        // With nothing to choose in it no stop of the keyboard's, unless it is off and says why.
        tabIndex: off ? (props.describedBy ? 0 : -1) : still ? -1 : 0,
        'aria-label': words.starts,
        'aria-describedby': props.describedBy,
        'aria-disabled': off || undefined,
        'aria-activedescendant': chosen === null || mixed ? undefined : optionId(chosen),
        'data-pu-cursor': still ? undefined : 'arrow',
        onPointerDownCapture: (event: ReactPointerEvent<HTMLElement>) => {
          under.current = pieceAt(event);
          // Its name goes as it is pressed, and comes back once the pointer has left.
          clearTimeout(timer.current);
          setRested(false);
          setByKeys(false);
        },
        onPointerMove: hover,
        onPointerLeave: () => rest(null),
        onFocus: (event: { currentTarget: HTMLElement }) => {
          if (still || !byKeyboard(event.currentTarget)) return;
          if (chosen === null) setChosen(0);
          setByKeys(true);
        },
        onBlur: () => {
          setByKeys(false);
          steps.leave();
        },
        onKeyDown,
        onKeyUp: (event: ReactKeyboardEvent<HTMLElement>) => {
          steps.heed(event);
          steps.release(event.key);
        },
      },
      h(
        'div',
        { ref: rows, className: 'pu-staggerpad__rows', role: 'presentation' },
        ticks && !mixed
          ? h(
              'svg',
              { className: 'pu-staggerpad__ticks', viewBox: `0 0 ${width} 1`, preserveAspectRatio: 'none', 'aria-hidden': true, focusable: 'false' },
              ticksOf(bars, width, 1).map((d, i) => h('path', { key: i, ref: (el: SVGPathElement | null) => void (paths.current[i] = el), d })),
            )
          : null,
        pieces.map(option),
        ticks && over !== null && over !== chosen ? bar(over, { key: 'over', 'aria-hidden': true }) : null,
        named === null
          ? null
          : h(Tooltip, {
              label: props.nameOf(named),
              more: words.startsAt(said(named)),
              kind: 'label',
              open: true,
              children: h('span', { className: 'pu-staggerpad__spot', 'aria-hidden': true, style: { left: across(bars.starts[named] ?? 0, bars), ...(ticks ? {} : { width: long }), ...down(named) } }),
            }),
        hand
          ? h('span', { ref: tag, className: 'pu-staggerpad__tag', 'aria-hidden': true, 'data-finger': hand.finger ? '' : undefined, style: { left: across(bars.starts[hand.piece] ?? 0, bars), top: down(hand.piece).top } }, words.startTag(said(hand.piece)))
          : null,
      ),
    ),
  );
}
