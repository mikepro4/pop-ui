'use client';
// The words of the sheet of keys, beside the keys' own names: in a module of their own, read only by that part, so a KeyHint
// pays nothing for them. A consumer replaces any of them through MessagesProvider's `keys`.
import { useMemo } from 'react';
import { SPOKEN_KEYS } from './key-format.ts';
import type { KeyMessages } from './keys-messages.ts';
import { useMessages } from './messages-provider.ts';

export type KeysSheetMessages = {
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

export const KEYS_MESSAGES: KeyMessages = {
  ...SPOKEN_KEYS,
  keys: 'Keys',
  findKey: 'Find by word or key',
  clearFind: 'Clear the search',
  places: 'Places',
  everyPlace: 'Every place',
  worksEverywhere: 'Works anywhere',
  worksIn: (place) => `Works in ${place}`,
  noKey: (words) => `No key for “${words}”`,
  keysCount: (count) => (count === 1 ? '1 key' : `${count.toLocaleString('en')} keys`),
  lettersOff: 'Single-letter keys are turned off',
  copyKeys: 'Copy the keys',
};

/** The words in force where the sheet is drawn: POP UI's, with the consumer's `keys` over them. */
export function useKeysSheetMessages(): KeysSheetMessages {
  const given = useMessages().keys;
  return useMemo(() => (given ? { ...KEYS_MESSAGES, ...given } : KEYS_MESSAGES), [given]);
}
