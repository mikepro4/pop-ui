// Rows that change by themselves, under a hand: who is one and for how long, how the row under it stays where it is, and
// which row a press takes. On a list of a few rows, laid out as a browser would: each as tall as the test says.
import { dom, pointer } from './dom.test-helper.ts';
import { cleanup, fire, mount, type Mounted } from './render.test-helper.ts';
import { pass, useLoadClock } from './readiness.test-helper.ts';
import { afterEach, test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useReducer, useRef, type JSX } from 'react';
import { createPortal } from 'react-dom';
import { useHandOver } from './hand-over.ts';
import { IN_FLIGHT_MS } from './second-press.ts';

useLoadClock();
afterEach(cleanup);

/** The rows, and how tall each is. */
type Tall = readonly (readonly [string, number])[];
/** What was told of, and whether the last drawing said that a hand is over them. */
type Heard = { gone: number; over: boolean; pressed: string[] };

function Rows(props: { rows: Tall; heard: Heard }): JSX.Element {
  const { rows, heard } = props;
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const box = useRef<HTMLDivElement | null>(null);
  const hand = useHandOver({
    rowAt: (el) => el.closest<HTMLElement>('[data-row]')?.dataset.row ?? null,
    rowOf: (id) => box.current?.querySelector<HTMLElement>(`[data-row="${id}"]`) ?? null,
    onGone: () => {
      heard.gone += 1;
      redraw();
    },
  });
  heard.over = hand.over;
  return h(
    'div',
    { ref: box, id: 'rows', style: { overflowY: 'auto' }, ...hand.handlers },
    h('h3', null, 'Rows'),
    rows.map(([id, tall]) => h('div', { key: id, 'data-row': id, 'data-tall': tall, onClick: () => void heard.pressed.push(id) }, h('button', null, id))),
    createPortal(h('menu', null, 'Copy'), dom.document.body),
  );
}

/** The rows drawn, and laid out from 100 px down in a room `room` px tall: by what is on the page, as a browser would. */
function lay(t: TestContext, rows: Tall, room: number): Mounted & { heard: Heard; box: HTMLElement; row(id: string): HTMLElement; top(id: string): number; draw(rows: Tall): void; at(y: number): Element } {
  const heard: Heard = { gone: 0, over: false, pressed: [] };
  const m = mount(h(Rows, { rows, heard }));
  const box = m.find('#rows')!;
  const all = (): HTMLElement[] => Array.from(box.querySelectorAll<HTMLElement>('[data-row]'));
  const tall = (some: HTMLElement[]): number => some.reduce((sum, el) => sum + Number(el.dataset.tall), 0);
  const row = (id: string): HTMLElement => all().find((el) => el.dataset.row === id)!;
  let scrolled = 0;
  const within = (to: number): number => Math.max(0, Math.min(to, tall(all()) - room));
  Object.defineProperties(box, {
    clientHeight: { get: () => room },
    scrollHeight: { get: () => tall(all()) },
    scrollTop: { get: () => (scrolled = within(scrolled)), set: (to: number) => void (scrolled = within(to)) },
  });
  const had = dom.HTMLElement.prototype.getBoundingClientRect;
  t.mock.method(dom.HTMLElement.prototype, 'getBoundingClientRect', function (this: HTMLElement) {
    if (!this.dataset.row) return had.call(this as never);
    const top = 100 - box.scrollTop + tall(all().slice(0, all().indexOf(this)));
    return { top, bottom: top + tall([this]), height: tall([this]) } as DOMRect;
  });
  const stands = (el: HTMLElement): DOMRect => el.getBoundingClientRect();
  return {
    ...m,
    heard,
    box,
    row,
    top: (id) => stands(row(id)).top,
    draw: (next) => m.render(h(Rows, { rows: next, heard })),
    // What stands at a height of the page.
    at: (y) => all().find((el) => y >= stands(el).top && y < stands(el).bottom)?.firstElementChild ?? box,
  };
}
const five: Tall = [['a', 30], ['b', 30], ['c', 30], ['d', 30], ['e', 30]];
/** The same with some of another height, and some left out. */
const but = (rows: Tall, tall: Readonly<Record<string, number>>, without = ''): Tall => rows.filter(([id]) => !without.includes(id)).map(([id, n]) => [id, tall[id] ?? n] as const);

