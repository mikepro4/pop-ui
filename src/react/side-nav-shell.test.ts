// SideNavShell: how it stands by its own width and its two bounds; the side kept where nothing stands for a phone; a
// person's fold, kept until the width is another range's; nothing drawn for a width inside one; the keyboard carried over as
// the side and the phone's part change places, also by a menu or a dialog that closes over one that has given way.
import { dom } from './dom.test-helper.ts';
import { cleanup, mount, press, typeKey } from './render.test-helper.ts';
import { fakeResize, measure } from './frame.test-helper.ts';
import { withoutAWord } from './server.test-helper.ts';
import { same } from './safe-assert.test-helper.ts';
import { afterEach, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, Fragment, Profiler, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Dialog } from './dialog.ts';
import { SideNav, type SideNavItem } from './side-nav.ts';
import { SideNavShell, useSideNavShell, type SideNavShellProps } from './side-nav-shell.ts';
import { TabBar } from './tab-bar.ts';
import { useOverlay } from './use-overlay.ts';
import { HeartIcon } from '../icons/icons.ts';

let resize: ReturnType<typeof fakeResize>;
let sized: (() => void) | null = null;
const { focus: real } = dom.HTMLElement.prototype;
beforeEach(() => void (resize = fakeResize()));
afterEach(() => {
  cleanup();
  resize.undo();
  sized?.();
  sized = null;
  dom.HTMLElement.prototype.focus = real;
});
/** From here on what is hidden at the shell's width takes no keyboard, as in a browser. */
const asDrawn = () => {
  dom.HTMLElement.prototype.focus = function (this: HTMLElement, options?: FocusOptions) {
    const part = this.closest('.pu-sidenav-shell__side, .pu-sidenav-shell__foot');
    if (!part || part.matches('.pu-sidenav-shell__side') === shell().offsetWidth >= 640) real.call(this, options);
  };
};

const item = (id: string): SideNavItem => ({ id, label: id[0]!.toUpperCase() + id.slice(1), icon: HeartIcon, href: `#${id}` });
const SIDE = h(SideNav, { label: 'Studio', current: 'start', groups: [{ id: 'all', items: ['start', 'drafts', 'cars'].map(item) }] });
const bar = (value: string | null = 'start') => h(TabBar, { value, onSelect: () => {}, items: ['start', 'drafts', 'me'].map((id) => ({ ...item(id), icon: HeartIcon })) });
const tree = (more: Partial<SideNavShellProps> = {}): ReactNode => h(SideNavShell, { side: SIDE, phone: bar(), children: h('input', { id: 'words' }), ...more });

const shell = () => dom.document.querySelector<HTMLElement>('.pu-sidenav-shell')!;
const range = () => shell().getAttribute('data-range');
const side = () => dom.document.querySelector<HTMLElement>('.pu-sidenav-shell__side .pu-sidenav')!;
const inSide = (id: string) => side().querySelector<HTMLElement>(`[data-place="${id}"]`)!;
const inBar = (id: string) => dom.document.querySelector<HTMLElement>(`.pu-tabbar [data-place="${id}"]`)!;
const focus = (el: HTMLElement) => act(() => el.focus());
/** The width it is drawn at from now on. */
const widthOf = (width: number) => {
  sized?.();
  sized = measure('pu-sidenav-shell', width, 800);
};
/** The window is dragged to that width. */
const wide = (width: number) => {
  widthOf(width);
  resize.fire(shell());
};

test('whole, a rail or a phone’s part by its own width, to a hair of its bounds', () => {
  const at = (width: number, more?: Partial<SideNavShellProps>) => {
    cleanup();
    widthOf(width);
    mount(tree(more));
    return range();
  };
  assert.deepEqual([1440, 1220, 1219.9, 900, 640, 639.9, 390].map((width) => at(width)), ['whole', 'whole', 'rail', 'rail', 'rail', 'phone', 'phone']);
  assert.deepEqual([1219.995, 639.995].map((width) => at(width)), ['whole', 'rail'], 'rounded down by a browser');
  assert.deepEqual([900, 899, 500, 499].map((width) => at(width, { wholeFrom: 900, phoneUnder: 500 })), ['whole', 'rail', 'rail', 'phone'], 'its own bounds');
  assert.equal(at(0), null, 'not laid out: nobody knows');
});

