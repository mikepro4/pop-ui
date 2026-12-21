// Colour arithmetic for the tests of the styles: enough CSS colour to work out what a token draws, and WCAG 2's
// contrast between two colours. No dependency.
//
// Understood: #rgb, #rrggbb, #rrggbbaa, rgb()/rgba() in either syntax, the keywords transparent, white and black,
// and color-mix() in srgb or oklab between two of those (the interpolation CSS Color 5 gives: premultiplied by
// alpha, the percentages normalised). Alphas are composited the way a browser paints them, in sRGB.

/** A colour in sRGB, each channel 0 to 1, with its alpha. */
export type Rgba = { r: number; g: number; b: number; a: number };

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

function hex(text: string): Rgba {
  const h = text.slice(1);
  const full = h.length <= 4 ? [...h].map((c) => c + c).join('') : h;
  const at = (i: number) => parseInt(full.slice(i, i + 2), 16) / 255;
  return { r: at(0), g: at(2), b: at(4), a: full.length === 8 ? at(6) : 1 };
}

/** Splits at commas or spaces that stand outside parentheses. */
function parts(text: string, by: ',' | ' '): string[] {
  const out: string[] = [];
  let depth = 0;
  let now = '';
  for (const c of text) {
    if (c === '(') depth++;
    if (c === ')') depth--;
    if (depth === 0 && (by === ',' ? c === ',' : /\s/.test(c))) {
      if (now.trim()) out.push(now.trim());
      now = '';
    } else now += c;
  }
  if (now.trim()) out.push(now.trim());
  return out;
}

function channel(text: string, scale: number): number {
  return text.endsWith('%') ? parseFloat(text) / 100 : parseFloat(text) / scale;
}

/** The inside of the outermost parentheses of `name(...)`. */
function inside(text: string, name: string): string | null {
  const t = text.trim();
  if (!t.toLowerCase().startsWith(name + '(') || !t.endsWith(')')) return null;
  return t.slice(name.length + 1, -1);
}

/** Reads one CSS colour, already free of var() and calc(). Throws on anything it does not understand. */
export function parseColour(text: string): Rgba {
  const t = text.trim();
  if (t === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };
  if (t === 'white') return { r: 1, g: 1, b: 1, a: 1 };
  if (t === 'black') return { r: 0, g: 0, b: 0, a: 1 };
  if (/^#[0-9a-f]{3,8}$/i.test(t)) return hex(t);
  const rgb = inside(t, 'rgb') ?? inside(t, 'rgba');
  if (rgb !== null) {
    let values: string[];
    let alpha = '1';
    if (rgb.includes(',')) {
      values = parts(rgb, ',');
      if (values.length === 4) alpha = values.pop() ?? '1';
    } else {
      const [colour = '', a] = rgb.split('/');
      values = parts(colour, ' ');
      if (a !== undefined) alpha = a.trim();
    }
    const [r = '0', g = '0', b = '0'] = values;
    return { r: channel(r, 255), g: channel(g, 255), b: channel(b, 255), a: channel(alpha, 1) };
  }
  const mix = inside(t, 'color-mix');
  if (mix !== null) return colourMix(mix);
  throw new Error(`not a colour this reader knows: ${text}`);
}

function colourMix(args: string): Rgba {
  const [space = '', left = '', right = ''] = parts(args, ',');
  const how = space.replace(/^in\s+/, '').trim();
  const withShare = (s: string): [string, number | null] => {
    const m = /^(.*?)\s+([\d.]+)%$/.exec(s.trim());
    return m ? [m[1] ?? '', Number(m[2]) / 100] : [s.trim(), null];
  };
  const [c1, p1raw] = withShare(left);
  const [c2, p2raw] = withShare(right);
  let p1 = p1raw ?? (p2raw === null ? 0.5 : 1 - p2raw);
  let p2 = p2raw ?? 1 - p1;
  const sum = p1 + p2;
  const alphaScale = Math.min(1, sum);
  p1 /= sum;
  p2 /= sum;
  const a = parseColour(c1);
  const b = parseColour(c2);
  if (how === 'srgb') return mixPremultiplied(a, b, p1, p2, alphaScale, (c) => [c.r, c.g, c.b], ([r, g, bb]) => ({ r, g, b: bb }));
  if (how === 'oklab') return mixPremultiplied(a, b, p1, p2, alphaScale, toOklab, fromOklab);
  throw new Error(`color-mix in ${how} is not read here`);
}

type Triple = [number, number, number];

function mixPremultiplied(
  a: Rgba,
  b: Rgba,
  p1: number,
  p2: number,
  alphaScale: number,
  into: (c: Rgba) => Triple,
  back: (t: Triple) => Omit<Rgba, 'a'>,
): Rgba {
  const alpha = a.a * p1 + b.a * p2;
  if (alpha === 0) return { r: 0, g: 0, b: 0, a: 0 };
  // Each side's channels are weighed by its alpha, so a transparent side adds nothing but its share of alpha.
  const ta = into(a);
  const tb = into(b);
  const ch = (i: 0 | 1 | 2) => (ta[i] * a.a * p1 + tb[i] * b.a * p2) / alpha;
  const out = back([ch(0), ch(1), ch(2)]);
  return { r: clamp01(out.r), g: clamp01(out.g), b: clamp01(out.b), a: alpha * alphaScale };
}

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toGamma = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

/** sRGB to OKLab (Björn Ottosson's published matrices). */
export function toOklab(c: Rgba): Triple {
  const r = toLinear(c.r);
  const g = toLinear(c.g);
  const b = toLinear(c.b);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

export function fromOklab([L, A, B]: Triple): Omit<Rgba, 'a'> {
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  return {
    r: toGamma(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    g: toGamma(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    b: toGamma(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  };
}

/** `top` painted over `under`; the result is as opaque as `under`. */
export function over(top: Rgba, under: Rgba): Rgba {
  const a = top.a + under.a * (1 - top.a);
  if (a === 0) return { r: 0, g: 0, b: 0, a: 0 };
  const ch = (t: number, u: number) => (t * top.a + u * under.a * (1 - top.a)) / a;
  return { r: ch(top.r, under.r), g: ch(top.g, under.g), b: ch(top.b, under.b), a };
}

/** WCAG 2's relative luminance of an opaque colour. */
export function luminance(c: Rgba): number {
  return 0.2126 * toLinear(c.r) + 0.7152 * toLinear(c.g) + 0.0722 * toLinear(c.b);
}

/** WCAG 2's contrast ratio of `ink` (composited over `ground`) against `ground`, which must be opaque. */
export function contrast(ink: Rgba, ground: Rgba): number {
  if (ground.a < 1) throw new Error('a contrast is measured on an opaque ground');
  const a = luminance(over(ink, ground));
  const b = luminance(ground);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

export function toHex(c: Rgba): string {
  const h = (x: number) => Math.round(clamp01(x) * 255).toString(16).padStart(2, '0');
  return `#${h(c.r)}${h(c.g)}${h(c.b)}${c.a < 1 ? h(c.a) : ''}`;
}
