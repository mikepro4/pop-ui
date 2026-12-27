// How a film's strip makes room: where each scene sets off from, worked out; and on the page, everything in its place at
// once and seen on its way there from where it stood, by transforms alone, unless less motion is asked for.
import { dom } from './dom.test-helper.ts';
import { cleanup } from './render.test-helper.ts';
import { watchAnimations, type Played } from './motion.test-helper.ts';
import { openFilm, type FilmApp } from './scenes.test-helper.ts';
import { afterEach, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement as h } from 'react';
import { ACTS, FILM } from './film.test-helper.ts';
import { placeScenes, type Scene } from './scene-places.ts';
import { roomFrom } from './scene-room.ts';
import { TransitionLane } from './transition-lane.ts';

// ------------------------------------------------------------------------------------------------------ worked out

/** Scenes by their ids and seconds, on a strip of so many px. */
const strip = (scenes: Readonly<Record<string, number>>, width = 400) => ({ ids: Object.keys(scenes), places: placeScenes(Object.values(scenes).map((seconds) => ({ seconds })), width, 0) });

test('each sets off from its old place, and what has come from the cut it came into, or from the room of what went there', () => {
  const was = strip({ a: 1, b: 1, c: 2 });
  const from = (scenes: Readonly<Record<string, number>>, width?: number) => {
    const { x, w } = roomFrom(was, strip(scenes, width))!;
    return x.map((left, i) => [left, w[i]]);
  };
  assert.deepEqual(from({ a: 1, b: 1, n: 1, c: 2 }), [[0, 100], [100, 100], [200, 0], [200, 200]]);
  assert.deepEqual(from({ n: 1, a: 1, b: 1, c: 2 }), [[0, 0], [0, 100], [100, 100], [200, 200]]);
  assert.deepEqual(from({ a: 1, b: 1, c: 2, n: 4 }), [[0, 100], [100, 100], [200, 200], [400, 0]]);
  assert.deepEqual(from({ a: 1, c: 2 }), [[0, 100], [200, 200]], 'one has gone');
  assert.deepEqual(from({ a: 1, n: 1, m: 3, c: 2 }), [[0, 100], [100, 25], [125, 75], [200, 200]], 'two in the place of one share its room');
  // Nearer than the whole film, the scale stays and the strip is longer.
  assert.deepEqual(from({ a: 1, n: 1, b: 1, c: 2 }, 500), [[0, 100], [100, 0], [100, 100], [200, 200]]);
});

test('nobody makes room for a scene cut in two, for one in another’s place, for another order or another film', () => {
  const was = strip({ a: 1, b: 1, c: 2 });
  for (const scenes of [{ a: 1, b: 1, c: 1, n: 1 }, { a: 1, n: 1, c: 2 }, { c: 2, a: 1, b: 1 }, { x: 1, y: 2 }]) assert.equal(roomFrom(was, strip(scenes)), null, Object.keys(scenes).join(' '));
  // Another order is one, however long the film then is and whatever came or went with it.
  for (const scenes of [{ c: 2, a: 1, b: 2 }, { b: 1, a: 1, c: 3 }, { c: 2, a: 1 }, { b: 1, n: 1, a: 1, c: 2 }]) assert.equal(roomFrom(was, strip(scenes)), null, Object.keys(scenes).join(' '));
});

// ---------------------------------------------------------------------------------------------------- on the page

let seen: ReturnType<typeof watchAnimations>;
/** Said of every element: this DOM hands no token down. */
const tokens = dom.document.createElement('style');
const takes = (ms: number): void => void (tokens.textContent = `* { --pu-duration-open: ${ms}ms }`);
beforeEach(() => {
  seen = watchAnimations();
  dom.document.head.appendChild(tokens);
  takes(200);
});
afterEach(() => {
  cleanup();
  seen.stop();
  tokens.remove();
});

