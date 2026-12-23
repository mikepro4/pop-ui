// LibraryBrowser, groups under headings: the heading once before the chips of its groups, over the grid at the first of them
// that is shown, and in the details of a thing; where headings end the rest is apart. (In the list of every group:
// library-strip.test.ts.)
import { active, all, chips, got, item, key, Page, q, tile, type Props } from './library-page.test-helper.ts';
import { cleanup, mount } from './render.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement as h } from 'react';
import { rowsOf, sectionsOf, type LibraryGroup, type LibraryItem, type LibraryKind } from './library-browser.ts';

afterEach(cleanup);

const GROUPS: LibraryGroup[] = [
  { id: 'new', label: 'New' },
  { id: 'head', label: 'Headlines', under: 'Words' },
  { id: 'sub', label: 'Subtitles', under: 'Words', about: 'A step quieter.' },
  { id: 'none', label: 'Quotes', under: 'Said' },
  { id: 'small', label: 'Small', under: 'Labels' },
  { id: 'rest', label: 'The rest' },
];
const ITEMS: LibraryItem[] = ['new', 'head', 'sub', 'small', 'rest'].flatMap((group, g) => [0, 1, 2, 3, 4].map((i) => item(g * 10 + i, group, 'styles')));
const styles = (groups: LibraryKind['groups']): LibraryKind[] => [{ id: 'styles', label: 'Styles', ...(groups ? { groups } : {}) }];
const show = (more: Props = {}) => mount(h(Page, { got: got(), startKind: 'styles', more: { kinds: styles(undefined), items: ITEMS, groups: GROUPS, ...more } }));
/** The heads as drawn: a heading in brackets, then the name of the group; '|' where headings end. */
const heads = (): string[] => all('.pu-librarybrowser__row--head').map((row) => {
  const over = row.querySelector('.pu-librarybrowser__under');
  const name = row.querySelector('.pu-librarybrowser__groupname')!.textContent;
  return `${over ? `[${over.textContent}] ` : row.hasAttribute('data-over') ? '| ' : ''}${name}`;
});

test('over the grid a heading stands once, over the first of its groups that holds anything; the groups under it are marked, and apart where headings end', () => {
  show();
  assert.deepEqual(heads(), ['New', '[Words] Headlines', 'Subtitles', '[Labels] Small', '| The rest'], 'the heading of nothing is not written');
  assert.deepEqual(all('.pu-librarybrowser__row--head').map((row) => row.hasAttribute('data-under')), [false, true, true, true, false]);
  const head = q('.pu-librarybrowser__under')!.closest('[role="rowheader"]')!;
  assert.equal(head.textContent, 'WordsHeadlines5', 'it is heard with that group');
  cleanup();
  // A search inside the kind keeps them, over what it finds; one of every kind has its kinds.
  show({ query: 'item 23', searchIn: 'kind' });
  assert.deepEqual(heads(), ['[Words] Subtitles']);
  cleanup();
  show({ query: 'item 23' });
  assert.deepEqual(heads(), ['Styles']);
});

test('a head with a heading over it, one where headings end and one with neither are three heights', () => {
  const like = (groups: LibraryGroup[]) => rowsOf(sectionsOf(ITEMS, '', styles(undefined), groups, () => true), 5).flatMap((row) => (row.kind === 'head' ? [row.like] : []));
  assert.deepEqual(like(GROUPS), ['first head', 'over under head', 'under head, about', 'over under head', 'over head']);
  assert.deepEqual(like(GROUPS.map(({ under: _, ...group }) => group)), ['first head', 'head', 'head, about', 'head', 'head']);
});

test('among the chips each heading stands before the first of its groups, which a reader hears with it', () => {
  show({ kinds: styles(GROUPS), groups: [], group: 'new' });
  const line = [...q('.pu-librarybrowser__bar .pu-chips')!.children].map((el) => (el.className === 'pu-chips__under' ? `[${el.textContent}]` : el.querySelector('.pu-chips__word')!.textContent));
  assert.deepEqual(line, ['New', '[Words]', 'Headlines', 'Subtitles', '[Said]', 'Quotes', '[Labels]', 'Small', '[]', 'The rest']);
  assert.deepEqual(chips().map((chip) => chip.ownerDocument.getElementById(chip.getAttribute('aria-describedby') ?? '')?.textContent), [undefined, 'Words', 'Words', 'Said', 'Labels', undefined]);
});

test('in its details a thing is from its kind, its heading and its group', () => {
  show();
  key(tile('styles-11'), ' ');
  assert.equal(q('.pu-librarybrowser__crumb')!.textContent, 'Styles / Words / Headlines');
  key(active()!, 'Escape');
  key(tile('styles-1'), ' ');
  assert.equal(q('.pu-librarybrowser__crumb')!.textContent, 'Styles / New');
});
