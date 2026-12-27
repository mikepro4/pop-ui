// Rows let go: in their new places as soon as they are drawn there, each seen on its way from where it stood; the held
// ones over the rest until all are there; ended at once by the next drop, by another order and when it is told to; an
// answer waited for as long as a commit is held; nothing where less motion is asked for, and nothing that was not a drop.
// Rows taken out and put in: the page has them no longer, or has them, at once; what is seen is a picture that fades where it
// stood, one that comes in after it, and the others on their way from where they were seen.
import { dom } from './dom.test-helper.ts';
import { cleanup, mount } from './render.test-helper.ts';
import { useTestClock, wait } from './clock.test-helper.ts';
import { underPointer, watchSettling, type Settled } from './settling.test-helper.ts';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useMemo, useRef, useState } from 'react';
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
  settling = useSettling(list, 'li, b', undefined, { say: (target) => void heard.push(target && ((target as HTMLElement).dataset.id ?? target.textContent)) });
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

test('a row is pressed in its place and not where it is seen, until it is nearly there; from then on, and once it is there, as ever', () => {
  mount(h(List, { order: 'abcde' }));
  settling.drop(only('a'));
  put('bcdae');
  assert.deepEqual(rows.pressed(), { b: 0, c: 0, d: 0, a: 0 });
  const passing = (): number => dom.document.querySelectorAll('[data-passing]').length;
  const settles = (): number => dom.document.querySelectorAll('[data-settling]').length;
  assert.deepEqual([passing(), settles()], [4, 4]);
  // Within 8 px: a row's height off, by some 0.22 of its time; three of them off, by some 0.38.
  const { b, a } = rows.passing();
  assert.deepEqual([b, a].map((part) => part!.toFixed(2)), ['0.22', '0.38']);
  rows.near();
  assert.deepEqual([passing(), settles()], [0, 4], 'its own buttons and its grip are pressed while it goes the rest');
  rows.finish();
  assert.deepEqual([rows.pressed(), settles()], [{}, 0]);
  // Ended before it was near, nothing of it is left.
  settling.drop(only('a'));
  put('abcde');
  act(() => settling.stop());
  assert.equal(passing(), 0);
  // What takes the presses there is drawn by the stylesheets of all that uses this.
  for (const [sheet, row, hears] of [
    ['layers', '.pu-layerrow', '&'],
    ['layers', '.pu-layersrail__tile', '&'],
    ['palette', '.pu-palette__row', '&'],
    ['lists', '.pu-listitem', '& > .pu-listitem__row'],
  ] as const) {
    const css = readFileSync(new URL(`../styles/components/${sheet}.css`, import.meta.url), 'utf8');
    const its = css.split(`\n  ${row} {`).slice(1).map((rule) => rule.slice(0, rule.indexOf('\n  }\n'))).join('');
    assert.match(its, /&\[data-passing\] \{\s*pointer-events: none;/, row);
    assert.ok(its.includes(`${hears.replace('&', '&[data-passing]')}::after {`), row);
  }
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

// ------------------------------------------------------------------------------------------------ rows that go and come

let show: (ids: string, of?: string, drawn?: string) => Promise<void>;
let again: () => Promise<void>;
/** Every letter a row, told of all there is (`of`: what a fold hides too); `drawn`: what a long list draws of them. */
function Told(props: { ids: string; of?: string; drawn?: string }) {
  const [now, setNow] = useState({ ids: props.ids, of: props.of ?? props.ids, drawn: props.drawn ?? props.ids });
  const [, setCount] = useState(0);
  show = (ids, of = ids, drawn = ids) => act(async () => setNow({ ids, of, drawn }));
  again = () => act(async () => setCount((n) => n + 1));
  const list = useRef<HTMLUListElement | null>(null);
  settling = useSettling(list, 'li', useMemo(() => ({ ids: [...now.ids], all: new Set(now.of) }), [now]), { say: (target) => void heard.push((target as HTMLElement | null)?.dataset.id ?? null) });
  return h('ul', { ref: list }, settling.before, [...now.drawn].map((id) => h('li', { key: id, 'data-id': id, tabIndex: 0 }, id)));
}
const pictures = (): HTMLElement[] => [...dom.document.querySelectorAll<HTMLElement>('[data-pu-leaving]')];
const seen = (): void => rows.takes(140, 200, 100);

test('a row taken out: the page has it no longer, and a picture of it fades where it stood; what was under it closes up', async () => {
  seen();
  mount(h(Told, { ids: 'abcde' }));
  await show('abde');
  assert.equal([...dom.document.querySelectorAll('[data-id]')].map((row) => row.textContent).join(''), 'abde');
  assert.deepEqual(rows.going(), { d: 28, e: 28 }, 'and what is over it stays where it is');
  assert.deepEqual([...new Set(rows.runs.filter((run) => run.frames[0]!.transform).map((run) => run.options.duration))], [200]);
  assert.deepEqual(rows.fades(), { c: 'out, after 0, in 100' });
  const [picture] = pictures();
  assert.deepEqual([picture!.hasAttribute('inert'), picture!.getAttribute('aria-hidden'), picture!.style.position, picture!.style.top], [true, 'true', 'absolute', '56px']);
  assert.equal(dom.document.querySelectorAll('[data-settling]').length, 2);
  rows.finish();
  assert.deepEqual([rows.going(), rows.fades(), pictures().length, dom.document.querySelectorAll('[data-settling]').length], [{}, {}, 0, 0]);
});

test('one put in, or back by an undo, comes in once such a picture is gone; the others make room for it at once', async () => {
  seen();
  mount(h(Told, { ids: 'abde' }));
  await show('abcde');
  assert.deepEqual(rows.going(), { d: -28, e: -28 });
  assert.deepEqual(rows.fades(), { c: 'in, after 100, in 140' });
  const { frames, options } = rows.runs.find((run) => run.on.dataset.id === 'c')!;
  assert.deepEqual([frames, options.fill], [[{ opacity: 0, offset: 0 }], 'backwards'], 'to what it is drawn at');
  // Some for others.
  rows.finish();
  await show('axybe');
  assert.deepEqual(rows.fades(), { c: 'out, after 0, in 100', d: 'out, after 0, in 100', x: 'in, after 100, in 140', y: 'in, after 100, in 140' });
  assert.deepEqual(rows.going(), { b: -56 }, 'the last is where it was');
});

test('a new row is pressed at once: it stands in its place from the first moment, and those seen to pass over it take nothing there', async () => {
  seen();
  mount(h(Told, { ids: 'bcd' }));
  await show('abcd');
  assert.deepEqual(rows.going(), { b: -28, c: -28, d: -28 }, 'the new one goes nowhere');
  const places = (): (string | null)[] => [14, 42, 70, 98].map(rows.hit);
  assert.deepEqual(places(), ['a', 'b', 'c', 'd']);
  rows.finish();
  assert.deepEqual(places(), ['a', 'b', 'c', 'd']);
  // One in the middle, and two at the head: the same, however far the others come from.
  await show('abxcd');
  assert.deepEqual([14, 42, 70, 98, 126].map(rows.hit), ['a', 'b', 'x', 'c', 'd']);
  rows.finish();
  await show('yzabxcd');
  assert.deepEqual([14, 42, 70, 98].map(rows.hit), ['y', 'z', 'a', 'b']);
});

test('one after another: each goes on from where it is seen, and so does the picture of one that was on its way', async () => {
  seen();
  mount(h(Told, { ids: 'abcdef' }));
  await show('acdef');
  assert.deepEqual(rows.going(), { c: 28, d: 28, e: 28, f: 28 });
  for (const run of rows.runs) run.gone = 0.75;
  // c is seen 7 px under its place as it goes.
  await show('adef');
  assert.deepEqual(rows.going(), { d: 35, e: 35, f: 35 });
  assert.deepEqual(pictures().map((one) => [one.textContent, one.style.top]), [['b', '28px'], ['c', '35px']]);
  // Drawn again meanwhile, with nothing changed: all goes on.
  await again();
  assert.deepEqual([rows.going(), pictures().length], [{ d: 35, e: 35, f: 35 }, 2]);
  // Another order: everything in its place at once.
  await show('dfea');
  assert.deepEqual([rows.going(), rows.fades(), pictures()], [{}, {}, []]);
});

test('at once, as ever: another order, what a fold hides and shows, another list, the first of an empty one, more than 24', async () => {
  seen();
  const none = [{}, {}, 0];
  const now = (): unknown[] => [rows.going(), rows.fades(), pictures().length];
  mount(h(Told, { ids: 'abc' }));
  await show('cba');
  assert.deepEqual(now(), none, 'another order');
  await show('ca', 'cba');
  assert.deepEqual(now(), none, 'a fold');
  await show('cba', 'abc');
  assert.deepEqual(now(), none, 'and its end');
  await show('xyz');
  assert.deepEqual(now(), none, 'another list');
  await show('');
  assert.equal(Object.keys(rows.fades()).length, 3, 'the last of a list are seen to go');
  rows.finish();
  await show('a');
  assert.deepEqual(now(), none, 'the first of one');
  const many = 'bcdefghijklmnopqrstuvwxyz';
  await show(`a${many}`);
  assert.deepEqual(now(), none, '25 more');
  await show('a');
  assert.deepEqual(now(), none, '25 fewer');
  await show(`a${many.slice(1)}`);
  assert.equal(Object.keys(rows.fades()).length, 24);
});

test('nor with less motion asked for, in a list that is not seen, or where a page has no animations', async () => {
  mount(h(Told, { ids: 'abc' }));
  rows.takes(0);
  await show('ab');
  assert.equal(rows.runs.length, 0);
  seen();
  const list = dom.document.querySelector('ul')! as unknown as { checkVisibility(how: { visibilityProperty: boolean }): boolean };
  list.checkVisibility = () => false;
  await show('abc');
  assert.equal(rows.runs.length, 0);
  list.checkVisibility = () => true;
  (dom.HTMLElement.prototype as unknown as { animate: unknown }).animate = undefined;
  await show('ab');
  assert.deepEqual([pictures().length, dom.document.querySelectorAll('li').length], [0, 2]);
});

test('a list at its end scrolls back as it loses a row: what is seen to move, and to fade, is what was over it', async () => {
  seen();
  mount(h('div', { id: 'box' }, h(Told, { ids: 'abcdef' })));
  const box = dom.document.querySelector<HTMLElement>('#box')!;
  // Three rows tall, and scrolled as far as it goes.
  Object.defineProperty(box, 'scrollTop', { configurable: true, get: () => 28 * (dom.document.querySelectorAll('li:not([data-pu-leaving])').length - 3) });
  box.style.overflowY = 'auto';
  await show('abcdf');
  assert.deepEqual(rows.going(), { a: -28, b: -28, c: -28, d: -28 }, 'the last stands where it stood');
  assert.equal(pictures()[0]!.style.top, '84px', 'and so does the picture, a row less scrolled');
  // A browser that keeps what is seen where it is would take the way of a row for its place, and scroll once more.
  assert.equal(box.style.overflowAnchor, 'none');
  rows.finish();
  assert.equal(box.style.overflowAnchor, '');
  settling.drop(only('a'));
  await show('bacdf');
  assert.equal(box.style.overflowAnchor, 'none');
  rows.finish();
  assert.equal(box.style.overflowAnchor, '');
});

test('of a long list what was there and not drawn goes as the row beside it does', async () => {
  seen();
  mount(h(Told, { ids: 'abcdefgh', of: 'abcdefgh', drawn: 'abcd' }));
  await show('acdefgh', 'acdefgh', 'acdef');
  assert.deepEqual([rows.going(), rows.fades()], [{ c: 28, d: 28, e: 28, f: 28 }, { b: 'out, after 0, in 100' }]);
  rows.finish();
  // Taken out of what is not drawn: whatever moves for it is there.
  await show('acdefg', 'acdefg', 'acdef');
  assert.deepEqual([rows.going(), rows.fades()], [{}, {}]);
});

test('a box with nothing to scroll shows no scrollbar for what comes up from under its foot, and has its own word back after it', async () => {
  seen();
  mount(h('div', { id: 'box', style: { overflowY: 'auto' } }, h(Told, { ids: 'abc' })));
  const box = dom.document.querySelector<HTMLElement>('#box')!;
  let room = { scrollHeight: 56, clientHeight: 56 };
  for (const name of ['scrollHeight', 'clientHeight'] as const) Object.defineProperty(box, name, { configurable: true, get: () => room[name] });
  await show('ac');
  assert.equal(box.style.overflowY, 'hidden');
  await show('a');
  assert.equal(box.style.overflowY, 'hidden');
  rows.finish();
  assert.equal(box.style.overflowY, 'auto');
  // The list itself goes on the way.
  await show('ab');
  assert.equal(box.style.overflowY, 'hidden');
  act(() => settling.stop());
  assert.equal(box.style.overflowY, 'auto');
  // One that scrolls keeps its scrollbar.
  room = { scrollHeight: 90, clientHeight: 56 };
  await show('a');
  assert.deepEqual([box.style.overflowY, Object.keys(rows.fades())], ['auto', ['b']]);
});

test('rows that keep coming to a box with nothing to scroll: a hand scrolls it as soon as there is something, before they rest', async () => {
  seen();
  mount(h('div', { id: 'box', style: { overflowY: 'auto' } }, h(Told, { ids: 'a' })));
  const box = dom.document.querySelector<HTMLElement>('#box')!;
  Object.defineProperty(box, 'clientHeight', { configurable: true, get: () => 3 * 28 });
  Object.defineProperty(box, 'scrollHeight', { configurable: true, get: () => Math.max(3, dom.document.querySelectorAll('li:not([data-pu-leaving])').length) * 28 });
  const how: string[] = [];
  for (const ids of ['ab', 'abc', 'abcd', 'abcde', 'abc']) {
    await show(ids);
    how.push(box.style.overflowY);
  }
  assert.deepEqual(how, ['hidden', 'hidden', 'auto', 'auto', 'hidden'], 'and it has none again once they all fit, while some still go');
  rows.finish();
  assert.equal(box.style.overflowY, 'auto');
});

test('two lists in one box: the first that is done does not give it back over the other, and after both it has its own word', async () => {
  seen();
  let both: (one: string, two: string) => Promise<void>;
  const One = ({ ids }: { ids: string }) => {
    const list = useRef<HTMLUListElement | null>(null);
    const { before } = useSettling(list, 'li', useMemo(() => ({ ids: [...ids], all: new Set(ids) }), [ids]));
    return h('ul', { ref: list }, before, [...ids].map((id) => h('li', { key: id, 'data-id': id }, id)));
  };
  function Two() {
    const [now, setNow] = useState<[string, string]>(['abc', 'xyz']);
    both = (...next) => act(async () => setNow(next));
    return now.map((ids, i) => h(One, { key: i, ids }));
  }
  mount(h('div', { id: 'box', style: { overflowY: 'auto' } }, h(Two)));
  const box = dom.document.querySelector<HTMLElement>('#box')!;
  const [first, second] = [...dom.document.querySelectorAll('ul')];
  const done = (list: Element): void => act(() => rows.runs.filter((run) => run.live && list.contains(run.on)).forEach((run) => {
    run.live = false;
    run.onfinish?.();
  }));
  const says = (): string[] => [box.style.overflowY, box.style.overflowAnchor];
  // An undo takes a row out of each in one drawing, while everything fits.
  await both!('ac', 'xz');
  assert.deepEqual(says(), ['hidden', '']);
  done(first!);
  assert.deepEqual(says(), ['hidden', ''], 'the other has rows on their way in it');
  done(second!);
  assert.deepEqual(says(), ['auto', '']);
  // One a moment after the other, in a box that is scrolled.
  Object.defineProperty(box, 'scrollTop', { configurable: true, get: () => 28 });
  Object.defineProperty(box, 'scrollHeight', { configurable: true, get: () => 28 });
  await both!('a', 'xz');
  await both!('a', 'x');
  assert.deepEqual(says(), ['auto', 'none']);
  done(first!);
  assert.deepEqual(says(), ['auto', 'none']);
  done(second!);
  assert.deepEqual(says(), ['auto', '']);
  // What the page writes there meanwhile is its own word from then on, also for a list that begins after it.
  await both!('ab', 'x');
  assert.deepEqual(says(), ['auto', 'none']);
  box.style.overflowAnchor = 'auto';
  await both!('ab', 'xy');
  assert.deepEqual(says(), ['auto', 'none']);
  done(first!);
  done(second!);
  assert.deepEqual(says(), ['auto', 'auto']);
});

test('in a page that is not in front, where no animation ends, a row is gone at once and leaves nothing', async () => {
  seen();
  mount(h(Told, { ids: 'abcde' }));
  await show('abde');
  assert.equal(pictures().length, 1);
  Object.defineProperty(dom.document, 'hidden', { configurable: true, get: () => true });
  try {
    for (const ids of ['abd', 'ab', 'abf']) {
      await show(ids);
      assert.deepEqual([rows.going(), rows.fades(), pictures().length], [{}, {}, 0], ids);
    }
  } finally {
    delete (dom.document as unknown as Record<string, unknown>).hidden;
  }
  await show('af');
  assert.equal(pictures().length, 1, 'and with the page in front again it is seen to go');
});

test('a drop whose answer takes a row out as well: the drop moves the rows, the row fades', async () => {
  seen();
  mount(h(Told, { ids: 'abcd' }));
  settling.drop(only('a'));
  await show('bda');
  assert.deepEqual([rows.going(), rows.held(), rows.fades()], [{ b: 28, a: -56, d: 56 }, ['a'], { c: 'out, after 0, in 100' }]);
  assert.deepEqual([...new Set(rows.runs.filter((run) => run.frames[0]!.transform).map((run) => run.options.duration))], [140]);
});

test('the next carry ends it, and a key that goes through the rows; one that takes out or brings back does not', async () => {
  seen();
  const key = (name: string, held: object = {}) => ({ key: name, metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, ...held });
  mount(h(Told, { ids: 'abcd' }));
  await show('bcd');
  act(() => settling.key(key('Delete')));
  act(() => settling.key(key('Backspace')));
  act(() => settling.key(key('z', { metaKey: true })));
  act(() => settling.key(key('z', { ctrlKey: true, shiftKey: true })));
  assert.deepEqual([rows.going(), pictures().length], [{ b: 28, c: 28, d: 28 }, 1]);
  act(() => settling.key(key('ArrowDown')));
  assert.deepEqual([rows.going(), rows.fades(), pictures().length], [{}, {}, 0]);
  await show('abcd');
  act(() => settling.drop(only('a')));
  assert.deepEqual([rows.going(), rows.fades()], [{}, {}]);
});

test('a list taken away while a row fades in it leaves nothing on its way', async () => {
  seen();
  heard = [];
  mount(h(Told, { ids: 'abc' }));
  await show('ac');
  settling.tell(null, null);
  cleanup();
  assert.deepEqual([rows.going(), rows.fades(), pictures().length, heard], [{}, {}, 0, []]);
});
