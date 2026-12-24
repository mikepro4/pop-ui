'use client';
// What a hand does on the cuts of a film, outside React: a chip's edge makes its transition longer or shorter, its body
// moves the cut, both in whole frames. A mouse or a pen drags what it presses; a finger drags only what a tap has
// chosen, so one on its way along the strip never takes a cut with it. Keys held down step the same two things, drawn
// and told from the same place.
//
// While a cut is in hand its two scenes are drawn as long as it would leave them, and nothing after them moves. Each
// gesture is told as it goes and ends once; one that never came to another frame is told nothing. A tap acts before its
// click: what is typed elsewhere on the page is kept first.
import { announce } from './announce.ts';
import type { FilmLane } from './film-lane.ts';
import { lengthWords } from './film-words.ts';
import type { SceneSnapAt } from './scene-hands.ts';
import { clamp } from './timeline-math.ts';
import { cutAt, cutRoom, scaleOf, cutsOf, movedCut, type Cut, type CutMove } from './transition-math.ts';
import type { TransitionsMessages } from './transitions-messages.ts';
import { keepTyped } from './typing.ts';
import { createPointerDrag, type DragAt } from './use-pointer-drag.ts';

type How = 'input' | 'commit' | 'cancel';

/** What the hands read, as it is now. */
export type JoinsNow = {
  lane: FilmLane;
  cuts: readonly Cut[];
  /** The scene whose cut is chosen. */
  chosen: string | null;
  /** The transitions can be made longer; the cuts can be moved. */
  lengthens: boolean;
  moves: boolean;
  words: TransitionsMessages;
  /** Where the cut after a scene (by its place) lands, asked for at a moment of the film as the strip reads it. */
  lands(i: number, seconds: number, at: Pick<SceneSnapAt, 'pps' | 'keys'>): number;
  /** A drag begins: whatever else has the transitions in hand ends first. */
  onBegin(): void;
  /** A finger tapped a chip. */
  onTap(scene: string): void;
  /** A mouse pressed a chip that was chosen already, and let go of it where it was. */
  onAgain(scene: string): void;
  onFrames(scene: string, frames: number, how: How, gesture: string): void;
  onCut(cut: CutMove, from: CutMove, how: How, gesture: string): void;
};

/** What is in hand: the end of a transition, or its cut, `by` frames from where it began and never past its room. */
type Held = { what: 'edge' | 'cut'; cut: Cut; by: number; back: number; on: number; told: boolean };
/** The press a drag may come of, and what it follows once it has: the scale at the press, and where the view stood. */
type Grab = { on: Element; scene: string; edge: boolean; finger: boolean; again: boolean; view: Window; inView: number; from: number; pps: number; scroll: number };

/** How near a side of the view the strip runs on, how fast at most (px a frame), and after how much travel: as for its scenes. */
const EDGE = 32;
const RUN = 12;
const TRAVEL = 8;

export type JoinHands = {
  /** A pointer goes down on a chip, or on the edge of one; `again`, a mouse on one it had chosen before. */
  press(event: PointerEvent, chip: HTMLElement, scene: string, edge: boolean, again?: boolean): void;
  /** The chip lost the pointer. */
  lost(event: PointerEvent): void;
  /** Keys: an edge or a cut taken `by` frames from where the gesture began. A commit alone is a whole gesture. */
  step(what: 'edge' | 'cut', scene: string, by: number, how: How, gesture: string): void;
  /** How far either may be taken, back and on: from where it stands, or from where the gesture in hand began. */
  room(what: 'edge' | 'cut', scene: string): { back: number; on: number };
  /** The strip went by under a hand that is still. */
  scrolled(): void;
  cancel(): void;
  dispose(): void;
  /** A pointer has hold of one. */
  readonly busy: boolean;
  readonly held: { readonly what: 'edge' | 'cut'; readonly scene: string } | null;
};

