// Holds what is written of each part (`<part>.spec.ts`, beside its code) to the code as it is built: every name an
// entry gives belongs to one spec, and every declaration a spec shows is the code's own, comments and all. So a change
// to a part's API that leaves its spec as it was fails here, with the place where the two part ways; `npm run specs`
// writes the changed declarations into the specs. How the two are read and compared is scripts/specs.mjs.
//
// Run after `npm run build`, as every check of dist/.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { globSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { compared, dist, given, homeOf, modules, owner, partsTable, root, specs, stillWeighs, TABLE, typesOf, weighed } from '../specs.mjs';
import { declarationsIn } from '../words.mjs';
import { loadSheets, readSheet } from '../styles/css.ts';

test('every name the package gives belongs to one spec, and every spec names only what is given', () => {
  const seen = new Map();
  for (const { file, spec } of specs)
    for (const name of spec.exports) {
      assert.ok(given.has(name), `${file}: the package gives no ${name}`);
      assert.ok(!seen.has(name), `${name} is in ${seen.get(name)} and in ${file}`);
      seen.set(name, file);
    }
  // The icons are drawn from one list and told of together, by the spec of Icons. A name the draft entry still gives of what is
  // called otherwise now is told of under that.
  const missing = [...given].filter(([name, home]) => !seen.has(name) && !home?.startsWith('icons/icons#') && !seen.has(home?.split('#')[1] ?? '')).map(([name]) => name);
  assert.deepEqual(missing, [], 'given by the package and in no spec: add each to `exports` and its declaration to `api`');
});

test('every spec stands beside the code of its part, and says the entry its first name is given by', () => {
  for (const { file, spec } of specs) {
    const [first] = spec.exports;
    if (!first || spec.entry === '/styles.css') continue;
    const entry = spec.entry.slice(1);
    const text = readFileSync(path.join(dist, entry, 'index.d.ts'), 'utf8');
    assert.match(text, new RegExp(`\\b${first}\\b`), `${file}: ${first} is not given by ${spec.entry}`);
  }
  assert.equal(new Set(specs.map((one) => path.basename(one.file))).size, specs.length, 'the file’s name is the page’s address: no two alike');
});

test('every declaration a spec shows is the code’s, comments and all', () => {
  /** @type {string[]} */
  const wrong = [];
  for (const { file, spec } of specs) {
    const all = compared(spec);
    for (const name of spec.exports) if (!all.some(({ one }) => one.name === name)) wrong.push(`${file}: ${name} is not declared in api`);
    for (const { one, differs } of all) {
      if (one.exported && !spec.exports.includes(one.name)) wrong.push(`${file}: ${one.name} is shown as exported and is not in exports`);
      if (differs) wrong.push(`${file}: ${one.name}: ${differs}`);
    }
  }
  assert.deepEqual(wrong, [], `mend them by npm run specs, and read what it wrote:\n${wrong.join('\n')}`);
});

test('every type a spec’s declarations name is shown there, or it says whose page shows it', () => {
  /** @type {string[]} */
  const wrong = [];
  for (const { file, spec } of specs) {
    const api = typesOf(spec);
    const shown = declarationsIn(api);
    const react = new Map((/^import type \{([^}]*)\} from 'react';/m.exec(api)?.[1] ?? '').split(',').map((one) => /** @type {[string, string]} */ ([one.trim().split(/\s+as\s+/).at(-1), `react#${one.trim().split(/\s+as\s+/)[0]}`])));
    const elsewhere = new Map([...api.matchAll(/^\/\/ (.+): see (.+)\.$/gm)].flatMap(([, names = '', whose = '']) => names.split(', ').map((name) => /** @type {const} */ ([name, whose]))));
    for (const [name, whose] of elsewhere) if (owner.get(name) !== whose) wrong.push(`${file}: ${name} is on the page of ${owner.get(name) ?? 'no part'}, not of ${whose}`);
    const own = new Set(shown.map((one) => one.name));
    for (const one of shown)
      one.words.forEach((word, i) => {
        if (!/^[A-Z][\w$]*$/.test(word) || own.has(word) || elsewhere.has(word)) return;
        const before = one.words[i - 1];
        // A member of something else, a member's own name, a parameter of a type, or one of the language's own.
        if (before === '.' || one.words[i + 1] === ':' || one.words[i + 1] === '?') return;
        const homes = homesOf(one.name, word);
        if (react.has(word) ? homes.includes(react.get(word) ?? '') : !given.has(word) && !homes.length) return;
        wrong.push(`${file}: ${one.name} names ${word}, which is neither shown nor said to be elsewhere`);
      });
  }
  assert.deepEqual([...new Set(wrong)], []);
});

