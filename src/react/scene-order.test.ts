// Scenes put into another order: a block among the rest, the place nearest to it, one step by the keys, and where
// every scene stands meanwhile.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { carriedShifts, inPlaceOf, insertBlock, nearestSlot, stepBlock } from './scene-order.ts';

const film = ['a', 'b', 'c', 'd', 'e'];
const set = (...ids: string[]): Set<string> => new Set(ids);

test('a block stands together, in the order of the film, before the place asked for', () => {
  assert.deepEqual(insertBlock(film, set('d'), 0), ['d', 'a', 'b', 'c', 'e']);
  assert.deepEqual(insertBlock(film, set('e', 'b'), 1), ['a', 'b', 'e', 'c', 'd']);
  assert.deepEqual(insertBlock(film, set('a'), 9), ['b', 'c', 'd', 'e', 'a'], 'past the end is the end');
  assert.deepEqual(insertBlock(film, set('c'), -2), ['c', 'a', 'b', 'd', 'e']);
  assert.deepEqual(insertBlock(film, set('c'), 2), film, 'its own place');
});

test('the nearest place turns at the middle of a scene', () => {
  const widths = [24, 100, 60];
  assert.equal(nearestSlot(widths, -40), 0);
  assert.equal(nearestSlot(widths, 12), 0);
  assert.equal(nearestSlot(widths, 12.5), 1);
  assert.equal(nearestSlot(widths, 74), 1);
  assert.equal(nearestSlot(widths, 74.5), 2);
  assert.equal(nearestSlot(widths, 155), 3);
  assert.equal(nearestSlot([], 40), 0);
});

test('one step by the keys: past one scene, never past the end, several together', () => {
  assert.deepEqual(stepBlock(film, set('c'), 1), ['a', 'b', 'd', 'c', 'e']);
  assert.deepEqual(stepBlock(film, set('c'), -1), ['a', 'c', 'b', 'd', 'e']);
  assert.equal(stepBlock(film, set('a'), -1), null);
  assert.equal(stepBlock(film, set('e'), 1), null);
  assert.deepEqual(stepBlock(film, set('b', 'c'), 1), ['a', 'd', 'b', 'c', 'e']);
  assert.deepEqual(stepBlock(film, set('b', 'c'), -1), ['b', 'c', 'a', 'd', 'e']);
  // Apart: they come together beside the scene they pass, whichever way.
  assert.deepEqual(stepBlock(film, set('b', 'd'), 1), ['a', 'c', 'e', 'b', 'd']);
  assert.deepEqual(stepBlock(film, set('b', 'd'), -1), ['b', 'd', 'a', 'c', 'e']);
  // Apart, with the one that leads at the end already: nothing to pass, and they stay where they are.
  assert.equal(stepBlock(film, set('b', 'e'), 1), null);
  assert.equal(stepBlock(film, set('a', 'd'), -1), null);
  assert.equal(stepBlock(film, set(...film), 1), null, 'nothing left to pass');
  assert.equal(stepBlock(film, set('no such'), 1), null);
});

test('while a block is carried the others make room, and everything between them stays joined', () => {
  const places = { x: [0, 24, 124, 184, 224], w: [24, 100, 60, 40, 24] };
  // The third (60 wide) held with its start at 10, before the second.
  const shifts = carriedShifts(places, [2], 10, 1);
  assert.equal(shifts.get(2), 10 - 124);
  assert.equal(shifts.get(0), undefined, 'the first keeps its place');
  assert.equal(shifts.get(1), 60, 'the second makes room for it');
  assert.equal(shifts.get(3), undefined);
  // Two that stand apart are carried side by side.
  const two = carriedShifts(places, [0, 3], 50, 0);
  assert.equal(two.get(0), 50);
  assert.equal(two.get(3), 50 + 24 - 184);
  assert.equal(two.get(1), 64 - 24, 'the first of those left stands after the block');
});

test('in the place of one that left stands the next that stayed, else the last before it', () => {
  const stay = (...ids: string[]) => (id: string): boolean => ids.includes(id);
  assert.equal(inPlaceOf(film, 'b', stay('a', 'c', 'd')), 'c');
  assert.equal(inPlaceOf(film, 'b', stay('a', 'e')), 'e');
  assert.equal(inPlaceOf(film, 'e', stay('a', 'c')), 'c');
  assert.equal(inPlaceOf(film, 'b', stay()), undefined);
  assert.equal(inPlaceOf(film, 'never here', stay('a')), undefined);
});
