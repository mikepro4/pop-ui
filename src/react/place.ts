// Where a floating part stands: beside its anchor on the side asked for, flipped to the other side when it does not
// fit there and fits better there, shifted along its side to stay a margin inside the window and outside the safe
// insets. Pure arithmetic over rectangles, so it is the same on a server, in a test and in a browser; the parts
// measure and write the result themselves.
import type { Align, Side } from './parts.ts';

export type Box = { left: number; top: number; width: number; height: number };

export type PlaceOptions = {
  /** The anchor's rectangle in the window (a point is a rectangle of no size). */
  anchor: Box;
  /** The floating part's own size. */
  size: { width: number; height: number };
  /** The window's size. */
  view: { width: number; height: number };
  side?: Side;
  align?: Align;
  /** From the anchor. Default 6. */
  offset?: number;
  /** Kept free inside the window. Default 8. */
  margin?: number;
  /** The screen's safe insets, kept clear too. */
  insets?: { top?: number; right?: number; bottom?: number; left?: number };
};

export type Placed = {
  left: number;
  top: number;
  /** The side it stands on after flipping. */
  side: Side;
  align: Align;
  /** The room on its side, along the side's axis: a list taller than this scrolls. */
  room: number;
};

const OPPOSITE: Readonly<Record<Side, Side>> = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' };

function clamp(value: number, low: number, high: number): number {
  return high < low ? low : Math.min(high, Math.max(low, value));
}

export function place(options: PlaceOptions): Placed {
  const { anchor, size, view } = options;
  const align = options.align ?? 'start';
  const offset = options.offset ?? 6;
  const margin = options.margin ?? 8;
  const inset = options.insets ?? {};
  const bounds = {
    left: margin + (inset.left ?? 0),
    top: margin + (inset.top ?? 0),
    right: view.width - margin - (inset.right ?? 0),
    bottom: view.height - margin - (inset.bottom ?? 0),
  };
  const room = (side: Side): number => {
    switch (side) {
      case 'top':
        return anchor.top - offset - bounds.top;
      case 'bottom':
        return bounds.bottom - (anchor.top + anchor.height + offset);
      case 'left':
        return anchor.left - offset - bounds.left;
      case 'right':
        return bounds.right - (anchor.left + anchor.width + offset);
    }
  };
  const need = (side: Side): number => (side === 'top' || side === 'bottom' ? size.height : size.width);

  let side = options.side ?? 'bottom';
  if (room(side) < need(side)) {
    const other = OPPOSITE[side];
    if (room(other) >= need(other) || room(other) > room(side)) side = other;
  }

  // Along the side: the alignment asked for, turned over when it would run out of the window and the other fits.
  const across = (start: number, length: number, low: number, high: number, extent: number): { at: number; align: Align } => {
    const fromStart = start;
    const fromEnd = start + length - extent;
    let chosen = align;
    if (align === 'start' && fromStart + extent > high && fromEnd >= low) chosen = 'end';
    else if (align === 'end' && fromEnd < low && fromStart + extent <= high) chosen = 'start';
    const at = chosen === 'start' ? fromStart : chosen === 'end' ? fromEnd : start + (length - extent) / 2;
    return { at: clamp(at, low, high - extent), align: chosen };
  };

  let left: number;
  let top: number;
  let aligned: Align;
  if (side === 'top' || side === 'bottom') {
    // Taller than its room, it is held to the room (the part scrolls its list) and stands at the room's edge.
    const height = Math.min(size.height, Math.max(0, room(side)));
    top = side === 'bottom' ? anchor.top + anchor.height + offset : anchor.top - offset - height;
    top = Math.max(bounds.top, top);
    const a = across(anchor.left, anchor.width, bounds.left, bounds.right, size.width);
    left = a.at;
    aligned = a.align;
  } else {
    left = side === 'right' ? anchor.left + anchor.width + offset : anchor.left - offset - size.width;
    left = clamp(left, bounds.left, bounds.right - size.width);
    const a = across(anchor.top, anchor.height, bounds.top, bounds.bottom, size.height);
    top = a.at;
    aligned = a.align;
  }
  const placedRoom = side === 'top' || side === 'bottom' ? Math.max(0, room(side)) : Math.max(0, bounds.bottom - bounds.top);
  return { left: Math.round(left), top: Math.round(top), side, align: aligned, room: Math.floor(placedRoom) };
}

/** A point as a rectangle of no size. */
export function pointBox(point: { x: number; y: number }): Box {
  return { left: point.x, top: point.y, width: 0, height: 0 };
}

/** The rectangle of an element, as a Box. */
export function boxOf(element: Element): Box {
  const r = element.getBoundingClientRect();
  return { left: r.left, top: r.top, width: r.width, height: r.height };
}
