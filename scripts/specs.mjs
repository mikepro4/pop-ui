// What is written of each part (`<part>.spec.ts`, beside its code) against the code as it is built. scripts/dist/specs.test.mjs
// holds the two together with this; run by itself it mends the specs:
//
//   npm run build && node scripts/specs.mjs     (or npm run specs) writes into each `api` the declarations that have changed,
//                                               and into `size` what the part weighs now, where that has moved
//
// It writes what a declaration says, comments and all, and nothing else. A name new to the package, a type a declaration has
// come to name, and what a change means for the rest of the spec (its contract, its states, its keys) are a person's to write:
// the check says which names are missing.
//
// The two are compared word by word, not line by line: how a declaration is broken into lines is nobody's business.
import { globSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';
import { build } from 'esbuild';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const dist = path.join(root, 'dist');

/** @typedef {import('../src/spec.ts').Spec} Spec */
/** @typedef {{ name: string, exported: boolean, words: string[], text: string }} Said  one declaration, as its words and as it is written */
/** @typedef {{ said: Said[], from: Map<string, { module: string, name: string }> }} Module  what it declares, and where the names it imports or passes on come from */

/** @type {{ file: string, spec: Spec }[]} */
export const specs = [];
for (const file of globSync('src/**/*.spec.ts', { cwd: root }).sort()) {
  const module = await import(pathToFileURL(path.join(root, file)).href);
  specs.push({ file: file.split(path.sep).join('/'), spec: module.SPEC });
}

/** A text of declarations as words, each with where it ends: a doc comment is one word, a string is one, and so is every sign. */
function wordsOf(/** @type {string} */ text) {
  const rule = /\/\*[\s\S]*?\*\/|\/\/[^\n]*|'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`|[\w$]+|=>|\S/g;
  return [...text.matchAll(rule)]
    .filter(([word]) => !word.startsWith('//') && !word.startsWith('/* And from'))
    .map((found) => ({ word: found[0].startsWith('/*') ? found[0].replace(/\n\s*\*(?!\/)/g, '\n').replace(/\s+/g, ' ') : found[0], from: found.index, to: found.index + found[0].length }));
}

/** Its declarations. Imports and lists of exports are left to `namesFrom`. @returns {Said[]} */
export function declarationsIn(/** @type {string} */ text) {
  /** @type {Said[]} */
  const out = [];
  /** @type {string[]} */
  let now = [];
  let depth = 0;
  let start = 0;
  const words = wordsOf(text);
  words.forEach(({ word, from, to }, i) => {
    if (!now.length) start = from;
    now.push(word);
    if ('{(['.includes(word)) depth += 1;
    if ('})]'.includes(word)) depth -= 1;
    const bare = now.filter((one) => !one.startsWith('/*') && one !== 'export' && one !== 'declare');
    if (depth || (word !== ';' && !(word === '}' && /^(?:interface|namespace)$/.test(bare[0] ?? '')))) return;
    if (word === '}' && words[i + 1]?.word === ';') return;
    const at = now.findIndex((one) => /^(?:type|interface|function|const)$/.test(one));
    const named = now[at + 1];
    if (at >= 0 && bare[0] === now[at] && named && /^[\w$]+$/.test(named)) {
      out.push({ name: named, exported: now.includes('export'), words: now.filter((one, n) => !(n < at && (one === 'export' || one === 'declare'))), text: text.slice(start, to) });
    }
    now = [];
  });
  return out;
}

const place = (/** @type {string} */ from, /** @type {string} */ to) => (to.startsWith('.') ? path.posix.join(path.posix.dirname(from), to).replace(/\.js$/, '') : to);

/** @type {Map<string, Module>} */
export const modules = new Map();
for (const file of globSync('**/*.d.ts', { cwd: dist })) {
  const name = file.split(path.sep).join('/').replace(/\.d\.ts$/, '');
  const text = readFileSync(path.join(dist, file), 'utf8');
  /** @type {Module['from']} */
  const from = new Map();
  for (const [, list = '', target = ''] of text.matchAll(/^(?:import|export)\s+(?:type\s+)?\{([^}]*)\}\s+from\s+['"]([^'"]+)['"]/gm)) {
    for (const one of list.split(',').map((part) => part.trim().replace(/^type\s+/, '')).filter(Boolean)) {
      const [there = '', here = there] = one.split(/\s+as\s+/);
      from.set(here, { module: place(name, target), name: there });
    }
  }
  modules.set(name, { said: declarationsIn(text), from });
}

/** Where a name of a module is declared, followed through what it is imported from. @returns {string | null} `module#name` */
export function homeOf(/** @type {string} */ module, /** @type {string} */ name, deep = 0) {
  const here = modules.get(module);
  if (!here) return module === 'react' ? `react#${name}` : null;
  if (here.said.some((one) => one.name === name)) return `${module}#${name}`;
  const next = here.from.get(name);
  return next && deep < 10 ? homeOf(next.module, next.name, deep + 1) : null;
}

