import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyMoves, commitMoves, valueAt, type Key, type KeyMove } from './index.ts';

type Row = { id: string; name: string; keys: Key[] };

const start: Row[] = [
  {
    id: 'opacity',
    name: 'Opacity',
    keys: [
      { id: 'a', t: 0.4, v: 0, ease: 'linear' },
      { id: 'b', t: 0.9, v: 100, ease: 'cubic-bezier(0.16, 1, 0.3, 1)', tie: true },
      { id: 'c', t: 2.6, v: 100, ease: 'hold' },
    ],
  },
  {
    id: 'size',
    name: 'Size',
    keys: [
      { id: 'd', t: 1, v: 10, ease: 'linear' },
      { id: 'e', t: 1, v: 20, ease: 'linear' },
      { id: 'f', t: 2, v: 30, ease: 'out' },
    ],
  },
];

const frozen = structuredClone(start);

function roundTrip(moves: KeyMove[]): Row[] {
  const { value, from } = commitMoves(start, moves);
  const after = applyMoves(start, value);
  assert.deepEqual(applyMoves(after, from), start, JSON.stringify(moves));
  // Redo after undo gives the change again.
  assert.deepEqual(applyMoves(applyMoves(after, from), value), after);
  assert.deepEqual(start, frozen, 'the given tracks are never changed');
  return after;
}

test('a move, an edit, a copy (a new key), a delete: value then from gives back the start', () => {
  roundTrip([{ row: 'opacity', key: 'b', t: 1.1 }]);
  roundTrip([{ row: 'opacity', key: 'b', t: 0.9, v: 50, ease: 'in-out', tie: false }]);
  roundTrip([{ row: 'opacity', key: 'copy', t: 1.5, v: 100, ease: 'cubic-bezier(0.16, 1, 0.3, 1)' }]);
  roundTrip([{ row: 'opacity', key: 'c', t: 2.6, deleted: true }]);
  roundTrip([
    { row: 'opacity', key: 'a', t: 0.5 },
    { row: 'opacity', key: 'b', t: 1 },
    { row: 'size', key: 'f', t: 2.5 },
  ]);
});

test('a key landing on another takes its place, and the undo brings the other back', () => {
  const after = roundTrip([{ row: 'opacity', key: 'a', t: 0.9 }]);
  assert.deepEqual(
    after[0]!.keys.map((k) => k.id),
    ['a', 'c'],
  );
  const { value } = commitMoves(start, [{ row: 'opacity', key: 'a', t: 0.9 }]);
  assert.ok(value.some((m) => m.key === 'b' && m.deleted));
});

test('moving one key of two at one moment away and back keeps the other', () => {
  const after = roundTrip([{ row: 'size', key: 'd', t: 1.5 }]);
  assert.deepEqual(
    after[1]!.keys.map((k) => k.id),
    ['e', 'd', 'f'],
  );
});

test('keys that swap places in one change do not replace each other', () => {
  const after = roundTrip([
    { row: 'opacity', key: 'a', t: 0.9 },
    { row: 'opacity', key: 'b', t: 0.4 },
  ]);
  assert.deepEqual(
    after[0]!.keys.map((k) => `${k.id}@${k.t}`),
    ['b@0.4', 'a@0.9', 'c@2.6'],
  );
});

test('a new key takes linear and the value the track has there; keys come back sorted; times to a millionth', () => {
  const [opacity] = applyMoves([start[0]!], [{ row: 'opacity', key: 'n', t: 0.65000001 }]);
  const added = opacity!.keys.find((k) => k.id === 'n')!;
  assert.equal(added.ease, 'linear');
  assert.equal(added.t, 0.65);
  assert.equal(added.v, valueAt(start[0]!, 0.65));
  assert.deepEqual(
    opacity!.keys.map((k) => k.id),
    ['a', 'n', 'b', 'c'],
  );
  // A row no move names is the same object; its other fields are kept.
  const both = applyMoves(start, [{ row: 'size', key: 'f', t: 3 }]);
  assert.equal(both[0], start[0]);
  assert.equal(both[1]!.name, 'Size');
});

