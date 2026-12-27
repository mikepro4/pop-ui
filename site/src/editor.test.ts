// The editor in one file as the site has it: drawn on its page, taken over in the browser with no mismatch, its presses kept in
// one history; and what is given to take is the file itself, on the page, as text and in the registry.
import { dom, key } from '../../src/react/dom.test-helper.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement } from 'react';
import { hydrateRoot, type Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { openEditor, readEditor, readStill } from '../editor.mjs';
import { AlonePage, EDITOR_ID, EditorPage, editorTwin, Still } from './editor-page.ts';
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
  // Without what its rows read until it wakes: that is written on them for the page alone (live.mjs).
  host.innerHTML = editor.html.replace(/--still-value:'[^']*';/g, '');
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

test('what its rows read stands on the page before it wakes as after', async () => {
  const before = [...editor.html.matchAll(/data-pu-name="([^"]*)"[^>]*? style="--still-value:'([^']*)';/g)].map(([, row, reads]) => [row, reads]);
  const one = await woken();
  const after = [...one.host.querySelectorAll('[data-pu-name]')].map((row) => [row.getAttribute('data-pu-name'), row.querySelector('.pu-timeline__value')?.textContent]).filter(([, reads]) => reads);
  assert.deepEqual(before, after);
  assert.equal(after.length, 4);
  one.done();
});

test('a value stepped between its keys gets a key there, in one step of the history, and undo takes both back', async () => {
  const one = await woken();
  const row = [...one.host.querySelectorAll<HTMLElement>('.pu-value-row')].find((row) => row.textContent?.startsWith('Opacity'))!;
  const reads = (): (string | null)[] => [row.querySelector('[role=spinbutton]')!.getAttribute('aria-valuenow'), row.querySelector('.pu-keyframe')!.getAttribute('data-state')];
  const was = reads();
  assert.equal(was[0], '100');
  await act(async () => {
    const field = row.querySelector<HTMLElement>('[role=spinbutton]')!;
    field.focus();
    key(field, 'keydown', 'ArrowDown');
    key(field, 'keyup', 'ArrowDown');
    key(field, 'keydown', 'Enter');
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
  assert.match(copied, /@keyframes moon-y \{\n {2}0% \{ --y: 640px; animation-timing-function: cubic-bezier\(0\.16, 1, 0\.3, 1\); \}\n {2}45% \{ --y: 412px; [^}]*\}\n {2}77\.5% \{ --y: 412px; [^}]*\}\n {2}100% \{ --y: 640px; \}\n\}/);
  assert.match(copied, /@keyframes words-y \{\n {2}0%, 12\.5% \{ --y: 210px;/);
  // A value with no word for the end would go back to nothing there.
  const moves = copied.split('@keyframes ').slice(1).filter((one) => !/^\w+-seen/.test(one));
  assert.equal(moves.length, 6);
  for (const one of moves) assert.match(one, /100% \{[^}]*\}\n\}/, one);
  // And the words come when they come in the editor.
  assert.match(copied, /^\.words \{.*, words-seen 4s step-end infinite both; \}/m);
  assert.match(copied, /@keyframes words-seen \{\n {2}0% \{ visibility: hidden; \}\n {2}12\.5% \{ visibility: visible; \}\n\}/);
  assert.doesNotMatch(copied, /moon-seen/);
  assert.doesNotMatch(copied, /undefined|NaN/);
  one.done();
});

test('every copy has a name of its own, however many steps there were before it', async () => {
  const one = await woken();
  const rows = (): (string | null)[] => [...one.host.querySelectorAll('.pu-layerrow')].map((row) => row.getAttribute('data-id'));
  const twice = async (): Promise<void> => {
    for (const _ of [1, 2]) await act(async () => key(one.host.querySelector('.pu-canvas')!, 'keydown', 'd', { metaKey: true }));
  };
  await twice();
  // A history keeps a hundred steps, and counts no further.
  for (let i = 0; i < 104; i += 1) await one.press(one.host.querySelector<HTMLElement>('.pu-layerrow [data-act=eye]')!);
  await twice();
  assert.deepEqual([rows().length, new Set(rows()).size], [8, 8], rows().join());
  one.done();
});

test('its keys are heard where nothing has the keyboard, as when it opens, and nowhere else on a page', async (t) => {
  // It plays and no frame comes: here they come with no time between them, and `act` waits until there is nothing to draw.
  t.mock.method(globalThis, 'requestAnimationFrame', () => 0);
  const one = await woken();
  const press = (at: Element, name: string, more = {}): Promise<void> => act(async () => key(at, 'keydown', name, more));
  const beside = dom.document.createElement('button');
  dom.document.body.append(beside);
  const plays = (): string | null => one.named(/^(Play|Pause)$/).getAttribute('aria-label');
  const seen = [plays()];
  for (const at of [dom.document.body, dom.document.body, beside]) {
    await press(at, ' ');
    seen.push(plays());
  }
  assert.deepEqual(seen, ['Play', 'Pause', 'Play', 'Play']);
  await press(dom.document.body, 'd', { metaKey: true });
  await press(beside, 'd', { metaKey: true });
  assert.equal(one.host.querySelectorAll('.pu-layerrow').length, 5);
  beside.remove();
  one.done();
});

test('the layer in front goes no further forward: the line is off, and says why', async () => {
  const one = await woken();
  const menuOf = async (row: number): Promise<(string | null)[]> => {
    await act(async () => void one.host.querySelectorAll('.pu-layerrow')[row]!.dispatchEvent(new dom.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 10, clientY: 10 })));
    const lines = [...dom.document.querySelectorAll('[role=menuitem]')].map((line) => (line.getAttribute('aria-disabled') ? line.textContent : null));
    await act(async () => key(dom.document.activeElement!, 'keydown', 'Escape'));
    return lines.filter(Boolean);
  };
  assert.deepEqual([await menuOf(0), await menuOf(3), await menuOf(1)], [['Bring forwardIt is in front'], ['Send backwardIt is at the back'], []]);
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

test('where there is no room for it its picture opens it, one in each theme, as large as it is said to be', () => {
  const { still, files } = readStill();
  const drawn = renderToString(createElement(Still, { still, className: 'one' }));
  assert.deepEqual([...drawn.matchAll(/<img class="doc-still__(\w+)" src="([^"]+)" alt="" width="1280" height="760" loading="lazy"/g)].map(([, theme, src]) => [theme, src]), Object.entries(still));
  assert.deepEqual(files.map((one) => one.address), Object.values(still));
  // A picture says its width and its height itself (WebP: three bytes of each, less one, from its byte 24).
  for (const { address, body } of files) assert.deepEqual([body.toString('latin1', 8, 16), body.readUIntLE(24, 3) + 1, body.readUIntLE(27, 3) + 1], ['WEBPVP8X', 1280, 760], address);
});
