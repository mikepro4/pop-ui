'use client';
// The phone's surface: a sheet from the foot of the screen with a grabber and resting heights (peek, half, full, or
// its content's own), pulled down to close, with a stack of pages to drill into. Modal or not. It is what a panel, a
// menu and a popover become under the touch scope.
//
// The detent is its state, closed included. The sheet moves by a CSS variable written on each move, outside React;
// a release goes to the detent nearest to where the sheet would be 160 ms later at the release's speed. Modal, it is
// a dialog that holds focus over an inert page, closed by Esc, the scrim, or the system's Back.
import {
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
  type ReactNode,
  type Ref,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import { Glyph } from './glyphs.ts';
import { openLayer } from './layers.ts';
import { useMessages } from './messages-provider.ts';
import { joinRefs, useBrowserLayoutEffect } from './parts.ts';
import { focusables } from './popover.ts';
import { useSafeArea } from './safe-area.ts';
import { createPointerDrag, useLatest } from './use-pointer-drag.ts';

export type Detent = 'peek' | 'half' | 'full' | 'fit';

export type SheetProps = {
  /** Controlled: the detent is the state, closed included. */
  detent?: Detent | 'closed';
  defaultDetent?: Detent | 'closed';
  onDetent?(detent: Detent | 'closed'): void;
  /** The resting places it may take. Default peek, half, full. */
  detents?: readonly Detent[];
  /** Pulled down from its lowest detent, it closes. */
  closable?: boolean;
  heights?: Partial<Record<'peek' | 'half' | 'full', number>>;
  title?: ReactNode;
  /** Its accessible name when the title is not plain words. */
  label?: string;
  onBack?(): void;
  /** The head's last button; false for none. Default messages.done. */
  done?: string | false;
  onDone?(): void;
  /** Over everything, with a scrim: a dialog that holds focus. */
  modal?: boolean;
  /** Turned, a panel at the side; 'auto' when the screen is wider than tall. */
  side?: boolean | 'auto';
  /** Its foot this far above the screen's foot (a tab bar's height). */
  bottom?: number;
  /** An element that gets --pu-sheet-under (the sheet's height) on every move, so a picture refits under the finger. */
  drive?: RefObject<HTMLElement | null>;
  className?: string;
  children: ReactNode;
  ref?: Ref<HTMLDivElement>;
};

export type SheetPage = { id: string; title: ReactNode; body: ReactNode };

/** The bar a consumer's top bar takes, under which half and full are counted (44 px). */
const TOP_BAR = 44;
/** What a full sheet leaves of the picture above it. */
const PICTURE_STRIP = 120;
/** How far ahead a release looks at its speed, in ms. */
const LOOK_AHEAD = 160;
const ORDER: readonly Detent[] = ['peek', 'half', 'fit', 'full'];

/** The head a Sheet.Stack gives its sheet: the top page's title and Back. */
type Head = { title: ReactNode; onBack?: (() => void) | undefined; done?: string | false | undefined; onDone?: (() => void) | undefined } | null;
const HeadContext = createContext<((head: Head) => void) | null>(null);

type StackApi = { push(page: SheetPage): void; pop(): void; depth: number };
const StackContext = createContext<StackApi>({ push: () => {}, pop: () => {}, depth: 0 });

/** The stack of the sheet a part sits in: push to drill in, pop to come back. */
export function useSheetStack(): StackApi {
  return useContext(StackContext);
}

/** The heights of the detents, in CSS pixels, from the visual viewport and the safe insets. */
export function detentHeights(o: { viewport: number; safeTop: number; bottom: number; modal: boolean; given?: SheetProps['heights'] | undefined; fit: number }): Record<Detent, number> {
  const room = Math.max(0, o.viewport - o.bottom);
  const full = o.given?.full ?? Math.max(0, Math.round(o.modal ? room - o.safeTop - 12 : room - o.safeTop - TOP_BAR - PICTURE_STRIP));
  return {
    peek: o.given?.peek ?? 120,
    half: o.given?.half ?? Math.max(0, Math.round((room - o.safeTop - TOP_BAR) / 2)),
    full,
    fit: Math.min(o.fit, full),
  };
}

/** Where a release lands: the detent nearest to the height reached `LOOK_AHEAD` ms later at its speed (px per ms, up positive). */
export function settle(o: { height: number; speed: number; places: readonly (Detent | 'closed')[]; heightOf(d: Detent | 'closed'): number }): Detent | 'closed' {
  const aim = o.height + o.speed * LOOK_AHEAD;
  let best = o.places[0] ?? 'closed';
  let gap = Infinity;
  for (const place of o.places) {
    const g = Math.abs(o.heightOf(place) - aim);
    if (g < gap) {
      gap = g;
      best = place;
    }
  }
  return best;
}

function SheetBase(props: SheetProps): JSX.Element | null {
  const {
    detent: given,
    defaultDetent = 'half',
    onDetent,
    detents = ['peek', 'half', 'full'],
    closable = false,
    heights: givenHeights,
    title,
    label,
    onBack,
    done,
    onDone,
    modal = false,
    side = false,
    bottom = 0,
    drive,
    className,
    children,
  } = props;
  const messages = useMessages();
  const insets = useSafeArea();
  const titleId = useId();
  const [own, setOwn] = useState<Detent | 'closed'>(defaultDetent);
  const detent = given ?? own;
  const root = useRef<HTMLDivElement | null>(null);
  const body = useRef<HTMLDivElement | null>(null);
  const inner = useRef<HTMLDivElement | null>(null);
  const [fit, setFit] = useState(0);
  const [stackHead, setStackHead] = useState<Head>(null);
  const [turned, setTurned] = useState(false);
  const returnTo = useRef<HTMLElement | null>(null);

  // Turned (side 'auto'): a panel at the side when the screen is wider than tall.
  useEffect(() => {
    if (side !== 'auto' || typeof window === 'undefined') return;
    const check = (): void => setTurned(window.innerWidth > window.innerHeight);
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, [side]);
  const aside = side === true || (side === 'auto' && turned);

  const viewport = insets.height || (typeof window === 'undefined' ? 0 : window.innerHeight);
  const h = detentHeights({ viewport, safeTop: insets.top, bottom, modal, given: givenHeights, fit: fit || viewport });
  const heightOf = useCallback((d: Detent | 'closed'): number => (d === 'closed' ? 0 : h[d]), [h.peek, h.half, h.full, h.fit]);
  const places = useMemo(() => ORDER.filter((d) => detents.includes(d)), [detents.join(' ')]);
  const lowest = places[0] ?? 'peek';

  const go = useCallback(
    (next: Detent | 'closed') => {
      if (given === undefined) setOwn(next);
      onDetent?.(next);
    },
    [given, onDetent],
  );

  // The one write per move: the sheet's height on itself, and on the element it drives.
  const write = useCallback(
    (px: number, dragging: boolean) => {
      const el = root.current;
      if (!el) return;
      el.style.setProperty('--pu-sheet-h', `${Math.max(0, Math.round(px))}px`);
      if (dragging) el.setAttribute('data-dragging', '');
      else el.removeAttribute('data-dragging');
      const driven = drive?.current;
      if (driven) {
        if (px <= 0) driven.style.removeProperty('--pu-sheet-under');
        else driven.style.setProperty('--pu-sheet-under', `${Math.round(px)}px`);
      }
    },
    [drive],
  );
  useBrowserLayoutEffect(() => {
    if (!aside) write(heightOf(detent), false);
  });
  useEffect(
    () => () => {
      drive?.current?.style.removeProperty('--pu-sheet-under');
    },
    [drive],
  );

  // Fit: the content's own height, with its head and grabber.
  useBrowserLayoutEffect(() => {
    const el = inner.current;
    if (!detents.includes('fit') || !el) return;
    const measureFit = (): void => {
      const headRoom = title !== undefined || stackHead ? 44 : 0;
      setFit(Math.ceil(el.scrollHeight + 16 + headRoom + 8 + insets.bottom + 8));
    };
    measureFit();
    const Observer = el.ownerDocument.defaultView?.ResizeObserver;
    if (!Observer) return;
    const watch = new Observer(measureFit);
    watch.observe(el);
    return () => watch.disconnect();
  }, [detents.join(' '), title, stackHead === null, insets.bottom]);

  // The drag: by the grabber and the head always; by the body only below full, or at full when it is not scrolled.
  const drag = useRef<{ from: number; fromBody: boolean; grab: boolean; last: { y: number; t: number }[] } | null>(null);
  const latest = useLatest({ detent, heightOf, places, closable, lowest, go, write });
  const [engine] = useState(() =>
    createPointerDrag(
      () => ({
        axis: 'y',
        slop: 8,
        onPress: (at) => {
          const s = drag.current;
          if (s) s.last = [{ y: at.y, t: now() }];
        },
        onStart: (at) => {
          const s = drag.current;
          const l = latest.current;
          // Scrolling the body up at full is the browser's.
          if (s?.fromBody && (l.detent === 'full' || l.detent === 'fit') && at.dy < 0) return false;
          return true;
        },
        onMove: (at) => {
          const s = drag.current;
          const l = latest.current;
          if (!s) return;
          const top = Math.max(...l.places.map(l.heightOf));
          const least = l.closable ? 0 : l.heightOf(l.lowest);
          let next = s.from - at.dy;
          // Past the ends it gives at a quarter of the travel.
          if (next > top) next = top + (next - top) * 0.25;
          if (next < least) next = least - (least - next) * 0.25;
          l.write(next, true);
          s.last.push({ y: at.y, t: now() });
          if (s.last.length > 12) s.last.shift();
        },
        onEnd: (at, moved) => {
          const s = drag.current;
          const l = latest.current;
          drag.current = null;
          if (!s) return;
          if (!moved) {
            // A tap on the grabber goes up one detent, and from the top back to half.
            if (s.grab && l.detent !== 'closed') {
              const at$ = l.places.indexOf(l.detent);
              const up = l.places[at$ + 1] ?? (l.places.includes('half') ? 'half' : l.places[0]);
              if (up) l.go(up);
            }
            return;
          }
          // The speed over the last 100 ms, the release included: a finger that rested before lifting has none.
          const end = { y: at.y, t: now() };
          const recent = [...s.last, end].filter((p) => p.t >= end.t - 100);
          const first = recent[0];
          const speed = first && end.t > first.t ? (first.y - end.y) / (end.t - first.t) : 0;
          const height = s.from - at.dy;
          const choices: (Detent | 'closed')[] = [...l.places, ...(l.closable ? (['closed'] as const) : [])];
          const landed = settle({ height, speed, places: choices, heightOf: l.heightOf });
          if (landed === 'closed') root.current?.setAttribute('data-closing', '');
          l.write(l.heightOf(landed), false);
          l.go(landed);
        },
        onCancel: () => {
          drag.current = null;
          latest.current.write(latest.current.heightOf(latest.current.detent), false);
        },
      }),
      'drag',
    ),
  );
  useEffect(() => () => engine.dispose(), [engine]);

  const onPointerDown = (event: PointerEvent): void => {
    const el = root.current;
    const target = event.target as Element | null;
    if (!el || aside || !target?.closest) return;
    if (target.closest('button, input, textarea, select, [contenteditable], [data-pu-no-drag]') && !target.closest('[data-pu-grab]')) return;
    const handle = Boolean(target.closest('[data-pu-grab], .pu-sheet__head'));
    const inBody = Boolean(target.closest('.pu-sheet__body'));
    if (!handle && !inBody) return;
    if (!handle && (detent === 'full' || detent === 'fit') && (body.current?.scrollTop ?? 0) > 0) return;
    drag.current = { from: heightOf(detent), fromBody: !handle, grab: Boolean(target.closest('[data-pu-grab]')), last: [] };
    engine.press(event, el);
  };
  const detach = useRef<(() => void) | null>(null);
  const rootRef = useCallback(
    (el: HTMLDivElement | null) => {
      detach.current?.();
      detach.current = null;
      root.current = el;
      if (!el) return;
      const down = (e: PointerEvent): void => onPointerDownRef.current(e);
      const move = (e: PointerEvent): void => engine.move(e);
      const up = (e: PointerEvent): void => engine.release(e);
      const abort = (e: PointerEvent): void => engine.abort(e);
      const lost = (e: PointerEvent): void => engine.lost(e);
      el.addEventListener('pointerdown', down);
      el.addEventListener('pointermove', move);
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', abort);
      el.addEventListener('lostpointercapture', lost);
      detach.current = () => {
        el.removeEventListener('pointerdown', down);
        el.removeEventListener('pointermove', move);
        el.removeEventListener('pointerup', up);
        el.removeEventListener('pointercancel', abort);
        el.removeEventListener('lostpointercapture', lost);
      };
    },
    [engine],
  );
  const onPointerDownRef = useLatest(onPointerDown);

  const open = detent !== 'closed';
  const close = useCallback(() => go('closed'), [go]);

  const esc = modal || closable ? close : detent !== lowest ? () => go(lowest) : undefined;
  // The layer first, so that closing takes the page's inertness away before focus goes back to it.
  useBrowserLayoutEffect(() => {
    if (!open || (!modal && !esc)) return;
    const doc = root.current?.ownerDocument ?? document;
    return openLayer(doc, {
      modal,
      contains: (node) => Boolean(root.current?.contains(node)),
      root: () => root.current,
      ...(esc ? { onEscape: () => esc() } : {}),
    });
  }, [open, modal, esc]);

  // Modal: focus in as it opens and back as it closes.
  useBrowserLayoutEffect(() => {
    if (!modal || !open) return;
    const el = root.current;
    if (!el) return;
    const doc = el.ownerDocument;
    const had = doc.activeElement;
    returnTo.current = had instanceof HTMLElement && had !== doc.body ? had : null;
    const first = focusables(el.querySelector('.pu-sheet__body') ?? el)[0] ?? el.querySelector<HTMLElement>('.pu-sheet__title') ?? el;
    first.focus({ preventScroll: true });
    return () => {
      const to = returnTo.current;
      if (to && to.isConnected) to.focus({ preventScroll: true });
    };
  }, [modal, open]);

  // The system's Back closes the top modal sheet.
  useEffect(() => {
    if (!modal || !open || typeof window === 'undefined') return;
    const Watcher = (window as unknown as { CloseWatcher?: new () => { onclose: (() => void) | null; destroy(): void } }).CloseWatcher;
    if (Watcher) {
      const watcher = new Watcher();
      watcher.onclose = () => close();
      return () => watcher.destroy();
    }
    // A history step the system's Back takes away; taken back by the sheet itself when it closes another way.
    const mark = { puSheet: titleId };
    window.history.pushState({ ...(window.history.state ?? {}), ...mark }, '');
    let gone = false;
    const onPop = (): void => {
      gone = true;
      close();
    };
    window.addEventListener('popstate', onPop);
    return () => {
      window.removeEventListener('popstate', onPop);
      if (!gone && (window.history.state as { puSheet?: string } | null)?.puSheet === titleId) window.history.back();
    };
  }, [modal, open, close, titleId]);

  const onGrabKey = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    const at = places.indexOf(detent as Detent);
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      const up = places[at + 1];
      if (up) go(up);
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      const down = at > 0 ? places[at - 1] : closable ? 'closed' : undefined;
      if (down) go(down);
    }
  };

  const headTitle = stackHead ? stackHead.title : title;
  const back = stackHead?.onBack ?? onBack;
  const doneGiven = stackHead?.done !== undefined ? stackHead.done : done;
  const doneWord = doneGiven === undefined ? messages.done : doneGiven;
  const whenDone = stackHead?.onDone ?? onDone;
  const showHead = headTitle !== undefined || back !== undefined;
  const name = label ?? (typeof headTitle === 'string' ? headTitle : undefined);

  const sheet = createElement(
    'div',
    {
      ref: joinRefs<HTMLDivElement | null>(rootRef, props.ref),
      className: className ? `pu-sheet ${className}` : 'pu-sheet',
      role: modal ? 'dialog' : 'region',
      'aria-modal': modal || undefined,
      'aria-label': name,
      'aria-labelledby': name ? undefined : showHead ? titleId : undefined,
      tabIndex: modal ? -1 : undefined,
      'data-detent': aside ? 'full' : detent,
      'data-modal': modal || undefined,
      'data-side': aside ? 'end' : undefined,
      style: { '--pu-sheet-bottom': `${bottom}px`, '--pu-sheet-full': `${h.full}px` } as Record<string, string>,
    },
    aside
      ? null
      : createElement('div', {
          className: 'pu-sheet__grab',
          'data-pu-grab': '',
          role: 'slider',
          tabIndex: 0,
          'aria-label': messages.resizeSheet,
          'aria-orientation': 'vertical',
          'aria-valuemin': 0,
          'aria-valuemax': Math.max(0, places.length - 1),
          'aria-valuenow': Math.max(0, places.indexOf(detent as Detent)),
          'aria-valuetext': messages.detents[detent],
          onKeyDown: onGrabKey,
        }),
    showHead
      ? createElement(
          'div',
          { className: 'pu-sheet__head' },
          back
            ? createElement('button', { type: 'button', className: 'pu-iconbutton pu-sheet__back', 'aria-label': messages.back, onClick: back }, createElement(Glyph, { name: 'chevron-left' }))
            : createElement('span', { className: 'pu-sheet__spacer' }),
          createElement('h2', { id: titleId, className: 'pu-sheet__title', tabIndex: -1 }, headTitle),
          doneWord === false
            ? createElement('span', { className: 'pu-sheet__spacer' })
            : createElement(
                'button',
                { type: 'button', className: 'pu-sheet__done', onClick: () => (whenDone ? whenDone() : go(closable || modal ? 'closed' : lowest)) },
                doneWord,
              ),
        )
      : null,
    createElement(
      'div',
      { ref: body, className: 'pu-sheet__body' },
      createElement('div', { ref: inner, className: 'pu-sheet__inner' }, createElement(HeadContext.Provider, { value: setStackHead }, children)),
    ),
  );

  if (!modal) return open || aside ? sheet : null;
  if (!open || typeof document === 'undefined') return null;
  return createPortal(
    createElement(
      Fragment,
      null,
      createElement('div', { className: 'pu-sheet__scrim', 'aria-hidden': true, onClick: close }),
      sheet,
    ),
    document.body,
  );
}

