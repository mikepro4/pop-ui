// The registry in shadcn's format: that it holds what the pages show and nothing else, each item whole by itself.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readStages, startCode } from '../stages.mjs';
import { addWith, itemFor, itemOf, owned, registryFiles, tarball, type RegistryItem } from './registry.ts';
import { PACKAGE, SITE } from './sections.ts';
import { findParts, readSetup } from './specs.ts';

const parts = await findParts();
const { stages } = await readStages(parts);
const setup = readSetup();
const items = parts.flatMap((part) => (stages.has(part.slug) ? [itemOf(part, startCode(stages.get(part.slug)!), setup)] : []));
const files = new Map(registryFiles([itemFor('registry:block', 'an-editor', { title: 'An editor', description: 'All of it.', category: 'editor', docs: 'Yours.' }, 'export default null;', setup), ...items]));
const read = <T>(address: string): T => JSON.parse(files.get(address)!) as T;

test('the list names every part that can be tried, by its page’s address, and holds no code; each has a file of its own', () => {
  const list = read<{ $schema: string; name: string; homepage: string; items: RegistryItem[] }>('/r/registry.json');
  assert.deepEqual([list.$schema, list.name, list.homepage], ['https://ui.shadcn.com/schema/registry.json', 'pop-ui', SITE]);
  assert.deepEqual(list.items.map((one) => one.name).toSorted(), ['an-editor', ...stages.keys()].toSorted());
  assert.equal(files.size, list.items.length + 1);
  for (const one of list.items) {
    const { files: given, ...rest } = read<RegistryItem>(`/r/${one.name}.json`);
    const { $schema, ...said } = rest;
    assert.equal($schema, 'https://ui.shadcn.com/schema/registry-item.json');
    assert.deepEqual({ ...said, files: given.map(({ content: _, ...file }) => file) }, one, one.name);
    assert.equal(one.files.some((file) => 'content' in file), false);
  }
});

test('what is pasted is the code its page shows: it runs in the browser, brings the styles, and asks for React and the package alone', () => {
  for (const [slug, stage] of stages) {
    const [file, ...more] = read<RegistryItem>(`/r/${slug}.json`).files;
    assert.deepEqual([more.length, file!.path, 'target' in file!], [0, `components/pop-ui/${slug}.tsx`, false], 'its place is the project’s own to choose');
    assert.equal(file!.content, `'use client';\n\nimport '${PACKAGE}/styles.css';\n${startCode(stage)}\n`, slug);
    assert.match(file!.content, /^export default function \w+\(/m, `${slug}: it gives a component`);
    for (const [, from = ''] of file!.content.matchAll(/(?:\bfrom|^import) '([^']+)'/gm)) assert.ok(from === 'react' || from.startsWith(`${PACKAGE}/`), `${slug} asks for ${from}`);
  }
});

test('a file that runs in the browser and brings the styles by itself is given as it is', () => {
  const whole = `'use client';\n// An editor.\nimport '${PACKAGE}/styles.css';\n\nexport default null;\n`;
  assert.equal(owned(whole), whole);
});

test('it installs the package of this version’s release, and says what a part is as its page does', () => {
  const { version } = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')) as { version: string };
  for (const { slug, spec } of parts) {
    if (!stages.has(slug)) continue;
    const one = read<RegistryItem>(`/r/${slug}.json`);
    assert.deepEqual(one.dependencies, [tarball(version)]);
    assert.equal(one.title, spec.name);
    assert.ok(one.description.length > 12 && !one.description.includes('`'), `${slug}: ${one.description}`);
    assert.equal(one.docs.startsWith('It is a draft:'), spec.entry === '/draft', slug);
    assert.ok(one.docs.endsWith(`${SITE}/components/${slug}`));
  }
  assert.equal(addWith('tabs'), 'npx shadcn@latest add https://ui.poppp.design/r/tabs.json');
});
