// The transitions between the scenes of a film, as numbers: how long one may be, how far a cut may be moved with them on
// it, when each cut falls as the film plays, and what a cut lands on. Pure functions, safe on a server.
import { beatsIn, offBeat, type Tempo } from '../time/beats.ts';
import type { Ease } from '../time/types.ts';
import { lasting, type Lasting, type Scene, type ScenePlaces } from './scene-places.ts';
import { snap, SNAP_PX } from './snap.ts';
import { INSET } from './timeline-math.ts';

/**
 * The transition after a scene into the next: its kind (one of the application's), its length in frames, its easing.
 * The next scene starts that many frames before this one ends, so for as long both are seen, and the film is that much
 * shorter. 0 frames is a plain cut, which keeps the kind and the easing it had.
 */
export type Join = { scene: string; kind: string; frames: number; ease: Ease };

/** A cut moved: the scene before it and the one after, as the move leaves their lengths (their sum is kept). */
export type CutMove = { scene: string; seconds: number; next: string; nextSeconds: number };

/** A cut of the film: its place (after scene `i`, from 0), the scenes at its two sides, what is on it, and the most frames it may take. */
export type Cut = { i: number; scene: Scene; next: Scene; join: Join | undefined; frames: number; most: number };

/** What float arithmetic leaves of a frame. */
const HAIR = 1e-6;

/** The most frames a transition between two scenes may last: half the shorter, in whole frames. */
export function joinMost(seconds: number, nextSeconds: number, fps: number): number {
  const most = Math.floor((Math.min(seconds, nextSeconds) / 2) * fps + HAIR);
  return most > 0 && most < Infinity ? most : 0;
}

/**
 * The cuts of a film with what is on each. A length that is no whole number of frames is read as the nearest that is,
 * and one longer than its two scenes give (a scene made shorter since) as the most they do.
 */
export function cutsOf(scenes: readonly Scene[], joins: readonly Join[], fps: number): Cut[] {
  const byScene = new Map<string, Join>();
  for (const join of joins) if (!byScene.has(join.scene)) byScene.set(join.scene, join);
  return scenes.slice(0, -1).map((scene, i) => {
    const next = scenes[i + 1]!;
    const join = byScene.get(scene.id);
    const most = joinMost(scene.seconds, next.seconds, fps);
    const frames = Math.round(join?.frames ?? 0);
    return { i, scene, next, join, frames: frames > 0 ? Math.min(frames, most) : 0, most };
  });
}

/** The pixels a second of a scene on the strip: its own, where it is drawn wider than it lasts. */
export function scaleOf({ w }: Pick<ScenePlaces, 'w'>, scenes: readonly Lasting[], i: number): number {
  const scene = scenes[i];
  const seconds = scene ? lasting(scene) : 0;
  return seconds > 0 ? (w[i] ?? 0) / seconds : 0;
}

/**
 * Where a scene ends on the strip's sheet, and how wide the frames it is seen with the next are drawn before that. On a
 * strip of whole scenes they are its own last ones, at its scale. Where the scenes overlap it gives way as the next
 * comes in, so they are the next one's first, at that one's scale, and it ends as far into it.
 */
export function cutAt(places: Pick<ScenePlaces, 'x' | 'w'>, i: number, scenes: readonly Lasting[], frames: number, fps: number, overlap: boolean): { x: number; width: number } {
  const width = (frames / fps) * scaleOf(places, scenes, overlap ? i + 1 : i);
  return { x: INSET + (places.x[i] ?? 0) + (places.w[i] ?? 0) + (overlap ? width : 0), width };
}

/** The list with one transition in it as it is now: in its place, or, new, where its scene stands in the film. */
export function withJoin(joins: readonly Join[], next: Join, scenes: readonly Scene[]): readonly Join[] {
  const at = joins.findIndex((join) => join.scene === next.scene);
  if (at >= 0) return joins.map((join, i) => (i === at ? next : join));
  const place = new Map(scenes.map(({ id }, i) => [id, i]));
  const later = joins.findIndex((join) => (place.get(join.scene) ?? -1) > (place.get(next.scene) ?? 0));
  return later < 0 ? [...joins, next] : [...joins.slice(0, later), next, ...joins.slice(later)];
}

/** What a hand holds of one transition: its scene's, one part of it, and what a cut with none begins from. */
export type JoinHeld = { fresh: Join; part: 'frames' | 'ease' };

/**
 * A list a gesture made, with what the application has changed since it began: what is otherwise in `now` than in `was`,
 * but the part that is in hand, which is as the gesture has it.
 */
