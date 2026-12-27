'use client';
// A menu opened over a text that is being typed takes the keyboard and gives it back, and the typing goes on under it: its
// Paste goes into the text. Unless a press, or the keyboard, goes elsewhere meanwhile. Then the text was left.
import { useEffect, useRef } from 'react';

/** Whether something is in a menu over a text: a list of lines, or the sheet that holds them under a finger. Any other sheet
 *  is elsewhere, the one the text stands in and one beside it or under it alike. */
export function overIt(at: Element | null, text: Element | null): boolean {
  if (!at || !text || typeof at.closest !== 'function') return false;
  const sheet = at.closest('.pu-sheet-layer');
  const over = at.closest('[data-pu-menu]') ?? (sheet?.querySelector('[data-pu-menu]') ? sheet : null);
  return Boolean(over && !over.contains(text));
}

export type UnderMenu = {
  /** The keyboard goes from the text to `to`: `left` is told now or, where that is a menu over the text, once it goes
   *  elsewhere than back to it. */
  leave(text: HTMLElement, to: Element | null, left: (to: Element | null) => void): void;
  /** Whether a menu over the text has the keyboard now. */
  waits(): boolean;
};

export function useUnderMenu(): UnderMenu {
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => () => stop.current?.(), []);
  const kept = useRef<UnderMenu | null>(null);
  return (kept.current ??= {
    leave(text, to, left) {
      stop.current?.();
      if (!overIt(to, text)) return left(to);
      const doc = text.ownerDocument;
      const heard = (event: Event): void => {
        const at = event.target as Element | null;
        if ((event.type === 'pointerdown' && at === text) || overIt(at, text)) return;
        stop.current?.();
        if (at !== text) left(at);
      };
      doc.addEventListener('pointerdown', heard, true);
      doc.addEventListener('focusin', heard, true);
      stop.current = () => {
        doc.removeEventListener('pointerdown', heard, true);
        doc.removeEventListener('focusin', heard, true);
        stop.current = null;
      };
    },
    waits: () => stop.current !== null,
  });
}
