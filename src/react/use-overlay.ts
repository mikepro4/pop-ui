'use client';
// The way in for an overlay of the application's own (a list of six hundred names, a chooser) opened from inside one of
// this library's modal surfaces: a LibraryBrowser, a modal Popover, a Sheet. While such a surface is open everything
// beside it in the page is inert, and what an application draws at the end of the body is beside it. With this hook the
// overlay takes a place on the same stack as the library's own floating parts:
//
// - it is live, over what opened it, and it is made inert in its turn by a modal surface opened after it;
// - Esc closes it alone, first; a press outside it closes it, once what is typed in it is kept, and is not a press
//   outside what opened it (one that such a press leaves open, as a palette, says `stays`). A press on its dimmed page, or
//   beside a modal one, does nothing more: what that uncovers is not pressed. A dimmed page is drawn round the overlay, or
//   the overlay is modal: beside one that is not, over these surfaces, it is inert as the page is. One that is the overlay
//   itself is the application's to close: on the click, for closed on `pointerdown` a finger's lift still presses what is
//   uncovered;
// - as it closes with the focus in it, the focus goes back to what opened it (`opener`, or what had it then), once a
//   modal one has made the page live again (in `onClose` it is inert still, and takes no focus); one the application has
//   put elsewhere stays there. After a press outside it stays where the press puts it. Where that is nowhere it goes back
//   too, but for a press on the bare page beside one that is not modal;
// - it takes the theme, the density, the direction and the language of what opened it;
// - its `z-index` is its place on the stack, written on it when it has none of its own (it counts for an element that is
//   positioned).
//
// Where it stands, what it draws, and where the focus goes as it opens are the application's.
import { useEffect, useRef, type RefObject } from 'react';
import { followScope } from './float.ts';
import { focusIsIn, leaveFocus, rememberOpener, returnFocus, type Opener } from './focus.ts';
import { swallowNextClick } from './hold.ts';
import { keepFocusIn } from './keep-focus.ts';
import { layersOpen, useLayer } from './layers.ts';
import { useBrowserLayoutEffect } from './parts.ts';

export type OverlayOptions = {
  /** Esc reached it, or a press landed outside it and its opener. Close it here, at once or a moment later: that press is
   *  the one that closes it, and does nothing more in a `LibraryBrowser` under it. If it is to stay open, say `stays`. */
  onClose(how: 'escape' | 'outside'): void;
  /** What opened it: a press there is not outside it, its scope is taken on, and the focus goes back to it (left out, to
   *  what had it as it opened). */
  opener?: RefObject<Element | null>;
  /** Makes the rest of the page inert while it is open, what opened it too. Default false. */
  modal?: boolean;
  /** A press outside leaves it open (a palette beside what it works on): `onClose` is not told of it, and it is a press as
   *  any other where it lands. Default false. */
  stays?: boolean;
};

/** Puts an overlay of the application's own on the library's stack of floating parts while `open` is true. */
export function useOverlay(open: boolean, surface: RefObject<HTMLElement | null>, options: OverlayOptions): void {
  const latest = useRef(options);
  latest.current = options;
  const isOpen = useRef(false);
  const pressedOutside = useRef(false);
  // What had the focus as it turns open, read before anything in it can take it.
  const had = useRef<Element | null>(null);
  const wasOpen = useRef(false);
  if (open !== wasOpen.current) had.current = open && typeof document !== 'undefined' ? document.activeElement : null;
  wasOpen.current = open;
  const opener = useRef<Opener>({ element: null, around: [] });
  const outside = (event: PointerEvent): void => {
    const el = surface.current;
    const page = el?.ownerDocument;
    const { modal } = latest.current;
    // What is typed in it is left while it is still there, so it is kept.
    leaveFocus(el);
    // On its dimmed page, whether drawn round it or beside it, or on what holds a page made inert: with the overlay gone,
    // the end of the press would land on what that uncovers.
    const on = event.target as Node | null;
    const round = Boolean(on?.contains(el ?? null));
    if (page?.defaultView) swallowNextClick(page.defaultView, event.pointerId, { when: () => !isOpen.current && (round || !on?.isConnected), on });
    // For as long as the press is heard: an application may close the overlay later, or another way.
    pressedOutside.current = true;
    setTimeout(() => {
      pressedOutside.current = false;
      if (page && !isOpen.current && (modal || !on?.isConnected || layersOpen(page) > 0) && focusIsIn(page, null)) returnFocus(page, opener.current);
    }, 0);
    latest.current.onClose('outside');
  };
  useLayer(open, {
    modal: options.modal === true,
    holds: (node) => Boolean(surface.current?.contains(node) || latest.current.opener?.current?.contains(node)),
    surface: () => surface.current,
    opener: () => latest.current.opener?.current ?? null,
    escape: () => latest.current.onClose('escape'),
    ...(options.stays ? {} : { outside }),
  });
  useBrowserLayoutEffect(() => {
    const el = surface.current;
    if (!open || !el) return;
    // With the commit that takes it away, not after it: a finger's click may come between the two.
    isOpen.current = true;
    const placed = el.style.zIndex === '';
    if (placed) el.style.zIndex = 'calc(var(--pu-z-modal) + var(--pu-layer, 0) * 2 + 1)';
    const stop = latest.current.opener ? followScope(() => latest.current.opener?.current, el) : undefined;
    return () => {
      isOpen.current = false;
      stop?.();
      if (placed) el.style.zIndex = '';
    };
  }, [open]);
  // Modal, and open after a press outside: such a press takes the keyboard from it neither. (One that closes it gives it back.)
  const { modal, stays } = options;
  useBrowserLayoutEffect(() => (open && modal && stays && surface.current ? keepFocusIn(surface.current) : undefined), [open, modal, stays]);
  // After the commit: the surface has left the page then, and a modal layer has made the page live again.
  useEffect(() => {
    const el = surface.current;
    if (!open || !el) return;
    const page = el.ownerDocument;
    opener.current = rememberOpener((latest.current.opener?.current ?? (had.current === page.body ? null : had.current)) as HTMLElement | null);
    return () => {
      if (pressedOutside.current) return;
      // In development React takes every effect down and up again at once: an overlay that is still open keeps it.
      queueMicrotask(() => {
        if (!isOpen.current && focusIsIn(page, el)) returnFocus(page, opener.current);
      });
    };
  }, [open]);
}
