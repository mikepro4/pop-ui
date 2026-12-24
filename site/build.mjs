// Builds the site into site/out, which site/serve.mjs serves when it is there (site/public otherwise):
//
//   page-<hash>.css   POP UI's styles and the page's own, bundled into one sheet
//   page-<hash>.js    the page for the browser, bundled and minified (esbuild is used for the site only, never for
//                     the package, which TypeScript builds file by file)
//   index.html        the page written out on the server, so it reads before its script runs; the script takes it over
//   favicon.svg       the keyframe diamond, filled, drawn here
//   404.html          the holding page's, kept
//   components/…      the pages of the parts and what is beside them (pages.mjs), which nothing links to yet
//   *.br, *.gz        each text again, compressed: the server sends these to a browser that takes them
//
// A page of the parts that cannot be made is left out alone, and named. That is an error for CI and for a person; with
// --host, which is how the host builds, the rest goes out. Where none can be made it is an error there too, and the host
// keeps the site it has up (ending.mjs).
//
// The script's and the sheet's names carry a hash of their content, so site/serve.mjs can let a browser keep them for a
// year: a deploy changes their names, and the HTML, which is never kept, names the new ones.
//
//   node site/build.mjs            (or npm run site; the pages need npm ci --prefix site once)
//   node site/build.mjs --first    the first page alone, which needs nothing of the site's own
//   node site/build.mjs --host     as Heroku runs it, after installing (heroku-postbuild)
import { build } from 'esbuild';
import { cpSync, globSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { brotliCompressSync, gzipSync } from 'node:zlib';
import { endOf } from './ending.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, 'out');
const browsers = ['chrome120', 'edge120', 'firefox121', 'safari17.2'];

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

/** The name esbuild gave the one file it wrote with this extension. */
function written(/** @type {import('esbuild').BuildResult<{ metafile: true }>} */ result, /** @type {string} */ ext) {
  const names = Object.keys(result.metafile.outputs).filter((f) => f.endsWith(ext));
  if (names.length !== 1) throw new Error(`expected one ${ext} file, got ${names.join(', ') || 'none'}`);
  return path.basename(/** @type {string} */ (names[0]));
}

const script = await build({
  entryPoints: [path.join(here, 'src', 'client.ts')],
  outdir: out,
  entryNames: 'page-[hash]',
  metafile: true,
  bundle: true,
  minify: true,
  format: 'esm',
  target: browsers,
  define: { 'process.env.NODE_ENV': '"production"' },
  legalComments: 'none',
  logLevel: 'warning',
});

// One sheet: POP UI's index.css (its layers and every sheet it imports), then the page's.
const sheet = path.join(out, 'entry.css');
writeFileSync(sheet, `@import "${path.join(here, '..', 'src', 'styles', 'index.css')}";\n@import "${path.join(here, 'src', 'page.css')}";\n`);
const styles = await build({ entryPoints: [sheet], outdir: out, entryNames: 'page-[hash]', metafile: true, bundle: true, minify: true, target: browsers, logLevel: 'warning' });
rmSync(sheet);
const js = written(script, '.js');
const css = written(styles, '.css');

// The page written out once here, as React draws it first in the browser.
process.env.NODE_ENV = 'production';
const { createElement } = await import('react');
const { renderToString } = await import('react-dom/server');
const { App } = await import(pathToFileURL(path.join(here, 'src', 'app.ts')).href);
let html = readFileSync(path.join(here, 'src', 'index.html'), 'utf8');
for (const [from, to] of [['<!--app-->', renderToString(createElement(App))], ['href="/page.css"', `href="/${css}"`], ['src="/page.js"', `src="/${js}"`]]) {
  if (!html.includes(/** @type {string} */ (from))) throw new Error(`index.html has no ${from}`);
  html = html.replace(/** @type {string} */ (from), /** @type {string} */ (to));
}
writeFileSync(path.join(out, 'index.html'), html);

// The tab's icon: the diamond of a key here, in the key colour, on the same 16 px grid as the part.
writeFileSync(
  path.join(out, 'favicon.svg'),
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><path d="M8 1.5 14.5 8 8 14.5 1.5 8Z" fill="#ffd24a"/></svg>\n',
);

cpSync(path.join(here, 'public', '404.html'), path.join(out, '404.html'));
console.log(`Built site/out: index.html, ${js}, ${css}, favicon.svg, 404.html.`);

const host = process.argv.includes('--host');
if (!process.argv.includes('--first')) {
  /** @type {Parameters<typeof endOf>[0]} */
  let came;
  try {
    const { addPages } = await import('./pages.mjs');
    const { says, left } = await addPages(out);
    console.log(`And ${says}.`);
    came = { left };
  } catch (error) {
    came = { error: error ?? 'no reason was given' };
  }
  const end = endOf(came, host);
  if (end.says) console.error(end.says);
  process.exitCode = end.code;
}

for (const file of globSync('**/*.{html,css,js,svg,md,txt}', { cwd: out })) {
  const body = readFileSync(path.join(out, file));
  if (body.length < 1024) continue;
  writeFileSync(path.join(out, `${file}.br`), brotliCompressSync(body));
  writeFileSync(path.join(out, `${file}.gz`), gzipSync(body, { level: 9 }));
}

// What the pages were made with is hundreds of megabytes that the server never reads.
if (host) for (const dir of ['node_modules', '.next', '.pages', '.made']) rmSync(path.join(here, dir), { recursive: true, force: true });
