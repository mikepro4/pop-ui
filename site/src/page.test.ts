// The first page, over the small DOM the components' tests use: every live piece of it is written on the server and taken over
// in the browser with no mismatch, and the promise its editor makes is kept: one drag is many inputs and one step to undo.
import { dom, drawAt, frame, pointer } from '../../src/react/dom.test-helper.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { context, resolve } from '../../scripts/styles/contrast.ts';
import { loadSheets } from '../../scripts/styles/css.ts';
import { act, createElement, type ComponentType } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { Curve } from './home-curve.ts';
import { EditorPicture } from './home-editor.ts';
import { KeyIt } from './home-key.ts';
import { EditorLayers } from './home-layers.ts';
import { HOME, HomePage, type Island } from './home-page.ts';
import { Scrub } from './home-scrub.ts';
import { createEditor, keyAt, setAt, START, toggleKey, valueOf } from './home-store.ts';
import { EditorTime } from './home-timeline.ts';
import { EditorValues } from './home-values.ts';

const ISLANDS: Record<Island, ComponentType<any>> = { picture: EditorPicture, layers: EditorLayers, values: EditorValues, time: EditorTime, scrub: Scrub, curve: Curve, key: KeyIt };

/** A piece as the page has it, taken over as it is in a browser; what React says of it is kept. */
async function live(part: ComponentType<any>, props: object = {}) {
  const host = dom.document.createElement('div');
  host.innerHTML = renderToString(createElement(part, props), { identifierPrefix: 'one-' });
  dom.document.body.append(host);
  // React 19 neither patches nor throws for an attribute that differs: it says so through console.error.
  const said: string[] = [];
  const error = console.error;
  console.error = (...parts: unknown[]) => void said.push(parts.map(String).join(' ').slice(0, 300));
  let root: ReturnType<typeof hydrateRoot>;
  try {
    await act(async () => {
      root = hydrateRoot(host, createElement(part, props), { identifierPrefix: 'one-', onRecoverableError: (error) => void said.push(String(error)) });
    });
  } finally {
    console.error = error;
  }
  return {
    host,
    said,
    done(): void {
      act(() => root.unmount());
      host.remove();
    },
  };
}

/** A drag along a value's field. */
async function drag(well: HTMLElement, ...to: number[]): Promise<void> {
  drawAt(well, 1, 200, 24);
  await act(async () => pointer(well, 'pointerdown', 10));
  for (const x of to) {
    await act(async () => {
      pointer(well, 'pointermove', x);
      await frame();
    });
  }
  await act(async () => pointer(well, 'pointerup', to.at(-1) ?? 10));
}

const rowOf = (host: HTMLElement, name: string): HTMLElement => [...host.querySelectorAll<HTMLElement>('.pu-value-row')].find((row) => row.textContent?.startsWith(name))!;

for (const [name, part] of Object.entries(ISLANDS)) {
  test(`taken over with no mismatch: ${name}`, async () => {
    const one = await live(part);
    assert.deepEqual(one.said, []);
    one.done();
  });
}

test('the first card counts what a hand did: many inputs, one commit', async () => {
  const one = await live(Scrub);
  const counts = () => [...one.host.querySelectorAll('dd')].map((n) => Number(n.textContent));
  assert.deepEqual(counts(), [0, 0]);
  await drag(rowOf(one.host, 'Glow').querySelector<HTMLElement>('.pu-value__well')!, 20, 40, 60, 80);
  const [inputs, commits] = counts();
  assert.ok(inputs! >= 3, `inputs ${inputs}`);
  assert.equal(commits, 1);
  one.done();
});

test('in the small editor a drag of a keyed value puts one key where the playhead stands, and one undo takes it back', async () => {
  const mine = createEditor();
  const picture = await live(EditorPicture, { one: mine });
  const values = await live(EditorValues, { one: mine });
  const sun = () => mine.now().doc.layers.find((layer) => layer.id === 'sun')!;
  assert.equal(sun().opacity.keys.length, 2);
  const before = mine.now().doc;
  await drag(rowOf(values.host, 'Opacity').querySelector<HTMLElement>('.pu-value__well')!, 0, -20, -40, -60);
  assert.equal(sun().opacity.keys.length, 3, 'one key, whatever the number of inputs');
  assert.ok(keyAt(sun().opacity, mine.now().time));
  const [undo, redo] = picture.host.querySelectorAll<HTMLButtonElement>('.home-editor__bar button');
  await act(async () => undo!.click());
  assert.deepEqual(mine.now().doc, before);
  assert.equal(undo!.disabled, true, 'there was one step');
  await act(async () => redo!.click());
  assert.equal(sun().opacity.keys.length, 3);
  values.done();
  picture.done();
});

