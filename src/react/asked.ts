'use client';
// What was asked for last of something the application may hold: which panels are folded, the bare picture. A press that
// turns one over begins from that, and not from what is drawn: two presses in one frame, or two while the application is
// still on its way with the first, are two.
//
// What was asked for waits while the application gives what it gave before, or an earlier one of the things asked for:
// it has not answered the last yet. Anything else it gives is its answer, and counts at once. One that refuses by giving
// nothing new cannot be told from a slow one: 400 ms (HOLD_MOST) after the last press, what is drawn counts again.
import { useRef } from 'react';
import { HOLD_MOST } from './commit-hold.ts';
import type { DockShape } from './dock-room.ts';
import type { PanelLayout } from './panel-group.ts';
import { useBrowserLayoutEffect } from './parts.ts';

export type Asked<T> = {
  /** What the next press begins from. */
  now(): T;
  /** A press asks for `value`. */
  ask(value: T): void;
};
type Kit<T> = Asked<T> & { give(value: T): void };

/** Of folds and sizes: a size that comes back within a pixel of what was asked for, as an application rounds it, is what
 *  was asked for. */
const same = (a: unknown, b: unknown): boolean => a === b || Math.abs(Number(a) - Number(b)) < 1;

const page = (): number => performance.now();

/** With no React: `give` hears each value that is drawn, `clock` gives milliseconds; it waits for `most` of them. */
export function askedOf<T>(given: T, clock = page, most = HOLD_MOST): Kit<T> {
  /** What is given, then what was asked for since and has not been given yet. */
  let line = [given];
  let at = 0;
  const waits = (): boolean => clock() - at < most;
  return {
    give(value) {
      const found = line.findIndex((one) => same(one, value));
      line = [value, ...(found < 0 ? [] : line.slice(found + 1))];
    },
    now: () => line[waits() ? line.length - 1 : 0]!,
    ask(value) {
      line = [...(waits() ? line : line.slice(0, 1)), value];
      at = clock();
    },
  };
}

/** The same of a whole layout, where each fold and each size is a question of its own: what the application makes of one
 *  (a size it rounds, another panel it moves) is no answer to the others, and what it keeps of its own in a panel is left
 *  as it is. A panel that is not in what is asked for is asked to be left out. */
export function askedLayoutOf(given: PanelLayout, clock = page, most = HOLD_MOST): Kit<PanelLayout> {
  let held = given;
  const panels = new Map<string, { size: Kit<number | undefined>; folded: Kit<boolean | undefined> }>();
  return {
    give(layout) {
      held = layout;
      for (const [id, one] of panels) {
        one.size.give(layout[id]?.size);
        one.folded.give(layout[id]?.folded);
      }
    },
    now() {
      const all: Record<string, DockShape> = { ...held };
      for (const [id, one] of panels) {
        const shape = { ...held[id], size: one.size.now(), folded: one.folded.now() };
        if (shape.size === undefined && shape.folded === undefined) delete all[id];
        else all[id] = shape as DockShape;
      }
      return all;
    },
    ask(layout) {
      for (const id of new Set([...Object.keys(held), ...panels.keys(), ...Object.keys(layout)])) {
        let one = panels.get(id);
        if (!one) panels.set(id, (one = { size: askedOf(held[id]?.size, clock, most), folded: askedOf(held[id]?.folded, clock, most) }));
        const { size, folded } = layout[id] ?? {};
        if (!same(size, one.size.now())) one.size.ask(size);
        if (!same(folded, one.folded.now())) one.folded.ask(folded);
      }
    },
  };
}

/** What was asked for last of what a part draws as `given`: the same object for its life, made by `kit`. */
export function useAsked<T>(given: T, kit: (given: T) => Kit<T>): Asked<T> {
  const made = useRef<Kit<T> | null>(null);
  const asked = (made.current ??= kit(given));
  // Once it is drawn: a render that React throws away gives nothing.
  useBrowserLayoutEffect(() => asked.give(given));
  return asked;
}
