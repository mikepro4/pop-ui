'use client';
// A surface that holds one part of an editor: a 36 px head with its title (or tabs) and its actions, a body that is
// its one scroller, an optional foot. A region landmark named by its title. A right click on its ground opens its
// menu. Under the touch scope the same children are drawn in a Sheet with its title, its actions in the sheet's
// first row. Docking, resizing by an edge and folding to a rail come with the panel group (0.2) through `dock`.
import {
  createElement,
  Fragment,
  useId,
  useRef,
  useState,
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
  type Ref,
} from 'react';
import { useTouchScope } from './density.ts';
import { Menu, type MenuEntry } from './menu.ts';
import { joinRefs, renderPart, useBrowserLayoutEffect, warnOnce, type RenderProp } from './parts.ts';
import { usePressHold } from './press-hold.ts';
import { Sheet, type SheetProps } from './sheet.ts';

/** Docked to a side of a panel group (0.2): resized by its edge, folded to a rail. */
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
  foot?: ReactNode;
  /** The body without its 8 px inset. */
  flush?: boolean;
  /** Its accessible name when the title is not plain words. */
  label?: string;
  /** The title's heading level. Default 2. */
  level?: 2 | 3 | 4;
  /** Rows still coming: the head stays, the body shows quiet rows. */
  loading?: boolean;
  /** Its form under the touch scope; false keeps it a panel. Default: a sheet with peek, half and full. */
  sheet?: Omit<SheetProps, 'children'> | false;
  /** Honoured inside a panel group (0.2); ignored, with a warning in development, outside one. */
  dock?: PanelDock;
  /** The menu of its ground (a right click where nothing more particular is). */
  menu?: readonly MenuEntry[] | false;
  className?: string;
  children: ReactNode;
  ref?: Ref<HTMLElement>;
  render?: RenderProp<{ folded: boolean }>;
};

/** Quiet rows of a row's height, for what is still coming. */
export function SkeletonRows(props: { count?: number }): JSX.Element {
  return createElement(
    'div',
    { className: 'pu-skeleton-rows', 'aria-hidden': true },
    Array.from({ length: props.count ?? 4 }, (_, i) => createElement('div', { key: i, className: 'pu-skeleton-row' }, createElement('span', { className: 'pu-skeleton' }))),
  );
}

export function Panel(props: PanelProps): JSX.Element {
  const { id, title, head, actions, foot, flush = false, label, level = 2, loading = false, sheet, dock, menu, className, children, render } = props;
  const titleId = useId();
  const root = useRef<HTMLElement | null>(null);
  const body = useRef<HTMLDivElement | null>(null);
  const [scrolls, setScrolls] = useState(false);
  const [menuAt, setMenuAt] = useState<{ x: number; y: number } | null>(null);
  const marker = useRef<HTMLSpanElement | null>(null);
  const touch = useTouchScope(() => root.current ?? marker.current);

  if (dock) warnOnce('a Panel’s `dock` is honoured inside a PanelGroup (0.2); outside one it is ignored.');

  // The body takes the keyboard (arrows scroll it) only when it has something to scroll.
  useBrowserLayoutEffect(() => {
    const el = body.current;
    if (!el) return;
    const now = el.scrollHeight > el.clientHeight + 1;
    if (now !== scrolls) setScrolls(now);
  });

  const lines = menu ? menu : null;
  const openMenuAt = (at: { x: number; y: number }): void => {
    if (lines) setMenuAt(at);
  };
  const hold = usePressHold(lines ? openMenuAt : undefined);
  const onContextMenu = (event: ReactMouseEvent<HTMLElement>): void => {
    // A control inside that answered with its own menu came first.
    if (event.defaultPrevented || !lines) return;
    event.preventDefault();
    openMenuAt({ x: event.clientX, y: event.clientY });
  };
  const onKeyDown = (event: ReactKeyboardEvent<HTMLElement>): void => {
    if (!lines || event.target !== event.currentTarget) return;
    if (event.key === 'ContextMenu' || (event.key === 'F10' && event.shiftKey)) {
      event.preventDefault();
      const r = (event.currentTarget as HTMLElement).getBoundingClientRect();
      openMenuAt({ x: r.left + 16, y: r.top + 16 });
    }
  };
  const name = label ?? (typeof title === 'string' ? title : undefined);
  const menu$ = lines && menuAt ? createElement(Menu, { items: lines, anchor: menuAt, ...(name ? { label: name } : {}), open: true, onOpenChange: (o: boolean) => !o && setMenuAt(null) }) : null;
  const content = loading ? createElement(SkeletonRows) : children;

  if (touch && sheet !== false) {
    const sheetProps = sheet ?? {};
    return createElement(
      Fragment,
      null,
      createElement('span', { ref: marker, hidden: true }),
      createElement(
        Sheet,
        {
          ...(title !== undefined ? { title } : {}),
          ...(name ? { label: name } : {}),
          ...sheetProps,
          children: createElement(
            'div',
            { id, className: 'pu-panel__sheet', 'data-pu-panel': '', onContextMenu, ...(hold ?? {}) },
            actions ? createElement('div', { className: 'pu-panel__actions pu-panel__actions--sheet' }, actions) : null,
            content,
          ),
        },
      ),
      menu$,
    );
  }

  const heading = createElement(`h${level}`, { id: titleId, className: 'pu-panel__title' }, title);
  const element = renderPart(
    render,
    'section',
    {
      ref: joinRefs<HTMLElement | null>(root, props.ref),
      id,
      className: className ? `pu-panel ${className}` : 'pu-panel',
      'aria-label': label,
      'aria-labelledby': label ? undefined : title !== undefined ? titleId : undefined,
      'aria-busy': loading || undefined,
      'data-loading': loading || undefined,
      tabIndex: lines ? -1 : undefined,
      onContextMenu,
      onKeyDown,
      ...(hold ?? {}),
      children: [
        createElement(
          'div',
          { key: 'h', className: 'pu-panel__head' },
          head ?? (title !== undefined ? heading : null),
          actions ? createElement('div', { className: 'pu-panel__actions' }, actions) : null,
        ),
        createElement(
          'div',
          {
            key: 'b',
            ref: body,
            className: 'pu-panel__body',
            'data-flush': flush || undefined,
            tabIndex: scrolls ? 0 : undefined,
            onKeyDown,
          },
          content,
        ),
        foot ? createElement('div', { key: 'f', className: 'pu-panel__foot' }, foot) : null,
      ],
    },
    { folded: false },
  );
  return createElement(Fragment, null, element, menu$);
}
