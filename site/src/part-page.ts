// The pages of the parts, drawn from their sections (sections.ts). They are written out as the site is built and read
// whole with no script; what they use of the package is what any page would: its tokens, KeyHint and Button.
import { createElement as h, Fragment, type ReactElement, type ReactNode } from 'react';
import { KeyHint } from '../../src/react/key-tiles.ts';
import { jobOf, JOBS, shortOf, type Block, type Page, type Part, type Section } from './sections.ts';
import { ThemeSwitch } from './theme-switch.ts';

/** Words with `code` among them. */
function prose(text: string): ReactNode {
  return text.split(/(`[^`]+`)/).map((one, i) => (i % 2 ? h('code', { key: i }, one.slice(1, -1)) : one));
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

/** Code, its comments quieter than what they are of. */
function drawCode(code: string): ReactElement {
  const parts = code.split(/(\/\*[\s\S]*?\*\/|(?<=^|\s)\/\/[^\n]*)/);
  return h('pre', { className: 'doc-code', tabIndex: 0 }, h('code', null, parts.map((one, i) => (i % 2 ? h('span', { key: i, className: 'doc-code__said' }, one) : one))));
}

function drawBlock(block: Block): ReactElement {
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

function Head(props: { here?: string }): ReactElement {
  return h('header', { className: 'doc-head' },
    h('nav', { 'aria-label': 'POP UI' }, h('a', { href: '/' }, 'POP UI'), h('a', { href: '/components', 'aria-current': props.here ? undefined : 'page' }, 'Components')),
    h('div', { className: 'doc-head__acts' }, h('a', { href: props.here ? `/components/${props.here}.md` : '/llms.txt' }, 'As text'), h(ThemeSwitch)));
}

const drawSection = (section: Section): ReactElement =>
  h('section', { key: section.id, className: 'doc-section', 'aria-labelledby': section.id }, h('h2', { id: section.id }, section.title), h('div', { className: 'doc-section__body' }, section.blocks.map((one, i) => h(Fragment, { key: i }, drawBlock(one)))));

export function PartPage({ page }: { page: Page }): ReactElement {
  return h('div', { className: 'doc' },
    h(Head, { here: page.slug }),
    h('main', null,
      h('div', { className: 'doc-title' }, h('h1', null, page.name), h('p', { className: 'doc-lead' }, prose(page.purpose))),
      h('dl', { className: 'doc-facts' }, page.facts.map((one) => h('div', { key: one.name }, h('dt', null, one.name), h('dd', null, one.text)))),
      drawCode(page.bring),
      page.sections.map(drawSection)));
}

/** Every part in one list, under what it does in an editor. */
export function ListPage({ parts }: { parts: readonly Part[] }): ReactElement {
  return h('div', { className: 'doc' },
    h(Head),
    h('main', null,
      h('div', { className: 'doc-title' }, h('h1', null, 'Components'), h('p', { className: 'doc-lead' }, `${parts.length} parts of an editor, each with what it keeps to, its keys and its API.`)),
      JOBS.map((job) => {
        const mine = parts.filter((one) => jobOf(one.spec) === job);
        return mine.length
          ? h('section', { key: job.id, className: 'doc-section', 'aria-labelledby': job.id },
              h('div', null, h('h2', { id: job.id }, job.name), h('p', { className: 'doc-section__says' }, job.says)),
              h('dl', { className: 'doc-rows doc-rows--parts' }, mine.map((one) => h('div', { key: one.slug }, h('dt', null, h('a', { href: `/components/${one.slug}` }, one.spec.name)), h('dd', null, prose(shortOf(one.spec.purpose)))))))
          : null;
      })));
}
