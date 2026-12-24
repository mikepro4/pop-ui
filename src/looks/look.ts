// A look: how a label is painted, as plain data. Layered fills, a line along the edge and a ring outside it, shadows,
// glass, light, the words and an icon. It is stored, sent and pasted as JSON, so this file also reads one that
// came from anywhere: field by field, every number held to its range, every colour written again as hex, and nothing
// else of what came kept. No DOM, no React.
import { parseColour, toHex } from '../colour/colour.ts';
import type { ColourStop } from '../colour/stops.ts';

/** A colour: #rrggbb, or #rrggbbaa. What is read may be any spelling parseColour knows; it is kept as hex. */
export type LookColour = string;
/** A place from 0 to 1 and the colour there: the same pair Stops edits. */
export type LookStop = ColourStop;

/** Angles in degrees, 0 up and on by the clock; places from 0 to 1 across and down the plate. */
export type LookPaint =
  | { kind: 'solid'; colour: LookColour }
  | { kind: 'linear'; angle: number; stops: readonly LookStop[] }
  | { kind: 'radial'; x: number; y: number; stops: readonly LookStop[] }
  | { kind: 'conic'; angle: number; x: number; y: number; stops: readonly LookStop[] };
export type LookFill = { paint: LookPaint; opacity: number };
/** Dashed takes one colour: CSS has no dashed line that runs through several. */
export type LookLine = { width: number; paint: LookPaint; opacity: number; style: 'solid' | 'dashed' };
export type LookRing = { width: number; gap: number; paint: LookPaint; opacity: number };
/** `off`: kept and not drawn. */
export type LookShadow = { kind: 'drop' | 'inner' | 'glow'; x: number; y: number; blur: number; spread: number; colour: LookColour; opacity: number; off?: boolean };
export type LookShape = { corners: 'pill' | 'circle' | number; smooth: boolean; padX: number; padY: number };
export type LookWords = { size: number; weight: number; tracking: number; caps: boolean; family: 'sans' | 'mono'; colour: LookColour };
export type LookGlass = { blur: number; saturate: number; brightness: number };
/** `name` is one your `iconFor` draws; 'dot' is a dot that hangs off the words, which keep the middle. */
export type LookIcon = { name: string; side: 'start' | 'end'; colour: LookColour; size: number; gap: number };

/** Every length in ems of the words' size, which is the one length in px. Version 1. */
export type Look = {
  v: 1;
  shape: LookShape;
  /** The top one first. */
  fills: readonly LookFill[];
  /** Inside the edge. */
  border: LookLine | null;
  /** Outside it, a gap away. */
  ring: LookRing | null;
  /** The top one first. */
  shadows: readonly LookShadow[];
  /** What is done to whatever lies under the plate. */
  glass: LookGlass | null;
  /** Light falling from above, and light along the whole edge, 0 to 1. */
  light: { top: number; edge: number };
  words: LookWords;
  icon: LookIcon | null;
  /** The ground it was made for. */
  ground: 'dark' | 'light' | 'both';
};

/** The most of each a look holds. More is refused, never cut: a cut look would be another one. */
export const LOOK_MOST = { fills: 8, shadows: 8, stops: 32 } as const;

/** The range of every number of a look, by its field. What is read outside it is brought to its nearer end. */
export const LOOK_RANGES = {
  corners: [0, 20],
  pad: [0, 8],
  opacity: [0, 1],
  place: [0, 1],
  width: [0, 2],
  gap: [0, 2],
  offset: [-8, 8],
  blur: [0, 8],
  spread: [-4, 4],
  saturate: [0, 4],
  brightness: [0, 4],
  amount: [0, 1],
  size: [4, 400],
  weight: [1, 1000],
  tracking: [-0.5, 2],
  iconSize: [0.1, 4],
} as const satisfies Record<string, readonly [number, number]>;

/** Why a look was not read. `field` is where, as a path ('fills.0.paint.stops.2.1'); `words` says it whole, in English. */
export type LookFault = {
  field: string;
  why: 'text' | 'version' | 'missing' | 'kind' | 'colour' | 'many' | 'few';
  words: string;
};

/** The longest text read. The largest look there can be is well under it. */
const MOST_TEXT = 200_000;

class Fault extends Error {
  readonly fault: LookFault;
  constructor(field: string, why: LookFault['why'], words: string) {
    super(words);
    this.fault = { field, why, words };
  }
}

type Read<T> = (given: unknown, field: string) => T;

const kindOf = (field: string, wanted: string): Fault => new Fault(field, 'kind', `${field || 'The look'} is not ${wanted}.`);

