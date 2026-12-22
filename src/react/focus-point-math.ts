// The sums of Focus, with no page: a point and a crop in shares of a picture, how each handle moves them, and the part
// a box of another shape keeps. A crop never leaves the picture nor gets smaller than the least, and the point never
// leaves the crop: what moves the crop past the point carries the point to its nearest edge.

/** The part of a picture kept: its edges as shares of the picture's width and height, from 0 to 1. */
export type Crop = { left: number; top: number; right: number; bottom: number };

/** The point kept in view (shares of the picture), and the crop, or none. */
export type FocusValue = { x: number; y: number; crop?: Crop | null };

export type Corner = 'left-top' | 'right-top' | 'right-bottom' | 'left-bottom';
/** What a handle moves. */
export type Spot = 'point' | 'crop' | Corner;

export const CORNERS: readonly Corner[] = ['left-top', 'right-top', 'right-bottom', 'left-bottom'];
export const WHOLE: Crop = { left: 0, top: 0, right: 1, bottom: 1 };

type Edge = keyof Crop;
type Along = 'left' | 'right';
type Down = 'top' | 'bottom';

export const cornerEdges = (corner: Corner): [Along, Down] => corner.split('-') as [Along, Down];

/** An arrow's step, in shares of the picture. */
export const STEP = 0.01;

const clean = (n: number): number => Math.round(n * 1e6) / 1e6;
const hold = (n: number, low: number, high: number): number => Math.min(high, Math.max(low, n));
const share = (n: number, missing: number): number => (Number.isFinite(n) ? hold(n, 0, 1) : missing);
/** The least a crop keeps of a side, as asked, a tenth when nothing is: never less than one step. A crop of nothing would
 *  have no shape to hold and no part to show. */
export const leastOf = (least: number | undefined): number => Math.max(STEP, share(least ?? 0.1, 0.1));

const isWhole = (c: Crop): boolean => c.left === 0 && c.top === 0 && c.right === 1 && c.bottom === 1;

/** Two ends of one side brought into the picture, in order and at least `least` apart. */
function side(from: number, to: number, least: number): [number, number] {
  const [a, b] = [share(from, 0), share(to, 1)];
  const [low, high] = a <= b ? [a, b] : [b, a];
  if (high - low >= least) return [low, high];
  const start = clean(hold((low + high - least) / 2, 0, 1 - least));
  return [start, clean(start + least)];
}

/** What is drawn of a value, whatever was given: the crop (the whole picture for none) and the point inside it. */
export function standing(value: FocusValue, least: number): { x: number; y: number; crop: Crop } {
  let crop = WHOLE;
  if (value.crop) {
    const room = leastOf(least);
    const [left, right] = side(value.crop.left, value.crop.right, room);
    const [top, bottom] = side(value.crop.top, value.crop.bottom, room);
    crop = { left, top, right, bottom };
  }
  return { x: hold(share(value.x, 0.5), crop.left, crop.right), y: hold(share(value.y, 0.5), crop.top, crop.bottom), crop };
}

/** Whether a value keeps only a part of the picture. */
export const isCropped = (value: FocusValue, least: number): boolean => !isWhole(standing(value, least).crop);

/** `base` with its point and its crop at these places: `base` itself when that is where they stand already. A number
 *  that did not move stays as it was written. */
function moved(base: FocusValue, to: { x: number; y: number; crop: Crop }, least: number): FocusValue {
  const was = standing(base, least);
  const still = (now: number, then: number): number => (clean(now) === clean(then) ? then : clean(now));
  const crop: Crop = {
    left: still(to.crop.left, was.crop.left),
    top: still(to.crop.top, was.crop.top),
    right: still(to.crop.right, was.crop.right),
    bottom: still(to.crop.bottom, was.crop.bottom),
  };
  // Held last, so that no rounding puts it past an edge that was written more finely.
  const x = hold(still(to.x, was.x), crop.left, crop.right);
  const y = hold(still(to.y, was.y), crop.top, crop.bottom);
  const differs = (from: Partial<Crop>): boolean => (Object.keys(crop) as Edge[]).some((edge) => from[edge] !== was.crop[edge]);
  const cropMoved = differs(crop);
  if (!cropMoved && x === was.x && y === was.y) return base;
  // The whole picture is no crop. A crop that did not move is the one given, but for one that could not be drawn as it
  // was written (its ends swapped, a number missing): the part writes what it draws.
  const written = cropMoved || (base.crop && differs(base.crop)) ? { crop: isWhole(crop) ? null : crop } : {};
  return { ...base, x, y, ...written };
}

