// The pages of the parts: from each spec (`src/**/<part>.spec.ts`) its page, the page's Markdown twin and its line in
// llms.txt, put into site/out beside the first page.
//
//   components.html, components/<part>.html   exported by Next (site/app), every word in the HTML
//   components/<part>.md, llms.txt            the same words for a program
//   first-<hash>.js, _next/static/            what the pages load, kept a year by their names
//
// A page is read with no React: Next draws it here, and the scripts by which it would take the page over in the browser are
// left out of it (`still`), 117 kB that a page of words has no use for.
//
// All of it is made to one side and read through (`faults`) before any of it goes into `out`: a page over its budget, a
// page that could be found by a search, or a word left unfilled stops the whole, and the site is then the first page alone.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, globSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliCompressSync } from 'node:zlib';
import { firstScript } from './src/first-script.ts';
import { pageOf } from './src/sections.ts';
import { findParts, readSetup } from './src/specs.ts';
import { llmsOf, twinOf } from './src/twin.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const made = path.join(here, '.made');
const exported = path.join(here, '.pages');

/**
 * What a page may cost on its first load, compressed as the server sends it: one that is only read (the foundations), a
 * part's own, which has room left for the part itself, and the list of them all.
 */
export const BUDGETS = {
  reading: { bytes: 150_000, requests: 20 },
  part: { bytes: 300_000, requests: 30 },
  list: { bytes: 450_000, requests: 40 },
};

const hash = (/** @type {string} */ text) => createHash('sha256').update(text).digest('hex').slice(0, 10);

