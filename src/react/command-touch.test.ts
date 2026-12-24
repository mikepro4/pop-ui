// The command palette under a finger: a full sheet, its field at the top, rows that say where they live or why they are off, a cross
// in place of the Esc tile, and no keys.
import { dom, frame, pointer } from './dom.test-helper.ts';
import { typeInto } from './consumers.test-helper.ts';
import { cleanup, fire, mount, press } from './render.test-helper.ts';
import { type } from './typist.test-helper.ts';
import { afterEach, beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useState, type ReactNode } from 'react';
import { CommandPalette, type CommandPaletteProps } from './command-palette.ts';
import { ContextMenuProvider, defineMenus } from './context-menu.ts';

const doc = dom.document;
const log: string[] = [];
const MENUS = defineMenus({
  commands: {
    duplicate: { label: 'Duplicate', keys: '⌘ D', run: () => void log.push(`duplicate, ${q('[role="dialog"][data-state="open"]') ? 'open' : 'closed'}`) },
    delete: { label: 'Delete', keys: '⌫', enabled: () => 'Choose a layer first', run: () => void log.push('delete') },
    export: { label: 'Export', more: true, run: () => void log.push('export') },
  },
  menus: { window: ['duplicate', 'delete', 'export'] },
  window: 'window',
});
const q = <E extends Element = HTMLElement>(selector: string): E => doc.querySelector<E>(selector)!;
const all = (selector: string): HTMLElement[] => Array.from(doc.querySelectorAll<HTMLElement>(selector));
const field = (): HTMLInputElement => q<HTMLInputElement>('.pu-command__field');
const rowOf = (label: string): HTMLElement => all('[role="option"]').find((row) => row.querySelector('.pu-command__label')!.textContent === label)!;
const said = (): string => doc.querySelector('[data-pop-ui-announcer]')?.textContent ?? '';
const pass = (ms: number): Promise<void> => act(async () => mock.timers.tick(ms));

beforeEach(() => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  doc.documentElement.setAttribute('data-os', 'mac');
  doc.querySelector('[data-pop-ui-announcer]')?.replaceChildren();
  log.length = 0;
});
afterEach(() => {
  cleanup();
  mock.timers.tick(10_000);
  mock.timers.reset();
});

/** A phone's page, whose Find button opens the palette. */
function Phone(props: Partial<CommandPaletteProps>): ReactNode {
  const [open, setOpen] = useState(false);
  return h(ContextMenuProvider, {
    registry: MENUS,
    children: h(
      'main',
      { 'data-density': 'touch' },
      h('button', { id: 'find', type: 'button', onClick: () => setOpen(true) }, 'Find'),
      h(CommandPalette, { open, onOpenChange: setOpen, where: { duplicate: 'Edit', delete: 'Edit' }, ...props }),
    ),
  });
}
async function opened(props: Partial<CommandPaletteProps> = {}): Promise<HTMLElement> {
  mount(h(Phone, props));
  q('#find').focus();
  press(q('#find'));
  // Past the moment in which a press was meant for what stood there before.
  await pass(400);
  return q('.pu-command-sheet');
}

test('it is a full sheet, a modal dialog by its name, with the keyboard in its field; its cross and its scrim close it', async () => {
  const sheet = await opened();
  assert.deepEqual([sheet.getAttribute('data-detent'), sheet.getAttribute('role'), sheet.getAttribute('aria-modal'), sheet.getAttribute('aria-label')], ['full', 'dialog', 'true', 'Find']);
  assert.ok(sheet.classList.contains('pu-dialog-sheet') && all('.pu-sheet__head, .pu-dialog__head').length === 0);
  assert.ok(doc.activeElement === field());
  await typeInto(field(), 'dup');
  const cross = q('.pu-command__esc');
  assert.ok(cross.querySelector('svg') !== null && all('.pu-command__keys').length === 0);
  press(cross);
  assert.equal(field().value, '');
  assert.ok(doc.activeElement === field());
  await pass(600);
  press(cross);
  assert.ok(doc.activeElement === q('#find'));
  await pass(1000);
  assert.ok(q('.pu-command-sheet') === null);
  press(q('#find'));
  await pass(400);
  press(q('.pu-sheet__scrim'));
  await pass(1000);
  assert.ok(q('.pu-command-sheet') === null);
});

