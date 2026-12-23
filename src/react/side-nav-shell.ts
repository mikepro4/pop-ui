'use client';
// The window of an application: its side, its main area, and at the foot what a phone has in the side's place. How it
// stands comes of its own width, never the window's: whole, a rail, or no side at all, that only where something stands in
// its place.
//
// The stylesheet works that out by itself (side-nav.css), so what a server sends is right at any width before a script has
// run, and nothing moves as one comes. Here the same two bounds are read back from the page: to know which of the three it
// is, to keep a person's own fold until it is another, and to carry the keyboard over as the side and the phone's part
// change places.
import { createContext, createElement as h, useCallback, useContext, useMemo, useRef, useState, type CSSProperties, type FocusEvent as ReactFocusEvent, type JSX, type ReactNode, type Ref } from 'react';
import { flushSync } from 'react-dom';
import { focusables, focusIsIn, inItsPlace, isFocusable } from './focus.ts';
import { cx, joinRefs, useBrowserLayoutEffect } from './parts.ts';
import { OVER, placeIdAt, placeIn } from './nav-place.ts';

/** How the shell stands by its width: the side whole, the side as a rail, or the phone's part in its place. */
export type SideNavRange = 'whole' | 'rail' | 'phone';

export type SideNavShellProps = {
  /** A SideNav. */
  side: ReactNode;
  /** The main area, the raised panel beside the side. It is the page's `main` and scrolls by itself. */
  children: ReactNode;
  /** The shell's own width (px) from which the side stands whole. Default 1220. */
  wholeFrom?: number;
  /** The shell's own width (px) under which `phone` stands at the foot in the side's place. Default 640. */
  phoneUnder?: number;
  /**
   * What a phone has in the side's place, at the foot: a TabBar of the places gone to all day. With none the side stays, as
   * a rail, however narrow the shell: no application is left without a way to its places. (One that has such a way in its
   * main area gives an empty one: `<></>`.)
   */
  phone?: ReactNode;
  className?: string;
  ref?: Ref<HTMLDivElement>;
};

/** What the shell tells the SideNav that is its side: null round everything else, so a side inside the main area is its own. */
export type SideNavFit = { range: SideNavRange | null; held: boolean | null; fold(folded: boolean): void };
export const SideNavFitContext = createContext<SideNavFit | null>(null);

type SideNavShellApi = {
  /** Null until the shell has been measured (on a server, and in the browser's first drawing). */
  range: SideNavRange | null;
  folded: boolean;
  /** Folds the side or opens it, as its own button does: kept until the shell's width crosses into another range. */
  fold(folded: boolean): void;
};
const ShellContext = createContext<SideNavShellApi>({ range: null, folded: false, fold: () => {} });

/** Inside a SideNavShell: how it stands, and its fold, for the application's own key. */
export function useSideNavShell(): SideNavShellApi {
  return useContext(ShellContext);
}

/** What a browser may have rounded a width by: half of a 64th of a pixel. The stylesheet allows the same. */
const HAIR = 1 / 128;

/** How `shell` stands, by the width and the two bounds the stylesheet reads (the lower one only where there is something for
 *  a phone); null while it is not laid out. */
function rangeOf(shell: HTMLElement): SideNavRange | null {
  const style = shell.ownerDocument.defaultView?.getComputedStyle(shell);
  const read = (value: string | undefined, or: number): number => {
    const n = parseFloat(value ?? '');
    return Number.isFinite(n) ? n : or;
  };
  const width = read(style?.width, shell.offsetWidth) + HAIR;
  if (width < 1) return null;
  if (shell.hasAttribute('data-phone') && width < read(style?.getPropertyValue('--pu-sidenav-phone-under'), 640)) return 'phone';
  return width < read(style?.getPropertyValue('--pu-sidenav-whole-from'), 1220) ? 'rail' : 'whole';
}