/** What each entry of the package gives: the name, and where it is declared. A name two of them give is the settled one's (the last here). */
export const given = new Map(
  ['styles/tokens', 'styles/os', 'draft', 'icons', 'lights', 'time', 'react'].flatMap((entry) => {
    const module = modules.has(`${entry}/index`) ? `${entry}/index` : entry;
    const text = readFileSync(path.join(dist, `${module}.d.ts`), 'utf8');
    if (/^export \*(?! from '\.\/icons\.js')/m.test(text)) throw new Error(`${module} passes on a whole module: it has to name what it gives`);
    const names = [...text.matchAll(/^export\s+(?:type\s+)?\{([^}]*)\}/gm)].flatMap(([, list = '']) => list.split(',').map((one) => one.trim().replace(/^type\s+/, '').split(/\s+as\s+/).at(-1) ?? '')).filter(Boolean);
    const own = (modules.get(module)?.said ?? []).filter((one) => one.exported).map((one) => one.name);
    // The icons alone are passed on as a whole.
    const icons = text.includes("from './icons.js'") ? (modules.get('icons/icons')?.said ?? []).map((one) => one.name) : [];
    return [...names, ...own, ...icons].map((name) => /** @type {const} */ ([name, homeOf(icons.includes(name) ? 'icons/icons' : module, name)]));
  }),
);

/** The spec a public name stands in. */
export const owner = new Map(specs.flatMap(({ spec }) => spec.exports.map((name) => /** @type {const} */ ([name, spec.name]))));

const text = (/** @type {readonly string[]} */ words) => words.join(' ').slice(0, 90);

/**
 * Where a spec's declaration and the code's part ways, or null. Two things may differ: a name the package gives under
 * another one than its module's own, and a constant too long to show, which is cut and says how much is left out.
 */
