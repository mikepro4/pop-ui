// Rows let go: in their new places as soon as they are drawn there, each seen on its way from where it stood; the held
// ones over the rest until all are there; ended at once by the next drop, by another order and when it is told to; an
// answer waited for as long as a commit is held; nothing where less motion is asked for, and nothing that was not a drop.
import { dom } from './dom.test-helper.ts';
import { cleanup, mount } from './render.test-helper.ts';
import { useTestClock, wait } from './clock.test-helper.ts';
import { underPointer, watchSettling, type Settled } from './settling.test-helper.ts';
import { afterEach, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useRef, useState } from 'react';
import { HOLD_MOST } from './commit-hold.ts';
import { useSettling, type Settling } from './settling.ts';

useTestClock();
let rows: Settled;
beforeEach(() => void (rows = watchSettling('li, b')));
afterEach(() => {
  cleanup();
  rows.stop();
});

let put: (order: string) => void;
let settling: Settling;
/** What the list has been told a pointer is over: a row's letter, or null. */
let heard: (string | null)[] = [];
/** Every letter a row, a capital a heading, which has no id. */
function List(props: { order: string }) {
  const [order, setOrder] = useState(props.order);
  put = (next) => act(() => setOrder(next));
  const list = useRef<HTMLUListElement | null>(null);
  settling = useSettling(list, 'li, b', (target) => void heard.push(target && ((target as HTMLElement).dataset.id ?? target.textContent)));
  return h('ul', { ref: list }, [...order].map((id) => (id === id.toUpperCase() ? h('b', { key: id }, id) : h('li', { key: id, 'data-id': id }))));
}
const only = (...ids: string[]) => (id: string): boolean => ids.includes(id);

test('a drop: every row that moved comes from where it stood, in 140 ms and by a transform; the held one is drawn so until all are there', () => {
  mount(h(List, { order: 'abcde' }));
  settling.drop(only('a'));
  put('bcdae');
  assert.deepEqual(rows.going(), { b: 28, c: 28, d: 28, a: -84 });
  assert.deepEqual(rows.held(), ['a']);
  for (const { frames, options } of rows.runs) {
    assert.deepEqual([frames.length, frames[1]!.transform, frames[1]!.translate, options.duration, options.fill], [2, 'none', 'none', 140, undefined]);
  }
  rows.finish();
  assert.deepEqual([rows.going(), rows.held()], [{}, []]);
  assert.equal(rows.runs.length, 4, 'and nothing after it');
});

test('a heading goes with the rows round it; a row that comes meanwhile, or stays, goes nowhere', () => {
  mount(h(List, { order: 'AabBc' }));
  settling.drop(only('c'));
  put('AabcBd');
  assert.deepEqual(rows.going(), { c: 28, B: -28 });
});

test('whatever is not a drop is there at once', () => {
  mount(h(List, { order: 'abc' }));
  put('cba');
  assert.equal(rows.runs.length, 0);
});

test('the next drop, another order, or its being told to: what runs ends at once, everything in its place', () => {
  mount(h(List, { order: 'abcd' }));
  settling.drop(only('a'));
  put('bacd');
  assert.deepEqual(rows.going(), { b: 28, a: -28 });
  // The store tells it again: the order is the same, and so is what is under way.
  put('bacde');
  assert.deepEqual(rows.going(), { b: 28, a: -28 });
  put('abcde');
  assert.deepEqual([rows.going(), rows.held()], [{}, []], 'an undo is there at once');
  settling.drop(only('a'));
  put('bacde');
  act(() => settling.stop());
  assert.deepEqual([rows.going(), rows.held()], [{}, []]);
  settling.drop(only('b'));
  put('abcde');
  settling.drop(only('e'));
  assert.deepEqual([rows.going(), rows.held()], [{}, []]);
  put('eabcd');
  assert.deepEqual([rows.going(), rows.held()], [{ e: 112, a: -28, b: -28, c: -28, d: -28 }, ['e']]);
});

