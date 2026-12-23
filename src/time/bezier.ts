// Cubic Bézier curves from (0, 0) to (1, 1), read as an easing: the time p is given, the value is wanted.
//
// A handle's x stays within 0 and 1, so time only runs forwards along the curve and x(t) = p has one answer. One way of
// finding it, `parameterAt`, serves all that reads a cubic stretch here: cubic-bezier(…) and the words, every stretch of
// curve(…), and the slopes. So the same handles give the same value however they are written, to about 1e-14: a stretch
// sums it in another order.
//
// It takes Newton's steps from a first guess of p, as a rule three to five, until a step is shorter than 1e-13 or the
// time is within 1e-14 of p. Where they cannot go on (the curve stands too upright to give a step, a step would leave
// 0 to 1, or eight were not enough) it halves [0, 1] towards the answer until its two ends are 1e-15 apart, at most 64
// times. It is bounded, and the same on every machine: nothing but sums, products and quotients.
//
// The value is then off by less than 1e-12 wherever the curve has a slope to speak of. At the one kind of place a legal
// curve can stand upright inside its span (handles like x1 = 1, x2 = 0, around p = 0.5) any solver's answer is as
// sensitive as the curve: the next number a computer can write for the time is about 1e-5 further in value, and no
// finer stop mends that.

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

/** The parameter where the curve's time (handles x1, x2) is p: Newton's steps, and halving where they cannot go on. */
export function parameterAt(x1: number, x2: number, p: number): number {
  let t = p;
  for (let n = 0; n < 8; n++) {
    const miss = cubicAt(x1, x2, t) - p;
    if (Math.abs(miss) < 1e-14) return t;
    const slope = cubicSlope(x1, x2, t);
    if (Math.abs(slope) < 1e-7) break;
    const next = t - miss / slope;
    if (!(next >= 0 && next <= 1)) break;
    const step = Math.abs(next - t);
    t = next;
    if (step < 1e-13) return t;
  }
  let lo = 0;
  let hi = 1;
  t = p;
  for (let n = 0; n < 64 && hi - lo > 1e-15; n++) {
    if (cubicAt(x1, x2, t) < p) lo = t;
    else hi = t;
    t = (lo + hi) / 2;
  }
  return t;
}

/**
 * A cubic-bezier as a function of time: 0 at p ≤ 0 and 1 at p ≥ 1 exactly, whatever its numbers. x1 and x2 are
 * expected within 0 and 1 (parseEase refuses others); outside it the answer is still a number, never a throw.
 */
export function bezier(x1: number, y1: number, x2: number, y2: number): (p: number) => number {
  return (p) => {
    if (!(p > 0)) return 0;
    if (p >= 1) return 1;
    return cubicAt(y1, y2, parameterAt(x1, x2, p));
  };
}

/** The slope dy/dx of a cubic-bezier at time p, or NaN where the curve stands upright there. */
export function bezierSlope(x1: number, y1: number, x2: number, y2: number, p: number): number {
  const q = Math.min(1, Math.max(0, p));
  const t = q <= 0 ? 0 : q >= 1 ? 1 : parameterAt(x1, x2, q);
  const dx = cubicSlope(x1, x2, t);
  return Math.abs(dx) < 1e-12 ? NaN : cubicSlope(y1, y2, t) / dx;
}
