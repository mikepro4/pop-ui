// Every easing in one stored spelling, read into a curve once.

import { bezier } from './bezier.ts';
import { REACH, spellStretches, stretchesOf, throughPoints } from './points.ts';
import { four, spellSpring, springAt, springOf } from './spring.ts';
import type { Bezier, Curve, Ease, EaseKind } from './types.ts';

/** The handles of the three curved words, as CSS defines them. */
export const WORDS: Readonly<Record<'in' | 'out' | 'in-out', Bezier>> = {
  in: [0.42, 0, 1, 1],
  out: [0, 0, 0.58, 1],
  'in-out': [0.42, 0, 0.58, 1],
};

const wordOf = (ease: string): Bezier | null => (ease === 'in' || ease === 'out' || ease === 'in-out' ? WORDS[ease as 'in' | 'out' | 'in-out'] : null);

const N = '(-?\\d+(?:\\.\\d+)?)';
const BEZIER_TEXT = new RegExp(`^cubic-bezier\\(${N}, ?${N}, ?${N}, ?${N}\\)$`);
const STEPS_TEXT = /^steps\((\d+)\)$/;
export const MAX_STEPS = 60;

/** The handles of a cubic-bezier(…) that can be followed: x within 0 and 1, y within ±4. */
function bezierText(ease: string): Bezier | null {
  const m = BEZIER_TEXT.exec(ease);
  if (!m) return null;
  const [x1, y1, x2, y2] = [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])];
  if (!(x1 >= 0 && x1 <= 1 && x2 >= 0 && x2 <= 1 && Math.abs(y1) <= REACH && Math.abs(y2) <= REACH)) return null;
  return [x1, y1, x2, y2];
}

/** The two handles of a word or a cubic-bezier, or null. `linear` is the straight curve. */
export function bezierOf(ease: Ease): Bezier | null {
  if (typeof ease !== 'string') return null;
  if (ease === 'linear') return [0, 0, 1, 1];
  return wordOf(ease) ?? bezierText(ease);
}

/** n of steps(n), or null when it cannot be followed (n from 1 to 60). */
export function stepsOf(ease: Ease): number | null {
  if (typeof ease !== 'string') return null;
  const m = STEPS_TEXT.exec(ease);
  if (!m) return null;
  const n = Number(m[1]);
  return n >= 1 && n <= MAX_STEPS ? n : null;
}

/** A curve in its one stored spelling: x brought within 0 and 1, y within ±4, four decimals, ", " between. */
export function spell(curve: Bezier): Ease {
  const x = (n: number): number => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0);
  const y = (n: number): number => (Number.isFinite(n) ? Math.min(REACH, Math.max(-REACH, n)) : 0);
  return `cubic-bezier(${[x(curve[0]), y(curve[1]), x(curve[2]), y(curve[3])].map(four).join(', ')})`;
}

/** What an easing is. Text that cannot be followed is `linear`, since that is how it is read. */
export function kindOf(ease: Ease): EaseKind {
  if (typeof ease !== 'string') return 'linear';
  if (ease === 'hold') return 'hold';
  if (ease === 'smooth') return 'smooth';
  if (ease === 'in' || ease === 'out' || ease === 'in-out' || bezierText(ease)) return 'curve';
  if (springOf(ease)) return 'spring';
  if (stepsOf(ease)) return 'steps';
  if (stretchesOf(ease)) return 'points';
  return 'linear';
}

/** CSS's names for curves and steps, as the model spells them. */
const CSS_NAMES: Readonly<Record<string, string>> = {
  ease: 'cubic-bezier(0.25, 0.1, 0.25, 1)',
  'ease-in': 'in',
  'ease-out': 'out',
  'ease-in-out': 'in-out',
  'step-end': 'hold',
  // What toCSS writes for hold, read back as hold.
  'steps(1, end)': 'hold',
  'steps(1, jump-end)': 'hold',
};

/** Text as a person or a stylesheet writes it, brought to the shape the stored spellings are read in. */
function tidy(text: string): string {
  const t = text
    .trim()
    .toLowerCase()
    .replace(/\s*([(),])\s*/g, '$1')
    .replace(/(^|[(,])(-?)\.(?=\d)/g, (_, before: string, sign: string) => `${before}${sign}0.`)
    .replace(/,/g, ', ');
  const steps = /^steps\((\d+), (?:end|jump-end)\)$/.exec(t);
  return CSS_NAMES[t] ?? (steps ? `steps(${steps[1]})` : t);
}

/**
 * The easing in its one stored spelling, or null when it cannot be followed. It reads what people and stylesheets
 * write as well: any case and spacing, numbers like `.5`, CSS's `ease`, `ease-in`, `ease-out`, `ease-in-out` and
 * `step-end`, and `steps(n, end)`. A key should store what this returns: easeAt reads the stored spelling only.
 */
export function parseEase(text: string): Ease | null {
  if (typeof text !== 'string') return null;
  text = tidy(text);
  if (text === 'linear' || text === 'hold' || text === 'in' || text === 'out' || text === 'in-out' || text === 'smooth') return text;
  const b = bezierText(text);
  if (b) return spell(b);
  const spring = springOf(text);
  if (spring) return spellSpring(spring);
  const n = stepsOf(text);
  if (n) return `steps(${n})`;
  const stretches = stretchesOf(text);
  if (stretches) return spellStretches(stretches);
  return null;
}

const straight: Curve = (p) => (!(p > 0) ? 0 : p >= 1 ? 1 : p);
const held: Curve = (p) => (p >= 1 ? 1 : 0);
const compiled = new Map<string, Curve>();
// A document may hold a few thousand spellings; compiled curves are small, so a few thousand are kept.
const KEEP = 4096;

function compile(ease: string): Curve {
  const spring = springOf(ease);
  if (spring) return (p, span) => springAt(spring, p, span);
  const b = wordOf(ease) ?? bezierText(ease);
  if (b) {
    const f = bezier(b[0], b[1], b[2], b[3]);
    return (p) => f(p);
  }
  const n = stepsOf(ease);
  if (n) return (p) => (!(p > 0) ? 0 : p >= 1 ? 1 : Math.floor(p * n) / n);
  const stretches = stretchesOf(ease);
  if (stretches) {
    const f = throughPoints(stretches);
    return (p) => f(p);
  }
  return straight;
}

/**
 * The curve an easing names, compiled once per spelling and kept in a map of at most 4,096 spellings (the oldest leaves first). Every curve gives
 * exactly 0 at p ≤ 0 and exactly 1 at p ≥ 1. `smooth` read alone, and anything that cannot be followed, is the
 * straight line.
 */
export function curveFor(ease: Ease): Curve {
  if (typeof ease !== 'string' || ease === 'linear' || ease === 'smooth') return straight;
  if (ease === 'hold') return held;
  const known = compiled.get(ease);
  if (known) return known;
  const curve = compile(ease);
  if (compiled.size >= KEEP) compiled.delete(compiled.keys().next().value!);
  compiled.set(ease, curve);
  return curve;
}

/** How far along at p of the time between two keys; `span` (the seconds between them) is read by a spring only. */
export function easeAt(ease: Ease, p: number, span?: number): number {
  return curveFor(ease)(p, span);
}
