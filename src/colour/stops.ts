// The sums of a sequence of colours along a line, a gradient's: its stops ordered, added, moved, recoloured, taken
// away, spread, turned round and thinned; the colours it shows, mixed in OKLab; and its text, written and read. No DOM, no
// React and no directive: the same in a page, a worker and Node.
//
// A sequence runs the whole way: its first stop at 0 and its last at 1, in order, neighbours at least STOP_GAP apart
// (nearer than an eye tells: a hard edge). orderStops makes one of any list; every sum here takes any list and reads it
// through orderStops, and one that changes nothing hands back what it read.
import { colourByName } from '../lights/colour-names.ts';
import { byteOfLinear, linearOfLab, mixColour } from '../time/colour.ts';
import { parseColour, toHex, toOklab, type Rgba } from './colour.ts';

/** A stop: its place from 0 to 1, its colour (#rrggbb, or #rrggbbaa when not opaque), and the id of the named colour it
 *  follows. */
export type ColourStop = readonly [at: number, colour: string, link?: string];
type Sequence = readonly ColourStop[];

/** The least room between two stops, and the grain of a place set here. */
export const STOP_GAP = 0.001;
/** Colours a bar is painted with, evenly; more only where stops stand nearer than these can show. */
const PAINTED = 33;
/** As many colours as there are places on the grain: one of them is a stop's own, wherever it was put. */
export const FINELY = 1 / STOP_GAP + 1;
/** Four steps of the even ones: a stretch shorter than this is painted in quarters of its own. */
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

/**
 * So many colours of a sequence, evenly from its first stop to its last, mixed in OKLab, the opacity straight. The stops
 * alone as a CSS gradient are another picture: a browser mixes them in sRGB, each colour weighed by its opacity. Paint with
 * these, or with stopsToCSS.
 */
export function sampleStops(stops: readonly ColourStop[], count: number): string[] {
  const points = pointsOf(orderStops(stops));
  return Array.from({ length: count }, (_, i) => colourAt(points, count > 1 ? i / (count - 1) : 0));
}

/** The colour it shows at a place. */
export const shownAt = (stops: readonly ColourStop[], at: number): string => colourAt(pointsOf(orderStops(stops)), at);

/** So many colours of a sequence, evenly, as a renderer reads them. */
type Sample = (stops: readonly ColourStop[], count: number) => readonly string[];

/** What a renderer of its own shows: its colours evenly, eight times as many where two stops stand too near for those, and
 *  its colour at every stop's own place. It is asked once, and for no more colours than find them all. */
function sampledStops(list: Sequence, sample: Sample): Point[] {
  const near = list.some((stop, i) => i > 0 && stop[0] - list[i - 1]![0] < SHORT);
  const evenly = (place: number): boolean => Math.abs(place * (PAINTED - 1) - Math.round(place * (PAINTED - 1))) < DUST;
  const read = sample(list, near || !list.every(([place]) => evenly(place)) ? FINELY : PAINTED);
  const last = Math.max(1, read.length - 1);
  const steps = Math.min(last, near ? 8 * (PAINTED - 1) : PAINTED - 1);
  const points = new Map<number, string>();
  const take = (at: number, i: number): void => void points.set(at, read[i] ?? NOTHING);
  for (let step = 0; step <= steps; step += 1) take(Math.round((step * last) / steps) / last, Math.round((step * last) / steps));
  for (const [place] of list) take(place, Math.round(place * last));
  return [...points].sort(([a], [b]) => a - b);
}

/**
 * What a bar of it is painted with: PAINTED colours, evenly, every stop's own at its own place, and quarters of a stretch
 * too short for the even ones. Between two so near, a browser's own mixing in sRGB is not seen. `sample`: a renderer that
 * reads a sequence its own way, whose colours they are then.
 */
export function paintedStops(stops: readonly ColourStop[], sample?: Sample): Point[] {
  const list = orderStops(stops);
  if (sample) return sampledStops(list, sample);
  const points = pointsOf(list);
  const at = new Set(Array.from({ length: PAINTED }, (_, i) => i / (PAINTED - 1)));
  list.forEach(([place], i) => {
    at.add(place);
    const from = list[i - 1]?.[0] ?? place;
    if (place - from < SHORT && place - from > 4 * STOP_GAP) for (const part of [0.25, 0.5, 0.75]) at.add(from + (place - from) * part);
  });
  return [...at].sort((a, b) => a - b).map((place) => [place, colourAt(points, place)]);
}

