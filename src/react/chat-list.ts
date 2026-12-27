'use client';
// ChatList: the other chats, in what a chat's title opens or in a column of a page. A search, New chat, then the chats in
// their groups, each with what it is about and when. They are the application's: nothing is fetched or kept here, and an
// act (another name, a pin, a chat taken away) is told and shows once `chats` come back changed.
//
// - The keyboard stays in the search, and the chat in hand is named by it (aria-activedescendant). So a letter goes to the
//   search by itself, and a word of an input method's too, which is off where the keyboard is in no text.
// - What opens from a chat, its menu or the field for its name, gives the keyboard back to the search, whether that chat is
//   still there or not. That field may not stand inside an option: it is laid over the row.
// - Two thousand are drawn in part (useVirtualRows), each group a list of its own in one scroller.
// - The buttons over a row are the pointer's. Under a finger they are lines of the menu that a hold opens.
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
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type Ref,
  type RefObject,
} from 'react';
import { CloseIcon, PenIcon, PinIcon, PlusIcon, SearchIcon, TrashIcon } from '../icons/icons.ts';
import { announce } from './announce.ts';
import { pressKeys } from './button.ts';
import { rowAfter, rowsFound, rowsOf, sectionsOf, type ChatGroup, type ChatRow, type ChatSection, type ChatSummary } from './chat-list-model.ts';
import { useChatMessages, type ChatMessages } from './chat-messages.ts';
import { neverTheBrowsers } from './choice.ts';
import { isComposed } from './composed.ts';
import { ChatListContext } from './composer-housing.ts';
import { useTouchScope } from './density.ts';
import { IconButton } from './icon-button.ts';
import { ariaKeys, useKeyPlatform } from './key-hint.ts';
import { KeyHint } from './key-tiles.ts';
import { RenameField } from './rename-field.ts';
import { keyboardOf, matchKeys } from './match-keys.ts';
import { MayBeCut } from './may-be-cut.ts';
import { typedFieldAt } from './menu-host.ts';
import type { MenuEntry } from './menu.ts';
import { isMenuKey, placeAt, useOwnMenu, type OwnMenu } from './part-menu.ts';
import { goesNoFurther, joinRefs, ownEvents, useBrowserLayoutEffect } from './parts.ts';
import { guardHeldKey, guardSecondPress, pressOnce } from './second-press.ts';
import { Spinner } from './spinner.ts';
import { keepsKey } from './text-keys.ts';
import { Tooltip } from './tooltip.ts';
import { useLatest } from './use-pointer-drag.ts';
import { useVirtualRows } from './use-virtual-rows.ts';

export type { ChatGroup, ChatSummary } from './chat-list-model.ts';

export type ChatListProps = {
  /** The chats, those of a group in the order they are drawn in. */
  chats: readonly ChatSummary[];
  /** The groups in their order. One with no chat in it is not drawn; a chat of none of them stands last, under no label.
   *  Chats that were deleted and can be had back are a group of your own ("Deleted"), with a line in `menu` that does it. */
  groups: readonly ChatGroup[];
  /** The chat that is open now. */
  current?: string | null;
  onOpen(id: string): void;
  /** Left out, there is no New chat. */
  onNew?(): void;
  /** Told of the name as it was typed, without the room round it; not of an empty one, nor of the one it has. A double click
   *  on a name writes it, or its pencil, F2 and its menu; under a chat's title, where the first press opens the chat and
   *  closes the list, only those three do. */
  onRename?(id: string, title: string): void;
  /** Ask before you take it away, if you like: the chat stands in the list until it is in `chats` no longer. */
  onDelete?(id: string): void;
  onPin?(id: string, pinned: boolean): void;
  query?: string;
  defaultQuery?: string;
  onQuery?(query: string): void;
  /** What a search leaves. Default: every word of it is in the title or in `about`, whatever its case and accents. */
  filter?(chat: ChatSummary, query: string): boolean;
  /** More lines for a chat's menu, after its own. */
  menu?(chat: ChatSummary): readonly MenuEntry[];
  /** They are still coming: skeleton rows stand where they will be. Those that are here already stay. */
  loading?: boolean;
  /** Its name to assistive technology. Default "Chats". */
  label?: string;
  ref?: Ref<HTMLDivElement>;
};

