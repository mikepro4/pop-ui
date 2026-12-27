// "An editor in one file": the file of examples/one-file-editor at work, the ways to have it, and the whole of it to read. The
// editor is drawn as the site is built and runs once a reader is near it (editor-client.ts). A phone gives it the whole window
// (/editor/alone), for there its panels are sheets over the foot: its page has a picture of it, and opens it.
import { createElement as h, type ReactElement, type ReactNode } from 'react';
import { copied, copies, Installs, prose, Shell } from './part-page.ts';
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
  lead: (lines: number): string => `A picture and its layers, their keys over time and the easing between them, values, undo, and a menu on every right click. It is ${lines} lines of React on POP\u00a0UI’s parts. Use it here, then take the file: it is yours.`,
  /** What a hand finds in it, for one who has just come. */
  tries: ['Double-click the title and type on the picture.', 'Move the playhead, then a layer: a key stands there.', 'Choose a key and shape how it arrives.', 'Right-click a layer, a key, a panel.'],
  alone: 'Open it by itself',
  open: 'Open the editor',
  /** What a phone is told of it, under its picture. */
  phone: 'There it has the whole window: the picture, its time under it, and in a sheet the layers, the values and the keys.',
  take: 'Take it',
  withCommand: 'Where shadcn’s command is set up:',
  /** The second of the three leads to the file. */
  byHand: ['In any other project with React 19, install the package, save ', 'the file', ' beside your own as `editor.tsx`, and draw it:'],
  fromNothing: 'With no project yet, this makes one with Vite, puts the file in as its page in place of what Vite drew there, and starts it:',
  parts: 'What it is made of',
  file: 'The file',
  fileSays: 'What is pressed is POP UI’s. What is drawn, and what a change means, is written here.',
} as const;

/** The addresses of its picture, once in each theme (editor.mjs). */
export type StillOf = Readonly<Record<'light' | 'dark', string>>;

export type EditorPageProps = {
  /** The editor as it stands before it runs. */
  html: string;
  still: StillOf;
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

/** Its picture where there is no room for it, and under it the press that opens it. The one of the other theme is not drawn, and so
 *  not asked for; neither is where there is room. */
export const Still = ({ still, className }: { still: StillOf; className: string }): ReactElement =>
  h('a', { className: `doc-still ${className}`, href: '/editor/alone' },
    (['light', 'dark'] as const).map((theme) => h('img', { key: theme, className: `doc-still__${theme}`, src: still[theme], alt: '', width: 1280, height: 760, loading: 'lazy', decoding: 'async' })),
    h('span', null, EDITOR.open));

export function EditorPage({ html, still, code, install, parts }: EditorPageProps): ReactElement {
  return h(Shell, { address: 'editor', className: 'one' },
    h('main', null,
      h('div', { className: 'doc-title' }, h('h1', null, EDITOR.name), h('p', { className: 'doc-lead' }, EDITOR.lead(linesOf(code)))),
      h(Live, { html, className: 'one-window' }),
      h(Still, { still, className: 'one-still' }),
      h('p', { className: 'one-phone' }, EDITOR.phone),
      h('div', { className: 'one-under' }, h('ul', null, EDITOR.tries.map((one) => h('li', { key: one }, one))), h('a', { href: '/editor/alone' }, EDITOR.alone)),
      section('take', EDITOR.take,
        h('p', null, EDITOR.withCommand), copied(addWith(ITEM)), h('p', null, prose(addsOf('the file', ITEM))),
        h('p', null, EDITOR.byHand[0], h('a', { href: '#file' }, EDITOR.byHand[1]), prose(EDITOR.byHand[2])), h(Installs, { npm: install }), copied(DRAWN, 'src/App.tsx'),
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
    `## ${EDITOR.take}`, EDITOR.withCommand, fenced('sh', addWith(ITEM)), addsOf('the file', ITEM), EDITOR.byHand.join(''), fenced('sh', install), fenced('tsx', DRAWN), EDITOR.fromNothing, fenced('sh', fromNothing(install)),
    `## ${EDITOR.parts}`, parts.map((one) => `- [${one.name}](${SITE}/components/${one.slug}.md)`).join('\n'),
    `## ${EDITOR.file}`, EDITOR.fileSays, fenced('tsx', code.trimEnd()),
  ].join('\n\n') + '\n';
};

/** The parts a file names in its imports, by their pages. */
export function partsIn(code: string, parts: readonly Part[]): { name: string; slug: string }[] {
  const named = new Set([...code.matchAll(/^import \{([^}]*)\} from '([^']+)'/gm)].filter(([, , from = '']) => from.startsWith(PACKAGE)).flatMap(([, names = '']) => names.split(',').map((one) => one.trim()).filter((one) => one && !one.startsWith('type '))));
  return parts.filter(({ spec }) => spec.exports.some((one) => named.has(one))).map(({ slug, spec }) => ({ slug, name: spec.name }));
}
