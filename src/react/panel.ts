'use client';
// A surface that holds one part of an editor: a 36 px head with its title (or tabs) and its actions, a body that is
// its one scroller, an optional foot. A region landmark named by its title. A right click on its ground (where nothing
// more particular answers), ⇧ F10 on the panel itself, or a finger held still on its ground opens its menu. Under the
// touch scope the same children are drawn in a Sheet with its title, its head (tabs) filling the sheet's first row and
// its actions in the row after. Docked in a
// PanelGroup (`dock`), it resizes by its edge and folds to a rail: the group tells it its side and its fold, and gives
// it the fold button its head shows at its outer edge; docked, it stays a panel under touch (the group is a desk's).
import { createElement, Fragment, useCallback, useContext, useId, useMemo, useRef, useState, type JSX, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type ReactNode, type Ref } from 'react';
import { useTouchScope } from './density.ts';
import { DockRegisterContext, DockSlotContext } from './dock-slot.ts';
import type { MenuEntry } from './menu.ts';
import { cx, headingOf, joinRefs, ownEvents, renderPart, useBrowserLayoutEffect, warnOnce, type RenderProp } from './parts.ts';
import { Sheet, type SheetProps } from './sheet.ts';
import { SkeletonRows } from './skeleton.ts';
import { useLongPress, type LongPressAt } from './use-long-press.ts';
import { useOutOfSight } from './out-of-sight.ts';
import { isMenuKey, placeAt, placeOf, useOwnMenu } from './part-menu.ts';
import { onWords } from './menu-host.ts';

/** Docked to a side of a panel group: resized by its edge, folded to a rail. */
export type PanelDock = {
  side: 'start' | 'end';
  size?: number;
  onSize?(px: number): void;
  min: number;
  max: number;
  /** Where a double-click on the edge returns it. */
  rest: number;
  folded?: boolean;
  onFold?(folded: boolean): void;
  /** What it shows folded: 40 px that still works. */
  rail?: ReactNode;
};

export type PanelProps = {
  id: string;
  title?: ReactNode;
  /** Replaces the title: tabs. */
  head?: ReactNode;
  /** Icon buttons, 24 px, 2 px apart. */
  actions?: ReactNode;
  /** Under the head, and not scrolled with the body: what the panel is about, a search. In the sheet it stays at the
   *  top as the rest scrolls. */
  under?: ReactNode;
  foot?: ReactNode;
  /** The body without its 8 px inset. */
  flush?: boolean;
  /** Its accessible name when the title is not plain words. */
  label?: string;
  /** The title's heading level. Default 2. */
  level?: 2 | 3 | 4;
  /** Rows still coming: the head stays, the body shows quiet rows of a row's height. */
  loading?: boolean;
  /** Its form under the touch scope; false keeps it a panel. Default: a sheet with peek, half and full. */
  sheet?: Omit<SheetProps, 'children'> | false;
  /** Honoured inside a PanelGroup (or an EditorShell's region); ignored, with a warning in development, outside one. */
  dock?: PanelDock;
  /** The menu of its ground (a right click where nothing more particular is). */
  menu?: readonly MenuEntry[] | false;
  className?: string;
  /** A key pressed in it (not in what floats out of it), before its own keys, in either of its forms. */
  onKeyDown?(event: ReactKeyboardEvent<HTMLElement>): void;
  children: ReactNode;
  ref?: Ref<HTMLElement>;
  render?: RenderProp<{ folded: boolean }>;
  /** Marks of your own, on its element in either of its forms. */
  [mark: `data-${string}`]: string | number | boolean | undefined;
};


/** Whether a press landed on the ground of `surface`: not on a control, a row or a head of its own. */
export function onGround(target: Element | null, surface: Element | null): boolean {
  if (!target || !surface) return false;
  const owner = target.closest('button, a[href], input, select, textarea, [role]:not([role="heading"]), [tabindex], [contenteditable], .pu-section__head');
  return !owner || owner === surface || !surface.contains(owner) || owner.classList.contains('pu-panel__body') || owner.classList.contains('pu-panel__sheet');
}

/**
 * Whether a finger's hold on `target` is on the ground of `surface`: its ground, and not on words (words are text a
 * finger selects: its hold is the system's there). Its head, title and all, is its own, as a section's head is the
 * section's: only a control in it is not.
 */
function heldOnGround(target: Element, surface: Element | null): boolean {
  if (!onGround(target, surface)) return false;
  const head = target.closest('.pu-panel__head');
  if (head && head.closest('[data-pu-panel]') === surface) return true;
  return !onWords(target);
}

/**
 * Whether a box holds more than it shows, and the ref of that box. It is read where the browser has just laid the page out
 * (a ResizeObserver's turn) and never as it is drawn, so it asks for no layout of its own: once it stands, as its size or
 * that of anything in it changes, as something comes into it or goes, and after a drawing that puts something else in it
 * (`holds`).
 * A page may be drawn while the browser is telling sizes. Whatever begins to be watched then can no longer be told of in
 * that frame, and the window hears of that as an error: so what has gone is let go at once, and what has come is watched
 * from the next frame on.
 */
