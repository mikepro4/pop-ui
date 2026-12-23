// The page under a modal surface holds still: which wheels are stopped and which scroll what is over it, and where a
// key that scrolls goes when nothing round what has the keyboard can take it.
import { dom, wheel } from './dom.test-helper.ts';
import { afterEach, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { holdScrollKey, holdWheel } from './hold-page.ts';

let list: HTMLElement;
let row: HTMLElement;
beforeEach(() => {
  list = dom.document.createElement('div');
  row = dom.document.createElement('button');
  list.append(row);
  dom.document.body.append(list);
});
afterEach(() => list.remove());

/** Makes `el` a box that scrolls: `shown` px of `all`. */
function scrolls(el: HTMLElement, all: number, shown: number, axis: 'y' | 'x' = 'y'): void {
  el.style.setProperty(axis === 'y' ? 'overflow-y' : 'overflow-x', 'auto');
  Object.defineProperty(el, axis === 'y' ? 'scrollHeight' : 'scrollWidth', { configurable: true, value: all });
  Object.defineProperty(el, axis === 'y' ? 'clientHeight' : 'clientWidth', { configurable: true, value: shown });
}

test('a wheel scrolls what is over the page to its ends and never the page; a pinch, and a swipe a strip takes, are left', () => {
  const stop = holdWheel(dom.document);
  const stopped = (more: Parameters<typeof wheel>[1]) => wheel(row, more).defaultPrevented;
  assert.equal(stopped({ deltaY: 30 }), true, 'nothing there scrolls');
  assert.equal(stopped({ deltaY: 30, ctrlKey: true }), false, 'the browser’s own zoom');
  scrolls(list, 500, 200);
  assert.equal(stopped({ deltaY: 30 }), false);
  assert.equal(stopped({ deltaY: -30 }), true, 'at its top');
  list.scrollTop = 300;
  assert.equal(stopped({ deltaY: 30 }), true, 'at its foot');
  assert.equal(stopped({ deltaY: -30 }), false);
  assert.equal(stopped({ deltaX: 30 }), true);
  scrolls(list, 500, 200, 'x');
  assert.equal(stopped({ deltaX: 30 }), false);
  stop();
  assert.equal(wheel(row, { deltaY: 400 }).defaultPrevented, false, 'the page’s again');
});

/** A key pressed on `target`: whether it was kept from the page. */
function press(target: Element, name: string, boxes: (Element | null)[], more: { shiftKey?: boolean; metaKey?: boolean } = {}): boolean {
  const event = new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: name, ...more });
  target.dispatchEvent(event);
  holdScrollKey(event as unknown as Parameters<typeof holdScrollKey>[0], boxes);
  return event.defaultPrevented;
}

test('a key that scrolls is the browser’s where something round it takes it; else it scrolls the surface’s own box, and never the page', () => {
  assert.equal(press(row, 'a', [list]), false);
  assert.equal(press(row, 'PageDown', [null, list]), true, 'nothing to scroll: kept from the page all the same');
  const box = dom.document.createElement('div');
  dom.document.body.append(box);
  scrolls(box, 1000, 200);
  const at = (name: string, more = {}) => (press(row, name, [list, box], more), box.scrollTop);
  assert.equal(at('ArrowDown'), 40);
  assert.equal(at('ArrowUp'), 0);
  assert.equal(at('PageDown'), 175);
  assert.equal(at(' '), 350);
  assert.equal(at(' ', { shiftKey: true }), 175);
  assert.equal(at('PageUp'), 0);
  assert.equal(at('End') >= 800, true);
  box.scrollTop = 0;
  assert.equal(at('ArrowDown', { metaKey: true }) >= 800, true, '⌘ ↓ is its end');
  box.scrollTop = 0;
  scrolls(list, 500, 200);
  assert.equal(press(row, 'ArrowDown', [box]), false, 'what it stands in scrolls');
  assert.equal(box.scrollTop, 0);
  const field = dom.document.createElement('input');
  list.replaceChildren(field);
  assert.equal(press(field, 'Home', [box]), false, 'a field uses these itself');
  box.remove();
});
