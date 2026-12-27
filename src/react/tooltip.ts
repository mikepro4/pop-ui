'use client';
// A control's name, its key and, when wanted, one sentence of what it does: shown after the pointer rests on the
// control, at once on focus from the keyboard, never on a touch. It wraps its one child, giving it a ref and, while
// it shows, an accessible description (no element of its own round the child, no handler of the child replaced): it
// hears the control through listeners on the control itself. It draws itself at the end of the body, beside the
// control on the side asked for or the one that fits, takes no press, and goes with Esc, a press, the first thing typed in
// its control, a scroll that moves its control or a change of the window's size. A control that is moved by anything else
// takes it along.
import { cloneElement, createElement, Fragment, useEffect, useId, useMemo, useRef, useState, type JSX, type ReactElement, type Ref } from 'react';
import { createPortal } from 'react-dom';
import { edgesOf, followScope, isRtl, standBeside, watchMove, watchPlace } from './float.ts';
import { isGivenBack } from './focus.ts';
import { keyTiles, useKeyPlatform } from './key-hint.ts';
import { justEscaped, useLayer } from './layers.ts';
import { typedFieldAt } from './menu-host.ts';
import { joinRefs, useBrowserLayoutEffect, type Align, type Side } from './parts.ts';

export type TooltipProps = {
  /** The control's name: one or two words. */
  label: string;
  /** As the key table writes them: "⇧ ⌘ Z". Shown as the platform writes them. */
  keys?: string;
  /** Their spelling off a Mac, where it is not the one the rule gives: "Ctrl C" for a key of both ⌃ and ⌘. */
  otherKeys?: string;
  /**
   * One sentence of what it does. Or lines under the name, each with its keys if it has them: what a part says about
   * itself in several lines (a row's name: "Add a keyframe" with K, then its sentence, then why it is disabled).
   */
  more?: string | readonly TooltipLine[];
  /** A side, or the start or end of the line as the control's direction reads it (start is the left in a left-to-right
   *  page, the right in a right-to-left one). Default top. */
  side?: Side | 'start' | 'end';
  align?: Align;
  /**
   * Where it goes when the side asked for has no room, in place of the side facing it: for a control whose facing side
   * holds something it must not cover (a row's name: below it, rather than over the row's own control).
   */
  fallback?: Side;
  /** The rest before it shows, in ms. Default 350. */
  delay?: number;
  /** label: it repeats the control's own name (an icon button), so it is not read twice. description (the default):
   *  joined to the control by aria-describedby while it shows. */
  kind?: 'label' | 'description';
  disabled?: boolean;
  /** Shown whatever the pointer does (an icon button's name after a long press), or never when false. */
  open?: boolean;
  /** The one element it belongs to; it must take a ref and pass its props on. */
  children: ReactElement;
};

/** Written on a bar not much taller than its controls (a toast): a tooltip over or under one of them clears the whole bar,
 *  and does not end on its edge. */
export const TIP_CLEARS = 'data-pu-tip-clears';

/** A line under a tooltip's name: words, or words with the keys that do them. */
export type TooltipLine = string | { words: string; keys?: string; otherKeys?: string };

/** Along a row: how long after the last tooltip went the next one still shows without a wait. */
const WARM_MS = 400;
/** The tooltips showing now, and when the last one went: shared by every tooltip of the page. And where a control was
 *  pressed last: what comes under a pointer that has not moved since (a window that opens there) was not pointed at. */
const row: { showing: number; wentAt: number; pressed: { x: number; y: number } | null } = { showing: 0, wentAt: Number.NEGATIVE_INFINITY, pressed: null };
/** Whether the pointer is where it pressed. (An event a program makes is taken at its word.) */
const hasStayed = ({ isTrusted, clientX, clientY }: PointerEvent): boolean => isTrusted && row.pressed?.x === clientX && row.pressed.y === clientY;
/** What a person did last in a window that has tooltips: a key is a way to a control. A press is none, nor is the end of a
 *  typing (↵ or Esc in a text): what has the focus after them was given it, and nobody asks what it is called. */
type Last = { key: boolean; tips: number; stop(): void };
const lasts = new WeakMap<Window, Last>();
/** What was done last there, heard for as long as somebody asks (`tips`). */
function hearLast(view: Window): Last {
  const had = lasts.get(view);
  if (had) return had;
  const key = (event: KeyboardEvent): void => {
    last.key = !(/^(?:Enter|Escape)$/.test(event.key) && typedFieldAt(event.target as Element));
  };
  const press = (): void => {
    last.key = false;
  };
  const last: Last = {
    key: true,
    tips: 0,
    stop() {
      if (last.tips) return;
      view.removeEventListener('keydown', key, true);
      view.removeEventListener('pointerdown', press, true);
      lasts.delete(view);
    },
  };
  view.addEventListener('keydown', key, true);
  view.addEventListener('pointerdown', press, true);
  lasts.set(view, last);
  return last;
}
const clock = (): number => (typeof performance === 'undefined' ? Date.now() : performance.now());
const warm = (): boolean => row.showing > 0 || clock() - row.wentAt < WARM_MS;

