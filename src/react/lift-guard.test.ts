// The guard of a finger's lift after a tap opened a sheet: the cancellable lift is cancelled; where it cannot be, the
// one click that follows is stopped outside the sheet (and let through inside it) and focus goes back in; nothing stays
// armed after a second; and the row that armed it takes it off when it goes.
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
  const event = new dom.MouseEvent('click', { bubbles: true, cancelable: true });
  on.dispatchEvent(event);
  return event;
};

test('a lift that can be cancelled is cancelled, and nothing is left armed', () => {
  const s = stage();
  const watch = attachedListeners();
  guardLift(dom, () => s.sheet);
  assert.equal(lift(true).defaultPrevented, true);
  click(s.page);
  assert.deepEqual(s.heard, ['BUTTON'], 'a later click is the page’s');
  assert.deepEqual(watch.byType(), {});
  watch.stop();
  s.done();
});

test('where the lift cannot be cancelled, the one click after it is stopped outside the sheet and focus goes back in; a click inside is let through', () => {
  const s = stage();
  guardLift(dom, () => s.sheet);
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
  guardLift(dom, () => t.sheet);
  lift(false);
  const inside = click(t.inside);
  assert.equal(inside.defaultPrevented, false);
  assert.equal(t.heard.length, 1, 'a click inside the sheet goes on');
  t.done();
});

test('nothing stays armed: with no lift or no click within a second the guard takes itself off', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const s = stage();
    const watch = attachedListeners();
    guardLift(dom, () => s.sheet);
    assert.deepEqual(watch.byType(), { 'window touchend': 1 });
    mock.timers.tick(999);
    assert.deepEqual(watch.byType(), { 'window touchend': 1 }, 'still armed just before the second');
    mock.timers.tick(1);
    assert.deepEqual(watch.byType(), {}, 'off after a second');
    lift(false);
    click(s.page);
    assert.equal(s.heard.length, 1, 'a late lift arms nothing');
    // A lift that came but no click: off after the same second.
    guardLift(dom, () => s.sheet);
    lift(false);
    assert.deepEqual(watch.byType(), { 'window click': 1 });
    mock.timers.tick(1000);
    assert.deepEqual(watch.byType(), {});
    watch.stop();
    s.done();
  } finally {
    mock.timers.reset();
  }
});
