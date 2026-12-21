// Placement as plain arithmetic: given the edges of the thing a floating part belongs to, the part's own size and the
// window, say where the part's corner goes. No DOM here (float.ts measures and writes), so a server, a test and a
// browser all get the same answer.
//
// The two sides along one axis are candidates. The side asked for wins when the part fits there; otherwise the side
// facing it wins when it fits; otherwise a fallback side (or the one facing it) when it fits; otherwise whichever of
// the first two has more room. Along the other axis the part lines up with the anchor's
// start, centre or end, turns its alignment over when that keeps it inside, and is finally pushed inside the field
// (the window less its margin and the screen's safe insets).
import type { Align, Side } from './parts.ts';

/** A rectangle by its four edges, in window pixels. A point is a rectangle whose edges meet. */
export type Edges = { left: number; top: number; right: number; bottom: number };

export type Request = {
  /** What the part stands beside. */
  anchor: Edges;
  /** The part's own size, untransformed. */
  width: number;
  height: number;
  /** The window's inner size. */
  viewport: { width: number; height: number };
  side?: Side;
  align?: Align;
  /** Where to go when neither the side asked for nor the one facing it has room (a submenu on a narrow screen: below
   *  its line rather than over it). Left out, the side with more room is taken. */
  fallback?: Side;
  /** Whether the side facing the one asked for may be taken. Default true; false when that side would cover what the
   *  part is about (a row's name: its own control), so the fallback comes next. */
  flip?: boolean;
  /** Between the anchor and the part. Default 6. */
  gap?: number;
  /** Kept free at every edge of the window. Default 8. */
  margin?: number;
  /** The screen's safe areas, kept free as well. */
  insets?: Partial<Edges>;
  /** A right-to-left page: start and end along a horizontal edge are read from the right. */
  rtl?: boolean;
};

/** Where the part goes: the rectangle it takes (held to its room), the side and alignment it ended with, and the
 *  room it has along the window's height there (a list taller than its room scrolls). Not rounded: the page rounds
 *  where it writes it. */
export type Placement = { box: Edges; side: Side; align: Align; room: number };

type Axis = 'x' | 'y';

/** Each side: the axis it moves the part along, which way, and the side across from it. */
const SIDES: Readonly<Record<Side, { axis: Axis; outward: -1 | 1; facing: Side }>> = {
  top: { axis: 'y', outward: -1, facing: 'bottom' },
  bottom: { axis: 'y', outward: 1, facing: 'top' },
  left: { axis: 'x', outward: -1, facing: 'right' },
  right: { axis: 'x', outward: 1, facing: 'left' },
};

const low = (e: Edges, axis: Axis): number => (axis === 'x' ? e.left : e.top);
const high = (e: Edges, axis: Axis): number => (axis === 'x' ? e.right : e.bottom);
const within = (value: number, min: number, max: number): number => (max < min ? min : value < min ? min : value > max ? max : value);

export function placeBeside(request: Request): Placement {
  const { anchor, viewport } = request;
  const gap = request.gap ?? 6;
  const margin = request.margin ?? 8;
  const inset = request.insets ?? {};
  const field: Edges = {
    left: margin + (inset.left ?? 0),
    top: margin + (inset.top ?? 0),
    right: viewport.width - margin - (inset.right ?? 0),
    bottom: viewport.height - margin - (inset.bottom ?? 0),
  };
  const length = (axis: Axis): number => (axis === 'x' ? request.width : request.height);

  // The free length between the anchor (and the gap) and the field's edge, on one side.
  const candidate = (side: Side): { side: Side; free: number; fits: boolean } => {
    const { axis, outward } = SIDES[side];
    const free = outward > 0 ? high(field, axis) - high(anchor, axis) - gap : low(anchor, axis) - gap - low(field, axis);
    return { side, free, fits: free >= length(axis) };
  };
  const asked = candidate(request.side ?? 'bottom');
  const facing = candidate(SIDES[asked.side].facing);
  const spare = request.fallback ? [candidate(request.fallback), candidate(SIDES[request.fallback].facing)] : [];
  const flip = request.flip !== false;
  const chosen =
    [asked, ...(flip ? [facing] : []), ...spare].find((c) => c.fits) ?? (flip ? (facing.free > asked.free ? facing : asked) : (spare[0] ?? asked));

  const { axis, outward } = SIDES[chosen.side];
  const cross: Axis = axis === 'x' ? 'y' : 'x';

  // Along the side's own axis. A list cannot grow narrower, but it can scroll: on a top or bottom side it is held to
  // the free length (never more than the field; with no free length at all, the whole field, over the anchor); on a
  // left or right side it is pushed inside the field.
  const fieldHeight = Math.max(0, field.bottom - field.top);
  const free = Math.min(fieldHeight, Math.max(0, chosen.free));
  const room = axis === 'y' ? (free > 0 ? free : fieldHeight) : fieldHeight;
  const drawn = axis === 'y' ? Math.min(length(axis), room) : length(axis);
  const along = outward > 0 ? high(anchor, axis) + gap : low(anchor, axis) - gap - drawn;
  const main = within(along, low(field, axis), high(field, axis) - drawn);

  // Across it: start, centre or end of the anchor, the alignment turned over when only the other one stays inside.
  const size = length(cross);
  const flipped = cross === 'x' && request.rtl === true;
  const asStart = flipped ? high(anchor, cross) - size : low(anchor, cross);
  const asEnd = flipped ? low(anchor, cross) : high(anchor, cross) - size;
  const fitsAt = (at: number): boolean => at >= low(field, cross) && at + size <= high(field, cross);
  let align: Align = request.align ?? 'start';
  if (align === 'start' && !fitsAt(asStart) && fitsAt(asEnd)) align = 'end';
  else if (align === 'end' && !fitsAt(asEnd) && fitsAt(asStart)) align = 'start';
  const at = align === 'start' ? asStart : align === 'end' ? asEnd : (low(anchor, cross) + high(anchor, cross) - size) / 2;
  const across = within(at, low(field, cross), high(field, cross) - size);

  const left = axis === 'x' ? main : across;
  const top = axis === 'y' ? main : across;
  const height = axis === 'y' ? drawn : Math.min(request.height, room);
  return { box: { left, top, right: left + request.width, bottom: top + height }, side: chosen.side, align, room };
}

/** A point, as edges that meet. */
export function pointEdges(point: { x: number; y: number }): Edges {
  return { left: point.x, right: point.x, top: point.y, bottom: point.y };
}
