// What stands at the foot of a page stands above a phone's keyboard: by as much as it needs, for as long as it needs it,
// and not at all where the page has made room, or where more room does not lift it. It is told how much is seen. A page
// zoomed in with two fingers has no keyboard for it.
import { dom } from './dom.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useRef, type ReactNode } from 'react';
import { unseen, useAboveKeyboard } from './above-keyboard.ts';
import { cleanup, mountTree, watchListeners } from './render.test-helper.ts';

const PAGE = 800;
/** A phone of 800 px whose keyboard covers `kb` of it. */
let kb = 0;
/** Zoomed in by so much with two fingers. */
let scale = 1;
const seen = new dom.EventTarget() as EventTarget & { height: number; offsetTop: number };
Object.defineProperty(seen, 'height', { get: () => (PAGE - kb) / scale });
Object.defineProperty(seen, 'scale', { get: () => scale });
Object.defineProperty(seen, 'offsetTop', { value: 0 });
Object.defineProperty(dom, 'visualViewport', { configurable: true, value: seen });
Object.defineProperty(dom, 'innerHeight', { configurable: true, value: PAGE });
const keyboard = (px: number): void => {
  kb = px;
  act(() => void seen.dispatchEvent(new dom.Event('resize')));
};

const zoom = (by: number): void => {
  scale = by;
  keyboard(kb);
};

afterEach(() => {
  cleanup();
  scale = 1;
  keyboard(0);
});

/** `foot`: where the part's foot stands, given the room added under it. */
function setup(foot: (room: number) => number, active = true) {
  let told = 0;
  function Column({ on }: { on: boolean }): ReactNode {
    const root = useRef<HTMLDivElement | null>(null);
    const part = useRef<HTMLDivElement | null>(null);
    told = useAboveKeyboard(root, part, on);
    return h('div', { ref: root, id: 'root' }, h('div', { ref: part, id: 'part' }));
  }
  const t = mountTree(h('div'));
  const room = (): number => parseFloat(t.q('#root')?.style.getPropertyValue('--pu-above-keyboard') || '0');
  const { getBoundingClientRect } = dom.HTMLElement.prototype;
  dom.HTMLElement.prototype.getBoundingClientRect = function (this: HTMLElement) {
    return this.id === 'part' ? ({ bottom: foot(room()) } as DOMRect) : getBoundingClientRect.call(this);
  };
  t.render(h(Column, { on: active }));
  /** How much is seen, as the part is told and as its stylesheet is. */
  const sees = (): [number, string] => [told, t.q('#root')!.style.getPropertyValue('--pu-above-keyboard-seen')];
  return { room, sees, on: (on: boolean) => t.render(h(Column, { on })), end: () => void (dom.HTMLElement.prototype.getBoundingClientRect = getBoundingClientRect) };
}

test('at the foot of a column it is lifted to 8 px above the keyboard, follows it, and comes down with it', () => {
  const c = setup((room) => PAGE - 8 - room);
  try {
    assert.deepEqual([c.room(), c.sees()], [0, [0, '']]);
    keyboard(300);
    assert.deepEqual([c.room(), c.sees()], [300, [500, '500px']]);
    keyboard(340);
    assert.deepEqual([c.room(), c.sees()], [340, [460, '460px']], 'a bar of words comes over the keys');
    keyboard(260);
    assert.equal(c.room(), 260);
    keyboard(0);
    assert.equal(c.room(), 0);
    keyboard(300);
    c.on(false);
    assert.deepEqual([c.room(), c.sees()], [0, [0, '']], 'the field left, nothing is held for it');
  } finally {
    c.end();
  }
});

test('where the place has made room by itself, nothing is added', () => {
  const c = setup((room) => PAGE - kb - 8 - room);
  try {
    keyboard(300);
    assert.equal(c.room(), 0);
  } finally {
    c.end();
  }
});

test('where room at its foot does not lift it, none stays, however the keyboard changes', () => {
  let asked = 0;
  const c = setup(() => ((asked += 1), 700));
  try {
    keyboard(300);
    assert.equal(c.room(), 0);
    const once = asked;
    keyboard(320);
    assert.deepEqual([c.room(), asked], [0, once], 'and it is not tried again while it is up');
    keyboard(0);
    keyboard(300);
    assert.ok(asked > once);
  } finally {
    c.end();
  }
});

test('a place that can give only some of it gives that, however often the keyboard changes', () => {
  // A phone on its side: over the part stands something that does not grow shorter.
  let most = 200;
  const c = setup((room) => PAGE - 8 - Math.min(room, most));
  try {
    keyboard(300);
    assert.equal(c.room(), 300);
    keyboard(340);
    keyboard(300);
    assert.equal(c.room(), 300, 'and no more than would be enough');
    most = 1000;
    keyboard(310);
    assert.equal(c.room(), 310);
    keyboard(0);
    assert.equal(c.room(), 0);
  } finally {
    c.end();
  }
});

test('zoomed in with two fingers, less is seen and no keyboard has come: nothing is lifted, and what was stays', () => {
  const c = setup((room) => PAGE - 8 - room);
  try {
    zoom(3);
    assert.deepEqual([c.room(), c.sees()[1], unseen(dom as unknown as Window)], [0, '', { top: 0, bottom: 0 }]);
    zoom(1);
    keyboard(300);
    zoom(2);
    assert.deepEqual([c.room(), c.sees()[1]], [300, '500px']);
    zoom(1);
    assert.deepEqual([c.room(), unseen(dom as unknown as Window)], [300, { top: 0, bottom: 300 }]);
  } finally {
    c.end();
  }
  assert.deepEqual(unseen(null), { top: 0, bottom: 0 });
});

test('while it is not asked for, nothing listens', () => {
  const watch = watchListeners();
  try {
    const c = setup(() => 700, false);
    const idle = watch.live();
    c.on(true);
    assert.ok(watch.live() > idle);
    c.on(false);
    assert.equal(watch.live(), idle);
    c.end();
  } finally {
    watch.stop();
  }
});
