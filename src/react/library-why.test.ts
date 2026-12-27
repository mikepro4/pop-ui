// LibraryBrowser's things that cannot be added now (`whyNot`): drawn, looked at and found as any other; asked for, nothing
// is added and why not is said once, where it was asked: over the picture, beside Add in the details, in the menu, in the
// foot. The reason follows the application while the browser is open.
import { dom } from './dom.test-helper.ts';
import { act, createElement as h, useState, type ReactNode } from 'react';
import { afterEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { all, BOXES, field, got, item, key, Page, q, quiet, said, tile, type, type Got, type Props } from './library-page.test-helper.ts';
import { cleanup, hover, mount, press, rightClick } from './render.test-helper.ts';
import type { LibraryItem } from './library-browser.ts';

// Under a finger a library is a sheet where the window is a phone’s, as this one is. (A tablet’s: library-tablet.test.ts.)
dom.innerWidth = 390;

afterEach(() => {
  cleanup();
  quiet();
  mock.timers.reset();
});

const WHY = 'Choose a layer first';
const FEW = [item(1, 'soft'), item(2, 'soft'), item(3, 'hard')];
/** Of the first alone. */
const first = (it: LibraryItem): string | null => (it.id === 'boxes-1' ? WHY : null);
const show = (g: Got, more: Props = {}, touch = false) => mount(h(Page, { got: g, touch, more: { items: FEW, whyNot: first, ...more } }));

const note = (id = 'boxes-1'): string | undefined => tile(id).querySelector('.pu-librarybrowser__note')?.textContent;
const well = (id: string): HTMLElement => tile(id).querySelector('.pu-librarybrowser__well')!;
const details = (): HTMLElement | null => q('.pu-librarybrowser__details');
const beside = (): string | undefined => q('.pu-librarybrowser__detailsfoot .pu-librarybrowser__why')?.textContent;
const foot = (): string | undefined => q('.pu-librarybrowser__keys')?.textContent;
const buttons = (): HTMLButtonElement[] => all('.pu-librarybrowser__detailsfoot button') as HTMLButtonElement[];
const reasonOf = (el: Element): string | undefined => dom.document.getElementById(el.getAttribute('aria-describedby') ?? '')?.textContent;

test('it is drawn, plays under the pointer, is found and looked at as any other, and a screen reader is told why', () => {
  const live = new Map<string, boolean>();
  show(got(), { renderPicture: (it, state) => { live.set(it.id, state.live); return h('i'); } });
  hover(tile('boxes-1'));
  assert.equal(live.get('boxes-1'), true);
  assert.equal(tile('boxes-1').getAttribute('aria-disabled'), null, 'it can be looked at');
  assert.match(tile('boxes-1').getAttribute('aria-describedby')!.split(' ').map((id) => dom.document.getElementById(id)!.textContent).join(', '), /Choose a layer first, Box 1/);
  assert.equal(note(), undefined, 'nothing is over its picture until it is asked for');
  const add = tile('boxes-1').querySelector('.pu-librarybrowser__acts .pu-button')!;
  assert.deepEqual([add.getAttribute('aria-disabled'), reasonOf(add)], ['true', WHY], 'its Add under the pointer is off, and says why');
  assert.equal(tile('boxes-2').querySelector('.pu-librarybrowser__acts .pu-button')!.getAttribute('aria-disabled'), null);
  type(field(), 'item 1');
  assert.ok(tile('boxes-1') !== null, 'found');
  key(tile('boxes-1'), ' ');
  assert.ok(details() !== null, 'Space shows it large');
});

test('asked for by a press, by its Add and by ↵, it is not added: no tick, and why is said once, over its picture for four seconds', () => {
  const ways: readonly (readonly [string, () => void])[] = [
    ['a press on it', () => press(well('boxes-1'))],
    ['its Add', () => press(tile('boxes-1').querySelector('.pu-librarybrowser__acts .pu-button')!)],
    ['↵', () => void key(tile('boxes-1'), 'Enter')],
    ['⇧ ↵', () => void key(tile('boxes-1'), 'Enter', { shiftKey: true })],
  ];
  for (const [name, ask] of ways) {
    const g = got();
    show(g, { onAdd: (it) => void g.added.push([it.id, false]) });
    mock.timers.enable({ apis: ['setTimeout'] });
    ask();
    act(() => mock.timers.tick(100));
    assert.deepEqual(g.added, [], name);
    assert.equal(note(), WHY, name);
    assert.equal(said(), `Item 1, ${WHY}`, name);
    assert.equal(q('.pu-librarybrowser__tick'), null);
    act(() => mock.timers.tick(3800));
    assert.equal(note(), WHY);
    act(() => mock.timers.tick(200));
    assert.equal(note(), undefined, `${name}: gone after four seconds`);
    mock.timers.reset();

    press(well('boxes-2'));
    assert.deepEqual(g.added, [['boxes-2', false]], 'the one beside it is added');
    assert.equal(note('boxes-2'), undefined);
    cleanup();
    quiet();
  }
});

test('a double press says it once; asked again later, it is said again and stands four seconds from then', () => {
  let asked = 0;
  show(got());
  mock.timers.enable({ apis: ['setTimeout'] });
  const at = { clientX: 300, clientY: 300 };
  const clicks = (event: Event): void => void ((event.target as Element).closest('[data-item]') && (asked += 1));
  dom.document.body.addEventListener('click', clicks);
  press(well('boxes-1'), at);
  press(well('boxes-1'), at);
  dom.document.body.removeEventListener('click', clicks);
  assert.equal(asked, 1, 'the second press of the two reaches nothing');
  act(() => mock.timers.tick(3000));
  press(well('boxes-1'), { clientX: 400, clientY: 300 });
  act(() => mock.timers.tick(3000));
  assert.equal(note(), WHY);
  act(() => mock.timers.tick(1000));
  assert.equal(note(), undefined);
});

test('its menu’s two Adds are off and say why; its details are not', () => {
  show(got());
  rightClick(tile('boxes-1'));
  const line = (name: string): HTMLElement => all('.pu-menu__line').find((l) => l.querySelector('.pu-menu__word')?.textContent === name)!;
  for (const name of ['Add', 'Add and keep open']) {
    assert.equal(line(name).getAttribute('aria-disabled'), 'true', name);
    assert.equal(reasonOf(line(name)), WHY, name);
  }
  assert.equal(line('Details').getAttribute('aria-disabled'), null);
});

test('large, its Add is off with why beside it: in the window, and under a finger, whose tap shows it', () => {
  for (const touch of [false, true]) {
    const g = got();
    show(g, {}, touch);
    press(touch ? well('boxes-1') : tile('boxes-1').querySelector<HTMLElement>('.pu-librarybrowser__name')!);
    assert.ok(details() !== null);
    const add = buttons().at(-1)!;
    assert.equal(add.getAttribute('aria-disabled'), 'true');
    assert.equal(reasonOf(add), WHY);
    assert.equal(beside(), WHY);
    press(add);
    key(details()!, 'Enter');
    assert.deepEqual(g.added, []);
    assert.equal(said(), `Item 1, ${WHY}`);
    assert.ok(details() !== null, 'and it stays');
    cleanup();
    quiet();
  }
});

test('the foot says why in the place of ↵ Add for the tile in hand, and ↵ Add for one that can be added', () => {
  show(got());
  act(() => tile('boxes-1').focus());
  assert.match(foot()!, /^Choose a layer first/);
  assert.ok(!foot()!.includes('Enter'));
  assert.match(foot()!, /Details.*Close/);
  key(tile('boxes-1'), 'ArrowRight');
  assert.match(foot()!, /Add/);
  assert.ok(!foot()!.includes(WHY));
});

test('the reason follows the application while the browser is open: it goes from the tile, the details, the foot, and the thing is added', () => {
  const g = got();
  let choose = (_: string | null): void => {};
  const Editor = (): ReactNode => {
    const [why, setWhy] = useState<string | null>(WHY);
    choose = (next) => act(() => setWhy(next));
    return h(Page, { got: g, stays: true, more: { items: FEW, whyNot: () => why } });
  };
  mount(h(Editor));
  press(well('boxes-1'));
  assert.equal(note(), WHY);
  assert.equal(all('.pu-librarybrowser__note').length, 1, 'of the one that was asked for, whatever else has the same reason');
  choose('This layer is locked');
  assert.equal(note(), undefined, 'what was said is no longer so');
  press(well('boxes-1'), { clientX: 700, clientY: 20 });
  assert.equal(note(), 'This layer is locked');
  choose(null);
  assert.equal(note(), undefined);
  act(() => tile('boxes-1').focus());
  assert.match(foot()!, /Add/);
  choose(WHY);
  press(tile('boxes-1').querySelector<HTMLElement>('.pu-librarybrowser__name')!);
  assert.equal(beside(), WHY);
  choose(null);
  assert.equal(beside(), undefined);
  press(buttons().at(-1)!);
  assert.deepEqual(g.added, [['boxes-1', false]]);
});

test('only the tiles that are drawn are asked of', () => {
  const asked = new Set<string>();
  show(got(), { items: BOXES, whyNot: (it) => { asked.add(it.id); return null; } });
  assert.ok(asked.size > 0 && asked.size < 60, `${asked.size} of 200`);
});

test('a thing that is heard still plays; its own Add, off, plays nothing and says why', () => {
  for (const touch of [false, true]) {
    const g = got();
    const played: (string | null)[] = [];
    show(g, { kinds: [{ id: 'boxes', label: 'Boxes', plays: true }], onPlay: (it) => void played.push(it?.id ?? null) }, touch);
    const take = tile('boxes-1').querySelector('.pu-librarybrowser__take')!;
    assert.deepEqual([take.getAttribute('aria-disabled'), reasonOf(take)], ['true', WHY]);
    press(take);
    assert.deepEqual([played, g.added, note()], [[], [], WHY]);
    press(well('boxes-1'), { clientX: 900, clientY: 9 });
    assert.deepEqual(played, ['boxes-1']);
    cleanup();
  }
});

test('what only opens something is not opened, and says why there, under a finger too', () => {
  for (const touch of [false, true]) {
    const g = got();
    show(g, { items: [{ ...FEW[0]!, opens: true }, FEW[1]!] }, touch);
    press(well('boxes-1'));
    assert.deepEqual([g.added, details(), note()], [[], null, WHY]);
    cleanup();
  }
});

test('in a list and in a row of small starts, where the picture is small, it is said over the whole tile, its words and buttons too', () => {
  for (const more of [{ view: 'list' }, { groups: [{ id: 'soft', label: 'Soft', view: 'compact' }] }] as const) {
    show(got(), more);
    press(well('boxes-1'));
    const over = tile('boxes-1').querySelector(':scope > .pu-librarybrowser__note')!;
    assert.equal(over.textContent, WHY);
    // After them, so it is drawn over them.
    assert.ok(over.previousElementSibling!.classList.contains('pu-librarybrowser__meta'));
    cleanup();
  }
});

test('another button of the details that is off says why at its press and at its key, for four seconds, in the place of Add’s own', () => {
  const g = got();
  const done: string[] = [];
  show(g, { actions: () => [{ id: 'put', label: 'Put on', keys: 'P', disabled: 'It takes no picture', onSelect: () => void done.push('put') }] });
  press(tile('boxes-1').querySelector<HTMLElement>('.pu-librarybrowser__name')!);
  mock.timers.enable({ apis: ['setTimeout'] });
  assert.equal(beside(), WHY);
  press(buttons()[0]!);
  assert.equal(beside(), 'It takes no picture');
  act(() => mock.timers.tick(4000));
  assert.equal(beside(), WHY);
  key(details()!, 'p');
  assert.equal(beside(), 'It takes no picture');
  act(() => mock.timers.tick(100));
  assert.equal(said(), 'Item 1, It takes no picture');
  assert.deepEqual(done, []);
});
