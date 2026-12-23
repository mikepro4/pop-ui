'use client';
// KeysSheet: every key of an application over the foot of its editor, in the groups of its table, found by a word or by the key
// itself and narrowed to a place, beside a keyboard on which the keys of the row in hand are lit. It teaches the keys and
// runs none of them.
//
// It is no dialog. The editor over it goes on, and is deaf to its own keys only while the keyboard is in the sheet; a press on
// the editor closes nothing. It is opened and closed by a key of its own, "?", wherever nothing is being typed.
//
// A row is never cut, and never in two lines while the sheet is as wide as it: each column is as wide as its longest row, and
// there are as many columns as fit (columns.ts).
import {
  createElement as h,
  Fragment,
  memo,
  useContext,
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
  type RefObject,
} from 'react';
import { createPortal, flushSync } from 'react-dom';
import { CloseIcon, SearchIcon } from '../icons/icons.ts';
import { announce } from './announce.ts';
import { Chips, FindBeside } from './chips.ts';
import { standInColumns, type Block, type Columns } from './columns.ts';
import { useTouchScope } from './density.ts';
import { DrawnKeyboard } from './drawn-keyboard.ts';
import { followScope, revealIn, scopeAt, watchSize } from './float.ts';
import { focusIsIn, rememberOpener, returnFocus, type Opener } from './focus.ts';
import { IconButton } from './icon-button.ts';
import { formatKeys, saidKeys, type SpokenKeys } from './key-format.ts';
import { usePlatform } from './key-hint.ts';
import { NO_PLACE } from './key-registry.ts';
import { findRows, type KeyRow, type KeyTable } from './key-table.ts';
import { drawTiles } from './key-tiles.ts';
import { useKeyMessages } from './keys-messages.ts';
import { KeysContext, useKeyTable } from './keys-provider.ts';
import { useKeysSheetMessages, type KeysSheetMessages } from './keys-sheet-messages.ts';
import { isComposed, isLetter, namesAsked, type Platform } from './match-keys.ts';
import { typedFieldAt } from './menu-host.ts';
import { useMessages } from './messages-provider.ts';
import { isMenuKey, placeAt, useOwnMenu } from './part-menu.ts';
import { useBrowserLayoutEffect } from './parts.ts';
import { hush } from './quiet-keys.ts';
import { Sheet, SheetSteerContext, type SheetSteer } from './sheet.ts';
import { useKeys } from './use-keys.ts';

export type KeysSheetProps = {
  open: boolean;
  onOpenChange(open: boolean): void;
  /** Default: the KeysProvider's table. While there is none, the shape of what is coming. */
  table?: KeyTable;
  /** The places offered as chips, in order. Default: the table's, but for the one that answers anywhere: its rows show in every
   *  place. */
  places?: readonly string[];
  /** The place it opens on: where the keyboard was. Default: every place. */
  place?: string;
  /** The keyboard drawn beside the keys. Default: while the sheet is 960 px wide or more and two columns of rows stand beside
   *  it (or the one column there is). */
  keyboard?: boolean;
  /** Its own keys, bound at the window. Default "?" and "⌃ ⇧ ?"; false binds none. */
  keys?: readonly string[] | false;
  /** Its name. Default messages.keys.keys. */
  label?: string;
  /** Under the touch scope too (a tablet with a keyboard), as a full sheet. Default false: a phone has no keys. */
  showOnTouch?: boolean;
};

const OWN_KEYS = ['?', '⌃ ⇧ ?'];
const NONE: readonly string[] = [];
/** The least width of the sheet that has room for a keyboard too. */
const WIDE = 960;
/** A search is said once typing rests this long. */
const SAY_MS = 500;

const noSubscribe = (): (() => void) => () => {};
const onClient = (): boolean => true;
const onServer = (): boolean => false;

