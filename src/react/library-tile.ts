'use client';
// One item in the library browser's grid (library-browser.ts): a gridcell of its picture, its name and a line of about.
// What a press does is the browser's to say; the tile keeps its own hover, asks for a live picture while a person is on
// it, and has its own menu. One whose press plays it has a sign that says so, and an Add of its own, always drawn.
import { createElement, useId, useRef, useState, type JSX, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { BookmarkFilledIcon, BookmarkIcon, CheckIcon, PlayIcon, PlusIcon, StopIcon } from '../icons/icons.ts';
import { Button } from './button.ts';
import { IconButton } from './icon-button.ts';
import type { LibraryBrowserProps } from './library-browser.ts';
import { showsAbout, type LibraryItem, type Shape } from './library-model.ts';
import { useLive } from './live-limit.ts';
import type { LookingMessages } from './looking-messages.ts';
import type { MenuEntry } from './menu-lines.ts';
import { isMenuKey, placeAt, useOwnMenu } from './part-menu.ts';
import { ownEvents } from './parts.ts';

type TileProps<T extends LibraryItem> = {
  item: T;
  kindLabel: string;
  stop: boolean;
  /** The thing that is on now. */
  isOn: boolean;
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
  /** Why it cannot be added now, in words; null when it can. And that was just asked, and is said over it. */
  why: string | null;
  noted: boolean;
  lines: readonly MenuEntry[] | false;
  renderPicture: LibraryBrowserProps<T>['renderPicture'];
  onFocus(): void;
  onPress(event: ReactMouseEvent): void;
  onHear(): void;
  onAdd(keepOpen: boolean, event?: ReactMouseEvent): void;
  onDetails(): void;
  onBookmark(): void;
};

/** One item in the grid: a gridcell, its picture flat in its well, its name (a press: the details) and about. */
export function LibraryTile<T extends LibraryItem>(t: TileProps<T>): JSX.Element {
  const { item, words, shape, coming, plays, playing, why } = t;
  const id = useId();
  // A row of small starts holds a picture and a name; the popover's cards too, whose name needs the whole line.
  const small = shape === 'compact' || shape === 'small';
  const cell = useRef<HTMLDivElement | null>(null);
  const [focused, setFocused] = useState(false);
  // The pointer on it: its own, so a pointer that comes and goes draws this tile again and no other.
  const [hot, setHot] = useState(false);
  const { live, ref: liveRef } = useLive(!t.touch && !coming && (hot || focused), { near: true });
  const notAdded = coming ?? why;
  const off = notAdded === null ? {} : { disabled: notAdded };
  const hear = playing ? words.stop : words.listen;
  const own: MenuEntry[] = [
    ...(plays ? [{ id: 'hear', label: hear, keys: 'Space', onSelect: () => t.onHear() }] : []),
    { id: 'add', label: item.opens ? words.open : words.add, keys: '↵', ...off, onSelect: () => t.onAdd(false) },
    ...(item.opens ? [] : [{ id: 'add-keep', label: words.addKeepOpen, keys: '⇧ ↵', ...off, onSelect: () => t.onAdd(true) }]),
    { id: 'details', label: words.details, keys: plays ? '⇧ Space' : 'Space', ...(coming === null ? {} : { disabled: coming }), onSelect: () => t.onDetails() },
    ...(t.canBookmark ? [{ id: 'bookmark', label: t.bookmarked ? words.bookmarked : words.bookmark, keys: 'B', checked: t.bookmarked, onSelect: () => t.onBookmark() }] : []),
  ];
  const more = t.lines === false ? [] : t.lines;
  const owned = useOwnMenu(cell, more.length ? [...own, { type: 'separator' }, ...more] : own, 'library-item', { name: item.name });
  const stopInner = (event: ReactMouseEvent): void => event.stopPropagation();
  // The Add of one that is heard: its word where a line has the room, else its sign.
  const taken = {
    ...off,
    className: 'pu-librarybrowser__take',
    tabIndex: -1,
    keys: '↵',
    onClick: (event: ReactMouseEvent<HTMLButtonElement>) => {
      stopInner(event);
      t.onAdd(false, event);
    },
  };
  const take = t.touch || shape === 'dense' || small ? createElement(IconButton, { ...taken, icon: PlusIcon, label: words.add }) : createElement(Button, { ...taken, tone: 'quiet', children: words.add });
  // Over its picture, or over all of it where that is small.
  const inWell = shape !== 'list' && shape !== 'compact';
  const said = t.noted ? createElement('span', { className: 'pu-librarybrowser__note', 'aria-hidden': true }, why) : null;
  // Its second line: what it is, or why it is not here yet when that was said in words.
  const about = showsAbout(shape) ? ((typeof item.coming === 'string' ? item.coming : item.about) ?? null) : null;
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
      'data-current': t.isOn || undefined,
      'data-coming': coming === null ? undefined : '',
      'data-plays': plays || undefined,
      'data-playing': playing || undefined,
      'aria-current': t.isOn ? 'true' : undefined,
      'aria-disabled': coming === null ? undefined : true,
      'aria-selected': t.stop,
      'aria-labelledby': `${id}-name ${id}-kind`,
      'aria-describedby': [plays && `${id}-hear`, coming !== null && `${id}-coming`, why !== null && `${id}-why`, about !== null && typeof item.coming !== 'string' && `${id}-about`].filter(Boolean).join(' ') || undefined,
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
      // A press on its own Add that is off goes on to here: it asks to add, and is told why not.
      onClick: (event: ReactMouseEvent) => ((event.target as Element).closest('.pu-librarybrowser__take') ? t.onAdd(false, event) : t.onPress(event)),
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
    inWell ? null : said,
    createElement(
      'div',
      { className: 'pu-librarybrowser__meta' },
      createElement(
        'div',
        { className: 'pu-librarybrowser__line' },
        createElement(
          'button',
          { type: 'button', tabIndex: -1, className: 'pu-librarybrowser__name', title: item.name, onClick: (event: ReactMouseEvent) => {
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
          item.facts && shape !== 'compact' ? createElement('span', { className: 'pu-librarybrowser__facts' }, item.facts) : null,
          t.touch || small || coming !== null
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
                shape === 'dense' || plays
                  ? null
                  : createElement(Button, {
                      ...off,
                      tone: 'quiet',
                      tabIndex: -1,
                      keys: '↵',
                      onClick: (event: ReactMouseEvent<HTMLButtonElement>) => {
                        stopInner(event);
                        t.onAdd(false, event);
                      },
                      children: item.opens ? words.open : words.add,
                    }),
              ),
        ),
      ),
      about === null ? null : createElement('span', { id: `${id}-about`, className: 'pu-librarybrowser__about' }, about),
      coming === null ? null : createElement('span', { id: `${id}-coming`, hidden: true }, coming),
      why === null ? null : createElement('span', { id: `${id}-why`, hidden: true }, why),
      plays ? take : null,
      createElement('span', { id: `${id}-kind`, hidden: true }, t.kindLabel),
      plays ? createElement('span', { id: `${id}-hear`, hidden: true }, hear) : null,
    ),
    owned.menu,
  );
}
