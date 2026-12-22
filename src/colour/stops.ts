// The sums of a sequence of colours along a line, a gradient's: its stops ordered, added, moved, recoloured, taken
// away, spread, turned round and thinned; the colours it shows, mixed in OKLab; and its text, written and read. No DOM, no
// React and no directive: the same in a page, a worker and Node.
//
// A sequence runs the whole way: its first stop at 0 and its last at 1, in order, neighbours at least STOP_GAP apart
// (nearer than an eye tells: a hard edge). orderStops makes one of any list; every sum here takes any list and reads it
// through orderStops, and one that changes nothing hands back what it read.
import { colourByName } from '../lights/colour-names.ts';
import { mixColour } from '../time/colour.ts';
import { parseColour, toHex, toOklab } from './colour.ts';

/** A stop: its place from 0 to 1, its colour (#rrggbb, or #rrggbbaa when not opaque), and the id of the named colour it
 *  follows. */
export type ColourStop = readonly [at: number, colour: string, link?: string];
type Sequence = readonly ColourStop[];

/** The least room between two stops, and the grain of a place set here. */
export const STOP_GAP = 0.001;
/** Colours a bar is painted with, evenly; more only where stops stand nearer than these can show. */
export const PAINTED = 33;
/** Four steps of that grid: a stretch shorter than this is painted in quarters of its own. */
const SHORT = 4 / (PAINTED - 1);
/** How far from where it was asked for a stop may be put, when just there is no room. */
const NEAR = 0.01;
/** The noise of a binary fraction. */
const DUST = 1e-9;
/** What a sequence with no colour to show shows. */
const NOTHING = '#00000000';

const hold = (n: number, low: number, high: number): number => Math.min(high, Math.max(low, n));
const tidy = (n: number): number => Number(n.toFixed(6));
const placed = (stop: ColourStop, at: number): ColourStop => (stop[0] === at ? stop : stop[2] === undefined ? [at, stop[1]] : [at, stop[1], stop[2]]);

// ------------------------------------------------------------------------------------------------ in order

const inOrder = (stops: Sequence): boolean =>
  stops.length > 1 && stops[0]![0] === 0 && stops[stops.length - 1]![0] === 1 && stops.every((stop, i) => i === 0 || stop[0] - stops[i - 1]![0] >= STOP_GAP - DUST);

/** The sequence a list of stops is: in order, stretched to run from 0 to 1, no two in one place. One that is so already is
 *  handed back as it is. One colour alone fills the whole way; none is nothing, all the way. */
export function orderStops(stops: readonly ColourStop[]): readonly ColourStop[] {
  if (inOrder(stops)) return stops;
  if (stops.length < 2) {
    const [, colour = NOTHING, link] = stops[0] ?? [];
    return [0, 1].map((at) => (link === undefined ? [at, colour] : [at, colour, link]) as ColourStop);
  }
  // A place that is no number stands with the stop before it.
  let before = 0;
  const known = stops.map((stop) => placed(stop, (before = Number.isFinite(stop[0]) ? stop[0] : before)));
  const sorted = known.sort((a, b) => a[0] - b[0]);
  const last = sorted.length - 1;
  const low = sorted[0]![0];
  const span = sorted[last]![0] - low;
  const at = sorted.map(([place], i) => (span <= 0 ? i / last : low === 0 && span === 1 ? place : tidy((place - low) / span)));
  // Those too near are pushed apart: on from the start, then back from the end.
  const gap = Math.min(STOP_GAP, 1 / last);
  for (let i = 1; i <= last; i += 1) if (at[i]! - at[i - 1]! < gap - DUST) at[i] = tidy(at[i - 1]! + gap);
  at[last] = 1;
  for (let i = last - 1; i > 0; i -= 1) if (at[i + 1]! - at[i]! < gap - DUST) at[i] = tidy(at[i + 1]! - gap);
  at[0] = 0;
  return sorted.map((stop, i) => placed(stop, at[i]!));
}

