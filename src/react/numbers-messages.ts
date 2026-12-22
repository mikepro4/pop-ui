'use client';
// The words of the numbers in other shapes (Angle, Pair, ValueRange), kept in a module of their own, read only by those
// parts. A consumer replaces any of them through MessagesProvider's `numbers`.
import { useMemo } from 'react';
import { useMessages } from './messages-provider.ts';

export type NumbersMessages = {
  /** The name of an angle's dial, beside its number field's: "Turn, dial". */
  dialOf: (label: string) => string;
  /** The link of a pair: its name, and its tooltip while it is on. */
  keepProportion: string;
  keepProportionOn: string;
  /** Said once when a linked change moved the other number too: "Height, 1350 pixels". */
  followed: (label: string, said: string) => string;
  /** The two ends of a range, when it is given no names. */
  from: string;
  to: string;
  /** An end's name: "Levels, from". */
  endOf: (label: string, end: string) => string;
  /** Both numbers of a range written together: on a row under a finger, and over the span while it is moved. */
  span: (from: string, to: string) => string;
};

export const NUMBERS_MESSAGES: NumbersMessages = {
  dialOf: (label) => `${label}, dial`,
  keepProportion: 'Keep the proportion',
  keepProportionOn: 'Keep the proportion: on',
  followed: (label, said) => `${label}, ${said}`,
  from: 'From',
  to: 'To',
  endOf: (label, end) => `${label}, ${end.toLowerCase()}`,
  span: (from, to) => `${from} – ${to}`,
};

/** The words of the numbers in other shapes in force where a part is drawn: POP UI's, with the consumer's over them. */
export function useNumbersMessages(): NumbersMessages {
  const given = useMessages().numbers;
  return useMemo(() => (given ? { ...NUMBERS_MESSAGES, ...given } : NUMBERS_MESSAGES), [given]);
}