/** How many are found is said once the typing has rested this long. */
const SAY_MS = 500;
/** Up to this many are all drawn. */
const ALL = 40;
const EITHER_SIDE = 5;
const COMING = 6;
const ICONS = { pin: PinIcon, rename: PenIcon, delete: TrashIcon };
/** The lines of a chat's menu; the buttons over it stand in the order Pin, Rename, Delete. */
const LINES = ['rename', 'pin', 'delete'] as const;

export function ChatList(props: ChatListProps): JSX.Element {
  const { chats, groups, onNew, onRename, onDelete, onPin, filter } = props;
  const words = useChatMessages();
  const housing = useContext(ChatListContext);
  const platform = useKeyPlatform();
  const id = useId();
  const root = useRef<HTMLDivElement | null>(null);
  const top = useRef<HTMLDivElement | null>(null);
  const field = useRef<HTMLInputElement | null>(null);
  const body = useRef<HTMLDivElement | null>(null);
  const touch = useTouchScope(() => root.current);
  // What scrolls: the list's own box; in a sheet the sheet's body, whose pull at the top is the sheet's.
  const scroller = useRef<HTMLElement | null>(null);
  useBrowserLayoutEffect(() => {
    scroller.current = body.current!.closest<HTMLElement>('.pu-sheet__body') ?? body.current;
  });

  const [own, setOwn] = useState(props.defaultQuery ?? '');
  const query = props.query ?? own;
  const rows = useMemo(() => rowsOf(chats), [chats]);
  const sections = useMemo(() => sectionsOf(rowsFound(rows, query, filter), groups), [rows, query, filter, groups]);
  const shown = useMemo(() => sections.flatMap((section) => section.rows), [sections]);

  // The chat in hand, for as long as the search says what it said. When it goes, the next one is, else the one before.
  const [hand, setHand] = useState<{ key: string; query: string } | null>(null);
  const was = useRef(shown);
  const latest = useRef(rows);
  latest.current = rows;
  const inHand = hand?.query === query ? (shown.find((row) => row.key === hand.key) ?? rowAfter(hand.key, was.current, shown)) : undefined;
  // The one whose name is being typed. With its row the field goes too.
  const [naming, setNaming] = useState<string | null>(null);
  const named = shown.find((row) => row.key === naming);
  if (naming !== null && !named) setNaming(null);

  const optionId = (row: ChatRow): string => `${id}${encodeURIComponent(row.key)}`;
  const rowEl = (row: ChatRow): HTMLElement | null => body.current?.ownerDocument.getElementById(optionId(row)) ?? null;
  const moved = useRef(false);
  const go = (row: ChatRow | undefined): void => {
    moved.current = row !== undefined;
    setHand(row ? { key: row.key, query } : null);
  };
  useBrowserLayoutEffect(() => {
    was.current = shown;
    if (hand && inHand?.key !== hand.key) setHand(inHand ? { key: inHand.key, query } : null);
    const el = moved.current && inHand ? rowEl(inHand) : null;
    moved.current = false;
    if (el) reveal(scroller.current, top.current, el);
  });

  // How many there are, for whoever cannot see them.
  const asked = query.trim();
  const coming = props.loading && !chats.length;
  const toSay = !asked || coming ? '' : shown.length ? words.chatsCount(shown.length) : words.noneFound(asked);
  useEffect(() => {
    if (!toSay) return;
    const timer = setTimeout(() => announce(toSay, root.current?.ownerDocument), SAY_MS);
    return () => clearTimeout(timer);
  }, [asked, toSay]);

  // ---------------------------------------------------------------------------------------------- the acts
  /** Where the keyboard goes back to. A phone's own is not raised for it. */
  const home = (): HTMLElement | null => (touch ? body.current : field.current);
  const ask = (next: string): void => {
    // The rows keep the room they had, so that nothing jumps with every letter.
    const box = body.current!;
    if (!next) box.style.flexBasis = '';
    else if (!query) box.style.flexBasis = `${box.offsetHeight}px`;
    if (scroller.current) scroller.current.scrollTop = 0;
    setOwn(next);
    if (next !== query) props.onQuery?.(next);
  };
  /** The list has done what it was opened for. A second press, or a key still held, is not for what stands there next. */
  const leave = (by: MouseEvent | KeyboardEvent): void => {
    if (by.type === 'keydown') guardHeldKey(by as KeyboardEvent);
    else if (housing) guardSecondPress(by as MouseEvent);
    housing?.done();
  };
  const open = (row: ChatRow, by: MouseEvent | KeyboardEvent): void => {
    props.onOpen(row.chat.id);
    leave(by);
  };
  const begin = (by: MouseEvent | KeyboardEvent): void => {
    onNew?.();
    leave(by);
  };
  const rename = (row: ChatRow): void => {
    go(row);
    setNaming(row.key);
  };
  const renamed = (row: ChatRow, name: string | null, held = false): void => {
    // (Kept by a press elsewhere, the keyboard still in its field, it stays there until that is left.)
    if (!held) {
      // Ended by a key: the keyboard has gone on before the field goes, which a browser would tell as one that is lost.
      if (body.current?.querySelector('.pu-chatlist__naming :focus')) home()?.focus({ preventScroll: true });
      setNaming(null);
    }
    // (The field may have gone with its chat.)
    if (name && name !== nameOf(row.chat, words) && latest.current.some(({ key }) => key === row.key)) onRename?.(row.chat.id, name);
  };
  /** A name being typed is kept by a press on another chat, as by any that takes the keyboard. */
  const settle = (): void => {
    if (naming === null) return;
    const at = root.current?.ownerDocument.activeElement as HTMLElement | null;
    if (touch) at?.blur();
    else field.current?.focus({ preventScroll: true });
  };

  // ---------------------------------------------------------------------------------------------- the keys
  const menus = useRef(new Map<string, Pick<OwnMenu, 'opens' | 'show'>>()).current;
  const onKeyDown = (event: ReactKeyboardEvent<HTMLElement>): void => {
    const { key, repeat, nativeEvent: native } = event;
    if (event.defaultPrevented || isComposed(native)) return;
    const target = event.target as Element;
    const inField = target === field.current;
    const page = keyboardOf(target.ownerDocument);
    const at = inHand ? shown.indexOf(inHand) : -1;
    /** The key is the list's; held, it is one press. */
    const takes = (act: () => void): void => {
      event.preventDefault();
      if (!repeat) act();
    };
    if (onNew && matchKeys(native, '⇧ ⌘ J', page)) takes(() => begin(native));
    else if (inHand && isMenuKey(event)) {
      const row = rowEl(inHand);
      const menu = menus.get(inHand.key);
      // A row with no menu leaves the key to what is round the list.
      if (row && menu?.opens('keyboard', row)) takes(() => menu.show(placeAt(row), row));
    } else if (inHand && onDelete && !(inField && query) && matchKeys(native, '⌘ ⌫', page)) takes(() => onDelete(inHand.chat.id));
    else if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) {
      // Whatever else is held beside a key, it is the text's or the application's.
    } else if (key === 'ArrowDown' || (key === 'ArrowUp' && inHand)) {
      event.preventDefault();
      if (!inField) field.current?.focus({ preventScroll: true });
      // Up from the first is back in the search.
      go(key === 'ArrowUp' ? shown[at - 1] : (shown[at + 1] ?? inHand));
    } else if (inHand && (key === 'Home' || key === 'End')) {
      event.preventDefault();
      go(shown.at(key === 'Home' ? 0 : -1));
    } else if (inHand && onRename && key === 'F2') takes(() => rename(inHand));
    else if (key === 'Enter' && inField) {
      // What is typed finds a chat, and the first of those is the likeliest.
      const row = inHand ?? (asked ? shown[0] : undefined);
      takes(() => row && open(row, native));
    } else if (key === 'Escape' && query) {
      event.preventDefault();
      guardHeldKey(native);
      ask('');
    }
    // The caret's own keys are the text's again.
    else if (inHand && query && (key === 'ArrowLeft' || key === 'ArrowRight')) go(undefined);
    else if (!inField && key.length === 1 && key !== ' ') field.current?.focus({ preventScroll: true });
    // And what a text does with a key is nothing to the application.
    if (inField && keepsKey(native, page)) goesNoFurther(event);
  };

  // ---------------------------------------------------------------------------------------------- drawing
  const act = (what: Act, row: ChatRow): void => {
    if (what === 'rename') rename(row);
    else if (what === 'pin') onPin?.(row.chat.id, !row.chat.pinned);
    else onDelete?.(row.chat.id);
  };
  const now = useLatest({ act, home, open, settle });
  const [canPin, canRename, canDelete] = [Boolean(onPin), Boolean(onRename), Boolean(onDelete)];
  const list = useMemo<ListWays>(
    () => ({
      words,
      touch,
      menus,
      acts: [...(canPin ? ['pin' as const] : []), ...(canRename ? ['rename' as const] : []), ...(canDelete ? ['delete' as const] : [])],
      more: props.menu,
      optionId,
      act: (what, row) => now.current.act(what, row),
      home: () => now.current.home(),
      open: (row, by) => now.current.open(row, by),
      settle: () => now.current.settle(),
    }),
    [words, touch, menus, canPin, canRename, canDelete, props.menu, id, now],
  );
  const stands = { count: shown.length, current: props.current ?? null, hand: inHand?.key, naming };
  const listId = `${id}list`;
  const rootRef = useMemo(() => joinRefs<HTMLDivElement | null>(root, props.ref), [props.ref]);
  return h(
    'div',
    {
      ref: rootRef,
      className: 'pu-chatlist',
      'data-in-hand': inHand ? '' : undefined,
      // (Not of a menu that stands over it, which is its own.)
      ...ownEvents({
        onKeyDown,
        onContextMenu: (event: ReactMouseEvent<HTMLElement>) => {
          if (!typedFieldAt(event.target as Element)) neverTheBrowsers(event);
        },
      }),
    },
    h(
      'div',
      { ref: top, className: 'pu-chatlist__top' },
      h(
        'label',
        { className: 'pu-chatlist__search' },
        h(SearchIcon, { size: 'sm' }),
        h('input', {
          ref: field,
          type: 'text',
          role: 'combobox',
          className: 'pu-chatlist__field',
          value: query,
          placeholder: words.findChat,
          dir: query ? 'auto' : undefined,
          'aria-label': words.findChat,
          'aria-autocomplete': 'list',
          'aria-expanded': shown.length > 0,
          'aria-controls': shown.length ? listId : undefined,
          'aria-activedescendant': inHand && optionId(inHand),
          autoComplete: 'off',
          autoCapitalize: 'off',
          spellCheck: false,
          enterKeyHint: 'search',
          onChange: (event: { currentTarget: HTMLInputElement }) => ask(event.currentTarget.value),
        }),
        query
          ? h(IconButton, {
              icon: CloseIcon,
              label: words.clearFind,
              tabIndex: -1,
              // The keyboard is left where it is, a phone's too.
              onMouseDown: (event: ReactMouseEvent) => event.preventDefault(),
              onClick: () => ask(''),
            })
          : null,
      ),
    ),
    onNew
      ? h(
          'button',
          { type: 'button', className: 'pu-chatlist__new', ...pressKeys, 'aria-keyshortcuts': ariaKeys('⇧ ⌘ J', platform), onKeyDownCapture: pressOnce, onClick: (event: ReactMouseEvent<HTMLElement>) => begin(event.nativeEvent) },
          h(PlusIcon, { size: 'sm' }),
          h('span', { className: 'pu-chatlist__word' }, words.newChat),
          touch ? null : h('span', { className: 'pu-chatlist__key', 'aria-hidden': true }, h(KeyHint, { keys: '⇧ ⌘ J', look: 'text' })),
        )
      : null,
    h(
      'div',
      // No stop of the keyboard's: the search moves through it.
      { ref: body, className: 'pu-chatlist__body', tabIndex: -1 },
      coming || shown.length
        ? h(
            'div',
            { id: listId, role: 'listbox', className: 'pu-chatlist__rows', 'aria-label': props.label ?? words.chats, 'aria-busy': coming || undefined },
            coming
              ? Array.from({ length: COMING }, (_, i) => h('div', { key: i, className: 'pu-chatlist__row', 'data-index': i, 'data-coming': '', 'aria-hidden': true }, h('span', { className: 'pu-skeleton' }), h('span', { className: 'pu-skeleton' })))
              : sections.map((section, i) => h(Group, { key: section.label === undefined ? '' : `.${section.id}`, section, above: `${i} ${section.from}`, scroller, list, ...stands })),
          )
        : h('p', { className: 'pu-chatlist__none', dir: 'auto' }, asked ? words.noneFound(asked) : words.noChats),
      named ? h(Naming, { key: named.key, name: nameOf(named.chat, words), label: words.rename, row: () => rowEl(named), onEnd: (name, held) => renamed(named, name, held) }) : null,
    ),
  );
}

