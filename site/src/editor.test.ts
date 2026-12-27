// The editor in one file as the site has it: drawn on its page, taken over in the browser with no mismatch, its presses kept in
// one history; and what is given to take is the file itself, on the page, as text and in the registry.
import { dom, key } from '../../src/react/dom.test-helper.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement } from 'react';
import { hydrateRoot, type Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { openEditor, readEditor } from '../editor.mjs';
import { AlonePage, EDITOR_ID, EditorPage, editorTwin, elementOf } from './editor-page.ts';
import { owned } from './registry.ts';
import { findParts } from './specs.ts';

// The small DOM measures nothing.
globalThis.ResizeObserver ??= class {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
};
globalThis.matchMedia ??= dom.matchMedia.bind(dom);

const parts = await findParts();
const editor = { ...await readEditor(parts), install: 'npm install what-is-needed' };

/** It in a page, as the site leaves it there and wakes it; what React says of it is kept. */
async function woken() {
  const host = dom.document.createElement('div');
  host.innerHTML = editor.html;
  dom.document.body.append(host);
  const said: string[] = [];
  const error = console.error;
  console.error = (...words: unknown[]) => void said.push(words.map(String).join(' ').slice(0, 300));
  let root: Root;
  try {
    const Editor = await openEditor();
    await act(async () => {
      root = hydrateRoot(host, createElement(Editor), { identifierPrefix: EDITOR_ID, onRecoverableError: (error) => void said.push(String(error)) });
    });
  } finally {
    console.error = error;
  }
  const named = (name: RegExp): HTMLButtonElement => [...host.querySelectorAll('button')].find((one) => name.test(one.getAttribute('aria-label') ?? one.textContent ?? ''))!;
  return { host, said, named, press: (one: HTMLElement) => act(async () => one.click()), done: () => (act(() => root.unmount()), host.remove()) };
}

test('the page holds it as it stands, and the browser takes it over with no mismatch', async () => {
  const one = await woken();
  assert.deepEqual(one.said, []);
  assert.equal(one.host.querySelectorAll('.pu-layerrow').length, 4);
  assert.ok(one.host.querySelector('.pu-timeline'));
  one.done();
});

test('a value stepped between its keys gets a key there, in one step of the history, and undo takes both back', async () => {
  const one = await woken();
  const row = [...one.host.querySelectorAll<HTMLElement>('.pu-value-row')].find((row) => row.textContent?.startsWith('Opacity'))!;
  const reads = (): (string | null)[] => [row.querySelector('[role=slider]')!.getAttribute('aria-valuenow'), row.querySelector('.pu-keyframe')!.getAttribute('data-state')];
  const was = reads();
  assert.equal(was[0], '100');
  await act(async () => {
    const slider = row.querySelector('[role=slider]')!;
    key(slider, 'keydown', 'ArrowDown');
    key(slider, 'keyup', 'ArrowDown');
    await new Promise((done) => setTimeout(done, 700));
  });
  assert.equal(reads()[0], '99');
  assert.notEqual(reads()[1], was[1], 'the diamond is filled');
  await one.press(one.named(/^Undo/));
  assert.deepEqual(reads(), was);
  assert.equal(one.named(/^Undo/).disabled, true, 'there was one step');
  one.done();
});

test('the motion is copied as CSS that says what the editor holds', async () => {
  const one = await woken();
  let copied = '';
  Object.defineProperty(dom.navigator, 'clipboard', { configurable: true, value: { writeText: async (text: string) => void (copied = text) } });
  await one.press(one.named(/^Copy CSS$/));
  for (const layer of ['words', 'glitter', 'sea', 'moon']) assert.match(copied, new RegExp(`^\\.${layer} \\{ .*--x: 640px;`, 'm'), layer);
  // Its keys as a page plays them: the share of the whole, the value, and how the next is come to.
  assert.match(copied, /@keyframes moon-y \{\n {2}0% \{ --y: 640px; animation-timing-function: cubic-bezier\(0\.16, 1, 0\.3, 1\); \}\n {2}50% \{ --y: 412px; \}\n\}/);
  assert.match(copied, /@keyframes words-y \{\n {2}0%, 22\.5% \{ --y: 220px;/);
  assert.doesNotMatch(copied, /undefined|NaN/);
  one.done();
});

test('what is given to take is the file, whole: on the page, as text, and in the registry', () => {
  const page = renderToString(createElement(EditorPage, editor));
  const told = dom.document.createElement('div');
  told.innerHTML = page;
  const copies = [...told.querySelectorAll('[data-copy]')].map((one) => one.getAttribute('data-copy'));
  assert.ok(copies.includes(editor.code.trimEnd()));
  assert.equal(told.querySelectorAll('h1').length, 2, 'the page’s, and the bar’s of the editor in its window');
  assert.ok(editorTwin(editor).includes(editor.code.trimEnd()));
  assert.equal(owned(editor.code), editor.code);
  for (const { slug } of editor.parts) assert.ok(parts.some((one) => one.slug === slug), slug);
  assert.ok(editor.parts.length > 15, `it is made of ${editor.parts.length} parts`);
  assert.match(renderToString(createElement(AlonePage, { html: editor.html })), /class="pu-shell/);
});

test('an element is cut from what was drawn with all that is in it', () => {
  assert.equal(elementOf('<p>a</p><div class="one"><div>b</div><div class="two">c</div></div><div>d</div>', 'one'), '<div class="one"><div>b</div><div class="two">c</div></div>');
  assert.throws(() => elementOf('<p>a</p>', 'one'), /nothing drawn has the class one/);
});
