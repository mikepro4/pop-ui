// The one arithmetic between the screen and a picture. Three places a point can be told in: the page's pixels (what a
// pointer event says), the pixels of the area the picture is looked at through (what a part is placed by), and the
// frame's own units (what a thing's numbers are). Then the view's sums: fitted, zoomed about a point, moved, held; and
// boxes that are turned. No page and no React: every part of the canvas asks it, and none writes its own.
import { FIT, type View } from './frame-view.ts';

/** A point in the frame's units. */
export type Point = { x: number; y: number };

/** A thing's box in the frame's units: its upright box, turned by `turn` degrees, clockwise, about its middle. */
export type Box = { x: number; y: number; w: number; h: number; turn?: number };

/** A width and a height: a frame's in its units, an area's in its own pixels. */
export type Size = { width: number; height: number };

/** Where an element's corner stands in the page's pixels, and how many of them one of its own is drawn as (1, unless
 *  something round it is scaled). */
export type Placed = { left: number; top: number; scaleX: number; scaleY: number };

/** The area a picture is looked at through: its size in its own pixels, and where it is in the page. */
export type Area = Size & Placed;

/** Where a view puts the frame in the area: the area's pixels one unit takes, and the place of the frame's corner. */
export type FramePlace = { scale: number; x: number; y: number };

/** The true scales a view may have: 0.1 is 10%. */
export type Limits = { least: number; most: number };

/** The air a fitted frame keeps in its area: at each side, and above and below. */
export const AIR = { x: 24, y: 28 } as const;
/** The least of the frame that stays in view, in pixels. */
export const KEEP = 48;
export const LIMITS: Limits = { least: 0.1, most: 8 };
/** The true scales the keys and the menu step through. */
export const STEPS: readonly number[] = [0.1, 0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4, 6, 8];

export const hold = (n: number, low: number, high: number): number => Math.min(high, Math.max(low, n));
/** A sum without the dust of binary fractions (nine decimals are kept), and never minus nothing. Asked for every number
 *  of every thing that moves, each frame: one rounding and one division, whose answer is the number as it is written. */
export const clean = (n: number): number => Math.round(n * 1e9) / 1e9 + 0;

// ------------------------------------------------------------------------------------------- one place to another

/** The page's pixels to the area's own. */
export const fromPage = (at: Point, area: Placed): Point => ({ x: (at.x - area.left) / area.scaleX, y: (at.y - area.top) / area.scaleY });
/** The area's own pixels to the page's. */
export const toPage = (at: Point, area: Placed): Point => ({ x: area.left + at.x * area.scaleX, y: area.top + at.y * area.scaleY });
/** The area's own pixels to the frame's units. */
export const toUnits = (at: Point, look: FramePlace): Point => ({ x: (at.x - look.x) / look.scale, y: (at.y - look.y) / look.scale });
/** The frame's units to the area's own pixels. */
export const toPixels = (at: Point, look: FramePlace): Point => ({ x: look.x + at.x * look.scale, y: look.y + at.y * look.scale });
/** A box in the frame's units to the area's own pixels: what a part that stands on a thing is placed by. */
export const boxToPixels = (box: Box, look: FramePlace): Box => ({ ...box, ...toPixels(box, look), w: box.w * look.scale, h: box.h * look.scale });

// -------------------------------------------------------------------------------------------------------- the view

/** What a fitted frame may fill of the area: all but the air, which takes at most half of a small one. */
function roomIn(area: Size): Size {
  const less = (side: number, air: number): number => side - 2 * Math.min(air, side / 4);
  return { width: less(area.width, AIR.x), height: less(area.height, AIR.y) };
}

/** The true scale of a fitted view: the largest that leaves the air round the frame, never above 100%. */
export function fitScale(frame: Size, area: Size): number {
  const room = roomIn(area);
  const scale = Math.min(1, room.width / frame.width, room.height / frame.height);
  return scale > 0 ? scale : 1;
}

/** The least and the most a view may be zoomed to: the limits, and always the fitted scale, whichever side it is on. */
export function rangeOf(fit: number, limits: Limits): Limits {
  return { least: Math.min(limits.least, fit), most: Math.max(limits.most, fit) };
}

export function lookOf(view: View, frame: Size, area: Size): FramePlace {
  const scale = view.zoom * fitScale(frame, area);
  return { scale, x: area.width / 2 - view.x * frame.width * scale, y: area.height / 2 - view.y * frame.height * scale };
}

