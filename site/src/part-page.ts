// The pages of the parts, drawn from their sections (sections.ts). They are written out as the site is built and read
// whole with no script; what they use of the package is what any page would: its tokens, KeyHint and Button.
import { createElement as h, Fragment, useId, type ReactElement, type ReactNode } from 'react';
import { KeyHint } from '../../src/react/key-tiles.ts';
import { drawCode } from './code.ts';
import { PACKAGE, REPOSITORY, type Block, type Page, type Section } from './sections.ts';
import { ThemeSwitch } from './theme-switch.ts';

/** A name that is not broken over two lines. */
const WHOLE = /^`(?:\S{1,30}|[^`]{1,24})`$/;

/** Words with `code` among them. */
export function prose(text: string): ReactNode {
  return text.split(/(`[^`]+`)/).map((one, i) => (i % 2 ? h('code', { key: i, className: WHOLE.test(one) ? 'doc-whole' : undefined }, one.slice(1, -1)) : one));
}

const WORD = /^(?:or|to|…|—|type|drag|click|handle|corner)$/i;

/** Keys as the reader's own system writes them, with the words between them left as words: "⌘ 1 … ⌘ 9", "⇧ Drag". */
export function keysIn(text: string): { keys?: string; word?: string }[] {
  const out: { keys?: string; word?: string }[] = [];
  for (const one of text.split(' ')) {
    const last = out.at(-1);
    if (WORD.test(one)) out.push({ word: one });
    else if (last?.keys) last.keys += ` ${one}`;
    else out.push({ keys: one });
  }
  return out;
}

const drawKeys = (text: string): ReactNode => h('span', { className: 'doc-keys' }, keysIn(text).map((one, i) => (one.keys ? h(KeyHint, { key: i, keys: one.keys, showOnTouch: true }) : h('span', { key: i }, one.word))));

export function drawBlock(block: Block): ReactElement {
  switch (block.kind) {
    case 'text':
      return h('p', null, prose(block.text));
    case 'list':
      return h(block.counted ? 'ol' : 'ul', { className: 'doc-list' }, block.items.map((one, i) => h('li', { key: i }, prose(one))));
    case 'rows':
      return h('dl', { className: 'doc-rows' }, block.rows.map((one, i) => h('div', { key: i }, h('dt', null, block.keys ? drawKeys(one.name) : prose(one.name)), h('dd', null, prose(one.text), one.note ? h('span', { className: 'doc-note' }, prose(one.note)) : null))));
    case 'names':
      return h('ul', { className: 'doc-names' }, block.names.map((one) => h('li', { key: one }, h('code', null, one))));
    case 'code':
      return drawCode(block.code);
    case 'choices':
      return h('div', { className: 'doc-choices' }, h('p', { className: 'doc-choices__head', 'aria-hidden': true }, h('span', null, 'Do'), h('span', null, 'Do not')), block.choices.map((one, i) => h('dl', { key: i }, h('div', null, h('dt', null, 'Do'), h('dd', null, prose(one.do))), h('div', null, h('dt', null, 'Do not'), h('dd', null, prose(one.dont))))));
    case 'links':
      return h('ul', { className: 'doc-links' }, block.links.map((one) => h('li', { key: one.slug }, h('a', { href: `/components/${one.slug}` }, one.name))));
  }
}

/** The guides there are, each with what is in it. */
const GUIDES = [
  { to: 'foundations', name: 'Foundations', says: 'Colour, type, space, motion, density' },
  { to: 'contracts', name: 'Contracts', says: 'Undo, typing, keys, touch, accessibility' },
  { to: 'editor', name: 'An editor in one file', says: 'Live, and the file to take' },
] as const;

/** What finds any page: a word in the bar, and ⌘ K. Its list is a file of its own, asked for at the first press (reader.ts). */
const Search = (): ReactElement => h('button', { type: 'button', className: 'doc-search', 'data-search': '', 'aria-keyshortcuts': 'Meta+K Control+K' }, h('span', null, 'Search'), h(KeyHint, { keys: '⌘ K' }));

