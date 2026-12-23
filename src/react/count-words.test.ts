// A count in words: whole to ten thousand and short from there, never more than there are, in the page's own language.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wholeCount, writeCount } from './count-words.ts';

// The spaces that languages put in figures are of several kinds: here they are all one.
const plain = (words: string): string => words.replace(/[\s  ‏]/g, ' ').trim();

test('in English: every figure to 9,999, short from ten thousand, and never rounded up', () => {
  const written = [1, 99, 100, 999, 1000, 2839, 9999, 10_000, 12_900, 133_417, 999_999, 1_000_000, 1_290_000].map((n) => writeCount(n, 'en'));
  assert.deepEqual(written, ['1', '99', '100', '999', '1,000', '2,839', '9,999', '10k', '12k', '133k', '999k', '1M', '1.2M']);
  assert.deepEqual([2839, 133_417, 1_290_000].map((n) => wholeCount(n, 'en')), ['2,839', '133,417', '1,290,000']);
});

test('each language in its own way: its own marks, its own short form, and whole where it has none', () => {
  const of = (language: string): string[] => [2839, 133_417].map((n) => plain(writeCount(n, language)));
  assert.deepEqual(of('de'), ['2.839', '133.417']);
  assert.deepEqual(of('fr'), ['2 839', '133 k']);
  assert.deepEqual(of('ja'), ['2,839', '13万']);
  assert.deepEqual(of('nl'), ['2.839', '133k']);
});

test('a page in a language that is no language is counted in English', () => {
  assert.equal(writeCount(2839, 'no such_language'), '2,839');
  assert.equal(writeCount(133_417, 'no such_language'), '133k');
});
