// Where the scenes of a film stand on a strip, and the way back: one axis, read by everything that draws a moment or
// takes one (the ruler, the playhead, a press, a drag, a cut, the map, the keys). A scene is as wide as it lasts and
// never narrower than a least width, so the scale can differ from scene to scene; inside a scene it is always even.
// Pure functions, safe on a server.

import { foldWords } from './fold-words.ts';

/**
 * A scene: its name, how long it lasts in seconds, and `join`, the seconds of the transition into the next scene
 * (for that long both are seen). A scene is never made shorter than the transitions it takes part in.
 */
export type Scene = { id: string; name: string; seconds: number; join?: number };

/** A run of scenes with a name of its own, by the ids of its first scene and its last (both are in it). */
export type Act = { id: string; name: string; first: string; last: string; about?: string };

/**
 * Scenes on a strip, in the strip's own pixels: where each starts (`x`), how wide it is (`w`), how wide they are
 * together (`total`), the pixels a second of every scene drawn as long as it lasts (`pps`), and how many are drawn
 * wider than they last (`widened`).
 */
export type ScenePlaces = { x: readonly number[]; w: readonly number[]; total: number; pps: number; widened: number };

/** Scenes that stand in the same places, whoever worked them out. */
export const samePlaces = (a: ScenePlaces, b: ScenePlaces): boolean =>
  a === b || (a.x.length === b.x.length && a.x.every((x, i) => Math.abs(x - b.x[i]!) + Math.abs(a.w[i]! - b.w[i]!) < 0.01));

/** A scene's length, as a drag of its end leaves it. */
export type SceneLength = { scene: string; seconds: number };

/** What the axis reads of a scene: how long it lasts, and the seconds at its end that the next one is over (0 or none: they stand
 *  one after the other). It holds the strip only up to there, and is seen on under the next. */
export type Lasting = { seconds: number; under?: number };

/** A scene's least width where none is asked for. */
export const SCENE_LEAST = 24;
/** Two widths nearer than this are one width. */
const HAIR = 1e-6;

const usable = (n: number): number => (Number.isFinite(n) && n > 0 ? n : 0);
/** How long a scene holds the strip, for the axis: until it ends, or the next one comes over it. A length that is no length counts as none. */
export const lasting = (scene: Lasting): number => usable(usable(scene.seconds) - usable(scene.under ?? 0));

/** The most frames a transition between two scenes may last: half the shorter, in whole frames. */
export function joinMost(seconds: number, nextSeconds: number, fps: number): number {
  const most = Math.floor((Math.min(seconds, nextSeconds) / 2) * fps + HAIR);
  return most > 0 && most < Infinity ? most : 0;
}

/** Scenes that run into one another by their transitions: each with the seconds of it the next is over, at most what a
 *  transition's chip may last (`joinMost`). The last runs into nothing. */
export function overlapped(scenes: readonly Scene[], fps: number): Lasting[] {
  return scenes.map(({ seconds, join }, i) => ({ seconds, under: Math.min(usable(join ?? 0), joinMost(seconds, scenes[i + 1]?.seconds ?? 0, fps) / fps) }));
}

/**
 * The pixels a second at which scenes of these lengths, none narrower than `least`, are `width` wide together.
 * Whether a scene is held at the least depends only on its length: with the lengths in order there is one place where
 * the held end and the scaled begin, and the scale there is a division. `null` when they are wider than that already.
 */
export function scaleToFill(lengths: readonly number[], width: number, least: number): number | null {
  const longest = [...lengths].sort((a, b) => b - a);
  let scaled = longest.reduce((sum, s) => sum + s, 0);
  for (let count = longest.length; count > 0; count -= 1) {
    const shortest = longest[count - 1]!;
    const pps = scaled > 0 ? (width - (longest.length - count) * least) / scaled : 0;
    if (pps > 0 && shortest * pps >= least - HAIR) return pps;
    scaled -= shortest;
  }
  return null;
}

/** How wide scenes of these lengths are together at a scale, none narrower than `least`. */
export function widthAt(lengths: readonly number[], pps: number, least: number): number {
  return lengths.reduce((sum, s) => sum + Math.max(least, s * pps), 0);
}

/** Scenes placed at a scale that is given: each as wide as it lasts there, none narrower than `least`. */
export function placeAt(scenes: readonly Lasting[], pps: number, least: number): ScenePlaces {
  const x: number[] = [];
  const w: number[] = [];
  // The held and the scaled are summed apart, so where none is held a scene stands at exactly its moment times the scale.
  let held = 0;
  let seconds = 0;
  for (const scene of scenes) {
    const s = lasting(scene);
    x.push(held * least + seconds * pps);
    if (s * pps < least - HAIR) {
      w.push(least);
      held += 1;
    } else {
      w.push(s * pps);
      seconds += s;
    }
  }
  return { x, w, total: held * least + seconds * pps, pps, widened: held };
}

