// Button and IconButton: one press one click; loading and disabled press nothing; a reason is focusable and
// described; ↵ and Space stay the button's; a link drawn as a button; tones and states as attributes; the icon
// button's name, keys, tooltip, toggle, menu and long press.
import { dom, key } from './dom.test-helper.ts';
import { fire, focusByKeys, hover, mount, press, rightClick, typeKey, wait, cleanup } from './render.test-helper.ts';
import { same } from './safe-assert.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h } from 'react';
import { Button } from './button.ts';
import { IconButton } from './icon-button.ts';

afterEach(cleanup);

const Icon = () => h('svg', { 'data-icon': '' });
const tip = () => dom.document.querySelector<HTMLElement>('[role="tooltip"]');

test('a press runs onClick once; loading and disabled run nothing', () => {
  let clicks = 0;
  const m = mount(h(Button, { id: 'b', onClick: () => (clicks += 1) , children: 'Share' }));
  const b = m.find<HTMLButtonElement>('#b')!;
  assert.equal(b.getAttribute('type'), 'button');
  press(b);
  assert.equal(clicks, 1);
  m.render(h(Button, { id: 'b', loading: true, onClick: () => (clicks += 1) , children: 'Share' }));
  press(b);
  assert.equal(clicks, 1);
  assert.equal(b.getAttribute('aria-busy'), 'true');
  assert.ok(b.querySelector('.pu-spinner'), 'the spinner inside the button');
  assert.ok(b.textContent!.includes('Share'), 'the word stays, holding the width');
  assert.equal(b.querySelector('.pu-button__busy')!.textContent, 'Loading');
  m.render(h(Button, { id: 'b', disabled: true, onClick: () => (clicks += 1) , children: 'Share' }));
  assert.ok(b.disabled);
  m.unmount();
});

test('disabled with a reason: focusable, aria-disabled, described by the reason, which its tooltip shows', () => {
  let clicks = 0;
  const m = mount(h(Button, { id: 'b', disabled: 'Needs a name first', onClick: () => (clicks += 1) , children: 'Share' }));
  const b = m.find<HTMLButtonElement>('#b')!;
  assert.equal(b.disabled, false);
  assert.equal(b.getAttribute('aria-disabled'), 'true');
  assert.equal(dom.document.getElementById(b.getAttribute('aria-describedby')!)!.textContent, 'Needs a name first');
  press(b);
  assert.equal(clicks, 0);
  focusByKeys(b);
  assert.equal(tip()!.textContent, 'Needs a name first');
  m.unmount();
});

test('↵ and Space on a focused button do not also reach a Play bound on the window', () => {
  let heard = 0;
  const play = (e: KeyboardEvent) => {
    if (e.key === ' ') heard += 1;
  };
  dom.addEventListener('keydown', play);
  const m = mount(h(Button, { id: 'b' , children: 'Share' }));
  typeKey(m.find('#b')!, ' ');
  assert.equal(heard, 0);
  dom.removeEventListener('keydown', play);
  m.unmount();
});

test('nor a page that listens where React does, as where its root is the document itself; any other key goes on to it', () => {
  const m = mount(h(Button, { id: 'b', children: 'Share' }));
  const page: string[] = [];
  // (The root here is a box. What listens on that box, once it is drawn, stands where the page would.)
  for (const type of ['keydown', 'keyup']) m.host.addEventListener(type, (event) => page.push(`${type} ${(event as KeyboardEvent).key}`));
  for (const name of [' ', 'Enter', 'k']) {
    typeKey(m.find('#b')!, name);
    act(() => key(m.find('#b')!, 'keyup', name));
  }
  assert.deepEqual(page, ['keydown k', 'keyup k']);
  m.unmount();
});

