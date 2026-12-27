// The site's typeface: asked for before the page is laid out, stood in for at its own size, with its licence beside it; and the
// site's own rules for words, which leave the parts theirs.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { faults } from '../pages.mjs';
import { readTypeface, TYPE } from '../typeface.mjs';

/** A folder as the package of the typeface is, with files of these sizes. */
function made(latin: number): string {
  const folder = mkdtempSync(path.join(tmpdir(), 'typeface-'));
  mkdirSync(path.join(folder, 'files'));
  writeFileSync(path.join(folder, 'LICENSE'), 'SIL OPEN FONT LICENSE');
  writeFileSync(path.join(folder, 'files', 'mona-sans-latin-wght-normal.woff2'), Buffer.alloc(latin, 1));
  writeFileSync(path.join(folder, 'files', 'mona-sans-latin-ext-wght-normal.woff2'), Buffer.alloc(8, 2));
  return folder;
}

test('the typeface goes out with its licence; a page asks for its first file alone, and stands meanwhile at the same size', (t) => {
  const folder = made(100);
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const type = readTypeface(folder);
  assert.ok(type);
  const [latin = '', more = '', licence] = type.files.map(([address]) => address);
  assert.equal(licence, '/type/OFL.txt');
  assert.deepEqual(type.head.match(/<link[^>]*>/g), [`<link rel="preload" as="font" type="font/woff2" href="${latin}" crossorigin=""/>`]);
  assert.ok(type.head.includes(`src:url(${more})`));
  for (const face of type.head.match(/@font-face\{font-family:"Mona Sans as [^}]*\}/g) ?? ['none']) assert.match(face, /src:local\(.*size-adjust:[\d.]+%;ascent-override:[\d.]+%;descent-override:[\d.]+%/);
  assert.match(type.head, /:root\{--pu-font-sans:"Mona Sans","Mona Sans as Arial","Mona Sans as Roboto",ui-sans-serif,system-ui,sans-serif\}/);
  assert.equal(readTypeface(path.join(folder, 'nowhere')), null);

  const page = `<html><head><meta property="og:title" content="A"/><meta property="og:image" content="/a.png"/>${type.head}</head><body><p>a</p></body></html>`;
  assert.deepEqual(faults(page, () => null).faults, [`it asks for ${latin}, which the site does not have`]);
  const read = (address: string): Buffer | null => type.files.find(([one]) => one === address)?.[1] ?? null;
  assert.equal(faults(page, read).faults.length, 0);
  assert.ok(faults(page, read).bytes < page.length, 'one file for the whole site is in no page’s weight');
});

test('a typeface over its weight stops the build', (t) => {
  const folder = made(TYPE + 1);
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  assert.throws(() => readTypeface(folder), /the typeface weighs/);
});

test('a rule of the site for every heading, text or list is not one for those a part draws', () => {
  for (const sheet of ['pages', 'home', 'wall', 'editor', 'foundations', 'contracts', 'changelog']) {
    const css = readFileSync(new URL(`./${sheet}.css`, import.meta.url), 'utf8');
    assert.deepEqual(css.match(/^\s*(?:h[1-6]|p|dl|dd|ul|ol|pre|code)(?:,| \{)$/gm) ?? [], [], sheet);
  }
});
