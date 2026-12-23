'use client';
// The words of the command palette: in a module of their own, read only by it. A consumer replaces any of them through
// MessagesProvider's `overlays`, with those of the other surfaces.
import { useMemo } from 'react';
import { useMessages } from './messages-provider.ts';

export type CommandMessages = {
  /** The palette's name, and its field's. */
  palette: string;
  /** What stands in the field before anything is typed. */
  findBy: string;
  /** The button at the field's end while something is typed. */
  clearSearch: string;
  /** The section of the application's commands. */
  commands: string;
  /** The section of what was run lately. */
  recent: string;
  /** The name of the row of chips, and its first one. */
  sections: string;
  allSections: string;
  /** Said once typing rests: "9 found". */
  found: (count: number) => string;
  /** What nothing found says. */
  noneFound: (words: string) => string;
  /** In place of a section whose source failed, and what asks it again. */
  notSearched: (title: string) => string;
  tryAgain: string;
  /** Said, and shown for a second, as a command is run: where it is found without the palette. */
  livesIn: (where: string) => string;
  /** The lines of a row's menu. */
  run: string;
  copyName: string;
};

export const COMMAND_MESSAGES: CommandMessages = {
  palette: 'Find',
  findBy: 'Find by name or initials',
  clearSearch: 'Clear the search',
  commands: 'Commands',
  recent: 'Recent',
  sections: 'Sections',
  allSections: 'All',
  found: (count) => (count === 1 ? '1 found' : `${count} found`),
  noneFound: (words) => `Nothing found for “${words}”`,
  notSearched: (title) => `${title} could not be searched`,
  tryAgain: 'Try again',
  livesIn: (where) => `Lives in ${where}`,
  run: 'Run',
  copyName: 'Copy its name',
};

/** The words in force where the palette is drawn: POP UI's, with the consumer's `overlays` over them. */
export function useCommandMessages(): CommandMessages {
  const given = useMessages().overlays;
  return useMemo(() => (given ? { ...COMMAND_MESSAGES, ...given } : COMMAND_MESSAGES), [given]);
}
