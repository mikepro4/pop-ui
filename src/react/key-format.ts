// How a key is written and said on each platform: the one place every part asks (KeyHint, a tooltip, a menu's line, an
// icon button's aria-keyshortcuts), so a key reads the same wherever it stands. Pure: no React and no page, so a server
// may call it too.
//
// A key is given once, the Mac's way: its signs, a space between tiles, the modifiers ⌃ ⌥ ⇧ ⌘ and then the key.
// Elsewhere ⌘ is Ctrl, ⌥ is Alt, ⇧ is Shift, and the named keys are words, in the order Ctrl, Alt, Shift. A key with
// both ⌃ and ⌘ has no such form (both would be Ctrl, which is another key, and one that would not work): it is given a
// spelling of its own (`other`), and without one it stays as the Mac writes it.
import { heldAs, HELD, isSign, keyNamed, NAMED, strokesOf, tilesOf } from './key-names.ts';
import type { Platform } from './match-keys.ts';

export type { Platform };

/** The keys' spoken names on each platform, by the tile that is written; and the word between two presses. */
export type KeyNames = Readonly<Record<string, string>>;
export type SpokenKeys = { mac: KeyNames; windows: KeyNames; linux: KeyNames };

/** Whether a key can be written off a Mac by rule alone. */
export function hasOtherForm(keys: string): boolean {
  // ⌃ and ⌘ in one run of held keys.
  return !/⌃( [⌥⇧])* ⌘|⌘( [⌥⇧])* ⌃/.test(tilesOf(keys).join(' '));
}

/**
 * The tiles of a key for a platform: ["⌥", "⌘", "1"] on a Mac, ["Ctrl", "Alt", "1"] elsewhere. `other` is its spelling
 * off a Mac when it is not the one the rule gives.
 */
export function formatKeys(keys: string, platform: Platform, other?: string): readonly string[] {
  const tiles = tilesOf(keys);
  if (platform === 'mac') return tiles;
  if (other !== undefined) return tilesOf(other);
  if (!hasOtherForm(keys)) return tiles;
  const written: string[] = [];
  let held: string[] = [];
  const close = (): void => {
    written.push(...HELD.filter((m) => held.includes(m.sign)).map((m) => m.word));
    held = [];
  };
  // Each run of held keys in the other systems' order, where it stands: "⌘ [ ⌘ ]" holds Ctrl twice.
  for (const tile of tiles) {
    if (isSign(tile)) held.push(tile);
    else {
      close();
      written.push(NAMED[tile]?.[0] ?? tile);
    }
  }
  close();
  return written;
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
  '−': 'Minus',
  '=': 'Equals',
  '+': 'Plus',
  '?': 'Question Mark',
  '…': 'to',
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

/**
 * The value of aria-keyshortcuts for `keys` on `platform`, `other` its spelling off a Mac when it has one of its own: each
 * press that it names, a space between two. None for a gesture, nor for a key that has no form there: it is written as
 * on a Mac, and no key of that keyboard is it.
 */
export function ariaKeys(keys: string, platform: Platform, other?: string): string | undefined {
  const mac = platform === 'mac';
  const told: string[] = [];
  for (const { held, tile } of strokesOf(mac || other === undefined ? keys : other)) {
    const as = heldAs(held, mac);
    const name = keyNamed(tile);
    if (!as || !name) continue;
    // The standard has words for the two that would read as the marks between keys.
    const key = name === '+' ? 'Plus' : name === ' ' ? 'Space' : name.length === 1 ? name.toUpperCase() : name;
    told.push([...['Control', 'Alt', 'Shift', 'Meta'].filter((_, i) => as[i]), key].join('+'));
  }
  return told.join(' ') || undefined;
}