test('a value over time: set between keys it gets one, set at a key it moves it, and the last key taken away leaves its value', () => {
  const { opacity } = START.layers[2]!;
  const between = setAt(opacity, 2, 40);
  assert.deepEqual(between.keys.map(({ t }) => t), [0.2, 1, 2]);
  assert.equal(valueOf(between, 2), 40);
  assert.equal(setAt(between, 2.01, 50).keys.length, 3, 'within half a frame it is the same moment');
  const alone = toggleKey(toggleKey(opacity, 0.2), 1);
  assert.deepEqual(alone, { still: 100, keys: [] });
  assert.equal(setAt(alone, 3, 20).still, 20);
});

const page = renderToString(createElement(HomePage, { parts: 126, still: { light: '/editor-light-1.webp', dark: '/editor-dark-1.webp' }, version: '1.0.0-rc.1', install: 'npm install https://example.test/a/pop-ui.tgz', drawn: Object.fromEntries(Object.keys(ISLANDS).map((name) => [name, ''])) as Record<Island, string> }));

test('the page has one sentence, one filled action, and a line that says what a press did', () => {
  assert.equal(page.match(/<h1/g)?.length, 1);
  assert.ok(page.includes(HOME.name));
  assert.equal(page.match(/home-prompt/g)?.length, 1);
  assert.match(page, /role="status"[^>]*>1\.0\.0-rc\.1 is a prerelease, from its GitHub release: /, 'at rest it says what installs');
  assert.ok(!HOME.rests('1.0.0').includes('prerelease'));
  // Its parts are drawn by themselves. A phone has no room for the editor in one file, and has its picture, of the theme it is in.
  assert.deepEqual([...page.matchAll(/<img\b[^>]*\bsrc="([^"]+)"/g)].map(([, src]) => src), ['/editor-light-1.webp', '/editor-dark-1.webp']);
  assert.doesNotMatch(page, /<video|<picture|<dialog/);
});

test('with no script the prompt is there to be read', () => {
  assert.match(page, /<noscript><p[^>]*>Use POP UI for the editor in this project\.[^<]*<\/p><\/noscript>/);
});

test('the page leads only to pages there are', () => {
  const own = [...page.matchAll(/href="(\/[^"#]*)"/g)].map(([, to]) => to!);
  assert.ok(own.includes('/components'));
  assert.deepEqual([...new Set(own)].filter((to) => !['/', '/start', '/components', '/editor', '/editor/alone', '/foundations', '/foundations/tokens', '/contracts', '/agents', '/changelog', '/llms.txt'].includes(to)), []);
});

test('its frame keeps the noindex, loads nothing from elsewhere and holds no script', () => {
  const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  assert.match(html, /<meta name="robots" content="noindex" \/>/);
  assert.doesNotMatch(html, /https?:\/\//);
  assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)[^>]*>/, 'the server allows scripts from the site itself only');
  assert.match(html, /<link rel="icon" href="\/favicon.svg" type="image\/svg\+xml" \/>/, 'an icon of its own, so the tab asks for no missing one');
});

test('what any page may draw is set in the one sheet that every page has', () => {
  const css = readFileSync(new URL('./pages.css', import.meta.url), 'utf8');
  const names = new Set([...readFileSync(new URL('./part-page.ts', import.meta.url), 'utf8').matchAll(/\bdoc-[a-z][\w-]*/g)].map(([name]) => name));
  assert.ok(names.has('doc-copied') && names.size > 20);
  assert.deepEqual([...names].filter((name) => !new RegExp(`\\.${name}(?![\\w-])`).test(css)), []);
});

test('the mark: one pill in the bar and in the tab, in the same two colours, and still where less motion is asked for', () => {
  const css = readFileSync(new URL('./pages.css', import.meta.url), 'utf8');
  const icon = /'(<svg [^']*<\/svg>)/.exec(readFileSync(new URL('../build.mjs', import.meta.url), 'utf8'))![1]!;
  assert.equal(page.match(/class="doc-mark"/g)?.length, 1);
  assert.equal(/ d="([^"]+)"/.exec(icon)![1], /\.doc-mark \{[^}]*clip-path: path\("([^"]+)"\)/.exec(css)![1]);
  const dark = context(loadSheets(), 'dark', 'compact');
  assert.deepEqual([...icon.matchAll(/stop-color="([^"]+)"/g)].map(([, colour]) => colour), ['--pu-accent', '--pu-kind-3'].map((role) => resolve(dark, `var(${role})`)));
  assert.doesNotMatch(icon, /<animate|<style/);
  assert.deepEqual([css.match(/doc-light \d/g)?.length, /@media \(prefers-reduced-motion: no-preference\) \{\s*\.doc-mark::before \{\s*animation: doc-light \d/.test(css)], [1, true]);
});