test('a model of one’s own gives the value of a new key', () => {
  const model = { valueAt: () => 7, easeAt: (_: string, p: number) => p };
  const [opacity] = applyMoves([start[0]!], [{ row: 'opacity', key: 'n', t: 0.65 }], model);
  assert.equal(opacity!.keys.find((k) => k.id === 'n')!.v, 7);
});

test('a key added without a value to a track with no value yet is skipped, never stored as NaN', () => {
  const empty = [{ id: 'glow', keys: [] as Key[] }];
  assert.deepEqual(applyMoves(empty, [{ row: 'glow', key: 'n', t: 1 }])[0]!.keys, []);
  // The same after taking the only key away and adding its id again in one list.
  const one = [{ id: 'glow', keys: [{ id: 'a', t: 0, v: 3, ease: 'linear' }] as Key[] }];
  const moves: KeyMove[] = [
    { row: 'glow', key: 'a', t: 0, deleted: true },
    { row: 'glow', key: 'a', t: 2 },
  ];
  assert.deepEqual(applyMoves(one, moves)[0]!.keys, []);
  // Given a value, it is added.
  assert.deepEqual(applyMoves(empty, [{ row: 'glow', key: 'n', t: 1, v: 4 }])[0]!.keys, [{ id: 'n', t: 1, v: 4, ease: 'linear' }]);
  // And the commit of a skipped add changes nothing.
  const { value, from } = commitMoves(empty, [{ row: 'glow', key: 'n', t: 1 }]);
  assert.deepEqual([value, from], [[], []]);
});

test('the commit writes an added key whole, so redo does not depend on the model given later', () => {
  const seven = { valueAt: () => 7 };
  const { value, from } = commitMoves([start[0]!], [{ row: 'opacity', key: 'n', t: 1.5 }], seven);
  const added = value.find((m) => m.key === 'n')!;
  assert.equal(added.v, 7);
  assert.equal(added.ease, 'linear');
  // Redo with no model, or another one, gives the same key.
  const undone = applyMoves(applyMoves([start[0]!], value), from);
  assert.deepEqual(undone, [start[0]]);
  const redone = applyMoves(undone, value, { valueAt: () => 99 });
  assert.equal(redone[0]!.keys.find((k) => k.id === 'n')!.v, 7);
});

test('a key moved twice in one list replaces only the key at its final place', () => {
  const row = [
    {
      id: 'size',
      keys: [
        { id: 'a', t: 1, v: 1, ease: 'linear' },
        { id: 'b', t: 2, v: 2, ease: 'linear' },
        { id: 'c', t: 3, v: 3, ease: 'linear' },
      ] as Key[],
    },
  ];
  const moves: KeyMove[] = [
    { row: 'size', key: 'a', t: 2 },
    { row: 'size', key: 'a', t: 3 },
  ];
  assert.deepEqual(
    applyMoves(row, moves)[0]!.keys.map((k) => `${k.id}@${k.t}`),
    ['b@2', 'a@3'],
  );
  const { value, from } = commitMoves(row, moves);
  assert.deepEqual(applyMoves(applyMoves(row, value), from), row);
});

test('a move that gives only a time keeps the key’s value, easing and tie', () => {
  const [opacity] = applyMoves([start[0]!], [{ row: 'opacity', key: 'b', t: 1.3 }]);
  assert.deepEqual(
    opacity!.keys.find((k) => k.id === 'b'),
    { id: 'b', t: 1.3, v: 100, ease: 'cubic-bezier(0.16, 1, 0.3, 1)', tie: true },
  );
  // A time-only move through the commit keeps them too, in value and after undo and redo.
  const { value } = commitMoves([start[0]!], [{ row: 'opacity', key: 'c', t: 2.2 }]);
  assert.equal(value.find((m) => m.key === 'c')!.ease, 'hold');
});
