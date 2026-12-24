// What a reviewer's own breakages of the film's strip found that no other test noticed: near a side of the view, what a
// step, a carry and Find leave behind, what is chosen and where the keys then are, a store that says no, a scene brought
// back by undo, and a map while a hand has it.
import { dom, frame, key, pointer } from './dom.test-helper.ts';
import { cleanup } from './render.test-helper.ts';
import { typeInto } from './consumers.test-helper.ts';
import { openFilm, type FilmApp } from './scenes.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h } from 'react';
import { ACTS, FILM } from './film.test-helper.ts';
import { Minimap } from './minimap.ts';

afterEach(cleanup);

const MOD = { ctrlKey: true } as const;
const ruler = (app: FilmApp): HTMLElement => app.m.find('.pu-scenes__ruler')!;
const strip = (app: FilmApp): Promise<void> => act(async () => app.strip.focus());
const press = (app: FilmApp, name: string): Promise<void> => act(async () => app.m.find<HTMLElement>(`[aria-label="${name}"]`)!.click());
const nearer = async (app: FilmApp, times = 3): Promise<void> => {
  for (let i = 0; i < times; i += 1) await press(app, 'Zoom in');
};
const playhead = (app: FilmApp): number => parseFloat(app.m.find('.pu-scenes__playhead')!.style.translate) - app.scroller.scrollLeft;
/** The room of the strip in the small DOM. */
const ROOM = 760;

test('the ruler pressed near a side of the view takes the moment there and runs nowhere until the hand has travelled', async () => {
  const app = openFilm({ open: 'scene-20' });
  await nearer(app);
  await app.scrolled(600);
  await app.down(ruler(app), ROOM - 6);
  await app.move(ROOM - 6, ROOM - 6, ROOM - 4);
  assert.equal(app.scroller.scrollLeft, 600);
  await app.move(ROOM - 20, ROOM - 20);
  assert.ok(app.scroller.scrollLeft > 600, 'then it runs on');
  await app.key('Escape');
});

test('at the start side of the view the strip runs back under the hand, at the end side on', async () => {
  const app = openFilm({ open: 'scene-20' });
  await nearer(app);
  await app.scrolled(600);
  await app.down(ruler(app), 300);
  await app.move(10, 10);
  assert.ok(app.scroller.scrollLeft < 600, `${app.scroller.scrollLeft}`);
  await app.key('Escape');
});

test('an order the application says no to is not said to be done', async () => {
  const app = openFilm({ open: 'scene-2', refuses: true });
  await strip(app);
  await app.key('ArrowRight', { altKey: true });
  assert.match(app.told.at(-1)!, /^order /);
  assert.doesNotMatch(app.said(), /moved/);
});

test('of two chosen the open one let go: the other stays chosen, and is told', async () => {
  const app = openFilm({ open: 'scene-7' });
  await app.press(10, { metaKey: true });
  await app.press(7, { metaKey: true });
  assert.deepEqual([app.told.at(-1), app.having('data-chosen')], ['chosen scene-10', ['scene-10']]);
});

test('a scene carried by the keys past the view is followed', async () => {
  const app = openFilm({ open: 'scene-7' });
  await nearer(app, 5);
  await strip(app);
  for (let i = 0; i < 6; i += 1) await app.key('ArrowRight', { altKey: true });
  const n = app.film().findIndex(({ id }) => id === 'scene-7') + 1;
  assert.equal(n, 13);
  assert.ok(app.at(n).from >= 0 && app.at(n).to <= ROOM, `from ${app.at(n).from} to ${app.at(n).to}`);
});

test('the playhead stepped past the view is brought back into it', async () => {
  const app = openFilm({ open: 'scene-10' });
  await nearer(app, 6);
  await act(async () => ruler(app).focus());
  for (let i = 0; i < 9; i += 1) await app.key('PageDown');
  assert.ok(playhead(app) >= 0 && playhead(app) <= ROOM, `at ${playhead(app)}`);
});

test('gone to by its number, a scene leaves none of those chosen before', async () => {
  const app = openFilm({ open: 'scene-7' });
  await app.press(9, { metaKey: true });
  const field = app.m.find<HTMLInputElement>('.pu-scenes__field')!;
  await act(async () => field.focus());
  await typeInto(field, '20');
  await app.key('Enter');
  assert.deepEqual([app.having('data-chosen'), app.having('data-open')], [[], ['scene-20']]);
});

test('an act that fills the view says how near that is in the timeline’s head', async () => {
  const app = openFilm({ open: 'scene-7', view: { acts: ACTS } });
  const said = (): string => app.m.find('.pu-timeline__readout')!.textContent ?? '';
  assert.equal(said(), 'Fit');
  await act(async () => app.m.find<HTMLElement>('button.pu-scenes__act[data-pu-act="act-3"]')!.click());
  assert.match(said(), /^[2-9]\d\d%$/);
});

