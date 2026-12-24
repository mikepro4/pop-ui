// LookTiles: StyleTiles whose styles are looks. Each is drawn on the words given and marked with the ground it was made for;
// an icon only where something draws it; the choice, the search and the groups are StyleTiles' own (style-tiles.test.ts).
import { dom } from './dom.test-helper.ts';
import { cleanup, fire, mount, press, typeKey } from './render.test-helper.ts';
import { afterEach, beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useState, type ReactNode } from 'react';
import { LookTiles, type LookItem, type LookTilesProps } from './look-tiles.ts';
import type { Look } from '../looks/look.ts';

const doc = dom.document;
beforeEach(() => mock.timers.enable({ apis: ['setTimeout', 'Date'] }));
afterEach(() => {
  cleanup();
  mock.timers.tick(5000);
  mock.timers.reset();
});

const made = (colour: string, more: Partial<Look> = {}): Look => ({
  v: 1,
  shape: { corners: 'pill', smooth: false, padX: 1, padY: 0.5 },
  fills: [{ paint: { kind: 'solid', colour }, opacity: 1 }],
  border: null,
  ring: null,
  shadows: [],
  glass: null,
  light: { top: 0, edge: 0 },
  words: { size: 14, weight: 600, tracking: 0, caps: false, family: 'sans', colour: '#ffffff' },
  icon: null,
  ground: 'both',
  ...more,
});
const PLUS: Look['icon'] = { name: 'plus', side: 'start', colour: '#ffffff', size: 1, gap: 0.4 };
const ITEMS: LookItem[] = [
  { id: 'one', name: 'One', group: 'flat', look: made('#1b2a6b') },
  { id: 'two', name: 'Two', group: 'flat', look: made('#b03060', { ground: 'light', icon: PLUS }) },
  { id: 'three', name: 'Three', group: 'deep', look: made('#207050', { ground: 'dark', icon: { ...PLUS, name: 'dot' } }) },
];
const log: string[] = [];
function Page(props: Partial<LookTilesProps>): ReactNode {
  const [value, setValue] = useState<string | null>('one');
  return h(LookTiles, {
    label: 'Look',
    items: ITEMS,
    groups: [{ id: 'flat', name: 'Flat' }, { id: 'deep', name: 'Deep' }],
    sample: 'Save',
    value,
    onInput: () => {},
    onCancel: () => {},
    onCommit: ({ value: next, from }) => (log.push(`${from} to ${next}`), setValue(next)),
    ...props,
  } as LookTilesProps);
}
const tile = (id: string): HTMLElement => doc.querySelector<HTMLElement>(`[data-tile="${id}"]`)!;

test('each look on the words given, on its own ground; an icon where something draws it, a dot always', () => {
  const m = mount(h(Page, {}));
  assert.deepEqual(ITEMS.map(({ id }) => tile(id).querySelector('.pu-plate')!.textContent), ['Save', 'Save', 'Save']);
  assert.match(tile('two').querySelector<HTMLElement>('.pu-plate')!.style.getPropertyValue('--pu-plate-fills'), /#b03060/);
  assert.deepEqual(ITEMS.map(({ id }) => tile(id).querySelector('.pu-looktiles__look')!.getAttribute('data-ground')), ['both', 'light', 'dark']);
  assert.deepEqual(ITEMS.map(({ id }) => tile(id).querySelectorAll('.pu-label__icon, .pu-label__dot').length), [0, 0, 1]);
  m.unmount();
  mount(h(Page, { iconFor: (name) => h('i', null, name) }));
  assert.equal(tile('two').querySelector('i')!.textContent, 'plus');
});

test('a press and an arrow are each one commit; a group narrows what is shown', () => {
  log.splice(0);
  mount(h(Page, {}));
  press(tile('two'));
  act(() => tile('two').focus());
  typeKey(tile('two'), 'ArrowRight');
  fire(tile('three'), new dom.KeyboardEvent('keyup', { bubbles: true, cancelable: true, key: 'ArrowRight' }));
  assert.deepEqual(log, ['one to two', 'two to three']);
  press(Array.from(doc.querySelectorAll<HTMLElement>('button, [role="radio"]')).find((one) => one.textContent === 'Deep')!);
  assert.deepEqual([tile('one'), Boolean(tile('three'))], [null, true]);
});

test('a tile’s picture can be the application’s: undefined is the look as it is, null is still coming', () => {
  const asked: string[] = [];
  mount(h(Page, { picture: (look, state, sample, item) => (asked.push(`${item.id} ${state} ${sample} ${look.ground}`), item.id === 'one' ? undefined : item.id === 'two' ? h('b', null, `mine: ${sample}`) : null) }));
  assert.deepEqual(asked.slice(0, 3), ['one rest Save both', 'two rest Save light', 'three rest Save dark']);
  assert.ok(tile('one').querySelector('.pu-plate'));
  assert.deepEqual([tile('two').querySelector('.pu-plate'), tile('two').querySelector('[data-ground="light"] > b')!.textContent], [null, 'mine: Save']);
  assert.ok(tile('three').querySelector('.pu-skeleton'));
});
