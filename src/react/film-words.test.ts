// A film's lengths and moments as people read them, in the figures of a language.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aboutWords, lengthWords, tickWords, whenWords } from './film-words.ts';
import { SCENES_MESSAGES as words, saidLength } from './scenes-messages.ts';

test('a length: seconds under a minute, minutes and seconds from there on', () => {
  assert.equal(lengthWords(9.5, 's'), '9.5 s');
  assert.equal(lengthWords(3, 's'), '3 s');
  assert.equal(lengthWords(0.041666, 's'), '0.04 s', 'one frame at 24 a second');
  assert.equal(lengthWords(59.996, 's'), '1:00', 'never "60 s"');
  assert.equal(lengthWords(182.64, 's'), '3:03');
  assert.equal(lengthWords(600, 's'), '10:00');
  assert.equal(lengthWords(3725, 's'), '1:02:05');
  for (const none of [0, -4, Number.NaN, Number.POSITIVE_INFINITY]) assert.equal(lengthWords(none, 's'), '0 s');
});

test('what several scenes last together is written for a glance', () => {
  assert.equal(aboutWords(3.35 + 1.15, 's'), '4.5 s');
  assert.equal(aboutWords(9.94, 's'), '9.9 s');
  assert.equal(aboutWords(9.96, 's'), '10 s', 'never "10.0 s"');
  assert.equal(aboutWords(12.85, 's'), '13 s');
  assert.equal(aboutWords(59.7, 's'), '1:00');
  assert.equal(aboutWords(Number.NaN, 's'), '0 s');
});

test('a moment is written to a hundredth, a number of the ruler as short as it can be', () => {
  assert.equal(whenWords(12.4), '12.40');
  assert.equal(whenWords(59.999), '1:00.00', 'a rounding crosses the minute whole');
  assert.equal(whenWords(108), '1:48.00');
  assert.equal(whenWords(3605.25), '1:00:05.25');
  assert.equal(tickWords(5, 's'), '5s');
  assert.equal(tickWords(0.5, 's'), '0.5s');
  assert.equal(tickWords(90, 's'), '1:30');
  assert.equal(tickWords(90.5, 's'), '1:30.5');
});

test('figures are the language’s, and a language no browser knows is written in English', () => {
  assert.equal(lengthWords(9.5, 's', 'de'), '9,5 s');
  assert.equal(whenWords(108, 'ar-EG'), '١:٤٨٫٠٠');
  assert.equal(lengthWords(9.5, 's', 'not a language'), '9.5 s');
});

test('what is said of a scene, an act and a move', () => {
  assert.equal(saidLength(1), '1 second');
  assert.equal(saidLength(0.5), '0.5 seconds');
  assert.equal(saidLength(182.64), '3 minutes 3 seconds');
  assert.equal(saidLength(60), '1 minute');
  assert.equal(words.sceneAt(4, 'Opening', 3), 'Scene 4, Opening, 3 seconds');
  assert.equal(words.sceneAt(4, '', 3), 'Scene 4, 3 seconds', 'a scene with no name is its number');
  assert.equal(words.act('The crossing', 1, 42), 'The crossing, 1 scene, 42 seconds');
  assert.equal(words.sceneMoved('Opening', 1, 3, 45), 'Opening moved, 3 of 45');
  assert.equal(words.sceneMoved('Opening', 3, 5, 45), '3 scenes moved, 5 to 7 of 45');
  assert.equal(words.ready.loading(0.424), 'loading, 42%');
  assert.equal(words.ready.loading(undefined), 'loading');
  assert.equal(words.ready.failed('the file is not there'), 'could not load: the file is not there');
});
