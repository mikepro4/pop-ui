'use client';
// The whole window as a place to browse what can be added: kinds on a rail with their counts, a search across
// everything, a switch of view, cards wide enough that no name is cut, details on Space with the thing large, a press to
// add. Everything shown is the consumer's (kinds, items, groups, pictures, details, the foot); the browser lays them
// out, filters by name unless told otherwise, and handles keys, focus and the budget of live pictures.
//
// Open, it is a modal layer over the whole window: focus moves to the search and is held, the page under it is inert,
// Esc closes the details, then clears the search, then closes the browser, one at a time, and closing gives focus back
// to what opened it. The grid's columns are worked out from the room the grid has (never the window) and the arrows
// walk the rows as laid out; a long list draws only the rows near the view. Under the touch scope it is a full Sheet:
// the kinds a row of chips, cards two a row, a tap shows the details and Add is pressed there. As a popover
// (`form="popover"`), the same browser is a small surface for picking one thing beside what opened it.
import {
  createElement,
  Fragment,
  isValidElement,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactElement,
  type ReactNode,
} from 'react';
import { createPortal, flushSync } from 'react-dom';
import { BookmarkFilledIcon, BookmarkIcon, CheckIcon, ChevronLeftIcon, CloseIcon, GridDenseIcon, GridIcon, ListIcon, SearchIcon } from '../icons/icons.ts';
import type { IconComponent } from '../icons/icon.ts';
import { announce } from './announce.ts';
import { Button } from './button.ts';
import { useTouchScope } from './density.ts';
import { followScope, isRtl } from './float.ts';
import { focusables, focusIsIn, rememberOpener, returnFocus, type Opener } from './focus.ts';
import { IconButton } from './icon-button.ts';
import { KeyTiles, Tooltip } from './tooltip.ts';
import { useLayer } from './layers.ts';
import { offsetsOf, useRowWindow } from './library-window.ts';
import { LiveLimit, useLive, type PictureState } from './live-limit.ts';
import { useLookingMessages, type LookingMessages } from './looking-messages.ts';
import type { MenuEntry } from './menu-lines.ts';
import { isMenuKey, placeAt, useOwnMenu } from './part-menu.ts';
import { ownEvents, useBrowserLayoutEffect, type Anchor } from './parts.ts';
import { Popover } from './popover.ts';
import { Sheet, SheetSteerContext, type SheetSteer } from './sheet.ts';

export type LibraryKind = {
  id: string;
  label: string;
  icon?: IconComponent | ReactElement;
  count?: number;
  /** One of the seven kind hues, for its icon tile when open. */
  hue?: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  about?: string;
};

export type LibraryItem = { id: string; kind: string; name: string; about?: string; group?: string; facts?: string; isNew?: boolean };
export type LibraryView = 'large' | 'dense' | 'list';

export type LibraryBrowserProps<T extends LibraryItem> = {
  open: boolean;
  onOpenChange(open: boolean): void;
  kinds: readonly LibraryKind[];
  kind: string;
  onKind(kind: string): void;
  /** The items of the kind open, or every kind's while searching. */
  items: readonly T[];
  /** Groups of the kind open, in order; an item's group names one. */
  groups?: readonly { id: string; label: string; about?: string }[];
  query?: string;
  defaultQuery?: string;
  onQuery?(query: string): void;
  /** Default: the name and about contain every word typed, case and accents aside. A consumer with its own index passes () => true and filtered items. */
  filter?(item: T, query: string): boolean;
  view?: LibraryView;
  defaultView?: LibraryView;
  onView?(view: LibraryView): void;
  renderPicture(item: T, state: PictureState & { large: boolean }): ReactNode;
  renderDetails?(item: T): ReactNode;
  /** A press or ↵: add it. ⇧ ↵ adds and keeps the browser open. */
  onAdd(item: T, keepOpen: boolean): void;
  /** ⌘ ↵: ask for more like it, where the consumer can. */
  onLike?(item: T): void;
  bookmarks?: ReadonlySet<string>;
  onBookmark?(id: string, on: boolean): void;
  menu?(item: T): readonly MenuEntry[] | false;
  /** The foot's start: where an added thing goes. */
  foot?: ReactNode;
  /** What nothing found shows. */
  empty?(query: string): ReactNode;
  loading?: boolean;
  /** Live pictures at once. Default 3. */
  liveMost?: number;
  label?: string;
  placeholder?: string;
  /** The whole window (default), or a popover beside `anchor` for picking one thing. */
  form?: 'window' | 'popover';
  /** Where the popover form stands. */
  anchor?: Anchor;
};

// ------------------------------------------------------------------------------------------- the grid's rule

/** The least width of a card, the most cards a row, and the room between them, by view (and the popover's own): the
 *  defaults of --pu-librarybrowser-card, -card-dense, -row, -most, -most-dense and -gap, which the grid reads. */
type GridRule = { card: Record<'large' | 'dense' | 'list' | 'small', number>; most: Record<'large' | 'dense' | 'list' | 'small', number>; gap: Record<'large' | 'dense' | 'list' | 'small', number> };
const RULE: GridRule = {
  card: { large: 248, dense: 184, list: 420, small: 136 },
  most: { large: 6, dense: 8, list: 2, small: 3 },
  gap: { large: 12, dense: 8, list: 12, small: 8 },
};

/** The grid's rule as the stylesheet sets it where the browser stands (a token set by the consumer wins). */
function ruleAt(element: Element): GridRule {
  const style = element.ownerDocument.defaultView?.getComputedStyle?.(element);
  const read = (name: string, fallback: number): number => {
    const n = parseFloat(style?.getPropertyValue(name) ?? '');
    return Number.isFinite(n) && n > 0 ? n : fallback;
  };
  const gap = read('--pu-librarybrowser-gap', RULE.gap.large);
  return {
    card: { large: read('--pu-librarybrowser-card', RULE.card.large), dense: read('--pu-librarybrowser-card-dense', RULE.card.dense), list: read('--pu-librarybrowser-row', RULE.card.list), small: RULE.card.small },
    most: { large: read('--pu-librarybrowser-most', RULE.most.large), dense: read('--pu-librarybrowser-most-dense', RULE.most.dense), list: RULE.most.list, small: RULE.most.small },
    gap: { large: gap, dense: RULE.gap.dense, list: gap, small: RULE.gap.small },
  };
}
/** Rows drawn either side of the view: within this many px of it (where a picture is near). */
const MARGIN = 240;
/** Up to this many rows every row is drawn. */
const ALL_ROWS = 40;
/** How long an added tile shows its tick. */
const ADDED_MS = 1000;
/** A scroll is over this long after its last frame: the grid takes the pointer again. */
const SCROLL_REST_MS = 120;
/** A search is said once typing rests this long. */
const SAY_MS = 500;

