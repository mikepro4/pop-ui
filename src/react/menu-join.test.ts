// The parts of 0.1 inside a context-menu provider: each opens one menu, the provider's, made of its own lines and the
// registry's `extend` lines for its kind; with menu={false} it names its kind (data-menu) and the registry's menu of
// that name answers. Outside a provider each part keeps its own menu (its own tests say how).
import { dom, key, pointer } from './dom.test-helper.ts';
import { cleanup, mount, placeAt, press, rightClick, typeKey, wait } from './render.test-helper.ts';
import { same } from './safe-assert.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useRef, useState, type ReactNode } from 'react';
import { ContextMenuProvider, defineMenus, useOwnMenu, type MenuDefinition, type MenuTarget } from './context-menu.ts';
import type { MenuEntry } from './menu.ts';
import { Value, type ValueProps } from './value.ts';
import { ValueRow, type ValueRowProps } from './value-row.ts';
import { Keyframe } from './keyframe.ts';
import { IconButton } from './icon-button.ts';
import { Section } from './section.ts';
import { Panel } from './panel.ts';
import { Dial } from './dial.ts';

afterEach(() => cleanup());

const ran: string[] = [];
const cmd = (label: string) => ({ label, run: (t: MenuTarget) => void ran.push(`${label}:${t.tier}:${t.name}`) });

/** A registry with lines for every kind a part names, a menu for each, and the window's. */
const definition = (): MenuDefinition => ({
  commands: {
    lockValue: cmd('Lock the value'),
    valueThing: cmd('Value from the registry'),
    keyThing: cmd('Keyframe from the registry'),
    buttonThing: cmd('Button from the registry'),
    sectionThing: cmd('Section from the registry'),
    panelThing: cmd('Panel from the registry'),
    pasteHere: cmd('Paste here'),
    lockKey: cmd('Lock the keyframe'),
    pinButton: cmd('Pin the button'),
    foldOthers: cmd('Fold the others'),
    dockPanel: cmd('Dock the panel'),
  },
  menus: {
    value: ['valueThing'],
    keyframe: ['keyThing'],
    button: ['buttonThing'],
    section: ['sectionThing'],
    panel: ['panelThing'],
    window: ['pasteHere'],
  },
  window: 'window',
  extend: { value: ['lockValue'], keyframe: ['lockKey'], button: ['pinButton'], section: ['foldOthers'], panel: ['dockPanel'] },
});

function inProvider(children: ReactNode, more: Partial<MenuDefinition> = {}) {
  const registry = defineMenus({ ...definition(), ...more });
  return mount(h(ContextMenuProvider, { registry, children: h('div', { id: 'page' }, children) }));
}

