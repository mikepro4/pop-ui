// Start: what its steps give to copy is the very file that is built in new projects, whole; and the panel on the page does
// what the page says of it.
import { dom, key } from '../../src/react/dom.test-helper.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement } from 'react';
import { hydrateRoot, type Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { openExample, readStart } from '../editor.mjs';
import { AUDIT, FIRST_FILE, FIRST_ID, inTwo, StartPage, UPGRADE } from './start-page.ts';

// The small DOM measures nothing.
globalThis.ResizeObserver ??= class {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
};
globalThis.matchMedia ??= dom.matchMedia.bind(dom);

const start = { ...await readStart(), install: 'npm install what-is-needed' };

test('five steps, each with one thing to copy: the second and the third together are the file, whole', () => {
  const page = dom.document.createElement('div');
  page.innerHTML = renderToString(createElement(StartPage, start));
  const [styles, rest] = inTwo(start.code);
  assert.deepEqual([...page.querySelectorAll('main [data-copy]')].map((one) => one.getAttribute('data-copy')), [start.install, styles, rest, AUDIT, UPGRADE]);
  assert.equal(`${styles}\n${rest}\n`, start.code);
  assert.deepEqual([...page.querySelectorAll('.start-step__n')].map((one) => one.textContent), ['1', '2', '3', '4', '5']);
  assert.throws(() => inTwo("import { useState } from 'react';\n"), /no longer begins with the stylesheet/);
});

test('its panel is taken over with no mismatch; a value stepped is one step of the history, and ⌘ Z takes it back', async () => {
  const host = dom.document.createElement('div');
  host.innerHTML = start.html;
  dom.document.body.append(host);
  dom.document.documentElement.setAttribute('data-os', 'mac');
  const said: string[] = [];
  const App = await openExample(FIRST_FILE);
  let root: Root;
  await act(async () => {
    root = hydrateRoot(host, createElement(App), { identifierPrefix: FIRST_ID, onRecoverableError: (error) => void said.push(String(error)) });
  });
  assert.deepEqual(said, []);
  const size = [...host.querySelectorAll('.pu-value-row')].find((row) => row.textContent?.startsWith('Size'))!.querySelector('[role=slider]')!;
  assert.equal(size.getAttribute('aria-valuenow'), '120');
  await act(async () => {
    key(size, 'keydown', 'ArrowUp');
    key(size, 'keyup', 'ArrowUp');
    await new Promise((done) => setTimeout(done, 700));
  });
  assert.equal(size.getAttribute('aria-valuenow'), '121');
  await act(async () => key(size, 'keydown', 'z', { metaKey: true }));
  assert.equal(size.getAttribute('aria-valuenow'), '120');
  act(() => root.unmount());
  host.remove();
  dom.document.documentElement.removeAttribute('data-os');
});
