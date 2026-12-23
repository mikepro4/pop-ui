// SideNav: places that are links or buttons, and what a press of one tells; what is heard of each, whole and folded; one
// stop a group and the arrows through all; its fold, a person's and an application's; a name typed in place; its menus; the
// keyboard on the one in the place of one taken away; its lists, that keep where they stand; what a server sends.
import { contextMenu, dom, key, pointer } from './dom.test-helper.ts';
import { cleanup, fire, mount, press, rightClick, typeKey } from './render.test-helper.ts';
import { runFrame, useTestClock } from './clock.test-helper.ts';
import { fakeResize } from './frame.test-helper.ts';
import { withoutAWord } from './server.test-helper.ts';
import { same } from './safe-assert.test-helper.ts';
import { afterEach, before, beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useRef, useState, type ReactNode } from 'react';
import { ContextMenuProvider, defineMenus } from './context-menu.ts';
import { MessagesProvider } from './messages-provider.ts';
import { SideNav, type SideNavGroup, type SideNavItem, type SideNavProps } from './side-nav.ts';
import type { Commit } from './types.ts';
import { useOverlay } from './use-overlay.ts';
import { HeartIcon } from '../icons/icons.ts';

useTestClock();

/** Where a link would have gone: this small page goes nowhere. */
const gone: string[] = [];
before(() => void (dom.open = ((href: string, ...how: string[]) => void gone.push([new URL(href).pathname, ...how].filter(Boolean).join(' '))) as unknown as typeof dom.open));
beforeEach(() => void (gone.length = 0));
let undo: (() => void)[] = [];
afterEach(() => {
  cleanup();
  for (const fn of undo.reverse()) fn();
  undo = [];
});

const item = (id: string, more: Partial<SideNavItem> = {}): SideNavItem => ({ id, label: id[0]!.toUpperCase() + id.slice(1), icon: HeartIcon, href: `/${id}`, ...more });
const many = (n: number): SideNavItem[] => Array.from({ length: n }, (_, i) => item(`p${i}`));
const HOME: SideNavGroup = { id: 'home', items: [item('start'), item('drafts', { count: 12 }), item('inbox', { badge: 3 }), item('news', { badge: 'dot' })] };
const WORK: SideNavGroup = { id: 'work', label: 'Projects', grow: true, items: [item('boats'), item('cars'), item('trains')] };
const side = (more: Partial<SideNavProps> = {}): ReactNode => h(SideNav, { label: 'Studio', groups: [HOME, WORK], current: 'start', ...more });

const root = () => dom.document.querySelector<HTMLElement>('.pu-sidenav')!;
const nav = () => dom.document.querySelector<HTMLElement>('.pu-sidenav__nav')!;
const place = (id: string) => dom.document.querySelector<HTMLElement>(`.pu-sidenav [data-place="${id}"]`)!;
const places = () => Array.from(dom.document.querySelectorAll<HTMLElement>('.pu-sidenav [data-place]'));
const stops = () => places().filter((one) => one.tabIndex === 0).map((one) => one.dataset.place);
const at = () => dom.document.activeElement?.closest('[data-place]')?.getAttribute('data-place');
const field = () => dom.document.querySelector<HTMLInputElement>('.pu-sidenav__field');
const typing = () => field() !== null;
const toggle = () => dom.document.querySelector<HTMLButtonElement>('.pu-sidenav__fold')!;
const tip = () => dom.document.querySelector('.pu-tooltip')?.textContent ?? null;
const announced = () => dom.document.querySelector('[data-pop-ui-announcer]')?.textContent ?? '';
const menuLines = () => Array.from(dom.document.querySelectorAll('.pu-menu__line .pu-menu__word')).map((one) => one.textContent);
const line = (word: string) => Array.from(dom.document.querySelectorAll('.pu-menu__line')).find((one) => one.querySelector('.pu-menu__word')?.textContent === word)!;
const focus = (el: HTMLElement) => act(() => el.focus());
const go = (name: string, repeat = false) => {
  act(() => key(dom.document.activeElement!, 'keydown', name, { repeat }));
  return at();
};
const click = (el: Element, more: MouseEventInit = {}) => {
  const event = new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, ...more });
  fire(el, event);
  return event;
};
const type = (value: string) => {
  field()!.value = value;
  fire(field()!, new dom.Event('input', { bubbles: true }));
};

/**
 * The side as a browser lays it out: `room.width` px wide (a rail under 120, nothing at 0), and in the group that grows a
 * list `room.view` px tall, whose places are 28 px each, 36 in a rail.
 */
function laidOut(view = 140): { width: number; view: number; list(): HTMLElement; scroll(top: number): void } {
  const room = {
    width: 248,
    view,
    list: () => dom.document.querySelector<HTMLElement>('[data-grow] > .pu-sidenav__list')!,
    /** A hand scrolls the list there. */
    scroll: (top: number) => {
      room.list().scrollTop = top;
      act(() => void room.list().dispatchEvent(new dom.Event('scroll')));
    },
  };
  const proto = dom.HTMLElement.prototype;
  const tall = () => (room.width > 120 ? 28 : 36);
  const grows = (el: Element | null) => el?.matches('[data-grow] > .pu-sidenav__list') === true;
  const tops = new WeakMap<Element, number>();
  const most = (list: Element) => Math.max(0, list.children.length * tall() - room.view);
  const { getBoundingClientRect } = proto;
  const kept = ['scrollTop', 'offsetWidth', 'offsetHeight'].map((name) => [name, Object.getOwnPropertyDescriptor(proto, name)] as const);
  Object.defineProperty(proto, 'scrollTop', {
    configurable: true,
    get(this: HTMLElement) { return grows(this) ? Math.min(tops.get(this) ?? 0, most(this)) : 0; },
    set(this: HTMLElement, top: number) { if (grows(this)) tops.set(this, Math.min(Math.max(0, top), most(this))); },
  });
  Object.defineProperty(proto, 'offsetWidth', { configurable: true, get(this: HTMLElement) { return this.matches('.pu-sidenav__box') ? room.width : 0; } });
  Object.defineProperty(proto, 'offsetHeight', { configurable: true, get(this: HTMLElement) { return this.getBoundingClientRect().height; } });
  proto.getBoundingClientRect = function (this: HTMLElement) {
    const row = this.closest('.pu-sidenav__row');
    const list = row?.parentElement ?? null;
    const [top, height] = grows(this) ? [100, room.view] : this.matches('[data-grow]') ? [100, room.view] : this.matches('.pu-sidenav__groups') ? [0, 1000] : row ? [Array.from(list!.children).indexOf(row) * tall() + (grows(list) ? 100 - list!.scrollTop : 0), tall()] : [0, 0];
    return { left: 0, right: 0, width: 0, top, bottom: top + height, height, x: 0, y: top, toJSON() {} } as DOMRect;
  };
  undo.push(() => {
    for (const [name, had] of kept) if (had) Object.defineProperty(proto, name, had); else delete (proto as unknown as Record<string, unknown>)[name];
    proto.getBoundingClientRect = getBoundingClientRect;
  });
  return room;
}
/** Whether a place stands whole in the list that grows. */
const inSight = (id: string, room: { view: number }): boolean => {
  const { top, bottom } = place(id).getBoundingClientRect();
  return top >= 100 && bottom <= 100 + room.view;
};

