// The film's axis: scenes along a strip none narrower than its least, the way from a moment to a place and back at
// every frame, steps through the cuts, acts as brackets and what a search keeps.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ACTS, FILM, FILM_LAYERS, FILM_SECONDS, HARD_NAMES, longFilm } from './film.test-helper.ts';
import { actRuns, filmAxis, filmT, filmX, joinMost, overlapped, placeAt, placeScenes, sceneHits, widthAt, scaleToFill } from './scene-places.ts';

const sum = (ns: readonly number[]): number => ns.reduce((a, b) => a + b, 0);
const near = (a: number, b: number, by: number, what: string): void => assert.ok(Math.abs(a - b) <= by, `${what}: ${a} for ${b}`);
const lasting = (...seconds: number[]) => seconds.map((s) => ({ seconds: s }));

test('the film the tests are held to: 45 scenes, 182.64 s, from a third of a second to 27.87, 1,304 layers', () => {
  assert.equal(FILM.length, 45);
  near(sum(FILM.map((s) => s.seconds)), FILM_SECONDS, 1e-9, 'its length');
  assert.equal(sum(FILM.map((s) => s.layers)), FILM_LAYERS);
  assert.equal(Math.min(...FILM.map((s) => s.seconds)), 0.35);
  assert.equal(Math.max(...FILM.map((s) => s.seconds)), 27.87);
  assert.equal(new Set(FILM.map((s) => s.id)).size, 45);
});

test('45 scenes in 1,100 px: none under 24, all of them 1,100 together, the longer never the narrower', () => {
  const p = placeScenes(FILM, 1100, 24);
  assert.ok(Math.min(...p.w) >= 24, `the narrowest is ${Math.min(...p.w)}`);
  near(sum(p.w), 1100, 0.5, 'the widths');
  near(p.total, 1100, 1e-6, 'the total');
  assert.equal(p.widened, p.w.filter((w, i) => w > FILM[i]!.seconds * p.pps + 1e-6).length);
  assert.ok(p.widened > 20 && p.widened < 45, `${p.widened} are held at the least`);
  for (const [i, w] of p.w.entries()) {
    near(p.x[i]!, sum(p.w.slice(0, i)), 1e-6, `where scene ${i + 1} starts`);
    near(w, Math.max(24, FILM[i]!.seconds * p.pps), 1e-6, `the width of scene ${i + 1}`);
  }
});

test('with no least, and wherever nothing is widened, a moment stands at exactly its time by the scale', () => {
  for (const [scenes, least] of [[FILM, 0], [lasting(2, 3, 4.5), 24]] as const) {
    const p = placeScenes(scenes, 1100, least);
    const length = sum(scenes.map((s) => s.seconds));
    assert.equal(p.widened, 0);
    near(p.pps, 1100 / length, 1e-9, 'the scale');
    for (let n = 0; n <= 500; n += 1) near(filmX(scenes, p, (length * n) / 500), ((length * n) / 500) * p.pps, 1e-9, `moment ${n}`);
  }
});

test('the scale is the one at which the widths fill the strip, whatever the lengths and the least', () => {
  let seed = 11;
  const random = (): number => (seed = (seed * 48271) % 2147483647) / 2147483647;
  for (let n = 0; n < 400; n += 1) {
    const scenes = lasting(...Array.from({ length: 1 + Math.floor(random() * 60) }, () => (random() < 0.1 ? 0 : random() ** 4 * 40)));
    const least = random() < 0.2 ? 0 : random() * 60;
    const width = random() * 6000;
    const p = placeScenes(scenes, width, least);
    if (!sum(scenes.map((s) => s.seconds))) continue;
    near(p.total, Math.max(width, scenes.length * least), 1e-6, `run ${n}`);
    for (const [i, w] of p.w.entries()) near(w, Math.max(least, scenes[i]!.seconds * p.pps), 1e-6, `run ${n}, scene ${i}`);
  }
});