/** How far (in levels of 8 bits) the plain stops of a renderer's gradient may be from what it shows, and the most of them. */
const PLAINLY = 2;
const PLAIN_MOST = 64;

/** As few of a bar's points as a browser, mixing in sRGB with each colour weighed by its opacity, shows the whole of it by. */
const plainly = (points: readonly Point[]): readonly Point[] =>
  tellingStops(points, ({ r, g, b, a }) => [r * a, g * a, b * a, a * 255], PLAIN_MOST, PLAINLY, stepsApart);

/**
 * The sequence as CSS, for any browser: a linear-gradient() to the right that shows what a bar of it shows. That is the mix
 * in OKLab, as the many colours the bar is painted with (the stops alone would be mixed in sRGB, another picture). Given
 * `sample`, as Stops is, it is what that renderer shows: as few plain stops as stay within two levels of it, 64 at most.
 */
export function stopsToCSS(stops: readonly ColourStop[], sample?: (stops: readonly ColourStop[], count: number) => readonly string[]): string {
  const painted = paintedStops(stops, sample);
  const told = sample ? plainly(painted) : painted;
  const even = told === painted && painted.length === PAINTED;
  return `linear-gradient(to right, ${told.map(([at, hex]) => (even ? hex : `${hex} ${Number((at * 100).toFixed(3))}%`)).join(', ')})`;
}

/** Each stop with the colour it is drawn with: its named colour's of the moment while the palette has it, else its own. */
export function resolveStops(stops: readonly ColourStop[], palette: readonly { id: string; value: string }[]): readonly ColourStop[] {
  const shown = stops.map((stop): ColourStop => {
    const named = stop[2] === undefined ? undefined : palette.find((colour) => colour.id === stop[2]);
    return named && named.value !== stop[1] ? [stop[0], named.value, named.id] : stop;
  });
  return shown.some((stop, i) => stop !== stops[i]) ? shown : stops;
}

// ------------------------------------------------------------------------------------------------ which stop is which

/** As far apart as two places may be written and still be one (a store that rounds). */
const ONE_PLACE = 0.0005;

/**
 * Which stop of the list before each stop of another is, when the list was changed elsewhere (an undo, another person's
 * edit, a store that rounds): its index there, -1 for one that is new. A stop is still that one by its colour, or by the
 * name it follows, wherever it has gone; else by its place; and one that has lost both, by standing where it stood in a list
 * as long. They are paired in their order, which nothing changes but turning the whole round, so that as few as can be are new.
 */
export function sameStops(before: readonly ColourStop[], now: readonly ColourStop[]): readonly number[] {
  const shows = (list: Sequence): string[] =>
    list.map(([, colour]) => {
      const read = parseColour(colour);
      return read ? toHex(read) : colour;
    });
  const [was, is] = [shows(before), shows(now)];
  const [m, n] = [before.length, now.length];
  const same = (i: number, j: number): boolean => was[i] === is[j] || (before[i]![2] !== undefined && before[i]![2] === now[j]![2]);
  const off = (i: number, j: number): number => Math.abs(before[i]![0] - now[j]![0]);
  // What pairing two costs, where one new and one gone cost 1 each. A move is next to nothing: many move at once.
  const price = (i: number, j: number): number =>
    same(i, j) ? (off(i, j) < ONE_PLACE ? 0 : 0.1 + off(i, j) / 10) : off(i, j) < ONE_PLACE ? 1 : m === n && i === j ? 1.9 : Infinity;
  // The least that the rest of both lists costs, from their ends back.
  const cost = new Float64Array((m + 1) * (n + 1));
  const at = (i: number, j: number): number => i * (n + 1) + j;
  for (let i = m; i >= 0; i -= 1)
    for (let j = n; j >= 0; j -= 1)
      cost[at(i, j)] = i === m || j === n ? m - i + n - j : Math.min(price(i, j) + cost[at(i + 1, j + 1)]!, 1 + cost[at(i + 1, j)]!, 1 + cost[at(i, j + 1)]!);
  if (cost[0]! > 0 && m === n && now.every((_, j) => same(n - 1 - j, j) && Math.abs(before[n - 1 - j]![0] + now[j]![0] - 1) < ONE_PLACE)) return now.map((_, j) => n - 1 - j);
  const found = now.map(() => -1);
  for (let i = 0, j = 0; i < m && j < n; ) {
    if (cost[at(i, j)] === price(i, j) + cost[at(i + 1, j + 1)]!) found[j++] = i++;
    else if (cost[at(i, j)] === 1 + cost[at(i + 1, j)]!) i += 1;
    else j += 1;
  }
  return found;
}

