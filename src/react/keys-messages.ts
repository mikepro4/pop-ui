'use client';
// The keys' spoken names, by platform: kept in a module of their own, read only by KeyHint. A consumer replaces any of
// them through MessagesProvider's `keys`.
import { useMemo } from 'react';
import { SPOKEN_KEYS, type SpokenKeys } from './key-format.ts';
import { useMessages } from './messages-provider.ts';

export type KeyMessages = SpokenKeys;

export const KEYS_MESSAGES: KeyMessages = SPOKEN_KEYS;

/** The names in force where a part is drawn: POP UI's, with the consumer's `keys` over them, name by name. */
export function useKeyMessages(): KeyMessages {
  const given = useMessages().keys;
  return useMemo(
    () => (given ? { mac: { ...KEYS_MESSAGES.mac, ...given.mac }, windows: { ...KEYS_MESSAGES.windows, ...given.windows }, linux: { ...KEYS_MESSAGES.linux, ...given.linux } } : KEYS_MESSAGES),
    [given],
  );
}
