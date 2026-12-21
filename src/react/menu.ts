'use client';
// A part's own menu, opened at a point (a right click, a long press) or at the part (⇧ F10, the Menu key). The
// least the value row and the diamond need: lines on one line each with their keys at the end, separators, focus
// that moves with the arrows, Home, End and the first letter, a run that closes the menu and gives focus back first,
// Esc, ⇥ and a press outside. Drawn into the document's body, so a scrolling panel never cuts it, with the theme and
// density of the place it was opened from.
//
// Carried before its release: shipped inside the package now, not exported; the full Menu (submenus, a trigger, a
// sheet of lines under a finger) comes with the overlays.
import { createElement as h, useEffect, useLayoutEffect, useRef, useState, type JSX, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { createPortal } from 'react-dom';

export type MenuItem = {
  id: string;
  label: string;
  /** As a key table writes them, Mac order: "K", "⌥ ⌘ C". */
  keys?: string;
  /** true, or the reason as words. */
  disabled?: boolean | string;
  danger?: boolean;
  onSelect?(): void;
};

export type MenuEntry = MenuItem | { type: 'separator' } | { type: 'label'; label: string };

export type MenuPlace = { x: number; y: number; byKeyboard: boolean };

const isItem = (entry: MenuEntry): entry is MenuItem => !('type' in entry);

/** The room kept between the menu and the window's edge. */
const EDGE = 8;

export type MenuAtProps = {
  items: readonly MenuEntry[];
  at: MenuPlace;
  /** Its accessible name. */
  label: string;
  /** The element it was opened from: focus goes back there, and its theme and density are the menu's. */
  from: HTMLElement | null;
  onClose(): void;
};

export function MenuAt(props: MenuAtProps): JSX.Element | null {
  const { items, at, label, from, onClose } = props;
  const panel = useRef<HTMLDivElement | null>(null);
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null);
  const typed = useRef<{ text: string; at: number }>({ text: '', at: 0 });
  const latest = useRef(props);
  latest.current = props;

  const lines = () => [...(panel.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];
  const enabled = () => lines().filter((line) => line.getAttribute('aria-disabled') !== 'true');

  const close = (giveBack: boolean) => {
    if (giveBack) from?.focus({ preventScroll: true });
    latest.current.onClose();
  };

  // Placed inside the window: flipped to the other side of the point when it does not fit, then held to the edges.
  useLayoutEffect(() => {
    const box = panel.current;
    const view = box?.ownerDocument.defaultView;
    if (!box || !view) return;
    const width = box.offsetWidth;
    const height = box.offsetHeight;
    let left = at.x + width > view.innerWidth - EDGE ? at.x - width : at.x;
    let top = at.y + height > view.innerHeight - EDGE ? at.y - height : at.y;
    left = Math.max(EDGE, Math.min(left, view.innerWidth - EDGE - width));
    top = Math.max(EDGE, Math.min(top, view.innerHeight - EDGE - height));
    setPlace({ left, top });
  }, [at.x, at.y]);

  // Opened by the keyboard, focus lands on the first line; opened by a press, on the menu itself.
  useEffect(() => {
    if (!place) return;
    if (at.byKeyboard) enabled()[0]?.focus({ preventScroll: true });
    else panel.current?.focus({ preventScroll: true });
    // Once, when it has been placed.
  }, [place === null]);

  // A press outside closes it without moving focus; so does the window losing focus.
  useEffect(() => {
    const doc = panel.current?.ownerDocument;
    const view = doc?.defaultView;
    if (!doc || !view) return;
    const away = (event: Event) => {
      if (!panel.current?.contains(event.target as Node)) close(false);
    };
    const gone = () => close(false);
    view.addEventListener('pointerdown', away, true);
    view.addEventListener('blur', gone);
    return () => {
      view.removeEventListener('pointerdown', away, true);
      view.removeEventListener('blur', gone);
    };
  }, []);

  const run = (item: MenuItem) => {
    if (item.disabled) return;
    close(true);
    item.onSelect?.();
  };

  const move = (by: number | 'first' | 'last') => {
    const list = enabled();
    if (list.length === 0) return;
    const now = list.indexOf(panel.current?.ownerDocument.activeElement as HTMLElement);
    const next =
      by === 'first' ? 0 : by === 'last' ? list.length - 1 : now === -1 ? (by > 0 ? 0 : list.length - 1) : (now + by + list.length) % list.length;
    list[next]?.focus({ preventScroll: true });
  };

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const key = event.key;
    if (key === 'ArrowDown' || key === 'ArrowUp' || key === 'Home' || key === 'End') {
      event.preventDefault();
      move(key === 'ArrowDown' ? 1 : key === 'ArrowUp' ? -1 : key === 'Home' ? 'first' : 'last');
    } else if (key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close(true);
    } else if (key === 'Tab') {
      // Focus goes back to where the menu came from, and the ⇥ moves on from there.
      close(true);
    } else if (key === 'Enter' || key === ' ') {
      event.preventDefault();
      const id = (event.target as HTMLElement).getAttribute('data-id');
      const item = items.find((entry) => isItem(entry) && entry.id === id);
      if (item && isItem(item)) run(item);
    } else if (key.length === 1 && !event.metaKey && !event.ctrlKey && !event.altKey) {
      // Typeahead: letters typed within 600 ms of each other are one word.
      const now = event.timeStamp || Date.now();
      typed.current = { text: now - typed.current.at < 600 ? typed.current.text + key.toLowerCase() : key.toLowerCase(), at: now };
      const list = lines();
      const start = list.indexOf(event.target as HTMLElement);
      const order = [...list.slice(start + 1), ...list.slice(0, start + 1)];
      order.find((line) => (line.textContent ?? '').toLowerCase().startsWith(typed.current.text))?.focus({ preventScroll: true });
    }
  };

  const doc = from?.ownerDocument ?? (typeof document === 'undefined' ? null : document);
  if (!doc?.body) return null;
  const theme = from?.closest('[data-theme]')?.getAttribute('data-theme') ?? undefined;
  const density = from?.closest('[data-density]')?.getAttribute('data-density') ?? undefined;

  const body = items.map((entry, i) => {
    if (!isItem(entry)) {
      return entry.type === 'separator'
        ? h('div', { key: `s${i}`, role: 'separator', className: 'pu-menu__separator' })
        : h('div', { key: `l${i}`, role: 'presentation', className: 'pu-menu__group' }, entry.label);
    }
    const reason = typeof entry.disabled === 'string' ? entry.disabled : undefined;
    return h(
      'div',
      {
        key: entry.id,
        'data-id': entry.id,
        role: 'menuitem',
        tabIndex: -1,
        className: 'pu-menu__line',
        'data-danger': entry.danger ? '' : undefined,
        'aria-disabled': entry.disabled ? true : undefined,
        'aria-keyshortcuts': entry.keys ? entry.keys.replace(/⇧/g, 'Shift').replace(/⌥/g, 'Alt').replace(/⌘/g, 'Meta').replace(/ /g, '+') : undefined,
        'aria-description': reason,
        onPointerMove: (event: { currentTarget: HTMLElement }) => {
          if (!entry.disabled && event.currentTarget.ownerDocument.activeElement !== event.currentTarget) event.currentTarget.focus({ preventScroll: true });
        },
        onClick: () => run(entry),
        // A right click on an open menu's line runs that line.
        onContextMenu: (event: { preventDefault(): void }) => {
          event.preventDefault();
          run(entry);
        },
      },
      h('span', { className: 'pu-menu__word' }, entry.label),
      entry.keys ? h('span', { className: 'pu-menu__keys', 'aria-hidden': true }, entry.keys) : null,
    );
  });

  return createPortal(
    h(
      'div',
      {
        ref: panel,
        role: 'menu',
        'aria-label': label,
        tabIndex: -1,
        className: 'pu-menu',
        'data-theme': theme,
        'data-density': density,
        'data-placed': place ? '' : undefined,
        style: place ? { left: place.left, top: place.top } : { left: at.x, top: at.y },
        onKeyDown,
        onContextMenu: (event: { preventDefault(): void }) => event.preventDefault(),
      },
      body,
    ),
    doc.body,
  );
}

/** A long press: 450 ms under a finger that moves less than 8 px. Returns the handlers to spread and a way to ask whether the last press was one. */
export function longPress(open: (x: number, y: number) => void) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let start: { x: number; y: number; id: number } | null = null;
  let fired = false;
  const stop = () => {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
    start = null;
  };
  return {
    fired: () => fired,
    onPointerDown(event: { pointerType: string; pointerId: number; clientX: number; clientY: number }) {
      fired = false;
      if (event.pointerType !== 'touch') return;
      stop();
      start = { x: event.clientX, y: event.clientY, id: event.pointerId };
      const { x, y } = start;
      timer = setTimeout(() => {
        timer = undefined;
        fired = true;
        open(x, y);
      }, 450);
    },
    onPointerMove(event: { pointerId: number; clientX: number; clientY: number }) {
      if (start && event.pointerId === start.id && Math.hypot(event.clientX - start.x, event.clientY - start.y) >= 8) stop();
    },
    stop,
  };
}
