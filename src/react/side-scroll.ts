'use client';
// A row that scrolls sideways and hides its bar (a panel's tabs, a line of chips): the fade at its end goes once it is
// scrolled there, the thing in hand is brought in clear of that fade by scrolling the row alone and never the page, and
// a wheel turned up or down moves it along when its part says so.
import { useEffect, useMemo, useRef, type DependencyList, type RefObject } from 'react';
import { isRtl, watchSize } from './float.ts';
import { useBrowserLayoutEffect } from './parts.ts';

/** Marks a scrolling row at its end (the fade then goes), in either direction, and one that has left its start
 *  (`data-begun`: a row may fade there too). Empty room that the row keeps after its last thing, given as its scroll-padding
 *  there, is its end already. */
export function markEnd(box: HTMLElement): void {
  const travel = box.scrollWidth - box.clientWidth;
  const at = Math.abs(box.scrollLeft);
  const room = parseFloat(box.ownerDocument.defaultView?.getComputedStyle(box).scrollPaddingInlineEnd ?? '') || 0;
  const end = travel <= 1 || at >= travel - 1 - room;
  const begun = travel > 1 && at > 1;
  if (end !== box.hasAttribute('data-end')) box.toggleAttribute('data-end', end);
  if (begun !== box.hasAttribute('data-begun')) box.toggleAttribute('data-begun', begun);
}

/** Whether a row holds more than its room. */
export const overflows = (box: HTMLElement): boolean => box.scrollWidth > box.clientWidth + 1;

/** `item` shown whole inside the row, clear of the fade (`fade` names its token) and of the row's own room at its start (a
 *  row that fades there too says so by its scroll-padding), or from its start where the row is too narrow for that; measured
 *  as drawn, so it holds in a right-to-left row and whatever margin the row stands at. */
export function showWhole(box: HTMLElement, item: Element, fade: string): void {
  if (!overflows(box)) return;
  const view = box.getBoundingClientRect();
  const it = item.getBoundingClientRect();
  const style = box.ownerDocument.defaultView?.getComputedStyle(box);
  const room = parseFloat(style?.getPropertyValue(fade) ?? '') || 0;
  const start = Math.max(parseFloat(style?.paddingInlineStart ?? '') || 0, parseFloat(style?.scrollPaddingInlineStart ?? '') || 0);
  const rtl = isRtl(box);
  // The fade stands at the end the row scrolls toward: room is kept for it there.
  const left = view.left + (rtl ? room : start);
  const right = view.right - (rtl ? start : room);
  if (it.width > right - left) box.scrollLeft += rtl ? it.right - right : it.left - left;
  else if (it.left < left) box.scrollLeft -= left - it.left;
  else if (it.right > right) box.scrollLeft += it.right - right;
  markEnd(box);
}

/** Marks a row that holds more than its room (`data-over`: a fade then stands at its end), while `on`: as it is drawn, as
 *  its things change (`deps`) and as it changes size. A row that had room for all of it, or was out of sight, was at its
 *  end, and may not be now. */
export function useOverflow(row: RefObject<HTMLElement | null>, on: boolean, deps: DependencyList): void {
  // Watched once for as long as it is on, and not anew as its things change: a page may be drawn while the browser is telling
  // sizes, and what begins to be watched then can no longer be told of in that frame (the window hears of it as an error).
  useBrowserLayoutEffect(() => {
    const box = row.current;
    if (!box || !on) return;
    const stop = watchSize([box], () => markOver(box));
    return () => {
      stop();
      box.removeAttribute('data-over');
    };
  }, [on]);
  useBrowserLayoutEffect(() => {
    if (row.current && on) markOver(row.current);
  }, [on, ...deps]);
}

function markOver(box: HTMLElement): void {
  box.toggleAttribute('data-over', overflows(box));
  markEnd(box);
}

/** On Windows and Linux a wheel turned up or down moves a row that scrolls sideways, until its end; on a Mac a
 *  trackpad goes sideways itself. ⇧ turns it on every system. */
export function wheelTurns(event: WheelEvent, box: HTMLElement): 'within' | false {
  if (event.ctrlKey || event.metaKey) return false;
  const os = box.ownerDocument.documentElement.getAttribute('data-os');
  return event.shiftKey || os === 'windows' || os === 'linux' ? 'within' : false;
}

export type Reveal = {
  /** The row's pointerdown, in the capture phase. */
  press(): void;
  /** Focus came to one of the row's things. */
  focused(item: Element): void;
  /** One of them was clicked. */
  clicked(item: Element): void;
};

/**
 * When the thing in hand is brought in: as focus comes to it from the keyboard, and for a press only once its click has
 * landed. Brought in at the press's own focus, the row would move under the pointer, and the click of a thing cut at
 * the row's end would fall on nothing. A press lasts until its click or, when it ended as a swipe and made none, until
 * a key is next pressed anywhere.
 */
export function useReveal(row: RefObject<HTMLElement | null>, fade: string): Reveal {
  const held = useRef<(() => void) | null>(null);
  useEffect(() => () => held.current?.(), []);
  return useMemo(() => {
    const show = (item: Element): void => {
      if (row.current) showWhole(row.current, item, fade);
    };
    return {
      press() {
        const view = row.current?.ownerDocument.defaultView;
        if (held.current || !view) return;
        const over = (): void => {
          view.removeEventListener('keydown', over, true);
          held.current = null;
        };
        held.current = over;
        view.addEventListener('keydown', over, true);
      },
      focused(item) {
        if (!held.current) show(item);
      },
      clicked(item) {
        held.current?.();
        show(item);
      },
    };
  }, [row, fade]);
}

/**
 * Hears the row scroll and the wheel over it, outside React. `turns` says of a wheel turned mostly up or down whether
 * it moves the row: 'always' (the page never scrolls by it), 'within' (until the row is at that end, then the page
 * takes it), or false. Toward the row's end with a turn down.
 */
export function useSideScroll(row: RefObject<HTMLElement | null>, turns: (event: WheelEvent, box: HTMLElement) => 'always' | 'within' | false, deps: DependencyList): void {
  const asked = useRef(turns);
  asked.current = turns;
  useBrowserLayoutEffect(() => {
    const box = row.current;
    if (!box) return;
    markEnd(box);
    const heard = (): void => markEnd(box);
    const wheel = (event: WheelEvent): void => {
      if (Math.abs(event.deltaY) <= Math.abs(event.deltaX) || !overflows(box)) return;
      const how = asked.current(event, box);
      if (!how) return;
      const before = box.scrollLeft;
      box.scrollLeft += isRtl(box) ? -event.deltaY : event.deltaY;
      if (how === 'always' || box.scrollLeft !== before) event.preventDefault();
    };
    box.addEventListener('scroll', heard, { passive: true });
    box.addEventListener('wheel', wheel, { passive: false });
    return () => {
      box.removeEventListener('scroll', heard);
      box.removeEventListener('wheel', wheel);
    };
  }, deps);
}