/** A pointer comes to a height of the page, by its own move or as what is there changes under it. */
const comes = (l: ReturnType<typeof lay>, y: number, pointerType = 'mouse'): void => {
  act(() => pointer(l.at(y), 'pointerover', 50, { y, pointerType, buttons: 0 }));
  act(() => pointer(l.at(y), 'pointermove', 50, { y, pointerType, buttons: 0 }));
};
const finger = (at: EventTarget, type: 'touchstart' | 'touchend' | 'touchcancel', left = 0): void => fire(at as Element, Object.assign(new dom.Event(type, { bubbles: true, cancelable: true }), { targetTouches: { length: left } }));
/** A press at a height of the page: down, and up on what stands there `meanwhile`. */
const press = (l: ReturnType<typeof lay>, y: number, meanwhile?: () => void, pointerType = 'mouse'): void => {
  act(() => pointer(l.at(y), 'pointerdown', 50, { y, pointerType }));
  meanwhile?.();
  fire(l.at(y), new dom.PointerEvent('click', { bubbles: true, cancelable: true, detail: 1, pointerType, clientX: 50, clientY: y }));
};

test('a pointer is a hand over the rows from when it comes to them until it leaves them; the drawing after it has gone is told of once', (t) => {
  const l = lay(t, five, 1000);
  l.draw(five);
  assert.equal(l.heard.over, false);
  comes(l, 140);
  l.draw(five);
  assert.equal(l.heard.over, true);
  // Between the rows too, on what names them.
  act(() => pointer(l.find('h3')!, 'pointerover', 50, { y: 95, buttons: 0 }));
  l.draw(five);
  assert.deepEqual([l.heard.over, l.heard.gone], [true, 0]);
  fire(l.box, new dom.PointerEvent('pointerout', { bubbles: true, pointerType: 'mouse', relatedTarget: dom.document.body }));
  assert.deepEqual([l.heard.over, l.heard.gone], [false, 1]);
  // What a row opened elsewhere on the page is told of through the rows, and is none of them.
  comes(l, 140);
  act(() => pointer(l.find('menu')!, 'pointerover', 50, { buttons: 0 }));
  assert.deepEqual([l.heard.over, l.heard.gone], [false, 2]);
  act(() => pointer(l.find('menu')!, 'pointerover', 50, { buttons: 0 }));
  assert.equal(l.heard.gone, 2);
});

test('a finger is one from its touch until a moment after its lift, though the browser takes its pointer away to scroll, and whatever becomes of the row it came down on', (t) => {
  const l = lay(t, five, 60);
  const [a, b] = [l.row('a').firstElementChild!, l.row('b').firstElementChild!];
  const over = (): boolean => {
    l.draw(five);
    return l.heard.over;
  };
  for (const type of ['pointerover', 'pointerdown'] as const) act(() => pointer(a, type, 50, { y: 110, pointerType: 'touch' }));
  assert.equal(over(), false, 'by its touch and not by its pointer');
  finger(a, 'touchstart');
  for (const type of ['pointercancel', 'pointerout', 'pointerleave'] as const) act(() => pointer(a, type, 50, { pointerType: 'touch', buttons: 0 }));
  assert.equal(over(), true);
  finger(a, 'touchend');
  act(() => pass(349));
  assert.deepEqual([over(), l.heard.gone], [true, 0], 'a browser may press only now');
  act(() => pass(1));
  assert.deepEqual([l.heard.over, l.heard.gone], [false, 1]);
  // Down again before it has gone, it is over them still.
  finger(a, 'touchstart');
  finger(a, 'touchend');
  act(() => pass(300));
  finger(b, 'touchstart');
  act(() => pass(1000));
  assert.deepEqual([over(), l.heard.gone], [true, 1]);
  // The row leaves the page with the finger on it: the touch comes to what is no longer there.
  l.draw(but(five, {}, 'b'));
  assert.equal(b.isConnected, false);
  finger(b, 'touchend');
  act(() => pass(350));
  assert.equal(l.heard.gone, 2);
  // Of two fingers the last to lift is the one that counts, on one row or on two.
  l.draw(five);
  finger(a, 'touchstart');
  finger(a, 'touchstart');
  finger(l.row('c'), 'touchstart');
  finger(a, 'touchend', 1);
  finger(l.row('c'), 'touchcancel');
  act(() => pass(1000));
  assert.deepEqual([over(), l.heard.gone], [true, 2]);
  finger(a, 'touchend');
  act(() => pass(350));
  assert.equal(l.heard.gone, 3);
  // Two on one row, and another down again before they have gone.
  finger(a, 'touchstart');
  finger(a, 'touchstart');
  finger(a, 'touchend', 1);
  finger(a, 'touchend');
  act(() => pass(300));
  finger(l.row('c'), 'touchstart');
  act(() => pass(1000));
  assert.deepEqual([over(), l.heard.gone], [true, 3]);
  // The list leaves the page before it is over: nobody is told.
  finger(l.row('c'), 'touchend');
  l.unmount();
  act(() => pass(1000));
  assert.equal(l.heard.gone, 3);
});