/** What a chat is called. */
const nameOf = (chat: ChatSummary, words: ChatMessages): string => chat.title.trim() || words.newChat;

/** Brings a row whole into view, with the label over the first of a group. In a sheet the search lies over the rows. */
function reveal(box: HTMLElement | null, search: HTMLElement | null, row: HTMLElement): void {
  if (!box || !search) return;
  const view = box.getBoundingClientRect();
  const { top, bottom } = row.getBoundingClientRect();
  const from = row.dataset['index'] === '0' ? row.closest('.pu-chatlist__group')!.getBoundingClientRect().top : top;
  const over = Math.max(view.top, search.getBoundingClientRect().bottom) - from;
  if (over > 0) box.scrollTop -= over;
  else if (bottom > view.bottom) box.scrollTop += bottom - view.bottom;
}

// ------------------------------------------------------------------------------------------------ the chats of one group

type Act = 'pin' | 'rename' | 'delete';

/** What a row has of its list. It is one thing from one drawing to the next, so a row is drawn anew only for something of
 *  its own: two rows as the hand goes from one to the other. */
type ListWays = {
  words: ChatMessages;
  touch: boolean;
  /** How each chat's menu is opened by the keys, which are the list's. */
  menus: Map<string, Pick<OwnMenu, 'opens' | 'show'>>;
  /** What can be done to a chat. */
  acts: readonly Act[];
  /** The application's own lines for a chat's menu. */
  more: ChatListProps['menu'];
  optionId(row: ChatRow): string;
  act(what: Act, row: ChatRow): void;
  home(): HTMLElement | null;
  open(row: ChatRow, by: MouseEvent): void;
  settle(): void;
};

