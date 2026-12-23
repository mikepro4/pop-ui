'use client';
// The words of where one is in an application (SideNav and its shell, TabBar) and of what can be done on a phone
// (ToolRail): kept in a module of their own, read only by those parts. A consumer replaces any of them through
// MessagesProvider's `places`.
import { useMemo } from 'react';
import { useMessages } from './messages-provider.ts';

export type PlacesMessages = {
  /** The tab bar's name, when it is given no label. */
  places: string;
  /** The fold button of a side that is whole, and of one that is a rail. */
  foldSide: string;
  openSide: string;
  /** Said once, as a person folds the side or opens it. */
  sideFolded: string;
  sideOpened: string;
  /** A place with how many it holds: "Northwind, 42". */
  counted: (name: string, count: number) => string;
  /** What is new in a place, after its name: how many, or a dot that gives no number. */
  newCount: (count: number) => string;
  news: string;
  /** The line of a place's menu, the field its name is typed in, and what the commit is called. */
  rename: string;
  /** The first line of a link's own menu, which stands where the browser's would. */
  openInTab: string;
  /** The tool rail's name one level down: "Effects tools". */
  toolsOf: (name: string) => string;
  /** What a tool that holds others says of them. */
  moreTools: (count: number) => string;
};

export const PLACES_MESSAGES: PlacesMessages = {
  places: 'Places',
  foldSide: 'Fold the side',
  openSide: 'Open the side',
  sideFolded: 'Side folded',
  sideOpened: 'Side open',
  counted: (name, count) => `${name}, ${count}`,
  newCount: (count) => `${count} new`,
  news: 'new',
  rename: 'Rename',
  openInTab: 'Open in a new tab',
  toolsOf: (name) => `${name} tools`,
  moreTools: (count) => (count === 1 ? '1 more tool' : `${count} more tools`),
};

/** The words in force where a part is drawn: POP UI's, with the consumer's `places` over them. */
export function usePlacesMessages(): PlacesMessages {
  const given = useMessages().places;
  return useMemo(() => (given ? { ...PLACES_MESSAGES, ...given } : PLACES_MESSAGES), [given]);
}
