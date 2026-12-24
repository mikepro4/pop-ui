// The pages beside the parts': the foundations show every token the styles declare and no other, the contracts name nothing
// that is not there, and the changelog leaves out no line of its file.
import { dom, key } from '../../src/react/dom.test-helper.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { build } from 'esbuild';
import { act, createElement as h, useState, type ComponentType } from 'react';
import { createRoot } from 'react-dom/client';
import { fileURLToPath } from 'node:url';
import { renderToString } from 'react-dom/server';
import { contrast, over, parseColour } from '../../scripts/styles/colour.ts';
import { TOKENS } from '../../src/styles/tokens.ts';
import { ChangelogPage, ReleasePage } from './changelog-page.ts';
import { changelogTwin, pagesByName, readChangelog, RELEASED, releaseTwin } from './changelog.ts';
import { ContractsPage } from './contracts-page.ts';
import { BUNDLE } from '../stages.mjs';
import { contractsOf, STEP } from './contracts.ts';
import { FoundationsPage, TokensPage } from './foundations-page.ts';
import { FOUNDATIONS, TOKENS_LEAD, TOKENS_NAME, tokensByPart, YOURS, YOURS_CODE } from './foundations.ts';
import { LIVES } from './lives.ts';
import { findParts, readSetup } from './specs.ts';
import { PUBLIC, withYours } from './tokens.ts';
import { contractsTwin, foundationTwin, tokensTwin } from './twin.ts';

const parts = await findParts();
const setup = readSetup();
const tokens = { name: TOKENS_NAME, lead: TOKENS_LEAD, parts: tokensByPart(parts) };
const contracts = contractsOf(setup);
const releases = readChangelog();

