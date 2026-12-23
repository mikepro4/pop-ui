// What the library browser shows, worked out with no DOM and no React: the search in memory, the sections of a grid, its
// rows at each section's own columns, and where an arrow goes over them. Written for long lists (a hundred thousand
// items): one pass over the items for the sections, the words of an item folded once, and a walk that reads the rows
// round the tile in hand and no others.
import type { ReactElement, ReactNode } from 'react';
import type { IconComponent } from '../icons/icon.ts';
import { foldWords } from './fold-words.ts';

/** One of a kind's groups, or one option of a filter: a chip of the lines under the search. */
export type LibraryKindGroup = {
  id: string;
  label: string;
  /** The heading it stands under, in words ("Labels"): written before the first of those that share it, in the line of
   *  chips and in the list of every one. Give them one after another. */
  under?: string;
  /** How many things it holds. */
  count?: number;
  icon?: IconComponent | ReactElement;
};

export type LibraryKind = {
  id: string;
  label: string;
  icon?: IconComponent | ReactElement;
  count?: number;
  /** One of the seven kind hues, for its icon tile when open. */
  hue?: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  about?: string;
  /** Its groups, as chips in one line under the search, one of them chosen (`group`, `onGroup`). An "All" is a group of
   *  yours like any other. The items of the group chosen are yours to give. */
  groups?: readonly LibraryKindGroup[];
  /** What cuts any of its groups another way, a row each under the groups (`filterBy`, `onFilterBy`): the items that pass
   *  are yours to give. Drawn in the window and in a finger's sheet; in the popover they are yours to draw, in `foot`. */
  filters?: readonly LibraryFilter[];
  /** Its things are heard before they are added: a press on one plays it, and a second stops it (`onPlay`, `playing`). Each
   *  has an Add of its own at the end of its name, in every view and under a finger. */
  plays?: boolean;
};

/** One row of filters: its name, "Made of", then its options, one of them chosen, the first to begin with (an "Anything"
 *  is an option of yours like any other). */
export type LibraryFilter = { id: string; label: string; options: readonly LibraryKindGroup[] };

/** A kind's own controls: how its things are played, or what one is made with, before it is added. */
export type LibraryControls = {
  /** What they are together: said to a reader, and written on the button that opens those the line has no room for ("How
   *  it plays"). */
  label: string;
  /** Up to five, the one that is asked most first. */
  items: readonly LibraryControl[];
};
export type LibraryControl = {
  id: string;
  /** Its name ("How strong"), written beside it where that button opens it. */
  label: string;
  /** A part with a value that you keep: a `Select`, a `Segmented`, a `Value`. */
  control: ReactNode;
};

/** Which option of a filter is chosen: the one said, or its first. */
export const chosenOf = (filter: LibraryFilter, by: Readonly<Record<string, string>>): string | null => by[filter.id] ?? filter.options[0]?.id ?? null;

export type LibraryItem = {
  id: string;
  kind: string;
  name: string;
  /** One line under its name in the grid; the search reads it too. */
  about?: string;
  /** All that is said of it, in its details; left out, `about` is said there. */
  text?: string;
  group?: string;
  facts?: string;
  isNew?: boolean;
  /** Its press opens something (a kind, a chooser) and adds nothing: its words say Open, and nothing is shown or said
   *  as added. */
  opens?: boolean;
  /** Still coming, or not to be added yet: true, or why in words. Drawn as loading, and not pressed. */
  coming?: boolean | string;
  /** A person's own, brought or made by them: it can be given another name (`onRename`) and deleted (`onDelete`). */
  own?: boolean;
};

export type LibraryView = 'large' | 'dense' | 'list';

/** A group of what is shown: its head over its items. */
export type LibraryGroup = {
  id: string;
  label: string;
  /** The heading it stands under, in words: written once, over the first of those that share it and hold anything. Give
   *  them one after another. */
  under?: string;
  about?: string;
  /** Drawn so whatever the view: `dense` cards, or `compact` ones (a small picture over its name: a row of starts). */
  view?: 'dense' | 'compact';
};

/** Where a thing stands: its id, and the kind and the group whose chips are to be chosen to see it. */
export type LibraryPlace = { id: string; kind?: string; group?: string };

/** How a section's cards are drawn: a view, a compact group's, or the popover's own small cards. */
export type Shape = LibraryView | 'compact' | 'small';

/** The columns of a grid `width` px wide for cards at least `least` px wide, `gap` apart, never more than `most`. */
export function columnsFor(width: number, least: number, gap: number, most: number): number {
  if (!(width > 0)) return 1;
  return Math.max(1, Math.min(most, Math.floor((width + gap) / (least + gap))));
}

