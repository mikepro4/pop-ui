// The pages of the parts: from one spec the page and its twin say the same and leave nothing of it out, llms.txt has a
// line for each, and what the build reads a page through for finds what must not go out.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { BUDGETS, faults, still } from '../pages.mjs';
import { readStages, SEEN, startCode } from '../stages.mjs';
import { keysIn, ListPage, PartPage } from './part-page.ts';
import { jobOf, pageOf, shortOf } from './sections.ts';
import { findParts, readSetup } from './specs.ts';
import { llmsOf, twinOf } from './twin.ts';

const parts = await findParts();
const setup = readSetup();
const { stages } = await readStages(parts);

/** A page's words alone, without its marks and with every space one. */
const plain = (html: string): string =>
  html.replace(/<!-- -->/g, '').replace(/<\/?(?:code|span)\b[^>]*>/g, '').replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/`/g, '').replace(/\s+/g, ' ');
const plainText = (text: string): string => text.replace(/\\\|/g, '|').replace(/`/g, '').replace(/\s+/g, ' ');

/** Every string of a spec that a reader is told. What only sorts it (its family, its entry) is told in other words. */
function toldBy(value: unknown, key = ''): string[] {
  if (typeof value === 'string') return ['family', 'entry', 'keys'].includes(key) || value === '—' ? [] : [value];
  if (Array.isArray(value)) return value.flatMap((one) => toldBy(one, key === 'keys' ? '' : key));
  return value && typeof value === 'object' ? Object.entries(value).flatMap(([name, one]) => toldBy(one, name)) : [];
}

test('a page and its twin each say everything its spec says, and nothing is left unfilled', () => {
  assert.ok(parts.length > 100);
  for (const part of parts) {
    const stage = stages.get(part.slug);
    const page = pageOf(part, parts, stage && startCode(stage), SEEN[part.slug]);
    const html = plain(renderToString(createElement(PartPage, { page })));
    const twin = plainText(twinOf(page, setup));
    const seen = SEEN[part.slug]?.split(/\{[^}]*\}/) ?? [];
    for (const said of [...toldBy(part.spec), ...seen].map(plainText)) {
      assert.ok(html.includes(said), `/components/${part.slug} leaves out: ${said.slice(0, 120)}`);
      assert.ok(twin.includes(said), `/components/${part.slug}.md leaves out: ${said.slice(0, 120)}`);
    }
    for (const { name } of page.sections.flatMap((one) => one.blocks).flatMap((one) => (one.kind === 'rows' && one.keys ? one.rows : []))) assert.ok(twin.includes(name), `${part.slug}.md: ${name}`);
    const prose = twinOf(page, setup).replace(/```[\s\S]*?```|`[^`\n]*`/g, '');
    assert.doesNotMatch(prose, /\bundefined\b|\[object Object\]|\{\{|\bTODO\b|\bNaN\b/, part.slug);
    assert.equal(new Set(page.sections.map((one) => one.id)).size, page.sections.length);
  }
});

test('llms.txt: which package first, then one line for every part, under 30 kB', () => {
  const text = llmsOf(parts, setup);
  const lines = text.split('\n');
  assert.ok(lines.slice(0, 15).some((line) => line.includes('@mikepro4/pop-ui') && line.includes('never install it')));
  for (const { slug } of parts) assert.equal(lines.filter((line) => line.includes(`/components/${slug}.md)`)).length, 1, slug);
  assert.ok(setup.rules.length >= 4 && setup.rules.every((rule) => text.includes(rule)), 'the README’s rules of undo');
  assert.ok(Buffer.byteLength(text) <= 30_000, `${Buffer.byteLength(text)} bytes`);
});

test('the list has every part once, and each stands under one thing an editor does', () => {
  const html = renderToString(createElement(ListPage, { parts }));
  for (const part of parts) {
    assert.ok(jobOf(part.spec));
    assert.equal(html.split(`href="/components/${part.slug}"`).length - 1, 1, part.slug);
  }
});

test('a part in one breath: a whole sentence, never cut inside a bracket, never a word or two', () => {
  assert.equal(shortOf('The timeline folded to its head: the transport stays. And more.'), 'The timeline folded to its head.');
  assert.equal(shortOf('A number, drawn as a field (exact; or unbounded) or a bar. And more.'), 'A number, drawn as a field (exact; or unbounded) or a bar.');
  assert.equal(shortOf('Words. One line or several, typed in place. And more.'), 'Words. One line or several, typed in place.');
  for (const { slug, spec } of parts) assert.match(shortOf(spec.purpose), /^[\s\S]{20,320}[.!?]$/, slug);
});

test('keys are parted from the words between them', () => {
  assert.deepEqual(keysIn('⇧ ⌘ Z'), [{ keys: '⇧ ⌘ Z' }]);
  assert.deepEqual(keysIn('⌘ 1 … ⌘ 9'), [{ keys: '⌘ 1' }, { word: '…' }, { keys: '⌘ 9' }]);
  assert.deepEqual(keysIn('⌥ Drag handle'), [{ keys: '⌥' }, { word: 'Drag' }, { word: 'handle' }]);
});

test('what Next would run is taken out of a page, and kept apart in its order for a page with a stage', () => {
  const page = '<head><link rel="preload" as="script" href="/_next/a.js"/><link rel="stylesheet" href="/_next/a.css"/><script src="/first.js"></script><script src="/_next/a.js" async=""></script></head><body><p>a</p><script>one()</script><script id="x">two("$&")</script></body>';
  assert.deepEqual(still(page), { html: '<head><link rel="stylesheet" href="/_next/a.css"/><script src="/first.js"></script></head><body><p>a</p></body>', inline: 'one();\ntwo("$&")', files: ['/_next/a.js'] });
  assert.deepEqual(still('<script src="/_next/old.js" noModule=""></script>').files, []);
});

test('a page that must not go out is stopped, and told why', () => {
  const page = (inside: string, head = '<meta name="robots" content="noindex"/>') => `<html><head>${head}</head><body>${inside}</body></html>`;
  const files: Record<string, string> = { '/a.js': 'let a;', '/large.js': randomBytes(200_000).toString('hex') };
  const read = (address: string): Buffer | null => (files[address] === undefined ? null : Buffer.from(files[address]));
  const said = (html: string): string => faults(html, read).faults.join('; ');
  assert.equal(said(page('<p>All is well.</p><pre>undefined</pre><script src="/a.js"></script>')), '');
  assert.match(said(page('', '')), /noindex/);
  assert.match(said(page('<script>a()</script>')), /a script stands/);
  assert.match(said(page('<script src="https://elsewhere.example/a.js"></script>')), /another address/);
  assert.match(said(page('<script src="//elsewhere.example/a.js"></script>')), /another address/);
  assert.match(said(page('<img src="/a.png">')), /picture/);
  assert.match(said(page('<p>Its size is undefined</p>')), /undefined/);
  assert.match(said(page('<pre>Default 100 (an estimate)</pre>')), /of itself/);
  assert.match(said(page('', '<meta name="robots" content="noindex"/><meta name="later" content="/a.js /large.js"/>')), /it costs .* in 3 requests/);
  assert.match(said(page('<script src="/gone.js"></script>')), /does not have/);
  assert.match(said(page('<script src="/large.js"></script>')), /it costs/);
  assert.match(said(page(Array.from({ length: BUDGETS.reading.requests }, (_, i) => `<script src="/${i}.js"></script>`).join(''))), /in 21 requests/);
});
