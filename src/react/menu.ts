'use client';
// A list of commands that opens from a button or at a point (a right click): as wide as its longest line with its
// keys at the end, every line on one line, with submenus that open to the end side. The mechanism every right-click
// menu of POP UI is drawn with.
//
// Each level is drawn at the end of the body, with the scope (theme, density, direction, language) of the place it
// was opened from, placed beside its anchor and flipped to fit; a submenu beside its line. Each level is a layer of
// its own: Esc closes the top one, a press outside closes the levels it misses. Focus moves through the lines (the
// line in hand has the focus), letters jump to a line, and choosing a line closes the menu, gives focus back, then
// runs the line. A scroll outside the menu, a change of the window's size or the window losing focus closes it.
//
// Under the touch scope the same menu is a sheet of lines (MenuSheet, at the end of this file): a modal sheet fitted
// to its lines, each a finger's height, its submenus pages of the sheet. The props are the same.
import {
  cloneElement,
  createContext,
  createElement,
  Fragment,
  useCallback,
  useContext,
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
import { createPortal, flushSync } from 'react-dom';
import { edgesOf, followScope, isRtl, keepScroll, standBeside, watchViewport } from './float.ts';
import { focusables, focusIsIn, isFocusable, rememberOpener, returnFocus, type Opener } from './focus.ts';
import { Glyph } from './glyphs.ts';
import { ariaKeys, useKeyPlatform } from './key-hint.ts';
import { useTouchScope } from './density.ts';
import { useLayer } from './layers.ts';
import { anchorElement, joinRefs, useBrowserLayoutEffect, type Align, type Anchor, type Side } from './parts.ts';
import { pointEdges, type Edges } from './place.ts';
import { CLOSE_MS, Sheet, SheetSteerContext, useSheetStack, type SheetSteer } from './sheet.ts';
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
  /**
   * How a menu without a trigger was opened. From the keyboard (⇧ F10, the Menu key) focus lands on its first line;
   * by a pointer, or by a hold (a finger or a pen held still, still down as it opens), on the menu itself. Left out,
   * it is read from whether the keyboard had focus.
   */
  openedBy?: 'keyboard' | 'pointer' | 'hold';
};

/** Where focus goes as a level opens, or is asked to again: its first line, its last, the menu itself (opened by a
 *  press), or nowhere (a submenu opened by the pointer resting on its line: the keys stay with that line). */
type Landing = 'first' | 'last' | 'menu' | 'none';

/** Letters typed within this many ms of each other are read as one word. */
const TYPEAHEAD_MS = 600;
const SUBMENU_REST_MS = 100;
/** The menu's inset: a submenu's first line stands level with the line that opened it. */
const INSET = 4;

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

/**
 * Typeahead as a small buffer: each letter is added to it and it empties itself TYPEAHEAD_MS after the last one. A
 * word is looked for from the line in hand; one letter, or the same letter typed again and again, from the line after
 * it, so pressing it again walks through the lines it starts.
 */
function useTypeahead(): (letter: string, labels: readonly (string | null)[], from: number) => number {
  const buffer = useRef({ letters: '', clear: undefined as ReturnType<typeof setTimeout> | undefined });
  useEffect(() => () => clearTimeout(buffer.current.clear), []);
  return useCallback((letter, labels, from) => {
    const b = buffer.current;
    clearTimeout(b.clear);
    b.letters += letter.toLowerCase();
    b.clear = setTimeout(() => {
      b.letters = '';
    }, TYPEAHEAD_MS);
    const first = b.letters.charAt(0);
    const oneLetter = [...b.letters].every((c) => c === first);
    const word = oneLetter ? first : b.letters;
    const start = oneLetter ? from + 1 : Math.max(from, 0);
    for (let step = 0; step < labels.length; step += 1) {
      const index = (start + step) % labels.length;
      if (labels[index]?.toLowerCase().startsWith(word)) return index;
    }
    return -1;
  }, []);
}

type ListProps = {
  menuId: string;
  entries: readonly MenuEntry[];
  level: number;
  /** Level 0: the anchor; a submenu: its line beside its menu. */
  anchor: () => Edges | null;
  /** Changes when the anchor moves (a point opened again elsewhere): the level is placed again. */
  anchorKey: string;
  /** The element whose scope the level takes. */
  scopeFrom: () => Element | null;
  side: Side;
  align: Align;
  gap: number;
  /** Where it goes when neither side has room: a submenu below its line. */
  fallback?: Side;
  label: string | undefined;
  minWidth: number | undefined;
  loading: number | undefined;
  landing: Landing;
  /** Changes when the parent asks for the landing again (→ on a submenu already open). */
  landAgain: number;
  /** The id of the line that opened it (a submenu), for aria-labelledby. */
  ownerId?: string;
  /** Besides its panel, what a press may land on without closing it (level 0: the trigger). */
  alsoHolds?: (node: Node) => boolean;
  /** Run a line: close everything, give focus back, run it. */
  run(item: MenuItem): void;
  /** Esc or ←: close this level and give focus back to what opened it. */
  back(): void;
  /** A press outside: close this level, focus left where the press put it. */
  dismiss(): void;
  /** ⇥: close everything; focus goes on from the trigger. */
  leave(): void;
  /** The pointer reached this list (a submenu): its parent keeps it open. */
  onEnter?(): void;
  panelRef?: Ref<HTMLDivElement>;
};

