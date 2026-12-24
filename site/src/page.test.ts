// The first page, over the small DOM the components' tests use: written on the server, taken over in the browser with
// no mismatch, and the promise it makes kept: one drag of Place is many inputs and one commit, one step to undo.
import { dom, drawAt, frame, key, pointer } from '../../src/react/dom.test-helper.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { act, createElement } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { App } from './app.ts';

const figures = (host: HTMLElement) => [...host.querySelectorAll('.site-figure__n')].map((n) => Number(n.textContent));

test('the page hydrates its server markup with no mismatch, and a drag of Place is many inputs, one commit, one undo step', async () => {
  const host = dom.document.createElement('div');
  host.innerHTML = renderToString(createElement(App));
  dom.document.body.append(host);
  const before = host.innerHTML;
  const errors: unknown[] = [];
  // React 19 neither patches nor throws for an attribute that differs: it keeps the server's and, in development,
  // says so through console.error. So what it says is heard too.
  const said: string[] = [];
  const error = console.error;
  console.error = (...parts: unknown[]) => void said.push(parts.map(String).join(' ').slice(0, 300));
  let root: ReturnType<typeof hydrateRoot> | null = null;
  try {
    await act(async () => {
      root = hydrateRoot(host, createElement(App), { onRecoverableError: (error) => void errors.push(error) });
    });
  } finally {
    console.error = error;
  }
  assert.deepEqual(errors.map(String), [], 'hydrated with no mismatch');
  assert.deepEqual(said, [], 'and React said nothing of an attribute that differs');
  // React 19 only logs a mismatch of an attribute, so the markup itself is compared: the same before and after. A
  // fill's style is written again after hydration with the same values; only its spelling may differ.
  const plain = (html: string) => html.replace(/style="([^"]*)"/g, (_, css: string) => `style="${css.replace(/\s|;$/g, '')}"`);
  assert.equal(plain(host.innerHTML), plain(before), 'the markup after hydration is the server’s');
  assert.deepEqual(figures(host), [0, 0, 0]);
  assert.equal(host.querySelectorAll('.site-diamonds button').length, 0, 'the legend draws marks, not buttons');
  assert.equal(host.querySelectorAll('.site-diamonds .site-mark[aria-hidden="true"] svg').length, 3);

  const place = [...host.querySelectorAll('.pu-value-row')].find((r) => r.textContent?.startsWith('Place'))!;
  const well = place.querySelector('.pu-value__well') as HTMLElement;
  drawAt(well, 1, 200, 24);
  await act(async () => pointer(well, 'pointerdown', 10));
  for (const x of [20, 40, 60, 80]) {
    await act(async () => {
      pointer(well, 'pointermove', x);
      await frame();
    });
  }
  await act(async () => pointer(well, 'pointerup', 80));
  const [inputs, commits, steps] = figures(host);
  assert.ok(inputs! >= 3, `inputs ${inputs}`);
  assert.equal(commits, 1);
  assert.equal(steps, 1);
  assert.equal(place.querySelector('.pu-keyframe')?.getAttribute('data-state'), 'here', 'a key was added at this moment');

  const undo = [...host.querySelectorAll('button')].find((b) => b.textContent === 'Undo Place') as HTMLButtonElement;
  await act(async () => undo.click());
  assert.deepEqual(figures(host).slice(1), [1, 0]);
  assert.equal(place.querySelector('.pu-keyframe')?.getAttribute('data-state'), 'some');
  await act(async () => key(dom.document.body, 'keydown', 'z', { metaKey: true, shiftKey: true }));
  assert.equal(figures(host)[2], 1, '⇧ ⌘ Z redoes it');
  act(() => root!.unmount());
  host.remove();
});

test('the page keeps the holding page’s noindex, loads nothing from elsewhere and runs no inline script', () => {
  const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  assert.match(html, /<meta name="robots" content="noindex" \/>/);
  assert.doesNotMatch(html, /https?:\/\//);
  assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)[^>]*>/, 'the server allows scripts from the site itself only');
  assert.doesNotMatch(html, /<img|<video|<picture/);
  assert.match(html, /<link rel="icon" href="\/favicon.svg" type="image\/svg\+xml" \/>/, 'an icon of its own, so the tab asks for no missing one');
  assert.match(html, /href="\/page.css"/, 'the build puts the hashed names in place of these');
  assert.match(html, /src="\/page.js"/);
});

test('the first page links to no page of a part until they are opened', () => {
  assert.doesNotMatch(renderToString(createElement(App)), /\/components|llms\.txt/);
});
