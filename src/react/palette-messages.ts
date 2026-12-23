'use client';
// The words of Palette, beyond those it shares with the other colour parts: in a module of their own, so that a picker does
// not carry them. A consumer replaces any of them together with those, through MessagesProvider's `colour`.
import { useMemo } from 'react';
import { useColourMessages, type ColourMessages } from './colour-messages.ts';

export type PaletteMessages = {
  /** The button at the foot. */
  addAColour: string;
  /** What a new colour is called until it is given a name: `n` is the first number, past how many there are, that no
   *  colour is called by. */
  newColourName: (n: number) => string;
  /** The acts, as a history names them. */
  addColour: string;
  renameColour: string;
  changeColour: string;
  moveColour: string;
  deleteColour: string;
  /** What a reader hears of an act once it is done. After a move, `at` of `all` is its new place, and `group` the name of
   *  the group it went over to. */
  acted: (act: string, name: string, at?: number, all?: number, group?: string) => string;
  /** The lines of a colour's menu, and the menu's own button in its row. */
  rename: string;
  copyCode: string;
  delete: string;
  more: (name: string) => string;
  /** How many values follow a colour, at the end of its row. `written` is the count as the page's language writes it. */
  uses: (count: number, written: string) => string;
  /** The question before a colour in use goes; and what it says of that: how many follow it (none, where the last let go
   *  of it since), and what becomes of them (`kept`: each keeps the colour it has now, as the application says). */
  askDelete: (name: string) => string;
  usedBy: (count: number, written: string, kept: boolean) => string;
  /** A palette that holds no colour yet, what to do about it, and a group that holds none. */
  noColoursYet: string;
  addTheFirst: string;
  emptyGroup: string;
};

export const PALETTE_MESSAGES: PaletteMessages = {
  addAColour: 'Add a colour',
  newColourName: (n) => `Colour ${n}`,
  addColour: 'Add colour',
  renameColour: 'Rename colour',
  changeColour: 'Change colour',
  moveColour: 'Move colour',
  deleteColour: 'Delete colour',
  acted: (act, name, at, all, group) => `${act}: ${[name, group, at && `${at} of ${all}`].filter(Boolean).join(', ')}`,
  rename: 'Rename',
  copyCode: 'Copy code',
  delete: 'Delete',
  more: (name) => `More for ${name}`,
  uses: (count, written) => `${written} ${count === 1 ? 'use' : 'uses'}`,
  askDelete: (name) => `Delete ${name}?`,
  usedBy: (count, written, kept) =>
    count === 0
      ? 'No value follows it.'
      : `${count === 1 ? '1 value follows it. It' : `${written} values follow it. Each`} ${kept ? 'keeps the colour it has now' : 'goes back to the colour it had when it was linked'}.`,
  noColoursYet: 'No colours yet',
  addTheFirst: 'Add one, use it anywhere, and change it everywhere at once.',
  emptyGroup: 'No colours',
};

/** The words in force where a palette is drawn: its own and the colour parts', which hold all of the consumer's `colour`. */
export function usePaletteMessages(): ColourMessages & PaletteMessages {
  const shared = useColourMessages();
  return useMemo(() => ({ ...PALETTE_MESSAGES, ...shared }), [shared]);
}
