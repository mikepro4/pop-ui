// Rows let go: in their new places as soon as they are drawn there, each seen on its way from where it stood; the held
// ones over the rest until all are there; ended at once by the next drop, by another order and when it is told to; an
// answer waited for as long as a commit is held; nothing where less motion is asked for, and nothing that was not a drop.
import { dom } from './dom.test-helper.ts';
import { cleanup, mount } from './render.test-helper.ts';
import { useTestClock, wait } from './clock.test-helper.ts';
import { watchSettling, type Settled } from './settling.test-helper.ts';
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
/** Every letter a row, a capital a heading, which has no id. */
function List(props: { order: string }) {
  const [order, setOrder] = useState(props.order);
  put = (next) => act(() => setOrder(next));
  const list = useRef<HTMLUListElement | null>(null);
  settling = useSettling(list, 'li, b');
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