function MenuList(props: ListProps): JSX.Element {
  const { menuId, entries, level, anchorKey, side, align, gap, label, minWidth, loading, landing, landAgain, ownerId, run, back, dismiss, leave, onEnter } = props;
  const platform = useKeyPlatform();
  const baseId = useId();
  const panel = useRef<HTMLDivElement | null>(null);
  const lines = useRef(new Map<number, HTMLDivElement>());
  const [active, setActive] = useState(-1);
  const [sub, setSub] = useState<{ index: number; landing: Landing; again: number } | null>(null);
  const subTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seek = useTypeahead();

  const usable = entries.map((entry, index) => (isItem(entry) && !isOff(entry) ? index : -1)).filter((i) => i >= 0);
  const lineId = (index: number): string => `${baseId}-${index}`;

  const focusLine = useCallback((index: number) => {
    setActive(index);
    const el = lines.current.get(index);
    const box = panel.current;
    if (!el) return;
    el.focus({ preventScroll: true });
    // A list taller than its room scrolls itself, never the page, to show the line in hand.
    if (box && box.scrollHeight > box.clientHeight) {
      if (el.offsetTop < box.scrollTop) box.scrollTop = el.offsetTop - INSET;
      else if (el.offsetTop + el.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTop = el.offsetTop + el.offsetHeight - box.clientHeight + INSET;
    }
  }, []);

  const stopSubTimer = (): void => {
    if (subTimer.current) clearTimeout(subTimer.current);
    subTimer.current = null;
  };
  useEffect(() => stopSubTimer, []);

  // Every level is a layer: Esc closes the top one, a press outside closes each level it misses.
  useLayer(true, {
    holds: (node) => Boolean(panel.current?.contains(node) || props.alsoHolds?.(node)),
    surface: () => panel.current,
    escape: () => back(),
    outside: () => dismiss(),
  });

  // What a person scrolls in the list is kept across a placement.
  useBrowserLayoutEffect(() => (panel.current ? keepScroll(panel.current) : undefined), []);

  // Placed once drawn, in the scope of where it was opened, and again only when its lines or its anchor change.
  const shape = entries.map((e) => (isItem(e) ? `${e.label}\t${e.keys ?? ''}\t${e.items ? '>' : ''}` : e.type)).join('\n') + `\n${loading ?? 0}`;
  useBrowserLayoutEffect(() => {
    const el = panel.current;
    const at = props.anchor();
    if (!el || !at) return;
    const stop = followScope(props.scopeFrom, el);
    standBeside(el, at, { side, align, gap, ...(props.fallback ? { fallback: props.fallback } : {}) }, true);
    return stop;
  }, [shape, anchorKey, side, align, gap]);
  useBrowserLayoutEffect(() => {
    if (landing === 'none') return;
    if (landing === 'first' && usable.length) focusLine(usable[0] as number);
    else if (landing === 'last' && usable.length) focusLine(usable[usable.length - 1] as number);
    else panel.current?.focus({ preventScroll: true });
  }, [landAgain]);

  const openSub = (index: number, how: Landing): void => {
    stopSubTimer();
    setSub((now) => ({ index, landing: how, again: (now?.again ?? 0) + 1 }));
  };
  const closeSub = (): void => {
    stopSubTimer();
    setSub(null);
  };

  const choose = (index: number): void => {
    const entry = entries[index];
    if (!entry || !isItem(entry) || isOff(entry)) return;
    if (entry.items) {
      // Opened by resting on it or not: the keys go into it.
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
    const rtl = isRtl(panel.current);
    const inward = rtl ? 'ArrowLeft' : 'ArrowRight';
    const outward = rtl ? 'ArrowRight' : 'ArrowLeft';
    const take = (): void => {
      event.preventDefault();
      event.stopPropagation();
    };
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      take();
      move(active, event.key === 'ArrowDown' ? 1 : -1);
    } else if (event.key === 'Home' || event.key === 'End') {
      take();
      if (usable.length) focusLine(usable[event.key === 'Home' ? 0 : usable.length - 1] as number);
    } else if (event.key === 'Enter' || event.key === ' ') {
      take();
      if (active >= 0) choose(active);
    } else if (event.key === 'Tab') {
      leave();
    } else if (event.key === inward) {
      take();
      const entry = entries[active];
      if (entry && isItem(entry) && entry.items && !isOff(entry)) openSub(active, 'first');
    } else if (event.key === outward) {
      take();
      if (level > 0) back();
    } else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey && !event.nativeEvent.isComposing) {
      // Disabled lines are found too, to hear their reason.
      take();
      const found = seek(event.key, entries.map((e) => (isItem(e) ? e.label : null)), active);
      if (found >= 0) focusLine(found);
    }
  };

  const marks = entries.some((e) => isItem(e) && (e.items || e.checked !== undefined));
  const icons = entries.some((e) => isItem(e) && e.icon !== undefined);
  const endSide: Side = isRtl(panel.current) ? 'left' : 'right';

  const drawLine = (entry: MenuEntry, index: number): ReactNode => {
    if (!isItem(entry)) {
      if (entry.type === 'separator') return createElement('div', { key: index, role: 'separator', className: 'pu-menu__separator' });
      return createElement('div', { key: index, role: 'presentation', className: 'pu-menu__group' }, entry.label);
    }
    const off = isOff(entry);
    const reason = typeof entry.disabled === 'string' ? entry.disabled : undefined;
    const reasonId = reason ? `${lineId(index)}-why` : undefined;
    const line = createElement(
      'div',
      {
        key: index,
        id: lineId(index),
        ref: (el: HTMLDivElement | null) => {
          if (el) lines.current.set(index, el);
          else lines.current.delete(index);
        },
        role: entry.checked !== undefined ? 'menuitemcheckbox' : 'menuitem',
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
            { className: entry.items ? 'pu-menu__mark pu-menu__mark--sub' : 'pu-menu__mark', 'aria-hidden': true },
            entry.items ? createElement(Glyph, { name: 'chevron-right' }) : entry.checked ? createElement(Glyph, { name: 'check' }) : null,
          )
        : null,
      reasonId ? createElement('span', { id: reasonId, hidden: true }, reason) : null,
    );
    return reason ? createElement(Tooltip, { key: index, label: reason, kind: 'label', side: endSide, children: line }) : line;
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
          // Beside this level's edge (as laid out, not as its opening scales it), level with the line.
          anchor: () => {
            const line = lines.current.get(sub.index);
            const box = panel.current;
            if (!line || !box) return null;
            const left = parseFloat(box.style.left) || 0;
            const lineTop = (parseFloat(box.style.top) || 0) + line.offsetTop - box.scrollTop;
            return { left, right: left + box.offsetWidth, top: lineTop - INSET, bottom: lineTop + line.offsetHeight + INSET };
          },
          anchorKey: String(sub.index),
          scopeFrom: () => lines.current.get(sub.index) ?? panel.current,
          side: isRtl(panel.current) ? 'left' : 'right',
          align: 'start',
          gap: 2,
          fallback: 'bottom',
          label: opened.label,
          minWidth: undefined,
          loading: undefined,
          landing: sub.landing,
          landAgain: sub.again,
          ownerId: lineId(sub.index),
          run,
          back: () => {
            const index = sub.index;
            closeSub();
            focusLine(index);
          },
          dismiss: closeSub,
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
  const { items, trigger, anchor, label, side = 'bottom', align = 'start', open: given, defaultOpen = false, onOpenChange, minWidth, loading, openedBy } = props;
  const [own, setOwn] = useState(defaultOpen);
  const open = given ?? own;
  const [landing, setLanding] = useState<Landing>('menu');
  const triggerEl = useRef<HTMLElement | null>(null);
  // What had focus as it opened, read as it opens (before the list moves focus in), to give it back.
  const wasOpen = useRef(false);
  const atAnchorLanding = useRef<Landing>('menu');
  const opener = useRef<Opener>({ element: null, around: [] });
  if (open && !wasOpen.current) {
    // A menu opened at an anchor from the keyboard (⇧ F10 on a focused thing) lands on its first line.
    if (!trigger) atAnchorLanding.current = (openedBy ? openedBy === 'keyboard' : keyboardHasFocus()) ? 'first' : 'menu';
    const had = typeof document === 'undefined' ? null : document.activeElement;
    const focused = had instanceof HTMLElement && had !== document.body ? had : null;
    // Focus goes back to what had it. At a point taken on an element that can take focus (a row's field, a button),
    // to that element, unless what had focus was inside it.
    // Not an element the page has made inert (a row under the modal sheet its dial's menu was opened from): then what
    // had focus, inside that sheet.
    const from = anchor && !('current' in anchor) && isFocusable(anchor.from) && !anchor.from.closest('[inert]') ? anchor.from : null;
    opener.current = rememberOpener(triggerEl.current ?? (from ? (focused && from.contains(focused) ? focused : from) : focused));
  }
  wasOpen.current = open;
  const [menuId] = useState(() => {
    menus += 1;
    return `pu-menu-${menus}`;
  });
  const theirRef = (trigger?.props as { ref?: Ref<HTMLElement> } | undefined)?.ref;
  const triggerRef = useMemo(() => joinRefs(triggerEl, theirRef), [theirRef]);
  const told = useRef(onOpenChange);
  told.current = onOpenChange;
  // Under the touch scope: where the menu was opened from, read as it renders (a point names its element).
  const touch = useTouchScope(() => {
    if (triggerEl.current) return triggerEl.current;
    if (anchor && 'current' in anchor) return anchor.current;
    if (anchor) return anchor.from ?? (typeof document === 'undefined' ? null : document.elementFromPoint?.(anchor.x, anchor.y)) ?? null;
    return null;
  });
  // The sheet going down after a line ran or one of its ways closed it: the menu reads as closed, and a press on its
  // trigger opens a fresh sheet (`round`) rather than toggling the one going away.
  const [leaving, setLeaving] = useState(false);
  const [round, setRound] = useState(0);
  if (!open && leaving) setLeaving(false);
  // What the trigger says: open while a form of the menu is drawn, and no longer once its sheet is going down.
  const drawn = open && !leaving;

  const setOpen = useCallback(
    (next: boolean) => {
      if (given === undefined) setOwn(next);
      told.current?.(next);
    },
    [given],
  );
  // How the menu is closing: 'outside' leaves focus where the press put it; 'returned' has already given it back.
  const closing = useRef<'outside' | 'returned' | null>(null);
  const doc = (): Document | null => triggerEl.current?.ownerDocument ?? (typeof document === 'undefined' ? null : document);
  const giveBack = (): void => {
    const home = doc();
    closing.current = 'returned';
    if (home) returnFocus(home, opener.current);
  };
  const close = (how: 'back' | 'outside' | 'away'): void => {
    if (how === 'back') giveBack();
    else if (how === 'outside') closing.current = 'outside';
    setOpen(false);
  };

  // While open: a scroll outside the menu or a change of the window's size closes it. As it closes by any other way
  // than a press outside (its owner set open to false), focus left inside it goes back to what had it.
  useEffect(() => {
    if (!open) return;
    closing.current = null;
    const home = doc();
    const view = home?.defaultView;
    // A sheet is not a thing placed beside its anchor: a scroll behind it or a turn of the phone leaves it open.
    const stop = touch ? () => {} : watchViewport(view, (event) => {
      const target = event.target as Element | null;
      if (event.type === 'scroll' && typeof target?.closest === 'function' && target.closest(`[data-pu-menu="${menuId}"]`)) return;
      const inside = home ? home.activeElement?.closest?.(`[data-pu-menu="${menuId}"]`) : null;
      close(inside ? 'back' : 'away');
    });
    // The window losing focus (to another application or window) closes it, and focus goes back as on Esc, so the
    // control is in hand when the window comes back. An element's blur is not the window's; and a frame inside the
    // page taking focus blurs the window too, but the document still has focus then: read on the next turn.
    let blurTimer: ReturnType<typeof setTimeout> | undefined;
    const windowBlur = (event: Event): void => {
      if (event.target !== view) return;
      clearTimeout(blurTimer);
      blurTimer = setTimeout(() => {
        if (home && !home.hasFocus()) close('back');
      }, 0);
    };
    view?.addEventListener('blur', windowBlur);
    return () => {
      clearTimeout(blurTimer);
      view?.removeEventListener('blur', windowBlur);
      stop();
      if (home && closing.current === null && focusIsIn(home, null)) returnFocus(home, opener.current);
    };
    // close and giveBack read refs only.
  }, [open, menuId, touch]);

  // Opened by a hold, the finger is still down. Its lift would end in the mouse events made for pages that know no
  // touch: a mousedown on whatever is under the finger, which takes focus from the menu (then Esc reaches nothing),
  // and a click. So the lift's touchend is cancelled, which stops them. Where the browser does not let it be
  // cancelled, the click that follows is stopped wherever it lands (on a sheet's scrim it would close the menu, on a
  // line run it: the lift after a hold chooses nothing), and focus is put back in the menu. That guard is taken off
  // at the first of: that click, the next press (a new press is the person's own, and so is its click: a browser may
  // make no click after a hold at all), or a second.
  useBrowserLayoutEffect(() => {
    if (!open || openedBy !== 'hold') return;
    const view = doc()?.defaultView;
    if (!view) return;
    const inMenu = (): boolean => Boolean(view.document.activeElement?.closest?.(`[data-pu-menu="${menuId}"]`));
    let timer: ReturnType<typeof setTimeout> | undefined;
    const disarm = (): void => {
      clearTimeout(timer);
      view.removeEventListener('click', regain, true);
      view.removeEventListener('pointerdown', disarm, true);
    };
    const regain = (event: MouseEvent): void => {
      event.stopPropagation();
      event.preventDefault();
      disarm();
      if (!inMenu()) view.document.querySelector<HTMLElement>(`[data-pu-menu="${menuId}"][data-pu-menu-level="0"]`)?.focus({ preventScroll: true });
    };
    const lifted = (event: TouchEvent): void => {
      view.removeEventListener('touchend', lifted, true);
      if (event.cancelable) {
        event.preventDefault();
        return;
      }
      view.addEventListener('click', regain, true);
      view.addEventListener('pointerdown', disarm, true);
      timer = setTimeout(disarm, 1000);
    };
    view.addEventListener('touchend', lifted, { capture: true, passive: false });
    return () => {
      view.removeEventListener('touchend', lifted, true);
      disarm();
    };
  }, [open]);

  const scopeFrom = (): Element | null => {
    if (triggerEl.current) return triggerEl.current;
    if (anchor && 'current' in anchor) return anchor.current;
    if (anchor) return anchor.from ?? doc()?.elementFromPoint?.(anchor.x, anchor.y) ?? opener.current.element;
    return opener.current.element;
  };
  const anchorEdges = (): Edges | null => {
    if (anchor && !('current' in anchor)) return pointEdges(anchor);
    const el = anchorElement(anchor) ?? triggerEl.current;
    return el ? edgesOf(el) : null;
  };

  const list = open && !touch
    ? createElement(MenuList, {
        menuId,
        entries: items,
        level: 0,
        anchor: anchorEdges,
        anchorKey: anchor && !('current' in anchor) ? `${anchor.x},${anchor.y}` : '',
        scopeFrom,
        side,
        align,
        gap: anchor && !('current' in anchor) ? 2 : 6,
        label,
        minWidth,
        loading,
        landing: trigger ? landing : atAnchorLanding.current,
        landAgain: 0,
        alsoHolds: (node) => Boolean(triggerEl.current?.contains(node)),
        run: (item) => {
          close('back');
          item.onSelect?.();
        },
        back: () => close('back'),
        dismiss: () => close('outside'),
        leave: () => close('back'),
      })
    : null;

  // The phone's form: the sheet of lines.
  const asSheet =
    open && touch
      ? createElement(MenuSheet, {
          key: round,
          items,
          title: label ?? triggerEl.current?.getAttribute('aria-label') ?? triggerEl.current?.textContent?.trim() ?? '',
          menuId,
          landing: trigger ? (landing === 'none' ? 'menu' : landing) : atAnchorLanding.current === 'none' ? 'menu' : atAnchorLanding.current,
          loading,
          opener: () => opener.current,
          // The sheet has closed and given focus back: the line runs.
          run: (item: MenuItem) => item.onSelect?.(),
          going: () => setLeaving(true),
          gone: () => {
            closing.current = 'returned';
            setOpen(false);
          },
        })
      : null;

  if (!trigger) return createElement(Fragment, null, list, asSheet);

  const theirs = (trigger.props ?? {}) as Record<string, unknown> & { ref?: Ref<HTMLElement> };
  const call = (name: string, event: unknown): boolean => {
    const fn = theirs[name];
    if (typeof fn === 'function') (fn as (e: unknown) => void)(event);
    return Boolean((event as { defaultPrevented?: boolean }).defaultPrevented);
  };
  const trigger$ = cloneElement(trigger, {
    ref: triggerRef,
    'aria-haspopup': 'menu',
    'aria-expanded': drawn,
    'aria-controls': drawn ? menuId : undefined,
    'data-state': drawn ? 'open' : 'closed',
    onClick: (event: ReactMouseEvent<HTMLElement>) => {
      if (call('onClick', event)) return;
      // A click from the keyboard (↵ or Space on a button) has no detail: focus goes to the first line.
      setLanding(event.detail === 0 ? 'first' : 'menu');
      if (leaving) {
        setLeaving(false);
        setRound((n) => n + 1);
        wasOpen.current = false;
        return;
      }
      setOpen(!open);
    },
    onKeyDown: (event: ReactKeyboardEvent<HTMLElement>) => {
      if (call('onKeyDown', event)) return;
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        setLanding(event.key === 'ArrowDown' ? 'first' : 'last');
        if (leaving) {
          setLeaving(false);
          setRound((n) => n + 1);
          wasOpen.current = false;
          return;
        }
        setOpen(true);
      }
    },
  } as Record<string, unknown>);
  return createElement(Fragment, null, trigger$, list, asSheet);
}

