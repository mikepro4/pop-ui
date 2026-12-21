'use client';
// A list of commands that opens from a button or at a point (a right click): as wide as its longest line with its
// keys at the end, every line on one line, with submenus that open to the end side. The mechanism every right-click
// menu of POP UI is drawn with.
//
// The menu is drawn at the end of the body, placed beside its anchor and flipped to fit; a submenu beside its line.
// Focus moves through the lines (roving: the line in hand has the focus), letters jump to a line, Esc closes one
// level, a press outside closes them all, and choosing a line closes the menu, gives focus back, then runs the line.
import {
  cloneElement,
  createElement,
  Fragment,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type ReactElement,
  type ReactNode,
  type Ref,
} from 'react';
import { createPortal } from 'react-dom';
import { Glyph } from './glyphs.ts';
import { ariaKeys, useKeyPlatform } from './key-hint.ts';
import { openLayer } from './layers.ts';
import { anchorElement, joinRefs, useBrowserLayoutEffect, type Align, type Anchor, type Side } from './parts.ts';
import { boxOf, place, pointBox, type Box } from './place.ts';
import { KeyTiles, Tooltip } from './tooltip.ts';

export type MenuItem = {
  id: string;
  label: string;
  icon?: ReactNode;
  /** As the key table writes them, a Mac's order: "⌥ ⌘ C". Shown as the platform writes them. */
  keys?: string;
  /** Quiet text at the end where there are no keys: a value. */
  hint?: ReactNode;
  /** true, or the reason, said and shown on rest. */
  disabled?: boolean | string;
  danger?: boolean;
  /** A tick line: choosing it flips the tick and the menu stays open. */
  checked?: boolean;
  /** A submenu. */
  items?: readonly MenuEntry[];
  onSelect?(): void;
};

export type MenuEntry = MenuItem | { type: 'separator' } | { type: 'label'; label: string };

export type MenuProps = {
  items: readonly MenuEntry[];
  /** The button that opens it; it gets aria-haspopup, aria-expanded and the keys. */
  trigger?: ReactElement;
  /** Open beside an element or at a point, without a trigger. */
  anchor?: Anchor;
  /** Its accessible name; on a phone, the sheet's title. */
  label?: string;
  side?: Side;
  align?: Align;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?(open: boolean): void;
  minWidth?: number;
  /** Lines still coming: drawn as that many quiet lines, and the menu keeps its least width. */
  loading?: number;
};

/** Where focus goes as a menu opens: its first line, its last, the menu itself (opened by a press), or nowhere (a
 *  submenu opened by the pointer resting on its line, whose menu keeps the keys). */
type Landing = 'first' | 'last' | 'menu' | 'none';

const TYPEAHEAD_MS = 600;
const SUBMENU_REST_MS = 100;

const isItem = (entry: MenuEntry): entry is MenuItem => !('type' in entry);
const isOff = (item: MenuItem): boolean => item.disabled !== undefined && item.disabled !== false;

let menus = 0;

function keyboardHasFocus(): boolean {
  if (typeof document === 'undefined') return false;
  const el = document.activeElement;
  if (!el || el === document.body) return false;
  try {
    return el.matches(':focus-visible');
  } catch {
    return false;
  }
}

type ListProps = {
  menuId: string;
  entries: readonly MenuEntry[];
  level: number;
  /** Level 0: the anchor; a submenu: its line. */
  anchor: () => Box | null;
  side: Side;
  align: Align;
  offset: number;
  label: string | undefined;
  minWidth: number | undefined;
  loading: number | undefined;
  landing: Landing;
  /** The id of the line that opened it (a submenu), for aria-labelledby. */
  ownerId?: string;
  /** Run a line: close everything, give focus back, run it. */
  run(item: MenuItem): void;
  /** Esc or ← in a submenu: close this level. */
  back(): void;
  /** ⇥: close everything; focus goes on from the trigger. */
  leave(): void;
  /** The pointer reached this list (a submenu): its parent keeps it open. */
  onEnter?(): void;
  panelRef?: Ref<HTMLDivElement>;
};