test('a store that answers late is waited for as long as a commit is held, and no longer; what is told to end is not', async () => {
  mount(h(List, { order: 'abc' }));
  settling.drop(only('a'));
  put('abc');
  await wait(HOLD_MOST - 50);
  put('bac');
  assert.deepEqual(rows.going(), { b: 28, a: -28 });
  rows.finish();
  settling.drop(only('b'));
  await wait(HOLD_MOST + 50);
  put('abc');
  assert.deepEqual(rows.going(), {}, 'too late: an order like any other');
  settling.drop(only('a'));
  settling.stop();
  put('bac');
  assert.deepEqual(rows.going(), {});
});

test('answered late, what was carried comes from its old place, and not from beside it: it has stood there meanwhile', () => {
  mount(h(List, { order: 'abc' }));
  dom.document.querySelector<HTMLElement>('[data-id="a"]')!.style.translate = '4px';
  settling.drop(only('a'));
  dom.document.querySelector<HTMLElement>('[data-id="a"]')!.style.translate = '';
  // Drawn, and not answered yet.
  put('abcd');
  put('bacd');
  assert.deepEqual([rows.going(), rows.runs.map((run) => run.frames[0]!.translate)], [{ b: 28, a: -28 }, ['none', 'none']]);
});

test('only what is seen on its way travels: in the window, and in every box round the list that cuts its height', () => {
  const ids = 'abcdefghijklmnopqrstuvwxyz'.split('');
  const proto = dom.HTMLElement.prototype as unknown as { getBoundingClientRect(): DOMRect };
  const had = proto.getBoundingClientRect;
  // A box of 98 px from 21 on, in it the list, whose eleventh row begins at 20.
  proto.getBoundingClientRect = function (this: HTMLElement) {
    const [top, tall] = this.dataset.id !== undefined ? [20 - 280 + this.offsetTop, 28] : this.id === 'box' ? [21, 98] : [20 - 280, 28 * ids.length];
    return { top, bottom: top + tall, left: 0, right: 0, width: 0, height: tall, x: 0, y: top, toJSON: () => null };
  };
  try {
    mount(h('div', { id: 'box', style: { overflowY: 'auto' } }, h(List, { order: ids.join('') })));
    // From the first place to the last: nobody sees where it begins, all see it pass, and those that make room in the box.
    settling.drop(only('a'));
    put([...ids.slice(1), 'a'].join(''));
    assert.equal(Object.keys(rows.going()).sort().join(''), 'aklmno');
    assert.deepEqual(rows.held(), ['a']);
    rows.finish();
    assert.deepEqual([rows.going(), rows.held()], [{}, []]);
    // Two that change places far below it: nothing goes, and nothing is left on its way.
    settling.drop(only('y'));
    put([...ids.slice(1, 24), 'z', 'y', 'a'].join(''));
    assert.deepEqual([rows.going(), rows.held()], [{}, []]);
  } finally {
    proto.getBoundingClientRect = had;
  }
});

test('what is told of the pointer while rows go by under it waits until they stand, and only the last is told', () => {
  heard = [];
  const tell = (id: string): void => settling.tell(dom.document.querySelector(`[data-id="${id}"]`) as unknown as EventTarget, { clientX: 10, clientY: -1 });
  mount(h(List, { order: 'abc' }));
  tell('a');
  assert.deepEqual(heard, ['a'], 'at once, with every row in its place');
  settling.drop(only('a'));
  put('bca');
  tell('b');
  tell('c');
  tell('a');
  assert.deepEqual(heard, ['a']);
  rows.finish();
  assert.deepEqual(heard, ['a', 'a']);
  settling.drop(only('a'));
  put('abc');
  tell('b');
  act(() => settling.stop());
  assert.deepEqual(heard, ['a', 'a', 'b'], 'ended before its time as well');
  act(() => settling.stop());
  assert.equal(heard.length, 3, 'once');
});