/** The files of the site's own that a page asks for as it opens; one marked nomodule is asked for by no browser of today. @param {string} html */
export function asked(html) {
  const tags = html.match(/<(?:script|link)\b[^>]*>/g) ?? [];
  const wanted = tags.filter((tag) => !/\bnomodule\b/i.test(tag) && (tag.startsWith('<script') || /rel="(?:stylesheet|preload|icon|modulepreload)"/.test(tag)));
  return [...new Set(wanted.flatMap((tag) => /\b(?:src|href)="([^"]+)"/.exec(tag)?.[1] ?? []))];
}

/** A page without what Next would run in it: its scripts, those that stand in the page and those it asks for. */
export const still = (/** @type {string} */ html) =>
  html.replace(/<script(?![^>]*\bsrc=)[^>]*>[\s\S]*?<\/script>|<script[^>]*\bsrc="\/_next\/[^>]*><\/script>|<link[^>]*\brel="preload"[^>]*\bas="script"[^>]*>/g, '');

/** What is wrong with a built page, in words (none when it is as it should be), and what it costs. */
export function faults(/** @type {string} */ html, /** @type {(address: string) => Buffer | null} */ read, budget = BUDGETS.reading) {
  /** @type {string[]} */
  const out = [];
  if (!/<meta name="robots" content="noindex"\s*\/?>/.test(html)) out.push('it is not marked noindex');
  if (/<script(?![^>]*\bsrc=)[^>]*>/.test(html)) out.push('a script stands in the page');
  if (/<(?:script|img|iframe|video|audio|source|form)\b[^>]*\b(?:src|action)="(?!\/(?!\/))/.test(html)) out.push('it asks another address for something');
  if (/<(?:img|video|audio|iframe)\b/.test(html)) out.push('it holds a picture or a frame');
  const words = html.replace(/<pre[\s\S]*?<\/pre>|<code[\s\S]*?<\/code>|<script[\s\S]*?<\/script>|<[^>]+>/g, ' ');
  const unfilled = /\bundefined\b|\[object Object\]|\{\{|\bTODO\b|\bNaN\b/.exec(words);
  if (unfilled) out.push(`it says “${unfilled[0]}”`);
  const unsure = /\b(?:an estimate|to tune|TODO|not yet:)/i.exec(html);
  if (unsure) out.push(`it says of itself “${unsure[0]}”: the number the code has, or nothing`);
  let bytes = brotliCompressSync(html).length;
  const files = asked(html);
  for (const file of files) {
    const body = file.startsWith('/') && !file.startsWith('//') ? read(file) : null;
    if (body) bytes += brotliCompressSync(body).length;
    else out.push(`it asks for ${file}, which the site does not have`);
  }
  const requests = files.length + 1;
  if (bytes > budget.bytes || requests > budget.requests) out.push(`it costs ${bytes} bytes in ${requests} requests, over ${budget.bytes} in ${budget.requests}`);
  return { faults: out, bytes, requests };
}

/** Makes the pages and puts them into `out`, or throws and leaves `out` as it was. */
export async function addPages(/** @type {string} */ out) {
  const next = path.join(here, 'node_modules', 'next', 'dist', 'bin', 'next');
  if (!existsSync(next)) throw new Error('the pages need the site’s own packages: npm ci --prefix site');
  const parts = await findParts();
  const setup = readSetup();
  const pages = parts.map((part) => pageOf(part, parts));
  const script = `/first-${hash(firstScript)}.js`;

  for (const dir of [made, exported]) rmSync(dir, { recursive: true, force: true });
  mkdirSync(made, { recursive: true });
  writeFileSync(path.join(made, 'pages.json'), JSON.stringify({ firstScript: script, parts, pages }));
  const run = spawnSync(process.execPath, [next, 'build'], { cwd: here, stdio: 'inherit', env: { ...process.env, NODE_ENV: 'production', NEXT_TELEMETRY_DISABLED: '1' } });
  if (run.status !== 0) throw new Error('Next did not build the pages');

  // To one side first: `staged` holds what will be the site's, by its path.
  /** @type {Map<string, string | Buffer>} */
  const staged = new Map([[script, firstScript], ['/llms.txt', llmsOf(parts, setup)]]);
  for (const file of globSync('_next/static/**/*', { cwd: exported })) {
    const from = path.join(exported, file);
    if (statSync(from).isFile() && !file.endsWith('.js')) staged.set(`/${file.split(path.sep).join('/')}`, readFileSync(from));
  }
  for (const page of pages) staged.set(`/components/${page.slug}.md`, twinOf(page, setup));
  const names = ['components', ...pages.map((page) => `components/${page.slug}`)];
  for (const name of names) staged.set(`/${name}.html`, still(readFileSync(path.join(exported, `${name}.html`), 'utf8')));

  const read = (/** @type {string} */ address) => {
    const body = staged.get(address);
    if (body !== undefined) return Buffer.from(body);
    const file = path.join(out, address);
    return existsSync(file) ? readFileSync(file) : null;
  };
  const onlyRead = new Set(parts.filter((one) => one.spec.family === 'foundations').map((one) => `components/${one.slug}`));
  const budget = (/** @type {string} */ name) => (name === 'components' ? BUDGETS.list : onlyRead.has(name) ? BUDGETS.reading : BUDGETS.part);
  const checked = names.map((name) => ({ name, ...faults(String(staged.get(`/${name}.html`)), read, budget(name)) }));
  const wrong = checked.flatMap((one) => one.faults.map((fault) => `/${one.name}: ${fault}`));
  if (wrong.length) throw new Error(`${wrong.length} faults in the pages:\n  ${wrong.slice(0, 20).join('\n  ')}`);

  for (const [address, body] of staged) {
    const file = path.join(out, address);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, body);
  }
  const largest = checked.reduce((a, b) => (b.bytes > a.bytes ? b : a));
  const smallest = checked.reduce((a, b) => (b.bytes < a.bytes ? b : a));
  return `${names.length} pages with their twins and llms.txt; the lightest /${smallest.name}, ${smallest.bytes} bytes in ${smallest.requests} requests, the heaviest /${largest.name}, ${largest.bytes} in ${largest.requests}`;
}