export function KeysSheet(props: KeysSheetProps): JSX.Element {
  const { open, onOpenChange, keys = OWN_KEYS, showOnTouch = false } = props;
  const words = useKeysSheetMessages();
  const above = useKeyTable();
  const client = useSyncExternalStore(noSubscribe, onClient, onServer);
  const home = useRef<HTMLSpanElement | null>(null);
  const touch = useTouchScope(() => home.current);
  const root = useRef<HTMLElement | null>(null);
  const own = keys || NONE;
  const label = props.label ?? words.keys;
  const offered = !touch || showOnTouch;
  // Its key was pressed, so there is a keyboard, and a search that takes the focus raises none on the screen.
  const keyboard = useRef(false);
  const press = (): void => {
    keyboard.current = true;
    onOpenChange(!open);
  };
  const steer = useMemo<SheetSteer>(() => ({ land: (sheet) => sheet.querySelector(keyboard.current ? '.pu-keyssheet__field' : '.pu-sheet__title') }), []);
  const binding = [{ keys: own, name: label, run: press }];
  useKeys(binding, { enabled: offered });
  // As a sheet it is modal, and only what is bound inside it is heard.
  useKeys(binding, { place: root, enabled: touch && showOnTouch });

  const shared: Shared = { props, table: props.table ?? above, label, words, own, root, touch, close: () => onOpenChange(false) };
  return h(
    Fragment,
    null,
    h('span', { ref: home, hidden: true, 'data-pu-keys-home': '' }),
    !client || !offered
      ? null
      : touch
        ? h(SheetSteerContext.Provider, {
            value: steer,
            children: h(Sheet, {
              detent: open ? 'full' : 'closed',
              onDetent: (next) => {
                if (next === 'closed') shared.close();
              },
              detents: ['full'],
              closable: true,
              modal: true,
              title: label,
              label,
              done: false,
              children: open ? h(Listed, shared) : null,
            }),
          })
        : open
          ? h(AtFoot, { ...shared, home })
          : null,
  );
}

type Shared = {
  props: KeysSheetProps;
  table: KeyTable | null;
  label: string;
  words: KeysSheetMessages;
  own: readonly string[];
  root: RefObject<HTMLElement | null>;
  /** At a desk: the theme, the density, the direction and the language of where it stands, from its first draw. */
  scope?: Record<string, string>;
  touch: boolean;
  close(): void;
};

/** At the end of the body, in the scope of where it stands. What is bound at the window is deaf while the keyboard is in it, and
 *  what had the keyboard as it opened has it again as it closes. */
function AtFoot(o: Shared & { home: RefObject<HTMLElement | null> }): JSX.Element {
  const { root, home } = o;
  const own = useRef(o.own);
  own.current = o.own;
  const doc = home.current?.ownerDocument ?? document;
  const [scope] = useState(() => scopeAt(home.current));
  const [opener] = useState<Opener>(() => {
    const had = doc.activeElement;
    return rememberOpener(had instanceof HTMLElement && had !== doc.body ? had : null);
  });
  useBrowserLayoutEffect(() => {
    const el = root.current!;
    let loud: (() => void) | undefined;
    const entered = (): void => void (loud ??= hush(doc, () => own.current));
    // From one thing in it to another too: it is entered again at once.
    const left = (): void => {
      loud?.();
      loud = undefined;
    };
    el.addEventListener('focusin', entered);
    el.addEventListener('focusout', left);
    // The search has it by now.
    if (el.contains(doc.activeElement)) entered();
    const stop = followScope(() => home.current, el);
    return () => {
      stop();
      el.removeEventListener('focusin', entered);
      el.removeEventListener('focusout', left);
      loud?.();
    };
  }, []);
  useEffect(() => {
    const el = root.current;
    return () => {
      if (focusIsIn(doc, el)) returnFocus(doc, opener);
    };
  }, []);
  return createPortal(h(Listed, { ...o, scope }), doc.body) as unknown as JSX.Element;
}

