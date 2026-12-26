'use client';
// The phone's surface: a sheet from the foot of the screen with a grabber and resting heights (peek, half, full, or
// its content's own), pulled down to close, with a stack of pages to drill into. Modal or not. It is what a panel, a
// menu and a popover become under the touch scope.
//
// The detent is its state, closed included. The sheet moves by a CSS variable written on each move, outside React;
// a release goes to the detent nearest to where the sheet would be 160 ms later at the release's speed. It is drawn
// at the end of the body with the theme, density, direction and language of the place it stands in the tree. Modal,
// it is a dialog on the layer stack: focus moves in and is held, the page under it is inert, Esc, the scrim and the
// system's Back close it, and focus goes back to what opened it. Closed, it listens to nothing.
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
  useSyncExternalStore,
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  type Ref,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import { pressKeys } from './button.ts';
import { followScope, watchSize } from './float.ts';
import { focusables, focusIsIn, leaveFocus, rememberOpener, returnFocus, type Opener } from './focus.ts';
import { Glyph } from './glyphs.ts';
import { endKey, useLayer } from './layers.ts';
import { useMessages } from './messages-provider.ts';
import { cx, ownEvents, setRefs, useBrowserLayoutEffect } from './parts.ts';
import { holdBackStep } from './back-step.ts';
import { isDragging } from './hold.ts';
import { RowContext } from './row-context.ts';
import { useInsets } from './safe-area.ts';
import { keepTyped } from './typing.ts';
import { createPointerDrag, useLatest, type DragAt } from './use-pointer-drag.ts';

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
  /** false: a modal sheet leaves the page as bright as it is, to be looked at while something is chosen for it. A press beside
   *  the sheet still closes it. */
  scrim?: boolean;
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

/** The top bar a page keeps over a sheet, under which half and full are counted. */
export const TOP_BAR = 44;
/** What a full sheet that is not modal leaves of the picture above it. */
export const PICTURE_STRIP = 120;
/** What a full modal sheet leaves above it. */
export const MODAL_GAP = 12;
/** The peek's height above the home strip. */
export const PEEK = 120;
/** A window wider than tall and less tall than this is a phone turned on its side. */
export const TURNED_BELOW = 640;
/** How far ahead a release looks at its speed, in ms. */
export const LOOK_AHEAD = 160;
/** How long a closing sheet stays drawn (its close), in ms. */
export const CLOSE_MS = 160;
/** How long the page stays as dim as it is once a dialog has closed, for another that comes at once, in ms. */
export const DIM_MS = 80;
/** The grabber's strip, the head, and the body's padding above and below its content. */
export const GRAB = 16;
const HEAD = 44;
const PAD = 8;

/** The head a Sheet.Stack gives its sheet: the top page's title and Back. */
type Head = { title: ReactNode; onBack?: (() => void) | undefined; done?: string | false | undefined; onDone?: (() => void) | undefined };
const HeadContext = createContext<((head: Head | null) => void) | null>(null);

type StackApi = { push(page: SheetPage): void; pop(): void; depth: number };

/**
 * What a part that takes the form of a sheet under the touch scope (a menu, a popover) tells the sheet it is drawn
 * in, so the sheet keeps that part's own rules: where focus lands and goes back to, what Esc and the system's Back do
 * first, and a press outside it. Given around a Sheet by the part, never passed on to a sheet inside it. Not part of
 * the package's API.
 */