// ------------------------------------------------------------------------------------------------------ places

test('navigation with a name; a place with an address is a link, one without a button; the one where one is says so, once', () => {
  mount(side({ groups: [{ id: 'a', items: [item('start'), { id: 'tools', label: 'Tools', icon: HeartIcon }] }, { id: 'b', label: 'Again', items: [item('start'), item('cars')] }] }));
  assert.deepEqual([nav().localName, nav().getAttribute('aria-label')], ['nav', 'Studio']);
  assert.deepEqual(places().map((one) => [one.localName, one.getAttribute('href'), one.getAttribute('aria-current')]), [['a', '/start', 'page'], ['button', null, null], ['a', '/start', null], ['a', '/cars', null]]);
});

test('each list is named by its heading, and one without a heading by nothing', () => {
  mount(side());
  const lists = Array.from(dom.document.querySelectorAll('.pu-sidenav__list'));
  assert.deepEqual(lists.map((list) => dom.document.getElementById(list.getAttribute('aria-labelledby') ?? 'none')?.textContent ?? null), [null, 'Projects']);
  assert.deepEqual(lists.map((list) => list.getAttribute('role')), ['list', 'list'], 'Safari takes the role from a list drawn without its marks');
});

test('how many it holds and what is new are heard after its name, the same whole or folded; its words are drawn in both', () => {
  const m = mount(side({ folded: false }));
  const said = () => ['start', 'drafts', 'inbox', 'news'].map((id) => place(id).getAttribute('aria-label') ?? place(id).querySelector('.pu-sidenav__word')!.textContent);
  const words = ['Start', 'Drafts, 12', 'Inbox, 3 new', 'News, new'];
  assert.deepEqual(said(), words);
  const [before] = places();
  m.render(side({ folded: true }));
  assert.deepEqual(said(), words);
  same(places()[0], before, 'the very same place');
  assert.equal(place('drafts').querySelector('.pu-sidenav__count')!.textContent, '12');
});

test('a press tells which, once, with its event; a link is followed all the same, unless the event is stopped; a button only tells', () => {
  const told: string[] = [];
  let stop = false;
  mount(side({ groups: [HOME, { id: 'more', items: [{ id: 'tools', label: 'Tools' }] }], onNavigate: (id, event) => { told.push(`${id} ${event.type}`); if (stop) event.preventDefault(); } }));
  press(place('drafts'));
  press(place('tools'));
  assert.deepEqual([told, gone], [['drafts click', 'tools click'], ['/drafts _self']]);
  stop = true;
  press(place('inbox'));
  assert.deepEqual([told.length, gone.length], [3, 1]);
});

test('a link pressed with ⌘, ⌃, ⇧ or ⌥, with another button, or that opens elsewhere by itself, is the browser’s: not told, not stopped', () => {
  const told: string[] = [];
  const m = mount(side({ onNavigate: (id) => told.push(id) }));
  for (const held of [{ metaKey: true }, { ctrlKey: true }, { shiftKey: true }, { altKey: true }, { button: 1 }]) assert.equal(click(place('drafts'), held).defaultPrevented, false, JSON.stringify(held));
  m.render(side({ onNavigate: (id) => told.push(id), render: (props) => h('a', { ...props, target: '_blank' }) }));
  click(place('drafts'));
  assert.equal(told.length, 0);
  m.render(side({ onNavigate: (id) => told.push(id), render: (props) => h('a', { ...props, target: '_self' }) }));
  click(place('drafts'));
  assert.deepEqual(told, ['drafts']);
});

test('a link whose press its own handler has stopped goes nowhere, and nobody is told', () => {
  const told: string[] = [];
  mount(side({ onNavigate: (id) => told.push(id), render: h('a', { onClick: (event: MouseEvent) => event.preventDefault() } as never) }));
  click(place('drafts'));
  assert.deepEqual(told, []);
});

test('a router draws the links: an element of its own, or a function that knows where one is; the keyboard reaches them', () => {
  const Link = (props: { href?: string; children?: ReactNode }) => h('a', { ...props, 'data-router': '' });
  const m = mount(side({ render: h(Link, {}) }));
  assert.ok(places().every((one) => one.hasAttribute('data-router')));
  focus(place('start'));
  assert.equal(go('ArrowDown'), 'drafts');
  m.render(side({ render: (props, state) => h('a', { ...props, 'data-is': `${state.id} ${state.href} ${state.current}` }) }));
  assert.deepEqual(places().slice(0, 2).map((one) => one.dataset.is), ['start /start true', 'drafts /drafts false']);
});

test('a place that is off goes nowhere: true is passed by, a reason is reached and heard, and shown on rest', () => {
  const told: string[] = [];
  mount(side({ onNavigate: (id) => told.push(id), groups: [{ id: 'a', items: [item('start'), item('drafts', { disabled: 'Nothing is drafted yet' }), item('inbox', { disabled: true }), { id: 'tools', label: 'Tools', disabled: true }, item('cars')] }] }));
  assert.deepEqual(['drafts', 'inbox', 'tools'].map((id) => [place(id).localName, place(id).getAttribute('href'), place(id).getAttribute('aria-disabled'), place(id).getAttribute('aria-description')]), [['a', null, 'true', 'Nothing is drafted yet'], ['a', null, 'true', null], ['button', null, null, null]]);
  for (const id of ['drafts', 'inbox']) assert.ok(click(place(id)).defaultPrevented);
  assert.deepEqual([told, gone], [[], []]);
  focus(place('start'));
  assert.equal(go('ArrowDown'), 'drafts');
  assert.equal(tip(), 'DraftsNothing is drafted yet');
  assert.equal(go('ArrowDown'), 'cars', 'past the two that are only off');
});

test('rows still to come are drawn and not read; the list says it is busy', () => {
  mount(side({ groups: [{ ...WORK, loading: 3 }] }));
  const list = dom.document.querySelector('.pu-sidenav__list')!;
  assert.equal(list.getAttribute('aria-busy'), 'true');
  assert.deepEqual(Array.from(list.children).map((row) => row.getAttribute('aria-hidden')), [null, null, null, 'true', 'true', 'true']);
});

