// A key as people write one in a search: "cmd d", "Ctrl+Shift+Z", "⌘⇧Z", "page down". Whatever finds a row by its key reads it here,
// so that a way of writing one that finds it in the sheet of keys finds it in the palette too. Pure: no React and no page.
import type { KeyNames } from './key-format.ts';
import { keyNamed, NAMED } from './key-names.ts';

/** The keys typed (folded: foldWords), one by one: "ctrl+d", "ctrl-d", "⌘d" and "cmdd" are two each. A + or a - with nothing after
 *  it is a key itself, but for one that is still being gone on from: "ctrl+shift+". */
export const keysTyped = (typed: string): readonly string[] =>
  typed
    .replace(/([^\s+-]\s*)[+-](?=\s*\S)/g, '$1 ')
    .replace(/(\p{L})[+-]$/u, '$1')
    .replace(/[⌃⌥⇧⌘⌫⌦↵⏎⎋⇥←→↑↓]/g, ' $& ')
    .replace(/(^|\s)(cmd|ctrl)(?=\S)/g, '$1$2 ')
    .split(/\s+/)
    .filter(Boolean);

/** What people also call a key. */
const SHORT: Readonly<Record<string, readonly string[]>> = { '⌘': ['cmd'], '⌥': ['opt', 'alt'], '⌃': ['ctrl'], '⌦': ['del'], '←': ['left'], '→': ['right'], '↑': ['up'], '↓': ['down'] };

/** All that the key of a tile is called: its sign, its word, the browser's name for it, and as it is said by the names given. */
export const callsOf = (tile: string, ...said: readonly KeyNames[]): readonly string[] =>
  [tile, ...(NAMED[tile] ?? []), keyNamed(tile), ...(SHORT[tile] ?? []), ...said.map((names) => names[tile])].filter((name): name is string => Boolean(name?.trim()));
