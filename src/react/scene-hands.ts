'use client';
// What a hand does on a film's strip, outside React: the moment taken along it, a scene made longer or shorter by its
// end, scenes carried to another place. One pointer has one meaning at a time: on the ruler, and for a finger anywhere,
// it holds the moment; a mouse or a pen on a scene opens it, and carries it once it moves; a scene's end is its length;
// a finger held still lifts the scene under it, and then carries it. Each gesture that begins is told as it goes and
// ends once, in its last word or in a cancel. Near a side of the view the strip runs on under the hand. All of it is
// before any click: what is typed elsewhere on the page is kept first, and each begins from the film as it then is.
import { laneThing, type CutRule } from './film-lane.ts';
import { lengthWords } from './film-words.ts';
import { onceLifted, wasAnswered } from './hold.ts';
import { hasCommand } from './match-keys.ts';
import { lasting, type FilmMoment, type Scene, type SceneLength } from './scene-places.ts';
import { carriedShifts, insertBlock, nearestSlot } from './scene-order.ts';
import type { FilmStage } from './scene-stage.ts';
import { INSET } from './timeline-math.ts';
import { keepTyped } from './typing.ts';
import { createPointerDrag, type DragAt, type PointerDragOptions } from './use-pointer-drag.ts';

/** What a moment may be drawn to: which one it is, the scale it is seen at, how far the hand is from any other, and the keys
 *  held, as an event names them. */
export type SceneSnapAt = {
  what: 'playhead' | 'cut';
  /** The scene whose end the cut is, or the one that is open. */
  scene: string;
  /** Pixels a second under the hand: a scene drawn wider than it lasts has a scale of its own; an end is dragged at the film's. */
  pps: number;
  /** How far (px) the hand has to go along the strip to another moment, in seconds of the film: `px(marker) <= 6`. Every scene
   *  has a scale of its own, so beside a cut `pps` is right on one side of it only, and this is on both. */
  px(seconds: number): number;
  fps: number;
  keys: { shiftKey: boolean; altKey: boolean; metaKey: boolean; ctrlKey: boolean };
};
/** Your own snapping: the moment asked about, in seconds of the film, or the one it is drawn to. */
export type SceneSnap = (seconds: number, at: SceneSnapAt) => number;

/** What the hands read, as it is now. */
export type HandsNow = {
  scenes: readonly Scene[];
  fps: number;
  /** The scenes' ends can be dragged; scenes can be carried. */
  trims: boolean;
  orders: boolean;
  open: string;
  snap: SceneSnap | undefined;
  /** "s", and the language numbers are written in. */
  second: string;
  language: string;
  /** The scenes carried when this one is: every chosen one when it is among several, else itself. */
  taken(i: number): readonly number[];
  /** The fewest frames a scene keeps, beside what `lengthOnFrame` leaves it. */
  fewest(i: number): number;
  /** What a lane over the strip asks of the scenes' ends; null with none. */
  rule: CutRule | null;
  onPress(i: number, how: PressHow): void;
  /** And let go where it went down: it was not the start of a drag that takes every chosen one along. */
  onStill(i: number): void;
  /** Whether a press on this scene has nothing to open and no choice to let go of. */
  rests(i: number): boolean;
  /** The moment under the hand: moving, or where it is let go, on a frame. */
  onScrub(moment: FilmMoment, how: 'input' | 'end'): void;
  /** The scrub is given up: the moment is again the one it began at; null: the film had none to show. */
  onBack(from: FilmMoment | null): void;
  onLength(length: SceneLength, from: number, how: 'input' | 'commit' | 'cancel', gesture: string): void;
  /** The scenes a drag has in hand, for as long as it has them: none, it is over. */
  onCarry(carried: readonly number[]): void;
  /** The film's order as it is let go; null: it is put back. */
  onOrder(ids: readonly string[] | null, carried: readonly number[], gesture: string): void;
};

/**
 * A length on a frame, as near to `seconds` as it may be: never under a frame, nor under the transitions it takes part
 * in, nor under the `fewest` frames a view leaves it.
 */
