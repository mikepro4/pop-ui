// A spring by how long it feels. A person judges a spring by the time it takes to look done, not by the time it
// takes to come within a thousandth of its place: the felt length is the settling time scaled by 2π × the damping
// ratio ÷ the decay rate (the duration a spring is given by on Apple's platforms). Carried inside the package for the
// easing row's bend of a spring (0.1); exported with the spring pad (0.4). Its behaviour does not change between them.
// Beside it, what a spring of a bounce does on its way (springFacts), read from the shape that is drawn and played.
//
// Numbers that are not usable are read as a spelling reads them: a bounce outside 0 to 0.9 is held there, and one that
// is not a finite number is 0; a settling time outside 0.05 to 10 s is held there, and one that is not a finite number
// is 0.05 s. A felt length of +Infinity asks for the longest spring (10 s); one that is not a number, 0 or less asks
// for the shortest (0.05 s).

import { SPRING_BOUNCE, SPRING_DURATION, decayOf, four, springShape } from './spring.ts';
import type { Spring } from './types.ts';

const within = (n: number, [lo, hi]: readonly [number, number]): number => (Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : lo);

/** The share of its settling time a spring of this bounce feels: 2π × (1 − bounce) ÷ its decay rate. */
export function feltShare(bounce: number): number {
  const b = within(bounce, SPRING_BOUNCE);
  return (2 * Math.PI * (1 - b)) / decayOf(b);
}

/** How long a spring feels, in seconds. */
export function feltOf(spring: Spring): number {
  return within(spring.duration, SPRING_DURATION) * feltShare(spring.bounce);
}

/** The spring that feels `felt` seconds with this bounce: its settling time worked out, held to 0.05 to 10 s, four decimals. */
export function springByFeel(felt: number, bounce: number): Spring {
  const b = four(within(bounce, SPRING_BOUNCE));
  const settles = felt === Infinity ? SPRING_DURATION[1] : felt > 0 ? felt / feltShare(b) : SPRING_DURATION[0];
  return { duration: four(within(settles, SPRING_DURATION)), bounce: b };
}

/** What a spring does on its way to its place, each as a share: see springFacts. */
export type SpringFacts = { past: number; peakAt: number; within2: number; feltShare: number };

/** Near enough to its place to look done: 2% of the move. */
const NEAR = 0.02;
/** How finely the way back from the end is walked before the place itself is halved to. */
const WALK = 1 / 512;

/**
 * What a spring of this bounce does on its way: `past`, how far beyond its place it goes (a share of the move);
 * `peakAt`, when it is farthest (a share of its settling time); `within2`, from when on it stays within 2% of its
 * place (a share of its settling time); and `feltShare`. Read from the very shape the model plays, so what a pad says
 * of a spring is what it draws. A spring that never goes past its place is farthest at its end: past 0 at 1.
 */
export function springFacts(bounce: number): SpringFacts {
  const b = within(bounce, SPRING_BOUNCE);
  const beyond = (q: number): number => springShape(b, q) - 1;
  // A swing turns for the first time half a period in, and every turn after it is smaller: the farthest it goes is
  // the top of that one hill (none, when half a period is longer than the spring itself). Closed in on by thirds.
  const damping = 1 - b;
  const half = (Math.PI * damping) / (decayOf(b) * Math.sqrt(1 - damping * damping));
  let from = 0;
  let to = Math.min(1, half * 1.5);
  for (let n = 0; n < 90; n++) {
    const third = (to - from) / 3;
    if (beyond(from + third) < beyond(to - third)) from += third;
    else to -= third;
  }
  const past = beyond((from + to) / 2);
  // Back from the end to the last moment it stood farther than 2% away, then halving between that and the step after.
  let away = 1;
  while (away > 0 && Math.abs(beyond(away)) <= NEAR) away -= WALK;
  let near = away + WALK;
  for (let n = 0; n < 40; n++) {
    const middle = (away + near) / 2;
    if (Math.abs(beyond(middle)) > NEAR) away = middle;
    else near = middle;
  }
  return { past: Math.max(0, past), peakAt: past > 0 ? (from + to) / 2 : 1, within2: near, feltShare: feltShare(b) };
}
