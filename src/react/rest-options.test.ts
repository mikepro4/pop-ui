// RestOptions: rest shows (onPreview), moving on shows the next with no null between, leaving the set says null once;
// a press keeps (onKeep, once), Undo this takes it back; the keys; a finger's tap shows and a second keeps; disabled
// options do neither; nothing moves when one is kept; its menu.
import { dom } from './dom.test-helper.ts';
import { cleanup, fire, focusByKeys, mount, press, rightClick, typeKey } from './render.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement as h, useState } from 'react';
import { readFileSync } from 'node:fs';
import { RestOptions, type RestOption } from './rest-options.ts';

afterEach(() => cleanup());

const OPTIONS: RestOption[] = [
  { id: 'one', name: 'Item 1', why: 'Softer at its edges', picture: h('i', { className: 'blue' }), checks: ['contrast', 'fit'] },
  { id: 'two', name: 'Item 2', why: 'One colour fewer', picture: h('i', { className: 'red' }) },
  { id: 'three', name: 'Item 3', why: 'Not ready', picture: h('i'), disabled: 'Still being made' },
  { id: 'four', name: 'Item 4', why: 'Brighter', picture: h('i') },
];

type Heard = { previews: (string | null)[]; kept: [string, number][]; unkept: number };
const heard = (): Heard => ({ previews: [], kept: [], unkept: 0 });

function Others(props: { heard: Heard; layout?: 'row' | 'lead' | 'tray'; menu?: boolean }) {
  const [kept, setKept] = useState<string | null>(null);
  return h(RestOptions, {
    label: 'Others like this',
    options: OPTIONS,
    kept,
    ...(props.layout ? { layout: props.layout } : {}),
    onPreview: (o: RestOption | null) => props.heard.previews.push(o ? o.id : null),
    onKeep: (o: RestOption, i: number) => {
      props.heard.kept.push([o.id, i]);
      setKept(o.id);
    },
    onUnkeep: () => {
      props.heard.unkept += 1;
      setKept(null);
    },
    ...(props.menu ? { menu: () => [{ id: 'like', label: 'More like this', onSelect() {} }] } : {}),
  });
}

const option = (id: string) => dom.document.querySelector<HTMLButtonElement>(`[data-option="${id}"]`)!;
const list = () => dom.document.querySelector<HTMLElement>('.pu-restoptions__list')!;
function move(from: Element | null, to: Element | null, pointerType = 'mouse'): void {
  if (from) fire(from, new dom.PointerEvent('pointerout', { bubbles: true, pointerType, pointerId: 1, relatedTarget: to ?? dom.document.body }));
  if (to) fire(to, new dom.PointerEvent('pointerover', { bubbles: true, pointerType, pointerId: 1, relatedTarget: from }));
}

test('a group named by its label, of toggle buttons: each its name, why as its description and always drawn', () => {
  mount(h(Others, { heard: heard() }));
  const group = dom.document.querySelector('[role="group"]')!;
  assert.equal(group.getAttribute('aria-label'), 'Others like this');
  assert.equal(option('one').getAttribute('aria-pressed'), 'false');
  const described = (option('one').getAttribute('aria-describedby') ?? '').split(' ').map((id) => dom.document.getElementById(id)?.textContent);
  assert.deepEqual(described, ['Softer at its edges', 'Checked: contrast · fit']);
  assert.equal(option('one').querySelector('.pu-restoptions__why')?.textContent, 'Softer at its edges', 'why is drawn, not only on hover');
  assert.deepEqual(Array.from(dom.document.querySelectorAll('.pu-restoptions__option')).map((o) => o.getAttribute('tabindex')), ['0', '-1', '-1', '-1']);
  assert.equal(dom.document.querySelector('.pu-restoptions__hint')?.textContent, 'Rest on one to see it. Press to keep it.');
});

test('rest shows it; moving to the next shows that with no null between; leaving the set says null once', () => {
  const h1 = heard();
  mount(h(Others, { heard: h1 }));
  move(null, option('one'));
  move(option('one'), option('two'));
  move(option('two'), option('four'));
  assert.deepEqual(h1.previews, ['one', 'two', 'four']);
  assert.equal(option('four').getAttribute('data-state'), 'shown');
  fire(list(), new dom.PointerEvent('pointerout', { bubbles: true, pointerType: 'mouse', pointerId: 1, relatedTarget: dom.document.body }));
  move(option('four'), null);
  assert.deepEqual(h1.previews, ['one', 'two', 'four', null], 'one null');
});

