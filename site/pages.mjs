// The pages of the parts: from each spec (`src/**/<part>.spec.ts`) its page, the page's Markdown twin and its line in
// llms.txt, put into site/out beside the first page.
//
//   components.html, components/<part>.html   exported by Next (site/app), every word in the HTML
//   foundations.html, foundations/tokens.html every token of the package's styles, shown
//   contracts.html                            what an application must know, with a few of its rules live
//   changelog.html, changelog/<release>.html  CHANGELOG.md, by release
//   agents.html, start.md                     how POP UI is given to a coding agent, and what that reads first
//   <page>.md, llms.txt                       the same words for a program
//   first-<hash>.js, _next/static/            what the pages load, kept a year by their names
//   reader-<hash>.js                          what a press does on a page that is read: it copies, finds and plays
//   components/stage-<hash>.css               the sheets of the parts that a stage draws with
//   components/<part>-<hash>.js               what Next writes into a page with a stage as scripts, taken out into a file: the
//                                             server lets no script stand in a page
//
// A page is read with no React: Next draws it here, and the scripts by which it would take the page over in the browser are
// left out of it (`still`). A page with a stage (site/stages) names them for its first script, which asks for them when a
// reader comes near the stage.
//
// All of it is made to one side and read through (`faults`) before any of it goes into `out`: a page over its budget, a
// page that could be found by a search, or a word left unfilled stops the whole, and the site is then the first page alone.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, globSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliCompressSync } from 'node:zlib';
import { build } from 'esbuild';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { changelogTwin, pagesByName, readChangelog, RELEASED, releaseTwin } from './src/changelog.ts';
import { contractsOf } from './src/contracts.ts';
import { firstScript } from './src/first-script.ts';
import { FOUNDATIONS, TOKENS_LEAD, TOKENS_NAME, tokensByPart } from './src/foundations.ts';
import { LIVES } from './src/lives.ts';
import { pageOf } from './src/sections.ts';
import { BUNDLE, readStages, SEEN, sheetsFor, sheetsOf, startCode } from './stages.mjs';
import { findParts, readSetup } from './src/specs.ts';
import { agentsTwin, startOf } from './src/start.ts';
import { contractsTwin, foundationTwin, install, llmsOf, tokensTwin, twinOf } from './src/twin.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const made = path.join(here, '.made');
const exported = path.join(here, '.pages');

/**
 * What a page may cost on its first load, compressed as the server sends it: one that is only read (a foundation), a
 * part's own, which has room left for the part itself, and the list of them all.
 */
export const BUDGETS = {
  reading: { bytes: 150_000, requests: 20 },
  part: { bytes: 300_000, requests: 30 },
  /** One that needs the page's whole width is several parts in one: the curves are a timeline and a curve editor. */
  wide: { bytes: 340_000, requests: 30 },
  list: { bytes: 450_000, requests: 40 },
};

const hash = (/** @type {string} */ text) => createHash('sha256').update(text).digest('hex').slice(0, 10);

/** The files of the site's own that a page asks for as it opens; one marked nomodule is asked for by no browser of today. @param {string} html */
export function asked(html) {
  const tags = html.match(/<(?:script|link)\b[^>]*>/g) ?? [];
  const wanted = tags.filter((tag) => !/\bnomodule\b/i.test(tag) && (tag.startsWith('<script') || /rel="(?:stylesheet|preload|icon|modulepreload)"/.test(tag)));
  return [...new Set(wanted.flatMap((tag) => /\b(?:src|href)="([^"]+)"/.exec(tag)?.[1] ?? []))];
}

/** What a page with a stage asks for once a reader is near it. @param {string} html */
export const askedLater = (html) => /<meta name="later" content="([^"]+)"/.exec(html)?.[1]?.split(' ') ?? [];

/**
 * A page without what Next would run in it, and that apart: the scripts that stand in the page as one text, and those it asks
 * for, in their order.
 */
