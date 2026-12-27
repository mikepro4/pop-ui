// What the application answers to an Add of LibraryBrowser is what is shown and said, and not before: the tick on the tile,
// the words for a screen reader and the foot wait for it. Yes, no, and why not; at once, late, or never.
import { dom } from './dom.test-helper.ts';
import { act, createElement as h } from 'react';
import { afterEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { all, got, item, key, Page, q, quiet, said, tile, type Got, type Props } from './library-page.test-helper.ts';
import { cleanup, mount, press } from './render.test-helper.ts';

// Under a finger a library is a sheet where the window is a phone’s, as this one is. (A tablet’s: library-tablet.test.ts.)
dom.innerWidth = 390;

afterEach(() => {
  cleanup();
  quiet();
  mock.timers.reset();
});

const LOCKED = 'The layer is locked';
const ticks = (): string[] => all('[data-added]').map((el) => el.getAttribute('data-item')!);
const note = (id: string): string | undefined => tile(id)?.querySelector('.pu-librarybrowser__note')?.textContent;
const foot = (): string | undefined => q('.pu-librarybrowser__keys')?.textContent;
/** A press of its own: the second of two at one place reaches nothing. */
let at = 0;
const pressOn = (id: string): void => press(tile(id).querySelector('.pu-librarybrowser__well')!, { clientX: (at += 40), clientY: 10 });
/** An application that answers when it is told to, each Add in its turn. */
function late(g: Got, more: Props = {}, stays = true) {
  const waiting: ((answer: unknown) => void)[] = [];
  mount(h(Page, { got: g, stays, answer: () => new Promise((resolve) => waiting.push(resolve)), more }));
  quiet();
  return { answer: (n: number, value?: unknown) => act(async () => waiting[n]!(value)) };
}

test('what was added is said in the words the application answers with; an empty one says nothing, any other answer changes nothing', () => {
  const answers: readonly (readonly [unknown, string, number])[] = [
    [{ say: 'Item put on 3 layers' }, 'Item put on 3 layers', 1],
    [{ say: '' }, '', 1],
    [{}, 'Item 1 added', 1],
    [{ whyNot: '' }, 'Item 1 added', 1],
    [{ whyNot: null }, 'Item 1 added', 1],
    [undefined, 'Item 1 added', 1],
    [null, 'Item 1 added', 1],
    [3, 'Item 1 added', 1],
    [false, '', 0],
  ];
  for (const [answer, words, ticked] of answers) {
    const g = got();
    mount(h(Page, { got: g, stays: true, answer: () => answer }));
    quiet();
    press(tile('boxes-1'));
    assert.deepEqual([g.added.length, said(), ticks().length, note('boxes-1')], [1, words, ticked, undefined], JSON.stringify(answer));
    cleanup();
  }
  const g = got();
  mount(h(Page, { got: g, answer: () => ({ say: 'Put on “Title”' }) }));
  quiet();
  key(tile('boxes-2'), 'Enter');
  assert.deepEqual([g.added.length, q('.pu-librarybrowser'), said()], [1, null, 'Put on “Title”'], 'and as the browser closes');
});

test('a thing that only opens something is never said or shown as added; what the application says of it is said, late too', async () => {
  for (const [answer, words] of [[undefined, ''], [{ say: 'Choose a file' }, 'Choose a file']] as const) {
    mount(h(Page, { got: got(), stays: true, answer: () => answer, more: { items: [{ ...item(1), opens: true }] } }));
    quiet();
    press(tile('boxes-1'));
    assert.deepEqual([said(), ticks()], [words, []]);
    cleanup();
    const page = late(got(), { items: [{ ...item(1), opens: true }] });
    press(tile('boxes-1'));
    await page.answer(0, answer);
    assert.deepEqual([said(), ticks()], [words, []]);
    cleanup();
  }
});

test('yes, late: nothing says that it was added until the answer is there; then its tick, for as long as any, and its words', async () => {
  for (const [answer, words] of [[undefined, 'Item 1 added'], [{ say: 'Item put on 3 layers' }, 'Item put on 3 layers']] as const) {
    const g = got();
    const page = late(g);
    mock.timers.enable({ apis: ['setTimeout'] });
    pressOn('boxes-1');
    act(() => mock.timers.tick(5000));
    assert.deepEqual([g.added.length, said(), ticks()], [1, '', []]);
    await page.answer(0, answer);
    assert.deepEqual([said(), ticks()], [words, ['boxes-1']]);
    act(() => mock.timers.tick(990));
    assert.deepEqual(ticks(), ['boxes-1']);
    act(() => mock.timers.tick(20));
    assert.deepEqual(ticks(), []);
    mock.timers.reset();
    cleanup();
  }
});

test('two asked for one after the other are answered each for itself, whichever is first', async () => {
  const page = late(got());
  pressOn('boxes-1');
  pressOn('boxes-2');
  await page.answer(1);
  assert.deepEqual([said(), ticks()], ['Item 2 added', ['boxes-2']]);
  await page.answer(0, { whyNot: LOCKED });
  assert.deepEqual([said(), ticks(), note('boxes-1')], [`Item 1, ${LOCKED}`, ['boxes-2'], LOCKED], 'the one that was added is still so');
});

test('the answer is said when the browser has closed meanwhile: that it was added, and that it was not', async () => {
  for (const [answer, words] of [[undefined, 'Item 1 added'], [{ whyNot: LOCKED }, `Item 1, ${LOCKED}`], [false, '']] as const) {
    const page = late(got(), {}, false);
    key(tile('boxes-1'), 'Enter');
    assert.deepEqual([q('.pu-librarybrowser'), said()], [null, '']);
    await page.answer(0, answer);
    assert.equal(said(), words);
    cleanup();
  }
});

test('no, with a reason: no tick; why not stands over its picture and in the foot for four seconds and is said once, at once or late', async () => {
  for (const when of ['at once', 'late']) {
    const g = got();
    let page: ReturnType<typeof late> | null = null;
    if (when === 'late') page = late(g);
    else mount(h(Page, { got: g, stays: true, answer: () => ({ whyNot: LOCKED }) }));
    quiet();
    act(() => tile('boxes-1').focus());
    const before = foot();
    assert.match(before!, /^EnterAdd/);
    mock.timers.enable({ apis: ['setTimeout'] });
    pressOn('boxes-1');
    if (page) {
      assert.deepEqual([said(), note('boxes-1'), foot()], ['', undefined, before], 'nothing until it is known');
      await page.answer(0, { whyNot: LOCKED });
    }
    assert.deepEqual([said(), ticks(), note('boxes-1')], [`Item 1, ${LOCKED}`, [], LOCKED], when);
    assert.equal(all('.pu-librarybrowser__note').length, 1, `${when}: on that tile alone`);
    assert.ok(foot()!.startsWith(LOCKED) && !foot()!.includes('Enter'), when);
    assert.equal(tile('boxes-1').querySelector('.pu-librarybrowser__acts .pu-button')!.getAttribute('aria-disabled'), null, 'it is not off: it may be asked for again');
    quiet();
    act(() => mock.timers.tick(3990));
    assert.equal(note('boxes-1'), LOCKED);
    act(() => mock.timers.tick(20));
    assert.deepEqual([note('boxes-1'), foot(), said()], [undefined, before, '']);
    mock.timers.reset();
    cleanup();
  }
});

test('no, without one: the tile and the foot are as they were, and nothing is said', async () => {
  const page = late(got());
  act(() => tile('boxes-1').focus());
  pressOn('boxes-1');
  const before = [tile('boxes-1').outerHTML, foot()];
  await page.answer(0, false);
  assert.deepEqual([tile('boxes-1').outerHTML, foot(), said()], [...before, '']);
});

test('an answer that never comes leaves the tile as it was', () => {
  late(got());
  act(() => tile('boxes-1').focus());
  const before = [tile('boxes-1').outerHTML, foot()];
  mock.timers.enable({ apis: ['setTimeout'] });
  pressOn('boxes-1');
  act(() => mock.timers.tick(60_000));
  assert.deepEqual([tile('boxes-1').outerHTML, foot(), said()], [...before, '']);
});

test('one that fails is the application’s to hear of: the browser does not take its failure', () => {
  const given: unknown[][] = [];
  mount(h(Page, { got: got(), stays: true, answer: () => ({ then: (...both: unknown[]) => void given.push(both) }) }));
  pressOn('boxes-1');
  assert.deepEqual([given.length, given[0]!.length, ticks(), typeof given[0]![0]], [1, 1, [], 'function']);
});

test('asked for again, what was said of the last time is over: a yes stands alone', async () => {
  const page = late(got());
  pressOn('boxes-1');
  await page.answer(0, { whyNot: LOCKED });
  assert.equal(note('boxes-1'), LOCKED);
  pressOn('boxes-1');
  assert.equal(note('boxes-1'), undefined, 'the answer to this one is not there yet');
  await page.answer(1);
  assert.deepEqual([ticks(), note('boxes-1')], [['boxes-1'], undefined]);
});

test('large, why not stands beside Add for four seconds, in the window and under a finger, and Add stays on', async () => {
  for (const touch of [false, true]) {
    const waiting: ((answer: unknown) => void)[] = [];
    const g = got();
    mount(h(Page, { got: g, stays: true, touch, answer: () => new Promise((resolve) => waiting.push(resolve)) }));
    quiet();
    press(touch ? tile('boxes-1').querySelector('.pu-librarybrowser__well')! : tile('boxes-1').querySelector('.pu-librarybrowser__name')!);
    const beside = (): string | undefined => q('.pu-librarybrowser__detailsfoot .pu-librarybrowser__why')?.textContent;
    const add = (): Element => all('.pu-librarybrowser__detailsfoot button').at(-1)!;
    mock.timers.enable({ apis: ['setTimeout'] });
    press(add(), { clientX: (at += 40) });
    assert.deepEqual([g.added.length, beside(), said()], [1, undefined, '']);
    await act(async () => waiting[0]!({ whyNot: LOCKED }));
    assert.deepEqual([beside(), said(), add().getAttribute('aria-disabled')], [LOCKED, `Item 1, ${LOCKED}`, null]);
    act(() => mock.timers.tick(4010));
    assert.equal(beside(), undefined);
    mock.timers.reset();
    cleanup();
    quiet();
  }
});
