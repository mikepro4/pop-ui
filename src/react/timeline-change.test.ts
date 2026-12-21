// What a gesture's commit is, from where it began, worked out with no page: the rule for each field of a key.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyMoves } from '../time/moves.ts';
import type { Key } from '../time/types.ts';
import { backTo, changeOf, gestureStart, noteInput, stillHeld } from './timeline-change.ts';

const row = (keys: Key[]) => [{ id: 'r', keys }];
const START = row([{ id: 'a', t: 0, v: 0, ease: 'linear' }, { id: 'b', t: 1, v: 10, ease: 'out' }]);

test('a tie given or taken is a change; a move that restates the key is none', () => {
  assert.equal(changeOf(null, START, [{ row: 'r', key: 'b', t: 1, tie: true }]).changed, true);
  assert.equal(changeOf(null, START, [{ row: 'r', key: 'b', t: 1, v: 10 }]).changed, false);
  const tied = row([{ id: 'a', t: 0, v: 0, ease: 'linear' }, { id: 'b', t: 1, v: 10, ease: 'out', tie: true }]);
  assert.equal(changeOf(null, tied, [{ row: 'r', key: 'b', t: 1, tie: false }]).changed, true);
});

test('a time gesture owns the time: a value given from outside meanwhile is carried into value and from alike', () => {
  const start = gestureStart(START);
  noteInput(start, [{ row: 'r', key: 'b', t: 1.5 }], undefined, START);
  const now = applyMoves(START, [{ row: 'r', key: 'b', t: 1.5, v: 77 }]);
  const c = changeOf(start, now, [{ row: 'r', key: 'b', t: 2 }]);
  const end = applyMoves(now, c.value);
  assert.deepEqual(end[0]!.keys.find((k) => k.id === 'b'), { id: 'b', t: 2, v: 77, ease: 'out' });
  assert.deepEqual(applyMoves(end, c.from)[0]!.keys.find((k) => k.id === 'b'), { id: 'b', t: 1, v: 77, ease: 'out' });
});

test('a key taken away from outside is held no more: its moves are not sent, it is not committed, nor put back by a cancel', () => {
  const start = gestureStart(START);
  noteInput(start, [{ row: 'r', key: 'b', t: 1.5 }], undefined, START);
  const now = applyMoves(START, [{ row: 'r', key: 'b', t: 0, deleted: true }]);
  assert.deepEqual(stillHeld(start, now, [{ row: 'r', key: 'b', t: 2 }]), []);
  assert.deepEqual(changeOf(start, now, [{ row: 'r', key: 'b', t: 2 }]).value, []);
  assert.ok(!backTo(start, now).some((m) => m.key === 'b'));
});
