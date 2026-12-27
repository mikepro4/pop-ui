// For the hooks' tests only, named *.test-helper.ts so a published build leaves it out with the tests: a small DOM
// (happy-dom) put on the global object before React DOM is loaded, and helpers that send real pointer and key
// events. Import it first in a test file.
// A failed assert.equal on a DOM node, an event or a React element says one short line instead of printing them.
import './safe-assert.test-helper.ts';
import { beforeEach } from 'node:test';
import { Window as HappyWindow } from 'happy-dom';

const view = new HappyWindow({ url: 'http://localhost/', width: 1024, height: 768 });

const names = [
  'window',
  'document',
  'navigator',
  'Node',
  'Element',
  'HTMLElement',
  'HTMLInputElement',
  'Event',
  'UIEvent',
  'MouseEvent',
  'PointerEvent',
  'WheelEvent',
  'KeyboardEvent',
  'FocusEvent',
  'MutationObserver',
  'getComputedStyle',
  'requestAnimationFrame',
  'cancelAnimationFrame',
] as const;

const source = view as unknown as Record<string, unknown>;
for (const name of names) {
  const value = name === 'window' ? view : source[name];
  Object.defineProperty(globalThis, name, {
    configurable: true,
    writable: true,
    value: typeof value === 'function' && /^[a-z]/.test(name) ? (value as (...a: unknown[]) => unknown).bind(view) : value,
  });
}
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

export const dom = view as unknown as Window & typeof globalThis;

// The event loop turns once between two tests. Tests that wait for nothing run in one turn from the first to the last,
// and what they let go of (whole trees of elements) can be collected only after it: a file of forty then held 1.5 GB.
beforeEach(() => new Promise<void>((done) => void setImmediate(done)));

/** Waits one animation frame, as a browser would between two moves. */
export function frame(): Promise<void> {
  return new Promise((done) => dom.requestAnimationFrame(() => done()));
}

type Keys = { shiftKey?: boolean; altKey?: boolean; metaKey?: boolean; ctrlKey?: boolean };

/** A pointer event. `buttons` is 1 (the primary held) for a press and a move, 0 otherwise, as a browser sends them. */
export function pointer(target: Element | Window, type: string, x: number, more: Keys & { pointerId?: number; pointerType?: string; button?: number; buttons?: number; y?: number; isPrimary?: boolean } = {}): void {
  const held = type === 'pointerdown' || type === 'pointermove' ? 1 : 0;
  const { pointerId = 1, pointerType = 'mouse', button = 0, buttons = held, y = 10, ...keys } = more;
  const event = new dom.PointerEvent(type, { bubbles: true, cancelable: true, composed: true, pointerId, pointerType, button, buttons, clientX: x, clientY: y, isPrimary: pointerId === 1, ...keys });
  target.dispatchEvent(event);
}

// This DOM says that AltGraph is held whenever Alt is, which no browser does: a test that means AltGr says it of its event.
{
  const proto = dom.KeyboardEvent.prototype;
  const says = proto.getModifierState;
  proto.getModifierState = function (this: KeyboardEvent, name: string) {
    return name !== 'AltGraph' && says.call(this, name);
  };
}

// It hears a media query by the window's own `resize`, which no browser does either: a test that counts who listens on the
// window would count that.
{
  const proto = Object.getPrototypeOf(dom.matchMedia('all')) as MediaQueryList;
  for (const name of ['addEventListener', 'removeEventListener'] as const) {
    const [heard, plain] = [proto[name], dom[name]];
    proto[name] = function (this: MediaQueryList, ...args: Parameters<typeof heard>) {
      const counted = dom[name];
      dom[name] = plain;
      heard.apply(this, args);
      dom[name] = counted;
    };
  }
}

/** A key event. `code`, the key's place, is said where a sign is typed with ⇧ or the keyboard is not a US one. */
export function key(target: Element, type: 'keydown' | 'keyup', name: string, more: Keys & { repeat?: boolean; code?: string } = {}): void {
  const event = new dom.KeyboardEvent(type, { bubbles: true, cancelable: true, composed: true, key: name, ...more });
  target.dispatchEvent(event);
}

/**
 * Models a finger's implicit capture, which this DOM does not: a touch pointer is first held by the child it landed on,
 * so when `element` captures it, `child` loses it, and the child's lostpointercapture bubbles up with the same pointer
 * just after (a browser fires it with the next pointer event, never inside setPointerCapture). The element's capture
 * is kept as a set of pointer ids, so hasPointerCapture and releasePointerCapture answer for it.
 */
export function implicitCapture(element: HTMLElement, child: Element): void {
  const held = new Set<number>();
  element.setPointerCapture = (pointerId: number) => {
    held.add(pointerId);
    queueMicrotask(() => child.dispatchEvent(new dom.PointerEvent('lostpointercapture', { bubbles: true, pointerId, pointerType: 'touch' })));
  };
  element.hasPointerCapture = (pointerId: number) => held.has(pointerId);
  element.releasePointerCapture = (pointerId: number) => void held.delete(pointerId);
}

