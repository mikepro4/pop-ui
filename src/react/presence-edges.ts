// Those who are outside the view, told at its edge: where the discs stand that say on which side each of them is. Sums alone.
import type { Point, Size } from './canvas-math.ts';

export type EdgeSide = 'top' | 'right' | 'bottom' | 'left';
/** A disc at the edge: of one, or, `more`, of those that have none of their own there. `turn`: the way out to them, in degrees
 *  clockwise from the right. */
export type AtEdge = { ids: readonly string[]; side: EdgeSide; x: number; y: number; turn: number; more: boolean };

/** Whether a place is seen in an area. */
export const isInside = ({ x, y }: Point, { width, height }: Size): boolean => x >= 0 && y >= 0 && x <= width && y <= height;

/**
 * Where the discs of these stand. Each is where the line from the middle of the area to its person leaves it, `inset` from the
 * edge; along an edge they are pushed `step` apart, and no more than `most` stand there: the last is then of all the rest.
 */
export function atEdges(out: readonly ({ id: string } & Point)[], area: Size, { inset, step, most }: { inset: number; step: number; most: number }): AtEdge[] {
  const [across, down] = [area.width / 2, area.height / 2];
  const [reachX, reachY] = [across - inset, down - inset];
  // Too small for one.
  if (reachX <= 0 || reachY <= 0) return [];
  const sides: Record<EdgeSide, { id: string; at: number; turn: number }[]> = { top: [], right: [], bottom: [], left: [] };
  for (const { id, x, y } of out) {
    const [dx, dy] = [x - across, y - down];
    const upright = Math.abs(dx) * reachY >= Math.abs(dy) * reachX;
    const by = upright ? reachX / Math.abs(dx) : reachY / Math.abs(dy);
    const side: EdgeSide = upright ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'bottom' : 'top';
    sides[side].push({ id, at: upright ? down + dy * by : across + dx * by, turn: (Math.atan2(dy, dx) * 180) / Math.PI });
  }
  return (Object.keys(sides) as EdgeSide[]).flatMap((side) => {
    const all = sides[side].sort((a, b) => a.at - b.at);
    if (!all.length) return [];
    const isUpright = side === 'left' || side === 'right';
    // The corners are the level edges': there the last of two edges would meet.
    const from = isUpright ? inset + step : inset;
    const to = (isUpright ? area.height : area.width) - from;
    const room = to < from ? 1 : Math.floor((to - from) / step) + 1;
    const places = Math.max(1, Math.min(most, room));
    const own = all.length > places ? places - 1 : all.length;
    const discs = all.slice(0, own).map(({ id, at, turn }) => ({ ids: [id], at, turn, more: false }));
    const rest = all.slice(own);
    if (rest.length) discs.push({ ids: rest.map(({ id }) => id), at: rest.reduce((sum, { at }) => sum + at, 0) / rest.length, turn: { right: 0, bottom: 90, left: 180, top: -90 }[side], more: true });
    // Pushed on from the first, and back from the end.
    let least = from;
    for (const disc of discs) least = (disc.at = Math.max(least, Math.min(to, disc.at))) + step;
    let last = Math.max(from, to);
    for (const disc of [...discs].reverse()) last = (disc.at = Math.min(last, disc.at)) - step;
    const edge = { left: inset, top: inset, right: area.width - inset, bottom: area.height - inset }[side];
    return discs.map(({ ids, at, turn, more }) => ({ ids, side, x: isUpright ? edge : at, y: isUpright ? at : edge, turn, more }));
  });
}
