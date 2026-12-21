// The lights' one geometry and their field, free of React: where the arrangement lands on the frame and back, how
// strong the lights are at a place, the outline where a light has fallen to one radius, and the drawing of the whole
// into the pixels of a 2D canvas. PlainLights draws with it; Lights places its handles, outlines and ticks with it, so
// the picture and the control can never disagree.
//
// A light is a soft ellipse. In its own turned axes (u along its length, v across), a place lies
//
//     q = u² / rx² + v² / ry²,   u taken less (bend + sBend × v) × v²   (a bend curves the light along v)
//
// radii away, and the light gives strength × exp(−½ × q^(edge ÷ 2)) there. At one radius (q = 1) that is
// exp(−½) ≈ 0.61 of its strength at every edge, so the outline the control draws at one radius is where every light
// has fallen to the same share. Edge 2 is a plain Gaussian; higher edges keep the middle flat and fall off later.
// The field is the sum over the lights that are on. A sequence reads it, held to 0 to 1, as a place along a row of
// colours mixed in OKLab; paint mixes each light's own colour, in OKLab, by its share of the field, over the ground.
import { byteOfLinear, linearOfLab, mixColour, toLab } from '../time/colour.ts';
import { colourByName } from './colour-names.ts';

// No React and no directive: this module runs on a server, in a worker and in Node.

/** A soft light: its middle, two radii and a turn in the arrangement's units, a strength (below 0 a shadow), two bends. */
export type Light = {
  /** Stable for the light's life: choosing, locks and keyed paths name a light by its id, so reordering keeps them. */
  id: string;
  x: number;
  y: number;
  rx: number;
  ry: number;
  /** Degrees, clockwise on the screen, from the arrangement's x axis. */
  angle: number;
  strength: number;
  bend?: number;
  sBend?: number;
  /** Its colour when read as paint: #rgb, #rgba, #rrggbb, #rrggbbaa, rgb(), rgba(), hsl(), hsla(), transparent or a CSS
   *  name. An alpha is not drawn (a light's amount is its strength), so transparent is black. Anything else (currentcolor,
   *  oklch(), color()…) is drawn white and said once in development. */
  colour?: string;
  /** Switched off, it keeps its numbers and adds nothing. */
  on?: boolean;
};

export type LightsValue = {
  lights: readonly Light[];
  /** The whole arrangement: zoom, shift (x, y), turn in degrees, edge (2 soft as a blur, up to 8 firm), its width over its height. */
  zoom: number;
  x: number;
  y: number;
  turn: number;
  edge: number;
  aspect: number;
  /** Through a colour sequence (the field's tone picks a colour), or as paint (each light its own colour over the ground). */
  reading: 'sequence' | 'paint';
  /** Stops, each a place from 0 to 1 and a colour in the formats a light's colour takes (an alpha not drawn); a stop whose colour cannot be
   *  read is left out, and with none the sequence is the ground. */
  sequence: readonly (readonly [number, string])[];
  /** The colour under the lights when they are read as paint, in the same formats; opaque (an alpha is not drawn).
   *  Default (and when it cannot be read) black. */
  ground?: string;
};

/** A place: in shares of the frame (0 to 1 across and down), or in the arrangement's units (x 0 to aspect, y 0 to 1). */
export type Place = { x: number; y: number };

const RAD = Math.PI / 180;

/**
 * How the arrangement lands on the frame, in heights of the frame (the frame is `ratio` wide and 1 tall): its middle
 * goes to the frame's middle, it is scaled to cover the frame (by the greater of ratio ÷ aspect and 1), times zoom,
 * turned by `turn` about that middle, then shifted by x and y, which are shares of the frame's width and height.
 */
type Landing = { ratio: number; half: number; scale: number; cos: number; sin: number; dx: number; dy: number };

/** A number that is finite, or the default. */
const or = (n: unknown, fallback: number): number => (typeof n === 'number' && Number.isFinite(n) ? n : fallback);
/** A frame's width over its height, finite and above 0, or 16 / 9. */
export const ratioOr = (ratio: unknown): number => (typeof ratio === 'number' && Number.isFinite(ratio) && ratio > 0 ? ratio : 16 / 9);

