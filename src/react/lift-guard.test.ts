// The one guard of a finger's lift, rule by rule: the cancellable lift is cancelled and nothing stays armed; where it
// cannot be, the one click that follows is stopped (outside the surface that opened, or wherever it lands) and focus
// goes back; the guard comes off at that click, the next press, or the time limit after the lift; a hold's guard waits
// for its own pointer's lift however long it is held; one that asks whether to hold them asks at the lift, at the
// mousedown a browser makes up after it and at the click; and what armed it can take it off at any time.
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
const click = (on: Element, type: 'mousedown' | 'click' = 'click') => {
  const event = new dom.MouseEvent(type, { bubbles: true, cancelable: true, detail: 1 });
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
  assert.deepEqual(watch.byType(), { 'window click': 1, 'window pointerdown': 1 }, 'waiting for the click, or a new press');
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
    assert.deepEqual(watch.byType(), { 'window click': 1, 'window pointerdown': 1 }, 'the second runs from the lift');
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
    assert.deepEqual(watch.byType(), { 'window touchend': 1, 'window pointerup': 1, 'window pointercancel': 1, 'window pointerdown': 1 });
    up(8);
    assert.equal(watch.byType()['window click'], undefined, 'another pointer’s lift is not this one');
    up(7);
    assert.deepEqual(watch.byType(), { 'window touchend': 1, 'window click': 1, 'window pointerdown': 1 }, 'lifted: the click is awaited, and the touchend may still be cancelled');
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

test('a hold’s guard told that the hold was answered stops what the phone says of it too, as long as it is on; a mouse’s right click goes on', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  const s = stage();
  const watch = attachedListeners();
  const heard: string[] = [];
  const hear = (event: Event): void => void heard.push((event as PointerEvent).pointerType);
  s.page.addEventListener('contextmenu', hear);
  const say = (pointerType: string): boolean => {
    const event = new dom.PointerEvent('contextmenu', { bubbles: true, cancelable: true, pointerType });
    s.page.dispatchEvent(event);
    return event.defaultPrevented;
  };
  try {
    guardLift(dom, { held: 7, ms: 80, hold: true });
    assert.deepEqual([say('touch'), say(''), say('mouse'), heard.splice(0)], [true, true, false, ['mouse']]);
    up(7);
    mock.timers.tick(79);
    assert.deepEqual([say('touch'), heard], [true, []], 'said as the finger lifts');
    mock.timers.tick(1);
    assert.deepEqual([say('touch'), heard.splice(0)], [false, ['touch']]);
    guardLift(dom, { held: 7, ms: 80 }).off();
    s.page.removeEventListener('contextmenu', hear);
    assert.deepEqual(watch.byType(), {});
  } finally {
    watch.stop();
    s.done();
    mock.timers.reset();
  }
});

test('a pointer that goes down again was never heard to lift: the guard comes off, and its click is its own; another finger’s press meanwhile is not that', () => {
  const s = stage();
  const watch = attachedListeners();
  const guard = guardLift(dom, { held: 7, ms: 80 });
  down(s.page, 8);
  assert.equal(guard.active(), true, 'a second finger');
  down(s.page, 7);
  assert.equal(guard.active(), false);
  up(7);
  assert.equal(click(s.page).defaultPrevented, false);
  assert.deepEqual([s.heard.length, watch.byType()], [1, {}]);
  watch.stop();
  s.done();
});

test('asked as the finger lifts, and again as its mousedown and its click come, whether to hold them: a no lets that one go on, and what the press does may be done only between them', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const s = stage();
    const watch = attachedListeners();
    // By a finger, whose lift can be stopped, and by a mouse, which has none that can.
    for (const finger of [true, false])
      for (const [atLift, atClick] of [[false, false], [false, true], [true, true]] as const) {
        const where = `${finger ? 'a finger' : 'a mouse'}: ${atLift} at the lift, ${atClick} at the click`;
        let hold = atLift;
        const guard = guardLift(dom, { held: 7, ms: 80, when: () => hold });
        up(7);
        if (finger) assert.equal(lift(true).defaultPrevented, atLift, where);
        // A lift that was stopped makes no click: one that comes then is another's.
        const stopped = finger && atLift;
        assert.equal(guard.active(), !stopped, where);
        // The mousedown gives focus: held to the same, with the click still to come.
        assert.equal(click(s.page, 'mousedown').defaultPrevented, atLift && !stopped, where);
        assert.equal(guard.active(), !stopped, where);
        hold = atClick;
        assert.equal(click(s.page).defaultPrevented, atClick && !stopped, where);
        assert.deepEqual([guard.active(), watch.byType()], [false, {}], `${where}: off`);
      }
    // A no at the lift, and no click after it: off at the time limit.
    const guard = guardLift(dom, { held: 7, ms: 80, when: () => false });
    assert.equal(lift(true).defaultPrevented, false);
    mock.timers.tick(79);
    assert.equal(guard.active(), true);
    mock.timers.tick(1);
    assert.deepEqual([guard.active(), watch.byType()], [false, {}]);
    watch.stop();
    s.done();
  } finally {
    mock.timers.reset();
  }
});

