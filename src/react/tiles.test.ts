// Tiles: a radio group of pictures. A press is one commit; the arrows choose, by the grid's columns; with preview a rest
// is input under one gesture, a press commits under it, and leaving, Esc or the part going away is its cancel; a
// finger's first tap shows and a second chooses; each picture is told whether it is seen and rested on.
import { dom } from './dom.test-helper.ts';
import { cleanup, fire, focusByKeys, mount, press, typeKey } from './render.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement as h, useState } from 'react';
import { Tiles, columnsOf, type TileItem, type TileState } from './tiles.ts';
import type { Commit } from './types.ts';

afterEach(() => cleanup());

const ITEMS: TileItem[] = [
  { id: 'a', name: 'Item 1', about: 'The first' },
  { id: 'b', name: 'Item 2' },
  { id: 'c', name: 'Item 3', disabled: 'Not here yet' },
  { id: 'd', name: 'Item 4' },
  { id: 'e', name: 'Item 5' },
  { id: 'f', name: 'Item 6' },
  { id: 'g', name: 'Item 7' },
];

type Heard = { inputs: [string, string][]; commits: Commit<string>[]; cancels: [string, string][] };

function Chooser(props: { heard: Heard; preview?: boolean; columns?: number; start?: string; items?: TileItem[] }) {
  const [value, setValue] = useState(props.start ?? 'a');
  return h(Tiles, {
    label: 'Colour',
    items: props.items ?? ITEMS,
    value,
    ...(props.preview ? { preview: true } : {}),
    ...(props.columns ? { columns: props.columns } : {}),
    onInput: (v: string, g: string) => props.heard.inputs.push([v, g]),
    onCommit: (c: Commit<string>) => {
      props.heard.commits.push(c);
      setValue(c.value);
    },
    onCancel: (v: string, g: string) => props.heard.cancels.push([v, g]),
  });
}

const heard = (): Heard => ({ inputs: [], commits: [], cancels: [] });
const tile = (id: string) => dom.document.querySelector<HTMLButtonElement>(`[data-tile="${id}"]`)!;
const chosen = () => dom.document.querySelector('[role="radio"][aria-checked="true"]')?.getAttribute('data-tile');

/** The pointer moves from one element to another (or in from outside, or out to the page). */
function move(from: Element | null, to: Element | null, pointerType = 'mouse'): void {
  if (from) fire(from, new dom.PointerEvent('pointerout', { bubbles: true, pointerType, pointerId: 1, relatedTarget: to ?? dom.document.body }));
  if (to) fire(to, new dom.PointerEvent('pointerover', { bubbles: true, pointerType, pointerId: 1, relatedTarget: from }));
}

test('a radio group named by its label: each tile a radio with its name, its about as its description, one tab stop', () => {
  mount(h(Chooser, { heard: heard() }));
  const group = dom.document.querySelector('[role="radiogroup"]')!;
  assert.equal(group.getAttribute('aria-label'), 'Colour');
  const radios = Array.from(dom.document.querySelectorAll('[role="radio"]'));
  assert.equal(radios.length, 7);
  assert.equal(tile('a').getAttribute('aria-checked'), 'true');
  assert.equal(tile('a').getAttribute('data-state'), 'chosen');
  assert.equal(tile('b').getAttribute('aria-checked'), 'false');
  assert.equal(tile('a').textContent?.includes('Item 1'), true);
  const about = dom.document.getElementById(tile('a').getAttribute('aria-describedby') ?? '');
  assert.equal(about?.textContent, 'The first');
  assert.deepEqual(radios.map((r) => r.getAttribute('tabindex')), ['0', '-1', '-1', '-1', '-1', '-1', '-1']);
  assert.equal(tile('c').getAttribute('aria-disabled'), 'true');
  assert.equal(dom.document.getElementById(tile('c').getAttribute('aria-describedby') ?? '')?.textContent, 'Not here yet');
});

test('a press commits once with from and a "set:" gesture; a press on the chosen tile or a disabled one commits nothing', () => {
  const h1 = heard();
  mount(h(Chooser, { heard: h1 }));
  press(tile('b'));
  assert.equal(h1.commits.length, 1);
  const c = h1.commits[0]!;
  assert.deepEqual([c.value, c.from, c.label], ['b', 'a', 'Colour']);
  assert.match(c.gesture, /^set:\d+$/);
  assert.equal(chosen(), 'b');
  press(tile('b'));
  press(tile('c'));
  assert.equal(h1.commits.length, 1);
  assert.deepEqual([h1.inputs.length, h1.cancels.length], [0, 0], 'no preview: no input, no cancel');
});

