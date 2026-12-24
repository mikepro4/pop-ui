// StyleTiles: a choice of ways to set words, in the words given. A press is one commit, a rest an input and leaving it a cancel; a
// sample is scaled down as a whole and never up; a search by name and group; what is still coming; and Tiles' part in it: nothing is
// rested on that has only come under a pointer that lies still, and a preview goes back as its tile goes.
import { dom } from './dom.test-helper.ts';
import { typeInto } from './consumers.test-helper.ts';
import { cleanup, fire, focusByKeys, mount, moveOnto, press, typeKey } from './render.test-helper.ts';
import { afterEach, beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useState, type ReactNode } from 'react';
import { StyleTiles, type StyleItem, type StyleTilesProps } from './style-tiles.ts';
import { Tiles } from './tiles.ts';

const doc = dom.document;
beforeEach(() => mock.timers.enable({ apis: ['setTimeout', 'Date'] }));
afterEach(() => {
  cleanup();
  mock.timers.tick(5000);
  mock.timers.reset();
});

const STYLES: StyleItem[] = [
  { id: 'plain', name: 'Plain', group: 'quiet' },
  { id: 'tall', name: 'Tall', group: 'loud', about: 'Narrow and high' },
  { id: 'ecru', name: 'Écru', group: 'quiet' },
  { id: 'off', name: 'Later', group: 'loud', disabled: 'Not here yet' },
];
const GROUPS = [{ id: 'quiet', name: 'Quiet' }, { id: 'loud', name: 'Loud' }, { id: 'none', name: 'Empty' }];
const log: string[] = [];
function Page({ start = 'plain', ...props }: Partial<StyleTilesProps> & { start?: string | null }): ReactNode {
  const [value, setValue] = useState<string | null>(start);
  return h(StyleTiles, {
    label: 'Text style',
    items: STYLES,
    render: (item, sample) => h('b', null, `${sample} in ${item.id}`),
    value,
    onInput: (v, g) => log.push(`input ${v} ${g.split(':')[0]}`),
    onCancel: (v, g) => log.push(`cancel ${v} ${g.split(':')[0]}`),
    onCommit: ({ value: v, from, gesture, label }) => (log.push(`${label}: ${from} to ${v} ${gesture.split(':')[0]}`), setValue(v)),
    ...props,
  } as StyleTilesProps);
}
const shown = (props: Parameters<typeof Page>[0] = {}) => (log.splice(0), mount(h(Page, props)));
const all = (selector: string): HTMLElement[] => Array.from(doc.querySelectorAll<HTMLElement>(selector));
const names = (): (string | null)[] => all('.pu-tiles__name').map((one) => one.textContent);
const tile = (id: string): HTMLElement => doc.querySelector<HTMLElement>(`[data-tile="${id}"]`)!;
const field = (): HTMLInputElement => doc.querySelector<HTMLInputElement>('input[type="search"]')!;
const over = (el: Element, type = 'pointerover', more: PointerEventInit = {}): void => fire(el, new dom.PointerEvent(type, { bubbles: true, pointerType: 'mouse', pointerId: 1, ...more }));
const pass = (ms: number): Promise<void> => act(async () => mock.timers.tick(ms));

test('the words given are drawn in every style, or its name; a press is one commit with what it was, none on the one chosen', () => {
  const m = shown({ sample: 'Good morning', start: null });
  assert.equal(tile('tall').querySelector('.pu-styletiles__sample')!.textContent, 'Good morning in tall');
  assert.equal(all('[aria-checked="true"]').length, 0);
  press(tile('tall'));
  press(tile('tall'));
  press(tile('off'));
  assert.deepEqual(log, ['Text style: null to tall set']);
  m.unmount();
  shown({ sample: '  ' });
  assert.equal(tile('tall').querySelector('.pu-styletiles__sample')!.textContent, 'Tall in tall');
  assert.ok(all('.pu-styletiles__room').every((room) => room.getAttribute('aria-hidden') === 'true'), 'its name says it to a reader');
});

test('resting on one is an input and leaving it a cancel; without a preview neither', () => {
  for (const preview of [true, false]) {
    const m = shown({ preview });
    over(tile('tall'));
    over(doc.querySelector('[role="radiogroup"]')!, 'pointerout', { relatedTarget: doc.body });
    assert.deepEqual(log, preview ? ['input tall rest', 'cancel plain rest'] : []);
    m.unmount();
  }
});

test('a sample wider or higher than its room is scaled down to it as a whole, a small one is left as it is', () => {
  const size = (el: object, w: string, width: number, t: string, height: number): void => void Object.defineProperties(el, { [w]: { configurable: true, value: width }, [t]: { configurable: true, value: height } });
  shown({ groups: [] });
  const samples = [[330, 20], [50, 100], [40, 20]] as const;
  all('.pu-styletiles__room').forEach((room, i) => {
    size(room, 'clientWidth', 110, 'clientHeight', 50);
    size(room.firstElementChild!, 'offsetWidth', samples[i]?.[0] ?? 10, 'offsetHeight', samples[i]?.[1] ?? 10);
  });
  press(tile('tall'));
  assert.deepEqual(all('.pu-styletiles__sample').map((one) => one.style.scale), ['0.333', '0.5', '', '']);
  assert.ok(all('.pu-styletiles__room').every((room) => room.hasAttribute('data-fitted')));
});