export function SideNavShell(props: SideNavShellProps): JSX.Element {
  const { side, children, wholeFrom, phoneUnder, phone } = props;
  const hasPhone = Boolean(phone);
  const root = useRef<HTMLDivElement | null>(null);
  const start = useRef<HTMLDivElement | null>(null);
  const foot = useRef<HTMLDivElement | null>(null);
  const main = useRef<HTMLElement | null>(null);
  const [stand, setStand] = useState<{ range: SideNavRange | null; held: boolean | null }>({ range: null, held: null });
  const now = useRef(stand);

  // Where the keyboard is in the side or in the phone's part (`on`), or was as something was opened over it, and on which place.
  const at = useRef<{ inPhone: boolean; id: string | null; on: boolean } | null>(null);
  const onFocus = (event: ReactFocusEvent): void => {
    const el = event.target as Element;
    const inPhone = foot.current?.contains(el) === true;
    if (inPhone || start.current?.contains(el)) at.current = { inPhone, id: placeIdAt(el), on: true };
    else if (!el.closest(OVER)) at.current = null;
  };
  const onBlur = (event: ReactFocusEvent): void => {
    const to = event.relatedTarget as Element | null;
    // Gone to a menu or a dialog, it comes back as that closes. Lost with the part, which a new width has just hidden, it is
    // given to the other one below; left, it is forgotten.
    if (to?.closest(OVER)) {
      if (at.current) at.current.on = false;
    } else if (to || rangeOf(root.current!) === now.current.range) at.current = null;
  };
  /** Who has the keyboard in the part that stands now: the same place, else where one is, else its first, else the main area. */
  const across = (had: typeof at.current, shown: HTMLElement | null): HTMLElement | null =>
    [had && had.id !== null ? placeIn(shown, had.id) : null, shown?.querySelector('[data-place][aria-current]'), shown && focusables(shown)[0]].find(isFocusable) ?? main.current;

  useBrowserLayoutEffect(() => {
    const el = root.current!;
    const measure = (): void => {
      const range = rangeOf(el);
      if (range === null || range === now.current.range) return;
      // Another range: a person's fold was for the one before.
      now.current = { range, held: null };
      setStand(now.current);
    };
    measure();
    const Observer = el.ownerDocument.defaultView?.ResizeObserver;
    if (!Observer) return;
    // Settled inside the observer's report, before the frame whose width changed is painted.
    const observer = new Observer(() => {
      const had = at.current;
      flushSync(measure);
      const [shown, hidden] = now.current.range === 'phone' ? [foot.current, start.current] : [start.current, foot.current];
      // The part that had the keyboard has given way to the other.
      if (had?.on && had.inPhone !== (now.current.range === 'phone') && focusIsIn(el.ownerDocument, hidden)) across(had, shown)?.focus({ preventScroll: true });
    });
    observer.observe(el, { box: 'border-box' });
    return () => observer.disconnect();
  }, [wholeFrom, phoneUnder, hasPhone]);
  useBrowserLayoutEffect(() => {
    // Asked by a menu or a dialog opened from one of the two, as it closes and finds the other in its place: a new width closes
    // a menu before anybody else hears of it.
    for (const [part, other] of [[start, foot], [foot, start]] as const)
      if (part.current) inItsPlace.set(part.current, () => ((rangeOf(root.current!) === 'phone') === (part === foot) ? null : across(at.current, other.current)));
  }, [hasPhone]);

  const fold = useCallback((held: boolean): void => {
    now.current = { ...now.current, held };
    setStand(now.current);
  }, []);
  const { range, held } = stand;
  const fit = useMemo<SideNavFit>(() => ({ range, held, fold }), [range, held, fold]);
  const api = useMemo<SideNavShellApi>(() => ({ range, folded: held ?? (range !== null && range !== 'whole'), fold }), [range, held, fold]);

  const bounds: Record<string, string> = {};
  if (wholeFrom !== undefined) bounds['--pu-sidenav-whole-from'] = `${wholeFrom}px`;
  if (phoneUnder !== undefined) bounds['--pu-sidenav-phone-under'] = `${phoneUnder}px`;
  return h(
    ShellContext.Provider,
    { value: api },
    h(
      'div',
      { ref: joinRefs<HTMLDivElement | null>(root, props.ref), className: cx('pu-sidenav-shell', props.className), 'data-range': range ?? undefined, 'data-phone': hasPhone ? '' : undefined, style: bounds as CSSProperties, onFocus, onBlur },
      h(
        'div',
        { className: 'pu-sidenav-shell__row' },
        h('div', { ref: start, className: 'pu-sidenav-shell__side' }, h(SideNavFitContext.Provider, { value: fit }, side)),
        // A bar of its own size on Windows and Linux, as a page has.
        h('main', { ref: main, className: 'pu-sidenav-shell__main', 'data-pu-scroll': 'page', tabIndex: -1 }, children),
      ),
      hasPhone ? h('div', { className: 'pu-sidenav-shell__phone' }, h('div', { ref: foot, className: 'pu-sidenav-shell__foot' }, phone)) : null,
    ),
  );
}