/** The place nearest `to` between two neighbours, on the grain of a place; null when they leave no room. */
function between(low: number, high: number, to: number): number | null {
  const first = Math.ceil((low + STOP_GAP) * 1000 - 1e-6) / 1000;
  const last = Math.floor((high - STOP_GAP) * 1000 + 1e-6) / 1000;
  return first > last ? null : hold(Math.round(to * 1000) / 1000, first, last);
}

/** How far a stop can be moved: the places its neighbours leave it. An end stays where it is. */
export function stopReach(stops: readonly ColourStop[], index: number): readonly [least: number, most: number] {
  const list = orderStops(stops);
  const at = list[index]?.[0] ?? 0;
  const [low, high] = [list[index - 1]?.[0], list[index + 1]?.[0]];
  if (low === undefined || high === undefined) return [at, at];
  const least = between(low, high, 0);
  return least === null ? [at, at] : [Math.min(at, least), Math.max(at, between(low, high, 1)!)];
}

// ------------------------------------------------------------------------------------------------ the colours it shows

type Point = readonly [at: number, hex: string];

/** The stops whose colour can be read, as they are mixed. One that cannot is passed over: its neighbours mix across it. */
const pointsOf = (list: Sequence): Point[] =>
  list.flatMap(([at, colour]) => {
    const read = parseColour(colour);
    return read ? [[at, toHex(read)] as const] : [];
  });

function colourAt(points: readonly Point[], at: number): string {
  const next = points.findIndex(([place]) => place >= at);
  if (next === 0 || points.length === 0) return points[0]?.[1] ?? NOTHING;
  if (next < 0) return points[points.length - 1]![1];
  const [a, from] = points[next - 1]!;
  const [b, to] = points[next]!;
  return mixColour(from, to, (at - a) / (b - a));
}

/** So many colours of a sequence, evenly from its first stop to its last, mixed in OKLab. */
export function sampleStops(stops: readonly ColourStop[], count: number): string[] {
  const points = pointsOf(orderStops(stops));
  return Array.from({ length: count }, (_, i) => colourAt(points, count > 1 ? i / (count - 1) : 0));
}

/** The colour it shows at a place. */
export const shownAt = (stops: readonly ColourStop[], at: number): string => colourAt(pointsOf(orderStops(stops)), at);

/** Whether PAINTED colours, evenly, are too few to show it: two of its stops stand too near. */
export const isFine = (list: readonly ColourStop[]): boolean => list.some((stop, i) => i > 0 && stop[0] - list[i - 1]![0] < SHORT);

/**
 * What a bar of it is painted with: PAINTED colours, evenly, every stop's own at its own place, and quarters of a stretch
 * too short for the even ones. Between two so near, a browser's own mixing in sRGB is not seen.
 */
export function paintedStops(stops: readonly ColourStop[]): Point[] {
  const list = orderStops(stops);
  const points = pointsOf(list);
  const at = new Set(Array.from({ length: PAINTED }, (_, i) => i / (PAINTED - 1)));
  list.forEach(([place], i) => {
    at.add(place);
    const from = list[i - 1]?.[0] ?? place;
    if (place - from < SHORT && place - from > 4 * STOP_GAP) for (const part of [0.25, 0.5, 0.75]) at.add(from + (place - from) * part);
  });
  return [...at].sort((a, b) => a - b).map((place) => [place, colourAt(points, place)]);
}

/** The sequence as CSS, for any browser: a linear-gradient() to the right through the colours a bar of it is painted with. */
export function stopsToCSS(stops: readonly ColourStop[]): string {
  const painted = paintedStops(stops);
  const even = painted.length === PAINTED;
  return `linear-gradient(to right, ${painted.map(([at, hex]) => (even ? hex : `${hex} ${Number((at * 100).toFixed(3))}%`)).join(', ')})`;
}

/** Each stop with the colour it is drawn with: its named colour's of the moment while the palette has it, else its own. */
export function resolveStops(stops: readonly ColourStop[], palette: readonly { id: string; value: string }[]): readonly ColourStop[] {
  const shown = stops.map((stop): ColourStop => {
    const named = stop[2] === undefined ? undefined : palette.find((colour) => colour.id === stop[2]);
    return named && named.value !== stop[1] ? [stop[0], named.value, named.id] : stop;
  });
  return shown.some((stop, i) => stop !== stops[i]) ? shown : stops;
}