test('a scene taken out and brought back at once by undo can be taken out again', async () => {
  const real = performance.now;
  performance.now = () => 1000;
  try {
    const app = openFilm({ open: 'scene-7' });
    app.set({ onRemove: (ids) => void app.told.push(`remove ${ids.join(' ')}`) });
    await strip(app);
    await app.key('Backspace');
    app.change({ scenes: FILM.filter(({ id }) => id !== 'scene-7'), open: 'scene-8' });
    app.change({ scenes: FILM, open: 'scene-7' });
    await app.key('Backspace');
    assert.deepEqual(app.told, ['remove scene-7', 'remove scene-7']);
  } finally {
    performance.now = real;
  }
});

test('while a hand has the map its keys wait', async () => {
  const app = openFilm({ open: 'scene-7', view: { children: h(Minimap) } });
  await nearer(app);
  const map = app.m.find<HTMLElement>('.pu-minimap')!;
  await act(async () => map.focus());
  await act(async () => pointer(map, 'pointerdown', 300, { pointerId: 1, pointerType: 'mouse' }));
  const { scrollLeft } = app.scroller;
  assert.ok(scrollLeft > 0);
  await act(async () => key(map, 'keydown', 'End'));
  assert.equal(app.scroller.scrollLeft, scrollLeft);
  await act(async () => pointer(map, 'pointerup', 300, { pointerId: 1, pointerType: 'mouse' }));
});

test('↵ and Esc that end a word being composed are the keyboard’s, also where only their code says so', async () => {
  const app = openFilm({ open: 'scene-7' });
  const field = app.m.find<HTMLInputElement>('.pu-scenes__field')!;
  await act(async () => field.focus());
  await typeInto(field, '20');
  for (const name of ['Enter', 'Escape']) await app.key(name, { keyCode: 229 } as object);
  assert.deepEqual([app.told, field.value], [[], '20']);
});

test('let go of, a run of scenes begins again from the open one', async () => {
  const app = openFilm({ open: 'scene-3' });
  await app.press(10, { metaKey: true });
  await strip(app);
  await app.key('Escape');
  await app.press(5, { shiftKey: true });
  assert.equal(app.told.at(-1), 'chosen scene-3 scene-4 scene-5');
});

test('another scene opened, the keys are on it and no longer where ⇧ and the arrows had reached', async () => {
  const app = openFilm({ open: 'scene-3' });
  await strip(app);
  for (let i = 0; i < 2; i += 1) await app.key('ArrowRight', { shiftKey: true });
  app.change({ open: 'scene-20', time: 0 });
  await app.key('ArrowRight');
  assert.equal(app.told.at(-1), 'open scene-21');
});

test('with nobody to hear onPeek a mouse over the strip measures nothing', async () => {
  const app = openFilm({ open: 'scene-3', alone: true });
  const tile = app.tile(5);
  const x = app.at(5).middle;
  const proto = dom.HTMLElement.prototype as unknown as { getBoundingClientRect: () => DOMRect };
  const { getBoundingClientRect } = proto;
  let measured = 0;
  proto.getBoundingClientRect = function (this: HTMLElement) {
    measured += 1;
    return getBoundingClientRect.call(this);
  };
  await act(async () => void tile.dispatchEvent(new dom.PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse', pointerId: 1, buttons: 0, clientX: x, clientY: 4 })));
  proto.getBoundingClientRect = getBoundingClientRect;
  assert.equal(measured, 0);
});

test('onPeek tells the moment of the film under a resting mouse, in a Timeline and alone: once a frame, null as a press begins, as it leaves and as it is folded; no finger has one', async () => {
  for (const alone of [false, true]) {
    const told: (number | null)[] = [];
    const rows: (number | null)[] = [];
    const app = openFilm({ open: 'scene-3', alone, view: { onPeek: (t) => void told.push(t === null ? t : Math.round(t * 1000) / 1000) }, timeline: { onPeek: (t) => void rows.push(t) } });
    const rest = (on: Element, x: number, pointerType = 'mouse'): void => void on.dispatchEvent(new dom.PointerEvent('pointermove', { bubbles: true, pointerType, pointerId: 1, buttons: 0, clientX: x, clientY: 4 }));
    const startOf = (n: number): number => FILM.slice(0, n - 1).reduce((sum, scene) => sum + scene.seconds, 0);
    const middleOf = (n: number): number => Math.round((startOf(n) + FILM[n - 1]!.seconds / 2) * 1000) / 1000;
    rest(ruler(app), app.at(2).middle);
    rest(app.tile(5), app.at(5).middle);
    assert.deepEqual(told, [], 'with the frame');
    await frame();
    assert.deepEqual(told, [middleOf(5)], 'the last of them, in seconds of the film');
    await act(async () => pointer(app.tile(5), 'pointerdown', app.at(5).middle));
    assert.deepEqual(told.splice(0), [middleOf(5), null]);
    await act(async () => pointer(app.tile(5), 'pointerup', app.at(5).middle));
    rest(app.tile(5), app.at(5).middle, 'touch');
    await frame();
    assert.deepEqual(told, []);
    rest(ruler(app), app.at(2).middle);
    await frame();
    if (alone) cleanup();
    else await press(app, 'Fold the timeline');
    assert.deepEqual([told, rows], [[middleOf(2), null], []]);
    cleanup();
  }
});
