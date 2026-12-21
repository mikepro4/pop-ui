// Builds the site into site/out, which site/serve.mjs serves when it is there (site/public otherwise):
//
//   page-<hash>.css   POP UI's styles and the page's own, bundled into one sheet
//   page-<hash>.js    the page for the browser, bundled and minified (esbuild is used for the site only, never for
//                     the package, which TypeScript builds file by file)
//   index.html        the page written out on the server, so it reads before its script runs; the script takes it over
//   favicon.svg       the keyframe diamond, filled, drawn here
//   404.html          the holding page's, kept
//
// The script's and the sheet's names carry a hash of their content, so site/serve.mjs can let a browser keep them for a
// year: a deploy changes their names, and the HTML, which is never kept, names the new ones.
//
//   node site/build.mjs        (or npm run site; Heroku runs it after installing, as heroku-postbuild)
import { build } from 'esbuild';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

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
