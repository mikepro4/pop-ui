// What is worked out from a look: whether its words can be read, and the step of light or shade its states take. The
// surface is taken as every colour it can be under the words, not as an average: a gradient passes through colours that
// none of its stops are, and grey words on white to black meet their own grey on the way.
import { contrast, fromOklab, parseColour, toOklab, type Rgba } from '../colour/colour.ts';
import type { Look, LookColour, LookPaint, LookStop } from './look.ts';

export type Readable = {
  /** The words' contrast with the worst colour under them, 1 to 21. */
  words: number;
  icon: number | null;
  /** 24 px, or 18.66 px at 700: 3 : 1 is enough. */
  large: boolean;
  /** The words at 4.5 : 1 (3 when large) and the icon at 3 : 1. */
  passes: boolean;
};

const NOTHING: Rgba = { r: 0, g: 0, b: 0, a: 0 };
const BLACK: Rgba = { r: 0, g: 0, b: 0, a: 1 };
const WHITE: Rgba = { r: 255, g: 255, b: 255, a: 1 };
const read = (colour: string): Rgba => parseColour(colour) ?? NOTHING;
const faded = (colour: Rgba, opacity: number): Rgba => ({ ...colour, a: colour.a * opacity });
const over = (top: Rgba, under: Rgba): Rgba => ({
  r: top.r * top.a + under.r * (1 - top.a),
  g: top.g * top.a + under.g * (1 - top.a),
  b: top.b * top.a + under.b * (1 - top.a),
  a: 1,
});
/** How light, by the measure contrast itself takes. */
const lightness = (colour: Rgba): number => contrast(colour, BLACK);

/** Between two stops as a browser draws them `in oklab`: each weighed by its opacity. */
function mix(from: Rgba, to: Rgba, t: number): Rgba {
  const a = from.a + (to.a - from.a) * t;
  if (a <= 0) return NOTHING;
  const [x, y] = [toOklab(from), toOklab(to)];
  const [p, q] = [(from.a * (1 - t)) / a, (to.a * t) / a];
  return fromOklab([x[0] * p + y[0] * q, x[1] * p + y[1] * q, x[2] * p + y[2] * q], a);
}

/** So many colours of a gradient, evenly from 0 to 1, as the plate's CSS draws it: given to Stops as its `sample`, the
 *  bar shows what the plate will. */
export function sampleLook(stops: readonly LookStop[], count: number): string[] {
  const known = stops.map(([at, colour]) => [at, read(colour)] as const);
  return Array.from({ length: count }, (_, i) => {
    const at = count > 1 ? i / (count - 1) : 0;
    const next = known.findIndex(([place]) => place >= at);
    const [b, to] = known[next < 0 ? known.length - 1 : next] ?? [0, NOTHING];
    const [a, from] = known[Math.max(0, next - 1)] ?? [0, NOTHING];
    const c = next <= 0 || b <= a ? to : mix(from, to, (at - a) / (b - a));
    return `rgb(${c.r} ${c.g} ${c.b} / ${c.a})`;
  });
}

const STEPS = 16;
/** Every colour a paint runs through. */
function colours(paint: LookPaint): Rgba[] {
  if (paint.kind === 'solid') return [read(paint.colour)];
  const list = paint.stops.map(([, colour]) => read(colour));
  return list.flatMap((to, i) => (i === 0 ? [to] : Array.from({ length: STEPS }, (_, n) => mix(list[i - 1]!, to, (n + 1) / STEPS))));
}

const KEPT = 24;
/** Enough of them to stand for all: the darkest, the lightest and a spread between. */
function spread(list: readonly Rgba[]): Rgba[] {
  if (list.length <= KEPT) return [...list];
  const sorted = list.map((colour) => [lightness(colour), colour] as const).sort((a, b) => a[0] - b[0]);
  return Array.from({ length: KEPT }, (_, i) => sorted[Math.round((i * (sorted.length - 1)) / (KEPT - 1))]![1]);
}

