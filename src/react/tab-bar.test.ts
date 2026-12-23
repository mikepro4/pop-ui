// TabBar: a press goes there or opens a sheet, once; an item with an address is a link and stays one; five and no more;
// what is new, said and seen; one stop and the arrows; what is off says why; a finger's fill at once and its hold; the
// keyboard on the one in the place of one taken away.
import { contextMenu, dom, key, pointer } from './dom.test-helper.ts';
import { cleanup, fire, mount, press, rightClick, typeKey } from './render.test-helper.ts';
import { withoutAWord } from './server.test-helper.ts';
import { same } from './safe-assert.test-helper.ts';
import { afterEach, before, beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, type ReactNode } from 'react';
import { ContextMenuProvider, defineMenus } from './context-menu.ts';
import { MessagesProvider } from './messages-provider.ts';
import { TabBar, type TabBarItem, type TabBarProps } from './tab-bar.ts';
import { HeartIcon } from '../icons/icons.ts';

/** Where a link would have gone: this small page goes nowhere. */
const gone: string[] = [];
before(() => void (dom.open = ((href: string, target: string) => void gone.push(`${new URL(href).pathname} ${target}`)) as unknown as typeof dom.open));
beforeEach(() => void (gone.length = 0));
let undo: (() => void)[] = [];
afterEach(() => {
  cleanup();
  for (const fn of undo.reverse()) fn();
  undo = [];
  mock.timers.reset();
});

const item = (id: string, more: Partial<TabBarItem> = {}): TabBarItem => ({ id, label: id[0]!.toUpperCase() + id.slice(1), icon: HeartIcon, ...more });
const PLACES = [item('home', { href: '/' }), item('drafts', { href: '/drafts', badge: 3 }), item('library', { href: '/library', badge: 'dot' }), item('me')];
const SHEETS = [item('text', { controls: 'text-sheet' }), item('motion', { controls: 'motion-sheet', badge: 2, tone: 'key' }), item('layers', { controls: 'layers-sheet' })];

type Told = string[];
const bar = (told: Told = [], more: Partial<TabBarProps> = {}): ReactNode => h(TabBar, { items: PLACES, value: 'home', onSelect: (id) => told.push(id), ...more });
const root = () => dom.document.querySelector<HTMLElement>('.pu-tabbar')!;
const one = (id: string) => dom.document.querySelector<HTMLElement>(`.pu-tabbar [data-place="${id}"]`)!;
const at = () => dom.document.activeElement?.getAttribute('data-place');
const tip = () => dom.document.querySelector('.pu-tooltip')?.textContent ?? null;
const focus = (el: HTMLElement) => act(() => el.focus());
const click = (el: Element, more: MouseEventInit = {}) => {
  const event = new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, ...more });
  fire(el, event);
  return event;
};

test('places are navigation with a name; each with an address is a link, and the one where one is says so', () => {
  mount(bar());
  assert.deepEqual([root().localName, root().getAttribute('aria-label'), root().getAttribute('role')], ['nav', 'Places', null]);
  assert.deepEqual(PLACES.map(({ id }) => [one(id).localName, one(id).getAttribute('href'), one(id).getAttribute('aria-current')]), [['a', '/', 'page'], ['a', '/drafts', null], ['a', '/library', null], ['button', null, null]]);
  assert.ok(!root().querySelector('[aria-expanded]'), 'a place opens nothing');
});

test('items that open sheets are a toolbar: each says whether its sheet is open and which it is; none is “the page”', () => {
  mount(bar([], { items: SHEETS, value: 'text', open: 'text', label: 'Tools' }));
  assert.deepEqual([root().getAttribute('role'), root().getAttribute('aria-label')], ['toolbar', 'Tools']);
  assert.deepEqual(SHEETS.map(({ id }) => ['aria-expanded', 'aria-controls', 'aria-current'].map((name) => one(id).getAttribute(name))), [['true', 'text-sheet', null], ['false', 'motion-sheet', null], ['false', 'layers-sheet', null]]);
});