test('the foundations show every token the styles declare, once, and none that they do not', () => {
  const shown = [renderToString(h(FoundationsPage, { page: FOUNDATIONS })), renderToString(h(TokensPage, { page: tokens }))].flatMap((html) => [...html.matchAll(/data-copy="(--pu-[^"]+)"/g)].map(([, name = '']) => name));
  assert.deepEqual([...shown].sort(), [...PUBLIC].sort());
  assert.deepEqual([...PUBLIC].sort(), [...TOKENS].sort(), 'and so does the package’s own list');
  const written = `${foundationTwin(FOUNDATIONS)}\n${tokensTwin(tokens)}`;
  for (const name of PUBLIC) assert.equal(written.split(`| \`${name}\` |`).length, 2, `the text for programs: ${name}`);
});

test('the accent of one’s own that the page gives reads in both themes, and is what the page shows', () => {
  const black = { r: 0, g: 0, b: 0, a: 1 };
  for (const theme of ['dark', 'light'] as const) {
    const yours = { ...YOURS.both, ...YOURS[theme] };
    const colour = (name: string) => parseColour(withYours(theme, yours, name));
    for (const fill of ['--pu-accent-fill', '--pu-accent-fill-hover']) assert.ok(contrast(colour('--pu-on-accent'), over(colour(fill), black)) >= 4.5, `${theme}: words on ${fill}`);
    for (const ground of ['--pu-ground', '--pu-ground-panel', '--pu-ground-raised']) assert.ok(contrast(colour('--pu-accent'), over(colour(ground), black)) >= 3, `${theme}: a ring on ${ground}`);
    for (const [name, value] of Object.entries(yours)) assert.ok(YOURS_CODE.includes(`${name}: ${value};`), name);
  }
});

test('the contracts name only what the package has, and every example of them is drawn', () => {
  const sources = ['src/react/index.ts', 'src/draft/index.ts', 'src/react/types.ts', 'src/react/use-keys.ts', 'src/styles/scopes.css'].map((file) => readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8')).join('\n') + parts.map((one) => one.spec.api).join('\n');
  // An example is written apart, and compiled (truth.test.ts); the README's rules are its own.
  const said = JSON.stringify(contracts.sections.map((one) => one.blocks.filter((block) => block.kind !== 'code' && !(block.kind === 'list' && block.items === setup.rules))));
  for (const [, code = ''] of said.matchAll(/`([^`]+)`/g)) for (const [name] of code.matchAll(/(?<!\\)\b[A-Za-z]{3,}\b/g)) assert.match(sources, new RegExp(`\\b${name}\\b`), `“${code}” is not in the package`);
  const drawn = Object.fromEntries(Object.entries(LIVES).map(([id, Live]) => [id, renderToString(h(Live))])) as Record<keyof typeof LIVES, string>;
  const html = renderToString(h(ContractsPage, { page: contracts, drawn }));
  for (const id of Object.keys(LIVES)) assert.equal(html.split(`data-live="${id}"`).length, 2, id);
  for (const { slug, name } of [...contracts.sections.flatMap((one) => one.more ?? []), ...FOUNDATIONS.sections.flatMap((one) => one.more ?? [])]) assert.ok(parts.some(({ slug: at, spec }) => at === slug && (spec.name === name || spec.exports.includes(name))), `${slug} is not called ${name}`);
  for (const rule of setup.rules) assert.ok(contractsTwin(contracts).includes(rule));
});

test('the example of a value and its undo, run with two rows: what was changed last is taken back first', async () => {
  type Layer = { id: string; name: string; size: number };
  const dir = new URL(`../.made/step-${process.pid}/`, import.meta.url);
  mkdirSync(dir, { recursive: true });
  try {
    const made = await build({ ...BUNDLE, stdin: { contents: STEP, resolveDir: fileURLToPath(new URL('.', import.meta.url)), loader: 'tsx' }, write: false });
    writeFileSync(new URL('step.mjs', dir), made.outputFiles[0]?.text ?? '');
    const { Editor } = (await import(new URL('step.mjs', dir).href)) as { Editor: ComponentType<{ layers: Layer[]; save(id: string, size: number): void }> };
    let now: number[] = [];
    const Page = () => {
      const [layers, set] = useState<Layer[]>([{ id: 'a', name: 'Headline', size: 48 }, { id: 'b', name: 'Caption', size: 48 }]);
      now = layers.map((one) => one.size);
      return h(Editor, { layers, save: (id, size) => set((was) => was.map((one) => (one.id === id ? { ...one, size } : one))) });
    };
    const host = dom.document.createElement('div');
    dom.document.body.append(host);
    const root = createRoot(host);
    await act(async () => root.render(h(Page)));
    const rows = [...host.querySelectorAll<HTMLInputElement>('.pu-value-row input')];
    assert.equal(rows.length, 2);
    const after: number[][] = [];
    for (const at of [0, 1, 0]) {
      await act(async () => rows[at]!.focus());
      await act(async () => key(rows[at]!, 'keydown', 'ArrowUp'));
      await act(async () => key(rows[at]!, 'keyup', 'ArrowUp'));
      await act(async () => rows[at]!.blur());
      after.push([...now]);
    }
    assert.deepEqual(after, [[49, 48], [49, 49], [50, 49]]);
    const back: number[][] = [];
    for (let i = 0; i < 3; i += 1) {
      await act(async () => key(dom.document.body, 'keydown', 'z', { ctrlKey: true }));
      back.push([...now]);
    }
    assert.deepEqual(back, [[49, 49], [49, 48], [48, 48]]);
    await act(async () => root.unmount());
    host.remove();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the changelog: each release has its page, no line of the file is left out, and a part’s name leads to its page', () => {
  const pages = pagesByName(parts);
  const drawn = (html: string): string => html.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, '').replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  const words = (text: string): string => text.replace(/[`*]|https:\/\//g, '').replace(/\s+/g, ' ');
  assert.deepEqual(releases.map((one) => one.slug), [...readFileSync(new URL('../../CHANGELOG.md', import.meta.url), 'utf8').matchAll(/^## (\S+)/gm)].map(([, name = '']) => name.toLowerCase()));
  for (const release of releases) {
    const html = renderToString(h(ReleasePage, { release, pages }));
    const said = words(drawn(html));
    for (const line of release.source.split('\n').map((one) => words(one.replace(/^\s*(?:- |### |```\w*)/, '')).trim())) if (line) assert.ok(said.includes(line), `/changelog/${release.slug} leaves out: ${line.slice(0, 100)}`);
    assert.equal(new Set(release.groups.map((one) => one.id)).size, release.groups.length);
    assert.ok(releaseTwin(release).includes(release.source.split('\n').at(-1) ?? ''));
    for (const [, slug] of html.matchAll(/href="\/components\/([^"]+)"/g)) assert.ok(parts.some((one) => one.slug === slug), slug);
  }
  assert.equal(pages['ValueRow'], 'value-row');
  const list = renderToString(h(ChangelogPage, { releases, lead: RELEASED, pages }));
  for (const { slug } of releases) assert.ok(list.includes(`href="/changelog/${slug}"`) && changelogTwin(releases).includes(`/changelog/${slug}.md`), slug);
  assert.throws(() => readChangelog('## 1.0.0 (2027-01-01)\n\n### Added\n\n   a line that stands nowhere'), /does not read/);
});
