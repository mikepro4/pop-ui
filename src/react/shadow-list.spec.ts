import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'ShadowList',
  family: 'labels',
  release: '0.5',
  entry: '/draft',
  exports: [
    'ShadowList',
    'ShadowListProps',
    'ListedShadow',
    'ShadowRow',
    'LookRowSays',
    'LookColourRow',
  ],
  purpose: 'A look’s shadows as a list, the top one first: each outside, inside or a glow, shown or hidden, with its strength in its row. The chosen one’s offset, blur, spread and colour are set under the list. Add, double, take away, and put in order by hand or by keys.',
  anatomy: [
    { part: 'Item', measure: 'ListItem: the grip, a true circle of 14 px in the shadow’s colour (whole for one outside, a ring for one inside, fading for a glow), its name, its opacity, the eye and ⋯' },
    { part: 'Key mark', measure: 'With `keyed`: ListItem’s, a 12 px diamond after the name', note: 'Under a finger, in a list up to 324 px wide, it hangs under the circle' },
    { part: 'Foot', measure: 'A quiet Button, “Add a shadow”' },
    { part: 'Rows', measure: 'For the chosen shadow: its kind (Segmented), its offset (Pair), blur and spread (ValueRow) and its colour (ColourValue)' },
  ],
  api: `import type { JSX, ReactNode, Ref } from 'react';
// LookShadow: see Look.
// Controlled, Keyed: see Value.
// ValueEvents: see useValue.

export function ShadowList(props: ShadowListProps): JSX.Element;
export function ShadowList<S extends ListedShadow>(props: ShadowListProps<S>): JSX.Element;
export function ShadowList(props: ShadowListProps): JSX.Element;

export type ShadowListProps<S extends ListedShadow = LookShadow> = Controlled<readonly S[]> & ValueEvents<readonly S[]> & {
  /** Names the list, and is the label of a commit that has no better one. Not shown. Default "Shadows". */
  label?: string;
  /** The size of the words they are cast from, in px: offsets, blurs and spreads are then shown and typed in px. Left out,
   *  they are in ems, as a look keeps them. */
  em?: number;
  /** The kinds you have, of 'drop', 'inner' and 'glow': the others are not offered. One that is of another kind already shows
   *  it, and keeps it until it is given one of yours. Default all three. */
  kinds?: readonly LookShadow['kind'][];
  /** The most there can be. Default 8, which is the most a look holds. */
  most?: number;
  /** The most a strength may be, in %, where yours can be more than whole: 200 for one drawn twice over. It is never under
   *  100, and one that is no finite number is 100. Default 100, which is the most a look keeps and \`lookCss\` draws. */
  opacityMost?: number;
  /** The chosen shadow, by its place; null for none. Left out, the list keeps it, the first to begin with. */
  chosen?: number | null;
  /** Another shadow is chosen, or an act on the list has put the chosen one in another place: after the commit of that act. */
  onChosen?(index: number | null): void;
  /** What Add puts in, and what a row's reset goes back to, each number held to its bounds. Give it where your shadows have not every value of a look's. */
  fresh?: S;
  /** The eye, which keeps a shadow without drawing it (\`off\`). false where yours cannot be hidden. Default true. */
  eye?: boolean;
  /** Whether a value of this shadow moves in time: 'here', with a key at the playhead, 'some', with keys at other moments. Its
   *  line then has the mark of a key after its name, as a ListItem's, and says so to a reader, though its rows are not open. */
  keyed?(shadow: S, index: number): Keyed;
  /** Whether the shadow at one place may go to another: true, or why not in words. Then it stays, and the words are shown
   *  where it would have gone and said. */
  mayMove?(from: number, to: number): true | string;
  /** What you say of a row: its sentence, what stands after its value or under it, that it is mixed, or not to be changed.
   *  \`opacity\` stands on the shadow's own line: it has nothing under it, what is after it stands before the eye, and its
   *  sentence shows on a rest on its field, and under a finger is only heard. */
  row?(row: ShadowRow, shadow: S, index: number): LookRowSays | undefined;
  /** Rows of your own, after the chosen shadow's. */
  rowsAfter?(shadow: S, index: number): ReactNode;
  /** Your own control for the colour, in its row; where it answers nothing, the picker's field. */
  colour?(row: LookColourRow<'colour'>): ReactNode;
  /** Which row a gesture is made in, once, before anything else is told of it. */
  onRow?(row: ShadowRow, gesture: string, index: number): void;
  /** true, or the reason as words. */
  disabled?: boolean | string;
  ref?: Ref<HTMLDivElement>;
};

/** A shadow of the list: a look's, or one that has not every value of it. */
export type ListedShadow = {
  readonly [K in keyof LookShadow]?: LookShadow[K] | undefined;
};

/** A row of the chosen shadow by its name; \`opacity\` is the strength on every shadow's own line. */
export type ShadowRow = 'kind' | 'offset' | 'blur' | 'spread' | 'colour' | 'opacity';

export type LookRowSays = {
  /** Its sentence, as any row's: on a rest on the name at a desk, under the name under a finger, and in the control's description. */
  about?: string;
  /** After the value, at the end of its line: a small button, a mark. */
  after?: ReactNode;
  /** Under the row, as wide as it: rows of your own. */
  below?: ReactNode;
  /** Several values at once. What is set is then told also where it is the value given. */
  mixed?: boolean;
  /** true, or the reason as words: this one value is not to be changed. */
  disabled?: boolean | string;
};

/** What your own colour control is given: the colour (#rrggbb, or #rrggbbaa), and where it tells what it does. */
export type LookColourRow<Row extends string = string> = Required<ValueEvents<string>> & {
  row: Row;
  label: string;
  value: string;
  /** Whether it may be less than opaque. */
  alpha: boolean;
  mixed: boolean;
  disabled: boolean | string;
};`,
  contract: [
    'The value is the whole list, the top shadow first, as a look holds it: every change is a new list, and each gesture, in whichever control, is many inputs and one commit of it. Esc gives onCancel, and commits nothing.',
    'A hidden shadow stays in the list with `off: true`: it is not drawn, not written by lookCss and not counted by readable. Shown again, it does not say so.',
    'The first is chosen until another is. The choice goes with its shadow as the order changes; when that shadow is taken away, what stands in its place is chosen. A new one goes on top, a double under its own, and is chosen.',
    'With `em`, the words’ size in px, lengths are shown and typed in px and kept in ems; without it they are in ems. A glow has no offset: its row is dimmed.',
    'Reset, in the menu of a value’s row or by a double-click on its name, puts back what `fresh` has, in one commit: on the offset’s row both of its numbers, on the choice of a kind its kind. A number of `fresh` outside its bounds is held to them, there and by Add, and none is rounded.',
    'Each act is called for what it did: Add, Remove, Duplicate, Hide and Show “a shadow”. When one is taken away the keyboard goes to the next, else to the one before, and after the last to the button that adds.',
    'At `most` (8, the most a look holds) nothing more is added, and the button says why.',
    '`kinds` names the kinds you have, and the others are not offered. A shadow that is of another already shows it among them and keeps it: nothing is changed by being shown, and once it is given one of yours the other is gone from the choice. With no more than one to choose there is no row for it. Without `fresh`, Add puts in one of the first kind you have.',
    'A strength goes to 100%. `opacityMost` lets it go above, for a shadow or a glow you draw more than whole: it is kept as the share it is (1.5 for 150%). It is never under 100, and one that is no finite number is 100. A look has no such thing: readLook brings it back to 1, and lookCss draws it so.',
    'It is as wide as its place. Where the place is as wide as what stands in it (a row of flex, an inline block) it asks for 20 times its type’s size: 240 px, 320 under a finger. From 264 px, a panel’s width, no word and no figure in it is cut, in any density; at a desk from 240, what is left inside such a panel.',
    'Two of a kind are told apart by their number, from the top: “Outer 2”.',
    'The choice can be yours: `chosen`, a place in the list or null for none, and `onChosen`, told at a press and, after an act on the list has been committed, where the chosen shadow is now.',
    'A shadow may hold less than a look’s, and more. A row whose value it has not is not drawn, and that value is never written; what the list does not know is kept. Give `fresh`, what Add puts in, and `eye: false` where yours cannot be hidden.',
    '`mayMove(from, to)` refuses a move in words, for a carry and for ⌥ ↑ ↓ alike: there is no line where it may not go, the words stand there, and nothing is committed.',
    '`row` says of a row what stands after its value and under it, that it is `mixed` (what is set is then told also where it is the value given: `onRow` tells which row that was), or `disabled`, with its reason. A shadow with a value that is not to be changed is not taken away either: the reason is shown on it and said.',
    '`keyed` says of a shadow that a value of it moves in time. The mark is on its line whether its rows are open or not: with one shadow open at a time, it is how the others say it. What a key at a row looks like stays yours, in that row’s `after`.',
    '`about`, in what `row` says, is a row’s sentence, shown as any ValueRow shows its own: on a rest on the name at a desk, under the name under a finger, and in the control’s description. A strength has no name of its own to rest on: its sentence shows on its field, and under a finger is heard and not seen.',
    '`rowsAfter` puts your own rows after the chosen shadow’s, and `colour` your own control in the colour’s row: it is given the colour, and tells inputs and one commit.',
  ],
  states: [
    { state: 'rest', shows: 'The items, the first chosen, and its values under the list.' },
    { state: 'hover', shows: 'The item on the well, its grip shown.' },
    { state: 'focus', shows: 'An even 1.5 px accent ring inside the item.' },
    { state: 'keyed', shows: 'A key’s diamond after the name: filled with a key at the playhead, an outline with a dot with keys at other moments.' },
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
    'Drag the name of a value, or type in its field: that value. Double-click its name: its default.',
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
    says: 'ListItems’ own: with `keyed`, “keyed” or “Keyframes at other moments” after a shadow’s name; a move says the place it reached, one that is refused why; a reset, “Offset reset”, as a number’s does.',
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
    { do: 'Put one small button after a value.', dont: 'Put one after the opacity in a list under 390 px: beside the eye and ⋯ it takes the room of the name.' },
    { do: 'Hide a shadow to compare.', dont: 'Set its opacity to 0, and lose what it was.' },
  ],
  size: 85810,
};
