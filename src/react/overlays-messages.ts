'use client';
// The words of the surfaces that answer (Dialog, Confirm): kept in a module of their own, read only by those parts. A
// consumer replaces any of them through MessagesProvider's `overlays`.
import { useMemo } from 'react';
import { useMessages } from './messages-provider.ts';

export type OverlaysMessages = {
  /** The answer that changes nothing. */
  cancel: string;
  /** Why the quiet answer waits while the action runs, in its tooltip. */
  working: string;
};

export const OVERLAYS_MESSAGES: OverlaysMessages = {
  cancel: 'Cancel',
  working: 'It has begun: wait for it to end',
};

/** The words in force where a part is drawn: POP UI's, with the consumer's `overlays` over them. */
export function useOverlaysMessages(): OverlaysMessages {
  const given = useMessages().overlays;
  return useMemo(() => (given ? { ...OVERLAYS_MESSAGES, ...given } : OVERLAYS_MESSAGES), [given]);
}