/** The columns of a grid `width` px wide for cards at least `least` px wide, `gap` apart, never more than `most`. */
export function columnsFor(width: number, least: number, gap: number, most: number): number {
  if (!(width > 0)) return 1;
  return Math.max(1, Math.min(most, Math.floor((width + gap) / (least + gap))));
}

/** Folds case and accents away, for a search that reads "Écru" as "ecru". */
export function folded(text: string): string {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}

/** The default filter: the name and about hold every word typed, case and accents aside. */
export function byWords(item: LibraryItem, query: string): boolean {
  const words = folded(query).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const text = folded(`${item.name} ${item.about ?? ''}`);
  return words.every((word) => text.includes(word));
}

type Section<T> = { id: string; label?: string; about?: string; items: T[] };
type Row<T> = { kind: 'head'; section: Section<T> } | { kind: 'items'; items: T[]; index: number };

/** The sections the grid shows: by kind while searching (the best match first), else by the consumer's groups. */
export function sectionsOf<T extends LibraryItem>(items: readonly T[], query: string, kinds: readonly LibraryKind[], groups: readonly { id: string; label: string; about?: string }[] | undefined, filter: (item: T, query: string) => boolean): Section<T>[] {
  const q = query.trim();
  if (q) {
    const found = items.filter((item) => filter(item, q));
    const start = folded(q);
    const best = (item: T): number => (folded(item.name).startsWith(start) ? 0 : 1);
    const order = new Map(kinds.map((k, i) => [k.id, i]));
    const byKind = new Map<string, T[]>();
    for (const item of found) {
      const list = byKind.get(item.kind) ?? [];
      list.push(item);
      byKind.set(item.kind, list);
    }
    return [...byKind.entries()]
      .sort((a, b) => (order.get(a[0]) ?? 1e9) - (order.get(b[0]) ?? 1e9))
      .map(([kind, list]) => ({ id: `kind:${kind}`, label: kinds.find((k) => k.id === kind)?.label ?? kind, items: list.map((item, i) => [item, i] as const).sort((a, b) => best(a[0]) - best(b[0]) || a[1] - b[1]).map(([item]) => item) }));
  }
  if (!groups?.length) return [{ id: 'all', items: [...items] }];
  const known = new Set(groups.map((g) => g.id));
  const out: Section<T>[] = [];
  const loose = items.filter((item) => !item.group || !known.has(item.group));
  if (loose.length) out.push({ id: 'loose', items: loose });
  for (const g of groups) {
    const list = items.filter((item) => item.group === g.id);
    if (list.length) out.push({ id: `group:${g.id}`, label: g.label, ...(g.about ? { about: g.about } : {}), items: list });
  }
  return out;
}

/** The grid as rows: a head for each named section, then its items `cols` a row. */
export function rowsOf<T>(sections: readonly Section<T>[], cols: number): Row<T>[] {
  const rows: Row<T>[] = [];
  for (const section of sections) {
    if (section.label !== undefined) rows.push({ kind: 'head', section });
    for (let i = 0; i < section.items.length; i += cols) rows.push({ kind: 'items', items: section.items.slice(i, i + cols), index: rows.length });
  }
  return rows;
}

/**
 * Where an arrow goes from `id` over rows as they are laid out: ← → along the order (the line's direction read), ↑ ↓
 * to the row above or below at the same column, or its last tile when that row is shorter; Home and End the ends.
 */
export function walk<T extends { id: string }>(rows: readonly Row<T>[], id: string, key: string, rtl: boolean): string | undefined {
  const lines = rows.filter((r): r is Extract<Row<T>, { kind: 'items' }> => r.kind === 'items').map((r) => r.items);
  const flat = lines.flat();
  if (!flat.length) return undefined;
  if (key === 'Home') return flat[0]!.id;
  if (key === 'End') return flat[flat.length - 1]!.id;
  const line = lines.findIndex((l) => l.some((item) => item.id === id));
  if (line < 0) return flat[0]!.id;
  const col = lines[line]!.findIndex((item) => item.id === id);
  const at = flat.findIndex((item) => item.id === id);
  const next = rtl ? 'ArrowLeft' : 'ArrowRight';
  const back = rtl ? 'ArrowRight' : 'ArrowLeft';
  if (key === next) return flat[Math.min(flat.length - 1, at + 1)]!.id;
  if (key === back) return flat[Math.max(0, at - 1)]!.id;
  const to = key === 'ArrowDown' ? lines[line + 1] : key === 'ArrowUp' ? lines[line - 1] : undefined;
  if (!to) return key === 'ArrowDown' || key === 'ArrowUp' ? id : undefined;
  return to[Math.min(col, to.length - 1)]!.id;
}

// ------------------------------------------------------------------------------------------------ the browser

const noSubscribe = (): (() => void) => () => {};
const onClient = (): boolean => true;
const onServer = (): boolean => false;

const isTyping = (target: EventTarget | null): boolean => target instanceof Element && Boolean(target.closest('input, textarea, [contenteditable]'));

function drawKindIcon(icon: LibraryKind['icon']): ReactNode {
  if (!icon) return null;
  return isValidElement(icon) ? icon : createElement(icon as IconComponent, { size: 'sm' });
}

