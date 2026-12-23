// What a spring's pad draws and stores, without the pad: that the hill keeps inside its picture, where the words beside
// the marks stand, the ends of the two controls, and that no change of one number wears the other away.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { feltShare, springByFeel } from '../time/felt.ts';
import { spellSpring } from '../time/spring.ts';
import { bouncing, feeling, feltLimits, isSqueezed, keyOf, pictureOf, standOn, FIRST, ROOM } from './spring-draw.ts';

const bounces = Array.from({ length: 19 }, (_, i) => i / 20);

test('a spring that settles on the key is not squeezed, though the key’s seconds have more decimals than a spring is stored with', () => {
  const key = keyOf(2 / 3);
  assert.ok(!isSqueezed({ duration: 0.6667, bounce: 0.3 }, key));
  assert.ok(isSqueezed({ duration: 0.6668, bounce: 0.3 }, key));
});

test('however far a spring goes past its place, its hill keeps inside the picture', () => {
  for (const bounce of bounces) {
    const top = Math.min(...pictureOf({ duration: 0.6, bounce }, null, FIRST).points.map(([, y]) => y));
    assert.ok(top > ROOM, `bounce ${bounce} is drawn up to ${top}`);
  }
});

test('a word stands after its mark, and before it where the other mark or the picture’s end is too near', () => {
  const sides = (key: number | null): unknown[] => {
    const { marks } = pictureOf({ duration: 0.6, bounce: 0.3 }, key, FIRST);
    for (const [mark, word] of [[marks.feels, marks.feelsWord], [marks.settles, marks.settlesWord]] as const)
      assert.equal(Number(word['x']) - Number(mark['x1']) > 0, word['data-side'] === 'after');
    return [marks.feelsWord['data-side'], marks.settlesWord['data-side']];
  };
  assert.deepEqual(sides(null), ['after', 'after']);
  assert.deepEqual(sides(0.6), ['after', 'before'], 'it settles at the picture’s end');
  assert.deepEqual(sides(3), ['before', 'after'], 'the two marks are near each other');
  assert.deepEqual(sides(6), ['after', 'after'], 'and so near the start that a word before the first has no room');
});

test('the bounce changed and changed back, again and again, leaves the very spring there was: the felt length does not wear', () => {
  for (let felt = 0.1; felt < 0.8; felt += 0.01) {
    const first = spellSpring(springByFeel(felt, 0.3));
    let ease = first;
    for (let round = 0; round < 3; round++) for (const bounce of [0.31, 0.62, 0.9, 0.05, 0.3]) ease = bouncing(standOn(ease, null), bounce);
    assert.equal(ease, first, `feels ${felt}`);
  }
});

test('the longest a spring may be made to feel is one it can: inside the ten seconds a spring lasts, and written as it is', () => {
  for (const bounce of bounces) {
    const stand = standOn(spellSpring(springByFeel(0.36, bounce)), null);
    const [least, most] = feltLimits(stand);
    assert.equal(least, 0.1);
    assert.ok(most <= 2 && most > Math.min(2, 10 * feltShare(bounce)) - 0.002, `bounce ${bounce}: ${most}`);
    const longest = standOn(feeling(stand, most), null);
    assert.ok(longest.spring.duration <= 10 && longest.spring.duration > 2, `bounce ${bounce}: ${longest.ease}`);
    assert.equal(longest.felt, most, `bounce ${bounce}`);
  }
});

test('a spring given that feels longer or shorter than the control goes is held by it all the same', () => {
  const long = standOn('spring(10, 0.1)', null);
  assert.ok(long.felt > 7);
  assert.deepEqual(feltLimits(long), [0.1, long.felt]);
  const short = standOn('spring(0.05, 0)', null);
  assert.ok(short.felt < 0.04);
  assert.deepEqual(feltLimits(short), [short.felt, 2]);
});

test('back on the number it was, the easing is the one given, though its number is written shorter than it is', () => {
  // Feels 0.3643 s, written 0.36: the spring that feels 0.36 s to the letter is another one.
  const stand = standOn('spring(0.6, 0.3)', null);
  assert.equal(stand.felt, 0.36);
  assert.equal(feeling(stand, 0.36), 'spring(0.6, 0.3)');
  assert.notEqual(feeling(stand, 0.37), 'spring(0.6, 0.3)');
  assert.equal(bouncing(stand, 0.3), 'spring(0.6, 0.3)');
  assert.notEqual(bouncing(stand, 0.31), 'spring(0.6, 0.3)');
  // To the letter, also where it was not written as the model writes one.
  const loose = standOn('spring(0.60,0.30)', null);
  assert.equal(bouncing(loose, 0.3), 'spring(0.60,0.30)');
  assert.equal(feeling(loose, 0.36), 'spring(0.60,0.30)');
});
