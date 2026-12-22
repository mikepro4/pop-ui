'use client';
// The way in for an overlay of the application's own (a list of six hundred names, a chooser) opened from inside one of
// this library's modal surfaces: a LibraryBrowser, a modal Popover, a Sheet. While such a surface is open everything
// beside it in the page is inert, and what an application draws at the end of the body is beside it. With this hook the
// overlay takes a place on the same stack as the library's own floating parts:
//
// - it is live, over what opened it, and it is made inert in its turn by a modal surface opened after it;
// - Esc closes it alone, first; a press outside it closes it, and is not a press outside what opened it;
// - it takes the theme, the density, the direction and the language of what opened it;
// - its `z-index` is its place on the stack, written on it when it has none of its own (it counts for an element that is
//   positioned).
//
// Where it stands, what it draws, and where the focus goes as it opens and closes are the application's.
import { useRef, type RefObject } from 'react';
import { followScope } from './float.ts';
import { useLayer } from './layers.ts';
import { useBrowserLayoutEffect } from './parts.ts';

export type OverlayOptions = {
  /** Esc reached it, or a press landed outside it and its opener. Close it here. */
  onClose(how: 'escape' | 'outside'): void;
  /** What opened it: a press there is not outside it, and its scope is taken on. */
  opener?: RefObject<Element | null>;
  /** Makes the rest of the page inert while it is open, what opened it too. Default false. */
  modal?: boolean;
};

/** Puts an overlay of the application's own on the library's stack of floating parts while `open` is true. */
export function useOverlay(open: boolean, surface: RefObject<HTMLElement | null>, options: OverlayOptions): void {
  const latest = useRef(options);
  latest.current = options;
  useLayer(open, {
    modal: options.modal === true,
    holds: (node) => Boolean(surface.current?.contains(node) || latest.current.opener?.current?.contains(node)),
    surface: () => surface.current,
    opener: () => latest.current.opener?.current ?? null,
    escape: () => latest.current.onClose('escape'),
    outside: () => latest.current.onClose('outside'),
  });
  useBrowserLayoutEffect(() => {
    const el = surface.current;
    if (!open || !el) return;
    const placed = el.style.zIndex === '';
    if (placed) el.style.zIndex = 'calc(var(--pu-z-modal) + var(--pu-layer, 0) * 2 + 1)';
    const stop = latest.current.opener ? followScope(() => latest.current.opener?.current, el) : undefined;
    return () => {
      stop?.();
      if (placed) el.style.zIndex = '';
    };
  }, [open]);
}