function MenuList(props: ListProps): JSX.Element {
  const { menuId, entries, level, side, align, offset, label, minWidth, loading, landing, ownerId, run, back, leave, onEnter } = props;
  const platform = useKeyPlatform();
  const baseId = useId();
  const panel = useRef<HTMLDivElement | null>(null);
  const lines = useRef(new Map<number, HTMLDivElement>());
  const [active, setActive] = useState(-1);
  const [sub, setSub] = useState<{ index: number; landing: Landing } | null>(null);
  const subTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const typed = useRef<{ text: string; at: number }>({ text: '', at: 0 });

  const usable = entries.map((entry, index) => (isItem(entry) && !isOff(entry) ? index : -1)).filter((i) => i >= 0);
  const lineId = (index: number): string => `${baseId}-${index}`;

  const focusLine = useCallback((index: number) => {
    setActive(index);
    const el = lines.current.get(index);
    if (el) el.focus({ preventScroll: false });
  }, []);

  const stopSubTimer = (): void => {
    if (subTimer.current) clearTimeout(subTimer.current);
    subTimer.current = null;
  };
  useEffect(() => stopSubTimer, []);

  // Placed once drawn; written to the element. Focus lands as it opens.
  useBrowserLayoutEffect(() => {
    const el = panel.current;
    const at = props.anchor();
    if (!el || !at) return;
    const view = el.ownerDocument.defaultView;
    el.style.maxHeight = '';
    const r = el.getBoundingClientRect();
    const placed = place({
      anchor: at,
      size: { width: r.width, height: r.height },
      view: { width: view?.innerWidth ?? 0, height: view?.innerHeight ?? 0 },
      side,
      align,
      offset,
    });
    el.style.left = `${placed.left}px`;
    el.style.top = `${placed.top}px`;
    if (r.height > placed.room && placed.room > 0) el.style.maxHeight = `${placed.room}px`;
    el.setAttribute('data-side', placed.side);
    el.setAttribute('data-placed', '');
  });
  useBrowserLayoutEffect(() => {
    if (landing === 'none') return;
    if (landing === 'menu') panel.current?.focus({ preventScroll: true });
    else if (landing === 'first' && usable.length) focusLine(usable[0] as number);
    else if (landing === 'last' && usable.length) focusLine(usable[usable.length - 1] as number);
    else panel.current?.focus({ preventScroll: true });
    // Only as it opens.
  }, []);

  const openSub = (index: number, how: Landing): void => {
    stopSubTimer();
    setSub({ index, landing: how });
  };
  const closeSub = (): void => {
    stopSubTimer();
    setSub(null);
  };

  const choose = (index: number): void => {
    const entry = entries[index];
    if (!entry || !isItem(entry) || isOff(entry)) return;
    if (entry.items) {
      openSub(index, 'first');
      return;
    }
    if (entry.checked !== undefined) {
      // A tick line flips and the menu stays open.
      entry.onSelect?.();
      return;
    }
    run(entry);
  };

  const move = (from: number, by: 1 | -1): void => {
    if (!usable.length) return;
    const at = usable.indexOf(from);
    const next = at < 0 ? (by === 1 ? usable[0] : usable[usable.length - 1]) : usable[(at + by + usable.length) % usable.length];
    if (next !== undefined) focusLine(next);
  };

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    // Keys of a submenu are its own: they bubble through the parent's panel in React's tree, not in the page's.
    if (event.target instanceof Element && event.target.closest('[data-pu-menu-level]') !== panel.current) return;
    const rtl = panel.current ? panel.current.ownerDocument.defaultView?.getComputedStyle(panel.current).direction === 'rtl' : false;
    const inward = rtl ? 'ArrowLeft' : 'ArrowRight';
    const outward = rtl ? 'ArrowRight' : 'ArrowLeft';
    const stop = (): void => {
      event.preventDefault();
      event.stopPropagation();
    };
    switch (event.key) {
      case 'ArrowDown':
        stop();
        move(active, 1);
        return;
      case 'ArrowUp':
        stop();
        move(active, -1);
        return;
      case 'Home':
        stop();
        if (usable.length) focusLine(usable[0] as number);
        return;
      case 'End':
        stop();
        if (usable.length) focusLine(usable[usable.length - 1] as number);
        return;
      case 'Enter':
      case ' ': {
        stop();
        if (active >= 0) choose(active);
        return;
      }
      case 'Escape':
        stop();
        back();
        return;
      case 'Tab':
        leave();
        return;
      default:
        break;
    }
    if (event.key === inward) {
      stop();
      const entry = entries[active];
      if (entry && isItem(entry) && entry.items && !isOff(entry)) openSub(active, 'first');
      return;
    }
    if (event.key === outward) {
      stop();
      if (level > 0) back();
      return;
    }
    // Typeahead: letters move to the next line that starts with them; disabled lines too, to hear their reason.
    if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      stop();
      const at = Date.now();
      const text = (at - typed.current.at < TYPEAHEAD_MS ? typed.current.text : '') + event.key.toLowerCase();
      typed.current = { text, at };
      const order = entries.map((_, i) => (active + 1 + i) % entries.length);
      // A single letter pressed again goes on to the next match; letters joined look from the line in hand.
      const from = text.length > 1 ? [active, ...order] : order;
      const found = from.find((i) => {
        const entry = entries[i];
        return entry && isItem(entry) && entry.label.toLowerCase().startsWith(text);
      });
      if (found !== undefined && found >= 0) focusLine(found);
    }
  };

  const marks = entries.some((e) => isItem(e) && (e.items || e.checked !== undefined));
  const icons = entries.some((e) => isItem(e) && e.icon !== undefined);

  const drawLine = (entry: MenuEntry, index: number): ReactNode => {
    if (!isItem(entry)) {
      if (entry.type === 'separator') return createElement('div', { key: index, role: 'separator', className: 'pu-menu__separator' });
      return createElement('div', { key: index, role: 'presentation', className: 'pu-menu__group' }, entry.label);
    }
    const off = isOff(entry);
    const reason = typeof entry.disabled === 'string' ? entry.disabled : undefined;
    const reasonId = reason ? `${lineId(index)}-why` : undefined;
    const role = entry.checked !== undefined ? 'menuitemcheckbox' : 'menuitem';
    const line = createElement(
      'div',
      {
        key: index,
        id: lineId(index),
        ref: (el: HTMLDivElement | null) => {
          if (el) lines.current.set(index, el);
          else lines.current.delete(index);
        },
        role,
        tabIndex: -1,
        className: 'pu-menu__line',
        'aria-checked': entry.checked === undefined ? undefined : entry.checked,
        'aria-haspopup': entry.items ? 'menu' : undefined,
        'aria-expanded': entry.items ? sub?.index === index : undefined,
        'aria-disabled': off || undefined,
        'aria-describedby': reasonId,
        'aria-keyshortcuts': entry.keys ? ariaKeys(entry.keys, platform) : undefined,
        'data-danger': entry.danger || undefined,
        'data-active': active === index || undefined,
        'data-pu-line': entry.id,
        onPointerEnter: (event: { pointerType: string }) => {
          if (event.pointerType === 'touch') return;
          focusLine(index);
          stopSubTimer();
          if (entry.items && !off) {
            if (sub?.index !== index) subTimer.current = setTimeout(() => openSub(index, 'none'), SUBMENU_REST_MS);
          } else if (sub) {
            // Crossing other lines on the way to an open submenu does not close it at once.
            subTimer.current = setTimeout(closeSub, SUBMENU_REST_MS);
          }
        },
        onClick: () => choose(index),
        // A right click on a line of an open menu runs the line.
        onContextMenu: (event: ReactMouseEvent) => {
          event.preventDefault();
          choose(index);
        },
      },
      icons ? createElement('span', { className: 'pu-menu__icon', 'aria-hidden': true }, entry.icon ?? null) : null,
      createElement('span', { className: 'pu-menu__word' }, entry.label),
      entry.keys
        ? createElement(KeyTiles, { keys: entry.keys, className: 'pu-menu__keys' })
        : entry.hint !== undefined
          ? createElement('span', { className: 'pu-menu__hint' }, entry.hint)
          : null,
      marks
        ? createElement(
            'span',
            { className: 'pu-menu__mark', 'aria-hidden': true },
            entry.items ? createElement(Glyph, { name: 'chevron-right' }) : entry.checked ? createElement(Glyph, { name: 'check' }) : null,
          )
        : null,
      reasonId ? createElement('span', { id: reasonId, hidden: true }, reason) : null,
    );
    return reason ? createElement(Tooltip, { key: index, label: reason, kind: 'label', side: 'right', children: line }) : line;
  };

  const skeletons = Array.from({ length: Math.max(0, loading ?? 0) }, (_, i) =>
    createElement('div', { key: `s${i}`, className: 'pu-menu__line pu-menu__line--coming', 'aria-hidden': true }, createElement('span', { className: 'pu-skeleton' })),
  );

  const opened = sub ? entries[sub.index] : undefined;
  const subList =
    sub && opened && isItem(opened) && opened.items
      ? createElement(MenuList, {
          key: `sub-${sub.index}`,
          menuId,
          entries: opened.items,
          level: level + 1,
          anchor: () => {
            const line = lines.current.get(sub.index);
            const box = panel.current;
            if (!line || !box) return null;
            const p = boxOf(box);
            const l = boxOf(line);
            // Beside the menu's edge, its first line level with the line that opened it.
            return { left: p.left, width: p.width, top: l.top - 4, height: l.height + 8 };
          },
          side: panel.current?.ownerDocument.defaultView?.getComputedStyle(panel.current).direction === 'rtl' ? 'left' : 'right',
          align: 'start',
          offset: 2,
          label: opened.label,
          minWidth: undefined,
          loading: undefined,
          landing: sub.landing,
          ownerId: lineId(sub.index),
          run,
          back: () => {
            const index = sub.index;
            closeSub();
            focusLine(index);
          },
          leave,
          onEnter: stopSubTimer,
        })
      : null;

  const list = createElement(
    'div',
    {
      ref: joinRefs<HTMLDivElement | null>(panel, props.panelRef),
      id: level === 0 ? menuId : undefined,
      role: 'menu',
      tabIndex: -1,
      className: 'pu-menu',
      'aria-label': ownerId ? undefined : label,
      'aria-labelledby': ownerId,
      'aria-orientation': 'vertical',
      'data-pu-menu': menuId,
      'data-pu-menu-level': level,
      'data-icons': icons || undefined,
      'data-marks': marks || undefined,
      'data-state': 'open',
      style: minWidth ? { minWidth } : undefined,
      onKeyDown,
      onPointerEnter: () => onEnter?.(),
      onContextMenu: (event: ReactMouseEvent) => event.preventDefault(),
    },
    entries.map(drawLine),
    skeletons,
  );
  const host = typeof document === 'undefined' ? null : document.body;
  return createElement(Fragment, null, host ? createPortal(list, host) : null, subList);
}

