// Builds the site into site/out, which site/serve.mjs serves when it is there (site/public otherwise):
//
//   index.html        the first page, written out here, so that it reads with no script; the live pieces of it are taken
//                     over when a reader is near them (src/home-client.ts)
//   home-<hash>.css   POP UI's styles and the page's own, bundled into one sheet
//   js/…              what is live on the first page and on the wall of parts, in pieces that share what they can, minified
//                     (live.mjs; esbuild is used for the site only, never for the package, which TypeScript builds file by file)
//   type/…            the site's typeface, with its licence (typeface.mjs)
//   favicon.svg       the site's mark, a pill at a slant, still, drawn here
//   link-<hash>.png   what a link to any page shows, beside the page's own title and sentence (src/link.ts)
//   404.html          the holding page's, in the site's type
//   components/…      the pages of the parts and what is beside them (pages.mjs)
//   *.br, *.gz        each text again, compressed: the server sends these to a browser that takes them
//
// A page of the parts that cannot be made is left out alone, and named. That is an error for CI and for a person; with
// --host, which is how the host builds, the rest goes out. Where none can be made it is an error there too, and the host
// keeps the site it has up (ending.mjs).
//
// A page whose scripts weigh more than they may (`LIVE`, live.mjs) stops the build.
//
// The scripts' and the sheets' names carry a hash of their content, so site/serve.mjs can let a browser keep them for a
// year: a deploy changes their names, and the HTML, which is never kept, names the new ones.
//
//   node site/build.mjs            (or npm run site; the pages need npm ci --prefix site once)
//   node site/build.mjs --first    the first page alone, which needs nothing of the site's own
//   node site/build.mjs --host     as Heroku runs it, after installing (heroku-postbuild)
import './production.mjs';
import { globSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { brotliCompressSync, gzipSync } from 'node:zlib';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { readLink, readStill } from './editor.mjs';
import { endOf } from './ending.mjs';
import { buildLive, bundled, hash, homeSheet, LIVE, settled, sheetWith } from './live.mjs';
import { addPages, readParts } from './pages.mjs';
import { sheetsFor } from './stages.mjs';
import { readTypeface } from './typeface.mjs';
import { firstScript } from './src/first-script.ts';
import { Curve } from './src/home-curve.ts';
import { EditorPicture } from './src/home-editor.ts';
import { KeyIt } from './src/home-key.ts';
import { EditorLayers } from './src/home-layers.ts';
import { HOME, HomePage } from './src/home-page.ts';
import { Scrub } from './src/home-scrub.ts';
import { editor, valueOf } from './src/home-store.ts';
import { EditorTime, saidOf } from './src/home-timeline.ts';
import { EditorValues } from './src/home-values.ts';
import { linked } from './src/link.ts';
import { findParts, readSetup } from './src/specs.ts';
import { install } from './src/twin.ts';

const here = import.meta.dirname;
const out = path.join(here, 'out');

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

const host = process.argv.includes('--host');
const setup = readSetup();
const parts = await findParts();
/** What can be tried, or why nothing can. @type {{ read?: Awaited<ReturnType<typeof readParts>>, error?: unknown }} */
const tried = process.argv.includes('--first') ? {} : await readParts(parts).then((read) => ({ read }), (error) => ({ error: error ?? 'no reason was given' }));

const live = await buildLive(['home-client', 'search']);
const searchSheet = await sheetWith(await sheetsFor(`export { begin } from './src/search.ts';`), 'search');
const reader = await bundled('reader.ts', { SEARCH: live.asked('search'), SEARCH_SHEET: searchSheet.address });
const css = await homeSheet();
const type = readTypeface();
const first = `/first-${hash(firstScript)}.js`;
const pictures = readStill();
const link = readLink();

// The page written out here, with its islands as React draws them first in the browser.
/** What the editor's keyed values read at the moment it opens at, as its timeline writes them. */
const reads = Object.fromEntries(editor.now().doc.layers.flatMap((one) => [[`${one.id}:y`, saidOf(valueOf(one.y, editor.now().rest), 'px')], [`${one.id}:opacity`, saidOf(valueOf(one.opacity, editor.now().rest), '%')]]));
const drawn = /** @type {import('./src/home-page.ts').HomeProps['drawn']} */ (/** @type {unknown} */ (Object.fromEntries(Object.entries({ picture: EditorPicture, layers: EditorLayers, values: EditorValues, time: EditorTime, scrub: Scrub, curve: Curve, key: KeyIt }).map(([name, part]) => [name, settled(renderToString(createElement(/** @type {import('react').ComponentType} */ (part)), { identifierPrefix: `${name}-` }), name === 'time' ? reads : {})]))));
const page = renderToString(createElement(HomePage, { parts: parts.length, version: setup.version, install: install(setup.version), drawn, still: pictures.still }));
let html = readFileSync(path.join(here, 'src', 'index.html'), 'utf8');
for (const [from, to] of [['<!--title-->', HOME.title], ['<!--says-->', HOME.says(parts.length)], ['<!--type-->', type?.head ?? ''], ['href="/home.css" />', `href="${css.address}" />\n    ${live.preload('home-client').join('\n    ')}`], ['src="/first.js"', `src="${first}"`], ['src="/home.js"', `src="${live.asked('home-client')}"`], ['src="/reader.js"', `src="${reader.address}"`], ['<!--page-->', page]]) {
  if (!html.includes(/** @type {string} */ (from))) throw new Error(`index.html has no ${from}`);
  html = html.replace(/** @type {string} */ (from), () => /** @type {string} */ (to));
}
html = linked(html, '/', link.address);
/** @type {[string, string | Buffer][]} */
const files = [...(type?.files ?? []), ['/index.html', html], [first, firstScript], [css.address, css.text], [searchSheet.address, searchSheet.text], [reader.address, reader.text], [link.address, link.body], ...pictures.files.map((/** @type {{ address: string, body: Buffer }} */ one) => /** @type {[string, Buffer]} */ ([one.address, one.body])), ...live.files];
for (const [address, text] of files) {
  mkdirSync(path.dirname(path.join(out, address)), { recursive: true });
  writeFileSync(path.join(out, address), text);
}

// The tab's icon: the mark of the pages' bar (pages.css), its light at rest, in the same two colours.
writeFileSync(
  path.join(out, 'favicon.svg'),
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><linearGradient id="a" y1="1" y2="0"><stop stop-color="#8f7dff"/><stop offset="1" stop-color="#f47ac0"/></linearGradient><path d="M2 9 9 2a3.5 3.5 0 0 1 5 5L7 14a3.5 3.5 0 0 1-5-5Z" fill="url(#a)"/></svg>\n',
);

writeFileSync(path.join(out, '404.html'), readFileSync(path.join(here, 'public', '404.html'), 'utf8').replace('</head>', () => `${type?.head ?? ''}</head>`));
const kB = (/** @type {{ own: number, react: number }} */ one) => `${(one.own / 1000).toFixed(1)} kB`;
const home = (/** @type {string[]} */ ...pieces) => live.weigh('src/home-client.ts', ...pieces.map((one) => `src/home-${one}.ts`));
if (home('editor').own > LIVE.home) throw new Error(`the first page opens with ${home('editor').own} bytes of scripts, over ${LIVE.home}`);
console.log(`Built site/out: the first page. Its scripts, gzipped, beside React's ${(home().react / 1000).toFixed(1)}: ${kB(home('editor'))} as it opens; ${kB(home('editor', 'layers', 'values', 'timeline'))} once a hand is there; ${kB(home('editor', 'layers', 'values', 'timeline', 'scrub', 'curve', 'key'))} with the cards; ${kB(home('curve'))} on a phone as it opens. The search: ${kB(live.weigh('src/search.ts'))}, when it is asked for. ${type ? `The typeface: ${(type.bytes / 1000).toFixed(1)} kB, once for the whole site.` : 'No typeface: the site’s packages are not installed (npm ci --prefix site), so the system’s stands in.'}`);

if (!process.argv.includes('--first')) {
  /** @type {Parameters<typeof endOf>[0]} */
  let came;
  try {
    if (!tried.read) throw tried.error;
    const { says, left } = await addPages(out, tried.read, reader, link.address, type?.head);
    console.log(`And ${says}.`);
    came = { left };
  } catch (error) {
    came = { error: error ?? 'no reason was given' };
  }
  const end = endOf(came, host);
  if (end.says) console.error(end.says);
  process.exitCode = end.code;
}

for (const file of globSync('**/*.{html,css,js,json,svg,md,txt}', { cwd: out })) {
  const body = readFileSync(path.join(out, file));
  if (body.length < 1024) continue;
  writeFileSync(path.join(out, `${file}.br`), brotliCompressSync(body));
  writeFileSync(path.join(out, `${file}.gz`), gzipSync(body, { level: 9 }));
}

// What the pages were made with is hundreds of megabytes that the server never reads.
if (host) for (const dir of ['node_modules', '.next', '.pages', '.made']) rmSync(path.join(here, dir), { recursive: true, force: true });
