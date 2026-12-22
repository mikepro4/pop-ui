'use client';
// The words of the surfaces that answer (Dialog, Confirm, Toast): kept in a module of their own, read only by those parts. A
// consumer replaces any of them through MessagesProvider's `overlays`.
import { useMemo } from 'react';
import { useMessages } from './messages-provider.ts';

export type OverlaysMessages = {
  /** The answer that changes nothing. */
  cancel: string;
  /** Why the quiet answer waits while the action runs, in its tooltip. */
  working: string;
  /** Where the toasts stand, for a reader: a place of the page that F6 goes to. */
  notifications: string;
  /** A toast's way back. */
  undo: string;
  /** Puts a toast away before its time. */
  dismiss: string;
  /** In place of the line whose Undo was pressed: other changes were made after it, and they go back in order. */
  undoLater: string;
  /** The same, when it cannot be done any more. */
  notUndone: string;
};

export const OVERLAYS_MESSAGES: OverlaysMessages = {
  cancel: 'Cancel',
  working: 'It has begun: wait for it to end',
  notifications: 'Notifications',
  undo: 'Undo',
  dismiss: 'Dismiss',
  undoLater: 'Undo what came after it first',
  notUndone: 'It can no longer be undone',
};

/** The words in force where a part is drawn: POP UI's, with the consumer's `overlays` over them. */
export function useOverlaysMessages(): OverlaysMessages {
  const given = useMessages().overlays;
  return useMemo(() => (given ? { ...OVERLAYS_MESSAGES, ...given } : OVERLAYS_MESSAGES), [given]);
}
