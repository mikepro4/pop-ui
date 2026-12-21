// The one guard of a finger's lift, rule by rule: the cancellable lift is cancelled and nothing stays armed; where it
// cannot be, the one click that follows is stopped (outside the surface that opened, or wherever it lands) and focus
// goes back; the guard comes off at that click, the next press, or the time limit after the lift; a hold's guard waits
// for its own pointer's lift however long it is held; and what armed it can take it off at any time.
import { dom } from './dom.test-helper.ts';
import { mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { guardLift } from './lift-guard.ts';
import { same } from './safe-assert.test-helper.ts';
import { attachedListeners } from './listeners.test-helper.ts';

function stage() {
  const page = dom.document.createElement('button');
  page.textContent = 'Under';
  const sheet = dom.document.createElement('div');
  sheet.className = 'pu-sheet';
  const title = dom.document.createElement('h2');
  title.className = 'pu-sheet__title';
  title.tabIndex = -1;
  sheet.append(title);
  const inside = dom.document.createElement('button');
  sheet.append(inside);
  dom.document.body.append(page, sheet);
  const heard: string[] = [];
  const hear = (event: Event) => heard.push((event.target as Element).className || (event.target as Element).tagName);
  dom.document.addEventListener('click', hear);
  return {
    page,
    sheet,
    title,
    inside,
    heard,
    done: () => {
      dom.document.removeEventListener('click', hear);
      page.remove();
      sheet.remove();
    },
  };
}

const lift = (cancelable: boolean) => {
  const event = new dom.Event('touchend', { bubbles: true, cancelable });
  dom.document.body.dispatchEvent(event);
  return event;
};
const click = (on: Element) => {
  const event = new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 });
  on.dispatchEvent(event);
  return event;
};
const up = (pointerId: number, type: 'pointerup' | 'pointercancel' = 'pointerup') =>
  dom.document.body.dispatchEvent(new dom.PointerEvent(type, { bubbles: true, pointerId, pointerType: 'touch' }));
const down = (on: Element, pointerId = 9) =>
  on.dispatchEvent(new dom.PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId, pointerType: 'touch', button: 0, buttons: 1 }));

test('a lift that can be cancelled is cancelled, and nothing is left armed', () => {
  const s = stage();
  const watch = attachedListeners();
  const guard = guardLift(dom, { inside: () => s.sheet });
  assert.equal(lift(true).defaultPrevented, true);
  assert.equal(guard.active(), false);
  click(s.page);
  assert.deepEqual(s.heard, ['BUTTON'], 'a later click is the page’s');
  assert.deepEqual(watch.byType(), {});
  watch.stop();
  s.done();
});

test('where the lift cannot be cancelled, the one click after it is stopped outside the sheet and focus goes back in; a click inside is let through', () => {
  const s = stage();
  guardLift(dom, { inside: () => s.sheet });
  lift(false);
  s.page.focus();
  const outside = click(s.page);
  assert.equal(outside.defaultPrevented, true, 'its default is prevented');
  assert.deepEqual(s.heard, [], 'it reaches nothing on the page');
  same(dom.document.activeElement, s.title, 'focus back in the sheet');
  // Only the one click: the next is the page's.
  click(s.page);
  assert.equal(s.heard.length, 1);
  s.done();
  const t = stage();
  const guard = guardLift(dom, { inside: () => t.sheet });
  lift(false);
  const inside = click(t.inside);
  assert.equal(inside.defaultPrevented, false);
  assert.equal(t.heard.length, 1, 'a click inside the sheet goes on');
  assert.equal(guard.active(), false, 'and the guard is off');
  t.done();
});

test('with no surface, the click is stopped wherever it lands, and the caller puts focus back', () => {
  const s = stage();
  let regained = 0;
  guardLift(dom, { held: true, regain: () => void (regained += 1) });
  lift(false);
  const inSheet = click(s.inside);
  assert.equal(inSheet.defaultPrevented, true, 'stopped inside the sheet too');
  assert.deepEqual(s.heard, []);
  assert.equal(regained, 1);
  click(s.inside);
  assert.equal(s.heard.length, 1, 'once only');
  s.done();
});