test('a press tells which, once, with its event; a link is followed all the same, unless the event is stopped', () => {
  const told: string[] = [];
  let stop = false;
  mount(bar([], { onSelect: (id, event) => { told.push(`${id} ${event.type}`); if (stop) event.preventDefault(); } }));
  press(one('me'));
  press(one('drafts'));
  assert.deepEqual([told, gone], [['me click', 'drafts click'], ['/drafts _self']]);
  stop = true;
  press(one('library'));
  assert.deepEqual([told.length, gone.length], [3, 1]);
});

test('a link pressed with ⌘, ⌃, ⇧ or ⌥, or with another button, is the browser’s: nothing is told, nothing is stopped', () => {
  const told: string[] = [];
  mount(bar(told));
  for (const held of [{ metaKey: true }, { ctrlKey: true }, { shiftKey: true }, { altKey: true }, { button: 1 }]) assert.equal(click(one('drafts'), held).defaultPrevented, false, JSON.stringify(held));
  assert.deepEqual(told, []);
});

test('a router draws the link: an element, or a function that knows where one is', () => {
  const told: string[] = [];
  const Link = (props: { to?: string; href?: string; children?: ReactNode }) => h('a', { ...props, 'data-router': '' });
  const m = mount(bar(told, { render: h(Link, {}) }));
  assert.ok(one('drafts').hasAttribute('data-router') && one('drafts').getAttribute('href') === '/drafts');
  press(one('drafts'));
  assert.deepEqual(told, ['drafts']);
  m.render(bar(told, { render: (props: object, state: { id: string; href: string; current: boolean }) => h('a', { ...props, 'data-is': `${state.id} ${state.href} ${state.current}` }) }));
  assert.equal(one('home').dataset.is, 'home / true');
});

test('a sixth is not drawn, and this is said while developing', () => {
  const said: string[] = [];
  const { warn } = console;
  console.warn = (words: string) => said.push(words);
  undo.push(() => void (console.warn = warn));
  mount(bar([], { items: ['one', 'two', 'three', 'four', 'five', 'six'].map((id) => item(id)) }));
  assert.equal(root().children.length, 5);
  assert.equal(said.length, 1);
  assert.match(said[0]!, /TabBar has 6 items and draws 5/);
});

test('what is new is seen on the icon and heard after the name; the key colour is the one in hand’s', () => {
  mount(bar());
  assert.deepEqual(PLACES.map(({ id }) => one(id).getAttribute('aria-label')), [null, 'Drafts, 3 new', 'Library, new', null]);
  assert.equal(one('drafts').querySelector('.pu-tabbar__icon .pu-badge')!.textContent!.startsWith('3'), true);
  assert.ok(one('library').querySelector('.pu-tabbar__dot'));
  cleanup();
  mount(bar([], { items: [...SHEETS, item('none', { badge: 0 })] }));
  assert.equal(one('motion').querySelector('.pu-badge')!.getAttribute('data-tone'), 'key');
  assert.deepEqual([one('none').hasAttribute('aria-label'), one('none').querySelector('.pu-badge') !== null], [false, false], 'none new is nothing at all');
});

test('⇥ stops once, where one is; the arrows walk and go round, held they stop at the end; Home, End', () => {
  mount(bar());
  const stops = () => PLACES.filter(({ id }) => one(id).tabIndex === 0).map(({ id }) => id);
  assert.deepEqual(stops(), ['home']);
  focus(one('home'));
  const go = (name: string, repeat = false) => {
    act(() => key(dom.document.activeElement!, 'keydown', name, { repeat }));
    return at();
  };
  assert.deepEqual([go('ArrowRight'), stops()], ['drafts', ['drafts']]);
  assert.deepEqual([go('End'), go('ArrowRight', true), go('ArrowRight'), go('ArrowLeft', true), go('ArrowLeft'), go('Home')], ['me', 'me', 'home', 'home', 'me', 'home']);
  act(() => one('drafts').focus());
  act(() => one('drafts').blur());
  assert.deepEqual(stops(), ['home'], 'left, it is where one is again');
});

