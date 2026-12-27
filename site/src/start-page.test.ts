// Start: what its steps give to copy is what a new project is built with, the file of the panel whole; what the audit is said to
// say is what it prints; and the panel on the page does what the page says of it.
import { dom, key } from '../../src/react/dom.test-helper.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { act, createElement } from 'react';
import { hydrateRoot, type Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { openExample, readStart } from '../editor.mjs';
import { join, type Met } from '../../src/audit/join.ts';
import { print } from '../../src/audit/print.ts';
import { RULES } from '../../src/audit/rules/rule.ts';
import { VIEWS } from '../../src/audit/views.ts';
import { BRING } from './agents.ts';
import { AUDIT, FIRST_FILE, FIRST_ID, NEW, RESET, RUN, SAID, StartPage, UPGRADE } from './start-page.ts';

// The small DOM measures nothing.
globalThis.ResizeObserver ??= class {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
};
globalThis.matchMedia ??= dom.matchMedia.bind(dom);

const start = { ...await readStart(), install: 'npm install what-is-needed' };

test('three steps, each with one thing to copy: the line for whatever installs, the file whole, which brings the styles itself, and what runs it', () => {
  const page = dom.document.createElement('div');
  page.innerHTML = renderToString(createElement(StartPage, start));
  const copied = (within: string): (string | null)[] => [...page.querySelectorAll(`${within} [data-copy]`)].map((one) => one.getAttribute('data-copy'));
  const by = (command: string): string => `${command} add @mikepro4/pop-ui@what-is-needed`;
  assert.deepEqual(copied('[aria-labelledby=install]'), [NEW, start.install, by('pnpm'), by('yarn'), by('bun')]);
  assert.deepEqual(copied('[aria-labelledby=panel]'), [start.code.trimEnd()]);
  assert.deepEqual(copied('[aria-labelledby=run]'), [RUN]);
  assert.deepEqual([...copied('[aria-labelledby=styles]'), ...copied('[aria-labelledby=audit]'), ...copied('[aria-labelledby=upgrade]')], [RESET, AUDIT, UPGRADE]);
  assert.deepEqual(start.code.split('\n').slice(0, 2), ["'use client';", BRING]);
  assert.deepEqual([...page.querySelectorAll('.start-step__n')].map((one) => one.textContent), ['1', '2', '3']);
  // A line drawn in pieces, so that it goes on under itself where it may, is the line still.
  assert.equal(page.querySelector('.doc-installs code')!.textContent, start.install);
  // Of the programs that install one is chosen, and the style that leaves its line alone knows each by its name (pages.css).
  const names = [...page.querySelectorAll<HTMLInputElement>('.doc-installs input')].map((one) => one.value);
  assert.deepEqual([names, page.querySelectorAll('.doc-installs input[checked]').length], [['npm', 'pnpm', 'Yarn', 'Bun'], 1]);
  const sheet = readFileSync(new URL('./pages.css', import.meta.url), 'utf8');
  for (const name of names) assert.ok(sheet.includes(`.doc-installs:has([value="${name}"]:checked) > [data-with]:not([data-with="${name}"])`), name);
  // What the audit says is broken into its lines as the terminal has it.
  assert.deepEqual([...page.querySelectorAll('.start-said span')].map((one) => one.textContent), SAID.replace('contrast', '').split('\n').map((one) => one.trim()));
});

test('what the audit is said to say of a faint word is what it prints', () => {
  const faint: Met = { rule: 'contrast', kind: 'a', at: { selector: '.price', words: 'Twelve a month' }, says: '2.41 to 1 (#a3a7b0 on #ffffff)', needs: '4.5 at 14 px', todo: 'a darker colour, or a lighter ground', off: 1, page: 'http://localhost:5173', view: VIEWS[0]!, looked: VIEWS };
  const pages = [{ address: faint.page, led: faint.page, status: 200, controls: 2, texts: 7, notes: [] }];
  const text = print({ pages, views: VIEWS, rules: RULES, kinds: join([faint]), isWhole: true, seconds: 6 }, { all: false, paper: { colour: false, columns: 100 } });
  assert.ok(text.replaceAll('\n  ', '\n').includes(`\n${SAID}\n`), text);
});

test('its panel is taken over with no mismatch; a value stepped is one step of the history, and ⌘ Z or a press takes it back', async () => {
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
  const undo = host.querySelector<HTMLButtonElement>('[aria-label^=Undo]')!;
  assert.equal(undo.disabled, false);
  await act(async () => key(size, 'keydown', 'z', { metaKey: true }));
  assert.equal(size.getAttribute('aria-valuenow'), '120');
  assert.equal(undo.disabled, true, 'nothing is left to undo');
  await act(async () => {
    key(size, 'keydown', 'ArrowUp');
    key(size, 'keyup', 'ArrowUp');
    await new Promise((done) => setTimeout(done, 700));
  });
  await act(async () => undo.click());
  assert.equal(size.getAttribute('aria-valuenow'), '120');
  act(() => root.unmount());
  host.remove();
  dom.document.documentElement.removeAttribute('data-os');
});