/** The browser over the whole window, or a popover for picking one thing. */
export function LibraryBrowser<T extends LibraryItem>(props: LibraryBrowserProps<T>): JSX.Element {
  const { open, form = 'window' } = props;
  const words = useLookingMessages();
  const client = useSyncExternalStore(noSubscribe, onClient, onServer);
  const home = useRef<HTMLSpanElement | null>(null);
  const touch = useTouchScope(() => home.current);
  const name = props.label ?? words.library;
  const close = (): void => props.onOpenChange(false);
  // The popover form gives focus to the search once it stands where it opens (it is hidden until then).
  const fieldRef = useRef<HTMLInputElement | null>(null);
  // Under a finger the system's Back closes the details first (the sheet keeps its step of history for the next one).
  const backRef = useRef<() => boolean>(() => false);
  const steer = useMemo<SheetSteer>(() => ({ back: () => backRef.current() }), []);
  // Under a finger the sheet's resting height is the browser's to keep (full as it opens; half when dragged there).
  const [detent, setDetent] = useState<'half' | 'full'>('full');
  // The details under a finger take the whole sheet, so their Add is in reach without a scroll; coming back from them,
  // the sheet goes back to the height it had (null: the details are not open, or they opened at full).
  const [beforeDetails, setBeforeDetails] = useState<'half' | null>(null);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    setBeforeDetails(null);
    if (open) setDetent('full');
  }
  const onDetails = (shown: boolean): void => {
    if (shown) {
      if (detent === 'half') {
        setBeforeDetails('half');
        setDetent('full');
      }
    } else if (beforeDetails) {
      setDetent(beforeDetails);
      setBeforeDetails(null);
    }
  };

  if (form === 'popover') {
    return createElement(
      Fragment,
      null,
      createElement('span', { ref: home, hidden: true, 'data-pu-library-home': '' }),
      createElement(Popover, {
        label: name,
        open,
        onOpenChange: (next: boolean) => props.onOpenChange(next),
        ...(props.anchor ? { anchor: props.anchor } : {}),
        modal: true,
        initialFocus: fieldRef,
        sheet: { detents: ['half', 'full'], defaultDetent: 'full' },
        children: open ? createElement(Browse<T>, { props, words, touch, form: 'popover', close, fieldRef }) : null,
      }),
    );
  }

  if (touch) {
    return createElement(
      Fragment,
      null,
      createElement('span', { ref: home, hidden: true, 'data-pu-library-home': '' }),
      createElement(SheetSteerContext.Provider, { value: steer }, createElement(Sheet, {
        detent: open ? detent : 'closed',
        onDetent: (next) => {
          if (next === 'closed') close();
          else if (next === 'half' || next === 'full') setDetent(next);
        },
        detents: ['half', 'full'],
        closable: true,
        modal: true,
        title: name,
        label: name,
        done: false,
        className: 'pu-librarybrowser-sheet',
        children: open ? createElement(Browse<T>, { props, words, touch: true, form: 'window', close, backRef, onDetails }) : null,
      })),
    );
  }

  return createElement(
    Fragment,
    null,
    createElement('span', { ref: home, hidden: true, 'data-pu-library-home': '' }),
    open && client ? createElement(Over<T>, { props, words, home, close, name }) : null,
  );
}

type OverProps<T extends LibraryItem> = {
  props: LibraryBrowserProps<T>;
  words: LookingMessages;
  home: { current: HTMLSpanElement | null };
  close(): void;
  name: string;
};

/** The window form: a dimmed, blurred page, and the sheet 20 px from the top and bottom and 24 from the sides. */
function Over<T extends LibraryItem>(o: OverProps<T>): JSX.Element {
  const layer = useRef<HTMLDivElement | null>(null);
  const sheet = useRef<HTMLDivElement | null>(null);
  // What had focus as it opens, read as it first renders (before the search takes focus), to give it back.
  const [opener] = useState<Opener>(() => {
    const had = typeof document === 'undefined' ? null : (o.home.current?.ownerDocument ?? document).activeElement;
    return rememberOpener(had instanceof HTMLElement && had !== had.ownerDocument.body ? had : null);
  });
  const escapeRef = useRef<() => boolean>(() => false);
  useLayer(true, {
    modal: true,
    holds: (node) => Boolean(sheet.current?.contains(node)),
    surface: () => sheet.current,
    stack: () => layer.current,
    escape: () => {
      if (!escapeRef.current()) o.close();
    },
    outside: () => o.close(),
  });
  // It takes the scope of where it stands (and keeps it while open).
  useBrowserLayoutEffect(() => {
    const el = layer.current;
    if (!el) return;
    return followScope(() => o.home.current, el);
  }, []);
  useEffect(() => {
    const el = layer.current;
    if (!el) return;
    const doc = el.ownerDocument;
    return () => {
      if (focusIsIn(doc, el)) returnFocus(doc, opener);
    };
  }, []);
  // ⇥ is held inside, as in every modal layer: past the last stop to the first, before the first to the last.
  const holdTab = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    const el = sheet.current;
    if (event.key !== 'Tab' || !el) return;
    const list = focusables(el);
    const first = list[0];
    const last = list[list.length - 1];
    const at = el.ownerDocument.activeElement;
    if (!first || !last) {
      event.preventDefault();
      return;
    }
    if (!event.shiftKey && (at === last || at === el || !el.contains(at))) {
      event.preventDefault();
      first.focus();
    } else if (event.shiftKey && (at === first || at === el || !el.contains(at))) {
      event.preventDefault();
      last.focus();
    }
  };
  const body = createElement(
    'div',
    { ref: layer, className: 'pu-librarybrowser', 'data-form': 'window' },
    createElement('div', { className: 'pu-librarybrowser__dim', 'aria-hidden': true }),
    createElement(
      'div',
      { className: 'pu-librarybrowser__room' },
      createElement(
        'div',
        { ref: sheet, className: 'pu-librarybrowser__sheet', role: 'dialog', 'aria-modal': true, 'aria-label': o.name, tabIndex: -1, onKeyDown: holdTab },
        createElement(Browse<T>, { props: o.props, words: o.words, touch: false, form: 'window', close: o.close, escapeRef }),
      ),
    ),
  );
  return createPortal(body, o.home.current?.ownerDocument.body ?? document.body) as unknown as JSX.Element;
}