/** The menu: a trigger that opens it, or an anchor it opens at. */
export function Menu(props: MenuProps): JSX.Element {
  const { items, trigger, anchor, label, side = 'bottom', align = 'start', open: given, defaultOpen = false, onOpenChange, minWidth, loading } = props;
  const [own, setOwn] = useState(defaultOpen);
  const open = given ?? own;
  const [landing, setLanding] = useState<Landing>('menu');
  // A menu opened at an anchor from the keyboard (⇧ F10 on a focused thing) lands on its first line.
  const wasOpen = useRef(false);
  const anchoredLanding = useRef<Landing>('menu');
  const returnTo = useRef<HTMLElement | null>(null);
  if (open && !wasOpen.current) {
    // What had focus as it opened, to give it back (read before the list moves focus in).
    if (!trigger) anchoredLanding.current = keyboardHasFocus() ? 'first' : 'menu';
    const had = typeof document === 'undefined' ? null : document.activeElement;
    returnTo.current = had instanceof HTMLElement && had !== document.body ? had : null;
  }
  wasOpen.current = open;
  const [menuId] = useState(() => {
    menus += 1;
    return `pu-menu-${menus}`;
  });
  const triggerEl = useRef<HTMLElement | null>(null);
  const panelEl = useRef<HTMLDivElement | null>(null);
  const theirRef = (trigger?.props as { ref?: Ref<HTMLElement> } | undefined)?.ref;
  const triggerRef = useMemo(() => joinRefs(triggerEl, theirRef), [theirRef]);

  const setOpen = useCallback(
    (next: boolean) => {
      if (given === undefined) setOwn(next);
      onOpenChange?.(next);
    },
    [given, onOpenChange],
  );

  const giveBack = (): void => {
    const to = triggerEl.current ?? returnTo.current;
    if (to && to.isConnected) to.focus({ preventScroll: true });
  };

  // The layer: a press outside closes it (focus stays where the press put it); Esc is the menu's own keys, and
  // reaches here only when focus is outside the menu.
  useEffect(() => {
    if (!open) return;
    const doc = triggerEl.current?.ownerDocument ?? document;
    const inside = (node: Node): boolean => {
      const el = node.nodeType === 1 ? (node as Element) : node.parentElement;
      return Boolean(el?.closest(`[data-pu-menu="${menuId}"]`) || (triggerEl.current && triggerEl.current.contains(node)));
    };
    return openLayer(doc, {
      contains: inside,
      root: () => panelEl.current,
      onEscape: () => {
        setOpen(false);
        giveBack();
      },
      onOutside: () => setOpen(false),
    });
    // giveBack reads refs only.
  }, [open, menuId, setOpen]);

  const anchorBox = (): Box | null => {
    if (anchor && !('current' in anchor)) return pointBox(anchor);
    const el = anchorElement(anchor) ?? triggerEl.current;
    return el ? boxOf(el) : null;
  };

  const run = (item: MenuItem): void => {
    setOpen(false);
    giveBack();
    item.onSelect?.();
  };

  const list = open
    ? createElement(MenuList, {
        menuId,
        entries: items,
        level: 0,
        anchor: anchorBox,
        side,
        align,
        offset: anchor && !('current' in anchor) ? 2 : 6,
        label,
        minWidth,
        loading,
        landing: trigger ? landing : anchoredLanding.current,
        run,
        back: () => {
          setOpen(false);
          giveBack();
        },
        leave: () => {
          setOpen(false);
          giveBack();
        },
        panelRef: panelEl,
      })
    : null;

  if (!trigger) return createElement(Fragment, null, list);

  const theirs = (trigger.props ?? {}) as Record<string, unknown> & { ref?: Ref<HTMLElement> };
  const call = (name: string, event: unknown): boolean => {
    const fn = theirs[name];
    if (typeof fn === 'function') (fn as (e: unknown) => void)(event);
    return Boolean((event as { defaultPrevented?: boolean }).defaultPrevented);
  };
  const trigger$ = cloneElement(trigger, {
    ref: triggerRef,
    'aria-haspopup': 'menu',
    'aria-expanded': open,
    'aria-controls': open ? menuId : undefined,
    'data-state': open ? 'open' : 'closed',
    onClick: (event: ReactMouseEvent<HTMLElement>) => {
      if (call('onClick', event)) return;
      // A click from the keyboard (↵ or Space on a button) has no detail: focus goes to the first line.
      setLanding(event.detail === 0 ? 'first' : 'menu');
      setOpen(!open);
    },
    onKeyDown: (event: ReactKeyboardEvent<HTMLElement>) => {
      if (call('onKeyDown', event)) return;
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        setLanding(event.key === 'ArrowDown' ? 'first' : 'last');
        setOpen(true);
      }
    },
  } as Record<string, unknown>);
  return createElement(Fragment, null, trigger$, list);
}
