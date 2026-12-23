// The page under a modal surface holds still: which wheels are stopped and which scroll what is over it; which keys that
// scroll are left to what has the keyboard, and where the others go when nothing round it can take them.
import { dom, wheel } from './dom.test-helper.ts';
import { afterEach, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { holdScrollKey, holdWheel } from './hold-page.ts';

let list: HTMLElement;
let row: HTMLElement;
beforeEach(() => {
  list = dom.document.createElement('div');
  row = dom.document.createElement('a');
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

/** A key pressed on `target`, by the event a browser scrolls at: whether it was kept from the browser. */
function press(target: Element, name: string, boxes: (Element | null)[], more: { shiftKey?: boolean; metaKey?: boolean } = {}, type = name === ' ' ? 'keypress' : 'keydown'): boolean {
  const hold = (event: Event): void => {
    // Out here a browser says that it is on what holds the shadow root, which this DOM does not.
    const root = target.getRootNode();
    if ('host' in root) Object.defineProperty(event, 'target', { value: root.host });
    holdScrollKey(event as KeyboardEvent, boxes);
  };
  dom.document.addEventListener(type, hold);
  const event = new dom.KeyboardEvent(type, { bubbles: true, cancelable: true, composed: true, key: name, ...more });
  target.dispatchEvent(event);
  dom.document.removeEventListener(type, hold);
  return event.defaultPrevented;
}

/** A box of the surface's that scrolls: 200 px of 1000. */
function room(): HTMLElement {
  const box = dom.document.createElement('div');
  list.append(box);
  scrolls(box, 1000, 200);
  return box;
}

test('a key that scrolls is the browser’s where something round it takes it; else it scrolls the surface’s own box, and never the page', () => {
  row.setAttribute('href', '#');
  assert.equal(press(row, 'a', [list]), false);
  assert.equal(press(row, 'PageDown', [null, list]), true, 'nothing to scroll: kept from the page all the same');
  const box = room();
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
});

const ARROWS = ['ArrowDown', 'ArrowUp'];
const ALL = [' ', ...ARROWS, 'PageDown', 'PageUp', 'Home', 'End'];
/** What each does something else by than scroll, as it was seen in Chrome. */
const USED: readonly (readonly [string, readonly string[]])[] = [
  ...['<button></button>', '<summary></summary>', ...['button', 'checkbox', 'color', 'file', 'image', 'reset', 'submit'].map((type) => `<input type="${type}">`)].map((html) => [html, [' ']] as const),
  ['<input type="radio">', [' ', ...ARROWS]],
  ['<input type="range">', ALL.slice(1)],
  ...['<input>', '<input type="number">', '<input type="date">', '<textarea></textarea>', '<select></select>', '<div contenteditable></div>', '<audio controls></audio>', '<video controls></video>'].map((html) => [html, ALL] as const),
  // It cannot be looked into: there may be a field in it.
  ['<x-closed></x-closed>', ALL],
  ...['<a href="#"></a>', '<h2 tabindex="-1"></h2>', '<div contenteditable="false" tabindex="0"></div>', '<video tabindex="0"></video>'].map((html) => [html, []] as const),
];

test('what is pressed, ticked, stepped, played or typed in by a key that scrolls keeps it; where nobody uses it, it is held', () => {
  const box = room();
  for (const [html, used] of USED) {
    const spot = dom.document.createElement('div');
    spot.innerHTML = html;
    list.append(spot);
    const kept = ALL.filter((name) => {
      box.scrollTop = 400;
      const held = press(spot.firstElementChild!, name, [box]);
      assert.equal(box.scrollTop !== 400, held, `${html} ${name}: held, it scrolls the surface`);
      return !held;
    });
    assert.deepEqual(kept, used, html);
    spot.remove();
  }
  // Text typed with no field at all.
  const drawn = dom.document.createElement('div');
  list.append(drawn);
  assert.equal(press(drawn, ' ', [box]), true);
  Object.assign(drawn, { editContext: {} });
  assert.equal(press(drawn, ' ', [box]), false);
});

test('the page is held where it is its body that scrolls', () => {
  scrolls(dom.document.body, 4000, 700);
  assert.deepEqual([press(row, 'PageDown', []), press(row, ' ', [])], [true, true]);
  const stop = holdWheel(dom.document);
  assert.equal(wheel(row, { deltaY: 30 }).defaultPrevented, true);
  stop();
  dom.document.body.removeAttribute('style');
  for (const name of ['scrollHeight', 'clientHeight']) Reflect.deleteProperty(dom.document.body, name);
});

test('a press by Space goes from its keydown to its keyup, and a browser scrolls between them: it is held there alone', () => {
  const heading = dom.document.createElement('h2');
  list.append(heading);
  for (const type of ['keydown', 'keyup']) assert.equal(press(heading, ' ', [], {}, type), false, type);
  assert.equal(press(heading, ' ', []), true);
  assert.equal(press(heading, 'a', [], {}, 'keypress'), false, 'a letter');
});

test('Space on what has a role of its own scrolls nothing: the application makes a press of it', () => {
  const box = room();
  row.setAttribute('role', 'button');
  assert.equal(press(row, ' ', [box]), true);
  assert.equal(box.scrollTop, 0);
  assert.equal(press(row, 'PageDown', [box]), true);
  assert.equal(box.scrollTop, 175);
  // The surface itself has one too.
  box.setAttribute('role', 'dialog');
  assert.equal(press(box, ' ', [box, list]), false, 'the browser scrolls what has the focus');
  list.setAttribute('role', 'dialog');
  assert.equal(press(list, ' ', [box, list]), true);
  assert.equal(box.scrollTop, 350);
});

test('inside a shadow root too: a field keeps its keys, and what scrolls there takes them, and the wheel', () => {
  const part = dom.document.createElement('x-open');
  list.append(part);
  const root = part.attachShadow({ mode: 'open' });
  root.innerHTML = '<input><div><b></b></div>';
  const inner = root.querySelector('b')!;
  assert.deepEqual([press(root.querySelector('input')!, ' ', []), press(part, ' ', [])], [false, true], 'it can be looked into: with the focus on the part itself, nothing uses it');
  assert.equal(press(inner, 'ArrowDown', []), true);
  const stop = holdWheel(dom.document);
  assert.equal(wheel(inner, { deltaY: 30 }).defaultPrevented, true);
  scrolls(root.querySelector('div')!, 500, 200);
  assert.equal(press(inner, 'ArrowDown', []), false);
  assert.equal(wheel(inner, { deltaY: 30 }).defaultPrevented, false);
  stop();
});
