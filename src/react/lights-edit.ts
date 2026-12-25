// What Lights does to its value, free of React: each tool and each grip as a function from one whole value to the
// next. A light is always found by its id, never by its place in the list, and a locked light is never changed by a
// tool or a grip (only by its own numbers, which the person types or drags on purpose).
import { frameToLights, lightsToFrame, type Light, type LightsValue, type Place } from '../lights/field.ts';

/** How far each number may go: wide enough to place a light well outside the frame, never so far it is lost. The
 *  whole's shift has no fixed limit: it follows the zoom, the turn and the aspect (`shiftInLimits`). */
export const LIMITS = {
  /** A light's middle, in the arrangement's units past its edges. */
  place: 4,
  radius: [0.01, 4],
  strength: [-1, 2],
  bend: [-10, 10],
  sBend: [-30, 30],
  /** Three times the size that covers the frame, down to under a third of it. */
  zoom: [0.3, 3],
  edge: [2, 8],
  aspect: [0.25, 4],
} as const;

/** What a new light is: the spec's own numbers (a light wider than tall, at 0.6 of full strength, lying flat). */
export const NEW_LIGHT = { rx: 0.3, ry: 0.18, angle: 0, strength: 0.6 } as const;
/** How far a copy stands from what it copies, down and across, in the arrangement's units. */
export const COPY_STEP = 0.06;

const within = (n: number, [least, most]: readonly [number, number]): number => Math.min(most, Math.max(least, Number.isFinite(n) ? n : least));

/** A number kept to four decimals, so a value read back is the value written (and never −0). */
export function fourPlaces(n: number): number {
  const kept = Math.round(n * 10000) / 10000;
  return kept === 0 ? 0 : kept;
}

/** An angle in degrees brought into (−180, 180], by the direction it points. */
export function wrapDegrees(degrees: number): number {
  const radians = (degrees * Math.PI) / 180;
  const back = fourPlaces((Math.atan2(Math.sin(radians), Math.cos(radians)) * 180) / Math.PI);
  return back <= -180 ? 180 : back;
}

/**
 * A light held inside its limits, its numbers kept to four decimals. Given the light it was (`was`), a number the
 * change did not touch is kept exactly as it was: a change holds and rounds only its own numbers, never another's.
 */
export function lightInLimits(light: Light, aspect: number, was?: Light): Light {
  const own = (key: 'x' | 'y' | 'rx' | 'ry' | 'angle' | 'strength' | 'bend' | 'sBend'): boolean => !was || light[key] !== was[key];
  const held = (key: 'x' | 'y' | 'rx' | 'ry' | 'strength' | 'bend' | 'sBend', range: readonly [number, number]): number =>
    own(key) ? fourPlaces(within(light[key] as number, range)) : (light[key] as number);
  const out: Light = {
    ...light,
    x: held('x', [-LIMITS.place, aspect + LIMITS.place]),
    y: held('y', [-LIMITS.place, 1 + LIMITS.place]),
    rx: held('rx', LIMITS.radius),
    ry: held('ry', LIMITS.radius),
    angle: own('angle') ? wrapDegrees(light.angle) : light.angle,
    strength: held('strength', LIMITS.strength),
  };
  if (light.bend !== undefined) out.bend = held('bend', LIMITS.bend);
  if (light.sBend !== undefined) out.sBend = held('sBend', LIMITS.sBend);
  return out;
}

/**
 * The whole's numbers held inside their limits, the shift by the rule of `shiftInLimits`; `from` is the value the
 * change began from (a gesture's start), so a shift already past its limit there is kept and may be brought back.
 * Given `from`, a number the change did not touch is kept exactly as it was (a stored aspect of 16 / 9 is not
 * rounded by a shift), and a shift the limit returns to where it began is that very number: a gesture that ends where it
 * began, to the eye, is the same value, and commits nothing.
 */