test('there and back: every frame of every scene is found again under its own place, at five widths and three rates', () => {
  for (const width of [320, 700, 1100, 2400, 17600]) {
    for (const least of [24, 44]) {
      const p = placeScenes(FILM, width, least);
      const axis = filmAxis(FILM, p);
      for (const fps of [24, 29.97, 60]) {
        for (const [i, scene] of FILM.entries()) {
          for (let f = 0; f < scene.seconds * fps - 1e-6; f += 1) {
            const back = axis.onFrame(axis.momentUnder(axis.place(i, f / fps)), fps);
            if (back.i !== i || Math.round(back.t * fps) !== f) assert.fail(`${width} px at ${fps}: scene ${i + 1}, frame ${f} came back as scene ${back.i + 1}, frame ${back.t * fps}`);
          }
        }
        // The film's own end is its last scene's end, not its last frame.
        const end = axis.onFrame(axis.momentUnder(p.total), fps);
        assert.deepEqual([end.i, end.t], [44, FILM[44]!.seconds]);
      }
    }
  }
});

test('there and back in seconds: within a billionth at a thousand moments, across widened scenes and plain ones', () => {
  for (const width of [320, 1100, 6000]) {
    const p = placeScenes(FILM, width, 24);
    let last = -1;
    for (let n = 0; n <= 1000; n += 1) {
      const t = (FILM_SECONDS * n) / 1000;
      const x = filmX(FILM, p, t);
      near(filmT(FILM, p, x), t, 1e-9, `${t} s at ${width} px`);
      assert.ok(x > last, 'a later moment stands further on');
      last = x;
    }
  }
});

test('a moment of a scene in the seconds of the film: never before the scene begins, nor past where it ends', () => {
  const scenes = lasting(2, 0.5, 0, 3);
  const axis = filmAxis(scenes, placeScenes(scenes, 600));
  assert.deepEqual([axis.timeOf({ i: 0, t: 0 }), axis.timeOf({ i: 1, t: 0.25 }), axis.timeOf({ i: 3, t: 3 })], [0, 2.25, 5.5]);
  assert.deepEqual([axis.timeOf({ i: 1, t: 9 }), axis.timeOf({ i: 1, t: -4 }), axis.timeOf({ i: 2, t: 1 })], [2.5, 2, 2.5], 'held to the scene it is in');
  assert.equal(axis.timeOf({ i: 9, t: 1 }), 5.5, 'and to the film');
});

test('films of every shape: one scene, two, three hundred, scenes of a frame, of ten minutes, of no length, none at all', () => {
  const one = placeScenes(lasting(3), 900);
  assert.deepEqual([one.x, one.w, one.widened], [[0], [900], 0]);
  const two = placeScenes(lasting(1, 99), 1000);
  near(two.w[0]!, 24, 1e-9, 'a hundredth of a thousand is held at the least');
  near(two.w[1]!, 976, 1e-9, 'the rest is the other’s');

  // Three hundred in a room of 1,100: each keeps its least, and the strip is as long as they need.
  const film = longFilm(300);
  const many = placeScenes(film, 1100);
  near(many.total, 7200, 1e-6, 'three hundred of 24');
  assert.ok(many.w.every((w) => Math.abs(w - 24) < 1e-9));
  assert.ok(many.pps > 0);

  const frame = placeScenes(Array.from({ length: 30 }, () => ({ seconds: 1 / 30 })), 1200);
  assert.ok(frame.w.every((w) => Math.abs(w - 40) < 1e-9), 'scenes of one frame, all alike, share the strip');
  const axis = filmAxis(Array.from({ length: 30 }, () => ({ seconds: 1 / 30 })), frame);
  assert.deepEqual(axis.onFrame(axis.momentUnder(399), 30), { i: 9, t: 0 }, 'a scene of one frame has that frame');

  const long = placeScenes(lasting(600, 600, 1 / 30), 1100);
  near(long.w[2]!, 24, 1e-9, 'a frame beside ten minutes is a target still');
  near(filmT(lasting(600, 600, 1 / 30), long, filmX(lasting(600, 600, 1 / 30), long, 599.9)), 599.9, 1e-9, 'ten minutes in');

  const none = placeScenes(lasting(0, 0, 0, 0), 1000);
  assert.deepEqual([none.w, none.total, none.pps], [[250, 250, 250, 250], 1000, 0], 'no length: the strip shared evenly');
  assert.equal(filmX(lasting(0, 0, 0, 0), none, 0), 750, 'and one moment, the last scene’s');
  assert.deepEqual(filmAxis(lasting(0, 0, 0, 0), none).momentUnder(260), { i: 1, t: 0 }, 'though each scene is found under its place');
  const some = placeScenes(lasting(0, 4, 0), 500);
  assert.deepEqual(some.w.map((w) => Math.round(w)), [24, 452, 24]);
  assert.deepEqual(placeScenes(lasting(0, 4), 500, 0).w, [0, 500], 'with no least, a scene of no length is not drawn');

  const empty = placeScenes([], 1000);
  assert.deepEqual(empty, { x: [], w: [], total: 0, pps: 0, widened: 0 });
  assert.equal(filmX([], empty, 3), 0);
  assert.equal(filmT([], empty, 300), 0);
  assert.deepEqual(filmAxis([], empty).step({ i: 0, t: 0 }, 1, 30), { i: 0, t: 0 });
  // Lengths that are no lengths count as none; so do widths.
  assert.deepEqual(placeScenes(lasting(NaN, -3, 5, Infinity), 100).w.map((w) => Math.round(w)), [24, 24, 28, 24]);
  assert.equal(placeScenes(FILM, NaN).total, 45 * 24);
});