test('the find opens what the application gives, and says its key; a + at the end of a heading adds', () => {
  dom.document.documentElement.setAttribute('data-os', 'mac');
  const told: string[] = [];
  mount(side({ find: { label: 'Find', keys: '⌘ K', onFind: () => told.push('find') }, groups: [HOME, { ...WORK, add: { label: 'New project', onAdd: () => told.push('add') } }] }));
  const find = dom.document.querySelector('.pu-sidenav__find')!;
  assert.equal(find.getAttribute('aria-keyshortcuts'), 'Meta+K');
  press(find);
  press(dom.document.querySelector('[aria-label="New project"]')!);
  assert.deepEqual(told, ['find', 'add']);
});

test('a place without an icon keeps the room of the others’ before its words; its letter is that of its name, an emoji whole', () => {
  mount(side({ groups: [{ id: 'a', items: [item('start'), { id: 'b', label: ' élan' }] }, { id: 'b', items: [{ id: 'c', label: '👩‍🚀 Moon' }] }] }));
  const letter = (id: string) => [place(id).querySelector('.pu-sidenav__sign')!.getAttribute('data-letter'), place(id).querySelector('.pu-sidenav__sign')!.textContent];
  assert.deepEqual([letter('b'), letter('c')], [['room', 'é'], ['', '👩‍🚀']]);
  assert.equal(place('start').querySelector('.pu-sidenav__sign')!.getAttribute('data-letter'), null);
});

test('a picture that is not there yet, however an application says so, leaves the icon or the letter to stand', () => {
  for (const picture of [undefined, null, '', false]) {
    mount(side({ groups: [{ id: 'a', items: [item('boats', { picture }), { id: 'cars', label: 'Cars', picture }] }, { id: 'b', items: [{ id: 'trains', label: 'Trains', picture }] }] }));
    const sign = (id: string) => place(id).querySelector('.pu-sidenav__sign')!;
    assert.deepEqual([sign('boats').querySelector('svg') !== null, sign('cars').textContent, sign('cars').getAttribute('data-letter'), sign('trains').getAttribute('data-letter')], [true, 'C', 'room', ''], String(picture));
    assert.ok(!dom.document.querySelector('[data-picture]'));
    cleanup();
  }
});

// ------------------------------------------------------------------------------------------------------- its fold

test('its button folds it and opens it, tells which, and says so once; the names stay', () => {
  const told: boolean[] = [];
  mount(side({ onFold: (folded) => told.push(folded), foldKeys: '⌘ \\' }));
  assert.deepEqual([toggle().getAttribute('aria-label'), root().hasAttribute('data-folded')], ['Fold the side', false]);
  assert.ok(toggle().getAttribute('aria-keyshortcuts'));
  press(toggle());
  assert.deepEqual([toggle().getAttribute('aria-label'), root().dataset.held, announced(), told], ['Open the side', 'rail', 'Side folded', [true]]);
  press(toggle());
  assert.deepEqual([root().dataset.held, announced(), told], ['whole', 'Side open', [true, false]]);
});

test('a double press on the fold is one: its second half presses nothing that has come under the pointer, a place or the page’s; the next press is itself again', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  undo.push(() => {
    mock.timers.tick(500);
    mock.timers.reset();
  });
  const here = { clientX: 20, clientY: 20 };
  const went: string[] = [];
  const more: Partial<SideNavProps> = { onNavigate: (id, event) => { event.preventDefault(); went.push(id); }, find: { label: 'Find', onFind: () => void went.push('find') }, onFold: (folded) => void went.push(`fold ${folded}`) };
  mount(h('div', null, side(more), h('button', { id: 'page', onClick: () => went.push('page') }, 'Page')));
  const page = dom.document.querySelector('#page')!;
  // However a browser counts them: under a finger some call each the first.
  click(toggle(), here);
  const second = [click(place('start'), here), click(page, { ...here, detail: 2 }), click(toggle(), { ...here, detail: 3 })];
  assert.deepEqual([went.splice(0), second.map((event) => event.defaultPrevented)], [['fold true'], [true, true, true]]);
  act(() => mock.timers.tick(500));
  click(page, here);
  assert.deepEqual(went.splice(0), ['page'], 'after a rest a press is one of its own');
  // Folded by a key there is no second half.
  click(toggle(), { ...here, detail: 0 });
  click(page, here);
  assert.deepEqual(went, ['fold false', 'page']);
});

test('forced by the application, a press only asks, and is answered as the application folds it; what nobody pressed is not said; without onFold there is no button', () => {
  const quiet = () => dom.document.querySelector('[data-pop-ui-announcer]')?.replaceChildren();
  const told: boolean[] = [];
  const tree = (folded: boolean) => side({ folded, onFold: (to) => told.push(to) });
  const m = mount(tree(false));
  quiet();
  press(toggle());
  assert.deepEqual([told, root().dataset.held, announced()], [[true], 'whole', '']);
  m.render(tree(true));
  assert.deepEqual([root().dataset.held, announced()], ['rail', 'Side folded']);
  quiet();
  m.render(tree(false));
  m.render(tree(true));
  assert.equal(announced(), '');
  m.render(side({ folded: true }));
  assert.ok(!dom.document.querySelector('.pu-sidenav__fold'));
});

test('in a rail a place says in its tooltip all that is heard of it; whole, only a name that is cut has one', () => {
  const m = mount(side({ folded: true }));
  focus(place('start'));
  assert.equal(go('ArrowDown'), 'drafts');
  assert.equal(tip(), 'Drafts, 12');
  m.render(side({ folded: false }));
  assert.equal(tip(), null);
  const word = place('inbox').querySelector('.pu-sidenav__word')!;
  Object.defineProperty(word, 'scrollWidth', { configurable: true, value: 300 });
  Object.defineProperty(word, 'clientWidth', { configurable: true, value: 180 });
  assert.equal(go('ArrowDown'), 'inbox');
  assert.equal(tip(), 'Inbox');
});

test('the keyboard stays on its place as the side is folded and opened', () => {
  const m = mount(side({ folded: false }));
  focus(place('cars'));
  const el = dom.document.activeElement;
  m.render(side({ folded: true }));
  m.render(side({ folded: false }));
  same(dom.document.activeElement, el);
});

// ---------------------------------------------------------------------------------------------------- the keyboard

test('⇥ stops once in a group: where one is, or its first; and at the one in hand while the keyboard is there', () => {
  mount(side());
  assert.deepEqual(stops(), ['start', 'boats']);
  focus(place('start'));
  go('ArrowDown');
  assert.deepEqual(stops(), ['drafts', 'boats']);
  focus(place('cars'));
  assert.deepEqual(stops(), ['start', 'cars']);
  act(() => (dom.document.activeElement as HTMLElement).blur());
  assert.deepEqual(stops(), ['start', 'boats'], 'left, it is where one is again');
});