/** The view a look is: zoom 1 is fitted, x and y the middle shown in shares of the frame. A fitted one is `FIT` itself. */
export function viewOf(look: FramePlace, frame: Size, area: Size): View {
  // A picture that has no size yet has no middle: what is done to it meanwhile is nothing, and it comes fitted.
  if (!(frame.width > 0 && frame.height > 0) || isFitted(look, frame, area)) return FIT;
  return {
    zoom: clean(look.scale / fitScale(frame, area)),
    x: clean((area.width / 2 - look.x) / (frame.width * look.scale)),
    y: clean((area.height / 2 - look.y) / (frame.height * look.scale)),
  };
}

/** Whether a look shows the frame fitted (it is then in the middle: see `holdLook`). */
export const isFitted = (look: FramePlace, frame: Size, area: Size): boolean => Math.abs(look.scale / fitScale(frame, area) - 1) < 1e-6;

/**
 * A look held to what may be seen: its scale in the range, and the frame in the middle at fit or smaller. Larger than
 * that, `KEEP` pixels of it stay in the area; and the nearer to fit, the nearer to the middle it is held, so that zooming
 * out brings it home without a jump. Zooming in about any point of the area never meets that second limit.
 */
export function holdLook(look: FramePlace, frame: Size, area: Size, limits: Limits): FramePlace {
  const fit = fitScale(frame, area);
  const range = rangeOf(fit, limits);
  const scale = hold(look.scale, range.least, range.most);
  const past = scale / fit - 1;
  const side = (corner: number, size: number, room: number): number => {
    const drawn = size * scale;
    const middle = (room - drawn) / 2;
    if (!(past > 0)) return middle;
    const keep = Math.min(KEEP, drawn, room);
    const off = past * 2 * room;
    return hold(corner, Math.max(keep - drawn, middle - off), Math.min(room - keep, middle + off));
  };
  return { scale, x: side(look.x, frame.width, area.width), y: side(look.y, frame.height, area.height) };
}

/** A view brought into the limits, whatever was given. */
export function heldView(view: View, frame: Size, area: Size, limits: Limits): View {
  const or = (n: number, missing: number): number => (Number.isFinite(n) ? n : missing);
  const asked = { zoom: view.zoom > 0 ? or(view.zoom, 1) : 1, x: or(view.x, 0.5), y: or(view.y, 0.5) };
  return viewOf(holdLook(lookOf(asked, frame, area), frame, area, limits), frame, area);
}

/** Zoomed to a true scale about a point of the area: the unit under it stays under it. */
export function zoomLook(look: FramePlace, scale: number, about: Point, frame: Size, area: Size, limits: Limits): FramePlace {
  const range = rangeOf(fitScale(frame, area), limits);
  const to = hold(scale, range.least, range.most);
  const by = to / look.scale;
  return holdLook({ scale: to, x: about.x - (about.x - look.x) * by, y: about.y - (about.y - look.y) * by }, frame, area, limits);
}

/** Moved by so many pixels of the area. */
export function panLook(look: FramePlace, dx: number, dy: number, frame: Size, area: Size, limits: Limits): FramePlace {
  return holdLook({ scale: look.scale, x: look.x + dx, y: look.y + dy }, frame, area, limits);
}

/** Whether a look has anywhere to go that way, however little it is moved: less than half a pixel is nowhere (at rest the
 *  corner is drawn on a whole one, up to that far from where it is held). */
export function canPan(look: FramePlace, dx: number, dy: number, frame: Size, area: Size, limits: Limits): boolean {
  const [here, far] = [holdLook(look, frame, area, limits), panLook(look, dx * 1e6, dy * 1e6, frame, area, limits)];
  return Math.abs(far.x - here.x) >= 0.5 || Math.abs(far.y - here.y) >= 0.5;
}

/** The look that shows a box as large as the area holds with the same air round it, in the middle. */
export function lookAt(box: Box, frame: Size, area: Size, limits: Limits): FramePlace {
  const { x, y, w, h } = boundsOf([box])!;
  const room = roomIn(area);
  const range = rangeOf(fitScale(frame, area), limits);
  const scale = hold(Math.min(room.width / w, room.height / h), range.least, range.most);
  return holdLook({ scale, x: area.width / 2 - (x + w / 2) * scale, y: area.height / 2 - (y + h / 2) * scale }, frame, area, limits);
}