function landingOf(value: LightsValue, ratio: number): Landing {
  // Anything that is not a finite number falls back to the arrangement's own default: it draws, never NaN.
  const r = ratioOr(ratio);
  const aspect = ratioOr(or(value.aspect, r));
  const zoom = Math.max(0.001, or(value.zoom, 1));
  const turn = or(value.turn, 0) * RAD;
  return {
    ratio: r,
    half: aspect / 2,
    scale: Math.max(r / aspect, 1) * zoom,
    cos: Math.cos(turn),
    sin: Math.sin(turn),
    dx: r / 2 + or(value.x, 0) * r,
    dy: 0.5 + or(value.y, 0),
  };
}

/** A place of the arrangement to shares of the frame. */
export function lightsToFrame(value: LightsValue, ratio: number, at: Place): Place {
  const l = landingOf(value, ratio);
  const u = (at.x - l.half) * l.scale;
  const v = (at.y - 0.5) * l.scale;
  return { x: (l.cos * u - l.sin * v + l.dx) / l.ratio, y: l.sin * u + l.cos * v + l.dy };
}

/** A place in shares of the frame to the arrangement's units. */
export function frameToLights(value: LightsValue, ratio: number, at: Place): Place {
  const l = landingOf(value, ratio);
  const u = at.x * l.ratio - l.dx;
  const v = at.y - l.dy;
  return { x: (l.cos * u + l.sin * v) / l.scale + l.half, y: (-l.sin * u + l.cos * v) / l.scale + 0.5 };
}

/** How many frame heights one unit of the arrangement is (its scale on the frame). */
export function unitOnFrame(value: LightsValue, ratio: number): number {
  return landingOf(value, ratio).scale;
}

// ------------------------------------------------------------------------------------------------- the field

/** A light made ready to be read many times: its turn's sine and cosine, its radii inverted, where it ends. */
type Ready = {
  x: number;
  y: number;
  cos: number;
  sin: number;
  invX: number;
  invY: number;
  bend: number;
  sBend: number;
  strength: number;
  power: number;
  /** Past this q the light gives less than e^−30 of its strength: it is not worked out. */
  far: number;
  light: Light;
};

const LEAST_RADIUS = 1e-4;

/** The edge held where the fall-off stays a fall-off: 0.5 to 16. */
const powerOf = (edge: number): number => Math.min(16, Math.max(0.5, Number.isFinite(edge) ? edge : 2)) / 2;

let told = false;
/** Says once, in development, that a light was left out for a number that is not finite. */
function tellOnce(light: Light): void {
  if (told) return;
  told = true;
  console.warn(`POP UI: the light "${String(light.id)}" has a number that is not finite; it is left out of the picture.`);
}

const finite = (light: Light): boolean =>
  [light.x, light.y, light.rx, light.ry, light.angle, light.strength].every((n) => typeof n === 'number' && Number.isFinite(n)) &&
  [light.bend, light.sBend].every((n) => n === undefined || (typeof n === 'number' && Number.isFinite(n)));

function ready(light: Light, power: number): Ready | null {
  if (!light || light.on === false) return null;
  if (!finite(light)) {
    // The mode asked at the call, as a bundler replaces it and inside a try for a page with no `process` (see
    // developing() in react/parts.ts): a production bundle leaves the warning and its sentence out.
    try {
      if (process.env.NODE_ENV !== 'production') tellOnce(light);
    } catch {}
    return null;
  }
  if (!light.strength) return null;
  const a = (light.angle || 0) * RAD;
  const rx = Math.max(LEAST_RADIUS, Math.abs(light.rx));
  const ry = Math.max(LEAST_RADIUS, Math.abs(light.ry));
  return {
    x: light.x,
    y: light.y,
    cos: Math.cos(a),
    sin: Math.sin(a),
    invX: 1 / (rx * rx),
    invY: 1 / (ry * ry),
    bend: light.bend || 0,
    sBend: light.sBend || 0,
    strength: light.strength,
    power,
    far: Math.pow(60, 1 / power),
    light,
  };
}

/** One light's part of the field at a place of the arrangement. */
function partOf(r: Ready, x: number, y: number): number {
  const dx = x - r.x;
  const dy = y - r.y;
  const v = r.cos * dy - r.sin * dx;
  const u = r.cos * dx + r.sin * dy - (r.bend + r.sBend * v) * v * v;
  const q = u * u * r.invX + v * v * r.invY;
  if (q >= r.far) return 0;
  return r.strength * Math.exp(-0.5 * (r.power === 1 ? q : Math.pow(q, r.power)));
}

