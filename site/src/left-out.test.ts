// A page of the site that cannot be made is left out alone and named, and no other leads to it; where none can be made the
// build ends with an error, on the host too, which then keeps the site it has up.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { endOf } from '../ending.mjs';
import { faults, NEEDED, sift, unlinked } from '../pages.mjs';
import { readStages, sheetsFor } from '../stages.mjs';
import { findParts } from './specs.ts';

const site = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Pages by their names, each with its words and links, made and read as the build does it. */
function sifted(words: Record<string, string>, left = new Map<string, string>()) {
  const names = [...Object.keys(words), ...left.keys()];
  const make = (kept: string[]) => new Map(kept.map((name) => [`/${name}.html`, unlinked(`<meta property="og:title" content="A"/><meta property="og:image" content="/a.png"/>${words[name]}`, left.keys())] as const));
  const { files, checked } = sift(names, left, make, (name, files) => {
    const html = String(files.get(`/${name}.html`));
    const gone = [...html.matchAll(/ href="([^"]*)"/g)].flatMap(([, to]) => (files.has(`${to}.html`) ? [] : [`it leads to ${to}`]));
    return { name, faults: [...faults(html, () => null).faults, ...gone] };
  });
  return { files, left, kept: checked.map((one) => one.name) };
}

test('one page that is wrong is left out alone, by its name, and the others go out with no link to it', () => {
  const others = Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`components/part-${i}`, '<p>Words</p>']));
  const { files, left, kept } = sifted({ ...others, components: '<a href="/components/dial">Dial</a> <a href="/components/pair">Pair</a>', 'components/dial': '<p>undefined</p>', 'components/pair': '<p>See <a class="x" href="/components/dial">Dial</a></p>' });
  assert.deepEqual([...left], [['components/dial', 'it says “undefined”']]);
  assert.equal(kept.length, 22);
  assert.ok(String(files.get('/components.html')).endsWith('<a>Dial</a> <a href="/components/pair">Pair</a>'));
  assert.ok(String(files.get('/components/pair.html')).endsWith('<p>See <a class="x">Dial</a></p>'));
  // One known to be missing before the pages are read is treated alike.
  assert.deepEqual([...sifted({ pair: '<a href="/dial">Dial</a>' }, new Map([['dial', 'it cannot be drawn']])).left.keys()], ['dial']);
});

test('a page wrong in more than a tenth of them is a fault they share: none is made', () => {
  assert.throws(() => sifted(Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`part-${i}`, i < 4 ? 'undefined' : 'Words']))), /^Error: 4 of 30 pages are wrong, which is no page’s own fault:\n\/part-0: it says “undefined”/);
});

test('a page that other texts name by its bare address is one the site cannot go without: none is made', () => {
  assert.deepEqual(NEEDED, ['start', 'components', 'contracts', 'foundations', 'foundations/tokens', 'changelog', 'editor', 'editor/alone']);
  const others = Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`components/part-${i}`, 'Words']));
  for (const name of NEEDED) {
    const none = { message: `the site cannot go without /${name}: it says “undefined”` };
    assert.throws(() => sifted({ ...others, [name]: 'undefined' }), none);
    assert.throws(() => sifted(others, new Map([[name, 'it says “undefined”']])), none);
  }
  assert.equal(sifted({ ...others, 'changelog/0.1.0': 'undefined' }).kept.length, 20);
});

test('a link to what is left out is taken from the page, from what a stage’s script holds of it, and from its Markdown', () => {
  const left = ['components/dial'];
  assert.equal(unlinked('<a href="/components/dial#keys">Dial</a><a href="/components/dial-row">Row</a>', left), '<a>Dial</a><a href="/components/dial-row">Row</a>');
  assert.equal(unlinked(String.raw`{\"href\":\"/components/dial\",\"children\":\"Dial\"}{\"id\":1,\"href\":\"/components/dial\"}`, left), String.raw`{\"children\":\"Dial\"}{\"id\":1}`);
  assert.equal(unlinked('See [Dial](https://ui.poppp.design/components/dial.md) and [Pair](https://ui.poppp.design/components/pair.md).', left), 'See Dial and [Pair](https://ui.poppp.design/components/pair.md).');
});

test('a stage that cannot be read, or whose panel is wrong, is left out by its part’s name; the others are read', async () => {
  const dir = `.made/left-out-${process.pid}`;
  mkdirSync(path.join(site, dir), { recursive: true });
  try {
    const of = (slug: string) => readFileSync(path.join(site, 'stages', `${slug}.tsx`), 'utf8').replace('../src/', '../../src/');
    writeFileSync(path.join(site, dir, 'badge.tsx'), of('badge'));
    writeFileSync(path.join(site, dir, 'dial.tsx'), `${of('dial')}\nthrow new Error('on purpose');\n`);
    writeFileSync(path.join(site, dir, 'pair.tsx'), of('pair').replace('first: [', "first: ['noProp', "));
    const parts = (await findParts()).filter((one) => ['badge', 'dial', 'pair', 'look', 'safe-area', 'scrollbars'].includes(one.slug));
    const left = new Map<string, string>();
    const { stages } = await readStages(parts, left, dir);
    assert.deepEqual([...stages.keys()], ['badge']);
    assert.match(left.get('components/dial') ?? '', /cannot be read: on purpose/);
    assert.match(left.get('components/pair') ?? '', /noProp/);
    // With nowhere to write it, as the tests read them, it stops them all.
    await assert.rejects(readStages(parts, undefined, dir), /on purpose/);
  } finally {
    rmSync(path.join(site, dir), { recursive: true, force: true });
  }
});

test('how the build ends: a page left out is an error but for the host, no pages at all is one for the host too', () => {
  const left = new Map([['components/dial', 'it says “undefined”']]);
  assert.deepEqual([endOf({}, true).code, endOf({}, false).code], [0, 0]);
  assert.deepEqual([endOf({ left }, true).code, endOf({ left }, false).code], [0, 1]);
  assert.match(endOf({ left }, true).says, /^!!! THE SITE IS WITHOUT ONE OF ITS PAGES\n!!! {3}\/components\/dial: it says “undefined”$/m);
  for (const host of [true, false]) assert.equal(endOf({ error: new Error('Next did not build the pages') }, host).code, 1);
  assert.match(endOf({ error: new Error('Next did not build the pages') }, true).says, /^!!! {3}Next did not build the pages\n!!! This build ends with an error, so that the site that is up stays up\.$/m);
});

test('a page takes the sheets of the parts it holds, and none of a part that only names one of them', async () => {
  const of = async (part: string, entry: string) => (await sheetsFor(`export { ${part} } from '../src/${entry}/index.ts';`)).map((one) => one.slice('components/'.length, -'.css'.length));
  const button = await of('Button', 'react');
  assert.ok(button.includes('button') && button.includes('parts'), String(button));
  for (const other of ['talk', 'steps', 'palette', 'command-palette']) assert.ok(!button.includes(other), other);
  assert.ok((await of('Swatch', 'draft')).includes('colour') && (await of('Timeline', 'draft')).includes('cut-name'));
});
