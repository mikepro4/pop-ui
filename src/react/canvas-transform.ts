// What a gesture does to the things that are chosen, and what undoes it: moved, resized, turned. One record says all
// three, and carries where each thing is left, so that nobody works a number out twice: applied, a gesture's commit gives
// those boxes; undone, the very numbers it began from. Whole units are kept here and nowhere else.
import { clean, intoBox, middleOf, turnArrow, type Box, type Point } from './canvas-math.ts';
import { goRound } from './sums.ts';

/** A box's eight handles, clockwise from the middle of its top. */
export const HANDLES = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'] as const;
export type HandleAt = (typeof HANDLES)[number];
export const isCorner = (at: HandleAt): boolean => at.length === 2;

/** Which way a handle pulls, along its box's own axes: −1, 0 or 1 across and down. */
export function pullOf(at: HandleAt): Point {
  return { x: at.endsWith('e') ? 1 : at.endsWith('w') ? -1 : 0, y: at.startsWith('s') ? 1 : at.startsWith('n') ? -1 : 0 };
}

/** The way a handle faces on the screen once its box is turned: the nearest of the eight. */
export function facing(at: HandleAt, turn = 0): HandleAt {
  const steps = (HANDLES.indexOf(at) + Math.round(turn / 45)) % 8;
  return HANDLES[(steps + 8) % 8]!;
}

/** Where a box's handle stands in the frame, the box turned or not; with −1 the spot across the box from it. */
export function spotOf(box: Box, at: HandleAt, side: 1 | -1 = 1): Point {
  const pull = pullOf(at);
  const middle = middleOf(box);
  const arm = turnArrow({ x: (side * pull.x * box.w) / 2, y: (side * pull.y * box.h) / 2 }, box.turn ?? 0);
  return { x: middle.x + arm.x, y: middle.y + arm.y };
}

/**
 * A gesture's change of the chosen things: each point p of them becomes pivot + (p − pivot) × (sx, sy) + (dx, dy), then
 * turned about the pivot. A gesture of these parts does one of the three. `boxes` is the same said thing by thing, and
 * what to apply: they are whole units where units are whole, with no dust, and a commit's `from` carries the first ones.
 */
export type Transform = {
  ids: readonly string[];
  dx: number;
  dy: number;
  sx: number;
  sy: number;
  /** Degrees about the pivot, clockwise. */
  turn: number;
  pivot: Point;
  /** The turn of the axes sx and sy act along: a turned thing is resized along its own. Absent, the frame's. */
  along?: number;
  /** The handle a resize is pulled by: words may take their size from a corner and their width from a side. */
  handle?: HandleAt;
  /** Where this leaves each thing it changes, by id: the chosen ones, and what a chosen group holds (`HitTest.membersOf`). */
  boxes?: Readonly<Record<string, Box>>;
};

/** What a gesture begins with: what is chosen, the box round it, and the box of each thing it changes. */
export type Held = { ids: readonly string[]; box: Box; boxes: Readonly<Record<string, Box>> };

const STILL = { dx: 0, dy: 0, sx: 1, sy: 1, turn: 0 };
/** Off the frame's own axes no number is whole: they are kept to a hundredth of a unit. A number that did not change stays
 *  as it was written. */
const settle = (next: number, was: number): number => (Math.abs(next - was) < 1e-7 ? was : Math.round(next * 100) / 100 + 0);
const settleSide = (next: number, was: number): number => (was > 0 ? Math.max(0.01, settle(next, was)) : was);

/** Whether a transform changes nothing: a gesture that ends where it began. */
export const isStill = (t: Transform): boolean => !t.dx && !t.dy && t.sx === 1 && t.sy === 1 && !t.turn;
/** Whether two of one gesture say the same. */
export const sameTransform = (a: Transform, b: Transform): boolean =>
  a.dx === b.dx && a.dy === b.dy && a.sx === b.sx && a.sy === b.sy && a.turn === b.turn && a.pivot.x === b.pivot.x && a.pivot.y === b.pivot.y;

/**
 * A box as a transform leaves it, by the arithmetic alone: for a thing `boxes` does not name. A box pulled off its own
 * axes (a turned one among several that are resized unevenly) cannot lean: it keeps its turn, and its sides are as long as
 * they would have become.
 */
