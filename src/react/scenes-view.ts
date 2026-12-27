'use client';
// The whole film: its scenes on one strip as long as they last, each a target of its own however short it is, under
// their acts and a ruler that reads time through every scene's scale. A press opens a scene, a scrub crosses from one
// into the next, an end is a length, a drag puts scenes into another order, and Find goes to one by its number or its
// name. In a Timeline it stands in place of the rows and is seen through the timeline's own zoom; alone it is a strip
// with its own ruler and playhead.
//
// One axis (scene-places.ts) says where a moment is and which moment is at a place, for everything here. What follows
// a hand is written straight to the elements (scene-stage.ts, scene-hands.ts); React draws the same where it rests.
import { Children, createElement as h, isValidElement, useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties, type JSX, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type ReactNode, type Ref } from 'react';
import { FitIcon, PlusIcon } from '../icons/icons.ts';
import type { Tempo } from '../time/beats.ts';
import type { TimeClock } from '../time/types.ts';
import { announce } from './announce.ts';
import { Button } from './button.ts';
import { HOLD_MOST, useCommitHold } from './commit-hold.ts';
import { useTouchScope } from './density.ts';
import { FilmLaneContext, laneThing, OverStripContext, type CutRule, type FilmLane, type FilmPlace } from './film-lane.ts';
import { aboutWords, lengthWords, whenWords } from './film-words.ts';
import { FoldStrip } from './fold-strip.ts';
import { nextGesture } from './gesture.ts';
import { useLanguage } from './language.ts';
import { useLessMotion } from './live-limit.ts';
import { askKeys } from './match-keys.ts';
import { neverTheBrowsers } from './menu-host.ts';
import type { MenuEntry } from './menu.ts';
import { useMessages } from './messages-provider.ts';
import { MapContext, NONE, type MapSource, type MapView } from './minimap-source.ts';
import { isMenuKey, menuNamed, partMenu, placeAt, placeOf, type MenuPlace } from './part-menu.ts';
import { joinRefs, ownEvents, useBrowserLayoutEffect } from './parts.ts';
import { peekTeller } from './peek.ts';
import { SceneActs } from './scene-acts.ts';
import { SceneAsk } from './scene-asks.ts';
import type { FilmAnchor } from './scene-camera.ts';
import { FindField, SceneSheets } from './scene-find.ts';
import { lengthOnFrame, sceneHands, type HandsNow, type SceneSnap } from './scene-hands.ts';
import { inPlaceOf, stepBlock } from './scene-order.ts';
import { actRuns, filmAxis, lasting as holding, overlapped, placeScenes, SCENE_LEAST, sceneHits, type Act, type ActRun, type FilmMoment, type Lasting, type Scene, type SceneLength, type ScenePlaces } from './scene-places.ts';
import { makeRoom, type Stood } from './scene-room.ts';
import { readyRuns, SceneRuler } from './scene-ruler.ts';
import { filmStage, type FilmStage } from './scene-stage.ts';
import { readinessOf, readySaid, SceneTile, type SceneReady, type ScenePictureState } from './scene-tile.ts';
import { SceneTip, type TipWords } from './scene-tip.ts';
import { useScenesMessages } from './scenes-messages.ts';
import { TimelineContext, useMoment, useTimeline, type TimelinePlace } from './timeline-context.ts';
import { useTimelineWords } from './timeline-messages.ts';
import { INSET, timecode } from './timeline-math.ts';
import type { Commit } from './types.ts';
import { useLongPress } from './use-long-press.ts';
import { useLatest } from './use-pointer-drag.ts';
import { useTouchView } from './use-touch-view.ts';
import { useTrackpad } from './use-trackpad.ts';

export type ScenesViewProps = {
  scenes: readonly Scene[];
  /** The scene that is open: its layers are the Timeline's rows, its length the Timeline's length. */
  open: string;
  /**
   * Open this scene. One opened later than the next drawing (a route, a round trip) has 400 ms, or the `ms` of
   * <HoldCommits>: until then the playhead waits where it was put, and after it goes back to the scene that is open.
   */
  onOpen(id: string): void;
  /** Runs of scenes with a name, by the ids of their first and last scene. One level. */
  acts?: readonly Act[];
  /**
   * The scenes run into one another: each `join` is a stretch where the next scene is already there, so the film is shorter
   * than its scenes together by every one of them, and the strip, its ruler, the map and every moment told are that film's.
   * A scene then holds the strip up to where the next comes in; its own length is still all of it. A `join` counts for at
   * most half the shorter of its two scenes, as a transition's chip does (`joinMost`), and a scene is made no shorter than
   * twice its transitions. Default: they stand one after the other, and a `join` only keeps a scene from being made too short.
   */
  overlap?: boolean;
  /** The least a scene is drawn, in px. Default 24 (46 under touch, 44 as drawn); 0 draws every scene as long as it lasts. */
  least?: number;
  /**
   * Your picture of a scene, drawn behind its words. Told whether it may play (inside a LiveLimit), whether it is
   * near the view (240 px; draw nothing else) and how wide it is drawn. Asked for whatever `ready` says: of a scene on
   * its way give the still, or nothing (null) while there is none. An element is taken for a still, though its component
   * may draw nothing yet. Keep it the same function between renders, and give another once a still has come: with the same
   * one, a tile may not ask again.
   */
  picture?(scene: Scene, state: ScenePictureState): ReactNode;
  /** Where a scene's number, name and length stand once it has a picture: 'over' it, on a shade (the default), or 'under'
   *  it, on the tile's ground, where nothing of the picture lies behind them. */
  names?: 'over' | 'under';
  /** How ready each scene is, by id; one that is not named is ready. Left out, nothing is said of it. The open one is the
   *  one that is waited for: its ring breathes. */
  ready?: Readonly<Record<string, SceneReady>>;
  selected?: readonly string[];
  defaultSelected?: readonly string[];
  /** The scenes chosen together, in the film's order; none when only the open one is left. The keys act on them, whether
   *  the open one is among them or not (⌘ and a press takes it out, and another may be opened since). Under a finger there is
   *  no way to choose several yet. */
  onSelect?(ids: string[]): void;
  /** A scene's end dragged: an input a frame, one commit, or a cancel. Left out, the ends do nothing. */
  onLengthInput?(length: SceneLength, gesture: string): void;
  onLengthCommit?(commit: Commit<SceneLength>): void;
  onLengthCancel?(from: SceneLength, gesture: string): void;
  /**
   * Scenes put elsewhere: every id in the film's new order. Left out, a scene cannot be carried. An act is held by its two end
   * scenes alone: carry one of them away and the act stretches after it, over the acts between, which are then not drawn;
   * take one out and the act is not. Whoever moves or deletes such a scene gives its act another end.
   */
  onOrderCommit?(commit: Commit<readonly string[]>): void;
  onOrderCancel?(gesture: string): void;
  /** Adds a scene after one; '' in a film that has none. */
  onAdd?(after: string): void;
  onRename?(id: string, commit: Commit<string>): void;
  /** One act on every scene chosen. Return `false` from onRemove to keep them: they can be asked for again at once. */
  onDuplicate?(ids: readonly string[]): void;
  onRemove?(ids: readonly string[]): void;
  /** Cuts a scene in two, `t` seconds into it. */
  onSplit?(scene: string, t: number): void;
  /** The field that finds or goes to a scene. 'auto' (the default): past 12 scenes, and for as long as it is in use. */
  find?: boolean | 'auto';
  /** Your own snapping: the moment a cut or the playhead is drawn to, given the one under the hand (seconds of the film). */
  snap?: SceneSnap;
  /** The film's beat, in the seconds it plays: a TransitionLane sets each cut against it, and a cut moved near a beat lands on it. */
  tempo?: Tempo;
  /** Changes a scene's menu: given POP UI's lines, returns the ones to show, or null for none. */
  menu?(scene: Scene, lines: readonly MenuEntry[]): readonly MenuEntry[] | null;
  /** The live moment of a scrub, in seconds of the film: in a Timeline too, whose own is the open scene's. */
  onTimeInput?(seconds: number): void;
  /**
   * The moment under a mouse that rests on the ruler or the strip, in seconds of the film: at most once a frame, and only as
   * it changes; null at once as it leaves or a press begins, and as the timeline is folded. It draws nothing by itself. In a
   * Timeline too: its own `onPeek` is of the rows, which this stands in place of.
   */
  onPeek?(seconds: number | null): void;
  /** Outside a Timeline: the moment, in seconds of the film; what moves it; its frames a second (30); a player's clock. */
  time?: number;
  onTime?(seconds: number, how: 'scrub' | 'jump' | 'step' | 'key'): void;
  fps?: number;
  clock?: TimeClock;
  /** Its accessible name. */
  label?: string;
  /** A TransitionLane, over the seams of the strip; a Minimap: under the strip, over it under a finger. */
  children?: ReactNode;
  ref?: Ref<HTMLDivElement>;
};

