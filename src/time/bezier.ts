// Cubic Bézier curves from (0, 0) to (1, 1), read as an easing: the time p is given, the value is wanted.
//
// A handle's x stays within 0 and 1, so time only runs forwards along the curve and x(t) = p has one answer. Two
// ways of finding it live here, and both are kept because each is what a stored key has always been read by:
//
//   - `halving`, for cubic-bezier(…) and the words: start the guess at p and halve [0, 1] towards the answer until
//     x is within 1e-9 of p, at most 40 times. Bounded, branch-light and the same on every machine.
//   - `newtonThenHalving`, for the stretches of curve(…): up to 8 of Newton's steps from p, stopping within 1e-9;
//     where the curve stands too upright for them, the same halving, at most 50 times.
//
// Either lands within 1e-9 of p in time. The value is then off by about the curve's slope × 1e-9: under 4e-7 on any
// legal curve whose slope stays under 400, and at worst about 1.3e-5 at the one kind of place a legal curve can stand
// upright inside its span (handles like x1 = 1, x2 = 0, around p = 0.5), where any solver's answer is that sensitive.

/** x (or y) of the curve at its own parameter t, for handles a and b: the Bernstein sum written in Horner's form. */
export function cubicAt(a: number, b: number, t: number): number {
  const c = 3 * a;
  const q = 3 * (b - a) - c;
  const r = 1 - c - q;
  return ((r * t + q) * t + c) * t;
}

/** The slope of `cubicAt` in t. */
export function cubicSlope(a: number, b: number, t: number): number {
  const c = 3 * a;
  const q = 3 * (b - a) - c;
  const r = 1 - c - q;
  return (3 * r * t + 2 * q) * t + c;
}

const NEAR = 1e-9;

/** The parameter where the curve's time (handles x1, x2) is p, found by halving from a first guess of p. */
export function halving(x1: number, x2: number, p: number, times = 40): number {
  let lo = 0;
  let hi = 1;
  let t = p;
  for (let n = 0; n < times; n++) {
    const x = cubicAt(x1, x2, t);
    if (Math.abs(x - p) < NEAR) break;
    if (x < p) lo = t;
    else hi = t;
    t = (lo + hi) / 2;
  }
  return t;
}

/** The parameter where the curve's time is p, by Newton's steps first and halving where they cannot go on. */
export function newtonThenHalving(x1: number, x2: number, p: number): number {
  let t = p;
  for (let n = 0; n < 8; n++) {
    const miss = cubicAt(x1, x2, t) - p;
    if (Math.abs(miss) < NEAR) return t;
    const slope = cubicSlope(x1, x2, t);
    if (Math.abs(slope) < 1e-7) break;
    t -= miss / slope;
  }
  return halving(x1, x2, p, 50);
}

/**
 * A cubic-bezier as a function of time: 0 at p ≤ 0 and 1 at p ≥ 1 exactly, whatever its numbers. Solved to 1e-9 in
 * time, so about slope × 1e-9 in value (see above). x1 and x2 are expected within 0 and 1 (parseEase refuses others);
 * outside it the answer is still a number, never a throw.
 */
export function bezier(x1: number, y1: number, x2: number, y2: number): (p: number) => number {
  return (p) => {
    if (!(p > 0)) return 0;
    if (p >= 1) return 1;
    return cubicAt(y1, y2, halving(x1, x2, p));
  };
}

/** The slope dy/dx of a cubic-bezier at time p, or NaN where the curve stands upright there. */
export function bezierSlope(x1: number, y1: number, x2: number, y2: number, p: number): number {
  const q = Math.min(1, Math.max(0, p));
  const t = q <= 0 ? 0 : q >= 1 ? 1 : halving(x1, x2, q);
  const dx = cubicSlope(x1, x2, t);
  return Math.abs(dx) < 1e-12 ? NaN : cubicSlope(y1, y2, t) / dx;
}
