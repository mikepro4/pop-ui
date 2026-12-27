// What the site and the README tell an application to import, against the package as it is built. Every name in code on those
// pages is one of three things: given by the entry it is said to come from, a member of something that is given (a prop, a
// field, an option), or a word of the language they are written in. A name that lives only in the sources fails here. And
// what a reader copies out of the README, the changelog and every page of docs/ compiles against the types the package brings.
//
// Run after `npm run build`, as every check of dist/.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, globSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { contractsOf } from '../../site/src/contracts.ts';
import { FOUNDATIONS } from '../../site/src/foundations.ts';
import { pageOf } from '../../site/src/sections.ts';
import { findParts, readSetup } from '../../site/src/specs.ts';
import { agentsTwin, startOf } from '../../site/src/start.ts';
import { contractsTwin, foundationTwin, llmsOf, twinOf } from '../../site/src/twin.ts';
import { RULES } from '../../src/audit/rules/rule.ts';
import { ICON_NAMES } from '../../src/icons/index.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (/** @type {string} */ file) => readFileSync(path.join(root, file), 'utf8');
const PACKAGE = '@mikepro4/pop-ui';
const bare = (/** @type {string} */ code) => code.replace(/\/\*[\s\S]*?\*\/|(?<!:)\/\/.*$/gm, '');

/** What a declaration file gives, with what it passes on. @param {string} file @returns {string[]} */
function namesOf(file) {
  const text = bare(read(file));
  return [
    ...[...text.matchAll(/export (?:type )?\{([^}]*)\}/g)].flatMap(([, names = '']) => names.split(',').map((name) => name.trim().replace(/^type /, '').split(/\s+as\s+/).at(-1) ?? '')),
    ...[...text.matchAll(/export (?:declare )?(?:const|function|type|interface|class) (\w+)/g)].map(([, name = '']) => name),
    ...[...text.matchAll(/export \* from '(\.[^']+)\.js'/g)].flatMap(([, from = '']) => namesOf(path.join(path.dirname(file), `${from}.d.ts`))),
  ].filter(Boolean);
}

/** @type {Map<string, Set<string>>} by the address an application writes */
const given = new Map();
for (const [entry, to] of Object.entries(JSON.parse(read('package.json')).exports)) {
  if (typeof to === 'string') continue;
  const address = PACKAGE + entry.slice(1);
  // Its types, and what runs: a value that is declared is there.
  const runs = Object.keys(await import(pathToFileURL(path.join(root, to.default)).href));
  given.set(address, new Set(namesOf(to.types)));
  for (const name of runs) assert.ok(given.get(address)?.has(name), `${address} gives ${name}, which its types do not say`);
}
const anywhere = new Set([...given.values()].flatMap((names) => [...names]));
const declarations = globSync('dist/**/*.d.ts', { cwd: root }).map((file) => bare(read(file))).join('\n');
const members = new Set([...declarations.matchAll(/(?<![\w.])(?:readonly )?([A-Za-z]\w*)\??(?=\s*[:(])/g)].map(([, name = '']) => name));

/** Not of the package's entries: the language's, the browser's, a file's or a shell's, and the audit's rules. */
const ELSEWHERE = new Set([...RULES, ...'rgb true dark light false null type string number void boolean unknown document activeElement blur key style aria hidden html div body env node npm install spec ts tsx css md react React dom link id undo redo from value reset theme base prefix source fixed'.split(' ')]);

/** Every import of the package in a text is of names its entry gives. @param {string} text @param {string} where */
function imports(text, where) {
  /** @type {string[]} */
  const wrong = [];
  for (const [, names = '', from = ''] of text.matchAll(/(?:import|export) (?:type )?\{([^}]*)\} from '(@mikepro4\/pop-ui[^']*)'/g))
    for (const name of names.split(',').map((one) => one.trim().replace(/^type /, '').split(/\s+as\s+/)[0] ?? '').filter(Boolean)) if (!given.get(from)?.has(name)) wrong.push(`${where}: ${from} gives no ${name}`);
  return wrong;
}