/**
 * Places scenes along a strip `width` pixels wide: each as wide as it lasts, none narrower than `least`, and the whole
 * film as wide as the strip. A strip too narrow to give each its least is made wider: every scene is then the least
 * wide. A film with no length at all shares the strip out evenly.
 */
export function placeScenes(scenes: readonly Lasting[], width: number, least: number = SCENE_LEAST): ScenePlaces {
  const lengths = scenes.map(lasting);
  const floor = usable(least);
  const room = usable(width);
  const longest = lengths.reduce((most, s) => Math.max(most, s), 0);
  if (longest === 0) {
    const each = floor > 0 ? Math.max(floor, room / Math.max(1, scenes.length)) : 0;
    return { x: scenes.map((_, i) => i * each), w: scenes.map(() => each), total: scenes.length * each, pps: 0, widened: each > 0 ? scenes.length : 0 };
  }
  // No room for the least of each: the scale at which the longest only just asks for more than the least.
  return placeAt(scenes, scaleToFill(lengths, room, floor) ?? floor / longest, floor);
}

/** A moment of the film: the scene it is in (its place in the film, from 0) and the seconds into that scene. */
export type FilmMoment = { i: number; t: number };

/** A film read as one length: what it is made of, and the way between a moment and a place on a strip. */
export type FilmAxis = {
  count: number;
  /** When each scene starts, in seconds of the film; one more at the end, the length of the film. */
  starts: readonly number[];
  /** How long the film is. */
  length: number;
  /** The place of a moment `t` seconds into scene `i`. */
  place(i: number, t: number): number;
  /** The scene and the moment in it at a moment of the film; a cut belongs to the scene it opens. */
  momentAt(t: number): FilmMoment;
  /** And back: the moment of the film, never past the end of the scene it is in. */
  timeOf(moment: FilmMoment): number;
  /** The scene and the moment in it at a place on the strip. */
  momentUnder(px: number): FilmMoment;
  /** The frame nearest a moment, inside its scene. */
  onFrame(moment: FilmMoment, fps: number): FilmMoment;
  /** `by` frames on from a moment (or back), through the cuts. */
  step(from: FilmMoment, by: number, fps: number): FilmMoment;
};

/** The last of `edges` (rising, one more than there are scenes) that is not past `n`: the scene that holds it. */
function holder(edges: readonly number[], n: number, count: number): number {
  let lo = 0;
  let hi = count - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (edges[mid]! <= n) lo = mid;
    else hi = mid - 1;
  }
  return Math.max(0, lo);
}

/** Frames of a scene: 0 up to the last that starts before the scene ends. Even a scene of no length has one. */
const framesIn = (seconds: number, fps: number): number => Math.max(1, Math.ceil(seconds * fps - 1e-6));

/** The axis of a film on a strip. */
export function filmAxis(scenes: readonly Lasting[], places: ScenePlaces): FilmAxis {
  const count = Math.min(scenes.length, places.x.length);
  const lengths = scenes.slice(0, count).map(lasting);
  const starts = [0];
  for (const s of lengths) starts.push(starts[starts.length - 1]! + s);
  const length = starts[count]!;
  const none: FilmMoment = { i: 0, t: 0 };

  /** Whole, with what of each is under the next. */
  const wholes = scenes.slice(0, count).map((scene) => usable(scene.seconds));

  const place = (i: number, t: number): number => {
    const s = lengths[i];
    if (s === undefined) return 0;
    // Under the next scene, it stands where the next is by then.
    if (t > s && wholes[i]! > s && i < count - 1) return place(i + 1, Math.min(wholes[i]!, t) - s);
    const share = s > 0 ? Math.min(1, Math.max(0, t / s)) : 0;
    return places.x[i]! + share * places.w[i]!;
  };
  const momentAt = (t: number): FilmMoment => {
    if (!count) return none;
    const at = Math.min(length, Math.max(0, Number.isFinite(t) ? t : 0));
    const i = holder(starts, at, count);
    return { i, t: Math.min(lengths[i]!, at - starts[i]!) };
  };
  const momentUnder = (px: number): FilmMoment => {
    if (!count) return none;
    const at = Math.min(places.total, Math.max(0, Number.isFinite(px) ? px : 0));
    const i = holder(places.x, at, count);
    const w = places.w[i]!;
    return { i, t: w > 0 ? Math.min(1, (at - places.x[i]!) / w) * lengths[i]! : 0 };
  };
  // The film's own end is a moment to stand at, as its frames are; any other scene's end is the next one's first frame.
  const onFrame = ({ i, t }: FilmMoment, fps: number): FilmMoment => {
    const s = lengths[i] ?? 0;
    const at = Math.min(Math.round(t * fps), framesIn(s, fps) - 1) / fps;
    return { i, t: i === count - 1 && s - t < Math.abs(t - at) ? s : at };
  };
  /** The frame a moment of a scene stands on; its end is one past the last (a scene of no length is all first frame). */
  const frameOf = ({ i, t }: FilmMoment, fps: number): number => {
    const s = lengths[i]!;
    const all = framesIn(s, fps);
    return s > 0 && t * fps >= s * fps - 1e-6 ? all : Math.min(all - 1, Math.max(0, Math.round(t * fps)));
  };
  return {
    count,
    starts,
    length,
    place,
    momentAt,
    timeOf: ({ i, t }) => (starts[Math.min(count, i)] ?? 0) + Math.min(wholes[i] ?? 0, Math.max(0, t)),
    momentUnder,
    onFrame,
    step: (from, by, fps) => {
      if (!count) return none;
      let i = Math.min(count - 1, Math.max(0, from.i));
      let { t } = from;
      // Already under the next one, it goes on from there.
      for (; i < count - 1 && wholes[i]! > lengths[i]! && t >= lengths[i]!; i += 1) t -= lengths[i]!;
      let frame = frameOf({ i, t }, fps) + Math.round(by);
      while (frame < 0 && i > 0) {
        i -= 1;
        frame += framesIn(lengths[i]!, fps);
      }
      while (i < count - 1 && frame >= framesIn(lengths[i]!, fps)) {
        frame -= framesIn(lengths[i]!, fps);
        i += 1;
      }
      return onFrame({ i, t: Math.max(0, frame) / fps }, fps);
    },
  };
}

