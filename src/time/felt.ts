// A spring by how long it feels. A person judges a spring by the time it takes to look done, not by the time it
// takes to come within a thousandth of its place: the felt length is the settling time scaled by 2π × the damping
// ratio ÷ the decay rate (the duration a spring is given by on Apple's platforms). Carried inside the package for the
// easing row's bend of a spring (0.1); exported with the spring pad (0.4). Its behaviour does not change between them.
//
// Numbers that are not usable are read as a spelling reads them: a bounce outside 0 to 0.9 is held there, and one that
// is not a finite number is 0; a settling time outside 0.05 to 10 s is held there, and one that is not a finite number
// is 0.05 s. A felt length of +Infinity asks for the longest spring (10 s); one that is not a number, 0 or less asks
// for the shortest (0.05 s).

import { SPRING_BOUNCE, SPRING_DURATION, decayOf, four } from './spring.ts';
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
