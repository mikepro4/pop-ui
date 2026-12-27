// The phone forms as files of their own: a Menu's and a Popover's trigger name the sheet that is drawn (its id, by
// aria-controls), and the menu's two forms import what they share from menu-lines.ts, never each other's file.
import { dom } from './dom.test-helper.ts';
import { cleanup, hover, mount, press, typeKey } from './render.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createElement as h, type ReactNode } from 'react';
import { Menu } from './menu.ts';
import { Popover } from './popover.ts';

afterEach(cleanup);

const touch = (...children: ReactNode[]) => h('div', { 'data-density': 'touch' }, ...children);
const sheet = () => dom.document.querySelector<HTMLElement>('.pu-sheet:not([data-closing])');

test('a Menu under the touch scope: its trigger’s aria-controls names the sheet of lines it draws', () => {
  const m = mount(
    touch(h(Menu, { label: 'Glow', items: [{ id: 'reset', label: 'Reset' }], trigger: h('button', { type: 'button', id: 'trigger' }, 'More') })),
  );
  const trigger = m.find('#trigger')!;
  assert.equal(trigger.getAttribute('aria-controls'), null, 'closed: it names nothing');
  press(trigger, { pointerType: 'touch' });
  const drawn = sheet();
  assert.ok(drawn, 'the sheet is drawn');
  const id = trigger.getAttribute('aria-controls');
  assert.ok(id, 'open: it names something');
  assert.equal(drawn!.id, id, 'the sheet carries the id the trigger names');
  assert.equal(dom.document.querySelectorAll(`[id="${id}"]`).length, 1, 'and nothing else does');
});

test('a Popover under the touch scope: its trigger’s aria-controls names the sheet it draws', () => {
  const m = mount(
    touch(h(Popover, { label: 'Key', title: 'Key', trigger: h('button', { type: 'button', id: 'trigger' }, 'Key'), children: h('button', { type: 'button' }, 'Inside') })),
  );
  const trigger = m.find('#trigger')!;
  assert.equal(trigger.getAttribute('aria-controls'), null);
  press(trigger, { pointerType: 'touch' });
  const drawn = sheet();
  assert.ok(drawn, 'the sheet is drawn');
  const id = trigger.getAttribute('aria-controls');
  assert.ok(id);
  assert.equal(drawn!.id, id);
  assert.equal(dom.document.querySelectorAll(`[id="${id}"]`).length, 1);
  assert.ok(drawn!.querySelector('[data-pu-popover][data-sheet] button'), 'what stands in it can tell that this is a sheet');
});

test('a mouse over the sheet’s lines scrolls none of them; the keys do', () => {
  const items = ['one', 'two', 'three'].map((id) => ({ id, label: id }));
  const m = mount(touch(h(Menu, { label: 'Glow', items, trigger: h('button', { type: 'button', id: 'trigger' }, 'More') })));
  press(m.find('#trigger')!, { pointerType: 'touch' });
  const lines = [...sheet()!.querySelectorAll<HTMLElement>('.pu-sheetmenu__line')];
  const shown: string[] = [];
  for (const el of lines) el.scrollIntoView = () => void shown.push(el.textContent!);
  hover(lines[2]!);
  assert.deepEqual([dom.document.activeElement?.textContent, shown], ['three', []]);
  typeKey(lines[2]!, 'ArrowUp');
  assert.deepEqual([dom.document.activeElement?.textContent, shown], ['two', ['two']]);
});

test('the sheet of a thing’s menu is headed by the thing’s own name, and read as its menu; a first line that says the name again is left out there', () => {
  const items = [{ type: 'label' as const, label: 'Glow' }, { id: 'reset', label: 'Reset' }];
  const m = mount(touch(h(Menu, { label: 'Glow menu', title: 'Glow', items, trigger: h('button', { type: 'button', id: 'trigger' }, 'More') })));
  press(m.find('#trigger')!, { pointerType: 'touch' });
  const drawn = sheet()!;
  assert.equal(drawn.querySelector('.pu-sheet__title')!.textContent, 'Glow');
  assert.equal(drawn.querySelector('[role="menu"]')!.getAttribute('aria-label'), 'Glow menu');
  assert.deepEqual([...drawn.querySelectorAll('.pu-sheetmenu__group')].map((el) => el.textContent), []);
  assert.deepEqual([...drawn.querySelectorAll('.pu-sheetmenu__line')].map((el) => el.textContent), ['Reset']);
});

test('the menu’s two forms share menu-lines.ts and import neither the other: no cycle', () => {
  const imports = (file: string): string[] =>
    [...readFileSync(new URL(file, import.meta.url), 'utf8').matchAll(/^(?:import|export)\b[^;]*?from '\.\/([^']+)'/gm)].map((m) => m[1] ?? '');
  assert.deepEqual(imports('./menu-lines.ts'), [], 'what both share imports nothing of the package');
  assert.ok(!imports('./menu-sheet.ts').includes('menu.ts'), 'the sheet of lines does not import the desk’s menu');
  assert.ok(imports('./menu-sheet.ts').includes('menu-lines.ts'));
  assert.ok(imports('./menu.ts').includes('menu-sheet.ts') && imports('./menu.ts').includes('menu-lines.ts'));
});

test('in the sheet a line’s second line stands under its label, the reason under that, and both are read', () => {
  const m = mount(
    touch(
      h(Menu, {
        label: 'Add',
        items: [
          { id: 'picture', label: 'Picture…', more: 'From this phone' },
          { id: 'page', label: 'Web page…', more: 'By its address', disabled: 'Not while this is offline' },
        ],
        trigger: h('button', { type: 'button', id: 'trigger' }, 'Add'),
      }),
    ),
  );
  press(m.find('#trigger')!, { pointerType: 'touch' });
  const lines = [...sheet()!.querySelectorAll<HTMLElement>('.pu-sheetmenu__line')];
  const said = (el: HTMLElement) => (el.getAttribute('aria-describedby') ?? '').split(' ').filter(Boolean).map((id) => dom.document.getElementById(id)?.textContent);
  assert.equal(lines[0]!.getAttribute('aria-label'), 'Picture…');
  assert.deepEqual(said(lines[0]!), ['From this phone']);
  assert.equal(lines[0]!.querySelector('.pu-sheetmenu__more')!.textContent, 'From this phone');
  assert.deepEqual(said(lines[1]!), ['By its address', 'Not while this is offline']);
  const order = [...lines[1]!.querySelectorAll('.pu-sheetmenu__word, .pu-sheetmenu__more, .pu-sheetmenu__why')].map((el) => el.textContent);
  assert.deepEqual(order, ['Web page…', 'By its address', 'Not while this is offline']);
});
