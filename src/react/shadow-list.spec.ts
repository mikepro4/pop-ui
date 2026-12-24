import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'ShadowList',
  family: 'labels',
  release: '0.5',
  entry: '/draft',
  exports: [
    'ShadowList',
    'ShadowListProps',
  ],
  purpose: 'A look’s shadows as a list, the top one first: each outside, inside or a glow, shown or hidden, with its strength in its row. The chosen one’s offset, blur, spread and colour are set under the list. Add, double, take away, and put in order by hand or by keys.',
  anatomy: [
    { part: 'Item', measure: 'ListItem: the grip, a true circle of 14 px in the shadow’s colour (whole for one outside, a ring for one inside, fading for a glow), its name, its opacity, the eye and ⋯' },
    { part: 'Foot', measure: 'A quiet Button, “Add a shadow”' },
    { part: 'Rows', measure: 'For the chosen shadow: its kind (Segmented), its offset (Pair), blur and spread (ValueRow) and its colour (ColourValue)' },
  ],
  api: `import type { JSX, Ref } from 'react';
// LookShadow: see Look.
// Controlled: see Value.
// ValueEvents: see useValue.

export function ShadowList(props: ShadowListProps): JSX.Element;

export type ShadowListProps = Controlled<readonly LookShadow[]> & ValueEvents<readonly LookShadow[]> & {
  /** Names the list, and is the label of a commit that has no better one. Not shown. Default "Shadows". */
  label?: string;
  /** The size of the words they are cast from, in px: offsets, blurs and spreads are then shown and typed in px. Left out,
   *  they are in ems, as a look keeps them. */
  em?: number;
  /** The most there can be. Default 8, which is the most a look holds. */
  most?: number;
  /** true, or the reason as words. */
  disabled?: boolean | string;
  ref?: Ref<HTMLDivElement>;
};`,
  contract: [
    'The value is the whole list, the top shadow first, as a look holds it: every change is a new list, and each gesture, in whichever control, is many inputs and one commit of it. Esc gives onCancel, and commits nothing.',
    'A hidden shadow stays in the list with `off: true`: it is not drawn, not written by lookCss and not counted by readable. Shown again, it does not say so.',
    'The first is chosen until another is. The choice goes with its shadow as the order changes; when that shadow is taken away, what stands in its place is chosen. A new one goes on top, a double under its own, and is chosen.',
    'With `em`, the words’ size in px, lengths are shown and typed in px and kept in ems; without it they are in ems. A glow has no offset: its row is dimmed.',
    'Each act is called for what it did: Add, Remove, Duplicate, Hide and Show “a shadow”. When one is taken away the keyboard goes to the next, else to the one before, and after the last to the button that adds.',
    'At `most` (8, the most a look holds) nothing more is added, and the button says why.',
    'It is as wide as its place. Where the place is as wide as what stands in it (a row of flex, an inline block) it asks for 20 times its type’s size: 240 px, 320 under a finger.',
    'Two of a kind are told apart by their number, from the top: “Outer 2”.',
  ],
  states: [
    { state: 'rest', shows: 'The items, the first chosen, and its values under the list.' },
    { state: 'hover', shows: 'The item on the well, its grip shown.' },
    { state: 'focus', shows: 'An even 1.5 px accent ring inside the item.' },
    { state: 'dragging', shows: 'The item lifted, a line where it will go.' },
    { state: 'empty', shows: '“No shadows”, and the button that adds one.' },
    { state: 'disabled', shows: 'At 40%, every value readable and none to be changed; a reason given as words in the tooltips.' },
  ],
  keys: [
    { keys: '↑ ↓', does: 'The shadow over or under, chosen.' },
    { keys: '⌥ ↑ ↓', does: 'Move the chosen shadow one place up or down: one commit a press.' },
    { keys: '⌫', does: 'Take the chosen shadow away.' },
    { keys: 'Home', does: 'The first shadow, chosen.' },
    { keys: 'End', does: 'The last shadow, chosen.' },
    { keys: 'Esc', does: 'During a gesture: put the list back.' },
    { keys: '⇧ F10', does: 'The shadow’s ⋯ menu.' },
  ],
  pointer: [
    'Press an item: choose it. Drag its grip: move it. Press the eye: hide or show it.',
    'Drag the name of a value, or type in its field: that value.',
    'Right click an item, or press ⋯: Duplicate and Remove.',
  ],
  touch: [
    'A strength is never cut: its field is wider there, and in a list under 19 times its type’s size its % goes before a figure does.',
    'The same list with items 52 px tall; a finger held on an item lifts it to be moved, and let go in its place opens its menu.',
    'A tap on a value’s row opens its Dial in a sheet, on the colour its picker; each is one commit.',
  ],
  a11y: {
    role: 'A group named by `label` holding the list (ListItems’ groups, one tab stop) and, for the chosen shadow, a group named after it.',
    name: 'An item its kind and number, “Inner”; its opacity “Inner, Opacity”; the eye “Hide Inner”, “Show Inner”.',
    says: 'ListItems’ own: a move says the place it reached.',
    notes: [
      'The circle in the shadow’s colour is decoration.',
      'The words are LOOKS_MESSAGES, replaced through MessagesProvider’s `looks`.',
    ],
  },
  tokens: [
    '--pu-shadowlist-colour',
    '--pu-swatch-edge',
    '--pu-row-inset',
    '--pu-ink-3',
    '--pu-space-1',
    '--pu-space-2',
  ],
  doDont: [
    { do: 'Give `em`, so that a shadow is set in the pixels it is seen in.', dont: 'Give another size than the words have: what is typed is then not what is drawn.' },
    { do: 'Hide a shadow to compare.', dont: 'Set its opacity to 0, and lose what it was.' },
  ],
  size: 85810,
};