// ------------------------------------------------------------------------------------------------ the sheet of lines
// The menu's form under the touch scope. A modal sheet fitted to its lines and titled by the menu's name, each line a
// finger's height, its keys left out (they are a keyboard's), a line that cannot act saying why under its word. A
// submenu is a page that slides in, titled by its line, with Back in the head's first place. A tap runs a line once
// and closes the sheet; a tick line flips and stays. Esc and the system's Back go back a page, and close from the
// first; the scrim, a pull down and Done close it; ⇥ closes it as at a desk. Focus moves into the lines and goes back
// to what opened the menu.
type MenuSheetProps = {
  items: readonly MenuEntry[];
  /** The first page's title: the menu's name. */
  title: string;
  menuId: string;
  /** Where focus lands as it opens: the first line (opened from the keyboard), the last (↑), or the lines (a press). */
  landing: 'first' | 'last' | 'menu';
  /** Lines still coming, drawn as that many quiet lines. */
  loading?: number | undefined;
  /** What focus goes back to. */
  opener(): Opener;
  /** A line chosen: called once the sheet has closed and given focus back. */
  run(item: MenuItem): void;
  /** The sheet starts going down: the menu reads as closed from now (a press on its trigger opens it afresh). */
  going(): void;
  /** The sheet has gone down (a line ran, or one of the sheet's ways closed it: the scrim, a pull down, Done, Esc or
   *  Back on the first page): the menu is closed. */
  gone(): void;
};

