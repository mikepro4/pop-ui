// Transitions as numbers: the most one may last at every rate, a film's cuts with what is on them, how far a cut may go
// and what it leaves of its two scenes, how long the film then plays, and the beat a cut lands on.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { joinMost, overlapped, placeAt } from './scene-places.ts';
import { INSET } from './timeline-math.ts';
import { cutAt, cutRoom, cutsOf, filmLength, joinsSince, movedCut, offBeats, onBeat, sceneLeast, soonerBy, withJoin, type Join } from './transition-math.ts';
import type { Scene } from './scene-places.ts';

const RATES = [23.976, 24, 25, 29.97, 30, 50, 59.94, 60, 120];
const near = (a: number, b: number, by = 1e-9): void => assert.ok(Math.abs(a - b) <= by, `${a} for ${b}`);
const scene = (id: string, seconds: number): Scene => ({ id, name: id, seconds });
const join = (of: string, frames: number, more: Partial<Join> = {}): Join => ({ scene: of, kind: 'dissolve', frames, ease: 'in-out', ...more });
const FREE = { ctrlKey: false, shiftKey: false };

test('the most a transition may last is half the shorter of its scenes, in whole frames', () => {
  assert.equal(joinMost(2, 2.4, 24), 24);
  assert.equal(joinMost(2.4, 2, 24), 24);
  assert.equal(joinMost(2.99, 5, 24), 35);
  assert.equal(joinMost(1 / 24, 4, 24), 0, 'a scene of one frame has no half');
  // A whole number of frames is not lost to what float arithmetic leaves of it.
  for (const fps of RATES) for (let frames = 1; frames < 400; frames += 1) assert.equal(joinMost((2 * frames) / fps, 1000, fps), frames, `${frames} at ${fps}`);
  for (const odd of [NaN, Infinity, -1, 0]) assert.equal(joinMost(odd, odd, 24), 0);
});

test('the cuts of a film: one fewer than its scenes, each with its transition or with none', () => {
  const film = [scene('a', 2), scene('b', 2.4), scene('c', 8)];
  const cuts = cutsOf(film, [join('b', 12), join('a', 6), join('b', 3), join('c', 9), join('gone', 4)], 24);
  assert.deepEqual(cuts.map((cut) => [cut.i, cut.scene.id, cut.next.id, cut.frames, cut.most]), [[0, 'a', 'b', 6, 24], [1, 'b', 'c', 12, 28]]);
  assert.equal(cutsOf(film, [], 24)[0]!.join, undefined);
  for (const [odd, read] of [[NaN, 0], [-4, 0], [Infinity, 24], [5.4, 5], [25, 24]] as const) assert.equal(cutsOf(film, [join('a', odd)], 24)[0]!.frames, read);
  assert.deepEqual(cutsOf([], [], 24), []);
  assert.deepEqual(cutsOf([scene('a', 1)], [join('a', 3)], 24), []);
});

test('a transition put into the list: in its own place, or where its scene stands in the film', () => {
  const film = [scene('a', 2), scene('b', 2), scene('c', 2), scene('d', 2)];
  const had = [join('a', 6), join('c', 12)];
  assert.deepEqual(withJoin(had, join('a', 8), film).map((j) => [j.scene, j.frames]), [['a', 8], ['c', 12]]);
  assert.deepEqual(withJoin(had, join('b', 8), film).map((j) => j.scene), ['a', 'b', 'c']);
  assert.deepEqual(withJoin([join('c', 12)], join('a', 8), film).map((j) => j.scene), ['a', 'c']);
  assert.deepEqual(withJoin([], join('b', 8), film).map((j) => j.scene), ['b']);
  assert.deepEqual(had.map((j) => j.frames), [6, 12], 'the list given is left as it was');
});