test('a step goes through the cuts frame by frame, there and back, and stops at the film’s two ends', () => {
  const scenes = lasting(3 / 24, 1 / 24, 2.5 / 24, 0, 2 / 24);
  const axis = filmAxis(scenes, placeScenes(scenes, 600));
  const seen: string[] = [];
  let at = { i: 0, t: 0 };
  const say = (m: { i: number; t: number }): string => `${m.i}:${Math.round(m.t * 24 * 100) / 100}`;
  for (let n = 0; n < 12; n += 1) {
    seen.push(say(at));
    at = axis.step(at, 1, 24);
  }
  // The third scene ends half way through its third frame; the fourth has no length and one stop; then the film's end.
  assert.deepEqual(seen, ['0:0', '0:1', '0:2', '1:0', '2:0', '2:1', '2:2', '3:0', '4:0', '4:1', '4:2', '4:2']);
  const back: string[] = [];
  for (let n = 0; n < 12; n += 1) {
    back.push(say(at));
    at = axis.step(at, -1, 24);
  }
  assert.deepEqual(back, ['4:2', '4:1', '4:0', '3:0', '2:2', '2:1', '2:0', '1:0', '0:2', '0:1', '0:0', '0:0']);
  assert.equal(say(axis.step({ i: 0, t: 0 }, 5, 24)), '2:1', 'five at once');
  assert.equal(say(axis.step({ i: 4, t: 0 }, -100, 24)), '0:0');
  assert.equal(say(axis.step({ i: 0, t: 0 }, 100, 24)), '4:2');
  // A film that ends between two frames: its end is a stop of its own, one after its last frame.
  const odd = lasting(1, 2.3 / 24);
  const uneven = filmAxis(odd, placeScenes(odd, 600));
  assert.deepEqual([uneven.step({ i: 1, t: 2 / 24 }, 1, 24).t, uneven.step({ i: 1, t: 2.3 / 24 }, -1, 24).t], [2.3 / 24, 2 / 24]);
});

test('scenes put at a given scale are as wide together as that scale says', () => {
  const lengths = FILM.map((s) => s.seconds);
  for (const pps of [3, 12, 90]) near(placeAt(FILM, pps, 24).total, widthAt(lengths, pps, 24), 1e-6, `${pps} a second`);
  const act = lengths.slice(28, 33);
  const pps = scaleToFill(act, 1076, 24)!;
  near(widthAt(act, pps, 24), 1076, 1e-6, 'an act filling its view');
  assert.ok(scaleToFill(lengths, 500, 24) === null, 'no scale makes 45 scenes of 24 fit in 500');
});

