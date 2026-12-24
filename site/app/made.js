// What the build wrote before the pages (pages.mjs): the parts, their pages' words, the name of the first script.
import { readFileSync } from 'node:fs';
import path from 'node:path';

/** @returns {{ firstScript: string, parts: import('../src/sections.ts').Part[], pages: import('../src/sections.ts').Page[], stages: Record<string, import('../stages.mjs').Staged> }} */
export const made = () => JSON.parse(readFileSync(path.join(process.cwd(), '.made', 'pages.json'), 'utf8'));