type StackNow = ReturnType<typeof useSheetStack>;

/** What the pages of one sheet of lines share. */
type Pages = {
  items: readonly MenuEntry[];
  menuId: string;
  loading: number;
  run(item: MenuItem): void;
  /** ⇥ or ⇧ ⇥: the sheet closes and gives focus back at once, running nothing. */
  leave(): void;
  /** The stack of pages, as the page on top last saw it. */
  stack: { current: StackNow | null };
  /** A page coming back into view gives focus to the line that opened the page above it: by the page's path. Kept
   *  until that page is pushed afresh. */
  cameFrom: Map<string, number>;
  /** Whether the page last pushed was opened from the keyboard: it lands on its first line, else on its lines. */
  byKeys: { current: boolean };
};
const PagesContext = createContext<Pages | null>(null);

/** The lines at a path of submenus. */
function entriesAt(items: readonly MenuEntry[], path: readonly number[]): readonly MenuEntry[] {
  let entries = items;
  for (const index of path) {
    const entry = entries[index];
    entries = entry && isItem(entry) && entry.items ? entry.items : [];
  }
  return entries;
}

const LINE = '[role="menuitem"], [role="menuitemcheckbox"]';
const usableLines = (list: Element): HTMLElement[] => Array.from(list.querySelectorAll<HTMLElement>(LINE)).filter((el) => !el.hasAttribute('aria-disabled'));

