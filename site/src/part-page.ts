// The pages of the parts, drawn from their sections (sections.ts). They are written out as the site is built and read
// whole with no script; what they use of the package is what any page would: its tokens, KeyHint and Button.
import { createElement as h, Fragment, type ReactElement, type ReactNode } from 'react';
import { KeyHint } from '../../src/react/key-tiles.ts';
import { drawCode } from './code.ts';
import { jobOf, JOBS, shortOf, type Block, type Page, type Part, type Section } from './sections.ts';
import { ThemeSwitch } from './theme-switch.ts';

/** A name that is not broken over two lines. */
const WHOLE = /^`\S{1,30}`$/;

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

/** The books of the site, in the order of its top bar. */
const BOOKS = [['components', 'Components'], ['foundations', 'Foundations'], ['contracts', 'Contracts'], ['changelog', 'Changelog'], ['agents', 'Agents']] as const;

/** The same bar on every page. `address` is the page's own, without its first stroke. */
export function Head({ address }: { address: string }): ReactElement {
  const [book] = address.split('/');
  return h('header', { className: 'doc-head' },
    h('a', { className: 'doc-head__home', href: '/' }, 'POP UI'),
    h('nav', { 'aria-label': 'POP UI' }, BOOKS.map(([one, name]) => h('a', { key: one, href: `/${one}`, 'aria-current': one === address ? 'page' : one === book ? true : undefined }, name))),
    h('div', { className: 'doc-head__acts' }, h('a', { href: address === 'components' ? '/llms.txt' : `/${address}.md` }, 'As text'), h(ThemeSwitch)));
}

/** A press copies `text`; what it says of itself stands in its own place (reader.ts, pages.css). */
export const copies = (text: string, shown: ReactNode, className = ''): ReactElement => h('button', { type: 'button', className: `doc-copy ${className}`.trim(), 'data-copy': text }, h('span', null, shown));

/** Finds in what is on the page as a person types. It works by a script, and is not there without one. */
export function Find({ label, within, one, many }: { label: string; within: string; one: string; many: string }): ReactElement {
  return h('p', { className: 'doc-find', 'data-within': within, 'data-one': one, 'data-many': many }, h('input', { type: 'search', 'aria-label': label, placeholder: label, autoComplete: 'off', spellCheck: false }), h('span', { role: 'status' }));
}

/** To each part of a long page. */
export const Jump = ({ to }: { to: readonly { id: string; name: string }[] }): ReactElement => h('nav', { className: 'doc-jump', 'aria-label': 'On this page' }, to.map((one) => h('a', { key: one.id, href: `#${one.id}` }, one.name)));

const drawSection = (section: Section): ReactElement =>
  h('section', { key: section.id, className: 'doc-section', 'aria-labelledby': section.id }, h('h2', { id: section.id }, section.title), h('div', { className: 'doc-section__body' }, section.blocks.map((one, i) => h(Fragment, { key: i }, drawBlock(one)))));

/** `stage` is the part itself, live (stage.ts), where it has one; `agent` is what gives the part to an agent (agents-page.ts). */
export function PartPage({ page, stage, agent }: { page: Page; stage?: ReactElement | undefined; agent?: ReactElement | undefined }): ReactElement {
  return h('div', { className: 'doc' },
    h(Head, { address: `components/${page.slug}` }),
    h('main', null,
      h('div', { className: 'doc-title' }, h('h1', null, page.name), h('p', { className: 'doc-lead' }, prose(page.purpose))),
      stage ?? null,
      page.seen ? h('p', { className: 'doc-seen' }, page.seen.map((one, i) => h(Fragment, { key: i }, typeof one === 'string' ? one : h('a', { href: `/components/${one.slug}` }, one.name)))) : null,
      h('dl', { className: 'doc-facts' }, page.facts.map((one) => h('div', { key: one.name }, h('dt', null, one.name), h('dd', null, one.text)))),
      stage ? null : drawCode(page.bring),
      agent ?? null,
      page.sections.filter((one) => !stage || one.id !== 'usage').map(drawSection)));
}

/** Every part in one list, under what it does in an editor. */
export function ListPage({ parts }: { parts: readonly Part[] }): ReactElement {
  return h('div', { className: 'doc' },
    h(Head, { address: 'components' }),
    h('main', null,
      h('div', { className: 'doc-title' }, h('h1', null, 'Components'), h('p', { className: 'doc-lead' }, `${parts.length} parts of an editor, each with what it keeps to, its keys and its API.`), h(Find, { label: 'Find a part', within: 'parts-all', one: 'part', many: 'parts' })),
      h(Jump, { to: JOBS.map((job) => ({ id: job.id, name: job.name })) }),
      h('div', { id: 'parts-all' }, JOBS.map((job) => {
        const mine = parts.filter((one) => jobOf(one.spec) === job);
        return mine.length
          ? h('section', { key: job.id, className: 'doc-section', 'aria-labelledby': job.id },
              h('div', null, h('h2', { id: job.id }, job.name), h('p', { className: 'doc-section__says' }, job.says)),
              // Found by its name, and by the name of anything it brings.
              h('dl', { className: 'doc-rows doc-rows--parts' }, mine.map((one) => h('div', { key: one.slug, 'data-find': [one.spec.name, ...one.spec.exports].join(' ') }, h('dt', null, h('a', { href: `/components/${one.slug}` }, one.spec.name)), h('dd', null, prose(shortOf(one.spec.purpose)))))))
          : null;
      }))));
}
