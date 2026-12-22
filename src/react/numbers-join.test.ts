// Angle, Pair and ValueRange and the menus round them: inside a context-menu provider one menu, their own lines and
// then the registry's for a value; in a row the row's; shown in something the row opened, their own again.
import { dom, key } from './dom.test-helper.ts';
import { cleanup, mount, rightClick } from './render.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Angle } from './angle.ts';
import { ContextMenuProvider, defineMenus } from './context-menu.ts';
import { Pair } from './pair.ts';
import { ValueRange } from './value-range.ts';
import { ValueRow } from './value-row.ts';

afterEach(cleanup);

const none = { onCommit() {} };
const side = (label: string) => ({ label, prefix: label[0], step: 1, resetValue: 0 });
const PARTS: readonly [string, ReactNode, string, readonly string[]][] = [
  ['Angle', h(Angle, { label: 'Turn', value: 45, resetValue: 0, ...none }), '.pu-angle__dial', ['Reset to default', 'Copy the value', 'Paste the value']],
  ['Pair', h(Pair, { label: 'Size', sides: [side('Width'), side('Height')], value: [4, 5], ...none }), '.pu-value__prefix', ['Reset to default', 'Copy the value', 'Paste the value']],
  ['ValueRange', h(ValueRange, { label: 'Levels', min: 0, max: 1, step: 0.01, resetValue: [0, 1], value: [0.2, 0.5], ...none }), '.pu-range__end', ['Reset to default']],
];
const registry = defineMenus({ commands: { lock: { label: 'Lock the value', run() {} } }, menus: { value: ['lock'], window: ['lock'] }, window: 'window', extend: { value: ['lock'] } });
const provided = (part: ReactNode) => h(ContextMenuProvider, { registry, children: h('div', null, part) });
const menus = (): NodeListOf<HTMLElement> => dom.document.querySelectorAll<HTMLElement>('[data-pu-menu-level="0"]');
const words = (): (string | undefined)[] => [...menus()].flatMap((menu) => [...menu.querySelectorAll('.pu-menu__word')].map((word) => word.textContent?.trim()));
const close = () => act(() => void dom.document.activeElement?.dispatchEvent(new dom.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));

for (const [name, part, on, lines] of PARTS) {
  test(`${name}: one menu whichever way it is asked for, alone, in a provider and in a row`, async () => {
    for (const [where, tree, expected] of [
      ['alone', part, lines],
      ['in a provider', provided(part), [...lines, 'Lock the value']],
      ['in a row', h(ValueRow.Custom, { label: 'Row', onReset() {}, onKey() {}, children: part }), ['Reset to default', 'Add a keyframe']],
      ['in a row in a provider', provided(h(ValueRow.Custom, { label: 'Row', onReset() {}, onKey() {}, children: part })), ['Reset to default', 'Add a keyframe', 'Lock the value']],
    ] as const) {
      const m = mount(tree);
      const event = rightClick(m.find(on)!);
      assert.ok(event.defaultPrevented, `${where}: never the browser's`);
      assert.deepEqual([menus().length, words()], [1, expected], `a right click, ${where}`);
      close();
      const focusable = m.find<HTMLElement>('.pu-angle__dial, .pu-range__end') ?? m.find<HTMLElement>('input')!;
      act(() => focusable.focus());
      await act(async () => key(focusable, 'keydown', 'F10', { shiftKey: true }));
      assert.equal(menus().length, 1, `⇧ F10, ${where}`);
      assert.deepEqual(words().slice(-expected.length), expected, `⇧ F10, ${where}`);
      m.unmount();
    }
  });
}

test('in something the row’s control opened, elsewhere in the page, the part is not in the row: its menu is its own', async () => {
  const m = mount(h(ValueRow.Custom, { label: 'Row', onReset() {}, children: createPortal(PARTS[0]![1], dom.document.body) }));
  rightClick(m.find('.pu-angle__dial')!);
  assert.deepEqual([menus().length, words()], [1, PARTS[0]![3]]);
});