test('the arrows walk through every place of the side, group after group, and stop at its ends; Home and End', () => {
  mount(side());
  focus(place('start'));
  assert.deepEqual([go('ArrowUp'), go('ArrowDown'), go('End'), go('ArrowDown'), go('Home')], ['start', 'drafts', 'trains', 'trains', 'start']);
  focus(place('news'));
  assert.equal(go('ArrowDown'), 'boats');
  assert.equal(go('ArrowUp'), 'news');
  assert.ok(!typeKey(place('news'), 'ArrowDown', { altKey: true }).defaultPrevented, 'a key with ⌥ is somebody else’s');
});

test('one taken away with the keyboard on it gives it to the one in its place in its group; the last, to the one before; with its group, to the side', () => {
  const m = mount(side());
  const show = (...groups: [string, string[]][]) => m.render(side({ groups: groups.map(([id, ids]) => ({ id, items: ids.map((one) => item(one)) })) }));
  focus(place('cars'));
  show(['home', ['start', 'drafts']], ['work', ['boats', 'trains']]);
  assert.equal(at(), 'trains');
  show(['home', ['start', 'drafts']], ['work', ['boats']]);
  assert.equal(at(), 'boats');
  show(['home', ['start', 'drafts']], ['work', []]);
  assert.equal(at(), 'drafts', 'where it stood in the side');
  show(['home', []], ['work', []]);
  same(dom.document.activeElement, toggle(), 'none left: the side’s first control');
  // Others before it had gone first: its place is where it stood last.
  show(['work', ['a', 'b', 'c', 'd', 'e']]);
  focus(place('c'));
  show(['work', ['c', 'd', 'e']]);
  show(['work', ['d', 'e']]);
  assert.equal(at(), 'd');
});

test('moved, renamed or drawn anew in another group, a place keeps the keyboard; turned off, it gives it on; nobody else’s is taken', () => {
  const m = mount(h('div', null, h('input', { id: 'words' }), side()));
  const show = (groups: SideNavGroup[]) => m.render(h('div', null, h('input', { id: 'words' }), side({ groups })));
  focus(place('cars'));
  show([HOME, { ...WORK, items: [WORK.items[1]!, { ...WORK.items[0]!, label: 'Ships' }] }]);
  assert.equal(at(), 'cars');
  show([{ ...HOME, items: [...HOME.items, WORK.items[1]!] }, { ...WORK, items: [WORK.items[0]!] }]);
  assert.equal(at(), 'cars', 'in the other group');
  show([{ ...HOME, items: HOME.items.map((one) => one) }, { ...WORK, items: [WORK.items[0]!, item('cars', { disabled: true }), WORK.items[2]!] }]);
  assert.notEqual(at(), 'cars');
  assert.ok(at());
  const tools = (disabled: boolean): SideNavGroup[] => [{ id: 'b', items: [{ id: 'tools', label: 'Tools', disabled }, item('boats')] }];
  show(tools(false));
  focus(place('tools'));
  show(tools(true));
  assert.equal(at(), 'boats', 'a button is the same button, turned off');
  const words = dom.document.getElementById('words')!;
  focus(words);
  show([HOME]);
  same(dom.document.activeElement, words);
});

test('a place deleted from its own menu: the keyboard goes to the one in its place as the menu closes', async () => {
  function App(): ReactNode {
    const [ids, setIds] = useState(['boats', 'cars', 'trains']);
    return side({ groups: [{ id: 'work', items: ids.map((id) => item(id, { menu: [{ id: 'delete', label: 'Delete', onSelect: () => setIds(ids.filter((one) => one !== id)) }] })) }] });
  }
  mount(h(App));
  focus(place('cars'));
  act(() => key(place('cars'), 'keydown', 'F10', { shiftKey: true }));
  await act(async () => press(line('Delete')));
  await act(async () => runFrame());
  assert.deepEqual([places().map((one) => one.dataset.place), at()], [['boats', 'trains'], 'trains']);
});

/** A question that the application draws over its side, about one of its places. */
function Asks(props: { groups: SideNavGroup[]; asks: boolean }): ReactNode {
  const question = useRef<HTMLDivElement | null>(null);
  useOverlay(props.asks, question, { onClose: () => {} });
  return h('div', null, side({ groups: props.groups }), props.asks ? h('div', { ref: question, role: 'dialog' }, h('button', { id: 'yes', type: 'button' }, 'Delete')) : null);
}

test('what was opened over a place closes when that has gone: the one in its place has the keyboard, and not before', async () => {
  const left: SideNavGroup = { ...WORK, items: [WORK.items[0]!, WORK.items[2]!] };
  const m = mount(h(Asks, { groups: [WORK], asks: false }));
  focus(place('cars'));
  m.render(h(Asks, { groups: [WORK], asks: true }));
  const yes = dom.document.getElementById('yes')!;
  focus(yes);
  m.render(h(Asks, { groups: [left], asks: true }));
  same(dom.document.activeElement, yes);
  await act(async () => m.render(h(Asks, { groups: [left], asks: false })));
  assert.equal(at(), 'trains');
});

test('the browser’s own dialog gives the keyboard to nobody where the place it was opened from has gone: the side does', () => {
  const m = mount(side());
  const over = dom.document.createElement('dialog');
  const yes = dom.document.createElement('button');
  over.append(yes);
  dom.document.body.append(over);
  undo.push(() => over.remove());
  focus(place('cars'));
  focus(yes);
  m.render(side({ groups: [HOME, { ...WORK, items: [WORK.items[0]!, WORK.items[2]!] }] }));
  act(() => {
    yes.blur();
    over.dispatchEvent(new dom.Event('close'));
  });
  assert.equal(at(), 'trains');
});

test('nor by a dialog of the browser’s that closes with the keyboard elsewhere: whoever has it keeps it', () => {
  mount(h('div', null, side(), h('input', { id: 'words' })));
  const over = dom.document.createElement('dialog');
  over.append(dom.document.createElement('button'));
  dom.document.body.append(over);
  undo.push(() => over.remove());
  focus(place('cars'));
  focus(over.querySelector('button')!);
  const words = dom.document.getElementById('words')!;
  // Put there by the application as the answer is given, before the dialog says that it has closed.
  act(() => words.focus());
  act(() => void over.dispatchEvent(new dom.Event('close')));
  same(dom.document.activeElement, words);
});

test('the window left for another with the keyboard on a place, which goes meanwhile: the one in its place has it as the window is come back to', () => {
  const m = mount(side());
  focus(place('cars'));
  // The window loses the focus and the place keeps it: it is the page's own still.
  act(() => void place('cars').dispatchEvent(new dom.FocusEvent('focusout', { bubbles: true })));
  m.render(side({ groups: [HOME, { ...WORK, items: [WORK.items[0]!, WORK.items[2]!] }] }));
  assert.equal(at(), 'trains');
});

