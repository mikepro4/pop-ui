// One fault in eight views is told once; the worst comes first, and one bad rule does not hide the others.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chosen, inOrder, join, sayViews, type Met } from './join.ts';
import type { RuleName } from './rules/rule.ts';
import { VIEWS } from './views.ts';

const [deskLight, deskDark, , smallDark] = VIEWS as [(typeof VIEWS)[number], (typeof VIEWS)[number], (typeof VIEWS)[number], (typeof VIEWS)[number]];
const fault = (rule: RuleName, kind: string, selector: string, off: number, view = deskLight, page = 'http://localhost:3000/'): Met => ({ rule, kind, at: { selector, words: 'Play' }, says: `${off}`, needs: null, todo: '', off, page, view, looked: VIEWS });

test('the same place in more views is one place, and says how it is where it is worst', () => {
  const [kind, ...more] = join([fault('target', 'small a', '.play', 0.2), fault('target', 'small a', '.play', 0.6, smallDark), fault('target', 'small a', '.stop', 0.3, deskDark)]);
  assert.equal(more.length, 0);
  assert.equal(kind!.says, '0.6');
  assert.deepEqual(kind!.places.map(({ selector, says, views }) => [selector, says, views.length]), [['.play', '0.6', 2], ['.stop', '0.3', 1]]);
});

test('the same place of two pages is two places', () => {
  const [kind] = join([fault('circle', 'i', '.dot', 1), fault('circle', 'i', '.dot', 1, deskLight, 'http://localhost:3000/more')]);
  assert.deepEqual(kind!.places.map((one) => one.page), ['http://localhost:3000/', 'http://localhost:3000/more']);
});

test('by rule in their order, then by how far off', () => {
  const kinds = join([fault('edge', 'a', '.a', 9), fault('name', 'b', '.b', 0.7), fault('name', 'c', '.c', 1), fault('keyboard', 'd', '.d', 1)]);
  assert.deepEqual(kinds.map((one) => `${one.rule} ${one.places[0]!.selector}`), ['keyboard .d', 'name .c', 'name .b', 'edge .a']);
});

test('what is told is the same however the views came in', () => {
  const [one, two] = ['http://localhost:3000/', 'http://localhost:3000/more'];
  const all = [fault('name', 'a', '.a', 1), fault('name', 'a', '.b', 1), fault('name', 'a', '.c', 1, deskDark), fault('name', 'a', '.d', 1, deskLight, two)];
  const said = (met: readonly Met[]) => join(inOrder(met, [one, two], VIEWS))[0]!.places.map((place) => place.selector).join(' ');
  assert.equal(said(all), '.a .b .c .d');
  assert.equal(said([all[3]!, all[2]!, all[0]!, all[1]!]), '.a .b .c .d');
});

test('ten are chosen so that each rule has its worst before any has its second, and none has more than its share', () => {
  const kinds = join([...Array.from({ length: 20 }, (_, i) => fault('contrast', `c${i}`, `.c${i}`, 1 - i / 100)), fault('circle', 'x', '.x', 0.1), fault('pill', 'y', '.y', 0.1)]);
  assert.deepEqual(chosen(kinds, 10, 3).map((one) => one.places[0]!.selector), ['.c0', '.c1', '.c2', '.y', '.x']);
  assert.deepEqual(chosen(kinds, 2, 3).map((one) => one.places[0]!.selector), ['.c0', '.y']);
});

test('where it is wrong is said where that is not everywhere it was looked for', () => {
  const of = (...names: string[]) => VIEWS.filter((one) => names.some((name) => name.split('-').every((part) => part === one.size || part === one.theme)));
  assert.equal(sayViews(VIEWS, VIEWS), '');
  assert.equal(sayViews(of('desk'), VIEWS), 'at a desk');
  assert.equal(sayViews(of('360', '390', '430'), VIEWS), 'on a phone');
  assert.equal(sayViews(of('360'), VIEWS), 'at 360');
  assert.equal(sayViews(of('360', '390'), VIEWS), 'at 360 and 390');
  assert.equal(sayViews(of('dark'), VIEWS), 'in the dark');
  assert.equal(sayViews(of('360-dark', '390-dark', '430-dark'), VIEWS), 'on a phone in the dark');
  assert.equal(sayViews(of('desk-light', '360-light'), VIEWS), 'at a desk and at 360 in light');
  assert.equal(sayViews(of('desk-light', '360-dark'), VIEWS), 'in 2 of 8 views');
  assert.equal(sayViews(of('desk'), of('desk')), '');
});