test('a finger that comes while a pointer rests on the rows is a hand of its own: where the pointer is refuses it nothing', (t) => {
  const l = lay(t, five, 1000);
  comes(l, 140);
  const d = l.row('d').firstElementChild!;
  finger(d, 'touchstart');
  l.draw(but(five, { a: 35 }));
  finger(d, 'touchend');
  press(l, l.top('e') + 10, undefined, 'touch');
  assert.deepEqual(l.heard.pressed, ['e']);
});

test('a pen that is told of as a touch too is followed by that', (t) => {
  const l = lay(t, five, 1000);
  const a = l.row('a').firstElementChild!;
  comes(l, 110, 'pen');
  finger(a, 'touchstart');
  fire(l.box, new dom.PointerEvent('pointerout', { bubbles: true, pointerType: 'pen', relatedTarget: dom.document.body }));
  l.draw(five);
  assert.equal(l.heard.over, true);
  finger(a, 'touchend');
  act(() => pass(350));
  assert.deepEqual([l.heard.over, l.heard.gone], [false, 1]);
});

test('the row under a hand stays where it is as those over it grow, come and leave; those under it, and all once it has gone, are as they are', (t) => {
  const l = lay(t, five, 60);
  l.box.scrollTop = 20;
  comes(l, 145);
  const was = l.top('c');
  assert.equal(was, 140);
  l.draw(but(five, { a: 62 }));
  assert.deepEqual([l.top('c'), l.box.scrollTop], [was, 52]);
  l.draw(but(five, { a: 62 }, 'b'));
  assert.deepEqual([l.top('c'), l.box.scrollTop], [was, 22]);
  l.draw([['new', 25], ...but(five, { a: 62 }, 'b')]);
  assert.deepEqual([l.top('c'), l.box.scrollTop], [was, 47]);
  l.draw([['new', 25], ...but(five, { a: 62, e: 70 }, 'b')]);
  assert.deepEqual([l.top('c'), l.box.scrollTop], [was, 47]);
  fire(l.box, new dom.PointerEvent('pointerout', { bubbles: true, pointerType: 'mouse', relatedTarget: dom.document.body }));
  l.draw(five);
  assert.deepEqual([l.top('c'), l.box.scrollTop], [113, 47]);
  // The same under a finger, and where there is less room than it takes, as far as there is.
  finger(l.row('c'), 'touchstart');
  l.draw(but(five, { a: 50 }));
  assert.deepEqual([l.top('c'), l.box.scrollTop], [113, 67]);
  l.draw(but(five, { a: 50, d: 0, e: 0 }));
  assert.equal(l.box.scrollTop, 50);
});

test('a press takes the row that it began on: what has come under it before the lift is not pressed', (t) => {
  for (const pointerType of ['mouse', 'touch']) {
    const l = lay(t, five, 1000);
    if (pointerType === 'mouse') comes(l, 140);
    press(l, 140, undefined, pointerType);
    assert.deepEqual(l.heard.pressed, ['b']);
    // The one over it is taken out as it is pressed: under the hand is another.
    press(l, 140, () => l.draw(but(five, {}, 'a')), pointerType);
    assert.equal(l.at(140).textContent, 'c');
    assert.deepEqual(l.heard.pressed, ['b'], pointerType);
    // It has gone, and comes again.
    press(l, 140, () => l.draw(but(five, {}, 'ac')), pointerType);
    assert.deepEqual(l.heard.pressed, ['b'], pointerType);
    // The next is a press of its own.
    act(() => pass(600));
    press(l, 140, undefined, pointerType);
    assert.deepEqual(l.heard.pressed, ['b', 'd'], pointerType);
    l.unmount();
    t.mock.restoreAll();
  }
});

