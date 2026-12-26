// A colour as the picker reads it: one colour and its places on the field, the strips, the numbers and the dials. Every
// place is a place of that very colour (its hex is the one written), worked out from it; but where the colour alone does
// not say (a grey has every hue, black every strength), the place it was reached from is kept, so that a strip or a dial
// stays where it was put. No DOM and no React.
import { fromHsv, fromOklch, mostChroma, parseColour, toGamut, toHex, toHsv, toOklch, type Hsv, type Oklch } from '../colour/colour.ts';

export type Reading = {
  /** What is written: #rrggbb, or #rrggbbaa. */
  hex: string;
  a: number;
  /** On the field and the hue strip. */
  hsv: Hsv;
  /** In the numbers. */
  lch: Oklch;
  /** On the Strength dial: the share of the most chroma there is at this lightness and hue. */
  share: number;
};

const BLACK: Reading = { hex: '#000000', a: 1, hsv: [0, 0, 0], lch: [0, 0, 0], share: 0 };

const shareOf = ([l, c, h]: Oklch, was: number): number => {
  const most = mostChroma(l, h);
  return most > 0 ? Math.min(1, c / most) : was;
};
const heldHsv = (hex: string, was: Reading): Hsv => {
  const [h, s, v] = toHsv(parseColour(hex)!);
  return v === 0 ? [was.hsv[0], was.hsv[1], 0] : s === 0 ? [was.hsv[0], 0, v] : [h, s, v];
};
const heldLch = (hex: string, was: Reading): Oklch => {
  const [l, c, h] = toOklch(parseColour(hex)!);
  return c === 0 ? [l, 0, was.lch[2]] : [l, c, h];
};

/** A colour given as text; null when it is not one. */
export function readingIn(text: string): Reading | null {
  const read = parseColour(text);
  if (!read) return null;
  const hex = toHex(read);
  const lch = heldLch(hex, BLACK);
  return { hex, a: read.a, hsv: heldHsv(hex, BLACK), lch, share: shareOf(lch, 0) };
}

/** A code that was typed: a # left standing before it, of the code that was there, is not its own ("##1d2a26",
 *  "#rgb(29 42 38)"). */
export const readingTyped = (text: string): Reading | null => readingIn(text.replace(/^\s*#(?=[\s#]|[a-z]+\()/i, ''));

/** The reading of a colour given: the one kept while it is that same colour, else a new one (black for a text that is
 *  not a colour). */
export function readingOf(text: string, kept: Reading | null): Reading {
  const read = readingIn(text) ?? BLACK;
  return kept && kept.hex === read.hex ? kept : read;
}

export function atHsv(hsv: Hsv, a: number, was: Reading): Reading {
  const hex = toHex(fromHsv(hsv, a));
  const lch = heldLch(hex, was);
  return { hex, a, hsv, lch, share: shareOf(lch, was.share) };
}

/** At a place of the numbers, brought in to what a screen shows; `brought` says whether it had to be. */
export function atLch(asked: Oklch, a: number, was: Reading): { reading: Reading; brought: boolean } {
  const lch = toGamut(asked);
  const hex = toHex(fromOklch(lch, a));
  return { reading: { hex, a, hsv: heldHsv(hex, was), lch, share: shareOf(lch, was.share) }, brought: asked[1] - lch[1] > 0.0005 };
}

/** At a place of the dials: hue, share of the most chroma, lightness. Every one is a colour a screen shows. */
export function atShare(hue: number, share: number, light: number, a: number, was: Reading): Reading {
  const lch: Oklch = [light, share * mostChroma(light, hue), hue];
  const hex = toHex(fromOklch(lch, a));
  return { hex, a, hsv: heldHsv(hex, was), lch, share };
}

export function atOpacity(a: number, was: Reading): Reading {
  return { ...was, a, hex: toHex({ ...parseColour(was.hex)!, a }) };
}

/** Places along a dial's scale painted exactly; between two of them the paint is mixed. */
export const PAINTED = 32;

/** The colours a dial's scale leads to, from its start to its end, as a CSS paint. */
export function scaleOf(which: 'hue' | 'strength' | 'light', at: Reading): string {
  const [l, , h] = at.lch;
  const stops = Array.from({ length: PAINTED + 1 }, (_, i) => {
    const p = i / PAINTED;
    const there = which === 'hue' ? atShare(p * 360, at.share, l, 1, at) : which === 'strength' ? atShare(h, p, l, 1, at) : atShare(h, at.share, p, 1, at);
    return there.hex;
  });
  return `linear-gradient(to right, ${stops.join(', ')})`;
}