test('⇥ reaches the bar at rest whatever is chosen, at one of its items: nowhere, a sheet’s that is closed, one that is off', () => {
  const stops = () => Array.from(root().querySelectorAll<HTMLElement>('[tabindex="0"]')).map((one) => one.getAttribute('data-place'));
  const m = mount(bar([], { value: null }));
  assert.deepEqual(stops(), ['home']);
  m.render(bar([], { value: 'gone' }));
  assert.deepEqual(stops(), ['home']);
  m.render(bar([], { value: 'home', items: [item('home', { disabled: true }), item('add', { controls: 'sheet' }), item('me')] }));
  assert.deepEqual(stops(), ['add']);
});

test('the last of the bar turned off with the keyboard on it: the one before it has it', () => {
  const m = mount(bar([], { items: [item('a'), item('b'), item('c')] }));
  focus(one('c'));
  m.render(bar([], { items: [item('a'), item('b'), item('c', { disabled: true })] }));
  assert.equal(at(), 'b');
});

test('right to left the arrows go the way they point', () => {
  mount(h('div', { dir: 'rtl' }, bar()));
  focus(one('home'));
  typeKey(one('home'), 'ArrowLeft');
  assert.equal(at(), 'drafts');
});

test('Space presses a link as it does a button beside it; held, it and ↵ press once', () => {
  const told: string[] = [];
  mount(bar(told));
  focus(one('drafts'));
  const send = (name: string, repeat = false) => {
    const event = new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: name, repeat });
    fire(one('drafts'), event);
    return event.defaultPrevented;
  };
  assert.deepEqual([send(' '), told], [true, ['drafts']]);
  assert.deepEqual([send(' ', true), told.length], [true, 1], 'held');
  assert.deepEqual([send('Enter'), send('Enter', true)], [false, true], '↵ is the browser’s own press of it, the first time');
});

test('one that is off: true is no stop at all; with a reason it is reached, says why, and a press shows that and goes nowhere', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  const told: string[] = [];
  mount(bar(told, { items: [item('home', { href: '/' }), item('drafts', { href: '/drafts', disabled: 'Nothing is drafted yet' }), item('me', { disabled: true })] }));
  assert.equal((one('me') as HTMLButtonElement).disabled, true);
  assert.deepEqual([one('drafts').localName, one('drafts').getAttribute('role'), one('drafts').getAttribute('href'), one('drafts').getAttribute('aria-disabled'), one('drafts').getAttribute('aria-description')], ['a', 'link', null, 'true', 'Nothing is drafted yet']);
  focus(one('home'));
  typeKey(one('home'), 'ArrowRight');
  assert.equal(at(), 'drafts');
  typeKey(one('drafts'), 'ArrowRight');
  assert.equal(at(), 'home', 'past the one that is only off');
  act(() => (dom.document.activeElement as HTMLElement).blur());
  press(one('drafts'), { pointerType: 'touch' });
  assert.deepEqual([told, gone, tip()], [[], [], 'DraftsNothing is drafted yet']);
  act(() => mock.timers.tick(1400));
  assert.equal(tip(), null);
  press(one('drafts'), { pointerType: 'touch' });
  assert.equal(tip(), 'DraftsNothing is drafted yet');
  act(() => pointer(one('home'), 'pointerdown', 20, { pointerType: 'touch' }));
  assert.equal(tip(), null, 'the next press takes it away at once');
});

test('an item is filled as a finger comes down on it and not once that has gone to swipe or been let go; a mouse has the browser’s own', () => {
  mount(bar());
  const me = one('me');
  const down = () => me.hasAttribute('data-down');
  const send = (type: string, x: number, pointerType = 'touch') => act(() => pointer(me, type, x, { pointerType }));
  send('pointerdown', 20);
  assert.equal(down(), true);
  send('pointermove', 29);
  assert.equal(down(), true, 'a finger that trembles');
  send('pointermove', 30);
  assert.equal(down(), false);
  send('pointermove', 20);
  assert.equal(down(), false, 'gone is gone');
  for (const end of ['pointerup', 'pointercancel']) {
    send('pointerdown', 20);
    send(end, 20);
    assert.equal(down(), false, end);
  }
  send('pointerdown', 20, 'mouse');
  assert.equal(down(), false);
});