/** The same view when the area or the frame has another size: a fitted one stays fitted, any other keeps its true scale
 *  and the middle it shows. */
export function keepView(view: View, before: { frame: Size; area: Size }, after: { frame: Size; area: Size }, limits: Limits): View {
  if (isFitted(lookOf(view, before.frame, before.area), before.frame, before.area)) return FIT;
  const zoom = (view.zoom * fitScale(before.frame, before.area)) / fitScale(after.frame, after.area);
  return heldView({ zoom, x: view.x, y: view.y }, after.frame, after.area, limits);
}

/** A look on the way from one to another, `part` of it gone (0 to 1): the scale by equal steps for the eye, and one point of
 *  the picture still while everything grows about it. */
export function lookBetween(from: FramePlace, to: FramePlace, part: number): FramePlace {
  if (part >= 1) return to;
  const by = to.scale / from.scale;
  const scale = from.scale * by ** part;
  const gone = Math.abs(by - 1) < 1e-3 ? part : (scale - from.scale) / (to.scale - from.scale);
  return { scale, x: from.x + (to.x - from.x) * gone, y: from.y + (to.y - from.y) * gone };
}

/** A point of the area on the nearest whole pixel of the screen (`density` of them to one of the page's). */
export function onPixel(at: Point, area: Placed, density: number): Point {
  const { x, y } = toPage(at, area);
  return fromPage({ x: Math.round(x * density) / density, y: Math.round(y * density) / density }, area);
}

/** The corner of the frame on a whole pixel of the screen: for a view at rest, so that what is drawn on whole units stays
 *  sharp. */
export const restLook = (look: FramePlace, area: Area, density: number): FramePlace => ({ scale: look.scale, ...onPixel(look, area, density) });

/** A true scale as it is read out: 0.496 is 50. */
export const percentOf = (scale: number): number => Math.round(scale * 100);

/**
 * The next true scale up or down: the steps inside the range, with the fitted scale and the range's own ends among them.
 * Two that would be read out as the same number are one step (a fitted 49.6% stands for 50%), so that a press always
 * says something new.
 */
export function nextScale(scale: number, up: boolean, fit: number, limits: Limits): number {
  const { least, most } = rangeOf(fit, limits);
  const now = percentOf(scale);
  let next = up ? most : least;
  for (const step of [...STEPS, fit]) {
    if (step < least || step > most) continue;
    const [read, best] = [percentOf(step), percentOf(next)];
    const past = up ? read > now : read < now;
    const nearer = up ? read < best : read > best;
    if (past && (nearer || (read === best && step === fit))) next = step;
  }
  return next;
}

// ------------------------------------------------------------------------------------------------------ turned boxes

const RIGHT = 90;

/** The sine and the cosine of a turn in degrees, exact at every right angle. */
function waves(turn: number): { sin: number; cos: number } {
  if (turn % RIGHT === 0) {
    const quarter = (((turn / RIGHT) % 4) + 4) % 4;
    return { sin: [0, 1, 0, -1][quarter]!, cos: [1, 0, -1, 0][quarter]! };
  }
  const angle = (turn * Math.PI) / 180;
  return { sin: Math.sin(angle), cos: Math.cos(angle) };
}

/** An arrow (a travel, not a place) turned by degrees, clockwise. */
export function turnArrow(arrow: Point, turn: number): Point {
  const { sin, cos } = waves(turn);
  return { x: arrow.x * cos - arrow.y * sin, y: arrow.x * sin + arrow.y * cos };
}

/** A point turned by degrees, clockwise, about another. */
export function turnPoint(at: Point, about: Point, turn: number): Point {
  const { x, y } = turnArrow({ x: at.x - about.x, y: at.y - about.y }, turn);
  return { x: about.x + x, y: about.y + y };
}

export const middleOf = (box: Box): Point => ({ x: box.x + box.w / 2, y: box.y + box.h / 2 });

/** A point as a box sees it: from the box's middle, along its own axes. */
export function intoBox(at: Point, box: Box): Point {
  const middle = middleOf(box);
  return turnArrow({ x: at.x - middle.x, y: at.y - middle.y }, -(box.turn ?? 0));
}

