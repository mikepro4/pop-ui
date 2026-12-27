import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'EaseRow',
  family: 'time',
  release: '0.1',
  entry: '/react',
  exports: [
    'EaseRow',
    'EaseRowProps',
    'EaseRowState',
  ],
  purpose: 'An easing in a row, wherever one is held (a key, a motion, a transition, a stagger): its name, its picture, which is the control, the easing’s own name and its numbers. A press opens the library; a drag on the picture bends it: up stronger, down softer, right to arrive, left to leave, as one step.',
  anatomy: [
    { part: 'Row', measure: '24 px, as every row (comfortable 40, touch 52); columns: name 76 px · the glyph 48 × 24 · the easing’s name · its numbers; 8 px between', note: 'The name and the control stand in line with those of the ValueRows beside it: the name column is 96 px where the row is 320 px wide or more' },
    { part: 'Glyph button', measure: '48 × 24 (comfortable 48 × 32), the well, radius 7; EaseGlyph inside at 40 × 18 (22 where the well is taller); the arrow, kept while bent', note: 'Touch: 48 × 44' },
    { part: 'Easing’s name', measure: '12 px in ink 1: the preset’s name, or “Its own curve”, “Spring”, “Curve with points”' },
    { part: 'Numbers', measure: '11 px tabular in ink 3: a curve’s four (“.16 1 .30 1”), a spring’s felt length and bounce (“0.42 s · 0.3”), “4 steps”', note: 'Whole or not at all: where they have no room beside the name they are not drawn' },
  ],
  api: `import type { JSX, Ref } from 'react';
// Ease: see Time model.
// EaseChoices, EaseLibraryProps: see EaseLibrary.
// Commit: see useValue.
// MenuEntry: see Menu.

export function EaseRow(props: EaseRowProps): JSX.Element;

export type EaseRowProps = EaseChoices & {
  /** The easings a team keeps, on a shelf of their own in the row's library, and what that shelf is called: as EaseLibrary's. */
  house?: EaseLibraryProps['house'];
  houseName?: string;
  /** Draft, and may still change. Of the library it opens, as EaseLibrary's: whether All holds those and the person's own too,
   *  and whether one press on a tile takes it. */
  ownInAll?: boolean;
  tapKeeps?: boolean;
  /** The row's name. Default the easing words' easing ("Easing"). */
  label?: string;
  ease: Ease;
  onInput?(ease: Ease, gesture: string): void;
  /** One gesture's end; see \`ValueEvents.onCommit\` (return \`false\` when you do not apply it). */
  onCommit(c: Commit<Ease>): void;
  onCancel?(from: Ease, gesture: string): void;
  /** A press opens the library here (the consumer docks it); left out, the row opens its own popover. */
  onOpenLibrary?(): void;
  /** The library it opened is open (aria-expanded). */
  open?: boolean;
  mixed?: boolean;
  disabled?: boolean | string;
  /** Its right-click menu: lines of yours in the place of its own; a function of its own lines, to add to them or leave some
   *  out; or none. */
  menu?: readonly MenuEntry[] | false | ((lines: readonly MenuEntry[]) => readonly MenuEntry[]);
  ref?: Ref<HTMLDivElement>;
};

export type EaseRowState = 'rest' | 'hover' | 'dragging' | 'focus' | 'mixed' | 'disabled';`,
  contract: [
    'A drag on the glyph (3 px of slop, 8 for a finger) bends the curve from the feel nearest it: balance + dx ÷ 60, strength − dy ÷ 80; onInput each frame (the glyph and the picture follow); one onCommit on release (gesture "drag:n", labelled by `label`, default “Easing”); Esc cancels with onCancel(from).',
    'A bend of steps, a hold or a curve through points starts from the plain curve nearest it in shape: the commit turns it into a cubic-bezier, said by the name changing. A spring stays a spring: up and down change its bounce, sideways its felt length.',
    'A press without travel opens the library: onOpenLibrary when given; otherwise a Popover anchored to the row with BezierPad over the library (its dock), the keyboard in the find field; a Sheet with the library’s tiles under a finger.',
    'An easing rested on in the library is an input (gesture "rest:n"), leaving it a cancel; a press is the commit.',
    'Keys on the glyph: ← → balance by 0.1, ↑ ↓ strength by 0.05, each press one commit (a held key one commit on key up); ↵ and Space open the library.',
    '`menu` may be lines of yours, in the place of its own, or a function: it is given the row’s own lines and gives back those to show, so a line of yours stands beside them.',
    'The default menu: Every easing (E), Copy easing (⌃ ⌘ C), Paste easing (⌃ ⌘ V), Copy as CSS, a separator, Linear, Hold. Each line one commit or one copy.',
    '`own`, easings of your own with their names, are in its library, and the row calls one by its name when it is the easing in hand. `allows` says of an easing whether it may be chosen here: one that may not is not in the library, has no line in the menu, and pasted it is said to be nothing to paste. A curve made by hand (a bend, the pad’s handles) is told as ever, for your onCommit to refuse.',
    'Never: a commit per move; a second button on the row; the numbers cut, or wrapped onto a second line.',
  ],
  states: [
    { state: 'rest', shows: 'The glyph in its well in ink 2; the name in ink 1; the numbers in ink 3.' },
    { state: 'hover', shows: 'The well one step up in 140 ms; the glyph in ink 1 and its dot running.' },
    { state: 'pressed', shows: 'The glyph gives to 0.97 in 90 ms at a desk; under a finger it keeps its size.' },
    { state: 'focus', shows: 'An even 1.5 px accent ring inside the glyph’s button.' },
    { state: 'dragging', shows: 'The well held at hover, the curve and the numbers following at once, the arrow kept.' },
    { state: 'disabled', shows: 'At 40%, no drag; the reason in the tooltip, and as its description.' },
    { state: 'mixed', shows: 'Several things chosen with different easings: the glyph empty, the name “Mixed” in ink 3; no drag and no arrows, a pick from the library sets them all.' },
  ],
  keys: [
    { keys: '↵', does: 'On the glyph, as every key here: open the library.' },
    { keys: 'Space', does: 'Open the library.' },
    { keys: 'E', does: 'Open the library.' },
    { keys: '← →', does: 'Leave or arrive by a step (balance 0.1).' },
    { keys: '↑ ↓', does: 'Stronger or softer by a step (strength 0.05).' },
    { keys: 'Esc', does: 'During a bend, or while an arrow is held: cancel it.' },
    { keys: '⌃ ⌘ C', does: 'Copy the easing.' },
    { keys: '⌃ ⌘ V', does: 'Paste an easing, one commit.' },
    { keys: '⇧ F10', does: 'Its menu.' },
  ],
  pointer: [
    'Press the glyph: the library. Drag it: up stronger, down softer, right arrives, left leaves, one step for the whole drag.',
    'Rest 350 ms on the glyph: its tooltip, “Easing: Out, expo” with E and the sentence of the drag.',
    'Right click anywhere on the row: its menu, never the browser’s.',
  ],
  touch: [
    'The same drag by thumb, on a 48 × 44 target in a 52 px row; a tap opens the library in a Sheet (tiles two a row).',
    'A long press: its menu as a sheet of lines.',
  ],
  a11y: {
    role: 'The glyph is a button with aria-haspopup="dialog" and aria-expanded; the row a group named by its name.',
    name: '“Easing: Out, expo” (messages.ease.easingIs, with the easing’s name).',
    says: 'After a bend or a key step: the new name and numbers, “Its own curve, .20 1 .30 1”, in a polite live region.',
    notes: [
      'Reduced motion: the dot does not run; the press does not scale.',
    ],
  },
  tokens: [
    '--pu-well',
    '--pu-well-hover',
    '--pu-radius-control',
    '--pu-corner-shape',
    '--pu-ink-1',
    '--pu-ink-2',
    '--pu-ink-3',
    '--pu-focus-ring',
    '--pu-type',
    '--pu-type-sm',
    '--pu-row',
    '--pu-row-name',
    '--pu-row-inset',
    '--pu-row-gap',
    '--pu-duration-fast',
    '--pu-duration-press',
    '--pu-press-scale',
    '--pu-easerow-glyph-w',
    '--pu-easerow-glyph-h',
  ],
  doDont: [
    { do: 'Store on onCommit, draw on onInput.', dont: 'Store every move of a bend.' },
    { do: 'Use the same row for every easing (a key, a motion, a transition).', dont: 'Draw an easing as a select of names.' },
  ],
  size: 67655,
};
