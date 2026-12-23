'use client';
// A row at a phone's foot (the tab bar, the tool rail), for a keyboard and for a hand. ⇥ stops in it once and the arrows
// walk along it; when what the keyboard was on is taken away, the one in its place has it. A finger held still on one of
// the row shows that one's name over it for a moment, and so does a press on one that is off, with the reason.
import { useEffect, useRef, useState, type FocusEvent as ReactFocusEvent, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';
import { keepPressKeys } from './button.ts';
import { isRtl } from './float.ts';
import { focusIsIn, isFocusable } from './focus.ts';
import { byKeys } from './nav-place.ts';
import { useBrowserLayoutEffect } from './parts.ts';
import { useLongPress } from './use-long-press.ts';

/** How long a name, or a reason, stands over one of the row (ms). */
const NAME_MS = 1400;

export type FootRow = {
  /** The one last in hand, while the keyboard is in the row: ⇥ comes back to it. */
  inHand: string | null;
  /** The one whose name is shown now. */
  named: string | null;
  /** Shows a name for its moment. */
  name(id: string): void;
  /**
   * The one that has the keyboard once the row is next drawn: the first of what has just opened. After a press of a finger
   * or a mouse (`pressed`) no ring is drawn round it; with `lost`, only where what had the keyboard is gone.
   */
  want(id: string, how?: { pressed?: boolean; lost?: boolean }): void;
  /** The same after the row was hidden and is shown again with no new drawing: call it as its size changes. */
  settle(): void;
  handlers: {
    onFocus(event: ReactFocusEvent<HTMLElement>): void;
    onBlur(event: ReactFocusEvent<HTMLElement>): void;
    onKeyDown(event: ReactKeyboardEvent<HTMLElement>): void;
    onKeyUp(event: ReactKeyboardEvent<HTMLElement>): void;
    onPointerDown(event: ReactPointerEvent<HTMLElement>): void;
    onPointerMove(event: ReactPointerEvent<HTMLElement>): void;
    onPointerUp(event: ReactPointerEvent<HTMLElement>): void;
    onPointerCancel(event: ReactPointerEvent<HTMLElement>): void;
    onPointerLeave(event: ReactPointerEvent<HTMLElement>): void;
  };
};

/** `mark` is the attribute each of the row carries with its id (empty on the way back, which Home passes by); `names` says
 *  whether a hold on one is for its name. */
export function useFootRow(row: RefObject<HTMLElement | null>, mark: string, names: (one: Element) => boolean): FootRow {
  const all = (): HTMLElement[] => Array.from(row.current?.querySelectorAll<HTMLElement>(`[${mark}]`) ?? []);
  const at = (el: EventTarget | null): Element | null => (el as Element).closest(`[${mark}]`);

  const [named, setNamed] = useState<string | null>(null);
  useEffect(() => {
    if (named === null) return;
    const timer = setTimeout(() => setNamed(null), NAME_MS);
    return () => clearTimeout(timer);
  }, [named]);
  const { handlers: hold } = useLongPress((held) => setNamed(at(held.target)?.getAttribute(mark) ?? null), {
    accept: (held) => {
      const one = at(held.target);
      return one !== null && names(one);
    },
  });

  const [inHand, setInHand] = useState<string | null>(null);
  /** The one with the keyboard, where it stands in the row, and whether a ring shows that. */
  const last = useRef<{ id: string; index: number; ring: boolean } | null>(null);
  const wanted = useRef<{ id: string; pressed?: boolean; lost?: boolean } | null>(null);
  // After every drawing: the one asked for has the keyboard, and so has the one in the place of what had it and is gone,
  // or is off now; one drawn anew under the same id, or shown again after it was hidden, has it again.
  const settle = (): void => {
    const ones = all();
    const find = (id: string): number => ones.findIndex((one) => one.getAttribute(mark) === id);
    /** The first from there that can have it, else the nearest before. */
    const give = (from: number, ring: boolean): void =>
      [...ones.slice(from), ...ones.slice(0, from).reverse()].find(isFocusable)?.focus({ preventScroll: true, focusVisible: ring } as FocusOptions);
    const ask = wanted.current;
    wanted.current = null;
    if (ask && !ask.lost) return give(Math.max(0, find(ask.id)), !ask.pressed);
    const was = last.current;
    if (!was) return;
    const index = find(was.id);
    if (index >= 0) was.index = index;
    const doc = row.current!.ownerDocument;
    const has = doc.activeElement === ones[index];
    if ((has && isFocusable(ones[index])) || !(has || focusIsIn(doc, null))) return;
    give(index >= 0 ? index : ask ? Math.max(0, find(ask.id)) : Math.min(was.index, ones.length - 1), was.ring);
  };
  useBrowserLayoutEffect(settle);

  return {
    inHand,
    named,
    name: setNamed,
    want: (id, how) => {
      // What a press asked for stands: that the drawing after it finds something gone adds nothing.
      if (!how?.lost || !wanted.current) wanted.current = { id, ...how };
    },
    settle,
    handlers: {
      onFocus: (event) => {
        const one = at(event.target);
        const id = one?.getAttribute(mark) ?? null;
        last.current = id === null ? null : { id, index: all().indexOf(one as HTMLElement), ring: byKeys(event.target) };
        setInHand(id);
      },
      onBlur: (event) => {
        if (event.currentTarget.contains(event.relatedTarget)) return;
        setInHand(null);
        // A window left for another comes back to it, and a row hidden under a sheet has it again when it is shown; anything
        // else that takes the keyboard has it.
        const { target } = event;
        if (event.relatedTarget || (target.ownerDocument.activeElement !== target && target.getClientRects().length > 0)) last.current = null;
      },
      onKeyDown: (event) => {
        // A key held down is one press: ↵ kept down would press again whatever has the keyboard by then.
        if (event.key === 'Enter' && event.repeat) event.preventDefault();
        keepPressKeys(event);
        if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || !/^(Arrow(Left|Right)|Home|End)$/.test(event.key)) return;
        const ones = all().filter(isFocusable);
        const from = ones.indexOf(event.target as HTMLElement);
        if (from < 0) return;
        event.preventDefault();
        const step = (event.key === 'ArrowRight') !== isRtl(event.currentTarget) ? 1 : -1;
        const to = event.key === 'Home' ? Math.max(0, ones.findIndex((one) => one.getAttribute(mark))) : event.key === 'End' ? ones.length - 1 : from + step;
        // Past an end a fresh press goes round; a key held down stops there.
        const next = ones[to] ?? (event.repeat ? undefined : ones[to < 0 ? ones.length - 1 : 0]);
        next?.focus({ preventScroll: true });
      },
      onKeyUp: keepPressKeys,
      onPointerDown: (event) => {
        setNamed(null);
        hold.onPointerDown(event);
      },
      onPointerMove: hold.onPointerMove,
      onPointerUp: hold.onPointerUp,
      onPointerCancel: hold.onPointerCancel,
      onPointerLeave: hold.onPointerLeave,
    },
  };
}
