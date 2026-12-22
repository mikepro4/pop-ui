// LibraryBrowser, what its first consumer found missing: the open kind's groups as chips under the search, in every
// form; a search of every kind or inside the open one; the popover's title and foot; the thing that is on now, where the
// browser opens; where the grid starts when the kind, the group or the view changes, and the tile in hand; heads of
// unequal height, dense and compact groups; a tile that opens something, one still coming, an onAdd that answers false;
// an input method's keys; one add for a double press or a held ↵; Esc with a tooltip showing; lists and overlays opened
// from its foot, and the press that closes them; a hundred thousand items.
import { dom, turkishBrowser } from './dom.test-helper.ts';
import { cleanup, fire, mount, press, rightClick, typeKey } from './render.test-helper.ts';
import { same } from './safe-assert.test-helper.ts';
import { afterEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { LibraryBrowser, byWords, rowsOf, sectionsOf, walk, type LibraryBrowserProps, type LibraryGroup, type LibraryItem, type LibraryKind } from './library-browser.ts';
import { learn, NO_HEIGHTS, placesOf, type Heights } from './library-window.ts';
import { Popover } from './popover.ts';
import { Select } from './select.ts';
import { TextField } from './text-field.ts';
import { useOverlay } from './use-overlay.ts';
import type { PictureState } from './live-limit.ts';

// What this DOM does not lay out: the grid's room, and the height of each row (a head with a line of about is taller).
const room = { width: 1132, height: 600 };
const heights = { head: 40, about: 57, large: 250, small: 250, dense: 150, list: 90, compact: 70, details: 900, empty: 200 };
// Nor does it hold a scroll to what there is to scroll: taken shorter, a browser scrolls the grid back by itself.
const scrolled = new WeakMap<Element, number>();
const contentOf = (el: Element): number => {
  const grid = el.querySelector<HTMLElement>('.pu-librarybrowser__grid');
  return (grid && !grid.hidden ? parseFloat(grid.style.height) || 0 : 0) + (el.querySelector('.pu-librarybrowser__details') ? heights.details : 0) + (el.querySelector('.pu-librarybrowser__empty') ? heights.empty : 0);
};
const held = (el: Element, top: number): number => {
  const at = Math.max(0, Math.min(top, contentOf(el) - room.height));
  scrolled.set(el, at);
  return at;
};
{
  const proto = dom.Element.prototype;
  const had = Object.getOwnPropertyDescriptor(proto, 'scrollTop')!;
  const isGrid = (el: Element) => el.classList.contains('pu-librarybrowser__scroll');
  Object.defineProperty(proto, 'scrollTop', {
    configurable: true,
    get(this: Element) {
      return isGrid(this) ? held(this, scrolled.get(this) ?? 0) : had.get!.call(this);
    },
    set(this: Element, top: number) {
      if (isGrid(this)) held(this, top);
      else had.set!.call(this, top);
    },
  });
  const tall = Object.getOwnPropertyDescriptor(proto, 'scrollHeight')!;
  Object.defineProperty(proto, 'scrollHeight', {
    configurable: true,
    get(this: Element) {
      return isGrid(this) ? Math.max(room.height, contentOf(this)) : tall.get!.call(this);
    },
  });
}
for (const [name, read] of [
  ['clientWidth', (el: HTMLElement) => (el.classList.contains('pu-librarybrowser__scroll') ? room.width : undefined)],
  ['clientHeight', (el: HTMLElement) => (el.classList.contains('pu-librarybrowser__scroll') ? room.height : undefined)],
  ['offsetHeight', (el: HTMLElement) => (el.dataset?.row === 'head' ? (el.querySelector('.pu-librarybrowser__groupabout') ? heights.about : heights.head) : el.dataset?.row === 'items' ? heights[(el.dataset.shape ?? 'large') as 'large'] : undefined)],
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
/** What a person's typing leaves in a field. */
const type = (input: HTMLInputElement, value: string): void => act(() => {
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), 'value')!.set!.call(input, value);
  input.dispatchEvent(new dom.Event('input', { bubbles: true }));
});
/** A ResizeObserver of the test's own: `changed` tells every size watched. */
function watchedSizes(): { changed(): void; stop(): void } {
  const made = new Set<() => void>();
  const view = dom as unknown as { ResizeObserver?: unknown };
  const had = view.ResizeObserver;
  view.ResizeObserver = class {
    told: () => void;
    constructor(told: () => void) {
      this.told = told;
    }
    observe() {
      made.add(this.told);
    }
    disconnect() {
      made.delete(this.told);
    }
  };
  return { changed: () => act(() => [...made].forEach((told) => told())), stop: () => void (view.ResizeObserver = had) };
}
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
  cleanup();
  const m = mount(h(Page, { got: g }));
  typeKey(field(), 'ArrowDown');
  for (let i = 0; i < 5; i += 1) typeKey(active()!, 'ArrowRight');
  const sixth = tile('boxes-6');
  m.render(h(Page, { got: g, more: { group: 'soft', items: BOXES.slice(0, 100) } }));
  same(tile('boxes-6'), sixth, 'the tile in hand is there still, the same element');
  same(active(), tile('boxes-1'), 'and the keyboard on the first');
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

test('a field that takes the keyboard as the tile goes keeps it', () => {
  const m = mount(h(Page, { got: got(), more: { foot: h('i') } }));
  typeKey(field(), 'ArrowDown');
  m.render(h(Page, { got: got(), more: { items: BOXES.slice(1), foot: h('input', { id: 'late', autoFocus: true }) } }));
  same(active(), q('#late'));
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

test('Esc sends a tooltip away first in any other surface: the rule is the browser’s alone', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const opens: boolean[] = [];
    mount(h(Popover, { label: 'Light', title: 'Light', modal: true, open: true, onOpenChange: (next: boolean) => void opens.push(next), anchor: { x: 1, y: 1 }, children: h('p', null, 'x') }));
    fire(q('.pu-popover__head button')!, new dom.PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse', pointerId: 1 }));
    act(() => mock.timers.tick(400));
    assert.ok(q('.pu-tooltip') !== null);
    typeKey(dom.document.body, 'Escape');
    assert.deepEqual([q('.pu-tooltip') === null, opens], [true, []]);
    typeKey(dom.document.body, 'Escape');
    assert.deepEqual(opens, [false]);
  } finally {
    mock.timers.reset();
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

test('↵ held on the details’ Add adds once: kept open, and closed, where its repeats press nothing', () => {
  /** ↵ down and held, as a browser presses a button with it: a click for each keydown let through. */
  const hold = (times: number) => {
    for (let i = 0; i < times; i += 1) {
      const at = active()!;
      if (!key(at, 'Enter', { repeat: i > 0 }).defaultPrevented && at.tagName === 'BUTTON') fire(at, new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail: 0 }));
    }
    fire(active()!, new dom.KeyboardEvent('keyup', { bubbles: true, key: 'Enter' }));
  };
  const toAdd = () => {
    typeKey(field(), 'ArrowDown');
    typeKey(active()!, ' ');
    act(() => all('.pu-librarybrowser__detailsfoot button').at(-1)!.focus());
  };
  const g = got();
  mount(h(Page, { got: g, stays: true }));
  toAdd();
  hold(6);
  assert.deepEqual(g.added, [['boxes-1', false]]);
  cleanup();
  const g2 = got();
  mount(h(Page, { got: g2, startOpen: false }));
  act(() => q('#opener')!.focus());
  press(q('#opener')!);
  toAdd();
  hold(6);
  same(active(), q('#opener'));
  assert.deepEqual([g2.added.length, g2.pressed, q('.pu-librarybrowser') === null], [1, 1, true]);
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

/** Each thing that stands over the browser: how it is opened, and whether it is open. */
const OVER = {
  'the foot’s Select': { open: () => press(q('.pu-librarybrowser__foot .pu-select__field')!), is: () => q('[data-pu-select]') !== null },
  'a tile’s menu': { open: () => void rightClick(tile('boxes-2')), is: () => q('[role="menu"]') !== null },
  'an overlay of the consumer’s': { open: () => press(q('#names')!), is: () => q('#own') !== null },
} as const;
function OverFoot(): ReactNode {
  const [on, set] = useState(false);
  const opener = useRef<HTMLButtonElement | null>(null);
  return h('div', null, h(Select, { label: 'Brand', options: NAMES.slice(0, 3), defaultValue: 'n0', onCommit() {} }), h('button', { id: 'names', type: 'button', ref: opener, onClick: () => set((was) => !was) }, 'Names'), on ? h(Own, { opener, onClose: () => set(false) }) : null);
}

test('a press on the page beside the browser closes what stands over it and stops there, the keyboard back in the browser; the next one closes the window', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    for (const form of ['window', 'popover'] as const)
      for (const [name, over] of Object.entries(OVER)) {
        const g = got();
        const where = `${name}, ${form}`;
        mount(h(Page, { got: g, more: { form, foot: h(OverFoot) } }));
        act(() => tile('boxes-2').focus());
        over.open();
        assert.ok(over.is(), where);
        // The dim, and all the page beside a popover, are inert: a browser gives their press to what holds them.
        const beside = form === 'window' ? q('.pu-librarybrowser')! : dom.document.body;
        press(beside);
        act(() => mock.timers.tick(1));
        assert.deepEqual([over.is(), g.opens], [false, []], where);
        assert.ok(active()!.closest('.pu-librarybrowser, .pu-popover') !== null, `${where}: the keyboard on ${active()!.tagName}`);
        const down = new dom.MouseEvent('mousedown', { bubbles: true, cancelable: true });
        fire(beside, down);
        if (form === 'window') assert.ok(down.defaultPrevented, `${where}: the press takes it from nothing`);
        press(beside);
        assert.deepEqual(g.opens, form === 'window' ? [false] : [], `${where}: the next`);
        cleanup();
      }
  } finally {
    mock.timers.reset();
  }
});

test('a press that closes what stands over the browser does nothing in it, whatever it lands on; the next one does', () => {
  for (const [name, over] of Object.entries(OVER))
    for (const form of ['window', 'popover'] as const) {
      const g = got();
      const where = `${name}, ${form}`;
      mount(h(Page, { got: g, stays: true, more: { form, title: 'Pick', foot: h(OverFoot) } }));
      over.open();
      press(tile('boxes-3'));
      assert.deepEqual([over.is(), g.added], [false, []], where);
      over.open();
      press(chips()[1]!);
      assert.deepEqual([over.is(), g.groups], [false, []], `${where}: a chip`);
      over.open();
      press(all('[aria-label="Close"]')[0]!);
      assert.deepEqual([over.is(), g.opens], [false, []], `${where}: its Close`);
      press(tile('boxes-3'));
      assert.deepEqual(g.added, [['boxes-3', false]], where);
      cleanup();
    }
});

test('under a finger too: a tap that closes the consumer’s overlay adds, opens and closes nothing, on a tile or on the scrim', () => {
  const g = got();
  mount(h(Page, { got: g, touch: true, more: { foot: h(OverFoot) } }));
  const over = OVER['an overlay of the consumer’s'];
  const tap = (el: Element) => press(el, { pointerType: 'touch' });
  over.open();
  tap(tile('boxes-3'));
  assert.deepEqual([over.is(), q('[role="region"]') === null], [false, true]);
  over.open();
  tap(q('.pu-sheet__scrim')!);
  assert.deepEqual([over.is(), g.opens], [false, []]);
  tap(q('.pu-sheet__scrim')!);
  assert.deepEqual(g.opens, [false]);
});

test('a press beside the browser keeps what is being typed in its foot, by one commit, then closes it; Esc puts it back', () => {
  for (const how of ['press', 'Esc'] as const) {
    const g = got();
    const kept: string[] = [];
    const Foot = (): ReactNode => {
      const [name, setName] = useState('Title');
      return h(TextField, { label: 'Name', value: name, onCommit: (c) => { kept.push(c.value); setName(c.value); } });
    };
    mount(h(Page, { got: g, more: { foot: h(Foot) } }));
    const text = q<HTMLInputElement>('.pu-librarybrowser__foot input')!;
    act(() => text.focus());
    type(text, 'Titles');
    if (how === 'press') press(q('.pu-librarybrowser')!);
    else typeKey(text, 'Escape');
    assert.deepEqual([kept, g.opens], how === 'press' ? [['Titles'], [false]] : [[], []], how);
    cleanup();
  }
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
