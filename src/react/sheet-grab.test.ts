// An open sheet's grabber and scrim open no menu: a finger's hold or a right click there opens nothing of the phone's
// (the contextmenu is prevented) and nothing of ours, inside a ContextMenuProvider (whose rule leaves a control with no
// menu to the phone) and outside one. For the Sheet itself, a Panel as a sheet, the Menu's sheet of lines and the
// LibraryBrowser's sheet. The holds run on the test's own timers.
import { dom, frame, pointer } from './dom.test-helper.ts';
import { cleanup, mount } from './render.test-helper.ts';
import { after, afterEach, before, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, type ReactNode } from 'react';
import { ContextMenuProvider, defineMenus } from './context-menu.ts';
import { IconButton } from './icon-button.ts';
import { LibraryBrowser, type LibraryItem } from './library-browser.ts';
import { Menu } from './menu.ts';
import { Panel } from './panel.ts';
import { Sheet } from './sheet.ts';

// Under a finger a library is a sheet where the window is a phone’s, as this one is.
dom.innerWidth = 390;

// One run of the timers for the whole file: a timer set before a reset and cleared after it takes a new one with it, and a
// hold is then never reached.
before(() => mock.timers.enable({ apis: ['setTimeout'] }));
afterEach(() => {
  cleanup();
  act(() => mock.timers.tick(5000));
});
after(() => mock.timers.reset());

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
const words = () => Array.from(dom.document.querySelectorAll('[role="menu"] [role^="menuitem"]')).map((l) => l.textContent?.trim());
/** A contextmenu as a browser sends it: a finger's or a pen's long press (no button), or a mouse's right click, which
 *  may come as a plain MouseEvent that names no pointer (null). */
const menuAsked = (on: Element, pointerType: 'touch' | 'pen' | 'mouse' | null) => {
  const init = { bubbles: true, cancelable: true, button: pointerType === 'touch' || pointerType === 'pen' ? -1 : 2, clientX: 5, clientY: 5 };
  const event = pointerType ? new dom.PointerEvent('contextmenu', { ...init, pointerType, pointerId: 31 }) : new dom.MouseEvent('contextmenu', init);
  assert.equal('pointerType' in event, pointerType !== null);
  act(() => void on.dispatchEvent(event));
  return event.defaultPrevented;
};

/** Mounts the part, open, and gives its grabber and its scrim (none for a sheet that is not modal). */
function open(kind: Kind, provided: boolean) {
  const page = h('div', { 'data-density': 'touch', id: 'page' }, part(kind));
  mount(provided ? h(ContextMenuProvider, { registry: registry(), children: page }) : page);
  act(() => mock.timers.tick(400));
  const sheet = dom.document.querySelector('.pu-sheet');
  assert.ok(sheet, 'a sheet is open');
  const grab = sheet!.querySelector('.pu-sheet__grab');
  const strip = sheet!.querySelector('.pu-sheet__strip');
  const scrim = sheet!.parentElement?.querySelector(':scope > .pu-sheet__scrim') ?? null;
  assert.ok(grab && strip?.contains(grab), 'it has a grabber, in its strip');
  if (kind !== 'panel') assert.ok(scrim, 'a modal one has a scrim');
  return { grab: grab!, strip: strip!, scrim };
}

for (const kind of Object.keys(KINDS) as Kind[])
  for (const provided of [false, true]) {
    const where = provided ? 'inside' : 'outside';
    test(`${KINDS[kind]}, ${where} a provider: a finger’s or a pen’s hold on its grabber, beside it or on its scrim opens no menu, the phone’s or ours`, async () => {
      for (const pointerType of ['touch', 'pen'] as const)
        for (const place of ['grabber', 'strip', 'scrim'] as const) {
          const at = open(kind, provided);
          const el = place === 'grabber' ? at.grab : place === 'strip' ? at.strip : at.scrim;
          if (!el) {
            cleanup();
            continue;
          }
          const before = ours();
          // Held still: the phone's contextmenu comes during the hold; nothing of ours opens at its end either.
          await act(async () => pointer(el, 'pointerdown', 5, { pointerType, pointerId: 31 }));
          act(() => mock.timers.tick(300));
          assert.equal(menuAsked(el, pointerType), true, `${pointerType} on the ${place}: the phone’s menu is prevented`);
          act(() => mock.timers.tick(400));
          assert.equal(ours(), before, `${pointerType} on the ${place}: nothing of ours`);
          await act(async () => pointer(el, 'pointerup', 5, { pointerType, pointerId: 31 }));
          act(() => mock.timers.tick(1000));
          cleanup();
        }
    });
    test(`${KINDS[kind]}, ${where} a provider: a mouse’s right click on its grabber or its scrim is as it was (${provided ? 'the provider’s rule' : 'the browser’s menu'}), named a mouse’s or not`, () => {
      for (const by of ['mouse', null] as const)
        for (const place of ['grabber', 'scrim'] as const) {
          const at = open(kind, provided);
          const el = place === 'grabber' ? at.grab : at.scrim;
          if (!el) {
            cleanup();
            continue;
          }
          const before = words();
          const prevented = menuAsked(el, by);
          act(() => mock.timers.tick(100));
          const said = by ? place : `${place}, no pointer named`;
          if (!provided) {
            assert.equal(prevented, false, `${said}: left to the browser`);
            assert.deepEqual(words(), before, `${said}: nothing of ours`);
          } else if (place === 'scrim') {
            // The provider's own rule: an open sheet's scrim stands for nothing.
            assert.equal(prevented, true, `${said}: the provider prevents it`);
            assert.deepEqual(words(), before, `${said}: and opens nothing`);
          } else {
            // The grabber is bare of lines of its own: the provider answers with the menu of where it stands.
            assert.equal(prevented, true, `${said}: the provider answers it`);
            assert.deepEqual(words(), [...before, 'Paste here'], `${said}: the window’s menu, as before`);
          }
          cleanup();
        }
    });
  }

test('a finger held on a part inside a sheet has that part’s menu, and the sheet stays where it is as the finger goes on and lifts', async () => {
  const told: string[] = [];
  const more = h(IconButton, { icon: () => h('svg'), label: 'More', menu: [{ id: 'own', label: 'Its own' }] });
  mount(h('div', { 'data-density': 'touch' }, h(Sheet, { modal: true, closable: true, title: 'Glow', defaultDetent: 'half', onDetent: (to) => void told.push(to), children: more })));
  act(() => mock.timers.tick(400));
  const sheet = dom.document.querySelector<HTMLElement>('.pu-sheet')!;
  const button = sheet.querySelector('.pu-iconbutton')!;
  const stood = sheet.style.cssText;
  const goes = async (by: number, held: number): Promise<boolean> => {
    const at = { pointerType: 'touch', pointerId: 31 };
    let moved = false;
    await act(async () => pointer(button, 'pointerdown', 100, { ...at, y: 200 }));
    await act(async () => mock.timers.tick(held));
    for (const y of [200 + by / 3, 200 + by]) {
      await act(async () => pointer(button, 'pointermove', 100, { ...at, y }));
      await act(async () => frame());
      moved ||= sheet.hasAttribute('data-dragging') || sheet.style.cssText !== stood;
    }
    await act(async () => pointer(button, 'pointerup', 100, { ...at, y: 200 + by }));
    return moved;
  };
  assert.deepEqual([await goes(60, 460), words(), told], [false, ['Its own'], []]);
  await act(async () => void dom.document.activeElement!.dispatchEvent(new dom.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
  act(() => mock.timers.tick(1000));
  assert.equal(await goes(60, 100), true, 'a finger that did not rest there drags the sheet');
});