// ------------------------------------------------------------------------------------------------- the search

/** An item's words folded, once for as long as the item lives: a letter typed reads them again for every item. */
const foldedOf = new WeakMap<LibraryItem, { name: string; about: string | undefined; words: string; start: string }>();
function wordsOf(item: LibraryItem): { words: string; start: string } {
  let had = foldedOf.get(item);
  // An item changed in place is read anew.
  if (!had || had.name !== item.name || had.about !== item.about) {
    const start = foldWords(item.name);
    had = { name: item.name, about: item.about, start, words: item.about ? `${start} ${foldWords(item.about)}` : start };
    foldedOf.set(item, had);
  }
  return had;
}

let lastQuery = '';
let lastWords: readonly string[] = [];

/** The default filter: the name and about hold every word typed, case and accents aside. */
export function byWords(item: LibraryItem, query: string): boolean {
  // Asked of every item with one query: its words are parted once.
  if (query !== lastQuery) {
    lastQuery = query;
    lastWords = foldWords(query).split(/\s+/).filter(Boolean);
  }
  if (!lastWords.length) return true;
  const { words } = wordsOf(item);
  return lastWords.every((word) => words.includes(word));
}

// ----------------------------------------------------------------------------------------------- the sections

export type Section<T> = { id: string; label?: string; under?: string; about?: string; view?: 'dense' | 'compact'; items: T[] };

/** Whether something is written before `one`, or set apart, as it stands under another heading than the one before it. */
export const isOver = (one: { under?: string }, before: { under?: string } | undefined): boolean => (one.under ?? '') !== (before?.under ?? '');

/** Items by a key of theirs, each list in the order given. */
function gather<T>(items: readonly T[], keyOf: (item: T) => string): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const item of items) {
    const key = keyOf(item);
    const list = out.get(key);
    if (list) list.push(item);
    else out.set(key, [item]);
  }
  return out;
}

/**
 * The sections the grid shows: by the consumer's groups, or, while every kind is searched, by kind. What a query finds
 * stands with the best match first in each. `inKind`: the search is inside the open kind, so what it finds keeps the
 * consumer's groups.
 */
export function sectionsOf<T extends LibraryItem>(items: readonly T[], query: string, kinds: readonly LibraryKind[], groups: readonly LibraryGroup[] | undefined, filter: (item: T, query: string) => boolean, inKind = false): Section<T>[] {
  const q = query.trim();
  const start = foldWords(q);
  // Names that begin with what was typed first, each part in the order given.
  const best = (list: T[]): T[] => {
    const begins = q ? list.filter((item) => wordsOf(item).start.startsWith(start)) : [];
    return begins.length && begins.length < list.length ? [...begins, ...list.filter((item) => !wordsOf(item).start.startsWith(start))] : list;
  };
  const found = q ? items.filter((item) => filter(item, q)) : [...items];
  if (q && !inKind) {
    const order = new Map(kinds.map((k, i) => [k.id, i]));
    const label = new Map(kinds.map((k) => [k.id, k.label]));
    return [...gather(found, (item) => item.kind)]
      .sort((a, b) => (order.get(a[0]) ?? 1e9) - (order.get(b[0]) ?? 1e9))
      .map(([kind, list]) => ({ id: `kind:${kind}`, label: label.get(kind) ?? kind, items: best(list) }));
  }
  if (!groups?.length) return [{ id: 'all', items: best(found) }];
  const known = new Set(groups.map((g) => g.id));
  const by = gather(found, (item) => (item.group && known.has(item.group) ? `group:${item.group}` : 'loose'));
  const loose = by.get('loose');
  const out: Section<T>[] = loose ? [{ id: 'loose', items: best(loose) }] : [];
  for (const g of groups) {
    const id = `group:${g.id}`;
    const list = by.get(id);
    if (!list) continue;
    out.push({ id, label: g.label, ...(g.under ? { under: g.under } : {}), ...(g.about ? { about: g.about } : {}), ...(g.view ? { view: g.view } : {}), items: best(list) });
    // A group named twice is shown once.
    by.delete(id);
  }
  return out;
}

// --------------------------------------------------------------------------------------------------- the rows

/** `key` names the row whatever its place; `like` the rows it is likely as tall as, until it is measured itself. `over`: a
 *  heading is written over this head, or headings end here. */
export type Row<T> =
  | { kind: 'head'; key: string; like: string; section: Section<T>; over: boolean }
  | { kind: 'items'; key: string; like: string; items: T[]; index: number; cols: number; shape: Shape };

