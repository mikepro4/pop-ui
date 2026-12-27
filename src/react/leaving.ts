'use client';
// The last of a floating part: a menu, a popover, the library over the window. It is closed the moment it is asked to
// be: its element has left the page, the keyboard is back, a press lands on what was under it. What a person then sees
// go is a picture of it: a copy that is inert and unheard, at its place for --pu-duration-close, fading as a dialog does.
// Nothing asks whether the part is still there, for it is not. With less motion asked for the time is 0: no picture.
import type { RefObject } from 'react';
import { useBrowserLayoutEffect } from './parts.ts';

/** How long, in milliseconds, a token of time is where `el` stands: "0.36s" and "360ms" are one. */
export function durationOf(el: HTMLElement, token: string): number {
  const said = el.ownerDocument.defaultView?.getComputedStyle(el).getPropertyValue(token).trim() ?? '';
  return (Number.parseFloat(said) || 0) * (/[\d.]s$/.test(said) ? 1000 : 1);
}

export type LeavingOptions = {
  /** What stays the same from one opening to the next: a ref of the component that opens the part. One that is open again is then
   *  not seen under its last picture. Left out: `surface`, which is another each time. */
  part?: object;
  /** What goes, inside the part and by selector: it fades, and where `shrinks` it draws in too. Left out: the part itself, which
   *  does both. */
  goes?: readonly { at: string; shrinks?: boolean }[];
};

/** What is no part of a picture: it does something, and is not seen. */
const UNSEEN = /^(script|link|meta|base)$/;
/** What would run, load or sound again if there were a second one: a page in a frame, a player, an element of your own. */
const ALIVE = /^(iframe|frame|fencedframe|audio|embed|object|applet)$|-/;
/** What a copy of would be blank, or asked for again: a still stands for it. */
const STILL = /^(canvas|img|video)$/;
/** What an attribute would do, or what may be there only once: an id, one of a set of radio buttons, focus as it comes in. */
const DOES = /^(on.*|name|autofocus|autoplay)$/;

function plain(el: Element): void {
  // A drawing's own ids are what its fills are named by.
  for (const name of el.getAttributeNames()) if (DOES.test(name) || (name === 'id' && !el.closest('svg'))) el.removeAttribute(name);
}

/** An element that stands in for `was`, at its size and with its look from outside. */
function inPlaceOf(was: HTMLElement, tag: string, home: Document): HTMLElement {
  const el = home.createElement(tag);
  const { display, objectFit, objectPosition } = was.ownerDocument.defaultView!.getComputedStyle(was);
  el.className = was.className;
  el.style.cssText = was.style.cssText;
  Object.assign(el.style, { boxSizing: 'border-box', width: `${was.offsetWidth}px`, height: `${was.offsetHeight}px`, flex: 'none', display: display === 'inline' ? 'inline-block' : display, objectFit, objectPosition });
  return el;
}

/** What is seen of a film or a canvas, drawn into a canvas of the picture's own, no larger than it is seen; null where
 *  there is nothing to draw, or it cannot be drawn. */
function drawn(was: HTMLElement & CanvasImageSource, width: number, height: number): HTMLElement | null {
  const { offsetWidth, offsetHeight, ownerDocument: page } = was;
  if (!width || !height || !offsetWidth) return null;
  const still = inPlaceOf(was, 'canvas', page) as HTMLCanvasElement;
  const by = Math.min(1, Math.max(offsetWidth / width, offsetHeight / height) * (page.defaultView!.devicePixelRatio || 1));
  still.width = Math.ceil(width * by);
  still.height = Math.ceil(height * by);
  try {
    const pen = still.getContext('2d');
    pen?.drawImage(was, 0, 0, still.width, still.height);
    return pen && still;
  } catch {
    return null;
  }
}

/** The same image again, where the page has it already and asks for nothing; else drawn. */
function imageOf(was: HTMLImageElement): HTMLElement | null {
  if (!was.complete || !was.naturalWidth) return null;
  const image = inPlaceOf(was, 'img', was.ownerDocument) as HTMLImageElement;
  image.alt = was.alt;
  image.crossOrigin = was.crossOrigin;
  image.src = was.currentSrc;
  if (image.complete) return image;
  image.removeAttribute('src');
  return drawn(was, was.naturalWidth, was.naturalHeight);
}

/** What stands still for an element that no copy shows: null where only its room is left. */
function stillOf(was: HTMLElement): HTMLElement | null {
  if (was.localName === 'img') return imageOf(was as HTMLImageElement);
  if (was.localName === 'canvas') return drawn(was as HTMLCanvasElement, (was as HTMLCanvasElement).width, (was as HTMLCanvasElement).height);
  const film = was as HTMLVideoElement;
  return film.readyState < 2 ? null : drawn(film, film.videoWidth, film.videoHeight);
}

