// The time model: keys on tracks, every kind of easing in one stored spelling, the value and the speed at a moment,
// springs, steps, curves through points of their own, OKLab colour mixing, the change format of keys and a small clock.
// No React and no dependencies: the same in a page, a worker and Node.

import { easeAt } from './ease.ts';
import { speedAt, valueAt } from './track.ts';
import type { TimeModel } from './types.ts';

export type { Bezier, Curve, Ease, EaseGroup, EaseKind, EasePreset, EaseWord, Key, KeyMove, Player, Spring, TimeClock, TimeModel, Track } from './types.ts';

export { bezier } from './bezier.ts';
export { bezierOf, curveFor, easeAt, kindOf, parseEase, spell } from './ease.ts';
export { spellSpring, springOf } from './spring.ts';
export { feel, feelOf, stronger } from './feel.ts';
export { toCSS } from './css.ts';
export { SAME_MOMENT, heldAt, keysNear, speedAt, valueAt } from './track.ts';
export { applyMoves, commitMoves } from './moves.ts';
export { mixColour } from './colour.ts';
export { createClock } from './clock.ts';
export { EASE_GROUPS, PRESETS } from './presets.ts';

/** The model the editors read by default. Pass your own to read keys by another engine's mathematics. */
export const TIME: TimeModel = { valueAt, easeAt, speedAt };
