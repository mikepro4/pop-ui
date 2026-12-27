'use client';
// The words of who is here (Presence, PresenceCursors, PresenceSelections): kept in a module of their own and read only by
// those parts. A consumer replaces any of them through MessagesProvider's `presence`.
import { useMemo } from 'react';
import { useMessages } from './messages-provider.ts';

export type PresenceMessages = {
  /** The name of the discs, and of the list they open: "Here now". */
  here: string;
  /** The same with how many they are: "Here now, 4 people". */
  hereNow: (count: number) => string;
  /** Whoever looks at the page: "Ana (you)". */
  you: (name: string) => string;
  /** On the disc of those that have none of their own, and its name: "+3", "3 more". */
  more: (count: number) => string;
  others: (count: number) => string;
  /** Here, and with something else before them; no longer here, in a list that is open. */
  away: string;
  gone: string;
  /** Whom this page follows, said after the name. */
  followed: string;
  /** Said once somebody has come or gone; several within a second are said together. */
  came: (names: readonly string[]) => string;
  left: (names: readonly string[]) => string;
};

/** "Ana", "Ana and Ben", "Ana, Ben and Cem"; more are counted. */
function listed(names: readonly string[]): string {
  if (names.length > 3) return `${names.length} people`;
  return names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

export const PRESENCE_MESSAGES: PresenceMessages = {
  here: 'Here now',
  hereNow: (count) => `Here now, ${count} ${count === 1 ? 'person' : 'people'}`,
  you: (name) => `${name} (you)`,
  more: (count) => `+${count}`,
  others: (count) => `${count} more`,
  away: 'Away',
  gone: 'Has left',
  followed: 'Followed',
  came: (names) => `${listed(names)} ${names.length === 1 ? 'is' : 'are'} here.`,
  left: (names) => `${listed(names)} ${names.length === 1 ? 'has' : 'have'} left.`,
};

/** The words of presence in force where a part is drawn: POP UI's, with the consumer's `presence` over them. */
export function usePresenceMessages(): PresenceMessages {
  const given = useMessages().presence;
  return useMemo(() => (given ? { ...PRESENCE_MESSAGES, ...given } : PRESENCE_MESSAGES), [given]);
}