export function transformBox(t: Transform, box: Box): Box {
  if (t.sx === 1 && t.sy === 1 && !t.turn) return { ...box, x: t.dx ? clean(box.x + t.dx) : box.x, y: t.dy ? clean(box.y + t.dy) : box.y };
  const along = t.along ?? 0;
  const own = intoBox(middleOf(box), { x: t.pivot.x, y: t.pivot.y, w: 0, h: 0, turn: along });
  const arm = turnArrow({ x: own.x * t.sx, y: own.y * t.sy }, along + t.turn);
  const lean = (box.turn ?? 0) - along;
  const [across, down] = [turnArrow({ x: 1, y: 0 }, lean), turnArrow({ x: 0, y: 1 }, lean)];
  const w = settleSide(box.w * Math.hypot(across.x * t.sx, across.y * t.sy), box.w);
  const h = settleSide(box.h * Math.hypot(down.x * t.sx, down.y * t.sy), box.h);
  const next: Box = { ...box, x: settle(t.pivot.x + arm.x + t.dx - w / 2, box.x), y: settle(t.pivot.y + arm.y + t.dy - h / 2, box.y), w, h };
  return t.turn ? { ...next, turn: clean((box.turn ?? 0) + t.turn) } : next;
}

/** A transform with where it leaves each thing. */
function told(t: Transform, held: Held): Transform {
  const boxes: Record<string, Box> = {};
  for (const id of Object.keys(held.boxes)) boxes[id] = transformBox(t, held.boxes[id]!);
  return { ...t, boxes };
}

/**
 * The transform that undoes one: the same things and pivot, the scales inverted, the travel and the turn taken back (the
 * turn first). By the arithmetic; the `from` of a commit has the first `boxes` themselves (`undoing`).
 */
export function invertTransform(t: Transform): Transform {
  const along = t.along ?? 0;
  const back = turnArrow({ x: -t.dx, y: -t.dy }, -t.turn - along);
  const { x, y } = turnArrow({ x: back.x / t.sx, y: back.y / t.sy }, along);
  // What was scaled and then turned is scaled back along the axes the turn has left it with.
  const leant = t.turn && t.sx !== t.sy ? { along: along + t.turn } : {};
  const undone: Transform = { ...t, dx: clean(x), dy: clean(y), sx: 1 / t.sx, sy: 1 / t.sy, turn: 0 - t.turn, ...leant };
  return t.boxes ? told(undone, { ids: t.ids, box: { x: 0, y: 0, w: 0, h: 0 }, boxes: t.boxes }) : undone;
}

/** What undoes a gesture bit for bit: its inverse, with the boxes it began from. */
export const undoing = (t: Transform, held: Held): Transform => ({ ...invertTransform(t), boxes: held.boxes });

// ------------------------------------------------------------------------------------------------------- the gestures

/** Moved by so much. */
export const moveOf = (held: Held, dx: number, dy: number): Transform => told({ ids: held.ids, ...STILL, dx: dx + 0, dy: dy + 0, pivot: middleOf(held.box) }, held);

export type HowSized = {
  /** Both ends go: the middle is held, not the side or the corner across. */
  fromMiddle: boolean;
  /** A corner keeps the box's proportion. A side is always one axis. */
  inShape: boolean;
  /** The least a side becomes. It stops there: a box is never turned over. */
  least: number;
};

/** A side as a whole number of units, never under the least (nor over what it was, when it was smaller already). Pulled
 *  from the middle both ends go by whole units. A side of nothing has nothing to pull. */
function sideOf(was: number, to: number, how: HowSized): number {
  if (to === was || !(was > 0)) return was;
  const from = Math.round(was);
  const whole = how.fromMiddle ? from + 2 * Math.round((to - from) / 2) : Math.round(to);
  return Math.max(Math.min(how.least, was), whole);
}