export function wholeInLimits(value: LightsValue, ratio: number, from?: LightsValue): LightsValue {
  const own = (key: 'zoom' | 'turn' | 'edge' | 'aspect'): boolean => !from || value[key] !== from[key];
  const held: LightsValue = {
    ...value,
    zoom: own('zoom') ? fourPlaces(within(value.zoom, LIMITS.zoom)) : value.zoom,
    x: Number.isFinite(value.x) ? value.x : 0,
    y: Number.isFinite(value.y) ? value.y : 0,
    turn: own('turn') ? wrapDegrees(value.turn) : value.turn,
    edge: own('edge') ? fourPlaces(within(value.edge, LIMITS.edge)) : value.edge,
    aspect: own('aspect') ? fourPlaces(within(value.aspect, LIMITS.aspect)) : value.aspect,
  };
  const shift = shiftInLimits(held, ratio, from);
  const kept = (key: 'x' | 'y', n: number): number => (from && Math.abs(n - from[key]) < 1e-9 ? from[key] : fourPlaces(n));
  return { ...held, x: kept('x', shift.x), y: kept('y', shift.y) };
}

// ------------------------------------------------------------------------------------------ the shift's limit

/**
 * The shift's rule, at every zoom, turn and aspect of the arrangement and of the frame: the shift stops where the
 * frame's middle would leave the arrangement, or where the arrangement's middle would leave the frame, whichever lets
 * it go further. Either way part of the arrangement stays in the frame: a large arrangement can bring any part of
 * itself to the frame's middle, a small one can be put anywhere in the frame with its middle still inside.
 *
 * Both are boxes: the first in the arrangement's own units (0 to aspect across, 0 to 1 down, where the frame's middle
 * falls), the second in shares of the frame (−½ to ½ each way, where the shift itself is). A value that began past
 * them both (a stored document) widens each box to take in where it began, so it is drawn as it is, never pulled in
 * by a change of something else, and can be brought back; it only never goes further out. One that began inside is
 * held by the boxes as they are: a zoom out from the limit pulls the shift in with it.
 */
type Boxes = { inside: { x0: number; x1: number; y0: number; y1: number }; middle: { x0: number; x1: number; y0: number; y1: number } };

/** Where the frame's middle falls in the arrangement's units. */
const middleOfFrame = (value: LightsValue, ratio: number): Place => frameToLights(value, ratio, { x: 0.5, y: 0.5 });

function boxesOf(value: LightsValue, ratio: number, from: LightsValue | undefined): Boxes {
  const aspect = value.aspect > 0 && Number.isFinite(value.aspect) ? value.aspect : ratio;
  const boxes: Boxes = { inside: { x0: 0, x1: aspect, y0: 0, y1: 1 }, middle: { x0: -0.5, x1: 0.5, y0: -0.5, y1: 0.5 } };
  // Widened only for a value that began outside them both: one that began inside is held by them as they are (a
  // zoom out from the limit pulls the shift in with it).
  if (!from || withinLimit(from, ratio)) return boxes;
  const take = (box: Boxes['inside'], x: number, y: number): void => {
    if (Number.isFinite(x)) [box.x0, box.x1] = [Math.min(box.x0, x), Math.max(box.x1, x)];
    if (Number.isFinite(y)) [box.y0, box.y1] = [Math.min(box.y0, y), Math.max(box.y1, y)];
  };
  const m = middleOfFrame(from, ratio);
  take(boxes.inside, m.x, m.y);
  take(boxes.middle, from.x, from.y);
  return boxes;
}

/** Whether a value's shift is within the rule as it stands, by its own zoom, turn and aspect. */
function withinLimit(value: LightsValue, ratio: number): boolean {
  const x = Number.isFinite(value.x) ? value.x : 0;
  const y = Number.isFinite(value.y) ? value.y : 0;
  const m = middleOfFrame(value, ratio);
  const aspect = value.aspect > 0 && Number.isFinite(value.aspect) ? value.aspect : ratio;
  const inside = m.x >= -SLACK && m.x <= aspect + SLACK && m.y >= -SLACK && m.y <= 1 + SLACK;
  return inside || (Math.abs(x) <= 0.5 + SLACK && Math.abs(y) <= 0.5 + SLACK);
}

/** A small slack, so a shift written back to four decimals is still read as inside. */
const SLACK = 1e-3;
const clampTo = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n));

