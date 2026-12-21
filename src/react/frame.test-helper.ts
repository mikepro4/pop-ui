// For the editor frame's tests only (named *.test-helper.ts, so a published build leaves it out): a ResizeObserver the
// test fires itself (the small DOM lays nothing out, so it never would), and widths given to every element of a class.
import { act } from 'react';
import { dom } from './dom.test-helper.ts';
import { sizeAll } from './render.test-helper.ts';

type Callback = (entries: unknown[], observer: unknown) => void;

/** Puts a ResizeObserver on the window whose callbacks run when `fire()` is called (every observer's, or with an
 *  element, only those of the observers watching it). `undo()` puts the old one back. */
export function fakeResize(): { fire(target?: Element): void; watching(): number; undo(): void } {
  const live = new Set<{ callback: Callback; targets: Set<Element> }>();
  const before = (dom as unknown as { ResizeObserver: unknown }).ResizeObserver;
  class Fake {
    entry: { callback: Callback; targets: Set<Element> };
    constructor(callback: Callback) {
      this.entry = { callback, targets: new Set() };
      live.add(this.entry);
    }
    observe(target: Element): void {
      this.entry.targets.add(target);
    }
    unobserve(target: Element): void {
      this.entry.targets.delete(target);
    }
    disconnect(): void {
      live.delete(this.entry);
    }
  }
  Object.defineProperty(dom, 'ResizeObserver', { configurable: true, writable: true, value: Fake });
  return {
    fire: (target?: Element) =>
      act(() => {
        for (const entry of [...live]) if (!target || entry.targets.has(target)) entry.callback([], null);
      }),
    watching: () => live.size,
    undo: () => {
      Object.defineProperty(dom, 'ResizeObserver', { configurable: true, writable: true, value: before });
    },
  };
}

/** Every element of a class measures `width` × `height` (its laid-out size and its rectangle); returns the undo. */
export function measure(className: string, width: number, height: number): () => void {
  return sizeAll(className, width, height);
}
