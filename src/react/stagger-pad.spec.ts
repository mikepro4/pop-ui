import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'StaggerPad',
  family: 'time',
  release: '0.4',
  entry: '/draft',
  exports: [
    'StaggerPad',
    'StaggerOrder',
    'Stagger',
    'StaggerPadProps',
    'staggerRanks',
    'staggerStarts',
    'pullOf',
    'StaggerPull',
    'MOTION_MESSAGES',
    'MotionMessages',
  ],
  purpose: 'A stagger drawn and edited as a curve: across, a piece’s place in the order; up, its share of the spread. The gap between pieces, the order (reading, backwards, from the middle, from the ends, random) and the pace, an easing from the same library as every other curve; the pieces’ starts stand under it as bars, and dragging one bends the pace through it.',
  anatomy: [
    { part: 'Pad', measure: 'A BezierPad titled “Start over the pieces”, 150 px tall, as wide as its place (200 px beside the bars): across a piece’s rank in the order from 0 to 1, up its share of the spread; its two handles and four numbers as BezierPad’s' },
    { part: 'Bars', measure: 'Under the pad, or beside it where there is room: a bar a piece, 4 px tall, 2 px apart, radius 2, from its start for `each` seconds, the ink at 55% (the chosen piece ink 1), as wide in all as the last start and `each`; a 1 px line over them as long as the spread', note: 'Past 40 pieces the bars become 1 px ticks on one line' },
    { part: 'Paces', measure: 'EaseLibrary as a strip under the pad: six quick picks (Even, Slowing, Quickening, then starred and recent), then “All 58”' },
    { part: 'Order', measure: 'A Segmented of five short words (Reading, Backwards, Middle, Ends, Random), on two or three lines where it is narrow' },
    { part: 'Gap', measure: 'A ValueRow in seconds (step 0.005, 0 to 0.5) with the clock icon as its prefix; the spread and the count in 11 px ink 3: “Spread 0.48 s · 12 pieces”; while the order is Random, a divider and New order (an IconButton of 24 px) after them' },
    { part: 'Touch', measure: 'The same parts at touch sizes: the pad 200 px tall, the gap’s row opens the Dial, bars 6 px tall in one target at least 44 px tall' },
  ],
  api: `import type { JSX, Ref } from 'react';
// Ease: see Time model.
// EaseChoices, EaseLibraryProps: see EaseLibrary.
// Commit: see useValue.

export function StaggerPad(props: StaggerPadProps): JSX.Element;

export type StaggerOrder = 'forward' | 'backward' | 'middle' | 'ends' | 'random';

/** A stagger: seconds between two ranks, the order, the pace of the starts, the random order's seed, and \`most\`, the
 *  longest the spread may be in seconds. A pace that goes past its end (a spring that bounces) starts some pieces later
 *  than the spread is long, whatever \`most\` says. */
export type Stagger = {
  gap: number;
  order: StaggerOrder;
  pace: Ease;
  seed?: number;
  most?: number;
};

/** The easings it offers are its paces: \`own\` and \`allows\` are of those. */
export type StaggerPadProps = EaseChoices & {
  /** The easings a team keeps, on a shelf of their own in the library of paces, and what that shelf is called: as EaseLibrary's. */
  house?: EaseLibraryProps['house'];
  houseName?: string;
  /** Draft, and may still change. Of the library of paces, as EaseLibrary's: whether All holds those and the person's own too, and whether
   *  one press on a tile takes it (a row it takes at one press anyway). */
  ownInAll?: boolean;
  tapKeeps?: boolean;
  value: Stagger;
  onInput?(value: Stagger, gesture: string): void;
  /** One gesture's end, the whole stagger; see \`ValueEvents.onCommit\` (return \`false\` when you do not apply it). */
  onCommit(c: Commit<Stagger>): void;
  onCancel?(from: Stagger, gesture: string): void;
  /** How many pieces it is over (letters, words, layers). */
  count: number;
  /** The seconds a piece takes, for the bars. Default 0.6. */
  each?: number;
  /** A piece's words, on its bar and to a reader ("the third word, open"). Default its number. */
  pieceName?(index: number): string;
  /** Several things chosen, with different staggers: nothing of \`value\` is drawn, and a change sets them all. */
  mixed?: boolean;
  /** Its accessible name, and its commits' label. Default "Stagger". */
  label?: string;
  /** true, or the reason as words. */
  disabled?: boolean | string;
  ref?: Ref<HTMLDivElement>;
};

/**
 * Each piece's rank in the order, by its index. From the middle, and from the ends, pieces equally far share a rank, so
 * they start together (halves, for an even count from the middle: 1.5, 0.5, 0.5, 1.5). A random order is the seed's:
 * the same seed gives the same order everywhere.
 */
export function staggerRanks(count: number, order: StaggerOrder, seed?: number): number[];

/**
 * Each piece's start, in seconds after the first start, by its index: the pace read at the piece's share of the way
 * through the order, times the spread. One piece, or a gap of 0, and all start at once. A pace that winds up (goes
 * below 0) never starts a piece before the first: it starts with it. One that goes past 1 starts pieces after the
 * spread's end.
 */
export function staggerStarts(stagger: Stagger, count: number): number[];

/**
 * A hand on a piece \`share\` of the way through the order: the pace that starts it \`to\` of the way through the spread.
 *
 * For whoever draws the starts and lets one be pulled, as the pad's bars and ticks are: call it once as the hand takes
 * hold, then what it gave for each place the hand comes to, which is seconds after the first start over the spread (with
 * no spread there is nothing to pull). The share is the piece's rank (staggerRanks) less the least of the ranks, over
 * what lies between the least and the greatest. The pieces then start where staggerStarts has them at the pace it gives.
 *
 *   const pull = pullOf(stagger.pace, share);
 *   const next = { ...stagger, pace: pull((start + dx / pixelsPerSecond) / spread) };
 *
 * Where the piece already stands, the pace is what it was, to the letter. The pace keeps its balance down to no strength
 * at all, a straight line; that one has no side, and goes to the one the piece is pulled to. So a bar taken past even by
 * one drag comes back through it by the next.
 */
export function pullOf(pace: Ease, share: number): StaggerPull;

/** What a hand on a piece gives: the pace that starts it \`to\` of the way through the spread, or as near as it can. */
export type StaggerPull = (to: number) => Ease;

export const MOTION_MESSAGES: MotionMessages;

export type MotionMessages = {
  /** A spring's pad, and what its commits are called: "Spring". */
  spring: string;
  /** Its two controls: how long it feels and how much it bounces. */
  feels: string;
  bounce: string;
  /** The words beside the two marks on its picture; the key's stands where the spring lands when a key comes first. */
  marks: Readonly<Record<'feels' | 'settles' | 'key', string>>;
  /** Under the picture: "Feels 0.36 s", "Settles 0.60 s", "Past 4.6%". */
  feelsFor: (seconds: string) => string;
  settlesIn: (seconds: string) => string;
  goesPast: (percent: string) => string;
  /** In their place while the easing given is not a spring; no longer than they are, or their line has a hole. */
  shownAsSpring: string;
  /** The picture in words: "Spring: feels 0.36 seconds, bounce 0.3". */
  springPicture: (felt: string, bounce: string) => string;
  /** In the picture's tooltip: what a drag of it does. */
  dragHow: string;
  /** Said after a commit: "Spring, feels 0.36 seconds, settles 0.60 seconds, bounce 0.3". */
  springSaid: (felt: string, settles: string, bounce: string) => string;
  /** The commit that turned another easing into a spring. */
  becameSpring: string;
  settleOnKey: string;
  /** Why Settle on the key is there, in its tooltip and said after a commit. */
  squeezed: (settles: string, key: string) => string;
  /** A stagger's pad, and what its commits are called: "Stagger". */
  stagger: string;
  /** Over its curve: how the starts (up) lie over the pieces (across). */
  startOver: string;
  /** The curves it leads with, by what they do to the pieces: linear, in and out. */
  pace: string;
  paces: Readonly<Record<'even' | 'slowing' | 'quickening', string>>;
  /** The whole easing library, in its menu. */
  library: string;
  /** The bars, a piece's own name, its start in its tooltip and on the bar in hand, and both as a reader hears them. */
  starts: string;
  piece: (n: string) => string;
  startsAt: (seconds: string) => string;
  startTag: (seconds: string) => string;
  pieceStarts: (piece: string, seconds: string) => string;
  order: string;
  orders: Readonly<Record<StaggerOrder, string>>;
  /** The button that puts a random order in another one. */
  newOrder: string;
  gap: string;
  /** Beside the gap: "Spread 0.48 s · 12 pieces"; the count alone while several staggers are shown. */
  spreadOver: (seconds: string, pieces: string) => string;
  pieces: (count: number) => string;
  copyStagger: string;
  pasteStagger: string;
  noStagger: string;
  /** Said after a commit: "Stagger, 12 pieces over 0.48 seconds, from the middle, slowing". */
  staggerSaid: (name: string, pieces: string, seconds: string, order: StaggerOrder, pace: string) => string;
};`,
  contract: [
    'Ranks: forward is the index, backward count − 1 − index, middle |index − (count − 1) ÷ 2| and ends (count − 1) ÷ 2 − that, so pieces equally far share a start; random a shuffle of the indices by a seeded generator (the same seed, the same order each time), its seed kept in the value.',
    'Starts: spread = gap × (the greatest rank − the least), held to most when given; a piece’s share is (its rank − the least) ÷ that, and it starts easeAt(pace, share) × spread after the first, never before it; with one piece, or a gap of 0, every piece starts at once. The pace is any easing of the time model: linear is even, in slowing, out quickening.',
    'Every control is one commit of the whole stagger: the pad’s handle drags and numbers (BezierPad’s gestures), the order, the gap (a scrub, a typed value, a step), a pace picked from the strip, labelled by `label`, default “Stagger”; onInput each frame of a drag; Esc cancels. A pace rested on in the strip is an input (gesture "rest:n"), leaving it a cancel.',
    'A piece’s bar dragged sideways bends the pace through it: the pace’s balance is kept (a spring’s felt length) and its strength (a spring’s bounce) found, so that the piece starts where it was taken; where no strength reaches it, the pace holds at the nearest. A hold, steps or a curve through points becomes a plain curve. One commit.',
    'New order (Random) draws a new seed, one commit; the other orders keep the seed as it is.',
    'pullOf(pace, share) is the sum behind a pulled bar, for starts you draw yourself: called once as the hand takes hold, it gives a function that answers each place in the spread the hand comes to with the pace that starts the piece there.',
    '`own`, easings of your own with their names, are among the paces, each called by its name. `house`, the easings a team keeps, are on a shelf of their own in the whole library, called `houseName` (“House”), and by their names too. With `ownInAll` (a draft) All holds those and your own too. `tapKeeps` (a draft) is handed on; the library here is rows, which one press takes anyway. `allows` says of a pace whether it may be chosen here: one that may not is in neither the strip nor the library, has no line in the menu, and a stagger or an easing pasted with it is said to be none. A pace made by hand (a handle, a bar) is told as ever, for your onCommit to refuse.',
    'The pad draws the starts only; the pieces’ own motion is yours, placed by staggerStarts.',
    'Never: a random order that changes on every draw; a commit per move.',
  ],
  states: [
    { state: 'rest', shows: 'The curve with its handles, the bars of the starts under the spread’s line, the order chosen, the gap and the read-out.' },
    { state: 'hover', shows: 'A bar ink 1 with its piece’s name and “Starts at 0.12 s” in a tooltip after 350 ms; a handle 12 px.' },
    { state: 'pressed', shows: 'A bar or handle held fills ink 1.' },
    { state: 'focus', shows: 'An even 1.5 px accent ring on the focused handle, bar or control.' },
    { state: 'dragging', shows: 'The curve and every bar follow at once; the bar dragged carries its start in an accent tag.' },
    { state: 'disabled', shows: 'At 40%, no gesture; the reason in words at its foot, and as the description.' },
    { state: 'mixed', shows: 'Several things chosen with different staggers: the curve and the bars give way to “Mixed”, no order is chosen, the gap says Mixed; a change sets them all.' },
  ],
  keys: [
    { keys: '← →', does: 'On a handle: its rank by 0.01 (⇧ 0.1, ⌥ 0.001). On the bars: the chosen piece’s start by a thirtieth of a second (⇧ ten, ⌥ a tenth), bending the pace. In the order: the order before or after.' },
    { keys: '↑ ↓', does: 'On a handle: its share by 0.01 (⇧ 0.1, ⌥ 0.001). On the bars: the piece before or after. In the order: the order before or after.' },
    { keys: 'Home', does: 'On the bars: the first piece. In the order: the first.' },
    { keys: 'End', does: 'On the bars: the last piece. In the order: the last.' },
    { keys: 'E', does: 'The whole easing library for the pace.' },
    { keys: '⌘ C', does: 'Copy the stagger, from any of its controls but a number being typed.' },
    { keys: '⌘ V', does: 'Paste a stagger, one commit; an easing on the clipboard becomes its pace.' },
    { keys: '⌃ ⌘ C', does: 'On a handle: copy the pace alone.' },
    { keys: '⌃ ⌘ V', does: 'On a handle: paste an easing as the pace.' },
    { keys: 'Esc', does: 'During a drag, while an arrow is held or a pace is being tried: cancel it.' },
    { keys: '⇧ F10', does: 'The stagger’s menu.' },
  ],
  pointer: [
    'Drag a handle: the pace; ⌃ held during the drag frees it from snapping to thirds and level.',
    'Drag a bar sideways: the pace bends through that piece’s start.',
    'Rest on a pace in the strip: the bars show it (onInput); leave: back; press: kept.',
    'Right click on the pad or the bars: Even, Slowing, Quickening, Library… (E), a separator, Order, Copy the stagger, Paste the stagger. On the gap: the value’s own menu.',
  ],
  touch: [
    'The same component at touch sizes: the pad’s handles 16 px on 44 px targets, the order a Segmented of 44 px, the gap’s row opening the Dial (one commit at rest).',
    'A press on the bars takes the nearest piece; drag it sideways to move its start. Up or down the page scrolls.',
    'The gap’s Dial says the spread and the count under its name and has the stagger’s menu, with the order and the paces. A long press on the pad: the same menu.',
  ],
  a11y: {
    role: 'A group named by `label`: the pad (BezierPad’s two sliders), the bars a listbox, “When each piece starts” (each piece an option with its start), the order a radiogroup, the gap a spinbutton, under a finger a button that opens its Dial.',
    name: '`label`, default “Stagger”; a bar “Piece 3, starts at 0.12 seconds”, or your own name for the piece (pieceName).',
    says: 'After each commit: “Stagger, 12 pieces over 0.48 seconds, from the middle, slowing” in a polite live region; after a bar’s, the piece and its start first.',
    notes: [
      'Reduced motion: nothing runs; the bars are still.',
    ],
  },
  tokens: [
    '--pu-ink-1',
    '--pu-ink-3',
    '--pu-accent',
    '--pu-focus-ring',
    '--pu-type-sm',
    '--pu-bezierpad-handle',
    '--pu-staggerpad-bar',
    '--pu-staggerpad-bar-gap',
    '--pu-staggerpad-bar-ink',
    '--pu-staggerpad-pad',
  ],
  doDont: [
    { do: 'Edit the pace as a curve on the same pad as every easing.', dont: 'Offer Even, Slowing and Quickening as a separate setting from the curve.' },
    { do: 'Keep the random order’s seed in the value.', dont: 'Shuffle again on every draw: the pieces would start in another order each time.' },
  ],
  size: 80204,
};
