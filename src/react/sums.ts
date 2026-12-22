// Reading and writing the numbers of a value: what a person typed into a field (a number, a sum, a change to the
// number that is there, a share, a number with a unit), and how a value is kept inside its limits and written back.
// Pure functions: no React, no DOM, no eval. Used by useValue, and safe on a server.

/** What a field knows about itself when a typed text is worked out in it. */
export type TypedContext = {
  /** The number in the field now: what "+10", "*2" and "50%" change. */
  current: number;
  /** The field's own unit: "px", "s", "%", "°". */
  unit?: string | undefined;
  /** Typed units turned into the field's unit, beside the built-in ones: { ms: 0.001 } for a field of seconds. */
  units?: Readonly<Record<string, number>> | undefined;
  min?: number | undefined;
  max?: number | undefined;
};

// Units a person may type, grouped by what they measure, each with its size in the group's base. A typed unit is
// turned into the field's unit when both are in one group; anything else is not understood.
const MEASURES: Readonly<Record<string, { of: 'time' | 'angle' | 'length'; size: number }>> = {
  s: { of: 'time', size: 1 },
  ms: { of: 'time', size: 0.001 },
  '°': { of: 'angle', size: 1 },
  deg: { of: 'angle', size: 1 },
  rad: { of: 'angle', size: 180 / Math.PI },
  turn: { of: 'angle', size: 360 },
  px: { of: 'length', size: 1 },
};

/** How many of the field's units one typed unit is, or null when the two cannot be turned into each other. */
export function unitFactor(typed: string, field?: string, extra?: Readonly<Record<string, number>>): number | null {
  const own = extra?.[typed];
  if (own !== undefined) return Number.isFinite(own) ? own : null;
  if (field !== undefined && typed === field.toLowerCase()) return 1;
  const a = MEASURES[typed];
  const b = field === undefined ? undefined : MEASURES[field.toLowerCase()];
  if (!a || !b || a.of !== b.of) return null;
  return a.size / b.size;
}

type Mark = number | '+' | '-' | '*' | '/' | '(' | ')';
type Change = '+' | '--' | '*' | '/' | null;

const DIGITS = /(\d+(?:[.,]\d*)?|[.,]\d+)/y;
const UNIT = /\s*(%|°|[a-z]+)/iy;

// Turns the text into numbers and signs. A number's unit is turned into the field's unit here, so the sum that
// follows only ever sees plain numbers. Returns null on anything it does not understand.
function marksOf(text: string, context: TypedContext, change: Change): Mark[] | null {
  const marks: Mark[] = [];
  let at = 0;
  while (at < text.length) {
    const c = text[at]!;
    if (c === ' ' || c === '\t') {
      at += 1;
      continue;
    }
    if (c === '+' || c === '-' || c === '*' || c === '/' || c === '(' || c === ')') {
      marks.push(c);
      at += 1;
      continue;
    }
    if ((c === 'x' || c === 'X') && marks.length > 0) {
      // "1920 x 0.5": a lone x between two numbers is the times sign.
      marks.push('*');
      at += 1;
      continue;
    }
    DIGITS.lastIndex = at;
    const digits = DIGITS.exec(text);
    if (!digits) return null;
    at = DIGITS.lastIndex;
    let value = Number(digits[1]!.replace(',', '.'));
    UNIT.lastIndex = at;
    const unit = UNIT.exec(text);
    const word = unit?.[1]?.toLowerCase();
    if (unit && word !== undefined && word !== 'x') {
      at = UNIT.lastIndex;
      if (word === '%') value = shareOf(value, context, change);
      else {
        const factor = unitFactor(word, context.unit, context.units);
        if (factor === null) return null;
        value *= factor;
      }
    }
    marks.push(value);
  }
  return marks;
}