type BrowseProps<T extends LibraryItem> = {
  props: LibraryBrowserProps<T>;
  words: LookingMessages;
  touch: boolean;
  form: 'window' | 'popover';
  close(): void;
  /** The window form's Esc: true when the browser used it (details closed, search cleared). */
  escapeRef?: { current: () => boolean };
  /** The search field, for a form that gives it focus itself (the popover). */
  fieldRef?: { current: HTMLInputElement | null };
  /** The sheet's system Back: true when the browser used it (the details closed). */
  backRef?: { current: () => boolean };
  /** The details opened or closed (the sheet's form gives them its whole height). */
  onDetails?(shown: boolean): void;
};

/** What every form holds: the kinds, the search, the view switch, the grid or the details, the foot. */
function Browse<T extends LibraryItem>(b: BrowseProps<T>): JSX.Element {
  const { props, words, touch, form } = b;
  const { kinds, kind, items, groups, renderPicture, bookmarks, onBookmark, loading = false, liveMost = 3 } = props;
  const id = useId();
  const ownField = useRef<HTMLInputElement | null>(null);
  const field = b.fieldRef ?? ownField;
  const [scroller, setScroller] = useState<HTMLDivElement | null>(null);
  const grid = useRef<HTMLDivElement | null>(null);
  const detailsEl = useRef<HTMLDivElement | null>(null);
  const [ownQuery, setOwnQuery] = useState(props.defaultQuery ?? '');
  const query = props.query ?? ownQuery;
  const [ownView, setOwnView] = useState<LibraryView>(props.defaultView ?? 'large');
  const view = props.view ?? ownView;
  const [details, setDetails] = useState<{ id: string; scroll: number } | null>(null);
  const [active, setActive] = useState<string | null>(null);
  const [added, setAdded] = useState<string | null>(null);
  const [width, setWidth] = useState(0);
  const [rule, setRule] = useState<GridRule>(RULE);
  const [heights, setHeights] = useState({ head: 44, items: 0 });
  const bodyEl = useRef<HTMLDivElement | null>(null);
  const latest = useRef({ ...b, details: null as { id: string; scroll: number } | null });
  latest.current = { ...b, details };

  const setQuery = (next: string): void => {
    if (props.query === undefined) setOwnQuery(next);
    props.onQuery?.(next);
  };
  const setView = (next: LibraryView): void => {
    if (props.view === undefined) setOwnView(next);
    props.onView?.(next);
  };

  // While the grid scrolls (and 120 ms after) it is marked, at a desk: what passes under a resting pointer is not
  // hovered, drawn again or made live on every frame of the scroll. A press, a right click and a hold still land.
  // Written outside React.
  useEffect(() => {
    const el = scroller;
    if (!el || touch) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const scrolled = (): void => {
      if (!el.hasAttribute('data-scrolling')) el.setAttribute('data-scrolling', '');
      clearTimeout(timer);
      timer = setTimeout(() => el.removeAttribute('data-scrolling'), SCROLL_REST_MS);
    };
    el.addEventListener('scroll', scrolled, { passive: true });
    return () => {
      clearTimeout(timer);
      el.removeEventListener('scroll', scrolled);
      el.removeAttribute('data-scrolling');
    };
  }, [scroller, touch]);

  // The grid's own width, watched: the columns are its, never the window's.
  useBrowserLayoutEffect(() => {
    const el = scroller;
    if (!el) return;
    const read = (): void => {
      setWidth(el.clientWidth);
      const next = ruleAt(el);
      setRule((now) => (JSON.stringify(now) === JSON.stringify(next) ? now : next));
    };
    read();
    const Observer = el.ownerDocument.defaultView?.ResizeObserver;
    const sizes = Observer ? new Observer(read) : null;
    sizes?.observe(el);
    return () => sizes?.disconnect();
  }, [scroller]);

  const filter = props.filter ?? byWords;
  const sections = useMemo(() => sectionsOf(items, query, kinds, groups, filter), [items, query, kinds, groups, filter]);
  const shape: keyof GridRule['card'] = form === 'popover' ? 'small' : view;
  const pad = 16;
  const cols = touch ? (view === 'list' ? 1 : 2) : columnsFor(width - 2 * pad, rule.card[shape], rule.gap[shape], rule.most[shape]);
  const rows = useMemo(() => rowsOf(sections, cols), [sections, cols]);
  const flat = useMemo(() => sections.flatMap((s) => s.items), [sections]);
  const count = flat.length;
  const kindLabel = (k: string): string => kinds.find((x) => x.id === k)?.label ?? k;
  const open = details ? flat.find((item) => item.id === details.id) ?? items.find((item) => item.id === details.id) : undefined;

  // Each kind of row's height, as laid out: a guess until one of each is drawn and measured.
  const tileGuess = width > 0 ? ((width - 2 * pad - (cols - 1) * rule.gap[shape]) / cols - 8) / 1.6 + 8 + 46 + rule.gap[shape] : 220;
  const itemsHeight = heights.items || tileGuess;
  const offsets = useMemo(() => offsetsOf(rows.map((r) => (r.kind === 'head' ? heights.head : itemsHeight))), [rows, heights.head, itemsHeight]);
  const range = useRowWindow(scroller, offsets, MARGIN, ALL_ROWS);
  useBrowserLayoutEffect(() => {
    const el = grid.current;
    if (!el) return;
    const head = el.querySelector<HTMLElement>('[data-row="head"]')?.offsetHeight;
    const line = el.querySelector<HTMLElement>('[data-row="items"]')?.offsetHeight;
    setHeights((now) => {
      const next = { head: head || now.head, items: line || now.items };
      return next.head === now.head && next.items === now.items ? now : next;
    });
  });

  // The tile in hand: the one with focus, kept drawn wherever the grid scrolls.
  const current = active && flat.some((item) => item.id === active) ? active : (flat[0]?.id ?? null);
  const rowOf = (itemId: string): number => rows.findIndex((r) => r.kind === 'items' && r.items.some((item) => item.id === itemId));
  const drawn = new Set<number>();
  for (let r = Math.max(0, range.first); r <= Math.min(rows.length - 1, range.last); r += 1) drawn.add(r);
  if (current) {
    const r = rowOf(current);
    if (r >= 0) drawn.add(r);
  }

  // A tile moved to by the keys: brought into view, then given focus once drawn.
  const reveal = (itemId: string): void => {
    const r = rowOf(itemId);
    const el = scroller;
    if (r < 0 || !el) return;
    const top = offsets[r]!;
    const bottom = offsets[r + 1]!;
    if (top < el.scrollTop) el.scrollTop = top;
    else if (bottom > el.scrollTop + el.clientHeight) el.scrollTop = bottom - el.clientHeight;
  };
  const focusItem = (itemId: string): void => {
    const el = Array.from(grid.current?.querySelectorAll<HTMLElement>('[data-item]') ?? []).find((t) => t.getAttribute('data-item') === itemId);
    el?.focus({ preventScroll: true });
  };
  // Focus moves by the key itself, at once: the tile becomes the one in hand (its row is always drawn), is brought
  // into view, and takes focus, all before the key's handler returns. Nothing is left pending for a later render.
  const moveTo = (itemId: string): void => {
    flushSync(() => setActive(itemId));
    reveal(itemId);
    focusItem(itemId);
  };

  // ------------------------------------------------------------------------------- adding, details, bookmarks

  const add = (item: T, keepOpen: boolean): void => {
    setAdded(item.id);
    announce(words.added(item.name), scroller?.ownerDocument);
    latest.current.props.onAdd(item, keepOpen);
  };
  useEffect(() => {
    if (!added) return;
    const timer = setTimeout(() => setAdded(null), ADDED_MS);
    return () => clearTimeout(timer);
  }, [added]);
  const showDetails = (item: T): void => {
    setActive(item.id);
    setDetails({ id: item.id, scroll: scroller?.scrollTop ?? 0 });
  };
  // Back to the grid, at once: the same place, the same tile in hand with focus.
  const back = (): void => {
    const was = latest.current.details;
    if (!was) return;
    flushSync(() => {
      setActive(was.id);
      setDetails(null);
    });
    if (scroller) scroller.scrollTop = was.scroll;
    focusItem(was.id);
  };
  // The details take focus as they open (↵ adds, Space or Esc goes back).
  useBrowserLayoutEffect(() => {
    if (details) detailsEl.current?.focus({ preventScroll: true });
  }, [details?.id]);
  const bookmark = (item: T): void => {
    if (!onBookmark) return;
    onBookmark(item.id, !bookmarks?.has(item.id));
  };

  // Esc, one thing at a time: the details, then the search; the browser itself last (its layer or its sheet).
  const escape = (): boolean => {
    if (details) {
      back();
      return true;
    }
    if (query) {
      setQuery('');
      field.current?.focus();
      return true;
    }
    return false;
  };
  if (b.escapeRef) b.escapeRef.current = escape;
  if (b.backRef) b.backRef.current = () => {
    if (!latest.current.details) return false;
    back();
    return true;
  };

  // A changed search starts at the top of what it found (coming back from the details keeps the place).
  const searched = useRef(query);
  useBrowserLayoutEffect(() => {
    if (searched.current === query) return;
    searched.current = query;
    if (scroller) scroller.scrollTop = 0;
  }, [query]);

  // The details opened or closed: told to the form, as they are drawn (the sheet's form gives them its whole height).
  const tellDetails = useRef(b.onDetails);
  tellDetails.current = b.onDetails;
  const detailsShown = useRef(false);
  useBrowserLayoutEffect(() => {
    if (detailsShown.current === (details !== null)) return;
    detailsShown.current = details !== null;
    tellDetails.current?.(details !== null);
  }, [details !== null]);

  // The view and whether the details are open are written on the dialog the browser is drawn in.
  useBrowserLayoutEffect(() => {
    const dialog = bodyEl.current?.closest('[role="dialog"]');
    if (!dialog) return;
    dialog.setAttribute('data-view', view);
    if (details) dialog.setAttribute('data-details', '');
    else dialog.removeAttribute('data-details');
  }, [view, details !== null]);
  useBrowserLayoutEffect(
    () => () => {
      const dialog = bodyEl.current?.closest('[role="dialog"]');
      dialog?.removeAttribute('data-view');
      dialog?.removeAttribute('data-details');
    },
    [],
  );

  // The search is said once typing rests.
  useEffect(() => {
    if (!query.trim()) return;
    const timer = setTimeout(() => announce(words.found(count), scroller?.ownerDocument), SAY_MS);
    return () => clearTimeout(timer);
  }, [query, count]);

  // As it opens: the search has the keyboard (at a desk; under a finger the keyboard is not raised by itself).
  useBrowserLayoutEffect(() => {
    if (!touch && form === 'window') field.current?.focus({ preventScroll: true });
  }, []);

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    const p = latest.current.props;
    const mod = event.metaKey || event.ctrlKey;
    if (event.key === 'Escape' && (b.form === 'popover' || touch)) {
      if (escape()) {
        event.preventDefault();
        event.stopPropagation();
      }
      return;
    }
    if (mod && event.key.toLowerCase() === 'f') {
      event.preventDefault();
      field.current?.focus();
      field.current?.select();
      return;
    }
    if (mod && ['1', '2', '3'].includes(event.key)) {
      event.preventDefault();
      setView((['large', 'dense', 'list'] as const)[Number(event.key) - 1]!);
      return;
    }
    const typing = isTyping(event.target);
    if (typing) {
      if (event.key === 'ArrowDown' && current) {
        event.preventDefault();
        moveTo(current);
      }
      return;
    }
    if (!mod && !event.altKey && /^[1-9]$/.test(event.key)) {
      const next = p.kinds[Number(event.key) - 1];
      if (next) {
        event.preventDefault();
        p.onKind(next.id);
      }
      return;
    }
    if (details && open) {
      if (event.key === ' ' && event.target === detailsEl.current) {
        event.preventDefault();
        back();
      } else if (event.key === 'Enter' && event.target === detailsEl.current) {
        event.preventDefault();
        if (mod && p.onLike) p.onLike(open);
        else add(open, event.shiftKey);
      }
      return;
    }
    const tile = (event.target as Element).closest?.('[data-item]');
    const itemId = tile?.getAttribute('data-item');
    const item = itemId ? flat.find((x) => x.id === itemId) : undefined;
    if (!item || !tile) return;
    if (event.key === 'Enter') {
      event.preventDefault();
      if (mod && p.onLike) p.onLike(item);
      else add(item, event.shiftKey);
    } else if (event.key === ' ') {
      event.preventDefault();
      showDetails(item);
    } else if ((event.key === 'b' || event.key === 'B') && !mod) {
      event.preventDefault();
      bookmark(item);
    } else if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) {
      event.preventDefault();
      const to = walk(rows, item.id, event.key, isRtl(tile));
      if (to && to !== item.id) moveTo(to);
    }
  };

  // ---------------------------------------------------------------------------------------------- the parts

  const kindsNav =
    kinds.length > 1 || touch || form === 'popover'
      ? touch || form === 'popover'
        ? createElement(
            'div',
            { className: 'pu-librarybrowser__chips', role: 'radiogroup', 'aria-label': words.kinds },
            kinds.map((k) =>
              createElement(
                'button',
                {
                  key: k.id,
                  type: 'button',
                  role: 'radio',
                  className: 'pu-librarybrowser__chip',
                  'aria-checked': k.id === kind,
                  'data-pu-kind-hue': k.id === kind && k.hue ? String(k.hue) : undefined,
                  onClick: () => props.onKind(k.id),
                },
                k.label,
                k.count !== undefined ? createElement('span', { className: 'pu-librarybrowser__count' }, k.count) : null,
              ),
            ),
          )
        : createElement(
            'nav',
            { className: 'pu-librarybrowser__rail', 'aria-label': words.kinds },
            kinds.map((k, index) =>
              createElement(Tooltip, {
                key: k.id,
                label: k.label,
                ...(index < 9 ? { keys: String(index + 1) } : {}),
                ...(k.about ? { more: k.about } : {}),
                side: 'end',
                kind: 'label',
                children: createElement(
                  'button',
                  {
                    type: 'button',
                    className: 'pu-librarybrowser__kind',
                    'aria-current': k.id === kind ? 'true' : undefined,
                    'aria-label': k.label,
                    'data-pu-kind-hue': k.hue ? String(k.hue) : undefined,
                    onClick: () => props.onKind(k.id),
                  },
                  createElement('span', { className: 'pu-librarybrowser__icon', 'aria-hidden': true }, drawKindIcon(k.icon)),
                  createElement('span', { className: 'pu-librarybrowser__label' }, k.label),
                  k.count !== undefined ? createElement('span', { className: 'pu-librarybrowser__count' }, k.count) : null,
                ),
              }),
            ),
          )
      : null;

  const kindNow = kinds.find((k) => k.id === kind);
  const placeholder = props.placeholder ?? words.search(kindNow?.label ?? words.library);
  const head = createElement(
    'div',
    { className: 'pu-librarybrowser__head' },
    createElement(
      'label',
      { className: 'pu-librarybrowser__search' },
      createElement(SearchIcon, { size: 'sm' }),
      createElement('input', {
        ref: field,
        className: 'pu-librarybrowser__field',
        type: 'text',
        value: query,
        placeholder,
        'aria-label': placeholder,
        autoComplete: 'off',
        spellCheck: false,
        'aria-controls': `${id}-grid`,
        onChange: (event: { target: HTMLInputElement }) => {
          setQuery(event.target.value);
          setActive(null);
          if (details) setDetails(null);
        },
      }),
      query ? createElement(IconButton, { icon: CloseIcon, label: words.clear, tabIndex: -1, onClick: () => setQuery('') }) : null,
    ),
    touch ? null : createElement(IconButton, { icon: CloseIcon, label: words.close, keys: 'Esc', onClick: () => b.close() }),
  );

  const views = createElement(
    'div',
    { className: 'pu-librarybrowser__views', role: 'radiogroup', 'aria-label': words.view },
    (['large', 'dense', 'list'] as const).map((v, i) =>
      createElement(IconButton, {
        key: v,
        icon: v === 'large' ? GridIcon : v === 'dense' ? GridDenseIcon : ListIcon,
        label: words.views[v],
        keys: `⌘ ${i + 1}`,
        role: 'radio',
        'aria-checked': view === v,
        tone: view === v ? 'chosen' : 'plain',
        tabIndex: view === v ? 0 : -1,
        onClick: () => setView(v),
      }),
    ),
  );
  const bar = form === 'popover' ? null : createElement('div', { className: 'pu-librarybrowser__bar' }, createElement('span', { className: 'pu-librarybrowser__grow' }), views);

  const tileOf = (item: T): ReactNode =>
    createElement(LibraryTile<T>, {
      key: item.id,
      item,
      kindLabel: kindLabel(item.kind),
      stop: item.id === current,
      view,
      touch,
      added: added === item.id,
      bookmarked: Boolean(bookmarks?.has(item.id)),
      canBookmark: Boolean(onBookmark),
      words,
      lines: props.menu ? props.menu(item) : [],
      renderPicture,
      onFocus: () => setActive(item.id),
      onPress: () => (touch ? showDetails(item) : add(item, false)),
      onAdd: (keepOpen) => add(item, keepOpen),
      onDetails: () => showDetails(item),
      onBookmark: () => bookmark(item),
    });

  const rowEls: ReactNode[] = [];
  for (const r of [...drawn].sort((a, c) => a - c)) {
    const row = rows[r];
    if (!row) continue;
    const top = offsets[r]!;
    if (row.kind === 'head') {
      const s = row.section;
      rowEls.push(
        createElement(
          'div',
          { key: `h${s.id}`, role: 'row', 'aria-rowindex': r + 1, className: 'pu-librarybrowser__row pu-librarybrowser__row--head', 'data-row': 'head', style: { top } },
          createElement(
            'div',
            { role: 'rowheader', 'aria-colspan': cols, className: 'pu-librarybrowser__group' },
            createElement('span', { className: 'pu-librarybrowser__groupname' }, s.label),
            createElement('span', { className: 'pu-librarybrowser__count' }, s.items.length),
            s.about ? createElement('span', { className: 'pu-librarybrowser__groupabout' }, s.about) : null,
          ),
        ),
      );
    } else {
      rowEls.push(
        createElement(
          'div',
          { key: `r${r}:${row.items[0]?.id}`, role: 'row', 'aria-rowindex': r + 1, className: 'pu-librarybrowser__row', 'data-row': 'items', style: { top } },
          row.items.map(tileOf),
        ),
      );
    }
  }

  const empty =
    !loading && query.trim() && count === 0
      ? createElement(
          'div',
          { className: 'pu-librarybrowser__empty' },
          createElement(SearchIcon, { className: 'pu-librarybrowser__emptyicon' }),
          createElement('p', { className: 'pu-librarybrowser__nothing' }, words.nothingCalled(query.trim())),
          props.empty ? props.empty(query.trim()) : null,
        )
      : null;
  const skeletons = loading
    ? createElement(
        'div',
        { className: 'pu-librarybrowser__row pu-librarybrowser__row--coming', 'aria-hidden': true, 'data-row': 'items' },
        Array.from({ length: Math.max(cols, 2) * 2 }, (_, i) =>
          createElement('div', { key: i, className: 'pu-librarybrowser__tile pu-librarybrowser__tile--coming' },
            createElement('span', { className: 'pu-librarybrowser__well pu-skeleton' }),
            createElement('span', { className: 'pu-librarybrowser__line pu-skeleton' }),
          ),
        ),
      )
    : null;

  const gridEl = createElement(
    'div',
    {
      ref: grid,
      id: `${id}-grid`,
      role: 'grid',
      className: 'pu-librarybrowser__grid',
      'aria-label': kindNow?.label ?? props.label ?? words.library,
      'aria-rowcount': rows.length,
      'aria-colcount': cols,
      'aria-busy': loading || undefined,
      'data-view': view,
      hidden: details ? true : undefined,
      style: { height: loading ? undefined : offsets[offsets.length - 1], '--pu-librarybrowser-cols': String(cols) } as Record<string, string | number | undefined>,
    },
    loading ? skeletons : rowEls,
  );

  const detailsView = open
    ? createElement(Details<T>, { item: open, kindLabel: kindLabel(open.kind), words, touch, renderPicture, renderDetails: props.renderDetails, onLike: props.onLike, refEl: detailsEl, onBack: back, onAdd: (keepOpen: boolean) => add(open, keepOpen) })
    : null;

  const footEl =
    touch || form === 'popover'
      ? null
      : createElement(
          'div',
          { className: 'pu-librarybrowser__foot' },
          createElement('div', { className: 'pu-librarybrowser__where' }, props.foot),
          createElement(
            'div',
            { className: 'pu-librarybrowser__keys', 'aria-hidden': true },
            createElement(KeyTiles, { keys: '↵', className: 'pu-librarybrowser__key' }),
            words.keysAdd,
            createElement(KeyTiles, { keys: 'Space', className: 'pu-librarybrowser__key' }),
            words.keysDetails,
            createElement(KeyTiles, { keys: 'Esc', className: 'pu-librarybrowser__key' }),
            words.keysClose,
          ),
        );

  return createElement(
    LiveLimit,
    { most: liveMost },
    createElement(
      'div',
      { ref: bodyEl, className: 'pu-librarybrowser__body', 'data-form': form, 'data-touch': touch || undefined, ...ownEvents({ onKeyDown }) },
      form === 'window' && !touch ? kindsNav : null,
      createElement(
        'div',
        { className: 'pu-librarybrowser__main' },
        touch || form === 'popover' ? kindsNav : null,
        head,
        bar,
        createElement('div', { ref: setScroller, className: 'pu-librarybrowser__scroll' }, empty ?? gridEl, detailsView),
        footEl,
      ),
    ),
  );
}