export function lengthOnFrame(scenes: readonly Scene[], i: number, seconds: number, fps: number, fewest = 0): number {
  const joins = Math.max(scenes[i]?.join ?? 0, scenes[i - 1]?.join ?? 0, 0);
  const least = Math.max(1, fewest, Math.ceil(joins * fps - 1e-6));
  return Math.max(least, Math.round(seconds * fps)) / fps;
}

/** What a press on a scene asks for: ⇧ the run up to it, ⌘ (Ctrl) it beside the others, else the scene itself. */
type PressHow = 'open' | 'run' | 'toggle';

/**
 * What went down (`pointer`, its id), on what: the ruler, or a scene (by its place in the film), or an end of one: `end`
 * is then the scene whose length that is, else -1. And whether a hold has lifted the scene.
 */
type Press = { pointer: number; on: Element; ruler: boolean; scene: number; end: number; how: PressHow; finger: boolean; lifted: boolean; rests: boolean };

/** In hand, once it travels: the moment, and the one it began at. */
type Scrub = { kind: 'scrub'; from: FilmMoment | null };
/** The end of a scene, from where on the sheet it was taken (`startX`): its length as it began and as it is, and where it is written. */
type Length = { kind: 'length'; startX: number; scene: number; id: string; from: number; at: number; pps: number; written: Element | null };
/** The scenes carried and those left, the place the one in hand began at, how wide the others before it and all of them are, and where they would stand. */
type Carry = { kind: 'carry'; startX: number; carried: readonly number[]; left: readonly number[]; from: number; before: number; wide: number; slot: number };
type Grab = Scrub | Length | Carry;

/** How near a side of the view the strip runs on, how fast at most (px a frame), and after how much travel. */
const EDGE = 32;
const RUN = 12;
const TRAVEL = 8;

export type SceneHands = {
  /** A pointer goes down on the strip or on the ruler. */
  press(event: PointerEvent, area: HTMLElement): void;
  /** A hold has lifted the scene under the finger: from here on travel carries it. */
  lift(): void;
  /** The scroller lost the pointer. */
  lost(event: PointerEvent): void;
  /** The strip went by under a hand that is still. */
  scrolled(): void;
  /** Ends what goes on, as a cancel. */
  cancel(): void;
  dispose(): void;
  /** A gesture goes on. */
  readonly busy: boolean;
};

