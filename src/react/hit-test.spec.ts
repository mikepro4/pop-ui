import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'Hit-test interface',
  family: 'canvas',
  release: '0.2',
  entry: '/react',
  exports: [
    'createBoxHitTest',
    'Point',
    'Box',
    'HitTest',
    'BoxThing',
    'outermost',
    'BoxHitOptions',
    'boundsOf',
    'boxesOverlap',
    'boxFromShares',
    'boxHolds',
    'boxToPixels',
    'boxToShares',
    'cornersOf',
    'distanceTo',
    'intoGroup',
    'outOfGroup',
    'Area',
    'FramePlace',
    'Size',
  ],
  purpose: 'What the consumer implements so POP UI can choose things on a picture it does not draw: what is under a point, what a thing’s box is, what group a thing is in, what an area touches. A ready implementation for things that are boxes is given, so a simple editor needs to write nothing.',
  anatomy: [
    { part: 'Units', measure: 'The frame’s own units (the same as Box and the view’s toFrame), never screen pixels' },
    { part: 'Box', measure: 'x, y, w, h of the thing’s upright box and turn, its degrees about its middle' },
    { part: 'Order', measure: 'Top first: what is drawn last is found first' },
    { part: 'createBoxHitTest', measure: 'A ready implementation over a list of { id, box, parent, locked, hidden, name }: turned boxes tested in their own axes, the last in the list on top', note: '`entered` names the group that has been gone into; give a new list when the things change' },
  ],
  api: `/** The answers of a list of boxes, the last on top. Give a new list when the things change: nothing is kept in step. */
export function createBoxHitTest(things: readonly BoxThing[], options?: BoxHitOptions): Required<HitTest>;

/** A point in the frame's units. */
export type Point = {
  x: number;
  y: number;
};

/** A thing's box in the frame's units: its upright box, turned by \`turn\` degrees, clockwise, about its middle. */
export type Box = {
  x: number;
  y: number;
  w: number;
  h: number;
  turn?: number;
};

/** What the application says of its picture. Every number is in the frame's units, never in the screen's pixels. */
export interface HitTest {
  /**
   * The thing a press at the point takes, or null for the ground. It is the top one there, or one within \`slack\` of the
   * point. With \`deep\`, the thing itself, through groups; without, the outermost group it is in that has not been gone
   * into. A locked thing answered is not chosen by the press: answer it only where nothing else is.
   */
  at(point: Point, deep: boolean, slack: number): string | null;
  /** A thing's box, its turn told, or null for one that is no longer there. */
  boxOf(id: string): Box | null;
  /** The things an area touches, or wholly holds. The things themselves, not their groups. */
  within(area: Box, how: 'touch' | 'contain'): string[];
  /** Every thing at the point (or within \`slack\` of it), the top one first: what ⌘ goes down through, press by press. */
  under?(point: Point, slack?: number): readonly string[];
  /** The group a thing is in, while that group has not been gone into; else null. */
  parentOf?(id: string): string | null;
  locked?(id: string): boolean;
  /** Whether a thing is not seen now. One may be chosen all the same, in a list; hidden while a hand has it, it is let go of. */
  hidden?(id: string): boolean;
  /** Everything a group holds, at every depth: where a gesture leaves each is told with it (\`Transform.boxes\`). */
  membersOf?(id: string): readonly string[];
  /** What a thing is called, for a reader: "Title". */
  nameOf?(id: string): string;
  /** The thing ⇥ goes to from this one, or ⇧ ⇥ (\`back\`): its next neighbour in the same group. Null leaves the picture. */
  nextOf?(id: string, back: boolean): string | null;
}

/** A thing that is a box, for \`createBoxHitTest\`. One that others name as their \`parent\` is their group: it is found
 *  through them, and its own box may be left out of the list. Locked and hidden, it is so for all it holds. */
export type BoxThing = {
  id: string;
  box: Box;
  parent?: string;
  locked?: boolean;
  hidden?: boolean;
  name?: string;
};

/** The outermost group a thing is in that has not been gone into, or the thing itself. */
export function outermost(hit: Pick<HitTest, 'parentOf'>, id: string): string;

export type BoxHitOptions = {
  /** The group that has been gone into: its members are taken one by one, and no group round it is taken again. */
  entered?: string | null;
};

/** The upright box round the outlines of all of these; null for none. */
export function boundsOf(boxes: readonly Box[]): Box | null;

/** Whether two boxes, turned or not, share any part. Two that only meet at an edge do not. */
export function boxesOverlap(a: Box, b: Box): boolean;

/** A box told in shares of the frame, in the frame's units: what is drawn by, and what \`boxToShares\` undoes. */
export function boxFromShares(shares: Box, frame: Size): Box;

/** Whether a box, turned or not, lies wholly in another. */
export function boxHolds(outer: Box, box: Box): boolean;

/** A box in the frame's units to the area's own pixels: what a part that stands on a thing is placed by. */
export const boxToPixels: (box: Box, look: FramePlace) => Box;

/**
 * A box in shares of the frame (0 to 1 across and down), as it is told to other people, whose frame may be drawn from
 * another size of the same picture. Its turn stays in degrees, and is about its middle in the frame's units.
 */
export function boxToShares(box: Box, frame: Size): Box;

/** A box's own corners where they stand in the frame, clockwise from the one that is its top left before it is turned. */
export function cornersOf(box: Box): [Point, Point, Point, Point];

/** How far a point is from a box, turned or not: 0 on it. */
export function distanceTo(at: Point, box: Box): number;

/** The other way: a thing's box in the frame, as its group keeps it. */
export function intoGroup(box: Box, group: Box): Box;

/** The box in the frame of a thing whose box is kept in its group's own axes, from the group's own top left corner. */
export function outOfGroup(box: Box, group: Box): Box;

/** The area a picture is looked at through: its size in its own pixels, and where it is in the page. */
export type Area = Size & Placed;

/** Where a view puts the frame in the area: the area's pixels one unit takes, and the place of the frame's corner. */
export type FramePlace = {
  scale: number;
  x: number;
  y: number;
};

/** A width and a height: a frame's in its units, an area's in its own pixels. */
export type Size = {
  width: number;
  height: number;
};

// Not exported: what the types above are made of.

/** Where an element's corner stands in the page's pixels, and how many of them one of its own is drawn as (1, unless
 *  something round it is scaled). */
type Placed = {
  left: number;
  top: number;
  scaleX: number;
  scaleY: number;
};`,
  example: `type Shape = { id: string; name: string; box: Box; group?: string; locked?: boolean };

// Things that are boxes: the ready implementation, the last in the list on top.
function hitTestOf(shapes: readonly Shape[]): HitTest {
  return createBoxHitTest(shapes.map(({ group, ...shape }) => (group ? { ...shape, parent: group } : shape)));
}

// Discs, drawn on a canvas of your own: the answers come from your own model.
function discsHitTest(discs: readonly { id: string; x: number; y: number; r: number }[]): HitTest {
  const boxOf = (id: string): Box | null => {
    const disc = discs.find((one) => one.id === id);
    return disc ? { x: disc.x - disc.r, y: disc.y - disc.r, w: 2 * disc.r, h: 2 * disc.r } : null;
  };
  return {
    at: (p, _deep, slack) => discs.findLast(({ x, y, r }) => Math.hypot(p.x - x, p.y - y) <= r + slack)?.id ?? null,
    boxOf,
    within: (area, how) => discs.map(({ id }) => id).filter((id) => (how === 'contain' ? boxHolds : boxesOverlap)(area, boxOf(id)!)),
  };
}`,
  contract: [
    'Every answer is in the frame’s units; POP UI turns screen points into them through the view before asking, and the slack it passes is 4 screen pixels (14 under a finger) divided by the true scale.',
    'at returns the top thing whose shape (or box, turned) is within slack of the point, or null. Leave out hidden things, and answer a locked one only where nothing else is: a press takes it for the ground. deep false returns the outermost group not yet entered, deep true the thing itself.',
    'createBoxHitTest puts what is under the point before what is only near it, and of those the nearest.',
    'boxOf returns the upright box and its turn, or null for an id that no longer exists (SelectionBox then no longer shows it).',
    'within with "touch" returns every thing that shares any part with the area (turned things by their turned corners; edges that only meet do not count), with "contain" those wholly inside. SelectionBox does not ask it: it is for an area you draw yourself.',
    'The rest may be left out: under (what ⌘ goes down through), parentOf, membersOf, locked, hidden, nameOf (what a reader hears) and nextOf (where ⇥ goes).',
    'at is asked at a press, a double press and a right click or a hold, never as the pointer moves, so it may do real work (a renderer’s own test against its typeset words). boxOf, locked and hidden of what is held are asked for each input you draw: keep them quick.',
    'Never: answers in screen pixels; holds state POP UI must keep in step (it is asked, it never tells).',
  ],
  states: [],
  keys: [
    { keys: '—', does: 'None: an interface takes no keys.' },
  ],
  pointer: [
    'None of its own: SelectionBox asks it at a press, with a slack of 4 screen pixels.',
  ],
  touch: [
    'The same interface; the slack passed under a finger is 14 screen pixels.',
  ],
  a11y: {
    role: 'None: it draws nothing.',
    name: 'None.',
    says: 'Nothing; SelectionBox says what is chosen, by the names nameOf gives.',
    notes: [
      'With nothing chosen a keyboard has nothing on the picture to come to: offer the things in a list (Layers) as well. From one that is chosen, ⇥ goes on by nextOf.',
    ],
  },
  tokens: [],
  doDont: [
    { do: 'Answer from your own model in frame units.', dont: 'Ask the DOM (elementFromPoint) for a picture drawn on a canvas.' },
    { do: 'Use createBoxHitTest while your things are boxes.', dont: 'Write your own turned-box test before you need a shape’s own outline.' },
  ],
  size: 1829,
};
