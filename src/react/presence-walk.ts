// How somebody's pointer goes from where it was last told to be to where it is told to be now. Tellings come some ten or thirty
// times a second and not evenly; what is seen goes on between them.
import type { Point } from './canvas-math.ts';

export type Walk = { at: Point; speed: Point; to: Point };

/** How soon it is there, per second. With no swing: it never goes past. A tenth of a second behind a hand that moves on. */
const EAGER = 22;
/** Nearer than this, and slower, it is there: in the units of what it stands on, times how large one of them is drawn. */
const NEAR = 0.05;

export const walkFrom = (at: Point): Walk => ({ at: { ...at }, speed: { x: 0, y: 0 }, to: { ...at } });

/** On by so many seconds; however long a frame took, it is where it would have been. Says whether there is still some way. */
export function walkOn(walk: Walk, seconds: number, scale = 1): boolean {
  const less = Math.exp(-EAGER * seconds);
  let going = false;
  for (const axis of ['x', 'y'] as const) {
    const off = walk.at[axis] - walk.to[axis];
    const pull = walk.speed[axis] + EAGER * off;
    walk.at[axis] = walk.to[axis] + (off + pull * seconds) * less;
    walk.speed[axis] = (walk.speed[axis] - EAGER * pull * seconds) * less;
    if (Math.abs(walk.at[axis] - walk.to[axis]) * scale > NEAR || Math.abs(walk.speed[axis]) * scale > NEAR * EAGER) going = true;
  }
  if (!going) Object.assign(walk, walkFrom(walk.to));
  return going;
}
