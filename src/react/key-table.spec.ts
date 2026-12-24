import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'KeyTable',
  family: 'keys',
  release: '0.3',
  entry: '/draft',
  exports: [
    'defineKeys',
    'KeyRow',
    'KeySettled',
    'KeyTableDefinition',
    'KeyClash',
    'KeyTable',
    'keyClashes',
    'KeysProvider',
    'useKeyTable',
    'useRunCommand',
    'KeysProviderProps',
  ],
  purpose: 'One table of keys for a whole application: every way of pressing, what it does, where it answers and its group, checked when it is defined, so that a key used twice in one place is refused unless the table says how the two are told apart. The table is yours; POP UI gives its shape, the check, the provider that useKeys reads and the sheet that shows it.',
  anatomy: [
    { part: 'Row', measure: 'keys as the table writes them (the Mac’s way, ⌃ ⌥ ⇧ ⌘ then the key, a space between); does (a few words); where (one place); group; command; other (the Windows and Linux spelling where it is not mechanical); note' },
    { part: 'Places', measure: 'Names of your own (“Picture”, “Layers”, “Timeline”), and the one that answers anywhere (“Everywhere”)' },
    { part: 'Settled', measure: 'A key, the places it is shared in, how many rows of one place it tells apart, the decision in words and how: by focus (where the keyboard is, else the last press), by what is picked, or by place (the inner place wins over everywhere)' },
    { part: 'Clash', measure: 'Two rows of one press in one place, or a place’s key that everywhere also holds, with nothing settled about it; a key the browser keeps; a key with ⌃ and ⌘ and no other; keys written out of order; a place or a group that is not declared; one command with two rows in one place' },
  ],
  api: `import type { JSX, ReactNode } from 'react';
// Platform: see KeyHint.

/** A table of keys, checked: in development it throws one error that names every clash nobody settled. */
export function defineKeys(definition: KeyTableDefinition): KeyTable;

/** One way of pressing, as the table writes it. */
export type KeyRow = {
  /** The Mac's way: "⌥ ⌘ 1". */
  keys: string;
  /** What it does, in a few words: "Fold the layers". */
  does: string;
  /** One of the table's places. */
  where: string;
  /** One of the table's groups: "Arrange". */
  group: string;
  /** The command it presses: a useKeys binding's, a menu registry's. */
  command?: string;
  /** Its spelling on Windows and Linux when it is not the one the rule gives: "Ctrl Shift [". */
  other?: string;
  note?: string;
};

/** Rows of one press in one place, on purpose: the decision, and how they are told apart. */
export type KeySettled = {
  /** As one of the rows writes it. */
  keys: string;
  /** The places it is shared in. Left out, every place it stands in. */
  where?: readonly string[];
  decision: string;
  /** By where the keyboard is, else the last press; by what is picked, each handler saying false when it has nothing to act
   *  on; or by the place, the inner one before the one that answers anywhere. */
  by: 'focus' | 'picked' | 'place';
  /** How many rows of one place it tells apart. Default 2: a third is a clash again. */
  rows?: number;
};

export type KeyTableDefinition = {
  places: readonly string[];
  /** The place that answers anywhere. */
  everywhere: string;
  groups: readonly string[];
  rows: readonly KeyRow[];
  settled?: readonly KeySettled[];
};

export type KeyClash = {
  keys: string;
  where: string;
  rows: readonly KeyRow[];
  why: 'twice in one place' | 'also everywhere' | 'two spellings of one press' | 'one key off a Mac' | 'kept by the browser' | 'no Windows spelling' | 'written out of order' | 'one command, two rows' | 'place not declared' | 'group not declared';
};

export type KeyTable = {
  readonly rows: readonly KeyRow[];
  readonly places: readonly string[];
  readonly everywhere: string;
  readonly groups: readonly string[];
  /** The first row a command presses. */
  row(command: string): KeyRow | undefined;
  /** A place's rows, and after them the ones that answer anywhere. */
  inPlace(place: string): readonly KeyRow[];
  /** The rows whose words hold what was typed, or whose keys do, as signs or as this system writes them. */
  find(words: string, platform: Platform): readonly KeyRow[];
};

/** The clashes of a definition, without throwing: for the test of a table of your own, or a page about it. */
export function keyClashes(definition: KeyTableDefinition): readonly KeyClash[];

export function KeysProvider(props: KeysProviderProps): JSX.Element;

/** The table of the KeysProvider above, or null with none. */
export const useKeyTable: () => KeyTable | null;

/** Runs what a command's keys run, for a button beside them: the same handler, so that the two never differ. Says whether one
 *  ran; false when nothing is bound to the command, or nothing had anything to do. */
export function useRunCommand(): (command: string) => boolean;

export type KeysProviderProps = {
  table: KeyTable;
  /** Whether a letter, a figure or a sign is a key without ⌘ or ⌃. A person who dictates, or whose hand is not steady, may
   *  turn them off (WCAG 2.1.4). Default true. */
  letters?: boolean;
  children: ReactNode;
};`,
  example: `const table = defineKeys({
  places: ['Everywhere', 'Picture', 'Layers'],
  everywhere: 'Everywhere',
  groups: ['Edit', 'View'],
  rows: [
    { keys: '⌘ D', does: 'Duplicate', where: 'Everywhere', group: 'Edit', command: 'duplicate' },
    { keys: '⇧ 1', does: 'Zoom to fit', where: 'Picture', group: 'View', command: 'zoom-fit' },
    { keys: '⌥ ⌘ [', other: 'Ctrl Shift [', does: 'Send to back', where: 'Picture', group: 'Edit', command: 'to-back' },
  ],
});

function Duplicating({ duplicate }: { duplicate: () => void }) {
  useKeys([{ command: 'duplicate', run: () => duplicate() }]);
  return null;
}

function App({ duplicate }: { duplicate: () => void }) {
  return (
    <KeysProvider table={table}>
      <Duplicating duplicate={duplicate} />
    </KeysProvider>
  );
}`,
  contract: [
    'In development defineKeys refuses, by throwing one error that lists every clash; in production it checks nothing, and gives the table as it is. A clash is: two rows of one press in the same place; a place’s row whose keys the everywhere place also holds; a key the browser keeps (⌘ N, ⌘ T, ⌘ W, with ⇧ or without, ⌘ Q, ⌃ ⇥, ⌃ ⇧ ⇥); a row with both ⌃ and ⌘ and no other; keys written out of the order ⌃ ⌥ ⇧ ⌘ or without a space after each; a place or group that is not declared; one command with two rows in one place that are not one press. Keys are compared as presses: “?” and “⇧ /” are one, and ⌃ D and ⌘ D are one key off a Mac.',
    'A settled entry admits up to `rows` rows (2 by default) of its key in each of its places, or, with no `where`, in any place; one row more is a clash again. `by` and `decision` write down how they are told apart, and change nothing in what runs: by focus, the panel that has the keyboard (else the last press) is asked first; by picked, each handler returns false when it has nothing to act on; by place, the inner place comes before everywhere.',
    'The same keys in different places is allowed without a settlement: “← →” move the selection on the picture and step a frame on the timeline, because one panel has the keyboard at a time.',
    'The table is data: rows, places, groups and decisions; it binds nothing itself. useKeys binds a row by its command through KeysProvider; KeysSheet shows it; KeyHint, Menu, Tooltip and IconButton write its keys for the platform. A command of the menu registry has `keys` of its own: give it the row’s, table.row(id)?.keys.',
    'letters={false} on the provider turns every binding of a single letter, digit or symbol without ⌘ or ⌃ off, with ⌥ or ⇧ too; the sheet strikes them through and says so once.',
    'useRunCommand runs the handler bound to a command under the provider, the one drawn last first and in whatever place it is bound, with the press its row’s first key would be, and returns whether one ran: a button and its key are one act.',
    'Rows are found by what they do or by their keys, as signs or as this system writes them (table.find).',
  ],
  states: [
    { state: 'error', shows: 'A clash: defineKeys throws in development, naming the keys, the place, the rows and what to do; keyClashes lists the same without throwing.' },
    { state: 'disabled', shows: 'letters off: single-letter rows answer nothing; KeysSheet strikes them through in the disabled ink, with one line saying that they are turned off.' },
  ],
  keys: [
    { keys: '—', does: 'None of its own: the table holds the keys; useKeys binds them.' },
  ],
  pointer: [
    'None: the table is data. useRunCommand gives a button the act of a row.',
  ],
  touch: [
    'None: a finger presses no key. With a keyboard the table is the same.',
  ],
  a11y: {
    role: 'None: data.',
    name: 'None.',
    says: 'Nothing itself; saidKeys reads a row’s keys aloud where they are shown.',
    notes: [
      'letters={false} is for a person who dictates, or whose hand is not steady: single-character keys then answer nothing (WCAG 2.1.4, character key shortcuts).',
      'Give every row’s act a button or a menu line too: the table draws none.',
    ],
  },
  tokens: [],
  doDont: [
    { do: 'Settle a shared key in the table with how the rows are told apart.', dont: 'Leave two meanings of one key in one place to whichever component mounted last.' },
    { do: 'Give a key with ⌃ and ⌘ its Windows spelling (other).', dont: 'Let ⌃ ⌘ M become Ctrl Ctrl M.' },
    { do: 'Run keyClashes in your own test so a new row that breaks a settlement fails there.', dont: 'Find the clash when a person presses the key.' },
  ],
  size: 4574,
};