test('a cut goes as far as its scenes give: each keeps twice its longest transition, and never less than a frame', () => {
  const film = [scene('a', 2), scene('b', 3), scene('c', 1)];
  const cuts = cutsOf(film, [join('a', 12), join('b', 6)], 24);
  assert.deepEqual([0, 1, 2].map((i) => sceneLeast(cuts, i)), [24, 24, 12]);
  assert.deepEqual(cutRoom(cuts, 0, 24), { back: 24, on: 48 });
  assert.deepEqual(cutRoom(cuts, 1, 24), { back: 48, on: 12 });
  const bare = cutsOf(film, [], 24);
  assert.deepEqual(cutRoom(bare, 0, 24), { back: 47, on: 71 });
  // At either end of its room every transition is still one it may have.
  for (const by of [-24, 48]) {
    const { seconds, nextSeconds } = movedCut(cuts[0]!, by, 24);
    const after = cutsOf([scene('a', seconds), scene('b', nextSeconds), film[2]!], [join('a', 12), join('b', 6)], 24);
    assert.deepEqual(after.map((cut) => cut.frames), [12, 6], `${by}: ${after.map((cut) => `at most ${cut.most}`)}`);
  }
  // A scene with no more than its transition asks loses nothing, and may gain.
  const short = cutsOf([scene('a', 0.5), scene('b', 3)], [join('a', 12)], 24);
  assert.deepEqual(cutRoom(short, 0, 24), { back: 0, on: 60 });
  // Nor does one that lasts under a frame, or nothing yet.
  assert.deepEqual([0.01, 0].map((seconds) => cutRoom(cutsOf([scene('a', seconds), scene('b', 3)], [], 24), 0, 24).back), [0, 0]);
});

test('three frames on: an eighth of a second to the one, off the other, their sum kept, and on their frames at every rate', () => {
  assert.deepEqual(movedCut({ scene: scene('a', 2), next: scene('b', 2.5) }, 3, 24), { scene: 'a', seconds: 2.125, next: 'b', nextSeconds: 2.375 });
  assert.deepEqual(movedCut({ scene: scene('a', 2.013), next: scene('b', 1) }, 0, 24), { scene: 'a', seconds: 2.013, next: 'b', nextSeconds: 1 });
  for (const fps of RATES) {
    for (let by = -40; by <= 40; by += 7) {
      const a = 100 / fps;
      const b = 77 / fps;
      const moved = movedCut({ scene: scene('a', a), next: scene('b', b) }, by, fps);
      near(moved.seconds + moved.nextSeconds, a + b, 1e-12);
      assert.equal(moved.seconds, (100 + by) / fps);
      // A length between two frames stays as far from them as it was.
      const off = movedCut({ scene: scene('a', a + 0.004), next: scene('b', b) }, by, fps);
      near(off.seconds, a + 0.004 + by / fps, 1e-12);
    }
  }
});

test('the film plays as long as its scenes less what each two are seen together, and each cut that much sooner', () => {
  const film = [scene('a', 2), scene('b', 3), scene('c', 4), scene('d', 1)];
  const cuts = cutsOf(film, [join('a', 24), join('c', 6)], 24);
  near(filmLength(film, cuts, 24), 10 - 1.25);
  assert.deepEqual(soonerBy(cuts, 24), [0, 1, 1]);
  assert.equal(filmLength([], [], 24), 0);
  assert.equal(filmLength([scene('a', NaN)], [], 24), 0);
});

test('a cut within 6 px of a beat lands on the beat’s frame; farther, with ⌃ or with no tempo it stays where it was asked', () => {
  const rules = { pps: 100, fps: 24, keys: FREE };
  const tempo = { bpm: 128, first: 0.12 };
  // The fourth beat after the first falls at 1.995 s: the 48th frame, 2 s, is the nearest to it.
  near(onBeat(1.995 + 0.04, tempo, rules), 2);
  near(onBeat(1.995 - 0.055, tempo, rules), 2);
  assert.equal(onBeat(2.06, tempo, rules), 2.06);
  assert.equal(onBeat(2.03, tempo, { ...rules, keys: { ctrlKey: true, shiftKey: false } }), 2.03);
  assert.equal(onBeat(2.03, tempo, { ...rules, keys: { ctrlKey: false, shiftKey: true } }), 2.03);
  assert.equal(onBeat(2.03, undefined, rules), 2.03);
  assert.equal(onBeat(2.03, { bpm: 0 }, rules), 2.03);
  assert.equal(onBeat(2.03, tempo, { ...rules, pps: 0 }), 2.03);
});

