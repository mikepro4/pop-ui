// Two colours mixed in OKLab, a perceptual space where a straight path between colours also looks even to the eye,
// so a blend of two vivid colours stays vivid through the middle instead of dipping to grey.
// The matrices are Björn Ottosson's (2020), from linear sRGB.

const COLOUR = /^#([0-9a-fA-F]{6})([0-9a-fA-F]{2})?$/;

type Lab = [number, number, number];

/** A colour in OKLab: lightness, then the two opposing axes (green to red, blue to yellow). */
export type Oklab = Lab;

/** An sRGB level of 0 to 1 as light (linear). */
export const linearOf = (c: number): number => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
/** Light (linear) as an sRGB level; a little under 0 or over 1 where a screen cannot show it. */
export const gammaOf = (c: number): number => (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(Math.max(0, c), 1 / 2.4) - 0.055);

/** 8-bit sRGB channels to OKLab. */
export function toLab(r8: number, g8: number, b8: number): Lab {
  const r = linearOf(r8 / 255);
  const g = linearOf(g8 / 255);
  const b = linearOf(b8 / 255);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

/**
 * OKLab to linear sRGB (not yet brought within what a screen shows), written into `out` from `at`: for a renderer that
 * turns many colours at once and does the gamma its own faster way.
 */
export function linearOfLab(L: number, A: number, B: number, out: { [i: number]: number }, at = 0): void {
  const l = Math.pow(L + 0.3963377774 * A + 0.2158037573 * B, 3);
  const m = Math.pow(L - 0.1055613458 * A - 0.0638541728 * B, 3);
  const s = Math.pow(L - 0.0894841775 * A - 1.291485548 * B, 3);
  out[at] = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  out[at + 1] = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  out[at + 2] = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s;
}

/** A linear sRGB channel to its 8-bit value, brought within what a screen shows. */
export const byteOfLinear = (c: number): number => Math.round(gammaOf(Math.min(1, Math.max(0, c))) * 255);

/** OKLab back to 8-bit sRGB channels, each brought within what a screen shows. */
function fromLab([L, A, B]: Lab): [number, number, number] {
  const rgb: number[] = [0, 0, 0];
  linearOfLab(L, A, B, rgb);
  return rgb.map(byteOfLinear) as [number, number, number];
}

const hex2 = (n: number): string => n.toString(16).padStart(2, '0');

/**
 * Two colours (#rrggbb or #rrggbbaa) mixed in OKLab at p from 0 to 1: a at p ≤ 0, b at p ≥ 1, exactly as written.
 * Alpha, where either has one, is mixed straight. Text that is not such a colour gives the other colour.
 */
export function mixColour(a: string, b: string, p: number): string {
  const ma = COLOUR.exec(a);
  const mb = COLOUR.exec(b);
  if (!(p > 0) || !mb) return a;
  if (p >= 1 || !ma) return b;
  const va = parseInt(ma[1]!, 16);
  const vb = parseInt(mb[1]!, 16);
  const la = toLab(va >> 16, (va >> 8) & 255, va & 255);
  const lb = toLab(vb >> 16, (vb >> 8) & 255, vb & 255);
  const mixed = fromLab([la[0] + (lb[0] - la[0]) * p, la[1] + (lb[1] - la[1]) * p, la[2] + (lb[2] - la[2]) * p]);
  let out = `#${mixed.map(hex2).join('')}`;
  if (ma[2] !== undefined || mb[2] !== undefined) {
    const aa = ma[2] !== undefined ? parseInt(ma[2], 16) : 255;
    const ab = mb[2] !== undefined ? parseInt(mb[2], 16) : 255;
    out += hex2(Math.round(aa + (ab - aa) * p));
  }
  return out;
}