/** The shift of `value` held by the rule above (see Boxes), the nearest allowed to the one asked for. */
export function shiftInLimits(value: LightsValue, ratio: number, from?: LightsValue): Place {
  const x = Number.isFinite(value.x) ? value.x : 0;
  const y = Number.isFinite(value.y) ? value.y : 0;
  const { inside, middle } = boxesOf(value, ratio, from);
  const m = middleOfFrame(value, ratio);
  const inInside = m.x >= inside.x0 - SLACK && m.x <= inside.x1 + SLACK && m.y >= inside.y0 - SLACK && m.y <= inside.y1 + SLACK;
  const inMiddle = x >= middle.x0 - SLACK && x <= middle.x1 + SLACK && y >= middle.y0 - SLACK && y <= middle.y1 + SLACK;
  if (inInside || inMiddle) return { x, y };
  // Held to the first box: the frame's middle brought to the nearest place of the arrangement allowed, and the shift
  // that puts it there (a place's share on the frame moves one for one with the shift).
  const kept = { x: clampTo(m.x, inside.x0, inside.x1), y: clampTo(m.y, inside.y0, inside.y1) };
  const at = lightsToFrame(value, ratio, kept);
  const a = { x: x + (0.5 - at.x), y: y + (0.5 - at.y) };
  // Held to the second: the arrangement's middle kept in the frame.
  const b = { x: clampTo(x, middle.x0, middle.x1), y: clampTo(y, middle.y0, middle.y1) };
  // The nearer of the two, measured on the frame (a share across is ratio heights).
  const far = (p: Place): number => Math.hypot((p.x - x) * ratio, p.y - y);
  return far(a) <= far(b) ? a : b;
}

/**
 * How far the shift may go along one side (x across, y down) with the other held where it is, by the same rule: what
 * a number row of the shift moves within. It always takes in the value's own shift.
 */
export function shiftSpan(value: LightsValue, ratio: number, side: 'x' | 'y'): [number, number] {
  const now = Number.isFinite(value[side]) ? value[side] : 0;
  const { inside, middle } = boxesOf(value, ratio, value);
  let lo = now;
  let hi = now;
  const take = (a: number, b: number): void => {
    if (!(a <= b)) return;
    lo = Math.min(lo, a);
    hi = Math.max(hi, b);
  };
  // The second box: the side's own range, if the other side is inside it.
  const other = side === 'x' ? 'y' : 'x';
  const o = Number.isFinite(value[other]) ? value[other] : 0;
  if (o >= middle[`${other}0`] - SLACK && o <= middle[`${other}1`] + SLACK) take(middle[`${side}0`], middle[`${side}1`]);
  // The first: where the frame's middle falls moves in a straight line as the shift does along this side; the shifts
  // that keep it inside the box are where both of its numbers are.
  const at = (s: number): Place => middleOfFrame({ ...value, [side]: s }, ratio);
  const p0 = at(0);
  const p1 = at(1);
  let a = -Infinity;
  let b = Infinity;
  for (const [n0, n1, lo1, hi1] of [
    [p0.x, p1.x, inside.x0, inside.x1],
    [p0.y, p1.y, inside.y0, inside.y1],
  ] as const) {
    const slope = n1 - n0;
    if (Math.abs(slope) < 1e-12) {
      if (n0 < lo1 - SLACK || n0 > hi1 + SLACK) return [lo, hi];
      continue;
    }
    const s0 = (lo1 - n0) / slope;
    const s1 = (hi1 - n0) / slope;
    a = Math.max(a, Math.min(s0, s1));
    b = Math.min(b, Math.max(s0, s1));
  }
  take(a, b);
  return [lo, hi];
}

/** Every light whose id is in `ids` changed by `change`, the rest as they were. */
export function changeLights(value: LightsValue, ids: readonly string[], change: (light: Light) => Light): LightsValue {
  const named = new Set(ids);
  return { ...value, lights: value.lights.map((l) => (named.has(l.id) ? lightInLimits(change(l), value.aspect, l) : l)) };
}

export const lightOf = (value: LightsValue, id: string): Light | undefined => value.lights.find((l) => l.id === id);

/** "Light 2", or "Shadow 2" for a light below zero: named by its place in the list, found by its id. */
export function nameOf(value: LightsValue, id: string, words: { light(n: number): string; shadow(n: number): string }): string {
  const at = value.lights.findIndex((l) => l.id === id);
  const light = value.lights[at];
  if (!light) return '';
  return light.strength < 0 ? words.shadow(at + 1) : words.light(at + 1);
}

