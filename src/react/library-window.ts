'use client';
// The window of a long grid: only the rows in view and a margin either side are drawn, each at its place over a box as
// tall as all of them. Private to the library browser for now; a shared hook for long lists of rows is planned, and the
// browser moves to it once that is in the package.
//
// Rows are measured, never assumed: the browser tells the window each kind of row's height as laid out. Scrolling
// draws again only when the first or the last row drawn changes, never every frame; a row that must stay drawn (the
// one with focus) stays whatever the scroll.
import { useEffect, useRef, useState } from 'react';

/** Where each row starts, from the heights of all of them: n + 1 numbers, the last the whole height. */
export function offsetsOf(heights: readonly number[]): number[] {
  const out = new Array<number>(heights.length + 1);
  out[0] = 0;
  for (let i = 0; i < heights.length; i += 1) out[i + 1] = out[i]! + heights[i]!;
  return out;
}

/** The first row whose bottom is below `y` (a binary search over the offsets). */
function rowAt(offsets: readonly number[], y: number): number {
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

/**
 * The rows to draw for a scroller: under `all` rows every one is drawn; past it, the window of what is seen with
 * `margin` px either side. It draws again only when the first or the last row of the window changes (a scroll, the
 * scroller's height, the rows).
 */
export function useRowWindow(scroller: HTMLElement | null, offsets: readonly number[], margin: number, all: number): { first: number; last: number } {
  const count = offsets.length - 1;
  const [range, setRange] = useState(() => (count <= all ? { first: 0, last: count - 1 } : windowOf(offsets, 0, 800, margin)));
  const latest = useRef({ offsets, margin, all, count, scroller });
  latest.current = { offsets, margin, all, count, scroller };
  const measure = (): void => {
    const el = latest.current.scroller;
    const { offsets: o, margin: m, all: a, count: n } = latest.current;
    const next = n <= a ? { first: 0, last: n - 1 } : windowOf(o, el?.scrollTop ?? 0, el?.clientHeight || 800, m);
    setRange((now) => (now.first === next.first && now.last === next.last ? now : next));
  };
  // The rows changed: the window again, now.
  useEffect(measure, [offsets, margin, all]);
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
  return range;
}
