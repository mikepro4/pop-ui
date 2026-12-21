// Bending an easing by its feel, as the row's drag and its arrow keys do: a curve by its balance (left leaves, right
// arrives) and its strength (up stronger, down softer); a spring stays a spring, its felt length sideways and its
// bounce up and down.
//
// A bend starts from where the curve IS. The feel nearest it is found by the shape of the curve (not by the distance
// between handles, which is far from what the eye sees), and the bend then moves the curve's own handles by the change
// of feel: with no travel the curve is exactly as it was, and the first input past the slop moves it by that input
// alone. Steps, hold and a curve through points have no handles: they start from the curve of the nearest feel, so the
// first bend turns them into a cubic-bezier.
import { bezier } from '../time/bezier.ts';
import { bezierOf, kindOf, spell } from '../time/ease.ts';
import { feel } from '../time/feel.ts';
import { feltOf, springByFeel } from '../time/felt.ts';
import { spellSpring, springOf } from '../time/spring.ts';
import type { Bezier, Ease } from '../time/types.ts';
import type { ReadEase } from './ease-draw.ts';

/** Where a bend starts: a curve's handles and its feel, or a spring's felt length and bounce. */
export type BendStart = { kind: 'curve'; handles: Bezier; balance: number; strength: number } | { kind: 'spring'; felt: number; bounce: number };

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

/** Where a bend of `ease` starts. */
export function bendStart(read: ReadEase, ease: Ease): BendStart {
  const spring = springOf(ease);
  if (spring) return { kind: 'spring', felt: feltOf(spring), bounce: spring.bounce };
  const kind = kindOf(ease);
  if (kind === 'linear' || kind === 'smooth') return { kind: 'curve', handles: bezierOf('linear')!, balance: 0, strength: 0 };
  const f = nearestFeel(read, ease);
  return { kind: 'curve', handles: bezierOf(ease) ?? feel(f.balance, f.strength), ...f };
}

/** The easing after a drag of dx, dy pixels (down is positive) from where the bend started. */
export function bent(start: BendStart, dx: number, dy: number): Ease {
  if (start.kind === 'spring') {
    const felt = start.felt * FELT_STEP ** (dx / (BALANCE_PX * BALANCE_STEP));
    const bounce = clamp(start.bounce - dy / STRENGTH_PX, 0, 0.9);
    return spellSpring(springByFeel(felt, bounce));
  }
  const from = feel(start.balance, start.strength);
  const to = feel(clamp(start.balance + dx / BALANCE_PX, -1, 1), clamp(start.strength - dy / STRENGTH_PX, 0, 1));
  const h = start.handles;
  return spell([h[0] + to[0] - from[0], h[1] + to[1] - from[1], h[2] + to[2] - from[2], h[3] + to[3] - from[3]]);
}

/** The easing one key step on: ← → balance (a spring's felt length), ↑ ↓ strength (a spring's bounce). */
export function stepped(read: ReadEase, ease: Ease, key: 'ArrowLeft' | 'ArrowRight' | 'ArrowUp' | 'ArrowDown'): Ease {
  const start = bendStart(read, ease);
  const dx = key === 'ArrowRight' ? BALANCE_STEP * BALANCE_PX : key === 'ArrowLeft' ? -BALANCE_STEP * BALANCE_PX : 0;
  const dy = key === 'ArrowUp' ? -STRENGTH_STEP * STRENGTH_PX : key === 'ArrowDown' ? STRENGTH_STEP * STRENGTH_PX : 0;
  return bent(start, dx, dy);
}