/** Whether a tile of this shape draws its line of about. */
export const showsAbout = (shape: Shape): boolean => shape !== 'dense' && shape !== 'compact';

/** The grid as rows: a head for each named section, then its items, as many a row as its section has columns. */
export function rowsOf<T extends LibraryItem>(sections: readonly Section<T>[], layout: number | ((section: Section<T>) => { cols: number; shape: Shape })): Row<T>[] {
  const rows: Row<T>[] = [];
  sections.forEach((section, i) => {
    const { cols, shape } = typeof layout === 'number' ? { cols: layout, shape: 'large' as const } : layout(section);
    const over = isOver(section, sections[i - 1]);
    // The first head of all stands right under the lines over the grid: it has less room over it than one between groups.
    if (section.label !== undefined) rows.push({ kind: 'head', key: section.id, like: `${rows.length ? '' : 'first '}${over ? 'over ' : ''}${section.under ? 'under ' : ''}${section.about ? 'head, about' : 'head'}`, section, over });
    for (let n = 0; n < section.items.length; n += cols) {
      const items = section.items.slice(n, n + cols);
      const about = showsAbout(shape) && items.some((item) => item.about || typeof item.coming === 'string');
      rows.push({ kind: 'items', key: `${section.id} ${items[0]!.id}`, like: about ? `${shape}, about` : shape, items, index: rows.length, cols, shape });
    }
  });
  return rows;
}

/** The row an item stands in, or −1. */
export function rowOf<T extends { id: string }>(rows: readonly Row<T>[], id: string): number {
  for (let r = 0; r < rows.length; r += 1) {
    const row = rows[r]!;
    if (row.kind === 'items') for (const item of row.items) if (item.id === id) return r;
  }
  return -1;
}

/** What stands beside an item that is gone: the first after it in the rows it stood in that is still there, else the last
 *  before it; null when none is. */
export function beside<T extends { id: string }>(was: readonly Row<T>[], id: string, now: readonly Row<T>[]): string | null {
  const idsOf = (rows: readonly Row<T>[]): string[] => rows.flatMap((row) => (row.kind === 'items' ? row.items.map((item) => item.id) : []));
  const all = idsOf(was);
  const at = all.indexOf(id);
  if (at < 0) return null;
  const here = new Set(idsOf(now));
  return all.slice(at + 1).find((x) => here.has(x)) ?? all.slice(0, at).findLast((x) => here.has(x)) ?? null;
}

/** The first item of the grid. */
export function firstOf<T>(rows: readonly Row<T>[]): T | undefined {
  // At most a section's head stands before it.
  for (const row of rows) if (row.kind === 'items') return row.items[0];
  return undefined;
}

/**
 * Where an arrow goes from `id` over rows as they are laid out: ← → along the order (the line's direction read), ↑ ↓
 * to the row above or below at the same column, or its last tile when that row is shorter (in a group with other
 * columns, to the tile that stands there); Home and End the ends.
 */
export function walk<T extends { id: string }>(rows: readonly Row<T>[], id: string, key: string, rtl: boolean): string | undefined {
  const line = (from: number, by: 1 | -1): Extract<Row<T>, { kind: 'items' }> | undefined => {
    for (let r = from; r >= 0 && r < rows.length; r += by) {
      const row = rows[r]!;
      if (row.kind === 'items') return row;
    }
    return undefined;
  };
  const first = line(0, 1)?.items[0];
  if (!first) return undefined;
  if (key === 'Home') return first.id;
  if (key === 'End') return line(rows.length - 1, -1)!.items.at(-1)!.id;
  const at = rowOf(rows, id);
  const row = rows[at];
  if (row?.kind !== 'items') return first.id;
  const col = row.items.findIndex((item) => item.id === id);
  const next = rtl ? 'ArrowLeft' : 'ArrowRight';
  const back = rtl ? 'ArrowRight' : 'ArrowLeft';
  if (key === next) return (row.items[col + 1] ?? line(at + 1, 1)?.items[0])?.id ?? id;
  if (key === back) return (row.items[col - 1] ?? line(at - 1, -1)?.items.at(-1))?.id ?? id;
  if (key !== 'ArrowDown' && key !== 'ArrowUp') return undefined;
  const to = key === 'ArrowDown' ? line(at + 1, 1) : line(at - 1, -1);
  if (!to) return id;
  const under = to.cols === row.cols ? col : Math.floor(((col + 0.5) / row.cols) * to.cols);
  return to.items[Math.min(under, to.items.length - 1)]!.id;
}