test('asked at the mousedown a browser makes up between the lift and its click too: held, it reaches nothing and gives no focus; let go on, the click is asked for still. With nothing to ask, it goes on', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const s = stage();
    const watch = attachedListeners();
    let heard = 0;
    const hear = () => (heard += 1);
    s.page.addEventListener('mousedown', hear);
    const down = () => !s.page.dispatchEvent(new dom.MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    let hold = false;
    const guard = guardLift(dom, { held: 7, ms: 80, when: () => hold });
    up(7);
    assert.equal(down(), false, 'not done yet: it goes on');
    hold = true;
    assert.equal(down(), true);
    assert.deepEqual([heard, guard.active()], [1, true]);
    assert.equal(click(s.page).defaultPrevented, true, 'and so does its click');
    assert.deepEqual([guard.active(), watch.byType(), s.heard], [false, {}, []]);
    guardLift(dom, { held: 7, ms: 80 });
    up(7);
    assert.equal(down(), false, 'a hold’s guard stops the click alone');
    assert.equal(click(s.page).defaultPrevented, true);
    s.page.removeEventListener('mousedown', hear);
    watch.stop();
    s.done();
  } finally {
    mock.timers.reset();
  }
});

test('what was pressed may have left the page by the lift, and its touchend comes to it alone: it is cancelled there, once, and nothing is left on it', () => {
  const s = stage();
  const watch = attachedListeners();
  const end = (on: Element) => !on.dispatchEvent(new dom.Event('touchend', { bubbles: true, cancelable: true }));
  for (const gone of [true, false]) {
    let asked = 0;
    const guard = guardLift(dom, { held: 7, on: s.page, when: () => (asked += 1) > 0 });
    if (gone) s.page.remove();
    assert.equal(end(s.page), true, gone ? 'gone' : 'in the page');
    assert.deepEqual([guard.active(), asked, watch.byType()], [false, 1, {}]);
    assert.equal(end(s.page), false, 'a later touch there is its own');
    dom.document.body.append(s.page);
  }
  watch.stop();
  s.done();
});

test('another finger lifted meanwhile is not the lift, where what this one pressed is known: its touchend goes on, and the guard waits for its own', () => {
  const s = stage();
  const watch = attachedListeners();
  const end = (on: Element) => on.dispatchEvent(new dom.Event('touchend', { bubbles: true, cancelable: true }));
  const words = s.page.appendChild(dom.document.createElement('span'));
  const guard = guardLift(dom, { held: 7, on: s.page });
  up(8);
  assert.equal(end(s.inside), true, 'another finger’s');
  assert.equal(guard.active(), true);
  up(7);
  assert.equal(end(words), false, 'its own, on something in it');
  assert.deepEqual([guard.active(), watch.byType()], [false, {}]);
  watch.stop();
  s.done();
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

test('only a pointer’s click is stopped: one with no pointer type and no count (the keyboard’s, assistive technology’s, a script’s) goes on, and the guard stays for the lift’s own', async () => {
  const { swallowNextClick } = await import('./hold.ts');
  // As a browser sends a click no pointer made: a pointer event with no pointer type and no count.
  const unpointed = (on: Element) => {
    const event = new dom.PointerEvent('click', { bubbles: true, cancelable: true, pointerType: '', detail: 0 });
    on.dispatchEvent(event);
    return event;
  };
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const s = stage();
    // A long press lifted 10 ms ago: ↵ on a focused button within its 80 ms, a screen reader's activation, a script.
    const guard = swallowNextClick(dom as unknown as Window, 4);
    up(4);
    mock.timers.tick(10);
    s.page.dispatchEvent(new dom.KeyboardEvent('keydown', { bubbles: true, key: 'Enter' }));
    assert.equal(unpointed(s.page).defaultPrevented, false, 'the keyboard’s click goes on');
    assert.equal(unpointed(s.page).defaultPrevented, false, 'and one with no key before it');
    const plain = new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail: 0 });
    s.page.dispatchEvent(plain);
    assert.equal(plain.defaultPrevented, false, 'a plain mouse event with no count');
    assert.deepEqual(s.heard, ['BUTTON', 'BUTTON', 'BUTTON']);
    assert.equal(guard.active(), true, 'still waiting for the lift’s click');
    const made = new dom.PointerEvent('click', { bubbles: true, cancelable: true, pointerType: 'touch', detail: 1 });
    s.page.dispatchEvent(made);
    assert.equal(made.defaultPrevented, true, 'the click made after the touch is stopped');
    assert.equal(guard.active(), false);
    // A tap's guard with a sheet: the same.
    guardLift(dom, { inside: () => s.sheet });
    lift(false);
    assert.equal(unpointed(s.page).defaultPrevented, false);
    assert.equal(s.heard.length, 4);
    // A pointer type alone, or a count alone, is a pointer's.
    guardLift(dom, { held: true });
    lift(false);
    const named = new dom.PointerEvent('click', { bubbles: true, cancelable: true, pointerType: 'touch', detail: 0 });
    s.page.dispatchEvent(named);
    assert.equal(named.defaultPrevented, true, 'it names its pointer');
    guardLift(dom, { held: true });
    lift(false);
    const counted = new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 });
    s.page.dispatchEvent(counted);
    assert.equal(counted.defaultPrevented, true, 'it counts 1');
    s.done();
  } finally {
    mock.timers.reset();
  }
});
