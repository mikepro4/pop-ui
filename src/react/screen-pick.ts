'use client';
// Picking a colour from the screen: by the consumer's own way, or by the browser's EyeDropper where there is one. Esc,
// or the part going away, gives it up (its signal is aborted), and nothing is told.
import { useEffect, useRef, useSyncExternalStore, type RefObject } from 'react';

/** The consumer's way to pick (a colour as text, or null when given up), or false for none. `signal` is aborted when
 *  the pick is given up from here: take away what you drew for it. */
export type PickFromScreen = ((signal: AbortSignal) => Promise<string | null>) | false;

type Dropper = { open(options?: { signal?: AbortSignal }): Promise<{ sRGBHex: string }> };
type DropperView = Window & { EyeDropper?: new () => Dropper };

const never = (): (() => void) => () => {};
/** How long after a pick an Esc pressed during it may still arrive (ms). */
const LATE_MS = 1000;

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
  /** The pick in hand: ends it with nothing. */
  const giveUp = useRef<(() => void) | null>(null);
  /** Stops listening for the Esc of the pick just ended. */
  const forget = useRef<(() => void) | null>(null);
  useEffect(
    () => () => {
      giveUp.current?.();
      forget.current?.();
    },
    [],
  );
  const can = given === false ? false : given ? true : browser;

  return {
    can,
    pick() {
      const doc = home.current?.ownerDocument;
      const view = doc?.defaultView as DropperView | null | undefined;
      if (!can || !doc || !view || giveUp.current) return;
      forget.current?.();
      const stop = new AbortController();
      let ended: number | null = null;
      let late: ReturnType<typeof setTimeout> | undefined;
      const over = (): void => {
        giveUp.current = null;
        ended = performance.now();
        late = setTimeout(quiet, LATE_MS);
      };
      const quiet = (): void => {
        clearTimeout(late);
        doc.removeEventListener('keydown', onKey, true);
        forget.current = null;
      };
      forget.current = quiet;
      // An Esc pressed while the pick was on is the pick's, though it may be heard only once the pick has ended (the
      // eyedropper, or the consumer's own, took it first): what this part stands in stays open.
      const onKey = (event: KeyboardEvent): void => {
        if (ended !== null) quiet();
        if (event.key !== 'Escape' || (ended !== null && event.timeStamp > ended)) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        giveUp.current?.();
      };
      giveUp.current = () => {
        over();
        stop.abort();
      };
      doc.addEventListener('keydown', onKey, true);
      const asked = given ? given(stop.signal) : new view.EyeDropper!().open({ signal: stop.signal }).then((found) => found.sRGBHex);
      // Refused, or Esc in the browser's own: a plain nothing.
      asked.catch(() => null).then((text) => {
        if (stop.signal.aborted) return;
        over();
        if (text) latest.current(text);
      });
    },
  };
}
