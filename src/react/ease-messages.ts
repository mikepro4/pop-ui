// The words of the easing parts (the picture of an easing, its row, the library, the Bézier pad, the curve editor),
// and the words of easing that the time family shares (the timeline reads easing, easy ease, hold… from here). They
// live in this module, which only the easing parts import, so a page that draws none of them carries none of them.
// A MessagesProvider replaces any of them by its `ease` field; the parts read them with useEaseWords(). No React
// here and no "use client": a server component can read the words.
import type { EaseKind } from '../time/types.ts';

export type EaseMessages = {
  /** A row's name, and the first words of an easing's control: "Easing". */
  easing: string;
  /** The library's name: "Easings". */
  easings: string;
  /** The line and the button that open the whole library. */
  everyEasing: string;
  /** The strip's button: "All 58". */
  allEasings: (count: number) => string;
  findEasing: string;
  noEasing: string;
  shelves: Readonly<Record<'all' | 'starred' | 'recent' | 'yours', string>>;
  /** The shelf of the easings a team keeps, where the application gives them no name (`houseName`). */
  houseShelf: string;
  noneStarred: string;
  noneRecent: string;
  noneYours: string;
  star: (name: string) => string;
  unstar: (name: string) => string;
  keep: string;
  keepAs: string;
  /** The field a name is typed in, to keep an easing or rename one. */
  easeName: string;
  use: string;
  renameEasing: string;
  deleteEasing: string;
  copyAsCss: string;
  copyEasing: string;
  pasteEasing: string;
  /** An easing in its place in the library: "Out, expo, Arrive, 8 of 10". */
  inGroup: (name: string, group: string, at: number, of: number) => string;
  /** What the row's control is called: "Easing: Out, expo". */
  easingIs: (name: string) => string;
  /** The sentence of the row's drag, in its tooltip. */
  bendHow: string;
  /** Said after a bend or a step: "Its own curve, .20 1 .30 1". */
  easeSaid: (name: string, numbers: string) => string;
  /** What each kind of easing is called, when it has no preset's name. */
  kindNames: Readonly<Record<EaseKind, string>>;
  ownCurve: string;
  curve: string;
  curveWithPoints: string;
  spring: string;
  steps: (count: number) => string;
  /** What the pad says in the room of its numbers when the easing is not a curve. */
  notACurve: Readonly<Record<'hold' | 'spring' | 'steps' | 'points' | 'smooth', string>>;
  handleLeaving: string;
  handleArriving: string;
  handleAt: (time: string, value: string) => string;
  /** Names a preset by its id, to translate the 58 (English when left out). */
  easeNames: Readonly<Record<string, string>>;
  groupNames: Readonly<Record<string, string>>;
  /** One sentence for each group, in its title's tooltip. */
  groupAbout: Readonly<Record<string, string>>;
  // The curve editor.
  curves: string;
  valueGraph: string;
  speedGraph: string;
  showSpeed: string;
  showValue: string;
  easyEase: string;
  easeIn: string;
  easeOut: string;
  linear: string;
  hold: string;
  flatten: string;
  stronger: string;
  softer: string;
  joined: string;
  broken: string;
  joinKey: string;
  breakKey: string;
  /** Said when a keyframe's speed cannot carry through it (a spring, steps or hold beside it, or a flat side). */
  cannotJoin: string;
  snappingOn: string;
  snappingOff: string;
  fit: string;
  zoom: string;
  selectEveryKey: string;
  everyValue: string;
  previousKey: string;
  nextKey: string;
  show: (name: string) => string;
  hide: (name: string) => string;
  values: string;
  tools: string;
  out: string;
  in: string;
  influence: string;
  speed: string;
  squeezed: string;
  noKeys: (name: string) => string;
  /** The curves in a timeline too low for all of them: what is folded and, where its top edge is dragged, how to see it. */
  foldedCurves: (edge: boolean) => string;
  /** A keyframe: "Opacity, keyframe at 0.70 seconds, 100%, Curve". */
  keyAt: (row: string, seconds: string, value: string, kind: string) => string;
  /** The segment in hand: "Opacity 0 to 100 % · 0.20 to 0.70 s". */
  segment: (name: string, from: string, to: string, unit: string, start: string, end: string) => string;
  /** Said after each commit: "Easy ease, Opacity 0.20 to 0.70 seconds". */
  segmentSaid: (what: string, name: string, start: string, end: string) => string;
  secondsShort: string;
  perSecond: (unit: string) => string;
  moveKeys: string;
  keyValue: string;
  stretchKeys: string;
  /** A handle of the box round several keyframes: "Stretch 4 keyframes from the right". */
  stretchFrom: (count: number, side: 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'nw') => string;
  /** What a stretch comes to: its share of what it was, and in time its new length too: "1.20 s, 150%". */
  stretched: (percent: number, seconds?: string) => string;
  copied: string;
  nothingToPaste: string;
};