export function still(/** @type {string} */ html) {
  /** @type {string[]} */
  const inline = [];
  /** @type {string[]} */
  const files = [];
  const rest = html.replace(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>|<script([^>]*)\bsrc="(\/_next\/[^"]+)"([^>]*)><\/script>|<link[^>]*\brel="preload"[^>]*\bas="script"[^>]*>/g, (tag, said, before, file, after) => {
    if (said !== undefined) inline.push(said);
    else if (file && !/\bnomodule\b/i.test(before + after)) files.push(file);
    else if (tag.startsWith('<link')) files.push(/\bhref="([^"]+)"/.exec(tag)?.[1] ?? '');
    return '';
  });
  return { html: rest, inline: inline.join(';\n'), files: [...new Set(files)] };
}

/** What a file weighs as it is sent: many pages ask for the same ones. @type {WeakMap<Buffer, number>} */
const weighed = new WeakMap();
function weight(/** @type {Buffer} */ body) {
  const known = weighed.get(body) ?? brotliCompressSync(body).length;
  weighed.set(body, known);
  return known;
}

/** What is wrong with a built page, in words (none when it is as it should be), and what it costs. */
export function faults(/** @type {string} */ html, /** @type {(address: string) => Buffer | null} */ read, budget = BUDGETS.reading) {
  /** @type {string[]} */
  const out = [];
  if (!/<meta name="robots" content="noindex"\s*\/?>/.test(html)) out.push('it is not marked noindex');
  if (/<script(?![^>]*\bsrc=)[^>]*>/.test(html)) out.push('a script stands in the page');
  if (/<(?:script|img|iframe|video|audio|source|form)\b[^>]*\b(?:src|action)="(?!\/(?!\/))/.test(html)) out.push('it asks another address for something');
  if (/<(?:img|video|audio|iframe)\b/.test(html)) out.push('it holds a picture or a frame');
  const words = html.replace(/<pre[\s\S]*?<\/pre>|<code[\s\S]*?<\/code>|<script[\s\S]*?<\/script>|<[^>]+>/g, ' ');
  const unfilled = /\bundefined\b|\[object Object\]|\{\{|\bTODO\b|\bNaN\b(?!:)/.exec(words);
  if (unfilled) out.push(`it says “${unfilled[0]}”`);
  const unsure = /\b(?:an estimate|to tune|TODO|not yet:)/i.exec(html);
  if (unsure) out.push(`it says of itself “${unsure[0]}”: the number the code has, or nothing`);
  let bytes = brotliCompressSync(html).length;
  const files = asked(html);
  for (const file of files) {
    const body = file.startsWith('/') && !file.startsWith('//') ? read(file) : null;
    if (body) bytes += weight(body);
    else out.push(`it asks for ${file}, which the site does not have`);
  }
  // What comes once a reader is near the stage counts as well: it comes before anything is pressed.
  const later = askedLater(html);
  for (const file of later) {
    const body = file.startsWith('/') && !file.startsWith('//') ? read(file) : null;
    if (body) bytes += weight(body);
    else out.push(`its stage asks for ${file}, which the site does not have`);
  }
  const requests = files.length + later.length + 1;
  if (bytes > budget.bytes || requests > budget.requests) out.push(`it costs ${bytes} bytes in ${requests} requests, over ${budget.bytes} in ${budget.requests}`);
  return { faults: out, bytes, requests };
}

/** One sheet of the parts' own sheets, but for those every page has, over the same layers. Stages of one family share it. @param {readonly string[]} all */
async function sheetWith(all, name = 'components/stage') {
  const styles = path.join(here, '..', 'src', 'styles');
  const own = readFileSync(path.join(here, 'src', 'pages.css'), 'utf8');
  const files = all.filter((file) => !own.includes(`/styles/${file}"`));
  const made = await build({ stdin: { contents: files.map((file) => `@import "./${file}";`).join('\n'), resolveDir: styles, loader: 'css' }, bundle: true, minify: true, write: false, target: ['chrome120', 'firefox121', 'safari17.2'], logLevel: 'warning' });
  const text = made.outputFiles[0]?.text ?? '';
  return { address: `/${name}-${hash(text)}.css`, text };
}

/** A script of the site's own, in one file. */
async function bundled(/** @type {string} */ file) {
  const made = await build({ ...BUNDLE, external: [], format: 'iife', entryPoints: [path.join(here, 'src', file)], minify: true, write: false, legalComments: 'none', target: ['chrome120', 'firefox121', 'safari17.2'] });
  const text = made.outputFiles[0]?.text ?? '';
  return { address: `/${path.basename(file).replace(/\.tsx?$/, '')}-${hash(text)}.js`, text };
}

/** Makes the pages and puts them into `out`, or throws and leaves `out` as it was. */
export async function addPages(/** @type {string} */ out) {
  const next = path.join(here, 'node_modules', 'next', 'dist', 'bin', 'next');
  if (!existsSync(next)) throw new Error('the pages need the site’s own packages: npm ci --prefix site');
  const parts = await findParts();
  const setup = readSetup();
  const script = `/first-${hash(firstScript)}.js`;

  for (const dir of [made, exported]) rmSync(dir, { recursive: true, force: true });
  mkdirSync(made, { recursive: true });
  const { stages } = await readStages(parts);
  const pages = parts.map((part) => {
    const stage = stages.get(part.slug);
    return pageOf(part, parts, stage && startCode(stage), SEEN[part.slug]);
  });
  const reader = await bundled('reader.ts');
  const tokens = { name: TOKENS_NAME, lead: TOKENS_LEAD, parts: tokensByPart(parts) };
  const contracts = contractsOf(setup);
  const releases = readChangelog();
  const lives = await bundled('lives-client.ts');
  const livesSheet = await sheetWith(await sheetsFor(`export { LIVES } from './src/lives.ts';`), 'lives');
  const drawn = Object.fromEntries(Object.entries(LIVES).map(([id, Live]) => [id, renderToString(createElement(Live), { identifierPrefix: `${id}-` })]));
  writeFileSync(path.join(made, 'pages.json'), JSON.stringify({ firstScript: script, reader: reader.address, install: install(setup.version), parts, pages, foundations: FOUNDATIONS, tokens, contracts, drawn, livesSheet: livesSheet.address, releases, released: RELEASED, byName: pagesByName(parts), stages: Object.fromEntries(stages) }));
  // Each page brings its own part and no other.
  writeFileSync(path.join(made, 'stages.js'), `'use client';\nimport dynamic from 'next/dynamic';\nexport const STAGES = {\n${[...stages.keys()].map((slug) => `  ${JSON.stringify(slug)}: dynamic(() => import(${JSON.stringify(`../stages/${slug}.tsx`)})),`).join('\n')}\n};\n`);
  const run = spawnSync(process.execPath, [next, 'build'], { cwd: here, stdio: 'inherit', env: { ...process.env, NODE_ENV: 'production', NEXT_TELEMETRY_DISABLED: '1' } });
  if (run.status !== 0) throw new Error('Next did not build the pages');

  // To one side first: `staged` holds what will be the site's, by its path.
  /** @type {Map<string, string | Buffer>} */
  const staged = new Map([
    [script, firstScript],
    [reader.address, reader.text],
    ['/llms.txt', llmsOf(parts, setup)],
    ['/foundations.md', foundationTwin(FOUNDATIONS)],
    ['/foundations/tokens.md', tokensTwin(tokens)],
    ['/contracts.md', contractsTwin(contracts)],
    ['/agents.md', agentsTwin(setup)],
    ['/start.md', startOf(setup)],
    [lives.address, lives.text],
    [livesSheet.address, livesSheet.text],
    ['/changelog.md', changelogTwin(releases)],
    ...releases.map((one) => /** @type {const} */ ([`/changelog/${one.slug}.md`, releaseTwin(one)])),
  ]);
  for (const file of globSync('_next/static/**/*', { cwd: exported })) {
    const from = path.join(exported, file);
    if (statSync(from).isFile()) staged.set(`/${file.split(path.sep).join('/')}`, readFileSync(from));
  }
  for (const page of pages) staged.set(`/components/${page.slug}.md`, twinOf(page, setup));
  const books = ['agents', 'foundations', 'foundations/tokens', 'contracts', 'changelog', ...releases.map((one) => `changelog/${one.slug}`)];
  const names = ['components', ...pages.map((page) => `components/${page.slug}`), ...books];
  /** @type {Set<string>} */
  const wanted = new Set();
  for (const name of names) {
    const { html, inline, files } = still(readFileSync(path.join(exported, `${name}.html`), 'utf8'));
    const slug = name.slice('components/'.length);
    if (!stages.has(slug)) {
      // The examples of the contracts are live, but by one small file: they are not Next's.
      staged.set(`/${name}.html`, name === 'contracts' ? html.replace('</head>', () => `<meta name="later" content="${lives.address}"/></head>`) : html);
      continue;
    }
    const css = await sheetWith(await sheetsOf(slug));
    const own = `/${name}-${hash(inline)}.js`;
    staged.set(css.address, css.text);
    staged.set(own, inline);
    for (const file of files) wanted.add(file);
    staged.set(`/${name}.html`, html.replace('</head>', () => `<link rel="stylesheet" href="${css.address}"/><meta name="later" content="${[own, ...files].join(' ')}"/></head>`));
  }
  // Of Next's scripts only what a stage asks for goes out, with what those bring as they run (the parts' own pieces).
  for (const [address, body] of staged) if (address.startsWith('/_next/') && address.endsWith('.js')) for (const file of String(body).match(/static\/chunks\/[\w.-]+\.js/g) ?? []) if (wanted.has(address)) wanted.add(`/_next/${file}`);
  for (const address of [...staged.keys()]) if (address.startsWith('/_next/') && address.endsWith('.js') && !wanted.has(address)) staged.delete(address);

  /** @type {Map<string, Buffer | null>} */
  const had = new Map();
  const read = (/** @type {string} */ address) => {
    const known = had.get(address);
    if (known !== undefined) return known;
    const body = staged.get(address);
    const file = path.join(out, address);
    const found = body !== undefined ? Buffer.from(body) : existsSync(file) ? readFileSync(file) : null;
    had.set(address, found);
    return found;
  };
  const onlyRead = new Set([...books, ...parts.filter((one) => one.spec.family === 'foundations' && !stages.has(one.slug)).map((one) => `components/${one.slug}`)]);
  const budget = (/** @type {string} */ name) => (name === 'components' ? BUDGETS.list : onlyRead.has(name) ? BUDGETS.reading : stages.get(name.slice('components/'.length))?.wide ? BUDGETS.wide : BUDGETS.part);
  const checked = names.map((name) => ({ name, ...faults(String(staged.get(`/${name}.html`)), read, budget(name)) }));
  const wrong = checked.flatMap((one) => one.faults.map((fault) => `/${one.name}: ${fault}`));
  // Every link of a page leads to a page of the site, and to a place in it that is there.
  for (const { name } of checked)
    for (const href of new Set([...String(staged.get(`/${name}.html`)).matchAll(/<a\b[^>]*? href="([/#][^"]*)"/g)].map(([, href = '']) => href))) {
      const [to = '', place] = href.split('#');
      const at = to || `/${name}`;
      const body = staged.get(`${at}.html`) ?? (at === '/' ? read('/index.html') : read(at));
      if (!body) wrong.push(`/${name}: it leads to ${at}, which the site does not have`);
      else if (place && !String(body).includes(` id="${place}"`)) wrong.push(`/${name}: it leads to ${at}#${place}, which is not there`);
    }
  if (wrong.length) throw new Error(`${wrong.length} faults in the pages:\n  ${wrong.slice(0, 20).join('\n  ')}`);

  for (const [address, body] of staged) {
    const file = path.join(out, address);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, body);
  }
  const largest = checked.reduce((a, b) => (b.bytes > a.bytes ? b : a));
  const smallest = checked.reduce((a, b) => (b.bytes < a.bytes ? b : a));
  console.log(books.map((name) => { const one = checked.find((page) => page.name === name); return `  /${name}: ${one?.bytes} bytes in ${one?.requests} requests`; }).join('\n'));
  console.log(`  ${stages.size} of ${parts.length} parts can be tried on their own pages; ${Object.keys(SEEN).length} show nothing by themselves and say where they are seen: ${Object.keys(SEEN).join(', ')}`);
  return `${names.length} pages with their twins and llms.txt; the lightest /${smallest.name}, ${smallest.bytes} bytes in ${smallest.requests} requests, the heaviest /${largest.name}, ${largest.bytes} in ${largest.requests}`;
}
