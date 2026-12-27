'use client';
// A long list drawn in part: the rows a person can see, a margin of rows either side, and every row the component
// must keep (the one with the keyboard, the ones being carried), placed over a spacer as tall as the whole list.
//
// - At or under the threshold nothing is placed: every row is drawn in the flow, and the hook only measures.
// - The pitch (a row's height and the gap after it) is read from a drawn row, and read again when that row changes
//   size, so the same list is right in every density scope without a number in the script.
// - The scroller is read on its scroll (passive, at most once a frame) and when it changes size; React hears only a
//   change of the first or last row drawn, or of the row stuck at the top.
// - Other rows given are read about once they are drawn, never in the middle of it: only the first reading, without
//   which there is nothing to place the rows by, is made in the effect itself.
// - Roles, names and counts are the component's: the hook draws nothing.
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import { afterDrawing } from './after-drawing.ts';
import { useBrowserLayoutEffect } from './parts.ts';

export type VirtualRowsOptions = {
  count: number;
  /** The element that scrolls (a panel's body). */
  scroller: RefObject<HTMLElement | null>;
  /** The list inside it, when it does not start at the scroller's top: its offset is measured. Default: the scroller itself. */
  list?: RefObject<HTMLElement | null>;
  /** A fixed row height in px. Default: measured from the first drawn row, again whenever its height changes. */
  rowHeight?: number;
  /** Space between rows in px (a hairline row sets 0). Default 0. */
  gap?: number;
  /** Space above the first row and below the last. Default 0. */
  pad?: number;
  /** Rows drawn either side of the window. Default 6. */
  overscan?: number;
  /** At or under this many rows every row is drawn. Default 40. */
  threshold?: number;
  /** Rows that stay drawn wherever the window is: the focused row, rows being dragged. */
  pinned?: readonly number[];
  /** For a tree: the index of the row to keep stuck at the top when the window starts at first (its nearest group above), or null. */
  stickyFor?: (first: number) => number | null;
  /** One of several lists in a scroller: what stands over it there (how many rows, say). With another answer the list is
   *  somewhere else, though nothing of its own has changed, and its window is read again. */
  above?: number | string;
};

export type VirtualRows = {
  /** True past the threshold. */
  virtual: boolean;
  /** The indices to draw, in order: the window, the overscan and the pinned rows. */
  indices: readonly number[];
  first: number;
  last: number;
  /** The row to draw stuck at the top, if any. */
  sticky: number | null;
  /** On the list element: its height (the spacer) and position relative. */
  listProps: { style: CSSProperties; 'data-virtual'?: '' };
  /** On each drawn row: its place, and a ref on the first row for measuring. */
  rowProps(index: number): { style: CSSProperties; 'data-index': number; ref?: (element: HTMLElement | null) => void };
  /** Scroll so the row is in view: nearest moves the least; third puts it a third of the way down; start at the top. */
  scrollToIndex(index: number, how?: 'nearest' | 'third' | 'start'): void;
  /** The row at a point in the list's own pixels (for a drag), or -1. */
  indexAt(y: number): number;
};

type Span = { first: number; last: number; sticky: number | null };

const NONE: CSSProperties = {};

/** Where the list's own pixels start inside the scroller's content, and the scale the scroller is drawn at. */
function geometry(scroller: HTMLElement, list: HTMLElement): { offset: number; scale: number } {
  const outer = scroller.getBoundingClientRect();
  const scale = scroller.offsetHeight > 0 && outer.height > 0 ? outer.height / scroller.offsetHeight : 1;
  if (list === scroller) return { offset: 0, scale };
  const inner = list.getBoundingClientRect();
  return { offset: (inner.top - outer.top) / scale + scroller.scrollTop - scroller.clientTop, scale };
}

/** The rows seen in a view of `height` px whose top is `top` px down the list, as [first, last], both drawn whole or in part. */
export function seenRows(top: number, height: number, count: number, pitch: number, pad: number): [number, number] {
  if (count <= 0 || pitch <= 0) return [0, -1];
  const clamp = (i: number): number => Math.min(count - 1, Math.max(0, i));
  const first = clamp(Math.floor((top - pad) / pitch));
  const last = clamp(Math.ceil((top + Math.max(0, height) - pad) / pitch) - 1);
  return [first, Math.max(first, last)];
}

export function useVirtualRows(options: VirtualRowsOptions): VirtualRows {
  return useRowsInView(options);
}

/** The same for a part of the kit that may find its rows scrolled by another box, which no size of that box tells: `look`
 *  reads the window there and then, as a size of the scroller has it read. */
