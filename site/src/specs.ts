// Finds what is written of the parts, for the site's build: every `<part>.spec.ts` beside its code, and what the README and docs/
// says of the package as a whole. Read as the build runs, never by a page.
import { globSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { Spec } from '../../src/spec.ts';
import type { Part } from './sections.ts';
import type { Setup } from './twin.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

/** What a module gives, by its text: what it declares itself, and what it passes on. */
function givenBy(file: string): string[] {
  const text = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\/|(?<!:)\/\/.*$/gm, '');
  return [
    ...[...text.matchAll(/^export (?:type )?\{([^}]*)\}/gm)].flatMap(([, names = '']) => names.split(',').map((name) => name.trim().replace(/^type /, '').split(/\s+as\s+/).at(-1) ?? '')),
    ...[...text.matchAll(/^export (?:const|function|type|interface|class) (\w+)/gm)].map(([, name = '']) => name),
    ...[...text.matchAll(/^export \* from '(\.[^']+)'/gm)].flatMap(([, from = '']) => givenBy(path.join(path.dirname(file), from))),
  ].filter(Boolean);
}

/** Every entry of the package that is a script, with the names it gives. */
export function entries(root = ROOT): Map<string, ReadonlySet<string>> {
  const { exports } = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')) as { exports: Record<string, string | { default: string }> };
  return new Map(Object.entries(exports).flatMap(([entry, to]) => (typeof to === 'string' || entry === '.' ? [] : [[entry.slice(1), new Set(givenBy(path.join(root, to.default.replace('./dist/', 'src/').replace(/\.js$/, '.ts'))))] as const])));
}

/** Every part, by its name. */
export async function findParts(root = ROOT): Promise<Part[]> {
  const files = globSync('src/**/*.spec.ts', { cwd: root });
  const all = entries(root);
  const parts = await Promise.all(
    files.map(async (file): Promise<Part> => {
      const { SPEC } = (await import(pathToFileURL(path.join(root, file)).href).catch((error: Error) => {
        throw new Error(`${file} cannot be read: ${error.message}`);
      })) as { SPEC: Spec };
      const own = all.get(SPEC.entry);
      const elsewhere = Object.fromEntries(own ? SPEC.exports.filter((name) => !own.has(name)).map((name) => [name, [...all].find(([, names]) => names.has(name))?.[0] ?? 'nowhere']) : []);
      return { slug: path.basename(file, '.spec.ts'), spec: SPEC, ...(Object.keys(elsewhere).length ? { elsewhere } : {}) };
    }),
  );
  return parts.sort((a, b) => a.spec.name.localeCompare(b.spec.name, 'en', { sensitivity: 'base' }));
}

/** The package in a sentence, the README's own; and the rules of undo an application keeps, those of docs/in-your-application.md: so each is written once. */
export function readSetup(root = ROOT): Setup {
  const readme = readFileSync(path.join(root, 'README.md'), 'utf8');
  const { version } = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')) as { version: string };
  const about = readme.split('\n').find((line) => line && !line.startsWith('#'));
  const own = readFileSync(path.join(root, 'docs', 'in-your-application.md'), 'utf8');
  const undo = own.split(/^## /m).find((one) => one.startsWith('Undo, and words still being typed\n')) ?? '';
  const rules = [...undo.replace(/```[\s\S]*?```/g, '').matchAll(/^- (.+)$/gm)].map(([, rule = '']) => rule);
  const example = /```tsx\n([\s\S]*?)\n```/.exec(undo)?.[1];
  if (!about || !rules.length || !example) throw new Error('README.md has lost its first sentence, or docs/in-your-application.md the rules or the example under “Undo, and words still being typed”');
  return { version, about, rules, example };
}