type Box = { left: number; width: number };
const boxOf = (el: HTMLElement): Box => ({ left: parseFloat(el.style.left), width: parseFloat(el.style.width) });
/** The stretch of the strip that something is seen in as it sets off. */
function begins(on: Element): Box | null {
  const run = seen.live().find((one) => one.on === on);
  if (!run) return null;
  const [, by, scale] = /^translateX\((.+?)px\)(?: scaleX\((.+)\))?$/.exec(String(run.frames[0]!.transform))!;
  const { left, width } = boxOf(on as HTMLElement);
  const wide = width * Number(scale ?? 1);
  return { left: left + width / 2 + Number(by) - wide / 2, width: wide };
}
const near = (a: Box | null, b: Box, what: string): void => assert.ok(a && Math.abs(a.left - b.left) < 0.01 && Math.abs(a.width - b.width) < 0.01, `${what}: ${JSON.stringify(a)} for ${JSON.stringify(b)}`);
const tileOf = (app: FilmApp, id: string): HTMLElement => app.strip.querySelector<HTMLElement>(`[data-pu-scene="${id}"]`)!;

const FOUR = FILM.slice(35, 39);
const NEW: Scene = { id: 'new', name: 'The fog', seconds: 12 };

test('a scene put in: all stand where they will at once, and each is seen to set off from where it stood; the new one opens between them', () => {
  const app = openFilm({ scenes: FOUR });
  const stood = new Map(FOUR.map(({ id }) => [id, boxOf(tileOf(app, id))]));
  const film = [...FOUR.slice(0, 2), NEW, ...FOUR.slice(2)];
  app.change({ scenes: film });
  const { x, w } = placeScenes(film, 736);
  film.forEach(({ id }, i) => near(boxOf(tileOf(app, id)), { left: 12 + x[i]! + 1, width: w[i]! - 2 }, `${id} is there`));
  for (const [id, box] of stood) near(begins(tileOf(app, id)), box, `${id} sets off`);
  const fresh = seen.live().find((run) => run.on === tileOf(app, 'new'))!;
  assert.deepEqual(fresh.frames.map((frame) => frame.clipPath), ['inset(-2px 100% -2px -2px)', 'inset(-2px)']);
  assert.ok(Math.abs(boxOf(tileOf(app, 'new')).left + parseFloat(String(fresh.frames[0]!.transform).slice(11)) - stood.get(FOUR[2]!.id)!.left) < 0.01, 'from the cut');
  // What is written keeps its shape, and nothing is laid out on the way.
  const said = seen.live().find((run) => run.on === tileOf(app, FOUR[1]!.id).querySelector('.pu-scenes__said'))!.frames as unknown as { scale: string[] };
  const scale = stood.get(FOUR[1]!.id)!.width / (w[1]! - 2);
  assert.ok(Math.abs(parseFloat(said.scale[0]!) * scale - 1) < 1e-6 && said.scale.at(-1) === '1 1', said.scale.join());
  for (const run of seen.live()) {
    assert.equal(run.options.duration, 200);
    for (const frame of [run.frames].flat()) assert.deepEqual(Object.keys(frame).filter((name) => !['transform', 'scale', 'clipPath', 'transformOrigin', 'opacity'].includes(name)), []);
  }
});

test('a scene taken out: the others close up over its room, with their act and the playhead', () => {
  const app = openFilm({ scenes: FOUR, open: FOUR[3]!.id, view: { acts: [{ id: 'end', name: 'The end', first: FOUR[2]!.id, last: FOUR[3]!.id }] } });
  const act = app.m.find('.pu-scenes__act') as HTMLElement;
  const [stood, over, line] = [new Map(FOUR.map(({ id }) => [id, boxOf(tileOf(app, id))])), boxOf(act), () => parseFloat(app.m.find('.pu-scenes__playhead')!.style.translate)];
  const at = line();
  app.change({ scenes: [FOUR[0]!, ...FOUR.slice(2)] });
  for (const { id } of [FOUR[0]!, ...FOUR.slice(2)]) near(begins(tileOf(app, id)), stood.get(id)!, id);
  near(begins(act), over, 'the act');
  const by = seen.live().find((run) => run.on === app.m.find('.pu-scenes__playhead'))!.frames[0]!.transform;
  assert.ok(Math.abs(line() + parseFloat(String(by).slice(11)) - at) < 0.01, 'the playhead');
});

