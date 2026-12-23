'use client';
// A hand over rows that change by themselves, as a load goes on: a pointer that rests on them, or a finger that is down on
// them and may be scrolling them. While there is one, nothing moves under it:
//
// - The list keeps its rows in the order they stand in (`over`), and puts them in order anew once the hand has gone.
// - The row under it stays where it is as those over it grow, come and leave: they are scrolled by as much, as far as there
//   is room for that.
// - A press takes the row that it began on, and of that the button it began on, or nothing. And where nothing could hold the
//   rows, it takes none that has only just come under a pointer at rest: a person has not seen yet that it is there.
//
// A finger is followed by its touch and not by its pointer, which a browser takes away as it begins to scroll.
import { useEffect, useRef, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type TouchEvent as ReactTouchEvent } from 'react';
import { scrollerRound } from './drag-scroll.ts';
import { byPointer } from './lift-guard.ts';
import { useBrowserLayoutEffect } from './parts.ts';
import { IN_FLIGHT_MS } from './second-press.ts';

/** How long after it has lifted a finger is still over the rows: a browser may press only then, and presses what is there. */
const LIFTED_MS = 350;
const LIFTS = ['touchend', 'touchcancel'] as const;

export type HandOverOptions = {
  /** The row that an element stands in, by its id, or null. */
  rowAt(element: Element): string | null;
  /** A row on the page by its id, with all that belongs to it. */
  rowOf(id: string): HTMLElement | null;
  /** The hand has gone: draw the rows anew. */
  onGone(): void;
};

type Pointed = ReactPointerEvent<HTMLElement>;

export type HandOver = {
  /** Whether a hand is over the rows, as they are drawn. */
  over: boolean;
  /** For the element that holds the rows. */
  handlers: {
    onPointerOver(event: Pointed): void;
    onPointerMove(event: Pointed): void;
    onPointerLeave(event: Pointed): void;
    onPointerDownCapture(event: Pointed): void;
    onClickCapture(event: ReactMouseEvent<HTMLElement>): void;
    onTouchStart(event: ReactTouchEvent<HTMLElement>): void;
  };
};

/** Follows the hand over the rows of a list that changes by itself, and holds them under it. */
export function useHandOver(options: HandOverOptions): HandOver {
  const latest = useRef(options);
  latest.current = options;
  /** The row under the hand: null where it is on none, undefined while there is no hand. */
  const on = useRef<string | null | undefined>(undefined);
  /** Where a pointer is. A finger's place is not needed: it covers what is under it. */
  const place = useRef<{ x: number; y: number } | null>(null);
  /** The row that has gone from under a pointer at rest, and when the rows last went on under it. */
  const lost = useRef<{ row: string; at: number } | null>(null);
  /** The row that the press now going on may take, the one it began on or none, and the button in it that it began on. */
  const press = useRef<{ row: string | null; button: Element | null } | null>(null);
  const fingers = useRef(new Set<EventTarget>());
  const lifted = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(lifted.current), []);

  /** Whether what is under the pointer has only just come there. */
  const unseen = (): boolean => lost.current !== null && performance.now() - lost.current.at < IN_FLIGHT_MS;

  // Where the row under the hand stands is read before the drawing changes the page.
  const held = on.current ?? null;
  const stood = held === null ? undefined : options.rowOf(held)?.getBoundingClientRect().top;
  useBrowserLayoutEffect(() => {
    if (stood === undefined) return;
    const row = options.rowOf(held!);
    const by = row ? row.getBoundingClientRect().top - stood : 0;
    const box = scrollerRound(row);
    if (box && by) box.scrollTop += by;
    if (!place.current) return;
    const stands = row?.getBoundingClientRect();
    if (stands && place.current.y >= stands.top && place.current.y < stands.bottom) return;
    lost.current = { row: unseen() ? lost.current!.row : held!, at: performance.now() };
  });

  const rowAt = (target: EventTarget): string | null => latest.current.rowAt(target as Element);
  const buttonAt = (target: EventTarget): Element | null => (target as Element).closest('button');
  /** A pointer, and not a finger's. */
  const points = ({ pointerType }: Pointed): boolean => pointerType !== 'touch' && !fingers.current.size;
  const follow = ({ clientX: x, clientY: y }: Pointed): void => {
    // A browser tells of what has come under a pointer at rest as of a move, at the place where it was.
    if (x !== place.current?.x || y !== place.current.y) lost.current = null;
    place.current = { x, y };
  };
  const gone = (): void => {
    if (on.current === undefined) return;
    on.current = undefined;
    place.current = lost.current = null;
    latest.current.onGone();
  };

  return {
    over: on.current !== undefined,
    handlers: {
      onPointerOver: (event) => {
        if (!points(event)) return;
        // What a row has opened elsewhere on the page, its menu, is told of here too, and is none of the rows.
        if (!event.currentTarget.contains(event.target as Node)) return gone();
        follow(event);
        on.current = rowAt(event.target);
      },
      onPointerMove: (event) => {
        if (points(event) && on.current !== undefined) follow(event);
      },
      onPointerLeave: (event) => {
        if (points(event)) gone();
      },
      onPointerDownCapture: ({ target }) => {
        const row = rowAt(target);
        press.current = { row: unseen() && row !== lost.current!.row ? null : row, button: buttonAt(target) };
      },
      onClickCapture: (event) => {
        const began = press.current;
        press.current = null;
        // A click with no press before it is a reader's, a switch's or a script's.
        if (!began || !byPointer(event.nativeEvent) || (rowAt(event.target) === began.row && buttonAt(event.target) === began.button)) return;
        event.preventDefault();
        event.stopPropagation();
      },
      onTouchStart: ({ target }) => {
        clearTimeout(lifted.current);
        on.current = rowAt(target);
        place.current = lost.current = null;
        const down = fingers.current;
        if (down.has(target)) return;
        down.add(target);
        // Heard where it came down, which may leave the page before it lifts: its touch comes to that alone then.
        const up = (event: Event): void => {
          if ((event as TouchEvent).targetTouches.length) return;
          for (const type of LIFTS) target.removeEventListener(type, up);
          down.delete(target);
          if (!down.size) lifted.current = setTimeout(gone, LIFTED_MS);
        };
        for (const type of LIFTS) target.addEventListener(type, up);
      },
    },
  };
}
