'use client';
// One item in the library browser's grid (library-browser.ts): a gridcell of its picture, its name and a line of about.
// What a press does is the browser's to say; the tile keeps its own hover, asks for a live picture while a person is on
// it, and has its own menu. One whose press plays it has a sign that says so, and an Add of its own, always drawn. The
// name of one's own is typed in its place.
import { createElement, useId, useRef, useState, type JSX, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { BookmarkFilledIcon, BookmarkIcon, CheckIcon, PlayIcon, PlusIcon, StopIcon } from '../icons/icons.ts';
import { Button } from './button.ts';
import { IconButton } from './icon-button.ts';
import type { LibraryBrowserProps } from './library-browser.ts';
import { showsAbout, type LibraryItem, type Shape } from './library-model.ts';
import { byPointer } from './lift-guard.ts';
import { useLive } from './live-limit.ts';
import type { LookingMessages } from './looking-messages.ts';
import type { MenuEntry } from './menu-lines.ts';
import { isMenuKey, placeAt, useOwnMenu } from './part-menu.ts';
import { ownEvents } from './parts.ts';
import { RenameField, type Typed } from './rename-field.ts';
import { Tooltip } from './tooltip.ts';

type TileProps<T extends LibraryItem> = {
  item: T;
  kindLabel: string;
  stop: boolean;
  /** The thing that is on now. */
  isOn: boolean;
  /** What ↵ in the search takes. */
  isFirst: boolean;
  /** It is heard: its press plays it. And it is the one heard now. */
  plays: boolean;
  playing: boolean;
  shape: Shape;
  touch: boolean;
  added: boolean;
  bookmarked: boolean;
  canBookmark: boolean;
  words: LookingMessages;
  /** Why it is not here yet, in words; null when it is. */
  coming: string | null;
  /** Why it cannot be added now, in words; null when it can. */
  why: string | null;
  /** It was just asked for and not added: why, said over it. */
  noted: string | null;
  /** Its name is being typed. */
  renaming: boolean;
  lines: readonly MenuEntry[] | false;
  renderPicture: LibraryBrowserProps<T>['renderPicture'];
  onFocus(): void;
  onPress(event: ReactMouseEvent): void;
  onHear(): void;
  onAdd(keepOpen: boolean, event?: ReactMouseEvent): void;
  onDetails(): void;
  onBookmark(): void;
  /** One's own: its name can be typed, and it can be deleted. */
  onRename?(): void;
  onNamed(name: string | null, held?: boolean): void;
  /** The browser's: what is typed goes on in the tile drawn in this one's place, in another row. */
  goesOn: { current: Typed | null };
  onDelete?(): void;
};

/** The bookmark of a thing, as a button that stays pressed. */
export const bookmarkButton = (on: boolean, words: LookingMessages, onClick: (event: ReactMouseEvent) => void, tabIndex = 0): ReactNode =>
  createElement(IconButton, { icon: on ? BookmarkFilledIcon : BookmarkIcon, label: on ? words.bookmarked : words.bookmark, keys: 'B', pressed: on, tabIndex, onClick });

/** Whether a tile's name or its line of about is cut. */
const cutIn = (cell: Element | null): boolean =>
  Array.from(cell?.querySelectorAll('.pu-librarybrowser__word, .pu-librarybrowser__about') ?? []).some((el) => el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1);

/** One item in the grid: a gridcell, its picture flat in its well, its name (a press: the details) and about. */
export function LibraryTile<T extends LibraryItem>(t: TileProps<T>): JSX.Element {
  const { item, words, shape, coming, plays, playing, why, renaming } = t;
  const id = useId();
  // A row of small starts holds a picture and a name; the popover's cards too, whose name needs the whole line.
  const small = shape === 'compact' || shape === 'small';
  const cell = useRef<HTMLDivElement | null>(null);
  const [focused, setFocused] = useState(false);
  // The pointer on it: its own, so a pointer that comes and goes draws this tile again and no other.
  const [hot, setHot] = useState(false);
  // Whether its words are cut, read as it is come to; and whether the pointer is on a control of its own, which tells its name.
  const [cut, setCut] = useState(false);
  const [onOwn, setOnOwn] = useState(false);
  const { live, ref: liveRef } = useLive(!t.touch && !coming && (hot || focused), { near: true });
  const notAdded = coming ?? why;
  const off = notAdded === null ? {} : { disabled: notAdded };
  const hear = playing ? words.stop : words.listen;
  const add = item.opens ? words.open : words.add;
  const own: MenuEntry[] = [
    ...(plays ? [{ id: 'hear', label: hear, keys: 'Space', onSelect: () => t.onHear() }] : []),
    { id: 'add', label: add, keys: '↵', ...off, onSelect: () => t.onAdd(false) },
    ...(item.opens ? [] : [{ id: 'add-keep', label: words.addKeepOpen, keys: '⇧ ↵', ...off, onSelect: () => t.onAdd(true) }]),
    { id: 'details', label: words.details, keys: plays ? '⇧ Space' : 'Space', ...(coming === null ? {} : { disabled: coming }), onSelect: () => t.onDetails() },
    ...(t.canBookmark ? [{ id: 'bookmark', label: t.bookmarked ? words.bookmarked : words.bookmark, keys: 'B', checked: t.bookmarked, onSelect: () => t.onBookmark() }] : []),
    ...(t.onRename ? [{ id: 'rename', label: words.rename, keys: 'F2', onSelect: () => t.onRename?.() }] : []),
  ];
  if (t.lines && t.lines.length) own.push({ type: 'separator' }, ...t.lines);
  if (t.onDelete) own.push({ type: 'separator' }, { id: 'delete', label: words.delete, keys: '⌘ ⌫', danger: true, onSelect: () => t.onDelete?.() });
  // Opened by a finger, it gives the keyboard back to a tile that never had it: that one is in hand from here on.
  const owned = useOwnMenu(cell, own, 'library-item', { name: item.name, before: () => t.onFocus() });
  /** The press on it began while its name was being typed: it keeps the name, and does no more. */
  const named = useRef(false);
  const stopInner = (event: ReactMouseEvent): void => event.stopPropagation();
  // Its Add under the pointer, or always there on one that is heard (`take`): its word where a line has the room, else its
  // sign.
  const addButton = (take = false): ReactNode => {
    const its = {
      ...off,
      className: take ? 'pu-librarybrowser__take' : '',
      tabIndex: -1,
      keys: '↵',
      onClick: (event: ReactMouseEvent) => {
        stopInner(event);
        t.onAdd(false, event);
      },
    };
    return t.touch || shape === 'dense' || small ? createElement(IconButton, { ...its, icon: PlusIcon, label: add }) : createElement(Button, { ...its, tone: 'quiet', children: add });
  };
  const addsUnder = shape !== 'dense' && !plays;
  // Over its picture, or over all of it where that is small (after its words, so it is over their buttons too).
  const inWell = shape !== 'list' && shape !== 'compact';
  const said = t.noted ? createElement('span', { className: 'pu-librarybrowser__note', 'aria-hidden': true }, t.noted) : null;
  // Its second line: what it is, or why it is not here yet when that was said in words.
  const about = showsAbout(shape) ? ((typeof item.coming === 'string' ? item.coming : item.about) ?? null) : null;
  // Its facts end the first line; beside an Add of its own in a narrow tile they begin the second, and its name has the first.
  const facts = item.facts && shape !== 'compact' ? createElement('span', { className: 'pu-librarybrowser__facts' }, item.facts) : null;
  const below = facts !== null && plays && (small || (t.touch && shape !== 'list'));
  // What a rest on it tells, as a tile of Tiles does: its name, and why it is not to be had or what it is. Only where the tile
  // itself does not say all of that.
  const more = coming ?? why ?? item.about;
  const tells = !t.touch && !renaming && !said && !onOwn && (cut || (more ?? null) !== about);
  const tile = createElement(
    'div',
    {
      ref: cell,
      role: 'gridcell',
      className: 'pu-librarybrowser__tile',
      'data-item': item.id,
      'data-hot': hot || undefined,
      'data-added': t.added || undefined,
      'data-live': live || undefined,
      'data-current': t.isOn || undefined,
      'data-first': t.isFirst || undefined,
      'data-coming': coming === null ? undefined : '',
      'data-plays': plays || undefined,
      'data-playing': playing || undefined,
      'data-renaming': renaming || undefined,
      'aria-current': t.isOn ? 'true' : undefined,
      'aria-disabled': coming === null ? undefined : true,
      'aria-selected': t.stop,
      'aria-labelledby': `${id}-name ${id}-kind`,
      'aria-describedby': [plays && `${id}-hear`, coming !== null && `${id}-coming`, why !== null && `${id}-why`, about !== null && typeof item.coming !== 'string' && `${id}-about`].filter(Boolean).join(' ') || undefined,
      tabIndex: t.stop ? 0 : -1,
      ...owned.attributes,
      // Only what happens on the tile itself: a press on a line of its menu (drawn at the end of the body, inside this
      // tile in React's tree) is the menu's, never the tile's add.
      ...ownEvents({
      // While its name is typed, a hold and a right click in the field are the field's.
      ...(renaming ? {} : owned.handlers),
      onPointerDown: (event: ReactPointerEvent<HTMLDivElement>) => {
        named.current = renaming;
        if (!renaming) owned.handlers.onPointerDown(event);
      },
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
        setCut(cutIn(event.currentTarget));
      },
      onPointerOver: (event: ReactPointerEvent<HTMLDivElement>) => setOnOwn((event.target as Element).closest('.pu-librarybrowser__acts, .pu-librarybrowser__take') !== null),
      onPointerLeave: (event: ReactPointerEvent<HTMLDivElement>) => {
        owned.handlers.onPointerLeave(event);
        setHot(false);
        // It may leave by a control of its own.
        setOnOwn(false);
      },
      onFocus: (event: { target: EventTarget; currentTarget: EventTarget }) => {
        if (event.target !== event.currentTarget) return;
        setFocused(true);
        setCut(cutIn(cell.current));
        t.onFocus();
      },
      onBlur: () => setFocused(false),
      // A press on its own Add that is off goes on to here: it asks to add, and is told why not.
      onClick: (event: ReactMouseEvent) => {
        if (named.current && byPointer(event.nativeEvent)) return;
        if ((event.target as Element).closest('.pu-librarybrowser__take')) t.onAdd(false, event);
        else t.onPress(event);
      },
      }),
    },
    createElement(
      'div',
      { className: coming === null ? 'pu-librarybrowser__well' : 'pu-librarybrowser__well pu-skeleton', ref: liveRef },
      coming === null ? createElement('div', { className: 'pu-librarybrowser__picture', 'aria-hidden': true }, t.renderPicture(item, { live, near: true, large: false, playing })) : null,
      plays && !t.added ? createElement('span', { className: 'pu-librarybrowser__hear', 'aria-hidden': true }, createElement(playing ? StopIcon : PlayIcon)) : null,
      t.added ? createElement('span', { className: 'pu-librarybrowser__tick', 'data-pu-round': '', 'aria-hidden': true }, createElement(CheckIcon)) : null,
      inWell ? said : null,
    ),
    createElement(
      'div',
      { className: 'pu-librarybrowser__meta' },
      createElement(
        'div',
        { className: 'pu-librarybrowser__line' },
        renaming
          ? createElement(RenameField, { id: `${id}-name`, className: 'pu-librarybrowser__naming', name: item.name, label: words.rename, onEnd: t.onNamed, goesOn: t.goesOn, of: item.id })
          : createElement(
              'button',
              { type: 'button', tabIndex: -1, className: 'pu-librarybrowser__name', onClick: (event: ReactMouseEvent) => {
                // What only opens something is a whole tile of one act; so is a start, whose name is its picture's caption.
                if (item.opens || shape === 'compact') return;
                stopInner(event);
                t.onDetails();
              } },
              item.isNew ? createElement('span', { className: 'pu-librarybrowser__new', 'data-pu-round': '', 'aria-label': words.isNew }) : null,
              createElement('span', { id: `${id}-name`, className: 'pu-librarybrowser__word' }, item.name),
            ),
        createElement(
          'span',
          { className: 'pu-librarybrowser__end' },
          below ? null : facts,
          t.touch || small || coming !== null || !(t.canBookmark || addsUnder)
            ? null
            : createElement(
                'span',
                { className: 'pu-librarybrowser__acts' },
                t.canBookmark
                  ? bookmarkButton(t.bookmarked, words, (event) => {
                      stopInner(event);
                      t.onBookmark();
                    }, -1)
                  : null,
                addsUnder ? addButton() : null,
              ),
        ),
      ),
      about === null && !below ? null : createElement('span', { id: `${id}-about`, className: 'pu-librarybrowser__about' }, below ? facts : null, below ? ' ' : null, about),
      coming === null ? null : createElement('span', { id: `${id}-coming`, hidden: true }, coming),
      why === null ? null : createElement('span', { id: `${id}-why`, hidden: true }, why),
      plays ? addButton(true) : null,
      createElement('span', { id: `${id}-kind`, hidden: true }, t.kindLabel),
      plays ? createElement('span', { id: `${id}-hear`, hidden: true }, hear) : null,
    ),
    inWell ? null : said,
    owned.menu,
  );
  return createElement(Tooltip, { label: item.name, ...(more ? { more } : {}), kind: 'label', ...(tells ? {} : { open: false }), children: tile });
}