export const EASE_MESSAGES: EaseMessages = {
  easing: 'Easing',
  easings: 'Easings',
  everyEasing: 'Every easing',
  allEasings: (count) => `All ${count}`,
  findEasing: 'Find an easing',
  noEasing: 'No easing is called that. Try out, spring or snap.',
  shelves: { all: 'All', starred: 'Starred', recent: 'Recent', yours: 'Yours' },
  houseShelf: 'House',
  noneStarred: 'Star an easing to keep it here.',
  noneRecent: 'The easings you pick come here.',
  noneYours: 'Keep a curve of your own to find it here.',
  star: (name) => `Star ${name}`,
  unstar: (name) => `Unstar ${name}`,
  keep: 'Keep',
  keepAs: 'Keep as…',
  easeName: 'Name',
  use: 'Use',
  renameEasing: 'Rename…',
  deleteEasing: 'Delete',
  copyAsCss: 'Copy as CSS',
  copyEasing: 'Copy easing',
  pasteEasing: 'Paste easing',
  inGroup: (name, group, at, of) => `${name}, ${group}, ${at} of ${of}`,
  easingIs: (name) => `Easing: ${name}`,
  bendHow: 'Drag it: up stronger, down softer, right arrives, left leaves.',
  easeSaid: (name, numbers) => (numbers ? `${name}, ${numbers}` : name),
  kindNames: { linear: 'Linear', hold: 'Hold', curve: 'Curve', spring: 'Spring', steps: 'Steps', points: 'Curve with points', smooth: 'Smooth' },
  ownCurve: 'Its own curve',
  curve: 'Curve',
  curveWithPoints: 'Curve with points',
  spring: 'Spring',
  steps: (count) => `${count} steps`,
  notACurve: {
    hold: 'Hold: the value waits, then jumps',
    spring: 'A spring: set it by its feel',
    steps: 'Steps: the value jumps at each',
    points: 'A curve with points of its own',
    smooth: 'Smooth: one curve through the keyframes',
  },
  handleLeaving: 'Handle leaving the keyframe before',
  handleArriving: 'Handle arriving at the keyframe',
  handleAt: (time, value) => `time ${time}, value ${value}`,
  easeNames: {},
  groupNames: {},
  groupAbout: {
    basic: 'The five every tool means.',
    arrive: 'Fast, then slow: for what comes in and settles.',
    leave: 'Gentle at first, quick at the end: for what goes away.',
    through: 'Slow at both ends: for what moves from one place to another.',
    past: 'Goes a little past and comes back, or winds up first.',
    spring: 'A spring: set by how long it feels and how much it bounces.',
    bounce: 'Lands and bounces, or cuts through at once.',
    steps: 'Jumps in equal steps, like a clock’s hand.',
  },
  curves: 'Curves',
  valueGraph: 'Value',
  speedGraph: 'Speed',
  showSpeed: 'Show speed',
  showValue: 'Show value',
  easyEase: 'Easy ease',
  easeIn: 'Ease in',
  easeOut: 'Ease out',
  linear: 'Linear',
  hold: 'Hold',
  flatten: 'Flatten',
  stronger: 'Stronger',
  softer: 'Softer',
  joined: 'Joined',
  broken: 'Broken',
  joinKey: 'Join the keyframe',
  breakKey: 'Break the keyframe',
  cannotJoin: 'Not joined: the speed cannot carry through this keyframe',
  snappingOn: 'Snapping',
  snappingOff: 'Snapping off',
  fit: 'Fit',
  zoom: 'Zoom',
  selectEveryKey: 'Select every keyframe',
  everyValue: 'Every value overlaid',
  previousKey: 'Keyframe before',
  nextKey: 'Keyframe after',
  show: (name) => `Show ${name}`,
  hide: (name) => `Hide ${name}`,
  values: 'Values',
  tools: 'Tools',
  out: 'out',
  in: 'in',
  influence: 'Influence',
  speed: 'Speed',
  squeezed: 'Squeezed to land on the keyframe',
  noKeys: (name) => `No keyframes: press K on ${name} to add one`,
  foldedCurves: (edge) => `The values, the numbers and the easings are folded: ${edge ? 'drag the top edge up' : 'they need more height'}`,
  keyAt: (row, seconds, value, kind) => `${row}, keyframe at ${seconds} seconds, ${value}, ${kind}`,
  segment: (name, from, to, unit, start, end) => `${name} ${from} to ${to}${unit ? ` ${unit}` : ''} · ${start} to ${end} s`,
  segmentSaid: (what, name, start, end) => `${what}, ${name} ${start} to ${end} seconds`,
  secondsShort: 's',
  perSecond: (unit) => `${unit}/s`,
  moveKeys: 'Move keyframes',
  keyValue: 'Keyframe value',
  stretchKeys: 'Stretch keyframes',
  stretchFrom: (count, side) => `Stretch ${count} keyframes from the ${{ n: 'top', ne: 'top right', e: 'right', se: 'bottom right', s: 'bottom', sw: 'bottom left', w: 'left', nw: 'top left' }[side]}`,
  stretched: (percent, seconds) => `${seconds ? `${seconds} s, ` : ''}${percent}%`,
  copied: 'Copied',
  nothingToPaste: 'No easing to paste',
};
