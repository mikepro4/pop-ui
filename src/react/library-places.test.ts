// LibraryBrowser, what its first consumer found missing: the open kind's groups as chips under the search, in every
// form; the popover's title and foot; the thing that is on now, where the browser opens; where the grid starts when the
// kind, the group or the view changes, and the tile in hand; heads of unequal height, dense and compact groups; a tile
// that opens something, one still coming, an onAdd that answers false; an input method's keys; one add for a double
// press or a held ↵; Esc with a tooltip showing; lists and overlays opened from its foot; a hundred thousand items.
import { dom } from './dom.test-helper.ts';
import { cleanup, fire, mount, press, rightClick, typeKey } from './render.test-helper.ts';
import { same } from './safe-assert.test-helper.ts';
import { afterEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { LibraryBrowser, byWords, rowsOf, sectionsOf, walk, type LibraryBrowserProps, type LibraryGroup, type LibraryItem, type LibraryKind } from './library-browser.ts';
import { learn, NO_HEIGHTS, placesOf } from './library-window.ts';
import { Select } from './select.ts';
import { useOverlay } from './use-overlay.ts';
import type { PictureState } from './live-limit.ts';

// What this DOM does not lay out: the grid's room, and the height of each row (a head with a line of about is taller).
const room = { width: 1132, height: 600 };
const heights = { head: 40, about: 57, row: 250 };
for (const [name, read] of [
  ['clientWidth', (el: HTMLElement) => (el.classList.contains('pu-librarybrowser__scroll') ? room.width : undefined)],
  ['clientHeight', (el: HTMLElement) => (el.classList.contains('pu-librarybrowser__scroll') ? room.height : undefined)],
  ['offsetHeight', (el: HTMLElement) => (el.dataset?.row === 'head' ? (el.querySelector('.pu-librarybrowser__groupabout') ? heights.about : heights.head) : el.dataset?.row === 'items' ? (el.dataset.shape === 'compact' ? 70 : heights.row) : undefined)],
] as const) {
  let owner: object | null = dom.HTMLElement.prototype;
  while (owner && !Object.getOwnPropertyDescriptor(owner, name)) owner = Object.getPrototypeOf(owner);
  const had = owner ? Object.getOwnPropertyDescriptor(owner, name) : undefined;
  Object.defineProperty(dom.HTMLElement.prototype, name, {
    configurable: true,
    get(this: HTMLElement) {
      return read(this) ?? (had?.get ? had.get.call(this) : 0);
    },
  });
}
afterEach(() => cleanup());

const item = (i: number, group?: string, kind = 'boxes'): LibraryItem => ({ id: `${kind}-${i}`, kind, name: `Item ${i}`, about: `Box ${i}`, ...(group ? { group } : {}) });
const BOXES = Array.from({ length: 200 }, (_, i) => item(i + 1, i < 100 ? 'soft' : 'hard'));
const RINGS = Array.from({ length: 40 }, (_, i) => item(i + 1, undefined, 'rings'));
const KINDS: LibraryKind[] = [
  { id: 'boxes', label: 'Boxes', groups: [{ id: 'all', label: 'All', count: 200 }, { id: 'soft', label: 'Soft', count: 100 }, { id: 'hard', label: 'Hard', count: 100 }] },
  { id: 'rings', label: 'Rings' },
];
type Props = Partial<LibraryBrowserProps<LibraryItem>>;
type Got = { added: [string, boolean][]; groups: string[]; kinds: string[]; opens: boolean[]; pressed: number };
const got = (): Got => ({ added: [], groups: [], kinds: [], opens: [], pressed: 0 });

function Page(props: { got: Got; more?: Props; touch?: boolean; startOpen?: boolean; startGroup?: string; startKind?: string; answer?: (item: LibraryItem) => unknown; stays?: boolean }): ReactNode {
  const g = props.got;
  const [open, setOpen] = useState(props.startOpen ?? true);
  const [kind, setKind] = useState(props.startKind ?? 'boxes');
  const [group, setGroup] = useState(props.startGroup ?? 'all');
  const opener = useRef<HTMLButtonElement | null>(null);
  const items = kind === 'rings' ? RINGS : group === 'all' ? BOXES : BOXES.filter((x) => x.group === group);
  return h(
    'div',
    props.touch ? { 'data-density': 'touch' } : null,
    h('button', { id: 'opener', ref: opener, type: 'button', onClick: () => { g.pressed += 1; setOpen(true); } }, 'Add'),
    h(LibraryBrowser<LibraryItem>, {
      open,
      onOpenChange: (next) => { g.opens.push(next); setOpen(next); },
      kinds: KINDS,
      kind,
      onKind: (k) => { g.kinds.push(k); setKind(k); setGroup('all'); },
      group,
      onGroup: (x) => { g.groups.push(x); setGroup(x); },
      items,
      renderPicture: () => h('i'),
      onAdd: (it, keep) => {
        g.added.push([it.id, keep]);
        if (!keep && !props.stays) setOpen(false);
        return props.answer?.(it) as void;
      },
      ...(props.more?.form === 'popover' ? { anchor: opener } : {}),
      ...props.more,
    }),
  );
}

const q = <E extends Element = HTMLElement>(selector: string) => dom.document.querySelector<E>(selector);
const all = (selector: string) => [...dom.document.querySelectorAll<HTMLElement>(selector)];
const tile = (id: string) => q(`[data-item="${id}"]`)!;
const field = () => q<HTMLInputElement>('.pu-librarybrowser__field')!;
const scroller = () => q('.pu-librarybrowser__scroll')!;
const chips = () => all('.pu-librarybrowser__bar [role="radio"].pu-chips__chip');
const chosen = () => chips().find((c) => c.getAttribute('aria-checked') === 'true')?.querySelector('.pu-chips__word')?.textContent;
const active = () => dom.document.activeElement;
const said = () => dom.document.querySelector('[data-pop-ui-announcer]')?.textContent ?? '';
const quiet = () => dom.document.querySelector('[data-pop-ui-announcer]')?.replaceChildren();
const key = (target: Element, name: string, more: KeyboardEventInit & { keyCode?: number } = {}) => {
  const event = new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: name, ...more });
  if (more.keyCode) Object.defineProperty(event, 'keyCode', { value: more.keyCode });
  fire(target, event);
  return event;
};
const scrollTo = (top: number) =>
  act(() => {
    scroller().scrollTop = top;
    scroller().dispatchEvent(new dom.Event('scroll'));
  });
