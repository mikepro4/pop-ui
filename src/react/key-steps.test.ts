// Steps by the keys (keySteps) and the rule for a key still down after Esc (escapedKey).
import './dom.test-helper.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { commitHold } from './commit-hold.ts';
import { escapedKey, keySteps } from './key-steps.ts';
import type { Commit } from './types.ts';

test('escapedKey: after Esc, every repeat is left alone (one arrow held, or two) until a key is freshly pressed', () => {
  const e = escapedKey();
  assert.equal(e.ignores({ repeat: true }), false, 'nothing escaped yet');
  e.escaped();
  assert.equal(e.ignores({ repeat: true }), true);
  assert.equal(e.ignores({ repeat: true }), true, 'another arrow still held, repeating');
  assert.equal(e.ignores({ repeat: false }), false, 'a fresh press is a press');
  assert.equal(e.ignores({ repeat: true }), false, 'and its repeats are its own');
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

test('keySteps: arrows held together are one gesture: one running value, one commit at the last release, from the first press', () => {
  const { s, log } = steps();
  const by = (d: number) => (n: number) => n + d;
  s.step('ArrowRight', 0, by(1));
  s.step('ArrowRight', 0, by(1), true);
  s.step('ArrowUp', 0, by(10));
  s.step('ArrowUp', 0, by(10), true);
  assert.deepEqual(log.inputs, [1, 2, 12, 22], 'the second arrow steps on from where the first left the value');
  s.release('ArrowUp');
  assert.equal(log.commits.length, 0, '→ is still down');
  s.step('ArrowLeft', 0, by(-1));
  s.release('ArrowLeft');
  s.release('ArrowRight');
  assert.deepEqual(log.commits.map((c) => [c.from, c.value]), [[0, 21]]);
  assert.equal(new Set(log.inputs.map(() => log.commits[0]!.gesture)).size, 1);
});

test('keySteps: Esc takes back arrows held together, all of it, and their repeats start nothing', () => {
  const { s, log } = steps();
  s.step('ArrowRight', 5, (n) => n + 1);
  s.step('ArrowUp', 5, (n) => n + 10);
  assert.equal(s.cancel(), true);
  assert.deepEqual(log.cancels, [5]);
  s.step('ArrowUp', 5, (n) => n + 10, true);
  s.step('ArrowRight', 5, (n) => n + 1, true);
  s.release('ArrowUp');
  s.release('ArrowRight');
  assert.equal(log.commits.length, 0);
  assert.equal(s.live(), false);
});

test('keySteps with no hold commits all the same, once', () => {
  const commits: Commit<number>[] = [];
  const s = keySteps<number>(() => ({ input: () => {}, commit: (c) => void commits.push(c), cancel: () => {}, label: () => 'Glow' }));
  s.step('ArrowUp', 0, (n) => n + 1);
  s.release('ArrowUp');
  assert.deepEqual(commits.map((c) => [c.from, c.value, c.label]), [[0, 1, 'Glow']]);
});