/** A box's own corners where they stand in the frame, clockwise from the one that is its top left before it is turned. */
export function cornersOf(box: Box): [Point, Point, Point, Point] {
  const middle = middleOf(box);
  const at = (x: number, y: number): Point => turnPoint({ x, y }, middle, box.turn ?? 0);
  const [right, bottom] = [box.x + box.w, box.y + box.h];
  return [at(box.x, box.y), at(right, box.y), at(right, bottom), at(box.x, bottom)];
}

/** The upright box round the outlines of all of these; null for none. */
export function boundsOf(boxes: readonly Box[]): Box | null {
  let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const box of boxes)
    for (const { x, y } of box.turn ? cornersOf(box) : [box, { x: box.x + box.w, y: box.y + box.h }]) {
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
    }
  return left <= right ? { x: clean(left), y: clean(top), w: clean(right - left), h: clean(bottom - top) } : null;
}

/** How far a point is from a box, turned or not: 0 on it. */
export function distanceTo(at: Point, box: Box): number {
  const { x, y } = intoBox(at, box);
  return Math.hypot(Math.max(0, Math.abs(x) - box.w / 2), Math.max(0, Math.abs(y) - box.h / 2));
}

/** Whether two boxes, turned or not, share any part. Two that only meet at an edge do not. */
export function boxesOverlap(a: Box, b: Box): boolean {
  const [one, other] = [cornersOf(a), cornersOf(b)];
  // Two boxes are apart when they are apart along an axis of one of them.
  for (const turn of new Set([a.turn ?? 0, b.turn ?? 0]))
    for (const axis of [turnArrow({ x: 1, y: 0 }, turn), turnArrow({ x: 0, y: 1 }, turn)]) {
      const span = (corners: readonly Point[]): [number, number] => {
        const along = corners.map((at) => at.x * axis.x + at.y * axis.y);
        return [Math.min(...along), Math.max(...along)];
      };
      const [[low, high], [from, to]] = [span(one), span(other)];
      if (clean(high - from) <= 0 || clean(to - low) <= 0) return false;
    }
  return true;
}

/** Whether a box, turned or not, lies wholly in another. */
export function boxHolds(outer: Box, box: Box): boolean {
  return cornersOf(box).every((corner) => {
    const { x, y } = intoBox(corner, outer);
    return clean(Math.abs(x) - outer.w / 2) <= 0 && clean(Math.abs(y) - outer.h / 2) <= 0;
  });
}

// ---------------------------------------------------------------------------------------------- groups, and other people

/** The box in the frame of a thing whose box is kept in its group's own axes, from the group's own top left corner. */
export function outOfGroup(box: Box, group: Box): Box {
  const upright = { x: group.x + box.x, y: group.y + box.y, w: box.w, h: box.h };
  const at = turnPoint(middleOf(upright), middleOf(group), group.turn ?? 0);
  return withTurn({ x: clean(at.x - box.w / 2), y: clean(at.y - box.h / 2), w: box.w, h: box.h }, (box.turn ?? 0) + (group.turn ?? 0));
}

/** The other way: a thing's box in the frame, as its group keeps it. */
export function intoGroup(box: Box, group: Box): Box {
  const at = turnPoint(middleOf(box), middleOf(group), -(group.turn ?? 0));
  const [x, y] = [clean(at.x - box.w / 2 - group.x), clean(at.y - box.h / 2 - group.y)];
  return withTurn({ x, y, w: box.w, h: box.h }, (box.turn ?? 0) - (group.turn ?? 0));
}

function withTurn(box: Box, turn: number): Box {
  const settled = clean(turn);
  return settled === 0 ? box : { ...box, turn: settled };
}

/**
 * A box in shares of the frame (0 to 1 across and down), as it is told to other people, whose frame may be drawn from
 * another size of the same picture. Its turn stays in degrees, and is about its middle in the frame's units.
 */
export function boxToShares(box: Box, frame: Size): Box {
  return { ...box, x: box.x / frame.width, y: box.y / frame.height, w: box.w / frame.width, h: box.h / frame.height };
}

/** A box told in shares of the frame, in the frame's units: what is drawn by, and what `boxToShares` undoes. */
export function boxFromShares(shares: Box, frame: Size): Box {
  return { ...shares, x: clean(shares.x * frame.width), y: clean(shares.y * frame.height), w: clean(shares.w * frame.width), h: clean(shares.h * frame.height) };
}