// ------------------------------------------------------------------------------------------------ changing it

/** A stop put at a place, or as near it as there is room; its colour given, or the one shown just there. */
export function putStop(stops: readonly ColourStop[], at: number, most: number, colour?: (at: number) => string): { stops: readonly ColourStop[]; index: number } | null {
  const list = orderStops(stops);
  if (list.length >= most) return null;
  const asked = hold(Number.isFinite(at) ? at : 0, 0, 1);
  let best: { index: number; place: number } | null = null;
  for (let index = 1; index < list.length; index += 1) {
    const place = between(list[index - 1]![0], list[index]![0], asked);
    if (place !== null && Math.abs(place - asked) < (best ? Math.abs(best.place - asked) : NEAR + DUST)) best = { index, place };
  }
  if (!best) return null;
  const { index, place } = best;
  return { stops: [...list.slice(0, index), [place, colour ? colour(place) : colourAt(pointsOf(list), place)], ...list.slice(index)], index };
}

/** A stop of the colour the sequence shows there, so that nothing it shows changes; null when it has `most` already, or no
 *  room there. */
export function addStop(stops: readonly ColourStop[], at: number, most: number): { stops: readonly ColourStop[]; index: number } | null {
  return putStop(stops, at, most);
}

/** The middle of the widest stretch between two stops. */
export function widestPlace(stops: readonly ColourStop[]): number {
  const list = orderStops(stops);
  let [wide, middle] = [0, 0.5];
  for (let i = 1; i < list.length; i += 1) {
    const room = list[i]![0] - list[i - 1]![0];
    if (room > wide + DUST) [wide, middle] = [room, list[i - 1]![0] + room / 2];
  }
  return middle;
}

/** A stop moved, never past a neighbour. The ends stay. */
export function moveStop(stops: readonly ColourStop[], index: number, to: number): readonly ColourStop[] {
  const list = orderStops(stops);
  const stop = list[index];
  if (!stop || index === 0 || index === list.length - 1 || !(Math.abs(to - stop[0]) >= STOP_GAP / 2)) return list;
  const place = between(list[index - 1]![0], list[index + 1]![0], to);
  return place === null || place === stop[0] ? list : list.map((s, i) => (i === index ? placed(s, place) : s));
}

/** A stop's colour changed, and what it follows (left out: nothing). In a loop both ends are one colour. */
export function recolourStop(stops: readonly ColourStop[], index: number, colour: string, link?: string, closes = false): readonly ColourStop[] {
  const list = orderStops(stops);
  const last = list.length - 1;
  const changes = (i: number): boolean => (i === index || (closes && (index === 0 || index === last) && (i === 0 || i === last))) && (list[i]![1] !== colour || list[i]![2] !== link);
  return list.some((_, i) => changes(i)) ? list.map((stop, i) => (!changes(i) ? stop : link === undefined ? [stop[0], colour] : [stop[0], colour, link])) : list;
}

/**
 * A stop taken away; two always stay. Without an end, what is left is stretched to run the whole way again; and in a loop
 * the other end takes the new end's colour.
 */
export function removeStop(stops: readonly ColourStop[], index: number, closes = false): readonly ColourStop[] {
  const list = orderStops(stops);
  if (list.length < 3 || !list[index]) return list;
  const rest = orderStops(list.filter((_, i) => i !== index));
  if (!closes || (index > 0 && index < list.length - 1)) return rest;
  const [, colour, link] = rest[index === 0 ? 0 : rest.length - 1]!;
  return recolourStop(rest, 0, colour, link, true);
}

/** The same colours in the same order, evenly apart. */
export function evenStops(stops: readonly ColourStop[]): readonly ColourStop[] {
  const list = orderStops(stops);
  const last = list.length - 1;
  const even = list.map((stop, i) => placed(stop, i === last ? 1 : last > 1 / STOP_GAP ? i / last : Math.round((i / last) * 1000) / 1000));
  return even.some((stop, i) => stop !== list[i]) ? even : list;
}

/** Read from the other end. */
export function reverseStops(stops: readonly ColourStop[]): readonly ColourStop[] {
  return orderStops(stops)
    .map((stop) => placed(stop, tidy(1 - stop[0])))
    .reverse();
}

