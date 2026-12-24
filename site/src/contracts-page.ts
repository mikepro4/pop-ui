// The page of the contracts, drawn from contracts.ts. A live example is written into it as it first stands (`drawn`, which
// pages.mjs makes), so that it is there before any script; the script takes it over when a reader comes near.
import { createElement as h, Fragment, type ReactElement } from 'react';
import type { Contracts, ContractSection, LiveBlock } from './contracts.ts';
import { drawBlock, Head, Jump, prose } from './part-page.ts';

type Drawn = Readonly<Record<LiveBlock['id'], string>>;

const drawLive = (block: LiveBlock, drawn: Drawn): ReactElement =>
  h('figure', { className: 'doc-live' }, h('figcaption', null, prose(block.text)), h('div', { 'data-live': block.id, dangerouslySetInnerHTML: { __html: drawn[block.id] } }));

const drawSection = (one: ContractSection, drawn: Drawn): ReactElement =>
  h('section', { key: one.id, className: 'doc-section doc-section--wide', 'aria-labelledby': one.id },
    h('div', null,
      h('h2', { id: one.id }, one.title), h('p', { className: 'doc-section__says' }, prose(one.says)),
      one.more ? h('p', { className: 'doc-section__more' }, 'In full: ', one.more.map((part, i) => h(Fragment, { key: part.slug }, i ? ', ' : '', h('a', { href: `/components/${part.slug}` }, part.name)))) : null),
    h('div', { className: 'doc-section__body' }, one.blocks.map((block, i) => h(Fragment, { key: i }, block.kind === 'live' ? drawLive(block, drawn) : drawBlock(block)))));

export function ContractsPage({ page, drawn }: { page: Contracts; drawn: Drawn }): ReactElement {
  return h('div', { className: 'doc' }, h(Head, { address: 'contracts' }),
    h('main', null,
      h('div', { className: 'doc-title' }, h('h1', null, page.name), h('p', { className: 'doc-lead' }, page.lead)),
      h(Jump, { to: page.sections.map((one) => ({ id: one.id, name: one.title })) }),
      page.sections.map((one) => drawSection(one, drawn))));
}