/**
 * The same bar on every page: the name, what there is, and at the end what acts. `address` is the page's own, without its
 * first stroke, and '' for the first page. What does not fit on a phone stands in one list under Menu.
 */
function Head({ address }: { address: string }): ReactElement {
  const [book] = address.split('/');
  const link = (to: string, ...shown: ReactNode[]): ReactElement => h('a', { key: to, href: `/${to}`, 'aria-current': to === address ? 'page' : to === book ? true : undefined }, ...shown);
  const guides = GUIDES.map((one) => link(one.to, one.name, h('span', null, one.says)));
  const github = h('a', { href: REPOSITORY }, 'GitHub');
  return h('header', { className: 'doc-head' }, h('div', { className: 'doc-head__in' },
    h('a', { className: 'doc-head__home', href: '/', 'aria-current': address === '' ? 'page' : undefined }, h('span', { className: 'doc-mark', 'data-theme': 'dark', 'aria-hidden': true }), 'POP UI'),
    h('nav', { 'aria-label': 'POP UI' },
      link('start', 'Start'),
      link('components', 'Components'),
      h('details', { className: 'doc-drop' }, h('summary', { 'data-current': GUIDES.some((one) => one.to === book) || undefined }, 'Guides', chevron), h('div', { className: 'doc-drop__list' }, guides)),
      link('agents', 'For agents'),
      link('changelog', 'Changelog')),
    h('div', { className: 'doc-head__acts' }, h(Search), h('span', { className: 'doc-head__wide' }, github), h(ThemeSwitch),
      h('details', { className: 'doc-drop doc-drop--all' }, h('summary', null, 'Menu'), h('nav', { className: 'doc-drop__list', 'aria-label': 'All of POP UI' }, link('start', 'Start', h('span', null, 'Three steps to a first panel')), link('components', 'Components'), guides, link('agents', 'For agents'), link('changelog', 'Changelog'), github)))));
}

const chevron = h('svg', { viewBox: '0 0 10 10', 'aria-hidden': true }, h('path', { d: 'M2 3.5 5 6.5 8 3.5' }));

/** What every page stands in: the bar over it, and under it one line, its terms and the page as text for a program. */
export function Shell({ address, text = `/${address}.md`, className = '', children }: { address: string; text?: string; className?: string; children?: ReactNode }): ReactElement {
  return h(Fragment, null, h(Head, { address }),
    h('div', { className: `doc ${className}`.trim() }, children,
      h('footer', { className: 'doc-foot' }, h('p', null, 'Free under the ', h('a', { href: `${REPOSITORY}/blob/main/LICENSE` }, 'MIT licence'), '.'), h('p', null, h('a', { href: text }, 'This page as text')))));
}

/**
 * A press copies `text`; what it says of itself stands in its own place (reader.ts, pages.css), or, with `says`, on the line of
 * the page that is kept for it (`data-told`). `name` is for a press whose own words do not say what it copies.
 */
export const copies = (text: string, shown: ReactNode, className = '', { says, name }: { says?: string; name?: string } = {}): ReactElement => h('button', { type: 'button', className: `doc-copy ${className}`.trim(), 'data-copy': text, 'data-says': says, 'aria-label': name }, h('span', null, shown));

/** Lines for a terminal are seen whole however narrow the page: each goes on under itself between two words, or after a stroke of an address. */
const drawLines = (lines: string): ReactElement =>
  h('pre', { className: 'doc-code' }, lines.split('\n').map((line, n) => h(Fragment, { key: n }, n ? '\n' : null, h('code', null, line.split(' ').map((word, i) => h(Fragment, { key: i }, i ? ' ' : null, word.split(/(?<=[\w.]\/)/).map((one, k) => h('span', { key: k }, one))))))));