const WHOLE = ['zoom', 'x', 'y', 'turn', 'edge', 'aspect', 'reading', 'ground'] as const;
const EACH = ['x', 'y', 'rx', 'ry', 'angle', 'strength', 'bend', 'sBend', 'colour', 'on'] as const;

/** What a light's optional fields are when it leaves them out, as the picture draws it: no bend, no S-bend, on. A
 *  value that writes them so is the same value as one that leaves them out. */
export const LIGHT_DEFAULTS = { bend: 0, sBend: 0, on: true } as const;
/** One of a light's numbers (or its colour, or whether it is on) as the picture draws it: its default when left out. */
const asDrawn = (light: Light, key: (typeof EACH)[number]): unknown => light[key] ?? (LIGHT_DEFAULTS as Partial<Record<string, unknown>>)[key];

/** Whether two sequences hold the same stops, by their numbers and colours (a copy is the same sequence). */
function sameSequence(a: LightsValue['sequence'], b: LightsValue['sequence']): boolean {
  if (a === b) return true;
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
  return a.every((stop, i) => stop === b[i] || (stop[0] === b[i]![0] && stop[1] === b[i]![1]));
}

/**
 * Where two values differ, by path: a number of the whole ("zoom"), the sequence, the lights' list itself ("lights":
 * a light added, removed or moved in the order) and a number of a light by its id ("lights:l7:x"). Read by content:
 * a copy of a value differs from it nowhere, and a field left out is the same as its default written in
 * (LIGHT_DEFAULTS).
 */
export function changedPaths(a: LightsValue, b: LightsValue): string[] {
  if (a === b) return [];
  const out: string[] = WHOLE.filter((k) => a[k] !== b[k]);
  if (!sameSequence(a.sequence, b.sequence)) out.push('sequence');
  const ids = (v: LightsValue) => v.lights.map((l) => l.id).join('\n');
  if (ids(a) !== ids(b)) out.push('lights');
  const theirs = new Map(b.lights.map((l) => [l.id, l]));
  for (const l of a.lights) {
    const m = theirs.get(l.id);
    if (!m || m === l) continue;
    for (const k of EACH) if (asDrawn(l, k) !== asDrawn(m, k)) out.push(`lights:${l.id}:${k}`);
  }
  return out;
}

/** What a value holds at one of changedPaths' paths of a number ("zoom", "lights:l7:x"); a light's field left out is
 *  its default. Undefined for a light that is not there, and for the paths of the list and the sequence. */
export function valueAt(value: LightsValue, path: string): unknown {
  const [head, id, field] = path.split(':');
  if (head !== 'lights') return (WHOLE as readonly string[]).includes(path) ? value[path as (typeof WHOLE)[number]] : undefined;
  const light = id === undefined ? undefined : value.lights.find((l) => l.id === id);
  return light && (EACH as readonly string[]).includes(field ?? '') ? asDrawn(light, field as (typeof EACH)[number]) : undefined;
}

/**
 * `value` with the numbers at `paths` put back as `from` has them (a light's by its id; a light missing from either
 * is left as it is). The same value when nothing changes.
 */
export function putBack(value: LightsValue, from: LightsValue, paths: Iterable<string>): LightsValue {
  let out = value;
  for (const path of paths) {
    const [head, id, field] = path.split(':');
    if (head !== 'lights') {
      if (!(WHOLE as readonly string[]).includes(path)) continue;
      const key = path as (typeof WHOLE)[number];
      if (out[key] !== from[key]) out = { ...out, [key]: from[key] };
      continue;
    }
    const was = id === undefined ? undefined : from.lights.find((l) => l.id === id);
    const key = field as (typeof EACH)[number];
    if (!was || !(EACH as readonly string[]).includes(key)) continue;
    const at = out.lights.findIndex((l) => l.id === id);
    const light = out.lights[at];
    if (!light || asDrawn(light, key) === asDrawn(was, key)) continue;
    const back: Light = { ...light };
    if (was[key] === undefined) delete back[key];
    else (back as Record<string, unknown>)[key] = was[key];
    const lights = out.lights.slice();
    lights[at] = back;
    out = { ...out, lights };
  }
  return out;
}

/** Whether two values draw the same: the same numbers everywhere (a copy, or a gesture that came back where it began). */
export function sameValue(a: LightsValue, b: LightsValue): boolean {
  return changedPaths(a, b).length === 0;
}

