// Plate and Label: a tag, a button or a link by what they are given; what is off, and what is busy.
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement as h } from 'react';
import { cleanup, mount, press } from './render.test-helper.ts';
import { PLAIN_LOOKS } from '../looks/plain-looks.ts';
import { iconByName } from './icon-by-name.ts';
import { Label } from './label.ts';
import { Plate } from './plate.ts';

afterEach(cleanup);
const plain = (id: string) => PLAIN_LOOKS.find((one) => one.id === id)!.look;
const label = () => document.querySelector('.pu-label') as HTMLElement;
const box = () => [label().tagName, label().getAttribute('role'), label().getAttribute('tabindex'), label().getAttribute('aria-disabled')];

test('a dot and an icon stand as far from the words as the look says, and touch them only where it says 0', () => {
  for (const name of ['dot', 'plus']) {
    for (const gap of [0.45, 0]) {
      const at = mount(h(Label, { look: { ...plain('status'), icon: { ...plain('status').icon!, name, gap } }, iconFor: iconByName, children: 'Start' }));
      assert.equal(label().style.getPropertyValue('--pu-label-gap'), `${gap}em`);
      at.unmount();
    }
  }
});

test('words alone are a span nobody can press; with onClick a button; with href a link', () => {
  const tag = mount(h(Label, { look: plain('status'), children: 'New' }));
  assert.deepEqual([...box(), label().textContent], ['SPAN', null, null, null, 'New']);
  assert.ok(label().querySelector('.pu-label__word > .pu-label__dot[aria-hidden]'));
  assert.ok(!label().querySelector('.pu-label__target'));
  tag.unmount();
  let pressed = 0;
  const button = mount(h(Label, { look: plain('ink'), iconFor: iconByName, onClick: () => (pressed += 1), children: 'Try it' }));
  press(label());
  assert.deepEqual([label().tagName, label().getAttribute('type'), pressed], ['BUTTON', 'button', 1]);
  assert.equal(label().querySelector('.pu-label__icon svg')?.getAttribute('data-pu-icon'), 'arrow-right');
  button.unmount();
  mount(h(Label, { look: plain('paper'), href: '/changelog', children: 'Read on' }));
  assert.deepEqual([label().tagName, label().getAttribute('href')], ['A', '/changelog']);
});

test('off: a button is disabled, one with a reason can be reached and says it, a link has no address; busy keeps its words and takes no press', () => {
  let pressed = 0;
  const onClick = () => (pressed += 1);
  const one = mount(h(Label, { look: plain('ink'), iconFor: iconByName, onClick, disabled: true, children: 'Try it' }));
  assert.ok((label() as HTMLButtonElement).disabled);
  one.unmount();
  const two = mount(h(Label, { look: plain('ink'), iconFor: iconByName, onClick, disabled: 'Nothing to send yet', children: 'Try it' }));
  press(label());
  assert.ok(!(label() as HTMLButtonElement).disabled);
  assert.equal(document.getElementById(label().getAttribute('aria-describedby')!)?.textContent, 'Nothing to send yet');
  two.unmount();
  const three = mount(h(Label, { look: plain('ink'), iconFor: iconByName, href: '/x', disabled: 'Signed out', children: 'Open' }));
  assert.deepEqual([...box(), label().getAttribute('href')], ['A', 'link', '0', 'true', null]);
  three.unmount();
  mount(h(Label, { look: plain('ink'), iconFor: iconByName, onClick, loading: true, children: 'Try it' }));
  press(label());
  assert.equal(label().getAttribute('aria-busy'), 'true');
  assert.match(label().textContent!, /^Try it/);
  assert.equal(pressed, 0);
});

test('a plate is any element, painted: its own role, classes and style kept', () => {
  mount(h(Plate, { look: plain('round'), className: 'mine', style: { display: 'block' }, render: h('section', { id: 'price' }) }, 'Pro'));
  const plate = document.getElementById('price')!;
  assert.deepEqual([plate.tagName, plate.className, plate.dataset.shape, plate.style.display], ['SECTION', 'pu-plate mine', 'circle', 'block']);
  assert.equal(plate.style.getPropertyValue('--pu-plate-ink'), '#ffffff');
});

test('a look with its states: drawn as at rest, each state in its style, and an icon of the words’ colour going with them', () => {
  const look = { rest: plain('ink'), hover: { ink: '#ffe9a8' } };
  mount(h(Label, { look, iconFor: iconByName, onClick: () => {}, children: 'Try it' }));
  const of = (name: string): string => label().style.getPropertyValue(name);
  assert.match(of('--pu-plate-ink'), /^var\(--pu-plate-at-rest, #ffffff\) var\(--pu-plate-at-hover, #ffe9a8\)/);
  assert.equal(of('--pu-label-icon-ink'), 'var(--pu-plate-ink)');
  assert.ok(label().querySelector('.pu-label__icon svg'));
  cleanup();
  mount(h(Plate, { look, render: h('section', { id: 'price' }) }, 'Pro'));
  assert.match(document.getElementById('price')!.style.getPropertyValue('--pu-plate-ink'), /at-hover/);
});

test('iconByName gives nothing for a name there is no icon of', () => {
  for (const name of ['__proto__', 'constructor', 'no-such-icon']) assert.equal(iconByName(name), null);
});
