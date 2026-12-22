// An open sheet's grabber and scrim open no menu: a finger's hold or a right click there opens nothing of the phone's
// (the contextmenu is prevented) and nothing of ours, inside a ContextMenuProvider (whose rule leaves a control with no
// menu to the phone) and outside one. For the Sheet itself, a Panel as a sheet, the Menu's sheet of lines and the
// LibraryBrowser's sheet. The holds run on the test's own timers.
import { dom, pointer } from './dom.test-helper.ts';
import { cleanup, mount } from './render.test-helper.ts';
import { afterEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, type ReactNode } from 'react';
import { ContextMenuProvider, defineMenus } from './context-menu.ts';
import { LibraryBrowser, type LibraryItem } from './library-browser.ts';
import { Menu } from './menu.ts';
import { Panel } from './panel.ts';
import { Sheet } from './sheet.ts';

afterEach(() => {
  cleanup();
  mock.timers.reset();
});

const registry = () =>
  defineMenus({
    commands: { pasteHere: { label: 'Paste here', run() {} }, panelThing: { label: 'Panel from the registry', run() {} } },
    menus: { window: ['pasteHere'], panel: ['panelThing'] },
    window: 'window',
  });

const KINDS = { sheet: 'the Sheet', panel: 'a Panel as a sheet', menu: 'the Menu’s sheet of lines', browser: 'the LibraryBrowser’s sheet' } as const;
type Kind = keyof typeof KINDS;

function part(kind: Kind): ReactNode {
  if (kind === 'sheet') return h(Sheet, { modal: true, closable: true, title: 'Glow', defaultDetent: 'half', children: h('p', null, 'Words a finger may select.') });
  if (kind === 'panel') return h(Panel, { id: 'inspector', title: 'Light', menu: [{ id: 'fold', label: 'Fold every section', onSelect() {} }], children: h('p', null, 'The body.') });
  if (kind === 'menu')
    return h(Menu, { label: 'Layer', open: true, onOpenChange() {}, items: [{ id: 'one', label: 'Duplicate', onSelect() {} }], trigger: h('button', { type: 'button' }, 'More') });
  const items: LibraryItem[] = [{ id: 'one', kind: 'boxes', name: 'One' }];
  return h(LibraryBrowser<LibraryItem>, { open: true, onOpenChange() {}, kinds: [{ id: 'boxes', label: 'Boxes', count: 1 }], kind: 'boxes', onKind() {}, items, renderPicture: () => h('i'), onAdd() {} });
}

/** Menus of ours drawn now (the Menu's own sheet of lines is one), and sheets. */
const ours = () => `${dom.document.querySelectorAll('[role="menu"]').length} menus, ${dom.document.querySelectorAll('.pu-sheet').length} sheets`;
const menuAsked = (on: Element, pointerType: 'touch' | 'mouse') => {
  const event = new dom.PointerEvent('contextmenu', { bubbles: true, cancelable: true, button: pointerType === 'touch' ? -1 : 2, pointerType, pointerId: 31, clientX: 5, clientY: 5 });
  act(() => void on.dispatchEvent(event));
  return event.defaultPrevented;
};

for (const kind of Object.keys(KINDS) as Kind[])
  for (const provided of [false, true])
    test(`${KINDS[kind]}, ${provided ? 'inside' : 'outside'} a provider: a hold or a right click on its grabber or its scrim opens no menu, the phone’s or ours`, async () => {
      mock.timers.enable({ apis: ['setTimeout'] });
      const page = h('div', { 'data-density': 'touch', id: 'page' }, part(kind));
      mount(provided ? h(ContextMenuProvider, { registry: registry(), children: page }) : page);
      act(() => mock.timers.tick(400));
      const sheet = dom.document.querySelector('.pu-sheet');
      assert.ok(sheet, 'a sheet is open');
      const places = [['grabber', sheet!.querySelector('.pu-sheet__grab')], ['scrim', sheet!.parentElement?.querySelector(':scope > .pu-sheet__scrim') ?? null]] as const;
      assert.ok(places[0][1], 'it has a grabber');
      if (kind !== 'panel') assert.ok(places[1][1], 'a modal one has a scrim');
      const before = ours();
      for (const [name, el] of places) {
        if (!el) continue;
        // A finger held still: the phone's contextmenu comes during the hold; nothing of ours opens at its end either.
        await act(async () => pointer(el, 'pointerdown', 5, { pointerType: 'touch', pointerId: 31 }));
        act(() => mock.timers.tick(300));
        assert.equal(menuAsked(el, 'touch'), true, `${name}: the phone’s menu is prevented`);
        act(() => mock.timers.tick(400));
        assert.equal(ours(), before, `${name}: a hold opens nothing of ours`);
        await act(async () => pointer(el, 'pointerup', 5, { pointerType: 'touch', pointerId: 31 }));
        act(() => mock.timers.tick(1000));
        assert.equal(menuAsked(el, 'mouse'), true, `${name}: a right click opens no browser’s menu`);
        act(() => mock.timers.tick(1000));
        assert.equal(ours(), before, `${name}: nor one of ours`);
      }
    });
