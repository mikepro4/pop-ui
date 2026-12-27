// The wall of parts: every part hangs on it once, under its job, with one sentence of what a hand does; its scripts come in
// packs; and a timeline that waits for its script stands as it will.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { dom } from '../../src/react/dom.test-helper.ts';
import { writeFigures } from '../../src/react/figures.ts';
import { settled } from '../live.mjs';
import { packed } from '../pages.mjs';
import { SEEN } from '../stages.mjs';
import { EditorTime } from './home-timeline.ts';
import { jobOf, JOBS } from './sections.ts';
import { findParts } from './specs.ts';
import { hung, WallPage, type Drawn } from './wall-page.ts';
import { TILES } from './wall-tiles.ts';

const parts = await findParts();

test('every part has its line on the wall, and no line is of a part there is not', () => {
  assert.deepEqual(Object.keys(TILES).toSorted(), parts.map(({ slug }) => slug).toSorted());
  for (const [slug, { says }] of Object.entries(TILES)) {
    assert.match(says, /^[A-Z][\s\S]*\.$/, slug);
    assert.ok(says.length <= 120, `${slug}: ${says.length} letters are more than two lines`);
    assert.doesNotMatch(says, /!| {2}|\bPOP(?! UI)\b/, slug);
  }
});

test('the parts hang by job, each once, a live one with what it begins with and a still one with no script', () => {
  const drawn: Record<string, Drawn> = { value: { html: '<i>a</i>', with: { start: { value: 1 }, taken: [] }, pack: 4 }, spinner: { html: '<i>b</i>', with: { start: {}, taken: [] } } };
  const seen = Object.fromEntries(Object.keys(SEEN).map((slug) => [slug, ['Seen on ', { slug: 'sheet', name: 'Sheet' }, '.']]));
  const html = renderToString(createElement(WallPage, { parts, drawn, seen }));
  for (const { slug, spec } of parts) assert.equal(html.split(`<h3 id="tile-${slug}"><a href="/components/${slug}" data-opens="">`).length, 2, `${slug}, ${jobOf(spec)}`);
  assert.deepEqual(hung(parts).map(({ job }) => job.id), JOBS.map((job) => job.id));
  assert.equal(hung(parts).reduce((sum, { tiles }) => sum + tiles.length, 0), parts.length);
  assert.match(html, /\d+ parts of an editor, 2 of them live\. [^<]*LookEditor is drawn small here, and used on its page\./);
  assert.match(html, /data-stands="value" data-pack="4" data-with="[^"]+"/);
  assert.equal(html.split('data-stands=').length, 2, 'the still one asks for nothing');
  for (const slug of Object.keys(SEEN)) assert.ok(html.includes('Seen on '), slug);
});

test('a wide tile comes alone, small ones up to three together', () => {
  const small = (slug: string) => ({ slug, span: 1 });
  assert.deepEqual(packed([small('a'), small('b'), small('c'), small('d'), { slug: 'wide', span: 3 }, small('e'), { slug: 'half', span: 2 }]), [['a', 'b', 'c'], ['d'], ['wide'], ['e', 'half']]);
});

test('a timeline drawn here lays its own lanes out, and is written only what its rows read', () => {
  const html = renderToString(createElement(EditorTime, {}));
  const row = /data-pu-name="([^"]*:y)"/.exec(html)![1]!;
  const made = settled(html, { [row]: '12px' });
  assert.match(made, new RegExp(`data-pu-name="${row}"[^>]* style="--still-value:'12px';`));
  assert.equal(made.replace("--still-value:'12px';", ''), html, 'and nothing else');
  // Its lanes are as wide as they are, by the sheet it wears: no key and no tick waits for a script.
  const sheet = /class="pu-timeline__sheet"[^>]* style="([^"]*)"/.exec(made)![1]!;
  assert.match(sheet, /--pu-timeline-pps:calc\(.*100cqi/);
  assert.match(sheet, /--pu-timeline-at:calc\(/);
  const ticks = /class="pu-timeline__ticks"[^]*?<\/svg>/.exec(made)![0].match(/<line[^>]*>/g)!;
  assert.ok(ticks.length && ticks.every((line) => /stroke-dasharray:[^;"]*var\(--pu-timeline-pps\)/.test(line)), ticks.join());
});

test('what a row reads is seen before the timeline runs: in the place of the figures it writes itself, and gone as they come', () => {
  const html = renderToString(createElement(EditorTime, {}));
  const names = [...html.matchAll(/data-pu-name="([^"]*)"/g)].map((one) => one[1]!);
  const css = readFileSync(new URL('pages.css', import.meta.url), 'utf8');
  const [, value, figures, rest] = /\.doc-waits (\S+):has\(> (\S+):empty\)::before \{\s*content: var\(--still-value, ""\);([^}]*)\}/.exec(css)!;
  const page = dom.document.createElement('div') as unknown as HTMLElement;
  page.innerHTML = settled(html, Object.fromEntries(names.map((name) => [name, '12px'])));
  const values = [...page.querySelectorAll<HTMLElement>(value!)];
  assert.equal(values.length, 2, 'the two keyed values of the layer in hand');
  // (`:empty` by what is written there: the DOM of the tests counts elements alone.)
  const shown = (): number => values.filter((one) => [...one.children].some((child) => child.matches(figures!) && !child.textContent)).length;
  assert.equal(shown(), values.length);
  // The room it stands in for is unseen (`.pu-figures`), and this is not.
  assert.match(rest!, /visibility: visible;/);
  writeFigures(values[0]!, '12 px', true);
  assert.equal(shown(), values.length - 1);
});

test('the names of the first page’s timeline are as wide before it runs as after, under a finger too: its width is no more than the most it says there', () => {
  const rule = /\.home-editor__time \.pu-timeline \{([^}]*)\}/.exec(readFileSync(new URL('home.css', import.meta.url), 'utf8'))![1]!;
  const [names, most] = ['names', 'names-most'].map((token) => Number(new RegExp(`--pu-timeline-${token}: (\\d+)px;`).exec(rule)?.[1]));
  assert.ok(names! <= most!, `${names} of ${most}`);
  assert.match(renderToString(createElement(EditorTime, {})), new RegExp(`--pu-timeline-names:min\\(${names}px, var\\(--pu-timeline-names-most\\)\\)`));
});

test('the pages lay out no timeline themselves, and read nothing that is not written', () => {
  const css = ['pages.css', 'wall.css', 'home.css'].map((one) => readFileSync(new URL(one, import.meta.url), 'utf8')).join('');
  assert.doesNotMatch(css, /--pu-timeline-(?:pps|at)\s*:/);
  assert.deepEqual([...new Set(css.match(/--still-[a-z]+/g))], ['--still-value']);
});