/** One page of the sheet: the lines of one level. */
function Lines(props: { path: readonly number[]; title: string }): JSX.Element {
  const { path, title } = props;
  const pages = useContext(PagesContext) as Pages;
  const stack = useSheetStack();
  const platform = useKeyPlatform();
  const baseId = useId();
  const list = useRef<HTMLDivElement | null>(null);
  const [active, setActive] = useState(-1);
  const seek = useTypeahead();
  const entries = entriesAt(pages.items, path);
  const key = path.join('/');
  const usable = entries.map((entry, index) => (isItem(entry) && !isOff(entry) ? index : -1)).filter((i) => i >= 0);

  const focusLine = useCallback((index: number) => {
    setActive(index);
    const el = list.current?.querySelector<HTMLElement>(`[data-index="${index}"]`);
    if (!el) return;
    el.focus({ preventScroll: true });
    el.scrollIntoView?.({ block: 'nearest' });
  }, []);

  // The page on top tells the sheet how to go back. A page that comes back into view gives focus to the line that
  // opened the page above it; a page pushed, to its first line. The first page's focus is the sheet's landing.
  useBrowserLayoutEffect(() => {
    pages.stack.current = stack;
  });
  // Read, not taken: React's strict mode runs this twice as the page comes back, and both runs land on the same line.
  useBrowserLayoutEffect(() => {
    const from = pages.cameFrom.get(key);
    if (from !== undefined) focusLine(from);
    else if (path.length > 0) {
      // From the keyboard, its first line in hand; by a finger, the lines themselves, none of them filled.
      const first = usable[0];
      if (pages.byKeys.current && first !== undefined) focusLine(first);
      else list.current?.focus({ preventScroll: true });
    }
  }, []);

  const choose = (index: number, byKeys = false): void => {
    const entry = entries[index];
    if (!entry || !isItem(entry)) return;
    if (isOff(entry)) {
      // A line that cannot act takes focus, so its reason (its description) is heard; it runs nothing.
      focusLine(index);
      return;
    }
    if (entry.items) {
      pages.cameFrom.set(key, index);
      const next = [...path, index];
      // A page pushed afresh starts at its first line, whatever was done in it the last time it showed.
      pages.cameFrom.delete(next.join('/'));
      pages.byKeys.current = byKeys;
      stack.push({ id: next.join('/'), title: entry.label, body: createElement(Lines, { path: next, title: entry.label }) });
      return;
    }
    if (entry.checked !== undefined) {
      // A tick line flips and the sheet stays.
      setActive(index);
      entry.onSelect?.();
      return;
    }
    pages.run(entry);
  };

  const move = (by: 1 | -1): void => {
    if (!usable.length) return;
    const at = usable.indexOf(active);
    const next = at < 0 ? (by === 1 ? usable[0] : usable[usable.length - 1]) : usable[(at + by + usable.length) % usable.length];
    if (next !== undefined) focusLine(next);
  };

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    const rtl = isRtl(list.current);
    const take = (): void => {
      event.preventDefault();
      event.stopPropagation();
    };
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      take();
      move(event.key === 'ArrowDown' ? 1 : -1);
    } else if (event.key === 'Home' || event.key === 'End') {
      take();
      const to = usable[event.key === 'Home' ? 0 : usable.length - 1];
      if (to !== undefined) focusLine(to);
    } else if (event.key === 'Enter' || event.key === ' ') {
      take();
      if (active >= 0) choose(active, true);
    } else if (event.key === (rtl ? 'ArrowLeft' : 'ArrowRight')) {
      take();
      const entry = entries[active];
      if (entry && isItem(entry) && entry.items && !isOff(entry)) choose(active, true);
    } else if (event.key === (rtl ? 'ArrowRight' : 'ArrowLeft')) {
      take();
      if (stack.depth > 1) stack.pop();
    } else if (event.key === 'Tab') {
      // As at a desk: ⇥ and ⇧ ⇥ close the menu, and focus moves on from what opened it. The sheet's own hold on ⇥
      // is not asked (closed, it holds nothing), and the browser's move starts from where focus is now back.
      event.stopPropagation();
      pages.leave();
      // Back inside a sheet that holds focus (a dial's, under its menu): ⇥ goes round inside it, never out of it.
      const at = list.current?.ownerDocument.activeElement;
      const holder = at?.closest('[aria-modal="true"]');
      const around = holder ? focusables(holder) : [];
      const first = around[0];
      const last = around[around.length - 1];
      if (!first || !last) return;
      if (!event.shiftKey && at === last) {
        event.preventDefault();
        first.focus();
      } else if (event.shiftKey && at === first) {
        event.preventDefault();
        last.focus();
      }
    } else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey && !event.nativeEvent.isComposing) {
      take();
      const found = seek(event.key, entries.map((e) => (isItem(e) ? e.label : null)), active);
      if (found >= 0) focusLine(found);
    }
  };

  const icons = entries.some((e) => isItem(e) && e.icon !== undefined);
  const marks = entries.some((e) => isItem(e) && (e.items || e.checked !== undefined));

  const drawLine = (entry: MenuEntry, index: number): ReactNode => {
    if (!isItem(entry)) {
      if (entry.type === 'separator') return createElement('div', { key: index, role: 'separator', className: 'pu-sheetmenu__separator' });
      return createElement('div', { key: index, role: 'presentation', className: 'pu-sheetmenu__group' }, entry.label);
    }
    const off = isOff(entry);
    const reason = typeof entry.disabled === 'string' ? entry.disabled : undefined;
    const reasonId = reason ? `${baseId}-${index}-why` : undefined;
    return createElement(
      'div',
      {
        key: index,
        'data-index': index,
        role: entry.checked !== undefined ? 'menuitemcheckbox' : 'menuitem',
        tabIndex: -1,
        className: 'pu-sheetmenu__line',
        'aria-checked': entry.checked === undefined ? undefined : entry.checked,
        'aria-haspopup': entry.items ? 'menu' : undefined,
        'aria-disabled': off || undefined,
        'aria-describedby': reasonId,
        'aria-keyshortcuts': entry.keys ? ariaKeys(entry.keys, platform) : undefined,
        'data-danger': entry.danger || undefined,
        'data-active': active === index || undefined,
        'data-pu-line': entry.id,
        onClick: () => choose(index),
        // Focus put on a line from outside (the sheet's landing) puts it in hand too.
        onFocus: () => setActive(index),
        onContextMenu: (event: { preventDefault(): void }) => event.preventDefault(),
        onPointerEnter: (event: { pointerType: string }) => {
          if (event.pointerType === 'mouse' && !off) focusLine(index);
        },
      },
      icons ? createElement('span', { className: 'pu-sheetmenu__icon', 'aria-hidden': true }, entry.icon ?? null) : null,
      // A reason stands whole under the word, on as many lines as it needs (a finger cannot rest on a line to read
      // what is cut), and is the line's description. The word stays on one line.
      reason !== undefined
        ? createElement(
            'span',
            { className: 'pu-sheetmenu__text' },
            createElement('span', { className: 'pu-sheetmenu__word' }, entry.label),
            createElement('span', { id: reasonId, className: 'pu-sheetmenu__why' }, reason),
          )
        : createElement('span', { className: 'pu-sheetmenu__word' }, entry.label),
      // Keys are a keyboard's: none on a phone. A value stands at the end.
      entry.hint !== undefined ? createElement('span', { className: 'pu-sheetmenu__hint' }, entry.hint) : null,
      marks
        ? createElement(
            'span',
            { className: entry.items ? 'pu-sheetmenu__mark pu-sheetmenu__mark--sub' : 'pu-sheetmenu__mark', 'aria-hidden': true },
            entry.items ? createElement(Glyph, { name: 'chevron-right' }) : entry.checked ? createElement(Glyph, { name: 'check' }) : null,
          )
        : null,
    );
  };

  const coming = path.length === 0 ? pages.loading : 0;
  return createElement(
    'div',
    {
      ref: list,
      role: 'menu',
      tabIndex: -1,
      className: 'pu-sheetmenu',
      'aria-label': title,
      'aria-orientation': 'vertical',
      'data-pu-menu': pages.menuId,
      'data-pu-menu-level': path.length,
      'data-icons': icons || undefined,
      'data-marks': marks || undefined,
      onKeyDown,
    },
    entries.map(drawLine),
    Array.from({ length: Math.max(0, coming) }, (_, i) =>
      createElement('div', { key: `s${i}`, className: 'pu-sheetmenu__line pu-sheetmenu__line--coming', 'aria-hidden': true }, createElement('span', { className: 'pu-skeleton' })),
    ),
  );
}

