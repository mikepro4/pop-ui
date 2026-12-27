// EmptyState: its title a heading that names the group, what is drawn only when there is something to draw, a picture that is
// decoration unless it is named, the words a developer is told of when there are too many, and that nothing stands for a
// place which is still loading.
import { dom } from './dom.test-helper.ts';
import { cleanup, mount, press, rightClick } from './render.test-helper.ts';
import { afterEach, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, createRef, type ReactNode } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { DiamondIcon } from '../icons/icons.ts';
import { Button } from './button.ts';
import { ContextMenuProvider, defineMenus } from './context-menu.ts';
import { EmptyState, type EmptyStateProps } from './empty-state.ts';
import { Panel } from './panel.ts';

const doc = dom.document;
const told: string[] = [];
const { warn } = console;
beforeEach(() => {
  told.length = 0;
  console.warn = (words: string) => void told.push(words);
});
afterEach(() => {
  console.warn = warn;
  cleanup();
});

const one = (props: EmptyStateProps): HTMLElement => mount(h(EmptyState, props)).host.firstElementChild as HTMLElement;
const parts = (place: Element): string[] => Array.from(place.children).map((c) => c.className.replace('pu-empty__', ''));

test('its title is a heading, of level 3 in a panel and 2 in a window unless it is told, and names the group', () => {
  const heading = (props: Partial<EmptyStateProps>): string => {
    const place = one({ title: 'No keys yet', ...props });
    const title = place.querySelector('.pu-empty__title')!;
    assert.deepEqual([place.getAttribute('role'), place.getAttribute('aria-labelledby') === title.id, title.textContent], ['group', true, 'No keys yet']);
    return `${place.getAttribute('data-place')} ${title.getAttribute('role')} ${title.getAttribute('aria-level')}`;
  };
  assert.deepEqual([heading({}), heading({ place: 'window' }), heading({ level: 4 }), heading({ place: 'window', level: 3 })], ['panel heading 3', 'window heading 2', 'panel heading 4', 'window heading 3']);
  const ref = createRef<HTMLDivElement>();
  assert.ok(one({ title: 'No keys yet', ref }) === ref.current);
});

test('in one order, and only what there is: what a condition leaves behind draws no empty part', () => {
  const all = one({ title: 'No keys yet', text: 'Add a motion.', icon: DiamondIcon, picture: h('i'), action: h(Button, { children: 'Add a motion' }), secondary: h(Button, { tone: 'quiet', children: 'Not now' }) });
  assert.deepEqual(parts(all), ['picture', 'icon', 'title', 'text', 'actions']);
  assert.deepEqual(Array.from(all.querySelectorAll('.pu-empty__actions > button')).map((b) => b.textContent), ['Add a motion', 'Not now']);
  assert.deepEqual(parts(one({ title: 'No effects' })), ['title']);
  for (const nothing of [null, false, ''] as ReactNode[]) assert.deepEqual(parts(one({ title: 'No effects', text: nothing, picture: nothing, action: nothing, secondary: nothing })), ['title'], String(nothing));
  assert.deepEqual(parts(one({ title: 'No effects', secondary: h(Button, { children: 'Not now' }) })), ['title', 'actions']);
});

test('the icon and the picture are decoration, unless the application has named the picture', () => {
  const hidden = (picture: ReactNode): boolean => one({ title: 'Nothing made yet', picture }).querySelector('.pu-empty__picture')!.getAttribute('aria-hidden') === 'true';
  assert.ok(hidden(h('div', null, 'three cards')));
  assert.ok(hidden(h('img', { alt: '' })), 'an image that says it is nothing');
  assert.ok(hidden('words'));
  assert.ok(!hidden(h('img', { alt: 'Three cards to come' })));
  assert.ok(!hidden(h('div', { role: 'img', 'aria-label': 'Three cards to come' })));
  assert.ok(!hidden(h('div', { role: 'img', 'aria-labelledby': 'x' })));
  for (const icon of [DiamondIcon, h(DiamondIcon)]) assert.equal(one({ title: 'No keys yet', icon }).querySelector('.pu-empty__icon')!.getAttribute('aria-hidden'), 'true');
});

test('the action is the application’s own button, pressed once', () => {
  let pressed = 0;
  const place = one({ title: 'No keys yet', action: h(Button, { onClick: () => (pressed += 1), children: 'Add a motion' }) });
  press(place.querySelector('button')!);
  assert.equal(pressed, 1);
  assert.equal(told.length, 0);
});