test('with nothing for a phone the side stays, a rail however narrow the shell; the part that comes later takes its place at once', () => {
  widthOf(390);
  const m = mount(tree({ phone: undefined }));
  const stands = () => [range(), shell().hasAttribute('data-phone'), dom.document.querySelector('.pu-sidenav-shell__phone') !== null];
  for (const phone of [undefined, null, false, '']) {
    m.render(tree({ phone, phoneUnder: 700 }));
    assert.deepEqual(stands(), ['rail', false, false], String(phone));
  }
  m.render(tree());
  assert.deepEqual(stands(), ['phone', true, true]);
  m.render(tree({ phone: null }));
  assert.deepEqual(stands(), ['rail', false, false]);
  m.render(tree({ phone: h(Fragment) }));
  assert.deepEqual(stands(), ['phone', true, true], 'an empty one: the application has a way to its places of its own');
});

test('a bound that is given anew is heard at once', () => {
  widthOf(1000);
  const m = mount(tree());
  assert.equal(range(), 'rail');
  m.render(tree({ wholeFrom: 900 }));
  assert.equal(range(), 'whole');
  m.render(tree({ wholeFrom: 1400, phoneUnder: 1100 }));
  assert.equal(range(), 'phone');
});

test('its bounds are the stylesheet’s own variables, written only where they are given', () => {
  const m = mount(tree());
  const bounds = () => ['--pu-sidenav-whole-from', '--pu-sidenav-phone-under'].map((name) => shell().style.getPropertyValue(name));
  assert.deepEqual(bounds(), ['', '']);
  m.render(tree({ wholeFrom: 900.5, phoneUnder: 500 }));
  assert.deepEqual(bounds(), ['900.5px', '500px']);
});

test('a width that changes inside a range draws nothing at all; another range is one drawing', () => {
  let commits = 0;
  widthOf(1300);
  mount(h(Profiler, { id: 'shell', onRender: () => (commits += 1) }, tree()));
  commits = 0;
  for (let width = 1299; width > 1230; width -= 7) wide(width);
  assert.equal(commits, 0);
  wide(1219);
  assert.deepEqual([range(), commits], ['rail', 1]);
});

test('a person’s fold holds while the width is in its range; in another, the width decides again', () => {
  widthOf(1440);
  mount(tree());
  const held = () => [range(), side().getAttribute('data-held'), side().hasAttribute('data-folded')];
  assert.deepEqual(held(), ['whole', null, false]);
  press(side().querySelector('.pu-sidenav__fold')!);
  assert.deepEqual(held(), ['whole', 'rail', true]);
  wide(1300);
  assert.deepEqual(held(), ['whole', 'rail', true]);
  wide(1000);
  assert.deepEqual(held(), ['rail', null, true]);
  press(side().querySelector('.pu-sidenav__fold')!);
  assert.deepEqual(held(), ['rail', 'whole', false], 'opened over a narrow window');
  wide(1440);
  assert.deepEqual(held(), ['whole', null, false]);
});

test('anything in it can ask how it stands and fold the side: an application’s own key', () => {
  widthOf(1440);
  function Key(): ReactNode {
    const { range: stands, folded, fold } = useSideNavShell();
    return h('button', { id: 'key', type: 'button', onClick: () => fold(!folded) }, `${stands} ${folded}`);
  }
  mount(tree({ children: h(Key) }));
  const key = dom.document.getElementById('key')!;
  assert.equal(key.textContent, 'whole false');
  press(key);
  assert.deepEqual([key.textContent, side().getAttribute('data-held')], ['whole true', 'rail']);
  wide(700);
  assert.equal(key.textContent, 'rail true');
  wide(390);
  assert.equal(key.textContent, 'phone true');
});

test('the main area is the page’s own, and scrolls by itself; a side inside it is not the shell’s', () => {
  widthOf(900);
  mount(tree({ children: h('div', { id: 'inner' }, SIDE) }));
  const main = dom.document.querySelector('main')!;
  assert.deepEqual([main.tabIndex, main.getAttribute('data-pu-scroll')], [-1, 'page']);
  assert.ok(side().hasAttribute('data-fit'));
  assert.ok(!dom.document.querySelector('#inner .pu-sidenav')!.hasAttribute('data-fit'));
});