const readyAll = (value: LightsValue): Ready[] => {
  const power = powerOf(value.edge);
  const out: Ready[] = [];
  for (const light of Array.isArray(value.lights) ? value.lights : []) {
    const r = ready(light, power);
    if (r) out.push(r);
  }
  return out;
};

/** One light's part of the field at a place of the arrangement, at the arrangement's edge; 0 when it is off. */
export function lightAt(light: Light, edge: number, at: Place): number {
  const r = ready(light, powerOf(edge));
  return r ? partOf(r, at.x, at.y) : 0;
}

/** The field at a place of the frame, in shares: what the control ticks on the sequence. */
export function fieldAt(value: LightsValue, ratio: number, at: Place): number {
  const p = frameToLights(value, ratio, at);
  let sum = 0;
  for (const r of readyAll(value)) sum += partOf(r, p.x, p.y);
  return sum;
}

/**
 * The outline of a light at `radii` radii (1: where it has fallen to 0.61), bends included, as `steps` places of the
 * arrangement going once round.
 */
export function outlineOf(light: Light, radii = 1, steps = 64): Place[] {
  const a = (light.angle || 0) * RAD;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  const bend = light.bend || 0;
  const sBend = light.sBend || 0;
  const out: Place[] = [];
  for (let i = 0; i < steps; i += 1) {
    const t = (i / steps) * Math.PI * 2;
    const v = Math.abs(light.ry) * radii * Math.sin(t);
    const u = Math.abs(light.rx) * radii * Math.cos(t) + (bend + sBend * v) * v * v;
    out.push({ x: light.x + cos * u - sin * v, y: light.y + sin * u + cos * v });
  }
  return out;
}

// ----------------------------------------------------------------------------------------------- the colours

// What a colour is read from: a CSS colour in one of the forms below, read here by arithmetic alone so that the same
// value draws the same pixels in a page, a worker and Node. The alpha of a form that has one is checked and not
// drawn: a light's amount is its strength, and the ground is opaque.

/** Past this many characters a string is not looked at: every form read here is far shorter. */
const LONGEST = 160;

const isHex = (text: string): boolean => {
  for (let i = 0; i < text.length; i += 1) {
    const c = text.charCodeAt(i);
    if (!((c >= 48 && c <= 57) || (c >= 97 && c <= 102))) return false;
  }
  return text.length > 0;
};

/** The digits after #: three or four of one digit a channel, six or eight of two (the last, alpha, read and not drawn). */
function fromHexDigits(digits: string): [number, number, number] | null {
  if (!isHex(digits)) return null;
  if (digits.length === 3 || digits.length === 4) {
    const one = (i: number): number => parseInt(digits.charAt(i), 16) * 17;
    return [one(0), one(1), one(2)];
  }
  if (digits.length === 6 || digits.length === 8) {
    const two = (i: number): number => parseInt(digits.substring(i, i + 2), 16);
    return [two(0), two(2), two(4)];
  }
  return null;
}

