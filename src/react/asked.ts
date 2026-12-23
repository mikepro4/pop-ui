'use client';
// What was asked for last of something the application may hold: which panels are folded, the bare picture. A press that
// turns one over begins from that, and not from what is drawn: two presses in one frame, or two while the application is
// still on its way with the first, are two.
//
// What was asked for waits while the application gives what it gave before, or an earlier one of the things asked for:
// it has not answered the last yet. Anything else it gives is its answer, and counts at once. One that refuses by giving
// nothing new cannot be told from a slow one: 400 ms (HOLD_MOST) after the last press, what is drawn counts again.
import { useRef } from 'react';
import { HOLD_MOST, sameData } from './commit-hold.ts';
import { useBrowserLayoutEffect } from './parts.ts';

export type Asked<T> = {
  /** What the next press begins from. */
  now(): T;
  /** A press asks for `value`. */
  ask(value: T): void;
};

/** With no React: `give` hears each value that is drawn, `clock` gives milliseconds. */
export function askedOf<T>(given: T, clock: () => number = () => performance.now()): Asked<T> & { give(value: T): void } {
  /** What is given, then what was asked for since and has not been given yet. */
  let line = [given];
  let at = 0;
  const waits = (): boolean => clock() - at < HOLD_MOST;
  return {
    give(value) {
      const found = line.findIndex((one) => sameData(one, value));
      line = [value, ...(found < 0 ? [] : line.slice(found + 1))];
    },
    now: () => line[waits() ? line.length - 1 : 0]!,
    ask(value) {
      line = [...(waits() ? line : line.slice(0, 1)), value];
      at = clock();
    },
  };
}

/** What was asked for last of what a part draws as `given`: the same object for its life. */
export function useAsked<T>(given: T): Asked<T> {
  const kit = useRef<ReturnType<typeof askedOf<T>> | null>(null);
  const asked = (kit.current ??= askedOf(given));
  // Once it is drawn: a render that React throws away gives nothing.
  useBrowserLayoutEffect(() => asked.give(given));
  return asked;
}
