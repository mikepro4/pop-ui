// What the site and the README tell an application to import, against the package as it is built. Every name in code on those
// pages is one of three things: given by the entry it is said to come from, a member of something that is given (a prop, a
// field, an option), or a word of the language they are written in. A name that lives only in the sources fails here.
//
// Run after `npm run build`, as every check of dist/.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, globSync, readFileSync } from 'node:fs';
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