/** An object's own field, never one it inherits. */
function field<T>(given: unknown, name: string, at: string, read: Read<T>): T {
  const path = at ? `${at}.${name}` : name;
  if (typeof given !== 'object' || given === null || Array.isArray(given)) throw kindOf(at, 'an object');
  if (!Object.prototype.hasOwnProperty.call(given, name)) throw new Fault(path, 'missing', `${path} is missing.`);
  return read((given as Record<string, unknown>)[name], path);
}

const within =
  ([least, most]: readonly [number, number]): Read<number> =>
  (given, at) => {
    if (typeof given !== 'number' || !Number.isFinite(given)) throw kindOf(at, 'a number');
    return Math.min(most, Math.max(least, given));
  };
/** Once round and no more: 450 is 90. */
const angle: Read<number> = (given, at) => within([-1e9, 1e9])(given, at) % 360;
const yes: Read<boolean> = (given, at) => {
  if (typeof given !== 'boolean') throw kindOf(at, 'true or false');
  return given;
};
const oneOf =
  <const T extends string>(...words: readonly T[]): Read<T> =>
  (given, at) => {
    const found = words.find((word) => word === given);
    if (found === undefined) throw kindOf(at, `one of ${words.join(', ')}`);
    return found;
  };
const orNull =
  <T>(read: Read<T>): Read<T | null> =>
  (given, at) =>
    given === null ? null : read(given, at);
const HEX = /^#(?:[0-9a-f]{6}|[0-9a-f]{8})$/i;
const colour: Read<string> = (given, at) => {
  const read = typeof given === 'string' && given.length <= 128 ? parseColour(given) : null;
  if (!read) throw new Fault(at, 'colour', `${at} is not a colour.`);
  return HEX.test(given as string) ? (given as string) : toHex(read);
};
const listOf =
  <T>(read: Read<T>, least: number, most: number): Read<T[]> =>
  (given, at) => {
    if (!Array.isArray(given)) throw kindOf(at, 'a list');
    if (given.length > most) throw new Fault(at, 'many', `${at} has ${given.length} items: ${most} at most.`);
    if (given.length < least) throw new Fault(at, 'few', `${at} has ${given.length} items: ${least} at least.`);
    return Array.from(given, (one, i) => read(one, `${at}.${i}`));
  };

const stop: Read<LookStop> = (given, at) => {
  if (!Array.isArray(given) || given.length < 2) throw kindOf(at, 'a place and a colour');
  return [within(LOOK_RANGES.place)(given[0], `${at}.0`), colour(given[1], `${at}.1`)];
};
const stops: Read<LookStop[]> = (given, at) => listOf(stop, 2, LOOK_MOST.stops)(given, at).sort((a, b) => a[0] - b[0]);

const paint: Read<LookPaint> = (given, at) => {
  const kind = field(given, 'kind', at, oneOf('solid', 'linear', 'radial', 'conic'));
  if (kind === 'solid') return { kind, colour: field(given, 'colour', at, colour) };
  const list = field(given, 'stops', at, stops);
  if (kind === 'linear') return { kind, angle: field(given, 'angle', at, angle), stops: list };
  const x = field(given, 'x', at, within(LOOK_RANGES.place));
  const y = field(given, 'y', at, within(LOOK_RANGES.place));
  return kind === 'radial' ? { kind, x, y, stops: list } : { kind, angle: field(given, 'angle', at, angle), x, y, stops: list };
};
const opacity = within(LOOK_RANGES.opacity);
const width = within(LOOK_RANGES.width);