test('a developer is told of too many words, and of a third thing to press, once each; at the limit of nothing', () => {
  const words = (n: number): string => Array.from({ length: n }, (_, i) => `w${i}`).join(' ');
  const press3 = [1, 2, 3].map((n) => h(Button, { key: n, children: `b${n}` }));
  one({ title: words(5), text: words(16), action: press3.slice(0, 1), secondary: press3[1] });
  one({ title: 'Nothing called “the long evening on the bay”', text: h('span', null, words(8), ' ', h('b', null, words(8))) });
  for (const title of ['Nothing called „der lange Abend an der Bucht“', 'Rien pour « la longue soirée dans la baie »', 'Nothing called "the long evening on the bay"']) one({ title });
  assert.deepEqual(told, [], 'what was looked for is one word, however long');
  one({ title: words(6) });
  assert.equal(told.length, 1);
  assert.match(told[0]!, /at most 5 words.*has 6/);
  one({ title: 'A', text: words(17) });
  assert.equal(told.length, 2);
  assert.match(told[1]!, /EmptyState "A".*at most 16 words, not 17/);
  one({ title: 'B', action: press3.slice(0, 2), secondary: h('a', { href: '#there' }, 'there') });
  assert.equal(told.length, 3);
  assert.match(told[2]!, /EmptyState "B".*not 3/);
  one({ title: words(6) });
  one({ title: 'A', text: words(17) });
  assert.equal(told.length, 3, 'once');
});

test('it is never shown for a place that is still loading: a panel shows its rows, then that it is empty', () => {
  const page = (loading: boolean) => h(Panel, { id: 'motion', title: 'Motion', loading, children: h(EmptyState, { title: 'No keys yet' }) });
  const m = mount(page(true));
  assert.ok(m.host.querySelector('.pu-skeleton-rows') !== null && m.host.querySelector('.pu-empty') === null);
  m.render(page(false));
  assert.ok(m.host.querySelector('.pu-skeleton-rows') === null && m.host.querySelector('.pu-empty') !== null);
});

test('a right click on its ground is the place’s: the panel’s menu, never the browser’s', () => {
  const registry = defineMenus({ commands: { paste: { label: 'Paste here', run() {} }, about: { label: 'About', run() {} } }, menus: { panel: ['paste'], window: ['about'] }, surfaces: [{ match: '[data-menu="panel"]', menu: 'panel' }], window: 'window' });
  const m = mount(h(ContextMenuProvider, { registry, children: h(Panel, { id: 'motion', title: 'Motion', menu: false, children: h(EmptyState, { title: 'No keys yet', text: 'Add a motion.' }) }) }));
  for (const on of ['.pu-empty', '.pu-empty__title', '.pu-empty__text']) {
    const event = rightClick(m.host.querySelector(on)!);
    assert.ok(event.defaultPrevented, on);
    assert.deepEqual(Array.from(doc.querySelectorAll('[role="menuitem"]')).map((l) => l.textContent), ['Paste here'], on);
    act(() => void doc.dispatchEvent(new dom.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
  }
});

test('a title and a sentence are each read their own way', () => {
  const place = one({ title: 'No keys yet', text: 'Add a motion.' });
  assert.deepEqual(['title', 'text'].map((p) => place.querySelector(`.pu-empty__${p}`)!.getAttribute('dir')), ['auto', 'auto']);
});

test('a server draws the same, and the browser takes it over without a word', async () => {
  const tree = h(EmptyState, { place: 'window', title: 'Nothing made yet', text: 'Start from a layout.', icon: DiamondIcon, picture: h('div', null, 'cards'), action: h(Button, { tone: 'chosen', children: 'New picture' }) });
  const host = doc.createElement('div');
  host.innerHTML = renderToString(tree);
  doc.body.append(host);
  assert.equal(host.querySelector('.pu-empty > [role=heading]')!.textContent, 'Nothing made yet');
  const wrong: unknown[] = [];
  const { error } = console;
  console.error = (...args: unknown[]) => wrong.push(args[0]);
  let root!: ReturnType<typeof hydrateRoot>;
  await act(async () => void (root = hydrateRoot(host, tree, { onRecoverableError: (e) => wrong.push(e) })));
  console.error = error;
  assert.equal(wrong.length, 0, String(wrong[0] ?? ''));
  act(() => root.unmount());
  host.remove();
});
