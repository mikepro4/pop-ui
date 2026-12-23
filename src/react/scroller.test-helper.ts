// For tests only (named *.test-helper.ts, so a published build leaves it out): a thing that scrolls, as a browser runs
// it, which the small DOM does not. Things stand one under another, each as tall as the test says, and a frame goes as a
// browser's does: the scroll events that wait are heard, what asked for a frame runs, the page is laid out (the scroll
// held inside its bounds, and what is read held in place where the browser anchors it), the ResizeObservers are told,
// it is painted, and then the IntersectionObservers are told what has come into view or left it. Use it with the file's
// own clock (useTestClock).
import { dom } from './dom.test-helper.ts';
import { runFrame } from './clock.test-helper.ts';

type Told = (entries: ResizeObserverEntry[]) => void;
type Seen = (entries: IntersectionObserverEntry[]) => void;

export type ScrollerOptions = {
  /** How tall the window onto it is. */
  view: number;
  /** How tall a thing inside is. */
  heightOf(element: Element): number;
  /** Whether the browser holds what is read as something above it changes (scroll anchoring). Default true. */
  anchors?: boolean;
  /** Whether it says when a scroll has ended (scrollend). Default false. */
  saysEnd?: boolean;
  /** Whether it scrolls by whole pixels only, as Safari does. Default false. */
  whole?: boolean;
  /** Whether less motion is asked for. */
  less?: boolean;
  /** The scale it is drawn at, by a transform of something round it. Default 1. */
  drawnAt?: number;
};

export type Scroller = {
  view: number;
  /** Every scroll written by a script since the last time it was asked. */
  written(): number[];
  /** What each frame painted: how far it was scrolled, and how far the end was below the view. */
  painted: { top: number; left: number }[];
  /** How far the end is below the view now. */
  left(): number;
  top(): number;
  /** One frame. */
  frame(count?: number): void;
  /** The person's own scroll, by `by` px: moved now, heard in the next frame. */
  scroll(by: number): void;
  /** Its end, where the browser says so. */
  scrollEnd(): void;
  /** How many observers are watching sizes, and how many what is in view. */
  watching(): number;
  looking(): number;
  stop(): void;
};

