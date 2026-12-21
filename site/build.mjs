// Builds the site into site/out, which site/serve.mjs serves when it is there (site/public otherwise):
//
//   page.css     POP UI's styles and the page's own, bundled into one sheet
//   page.js      the page for the browser, bundled and minified (esbuild is used for the site only, never for the
//                package, which TypeScript builds file by file)
//   index.html   the page written out on the server, so it reads before its script runs; the script takes it over
//   404.html     the holding page's, kept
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

await build({
  entryPoints: [path.join(here, 'src', 'client.ts')],
  outfile: path.join(out, 'page.js'),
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
await build({ entryPoints: [sheet], outfile: path.join(out, 'page.css'), bundle: true, minify: true, target: browsers, logLevel: 'warning' });
rmSync(sheet);

// The page written out once here, as React draws it first in the browser.
process.env.NODE_ENV = 'production';
const { createElement } = await import('react');
const { renderToString } = await import('react-dom/server');
const { App } = await import(pathToFileURL(path.join(here, 'src', 'app.ts')).href);
const html = readFileSync(path.join(here, 'src', 'index.html'), 'utf8').replace('<!--app-->', renderToString(createElement(App)));
writeFileSync(path.join(out, 'index.html'), html);

cpSync(path.join(here, 'public', '404.html'), path.join(out, '404.html'));
console.log('Built site/out: index.html, page.js, page.css, 404.html.');