function useOverflow(holds: readonly unknown[]): [boolean, (box: HTMLElement | null) => void] {
  const [more, setMore] = useState(false);
  const told = useRef(false);
  const watch = useRef<{ again(): void; stop(): void } | null>(null);
  const box = useCallback((el: HTMLElement | null): void => {
    watch.current?.stop();
    watch.current = null;
    const view = el?.ownerDocument.defaultView as (Window & typeof globalThis) | null | undefined;
    if (!el || !view) return;
    const read = (): void => {
      const now = el.scrollHeight > el.clientHeight + 1;
      if (now !== told.current) setMore((told.current = now));
    };
    if (!view.ResizeObserver) {
      watch.current = { again: read, stop() {} };
      return;
    }
    const sizes = new view.ResizeObserver(read);
    const watched = new Set<Element>();
    let asked = 0;
    const begin = (): void => {
      asked = 0;
      for (const one of el.children) {
        if (!watched.has(one)) sizes.observe(one);
        watched.add(one);
      }
      // The box tells its own size once more, so that it is read whatever has changed: words in no element tell nothing.
      sizes.unobserve(el);
      sizes.observe(el);
    };
    const again = (): void => {
      for (const one of watched) {
        if (one.parentNode === el) continue;
        sizes.unobserve(one);
        watched.delete(one);
      }
      asked ||= view.requestAnimationFrame(begin);
    };
    const comings = new view.MutationObserver(again);
    comings.observe(el, { childList: true });
    watch.current = {
      again,
      stop() {
        view.cancelAnimationFrame(asked);
        sizes.disconnect();
        comings.disconnect();
      },
    };
  }, []);
  useBrowserLayoutEffect(() => watch.current?.again(), holds);
  return [more, box];
}

