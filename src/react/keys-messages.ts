'use client';
// The keys' spoken names, by platform: kept in a module of their own, read by KeyHint and the sheet of keys. A consumer
// replaces any of them through MessagesProvider's `keys`, with the sheet's own words (keys-sheet-messages.ts).
import { useMemo } from 'react';
import { SPOKEN_KEYS, type SpokenKeys } from './key-format.ts';
import type { KeysSheetMessages } from './keys-sheet-messages.ts';
import { useMessages } from './messages-provider.ts';

export type KeyMessages = SpokenKeys & KeysSheetMessages;

/** The names in force where a part is drawn: POP UI's, with the consumer's `keys` over them, name by name. */
export function useKeyMessages(): SpokenKeys {
  const given = useMessages().keys;
  return useMemo(
    () => (given ? { mac: { ...SPOKEN_KEYS.mac, ...given.mac }, windows: { ...SPOKEN_KEYS.windows, ...given.windows }, linux: { ...SPOKEN_KEYS.linux, ...given.linux } } : SPOKEN_KEYS),
    [given],
  );
}