/** Each row where it stands, 28 px tall, as the pointer finds it. */
function laidOut(): () => void {
  const proto = dom.HTMLElement.prototype as unknown as { getBoundingClientRect: unknown };
  const had = proto.getBoundingClientRect;
  proto.getBoundingClientRect = function (this: HTMLElement) {
    const at = [...dom.document.querySelectorAll('li')].indexOf(this as never);
    const [top, height] = at < 0 ? [0, 28 * 9] : [at * 28, 28];
    return { top, bottom: top + height, height, left: 0, right: 100, width: 100, x: 0, y: top };
  };
  const gone = underPointer('li');
  return () => {
    gone();
    proto.getBoundingClientRect = had;
  };
}

test('a pointer that stands still as it lets go: what came to stand under it is said once the rows stand, by a browser that says nothing itself', async (t) => {
  t.after(laidOut());
  mount(h(List, { order: 'abc' }));
  const at = { clientX: 10, clientY: 2 * 28 + 5 };
  heard = [];
  settling.drop(only('a'), at);
  put('bca');
  assert.deepEqual(heard, []);
  rows.finish();
  assert.deepEqual(heard, ['a'], 'on their way, then there');
  // Where nothing is on its way they stand at once.
  rows.takes(0);
  settling.drop(only('a'), at);
  put('abc');
  await act(async () => {});
  assert.deepEqual(heard, ['a', 'c']);
  // Answered with nothing: as it is told to end.
  settling.drop(only('a'), at);
  act(() => settling.stop());
  assert.deepEqual(heard, ['a', 'c', 'c']);
  // A finger is over nothing as it lets go, and an answer that comes too late finds the pointer elsewhere.
  settling.drop(only('a'));
  put('bca');
  settling.drop(only('b'), at);
  await wait(HOLD_MOST + 1);
  put('abc');
  await act(async () => {});
  assert.deepEqual(heard, ['a', 'c', 'c']);
});

test('told that it has left while rows go by, a pointer that is still there is over what stands there then', (t) => {
  t.after(laidOut());
  mount(h(List, { order: 'abc' }));
  heard = [];
  settling.drop(only('a'), { clientX: 10, clientY: 5 });
  put('bca');
  settling.tell(null, { clientX: 10, clientY: 5 });
  rows.finish();
  settling.drop(only('a'));
  put('abc');
  settling.tell(null, { clientX: 10, clientY: 900 });
  rows.finish();
  settling.drop(only('a'));
  put('bca');
  settling.tell(null, null);
  rows.finish();
  settling.tell(null, { clientX: 10, clientY: 5 });
  assert.deepEqual(heard, ['b', null, null, null], 'gone; a finger, gone; and at once, with every row in its place');
});

test('with less motion asked for the time is 0: nothing goes, nothing is marked; nor where a page has no animations', () => {
  mount(h(List, { order: 'abc' }));
  rows.takes(0);
  settling.drop(only('a'));
  put('bca');
  assert.deepEqual([rows.runs.length, rows.held()], [0, []]);
  rows.takes(140);
  (dom.HTMLElement.prototype as unknown as { animate: unknown }).animate = undefined;
  settling.drop(only('a'));
  put('abc');
  assert.deepEqual(rows.held(), []);
});

test('it begins no farther off than the window is tall, and where it was drawn beside its place', () => {
  const ids = [...'abcdefghijklmnopqrstuvwxyz0123456789'].filter((id) => id !== id.toUpperCase()).join('');
  mount(h(List, { order: ids }));
  dom.document.querySelector<HTMLElement>('[data-id="a"]')!.style.translate = '4px';
  settling.drop(only('a'));
  Object.defineProperty(dom, 'innerHeight', { configurable: true, value: 300 });
  try {
    put(`${ids.slice(1)}a`);
  } finally {
    Object.defineProperty(dom, 'innerHeight', { configurable: true, value: 768 });
  }
  assert.equal(rows.going().a, -300);
  assert.equal(rows.runs.find((run) => run.on.dataset.id === 'a')!.frames[0]!.translate, '4px');
  assert.equal(rows.going().b, 28);
});
