// "Start": what somebody reads first who has never seen POP UI. The panel they will have stands at the head, at work; then come
// three steps to it, each a sentence and one thing to copy: the package, the file, the command that runs it. Under them is what
// a page with styles of its own needs, and the two commands that keep it right. The panel is a file, whole, as it is built in new
// projects (examples/first-panel, scripts/examples.mjs). What an agent is given to read of the same is longer, and stands at the
// page's own address as text (/start.md, start.ts).
import { createElement as h, type ReactElement, type ReactNode } from 'react';
import { ChevronDownIcon } from '../../src/icons/index.ts';
import { copied, Installs, prose, Shell } from './part-page.ts';

export const FIRST_FILE = 'examples/first-panel/app.tsx';
/** What its ids begin with, drawn here as it is taken over there. */
export const FIRST_ID = 'first-';

/** With no project yet. It asks nothing, and the line that installs brings what the project itself needs as well. */
export const NEW = 'npm create vite@latest my-app -- --template react-ts --no-interactive\ncd my-app';
export const RUN = 'npm run dev';
/** A reset where the parts keep what is theirs: their stylesheet names this layer before its own. */
export const RESET = `@layer reset {\n  * {\n    box-sizing: border-box;\n    margin: 0;\n    padding: 0;\n  }\n}`;

/** The commands of the package, on what a new project of Vite's has: its address, and the folder of its code. */
export const AUDIT = 'npx --no pop-ui audit http://localhost:5173';
export const UPGRADE = 'npx --no pop-ui upgrade src';
/** What the audit says of one word that is too faint, as it prints it (start-page.test.ts). */
export const SAID = `contrast    2.41 to 1 (#a3a7b0 on #ffffff), needs 4.5 at 14 px
            .price “Twelve a month”  at a desk in light
            → a darker colour, or a lighter ground`;

type Words = { title: string; says: readonly string[]; more?: { text: string; to: string; name: string } };

export const BEGIN = {
  name: 'Start',
  description: 'From an empty page to a panel with undo in three steps, and the two commands that keep it right.',
  lead: 'In three steps this stands on a page of your own: a picture, two values that change it, and one undo for both.',
  tries: 'Drag a value, or type `/2` into it and it halves. Undo takes either back. On a phone, tap one: it opens as a dial.',
  install: {
    title: 'Install the package',
    says: ['It needs React 19, whatever your project is built with. It is not on npm yet, so the line names the file of its release.'],
  },
  none: 'With no project yet, begin with one:',
  there: 'In your project:',
  panel: {
    title: 'Draw the panel',
    says: ['Open `src/App.tsx` (in Next.js it is `app/page.tsx`) and put this in place of all that is there.'],
    more: { text: 'Why it is written so:', to: '/contracts', name: 'values and their undo' },
  },
  run: {
    title: 'Run it',
    says: ['And open the address it names. With Vite it ends in 5173, with Next.js in 3000.'],
  },
  own: {
    title: 'In an app of your own',
    says: ['The stylesheet is imported once, where the app begins: here it is the second line of the file. With Tailwind 4 nothing more is needed.', 'A reset of your own goes into a layer, as here, or it takes the padding from the parts. A new Next.js project without Tailwind has one, in `app/globals.css`.'],
    more: { text: 'More of it:', to: '/foundations#layers', name: 'the layers' },
  },
  audit: {
    title: 'Ask the audit',
    says: ['It came with the package. While your page runs, give it the address in another terminal.', 'It opens the page in your Chrome, with no window, at a desk and on a phone, in light and dark, and goes through it as a person would. It names each fault, where it is, and what mends it.'],
  },
  upgrade: {
    title: 'Upgrade',
    says: ['For later. When a newer release is out, install it as in the first step. This then brings your imports and props to it, and says what it did to each file.'],
    more: { text: 'What changed:', to: '/changelog', name: 'the changelog' },
  },
  then: 'And then',
  said: 'A word that is too faint, for example:',
  next: [
    { to: '/components', name: 'Components', says: 'Every part, live, with the code that draws it.' },
    { to: '/editor', name: 'An editor in one file', says: 'Layers, a timeline and an inspector, to take whole.' },
    { to: '/agents', name: 'For agents', says: 'A prompt that has your agent do all of this.' },
  ],
} as const satisfies Record<string, string | Words | readonly { to: string; name: string; says: string }[]>;

export type StartPageProps = { install: string; /** The file, whole. */ code: string; /** The panel as it stands before it runs. */ html: string };

/** A step has its number before its name, and a command that comes after them has none. */
const step = (n: number | null, id: string, { title, says, more }: Words, ...body: ReactNode[]): ReactElement =>
  h('section', { key: id, className: 'doc-section start-step', 'aria-labelledby': id },
    h('div', null,
      h('h2', { id }, n === null ? null : [h('span', { key: 'n', className: 'start-step__n' }, n), ' '], title),
      says.map((one) => h('p', { key: one, className: 'doc-section__says' }, prose(one))),
      more ? h('p', { className: 'doc-section__more' }, more.text, ' ', h('a', { href: more.to }, more.name), '.') : null),
    h('div', { className: 'doc-section__body' }, ...body));

/** What a terminal shows. A narrow window breaks its lines where a terminal does, under where they begin. */
const told = (text: string): ReactElement => {
  const [first = '', ...others] = text.split('\n');
  const [rule = ''] = first.split(' ');
  return h('div', { className: 'doc-code start-said' }, h('code', null, rule, [first.slice(rule.length), ...others].map((one) => h('span', { key: one }, one.trim()))));
};

export function StartPage({ install, code, html }: StartPageProps): ReactElement {
  return h(Shell, { address: 'start' },
    h('main', null,
      h('div', { className: 'doc-title' }, h('h1', null, BEGIN.name), h('p', { className: 'doc-lead' }, BEGIN.lead)),
      h('div', { className: 'start-live doc-live' }, h('div', { className: 'doc-waits', 'data-first': '', dangerouslySetInnerHTML: { __html: html } })),
      h('p', { className: 'start-tries' }, prose(BEGIN.tries)),
      step(1, 'install', BEGIN.install, h('p', null, BEGIN.none), copied(NEW), h('p', null, BEGIN.there), h(Installs, { npm: install })),
      step(2, 'panel', BEGIN.panel, h('div', { className: 'start-file' }, copied(code.trimEnd(), 'src/App.tsx'), h('label', null, h('input', { type: 'checkbox' }), `All ${code.trimEnd().split('\n').length} lines`, h(ChevronDownIcon)))),
      step(3, 'run', BEGIN.run, copied(RUN)),
      step(null, 'styles', BEGIN.own, copied(RESET, 'app/globals.css')),
      step(null, 'audit', BEGIN.audit, copied(AUDIT), h('p', null, BEGIN.said), told(SAID)),
      step(null, 'upgrade', BEGIN.upgrade, copied(UPGRADE)),
      h('section', { className: 'doc-section', 'aria-labelledby': 'then' }, h('h2', { id: 'then' }, BEGIN.then),
        h('div', { className: 'doc-section__body' }, h('dl', { className: 'doc-rows' }, BEGIN.next.map((one) => h('div', { key: one.to }, h('dt', null, h('a', { href: one.to }, one.name)), h('dd', null, one.says))))))));
}