test('the next press takes the guard off: its click is the person’s own', () => {
  const s = stage();
  const watch = attachedListeners();
  const guard = guardLift(dom, { inside: () => s.sheet });
  lift(false);
  assert.deepEqual(watch.byType(), { 'window click': 1, 'window pointerdown': 1, 'window keydown': 1, 'window keyup': 1 }, 'waiting for the click, or a new press');
  down(s.page);
  assert.equal(guard.active(), false);
  assert.deepEqual(watch.byType(), {});
  assert.equal(click(s.page).defaultPrevented, false);
  assert.deepEqual(s.heard, ['BUTTON']);
  watch.stop();
  s.done();
});

test('nothing stays armed: a tap’s guard waits a second for its lift, and a second after the lift for its click', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const s = stage();
    const watch = attachedListeners();
    guardLift(dom, { inside: () => s.sheet });
    assert.deepEqual(watch.byType(), { 'window touchend': 1 });
    mock.timers.tick(999);
    assert.deepEqual(watch.byType(), { 'window touchend': 1 }, 'still armed just before the second');
    mock.timers.tick(1);
    assert.deepEqual(watch.byType(), {}, 'off after a second');
    lift(false);
    click(s.page);
    assert.equal(s.heard.length, 1, 'a late lift arms nothing');
    // A lift that came but no click: off a second after it.
    guardLift(dom, { inside: () => s.sheet });
    mock.timers.tick(500);
    lift(false);
    mock.timers.tick(999);
    assert.deepEqual(watch.byType(), { 'window click': 1, 'window pointerdown': 1, 'window keydown': 1, 'window keyup': 1 }, 'the second runs from the lift');
    mock.timers.tick(1);
    assert.deepEqual(watch.byType(), {});
    watch.stop();
    s.done();
  } finally {
    mock.timers.reset();
  }
});

test('a hold’s guard waits for its own pointer’s lift however long it is held, then for its click within the limit', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const s = stage();
    const watch = attachedListeners();
    const guard = guardLift(dom, { held: 7, ms: 80 });
    mock.timers.tick(5000);
    assert.equal(guard.active(), true, 'still held: still armed');
    assert.deepEqual(watch.byType(), { 'window touchend': 1, 'window pointerup': 1, 'window pointercancel': 1 });
    up(8);
    assert.equal(watch.byType()['window click'], undefined, 'another pointer’s lift is not this one');
    up(7);
    assert.deepEqual(watch.byType(), { 'window touchend': 1, 'window click': 1, 'window pointerdown': 1, 'window keydown': 1, 'window keyup': 1 }, 'lifted: the click is awaited, and the touchend may still be cancelled');
    mock.timers.tick(79);
    assert.equal(click(s.page).defaultPrevented, true, 'the lift’s click is stopped');
    assert.deepEqual(s.heard, []);
    assert.equal(guard.active(), false);
    // No click: off 80 ms after the lift.
    const again = guardLift(dom, { held: 7, ms: 80 });
    up(7, 'pointercancel');
    mock.timers.tick(80);
    assert.equal(again.active(), false);
    assert.equal(click(s.page).defaultPrevented, false);
    // The pointer's lift, then its touchend that can be cancelled: cancelled, and off.
    const third = guardLift(dom, { held: 7, ms: 80 });
    up(7);
    assert.equal(lift(true).defaultPrevented, true);
    assert.equal(third.active(), false);
    assert.deepEqual(watch.byType(), {});
    watch.stop();
    s.done();
  } finally {
    mock.timers.reset();
  }
});

test('a hold whose pointer is unknown waits for the touchend however long it is held', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const s = stage();
    const guard = guardLift(dom, { held: true });
    mock.timers.tick(5000);
    assert.equal(guard.active(), true);
    lift(false);
    mock.timers.tick(999);
    assert.equal(click(s.page).defaultPrevented, true);
    s.done();
  } finally {
    mock.timers.reset();
  }
});

