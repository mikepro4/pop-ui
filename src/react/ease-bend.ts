// Bending an easing by its feel, as the row's drag and its arrow keys do: a curve by its balance (left leaves, right
// arrives) and its strength (up stronger, down softer); a spring stays a spring, its felt length sideways and its
// bounce up and down.
//
// A bend starts from where the curve IS. The feel nearest it is found by the shape of the curve (not by the distance
// between handles, which is far from what the eye sees), and the bend then blends from the curve's own handles toward
// the feel's as the travel grows (see bent): with no travel the curve is exactly as it was, and at the ends of the
// feel it is the feel's own curve. Steps, hold and a curve through points have no handles: they start from the curve of the nearest feel, so the
// first bend turns them into a cubic-bezier.
//
// No feel goes past its ends, so a curve that does (Out, back; a wind-up) carries the part of its handles that lies
// past them as its own, and the bend keeps it on top of the feel, at the ends too: stronger makes more of it, softer
// less (see shaped).
import { bezier } from '../time/bezier.ts';
import { bezierOf, kindOf, spell } from '../time/ease.ts';
import { feel } from '../time/feel.ts';
import { feltOf, springByFeel } from '../time/felt.ts';
import { spellSpring, springOf } from '../time/spring.ts';
import type { Bezier, Ease } from '../time/types.ts';
import type { ReadEase } from './ease-draw.ts';

/** Where a bend starts: a curve's handles, its feel and its own part past its ends (null when it never goes past them),
 *  or a spring's felt length and bounce. */
export type BendStart =
  | { kind: 'curve'; handles: Bezier; balance: number; strength: number; past: Bezier | null }
  | { kind: 'spring'; felt: number; bounce: number };

/** Pixels of drag for the whole of balance (sideways) and of strength (up and down). */
export const BALANCE_PX = 60;
export const STRENGTH_PX = 80;
/** A key's step: balance, strength, and a spring's bounce; a spring's felt length is multiplied by a tenth more. */
export const BALANCE_STEP = 0.1;
export const STRENGTH_STEP = 0.05;
export const FELT_STEP = 1.1;

const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n));

/** Where the two curves are compared: the middles of twelve equal stretches of the time. */
const SHARES = Array.from({ length: 12 }, (_, i) => (i + 0.5) / 12);

/**
 * The feel whose curve runs nearest `ease`, by the sum of the squared differences of the two at twelve moments. A
 * search of two parts, the same every time: the best of a few feels spread over the whole range (five balances by four
 * strengths), then coordinate descent from it (each number tried a step either way, the better kept, the steps halved
 * whenever neither helps) until the steps are under a thousandth. About a hundred feels are read: well under a
 * millisecond.
 */
export function nearestFeel(read: ReadEase, ease: Ease): { balance: number; strength: number } {
  const target = SHARES.map((p) => read(ease, p));
  const miss = (balance: number, strength: number): number => {
    const h = feel(balance, strength);
    const f = bezier(h[0], h[1], h[2], h[3]);
    let sum = 0;
    for (let k = 0; k < SHARES.length; k++) sum += (f(SHARES[k]!) - target[k]!) ** 2;
    return sum;
  };
  let at = { balance: 0, strength: 0, d: miss(0, 0) };
  for (const balance of [-1, -0.5, 0, 0.5, 1])
    for (const strength of [0.15, 0.45, 0.75, 1]) {
      const d = miss(balance, strength);
      if (d < at.d) at = { balance, strength, d };
    }
  let stepB = 0.25;
  let stepS = 0.15;
  while (stepB >= 0.001 || stepS >= 0.001) {
    let better = false;
    for (const [db, ds] of [[stepB, 0], [-stepB, 0], [0, stepS], [0, -stepS]] as const) {
      const balance = clamp(at.balance + db, -1, 1);
      const strength = clamp(at.strength + ds, 0, 1);
      const d = miss(balance, strength);
      if (d < at.d - 1e-15) {
        at = { balance, strength, d };
        better = true;
      }
    }
    if (!better) {
      stepB /= 2;
      stepS /= 2;
    }
  }
  return { balance: at.balance, strength: at.strength };
}

/** Whether a curve's values leave 0 to 1 anywhere: read at 240 moments, a thousandth of a unit allowed. */
function goesPast(read: ReadEase, ease: Ease): boolean {
  for (let i = 1; i < 240; i++) {
    const v = read(ease, i / 240);
    if (v < -1e-3 || v > 1 + 1e-3) return true;
  }
  return false;
}

/**
 * The part of a curve's handles past its ends: for each of its two heights that lies below 0 or above 1, how far it
 * stands from the height of the nearest feel's handle (`near`), in the direction past the end; 0 for every other
 * number. Null for a curve whose values never leave 0 to 1: a handle past its end that the curve does not follow is no
 * way of its own past it.
 */
function pastOf(read: ReadEase, ease: Ease, handles: Bezier, near: Bezier): Bezier | null {
  const beyond = (i: 1 | 3): boolean => handles[i] < 0 || handles[i] > 1;
  if (!(beyond(1) || beyond(3)) || !goesPast(read, ease)) return null;
  return [0, beyond(1) ? handles[1] - near[1] : 0, 0, beyond(3) ? handles[3] - near[3] : 0];
}

/** Where a bend of `ease` starts. */
export function bendStart(read: ReadEase, ease: Ease): BendStart {
  const spring = springOf(ease);
  if (spring) return { kind: 'spring', felt: feltOf(spring), bounce: spring.bounce };
  const kind = kindOf(ease);
  if (kind === 'linear' || kind === 'smooth') return { kind: 'curve', handles: bezierOf('linear')!, balance: 0, strength: 0, past: null };
  const f = nearestFeel(read, ease);
  const near = feel(f.balance, f.strength);
  const own = bezierOf(ease);
  return { kind: 'curve', handles: own ?? near, ...f, past: own ? pastOf(read, ease, own, near) : null };
}

