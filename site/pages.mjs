// The pages of the parts: from each spec (`src/**/<part>.spec.ts`) its page, the page's Markdown twin and its line in
// llms.txt, put into site/out beside the first page.
//
//   components.html                           the wall of parts: each drawn here, and live when a reader is near (src/wall-page.ts)
//   components/<part>.html                    exported by Next (site/app), every word in the HTML
//   foundations.html, foundations/tokens.html every token of the package's styles, shown
//   contracts.html                            what an application must know, with a few of its rules live
//   changelog.html, changelog/<release>.html  CHANGELOG.md, by release
//   start.html                                the first steps, with a first panel live (examples/first-panel)
//   agents.html, start.md                     how POP UI is given to a coding agent, and what that reads first
//   editor.html, editor/alone.html            an editor in one file, live, and the file (examples/one-file-editor)
//   <page>.md, llms.txt                       the same words for a program
//   r/registry.json, r/<part>.json            every part that can be tried, for shadcn's command, and that editor (src/registry.ts)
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
// All of it is made to one side and read through (`faults`) before any of it goes into `out`. A page over its budget, one that
// asks a search to leave it out, one with a word left unfilled, or one that cannot be made at all is left out alone, and named: the
// others go out with no link to it (`sift`). One of `NEEDED`, or more than a tenth of them all, stops the whole.
import { spawnSync } from 'node:child_process';
import { existsSync, globSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliCompressSync } from 'node:zlib';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { gateHover } from '../scripts/styles/hover.mjs';
import { changelogTwin, pagesByName, readChangelog, RELEASED, releaseTwin } from './src/changelog.ts';
import { contractsOf } from './src/contracts.ts';
import { EDITOR, editorTwin, ITEM } from './src/editor-page.ts';
import { firstScript } from './src/first-script.ts';
import { FOUNDATIONS, TOKENS_LEAD, TOKENS_NAME, tokensByPart } from './src/foundations.ts';
import { LIVES } from './src/lives.ts';
import { PartPage } from './src/part-page.ts';
import { hung } from './src/wall-page.ts';
import { TILES } from './src/wall-tiles.ts';
import { linked } from './src/link.ts';
import { pageOf, SITE } from './src/sections.ts';
import { buildLive, bundled, hash, LIVE, settled, sheetWith } from './live.mjs';
import { itemFor, itemOf, registryFiles } from './src/registry.ts';
import { editorFiles, readEditor, readStart, startFiles } from './editor.mjs';
import { readStages, SEEN, sheetsFor, sheetsOf, startCode, withOf } from './stages.mjs';
import { readSetup } from './src/specs.ts';
import { agentsTwin, startOf } from './src/start.ts';
import { contractsTwin, foundationTwin, install, llmsOf, tokensTwin, twinOf } from './src/twin.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const made = path.join(here, '.made');
const exported = path.join(here, '.pages');

/**
 * What a page may cost on its first load, compressed as the server sends it: one that is only read (a foundation), a
 * part's own, which has room left for the part itself, and the list of them all. The typeface is held to a weight of its own
 * (typeface.mjs): it is one file for the whole site, kept a year.
 */
