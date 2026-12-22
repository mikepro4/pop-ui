// How a key is written and said on each platform: the one place every part asks (KeyHint, a tooltip, a menu's line, an
// icon button's aria-keyshortcuts), so a key reads the same wherever it stands. Pure: no React and no page, so a server
// may call it too.
//
// A key is given once, the Mac's way: its signs, a space between tiles, the modifiers ⌃ ⌥ ⇧ ⌘ and then the key.
// Elsewhere ⌘ is Ctrl, ⌥ is Alt, ⇧ is Shift, and the named keys are words, in the order Ctrl, Alt, Shift. A key with
// both ⌃ and ⌘ has no such form (both would be Ctrl, which is another key, and one that would not work): it is given a
// spelling of its own (`other`), and without one it stays as the Mac writes it.
import type { Platform } from './match-keys.ts';

export type { Platform };

/** The keys' spoken names on each platform, by the tile that is written; and the word between two presses. */
export type KeyNames = Readonly<Record<string, string>>;
export type SpokenKeys = { mac: KeyNames; windows: KeyNames; linux: KeyNames };

/** The modifiers, in the order they are written off a Mac: what they are called there, and by aria-keyshortcuts. */
const HELD = [
  { sign: '⌃', word: 'Ctrl', aria: 'Control' },
  { sign: '⌘', word: 'Ctrl', aria: 'Meta' },
  { sign: '⌥', word: 'Alt', aria: 'Alt' },
  { sign: '⇧', word: 'Shift', aria: 'Shift' },
] as const;
/** The order aria-keyshortcuts lists a Mac's modifiers in. */
const MAC_ARIA = '⌃⌥⇧⌘';

/** The keys a Mac writes with a sign: the word elsewhere (the sign itself for an arrow), then aria's name. */
const NAMED: Readonly<Record<string, readonly [word: string, aria: string]>> = {
  '⌫': ['Backspace', 'Backspace'],
  '⌦': ['Delete', 'Delete'],
  '↵': ['Enter', 'Enter'],
  '⏎': ['Enter', 'Enter'],
  '⎋': ['Esc', 'Escape'],
  Esc: ['Esc', 'Escape'],
  '⇥': ['Tab', 'Tab'],
  '←': ['←', 'ArrowLeft'],
  '→': ['→', 'ArrowRight'],
  '↑': ['↑', 'ArrowUp'],
  '↓': ['↓', 'ArrowDown'],
  PgUp: ['PgUp', 'PageUp'],
  PgDn: ['PgDn', 'PageDown'],
};

const split = (keys: string): string[] => keys.trim().split(/\s+/).filter(Boolean);
const isHeld = (tile: string): boolean => HELD.some((m) => m.sign === tile);

/** Whether a key can be written off a Mac by rule alone. */
export function hasOtherForm(keys: string): boolean {
  const tiles = split(keys);
  return !(tiles.includes('⌃') && tiles.includes('⌘'));
}

/**
 * The tiles of a key for a platform: ["⌥", "⌘", "1"] on a Mac, ["Ctrl", "Alt", "1"] elsewhere. `other` is its spelling
 * off a Mac when it is not the one the rule gives.
 */
export function formatKeys(keys: string, platform: Platform, other?: string): readonly string[] {
  const tiles = split(keys);
  if (platform === 'mac') return tiles;
  if (other !== undefined) return split(other);
  if (!hasOtherForm(keys)) return tiles;
  const held = HELD.filter((m) => tiles.includes(m.sign)).map((m) => m.word);
  return [...held, ...tiles.filter((t) => !isHeld(t)).map((t) => NAMED[t]?.[0] ?? t)];
}

/** The keys' names as POP UI says them; replaced through MessagesProvider's `keys`. */
const SIGNS: KeyNames = {
  '←': 'Left Arrow',
  '→': 'Right Arrow',
  '↑': 'Up Arrow',
  '↓': 'Down Arrow',
  PgUp: 'Page Up',
  PgDn: 'Page Down',
  Esc: 'Escape',
  '[': 'Left Bracket',
  ']': 'Right Bracket',
  '/': 'Slash',
  '\\': 'Backslash',
  '.': 'Period',
  ',': 'Comma',
  ';': 'Semicolon',
  "'": 'Quote',
  '`': 'Backquote',
  '-': 'Minus',
  '=': 'Equals',
  '+': 'Plus',
  '?': 'Question Mark',
};
const OTHERS: KeyNames = { ...SIGNS, Ctrl: 'Control' };
export const SPOKEN_KEYS: SpokenKeys = {
  mac: { ...SIGNS, '⌃': 'Control', '⌥': 'Option', '⇧': 'Shift', '⌘': 'Command', '⌫': 'Delete', '⌦': 'Forward Delete', '↵': 'Return', '⏎': 'Return', '⎋': 'Escape', '⇥': 'Tab' },
  windows: { ...OTHERS, Win: 'Windows' },
  linux: { ...OTHERS, Win: 'Super' },
};

/** The key read aloud: "Option Command 1" on a Mac, "Control Alt 1" elsewhere. `names` replaces POP UI's own. */
export function saidKeys(keys: string, platform: Platform, other?: string, names: SpokenKeys = SPOKEN_KEYS): string {
  const own = platform === 'mac' || platform === 'linux' ? names[platform] : names.windows;
  // A key that stays as the Mac writes it is said as a Mac says it.
  return formatKeys(keys, platform, other)
    .map((tile) => own[tile] ?? names.mac[tile] ?? tile)
    .join(' ');
}

/** What aria-keyshortcuts calls the words a key is written in off a Mac; a word it writes the same is not here. */
const ARIA_OF: Readonly<Record<string, string>> = { Win: 'Meta', ...Object.fromEntries([...HELD.map((m) => [m.word, m.sign === '⌘' ? 'Control' : m.aria]), ...Object.values(NAMED)]) };

/**
 * The value of aria-keyshortcuts for `keys` on `platform`, `other` its spelling off a Mac when it has one of its own.
 * None for a key that has no form there: it is written as on a Mac, and no key of that keyboard is it.
 */
export function ariaKeys(keys: string, platform: Platform, other?: string): string | undefined {
  if (platform !== 'mac') {
    if (other === undefined && !hasOtherForm(keys)) return undefined;
    return formatKeys(keys, platform, other)
      .map((tile) => ARIA_OF[tile] ?? tile)
      .join('+');
  }
  const tiles = split(keys);
  const held = HELD.filter((m) => tiles.includes(m.sign)).sort((a, b) => MAC_ARIA.indexOf(a.sign) - MAC_ARIA.indexOf(b.sign));
  return [...held.map((m) => m.aria), ...tiles.filter((t) => !isHeld(t)).map((t) => NAMED[t]?.[1] ?? t)].join('+');
}