test('each cut against its beat as the film plays: a transition before it brings it sooner by as much', () => {
  const film = [scene('a', 2), scene('b', 2.25), scene('c', 2)];
  const tempo = { bpm: 60 };
  const starts = [0, 2, 4.25, 6.25];
  assert.deepEqual(offBeats(cutsOf(film, [], 24), starts, tempo, 24), [0, 6]);
  // A quarter of a second of transition on the first cut: the second one now falls at 4 s, on the beat.
  assert.deepEqual(offBeats(cutsOf(film, [join('a', 6)], 24), starts, tempo, 24), [0, 0]);
  assert.deepEqual(offBeats(cutsOf(film, [join('a', 12)], 24), starts, tempo, 24), [0, -6]);
  assert.equal(offBeats(cutsOf(film, [], 24), starts, undefined, 24), null);
});

test('a list a hand has made, with what came to be otherwise since it began: each part but the one in hand, one come, one gone', () => {
  const scenes = ['a', 'b', 'c', 'd'].map((id) => scene(id, 4));
  const [was, on] = [[join('a', 12), join('b', 8)], [join('a', 20), join('b', 8)]];
  const held = { fresh: join('a', 0), part: 'frames' as const };
  const since = (now: readonly Join[], own: readonly Join[] = on, hand: Parameters<typeof joinsSince>[3] = held): readonly Join[] => joinsSince(own, was, now, hand, scenes);
  assert.equal(since(was), on, 'nothing is new');
  // What the application echoes of the hand's own, or holds it to, is no change of its own.
  assert.deepEqual(since([join('a', 16), join('b', 8)]), on);
  assert.deepEqual(since([join('a', 12, { kind: 'push' }), join('b', 9), join('c', 4)]), [join('a', 20, { kind: 'push' }), join('b', 9), join('c', 4)]);
  assert.deepEqual(since([join('b', 8), join('a', 12)]), [join('b', 8), join('a', 20)], 'in the order it is given');
  assert.deepEqual(since([join('a', 12)]), [join('a', 20)]);
  assert.deepEqual(since([join('b', 8)]), [join('a', 20), join('b', 8)], 'the hand’s own stays, once it is changed');
  assert.deepEqual(since([join('b', 8)], was), [join('b', 8)], 'and goes where it is not');
  // One the hand gave its first length: none again where it began, but for what else was made of it.
  const first = { fresh: join('c', 0), part: 'frames' as const };
  assert.deepEqual(since([...was, join('c', 6)], was, first), was);
  assert.deepEqual(since([...was, join('c', 6, { kind: 'push' })], was, first), [...was, join('c', 0, { kind: 'push' })]);
  assert.deepEqual(since([join('a', 12), join('b', 9)], [...was, join('c', 6)], first), [join('a', 12), join('b', 9), join('c', 6)]);
  // Begun from a commit the application had not taken yet, which stays until it is.
  assert.deepEqual(since([...was], [join('a', 20), join('b', 30)]), [join('a', 20), join('b', 30)]);
  assert.deepEqual(since([join('a', 12), join('b', 30)], [join('a', 20), join('b', 30)]), [join('a', 20), join('b', 30)]);
});

test('where a scene ends on the strip, and the frames it is seen with the next: its own last ones, or, where they overlap, the next one’s first', () => {
  // A scene of 4 s with 2 s of transition, then 4 s and 3 s, at 60 px a second.
  const scenes = [{ id: 'a', name: '', seconds: 4, join: 2 }, { id: 'b', name: '', seconds: 4 }, { id: 'c', name: '', seconds: 3 }];
  const whole = placeAt(scenes, 60, 0);
  assert.deepEqual(cutAt(whole, 0, scenes, 48, 24, false), { x: INSET + 240, width: 120 });
  const timed = overlapped(scenes, 24);
  const places = placeAt(timed, 60, 0);
  assert.deepEqual([places.x[1], places.total], [120, 540]);
  assert.deepEqual(cutAt(places, 0, timed, 48, 24, true), { x: INSET + 240, width: 120 }, 'as long as it is, from where the next one comes in');
  assert.deepEqual(cutAt(places, 1, timed, 0, 24, true), { x: INSET + 360, width: 0 });
  // The next one drawn wider than it lasts, its frames are at its scale.
  const wide = placeAt(timed, 60, 400);
  assert.deepEqual(cutAt(wide, 0, timed, 48, 24, true), { x: INSET + 400 + 200, width: 200 });
});