/** How the list stands. */
type Stands = { count: number; current: string | null; hand: string | undefined; naming: string | null };

type GroupProps = Stands & { section: ChatSection; above: string; scroller: RefObject<HTMLElement | null>; list: ListWays };

function Group({ section, above, scroller, list, count, current, hand, naming }: GroupProps): JSX.Element {
  const { rows, label, from } = section;
  const box = useRef<HTMLDivElement | null>(null);
  // What the keyboard is on stays drawn wherever the list is scrolled.
  const kept = [hand, naming].flatMap((key) => (key == null ? [] : [rows.findIndex((row) => row.key === key)])).filter((i) => i >= 0);
  const drawn = useVirtualRows({ count: rows.length, scroller, list: box, overscan: EITHER_SIDE, threshold: count > ALL ? 0 : ALL, pinned: kept, above });
  return h(
    'div',
    { className: 'pu-chatlist__group', ...(label === undefined ? { role: 'presentation' } : { role: 'group', 'aria-label': label }) },
    label === undefined ? null : h('div', { className: 'pu-chatlist__label', dir: 'auto', 'aria-hidden': true }, label),
    h(
      'div',
      { ref: box, role: 'presentation', ...drawn.listProps },
      drawn.indices.map((i) => {
        const { style, ref } = drawn.rowProps(i);
        const { key, chat } = rows[i]!;
        return h(Row, { key, name: key, chat, i, place: from + i + 1, count, top: style.top as number | undefined, measured: ref, list, current: chat.id === current, hand: key === hand, naming: key === naming });
      }),
    ),
  );
}

