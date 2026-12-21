// Writes src/styles/tokens.ts from the stylesheets: the name of every custom property POP UI declares, and the six
// ranges of tokens.css's table. The tests compare the file with what this would write, so it never drifts.
//
//   node scripts/styles/tokens.ts      (or npm run tokens) writes it again

import { readFileSync, writeFileSync } from 'node:fs';
import { STYLES_DIR, declared, loadSheets, readRanges } from './css.ts';

export const TOKENS_FILE = STYLES_DIR + 'tokens.ts';

export function tokensSource(): string {
  const names = [...declared(loadSheets())];
  const ranges = readRanges(readFileSync(STYLES_DIR + 'tokens.css', 'utf8'));
  const list = names.map((n) => `  '${n}',`).join('\n');
  const rangeList = ranges
    .map((r) => `  { name: '${r.name}', from: ${r.from}, below: ${r.below === null ? 'null' : r.below} },`)
    .join('\n');
  return `// Written by scripts/styles/tokens.ts from the stylesheets beside this file; do not edit it by hand. The tests fail
// when it differs from what the stylesheets declare.

/** Every custom property POP UI's styles declare, in the order they first appear. */
export const TOKENS = [
${list}
] as const;

export type Token = (typeof TOKENS)[number];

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
