// What is new in a talk since it was last drawn: for the eye, whether anything came to its end; for the ear, which turns
// have ended. And what it remembers of those that have left.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { keysOf, type Turn, type TurnOf } from './talk-model.ts';
import { newsOf } from './talk-news.ts';

const said = (id: string, text = 'Let the start breathe.'): Turn => ({ kind: 'said', id, text });
const answer = (id: string, text = 'It is slower now.', more: Partial<TurnOf<'answer'>> = {}): TurnOf<'answer'> => ({ kind: 'answer', id, by: 'Ada', state: 'done', text, ...more });
const going = (id: string, text: string): Turn => answer(id, text, { state: 'arriving' });
const work = (id: string, label = 'Reads the piece'): Turn => ({ kind: 'steps', id, steps: [{ id: '1', label, state: 'now' }] });

/** A talk that is drawn with these first; then what is new with each of the next, as "came: what is heard, by its id". */
function talk(...first: Turn[]): (...turns: Turn[]) => string {
  const news = newsOf();
  const draw = (turns: Turn[]): string => {
    const { came, ended } = news(turns, keysOf(turns));
    return [came, ...ended.map((i) => turns[i]!.id)].join(' ');
  };
  assert.equal(draw(first), 'nothing', 'as it is opened nothing of it is new');
  return (...turns) => draw(turns);
}

test('words that come in any answer that goes on are something new at the end, not in the last turn alone; an end is too, and is heard', () => {
  const old = [said('s1'), answer('a1')];
  const now = talk(...old, going('a2', 'The'), said('s2'), going('a3', ''));
  assert.equal(now(...old, going('a2', 'The title'), said('s2'), going('a3', '')), 'more');
  assert.equal(now(...old, going('a2', 'The title'), said('s2'), going('a3', '')), 'nothing', 'other objects that say the same');
  assert.equal(now(...old, answer('a2', 'The title'), said('s2'), going('a3', '')), 'more a2');
  assert.equal(now(...old, answer('a2', 'The title'), said('s2'), going('a3', 'And')), 'more');
  assert.equal(now(...old, answer('a2', 'The title'), said('s2'), answer('a3', 'And', { state: 'failed' })), 'more a3');
  // Begun again.
  assert.equal(now(...old, answer('a2', 'The title'), said('s2'), going('a3', '')), 'more');
});

test('what changes in a turn that has ended is nothing new, and neither is one that is taken away', () => {
  const now = talk(said('s1'), answer('a1'), said('s2'), answer('a2'));
  assert.equal(now(said('s1'), answer('a1', undefined, { undone: true }), said('s2'), answer('a2')), 'nothing');
  assert.equal(now(said('s1'), answer('a1'), said('s2'), answer('a2', 'It is slower now, and softer.')), 'nothing');
  assert.equal(now(said('s1'), answer('a1'), said('s2')), 'nothing', 'the last answer is taken away');
  assert.equal(now(said('s1')), 'nothing');
});

test('work that becomes an answer: its first words are new, and it is heard when it has ended', () => {
  const now = talk(said('s1'), answer('a1'), work('w'));
  assert.equal(now(said('s1'), answer('a1'), work('w', 'Slows the title')), 'nothing');
  assert.equal(now(said('s1'), answer('a1'), going('w', 'It')), 'more');
  assert.equal(now(said('s1'), answer('a1'), answer('w', 'It eases in.')), 'more w');
  const whole = talk(said('s1'), answer('a1'), work('w'), said('s2'));
  assert.equal(whole(said('s1'), answer('a1'), answer('w'), said('s2')), 'more w', 'at once, and with a turn after it');
});

test('what the person says is told from what else comes; older turns read back are nothing new, and are not heard', () => {
  const now = talk(said('s2'), answer('a2'));
  assert.equal(now(said('s2'), answer('a2'), said('s3'), going('a3', '')), 'said');
  assert.equal(now(said('s2'), answer('a2'), said('s3'), going('a3', ''), { kind: 'question', id: 'q', by: 'Ada', text: 'Which?', replies: [] }), 'more q');
  assert.equal(now(said('s1'), answer('a1'), said('s2'), answer('a2'), said('s3'), going('a3', ''), { kind: 'question', id: 'q', by: 'Ada', text: 'Which?', replies: [] }), 'nothing');
});

test('a turn that has left is known if it comes back: not heard again, and not taken for something the person says now', () => {
  const all = [said('s1'), answer('a1'), said('s2'), answer('a2'), work('w')];
  const now = talk(...all);
  assert.equal(now(all[0]!, all[1]!), 'nothing');
  assert.equal(now(all[0]!, all[1]!, said('s2'), answer('a2')), 'more');
  // One that left while it went on, and has ended meanwhile.
  assert.equal(now(all[0]!, all[1]!, said('s2'), answer('a2'), answer('w', 'Done.')), 'more w');
  // So it is with one whose words were all there as it left.
  const whole = talk(said('s1'), going('a1', 'It is slower now.'));
  assert.equal(whole(said('s1')), 'nothing');
  assert.equal(whole(said('s1'), answer('a1', 'It is slower now.')), 'more a1');
});

test('its id given to other words is another turn, which is heard; and so is another palette by the name of one that left', () => {
  const custom = (id: string, label: string): Turn => ({ kind: 'custom', id, label, render: () => null });
  const now = talk(said('1'), answer('2'), said('3'), answer('4'), custom('5', 'Palette'));
  now(said('1'), answer('2'));
  assert.equal(now(said('1'), answer('2'), said('3', 'And the ending?'), answer('4', 'It rests a beat longer.')), 'said 4');
  assert.equal(now(said('1'), answer('2'), said('3', 'And the ending?'), answer('4', 'It rests a beat longer.'), custom('5', 'Palette')), 'more');
  now(said('1'), answer('2'));
  assert.equal(now(said('1'), answer('2'), custom('5', 'Curve')), 'more 5');
});

test('another talk, and the first turns of this one, are other: nothing in them is heard but what ends there', () => {
  const now = talk();
  assert.equal(now(said('s1'), answer('a1'), going('a2', 'The')), 'other');
  assert.equal(now(said('s1'), answer('a1'), answer('a2', 'The title')), 'more a2');
  assert.equal(now(said('z1'), answer('z2')), 'other');
  assert.equal(now(), 'nothing');
  assert.equal(now(said('z1', 'Another.'), answer('z2', 'And another.')), 'other', 'with ids it has seen');
});

test('an id twice is two turns, and each is told by itself', () => {
  const now = talk(said('s1'), going('a', 'One'), going('a', 'Two'));
  assert.equal(now(said('s1'), going('a', 'One'), answer('a', 'Two')), 'more a');
  assert.equal(now(said('s1'), answer('a', 'One'), answer('a', 'Two')), 'more a');
});