/** The stops it is best told by, the two ends first, then each time the one furthest from what those kept would show
 *  there: until `most` are kept, or none left is `off` by more than `enough`. */
function tellingStops(list: Sequence, most: number, off: (stop: ColourStop, kept: readonly Point[]) => number, enough: number): Sequence {
  const kept = new Set([0, list.length - 1]);
  while (kept.size < Math.min(most, list.length)) {
    const points = pointsOf([...kept].sort((a, b) => a - b).map((i) => list[i]!));
    let [next, furthest] = [-1, enough];
    list.forEach((stop, i) => {
      const away = kept.has(i) ? -Infinity : off(stop, points);
      if (away > furthest) [next, furthest] = [i, away];
    });
    if (next < 0) break;
    kept.add(next);
  }
  return list.filter((_, i) => kept.has(i));
}

/** Brought down to `most` stops, those that tell its shape best. */
export function fewerStops(stops: readonly ColourStop[], most: number): readonly ColourStop[] {
  const list = orderStops(stops);
  const away = ([at, colour]: ColourStop, kept: readonly Point[]): number => {
    const own = parseColour(colour);
    if (!own) return -1;
    const there = parseColour(colourAt(kept, at))!;
    const [a, b] = [toOklab(own), toOklab(there)];
    return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2], own.a - there.a);
  };
  return list.length <= Math.max(2, most) ? list : tellingStops(list, Math.max(2, most), away, -Infinity);
}

/** Without the stops that show nothing of their own: none left out is an 8-bit step away from what the rest show there. */
export function plainStops(stops: readonly ColourStop[]): readonly ColourStop[] {
  const steps = (hex: string): number[] => {
    const { r, g, b, a } = parseColour(hex)!;
    return [r, g, b, a * 255];
  };
  const away = ([at, colour]: ColourStop, kept: readonly Point[]): number => {
    if (!parseColour(colour)) return 0;
    const there = steps(colourAt(kept, at));
    return Math.max(...steps(colour).map((level, i) => Math.abs(level - there[i]!)));
  };
  const list = orderStops(stops);
  return tellingStops(list, list.length, away, 1.01);
}

// ------------------------------------------------------------------------------------------------ read from text

/** Past this many characters a text is not looked at. */
const LONGEST = 40_000;

/** A text parted at what `mark` says, but never inside brackets. */
function partsOf(text: string, mark: RegExp): string[] {
  const out = [''];
  let depth = 0;
  for (const c of text) {
    if (c === '(') depth += 1;
    if (c === ')') depth -= 1;
    if (depth === 0 && mark.test(c)) out.push('');
    else out[out.length - 1] += c;
  }
  return out.map((part) => part.trim()).filter(Boolean);
}

