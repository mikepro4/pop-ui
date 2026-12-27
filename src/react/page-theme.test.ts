// A page that does not say its theme: what the parts see of it, and what a page says is never gone over.
import { dom } from './dom.test-helper.ts';
import { cleanup, mount } from './render.test-helper.ts';
import { afterEach, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement as h } from 'react';
import { Badge } from './badge.ts';
import { Button } from './button.ts';
import { scopeAt } from './float.ts';
import { isLight } from './page-theme.ts';

const root = dom.document.documentElement;
const seen = () => root.getAttribute('data-pu-theme');
const frame = () => new Promise((done) => setTimeout(done, 40));
const LIGHT = 'rgb(237, 237, 237)';
const DARK = 'rgb(23, 23, 23)';

let system = false;
const told = new Set<() => void>();
const media = dom.matchMedia;
beforeEach(() => {
  system = false;
  dom.matchMedia = ((asked: string) => ({ matches: asked.includes('dark') && system, addEventListener: (_: string, tell: () => void) => told.add(tell), removeEventListener: (_: string, tell: () => void) => told.delete(tell) })) as unknown as typeof media;
});
afterEach(() => {
  cleanup();
  for (const element of [root, dom.document.body]) for (const name of ['data-theme', 'data-pu-theme', 'class', 'style']) element.removeAttribute(name);
  dom.matchMedia = media;
});

test('a colour is light or dark in every way a browser writes it', () => {
  for (const light of ['rgb(255, 255, 255)', 'rgba(255, 255, 255, 0.87)', 'rgb(136, 136, 136)', 'oklch(0.985 0 none)', 'oklab(0.9 0.01 0.02 / 0.8)', 'lab(98.2 0 0)', 'lch(90% 3 200)', 'color(srgb 0.9 0.9 0.9)', 'color(display-p3 1 1 1 / 0.9)']) assert.ok(isLight(light), light);
  for (const dark of ['rgb(0, 0, 0)', 'rgba(0, 0, 0, 0.87)', 'rgb(119, 119, 119)', 'oklch(0.145 0 0)', 'oklab(0.4 0 0)', 'lab(12 0 0)', 'color(srgb 0.1 0.1 0.1)', 'color(display-p3 0 0 0)', '', 'canvastext']) assert.ok(!isLight(dark), dark);
});

test('light words round a part make it a dark page, dark ones a light one, and it hears the page change', async () => {
  dom.document.body.style.color = LIGHT;
  mount(h(Button, { children: 'Save' }));
  assert.equal(seen(), 'dark');
  dom.document.body.style.color = DARK;
  await frame();
  assert.equal(seen(), null);
  dom.document.body.style.color = LIGHT;
  await frame();
  assert.equal(seen(), 'dark');
});

test('it is where the first part stands that counts, not the page behind it', () => {
  mount(h('main', { style: { color: LIGHT } }, h(Button, { children: 'Save' })));
  assert.equal(seen(), 'dark');
});

test('what a page says is not looked at: an attribute, or the class of Tailwind and shadcn', async () => {
  dom.document.body.style.color = LIGHT;
  root.setAttribute('data-theme', 'light');
  mount(h(Button, { children: 'Save' }));
  assert.equal(seen(), null);
  root.removeAttribute('data-theme');
  await frame();
  assert.equal(seen(), 'dark');
  root.className = 'dark';
  await frame();
  assert.equal(seen(), null);
});

test('by its color-scheme before its words, and by the system where it takes both', async () => {
  root.style.setProperty('color-scheme', 'light dark');
  mount(h(Button, { children: 'Save' }));
  assert.equal(seen(), null);
  system = true;
  told.forEach((tell) => tell());
  await frame();
  assert.equal(seen(), 'dark');
  root.style.setProperty('color-scheme', 'light');
  dom.document.body.style.color = LIGHT;
  await frame();
  assert.equal(seen(), null);
});

test('the system is asked once however many parts there are, by nobody where the page says its theme or once the last has gone', async () => {
  const page = mount(h('div', null, h(Button, { children: 'Save' }), h(Badge, { children: 'New' })));
  assert.equal(told.size, 1);
  page.render(h('div', null, h(Badge, { children: 'New' })));
  assert.equal(told.size, 1);
  root.setAttribute('data-theme', 'light');
  await frame();
  assert.equal(told.size, 0);
  root.removeAttribute('data-theme');
  await frame();
  assert.equal(told.size, 1);
  page.unmount();
  assert.equal(told.size, 0);
  dom.document.body.style.color = LIGHT;
  await frame();
  assert.equal(seen(), null);
});

test('what floats takes the theme of its region, said by the class alone too; one on the root reaches it by itself', () => {
  root.className = 'dark';
  mount(h('section', { className: 'dark' }, h('i', { id: 'in' }), h('p', { 'data-theme': 'light' }, h('i', { id: 'light' }))));
  mount(h('i', { id: 'out' }));
  const at = (id: string) => scopeAt(dom.document.getElementById(id))['data-theme'];
  assert.deepEqual(['in', 'light', 'out'].map(at), ['dark', 'light', undefined]);
});