test('a search past twelve styles, or as asked: by name or group, without accents; what is left is said, and nothing found is one line; Esc empties it', async () => {
  shown();
  assert.equal(field(), null);
  cleanup();
  shown({ search: true, groups: GROUPS });
  await typeInto(field(), 'ecru');
  assert.deepEqual(names(), ['Écru']);
  await typeInto(field(), 'loud ta');
  assert.deepEqual(names(), ['Tall']);
  await pass(400);
  assert.equal(doc.querySelector('[data-pop-ui-announcer]')!.textContent, '1 style');
  await typeInto(field(), 'zz');
  assert.equal(doc.querySelector('.pu-styletiles__none')!.textContent, 'No style called “zz”');
  assert.equal(all('[role="radiogroup"][aria-label="Text style"]').length, 0);
  const esc = typeKey(field(), 'Escape');
  assert.ok(esc.defaultPrevented);
  assert.equal(names().length, 4);
  focusByKeys(field());
  typeKey(field(), 'ArrowDown');
  assert.equal(doc.activeElement?.getAttribute('data-tile'), 'plain');
});

test('the groups that have a style are chips, all of them first; one narrows the tiles, and the choice stays', () => {
  shown({ groups: GROUPS });
  const chips = (): HTMLElement[] => all('.pu-chips__chip');
  assert.deepEqual(chips().map((one) => one.textContent), ['All', 'Quiet', 'Loud']);
  press(chips()[2]!);
  assert.deepEqual(names(), ['Tall', 'Later']);
  press(tile('tall'));
  assert.deepEqual(log, ['Text style: plain to tall set']);
  press(chips()[0]!);
  assert.equal(names().length, 4);
});

test('a style whose face is still coming can be chosen already; the styles themselves coming are still tiles; the whole library is a button', () => {
  let opened = 0;
  const m = shown({ render: (item) => (item.id === 'tall' ? null : item.name), more: { count: 1640, onOpen: () => (opened += 1) } });
  assert.ok(tile('tall').querySelector('.pu-skeleton') !== null && tile('plain').querySelector('.pu-skeleton') === null);
  press(tile('tall'));
  assert.equal(log.length, 1);
  const button = all('.pu-styletiles__foot button')[0]!;
  assert.equal(button.textContent, 'All 1,640');
  press(button);
  assert.equal(opened, 1);
  m.unmount();
  shown({ items: [], loading: true });
  assert.equal(all('.pu-tiles__tile--coming').length, 6);
});

test('Tiles: a preview is taken back as its tile goes', () => {
  const said: string[] = [];
  const items = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }];
  const tree = (list: typeof items): ReactNode => h(Tiles, { label: 'Picture', items: list, value: 'a', preview: true, onInput: (v: string) => said.push(`in ${v}`), onCancel: (v: string) => said.push(`back ${v}`), onCommit: () => {} });
  let less = (): void => {};
  function Fewer(): ReactNode {
    const [list, setList] = useState(items);
    less = () => act(() => setList(items.slice(0, 1)));
    return tree(list);
  }
  mount(h(Fewer));
  over(tile('b'));
  less();
  assert.deepEqual(said, ['in b', 'back a']);
});

test('Tiles: one that has only come under a pointer that lies still is not rested on; it is as the pointer moves', () => {
  const said: string[] = [];
  mount(h(Tiles, { label: 'Picture', items: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }], value: 'a', preview: true, onInput: (v: string) => said.push(v), onCommit: () => {} }));
  const real = (type: string, x: number, movementX: number): void => {
    const event = new dom.PointerEvent(type, { bubbles: true, pointerType: 'mouse', pointerId: 1, clientX: x, clientY: 10, movementX });
    Object.defineProperty(event, 'isTrusted', { value: true });
    fire(tile('b'), event);
  };
  real('pointerover', 40, 0);
  real('pointermove', 40, 0);
  assert.deepEqual(said, []);
  real('pointermove', 43, 3);
  assert.deepEqual(said, ['b']);
});

test('without its hint a style rested on is only previewed, and its sentence is still a reader’s', () => {
  shown({ preview: true, hint: false });
  moveOnto(tile('tall'));
  act(() => mock.timers.tick(1000));
  assert.deepEqual([all('[role="tooltip"]').length, log], [0, ['input tall rest']]);
  assert.equal(doc.getElementById(tile('tall').getAttribute('aria-describedby')!)!.textContent, 'Narrow and high');
});