export function useRowsInView(options: VirtualRowsOptions): VirtualRows & { look(): void } {
  const { count, rowHeight, gap = 0, pad = 0, overscan = 6, threshold = 40, pinned, above } = options;
  const virtual = count > threshold;
  const latest = useRef(options);
  latest.current = options;

  // The height of the row measured, in its own pixels (0 until one is drawn), unless the component gives one.
  const [measured, setMeasured] = useState(0);
  const height = rowHeight ?? measured;
  const pitch = height > 0 ? height + gap : 0;
  const [span, setSpan] = useState<Span>({ first: 0, last: -1, sticky: null });
  // The window last set: a reading that finds the same asks React for nothing.
  const spanNow = useRef(span);
  // Whether the last reading found a row in view that is not drawn yet.
  const bare = useRef(false);

  // What a reading needs, kept where the listeners can reach it without being bound again.
  const now = useRef({ pitch, pad, overscan, count, virtual });
  now.current = { pitch, pad, overscan, count, virtual };

  const listOf = useCallback((): HTMLElement | null => (latest.current.list ?? latest.current.scroller).current, []);

  /** The window as the scroller stands now: what is to be set, when it changed. */
  const read = useCallback((): (() => void) | undefined => {
    const sc = latest.current.scroller.current;
    const list = listOf();
    const { pitch: p, pad: top, overscan: more, count: n, virtual: on } = now.current;
    if (!sc || !list || !on || p <= 0) return undefined;
    const y = sc.scrollTop - geometry(sc, list).offset;
    const [seenFirst, seenLast] = seenRows(y, sc.clientHeight, n, p, top);
    // One of several lists in a scroller may be out of sight, its margin too: it has the one row that is measured.
    const either = y + sc.clientHeight < -more * p || y > (n + more) * p ? 0 : more;
    const first = Math.max(0, seenFirst - either);
    const last = Math.min(n - 1, seenLast + either);
    const sticky = latest.current.stickyFor?.(seenFirst) ?? null;
    const was = spanNow.current;
    if (was.first === first && was.last === last && was.sticky === sticky) return undefined;
    bare.current = sc.clientHeight > 0 && (seenFirst < was.first || seenLast > was.last);
    spanNow.current = { first, last, sticky };
    return () => setSpan(spanNow.current);
  }, [listOf]);

  // A row in view that is not drawn yet is drawn in the frame whose size it is, so that a list shown again is not
  // painted without its rows first. Rows for the margin alone wait their turn: React draws all that waits with what it is
  // told to draw at once, the next height of the box that is being dragged too, and that is a size changed while sizes
  // are being told, which a browser tells the window as an error.
  const look = useCallback((): void => {
    const set = read();
    if (set && bare.current) flushSync(set);
    else set?.();
  }, [read]);

  // The row that is measured: the first one drawn. Watched for a change of its size (a density scope set later).
  const measuredEl = useRef<HTMLElement | null>(null);
  const watcher = useRef<ResizeObserver | null>(null);
  // The height last set, so a reading that finds the same asks React for nothing (a setter given the same value may
  // still draw the component once before it gives up).
  const heightNow = useRef(0);
  const measure = useCallback((): (() => void) | undefined => {
    const el = measuredEl.current;
    if (!el || latest.current.rowHeight !== undefined) return undefined;
    const h = el.offsetHeight;
    if (h <= 0 || h === heightNow.current) return undefined;
    heightNow.current = h;
    return () => setMeasured(h);
  }, []);
  const measureRef = useCallback(
    (el: HTMLElement | null): void => {
      if (measuredEl.current === el) return;
      if (measuredEl.current) watcher.current?.unobserve(measuredEl.current);
      measuredEl.current = el;
      if (!el) return;
      const Observer = (el.ownerDocument.defaultView as (Window & { ResizeObserver?: typeof ResizeObserver }) | null)?.ResizeObserver;
      if (Observer && !watcher.current) watcher.current = new Observer(() => measure()?.());
      watcher.current?.observe(el);
    },
    [measure],
  );
  useEffect(
    () => () => {
      watcher.current?.disconnect();
      watcher.current = null;
    },
    [],
  );
  // The scroller as drawn now: read after every commit, so a part that draws another element (a panel that became a
  // sheet) is heard on the new one.
  const [scrollEl, setScrollEl] = useState<HTMLElement | null>(null);
  useBrowserLayoutEffect(() => {
    const el = latest.current.scroller.current;
    if (el !== scrollEl) setScrollEl(el);
  });
  // After a commit that drew rows: the measured row's height (a read of layout, never once a frame), then the window.
  // The first of each at once, any other when all that is being drawn stands.
  useBrowserLayoutEffect(() => {
    if (heightNow.current) afterDrawing(measure, measure);
    else measure()?.();
  });
  useBrowserLayoutEffect(() => {
    if (spanNow.current.last >= 0) afterDrawing(read, read);
    else read()?.();
  }, [read, pitch, pad, overscan, count, virtual, scrollEl, above]);

  // The scroller's scroll, joined to a frame, and its size.
  useEffect(() => {
    const sc = scrollEl;
    const view = sc?.ownerDocument.defaultView;
    if (!sc || !view || !virtual) return;
    let frame = 0;
    const scrolled = (): void => {
      if (!frame) frame = view.requestAnimationFrame(() => {
        frame = 0;
        read()?.();
      });
    };
    sc.addEventListener('scroll', scrolled, { passive: true });
    const Observer = (view as Window & { ResizeObserver?: typeof ResizeObserver }).ResizeObserver;
    const sized = Observer ? new Observer(look) : null;
    // From the next frame on: a component may find its scroller as a size is told, and one that is first watched then
    // comes too late for that frame, which a browser tells the window as an error.
    const soon = view.requestAnimationFrame(() => sized?.observe(sc));
    return () => {
      view.cancelAnimationFrame(soon);
      if (frame) view.cancelAnimationFrame(frame);
      sc.removeEventListener('scroll', scrolled);
      sized?.disconnect();
    };
  }, [scrollEl, virtual, read, look]);

  const placed = virtual && pitch > 0;
  // Before a row has been measured, a long list draws its first rows in the flow (a server's page too), and places
  // them as soon as one is measured, before the browser paints.
  const first = placed ? Math.min(span.first, Math.max(0, count - 1)) : 0;
  const last = placed ? Math.min(span.last < 0 ? Math.min(count - 1, overscan * 2) : span.last, count - 1) : virtual ? Math.min(count - 1, overscan * 2) : count - 1;
  const pinKey = placed && pinned ? [...new Set(pinned)].filter((i) => i >= 0 && i < count && (i < first || i > last)).sort((a, b) => a - b).join(' ') : '';
  const indices = useMemo(() => {
    const out: number[] = [];
    const extra = pinKey ? pinKey.split(' ').map(Number) : [];
    let k = 0;
    for (let i = first; i <= last; i += 1) {
      while (k < extra.length && extra[k]! < i) out.push(extra[k++]!);
      out.push(i);
    }
    while (k < extra.length) out.push(extra[k++]!);
    return out;
  }, [first, last, pinKey]);

  const measureAt = indices[0] ?? -1;
  const rowProps = useCallback(
    (index: number) => {
      const style: CSSProperties = placed ? { position: 'absolute', insetInline: 0, top: pad + index * pitch } : NONE;
      return index === measureAt ? { style, 'data-index': index, ref: measureRef } : { style, 'data-index': index };
    },
    [placed, pad, pitch, measureAt, measureRef],
  );

  const listProps = useMemo<VirtualRows['listProps']>(
    () => (virtual ? { style: placed ? { position: 'relative', height: pad * 2 + count * pitch } : NONE, 'data-virtual': '' } : { style: NONE }),
    [virtual, placed, pad, count, pitch],
  );

  const scrollToIndex = useCallback(
    (index: number, how: 'nearest' | 'third' | 'start' = 'nearest'): void => {
      const sc = latest.current.scroller.current;
      const list = listOf();
      const { pitch: p, pad: top, count: n } = now.current;
      if (!sc || !list || p <= 0 || index < 0 || index >= n) return;
      const y = geometry(sc, list).offset + top + index * p;
      const h = sc.clientHeight;
      let to = sc.scrollTop;
      if (how === 'start') to = y;
      else if (how === 'third') to = y - h / 3;
      else if (y < sc.scrollTop + p) to = y - p;
      else if (y + p > sc.scrollTop + h - p) to = y + 2 * p - h;
      to = Math.max(0, Math.round(to));
      if (to !== sc.scrollTop) sc.scrollTop = to;
    },
    [listOf],
  );

  const indexAt = useCallback(
    (y: number): number => {
      if (pitch <= 0 || y < pad) return -1;
      const i = Math.floor((y - pad) / pitch);
      return i < count ? i : -1;
    },
    [pitch, pad, count],
  );

  return { virtual, indices, first, last, sticky: placed ? span.sticky : null, listProps, rowProps, scrollToIndex, indexAt, look };
}
