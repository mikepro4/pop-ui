// Colour's arithmetic, in one place: reading a colour as text, writing it as hex, and moving it between sRGB, OKLab,
// OKLCH and HSV; what a screen shows (sRGB) and how a colour asked past it is brought in; WCAG's contrast. No DOM, no
// React and no directive: the same in a page, a worker and Node.
//
// An Rgba is not rounded: a colour worked out here keeps its exact place until toHex writes its 8 bits. OKLab's own
// arithmetic is the time model's (time/colour.ts), so a colour picked and a colour mixed can never disagree.
import { gammaOf, linearOf, linearOfLab, toLab } from '../time/colour.ts';
import { alphaOf, channelsIn, functionOf, hueDegrees, plainText, type Arg, type Arguments } from './css-text.ts';

/** Red, green and blue from 0 to 255, alpha from 0 to 1. */
export type Rgba = { r: number; g: number; b: number; a: number };
/** Lightness from 0 to 1, then the two opposing axes (green to red, blue to yellow). */
export type Oklab = readonly [l: number, a: number, b: number];
/** Lightness 0 to 1, chroma 0 and up, hue in degrees. */
export type Oklch = readonly [l: number, c: number, h: number];
/** Hue in degrees, strength and light from 0 to 1 (HSV). */
export type Hsv = readonly [h: number, s: number, v: number];

/** The most chroma asked for anywhere: CSS's 100%, past every colour an sRGB screen shows. */
export const CHROMA_MOST = 0.4;
/** How far past 0 or 1 a level still counts as shown: the noise of the way through OKLab and back. */
const NOISE = 1e-6;
/** Under this chroma a colour has no hue of its own (a grey's is the noise of the arithmetic). */
const GREY = 1e-5;
/** Halvings of the chroma as it is brought in: a 40 millionth of the most. */
const ROUNDS = 24;

const between = (n: number, low: number, high: number): number => Math.min(high, Math.max(low, n));
const turn = (degrees: number): number => ((degrees % 360) + 360) % 360;

// ------------------------------------------------------------------------------------------------ text in and out

/** A number of oklab() or oklch(): plain, or a percentage of `whole`; none is 0. NaN for any other unit. */
function amount(arg: Arg, whole: number): number {
  if (arg.unit === '%') return (arg.n * whole) / 100;
  if (arg.unit === 'none') return 0;
  return arg.unit === '' ? arg.n : Number.NaN;
}

/** oklab() and oklch(), which have the modern form only; past what a screen shows, brought in. */
function fromPerceptual(name: string, args: Arguments): Rgba | null {
  if (args.legacy) return null;
  const alpha = alphaOf(args);
  const [first, second, third] = args.three;
  const l = between(amount(first, 1), 0, 1);
  const c = amount(second, CHROMA_MOST);
  const last = name === 'oklch' ? hueDegrees(third) : amount(third, CHROMA_MOST);
  if (![alpha, l, c, last].every(Number.isFinite)) return null;
  return fromOklch(name === 'oklch' ? [l, Math.max(0, c), last] : polar([l, c, last]), alpha);
}

/** Hex of 3, 4, 6 or 8 digits (the # may be left out), rgb(), hsl(), oklab() and oklch() in either spelling; anything
 *  else null. */
export function parseColour(text: string): Rgba | null {
  const plain = plainText(text);
  if (plain === null) return null;
  const read = channelsIn(plain) ?? channelsIn(`#${plain}`);
  if (read) return { r: read[0], g: read[1], b: read[2], a: read[3] };
  const call = functionOf(plain);
  return call && (call.name === 'oklab' || call.name === 'oklch') ? fromPerceptual(call.name, call.args) : null;
}

const pair = (level: number): string => Math.round(between(level, 0, 255)).toString(16).padStart(2, '0');

/** #rrggbb in lower case, or #rrggbbaa when alpha is under 1. */
export function toHex(colour: Rgba): string {
  const alpha = pair(colour.a * 255);
  return `#${pair(colour.r)}${pair(colour.g)}${pair(colour.b)}${alpha === 'ff' ? '' : alpha}`;
}

