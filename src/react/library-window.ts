'use client';
// The window of a long grid: only the rows in view and a margin either side are drawn, each at its place over a box as
// tall as all of them. Private to the library browser for now; a shared hook for long lists of rows is planned, and the
// browser moves to it once that is in the package.
//
// Rows are measured, never assumed: each row drawn is measured as laid out, and one not drawn yet is taken to be as
// tall as the rows like it (`like`: a head with a line of about, one without, a row of cards of one shape), until it is
// drawn. Scrolling draws again only when the first or the last row drawn changes, never every frame; a row that must
// stay drawn (the one with focus) stays whatever the scroll.
import { useEffect, useRef, useState } from 'react';
import type { Row } from './library-model.ts';
import { useBrowserLayoutEffect } from './parts.ts';

/** What is known of the rows' heights, at one layout of the grid (`at`: its width and its columns). */
export type Heights = {
  at: string;
  /** The first row measured of those alike. */
  like: ReadonlyMap<string, number>;
  /** The rows that turned out another height than those like them. */
  own: ReadonlyMap<string, number>;
};
export const NO_HEIGHTS: Heights = { at: '', like: new Map(), own: new Map() };

/** Where each row starts: by its own height, else by the rows like it, else by a guess. */
export function placesOf<T>(rows: readonly Row<T>[], heights: Heights, guess: (row: Row<T>) => number): number[] {
  const guessed = new Map<string, number>();
  return offsetsOf(
    rows.map((row) => {
      const known = (heights.own.size ? heights.own.get(row.key) : undefined) ?? heights.like.get(row.like) ?? guessed.get(row.like);
      if (known !== undefined) return known;
      const h = guess(row);
      guessed.set(row.like, h);
      return h;
    }),
  );
}

/** The heights with what was just measured, or the same object when it says nothing new. */
export function learn(now: Heights, at: string, measured: readonly { key: string; like: string; height: number }[]): Heights {
  // Another layout: every row is measured anew, and until then is as tall as those like it were.
  const fresh = now.at !== at;
  const like = new Map(now.like);
  const own = new Map(fresh ? [] : now.own);
  const seen = new Set<string>();
  let news = false;
  for (const { key, like: name, height } of measured) {
    // A row not laid out (the grid hidden behind the details) says nothing.
    if (!height) continue;
    if (fresh ? !seen.has(name) : !like.has(name)) {
      seen.add(name);
      like.set(name, height);
      news = true;
    }
    if (like.get(name) === height ? own.delete(key) : own.get(key) !== height) {
      if (like.get(name) !== height) own.set(key, height);
      news = true;
    }
  }
  return news ? { at, like, own } : now;
}

/** Where each row starts, from the heights of all of them: n + 1 numbers, the last the whole height. */
export function offsetsOf(heights: readonly number[]): number[] {
  const out = new Array<number>(heights.length + 1);
  out[0] = 0;
  for (let i = 0; i < heights.length; i += 1) out[i + 1] = out[i]! + heights[i]!;
  return out;
}

/** The first row whose bottom is below `y` (a binary search over the offsets). */
export function rowAt(offsets: readonly number[], y: number): number {
  let low = 0;
  let high = offsets.length - 2;
  if (high < 0) return 0;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (offsets[mid + 1]! <= y) low = mid + 1;
    else high = mid;
  }
  return low;
}

/** The rows that meet [top − margin, top + height + margin]: first and last, inclusive; last < first when none. */
export function windowOf(offsets: readonly number[], top: number, height: number, margin: number): { first: number; last: number } {
  const count = offsets.length - 1;
  if (count <= 0) return { first: 0, last: -1 };
  const from = Math.max(0, top - margin);
  const to = top + height + margin;
  const first = rowAt(offsets, from);
  let last = rowAt(offsets, Math.max(from, to - 0.001));
  if (offsets[last]! >= to && last > first) last -= 1;
  return { first, last: Math.min(count - 1, last) };
}

/** What is seen of the grid, in the grid's own measure: where it is seen from (less than 0 while something stands over it
 *  in the same scroll) and how much of it. */
export type Sight = { top(): number; height(): number };

/**
 * The rows to draw for a scroller: under `all` rows every one is drawn; past it, the window of what is seen with
 * `margin` px either side. It draws again only when the first or the last row of the window changes (a scroll, the
 * scroller's height, the rows). `again` works it out at once, for a scroll the caller has just made.
 */
export function useRowWindow(scroller: HTMLElement | null, sight: Sight, offsets: readonly number[], margin: number, all: number): { first: number; last: number; again(): void } {
  const count = offsets.length - 1;
  const [range, setRange] = useState(() => (count <= all ? { first: 0, last: count - 1 } : windowOf(offsets, 0, 800, margin)));
  const latest = useRef({ offsets, margin, all, count, sight });
  latest.current = { offsets, margin, all, count, sight };
  const measure = (): void => {
    const { offsets: o, margin: m, all: a, count: n, sight: s } = latest.current;
    const next = n <= a ? { first: 0, last: n - 1 } : windowOf(o, s.top(), s.height() || 800, m);
    setRange((now) => (now.first === next.first && now.last === next.last ? now : next));
  };
  // The rows changed: the window again, now.
  useBrowserLayoutEffect(measure, [offsets, margin, all]);
  useEffect(() => {
    const el = scroller;
    if (!el) return;
    measure();
    el.addEventListener('scroll', measure, { passive: true });
    const Observer = el.ownerDocument.defaultView?.ResizeObserver;
    const sizes = Observer ? new Observer(() => measure()) : null;
    sizes?.observe(el);
    return () => {
      el.removeEventListener('scroll', measure);
      sizes?.disconnect();
    };
  }, [scroller]);
  return { ...range, again: measure };
}
