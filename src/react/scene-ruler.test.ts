// The film's ruler: its numbers stand where their moments are, never nearer than 56 px, at every scale; and the runs
// of what is ready.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FILM, longFilm } from './film.test-helper.ts';
import { filmAxis, filmX, placeAt, placeScenes, type ScenePlaces } from './scene-places.ts';
import { readyRuns, rulerMarks } from './scene-ruler.ts';

const all = (scenes: readonly { seconds: number }[], places: ScenePlaces) => rulerMarks(filmAxis(scenes, places), places, -Infinity, Infinity);

test('numbers stand on their moments, in order, never nearer than 56 px, and no wide stretch is without', () => {
  for (const width of [360, 1100, 1920, 9000, 60000]) {
    for (const least of [0, 24, 44]) {
      const places = placeScenes(FILM, width, least);
      const marks = all(FILM, places);
      assert.ok(marks.length > 2, `${width} px`);
      for (const [n, mark] of marks.entries()) {
        assert.ok(Math.abs(mark.x - filmX(FILM, places, mark.t)) < 1e-6);
        if (n) assert.ok(mark.x - marks[n - 1]!.x >= 56 - 1e-6, `${marks[n - 1]!.t} and ${mark.t} at ${width}`);
        if (n) assert.ok(mark.t > marks[n - 1]!.t);
      }
    }
  }
  // Scenes of a few frames drawn 24 px wide: the seconds inside them are written where they have room.
  const wide = placeScenes(FILM, 1100, 24);
  const steps = all(FILM, wide).map((m) => m.t);
  const coarse = steps.filter((t) => t % 15 === 0);
  assert.ok(steps.length > coarse.length, 'finer numbers between the coarse ones');
});

test('drawn as long as it lasts, a strip has one even step: 1, 2, 5, 10, 15, 30 seconds, then 1:00', () => {
  const step = (pps: number): number[] => {
    const marks = all([{ seconds: 600 }], placeAt([{ seconds: 600 }], pps, 0));
    return [...new Set(marks.slice(1).map((m, i) => Math.round((m.t - marks[i]!.t) * 10) / 10))];
  };
  assert.deepEqual(step(600), [0.1]);
  assert.deepEqual(step(120), [0.5]);
  assert.deepEqual(step(56), [1]);
  assert.deepEqual(step(30), [2]);
  assert.deepEqual(step(12), [5]);
  assert.deepEqual(step(6), [10]);
  assert.deepEqual(step(4), [15]);
  assert.deepEqual(step(2), [30]);
  assert.deepEqual(step(1), [60]);
  assert.deepEqual(step(0.5), [120]);
});

test('a number at the very end is written before its mark, or not at all where it would meet another', () => {
  const ten = [{ seconds: 10 }];
  const marks = all(ten, placeAt(ten, 100, 0));
  assert.deepEqual(marks.slice(-1), [{ t: 10, x: 1000, before: true }]);
  // 60 px apart: the last has no room of its own.
  const tight = all(ten, placeAt(ten, 60, 0));
  assert.equal(tight[tight.length - 1]!.t, 9);
  assert.ok(tight.every((m) => !m.before));
});

test('only what stands near the view is worked out, and it is the same as in the whole', () => {
  const film = longFilm(300);
  const places = placeScenes(film, 200_000, 24);
  const axis = filmAxis(film, places);
  const whole = rulerMarks(axis, places, -Infinity, Infinity);
  for (const from of [0, 5000, 77_777, 198_000]) {
    const part = rulerMarks(axis, places, from, from + 2000);
    assert.deepEqual(part, whole.filter((m) => m.x >= from && m.x <= from + 2000), `from ${from}`);
  }
});

test('a film of no scene, of no length, of hours', () => {
  assert.deepEqual(all([], placeScenes([], 1000, 24)), []);
  const none = [{ seconds: 0 }, { seconds: 0 }];
  assert.deepEqual(all(none, placeScenes(none, 1000, 24)), [{ t: 0, x: 0, before: false }]);
  const hours = Array.from({ length: 300 }, () => ({ seconds: 600 }));
  const marks = all(hours, placeScenes(hours, 1100, 1));
  assert.ok(marks.length > 1 && marks.every((m, i) => !i || m.x - marks[i - 1]!.x >= 56 - 1e-6));
  assert.ok(marks.every((m) => m.t % 3600 === 0), 'whole hours');
});

test('scenes that are ready run together', () => {
  const ready = [true, true, false, true, false, false, true, true, true];
  assert.deepEqual(readyRuns(ready.length, (i) => ready[i]!), [
    { from: 0, to: 1 },
    { from: 3, to: 3 },
    { from: 6, to: 8 },
  ]);
  assert.deepEqual(readyRuns(4, () => false), []);
});
