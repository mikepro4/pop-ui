'use client';
// A list of commands that opens from a button or at a point (a right click): as wide as its longest line with its
// keys at the end, every line on one line, with submenus that open to the end side. The mechanism every right-click
// menu of POP UI is drawn with.
//
// Each level is drawn at the end of the body, with the scope (theme, density, direction, language) of the place it
// was opened from, placed beside its anchor and flipped to fit; a submenu beside its line. Each level is a layer of
// its own: Esc closes the top one, a press outside closes the levels it misses. Focus moves through the lines (the
// line in hand has the focus), letters jump to a line, and choosing a line closes the menu, gives focus back, then
// runs the line. What it stands at scrolled away, a change of the window's size or the window losing focus closes it; what
// scrolls elsewhere does not.
//
// Under the touch scope the same menu is a sheet of lines (MenuSheet, menu-sheet.ts): a modal sheet fitted to its
// lines, each a finger's height, its submenus pages of the sheet. The props are the same. What both forms share (the
// lines' types, which lines can act, the typeahead) is menu-lines.ts.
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
import { isComposed } from './composed.ts';
import { edgesOf, followScope, isRtl, keepScroll, standBeside, watchPlace } from './float.ts';
import { focusIsIn, hadKeyboard, isFocusable, rememberOpener, returnFocus, type Opener } from './focus.ts';
import { ariaKeys, useKeyPlatform } from './key-hint.ts';
import { useTouchScope } from './density.ts';
import { useLayer } from './layers.ts';
import { useLeaving } from './leaving.ts';
import { LineInside } from './menu-line.ts';
import { isItem, isOff, saysMore, useTypeahead, type MenuEntry, type MenuItem } from './menu-lines.ts';
import { MenuSheet } from './menu-sheet.ts';
import { usePageTheme } from './page-theme.ts';
import { anchorElement, joinRefs, useBrowserLayoutEffect, type Align, type Anchor, type Side } from './parts.ts';
import { pointEdges, type Edges } from './place.ts';
import { Tooltip } from './tooltip.ts';
import { guardLift } from './lift-guard.ts';

export type { MenuEntry, MenuItem } from './menu-lines.ts';

export type MenuProps = {
  items: readonly MenuEntry[];
  /** The button that opens it; it gets aria-haspopup, aria-expanded and the keys. */
  trigger?: ReactElement;
  /** Open beside an element or at a point, without a trigger. */
  anchor?: Anchor;
  /** Its accessible name; on a phone, the sheet's title. */
  label?: string;
  /** On a phone, the sheet's title where that is another: the name of the thing it is the menu of ("Glow", of "Glow menu"). */
  title?: string;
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
   * it is read from whether the keyboard had focus. With a trigger it is read from its press; "keyboard" then puts
   * focus on the first line at a desk however it was pressed: a menu that is walked by the keys more often than not.
   */
  openedBy?: 'keyboard' | 'pointer' | 'hold';
};

/** Where focus goes as a level opens, or is asked to again: its first line, its last, the menu itself (opened by a
 *  press), or nowhere (a submenu opened by the pointer resting on its line: the keys stay with that line). */
type Landing = 'first' | 'last' | 'menu' | 'none';

