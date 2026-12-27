// "Start": what somebody reads first who has never seen POP UI. Five steps, each a sentence and one thing to copy: the package,
// its one stylesheet, a first panel, the audit, the upgrade. The second and the third together are one file, whole, as it is
// built in new projects (examples/first-panel, scripts/examples.mjs), and it is at work on the page. What an agent is given to
// read of the same is longer, and stands at the page's own address as text (/start.md, start.ts).
import { createElement as h, type ReactElement, type ReactNode } from 'react';
import { copied, prose, Shell } from './part-page.ts';

export const FIRST_FILE = 'examples/first-panel/app.tsx';
/** What its ids begin with, drawn here as it is taken over there. */
export const FIRST_ID = 'first-';

/** The commands of the package, on what a new project of Vite's has: its address, and the folder of its code. */
export const AUDIT = 'npx --no pop-ui audit http://localhost:5173';
export const UPGRADE = 'npx --no pop-ui upgrade src';

type Words = { title: string; says: string; more?: { text: string; to: string; name: string } };

export const BEGIN = {
  name: 'Start',
  description: 'From an empty page to a panel with undo, and the two commands that keep it right: five steps.',
  lead: 'Five steps from an empty page to a panel that works by hand, by key and by finger, with undo.',
  install: {
    title: 'Install the package',
    says: 'In a project with React 19. It is not on npm yet: it installs from its release, and this is the whole line.',
    more: { text: 'No project yet?', to: '/editor#take', name: 'A new one, with an editor in it' },
  },
  styles: {
    title: 'Bring the one stylesheet',
    says: 'Once, before anything is drawn: the first line of `src/App.tsx`.',
    more: { text: 'With Tailwind,', to: '/agents#hand', name: 'it goes into your own' },
  },
  panel: {
    title: 'Draw a first panel',
    says: 'The rest of that file. Drag a value, type a sum, press ⌘ Z.',
    more: { text: 'What is called, and when:', to: '/contracts', name: 'the contracts' },
  },
  audit: {
    title: 'Ask the audit',
    says: 'With the page running. It goes through it as a person would, at a desk and on a phone, and says what to mend and how. It opens no window.',
  },
  upgrade: {
    title: 'Upgrade',
    says: 'When a newer release is out, install its line. This brings your imports and props to it, file by file.',
    more: { text: 'What changed:', to: '/changelog', name: 'the changelog' },
  },
  then: 'And then',
  next: [
    { to: '/components', name: 'Components', says: 'Every part, live, with the code that draws it.' },
    { to: '/editor', name: 'An editor in one file', says: 'Layers, a timeline and an inspector, to take whole.' },
    { to: '/agents', name: 'For agents', says: 'A prompt that has yours do all of this.' },
  ],
} as const satisfies Record<string, string | Words | readonly { to: string; name: string; says: string }[]>;

export type StartPageProps = { install: string; /** The file, whole. */ code: string; /** The panel as it stands before it runs. */ html: string };

/** The file in two: its first line, which brings the styles, and the rest. */
export function inTwo(code: string): [styles: string, rest: string] {
  const [first = '', ...rest] = code.trimEnd().split('\n');
  if (!/^import '[^']+\/styles\.css';$/.test(first)) throw new Error(`${FIRST_FILE} no longer begins with the stylesheet`);
  return [first, rest.join('\n')];
}

const step = (n: number, id: string, { title, says, more }: Words, ...body: ReactNode[]): ReactElement =>
  h('section', { key: id, className: 'doc-section start-step', 'aria-labelledby': id },
    h('div', null,
      h('h2', { id }, h('span', { className: 'start-step__n' }, n), title),
      h('p', { className: 'doc-section__says' }, prose(says)),
      more ? h('p', { className: 'doc-section__more' }, more.text, ' ', h('a', { href: more.to }, more.name), '.') : null),
    h('div', { className: 'doc-section__body' }, ...body));

export function StartPage({ install, code, html }: StartPageProps): ReactElement {
  const [styles, rest] = inTwo(code);
  return h(Shell, { address: 'start' },
    h('main', null,
      h('div', { className: 'doc-title' }, h('h1', null, BEGIN.name), h('p', { className: 'doc-lead' }, BEGIN.lead)),
      step(1, 'install', BEGIN.install, copied(install)),
      step(2, 'styles', BEGIN.styles, copied(styles)),
      step(3, 'panel', BEGIN.panel, h('div', { className: 'start-live doc-live' }, h('div', { className: 'doc-waits', 'data-first': '', dangerouslySetInnerHTML: { __html: html } })), copied(rest, 'src/App.tsx')),
      step(4, 'audit', BEGIN.audit, copied(AUDIT)),
      step(5, 'upgrade', BEGIN.upgrade, copied(UPGRADE)),
      h('section', { className: 'doc-section', 'aria-labelledby': 'then' }, h('h2', { id: 'then' }, BEGIN.then),
        h('div', { className: 'doc-section__body' }, h('dl', { className: 'doc-rows' }, BEGIN.next.map((one) => h('div', { key: one.to }, h('dt', null, h('a', { href: one.to }, one.name)), h('dd', null, one.says))))))));
}