/** `shown`: told once the copy stands in the page. */
export type Picture = { copy: HTMLElement; shown(): void };

/** A copy of an element that says nothing to a reader, to a form or to what looks an id up, and in which nothing runs. It
 *  is built in a document that is shown nowhere: what would begin by being copied has nowhere to, and what would begin as
 *  the copy comes into the page is not in it by then. The part itself is only read, never changed and nothing taken out of
 *  it: what an application put there is its own, to take out again as it closes. */
export function pictureOf(el: HTMLElement): Picture {
  const home = el.ownerDocument.implementation.createHTMLDocument('');
  const after: (() => void)[] = [];
  const copyOf = (node: Node): Node | null => {
    if (node.nodeType === 3) return home.importNode(node);
    if (node.nodeType !== 1) return null;
    const was = node as HTMLElement;
    const kind = was.localName;
    if (UNSEEN.test(kind)) return null;
    if (STILL.test(kind) || ALIVE.test(kind) || was.hasAttribute('is') || was.shadowRoot) {
      const box = inPlaceOf(was, 'div', home);
      const still = STILL.test(kind) ? stillOf(was) : null;
      if (still) after.unshift(() => box.replaceWith(still));
      return box;
    }
    const is = home.importNode(was);
    for (const child of was.childNodes) {
      const copied = copyOf(child);
      if (copied) is.appendChild(copied);
    }
    const { scrollTop, scrollLeft } = was;
    if (scrollTop || scrollLeft) after.push(() => Object.assign(is, { scrollTop, scrollLeft }));
    if ((kind === 'input' && (was as HTMLInputElement).type !== 'file') || kind === 'textarea' || kind === 'select') (is as HTMLInputElement).value = (was as HTMLInputElement).value;
    return is;
  };
  const copy = copyOf(el) as HTMLElement;
  for (const one of [copy, ...copy.querySelectorAll('*')]) plain(one);
  for (const name of ['role', 'data-pu-menu', 'data-pu-popover']) copy.removeAttribute(name);
  copy.setAttribute('aria-hidden', 'true');
  copy.setAttribute('inert', '');
  copy.setAttribute('data-pu-leaving', '');
  return {
    copy,
    shown() {
      for (const run of after) run();
      // Nothing in a picture begins again; what turns for ever goes on.
      for (const one of copy.getAnimations?.({ subtree: true }) ?? []) if (one.effect?.getComputedTiming().endTime !== Infinity) one.finish();
    },
  };
}

/** The pictures still to be seen, by what they are of: each is taken out by a call. */
const going = new WeakMap<object, Set<() => void>>();

/**
 * How a floating part of your own is seen to go, as a `Menu` is. Call it in the component that is there only while the part is
 * open: as that goes, a picture of `surface`, inert and unheard, is left where it stood for --pu-duration-close, fading as it
 * draws in to --pu-close-scale. The part itself is out of the page at once. Call it before the component's other effects: as they
 * end they may take from the part what it is drawn by.
 */
export function useLeaving(surface: RefObject<HTMLElement | null>, options: LeavingOptions = {}): void {
  const { part = surface, goes } = options;
  useBrowserLayoutEffect(() => {
    const seen = going.get(part) ?? new Set();
    going.set(part, seen);
    for (const over of seen) over();
    return () => {
      const el = surface.current;
      const parent = el?.parentNode;
      const ms = el && typeof el.animate === 'function' ? durationOf(el, '--pu-duration-close') : 0;
      if (!el || !parent || !(ms > 0)) return;
      const { copy, shown } = pictureOf(el);
      let timer: ReturnType<typeof setTimeout> | undefined;
      const over = (): void => {
        clearTimeout(timer);
        copy.remove();
        seen.delete(over);
      };
      seen.add(over);
      // Once React has taken the part out, and before the page is painted without it. (Strict mode takes nothing out.)
      queueMicrotask(() => {
        if (!seen.has(over)) return;
        if (el.isConnected || !parent.isConnected) return over();
        parent.appendChild(copy);
        shown();
        const scale = copy.ownerDocument.defaultView!.getComputedStyle(copy).getPropertyValue('--pu-close-scale').trim() || '1';
        const timing: KeyframeAnimationOptions = { duration: ms, easing: 'ease', fill: 'forwards' };
        const parts = goes ? goes.flatMap(({ at, shrinks }) => [...copy.querySelectorAll<HTMLElement>(at)].map((one) => ({ one, shrinks }))) : [{ one: copy, shrinks: true }];
        for (const { one, shrinks } of parts) one.animate({ opacity: 0, ...(shrinks ? { scale } : {}) }, timing);
        timer = setTimeout(over, ms);
      });
    };
  }, []);
}

/** The same for a part whose component stays as it closes: drawn before the surface, while that is there. */
export function Leaving({ surface }: { surface: RefObject<HTMLElement | null> }): null {
  useLeaving(surface);
  return null;
}
