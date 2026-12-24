import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'KeysSheet',
  family: 'keys',
  release: '0.3',
  entry: '/draft',
  exports: [
    'KeysSheet',
    'KeysSheetProps',
    'KEYS_MESSAGES',
  ],
  purpose: 'Every key of the application in one sheet over the editor’s foot: grouped as the table groups them, searchable by key or by words, narrowed to a place, with a keyboard drawn beside it that lights the keys of the row in hand. Opened by ? and closed by it.',
  anatomy: [
    { part: 'Sheet', measure: 'Over the editor’s foot: 8 px from the window’s sides and foot, 392 px tall (at most the window less 120); radius 12; the panel ground; the floating shadow', note: 'Non-modal: the editor stays usable above it, the keys bound at its window deaf while the sheet has focus' },
    { part: 'Head', measure: '44 px; the title 12 px weight 600; the find field (24 px, 12 px words, the search icon) 240 px wide; the place chips (Chips, 24 px); the close IconButton at the end, its own key in its tooltip (Close, ?)' },
    { part: 'Columns', measure: 'Each as wide as its longest row and at least 248 px, 18 px apart, 10 px from the head and 14 px from the sides, as many as fit and together as wide as the room; a group never breaks across columns; the body scrolls down' },
    { part: 'Group', measure: 'Its name 11 px weight 500 in ink 3, 2 px above and 4 below; 12 px under the group; none is shown whose rows are all filtered out' },
    { part: 'Row', measure: 'At least 24 px, padding 2 px 6 px, straight (radius 0), a hairline along its top between rows of one group; what it does in 12 px ink 2 on one line, never cut; its keys as KeyHint tiles at the end, 10 px after the words', note: 'Struck through with the disabled ink when letters are off' },
    { part: 'Keyboard', measure: '470 px beside the columns on its own darker ground (black at 25% in the dark theme, the sunken ground in the light), a hairline before it; the platform’s keyboard (a Mac’s or a PC’s) with the keys of the row in hand lit in the accent’s soft fill and line; under it what the row does and where it works', note: 'Left out under 960 px of room, or where two columns of rows would not stand beside it; `keyboard` decides instead' },
  ],
  api: `import type { JSX } from 'react';
// KeyTable: see KeyTable.
// KeyMessages: see KeyHint.

export function KeysSheet(props: KeysSheetProps): JSX.Element;

export type KeysSheetProps = {
  open: boolean;
  onOpenChange(open: boolean): void;
  /** Default: the KeysProvider's table. While there is none, the shape of what is coming. */
  table?: KeyTable;
  /** The places offered as chips, in order. Default: the table's, but for the one that answers anywhere: its rows show in every
   *  place. */
  places?: readonly string[];
  /** The place it opens on: where the keyboard was. Default: every place. */
  place?: string;
  /** The keyboard drawn beside the keys. Default: while the sheet is 960 px wide or more and two columns of rows stand beside
   *  it (or the one column there is). */
  keyboard?: boolean;
  /** Its own keys, bound at the window. Default "?" and "⌃ ⇧ ?"; false binds none. */
  keys?: readonly string[] | false;
  /** Its name. Default messages.keys.keys. */
  label?: string;
  /** Under the touch scope too (a tablet with a keyboard), as a full sheet. Default false: a phone has no keys. */
  showOnTouch?: boolean;
};

export const KEYS_MESSAGES: KeyMessages;`,
  example: `const table = defineKeys({
  places: ['Everywhere', 'Picture', 'Layers'],
  everywhere: 'Everywhere',
  groups: ['Edit', 'View'],
  rows: [
    { keys: '⌘ D', does: 'Duplicate', where: 'Everywhere', group: 'Edit' },
    { keys: '⇧ 1', does: 'Zoom to fit', where: 'Picture', group: 'View' },
    { keys: '⌥ ⌘ 1', does: 'Fold the layers', where: 'Layers', group: 'View' },
  ],
});

function KeysHelp() {
  const [open, setOpen] = useState(false);
  return (
    <KeysProvider table={table}>
      <Button onClick={() => setOpen(!open)}>Keys</Button>
      <KeysSheet open={open} onOpenChange={setOpen} place="Picture" />
    </KeysProvider>
  );
}`,
  contract: [
    'It lists the table’s rows of the chosen place with the everywhere rows, grouped in the table’s order of groups, rows in the table’s order; with no place chosen, those of every place offered. A place left out of `places` has neither a chip nor its rows.',
    'Find filters as each letter is typed, by words (any case) and by keys, written as glyphs or as this platform writes them (“ctrl d” finds ⌘ D on Windows); a group with nothing left goes; nothing found says messages.keys.noKey(words). The columns stay as wide as they were with every row in them.',
    'Every row is one line: a column is as wide as its longest row (words and keys), never narrower than 248 px. Only a row longer than the sheet, or one under a finger, goes on to a second line; none is cut.',
    'Opening puts focus in the find field and remembers what had it; Esc clears the find, a second Esc closes; ? closes it from anywhere but a field, ⌃ ⇧ ? from a field too; closing with focus inside returns it. It is not modal: a press on the editor above closes nothing, and the keys bound at the window are deaf, but for its own, only while focus is inside the sheet.',
    'The row in hand is the row under the pointer, or the one ↑ ↓ move to from the find field, and stays so until another is; with none, the first. The keyboard lights its keys for the platform, and under it stands what it does and where it works (messages.keys.worksEverywhere or worksIn(place)).',
    'Rows are text, not buttons: the sheet teaches keys and runs nothing (the CommandPalette runs commands).',
    'The table is the KeysProvider’s, or `table`; without either the sheet shows the shape of rows to come.',
    'Never: a row cut with an ellipsis; a Mac’s keyboard drawn on Windows.',
  ],
  states: [
    { state: 'rest', shows: 'Open over the foot: the head, the columns of groups, the keyboard with the first row’s keys lit; no row is filled.' },
    { state: 'hover', shows: 'The row under the pointer takes the well’s fill under its line; its keys light on the keyboard in 140 ms.' },
    { state: 'focus', shows: 'The find field’s accent ring; a chip’s ring; the row in hand moved by ↑ ↓ shows the well’s fill.' },
    { state: 'disabled', shows: 'Single-letter rows struck through in the disabled ink when the table’s letters are off, with one line at the top saying so.' },
    { state: 'loading', shows: 'A table not yet given: skeleton rows of 24 px in three groups with hairlines, as many columns as fit; the head works.' },
  ],
  keys: [
    { keys: '?', does: 'Open the sheet, or close it (outside fields).' },
    { keys: '⌃ ⇧ ?', does: 'The same, from a field too.' },
    { keys: 'Esc', does: 'Clear the find; again, close the sheet and return focus.' },
    { keys: '↑ ↓', does: 'In the find field: the row in hand before or after, stopping at the ends; its keys light.' },
    { keys: '⇥', does: 'From the find field to the place chips, then to the close button, then to the rows when there are more than fit, which the arrows then scroll.' },
    { keys: '← →', does: 'On the place chips: the place before or after, chosen; Home and End, the first and the last.' },
    { keys: '⇧ F10', does: 'In the find field: the menu of the row in hand. So does the Menu key.' },
  ],
  pointer: [
    'Rest on a row: its keys light on the keyboard.',
    'Press a place chip: that place; press Close: closed.',
    'Wheel: scrolls the columns down.',
    'Right click on a row: the sheet’s own menu, Copy the keys; in the find field, the text’s.',
  ],
  touch: [
    'None by default: under the touch scope nothing is drawn, and its keys are not bound.',
    'With showOnTouch (a tablet with a keyboard): a full modal Sheet titled by `label`, one column of rows of at least 52 px, no keyboard drawn. Opened by its key, the find field has the focus; else the title has, so that no keyboard is raised on the screen.',
  ],
  a11y: {
    role: 'A region named by its label holding a search field and lists (one list per group, its name its heading); not a dialog, since it does not hold focus. Under the touch scope, a modal dialog.',
    name: '`label`, default messages.keys.keys.',
    says: 'Each row is its words, then its keys by their names (“Duplicate, Command D”), said politely as ↑ ↓ take it; the count found, politely, once typing has rested 500 ms.',
    notes: [
      'The lit keyboard is decoration (aria-hidden): what it shows is the row’s spoken keys.',
      'Reduced motion: the lit keys change without a fade.',
    ],
  },
  tokens: [
    '--pu-ground-panel',
    '--pu-shadow-float',
    '--pu-radius-asset',
    '--pu-line',
    '--pu-hairline',
    '--pu-well-hover',
    '--pu-accent-soft',
    '--pu-ink-1',
    '--pu-ink-2',
    '--pu-ink-3',
    '--pu-ink-off',
    '--pu-type',
    '--pu-type-sm',
    '--pu-weight-title',
    '--pu-duration-fast',
    '--pu-keyssheet-h',
    '--pu-keyssheet-column',
    '--pu-keyssheet-gap',
    '--pu-keyssheet-row',
    '--pu-keyssheet-keyboard',
    '--pu-keyssheet-ground',
  ],
  doDont: [
    { do: 'Let the columns widen to their longest row.', dont: 'Cut a row with an ellipsis and hide the rest in a title.' },
    { do: 'Open on the place the keyboard was in.', dont: 'Open on every key of the application when the person asked from the timeline.' },
    { do: 'Draw the keyboard of the platform the page runs on.', dont: 'Light a Mac’s ⌘ for a Windows reader.' },
  ],
  size: 45085,
};
