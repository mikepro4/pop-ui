// Which keys a text being typed in keeps to itself, on a Mac and elsewhere: what writes, moves the caret, chooses or
// takes text away, and undo and redo while there is something of its own to take back (the field knows). A field stops these
// on their way to the application; every other key and chord (⌘ S, ⌘ K, a function key) goes on. One table for each kind of
// keyboard, by the keys held beside the one pressed.
import { withAltGr, type Platform } from './match-keys.ts';

export type TextPress = {
  key: string;
  code: string;
  altKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  getModifierState?(name: string): boolean;
};

/** Moves the caret or takes text away, by a letter, a word, a line or the whole, as the keys beside it say. */
const EDITS = 'Arrow(?:Left|Right|Up|Down)|Home|End|Backspace|Delete';
/** With nothing beside it (or what only changes the letter): anything written, and the keys above. */
const WRITES = new RegExp(`^(?:.|Dead|Enter|PageUp|PageDown|${EDITS})$`, 'u');
const only = (names: string): RegExp => new RegExp(`^(?:${names})$`);

/** Held beside the key, always in this order: ⌃ ⌥ ⇧ ⌘. */
const MAC: Readonly<Record<string, RegExp>> = {
  '': WRITES,
  '⇧': WRITES,
  '⌥': WRITES,
  '⌥⇧': WRITES,
  '⌘': only(`${EDITS}|[acxvz]`),
  // ⇧ chooses as it goes; ⇧ ⌘ V and ⌥ ⇧ ⌘ V paste without the look.
  '⇧⌘': only(`${EDITS}|[vz]`),
  '⌥⇧⌘': only('v'),
  // A Mac's text also moves and cuts by ⌃ and a letter (⌃ A, ⌃ E, ⌃ K…).
  '⌃': only(`${EDITS}|[abdefhknoptvy]`),
  '⌃⇧': only(`${EDITS}|[abefnpv]`),
  '⌃⌥': only('Backspace|[bf]'),
  '⌃⌥⇧': only('[bf]'),
};
const ELSEWHERE: Readonly<Record<string, RegExp>> = {
  '': new RegExp(`${WRITES.source}|^Insert$`, 'u'),
  // ⇧ Insert pastes, ⇧ Delete cuts.
  '⇧': new RegExp(`${WRITES.source}|^Insert$`, 'u'),
  '⌃': only(`${EDITS}|Insert|[acxvyz]`),
  '⌃⇧': only(`${EDITS}|[vz]`),
  '⌥': only('Backspace'),
};

/** The key by its name; a letter that a layout or ⌥ wrote as another sign, by its place on the keyboard. */
function nameOf(press: TextPress): string {
  if (/^[\x20-\x7e]$/.test(press.key)) return press.key.toLowerCase();
  const place = press.key.length === 1 ? /^Key([A-Z])$/.exec(press.code ?? '') : null;
  return place ? place[1]!.toLowerCase() : press.key;
}

/** Whether the key is an input method's: of the word being made, or the ↵ that ends it, which Safari sends after the word
 *  has ended, as key 229. */
export const isMethodKey = (press: { isComposing: boolean; keyCode: number }): boolean => press.isComposing || press.keyCode === 229;

/** The key ends here. A page may listen where React does: its root is the document itself in a Next.js application, for one. */
export function goesNoFurther(event: { stopPropagation(): void; nativeEvent: Event }): void {
  event.stopPropagation();
  event.nativeEvent.stopImmediatePropagation();
}

/** Whether the key is the text's. */
export function keepsKey(press: TextPress, platform: Platform): boolean {
  // A sign written with AltGr is the text's, whatever is held to write it.
  if (withAltGr(press, platform) && press.key.length === 1) return true;
  const held = `${press.ctrlKey ? '⌃' : ''}${press.altKey ? '⌥' : ''}${press.shiftKey ? '⇧' : ''}${press.metaKey ? '⌘' : ''}`;
  const row = (platform === 'mac' ? MAC : ELSEWHERE)[held];
  return row !== undefined && row.test(nameOf(press));
}
