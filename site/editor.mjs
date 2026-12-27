// The editor in one file (examples/one-file-editor) as the site shows it: its code, how it stands before it runs, the sheets of
// what it is drawn with, and the script that wakes it (src/editor-client.ts).
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { bundled, settled, sheetWith } from './live.mjs';
import { EDITOR_ID, elementOf, FILE, partsIn } from './src/editor-page.ts';
import { BUNDLE, sheetsFor } from './stages.mjs';

const here = import.meta.dirname;
const file = path.join(here, '..', FILE);

/** The component the file gives, over the package's sources. @returns {Promise<import('react').ComponentType>} */
export async function openEditor() {
  const outfile = path.join(here, '.made', `editor-${process.pid}.mjs`);
  await build({ ...BUNDLE, entryPoints: [file], outfile });
  return (await import(pathToFileURL(outfile).href)).default;
}

/** @param {readonly import('./src/sections.ts').Part[]} parts */
export async function readEditor(parts) {
  const code = readFileSync(file, 'utf8');
  // What its rows read at the moment it opens at is written by a live timeline alone.
  const html = settled(renderToString(createElement(await openEditor()), { identifierPrefix: EDITOR_ID }), { Y: '170px', Opacity: '100%' });
  return { code, html, picture: elementOf(html, 'picture'), parts: partsIn(code, parts) };
}

/** What its pages ask for beside the words: the script once a reader is near it, and the sheet at once. */
export const editorFiles = async () => ({
  script: await bundled('editor-client.ts'),
  sheet: await sheetWith(await sheetsFor(`export { default } from '../${FILE}';`), 'editor', undefined, 'editor.css'),
});
