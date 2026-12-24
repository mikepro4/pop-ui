// Reads the declarations of a text of TypeScript, as words: what the check of the specs (specs.mjs) compares by, and what the
// site's controls of a part are found by (site/src/props.ts). It needs nothing built.

/** @typedef {{ name: string, exported: boolean, words: string[], text: string }} Said  one declaration, as its words and as it is written */

/** A text of declarations as words, each with where it ends: a doc comment is one word, a string is one, and so is every sign. */
export function wordsOf(/** @type {string} */ text) {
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
