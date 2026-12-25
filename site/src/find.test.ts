// Finding on a page by what a person types, over the small DOM the components' tests use.
import { dom } from '../../src/react/dom.test-helper.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { findIn, matches } from './find.ts';
import { findParts } from './specs.ts';
import { WallPage, type Drawn } from './wall-page.ts';

/** The wall, where every part draws a section, a table and the mark of a thing found, as some do. */
const parts = await findParts();
const inside = '<a href="/elsewhere">a</a><section class="own"><table class="own"><tbody><tr data-find="zzz"><td>1</td></tr></tbody></table></section>';
const drawn = Object.fromEntries(parts.map(({ slug }): [string, Drawn] => [slug, { html: inside, with: { start: {}, taken: [] }, pack: 0 }]));

function wall() {
  dom.document.body.innerHTML = renderToString(createElement(WallPage, { parts, drawn, seen: {} }));
  const place = dom.document.querySelector<HTMLElement>('.doc-find')!;
  findIn(place);
  const input = place.querySelector('input')!;
  return {
    input,
    said: () => place.querySelector('[role=status]')!.textContent,
    type(words: string): void {
      input.value = words;
      input.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
    },
    tiles: () => [...dom.document.querySelectorAll<HTMLElement>('.wall-tile')].filter((one) => !one.hidden),
    jobs: () => [...dom.document.querySelectorAll<HTMLElement>('.wall-job')].filter((one) => !one.hidden),
  };
}

test('each word typed must be there, in any order and any case', () => {
  assert.ok(matches('CurveEditor, a graph', 'GRAPH curve'));
  assert.ok(!matches('CurveEditor, a graph', 'graph table'));
});

test('a search of the wall leaves the parts it finds whole, whatever they draw, and takes away the jobs with none', () => {
  const page = wall();
  const all = page.tiles().length;
  page.type('panel');
  const found = page.tiles();
  assert.ok(found.length > 0 && found.length < all);
  assert.equal(page.said(), `${found.length} ${found.length === 1 ? 'part' : 'parts'}`);
  assert.ok(page.jobs().length < 8);
  for (const one of dom.document.querySelectorAll<HTMLElement>('.own, .own [data-find]')) assert.equal(one.hidden, false);
  page.type('zzz');
  assert.deepEqual([page.tiles().length, page.jobs().length, page.said()], [0, 0, 'None']);
  page.type('');
  assert.deepEqual([page.tiles().length, page.said()], [all, '']);
  assert.ok(page.jobs().length > 1);
  dom.document.body.innerHTML = '';
});

test('↵ opens the page of the first part found, and no link that a part or its words hold', () => {
  const page = wall();
  const opened: string[] = [];
  const hear = (event: Event): void => {
    event.preventDefault();
    opened.push((event.target as Element).getAttribute('href') ?? '');
  };
  dom.document.body.addEventListener('click', hear);
  const enter = (): void => void page.input.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  enter();
  assert.deepEqual(opened, [], 'nothing is typed yet');
  page.type('LookEditor');
  enter();
  page.type('nothing of this name');
  enter();
  assert.deepEqual(opened, ['/components/look-editor']);
  dom.document.body.removeEventListener('click', hear);
  dom.document.body.innerHTML = '';
});