// ------------------------------------------------------------------------------------------------ OKLab and OKLCH

export function toOklab(colour: Rgba): Oklab {
  return toLab(colour.r, colour.g, colour.b);
}

/** The levels (0 to 1, a little past either where a screen cannot show it) of a colour in OKLab. */
function levels(lab: Oklab): [number, number, number] {
  const light = [0, 0, 0];
  linearOfLab(lab[0], lab[1], lab[2], light);
  return [gammaOf(light[0]!), gammaOf(light[1]!), gammaOf(light[2]!)];
}

/** Each channel held to what a screen shows. (fromOklch brings the colour in by its chroma instead.) */
export function fromOklab(lab: Oklab, alpha = 1): Rgba {
  const [r, g, b] = levels(lab).map((level) => between(level, 0, 1) * 255) as [number, number, number];
  return { r, g, b, a: alpha };
}

const polar = ([l, a, b]: Oklab): Oklch => {
  const c = Math.hypot(a, b);
  return c < GREY ? [l, 0, 0] : [l, c, turn((Math.atan2(b, a) * 180) / Math.PI)];
};
const straight = ([l, c, h]: Oklch): Oklab => {
  const angle = (h * Math.PI) / 180;
  return [l, c * Math.cos(angle), c * Math.sin(angle)];
};

/** A grey's hue is 0. */
export function toOklch(colour: Rgba): Oklch {
  return polar(toOklab(colour));
}

/** Whether an sRGB screen shows it as it is. */
export function inGamut(lch: Oklch): boolean {
  return levels(straight(lch)).every((level) => level >= -NOISE && level <= 1 + NOISE);
}

/** The colour of the same lightness and hue with the most chroma a screen shows, when it shows less than asked. */
export function toGamut(lch: Oklch): Oklch {
  const [l, c, h] = lch;
  if (l <= 0 || l >= 1) return [between(l, 0, 1), 0, h];
  if (inGamut(lch)) return lch;
  let shown = 0;
  let past = c;
  for (let round = 0; round < ROUNDS; round += 1) {
    const half = (shown + past) / 2;
    if (inGamut([l, half, h])) shown = half;
    else past = half;
  }
  return [l, shown, h];
}

/** The most chroma a screen shows at a lightness and a hue. */
export function mostChroma(l: number, h: number): number {
  return toGamut([l, CHROMA_MOST, h])[1];
}

/** Brought inside what a screen shows first (toGamut). */
export function fromOklch(lch: Oklch, alpha = 1): Rgba {
  return fromOklab(straight(toGamut(lch)), alpha);
}

// ------------------------------------------------------------------------------------------------ HSV

/** A grey's hue is 0, and black's strength too. */
export function toHsv(colour: Rgba): Hsv {
  const { r, g, b } = colour;
  const top = Math.max(r, g, b);
  const spread = top - Math.min(r, g, b);
  if (top <= 0 || spread <= 0) return [0, 0, Math.max(0, top) / 255];
  // The round of hues in thirds, one round each primary: how far its two neighbours pull it off that primary.
  const [third, pull] = top === r ? [0, g - b] : top === g ? [120, b - r] : [240, r - g];
  return [turn(third + (60 * pull) / spread), spread / top, top / 255];
}

export function fromHsv(hsv: Hsv, alpha = 1): Rgba {
  const [h, s, v] = hsv;
  // A channel is whole within a sixth of the round of its own primary, gone past two sixths, and falls evenly between.
  const channel = (primary: number): number => {
    const away = Math.abs(turn(h - primary + 180) - 180) / 60;
    return v * (1 - s * between(away - 1, 0, 1)) * 255;
  };
  return { r: channel(0), g: channel(120), b: channel(240), a: alpha };
}

// ------------------------------------------------------------------------------------------------ contrast

const luminance = ({ r, g, b }: Rgba): number => 0.2126 * linearOf(r / 255) + 0.7152 * linearOf(g / 255) + 0.0722 * linearOf(b / 255);

/** WCAG contrast of two opaque colours, 1 to 21. */
export function contrast(a: Rgba, b: Rgba): number {
  const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}
