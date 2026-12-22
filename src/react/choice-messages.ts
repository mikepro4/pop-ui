'use client';
// The words of choosing and typing (Segmented, Select, Switch, Checkbox, TextField, Textarea): kept in a module of
// their own, read only by those parts. A consumer replaces any of them through MessagesProvider's `choices`.
import { useMemo } from 'react';
import { useMessages } from './messages-provider.ts';

export type ChoiceMessages = {
  /** A Select with nothing chosen. */
  choose: string;
  /** The field at the top of a long list of options. */
  search: string;
  noMatch: string;
  /** The button that empties a field. */
  clear: string;
  /** The button that opens a long text in a larger field. */
  expand: string;
  /** Said as a text comes near its limit. */
  charactersLeft: (left: number) => string;
};

export const CHOICE_MESSAGES: ChoiceMessages = {
  choose: 'Choose…',
  search: 'Search',
  noMatch: 'No match',
  clear: 'Clear',
  expand: 'Edit in a larger field',
  charactersLeft: (left) => (left === 1 ? '1 character left' : `${left} characters left`),
};

/** The words of choosing and typing in force where a part is drawn: POP UI's, with the consumer's `choices` over them. */
export function useChoiceMessages(): ChoiceMessages {
  const given = useMessages().choices;
  return useMemo(() => (given ? { ...CHOICE_MESSAGES, ...given } : CHOICE_MESSAGES), [given]);
}