/** The stop nearest to a place; of two as near, the later: the one a stop taken away gives its place to. */
export const nearestStop = (stops: readonly ColourStop[], at: number): number =>
  stops.reduce((best, stop, i) => (Math.abs(stop[0] - at) <= Math.abs(stops[best]![0] - at) ? i : best), 0);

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

/** A colour as four numbers that are mixed evenly (and what else is to be told of it, after them). */
type Mixable = readonly number[];
const CLEAR: Mixable = [0, 0, 0, 0];

/** The furthest two colours are apart in any of the four. */
const stepsApart = (a: Mixable, b: Mixable): number => Math.max(Math.abs(a[0]! - b[0]!), Math.abs(a[1]! - b[1]!), Math.abs(a[2]! - b[2]!), Math.abs(a[3]! - b[3]!));

const inOklab = (read: Rgba): Mixable => [...toOklab(read), read.a];

/**
 * The stops a list is best told by: its two ends, then each time the one furthest from what the two kept round it show
 * there, until `most` are kept or none left is `off` by more than `enough`. One whose colour cannot be read shows nothing,
 * and goes first. Only the stretch a stop is kept in is read again: thousands are thinned within a frame or two.
 */
function tellingStops<S extends ColourStop>(list: readonly S[], as: (read: Rgba) => Mixable, most: number, enough: number, off: (own: Mixable, there: Mixable) => number): readonly S[] {
  const own = list.map(([, colour]) => {
    const read = parseColour(colour);
    return read && as(read);
  });
  const there = [0, 0, 0, 0];
  const stretch = (from: number, to: number): { from: number; to: number; next: number; away: number } => {
    const [a, b] = [own[from] ?? own[to] ?? CLEAR, own[to] ?? own[from] ?? CLEAR];
    const start = list[from]![0];
    const room = list[to]![0] - start;
    let [next, away] = [-1, enough];
    for (let i = from + 1; i < to; i += 1) {
      const along = (list[i]![0] - start) / room;
      for (let k = 0; k < 4; k += 1) there[k] = a[k]! + (b[k]! - a[k]!) * along;
      const here = own[i] ? off(own[i]!, there) : -1;
      if (here > away) [next, away] = [i, here];
    }
    return { from, to, next, away };
  };
  const last = list.length - 1;
  const kept = new Set([0, last]);
  const stretches = [stretch(0, last)];
  while (kept.size < most) {
    const widest = stretches.reduce((best, one, i) => (one.next >= 0 && (best < 0 || one.away > stretches[best]!.away) ? i : best), -1);
    if (widest < 0) break;
    const { from, next, to } = stretches[widest]!;
    kept.add(next);
    stretches.splice(widest, 1, stretch(from, next), stretch(next, to));
  }
  return list.filter((_, i) => kept.has(i));
}

/** Brought down to `most` stops, those that tell its shape best. */
export function fewerStops(stops: readonly ColourStop[], most: number): readonly ColourStop[] {
  const list = orderStops(stops);
  if (list.length <= Math.max(2, most)) return list;
  return tellingStops(list, inOklab, most, -Infinity, (a, b) => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!, a[3]! - b[3]!));
}

/** Without the stops that show nothing of their own: none left out is an 8-bit step away from what the rest show there,
 *  unless `most` are kept already. */
export function plainStops(stops: readonly ColourStop[], most = 128): readonly ColourStop[] {
  const light = [0, 0, 0];
  // Mixed in OKLab, and compared as a screen shows it: what each stop shows goes with it.
  const as = (read: Rgba): Mixable => [...inOklab(read), read.r, read.g, read.b];
  return tellingStops(orderStops(stops), as, most, 1.01, (own, there) => {
    linearOfLab(there[0]!, there[1]!, there[2]!, light);
    return stepsApart([own[4]!, own[5]!, own[6]!, own[3]! * 255], [byteOfLinear(light[0]!), byteOfLinear(light[1]!), byteOfLinear(light[2]!), there[3]! * 255]);
  });
}

