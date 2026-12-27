// For the parts' tests only (named *.test-helper.ts, so a published build leaves it out): mounts a React tree into
// the small DOM, gives elements a size and a place (the DOM draws nothing), and waits for real time to pass.
import { dom } from './dom.test-helper.ts';
import { act, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';

export type Mounted = {
  host: HTMLElement;
  render(node: ReactNode): void;
  unmount(): void;
  /** The first element in the whole document matching `selector` (floating parts live at the end of the body). */
  find<E extends Element = HTMLElement>(selector: string): E | null;
  all<E extends Element = HTMLElement>(selector: string): E[];
};

const live = new Set<Mounted>();

/** Unmounts whatever a test left mounted (a failed assertion skips its own unmount): for afterEach. */
export function cleanup(): void {
  for (const m of [...live]) m.unmount();
  dom.document.documentElement.removeAttribute('data-os');
}

export function mount(node: ReactNode, wrap?: (host: HTMLElement) => void): Mounted {
  const host = dom.document.createElement('div');
  wrap?.(host);
  dom.document.body.append(host);
  const root = createRoot(host);
  act(() => root.render(node));
  let mounted = true;
  const m: Mounted = {
    host,
    render: (next) => act(() => root.render(next)),
    unmount: () => {
      if (!mounted) return;
      mounted = false;
      live.delete(m);
      act(() => root.unmount());
      host.remove();
    },
    find: <E extends Element>(selector: string) => dom.document.querySelector<E>(selector) as E | null,
    all: <E extends Element>(selector: string) => Array.from(dom.document.querySelectorAll<E>(selector)) as E[],
  };
  live.add(m);
  return m;
}

/** Gives an element a rectangle in the window, and the same size as its own. */
export function placeAt(element: Element, box: { left: number; top: number; width: number; height: number }): void {
  const html = element as HTMLElement;
  Object.defineProperty(html, 'offsetWidth', { configurable: true, value: box.width });
  Object.defineProperty(html, 'offsetHeight', { configurable: true, value: box.height });
  html.getBoundingClientRect = () =>
    ({ ...box, x: box.left, y: box.top, right: box.left + box.width, bottom: box.top + box.height, toJSON() {} }) as DOMRect;
}

/** The window at another size, told as a browser tells it. */
export function sizeWindow(width: number, height: number): void {
  dom.innerWidth = width;
  dom.innerHeight = height;
  fire(dom, new dom.Event('resize'));
}

/** A touch screen given the desk's density (a tablet, a phone that asks for it), until the returned function is called:
 *  its browser has a bar and a keyboard that come and go by themselves. */
export function fingerScreen(): () => void {
  const had = Object.getOwnPropertyDescriptor(dom, 'matchMedia');
  const { innerWidth, innerHeight } = dom;
  Object.defineProperty(dom, 'matchMedia', { configurable: true, value: (query: string) => ({ matches: query === '(pointer: coarse)', addEventListener() {}, removeEventListener() {} }) });
  dom.document.documentElement.setAttribute('data-density', 'compact');
  return () => {
    if (had) Object.defineProperty(dom, 'matchMedia', had);
    else delete (dom as unknown as Record<string, unknown>)['matchMedia'];
    dom.document.documentElement.removeAttribute('data-density');
    sizeWindow(innerWidth, innerHeight);
  };
}

/**
 * Gives every element of a class a size when it is drawn (its laid-out size, which placement reads, and its rectangle
 * at the place it wrote itself), for floating parts.
 */
export function sizeAll(className: string, width: number, height: number): () => void {
  const proto = dom.HTMLElement.prototype as unknown as { getBoundingClientRect: () => DOMRect };
  const before = proto.getBoundingClientRect;
  proto.getBoundingClientRect = function (this: HTMLElement) {
    if (this.classList?.contains(className)) {
      // Where the part wrote itself, or the window's corner before it is placed.
      const left = parseFloat(this.style.left) || 0;
      const top = parseFloat(this.style.top) || 0;
      return { left, top, x: left, y: top, width, height, right: left + width, bottom: top + height, toJSON() {} } as DOMRect;
    }
    return before.call(this);
  };
  const undo: (() => void)[] = [];
  for (const [name, value] of [['offsetWidth', width], ['offsetHeight', height]] as const) {
    let owner: object | null = dom.HTMLElement.prototype;
    while (owner && !Object.getOwnPropertyDescriptor(owner, name)) owner = Object.getPrototypeOf(owner);
    const had = owner ? Object.getOwnPropertyDescriptor(owner, name) : undefined;
    Object.defineProperty(dom.HTMLElement.prototype, name, {
      configurable: true,
      get(this: HTMLElement) {
        if (this.classList?.contains(className)) return value;
        return had?.get ? had.get.call(this) : 0;
      },
    });
    undo.push(() => {
      if (owner === dom.HTMLElement.prototype && had) Object.defineProperty(dom.HTMLElement.prototype, name, had);
      else delete (dom.HTMLElement.prototype as unknown as Record<string, unknown>)[name];
    });
  }
  return () => {
    proto.getBoundingClientRect = before;
    for (const fn of undo) fn();
  };
}

/** What makes a browser lay the page out there and then. */
const LAID = ['offsetTop', 'offsetLeft', 'offsetWidth', 'offsetHeight', 'offsetParent', 'clientTop', 'clientLeft', 'clientWidth', 'clientHeight', 'scrollTop', 'scrollLeft', 'scrollWidth', 'scrollHeight'];

/** Writes down every reading of where things stand, as "offsetHeight of pu-layerrow", until it is stopped: each would
 *  have a browser lay the page out, in the middle of a drawing if that is when it is asked. `take`: those since it was
 *  taken last. */
export function readings(): { take(): string[]; stop(): void } {
  const told: string[] = [];
  const undo: (() => void)[] = [];
  const say = (name: string, el: unknown): void => void told.push(`${name} of ${(el as Element).classList?.[0] ?? (el as Element).localName ?? 'a text'}`);
  const wrap = (proto: object, name: string, by: (had: PropertyDescriptor) => PropertyDescriptor): void => {
    let owner: object | null = proto;
    while (owner && !Object.getOwnPropertyDescriptor(owner, name)) owner = Object.getPrototypeOf(owner);
    if (!owner) return;
    const had = Object.getOwnPropertyDescriptor(owner, name)!;
    Object.defineProperty(proto, name, { configurable: true, ...by(had) });
    undo.push(() => (owner === proto ? Object.defineProperty(proto, name, had) : void delete (proto as Record<string, unknown>)[name]));
  };
  for (const name of LAID)
    wrap(dom.HTMLElement.prototype, name, (had) => ({
      get(this: HTMLElement) {
        say(name, this);
        return had.get ? had.get.call(this) : had.value;
      },
      set(this: HTMLElement, value: unknown) {
        had.set?.call(this, value);
      },
    }));
  for (const proto of [dom.HTMLElement.prototype, dom.Range.prototype])
    wrap(proto, 'getBoundingClientRect', (had) => ({
      writable: true,
      value(this: Element) {
        say('getBoundingClientRect', this);
        return (had.value as () => DOMRect).call(this);
      },
    }));
  return {
    take: () => told.splice(0),
    stop: () => {
      for (const back of undo.splice(0).reverse()) back();
    },
  };
}

/** Counts the listeners added to and taken from the window and the document, to show none stay at rest. */
export function watchListeners(): { live(): number; stop(): void } {
  let live = 0;
  const targets = [dom, dom.document] as unknown as EventTarget[];
  const kept = targets.map((target) => ({ target, add: target.addEventListener, remove: target.removeEventListener }));
  for (const { target, add, remove } of kept) {
    target.addEventListener = function (this: EventTarget, ...args: Parameters<EventTarget['addEventListener']>) {
      live += 1;
      return add.apply(this, args);
    } as EventTarget['addEventListener'];
    target.removeEventListener = function (this: EventTarget, ...args: Parameters<EventTarget['removeEventListener']>) {
      live -= 1;
      return remove.apply(this, args);
    } as EventTarget['removeEventListener'];
  }
  return {
    live: () => live,
    stop: () => {
      for (const { target, add, remove } of kept) {
        target.addEventListener = add;
        target.removeEventListener = remove;
      }
    },
  };
}

/** Real time passing, inside act so React hears what the timers did. */
export async function wait(ms: number): Promise<void> {
  await act(async () => {
    await new Promise((done) => setTimeout(done, ms));
  });
}

/** Dispatches an event inside act. */
export function fire(target: Element | Document | Window, event: Event): void {
  act(() => {
    target.dispatchEvent(event);
  });
}

export function hover(element: Element, pointerType = 'mouse'): void {
  fire(element, new dom.PointerEvent('pointerover', { bubbles: true, pointerType, pointerId: 1 }));
}

/** The pointer moves onto it and there, as a hand's does. `hover` alone is all a browser says as something comes under a
 *  pointer that stays where it is. */
export function moveOnto(element: Element, pointerType = 'mouse'): void {
  hover(element, pointerType);
  fire(element, new dom.PointerEvent('pointermove', { bubbles: true, pointerType, pointerId: 1, movementX: 3 }));
}

export function leave(element: Element, pointerType = 'mouse'): void {
  fire(element, new dom.PointerEvent('pointerout', { bubbles: true, pointerType, pointerId: 1, relatedTarget: dom.document.body }));
}

export function press(element: Element, more: { pointerType?: string; clientX?: number; clientY?: number } = {}): void {
  const { pointerType = 'mouse', clientX = 0, clientY = 0 } = more;
  fire(element, new dom.PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerType, pointerId: 1, button: 0, buttons: 1, clientX, clientY }));
  fire(element, new dom.PointerEvent('pointerup', { bubbles: true, cancelable: true, pointerType, pointerId: 1, button: 0, buttons: 0, clientX, clientY }));
  fire(element, new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, clientX, clientY }));
}

export function typeKey(target: Element, key: string, more: { shiftKey?: boolean; altKey?: boolean; metaKey?: boolean } = {}): KeyboardEvent {
  const event = new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key, ...more });
  fire(target, event);
  return event;
}

export function rightClick(element: Element, x = 10, y = 10): MouseEvent {
  const event = new dom.MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: x, clientY: y });
  fire(element, event);
  return event;
}

/** Focus as the keyboard gives it (the ring and the tooltip follow). */
export function focusByKeys(element: HTMLElement): void {
  act(() => element.focus());
}

/** Renders a tree into a fresh element and gives it back with a query inside it and a way to unmount it. */
export function mountTree(tree: ReactNode) {
  const m = mount(tree);
  return {
    host: m.host,
    q: <E extends Element = HTMLElement>(selector: string) => m.host.querySelector(selector) as E,
    render: m.render,
    unmount: m.unmount,
  };
}
