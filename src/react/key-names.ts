// The keys by name, once. What writes a key, says it, tells it to a screen reader and hears it pressed all read this
// table, so a key is never written one way and bound another. Pure: no React and no page.
//
// Keys are written the Mac's way, a space after each tile: the keys held (⌃ ⌥ ⇧ ⌘) and then the key. One spelling may
// name several presses ("← →", "⌘ [ ⌘ ]", "1 … 9 0"), say how a key is pressed ("? Hold", "Space Drag"), or be a
// gesture that no key makes ("⇧ Click"): such a one is written, and never bound.

/** The keys held beside another, in the order they are written off a Mac, and what they are called there. */
export const HELD = [
  { sign: '⌃', word: 'Ctrl' },
  { sign: '⌘', word: 'Ctrl' },
  { sign: '⌥', word: 'Alt' },
  { sign: '⇧', word: 'Shift' },
] as const;

/** The keys a Mac writes with a sign: the word elsewhere (the sign itself for an arrow), then the name the browser
 *  and aria-keyshortcuts know it by. */
export const NAMED: Readonly<Record<string, readonly [word: string, name: string]>> = {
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
/** The keys whose word is their name everywhere, and the names of the ones above. */
const WORDS = /^(?:Space|Home|End|Insert|Enter|Escape|Tab|Backspace|Delete|Arrow(?:Left|Right|Up|Down)|Page(?:Up|Down)|F[1-9]\d?)$/;

/** What the keys of a US keyboard type, alone and with ⇧, by their place (`code`). The letters are not here: KeyA is A. */
export const US_SIGNS: Readonly<Record<string, string>> = {
  Backquote: '`~',
  Digit1: '1!',
  Digit2: '2@',
  Digit3: '3#',
  Digit4: '4$',
  Digit5: '5%',
  Digit6: '6^',
  Digit7: '7&',
  Digit8: '8*',
  Digit9: '9(',
  Digit0: '0)',
  Minus: '-_',
  Equal: '=+',
  BracketLeft: '[{',
  BracketRight: ']}',
  Backslash: '\\|',
  Semicolon: ';:',
  Quote: '\'"',
  Comma: ',<',
  Period: '.>',
  Slash: '/?',
};

export const tilesOf = (keys: string): string[] => keys.trim().split(/\s+/).filter(Boolean);

/** A key to compare with another, however its spaces are written: "⌥ ⌘ 1" and "⌥⌘1" are one. */
export const asOne = (keys: string): string => tilesOf(keys).join('').toUpperCase();

/** A held key of a tile: a Mac's sign, or the word of a spelling given for the other systems. */
export const isSign = (tile: string): boolean => HELD.some((m) => m.sign === tile);
const isHeld = (tile: string): boolean => isSign(tile) || tile === 'Win' || HELD.some((m) => m.word === tile);

/** The held keys of a stroke as a keyboard tells them: a Mac's ⌘ is Ctrl elsewhere. Null for ⌃ and ⌘ together off a Mac,
 *  which would be Ctrl twice, and another key. */
export function heldAs(held: readonly string[], mac: boolean): readonly [ctrl: boolean, alt: boolean, shift: boolean, meta: boolean] | null {
  const has = (...tiles: string[]): boolean => tiles.some((t) => held.includes(t));
  if (!mac && has('⌃') && has('⌘')) return null;
  return [has('⌃', 'Ctrl') || (!mac && has('⌘')), has('⌥', 'Alt'), has('⇧', 'Shift'), has('Win') || (mac && has('⌘'))];
}

/** The key of a tile by the browser's name for it (`event.key`, a letter in lower case); null when no key is called that. */
export function keyNamed(tile: string): string | null {
  if (NAMED[tile]) return NAMED[tile][1];
  if (tile === 'Space') return ' ';
  if (WORDS.test(tile)) return tile;
  // The minus of a key's label is the typographer's; the one a keyboard types is the hyphen.
  if (tile === '−') return '-';
  return /^.$/u.test(tile) ? tile.toLowerCase() : null;
}

/** One press that a spelling names: the tiles held, and the key by its tile; no key for a held key pressed by itself. */
export type Stroke = { held: readonly string[]; tile: string };

/** The tiles from one to another, after the first: "1 … 5", "F1 … F4". */
function through(from: string, to: string): string[] {
  const f = /^F\d/.test(from) ? 'F' : '';
  const at = (tile: string): number => (f ? Number(tile.slice(1)) : tile.codePointAt(0)!);
  return Array.from({ length: Math.max(0, at(to) - at(from)) }, (_, i) => (f ? `F${at(from) + i + 1}` : String.fromCodePoint(at(from) + i + 1)));
}

/** Every press that a spelling names, in the order written. None for a gesture. */
export function strokesOf(keys: string): readonly Stroke[] {
  const strokes: Stroke[] = [];
  let held: string[] = [];
  let bare = false; // held keys with no key after them yet
  let ranged = false;
  for (const tile of tilesOf(keys)) {
    if (isHeld(tile)) {
      // The held keys go with every key after them ("⌥ ← →"), until others are written ("⌘ [ ⌘ ]").
      if (!bare) held = [];
      held.push(tile);
      bare = true;
    } else if (tile === '…') ranged = true;
    else if (keyNamed(tile) === null) {
      // "Hold" and "Drag" say how what stands before them is pressed. Any other word is a gesture's, or a thing's.
      if (bare && tile === 'Hold') strokes.push({ held, tile: '' });
      return strokes;
    } else {
      const from = ranged ? strokes.at(-1)?.tile : undefined;
      for (const t of from ? through(from, tile) : [tile]) strokes.push({ held, tile: t });
      bare = ranged = false;
    }
  }
  if (bare) strokes.push({ held, tile: '' });
  return strokes;
}
