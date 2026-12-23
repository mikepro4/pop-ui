'use client';
// Where snapping comes in. A part round a SelectionBox that knows what a box may line up with gives it a `Snapper`: it is
// asked at every step of a move or a resize, before the application hears of it, answers with the box as it should
// stand, and draws its own guides. What of the box may be lined up, and what an answer makes of the rest of it (the other
// end of a resize from the middle, the shorter side of one in proportion), is worked out here.
import { createContext } from 'react';
import { boundsOf, clean, type Box, type Point } from './canvas-math.ts';
import { isCorner, pullOf, sizedBox, type HandleAt, type Held, type HowSized } from './canvas-transform.ts';

export type SnapEdge = 'start' | 'middle' | 'end';
/** What of a box may be lined up now, across and down: nothing on an axis the hand is kept off, and in a resize only the
 *  side that is pulled. */
export type SnapEdges = { x: readonly SnapEdge[]; y: readonly SnapEdge[] };

export type Snapper = {
  /**
   * Where a box should stand that the hand has here: upright, in the frame's units. The answer is taken as it is, and not
   * rounded to whole units again. `moving` is what is held, the same array through the whole gesture; `free`: ⌃ is down,
   * and nothing should hold it.
   */
  snap(box: Box, moving: readonly string[], edges: SnapEdges, free: boolean): Box;
  /** The gesture is over, however it ended. */
  clear(): void;
};

export const SnapContext = createContext<Snapper | null>(null);

const ALL: readonly SnapEdge[] = ['start', 'middle', 'end'];

/** The travel of a move, lined up. `axes`: those it may go along. */
export function snapMove(snapper: Snapper, held: Held, by: Point, axes: { x: boolean; y: boolean }, free: boolean): Point {
  const from = boundsOf([held.box])!;
  const box = { ...from, x: clean(from.x + by.x), y: clean(from.y + by.y) };
  const to = snapper.snap(box, held.ids, { x: axes.x ? ALL : [], y: axes.y ? ALL : [] }, free);
  return { x: clean(by.x + to.x - box.x), y: clean(by.y + to.y - box.y) };
}

/** A resized box, lined up by the side or the corner that is pulled. A turned one has no side to line up. */
export function snapSize(snapper: Snapper, held: Held, to: Box, at: HandleAt, how: HowSized, free: boolean): Box {
  const { box, ids } = held;
  if (box.turn) return to;
  const pull = pullOf(at);
  const [inShape, wide] = [how.inShape && isCorner(at), box.w >= box.h];
  const edge = (way: number, leads: boolean): readonly SnapEdge[] => (way === 0 || (inShape && !leads) ? [] : way < 0 ? ['start'] : ['end']);
  const edges: SnapEdges = { x: edge(pull.x, wide), y: edge(pull.y, !wide) };
  const next = snapper.snap(to, ids, edges, free);
  const gone = (is: readonly SnapEdge[], start: number, end: number): number => (is.length === 0 ? 0 : is[0] === 'start' ? -start : end) * (how.fromMiddle ? 2 : 1);
  const across = gone(edges.x, next.x - to.x, next.x + next.w - to.x - to.w);
  const down = gone(edges.y, next.y - to.y, next.y + next.h - to.y - to.h);
  if (!across && !down) return to;
  let [w, h] = [clean(to.w + across), clean(to.h + down)];
  if (inShape) [w, h] = wide ? [w, (box.h * w) / box.w] : [(box.w * h) / box.h, h];
  // Nothing lines a side up under the least it may be.
  return w < Math.min(how.least, box.w) || h < Math.min(how.least, box.h) ? to : sizedBox(box, at, w, h, how.fromMiddle);
}