test('the keyboard goes over to the same place in the phone’s part, and back again', () => {
  widthOf(900);
  mount(tree());
  focus(inSide('drafts'));
  wide(500);
  same(dom.document.activeElement, inBar('drafts'));
  wide(900);
  same(dom.document.activeElement, inSide('drafts'));
});

test('a browser takes the keyboard from what is hidden before anybody hears of the new width: it goes over all the same', () => {
  widthOf(900);
  mount(tree());
  focus(inSide('drafts'));
  widthOf(500);
  act(() => inSide('drafts').blur());
  resize.fire(shell());
  same(dom.document.activeElement, inBar('drafts'));
});

test('a place the other part does not have, or a control that is none: where one is; nowhere, its first; nothing there to press, the main area', () => {
  widthOf(900);
  const m = mount(tree());
  const over = (from: HTMLElement) => {
    wide(900);
    focus(from);
    wide(500);
    return dom.document.activeElement;
  };
  m.render(tree({ phone: bar('drafts') }));
  same(over(inSide('cars')), inBar('drafts'));
  same(over(side().querySelector<HTMLElement>('.pu-sidenav__fold')!), inBar('drafts'));
  // Back again from one that the side does not have.
  focus(inBar('me'));
  wide(900);
  same(dom.document.activeElement, inSide('start'));
  m.render(tree({ phone: bar(null) }));
  same(over(inSide('cars')), inBar('start'), 'its first');
  m.render(tree({ phone: h('p', null, 'Soon') }));
  same(over(inSide('cars')), dom.document.querySelector('main'));
  // One that is there and turned off is none to go over to.
  const off = ['start', 'drafts'].map((id) => ({ ...item(id), icon: HeartIcon, disabled: id === 'drafts' }));
  m.render(tree({ phone: h(TabBar, { value: 'start', onSelect: () => {}, items: off }) }));
  same(over(inSide('drafts')), inBar('start'));
  // A bar of the application's own, too.
  m.render(tree({ phone: h('p', null, h('a', { 'data-place': 'drafts' }, 'Drafts'), h('a', { 'data-place': 'start', href: '#start', id: 'own', 'aria-current': 'page' }, 'Start')) }));
  same(over(inSide('drafts')), dom.document.querySelector('#own'));
});

test('a name half typed as the phone’s part comes is kept, once, and the same place there has the keyboard', async () => {
  asDrawn();
  widthOf(1440);
  const names: string[] = [];
  const items = ['start', 'drafts'].map((id) => ({ ...item(id), onRename: (commit: { value: string }) => void names.push(commit.value) }));
  mount(tree({ side: h(SideNav, { label: 'Studio', current: 'start', groups: [{ id: 'all', items }] }) }));
  focus(inSide('drafts'));
  typeKey(inSide('drafts'), 'F2');
  const field = side().querySelector('input')!;
  field.value = 'Plans';
  act(() => void field.dispatchEvent(new dom.Event('input', { bubbles: true })));
  await act(async () => wide(500));
  assert.deepEqual(names, ['Plans']);
  same(dom.document.activeElement, inBar('drafts'));
});

/** Its places with a menu each, and over them, asked for, a question of the application's. */
function Studio(props: { asks?: boolean; phone?: ReactNode }): ReactNode {
  const question = useRef<HTMLDivElement | null>(null);
  useOverlay(props.asks === true, question, { onClose: () => {} });
  const items = ['start', 'drafts', 'cars'].map((id) => ({ ...item(id), menu: [{ id: 'share', label: 'Share', onSelect: () => {} }] }));
  const places = h(SideNav, { label: 'Studio', current: 'start', groups: [{ id: 'all', items }] });
  return h('div', null, tree({ side: places, ...('phone' in props ? { phone: props.phone } : {}) }), props.asks ? h('div', { ref: question, role: 'dialog' }, h('button', { id: 'yes', type: 'button' }, 'Yes')) : null);
}