/** What stands in the first gradient's brackets, or null when the text has none. */
function insideGradient(text: string): string | null {
  const open = /(?:linear|radial|conic)-gradient\(/i.exec(text);
  if (!open) return null;
  const start = open.index + open[0].length;
  let depth = 1;
  let end = start;
  while (end < text.length && depth > 0) {
    if (text[end] === '(') depth += 1;
    if (text[end] === ')') depth -= 1;
    end += 1;
  }
  return depth === 0 ? text.slice(start, end - 1) : null;
}

/** A colour of a gradient's text as hex: any that parseColour reads, and CSS's names; null for one it does not know. */
function cssColour(text: string): string | null {
  const named = colourByName(text.toLowerCase());
  const read = parseColour(named === undefined ? text : `#${named.toString(16).padStart(6, '0')}`);
  return read && toHex(read);
}

/** What may stand before a gradient's stops: where it runs, its shape, the space it is mixed in. */
const PRELUDE = /^(?:to|from|at|in|circle|ellipse|closest|farthest)\b|^[+-]?[\d.]+(?:deg|grad|rad|turn)\b|^0$/i;
/** A place along it: a share, or in a conic one an angle. */
const PLACE = /^([+-]?[\d.]+)(%|deg|grad|rad|turn)$|^0$/i;
const ROUND: Readonly<Record<string, number>> = { '%': 100, deg: 360, grad: 400, rad: 2 * Math.PI, turn: 1 };

/** The stops of a gradient's text, each at its place or, with none written, evenly between those that have one. Empty when
 *  any part of it cannot be read (a variable, a length): the rest would be another gradient. */
function fromGradient(inside: string): ColourStop[] {
  const parts = partsOf(inside, /,/);
  if (PRELUDE.test(parts[0] ?? '')) parts.shift();
  const read: { at: number | null; hex: string | null }[] = [];
  for (const part of parts) {
    const [colour = '', ...places] = partsOf(part, /\s/);
    const at = (places.length ? places : PLACE.test(colour) ? [colour] : []).map((place) => {
      const found = PLACE.exec(place);
      return found ? tidy(Number(found[1] ?? 0) / (ROUND[(found[2] ?? '%').toLowerCase()] ?? 1)) : Number.NaN;
    });
    // A place alone is a hint of where two mix, not a stop: the two are mixed evenly here.
    if (!places.length && at.length) continue;
    const hex = cssColour(colour);
    if ((hex === null && colour.toLowerCase() !== 'transparent') || at.some(Number.isNaN)) return [];
    for (const one of at.length ? at : [null]) read.push({ at: one, hex });
  }
  if (!read.length) return [];
  read[0]!.at ??= 0;
  read[read.length - 1]!.at ??= 1;
  let before = -Infinity;
  for (const stop of read) if (stop.at !== null) stop.at = before = Math.max(stop.at, before);
  read.forEach((stop, i) => {
    if (stop.at !== null) return;
    const next = read.findIndex((other, k) => k > i && other.at !== null);
    const from = read[i - 1]!.at!;
    stop.at = from + (read[next]!.at! - from) / (next - i + 1);
  });
  // `transparent` is its neighbour's own colour gone, as a browser mixes it: between two colours, each side's.
  const points = read.flatMap(({ at, hex }, i): Point[] => {
    if (hex !== null) return [[at!, hex]];
    const sides = [read.slice(0, i).findLast((stop) => stop.hex !== null), read.slice(i).find((stop) => stop.hex !== null)].filter((stop) => stop !== undefined);
    return [...new Set(sides.length ? sides.map((stop) => `${stop.hex!.slice(0, 7)}00`) : [NOTHING])].map((clear) => [at!, clear]);
  });
  // What stands before 0 or after 1 is not seen, and an end with no stop shows the nearest: cut and filled to the ends, so
  // that no stop is moved.
  const seen = points.filter(([at]) => at >= 0 && at <= 1);
  if (seen[0]?.[0] !== 0) seen.unshift([0, colourAt(points, 0)]);
  if (seen[seen.length - 1]![0] !== 1) seen.push([1, colourAt(points, 1)]);
  return seen.map(([at, hex]) => [at, hex]);
}

/** A list of codes, apart by commas, blanks, lines, dashes or slashes, quoted or not: evenly along the way. */
function fromList(text: string): ColourStop[] {
  const codes = partsOf(text.replace(/["'`[\]{}]/g, ' '), /[\s,;/-]/)
    // A word is not a code, though its letters may be a hexadecimal's: one with no # is six or eight long with a figure.
    .filter((word) => /[#(]/.test(word) || (/^(?:.{6}|.{8})$/.test(word) && /\d/.test(word)))
    .map(parseColour)
    .filter((colour) => colour !== null);
  return codes.map((colour, i) => [i / Math.max(1, codes.length - 1), toHex(colour)]);
}

/** The stops a text tells: a CSS gradient's, or a list of codes; null when it holds no two colours, or a gradient that
 *  cannot be read whole. Of a finely sampled
 *  gradient (this module's own CSS), only the stops that tell it. */
export function stopsFrom(text: string): readonly ColourStop[] | null {
  if (typeof text !== 'string' || text.length > LONGEST) return null;
  const inside = insideGradient(text);
  const read = inside === null ? fromList(text) : fromGradient(inside);
  if (read.length < 2) return null;
  const list = orderStops(read);
  return inside !== null && list.length >= PAINTED ? plainStops(list) : list;
}
