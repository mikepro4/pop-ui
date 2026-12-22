// The text of a CSS colour read by arithmetic alone, so that the same text is the same colour in a page, a worker and
// Node: #hex, rgb() and hsl() to 8-bit channels as a browser rounds them, and the arguments of any other function for
// whoever knows what to make of them (colour.ts: oklab() and oklch()). No DOM, no React and no directive. The lights
// (lights/field.ts) and the colour parts read with it.

/** Red, green and blue from 0 to 255 in whole numbers, and the alpha from 0 to 1. */
export type Channels = [r: number, g: number, b: number, a: number];

/** Past this many characters a text is not looked at: every form read here is far shorter. */
const LONGEST = 160;

const isHex = (text: string): boolean => {
  for (let i = 0; i < text.length; i += 1) {
    const c = text.charCodeAt(i);
    if (!((c >= 48 && c <= 57) || (c >= 97 && c <= 102))) return false;
  }
  return text.length > 0;
};

/** The digits after #: three or four of one digit a channel, six or eight of two (the last the alpha). */
function fromHexDigits(digits: string): Channels | null {
  if (!isHex(digits)) return null;
  if (digits.length === 3 || digits.length === 4) {
    const one = (i: number): number => parseInt(digits.charAt(i), 16) * 17;
    return [one(0), one(1), one(2), digits.length === 4 ? one(3) / 255 : 1];
  }
  if (digits.length === 6 || digits.length === 8) {
    const two = (i: number): number => parseInt(digits.substring(i, i + 2), 16);
    return [two(0), two(2), two(4), digits.length === 8 ? two(6) / 255 : 1];
  }
  return null;
}

/** One argument of rgb() or hsl(): its number and its unit ("" a plain number, "%", an angle's), or the word none. */
export type Arg = { n: number; unit: string };
/** What stands between a function's brackets: its three arguments and its alpha, in either of CSS's two forms. */
export type Arguments = { three: [Arg, Arg, Arg]; alpha: Arg | null; legacy: boolean };
/** A token of an argument list: an argument, a comma or a slash. */
type Token = Arg | ',' | '/';