/** Drawn this wide until it is measured, as the Timeline's lanes are. */
const ROOM = 760;
/** Find is shown past this many scenes. */
const MANY = 12;
/** How far beyond the view tiles are drawn and pictures are near, and the steps both are counted in. */
const DRAWN = 480;
const NEAR = 240;
const STEP = 80;
/** How long scenes take to settle where they were let go. */
const SETTLE_MS = 140;
/** Two moments heard nearer together than this, one after the other, are a film that plays. */
const PLAYS_MS = 250;
/** Where the Timeline keeps what this view leaves for its return. */
const KEPT = 'scenes';

/** A length read from the stylesheet, or the fallback where it cannot be read. */
function cssPx(el: Element, name: string, fallback: number): number {
  const n = parseFloat(el.ownerDocument.defaultView?.getComputedStyle(el).getPropertyValue(name) ?? '');
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

/** Whether a child says of itself (`filmPlace` on its component) that it is drawn over the strip. */
const isOver = (child: ReactNode): boolean => isValidElement(child) && (child.type as { filmPlace?: FilmPlace }).filmPlace === 'strip';

type Placed = { places: ScenePlaces; zoom: number; most: number };
const placedNow = (stage: FilmStage): Placed => ({ places: stage.camera.places, zoom: stage.camera.zoom, most: stage.camera.most });

/** The scenes drawn (from, to) and those near enough for a picture, by their places in the film. */
type Seen = { from: number; to: number; nearFrom: number; nearTo: number };
function seenNow(stage: FilmStage): Seen {
  const { camera } = stage;
  const start = stage.scroll();
  const end = start + camera.room;
  const at = (x: number): number => camera.under(x).i;
  // Counted in steps, so that a scroll does not draw at every pixel: outward for what is drawn, and inward for what is
  // near, so that nothing past 240 px ever is.
  const out = (x: number, round: (n: number) => number): number => round(x / STEP) * STEP;
  return { from: at(out(start - DRAWN, Math.floor)), to: at(out(end + DRAWN, Math.ceil)), nearFrom: at(out(start - NEAR, Math.ceil)), nearTo: at(out(end + NEAR, Math.floor)) };
}

function ScenesViewBase(props: ScenesViewProps): JSX.Element | null {
  const tl = useTimeline();
  // (It asks the bus for the moment, and is drawn again as the one at rest is another.)
  useMoment();
  const messages = useMessages();
  const words = useScenesMessages();
  const language = useLanguage();
  const second = useTimelineWords().secondsShort;
  const lessMotion = useLessMotion();
  const base = useId();
  const latest = useLatest(props);
  const folded = tl?.folded ?? false;
  const fps = tl?.fps ?? (props.fps !== undefined && Number.isFinite(props.fps) && props.fps > 0 ? props.fps : 30);

  const root = useRef<HTMLDivElement | null>(null);
  const rootRef = useMemo(() => joinRefs<HTMLDivElement | null>(root, props.ref), [props.ref]);
  const scroller = useRef<HTMLDivElement | null>(null);
  const strip = useRef<HTMLDivElement | null>(null);
  const page = (): Document | undefined => root.current?.ownerDocument;
  const touch = useTouchScope(() => root.current);
  const [, setDrawn] = useState(0);
  const redraw = useCallback(() => setDrawn((n) => n + 1), []);

  // ---------------------------------------------------------------------------------------------- the scenes
  // As they are given, or as the last commit left them while a store that applies it late is silent (<HoldCommits>).
  const kept = useCommitHold<readonly { id: string; seconds: number }[]>(() => page()?.defaultView);
  const given = useMemo(() => props.scenes.map(({ id, seconds }) => ({ id, seconds })), [props.scenes]);
  const lasting = kept.read(given);
  const scenes = useMemo<readonly Scene[]>(() => {
    if (lasting === given) return props.scenes;
    const byId = new Map(props.scenes.map((scene) => [scene.id, scene]));
    return lasting.flatMap(({ id, seconds }) => {
      const scene = byId.get(id);
      return scene ? [scene.seconds === seconds ? scene : { ...scene, seconds }] : [];
    });
  }, [props.scenes, given, lasting]);
  const count = scenes.length;
  const indexOf = useMemo(() => new Map(scenes.map((scene, i) => [scene.id, i])), [scenes]);
  const runs = useMemo(() => actRuns(props.acts, scenes), [props.acts, scenes]);
  const openAt = indexOf.get(props.open) ?? -1;
  /** The scenes as the axis reads them, and the film as it is drawn now, for what React writes: the strip's own axis has other scenes only once they are drawn. */
  const timed = useMemo<readonly Lasting[]>(() => (props.overlap ? overlapped(scenes, fps) : scenes), [scenes, props.overlap, fps]);
  /** The fewest frames a scene keeps: what a lane over the strip asks and, where the scenes overlap, twice its transitions. */
  const fewest = (i: number): number => Math.max(rule.current?.least(i) ?? 0, 2 * Math.ceil(Math.max(timed[i]?.under ?? 0, timed[i - 1]?.under ?? 0) * fps - 1e-6));
  const film = useMemo(() => filmAxis(timed, placeScenes(timed, 1, 0)), [timed]);

  // ----------------------------------------------------------------------------------------------- the strip
  const [size, setSize] = useState({ least: props.least ?? SCENE_LEAST, room: ROOM, seam: 1, measured: false });
  const [stage] = useState(() => {
    const made = filmStage();
    made.camera.set(timed, size.least, size.room);
    return made;
  });
  const { camera } = stage;
  stage.seam = size.seam;
  /** A moment as the timeline's ruler has it written: to a hundredth of a second, or in frames. */
  const frames = tl?.rulerFormat === 'timecode';
  stage.write = (seconds) => (frames ? timecode(seconds, fps) : whenWords(seconds, language));
  /** The elements the stage writes to, given to it once each. */
  const draws = useMemo(() => {
    const as = (part: 'sheet' | 'playhead' | 'label') => (el: HTMLElement | null): void => {
      stage[part] = el;
    };
    return { sheet: as('sheet'), playhead: as('playhead'), label: as('label') };
  }, [stage]);
  const [placed, setPlaced] = useState(() => placedNow(stage));
  const { places } = placed;
  /** What moved outside React comes to rest in it. */
  const rest = useCallback(() => {
    const next = placedNow(stage);
    setPlaced((was) => (was.places === next.places && was.zoom === next.zoom && was.most === next.most ? was : next));
  }, [stage]);
  const zoomTo = (zoom: number, anchor?: FilmAnchor): void => {
    stage.zoomTo(zoom, anchor);
    rest();
  };

  // ---------------------------------------------------------------------------------------------- the moment
  const wholeAt = (of: FilmMoment): number => camera.axis.timeOf(of);
  /** What moves the playhead, as it is now: the Timeline's moment in its scene, or the consumer's own in the film. */
  const timeNow = (): number | undefined => (tl ? tl.bus.now() : props.clock ? props.clock.now() : props.time);
  /**
   * The moment last asked for and not answered yet, with what was open and what the time was then. A store may answer later
   * than the next drawing: until it opens that scene, or gives another moment, the playhead stays where it was put, for as
   * long as a commit is waited for. The Timeline's moment is of the scene asked for already: in the one before it, it would
   * stand somewhere nobody asked for.
   */
  const going = useRef<{ id: string; t: number; open: string; now: number | undefined } | null>(null);
  const late = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const headed = (now: number | undefined, open: string): FilmMoment | null => {
    const to = going.current;
    if (!to || to.now !== now || (tl && to.open !== open)) return null;
    const i = indexOf.get(to.id);
    return i === undefined ? null : { i, t: Math.min(scenes[i]!.seconds, to.t) };
  };
  const setGoing = (to: typeof going.current): void => {
    clearTimeout(late.current);
    going.current = to;
    if (!to) return;
    late.current = setTimeout(() => {
      going.current = null;
      redraw();
    }, kept.most);
  };
  useEffect(() => () => clearTimeout(late.current), []);
  /** The scene asked for with that moment and not opened yet; null: the application has answered. */
  const waiting = (): string | null => {
    const to = going.current;
    return to && to.id !== to.open && headed(timeNow(), latest.current.open) ? to.id : null;
  };
  /** The moment as it is given: the Timeline's in the scene that is open, the consumer's own, or that scene's start. */
  const restMoment = (): FilmMoment | null => {
    if (!count) return null;
    const now = timeNow();
    const to = headed(now, props.open);
    if (to) return to;
    if (!tl && now !== undefined) return film.momentAt(now);
    return openAt < 0 ? null : { i: openAt, t: tl ? Math.min(scenes[openAt]!.seconds, Math.max(0, now!)) : 0 };
  };
  const at = useRef({ open: openAt, busy: false, map: false });
  /** A hand holds the strip, or the moment on the map. */
  const busy = (): boolean => hands.busy || at.current.map;
  /** The playhead to a moment, and the consumer told: first the scene it is in, when it is another, then the moment. */
  const goTo = (moment: FilmMoment, how: 'scrub' | 'jump' | 'step'): void => {
    const scene = scenes[moment.i];
    if (!scene) return;
    at.current.busy = true;
    stage.show(moment);
    if (scene.id !== waiting()) openScene(moment.i, { say: how === 'scrub', reveal: false });
    if (tl) tl.goTo(moment.t, how, scene.seconds);
    else latest.current.onTime?.(wholeAt(moment), how);
    const { open, onTime } = latest.current;
    const now = timeNow();
    const waits = tl ? scene.id !== open : onTime !== undefined && now !== undefined && now !== wholeAt(moment);
    setGoing(waits ? { id: scene.id, t: moment.t, open, now } : null);
    at.current.busy = false;
    redraw();
  };

  /** Tells where a resting mouse is; null: nowhere. */
  const [tellPeek] = useState(() => peekTeller(() => latest.current.onPeek));
  const peek = (event: ReactPointerEvent<HTMLElement>): void => {
    if (event.pointerType !== 'mouse') return;
    // Nobody asks: nothing is measured, and what was told is no more.
    if (!latest.current.onPeek) return tellPeek(null, null);
    const el = event.currentTarget;
    const box = el.getBoundingClientRect();
    const x = (event.clientX - box.left) / (el.offsetWidth && box.width ? box.width / el.offsetWidth : 1);
    tellPeek(el.ownerDocument.defaultView, event.buttons || !count ? null : wholeAt(camera.under(stage.scroll() + x)));
  };
  // Folded or taken away under the mouse, there is no strip for it to leave.
  useEffect(() => () => tellPeek(null, null), [folded, tellPeek]);

  // ---------------------------------------------------------------------------------------- open and chosen
  const [cursor, setCursor] = useState<string | null>(null);
  /** The last scene that was open and still there, and the order it stood in: another takes its place once it leaves. */
  const wasOpen = useRef<{ id: string; order: readonly string[] } | null>(null);
  const inPlace = wasOpen.current ? inPlaceOf(wasOpen.current.order, wasOpen.current.id, (id) => indexOf.has(id)) : undefined;
  /** The scene the keys act on: the one ⇧ and an arrow reached, else the open one, else the one in its place. */
  const active = (cursor !== null ? indexOf.get(cursor) : undefined) ?? (openAt >= 0 ? openAt : inPlace !== undefined ? indexOf.get(inPlace)! : count ? 0 : -1);
  /** Opened by a press: it is under the pointer, and is not moved. */
  const pressed = useRef<string | null>(null);
  const openScene = (i: number, { say = false, reveal = true }: { say?: boolean; reveal?: boolean } = {}): void => {
    const scene = scenes[i];
    // Open already, unless another was asked for a moment ago: then it is asked for again.
    if (!scene || (scene.id === latest.current.open && waiting() === null)) return;
    pressed.current = reveal ? null : scene.id;
    latest.current.onOpen(scene.id);
    if (say) announce(words.sceneAt(i + 1, scene.name, scene.seconds), page());
  };

  const [ownChosen, setOwnChosen] = useState(props.defaultSelected ?? []);
  const chosenIds = props.selected ?? ownChosen;
  const chosen = useMemo(() => new Set(scenes.flatMap(({ id }) => (chosenIds.includes(id) ? [id] : []))), [scenes, chosenIds]);
  /** Where a run of scenes chosen with ⇧ starts. */
  const anchor = useRef<string | null>(null);
  const secondsOf = (ids: ReadonlySet<string>): number => scenes.reduce((sum, scene) => (ids.has(scene.id) ? sum + scene.seconds : sum), 0);
  const choose = (ids: ReadonlySet<string>): void => {
    const list = scenes.flatMap(({ id }) => (ids.has(id) ? [id] : []));
    const next = list.length === 1 && list[0] === latest.current.open ? [] : list;
    if (next.length === chosen.size && next.every((id) => chosen.has(id))) return;
    if (latest.current.selected === undefined) setOwnChosen(next);
    latest.current.onSelect?.(next);
    if (next.length > 1) announce(words.scenesChosen(next.length, secondsOf(new Set(next))), page());
  };
  const chooseNone = (): void => {
    anchor.current = null;
    setCursor(null);
    choose(new Set());
  };
  const toggle = (i: number): void => {
    const { id } = scenes[i]!;
    const next = new Set(chosen.size || openAt < 0 ? chosen : [scenes[openAt]!.id]);
    if (!next.delete(id)) next.add(id);
    anchor.current = id;
    choose(next);
  };
  const runTo = (i: number): void => {
    const start = (anchor.current !== null ? indexOf.get(anchor.current) : undefined) ?? (openAt >= 0 ? openAt : i);
    anchor.current = scenes[start]!.id;
    setCursor(scenes[i]!.id);
    choose(new Set(scenes.slice(Math.min(start, i), Math.max(start, i) + 1).map((scene) => scene.id)));
  };
  /** The scenes an act on this one takes: every chosen one when it is among several, else itself. */
  const taken = (i: number): number[] => {
    const id = scenes[i]?.id;
    if (id === undefined) return [];
    return chosen.size > 1 && chosen.has(id) ? scenes.flatMap((scene, n) => (chosen.has(scene.id) ? [n] : [])) : [i];
  };
  /** The scene an act on many is asked of by the keys: a chosen one where there is any, wherever the open one stands. */
  const inHand = (): number => (chosen.size && !chosen.has(scenes[active]?.id ?? '') ? scenes.findIndex((scene) => chosen.has(scene.id)) : active);

  // ------------------------------------------------------------------------------------- lengths and order
  const trims = props.onLengthCommit !== undefined;
  const orders = props.onOrderCommit !== undefined && count > 1;
  /** A gesture that began from a commit the store has not taken yet is put back to what the store holds. */
  const began = useRef<(() => readonly { id: string; seconds: number }[]) | null>(null);
  const tellLengths: FilmLane['tell'] = (lengths, how, send) => {
    const before = (began.current ??= kept.start(lasting));
    const was = (id: string): number | undefined => before().find((s) => s.id === id)?.seconds;
    if (how === 'input') return void send(was);
    began.current = null;
    if (how === 'cancel') send(was);
    else {
      const to = new Map(lengths.map(({ scene, seconds }) => [scene, seconds]));
      kept.keep({ value: lasting.map((s) => (to.has(s.id) ? { ...s, seconds: to.get(s.id)! } : s)), from: lasting });
      kept.answer(send(was));
    }
    redraw();
  };
  const tellLength = ({ scene, seconds }: SceneLength, from: number, how: 'input' | 'commit' | 'cancel', gesture: string): void =>
    tellLengths([{ scene, seconds }], how, (was) => {
      const { onLengthInput, onLengthCommit, onLengthCancel } = latest.current;
      if (how === 'input') return onLengthInput?.({ scene, seconds }, gesture);
      if (how === 'cancel') return onLengthCancel?.({ scene, seconds: was(scene) ?? from }, gesture);
      return onLengthCommit?.({ value: { scene, seconds }, from: { scene, seconds: from }, gesture, label: words.sceneLength });
    });
  /** What a lane over the strip asks of the scenes' ends. */
  const rule = useRef<CutRule | null>(null);
  /** Where each scene was drawn as another order was given, for them to settle from. */
  const settle = useRef<Map<string, number> | null>(null);
  const tellOrder = (ids: readonly string[] | null, moved: readonly number[], gesture: string): void => {
    settle.current = new Map([...stage.tiles.keys()].flatMap((i) => (scenes[i] ? [[scenes[i].id, (camera.places.x[i] ?? 0) + (stage.shifts?.get(i) ?? 0)]] : [])));
    if (ids) {
      const from = scenes.map((scene) => scene.id);
      const byId = new Map(lasting.map((s) => [s.id, s]));
      kept.keep({ value: ids.map((id) => byId.get(id)!), from: lasting });
      const answer = latest.current.onOrderCommit?.({ value: ids, from, gesture, label: words.moveScene }) as unknown;
      kept.answer(answer);
      const first = scenes[moved[0]!];
      if (answer !== false && first) announce(words.sceneMoved(first.name || String(moved[0]! + 1), moved.length, ids.indexOf(first.id) + 1, count), page());
    } else latest.current.onOrderCancel?.(gesture);
    redraw();
  };
  const moveBy = (by: -1 | 1): void => {
    const i = inHand();
    if (!orders || i < 0) return;
    const ids = scenes.map((scene) => scene.id);
    const moved = taken(i);
    const next = stepBlock(ids, new Set(moved.map((i) => ids[i]!)), by);
    if (!next) return;
    pressed.current = null;
    follow.current = ids[i]!;
    tellOrder(next, moved, nextGesture('key'));
  };
  /** The scene to bring into view once it stands where the keys put it. */
  const follow = useRef<string | null>(null);

  /** Asked to be taken out, and when: a store that has not answered yet is not asked again. */
  const asked = useRef(new Map<string, number>()).current;
  const remove = (indices: readonly number[]): void => {
    const now = performance.now();
    const going = indices.map((i) => scenes[i]!.id).filter((id) => now - (asked.get(id) ?? -Infinity) >= HOLD_MOST);
    if (!going.length) return;
    for (const id of going) asked.set(id, now);
    if ((latest.current.onRemove?.(going) as unknown) === false) for (const id of going) asked.delete(id);
  };

  // --------------------------------------------------------------------------------------------- the hands
  const [carried, setCarried] = useState<readonly number[]>([]);
  /** While the moment is under a hand: the Timeline's own, as the application had it when that began. */
  const had = useRef<number | null>(null);
  const now = useLatest<HandsNow>({
    scenes,
    fps,
    trims,
    orders,
    open: props.open,
    snap: props.snap,
    second,
    language,
    taken,
    fewest,
    get rule() {
      return rule.current;
    },
    onPress: (i, how) => {
      if (how === 'toggle') return toggle(i);
      if (how === 'run') return runTo(i);
      // One of several may be the start of carrying them all: the others are let go only if it is not.
      if (!(chosen.size > 1 && chosen.has(scenes[i]!.id))) chooseNone();
      openScene(i, { say: true, reveal: false });
    },
    onStill: (i) => {
      if (chosen.size > 1 && chosen.has(scenes[i]?.id ?? '')) chooseNone();
    },
    rests: (i) => scenes[i]?.id === props.open && waiting() === null && chosen.size < 2,
    onScrub: (moment, how) => {
      if (how === 'end') {
        had.current = null;
        return goTo(moment, 'scrub');
      }
      had.current ??= tl?.timeAtRest() ?? null;
      stage.show(moment);
      // The Timeline's moment is the open scene's: it hears the scrub only while that is the scene under the hand.
      if (tl && scenes[moment.i]?.id === latest.current.open) tl.show(moment.t);
      latest.current.onTimeInput?.(wholeAt(moment));
    },
    onBack: (from) => {
      stage.show(from);
      // Unless the application has moved it meanwhile, or opened another scene: then it is where that has it.
      const still = from && scenes[from.i]?.id === latest.current.open && tl?.timeAtRest() === had.current;
      had.current = null;
      if (tl) tl.show(still ? from.t : tl.timeAtRest());
      if (from) latest.current.onTimeInput?.(wholeAt(from));
      redraw();
    },
    onLength: tellLength,
    onCarry: setCarried,
    onOrder: tellOrder,
  });
  const [hands] = useState(() => sceneHands(stage, () => now.current));
  useEffect(
    () => () => {
      hands.cancel();
      hands.dispose();
    },
    [hands],
  );

  // --------------------------------------------------------------------------------------------- find
  const [typed, setTyped] = useState('');
  const [sheet, setSheet] = useState<'numbers' | 'find' | null>(null);
  // In use it stays, however few scenes are left: the next key typed in it would be the strip's, and ⌫ takes a scene out.
  const [inFind, setInFind] = useState(false);
  const finds = props.find === true || ((props.find ?? 'auto') === 'auto' && (count > MANY || inFind || typed !== '' || sheet === 'find'));
  const query = finds ? typed : '';
  const finding = query.trim() !== '';
  const hits = useMemo(() => (finding ? sceneHits(scenes, query) : null), [scenes, query, finding]);
  const found = useMemo(() => (hits ? [...hits].map((n) => n - 1).sort((a, b) => a - b) : scenes.map((_, i) => i)), [hits, scenes]);
  const [walked, setWalked] = useState(0);
  const foundAt = finding ? found[Math.min(walked, found.length - 1)] : undefined;
  const field = {
    query,
    onQuery: (next: string) => {
      setTyped(next);
      setWalked(0);
    },
    onGo: () => {
      if (foundAt !== undefined) go(foundAt);
    },
    onWalk: (by: -1 | 1) => setWalked(Math.min(found.length - 1, Math.max(0, walked + by))),
    onLeave: () => leaveFind(),
    onKeyboard: setInFind,
    count: words.found(finding ? found.length : count, count),
  };
  const leaveFind = (): void => {
    setTyped('');
    setWalked(0);
    setSheet(null);
    // Under a finger the sheet gives the keyboard back to its button as it closes.
    if (sheet === null) strip.current?.focus({ preventScroll: true });
  };
  const go = (i: number): void => {
    leaveFind();
    chooseNone();
    openScene(i, { say: true });
    stage.reveal(i);
  };
  const foundSaid = finding ? field.count : '';
  useEffect(() => {
    if (foundSaid) announce(foundSaid, page());
  }, [query, foundSaid]);
  useBrowserLayoutEffect(() => {
    if (foundAt !== undefined) stage.reveal(foundAt);
  }, [foundAt, stage]);
  // Taken away by its owner (`find`) with the keyboard in it: the strip has that now.
  useBrowserLayoutEffect(() => {
    if (finds || !inFind) return;
    setInFind(false);
    strip.current?.focus({ preventScroll: true });
  }, [finds, inFind]);

  // --------------------------------------------------------------------------------------------- menus
  const [menu, setMenu] = useState<{ what: 'scene' | 'act'; id: string; place: MenuPlace; from: HTMLElement | null } | null>(null);
  const [ask, setAsk] = useState<{ what: 'length' | 'name'; id: string } | null>(null);
  // Folded, what stood open over the strip goes with it, and is not open again on its return.
  const [wasFolded, setWasFolded] = useState(folded);
  if (wasFolded !== folded) {
    setWasFolded(folded);
    setMenu(null);
    setAsk(null);
    setSheet(null);
    setInFind(false);
  }
  /** Where the playhead cuts this scene, on a frame of it: null where it does not. */
  const cutIn = (i: number): number | null => {
    const moment = stage.moment;
    if (moment?.i !== i) return null;
    const frame = Math.round(moment.t * fps);
    return frame >= 1 && frame / fps < scenes[i]!.seconds - 1e-6 ? frame / fps : null;
  };
  /** Where it cuts it now: the moment may have gone on since the menu was opened, out of the scene too. */
  const split = (i: number): void => {
    const at = cutIn(i);
    if (at !== null) latest.current.onSplit?.(scenes[i]!.id, at);
  };
  const linesFor = (i: number): readonly MenuEntry[] => {
    const scene = scenes[i];
    if (!scene) return [];
    const { id } = scene;
    const { onAdd, onDuplicate, onRemove, onRename, onSplit } = props;
    const lines: MenuEntry[] = [
      { id: 'open', label: words.openScene, keys: '↵', onSelect: () => openScene(i) },
      ...(onRename ? [{ id: 'rename', label: words.renameScene, keys: 'F2', onSelect: () => setAsk({ what: 'name', id }) }] : []),
      ...(onDuplicate ? [{ id: 'duplicate', label: words.duplicateScene, keys: '⌘ D', onSelect: () => onDuplicate(taken(i).map((n) => scenes[n]!.id)) }] : []),
      ...(onSplit ? [{ id: 'split', label: words.splitAtPlayhead, disabled: cutIn(i) === null && words.playheadElsewhere, onSelect: () => split(i) }] : []),
      ...(onAdd ? [{ id: 'add', label: words.addSceneAfter, keys: '⇧ N', onSelect: () => onAdd(id) }] : []),
      ...(trims ? [{ id: 'length', label: words.changeLength, onSelect: () => setAsk({ what: 'length', id }) }] : []),
      ...(onRemove ? [{ type: 'separator' as const }, { id: 'delete', label: words.deleteScene, keys: '⌫', danger: true, onSelect: () => remove(taken(i)) }] : []),
    ];
    return props.menu ? (props.menu(scene, lines) ?? []) : lines;
  };
  const openMenu = (what: 'scene' | 'act', id: string, place: MenuPlace, from: HTMLElement | null): void => {
    if (what === 'scene' && !linesFor(indexOf.get(id) ?? -1).length) return;
    setMenu({ what, id, place, from });
  };
  /** Runs a line of a scene's menu by its key: the consumer's own line, when it changed it. */
  const runLine = (id: string, i = active): void => {
    const line = linesFor(i).find((entry) => 'id' in entry && entry.id === id);
    if (line && 'onSelect' in line && !line.disabled) line.onSelect?.();
  };
  const sceneUnder = (target: Element): number => {
    const id = target.closest('[data-pu-scene]')?.getAttribute('data-pu-scene');
    return (id !== null && id !== undefined ? indexOf.get(id) : undefined) ?? -1;
  };
  const press = useLongPress(
    (where) => {
      const i = sceneUnder(where.target);
      hands.cancel();
      if (i >= 0) openMenu('scene', scenes[i]!.id, placeOf(where), strip.current);
    },
    {
      // A scene with no menu that cannot be carried has nothing to answer a hold with: it is let go by.
      accept: (where) => {
        const i = sceneUnder(where.target);
        return i >= 0 && (orders || linesFor(i).length > 0);
      },
      ...(orders ? { onLift: () => hands.lift() } : {}),
    },
  );
  // The ruler's menu is that of the timeline it stands in.
  const rulerPress = useLongPress(
    (where) => {
      hands.cancel();
      const { x, y, how } = placeOf(where);
      tl?.menuAt(where.target, x, y, how);
    },
    { accept: () => tl !== null },
  );

  // --------------------------------------------------------------------------------------------- the view
  const fitAct = (run: ActRun): void => {
    stage.fitTo(run.from, run.to);
    rest();
  };
  const view = useLatest({
    zoomBy: (factor: number) => zoomTo(camera.zoom * factor),
    fit: () => zoomTo(1),
  });
  const filmClock = useMemo<TimeClock>(
    () => ({
      now: () => (stage.moment ? camera.axis.timeOf(stage.moment) : 0),
      listen: (draw) => stage.listenMoment((moment) => moment && draw(camera.axis.timeOf(moment))),
    }),
    [stage, camera],
  );
  const jump = useLatest((seconds: number, how: 'scrub' | 'jump' | 'step' | 'key') => goTo(camera.axis.momentAt(seconds), how === 'key' ? 'jump' : how));
  /** The scenes by length, those of an act together: for the folded strip, and for a map. */
  const spans = useMemo(
    () =>
      scenes.map(({ id, name }, i) => ({
        id,
        name,
        from: film.starts[i]!,
        to: film.starts[i + 1]!,
        ...(runs.length ? { group: runs.findIndex((run) => i >= run.from && i <= run.to) } : {}),
      })),
    [scenes, film, runs],
  );
  const whole = film.length;
  /** The moment as React has it, and the same in the seconds of the film. */
  const moment = restMoment();
  const seconds = moment ? film.timeOf(moment) : 0;
  // Folded, the film is the Timeline's strip.
  const foldStrip = useMemo(() => {
    if (!folded) return undefined;
    const strip$ = h(FoldStrip, { length: whole, fps, clock: filmClock, time: seconds, spans, open: props.open, onTime: (t, how) => jump.current(t, how), ...(props.label ? { label: props.label } : {}) });
    return h(TimelineContext.Provider, { value: null }, strip$);
  }, [folded, spans, whole, fps, filmClock, seconds, props.open, props.label, jump]);

  // What a Minimap in here is of: the film at its true scale, whatever widths its scenes are drawn at.
  const mapView = useMemo<MapView>(
    () => ({
      start: stage.scroll,
      room: () => camera.room,
      whole: () => camera.width,
      go: stage.scrollTo,
      share: (place) => (camera.axis.length > 0 ? camera.axis.timeOf(camera.under(place)) / camera.axis.length : 0),
      place: (share) => camera.xOf(camera.axis.momentAt(share * camera.axis.length)),
      margin: () => 0,
      zoomBy: (factor, about) => stage.zoomTo(camera.zoom * factor, { ...camera.under(about), at: about - stage.scroll() }),
      rest,
      listen: stage.listen,
    }),
    [stage, camera, rest],
  );
  const holdMoment = useLatest((seconds: number, how: 'input' | 'end' | 'back') => {
    const { i, t } = camera.axis.momentAt(seconds);
    at.current.map = how === 'input';
    if (how === 'back') return now.current.onBack({ i, t });
    now.current.onScrub(how === 'end' ? camera.axis.onFrame({ i, t }, fps) : { i, t }, how);
  });
  const hasMoment = moment !== null;
  const map = useMemo<MapSource>(
    () => ({
      length: whole,
      spans,
      open: props.open,
      dim: hits ? new Set(scenes.flatMap(({ id }, i) => (hits.has(i + 1) ? [] : [id]))) : NONE,
      part: places.total + 2 * INSET > size.room + 0.5,
      many: count > MANY,
      view: mapView,
      clock: hasMoment ? filmClock : null,
      scrub: (seconds, how) => holdMoment.current(seconds, how),
      heir: () => strip.current,
    }),
    [whole, spans, props.open, hits, scenes, places, size.room, count, mapView, hasMoment, filmClock, holdMoment],
  );
  const stand = tl?.stand;
  useBrowserLayoutEffect(() => {
    return stand?.({ zoom: placed.zoom, most: placed.most, zoomBy: (factor) => view.current.zoomBy(factor), fit: () => view.current.fit(), strip: foldStrip });
  }, [stand, placed.zoom, placed.most, foldStrip, view]);

  const area = useMemo(() => ({ get current() { return tl?.root() ?? root.current; } }), [tl?.root]);
  useTrackpad(area, scroller, (factor, where) => stage.zoomTo(camera.zoom * factor, where.inside ? { ...camera.under(stage.scroll() + where.x), at: where.x } : undefined), [folded, stage], { onEnd: rest });
  useTouchView(
    scroller,
    {
      start: () => {
        stage.two = true;
        hands.cancel();
      },
      pan: (dx) => stage.scrollTo(stage.scroll() - dx),
      zoom: (factor, where) => stage.zoomTo(camera.zoom * factor, { ...camera.under(stage.scroll() + where.x), at: where.x }),
      end: () => {
        stage.two = false;
        rest();
      },
      // The second tap is the view's: the moment stays where the first one put it. On what stands over the strip it is that thing's.
      doubleTap: () => {
        if (onLane.current) return;
        hands.cancel();
        zoomTo(1);
      },
    },
    { disabled: folded },
  );

  // ------------------------------------------------------------------------------------------- a lane over the strip
  /** The last press was on something of a lane's. */
  const onLane = useRef(false);
  const overStrip = useRef<HTMLDivElement | null>(null);
  const told = useLatest(tellLengths);
  const ways = useMemo<Pick<FilmLane, 'busy' | 'rule' | 'tell' | 'take'>>(
    () => ({
      busy: () => hands.busy || at.current.map,
      rule: (next) => {
        rule.current = next;
      },
      tell: (...lengths) => told.current(...lengths),
      take: (give) => {
        give(overStrip.current);
        return () => give(null);
      },
    }),
    [hands, told],
  );
  const { open, tempo, snap } = props;
  const lane = useMemo<FilmLane>(() => ({ ...ways, stage, scenes, overlap: Boolean(props.overlap), timed, open, places, fps, tempo, snap, touch, second, language }), [ways, stage, scenes, props.overlap, timed, open, places, fps, tempo, snap, touch, second, language]);
  const held = Children.toArray(props.children);
  const over = held.filter(isOver);

  // ------------------------------------------------------------------------------------------- the elements
  const measure = useCallback(() => {
    const el = root.current;
    if (!el) return;
    const least = latest.current.least ?? cssPx(el, '--pu-scenes-least', SCENE_LEAST);
    const seam = cssPx(el, '--pu-scenes-gap', 2) / 2;
    // Hidden by the page it is as wide as it was: nothing is drawn for nobody.
    const wide = scroller.current?.clientWidth;
    setSize((was) => (was.least === least && was.room === (wide || was.room) && was.seam === seam && was.measured ? was : { least, room: wide || was.room, seam, measured: true }));
  }, [latest]);
  /** How near and how far along the strip was, and on which scene, for its return: folded, or another view in its place. */
  const left = useRef((tl?.kept.get(KEPT) as { zoom: number; scroll: number; open: string } | undefined) ?? null);
  const begun = useRef(false);
  useBrowserLayoutEffect(() => {
    const sc = scroller.current;
    if (!sc) return;
    stage.scroller = sc;
    begun.current = false;
    measure();
    // Mounted where the page hides it, it begins once it is shown: the open scene is brought into the view it then has.
    let shown = sc.clientWidth > 0;
    const resized = (): void => {
      stage.resized();
      if (!shown && sc.clientWidth > 0) {
        shown = true;
        begun.current = false;
        redraw();
      }
      measure();
    };
    const win = sc.ownerDocument.defaultView as (Window & { ResizeObserver?: typeof ResizeObserver }) | null;
    const watch = win?.ResizeObserver ? new win.ResizeObserver(resized) : undefined;
    watch?.observe(sc);
    const down = (event: PointerEvent): void => {
      const target = event.target as Element;
      const thing = laneThing(target);
      onLane.current = thing !== null;
      if (target.closest('[data-pu-more], [data-pu-act]')) return;
      // The first of two may be on what a lane draws, where nothing here heard it.
      if (stage.two && event.pointerType === 'touch') return;
      // What a lane draws has its own hands; but a finger that travels over a thing not yet chosen takes the moment along.
      if (thing && (event.pointerType !== 'touch' || thing.hasAttribute('data-chosen'))) return;
      hands.press(event, sc);
    };
    const lost = (event: PointerEvent): void => hands.lost(event);
    const scrolled = (): void => {
      stage.moved();
      hands.scrolled();
    };
    sc.addEventListener('pointerdown', down);
    sc.addEventListener('lostpointercapture', lost);
    sc.addEventListener('scroll', scrolled, { passive: true });
    return () => {
      // Not of a strip that has not begun: React's strict mode takes one away as soon as it is there, and puts it back.
      if (begun.current) left.current = { zoom: camera.zoom, scroll: stage.scroll(), open: latest.current.open };
      hands.cancel();
      stage.making?.stop();
      stage.two = false;
      watch?.disconnect();
      sc.removeEventListener('pointerdown', down);
      sc.removeEventListener('lostpointercapture', lost);
      sc.removeEventListener('scroll', scrolled);
      stage.scroller = null;
    };
  }, [folded, stage, hands, camera, measure, redraw]);
  useBrowserLayoutEffect(measure, [props.least, touch, measure]);
  const store = tl?.kept;
  useEffect(() => () => void (left.current && store?.set(KEPT, left.current)), [store]);

  // After every drawing: the strip as it is now, everything on it at its place, and what the drawing asked for.
  const ids = useMemo(() => scenes.map((scene) => scene.id).join('\n'), [scenes]);
  const drawnIds = useRef(ids);
  /** The strip as it was before the scenes on it became others, for them to set off from. */
  const stood = useRef<Stood | null>(null);
  useBrowserLayoutEffect(() => {
    at.current.open = openAt;
    if (openAt >= 0) wasOpen.current = { id: props.open, order: scenes.map((scene) => scene.id) };
    for (const id of asked.keys()) if (!indexOf.has(id)) asked.delete(id);
    // Scenes came, left or stand elsewhere under a hand that holds one: what it held is no longer there.
    if (drawnIds.current !== ids) {
      if (begun.current) stood.current = { ids: drawnIds.current.split('\n'), places: camera.places, scroll: stage.scroll() };
      drawnIds.current = ids;
      hands.cancel();
    }
    const moved = camera.set(timed, size.least, size.room);
    stage.paint();
    if (going.current && !headed(timeNow(), props.open)) setGoing(null);
    if (!busy()) stage.show(restMoment());
    if (moved) rest();
    if (size.measured && !begun.current && scroller.current) {
      begun.current = true;
      const was = left.current;
      if (was && was.zoom !== camera.zoom) zoomTo(was.zoom);
      if (was) stage.scrollTo(was.scroll);
      // Where it was left, unless another scene has been opened meanwhile.
      if (openAt >= 0 && was?.open !== props.open) stage.reveal(openAt);
    }
    const from = settle.current;
    settle.current = null;
    if (from && !lessMotion) {
      for (const [i, el] of stage.tiles) {
        const was = from.get(scenes[i]?.id ?? '');
        const by = was === undefined ? 0 : was - (camera.places.x[i] ?? 0);
        if (Math.abs(by) >= 1) el.animate?.([{ translate: `${by}px` }, { translate: '0px' }], { duration: SETTLE_MS, easing: 'cubic-bezier(0.2, 0, 0, 1)' });
      }
    }
    if (follow.current !== null) stage.reveal(indexOf.get(follow.current) ?? active);
    follow.current = null;
  });
  // A scene opened from elsewhere, or by the keys, is brought into view; one opened by a press is under the pointer. A film
  // that plays on past a cut takes the view along while it is there: one that a hand has taken elsewhere stays under it.
  const shownOpen = useRef(props.open);
  const played = useRef({ last: -Infinity, before: -Infinity });
  useBrowserLayoutEffect(() => {
    if (props.open === shownOpen.current) return;
    const before = indexOf.get(shownOpen.current);
    shownOpen.current = props.open;
    setCursor(null);
    const { last, before: earlier } = played.current;
    const plays = performance.now() - last < PLAYS_MS && last - earlier < PLAYS_MS;
    const left = plays && before !== undefined && !stage.sees(before);
    if (pressed.current !== props.open && openAt >= 0 && !busy() && !left) stage.reveal(openAt);
    pressed.current = null;
  }, [props.open, openAt, stage, hands]);
  // Last, once the view is where it will be.
  useBrowserLayoutEffect(() => {
    const was = stood.current;
    stood.current = null;
    if (!was) return;
    stage.making?.stop();
    stage.making = makeRoom(stage, was, scenes.map(({ id }) => id), () => {
      stage.making = null;
    });
  });
  // The moment as it plays or is moved elsewhere, outside React.
  const heard = tl?.bus;
  const clock = props.clock;
  const asked$ = useLatest((t: number) => headed(t, props.open));
  useEffect(() => {
    const held = (): boolean => at.current.busy || at.current.map || hands.busy;
    const heardOne = (moment: () => FilmMoment | null): void => {
      if (held()) return;
      played.current = { last: performance.now(), before: played.current.last };
      const to = moment();
      if (to) stage.show(to);
    };
    if (heard) return heard.listen((t) => heardOne(() => asked$.current(t) ?? (at.current.open < 0 ? null : { i: at.current.open, t })));
    return clock?.listen((seconds) => heardOne(() => camera.axis.momentAt(seconds)));
  }, [heard, clock, stage, hands, camera, asked$]);

  // ----------------------------------------------------------------------------------------------- the keys
  const onKeyDown = (event: ReactKeyboardEvent<HTMLElement>): void => {
    if (event.defaultPrevented || event.target !== strip.current) return;
    const run = (act: () => void): void => {
      event.preventDefault();
      event.stopPropagation();
      act();
    };
    // While a hand holds the strip its keys wait (Esc is the hand's own).
    if (busy()) return run(() => {});
    const { key, shiftKey, altKey } = event;
    const is = askKeys(event.nativeEvent, page());
    const command = event.metaKey || event.ctrlKey;
    if (isMenuKey(event)) {
      const i = inHand();
      // With no line for it, the key is for what is round the film.
      if (!linesFor(i).length) return;
      // One far from the view is not drawn; the scene the keys are on always is.
      const tile = stage.tiles.get(i) ?? stage.tiles.get(active);
      return run(() => tile && openMenu('scene', scenes[i]!.id, placeAt(tile), strip.current));
    }
    const by = key === 'ArrowLeft' ? -1 : key === 'ArrowRight' ? 1 : 0;
    if (by && altKey && !shiftKey && !command) return run(() => !event.repeat && moveBy(by));
    if (altKey) return;
    if (is('⌘ A')) return run(() => choose(new Set(scenes.map((scene) => scene.id))));
    if (is('⌘ D')) return run(() => runLine('duplicate', inHand()));
    if (is('⇧ N')) return run(() => runLine('add'));
    if (command) return;
    const to = by ? active + by : key === 'Home' ? 0 : key === 'End' ? count - 1 : -1;
    if (by || key === 'Home' || key === 'End') {
      return run(() => {
        if (to < 0 || to >= count) return;
        if (shiftKey) {
          runTo(to);
          stage.reveal(to);
          return;
        }
        chooseNone();
        openScene(to);
      });
    }
    if (shiftKey) return;
    if (key === 'Enter') return run(() => openScene(active));
    if (key === 'F2') return run(() => runLine('rename'));
    if (key === 'Backspace' || key === 'Delete') return run(() => runLine('delete', inHand()));
    if (key === 'Escape' && (chosen.size || cursor !== null)) return run(chooseNone);
  };
  const onStep = (by: { frames: number } | { seconds: number } | 'start' | 'end'): void => {
    const from = stage.moment;
    if (!from || busy()) return;
    const last = count - 1;
    const to = by === 'start' ? { i: 0, t: 0 } : by === 'end' ? { i: last, t: scenes[last]!.seconds } : camera.axis.step(from, 'frames' in by ? by.frames : by.seconds * Math.round(fps), fps);
    goTo(to, by === 'start' || by === 'end' ? 'jump' : 'step');
    stage.revealMoment();
  };

  if (folded) return null;

  // ------------------------------------------------------------------------------------------------ drawing
  const name = props.label ?? words.scenes;
  const readied = props.ready !== undefined;
  const isReady = (i: number): boolean => readinessOf(props.ready?.[scenes[i]!.id]).state === 'ready';
  const readyCount = readied ? scenes.filter((_, i) => isReady(i)).length : count;
  const shared = { stage, places, words, second, language };
  const lengthOf = ({ from, to }: ActRun): number => timed.slice(from, to + 1).reduce((sum, scene) => sum + holding(scene), 0);
  const actProps = runs.length ? { ...shared, runs, lengths: runs.map(lengthOf), open: openAt, touch, strip, onMenu: (run: ActRun, place: MenuPlace, from: HTMLElement) => openMenu('act', run.act.id, place, from) } : null;
  const several = chosen.size > 1 ? words.scenesHold(chosen.size, lengthWords(secondsOf(chosen), second, language)) : null;
  const keysOn = foundAt ?? active;
  const menuScene = menu?.what === 'scene' ? indexOf.get(menu.id) : undefined;
  const menuAct = menu?.what === 'act' ? runs.find((run) => run.act.id === menu.id) : undefined;
  const askAt = ask ? indexOf.get(ask.id) : undefined;
  const preview = (i: number, seconds: number | null): void => {
    camera.hold(i, seconds);
    stage.paint();
  };
  /** What a scene or an act has no room to write on itself; null when all of it is there. */
  const tipOf = (el: Element): TipWords | null => {
    const act = runs.find((run) => run.act.id === el.getAttribute('data-pu-act'));
    if (act) {
      const row = el.querySelector('.pu-scenes__act-words');
      if (!act.act.about && !(row && row.scrollHeight > row.clientHeight + 1)) return null;
      return { label: act.act.name, more: [words.scenesHold(act.to - act.from + 1, aboutWords(lengthOf(act), second, language)), ...(act.act.about ? [act.act.about] : [])] };
    }
    const i = sceneUnder(el);
    const scene = scenes[i];
    if (!scene) return null;
    const state = readied ? readySaid(props.ready?.[scene.id], words) : undefined;
    const cut = el.querySelector('.pu-scenes__name');
    const foot = el.querySelector('.pu-scenes__foot');
    const whole = !el.hasAttribute('data-narrow') && el.hasAttribute('data-timed') && !(cut && cut.scrollWidth > cut.clientWidth) && !(foot && foot.scrollHeight > foot.clientHeight + 1);
    if (whole && !state) return null;
    return { label: scene.name ? `${i + 1} · ${scene.name}` : String(i + 1), more: [lengthWords(scene.seconds, second, language), ...(state ? [state] : [])] };
  };

  /** A tile's element by its scene and not by its place: where the keys are on another scene, a reader is told of it. */
  const tileId = (i: number): string => `${base}-scene-${scenes[i]!.id.replace(/[\s%]/g, (sign) => `%${sign.charCodeAt(0)}`)}`;
  const tile = (i: number, near: boolean): JSX.Element => {
    const scene = scenes[i]!;
    return h(SceneTile, {
      key: scene.id,
      ...shared,
      scene,
      holds: holding(timed[i]!),
      i,
      count,
      id: tileId(i),
      open: i === openAt,
      chosen: chosen.has(scene.id),
      active: i === keysOn,
      dim: hits !== null && !hits.has(i + 1),
      near,
      ready: props.ready?.[scene.id],
      picture: props.picture,
      trims,
      menu: !props.menu || linesFor(i).length > 0,
    });
  };

  return h(
    'div',
    {
      ref: rootRef,
      className: 'pu-scenes',
      role: 'group',
      'aria-label': name,
      'data-alone': tl ? undefined : '',
      'data-acts': runs.length ? '' : undefined,
      'data-find': finding || undefined,
      'data-names': props.names === 'under' ? 'under' : undefined,
      'data-widened': places.widened > 0 || undefined,
      ...ownEvents({
        // Where nothing here has a menu, what is round it answers, and never the browser's; in a Timeline, the ruler and the map answer with the timeline's.
        onContextMenu: (event: ReactMouseEvent<HTMLElement>) => {
          if (!tl && !(event.target as Element).closest('input')) neverTheBrowsers(event, true);
        },
      }),
    },
    h(
      'div',
      { className: 'pu-scenes__side' },
      h('p', { className: 'pu-scenes__corner', 'aria-hidden': true }, h('span', { className: 'pu-scenes__many' }, words.scenesCount(count)), h('span', { className: 'pu-scenes__whole' }, lengthWords(whole, second, language))),
      finds ? h('div', { className: 'pu-scenes__search' }, h(FindField, { ...field, words, list: `${base}-strip`, active: foundAt === undefined ? undefined : tileId(foundAt) })) : null,
      h(SceneSheets, { scenes, open: props.open, acts: runs, kept: found, field, at: foundAt, finds, sheet, onSheet: setSheet, onGo: go, words, second, language }),
      h(
        'div',
        { className: 'pu-scenes__tools' },
        h(Button, {
          tone: 'quiet',
          icon: FitIcon,
          className: 'pu-scenes__tool',
          'aria-label': words.allScenes,
          onClick: () => {
            setTyped('');
            zoomTo(1);
          },
          children: words.allShort,
        }),
        props.onAdd ? h(Button, { tone: 'quiet', icon: PlusIcon, className: 'pu-scenes__tool', 'aria-label': words.addScene, keys: '⇧ N', onClick: () => props.onAdd?.(scenes[active]?.id ?? ''), children: words.addShort }) : null,
      ),
      several || (finding && !found.length) ? h('p', { className: 'pu-scenes__chosen' }, h('span', null, finding && !found.length ? words.noScene(query.trim()) : several)) : null,
      actProps
        ? h(SceneActs, {
            ...actProps,
            form: 'chips',
            open: moment?.i ?? openAt,
            onPress: (run) => {
              fitAct(run);
              goTo({ i: run.from, t: 0 }, 'jump');
            },
          })
        : null,
    ),
    h(
      'div',
      {
        ref: scroller,
        className: 'pu-scenes__scroller',
        ...ownEvents({
          onPointerDown: press.handlers.onPointerDown,
          onPointerMove: (event: ReactPointerEvent<HTMLElement>) => {
            press.handlers.onPointerMove(event);
            peek(event);
          },
          onPointerUp: press.handlers.onPointerUp,
          onPointerCancel: press.handlers.onPointerCancel,
          onContextMenu: (event: ReactMouseEvent<HTMLElement>) => {
            const i = sceneUnder(event.target as Element);
            if (i >= 0 && linesFor(i).length) press.handlers.onContextMenu(event);
          },
          onClick: (event: ReactMouseEvent<HTMLElement>) => {
            const more = (event.target as Element).closest('[data-pu-more]');
            const i = more ? sceneUnder(more) : -1;
            if (more && i >= 0) openMenu('scene', scenes[i]!.id, { ...placeAt(more), how: 'pointer' }, strip.current);
          },
        }),
        // Any press ends them, on what a lane draws over the strip as well: a hand takes hold of what is in its place.
        onPointerDownCapture: () => {
          tellPeek(null, null);
          stage.making?.stop();
        },
        onPointerLeave: (event: ReactPointerEvent<HTMLElement>) => {
          press.handlers.onPointerLeave(event);
          tellPeek(null, null);
        },
      },
      h(
        'div',
        {
          ref: draws.sheet,
          className: 'pu-scenes__sheet',
          style: { width: `${places.total + 2 * INSET}px` } as CSSProperties,
        },
        h(SceneRuler, {
          ...shared,
          label: words.filmTime,
          now: seconds,
          flag: moment ? stage.write(seconds) : '',
          fps: frames ? fps : undefined,
          said: moment ? words.filmAt(whenWords(seconds, language), moment.i + 1, count, scenes[moment.i]!.name) : count ? words.scenesCount(count) : words.noScenes,
          ready: readied ? readyRuns(count, isReady) : [],
          readySaid: readied && readyCount < count ? words.scenesReady(readyCount, count) : undefined,
          press: { ...rulerPress.handlers, onContextMenu: (event) => void (tl && rulerPress.handlers.onContextMenu(event)) },
          onStep,
        }),
        actProps ? h(SceneActs, { ...actProps, form: 'brackets', onPress: fitAct }) : null,
        h(
          'div',
          {
            ref: strip,
            className: 'pu-scenes__strip',
            id: `${base}-strip`,
            role: 'listbox',
            tabIndex: 0,
            'aria-label': name,
            'aria-orientation': 'horizontal',
            'aria-multiselectable': true,
            'aria-activedescendant': keysOn >= 0 ? tileId(keysOn) : undefined,
            onKeyDown,
          },
          h(Tiles, { stage, count, carried, active: keysOn, draw: tile }),
          h('span', {
            ref: draws.label,
            className: 'pu-scenes__tag',
            hidden: true,
            'aria-hidden': true,
          }),
        ),
        held.length ? h('div', { ref: overStrip, className: 'pu-scenes__over' }, h(FilmLaneContext.Provider, { value: lane }, h(OverStripContext.Provider, { value: true }, over))) : null,
        count ? null : h('p', { className: 'pu-scenes__empty' }, words.noScenes),
        h('span', {
          ref: draws.playhead,
          className: 'pu-scenes__playhead',
          'aria-hidden': true,
        }),
      ),
      h(SceneTip, { area: scroller, of: '[data-pu-scene], [data-pu-act]', read: tipOf, quiet: menu !== null || ask !== null, held: () => hands.busy }),
    ),
    h('div', { className: 'pu-scenes__map' }, h(MapContext.Provider, { value: map }, h(FilmLaneContext.Provider, { value: lane }, held.filter((child) => !isOver(child))))),
    menu && menuScene !== undefined ? partMenu(linesFor(menuScene), menu.place, menuNamed(messages, scenes[menuScene]!.name || String(menuScene + 1)), menu.from, () => setMenu(null)) : null,
    menu && menuAct ? partMenu([{ id: 'fit', label: words.fitAct, keys: '↵', onSelect: () => fitAct(menuAct) }], menu.place, menuNamed(messages, menuAct.act.name), menu.from, () => setMenu(null)) : null,
    ask && askAt !== undefined
      ? h(SceneAsk, {
          key: `${ask.what} ${ask.id}`,
          what: ask.what,
          scene: scenes[askAt]!,
          number: askAt + 1,
          touch,
          anchor: { get current() { return stage.tiles.get(indexOf.get(ask.id) ?? -1) ?? strip.current; } },
          fps,
          least: lengthOnFrame(scenes, askAt, 0, fps, fewest(askAt)),
          second,
          language,
          words,
          onLength: (seconds, from, how, gesture) => {
            const to = lengthOnFrame(scenes, askAt, seconds, fps, fewest(askAt));
            preview(askAt, how === 'input' ? to : null);
            tellLength({ scene: ask.id, seconds: how === 'cancel' ? seconds : to }, from, how, gesture);
          },
          onName: (commit) => latest.current.onRename?.(ask.id, commit),
          onClose: () => setAsk(null),
        })
      : null,
  );
}

/** The tiles near the view. Told by the stage as the strip goes by: only this is drawn again then. */
function Tiles(props: { stage: FilmStage; count: number; carried: readonly number[]; active: number; draw(i: number, near: boolean): JSX.Element }): JSX.Element[] {
  const { stage, count, carried, active, draw } = props;
  const [seen, setSeen] = useState(() => seenNow(stage));
  useBrowserLayoutEffect(() => {
    const look = (): void => {
      const next = seenNow(stage);
      setSeen((was) => (was.from === next.from && was.to === next.to && was.nearFrom === next.nearFrom && was.nearTo === next.nearTo ? was : next));
    };
    look();
    return stage.listen(look);
  }, [stage]);
  // Drawn at the places React knows; written over at once where the strip has moved on meanwhile.
  useBrowserLayoutEffect(() => stage.paint(), [seen, stage]);
  const drawn = new Set<number>(carried);
  // The scene the keys are on is always there to be named, however far the view has gone.
  if (active >= 0) drawn.add(active);
  for (let i = seen.from; i <= seen.to; i += 1) drawn.add(i);
  return [...drawn].filter((i) => i < count).sort((a, b) => a - b).map((i) => draw(i, i >= seen.nearFrom && i <= seen.nearTo));
}

/** The scenes of a film and its acts on one strip: in a Timeline, in place of its rows; alone, with a ruler of its own. */
export const ScenesView: ((props: ScenesViewProps) => JSX.Element | null) & { timelinePlace: TimelinePlace } = Object.assign(ScenesViewBase, { timelinePlace: 'view' as const });
