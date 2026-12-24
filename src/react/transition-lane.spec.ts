import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'TransitionLane',
  family: 'time',
  release: '0.4',
  entry: '/draft',
  exports: [
    'TransitionLane',
    'TransitionLaneProps',
    'Join',
    'CutMove',
    'JoinKind',
    'joinMost',
    'TRANSITIONS_MESSAGES',
    'TransitionsMessages',
  ],
  purpose: 'The transitions between the scenes of a film, on the cuts of its strip: each cut has a chip as wide as the frames both of its scenes are seen. Its edge makes them more or fewer, its body moves the cut, a press chooses it, and from it open its length, its easing and its kind. The kinds are yours, and so is what plays.',
  anatomy: [
    { part: 'Chip', measure: 'As wide as its frames, its end where its own scene ends, in the middle of the strip’s height: 22 px tall, never under 24 px wide, radius 6 (comfortable 28, 28 and 8; touch 44, 72 and 12); its easing drawn in it up to 28 × 16 px, or a picture of yours (renderKind)', note: 'Under a finger the kind’s name is written below it' },
    { part: 'Plain cut', measure: 'A small chip in the middle of the cut, 20 px wide (comfortable 26, touch 44), with the cut’s icon' },
    { part: 'Mark', measure: 'Where a scene beside the cut is under 48 px wide (comfortable 56, touch 116): 2 × 12 px at the strip’s foot, bright where there is a transition; the chip stands over it while it is wanted, without an edge to drag' },
    { part: 'Edge', measure: 'A target of 20 px (comfortable 24, touch 28), most of it before the chip; its grip 3 × 20 px on hover, 6 px wide under a finger on the chosen chip' },
    { part: 'Beat', measure: 'With a tempo on the ScenesView, a dot of 5 px under each cut: the success colour on the beat, the warning colour off it' },
    { part: 'Card', measure: 'A popover from the cut, or a sheet under a finger: the kinds (or a button to your own picker), the length in frames, the easing with its library, and Play with onPlay' },
  ],
  api: `import type { JSX, ReactNode } from 'react';
// Commit: see useValue.
// Ease: see Time model.
// EaseChoices, EaseLibraryProps: see EaseLibrary.
// IconLike, MenuEntry: see Menu.

/** Inside a ScenesView only: chips over its cuts, read from its scenes, where they stand and its frames a second. */
export function TransitionLane(props: TransitionLaneProps): JSX.Element | null;
export namespace TransitionLane {
  var filmPlace: "strip";
}

/** The easings it offers are those a transition may have: \`own\` and \`allows\` are of those. */
export type TransitionLaneProps = EaseChoices & {
  /** The easings a team keeps, on a shelf of their own in the library, and what that shelf is called: as EaseLibrary's. */
  house?: EaseLibraryProps['house'];
  houseName?: string;
  /** Draft, and may still change. Of the library, as EaseLibrary's: whether All holds those and the person's own too, and whether
   *  one press on a tile takes it. */
  ownInAll?: boolean;
  tapKeeps?: boolean;
  /** The transitions, each by the scene it comes after; a cut that is not named is a plain one. */
  joins: readonly Join[];
  /** The kinds you offer, for their names and to choose among. */
  kinds: readonly JoinKind[];
  /** The transitions as a gesture changes them, then its one commit or its one cancel. Left out, they are only shown. */
  onJoinsInput?(joins: readonly Join[], gesture: string): void;
  onJoinsCommit?(commit: Commit<readonly Join[]>): void;
  onJoinsCancel?(from: readonly Join[], gesture: string): void;
  /** A cut moved: the lengths of the scenes at its two sides, their sum kept. Left out, a chip's body does not drag. */
  onCutInput?(cut: CutMove, gesture: string): void;
  onCutCommit?(commit: Commit<CutMove>): void;
  onCutCancel?(from: CutMove, gesture: string): void;
  /** The scene whose cut is chosen; kept here when left out. */
  selected?: string | null;
  onSelect?(scene: string | null): void;
  /** Opens your own picker of kinds for a cut (it answers with new \`joins\`). Left out, the kinds are a list here. */
  onChooseKind?(scene: string): void;
  /** A kind or an easing is tried on: play it round the cut; null, what was is back. */
  onPreview?(join: Join | null): void;
  /** Play this cut: from a second before it to a second after. */
  onPlay?(scene: string): void;
  /** Your own picture of a kind on its chip, in place of its easing's. Keep it the same function between renders. */
  renderKind?(kind: JoinKind): ReactNode;
  /** Changes a transition's menu: given POP UI's lines, returns the ones to show, or null for none. */
  menu?(join: Join, lines: readonly MenuEntry[]): readonly MenuEntry[] | null;
};

/**
 * The transition after a scene into the next: its kind (one of the application's), its length in frames, its easing.
 * The next scene starts that many frames before this one ends, so for as long both are seen, and the film is that much
 * shorter. 0 frames is a plain cut, which keeps the kind and the easing it had.
 */
export type Join = {
  scene: string;
  kind: string;
  frames: number;
  ease: Ease;
};

/** A cut moved: the scene before it and the one after, as the move leaves their lengths (their sum is kept). */
export type CutMove = {
  scene: string;
  seconds: number;
  next: string;
  nextSeconds: number;
};

/** A kind of transition you offer: POP UI ships none. \`group\` puts it among others in a list of them. */
export type JoinKind = {
  id: string;
  name: string;
  icon?: IconLike;
  group?: string;
};

/** The most frames a transition between two scenes may last: half the shorter, in whole frames. */
export function joinMost(seconds: number, nextSeconds: number, fps: number): number;

export const TRANSITIONS_MESSAGES: TransitionsMessages;

export type TransitionsMessages = {
  /** The row of them, beside the scenes. */
  transitions: string;
  /** What each of them is, said in the place of a cell of a table. */
  transition: string;
  /** A cut with no transition on it: its name, as a kind's is. */
  cut: string;
  /** One said: "Dissolve from scene 29 to scene 30, 12 frames"; a cut has no frames to say. */
  transitionAt: (kind: string, from: number, to: number, frames: number) => string;
  /** A length: "18 frames", and the word for frames beside a number. */
  frames: (frames: number) => string;
  framesShort: string;
  /** Said, and written over the end in hand, where it can go no farther: "At most 24 frames". */
  atMost: (frames: number) => string;
  /** Over a cut in hand: how far it has gone, and the lengths of its two scenes: "+3 f · 2.13 s | 2.37 s". */
  cutBy: (frames: number, before: string, after: string) => string;
  /** The same for a scene that can be made no shorter, in the place of its length there: "at least 2 s". */
  atLeast: (length: string) => string;
  /** A cut against the film's beat. */
  onTheBeat: string;
  offTheBeat: (frames: number) => string;
  /** What each change is called in the history. */
  lengthen: string;
  shorten: string;
  moveCut: string;
  changeKind: string;
  changeEasing: string;
  noTransition: string;
  /** Said after a change: its name, what it left (nothing, for a plain cut), and how long the film then plays, where that is another length. */
  changed: (label: string, to: string, film?: number) => string;
  /** Said after a cut is moved: the lengths it left its two scenes. */
  cutMoved: (label: string, from: number, seconds: number, to: number, nextSeconds: number) => string;
  /** The menu, and what is opened from it. */
  edit: string;
  chooseKind: string;
  kind: string;
  itsEasing: string;
  play: string;
  playShort: string;
  longer: string;
  shorter: string;
  earlier: string;
  later: string;
  toTheBeat: string;
  /** Why it cannot be put there: it is, or a scene beside it would be too short. */
  isOnTheBeat: string;
  noRoom: string;
  /** The length, on the row where it is typed. */
  length: string;
};`,
  contract: [
    'A child of a ScenesView, which gives it its scenes, where they stand and the frames a second. Outside one, and in a film of one scene, it draws nothing.',
    'The transitions are one value, `joins`: a drag, a key held down, the menu and the card each go through onJoinsInput and end in one onJoinsCommit or one onJoinsCancel. Without onJoinsCommit they are only shown.',
    'A transition lasts at most half the shorter of its two scenes, in whole frames (joinMost); a hand stops there and the tag says so. Drawn to nothing it is a plain cut, and keeps its kind and its easing for when it has a length again.',
    'By the ScenesView’s `overlap` the chip stands where the two scenes are seen together. With it, that is the first of the next scene, from where that one comes in to where its own scene ends, and as an edge is dragged the strip goes with it, the edge staying under the pointer. Without it, it is the last of its own scene, and the strip holds still.',
    'A chip’s body moves its cut when onCutCommit is given: what one scene gains the other loses, so nothing after them moves. A scene keeps at least twice its longest transition.',
    'With a tempo, a cut within 6 px of a beat of the film as it plays lands on it, by where its scene ends, unless ⌃ or ⇧ is held; your own snapping (ScenesView’s snap) is asked first, and is told the keys held.',
    'A kind or an easing rested on is tried on the chip and told by onPreview, which is told null when what was is back; a press keeps it, one commit. A kind given to a plain cut gives it half a second, or as much of it as its scenes allow.',
    '`own`, easings of your own with their names, are in its libraries, each called by its name. `house`, the easings a team keeps, are on a shelf of their own in them, called `houseName` (“House”), and by their names too. With `ownInAll` (a draft) All holds those and your own too, and with `tapKeeps` (a draft) one tap on a tile takes an easing, as in EaseLibrary. `allows` says of an easing whether a transition may have it: one that may not is in no library and no quick pick, has no line in the menu and is not pasted, and a cut given its first length begins with one that may. A curve made by hand is told as ever, for your onJoinsCommit to refuse.',
    'POP UI ships no kinds and plays nothing: onPlay asks you to play a cut, from a second before it to a second after.',
    'Right click, a long press or ⇧ F10 opens its menu: length and easing, the kind, play, longer or shorter by a frame, the cut a frame earlier or later, on the beat, and no transition; only what you let be changed is there. menu(join, lines) changes it.',
    'Never: a hue at rest but the beat’s dot (colour is for what is chosen); a transition longer than its scenes allow; a second gesture while a hand has hold of the film.',
  ],
  states: [
    { state: 'rest', shows: 'Each chip on the raised ground in an even ring, its easing drawn in it.' },
    { state: 'hover', shows: 'The chip one step up in 140 ms with the grip of its edge; over a mark, its chip; its kind, its frames and its beat in the tooltip.' },
    { state: 'chosen', shows: 'The accent’s soft fill and an even 1.5 px accent ring inside; under a finger its grip.' },
    { state: 'focus', shows: 'An even 1.5 px accent ring inside the chip, or round the target of its edge.' },
    { state: 'dragging', shows: 'The edge: the frames both scenes are seen hatched over the strip’s height. The cut: its chip and the ends of its two scenes under the hand, with how far it has gone and both lengths in a tag.' },
    { state: 'only shown', shows: 'Without commits nothing drags and no key changes it; ↵ plays it (with onPlay).' },
  ],
  keys: [
    { keys: '← →', does: 'On a chip: the cut before or after, chosen and brought into view.' },
    { keys: 'Home End', does: 'On a chip: the first cut, the last.' },
    { keys: '⌥ ← →', does: 'The transition a frame longer or shorter; a key held down is one commit.' },
    { keys: '⇧ ← →', does: 'The cut a frame earlier or later (with onCutCommit).' },
    { keys: '↵', does: 'Its length and easing; where nothing can be changed, plays it.' },
    { keys: 'Space', does: 'Play it (with onPlay).' },
    { keys: 'F2', does: 'To its edge, a slider; F2 or Esc comes back.' },
    { keys: '← → ↑ ↓', does: 'On its edge: ← and ↑ a frame longer, → and ↓ a frame shorter.' },
    { keys: 'Home End', does: 'On its edge: none, and the most it may last.' },
    { keys: 'E', does: 'The library of easings, for a cut with a transition on it.' },
    { keys: '⌫', does: 'No transition: a plain cut (⌦ too).' },
    { keys: '⌃ ⌘ C', does: 'Copy its easing (Ctrl C off a Mac).' },
    { keys: '⌃ ⌘ V', does: 'Paste an easing on it (Ctrl V off a Mac).' },
    { keys: 'Esc', does: 'Put back what is in hand; otherwise choose none.' },
    { keys: '⇧ F10', does: 'Its menu.' },
  ],
  pointer: [
    'Press a chip: choose it. Press the chosen one again, or double click: its length and easing (where nothing can be changed, it plays). A press that becomes a drag opens nothing, nor does one that closes the open card or a menu. A press on a scene chooses none.',
    'Drag its edge: more frames or fewer. Drag its body: move the cut; ⌃ frees it from the beat.',
    'Near a side of the view the strip runs on under the hand.',
    'Right click: its menu, never the browser’s.',
  ],
  touch: [
    'A tap chooses, a second tap opens its card or your own picker of kinds; the card is a sheet.',
    'Only what is chosen is dragged: a drag on another chip is the strip’s, and scrubs it.',
    'Two fingers are the view’s wherever they land. Where the browser can vibrate, each frame a finger takes a transition or a cut over is felt.',
    'A long press opens its menu.',
  ],
  a11y: {
    role: 'A grid of one row, each cut a gridcell in it (aria-selected when chosen), one tab stop; the edge of a chip a slider in frames.',
    name: 'messages.transitions.transitions; a cut “Dissolve from scene 2 to scene 3, 12 frames”.',
    says: 'After a change: what it was, what it left, and how long the film then plays where that is another length (“Lengthen the transition, 18 frames, the film 2 minutes 5 seconds”); after a cut is moved, the lengths of its two scenes; at the most, “At most 24 frames”. Whether a cut is on the beat is its description.',
    notes: [
      'In a contrast theme a chip, the chosen one and the one in focus each have an outline of their own; off the beat is a ring, on it a disc.',
    ],
  },
  tokens: [
    '--pu-accent',
    '--pu-accent-soft-share',
    '--pu-duration-fast',
    '--pu-duration-press',
    '--pu-focus-ring',
    '--pu-ground-panel',
    '--pu-ground-raised',
    '--pu-ink-1',
    '--pu-ink-3',
    '--pu-keypopover-width',
    '--pu-line',
    '--pu-press-scale',
    '--pu-success',
    '--pu-timeline-grip',
    '--pu-transition-band',
    '--pu-transition-chip',
    '--pu-transition-edge',
    '--pu-transition-least',
    '--pu-transition-plain',
    '--pu-transition-radius',
    '--pu-transition-room',
    '--pu-type-sm',
    '--pu-warning',
  ],
  doDont: [
    { do: 'Set ScenesView’s overlap where your film plays shorter by its transitions, so the strip and its ruler are that film’s.', dont: 'Add the transitions up yourself to say how long the film is.' },
    { do: 'Name your kinds, and draw them by renderKind if a picture says more than an easing.', dont: 'Offer a kind your player cannot play.' },
  ],
  size: 88705,
};