/** The farthest a handle's height is taken past its end by a bend (from 1 up, from 0 down), unless it stood farther. */
export const PAST_MOST = 1.5;
/** The least strength a curve's past part is measured against: a weak curve's past does not race away. */
const STRENGTH_LEAST = 0.25;

/**
 * A curve's handles after a bend to the feel (balance, strength): `more` is the strength the bend asked for (its
 * travel, not held to the strength's ends), k how far it has gone toward the end of its feel (reach).
 *
 * A curve that never goes past its ends is blended a share k of the way from its own handles toward the feel's.
 *
 * A curve that does keeps its part past its ends (`past`) on top of the feel: each such height is the feel's height
 * and the part, grown or shrunk in proportion to the curve's own strength. Softer makes less of it, gone where the
 * travel would take the strength to 0; stronger makes more of it, on past the strength's end, until the height stands
 * PAST_MOST beyond its end (or where it stood, when that was farther). Its other numbers are the feel's, carrying the
 * curve's own difference from the feel nearest it, which fades by k. With no travel every number is the curve's own,
 * and each moves at an even rate with the travel: nothing is a blend whose ends move as well, so nothing lurches.
 */
function shaped(start: Extract<BendStart, { kind: 'curve' }>, balance: number, strength: number, more: number, k: number): Bezier {
  const to = feel(balance, strength);
  const h = start.handles;
  const past = start.past;
  if (!past) return [h[0] + (to[0] - h[0]) * k, h[1] + (to[1] - h[1]) * k, h[2] + (to[2] - h[2]) * k, h[3] + (to[3] - h[3]) * k];
  const near = feel(start.balance, start.strength);
  const grow = Math.max(0, 1 + more / Math.max(start.strength, STRENGTH_LEAST));
  const at = (i: 0 | 1 | 2 | 3): number => {
    const p = past[i]!;
    if (p === 0) return to[i] + (h[i] - near[i]) * (1 - k);
    const y = to[i] + p * grow;
    return p > 0 ? Math.min(y, Math.max(1 + PAST_MOST, h[i])) : Math.max(y, Math.min(-PAST_MOST, h[i]));
  };
  return [at(0), at(1), at(2), at(3)];
}

/** The least pointer travel, in pixels, over which a curve's own shape fades into the feel's: a curve that starts near
 *  the end of an axis still changes gently. */
export const FADE_PX = 24;

/**
 * How far a bend has gone toward the end of its feel, from 0 (no travel) to 1: on each axis, the pointer's travel that
 * way (past the end too) over the travel to the end, or over FADE_PX when the end is nearer; the larger of the two.
 */
function reach(travel: number, from: number, lo: number, hi: number, perUnit: number): number {
  if (travel === 0) return 0;
  const toEnd = (travel > 0 ? hi - from : from - lo) * perUnit;
  return Math.min(1, Math.abs(travel) / Math.max(toEnd, FADE_PX));
}

/**
 * The easing after a drag of dx, dy pixels (down is positive) from where the bend started.
 *
 * A curve is moved from its own handles toward the feel the travel asks for (shaped), k of the way, where k is how
 * far the bend has gone toward the end of its feel (reach). So no travel gives the curve itself, and coming back gives
 * it again exactly; at the end of either axis (and at least FADE_PX on) the curve is the feel's own, with the curve's
 * own way past its ends on top when it has one; between, every handle moves continuously with the travel. A curve
 * that never goes past its ends is a blend that lies between its own handles and the feel's, and since a curve whose
 * handles stay between 0 and 1 (every feel's do) never dips below 0 or goes past 1, nor does the bend of one.
 */
export function bent(start: BendStart, dx: number, dy: number): Ease {
  if (start.kind === 'spring') {
    const felt = start.felt * FELT_STEP ** (dx / (BALANCE_PX * BALANCE_STEP));
    const bounce = clamp(start.bounce - dy / STRENGTH_PX, 0, 0.9);
    return spellSpring(springByFeel(felt, bounce));
  }
  const balance = clamp(start.balance + dx / BALANCE_PX, -1, 1);
  const strength = clamp(start.strength - dy / STRENGTH_PX, 0, 1);
  const k = Math.max(reach(dx, start.balance, -1, 1, BALANCE_PX), reach(-dy, start.strength, 0, 1, STRENGTH_PX));
  return spell(shaped(start, balance, strength, -dy / STRENGTH_PX, k));
}

/**
 * The easing one key step on: ← → balance by 0.1 (a spring's felt length by a tenth), ↑ ↓ strength by 0.05 (a spring's
 * bounce). A key's step is a whole step of the feel: the curve becomes the feel one step from the one nearest it, with
 * its own way past its ends grown or shrunk by the step as a drag grows or shrinks it.
 */
export function stepped(read: ReadEase, ease: Ease, key: 'ArrowLeft' | 'ArrowRight' | 'ArrowUp' | 'ArrowDown'): Ease {
  const start = bendStart(read, ease);
  const db = key === 'ArrowRight' ? BALANCE_STEP : key === 'ArrowLeft' ? -BALANCE_STEP : 0;
  const ds = key === 'ArrowUp' ? STRENGTH_STEP : key === 'ArrowDown' ? -STRENGTH_STEP : 0;
  if (start.kind === 'spring') return bent(start, db * BALANCE_PX, -ds * STRENGTH_PX);
  return spell(shaped(start, clamp(start.balance + db, -1, 1), clamp(start.strength + ds, 0, 1), ds, 1));
}
