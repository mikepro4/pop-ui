// Steps by the keys (keySteps) and the rule for a key still down after Esc (escapedKey).
import './dom.test-helper.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { commitHold } from './commit-hold.ts';
import { escapedKey, keySteps } from './key-steps.ts';
import type { Commit } from './types.ts';

test('escapedKey: after Esc, repeats of that key are left alone until it is released, or pressed again', () => {
  const e = escapedKey();
  assert.equal(e.ignores({ key: 'ArrowUp', repeat: true }), false, 'nothing escaped yet');
  e.escaped('ArrowUp');
  assert.equal(e.ignores({ key: 'ArrowUp', repeat: true }), true);
  assert.equal(e.ignores({ key: 'ArrowDown', repeat: true }), false, 'another key is its own');
  assert.equal(e.ignores({ key: 'ArrowUp', repeat: true }), true, 'still down');
  e.released('ArrowDown');
  assert.equal(e.ignores({ key: 'ArrowUp', repeat: true }), true, 'another key’s release changes nothing');
  e.released('ArrowUp');
  assert.equal(e.ignores({ key: 'ArrowUp', repeat: true }), false, 'released: its next keydown is its own again');
  e.escaped('ArrowUp');
  assert.equal(e.ignores({ key: 'ArrowUp', repeat: false }), false, 'a fresh press (its keyup was missed) is a press');
  assert.equal(e.ignores({ key: 'ArrowUp', repeat: true }), false, 'and its repeats are its own');
  e.escaped(null);
  assert.equal(e.ignores({ key: 'ArrowUp', repeat: true }), false);
});

function steps() {
  const log = { inputs: [] as number[], commits: [] as Commit<number>[], cancels: [] as number[] };
  const hold = commitHold<number>();
  const s = keySteps<number>(() => ({
    input: (v) => void log.inputs.push(v),
    commit: (c) => void log.commits.push(c),
    cancel: (f) => void log.cancels.push(f),
    label: () => 'Glow',
    hold,
  }));
  return { s, log, hold };
}

test('keySteps: Esc takes a held key’s step back, and that key’s repeats start nothing until it is released', () => {
  const { s, log } = steps();
  const up = (n: number) => n + 1;
  s.step('ArrowUp', 0, up);
  s.step('ArrowUp', 0, up, true);
  assert.equal(s.cancel(), true);
  assert.deepEqual(log.cancels, [0]);
  s.step('ArrowUp', 0, up, true);
  s.step('ArrowUp', 0, up, true);
  assert.equal(s.live(), false, 'no new step');
  s.release('ArrowUp');
  assert.equal(log.commits.length, 0, 'nothing committed at the release');
  s.step('ArrowUp', 0, up);
  s.release('ArrowUp');
  assert.deepEqual(log.commits.map((c) => [c.from, c.value]), [[0, 1]], 'pressed again: a step of its own');
});

test('keySteps with a hold: its commit is kept there; a step that came back where it began is a cancel, not a commit', () => {
  const { s, log, hold } = steps();
  hold.read(0);
  s.step('ArrowUp', 0, (n) => n + 1);
  s.step('ArrowUp', 0, (n) => n + 1, true);
  s.release('ArrowUp');
  assert.equal(hold.read(0), 2, 'held while the value given is still what it was (the application silent)');
  hold.clear();
  s.step('ArrowUp', 2, (n) => n + 1);
  s.step('ArrowUp', 2, (n) => n - 1, true);
  s.release('ArrowUp');
  assert.deepEqual(log.cancels, [2], 'up and back down: one cancel');
  assert.equal(log.commits.length, 1);
});