/** The menu's phone form: a modal sheet of lines, fitted to them, with its submenus as pages. */
function MenuSheet(props: MenuSheetProps): JSX.Element {
  const { items, title, menuId, landing, loading } = props;
  const latest = useRef(props);
  latest.current = props;
  // Going down: the sheet closes at once (its layer gone, focus given back) and is drawn through its close; the menu
  // is told closed after it, so the sheet slides away even when its owner stops drawing the menu as it hears it.
  const [going, setGoing] = useState(false);
  const home = useRef<HTMLSpanElement | null>(null);
  useEffect(() => {
    if (!going) return;
    const view = home.current?.ownerDocument.defaultView;
    const timer = setTimeout(() => latest.current.gone(), view?.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 0 : CLOSE_MS);
    return () => clearTimeout(timer);
  }, [going]);
  const goDown = (): void => {
    // Drawn closed now, so focus is back where it belongs before anything runs.
    flushSync(() => {
      setGoing(true);
      latest.current.going();
    });
  };
  const stack = useRef<StackNow | null>(null);
  const [cameFrom] = useState(() => new Map<string, number>());
  const byKeys = useRef(false);
  const pages = useMemo<Pages>(
    () => ({
      items,
      menuId,
      loading: loading ?? 0,
      run: (item) => {
        goDown();
        latest.current.run(item);
      },
      leave: goDown,
      stack,
      cameFrom,
      byKeys,
    }),
    [items, menuId, loading, cameFrom],
  );
  const steer = useMemo<SheetSteer>(
    () => ({
      land: (sheet) => {
        const list = sheet.querySelector<HTMLElement>('[role="menu"]');
        if (!list) return null;
        const lines = usableLines(list);
        if (landing === 'first' && lines.length) return lines[0] ?? list;
        if (landing === 'last' && lines.length) return lines[lines.length - 1] ?? list;
        return list;
      },
      giveBack: () => latest.current.opener(),
      // Esc and the system's Back go back a page; on the first, they close.
      back: () => {
        const s = stack.current;
        if (!s || s.depth <= 1) return false;
        s.pop();
        return true;
      },
    }),
    [landing],
  );
  const root = useMemo(() => ({ id: 'menu', title, body: createElement(Lines, { path: [], title }) }), [title]);
  // The trigger's aria-controls names the sheet, whichever page it shows.
  const named = useCallback(
    (el: HTMLDivElement | null) => {
      if (el && el.id !== menuId) el.id = menuId;
    },
    [menuId],
  );
  return createElement(
    SheetSteerContext.Provider,
    { value: steer },
    createElement('span', { ref: home, hidden: true }),
    createElement(Sheet, {
      modal: true,
      closable: true,
      detents: ['fit'],
      detent: going ? 'closed' : 'fit',
      onDetent: (d) => {
        if (d === 'closed') {
          setGoing(true);
          latest.current.going();
        }
      },
      side: 'auto',
      className: 'pu-sheetmenu-sheet',
      ref: named,
      children: createElement(PagesContext.Provider, { value: pages }, createElement(Sheet.Stack, { root })),
    }),
  );
}