const menus = () => dom.document.querySelectorAll('[data-pu-menu-level="0"]').length;
const menu = () => dom.document.querySelector<HTMLElement>('[data-pu-menu-level="0"]');
const words = () => Array.from(menu()?.children ?? []).map((c) => (c.querySelector('.pu-menu__word') ?? c).textContent?.trim()).filter(Boolean);
const escape = () => act(() => dom.document.activeElement?.dispatchEvent(new dom.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
const hold = async (element: Element, pointerId: number, x = 20) => {
  await act(async () => pointer(element, 'pointerdown', x, { pointerType: 'touch', pointerId }));
  await act(async () => wait(520));
  await act(async () => pointer(element, 'pointerup', x, { pointerType: 'touch', pointerId }));
};

const row = (more: Partial<ValueRowProps> = {}) =>
  h(ValueRow, { label: 'Glow', look: 'field', min: 0, max: 2, step: 0.01, resetValue: 0, value: 0.64, onCommit() {}, onKey() {}, ...more } as ValueRowProps);

const ROW_LINES = ['Reset to default', 'Add a keyframe', 'Copy the value', 'Paste the value'];
const FIELD_LINES = ['Cut', 'Copy', 'Paste', 'Select all'];

test('ValueRow inside a provider: one menu, its own lines and then the registry’s for a value, by a right click, ⇧ F10 and a hold', async () => {
  inProvider(row());
  const name = dom.document.querySelector('.pu-value-row__name')!;
  const event = rightClick(name, 30, 40);
  assert.ok(event.defaultPrevented, 'never the browser’s');
  assert.equal(menus(), 1, 'one menu');
  assert.deepEqual(words(), [...ROW_LINES, 'Lock the value']);
  assert.equal(menu()?.getAttribute('aria-label'), 'Glow menu');
  escape();

  // On its own number field: the value's menu, not the field's Cut, Copy and Paste.
  const input = dom.document.querySelector<HTMLInputElement>('.pu-value-row input')!;
  // (The menu gave focus back to the field: at rest again.)
  act(() => input.blur());
  rightClick(input);
  assert.deepEqual(words(), [...ROW_LINES, 'Lock the value'], 'the field of a value at rest is the value');
  escape();

  // Being typed in (it has the keyboard), the same field is a field.
  act(() => input.focus());
  act(() => key(input, 'keydown', 'F10', { shiftKey: true }));
  assert.equal(menus(), 1);
  assert.deepEqual(words(), [...FIELD_LINES, ...ROW_LINES, 'Lock the value'], 'the field’s lines, then the value’s');
  escape();
  act(() => input.blur());

  await hold(name, 31);
  assert.equal(menus(), 1, 'one menu after a hold');
  assert.deepEqual(words(), [...ROW_LINES, 'Lock the value']);
  escape();
  const lock = () => dom.document.querySelector<HTMLElement>('[data-pu-line="lockValue"]');
  // (A right click this soon after a finger's hold would be taken for the phone's own contextmenu after it.)
  await act(async () => wait(100));
  rightClick(name);
  act(() => lock()!.click());
  assert.equal(ran.at(-1), 'Lock the value:own:Glow', 'the registry’s line runs with the row as its target');
});

test('ValueRow with menu={false} inside a provider names its kind, and the registry’s value menu answers', async () => {
  inProvider(row({ menu: false }));
  const root = dom.document.querySelector('.pu-value-row')!;
  assert.equal(root.getAttribute('data-menu'), 'value');
  assert.equal(root.getAttribute('data-menu-name'), 'Glow');
  const event = rightClick(dom.document.querySelector('.pu-value-row__name')!);
  assert.ok(event.defaultPrevented);
  assert.equal(menus(), 1);
  assert.deepEqual(words(), ['Glow', 'Value from the registry'], 'the registry’s menu, its caption the row’s name');
  escape();
  rightClick(dom.document.querySelector('.pu-value-row input')!);
  assert.deepEqual(words(), ['Glow', 'Value from the registry'], 'its field too');
  escape();
  await hold(dom.document.querySelector('.pu-value-row__name')!, 32);
  assert.equal(menus(), 1);
  assert.deepEqual(words(), ['Glow', 'Value from the registry']);
  escape();
  // A registry with no menu of that name: what is round it answers (the window's), never nothing.
  cleanup();
  const { value: _value, ...menusWithout } = definition().menus;
  inProvider(row({ menu: false }), { menus: menusWithout });
  rightClick(dom.document.querySelector('.pu-value-row__name')!);
  assert.deepEqual(words(), ['Paste here']);
});

test('ValueRow with lines of its own inside a provider: those lines, then the registry’s; outside, no data-menu', () => {
  inProvider(row({ menu: [{ id: 'unlink', label: 'Unlink' }] }));
  rightClick(dom.document.querySelector('.pu-value-row__name')!);
  assert.deepEqual(words(), ['Unlink', 'Lock the value']);
  assert.ok(!dom.document.querySelector('.pu-value-row')!.hasAttribute('data-menu'), 'a row with lines names no menu');
  escape();
  cleanup();
  mount(row({ menu: false }));
  assert.ok(!dom.document.querySelector('.pu-value-row')!.hasAttribute('data-menu'), 'outside a provider it names none');
});

test('ValueRow.Custom inside a provider: its lines and the registry’s', () => {
  inProvider(h(ValueRow.Custom, { label: 'Blend', onReset() {}, children: h('select', { id: 'blend' }, h('option', null, 'Normal')) }));
  rightClick(dom.document.querySelector('.pu-value-row__name')!);
  assert.equal(menus(), 1);
  assert.deepEqual(words(), ['Reset to default', 'Lock the value']);
});

const value = (more: Partial<ValueProps> = {}) =>
  h(Value, { label: 'Size', min: 0, max: 100, step: 1, resetValue: 0, value: 12, onCommit() {}, ...more } as ValueProps);

test('Value inside a provider: its lines and the registry’s, by a right click on its field, ⇧ F10 and a hold', async () => {
  inProvider(value({ prefix: 'S' }));
  const input = dom.document.querySelector<HTMLInputElement>('.pu-value input')!;
  rightClick(input);
  assert.equal(menus(), 1);
  assert.deepEqual(words(), ['Reset to default', 'Copy the value', 'Paste the value', 'Lock the value']);
  escape();
  act(() => input.focus());
  act(() => key(input, 'keydown', 'ContextMenu'));
  assert.deepEqual(words(), [...FIELD_LINES, 'Reset to default', 'Copy the value', 'Paste the value', 'Lock the value'], 'being typed in: the field’s, then the value’s');
  escape();
  act(() => input.blur());
  await hold(dom.document.querySelector('.pu-value__prefix')!, 33);
  assert.equal(menus(), 1);
  assert.deepEqual(words(), ['Reset to default', 'Copy the value', 'Paste the value', 'Lock the value']);
  escape();
  cleanup();
  inProvider(value({ look: 'track' }));
  rightClick(dom.document.querySelector('.pu-value__well')!);
  assert.deepEqual(words(), ['Reset to default', 'Copy the value', 'Paste the value', 'Lock the value'], 'a track too');
});

test('under a finger, a hold in the Dial a row opened gives the row’s menu through the provider, with menu={false} too', async () => {
  for (const menuProp of [undefined, false] as const) {
    inProvider(h('div', { 'data-density': 'touch' }, row(menuProp === false ? { menu: false } : {})));
    act(() => press(dom.document.querySelector('.pu-value-row__name')!, { pointerType: 'touch' }));
    const dial = dom.document.querySelector('.pu-sheet .pu-dial')!;
    assert.ok(dial, 'the dial’s sheet');
    await hold(dial.querySelector('.pu-dial__figure')!, 40);
    const sheetLines = Array.from(dom.document.querySelectorAll('[role="menuitem"]')).map((l) => l.textContent?.trim());
    assert.deepEqual(sheetLines, menuProp === false ? ['Value from the registry'] : [...ROW_LINES, 'Lock the value'], String(menuProp));
    assert.equal(dom.document.querySelectorAll('[role="menu"]').length, 1, 'one menu');
    cleanup();
  }
});

test('Keyframe inside a provider: its line and the registry’s for a keyframe; in a row, the diamond’s and never the row’s', async () => {
  inProvider(h(Keyframe, { state: 'none', label: 'Glow', onToggle() {} }));
  const diamond = dom.document.querySelector<HTMLButtonElement>('.pu-keyframe')!;
  assert.ok(rightClick(diamond).defaultPrevented);
  assert.equal(menus(), 1);
  assert.deepEqual(words(), ['Add a keyframe', 'Lock the keyframe']);
  assert.equal(menu()?.getAttribute('aria-label'), 'Glow menu');
  escape();
  act(() => diamond.focus());
  act(() => key(diamond, 'keydown', 'F10', { shiftKey: true }));
  assert.deepEqual(words(), ['Add a keyframe', 'Lock the keyframe']);
  escape();
  await hold(diamond, 41, 5);
  assert.equal(menus(), 1);
  assert.deepEqual(words(), ['Add a keyframe', 'Lock the keyframe']);
  escape();
  cleanup();

  inProvider(h(Keyframe, { state: 'none', label: 'Glow', onToggle() {}, menu: false }));
  const named = dom.document.querySelector('.pu-keyframe')!;
  assert.equal(named.getAttribute('data-menu'), 'keyframe');
  assert.equal(named.getAttribute('data-menu-name'), 'Glow');
  rightClick(named);
  assert.deepEqual(words(), ['Glow', 'Keyframe from the registry']);
  escape();
  cleanup();

  inProvider(row());
  const inRow = dom.document.querySelector('.pu-value-row .pu-keyframe')!;
  rightClick(inRow, 300, 10);
  assert.equal(menus(), 1);
  assert.deepEqual(words(), ['Add a keyframe', 'Lock the keyframe'], 'the diamond’s, not the row’s');
  escape();
  await act(async () => wait(100));
  await hold(inRow, 42, 5);
  assert.equal(menus(), 1);
  assert.deepEqual(words(), ['Add a keyframe', 'Lock the keyframe']);
});

const Icon = () => h('svg');

test('IconButton inside a provider: its lines and the registry’s; menu={false} the registry’s button menu; none, its surface and its name on a hold', async () => {
  inProvider(h(IconButton, { id: 'b', icon: Icon, label: 'More', menu: [{ id: 'own', label: 'Its own' }] }));
  const b = () => dom.document.getElementById('b')!;
  assert.ok(rightClick(b()).defaultPrevented);
  assert.equal(menus(), 1);
  assert.deepEqual(words(), ['Its own', 'Pin the button']);
  escape();
  act(() => b().focus());
  act(() => key(b(), 'keydown', 'F10', { shiftKey: true }));
  assert.deepEqual(words(), ['Its own', 'Pin the button']);
  escape();
  await hold(b(), 43);
  assert.equal(menus(), 1);
  assert.deepEqual(words(), ['Its own', 'Pin the button']);
  escape();
  cleanup();

  inProvider(h(IconButton, { id: 'b', icon: Icon, label: 'More', menu: false }));
  assert.equal(b().getAttribute('data-menu'), 'button');
  assert.equal(b().getAttribute('data-menu-name'), 'More');
  rightClick(b());
  assert.equal(menus(), 1);
  assert.deepEqual(words(), ['More', 'Button from the registry']);
  escape();
  await act(async () => wait(100));
  await hold(b(), 44);
  assert.equal(menus(), 1, 'a hold is its right click');
  assert.deepEqual(words(), ['More', 'Button from the registry']);
  escape();
  cleanup();

  inProvider(h(IconButton, { id: 'b', icon: Icon, label: 'More' }));
  assert.ok(!b().hasAttribute('data-menu'), 'left out: no data-menu');
  rightClick(b());
  assert.deepEqual(words(), ['Paste here'], 'its surface’s (here the window’s)');
  escape();
  await act(async () => pointer(b(), 'pointerdown', 20, { pointerType: 'touch', pointerId: 45 }));
  await act(async () => wait(520));
  assert.equal(dom.document.querySelector('[role="tooltip"]')?.textContent, 'More', 'its name over it');
  assert.equal(menus(), 0, 'and no menu');
  await act(async () => pointer(b(), 'pointerup', 20, { pointerType: 'touch', pointerId: 45 }));
});

test('Section inside a provider: its lines and the registry’s from its head; menu={false} the registry’s section menu; none, what is round it', async () => {
  const section = (menu?: readonly { id: string; label: string }[] | false) =>
    h(Section, { title: 'Colour', ...(menu !== undefined ? { menu } : {}), children: h('p', { id: 'row' }, 'rows') });
  inProvider(section([{ id: 'own', label: 'Fold all' }]));
  const toggle = () => dom.document.querySelector<HTMLButtonElement>('.pu-section__toggle')!;
  assert.ok(rightClick(toggle()).defaultPrevented);
  assert.equal(menus(), 1);
  assert.deepEqual(words(), ['Fold all', 'Fold the others']);
  assert.equal(menu()?.getAttribute('aria-label'), 'Colour menu');
  escape();
  act(() => toggle().focus());
  act(() => key(toggle(), 'keydown', 'ContextMenu'));
  assert.deepEqual(words(), ['Fold all', 'Fold the others']);
  escape();
  assert.ok(dom.document.activeElement === toggle(), 'focus back on the head’s toggle');
  await hold(toggle(), 46);
  assert.equal(menus(), 1);
  assert.deepEqual(words(), ['Fold all', 'Fold the others']);
  escape();
  await act(async () => wait(100));
  rightClick(dom.document.getElementById('row')!);
  assert.deepEqual(words(), ['Paste here'], 'its rows are not its head');
  escape();
  cleanup();

  inProvider(section(false));
  const head = dom.document.querySelector('.pu-section__head')!;
  assert.equal(head.getAttribute('data-menu'), 'section');
  assert.equal(head.getAttribute('data-menu-name'), 'Colour');
  rightClick(toggle());
  assert.deepEqual(words(), ['Colour', 'Section from the registry']);
  escape();
  await act(async () => wait(100));
  await hold(toggle(), 47);
  assert.equal(menus(), 1, 'a hold too');
  assert.deepEqual(words(), ['Colour', 'Section from the registry']);
  escape();
  cleanup();

  inProvider(section());
  assert.ok(!dom.document.querySelector('.pu-section__head')!.hasAttribute('data-menu'));
  rightClick(toggle());
  assert.deepEqual(words(), ['Paste here']);
  escape();
  await act(async () => wait(100));
  await hold(toggle(), 48);
  assert.equal(menus(), 0, 'a hold on a head with no menu is a hold on a control: nothing (its right click is what is round it)');
});

const panel = (more: Record<string, unknown> = {}, ...children: ReactNode[]) =>
  h(Panel, {
    id: 'inspector',
    title: 'Light',
    menu: [{ id: 'collapse', label: 'Collapse all' }],
    ...more,
    children: h('div', null, h('div', { id: 'ground' }), h('p', { id: 'words' }, 'Some words'), h('button', { type: 'button', id: 'plain' }, 'plain'), ...children),
  });

test('Panel inside a provider: its lines and the registry’s; a hold is its own only on its ground, a control inside gets what the registry says of it', async () => {
  inProvider(panel(), { rules: [{ match: '#plain', menu: 'button', name: '' }] });
  assert.ok(rightClick(dom.document.getElementById('ground')!).defaultPrevented);
  assert.equal(menus(), 1);
  assert.deepEqual(words(), ['Collapse all', 'Dock the panel']);
  assert.equal(menu()?.getAttribute('aria-label'), 'Light menu');
  escape();
  const region = dom.document.getElementById('inspector')!;
  act(() => region.focus());
  act(() => key(region, 'keydown', 'F10', { shiftKey: true }));
  assert.deepEqual(words(), ['Collapse all', 'Dock the panel']);
  escape();
  await hold(dom.document.getElementById('ground')!, 49);
  assert.equal(menus(), 1);
  assert.deepEqual(words(), ['Collapse all', 'Dock the panel']);
  escape();
  await act(async () => wait(100));
  rightClick(dom.document.getElementById('plain')!);
  assert.deepEqual(words(), ['plain', 'Button from the registry'], 'a thing inside the panel is deeper');
  escape();
  await act(async () => wait(100));
  await hold(dom.document.getElementById('plain')!, 50);
  assert.equal(menus(), 1);
  assert.deepEqual(words(), ['plain', 'Button from the registry'], 'a hold on a control: the registry’s rule for it, not the panel’s');
  escape();
  cleanup();

  inProvider(panel());
  await hold(dom.document.getElementById('plain')!, 51);
  assert.equal(menus(), 0, 'no rule for it: nothing (never the panel’s, never a menu about nothing near the finger)');
  // Nothing answered it: the click after the lift is the control's own press.
  const click = new dom.PointerEvent('click', { bubbles: true, cancelable: true, detail: 1, pointerType: 'touch', pointerId: 51 });
  act(() => void dom.document.getElementById('plain')!.dispatchEvent(click));
  assert.equal(click.defaultPrevented, false, 'its click is not swallowed');
  escape();
  cleanup();

  inProvider(panel({ menu: false }));
  assert.equal(dom.document.getElementById('inspector')!.getAttribute('data-menu'), 'panel');
  rightClick(dom.document.getElementById('ground')!);
  assert.deepEqual(words(), ['Light', 'Panel from the registry']);
  escape();
  await act(async () => wait(100));
  await hold(dom.document.getElementById('ground')!, 52);
  assert.equal(menus(), 1);
  assert.deepEqual(words(), ['Light', 'Panel from the registry']);
});

test('under a finger, a Panel’s sheet joins too: its ground carries its lines, and with menu={false} its data-menu', async () => {
  inProvider(h('div', { 'data-density': 'touch' }, panel()));
  await hold(dom.document.getElementById('ground')!, 53);
  const sheetLines = () => Array.from(dom.document.querySelectorAll('[role="menuitem"]')).map((l) => l.textContent?.trim());
  assert.deepEqual(sheetLines(), ['Collapse all', 'Dock the panel']);
  cleanup();
  inProvider(h('div', { 'data-density': 'touch' }, panel({ menu: false })));
  assert.equal(dom.document.querySelector('.pu-panel__sheet')!.getAttribute('data-menu'), 'panel');
});

test('a hold on a Dial inside a Panel under a finger answers once, the Dial’s, inside a provider and outside one', async () => {
  for (const provided of [false, true]) {
    let dialMenus = 0;
    const dial = h(Dial, { label: 'Glow', value: 0.5, min: 0, max: 1, step: 0.01, resetValue: 0, onCommit() {}, onMenu: () => void (dialMenus += 1) });
    const page = h('div', { 'data-density': 'touch' }, panel({}, dial));
    if (provided) inProvider(page);
    else mount(page);
    await hold(dom.document.querySelector('.pu-panel__sheet .pu-dial__name')!, 54);
    assert.equal(dialMenus, 1, `the dial’s menu (${provided ? 'inside' : 'outside'} a provider)`);
    assert.equal(dom.document.querySelectorAll('[role="menu"]').length, 0, 'and not the panel’s');
    cleanup();
  }
});

test('Dial inside a provider: with no onMenu it names its kind and the registry’s value menu answers; a resting second finger during a turn opens nothing', async () => {
  let menusAsked = 0;
  inProvider(h(Dial, { label: 'Glow', value: 0.5, min: 0, max: 1, step: 0.01, resetValue: 0, onCommit() {}, onMenu: () => void (menusAsked += 1) }));
  assert.ok(!dom.document.querySelector('.pu-dial')!.hasAttribute('data-menu'), 'with onMenu, its own');
  rightClick(dom.document.querySelector('.pu-dial__name')!);
  assert.equal(menusAsked, 1);
  assert.equal(menus(), 0, 'onMenu answers alone');
  cleanup();

  inProvider(h(Dial, { label: 'Glow', value: 0.5, min: 0, max: 1, step: 0.01, resetValue: 0, onCommit() {} }));
  const dial = dom.document.querySelector('.pu-dial')!;
  assert.equal(dial.getAttribute('data-menu'), 'value');
  assert.equal(dial.getAttribute('data-menu-name'), 'Glow');
  const event = rightClick(dom.document.querySelector('.pu-dial__name')!);
  assert.ok(event.defaultPrevented);
  assert.deepEqual(words(), ['Glow', 'Value from the registry']);
  escape();
  await act(async () => wait(100));
  await hold(dom.document.querySelector('.pu-dial__figure')!, 55);
  assert.equal(menus(), 1);
  assert.deepEqual(words(), ['Glow', 'Value from the registry']);
  escape();
  // A finger turning the ruler, and a second resting on the name: the fine finger, never a menu.
  const ruler = dom.document.querySelector<HTMLElement>('.pu-dial__ruler')!;
  placeAt(dom.document.querySelector('.pu-dial')!, { left: 0, top: 0, width: 800, height: 220 });
  placeAt(ruler, { left: 0, top: 60, width: 800, height: 52 });
  const turning = { pointerType: 'touch', pointerId: 56, y: 80 };
  await act(async () => pointer(ruler, 'pointerdown', 400, turning));
  for (const x of [410, 420, 430]) await act(async () => pointer(ruler, 'pointermove', x, turning));
  await act(async () => pointer(dom.document.querySelector('.pu-dial__name')!, 'pointerdown', 20, { pointerType: 'touch', pointerId: 57 }));
  await act(async () => wait(520));
  assert.equal(menus(), 0, 'the second finger is the fine finger');
  await act(async () => pointer(dom.document.body, 'pointerup', 20, { pointerType: 'touch', pointerId: 57, buttons: 0 }));
  await act(async () => wait(150));
  await act(async () => pointer(ruler, 'pointerup', 430, { ...turning, buttons: 0 }));
  cleanup();
  mount(h(Dial, { label: 'Glow', value: 0.5, min: 0, max: 1, step: 0.01, resetValue: 0, onCommit() {} }));
  assert.ok(!dom.document.querySelector('.pu-dial')!.hasAttribute('data-menu'), 'outside a provider it names none');
});

test('a menu opening inside a provider draws again only the part it is for, which then knows it is open', async () => {
  const { Profiler } = await import('react');
  let otherRenders = 0;
  inProvider(
    h(
      'div',
      null,
      h(IconButton, { id: 'first', icon: Icon, label: 'First', menu: [{ id: 'a', label: 'A line' }] }),
      h(Profiler, { id: 'other', onRender: () => void (otherRenders += 1) }, row(), h(Section, { title: 'Colour', menu: [{ id: 'b', label: 'B' }], children: 'rows' })),
    ),
  );
  const before = otherRenders;
  rightClick(dom.document.getElementById('first')!);
  assert.equal(menus(), 1);
  // While its menu is open the button keeps its tooltip shut: it knows the menu is its own.
  assert.ok(dom.document.querySelector('[role="tooltip"]') === null);
  escape();
  rightClick(dom.document.getElementById('first')!);
  escape();
  assert.equal(otherRenders, before, 'the row and the section were not drawn again');
  cleanup();

  function Probe(): ReactNode {
    const ref = useRef<HTMLDivElement | null>(null);
    const own = useOwnMenu(ref, [{ id: 'x', label: 'X' }], 'value', { name: 'Probe' });
    return h('div', { ref, id: 'probe', 'data-open': String(own.open), onContextMenu: own.handlers.onContextMenu }, 'probe');
  }
  inProvider(h(Probe));
  const probe = dom.document.getElementById('probe')!;
  assert.equal(probe.getAttribute('data-open'), 'false');
  rightClick(probe);
  assert.equal(probe.getAttribute('data-open'), 'true', 'its open is true while its menu is');
  escape();
  assert.equal(probe.getAttribute('data-open'), 'false');
});

test('outside a provider a part’s menu keeps the lines it opened with, its submenus’ too: none comes in, one that is gone is off, and each is told and run as it is now', () => {
  const took: string[] = [];
  const line = (id: string, more: object = {}): MenuEntry => ({ id, label: id, onSelect: () => took.push(id), ...more });
  const order = (...ids: string[]): MenuEntry => line('Order', { items: ids.map((id) => line(id)) });
  let give!: (lines: readonly MenuEntry[]) => void;
  function Row(): ReactNode {
    const ref = useRef<HTMLDivElement | null>(null);
    const [lines, setLines] = useState<readonly MenuEntry[]>([line('Add')]);
    give = (now) => act(() => setLines(now));
    // Its press chooses it first, and it has more lines then.
    const { handlers, menu: own } = useOwnMenu(ref, lines, undefined, { name: 'Row', before: () => setLines([line('Add'), order('Front', 'Back')]) });
    return h('div', { ref, id: 'row', ...handlers }, 'row', own);
  }
  mount(h(Row));
  const level = (at: number) => Array.from(dom.document.querySelectorAll<HTMLElement>(`[data-pu-menu-level="${at}"] [data-pu-line]`));
  const said = (at: number) => level(at).map((one) => `${one.querySelector('.pu-menu__word')!.textContent}${one.getAttribute('aria-disabled') === 'true' ? ', off' : ''}`);
  rightClick(dom.document.getElementById('row')!);
  assert.deepEqual(said(0), ['Add', 'Order'], 'what its own press brought is there');
  typeKey(dom.document.activeElement!, 'End');
  typeKey(dom.document.activeElement!, 'ArrowRight');
  assert.deepEqual(said(1), ['Front', 'Back']);

  // Lines come in above each, and one says something else by now.
  give([line('New'), line('Add', { label: 'Add above' }), order('Middle', 'Front', 'Back')]);
  assert.deepEqual([said(0), said(1)], [['Add above', 'Order'], ['Front', 'Back']]);
  give([line('New'), line('Add'), order('Middle', 'Front')]);
  assert.deepEqual([said(0), said(1)], [['Add', 'Order'], ['Front', 'Back, off']]);
  press(level(1)[1]!);
  assert.deepEqual(took, []);
  assert.equal(menus(), 1, 'a line that is off does nothing');
  // The line of a submenu goes, and all that stands in it.
  give([line('New'), line('Add')]);
  assert.deepEqual([said(0), said(1)], [['Add', 'Order, off'], ['Front, off', 'Back, off']]);
  give([line('New'), line('Add'), order('Middle', 'Front')]);
  press(level(1)[0]!);
  assert.deepEqual(took, ['Front'], 'back again, it is on again');
  assert.equal(menus(), 0);

  // The next opening has what is there by then.
  give([line('New'), line('Add')]);
  act(() => key(dom.document.getElementById('row')!, 'keydown', 'F10', { shiftKey: true }));
  assert.deepEqual(said(0), ['Add', 'Order']);
});

test('from the keyboard a joined part’s menu stands at what has the keyboard, not at the part', () => {
  const seen: { x: number; y: number }[] = [];
  const registry = defineMenus(definition());
  mount(h(ContextMenuProvider, { registry, beforeOpen: (t: MenuTarget) => void seen.push(t.at), children: row({ look: 'track' }) }));
  const rowEl = dom.document.querySelector('.pu-value-row')!;
  const slider = dom.document.querySelector<HTMLElement>('.pu-value-row [role="slider"]')!;
  placeAt(rowEl, { left: 0, top: 100, width: 300, height: 28 });
  placeAt(slider, { left: 120, top: 104, width: 100, height: 20 });
  act(() => slider.focus());
  act(() => key(slider, 'keydown', 'F10', { shiftKey: true }));
  assert.equal(seen.at(-1) !== undefined && words()[0], 'Reset to default', 'the value’s menu');
  assert.deepEqual(seen.at(-1), { x: 136, y: 120 }, '16 px in from the track’s start, 4 px above its foot');
});

// ------------------------------------------------------------------------- a number being typed in is a field

type Route = 'right click' | 'Menu key' | '⇧ F10' | 'hold';
type Seen = { words: string[]; prevented: boolean };
let pointerIds = 200;

/** One cell: the part, typed in or at rest, by one route; what opens and whether the browser's own was prevented. */
async function cell(part: 'Value' | 'ValueRow' | 'Custom', typed: boolean, route: Route, provided: boolean): Promise<Seen> {
  const keyed = route === 'Menu key' || route === '⇧ F10';
  // At rest the keyboard is on the value's track (its field, once focused, is being typed in).
  const look = keyed && !typed && part !== 'Custom' ? 'track' : 'field';
  const tree =
    part === 'Value'
      ? value({ look, prefix: 'S' })
      : part === 'ValueRow'
        ? row({ look })
        : h(ValueRow.Custom, { label: 'Title', onReset() {}, children: h('input', { id: 'custom', defaultValue: 'Spring' }) });
  if (provided) inProvider(tree);
  else mount(tree);
  const field = dom.document.querySelector<HTMLElement>(part === 'Custom' ? '#custom' : '.pu-value input')!;
  const slider = dom.document.querySelector<HTMLElement>('[role="slider"]');
  if (typed) act(() => field.focus());
  let prevented = false;
  if (route === 'right click') {
    pointer(field, 'pointerdown', 20, { button: 2, buttons: 2 });
    // A browser puts the focus in the field with the right button's own press.
    act(() => field.focus());
    prevented = rightClick(field, 20, 10).defaultPrevented;
  } else if (keyed) {
    const at = typed || part === 'Custom' ? field : slider!;
    act(() => at.focus());
    const event = new dom.KeyboardEvent('keydown', { key: route === 'Menu key' ? 'ContextMenu' : 'F10', shiftKey: route === '⇧ F10', bubbles: true, cancelable: true });
    act(() => at.dispatchEvent(event));
    prevented = event.defaultPrevented;
  } else {
    const id = (pointerIds += 1);
    await act(async () => pointer(field, 'pointerdown', 20, { pointerType: 'touch', pointerId: id }));
    await act(async () => wait(520));
    // The contextmenu a phone sends during a long press.
    const phone = new dom.PointerEvent('contextmenu', { bubbles: true, cancelable: true, pointerType: 'touch', pointerId: id, clientX: 20, clientY: 10 });
    act(() => void field.dispatchEvent(phone));
    prevented = phone.defaultPrevented;
    await act(async () => pointer(field, 'pointerup', 20, { pointerType: 'touch', pointerId: id }));
  }
  const seen = { words: menus() > 1 ? ['(two menus)'] : words(), prevented };
  cleanup();
  return seen;
}

test('a number being typed in is a field by every way, at rest it is the value; a consumer’s text field in a row is always a field, and its row’s menu follows the field’s', async () => {
  const VALUE = ['Reset to default', 'Copy the value', 'Paste the value'];
  const routes: Route[] = ['right click', 'Menu key', '⇧ F10', 'hold'];
  const results: string[] = [];
  const expect = (part: string, typed: boolean, route: Route, provided: boolean): Seen => {
    const field = part === 'Custom' || typed;
    const lines = part === 'Value' ? VALUE : part === 'ValueRow' ? ROW_LINES : ['Reset to default'];
    if (field) {
      // A long press is always the system's. Inside a provider the field's menu, then a value's own lines; outside
      // one a right click is the browser's, and the menu keys open a value's menu (the keyboard's only way to it).
      if (route === 'hold') return { words: [], prevented: false };
      if (provided) return { words: [...FIELD_LINES, ...lines, 'Lock the value'], prevented: true };
      return route !== 'right click' ? { words: lines, prevented: true } : { words: [], prevented: false };
    }
    return { words: provided ? [...lines, 'Lock the value'] : lines, prevented: true };
  };
  for (const part of ['Value', 'ValueRow', 'Custom'] as const)
    for (const typed of [true, false])
      for (const route of routes)
        for (const provided of [true, false]) {
          const got = await cell(part, typed, route, provided);
          const want = expect(part, typed, route, provided);
          const name = `${part} ${typed ? 'typed' : 'at rest'} ${route} ${provided ? 'inside' : 'outside'}`;
          if (JSON.stringify(got) !== JSON.stringify(want)) results.push(`${name}: ${JSON.stringify(got)} wanted ${JSON.stringify(want)}`);
        }
  assert.deepEqual(results, [], 'every cell as the rule says');
});

// ------------------------------------------------------- a hold on a control inside a panel or a section's head

test('one rule for a panel and a section, with lines of their own or menu={false}: a hold is theirs only on their ground, a right click anywhere', async () => {
  const PANEL = { own: ['Collapse all', 'Dock the panel'], named: ['Light', 'Panel from the registry'] };
  const SECTION = { own: ['Fold all', 'Fold the others'], named: ['Colour', 'Section from the registry'] };
  const ROUND = ['Paste here'];
  const results: string[] = [];
  for (const mode of ['own', 'named'] as const)
    for (const route of ['hold', 'right click'] as const) {
      const cases: [string, () => ReactNode, string, string[]][] = [
        ['panel ground', () => panel(mode === 'named' ? { menu: false } : {}), '#ground', PANEL[mode]],
        ['panel control', () => panel(mode === 'named' ? { menu: false } : {}), '#plain', route === 'hold' ? [] : PANEL[mode]],
        ['panel words', () => panel(mode === 'named' ? { menu: false } : {}), '#words', route === 'hold' ? [] : PANEL[mode]],
        ['section head', () => section(mode), '.pu-section__toggle', SECTION[mode]],
        ['section action', () => section(mode), '#act', route === 'hold' ? [] : SECTION[mode]],
        // Its rows here are words: a hold there is the system's; a right click, what is round the section.
        ['section body', () => section(mode), '#row', route === 'hold' ? [] : ROUND],
      ];
      for (const [name, tree, sel, want] of cases) {
        inProvider(tree());
        const el = dom.document.querySelector(sel)!;
        if (route === 'hold') await hold(el, (pointerIds += 1));
        else rightClick(el);
        const got = menus() > 1 ? ['(two menus)'] : words();
        if (JSON.stringify(got) !== JSON.stringify(want)) results.push(`${mode} ${route} ${name}: ${JSON.stringify(got)} wanted ${JSON.stringify(want)}`);
        cleanup();
      }
    }
  assert.deepEqual(results, []);
});

function section(mode: 'own' | 'named'): ReactNode {
  return h(Section, {
    title: 'Colour',
    menu: mode === 'named' ? false : [{ id: 'own', label: 'Fold all' }],
    actions: h('button', { type: 'button', id: 'act' }, 'act'),
    children: h('p', { id: 'row' }, 'rows'),
  });
}

// ------------------------------------------------- a hold belongs to the control or to the ground it stands on

/** The registry, with a menu for a thing named by data-menu and one for a surface. */
const withSurface = (): Partial<MenuDefinition> => {
  const base = definition();
  return {
    commands: { ...base.commands, customThing: cmd('Custom from the registry'), surfaceThing: cmd('Surface from the registry') },
    menus: { ...base.menus, custom: ['customThing'], surface: ['surfaceThing'] },
    surfaces: [{ match: '[data-surface]', menu: 'surface' }],
  };
};

/** Words, a plain control, a thing named by data-menu and a joined part (a Value), loose. */
const loose = (): ReactNode[] => [
  h('div', { id: 'ground', key: 'g' }),
  h('p', { id: 'words', key: 'w' }, 'Some words'),
  h('button', { type: 'button', id: 'plain', key: 'p' }, 'plain'),
  h('span', { id: 'tagged', 'data-menu': 'custom', key: 't' }, 'Tagged'),
  h('div', { id: 'joined', key: 'j' }, value({ prefix: 'S' })),
];

/** Counts the phone's tick, and tells whether the click a browser makes up after a finger lifts runs. */
function buzzes(): { count(): number; clickRuns(element: Element, pointerId: number): boolean } {
  let n = 0;
  Object.defineProperty(dom.navigator, 'vibrate', { configurable: true, value: () => ((n += 1), true) });
  return {
    count: () => n,
    clickRuns: (element, pointerId) => {
      const click = new dom.PointerEvent('click', { bubbles: true, cancelable: true, detail: 1, pointerType: 'touch', pointerId });
      act(() => void element.dispatchEvent(click));
      return !click.defaultPrevented;
    },
  };
}

test('inside a provider a hold on a plain control or on words opens nothing, in a panel with lines, with menu={false} or with no menu, in a surface and in the page; a right click is unchanged', async () => {
  const VALUE = ['Reset to default', 'Copy the value', 'Paste the value', 'Lock the value'];
  const CUSTOM = ['Custom from the registry'];
  const ROUND = ['Paste here'];
  const SURFACE = ['Surface from the registry'];
  const PANEL = { own: ['Collapse all', 'Dock the panel'], named: ['Light', 'Panel from the registry'], none: ROUND };
  const SECTION = { own: ['Fold all', 'Fold the others'], named: ['Colour', 'Section from the registry'], none: ROUND };
  const results: string[] = [];
  let buzzed = 0;
  for (const where of ['own', 'named', 'none', 'surface', 'page'] as const)
    for (const route of ['hold', 'right click'] as const) {
      const inPanel = where === 'own' || where === 'named' || where === 'none';
      const round = inPanel ? PANEL[where] : where === 'surface' ? SURFACE : ROUND;
      const held = route === 'hold';
      const cases: [string, string, string[]][] = [
        ['ground', '#ground', round],
        ['plain control', '#plain', held ? [] : round],
        ['words', '#words', held ? [] : round],
        ['data-menu', '#tagged', CUSTOM],
        ['joined part', '.pu-value__prefix', VALUE],
      ];
      if (inPanel) {
        const mode = where;
        cases.push(
          ['panel title', '.pu-panel__title', held && mode === 'none' ? [] : PANEL[mode]],
          ['panel head', '.pu-panel__head', PANEL[mode]],
          ['section head', '.pu-section__toggle', held && mode === 'none' ? [] : SECTION[mode]],
          ['section action', '#act', held ? [] : SECTION[mode]],
        );
      }
      for (const [name, sel, want] of cases) {
        const tree = inPanel
          ? h(Panel, {
              id: 'inspector',
              title: 'Light',
              ...(where === 'own' ? { menu: [{ id: 'collapse', label: 'Collapse all' }] } : where === 'named' ? { menu: false } : {}),
              children: h(
                'div',
                null,
                ...loose(),
                h(Section, { key: 's', title: 'Colour', ...(where === 'own' ? { menu: [{ id: 'own', label: 'Fold all' }] } : where === 'named' ? { menu: false } : {}), actions: h('button', { type: 'button', id: 'act' }, 'act'), children: h('p', null, 'rows') }),
              ),
            })
          : where === 'surface'
            ? h('div', { 'data-surface': '' }, ...loose())
            : h('div', null, ...loose());
        inProvider(tree, withSurface());
        const el = dom.document.querySelector(sel)!;
        const tick = buzzes();
        const id = (pointerIds += 1);
        if (held) await hold(el, id);
        else rightClick(el);
        const got = menus() > 1 ? ['(two menus)'] : words();
        if (JSON.stringify(got) !== JSON.stringify(want)) results.push(`${where} ${route} ${name}: ${JSON.stringify(got)} wanted ${JSON.stringify(want)}`);
        // Nothing answered a hold: no tick, and the click after the lift is the control's own press.
        if (held && want.length === 0 && (tick.count() !== 0 || !tick.clickRuns(el, id))) results.push(`${where} hold ${name}: a tick or a swallowed click for nothing`);
        if (held && want.length) buzzed += tick.count();
        cleanup();
      }
    }
  assert.deepEqual(results, [], 'every cell as the rule says');
  assert.ok(buzzed > 0, 'a hold that opens a menu still ticks');
});

test('inside a provider a part with lines of its own in a panel that names its kind (menu={false}) answers a hold on it, before the panel refuses it', async () => {
  inProvider(
    panel(
      { menu: false },
      h(Section, { key: 's', title: 'Colour', menu: [{ id: 'own', label: 'Fold all' }], children: 'rows' }),
      h(IconButton, { key: 'b', id: 'more', icon: Icon, label: 'More', menu: [{ id: 'mine', label: 'Its own' }] }),
    ),
  );
  await hold(dom.document.querySelector('.pu-section__toggle')!, (pointerIds += 1));
  assert.deepEqual(words(), ['Fold all', 'Fold the others'], 'the section’s head');
  escape();
  await act(async () => wait(100));
  await hold(dom.document.getElementById('more')!, (pointerIds += 1));
  assert.deepEqual(words(), ['Its own', 'Pin the button'], 'the button’s');
});

test('a phone’s own contextmenu during a hold on words or a control that nothing takes is left to the system, in a panel with lines or none, inside a provider and outside', async () => {
  const results: string[] = [];
  for (const provided of [true, false])
    for (const menu of ['lines', 'none'] as const)
      for (const sel of ['#words', '#plain', '#ground']) {
        const tree = panel(menu === 'none' ? { menu: undefined } : {});
        if (provided) inProvider(tree);
        else mount(tree);
        const el = dom.document.querySelector(sel)!;
        const id = (pointerIds += 1);
        await act(async () => pointer(el, 'pointerdown', 20, { pointerType: 'touch', pointerId: id }));
        await act(async () => wait(520));
        // What a phone sends while the finger is still down, after its own long press.
        const phone = new dom.PointerEvent('contextmenu', { bubbles: true, cancelable: true, button: -1, pointerType: 'touch', pointerId: id, clientX: 20, clientY: 10 });
        act(() => void el.dispatchEvent(phone));
        await act(async () => wait(20));
        await act(async () => pointer(el, 'pointerup', 20, { pointerType: 'touch', pointerId: id }));
        const opened = menus() > 0;
        // Only bare ground opens: the panel's with lines; with none, the window's inside a provider (nothing outside).
        const want = sel === '#ground' && (menu === 'lines' || provided);
        if (opened !== want || phone.defaultPrevented !== want) results.push(`${provided ? 'inside' : 'outside'} ${menu} ${sel}: opened ${opened}, prevented ${phone.defaultPrevented}`);
        cleanup();
      }
  assert.deepEqual(results, []);
});

test('a panel’s head is its own under a finger, as a section’s head is the section’s: its title and its bare head, not a control in it', async () => {
  for (const menu of [[{ id: 'collapse', label: 'Collapse all' }], false] as const) {
    inProvider(panel({ menu, actions: h('button', { type: 'button', id: 'head-act' }, 'act') }));
    await hold(dom.document.querySelector('.pu-panel__title')!, (pointerIds += 1));
    assert.equal(menus(), 1, `the title (${menu === false ? 'menu={false}' : 'lines'})`);
    escape();
    await act(async () => wait(100));
    await hold(dom.document.getElementById('head-act')!, (pointerIds += 1));
    assert.equal(menus(), 0, 'an action in its head is a control');
    cleanup();
  }
  // Outside a provider too.
  mount(panel());
  await hold(dom.document.querySelector('.pu-panel__title')!, (pointerIds += 1));
  assert.deepEqual(words(), ['Collapse all']);
});

test('outside a provider a hold on a control in a panel or a section’s head that has lines neither ticks nor swallows the click', async () => {
  mount(panel({}, h(Section, { key: 's', title: 'Colour', menu: [{ id: 'own', label: 'Fold all' }], actions: h('button', { type: 'button', id: 'act' }, 'act'), children: 'rows' })));
  for (const sel of ['#plain', '#act']) {
    const tick = buzzes();
    const el = dom.document.querySelector(sel)!;
    const id = (pointerIds += 1);
    await hold(el, id);
    assert.equal(menus(), 0, `${sel}: no menu`);
    assert.equal(tick.count(), 0, `${sel}: no tick`);
    assert.ok(tick.clickRuns(el, id), `${sel}: its click runs`);
  }
  const tick = buzzes();
  await hold(dom.document.getElementById('ground')!, (pointerIds += 1));
  assert.deepEqual(words(), ['Collapse all'], 'its ground is its own');
  assert.equal(tick.count(), 1, 'with its tick');
  cleanup();
  // A row's diamond has its own menu: one tick, the diamond's, not a second from the row that refuses the hold.
  mount(row());
  const diamond = buzzes();
  await hold(dom.document.querySelector('.pu-value-row .pu-keyframe')!, (pointerIds += 1), 5);
  assert.deepEqual(words(), ['Add a keyframe']);
  assert.equal(diamond.count(), 1, 'one tick');
  cleanup();
  // A part with menu={false} and no provider has no menu at all: a hold on it is nothing's.
  for (const [tree, sel] of [
    [row({ menu: false }), '.pu-value-row__name'],
    [h(ValueRow.Custom, { label: 'Title', menu: false, children: h('select', null, h('option', null, 'A')) }), '.pu-value-row__name'],
    [h(Keyframe, { state: 'none', label: 'Glow', onToggle() {}, menu: false }), '.pu-keyframe'],
  ] as const) {
    mount(tree);
    const tick = buzzes();
    const el = dom.document.querySelector(sel)!;
    const id = (pointerIds += 1);
    await hold(el, id, 5);
    assert.equal(menus(), 0, `${sel}: no menu`);
    assert.equal(tick.count(), 0, `${sel}: no tick`);
    assert.ok(tick.clickRuns(el, id), `${sel}: its click runs`);
    cleanup();
  }
});

test('a tap on a value’s number under a finger is for typing: the contextmenu a phone sends for the selection the tap made opens nothing; a hold at rest still opens the value’s', async () => {
  for (const provided of [true, false]) {
    if (provided) inProvider(value({ prefix: 'S' }));
    else mount(value({ prefix: 'S' }));
    const field = dom.document.querySelector<HTMLInputElement>('.pu-value input')!;
    const id = (pointerIds += 1);
    // The tap: the finger goes down on the field at rest and lifts; the press the browser makes up after it focuses the
    // field (which selects its number), and the browser asks for the selection's menu: no button, after the lift.
    await act(async () => pointer(field, 'pointerdown', 20, { pointerType: 'touch', pointerId: id }));
    await act(async () => pointer(field, 'pointerup', 20, { pointerType: 'touch', pointerId: id }));
    act(() => field.focus());
    const asked = new dom.PointerEvent('contextmenu', { bubbles: true, cancelable: true, button: -1, pointerType: 'touch', pointerId: id, clientX: 20, clientY: 10 });
    act(() => void field.dispatchEvent(asked));
    await act(async () => wait(20));
    const where = provided ? 'inside' : 'outside';
    assert.equal(menus(), 0, `${where}: no menu`);
    assert.equal(asked.defaultPrevented, false, `${where}: left to the system`);
    assert.ok(dom.document.activeElement === field, `${where}: the field keeps the focus, for typing`);
    // A hold at rest (not typed in) still opens the value's menu.
    act(() => field.blur());
    await hold(dom.document.querySelector('.pu-value__prefix')!, (pointerIds += 1));
    assert.equal(menus(), 1, `${where}: a hold at rest`);
    cleanup();
  }
});

test('inside a provider a hold or a contextmenu on an open sheet’s scrim opens nothing of what is under it', async () => {
  inProvider(h('div', { 'data-density': 'touch' }, value({ prefix: 'S' })));
  await hold(dom.document.querySelector('.pu-value__prefix')!, (pointerIds += 1));
  const scrim = dom.document.querySelector('.pu-sheet__scrim');
  assert.ok(scrim !== null, 'a sheet of lines with its scrim');
  const lines = () => Array.from(dom.document.querySelectorAll('[role="menuitem"]')).map((l) => l.textContent?.trim()).join('|');
  const before = lines();
  assert.ok(before.includes('Reset to default'), 'the value’s lines');
  await act(async () => wait(900));
  const id = (pointerIds += 1);
  await act(async () => pointer(scrim!, 'pointerdown', 5, { pointerType: 'touch', pointerId: id }));
  await act(async () => wait(520));
  assert.equal(lines(), before, 'no other menu from a hold on the scrim');
  const asked = new dom.PointerEvent('contextmenu', { bubbles: true, cancelable: true, button: -1, pointerType: 'touch', pointerId: id, clientX: 5, clientY: 5 });
  act(() => void scrim!.dispatchEvent(asked));
  await act(async () => wait(20));
  assert.equal(lines(), before, 'nor from its contextmenu');
  await act(async () => pointer(scrim!, 'pointerup', 5, { pointerType: 'touch', pointerId: id }));
});

test('outside a provider too, a hold on a control among a section’s actions is not the section’s; on its head it is', async () => {
  mount(section('own'));
  await hold(dom.document.getElementById('act')!, (pointerIds += 1));
  assert.equal(menus(), 0);
  await act(async () => wait(100));
  await hold(dom.document.querySelector('.pu-section__toggle')!, (pointerIds += 1));
  assert.deepEqual(words(), ['Fold all']);
});

// ------------------------------------------------------------------------------------------ the review's round

test('inside a provider a hold on a row’s name ends its scrub before the menu: the lift neither commits nor focuses the field', async () => {
  let commits = 0;
  inProvider(row({ onCommit: () => void (commits += 1) }));
  const name = dom.document.querySelector('.pu-value-row__name')!;
  await act(async () => pointer(name, 'pointerdown', 20, { pointerType: 'touch', pointerId: 401 }));
  await act(async () => pointer(name, 'pointermove', 22, { pointerType: 'touch', pointerId: 401 }));
  await act(async () => wait(520));
  assert.equal(menus(), 1);
  await act(async () => pointer(name, 'pointermove', 60, { pointerType: 'touch', pointerId: 401 }));
  await act(async () => pointer(name, 'pointerup', 60, { pointerType: 'touch', pointerId: 401 }));
  assert.equal(commits, 0, 'the scrub ended with the hold');
  assert.ok(dom.document.activeElement !== dom.document.querySelector('.pu-value-row input'), 'the field is not focused');
});

test('with menu={false} too, a hold on a row’s name ends its scrub before the registry’s menu', async () => {
  let commits = 0;
  inProvider(row({ menu: false, onCommit: () => void (commits += 1) }));
  const name = dom.document.querySelector('.pu-value-row__name')!;
  await act(async () => pointer(name, 'pointerdown', 20, { pointerType: 'touch', pointerId: 402 }));
  await act(async () => pointer(name, 'pointermove', 22, { pointerType: 'touch', pointerId: 402 }));
  await act(async () => wait(520));
  assert.deepEqual(words(), ['Glow', 'Value from the registry']);
  await act(async () => pointer(name, 'pointermove', 60, { pointerType: 'touch', pointerId: 402 }));
  await act(async () => pointer(name, 'pointerup', 60, { pointerType: 'touch', pointerId: 402 }));
  assert.equal(commits, 0, 'the scrub ended with the hold');
});

test('inside a provider focus goes back to the part’s own place when its menu closes (a section’s toggle)', () => {
  inProvider(h(Section, { title: 'Colour', menu: [{ id: 'own', label: 'Fold all' }], children: 'rows' }));
  const toggle = dom.document.querySelector<HTMLElement>('.pu-section__toggle')!;
  rightClick(toggle);
  assert.equal(menus(), 1);
  escape();
  assert.ok(dom.document.activeElement === toggle, 'focus on the toggle');
});

test('a part with its own menu leaves alone a right click that something inside it answered', () => {
  function Holder(): ReactNode {
    const ref = useRef<HTMLDivElement | null>(null);
    const own = useOwnMenu(ref, [{ id: 'x', label: 'The holder’s' }], 'value');
    return h('div', { ref, id: 'holder', onContextMenu: own.handlers.onContextMenu }, h('span', { id: 'answers', onContextMenu: (e: { preventDefault(): void }) => e.preventDefault() }, 'answers'), own.menu);
  }
  mount(h(Holder));
  rightClick(dom.document.getElementById('answers')!);
  assert.equal(menus(), 0);
  rightClick(dom.document.getElementById('holder')!);
  assert.deepEqual(words(), ['The holder’s']);
});

test('a part whose lines go away is no longer the provider’s own: its old lines never come back', () => {
  const m = inProvider(h(IconButton, { id: 'b', icon: Icon, label: 'More', menu: [{ id: 'old', label: 'Old line' }] }));
  m.render(h(ContextMenuProvider, { registry: defineMenus(definition()), children: h('div', { id: 'page' }, h(IconButton, { id: 'b', icon: Icon, label: 'More' })) }));
  rightClick(dom.document.getElementById('b')!);
  assert.deepEqual(words(), ['Paste here']);
});

test('a click that only puts the focus in a number’s field makes it typed in: the Menu key’s contextmenu after it is the field’s', () => {
  for (const provided of [false, true]) {
    if (provided) inProvider(value({ prefix: 'S' }));
    else mount(value({ prefix: 'S' }));
    const field = dom.document.querySelector<HTMLInputElement>('.pu-value input')!;
    pointer(field, 'pointerdown', 20);
    act(() => field.focus());
    pointer(field, 'pointerup', 20);
    // What a browser sends for the Menu key a person left to it: a contextmenu at the focused field, no press of its own.
    const event = rightClick(field, 20, 10);
    assert.equal(menus(), provided ? 1 : 0, provided ? 'the field’s' : 'the browser’s');
    if (provided) assert.deepEqual(words(), [...FIELD_LINES, 'Reset to default', 'Copy the value', 'Paste the value', 'Lock the value']);
    else assert.equal(event.defaultPrevented, false);
    cleanup();
  }
});

test('every line of a value’s menu is reached and run by the keyboard alone, from its field, inside a provider and outside; a Custom row’s from its consumer’s field', async () => {
  const done: string[] = [];
  Object.defineProperty(dom.navigator, 'clipboard', {
    configurable: true,
    value: { writeText: async () => void done.push('copied'), readText: async () => (done.push('read'), '1') },
  });
  for (const provided of [true, false])
    for (const part of ['Value', 'ValueRow', 'Custom'] as const) {
      const ids =
        part === 'Custom'
          ? ['reset', 'key', ...(provided ? ['lockValue'] : [])]
          : [...(part === 'ValueRow' ? ['reset', 'key'] : ['reset']), 'copy', 'paste', ...(provided ? ['lockValue'] : [])];
      for (const id of ids) {
        done.length = 0;
        const props = { onCommit: () => void done.push('committed'), onKey: () => void done.push('keyed') };
        const tree =
          part === 'Value'
            ? value({ prefix: 'S', ...props })
            : part === 'ValueRow'
              ? row(props)
              : h(ValueRow.Custom, { label: 'Title', changed: true, onReset: () => void done.push('committed'), onKey: props.onKey, children: h('input', { id: 'custom', defaultValue: 'Spring' }) });
        if (provided) inProvider(tree);
        else mount(tree);
        const field = dom.document.querySelector<HTMLInputElement>(part === 'Custom' ? '#custom' : '.pu-value input')!;
        act(() => field.focus());
        act(() => key(field, 'keydown', 'F10', { shiftKey: true }));
        assert.equal(menus(), 1, `${part} ${provided ? 'inside' : 'outside'}: a menu from the keyboard`);
        let steps = 0;
        while (dom.document.activeElement?.getAttribute('data-pu-line') !== id && steps < 12) {
          act(() => key(dom.document.activeElement as HTMLElement, 'keydown', 'ArrowDown'));
          steps += 1;
        }
        assert.equal(dom.document.activeElement?.getAttribute('data-pu-line'), id, `${part} ${provided ? 'inside' : 'outside'}: ${id} reached`);
        const before = ran.length;
        await act(async () => key(dom.document.activeElement as HTMLElement, 'keydown', 'Enter'));
        await act(async () => wait(0));
        const effect = { reset: 'committed', key: 'keyed', copy: 'copied', paste: 'read' }[id as 'reset'];
        if (id === 'lockValue') assert.equal(ran.length, before + 1, 'the registry’s line ran');
        else assert.ok(done.includes(effect), `${part} ${provided ? 'inside' : 'outside'}: ${id} ran (${done.join(', ')})`);
        cleanup();
      }
    }
});

test('outside a provider a text field inside a panel with lines is a field: the panel never answers it', () => {
  mount(
    panel(
      {},
      h(ValueRow.Custom, { label: 'Title', onReset() {}, children: h('input', { id: 'custom', defaultValue: 'Spring' }) }),
      h('input', { id: 'plain-text', defaultValue: 'a note' }),
      h('div', { id: 'number' }, value({ prefix: 'S' })),
    ),
  );
  for (const id of ['custom', 'plain-text']) {
    const field = dom.document.getElementById(id)!;
    act(() => field.focus());
    const event = rightClick(field);
    assert.equal(menus(), 0, `${id}: no menu of ours`);
    assert.equal(event.defaultPrevented, false, `${id}: the browser’s own`);
  }
  // The Menu key on a value's field being typed in: the value's menu, never the panel's.
  const number = dom.document.querySelector<HTMLInputElement>('#number input')!;
  act(() => number.focus());
  act(() => key(number, 'keydown', 'ContextMenu'));
  assert.deepEqual(words(), ['Reset to default', 'Copy the value', 'Paste the value']);
  escape();
  // And a section's head holding a field of its own.
  cleanup();
  mount(h(Section, { title: 'Colour', menu: [{ id: 'own', label: 'Fold all' }], actions: h('input', { id: 'in-head', defaultValue: 'x' }), children: 'rows' }));
  const inHead = dom.document.getElementById('in-head')!;
  act(() => inHead.focus());
  assert.equal(rightClick(inHead).defaultPrevented, false);
  assert.equal(menus(), 0);
});

test('a right click’s press is read once: the Menu key’s contextmenu that follows on the field, now typed in, is the field’s', () => {
  mount(value({ prefix: 'S' }));
  const field = dom.document.querySelector<HTMLInputElement>('.pu-value input')!;
  pointer(field, 'pointerdown', 20, { button: 2, buttons: 2 });
  act(() => field.focus());
  rightClick(field, 20, 10);
  assert.deepEqual(words(), ['Reset to default', 'Copy the value', 'Paste the value'], 'at rest: the value’s');
  escape();
  act(() => field.focus());
  const keyed = rightClick(field, 20, 10);
  assert.equal(menus(), 0);
  assert.equal(keyed.defaultPrevented, false, 'typed in: the browser’s');
});

// ------------------------------------------------------------------------------- the fourth review's round

/** A registry whose value lines keep the target they ran with. */
function keeping(): { targets: MenuTarget[]; more: Partial<MenuDefinition> } {
  const targets: MenuTarget[] = [];
  const base = definition();
  const keep = (label: string) => ({ label, run: (t: MenuTarget) => void targets.push(t) });
  return { targets, more: { commands: { ...base.commands, lockValue: keep('Lock the value'), valueThing: keep('Value from the registry') } } };
}

type Way = 'right click at rest' | 'right click typed' | 'Menu key typed' | '⇧ F10 typed';
const WAYS: Way[] = ['right click at rest', 'right click typed', 'Menu key typed', '⇧ F10 typed'];

/** Opens the menu of `field` one way and runs the line `id` (by a click after a right click, by the arrows and ↵ after
 *  a key): the words it showed and whether the focus came back to the field. */
async function runBy(field: HTMLInputElement, way: Way, id: string): Promise<{ words: string[]; focusBack: boolean }> {
  if (way === 'right click at rest') {
    act(() => field.blur());
    rightClick(field, 20, 10);
  } else if (way === 'right click typed') {
    act(() => field.focus());
    pointer(field, 'pointerdown', 20, { button: 2, buttons: 2 });
    rightClick(field, 20, 10);
  } else {
    act(() => field.focus());
    act(() => key(field, 'keydown', way === 'Menu key typed' ? 'ContextMenu' : 'F10', { shiftKey: way === '⇧ F10 typed' }));
  }
  assert.equal(menus(), 1, `${way}: one menu`);
  const seen = words();
  if (way.startsWith('right click')) {
    act(() => dom.document.querySelector<HTMLElement>(`[data-pu-line="${id}"]`)!.click());
  } else {
    let steps = 0;
    while (dom.document.activeElement?.getAttribute('data-pu-line') !== id && steps < 12) {
      act(() => key(dom.document.activeElement as HTMLElement, 'keydown', 'ArrowDown'));
      steps += 1;
    }
    assert.equal(dom.document.activeElement?.getAttribute('data-pu-line'), id, `${way}: ${id} reached by the arrows`);
    await act(async () => key(dom.document.activeElement as HTMLElement, 'keydown', 'Enter'));
  }
  await act(async () => wait(0));
  assert.equal(menus(), 0, `${way}: the menu closed`);
  return { words: seen, focusBack: dom.document.activeElement === field };
}

test('an extend line after a number being typed in runs on the value, as a right click on it at rest does: the same element, tier, name and count', async () => {
  for (const [part, tree, rootSel, name] of [
    ['Value', () => value({ prefix: 'S' }), '.pu-value', 'Size'],
    ['ValueRow', () => row(), '.pu-value-row', 'Glow'],
  ] as const) {
    const { targets, more } = keeping();
    inProvider(tree(), more);
    const root = dom.document.querySelector(rootSel)!;
    const field = dom.document.querySelector<HTMLInputElement>(`${rootSel} input`)!;
    for (const way of WAYS) {
      targets.length = 0;
      const { words: seen } = await runBy(field, way, 'lockValue');
      assert.equal(seen.at(-1), 'Lock the value', `${part} ${way}: the line is there`);
      assert.equal(targets.length, 1, `${part} ${way}: it ran once`);
      const t = targets[0]!;
      same(t.element, root, `${part} ${way}: its element is the ${part}, not its field`);
      assert.equal(t.tier, 'own', `${part} ${way}: tier`);
      assert.equal(t.menu, 'value', `${part} ${way}: menu`);
      assert.equal(t.name, name, `${part} ${way}: name`);
      assert.equal(t.count, 1, `${part} ${way}: count`);
      assert.equal(t.how, way.startsWith('right click') ? 'pointer' : 'keyboard', `${part} ${way}: how`);
    }
    cleanup();
  }
});

test('with menu={false}, the registry’s menu a row names follows a field being typed in, by the keys and a right click: the lines and targets a right click at rest gives', async () => {
  const done: string[] = [];
  Object.defineProperty(dom.navigator, 'clipboard', {
    configurable: true,
    value: { writeText: async () => void done.push('copied'), readText: async () => (done.push('read'), '1') },
  });
  const ROW_THING = ['Glow', 'Value from the registry'];
  for (const part of ['ValueRow', 'Custom'] as const) {
    const label = part === 'ValueRow' ? 'Glow' : 'Title';
    const thing = [label, 'Value from the registry'];
    const tree = () =>
      part === 'ValueRow'
        ? row({ menu: false })
        : h(ValueRow.Custom, { label: 'Title', menu: false, onReset() {}, children: h('input', { id: 'custom', defaultValue: 'Spring' }) });
    const fieldSel = part === 'ValueRow' ? '.pu-value-row input' : '#custom';

    // At rest (a ValueRow's number; a Custom row's name, since its consumer's field is always a field): the thing.
    const { targets, more } = keeping();
    inProvider(tree(), more);
    const rootEl = dom.document.querySelector('.pu-value-row')!;
    if (part === 'ValueRow') {
      const rest = await runBy(dom.document.querySelector<HTMLInputElement>(fieldSel)!, 'right click at rest', 'valueThing');
      assert.deepEqual(rest.words, ROW_THING, 'at rest: the registry’s menu, its caption the row’s name');
    } else {
      rightClick(dom.document.querySelector('.pu-value-row__name')!);
      assert.deepEqual(words(), thing);
      act(() => dom.document.querySelector<HTMLElement>('[data-pu-line="valueThing"]')!.click());
      await act(async () => wait(0));
    }
    assert.equal(targets.length, 1);
    const atRest = targets[0]!;
    assert.ok(atRest.element === rootEl && atRest.tier === 'thing' && atRest.name === label && atRest.count === 1, `${part}: at rest, the row as a thing`);
    cleanup();

    // Typed in, by each way: the field's lines, then the same caption and lines, run on the same thing.
    for (const way of ['right click typed', 'Menu key typed', '⇧ F10 typed'] as const) {
      for (const id of ['field.cut', 'field.copy', 'field.paste', 'field.select-all', 'valueThing']) {
        const kept = keeping();
        inProvider(tree(), kept.more);
        const field = dom.document.querySelector<HTMLInputElement>(fieldSel)!;
        act(() => field.focus());
        field.setSelectionRange(0, field.value.length);
        done.length = 0;
        const got = await runBy(field, way, id);
        const name = `${part} ${way} ${id}`;
        assert.deepEqual(got.words, [...FIELD_LINES, ...thing], `${name}: the field’s lines, then the row’s as a right click at rest shows them`);
        if (id === 'valueThing') {
          assert.equal(kept.targets.length, 1, `${name}: ran`);
          const t = kept.targets[0]!;
          const el = dom.document.querySelector('.pu-value-row')!;
          same(t.element, el, `${name}: on the row, not on its field`);
          assert.ok(t.tier === atRest.tier && t.menu === atRest.menu && t.name === atRest.name && t.count === atRest.count, `${name}: the target a right click at rest gives`);
        } else if (id === 'field.select-all') {
          assert.ok(field.selectionStart === 0 && field.selectionEnd === field.value.length, `${name}: all chosen`);
        } else {
          await act(async () => wait(0));
          assert.ok(done.includes({ 'field.cut': 'copied', 'field.copy': 'copied', 'field.paste': 'read' }[id]!), `${name}: ran (${done.join(', ')})`);
        }
        assert.ok(got.focusBack, `${name}: focus back on the field`);
        cleanup();
      }
    }
  }
});