test('a menu opened by a right click and left by a press elsewhere: the side takes no keyboard as it is next drawn', async () => {
  const tree = () => side({ groups: [{ id: 'work', items: [item('cars', { menu: [{ id: 'share', label: 'Share', onSelect: () => {} }] })] }] });
  const m = mount(tree());
  rightClick(place('cars'));
  assert.deepEqual(menuLines(), ['Open in a new tab', 'Share']);
  await act(async () => press(dom.document.body));
  await act(async () => runFrame());
  assert.deepEqual(menuLines(), []);
  same(dom.document.activeElement, dom.document.body);
  m.render(tree());
  same(dom.document.activeElement, dom.document.body);
});

test('a press draws two rows again, the one left and the one come to, however long the side; an arrow, two; a drawing with the same places, none', () => {
  const drawn: string[] = [];
  const items = many(200).map((one): SideNavItem => ({ ...one, icon: () => { drawn.push(one.id); return h('svg'); } }));
  const tree = (current: string) => side({ groups: [{ id: 'all', items }], current });
  const m = mount(tree('p3'));
  drawn.length = 0;
  m.render(tree('p3'));
  assert.deepEqual(drawn, []);
  m.render(tree('p90'));
  assert.deepEqual(drawn, ['p3', 'p90']);
  focus(place('p90'));
  drawn.length = 0;
  go('ArrowDown');
  assert.deepEqual(drawn, ['p90', 'p91']);
});

// ----------------------------------------------------------------------------------------------- a name in place

const renames = (commits: Commit<string>[]): SideNavGroup[] => [{ id: 'work', items: ['boats', 'cars'].map((id) => item(id, { onRename: (commit) => commits.push(commit) })) }];

test('F2 types its name where it stands: ↵ keeps it in one commit, and the place has the keyboard again', () => {
  const commits: Commit<string>[] = [];
  mount(side({ groups: renames(commits) }));
  focus(place('cars'));
  typeKey(place('cars'), 'F2');
  same(dom.document.activeElement, field());
  assert.deepEqual([field()!.value, field()!.getAttribute('aria-label'), at()], ['Cars', 'Rename', 'cars']);
  type('Old cars');
  typeKey(field()!, 'ArrowDown');
  assert.ok(field(), 'an arrow is the field’s own');
  typeKey(field()!, 'Enter');
  assert.deepEqual(commits.map(({ value, from, label }) => [value, from, label]), [['Old cars', 'Cars', 'Rename']]);
  assert.deepEqual([typing(), dom.document.activeElement === place('cars')], [false, true]);
});

test('Esc puts the name back, and so do no words; the same words are no commit', () => {
  const commits: Commit<string>[] = [];
  mount(side({ groups: renames(commits) }));
  for (const [words, end] of [['Trains', 'Escape'], ['  ', 'Enter'], ['Cars', 'Enter']] as const) {
    focus(place('cars'));
    typeKey(place('cars'), 'F2');
    type(words);
    typeKey(field()!, end);
    assert.deepEqual([typing(), at()], [false, 'cars'], end);
  }
  assert.deepEqual(commits, []);
});

test('a name half typed is kept by a press anywhere, also on what takes no focus from its field: one commit', () => {
  const commits: Commit<string>[] = [];
  mount(h('div', null, h('div', { id: 'picture' }), side({ groups: renames(commits) })));
  focus(place('cars'));
  typeKey(place('cars'), 'F2');
  type('Trains');
  press(dom.document.getElementById('picture')!);
  assert.deepEqual(commits.map((c) => c.value), ['Trains']);
  act(() => field()!.blur());
  assert.deepEqual([typing(), commits.length], [false, 1], 'left then, it is not told twice');
});

test('the side folds over a name half typed: kept, once', async () => {
  const commits: Commit<string>[] = [];
  const m = mount(side({ folded: false, groups: renames(commits) }));
  focus(place('cars'));
  typeKey(place('cars'), 'F2');
  type('Trains');
  await act(async () => m.render(side({ folded: true, groups: renames(commits) })));
  assert.deepEqual([typing(), commits.map((c) => c.value)], [false, ['Trains']]);
  typeKey(place('cars'), 'F2');
  assert.equal(typing(), false, 'a rail has no room to type in');
});

test('a name kept by the press that folds the side, which takes no focus from its field in Safari: opened again, it is a place', async () => {
  const commits: Commit<string>[] = [];
  mount(side({ groups: renames(commits) }));
  focus(place('cars'));
  typeKey(place('cars'), 'F2');
  type('Trains');
  same(dom.document.activeElement, field());
  await act(async () => press(toggle()));
  assert.deepEqual([root().hasAttribute('data-folded'), commits.map((c) => c.value)], [true, ['Trains']]);
  await act(async () => press(toggle()));
  assert.deepEqual([root().hasAttribute('data-folded'), typing(), commits.length], [false, false, 1]);
});

test('a place taken away while its name is typed has no name to keep', async () => {
  const commits: Commit<string>[] = [];
  const m = mount(side({ groups: renames(commits) }));
  focus(place('cars'));
  typeKey(place('cars'), 'F2');
  type('Trains');
  await act(async () => m.render(side({ groups: [{ id: 'work', items: [renames(commits)[0]!.items[0]!] }] })));
  assert.deepEqual([commits, at()], [[], 'boats']);
});

// --------------------------------------------------------------------------------------------------------- menus

test('a link’s own menu begins with a new tab, then its name, then its own lines', () => {
  mount(side({ groups: [{ id: 'work', items: [item('cars', { onRename: () => {}, menu: [{ id: 'share', label: 'Share', onSelect: () => {} }] })] }] }));
  assert.ok(rightClick(place('cars')).defaultPrevented);
  assert.deepEqual(menuLines(), ['Open in a new tab', 'Rename', 'Share']);
  press(line('Open in a new tab'));
  assert.deepEqual(gone, ['/cars _blank noopener']);
  rightClick(place('cars'));
  press(line('Rename'));
  assert.ok(field());
});

test('a button’s menu has no such line; a rail’s has no name to type; one that is off opens nothing in a tab', () => {
  const share = [{ id: 'share', label: 'Share', onSelect: () => {} }];
  mount(side({ folded: true, groups: [{ id: 'work', items: [{ id: 'tools', label: 'Tools', menu: share }, item('cars', { onRename: () => {}, menu: share }), item('boats', { disabled: 'Not yours', menu: share })] }] }));
  const lines = (id: string) => {
    rightClick(place(id));
    const got = menuLines();
    act(() => key(dom.document.activeElement!, 'keydown', 'Escape'));
    return got;
  };
  assert.deepEqual([lines('tools'), lines('cars'), lines('boats')], [['Share'], ['Open in a new tab', 'Share'], ['Share']]);
});

