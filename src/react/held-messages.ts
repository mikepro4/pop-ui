'use client';
// The words of the values that several things hold (a ValueRow's `held`): kept in a module of their own, read only there.
// A consumer replaces any of them through MessagesProvider's `held`.
import { useMemo } from 'react';
import { useMessages } from './messages-provider.ts';

export type HeldMessages = {
  /** The name of their group: "Values of Size". */
  valuesOf: (label: string) => string;
  /** One of them as a reader hears it: "24 px, 12 of 130". */
  heldBy: (value: string, count: number, all: number) => string;
  /** How many hold it, in its tooltip: "12 of 130". */
  count: (count: number, all: number) => string;
  /** What a press on it does: "Keep 24 px". */
  keep: (value: string) => string;
  /** The button of those that are not drawn: "5 more". */
  more: (count: number) => string;
};

export const HELD_MESSAGES: HeldMessages = {
  valuesOf: (label) => `Values of ${label}`,
  heldBy: (value, count, all) => `${value}, ${count} of ${all}`,
  count: (count, all) => `${count} of ${all}`,
  keep: (value) => `Keep ${value}`,
  more: (count) => `${count} more`,
};

/** The words in force where a row is drawn: POP UI's, with the consumer's `held` over them. */
export function useHeldMessages(): HeldMessages {
  const given = useMessages().held;
  return useMemo(() => (given ? { ...HELD_MESSAGES, ...given } : HELD_MESSAGES), [given]);
}
