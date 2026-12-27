// What the build wrote before the pages (pages.mjs): the parts, their pages' words, the name of the first script.
import { readFileSync } from 'node:fs';
import path from 'node:path';

/**
 * @returns {{
 *   firstScript: string, reader: string, install: string, livesSheet: string, parts: import('../src/sections.ts').Part[], pages: import('../src/sections.ts').Page[],
 *   foundations: import('../src/foundations.ts').Foundation, tokens: import('../src/foundations-page.ts').TokenList, contracts: import('../src/contracts.ts').Contracts, drawn: Record<string, string>, wall: Record<string, import('../src/wall-page.ts').Drawn>,
 *   seen: Record<string, import('../src/wall-page.ts').Seen>, editor: import('../src/editor-page.ts').EditorPageProps, start: import('../src/start-page.ts').StartPageProps,
 *   releases: import('../src/changelog.ts').Release[], released: string, byName: Record<string, string>, stages: Record<string, import('../stages.mjs').Staged>
 * }}
 */
export const made = () => JSON.parse(readFileSync(path.join(process.cwd(), '.made', 'pages.json'), 'utf8'));