test('a link with no menu of its own keeps the browser’s, inside a context-menu provider too, unless the page has one for that very link', () => {
  const registry = (own: string) => defineMenus({ commands: { mark: { label: 'Mark as read', run: () => {} } }, menus: { window: ['mark'], [own]: ['mark'] }, rules: [{ match: '[data-place="inbox"]', menu: own }], window: 'window' });
  const tree = (own: string) => h(ContextMenuProvider, { registry: registry(own), children: side({ menu: [{ id: 'fold', label: 'Fold', onSelect: () => {} }] }) });
  const opened = (id: string) => [rightClick(place(id)).defaultPrevented, menuLines()];
  mount(tree('letters'));
  assert.deepEqual(opened('drafts'), [false, []]);
  assert.deepEqual(opened('inbox'), [true, ['Mark as read']]);
  cleanup();
  // A menu the page names "place" is that of every place.
  mount(tree('place'));
  assert.deepEqual(opened('drafts'), [true, ['Mark as read']]);
});

test('in a provider the menu keys on such a link are the browser’s too, and open the menu the page has for a link of its own', () => {
  const registry = defineMenus({ commands: { mark: { label: 'Mark as read', run: () => {} } }, menus: { window: ['mark'], letters: ['mark'] }, rules: [{ match: '[data-place="inbox"]', menu: 'letters' }], window: 'window' });
  mount(h(ContextMenuProvider, { registry, children: side({ menu: [{ id: 'fold', label: 'Fold', onSelect: () => {} }] }) }));
  for (const [name, more] of [['F10', { shiftKey: true }], ['ContextMenu', {}]] as const) {
    focus(place('drafts'));
    assert.deepEqual([typeKey(place('drafts'), name, more).defaultPrevented, menuLines()], [false, []], name);
    focus(place('inbox'));
    assert.deepEqual([typeKey(place('inbox'), name, more).defaultPrevented, menuLines()], [true, ['Mark as read']], name);
    act(() => key(dom.document.activeElement!, 'keydown', 'Escape'));
  }
});

test('a link of the consumer’s in the head or the foot, and a router’s link, hear a right click before it is left to the browser', () => {
  const heard: string[] = [];
  const mine = (id: string, answers: boolean) => h('a', { id, href: `/${id}`, onContextMenu: (event: MouseEvent) => { heard.push(id); if (answers) event.preventDefault(); } } as never, id);
  const tree = h(
    'div',
    // What is round the side hears of a right click that a link has answered, and of none that is left to the browser.
    { onContextMenu: (event: MouseEvent) => void heard.push(event.defaultPrevented ? 'round it, answered' : 'round it') } as never,
    side({ head: mine('who', true), foot: mine('me', false), menu: [{ id: 'fold', label: 'Fold', onSelect: () => {} }], render: h('a', { onContextMenu: () => heard.push('link') }) as never }),
  );
  for (const provided of [false, true]) {
    mount(provided ? h(ContextMenuProvider, { registry: defineMenus({ commands: { mark: { label: 'Mark as read', run: () => {} } }, menus: { window: ['mark'] }, rules: [], window: 'window' }), children: tree }) : tree);
    const asked = [dom.document.querySelector('#who')!, dom.document.querySelector('#me')!, place('drafts')].map((el) => rightClick(el).defaultPrevented);
    assert.deepEqual([heard.splice(0), asked, menuLines()], [['who', 'round it, answered', 'me', 'link'], [true, false, false], []], provided ? 'in a provider' : 'outside one');
    cleanup();
  }
});

test('the side’s own menu opens on its ground and not on a place', () => {
  mount(side({ menu: [{ id: 'sort', label: 'Sort by name', onSelect: () => {} }], groups: [HOME, { id: 'b', items: [{ id: 'tools', label: 'Tools' }] }] }));
  assert.ok(!contextMenu(place('drafts')).defaultPrevented);
  assert.deepEqual(menuLines(), []);
  act(() => void contextMenu(dom.document.querySelector('.pu-sidenav__groups')!));
  assert.deepEqual(menuLines(), ['Sort by name']);
});

test('⇧ F10 opens the side’s own menu on a control that has none, and gives the keyboard back; on a link it is the browser’s; the arrows are not lost', () => {
  mount(side({ menu: [{ id: 'sort', label: 'Sort by name', onSelect: () => {} }], groups: [HOME, { id: 'b', items: [{ id: 'tools', label: 'Tools' }, { id: 'own', label: 'Own', menu: [{ id: 'mine', label: 'Mine', onSelect: () => {} }] }] }] }));
  const asked = (el: HTMLElement) => {
    focus(el);
    const { defaultPrevented } = typeKey(el, 'F10', { shiftKey: true });
    const lines = menuLines();
    if (lines.length) act(() => key(dom.document.activeElement!, 'keydown', 'Escape'));
    return [defaultPrevented, lines, dom.document.activeElement === el];
  };
  assert.deepEqual(asked(toggle()), [true, ['Sort by name'], true]);
  assert.deepEqual(asked(place('tools')), [true, ['Sort by name'], true]);
  assert.deepEqual(asked(place('own')), [true, ['Mine'], true]);
  assert.deepEqual(asked(place('drafts')), [false, [], true]);
  assert.equal(go('ArrowDown'), 'inbox');
});

test('over a name being typed, or a field of the application’s, the side’s own menu does not open, by a key or a right click: that is the text’s', () => {
  mount(side({ head: h('input', { id: 'filter' }), menu: [{ id: 'sort', label: 'Sort by name', onSelect: () => {} }], groups: [{ id: 'work', items: [item('boats', { onRename: () => {} })] }] }));
  const asked = (el: HTMLElement) => [
    ...([['F10', { shiftKey: true }], ['ContextMenu', {}]] as const).map(([name, more]) => typeKey(el, name, more).defaultPrevented),
    rightClick(el).defaultPrevented,
    menuLines(),
  ];
  const filter = dom.document.querySelector<HTMLElement>('#filter')!;
  focus(filter);
  assert.deepEqual(asked(filter), [false, false, false, []]);
  focus(place('boats'));
  typeKey(place('boats'), 'F2');
  assert.ok(typing());
  assert.deepEqual([asked(field()!), typing()], [[false, false, false, []], true]);
});

test('a finger held on the side’s ground opens its menu, and held on a control of it does not: that is pressed', async () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  undo.push(() => mock.timers.reset());
  mount(side({ menu: [{ id: 'sort', label: 'Sort by name', onSelect: () => {} }] }));
  const hold = async (el: Element) => {
    act(() => pointer(el, 'pointerdown', 20, { pointerType: 'touch' }));
    await act(async () => mock.timers.tick(600));
    act(() => pointer(el, 'pointerup', 20, { pointerType: 'touch' }));
    return menuLines();
  };
  assert.deepEqual(await hold(toggle()), []);
  assert.deepEqual(await hold(dom.document.querySelector('.pu-sidenav__groups')!), ['Sort by name']);
});