export type SheetSteer = {
  /** Where focus lands as it opens (modal or not); null leaves it where it is. */
  land?(sheet: HTMLElement): HTMLElement | null;
  /** What focus goes back to as it closes; null leaves focus where it is (a press outside put it there). */
  giveBack?(): Opener | null;
  /** Esc or the system's Back: true when the part used it (a page went back) and the sheet stays open. */
  back?(): boolean;
  /** Besides the sheet, what a press may land on without being outside it (the part's trigger). */
  holds?(node: Node): boolean;
  /** A press outside a sheet that is not modal. */
  outside?(): void;
  /** The system's Back closes it though it is not modal: it stays while the page under it is used, and Back would
   *  otherwise leave the page. */
  takesBack?: boolean;
  /** Esc is not the sheet's at all: it stays at its height, and what is under it hears the key. */
  still?: boolean;
  /** A press on a modal sheet's scrim, in place of closing it. */
  scrim?(): void;
  /** What the sheet's own element says of itself over what a sheet says: another role, a heading of its own that names it. */
  says?: Readonly<Record<string, string | undefined>>;
  /** Fitted, it takes the height of what it holds at once as that changes: the buttons at its foot stay under the finger. */
  firm?: boolean;
  /** How dim the page is as it comes, from 0 to 1; and closed, whether it stays as dim as it is, for what comes next. */
  dim?: number;
  stays?: boolean;
  /** What its layer carries besides, at the end of the body: the application's own attributes. */
  scope?: Readonly<Record<string, string>> | undefined;
};
export const SheetSteerContext = createContext<SheetSteer | null>(null);
const StackContext = createContext<StackApi>({ push: () => {}, pop: () => {}, depth: 0 });

/** The stack of the sheet a part sits in: push to drill in, pop to come back. */
export function useSheetStack(): StackApi {
  return useContext(StackContext);
}

/** The heights of the detents, in CSS pixels: from the visual viewport, the safe insets and the sheet's own foot. */
export function detentHeights(o: {
  viewport: number;
  safeTop: number;
  safeBottom: number;
  bottom: number;
  modal: boolean;
  given?: SheetProps['heights'] | undefined;
  fit: number;
}): Record<Detent, number> {
  const room = Math.max(0, o.viewport - o.bottom);
  const under = room - o.safeTop - TOP_BAR;
  const full = Math.max(0, Math.round(o.given?.full ?? (o.modal ? room - o.safeTop - MODAL_GAP : under - PICTURE_STRIP)));
  const cap = (px: number): number => Math.max(0, Math.min(Math.round(px), full));
  return {
    peek: cap(o.given?.peek ?? PEEK + o.safeBottom),
    half: cap(o.given?.half ?? under / 2),
    full,
    fit: cap(o.fit),
  };
}

/**
 * Where a release lands. The places are stops along the sheet's height; the release is carried on at its speed (px per
 * ms, up positive) for LOOK_AHEAD ms, and it lands on the stop whose share of the height holds that point: the stops'
 * midpoints divide the height between them.
 */
export function landing(o: { height: number; speed: number; places: readonly (Detent | 'closed')[]; heightOf(d: Detent | 'closed'): number }): Detent | 'closed' {
  const stops = o.places.map((place) => ({ place, at: o.heightOf(place) })).sort((a, b) => a.at - b.at);
  const projected = o.height + o.speed * LOOK_AHEAD;
  const above = stops.filter((stop, k) => k > 0 && projected > (stops[k - 1]!.at + stop.at) / 2).length;
  return stops[above]?.place ?? 'closed';
}

/** How much of a pull past an end the sheet shows: a quarter, so it gives but never follows the finger away. */
export const PAST_END = 0.25;

/** The height a pull reaches, held to [low, high] with a quarter of what goes past either end. */
export function resisted(height: number, low: number, high: number): number {
  if (height > high) return high + (height - high) * PAST_END;
  if (height < low) return low - (low - height) * PAST_END;
  return height;
}

const clock = (): number => (typeof performance === 'undefined' ? Date.now() : performance.now());
export const lessMotion = (view: Window | null | undefined): boolean => Boolean(view?.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
const isField = (el: Element | null): boolean => Boolean(el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || (el as HTMLElement).isContentEditable));

// Whether this render is on the client after hydration: a sheet is drawn at the end of the body only then, so a server
// and the first render in the browser draw the same markup.
const noSubscribe = (): (() => void) => () => {};
const onClient = (): boolean => true;
const onServer = (): boolean => false;