/** What both forms hold: the search, the places, the keys in their groups; and at a desk its name, Close and the keyboard. */
function Listed(o: Shared): JSX.Element {
  const { props, table, label, words, root, touch } = o;
  const platform = usePlatform();
  const names = useKeyMessages();
  const { close: closeWord } = useMessages();
  const letters = useContext(KeysContext)?.letters ?? true;
  const id = useId();
  const title = useRef<HTMLHeadingElement | null>(null);
  const field = useRef<HTMLInputElement | null>(null);
  const head = useRef<HTMLDivElement | null>(null);
  const body = useRef<HTMLDivElement | null>(null);
  const columns = useRef<HTMLDivElement | null>(null);
  const side = useRef<HTMLDivElement | null>(null);

  const [typed, setTyped] = useState('');
  const looked = typed.trim();
  const [chosen, setChosen] = useState(props.place ?? '');
  const places = props.places ?? table?.places.filter((one) => one !== table.everywhere) ?? NONE;
  const place = places.includes(chosen) ? chosen : '';
  const within = place || places.join('\n');
  // The rows of what is chosen and those that work everywhere, all in the table's order.
  const rows = useMemo(() => {
    const shown = within.split('\n');
    return findRows(table?.rows.filter(({ where }) => where === table.everywhere || shown.includes(where)) ?? [], typed, platform, names);
  }, [table, within, typed, platform, names]);
  const groups = useMemo(() => (table?.groups ?? []).map((name) => ({ name, rows: rows.filter(({ group }) => group === name) })).filter((group) => group.rows.length), [table, rows]);
  const numbers = useMemo(() => new Map(table?.rows.map((row, i) => [row, i])), [table]);

  // The row under the pointer, or the one the arrows moved to. With none its keys are the first's, and no row is marked.
  const [marked, setMarked] = useState<KeyRow | null>(null);
  const hand = useRef<KeyRow | null>(null);
  const take = (row: KeyRow | null): void => {
    hand.current = row;
    setMarked(row);
  };
  const lit = marked && rows.includes(marked) ? marked : groups[0]?.rows[0];
  const said = (row: KeyRow): string => `${row.does}, ${saidKeys(row.keys, platform, row.other, names)}`;
  const rowAt = (target: Element): KeyRow | undefined => table?.rows[Number(target.closest('[data-row]')?.getAttribute('data-row') ?? NaN)];
  const drawnAt = (row: KeyRow): HTMLElement | null => body.current?.querySelector(`[data-row="${numbers.get(row)}"]`) ?? null;
  const show = (what: string): void => {
    setTyped(what);
    take(null);
  };

  // What scrolls: the columns, or under a finger the whole of the sheet, where the head stays over the rows.
  const scroller = (): HTMLElement | null => (touch ? (root.current?.closest('.pu-sheet__body') ?? null) : body.current);
  const reveal = (el: HTMLElement): void => {
    const box = scroller();
    if (!box) return;
    revealIn(box, el);
    if (touch) box.scrollTop -= Math.max(0, head.current!.getBoundingClientRect().bottom - el.getBoundingClientRect().top);
  };
  const step = (by: 1 | -1): void => {
    const all = groups.flatMap((group) => group.rows);
    const row = all[Math.min(all.length - 1, Math.max(0, (hand.current ? all.indexOf(hand.current) : -1) + by))];
    if (!row || row === hand.current) return;
    take(row);
    announce(said(row), root.current?.ownerDocument);
    const el = drawnAt(row);
    if (!el) return;
    // The first of a group comes with the group's name.
    if (!el.previousElementSibling) reveal(el.closest<HTMLElement>('.pu-keyssheet__group')!.firstElementChild as HTMLElement);
    reveal(el);
  };

  const menu = useOwnMenu(
    root,
    [
      {
        id: 'copy',
        label: words.copyKeys,
        onSelect: () => {
          const row = hand.current;
          if (!row) return;
          const written = formatKeys(row.keys, platform, row.other).join(' ');
          // Off a Mac what is held is joined to its key: "Ctrl+[ Ctrl+]".
          void root.current?.ownerDocument.defaultView?.navigator.clipboard?.writeText(platform === 'mac' ? written : written.replace(/\b(Ctrl|Alt|Shift|Win) /g, '$1+')).catch(() => undefined);
        },
      },
    ],
    'keys',
    {
      name: label,
      accepts: (target) => {
        if (typedFieldAt(target)) return false;
        const row = rowAt(target);
        if (row) take(row);
        return hand.current !== null;
      },
      from: () => {
        const at = root.current?.ownerDocument.activeElement as HTMLElement | null;
        return root.current?.contains(at) ? at : field.current;
      },
    },
  );

  const onKeyDown = (event: ReactKeyboardEvent<HTMLElement>): void => {
    if (event.defaultPrevented || isComposed(event.nativeEvent)) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      // Held, the press that emptied the search does not go on to close the sheet.
      if (typed) show('');
      else if (!event.repeat) o.close();
      return;
    }
    if (event.target !== field.current && event.target !== event.currentTarget) return;
    const row = isMenuKey(event) && hand.current ? drawnAt(hand.current) : null;
    if (row) {
      event.preventDefault();
      menu.show(placeAt(row), row);
      return;
    }
    if ((event.key !== 'ArrowDown' && event.key !== 'ArrowUp') || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    step(event.key === 'ArrowDown' ? 1 : -1);
  };

  // Where the pointer was last seen: a row that scrolls in under a pointer that rests is not taken.
  const seen = useRef<{ x: number; y: number } | null>(null);
  const onPointerMove = (event: ReactPointerEvent<HTMLElement>): void => {
    if (event.pointerType === 'touch') return;
    const { clientX: x, clientY: y } = event;
    const moved = event.movementX !== 0 || event.movementY !== 0 || (seen.current !== null && (seen.current.x !== x || seen.current.y !== y));
    seen.current = { x, y };
    const row = moved ? rowAt(event.target as Element) : undefined;
    if (row && row !== hand.current) take(row);
  };

  // ---------------------------------------------------------------------------------------- how it is laid out
  const [beside, setBeside] = useState(props.keyboard ?? true);
  /** The longest row and the most groups since it opened, and what stands between two columns: the keyboard does not come and go
   *  as a search finds more rows and fewer. */
  const seenRows = useRef({ widest: 0, most: 0, gap: 0 });
  /** The groups as they were before the search. */
  const whole = useRef<readonly Block[]>([]);
  const sideWidth = useRef(0);
  const sizes = (): string => [root.current?.offsetWidth, root.current?.offsetHeight, title.current?.offsetWidth].join();
  const laid = useRef('');
  // All that is read is read before anything is written: 344 rows are laid out twice, once to be measured and once to stand.
  const lay = (): void => {
    const all = root.current;
    const box = body.current;
    if (!all?.clientWidth || !box || touch) return;
    laid.current = sizes();
    const list = columns.current;
    const drawn = Array.from(list?.children ?? []) as HTMLElement[];
    // Each group as wide as its longest row, before it is stretched to its column. It is drawn so.
    if (list && !list.hasAttribute('data-measure')) {
      list.toggleAttribute('data-measure', true);
      for (const group of drawn) group.style.minWidth = '';
    }
    const blocks = drawn.map((group): Block => ({ width: group.offsetWidth, height: group.offsetHeight }));
    const since = seenRows.current;
    since.widest = Math.max(since.widest, ...blocks.map(({ width }) => width));
    since.most = Math.max(since.most, blocks.length);
    if (side.current) sideWidth.current = side.current.offsetWidth;
    const styleOf = (el: Element): CSSStyleDeclaration => all.ownerDocument.defaultView!.getComputedStyle(el);
    const px = (value: string): number => parseFloat(value) || 0;
    const pads = styleOf(box);
    const around = px(pads.paddingLeft) + px(pads.paddingRight) + box.offsetWidth - box.clientWidth;
    if (list) since.gap = px(styleOf(list).columnGap);
    const withKeyboard = all.clientWidth - sideWidth.current - around;
    // Beside a single column the words would stand far from their keys, and the rows go on for screens.
    const columnsNeed = since.most > 1 ? 2 * since.widest + since.gap : since.widest;
    const wanted = props.keyboard ?? (all.clientWidth >= WIDE && columnsNeed <= withKeyboard);
    if (wanted !== beside) return setBeside(wanted);
    // One less, for heights that a zoomed page rounds.
    const least = box.clientHeight - px(pads.paddingTop) - px(pads.paddingBottom) - 1;
    let more = false;
    if (list) {
      const room = beside ? withKeyboard : all.clientWidth - around;
      const { gap } = since;
      // A search does not widen the columns: they stay as they were with every row in them.
      if (!looked || !whole.current.length) whole.current = blocks;
      const { wide } = standInColumns(whole.current, room, gap, least);
      const { tall } = standInColumns(blocks.map(({ width, height }) => ({ width: Math.max(width, wide), height })), room, gap, least);
      const long = blocks.some(({ width }) => width > room);
      list.toggleAttribute('data-measure', false);
      list.toggleAttribute('data-long', long);
      list.style.height = long ? '' : `${tall + 1}px`;
      // Written on each group and not on the list, whose every row would take a variable's new value.
      for (const group of drawn) group.style.minWidth = `${wide}px`;
      more = long ? box.scrollHeight > box.clientHeight + 1 : tall > least;
    }
    // With more than it shows it is a stop of ⇥, so that the arrows scroll it.
    if (more) box.tabIndex = 0;
    else box.removeAttribute('tabindex');
  };
  const layNow = useRef(lay);
  layNow.current = lay;
  useBrowserLayoutEffect(() => layNow.current(), [groups, beside, props.keyboard, letters, words]);
  useBrowserLayoutEffect(
    () =>
      watchSize([root.current, title.current], () => {
        // In the same frame, the keyboard's coming or going too.
        if (sizes() !== laid.current) flushSync(() => layNow.current());
      }),
    [],
  );

  // At a desk the search has the keyboard as the sheet opens. A finger's keyboard is not raised by itself.
  useBrowserLayoutEffect(() => {
    if (!touch) field.current?.focus({ preventScroll: true });
  }, []);
  const first = useRef(true);
  useBrowserLayoutEffect(() => {
    const box = first.current ? null : scroller();
    first.current = false;
    if (box) box.scrollTop = 0;
  }, [rows]);
  // What is found is said once typing rests.
  useEffect(() => {
    if (!looked) return;
    const timer = setTimeout(() => announce(rows.length ? words.keysCount(rows.length) : words.noKey(looked), root.current?.ownerDocument), SAY_MS);
    return () => clearTimeout(timer);
  }, [looked, rows, words]);

  // ------------------------------------------------------------------------------------------------ what is drawn
  const find = h(
    'label',
    { key: 'find', className: 'pu-keyssheet__find' },
    h(SearchIcon, { size: 'sm' }),
    h('input', {
      ref: field,
      className: 'pu-keyssheet__field',
      type: 'text',
      role: 'searchbox',
      value: typed,
      placeholder: words.findKey,
      'aria-label': words.findKey,
      'aria-controls': `${id}-keys`,
      autoComplete: 'off',
      spellCheck: false,
      onChange: (event: { currentTarget: HTMLInputElement }) => show(event.currentTarget.value),
    }),
    typed
      ? h(IconButton, {
          icon: CloseIcon,
          label: words.clearFind,
          tabIndex: -1,
          onClick: () => {
            show('');
            field.current?.focus();
          },
        })
      : null,
  );
  const chips = places.length
    ? h(FindBeside.Provider, {
        key: 'places',
        value: true,
        children: h(Chips<string>, {
          label: words.places,
          scroll: true,
          className: 'pu-keyssheet__places',
          options: [{ value: '', label: words.everyPlace }, ...places.map((one) => ({ value: one, label: one }))],
          value: place,
          onCommit: ({ value }) => {
            setChosen(value ?? '');
            take(null);
          },
        }),
      })
    : null;
  const list = !table
    ? h('div', { className: 'pu-keyssheet__columns', 'data-coming': '', 'aria-hidden': true }, COMING)
    : groups.length
      ? h(
          'div',
          { ref: columns, className: 'pu-keyssheet__columns', 'data-measure': touch ? undefined : '' },
          groups.map((group, i) => h(Group, { key: group.name, id: `${id}-${i}`, name: group.name, rows: group.rows, numbers, platform, names, letters, marked: marked && group.rows.includes(marked) ? marked : null })),
        )
      : h('p', { className: 'pu-keyssheet__none' }, h('span', { dir: 'auto' }, words.noKey(looked || place || label)));

  return h(
    Fragment,
    null,
    h(
      touch ? 'div' : 'section',
      {
        ref: root as RefObject<HTMLDivElement>,
        className: 'pu-keyssheet',
        'data-form': touch ? 'sheet' : 'foot',
        'data-state': 'open',
        'data-place': place || undefined,
        'aria-labelledby': touch ? undefined : `${id}-title`,
        'aria-busy': !table || undefined,
        tabIndex: -1,
        [NO_PLACE]: '',
        ...o.scope,
        ...menu.handlers,
        ...menu.attributes,
        // The text's own menu in the search.
        onContextMenu: (event: ReactMouseEvent<HTMLElement>) => {
          if (!typedFieldAt(event.target as Element)) menu.handlers.onContextMenu(event);
        },
        onKeyDown,
      },
      h(
        'div',
        { className: 'pu-keyssheet__main' },
        h(
          'div',
          { ref: head, className: 'pu-keyssheet__head' },
          touch ? null : h('h2', { key: 'title', ref: title, id: `${id}-title`, className: 'pu-keyssheet__title', dir: 'auto' }, label),
          find,
          chips,
          touch ? null : h(IconButton, { key: 'close', className: 'pu-keyssheet__close', icon: CloseIcon, label: closeWord, keys: o.own.find((keys) => letters || !namesAsked(keys, platform).every(isLetter)) ?? 'Esc', onClick: () => o.close() }),
        ),
        letters ? null : h('p', { className: 'pu-keyssheet__letters' }, words.lettersOff),
        h('div', { ref: body, id: `${id}-keys`, className: 'pu-keyssheet__body', onPointerMove }, list),
      ),
      beside && !touch
        ? h(
            'div',
            { ref: side, className: 'pu-keyssheet__side' },
            h(DrawnKeyboard, { platform, keys: lit?.keys ?? '', other: lit?.other }),
            h('p', { className: 'pu-keyssheet__about' }, lit ? h('strong', { className: 'pu-keyssheet__what' }, h('span', { dir: 'auto' }, lit.does)) : null, lit ? (lit.where === table!.everywhere ? words.worksEverywhere : words.worksIn(lit.where)) : null),
          )
        : null,
    ),
    menu.menu,
  );
}

