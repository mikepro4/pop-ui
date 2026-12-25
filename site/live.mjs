// The scripts of what is live on the first page, on the wall of parts and in the search, each built as a graph of modules in small
// files, so that a page asks for what it shows and no more. They stand under /js/, each named by a hash of what it holds.
//
//   home-client   the first page: its islands, each a file asked for when a reader is near it
//   search        the command palette over the pages, asked for at its first press
//   wall-client   the wall (/components): the parts of its tiles, in packs of neighbours. A graph of its own: where every part
//                 of the package is in it, what two parts share is no longer only what they need
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { alias, BUNDLE, sheetsFor } from './stages.mjs';

const here = path.dirname(import.meta.filename);
const styles = path.join(here, '..', 'src', 'styles');
export const TARGET = ['chrome120', 'edge120', 'firefox121', 'safari17.2'];

export const hash = (/** @type {string} */ text) => createHash('sha256').update(text).digest('hex').slice(0, 10);

/**
 * One sheet: `before`, then the parts' own sheets but for those every page has, over the same layers, then `after`; the last
 * two are files of site/src.
 * @param {readonly string[]} parts @param {string} [name] @param {string} [before] @param {string} [after]
 */
export async function sheetWith(parts, name = 'components/stage', before, after) {
  const own = readFileSync(path.join(here, 'src', 'pages.css'), 'utf8');
  const files = parts.filter((file) => !own.includes(`/styles/${file}"`));
  const contents = [...(before ? [`../../site/src/${before}`] : []), ...files.map((file) => `./${file}`), ...(after ? [`../../site/src/${after}`] : [])].map((file) => `@import "${file}";`).join('\n');
  const made = await build({ stdin: { contents, resolveDir: styles, loader: 'css' }, bundle: true, minify: true, write: false, target: TARGET, logLevel: 'warning' });
  const text = made.outputFiles[0]?.text ?? '';
  return { address: `/${name}-${hash(text)}.css`, text };
}

/** The first page's islands, for its sheet: every class they draw with. */
const HOME = ['EditorPicture } from "./src/home-editor.ts', 'EditorLayers } from "./src/home-layers.ts', 'EditorValues } from "./src/home-values.ts', 'EditorTime } from "./src/home-timeline.ts', 'Scrub } from "./src/home-scrub.ts', 'Curve } from "./src/home-curve.ts', 'KeyIt } from "./src/home-key.ts'].map((one) => `export { ${one}";`).join('\n');
export const homeSheet = async () => sheetWith(await sheetsFor(HOME), 'home', 'pages.css', 'home.css');

/** A script of the site's own in one file, that brings everything with it. @param {string} file @param {Record<string, string>} [define] */
export async function bundled(file, define = {}) {
  const made = await build({ ...BUNDLE, define: { ...BUNDLE.define, ...Object.fromEntries(Object.entries(define).map(([name, value]) => [name, JSON.stringify(value)])) }, external: ['/js/*'], format: 'iife', entryPoints: [path.join(here, 'src', file)], minify: true, write: false, legalComments: 'none', target: TARGET });
  const text = made.outputFiles[0]?.text ?? '';
  return { address: `/${path.basename(file).replace(/\.tsx?$/, '')}-${hash(text)}.js`, text };
}

/** Where each name an entry of the package gives is written: the entry's file, and the names with their own files. */
const NAMES = new Map(Object.values(alias).map((file) => [file, new Map([...readFileSync(file, 'utf8').matchAll(/^export (?:type )?\{([^}]*)\} from '([^']+)'/gm)].flatMap(([, names = '', from = '']) => names.split(',').map((name) => /** @type {const} */ ([name.trim().replace(/^type /, ''), path.join(path.dirname(file), from)]))))]));

/**
 * Brings what a page's own code names from an entry of the package out of the file it is written in. Parted into chunks, an entry
 * would otherwise carry to each page what any other page names of it.
 */
function straight(/** @type {string} */ code, /** @type {string} */ dir) {
  return code.replace(/^import (type )?\{([^}]*)\} from '([^']+)';/gm, (whole, type, /** @type {string} */ names, /** @type {string} */ from) => {
    const known = NAMES.get(from.startsWith('.') ? path.join(dir, from) : alias[from] ?? '');
    if (type || !known?.size) return whole;
    return names.split(',').map((one) => one.trim()).filter((one) => one && !one.startsWith('type ')).map((one) => {
      const file = known.get(one.split(' ')[0] ?? '');
      return `import { ${one} } from '${file ?? from}';`;
    }).join(' ');
  });
}

/**
 * What a page's scripts may weigh as it opens, gzipped, beside React's own: the first page with the picture of its editor, and
 * the wall with the parts a reader sees at once.
 */
export const LIVE = { home: 90_000, wall: 140_000 };

/**
 * One graph. `packs` are the wall's tiles, by the names of their stages, as they are asked for together.
 * @param {readonly string[]} names  the files of site/src a page asks for, without their endings
 * @param {readonly (readonly string[])[]} [packs]
 */