/** A box pulled by one of its handles, by a travel in the frame's units: along its own axes, the point across held. */
export function pulledBox(box: Box, at: HandleAt, travel: Point, how: HowSized): Box {
  const pull = pullOf(at);
  const own = turnArrow(travel, -(box.turn ?? 0));
  const ends = how.fromMiddle ? 2 : 1;
  let [w, h] = [box.w + own.x * pull.x * ends, box.h + own.y * pull.y * ends];
  if (how.inShape && isCorner(at) && box.w > 0 && box.h > 0) {
    // As far as the pull reaches along the diagonal. The longer side is whole first, the other follows it.
    const reach = ((w - box.w) * box.w + (h - box.h) * box.h) / (box.w ** 2 + box.h ** 2);
    const size = Math.max(1 + reach, Math.min(how.least, box.w) / box.w, Math.min(how.least, box.h) / box.h);
    const wide = box.w >= box.h;
    const long = sideOf(wide ? box.w : box.h, (wide ? box.w : box.h) * size, how);
    [w, h] = wide ? [long, (box.h * long) / box.w] : [(box.w * long) / box.h, long];
  }
  return sizedBox(box, at, sideOf(box.w, w, how), sideOf(box.h, h, how), how.fromMiddle);
}

/** The box with these sides, the point across from the handle (or its middle) where it was. */
export function sizedBox(box: Box, at: HandleAt, w: number, h: number, fromMiddle: boolean): Box {
  if (w === box.w && h === box.h) return box;
  const pull = pullOf(at);
  if (!box.turn) {
    const start = (from: number, was: number, side: number, way: number): number => (side === was ? from : fromMiddle ? clean(from + (was - side) / 2) : way < 0 ? clean(from + was - side) : from);
    return { ...box, x: start(box.x, box.w, w, pull.x), y: start(box.y, box.h, h, pull.y), w, h };
  }
  const middle = middleOf(box);
  const gone = fromMiddle ? { x: 0, y: 0 } : turnArrow({ x: (pull.x * (w - box.w)) / 2, y: (pull.y * (h - box.h)) / 2 }, box.turn);
  return { ...box, x: settle(middle.x + gone.x - w / 2, box.x), y: settle(middle.y + gone.y - h / 2, box.y), w, h };
}

/** Resized until the box round them is `to` (as `pulledBox` or a snap leaves it). One thing alone gets that very box. */
export function resizeOf(held: Held, to: Box, at: HandleAt, fromMiddle: boolean): Transform {
  const { box, ids } = held;
  const t = told(
    {
      ids,
      ...STILL,
      sx: box.w > 0 ? to.w / box.w : 1,
      sy: box.h > 0 ? to.h / box.h : 1,
      pivot: fromMiddle ? middleOf(box) : spotOf(box, at, -1),
      ...(box.turn ? { along: box.turn } : {}),
      handle: at,
    },
    held,
  );
  const alone = ids.length === 1 ? held.boxes[ids[0]!] : undefined;
  return alone ? { ...t, boxes: { ...t.boxes, [ids[0]!]: { ...alone, x: to.x, y: to.y, w: to.w, h: to.h } } } : t;
}

/** Turned by so many degrees about a point (the middle of the box, unless told). */
export const turnOf = (held: Held, turn: number, pivot: Point = middleOf(held.box)): Transform => told({ ids: held.ids, ...STILL, turn: clean(turn), pivot }, held);

/** The angle of a point as seen from another, in degrees, clockwise from three o'clock. */
export const angleFrom = (about: Point, at: Point): number => (Math.atan2(at.y - about.y, at.x - about.x) * 180) / Math.PI;

/** The angle a hand goes round a point, added up from where it pressed: past half a turn, and past as many as it likes.
 *  Nearer to the point than `near` it has no direction, and turns nothing. */
export function sweepRound(about: Point, from: Point): (at: Point, near: number) => number {
  let last: number | null = angleFrom(about, from);
  let gone = 0;
  return (at, near) => {
    const angle = Math.hypot(at.x - about.x, at.y - about.y) < near ? null : angleFrom(about, at);
    if (angle !== null && last !== null) gone += goRound(angle - last, -180, 180);
    last = angle;
    return gone;
  };
}

/** Where a turn that has gone so far stands: on whole degrees (tenths of one when it is fine), or on the steps from
 *  nothing that ⇧ keeps to. One that has gone less than half of one is where it began. */
export function turnTo(from: number, gone: number, how: { step: number | null; fine: boolean }): number {
  if (how.step) return Math.round((from + gone) / how.step) * how.step + 0;
  const parts = how.fine ? 10 : 1;
  return Math.abs(gone) < 0.5 / parts ? from : Math.round((from + gone) * parts) / parts + 0;
}
