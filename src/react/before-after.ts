'use client';
// Two pictures of one thing over each other, before and after, parted by a line: before from its start to the line, after
// from the line to its end. The line is moved by a press or a drag anywhere across it and by the arrow keys, and how much
// is before is said to a screen reader. On a tile or a card (`follow`) there is nothing to hold: the thing stands as it is
// after, and while a mouse or a pen is over it the line is under the pointer; a press there stays the tile's.
//
// The pictures are the consumer's, and neither is drawn again as the line moves: each is cut at the line by style, so one
// that is clear in places never shows the other through it.
import { createElement as h, useRef, useState, type CSSProperties, type JSX, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode, type Ref } from 'react';
import { ChevronLeftIcon, ChevronRightIcon } from '../icons/icons.ts';
import { isRtl } from './float.ts';
import { useLookingMessages } from './looking-messages.ts';
import { joinRefs } from './parts.ts';
import { usePointerDrag } from './use-pointer-drag.ts';

export type BeforeAfterProps = {
  /** The thing without what is shown, and with it: a picture each (an `img`, a canvas, anything), drawn over the whole of it. */
  before: ReactNode;
  after: ReactNode;
  /** What it is of, for a screen reader: "Glow". */
  label?: string;
  /** How much of it is before, from its start: 0 to 1. Left out, it keeps that itself, from `defaultShare`. */
  share?: number;
  /** Default 0.5; with `follow` 0, which is the thing as it is after, whole. */
  defaultShare?: number;
  /** As the line moves, at most once a frame. Not told of a line that follows the pointer. */
  onShare?(share: number): void;
  /** On a tile or a card, whose press is its own: no handle. The line is under a mouse or a pen while that is over it, and
   *  goes back as it leaves. */
  follow?: boolean;
  ref?: Ref<HTMLDivElement>;
};

/** A press this near the line holds it where it was taken (px). */
const REACH = 22;

const hold = (share: number): number => (Number.isFinite(share) ? Math.min(1, Math.max(0, share)) : 0.5);
/** Ten thousandths: finer than a pixel of any picture. */
const clean = (share: number): number => hold(Math.round(share * 1e4) / 1e4);

/** Two pictures of one thing, before and after, and the line between them that a person moves. */
export function BeforeAfter(props: BeforeAfterProps): JSX.Element {
  const { follow = false } = props;
  const words = useLookingMessages();
  const root = useRef<HTMLDivElement | null>(null);
  const [own, setOwn] = useState(() => hold(props.defaultShare ?? (follow ? 0 : 0.5)));
  const rests = hold(props.share ?? own);
  const [under, setUnder] = useState<number | null>(null);
  const at = follow ? (under ?? rests) : rests;

  // Where it was last put: told once, however late the application draws it there.
  const put = useRef(at);
  put.current = at;
  const go = (to: number): void => {
    const next = clean(to);
    if (next === put.current) return;
    put.current = next;
    if (props.share === undefined) setOwn(next);
    props.onShare?.(next);
  };

  /** A share across the picture, from its start whichever side that is. */
  const along = (x: number): number => (isRtl(root.current) ? 1 - x : x);
  // Where the line was as it was taken, and how far from it: held near, it does not jump to the pointer.
  const taken = useRef({ from: 0, off: 0, near: false });
  const drag = usePointerDrag<HTMLDivElement>({
    units: 'share',
    axis: 'x',
    onPress: (p) => {
      const x = along(p.x);
      const near = Math.abs(x - at) * (root.current?.offsetWidth ?? 0) <= REACH;
      taken.current = { from: at, off: near ? at - x : 0, near };
      // A finger's press may yet be a scroll: the line waits for the drag, or for the finger to lift.
      if (!near && p.pointerType !== 'touch') go(x);
    },
    onMove: (p) => go(along(p.x) + taken.current.off),
    onEnd: (p, moved) => {
      if (!moved && !taken.current.near) go(along(p.x));
    },
    onCancel: () => go(taken.current.from),
  });

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const rtl = isRtl(event.currentTarget);
    const step = event.shiftKey ? 0.1 : 0.01;
    const to: Record<string, number> = {
      [rtl ? 'ArrowLeft' : 'ArrowRight']: at + step,
      [rtl ? 'ArrowRight' : 'ArrowLeft']: at - step,
      ArrowUp: at + step,
      ArrowDown: at - step,
      PageUp: at + 0.1,
      PageDown: at - 0.1,
      Home: 0,
      End: 1,
    };
    const next = to[event.key];
    if (next === undefined) return;
    event.preventDefault();
    go(next);
  };

  // While what it stands in scrolls, what passes under a resting pointer does not follow it (library-browser.ts).
  const over = (event: ReactPointerEvent<HTMLDivElement>): void => {
    const el = event.currentTarget;
    const box = el.getBoundingClientRect();
    if (event.pointerType === 'touch' || !(box.width > 0) || el.closest('[data-scrolling]')) return;
    setUnder(clean(along((event.clientX - box.left) / box.width)));
  };

  const line = h(
    'span',
    { className: 'pu-beforeafter__line', 'aria-hidden': true },
    h('span', { className: 'pu-beforeafter__word' }, words.before),
    h('span', { className: 'pu-beforeafter__word' }, words.after),
    follow ? null : h('span', { className: 'pu-beforeafter__grip' }, h(ChevronLeftIcon), h(ChevronRightIcon)),
  );
  const percent = Math.round(at * 100);
  return h(
    'div',
    {
      ref: joinRefs(root, props.ref),
      className: 'pu-beforeafter',
      role: props.label ? 'group' : undefined,
      'aria-label': props.label,
      'data-follow': follow ? (under === null ? 'rests' : 'over') : undefined,
      // One side alone is seen, and there is no line between two.
      'data-whole': follow && (at === 0 || at === 1) ? '' : undefined,
      style: { '--pu-beforeafter-at': String(at) } as CSSProperties,
      ...(follow ? { onPointerMove: over, onPointerLeave: () => setUnder(null) } : {}),
    },
    h('div', { className: 'pu-beforeafter__side', role: 'group', 'aria-label': words.before, 'aria-hidden': follow || undefined }, props.before),
    h('div', { className: 'pu-beforeafter__side', role: 'group', 'aria-label': words.after }, props.after),
    follow
      ? line
      : h(
          'div',
          {
            ref: drag.ref,
            className: 'pu-beforeafter__slider',
            role: 'slider',
            tabIndex: 0,
            'aria-label': words.beforeAfter,
            'aria-valuemin': 0,
            'aria-valuemax': 100,
            'aria-valuenow': percent,
            'aria-valuetext': words.shareBefore(percent),
            onKeyDown,
          },
          line,
        ),
  );
}