export function joinsSince(on: readonly Join[], was: readonly Join[], now: readonly Join[], { fresh, part }: JoinHeld, scenes: readonly Scene[]): readonly Join[] {
  if (was === now) return on;
  const of = (joins: readonly Join[], { scene }: Join): Join | undefined => joins.find((join) => join.scene === scene);
  const list: Join[] = [];
  for (const join of now) {
    const [before, own] = [of(was, join), of(on, join)];
    const held = join.scene === fresh.scene;
    if (own) {
      const keeps = (key: 'kind' | 'frames' | 'ease'): boolean => (held && key === part) || before?.[key] === join[key];
      list.push({ ...join, kind: (keeps('kind') ? own : join).kind, frames: (keeps('frames') ? own : join).frames, ease: (keeps('ease') ? own : join).ease });
    } else if (!held) list.push(join);
    // It had none as the gesture began: what is given is what the gesture made of it, unless more was made of it since.
    else if (join.kind !== fresh.kind || (part === 'frames' ? join.ease !== fresh.ease : join.frames !== fresh.frames)) list.push({ ...join, [part]: fresh[part] });
  }
  // One that is gone from the application's list is gone, unless it is the one the hand has changed.
  return on.reduce<readonly Join[]>((all, own) => {
    const before = of(was, own);
    return of(now, own) || (before && (own.scene !== fresh.scene || own[part] === before[part])) ? all : withJoin(all, own, scenes);
  }, list);
}

/**
 * The fewest frames a scene may last with the transitions at its two ends: twice the longer, since none is longer than
 * half the shorter of its scenes; and never under one.
 */
export function sceneLeast(cuts: readonly Cut[], scene: number): number {
  return Math.max(1, 2 * Math.max(cuts[scene - 1]?.frames ?? 0, cuts[scene]?.frames ?? 0));
}

/** How many frames a cut may go back and on: each of its scenes keeps its fewest, and one already under them loses none. */
export function cutRoom(cuts: readonly Cut[], i: number, fps: number): { back: number; on: number } {
  const cut = cuts[i];
  const spare = (scene: Scene | undefined, at: number): number => Math.max(0, Math.floor((scene?.seconds ?? 0) * fps - sceneLeast(cuts, at) + HAIR));
  return { back: spare(cut?.scene, i), on: spare(cut?.next, i + 1) };
}

/** A length some frames longer or shorter: on its frame where it stood on one, as far off it as it was where it did not. */
function longerBy(seconds: number, frames: number, fps: number): number {
  if (frames === 0) return seconds;
  const now = seconds * fps;
  const whole = Math.round(now);
  return Math.abs(now - whole) < HAIR * fps ? (whole + frames) / fps : seconds + frames / fps;
}

/** A cut `by` frames on (or back): the scene before it gains what the one after it loses. */
export function movedCut({ scene, next }: Pick<Cut, 'scene' | 'next'>, by: number, fps: number): CutMove {
  return { scene: scene.id, seconds: longerBy(scene.seconds, by, fps), next: next.id, nextSeconds: longerBy(next.seconds, -by, fps) };
}

/** When each scene starts as the strip reads it, in seconds of the film; one more at the end. */
export function startsOf(scenes: readonly { seconds: number }[]): number[] {
  const starts = [0];
  for (const { seconds } of scenes) starts.push(starts.at(-1)! + (seconds > 0 && seconds < Infinity ? seconds : 0));
  return starts;
}

/** The transition two lists differ in, as it was and as it is; null when they do not. */
export function changedJoin(from: readonly Join[], to: readonly Join[]): { was: Join | undefined; now: Join } | null {
  for (const now of to) {
    const was = from.find((join) => join.scene === now.scene);
    if (was !== now && (!was || was.kind !== now.kind || was.frames !== now.frames || was.ease !== now.ease)) return { was, now };
  }
  return null;
}

/** How many seconds sooner each cut comes as the film plays than the strip reads it: what the transitions before it take off. */
export function soonerBy(cuts: readonly Cut[], fps: number): number[] {
  let sum = 0;
  return cuts.map(({ frames }) => {
    const before = sum;
    sum += frames / fps;
    return before;
  });
}

/** How long the film plays: its scenes one after another, less what each two are seen together. */
export function filmLength(scenes: readonly { seconds: number }[], cuts: readonly Cut[], fps: number): number {
  return Math.max(0, startsOf(scenes).at(-1)! - cuts.reduce((sum, { frames }) => sum + frames, 0) / fps);
}

/** The keys a drag of a cut reads: ⌃ frees it, ⇧ keeps it off everything but the playhead (no beat is one). */
export type CutKeys = { readonly ctrlKey: boolean; readonly shiftKey: boolean };

/** Where a cut lands, asked for at a moment of the film as it plays: on a beat's own frame within 6 px of one, else where it was asked. */
export function onBeat(t: number, tempo: Tempo | undefined, rules: { pps: number; fps: number; keys: CutKeys }): number {
  const { pps, fps, keys } = rules;
  if (!tempo || !(pps > 0)) return t;
  const reach = SNAP_PX / pps;
  const beats = beatsIn(t - reach, t + reach, tempo).map((beat) => ({ kind: 'beat' as const, t: beat.t }));
  const landed = snap(t, beats, { pps, fps, what: 'cut', keys });
  return landed.kind === 'beat' ? landed.t : t;
}

/** How many frames off its nearest beat each cut falls as the film plays (after it, before it below 0); null without a tempo. */
export function offBeats(cuts: readonly Cut[], starts: readonly number[], tempo: Tempo | undefined, fps: number): number[] | null {
  if (!tempo) return null;
  const sooner = soonerBy(cuts, fps);
  return cuts.map(({ i }) => offBeat((starts[i + 1] ?? 0) - sooner[i]!, tempo, fps));
}
