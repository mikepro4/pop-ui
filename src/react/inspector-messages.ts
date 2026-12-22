'use client';
// The words of the inspector's housing (Inspector, its rail and its search): kept in a module of their own, read only by
// those parts. A consumer replaces any of them through MessagesProvider's `inspector`.
import { useMemo } from 'react';
import { useMessages } from './messages-provider.ts';

export type InspectorMessages = {
  /** The panel's name, when it is given no label. */
  inspector: string;
  /** The name of its tabs, from its own. */
  viewsOf: (label: string) => string;
  /** The folded rail's name, from the panel's, and its first button. */
  folded: (label: string) => string;
  open: (label: string) => string;
  /** The search's button and its field; the same button while the field is there. */
  find: string;
  stopFinding: string;
  /** Several things chosen, as the subject: "3 chosen". */
  severalChosen: (count: number) => string;
  /** The count over the results, shown and said: "12 of 142 values". `total` may not be known. */
  valuesFound: (found: number, total: number | undefined) => string;
  /** Nothing matched the words typed. */
  noValue: (words: string) => string;
  /** The button of the subject's menu. */
  more: (name: string) => string;
  /** The subject's line of loading: what loads, then how far it is. */
  coming: (what: string) => string;
  share: (share: number) => string;
  couldNotLoad: (reason: string) => string;
  tryAgain: string;
  replace: string;
};

export const INSPECTOR_MESSAGES: InspectorMessages = {
  inspector: 'Inspector',
  viewsOf: (label) => `${label} views`,
  folded: (label) => `${label}, folded`,
  open: (label) => `Open the ${label.toLowerCase()}`,
  find: 'Find a value',
  stopFinding: 'Stop finding',
  severalChosen: (count) => `${count} chosen`,
  valuesFound: (found, total) => (total === undefined ? `${found} ${found === 1 ? 'value' : 'values'}` : `${found} of ${total} ${total === 1 ? 'value' : 'values'}`),
  noValue: (words) => `No value matches “${words}”`,
  more: (name) => `More for ${name}`,
  coming: (what) => `${what}…`,
  share: (share) => `${Math.round(Math.min(1, Math.max(0, share)) * 100)}%`,
  couldNotLoad: (reason) => `Could not load: ${reason}`,
  tryAgain: 'Try again',
  replace: 'Replace…',
};

/** The words in force where a part is drawn: POP UI's, with the consumer's `inspector` over them. */
export function useInspectorMessages(): InspectorMessages {
  const given = useMessages().inspector;
  return useMemo(() => (given ? { ...INSPECTOR_MESSAGES, ...given } : INSPECTOR_MESSAGES), [given]);
}
