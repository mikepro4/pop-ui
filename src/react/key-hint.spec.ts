import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'KeyHint',
  family: 'keys',
  release: '0.2',
  entry: '/draft',
  exports: [
    'KeyHint',
    'Platform',
    'KeyMessages',
    'KeyHintProps',
    'formatKeys',
    'saidKeys',
    'usePlatform',
  ],
  purpose: 'A key as the platform writes it: ⌥ ⌘ 1 on a Mac, Ctrl Alt 1 on Windows and Linux, one tile per key, read aloud by its names. The formatter behind it, which Menu, Tooltip and IconButton write their keys with, is given too.',
  anatomy: [
    { part: 'Tile', measure: '15 px tall (comfortable 18), at least 15 px wide, 3 px sides, radius 4 (comfortable 6) as a superellipse; fill 3; 10 px weight 500 in ink 2 (comfortable 11)', note: 'One tile per key; 2 px between tiles' },
    { part: 'Text look', measure: 'look="text": the keys in 11 px ink 3, 2 px apart, no tiles' },
    { part: 'Words on Windows', measure: 'Ctrl, Alt, Shift, then the key (Win only where `other` writes it); Enter for ↵, Backspace for ⌫, Delete for ⌦, Tab for ⇥, Esc, Space; arrows stay arrows' },
    { part: 'Order', measure: 'Mac: ⌃ ⌥ ⇧ ⌘ then the key. Windows and Linux: Ctrl, Alt, Shift then the key' },
  ],
  api: `import type { JSX } from 'react';

export function KeyHint(props: KeyHintProps): JSX.Element;

export type Platform = 'mac' | 'windows' | 'linux' | 'other';

export type KeyMessages = SpokenKeys & KeysSheetMessages;

export type KeyHintProps = {
  /** The Mac's way: its signs, a space between tiles, ⌃ ⌥ ⇧ ⌘ then the key: "⌥ ⌘ 1". */
  keys: string;
  /** Its spelling on Windows and Linux when it is not the one the rule gives: "Ctrl Shift [". */
  other?: string;
  /** tiles (default), or text: the keys as quiet letters, as at the end of a menu's line. */
  look?: 'tiles' | 'text';
  /** Default: the page's (data-os on <html>, else the browser's). */
  platform?: Platform;
  /** Drawn under the touch scope too (a tablet with a keyboard). Default false. */
  showOnTouch?: boolean;
};

/**
 * The tiles of a key for a platform: ["⌥", "⌘", "1"] on a Mac, ["Ctrl", "Alt", "1"] elsewhere. \`other\` is its spelling
 * off a Mac when it is not the one the rule gives.
 */
export function formatKeys(keys: string, platform: Platform, other?: string): readonly string[];

/** The key read aloud: "Option Command 1" on a Mac, "Control Alt 1" elsewhere. \`names\` replaces POP UI's own. */
export function saidKeys(keys: string, platform: Platform, other?: string, names?: SpokenKeys): string;

/** The page's platform by its name (data-os on <html>, else what the browser says); a Mac's on a server and in the
 *  browser's first render. */
export function usePlatform(): Platform;

// Not exported: what the types above are made of.

type SpokenKeys = {
  mac: KeyNames;
  windows: KeyNames;
  linux: KeyNames;
};

type KeysSheetMessages = {
  /** The sheet's name. */
  keys: string;
  /** The search field's name and its placeholder. */
  findKey: string;
  /** The button that empties the search. */
  clearFind: string;
  /** The name of the row of chips. */
  places: string;
  /** The chip that shows the keys of every place. */
  everyPlace: string;
  /** Where a row's keys work, under the keyboard. */
  worksEverywhere: string;
  worksIn: (place: string) => string;
  /** What nothing found says. */
  noKey: (words: string) => string;
  /** Said as a search settles: "12 keys". */
  keysCount: (count: number) => string;
  /** The line over the keys while single letters are turned off. */
  lettersOff: string;
  /** The line of the sheet's menu. */
  copyKeys: string;
};

/** The keys' spoken names on each platform, by the tile that is written; and the word between two presses. */
type KeyNames = Readonly<Record<string, string>>;`,
  example: `function Hint() {
  const platform = usePlatform();
  return (
    <p>
      Fold the layers with <KeyHint keys="⌥ ⌘ 1" />, read aloud as “{saidKeys('⌥ ⌘ 1', platform)}”.
      Send to back: <KeyHint keys="⌥ ⌘ [" other="Ctrl Shift [" look="text" />
    </p>
  );
}`,
  contract: [
    'keys is written as the key table writes it (the Mac’s glyphs, a space between tiles, modifiers ⌃ ⌥ ⇧ ⌘); KeyHint draws it for the platform: on a Mac as written; on Windows and Linux ⌘ becomes Ctrl, ⌥ Alt, ⇧ Shift, the named keys their words, in the order Ctrl, Alt, Shift; given `other`, that is what is written.',
    'A key with both ⌃ and ⌘ has no mechanical Windows form (both would be Ctrl): give `other`. Without it KeyHint warns once in development and shows the Mac’s; Menu and Tooltip write none.',
    'The platform is read from data-os on <html> (written before the first paint by the foundations’ osScript); where they differ the markup carries both spellings and CSS shows the one for the page, so the server’s markup and the client’s agree and nothing changes after load. A page without data-os is asked once it runs in the browser.',
    'The tiles are aria-hidden; the element carries the spoken form (saidKeys) as its accessible text, so a reader says “Option Command 1”, never the glyphs’ Unicode names.',
    'Under the touch scope it draws nothing unless showOnTouch.',
    'formatKeys and saidKeys are pure, for a server too: Menu’s and Tooltip’s keys are written by the same formatKeys, so a key reads the same in every place.',
  ],
  states: [
    { state: 'rest', shows: 'The tiles (or the quiet text) in ink 2 on fill 3; look="text": the keys in ink 3.' },
  ],
  keys: [
    { keys: '—', does: 'None: it shows keys and takes none.' },
  ],
  pointer: [
    'None: a hint is not pressable.',
  ],
  touch: [
    'None: not drawn under the touch scope, unless showOnTouch (a tablet with a keyboard).',
  ],
  a11y: {
    role: 'None of its own: a span whose tiles are kbd elements hidden from readers, its text the spoken keys.',
    name: 'saidKeys: “Option Command 1” on a Mac, “Control Alt 1” elsewhere.',
    says: 'The spoken keys, where the text it sits in is read (a tooltip, a menu line); IconButton also tells its key in aria-keyshortcuts, in the standard’s own words (“Alt+Meta+1”).',
    notes: [
      'KeyMessages holds the spoken names per platform, and the KeysSheet’s words, replaced through MessagesProvider’s `keys`.',
    ],
  },
  tokens: [
    '--pu-ink-2',
    '--pu-ink-3',
    '--pu-type-sm',
    '--pu-weight-label',
    '--pu-radius-sm',
    '--pu-corner-shape',
  ],
  doDont: [
    { do: 'Write every key the table’s way and let KeyHint write it for the platform.', dont: 'Write “Ctrl” in one place and “⌘” in another by hand.' },
    { do: 'Give the table a Windows spelling where ⌃ and ⌘ meet.', dont: 'Let ⌃ ⌘ C become “Ctrl Ctrl C”.' },
  ],
  size: 2392,
};
