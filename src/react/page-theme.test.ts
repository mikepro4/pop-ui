// A page that does not say its theme: what the parts see of it, and what a page says is never gone over.
import { dom } from './dom.test-helper.ts';
import { cleanup, mount } from './render.test-helper.ts';
import { afterEach, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement as h, type ReactNode } from 'react';
import { Badge } from './badge.ts';
import { Button } from './button.ts';
import { EmptyState } from './empty-state.ts';
import { followScope, scopeAt } from './float.ts';
import { Menu } from './menu.ts';
import { isLight } from './page-theme.ts';
import { ProgressRing } from './progress-ring.ts';
import { Tooltip } from './tooltip.ts';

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

test('a region that says its theme says nothing of the page, nor does a button or a link of the page’s own', () => {
  const save = () => h(Button, { children: 'Save' });
  const pages: [string | null, ReactNode[]][] = [
    [null, [h('header', { 'data-theme': 'dark', style: { color: LIGHT } }, save()), h('main', { style: { color: DARK } }, save())]],
    [null, [h('header', { className: 'bar dark', style: { color: LIGHT } }, save()), h('main', { style: { color: DARK } }, save())]],
    ['dark', [h('header', { 'data-theme': 'light', style: { color: DARK } }, save()), h('main', { style: { color: LIGHT } }, save())]],
    [null, [h('button', { style: { color: LIGHT } }, 'Inbox ', h(Badge, { count: 3 })), h('main', { style: { color: DARK } }, save())]],
    [null, [h('a', { href: '#new', style: { color: LIGHT } }, h(Badge, { children: 'New' }))]],
    // Only a region: what is left is the page behind it.
    [null, [h('header', { 'data-theme': 'dark', style: { color: LIGHT } }, save())]],
    // A theme by a name the styles do not know is one of the page's own, and looked at.
    ['dark', [h('main', { 'data-theme': 'night', style: { color: LIGHT } }, save())]],
    // An icon, or words in one of the type roles, is drawn in the page's colours and is no part.
    ['dark', [h('i', { style: { color: DARK } }, h('svg', { className: 'pu-icon' })), h('main', { className: 'pu-type-wraps', style: { color: LIGHT } }, save())]],
  ];
  pages.forEach(([theme, page], i) => {
    mount(h('div', null, ...page));
    assert.equal(seen(), theme, `page ${i}`);
    cleanup();
    root.removeAttribute('data-pu-theme');
  });
});

test('what a page says is not looked at: an attribute, or the classes of Tailwind and shadcn', async () => {
  dom.document.body.style.color = LIGHT;
  root.setAttribute('data-theme', 'light');
  mount(h(Button, { children: 'Save' }));
  assert.equal(seen(), null);
  root.removeAttribute('data-theme');
  await frame();
  assert.equal(seen(), 'dark');
  for (const said of ['dark', 'light']) {
    root.className = said;
    await frame();
    assert.equal(seen(), null, said);
    root.className = '';
    await frame();
    assert.equal(seen(), 'dark');
  }
});

test('a middle grey is written on white as on near-black: the ground under it tells, and a veil over that is none', () => {
  const theme = (words: string, ground: string) => {
    mount(h('main', { style: { color: words, backgroundColor: ground } }, h('div', { style: { backgroundColor: 'rgba(127, 127, 127, 0.1)' } }, h(Button, { children: 'Save' }))));
    const said = seen();
    cleanup();
    root.removeAttribute('data-pu-theme');
    return said;
  };
  for (const grey of ['rgb(156, 163, 175)', 'rgb(107, 114, 128)', 'oklch(0.7 0 0)', 'oklch(0.55 0.02 260)']) {
    assert.equal(theme(grey, 'rgb(255, 255, 255)'), null, `${grey} on white`);
    assert.equal(theme(grey, 'rgb(10, 10, 10)'), 'dark', `${grey} on near-black`);
  }
  // Nearly white or nearly black words need no ground to be known by.
  assert.deepEqual([theme(LIGHT, 'rgb(255, 255, 255)'), theme(DARK, 'rgb(10, 10, 10)')], ['dark', null]);
});

test('words that are changing their colour are looked at once they have, and until then the page stays as it was', async () => {
  const { body } = dom.document;
  const turn = (to: string, property = 'color') => {
    let end = { done: () => {}, off: () => {} };
    const finished = new Promise<void>((done, off) => (end = { done, off }));
    body.style.color = to;
    body.getAnimations = () => [{ transitionProperty: 'background-color', finished }, { transitionProperty: property, finished }] as unknown as Animation[];
    return end;
  };
  try {
    mount(h('main', null, h(Button, { children: 'Save' })));
    assert.equal(seen(), null);
    // Half-way it is light already.
    const first = turn(LIGHT);
    await frame();
    assert.equal(seen(), null);
    body.getAnimations = () => [];
    first.done();
    await frame();
    assert.equal(seen(), 'dark');
    // One that is broken off is no other, nor is one of a property that the words are written with.
    const second = turn(DARK, '--ink');
    await frame();
    assert.equal(seen(), 'dark');
    body.getAnimations = () => [];
    second.off();
    await frame();
    assert.equal(seen(), null);
  } finally {
    delete (body as { getAnimations?: unknown }).getAnimations;
  }
});