/** The axes already made, by the places they were made for: a moment asked for on every frame adds nothing up again. */
const made = new WeakMap<ScenePlaces, { scenes: readonly Lasting[]; axis: FilmAxis }>();
const axisOf = (scenes: readonly Lasting[], places: ScenePlaces): FilmAxis => {
  const known = made.get(places);
  if (known?.scenes === scenes) return known.axis;
  const axis = filmAxis(scenes, places);
  made.set(places, { scenes, axis });
  return axis;
};

/** The place, in the strip's pixels, of a moment of the film (in seconds from its start). */
export function filmX(scenes: readonly Lasting[], places: ScenePlaces, t: number): number {
  const axis = axisOf(scenes, places);
  const { i, t: within } = axis.momentAt(t);
  return axis.place(i, within);
}

/** The moment of the film (in seconds from its start) at a place on the strip. */
export function filmT(scenes: readonly Lasting[], places: ScenePlaces, px: number): number {
  const axis = axisOf(scenes, places);
  return axis.timeOf(axis.momentUnder(px));
}

/** A text of digits alone, in any script's digits ("30", "３０", "٣٠"), as the number it writes; null for any other. */
function numberIn(text: string): number | null {
  const plain = text.normalize('NFKC');
  if (!/^\p{Nd}+$/u.test(plain)) return null;
  const isDigit = (code: number): boolean => /\p{Nd}/u.test(String.fromCodePoint(code));
  let n = 0;
  for (const char of plain) {
    // A script's ten digits stand together, from its 0 up: how many stand before one is what it is worth.
    let worth = 0;
    while (worth < 9 && isDigit(char.codePointAt(0)! - worth - 1)) worth += 1;
    n = n * 10 + worth;
  }
  return n;
}

/**
 * The scenes a query keeps, by number (the first scene is 1). Digits alone are a scene's number; anything else is
 * looked for in the names, whatever its case and accents, every word of it in any order. A blank query keeps them all.
 */
export function sceneHits(scenes: readonly { name: string }[], query: string): ReadonlySet<number> {
  const asked = query.trim();
  const n = numberIn(asked);
  if (n !== null) return new Set(n >= 1 && n <= scenes.length ? [n] : []);
  const words = foldWords(asked).split(/\s+/).filter(Boolean);
  const kept = new Set<number>();
  scenes.forEach((scene, i) => {
    const name = foldWords(scene.name);
    if (words.every((word) => name.includes(word))) kept.add(i + 1);
  });
  return kept;
}

/** An act over a film, by the places of its first and last scene (from 0). */
export type ActRun = { act: Act; from: number; to: number };

/**
 * The acts as brackets over the film, in its order. Acts are one level, so a scene is under one act at most: where two
 * overlap, the one that starts first keeps the scenes they share. An act is left out when a scene it names is not in
 * the film, when its last stands before its first, or when others have all of its scenes.
 */
export function actRuns(acts: readonly Act[] | undefined, scenes: readonly { id: string }[]): ActRun[] {
  if (!acts?.length) return [];
  const at = new Map(scenes.map((scene, i) => [scene.id, i]));
  const found = acts
    .map((act) => ({ act, from: at.get(act.first) ?? -1, to: at.get(act.last) ?? -1 }))
    .filter((run) => run.from >= 0)
    .sort((a, b) => a.from - b.from);
  const runs: ActRun[] = [];
  let free = 0;
  for (const run of found) {
    // One whose last scene is gone, or stands before its first, holds none.
    const from = Math.max(run.from, free);
    if (from > run.to) continue;
    runs.push({ act: run.act, from, to: run.to });
    free = run.to + 1;
  }
  return runs;
}