/** Code with a press that copies the whole of it. A whole `file` has its name and the press in a bar over it. */
export const copied = (code: string, file?: string): ReactElement => {
  const areLines = !file && code.split('\n').every((one) => /^\w/.test(one));
  return h('div', { className: `doc-copied${file ? ' doc-copied--file' : areLines ? ' doc-copied--lines' : ''}` }, file ? h('code', { className: 'doc-copied__name' }, file) : null, areLines ? drawLines(code) : drawCode(code), copies(code, 'Copy'));
};

/** What npm's line for the package is with each of the programs that install: the others ask for its name before its address. */
export const INSTALLERS: readonly { name: string; line: (npm: string) => string }[] = [
  { name: 'npm', line: (npm) => npm },
  ...[['pnpm', 'pnpm'], ['Yarn', 'yarn'], ['Bun', 'bun']].map(([name = '', command = '']) => ({ name, line: (npm: string) => npm.replace(/^npm install /, `${command} add ${PACKAGE}@`) })),
];

/** The line that installs the package, with a press on the name of the program one has. The choice is the browser's own, and needs no script. */
export function Installs({ npm }: { npm: string }): ReactElement {
  const id = useId();
  return h('div', { className: 'doc-copied doc-copied--lines doc-copied--file doc-installs' },
    h('fieldset', { className: 'doc-copied__name' }, h('legend', { className: 'doc-hidden' }, 'Install with'), INSTALLERS.map(({ name }, i) => h('label', { key: name }, h('input', { type: 'radio', name: id, value: name, defaultChecked: !i }), name))),
    INSTALLERS.map(({ name, line }) => h('div', { key: name, 'data-with': name }, drawLines(line(npm)), copies(line(npm), 'Copy'))));
}

/** What a press on the page does, said after other words. It is a script's to do, and a page without one does not say it (pages.css). */
export const byPress = (words: string): ReactElement => h('span', { className: 'doc-by-press' }, ` ${words}`);

/** Finds in what is on the page as a person types. It works by a script, and is not there without one. */
export function Find({ label, within, one, many }: { label: string; within: string; one: string; many: string }): ReactElement {
  return h('p', { className: 'doc-find', 'data-within': within, 'data-one': one, 'data-many': many }, h('input', { type: 'search', 'aria-label': label, placeholder: label, autoComplete: 'off', spellCheck: false }), h('span', { role: 'status' }));
}

/** To each part of a long page. */
export const Jump = ({ to }: { to: readonly { id: string; name: string }[] }): ReactElement => h('nav', { className: 'doc-jump', 'aria-label': 'On this page' }, to.map((one) => h('a', { key: one.id, href: `#${one.id}` }, one.name)));

const drawSection = (section: Section): ReactElement =>
  h('section', { key: section.id, className: 'doc-section', 'aria-labelledby': section.id }, h('h2', { id: section.id }, section.title), h('div', { className: 'doc-section__body' }, section.blocks.map((one, i) => h(Fragment, { key: i }, drawBlock(one)))));

/** `stage` is the part itself, live (stage.ts), where it has one; `take` is what gives the part to an agent or to a project (agents-page.ts). */
export function PartPage({ page, stage, take }: { page: Page; stage?: ReactElement | undefined; take?: ReactNode }): ReactElement {
  return h(Shell, { address: `components/${page.slug}` },
    h('main', null,
      h('div', { className: 'doc-title' }, h('h1', null, page.name), h('p', { className: 'doc-lead' }, prose(page.purpose))),
      stage ?? null,
      page.seen ? h('p', { className: 'doc-seen' }, page.seen.map((one, i) => h(Fragment, { key: i }, typeof one === 'string' ? one : h('a', { href: `/components/${one.slug}` }, one.name)))) : null,
      h('dl', { className: 'doc-facts' }, page.facts.map((one) => h('div', { key: one.name }, h('dt', null, one.name), h('dd', null, one.text)))),
      stage ? null : drawCode(page.bring),
      take ?? null,
      page.sections.filter((one) => !stage || one.id !== 'usage').map(drawSection)));
}
