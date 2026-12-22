'use client';
// Picking a colour from the screen: by the consumer's own way, or by the browser's EyeDropper where there is one. Esc,
// or the part going away, gives it up, and nothing is told.
import { useEffect, useRef, useSyncExternalStore, type RefObject } from 'react';

/** The consumer's way to pick (a colour as text, or null when given up), or false for none. */
export type PickFromScreen = (() => Promise<string | null>) | false;

type Dropper = { open(options?: { signal?: AbortSignal }): Promise<{ sRGBHex: string }> };
type DropperView = Window & { EyeDropper?: new () => Dropper };

const never = (): (() => void) => () => {};

export type ScreenPick = {
  /** Whether there is a way to pick here. */
  can: boolean;
  pick(): void;
};

export function useScreenPick(given: PickFromScreen | undefined, home: RefObject<Element | null>, picked: (text: string) => void): ScreenPick {
  // Known in the browser only: a server and the first render draw no button of the browser's own way.
  const browser = useSyncExternalStore(never, () => 'EyeDropper' in window, () => false);
  const latest = useRef(picked);
  latest.current = picked;
  const giveUp = useRef<(() => void) | null>(null);
  useEffect(() => () => giveUp.current?.(), []);
  const can = given === false ? false : given ? true : browser;

  return {
    can,
    pick() {
      const doc = home.current?.ownerDocument;
      const view = doc?.defaultView as DropperView | null | undefined;
      if (!can || !doc || !view || giveUp.current) return;
      const stop = new AbortController();
      const over = (): void => {
        doc.removeEventListener('keydown', onKey, true);
        giveUp.current = null;
      };
      const onKey = (event: KeyboardEvent): void => {
        if (event.key !== 'Escape') return;
        // This Esc is the pick's: what the part stands in stays open.
        event.preventDefault();
        event.stopImmediatePropagation();
        giveUp.current?.();
      };
      giveUp.current = () => {
        over();
        stop.abort();
      };
      doc.addEventListener('keydown', onKey, true);
      const asked = given ? given() : new view.EyeDropper!().open({ signal: stop.signal }).then((found) => found.sRGBHex);
      // Refused, or Esc in the browser's own: a plain nothing.
      asked.catch(() => null).then((text) => {
        if (stop.signal.aborted) return;
        over();
        if (text) latest.current(text);
      });
    },
  };
}