// ----------------------------------------------------------------------------------------------------- a tile

type TileProps<T extends LibraryItem> = {
  item: T;
  kindLabel: string;
  stop: boolean;
  view: LibraryView;
  touch: boolean;
  added: boolean;
  bookmarked: boolean;
  canBookmark: boolean;
  words: LookingMessages;
  lines: readonly MenuEntry[] | false;
  renderPicture: LibraryBrowserProps<T>['renderPicture'];
  onFocus(): void;
  onPress(): void;
  onAdd(keepOpen: boolean): void;
  onDetails(): void;
  onBookmark(): void;
};

/** One item in the grid: a gridcell, its picture flat in its well, its name (a press: the details) and about. */
function LibraryTile<T extends LibraryItem>(t: TileProps<T>): JSX.Element {
  const { item, words } = t;
  const id = useId();
  const cell = useRef<HTMLDivElement | null>(null);
  const [focused, setFocused] = useState(false);
  // The pointer on it: its own, so a pointer that comes and goes draws this tile again and no other.
  const [hot, setHot] = useState(false);
  const { live, ref: liveRef } = useLive(!t.touch && (hot || focused), { near: true });
  const own: MenuEntry[] = [
    { id: 'add', label: words.add, keys: '↵', onSelect: () => t.onAdd(false) },
    { id: 'add-keep', label: words.addKeepOpen, keys: '⇧ ↵', onSelect: () => t.onAdd(true) },
    { id: 'details', label: words.details, keys: 'Space', onSelect: () => t.onDetails() },
    ...(t.canBookmark ? [{ id: 'bookmark', label: t.bookmarked ? words.bookmarked : words.bookmark, keys: 'B', checked: t.bookmarked, onSelect: () => t.onBookmark() }] : []),
  ];
  const more = t.lines === false ? [] : t.lines;
  const owned = useOwnMenu(cell, more.length ? [...own, { type: 'separator' }, ...more] : own, 'library-item', { name: item.name });
  const stopInner = (event: ReactMouseEvent): void => event.stopPropagation();
  return createElement(
    'div',
    {
      ref: cell,
      role: 'gridcell',
      className: 'pu-librarybrowser__tile',
      'data-item': item.id,
      'data-hot': hot || undefined,
      'data-added': t.added || undefined,
      'data-live': live || undefined,
      'aria-selected': t.stop,
      'aria-labelledby': `${id}-name ${id}-kind`,
      'aria-describedby': item.about ? `${id}-about` : undefined,
      tabIndex: t.stop ? 0 : -1,
      // Only what happens on the tile itself: a press on a line of its menu (drawn at the end of the body, inside this
      // tile in React's tree) is the menu's, never the tile's add.
      ...ownEvents({
      ...owned.handlers,
      onKeyDown: (event: ReactKeyboardEvent<HTMLDivElement>) => {
        if (isMenuKey(event) && event.target === event.currentTarget) {
          event.preventDefault();
          event.stopPropagation();
          owned.show(placeAt(event.currentTarget), event.currentTarget);
        }
      },
      onPointerEnter: (event: ReactPointerEvent<HTMLDivElement>) => {
        // While the grid scrolls, what passes under a resting pointer is not hovered.
        if (event.pointerType !== 'touch' && !event.currentTarget.closest('[data-scrolling]')) setHot(true);
      },
      onPointerLeave: (event: ReactPointerEvent<HTMLDivElement>) => {
        owned.handlers.onPointerLeave(event);
        setHot(false);
      },
      onFocus: (event: { target: EventTarget; currentTarget: EventTarget }) => {
        if (event.target !== event.currentTarget) return;
        setFocused(true);
        t.onFocus();
      },
      onBlur: () => setFocused(false),
      onClick: () => t.onPress(),
      }),
    },
    createElement(
      'div',
      { className: 'pu-librarybrowser__well', ref: liveRef },
      createElement('div', { className: 'pu-librarybrowser__picture', 'aria-hidden': true }, t.renderPicture(item, { live, near: true, large: false })),
      t.added ? createElement('span', { className: 'pu-librarybrowser__tick', 'data-pu-round': '', 'aria-hidden': true }, createElement(CheckIcon)) : null,
    ),
    createElement(
      'div',
      { className: 'pu-librarybrowser__meta' },
      createElement(
        'div',
        { className: 'pu-librarybrowser__line' },
        createElement(
          'button',
          { type: 'button', tabIndex: -1, className: 'pu-librarybrowser__name', title: item.name, onClick: (event: ReactMouseEvent) => {
            stopInner(event);
            t.onDetails();
          } },
          item.isNew ? createElement('span', { className: 'pu-librarybrowser__new', 'data-pu-round': '', 'aria-label': words.isNew }) : null,
          createElement('span', { id: `${id}-name`, className: 'pu-librarybrowser__word' }, item.name),
        ),
        createElement(
          'span',
          { className: 'pu-librarybrowser__end' },
          item.facts ? createElement('span', { className: 'pu-librarybrowser__facts' }, item.facts) : null,
          t.touch
            ? null
            : createElement(
                'span',
                { className: 'pu-librarybrowser__acts' },
                t.canBookmark
                  ? createElement(IconButton, {
                      icon: t.bookmarked ? BookmarkFilledIcon : BookmarkIcon,
                      label: t.bookmarked ? words.bookmarked : words.bookmark,
                      keys: 'B',
                      pressed: t.bookmarked,
                      tabIndex: -1,
                      onClick: (event: ReactMouseEvent<HTMLButtonElement>) => {
                        stopInner(event);
                        t.onBookmark();
                      },
                    })
                  : null,
                t.view === 'dense'
                  ? null
                  : createElement(Button, {
                      tone: 'quiet',
                      tabIndex: -1,
                      keys: '↵',
                      onClick: (event: ReactMouseEvent<HTMLButtonElement>) => {
                        stopInner(event);
                        t.onAdd(false);
                      },
                      children: words.add,
                    }),
              ),
        ),
      ),
      t.view === 'dense' || !item.about ? null : createElement('span', { id: `${id}-about`, className: 'pu-librarybrowser__about' }, item.about),
      createElement('span', { id: `${id}-kind`, hidden: true }, t.kindLabel),
    ),
    owned.menu,
  );
}