// What "n%" means: n itself in a field counted in percent; n hundredths in a field that runs from 0 to 1, or as a
// factor ("*50%"); otherwise a share of the number that is there ("50%" is half of it, "+10%" a tenth more).
function shareOf(n: number, context: TypedContext, change: Change): number {
  if (context.unit === '%') return n;
  if ((context.min === 0 && context.max === 1) || change === '*' || change === '/') return n / 100;
  return (n / 100) * context.current;
}

// A small recursive reading of + - * / and brackets over the marks, with unary signs. Depth is bounded so a text
// of a thousand brackets cannot exhaust the stack.
function sumOf(marks: readonly Mark[]): number | null {
  let i = 0;
  const DEEPEST = 32;
  const term = (depth: number): number => {
    if (depth > DEEPEST) return NaN;
    const mark = marks[i++];
    if (typeof mark === 'number') return mark;
    if (mark === '-') return -term(depth + 1);
    if (mark === '+') return term(depth + 1);
    if (mark === '(') {
      const inner = plus(depth + 1);
      return marks[i++] === ')' ? inner : NaN;
    }
    return NaN;
  };
  const times = (depth: number): number => {
    let left = term(depth);
    for (let sign = marks[i]; sign === '*' || sign === '/'; sign = marks[i]) {
      i += 1;
      const right = term(depth);
      left = sign === '*' ? left * right : left / right;
    }
    return left;
  };
  function plus(depth: number): number {
    let left = times(depth);
    for (let sign = marks[i]; sign === '+' || sign === '-'; sign = marks[i]) {
      i += 1;
      const right = times(depth);
      left = sign === '+' ? left + right : left - right;
    }
    return left;
  }
  if (marks.length === 0) return null;
  const result = plus(0);
  return i === marks.length && Number.isFinite(result) ? result : null;
}

/**
 * Works out what a person typed into a field of numbers, or null when it is not understood (nothing then changes).
 *
 * - A number: "12", "-3.5", ".5", "0,5" (a point or a comma).
 * - A sum: "100/4", "(1080-96)/2", "1920 x 0.5".
 * - A change to the number that is there, by its first sign: "+10", "*2", "/2", and "--10" to take ten away.
 *   A single minus is a number below zero, as in design tools: "-10" is minus ten.
 * - A share: "50%" is half of the number there; 50 in a field counted in percent; 0.5 in a field from 0 to 1.
 * - A unit, turned into the field's own: "500ms" in a field of seconds is 0.5, "90°" in a field of turns is 0.25.
 */
export function readTyped(text: string, context: TypedContext): number | null {
  const plain = text
    .trim()
    .replace(/\u2212/g, '-')
    .replace(/\u00d7/g, '*')
    .replace(/\u00f7/g, '/');
  if (plain === '') return null;
  let change: Change = null;
  let rest = plain;
  if (plain.startsWith('--')) change = '--';
  else if (plain[0] === '+' || plain[0] === '*' || plain[0] === '/') change = plain[0];
  if (change) rest = plain.slice(change.length);
  const marks = marksOf(rest, context, change);
  if (!marks) return null;
  const worked = sumOf(marks);
  if (worked === null) return null;
  const { current } = context;
  const value =
    change === '+' ? current + worked : change === '--' ? current - worked : change === '*' ? current * worked : change === '/' ? current / worked : worked;
  return Number.isFinite(value) ? value : null;
}

/** The digits after the point a step is written with: 1 has 0, 0.05 has 2, 1e-3 has 3. */
export function decimalsOf(step: number): number {
  if (!Number.isFinite(step) || step <= 0) return 0;
  const [digits = '', power = '0'] = String(step).toLowerCase().split('e');
  const after = digits.split('.')[1]?.length ?? 0;
  return Math.max(0, after - Number(power));
}

/** The decimals a value keeps by default: one more than its step, so a tenth of a step (⌥) is not rounded away. */
export function precisionOf(step: number): number {
  return Math.min(15, decimalsOf(step) + 1);
}

