// What Lights does to its value, free of React: each tool and each grip as a function from one whole value to the
// next. A light is always found by its id, never by its place in the list, and a locked light is never changed by a
// tool or a grip (only by its own numbers, which the person types or drags on purpose).
import { frameToLights, lightsToFrame, type Light, type LightsValue, type Place } from '../lights/field.ts';

/** The most the whole may be zoomed: three times the size that covers the frame. */
const ZOOM_MOST = 3;
/**
 * How far the whole may be shifted, in shares of the frame. An arrangement that covers the frame reaches half the
 * frame past its middle along the side it covers it by (the side where it is exactly as long as the frame); zoomed to
 * the most, ZOOM_MOST × ½. Shifted by that much along that side, that edge of the arrangement stands in the frame's
 * middle: along that side every part of it can be brought to the middle of the frame, and no further, whatever its
 * aspect and the frame's. Along the other side the arrangement is longer than the frame, so this limit reaches less
 * of it there.
 */
const SHIFT_MOST = ZOOM_MOST / 2;

/** How far each number may go: wide enough to place a light well outside the frame, never so far it is lost. */
export const LIMITS = {
  /** A light's middle, in the arrangement's units past its edges. */
  place: 4,
  radius: [0.01, 4],
  strength: [-1, 2],
  bend: [-10, 10],
  sBend: [-30, 30],
  zoom: [0.3, ZOOM_MOST],
  shift: [-SHIFT_MOST, SHIFT_MOST],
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

/** A light held inside its limits, its numbers kept to four decimals. */
export function lightInLimits(light: Light, aspect: number): Light {
  const out: Light = {
    ...light,
    x: fourPlaces(within(light.x, [-LIMITS.place, aspect + LIMITS.place])),
    y: fourPlaces(within(light.y, [-LIMITS.place, 1 + LIMITS.place])),
    rx: fourPlaces(within(light.rx, LIMITS.radius)),
    ry: fourPlaces(within(light.ry, LIMITS.radius)),
    angle: wrapDegrees(light.angle),
    strength: fourPlaces(within(light.strength, LIMITS.strength)),
  };
  if (light.bend !== undefined) out.bend = fourPlaces(within(light.bend, LIMITS.bend));
  if (light.sBend !== undefined) out.sBend = fourPlaces(within(light.sBend, LIMITS.sBend));
  return out;
}

/** The whole's numbers held inside their limits. */
export function wholeInLimits(value: LightsValue): LightsValue {
  return {
    ...value,
    zoom: fourPlaces(within(value.zoom, LIMITS.zoom)),
    x: fourPlaces(within(value.x, LIMITS.shift)),
    y: fourPlaces(within(value.y, LIMITS.shift)),
    turn: wrapDegrees(value.turn),
    edge: fourPlaces(within(value.edge, LIMITS.edge)),
    aspect: fourPlaces(within(value.aspect, LIMITS.aspect)),
  };
}

/** Every light whose id is in `ids` changed by `change`, the rest as they were. */
export function changeLights(value: LightsValue, ids: readonly string[], change: (light: Light) => Light): LightsValue {
  const named = new Set(ids);
  return { ...value, lights: value.lights.map((l) => (named.has(l.id) ? lightInLimits(change(l), value.aspect) : l)) };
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
const fieldOf = (light: Light, key: (typeof EACH)[number]): unknown => light[key] ?? (LIGHT_DEFAULTS as Partial<Record<string, unknown>>)[key];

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
    for (const k of EACH) if (fieldOf(l, k) !== fieldOf(m, k)) out.push(`lights:${l.id}:${k}`);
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
  const copies = value.lights.filter((l) => named.has(l.id)).map((l) => lightInLimits({ ...l, id: newId(), x: l.x + COPY_STEP, y: l.y + COPY_STEP }, value.aspect));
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

/** A place of the arrangement to shares of the stage, and back. */
export function toStage(value: LightsValue, ratio: number, stage: Stage, at: Place): Place {
  const f = lightsToFrame(value, ratio, at);
  return { x: (f.x * ratio - stage.left) / (stage.right - stage.left), y: (f.y - stage.top) / (stage.bottom - stage.top) };
}

export function fromStage(value: LightsValue, ratio: number, stage: Stage, at: Place): Place {
  return frameToLights(value, ratio, { x: (stage.left + at.x * (stage.right - stage.left)) / ratio, y: stage.top + at.y * (stage.bottom - stage.top) });
}