// ------------------------------------------------------------------------------------------------- the details

type DetailsProps<T extends LibraryItem> = {
  item: T;
  kindLabel: string;
  words: LookingMessages;
  touch: boolean;
  renderPicture: LibraryBrowserProps<T>['renderPicture'];
  renderDetails: LibraryBrowserProps<T>['renderDetails'];
  onLike: LibraryBrowserProps<T>['onLike'];
  refEl: { current: HTMLDivElement | null };
  onBack(): void;
  onAdd(keepOpen: boolean): void;
};

/** One thing large, in place of the grid: Back, its picture live, its name, about and facts, and Add. */
function Details<T extends LibraryItem>(d: DetailsProps<T>): JSX.Element {
  const { item, words } = d;
  const { live, ref: liveRef } = useLive(true, { near: true });
  return createElement(
    'div',
    { ref: d.refEl, role: 'region', 'aria-label': item.name, tabIndex: -1, className: 'pu-librarybrowser__details' },
    createElement(
      'div',
      { className: 'pu-librarybrowser__detailshead' },
      createElement(IconButton, { icon: ChevronLeftIcon, label: words.back, keys: 'Esc', onClick: () => d.onBack() }),
      createElement('span', { className: 'pu-librarybrowser__crumb' }, d.kindLabel),
    ),
    createElement(
      'div',
      { className: 'pu-librarybrowser__large', ref: liveRef },
      d.renderDetails ? d.renderDetails(item) : createElement('div', { className: 'pu-librarybrowser__picture', 'aria-hidden': true }, d.renderPicture(item, { live, near: true, large: true })),
    ),
    createElement('h2', { className: 'pu-librarybrowser__title' }, item.name),
    item.about ? createElement('p', { className: 'pu-librarybrowser__text' }, item.about) : null,
    item.facts ? createElement('p', { className: 'pu-librarybrowser__facts' }, item.facts) : null,
    createElement(
      'div',
      { className: 'pu-librarybrowser__detailsfoot' },
      d.onLike ? createElement(Button, { tone: 'quiet', keys: '⌘ ↵', onClick: () => d.onLike?.(item), children: words.moreLikeIt }) : null,
      createElement(Button, { tone: 'chosen', keys: '↵', onClick: () => d.onAdd(false), children: words.add }),
    ),
  );
}
