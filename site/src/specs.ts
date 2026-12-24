// Finds what is written of the parts, for the site's build: every `<part>.spec.ts` beside its code, and what the README
// says of the package as a whole. Read as the build runs, never by a page.
import { globSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { Spec } from '../../src/spec.ts';
import type { Part } from './sections.ts';
import type { Setup } from './twin.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

/** Every part, by its name. */
export async function findParts(root = ROOT): Promise<Part[]> {
  const files = globSync('src/**/*.spec.ts', { cwd: root });
  const parts = await Promise.all(
    files.map(async (file): Promise<Part> => {
      const { SPEC } = (await import(pathToFileURL(path.join(root, file)).href).catch((error: Error) => {
        throw new Error(`${file} cannot be read: ${error.message}`);
      })) as { SPEC: Spec };
      return { slug: path.basename(file, '.spec.ts'), spec: SPEC };
    }),
  );
  return parts.sort((a, b) => a.spec.name.localeCompare(b.spec.name, 'en', { sensitivity: 'base' }));
}

/** The package in a sentence, and the rules of undo an application keeps: the README's own words, so that they are written once. */
export function readSetup(root = ROOT): Setup {
  const readme = readFileSync(path.join(root, 'README.md'), 'utf8');
  const { version } = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')) as { version: string };
  const about = readme.split('\n').find((line) => line && !line.startsWith('#'));
  const undo = /^## Undo, and words still being typed\n([\s\S]*?)(?=^## )/m.exec(readme)?.[1] ?? '';
  const rules = [...undo.replace(/```[\s\S]*?```/g, '').matchAll(/^- (.+)$/gm)].map(([, rule = '']) => rule);
  const example = /```tsx\n([\s\S]*?)\n```/.exec(undo)?.[1];
  if (!about || !rules.length || !example) throw new Error('README.md has lost its first sentence, or the rules or the example under “Undo, and words still being typed”');
  return { version, about, rules, example };
}