/** Before the part is drawn: the browser's sides of it. Then `use` gives it the scroller and the box inside. */
export function scrollerPage(options: ScrollerOptions): { use(scroller: HTMLElement, content: HTMLElement): Scroller; stop(): void } {
  const observers = new Map<object, { told: Told; seen: Map<Element, string> }>();
  const lookers = new Map<object, { told: Seen; seen: Map<Element, boolean | null> }>();
  const had = new Map<string, PropertyDescriptor | undefined>();
  const put = (name: string, value: unknown): void => {
    had.set(name, Object.getOwnPropertyDescriptor(dom, name));
    Object.defineProperty(dom, name, { configurable: true, writable: true, value });
  };
  put('ResizeObserver', class {
    constructor(told: Told) {
      observers.set(this, { told, seen: new Map() });
    }
    observe(element: Element): void {
      observers.get(this)?.seen.set(element, '');
    }
    unobserve(element: Element): void {
      observers.get(this)?.seen.delete(element);
    }
    disconnect(): void {
      observers.delete(this);
    }
  });
  put('IntersectionObserver', class {
    constructor(told: Seen) {
      lookers.set(this, { told, seen: new Map() });
    }
    observe(element: Element): void {
      lookers.get(this)?.seen.set(element, null);
    }
    unobserve(element: Element): void {
      lookers.get(this)?.seen.delete(element);
    }
    disconnect(): void {
      lookers.delete(this);
    }
  });
  put('CSS', { supports: (name: string) => name === 'overflow-anchor' && options.anchors !== false });
  put('matchMedia', (query: string) => ({ matches: query.includes('reduced-motion') && options.less === true, addEventListener() {}, removeEventListener() {} }));
  put('onscrollend', options.saysEnd ? null : undefined);
  const undo = (): void => {
    for (const [name, value] of had) {
      if (value) Object.defineProperty(dom, name, value);
      else delete (dom as unknown as Record<string, unknown>)[name];
    }
    had.clear();
    observers.clear();
    lookers.clear();
  };

  const use = (scroller: HTMLElement, content: HTMLElement): Scroller => {
    let top = 0;
    /** It has moved since that was last told: also when it is back where it was. */
    let moved = false;
    const to = (next: number): void => {
      if (next !== top) moved = true;
      top = next;
    };
    let writes: number[] = [];
    const painted: { top: number; left: number }[] = [];
    const kids = (): Element[] => Array.from(content.children);
    const tall = (): number => kids().reduce((sum, kid) => sum + options.heightOf(kid), 0);
    const max = (): number => Math.max(0, tall() - page.view);
    const clamp = (at: number): number => Math.min(max(), Math.max(0, at));
    /** Where things stood at the last layout: what the browser anchors by. */
    let stood = new Map<Element, number>();
    const places = (): Map<Element, number> => {
      const out = new Map<Element, number>();
      let y = 0;
      for (const kid of kids()) {
        out.set(kid, y);
        y += options.heightOf(kid);
      }
      return out;
    };
    const scale = options.drawnAt ?? 1;
    /** What stands `below` px under the view's top, `tall` px of the scroller's own, as it is seen in the window. With no
     *  view it is not drawn (something round it is folded away), and stands nowhere. */
    const rect = (below: number, tall: number): DOMRect => {
      const [y, height, width] = page.view ? [100 + below * scale, tall * scale, 300] : [0, 0, 0];
      return { left: 0, right: width, width, x: 0, y, top: y, height, bottom: y + height, toJSON() {} } as DOMRect;
    };
    const define = (element: Element, name: string, get: () => unknown, set?: (value: never) => void): void => {
      Object.defineProperty(element, name, { configurable: true, get, ...(set ? { set } : {}) });
    };
    define(scroller, 'scrollTop', () => top, (next: number) => {
      to(clamp(options.whole ? Math.round(next) : next));
      writes.push(top);
      // A scroll by a script: the browser anchors anew, by the page as it is now.
      stood = places();
    });
    define(scroller, 'scrollHeight', () => Math.max(page.view, tall()));
    define(scroller, 'clientHeight', () => page.view);
    define(scroller, 'offsetHeight', () => page.view);
    scroller.getBoundingClientRect = () => rect(0, page.view);
    content.getBoundingClientRect = () => rect(-top, tall());
    const proto = dom.Element.prototype as unknown as { getBoundingClientRect(this: Element): DOMRect };
    const before = proto.getBoundingClientRect;
    proto.getBoundingClientRect = function (this: Element) {
      if (this.parentElement !== content) return before.call(this);
      return rect((places().get(this) ?? 0) - top, options.heightOf(this));
    };

    const lay = (): void => {
      const now = places();
      if (options.anchors !== false && top > 0) {
        // The first thing that begins in view, as it was laid out last, stays where it is; where none does, the one that
        // the view's top crosses. (At the very top nothing is held.)
        const here = [...stood].filter(([kid]) => now.has(kid));
        const held = here.find(([, y]) => y >= top && y < top + page.view) ?? here.findLast(([, y]) => y < top);
        if (held) to(top + now.get(held[0])! - held[1]);
      }
      to(clamp(top));
      stood = now;
      for (const { told, seen } of [...observers.values()]) {
        const entries: ResizeObserverEntry[] = [];
        for (const [element, was] of seen) {
          const size = element === scroller ? `${page.view}` : element === content ? `${tall()}` : 'still';
          if (size === was) continue;
          seen.set(element, size);
          entries.push({ target: element } as ResizeObserverEntry);
        }
        if (entries.length) told(entries);
      }
    };

    /** Each is told at first, and then as it comes into view or leaves it. What only touches the view's edge is in it. */
    const look = (): void => {
      const box = rect(0, page.view);
      for (const { told, seen } of [...lookers.values()]) {
        const entries: IntersectionObserverEntry[] = [];
        for (const [element, was] of seen) {
          const at = element.getBoundingClientRect();
          const isIntersecting = page.view > 0 && element.isConnected && at.bottom >= box.top && at.top <= box.bottom;
          if (isIntersecting === was) continue;
          seen.set(element, isIntersecting);
          entries.push({ target: element, isIntersecting } as IntersectionObserverEntry);
        }
        if (entries.length) told(entries);
      }
    };

    const page: Scroller = {
      view: options.view,
      painted,
      written: () => {
        const all = writes;
        writes = [];
        return all;
      },
      left: () => max() - top,
      top: () => top,
      frame: (count = 1) => {
        for (let i = 0; i < count; i += 1) {
          if (moved) {
            moved = false;
            scroller.dispatchEvent(new dom.Event('scroll'));
          }
          runFrame();
          lay();
          painted.push({ top, left: max() - top });
          look();
        }
      },
      scroll: (by) => to(clamp(top + by)),
      scrollEnd: () => {
        scroller.dispatchEvent(new dom.Event('scrollend'));
      },
      watching: () => observers.size,
      looking: () => lookers.size,
      stop: () => {
        proto.getBoundingClientRect = before;
        undo();
      },
    };
    return page;
  };
  return { use, stop: undo };
}
