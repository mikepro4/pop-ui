'use client';
// A phone's keyboard comes up over the page, not beside it: what stands at the foot of the page is under it. A part that
// is typed in there asks to stand above it, and the place it stands in gives way (a talk that scrolls over a field grows
// shorter, and stays at its end).
//
// Where the place has made room by itself (a sheet, a page as tall as what is seen of it), nothing is added. Where more
// room at the part's foot does not lift it (it stands among the text of a page), none is: there the browser scrolls it
// into view. A place that can give only some of it gives that (a phone on its side, where little is seen over the
// keyboard): the part is told how much is seen, and keeps itself low.
import { useRef, type RefObject } from 'react';
import { useBrowserLayoutEffect } from './parts.ts';
import { useInsets } from './safe-area.ts';

/** Between the part and the keyboard. */
const APART = 8;

/** Zoomed in with two fingers, less of the page is seen as well, and no keyboard has come. */
const zoomed = (seen: VisualViewport): boolean => seen.scale > 1.01;

/** How much of the window is not seen at its top and at its foot, for a phone's keyboard. */
export function unseen(view: Window | null | undefined): { top: number; bottom: number } {
  const seen = view?.visualViewport;
  if (!seen || zoomed(seen)) return { top: 0, bottom: 0 };
  return { top: seen.offsetTop, bottom: Math.max(0, view!.innerHeight - seen.offsetTop - seen.height) };
}

/**
 * While `active` and a keyboard is up, writes on `root` how much more room its foot needs for `part` inside it to be seen
 * whole, as the length `--pu-above-keyboard` (the stylesheet pads the root by it), and how much of the window is seen, as
 * `--pu-above-keyboard-seen`. Returns the latter; 0 without a keyboard.
 */
export function useAboveKeyboard(root: RefObject<HTMLElement | null>, part: RefObject<HTMLElement | null>, active: boolean): number {
  const { keyboard, height } = useInsets(active);
  const room = useRef(0);
  const inVain = useRef(false);
  useBrowserLayoutEffect(() => {
    const el = root.current;
    const view = el?.ownerDocument.defaultView;
    const write = (name: string, px: number): void => {
      if (px) el?.style.setProperty(name, `${px}px`);
      else el?.style.removeProperty(name);
    };
    const lift = (px: number): void => write('--pu-above-keyboard', (room.current = px));
    if (!active || !keyboard || !view?.visualViewport) {
      inVain.current = false;
      if (room.current) lift(0);
      write('--pu-above-keyboard-seen', 0);
      return;
    }
    // (What stood over a keyboard as the page was zoomed in stays where it is.)
    if (zoomed(view.visualViewport)) return;
    write('--pu-above-keyboard-seen', height);
    if (inVain.current) return;
    const foot = (): number => part.current?.getBoundingClientRect().bottom ?? 0;
    const had = room.current;
    const was = foot();
    const more = Math.max(-had, Math.ceil(was + APART - view.innerHeight + unseen(view).bottom));
    if (!more) return;
    lift(had + more);
    if (more > 0 && was - foot() < 1) {
      inVain.current = !had;
      lift(had);
    }
  }, [active, keyboard, height]);
  return active && keyboard ? height : 0;
}