test('the transitions on the cuts go with them', () => {
  const app = openFilm({ scenes: FOUR, view: { children: h(TransitionLane, { key: 't', joins: [], onChange: () => undefined } as never) } });
  const chip = (id: string): HTMLElement => app.root.querySelector<HTMLElement>(`[data-pu-join="${id}"]`)!;
  const stood = parseFloat(chip(FOUR[2]!.id).style.left);
  app.change({ scenes: [...FOUR.slice(0, 2), NEW, ...FOUR.slice(2)] });
  const frameOf = (id: string): Keyframe => seen.live().find((run) => run.on === chip(id))!.frames[0]!;
  assert.ok(Math.abs(parseFloat(chip(FOUR[2]!.id).style.left) + parseFloat(String(frameOf(FOUR[2]!.id).transform).slice(11)) - stood) < 0.01);
  assert.deepEqual([frameOf(FOUR[2]!.id).opacity, frameOf('new').opacity], [undefined, 0], 'that of the new scene comes in');
});

test('a press ends it, and so does whatever puts the scenes elsewhere; another drawing of the same film does not', async () => {
  const live = (runs: readonly Played[]): number => runs.filter((run) => run.live).length;
  const film = [...FOUR, NEW];
  for (const [what, act, ends] of [
    ['drawn again', (app: FilmApp) => app.change({ scenes: film.map((scene) => ({ ...scene })) }), false],
    ['one is made longer', (app: FilmApp) => app.change({ scenes: film.map((scene, i) => (i ? scene : { ...scene, seconds: 20 })) }), true],
    ['a press', (app: FilmApp) => app.down(app.tile(2), 300), true],
  ] as const) {
    const app = openFilm({ scenes: FOUR });
    app.change({ scenes: film });
    const all = live(seen.played);
    assert.ok(all >= 5, `${all}`);
    await act(app);
    assert.equal(live(seen.played), ends ? 0 : all, what);
    cleanup();
  }
});

test('with less motion asked for, and for scenes in another order, everything is there at once', () => {
  const app = openFilm({ scenes: FOUR });
  app.change({ scenes: [...FOUR].reverse() });
  takes(0);
  app.change({ scenes: [...FOUR, NEW] });
  assert.equal(seen.played.length, 0);
  assert.equal(boxOf(tileOf(app, 'new')).width > 0, true);
});

test('scenes that overlap, in another order: the film is another length by it, and nobody makes room', () => {
  const film = FOUR.map((scene, i) => (i ? scene : { ...scene, join: 1 }));
  const app = openFilm({ scenes: film, view: { overlap: true } });
  const last = (): number => app.strip.querySelectorAll<HTMLElement>('.pu-scenes__tile').length && Math.max(...film.map(({ id }) => boxOf(tileOf(app, id)).left));
  const before = last();
  // The transition of the first counts no more once nothing comes after it.
  app.change({ scenes: [...film.slice(1), film[0]!] });
  assert.notEqual(last(), before);
  assert.equal(seen.played.length, 0);
});

test('forty-five scenes, all as narrow as one may be: those after the new one make room, those before it stand; whatever is drawn once the strip is longer sets off too', () => {
  const app = openFilm({ view: { acts: ACTS } });
  const drawn = (): HTMLElement[] => [...app.strip.querySelectorAll<HTMLElement>('.pu-scenes__tile')];
  const { length } = drawn();
  const at = 5;
  app.change({ scenes: [...FILM.slice(0, at), NEW, ...FILM.slice(at)] });
  const tiles = drawn();
  assert.ok(tiles.length > at + 2, `${tiles.length} of ${length}`);
  assert.deepEqual(
    tiles.filter((el) => seen.live().some((run) => run.on === el)).map((el) => el.getAttribute('data-pu-scene')),
    ['new', ...FILM.slice(at).map(({ id }) => id)].slice(0, tiles.length - at),
  );
});
