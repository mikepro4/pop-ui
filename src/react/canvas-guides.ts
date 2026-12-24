// The arithmetic of a picture's rulers and guides: which marks a ruler has at a zoom, where a guide may stand, and what a
// box lines up with. No page and no React.
import { clean, hold, type Size } from './canvas-math.ts';
import type { SnapEdge, SnapEdges, Snapper } from './canvas-snap.ts';

/** A line across the picture that things line up with. */
export type Guide = {
  id: string;
  /** `x`: it stands upright, at a place across; `y`: it lies level, at a place down. */
  axis: 'x' | 'y';
  /** Where, in the frame's units. */
  at: number;
};

/** How near a thing comes to a guide, or a guide to the picture's edges and middle, before it is held: px of the screen. */
const WITHIN = 6;
/** The least room between two numbers of a ruler (px). */
const ROOM = 56;

/** Every how many units a ruler has a number, and a mark: whole ones, of 1, 2 or 5 and its tens. */
export function rulerSteps(scale: number): { number: number; mark: number } {
  const least = ROOM / scale;
  const ten = 10 ** Math.floor(Math.log10(least));
  const number = Math.max(1, [1, 2, 5, 10].find((n) => n * ten >= least * (1 - 1e-9))! * ten);
  return { number, mark: Math.max(1, number / 10) };
}

export const sideOf = (axis: Guide['axis'], frame: Size): number => (axis === 'x' ? frame.width : frame.height);

/** Where a guide in the hand stands: in the picture, on an edge or the middle of it near one, else on a whole unit; to a
 *  tenth of one where nothing holds it (`free`). */
export function guideAt(at: number, side: number, scale: number, free: boolean): number {
  const near = free ? undefined : [0, side / 2, side].find((one) => Math.abs(one - at) * scale <= WITHIN);
  return near ?? hold(free ? Math.round(at * 10) / 10 : Math.round(at), 0, side) + 0;
}

export const sameGuides = (a: readonly Guide[], b: readonly Guide[]): boolean =>
  a === b || (a.length === b.length && a.every((one, i) => one.id === b[i]!.id && one.axis === b[i]!.axis && one.at === b[i]!.at));

const PART: Readonly<Record<SnapEdge, number>> = { start: 0, middle: 0.5, end: 1 };

/** Lines a box up with the nearest guide of each axis, by whichever of its edges is nearest; what no guide holds is asked of
 *  the snapping round the picture, where there is one. `show` hears which guides hold it. */
export function guideSnapper(read: () => { guides: readonly Guide[]; scale: number; outer: Snapper | null }, show: (ids: readonly string[]) => void): Snapper {
  return {
    snap(box, moving, edges, free) {
      const { guides, scale, outer } = read();
      const by = { x: 0, y: 0 };
      const left: SnapEdges = { ...edges };
      const ids: string[] = [];
      for (const axis of free ? [] : (['x', 'y'] as const)) {
        const [from, size] = axis === 'x' ? [box.x, box.w] : [box.y, box.h];
        let near: { off: number; id: string } | undefined;
        for (const guide of guides) {
          if (guide.axis !== axis) continue;
          for (const edge of edges[axis]) {
            const off = guide.at - (from + size * PART[edge]);
            if (Math.abs(off) * scale <= WITHIN && (!near || Math.abs(off) < Math.abs(near.off))) near = { off, id: guide.id };
          }
        }
        if (!near) continue;
        by[axis] = near.off;
        left[axis] = [];
        ids.push(near.id);
      }
      show(ids);
      const next = ids.length ? { ...box, x: clean(box.x + by.x), y: clean(box.y + by.y) } : box;
      return outer ? outer.snap(next, moving, left, free) : next;
    },
    clear() {
      show([]);
      read().outer?.clear();
    },
  };
}