/** Rounds to a number of decimals without the dust of binary fractions, and never gives -0. */
export function roundTo(value: number, decimals: number): number {
  if (!Number.isFinite(value)) return value;
  const scale = 10 ** Math.max(0, Math.min(15, Math.floor(decimals)));
  const rounded = Math.round(Number((value * scale).toPrecision(15))) / scale;
  return rounded === 0 ? 0 : rounded;
}

/** A value rounded to its precision and held inside its limits; at a limit or past it, that limit exactly, however many
 *  decimals it has. A missing limit does not bound it. */
export function settleValue(value: number, limits: { min?: number | undefined; max?: number | undefined; precision: number }): number {
  const low = limits.min ?? -Infinity;
  const high = limits.max ?? Infinity;
  const rounded = value >= high || value <= low ? value : roundTo(value, limits.precision);
  return Math.min(high, Math.max(low, rounded));
}

/** The same on every key, scrub and drag: ⇧ moves ten steps at a time, ⌥ a tenth of one. ⇧ wins when both are held. */
export function stepFactor(keys: { shiftKey?: boolean; altKey?: boolean }): number {
  return keys.shiftKey ? 10 : keys.altKey ? 0.1 : 1;
}

const writers = new Map<string, Intl.NumberFormat>();

/**
 * A value written in a language's own figures (a point or a comma), with no grouping, so it can be typed back:
 * at least the step's decimals, at most the precision.
 */
export function writeValue(value: number, options: { locale?: string | undefined; decimals: number; precision: number }): string {
  const most = Math.max(0, Math.min(15, options.precision));
  const least = Math.max(0, Math.min(most, options.decimals));
  const locale = options.locale || 'en';
  const key = `${locale}|${least}|${most}`;
  let writer = writers.get(key);
  if (!writer) {
    try {
      writer = new Intl.NumberFormat(locale, { useGrouping: false, minimumFractionDigits: least, maximumFractionDigits: most });
    } catch {
      writer = new Intl.NumberFormat('en', { useGrouping: false, minimumFractionDigits: least, maximumFractionDigits: most });
    }
    writers.set(key, writer);
  }
  const shown = roundTo(value, most);
  return writer.format(shown === 0 ? 0 : shown);
}

/** How close to a mark of the scale a value may be and still stand on it: a thousandth of the distance between marks. */
const ON_MARK = 0.001;

/**
 * The value a press of minus (−1) or plus (+1) gives: a neighbouring mark of the dial's scale, whose marks stand every
 * `spacing` from `firstMark`. Counted in marks: the mark at or just under the value, and the one over it. A value on a
 * mark goes to the next mark either way; a value between two goes to the mark on the side asked for.
 */
export function nextMark(value: number, direction: 1 | -1, spacing: number, firstMark = 0): number {
  if (!(spacing > 0)) return value;
  const inMarks = (value - firstMark) / spacing;
  const under = Math.floor(inMarks + ON_MARK);
  const standsOnIt = inMarks - under <= ON_MARK;
  const mark = direction > 0 ? under + 1 : standsOnIt ? under - 1 : under;
  return firstMark + mark * spacing;
}

/**
 * A value brought into one round of a scale that closes on itself (degrees): a value already between `low` and `high`
 * (both ends included) is left as it is, any other goes round by whole rounds until it is. Past 180 in −180 to 180
 * comes −180; 370 in 0 to 360 is 10.
 */
export function goRound(value: number, low: number, high: number): number {
  const round = high - low;
  if (!Number.isFinite(value) || !(round > 0) || (value >= low && value <= high)) return value;
  return value - Math.floor((value - low) / round) * round;
}

/** A sum or a difference of values without the dust of binary fractions (0.3 − 0.1 is 0.2), and nothing else rounded:
 *  for a limit worked out from another number, which must be exactly where that number leaves it. */
export function tidy(value: number): number {
  return roundTo(value, 12);
}