test('off() takes it off at once, and again is nothing', () => {
  const s = stage();
  const watch = attachedListeners();
  const guard = guardLift(dom, { held: 3 });
  guard.off();
  guard.off();
  assert.equal(guard.active(), false);
  assert.deepEqual(watch.byType(), {});
  up(3);
  lift(false);
  assert.equal(click(s.page).defaultPrevented, false);
  watch.stop();
  s.done();
});

test('a click made by the keyboard (↵ or Space on a button) is never stopped, and the guard stays for the lift’s own click', async () => {
  const { swallowNextClick } = await import('./hold.ts');
  // As a browser sends it: ↵ goes down (Space comes up), and in that same task the click, with no pointer type and no
  // count.
  const keyboardClick = (on: Element, key: 'Enter' | ' ' = 'Enter') => {
    on.dispatchEvent(new dom.KeyboardEvent(key === 'Enter' ? 'keydown' : 'keyup', { bubbles: true, cancelable: true, key }));
    const event = new dom.PointerEvent('click', { bubbles: true, cancelable: true, pointerType: '', detail: 0 });
    on.dispatchEvent(event);
    return event;
  };
  const noCount = (on: Element) => {
    const event = new dom.PointerEvent('click', { bubbles: true, cancelable: true, pointerType: '', detail: 0 });
    on.dispatchEvent(event);
    return event;
  };
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const s = stage();
    // A long press lifted 10 ms ago: ↵ on a focused button within its 80 ms, then Space.
    const guard = swallowNextClick(dom as unknown as Window, 4);
    up(4);
    mock.timers.tick(10);
    assert.equal(keyboardClick(s.page).defaultPrevented, false, 'the keyboard’s click goes on');
    mock.timers.tick(1);
    assert.equal(keyboardClick(s.page, ' ').defaultPrevented, false, 'Space’s too');
    assert.deepEqual(s.heard, ['BUTTON', 'BUTTON']);
    assert.equal(guard.active(), true, 'still waiting for the lift’s click');
    // The key's task is over: a click with no count and no key before it (a script's) is taken as the lift's.
    mock.timers.tick(1);
    assert.equal(noCount(s.page).defaultPrevented, true);
    assert.deepEqual(s.heard, ['BUTTON', 'BUTTON']);
    // A tap's guard with a sheet: the keyboard's click outside it goes on; the click made up after the touch does not.
    guardLift(dom, { inside: () => s.sheet });
    lift(false);
    assert.equal(keyboardClick(s.page).defaultPrevented, false);
    assert.equal(s.heard.length, 3);
    const made = new dom.PointerEvent('click', { bubbles: true, cancelable: true, pointerType: 'touch', detail: 1 });
    s.page.dispatchEvent(made);
    assert.equal(made.defaultPrevented, true, 'the click made after the touch is stopped, though a key went down just before');
    // Nor is a key's click let through when it counts or names a pointer.
    guardLift(dom, { held: true });
    lift(false);
    s.page.dispatchEvent(new dom.KeyboardEvent('keydown', { bubbles: true, key: 'Enter' }));
    const counted = new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 });
    s.page.dispatchEvent(counted);
    assert.equal(counted.defaultPrevented, true);
    // Nor one that names a pointer, though it has no count.
    guardLift(dom, { held: true });
    lift(false);
    s.page.dispatchEvent(new dom.KeyboardEvent('keydown', { bubbles: true, key: 'Enter' }));
    const named = new dom.PointerEvent('click', { bubbles: true, cancelable: true, pointerType: 'touch', detail: 0 });
    s.page.dispatchEvent(named);
    assert.equal(named.defaultPrevented, true);
    // Another key is not ↵ or Space.
    guardLift(dom, { held: true });
    lift(false);
    mock.timers.tick(1);
    s.page.dispatchEvent(new dom.KeyboardEvent('keydown', { bubbles: true, key: 'a' }));
    assert.equal(noCount(s.page).defaultPrevented, true);
    s.done();
  } finally {
    mock.timers.reset();
  }
});