test('a menu open on a place closes as the window changes: the place has the keyboard again, and where the phone’s part has come the same place there', () => {
  asDrawn();
  widthOf(1440);
  mount(h(Studio));
  for (const [width, its] of [[1000, () => inSide('drafts')], [500, () => inBar('drafts')]] as const) {
    wide(1440);
    focus(inSide('drafts'));
    typeKey(inSide('drafts'), 'F10', { shiftKey: true });
    assert.ok(dom.document.activeElement?.closest('[role="menu"]'));
    widthOf(width);
    // A menu hears the window; the shell hears its own width after that.
    act(() => void dom.dispatchEvent(new dom.Event('resize')));
    same(dom.document.querySelector('[role="menu"]'), null);
    same(dom.document.activeElement, its());
    resize.fire(shell());
    same(dom.document.activeElement, its());
  }
});

test('what stays open over a place while the other part comes gives the keyboard to the same place there as it closes, either way', async () => {
  asDrawn();
  widthOf(900);
  // The phone's part comes when the application has it.
  const m = mount(h(Studio, { phone: null }));
  m.render(h(Studio));
  for (const [from, width, to] of [[inSide, 500, inBar], [inBar, 900, inSide]] as const) {
    focus(from('drafts'));
    await act(async () => m.render(h(Studio, { asks: true })));
    const yes = dom.document.getElementById('yes')!;
    focus(yes);
    wide(width);
    same(dom.document.activeElement, yes);
    await act(async () => m.render(h(Studio)));
    same(dom.document.activeElement, to('drafts'));
  }
});

test('a row of the application’s own in the side, gone as a question over it is answered: the one beside it has the keyboard, and nothing out of the side', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  function Rows(): ReactNode {
    const [rows, setRows] = useState(['a', 'b']);
    const [asked, ask] = useState<string | null>(null);
    const own = rows.map((id) => h('button', { key: id, id: `row-${id}`, type: 'button', onClick: () => ask(id) }, id));
    const yes = h('button', { id: 'yes', type: 'button', onClick: () => (setRows(rows.filter((id) => id !== asked)), ask(null)) }, 'Remove');
    return h(Fragment, null, tree({ side: h('div', null, SIDE, h('div', null, own)) }), h(Dialog, { open: asked !== null, title: 'Remove it?', onClose: () => ask(null), footer: yes }));
  }
  widthOf(900);
  mount(h(Rows));
  for (const id of ['row-a', 'yes']) {
    const button = dom.document.getElementById(id)!;
    focus(button);
    press(button);
  }
  same(dom.document.activeElement, dom.document.getElementById('row-b'));
});

test('left for a dialog that closes and gives the keyboard to nobody, a place is not come back to by a new width', () => {
  widthOf(900);
  mount(h(Studio));
  const elsewhere = dom.document.createElement('dialog');
  elsewhere.append(dom.document.createElement('button'));
  dom.document.body.append(elsewhere);
  focus(inSide('drafts'));
  focus(elsewhere.querySelector('button')!);
  act(() => elsewhere.querySelector('button')!.blur());
  elsewhere.remove();
  wide(500);
  same(dom.document.activeElement, dom.document.body);
});

test('the keyboard anywhere else is nobody’s to move, nor is it brought back where a person has left it', () => {
  widthOf(900);
  mount(tree());
  const words = dom.document.getElementById('words')!;
  focus(words);
  wide(500);
  same(dom.document.activeElement, words);
  wide(900);
  focus(inSide('drafts'));
  act(() => inSide('drafts').blur());
  wide(500);
  same(dom.document.activeElement, dom.document.body);
});

test('an application that puts the keyboard elsewhere as the width changes has the last word', () => {
  widthOf(900);
  function Finds(): ReactNode {
    const { range: stands } = useSideNavShell();
    useLayoutEffect(() => {
      if (stands === 'phone') dom.document.getElementById('find')!.focus();
    }, [stands]);
    return h('input', { id: 'find' });
  }
  mount(tree({ children: h(Finds) }));
  focus(inSide('drafts'));
  wide(500);
  same(dom.document.activeElement, dom.document.getElementById('find'));
});

test('what a server sends is what the browser draws: with and without a phone’s part, with bounds of its own', () =>
  withoutAWord({ plain: tree(), 'no phone': tree({ phone: null }), 'an empty one': tree({ phone: h(Fragment) }), 'its own bounds': tree({ wholeFrom: 900, phoneUnder: 500, className: 'mine' }) }));
