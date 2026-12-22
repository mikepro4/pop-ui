'use client';
// The words of Chips and ListItem: kept in a module of their own, read only by those parts. A consumer replaces any of
// them through MessagesProvider's `lists`.
import { useMemo } from 'react';
import { useMessages } from './messages-provider.ts';

export type ListsMessages = {
  /** A chip with its count, as a reader hears it: "Text, 12". */
  counted: (name: string, count: number) => string;
  /** A chip that only some of the things chosen have. */
  some: string;
  /** The grip's name, and the label of the commit that puts an item (or, by the list's name, several) in order. */
  reorder: (name: string) => string;
  /** Said after a move: "Light 2 moved to 1 of 4". */
  movedTo: (name: string, place: number, of: number) => string;
  /** The button of an item's menu. */
  more: (name: string) => string;
  /** The last line of an item's menu. */
  remove: string;
  /** An item's state as a reader hears it after its name. */
  marks: Readonly<Record<'chosen' | 'off' | 'keyed', string>>;
};

export const LISTS_MESSAGES: ListsMessages = {
  counted: (name, count) => `${name}, ${count}`,
  some: 'some',
  reorder: (name) => `Reorder ${name}`,
  movedTo: (name, place, of) => `${name} moved to ${place} of ${of}`,
  more: (name) => `More for ${name}`,
  remove: 'Remove',
  marks: { chosen: 'chosen', off: 'off', keyed: 'keyed' },
};

/** The words in force where a part is drawn: POP UI's, with the consumer's `lists` over them. */
export function useListsMessages(): ListsMessages {
  const given = useMessages().lists;
  return useMemo(() => (given ? { ...LISTS_MESSAGES, ...given, marks: { ...LISTS_MESSAGES.marks, ...given.marks } } : LISTS_MESSAGES), [given]);
}
