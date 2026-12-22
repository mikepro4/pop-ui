'use client';
// One thing of the library browser large, in place of its grid (library-browser.ts).
import { createElement, type JSX, type MouseEvent as ReactMouseEvent } from 'react';
import { ChevronLeftIcon } from '../icons/icons.ts';
import { Button } from './button.ts';
import { IconButton } from './icon-button.ts';
import type { LibraryBrowserProps } from './library-browser.ts';
import type { LibraryItem } from './library-model.ts';
import { useLive } from './live-limit.ts';
import type { LookingMessages } from './looking-messages.ts';
import { pressOnce } from './second-press.ts';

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
  onAdd(event: ReactMouseEvent): void;
};

/** One thing large, in place of the grid: Back, its picture live, its name, about and facts, and Add. */
export function Details<T extends LibraryItem>(d: DetailsProps<T>): JSX.Element {
  const { item, words } = d;
  const { live, ref: liveRef } = useLive(true, { near: true });
  return createElement(
    'div',
    { ref: d.refEl, role: 'region', 'aria-label': item.name, tabIndex: -1, className: 'pu-librarybrowser__details' },
    createElement(
      'div',
      { className: 'pu-librarybrowser__detailshead', onKeyDownCapture: pressOnce },
      createElement(IconButton, { icon: ChevronLeftIcon, label: words.back, keys: 'Esc', onClick: () => d.onBack() }),
      createElement('span', { className: 'pu-librarybrowser__crumb' }, d.kindLabel),
    ),
    createElement(
      'div',
      { className: 'pu-librarybrowser__large', ref: liveRef },
      d.renderDetails ? d.renderDetails(item, { live, near: true, large: true }) : createElement('div', { className: 'pu-librarybrowser__picture', 'aria-hidden': true }, d.renderPicture(item, { live, near: true, large: true })),
    ),
    createElement('h2', { className: 'pu-librarybrowser__title' }, item.name),
    item.about ? createElement('p', { className: 'pu-librarybrowser__text' }, item.about) : null,
    item.facts ? createElement('p', { className: 'pu-librarybrowser__facts' }, item.facts) : null,
    createElement(
      'div',
      { className: 'pu-librarybrowser__detailsfoot', onKeyDownCapture: pressOnce },
      d.onLike ? createElement(Button, { tone: 'quiet', keys: '⌘ ↵', onClick: () => d.onLike?.(item), children: words.moreLikeIt }) : null,
      createElement(Button, { tone: 'chosen', keys: '↵', ...(item.coming ? { disabled: true } : {}), onClick: (event: ReactMouseEvent<HTMLButtonElement>) => d.onAdd(event), children: item.opens ? words.open : words.add }),
    ),
  );
}