export function joinHands(read: () => JoinsNow): JoinHands {
  let grab: Grab | null = null;
  let held: Held | null = null;
  let busy = false;
  let last: DragAt | null = null;
  let loop = 0;

  const cutOf = (scene: string): Cut | undefined => read().cuts.find((cut) => cut.scene.id === scene);
  const roomOf = (what: Held['what'], cut: Cut): { back: number; on: number } =>
    what === 'cut' ? cutRoom(read().cuts, cut.i, read().lane.fps) : { back: cut.frames, on: cut.most - cut.frames };
  /** How far what is in hand may be taken from where it began, by the film as it is now: a scene of it may have been made
   *  shorter meanwhile, or the transition beside it longer. */
  const limit = (g: Held): void => {
    const cut = cutOf(g.cut.scene.id);
    if (!cut) return;
    if (g.what === 'edge') {
      g.on = cut.most - g.cut.frames;
      return;
    }
    // The two scenes at a cut in hand may be given as long as it has them now: its room is counted from where it began.
    const { cuts, lane } = read();
    const scenes = [cuts[0]!.scene, ...cuts.map(({ next }) => next)].map((scene) => [g.cut.scene, g.cut.next].find(({ id }) => id === scene.id) ?? scene);
    Object.assign(g, cutRoom(cutsOf(scenes, cuts.flatMap(({ join }) => join ?? []), lane.fps), cut.i, lane.fps));
  };
  const begin = (what: Held['what'], scene: string): Held | null => {
    const cut = cutOf(scene);
    held = cut ? { what, cut, by: 0, ...roomOf(what, cut), told: false } : null;
    return held;
  };

  // --------------------------------------------------------------------------------------------- drawing
  /** How long the two scenes at a cut last, written on their tiles. */
  const writeLengths = ({ i }: Cut, seconds: readonly [number, number]): void => {
    const { stage, second, language } = read().lane;
    seconds.forEach((s, n) => {
      const el = stage.tiles.get(i + n)?.querySelector('.pu-scenes__length');
      if (el) el.textContent = lengthWords(s, second, language);
    });
  };
  const draw = (g: Held): void => {
    const { lane, words } = read();
    const { stage, second, language, fps, overlap } = lane;
    const { camera } = stage;
    const { i } = g.cut;
    if (g.what === 'edge') {
      const { scene } = cutOf(g.cut.scene.id) ?? g.cut;
      const frames = g.cut.frames + g.by;
      // Where the scenes overlap the next one comes in with the edge: the strip goes with it, at the scale it was taken at.
      if (overlap) {
        camera.hold(i, scene.seconds, undefined, frames / fps);
        stage.paint();
      }
      const at = cutAt(camera.places, i, camera.drawn, frames, fps, overlap);
      return stage.tag(at.x - at.width / 2, g.by === g.on ? words.atMost(frames) : frames ? words.frames(frames) : words.cut);
    }
    const to = movedCut(g.cut, g.by, fps);
    camera.hold(i, to.seconds, to.nextSeconds);
    stage.paint();
    writeLengths(g.cut, [to.seconds, to.nextSeconds]);
    // A scene that can give no more says so where its length stands: why the cut goes no farther that way.
    const said = (seconds: number, least: boolean): string => (least ? words.atLeast(lengthWords(seconds, second, language)) : lengthWords(seconds, second, language));
    stage.tag(cutAt(camera.places, i, camera.drawn, g.cut.frames, fps, overlap).x, words.cutBy(g.by, said(to.seconds, g.by === -g.back), said(to.nextSeconds, g.by === g.on)));
  };

  // --------------------------------------------------------------------------------------------- as it goes
  const tell = (g: Held, how: How, gesture: string): void => {
    const now = read();
    const by = how === 'cancel' ? 0 : g.by;
    if (g.what === 'edge') return now.onFrames(g.cut.scene.id, g.cut.frames + by, how, gesture);
    const { fps } = now.lane;
    now.onCut(movedCut(g.cut, by, fps), movedCut(g.cut, 0, fps), how, gesture);
  };
  const take = (g: Held, asked: number, gesture: string): void => {
    limit(g);
    const by = clamp(Math.round(asked), -g.back, g.on);
    if (by === g.by) return;
    g.by = by;
    g.told = true;
    draw(g);
    tell(g, 'input', gesture);
    if (grab?.finger) grab.view.navigator?.vibrate?.(8);
    if (g.what === 'edge' && by === g.on) announce(read().words.atMost(g.cut.frames + by), read().lane.stage.scroller?.ownerDocument);
  };
  const end = (how: 'commit' | 'cancel', gesture: string): void => {
    const g = held;
    held = null;
    if (!g) return;
    const { lane } = read();
    const { stage } = lane;
    stage.tag(null);
    // The strip as it is given, with nothing held; what is told next is drawn over it in the same frame.
    if (g.what === 'cut' || lane.overlap) stage.camera.hold(g.cut.i, null);
    if (g.what === 'cut') {
      const { scene, next } = cutOf(g.cut.scene.id) ?? g.cut;
      writeLengths(g.cut, [scene.seconds, next.seconds]);
    }
    // What it came to may be past what the film gives by now; and what never moved is left as it is.
    limit(g);
    if (g.by !== 0) g.by = clamp(g.by, -g.back, g.on);
    if (how === 'commit' && g.by !== 0) return tell(g, 'commit', gesture);
    stage.paint();
    if (g.told) tell(g, 'cancel', gesture);
  };

  // ---------------------------------------------------------------------------------------------- a pointer
  let followed = 0;
  const follow = (at: DragAt): void => {
    const { lane, lands } = read();
    const g = held;
    if (!g || !grab || !(grab.pps > 0)) return;
    followed = lane.stage.scroll();
    const seconds = (at.dx + followed - grab.scroll) / grab.pps;
    const { shiftKey, altKey, metaKey, ctrlKey } = at;
    // Drawn to the left an edge goes away from its cut: the transition is longer.
    take(g, (g.what === 'edge' ? -seconds : lands(g.cut.i, grab.from + seconds, { pps: grab.pps, keys: { shiftKey, altKey, metaKey, ctrlKey } }) - grab.from) * lane.fps, at.gesture);
  };
  /** How far the strip goes on in a frame under a hand near its side, while what it holds can still go that way. */
  const runOn = (at: DragAt): number => {
    if (!grab || !held || Math.abs(at.dx) < TRAVEL) return 0;
    const before = grab.inView + at.dx;
    const after = read().lane.stage.camera.room - before;
    const by = before < EDGE ? -RUN * Math.min(1, (EDGE - before) / EDGE) : after < EDGE ? RUN * Math.min(1, (EDGE - after) / EDGE) : 0;
    const on = held.what === 'edge' ? by < 0 : by > 0;
    const { by: gone, back, on: most } = held;
    return by && (on ? gone < most : gone > -back) ? by : 0;
  };
  const tick = (): void => {
    loop = 0;
    const by = last ? runOn(last) : 0;
    if (!by || !last) return;
    const { stage } = read().lane;
    const was = stage.scroll();
    stage.scrollTo(was + by);
    if (stage.scroll() === was) return;
    follow(last);
    loop = grab?.view.requestAnimationFrame(tick) ?? 0;
  };
  const over = (): void => {
    if (loop) grab?.view.cancelAnimationFrame(loop);
    loop = 0;
    last = null;
    busy = false;
  };

  const engine = createPointerDrag(() => ({
    touchAction: 'none',
    accept: () => {
      const now = read();
      if (!grab || now.lane.busy() || (grab.finger && now.chosen !== grab.scene)) return false;
      return grab.edge ? now.lengthens : now.moves;
    },
    onStart: () => {
      const now = read();
      if (!grab) return false;
      now.onBegin();
      const g = begin(grab.edge ? 'edge' : 'cut', grab.scene);
      if (!g) return false;
      const { stage } = now.lane;
      const { camera } = stage;
      const { i } = g.cut;
      grab.from = camera.axis.starts[i + 1] ?? 0;
      grab.scroll = stage.scroll();
      // A scene may be drawn wider than it lasts: its own transition is measured at its own scale.
      grab.pps = grab.edge ? scaleOf(camera.places, camera.drawn, i) : camera.places.pps;
      busy = true;
      draw(g);
      return true;
    },
    onMove: (at) => {
      last = at;
      follow(at);
      if (!loop && runOn(at)) loop = grab?.view.requestAnimationFrame(tick) ?? 0;
    },
    onEnd: (at, moved) => {
      const g = grab;
      over();
      grab = null;
      if (moved) return end('commit', at.gesture);
      if (!g?.finger && !g?.again) return;
      keepTyped(g.on);
      // What was typed may have been the scene's, and have taken it away.
      if (cutOf(g.scene)) read()[g.finger ? 'onTap' : 'onAgain'](g.scene);
    },
    onCancel: (gesture) => {
      over();
      grab = null;
      end('cancel', gesture);
    },
    // A hold that was answered, by its own menu or by what is round the film, moves nothing as the finger goes on.
    onLapse: () => {
      grab = null;
    },
  }));

  return {
    press(event, chip, scene, edge, again = false) {
      const view = chip.ownerDocument.defaultView;
      const { scroller } = read().lane.stage;
      if (!busy && view && scroller) {
        const box = scroller.getBoundingClientRect();
        const scale = scroller.offsetWidth > 0 && box.width > 0 ? box.width / scroller.offsetWidth : 1;
        grab = { on: event.target as Element, scene, edge, finger: event.pointerType === 'touch', again, view, inView: (event.clientX - box.left) / scale, from: 0, pps: 0, scroll: 0 };
      }
      engine.press(event, chip);
    },
    lost: engine.lost,
    step(what, scene, by, how, gesture) {
      if (busy) return;
      const g = held?.what === what && held.cut.scene.id === scene ? held : begin(what, scene);
      if (!g) return;
      if (how === 'input') return take(g, by, gesture);
      g.by = how === 'commit' ? by : 0;
      end(how, gesture);
    },
    room(what, scene) {
      if (held?.what === what && held.cut.scene.id === scene) {
        limit(held);
        const { back, on } = held;
        return { back, on };
      }
      const cut = cutOf(scene);
      return cut ? roomOf(what, cut) : { back: 0, on: 0 };
    },
    scrolled() {
      if (busy && last && !loop && read().lane.stage.scroll() !== followed) follow(last);
    },
    cancel() {
      engine.cancel();
      if (!busy) grab = null;
    },
    dispose() {
      over();
      engine.dispose();
      grab = null;
      held = null;
    },
    get busy() {
      return busy;
    },
    get held() {
      return held && { what: held.what, scene: held.cut.scene.id };
    },
  };
}
