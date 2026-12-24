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

/** What goes, inside the part and by selector: it fades, and where `shrinks` it draws in too. Default: the part itself. */
export type Goes = readonly { at: string; shrinks?: boolean }[];

/** A copy of an element that says nothing to a reader, to a form or to what looks an id up. */
function pictureOf(el: HTMLElement): { copy: HTMLElement; shown(): void } {
  const copy = el.cloneNode(true) as HTMLElement;
  const were = [el, ...el.querySelectorAll<HTMLElement>('*')];
  const are = [copy, ...copy.querySelectorAll<HTMLElement>('*')];
  const after: (() => void)[] = [];
  were.forEach((was, i) => {
    const is = are[i]!;
    // A drawing's own ids are what its fills are named by.
    if (is.id && !is.closest('svg')) is.removeAttribute('id');
    const { scrollTop, scrollLeft } = was;
    if (scrollTop || scrollLeft) after.push(() => Object.assign(is, { scrollTop, scrollLeft }));
    if (was.localName === 'input' || was.localName === 'textarea') {
      // One of a set, copied, would take the choice from the others.
      is.removeAttribute('name');
      if ((was as HTMLInputElement).type !== 'file') (is as HTMLInputElement).value = (was as HTMLInputElement).value;
    } else if (was.localName === 'iframe') is.removeAttribute('src');
    // What is drawn on a canvas, and the frame a film stands at, are in no copy: the thing itself goes along, once it is free.
    else if (was.localName === 'canvas' || was.localName === 'video') after.unshift(() => !was.isConnected && el.contains(was) && is.replaceWith(was));
  });
  for (const name of ['role', 'data-pu-menu', 'data-pu-popover']) copy.removeAttribute(name);
  copy.setAttribute('aria-hidden', 'true');
  copy.setAttribute('inert', '');
  copy.setAttribute('data-pu-leaving', '');
  return { copy, shown: () => after.forEach((run) => run()) };
}

/** The pictures still to be seen, by the part they are of. */
const going = new WeakMap<RefObject<HTMLElement | null>, () => void>();

/** Leaves the picture of `surface` where it stood, as the component that calls this goes: one that is there only while the
 *  part is open. Call it before the part's other effects: they take its place on the stack and its scope from it. */
export function useLeaving(surface: RefObject<HTMLElement | null>, goes?: Goes): void {
  useBrowserLayoutEffect(() => {
    // Open again before its picture was gone.
    going.get(surface)?.();
    return () => {
      const el = surface.current;
      const parent = el?.parentNode;
      const ms = el && typeof el.animate === 'function' ? durationOf(el, '--pu-duration-close') : 0;
      if (!el || !parent || !(ms > 0)) return;
      const { copy, shown } = pictureOf(el);
      // Once React has taken the part out, and before the page is painted without it. (Strict mode takes nothing out.)
      queueMicrotask(() => {
        if (el.isConnected || !parent.isConnected) return;
        parent.appendChild(copy);
        shown();
        // Nothing in a picture begins again; what turns for ever goes on.
        for (const one of copy.getAnimations?.({ subtree: true }) ?? []) if (one.effect?.getComputedTiming().endTime !== Infinity) one.finish();
        const scale = copy.ownerDocument.defaultView!.getComputedStyle(copy).getPropertyValue('--pu-close-scale').trim() || '1';
        const timing: KeyframeAnimationOptions = { duration: ms, easing: 'ease', fill: 'forwards' };
        const parts = goes ? goes.flatMap(({ at, shrinks }) => [...copy.querySelectorAll<HTMLElement>(at)].map((part) => ({ part, shrinks }))) : [{ part: copy, shrinks: true }];
        for (const { part, shrinks } of parts) part.animate({ opacity: 0, ...(shrinks ? { scale } : {}) }, timing);
        const over = (): void => {
          clearTimeout(timer);
          copy.remove();
          if (going.get(surface) === over) going.delete(surface);
        };
        const timer = setTimeout(over, ms);
        going.set(surface, over);
      });
    };
  }, []);
}

/** The same for a part whose component stays as it closes: drawn before the surface, while that is there. */
export function Leaving({ surface }: { surface: RefObject<HTMLElement | null> }): null {
  useLeaving(surface);
  return null;
}
