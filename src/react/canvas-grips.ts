// Where a chosen box is taken hold of: its handles, the four zones just outside its corners that turn it, and the knob
// above it that does so under a finger. Worked out in the area's pixels from the box and the sizes the stylesheet draws
// them by, along the box's own axes, so a turned box is no other case. No page is asked: a press is told what it is on
// by the numbers alone.
//
// The thing comes first. A handle reaches into its box by a quarter of the side at most, so half of it is always left to
// move it by; a finger's, 44 px across, reach outwards instead. The squares of a box too small for them stand round it
// with so much free between them: 6 px, 24 under a finger. Where two could be meant, the nearer mark is; a handle always
// comes before a zone.
import type { Cursor } from './canvas-press.ts';
import { intoBox, turnArrow, type Box, type Point } from './canvas-math.ts';
import { facing, HANDLES, isCorner, pullOf, type HandleAt } from './canvas-transform.ts';

/** What is taken hold of, and the corner or the side it is at. The knob is at the top. */
export type Grip = { kind: 'handle' | 'zone' | 'knob'; at: HandleAt };

/** In the area's pixels: the stylesheet's own numbers (`--pu-selection-…`, `--pu-turn-…`). */
export type GripSizes = {
  /** A handle's square, its target across, and what is always free between two of them. */
  mark: number;
  hit: number;
  free: number;
  /** A box with a side under this has its corners only. */
  least: number;
  /** A turning zone's side, and how far out of the corner its middle is, along the diagonal. */
  zone: number;
  out: number;
  /** From the box's top to the knob's middle. */
  stalk: number;
};

export const DESK_SIZES: GripSizes = { mark: 8, hit: 20, free: 6, least: 24, zone: 20, out: 15, stalk: 24 };
export const TOUCH_SIZES: GripSizes = { ...DESK_SIZES, mark: 13, hit: 44, free: 24 };

const TOKENS: Readonly<Record<keyof GripSizes, string>> = {
  mark: '--pu-selection-handle',
  hit: '--pu-selection-hit',
  free: '--pu-selection-free',
  least: '--pu-selection-least',
  zone: '--pu-turn-zone',
  out: '--pu-turn-out',
  stalk: '--pu-turn-stalk',
};

/** The sizes as a page has them, by what its stylesheet says of a token: a page may set its own. */
export function gripSizes(touch: boolean, said: (token: string) => string): GripSizes {
  const sizes = { ...(touch ? TOUCH_SIZES : DESK_SIZES) };
  for (const name of Object.keys(TOKENS) as (keyof GripSizes)[]) {
    const px = parseFloat(said(TOKENS[name]));
    if (px >= 0) sizes[name] = px;
  }
  return sizes;
}

/** Whether a box as large as this on the screen is too small for the handles of its sides. A hair under is not: 24 units at
 *  100% may come to 23.9999 px. */
export const isSmall = (box: Box, sizes: GripSizes): boolean => Math.min(box.w, box.h) < sizes.least - 0.01;

/** How far from the box's middle its marks stand, along its own axes: at its corners, or a little out of a small one's. */
export const standsAt = (box: Box, { mark, free }: GripSizes): Point => ({ x: Math.max(box.w, mark + free) / 2, y: Math.max(box.h, mark + free) / 2 });

export type Gripped = {
  sizes: GripSizes;
  /** The handles that are drawn, before a small box takes its sides away. */
  handles: readonly HandleAt[];
  /** How it is turned, if it is: by the zones, or by the knob. */
  turns?: 'zones' | 'knob' | null;
  /** The press is a finger's. */
  finger: boolean;
};

/** What a press at a place of the area takes hold of, on a box drawn there; null for none of it. */
export function gripAt(px: Point, box: Box, { sizes, handles, turns = null, finger }: Gripped): Grip | null {
  const at = intoBox(px, box);
  const stands = standsAt(box, sizes);
  // A finger is as wide at a desk's density as it is under touch.
  const { hit, free } = finger ? TOUCH_SIZES : sizes;
  let grip: Grip | null = null;
  let nearest = Infinity;
  const offer = (next: Grip, x: number, y: number): void => {
    const far = Math.hypot(at.x - x, at.y - y);
    if (far < nearest) [grip, nearest] = [next, far];
  };
  /** Whether a place is in the target of a mark that pulls this way, along one axis. */
  const holds = (place: number, pull: number, stand: number): boolean => {
    if (pull === 0) return Math.abs(place) <= hit / 2;
    const inwards = Math.max(0, Math.min(hit / 2, stand / 2, stand - free / 2));
    const past = place * pull - stand;
    return past >= -inwards && past <= (finger ? hit - inwards : hit / 2);
  };
  const small = isSmall(box, sizes);
  for (const handle of handles) {
    if (small && !isCorner(handle)) continue;
    const pull = pullOf(handle);
    if (holds(at.x, pull.x, stands.x) && holds(at.y, pull.y, stands.y)) offer({ kind: 'handle', at: handle }, pull.x * stands.x, pull.y * stands.y);
  }
  if (turns === 'knob') {
    const y = -stands.y - sizes.stalk;
    if (Math.max(Math.abs(at.x), Math.abs(at.y - y)) <= hit / 2) offer({ kind: 'knob', at: 'n' }, 0, y);
  }
  // A finger cannot find a zone that is not seen.
  if (!grip && turns && !finger)
    for (const corner of HANDLES.filter(isCorner)) {
      const pull = pullOf(corner);
      const middle = { x: pull.x * (stands.x + sizes.out * Math.SQRT1_2), y: pull.y * (stands.y + sizes.out * Math.SQRT1_2) };
      if (Math.max(Math.abs(at.x - middle.x), Math.abs(at.y - middle.y)) <= sizes.zone / 2) offer({ kind: 'zone', at: corner }, middle.x, middle.y);
    }
  return grip;
}

/** The cursor over it: a resize along the way it pulls as the box is seen, turned with it; or the turning arrow of the
 *  corner as it stands on the screen. */
export function cursorOf({ kind, at }: Grip, turn = 0): Cursor {
  const way = facing(at, turn);
  if (kind !== 'handle') return `turn-${way}`;
  if (way === 'n' || way === 's') return 'resize-ns';
  if (way === 'e' || way === 'w') return 'resize-ew';
  return way === 'ne' || way === 'sw' ? 'resize-nesw' : 'resize-nwse';
}

/** Where a box's knob stands in the area. */
export function knobOf(box: Box, sizes: GripSizes): Point {
  const arm = turnArrow({ x: 0, y: -standsAt(box, sizes).y - sizes.stalk }, box.turn ?? 0);
  return { x: box.x + box.w / 2 + arm.x, y: box.y + box.h / 2 + arm.y };
}
