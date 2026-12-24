// How near a film is drawn: its zoom about a moment, an act that fills the view, a length held, and what stays as it
// was when the scenes or the room change. Numbers only: no page.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ACTS, FILM, longFilm } from './film.test-helper.ts';
import { scrollToShow, sceneCamera, STRIP_MOST, type SceneCamera } from './scene-camera.ts';
import { actRuns } from './scene-places.ts';
import { INSET } from './timeline-math.ts';

const ROOM = 1100 + 2 * INSET;
const near = (a: number, b: number, by = 1e-6, why = ''): void => assert.ok(Math.abs(a - b) <= by, `${why} ${a} is not within ${by} of ${b}`);

const over = (scenes: readonly { seconds: number }[] = FILM, least = 24, room = ROOM): SceneCamera => {
  const camera = sceneCamera();
  camera.set(scenes, least, room);
  return camera;
};

test('a zoom of 1 is the whole film between the insets, or every scene at its least where there is no room for that', () => {
  const camera = over();
  assert.equal(camera.zoom, 1);
  near(camera.places.total, 1100);
  near(camera.width, ROOM);
  const phone = over(FILM, 44, 390);
  near(phone.places.total, 45 * 44);
  assert.ok(phone.places.w.every((w) => Math.abs(w - 44) < 1e-6));
  assert.equal(phone.hem(1e9), phone.width - 390);
  assert.equal(over([], 24, 390).places.total, 0);
});

test('a zoom keeps the moment under the fingers at its place, whichever scenes are widened before and after it', () => {
  const camera = over();
  for (const at of [30, 400, 777.5, 1090]) {
    camera.zoomTo(1, { i: 0, t: 0, at: 0 });
    const anchor = { ...camera.under(at), at };
    let scroll = 0;
    for (let k = 0; k < 40; k += 1) scroll = camera.zoomTo(camera.zoom * 1.07, anchor);
    assert.ok(camera.zoom > 14, 'forty steps in');
    near(camera.xOf(anchor) - scroll, at, 1e-6, `the moment pressed at ${at}`);
    for (let k = 0; k < 60; k += 1) scroll = camera.zoomTo(camera.zoom / 1.07, anchor);
    assert.equal(camera.zoom, 1, 'and out again, held at the whole film');
    near(scroll, 0);
    near(camera.xOf(anchor), at);
  }
});

test('an act fills the view, its first scene at the start: each act of the film, at the desk and under a finger', () => {
  for (const [least, room] of [[24, ROOM], [24, 760], [44, 390], [44, 844], [0, ROOM]] as const) {
    const camera = over(FILM, least, room);
    for (const { act, from, to } of actRuns(ACTS, FILM)) {
      const scroll = camera.fitTo(from, to);
      const first = camera.places.x[from]!;
      const end = camera.places.x[to]! + camera.places.w[to]!;
      const count = to - from + 1;
      if (count * least <= room - 2 * INSET) near(end - first, room - 2 * INSET, 0.01, `${act.name} at ${room}, least ${least}`);
      else near(end - first, count * least, 0.01, `${act.name}, too many for ${room}: each at its least`);
      near(scroll, Math.min(first, camera.width - room), 1e-6, `${act.name} starts the view`);
    }
  }
});

test('an act of a third of a second fills the view; one of a frame in twenty minutes is as near as a strip can be drawn', () => {
  const frame = [{ seconds: 600 }, { seconds: 1 / 24 }, { seconds: 600 }];
  const camera = over(frame);
  camera.fitTo(1, 1);
  near(camera.places.total, STRIP_MOST, 1);
  assert.equal(camera.zoom, camera.most);
  const film = over([...FILM, { seconds: 0.33 }]);
  const scroll = film.fitTo(45, 45);
  near(film.places.w[45]!, 1100, 0.01);
  near(scroll, film.places.x[45]!, 0.01);
});

test('scenes of no length: alike in a film of none, at their least in any other', () => {
  const none = over([{ seconds: 0 }, { seconds: 0 }, { seconds: 0 }, { seconds: 0 }]);
  near(none.places.w[0]!, 275);
  const scroll = none.fitTo(2, 3);
  near(none.places.w[2]!, 550);
  near(scroll, 1100);
  const some = over([{ seconds: 0 }, { seconds: 3 }, { seconds: 0 }]);
  some.fitTo(0, 0);
  assert.equal(some.zoom, 1);
  near(some.places.w[0]!, 24);
  over([], 24).fitTo(0, 0);
});

test('a length held is drawn at the scale of the press, those before it still and those after it following', () => {
  const camera = over();
  camera.zoomTo(3, { i: 10, t: 0, at: 200 });
  const { pps } = camera.places;
  const were = camera.places;
  camera.hold(10, FILM[10]!.seconds + 2);
  near(camera.places.pps, pps);
  assert.deepEqual(camera.places.x.slice(0, 11), were.x.slice(0, 11));
  const more = camera.places.w[10]! - were.w[10]!;
  assert.ok(more > 0);
  for (let i = 11; i < FILM.length; i += 1) near(camera.places.x[i]! - were.x[i]!, more);
  near(camera.axis.length, camera.drawn.reduce((s, x) => s + x.seconds, 0));
  // The consumer applies the inputs as they come: nothing moves for it.
  const applied = FILM.map((s, i) => (i === 10 ? { ...s, seconds: s.seconds + 2 } : s));
  const held = camera.places;
  assert.equal(camera.set(applied, 24, ROOM), false);
  assert.deepEqual(camera.places.x, held.x);
  // Let go: the same scale, whether the consumer has applied it or not.
  camera.hold(10, null);
  near(camera.places.pps, pps, 1e-9);
  camera.hold(10, null);
  camera.set(FILM, 24, ROOM);
  near(camera.places.pps, pps, 1e-9);
});

