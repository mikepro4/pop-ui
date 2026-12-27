'use client';
// The whole window as a place to browse what can be added: kinds on a rail with their counts, a search across
// everything, a switch of view, cards wide enough that no name is cut, details on Space with the thing large, a press to
// add. Everything shown is the consumer's (kinds, items, groups, pictures, details, the foot); the browser lays them
// out, filters by name unless told otherwise, and handles keys, focus and the budget of live pictures.
//
// Open, it is a modal layer over the whole window: focus moves to the search and is held, the page under it is inert,
// Esc closes the details, then clears the search, then closes the browser, one at a time, and closing gives focus back
// to what opened it. The grid's columns are worked out from the room the grid has (never the window) and the arrows
// walk the rows as laid out; a long list draws only the rows near the view. Under the touch scope a phone has a full
// Sheet (the kinds a row of chips, cards two a row) and a tablet the window, with the grid in hand and not the search;
// a tap shows the details and Add is pressed there. As a popover (`form="popover"`), the same browser is a small
// surface for picking one thing beside what opened it.
//
// Under the search one line of chips narrows the open kind to one of its groups, and a row for each of its filters cuts
// that another way (library-strip.ts); the thing that is on now has a ring, and the browser opens at it. A tile is drawn in
// library-tile.ts and a thing's details in library-details.ts; what is shown is worked out in library-model.ts, which rows
// are drawn in library-window.ts, and the second press of a double press is stopped in second-press.ts.
//
// Where there is too little height for all of it (a phone turned, a tablet with its keyboard up) the title, the kinds and those
// lines scroll away with the grid, and the search stays over it.
import {
  createElement,
  Fragment,
  isValidElement,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from 'react';
import { createPortal, flushSync } from 'react-dom';
import { CloseIcon, FilterIcon, SearchIcon } from '../icons/icons.ts';
import type { IconComponent } from '../icons/icon.ts';
import { announce } from './announce.ts';
import { hearBack } from './back-step.ts';
import { Button, pressKeys } from './button.ts';
import { HOLD_MOST } from './commit-hold.ts';
import { isComposed } from './composed.ts';
import { useTouchScope } from './density.ts';
import { PHONE_SHORT, PHONE_UNDER } from './dock-room.ts';
import { followScope, isRtl } from './float.ts';
import { focusIsIn, hadKeyboard, holdTab, inItsPlace, leaveFocus, rememberOpener, returnFocus, type Opener } from './focus.ts';
import { nextGesture } from './gesture.ts';
import { swallowNextClick } from './hold.ts';
import { IconButton } from './icon-button.ts';
import { KeyTiles, Tooltip } from './tooltip.ts';
import { endKey, ESC_BEFORE_TIPS, isCovered, pressedAway, useLayer } from './layers.ts';
import { useLeaving, type LeavingOptions } from './leaving.ts';
import { Details, DetailsActs } from './library-details.ts';
import { beside, byWords, chosenOf, columnsFor, firstOf, rowOf, rowsOf, sectionsOf, walk, type LibraryControls, type LibraryGroup, type LibraryItem, type LibraryKind, type LibraryPlace, type LibraryView, type Row, type Section, type Shape } from './library-model.ts';
import { ChipLine, Controls, Filters, Groups, ViewSwitch } from './library-strip.ts';
import { LibraryTile } from './library-tile.ts';
import { useHeard } from './library-heard.ts';
import { learn, NO_HEIGHTS, placesOf, rowAt, useRowWindow, type Heights } from './library-window.ts';
import { LiveLimit, type PictureState } from './live-limit.ts';
import { useLookingMessages, type LookingMessages } from './looking-messages.ts';
import { askKeys } from './match-keys.ts';
import { useMessages } from './messages-provider.ts';
import { isOff, type MenuEntry, type MenuItem } from './menu-lines.ts';
import { headingOf, ownEvents, useBrowserLayoutEffect, type Anchor } from './parts.ts';
import { Popover } from './popover.ts';
import { useInsets, type Insets } from './safe-area.ts';
import type { Typed } from './rename-field.ts';
import { guardHeldKey, guardSecondPress, pressOnce } from './second-press.ts';
import { preventMenu, Sheet, SheetSteerContext, type SheetSteer } from './sheet.ts';
import type { Commit } from './types.ts';
import { keepTyped } from './typing.ts';

export { byWords, columnsFor, rowsOf, sectionsOf, walk } from './library-model.ts';
export type { LibraryControl, LibraryControls, LibraryFilter, LibraryGroup, LibraryItem, LibraryKind, LibraryKindGroup, LibraryPlace, LibraryView } from './library-model.ts';

/** What a picture is told: `live`, it may play now; `near`, it is worth drawing; `large`, it is the one of the details; and
 *  `playing`, its thing is heard now. */
export type LibraryPictureState = PictureState & { large: boolean; playing: boolean };

/** What the application's own part of the details is told: `live`, one picture of it may play now, beside the large one
 *  (each of more asks for itself, with `useLive`); `touch`, it is under a finger. */
export type LibraryMoreState = { live: boolean; touch: boolean };

/** How the browser is to be closed: by Esc, or a phone's Back; by its button, or as its sheet is put away under a finger; the
 *  window form also by a press on the page beside it. */
type Closed = 'escape' | 'button' | 'outside';

/** What came of an Add (see `onAdd`): nothing to say, `false` where nothing was added, or in your words what was done or why not. */
export type LibraryAnswer = false | { say?: string | undefined; whyNot?: string | null | undefined } | null | undefined;

export type LibraryBrowserProps<T extends LibraryItem> = {
  open: boolean;
  /** To be closed, and `how` that was asked. (It closes nothing by itself as a thing is added: that is yours, in `onAdd`.)
   *
   * @example
   * // Esc goes back to what was looked through before; its button and a press outside close it.
   * onOpenChange={(open, how) => (how === 'escape' && before ? setKind(before) : setOpen(open))} */
  onOpenChange(open: boolean, how?: Closed): void;
  kinds: readonly LibraryKind[];
  /** The kind that is open. While the browser is open, where its grid was left is kept by kind, group, filters and words
   *  together: two sets of things shown under one kind need a `group` of their own, or a kind. */
  kind: string;
  onKind(kind: string): void;
  /** The items of the kind open (of its group chosen, that pass its filters), or every kind's while a query is typed (see
   *  `searchIn`). */
  items: readonly T[];
  /** Groups of what is shown, each a head over its items, in order; an item's group names one. */
  groups?: readonly LibraryGroup[];
  /** Which of the open kind's groups (its `groups`, the chips under the search) is chosen. Left out, the browser keeps
   *  it, for each kind and while it is closed too: the first one to begin with, or that of `current`. */
  group?: string | null;
  /** Another of the open kind's groups was chosen: give the items of it. */
  onGroup?(group: string): void;
  /**
   * Where the search looks. `'all'` (the default): in every kind. While a query is typed the chips are away, `items` are
   * every kind's, and what is found is headed by its kind. `'kind'`: in the open kind alone. The chips stand and may be
   * pressed with the query typed, `items` are what the chosen one holds, as with no query, and what is found is headed
   * by your `groups`. Where nothing is found there, `empty` is the place to offer the search of every kind:
   *
   * @example
   * const [searchIn, setSearchIn] = useState<'all' | 'kind'>('kind');
   * const [query, setQuery] = useState('');
   * const everywhere = searchIn === 'all' && query.trim() !== '';
   * <LibraryBrowser {...rest} searchIn={searchIn} query={query}
   *   onQuery={(typed) => { setQuery(typed); if (!typed) setSearchIn('kind'); }}
   *   onKind={(kind) => { setKind(kind); setSearchIn('kind'); }}
   *   items={everywhere ? everyThing : thingsOf(kind, group)}
   *   empty={(typed) => searchIn === 'kind'
   *     ? <Button onClick={() => setSearchIn('all')}>Search every kind for “{typed}”</Button>
   *     : null} />
   */
  searchIn?: 'all' | 'kind';
  /** How what a search of every kind finds is ordered: the kinds that come first, by their ids, then the others as on the
   *  rail. (Three motions, before a thousand icons of the same word.) */
  searchOrder?: readonly string[];
  /** What is chosen in the open kind's filters (its `filters`, a row each under the groups), each by its id: a filter not
   *  named stands at its first option. Left out, the browser keeps it, for each kind and while it is closed too. */
  filterBy?: Readonly<Record<string, string>>;
  /** Another option of a filter was chosen: give the items that pass it, of whatever group is chosen. */
  onFilterBy?(filter: string, option: string): void;
  /** At the end of the line of chips: a control of your own (a sort). */
  tools?: ReactNode;
  /**
   * The open kind's own controls, on a line over the grid: how its things are played, or what one is made with, before it is
   * added. Give those of `kind`, or none; a search of every kind has none of them either. As many as the line has room for
   * stand on it, in their order, and a button at its end opens the others. What is typed in one is kept by a press on a
   * tile, before the thing is added. (Give the same object while nothing in it changes: it is then not drawn again as the
   * grid scrolls.)
   *
   * @example
   * const [style, setStyle] = useState<string | null>('words'); // (a Select may have nothing chosen)
   * const [strength, setStrength] = useState('Default');
   * <LibraryBrowser {...rest}
   *   controls={kind !== 'motion' ? undefined : { label: 'How it plays', items: [
   *     { id: 'style', label: 'Style', control: <Select label="Style" options={STYLES} value={style} onCommit={(c) => setStyle(c.value)} /> },
   *     { id: 'strength', label: 'How strong', control: <Segmented label="How strong" options={['Subtle', 'Default', 'Bold']} value={strength} onCommit={(c) => setStrength(c.value)} /> },
   *   ] }} />
   */
  controls?: LibraryControls | undefined;
  /**
   * The thing that is on now: a ring on its tile, and the browser opens at it, its row in view and in hand for the
   * arrows. Its id; or its place, for a thing that is not among the items of the kind or the group open: as the browser
   * opens it asks for that kind (`onKind`) and that group (`onGroup`).
   */
  current?: string | LibraryPlace | null;
  query?: string;
  defaultQuery?: string;
  onQuery?(query: string): void;
  /** Default: the name and about contain every word typed, case and accents aside. A consumer with its own index passes () => true and filtered items. */
  filter?(item: T, query: string): boolean;
  /** ↵ in the search takes the first of what is found, as it does on that thing's tile (⇧ ↵ adds it and stays), and that tile is
   *  marked while something is typed. At a desk; under a finger ↵ is the screen keyboard's own. Default false. */
  enterTakesFirst?: boolean;
  view?: LibraryView;
  defaultView?: LibraryView;
  onView?(view: LibraryView): void;
  /** How many tiles stand in a row of the open view: told as it opens, and each time that is another. */
  onColumns?(count: number): void;
  renderPicture(item: T, state: LibraryPictureState): ReactNode;
  /** The picture of the details, where it is not `renderPicture`'s: a `BeforeAfter`, the look that is chosen. */
  renderDetails?(item: T, state: LibraryPictureState): ReactNode;
  /**
   * More of a thing in its details, under its words: its looks to press, what it is made of, what can be changed.
   *
   * @example
   * <LibraryBrowser {...rest}
   *   renderDetails={(item) => <Look of={item} look={looks[item.id]} />}
   *   renderMore={(item) => <Tiles label="Looks" items={looksOf(item)} value={looks[item.id]} onCommit={({ value }) => choose(item.id, value)} />}
   *   actions={(item) => [{ id: 'put', label: 'Put on “Headline”', keys: 'P', onSelect: () => putOn(item, looks[item.id]) }]} />
   */
  renderMore?(item: T, state: LibraryMoreState): ReactNode;
  /** What else can be done with a thing, as buttons beside Add in its details: lines of a menu, each with its key there,
   *  and off with its reason. (The same lines may stand in its `menu`.) */
  actions?(item: T): readonly MenuItem[];
  /** While one thing is large, the groups, your tools and the filters are away: what is under them belongs to the grid. So is
   *  the switch of view where it stands at the end of their line (at a desk, where there are groups or tools); in the search's
   *  line it stays. Default false: a press on one of them goes back to the grid. */
  detailsAlone?: boolean;
  /**
   * A press or ↵: add it. ⇧ ↵ asks to add and stay (`keepOpen`): the browser closes nothing itself either way, you do. It
   * is shown and said as you answer, and not before: with nothing, or with `{ say: 'Glow put on 3 layers' }` in your own words (an empty `say` where you say it elsewhere; a thing
   * that only `opens` has no others). With `false` nothing was added, and with `{ whyNot: 'The layer is locked' }` why not is
   * said where it was asked. Where you know later, answer with a promise of one of these: until it comes the tile is as it
   * was. (One that fails has added nothing, and is yours to hear of.)
   *
   * @example
   * onAdd={async (item) => {
   *   const put = await layers.putOn(item);
   *   return put.done ? { say: `${item.name} put on ${put.count} layers` } : { whyNot: put.reason };
   * }}
   */
  onAdd(item: T, keepOpen: boolean): LibraryAnswer | void | PromiseLike<LibraryAnswer | void>;
  /**
   * Why a thing cannot be added now, in words ("Choose a layer first"); nothing when it can. Asked of the tiles that are
   * drawn, each time they are, and again at the press, so it follows what is chosen in the application while the browser is
   * open. Such a thing is drawn, looked at, played and found as any other. Its Add is off, and says why: at a press on its
   * tile over the picture, in its details beside Add, in its menu, and in the foot where the keys are.
   */
  whyNot?(item: T): string | null | undefined;
  /** What a finger's tap on a thing's picture does: opens its details, where its Add is (default), or adds it at once, as a press at
   *  a desk does. Its details are then under a tap on its name, and in the menu that a hold opens. */
  tap?: 'details' | 'add';
  /** The thing that is heard now, by its id, of a kind whose things are heard (its `plays`); null for none. */
  playing?: string | null;
  /**
   * A press on a thing that is heard, or the space bar: play it, and nothing else; or stop, with null. The browser makes no
   * sound itself. A press on one you have not said is heard yet asks for quiet as well. It asks for quiet too as it closes, as another kind, group, filter or search is shown, as the thing heard
   * is gone, and as one is added, where something is heard or was asked for. Left out, a kind's `plays` says nothing.
   */
  onPlay?(item: T | null): void;
  /** ⌘ ↵: ask for more like it, where the consumer can. */
  onLike?(item: T): void;
  bookmarks?: ReadonlySet<string>;
  onBookmark?(id: string, on: boolean): void;
  /** One of a person's own things (its `own`) is given another name, typed in the place of the old one: F2, its menu's
   *  Rename, a press on its name in the details. ↵, leaving the field or a press elsewhere keeps it, trimmed: one commit. Esc,
   *  or an empty name, puts the old one back. (Of a thing that goes while its name is typed you are told it all the same, for an
   *  id you may no longer have.) */
  onRename?(id: string, commit: Commit<string>): void;
  /**
   * One of a person's own things is to be deleted: ⌘ ⌫, or the last line of its menu. Answer `false` where it is kept, or
   * asked about first: it may then be asked for again at once (else not for 400 ms: an application may be slow). Whenever
   * it goes, the keyboard goes to the one in its place, from a question in the foot and from a dialog too.
   *
   * @example
   * const [asked, setAsked] = useState<Film | null>(null);
   * const question = useRef<HTMLDivElement | null>(null);
   * useOverlay(asked !== null, question, { onClose: () => setAsked(null) }); // Esc, or a press elsewhere, keeps it
   * // Its `key` tells it from the foot it stands in the place of: its button is drawn anew, and takes the keyboard.
   * <LibraryBrowser {...rest}
   *   onDelete={(film) => { setAsked(film); return false; }}
   *   foot={asked
   *     ? <div key="asked" ref={question}>Delete “{asked.name}”? <Button autoFocus onClick={() => { remove(asked); setAsked(null); }}>Delete</Button></div>
   *     : <WhereItGoes key="goes" />} />
   */
  onDelete?(item: T): void;
  menu?(item: T): readonly MenuEntry[] | false;
  /** The foot's start: where an added thing goes, or controls of your own. In every form. */
  foot?: ReactNode;
  /** What nothing found shows, under its words: a way to make it, or to look elsewhere (see `searchIn`). (Where nothing is
   *  there with nothing typed, the browser says so itself, and lets go of the group and the filters that leave nothing.) */
  empty?(query: string): ReactNode;
  /** What a kind that holds nothing at all shows under its words, while nothing is typed: a way to make the first one. */
  emptyKind?(kind: string): ReactNode;
  /** More items are coming: their places are drawn, and nothing is said to be missing. */
  loading?: boolean;
  /** Live pictures at once. Default 3. */
  liveMost?: number;
  label?: string;
  /** The popover's head: this title and a close button. Under a finger, the sheet's title. */
  title?: ReactNode;
  placeholder?: string;
  /** The whole window (default), or a popover beside `anchor` for picking one thing. Under a finger the window is a sheet on
   *  a phone, and a window from 640 px of width (and 500 of height) up. */
  form?: 'window' | 'popover';
  /** Where the popover form stands. */
  anchor?: Anchor;
  /** What has the keyboard as it opens: the search (default at a desk), or the grid, where the arrows walk at once and nothing is
   *  typed (default under a finger, whose screen keyboard would come up over what it opens at). */
  opensOn?: 'search' | 'grid';
  /** A phone's sheet that is lower than this at its full height (a phone turned) keeps only the search over its grid. Default
   *  480 px, as for a tablet's window over its keyboard. */
  lowUnder?: number;
};

// ------------------------------------------------------------------------------------------- the grid's rule

/** The least width of a card, the most cards a row, and the room between them, by view (and the popover's own): the
 *  defaults of --pu-librarybrowser-card, -card-dense, -row, -most, -most-dense and -gap, which the grid reads. */
type GridRule = { card: Record<Shape, number>; most: Record<Shape, number>; gap: Record<Shape, number> };
const RULE: GridRule = {
  card: { large: 248, dense: 184, list: 420, compact: 88, small: 136 },
  most: { large: 6, dense: 8, list: 2, compact: 8, small: 3 },
  gap: { large: 12, dense: 8, list: 12, compact: 8, small: 8 },
};
const VIEWS = ['large', 'dense', 'list'] as const;
/** The keys of a thing, as keys are written: ⇧ may still be down from ⇧ ↵, which adds and stays, for the next one. */
const ADDS = '↵ ⇧ ↵';
const SPACE = 'Space ⇧ Space';
const WALKS = '← → ↑ ↓ Home End ⇧ ← → ↑ ↓ Home End';
/** Nothing chosen in any filter: each stands at its first option. */
const NOTHING: Readonly<Record<string, string>> = {};
/** What is chosen where the consumer leaves it to the browser, by kind: its group, and the option of each filter. */
type Chosen = { group: ReadonlyMap<string, string>; filters: ReadonlyMap<string, Readonly<Record<string, string>>> };
const NONE_CHOSEN: Chosen = { group: new Map(), filters: new Map() };
type Kept = readonly [Chosen, (change: (was: Chosen) => Chosen) => void];

/** What the stylesheet says where the grid stands: its rule (a token set by the consumer wins), and the room its
 *  scroller leaves between its paddings. */
function layoutAt(scroller: HTMLElement): { room: number; rule: GridRule } {
  const style = scroller.ownerDocument.defaultView?.getComputedStyle?.(scroller);
  const read = (name: string, fallback: number): number => {
    const n = parseFloat(style?.getPropertyValue(name) ?? '');
    return Number.isFinite(n) && n > 0 ? n : fallback;
  };
  const pad = (side: string): number => {
    const n = parseFloat(style?.getPropertyValue(`padding-${side}`) ?? '');
    return Number.isFinite(n) ? n : PAD;
  };
  const gap = read('--pu-librarybrowser-gap', RULE.gap.large);
  return {
    room: scroller.clientWidth > 0 ? scroller.clientWidth - pad('left') - pad('right') : 0,
    rule: {
      card: {
        ...RULE.card,
        large: read('--pu-librarybrowser-card', RULE.card.large),
        dense: read('--pu-librarybrowser-card-dense', RULE.card.dense),
        list: read('--pu-librarybrowser-row', RULE.card.list),
        compact: read('--pu-librarybrowser-card-compact', RULE.card.compact),
      },
      most: { ...RULE.most, large: read('--pu-librarybrowser-most', RULE.most.large), dense: read('--pu-librarybrowser-most-dense', RULE.most.dense), compact: read('--pu-librarybrowser-most-compact', RULE.most.compact) },
      gap: { ...RULE.gap, large: gap, list: gap },
    },
  };
}
/** The room at each side of the grid, for a page with no stylesheet. */
const PAD = 16;
/** Rows drawn either side of the view: within this many px of it (where a picture is near). */
const MARGIN = 240;
/** How many rows of places stand in the window while its things come. */
const COMING: Record<Shape, number> = { large: 7, dense: 10, list: 16, compact: 16, small: 8 };
/** Up to this many rows every row is drawn. */
const ALL_ROWS = 40;
/** How long an added tile shows its tick, and one that cannot be added why. */
const ADDED_MS = 1000;
const NOTED_MS = 4000;
/** A scroll is over this long after its last frame: the grid takes the pointer again. */
const SCROLL_REST_MS = 120;
/** A search is said once typing rests this long. */
const SAY_MS = 500;
/** A sheet that at its full height is lower than this keeps only the search over its grid (px). */
const LOW = 480;

/** Whether a full sheet is low there, or a tablet's window over its keyboard: what the visual viewport leaves, under the safe
 *  top and the 12 px over a sheet. */
const isLow = (insets: Insets, under: number): boolean => {
  const height = insets.height || (typeof window === 'undefined' ? 0 : window.innerHeight);
  return height > 0 && height - insets.top - 12 < under;
};
/** Whether a window is a phone's, upright or turned. */
const isPhone = (view: Window): boolean => view.innerWidth < PHONE_UNDER || view.innerHeight < PHONE_SHORT;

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
  const { form = 'window' } = props;
  const words = useLookingMessages();
  const client = useSyncExternalStore(noSubscribe, onClient, onServer);
  const home = useRef<HTMLSpanElement | null>(null);
  const touch = useTouchScope(() => home.current);
  // Open from the page's first drawing on, it is drawn once it is known what it stands under: a finger has its own form of it,
  // and no keyboard raised.
  const [known, setKnown] = useState(!props.open);
  useBrowserLayoutEffect(() => setKnown(true), []);
  const open = props.open && known;
  const name = props.label ?? words.library;
  const close = (how: Closed): void => props.onOpenChange(false, how);
  // Under a finger a phone has the sheet, and a tablet the window. Told as it opens, and so until it closes: what is typed and
  // where one stands is not lost as a window is made narrower.
  const phone = useRef<boolean | null>(null);
  if (!open) phone.current = null;
  else if (client) phone.current ??= isPhone(home.current?.ownerDocument.defaultView ?? window);
  const asSheet = touch && (form === 'popover' || phone.current !== false);
  // The popover form gives focus to the search once it stands where it opens (it is hidden until then).
  const fieldRef = useRef<HTMLInputElement | null>(null);
  const gridRef = useRef<HTMLDivElement | null>(null);
  // Under a finger Esc and the system's Back close the details first (the sheet keeps its step of history for the next one);
  // where the browser has no use for one, the sheet closes by it, at once.
  const backRef = useRef<() => boolean>(() => false);
  const how = useRef<Closed>('button');
  const steer = useMemo<SheetSteer>(
    () => ({
      back: () => {
        const used = backRef.current();
        if (!used) how.current = 'escape';
        return used;
      },
      // It opens on its title, not on the search, which would raise the phone's keyboard over what it opens at.
      land: (sheet) => (props.opensOn === 'search' ? fieldRef.current : null) ?? sheet.querySelector<HTMLElement>('.pu-sheet__title'),
    }),
    [props.opensOn],
  );
  const insets = useInsets(open && touch);
  const low = open && touch && isLow(insets, (asSheet ? props.lowUnder : undefined) ?? LOW);
  const title = props.title ?? name;
  // Under a finger the sheet's resting height is the browser's to keep (full as it opens; half when dragged there).
  const [detent, setDetent] = useState<'half' | 'full'>('full');
  // The details under a finger take the whole sheet, so their Add is in reach without a scroll; coming back from them,
  // the sheet goes back to the height it had (null: the details are not open, or they opened at full).
  const [beforeDetails, setBeforeDetails] = useState<'half' | null>(null);
  // Kept here, over what is drawn only while it is open: opened again, it stands where it was left, as its items do.
  const chosen = useState(NONE_CHOSEN);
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

  if (form === 'popover' && !touch) {
    return createElement(
      Fragment,
      null,
      createElement('span', { ref: home, hidden: true, 'data-pu-library-home': '' }),
      createElement(Popover, {
        label: name,
        ...(props.title === undefined ? {} : { title: props.title }),
        open,
        onOpenChange: (_, by) => close(by as Closed),
        ...(props.anchor ? { anchor: props.anchor } : {}),
        modal: true,
        initialFocus: props.opensOn === 'grid' ? gridRef : fieldRef,
        sheet: false,
        children: open ? createElement(Browse<T>, { props, words, touch, asSheet, form, low, title, close, chosen, fieldRef, gridRef }) : null,
      }),
    );
  }

  if (asSheet) {
    return createElement(
      Fragment,
      null,
      createElement('span', { ref: home, hidden: true, 'data-pu-library-home': '' }),
      createElement(SheetSteerContext.Provider, { value: steer }, createElement(Sheet, {
        detent: open ? detent : 'closed',
        onDetent: (next) => {
          const by = how.current;
          how.current = 'button';
          if (next === 'closed') close(by);
          else if (next === 'half' || next === 'full') setDetent(next);
        },
        detents: ['half', 'full'],
        closable: true,
        modal: true,
        title: low ? undefined : title,
        label: name,
        // Picking one thing beside a page: turned, it stands at the side.
        ...(form === 'popover' ? { side: 'auto' as const } : {}),
        className: 'pu-librarybrowser-sheet',
        children: open ? createElement(Browse<T>, { props, words, touch, asSheet, form, low, title, close, chosen, fieldRef, backRef, onDetails }) : null,
      })),
    );
  }

  return createElement(
    Fragment,
    null,
    createElement('span', { ref: home, hidden: true, 'data-pu-library-home': '' }),
    open && client ? createElement(Over<T>, { props, words, touch, low, home, close, chosen, name }) : null,
  );
}

