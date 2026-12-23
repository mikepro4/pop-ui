'use client';
// What a page does about its scroll bars once it asks: <Scrollbars>, drawn one time near its root. Which system this is
// stands on <html> before anything is painted, so POP UI's quiet bar is there from the first moment on Windows and Linux
// (scrollbars.css) and never on a Mac, an iPad or a phone. And where bars are classic, a plain mouse wheel moves a strip
// that only scrolls sideways: a mouse there has no other way to it when its bar is hidden.
import { createElement as h, Fragment, useEffect, useSyncExternalStore, type JSX } from 'react';
import { markOs, osScript } from '../styles/os.ts';
import { isRtl } from './float.ts';
import { useBrowserLayoutEffect } from './parts.ts';

export type ScrollbarsProps = {
  /** Your page's nonce, if its content policy asks for one. */
  nonce?: string;
  /** Which strips a wheel turned up or down moves along: those marked data-wheel="x" (the default), those of a selector of
   *  your own, or none (false). */
  wheel?: boolean | string;
};

const STRIPS = '[data-wheel="x"]';

// ---------------------------------------------------------------------------------------------------- which system

/** ?os=windows (or linux, or mac) in the address shows a page as it is there, on any machine. */
const ASKED = /[?&]os=(windows|linux|mac)(?=&|$)/;
const SCRIPT = `(function(){try{var m=${ASKED}.exec(location.search);if(m)document.documentElement.setAttribute('data-os',m[1])}catch(e){}})();${osScript}`;

/** What the script does, for a page where it did not run. */
function mark(): void {
  const asked = ASKED.exec(document.defaultView?.location.search ?? '')?.[1];
  if (asked) document.documentElement.setAttribute('data-os', asked);
  else markOs();
}

const never = (): (() => void) => () => {};

/**
 * The page's scroll bars, drawn once as near its root as can be (in <head>, or first in <body>): a script that marks the
 * system on <html data-os> before the first paint, and the wheel over sideways strips. If React draws your <html>, give it
 * suppressHydrationWarning: the mark is on it before React comes.
 */
export function Scrollbars(props: ScrollbarsProps): JSX.Element {
  const { nonce, wheel = true } = props;
  // Come to by a move inside the application, where a script that React draws does not run: marked here.
  useBrowserLayoutEffect(mark, []);
  useSidewaysWheel(wheel === true ? STRIPS : wheel);
  // The script is the server's, and is there while its markup is taken over: afterwards it has nothing more to do.
  const fromServer = useSyncExternalStore(never, () => false, () => true);
  return h(Fragment, null, fromServer ? h('script', { nonce, suppressHydrationWarning: true, dangerouslySetInnerHTML: { __html: SCRIPT } }) : null);
}

// ------------------------------------------------------------------------------------------------------- the wheel

/** Whether the system's bars are classic where this is drawn: only there is anything done. */
const isClassic = (el: Element): boolean => /^(windows|linux)$/.test(el.closest('[data-os]')?.getAttribute('data-os') ?? '');

/** Whether an element scrolls up and down and is not yet at the end the wheel is turned to. */
function goesOn(el: Element, turn: number): boolean {
  const left = turn > 0 ? el.scrollHeight - el.clientHeight - el.scrollTop : el.scrollTop;
  return left >= 1 && el.scrollHeight > el.clientHeight + 1 && /^(auto|scroll)$/.test(el.ownerDocument.defaultView!.getComputedStyle(el).overflowY);
}

/** Pixels in a line, for a browser that counts a turn in lines: three of them are one notch. */
const LINE = 40;
/** A turn shorter than this is one of many small ones, which are smooth by themselves (a touchpad's). */
const NOTCH = 40;
/** How soon a strip is where the wheel sent it: it covers two thirds of what is left in this time (ms). */
const PACE = 45;
/** A turn this soon after another the same way is the hand still turning (ms). */
const STILL_TURNING = 200;

/** Where each strip on its way is going. */
const goals = new WeakMap<HTMLElement, number>();
const put = (strip: HTMLElement, left: number): void => strip.scrollTo({ left, behavior: 'instant' });