test('while an end is held the sheet gets no narrower than it has been, and the view stands where it stood; let go, both go back with the film', () => {
  const camera = over();
  camera.zoomTo(4, { i: 0, t: 0, at: 0 });
  const { width } = camera;
  const last = FILM[44]!.seconds;
  for (const seconds of [last - 1, last - 4]) {
    camera.hold(44, seconds);
    assert.deepEqual([camera.width, camera.hem(1e9)], [width, width - ROOM]);
  }
  camera.hold(44, last + 3);
  const wider = camera.width;
  assert.ok(wider > width + 10);
  camera.hold(44, last - 4);
  assert.equal(camera.width, wider);
  camera.hold(44, null);
  near(camera.width, width, 1e-6);
  camera.hold(44, last - 4);
  camera.set(FILM.slice(0, 40), 24, ROOM);
  near(camera.width, camera.places.total + 2 * INSET);
});

test('a cut held: the scene before it longer by what the one after it loses, and nothing else on the strip moves', () => {
  const camera = over();
  camera.zoomTo(8, { i: 10, t: 0, at: 200 });
  const were = camera.places;
  camera.hold(10, FILM[10]!.seconds + 0.5, FILM[11]!.seconds - 0.5);
  near(camera.places.x[11]! - were.x[11]!, 0.5 * were.pps, 1e-6);
  near(camera.places.total, were.total, 1e-6);
  for (let i = 0; i < FILM.length; i += 1) if (i !== 11) near(camera.places.x[i]!, were.x[i]!, 1e-6);
  near(camera.axis.length, FILM.reduce((sum, scene) => sum + scene.seconds, 0), 1e-9);
  assert.deepEqual([camera.given === FILM, camera.drawn === FILM], [true, false], 'as they were given is known all the while');
  camera.hold(10, null);
  assert.deepEqual([camera.given === FILM, camera.drawn === FILM], [true, true]);
  camera.places.x.forEach((x, i) => near(x, were.x[i]!, 1e-6));
  // Its transition into the next held instead: that one comes in as much sooner, and all after it with it.
  camera.hold(10, FILM[10]!.seconds, undefined, 0.25);
  FILM.forEach((_, i) => near(camera.places.x[i]!, were.x[i]! - (i > 10 ? 0.25 * were.pps : 0), 1e-6));
  camera.hold(10, null);
  // The last scene has nothing after it to hold.
  camera.hold(FILM.length - 1, 5, 1);
  assert.equal(camera.drawn.length, FILM.length);
});

test('other scenes keep the pixels a second when drawn near; the whole film goes on filling the view', () => {
  const camera = over();
  const longer = FILM.map((s, i) => (i === 3 ? { ...s, seconds: s.seconds + 9 } : s));
  assert.equal(camera.set(longer, 24, ROOM), true);
  assert.equal(camera.zoom, 1);
  near(camera.places.total, 1100);
  camera.zoomTo(4, { i: 0, t: 0, at: 0 });
  const { pps } = camera.places;
  assert.equal(camera.set(longer.slice(0, 30), 24, ROOM), true);
  near(camera.places.pps, pps, 1e-9);
  // Another width keeps the zoom.
  const { zoom } = camera;
  camera.set(longer.slice(0, 30), 24, 700);
  near(camera.zoom, zoom, 1e-12);
  // The same again: nothing moved.
  assert.equal(camera.set(longer.slice(0, 30), 24, 700), false);
  // Fewer scenes than the zoom needs: never farther than the whole film.
  camera.set(longer.slice(0, 1), 24, 700);
  assert.ok(camera.zoom >= 1);
  near(camera.places.total, 700 - 2 * INSET, 1e-6);
});

test('a held scene that has gone is held no longer', () => {
  const camera = over(FILM.slice(0, 5));
  camera.hold(4, 20);
  camera.set(FILM.slice(0, 3), 24, ROOM);
  near(camera.places.total, 1100);
  assert.equal(camera.axis.count, 3);
});

test('300 scenes at the desk: each at its least, the strip wider than the view, and near without end to it', () => {
  const camera = over(longFilm(300));
  near(camera.places.total, 7200);
  assert.ok(camera.most * 7200 <= STRIP_MOST + 1);
  const scroll = camera.zoomTo(1e9, { i: 150, t: 0, at: 500 });
  near(camera.places.total, STRIP_MOST, 1);
  near(camera.xOf({ i: 150, t: 0 }) - scroll, 500, 1e-6);
});

test('a view goes no farther than it must to show a stretch, and to its start when it cannot show it all', () => {
  assert.equal(scrollToShow(100, 200, 50, 400), 50);
  assert.equal(scrollToShow(100, 200, 150, 400), 100);
  assert.equal(scrollToShow(500, 600, 100, 400), 200);
  assert.equal(scrollToShow(500, 600, 100, 400, 40), 240);
  assert.equal(scrollToShow(100, 200, 90, 400, 40), 60);
  assert.equal(scrollToShow(100, 900, 300, 400), 100);
});
