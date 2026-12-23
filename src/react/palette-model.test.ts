// The sums of a palette: its sections as they are drawn, a place beside a colour and past the end of its section, what a
// palette is with a colour moved there (null where nothing would change), and a name that no colour has.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { PaletteColour } from './palette-context.ts';
import { freeName, moveColour, placeBeside, sectionsOf } from './palette-model.ts';

/** "a b:x c:x": three colours, two of them in the group x. */
const made = (text: string): PaletteColour[] => text.split(' ').filter(Boolean).map((one) => {
  const [id, group] = one.split(':');
  return { id: id!, name: id!.toUpperCase(), value: '#808080', ...(group === undefined ? {} : { group }) };
});
const told = (colours: readonly PaletteColour[] | null): string | null => colours && colours.map((one) => (one.group === undefined ? one.id : `${one.id}:${one.group}`)).join(' ');
const GROUPS = [{ id: 'x', name: 'Grounds' }, { id: 'y', name: 'Accents' }];

test('the colours of no group come first, then each group in the order it is given, then those only a colour names', () => {
  const colours = made('a:y b c:other d:x e:y f:');
  assert.deepEqual(sectionsOf(colours, GROUPS).map((section) => [section.group, section.name, section.colours.map((one) => one.id).join('')]), [
    [undefined, undefined, 'bf'],
    ['x', 'Grounds', 'd'],
    ['y', 'Accents', 'ae'],
    ['other', 'other', 'c'],
  ]);
});

test('a group that holds nothing is drawn only where a colour can be put in it, and none is made up', () => {
  assert.deepEqual(sectionsOf(made('a:y'), GROUPS).map((section) => section.name), ['Accents']);
  assert.deepEqual(sectionsOf(made('a:y'), GROUPS, true).map((section) => [section.name, section.colours.length]), [['Grounds', 0], ['Accents', 1]]);
  assert.deepEqual(sectionsOf([], [], true), []);
});

test('a place up or down is among its own, then in the next section: its top going down, its foot going up', () => {
  const sections = sectionsOf(made('a b c:y d:y'), GROUPS, true);
  assert.deepEqual(placeBeside(sections, 'a', 1), { group: undefined, before: undefined });
  assert.deepEqual(placeBeside(sections, 'b', -1), { group: undefined, before: 'a' });
  assert.deepEqual(placeBeside(sections, 'b', 1), { group: 'x', before: undefined }, 'into the one that holds nothing');
  assert.deepEqual(placeBeside(sections, 'c', -1), { group: 'x', before: undefined });
  const full = sectionsOf(made('a b c:y d:y'), GROUPS);
  assert.deepEqual(placeBeside(full, 'b', 1), { group: 'y', before: 'c' });
  assert.deepEqual(placeBeside(full, 'c', -1), { group: undefined, before: undefined });
  assert.equal(placeBeside(full, 'a', -1), null, 'nothing before the first');
  assert.equal(placeBeside(full, 'd', 1), null, 'nor after the last');
  assert.equal(placeBeside(full, 'gone', 1), null);
});

test('a colour moved lands before the one named, or last of the group, and the others keep their order', () => {
  const colours = made('a b:x c d:x e:y');
  assert.equal(told(moveColour(colours, 'a', { group: undefined, before: undefined })), 'b:x c a d:x e:y');
  assert.equal(told(moveColour(colours, 'd', { group: 'x', before: 'b' })), 'a d:x b:x c e:y');
  assert.equal(told(moveColour(colours, 'a', { group: 'y', before: 'e' })), 'b:x c d:x a:y e:y');
  assert.equal(told(moveColour(colours, 'e', { group: undefined, before: 'a' })), 'e a b:x c d:x', 'out of its group, whose name it no longer carries');
  assert.ok(!('group' in moveColour(colours, 'e', { group: undefined, before: 'a' })![0]!));
  assert.equal(told(moveColour(colours, 'a', { group: 'z', before: undefined })), 'b:x c d:x e:y a:z', 'into one that holds nothing');
});

test('moved among its own it is the very colour it was; what it was given is never written on', () => {
  const colours = made('a b c');
  const before = JSON.stringify(colours);
  const next = moveColour(colours, 'a', { group: undefined, before: 'c' })!;
  assert.ok(next[1] === colours[0] && next[0] === colours[1]);
  assert.equal(JSON.stringify(colours), before);
});

test('a place where it stands already, one before a colour that is not there, and one for no colour, are nothing', () => {
  const colours = made('a b:x c d:x');
  assert.equal(moveColour(colours, 'a', { group: undefined, before: 'a' }), null);
  assert.equal(moveColour(colours, 'a', { group: undefined, before: 'c' }), null, 'before the next of its own');
  assert.equal(moveColour(colours, 'd', { group: 'x', before: undefined }), null, 'last where it is last');
  assert.equal(moveColour(colours, 'a', { group: undefined, before: 'gone' }), null);
  assert.equal(moveColour(colours, 'gone', { group: undefined, before: 'a' }), null);
});

test('a new name has the first number past the count that no colour is called by', () => {
  const name = (n: number): string => `Tint ${n}`;
  assert.equal(freeName([], name), 'Tint 1');
  assert.equal(freeName(made('a b'), name), 'Tint 3');
  const taken = ['Tint 3', 'Tint 4', 'Tint 1'].map((one, i) => ({ id: String(i), name: one, value: '#808080' }));
  assert.equal(freeName(taken.slice(0, 2), name), 'Tint 5');
  assert.equal(freeName(taken, name), 'Tint 5');
  // Words that leave the number out: the name is given again, and the search for another ends.
  assert.equal(freeName([{ id: 'a', name: 'New', value: '#808080' }], () => 'New'), 'New');
});
