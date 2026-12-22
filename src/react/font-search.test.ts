// The sums of the font picker's list: ranks, filters, the rows with their pinned groups, where a key goes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fontRows, isNarrowed, nextRow, scriptsOf, searchFonts, wholeKey, type FontFamily } from './font-search.ts';

const font = (family: string, more: Partial<FontFamily> = {}): FontFamily => ({ family, ...more });
const names = (list: readonly FontFamily[]): string[] => list.map((f) => f.family);

test('a search ranks the name itself, then one that begins with it, a word that does, one that holds it, one that holds every word', () => {
  const list = ['Old Monogram', 'Quick Mono', 'Sermono', 'Monolith', 'Mono', 'Mono Sans', 'Mo No'].map((n) => font(n));
  assert.deepEqual(names(searchFonts(list, 'mono')), ['Mono', 'Monolith', 'Mono Sans', 'Old Monogram', 'Quick Mono', 'Sermono']);
  assert.deepEqual(names(searchFonts(list, 'sans mono')), ['Mono Sans'], 'every word, in any order');
  assert.deepEqual(names(searchFonts(list, 'mono x')), []);
});

test('a search forgives case, accents and spaces; within a rank the list’s own order; with nothing typed the whole of it', () => {
  const list = ['Zeta Élan', 'Élan', 'Alpha elan'].map((n) => font(n));
  assert.deepEqual(names(searchFonts(list, '  ELAN ')), ['Élan', 'Zeta Élan', 'Alpha elan']);
  assert.deepEqual(names(searchFonts(list, ' ')), names(list));
});

test('a family is searched by the name it is shown under', () => {
  const list = [font('u_18', { label: 'Our Grotesk' }), font('Other')];
  assert.deepEqual(names(searchFonts(list, 'our g')), ['u_18']);
  assert.deepEqual(names(searchFonts(list, 'u_18')), []);
});

test('the filters leave what has what they ask, together', () => {
  const list = [
    font('A', { category: 'serif', variable: true, axes: ['wght'], italic: true, scripts: ['latin'] }),
    font('B', { category: 'serif', variable: true, axes: ['wght', 'wdth'], scripts: ['latin', 'greek'] }),
    font('C', { category: 'display' }),
  ];
  assert.deepEqual(names(searchFonts(list, '', { category: 'serif' })), ['A', 'B']);
  assert.deepEqual(names(searchFonts(list, '', { width: true })), ['B']);
  assert.deepEqual(names(searchFonts(list, '', { variable: true, italic: true })), ['A']);
  assert.deepEqual(names(searchFonts(list, 'b', { script: 'greek' })), ['B']);
  assert.deepEqual(names(searchFonts(list, 'a', { script: 'greek' })), []);
  assert.deepEqual(scriptsOf(list), ['latin', 'greek']);
  assert.equal(isNarrowed(' ', { variable: false }), false);
  assert.equal(isNarrowed('', { category: 'serif' }), true);
});

test('with nothing asked the pinned groups stand first under their headings, then all; asked, the answers alone', () => {
  const list = ['A', 'B', 'C'].map((n) => font(n));
  const pinned = [{ title: 'Recent', families: ['C', 'C', 'Gone'] }, { title: 'Empty', families: ['Gone'] }, { title: 'Ours', families: ['A'] }];
  const rows = fontRows(list, '', {}, pinned, 'All fonts');
  assert.deepEqual(rows.map((r) => r.heading ?? `${r.font.family}${r.place}`), ['Recent', 'C1', 'Ours', 'A2', 'All fonts', 'A3', 'B4', 'C5']);
  assert.equal(new Set(rows.map((r) => r.key)).size, rows.length, 'every row its own key, a family pinned too');
  assert.equal(rows.at(-1)!.key, wholeKey('C'));
  assert.deepEqual(fontRows(list, 'b', {}, pinned, 'All fonts').map((r) => r.heading ?? r.font.family), ['B']);
  assert.deepEqual(fontRows(list, '', {}, [], 'All fonts').map((r) => r.heading ?? r.font.family), ['A', 'B', 'C'], 'no heading over a list alone');
  assert.deepEqual(fontRows(list, '', {}, [pinned[1]!], 'All fonts').length, 3);
});

test('a key goes from family to family past the headings, held at the ends', () => {
  const rows = fontRows(['A', 'B', 'C'].map((n) => font(n)), '', {}, [{ title: 'Recent', families: ['C'] }], 'All');
  // heading C heading A B C
  assert.equal(nextRow(rows, -1, 1), 1);
  assert.equal(nextRow(rows, 1, 1), 3);
  assert.equal(nextRow(rows, 3, -1), 1);
  assert.equal(nextRow(rows, 1, -1), 1, 'the first stays');
  assert.equal(nextRow(rows, 5, 8), 5);
  assert.equal(nextRow(rows, 5, -8), 1);
  assert.equal(nextRow([], -1, 1), -1);
  assert.equal(nextRow([{ key: 'h', heading: 'H' }], -1, 1), -1);
});