test('tones, pressed, wide and an icon: one attribute each; keys in aria-keyshortcuts; the sentence described', () => {
  dom.document.documentElement.setAttribute('data-os', 'mac');
  for (const tone of ['plain', 'chosen', 'quiet', 'danger'] as const) {
    const m = mount(h(Button, { id: 'b', tone, pressed: true, wide: true, icon: Icon, iconEnd: h('svg', { id: 'end' }), keys: '⌘ ↵', more: 'Sends it to everyone.' , children: 'Share' }));
    const b = m.find('#b')!;
    assert.equal(b.getAttribute('data-tone'), tone);
    assert.equal(b.getAttribute('aria-pressed'), 'true');
    assert.equal(b.getAttribute('data-pressed'), 'true');
    assert.equal(b.getAttribute('data-wide'), 'true');
    assert.equal(b.getAttribute('aria-keyshortcuts'), 'Meta+Enter');
    assert.ok(b.querySelector('.pu-button__icon [data-icon]'));
    assert.equal(b.querySelector('.pu-button__icon')!.getAttribute('aria-hidden'), 'true');
    assert.ok(b.querySelector('.pu-button__icon--end #end'));
    assert.equal(dom.document.getElementById(b.getAttribute('aria-describedby')!)!.textContent, 'Sends it to everyone.');
    focusByKeys(b as HTMLElement);
    assert.equal(tip()!.textContent, 'Share⌘↵Sends it to everyone.');
    m.unmount();
  }
  dom.document.documentElement.removeAttribute('data-os');
});

test('render: a link drawn as a button keeps its own role and takes the look and states', () => {
  const m = mount(h(Button, { render: h('a', { href: '/projects', id: 'a', className: 'mine' }), tone: 'quiet' , children: 'All projects' }));
  const a = m.find('#a')!;
  assert.equal(a.tagName, 'A');
  assert.equal(a.getAttribute('href'), '/projects');
  assert.equal(a.getAttribute('type'), null);
  assert.equal(a.className, 'pu-button mine');
  assert.equal(a.getAttribute('data-tone'), 'quiet');
  m.unmount();
  const n = mount(h(Button, { render: (props, state) => h('a', { ...props, id: 'f', 'data-loading-state': String(state.loading) }), loading: true , children: 'Wait' }));
  assert.equal(n.find('#f')!.getAttribute('data-loading-state'), 'true');
  n.unmount();
});

test('render: every tone at rest, pressed, disabled and loading, in compact, comfortable and touch', () => {
  for (const density of ['compact', 'comfortable', 'touch'])
    for (const tone of ['plain', 'chosen', 'quiet', 'danger'] as const)
      for (const state of [{}, { pressed: true }, { disabled: true }, { disabled: 'Not now' }, { loading: true }]) {
        const m = mount(h('div', { 'data-density': density }, h(Button, { id: 'b', tone, ...state , children: 'Share' })));
        const b = m.find('#b')!;
        assert.equal(b.className, 'pu-button');
        assert.equal(b.getAttribute('data-tone'), tone);
        assert.equal(b.querySelector('.pu-button__word')!.textContent, 'Share');
        m.unmount();
      }
});

test('IconButton: named by its label, keys in aria-keyshortcuts, its tooltip the name and the key, not read twice', async () => {
  dom.document.documentElement.setAttribute('data-os', 'mac');
  const m = mount(h(IconButton, { id: 'b', icon: Icon, label: 'Undo', keys: '⌘ Z' }));
  const b = m.find('#b')!;
  assert.equal(b.getAttribute('aria-label'), 'Undo');
  assert.equal(b.getAttribute('aria-keyshortcuts'), 'Meta+Z');
  assert.equal(b.querySelector('.pu-iconbutton__icon')!.getAttribute('aria-hidden'), 'true');
  hover(b);
  await wait(380);
  assert.equal(tip()!.textContent, 'Undo⌘Z');
  assert.equal(tip()!.getAttribute('aria-hidden'), 'true');
  dom.document.documentElement.removeAttribute('data-os');
  m.unmount();
});

