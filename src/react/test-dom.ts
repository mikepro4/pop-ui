// For the hooks' tests only: a small DOM (happy-dom) put on the global object before React DOM is loaded, and
// helpers that send real pointer and key events. Import it first in a test file.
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

/** Waits one animation frame, as a browser would between two moves. */
export function frame(): Promise<void> {
  return new Promise((done) => dom.requestAnimationFrame(() => done()));
}

type Keys = { shiftKey?: boolean; altKey?: boolean; metaKey?: boolean; ctrlKey?: boolean };

export function pointer(target: Element | Window, type: string, x: number, more: Keys & { pointerId?: number; pointerType?: string; button?: number; y?: number } = {}): void {
  const { pointerId = 1, pointerType = 'mouse', button = 0, y = 10, ...keys } = more;
  const event = new dom.PointerEvent(type, { bubbles: true, cancelable: true, composed: true, pointerId, pointerType, button, clientX: x, clientY: y, isPrimary: pointerId === 1, ...keys });
  target.dispatchEvent(event);
}

export function key(target: Element, type: 'keydown' | 'keyup', name: string, more: Keys & { repeat?: boolean } = {}): void {
  const event = new dom.KeyboardEvent(type, { bubbles: true, cancelable: true, composed: true, key: name, ...more });
  target.dispatchEvent(event);
}

/** Makes an element report that it is drawn at `scale` of its own size (a panel zoomed out, a docs page's figure). */
export function drawAt(element: HTMLElement, scale: number, width = 200, height = 24): void {
  Object.defineProperty(element, 'offsetWidth', { configurable: true, value: width });
  Object.defineProperty(element, 'offsetHeight', { configurable: true, value: height });
  element.getBoundingClientRect = () =>
    ({ left: 0, top: 0, x: 0, y: 0, width: width * scale, height: height * scale, right: width * scale, bottom: height * scale, toJSON() {} }) as DOMRect;
}