test('acts are brackets by their first and last scene, one level, in the film’s order', () => {
  const runs = actRuns(ACTS, FILM);
  assert.deepEqual(runs.map((r) => [r.from, r.to]), [[0, 4], [5, 13], [14, 20], [21, 27], [28, 32], [33, 37], [38, 44]]);
  const act = (id: string, first: number, last: number) => ({ id, name: id, first: `scene-${first}`, last: `scene-${last}` });
  assert.deepEqual(actRuns([act('b', 5, 6), act('a', 1, 2)], FILM).map((r) => r.act.id), ['a', 'b'], 'given in any order');
  assert.deepEqual(actRuns([act('a', 1, 4), act('b', 3, 6)], FILM).map((r) => [r.act.id, r.from, r.to]), [['a', 0, 3], ['b', 4, 5]], 'a scene is under one act');
  assert.deepEqual(actRuns([act('a', 1, 6), act('b', 3, 4)], FILM).map((r) => r.act.id), ['a'], 'one wholly inside another is not drawn');
  assert.deepEqual(actRuns([act('a', 4, 2), act('b', 1, 99), act('c', 99, 6)], FILM), [], 'ends the wrong way round, or not in the film');
  assert.deepEqual(actRuns(undefined, FILM), []);
});

test('a search keeps a scene by its number, or by the words of its name whatever their case, accents and order', () => {
  const hits = (query: string, scenes: readonly { name: string }[] = FILM): number[] => [...sceneHits(scenes, query)];
  assert.deepEqual(hits('30'), [30]);
  assert.deepEqual(hits(' 7 '), [7]);
  assert.deepEqual(hits('0'), []);
  assert.deepEqual(hits('46'), []);
  assert.deepEqual(hits('３０'), [30], 'digits typed at their full width');
  assert.deepEqual(hits('٣٠'), [30], 'Arabic digits');
  assert.deepEqual(hits('lamp'), [11, 21, 42]);
  assert.deepEqual(hits('LAMP the still'), [42], 'every word, in any order');
  assert.deepEqual(hits('zebra'), []);
  assert.equal(hits('').length, 45, 'nothing asked, nothing left out');
  assert.equal(hits('   ').length, 45);
  const hard = HARD_NAMES.map((name) => ({ name }));
  assert.deepEqual(hits('العاصفة', hard), [1]);
  assert.deepEqual(hits('夜と', hard), [2]);
  assert.deepEqual(hits('ruckkehr', hard), [3]);
  assert.deepEqual(hits('ÉCUME', hard), [6]);
  assert.deepEqual(hits('lamp 4', hard), [7], 'a number beside a word is a word');
});

test('a transition longer than its two scenes give counts for what its chip may last, in whole frames', () => {
  for (const [seconds, next] of [[49 / 24, 5], [5, 49 / 24], [2, 2.5], [1 / 24, 3], [NaN, 3]] as const) {
    const scenes = [{ id: 'a', name: '', seconds, join: 9 }, { id: 'b', name: '', seconds: next }];
    assert.equal(overlapped(scenes, 24)[0]!.under, joinMost(seconds, next, 24) / 24, `${seconds} and ${next}`);
  }
});

test('scenes that run into one another: the film is shorter by every transition, a moment under the next scene stands in it, and there and back agree', () => {
  const scenes = [{ id: 'a', name: '', seconds: 4, join: 1 }, { id: 'b', name: '', seconds: 3, join: 9 }, { id: 'c', name: '', seconds: 2, join: 0.5 }];
  const timed = overlapped(scenes, 10);
  assert.deepEqual(timed.map((s) => s.under), [1, 1, 0], 'never more than half the shorter of the two, and the last into nothing');
  const places = placeScenes(timed, 600, 0);
  const axis = filmAxis(timed, places);
  assert.deepEqual([...axis.starts], [0, 3, 5, 7]);
  assert.deepEqual(places.w.map(Math.round), [257, 171, 171]);
  // Half a second into the transition: the first scene's own 3.5 is the film's 3.5, half a second into the second.
  assert.equal(axis.timeOf({ i: 0, t: 3.5 }), 3.5);
  near(axis.place(0, 3.5), axis.place(1, 0.5), 1e-9, 'the same place');
  near(axis.place(1, 3), axis.place(2, 1), 1e-9, 'the second scene ends half way through the third');
  assert.deepEqual(axis.momentAt(3.5), { i: 1, t: 0.5 });
  assert.deepEqual(axis.step({ i: 0, t: 3.5 }, 1, 10), { i: 1, t: 0.6 });
  for (let t = 0; t <= 7; t += 0.1) near(axis.timeOf(axis.momentUnder(axis.place(axis.momentAt(t).i, axis.momentAt(t).t))), t, 1e-9, 'there and back');
});