// ------------------------------------------------------------------------------------------------ the tools

/** A light added at a place of the arrangement. */
export function addLight(value: LightsValue, at: Place, id: string): LightsValue {
  const light = lightInLimits({ id, x: at.x, y: at.y, ...NEW_LIGHT, colour: '#ffffff' }, value.aspect);
  return { ...value, lights: [...value.lights, light] };
}

/** Copies of the lights named, COPY_STEP down and across, added at the end of the list in the order they had. */
export function duplicateLights(value: LightsValue, ids: readonly string[], newId: () => string): { value: LightsValue; ids: string[] } {
  const named = new Set(ids);
  const copies = value.lights.filter((l) => named.has(l.id)).map((l) => lightInLimits({ ...l, id: newId(), x: l.x + COPY_STEP, y: l.y + COPY_STEP }, value.aspect, l));
  return { value: { ...value, lights: [...value.lights, ...copies] }, ids: copies.map((l) => l.id) };
}

/** The lights named taken away; never the last light (null when nothing would be left, or nothing goes). */
export function deleteLights(value: LightsValue, ids: readonly string[]): LightsValue | null {
  const named = new Set(ids);
  const kept = value.lights.filter((l) => !named.has(l.id));
  if (kept.length === 0 || kept.length === value.lights.length) return null;
  return { ...value, lights: kept };
}

/**
 * The lights named mirrored across the arrangement's middle (x = aspect ÷ 2): the mirror image of each, its end
 * turned as its mirror's would be. A light turned by a lies along a mirrored as 180 − a; its axis across then points
 * the other way, so the bend stays and the S-bend changes sign.
 */
export function mirrorLights(value: LightsValue, ids: readonly string[]): LightsValue {
  return changeLights(value, ids, (l) => {
    const out: Light = { ...l, x: value.aspect - l.x, angle: 180 - (l.angle || 0) };
    if (l.sBend) out.sBend = -l.sBend;
    return out;
  });
}

/** Three or more lights spread evenly between the first and the last of them, in the list's order. */
export function spreadLights(value: LightsValue, ids: readonly string[]): LightsValue | null {
  const named = new Set(ids);
  const row = value.lights.filter((l) => named.has(l.id));
  if (row.length < 3) return null;
  const first = row[0]!;
  const last = row[row.length - 1]!;
  const share = new Map(row.map((l, i) => [l.id, i / (row.length - 1)]));
  return changeLights(value, [...named], (l) => {
    const t = share.get(l.id) ?? 0;
    return { ...l, x: first.x + (last.x - first.x) * t, y: first.y + (last.y - first.y) * t };
  });
}

/** A light switched on or off, its other numbers as they are (null when there is no such light). Already so, it is
 *  the same value as before, which a commit leaves out. */
export function switchLight(value: LightsValue, id: string, on: boolean): LightsValue | null {
  if (!value.lights.some((l) => l.id === id)) return null;
  return { ...value, lights: value.lights.map((l) => (l.id === id ? { ...l, on } : l)) };
}

/** A light moved up (−1) or down (1) the list; null at an end. */
export function reorderLight(value: LightsValue, id: string, by: -1 | 1): LightsValue | null {
  const at = value.lights.findIndex((l) => l.id === id);
  const to = at + by;
  if (at < 0 || to < 0 || to >= value.lights.length) return null;
  const lights = value.lights.slice();
  [lights[at], lights[to]] = [lights[to]!, lights[at]!];
  return { ...value, lights };
}

/** The lights named moved by (dx, dy) in the arrangement's units. */
export function moveLights(value: LightsValue, ids: readonly string[], dx: number, dy: number): LightsValue {
  return changeLights(value, ids, (l) => ({ ...l, x: l.x + dx, y: l.y + dy }));
}

// -------------------------------------------------------------------------------------------------- the stage

/** The part of the plane the picture shows, by its four edges, in heights of the frame (the frame runs from 0 to
 *  ratio across and 0 to 1 down). */
export type Stage = { left: number; top: number; right: number; bottom: number };