/** The key tiles a tooltip or a menu line shows; nothing for a key this platform has no form of. */
export function KeyTiles(props: { keys: string; other?: string | undefined; className: string }): JSX.Element | null {
  const tiles = keyTiles(props.keys, useKeyPlatform(), props.other);
  if (!tiles.length) return null;
  return createElement(
    'span',
    { className: props.className, 'aria-hidden': true },
    tiles.map((tile, index) => createElement('kbd', { key: index, className: 'pu-key-tile' }, tile)),
  );
}

/** A side asked for, start and end read along the line: start is the left, or the right when it reads right to left. */
export function sideOf(side: Side | 'start' | 'end', rtl: boolean): Side {
  if (side === 'start') return rtl ? 'right' : 'left';
  if (side === 'end') return rtl ? 'left' : 'right';
  return side;
}

/** Whether an element has the focus from the keyboard, as the browser tells it. */
export function byKeyboard(el: Element): boolean {
  try {
    return el.matches(':focus-visible');
  } catch {
    return false;
  }
}

export function Tooltip(props: TooltipProps): JSX.Element {
  return useTooltip(props, false);
}

/** What is wrong with a control, or why it is off: a tooltip that is said for as long as its control has the focus, however
 *  that came there and whatever is typed in it. (An error comes with the ↵ that ends a typing.) */
export function WhyTooltip(props: TooltipProps): JSX.Element {
  return useTooltip(props, true);
}