test('a finger held on a button shows its name, and its release presses nothing; held on a link it is the system’s, and so is a menu the page has for it', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  const told: string[] = [];
  const registry = defineMenus({ commands: { none: { label: 'None', run: () => {} } }, menus: { window: ['none'], place: ['none'] }, rules: [{ match: '[data-place="help"]', menu: 'place' }], window: 'window' });
  mount(h(ContextMenuProvider, { registry, children: bar(told, { items: [...PLACES, item('help')] }) }));
  const hold = (id: string) => {
    act(() => pointer(one(id), 'pointerdown', 20, { pointerType: 'touch' }));
    act(() => mock.timers.tick(450));
    const shown = tip();
    act(() => pointer(one(id), 'pointerup', 20, { pointerType: 'touch' }));
    if (id === 'me') press(one(id), { pointerType: 'touch' });
    act(() => mock.timers.tick(1400));
    return shown;
  };
  assert.equal(hold('drafts'), null);
  assert.equal(hold('me'), 'Me');
  assert.equal(hold('help'), null);
});

test('the release after a hold is no press', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  const told: string[] = [];
  mount(bar(told));
  act(() => pointer(one('me'), 'pointerdown', 20, { pointerType: 'touch' }));
  act(() => mock.timers.tick(450));
  act(() => pointer(one('me'), 'pointerup', 20, { pointerType: 'touch' }));
  click(one('me'));
  assert.deepEqual(told, []);
});

test('a word that is cut is said whole by its tooltip; one that is whole has none', () => {
  mount(bar());
  const word = one('drafts').querySelector('.pu-tabbar__word')!;
  focus(one('drafts'));
  assert.equal(tip(), null);
  act(() => one('drafts').blur());
  Object.defineProperty(word, 'scrollWidth', { configurable: true, value: 90 });
  Object.defineProperty(word, 'clientWidth', { configurable: true, value: 60 });
  focus(one('drafts'));
  assert.equal(tip(), 'Drafts');
});

test('one taken away with the keyboard on it: the one in its place has it; one that is only drawn anew keeps it; nobody else’s is taken', () => {
  const m = mount(h('div', null, h('input', { id: 'words' }), bar()));
  const show = (items: TabBarItem[]) => m.render(h('div', null, h('input', { id: 'words' }), bar([], { items })));
  focus(one('drafts'));
  show(PLACES.filter(({ id }) => id !== 'drafts'));
  assert.equal(at(), 'library');
  show([PLACES[0]!, PLACES[3]!]);
  assert.equal(at(), 'me');
  show([PLACES[0]!]);
  assert.equal(at(), 'home', 'the last one: the one before it');
  // Others before it had gone first: its place is where it stood last.
  const five = ['a', 'b', 'c', 'd', 'e'].map((id) => item(id));
  show(five);
  focus(one('c'));
  show(five.slice(2));
  show(five.slice(3));
  assert.equal(at(), 'd');
  show([PLACES[0]!]);
  assert.equal(at(), 'home');
  // A link that becomes a button is another element under the same id.
  show([item('home'), PLACES[3]!]);
  assert.deepEqual([at(), one('home').localName], ['home', 'button']);
  // Off now, with no word of why.
  show([item('home', { disabled: true }), PLACES[3]!]);
  assert.equal(at(), 'me');
  const field = dom.document.getElementById('words')!;
  focus(field);
  show([PLACES[0]!]);
  same(dom.document.activeElement, field);
});