export function Panel(props: PanelProps): JSX.Element {
  const { id, title, flush = false, label, level = 2, loading = false, sheet, dock, menu, className, render } = props;
  const marks = Object.fromEntries(Object.entries(props).filter(([name]) => name.startsWith('data-')));
  const titleId = useId();
  const root = useRef<HTMLElement | null>(null);
  const ground = useRef<HTMLDivElement | null>(null);
  const marker = useRef<HTMLSpanElement | null>(null);
  // Docked: the region it stands in says so, for the panel of its id (another Panel inside the docked one is not).
  const region = useContext(DockSlotContext);
  const slot = region && region.id === id ? region : null;
  const register = useContext(DockRegisterContext);
  const touch = useTouchScope(() => root.current ?? marker.current);
  const asSheet = touch && sheet !== false && !slot;
  // Folded away, what it holds is drawn after what is seen; its name, its dock and its element are not.
  const given = useMemo(() => ({ head: props.head, actions: props.actions, under: props.under, foot: props.foot, children: props.children }), [props.head, props.actions, props.under, props.foot, props.children]);
  const away = useOutOfSight(given, slot?.folded ?? false);
  const { head, actions, under, foot, children } = away.drawn;
  // The body takes the keyboard (the arrows scroll it) only when it has something to scroll.
  const [scrolls, body] = useOverflow([children, loading, asSheet]);

  if (dock && !slot && !register) warnOnce('a Panel’s `dock` is honoured inside a PanelGroup; outside one it is ignored.');

  // Inside a group's region, at any depth (a consumer's component that draws the Panel), it tells the group it is a
  // docked panel, with its numbers; the group then draws its slot, edge and rail round it.
  const registered = useRef({ dock, menu, title: label ?? (typeof title === 'string' ? title : id) });
  registered.current = { dock, menu, title: label ?? (typeof title === 'string' ? title : id) };
  useBrowserLayoutEffect(() => {
    if (!register || !dock) return;
    register({ id, dock: registered.current.dock!, title: registered.current.title, menu: registered.current.menu });
    return () => register(null);
  }, [register, id, dock?.side, dock?.min, dock?.max, dock?.rest, dock?.size, dock?.folded, dock?.rail, registered.current.title, menu]);

  const lines = Array.isArray(menu) && menu.length ? menu : null;
  const surface = (): HTMLElement | null => root.current ?? ground.current;
  const surfaceRef = useMemo(
    () => ({
      get current() {
        return root.current ?? ground.current;
      },
    }),
    [],
  );
  const name = label ?? (typeof title === 'string' ? title : undefined);
  // Its menu, given to a context-menu provider when there is one: its lines, then the registry's for a panel; with
  // menu={false}, the registry's panel menu (it writes data-menu="panel"). A finger's hold is its own only on its
  // ground: on a control inside it, what the registry says of the control answers.
  const owned = useOwnMenu(surfaceRef, menu === false ? false : (lines ?? []), 'panel', {
    name: name ?? id,
    accepts: (target, how) => how !== 'hold' || heldOnGround(target, surface()),
    from: surface,
  });
  const hasMenu = lines !== null || (owned.joined && menu === false);
  // A finger or a pen held still on the ground, or a right click where no control answered first: its menu. A hold
  // that a part inside already answered (a dial's own menu) is that part's alone. A hold off its ground is not its
  // own, inside a provider or not: no tick, no swallowed click (the control's press runs), and a provider may answer.
  const { handlers: hold } = useLongPress((at) => owned.show(placeOf(at), at.target), {
    yieldInside: true,
    accept: (at: LongPressAt) => hasMenu && owned.opens('hold', at.target),
  });
  const onContextMenu = (event: ReactMouseEvent<HTMLElement>): void => {
    if (hasMenu) owned.handlers.onContextMenu(event);
  };
  const onKeyDown = (event: ReactKeyboardEvent<HTMLElement>): void => {
    props.onKeyDown?.(event);
    if (event.defaultPrevented || !hasMenu || event.target !== event.currentTarget || !isMenuKey(event) || !owned.opens('keyboard', event.currentTarget)) return;
    event.preventDefault();
    owned.show(placeAt(event.currentTarget), event.currentTarget);
  };
  const menu$ = owned.menu;
  const content = loading ? createElement(SkeletonRows, { count: 4, row: 'value' }) : children;
  const pressHandlers = ownEvents({
    onPointerDown: hold.onPointerDown,
    onPointerMove: hold.onPointerMove,
    onPointerUp: hold.onPointerUp,
    onPointerCancel: hold.onPointerCancel,
    onPointerLeave: hold.onPointerLeave,
    onContextMenu,
  });

  if (asSheet) {
    // Turned, the panel's sheet stands at the side, as the sheet's spec draws a turned phone.
    const sheetProps: Omit<SheetProps, 'children'> = { side: 'auto', ...(sheet ?? {}) };
    return createElement(
      Fragment,
      null,
      createElement('span', { ref: marker, hidden: true }),
      createElement(Sheet, {
        ...(title !== undefined ? { title } : {}),
        ...(name ? { label: name } : {}),
        ...sheetProps,
        children: createElement(
          'div',
          { ...marks, ref: ground, id, className: 'pu-panel__sheet', 'data-pu-panel': '', 'aria-busy': loading || undefined, ...owned.attributes, ...pressHandlers, ...(props.onKeyDown ? ownEvents({ onKeyDown: props.onKeyDown }) : {}) },
          // Its head (tabs) as the sheet's first line, filling its width: the sheet's own head is a heading and the handle
          // that pulls it, and is hidden at peek; the views stay in reach at every detent.
          head ? createElement('div', { className: 'pu-panel__head', 'data-in-sheet': '' }, head) : null,
          actions ? createElement('div', { className: 'pu-panel__actions', 'data-in-sheet': '' }, actions) : null,
          under ? createElement('div', { className: 'pu-panel__under', 'data-in-sheet': '' }, under) : null,
          content,
        ),
      }),
      menu$,
    );
  }

  const foldFirst = slot !== null && slot.direction === 'row' && slot.side === 'start';
  const heading = createElement('div', { ...headingOf(level), id: titleId, className: 'pu-panel__title', dir: 'auto' }, title);
  const element = renderPart(
    render,
    'section',
    {
      ...marks,
      ref: joinRefs<HTMLElement | null>(root, props.ref),
      id,
      className: cx('pu-panel', className),
      'aria-label': label,
      'aria-labelledby': label ? undefined : title !== undefined ? titleId : undefined,
      'aria-busy': loading || undefined,
      'data-loading': loading || undefined,
      'data-pu-panel': '',
      'data-side': slot?.side,
      'data-folded': slot ? String(slot.folded) : undefined,
      tabIndex: hasMenu ? -1 : undefined,
      ...owned.attributes,
      ...ownEvents({ onKeyDown }),
      ...pressHandlers,
      ...(slot ? { onFocus: away.onFocus, onBlur: away.onBlur } : {}),
      children: [
        createElement(
          'div',
          { key: 'h', className: 'pu-panel__head' },
          // Docked, the fold button stands at the head's outer edge: before the title at the start side, after the
          // actions at the end side and at a foot's.
          foldFirst ? slot?.foldButton : null,
          head ?? (title !== undefined ? heading : null),
          actions ? createElement('div', { className: 'pu-panel__actions' }, actions) : null,
          slot && !foldFirst ? slot.foldButton : null,
        ),
        under ? createElement('div', { key: 'u', className: 'pu-panel__under' }, under) : null,
        createElement('div', { key: 'b', ref: body, className: 'pu-panel__body', 'data-flush': flush || undefined, tabIndex: scrolls ? 0 : undefined }, content),
        foot ? createElement('div', { key: 'f', className: 'pu-panel__foot' }, foot) : null,
      ],
    },
    { folded: slot?.folded ?? false },
  );
  return createElement(Fragment, null, element, menu$);
}