/** Makes an element report that it is drawn at `scale` of its own size (a panel zoomed out, a docs page's figure). */
export function drawAt(element: HTMLElement, scale: number, width = 200, height = 24): void {
  Object.defineProperty(element, 'offsetWidth', { configurable: true, value: width });
  Object.defineProperty(element, 'offsetHeight', { configurable: true, value: height });
  element.getBoundingClientRect = () =>
    ({ left: 0, top: 0, x: 0, y: 0, width: width * scale, height: height * scale, right: width * scale, bottom: height * scale, toJSON() {} }) as DOMRect;
}

/**
 * Counts the listeners added to and removed from the window from now on, by type, until `stop()`. `live()` is the
 * number still attached: 0 means nothing was left behind.
 */
export function watchWindowListeners(): { live(): number; stop(): void } {
  const counts = new Map<string, number>();
  const add = dom.addEventListener;
  const remove = dom.removeEventListener;
  dom.addEventListener = function (this: Window, ...args: Parameters<Window['addEventListener']>) {
    counts.set(args[0], (counts.get(args[0]) ?? 0) + 1);
    return add.apply(this, args);
  } as Window['addEventListener'];
  dom.removeEventListener = function (this: Window, ...args: Parameters<Window['removeEventListener']>) {
    counts.set(args[0], (counts.get(args[0]) ?? 0) - 1);
    return remove.apply(this, args);
  } as Window['removeEventListener'];
  return {
    live: () => [...counts.values()].reduce((sum, n) => sum + n, 0),
    stop: () => {
      dom.addEventListener = add;
      dom.removeEventListener = remove;
    },
  };
}

/** Listens for Esc on the window in the bubble phase, as an app's own shortcut would. */
export function hearEsc(): { count(): number; stop(): void } {
  let heard = 0;
  const listener = (event: KeyboardEvent) => {
    if (event.key === 'Escape') heard += 1;
  };
  dom.addEventListener('keydown', listener);
  return { count: () => heard, stop: () => dom.removeEventListener('keydown', listener) };
}

/** A wheel event: a trackpad's pinch is a wheel with ctrlKey in Chrome and Firefox; a sideways swipe has deltaX. */
export function wheel(target: Element, more: Keys & { deltaX?: number; deltaY?: number; deltaMode?: number; x?: number; y?: number } = {}): WheelEvent {
  const { deltaX = 0, deltaY = 0, deltaMode = 0, x = 10, y = 10, ...keys } = more;
  const event = new dom.WheelEvent('wheel', { bubbles: true, cancelable: true, composed: true, deltaX, deltaY, deltaMode, clientX: x, clientY: y, ...keys });
  // happy-dom's WheelEvent is not a MouseEvent, as a browser's is: the place and the keys are given to it here.
  const mouse = { clientX: x, clientY: y, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, ...keys };
  for (const [name, value] of Object.entries(mouse)) Object.defineProperty(event, name, { configurable: true, value });
  target.dispatchEvent(event);
  return event;
}

/** Safari's gesture event (gesturestart, gesturechange, gestureend), which no other browser has: a plain event with its fields. */
export function gesture(target: Element, type: 'gesturestart' | 'gesturechange' | 'gestureend', scale: number, x = 10, y = 10): Event {
  const event = new dom.Event(type, { bubbles: true, cancelable: true });
  Object.assign(event, { scale, rotation: 0, clientX: x, clientY: y });
  target.dispatchEvent(event);
  return event;
}

/** A context menu event, as a right click, ⇧ F10 or Android's long press sends it. */
export function contextMenu(target: Element, x = 10, y = 10): MouseEvent {
  const event = new dom.MouseEvent('contextmenu', { bubbles: true, cancelable: true, composed: true, button: 2, clientX: x, clientY: y });
  target.dispatchEvent(event);
  return event;
}

/**
 * Models what Chrome does with `hidden`, which this DOM does not: written on the element that has the focus, it takes the
 * focus away there and then, before anything that comes after it; and a hidden element takes no focus. Returns the way
 * back.
 */
export function hidingTakesFocus(): () => void {
  const element = dom.Element.prototype;
  const html = dom.HTMLElement.prototype;
  const { setAttribute } = element;
  const { focus } = html;
  element.setAttribute = function (this: Element, name: string, value: string) {
    setAttribute.call(this, name, value);
    if (name === 'hidden' && this.ownerDocument.activeElement === this) (this as HTMLElement).blur();
  };
  html.focus = function (this: HTMLElement, options?: FocusOptions) {
    if (!this.closest('[hidden]')) focus.call(this, options);
  };
  return () => {
    element.setAttribute = setAttribute;
    html.focus = focus;
  };
}

/**
 * A browser whose own language is Turkish: with no language named, a capital I is made an ı (and an İ an i). Chrome does
 * so for a text with a letter outside Latin-1 in it, and leaves the others to English; here it is every text, as the
 * standard has it. Returns the way back.
 */
export function turkishBrowser(): () => void {
  const { toLocaleLowerCase } = String.prototype;
  String.prototype.toLocaleLowerCase = function (this: string, locales?: string | string[]) {
    return toLocaleLowerCase.call(this, locales ?? 'tr');
  };
  return () => {
    String.prototype.toLocaleLowerCase = toLocaleLowerCase;
  };
}