test('IconButton: pressed toggles aria-pressed and one fill; nothing else changes between states', () => {
  const m = mount(h(IconButton, { id: 'b', icon: Icon, label: 'Snapping', pressed: false }));
  const b = m.find('#b')!;
  assert.equal(b.getAttribute('aria-pressed'), 'false');
  const bare = (html: string) => html.replace(/ aria-pressed="(true|false)"| data-pressed="true"/g, '');
  const before = bare(b.outerHTML);
  m.render(h(IconButton, { id: 'b', icon: Icon, label: 'Snapping', pressed: true }));
  assert.equal(b.getAttribute('aria-pressed'), 'true');
  assert.equal(b.getAttribute('aria-label'), 'Snapping', 'the name stays');
  assert.equal(bare(b.outerHTML), before);
  m.unmount();
});

test('IconButton: a reason keeps it focusable and described; loading shows the spinner in place of the icon', () => {
  const m = mount(h(IconButton, { id: 'b', icon: Icon, label: 'Undo', disabled: 'Nothing to undo' }));
  const b = m.find<HTMLButtonElement>('#b')!;
  assert.equal(b.disabled, false);
  assert.equal(b.getAttribute('aria-disabled'), 'true');
  assert.equal(dom.document.getElementById(b.getAttribute('aria-describedby')!)!.textContent, 'Nothing to undo');
  focusByKeys(b);
  assert.equal(tip()!.textContent, 'Nothing to undo');
  m.render(h(IconButton, { id: 'b', icon: Icon, label: 'Undo', loading: true }));
  assert.ok(b.querySelector('.pu-spinner'));
  same(b.querySelector('[data-icon]'), null, 'the spinner stands in for the icon');
  assert.equal(b.getAttribute('aria-busy'), 'true');
  m.unmount();
});

test('IconButton: its own menu on a right click and on ⇧ F10; without one, its surface answers', () => {
  let ran = 0;
  const lines = [{ id: 'reset', label: 'Reset', onSelect: () => (ran += 1) }];
  const m = mount(h(IconButton, { id: 'b', icon: Icon, label: 'Glow', menu: lines }));
  const b = m.find('#b')!;
  const right = rightClick(b, 40, 40);
  assert.ok(right.defaultPrevented);
  assert.ok(dom.document.querySelector('[role="menu"]'));
  assert.equal(dom.document.querySelector('[role="menu"]')!.getAttribute('aria-label'), 'Glow');
  press(dom.document.querySelector<HTMLElement>('[data-pu-line="reset"]')!);
  assert.equal(ran, 1);
  same(dom.document.querySelector('[role="menu"]'), null);
  focusByKeys(b);
  typeKey(b, 'F10', { shiftKey: true });
  assert.ok(dom.document.querySelector('[role="menu"]'));
  same(dom.document.activeElement, dom.document.querySelector('[data-pu-line="reset"]'), 'opened from the keys, on its first line');
  typeKey(dom.document.activeElement!, 'Escape');
  m.unmount();
  const n = mount(h(IconButton, { id: 'c', icon: Icon, label: 'Glow' }));
  assert.equal(rightClick(n.find('#c')!).defaultPrevented, false);
  n.unmount();
});

