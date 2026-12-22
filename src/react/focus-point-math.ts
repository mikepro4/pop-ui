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

const clean = (n: number): number => Math.round(n * 1e6) / 1e6;
const hold = (n: number, low: number, high: number): number => Math.min(high, Math.max(low, n));
const share = (n: number, missing: number): number => (Number.isFinite(n) ? hold(n, 0, 1) : missing);
export const leastOf = (least: number | undefined): number => share(least ?? 0.1, 0.1);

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
    const [left, right] = side(value.crop.left, value.crop.right, least);
    const [top, bottom] = side(value.crop.top, value.crop.bottom, least);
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
  const x = still(hold(to.x, crop.left, crop.right), was.x);
  const y = still(hold(to.y, crop.top, crop.bottom), was.y);
  const cropMoved = (Object.keys(crop) as Edge[]).some((edge) => crop[edge] !== was.crop[edge]);
  if (!cropMoved && x === was.x && y === was.y) return base;
  // The whole picture is no crop; a crop that did not move is the one given.
  return { ...base, x, y, ...(cropMoved ? { crop: isWhole(crop) ? null : crop } : {}) };
}

/** The point at a place of the picture, held inside the crop. */
export function pointTo(base: FocusValue, x: number, y: number, least: number): FocusValue {
  return moved(base, { x: share(x, 0.5), y: share(y, 0.5), crop: standing(base, least).crop }, least);
}

/** The crop at these edges, each held where it leaves the least; the point goes with it where it must. */
export function edgesTo(base: FocusValue, edges: Partial<Crop>, least: number): FocusValue {
  const now = standing(base, least);
  const crop = { ...now.crop };
  if (edges.left !== undefined) crop.left = hold(edges.left, 0, crop.right - least);
  if (edges.right !== undefined) crop.right = hold(edges.right, crop.left + least, 1);
  if (edges.top !== undefined) crop.top = hold(edges.top, 0, crop.bottom - least);
  if (edges.bottom !== undefined) crop.bottom = hold(edges.bottom, crop.top + least, 1);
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
  const room = { along: along === 'left' ? crop.right : 1 - crop.left, down: down === 'top' ? crop.bottom : 1 - crop.top };
  const pulled = [1 + (along === 'left' ? -dx : dx) / wide, 1 + (down === 'top' ? -dy : dy) / tall] as const;
  const wanted = Math.abs(pulled[0] - 1) >= Math.abs(pulled[1] - 1) ? pulled[0] : pulled[1];
  const size = hold(wanted, Math.max(least / wide, least / tall), Math.min(room.along / wide, room.down / tall));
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
  const { x, y, crop } = standing(value, 0);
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

/** The widest a picture's well is: a wider picture stands across the middle of one of this shape, so that the handles at
 *  its upper and lower edges keep their room. */
export const WIDEST = 16 / 9;

/** Where a picture stands in its well: the well's shape, and the picture's top and height in shares of it. */
export function wellOf(ratio: number): { ratio: number; top: number; height: number } {
  if (!(ratio > WIDEST) || !Number.isFinite(ratio)) return { ratio: ratio > 0 && Number.isFinite(ratio) ? ratio : WIDEST, top: 0, height: 1 };
  const height = WIDEST / ratio;
  return { ratio: WIDEST, top: (1 - height) / 2, height };
}