/** Every name in a text's `code` is one the package has. @param {string} text @param {string} where */
function names(text, where) {
  /** @type {string[]} */
  const wrong = [];
  for (const [, code = ''] of text.replace(/^```[\s\S]*?^```/gm, '').matchAll(/`([^`\n]+)`/g)) {
    // A variable, a colour, an address, a file or a folder of a project, a command, an attribute or a tag of a page, and what is in quotes.
    if (/^(?:--|#|@|\/|(?:app|src|components)\/|https?:|\.|:root|npm |npx |add |curl |!|pu-|pop-ui|data-|[\w-]+\.(?:md|txt|css|json|ts)$|v?\d)|=|<html/.test(code)) continue;
    for (const [name] of code.replace(/'[^']*'|"[^"]*"/g, '').matchAll(/(?<![\w-])[A-Za-z]\w{2,}(?![\w-])/g)) {
      const own = /^[A-Z]/.test(name) || /^use[A-Z]/.test(name);
      if (anywhere.has(name) || ELSEWHERE.has(name) || (!own && members.has(name))) continue;
      wrong.push(`${where}: \`${code}\`: the package gives no ${name}`);
    }
  }
  return wrong;
}

const parts = await findParts();
const setup = readSetup();
/** The pages that are not a part's, as text. @type {Record<string, string>} */
const BOOKS = { 'README.md': read('README.md'), 'docs/in-your-application.md': read('docs/in-your-application.md'), 'docs/audit.md': read('docs/audit.md'), '/foundations': foundationTwin(FOUNDATIONS), '/contracts': contractsTwin(contractsOf(setup)), '/llms.txt': llmsOf(parts, setup), '/start.md': startOf(setup), '/agents': agentsTwin(setup) };

test('every import the site and the README give is of a name that entry of the built package has', () => {
  const wrong = Object.entries(BOOKS).flatMap(([where, text]) => imports(text, where));
  for (const part of parts) {
    const { slug, spec } = part;
    const where = `/components/${slug}`;
    // Its code is its stage's where it has one, and its spec's example where it has not.
    const stage = `site/stages/${slug}.tsx`;
    wrong.push(...imports(twinOf(pageOf(part, parts, existsSync(path.join(root, stage)) ? read(stage) : spec.example), setup), where));
    // Each name of its API is where the page says it is: in the part's own entry, but for those it says another gives.
    if (spec.entry === '/styles.css') continue;
    for (const name of spec.exports) {
      const entry = PACKAGE + (part.elsewhere?.[name] ?? spec.entry);
      if (!given.get(entry)?.has(name)) wrong.push(`${where}: ${entry} gives no ${name}`);
    }
  }
  // A press on an icon copies its import.
  for (const icon of ICON_NAMES) {
    const name = `${icon.split('-').map((one) => `${one[0]?.toUpperCase()}${one.slice(1)}`).join('')}Icon`;
    if (!given.get(`${PACKAGE}/icons`)?.has(name)) wrong.push(`/foundations: no ${name}`);
  }
  assert.deepEqual(wrong, []);
});

test('every name in code among the words of those pages is one an application can have or write', () => {
  assert.deepEqual(Object.entries(BOOKS).flatMap(([where, text]) => names(text, where)), []);
  assert.deepEqual(names('Read `DURATIONS` and `useNothing()`.', 'a page').length, 2, 'a name of the sources alone is told');
});

// ------------------------------------------------------------------------------------------------ what a reader copies

/** What the fragments of a page are cut out of: the names they use, and no more of each than they ask. A block of the README is whole,
 *  as it is copied. @type {Record<string, string>} */