// -------------------------------------------------------------------------------------------------- what scrolls

const LONG: SideNavGroup = { id: 'work', label: 'Projects', grow: true, items: many(40) };
const long = (current: string | null, more: Partial<SideNavProps> = {}) => side({ groups: [LONG], current, ...more });

test('the place one is at is brought into view as the side comes, with a row after it; then it is a hand’s to scroll', () => {
  const room = laidOut();
  const m = mount(long('p30'));
  assert.equal(room.list().scrollTop, 32 * 28 - 140);
  room.scroll(0);
  m.render(long('p30'));
  assert.equal(room.list().scrollTop, 0, 'drawn again, it is not brought back');
});

test('come to from further down, a place has its row of air over it', () => {
  const room = laidOut();
  const m = mount(long('p30'));
  m.render(long('p10'));
  assert.equal(room.list().scrollTop, 9 * 28);
});

test('gone to by a press here, nothing moves; come to by anything else, it is brought in once; not under a hand that is scrolling', () => {
  const room = laidOut();
  const m = mount(long('p0'));
  room.scroll(290);
  for (let i = 0; i < 20; i += 1) runFrame();
  // Its lower half is cut: a press on it is a press on what is seen.
  press(place('p15'));
  m.render(long('p15'));
  assert.equal(room.list().scrollTop, 290);
  m.render(long('p35'));
  assert.ok(inSight('p35', room));
  room.scroll(300);
  m.render(long('p2'));
  assert.equal(room.list().scrollTop, 300, 'a hand is on it');
  for (let i = 0; i < 20; i += 1) runFrame();
  m.render(long('p2'));
  assert.equal(room.list().scrollTop, 300, 'and has chosen what to look at');
});

test('a place that is still to come is brought in as it comes, unless a hand has moved the list meanwhile', () => {
  const room = laidOut();
  const some = (n: number) => long('p30', { groups: [{ ...LONG, items: many(n), loading: 40 - n }] });
  const m = mount(some(20));
  m.render(some(40));
  assert.ok(inSight('p30', room));
  cleanup();
  const again = mount(some(20));
  room.scroll(100);
  for (let i = 0; i < 20; i += 1) runFrame();
  again.render(some(40));
  assert.equal(room.list().scrollTop, 100);
});

test('a finger that rests on the side keeps the list where it is', () => {
  const room = laidOut();
  const m = mount(long('p0'));
  const touch = (type: string, touches: unknown[]) => fire(place('p1'), Object.assign(new dom.Event(type, { bubbles: true }), { touches }));
  touch('touchstart', [{}]);
  m.render(long('p35'));
  assert.equal(room.list().scrollTop, 0);
  touch('touchend', []);
  m.render(long('p30'));
  assert.ok(inSight('p30', room));
});

test('the place a key goes to is brought into view, by the least that shows it; one that is pressed does not move under the press', () => {
  const room = laidOut();
  mount(long('p0'));
  focus(place('p4'));
  assert.equal(room.list().scrollTop, 0);
  go('ArrowDown');
  assert.equal(room.list().scrollTop, 6 * 28 - 140);
  const { matches } = dom.Element.prototype;
  dom.Element.prototype.matches = function (this: Element, selector: string) {
    return selector === ':focus-visible' ? false : matches.call(this, selector);
  } as typeof matches;
  undo.push(() => void (dom.Element.prototype.matches = matches));
  focus(place('p9'));
  assert.equal(room.list().scrollTop, 6 * 28 - 140);
});

test('folded, a list goes on from the row it stood at, and is back where it was when the side is opened', () => {
  const resize = fakeResize();
  undo.push(resize.undo);
  const room = laidOut();
  const m = mount(long('p0'));
  const box = dom.document.querySelector('.pu-sidenav__box')!;
  resize.fire(box);
  room.scroll(10.5 * 28);
  room.width = 56;
  resize.fire(box);
  assert.equal(room.list().scrollTop, 10.5 * 36);
  // The scroll that this made is heard a moment later: it is no hand's.
  act(() => void room.list().dispatchEvent(new dom.Event('scroll')));
  room.width = 248;
  resize.fire(box);
  assert.equal(room.list().scrollTop, 10.5 * 28);
  // At its end a rail stands on a row that a whole list has no room to begin with.
  room.width = 56;
  resize.fire(box);
  room.scroll(40 * 36 - 140);
  room.width = 248;
  resize.fire(box);
  assert.equal(room.list().scrollTop, 40 * 28 - 140);
  act(() => void room.list().dispatchEvent(new dom.Event('scroll')));
  // Drawn again meanwhile, its groups made anew with the same places in them: nothing has changed.
  m.render(long('p0'));
  room.width = 56;
  resize.fire(box);
  assert.equal(room.list().scrollTop, 40 * 36 - 140);
});

test('a place with the keyboard that came into sight as the side was opened stays in sight as it is folded again', () => {
  const resize = fakeResize();
  undo.push(resize.undo);
  const room = laidOut();
  room.width = 56;
  mount(long('p0'));
  const box = dom.document.querySelector('.pu-sidenav__box')!;
  resize.fire(box);
  focus(place('p4'));
  room.scroll(0);
  assert.ok(!inSight('p4', room), 'a rail shows fewer rows');
  room.width = 248;
  resize.fire(box);
  assert.deepEqual([room.list().scrollTop, inSight('p4', room)], [0, true]);
  room.width = 56;
  resize.fire(box);
  assert.ok(inSight('p4', room));
});

test('folded with the keyboard on a place in sight, that stays in sight; one out of sight is left there', () => {
  const resize = fakeResize();
  undo.push(resize.undo);
  const room = laidOut();
  mount(long('p0'));
  const box = dom.document.querySelector('.pu-sidenav__box')!;
  resize.fire(box);
  focus(place('p14'));
  room.scroll(10 * 28);
  assert.ok(inSight('p14', room));
  room.width = 56;
  resize.fire(box);
  assert.ok(inSight('p14', room), 'four rows and a bit are shown now, and it was the fifth');
  room.width = 248;
  resize.fire(box);
  room.scroll(25 * 28);
  room.width = 56;
  resize.fire(box);
  assert.equal(room.list().scrollTop, 25 * 36);
});

test('and so where other groups stand over the one that grows, for the place with the keyboard and for the one where one is', () => {
  const resize = fakeResize();
  undo.push(resize.undo);
  for (const keyed of [true, false]) {
    const room = laidOut();
    mount(side({ groups: [HOME, LONG], current: keyed ? 'start' : 'p14' }));
    const box = dom.document.querySelector('.pu-sidenav__box')!;
    resize.fire(box);
    if (keyed) focus(place('p14'));
    room.scroll(10 * 28);
    assert.ok(inSight('p14', room));
    room.width = 56;
    resize.fire(box);
    assert.ok(inSight('p14', room), keyed ? 'with the keyboard' : 'where one is');
    cleanup();
  }
});

