// spring(duration, bounce): the step response of a mass on a damped spring, from 0 at rest to 1.
//
// Write q for time in units of the duration, so the spring is due at q = 1, and ζ = 1 − bounce for the damping ratio
// (ζ = 1, bounce 0, is critical damping: no overshoot). With u the decay rate per duration, the distance still to go
// is bounded by e^(−u·q) · min(1 + u·q, 1/√(1 − ζ²)). The spring is made exactly as stiff as it must be for that bound
// to fall to 0.001 at q = 1, which fixes u. What little is still missing at q = 1 (the "rest") is then blended in
// as rest · q²: the curve still leaves 0 with zero speed, and reaches 1 exactly on time.

import type { Ease, Spring } from './types.ts';

export const SPRING_DURATION = [0.05, 10] as const;
export const SPRING_BOUNCE = [0, 0.9] as const;

const SPRING_TEXT = /^spring\((\d+(?:\.\d+)?), ?(\d+(?:\.\d+)?)\)$/;

/** Duration and bounce read from `spring(…)` text; null unless both are plain numbers inside the limits. */
export function springOf(ease: Ease): Spring | null {
  if (typeof ease !== 'string') return null;
  const m = SPRING_TEXT.exec(ease);
  if (!m) return null;
  const duration = Number(m[1]);
  const bounce = Number(m[2]);
  const ok = duration >= SPRING_DURATION[0] && duration <= SPRING_DURATION[1] && bounce >= SPRING_BOUNCE[0] && bounce <= SPRING_BOUNCE[1];
  return ok ? { duration, bounce } : null;
}

/** A number as the stored spellings write it: at most four decimals, and never -0. */
export const four = (n: number): number => Math.round(n * 10000) / 10000 + 0;

/** A spring in its one stored spelling, its numbers brought within the limits and to four decimals. */
export function spellSpring(spring: Spring): Ease {
  const within = (n: number, [lo, hi]: readonly [number, number]): number => (Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : lo);
  return `spring(${four(within(spring.duration, SPRING_DURATION))}, ${four(within(spring.bounce, SPRING_BOUNCE))})`;
}

type Motion = { decay: number; freq: number; rest: number };

const ENOUGH = 1e-3;
const motions = new Map<number, Motion>();

/** The released spring's position at q durations. */
function released(m: Motion, q: number): number {
  const fade = Math.exp(-m.decay * q);
  if (m.freq === 0) return 1 - fade * (1 + m.decay * q);
  return 1 - fade * (Math.cos(m.freq * q) + (m.decay / m.freq) * Math.sin(m.freq * q));
}

/** The motion of a spring of this bounce, worked out once per bounce. */
function motionOf(bounce: number): Motion {
  const known = motions.get(bounce);
  if (known) return known;
  const zeta = 1 - bounce;
  const cap = zeta >= 1 ? Infinity : 1 / Math.sqrt(1 - zeta * zeta);
  // The decay rate: halve [0, 60] sixty times towards the root of the bound above.
  let below = 0;
  let above = 60;
  for (let n = 0; n < 60; n++) {
    const u = (below + above) / 2;
    if (Math.exp(-u) * Math.min(1 + u, cap) > ENOUGH) below = u;
    else above = u;
  }
  const decay = above;
  const freq = zeta >= 1 - 1e-9 ? 0 : (decay / zeta) * Math.sqrt(1 - zeta * zeta);
  const motion: Motion = { decay, freq, rest: 0 };
  motion.rest = 1 - released(motion, 1);
  if (motions.size >= 256) motions.delete(motions.keys().next().value!);
  motions.set(bounce, motion);
  return motion;
}

/**
 * The decay rate per duration of a spring of this bounce: how fast it settles, the u of the bound above. A bounce is
 * read within 0 and 0.9 as a spelling's is; one that is not a finite number is read as 0.
 */
export function decayOf(bounce: number): number {
  return motionOf(Number.isFinite(bounce) ? Math.min(SPRING_BOUNCE[1], Math.max(SPRING_BOUNCE[0], bounce)) : 0).decay;
}

/** Progress of a spring with this bounce at q durations; pinned to exactly 0 for q ≤ 0 and exactly 1 for q ≥ 1. */
export function springShape(bounce: number, q: number): number {
  if (!(q > 0)) return 0;
  if (q >= 1) return 1;
  const m = motionOf(bounce);
  return released(m, q) + m.rest * q * q;
}

/** The two ends of a gap, where every easing stands exactly: 1 from its close on, 0 up to its opening (and for NaN). */
const endOfGap = (p: number): 0 | 1 | undefined => (p >= 1 ? 1 : p > 0 ? undefined : 0);

/**
 * How many of the spring's durations have passed at p of a gap of `span` seconds, the response laid over whichever
 * of the two is shorter. A span that is missing, or not above 0, leaves p as it is.
 */
function durationsAt(duration: number, p: number, span = 0): number {
  if (!(span > 0)) return p;
  const seconds = p * span;
  return seconds / (span < duration ? span : duration);
}

/**
 * The spring's progress at p (0 to 1) of a gap of `span` seconds between two keys. If the gap is longer than the
 * spring's duration, the spring is done at its duration and rests at 1 for the remainder; if the gap is shorter, the
 * whole response is compressed to fit the gap. Without a span, p is read as a share of the duration itself.
 */
export function springAt(spring: Spring, p: number, span?: number): number {
  return endOfGap(p) ?? springShape(spring.bounce, durationsAt(spring.duration, p, span));
}
