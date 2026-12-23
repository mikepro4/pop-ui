// What is worked out from the turns with no drawing: which next steps are to be shown, and a key for each thing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { keysOf, nextOf, sentence, type Suggestion, type Turn, type TurnState } from './talk-model.ts';

const next: readonly Suggestion[] = [{ id: 'n1', text: 'Now the same at the end' }];
const said: Turn = { kind: 'said', id: 's', text: 'Let the start breathe.' };
const answer = (state: TurnState, more: Partial<Extract<Turn, { kind: 'answer' }>> = {}): Turn => ({ kind: 'answer', id: 'a', by: 'Ada', state, text: 'It eases in now.', next, ...more });

test('the next steps are the last turn’s, once it is done', () => {
  assert.equal(nextOf([said, answer('done')]), next, 'as they were given, so that nothing is drawn again for them');
  assert.equal(nextOf([{ kind: 'choices', id: 'c', by: 'Ada', text: 'Two grounds.', options: [], next }]), next);
  assert.equal(nextOf([{ kind: 'jobs', id: 'j', by: 'Ada', text: 'Two cuts.', jobs: [], next }]), next);
  assert.equal(nextOf([{ kind: 'custom', id: 'x', label: 'Palette', render: () => null, next }]), next);
});

test('there are none while it arrives, where it failed or was stopped, or once the person has said something since', () => {
  for (const state of ['arriving', 'failed', 'stopped'] as const) assert.deepEqual(nextOf([said, answer(state)]), [], state);
  assert.deepEqual(nextOf([answer('done'), said]), []);
  assert.deepEqual(nextOf([answer('done'), { kind: 'steps', id: 'w', steps: [] }]), []);
  assert.deepEqual(nextOf([answer('done'), { kind: 'question', id: 'q', by: 'Ada', text: 'Which?', replies: ['One'] }]), []);
  assert.deepEqual(nextOf([{ kind: 'answer', id: 'b', by: 'Ada', state: 'done', text: 'Done.' }]), []);
  assert.deepEqual(nextOf([]), []);
  assert.deepEqual(nextOf(undefined as unknown as Turn[]), [], 'a server may leave out an empty list');
  assert.equal(nextOf([]), nextOf([said]), 'nothing is always the same nothing');
});

test('every thing has a key of its own, also where an id is there twice', () => {
  const keys = keysOf([{ id: 'a' }, { id: 'b' }, { id: 'a' }, { id: 'a' }]);
  assert.deepEqual(keys.slice(0, 2), ['a', 'b']);
  assert.ok(!keys.join('').includes('\u0000'), 'and one that a page can carry in an attribute');
  assert.equal(new Set(keys).size, 4);
  // The ones that were there keep their keys as more come.
  assert.deepEqual(keysOf([{ id: 'a' }, { id: 'b' }, { id: 'a' }, { id: 'a' }, { id: 'c' }]).slice(0, 4), keys);
});

test('words that others follow end as a sentence does, in any script, and are left alone where they do', () => {
  for (const [words, whole] of [
    ['It eases in', 'It eases in.'],
    ['It eases in.', 'It eases in.'],
    ['Which part?', 'Which part?'],
    ['He said “slower.”', 'He said “slower.”'],
    ['And then…', 'And then…'],
    ['慢一点。', '慢一点。'],
    ['أي جزء؟', 'أي جزء؟'],
    ['धीरे।', 'धीरे।'],
    ['', ''],
  ])
    assert.equal(sentence(words!), whole);
});