test('IconButton under a finger: a long press opens its menu, or shows its name for 1.4 s, and does not press it', async () => {
  let clicks = 0;
  const m = mount(h('div', { 'data-density': 'touch' }, h(IconButton, { id: 'b', icon: Icon, label: 'Glow', onClick: () => (clicks += 1) })));
  const b = m.find('#b')!;
  fire(b, new dom.PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch', pointerId: 3, clientX: 50, clientY: 50, button: 0, buttons: 1 }));
  await wait(480);
  assert.equal(tip()!.textContent, 'Glow');
  fire(b, new dom.PointerEvent('pointerup', { bubbles: true, pointerType: 'touch', pointerId: 3, clientX: 50, clientY: 50 }));
  fire(b, new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
  assert.equal(clicks, 0, 'the lift after a long press presses nothing');
  m.render(h('div', { 'data-density': 'touch' }, h(IconButton, { id: 'b', icon: Icon, label: 'Glow', menu: [{ id: 'x', label: 'Reset' }] })));
  fire(b, new dom.PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch', pointerId: 4, clientX: 50, clientY: 50, button: 0, buttons: 1 }));
  await wait(480);
  assert.ok(dom.document.querySelector('[role="menu"]'));
  m.unmount();
});

test('IconButton render: tones at rest, pressed, disabled and loading, in compact, comfortable and touch', () => {
  for (const density of ['compact', 'comfortable', 'touch'])
    for (const tone of ['plain', 'chosen', 'key', 'danger'] as const)
      for (const state of [{}, { pressed: true }, { pressed: false }, { disabled: true }, { loading: true }]) {
        const m = mount(h('div', { 'data-density': density }, h(IconButton, { id: 'b', icon: Icon, label: 'Glow', tone, ...state })));
        const b = m.find('#b')!;
        assert.equal(b.className, 'pu-iconbutton');
        assert.equal(b.getAttribute('data-tone'), tone);
        assert.equal(b.getAttribute('aria-label'), 'Glow');
        m.unmount();
      }
});

test('IconButton: after a long press that no click followed, the keyboard still presses it; a pen holds as a finger does', async () => {
  let clicks = 0;
  const m = mount(h(IconButton, { id: 'b', icon: Icon, label: 'Glow', onClick: () => (clicks += 1) }));
  const b = m.find('#b')!;
  fire(b, new dom.PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch', pointerId: 5, clientX: 5, clientY: 5, button: 0, buttons: 1 }));
  await wait(480);
  assert.equal(tip()?.textContent, 'Glow');
  fire(b, new dom.PointerEvent('pointerup', { bubbles: true, pointerType: 'touch', pointerId: 5, clientX: 5, clientY: 5 }));
  // The system sent no click after the lift. Later, ↵ presses the button: a click with no detail.
  await wait(120);
  fire(b, new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail: 0 }));
  assert.equal(clicks, 1, 'nothing left over from the hold swallows it');
  m.render(h(IconButton, { id: 'b', icon: Icon, label: 'Glow', menu: [{ id: 'x', label: 'Reset' }] }));
  fire(b, new dom.PointerEvent('pointerdown', { bubbles: true, pointerType: 'pen', pointerId: 6, clientX: 5, clientY: 5, button: 0, buttons: 1 }));
  await wait(480);
  assert.ok(dom.document.querySelector('[role="menu"]'), 'a pen held still opens its menu');
  fire(b, new dom.PointerEvent('pointerup', { bubbles: true, pointerType: 'pen', pointerId: 6, clientX: 5, clientY: 5 }));
  m.unmount();
});

test('IconButton: its menu takes the theme, density and direction of the place the button sits in', () => {
  const m = mount(
    h('div', { 'data-theme': 'light', 'data-density': 'comfortable', dir: 'rtl' }, h(IconButton, { id: 'b', icon: Icon, label: 'Glow', menu: [{ id: 'x', label: 'Reset' }] })),
  );
  rightClick(m.find('#b')!, 30, 30);
  const menu = dom.document.querySelector<HTMLElement>('[role="menu"]')!;
  assert.deepEqual(
    ['data-theme', 'data-density', 'dir'].map((name) => menu.getAttribute(name)),
    ['light', 'comfortable', 'rtl'],
  );
  m.unmount();
});

test('keys it only says (another part writes them, or no tile has room): the caller’s own aria-keyshortcuts is kept', () => {
  dom.document.documentElement.setAttribute('data-os', 'mac');
  const m = mount(h('div', null, h(Button, { id: 'b', 'aria-keyshortcuts': 'Meta+Enter', children: 'Go' }), h(Button, { id: 'c', 'aria-keyshortcuts': 'X', keys: '⌘ S', children: 'Save' })));
  assert.equal(m.find('#b')!.getAttribute('aria-keyshortcuts'), 'Meta+Enter');
  assert.ok(m.find('#b .pu-key-tile') === null);
  assert.equal(m.find('#c')!.getAttribute('aria-keyshortcuts'), 'Meta+S', 'the keys it writes win');
  m.unmount();
});