const inView = (id: string): boolean => {
  const row = tile(id)?.closest<HTMLElement>('.pu-librarybrowser__row');
  const top = parseFloat(row?.style.top ?? 'NaN');
  return top >= scroller().scrollTop && top + row!.offsetHeight <= scroller().scrollTop + room.height;
};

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
  assert.ok(order[0] === bar && order[1]!.contains(q('#sort')) && order[2] === q('.pu-librarybrowser__views'), 'the consumer’s control at the line’s end, before the views');
});

test('a kind with no groups has no chips; while every kind is searched there are none, and in the popover they stay', () => {
  mount(h(Page, { got: got(), startKind: 'rings' }));
  assert.equal(chips().length, 0);
  cleanup();
  mount(h(Page, { got: got(), more: { query: 'item' } }));
  assert.equal(chips().length, 0);
  assert.ok(q('.pu-librarybrowser__views') !== null, 'the views are where they were');
  cleanup();
  mount(h(Page, { got: got(), more: { query: 'item', form: 'popover', kinds: KINDS.slice(0, 1) } }));
  assert.equal(chips().length, 3);
  assert.equal(all('[role="radiogroup"]').length, 1, 'one kind whose groups are chips has no row of kinds over them');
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
  mount(h(Page, { got: g }));
  scrollTo(4000);
  press(chips()[1]!);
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

test('the grid narrower: the tile in hand, drawn anew in another row, keeps the keyboard', () => {
  const made: (() => void)[] = [];
  const view = dom as unknown as { ResizeObserver?: unknown };
  const had = view.ResizeObserver;
  view.ResizeObserver = class {
    constructor(changed: () => void) {
      made.push(changed);
    }
    observe() {}
    disconnect() {}
  };
  try {
    mount(h(Page, { got: got() }));
    typeKey(field(), 'ArrowDown');
    for (const name of ['ArrowDown', 'ArrowRight', 'ArrowRight', 'ArrowRight']) typeKey(active()!, name);
    const was = tile('boxes-8');
    same(active(), was);
    room.width = 600;
    act(() => made.forEach((changed) => changed()));
    assert.equal(q('[role="grid"]')!.getAttribute('aria-colcount'), '2');
    assert.ok(tile('boxes-8') !== was, 'another element');
    same(active(), tile('boxes-8'));
  } finally {
    room.width = 1132;
    view.ResizeObserver = had;
  }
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

// ------------------------------------------------------------------------------------------------------------ the rows

test('each head is as tall as it is: no tile under one with a line of about, none apart from one without', () => {
  const groups: LibraryGroup[] = [{ id: 'soft', label: 'Soft', about: 'Rounded' }, { id: 'hard', label: 'Hard' }];
  const items = [item(1, 'soft'), item(2, 'hard'), item(3, 'soft')];
  mount(h(Page, { got: got(), more: { groups, items } }));
  const tops = all('.pu-librarybrowser__row').map((r) => [r.dataset.row, parseFloat(r.style.top)]);
  assert.deepEqual(tops, [['head', 0], ['items', 57], ['head', 307], ['items', 347]]);
});

test('heights: a row is as tall as those like it until measured, then its own; another layout measures anew', () => {
  const rows = rowsOf(sectionsOf([item(1, 'a'), item(2, 'b'), item(3, 'c')], '', [], [{ id: 'a', label: 'A' }, { id: 'b', label: 'B', about: 'x' }, { id: 'c', label: 'C' }], byWords), 4);
  const guess = () => 10;
  assert.deepEqual(placesOf(rows, NO_HEIGHTS, guess), [0, 10, 20, 30, 40, 50, 60]);
  const one = learn(NO_HEIGHTS, 'x', [{ ...rows[0]!, height: 40 }, { ...rows[1]!, height: 200 }]);
  assert.deepEqual(placesOf(rows, one, guess), [0, 40, 240, 250, 450, 490, 690], 'C as tall as A, B not known');
  const two = learn(one, 'x', [{ ...rows[4]!, height: 44 }]);
  assert.deepEqual(placesOf(rows, two, guess).at(-1), 694, 'C its own');
  assert.ok(learn(two, 'x', [{ ...rows[4]!, height: 44 }, { ...rows[2]!, height: 0 }]) === two, 'nothing new: the same');
  const wide = learn(two, 'y', [{ ...rows[1]!, height: 300 }]);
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

// ------------------------------------------------------------------------------------------- what is not simply added

test('a tile that opens something says Open, is told as pressed, and nothing is said or shown as added', () => {
  const g = got();
  mount(h(Page, { got: g, stays: true, more: { items: [{ ...item(1), opens: true }, item(2)] } }));
  quiet();
  assert.match(tile('boxes-1').querySelector('.pu-librarybrowser__acts')!.textContent!, /^Open/);
  rightClick(tile('boxes-1'));
  assert.deepEqual(all('[role="menu"] .pu-menu__word').map((w) => w.textContent), ['Open', 'Details']);
  typeKey(active()!, 'Escape');
  press(tile('boxes-1').querySelector('.pu-librarybrowser__name')!);
  assert.deepEqual(g.added, [['boxes-1', false]], 'its name too');
  assert.deepEqual([said(), tile('boxes-1').hasAttribute('data-added')], ['', false]);
  press(tile('boxes-2'));
  assert.deepEqual([said(), tile('boxes-2').hasAttribute('data-added')], ['Item 2 added', true]);
});

test('an onAdd that answers false added nothing: no tick, no words', () => {
  const g = got();
  mount(h(Page, { got: g, stays: true, answer: (it) => it.id !== 'boxes-1' }));
  quiet();
  press(tile('boxes-1'));
  assert.deepEqual([g.added.length, said(), all('[data-added]').length], [1, '', 0]);
  press(tile('boxes-2'));
  assert.deepEqual([said(), all('[data-added]').length], ['Item 2 added', 1]);
});

test('what is coming is drawn as loading, asked for no picture, not pressed by any way, and says why', () => {
  const g = got();
  const asked: string[] = [];
  mount(h(Page, { got: g, more: { items: [{ ...item(1), coming: 'Still being drawn' }, { ...item(2), coming: true }, item(3)], renderPicture: (it: LibraryItem) => (asked.push(it.id), h('i')) } }));
  const [one, two] = [tile('boxes-1'), tile('boxes-2')];
  assert.ok(!asked.includes('boxes-1') && asked.includes('boxes-3'));
  assert.ok(one.querySelector('.pu-librarybrowser__well.pu-skeleton') !== null);
  const why = (el: Element) => (el.getAttribute('aria-describedby') ?? '').split(' ').map((id) => dom.document.getElementById(id)?.textContent);
  assert.deepEqual([one.getAttribute('aria-disabled'), why(one), why(two)], ['true', ['Still being drawn'], ['Loading', 'Box 2']]);
  assert.equal(one.querySelector('.pu-librarybrowser__about')?.textContent, 'Still being drawn', 'seen too');
  press(one);
  press(one.querySelector('.pu-librarybrowser__name')!);
  act(() => one.focus());
  typeKey(one, 'Enter');
  assert.equal(said(), 'Item 1, Still being drawn');
  typeKey(one, ' ');
  rightClick(one);
  assert.deepEqual(all('[role="menu"] [role^="menuitem"]').map((line) => line.getAttribute('aria-disabled')), ['true', 'true', 'true']);
  for (const line of all('[role="menu"] [role^="menuitem"]')) press(line);
  assert.deepEqual([g.added, q('[role="region"]') === null], [[], true]);
});

test('renderDetails is told live, as renderPicture is', () => {
  const states: (PictureState & { large: boolean })[] = [];
  mount(h(Page, { got: got(), more: { renderDetails: (_: LibraryItem, state: PictureState & { large: boolean }) => (states.push(state), h('i')) } }));
  typeKey(field(), 'ArrowDown');
  typeKey(active()!, ' ');
  assert.deepEqual(states.at(-1), { live: true, near: true, large: true });
});

// ----------------------------------------------------------------------------------------------------------- the keys

test('an input method’s ↓, ↵ and Esc are its own, in the window and in the popover', () => {
  for (const form of ['window', 'popover'] as const)
    for (const how of [{ isComposing: true }, { keyCode: 229 }]) {
      const g = got();
      mount(h(Page, { got: g, more: { form, defaultQuery: 'item' } }));
      act(() => field().focus());
      for (const name of ['ArrowDown', 'Enter', 'Escape']) key(field(), name, how);
      same(active(), field());
      assert.equal(field().value, 'item', `${form}: Esc cleared nothing`);
      assert.deepEqual([g.opens, g.added], [[], []]);
      typeKey(field(), 'ArrowDown');
      key(active()!, 'Enter', how);
      assert.deepEqual(g.added, [], '↵ composing adds nothing');
      cleanup();
    }
});

test('Esc with a tooltip of the browser’s showing closes the browser, not the tooltip first', () => {
  for (const [form, at] of [['window', '.pu-librarybrowser__kind'], ['popover', '.pu-popover__head button']] as const) {
    mock.timers.enable({ apis: ['setTimeout'] });
    try {
      const g = got();
      mount(h(Page, { got: g, more: { form, title: 'Pick' } }));
      fire(q(at)!, new dom.PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse', pointerId: 1 }));
      act(() => mock.timers.tick(400));
      assert.ok(q('.pu-tooltip') !== null, `${form}: the tooltip shows`);
      typeKey(field(), 'Escape');
      assert.deepEqual(g.opens, [false], form);
      assert.ok(q('.pu-tooltip') === null);
      cleanup();
    } finally {
      mock.timers.reset();
    }
  }
});

// ------------------------------------------------------------------------------------------------- one press, one add

const pressAt = (el: Element, x: number, y: number, detail: number) => {
  for (const type of ['pointerdown', 'pointerup'] as const) fire(el, new dom.PointerEvent(type, { bubbles: true, cancelable: true, pointerType: 'mouse', pointerId: 1, button: 0, clientX: x, clientY: y }));
  fire(el, new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail, clientX: x, clientY: y }));
};

test('a double press adds once, and its second press reaches nothing under the browser; a press elsewhere or later is a new one', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const g = got();
    mount(h(Page, { got: g }));
    pressAt(tile('boxes-2'), 300, 200, 1);
    assert.ok(q('.pu-librarybrowser') === null, 'closed');
    pressAt(q('#opener')!, 303, 201, 2);
    act(() => mock.timers.tick(400));
    pressAt(q('#opener')!, 300, 200, 3);
    assert.deepEqual([g.added, g.pressed], [[['boxes-2', false]], 0]);
    act(() => mock.timers.tick(499));
    pressAt(q('#opener')!, 300, 200, 1);
    assert.equal(g.pressed, 0, 'still as quick as the last');
    act(() => mock.timers.tick(501));
    pressAt(q('#opener')!, 300, 200, 1);
    assert.equal(g.pressed, 1, 'after a rest it is a press');
    pressAt(tile('boxes-2'), 300, 200, 1);
    pressAt(q('#opener')!, 20, 700, 1);
    assert.equal(g.pressed, 2, 'elsewhere it is a press at once');
  } finally {
    mock.timers.reset();
  }
});

test('a browser that stays open: a double press on a tile still adds once', () => {
  const g = got();
  mount(h(Page, { got: g, stays: true }));
  pressAt(tile('boxes-2'), 300, 200, 1);
  pressAt(tile('boxes-2'), 300, 200, 2);
  assert.equal(g.added.length, 1);
});

test('↵ held adds once, and its repeats do not press what the keyboard went back to', () => {
  const g = got();
  mount(h(Page, { got: g, startOpen: false }));
  act(() => q('#opener')!.focus());
  press(q('#opener')!);
  typeKey(field(), 'ArrowDown');
  const target = active()!;
  key(target, 'Enter');
  same(active(), q('#opener'));
  assert.ok(key(active()!, 'Enter', { repeat: true }).defaultPrevented, 'a browser would press the button with it');
  fire(active()!, new dom.KeyboardEvent('keyup', { bubbles: true, key: 'Enter' }));
  assert.ok(!key(active()!, 'Enter').defaultPrevented, 'pressed anew it is the page’s');
  assert.equal(g.added.length, 1);
  cleanup();
  mount(h(Page, { got: g, stays: true }));
  typeKey(field(), 'ArrowDown');
  key(active()!, 'Enter', { shiftKey: true, repeat: true });
  assert.equal(g.added.length, 1, 'a repeat adds nothing');
});

// -------------------------------------------------------------------------------------------- what is opened from it

const NAMES = Array.from({ length: 600 }, (_, i) => ({ value: `n${i}`, label: `Name ${i + 1}` }));

test('a Select with its search works from the foot, in every form: live, its Esc its own, a choice leaves the browser open', () => {
  for (const [form, touch] of [['window', false], ['popover', false], ['window', true], ['popover', true]] as const) {
    const g = got();
    const picked: (string | null)[] = [];
    mount(h(Page, { got: g, touch, more: { form, defaultQuery: 'item', foot: h(Select, { label: 'Brand', options: NAMES, defaultValue: 'n0', onCommit: (c) => void picked.push(c.value) }) } }));
    const name = `${form}${touch ? ', a finger' : ''}`;
    press(q('.pu-librarybrowser__foot .pu-select__field')!);
    const list = q('[data-pu-select]')!;
    assert.ok(list.closest('[inert]') === null, `${name}: live`);
    if (!touch) {
      typeKey(active()!, 'Escape');
      assert.ok(q('[data-pu-select]') === null, `${name}: Esc closes the list`);
      assert.deepEqual([field().value, g.opens], ['item', []], `${name}: and nothing else`);
      press(q('.pu-librarybrowser__foot .pu-select__field')!);
    }
    press(q('[data-pu-select] [role="option"]:nth-of-type(3)')!);
    assert.deepEqual([picked.length, g.added.length, g.opens.length], [1, 0, 0], name);
    cleanup();
  }
});

test('a list in the foot with no search: Esc is the list’s, and what is typed in a field there moves no tile', () => {
  const g = got();
  mount(h(Page, { got: g, more: { form: 'popover', defaultQuery: 'item', foot: h('div', null, h(Select, { label: 'How', options: NAMES.slice(0, 3), defaultValue: 'n0', onCommit() {} }), h('input', { id: 'mine' })) } }));
  press(q('.pu-librarybrowser__foot .pu-select__field')!);
  typeKey(active()!, 'Escape');
  assert.deepEqual([q('[data-pu-select]') === null, field().value, g.opens.length], [true, 'item', 0]);
  act(() => q('#mine')!.focus());
  typeKey(q('#mine')!, 'ArrowDown');
  same(active(), q('#mine'));
});

function Own(props: { onClose(how: string): void; opener: { current: HTMLElement | null } }): ReactNode {
  const ref = useRef<HTMLDivElement | null>(null);
  useOverlay(true, ref, { onClose: props.onClose, opener: props.opener });
  return createPortal(h('div', { ref, id: 'own' }, h('input', { id: 'ownfield' })), dom.document.body as unknown as Element);
}
test('an overlay of the consumer’s own, with useOverlay: live over the browser, its scope, ⇥ and digits its own, Esc and a press outside close it alone', () => {
  const closed: string[] = [];
  function Foot(): ReactNode {
    const [on, set] = useState(false);
    const opener = useRef<HTMLButtonElement | null>(null);
    return h('div', { 'data-theme': 'light' }, h('button', { id: 'names', type: 'button', ref: opener, onClick: () => set(true) }, 'Names'), on ? h(Own, { opener, onClose: (how) => { closed.push(how); set(false); } }) : null);
  }
  const g = got();
  mount(h(Page, { got: g, more: { foot: h(Foot) } }));
  press(q('#names')!);
  const own = q('#own')!;
  assert.ok(own.closest('[inert]') === null);
  assert.ok(q('.pu-librarybrowser')!.closest('[inert]') === null, 'the browser under it is not inert either');
  assert.equal(own.getAttribute('data-theme'), 'light');
  assert.ok(Number(own.style.getPropertyValue('--pu-layer')) > Number(q('.pu-librarybrowser')!.style.getPropertyValue('--pu-layer')), 'over it');
  assert.match(own.style.zIndex, /--pu-layer/);
  act(() => q('#ownfield')!.focus());
  assert.ok(!typeKey(q('#ownfield')!, 'Tab').defaultPrevented, 'the browser does not hold its ⇥');
  same(active(), q('#ownfield'));
  typeKey(own, '2');
  assert.deepEqual(g.kinds, []);
  typeKey(q('#ownfield')!, 'Escape');
  assert.deepEqual([closed, g.opens], [['escape'], []]);
  press(q('#names')!);
  press(field());
  assert.deepEqual([closed, g.opens], [['escape', 'outside'], []]);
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
