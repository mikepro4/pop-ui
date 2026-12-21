'use client';
// The easing words in force where a part is drawn: the table of ease-messages.ts, with any a MessagesProvider gives as
// its `ease` field.
import { useMemo } from 'react';
import { EASE_MESSAGES, type EaseMessages } from './ease-messages.ts';
import { useMessages } from './messages-provider.ts';

/** The easing words in force where a part is drawn: these, with any a MessagesProvider gives as its `ease` field. */
export function useEaseWords(): EaseMessages {
  const given = useMessages().ease;
  return useMemo(() => (given ? { ...EASE_MESSAGES, ...given } : EASE_MESSAGES), [given]);
}