const now = (): number => (typeof performance === 'undefined' ? Date.now() : performance.now());

type StackProps = { root: SheetPage; done?: string | false; onDone?(): void };

/** Pages in a sheet: push to drill in, Back in the head's first place. */
function SheetStack(props: StackProps): JSX.Element {
  const { root } = props;
  const setHead = useContext(HeadContext);
  const [pages, setPages] = useState<readonly SheetPage[]>([root]);
  const [moving, setMoving] = useState<'in' | 'out' | null>(null);
  const top = pages[pages.length - 1] ?? root;
  const api = useMemo<StackApi>(
    () => ({
      push: (page) => {
        setMoving('in');
        setPages((all) => [...all, page]);
      },
      pop: () => {
        setMoving('out');
        setPages((all) => (all.length > 1 ? all.slice(0, -1) : all));
      },
      depth: pages.length,
    }),
    [pages.length],
  );
  // The root page follows the consumer's.
  useEffect(() => {
    setPages((all) => [root, ...all.slice(1)]);
  }, [root]);
  useBrowserLayoutEffect(() => {
    setHead?.({ title: top.title, onBack: pages.length > 1 ? api.pop : undefined, done: props.done, onDone: props.onDone });
  }, [top, pages.length, api, setHead, props.done, props.onDone]);
  useEffect(() => () => setHead?.(null), [setHead]);
  return createElement(
    StackContext.Provider,
    { value: api },
    createElement('div', { key: top.id, className: 'pu-sheet__page', 'data-page': top.id, 'data-moving': moving ?? undefined }, top.body),
  );
}

export const Sheet: ((props: SheetProps) => JSX.Element | null) & { Stack: (props: StackProps) => JSX.Element } = Object.assign(SheetBase, { Stack: SheetStack });
