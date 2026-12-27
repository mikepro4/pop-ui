import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { readChangelog } from '../site/src/changelog.ts';
import { notesOf } from './notes.mjs';

const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

test('a release’s page on GitHub: a picture, how to begin, and its section of the changelog with every link whole', () => {
  for (const { name, source } of readChangelog()) {
    if (!/^\d/.test(name)) continue;
    const notes = notesOf(`v${name}`);
    assert.ok(notes.includes(`/releases/download/v${name}/mikepro4-pop-ui-${name}.tgz`), name);
    assert.match(notes, /^npx shadcn@latest add https:.*\/one-file-editor\.json/m);
    for (const [, picture = ''] of notes.matchAll(/(?:src|srcset)="https:[^"]*\/(docs\/pictures\/[^"]+)"/g)) assert.ok(existsSync(new URL(`../${picture}`, import.meta.url)), picture);
    for (const line of source.split('\n').filter((one) => one && !one.includes(']('))) assert.ok(notes.includes(line), line.slice(0, 80));
    for (const [, to = ''] of notes.matchAll(/\[[^[\]]+\]\(([^)\s]+)\)/g)) assert.match(to, /^https:/);
    // A name after an @ in a release's page is a person who is told of it.
    assert.doesNotMatch(notes.replace(/```[^]*?```|`[^`]+`/g, ''), /(^|\s)@\w/);
  }
});

test('a prerelease’s page says where its changes are, and a release that has no section is refused', () => {
  assert.match(notesOf('v9.0.0-rc.1'), /What changed is in CHANGELOG\.md/);
  assert.throws(() => notesOf('v9.0.0'), /has no section/);
  if (!version.includes('-')) assert.ok(notesOf(`v${version}`).length > 1000, 'and the version that is written in package.json has its own');
});
