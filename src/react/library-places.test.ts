// LibraryBrowser, what its first consumer found missing: the open kind's groups as chips under the search, in every
// form; a search of every kind or inside the open one; the popover's title and foot; the thing that is on now, where the
// browser opens; where the grid starts when the kind, the group or the view changes, and the tile in hand; heads of
// unequal height, dense and compact groups; a hundred thousand items. What is pressed: library-presses.test.ts.
import { dom, turkishBrowser } from './dom.test-helper.ts';
import { focusables } from './focus.ts';
import { BOXES, KINDS, Page, RINGS, active, all, chips, chosen, field, got, heights, inView, item, key, q, room, scrollTo, scroller, tile, type, watchedSizes, type Props } from './library-page.test-helper.ts';
import { cleanup, mount, press, typeKey } from './render.test-helper.ts';
import { same } from './safe-assert.test-helper.ts';
import { afterEach, beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, Fragment, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { byWords, rowsOf, sectionsOf, walk, type LibraryGroup, type LibraryItem } from './library-browser.ts';
import { learn, NO_HEIGHTS, placesOf, type Heights } from './library-window.ts';

// Under a finger a library is a sheet where the window is a phone’s, as this one is. (A tablet’s: library-tablet.test.ts.)
dom.innerWidth = 390;

// ⌘ is pressed here: the page is a Mac's.
beforeEach(() => dom.document.documentElement.setAttribute('data-os', 'mac'));
afterEach(() => cleanup());

// ------------------------------------------------------------------------------------------------------- the chips

test('the open kind’s groups are chips under the search, one chosen: a press tells which, the items are the consumer’s', () => {
  const g = got();
  mount(h(Page, { got: g, more: { tools: h('b', { id: 'sort' }) } }));
  const bar = q('.pu-librarybrowser__bar [role="radiogroup"]')!;
  assert.equal(bar.getAttribute('aria-label'), 'Groups');
  assert.ok(bar.hasAttribute('data-scroll'), 'one line that scrolls');
  assert.deepEqual(chips().map((c) => c.getAttribute('aria-label')), ['All, 200', 'Soft, 100', 'Hard, 100']);
  assert.equal(chosen(), 'All');
  press(chips()[2]!);
  assert.deepEqual(g.groups, ['hard']);
  assert.equal(chosen(), 'Hard');
  assert.equal(q('[role="gridcell"]')?.getAttribute('data-item'), 'boxes-101');
  const order = [...q('.pu-librarybrowser__bar')!.children];
  assert.ok(order[0]!.contains(bar) && order[1]!.contains(q('#sort')) && order[2] === q('.pu-librarybrowser__views'), 'the consumer’s control at the line’s end, before the views');
});

test('a kind with no groups has no chips; one kind whose groups are chips has no row of kinds over them', () => {
  mount(h(Page, { got: got(), startKind: 'rings' }));
  assert.equal(chips().length, 0);
  cleanup();
  mount(h(Page, { got: got(), more: { form: 'popover', kinds: KINDS.slice(0, 1) } }));
  assert.equal(chips().length, 3);
  assert.equal(all('[role="radiogroup"]').length, 1);
});

/** The names of the heads, each with its count. */
const heads = () => all('.pu-librarybrowser__group').map((g) => [...g.querySelectorAll('span')].slice(0, 2).map((x) => x.textContent).join(' '));

test('a name is said once: one kind is no row of kinds, and one head called as the kind or the chosen chip is not written', () => {
  const show = (more: object, touch = false) => (cleanup(), mount(h(Page, { got: got(), touch, startKind: 'rings', more })));
  for (const [form, touch] of [['window', true], ['popover', false]] as const) {
    show({ form, kinds: KINDS.slice(1) }, touch);
    assert.equal(all('.pu-librarybrowser__chips').length, 0, form);
  }
  const RINGS_IN = (label: string, more: object = {}) => ({ items: [item(1, 'r', 'rings')], groups: [{ id: 'r', label, ...more }] });
  show(RINGS_IN('Rings'));
  assert.deepEqual([heads(), q('[data-item="rings-1"]') !== null], [[], true]);
  show({ items: [item(1, 'soft')], groups: HEADS.map((g) => ({ ...g, label: 'Soft' })), kind: 'boxes', group: 'soft' });
  assert.deepEqual(heads(), []);
  for (const [more, wanted] of [[RINGS_IN('Large'), ['Large 1']], [RINGS_IN('Rings', { about: 'Drawn by hand' }), ['Rings 1']], [{ ...RINGS_IN('Rings'), defaultQuery: 'item' }, ['Rings 1']], [{ ...RINGS_IN('Rings'), items: [] }, []]] as const) {
    show(more);
    assert.deepEqual(heads(), wanted);
  }
});

test('while a window’s things come their places fill it; a popover, as high as what is in it, has two rows of them', () => {
  const places = (form: 'window' | 'popover') => (cleanup(), mount(h(Page, { got: got(), startKind: 'rings', more: { form, loading: true, items: [] } })), all('.pu-librarybrowser__tile--coming').length);
  assert.deepEqual([places('window') >= 4 * 6, q('.pu-librarybrowser__grid')!.hasAttribute('data-fills')], [true, true]);
  assert.deepEqual([places('popover'), q('.pu-librarybrowser__grid')!.hasAttribute('data-fills')], [6, false]);
});
const HEADS: LibraryGroup[] = [{ id: 'soft', label: 'Soft ones' }, { id: 'hard', label: 'Hard ones' }];

for (const [form, touch] of [['window', false], ['popover', false], ['window', true], ['popover', true]] as const) {
  const where = `${form}${touch ? ', a finger' : ''}`;
  test(`a search of every kind, the default: the chips are away while a query is typed, what is found is headed by kind (${where})`, () => {
    mount(h(Page, { got: got(), touch, more: { form, groups: HEADS, defaultQuery: 'item 12' } }));
    assert.equal(chips().length, 0);
    assert.deepEqual(heads(), ['Boxes 12']);
  });

  test(`a search inside the open kind: the chips stand, one may be pressed with the query typed, the heads are the consumer’s (${where})`, () => {
    const g = got();
    mount(h(Page, { got: g, touch, more: { form, searchIn: 'kind', groups: HEADS, defaultQuery: 'item 12' } }));
    assert.equal(chosen(), 'All');
    // 12 of the soft; 112 and 120 to 129 of the hard.
    assert.deepEqual(heads(), ['Soft ones 1', 'Hard ones 11']);
    press(chips()[2]!);
    assert.deepEqual([chosen(), field().value, heads()], ['Hard', 'item 12', ['Hard ones 11']]);
    assert.deepEqual(g.groups, ['hard']);
  });
}

test('a search inside the kind that finds nothing says so of here; the consumer’s way to search every kind gives the keyboard back to the search', () => {
  function Both(): ReactNode {
    const [searchIn, set] = useState<'all' | 'kind'>('kind');
    const everywhere = searchIn === 'all';
    return h(Page, { got: got(), more: { searchIn, query: 'round', ...(everywhere ? { items: [...BOXES, { id: 'rings-0', kind: 'rings', name: 'Round one' }] } : {}), empty: (query: string) => (everywhere ? null : h('button', { id: 'every', type: 'button', onClick: () => set('all') }, `Search every kind for ${query}`)) } });
  }
  mount(h(Both));
  assert.equal(q('.pu-librarybrowser__nothing')?.textContent, 'Nothing here is called “round”.');
  assert.equal(chips().length, 3, 'the chips stand: another may hold it');
  act(() => q('#every')!.focus());
  press(q('#every')!);
  assert.deepEqual([heads(), chips().length], [['Rings 1'], 0]);
  same(active(), field(), 'the button is gone, and the keyboard is not on the page');
});

test('inside the kind the best match stands first in each group, as in each kind', () => {
  const items = [item(1, 'a'), { ...item(2, 'a'), name: 'Big Item' }, { ...item(3, 'b'), name: 'Big Item' }, item(4, 'b')];
  const ids = (inKind: boolean) => sectionsOf(items, 'item', KINDS, [{ id: 'b', label: 'B' }, { id: 'a', label: 'A' }], byWords, inKind).map((s) => [s.label, s.items.map((x) => x.id.slice(6)).join()]);
  assert.deepEqual(ids(true), [['B', '4,3'], ['A', '1,2']]);
  assert.deepEqual(ids(false), [['Boxes', '1,4,2,3']]);
  assert.deepEqual(sectionsOf(items, 'big', KINDS, undefined, byWords, true).map((s) => [s.label, s.items.length]), [[undefined, 2]], 'no groups, no heads');
});

test('a search reads words as the package’s others do, in a browser of any language: with no case and no accents, an ı as an i', (t) => {
  const names = ['Écru', 'IBM', 'Inter', 'Işık', 'İnce'];
  // Things of their own each time: what a name comes to is kept with it.
  const found = (query: string) => sectionsOf(names.map((name, i) => ({ ...item(i), name, about: 'Zürich' })), query, KINDS, undefined, byWords, true)[0]!.items.map((x) => x.name).join();
  const answers = [['ibm', 'IBM'], ['INTER', 'Inter'], ['ışık', 'Işık'], ['isik', 'Işık'], ['ISIK', 'Işık'], ['ince', 'İnce'], ['ecru zurich', 'Écru'], ['I', 'IBM,Inter,Işık,İnce,Écru']];
  for (const [query, name] of answers) assert.equal(found(query!), name, query);
  t.after(turkishBrowser());
  for (const [query, name] of answers) assert.equal(found(query!), name, `${query}, in a Turkish browser`);
});

test('left to itself the browser keeps the group: the first of the kind, then the one pressed', () => {
  const groups: string[] = [];
  mount(h(Page, { got: got(), more: { group: undefined, onGroup: (x: string) => void groups.push(x) } as unknown as Props }));
  assert.equal(chosen(), 'All');
  press(chips()[1]!);
  assert.deepEqual([chosen(), groups], ['Soft', ['soft']]);
});

test('two hundred groups in the strip give no warning: the search is beside them', (t) => {
  const warned = t.mock.method(console, 'warn', () => {});
  mount(h(Page, { got: got(), more: { kinds: [{ id: 'boxes', label: 'Boxes', groups: Array.from({ length: 200 }, (_, i) => ({ id: `g${i}`, label: `Group ${i}` })) }] } }));
  assert.equal(chips().length, 200);
  assert.equal(warned.mock.callCount(), 0);
});

// ------------------------------------------------------------------------------------------------- the popover's ends

test('the popover has a title with one Close, and the consumer’s foot; the names have the whole line', () => {
  const g = got();
  mount(h(Page, { got: g, more: { form: 'popover', title: 'Pick a box', foot: h('b', { id: 'mine' }) } }));
  assert.equal(q('.pu-popover__title')?.textContent, 'Pick a box');
  assert.equal(all('.pu-popover [aria-label="Close"]').length, 1);
  assert.ok(q('.pu-librarybrowser__foot')!.contains(q('#mine')));
  assert.ok(q('.pu-librarybrowser__keys') === null, 'no keys written there');
  assert.ok(q('.pu-librarybrowser__acts') === null, 'nothing keeps room beside the name');
  cleanup();
  mount(h(Page, { got: got(), more: { form: 'popover' } }));
  assert.equal(all('.pu-popover [aria-label="Close"]').length, 1, 'with no title, beside the search as before');
  assert.ok(q('.pu-popover__head') === null && q('.pu-librarybrowser__foot') === null);
});

test('under a finger the foot is there too, and the title is the sheet’s', () => {
  for (const form of ['window', 'popover'] as const) {
    mount(h(Page, { got: got(), touch: true, more: { form, title: 'Pick a box', foot: h('b', { id: 'mine' }) } }));
    assert.equal(q('.pu-sheet__title')?.textContent, 'Pick a box');
    assert.ok(q('.pu-librarybrowser__foot #mine') !== null, form);
    assert.ok(!field().matches(':focus'), `${form}: the phone’s keyboard is not raised`);
    cleanup();
  }
});

// ------------------------------------------------------------------------------------------------- the thing that is on

test('what is on now has aria-current and a ring, and the browser opens at it: its group chosen, its row in view, in hand', () => {
  for (const form of ['window', 'popover'] as const) {
    const g = got();
    mount(h(Page, { got: g, more: { form, current: 'boxes-150' } }));
    assert.deepEqual(g.groups, ['hard'], 'its group, from the item, asked for once');
    assert.equal(chosen(), 'Hard');
    assert.equal(tile('boxes-150').getAttribute('aria-current'), 'true');
    assert.ok(tile('boxes-150').hasAttribute('data-current'));
    assert.equal(all('[data-item][aria-current]').length, 1);
    assert.ok(inView('boxes-150'), `${form}: at ${scroller().scrollTop}`);
    same(active(), field(), 'the search has the keyboard');
    typeKey(field(), 'ArrowDown');
    same(active(), tile('boxes-150'));
    cleanup();
  }
});

test('a place names the kind and the group of a thing not among the items yet', () => {
  const g = got();
  mount(h(Page, { got: g, startKind: 'rings', more: { current: { id: 'boxes-190', kind: 'boxes', group: 'hard' } } }));
  assert.deepEqual([g.kinds, g.groups], [['boxes'], ['hard']]);
  assert.ok(inView('boxes-190'));
});

test('a consumer that opens the kind a moment after it is asked: the browser opens there all the same', () => {
  const m = mount(h(Page, { got: got(), more: { kind: 'rings', group: null, items: RINGS, current: { id: 'boxes-190', kind: 'boxes' } } }));
  assert.ok(tile('rings-1'));
  m.render(h(Page, { got: got(), more: { kind: 'boxes', group: 'all', items: BOXES, current: { id: 'boxes-190', kind: 'boxes' } } }));
  assert.ok(inView('boxes-190'), `at ${scroller().scrollTop}`);
  assert.equal(q('.pu-librarybrowser__grid [data-item][tabindex="0"]')?.getAttribute('data-item'), 'boxes-190');
});

test('typing or choosing lets the thing that is on go: a search, a group, an option of a filter start at the top, though the thing comes only then', () => {
  const filters = [{ id: 'made', label: 'Made of', options: [{ id: 'any', label: 'Anything' }, { id: 'words', label: 'Words' }] }];
  const kinds = KINDS.map((kind) => (kind.id === 'boxes' ? { ...kind, filters } : kind));
  const ways = {
    typed: () => {
      act(() => field().focus());
      type(field(), 'item');
    },
    'a group': () => press(chips()[1]!),
    'an option': () => press(all('.pu-librarybrowser__filters .pu-chips__chip')[1]!),
    'left alone': () => {},
  };
  for (const [how, does] of Object.entries(ways)) {
    const m = mount(h(Page, { got: got(), more: { kinds, current: 'boxes-150', items: BOXES.slice(0, 100) } }));
    does();
    m.render(h(Page, { got: got(), more: { kinds, current: 'boxes-150', items: BOXES } }));
    assert.equal(scroller().scrollTop === 0, how !== 'left alone', `${how}: at ${scroller().scrollTop}`);
    cleanup();
  }
});

test('a group the open kind does not have is not asked for', () => {
  const g = got();
  mount(h(Page, { got: g, more: { current: { id: 'boxes-3', group: 'nowhere' } } }));
  assert.ok(inView('boxes-3'));
  cleanup();
  mount(h(Page, { got: g, more: { current: 'x', items: [{ ...item(1, 'nowhere'), id: 'x' }] } }));
  assert.deepEqual(g.groups, []);
});

test('opened at the thing that is on, a person’s scroll is theirs; another thing on moves the ring alone', () => {
  const m = mount(h(Page, { got: got(), startGroup: 'soft', more: { current: 'boxes-90' } }));
  assert.ok(inView('boxes-90'));
  scrollTo(0);
  m.render(h(Page, { got: got(), startGroup: 'soft', more: { current: 'boxes-1' } }));
  assert.equal(scroller().scrollTop, 0);
  assert.ok(tile('boxes-1').hasAttribute('data-current'));
  m.render(h(Page, { got: got(), startGroup: 'soft', more: { current: 'boxes-60' } }));
  assert.equal(scroller().scrollTop, 0, 'it is opened there, not dragged there');
});

// ------------------------------------------------------------------------------------------------ where the grid starts

test('another kind or group starts at the top; with a tile in hand, on its first tile', () => {
  const g = got();
  mount(h(Page, { got: g, startGroup: 'soft' }));
  scrollTo(4000);
  press(chips()[2]!);
  assert.equal(scroller().scrollTop, 0, 'a group');
  scrollTo(3000);
  press(all('.pu-librarybrowser__kind')[1]!);
  assert.equal(scroller().scrollTop, 0, 'a kind');
  typeKey(field(), 'ArrowDown');
  typeKey(active()!, 'End');
  same(active(), tile('rings-40'));
  typeKey(active()!, '1');
  assert.deepEqual(g.kinds, ['rings', 'boxes']);
  assert.equal(scroller().scrollTop, 0);
  same(active(), tile('boxes-1'), 'the keyboard is on the first tile, not on the page');
  cleanup();
  const m = mount(h(Page, { got: g }));
  typeKey(field(), 'ArrowDown');
  for (let i = 0; i < 5; i += 1) typeKey(active()!, 'ArrowRight');
  const sixth = tile('boxes-6');
  m.render(h(Page, { got: g, more: { group: 'soft', items: BOXES.slice(0, 100) } }));
  same(tile('boxes-6'), sixth, 'the tile in hand is there still, the same element');
  same(active(), tile('boxes-1'), 'and the keyboard on the first');
  // Another view keeps the tile in hand in view, though not into another place.
  for (let i = 0; i < 12; i += 1) typeKey(active()!, 'ArrowDown');
  key(active()!, '3', { metaKey: true });
  assert.ok(scroller().scrollTop > 0);
  m.render(h(Page, { got: g, more: { group: 'hard', items: BOXES.slice(100) } }));
  assert.equal(scroller().scrollTop, 0);
  same(active(), tile('boxes-101'));
});

test('the same search of every kind, where it was inside one, is another place: it starts at the top, and closes the details', () => {
  const at = (searchIn: 'all' | 'kind') => h(Page, { got: got(), more: { searchIn, query: 'item' } });
  const m = mount(at('kind'));
  scrollTo(3000);
  assert.ok(scroller().scrollTop > 0);
  m.render(at('all'));
  assert.equal(scroller().scrollTop, 0);
  typeKey(field(), 'ArrowDown');
  typeKey(active()!, ' ');
  assert.ok(q('[role="region"]') !== null);
  m.render(at('kind'));
  assert.ok(q('[role="region"]') === null);
});

test('a kind with nothing there yet: the grid keeps the keys, and gives them to the first tile as it comes', () => {
  const g = got();
  const m = mount(h(Page, { got: g }));
  typeKey(field(), 'ArrowDown');
  m.render(h(Page, { got: g, more: { kind: 'rings', items: [], loading: true } }));
  same(active(), q('[role="grid"]'));
  key(active()!, '2', { metaKey: true });
  assert.equal(q('[role="grid"]')!.getAttribute('data-view'), 'dense', 'its keys are heard');
  m.render(h(Page, { got: g, more: { kind: 'rings', items: RINGS } }));
  same(active(), tile('rings-1'));
});

test('⇥ from the grid that holds the keys with no stop after it goes to the first of the window, never out of it', () => {
  const m = mount(h(Page, { got: got() }));
  typeKey(field(), 'ArrowDown');
  m.render(h(Page, { got: got(), more: { kind: 'rings', items: [], loading: true } }));
  same(active(), q('[role="grid"]'));
  assert.ok(key(active()!, 'Tab').defaultPrevented);
  same(active(), focusables(q('.pu-librarybrowser__sheet')!)[0]);
});

test('another view keeps the tile in hand, in hand and in view, again and again; with none it starts at the top', () => {
  mount(h(Page, { got: got() }));
  typeKey(field(), 'ArrowDown');
  for (let i = 0; i < 25; i += 1) typeKey(active()!, 'ArrowDown');
  const id = active()!.getAttribute('data-item')!;
  assert.equal(id, 'boxes-101');
  for (const view of ['2', '3', '1', '3']) {
    key(active()!, view, { metaKey: true });
    same(active(), tile(id), `⌘ ${view}`);
    assert.ok(inView(id), `⌘ ${view}: in view`);
  }
  cleanup();
  mount(h(Page, { got: got() }));
  scrollTo(4000);
  press(all('.pu-librarybrowser__views button')[1]!);
  assert.equal(scroller().scrollTop, 0);
});

test('items that come above what is seen, or heads that turn out taller, leave it where it was', () => {
  const list = (from: number) => Array.from({ length: 400 - from }, (_, i) => item(i + from));
  const m = mount(h(Page, { got: got(), more: { items: list(41), kinds: [{ id: 'boxes', label: 'Boxes' }] } }));
  scrollTo(2510);
  const before = parseFloat(tile('boxes-81').closest<HTMLElement>('.pu-librarybrowser__row')!.style.top) - scroller().scrollTop;
  m.render(h(Page, { got: got(), more: { items: list(1), kinds: [{ id: 'boxes', label: 'Boxes' }] } }));
  assert.equal(parseFloat(tile('boxes-81').closest<HTMLElement>('.pu-librarybrowser__row')!.style.top) - scroller().scrollTop, before);
  assert.equal(scroller().scrollTop, 5010);
});

test('a window made narrower: the tile in hand stays in view, in another row; made lower, it does too', () => {
  const watch = watchedSizes();
  try {
    mount(h(Page, { got: got() }));
    typeKey(field(), 'ArrowDown');
    for (let i = 0; i < 6; i += 1) typeKey(active()!, 'ArrowDown');
    typeKey(active()!, 'ArrowRight');
    const id = active()!.getAttribute('data-item')!;
    assert.equal(id, 'boxes-26');
    // Fewer across, and each card taller.
    Object.assign(heights, { large: 380 });
    room.width = 600;
    watch.changed();
    assert.equal(q('[role="grid"]')!.getAttribute('aria-colcount'), '2');
    same(active(), tile(id));
    assert.ok(inView(id), `two across, its row at ${tile(id).closest<HTMLElement>('.pu-librarybrowser__row')!.style.top}, seen from ${scroller().scrollTop}`);
    room.height = 400;
    watch.changed();
    assert.ok(inView(id), 'lower');
  } finally {
    Object.assign(room, { width: 1132, height: 600 });
    Object.assign(heights, { large: 250 });
    watch.stop();
  }
});

test('a grid taken shorter than it was scrolled to, which a browser scrolls back by itself: what was seen first is seen first', () => {
  const list = Array.from({ length: 400 }, (_, i) => item(i + 1));
  const kinds = [{ id: 'boxes', label: 'Boxes' }];
  const m = mount(h(Page, { got: got(), more: { items: list, kinds } }));
  scrollTo(20000);
  m.render(h(Page, { got: got(), more: { items: list.filter((_, i) => i < 40 || i >= 300), kinds } }));
  assert.equal(scroller().scrollTop, 3750, 'Item 321, in the sixteenth row now');
});

test('a tile in hand that a person scrolls past is not brought back by what is learnt of the rows; from the very top it is kept in view', () => {
  const without = (id: string) => BOXES.filter((x) => x.id !== id);
  const m = mount(h(Page, { got: got() }));
  act(() => tile('boxes-1').focus());
  scrollTo(100);
  m.render(h(Page, { got: got(), more: { items: without('boxes-150') } }));
  assert.equal(scroller().scrollTop, 100);
  scrollTo(0);
  act(() => tile('boxes-9').focus());
  scrollTo(0);
  m.render(h(Page, { got: got(), more: { items: [...Array.from({ length: 8 }, (_, i) => item(i + 501)), ...BOXES] } }));
  same(active(), tile('boxes-9'));
  assert.ok(inView('boxes-9'), 'two rows came above it');
});

// ------------------------------------------------------------------------------------------------ the keyboard, never lost

/** The details are gone, and the grid stands where they stood. */
const gridAgain = (how: string) => assert.ok(q('[role="region"]') === null && !q('[role="grid"]')!.hidden, `${how}: the grid is seen`);

test('the details closed by another kind, another group or their thing gone: the grid is seen, the keyboard on a tile, never on the page', () => {
  for (const form of ['window', 'popover'] as const)
    for (const from of ['the region', 'its Add'] as const) {
      const open = () => {
        const m = mount(h(Page, { got: got(), more: { form } }));
        typeKey(field(), 'ArrowDown');
        for (let i = 0; i < 5; i += 1) typeKey(active()!, 'ArrowRight');
        typeKey(active()!, ' ');
        same(active(), q('[role="region"]'));
        if (from === 'its Add') act(() => all('.pu-librarybrowser__detailsfoot button').at(-1)!.focus());
        return m;
      };
      open();
      typeKey(active()!, '2');
      gridAgain('another kind');
      same(active(), tile('rings-1'), `${form}, ${from}: another kind`);
      cleanup();
      open().render(h(Page, { got: got(), more: { form, group: 'hard', items: BOXES.slice(100) } }));
      gridAgain('another group');
      same(active(), tile('boxes-101'), `${form}, ${from}: another group, from outside`);
      cleanup();
      open().render(h(Page, { got: got(), more: { form, items: BOXES.filter((x) => x.id !== 'boxes-6') } }));
      gridAgain('the thing itself gone');
      same(active(), tile('boxes-7'), `${form}, ${from}: the thing itself gone`);
      cleanup();
      open().render(h(Page, { got: got(), more: { form, items: [] } }));
      gridAgain('all of them gone');
      same(active(), q('[role="grid"]'), `${form}, ${from}: all of them gone`);
      cleanup();
      open().render(h(Page, { got: got(), more: { form, query: 'item 12' } }));
      gridAgain('a search of the application’s');
      same(active(), tile('boxes-12'), `${form}, ${from}: a search of the application’s`);
      cleanup();
    }
});

test('the details whose thing went stay closed when it comes back', () => {
  const m = mount(h(Page, { got: got() }));
  typeKey(field(), 'ArrowDown');
  typeKey(active()!, ' ');
  assert.ok(q('[role="region"]') !== null);
  m.render(h(Page, { got: got(), more: { items: BOXES.slice(1) } }));
  gridAgain('gone');
  m.render(h(Page, { got: got() }));
  gridAgain('back again');
});

test('the details closed by a person’s own press or typing: the grid is seen, and the keyboard is where they put it', () => {
  for (const form of ['window', 'popover'] as const) {
    const open = () => {
      mount(h(Page, { got: got(), more: { form, searchIn: 'kind' } }));
      typeKey(field(), 'ArrowDown');
      typeKey(active()!, ' ');
      assert.ok(q('[role="region"]') !== null && q('[role="grid"]')!.hidden);
    };
    open();
    const chip = chips()[1]!;
    act(() => chip.focus());
    press(chip);
    gridAgain(`${form}, a group’s chip`);
    same(active(), chip);
    cleanup();
    open();
    act(() => field().focus());
    type(field(), 'item 12');
    gridAgain(`${form}, a letter typed`);
    same(active(), field());
    assert.ok(tile('boxes-12') !== undefined);
    cleanup();
  }
});

test('the tile in hand gone: its neighbour is in hand, the next one or the last before it; with nothing left the grid keeps the keys', () => {
  const without = (...ids: number[]) => ({ items: BOXES.filter((_, i) => !ids.includes(i + 1)) });
  const m = mount(h(Page, { got: got() }));
  typeKey(field(), 'ArrowDown');
  for (let i = 0; i < 5; i += 1) typeKey(active()!, 'ArrowRight');
  m.render(h(Page, { got: got(), more: without(6) }));
  same(active(), tile('boxes-7'));
  m.render(h(Page, { got: got(), more: without(6, 7, 8, 9) }));
  same(active(), tile('boxes-10'), 'with those after it');
  typeKey(active()!, 'End');
  m.render(h(Page, { got: got(), more: without(6, 7, 8, 9, 200) }));
  same(active(), tile('boxes-199'), 'the last: the one before it');
  act(() => field().focus());
  m.render(h(Page, { got: got(), more: without(6, 7, 8, 9, 199, 200) }));
  same(active(), field());
  assert.equal(tile('boxes-198').tabIndex, 0, 'the keyboard elsewhere, ↓ and ⇥ still go on from there');
  typeKey(field(), 'ArrowDown');
  m.render(h(Page, { got: got(), more: { items: [] } }));
  same(active(), q('[role="grid"]'));
});

test('a field that takes the keyboard as the tile goes keeps it: in the browser’s foot, or in what the consumer opens over it', () => {
  const late = h('input', { id: 'late', autoFocus: true });
  for (const where of ['foot', 'over'] as const) {
    const page = (then: boolean): ReactNode =>
      h(Fragment, null, then && where === 'over' ? createPortal(late, dom.document.body as unknown as Element) : null, h(Page, { got: got(), more: { ...(then ? { items: BOXES.slice(1) } : {}), foot: then && where === 'foot' ? late : h('i') } }));
    const m = mount(page(false));
    typeKey(field(), 'ArrowDown');
    same(active(), tile('boxes-1'));
    m.render(page(true));
    same(active(), q('#late'), where);
    cleanup();
  }
});

test('the details are read from their top; back from them the grid is where it was, and in another view the thing is in view', () => {
  mount(h(Page, { got: got() }));
  typeKey(field(), 'ArrowDown');
  for (let i = 0; i < 20; i += 1) typeKey(active()!, 'ArrowDown');
  const id = active()!.getAttribute('data-item')!;
  scrollTo(scroller().scrollTop + 130);
  const top = scroller().scrollTop;
  assert.ok(top > 4000);
  typeKey(tile(id), ' ');
  assert.equal(scroller().scrollTop, 0);
  typeKey(active()!, 'Escape');
  assert.equal(scroller().scrollTop, top);
  same(active(), tile(id));
  for (const view of ['2', '1', '3', '1']) {
    // At the foot of what is seen, where the cards of a view with taller ones are taller than is left.
    const row = tile(id).closest<HTMLElement>('.pu-librarybrowser__row')!;
    scrollTo(parseFloat(row.style.top) + row.offsetHeight - room.height);
    typeKey(active()!, ' ');
    key(active()!, view, { metaKey: true });
    typeKey(active()!, 'Escape');
    same(active(), tile(id), `⌘ ${view} in the details`);
    assert.ok(inView(id), `⌘ ${view} in the details, then back: in view`);
  }
});

// ------------------------------------------------------------------------------------------------------------ the rows

test('each head is as tall as it is: no tile under one with a line of about, none apart from one without', () => {
  const groups: LibraryGroup[] = [{ id: 'soft', label: 'Soft', about: 'Rounded' }, { id: 'hard', label: 'Hard' }];
  const items = [item(1, 'soft'), item(2, 'hard'), item(3, 'soft')];
  mount(h(Page, { got: got(), more: { groups, items } }));
  const tops = all('.pu-librarybrowser__row').map((r) => [r.dataset.row, parseFloat(r.style.top)]);
  assert.deepEqual(tops, [['head', 0], ['items', 57], ['head', 307], ['items', 347]]);
});

test('a group’s first row brought into view by the keys is seen with its head', () => {
  const groups: LibraryGroup[] = [{ id: 'soft', label: 'Soft' }, { id: 'hard', label: 'Hard' }];
  mount(h(Page, { got: got(), more: { groups } }));
  typeKey(field(), 'ArrowDown');
  typeKey(active()!, 'End');
  typeKey(active()!, 'Home');
  assert.equal(scroller().scrollTop, 0);
  scrollTo(7000);
  act(() => tile('boxes-105').focus());
  typeKey(active()!, 'ArrowUp');
  same(active(), tile('boxes-101'));
  const topOf = (el: Element) => parseFloat(el.closest<HTMLElement>('.pu-librarybrowser__row')!.style.top) - scroller().scrollTop;
  const head = topOf(all('[data-row="head"]').at(-1)!);
  assert.ok(head >= 0 && head < 10, `its head ${head} px down`);
  room.height = 260;
  try {
    typeKey(active()!, 'ArrowDown');
    typeKey(active()!, 'ArrowUp');
    assert.equal(topOf(active()!), 0, 'with no room for both, the tiles whole');
  } finally {
    room.height = 600;
  }
});

test('heights: a row is as tall as those like it until measured, then its own; another layout measures anew', () => {
  const groups = ['a', 'b', 'c', 'd'].map((id) => ({ id, label: id.toUpperCase(), ...(id === 'b' ? { about: 'x' } : {}) }));
  const rows = rowsOf(sectionsOf([item(1, 'a'), item(2, 'b'), item(3, 'c'), item(4, 'd')], '', [], groups, byWords), 4);
  const guess = () => 10;
  const tops = (heights: Heights) => placesOf(rows, heights, guess);
  assert.deepEqual(tops(NO_HEIGHTS), [0, 10, 20, 30, 40, 50, 60, 70, 80]);
  // The head of C and its row of items: that of D is like them; A's, the first, and B's, with its line, are not.
  const one = learn(NO_HEIGHTS, 'x', [{ ...rows[4]!, height: 40 }, { ...rows[5]!, height: 200 }]);
  assert.deepEqual(tops(one), [0, 10, 210, 220, 420, 460, 660, 700, 900]);
  const two = learn(one, 'x', [{ ...rows[6]!, height: 44 }]);
  assert.deepEqual(tops(two).at(-1), 904, 'D its own');
  assert.ok(learn(two, 'x', [{ ...rows[6]!, height: 44 }, { ...rows[2]!, height: 0 }]) === two, 'nothing new: the same');
  const wide = learn(two, 'y', [{ ...rows[5]!, height: 300 }]);
  assert.deepEqual([wide.own.size, wide.like.get(rows[1]!.like), wide.like.get('head')], [0, 300, 40]);
});

test('a group is dense or compact whatever the view: its own columns, its cards a picture over a name', () => {
  const groups: LibraryGroup[] = [{ id: 'start', label: 'Start', view: 'compact' }, { id: 'few', label: 'Few', view: 'dense' }, { id: 'rest', label: 'Rest' }];
  const items = [...[1, 2, 3, 4, 5].map((i) => item(i, 'start')), item(6, 'few'), item(7, 'rest')];
  mount(h(Page, { got: got(), more: { groups, items } }));
  const rows = all('.pu-librarybrowser__row[data-row="items"]');
  assert.deepEqual(rows.map((r) => [r.dataset.shape, r.style.getPropertyValue('--pu-librarybrowser-cols')]), [['compact', '8'], ['dense', '5'], ['large', '4']]);
  assert.equal(rows[0]!.querySelectorAll('.pu-librarybrowser__about, .pu-librarybrowser__acts').length, 0);
  assert.ok(rows[2]!.querySelector('.pu-librarybrowser__about') !== null);
  assert.equal(q('[role="grid"]')!.getAttribute('aria-colcount'), '8');
  press(tile('boxes-2').querySelector('.pu-librarybrowser__name')!);
  assert.ok(q('[role="region"]') === null, 'a start’s name is part of its press');
});

test('↓ from a group with other columns lands on the tile that stands there', () => {
  const sections = sectionsOf([...[1, 2, 3, 4, 5, 6, 7, 8].map((i) => item(i, 'a')), ...[11, 12, 13, 14].map((i) => item(i, 'b'))], '', [], [{ id: 'a', label: 'A', view: 'compact' }, { id: 'b', label: 'B' }], byWords);
  const rows = rowsOf(sections, (s) => (s.view === 'compact' ? { cols: 8, shape: 'compact' } : { cols: 4, shape: 'large' }));
  assert.equal(walk(rows, 'boxes-8', 'ArrowDown', false), 'boxes-14');
  assert.equal(walk(rows, 'boxes-3', 'ArrowDown', false), 'boxes-12');
  assert.equal(walk(rows, 'boxes-14', 'ArrowUp', false), 'boxes-8');
  assert.equal(walk(rows, 'boxes-11', 'ArrowLeft', false), 'boxes-8', '← over the head to the row before');
});
// ------------------------------------------------------------------------------------------------------------ the size

test('a hundred thousand items: an item’s words are folded once, and the sections are made in one pass over them', () => {
  let read = 0;
  const items = Array.from({ length: 1000 }, (_, i) => Object.defineProperty({ ...item(i, `g${i % 200}`) }, 'group', { get: () => ((read += 1), `g${i % 200}`) }) as LibraryItem);
  const groups = Array.from({ length: 200 }, (_, i) => ({ id: `g${i}`, label: `G ${i}` }));
  assert.equal(sectionsOf(items, '', KINDS, groups, byWords).length, 200);
  assert.ok(read <= 4 * items.length, `${read} reads of 1000 items in 200 groups`);
  const fold = mock.method(String.prototype, 'normalize');
  try {
    for (const typed of ['i', 'it', 'ite']) sectionsOf(items, typed, KINDS, undefined, byWords);
    assert.ok(fold.mock.callCount() < 2.1 * items.length, `${fold.mock.callCount()} foldings for three letters`);
  } finally {
    fold.mock.restore();
  }
  const changed = item(1);
  assert.ok(!byWords(changed, 'new'));
  changed.name = 'New';
  assert.ok(byWords(changed, 'new'), 'an item changed in place is read anew');
});
