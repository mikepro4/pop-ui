import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'Scenes and acts',
  family: 'time',
  release: '0.4',
  entry: '/draft',
  exports: [
    'ScenesView',
    'Scene',
    'Act',
    'ScenePlaces',
    'SceneLength',
    'ScenesViewProps',
    'placeScenes',
    'filmX',
    'filmT',
    'sceneHits',
    'SceneSnap',
    'SceneSnapAt',
    'ScenePictureState',
    'SceneReady',
    'SceneState',
    'SCENES_MESSAGES',
    'ScenesMessages',
  ],
  purpose: 'The Scenes view of the timeline: the whole film as a strip of scene tiles, each as wide as it lasts and never narrower than a least width so every scene stays a target, a ruler that follows each scene’s own scale, acts as brackets over runs of scenes that fill the view when pressed, and one field that goes to any scene by its number or finds it by its name.',
  anatomy: [
    { part: 'View', measure: 'In place of the Timeline’s rows: the film’s ruler (28 px) on top, the acts’ row (22 px, 8 px under the ruler) when there are acts, the strip of tiles filling the rest, and under it the Minimap you give it (20 px)', note: 'Alone, a panel 216 px tall (touch 320). In a low timeline the map gives its height to the strip, then the acts' },
    { part: 'Side', measure: 'The name column’s width (200 px): how many scenes and how long on the ruler’s line, Find, then All and, with onAdd, Scene (quiet buttons), then, with several chosen, “3 scenes · 9.5 s” in ink 2, tabular', note: 'Find shows past 12 scenes, and for as long as it is in use, unless `find` says otherwise' },
    { part: 'Tile', measure: 'As wide as its scene lasts, at least 24 px (touch 46); 1 px in from each neighbour (2 px apart); 8 px from the strip’s top and foot; radius 8; an even 1 px ring of the line', note: 'The picture fills it, flat, no shadow' },
    { part: 'Tile foot', measure: 'Its lower 28 px: the number (10.5 px, tabular), the name from 56 px of width (weight 550, cut), the length from 96 px. Over a picture in white on a shade of black up to 72%; with names “under”, below the picture on the tile’s own ground', note: 'Under 56 px the number alone, centred' },
    { part: 'Widened', measure: 'A tile drawn wider than it lasts: a hatched 8 × 8 corner at its top end; its time stays true on the ruler' },
    { part: 'Readiness on the tile', measure: 'On its way (waiting, loading, preparing): its still, as soon as there is one, under a 12 px whole ring 6 px in from the top start corner, its brighter part the share (preparing: all of it), even all round when none is known, in white on a round shade of 18 px; the open scene’s ring breathes. Where there is no still yet, the well with the number and name: waiting without a mark, loading and preparing with the ring in ink, or the Spinner when no share is known. failed: its still, or the well, with a 6 px danger dot at the same place, its reason in the tooltip; ready: the picture', note: 'Never a line along the tile’s foot. The ring and the share on it hold 3 : 1 on the whitest picture' },
    { part: 'Ready band', measure: 'With `ready`: 3 px under the film’s ruler, runs of ready scenes joined, radius 1.5, the success colour at 70%' },
    { part: 'Act', measure: 'A bracket 22 px tall over its scenes, 1 px in at each end, radius 6, the well (the open act the accent at 26% over the panel, its whole fill); its name 11.5 px weight 600 in ink 1 when it fits, then “6 scenes · 0:42” in ink 2 when that fits too' },
    { part: 'Ruler', measure: 'Its numbers placed through each scene’s own scale: one step for the whole film, from a tenth of a second up, that keeps them at least 56 px apart, and finer ones where a scene is drawn wide; past a minute written 1:30, or in timecode as the Timeline’s Ruler is' },
    { part: 'Chosen', measure: 'The open scene an even 2 px accent ring outside its tile; others chosen with it an even 1.5 px ring of the accent line; scenes Find leaves out at 22%' },
    { part: 'Touch', measure: 'Tiles at least 44 px wide as drawn; over them the tools (Go to, Find, All, Scene), the acts as a sideways row of 44 px chips, then the map', note: 'Go to and Find open as sheets' },
  ],
  api: `import type { JSX, ReactNode, Ref } from 'react';
// Commit: see useValue.
// MenuEntry: see Menu.
// TimeClock: see Time model.
// PictureState: see Card.
// Tempo: see Beats.

/** The scenes of a film and its acts on one strip: in a Timeline, in place of its rows; alone, with a ruler of its own. */
export const ScenesView: ((props: ScenesViewProps) => JSX.Element | null) & {
  timelinePlace: TimelinePlace;
};

/**
 * A scene: its name, how long it lasts in seconds, and \`join\`, the seconds of the transition into the next scene
 * (for that long both are seen). A scene is never made shorter than the transitions it takes part in.
 */
export type Scene = {
  id: string;
  name: string;
  seconds: number;
  join?: number;
};

/** A run of scenes with a name of its own, by the ids of its first scene and its last (both are in it). */
export type Act = {
  id: string;
  name: string;
  first: string;
  last: string;
  about?: string;
};

/**
 * Scenes on a strip, in the strip's own pixels: where each starts (\`x\`), how wide it is (\`w\`), how wide they are
 * together (\`total\`), the pixels a second of every scene drawn as long as it lasts (\`pps\`), and how many are drawn
 * wider than they last (\`widened\`).
 */
export type ScenePlaces = {
  x: readonly number[];
  w: readonly number[];
  total: number;
  pps: number;
  widened: number;
};

/** A scene's length, as a drag of its end leaves it. */
export type SceneLength = {
  scene: string;
  seconds: number;
};

export type ScenesViewProps = {
  scenes: readonly Scene[];
  /** The scene that is open: its layers are the Timeline's rows, its length the Timeline's length. */
  open: string;
  /**
   * Open this scene. One opened later than the next drawing (a route, a round trip) has 400 ms, or the \`ms\` of
   * <HoldCommits>: until then the playhead waits where it was put, and after it goes back to the scene that is open.
   */
  onOpen(id: string): void;
  /** Runs of scenes with a name, by the ids of their first and last scene. One level. */
  acts?: readonly Act[];
  /**
   * The scenes run into one another: each \`join\` is a stretch where the next scene is already there, so the film is shorter
   * than its scenes together by every one of them, and the strip, its ruler, the map and every moment told are that film's.
   * A scene then holds the strip up to where the next comes in; its own length is still all of it. A \`join\` counts for at
   * most half the shorter of its two scenes, as a transition's chip does (\`joinMost\`), and a scene is made no shorter than
   * twice its transitions. Default: they stand one after the other, and a \`join\` only keeps a scene from being made too short.
   */
  overlap?: boolean;
  /** The least a scene is drawn, in px. Default 24 (46 under touch, 44 as drawn); 0 draws every scene as long as it lasts. */
  least?: number;
  /**
   * Your picture of a scene, drawn behind its words. Told whether it may play (inside a LiveLimit), whether it is
   * near the view (240 px; draw nothing else) and how wide it is drawn. Asked for whatever \`ready\` says: of a scene on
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
  /** One act on every scene chosen. Return \`false\` from onRemove to keep them: they can be asked for again at once. */
  onDuplicate?(ids: readonly string[]): void;
  onRemove?(ids: readonly string[]): void;
  /** Cuts a scene in two, \`t\` seconds into it. */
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
   * Timeline too: its own \`onPeek\` is of the rows, which this stands in place of.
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

/**
 * Places scenes along a strip \`width\` pixels wide: each as wide as it lasts, none narrower than \`least\`, and the whole
 * film as wide as the strip. A strip too narrow to give each its least is made wider: every scene is then the least
 * wide. A film with no length at all shares the strip out evenly.
 */
export function placeScenes(scenes: readonly Lasting[], width: number, least?: number): ScenePlaces;

/** The place, in the strip's pixels, of a moment of the film (in seconds from its start). */
export function filmX(scenes: readonly Lasting[], places: ScenePlaces, t: number): number;

/** The moment of the film (in seconds from its start) at a place on the strip. */
export function filmT(scenes: readonly Lasting[], places: ScenePlaces, px: number): number;

/**
 * The scenes a query keeps, by number (the first scene is 1). Digits alone are a scene's number; anything else is
 * looked for in the names, whatever its case and accents, every word of it in any order. A blank query keeps them all.
 */
export function sceneHits(scenes: readonly {
  name: string;
}[], query: string): ReadonlySet<number>;

/** Your own snapping: the moment asked about, in seconds of the film, or the one it is drawn to. */
export type SceneSnap = (seconds: number, at: SceneSnapAt) => number;

/** What a moment may be drawn to: which one it is, the scale it is seen at, how far the hand is from any other, and the keys
 *  held, as an event names them. */
export type SceneSnapAt = {
  what: 'playhead' | 'cut';
  /** The scene whose end the cut is, or the one that is open. */
  scene: string;
  /** Pixels a second under the hand: a scene drawn wider than it lasts has a scale of its own; an end is dragged at the film's. */
  pps: number;
  /** How far (px) the hand has to go along the strip to another moment, in seconds of the film: \`px(marker) <= 6\`. Every scene
   *  has a scale of its own, so beside a cut \`pps\` is right on one side of it only, and this is on both. */
  px(seconds: number): number;
  fps: number;
  keys: {
    shiftKey: boolean;
    altKey: boolean;
    metaKey: boolean;
    ctrlKey: boolean;
  };
};

/** What a scene's picture is told: whether it may play, whether it is worth drawing, and how wide it is drawn. */
export type ScenePictureState = PictureState & {
  width: number;
};

/** The same, with how much of it is here (0 to 1) or why it did not come. */
export type SceneReady = SceneState | {
  state: SceneState;
  share?: number;
  reason?: string;
};

/** How ready a scene's picture is. \`preparing\`: all of it is here, and it is being made ready to draw. */
export type SceneState = 'waiting' | 'loading' | 'preparing' | 'ready' | 'failed';

export const SCENES_MESSAGES: ScenesMessages;

export type ScenesMessages = {
  /** The view's name, when it is given no label. */
  scenes: string;
  /** The toolbar of the acts. */
  acts: string;
  /** A scene said: "Scene 4, Opening, 3 seconds". */
  sceneAt: (n: number, name: string, seconds: number) => string;
  /** An act said: "Opening, 6 scenes, 42 seconds". */
  act: (name: string, count: number, seconds: number) => string;
  /** How many there are, beside the ruler: "12 scenes". */
  scenesCount: (count: number) => string;
  /** How many scenes and how long, beside an act's name and beside the strip: "6 scenes · 0:42". */
  scenesHold: (count: number, length: string) => string;
  /** Said with several chosen: "3 scenes, 9.5 seconds". */
  scenesChosen: (count: number, seconds: number) => string;
  /** The film's ruler, a slider whose value is the moment. */
  filmTime: string;
  /** That moment said: "1:12.40, scene 7 of 12, Title". */
  filmAt: (moment: string, n: number, of: number, name: string) => string;
  /** A tile drawn wider than its scene lasts. */
  widened: string;
  /** The film has no scene. */
  noScenes: string;
  /** Find: the field's name and its placeholder, what it kept ("2 of 12"), and that it kept none. */
  findScene: string;
  numberOrName: string;
  found: (count: number, of: number) => string;
  noScene: (query: string) => string;
  /** Under a finger: the button and the sheet of numbers. */
  goTo: string;
  goToScene: string;
  findShort: string;
  allScenes: string;
  allShort: string;
  addScene: string;
  addShort: string;
  /** What a drag of a tile's end, an arrow with ⌥ or a carried scene is called in the history. */
  sceneLength: string;
  /** The same, on the row where it is typed. */
  lengthShort: string;
  moveScene: string;
  /** Said after a move: "Title moved, 3 of 12"; of several, "3 scenes moved, 5 to 7 of 12". */
  sceneMoved: (name: string, count: number, place: number, of: number) => string;
  /** The menu of a scene, and of an act. */
  openScene: string;
  renameScene: string;
  duplicateScene: string;
  splitAtPlayhead: string;
  /** Why it cannot be: "The playhead is not inside this scene". */
  playheadElsewhere: string;
  addSceneAfter: string;
  changeLength: string;
  deleteScene: string;
  fitAct: string;
  /** How ready a scene is, as its tile says it. \`share\` is from 0 to 1. */
  ready: {
    waiting: string;
    loading: (share: number | undefined) => string;
    failed: (reason: string | undefined) => string;
  };
  /** The band under the ruler: "4 of 12 scenes ready". */
  scenesReady: (count: number, of: number) => string;
  /** The Minimap: its name, and what it shows. */
  wholeLength: string;
  showing: (from: string, to: string, length: string) => string;
};

// Not exported: what the types above are made of.

/**
 * Where the Timeline draws a part given to it as a child: a part says so on its component (\`timelinePlace\`), so the
 * Timeline imports none of them, and a component of yours that draws one says the same. With none it is drawn after
 * everything else.
 * \`moments\`: on the ruler's row beneath the playhead's flag, through the lanes under the rows, and over them (markers,
 * the span that loops, beats); one instance in each place (PlaceContext says which), and one that draws nothing while
 * there is no ruler to stand on, so its acts and its keys go on.
 * \`view\`: in place of the ruler and the rows (the scenes of a film).
 * \`rows\`: in place of the rows alone, under the ruler and the playhead and at the lanes' zoom (the curves of the values).
 * At a desk only: under a finger the rows stay.
 * \`over\`: over the ruler, beside the names and as wide as the lanes, while there are lanes (a map of the whole of them).
 */
type TimelinePlace = 'moments' | 'view' | 'rows' | 'over';

/** What the axis reads of a scene: how long it lasts, and the seconds at its end that the next one is over (0 or none: they stand
 *  one after the other). It holds the strip only up to there, and is seen on under the next. */
type Lasting = {
  seconds: number;
  under?: number;
};`,
  contract: [
    'Every scene is as wide as it lasts and never narrower than `least` (24 px; 46 under the touch scope): placeScenes finds the pixels a second at which the widened scenes and the rest together fill the room, and where even the least of each is too wide the strip scrolls. When nothing is widened a moment’s place is exactly its time times the pixels a second.',
    'The film’s ruler and the playhead are read through each scene’s own scale (filmX, filmT), so a widened scene keeps its true time where time is read; the Timeline’s length and time stay the open scene’s, and the flag says the film’s moment.',
    'onPeek tells the moment under a mouse that rests on the ruler or the strip, in seconds of the film: at most once a frame and only as it changes; null at once as it leaves, a press begins or the timeline is folded. It draws nothing by itself, and a finger has none.',
    'A press on a tile opens its scene (onOpen) and leaves the strip where it is; on the scene that is open it takes the playhead to the moment under it, on a frame, as a finger’s tap does; ⇧ Click chooses every scene up to it and ⌘ Click adds or takes one (onSelect), and the side says how many and how long. A scrub on the film’s ruler crosses scenes, told by onTimeInput in seconds of the film; on release the scene it stops in is opened first, then the Timeline’s onTime gives the moment in that scene, on a frame.',
    'An act pressed fits it to the view: the zoom that makes its scenes fill the lanes, its first scene at the start; a zoom is never history. Acts change nothing that plays: they are how a long film is held.',
    'With overlap, each `join` is a stretch where the next scene is already there: the strip, its ruler, the map and every moment told are those of the film as it plays, shorter by every one of them. A `join` counts for at most half the shorter of its two scenes, as on a TransitionLane’s chip, and a scene’s end stops at twice its transition. Without it the scenes stand one after the other, and a `join` only keeps a scene from being made too short.',
    'A TransitionLane as its child stands over the seams of the strip; with a tempo it sets each cut against the beat, and a cut moved near a beat lands on it.',
    'A scene that comes, or goes, by whatever hand: every other is in its place at once, for a press, the ruler and whoever reads the strip, and is seen on its way there from where it stood in 200 ms, with its act, the transitions on its cuts and the playhead; a new one opens from the cut it came into. Only transforms move them, a press or a zoom puts all in place, and nothing sets off for another film, another order or a scene cut in two.',
    'Find: digits are the scene of that number, words dim every scene whose name does not hold them all; ↵ goes to the first kept, or to the one ↑ ↓ reached; Esc empties the field and gives the keyboard to the strip. What is typed there reaches no key of the page.',
    'With onLengthCommit a tile’s end drags its scene’s length on frames: onLengthInput each frame, one onLengthCommit on release (gesture "drag:n", label messages.scenes.sceneLength); the scenes after it move with it; Esc cancels. No scene goes under a frame, nor under the transitions at its ends.',
    'With onOrderCommit a tile dragged, or moved by ⌥ ← →, goes to another place, every chosen scene with it, as one commit of the whole order. An act is held by its first and last scene: whoever moves or deletes one of those gives the act another end.',
    'Readiness is drawn on the tile and in the band, from `ready`: each scene’s state (waiting, loading, preparing, ready, failed), with a share or a reason if you have one; a scene not named is ready. The open scene is the one that is waited for: until it is here its ring breathes, and no other does. The words are messages.scenes.ready.',
    'Pictures are yours, drawn flat into each tile. `picture` is told how wide it is drawn, whether it may play (`live`, inside a LiveLimit only: the open scene and those last under the mouse, as many as it allows) and whether it is `near`, within 240 px of the view: draw nothing else. It is asked for whatever a scene’s state: of one on its way, which never plays, give the still, or nothing (null) while there is none. Keep it the same function between renders, and give another once a still has come.',
    'You switch the views: draw a ScenesView as the Timeline’s child, or leave it out for the rows; the Timeline keeps its rows and its moment, and the strip its zoom and place. Outside a Timeline it takes time, onTime, fps and clock itself, in seconds of the film.',
    'Folded, the strip’s spans are the scenes, and with acts the gap between two acts is 4 px where the gap between scenes is 2, so a long film folded still shows its parts.',
    'Right click on a tile opens its menu: Open (↵), Rename (F2), Duplicate (⌘ D), Split at the playhead, Add a scene after (⇧ N), Change length…, a separator, Delete (⌫); lines whose callback is missing are left out, and Split says so when the playhead is not inside the scene; menu(scene, lines) changes them. On an act: Fit the act. Never the browser’s.',
    'Never: draws a scene narrower than `least`; draws a line along a tile’s or an act’s edge to say open, chosen or loading; plays by itself.',
  ],
  states: [
    { state: 'rest', shows: 'Tiles with their pictures, numbers and names as width allows; the open tile ringed in the accent; acts over them, the open act filled with the accent at 26%.' },
    { state: 'hover', shows: 'A tile’s ⋯ (from 56 px of width) and, with onLengthCommit, its end grips (2 × 14 px) appear in 140 ms, in the middle of its height, or over the chips of a TransitionLane; an act one step of fill; after 350 ms a tooltip with the name, number and length a tile has no room for.' },
    { state: 'pressed', shows: 'A mouse opens a tile on the press; a finger’s tap moves the playhead there and opens its scene as it lifts; an act gives to 0.99 in 90 ms.' },
    { state: 'focus', shows: 'The strip is one tab stop: the tile the keys are on has an even 1.5 px accent ring inside it.' },
    { state: 'dragging', shows: 'A tile’s end: the tile and those after it follow at once, the length in an accent tag. Scenes carried: lifted with an accent ring and a shadow, the others making room in 140 ms.' },
    { state: 'scrubbing', shows: 'The film’s ruler scrubbed: the playhead and its flag under the pointer through every scene, the flag in the film’s time.' },
    { state: 'disabled', shows: 'Without onLengthCommit there are no grips, without onOrderCommit no tile is carried; opening still works.' },
    { state: 'loading', shows: 'A scene on its way: its still under a 12 px ring at its top start (its share when known), breathing on the open scene; where there is no still yet, the well in its place. The band under the ruler is broken there. failed: its still, a 6 px danger dot and its reason.' },
  ],
  keys: [
    { keys: '← →', does: 'On the strip: the scene before or after, opened. On the film’s ruler: a frame (⇧ ten). On an act: the act before or after.' },
    { keys: '⇧ ← →', does: 'On the strip: chooses the scenes from the open one up to the one before or after.' },
    { keys: 'Home End', does: 'The first and the last: scene (⇧ chooses up to it), moment or act, by where the focus is.' },
    { keys: 'PgUp PgDn', does: 'On the film’s ruler: a second back or on.' },
    { keys: '↵', does: 'On the strip: opens the scene the keys are on. On an act: fits it. In Find: goes to the scene.' },
    { keys: '↑ ↓', does: 'In Find: among the scenes it keeps.' },
    { keys: '⌥ ← →', does: 'On the strip: moves the scene, or every chosen one, a place sooner or later, one commit (with onOrderCommit).' },
    { keys: '⌘ A', does: 'On the strip: chooses every scene.' },
    { keys: '⇧ N', does: 'On the strip: a scene after this one (with onAdd).' },
    { keys: 'F2', does: 'On the strip: the scene’s name in a popover (with onRename).' },
    { keys: '⌘ D', does: 'On the strip: duplicates the scene, or every chosen one (with onDuplicate).' },
    { keys: '⌫', does: 'On the strip: deletes the scene, or every chosen one (with onRemove; ⌦ too).' },
    { keys: 'Esc', does: 'During a drag: cancels it. In Find: empties it and gives the keyboard to the strip. Otherwise: only the open scene is chosen.' },
    { keys: '⇧ F10', does: 'The menu of the scene the keys are on, or of the act in focus.' },
  ],
  pointer: [
    'Press a tile: open its scene; the open one: the playhead goes to the moment under the press. ⌘ Click: choose it beside the open one, or let it go; ⇧ Click: every scene up to it.',
    'Press and drag on the film’s ruler: scrub across the film; release opens the scene the playhead stops in.',
    'Drag a tile’s end (8 px, a quarter of a narrow tile): its length on frames, the scenes after it following. Drag a tile itself: carry it to another place.',
    'Press an act: fit it. Rest on a narrow tile: its number, name and length.',
    'Pinch or ⌘ with the wheel: zoom about the fingers; two fingers sideways: along the film.',
    'Right click a tile or an act, or press a tile’s ⋯: its menu, never the browser’s.',
  ],
  touch: [
    'Tiles at least 44 px; one finger on the strip puts the moment under itself and scrubs, two fingers are the view, a double tap shows the whole film.',
    'The ruler, 32 px drawn, is pressed over 44 px: over the strip’s room above the tiles and their first 4 px.',
    'Acts as a sideways row of 44 px chips above the strip, the one holding the playhead pressed; a tap fits the act and puts the playhead at its start.',
    'Go to: the scenes as numbered keys of 44 px, as many across as fit, 8 px apart, each act’s beginning a row under a line. Find: a field in a sheet, the first six scenes that hold the words as rows under it.',
    'A long press on a tile (450 ms, under 8 px) lifts it; a drag then carries it along the strip, and lifting the finger puts it down (one commit). Without a drag, the long press opens its menu as a sheet of lines.',
    'A length is set from the menu’s Change length…, not by the tile’s end, and several scenes cannot be chosen.',
    'No drag starts in the outer 16 px of the screen’s sides.',
  ],
  a11y: {
    role: 'A group holding: the film’s ruler, a slider; the acts, a toolbar of buttons; the scenes, a listbox (horizontal, several can be chosen, one tab stop, aria-activedescendant), each tile an option, the open one aria-current; Find, a combobox over the listbox.',
    name: '`label`, default messages.scenes.scenes (“Scenes”); a tile messages.scenes.sceneAt(n, name, seconds): “Scene 4, Opening, 3 seconds”; an act messages.scenes.act(name, count, seconds).',
    says: 'In a polite live region: a scene opened by a press or a scrub, by its name; with several chosen, “3 scenes, 9.5 seconds”; Find’s count (“2 of 12”); after a move, “Opening moved, 3 of 12”. Readiness is the tile’s description (“loading, 40%”, “could not load: the reason”), with “Drawn wider than it lasts”. The ruler’s value: “12.40, scene 4 of 12, Opening”.',
    notes: [
      'aria-setsize and aria-posinset on every tile, though the strip draws only what is near the view.',
      'Reduced motion: scenes put elsewhere, and those beside one that comes or goes, take their places at once, and the open scene’s ring holds still.',
    ],
  },
  tokens: [
    '--pu-ground-panel',
    '--pu-line',
    '--pu-well',
    '--pu-well-hover',
    '--pu-accent',
    '--pu-accent-line',
    '--pu-ink-1',
    '--pu-ink-2',
    '--pu-success',
    '--pu-danger',
    '--pu-radius-lg',
    '--pu-type',
    '--pu-type-sm',
    '--pu-over-ink',
    '--pu-duration-fast',
    '--pu-duration-press',
    '--pu-duration-open',
    '--pu-ease-out',
    '--pu-duration-pulse',
    '--pu-focus-ring',
    '--pu-timeline-ruler',
    '--pu-timeline-inset',
    '--pu-scenes-least',
    '--pu-scenes-tile-radius',
    '--pu-scenes-gap',
    '--pu-scenes-acts',
    '--pu-scenes-shade',
    '--pu-scenes-act-open',
    '--pu-scenes-band',
    '--pu-scenes-dim',
  ],
  doDont: [
    { do: 'Give scenes and acts as data: ids, names, lengths, runs of scenes.', dont: 'Put a scene’s content into the view: what a scene is, is the consumer’s; the view draws it.' },
    { do: 'Keep every scene a target (the least width) and let the ruler keep the time true.', dont: 'Draw a 3 px scene because it lasts a tenth of a second.' },
    { do: 'Say open by the whole ring and an act by its whole fill.', dont: 'Underline the open scene or mark an act with a bar along one edge.' },
  ],
  size: 88663,
};
