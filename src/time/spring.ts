// spring(duration, bounce): a damped spring released from rest at 0 towards 1.
//
// The damping ratio ζ is 1 − bounce, so bounce 0 is critically damped and never overshoots. Time is measured in
// durations (q = 1 at the duration). The stiffness is the least that brings the spring within 0.001 of its place at
// q = 1: with a decay rate u (in durations), what is left of the motion is at most e^(−u·q) · min(1 + u·q, 1/√(1 − ζ²)),
// so u is the root of e^(−u) · min(1 + u, 1/√(1 − ζ²)) = 0.001. The thousandth still missing at q = 1 is added back as
// rest · q², which leaves the start (still, at 0) as it was and lands on 1 exactly.

import type { Ease, Spring } from './types.ts';

export const SPRING_DURATION = [0.05, 10] as const;
export const SPRING_BOUNCE = [0, 0.9] as const;

const SPRING_TEXT = /^spring\((\d+(?:\.\d+)?), ?(\d+(?:\.\d+)?)\)$/;

/** The two numbers of `spring(duration, bounce)`, or null when the text is not a spring that can be followed. */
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

/** A spring of this bounce at q of its duration: 0 at q ≤ 0, 1 at q ≥ 1, exactly. */
export function springShape(bounce: number, q: number): number {
  if (!(q > 0)) return 0;
  if (q >= 1) return 1;
  const m = motionOf(bounce);
  return released(m, q) + m.rest * q * q;
}

/**
 * A spring at p of a span of `span` seconds. It settles by its own duration, or by the end of the span when the span
 * is shorter (squeezed to the key). With no span it is drawn over its own duration.
 */
export function springAt(spring: Spring, p: number, span?: number): number {
  if (!(p > 0)) return 0;
  if (p >= 1) return 1;
  const q = span !== undefined && span > 0 ? (p * span) / Math.min(spring.duration, span) : p;
  return springShape(spring.bounce, q);
}
