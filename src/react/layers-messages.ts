'use client';
// The words of the layers tree, its rows and its folded rail: kept in a module of their own, read only by those parts,
// so a page without them pays nothing for them. A consumer replaces any of them through MessagesProvider's `layers`.
import { useMemo } from 'react';
import { useMessages } from './messages-provider.ts';

export type LayersMessages = {
  /** The tree's name, when it is given no label. */
  layers: string;
  /** The find field's name and the find button. */
  find: string;
  found: (count: number) => string;
  noneFound: (query: string) => string;
  selectFound: string;
  rename: string;
  move: string;
  hide: string;
  show: string;
  lock: string;
  unlock: string;
  solo: string;
  nothingSelected: string;
  /** Several chosen: "3 chosen · all text". `kinds` is allKind(…) or kindsCount(…). */
  selectedCount: (count: number, kinds: string) => string;
  openToSelection: string;
  foldAll: string;
  openAll: string;
  /** A row's kind as a reader hears it after the name: "Title, text layer". */
  kindLayer: (kind: string) => string;
  /** Said after a move: "Title moved to Group 2, 3 of 5". */
  movedTo: (name: string, group: string, place: number, of: number) => string;
  /** Said when the keys walk a layer into a group, or out of one: "Title moved into Group 2, 1 of 4". The place is its
   *  new one, among the layers it now stands with. */
  movedInto: (name: string, group: string, place: number, of: number) => string;
  movedOutOf: (name: string, group: string, place: number, of: number) => string;
  couldNotDraw: (reason: string) => string;
  /** LayersRail's words. */
  rail: string;
  openLayers: string;
  groupOf: (count: number) => string;
  hideNamed: (name: string) => string;
  lockNamed: (name: string) => string;
  /** The marks as a reader hears them, in the row's description. */
  marks: Readonly<Record<'keyed' | 'moves' | 'loading' | 'hidden' | 'locked' | 'failed', string>>;
  /** In the row's description, for a layer that is not hidden (or locked) itself, in a group that is. */
  hiddenByGroup: string;
  lockedByGroup: string;
  addLayer: string;
  /** The eye and the lock of a hidden or locked layer: "Show Title", "Unlock Title". */
  showNamed: (name: string) => string;
  unlockNamed: (name: string) => string;
  /** A layer at the top of the tree, as movedTo names its group. */
  topLevel: string;
  /** "all text": every chosen layer of one kind. */
  allKind: (kind: string) => string;
  /** "2 kinds". */
  kindsCount: (count: number) => string;
  /** The path of the selection in the foot. */
  path: string;
  /** The find's kind chips. */
  kinds: string;
  /** The menu's line for the consumer's delete. */
  delete: string;
  /** A layer still loading, by its share; and one waiting in line. */
  loadingShare: (share: number) => string;
  waiting: string;
  /** Choosing several by a finger: the bar's name, said as it begins; its button; and what is said once it is over. */
  choosing: string;
  done: string;
  choosingOver: string;
  /** A name repeated among its neighbours: "#2". */
  ordinal: (place: number) => string;
};

const lower = (word: string): string => word.toLowerCase();

export const LAYERS_MESSAGES: LayersMessages = {
  layers: 'Layers',
  find: 'Find a layer',
  found: (count) => `${count} found`,
  noneFound: (query) => `No layer is called “${query}”`,
  selectFound: 'Select all found',
  rename: 'Rename',
  move: 'Move',
  hide: 'Hide',
  show: 'Show',
  lock: 'Lock',
  unlock: 'Unlock',
  solo: 'Solo',
  nothingSelected: 'Nothing chosen',
  selectedCount: (count, kinds) => `${count} chosen · ${kinds}`,
  openToSelection: 'Open to the selection',
  foldAll: 'Fold every group',
  openAll: 'Open every group',
  kindLayer: (kind) => `${lower(kind)} layer`,
  movedTo: (name, group, place, of) => `${name} moved to ${group}, ${place} of ${of}`,
  movedInto: (name, group, place, of) => `${name} moved into ${group}, ${place} of ${of}`,
  movedOutOf: (name, group, place, of) => `${name} moved out of ${group}, ${place} of ${of}`,
  couldNotDraw: (reason) => `could not be drawn: ${reason}`,
  rail: 'Layers, folded',
  openLayers: 'Open the layers',
  groupOf: (count) => `group of ${count} ${count === 1 ? 'layer' : 'layers'}`,
  hideNamed: (name) => `Hide ${name}`,
  lockNamed: (name) => `Lock ${name}`,
  marks: { keyed: 'keyed', moves: 'moves', loading: 'loading', hidden: 'hidden', locked: 'locked', failed: 'could not be drawn' },
  hiddenByGroup: 'hidden by its group',
  lockedByGroup: 'locked by its group',
  addLayer: 'Add',
  showNamed: (name) => `Show ${name}`,
  unlockNamed: (name) => `Unlock ${name}`,
  topLevel: 'the top',
  allKind: (kind) => `all ${lower(kind)}`,
  kindsCount: (count) => `${count} kinds`,
  path: 'Where the selection is',
  kinds: 'Kinds',
  delete: 'Delete',
  loadingShare: (share) => `loading, ${Math.round(share * 100)}%`,
  waiting: 'waiting',
  choosing: 'Choosing layers',
  done: 'Done',
  choosingOver: 'Done choosing',
  ordinal: (place) => `#${place}`,
};

/** The layers' words in force where a part is drawn: POP UI's, with the consumer's `layers` over them. */
export function useLayersMessages(): LayersMessages {
  const given = useMessages().layers;
  return useMemo(() => (given ? { ...LAYERS_MESSAGES, ...given, marks: { ...LAYERS_MESSAGES.marks, ...given.marks } } : LAYERS_MESSAGES), [given]);
}