export const BUDGETS = {
  reading: { bytes: 150_000, requests: 20 },
  /** The heaviest is the editor of a look: the colour's picker, a gradient's stops, a list of shadows and their rows. */
  part: { bytes: 310_000, requests: 30 },
  /** One that needs the page's whole width is several parts in one: the curves are a timeline and a curve editor. */
  wide: { bytes: 350_000, requests: 30 },
  list: { bytes: 450_000, requests: 40 },
  /** The editor in one file: a canvas, layers, a timeline, an easing's library and an inspector, all of it live. */
  editor: { bytes: 400_000, requests: 20 },
};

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
  if (/<meta name="robots"/.test(html)) out.push('it asks a search to leave it out');
  if (!/<meta property="og:title" content="[^"]+"\/>.*<meta property="og:image" content="[^"]+"\/>/.test(html)) out.push('a link to it shows nothing of it');
  if (/<script(?![^>]*\bsrc=)[^>]*>/.test(html)) out.push('a script stands in the page');
  if (/<(?:script|img|iframe|video|audio|source|form)\b[^>]*\b(?:src|action)="(?!\/(?!\/))/.test(html)) out.push('it asks another address for something');
  if (/<(?:img(?![^>]*\bsrc="\/editor-(?:light|dark)-[^"]+\.webp")|video|audio|iframe)\b/.test(html)) out.push('it holds a picture or a frame');
  const words = html.replace(/<pre[\s\S]*?<\/pre>|<code[\s\S]*?<\/code>|<script[\s\S]*?<\/script>|<[^>]+>/g, ' ');
  const unfilled = /\bundefined\b|\[object Object\]|\{\{|\bTODO\b|\bNaN\b(?!:)/.exec(words);
  if (unfilled) out.push(`it says “${unfilled[0]}”`);
  const unsure = /\b(?:an estimate|to tune|TODO|not yet:)/i.exec(html);
  if (unsure) out.push(`it says of itself “${unsure[0]}”: the number the code has, or nothing`);
  let bytes = brotliCompressSync(html).length;
  const files = asked(html);
  for (const file of files) {
    const body = file.startsWith('/') && !file.startsWith('//') ? read(file) : null;
    if (!body) out.push(`it asks for ${file}, which the site does not have`);
    else if (!file.endsWith('.woff2')) bytes += weight(body);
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

const reason = (/** @type {unknown} */ error) => (error instanceof Error ? error.message : String(error));

/**
 * A text with no link to the pages left out: the words stay, and lead nowhere. It is the page, what Next holds of the page in a
 * script (the two must be alike when a stage begins), or the page's Markdown.
 * @param {string} text @param {Iterable<string>} left
 */
export function unlinked(text, left) {
  for (const name of left) {
    const to = `/${name.replaceAll('.', '\\.')}(?:\\.md)?(?:#[^"\\\\)]*)?`;
    const held = `\\\\"href\\\\":\\\\"${to}\\\\"`;
    text = text
      .replace(new RegExp(`(<a\\b[^>]*?) href="${to}"`, 'g'), '$1')
      .replace(new RegExp(`,${held}|${held},?`, 'g'), '')
      .replace(new RegExp(`\\[([^\\]]*)\\]\\([^()\\s]*${to}\\)`, 'g'), '$1');
  }
  return text;
}

/** The pages the site cannot go without: /start.md and other texts write their bare addresses, which `unlinked` leaves. */
export const NEEDED = ['start', 'components', 'contracts', 'foundations', 'foundations/tokens', 'changelog', 'editor', 'editor/alone'];

/**
 * The pages that are as they should be. Each that is wrong goes into `left` with why, and the rest are made again without a
 * link to it, until nothing is wrong. One of `NEEDED` that is wrong stops the whole.
 * @template {{ name: string, faults: string[] }} Checked
 * @param {readonly string[]} names
 * @param {Map<string, string>} left
 * @param {(names: string[]) => Map<string, string | Buffer>} make  the files of those pages, by their addresses
 * @param {(name: string, files: Map<string, string | Buffer>) => Checked} check
 */
export function sift(names, left, make, check) {
  for (;;) {
    const missed = NEEDED.filter((name) => left.has(name));
    if (missed.length) throw new Error(`the site cannot go without ${missed.map((name) => `/${name}: ${left.get(name)}`).join('\n')}`);
    if (left.size > Math.max(1, names.length / 10)) throw new Error(`${left.size} of ${names.length} pages are wrong, which is no page’s own fault:\n${[...left].slice(0, 20).map(([name, why]) => `/${name}: ${why}`).join('\n')}`);
    const kept = names.filter((name) => !left.has(name));
    const before = left.size;
    const files = make(kept);
    const checked = kept.map((name) => check(name, files));
    for (const one of checked) if (one.faults.length) left.set(one.name, one.faults.join('; '));
    if (left.size === before) return { files, checked };
  }
}

/**
 * The tiles as their scripts come: a wide one by itself, small ones by the row, whose parts share most of what they are made of.
 * @param {readonly { slug: string, span: number }[]} tiles
 */
export function packed(tiles) {
  /** @type {string[][]} */
  const packs = [];
  let open = false;
  for (const { slug, span } of tiles) {
    const last = packs.at(-1);
    if (open && last && last.length < 3 && span < 3) last.push(slug);
    else packs.push([slug]);
    open = span < 3;
  }
  return packs;
}

/**
 * The parts that can be tried, read before anything is built of them: what each stage is, what is left out, and the packs the
 * wall's tiles come in.
 * @param {readonly import('./src/sections.ts').Part[]} parts
 */
export async function readParts(parts) {
  rmSync(made, { recursive: true, force: true });
  mkdirSync(made, { recursive: true });
  /** The pages that cannot be made, by their names, each with why. @type {Map<string, string>} */
  const left = new Map();
  const read = await readStages(parts, left);
  const packs = packed(hung(parts).flatMap(({ tiles }) => tiles.flatMap(({ part, tile }) => (read.stages.has(part.slug) && !tile.still ? [{ slug: part.slug, span: tile.span }] : []))));
  return { ...read, parts, left, packs };
}

/**
 * Makes the pages and puts them into `out`, but for those that cannot be made, which it gives back with why; or throws and
 * leaves `out` as it was.
 */
export async function addPages(/** @type {string} */ out, /** @type {Awaited<ReturnType<typeof readParts>>} */ { parts, left, stages, Stage, Standing, drawn: standing, packs }, /** @type {{ address: string, text: string }} */ reader, /** @type {string} the picture of a link */ picture, type = '') {
  const next = path.join(here, 'node_modules', 'next', 'dist', 'bin', 'next');
  if (!existsSync(next)) throw new Error('the pages need the site’s own packages: npm ci --prefix site');
  const setup = readSetup();
  const script = `/first-${hash(firstScript)}.js`;

  rmSync(exported, { recursive: true, force: true });
  /** @type {Map<string, string>} */
  const twins = new Map();
  // Each is drawn once here, so that one that throws is known by its name: Next would end with it, and make none.
  const pages = parts.flatMap((part) => {
    const name = `components/${part.slug}`;
    if (left.has(name)) return [];
    try {
      const stage = stages.get(part.slug);
      const page = pageOf(part, parts, stage && startCode(stage), SEEN[part.slug]);
      twins.set(name, twinOf(page, setup));
      renderToString(createElement(PartPage, { page, stage: stage && createElement(Stage, { name: page.name, ...stage, part: /** @type {import('react').ComponentType} */ (standing.get(part.slug)) }) }));
      return [page];
    } catch (error) {
      left.set(name, `it cannot be drawn: ${reason(error)}`);
      stages.delete(part.slug);
      return [];
    }
  });
  const tokens = { name: TOKENS_NAME, lead: TOKENS_LEAD, parts: tokensByPart(parts) };
  const contracts = contractsOf(setup);
  const releases = readChangelog();
  const lives = await bundled('lives-client.ts');
  const livesSheet = await sheetWith(await sheetsFor(`export { LIVES } from './src/lives.ts';`), 'lives');
  const drawn = Object.fromEntries(Object.entries(LIVES).map(([id, Live]) => [id, renderToString(createElement(Live), { identifierPrefix: `${id}-` })]));
  // The wall: every part that can be tried, as it stands before it runs.
  const live = await buildLive(['wall-client'], packs);
  // What is near a reader who has just come: the first two packs.
  const opens = live.weigh('src/wall-client.ts', ...packs.slice(0, 2).map((_, i) => `packs/${i}`)).own;
  if (opens > LIVE.wall) throw new Error(`the wall opens with ${opens} bytes of scripts, over ${LIVE.wall}`);
  const packOf = new Map(packs.flatMap((pack, i) => pack.map((slug) => /** @type {const} */ ([slug, i]))));
  /** @type {Record<string, import('./src/wall-page.ts').Drawn>} */
  const wall = Object.fromEntries([...stages].map(([slug, stage]) => {
    const own = withOf(stage);
    // ⌘ K is the page's own here, as any key a part would bind at the window.
    const start = { ...own, start: { ...own.start, ...TILES[slug]?.given } };
    const part = /** @type {import('react').ComponentType} */ (standing.get(slug));
    const pack = packOf.get(slug);
    return [slug, { html: settled(renderToString(createElement(Standing, { ...start, part }), { identifierPrefix: `${slug}-` })), with: start, ...(pack === undefined ? {} : { pack }), ...(stage.wide ? { wide: true } : {}), ...(stage.width ? { width: stage.width } : {}), ...(stage.height ? { height: stage.height } : {}) }];
  }));
  const wallSheet = await sheetWith(await sheetsFor([...stages.keys()].map((slug, i) => `export { default as p${i} } from './stages/${slug}.tsx';`).join('\n')), 'wall', undefined, 'wall.css');
  const seen = Object.fromEntries(pages.flatMap((page) => (page.seen ? [[page.slug, page.seen]] : [])));
  const editor = { ...await readEditor(parts), install: install(setup.version) };
  const { script: editorScript, sheet: editorSheet } = await editorFiles();
  const start = { ...await readStart(), install: install(setup.version) };
  const { script: startScript, sheet: startSheet } = await startFiles();
  writeFileSync(path.join(made, 'pages.json'), JSON.stringify({ firstScript: script, reader: reader.address, install: install(setup.version), parts, pages, foundations: FOUNDATIONS, tokens, contracts, drawn, wall, seen, editor, start, livesSheet: livesSheet.address, releases, released: RELEASED, byName: pagesByName(parts), stages: Object.fromEntries(stages) }));
  // Each page brings its own part and no other.
  writeFileSync(path.join(made, 'stages.js'), `'use client';\nimport dynamic from 'next/dynamic';\nexport const STAGES = {\n${[...stages.keys()].map((slug) => `  ${JSON.stringify(slug)}: dynamic(() => import(${JSON.stringify(`../stages/${slug}.tsx`)})),`).join('\n')}\n};\n`);
  const run = spawnSync(process.execPath, [next, 'build'], { cwd: here, stdio: 'inherit', env: { ...process.env, NODE_ENV: 'production', NEXT_TELEMETRY_DISABLED: '1' } });
  if (run.status !== 0) throw new Error('Next did not build the pages');

  // To one side first: `staged` holds what will be the site's, by its path.
  /** @type {Map<string, string | Buffer>} */
  const staged = new Map([
    [script, firstScript],
    [reader.address, reader.text],
    ['/start.md', startOf(setup)],
    [lives.address, lives.text],
    [livesSheet.address, livesSheet.text],
    [wallSheet.address, wallSheet.text],
    [editorScript.address, editorScript.text],
    [editorSheet.address, editorSheet.text],
    [startScript.address, startScript.text],
    [startSheet.address, startSheet.text],
    ...live.files,
  ]);
  for (const [name, text] of /** @type {[string, string][]} */ ([
    ['foundations', foundationTwin(FOUNDATIONS)],
    ['foundations/tokens', tokensTwin(tokens)],
    ['contracts', contractsTwin(contracts)],
    ['agents', agentsTwin(setup)],
    ['editor', editorTwin(editor)],
    ['changelog', changelogTwin(releases)],
    ...releases.map((one) => [`changelog/${one.slug}`, releaseTwin(one)]),
  ])) twins.set(name, text);
  /** Where each of Next's sheets went: its hovers are held as in every other (live.mjs), and its name says what is in it now. @type {Map<string, string>} */
  const sheets = new Map();
  for (const file of globSync('_next/static/**/*', { cwd: exported })) {
    const from = path.join(exported, file);
    if (!statSync(from).isFile()) continue;
    const address = `/${file.split(path.sep).join('/')}`;
    if (!address.endsWith('.css')) {
      staged.set(address, readFileSync(from));
      continue;
    }
    const text = gateHover(readFileSync(from, 'utf8'));
    sheets.set(address, address.replace(/[^/]+$/, `${hash(text)}.css`));
    staged.set(sheets.get(address) ?? address, text);
  }
  const books = ['start', 'agents', 'editor', 'editor/alone', 'foundations', 'foundations/tokens', 'contracts', 'changelog', ...releases.map((one) => `changelog/${one.slug}`)];
  const names = ['components', ...parts.map((one) => `components/${one.slug}`), ...books];
  /** Each page as Next made it, before it is known which of the others there are. @type {Map<string, ReturnType<typeof still> & { css?: string }>} */
  const raw = new Map();
  /** @type {Set<string>} */
  const wanted = new Set();
  for (const name of names) {
    if (left.has(name)) continue;
    try {
      const page = still([...sheets].reduce((html, [from, to]) => html.replaceAll(from, to), readFileSync(path.join(exported, `${name}.html`), 'utf8')));
      const slug = name.slice('components/'.length);
      if (!stages.has(slug)) {
        raw.set(name, page);
        continue;
      }
      const css = await sheetWith(await sheetsOf(slug));
      staged.set(css.address, css.text);
      for (const file of page.files) wanted.add(file);
      raw.set(name, { ...page, css: css.address });
    } catch (error) {
      left.set(name, `it was not made: ${reason(error)}`);
    }
  }
  // Of Next's scripts only what a stage asks for goes out, with what those bring as they run (the parts' own pieces).
  for (const [address, body] of staged) if (address.startsWith('/_next/') && address.endsWith('.js')) for (const file of String(body).match(/static\/chunks\/[\w.-]+\.js/g) ?? []) if (wanted.has(address)) wanted.add(`/_next/${file}`);
  for (const address of [...staged.keys()]) if (address.startsWith('/_next/') && address.endsWith('.js') && !wanted.has(address)) staged.delete(address);

  /** These pages, with no link to one that is left out. */
  const make = (/** @type {string[]} */ kept) => {
    const files = new Map(staged);
    const items = parts.flatMap((part) => {
      const stage = left.has(`components/${part.slug}`) ? undefined : stages.get(part.slug);
      return stage ? [itemOf(part, startCode(stage), setup)] : [];
    });
    items.unshift(itemFor('registry:block', ITEM, { title: EDITOR.name, description: EDITOR.description, category: 'editor', docs: `Draw it alone in a page: it takes the height of the window. ${SITE}/editor` }, editor.code, setup));
    for (const [address, text] of registryFiles(items)) files.set(address, text);
    files.set('/llms.txt', unlinked(llmsOf(parts.filter((one) => !left.has(`components/${one.slug}`)), setup), left.keys()));
    for (const name of kept) {
      const page = raw.get(name);
      if (!page) continue;
      const twin = twins.get(name);
      if (twin !== undefined) files.set(`/${name}.md`, unlinked(twin, left.keys()));
      // The editor alone is the same as in its page, which is the one to be found.
      const html = linked(unlinked(page.html, left.keys()), name === 'editor/alone' ? '/editor' : `/${name}`, picture);
      const head = (/** @type {string} */ more) => files.set(`/${name}.html`, html.replace('</head>', () => `${type}${more}</head>`));
      // The examples of the contracts are live, but by one small file: they are not Next's.
      if (name === 'components') head(`<link rel="stylesheet" href="${wallSheet.address}"/>${live.preload('wall-client').join('')}<script type="module" src="${live.asked('wall-client')}"></script>`);
      else if (name === 'start') head(`<link rel="stylesheet" href="${startSheet.address}"/><meta name="later" content="${startScript.address}"/>`);
      else if (name.startsWith('editor')) head(`<link rel="stylesheet" href="${editorSheet.address}"/><meta name="later" content="${editorScript.address}"/>`);
      else if (!page.css) head(name === 'contracts' ? `<meta name="later" content="${lives.address}"/>` : '');
      else {
        const inline = unlinked(page.inline, left.keys());
        const own = `/${name}-${hash(inline)}.js`;
        files.set(own, inline);
        head(`<link rel="stylesheet" href="${page.css}"/><meta name="later" content="${[own, ...page.files].join(' ')}"/>`);
      }
    }
    return files;
  };
  /** What stands at an address, the same bytes each time so that they are weighed once. @type {Map<string, { of: string | Buffer | undefined, body: Buffer | null }>} */
  const had = new Map();
  const readIn = (/** @type {ReadonlyMap<string, string | Buffer>} */ files) => (/** @type {string} */ address) => {
    const of = files.get(address);
    const known = had.get(address);
    if (known && known.of === of) return known.body;
    const file = path.join(out, address);
    const body = of !== undefined ? Buffer.from(of) : existsSync(file) ? readFileSync(file) : null;
    had.set(address, { of, body });
    return body;
  };
  const onlyRead = new Set([...books, ...parts.filter((one) => one.spec.family === 'foundations' && !stages.has(one.slug)).map((one) => `components/${one.slug}`)]);
  const budget = (/** @type {string} */ name) => (name === 'components' ? BUDGETS.list : name.startsWith('editor') ? BUDGETS.editor : onlyRead.has(name) ? BUDGETS.reading : stages.get(name.slice('components/'.length))?.wide ? BUDGETS.wide : BUDGETS.part);
  const { files, checked } = sift(names, left, make, (name, files) => {
    const read = readIn(files);
    const html = String(files.get(`/${name}.html`));
    const found = faults(html, read, budget(name));
    // Every link of a page leads to a page of the site, and to a place in it that is there.
    for (const href of new Set([...html.matchAll(/<a\b[^>]*? href="([/#][^"]*)"/g)].map(([, href = '']) => href))) {
      const [to = '', place] = href.split('#');
      const at = to || `/${name}`;
      const body = files.get(`${at}.html`) ?? (at === '/' ? read('/index.html') : read(at));
      if (!body) found.faults.push(`it leads to ${at}, which the site does not have`);
      else if (place && !String(body).includes(` id="${place}"`)) found.faults.push(`it leads to ${at}#${place}, which is not there`);
    }
    return { name, ...found };
  });

  for (const [address, body] of files) {
    const file = path.join(out, address);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, body);
  }
  const largest = checked.reduce((a, b) => (b.bytes > a.bytes ? b : a));
  const smallest = checked.reduce((a, b) => (b.bytes < a.bytes ? b : a));
  console.log(books.map((name) => { const one = checked.find((page) => page.name === name); return `  /${name}: ${one?.bytes} bytes in ${one?.requests} requests`; }).join('\n'));
  console.log(`  ${stages.size} of ${parts.length} parts can be tried on their own pages; ${Object.keys(SEEN).length} show nothing by themselves and say where they are seen: ${Object.keys(SEEN).join(', ')}`);
  console.log(`  /components, the wall: ${opens} bytes of its own scripts, gzipped, as it opens; ${live.weigh('src/wall-client.ts', ...packs.map((_, i) => `packs/${i}`)).own} once every part has come`);
  const says = `${checked.length} pages with their twins and llms.txt; the lightest /${smallest.name}, ${smallest.bytes} bytes in ${smallest.requests} requests, the heaviest /${largest.name}, ${largest.bytes} in ${largest.requests}`;
  return { says, left };
}
