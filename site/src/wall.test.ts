// The wall of parts: every part hangs on it once, under its job, with one sentence of what a hand does; its scripts come in
// packs; and what a timeline cannot know before it runs is written beside it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { settled } from '../live.mjs';
import { packed } from '../pages.mjs';
import { SEEN } from '../stages.mjs';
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

test('a timeline is written with its length, its moment and its ticks, and what its rows read', () => {
  const html = '<i data-pu-name="a:y" class="v" style="x:1"></i><div class="pu-timeline__sheet" style="--pu-timeline-pps:200px;width:9px"><div class="pu-timeline__ruler" aria-valuemax="4" aria-valuenow="1.5" style="background-image:repeating-linear-gradient(to right, red 0 1px, transparent 1px 50px)"></div></div>';
  const made = settled(html, { 'a:y': '12px' });
  assert.match(made, /width:9px;--still-length:4;--still-at:1.5;--still-tick:0.25"/);
  assert.match(made, /style="--still-value:'12px';x:1"/);
  assert.equal(settled('<p>No timeline</p>'), '<p>No timeline</p>');
});