/** What the glass makes of a plain ground. */
function throughGlass(ground: Rgba, glass: Look['glass']): Rgba {
  if (!glass) return ground;
  const { saturate: s, brightness } = glass;
  const grey = 0.213 * ground.r + 0.715 * ground.g + 0.072 * ground.b;
  const channel = (level: number): number => Math.min(255, Math.min(255, Math.max(0, grey + (level - grey) * s)) * brightness);
  return { r: channel(ground.r), g: channel(ground.g), b: channel(ground.b), a: 1 };
}

/** Every colour the plate can be under its words, laid over the ground. */
function surface(look: Look, ground: LookColour): Rgba[] {
  let under = [throughGlass(over(read(ground), WHITE), look.glass)];
  const lay = (layer: readonly Rgba[]): void => void (under = spread(layer.flatMap((top) => (top.a >= 1 ? [top] : under.map((below) => over(top, below))))));
  for (const fill of [...look.fills].reverse()) lay(colours(fill.paint).map((colour) => faded(colour, fill.opacity)));
  if (look.light.top > 0) lay([NOTHING, faded(WHITE, look.light.top)]);
  // The specks at their strongest: the noise seldom goes past half of its range either way.
  // A shadow inside the edge counts where it comes in as far as the words do.
  for (const { kind, x, y, blur, spread: grown, colour, opacity } of look.shadows) {
    if (kind === 'inner' && (Math.abs(y) + blur + grown > look.shape.padY || Math.abs(x) + blur + grown > look.shape.padX)) lay([NOTHING, faded(read(colour), opacity)]);
  }
  return under;
}

const worst = (ink: LookColour, under: readonly Rgba[]): number => Math.min(...under.map((below) => contrast(over(read(ink), below), below)));
const isLarge = ({ size, weight }: Look['words']): boolean => size >= 24 || (size >= 18.66 && weight >= 700);

/** The words and the icon against the worst colour that can lie under them, over the ground. A picture under glass is not
 *  known here: give the colour of its worst part. */
export function readable(look: Look, ground: LookColour): Readable {
  const under = surface(look, ground);
  const words = worst(look.words.colour, under);
  const icon = look.icon ? worst(look.icon.colour, under) : null;
  const large = isLarge(look.words);
  return { words, icon, large, passes: words >= (large ? 3 : 4.5) && (icon === null || icon >= 3) };
}

/** Shade is seen sooner than light. */
const SHADE = 0.75;
/** A press: the furthest step there is. Which way a look goes is decided by it, so its hover and its press go one way. */
export const PRESS = [0.14, 1.25] as const;
export const HOVER = [0.08, 1.12] as const;

/**
 * What a state lays over the fills: light on a dark plate, shade on a light one, as #rrggbbaa. At least `least` of light
 * (three quarters of that of shade), and more, up to two and a half times, until it stands `ratio` : 1 from the plate.
 * Where a press would leave the words harder to read than they must be and the other way would not, it goes the other way.
 */
export function stepOf(look: Look, ground: LookColour, least: number, ratio: number): string {
  const under = surface(look, ground);
  const sorted = [...under].sort((a, b) => lightness(a) - lightness(b));
  const middle = sorted[sorted.length >> 1]!;
  const need = Math.min(isLarge(look.words) ? 3 : 4.5, worst(look.words.colour, under));
  const step = (tone: Rgba, [slight, enough]: readonly [number, number]): Rgba => {
    const from = tone === WHITE ? slight : slight * SHADE;
    let a = from;
    while (a < from * 2.5 && contrast(over(faded(tone, a), middle), middle) < enough) a += 0.005;
    return faded(tone, Math.min(1, from * 2.5, a));
  };
  const reads = (tone: Rgba): boolean => worst(look.words.colour, under.map((below) => over(step(tone, PRESS), below))) >= need;
  // Under this white stands further from it than black does.
  const own = lightness(middle) < 4.6 ? WHITE : BLACK;
  const other = own === WHITE ? BLACK : WHITE;
  const { r, a } = step(!reads(own) && reads(other) ? other : own, [least, ratio]);
  return `${r ? '#ffffff' : '#000000'}${Math.round(a * 255).toString(16).padStart(2, '0')}`;
}