// ------------------------------------------------------------------------------------------------ one chat

type RowProps = {
  /** The key it is drawn by. */
  name: string;
  chat: ChatSummary;
  /** Its place in its group, and (from 1) in the list, which holds so many. */
  i: number;
  place: number;
  count: number;
  /** Where it stands in a long list. */
  top: number | undefined;
  measured: ((element: HTMLElement | null) => void) | undefined;
  list: ListWays;
  current: boolean;
  hand: boolean;
  naming: boolean;
};

const Row = memo(function Row({ name: key, chat, i, place, count, top, measured, list, current, hand, naming }: RowProps): JSX.Element {
  const { words, touch, menus } = list;
  const el = useRef<HTMLDivElement | null>(null);
  const row = useMemo<ChatRow>(() => ({ key, chat }), [key, chat]);
  const name = nameOf(chat, words);
  const said: Record<Act, [label: string, keys?: string]> = { pin: [chat.pinned ? words.unpin : words.pin], rename: [words.rename, 'F2'], delete: [words.delete, '⌘ ⌫'] };
  const lines = useMemo(() => {
    const own = LINES.filter((what) => list.acts.includes(what)).map((what): MenuEntry => {
      const [label, keys] = said[what];
      return { id: what, label, ...(keys ? { keys } : {}), ...(what === 'delete' ? { danger: true } : {}), onSelect: () => list.act(what, row) };
    });
    const more = list.more?.(chat) ?? [];
    return [...own, ...(own.length && more.length ? [{ type: 'separator' } as const] : []), ...more];
  }, [list, row]);
  const own = useOwnMenu(el, lines.length ? lines : false, 'chat-row', { name, from: list.home });
  useBrowserLayoutEffect(() => {
    menus.set(key, { opens: own.opens, show: own.show });
    return () => void menus.delete(key);
  }, [menus, key, own.opens, own.show]);
  const rowRef = useMemo(() => joinRefs<HTMLDivElement | null>(el, measured), [measured]);
  /** The button a press began on: one that came only with the press, under a finger, was not pressed. And whether this
   *  row's name was being typed then: such a press keeps that, and is over. */
  const began = useRef<{ act: Element | null; naming: boolean }>({ act: null, naming: false });
  const actAt = (target: EventTarget): HTMLElement | null => (target as Element).closest<HTMLElement>('[data-act]');
  const { onPointerDownCapture, ...handlers } = {
    ...own.handlers,
    onPointerDownCapture: (event: ReactPointerEvent<HTMLElement>) => {
      began.current = { act: actAt(event.target), naming };
    },
    // The keyboard stays where it is.
    onMouseDown: (event: ReactMouseEvent<HTMLElement>) => {
      event.preventDefault();
      list.settle();
    },
    onClick: (event: ReactMouseEvent<HTMLElement>) => {
      const act = actAt(event.target);
      if (act && act === began.current.act) {
        const what = act.dataset['act'] as Act;
        // Another chat comes under the pointer, and is not pressed by the same hand's second press.
        if (what !== 'rename') guardSecondPress(event.nativeEvent);
        list.act(what, row);
      }
      // The second of a double press is no second one.
      else if (event.detail < 2 && !began.current.naming) list.open(row, event.nativeEvent);
    },
    onDoubleClick: (event: ReactMouseEvent<HTMLElement>) => {
      if (!touch && list.acts.includes('rename') && (event.target as Element).closest('.pu-chatlist__name')) list.act('rename', row);
    },
  };
  return h(
    Fragment,
    null,
    h(
      'div',
      {
        ref: rowRef,
        id: list.optionId(row),
        role: 'option',
        className: 'pu-chatlist__row',
        'aria-label': [name, chat.about, chat.when, chat.working && words.chatMarks.working, chat.unread && words.chatMarks.unread].filter(Boolean).join(', '),
        'aria-selected': current,
        'aria-current': current ? 'true' : undefined,
        'aria-setsize': count,
        'aria-posinset': place,
        'data-index': i,
        'data-unread': chat.unread ? '' : undefined,
        'data-working': chat.working ? '' : undefined,
        'data-renaming': naming ? '' : undefined,
        'data-hand': hand ? '' : undefined,
        'data-open': own.open ? '' : undefined,
        style: top === undefined ? undefined : { position: 'absolute', insetInline: 0, top },
        ...own.attributes,
        onPointerDownCapture,
        ...ownEvents(handlers),
      },
      h(
        'span',
        { className: 'pu-chatlist__first' },
        h(MayBeCut, { label: name, children: h('span', { className: 'pu-chatlist__name', dir: 'auto' }, name) }),
        h('span', { className: 'pu-chatlist__mark' }, chat.working ? h(Spinner, { size: 'sm' }) : null),
      ),
      meta(chat),
      list.acts.length && !touch && !naming
        ? h(
            'span',
            { className: 'pu-chatlist__acts', 'aria-hidden': true },
            list.acts.map((what) => {
              const [label, keys] = said[what];
              return h(Tooltip, { key: what, label, ...(keys ? { keys } : {}), kind: 'label', ...(own.open ? { open: false } : {}), children: h('span', { className: 'pu-chatlist__act', 'data-act': what }, h(ICONS[what])) });
            }),
          )
        : null,
    ),
    own.menu,
  );
});