export async function buildLive(names, packs = []) {
  const made = await build({
    ...BUNDLE, external: [], minify: true, write: false, splitting: true, metafile: true, legalComments: 'none', target: TARGET,
    entryPoints: Object.fromEntries(names.map((name) => [name, path.join(here, 'src', `${name}.ts`)])),
    outdir: path.join(here, 'js'), entryNames: '[name]-[hash]', chunkNames: '[name]-[hash]',
    plugins: [{
      name: 'site',
      setup(all) {
        all.onLoad({ filter: /[\\/]site[\\/](?:src|stages)[\\/][^\\/]+\.tsx?$/ }, ({ path: file }) => ({ contents: straight(readFileSync(file, 'utf8'), path.dirname(file)), loader: file.endsWith('x') ? 'tsx' : 'ts' }));
        all.onResolve({ filter: /^packs(?:\/\d+)?$/ }, ({ path }) => ({ path, namespace: 'packs' }));
        all.onLoad({ filter: /./, namespace: 'packs' }, ({ path: name }) => {
          const pack = packs[Number(name.split('/')[1])];
          return {
            resolveDir: here, loader: 'js',
            contents: pack
              ? pack.map((slug, i) => `import p${i} from './stages/${slug}.tsx';`).join('\n') + `\nexport default { ${pack.map((slug, i) => `${JSON.stringify(slug)}: p${i}`).join(', ')} };`
              : `export default [${packs.map((_, i) => `() => import('packs/${i}')`).join(', ')}];`,
          };
        });
      },
    }],
  });
  /** @type {Map<string, string>} */
  const files = new Map(made.outputFiles.map((one) => [`/js/${path.basename(one.path)}`, one.text]));
  /** Each output with what it brings at once, and what each entry point or lazy piece is in. */
  const outputs = new Map(Object.entries(made.metafile.outputs).map(([file, one]) => [`/js/${path.basename(file)}`, one]));
  /** A file with everything it asks for as it runs. @param {string} address @returns {Set<string>} */
  const whole = (address, seen = new Set()) => {
    if (seen.has(address)) return seen;
    seen.add(address);
    for (const one of outputs.get(address)?.imports ?? []) if (one.kind === 'import-statement') whole(`/js/${path.basename(one.path)}`, seen);
    return seen;
  };
  const at = (/** @type {string} */ from) => {
    const found = [...outputs].find(([, one]) => one.entryPoint?.endsWith(from));
    if (!found) throw new Error(`${from} is no piece of the live scripts`);
    return found[0];
  };
  /** What pieces weigh together, gzipped as they are sent: React and the rest of what runs them, and what is of the package and of the site. */
  const weigh = (/** @type {readonly string[]} */ ...pieces) => {
    const all = new Set(pieces.flatMap((one) => [...whole(at(one))]));
    let react = 0;
    let own = 0;
    for (const address of all) {
      const bytes = gzipSync(files.get(address) ?? '', { level: 9 }).length;
      const inputs = Object.entries(outputs.get(address)?.inputs ?? {});
      const of = inputs.reduce((sum, [, one]) => sum + one.bytesInOutput, 0) || 1;
      const its = inputs.reduce((sum, [file, one]) => sum + (/node_modules\/(?:react|react-dom|scheduler)\//.test(file) ? one.bytesInOutput : 0), 0);
      react += (bytes * its) / of;
      own += (bytes * (of - its)) / of;
    }
    return { own: Math.round(own), react: Math.round(react), files: all.size };
  };
  /** @param {string} name */
  const asked = (name) => at(`src/${name}.ts`);
  /** What a page asks for before its script runs, so that it does not wait for one after another. */
  const preload = (/** @type {string} */ name) => [...whole(asked(name))].filter((one) => one !== asked(name)).map((one) => `<link rel="modulepreload" href="${one}"/>`);
  return { files, asked, preload, weigh };
}

/**
 * A timeline as it is drawn here has lanes of the width it takes before it has measured any. This writes on its sheet what does
 * not depend on a width (its length, its moment, the seconds between two ticks), by which the page's own sheet lays it out until
 * it runs (`doc-waits`, pages.css). `values` are what its rows read at that moment, which only a live one writes.
 * @param {string} html @param {Readonly<Record<string, string>>} [values]
 */
export function settled(html, values = {}) {
  return html
    .replace(/(class="pu-timeline__sheet"[^>]*? style="[^"]*--pu-timeline-pps:([\d.]+)px[^"]*)("[\s\S]*?)(?=class="pu-timeline__sheet"|$)/g, (_, head, pps, rest) => {
      const [, length = '1', at = '0'] = /class="pu-timeline__ruler"[^>]*aria-valuemax="([\d.]+)"[^>]*aria-valuenow="([\d.]+)"/.exec(rest) ?? [];
      const tick = /transparent 1px ([\d.]+)px\)/.exec(rest)?.[1];
      return `${head};--still-length:${length};--still-at:${at};--still-tick:${tick ? Number(tick) / Number(pps) : 1}${rest}`;
    })
    .replace(/data-pu-name="([^"]*)"[^>]*? style="/g, (whole, name) => (values[name] ? `${whole}--still-value:'${values[name]}';` : whole));
}
