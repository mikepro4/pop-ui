import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'Palette',
  family: 'colour',
  release: '0.5',
  entry: '/draft',
  exports: [
    'Palette',
    'PaletteColour',
    'PaletteProps',
    'PaletteProvider',
    'usePalette',
    'resolveColour',
    'letGo',
    'PaletteGroup',
    'PALETTE_MESSAGES',
    'PaletteMessages',
  ],
  purpose: 'The consumer’s named colours, kept in one place and given to every colour part: a list where each colour has a name, a code and how many values follow it, added, renamed, reordered and recoloured; changing one moves every value linked to it, because linked values are drawn from the palette.',
  anatomy: [
    { part: 'List', measure: 'Rows of 28 px (touch 52), straight (radius 0), a hairline border-top between every two rows of a group: a 16 px swatch (squircle; touch 24), the name (12 px ink 1, renamed in place), the code (11 px tabular ink 3), the count of values that follow it (11 px ink 3, “4 uses”), and a ⋯ of 20 px (touch 44) that opens its menu', note: 'Too narrow for both, the codes go and the names stay' },
    { part: 'Group', measure: 'A head per group: its name 11 px weight 450 ink 3, 8 px above and 4 below' },
    { part: 'Add', measure: 'A quiet 24 px Button, Add a colour, at the foot (touch 44), when editable; it copies the colour in hand, else the last one’s' },
    { part: 'Compact', measure: 'A row of swatches (squircles of 16 px, 6 apart; touch: circles of 44, 8 apart) for a place with no room, each named in its tooltip, with a plus button beside them when editable' },
    { part: 'Touch', measure: 'The same list at 52 px rows; a tap on a row opens the picker’s sheet for its colour; the ⋯ always shows' },
  ],
  api: `import type { JSX, ReactNode, Ref } from 'react';
// Controlled: see Value.
// ValueEvents: see useValue.
// MenuEntry: see Menu.
// LinkedColour: see ColourPicker.
// ColourStop: see Stops.

export function Palette(props: PaletteProps): JSX.Element;

/** A named colour of the consumer's: the id links follow, a name, its colour, and its group: the name of one, or the id
 *  of one of the provider's \`groups\`. */
export type PaletteColour = {
  id: string;
  name: string;
  value: string;
  group?: string;
};

export type PaletteProps = Controlled<readonly PaletteColour[]> & ValueEvents<readonly PaletteColour[]> & {
  /** Its name: "Brand". Default messages.colour.palette. */
  label?: string;
  /** The groups in their order. A colour's \`group\` is the id of one; a colour of no group stands before them all. Give
   *  them to the PaletteProvider too, and a picker's headings say the same. */
  groups?: readonly PaletteGroup[];
  /** How many values follow a colour: drawn in its row, and said before it is deleted. Asked of every colour at each move
   *  of a picker, so it must be cheap: a count kept, not a walk through the document. */
  usedBy?(id: string): number;
  /** What follows a deleted colour keeps the one it was drawn with: your onCommit gives each value and each stop through
   *  letGo. The question then says so; left out, it says that each goes back to the colour it had when it was linked. */
  followersKeep?: boolean;
  /** Opacity offered and kept, for every colour. Default false: only one that has an opacity is offered it, until it is made
   *  opaque, and a code typed for any other is kept without. */
  alpha?: boolean;
  /** Colours can be added, renamed, recoloured, put in order and deleted. Left out: shown and chosen only. */
  editable?: boolean;
  /** Ids for new colours. Default crypto.randomUUID. Never one that was used before: a value may still follow it. */
  newId?(): string;
  /** compact: a row of swatches, each named in its tooltip, for a place with no room for a list. A colour is renamed and
   *  carried in the list only. */
  layout?: 'list' | 'compact';
  /** The colours are still coming. */
  loading?: boolean;
  /** A colour's own menu, made from the lines it has; null for none. Asked of every colour at each move of a picker too. */
  menu?(colour: PaletteColour, lines: readonly MenuEntry[]): readonly MenuEntry[] | null;
  className?: string;
  ref?: Ref<HTMLDivElement>;
};

/** Gives the palette to every colour part inside. \`groups\`: the order of its groups and what they are called, where a
 *  colour's \`group\` is an id and not a name. */
export function PaletteProvider(props: {
  colours: readonly PaletteColour[];
  groups?: readonly PaletteGroup[];
  children: ReactNode;
}): JSX.Element;

export function usePalette(): readonly PaletteColour[];

/** The colour a linked value is drawn with: the named colour's current colour, else its own. */
export function resolveColour(colour: LinkedColour, palette: readonly PaletteColour[]): string;

/**
 * A value, or a stop of \`Stops\`, once a commit of the palette is done: one that followed a colour the commit took away has
 * the colour it was drawn with, and follows none; any other is handed back as it is. Give each of yours through it as you
 * keep the commit, and nothing in the picture changes as a colour is deleted. Keep both in ONE record of your history: two
 * of them, under the commit's gesture, are one step of undo that gives back the colour and not the links.
 */
export function letGo<T extends LinkedColour | ColourStop>(one: T, commit: {
  from: readonly PaletteColour[];
  value: readonly PaletteColour[];
}): T;

/** A group of named colours: the id a colour's \`group\` gives, and what it is called. */
export type PaletteGroup = {
  id: string;
  name: string;
};

export const PALETTE_MESSAGES: PaletteMessages;

export type PaletteMessages = {
  /** The button at the foot. */
  addAColour: string;
  /** What a new colour is called until it is given a name: \`n\` is the first number, past how many there are, that no
   *  colour is called by. */
  newColourName: (n: number) => string;
  /** The acts, as a history names them. */
  addColour: string;
  renameColour: string;
  changeColour: string;
  moveColour: string;
  deleteColour: string;
  /** What a reader hears of an act once it is done. After a move, \`at\` of \`all\` is its new place, and \`group\` the name of
   *  the group it went over to. */
  acted: (act: string, name: string, at?: number, all?: number, group?: string) => string;
  /** The lines of a colour's menu, and the menu's own button in its row. */
  rename: string;
  copyCode: string;
  delete: string;
  more: (name: string) => string;
  /** How many values follow a colour, at the end of its row. \`written\` is the count as the page's language writes it. */
  uses: (count: number, written: string) => string;
  /** The question before a colour in use goes; and what it says of that: how many follow it (none, where the last let go
   *  of it since), and what becomes of them (\`kept\`: each keeps the colour it has now, as the application says). */
  askDelete: (name: string) => string;
  usedBy: (count: number, written: string, kept: boolean) => string;
  /** A palette that holds no colour yet, what to do about it, and a group that holds none. */
  noColoursYet: string;
  addTheFirst: string;
  emptyGroup: string;
};`,
  example: `function Brand({ start }: { start: readonly PaletteColour[] }) {
  const [colours, setColours] = useState(start);
  const [ground, setGround] = useState<LinkedColour>({ value: '#0b1d2a', link: 'ink' });
  const history = useHistory({ keys: true });
  return (
    <PaletteProvider colours={colours}>
      <Palette label="Brand" value={colours} editable onInput={setColours} onCancel={setColours}
        onCommit={(c) => { setColours(c.value); history.record(c, setColours); }} />
      <ColourValue label="Ground" value={ground} onCommit={(c) => { setGround(c.value); history.record(c, setGround); }} />
      <div style={{ blockSize: 48, background: resolveColour(ground, colours) }} />
    </PaletteProvider>
  );
}`,
  contract: [
    'Links are by id: a value follows a named colour by its id (LinkedColour.link, a stop’s third place), so renaming a colour breaks nothing.',
    'Changing a named colour moves every linked value at once: every colour part inside a PaletteProvider draws a linked value with resolveColour (the palette’s current colour), and the consumer’s renderer reads the same function. The palette’s own commit is the only commit; the linked values are not rewritten.',
    'Each edit is one commit of the whole palette: a colour added (named messages.colour.newColourName(n), the picker open for it), renamed (in place: ↵ or leaving keeps, Esc and an empty name put it back), recoloured (the picker’s gesture, its moves as onInput), moved, over to another group too (⌥ ↑ ↓ or a drag of its row), deleted.',
    'Deleting a colour that values follow (`usedBy` over 0) asks first, in a Confirm that says how many; any other goes at once. After it resolveColour falls back to each value’s own colour, the one it had when it was linked. For them to keep the colour they were drawn with, give each through letGo as you keep the commit, and say `followersKeep`, so that the question says so.',
    'The palette is the consumer’s data, given and kept by the consumer: POP UI ships none and saves none.',
    'Never: links by name; a row with a rounded corner and a one-edge line; colours rewritten in every document when one named colour changes.',
  ],
  states: [
    { state: 'rest', shows: 'Rows with swatch, name, code and uses, straight with hairlines between.' },
    { state: 'hover', shows: 'A row’s ground filled in 140 ms; its ⋯ shows at the end (its room held).' },
    { state: 'pressed', shows: 'A row chosen on the press (under a finger, on the tap), in the accent’s soft fill.' },
    { state: 'focus', shows: 'An even 1.5 px accent ring inside the row; one tab stop for the whole list.' },
    { state: 'dragging', shows: 'A row lifted with a shadow, the others making room, a 2 px accent line where it will land (straight, across the whole width).' },
    { state: 'disabled', shows: 'Not editable: rows show and choose, and a code can be copied; nothing is added, renamed, recoloured, moved or deleted.' },
    { state: 'empty', shows: '“No colours yet” and, when editable, what to do about it over the button that adds the first.' },
    { state: 'linked', shows: 'A row that values follow: its count of uses.' },
    { state: 'loading', shows: 'Three skeleton rows of 28 px while the consumer’s colours come.' },
  ],
  keys: [
    { keys: '↑ ↓', does: 'The row before or after; in the compact form ← → too.' },
    { keys: 'Home', does: 'The first colour.' },
    { keys: 'End', does: 'The last colour.' },
    { keys: 'Type', does: 'Letters seek the colour whose name begins with them; ⌫ straight after takes back the last letter.' },
    { keys: '⌥ ↑ ↓', does: 'Editable: move the colour one place up or down, past the end of its group into the next; one commit a press.' },
    { keys: '↵', does: 'Editable: rename in place; ↵ again keeps. In the compact form: open its picker.' },
    { keys: 'F2', does: 'Editable: rename in place (not in the compact form).' },
    { keys: 'Space', does: 'Editable: open the colour’s picker.' },
    { keys: '⌫', does: 'Editable: delete the colour (asked first when values follow it).' },
    { keys: '⌘ C', does: 'Copy the colour’s code.' },
    { keys: 'Esc', does: 'While renaming: put the name back.' },
    { keys: '⇧ F10', does: 'The row’s menu.' },
  ],
  pointer: [
    'Press a row: choose it. When editable, double-click its name: rename in place; press its swatch: its picker, beside the row.',
    'When editable, drag a row: reorder (3 px of slop); near the edge of what scrolls the list, it scrolls.',
    'Right click a row, or press its ⋯: Rename (F2), Copy code (⌘ C), a separator, Delete (⌫), or the lines `menu` makes of them; never the browser’s.',
  ],
  touch: [
    'The same: rows of 52 px with a straight line between; a tap opens its picker as a sheet, another closes it; a long press then a drag reorders; a long press without a drag opens its menu as a sheet of lines.',
    'The compact form is a row of 44 px circles, 8 apart, where nothing is carried or renamed.',
  ],
  a11y: {
    role: 'listbox of colours (one tab stop, aria-activedescendant), each option named by its name and code; groups as role group.',
    name: '`label`, default messages.colour.palette; a row “Lagoon, #3CB4C8, 4 uses”.',
    says: 'After an act what was done and to which, in a polite live region (the act’s own words, then the colour by its name; after a move its place too, “2 of 5”); after a recolouring what the picker says. Before a colour in use goes, a dialog: “Delete Brick?”, “4 values follow it. Each goes back to the colour it had when it was linked.”',
    notes: [
      'aria-setsize and aria-posinset on each row.',
      'aria-busy while loading. What opens from a colour (its picker, its menu, the question) gives the keyboard back to the list.',
    ],
  },
  tokens: [
    '--pu-line',
    '--pu-hairline',
    '--pu-well-hover',
    '--pu-ink-1',
    '--pu-ink-3',
    '--pu-accent',
    '--pu-focus-ring',
    '--pu-type',
    '--pu-type-sm',
    '--pu-swatch-size',
    '--pu-palette-row',
    '--pu-palette-compact-gap',
    '--pu-palette-swatch',
    '--pu-palette-naming',
    '--pu-palette-press',
  ],
  doDont: [
    { do: 'Link values by the colour’s id and draw them with resolveColour.', dont: 'Copy a named colour’s code into every value: a change would have to rewrite them all.' },
    { do: 'Give usedBy, so that a colour in use is asked about before it goes.', dont: 'Leave it out where values follow the colours: each then goes without a question.' },
  ],
  size: 76956,
};