test('a press keeps (onKeep with its index, once); the kept one pressed again keeps nothing; Undo this takes it back', () => {
  const h1 = heard();
  mount(h(Others, { heard: h1 }));
  move(null, option('two'));
  press(option('two'));
  assert.deepEqual(h1.kept, [['two', 1]]);
  assert.equal(option('two').getAttribute('aria-pressed'), 'true');
  assert.equal(option('two').getAttribute('data-state'), 'kept');
  assert.ok(option('two').querySelector('.pu-restoptions__tick'));
  press(option('two'));
  assert.equal(h1.kept.length, 1);
  assert.equal(dom.document.querySelector('.pu-restoptions__said')?.textContent, 'Kept Item 2');
  const undo = Array.from(dom.document.querySelectorAll<HTMLButtonElement>('.pu-restoptions__foot button')).find((b) => b.textContent?.includes('Undo this'))!;
  press(undo);
  assert.equal(h1.unkept, 1);
  assert.equal(option('two').getAttribute('aria-pressed'), 'false');
  assert.ok(h1.previews.every((p) => p !== null) || h1.previews.at(-1) !== null, 'keeping never says null by itself');
});

test('keeping is said politely: messages.looking.kept(name)', () => {
  mount(h(Others, { heard: heard() }));
  press(option('one'));
  assert.equal(dom.document.querySelector('[data-pop-ui-announcer]')?.textContent, 'Kept Item 1');
});

test('keys: ← → move and show (the disabled skipped), Esc gives the picture back, ⇧ F10 opens its menu', () => {
  const h1 = heard();
  mount(h(Others, { heard: h1, menu: true }));
  focusByKeys(option('one'));
  assert.deepEqual(h1.previews, ['one'], 'focus shows as rest does');
  typeKey(option('one'), 'ArrowRight');
  assert.equal(dom.document.activeElement?.getAttribute('data-option'), 'two');
  typeKey(option('two'), 'ArrowRight');
  assert.equal(dom.document.activeElement?.getAttribute('data-option'), 'four', 'the disabled one is skipped');
  typeKey(option('four'), 'ArrowRight');
  assert.equal(dom.document.activeElement?.getAttribute('data-option'), 'one', 'and the keys wrap');
  assert.deepEqual(h1.previews, ['one', 'two', 'four', 'one']);
  typeKey(option('one'), 'Escape');
  assert.deepEqual(h1.previews.at(-1), null);
  typeKey(option('one'), 'F10', { shiftKey: true });
  assert.deepEqual(Array.from(dom.document.querySelectorAll('[role="menuitem"] .pu-menu__word')).map((l) => l.textContent), ['Keep', 'More like this']);
});

test('a right click opens the option’s menu, never the browser’s', () => {
  mount(h(Others, { heard: heard(), menu: true }));
  const event = rightClick(option('two'));
  assert.ok(event.defaultPrevented);
  assert.equal(dom.document.querySelectorAll('[role="menu"]').length, 1);
});

test('a disabled option neither shows nor keeps', () => {
  const h1 = heard();
  mount(h(Others, { heard: h1 }));
  move(null, option('three'));
  press(option('three'));
  assert.deepEqual([h1.previews.length, h1.kept.length], [0, 0]);
  assert.equal(option('three').getAttribute('aria-disabled'), 'true');
});

test('under a finger: the first tap shows, a second on it keeps, a tap on another shows that; a tap outside gives back', () => {
  const h1 = heard();
  mount(h('div', { 'data-density': 'touch' }, h(Others, { heard: h1 })));
  press(option('one'), { pointerType: 'touch' });
  assert.deepEqual([h1.previews, h1.kept], [['one'], []]);
  assert.equal(dom.document.querySelector('.pu-restoptions__hint')?.textContent, 'Tap again to keep');
  press(option('two'), { pointerType: 'touch' });
  assert.deepEqual(h1.previews, ['one', 'two']);
  press(option('two'), { pointerType: 'touch' });
  assert.deepEqual(h1.kept, [['two', 1]]);
  press(option('four'), { pointerType: 'touch' });
  fire(dom.document.body, new dom.PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch', pointerId: 3 }));
  assert.deepEqual(h1.previews, ['one', 'two', 'four', null]);
});

test('nothing moves when one is kept: the tick stands out of the flow, and the words stay', () => {
  mount(h(Others, { heard: heard() }));
  const before = Array.from(option('one').children).map((c) => c.className);
  press(option('one'));
  const after = Array.from(option('one').children).map((c) => c.className);
  assert.deepEqual(after, before);
  const css = readFileSync(new URL('../styles/components/rest-options.css', import.meta.url), 'utf8');
  const tick = /\.pu-restoptions__tick \{([^}]*)\}/.exec(css)?.[1] ?? '';
  assert.match(tick, /position: absolute/);
  assert.match(tick, /inset-inline-end: 6px/);
});

test('loading draws skeleton options; the layouts are written on the root', () => {
  mount(h(RestOptions, { label: 'Options', options: [], loading: 3, layout: 'lead', onKeep() {} }));
  assert.equal(dom.document.querySelectorAll('.pu-restoptions__cell--coming').length, 3);
  assert.equal(dom.document.querySelector('.pu-restoptions')?.getAttribute('data-layout'), 'lead');
});