/** Takes a strip to its goal, wherever that is moved to meanwhile, until it is there or something else moves it. */
function go(strip: HTMLElement): void {
  const view = strip.ownerDocument.defaultView!;
  let at = strip.scrollLeft;
  let drawn = at;
  let last: number | undefined;
  const step = (now: number): void => {
    const goal = goals.get(strip)!;
    if (!strip.isConnected || strip.scrollLeft !== drawn) return void goals.delete(strip);
    at = goal + (at - goal) * Math.exp(-(last === undefined ? 1000 / 60 : now - last) / PACE);
    last = now;
    if (Math.abs(goal - at) < 0.5) at = goal;
    put(strip, at);
    drawn = strip.scrollLeft;
    if (at === goal) goals.delete(strip);
    else view.requestAnimationFrame(step);
  };
  view.requestAnimationFrame(step);
}

/** Whether nothing else has a turn or is asked by it: another part; a key held (zoom, the browser's own sideways); a turn that
 *  goes sideways itself. */
const isFree = (event: WheelEvent): boolean =>
  !(event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) && Math.abs(event.deltaX) < Math.abs(event.deltaY);

function heard(event: WheelEvent, strip: HTMLElement): void {
  const { deltaY, deltaMode } = event;
  // One that can no longer be prevented is of a scroll the browser has begun: the strip would move together with the page.
  if (!event.cancelable || !isFree(event) || !isClassic(strip)) return;
  // What scrolls up and down under the pointer has the turn first: a list in the strip, or the strip.
  for (let el: Element | null = event.target as Element; el; el = el === strip ? null : el.parentElement) if (goesOn(el, deltaY)) return;
  const view = strip.ownerDocument.defaultView!;
  const by = deltaY * (deltaMode === 1 ? LINE : deltaMode === 2 ? strip.clientWidth : 1) * (isRtl(strip) ? -1 : 1);
  const room = strip.scrollWidth - strip.clientWidth;
  const way = goals.get(strip);
  const from = way ?? strip.scrollLeft;
  const [least, most] = isRtl(strip) ? [-room, 0] : [0, room];
  const goal = Math.min(most, Math.max(least, from + by));
  if (Math.abs(goal - from) < 1) {
    // At its end the turn is the page's; not before the strip has got there.
    if (way !== undefined) event.preventDefault();
    return;
  }
  event.preventDefault();
  const still = view.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  // A strip that snaps finds its own resting place, one on in the direction of the turn.
  if (!/^(none)?$/.test(view.getComputedStyle(strip).scrollSnapType ?? '')) strip.scrollBy({ left: by, behavior: still ? 'instant' : 'smooth' });
  else if (still || (way === undefined && Math.abs(by) < NOTCH)) put(strip, goal);
  else {
    goals.set(strip, goal);
    if (way === undefined) go(strip);
  }
}

/**
 * Over strips that scroll only sideways, a wheel turned up or down moves them along while they can go that way, and then
 * the page. Only where bars are classic (Windows, Linux): on a Mac a hand goes sideways itself. `selector` says which:
 * those marked data-wheel="x" by default; false for none. <Scrollbars> does it for a whole page.
 *
 * A wheel that turns on stays where it has begun: while the page scrolls by it, or a list, a strip that comes under the
 * pointer does not take it. It is the strip's after a pause, or turned the other way.
 *
 * What may hold the page's scroll listens on a strip alone, from when the pointer is first over it: scrolling anywhere else
 * never waits for a script.
 */
export function useSidewaysWheel(selector: string | false = STRIPS): void {
  useEffect(() => {
    if (!selector) return;
    const off = new AbortController();
    const { signal } = off;
    const met = new WeakSet<Element>();
    /** The last turn, where it was the browser's and no strip's: when, and which way. */
    let away: { at: number; way: number } | null = null;
    const passed = (turn: WheelEvent): void => {
      if (turn.defaultPrevented) away = null;
      else if (isFree(turn)) away = { at: turn.timeStamp, way: Math.sign(turn.deltaY) };
    };
    const turned = (turn: WheelEvent, strip: HTMLElement): void => {
      if (!away || turn.timeStamp - away.at >= STILL_TURNING || Math.sign(turn.deltaY) !== away.way) heard(turn, strip);
    };
    const over = (event: PointerEvent): void => {
      const strip = (event.target as Element).closest<HTMLElement>(selector);
      if (event.pointerType === 'touch' || !strip || met.has(strip) || !isClassic(strip)) return;
      met.add(strip);
      strip.addEventListener('wheel', (turn) => turned(turn, strip), { passive: false, signal });
    };
    document.addEventListener('pointerover', over, { passive: true, signal });
    // Heard after every strip, and nothing waits for it.
    document.addEventListener('wheel', passed, { passive: true, signal });
    return () => off.abort();
  }, [selector]);
}
