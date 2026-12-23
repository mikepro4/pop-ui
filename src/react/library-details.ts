'use client';
// One thing of the library browser large, in place of its grid (library-browser.ts): its picture, its name, all that is
// said of it, and under that what the application knows of it (its looks to press, what it is made of). What can be done
// with it stands in the browser's own foot, in view however far the page is scrolled.
import { createElement, isValidElement, useRef, type JSX, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react';
import { BookmarkFilledIcon, BookmarkIcon, ChevronLeftIcon, PlayIcon, StopIcon } from '../icons/icons.ts';
import { Button } from './button.ts';
import { focusIsIn } from './focus.ts';
import { IconButton } from './icon-button.ts';
import type { LibraryBrowserProps, LibraryMoreState } from './library-browser.ts';
import type { LibraryItem } from './library-model.ts';
import { useLive } from './live-limit.ts';
import type { LookingMessages } from './looking-messages.ts';
import type { MenuItem } from './menu-lines.ts';
import { useBrowserLayoutEffect } from './parts.ts';
import { RenameField } from './rename-field.ts';
import { pressOnce } from './second-press.ts';
import { KeyTiles, Tooltip } from './tooltip.ts';

type DetailsProps<T extends LibraryItem> = {
  item: T;
  /** Where it is from: its kind, and its group in it. */
  from: string;
  /** It is heard, and it is the one heard now. */
  plays: boolean;
  playing: boolean;
  bookmarked: boolean;
  words: LookingMessages;
  touch: boolean;
  renderPicture: LibraryBrowserProps<T>['renderPicture'];
  renderDetails: LibraryBrowserProps<T>['renderDetails'];
  renderMore: LibraryBrowserProps<T>['renderMore'];
  refEl: { current: HTMLDivElement | null };
  onBack(): void;
  onHear(): void;
  onBookmark?(): void;
  /** One's own: its name can be typed, and is being typed. */
  onRename?(): void;
  onNamed(name: string | null, held?: boolean): void;
  renaming: boolean;
};

/** One thing large, in place of the grid: Back and its bookmark, its picture live, its name, what it is, and more of it. */
export function Details<T extends LibraryItem>(d: DetailsProps<T>): JSX.Element {
  const { item, words, renderMore } = d;
  const { live, ref: liveRef } = useLive(true, { near: true });
  const state = { live, near: true, large: true, playing: d.playing };
  const text = item.text ?? item.about;
  return createElement(
    'div',
    { ref: d.refEl, role: 'region', 'aria-label': item.name, tabIndex: -1, className: 'pu-librarybrowser__details', 'data-playing': d.playing || undefined },
    createElement(
      'div',
      { className: 'pu-librarybrowser__detailshead', onKeyDownCapture: pressOnce },
      createElement(IconButton, { icon: ChevronLeftIcon, label: words.back, keys: 'Esc', onClick: () => d.onBack() }),
      createElement('span', { className: 'pu-librarybrowser__crumb' }, d.from),
      d.onBookmark
        ? createElement(IconButton, {
            icon: d.bookmarked ? BookmarkFilledIcon : BookmarkIcon,
            label: d.bookmarked ? words.bookmarked : words.bookmark,
            keys: 'B',
            pressed: d.bookmarked,
            onClick: () => d.onBookmark?.(),
          })
        : null,
    ),
    createElement(
      'div',
      { className: 'pu-librarybrowser__large', ref: liveRef },
      d.renderDetails ? d.renderDetails(item, state) : createElement('div', { className: 'pu-librarybrowser__picture', 'aria-hidden': true }, d.renderPicture(item, state)),
      // A press anywhere on the picture is its press, and leaves the keyboard where it is.
      d.plays
        ? createElement(IconButton, {
            icon: d.playing ? StopIcon : PlayIcon,
            label: d.playing ? words.stop : words.listen,
            keys: 'Space',
            className: 'pu-librarybrowser__hear',
            onMouseDown: (event: ReactMouseEvent) => event.preventDefault(),
            onClick: () => d.onHear(),
          })
        : null,
    ),
    createElement('h2', { className: 'pu-librarybrowser__title' }, d.onRename ? createElement(OwnName, { name: item.name, label: words.rename, renaming: d.renaming, onRename: d.onRename, onNamed: d.onNamed }) : item.name),
    text ? createElement('p', { className: 'pu-librarybrowser__text' }, text) : null,
    item.facts ? createElement('p', { className: 'pu-librarybrowser__facts' }, item.facts) : null,
    renderMore ? createElement(More, { touch: d.touch, render: (state) => renderMore(item, state) }) : null,
  );
}

/** The name of one's own: pressed (F2, from anywhere on the page), it is typed in its place. */
function OwnName(n: { name: string; label: string; renaming: boolean; onRename(): void; onNamed(name: string | null, held?: boolean): void }): JSX.Element {
  const button = useRef<HTMLButtonElement | null>(null);
  /** Begun by the keyboard on the name itself, which has it back at the end; else the page has. */
  const byKey = useRef(false);
  useBrowserLayoutEffect(() => {
    const el = button.current;
    if (el && byKey.current && focusIsIn(el.ownerDocument, null)) el.focus({ preventScroll: true });
    if (el) byKey.current = false;
  }, [n.renaming]);
  if (n.renaming) return createElement(RenameField, { className: 'pu-librarybrowser__naming', name: n.name, label: n.label, onEnd: n.onNamed });
  return createElement(Tooltip, {
    label: n.label,
    keys: 'F2',
    align: 'start',
    children: createElement(
      'button',
      {
        ref: button,
        type: 'button',
        className: 'pu-librarybrowser__rename',
        'aria-keyshortcuts': 'F2',
        onClick: (event: ReactMouseEvent) => {
          byKey.current = event.detail === 0;
          n.onRename();
        },
      },
      n.name,
    ),
  });
}

/** What the application draws under the words. It asks for a place among the live pictures before the large one does (a
 *  part's own effects come before those of what holds it), so where there is one place, the large one has it. */
function More(m: { touch: boolean; render(state: LibraryMoreState): ReactNode }): JSX.Element {
  const { live, ref } = useLive(true, { near: true });
  return createElement('div', { ref, className: 'pu-librarybrowser__more' }, m.render({ live, touch: m.touch }));
}

type ActsProps = {
  item: LibraryItem;
  words: LookingMessages;
  /** The keys are written beside Add: at a desk, over the whole window. */
  keys: boolean;
  /** Why it cannot be added now; and why what was just asked of it is not done. */
  why: string | null;
  noted: string | null;
  actions: readonly MenuItem[];
  onAct(action: MenuItem, event: ReactMouseEvent): void;
  onLike?(): void;
  onAdd(event: ReactMouseEvent): void;
};

/** What can be done with the thing that is large, at the end of the browser's foot: the application's own, and Add. */
export function DetailsActs(a: ActsProps): JSX.Element {
  const { item, words, why } = a;
  // Why Add is off stands beside it, and at a press on another that is off, why that one is.
  const said = a.actions.some((action) => action.disabled === a.noted) ? a.noted : why;
  return createElement(
    'div',
    { className: 'pu-librarybrowser__detailsfoot', onKeyDownCapture: pressOnce },
    said ? createElement('span', { className: 'pu-librarybrowser__why', 'aria-hidden': true }, said) : null,
    a.onLike ? createElement(Button, { tone: 'quiet', keys: '⌘ ↵', onClick: () => a.onLike?.(), children: words.moreLikeIt }) : null,
    a.actions.map((action) => {
      const button = createElement(Button, {
        key: action.id,
        ...(action.danger ? { tone: 'danger' as const } : {}),
        ...(isValidElement(action.icon) ? { icon: action.icon } : {}),
        ...(action.keys === undefined ? {} : { keys: action.keys }),
        ...(action.otherKeys === undefined ? {} : { otherKeys: action.otherKeys }),
        ...(action.checked === undefined ? {} : { pressed: action.checked }),
        disabled: action.disabled ?? false,
        onClick: (event: ReactMouseEvent<HTMLButtonElement>) => a.onAct(action, event),
        children: action.label,
      });
      // One that is off keeps its press to itself: it is heard here, to say why.
      return typeof action.disabled === 'string' ? createElement('span', { key: action.id, className: 'pu-librarybrowser__off', onClick: (event: ReactMouseEvent) => a.onAct(action, event) }, button) : button;
    }),
    createElement(Button, { tone: 'chosen', keys: '↵', ...(item.coming ? { disabled: true } : why ? { disabled: why } : {}), onClick: (event: ReactMouseEvent<HTMLButtonElement>) => a.onAdd(event), children: item.opens ? words.open : words.add }),
    a.keys ? createElement(KeyTiles, { keys: '↵', className: 'pu-librarybrowser__key' }) : null,
  );
}
