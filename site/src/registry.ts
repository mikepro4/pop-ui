// The registry in shadcn's format: /r/registry.json names every part that can be tried, and /r/<part>.json gives one to put into
// a project and own. What is given is the file the part's page shows, as its stage begins, so the two cannot differ: a small use
// of the part with its state, the package's styles, and the package itself as what has to be installed.
import type { Setup } from './twin.ts';
import { jobOf, PACKAGE, SITE, shortOf, type Part } from './sections.ts';

export type RegistryItem = {
  $schema: string;
  name: string;
  type: 'registry:component' | 'registry:block';
  title: string;
  description: string;
  categories: readonly string[];
  dependencies: readonly string[];
  files: readonly { path: string; type: 'registry:component'; content: string }[];
  /** What the command says when it is done. */
  docs: string;
};

const SCHEMA = 'https://ui.shadcn.com/schema';

/** Where the package is installed from: its release, for it is on no public registry. */
export const tarball = (version: string): string => `https://github.com/mikepro4/pop-ui/releases/download/v${version}/mikepro4-pop-ui-${version}.tgz`;

/** What a person types to have it. */
export const addWith = (name: string): string => `npx shadcn@latest add ${SITE}/r/${name}.json`;

/** What that does. `file` is what the file is called where this is read, and `name` what it is asked for by. */
export const addsOf = (file: string, name: string): string => `The command puts ${file} into your components, as \`pop-ui/${name}.tsx\`, and installs the package. The file brings the styles, and from then on it is yours to change.`;

/**
 * A file as it stands in somebody's own project: it runs in the browser, and brings the styles, which come once however many
 * bring them. One that says both itself is given as it is.
 */
export function owned(code: string): string {
  const own = code.trim();
  if (own.startsWith(`'use client';`)) return `${own}\n`;
  return `'use client';\n\nimport '${PACKAGE}/styles.css';\n${own.startsWith('import ') ? '' : '\n'}${own}\n`;
}

/** `code` is a file that gives a component by default, as a page shows it. */
export const itemFor = (type: RegistryItem['type'], name: string, words: { title: string; description: string; category: string; docs: string }, code: string, setup: Setup): RegistryItem => ({
  $schema: `${SCHEMA}/registry-item.json`,
  name,
  type,
  title: words.title,
  description: words.description,
  categories: [words.category],
  dependencies: [tarball(setup.version)],
  // Its place is under the project's own folder of components, wherever that is.
  files: [{ path: `components/pop-ui/${name}.tsx`, type: 'registry:component', content: owned(code) }],
  docs: words.docs,
});

/** A part as an item. `code` is its stage's, as it begins. */
export function itemOf({ slug, spec }: Part, code: string, setup: Setup): RegistryItem {
  const draft = spec.entry === '/draft' ? 'It is a draft: its props may change in any release, so keep the version you have until you read the changelog. ' : '';
  return itemFor('registry:component', slug, { title: spec.name, description: shortOf(spec.purpose).replaceAll('`', ''), category: jobOf(spec).id, docs: `${draft}What it takes, its keys and what it keeps to: ${SITE}/components/${slug}` }, code, setup);
}

/** The files of the registry by their addresses: every item, and the list of them, which holds all but their code. */
export function registryFiles(items: readonly RegistryItem[]): [address: string, text: string][] {
  const listed = items.map(({ $schema: _, files, ...one }) => ({ ...one, files: files.map(({ content: _, ...file }) => file) }));
  const list = { $schema: `${SCHEMA}/registry.json`, name: 'pop-ui', homepage: SITE, items: listed };
  return [['/r/registry.json', list] as const, ...items.map((one) => [`/r/${one.name}.json`, one] as const)].map(([address, body]) => [address, `${JSON.stringify(body, null, 2)}\n`]);
}