type OverProps<T extends LibraryItem> = {
  props: LibraryBrowserProps<T>;
  words: LookingMessages;
  touch: boolean;
  low: boolean;
  home: { current: HTMLSpanElement | null };
  close(how: Closed): void;
  chosen: Kept;
  name: string;
};

/** As it closes the page comes back out of the dim, and the sheet goes. */
const OVER_GOES: NonNullable<LeavingOptions['goes']> = [{ at: '.pu-librarybrowser__dim' }, { at: '.pu-librarybrowser__sheet', shrinks: true }];

/** The window form: a dimmed, blurred page, and the sheet 20 px from the top and bottom and 24 from the sides. */
function Over<T extends LibraryItem>(o: OverProps<T>): JSX.Element {
  const layer = useRef<HTMLDivElement | null>(null);
  const sheet = useRef<HTMLDivElement | null>(null);
  // What had focus as it opens, read as it first renders (before the search takes focus), to give it back.
  const [opener] = useState<Opener>(() => rememberOpener(typeof document === 'undefined' ? null : hadKeyboard(o.home.current?.ownerDocument ?? document)));
  const escapeRef = useRef<() => boolean>(() => false);
  const backRef = useRef<() => boolean>(() => false);
  /** Whether the last press went down on the dimmed page. */
  const onDim = useRef(false);
  const latest = useRef(o);
  latest.current = o;
  // Under a finger the system's Back closes the details, and then the window. (One that is used is spent: the next is heard anew.)
  const [backs, setBacks] = useState(0);
  useEffect(() => {
    const view = o.touch ? sheet.current?.ownerDocument.defaultView : null;
    if (!view) return;
    return hearBack(view, () => {
      keepTyped(sheet.current);
      if (backRef.current()) setBacks((n) => n + 1);
      else latest.current.close('escape');
    });
  }, [o.touch, backs]);
  useLeaving(layer, { part: o.home, goes: OVER_GOES });
  // A press on the dimmed page closes what stands over the browser first, and stops there; the next one closes it, and so
  // does this one when what stands over it is to stay open.
  const outside = (event: PointerEvent): void => {
    const el = sheet.current;
    const view = el?.ownerDocument.defaultView;
    if (!el || !view || pressedAway(event)) return;
    // Its end is not a press on what lay under the dim. On what stands live beside the browser (a message with a button) it
    // is a press as any other.
    const on = event.target as Node | null;
    swallowNextClick(view, event.pointerId, { when: () => !el.isConnected && !on?.isConnected, on });
    // What is being typed in its foot is left first, so it is kept.
    leaveFocus(el);
    o.close('outside');
    // The press goes on, and a mouse's takes the keyboard from what it was given back to.
    setTimeout(() => {
      if (!el.isConnected && focusIsIn(view.document, null)) returnFocus(view.document, opener);
    }, 0);
  };
  useLayer(true, {
    modal: true,
    holds: (node) => Boolean(sheet.current?.contains(node)),
    surface: () => sheet.current,
    stack: () => layer.current,
    // A question asked in it whose yes closes it too gives the keyboard back along this.
    opener: () => opener.element ?? o.home.current,
    escape: () => {
      if (!escapeRef.current()) o.close('escape');
    },
    // On a tablet the tap closes it (onClick), as it does a sheet: a finger may also land beside it to hold the tablet by its
    // edge, or to swipe.
    ...(o.touch ? {} : { outside }),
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
  // ⇥ is held inside, as in every modal layer. In what is opened from it (a menu, a list, an overlay of the consumer's), ⇥
  // is that one's.
  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    if (sheet.current) holdTab(event, sheet.current);
  };
  const body = createElement(
    'div',
    {
      ref: layer,
      className: 'pu-librarybrowser',
      'data-form': 'window',
      // A press on the dimmed page leaves the keyboard where it is: it may only close what stands over the browser.
      // (The dim is inert, as all beside the sheet: a press on it lands here.)
      onMouseDown: (event: ReactMouseEvent) => {
        onDim.current = event.target === event.currentTarget;
        if (onDim.current) event.preventDefault();
      },
      // (One that went down in the window and is lifted beside it is a click on what holds both.)
      onClick: (event: ReactMouseEvent) => {
        if (!o.touch || !onDim.current || event.target !== event.currentTarget) return;
        leaveFocus(sheet.current);
        o.close('outside');
      },
      onContextMenu: (event: ReactMouseEvent) => {
        if (event.target === event.currentTarget) preventMenu(event);
      },
      onKeyDown: endKey,
    },
    createElement('div', { className: 'pu-librarybrowser__dim', 'aria-hidden': true }),
    createElement(
      'div',
      { className: 'pu-librarybrowser__room' },
      createElement(
        'div',
        { ref: sheet, className: 'pu-librarybrowser__sheet', role: 'dialog', 'aria-modal': true, 'aria-label': o.name, tabIndex: -1, ...ownEvents({ onKeyDown }) },
        createElement(Browse<T>, { props: o.props, words: o.words, touch: o.touch, asSheet: false, form: 'window', low: o.low, title: null, close: o.close, chosen: o.chosen, escapeRef, backRef }),
      ),
    ),
  );
  return createPortal(body, o.home.current?.ownerDocument.body ?? document.body) as unknown as JSX.Element;
}

type BrowseProps<T extends LibraryItem> = {
  props: LibraryBrowserProps<T>;
  words: LookingMessages;
  /** Under a finger; and there in a phone's sheet, whose lines and columns are its own. */
  touch: boolean;
  asSheet: boolean;
  form: 'window' | 'popover';
  /** There is little height: what stands over the grid scrolls away with it, but for the search; so does a sheet's title, which
   *  is drawn here then. */
  low: boolean;
  title: ReactNode;
  close(how: Closed): void;
  chosen: Kept;
  /** The window form's Esc: true when the browser used it (details closed, search cleared). */
  escapeRef?: { current: () => boolean };
  /** The search field and the grid, for a form that gives one of them focus itself (the popover, the sheet). */
  fieldRef?: { current: HTMLInputElement | null };
  gridRef?: { current: HTMLDivElement | null };
  /** The system's Back: true when the browser used it (the details closed). */
  backRef?: { current: () => boolean };
  /** The details opened or closed (the sheet's form gives them its whole height). */
  onDetails?(shown: boolean): void;
};

/** What the grid showed when it was last drawn: what a new drawing keeps its place by. */
type Shown<T> = { scope: string; query: string; view: LibraryView; at: string; low: boolean; lead: number; rows: readonly Row<T>[]; offsets: readonly number[]; details: Asked | null; said: HTMLElement | null };
/** The details asked for: of which item, in which scope, and where its row stood, under the top of what was seen of a
 *  grid laid out so (`at`). */
type Asked = { id: string; scope: string; under: number; at: string };
/** What the application answers to an Add. */

const placeOf = (current: string | LibraryPlace | null | undefined): LibraryPlace | null => (typeof current === 'string' ? { id: current } : (current ?? null));

/** What every form holds: the kinds, the search, the chips and the view switch, the grid or the details, the foot. */
function Browse<T extends LibraryItem>(b: BrowseProps<T>): JSX.Element {
  const { props, words, touch, asSheet, form, low } = b;
  const { kinds, kind, items, groups, renderPicture, bookmarks, onBookmark, loading = false, liveMost = 3 } = props;
  const { loading: comingWord, done: doneWord } = useMessages();
  const id = useId();
  const ownField = useRef<HTMLInputElement | null>(null);
  const field = b.fieldRef ?? ownField;
  // What holds the grid, and what scrolls it: that pane, or in a low place all that stands over it with it.
  const [pane, setPane] = useState<HTMLDivElement | null>(null);
  const [main, setMain] = useState<HTMLDivElement | null>(null);
  const scroller = low ? main : pane;
  const headEl = useRef<HTMLDivElement | null>(null);
  const footRef = useRef<HTMLDivElement | null>(null);
  const ownGrid = useRef<HTMLDivElement | null>(null);
  const grid = b.gridRef ?? ownGrid;
  const detailsEl = useRef<HTMLDivElement | null>(null);
  /** What is said where nothing is there, or nothing found. */
  const emptyEl = useRef<HTMLDivElement | null>(null);
  const [ownQuery, setOwnQuery] = useState(props.defaultQuery ?? '');
  const query = props.query ?? ownQuery;
  const [ownView, setOwnView] = useState<LibraryView>(props.defaultView ?? 'large');
  const view = props.view ?? ownView;
  const [asked, setDetails] = useState<Asked | null>(null);
  const [inHand, setInHand] = useState<{ id: string; scope: string } | null>(null);
  const [added, setAdded] = useState<string | null>(null);
  /** What was asked of a thing and was not done, and why: said where it was asked. `told` by the application's answer. */
  const [noted, setNoted] = useState<{ id: string; why: string; told: boolean } | null>(null);
  /** One's own, whose name is being typed. */
  const [naming, setNaming] = useState<string | null>(null);
  /** What is typed there, while its tile is laid in another row: a thing came before it, or the columns are others. */
  const goesOn = useRef<Typed | null>(null);
  const [laid, setLaid] = useState<{ room: number; rule: GridRule }>({ room: 0, rule: RULE });
  const [heights, setHeights] = useState<Heights>(NO_HEIGHTS);
  const bodyEl = useRef<HTMLDivElement | null>(null);
  const on = placeOf(props.current);

  // The open kind's groups, and the one chosen: the consumer's, or the browser's own.
  const kindNow = kinds.find((k) => k.id === kind);
  const chips = kindNow?.groups?.length ? kindNow.groups : undefined;
  const [own, setOwn] = b.chosen;
  const group = props.group !== undefined ? props.group : (own.group.get(kind) ?? chips?.[0]?.id ?? null);
  // Its filters, and what is chosen in each: the consumer's, or the browser's own.
  const filters = kindNow?.filters?.length ? kindNow.filters : undefined;
  const filterBy = props.filterBy ?? own.filters.get(kind) ?? NOTHING;
  const searchIn = props.searchIn ?? 'all';
  /** Searching every kind: what one of them is parted by says nothing then. */
  const everywhere = searchIn === 'all' && query.trim() !== '';

  // Another kind, group, filter or search is another place: the details of the last one are closed there, and nothing of
  // it is in hand. The tile in hand is the one with focus, or that had it last.
  const scope = [kind, group, ...(filters ?? []).map((f) => chosenOf(f, filterBy)), everywhere, query].join('\n');
  const active = inHand?.scope === scope ? inHand.id : null;
  const setActive = (itemId: string | null): void => setInHand(itemId === null ? null : { id: itemId, scope });

  // The kinds whose things are heard before they are added: a press on one of theirs plays it.
  const heardKinds = useMemo(() => new Set(props.onPlay ? kinds.filter((k) => k.plays).map((k) => k.id) : []), [kinds, !props.onPlay]);
  const plays = (item: T): boolean => heardKinds.has(item.kind) && !item.opens && !item.coming;
  const playing = props.playing ?? null;
  const heard = useHeard<T>({ playing, onPlay: props.onPlay, items, scope });

  // The place that is kept in view until a person does something, a scroll among them: the thing that is on as the browser
  // opens (`opening`: through the kind and the group it asks for), then the tile in hand when the view changes, or the row
  // that was seen first of a place come back to, `into` px down it.
  const [first] = useState(on);
  const kept = useRef<{ id: string; opening?: boolean; into?: number } | null>(first ? { id: first.id, opening: true } : null);
  /** Where each place was left, by its scope: the first thing of the row that was seen first (none at its top), how far into
   *  that row, and the tile in hand. */
  const left = useRef(new Map<string, { id: string | null; into: number; hand: string | null }>()).current;

  const setQuery = (next: string): void => {
    if (props.query === undefined) setOwnQuery(next);
    props.onQuery?.(next);
  };
  const setView = (next: LibraryView): void => {
    if (props.view === undefined) setOwnView(next);
    props.onView?.(next);
  };
  const openGroup = (next: string, inKind = kind): void => {
    if (props.group === undefined) setOwn((was) => ({ ...was, group: new Map(was.group).set(inKind, next) }));
    props.onGroup?.(next);
  };
  /** A place is chosen by a person: the thing that was on as the browser opened is let go. (Where the last one is left is written
   *  as the other is drawn.) */
  const choosing = (): void => {
    if (kept.current?.opening) kept.current = null;
  };
  const acts = useRef({ kind: (_: string) => {}, group: (_: string) => {}, filter: (_: string, _to: string) => {}, view: (_: LibraryView) => {} });
  acts.current = {
    kind: (next) => {
      choosing();
      props.onKind(next);
    },
    group: (next) => {
      choosing();
      openGroup(next);
    },
    filter: (filter, option) => {
      choosing();
      if (props.filterBy === undefined) setOwn((was) => ({ ...was, filters: new Map(was.filters).set(kind, { ...was.filters.get(kind), [filter]: option }) }));
      props.onFilterBy?.(filter, option);
    },
    view: setView,
  };
  const chooseKind = useCallback((next: string) => acts.current.kind(next), []);
  const chooseGroup = useCallback((next: string) => acts.current.group(next), []);
  const chooseFilter = useCallback((filter: string, option: string) => acts.current.filter(filter, option), []);
  const chooseView = useCallback((next: LibraryView) => acts.current.view(next), []);

  // As it opens, the kind and the group of the thing that is on are asked for.
  const askedFor = useRef(false);
  useBrowserLayoutEffect(() => {
    if (!first || askedFor.current) return;
    askedFor.current = true;
    const its = first.kind ?? kind;
    if (its !== kind && kinds.some((k) => k.id === its)) props.onKind(its);
    const within = first.group ?? items.find((item) => item.id === first.id)?.group;
    if (within !== undefined && within !== group && kinds.find((k) => k.id === its)?.groups?.some((g) => g.id === within)) openGroup(within, its);
  }, []);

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

  // The grid's own room, watched: the columns are its, never the window's.
  const settleLatest = useRef<() => void>(() => {});
  /** Where the grid was last scrolled to: taken shorter, a browser scrolls it by itself. And how much of it was seen. */
  const lastTop = useRef(0);
  const seenHeight = useRef(0);
  /** The cards were just laid out anew: the tile in hand is kept in view, as their heights are learnt too, until a person
   *  scrolls. */
  const relaid = useRef(false);
  useBrowserLayoutEffect(() => {
    const el = scroller;
    if (!el || !pane) return;
    const read = (): void => {
      const next = layoutAt(pane);
      setLaid((now) => (JSON.stringify(now) === JSON.stringify(next) ? now : next));
      // Its height alone may have changed (the popover held to its room): what is kept in view still is.
      settleLatest.current();
    };
    read();
    const Observer = el.ownerDocument.defaultView?.ResizeObserver;
    const sizes = Observer ? new Observer(read) : null;
    sizes?.observe(el);
    const scrolled = (): void => {
      // Scrolled by a person, from where it was put: nothing is kept in view any more.
      if (Math.abs(el.scrollTop - lastTop.current) > 1) {
        relaid.current = false;
        kept.current = null;
      }
      lastTop.current = el.scrollTop;
    };
    el.addEventListener('scroll', scrolled, { passive: true });
    return () => {
      sizes?.disconnect();
      el.removeEventListener('scroll', scrolled);
    };
  }, [scroller, pane]);

  // What is seen of the grid, in the grid's own measure. In a low sheet what stands over the grid scrolls with it (the
  // grid's top is `lead` down), but for the search and the foot, which stay and cover their part.
  const lead = (): number => (low && pane && scroller ? pane.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop - (headEl.current?.offsetHeight ?? 0) : 0);
  const sight = {
    top: (): number => (scroller?.scrollTop ?? 0) - lead(),
    height: (): number => (scroller?.clientHeight ?? 0) - (low ? (headEl.current?.offsetHeight ?? 0) + (footRef.current?.offsetHeight ?? 0) : 0),
  };

  const filter = props.filter ?? byWords;
  const searchOrder = props.searchOrder?.join('\n');
  const foundIn = useMemo(() => {
    const first = searchOrder?.split('\n') ?? [];
    const place = (k: LibraryKind): number => first.indexOf(k.id) + 1 || first.length + 1;
    return [...kinds].sort((a, c) => place(a) - place(c));
  }, [kinds, searchOrder]);
  // One head over everything that says again what the kind or the chosen chip is called is not written: "Layouts", then "Layouts".
  const said = [kindNow?.label, chips?.find((one) => one.id === group)?.label].filter((name) => name !== undefined).join('\n');
  const sections = useMemo(() => {
    const all = sectionsOf(items, query, foundIn, groups, filter, searchIn === 'kind');
    const [first] = all;
    if (all.length !== 1 || everywhere || !first?.label || first.under || first.about || !said.split('\n').includes(first.label)) return all;
    const { label: _, ...unnamed } = first;
    return [unnamed];
  }, [items, query, foundIn, groups, filter, searchIn, everywhere, said]);
  const { room, rule } = laid;
  const base: Shape = form === 'popover' ? 'small' : view;
  /** The columns of a shape in this room: in a phone's sheet two a row, a list one, and the compact as many as fit. */
  const colsOf = (shape: Shape): number => (asSheet && shape !== 'compact' ? (view === 'list' && form === 'window' ? 1 : 2) : columnsFor(room, rule.card[shape], rule.gap[shape], rule.most[shape]));
  const shapeOf = (section: Section<T>): Shape => {
    // A compact tile has no room for the sign and the Add of a thing that is heard.
    if (section.view === 'compact' && !(section.items[0] && plays(section.items[0]))) return 'compact';
    return section.view && form === 'window' ? 'dense' : base;
  };
  const cols = colsOf(base);
  const across = { dense: colsOf('dense'), compact: colsOf('compact') };
  const tellColumns = useRef(props.onColumns);
  tellColumns.current = props.onColumns;
  useBrowserLayoutEffect(() => {
    if (room > 0) tellColumns.current?.(cols);
  }, [cols, room > 0]);
  const rows = useMemo(
    () => rowsOf(sections, (section) => {
      const shape = shapeOf(section);
      return { shape, cols: shape === base ? cols : across[shape as 'dense' | 'compact'] };
    }),
    [sections, base, cols, across.dense, across.compact, heardKinds],
  );
  const count = useMemo(() => sections.reduce((n, s) => n + s.items.length, 0), [sections]);
  /** Nothing there with nothing typed: whatever is chosen beside the first of its line, the group and the options of the
   *  filters, leaves nothing between them, and each can be let go. */
  const nothing = !loading && count === 0 && !query.trim();
  const cutBy = !nothing ? [] : [{ options: chips ?? [], at: group, choose: chooseGroup }, ...(filters ?? []).map((f) => ({ options: f.options, at: chosenOf(f, filterBy), choose: (option: string) => chooseFilter(f.id, option) }))].filter((line) => line.options.length > 0 && line.at !== line.options[0]!.id);
  const nothingSaid = nothing ? words.nothingWith(cutBy.flatMap((line) => line.options.find((o) => o.id === line.at)?.label ?? [])) : '';
  // One after another, each drawn before the next is told: a consumer may write each over what it was last given.
  const showAll = (): void => cutBy.forEach((line) => flushSync(() => line.choose(line.options[0]!.id)));
  const kindLabel = (k: string): string => kinds.find((x) => x.id === k)?.label ?? k;
  /** Where a thing is from: its kind, and its group in it, under its heading. */
  const fromOf = (item: T): string => {
    const its = groups?.find((g) => g.id === item.group) ?? kinds.find((k) => k.id === item.kind)?.groups?.find((g) => g.id === item.group);
    return [kindLabel(item.kind), its?.under, its?.label].filter(Boolean).join(' / ');
  };
  const itemOf = (itemId: string): T | undefined => {
    const row = rows[rowOf(rows, itemId)];
    return row?.kind === 'items' ? row.items.find((item) => item.id === itemId) : undefined;
  };
  // Details of a thing that is no longer there, or of another place, are closed as that is drawn.
  const open = asked?.scope === scope ? (itemOf(asked.id) ?? items.find((item) => item.id === asked.id)) : undefined;
  const details = open ? asked : null;

  const latest = useRef({ props, details });
  latest.current = { props, details };

  // Each row's height as laid out: measured once drawn, until then as tall as those like it, a guess before any is.
  const at = `${room} ${base} ${cols} ${across.dense} ${across.compact}`;
  const offsets = useMemo(
    () => placesOf(rows, heights, (row) => {
      if (row.kind === 'head') return 44;
      if (row.shape === 'compact') return 60 + rule.gap.compact;
      const card = room > 0 ? (room - (row.cols - 1) * rule.gap[row.shape]) / row.cols : 0;
      return card > 0 ? (row.shape === 'list' ? 68 : (card - 8) / 1.6 + 54) + rule.gap[row.shape] : 220;
    }),
    [rows, heights, room, rule],
  );
  const range = useRowWindow(scroller, sight, offsets, MARGIN, ALL_ROWS);

  // The tile in hand: the one with focus, kept drawn wherever the grid scrolls.
  const start = firstOf(rows)?.id ?? null;
  /** What ↵ in the search takes, where it does: its tile is marked. */
  const first$ = props.enterTakesFirst && !touch && !loading && !open && query.trim() ? firstOf(rows) : undefined;
  const activeRow = useMemo(() => (active === null ? -1 : rowOf(rows, active)), [rows, active]);
  const current = activeRow >= 0 ? active : start;
  const drawn = new Set<number>();
  for (let r = Math.max(0, range.first); r <= Math.min(rows.length - 1, range.last); r += 1) drawn.add(r);
  if (current !== null) drawn.add(activeRow >= 0 ? activeRow : rowOf(rows, current));

  // A tile moved to by the keys: brought into view, then given focus once drawn.
  const reveal = (itemId: string): void => {
    const r = rowOf(rows, itemId);
    if (r < 0) return;
    const tall = sight.height();
    const bottom = offsets[r + 1]!;
    // The first row of a group is seen with its head, where there is room for both.
    const above = rows[r - 1]?.kind === 'head' ? offsets[r - 1]! : offsets[r]!;
    const top = bottom - above <= tall ? above : offsets[r]!;
    if (top < sight.top()) scrollTo(top);
    // One taller than what is seen of the grid is seen from its top.
    else if (bottom > sight.top() + tall) scrollTo(Math.min(top, bottom - tall));
    range.again();
  };
  const tileAt = (itemId: string): HTMLElement | undefined => Array.from(grid.current?.querySelectorAll<HTMLElement>('[data-item]') ?? []).find((t) => t.getAttribute('data-item') === itemId);
  const focusItem = (itemId: string): void => tileAt(itemId)?.focus({ preventScroll: true });
  // Focus moves by the key itself, at once: the tile becomes the one in hand (its row is always drawn), is brought
  // into view, and takes focus, all before the key's handler returns. Nothing is left pending for a later render.
  const moveTo = (itemId: string): void => {
    kept.current = null;
    flushSync(() => setActive(itemId));
    reveal(itemId);
    focusItem(itemId);
  };

  // ------------------------------------------------------------------------------------ what a new drawing keeps
  // Every drawing, before it is seen, is put in order: the rows just drawn are measured; another kind, group or search
  // starts at the top, and one come back to stands where it was left, but for a search that is typed, which starts at its
  // best match; another view keeps the tile in hand in view, and starts at the top with none; the grid seen again
  // from the details stands where it stood; and rows that only moved (their columns, their heights, items come or gone)
  // leave the tile in hand, or what was seen first, where it was. Then the keyboard: what had it here and was taken out
  // of the page, or drawn anew (a tile, the details, a chip of the last kind's), never leaves it to the page.
  const shown = useRef<Shown<T> | null>(null);
  /** What has the keyboard in the browser, or in the list of every group, a tile by its item: told by its focus, and by its
   *  blur, which nothing taken out of the page has. `waits`: the grid itself, holding it until there is a tile to give it
   *  to. */
  const keyed = useRef<{ el: Element; item: string | null; empty?: boolean; waits?: boolean } | null>(null);
  /** Scrolls so that this place of the grid is the first seen. */
  const scrollTo = (top: number): void => {
    const el = scroller;
    if (!el) return;
    const to = Math.max(0, top + lead());
    if (Math.abs(el.scrollTop - to) >= 1) el.scrollTop = to;
    lastTop.current = el.scrollTop;
  };
  /** To the grid's first row, when it is scrolled past: what stands over it in a low sheet is not brought back. */
  const toTop = (): void => {
    if (sight.top() > 0) scrollTo(0);
    // (Taken shorter, it may be there already, scrolled by the browser.)
    lastTop.current = scroller?.scrollTop ?? 0;
  };
  const showKept = (): void => {
    const k = kept.current;
    const r = k ? rowOf(rows, k.id) : -1;
    if (!k || r < 0 || latest.current.details || room === 0) return;
    const tall = offsets[r + 1]! - offsets[r]!;
    scrollTo(offsets[r]! + (k.into === undefined ? Math.min(0, (tall - sight.height()) / 2) : Math.min(k.into, tall)));
    range.again();
  };
  /** Whether the row r of such a grid is seen at all. */
  const isSeen = (places: readonly number[], r: number, top: number, height: number): boolean => places[r + 1]! > top && places[r]! < top + height;
  settleLatest.current = () => {
    // Scrolled by another element from now on: put in its place as that is drawn (below).
    if (!scroller || shown.current?.low !== low) return;
    showKept();
    // Made lower (a phone's keyboard, a lower window): the tile in hand stays in view, if it was.
    const height = sight.height();
    if (height < seenHeight.current && active !== null && activeRow >= 0 && isSeen(offsets, activeRow, sight.top(), seenHeight.current)) reveal(active);
    seenHeight.current = height;
  };
  useBrowserLayoutEffect(() => {
    const el = scroller;
    if (!el || !pane) return;
    const box = grid.current;
    const seen: { key: string; like: string; height: number }[] = [];
    for (const row of box?.querySelectorAll<HTMLElement>('[data-place]') ?? []) {
      const its = rows[Number(row.getAttribute('data-place'))];
      if (its) seen.push({ key: its.key, like: its.like, height: row.offsetHeight });
    }
    setHeights((now) => learn(now, at, seen));

    const was = shown.current;
    const said = emptyEl.current;
    shown.current = { scope, query, view, at, low, lead: lead(), rows, offsets, details, said };
    const another = was !== null && was.scope !== scope;
    if (asked && !details) setDetails(null);

    // The tile in hand is gone from where it was: the one beside it is in hand. In a place come back to, the one it was
    // left with, as it comes; the keyboard goes to the one seen first there when there is none.
    const place = another && (!query || was.query === query) ? left.get(scope) : undefined;
    const taken = place ? place.hand : was && !another && active !== null && activeRow < 0 ? beside(was.rows, active, rows) : null;
    if (taken !== null) setActive(taken);
    const hand = [taken, activeRow < 0 ? (another ? place : kept.current)?.id : null].find((its) => its && rowOf(rows, its) >= 0) ?? current;

    // Where the grid stands. What was seen first of it: a grid taken shorter than it was scrolled to has been scrolled by
    // the browser, and a sheet turned low or tall is scrolled by another element, from nothing.
    const turned = was !== null && was.low !== low;
    const now = turned ? lastTop.current : el.scrollTop >= el.scrollHeight - el.clientHeight - 1 ? Math.max(el.scrollTop, lastTop.current) : el.scrollTop;
    const top = now - (was?.lead ?? 0);
    const tall = sight.height();
    if (another) {
      // Where the last one is left: the grid stands behind its details where it stood. One come back to and passed by before
      // what was seen of it had come is left as it was the last time.
      const passed = kept.current?.into !== undefined && rowOf(was.rows, kept.current.id) < 0;
      const stood = was.details ? (was.offsets[rowOf(was.rows, was.details.id)] ?? 0) - was.details.under : top;
      const r = rowAt(was.offsets, stood);
      const from = was.rows[r]?.kind === 'head' ? r + 1 : r;
      const row = was.rows[from];
      if (!passed) left.set(was.scope, { id: stood > 0 && row?.kind === 'items' ? row.items[0]!.id : null, into: stood - (was.offsets[from] ?? 0), hand: inHand?.scope === was.scope ? inHand.id : null });
      if (!kept.current?.opening) kept.current = place?.id ? { id: place.id, into: place.into } : null;
      toTop();
    } else if (details) {
      // The details are read from their top, right under the search: what stands over the grid of a low sheet, in view or
      // not, would leave them no room. So are those open as a phone is turned.
      if (!was?.details || turned) scrollTo(0);
    } else if (was?.details) {
      const r = rowOf(rows, was.details.id) >= 0 ? rowOf(rows, was.details.id) : hand === null ? -1 : rowOf(rows, hand);
      if (r >= 0) scrollTo(offsets[r]! - was.details.under);
      if (r >= 0 && was.details.at !== at && hand !== null) reveal(hand);
    } else if (was && was.view !== view) {
      if (activeRow >= 0) kept.current = { id: active! };
      else toTop();
    } else if (was && !(kept.current && rowOf(rows, kept.current.id) >= 0) && (turned || was.offsets !== offsets)) {
      const held = activeRow >= 0 ? rowOf(was.rows, active!) : -1;
      const inView = held >= 0 && isSeen(was.offsets, held, top, tall);
      if (turned || was.at !== at) relaid.current = true;
      // From the very top nothing is scrolled for what came above, but to show the tile in hand.
      const from = inView ? held : rowAt(was.offsets, top);
      const row = was.rows[from];
      const its = top <= 0 || !row ? -1 : inView ? activeRow : row.kind === 'items' ? rowOf(rows, row.items[0]!.id) : rows.findIndex((x) => x.key === row.key);
      if (its >= 0) scrollTo(offsets[its]! + (inView ? top - was.offsets[from]! : Math.min(top - was.offsets[from]!, offsets[its + 1]! - offsets[its]!)));
      if (inView && (relaid.current || top <= 0)) reveal(active!);
    }
    if (kept.current && rowOf(rows, kept.current.id) >= 0) {
      if (kept.current.into === undefined && active !== kept.current.id) setActive(kept.current.id);
      showKept();
    }
    // What is said of nothing there is seen whole as it comes: what stands over it in a low sheet goes as far as that
    // takes, no further.
    if (said && (another || turned || was?.said !== said)) {
      const whole = Math.min(0, said.offsetHeight - sight.height());
      if (sight.top() < whole) scrollTo(whole);
    }
    if (another || turned || was?.offsets !== offsets || was?.details !== details) range.again();
    if (naming !== null && open?.id !== naming && !itemOf(naming)) setNaming(null);

    // A menu or a dialog opened from a thing that is gone as it closes gives the keyboard to the one in its place.
    const inPlace = (): HTMLElement | null => (details ? detailsEl.current : (hand === null ? null : tileAt(hand)) ?? box ?? (touch ? pane : field.current));
    for (const place of [box, pane, bodyEl.current]) if (place) inItsPlace.set(place, inPlace);

    // The keyboard: on the tile in hand (in another place, its first). What nothing found showed gives it to the search.
    const had = keyed.current;
    const page = el.ownerDocument;
    const now$ = page.activeElement;
    const nowhere = !now$ || now$ === page.body;
    if (turned && nowhere) {
      // Its title is drawn in another place now, and what went with the old one gives the keyboard to it.
      bodyEl.current?.closest('.pu-sheet')?.querySelector<HTMLElement>('.pu-sheet__title')?.focus({ preventScroll: true });
      return;
    }
    // Taken by something else meanwhile, or nothing here had it.
    if (!had || (!nowhere && now$ !== had.el)) return;
    const lost = !had.el.isConnected;
    if (details) {
      if (lost) detailsEl.current?.focus({ preventScroll: true });
      return;
    }
    // (A place come back to, whose things are still to come, is waited for.)
    const to = loading || (kept.current?.into !== undefined && rowOf(rows, kept.current.id) < 0) ? null : hand;
    if (!(lost || (another && had.item !== null) || (had.waits && to !== null))) return;
    if (had.empty) {
      (touch ? pane : field.current)?.focus({ preventScroll: true });
      return;
    }
    const tile = to === null ? undefined : tileAt(to);
    if (tile) tile.focus({ preventScroll: true });
    // Nothing there yet, or nothing found: the grid itself keeps the keys (another kind, another view, ↓ to its first
    // tile), or the search. (A tile not drawn yet has just been taken in hand: it is drawn at once after this.)
    else if (to === null) {
      const holds = box ?? (touch ? pane : field.current);
      holds?.focus({ preventScroll: true });
      if (holds && holds === box) keyed.current = { el: box, item: null, waits: true };
    }
  });

  // ------------------------------------------------------------------------------- adding, details, bookmarks

  const whyComing = (item: T): string => (typeof item.coming === 'string' ? item.coming : comingWord);
  const doc = (): Document | undefined => scroller?.ownerDocument;
  /** Stops what comes with the same act once this one has changed what is under it: a double press's second, a held key's
   *  repeats. */
  const guardRest = (by?: ReactMouseEvent | ReactKeyboardEvent): void => {
    if (!by) return;
    if ('key' in by) guardHeldKey(by.nativeEvent);
    else guardSecondPress(by.nativeEvent);
  };
  /** Why it cannot be added now; null when it can. */
  const whyNot = (item: T): string | null => (item.coming ? null : latest.current.props.whyNot?.(item) || null);
  /** Says once why what was just asked of a thing is not done. */
  const note = (item: T, why: string, told = false): void => {
    setNoted({ id: item.id, why, told });
    announce(`${item.name}, ${why}`, doc());
  };
  /** That, while it is so: as the application answered, or as what was asked for is still off for that reason. */
  const notedOf = (item: T, off?: readonly unknown[]): string | null => (noted?.id === item.id && (noted.told || (off ?? [whyNot(item)]).includes(noted.why)) ? noted.why : null);
  useEffect(() => {
    if (!noted) return;
    const timer = setTimeout(() => setNoted(null), NOTED_MS);
    return () => clearTimeout(timer);
  }, [noted]);
  const add = (item: T, keepOpen: boolean, by?: ReactMouseEvent | ReactKeyboardEvent): void => {
    if (item.coming) {
      announce(`${item.name}, ${whyComing(item)}`, doc());
      return;
    }
    const why = whyNot(item);
    if (why) {
      guardRest(by);
      note(item, why);
      return;
    }
    const where = doc();
    const sound = heard.now();
    guardRest(by);
    setNoted(null);
    const answered = (answer: LibraryAnswer): void => {
      if (answer === false) return;
      if (answer?.whyNot) {
        note(item, answer.whyNot, true);
        return;
      }
      if (!item.opens) {
        heard.quiet(sound);
        setAdded(item.id);
      }
      announce(answer?.say ?? (item.opens ? '' : words.added(item.name)), where);
    };
    const answer = latest.current.props.onAdd(item, keepOpen) as LibraryAnswer & Partial<PromiseLike<LibraryAnswer>>;
    if (answer?.then) void answer.then(answered);
    else answered(answer);
  };
  useEffect(() => {
    if (!added) return;
    const timer = setTimeout(() => setAdded(null), ADDED_MS);
    return () => clearTimeout(timer);
  }, [added]);
  /** One of the application's own, on the thing that is large. A toggle may be pressed again at once. */
  const act = (item: T, action: MenuItem, by: ReactMouseEvent | ReactKeyboardEvent): void => {
    if (typeof action.disabled === 'string') note(item, action.disabled);
    if (isOff(action)) return;
    if (action.checked === undefined) guardRest(by);
    action.onSelect?.();
  };
  // One's own: its name, typed in its place, and deleting it.
  const canRename = (item: T): boolean => Boolean(item.own && props.onRename);
  const canDelete = (item: T): boolean => Boolean(item.own && props.onDelete);
  // (The tile it is asked from is in hand: by its key, by its menu, by its details.)
  const startNaming = (item: T): void => {
    // What is typed is seen: by its picture's menu its name may be under the edge, and by F2 all of it.
    if (!details) reveal(item.id);
    setNaming(item.id);
  };
  const named = (item: T, to: string | null, held = false): void => {
    if (to !== null && to !== item.name) {
      latest.current.props.onRename?.(item.id, { value: to, from: item.name, gesture: nextGesture('type'), label: words.rename });
      announce(to, doc());
    }
    // Kept by a press elsewhere, the keyboard still in its field: it stays until that is left.
    if (!held) setNaming((now) => (now === item.id ? null : now));
  };
  /** The last one asked to be deleted, and when: an application that is slow to do it is not asked twice. */
  const going = useRef<{ id: string; at: number } | null>(null);
  const remove = (item: T): void => {
    const now = performance.now();
    if (going.current?.id === item.id && now - going.current.at < HOLD_MOST) return;
    going.current = { id: item.id, at: now };
    const answer: unknown = latest.current.props.onDelete?.(item);
    if (answer === false) going.current = null;
  };
  /** The keys of one's own; whether this was one. */
  const ownKey = (item: T, event: ReactKeyboardEvent, is: (keys: string) => boolean): boolean => {
    const does = canRename(item) && is('F2') ? startNaming : canDelete(item) && is('⌘ ⌫') ? remove : null;
    if (!does) return false;
    event.preventDefault();
    if (!event.repeat) does(item);
    return true;
  };
  const showDetails = (item: T, by?: ReactMouseEvent): void => {
    if (item.coming) {
      announce(`${item.name}, ${whyComing(item)}`, doc());
      return;
    }
    guardRest(by);
    // On the page of one thing no other can be stopped.
    if (heard.now()?.id !== item.id) heard.quiet();
    setActive(item.id);
    setDetails({ id: item.id, scope, under: (offsets[rowOf(rows, item.id)] ?? 0) - sight.top(), at });
  };
  // Back to the grid, at once: the same place, the same tile in hand with focus.
  const back = (): void => {
    const was = latest.current.details;
    if (!was) return;
    flushSync(() => {
      setActive(was.id);
      setDetails(null);
    });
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

  const clear = (): void => {
    setQuery('');
    field.current?.focus();
  };
  // Esc, one thing at a time: the details, then the search; the browser itself last (its layer or its sheet).
  const escape = (): boolean => {
    if (details) {
      back();
      return true;
    }
    if (query) {
      clear();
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

  // The same ones for good: the lines over the grid are told of them, and are not drawn again for each letter typed.
  const onFocus = useCallback((event: { target: EventTarget }): void => {
    const el = event.target as Element;
    keyed.current = { el, item: el.closest('[data-item]')?.getAttribute('data-item') ?? null, empty: el.closest('.pu-librarybrowser__empty') !== null };
  }, []);
  const onBlur = useCallback((): void => {
    keyed.current = null;
  }, []);

  // A press that closes what stands over the browser (a menu, a list, an overlay of the consumer's) does nothing more:
  // whatever it lands on of the surface the browser is drawn in (its form's head and its scrim too), its click goes no
  // further, however late the application closes that. (Under a modal overlay that surface is inert, the press falls to
  // the page round it, and the overlay sees to that one itself.) Beside one that says it stays (a palette) it is a press as
  // any other. And when the press lands on what takes no focus, the keyboard goes back to what had it in the browser, not
  // to the page. Heard after the layers have heard it: they listen from before this.
  useEffect(() => {
    const surface = bodyEl.current?.closest('.pu-librarybrowser, .pu-sheet-layer, .pu-popover');
    const page = surface?.ownerDocument;
    const view = page?.defaultView;
    if (!surface || !page || !view) return;
    let last: HTMLElement | null = null;
    const focused = (event: Event): void => {
      last = event.target as HTMLElement;
      // Given back in the middle of a drawing (a menu's sheet as it closes), which React does not hear.
      onFocus(event as { target: EventTarget });
    };
    const pressed = (event: PointerEvent): void => {
      if (!pressedAway(event, bodyEl.current)) return;
      if (surface.contains(event.target as Node | null)) swallowNextClick(view, event.pointerId);
      setTimeout(() => {
        if (last?.isConnected && focusIsIn(page, null)) last.focus({ preventScroll: true });
      }, 0);
    };
    surface.addEventListener('focusin', focused);
    page.addEventListener('pointerdown', pressed, true);
    return () => {
      last = null;
      surface.removeEventListener('focusin', focused);
      page.removeEventListener('pointerdown', pressed, true);
    };
  }, []);

  // The search is said once typing rests, and nothing there once what was chosen is; not while things are still to come.
  const toSay = loading ? '' : !query.trim() ? nothingSaid : first$ ? words.foundFirst(words.found(count), first$.name) : words.found(count);
  useEffect(() => {
    if (!toSay) return;
    const timer = setTimeout(() => announce(toSay, scroller?.ownerDocument), SAY_MS);
    return () => clearTimeout(timer);
  }, [query, toSay]);

  // As the window opens: the search has the keyboard, or the grid (under a finger, whose keyboard is not raised by itself).
  useBrowserLayoutEffect(() => {
    if (asSheet || form !== 'window') return;
    const on = (props.opensOn ?? (touch ? 'grid' : 'search')) === 'search' ? field.current : (grid.current ?? bodyEl.current?.closest<HTMLElement>('[role="dialog"]'));
    on?.focus({ preventScroll: true });
  }, []);

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    if (event.defaultPrevented || isComposed(event.nativeEvent)) return;
    const p = latest.current.props;
    const is = askKeys(event.nativeEvent, event.currentTarget.ownerDocument);
    if (event.key === 'Escape' && (b.form === 'popover' || asSheet)) {
      // A list or a menu opened from the browser is over it: this Esc is that one's.
      if (!isCovered(event.currentTarget) && escape()) {
        event.preventDefault();
        event.stopPropagation();
      }
      return;
    }
    if (is('⌘ F')) {
      event.preventDefault();
      field.current?.focus();
      field.current?.select();
      return;
    }
    const view = VIEWS.findIndex((_, i) => is(`⌘ ${i + 1}`));
    if (view !== -1) {
      event.preventDefault();
      setView(VIEWS[view]!);
      return;
    }
    if (isTyping(event.target)) {
      // ↓ from the search goes to the tiles; in a field of the consumer's (the foot's) it is that field's.
      if (event.target !== field.current || !current) return;
      if (is('↓')) {
        event.preventDefault();
        moveTo(current);
      } else if (first$ && is(ADDS)) {
        event.preventDefault();
        if (!event.repeat) add(first$, event.shiftKey, event);
      }
      return;
    }
    const nth = [1, 2, 3, 4, 5, 6, 7, 8, 9].find((n) => is(String(n)));
    if (nth) {
      const next = p.kinds[nth - 1];
      if (next) {
        event.preventDefault();
        chooseKind(next.id);
      }
      return;
    }
    const likes = p.onLike !== undefined && is('⌘ ↵');
    const enter = likes || is(ADDS);
    const enters = (item: T): void => (likes ? p.onLike!(item) : add(item, event.shiftKey, event));
    const space = is(SPACE);
    if (details && open) {
      const on = event.target as Element;
      // In what the application draws on the page (its picture, its looks, its buttons) these two are that part's own.
      const theirs = on.closest('.pu-librarybrowser__large, .pu-librarybrowser__more') && !on.closest('.pu-librarybrowser__hear');
      if (detailsEl.current?.contains(on) && !theirs && ownKey(open, event, is)) return;
      // A slider in the page (a before and after) has the arrows and no use for these two; ↵ on a look chosen adds it.
      const its = on === detailsEl.current ? 'page' : detailsEl.current?.contains(on) ? on.getAttribute('role') : null;
      const pressed = enter || space;
      const ours = its === 'page' || its === 'slider' || (its === 'radio' && enter);
      if (pressed && !ours) return;
      const action = p.actions?.(open).find((a) => a.keys !== undefined && is(a.keys, a.otherKeys));
      const marks = is('B') && onBookmark !== undefined;
      if (!action && !marks && !pressed) return;
      event.preventDefault();
      if (event.repeat) return;
      if (action) {
        act(open, action, event);
        return;
      }
      if (marks) {
        bookmark(open);
        return;
      }
      if (enter) enters(open);
      else if (plays(open) && !event.shiftKey) heard.press(open);
      else back();
      return;
    }
    const arrow = is(WALKS);
    if (event.target === grid.current) {
      // The grid has the keys itself while it has no tile to give them to.
      if (!arrow || !current) return;
      event.preventDefault();
      moveTo(current);
      return;
    }
    const tile = (event.target as Element).closest?.('[data-item]');
    const itemId = tile?.getAttribute('data-item');
    const item = itemId ? itemOf(itemId) : undefined;
    if (!item || !tile || ownKey(item, event, is)) return;
    // A button of the tile's own lets ↵ go on with ⌘ or ⌃ held: it is a command's, and not the tile's.
    if (likes && (event.target as Element).closest('.pu-librarybrowser__acts, .pu-librarybrowser__take')) return;
    if (enter) {
      event.preventDefault();
      // Held, it adds once.
      if (!event.repeat) enters(item);
    } else if (space) {
      event.preventDefault();
      if (event.repeat) return;
      if (plays(item) && !event.shiftKey) heard.press(item);
      else showDetails(item);
    } else if (is('B') && onBookmark) {
      event.preventDefault();
      if (!event.repeat) bookmark(item);
    } else if (arrow) {
      event.preventDefault();
      const to = walk(rows, item.id, event.key, isRtl(tile));
      if (to && to !== item.id) moveTo(to);
    }
  };
  /** ↵ on a look chosen in the details adds the thing. Heard on its way down: the looks keep the keys that press them. */
  const onKeyDownCapture = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    const on = event.target as Element;
    if (details && detailsEl.current?.contains(on) && on.getAttribute('role') === 'radio' && askKeys(event.nativeEvent, on.ownerDocument)(ADDS)) onKeyDown(event);
  };

  // ---------------------------------------------------------------------------------------------- the parts

  /** ↑ ↓, Home and End on the rail, which is one stop: the next kind opens at once and has the keyboard, as where they are
   *  chips. (1 to 9 reach the first nine from anywhere.) */
  const onRail = (event: ReactKeyboardEvent<HTMLElement>): void => {
    const at = kinds.findIndex((k) => k.id === kind);
    const last = kinds.length - 1;
    const is = askKeys(event.nativeEvent, event.currentTarget.ownerDocument);
    const to = is('↑') ? Math.max(0, at - 1) : is('↓') ? Math.min(last, at + 1) : is('Home') ? 0 : is('End') ? last : -1;
    if (to < 0) return;
    event.preventDefault();
    if (to !== at) chooseKind(kinds[to]!.id);
    event.currentTarget.querySelectorAll('button')[to]!.focus();
  };
  // The kinds as chips are words with their counts; their icons are the rail's.
  const kindChips = useMemo(() => kinds.map(({ id: k, label, count: n, hue }) => ({ id: k, label, ...(n === undefined ? {} : { count: n }), ...(hue ? { hue } : {}) })), [kinds]);
  // One kind is no choice, and its name is said already: by the title, by the search, by its groups.
  const kindsNav =
    asSheet || form === 'popover'
      ? kinds.length > 1
        ? createElement(ChipLine, { label: words.kinds, options: kindChips, chosen: kind, words, onChoose: chooseKind })
        : null
      : kinds.length > 1
        ? createElement(
            'nav',
            { className: 'pu-librarybrowser__rail', 'aria-label': words.kinds, onKeyDown: onRail },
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
                    ...pressKeys,
                    'aria-current': k.id === kind ? 'true' : undefined,
                    'aria-label': k.label,
                    tabIndex: k === (kindNow ?? kinds[0]) ? 0 : -1,
                    'data-pu-kind-hue': k.hue ? String(k.hue) : undefined,
                    onClick: () => chooseKind(k.id),
                  },
                  createElement('span', { className: 'pu-librarybrowser__icon', 'aria-hidden': true }, drawKindIcon(k.icon)),
                  createElement('span', { className: 'pu-librarybrowser__label' }, k.label),
                  k.count !== undefined ? createElement('span', { className: 'pu-librarybrowser__count' }, words.count(k.count)) : null,
                ),
              }),
            ),
          )
        : null;

  const placeholder = props.placeholder ?? words.search(kindNow?.label ?? words.library);
  // A search of every kind says nothing of one kind's groups and filters. A popover's filters are the consumer's to draw.
  const strip = chips && !everywhere ? createElement(Groups, { key: kind, label: words.groups, options: chips, chosen: group, words, onChoose: chooseGroup, onFocus, onBlur }) : null;
  const tools = props.tools === undefined || props.tools === null || props.tools === false ? null : createElement('div', { className: 'pu-librarybrowser__tools' }, props.tools);
  // The switch of view: at the end of the line of chips and tools; where the open kind has neither, or in a sheet, at the end
  // of the search's own row. A search of every kind takes the chips away and not their line: the switch stands where it stood.
  const views = form === 'popover' ? null : createElement(ViewSwitch, { view, words, onView: chooseView });
  const viewsBySearch = asSheet || !(chips || tools) ? views : null;
  const viewsInBar = viewsBySearch ? null : views;
  const head = createElement(
    'div',
    { ref: headEl, className: 'pu-librarybrowser__head' },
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
          choosing();
          setQuery(event.target.value);
        },
      }),
      query ? createElement(IconButton, { icon: CloseIcon, label: words.clear, tabIndex: -1, onClick: clear }) : null,
    ),
    viewsBySearch,
    // A sheet has its own, and so has a popover with a title.
    asSheet || (form === 'popover' && props.title !== undefined) ? null : createElement(IconButton, { icon: CloseIcon, label: words.close, keys: 'Esc', onKeyDownCapture: pressOnce, onClick: () => b.close('button') }),
  );

  // What narrows the grid may be away while one thing is large. The controls are of how a thing is drawn: they stay.
  const alone = Boolean(details && props.detailsAlone);
  const bar = !alone && (strip || tools || viewsInBar) ? createElement('div', { className: 'pu-librarybrowser__bar' }, strip ?? createElement('span', { className: 'pu-librarybrowser__grow' }), tools, viewsInBar) : null;
  const cuts = !alone && filters && form === 'window' && !everywhere ? createElement(Filters, { key: kind, filters, by: filterBy, folded: asSheet && filters.length > 1, words, onChoose: chooseFilter }) : null;
  const controls = props.controls?.items.length && !everywhere ? createElement(Controls, { key: `${kind} controls`, own: props.controls }) : null;
  const titleRow = low && asSheet
    ? createElement(
        'div',
        { className: 'pu-librarybrowser__titlerow' },
        createElement('span', null),
        createElement('div', { ...headingOf(2), className: 'pu-sheet__title', tabIndex: -1, dir: 'auto' }, b.title),
        createElement('button', {
          type: 'button',
          className: 'pu-sheet__done',
          ...pressKeys,
          // As the sheet's own Done: what is being typed is left first, so it is kept.
          onClick: (event: ReactMouseEvent<HTMLButtonElement>) => {
            leaveFocus(event.currentTarget.closest<HTMLElement>('.pu-sheet'));
            b.close('button');
          },
        }, doneWord),
      )
    : null;

  const tileOf = (shape: Shape, item: T): ReactNode =>
    createElement(LibraryTile<T>, {
      key: item.id,
      item,
      kindLabel: kindLabel(item.kind),
      stop: item.id === current,
      isOn: item.id === on?.id,
      isFirst: item.id === first$?.id,
      plays: plays(item),
      playing: plays(item) && playing === item.id,
      shape,
      touch,
      added: added === item.id,
      bookmarked: Boolean(bookmarks?.has(item.id)),
      canBookmark: Boolean(onBookmark),
      words,
      coming: item.coming ? whyComing(item) : null,
      why: whyNot(item),
      noted: notedOf(item),
      renaming: naming === item.id && !details && canRename(item),
      lines: props.menu ? props.menu(item) : [],
      renderPicture,
      onFocus: () => {
        if (kept.current?.id !== item.id) kept.current = null;
        setActive(item.id);
      },
      onPress: (event) => {
        if (plays(item)) heard.press(item);
        else if (touch && !item.opens && props.tap !== 'add') showDetails(item, event);
        else add(item, false, event);
      },
      onHear: () => heard.press(item),
      onAdd: (keepOpen, event) => add(item, keepOpen, event),
      onDetails: () => showDetails(item),
      onBookmark: () => bookmark(item),
      onNamed: (to, held) => named(item, to, held),
      goesOn,
      ...(canRename(item) ? { onRename: () => startNaming(item) } : {}),
      ...(canDelete(item) ? { onDelete: () => remove(item) } : {}),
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
          { key: row.key, role: 'row', 'aria-rowindex': r + 1, className: 'pu-librarybrowser__row pu-librarybrowser__row--head', 'data-row': 'head', 'data-place': r, 'data-over': row.over || undefined, 'data-under': s.under ? '' : undefined, style: { top } },
          createElement(
            'div',
            { role: 'rowheader', 'aria-colspan': cols, className: 'pu-librarybrowser__group' },
            row.over && s.under ? createElement('span', { className: 'pu-librarybrowser__under' }, s.under) : null,
            createElement('span', { className: 'pu-librarybrowser__groupname' }, s.label),
            createElement('span', { className: 'pu-librarybrowser__count' }, words.count(s.items.length)),
            s.about ? createElement('span', { className: 'pu-librarybrowser__groupabout' }, s.about) : null,
          ),
        ),
      );
    } else {
      rowEls.push(
        createElement(
          'div',
          { key: row.key, role: 'row', 'aria-rowindex': r + 1, className: 'pu-librarybrowser__row', 'data-row': 'items', 'data-place': r, 'data-shape': row.shape, style: { top, '--pu-librarybrowser-cols': String(row.cols) } as CSSProperties },
          row.items.map((item) => tileOf(row.shape, item)),
        ),
      );
    }
  }

  const notFound =
    !loading && query.trim() && count === 0
      ? createElement(
          'div',
          { ref: emptyEl, className: 'pu-librarybrowser__empty' },
          createElement(SearchIcon, { className: 'pu-librarybrowser__emptyicon' }),
          createElement('p', { className: 'pu-librarybrowser__nothing' }, (searchIn === 'kind' ? words.nothingHere : words.nothingCalled)(query.trim())),
          props.empty ? props.empty(query.trim()) : null,
        )
      : null;
  // Beside the grid, which keeps the keyboard for what may still come.
  const notThere = nothing
    ? createElement(
        'div',
        { ref: emptyEl, className: 'pu-librarybrowser__empty' },
        cutBy.length ? createElement(FilterIcon, { className: 'pu-librarybrowser__emptyicon' }) : null,
        createElement('p', { className: 'pu-librarybrowser__nothing' }, nothingSaid),
        cutBy.length ? createElement(Button, { onClick: showAll, children: words.showAll }) : (props.emptyKind?.(kind) ?? null),
      )
    : null;
  // (A popover is as high as what is in it, and where only the search stays the page scrolls.)
  const fills = form === 'window' && !low;
  const skeletons = loading
    ? createElement(
        'div',
        { className: 'pu-librarybrowser__row pu-librarybrowser__row--coming', 'aria-hidden': true, 'data-row': 'items', 'data-shape': base, style: { '--pu-librarybrowser-cols': String(cols) } as CSSProperties },
        // As many as fill the window at the least height of each; what is over that is cut (the grid is then as high as its pane).
        Array.from({ length: Math.max(cols, 2) * (fills ? COMING[base] : 2) }, (_, i) =>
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
      'aria-colcount': sections.reduce((n, s) => Math.max(n, colsOf(shapeOf(s))), cols),
      'aria-busy': loading || undefined,
      'data-view': view,
      tabIndex: -1,
      hidden: details ? true : undefined,
      'data-fills': (loading && fills) || undefined,
      style: { height: loading ? undefined : offsets[offsets.length - 1] },
    },
    loading ? skeletons : rowEls,
  );

  const detailsView = open
    ? createElement(Details<T>, {
        item: open,
        from: fromOf(open),
        bookmarked: Boolean(bookmarks?.has(open.id)),
        plays: plays(open),
        playing: plays(open) && playing === open.id,
        words,
        touch,
        renderPicture,
        renderDetails: props.renderDetails,
        renderMore: props.renderMore,
        refEl: detailsEl,
        onBack: back,
        onHear: () => heard.press(open),
        ...(onBookmark ? { onBookmark: () => bookmark(open) } : {}),
        renaming: naming === open.id,
        onNamed: (to, held) => named(open, to, held),
        ...(canRename(open) ? { onRename: () => startNaming(open) } : {}),
      })
    : null;

  // The foot: the consumer's own at its start; at its end what can be done with the thing that is large, else, over the
  // whole window at a desk, the keys of the tile in hand, or why it cannot be added now. In a popover and under a finger it
  // is there for the first two.
  const keysSaid = !touch && form === 'window';
  const inRow = activeRow >= 0 ? rows[activeRow] : undefined;
  const its = inRow?.kind === 'items' ? inRow.items.find((item) => item.id === active) : firstOf(rows);
  const itsWhy = its ? (notedOf(its) ?? whyNot(its)) : null;
  const actions = (open && props.actions?.(open)) ?? [];
  const where = keysSaid || props.foot ? createElement('div', { className: 'pu-librarybrowser__where' }, props.foot) : null;
  const atEnd = open
    ? createElement(DetailsActs, {
        item: open,
        words,
        keys: keysSaid,
        why: whyNot(open),
        said: notedOf(open, actions.map((action) => action.disabled)) ?? whyNot(open),
        actions,
        onAct: (action: MenuItem, event: ReactMouseEvent) => act(open, action, event),
        ...(props.onLike ? { onLike: () => latest.current.props.onLike?.(open) } : {}),
        onAdd: (event: ReactMouseEvent) => add(open, false, event),
      })
    : keysSaid
      ? createElement(
          'div',
          { className: 'pu-librarybrowser__keys', 'aria-hidden': true },
          itsWhy ? createElement('span', { className: 'pu-librarybrowser__why' }, itsWhy) : [createElement(KeyTiles, { key: 'add', keys: '↵', className: 'pu-librarybrowser__key' }), words.keysAdd],
          createElement(KeyTiles, { keys: 'Space', className: 'pu-librarybrowser__key' }),
          !its || !plays(its) ? words.keysDetails : playing === its.id ? words.stop : words.listen,
          createElement(KeyTiles, { keys: 'Esc', className: 'pu-librarybrowser__key' }),
          words.keysClose,
        )
      : null;
  const footEl = where || atEnd ? createElement('div', { ref: footRef, className: 'pu-librarybrowser__foot' }, where, atEnd) : null;

  return createElement(
    LiveLimit,
    { most: liveMost },
    createElement(
      'div',
      { ref: bodyEl, className: 'pu-librarybrowser__body', 'data-form': form, 'data-touch': touch || undefined, 'data-sheet': asSheet || undefined, 'data-low': low || undefined, [ESC_BEFORE_TIPS]: '', ...ownEvents({ onKeyDownCapture, onKeyDown, onFocus, onBlur }) },
      form === 'window' && !asSheet ? kindsNav : null,
      createElement(
        'div',
        { ref: setMain, className: 'pu-librarybrowser__main' },
        titleRow,
        asSheet || form === 'popover' ? kindsNav : null,
        head,
        bar,
        cuts,
        controls,
        createElement('div', { ref: setPane, className: 'pu-librarybrowser__scroll', tabIndex: -1 }, notFound ?? gridEl, notThere, detailsView),
        footEl,
      ),
    ),
  );
}
