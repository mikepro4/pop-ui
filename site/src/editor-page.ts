// "An editor in one file": the file of examples/one-file-editor at work, the ways to have it, and the whole of it to read. The
// editor is drawn as the site is built and runs once a reader is near it (editor-client.ts). A phone gives it the whole window
// (/editor/alone), for there its panels are sheets over the foot: its page shows the picture alone, and opens it.
import { createElement as h, type ReactElement, type ReactNode } from 'react';
import { copied, copies, prose, Shell } from './part-page.ts';
import { addsOf, addWith } from './registry.ts';
import { PACKAGE, REPOSITORY, SITE, type Part } from './sections.ts';

export const FILE = 'examples/one-file-editor/editor.tsx';
/** What its ids begin with, drawn here as it is taken over there. */
export const EDITOR_ID = 'one-';
/** What it is called in the registry. */
export const ITEM = 'one-file-editor';
export const EDITOR = {
  name: 'An editor in one file',
  description: 'A small motion editor written in one file with POP UI: layers, a timeline with keys and easing, values, undo, and a menu on every right click.',
  lead: (lines: number): string => `A picture and its layers, their keys over time and the easing between them, values, undo, and a menu on every right click: ${lines} lines of React. Use it here, then take the file. It is yours.`,
  /** What a hand finds in it, for one who has just come. */
  tries: ['Double-click the title and type on the picture.', 'Move the playhead, then a layer: a key stands there.', 'Choose a key and shape how it arrives.', 'Right-click a layer, a key, a panel.'],
  alone: 'Open it by itself',
  open: 'Open the editor',
  take: 'Take it',
  withCommand: 'Where shadcn’s command is set up:',
  byHand: 'In any other project with React 19: install the package, put the file beside your own, and draw what it gives.',
  fromNothing: 'With no project yet, this makes one with Vite, puts the file in as its page, and starts it. (The styles Vite brings are for a page of its own.)',
  parts: 'What it is made of',
  file: 'The file',
  fileSays: 'What is pressed is POP UI’s. What is drawn, and what a change means, is written here.',
} as const;

export type EditorPageProps = {
  /** The editor as it stands before it runs, and of it the picture alone. */
  html: string;
  picture: string;
  code: string;
  install: string;
  /** The parts it uses, each with its page. */
  parts: readonly { name: string; slug: string }[];
};

/** The file is the whole of the new project's page, as it was when the package in `install` was released. */
const fromNothing = (install: string): string => {
  const at = /\/download\/([^/]+)\//.exec(install)?.[1] ?? 'main';
  const file = `${REPOSITORY.replace('github.com', 'raw.githubusercontent.com')}/${at}/${FILE}`;
  return ['npm create vite@latest my-editor -- --template react-ts --no-interactive', 'cd my-editor', install, `curl -fo src/App.tsx ${file}`, "echo ':root { color-scheme: light dark } body { margin: 0 }' > src/index.css", 'npm run dev'].join('\n');
};
const DRAWN = `import OneFileEditor from './editor';\n\nexport default function App() {\n  return <OneFileEditor />;\n}`;
const linesOf = (code: string): number => code.trimEnd().split('\n').length;

const section = (id: string, title: string, ...body: ReactNode[]): ReactElement => h('section', { className: 'doc-section', 'aria-labelledby': id }, h('h2', { id }, title), h('div', { className: 'doc-section__body' }, ...body));

/** The editor in the page, to be taken over where it stands. */
const Live = ({ html, className }: { html: string; className: string }): ReactElement => h('div', { className: `${className} doc-live` }, h('div', { className: 'doc-waits', 'data-editor': '', dangerouslySetInnerHTML: { __html: html } }));

