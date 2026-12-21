'use client';
// Where a part's own menu opens (a right click, a finger or a pen held still, ⇧ F10 or the Menu key) and the Menu it
// opens there: shared by the values, the diamond, Panel and Section, so a part that has a menu need not take in more.
import { createElement as h, type ReactElement } from 'react';
import { Menu, type MenuEntry } from './menu.ts';
import type { LongPressAt } from './use-long-press.ts';

/** Where a part's own menu opens, and how: a right click (pointer), a finger or a pen held still (hold), ⇧ F10 or the
 *  Menu key (keyboard). */
export type MenuPlace = { x: number; y: number; how: 'keyboard' | 'pointer' | 'hold' };

/** The place of a right click or a long press. */
export function placeOf(at: LongPressAt): MenuPlace {
  return { x: at.x, y: at.y, how: at.pointerType === 'mouse' ? 'pointer' : 'hold' };
}

/**
 * A part's own menu at a place: the overlays' Menu, opened at a point taken on `from` (whose theme, density and
 * direction it takes, and where focus goes back), closed by its own lines, Esc, ⇥ or a press outside.
 */
export function partMenu(items: readonly MenuEntry[], place: MenuPlace, label: string, from: HTMLElement | null, onClose: () => void): ReactElement {
  return h(Menu, {
    items,
    label,
    open: true,
    anchor: { x: place.x, y: place.y, from },
    openedBy: place.how,
    onOpenChange: (open: boolean) => {
      if (!open) onClose();
    },
  });
}

/** ⇧ F10 or the Menu key: the menu, opened at the element by the keyboard. */
export function isMenuKey(event: { key: string; shiftKey: boolean }): boolean {
  return event.key === 'ContextMenu' || (event.key === 'F10' && event.shiftKey);
}

/** ⇧ F10 or the Menu key: the menu at the element, under its start. */
export function placeAt(element: Element): MenuPlace {
  const box = element.getBoundingClientRect();
  return { x: box.left, y: box.bottom + 4, how: 'keyboard' };
}
