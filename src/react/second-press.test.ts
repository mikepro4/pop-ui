// What stops the second press of a double press after the first has changed what is under it, and the repeats of a key
// that acted: which presses they stop, which they let by, and that neither stays longer than it should.
import { dom, key, pointer } from './dom.test-helper.ts';
import { attachedListeners } from './listeners.test-helper.ts';
import { afterEach, beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { guardHeldKey, guardSecondPress, IN_FLIGHT_MS, pressOnce, SECOND_MS } from './second-press.ts';

let under: HTMLButtonElement;
let heard: string[];
beforeEach(() => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  heard = [];
  under = dom.document.createElement('button');
  for (const type of ['pointerdown', 'click', 'dblclick', 'keydown']) under.addEventListener(type, () => heard.push(type));
  dom.document.body.append(under);
});
afterEach(() => {
  under.remove();
  mock.timers.tick(10_000);
  mock.timers.reset();
});

const click = (x: number, y: number, detail = 1, type = 'click') => new dom.MouseEvent(type, { bubbles: true, cancelable: true, detail, clientX: x, clientY: y });
/** A click somewhere on the page, and the guard after it. */
function first(x = 100, y = 100, ms?: number): MouseEvent {
  const event = click(x, y);
  dom.document.body.dispatchEvent(event);
  guardSecondPress(event, ms);
  return event;
}

test('the presses that follow quickly in the same place are stopped wherever they land; after a rest they are heard', () => {
  first();
  pointer(under, 'pointerdown', 104, { y: 97 });
  under.dispatchEvent(click(104, 97, 2));
  under.dispatchEvent(click(104, 97, 2, 'dblclick'));
  assert.deepEqual(heard, []);
  // A third as quick as the second belongs to the same burst: the rest is counted from the last.
  mock.timers.tick(SECOND_MS - 1);
  under.dispatchEvent(click(100, 100, 3));
  mock.timers.tick(SECOND_MS - 1);
  under.dispatchEvent(click(100, 100, 4));
  assert.deepEqual(heard, []);
  mock.timers.tick(SECOND_MS);
  under.dispatchEvent(click(100, 100));
  assert.deepEqual(heard, ['click']);
});

test('a part may count a shorter time, also from the last of a burst', () => {
  first(100, 100, IN_FLIGHT_MS);
  for (const detail of [2, 3]) {
    mock.timers.tick(IN_FLIGHT_MS - 1);
    under.dispatchEvent(click(100, 100, detail));
  }
  assert.deepEqual(heard, []);
  mock.timers.tick(IN_FLIGHT_MS);
  under.dispatchEvent(click(100, 100));
  assert.deepEqual(heard, ['click']);
});

test('a press elsewhere is a person’s own and takes it off; so is a click of the keyboard, or the other button', () => {
  first();
  under.dispatchEvent(click(100, 100, 0));
  assert.deepEqual(heard, ['click'], 'the keyboard’s, wherever a browser says it is');
  pointer(under, 'pointerdown', 100, { y: 100, button: 2 });
  assert.deepEqual(heard, ['click', 'pointerdown']);
  pointer(under, 'pointerdown', 140, { y: 100 });
  under.dispatchEvent(click(140, 100));
  under.dispatchEvent(click(100, 100, 2));
  assert.deepEqual(heard, ['click', 'pointerdown', 'pointerdown', 'click', 'click']);
});

test('a click by a script or by a key arms nothing', () => {
  const all = attachedListeners();
  guardSecondPress(click(0, 0, 0));
  guardSecondPress(click(0, 0, 1));
  assert.deepEqual(all.byType(), {});
  first();
  first();
  assert.equal(all.byType()['window click'], 1, 'one at a time');
  mock.timers.tick(SECOND_MS);
  assert.deepEqual(all.byType(), {});
  all.stop();
});

test('a key that acted: its repeats are stopped until it is let go, and another key is not', () => {
  const all = attachedListeners();
  const down = new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'Enter' });
  dom.document.body.dispatchEvent(down);
  guardHeldKey(down);
  key(under, 'keydown', 'Enter', { repeat: true });
  assert.deepEqual(heard, []);
  key(under, 'keydown', 'a');
  assert.deepEqual(heard, ['keydown']);
  key(under, 'keyup', 'Enter');
  assert.deepEqual(all.byType(), {});
  key(under, 'keydown', 'Enter', { repeat: true });
  assert.deepEqual(heard, ['keydown', 'keydown']);
  // Let go while another window had the keyboard: a press anew is one of its own.
  guardHeldKey(down);
  key(under, 'keydown', 'Enter');
  assert.equal(heard.length, 3);
  assert.deepEqual(all.byType(), {});
  guardHeldKey(down);
  dom.dispatchEvent(new dom.Event('blur'));
  assert.deepEqual(all.byType(), {});
  all.stop();
});

test('a key that acted at its keydown: what it types is stopped as well until it is let go, on request alone', () => {
  const all = attachedListeners();
  const down = new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'Enter' });
  dom.document.body.dispatchEvent(down);
  const types = (name: string): boolean => !under.dispatchEvent(new dom.KeyboardEvent('keypress', { bubbles: true, cancelable: true, key: name }));
  guardHeldKey(down);
  assert.equal(types('Enter'), false, 'a button that acts is pressed by it');
  key(under, 'keyup', 'Enter');
  guardHeldKey(down, true);
  assert.deepEqual([types('a'), types('Enter')], [false, true]);
  key(under, 'keydown', 'Enter');
  assert.equal(types('Enter'), false, 'a press anew');
  assert.deepEqual(all.byType(), {});
  all.stop();
});

test('↵ held on a button that acts presses it once', () => {
  const press = (repeat: boolean, name = 'Enter') => {
    const nativeEvent = new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: name, repeat });
    let prevented = false;
    under.dispatchEvent(nativeEvent);
    pressOnce({ key: name, repeat, nativeEvent, preventDefault: () => void (prevented = true) });
    return prevented;
  };
  assert.equal(press(true, 'a'), false);
  assert.equal(press(false), false);
  assert.equal(press(true), true);
  key(under, 'keyup', 'Enter');
});