/** Where `word` comes from, for every module that declares `name` and knows the word as a thing of the package or of React. */
function homesOf(/** @type {string} */ name, /** @type {string} */ word) {
  return [...modules].filter(([, one]) => one.said.some((said) => said.name === name)).flatMap(([module]) => homeOf(module, word) ?? []);
}

test('what a stylesheet’s spec shows is what the stylesheets say, and every token named is one of theirs', () => {
  const sheets = loadSheets();
  // A theme is shown by what a page writes for it. Left out is what the sheet says for its own sake: that a light part of a dark
  // page is light, what the parts find out where a page says nothing, and that the root's own weighs nothing.
  const written = (/** @type {readonly string[]} */ where) => where.join(' > ').replaceAll(':where(:not([data-theme="light"]))', '').replace(/,\s*:root:where\(\[data-pu-theme.*$/s, '').replaceAll(':where(:root)', ':root');
  const key = (/** @type {readonly string[]} */ where, /** @type {string} */ prop) => `${written(where)} { ${prop} }`.replace(/\s+/g, ' ').replace(/ ?, ?/g, ', ');
  /** @type {Map<string, Set<string>>} */
  const say = new Map();
  /** @type {Set<string>} */
  const tokens = new Set();
  for (const block of sheets.flatMap((sheet) => sheet.blocks))
    for (const { prop, value } of block.decls) {
      const at = key(block.path, prop);
      say.set(at, (say.get(at) ?? new Set()).add(value));
      if (prop.startsWith('--')) tokens.add(prop);
    }
  // A property that a part's script writes, or only reads with a default, is in no rule: it is in the text all the same.
  const everything = sheets.map((sheet) => sheet.text).join('\n') + globSync('**/*.js', { cwd: dist }).map((one) => readFileSync(path.join(dist, one), 'utf8')).join('\n');
  /** @type {string[]} */
  const wrong = [];
  for (const { file, spec } of specs) {
    // `--pu-kind-*` names every one that begins so.
    for (const token of spec.tokens) if (!tokens.has(token) && !(token.endsWith('*') ? [...tokens].some((one) => one.startsWith(token.slice(0, -1))) : everything.includes(token))) wrong.push(`${file}: no ${token}`);
    if (spec.entry !== '/styles.css') continue;
    const css = spec.exports.length ? spec.api.slice(0, spec.api.indexOf('/* And from')) : spec.api;
    const blocks = readSheet(file, css).blocks;
    assert.ok(blocks.length, `${file} shows its rules`);
    for (const block of blocks)
      for (const { prop, value } of block.decls) {
        const said = say.get(key(block.path, prop));
        if (!said?.has(value)) wrong.push(`${file}: ${key(block.path, prop)} is ${said ? [...said].join(' or ') : 'nowhere'}, not ${value}`);
      }
  }
  assert.deepEqual(wrong, [], wrong.join('\n'));
});

test('every spec says what its part weighs', async () => {
  const weights = await weighed();
  const wrong = specs.filter(({ file, spec }) => !stillWeighs(spec.size, weights.get(file))).map(({ file, spec }) => `${file}: it says ${spec.size}, and the part weighs ${weights.get(file)}`);
  assert.deepEqual(wrong, [], `npm run specs writes them:\n${wrong.join('\n')}`);
});

test('the README’s table says of every part whether it is settled or a draft', () => {
  assert.equal(TABLE.exec(readFileSync(path.join(root, 'README.md'), 'utf8'))?.[0], partsTable(), 'npm run specs writes it');
});

test('nothing written of a part goes into the package', () => {
  assert.deepEqual(globSync('**/*spec*', { cwd: dist }).filter((one) => /(?:^|[./\\])spec\./.test(one)), []);
});
