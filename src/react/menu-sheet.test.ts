// The phone forms as files of their own: a Menu's and a Popover's trigger name the sheet that is drawn (its id, by
// aria-controls), and the menu's two forms import what they share from menu-lines.ts, never each other's file.
import { dom } from './dom.test-helper.ts';
import { cleanup, mount, press } from './render.test-helper.ts';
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
});

test('the menu’s two forms share menu-lines.ts and import neither the other: no cycle', () => {
  const imports = (file: string): string[] =>
    [...readFileSync(new URL(file, import.meta.url), 'utf8').matchAll(/^(?:import|export)\b[^;]*?from '\.\/([^']+)'/gm)].map((m) => m[1] ?? '');
  assert.deepEqual(imports('./menu-lines.ts'), [], 'what both share imports nothing of the package');
  assert.ok(!imports('./menu-sheet.ts').includes('menu.ts'), 'the sheet of lines does not import the desk’s menu');
  assert.ok(imports('./menu-sheet.ts').includes('menu-lines.ts'));
  assert.ok(imports('./menu.ts').includes('menu-sheet.ts') && imports('./menu.ts').includes('menu-lines.ts'));
});
