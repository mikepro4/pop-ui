// For the editor frame's tests only (named *.test-helper.ts, so a published build leaves it out): a ResizeObserver the
// test fires itself (the small DOM lays nothing out, so it never would), and widths given to every element of a class.
import { act, createElement as h, Fragment, useLayoutEffect, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { dom, frame as nextFrame } from './dom.test-helper.ts';
import { mount, sizeAll } from './render.test-helper.ts';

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

/**
 * Puts a ResizeObserver on the window that is told as a browser tells it, once a frame has been laid out (`tell()`): all
 * whose size is another than it heard last, the outermost first, then what has changed meanwhile further in. A size that
 * is changed again by those who hear of it waits for the next frame, and the window hears of it as an error.
 */
export function browserResize(sizeOf: (element: Element) => number): { tell(): void; undo(): void } {
  const live = new Map<object, { callback: Callback; heard: Map<Element, number> }>();
  const before = (dom as unknown as { ResizeObserver: unknown }).ResizeObserver;
  const put = (value: unknown): void => void Object.defineProperty(dom, 'ResizeObserver', { configurable: true, writable: true, value });
  put(
    class {
      constructor(callback: Callback) {
        live.set(this, { callback, heard: new Map() });
      }
      observe(target: Element): void {
        live.get(this)?.heard.set(target, -1);
      }
      unobserve(target: Element): void {
        live.get(this)?.heard.delete(target);
      }
      disconnect(): void {
        live.delete(this);
      }
    },
  );
  const depth = (el: Element | null): number => (el ? 1 + depth(el.parentElement) : 0);
  const changed = (under: number): { target: Element; by: { callback: Callback; heard: Map<Element, number> } }[] =>
    [...live.values()].flatMap((by) => [...by.heard].filter(([target, size]) => sizeOf(target) !== size && depth(target) > under).map(([target]) => ({ target, by })));
  return {
    tell() {
      let told = 0;
      for (let next = changed(told); next.length; next = changed(told)) {
        told = Math.min(...next.map(({ target }) => depth(target)));
        for (const by of new Set(next.map((one) => one.by))) {
          const entries = next.filter((one) => one.by === by).map(({ target }) => ({ target }));
          for (const { target } of entries) by.heard.set(target, sizeOf(target));
          by.callback(entries, null);
        }
      }
      if (changed(0).length) dom.dispatchEvent(Object.assign(new dom.Event('error'), { message: 'ResizeObserver loop completed with undelivered notifications.' }));
    },
    undo: () => put(before),
  };
}

/**
 * Draws `what` on a page that is drawn anew while the browser is telling sizes, by one who hears of a size further in than
 * anything `what` has: whatever begins to be watched in that drawing is told too late. `drawn()` is a frame with such a
 * drawing (`what` is given how many there have been), `frame()` one without; `late` is what the window has heard of them.
 * `frame`: how a frame passes, in a file with a clock of its own.
 */
export function drawnAsTold(what: (count: number) => ReactNode, frame: () => Promise<void> = () => act(async () => nextFrame())): { drawn(): Promise<void>; frame(): Promise<void>; late: string[]; undo(): void } {
  let count = 0;
  const sizes = browserResize((el) => (el.id === 'told' ? count : el.isConnected ? 10 : 0));
  const late: string[] = [];
  const failed = (event: Event): void => void late.push((event as ErrorEvent).message);
  dom.addEventListener('error', failed);
  function Page(): ReactNode {
    const [now, draw] = useState(count);
    useLayoutEffect(() => {
      const watch = new dom.ResizeObserver(() => flushSync(() => draw(count)));
      watch.observe(dom.document.querySelector('#told')!);
      return () => watch.disconnect();
    }, []);
    let told: ReactNode = h('div', { id: 'told' });
    for (let i = 0; i < 30; i += 1) told = h('div', null, told);
    return h(Fragment, null, what(now), told);
  }
  mount(h(Page));
  const next = async (): Promise<void> => {
    await frame();
    await act(async () => sizes.tell());
  };
  return {
    drawn: () => ((count += 1), next()),
    frame: next,
    late,
    undo() {
      dom.removeEventListener('error', failed);
      sizes.undo();
    },
  };
}

/** Every element of a class measures `width` × `height` (its laid-out size and its rectangle); returns the undo. */
export function measure(className: string, width: number, height: number): () => void {
  return sizeAll(className, width, height);
}