test('hidden under a sheet with the keyboard on it, the bar has that again when it is shown', () => {
  const m = mount(bar());
  /** A browser takes the keyboard from what is hidden, which has no box as it hears so and cannot be given it either. */
  const hide = (el: HTMLElement): (() => void) => {
    Object.assign(el, { getClientRects: () => [], focus: () => {} });
    act(() => el.blur());
    return () => void (Reflect.deleteProperty(el, 'getClientRects'), Reflect.deleteProperty(el, 'focus'));
  };
  focus(one('drafts'));
  const showDrafts = hide(one('drafts'));
  same(dom.document.activeElement, dom.document.body);
  showDrafts();
  m.render(bar());
  assert.equal(at(), 'drafts');
  // Left by a press on the page, it is not taken back.
  act(() => one('drafts').blur());
  m.render(bar());
  same(dom.document.activeElement, dom.document.body);
  // A field has it by the time the bar is shown: that keeps it.
  focus(one('drafts'));
  const showAgain = hide(one('drafts'));
  const field = dom.document.createElement('input');
  dom.document.body.append(field);
  undo.push(() => field.remove());
  focus(field);
  showAgain();
  m.render(bar());
  same(dom.document.activeElement, field);
});

test('taken away after a press on it, the one in its place has the keyboard with no ring round it; after a key, with one', () => {
  const rings: unknown[] = [];
  const { focus: real, matches } = dom.HTMLElement.prototype;
  let keys = false;
  dom.HTMLElement.prototype.matches = function (this: HTMLElement, selector: string) {
    return selector === ':focus-visible' ? keys : matches.call(this, selector);
  } as typeof matches;
  dom.HTMLElement.prototype.focus = function (this: HTMLElement, options?: FocusOptions) {
    rings.push([this.getAttribute('data-place'), (options as { focusVisible?: boolean } | undefined)?.focusVisible]);
    real.call(this, options);
  };
  undo.push(() => void Object.assign(dom.HTMLElement.prototype, { focus: real, matches }));
  const m = mount(bar());
  const without = (...ids: string[]) => m.render(bar([], { items: PLACES.filter(({ id }) => !ids.includes(id)) }));
  act(() => real.call(one('drafts')));
  without('drafts');
  act(() => (dom.document.activeElement as HTMLElement).blur());
  keys = true;
  act(() => real.call(one('library')));
  without('drafts', 'library');
  assert.deepEqual(rings, [['library', false], ['me', true]]);
});

test('a right click on a link is the browser’s, and nothing of ours is opened over it; on a button there is nothing of the browser’s', () => {
  const registry = defineMenus({ commands: { none: { label: 'None', run: () => {} } }, menus: { window: ['none'], place: ['none'] }, rules: [{ match: '[data-place="library"]', menu: 'place' }], window: 'window' });
  mount(h(ContextMenuProvider, { registry, children: bar() }));
  const opened = (id: string) => [rightClick(one(id)).defaultPrevented, dom.document.querySelector('[role="menu"]') !== null];
  assert.deepEqual(opened('drafts'), [false, false]);
  assert.deepEqual(opened('library'), [true, true], 'unless the page has a menu for that very link');
  cleanup();
  mount(h(ContextMenuProvider, { registry, children: bar() }));
  focus(one('drafts'));
  assert.ok(!typeKey(one('drafts'), 'F10', { shiftKey: true }).defaultPrevented, 'nor by the menu keys');
  same(dom.document.querySelector('[role="menu"]'), null);
  cleanup();
  mount(bar());
  assert.ok(contextMenu(one('me')).defaultPrevented);
  assert.ok(!contextMenu(one('drafts')).defaultPrevented);
});

test('the words are the consumer’s own', () => {
  mount(h(MessagesProvider, { messages: { places: { places: 'Orte', newCount: (n: number) => `${n} neu` } } } as never, bar()));
  assert.deepEqual([root().getAttribute('aria-label'), one('drafts').getAttribute('aria-label')], ['Orte', 'Drafts, 3 neu']);
});

test('what a server sends is what the browser draws, in every state', () =>
  withoutAWord({
    places: bar(),
    'sheets, one open': bar([], { items: SHEETS, value: 'motion', open: 'motion' }),
    'off, right to left': h('div', { dir: 'rtl' }, bar([], { items: [item('home', { href: '/' }), item('drafts', { href: '/d', disabled: 'No' }), item('me', { disabled: true })], value: null })),
  }));
