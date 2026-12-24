'use client';
// The words of choosing by looking (Tiles, Card, LibraryBrowser, RestOptions, BeforeAfter): kept in a module of their
// own, read only by those parts, so a part that is not one of them pays nothing for them. A consumer replaces any of them
// through MessagesProvider's `looking`.
import { useMemo } from 'react';
import { useMessages } from './messages-provider.ts';

export type LookingMessages = {
  /** The browser's name, when it is given no label. */
  library: string;
  /** The search field's name and its placeholder: "Search shapes". */
  search: (kind: string) => string;
  /** The button that empties the search. */
  clear: string;
  /** The browser's close button. */
  close: string;
  add: string;
  addKeepOpen: string;
  /** Said when a thing is added. */
  added: (name: string) => string;
  details: string;
  /** Back from the details to the grid. */
  back: string;
  bookmark: string;
  bookmarked: string;
  /** What nothing found says: "Nothing is called “glow”." */
  nothingCalled: (query: string) => string;
  /** The same, of a search inside the open kind and its group: "Nothing here is called “glow”." */
  nothingHere: (query: string) => string;
  /** What nothing there says, with nothing typed: "Nothing here.", or with the group and the options chosen that leave
   *  nothing: "Nothing here with “Soft” and “Film” chosen." */
  nothingWith: (chosen: readonly string[]) => string;
  /** The button under it, which lets all of those go. */
  showAll: string;
  /** Said as a search settles: "10 found". */
  found: (count: number) => string;
  /** The view switch's three radios. */
  views: Readonly<Record<'large' | 'dense' | 'list', string>>;
  /** The view switch's name. */
  view: string;
  /** The rail of kinds. */
  kinds: string;
  /** The chips of the open kind's groups. */
  groups: string;
  /** The button beside those chips, and the list of every group it opens. */
  allGroups: string;
  /** How many there are of something, as a person reads it: "2,839", and short from a hundred thousand, "133k". Every
   *  count of the browser is written by it, the same on a server and in any browser: it asks nothing of the machine. */
  count: (count: number) => string;
  /** That a picture could not be drawn. No part shows it by itself: a card's `failed` brings its own words. */
  notDrawn: string;
  /** RestOptions' foot while nothing is kept: what a mouse does, and what a finger does. */
  restHint: string;
  tapHint: string;
  /** RestOptions' foot once one is kept: "Kept Slope". */
  kept: (name: string) => string;
  undoThis: string;
  /** What a press on a thing that is heard does, and does while it is heard. */
  listen: string;
  stop: string;
  /** BeforeAfter: the words beside its line, the name of the line, and where it stands: "50% before". */
  before: string;
  after: string;
  beforeAfter: string;
  shareBefore: (percent: number) => string;
  /** The mark of a thing new this month. */
  isNew: string;
  /** RestOptions under a finger, once one option is shown. */
  tapAgainToKeep: string;
  /** Not read by any part: words for sort orders, by ids of your own. */
  sorts: Readonly<Record<string, string>>;
  /** ⌘ ↵: more like it. */
  moreLikeIt: string;
  /** Added with the parts: a card's and a tile's lines. */
  open: string;
  rename: string;
  /** The last line of the menu of one's own thing. Where you ask first: "Delete…". */
  delete: string;
  keep: string;
  /** A RestOptions option's checks, after its name: "Checked: contrast · fit". */
  checked: (checks: string) => string;
  /** The keys in the browser's foot. */
  keysAdd: string;
  keysDetails: string;
  keysClose: string;
};

export const LOOKING_MESSAGES: LookingMessages = {
  library: 'Library',
  search: (kind) => `Search ${kind.toLowerCase()}`,
  clear: 'Clear the search',
  close: 'Close',
  add: 'Add',
  addKeepOpen: 'Add and keep open',
  added: (name) => `${name} added`,
  details: 'Details',
  back: 'Back',
  bookmark: 'Bookmark',
  bookmarked: 'Bookmarked',
  nothingCalled: (query) => `Nothing is called “${query}”.`,
  nothingHere: (query) => `Nothing here is called “${query}”.`,
  nothingWith: (chosen) => {
    const names = chosen.map((name) => `“${name}”`);
    const last = names.pop();
    return last === undefined ? 'Nothing here.' : `Nothing here with ${names.length ? `${names.join(', ')} and ` : ''}${last} chosen.`;
  },
  showAll: 'Show all',
  found: (count) => (count === 1 ? '1 found' : `${count} found`),
  views: { large: 'Large', dense: 'Dense', list: 'A list' },
  view: 'View',
  kinds: 'Kinds',
  groups: 'Groups',
  allGroups: 'All groups',
  // Cut, never rounded up: it does not say there are more than there are.
  count: (count) => (count < 1e5 ? `${Math.trunc(count)}`.replace(/\B(?=(\d{3})+$)/g, ',') : count < 1e6 ? `${Math.floor(count / 1e3)}k` : `${Math.floor(count / 1e5) / 10}M`),
  notDrawn: 'Not drawn on this device',
  restHint: 'Rest on one to see it. Press to keep it.',
  tapHint: 'Tap one to see it. Tap it again to keep it.',
  kept: (name) => `Kept ${name}`,
  undoThis: 'Undo this',
  listen: 'Listen',
  stop: 'Stop',
  before: 'Before',
  after: 'After',
  beforeAfter: 'Before and after',
  shareBefore: (percent) => `${percent}% before`,
  isNew: 'New',
  tapAgainToKeep: 'Tap again to keep',
  sorts: {},
  moreLikeIt: 'More like it',
  open: 'Open',
  rename: 'Rename',
  delete: 'Delete',
  keep: 'Keep',
  checked: (checks) => `Checked: ${checks}`,
  keysAdd: 'Add',
  keysDetails: 'Details',
  keysClose: 'Close',
};

/** The words of choosing by looking in force where a part is drawn: POP UI's, with the consumer's `looking` over them. */
export function useLookingMessages(): LookingMessages {
  const given = useMessages().looking;
  return useMemo(() => (given ? { ...LOOKING_MESSAGES, ...given } : LOOKING_MESSAGES), [given]);
}