/** A press that may become the sheet's drag: where it began, whether on its list (which scrolls) or on its bar. */
type Press = { on: Element; from: number; onList: boolean; onBar: boolean; samples: { y: number; t: number }[]; startX: number; startY: number; pointerId: number };

/** Whether what was pressed in the sheet's body is scrolled from its top, the body itself or a list with a scroll of its
 *  own inside it: a pull down is then that list's scroll. (Not a box that hides what does not fit it: a script may have
 *  moved that, a finger cannot.) */
function scrolledUnder(pressed: Element, body: Element | null): boolean {
  for (let el: Element | null = pressed; el && body?.contains(el); el = el.parentElement)
    if (el.scrollTop > 0 && el.ownerDocument.defaultView?.getComputedStyle(el).overflowY !== 'hidden') return true;
  return false;
}

/** The theme, density, direction and language in force at `from`, as attributes for a part drawn elsewhere. */
export function scopeAt(from: Element | null): Record<string, string> {
  const out: Record<string, string> = {};
  if (!from) return out;
  for (const name of ['data-theme', 'data-density', 'dir', 'lang']) {
    const value = from.closest(`[${name}]`)?.getAttribute(name);
    if (value !== null && value !== undefined) out[name] = value;
  }
  return out;
}

/** What opened each open sheet, by its element: where focus goes when a sheet opened from it outlives it. */
export const openers = new WeakMap<Element, Opener>();