test('the arrows choose, one commit each (gesture "key:"); disabled tiles are skipped; Home and End', () => {
  const h1 = heard();
  mount(h(Chooser, { heard: h1, columns: 3 }));
  focusByKeys(tile('a'));
  typeKey(tile('a'), 'ArrowRight');
  assert.equal(chosen(), 'b');
  typeKey(tile('b'), 'ArrowRight');
  assert.equal(chosen(), 'd', 'Item 3 is disabled: skipped');
  assert.equal(dom.document.activeElement?.getAttribute('data-tile'), 'd', 'focus moves with the choice');
  typeKey(tile('d'), 'Home');
  assert.equal(chosen(), 'a');
  typeKey(tile('a'), 'End');
  assert.equal(chosen(), 'g');
  typeKey(tile('g'), 'ArrowRight');
  assert.equal(chosen(), 'a', 'the arrows wrap');
  assert.deepEqual(h1.commits.map((c) => [c.from, c.value]), [['a', 'b'], ['b', 'd'], ['d', 'a'], ['a', 'g'], ['g', 'a']]);
  assert.ok(h1.commits.every((c) => /^key:\d+$/.test(c.gesture)));
  assert.equal(new Set(h1.commits.map((c) => c.gesture)).size, 5, 'each press its own gesture');
});

test('↑ ↓ move by the grid’s columns; ↓ into a shorter last row lands on its last tile; a right-to-left grid reads ← as forward', () => {
  const h1 = heard();
  mount(h(Chooser, { heard: h1, columns: 3, start: 'b' }));
  typeKey(tile('b'), 'ArrowDown');
  assert.equal(chosen(), 'e');
  typeKey(tile('e'), 'ArrowDown');
  assert.equal(chosen(), 'g', 'the last row holds one tile: ↓ from the middle column reaches it');
  typeKey(tile('g'), 'ArrowDown');
  assert.equal(chosen(), 'g', 'nothing below the last row');
  typeKey(tile('g'), 'ArrowUp');
  assert.equal(chosen(), 'd');
  typeKey(tile('d'), 'ArrowUp');
  assert.equal(chosen(), 'a');
  cleanup();
  const h2 = heard();
  mount(h('div', { dir: 'rtl' }, h(Chooser, { heard: h2, columns: 3 })));
  typeKey(tile('a'), 'ArrowLeft');
  assert.equal(chosen(), 'b');
});

test('the columns as laid out: the computed tracks, else the tiles of the first row', () => {
  const grid = dom.document.createElement('div');
  for (let i = 0; i < 7; i += 1) grid.append(dom.document.createElement('button'));
  dom.document.body.append(grid);
  grid.style.gridTemplateColumns = '60px 60px 60px 60px';
  assert.equal(columnsOf(grid, 7), 4);
  grid.style.gridTemplateColumns = '';
  const cells = Array.from(grid.children) as HTMLElement[];
  cells.forEach((cell, i) => Object.defineProperty(cell, 'offsetTop', { configurable: true, value: Math.floor(i / 3) * 50 }));
  assert.equal(columnsOf(grid, 7), 3);
  grid.remove();
});

test('preview: a rest is input under one gesture, the next tile the same gesture, leaving the grid its one cancel', () => {
  const h1 = heard();
  mount(h(Chooser, { heard: h1, preview: true }));
  move(null, tile('b'));
  move(tile('b'), tile('d'));
  assert.equal(h1.inputs.length, 2);
  assert.deepEqual(h1.inputs.map((i) => i[0]), ['b', 'd']);
  const gesture = h1.inputs[0]![1];
  assert.match(gesture, /^rest:\d+$/);
  assert.equal(h1.inputs[1]![1], gesture, 'one gesture while the pointer stays');
  assert.equal(tile('d').getAttribute('data-state'), 'shown');
  move(tile('d'), null);
  assert.deepEqual(h1.cancels, [['a', gesture]]);
  assert.equal(h1.commits.length, 0);
  assert.equal(chosen(), 'a');
});

test('preview: a press after a rest commits under the rest’s gesture, from the value before it; no cancel', () => {
  const h1 = heard();
  mount(h(Chooser, { heard: h1, preview: true }));
  move(null, tile('b'));
  press(tile('b'));
  assert.equal(h1.commits.length, 1);
  assert.deepEqual([h1.commits[0]!.value, h1.commits[0]!.from, h1.commits[0]!.gesture], ['b', 'a', h1.inputs[0]![1]]);
  move(tile('b'), null);
  assert.equal(h1.cancels.length, 0, 'the gesture ended with its commit');
});