const fill: Read<LookFill> = (given, at) => ({ paint: field(given, 'paint', at, paint), opacity: field(given, 'opacity', at, opacity) });
const line: Read<LookLine> = (given, at) => {
  const read = { width: field(given, 'width', at, width), paint: field(given, 'paint', at, paint), opacity: field(given, 'opacity', at, opacity), style: field(given, 'style', at, oneOf('solid', 'dashed')) };
  if (read.style === 'dashed' && read.paint.kind !== 'solid') throw kindOf(`${at}.paint`, 'one colour, which is all a dashed line takes');
  return read;
};
const ring: Read<LookRing> = (given, at) => ({
  width: field(given, 'width', at, width),
  gap: field(given, 'gap', at, within(LOOK_RANGES.gap)),
  paint: field(given, 'paint', at, paint),
  opacity: field(given, 'opacity', at, opacity),
});
const offset = within(LOOK_RANGES.offset);
const shadow: Read<LookShadow> = (given, at) => ({
  kind: field(given, 'kind', at, oneOf('drop', 'inner', 'glow')),
  x: field(given, 'x', at, offset),
  y: field(given, 'y', at, offset),
  blur: field(given, 'blur', at, within(LOOK_RANGES.blur)),
  spread: field(given, 'spread', at, within(LOOK_RANGES.spread)),
  colour: field(given, 'colour', at, colour),
  opacity: field(given, 'opacity', at, opacity),
  // Left out, or false, it is drawn: only one that is hidden says so.
  ...((given as LookShadow).off !== undefined && field(given, 'off', at, yes) ? { off: true } : {}),
});
const shape: Read<LookShape> = (given, at) => ({
  corners: field(given, 'corners', at, (one, path) => (typeof one === 'string' ? oneOf('pill', 'circle')(one, path) : within(LOOK_RANGES.corners)(one, path))),
  smooth: field(given, 'smooth', at, yes),
  padX: field(given, 'padX', at, within(LOOK_RANGES.pad)),
  padY: field(given, 'padY', at, within(LOOK_RANGES.pad)),
});
const glass: Read<LookGlass> = (given, at) => ({
  blur: field(given, 'blur', at, within(LOOK_RANGES.blur)),
  saturate: field(given, 'saturate', at, within(LOOK_RANGES.saturate)),
  brightness: field(given, 'brightness', at, within(LOOK_RANGES.brightness)),
});
const amount = within(LOOK_RANGES.amount);
const light: Read<Look['light']> = (given, at) => ({ top: field(given, 'top', at, amount), edge: field(given, 'edge', at, amount) });
const words: Read<LookWords> = (given, at) => ({
  size: field(given, 'size', at, within(LOOK_RANGES.size)),
  weight: field(given, 'weight', at, within(LOOK_RANGES.weight)),
  tracking: field(given, 'tracking', at, within(LOOK_RANGES.tracking)),
  caps: field(given, 'caps', at, yes),
  family: field(given, 'family', at, oneOf('sans', 'mono')),
  colour: field(given, 'colour', at, colour),
});
const icon: Read<LookIcon> = (given, at) => ({
  name: field(given, 'name', at, (one, path) => {
    if (typeof one !== 'string' || !/^[a-z0-9][a-z0-9-]{0,63}$/i.test(one)) throw kindOf(path, 'the name of an icon: letters, digits and hyphens');
    return one;
  }),
  side: field(given, 'side', at, oneOf('start', 'end')),
  colour: field(given, 'colour', at, colour),
  size: field(given, 'size', at, within(LOOK_RANGES.iconSize)),
  gap: field(given, 'gap', at, within(LOOK_RANGES.gap)),
});

function look(given: unknown): Look {
  const v = field(given, 'v', '', (one) => one);
  if (v !== 1) throw new Fault('v', 'version', typeof v === 'number' ? `This look is version ${v}; version 1 is read here.` : 'v is not a version this reads.');
  return {
    v: 1,
    shape: field(given, 'shape', '', shape),
    fills: field(given, 'fills', '', listOf(fill, 0, LOOK_MOST.fills)),
    border: field(given, 'border', '', orNull(line)),
    ring: field(given, 'ring', '', orNull(ring)),
    shadows: field(given, 'shadows', '', listOf(shadow, 0, LOOK_MOST.shadows)),
    glass: field(given, 'glass', '', orNull(glass)),
    light: field(given, 'light', '', light),
    words: field(given, 'words', '', words),
    icon: field(given, 'icon', '', orNull(icon)),
    ground: field(given, 'ground', '', oneOf('dark', 'light', 'both')),
  };
}

/**
 * A look from what somebody pasted (its JSON as text) or stored (the object), or what is wrong with it. Whatever is given,
 * it answers and never throws; what it gives back holds the fields of a look and nothing more.
 */
export function readLook(given: unknown): { look: Look; fault?: undefined } | { look: null; fault: LookFault } {
  try {
    let json = given;
    if (typeof given === 'string') {
      const text = { field: '', why: 'text' as const };
      if (given.length > MOST_TEXT) return { look: null, fault: { ...text, words: 'This is too long to be a look.' } };
      try {
        json = JSON.parse(given);
      } catch {
        return { look: null, fault: { ...text, words: 'This is not a look’s JSON.' } };
      }
    }
    return { look: look(json) };
  } catch (error) {
    if (error instanceof Fault) return { look: null, fault: error.fault };
    // An object of somebody's own whose fields throw when they are read.
    return { look: null, fault: { field: '', why: 'kind', words: 'The look could not be read.' } };
  }
}

/** A look read from JSON, checked field by field; null when it is not one. readLook says why. */
export const parseLook = (json: unknown): Look | null => readLook(json).look;