test('a list whose places changed with nothing scrolled goes on, folded, from what it shows then: a new one at its top, the first in sight gone to the top, those that came late', () => {
  const resize = fakeResize();
  undo.push(resize.undo);
  const room = laidOut();
  const box = () => dom.document.querySelector('.pu-sidenav__box')!;
  const fold = () => {
    room.width = 56;
    resize.fire(box());
  };
  const work = (items: SideNavItem[], more: Partial<SideNavProps & SideNavGroup> = {}) => side({ groups: [{ ...LONG, items, loading: more.loading ?? 0 }], current: more.current ?? null });
  const all = many(40);
  const m = mount(work(all, { current: 'p0' }));
  resize.fire(box());
  m.render(work([item('fresh'), ...all], { current: 'fresh' }));
  fold();
  assert.deepEqual([room.list().scrollTop, inSight('fresh', room)], [0, true]);
  cleanup();
  room.width = 248;
  const again = mount(work(all));
  resize.fire(box());
  room.scroll(20 * 28);
  again.render(work([all[20]!, ...all.filter((one) => one.id !== 'p20')]));
  fold();
  assert.equal(room.list().scrollTop, 20 * 36, 'the list has not followed it to the top');
  cleanup();
  room.width = 248;
  const late = mount(work([], { loading: 5 }));
  resize.fire(box());
  late.render(work(all, { loading: 5 }));
  fold();
  assert.equal(room.list().scrollTop, 0, 'nor the rows still to come to its foot');
});

test('folded and given other places in one drawing, a list goes on from the row it stood at before', () => {
  const resize = fakeResize();
  undo.push(resize.undo);
  const room = laidOut();
  const m = mount(long(null));
  const box = dom.document.querySelector('.pu-sidenav__box')!;
  resize.fire(box);
  room.scroll(20 * 28);
  room.width = 56;
  m.render(long(null, { groups: [{ ...LONG, items: [item('fresh'), ...many(40)] }] }));
  resize.fire(box);
  assert.equal(room.list().scrollTop, 21 * 36);
});

test('a place brought into view by the side is no hand’s scroll, heard after its places have changed too: the next is brought in at once', () => {
  const resize = fakeResize();
  undo.push(resize.undo);
  const room = laidOut();
  const m = mount(long('p0'));
  resize.fire(dom.document.querySelector('.pu-sidenav__box')!);
  const more: Partial<SideNavProps> = { groups: [{ ...LONG, items: [item('fresh'), ...many(40)] }] };
  m.render(long('p30'));
  m.render(long('p30', more));
  // The browser tells of a scroll a moment after it was made.
  act(() => void room.list().dispatchEvent(new dom.Event('scroll')));
  m.render(long('p5', more));
  assert.ok(inSight('p5', room));
});

test('a side made lower keeps its lists where they stand, whatever has the keyboard', () => {
  const resize = fakeResize();
  undo.push(resize.undo);
  const room = laidOut();
  mount(long('p0'));
  const box = dom.document.querySelector('.pu-sidenav__box')!;
  resize.fire(box);
  focus(place('p4'));
  room.view = 84;
  resize.fire(box);
  assert.equal(room.list().scrollTop, 0);
});

test('a side that is hidden waits: the place one is at is brought in as it is shown, and its lists keep where they stood', () => {
  const resize = fakeResize();
  undo.push(resize.undo);
  const room = laidOut();
  room.width = 0;
  const m = mount(long('p30'));
  const box = dom.document.querySelector('.pu-sidenav__box')!;
  resize.fire(box);
  assert.equal(room.list().scrollTop, 0);
  room.width = 248;
  resize.fire(box);
  assert.ok(inSight('p30', room));
  room.scroll(300);
  room.width = 0;
  resize.fire(box);
  m.render(long('p30'));
  room.width = 248;
  resize.fire(box);
  assert.equal(room.list().scrollTop, 300);
});

test('a side that is hidden while a menu of it closes has been asked for its place and has no keyboard: shown again and drawn, it takes none', () => {
  const resize = fakeResize();
  undo.push(resize.undo);
  const room = laidOut();
  const tree = () => side({ groups: [{ ...HOME, items: HOME.items.map((one) => ({ ...one, menu: [{ id: 'share', label: 'Share', onSelect: () => {} }] })) }] });
  const m = mount(tree());
  const box = dom.document.querySelector('.pu-sidenav__box')!;
  resize.fire(box);
  focus(place('drafts'));
  typeKey(place('drafts'), 'F10', { shiftKey: true });
  // As a browser does: what is hidden takes no keyboard.
  const { focus: real } = dom.HTMLElement.prototype;
  dom.HTMLElement.prototype.focus = function (this: HTMLElement, options?: FocusOptions) {
    if (room.width > 0 || !this.closest('.pu-sidenav')) real.call(this, options);
  };
  undo.push(() => void (dom.HTMLElement.prototype.focus = real));
  room.width = 0;
  act(() => void dom.dispatchEvent(new dom.Event('resize')));
  assert.deepEqual(menuLines(), []);
  act(() => (dom.document.activeElement as HTMLElement).blur());
  resize.fire(box);
  room.width = 248;
  resize.fire(box);
  m.render(tree());
  same(dom.document.activeElement, dom.document.body);
});

// ------------------------------------------------------------------------------------------------ words, a server

test('the words are the consumer’s own', () => {
  mount(h(MessagesProvider, { messages: { places: { foldSide: 'Einklappen', counted: (name: string, n: number) => `${name} (${n})` } } } as never, side()));
  assert.deepEqual([toggle().getAttribute('aria-label'), place('drafts').getAttribute('aria-label')], ['Einklappen', 'Drafts (12)']);
});

test('what a server sends is what the browser draws, in every state', () =>
  withoutAWord({
    whole: side({ head: h('b', null, 'Studio'), foot: h('i', null, 'v2'), find: { label: 'Find', keys: '⌘ K', onFind: () => {} }, foldKeys: '⌘ \\' }),
    folded: side({ folded: true, onFold: () => {} }),
    'forced whole': side({ folded: false }),
    'off, new, with menus': side({ groups: [{ id: 'a', items: [item('x', { disabled: 'No' }), item('y', { disabled: true }), item('z', { badge: 120, onRename: () => {}, menu: [] })] }] }),
    'still loading, right to left': h('div', { dir: 'rtl' }, side({ groups: [{ ...WORK, loading: 4, add: { label: 'New', onAdd: () => {} } }], current: null })),
    'in its shell': h(SideNav.Shell, { side: side(), phone: h('p', null, 'phone'), children: 'main' }),
  }));
