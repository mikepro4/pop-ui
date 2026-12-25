// Search: the package's own command palette over the site's pages. It is asked for at the first press of Search or ⌘ K
// (reader.ts), and reads what there is from /llms.txt, which has a line for every page that is on the site.
import { createElement as h, useEffect, useState, type ReactElement } from 'react';
import { createRoot } from 'react-dom/client';
import { CommandPalette, type PaletteItem, type PaletteSource } from '../../src/draft/index.ts';

export type Found = { group: string; name: string; to: string; says: string };

/** The pages as /llms.txt lists them: a heading, and under it a line for each. */
export function readPages(text: string): Found[] {
  let group = '';
  return text.split('\n').flatMap((line) => {
    const head = /^## (.+)$/.exec(line);
    if (head) group = head[1] ?? '';
    const one = /^- \[([^\]]+)\]\(https?:\/\/[^/)]+(\/[^)]+)\.md\)(?: `[^`]*`)?: (.+)$/.exec(line);
    return one ? [{ group, name: one[1] ?? '', to: one[2] ?? '', says: one[3] ?? '' }] : [];
  });
}

/** What is a page to read, and not a text for a program alone. */
const isPage = (one: Found): boolean => one.to !== '/start';
let pages: Promise<Found[]> | undefined;
const find = (guide: boolean) => async (): Promise<PaletteItem[]> => {
  pages ??= fetch('/llms.txt').then((answer) => (answer.ok ? answer.text() : Promise.reject(new Error(String(answer.status))))).then(readPages);
  // One that failed is asked for again.
  pages.catch(() => (pages = undefined));
  return (await pages).filter((one) => isPage(one) && !one.to.startsWith('/components/') === guide).map((one) => ({ id: one.to, label: one.name, words: one.says, where: guide ? '' : one.group, run: () => location.assign(one.to) }));
};
const SOURCES: PaletteSource[] = [{ id: 'parts', title: 'Components', most: 6, find: find(false) }, { id: 'guides', title: 'Guides', find: find(true) }];

function Search(): ReactElement {
  const [open, setOpen] = useState(true);
  useEffect(() => {
    const turn = (): void => setOpen((was) => !was);
    addEventListener('site-search', turn);
    return () => removeEventListener('site-search', turn);
  }, []);
  return h(CommandPalette, { open, onOpenChange: setOpen, registry: null, sources: SOURCES, keys: false, label: 'Search POP UI', placeholder: 'Find a part or a guide' });
}

/** Its first press opens it; each after that is an event the page sends. */
export function begin(): void {
  createRoot(document.body.appendChild(document.createElement('div'))).render(h(Search));
}
