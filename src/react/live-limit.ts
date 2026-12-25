'use client';
// The budget of live pictures. A page has room for few pictures that play (each costs graphics memory and a frame's
// time), so inside a LiveLimit at most `most` of them are live at once: the ones a person is on (under the pointer, or
// with focus) first, then the ones asked for most recently. The rest are stills, and a picture far from the view is
// not asked to draw at all. While a layer is open over them (a menu, a list, a popover) none begins to play: what a
// person asks for meanwhile waits until it closes. Nothing here draws, fetches or plays: a picture is the consumer's, and it is told
// { live, near } and draws what it will.
//
// Outside a LiveLimit nothing is live. Under reduced motion nothing is live either: stills only.
import { createContext, createElement, useCallback, useContext, useEffect, useRef, useState, useSyncExternalStore, type JSX, type ReactNode } from 'react';
import { coveredIn, watchLayers } from './layers.ts';

/** What a picture is told: live (it may play) and near (within 240 px of the view: worth drawing a still). */
export type PictureState = { live: boolean; near: boolean };
/** A picture: drawn as it is, or drawn from what it is told. */
export type PictureSlot = ReactNode | ((state: PictureState) => ReactNode);

/** How far from the view a picture counts as near (px), unless `--pu-card-near` says otherwise where it stands. */
export const NEAR_PX = 240;
/** Live pictures at once inside a LiveLimit, by default. */
export const LIVE_MOST = 3;

/** Draws a picture slot with what it is told. */
export function drawPicture(slot: PictureSlot | undefined, state: PictureState): ReactNode {
  return typeof slot === 'function' ? slot(state) : (slot ?? null);
}

/** The budget itself, with no React: who asked, in what order, and who is on now. */
export type LiveBudget = {
  readonly most: number;
  /** Asks to be live: `on` while a person is on it (it goes first); asking again moves it to the front of the rest.
   *  `alone`: every other picture leaves the budget (under a finger, only the thing last tapped plays). */
  ask(key: object, on: boolean, alone?: boolean): void;
  /** No longer a person's, but still among the recently asked. */
  rest(key: object): void;
  /** Out of the budget: gone, far from the view, or no longer wanting. */
  drop(key: object): void;
  /** Held (a layer is open over it) it does not begin: one that plays goes on, one that asks waits, and asks again when
   *  it is let go, if it still wants to. */
  hold(key: object, held: boolean): void;
  isLive(key: object): boolean;
  subscribe(listener: () => void): () => void;
};

