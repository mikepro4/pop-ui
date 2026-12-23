'use client';
// Keeps the keyboard in a modal surface that has no scrim (a modal Popover), for as long as it is open. All beside it is
// inert, so a browser gives a press there to what the surface itself stands in, the page's body for one, and takes the
// focus to it: the page would hear the next key with the surface still open over it. (A scrim, where there is one,
// prevents the same by itself.)
import { focusIsIn } from './focus.ts';
import { pressedAway } from './layers.ts';
import { typedFieldAt } from './menu-host.ts';

/**
 * A press beside the surface leaves the focus where it is. One that closes what was opened from the surface (a menu, a list,
 * a popover), with the focus in that, gives it back to what had it in the surface, or to the surface itself: where that takes it
 * no more, and under a finger where it is a text field, whose keyboard would come up with nobody asking.
 *
 * Begun once the surface is on the stack of layers, which hears each press first. Returns the way to stop.
 */
export function keepFocusIn(surface: HTMLElement): () => void {
  const doc = surface.ownerDocument;
  let last = surface.contains(doc.activeElement) ? (doc.activeElement as HTMLElement) : surface;
  const came = (event: FocusEvent): void => {
    last = event.target as HTMLElement;
  };
  const down = (event: MouseEvent): void => {
    const at = event.target as Node;
    if (at !== surface && at.contains(surface)) event.preventDefault();
  };
  const pressed = (event: PointerEvent): void => {
    if (!pressedAway(event, surface)) return;
    // Once what it closes is gone, and the browser has moved the focus to what was pressed in the surface.
    setTimeout(() => {
      if (!surface.isConnected || !focusIsIn(doc, null)) return;
      if (event.pointerType === 'mouse' || !typedFieldAt(last)) last.focus({ preventScroll: true });
      // It has gone, or takes it no more: turned off, or hidden.
      if (focusIsIn(doc, null)) surface.focus({ preventScroll: true });
    }, 0);
  };
  surface.addEventListener('focusin', came);
  doc.addEventListener('mousedown', down, true);
  doc.addEventListener('pointerdown', pressed, true);
  return () => {
    surface.removeEventListener('focusin', came);
    doc.removeEventListener('mousedown', down, true);
    doc.removeEventListener('pointerdown', pressed, true);
  };
}