const NUMBER = /[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/y;
const LETTERS = /[a-z%]*/y;
const isBlank = (c: string): boolean => c === ' ' || c === '\t' || c === '\n' || c === '\r' || c === '\f';

/** The list between the brackets as tokens, read once from the left; null at anything that is not one. */
function tokensOf(list: string): Token[] | null {
  const out: Token[] = [];
  let i = 0;
  while (i < list.length) {
    const c = list.charAt(i);
    if (isBlank(c)) {
      i += 1;
    } else if (c === ',' || c === '/') {
      out.push(c);
      i += 1;
    } else {
      if (list.startsWith('none', i)) {
        out.push({ n: 0, unit: 'none' });
        i += 4;
      } else {
        NUMBER.lastIndex = i;
        const number = NUMBER.exec(list);
        if (!number) return null;
        LETTERS.lastIndex = NUMBER.lastIndex;
        const unit = LETTERS.exec(list)![0];
        out.push({ n: Number(number[0]), unit });
        i = LETTERS.lastIndex;
      }
      // An argument ends at a blank, a comma, a slash or the end.
      const next = list.charAt(i);
      if (next !== '' && !isBlank(next) && next !== ',' && next !== '/') return null;
    }
  }
  return out;
}

/**
 * The three arguments and the alpha, in either of CSS's two forms: the legacy one, every argument after a comma and
 * the alpha the fourth (`rgb(255, 0, 0, 0.5)`), without `none`; or the modern one, the three apart by blanks and the
 * alpha after a slash (`rgb(255 0 0 / 50%)`). Null for any other shape.
 */
function argumentsOf(list: string): Arguments | null {
  const tokens = tokensOf(list);
  if (!tokens) return null;
  const isArg = (t: Token | undefined): t is Arg => typeof t === 'object';
  if (tokens.includes(',')) {
    // a , b , c [, d]
    if (tokens.length !== 5 && tokens.length !== 7) return null;
    for (let k = 0; k < tokens.length; k += 1) if (k % 2 === 0 ? !isArg(tokens[k]) || (tokens[k] as Arg).unit === 'none' : tokens[k] !== ',') return null;
    const [a, , b, , c, , d] = tokens as Arg[];
    return { three: [a!, b!, c!], alpha: d ?? null, legacy: true };
  }
  // a b c [/ d]
  const [a, b, c, slash, d] = tokens;
  if (!isArg(a) || !isArg(b) || !isArg(c)) return null;
  if (tokens.length === 3) return { three: [a, b, c], alpha: null, legacy: false };
  if (tokens.length === 5 && slash === '/' && isArg(d)) return { three: [a, b, c], alpha: d, legacy: false };
  return null;
}

const clampByte = (n: number): number => Math.round(Math.min(255, Math.max(0, n)));

/** A channel of rgb(): a number of 0 to 255, or a percentage of 255; none is 0. NaN for any other unit. */
function rgbChannel(arg: Arg): number {
  if (arg.unit === '') return arg.n;
  if (arg.unit === '%') return (arg.n * 255) / 100;
  if (arg.unit === 'none') return 0;
  return Number.NaN;
}

/** A hue, in degrees: a plain number is degrees; deg, grad, rad and turn are read; none is 0. */
export function hueDegrees(arg: Arg): number {
  switch (arg.unit) {
    case '':
    case 'deg':
      return arg.n;
    case 'grad':
      return arg.n * 0.9;
    case 'rad':
      return (arg.n * 180) / Math.PI;
    case 'turn':
      return arg.n * 360;
    case 'none':
      return 0;
    default:
      return Number.NaN;
  }
}

/** Saturation or lightness of hsl(), as 0 to 1: a percentage (or, in the modern form, a plain number of 0 to 100). */
function hslShare(arg: Arg, legacy: boolean): number {
  if (arg.unit === '%' || (!legacy && arg.unit === '')) return Math.min(1, Math.max(0, arg.n / 100));
  if (!legacy && arg.unit === 'none') return 0;
  return Number.NaN;
}

/** The alpha: a number of 0 to 1 or a percentage, held to 0 to 1; none is 0 (the modern form's); left out, 1. NaN when
 *  it is not one. */
export function alphaOf({ alpha: arg, legacy }: Arguments): number {
  if (arg === null) return 1;
  if (arg.unit === 'none') return legacy ? Number.NaN : 0;
  if (arg.unit !== '' && arg.unit !== '%') return Number.NaN;
  return Math.min(1, Math.max(0, arg.unit === '%' ? arg.n / 100 : arg.n));
}

function fromRgb(read: Arguments): Channels | null {
  const alpha = alphaOf(read);
  if (Number.isNaN(alpha)) return null;
  // The legacy form takes three numbers or three percentages, never a mix.
  if (read.legacy && !read.three.every((arg) => arg.unit === read.three[0].unit)) return null;
  const bytes = read.three.map(rgbChannel);
  if (bytes.some(Number.isNaN)) return null;
  return [clampByte(bytes[0]!), clampByte(bytes[1]!), clampByte(bytes[2]!), alpha];
}

const single = Math.fround;

/**
 * Hue, saturation and lightness to 8-bit channels by CSS Color 4's conversion, worked in single precision as a
 * browser works it: a level that comes to half a step (161.5) then falls the way the browser's does, so what
 * is read is the very colour a page shows for the same text. Each channel is lightness moved by up to `reach`, toward or
 * away by where the hue stands from that channel's place on the wheel (red 0, green 8, blue 4, in twelfths).
 */
function hslBytes(degrees: number, saturation: number, lightness: number): [number, number, number] {
  const hue = single(((degrees % 360) + 360) % 360);
  const s = single(saturation);
  const l = single(lightness);
  const reach = single(s * Math.min(l, single(1 - l)));
  const channel = (place: number): number => {
    const k = single(single(place + single(hue / 30)) % 12);
    const tilt = Math.max(-1, Math.min(single(k - 3), single(9 - k), 1));
    return clampByte(single(single(l - single(reach * tilt)) * 255));
  };
  return [channel(0), channel(8), channel(4)];
}

function fromHsl(read: Arguments): Channels | null {
  const alpha = alphaOf(read);
  if (Number.isNaN(alpha)) return null;
  const [h, s, l] = read.three;
  const degrees = hueDegrees(h);
  const saturation = hslShare(s, read.legacy);
  const lightness = hslShare(l, read.legacy);
  if (!Number.isFinite(degrees) || Number.isNaN(saturation) || Number.isNaN(lightness)) return null;
  return [...hslBytes(degrees, saturation, lightness), alpha];
}

/** A colour's text as this module takes it: trimmed, in lower case; null for an empty or an endless one. */
export function plainText(text: unknown): string | null {
  if (typeof text !== 'string') return null;
  const trimmed = text.trim();
  return trimmed.length === 0 || trimmed.length > LONGEST ? null : trimmed.toLowerCase();
}

/** `name(…)` as its name and its arguments; null when it is not a function of three and an alpha. */
export function functionOf(text: string): { name: string; args: Arguments } | null {
  const open = text.indexOf('(');
  if (open <= 0 || text.charAt(text.length - 1) !== ')') return null;
  const args = argumentsOf(text.slice(open + 1, -1));
  return args && { name: text.slice(0, open), args };
}

/** Reads #rgb, #rgba, #rrggbb, #rrggbbaa, rgb(), rgba(), hsl() and hsla() from a plain text; null for anything else. */
export function channelsIn(text: string): Channels | null {
  if (text.charAt(0) === '#') return fromHexDigits(text.slice(1));
  const call = functionOf(text);
  if (call?.name === 'rgb' || call?.name === 'rgba') return fromRgb(call.args);
  if (call?.name === 'hsl' || call?.name === 'hsla') return fromHsl(call.args);
  return null;
}
