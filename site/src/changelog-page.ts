// The changelog's pages: the list of releases, and one release with everything in it.
import { createElement as h, Fragment, type ReactElement, type ReactNode } from 'react';
import type { ChangeBlock, Entry, Release } from './changelog.ts';
import { drawCode } from './code.ts';
import { Find, Shell, Jump } from './part-page.ts';
import { leadsTo } from './sections.ts';

type Pages = Readonly<Record<string, string>>;

/** The file's own marks: `code`, **strong**, [words](an address), an address by itself. A part's name is a link to its page, once in an entry. */
function inline(text: string, pages: Pages, linked: Set<string>): ReactNode {
  return text.split(/(`[^`]+`|\*\*[^*]+\*\*|\[[^[\]]+\]\([^)\s]+\)|https:\/\/[^\s)]*[^\s).,:;])/).map((one, i) => {
    if (i % 2 === 0) return one;
    if (one.startsWith('**')) return h('strong', { key: i }, inline(one.slice(2, -2), pages, linked));
    if (one.startsWith('https')) return h('a', { key: i, href: one }, one.replace('https://', ''));
    const [, words = '', to = ''] = /^\[([^[\]]+)\]\((.+)\)$/.exec(one) ?? [];
    if (to) return h('a', { key: i, href: leadsTo(to) }, words);
    const code = one.slice(1, -1);
    const slug = /^<?([A-Za-z]\w*)(?:\.\w+)*(?:\(\))?(?: ?\/?>)?$/.exec(code)?.[1];
    const page = slug && Object.hasOwn(pages, slug) ? pages[slug] : undefined;
    const drawn = h('code', { key: i }, code);
    if (!page || linked.has(page)) return drawn;
    linked.add(page);
    return h('a', { key: i, href: `/components/${page}` }, drawn);
  });
}

/** How far the first sentence goes, not looking into code. */
function sentence(text: string, ends = /^[\s\S]{12,}?[.:](?=\s|$)/): number {
  const bare = text.replace(/`[^`]+`/g, (one) => '_'.repeat(one.length));
  return ends.exec(bare)?.[0].length ?? text.length;
}

function drawEntry(entry: Entry, pages: Pages, linked = new Set<string>()): ReactNode {
  const first = sentence(entry.text);
  return h(Fragment, null,
    h('p', null, h('span', { className: 'doc-change__first' }, inline(entry.text.slice(0, first), pages, linked)), inline(entry.text.slice(first), pages, linked)),
    entry.code ? drawCode(entry.code) : null,
    entry.under.length ? h('ul', { className: 'doc-list' }, entry.under.map((one, i) => h('li', { key: i }, drawEntry(one, pages, linked)))) : null);
}

function drawBlock(block: ChangeBlock, pages: Pages): ReactElement {
  const words = (text: string): ReactNode => inline(text, pages, new Set());
  switch (block.kind) {
    case 'text':
      return h('p', null, words(block.text));
    case 'entries':
      return h('ul', { className: 'doc-changes' }, block.entries.map((one, i) => h('li', { key: i, 'data-find': '' }, drawEntry(one, pages))));
    case 'table':
      return h('table', { className: 'doc-was' }, h('thead', null, h('tr', null, block.heads.map((one) => h('th', { key: one, scope: 'col' }, one)))), h('tbody', null, block.rows.map((row, i) => h('tr', { key: i }, row.map((one, j) => h(j ? 'td' : 'th', { key: j, scope: j ? undefined : 'row' }, words(one)))))));
  }
}

const dated = (one: Release): string => one.date || 'Not released: some of it is in a prerelease';

export function ChangelogPage({ releases, lead, pages }: { releases: readonly Release[]; lead: string; pages: Pages }): ReactElement {
  return h(Shell, { address: 'changelog' },
    h('main', null,
      h('div', { className: 'doc-title' }, h('h1', null, 'Changelog'), h('p', { className: 'doc-lead' }, lead)),
      releases.map((one) => h('section', { key: one.slug, className: 'doc-section', 'aria-labelledby': `of-${one.slug}` },
        h('div', null, h('h2', { id: `of-${one.slug}` }, h('a', { href: `/changelog/${one.slug}` }, one.name)), h('p', { className: 'doc-section__says' }, dated(one))),
        h('div', { className: 'doc-section__body' },
          h('p', null, inline(one.says.slice(0, sentence(one.says, /^[\s\S]*?\.(?=\s|$)/)), pages, new Set())),
          h('ul', { className: 'doc-counts' }, one.groups.map((group) => h('li', { key: group.id }, h('a', { href: `/changelog/${one.slug}#${group.id}` }, group.title), ` ${group.count}`))))))));
}

export function ReleasePage({ release, pages }: { release: Release; pages: Pages }): ReactElement {
  const all = release.groups.reduce((sum, one) => sum + one.count, 0);
  return h(Shell, { address: `changelog/${release.slug}` },
    h('main', null,
      h('div', { className: 'doc-title' }, h('h1', null, release.name), h('p', { className: 'doc-lead' }, dated(release)), h(Find, { label: `Find in ${all} changes`, within: 'changes', one: 'change', many: 'changes' })),
      h(Jump, { to: release.groups.map((one) => ({ id: one.id, name: `${one.title} ${one.count}` })) }),
      release.says ? h('div', { className: 'doc-release__says' }, release.says.split('\n').filter(Boolean).map((text, i) => h('p', { key: i }, inline(text, pages, new Set())))) : null,
      h('div', { id: 'changes' }, release.groups.map((group) => h('section', { key: group.id, className: 'doc-section doc-section--wide', 'aria-labelledby': group.id, 'data-finds': '' }, h('div', null, h('h2', { id: group.id }, group.title)), h('div', { className: 'doc-section__body' }, group.blocks.map((block, i) => h(Fragment, { key: i }, drawBlock(block, pages)))))))));
}