test('preview: resting on the chosen tile sends nothing; coming back to it after another is still that gesture’s input', () => {
  const h1 = heard();
  mount(h(Chooser, { heard: h1, preview: true }));
  move(null, tile('a'));
  assert.equal(h1.inputs.length, 0);
  move(tile('a'), tile('b'));
  move(tile('b'), tile('a'));
  assert.deepEqual(h1.inputs.map((i) => i[0]), ['b', 'a']);
  press(tile('a'));
  assert.equal(h1.commits.length, 0, 'the press lands where it began: no commit');
  assert.equal(h1.cancels.length, 1, 'the gesture that sent input ends in its cancel');
});

test('preview: Esc takes the preview back; so does the part going away', () => {
  const h1 = heard();
  const m = mount(h(Chooser, { heard: h1, preview: true }));
  move(null, tile('d'));
  typeKey(tile('d'), 'Escape');
  assert.equal(h1.cancels.length, 1);
  assert.equal(h1.cancels[0]![0], 'a');
  move(tile('d'), tile('e'));
  assert.equal(h1.inputs.length, 2);
  m.unmount();
  assert.equal(h1.cancels.length, 2, 'unmounting while a preview shows cancels it');
  assert.notEqual(h1.cancels[1]![1], h1.cancels[0]![1], 'a new gesture after Esc');
});

test('preview under a finger: the first tap shows, a second tap on it chooses, a tap outside takes it back', () => {
  const h1 = heard();
  mount(h('div', { 'data-density': 'touch' }, h(Chooser, { heard: h1, preview: true })));
  assert.ok(dom.document.querySelector('.pu-tiles')!.hasAttribute('data-touch'));
  press(tile('b'), { pointerType: 'touch' });
  assert.deepEqual(h1.inputs.map((i) => i[0]), ['b']);
  assert.equal(h1.commits.length, 0);
  press(tile('d'), { pointerType: 'touch' });
  assert.deepEqual(h1.inputs.map((i) => i[0]), ['b', 'd']);
  press(tile('d'), { pointerType: 'touch' });
  assert.equal(h1.commits.length, 1);
  assert.deepEqual([h1.commits[0]!.value, h1.commits[0]!.gesture], ['d', h1.inputs[0]![1]]);
  press(tile('e'), { pointerType: 'touch' });
  assert.equal(h1.inputs.length, 3);
  fire(dom.document.body, new dom.PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch', pointerId: 2 }));
  assert.equal(h1.cancels.length, 1);
  assert.equal(h1.cancels[0]![0], 'd');
});

test('each picture is told whether its tile is rested on and chosen', () => {
  const told = new Map<string, TileState>();
  const items: TileItem[] = ['a', 'b'].map((id) => ({ id, name: id, picture: (state: TileState) => {
    told.set(id, state);
    return h('i', { className: 'pic' });
  } }));
  mount(h(Chooser, { heard: heard(), items }));
  assert.deepEqual(told.get('a'), { seen: false, resting: false, chosen: true });
  move(null, tile('b'));
  assert.equal(told.get('b')?.resting, true);
  move(tile('b'), null);
  assert.equal(told.get('b')?.resting, false);
});

test('a tile without a picture shows its name in the well; loading draws skeleton tiles', () => {
  mount(h(Chooser, { heard: heard() }));
  assert.equal(tile('a').querySelector('.pu-tiles__word')?.textContent, 'Item 1');
  cleanup();
  mount(h(Tiles, { label: 'Colour', items: [], value: '', loading: 3, onCommit: () => {} }));
  assert.equal(dom.document.querySelectorAll('.pu-tiles__tile--coming').length, 3);
  assert.equal(dom.document.querySelector('[role="radiogroup"]')?.getAttribute('aria-busy'), 'true');
});

test('uncontrolled: defaultValue, and a press moves the choice itself', () => {
  const commits: string[] = [];
  mount(h(Tiles, { label: 'Colour', items: ITEMS, defaultValue: 'b', onCommit: (c: Commit<string>) => commits.push(c.value) }));
  assert.equal(chosen(), 'b');
  press(tile('d'));
  assert.equal(chosen(), 'd');
  assert.deepEqual(commits, ['d']);
});