test('of its row a press takes the button that it began on, or what is beside its buttons: not what has come under it as the row moved', (t) => {
  const l = lay(t, five, 1000);
  const [row, button] = [l.row('b'), l.row('b').firstElementChild!];
  const from = (down: Element, up: Element): string => {
    l.heard.pressed = [];
    act(() => pointer(down, 'pointerdown', 50, { pointerType: 'touch' }));
    fire(up, new dom.PointerEvent('click', { bubbles: true, cancelable: true, detail: 1, pointerType: 'touch' }));
    return l.heard.pressed.join();
  };
  assert.deepEqual([from(button, button), from(row, row), from(button, row), from(row, button)], ['b', 'b', '', '']);
});

test('a click that no pointer made, and one with no press before it, are a reader’s or a switch’s: they are always taken', (t) => {
  const l = lay(t, five, 1000);
  act(() => pointer(l.row('a'), 'pointerdown', 50));
  const click = (id: string, detail: number): void => fire(l.row(id), new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail }));
  click('b', 0);
  click('c', 1);
  assert.deepEqual(l.heard.pressed, ['b', 'c']);
});

test('where nothing can hold the rows, a press takes none that has only just come under a pointer at rest: a moment later, or once it moves, it does', (t) => {
  const l = lay(t, five, 1000);
  comes(l, 140);
  const after = (rows: Tall, ms: number, then?: () => void): string[] => {
    l.heard.pressed = [];
    l.draw(five);
    act(() => pass(1000));
    act(() => pointer(l.at(141), 'pointermove', 50, { y: 141, buttons: 0 }));
    comes(l, 140);
    l.draw(rows);
    // The browser tells of what is there now, at the place where the pointer was.
    act(() => pointer(l.at(140), 'pointerover', 50, { y: 140, buttons: 0 }));
    act(() => pass(ms));
    then?.();
    press(l, 140);
    return l.heard.pressed;
  };
  const grown = but(five, { a: 62 });
  assert.equal(l.at(140).textContent, 'b');
  assert.deepEqual(after(grown, IN_FLIGHT_MS - 1), []);
  assert.deepEqual(after(grown, IN_FLIGHT_MS), ['a']);
  assert.deepEqual(after(but(five, {}, 'a'), 10), []);
  assert.deepEqual(after(but(five, {}, 'b'), 10), [], 'the row itself has gone');
  assert.deepEqual(after(but(five, { b: 5 }), 10), [], 'or what belonged to it, from under the pointer');
  assert.deepEqual(after(grown, 10, () => comes(l, 141)), ['a'], 'it has moved, and means what is there');
  assert.deepEqual(after(grown, 10, () => act(() => pointer(l.at(141), 'pointermove', 50, { y: 141, buttons: 0 }))), ['a'], 'on the row itself too');
  const away = (): void => fire(l.box, new dom.PointerEvent('pointerout', { bubbles: true, pointerType: 'mouse', relatedTarget: dom.document.body }));
  assert.deepEqual(after(grown, 10, () => (away(), comes(l, 140))), ['a'], 'it has been away, and has come back to it');
  const goesOn = (): void => {
    for (let i = 0; i < 4; i += 1) {
      act(() => pass(150));
      l.draw(grown);
    }
  };
  assert.deepEqual(after(grown, 0, goesOn), ['a'], 'counted from when it came, however often the list is drawn anew meanwhile');
  assert.deepEqual(after(but(five, { a: 35 }), 10), ['b'], 'the row under it is the same');
  assert.deepEqual(after(but(five, { c: 62 }, 'd'), 10), ['b'], 'nothing over it has changed');
  // Back where it was, it is the row that it was on.
  assert.deepEqual(after(grown, 10, () => l.draw(five)), ['b']);
});
