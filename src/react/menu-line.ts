'use client';
// What stands in one line at a desk, the same wherever the lines of a menu are drawn: in the menu itself (menu.ts) and
// in the list a chat's field opens under a typed slash (composer-slash.ts). The line round it, its role and its state are
// each one's own.
import { createElement as h, Fragment, type JSX } from 'react';
import { Glyph } from './glyphs.ts';
import { keyTiles, useKeyPlatform } from './key-hint.ts';
import { moreId, type MenuItem } from './menu-lines.ts';
import { KeyTiles } from './tooltip.ts';

/** The icon, the words (what it does under its label), the keys or the value at the end, the tick or the way further. */
export function LineInside(props: { item: MenuItem; id: string; icons: boolean; marks: boolean }): JSX.Element {
  const { item, id, icons, marks } = props;
  const platform = useKeyPlatform();
  const word = h('span', { className: 'pu-menu__word' }, item.label);
  return h(
    Fragment,
    null,
    icons ? h('span', { className: 'pu-menu__icon', 'aria-hidden': true }, item.icon ?? null) : null,
    item.more === undefined ? word : h('span', { className: 'pu-menu__text' }, word, h('span', { id: moreId(id), className: 'pu-menu__more' }, item.more)),
    // A key this platform has no form of is not written: the line has its hint's place free.
    item.keys && keyTiles(item.keys, platform, item.otherKeys).length > 0
      ? h(KeyTiles, { keys: item.keys, other: item.otherKeys, className: 'pu-menu__keys' })
      : item.hint !== undefined
        ? h('span', { className: 'pu-menu__hint' }, item.hint)
        : null,
    marks
      ? h(
          'span',
          { className: item.items ? 'pu-menu__mark pu-menu__mark--sub' : 'pu-menu__mark', 'aria-hidden': true },
          item.items ? h(Glyph, { name: 'chevron-right' }) : item.checked ? h(Glyph, { name: 'check' }) : null,
        )
      : null,
  );
}