/** The point at a place of the picture, held inside the crop. */
export function pointTo(base: FocusValue, x: number, y: number, least: number): FocusValue {
  return moved(base, { x: share(x, 0.5), y: share(y, 0.5), crop: standing(base, least).crop }, least);
}

/** The crop at these edges, each held where it leaves the least; the point goes with it where it must. */
export function edgesTo(base: FocusValue, edges: Partial<Crop>, least: number): FocusValue {
  const now = standing(base, least);
  const room = leastOf(least);
  const crop = { ...now.crop };
  if (edges.left !== undefined) crop.left = hold(edges.left, 0, crop.right - room);
  if (edges.right !== undefined) crop.right = hold(edges.right, crop.left + room, 1);
  if (edges.top !== undefined) crop.top = hold(edges.top, 0, crop.bottom - room);
  if (edges.bottom !== undefined) crop.bottom = hold(edges.bottom, crop.top + room, 1);
  return moved(base, { ...now, crop }, least);
}

/**
 * A handle moved by (dx, dy), in shares of the picture, from where `base` has it. A corner moves its two edges; with
 * `shape` it grows or shrinks the crop about the corner across from it, by whichever way it was pulled further.
 */
export function moveSpot(base: FocusValue, spot: Spot, dx: number, dy: number, least: number, shape = false): FocusValue {
  const now = standing(base, least);
  const { crop } = now;
  if (spot === 'point') return pointTo(base, now.x + dx, now.y + dy, least);
  const [wide, tall] = [crop.right - crop.left, crop.bottom - crop.top];
  if (spot === 'crop') {
    const left = hold(crop.left + dx, 0, 1 - wide);
    const top = hold(crop.top + dy, 0, 1 - tall);
    return moved(base, { ...now, crop: { left, top, right: left + wide, bottom: top + tall } }, least);
  }
  const [along, down] = cornerEdges(spot);
  if (!shape) return edgesTo(base, { [along]: crop[along] + dx, [down]: crop[down] + dy }, least);
  // How far the corner may go from the one that stays, on each side, and the size it is pulled to.
  const kept = leastOf(least);
  const room = { along: along === 'left' ? crop.right : 1 - crop.left, down: down === 'top' ? crop.bottom : 1 - crop.top };
  const pulled = [1 + (along === 'left' ? -dx : dx) / wide, 1 + (down === 'top' ? -dy : dy) / tall] as const;
  const wanted = Math.abs(pulled[0] - 1) >= Math.abs(pulled[1] - 1) ? pulled[0] : pulled[1];
  const size = hold(wanted, Math.max(kept / wide, kept / tall), Math.min(room.along / wide, room.down / tall));
  const next = { ...crop };
  if (along === 'left') next.left = crop.right - wide * size;
  else next.right = crop.left + wide * size;
  if (down === 'top') next.top = crop.bottom - tall * size;
  else next.bottom = crop.top + tall * size;
  return moved(base, { ...now, crop: next }, least);
}

/**
 * The part a box of `boxRatio` (width over height) keeps of a picture of `pictureRatio`: as large as fits the crop, the
 * point as near its middle as the crop allows.
 */