/** A budget of `most` live pictures: those a person is on, the latest first, then the most recently asked. */
export function liveBudget(most: number): LiveBudget {
  const asked = new Map<object, { at: number; on: boolean }>();
  const held = new Set<object>();
  /** What was asked under a layer, as each last asked it. Each asks again as it is let go itself: the last one let go is the
   *  latest to have asked, whichever asked last under the layer. */
  const waiting = new Map<object, { on: boolean; alone: boolean }>();
  let count = 0;
  let live = new Set<object>();
  const listeners = new Set<() => void>();
  const settle = (): void => {
    const order = [...asked.entries()].sort((a, b) => Number(b[1].on) - Number(a[1].on) || b[1].at - a[1].at);
    const next = new Set(order.map(([key]) => key).filter((key) => !held.has(key) || live.has(key)).slice(0, Math.max(0, most)));
    if (next.size === live.size && [...next].every((key) => live.has(key))) return;
    live = next;
    for (const heard of [...listeners]) heard();
  };
  const ask = (key: object, on: boolean, alone = false): void => {
    if (held.has(key)) {
      waiting.set(key, { on, alone });
      return;
    }
    count += 1;
    if (alone) asked.clear();
    asked.set(key, { at: count, on });
    settle();
  };
  return {
    most,
    ask,
    hold(key, hold) {
      if (hold === held.has(key)) return;
      if (hold) return void held.add(key);
      held.delete(key);
      const wants = waiting.get(key);
      waiting.delete(key);
      if (wants) ask(key, wants.on, wants.alone);
      else settle();
    },
    rest(key) {
      waiting.delete(key);
      const had = asked.get(key);
      if (!had || !had.on) return;
      asked.set(key, { at: had.at, on: false });
      settle();
    },
    drop(key) {
      waiting.delete(key);
      if (asked.delete(key)) settle();
    },
    isLive: (key) => live.has(key),
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}

const BudgetContext = createContext<LiveBudget | null>(null);

/** The budget of live pictures for everything inside: at most `most` (default 3) play at once; the rest are stills.
 *  While a menu, a list or a popover of POP UI's is open over the page, none under it begins. */
export function LiveLimit(props: { most?: number; children?: ReactNode }): JSX.Element {
  const most = props.most ?? LIVE_MOST;
  const [budget, setBudget] = useState(() => liveBudget(most));
  if (budget.most !== most) setBudget(liveBudget(most));
  return createElement(BudgetContext.Provider, { value: budget }, props.children);
}

/** The budget a part sits in, or null outside a LiveLimit. */
export function useLiveBudget(): LiveBudget | null {
  return useContext(BudgetContext);
}

// ---------------------------------------------------------------------------------------------- reduced motion

const LESS = '(prefers-reduced-motion: reduce)';
function subscribeMotion(changed: () => void): () => void {
  const query = typeof window === 'undefined' ? undefined : window.matchMedia?.(LESS);
  query?.addEventListener?.('change', changed);
  return () => query?.removeEventListener?.('change', changed);
}
const lessMotionNow = (): boolean => (typeof window === 'undefined' ? false : Boolean(window.matchMedia?.(LESS).matches));
const noLessMotion = (): boolean => false;

/** Whether less motion is asked for: nothing plays live then. */
export function useLessMotion(): boolean {
  return useSyncExternalStore(subscribeMotion, lessMotionNow, noLessMotion);
}

// ------------------------------------------------------------------------------------------------------ near

/** One watcher per document and margin, shared by every picture: each element tells its own callback. */
const watchers = new WeakMap<Document, Map<number, { observer: IntersectionObserver; heard: Map<Element, (near: boolean) => void> }>>();

/**
 * Calls `heard` with whether `element` is within `margin` px of what the window shows, through the scrollers it sits
 * in (where the browser can measure that: `scrollMargin`), now and on every change. Returns the way to stop.
 */
export function watchNear(element: Element, margin: number, heard: (near: boolean) => void): () => void {
  const doc = element.ownerDocument;
  const Observer = doc.defaultView?.IntersectionObserver;
  if (!Observer) return () => {};
  let byMargin = watchers.get(doc);
  if (!byMargin) watchers.set(doc, (byMargin = new Map()));
  let watch = byMargin.get(margin);
  if (!watch) {
    const heardBy = new Map<Element, (near: boolean) => void>();
    const options = { rootMargin: `${margin}px`, scrollMargin: `${margin}px` } as IntersectionObserverInit;
    const observer = new Observer((entries) => {
      for (const entry of entries) heardBy.get(entry.target)?.(entry.isIntersecting);
    }, options);
    watch = { observer, heard: heardBy };
    byMargin.set(margin, watch);
  }
  const w = watch;
  w.heard.set(element, heard);
  w.observer.observe(element);
  return () => {
    w.observer.unobserve(element);
    w.heard.delete(element);
    if (w.heard.size === 0) {
      w.observer.disconnect();
      byMargin.delete(margin);
    }
  };
}

/** The near margin where an element stands: `--pu-card-near` there, else 240 px. */
function nearMargin(element: Element): number {
  const given = parseFloat(element.ownerDocument.defaultView?.getComputedStyle?.(element).getPropertyValue('--pu-card-near') ?? '');
  return Number.isFinite(given) && given >= 0 ? given : NEAR_PX;
}

/**
 * For a picture of the consumer's own: whether it may play now, and whether it is near the view. `wanted` asks to be
 * live while true (a person is on it); once asked it stays among the recently asked until it is no longer near.
 * With `alone` (under a finger) its ask takes every other picture out of the budget; with `near`, the part says how
 * near it is rather than having it watched; with `keep: false` it leaves the budget as soon as it is no longer wanted.
 * Give `ref` to the picture's element either way: under a layer of POP UI's (a menu, a select's list, a popover) that is
 * open over it, it does not begin, and what still wants to play then asks as the layer closes. Outside a LiveLimit, and under reduced motion, `live` is always false.
 */
export function useLive(wanted: boolean, options: { alone?: boolean; near?: boolean; keep?: boolean } = {}): PictureState & { ref: (element: HTMLElement | null) => void } {
  const alone = options.alone === true;
  const keep = options.keep !== false;
  const given = options.near;
  const budget = useLiveBudget();
  const less = useLessMotion();
  const [key] = useState(() => ({}));
  const [element, setElement] = useState<HTMLElement | null>(null);
  const [watched, setNear] = useState(false);
  const near = given ?? watched;
  const ref = useCallback((el: HTMLElement | null) => setElement(el), []);

  // A part that knows how near its picture is (a grid's window) says so; otherwise it is watched.
  useEffect(() => {
    if (!element || given !== undefined) return;
    return watchNear(element, nearMargin(element), setNear);
  }, [element, given !== undefined]);

  // Under a layer it does not begin. Told before it asks, and by the layers themselves: nothing is drawn again for it.
  useEffect(() => {
    if (!budget || !near || less) return;
    if (!element) return budget.hold(key, false);
    const look = (): void => budget.hold(key, coveredIn(element));
    look();
    return watchLayers(element.ownerDocument, look);
  }, [budget, key, element, near, less]);

  // Asked while wanted; kept among the recently asked while near; dropped when far, gone or under less motion.
  const asked = useRef(false);
  useEffect(() => {
    if (!budget) return;
    if (!near || less) {
      asked.current = false;
      leave(budget, key);
      return;
    }
    if (wanted) {
      asked.current = true;
      budget.ask(key, true, alone);
    } else if (asked.current) {
      if (keep) budget.rest(key);
      else {
        asked.current = false;
        budget.drop(key);
      }
    }
  }, [budget, key, wanted, near, less, alone, keep]);
  useEffect(() => () => void (budget && leave(budget, key)), [budget, key]);

  const subscribe = budget ? budget.subscribe : noSubscribe;
  const live = useSyncExternalStore(subscribe, () => Boolean(budget?.isLive(key)), () => false);
  return { live: live && near && !less, near, ref };
}

/** Out of the budget altogether: what it asked for under a layer is forgotten first, so that nothing asks as it goes. */
function leave(budget: LiveBudget, key: object): void {
  budget.drop(key);
  budget.hold(key, false);
}

const noSubscribe = (): (() => void) => () => {};