test('it hears anything it stands in change, and another part come to be the first, or go', async () => {
  const at = (page: Record<string, unknown>, ...more: ReactNode[]) => h('div', null, ...more, h('section', page, h('p', null, h(Button, { children: 'Save' }))));
  const page = mount(at({ style: { color: DARK } }));
  assert.equal(seen(), null);
  page.render(at({ style: { color: LIGHT } }));
  await frame();
  assert.equal(seen(), 'dark');
  page.render(at({ style: { color: LIGHT } }, h('nav', { key: 'nav', style: { color: DARK } }, h(Badge, { children: 'New' }))));
  await frame();
  assert.equal(seen(), null);
  page.render(at({ style: { color: LIGHT } }));
  await frame();
  assert.equal(seen(), 'dark');
});

/** Our ink as the styles have it, white by the mark alone, for words with `data-ink`. What it gives puts the page's own styles back. */
function inOurInk(): () => void {
  const own = dom.getComputedStyle;
  dom.getComputedStyle = ((el: HTMLElement) => {
    const ink = seen() ? [255, 255, 255] : [14, 15, 17];
    if (el === root) return { color: 'rgb(0, 0, 0)', getPropertyValue: () => ` ${ink.join(' ')}` };
    return el.dataset.ink ? { color: el.dataset.ink === '1' ? `rgb(${ink.join(', ')})` : `rgba(${ink.join(', ')}, 0.62)` } : own.call(dom, el as never);
  }) as unknown as typeof own;
  return () => void (dom.getComputedStyle = own);
}

test('words in our own ink say nothing of the page: what is round them does, and with nothing there it is light, whatever it was before', async () => {
  const putBack = inOurInk();
  const ours = (key: string) => h('main', { key, 'data-ink': 1 }, h('p', { 'data-ink': 2 }, h(Button, { children: 'Save' })));
  try {
    const page = mount(h('div', { style: { color: LIGHT } }, ours('a')));
    assert.equal(seen(), 'dark');
    // Marked, they are white: whose they are is known by then.
    page.render(h('div', { style: { color: DARK } }, ours('a')));
    await frame();
    assert.equal(seen(), null);
    page.render(h('div', { style: { color: LIGHT } }, h('main', { key: 'theirs' }, h(Button, { children: 'Save' }))));
    await frame();
    assert.equal(seen(), 'dark');
    page.render(h('div', { 'data-ink': 1 }, ours('b')));
    await frame();
    assert.equal(seen(), null);
  } finally {
    putBack();
  }
});

test('on a dark page the mark never goes as another part comes to be the first, whether its words are the page’s or ours', async () => {
  const putBack = inOurInk();
  const { removeAttribute } = root;
  let taken = 0;
  root.removeAttribute = (name: string) => {
    if (name === 'data-pu-theme') taken += 1;
    removeAttribute.call(root, name);
  };
  const list = (rows: string, ink?: 1) => h('div', { style: { color: LIGHT } }, [...rows].map((row) => h('p', { key: row, 'data-ink': ink }, h(Button, { children: row }))));
  try {
    for (const ink of [undefined, 1] as const) {
      const page = mount(list('abcd', ink));
      assert.equal(seen(), 'dark');
      taken = 0;
      for (const rows of ['bcd', 'cd', 'acd', 'd']) {
        page.render(list(rows, ink));
        await frame();
        assert.deepEqual([seen(), taken], ['dark', 0], `${rows}, in ${ink ? 'our ink' : 'the page’s own'}`);
      }
      cleanup();
      removeAttribute.call(root, 'data-pu-theme');
    }
  } finally {
    delete (root as { removeAttribute?: unknown }).removeAttribute;
    putBack();
  }
});

test('a part that has no words of its own looks too: an empty place, a ring, a tooltip and a menu on a control of the page’s', () => {
  dom.document.body.style.color = LIGHT;
  const theirs = h('button', { type: 'button' }, 'More');
  for (const part of [h(EmptyState, { title: 'No keys yet' }), h(ProgressRing, { value: 0.4 }), h(Tooltip, { label: 'More', children: theirs }), h(Menu, { items: [{ id: 'a', label: 'Copy' }], trigger: theirs })]) {
    mount(part);
    assert.equal(seen(), 'dark', String((part.type as { name: string }).name));
    cleanup();
    root.removeAttribute('data-pu-theme');
  }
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

test('what is open turns with its region, said by the class alone too', async () => {
  mount(h('section', { id: 'region' }, h('i', { id: 'from' })));
  const layer = dom.document.createElement('div');
  const stop = followScope(() => dom.document.getElementById('from'), layer);
  const turned = [];
  for (const said of ['dark', 'wide', 'wide dark']) {
    dom.document.getElementById('region')!.className = said;
    await frame();
    turned.push(layer.getAttribute('data-theme'));
  }
  stop();
  assert.deepEqual(turned, ['dark', null, 'dark']);
});
