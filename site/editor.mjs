// The files of examples/ as the site shows them, the editor in one file and the first panel: the code of each, how it stands
// before it runs, the sheets of what it is drawn with, and the script that wakes it (src/editor-client.ts, src/start-client.ts).
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { bundled, settled, sheetWith } from './live.mjs';
import { EDITOR_ID, elementOf, FILE, partsIn } from './src/editor-page.ts';
import { FIRST_FILE, FIRST_ID } from './src/start-page.ts';
import { BUNDLE, sheetsFor } from './stages.mjs';

const here = import.meta.dirname;
const root = path.join(here, '..');

/** The component a file gives, over the package's sources. @returns {Promise<import('react').ComponentType>} */
export async function openExample(/** @type {string} */ file) {
  const outfile = path.join(here, '.made', `${path.basename(path.dirname(file))}-${process.pid}.mjs`);
  await build({ ...BUNDLE, entryPoints: [path.join(root, file)], outfile });
  return (await import(pathToFileURL(outfile).href)).default;
}
export const openEditor = () => openExample(FILE);

/** @param {readonly import('./src/sections.ts').Part[]} parts */
export async function readEditor(parts) {
  const code = readFileSync(path.join(root, FILE), 'utf8');
  // What its rows read at the moment it opens at is written by a live timeline alone.
  const html = settled(renderToString(createElement(await openEditor()), { identifierPrefix: EDITOR_ID }), { Y: '170px', Opacity: '100%' });
  return { code, html, picture: elementOf(html, 'picture'), parts: partsIn(code, parts) };
}

/** The first panel, for the page that begins with it. */
export async function readStart() {
  return { code: readFileSync(path.join(root, FIRST_FILE), 'utf8'), html: renderToString(createElement(await openExample(FIRST_FILE)), { identifierPrefix: FIRST_ID }) };
}
export const startFiles = async () => ({
  script: await bundled('start-client.ts'),
  sheet: await sheetWith(await sheetsFor(`export { default } from '../${FIRST_FILE}';`), 'start', undefined, 'start.css'),
});

/** What the editor's pages ask for beside the words: the script once a reader is near it, and the sheet at once. */
export const editorFiles = async () => ({
  script: await bundled('editor-client.ts'),
  sheet: await sheetWith(await sheetsFor(`export { default } from '../${FILE}';`), 'editor', undefined, 'editor.css'),
});