// ------------------------------------------------------------------------------------------------ read from text

/** Past this many characters a text is not looked at, and of more colours than this so many are read, evenly along it. */
const LONGEST = 40_000;
const READ_MOST = 2_000;

/** A text without its comments, CSS's or an SVG's. One left open runs to its end, as it does in both. */
function uncommented(text: string, open = '/*', close = '*/'): string {
  let out = '';
  let from = 0;
  for (let at = text.indexOf(open); at >= 0; at = text.indexOf(open, from)) {
    out += `${text.slice(from, at)} `;
    const end = text.indexOf(close, at + open.length);
    if (end < 0) return out;
    from = end + close.length;
  }
  return out + text.slice(from);
}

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

/** What stands in the first gradient's brackets (a prefixed one's too), and whether it is a radial one, which may begin with a
 *  size; null when the text has none. */
function insideGradient(text: string): { inside: string; radial: boolean } | null {
  const open = /(?:linear|(radial)|conic)-gradient\(/i.exec(text);
  if (!open) return null;
  const start = open.index + open[0].length;
  let depth = 1;
  let end = start;
  while (end < text.length && depth > 0) {
    if (text[end] === '(') depth += 1;
    if (text[end] === ')') depth -= 1;
    end += 1;
  }
  return depth === 0 ? { inside: text.slice(start, end - 1), radial: open[1] !== undefined } : null;
}

/** A colour of a gradient's text as hex: any that parseColour reads, and CSS's names; null for one it does not know. */
function cssColour(text: string): string | null {
  const named = colourByName(text.toLowerCase());
  const read = parseColour(named === undefined ? text : `#${named.toString(16).padStart(6, '0')}`);
  return read && toHex(read);
}

const isColour = (word: string): boolean => word.toLowerCase() === 'transparent' || cssColour(word) !== null;

/** An SVG gradient's stop, and where it tells a thing: in its style, which a browser takes first, or as an attribute. JSX's too,
 *  with its names, its braces and its quotes. Named there in a way that is not read (a framework's `:offset="at"`), it is told
 *  by its name alone, which is no number and no colour. */
const SVG_STOP = /<(?:\w+:)?stop(?![\w-])([^>]*)(>?)/gi;
const svgSays = (name: string): readonly RegExp[] =>
  [...[`[\\s"'\`;,{]${name}\\s*:`, `\\s${name}\\s*=\\s*\\{?`].map((start) => `${start}\\s*["'\`]?((?:\\([^)]*\\)|[^;,"'\`}()])*)`), `(${name})`].map((one) => new RegExp(one, 'i'));
const [SVG_OFFSET, SVG_COLOUR, SVG_OPACITY] = [svgSays('offset'), svgSays('stop-?color'), svgSays('stop-?opacity')];
/** A stop that says its place and its opacity at most. Any other word in it may be its colour: a class, an id a sheet knows it
 *  by, a style told elsewhere, what is spread into it. */
const SVG_PLAIN = /^(?:[\s\d.%=:;,"'`{}/+-]|offset|stop-?opacity|style)*$/i;

/** What would stand in the brackets for a text's first SVG gradient, its stops written as CSS writes them: empty when one of
 *  them is not told whole (its colour is a class's, or a variable's), null when the text has none. */
function insideSvg(text: string): string | null {
  const plain = uncommented(text, '<!--', '-->');
  const from = plain.search(SVG_STOP);
  if (from < 0) return null;
  const [first = ''] = plain.slice(from).split(/<\/?(?:\w+:)?(?:linear|radial)gradient\b/i, 1);
  const sheet = /<style\b/i.test(plain);
  const stops = Array.from(first.matchAll(SVG_STOP), ([, tag = '', end]): string | null => {
    const told = (where: readonly RegExp[]): string | undefined => where.map((one) => one.exec(tag)?.[1]!.trim()).find((words) => words !== undefined);
    const share = (words: string): number => Math.min(1, Math.max(0, Number(words.replace(/%$/, '')) / (words.endsWith('%') ? 100 : 1)));
    // One that names no colour is black, by SVG's own rule, where the whole of it is there to be read (a text may be cut in its
    // last); an offset or an opacity left empty is as none.
    const colour = told(SVG_COLOUR) ?? (end && !sheet && SVG_PLAIN.test(tag) ? 'black' : '');
    const [at, seen] = [share(told(SVG_OFFSET) || '0'), share(told(SVG_OPACITY) || '1')];
    const read = parseColour(cssColour(colour) ?? '');
    const shown = read ? toHex({ ...read, a: read.a * seen }) : colour.toLowerCase() === 'transparent' ? colour : null;
    return shown && `${shown} ${tidy(at * 100)}%`;
  });
  return stops.includes(null) ? '' : stops.join();
}

/** What may stand before a gradient's stops: where it runs or begins, its shape, the space it is mixed in. (Or a number: an
 *  angle, a size.) */
const PRELUDE = /^(?:to|from|at|in|circle|ellipse|closest|farthest|contain|cover|left|right|top|bottom|center)\b/i;
/** A place along it: a share, in a conic one an angle, or a length. */
const PLACE = /^([+-]?[\d.]+)(%|[a-z]*)$/i;
/** One that only a browser can work out; and what may be a place, a colour or anything. */
const WORKED_OUT = /^(?:calc|min|max|clamp)\(/i;
const ANYTHING = /^(?:var|env)\(/i;
/** An angle: a place in a conic gradient, else the way one runs. */
const ANGLE = /\d(?:deg|g?rad|turn)$/i;
const ROUND: Readonly<Record<string, number>> = { '%': 100, deg: 360, grad: 400, rad: 2 * Math.PI, turn: 1 };

/** A place as it is written: a share, or so many of a unit of length; null when it is not known here; undefined for what is
 *  no place at all. */
type Written = { at: number; unit: string } | null | undefined;
function placeOf(text = ''): Written {
  if (WORKED_OUT.test(text)) return null;
  const [, number, unit = ''] = PLACE.exec(text) ?? [];
  const at = Number(number);
  if (!Number.isFinite(at)) return undefined;
  if (at === 0) return { at, unit: '' };
  const round = ROUND[unit.toLowerCase()];
  return round !== undefined ? { at: tidy(at / round), unit: '' } : unit ? { at, unit: unit.toLowerCase() } : undefined;
}

/**
 * The stops of a gradient's text, each at its place or, with none written, evenly between those that have one. Lengths are
 * shares of the last stop's when every place is one; else, how long the whole is not being told, a length is as none.
 * Empty when it has no two, and when a colour of it cannot be read (a variable's), or anything else that is not known: the
 * rest would be another gradient.
 */
function fromGradient(inside: string, radial?: boolean): ColourStop[] {
  const given = partsOf(inside, /,/).map((part) => partsOf(part, /\s/));
  // A list written by hand may have each place before its colour, `0% red`, where CSS has it after. With a variable there it is
  // a colour that is not known, or a size, of a radial gradient's beginning, unless the others are written so.
  const ahead = given.map((words) => words.findIndex((word) => placeOf(word) === undefined));
  const byHand = given.filter((words, i) => ahead[i]! > 0 && isColour(words[ahead[i]!]!));
  // An angle before one colour alone is no place: it is the way the gradient runs, the comma after it left out.
  if (byHand.filter(([place]) => ANGLE.test(place!)).length === 1) return [];
  const size = (words: readonly string[], i: number): boolean => radial === true && i === 0 && !byHand.length && ANYTHING.test(words[ahead[i]!]!);
  const all = given.map((words, i) => (ahead[i]! > 0 && !size(words, i) ? [...words.slice(ahead[i]), ...words.slice(0, ahead[i])] : words));
  // What is passed over before the first of them has no colour in it.
  const first = all.findIndex(([word, ...rest]) => (!PRELUDE.test(word!) && placeOf(word) === undefined) || rest.some(isColour));
  const parts = first < 0 ? [] : all.slice(first);
  const read: { at: number | null; unit: string; hex: string | null }[] = [];
  for (const [colour = '', ...written] of parts) {
    // A place alone is a hint of where two mix, not a stop: the two are mixed evenly here.
    if (!written.length && placeOf(colour) !== undefined) continue;
    const hex = cssColour(colour);
    if (hex === null && colour.toLowerCase() !== 'transparent') return [];
    for (const one of written.length ? written : [null]) {
      const place = one === null || ANYTHING.test(one) ? null : placeOf(one);
      if (place === undefined) return [];
      read.push({ at: place && place.at, unit: place?.unit ?? '', hex });
    }
  }
  if (read.length < 2) return [];
  const final = read[read.length - 1]!;
  const units = new Set(read.flatMap(({ at, unit }) => (at === null || at === 0 ? [] : [unit])));
  const whole = units.size === 1 && final.unit ? read.reduce((most, { at }) => Math.max(most, at ?? 0), 0) : 0;
  for (const stop of read) if (stop.unit) stop.at = whole > 0 ? tidy(stop.at! / whole) : null;
  read[0]!.at ??= 0;
  final.at ??= 1;
  // None stands before the one written before it; and those with no place stand evenly between those that have one.
  let from = 0;
  read.forEach((stop, i) => {
    if (stop.at === null) return;
    const start = read[from]!.at!;
    stop.at = Math.max(stop.at, start);
    for (let k = from + 1; k < i; k += 1) read[k]!.at = start + ((stop.at - start) * (k - from)) / (i - from);
    from = i;
  });
  // `transparent` is its neighbour's own colour gone, as a browser mixes it: between two colours, each side's.
  const before = sideOf(read);
  const after = sideOf([...read].reverse()).reverse();
  const points = read.flatMap(({ at, hex }, i): Point[] => {
    if (hex !== null) return [[at!, hex]];
    const sides = [before[i], after[i]].filter((side) => side !== undefined);
    return [...new Set(sides.length ? sides.map((side) => `${side.slice(0, 7)}00`) : [NOTHING])].map((clear) => [at!, clear]);
  });
  // What stands before 0 or after 1 is not seen, and an end with no stop shows the nearest: cut and filled to the ends, so
  // that no stop is moved.
  const seen = points.filter(([at]) => at >= 0 && at <= 1);
  if (seen[0]?.[0] !== 0) seen.unshift([0, colourAt(points, 0)]);
  if (seen[seen.length - 1]![0] !== 1) seen.push([1, colourAt(points, 1)]);
  return seen.map(([at, hex]) => [at, hex]);
}

/** For each stop the last colour before it. */
function sideOf(read: readonly { hex: string | null }[]): (string | undefined)[] {
  let last: string | undefined;
  return read.map(({ hex }) => {
    const side = last;
    last = hex ?? last;
    return side;
  });
}

/** Codes with no #: a text of nothing else, all of six digits or all of three, that are not all figures (which may be
 *  anything's numbers). */
const BARE = /^(?=.*[a-f])(?:[\da-f]{6}(?: [\da-f]{6})+|[\da-f]{3}(?: [\da-f]{3})+)$/i;

/** A list of codes, apart by commas, blanks, lines, dashes or slashes, quoted or not: evenly along the way. */
function fromList(text: string): ColourStop[] {
  const words = partsOf(text.replace(/["'`[\]{}]/g, ' '), /[\s,;/-]/);
  const codes = (BARE.test(words.join(' ')) ? words : words.filter((word) => /[#(]/.test(word))).map(parseColour).filter((colour) => colour !== null);
  return codes.map((colour, i) => [i / Math.max(1, codes.length - 1), toHex(colour)]);
}

/** The stops a text tells: a CSS gradient's, an SVG one's, or a list of codes; null when it holds no two colours, or a
 *  gradient that cannot be read whole. No more than READ_MOST colours of it are read. Of a finely sampled gradient (this
 *  module's own CSS), only the stops that tell it, and no more than `most`. */
export function stopsFrom(text: string, most = 128): readonly ColourStop[] | null {
  if (typeof text !== 'string' || text.length > LONGEST) return null;
  const plain = uncommented(text);
  const css = insideGradient(plain);
  const inside = css ? css.inside : insideSvg(plain);
  // Stops with their places, and nothing round them, are a gradient's too: a list of codes has no places.
  const told = fromGradient(inside ?? (plain.includes('%') ? plain.replace(/[\n;]/g, ',') : ''), css?.radial);
  const all = inside === null && !told.length ? fromList(plain) : told;
  if (all.length < 2) return null;
  const every = Math.max(1, (all.length - 1) / (READ_MOST - 1));
  const read = every === 1 ? all : Array.from({ length: READ_MOST }, (_, i) => all[Math.round(i * every)]!);
  const list = orderStops(read);
  return all === told && list.length >= PAINTED ? plainStops(list, most) : list;
}