/** Room kept round the frame and round each light's middle: a tenth of the frame's height. */
const ROOM_TENTHS = 1;
/**
 * How far past each edge of the frame the stage may reach for a light, in frame widths (across) and heights (down):
 * half a frame. At that reach the frame still fills half the stage's width and height (1 ÷ (1 + 2 × ½)), so it stays
 * the largest thing on the picture; a light further out is drawn at the edge as a ring, still pressable.
 */
const REACH = 1 / 2;

/**
 * The stage the picture shows: the frame and every light's middle with room round them, its edges on whole tenths of
 * the frame's height so a small move does not change the scale, then widened evenly to the picture's own ratio.
 */
export function stageOf(value: LightsValue, ratio: number, boxRatio: number): Stage {
  // In tenths of the frame's height, as whole numbers.
  let left = -ROOM_TENTHS;
  let top = -ROOM_TENTHS;
  let right = Math.ceil(ratio * 10) + ROOM_TENTHS;
  let bottom = 10 + ROOM_TENTHS;
  for (const l of value.lights) {
    const f = lightsToFrame(value, ratio, { x: l.x, y: l.y });
    if (!Number.isFinite(f.x) || !Number.isFinite(f.y)) continue;
    left = Math.min(left, Math.floor(f.x * ratio * 10) - ROOM_TENTHS);
    right = Math.max(right, Math.ceil(f.x * ratio * 10) + ROOM_TENTHS);
    top = Math.min(top, Math.floor(f.y * 10) - ROOM_TENTHS);
    bottom = Math.max(bottom, Math.ceil(f.y * 10) + ROOM_TENTHS);
  }
  const reachAcross = Math.ceil(REACH * ratio * 10);
  const reachDown = Math.ceil(REACH * 10);
  left = Math.max(left, -reachAcross);
  right = Math.min(right, Math.ceil(ratio * 10) + reachAcross);
  top = Math.max(top, -reachDown);
  bottom = Math.min(bottom, 10 + reachDown);
  const stage: Stage = { left: left / 10, top: top / 10, right: right / 10, bottom: bottom / 10 };
  const wide = stage.right - stage.left;
  const tall = stage.bottom - stage.top;
  const want = boxRatio > 0 && Number.isFinite(boxRatio) ? boxRatio : ratio;
  if (wide / tall < want) {
    const more = (tall * want - wide) / 2;
    stage.left -= more;
    stage.right += more;
  } else {
    const more = (wide / want - tall) / 2;
    stage.top -= more;
    stage.bottom += more;
  }
  return stage;
}

/** How far a chord of a drawn outline may lie from its curve, in pixels: with the tenth its ends are written to, under a
 *  quarter. */
const SAG = 0.18;
/** The least and the most points of an outline: the most is reached only by one far larger than a screen. */
export const OUTLINE_POINTS = { least: 32, most: 640 } as const;

/**
 * How many points a light's outline at `radii` radii is drawn with where one unit of the arrangement is `unit` pixels: as
 * many as its size asks for, so that no corner of it is seen. A chord lies from its curve by an eighth of the step squared
 * times the curve's second derivative, which is no more than the longer radius with what the two bends add.
 */
export function outlinePoints(light: Light, radii: number, unit: number): number {
  const across = Math.abs(light.ry) * radii;
  const most = unit * (Math.max(Math.abs(light.rx) * radii, across) + (2 * Math.abs(light.bend || 0) + 3 * Math.abs(light.sBend || 0) * across) * across * across);
  const points = Math.ceil(Math.PI * 2 * Math.sqrt(most / (8 * SAG)));
  return Number.isFinite(points) ? Math.min(OUTLINE_POINTS.most, Math.max(OUTLINE_POINTS.least, points)) : OUTLINE_POINTS.least;
}

/** A place of the arrangement to shares of the stage, and back. */
export function toStage(value: LightsValue, ratio: number, stage: Stage, at: Place): Place {
  const f = lightsToFrame(value, ratio, at);
  return { x: (f.x * ratio - stage.left) / (stage.right - stage.left), y: (f.y - stage.top) / (stage.bottom - stage.top) };
}

export function fromStage(value: LightsValue, ratio: number, stage: Stage, at: Place): Place {
  return frameToLights(value, ratio, { x: (stage.left + at.x * (stage.right - stage.left)) / ratio, y: stage.top + at.y * (stage.bottom - stage.top) });
}
