'use client';
// The keyboard drawn beside a list of keys: a Mac's or a PC's, as a US one is laid out, with the keys of one row lit. Decoration:
// a reader hears the row itself.
import { createElement as h, memo, type JSX } from 'react';
import { heldAs, keyNamed, strokesOf, tilesOf, US_SIGNS } from './key-names.ts';
import type { Platform } from './match-keys.ts';

/** From the top row down: each key by the tile that writes it, with its width after a colon when it is not one key wide. Two in
 *  the room of one are joined by a bar; a dot is a key that nothing is bound to. */
const MAC = [
  'Esc:1.5 F1 F2 F3 F4 F5 F6 F7 F8 F9 F10 F11 F12 ·',
  '` 1 2 3 4 5 6 7 8 9 0 - = ⌫:1.5',
  '⇥:1.5 Q W E R T Y U I O P [ ] \\',
  "⇪:1.75 A S D F G H J K L ; ' ↵:1.75",
  '⇧:2.25 Z X C V B N M , . / ⇧:2.25',
  'Fn ⌃ ⌥ ⌘:1.25 Space:5 ⌘:1.25 ⌥ ← ↑|↓ →',
];
/** Its last column is wider than a real one's, for the words on it. */
const PC = [
  'Esc F1 F2 F3 F4 F5 F6 F7 F8 F9 F10 F11 F12 · Insert Delete:1.25',
  '` 1 2 3 4 5 6 7 8 9 0 - = Backspace:2 Home:1.25',
  'Tab:1.5 Q W E R T Y U I O P [ ] \\:1.5 PgUp:1.25',
  "Caps:1.75 A S D F G H J K L ; ' Enter:2.25 PgDn:1.25",
  'Shift:2.25 Z X C V B N M , . / Shift:1.75 ↑ End:1.25',
  'Ctrl:1.25 Win:1.25 Alt:1.25 Space:6.25 Alt Fn Ctrl ← ↓ →:1.25',
];
/** What stands on a key when it is not its tile. */
const PRINTED: Readonly<Record<string, string>> = { '·': '', Space: '', '-': '−', Insert: 'Ins', Delete: 'Del' };
const PRINTED_MAC: Readonly<Record<string, string>> = { ...PRINTED, Esc: 'esc', Fn: 'fn' };

const HOLDS = ['Control', 'Alt', 'Shift', 'Meta'];
/** What a Mac's keyboard presses with fn, having no key for it. */
const WITH_FN: Readonly<Record<string, string>> = { Delete: 'Backspace', Home: 'ArrowLeft', End: 'ArrowRight', PageUp: 'ArrowUp', PageDown: 'ArrowDown' };

/** The names by which a tile's keys are lit: a held key's, the key's own, and ⇧ or fn with it where that is how it is typed. */
function namesOfTile(tile: string, mac: boolean): readonly string[] {
  const held: readonly boolean[] = heldAs([tile], mac) ?? [];
  if (held.includes(true)) return HOLDS.filter((_, i) => held[i]);
  const name = keyNamed(tile);
  if (name === null) return [];
  if (mac && WITH_FN[name]) return ['Fn', WITH_FN[name]];
  // ⌘ + is pressed without ⇧ as well, on the key that says = and +.
  if (name === '+') return ['='];
  const plain = Object.values(US_SIGNS).find((signs) => signs[1] === name)?.[0];
  return plain ? ['Shift', plain] : [name];
}

/** The keys of a drawn keyboard that a key of a table is pressed with, by their names there. What is held for a gesture counts:
 *  "⌥ Drag" lights ⌥. */
export function litBy(keys: string, platform: Platform, other?: string): ReadonlySet<string> {
  const mac = platform === 'mac';
  const written = mac || other === undefined ? keys : other;
  return new Set([...tilesOf(written), ...strokesOf(written).map(({ tile }) => tile)].flatMap((tile) => namesOfTile(tile, mac)));
}

type Key = { name: string; print: string; width: number };
/** `each`: from the edge of one key to the edge of the next, in whole pixels, so that no gap is drawn wider than another. The
 *  gap itself is 3 (keys-sheet.css). */
const rowsOf = (rows: readonly string[], mac: boolean, each: number): readonly (readonly (readonly Key[])[])[] =>
  rows.map((row) =>
    row.split(' ').map((place) => {
      const [, tiles, keys] = /^(.+?)(?::([\d.]+))?$/.exec(place)!;
      return tiles!.split('|').map((tile) => ({ name: tile === 'Fn' ? tile : (namesOfTile(tile, mac).at(-1) ?? ''), print: (mac ? PRINTED_MAC : PRINTED)[tile] ?? tile, width: Number(keys ?? 1) * each - 3 }));
    }),
  );
const LAID = { mac: rowsOf(MAC, true, 30), pc: rowsOf(PC, false, 27) };

/** The keyboard of the system the page runs on, with what a key is pressed with lit. */
export const DrawnKeyboard = memo(function DrawnKeyboard(props: { platform: Platform; keys: string; other?: string | undefined }): JSX.Element {
  const { platform, keys, other } = props;
  const kind = platform === 'mac' ? 'mac' : 'pc';
  const lit = litBy(keys, platform, other);
  const draw = ({ name, print, width }: Key, i: number): JSX.Element =>
    h('span', { key: i, className: 'pu-keyboard__key', 'data-word': print.length > 1 || undefined, 'data-lit': lit.has(name) || undefined, style: { width } }, print);
  return h(
    'div',
    { className: 'pu-keyboard', 'data-of': kind, 'aria-hidden': true },
    LAID[kind].map((row, r) => h('div', { key: r, className: 'pu-keyboard__row' }, row.map((place, i) => (place.length > 1 ? h('span', { key: i, className: 'pu-keyboard__pair' }, place.map(draw)) : draw(place[0]!, i))))),
  );
});