export function keptBox(value: FocusValue, pictureRatio: number, boxRatio: number): Crop {
  const { x, y, crop } = standing(value, STEP);
  const [wide, tall] = [crop.right - crop.left, crop.bottom - crop.top];
  if (!(pictureRatio > 0) || !(boxRatio > 0) || !Number.isFinite(pictureRatio) || !Number.isFinite(boxRatio)) return crop;
  // The box's shape in the picture's shares, where a square is as many shares wide as it is tall only in a square.
  const shape = boxRatio / pictureRatio;
  const width = Math.min(wide, tall * shape);
  const height = Math.min(tall, wide / shape);
  const left = hold(x - width / 2, crop.left, crop.right - width);
  const top = hold(y - height / 2, crop.top, crop.bottom - height);
  return { left: clean(left), top: clean(top), right: clean(left + width), bottom: clean(top + height) };
}

/** The seconds of the shapes people name: 16:9, 4:5, 2.35:1. */
const PARTS = [1, 2, 3, 4, 5, 9, 10, 16];
/** A shape as people write it. */
export function shapeName(ratio: number): string {
  for (const part of PARTS) {
    const first = Math.round(ratio * part);
    if (first > 0 && Math.abs(first / part - ratio) < ratio * 0.002) return `${first}:${part}`;
  }
  const short = (n: number): string => String(Math.round(n * 100) / 100);
  return ratio >= 1 ? `${short(ratio)}:1` : `1:${short(1 / ratio)}`;
}

/** Whether a number can be a shape, width over height. */
export const isShape = (ratio: number): boolean => Number.isFinite(ratio) && ratio > 0;

/** The edges of a box and the size of the name that stands in it, in px of the well. */
export type NamedBox = { left: number; top: number; right: number; width: number; height: number };
type Rect = { left: number; top: number; right: number; bottom: number };

/** How far a name stands inside its box's top start corner, and how far from the name it has stepped aside for. */
const INSIDE = 3;
const APART = 2;

const across = (a: Rect, b: Rect): boolean => a.left < b.right + 1 && b.left < a.right + 1 && a.top < b.bottom + 1 && b.top < a.bottom + 1;

/**
 * Where the names of the boxes stand, each from its own box's top start corner (`along` its top, `down` its side): just
 * inside it, unless another name stands there. Of two that would lie on each other the one lower down steps aside (of
 * two as high, the later), along its box's top past the other, or, with no room left there, under it.
 */
export function placeNames(boxes: readonly NamedBox[], rtl = false): { along: number; down: number }[] {
  const placed = boxes.map(() => ({ along: INSIDE, down: INSIDE }));
  const stand: Rect[] = [];
  const byHeight = boxes.map((_, i) => i).sort((a, b) => Math.round(boxes[a]!.top) - Math.round(boxes[b]!.top) || a - b);
  for (const i of byHeight) {
    const box = boxes[i]!;
    const at = placed[i]!;
    const rect = (): Rect => {
      const left = rtl ? box.right - at.along - box.width : box.left + at.along;
      return { left, top: box.top + at.down, right: left + box.width, bottom: box.top + at.down + box.height };
    };
    // Each turn goes past one that stands, further along or further down, so there are only so many.
    for (let turns = (stand.length + 1) ** 2; turns > 0; turns -= 1) {
      const other = stand.find((one) => across(one, rect()));
      if (!other) break;
      const past = APART + (rtl ? box.right - other.left : other.right - box.left);
      if (past + box.width <= box.right - box.left - INSIDE) at.along = past;
      else {
        at.along = INSIDE;
        at.down = APART + other.bottom - box.top;
      }
    }
    stand.push(rect());
  }
  return placed;
}

/** The widest a picture's well is: a wider picture stands across the middle of one of this shape, so that the handles at
 *  its upper and lower edges keep their room. */
export const WIDEST = 16 / 9;

/** Where a picture stands in its well: the well's shape, and the picture's top and height in shares of it. */
export function wellOf(ratio: number): { ratio: number; top: number; height: number } {
  if (!(ratio > WIDEST) || !Number.isFinite(ratio)) return { ratio: ratio > 0 && Number.isFinite(ratio) ? ratio : WIDEST, top: 0, height: 1 };
  const height = WIDEST / ratio;
  return { ratio: WIDEST, top: (1 - height) / 2, height };
}