function SheetBase(props: SheetProps): JSX.Element | null {
  const {
    detent: given,
    defaultDetent = 'half',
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
  const titleId = useId();
  const client = useSyncExternalStore(noSubscribe, onClient, onServer);
  const [own, setOwn] = useState<Detent | 'closed'>(defaultDetent);
  const detent = given ?? own;
  const open = detent !== 'closed';
  // Drawn while open, and through its close.
  const [present, setPresent] = useState(open);
  if (open && !present) setPresent(true);
  const insets = useInsets(present);

  const home = useRef<HTMLSpanElement | null>(null);
  const layer = useRef<HTMLDivElement | null>(null);
  const sheet = useRef<HTMLDivElement | null>(null);
  const body = useRef<HTMLDivElement | null>(null);
  const inner = useRef<HTMLDivElement | null>(null);
  const opener = useRef<Opener>({ element: null, around: [] });
  const [fit, setFit] = useState(0);
  const [stackHead, setStackHead] = useState<Head | null>(null);
  const told = useLatest(props.onDetent);
  const steer = useContext(SheetSteerContext);
  const steering = useLatest(steer);
  // The system's Back used by the part (a page went back): the sheet listens for the next one.
  const [backs, setBacks] = useState(0);
  const systemBack = (): void => {
    // No press and no key comes with it: what is still in hand in the sheet is kept first, as by any other way out of it.
    keepTyped(sheet.current);
    if (steering.current?.back?.()) setBacks((n) => n + 1);
    else latest.current.go('closed');
  };

  const view = client ? (home.current?.ownerDocument.defaultView ?? window) : null;
  // 'auto': turned, a phone on its side (wider than tall, and less tall than a phone is wide at most).
  const aside = side === true || (side === 'auto' && view !== null && view.innerWidth > view.innerHeight && view.innerHeight < TURNED_BELOW);
  const viewport = insets.height || view?.innerHeight || 0;
  const h = detentHeights({ viewport, safeTop: insets.top, safeBottom: insets.bottom, bottom, modal, given: givenHeights, fit: fit || viewport });
  const heightOf = (d: Detent | 'closed'): number => (d === 'closed' ? 0 : h[d]);
  // Fitted, before the screen's edges are read and what it holds is measured: its height is its content's for the moment
  // (its stylesheet). Any other would be laid out as focus moves in, and the sheet would go from it to its own while it
  // rises: past its place and back.
  const known = insets.height > 0;
  const unmeasured = detent === 'fit' && fit === 0;
  if (!present && fit) setFit(0);
  // The detents allowed, lowest first by their heights now.
  const places = useMemo(() => detents.slice().sort((a, b) => h[a] - h[b]), [detents.join(' '), h.peek, h.half, h.full, h.fit]);
  const lowest = places[0] ?? 'half';

  const go = useCallback(
    (next: Detent | 'closed') => {
      if (given === undefined) setOwn(next);
      told.current?.(next);
    },
    [given, told],
  );
  const close = useCallback(() => go('closed'), [go]);

  // The one write per move: the sheet's height on itself, and on the element it drives.
  const write = useCallback(
    (px: number, dragging: boolean) => {
      const el = sheet.current;
      if (!el) return;
      const at = Math.max(0, Math.round(px));
      el.style.setProperty('--pu-sheet-h', `${at}px`);
      if (dragging) el.setAttribute('data-dragging', '');
      else el.removeAttribute('data-dragging');
      const driven = drive?.current;
      if (driven) {
        if (at <= 0) driven.style.removeProperty('--pu-sheet-under');
        else driven.style.setProperty('--pu-sheet-under', `${at}px`);
      }
    },
    [drive],
  );

  // ------------------------------------------------------------------------------------- the drag
  const press = useRef<Press | null>(null);
  const latest = useLatest({ detent, heightOf, unmeasured, places, closable, lowest, go, write, open, aside });
  const [engine] = useState(() =>
    createPointerDrag(
      () => ({
        axis: 'y',
        slop: 8,
        accept: (at: DragAt) => {
          const p = press.current;
          const l = latest.current;
          if (!p) return false;
          // A drag of something inside it has already taken this pointer (a row a hold lifted and now carries): the
          // sheet stays where it is.
          if (isDragging(p.pointerId)) return false;
          // At full or fit the body scrolls: a drag there moves the sheet only down, and only from the top of the list.
          return !(p.onList && (l.detent === 'full' || l.detent === 'fit') && (at.dy < 0 || scrolledUnder(p.on, body.current)));
        },
        onMove: (at: DragAt) => {
          const p = press.current;
          const l = latest.current;
          if (!p) return;
          const top = l.heightOf(l.places[l.places.length - 1] ?? 'full');
          const least = l.closable ? 0 : l.heightOf(l.lowest);
          l.write(resisted(p.from - at.dy, least, top), true);
          p.samples.push({ y: at.y, t: clock() });
          if (p.samples.length > 16) p.samples.shift();
        },
        onEnd: (at: DragAt, moved: boolean) => {
          const p = press.current;
          const l = latest.current;
          press.current = null;
          if (!p || !l.open) return;
          if (!moved) {
            // A tap on the grabber goes up one detent, and from the top back to half. What is typed is kept first.
            if (!p.onBar) return;
            keepTyped(p.on);
            const i = l.places.indexOf(l.detent as Detent);
            const up = l.places[i + 1] ?? (l.places.includes('half') ? 'half' : l.places[0]);
            if (up) l.go(up);
            return;
          }
          // The speed over the last 100 ms, the release included: a finger that rested before lifting has none.
          const end = { y: at.y, t: clock() };
          const recent = [...p.samples, end].filter((s) => s.t >= end.t - 100);
          const first = recent[0];
          const speed = first && end.t > first.t ? (first.y - end.y) / (end.t - first.t) : 0;
          const choices: (Detent | 'closed')[] = [...l.places, ...(l.closable ? (['closed'] as const) : [])];
          const landed = landing({ height: p.from - at.dy, speed, places: choices, heightOf: l.heightOf });
          l.write(l.heightOf(landed), false);
          if (landed === 'closed') leaveFocus(sheet.current);
          l.go(landed);
        },
        onCancel: () => {
          press.current = null;
          const l = latest.current;
          l.write(l.heightOf(l.detent), false);
        },
        // A hold that something in it answered is not the sheet's: it stays under the menu as the finger goes on.
        onLapse: () => {
          press.current = null;
        },
      }),
      'drag',
    ),
  );
  useEffect(() => () => engine.dispose(), [engine]);

  const onDown = (event: PointerEvent): void => {
    const el = sheet.current;
    const target = event.target as Element | null;
    const l = latest.current;
    if (!el || l.aside || !l.open || !target?.closest) return;
    if (target.closest('input, textarea, select, [contenteditable], [data-pu-no-drag]')) return;
    const onBar = Boolean(target.closest('.pu-sheet__grab'));
    // The strip it stands in is dragged as well; a tap beside it is nothing.
    const byTop = Boolean(target.closest('.pu-sheet__strip, .pu-sheet__head'));
    const onList = !byTop && Boolean(target.closest('.pu-sheet__body'));
    if (!byTop && !onList) return;
    press.current = { on: target, from: l.heightOf(l.detent), onList, onBar, samples: [], startX: event.clientX, startY: event.clientY, pointerId: event.pointerId };
    engine.press(event, el);
  };
  // Safari scrolls (and cancels the pointer) on a pull down at the top of a list that scrolls: while the sheet is
  // dragged, and for a pull down from the top of its body, the touch's moves are the sheet's. A finger that goes more
  // across than down swipes a line of chips that stands there, however far a thumb drops on its way: that is the line's.
  const onTouchMove = (event: TouchEvent): void => {
    const p = press.current;
    const el = sheet.current;
    const at = event.touches[0];
    if (!p || !el || !at || !event.cancelable) return;
    const down = at.clientY - p.startY > Math.abs(at.clientX - p.startX);
    if (el.hasAttribute('data-dragging') || (p.onList && down && !scrolledUnder(p.on, body.current))) event.preventDefault();
  };
  const handlers = useLatest({ onDown, onTouchMove });
  const sheetRef = useCallback(
    (el: HTMLDivElement | null) => {
      sheet.current = el;
      if (!el) return;
      const down = (e: PointerEvent): void => handlers.current.onDown(e);
      const move = (e: PointerEvent): void => engine.move(e);
      const up = (e: PointerEvent): void => engine.release(e);
      const abort = (e: PointerEvent): void => engine.abort(e);
      const lost = (e: PointerEvent): void => engine.lost(e);
      const touch = (e: TouchEvent): void => handlers.current.onTouchMove(e);
      el.addEventListener('pointerdown', down);
      el.addEventListener('pointermove', move);
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', abort);
      el.addEventListener('lostpointercapture', lost);
      el.addEventListener('touchmove', touch, { passive: false });
      return () => {
        el.removeEventListener('pointerdown', down);
        el.removeEventListener('pointermove', move);
        el.removeEventListener('pointerup', up);
        el.removeEventListener('pointercancel', abort);
        el.removeEventListener('lostpointercapture', lost);
        el.removeEventListener('touchmove', touch);
        engine.dispose();
      };
    },
    [engine, handlers],
  );
  // One ref for the sheet's life, joined with the consumer's, that keeps the listeners' cleanup.
  const theirRef = props.ref;
  const rootRef = useMemo(
    () =>
      (el: HTMLDivElement | null): (() => void) => {
        const undo = sheetRef(el);
        const off = setRefs(el, theirRef);
        return () => {
          undo?.();
          off();
        };
      },
    [sheetRef, theirRef],
  );

  // ------------------------------------------------------------------------------- the layer stack
  const doc = (): Document | undefined => home.current?.ownerDocument ?? layer.current?.ownerDocument;
  // Esc: a modal or closable sheet closes; another goes down to its lowest detent, and from there leaves Esc to the
  // layers below and the page.
  const lower = steer?.still ? undefined : modal || closable ? close : detent !== lowest ? () => go(lowest) : undefined;
  const escape = lower && steer?.back ? () => steering.current?.back?.() || lower() : lower;
  useLayer(
    open && present && client,
    {
      modal,
      holds: (node) => Boolean(layer.current?.contains(node) || steering.current?.holds?.(node)),
      surface: () => (modal ? layer.current : sheet.current),
      ...(steer?.outside && !modal ? { outside: () => steering.current?.outside?.() } : {}),
      stack: () => layer.current,
      opener: () => home.current,
      ...(escape ? { escape: () => escape() } : {}),
    },
    doc,
  );

  // As it opens: remember what had focus; take the scope of the place it stands in (and keep it while drawn); grow from
  // nothing to its detent; then, modal, move focus in. Declared after the layer, so a closing modal sheet has given the
  // page back before focus returns to it.
  useBrowserLayoutEffect(() => {
    if (!present || !client) return;
    const el = sheet.current;
    const wrap = layer.current;
    if (!el || !wrap) return;
    return followScope(() => home.current, wrap);
  }, [present, client]);
  useBrowserLayoutEffect(() => {
    if (!open || !client) return;
    const el = sheet.current;
    if (!el) return;
    const d = el.ownerDocument;
    const had = d.activeElement;
    opener.current = rememberOpener(had instanceof HTMLElement && had !== d.body ? had : null);
    // Opened from inside another sheet: should that sheet be gone when this one closes, focus goes where it would have.
    const from = had instanceof HTMLElement ? had.closest('.pu-sheet') : null;
    const further = from ? openers.get(from) : undefined;
    openers.set(el, opener.current);
    // At its height at once: it is laid out in its final box and shown rising by a transform (its stylesheet), and
    // focus moves in at once, so a keyboard and a screen reader are inside it from the first moment.
    if (!latest.current.aside && !latest.current.unmeasured) write(latest.current.heightOf(latest.current.detent), false);
    const land = steering.current?.land;
    if (land) land(el)?.focus({ preventScroll: true });
    else if (modal) {
      const first = focusables(el.querySelector('.pu-sheet__body') ?? el)[0] ?? el.querySelector<HTMLElement>('.pu-sheet__title') ?? el;
      first.focus({ preventScroll: true });
    }
    return () => {
      // Closing: focus that was in it, or lost with it, goes back to what opened it (or where the part says).
      if (!focusIsIn(d, el)) return;
      const to = steering.current?.giveBack ? steering.current.giveBack() : opener.current;
      if (!to) return;
      returnFocus(d, to);
      if (further && (focusIsIn(d, null) || el.contains(d.activeElement))) returnFocus(d, further);
    };
  }, [open, client]);

  // Its height follows the detent and the measures, outside a drag.
  useBrowserLayoutEffect(() => {
    const el = sheet.current;
    if (!el || el.hasAttribute('data-dragging')) return;
    if (open) {
      el.removeAttribute('data-closing');
      if (!aside && !unmeasured) write(heightOf(detent), false);
    } else if (present) {
      el.setAttribute('data-closing', '');
    }
  });
  // Closed, it stays drawn through its close, then leaves the page.
  useEffect(() => {
    if (open || !present) return;
    const wait = !lessMotion(doc()?.defaultView) ? CLOSE_MS : steering.current?.dim === undefined ? 0 : DIM_MS;
    const timer = setTimeout(() => setPresent(false), wait);
    return () => clearTimeout(timer);
  }, [open, present]);
  useEffect(
    () => () => {
      drive?.current?.style.removeProperty('--pu-sheet-under');
    },
    [drive],
  );

  // Fit: the content's own height, with the grabber, the head and the body's padding over the home strip.
  const hasHead = (stackHead ? stackHead.title : title) !== undefined || Boolean(stackHead?.onBack ?? onBack);
  useBrowserLayoutEffect(() => {
    const el = inner.current;
    if (!known || !detents.includes('fit') || !el) return;
    const measure = (): void => {
      const tall = Math.ceil(el.offsetHeight + GRAB + (hasHead ? HEAD : 0) + PAD + PAD + insets.bottom);
      setFit(tall);
      const l = latest.current;
      const surface = sheet.current;
      if (!steering.current?.firm || !surface || l.detent !== 'fit' || l.unmeasured || surface.hasAttribute('data-dragging')) return;
      // Written before this frame is drawn, and laid out with no transition to it.
      write(Math.min(tall, l.heightOf('full')), true);
      void surface.offsetHeight;
      surface.removeAttribute('data-dragging');
    };
    measure();
    return watchSize([el], measure);
  }, [known, detents.join(' '), hasHead, insets.bottom]);

  // The keyboard came up (or the window shrank) with a field of the sheet focused: the field stays in view. The sheet's
  // height then moves to its new room over its transition, which can carry the field out of view again: it is
  // brought into view once more when that move ends.
  useEffect(() => {
    const el = body.current;
    const at = el?.ownerDocument.activeElement ?? null;
    const surface = sheet.current;
    if (!open || !el || !at || !el.contains(at) || !isField(at)) return;
    const keep = (): void => (at as HTMLElement).scrollIntoView?.({ block: 'nearest' });
    keep();
    const moved = (event: TransitionEvent): void => {
      if (event.target === surface && event.propertyName === 'height') keep();
    };
    surface?.addEventListener('transitionend', moved);
    return () => surface?.removeEventListener('transitionend', moved);
  }, [insets.keyboard, insets.height]);

  // The system's Back closes the top sheet that takes it (a modal one, or one whose part says so): a close watcher
  // where there is one, else the one step of history those sheets of the window share (back-step.ts).
  const takesBack = modal || steer?.takesBack === true;
  useEffect(() => {
    if (!takesBack || !open || !client) return;
    const w = doc()?.defaultView;
    if (!w) return;
    const Watcher = (w as unknown as { CloseWatcher?: new () => { onclose: (() => void) | null; destroy(): void } }).CloseWatcher;
    if (Watcher) {
      const watcher = new Watcher();
      watcher.onclose = systemBack;
      return () => watcher.destroy();
    }
    return holdBackStep(w, systemBack);
    // A Back the part used is spent (the watcher has closed, the step is gone): listening again takes a new one.
  }, [takesBack, open, client, backs]);

  // ⇥ is held inside a modal sheet.
  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    const el = sheet.current;
    if (!modal || event.key !== 'Tab' || !el) return;
    const list = focusables(el);
    const first = list[0];
    const last = list[list.length - 1];
    const at = el.ownerDocument.activeElement;
    if (!first || !last) {
      event.preventDefault();
      return;
    }
    if (!event.shiftKey && (at === last || at === el)) {
      event.preventDefault();
      first.focus();
    } else if (event.shiftKey && (at === first || at === el)) {
      event.preventDefault();
      last.focus();
    }
  };

  const onGrabKey = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    const i = places.indexOf(detent as Detent);
    if (event.key === 'ArrowUp' || event.key === 'ArrowRight') {
      event.preventDefault();
      const up = places[i + 1];
      if (up) go(up);
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowLeft') {
      event.preventDefault();
      const down = i > 0 ? places[i - 1] : closable ? 'closed' : undefined;
      if (down) go(down);
    }
  };

  const headTitle = stackHead ? stackHead.title : title;
  const back = stackHead?.onBack ?? onBack;
  const doneGiven = stackHead?.done !== undefined ? stackHead.done : done;
  const doneWord = doneGiven === undefined ? messages.done : doneGiven;
  const whenDone = stackHead?.onDone ?? onDone;
  const name = label ?? (typeof headTitle === 'string' ? headTitle : undefined);

  const head = hasHead
    ? createElement(
        'div',
        { className: 'pu-sheet__head' },
        back
          ? createElement('button', { type: 'button', className: 'pu-sheet__back', ...pressKeys, 'aria-label': messages.back, onClick: back }, createElement(Glyph, { name: 'chevron-left' }))
          : createElement('span', { className: 'pu-sheet__spacer' }),
        createElement('h2', { id: titleId, className: 'pu-sheet__title', tabIndex: -1, dir: 'auto' }, headTitle),
        doneWord === false
          ? createElement('span', { className: 'pu-sheet__spacer' })
          : createElement(
              'button',
              { type: 'button', className: 'pu-sheet__done', ...pressKeys, onClick: () => {
                leaveFocus(sheet.current);
                if (whenDone) whenDone();
                else go(closable || modal ? 'closed' : lowest);
              } },
              doneWord,
            ),
      )
    : null;

  const surface = createElement(
    'div',
    {
      ref: rootRef,
      className: cx('pu-sheet', className),
      role: modal ? 'dialog' : 'region',
      'aria-modal': modal || undefined,
      'aria-label': name,
      'aria-labelledby': name ? undefined : hasHead ? titleId : undefined,
      tabIndex: -1,
      inert: !open || undefined,
      'data-detent': aside ? 'full' : detent === 'closed' ? undefined : detent,
      'data-modal': modal || undefined,
      'data-side': aside ? 'end' : undefined,
      'data-unmeasured': unmeasured || undefined,
      'data-pu-sheet': '',
      style: { '--pu-sheet-bottom': `${bottom}px` } as Record<string, string>,
      ...steer?.says,
      ...ownEvents({ onKeyDown }),
    },
    aside
      ? null
      : createElement(
          'div',
          // A finger's hold on the grabber moves the sheet: no menu of the phone's (its callout, a selection) or of ours.
          { className: 'pu-sheet__strip', onContextMenu: preventMenu },
          createElement('div', {
            className: 'pu-sheet__grab',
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
        ),
    head,
    createElement(
      'div',
      { ref: body, className: 'pu-sheet__body' },
      createElement('div', { ref: inner, className: 'pu-sheet__inner' }, createElement(RowContext.Provider, { value: null }, createElement(SheetSteerContext.Provider, { value: null }, createElement(HeadContext.Provider, { value: setStackHead }, children)))),
    ),
  );

  const drawn =
    present && client
      ? createPortal(
          createElement(
            'div',
            // The scope of where it stands, given as it is drawn, so its children read it from their first render;
            // followScope keeps it should that place change while it is open.
            { ref: layer, className: 'pu-sheet-layer', 'data-closing': open ? undefined : '', onKeyDown: modal ? endKey : undefined, ...steer?.scope, ...scopeAt(home.current) },
            modal
              ? createElement('div', {
                  className: 'pu-sheet__scrim',
                  'aria-hidden': true,
                  'data-clear': props.scrim === false || undefined,
                  'data-stays': steer?.stays || undefined,
                  style: steer?.dim ? ({ '--pu-sheet-dim': steer.dim } as Record<string, number>) : undefined,
                  // A press on the scrim keeps focus where it is; its click (after the finger lifts) closes.
                  onMouseDown: (event: { preventDefault(): void }) => event.preventDefault(),
                  onClick: () => {
                    if (!latest.current.open) return;
                    leaveFocus(sheet.current);
                    if (steering.current?.scrim) steering.current.scrim();
                    else close();
                  },
                  // The scrim stands for nothing: a finger's hold on it opens no menu, the phone's or ours.
                  onContextMenu: preventMenu,
                })
              : null,
            surface,
          ),
          home.current?.ownerDocument.body ?? document.body,
        )
      : null;
  // Where it stands in the tree: the place whose scope it takes.
  return createElement(Fragment, null, createElement('span', { ref: home, hidden: true, 'data-pu-sheet-home': '' }), drawn);
}

/**
 * A finger's or a pen's contextmenu on the grabber or the scrim (a phone's own long press, told by the event's
 * pointerType, as the long press and the provider tell it): prevented, so the phone shows no menu there and a provider
 * opens none either. A mouse's right click is left as it is: the provider's rule answers it, or the browser.
 */
const preventMenu = (event: { nativeEvent: Event; preventDefault(): void }): void => {
  const kind = (event.nativeEvent as Event & { pointerType?: string }).pointerType;
  if (kind === 'touch' || kind === 'pen') event.preventDefault();
};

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
    setPages((all) => (all[0] === root ? all : [root, ...all.slice(1)]));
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
