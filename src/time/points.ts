// curve(x1, y1, x2, y2, x, y, x1, y1, x2, y2, …): a run of cubic stretches from (0, 0) to (1, 1) through points of
// its own. The first four numbers are the handles of the first stretch; each further six are a point on the way and
// the two handles of the stretch after it. The last stretch ends at (1, 1).
//
// Time runs forwards: every point and every handle stands within its own stretch's start and end in x. Two points at
// one x are a cut: the curve jumps straight up (or down) from the earlier point's height to the later one's, and any
// time at or past that x reads the later height.

import { newtonThenHalving } from './bezier.ts';
import { four } from './spring.ts';

/** One stretch: two control handles and an end point, every coordinate a fraction (0 to 1 for time) of the full easing. */
export type Stretch = { x1: number; y1: number; x2: number; y2: number; x: number; y: number };

const LIST = /^curve\(([^()]*)\)$/;
const NUM = /^-?\d+(?:\.\d+)?$/;
/** How far past 0 and 1 a value may go. */
export const REACH = 4;

/** The stretches of a curve(…), or null when it cannot be followed. */
export function stretchesOf(ease: string): Stretch[] | null {
  const m = LIST.exec(ease);
  if (!m) return null;
  const parts = m[1]!.split(',').map((s) => s.trim());
  if (parts.length < 4 || (parts.length - 4) % 6 !== 0) return null;
  if (!parts.every((s) => NUM.test(s))) return null;
  const n = parts.map(Number);
  n.push(1, 1);
  const out: Stretch[] = [];
  let start = 0;
  for (let i = 0; i < n.length; i += 6) {
    const s: Stretch = { x1: n[i]!, y1: n[i + 1]!, x2: n[i + 2]!, y2: n[i + 3]!, x: n[i + 4]!, y: n[i + 5]! };
    const inside = (x: number): boolean => x >= start && x <= s.x;
    if (s.x < start || s.x > 1 || !inside(s.x1) || !inside(s.x2)) return null;
    if (Math.abs(s.y1) > REACH || Math.abs(s.y2) > REACH || Math.abs(s.y) > REACH) return null;
    out.push(s);
    start = s.x;
  }
  return out;
}

/** Stretches in their one stored spelling: cubic-bezier(…) for one stretch, curve(…) for more; four decimals. */
export function spellStretches(stretches: readonly Stretch[]): string {
  const nums: number[] = [];
  stretches.forEach((s, i) => {
    nums.push(s.x1, s.y1, s.x2, s.y2);
    if (i < stretches.length - 1) nums.push(s.x, s.y);
  });
  const text = nums.map(four).join(', ');
  return stretches.length === 1 ? `cubic-bezier(${text})` : `curve(${text})`;
}

type Piece = { from: number; width: number; y0: number; s: Stretch; ax1: number; ax2: number };

/** The curve the stretches draw, as a function of time. */
export function throughPoints(stretches: readonly Stretch[]): (p: number) => number {
  const pieces: Piece[] = stretches.map((s, i) => {
    const from = i === 0 ? 0 : stretches[i - 1]!.x;
    const y0 = i === 0 ? 0 : stretches[i - 1]!.y;
    const width = s.x - from;
    // Each stretch is solved in its own time, from 0 to 1 across its width.
    const ax1 = width > 0 ? (s.x1 - from) / width : 0;
    const ax2 = width > 0 ? (s.x2 - from) / width : 0;
    return { from, width, y0, s, ax1, ax2 };
  });
  return (p) => {
    if (!(p > 0)) return 0;
    if (p >= 1) return 1;
    // Pick the stretch p falls in: scan for the furthest one with non-zero width that starts at or before p. Where two
    // points share an x, the zero-width stretch between them is passed over, so p at the cut reads the right-hand side.
    let here: Piece = pieces[0]!;
    for (const piece of pieces) if (piece.width > 0 && piece.from <= p) here = piece;
    if (!(here.width > 0)) return p;
    const t = newtonThenHalving(here.ax1, here.ax2, Math.min(1, (p - here.from) / here.width));
    const u = 1 - t;
    const { y1, y2, y } = here.s;
    return u * u * u * here.y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y;
  };
}

/** The x of every cut (two points at one x inside the curve), for whatever draws or samples it. */
export function cutsOf(stretches: readonly Stretch[]): number[] {
  const out: number[] = [];
  let from = 0;
  for (const s of stretches) {
    if (s.x === from && from > 0 && from < 1) out.push(from);
    from = s.x;
  }
  return out;
}