const SUBMENU_REST_MS = 100;
/** The menu's inset: a submenu's first line stands level with the line that opened it. */
const INSET = 4;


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
  /** Level 0: the anchor; a submenu: its line beside its menu. */
  anchor: () => Edges | null;
  /** Changes when the anchor moves (a point opened again elsewhere): the level is placed again. */
  anchorKey: string;
  /** What had the focus as it opened, or opened it. */
  opener: () => Element | null;
  /** What stays the same while the menu's levels come and go. */
  part: object;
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
  /** Level 0: what it stands at. */
  standsAt?: () => Element | null | undefined;
  /** Run a line: close everything, give focus back, run it. */
  run(item: MenuItem): void;
  /** Esc or ←: close this level and give focus back to what opened it. */
  back(): void;
  /** A press outside: close this level, focus left where the press put it. */
  dismiss(): void;
  /** ⇥: close everything; focus goes on from the trigger. */
  leave(): void;
  /** The pointer reached this list (a submenu), or one `deeper` in it: its parent keeps it open, and a mouse or a pen
   *  gives it back the line that opened it, whatever it crossed on its way. */
  onEnter?(pointer: string, deeper?: boolean): void;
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

  /** `pointed`: the line is under a pointer that has come to rest there. */
  const focusLine = useCallback((index: number, pointed = false) => {
    setActive(index);
    const el = lines.current.get(index);
    const box = panel.current;
    if (!el) return;
    el.focus({ preventScroll: true });
    // A list taller than its room scrolls itself, never the page, to show the line in hand; but not away from under a pointer.
    if (!pointed && box && box.scrollHeight > box.clientHeight) {
      if (el.offsetTop < box.scrollTop) box.scrollTop = el.offsetTop - INSET;
      else if (el.offsetTop + el.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTop = el.offsetTop + el.offsetHeight - box.clientHeight + INSET;
    }
  }, []);

  const stopSubTimer = (): void => {
    if (subTimer.current) clearTimeout(subTimer.current);
    subTimer.current = null;
  };
  useEffect(() => stopSubTimer, []);

  useLeaving(panel, { part: props.part });
  // Every level is a layer: Esc closes the top one, a press outside closes each level it misses.
  useLayer(true, {
    holds: (node) => Boolean(panel.current?.contains(node) || props.alsoHolds?.(node)),
    surface: () => panel.current,
    opener: () => props.opener(),
    beside: () => props.standsAt?.(),
    keys: true,
    escape: () => back(),
    outside: () => dismiss(),
  });

  // What a person scrolls in the list is kept across a placement.
  useBrowserLayoutEffect(() => (panel.current ? keepScroll(panel.current) : undefined), []);

  // Placed once drawn, in the scope of where it was opened, and again only when its lines or its anchor change.
  const shape = entries.map((e) => (isItem(e) ? `${e.label}\t${e.more ?? ''}\t${e.keys ?? ''}\t${e.items ? '>' : ''}` : e.type)).join('\n') + `\n${loading ?? 0}`;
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
    } else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey && !isComposed(event.nativeEvent)) {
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
        ...saysMore(entry, lineId(index), reasonId),
        'aria-keyshortcuts': entry.keys ? ariaKeys(entry.keys, platform, entry.otherKeys) : undefined,
        'data-danger': entry.danger || undefined,
        'data-active': active === index || undefined,
        'data-pu-line': entry.id,
        onPointerEnter: (event: { pointerType: string }) => {
          if (event.pointerType === 'touch') return;
          focusLine(index, true);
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
      createElement(LineInside, { item: entry, id: lineId(index), icons, marks }),
      reasonId ? createElement('span', { id: reasonId, hidden: true }, reason) : null,
    );
    return createElement(Tooltip, { key: index, label: reason ?? '', kind: 'label', side: endSide, ...(reason ? {} : { open: false }), children: line });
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
          opener: () => lines.current.get(sub.index) ?? panel.current,
          part: props.part,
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
          onEnter: (pointer, deeper) => {
            stopSubTimer();
            onEnter?.(pointer, true);
            if (pointer === 'touch') return;
            // Every level lights the line that is open; the keys, if they were left at one of them, go to the last of these.
            const keys = document.activeElement?.closest('[data-pu-menu-level]')?.getAttribute('data-pu-menu-level');
            if (!deeper && keys && Number(keys) <= level) focusLine(sub.index, true);
            else setActive(sub.index);
          },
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
      onPointerEnter: (event: { pointerType: string }) => onEnter?.(event.pointerType),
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
  usePageTheme();
  const [own, setOwn] = useState(defaultOpen);
  const open = given ?? own;
  const [landing, setLanding] = useState<Landing>('menu');
  const triggerEl = useRef<HTMLElement | null>(null);
  // What had focus as it opened, read as it opens (before the list moves focus in), to give it back.
  const wasOpen = useRef(false);
  const atAnchorLanding = useRef<Landing>('menu');
  const opener = useRef<Opener>({ element: null, around: [] });
  const point = anchor && !('current' in anchor) ? anchor : null;
  const anchorKey = point ? `${point.x},${point.y}` : '';
  // What a point was over that does not say so: asked as it opens, before the menu itself may lie there.
  const over = useRef<Element | null>(null);
  if (open && !wasOpen.current) {
    over.current = point && typeof document !== 'undefined' ? (document.elementFromPoint?.(point.x, point.y) ?? null) : null;
    // A menu opened at an anchor from the keyboard (⇧ F10 on a focused thing) lands on its first line.
    if (!trigger) atAnchorLanding.current = (openedBy ? openedBy === 'keyboard' : keyboardHasFocus()) ? 'first' : 'menu';
    const focused = typeof document === 'undefined' ? null : hadKeyboard(document);
    // Focus goes back to what had it. At a point taken on an element that can take focus (a row's field, a button),
    // to that element, unless what had focus was inside it.
    // Not an element the page has made inert (a row under the modal sheet its dial's menu was opened from): then what
    // had focus, inside that sheet.
    const from = point && isFocusable(point.from) && !point.from.closest('[inert]') ? point.from : null;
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
  /** Where it was opened from (a point names its element). */
  const openedAt = (): Element | null =>
    triggerEl.current ?? anchorElement(anchor) ?? (point && (point.from ?? (typeof document === 'undefined' ? null : document.elementFromPoint?.(point.x, point.y)))) ?? null;
  // Under the touch scope, read as it renders.
  const touch = useTouchScope(openedAt);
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

  /** What it stands at, whose going closes it. */
  const standsAt = (): Element | null | undefined => (point ? (point.from ?? over.current) : (anchorElement(anchor) ?? triggerEl.current));
  const [along, setAlong] = useState(0);
  // A sheet is not a thing placed beside its anchor: a scroll behind it or a turn of the phone leaves it open.
  useEffect(() => {
    if (!open || touch) return;
    const home = doc();
    const inside = (el: Element | null | undefined): boolean => Boolean(el?.closest(`[data-pu-menu="${menuId}"]`));
    return watchPlace(home?.defaultView, {
      at: standsAt,
      point,
      own: inside,
      gone: () => close(inside(home?.activeElement) ? 'back' : 'away'),
      along: () => setAlong((n) => n + 1),
    });
  }, [open, menuId, touch, anchorKey]);

  // As it closes by any other way than a press outside (its owner set open to false), focus left inside it goes back to
  // what had it.
  useEffect(() => {
    if (!open) return;
    closing.current = null;
    const home = doc();
    const view = home?.defaultView;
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
      if (home && closing.current === null && focusIsIn(home, null)) returnFocus(home, opener.current);
    };
    // close and giveBack read refs only.
  }, [open, menuId, touch]);

  // Opened by a hold, the finger is still down: its lift is guarded (lift-guard.ts), so it neither takes focus from
  // the menu nor closes it or runs a line. The click it may still make is stopped wherever it lands, and focus is put
  // back in the menu; the guard comes off at that click, the next press, or a second after the lift.
  useBrowserLayoutEffect(() => {
    if (!open || openedBy !== 'hold') return;
    const view = doc()?.defaultView;
    if (!view) return;
    const inMenu = (): boolean => Boolean(view.document.activeElement?.closest?.(`[data-pu-menu="${menuId}"]`));
    const guard = guardLift(view, {
      held: true,
      regain: () => {
        if (!inMenu()) view.document.querySelector<HTMLElement>(`[data-pu-menu="${menuId}"][data-pu-menu-level="0"]`)?.focus({ preventScroll: true });
      },
    });
    return guard.off;
  }, [open]);

  const scopeFrom = (): Element | null => openedAt() ?? opener.current.element;
  const anchorEdges = (): Edges | null => {
    if (point) return pointEdges(point);
    const el = anchorElement(anchor) ?? triggerEl.current;
    return el ? edgesOf(el) : null;
  };

  const list = open && !touch
    ? createElement(MenuList, {
        menuId,
        entries: items,
        level: 0,
        anchor: anchorEdges,
        anchorKey: `${anchorKey} ${along}`,
        opener: () => triggerEl.current ?? opener.current.element ?? scopeFrom(),
        part: opener,
        standsAt,
        scopeFrom,
        side,
        align,
        gap: point ? 2 : 6,
        label,
        minWidth,
        loading,
        landing: trigger ? (landing === 'menu' && openedBy === 'keyboard' ? 'first' : landing) : atAnchorLanding.current,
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
  const named = open && touch ? (label ?? triggerEl.current?.getAttribute('aria-label') ?? triggerEl.current?.textContent?.trim() ?? '') : '';
  const asSheet =
    open && touch
      ? createElement(MenuSheet, {
          key: round,
          items,
          label: named,
          title: props.title ?? named,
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
