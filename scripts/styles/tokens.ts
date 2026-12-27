// Writes src/styles/tokens.ts from the stylesheets: the name of every custom property POP UI declares, and the six
// ranges of tokens.css's table. The tests compare the file with what this would write, so it never drifts.
//
//   node scripts/styles/tokens.ts      (or npm run tokens) writes it again

import { readFileSync, writeFileSync } from 'node:fs';
import { STYLES_DIR, declared, loadSheets, readRanges } from './css.ts';

export const TOKENS_FILE = STYLES_DIR + 'tokens.ts';

/** Properties that only feed the rules that make roles (tokens.css says which): not for a consumer to read or set. (The
 *  share of a load is no such share: it is written for whoever draws it.) */
export function isInternal(name: string): boolean {
  if (name === '--pu-ready-share') return false;
  return name.startsWith('--pu-scope-') || name.endsWith('-lift') || name.endsWith('-share') || name === '--pu-cursor-now' || name.startsWith('--pu-keeps-');
}

export function tokensSource(): string {
  const names = [...declared(loadSheets())];
  const ranges = readRanges(readFileSync(STYLES_DIR + 'tokens.css', 'utf8'));
  const list = names.filter((n) => !isInternal(n)).map((n) => `  '${n}',`).join('\n');
  const internal = names.filter(isInternal).map((n) => `  '${n}',`).join('\n');
  const rangeList = ranges
    .map((r) => `  { name: '${r.name}', from: ${r.from}, below: ${r.below === null ? 'null' : r.below} },`)
    .join('\n');
  return `// Written by scripts/styles/tokens.ts from the stylesheets beside this file; do not edit it by hand. The tests fail
// when it differs from what the stylesheets declare.

/** Every custom property of POP UI's styles that is for you to read or set, in the order they first appear. */
export const TOKENS = [
${list}
] as const;

export type Token = (typeof TOKENS)[number];

/** The internal inputs (the scope's raw sizes and strengths, a theme's lifts and shares, the gesture's cursor, whether a box
 *  keeps the scroll). They only feed rules of the styles' own, and may change in any release. */
export const INTERNAL = [
${internal}
] as const;

/** The six ranges of window width (tokens.css): from \`from\` px, below \`below\` px (null: no end). */
export const RANGES = [
${rangeList}
] as const;

export type RangeName = (typeof RANGES)[number]['name'];
`;
}

if (import.meta.main) {
  writeFileSync(TOKENS_FILE, tokensSource());
  console.log(`wrote ${TOKENS_FILE}`);
}