function useTooltip(props: TooltipProps, why: boolean): JSX.Element {
  const { label, keys, otherKeys, more, side = 'top', align = 'center', fallback, delay = 350, kind = 'description', disabled = false, open, children } = props;
  const id = useId();
  // Whether the pointer or the keyboard asks for it; `open` overrides either way.
  const [asked, setAsked] = useState(false);
  // Esc has closed it, and the pointer has not left its control since: it does not come back by itself.
  const sentAway = useRef(false);
  const control = useRef<HTMLElement | null>(null);
  const box = useRef<HTMLDivElement | null>(null);
  const shown = !disabled && open !== false && (open === true || asked);

  // The control's own listeners: hover (not a finger), leave, press, focus coming in and going out. Attached to
  // whatever element the child draws, again if it draws another.
  const wanted = useRef({ delay, disabled });
  wanted.current = { delay, disabled };
  const heard = useRef<{ el: HTMLElement; off: () => void } | null>(null);
  useBrowserLayoutEffect(() => {
    const el = control.current;
    if (heard.current?.el === el) return;
    heard.current?.off();
    heard.current = null;
    const view = el?.ownerDocument.defaultView;
    if (!el || !view) return;
    const last = hearLast(view);
    last.tips += 1;
    let wait: ReturnType<typeof setTimeout> | undefined;
    const drop = (): void => {
      clearTimeout(wait);
      setAsked(false);
    };
    const ask = (now: boolean): void => {
      clearTimeout(wait);
      if (wanted.current.disabled) return;
      // (Rows on their way after a drop go by under a pointer that stands still.)
      if (now || (warm() && !el.closest('[data-settling]'))) setAsked(true);
      else wait = setTimeout(() => setAsked(true), wanted.current.delay);
    };
    const over = (event: PointerEvent): void => {
      const from = event.relatedTarget as Node | null;
      // (What is under the pointer may be drawn anew as Esc is answered, and the pointer be told to come to it.)
      if (sentAway.current || event.pointerType === 'touch' || (from && el.contains(from)) || hasStayed(event)) return;
      ask(false);
    };
    const out = (event: PointerEvent): void => {
      const to = event.relatedTarget as Node | null;
      if (to && el.contains(to)) return;
      if (!hasStayed(event)) row.pressed = null;
      sentAway.current = false;
      drop();
    };
    const down = (event: PointerEvent): void => {
      row.pressed = { x: event.clientX, y: event.clientY };
      drop();
    };
    const focusIn = (event: FocusEvent): void => {
      // The keyboard given back by the Esc that closed something, or put here by no key: nobody has come to this control.
      if ((isGivenBack() && justEscaped(event.timeStamp)) || !(why || last.key)) return;
      if (event.target instanceof Element && byKeyboard(event.target)) ask(true);
    };
    const typed = (event: Event): void => {
      if (why || !typedFieldAt(event.target as Element)) return;
      sentAway.current = true;
      drop();
    };
    const focusOut = (event: FocusEvent): void => {
      const to = event.relatedTarget as Node | null;
      if (to && el.contains(to)) return;
      sentAway.current = false;
      drop();
    };
    const events: [string, EventListener][] = [
      ['pointerover', over as EventListener],
      ['pointerout', out as EventListener],
      ['pointerdown', down as EventListener],
      ['focusin', focusIn as EventListener],
      ['input', typed],
      ['focusout', focusOut as EventListener],
    ];
    for (const [name, fn] of events) el.addEventListener(name, fn);
    heard.current = {
      el,
      off: () => {
        clearTimeout(wait);
        for (const [name, fn] of events) el.removeEventListener(name, fn);
        last.tips -= 1;
        last.stop();
      },
    };
  });
  useEffect(
    () => () => {
      heard.current?.off();
      heard.current = null;
    },
    [],
  );
  useEffect(() => {
    if (disabled) setAsked(false);
  }, [disabled]);

  // While it shows it is counted for the row, sits on the layer stack (Esc reaches it first; it holds no press) and
  // goes when its control is scrolled from under it or the window changes size.
  // Forced open (`open`), Esc does not close it: then it leaves Esc to the layers below and the application.
  useLayer(
    shown,
    {
      holds: () => false,
      surface: () => box.current,
      passive: true,
      ...(open === true ? {} : {
            escape: () => {
              sentAway.current = true;
              setAsked(false);
            },
          }),
      outside: () => setAsked(false),
    },
    () => control.current?.ownerDocument,
  );
  const [along, setAlong] = useState(0);
  useEffect(() => {
    if (!shown) return;
    row.showing += 1;
    const at = (): Element | null => control.current;
    const gone = (): void => setAsked(false);
    const go = (): void => setAlong((n) => n + 1);
    const stop = watchPlace(control.current?.ownerDocument.defaultView, { at, gone, along: go });
    // Moved by no scroll: by what is drawn before it, by the application. (Hidden, it has no place.)
    const still = watchMove(at, () => (at()?.getClientRects().length ? go() : gone()));
    return () => {
      stop();
      still();
      row.showing -= 1;
      row.wentAt = clock();
    };
  }, [shown]);

  // Placed once drawn, measured as laid out, and again only when its words change; it keeps the scope of its control.
  const words = typeof more === 'string' || more === undefined ? more : JSON.stringify(more);
  useBrowserLayoutEffect(() => {
    const el = box.current;
    const at = control.current;
    if (!shown || !el || !at) return;
    const stop = followScope(() => control.current, el);
    const { top, bottom } = edgesOf(((side === 'top' || side === 'bottom') && at.closest(`[${TIP_CLEARS}]`)) || at);
    standBeside(el, { ...edgesOf(at), top, bottom }, { side: sideOf(side, isRtl(at)), align, gap: 8, ...(fallback ? { fallback, flip: false } : {}) });
    return stop;
  }, [shown, label, keys, otherKeys, words, side, align, fallback, along]);

  const theirs = (children.props ?? {}) as { ref?: Ref<HTMLElement>; 'aria-describedby'?: string };
  const ref = useMemo(() => joinRefs(control, theirs.ref), [theirs.ref]);
  const describedBy = [theirs['aria-describedby'], shown && kind === 'description' ? id : undefined].filter(Boolean).join(' ') || undefined;
  const child = cloneElement(children, { ref, 'aria-describedby': describedBy } as Record<string, unknown>);

  if (!shown || typeof document === 'undefined') return child;
  const tip = createElement(
    'div',
    { ref: box, id, role: 'tooltip', className: 'pu-tooltip', 'aria-hidden': kind === 'label' ? true : undefined, 'data-side': sideOf(side, false) },
    createElement(
      'span',
      { className: 'pu-tooltip__line' },
      createElement('span', { className: 'pu-tooltip__name' }, label),
      keys ? createElement(KeyTiles, { keys, other: otherKeys, className: 'pu-tooltip__keys' }) : null,
    ),
    ...(typeof more === 'string' ? [more] : (more ?? [])).map((line, index) =>
      typeof line === 'string'
        ? createElement('span', { key: index, className: 'pu-tooltip__more' }, line)
        : createElement(
            'span',
            { key: index, className: 'pu-tooltip__more pu-tooltip__more--keyed' },
            line.words,
            line.keys ? createElement(KeyTiles, { keys: line.keys, other: line.otherKeys, className: 'pu-tooltip__keys' }) : null,
          ),
    ),
  );
  return createElement(Fragment, null, child, createPortal(tip, control.current?.ownerDocument.body ?? document.body));
}