type GroupProps = {
  id: string;
  name: string;
  rows: readonly KeyRow[];
  /** Each row's place in the table. */
  numbers: ReadonlyMap<KeyRow, number>;
  platform: Platform;
  names: SpokenKeys;
  letters: boolean;
  /** The row in hand, when it is one of these. */
  marked: KeyRow | null;
};

/** One list, named by its heading. */
const Group = memo(function Group({ id, name, rows, numbers, marked, ...rest }: GroupProps): JSX.Element {
  return h(
    'div',
    { className: 'pu-keyssheet__group' },
    h('h3', { id, className: 'pu-keyssheet__name' }, h('span', { dir: 'auto' }, name)),
    h(
      'ul',
      { role: 'list', className: 'pu-keyssheet__rows', 'aria-labelledby': id },
      rows.map((row) => h(Row, { key: numbers.get(row), row, number: numbers.get(row)!, marked: row === marked, ...rest })),
    ),
  );
});

const Row = memo(function Row({ row, number, platform, names, letters, marked }: Pick<GroupProps, 'platform' | 'names' | 'letters'> & { row: KeyRow; number: number; marked: boolean }): JSX.Element {
  // Every press it names is a letter's, a figure's or a sign's.
  const asked = letters ? [] : namesAsked(row.keys, platform, row.other);
  const off = asked.length > 0 && asked.every(isLetter);
  return h(
    'li',
    { className: 'pu-keyssheet__row', 'data-row': number, 'data-marked': marked || undefined, 'data-off': off || undefined },
    h('span', { className: 'pu-keyssheet__does', dir: 'auto' }, row.does),
    h('span', { className: 'pu-keyhint pu-keyhint__keys' }, drawTiles(formatKeys(row.keys, platform, row.other), `, ${saidKeys(row.keys, platform, row.other, names)}`)),
  );
});

/** The shape of a table that is not here yet. */
const COMING = [0, 1, 2].map((column) =>
  h(
    'div',
    { key: column, className: 'pu-keyssheet__group' },
    h('div', { className: 'pu-keyssheet__name' }, h('span', { className: 'pu-skeleton' })),
    h(
      'div',
      { className: 'pu-keyssheet__rows' },
      Array.from({ length: 11 }, (_, i) => h('div', { key: i, className: 'pu-keyssheet__row' }, h('span', { className: 'pu-skeleton' }))),
    ),
  ),
);
