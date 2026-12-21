// A curve's feel, the two numbers a person moves when they drag a curve rather than its handles.
//
// balance −1 leaves (slow, then fast), 0 is slow at both ends, 1 arrives (fast, then slow). strength 0 is the straight
// line; 1 is as strong as an exponential ease. The curve of a feel is a blend of four corner curves: the straight line,
// a strong arrival, a strong departure (the arrival turned about the middle) and a strong move slow at both ends.

import { bezierOf, kindOf, spell } from './ease.ts';
import { PRESETS } from './presets.ts';
import type { Bezier, Ease } from './types.ts';

const STRAIGHT: Bezier = [1 / 3, 1 / 3, 2 / 3, 2 / 3];
const ARRIVE: Bezier = [0.16, 1, 0.3, 1];
const LEAVE: Bezier = [1 - ARRIVE[2], 1 - ARRIVE[3], 1 - ARRIVE[0], 1 - ARRIVE[1]];
const BOTH: Bezier = [0.87, 0, 0.13, 1];

const clamp = (n: number, lo: number, hi: number): number => (Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : lo);
const mix = (a: Bezier, b: Bezier, k: number): Bezier => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, a[3] + (b[3] - a[3]) * k];

/** A curve from a feel. */
export function feel(balance: number, strength: number): Bezier {
  const s = clamp(strength, 0, 1);
  const b = clamp(balance, -1, 1);
  const middle = mix(STRAIGHT, BOTH, s);
  const end = mix(STRAIGHT, b >= 0 ? ARRIVE : LEAVE, s);
  return mix(middle, end, Math.abs(b));
}

const distance = (a: Bezier, b: Bezier): number => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2 + (a[3] - b[3]) ** 2;
const thousandth = (n: number): number => Math.round(n * 1000) / 1000 + 0;

/** The feel nearest a curve, to 0.001: a coarse grid first, then ever finer steps around the best. */
export function feelOf(curve: Bezier): { balance: number; strength: number } {
  let best = { balance: 0, strength: 0, d: Infinity };
  for (let i = 0; i <= 40; i++) {
    for (let j = 0; j <= 20; j++) {
      const balance = -1 + i / 20;
      const strength = j / 20;
      const d = distance(feel(balance, strength), curve);
      if (d < best.d) best = { balance, strength, d };
    }
  }
  for (let step = 0.05; step >= 0.0005; step /= 2) {
    let moved = true;
    while (moved) {
      moved = false;
      for (const [db, ds] of [[step, 0], [-step, 0], [0, step], [0, -step]] as const) {
        const balance = clamp(best.balance + db, -1, 1);
        const strength = clamp(best.strength + ds, 0, 1);
        const d = distance(feel(balance, strength), curve);
        if (d < best.d - 1e-15) {
          best = { balance, strength, d };
          moved = true;
        }
      }
    }
  }
  return { balance: thousandth(best.balance), strength: thousandth(best.strength) };
}

/**
 * The next preset of its group (by 1) or the one before (by −1), staying at the group's ends. A cubic-bezier of one's
 * own gains (or loses) 0.1 of strength, keeping its balance. Anything else is returned as it is.
 */
export function stronger(ease: Ease, by: 1 | -1): Ease {
  const preset = PRESETS.find((p) => p.ease === ease);
  if (preset) {
    const group = PRESETS.filter((p) => p.group === preset.group);
    const at = group.indexOf(preset) + by;
    return group[Math.min(group.length - 1, Math.max(0, at))]!.ease;
  }
  if (kindOf(ease) !== 'curve') return ease;
  const handles = bezierOf(ease)!;
  const { balance, strength } = feelOf(handles);
  return spell(feel(balance, clamp(strength + 0.1 * by, 0, 1)));
}