const CUT_FROM = {
  'CHANGELOG.md': 'export {};\n',
  'docs/in-your-application.md': `import { type Commit, TextField, useHistory, useToast, ValueRow } from '${PACKAGE}/react';
type Layer = { id: string; name: string; glow: number };
declare const layer: Layer, next: string, history: ReturnType<typeof useHistory>, toast: ReturnType<typeof useToast>;
declare const store: { has(id: string): boolean; rename(id: string, name: string): void; remove(id: string): void; add(layer: Layer): void };
declare const server: { remove(id: string): void; restore(id: string): void };
declare function choose(id: string): void;
declare function setGlow(id: string, commit: Commit<number>): void;
`,
  'docs/changelog-0.2-prereleases.md': `import { letGo, type LinkedColour, Palette, type PaletteColour } from '${PACKAGE}/draft';
import type { useHistory } from '${PACKAGE}/react';
type Doc = { colours: readonly PaletteColour[]; fills: readonly LinkedColour[] };
declare const doc: Doc, history: ReturnType<typeof useHistory>;
declare function setDoc(doc: Doc): void;
`,
};

test('what a reader copies out of the README, the changelog and docs/ compiles against the package’s own types', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'pop-ui-copied-'));
  try {
    /** @type {Record<string, number>} the blocks of each page */
    const many = {};
    for (const file of ['README.md', 'CHANGELOG.md', ...globSync('docs/*.md', { cwd: root })]) {
      // A block of a list stands as far in as its words do.
      const blocks = [...read(file).matchAll(/^( *)```tsx?\n([\s\S]*?)^\1```$/gm)].map(([, by = '', code = '']) => code.replaceAll(new RegExp(`^${by}`, 'gm'), ''));
      many[file] = blocks.length;
      blocks.forEach((code, i) => {
        // Its imports are its own, and in Next.js what holds a hook says so first.
        if (file === 'README.md' && /\buse[A-Z]\w*\(/.test(code)) assert.match(code, /^'use client';\n/, `${file}, block ${i + 1}`);
        writeFileSync(path.join(dir, `${path.basename(file, '.md')}-${i + 1}.tsx`), `${CUT_FROM[file] ?? ''}${code}`);
      });
    }
    assert.ok(Object.keys(many).length > 4 && (many['README.md'] ?? 0) > 1 && Object.keys(CUT_FROM).every((file) => many[file]), JSON.stringify(many));
    writeFileSync(path.join(dir, 'styles.d.ts'), "declare module '*.css';\n");
    const types = path.join(root, 'node_modules/@types');
    /** Where the package is once it is installed, and the file that shadcn's command puts into a project. */
    const paths = {
      ...Object.fromEntries(Object.entries(JSON.parse(read('package.json')).exports).filter(([, to]) => typeof to !== 'string').map(([entry, to]) => [PACKAGE + entry.slice(1), [path.join(root, to.types)]])),
      '@/components/pop-ui/one-file-editor': [path.join(root, 'examples/one-file-editor/editor.tsx')],
      react: [path.join(types, 'react')], 'react/*': [path.join(types, 'react/*')],
    };
    writeFileSync(path.join(dir, 'tsconfig.json'), JSON.stringify({ compilerOptions: { target: 'es2023', module: 'esnext', moduleResolution: 'bundler', lib: ['es2023', 'dom', 'dom.iterable'], jsx: 'react-jsx', strict: true, noEmit: true, skipLibCheck: true, types: [], paths }, include: ['*.ts', '*.tsx'] }));
    let said = '';
    try {
      execFileSync(process.execPath, [path.join(root, 'node_modules/typescript/bin/tsc'), '-p', dir, '--pretty', 'false'], { cwd: dir, stdio: 'pipe', encoding: 'utf8' });
    } catch (error) {
      said = /** @type {{ stdout: string }} */ (error).stdout;
    }
    // The line is the block's own.
    const before = Object.fromEntries(Object.entries(CUT_FROM).map(([file, text]) => [path.basename(file, '.md'), text.split('\n').length - 1]));
    const wrong = said.split('\n').filter(Boolean).map((line) => line.replace(/^(?:.*\/)?([\w.-]+)-(\d+)\.tsx\((\d+),/, (_, page, block, at) => `${page}.md, block ${block}, line ${Number(at) - (before[page] ?? 0)} (`));
    assert.deepEqual(wrong, []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