export function sceneHands(stage: FilmStage, read: () => HandsNow): SceneHands {
  let pressed: Press | null = null;
  let grab: Grab | null = null;
  let last: DragAt | null = null;
  let loop = 0;
  let loopView: Window | null = null;

  const { camera } = stage;
  /** Where the pointer is on the sheet. */
  const sheetX = (at: { x: number }): number => at.x + stage.scroll();
  /**
   * What is typed anywhere else is kept, and drawn, before a press does anything. It may have been typed for this film:
   * answers where the scene that was pressed stands by now, or -1, when it has gone, or the strip has.
   */
  const keepFirst = (on: Element, scene: number): number => {
    const id = read().scenes[scene]?.id;
    keepTyped(on);
    return stage.scroller ? read().scenes.findIndex((s) => s.id === id) : -1;
  };
  const scaleOf = (i: number): number => {
    const seconds = lasting(camera.drawn[i]!);
    return seconds > 0 ? camera.places.w[i]! / seconds : camera.places.pps;
  };
  const snapped = (seconds: number, under: Pick<SceneSnapAt, 'what' | 'scene' | 'pps' | 'px'>, { shiftKey, altKey, metaKey, ctrlKey }: DragAt): number => {
    const { snap, fps } = read();
    const to = snap?.(seconds, { ...under, fps, keys: { shiftKey, altKey, metaKey, ctrlKey } });
    return to !== undefined && Number.isFinite(to) ? to : seconds;
  };

  // --------------------------------------------------------------------------------------------- the moment
  const scrub = (at: DragAt): FilmMoment => {
    const under = camera.under(sheetX(at));
    const now = read();
    if (!now.snap) return under;
    const seconds = camera.axis.timeOf(under);
    const px = (other: number): number => Math.abs(camera.xOf(camera.axis.momentAt(other)) - camera.xOf(under));
    const to = snapped(seconds, { what: 'playhead', scene: now.open, pps: scaleOf(under.i), px }, at);
    return to === seconds ? under : camera.axis.momentAt(to);
  };

  // --------------------------------------------------------------------------------------------- a length
  const wordsOf = (seconds: number): string => {
    const now = read();
    return lengthWords(seconds, now.second, now.language);
  };
  const drawLength = (g: Length): void => {
    camera.hold(g.scene, g.at);
    stage.paint();
    const words = wordsOf(g.at);
    stage.tag(INSET + camera.places.x[g.scene]! + camera.places.w[g.scene]!, words);
    g.written = stage.tiles.get(g.scene)?.querySelector('.pu-scenes__length') ?? null;
    if (g.written) g.written.textContent = words;
  };
  const takeLength = (scene: number, startX: number): void => {
    const { id, seconds } = read().scenes[scene]!;
    grab = { kind: 'length', startX, scene, id, from: seconds, at: seconds, pps: camera.places.pps, written: null };
    drawLength(grab);
  };
  const length = (g: Length, at: DragAt): void => {
    const now = read();
    if (!(g.pps > 0)) return;
    // The end in hand is where the next scene comes in: before its own last moment, by what of it is under that one.
    const start = (camera.axis.starts[g.scene] ?? 0) - (camera.drawn[g.scene]?.under ?? 0);
    const under = start + g.from + (sheetX(at) - g.startX) / g.pps;
    const own = snapped(under, { what: 'cut', scene: g.id, pps: g.pps, px: (other) => Math.abs(other - under) * g.pps }, at);
    // Where the application's own snapping leaves it alone, a lane over the strip may have something for it to land on.
    const asked = (own === under && now.rule ? now.rule.lands(g.scene, under, { pps: g.pps, keys: at }) : own) - start;
    // A length between two frames is left as it is until the hand asks for another frame.
    const next = Math.round(asked * now.fps) === Math.round(g.from * now.fps) ? g.from : lengthOnFrame(now.scenes, g.scene, asked, now.fps, now.fewest(g.scene));
    if (next === g.at) return;
    g.at = next;
    drawLength(g);
    now.onLength({ scene: g.id, seconds: next }, g.from, 'input', at.gesture);
  };

  // --------------------------------------------------------------------------------------------- the order
  const lift = (scenes: readonly number[]): void => {
    for (const i of scenes) stage.tiles.get(i)?.toggleAttribute('data-lifted', true);
  };
  /** All of them, wherever they stand by now. */
  const layDown = (): void => {
    for (const el of stage.tiles.values()) el.toggleAttribute('data-lifted', false);
  };
  const takeScenes = (scene: number, startX: number): void => {
    const now = read();
    const carried = now.taken(scene);
    const { x, w } = camera.places;
    const wide = (of: readonly number[]): number => of.reduce((sum, i) => sum + w[i]!, 0);
    const block = new Set(carried);
    const left = now.scenes.flatMap((_, i) => (block.has(i) ? [] : [i]));
    grab = { kind: 'carry', startX, carried, left, from: x[scene]!, before: wide(carried.filter((i) => i < scene)), wide: wide(carried), slot: left.filter((i) => i < scene).length };
    now.onCarry(carried);
    stage.sheet?.toggleAttribute('data-carrying', true);
    lift(carried);
  };
  const carry = (c: Carry, at: DragAt): void => {
    const { places } = camera;
    const asked = c.from + sheetX(at) - c.startX - c.before;
    // The block stays on the sheet, or the view would run on past the film.
    const blockAt = Math.min(places.total - c.wide + INSET, Math.max(-INSET, asked));
    c.slot = nearestSlot(c.left.map((i) => places.w[i]!), blockAt);
    stage.shifts = carriedShifts(places, c.carried, blockAt, c.slot);
    stage.paint();
    // A scene that came into view meanwhile is drawn by React without its mark.
    lift(c.carried);
  };

  // --------------------------------------------------------------------------------------------- as it goes
  const draw = (at: DragAt): void => {
    const g = grab;
    if (!g) return;
    if (g.kind === 'scrub') read().onScrub(scrub(at), 'input');
    else if (g.kind === 'length') length(g, at);
    else carry(g, at);
  };
  const runOn = (at: DragAt): number => {
    if (Math.abs(at.dx) < TRAVEL) return 0;
    const before = at.x;
    const after = camera.room - at.x;
    if (before < EDGE) return -RUN * Math.min(1, (EDGE - before) / EDGE);
    return after < EDGE ? RUN * Math.min(1, (EDGE - after) / EDGE) : 0;
  };
  const stopLoop = (): void => {
    if (loop) loopView?.cancelAnimationFrame(loop);
    loop = 0;
  };
  const tick = (): void => {
    loop = 0;
    const by = last && grab ? runOn(last) : 0;
    if (!by || !last) return;
    const was = stage.scroll();
    stage.scrollTo(was + by);
    if (stage.scroll() === was) return;
    draw(last);
    loop = loopView?.requestAnimationFrame(tick) ?? 0;
  };
  const over = (): Grab | null => {
    const g = grab;
    stopLoop();
    pressed = grab = last = null;
    return g;
  };
  /** The strip as React has it, with nothing held; what it is told next is drawn over it in the same frame. */
  const letGo = (g: Grab): void => {
    if (g.kind === 'length') {
      camera.hold(g.scene, null);
      stage.tag(null);
      const scene = read().scenes.find(({ id }) => id === g.id);
      if (g.written && scene) g.written.textContent = wordsOf(scene.seconds);
    }
    if (g.kind === 'carry') {
      stage.sheet?.toggleAttribute('data-carrying', false);
      layDown();
      stage.shifts = null;
      read().onCarry([]);
    }
  };

  /** The ruler's press is the moment's; so is a finger's that travels before a hold, wherever on the strip it went down. */
  const isMoment = (p: Press): boolean => p.ruler || (p.finger && !p.lifted);
  /** Let go where it went down. */
  const tap = (p: Press, at: DragAt): void => {
    // A hold has opened a menu: held this long it is no press on the strip, whoever answered it. Nor is a tap on what a
    // lane draws over it.
    if (wasAnswered(p.pointer) || laneThing(p.on)) return;
    const under = camera.under(sheetX(at));
    const scene = keepFirst(p.on, p.finger ? under.i : p.scene);
    if (scene < 0) return;
    const now = read();
    // Under a finger a tap is the moment, in the scene that was under it.
    if (p.finger) return now.onScrub(camera.axis.onFrame({ i: scene, t: under.t }, now.fps), 'end');
    // An end pressed and let go is a press on its scene; a scene heard its own as the pointer went down.
    if (p.end >= 0) now.onPress(scene, p.how);
    if (p.how === 'open') now.onStill(scene);
    // The scene that is open already: a press on it is the moment too.
    if (p.rests) now.onScrub(camera.axis.onFrame({ i: scene, t: under.t }, now.fps), 'end');
  };

  const options: PointerDragOptions = {
    accept() {
      const p = pressed!;
      // Nor does a finger drag anything under a menu its hold has opened.
      if (p.finger && !p.lifted && wasAnswered(p.pointer)) return false;
      if (isMoment(p) || p.end >= 0) return true;
      // Scenes are carried while there is another place for them.
      const now = read();
      return now.orders && now.taken(p.scene).length < now.scenes.length;
    },
    onStart(at) {
      const p = pressed!;
      last = at;
      const startX = sheetX(at) - at.dx;
      if (isMoment(p)) grab = { kind: 'scrub', from: stage.moment };
      else if (p.end >= 0) takeLength(p.end, startX);
      else takeScenes(p.scene, startX);
    },
    onMove(at) {
      last = at;
      draw(at);
      if (!loop && runOn(at)) loop = loopView?.requestAnimationFrame(tick) ?? 0;
    },
    onEnd(at) {
      const p = pressed!;
      const g = over();
      if (!g) return tap(p, at);
      const now = read();
      if (g.kind === 'scrub') {
        now.onScrub(camera.axis.onFrame(scrub(at), now.fps), 'end');
      } else if (g.kind === 'length') {
        letGo(g);
        if (g.at === g.from) restore(g, at.gesture);
        else now.onLength({ scene: g.id, seconds: g.at }, g.from, 'commit', at.gesture);
      } else {
        const ids = now.scenes.map((s) => s.id);
        const next = insertBlock(ids, new Set(g.carried.map((i) => ids[i]!)), g.slot);
        const same = next.every((id, i) => id === ids[i]);
        now.onOrder(same ? null : next, g.carried, at.gesture);
        letGo(g);
      }
    },
    onCancel(gesture) {
      const g = over();
      if (!g) return;
      if (g.kind === 'scrub') {
        read().onBack(g.from);
      } else if (g.kind === 'length') {
        letGo(g);
        restore(g, gesture);
      } else {
        read().onOrder(null, g.carried, gesture);
        letGo(g);
      }
    },
  };
  const restore = (g: Length, gesture: string): void => {
    stage.paint();
    read().onLength({ scene: g.id, seconds: g.from }, g.from, 'cancel', gesture);
  };

  // A finger on the ruler waits, as anywhere on the strip: held still, it asks for the menu.
  const engine = createPointerDrag(() => ({ ...options, fromPress: pressed?.ruler === true && !pressed.finger, afterHold: pressed?.lifted === true, touchAction: 'none' }));

  return {
    press(event, area) {
      if (grab) return;
      const view = area.ownerDocument.defaultView;
      const on = event.target as Element;
      // ⌃ with a press is a Mac's right click: the menu's.
      if (!view || event.button !== 0 || !camera.axis.count || (event.ctrlKey && hasCommand(area.ownerDocument))) return;
      const box = area.getBoundingClientRect();
      const scale = area.offsetWidth > 0 && box.width > 0 ? box.width / area.offsetWidth : 1;
      const { i } = camera.under((event.clientX - box.left) / scale + stage.scroll());
      const finger = event.pointerType === 'touch';
      const ruler = on.closest('.pu-scenes__ruler') !== null;
      // A mouse's press acts as it goes down, on the ruler as a drag; a finger's as it lifts.
      const scene = finger || ruler ? i : keepFirst(on, i);
      if (scene < 0) return;
      const now = read();
      // An end is its scene's length; the start of a scene is the end of the one before it.
      const grip = now.trims && !finger ? on.closest('[data-pu-grip]')?.getAttribute('data-pu-grip') : undefined;
      const end = grip === 'start' ? scene - 1 : grip ? scene : -1;
      const how: PressHow = event.shiftKey ? 'run' : event.metaKey || event.ctrlKey ? 'toggle' : 'open';
      const rests = !finger && !ruler && end < 0 && how === 'open' && now.rests(scene);
      pressed = { pointer: event.pointerId, on, ruler, scene, end, how, finger, lifted: false, rests };
      if (!finger && !ruler && end < 0) now.onPress(scene, how);
      loopView = view;
      engine.press(event, area);
    },
    lift() {
      const p = pressed;
      if (!p || p.end >= 0 || grab) return;
      p.lifted = true;
      lift(read().taken(p.scene));
      // Let go where it was held, or taken away by the system: it lies down again. Carried, the carry's end does it.
      onceLifted(loopView, () => !grab && layDown());
    },
    lost: engine.lost,
    scrolled() {
      if (grab && last && !loop) draw(last);
    },
    cancel() {
      engine.cancel();
      pressed = null;
    },
    dispose() {
      stopLoop();
      engine.dispose();
      pressed = grab = null;
    },
    get busy() {
      return grab !== null;
    },
  };
}