export function difference(/** @type {string[]} */ shown, /** @type {string[]} */ code, /** @type {string} */ module) {
  const a = shown;
  const b = [...code];
  // TypeScript writes a type it was never given a name for as import("./x").Name.
  for (let i = b.indexOf('import'); i >= 0; i = b.indexOf('import', i)) b.splice(i, 5);
  let j = 0;
  for (let i = 0; i < a.length; i += 1, j += 1) {
    const cut = /^\/\* and (\d+) more \*\/$/.exec(a[i] ?? '');
    if (cut) {
      const end = b.indexOf(']', j);
      const left = b.slice(j, end).filter((word) => word !== ',').length;
      if (left !== Number(cut[1])) return `it says ${cut[1]} more, and there are ${left}`;
      j = end - 1;
    } else if (a[i] === ':' && a[i + 1] === 'string' && b[j] === '=' && /^["']/.test(b[j + 1] ?? '') && (b[j + 1] ?? '').length > 400) {
      return a.length === i + 3 ? null : 'a long text is shown as its type alone';
    } else if (a[i] !== b[j]) {
      const same = b[j] !== undefined && /^[\w$]+$/.test(a[i] ?? '') && given.get(a[i] ?? '') === homeOf(module, b[j] ?? '');
      if (!same || !given.has(a[i] ?? '')) return `the spec: ${text(a.slice(Math.max(0, i - 4), i + 8))} … the code: ${text(b.slice(Math.max(0, j - 4), j + 8))}`;
    }
  }
  return j === b.length ? null : `the code goes on: ${text(b.slice(j))}`;
}

/**
 * Each declaration a spec shows, with the code's own of that name: `code` is null where the package has none or another
 * number of forms, and `differs` says where the two part ways.
 */
export function compared(/** @type {Spec} */ spec) {
  const shown = declarationsIn(typesOf(spec));
  return shown.map((one) => {
    const form = shown.filter((other) => other.name === one.name).indexOf(one);
    // A name given is in one place; one the package keeps to itself is looked for wherever a module declares it.
    const home = one.exported ? given.get(one.name) : null;
    const places = home ? [home] : [...modules].filter(([, module]) => module.said.some((other) => other.name === one.name)).map(([module]) => `${module}#${one.name}`);
    const found = places.flatMap((place) => {
      const [module = '', local = ''] = place.split('#');
      const code = (modules.get(module)?.said ?? []).filter((other) => other.name === local);
      const mine = code[form];
      return mine && code.length === shown.filter((other) => other.name === one.name).length ? [{ module, code: mine, differs: difference(one.words, mine.words, module) }] : [];
    });
    const best = found.find((other) => !other.differs) ?? found[0];
    return { one, module: best?.module ?? '', code: best?.code ?? null, differs: best ? best.differs : 'the code has none, or not as many forms of it' };
  });
}

/** The TypeScript of an `api`: a stylesheet's part may show its CSS first. */
export const typesOf = (/** @type {Spec} */ spec) => (spec.entry === '/styles.css' ? spec.api.slice(spec.exports.length ? spec.api.indexOf('/* And from') : spec.api.length) : spec.api);

/** A declaration of the built code as a spec shows it: two spaces a level, no `declare`, each name as the package gives it. */
function shownAs(/** @type {Said} */ code, /** @type {string} */ module, /** @type {boolean} */ exported) {
  let text = code.text
    .replace(/^export declare /gm, 'export ')
    .replace(/^declare /gm, '')
    .replace(/import\("[^"]*"\)\./g, '')
    .replace(/^(?: {4})+/gm, (spaces) => spaces.slice(spaces.length / 2));
  if (!exported) text = text.replace(/^export (?=type|interface|const|function)/m, '');
  for (const word of new Set(code.words)) {
    const home = /^[A-Za-z_$][\w$]*$/.test(word) ? homeOf(module, word) : null;
    if (!home || given.get(word) === home) continue;
    const said = [...given].find(([, one]) => one === home)?.[0];
    if (said) text = text.replace(new RegExp(`(?<![.\\w$'])${word}(?![\\w$'])`, 'g'), said);
  }
  // A list too long to show is cut after its third.
  return text.replace(/readonly \[((?:"[^"]*"(?:, )?|'[^']*'(?:, )?){12,})\]/, (_, list) => {
    const names = list.split(', ');
    return `readonly [${names.slice(0, 3).join(', ').replaceAll('"', "'")} /* and ${names.length - 3} more */]`;
  });
}

/**
 * What each part weighs: everything its spec exports that is not only a type, bundled with all of POP UI it needs, minified and
 * gzipped, React and the styles outside. By the spec's file; a spec of types or of styles alone is not in it.
 */
export async function weighed() {
  const wanted = specs.flatMap(({ file, spec }) => {
    /** @type {Map<string, string[]>} */
    const from = new Map();
    for (const name of spec.exports) {
      const home = given.get(name);
      const [module = '', local = ''] = home?.split('#') ?? [];
      const said = modules.get(module)?.said.find((one) => one.name === local);
      if (home && said && !/\b(?:type|interface)\b/.test(said.words.filter((word) => !word.startsWith('/*')).slice(0, 2).join(' '))) from.set(module, [...(from.get(module) ?? []), local === name ? name : `${local} as ${name}`]);
    }
    return from.size ? [{ file, text: [...from].map(([module, names]) => `export { ${names.join(', ')} } from ${JSON.stringify(path.join(dist, `${module}.js`))};`).join('\n') }] : [];
  });
  const made = await build({
    entryPoints: wanted.map((_, i) => ({ in: `part:${i}`, out: String(i) })),
    plugins: [
      {
        name: 'parts',
        setup(on) {
          on.onResolve({ filter: /^part:/ }, (one) => ({ path: one.path, namespace: 'part' }));
          on.onLoad({ filter: /.*/, namespace: 'part' }, (one) => ({ contents: wanted[Number(one.path.slice(5))]?.text ?? '', resolveDir: root }));
        },
      },
    ],
    outdir: dist,
    bundle: true,
    minify: true,
    write: false,
    format: 'esm',
    external: ['react', 'react-dom', 'react/*', 'react-dom/*'],
    define: { 'process.env.NODE_ENV': '"production"' },
    logLevel: 'silent',
  });
  return new Map(made.outputFiles.map((one) => /** @type {const} */ ([wanted[Number(path.basename(one.path, '.js'))]?.file ?? '', gzipSync(one.contents, { level: 9 }).length])));
}

/** Whether a weight a spec gives still says what the part weighs: a part all others stand on may change by a few bytes and not touch them all. */
export const stillWeighs = (/** @type {number | undefined} */ said, /** @type {number | undefined} */ is) => said === is || (said !== undefined && is !== undefined && Math.abs(said - is) <= is * 0.03);

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  /** As the text stands inside the backticks of a spec's file. */
  const quoted = (/** @type {string} */ text) => text.replace(/[\\`]|\$(?=\{)/g, '\\$&');
  let left = 0;
  const weights = await weighed();
  for (const { file, spec } of specs) {
    const at = path.join(root, file);
    const before = readFileSync(at, 'utf8');
    let now = before;
    for (const { one, module, code, differs } of compared(spec)) {
      if (!differs) continue;
      const old = quoted(one.text);
      if (code && now.split(old).length === 2) now = now.replace(old, () => quoted(shownAs(code, module, one.exported)));
      else {
        left += 1;
        console.log(`${file}: ${one.name} is left as it is: ${differs}`);
      }
    }
    const spoken = now !== before;
    const weighs = weights.get(file);
    if (!stillWeighs(spec.size, weighs)) now = now.replace(/^  size: \d+,\n/m, '').replace(/^};\s*$(?![\s\S])/m, () => `${weighs ? `  size: ${weighs},\n` : ''}};\n`);
    if (now === before) continue;
    writeFileSync(at, now);
    if (now !== before && !spoken) console.log(`${file}: it weighs ${weighs} now, and not ${spec.size}.`);
    else console.log(`${file}: written anew from the code. Read what changed, and say in the rest of the spec what it means.`);
  }
  if (left) process.exitCode = 1;
}