/** One argument of rgb() or hsl(): its number and its unit ("" a plain number, "%", an angle's), or the word none. */
type Arg = { n: number; unit: string };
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
function argumentsOf(list: string): { three: [Arg, Arg, Arg]; alpha: Arg | null; legacy: boolean } | null {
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

/** The hue of hsl(), in degrees: a plain number is degrees; deg, grad, rad and turn are read; none is 0. */
function hueDegrees(arg: Arg): number {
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

/** The alpha, checked: a number of 0 to 1 or a percentage (none in the modern form). True when it is one. */
const alphaFine = (arg: Arg | null, legacy: boolean): boolean => arg === null || arg.unit === '' || arg.unit === '%' || (!legacy && arg.unit === 'none');

function fromRgb(list: string): [number, number, number] | null {
  const read = argumentsOf(list);
  if (!read || !alphaFine(read.alpha, read.legacy)) return null;
  // The legacy form takes three numbers or three percentages, never a mix.
  if (read.legacy && !read.three.every((arg) => arg.unit === read.three[0].unit)) return null;
  const bytes = read.three.map(rgbChannel);
  if (bytes.some(Number.isNaN)) return null;
  return [clampByte(bytes[0]!), clampByte(bytes[1]!), clampByte(bytes[2]!)];
}

const single = Math.fround;

/**
 * Hue, saturation and lightness to 8-bit channels by CSS Color 4's conversion, worked in single precision as a
 * browser works it: a level that comes to half a step (161.5) then falls the way the browser's does, so a light
 * reads the very colour a page shows for the same text. Each channel is lightness moved by up to `reach`, toward or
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

function fromHsl(list: string): [number, number, number] | null {
  const read = argumentsOf(list);
  if (!read || !alphaFine(read.alpha, read.legacy)) return null;
  const [h, s, l] = read.three;
  const degrees = hueDegrees(h);
  const saturation = hslShare(s, read.legacy);
  const lightness = hslShare(l, read.legacy);
  if (!Number.isFinite(degrees) || Number.isNaN(saturation) || Number.isNaN(lightness)) return null;
  return hslBytes(degrees, saturation, lightness);
}

const warned = new Set<string>();
/** Says once a colour, in development, that a colour cannot be read and is drawn as the fallback. */
function tellColour(text: string): void {
  const shown = text.length > 64 ? `${text.slice(0, 63)}…` : text;
  if (warned.has(shown)) return;
  warned.add(shown);
  console.warn(`POP UI: the colour "${shown}" cannot be read by the lights (they read #rgb, #rgba, #rrggbb, #rrggbbaa, rgb(), rgba(), hsl(), hsla(), transparent and CSS's names); it is drawn as the fallback.`);
}

/**
 * Reads a colour to 8-bit channels. Read: #rgb, #rgba, #rrggbb and #rrggbbaa; rgb() and rgba() (numbers or
 * percentages, in the legacy form with commas or the modern one with a slash before the alpha); hsl() and hsla() (the
 * hue a number or an angle in deg, grad, rad or turn); transparent (black); and CSS's 148 names. An alpha is checked
 * and not drawn. Not read: currentcolor, and the other functions such as oklch(), lch(), lab() and color(); for those
 * null, said once in development. The same in a page and in Node, so the same value draws the same pixels everywhere.
 */
export function channelsOf(colour: unknown): [number, number, number] | null {
  const read = readColour(colour);
  // The mode asked at the call, as a bundler replaces it and inside a try for a page with no `process` (see
  // developing() in react/parts.ts): a production bundle leaves the warning and its sentence out.
  try {
    if (read === null && process.env.NODE_ENV !== 'production' && typeof colour === 'string' && colour.trim() !== '') tellColour(colour.trim());
  } catch {}
  return read;
}

function readColour(colour: unknown): [number, number, number] | null {
  if (typeof colour !== 'string') return null;
  const trimmed = colour.trim();
  if (trimmed.length === 0 || trimmed.length > LONGEST) return null;
  const text = trimmed.toLowerCase();
  if (text.charAt(0) === '#') return fromHexDigits(text.slice(1));
  const open = text.indexOf('(');
  if (open > 0 && text.charAt(text.length - 1) === ')') {
    const name = text.slice(0, open);
    const list = text.slice(open + 1, -1);
    if (name === 'rgb' || name === 'rgba') return fromRgb(list);
    if (name === 'hsl' || name === 'hsla') return fromHsl(list);
    return null;
  }
  if (text === 'transparent') return [0, 0, 0];
  const n = colourByName(text);
  return n === undefined ? null : [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** What a colour that cannot be read is drawn as: a light white, the ground black. */
const LIGHT_FALLBACK = [255, 255, 255] as const;
const GROUND_FALLBACK = [0, 0, 0] as const;

const hexOf = (c: readonly number[]): string => `#${c.map((n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0')).join('')}`;

/** 256 colours along a sequence, mixed in OKLab between its stops, as r, g, b bytes: made once per sequence. A stop
 *  that cannot be read is left out; a sequence with none is the ground all along. */
const tables = new WeakMap<object, { ground: string; table: Uint8Array }>();

/** A colour as the lights draw it, as #rrggbb: what it reads as, or the fallback (a light white, the ground black). */
export function hexOfColour(colour: unknown, as: 'light' | 'ground' = 'light'): string {
  return hexOf(channelsOf(colour) ?? (as === 'ground' ? GROUND_FALLBACK : LIGHT_FALLBACK));
}

/**
 * A sequence's stops as the lights draw them: each at 0 to 1 with its colour as #rrggbb, in order; a stop that cannot
 * be read left out; none at all, the ground. What the picture is read through, and what a bar of it shows.
 */
export function sequenceStops(sequence: LightsValue['sequence'], ground?: unknown): (readonly [number, string])[] {
  const list = Array.isArray(sequence) ? sequence : [];
  const stops = list
    .filter((stop) => Array.isArray(stop) && typeof stop[0] === 'number' && Number.isFinite(stop[0]) && channelsOf(stop[1]) !== null)
    .map(([at, colour]) => [Math.min(1, Math.max(0, at)), hexOf(channelsOf(colour)!)] as const)
    .sort((a, b) => a[0] - b[0]);
  if (stops.length === 0) stops.push([0, hexOfColour(ground, 'ground')]);
  return stops;
}

export function sequenceTable(sequence: LightsValue['sequence'], ground?: unknown): Uint8Array {
  const under = hexOfColour(ground, 'ground');
  const list = Array.isArray(sequence) ? sequence : [];
  const kept = tables.get(list);
  if (kept && kept.ground === under) return kept.table;
  const stops = sequenceStops(list, ground);
  const out = new Uint8Array(256 * 3);
  for (let i = 0; i < 256; i += 1) {
    const t = i / 255;
    let colour = stops[0]![1];
    if (stops.length && t >= stops[stops.length - 1]![0]) colour = stops[stops.length - 1]![1];
    else
      for (let s = 1; s < stops.length; s += 1) {
        const [p1, c1] = stops[s]!;
        if (t > p1) continue;
        const [p0, c0] = stops[s - 1]!;
        colour = p1 > p0 ? mixColour(c0, c1, (t - p0) / (p1 - p0)) : c1;
        break;
      }
    const c = channelsOf(colour)!;
    out[i * 3] = c[0];
    out[i * 3 + 1] = c[1];
    out[i * 3 + 2] = c[2];
  }
  tables.set(list, { ground: under, table: out });
  return out;
}

/** Linear sRGB (0 to 1) to a byte: a table of 4096 steps, read many thousand times a picture. */
const GAMMA_STEPS = 4096;
let gammaTable: Uint8Array | null = null;
function gamma(): Uint8Array {
  if (gammaTable) return gammaTable;
  gammaTable = new Uint8Array(GAMMA_STEPS + 1);
  for (let i = 0; i <= GAMMA_STEPS; i += 1) gammaTable[i] = byteOfLinear(i / GAMMA_STEPS);
  return gammaTable;
}

const labOf = (colour: unknown, fallback: readonly [number, number, number]): [number, number, number] => {
  const c = channelsOf(colour) ?? fallback;
  return toLab(c[0], c[1], c[2]);
};

// ------------------------------------------------------------------------------------------------ the drawing

/** Cells across and down for `cells` across the longer side of a frame of `ratio`. */
/** The most cells across: past this a main-thread draw is no longer a picture's but a stall's. */
export const MOST_CELLS = 1024;

export function gridOf(cells: number, ratio: number): { width: number; height: number } {
  const n = Math.min(MOST_CELLS, Math.max(2, Math.round(or(cells, 160))));
  const r = ratioOr(ratio);
  return r >= 1 ? { width: n, height: Math.max(1, Math.round(n / r)) } : { width: Math.max(1, Math.round(n * r)), height: n };
}

/** What one drawing needs, worked out once: the lights made ready and the colours of the reading. */
type Painter = (x: number, y: number, out: Uint8ClampedArray | number[], at: number) => void;

function painterOf(value: LightsValue): Painter {
  const lights = readyAll(value);
  const count = lights.length;
  if (value.reading === 'paint') {
    const ground = labOf(value.ground, GROUND_FALLBACK);
    const own = lights.map((r) => labOf(r.light.colour, LIGHT_FALLBACK));
    const table = gamma();
    const rgb = [0, 0, 0];
    return (x, y, out, at) => {
      let lit = 0;
      let dark = 0;
      let L = 0;
      let A = 0;
      let B = 0;
      for (let i = 0; i < count; i += 1) {
        const f = partOf(lights[i]!, x, y);
        if (f > 0) {
          const lab = own[i]!;
          lit += f;
          L += f * lab[0];
          A += f * lab[1];
          B += f * lab[2];
        } else dark -= f;
      }
      let cl = ground[0];
      let ca = ground[1];
      let cb = ground[2];
      if (lit > 0) {
        // Each light's colour by its share of what lights the place, laid over the ground as far as the lights reach.
        const cover = Math.min(1, lit);
        cl += (L / lit - cl) * cover;
        ca += (A / lit - ca) * cover;
        cb += (B / lit - cb) * cover;
      }
      if (dark > 0) {
        // Shadows take the place toward black (OKLab's 0, 0, 0) by their share.
        const keep = 1 - Math.min(1, dark);
        cl *= keep;
        ca *= keep;
        cb *= keep;
      }
      linearOfLab(cl, ca, cb, rgb);
      for (let k = 0; k < 3; k += 1) {
        const c = rgb[k]!;
        out[at + k] = table[c <= 0 ? 0 : c >= 1 ? GAMMA_STEPS : Math.round(c * GAMMA_STEPS)]!;
      }
      out[at + 3] = 255;
    };
  }
  const table = sequenceTable(value.sequence, value.ground);
  return (x, y, out, at) => {
    let sum = 0;
    for (let i = 0; i < count; i += 1) sum += partOf(lights[i]!, x, y);
    const k = (sum <= 0 ? 0 : sum >= 1 ? 255 : Math.round(sum * 255)) * 3;
    out[at] = table[k]!;
    out[at + 1] = table[k + 1]!;
    out[at + 2] = table[k + 2]!;
    out[at + 3] = 255;
  };
}

/**
 * The picture into r, g, b, a bytes (`out`, width × height × 4), each cell read at its middle. What drawLights puts
 * into the canvas; for tests and for a renderer of your own that wants the pixels.
 */
export function paintLights(value: LightsValue, ratio: number, width: number, height: number, out: Uint8ClampedArray): void {
  const paint = painterOf(value);
  // A cell's middle in shares of the frame, then in the arrangement's units: an affine map, stepped along each row.
  const o = frameToLights(value, ratio, { x: 0.5 / width, y: 0.5 / height });
  const across = frameToLights(value, ratio, { x: 1.5 / width, y: 0.5 / height });
  const down = frameToLights(value, ratio, { x: 0.5 / width, y: 1.5 / height });
  const ax = across.x - o.x;
  const ay = across.y - o.y;
  const bx = down.x - o.x;
  const by = down.y - o.y;
  for (let j = 0; j < height; j += 1) {
    let x = o.x + bx * j;
    let y = o.y + by * j;
    let at = j * width * 4;
    for (let i = 0; i < width; i += 1) {
      paint(x, y, out, at);
      x += ax;
      y += ay;
      at += 4;
    }
  }
}

/** A light's own colour, as #rrggbb: as paint, the colour it is given; through a sequence, the sequence's colour at its
 *  own strength. What its body and its swatch show: it does not change as other lights move. */
export function colourOfLight(value: LightsValue, light: Light): string {
  if (value.reading === 'paint') return hexOf(channelsOf(light.colour) ?? LIGHT_FALLBACK);
  const table = sequenceTable(value.sequence, value.ground);
  const k = Math.round(Math.min(1, Math.max(0, or(light.strength, 0))) * 255) * 3;
  return hexOf([table[k]!, table[k + 1]!, table[k + 2]!]);
}

/** The colour the picture has at a place of the frame, in shares, as #rrggbb. */
export function colourAt(value: LightsValue, ratio: number, at: Place): string {
  const p = frameToLights(value, ratio, at);
  const out = [0, 0, 0, 0];
  painterOf(value)(p.x, p.y, out, 0);
  return hexOf(out.slice(0, 3));
}

type Canvas2D = {
  createImageData(width: number, height: number): { data: Uint8ClampedArray };
  putImageData(data: unknown, x: number, y: number): void;
};

/** What drawLights needs of a canvas: a page's canvas, a worker's OffscreenCanvas, or anything shaped so. */
export type LightsCanvas = {
  width: number;
  height: number;
  /** A canvas in a page: its box, which gives the ratio when none is given. */
  clientWidth?: number;
  clientHeight?: number;
  getContext(kind: '2d'): unknown;
};

/** The same drawing into a canvas of yours (a worker's OffscreenCanvas too). */
export function drawLights(canvas: LightsCanvas, value: LightsValue, options: { cells?: number; ratio?: number } = {}): void {
  const boxW = canvas.clientWidth ?? 0;
  const boxH = canvas.clientHeight ?? 0;
  const boxRatio = boxW > 0 && boxH > 0 ? boxW / boxH : canvas.width / Math.max(1, canvas.height);
  const ratio = ratioOr(options.ratio ?? boxRatio);
  const { width, height } = gridOf(options.cells ?? 160, ratio);
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  const context = canvas.getContext('2d') as Canvas2D | null;
  if (!context) return;
  const image = context.createImageData(width, height);
  paintLights(value, ratio, width, height, image.data);
  context.putImageData(image, 0, 0);
}