/** What it is about, and when: the first gives way to the second. */
function meta({ about, when }: ChatSummary): ReactNode {
  if (!about && !when) return null;
  return h(
    'span',
    { className: 'pu-chatlist__meta' },
    about ? h('span', { className: 'pu-chatlist__about', dir: 'auto' }, about) : null,
    about && when ? h('span', { className: 'pu-chatlist__point' }, '·') : null,
    when ? h('span', { className: 'pu-chatlist__when', dir: 'auto' }, when) : null,
  );
}

/** The field a chat is given its name in, over its row: beside the list, whose options may hold no field. */
function Naming(props: { name: string; label: string; row(): HTMLElement | null; onEnd(name: string | null, held?: boolean): void }): JSX.Element {
  const field = useRef<HTMLDivElement | null>(null);
  useBrowserLayoutEffect(() => {
    const el = field.current;
    const row = props.row();
    if (!el || !row) return;
    let [x, y] = [0, 0];
    for (let at: HTMLElement | null = row; at && at !== el.offsetParent; at = at.offsetParent as HTMLElement | null) {
      x += at.offsetLeft;
      y += at.offsetTop;
    }
    Object.assign(el.style, { left: `${x}px`, top: `${y}px`, width: `${row.offsetWidth}px`, height: `${row.offsetHeight}px` });
  });
  return h('div', { ref: field, className: 'pu-chatlist__naming' }, h(RenameField, { className: 'pu-layerrow__field', name: props.name, label: props.label, empty: 'cancel', onEnd: props.onEnd }));
}
