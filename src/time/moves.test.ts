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