export function EditorPage({ html, picture, code, install, parts }: EditorPageProps): ReactElement {
  return h(Shell, { address: 'editor', className: 'one' },
    h('main', null,
      h('div', { className: 'doc-title' }, h('h1', null, EDITOR.name), h('p', { className: 'doc-lead' }, EDITOR.lead(linesOf(code)))),
      h(Live, { html, className: 'one-window' }),
      h('a', { className: 'one-still', href: '/editor/alone' }, h('span', { className: 'one-still__picture', 'aria-hidden': true, dangerouslySetInnerHTML: { __html: picture } }), h('span', { className: 'one-still__open' }, EDITOR.open)),
      h('div', { className: 'one-under' }, h('ul', null, EDITOR.tries.map((one) => h('li', { key: one }, one))), h('a', { href: '/editor/alone' }, EDITOR.alone)),
      section('take', EDITOR.take,
        h('p', null, EDITOR.withCommand), copied(addWith(ITEM)), h('p', null, prose(addsOf('the file'))),
        h('p', null, EDITOR.byHand), copied(install), copied(DRAWN),
        h('p', null, EDITOR.fromNothing), copied(fromNothing(install))),
      section('parts', EDITOR.parts, h('ul', { className: 'doc-links' }, parts.map((one) => h('li', { key: one.slug }, h('a', { href: `/components/${one.slug}` }, one.name))))),
      h('section', { className: 'doc-section one-file', 'aria-labelledby': 'file' },
        h('div', null, h('h2', { id: 'file' }, EDITOR.file), h('p', { className: 'doc-section__says' }, EDITOR.fileSays), h('p', { className: 'doc-section__more' }, h('a', { href: `${REPOSITORY}/blob/main/${FILE}` }, 'On GitHub'))),
        h('div', { className: 'doc-section__body' }, copied(code.trimEnd(), 'editor.tsx')))));
}

/** The editor and nothing round it: its bar has the heading. */
export const AlonePage = ({ html }: { html: string }): ReactElement => h('main', null, h(Live, { html, className: 'one-all' }));

/** The same words for a program. */
export const editorTwin = ({ code, install, parts }: Pick<EditorPageProps, 'code' | 'install' | 'parts'>): string => {
  const fenced = (language: string, text: string): string => `\`\`\`${language}\n${text}\n\`\`\``;
  return [
    `# ${EDITOR.name}`, EDITOR.lead(linesOf(code)),
    `## ${EDITOR.take}`, EDITOR.withCommand, fenced('sh', addWith(ITEM)), addsOf('the file'), EDITOR.byHand, fenced('sh', install), fenced('tsx', DRAWN), EDITOR.fromNothing, fenced('sh', fromNothing(install)),
    `## ${EDITOR.parts}`, parts.map((one) => `- [${one.name}](${SITE}/components/${one.slug}.md)`).join('\n'),
    `## ${EDITOR.file}`, EDITOR.fileSays, fenced('tsx', code.trimEnd()),
  ].join('\n\n') + '\n';
};

/** The parts a file names in its imports, by their pages. */
export function partsIn(code: string, parts: readonly Part[]): { name: string; slug: string }[] {
  const named = new Set([...code.matchAll(/^import \{([^}]*)\} from '([^']+)'/gm)].filter(([, , from = '']) => from.startsWith(PACKAGE)).flatMap(([, names = '']) => names.split(',').map((one) => one.trim()).filter((one) => one && !one.startsWith('type '))));
  return parts.filter(({ spec }) => spec.exports.some((one) => named.has(one))).map(({ slug, spec }) => ({ slug, name: spec.name }));
}

/** The first element of a class in what was drawn, whole. */
export function elementOf(html: string, className: string): string {
  const from = html.indexOf(`<div class="${className}"`);
  let depth = 0;
  for (const { 0: tag, index } of html.slice(Math.max(0, from)).matchAll(/<(\/?)div\b[^>]*>/g)) {
    depth += tag.startsWith('</') ? -1 : 1;
    if (from >= 0 && !depth) return html.slice(from, from + index + tag.length);
  }
  throw new Error(`nothing drawn has the class ${className}`);
}