test('no key is written on its rows, nor said; where a row lives stays, and a tap runs it once the sheet has closed', async () => {
  await opened({ trailing: (words) => ({ id: 'ask', label: `Search for ${words}`, run: () => void log.push(words) }) });
  assert.equal(rowOf('Duplicate').getAttribute('aria-label'), 'Duplicate, Edit');
  assert.equal(rowOf('Duplicate').querySelector('.pu-command__where')!.textContent, 'Edit');
  await typeInto(field(), 'dup');
  assert.equal(rowOf('Search for dup').getAttribute('aria-label'), 'Search for dup');
  assert.equal(all('.pu-command__keys').length, 0);
  press(rowOf('Duplicate'));
  assert.deepEqual(log, ['duplicate, closed']);
});

test('a row that is off says why under its name, and once more as it is pressed: there is no tooltip under a finger', async () => {
  const sheet = await opened();
  const row = rowOf('Delete');
  assert.equal(row.getAttribute('aria-disabled'), 'true');
  assert.deepEqual(Array.from(row.querySelector('.pu-command__text')!.children).map((line) => line.textContent), ['Delete', 'Choose a layer first']);
  assert.equal(row.querySelector('.pu-command__where')!.textContent, 'Edit');
  const why = q(`[id="${row.getAttribute('aria-describedby')}"]`);
  assert.ok(why === row.querySelector('.pu-command__why') && !why.hidden);
  assert.ok(rowOf('Duplicate').querySelector('.pu-command__text') === null, 'a row with nothing under its name is one line');
  press(row);
  await pass(1000);
  assert.equal(said(), 'Choose a layer first');
  // Nor by the arrows of a keyboard beside a tablet.
  type(field(), ['', 'ArrowUp', 'ArrowUp']);
  assert.ok(row.hasAttribute('data-marked'));
  await pass(1000);
  assert.ok(log.length === 0 && sheet.isConnected && q('[role="tooltip"]') === null);
});

test('pulled down past its middle the sheet closes; let go before that, it is as tall as it was', async () => {
  const sheet = await opened();
  const grab = q('.pu-sheet__grab');
  const tall = parseFloat(sheet.style.getPropertyValue('--pu-sheet-h'));
  assert.ok(tall > 300);
  const pull = async (by: number): Promise<void> => {
    act(() => pointer(grab, 'pointerdown', 200, { y: 100, pointerType: 'touch', pointerId: 7 }));
    for (const y of [120, 100 + by]) {
      act(() => pointer(grab, 'pointermove', 200, { y, pointerType: 'touch', pointerId: 7 }));
      await act(async () => frame());
    }
    // The finger rests before it is lifted.
    for (const until = performance.now() + 120; performance.now() < until; ) await new Promise(setImmediate);
    act(() => pointer(grab, 'pointerup', 200, { y: 100 + by, pointerType: 'touch', pointerId: 7, buttons: 0 }));
    await pass(1000);
  };
  await pull(tall * 0.4);
  assert.deepEqual([sheet.isConnected, sheet.style.getPropertyValue('--pu-sheet-h')], [true, `${tall}px`]);
  await pull(tall * 0.6);
  assert.ok(q('.pu-command-sheet') === null);
});

test('a finger held on a row opens its two lines, of that row; the chips are a finger’s too', async () => {
  await opened({ sources: [{ id: 'pages', title: 'Pages', find: () => [] }] });
  assert.ok(!q('.pu-command__chips').hasAttribute('data-density'));
  const at = { bubbles: true, cancelable: true, pointerType: 'touch', pointerId: 5, button: 0, buttons: 1, clientX: 40, clientY: 200 };
  fire(rowOf('Export…'), new dom.PointerEvent('pointerdown', at));
  await pass(700);
  assert.deepEqual(all('[role="menuitem"]').map((line) => line.textContent), ['Run', 'Copy its name']);
  fire(rowOf('Export…'), new dom.PointerEvent('pointerup', { ...at, buttons: 0 }));
  await pass(400);
  press(all('[role="menuitem"]')[0]!);
  await pass(1000);
  assert.deepEqual(log, ['export']);
});
