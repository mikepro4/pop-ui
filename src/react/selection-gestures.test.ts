// What a hand and the keys do to what is chosen (SelectionBox): where each gesture ends, what is taken hold of on boxes of
// every size, and what becomes of a gesture whose things change or go. Under every kind of application: undo-selection.test.ts.
import { dom, key, pointer } from './dom.test-helper.ts';
import { afterEach, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, StrictMode, useState, type ReactNode } from 'react';
import { frame, useTestClock, wait } from './clock.test-helper.ts';
import { fakeResize } from './frame.test-helper.ts';
import { AREA, areaOf, click, down, drawnAt, FITTED, FRAME, layArea, lookFor, move, onPage, press, rest, said, turnWheel, up } from './canvas.test-helper.ts';
import type { Box, Point } from './canvas-math.ts';
import { SnapContext, type SnapEdges, type Snapper } from './canvas-snap.ts';
import type { HandleAt } from './canvas-transform.ts';
import { FIT } from './frame-view.ts';
import { createBoxHitTest, type BoxThing, type HitTest } from './hit-test.ts';
import { attachedListeners } from './listeners.test-helper.ts';
import { at, box, BOXES, boxSeen, FINGER, group, handlesSeen, mountPicture, NEST, pull, readout, round, type Picture } from './selection.test-helper.ts';
import { cleanup } from './render.test-helper.ts';

useTestClock();
let laid: ReturnType<typeof layArea>;
let resize: ReturnType<typeof fakeResize>;
beforeEach(() => {
  resize = fakeResize();
  laid = layArea();
});
afterEach(() => {
  cleanup();
  laid.undo();
  resize.undo();
  dom.document.querySelector('[data-pop-ui-announcer]')?.remove();
});

const root = dom.document.documentElement;
const inTouch = (node: ReactNode): ReactNode => h('div', { 'data-density': 'touch' }, node);
const cursor = (): string | null => areaOf().getAttribute('data-pu-cursor');
const TITLE = { selected: ['title'] };
const ends = (p: Picture, id = 'title'): Box => p.commits.at(-1)!.value.boxes![id]!;
const esc = (): Promise<void> => act(async () => key(dom.document.body, 'keydown', 'Escape'));

// ------------------------------------------------------------------------------------------------ moved

test('forty pixels at half the size are eighty units: an input a frame, one commit, and what undoes it', async () => {
  const p = mountPicture('C', TITLE);
  const from = onPage(at(300, 220));
  await down(from);
  await act(async () => pointer(areaOf(), 'pointermove', from.x + 2, { y: from.y }));
  await frame();
  assert.equal(p.inputs.length, 0, 'two pixels are a press');
  await act(async () => {
    for (const dx of [10, 14, 20]) pointer(areaOf(), 'pointermove', from.x + dx, { y: from.y });
  });
  await frame();
  assert.deepEqual(p.inputs.map((one) => one.dx), [40], 'once a frame, where it is by then');
  await move(at(from.x + 40, from.y));
  await up(at(from.x + 40, from.y));
  assert.equal(p.commits.length, 1);
  const { value, from: back, gesture, label } = p.commits[0]!;
  assert.deepEqual(value, { ids: ['title'], dx: 80, dy: 0, sx: 1, sy: 1, turn: 0, pivot: at(400, 250), boxes: { title: box(280, 200, 400) } });
  assert.deepEqual([back.dx, back.boxes], [-80, { title: box(200, 200, 400) }]);
  assert.match(gesture, /^drag:/);
  assert.equal(label, 'Move');
});

test('a press that opens something beside the picture: what it takes goes as far as the hand does, from where it stands by then', async () => {
  // An inspector at the right, or a list at the left, takes 300 of the 1,000 px as the press chooses: a fitted picture is fitted
  // anew, any other keeps its middle, and both stand elsewhere under a hand that has not moved.
  for (const consumer of ['C', 'E'] as const)
    for (const view of [FIT, { zoom: 0.5 / FITTED, x: 0.5, y: 0.5 }])
      for (const left of [0, 300]) {
        const words = `${consumer}, zoom ${view.zoom.toFixed(2)}, ${left ? 'at the left' : 'at the right'}`;
        const open = (ids: string[], take: (ids: readonly string[]) => void): void => {
          take(ids);
          Object.assign(laid.now, { left: AREA.left + left, width: AREA.width - 300 });
          resize.fire();
        };
        const p = mountPicture(consumer, {}, { view, choose: open });
        const from = onPage(at(300, 220), laid.now);
        await down(from);
        const { scale } = drawnAt();
        // A click that slips by four pixels is four pixels, not the way the picture has gone.
        await move(at(from.x + 4, from.y));
        assert.ok(Math.abs(p.inputs.at(-1)!.dx * scale - 4) <= scale && p.inputs.at(-1)!.dy === 0, `${words}: ${p.inputs.at(-1)!.dx}, ${p.inputs.at(-1)!.dy}`);
        await move(at(from.x + 60, from.y + 30));
        await up(at(from.x + 60, from.y + 30));
        const { dx, dy } = p.commits[0]!.value;
        assert.ok(Math.abs(dx * scale - 60) <= scale && Math.abs(dy * scale - 30) <= scale, `${words}: ${dx}, ${dy}`);
        cleanup();
        Object.assign(laid.now, AREA);
      }
  // A wheel is the hand's own: what it has under it comes along.
  const p = mountPicture('E', {});
  const from = onPage(at(300, 220));
  await down(from);
  const was = drawnAt();
  turnWheel({ deltaX: 50, deltaY: 0, x: from.x, y: from.y });
  await frame();
  await move(at(from.x + 4, from.y));
  const gone = was.x - drawnAt().x;
  assert.ok(gone > 5 && Math.abs(p.inputs.at(-1)!.dx * was.scale - gone - 4) <= was.scale, `${gone}, ${p.inputs.at(-1)!.dx}`);
  await up(at(from.x + 4, from.y));
  await wait(400);
});

test('a sheet or a panel that comes in the middle of a drag, in steps: the picture stays under the hand, and is fitted to what is left of its area as the hand lets go', async () => {
  // A panel that slides in, a page that turns, a phone's keyboard that goes: they come while the thing is in the hand already.
  const COMES = { 'a sheet under it': [{ height: 520 }, { height: 430 }, { height: 360 }], 'a list at its left': [{ left: AREA.left + 120, width: 880 }, { left: AREA.left + 300, width: 700 }] };
  for (const consumer of ['C', 'E'] as const)
    for (const [what, steps] of Object.entries(COMES))
      for (const how of [{}, FINGER])
        for (const view of [FIT, { zoom: 0.5 / FITTED, x: 0.5, y: 0.5 }]) {
          const words = `${consumer}, ${what}, ${how === FINGER ? 'a finger' : 'a mouse'}, zoom ${view.zoom.toFixed(2)}`;
          const p = mountPicture(consumer, TITLE, { view });
          const from = onPage(at(300, 220));
          const { scale } = drawnAt();
          const seen = (): Point => onPage(at(1000, 500), laid.now);
          const was = seen();
          await down(from, how);
          await move(at(from.x + 20, from.y), how);
          const told = p.inputs.length;
          for (const step of steps) {
            Object.assign(laid.now, step);
            resize.fire();
            await frame();
            assert.ok(Math.abs(seen().x - was.x) < 0.51 && Math.abs(seen().y - was.y) < 0.51 && drawnAt().scale === scale, `${words}: ${JSON.stringify([was, seen()])}`);
          }
          assert.equal(p.inputs.length, told, `${words}: the hand has not moved`);
          await move(at(from.x + 60, from.y + 30), how);
          await up(at(from.x + 60, from.y + 30), how);
          assert.deepEqual([p.commits.length, p.cancels.length], [1, 0], words);
          const { dx, dy } = p.commits[0]!.value;
          assert.ok(Math.abs(dx * scale - 60) <= scale && Math.abs(dy * scale - 30) <= scale, `${words}: ${dx}, ${dy}`);
          await wait(300);
          const [now, to] = [drawnAt(), view === FIT ? lookFor(FIT, FRAME, laid.now) : { scale, x: laid.now.width / 2 - 960 * scale, y: laid.now.height / 2 - 540 * scale }];
          assert.ok(Math.abs(now.scale - to.scale) < 1e-6 && Math.abs(now.x - to.x) < 0.51 && Math.abs(now.y - to.y) < 0.51, `${words}: ${JSON.stringify([now, to])}`);
          cleanup();
          Object.assign(laid.now, AREA);
        }
});

test('an application slow to take what is chosen: two selections are on their way as a drag begins, and either may come in the middle of it', async () => {
  const waiting: (() => void)[] = [];
  const p = mountPicture('E', TITLE, { choose: (ids, take) => void waiting.push(() => take(ids)) });
  await click(onPage(at(850, 250)));
  const from = onPage(at(1250, 550));
  await down(from);
  for (const [i, take] of [() => {}, ...waiting].entries()) {
    await act(async () => take());
    await move(at(from.x + 10 * (i + 1), from.y));
  }
  await up(at(from.x + 30, from.y));
  assert.deepEqual([p.selected(), p.cancels.length, p.commits.map(({ value }) => [value.ids, value.dx])], [['badge'], 0, [[['badge'], 60]]]);
});

test('⇧ keeps a move to one way, the longer, as the hand goes and as the key is pressed and let go', async () => {
  const p = mountPicture('E', TITLE);
  const from = onPage(at(300, 220));
  await down(from);
  await move(at(from.x + 40, from.y + 10));
  assert.deepEqual([p.inputs.at(-1)!.dx, p.inputs.at(-1)!.dy], [80, 20]);
  // Pressed while the hand rests: there and then.
  await act(async () => key(dom.document.body, 'keydown', 'Shift', { shiftKey: true }));
  await frame();
  assert.deepEqual([p.inputs.at(-1)!.dx, p.inputs.at(-1)!.dy], [80, 0]);
  await move(at(from.x + 40, from.y + 50), { shiftKey: true });
  assert.deepEqual([p.inputs.at(-1)!.dx, p.inputs.at(-1)!.dy], [0, 100]);
  await act(async () => key(dom.document.body, 'keyup', 'Shift'));
  await up(at(from.x + 40, from.y + 50));
  assert.deepEqual([p.commits[0]!.value.dx, p.commits[0]!.value.dy], [80, 100], 'let go of before the hand');
});

test('what changes nothing is not told: the same place again, the way that ⇧ holds, a turn under its step', async () => {
  const p = mountPicture('E', { ...TITLE, turn: true });
  const from = onPage(at(300, 220));
  await down(from);
  await move(at(from.x + 40, from.y));
  await move(at(from.x + 40, from.y));
  await move(at(from.x + 40, from.y + 12), { shiftKey: true });
  assert.equal(p.inputs.length, 1);
  await up(at(from.x + 40, from.y + 12), { shiftKey: true });
  assert.deepEqual([p.inputs.length, p.commits.length], [1, 1]);
  // It is at 280, 200 now: five and six degrees, where ⇧ keeps to fifteen.
  const [middle, zone] = [at(480, 250), at(701, 321)];
  await pull(p, [zone, round(middle, zone, 5), round(middle, zone, 6)], { shiftKey: true });
  assert.deepEqual([p.inputs.length, p.commits.length, p.cancels.length], [1, 1, 0]);
});

test('a thing on fractions keeps them as it moves by whole units, and one moved back to where it was is not changed', async () => {
  const p = mountPicture('E', TITLE, { things: [{ id: 'title', box: box(200.37, 199.5, 400, 100) }] });
  await pull(p, [at(300, 240), at(341.3, 240.8), at(361, 260)]);
  assert.deepEqual(ends(p), box(261.37, 219.5, 400));
  await pull(p, [at(300, 240), at(360, 250), at(300, 240)]);
  assert.deepEqual([p.commits.length, p.cancels.length], [1, 1]);
});

test('the picture moved under a drag, by a wheel, takes nothing from the hand: the thing stays under it', async () => {
  const p = mountPicture('E', TITLE);
  const from = onPage(at(300, 220));
  await down(from);
  await move(at(from.x + 20, from.y));
  turnWheel({ deltaX: 60, deltaY: 0, x: from.x + 20, y: from.y });
  await frame();
  const now = drawnAt();
  assert.ok(now.x < 20, 'the picture has gone to the left');
  assert.ok(Math.abs(p.probe.value().title!.x - 200 - (40 + (20 - now.x) * 2)) <= 1);
  await up(at(from.x + 20, from.y));
  assert.equal(p.commits.length, 1);
});

// ------------------------------------------------------------------------------------------------ resized

const PHOTO = { selected: ['photo'] };
/** The photo is 400 by 300 at 800, 200. */
const SIZES: readonly [what: string, from: Point, to: Point, keys: object, end: Box][] = [
  ['a corner', at(1200, 500), at(1300, 540), {}, box(800, 200, 500, 340)],
  ['the corner across', at(800, 200), at(850, 260), {}, box(850, 260, 350, 240)],
  ['a side', at(1200, 350), at(1260, 500), {}, box(800, 200, 460, 300)],
  ['the top', at(1000, 200), at(900, 150), {}, box(800, 150, 400, 350)],
  ['a corner, ⇧', at(1200, 500), at(1280, 560), { shiftKey: true }, box(800, 200, 480, 360)],
  ['a side, ⇧: a side is one axis', at(1200, 350), at(1260, 350), { shiftKey: true }, box(800, 200, 460, 300)],
  ['a corner, ⌥', at(1200, 500), at(1230, 520), { altKey: true }, box(770, 180, 460, 340)],
  ['a side, ⌥', at(800, 350), at(830, 350), { altKey: true }, box(830, 200, 340, 300)],
  ['a corner, ⇧ ⌥', at(1200, 500), at(1240, 530), { shiftKey: true, altKey: true }, box(760, 170, 480, 360)],
  ['a corner through the one across: it stops at one unit', at(1200, 500), at(300, 100), {}, box(800, 200, 1, 1)],
  ['a corner through the middle, ⌥: at one unit, wherever its middle is', at(1200, 500), at(300, 100), { altKey: true }, box(999.5, 349.5, 1, 1)],
];
for (const [what, from, to, keys, end] of SIZES)
  test(`resized by ${what}`, async () => {
    const p = mountPicture('E', PHOTO);
    await pull(p, [from, at((from.x + to.x) / 2, (from.y + to.y) / 2), to], keys);
    assert.deepEqual([p.commits.length, ends(p, 'photo')], [1, end]);
    assert.deepEqual(p.commits[0]!.from.boxes, { photo: box(800, 200, 400, 300) });
    assert.equal(p.commits[0]!.label, 'Resize');
  });

test('with keepProportion a corner keeps it with no key, and ⇧ lets it go; a side is one way; it may be asked of what is chosen', async () => {
  for (const keepProportion of [true, (ids: readonly string[]) => ids.includes('photo')]) {
    const p = mountPicture('E', { ...PHOTO, keepProportion });
    await pull(p, [at(1200, 500), at(1240, 530), at(1280, 560)]);
    assert.deepEqual(ends(p, 'photo'), box(800, 200, 480, 360));
    await pull(p, [at(1280, 560), at(1300, 580), at(1320, 580)], { shiftKey: true });
    assert.deepEqual(ends(p, 'photo'), box(800, 200, 520, 380));
    await pull(p, [at(1320, 390), at(1340, 390), at(1360, 390)]);
    assert.deepEqual(ends(p, 'photo'), box(800, 200, 560, 380));
    cleanup();
  }
  const p = mountPicture('E', { ...PHOTO, keepProportion: (ids) => ids.includes('title') });
  await pull(p, [at(1200, 500), at(1250, 520), at(1300, 540)]);
  assert.deepEqual(ends(p, 'photo'), box(800, 200, 500, 340));
});

test('⌥ and ⇧ pressed while the hand rests on a handle count there and then', async () => {
  const p = mountPicture('E', PHOTO);
  await pull(p, [at(1200, 500), at(1280, 500)], { release: false });
  assert.deepEqual(p.probe.value().photo, box(800, 200, 480, 300));
  await act(async () => key(dom.document.body, 'keydown', 'Alt', { altKey: true }));
  await frame();
  assert.deepEqual(p.probe.value().photo, box(720, 200, 560, 300));
  await act(async () => key(dom.document.body, 'keyup', 'Alt'));
  await frame();
  assert.deepEqual(p.probe.value().photo, box(800, 200, 480, 300));
  await esc();
  assert.deepEqual([p.probe.value().photo, p.commits.length], [box(800, 200, 400, 300), 0]);
});

test('the least a side becomes is the application\'s, and one that is smaller already stays', async () => {
  const p = mountPicture('E', { ...PHOTO, minSize: 120 });
  await pull(p, [at(1200, 500), at(600, 300)]);
  assert.deepEqual(ends(p, 'photo'), box(800, 200, 120, 120));
  cleanup();
  const q = mountPicture('E', { selected: ['a'], minSize: 120 }, { things: [{ id: 'a', box: box(800, 200, 90, 300) }] });
  await pull(q, [at(890, 500), at(700, 300)]);
  assert.deepEqual(ends(q, 'a'), box(800, 200, 90, 120));
});

test('what is resized is told with where it leaves each thing: several, and what is in a group', async () => {
  const p = mountPicture('E', { selected: ['title', 'photo'] });
  await pull(p, [at(1200, 500), at(1700, 500)]);
  const { value } = p.commits[0]!;
  assert.deepEqual([value.sx, value.sy, value.pivot, value.handle], [1.5, 1, at(200, 200), 'se']);
  assert.deepEqual(value.boxes, { title: box(200, 200, 600), photo: box(1100, 200, 600, 300) });
  cleanup();
  const q = mountPicture('C', { selected: ['page'] }, { things: NEST });
  await press(group(), 'ArrowRight', { shiftKey: true });
  assert.deepEqual(Object.keys(q.commits[0]!.value.boxes!).sort(), ['badge', 'card', 'dot', 'page', 'photo', 'ring', 'title']);
});

// ------------------------------------------------------------------------------------------------ taken hold of, at any size

const TURNS = [0, 20, 45, 90, 137, 200, 300, -35];
/** The place of a corner or a side of a box, so many pixels of the screen out of it, along its own axes. */
function spot(one: Box, handle: HandleAt | 'middle', out: Point = at(0, 0)): Point {
  const pull$ = { x: handle.endsWith('e') && handle !== 'middle' ? 1 : handle.endsWith('w') ? -1 : 0, y: handle.startsWith('s') ? 1 : handle.startsWith('n') ? -1 : 0 };
  const middle = at(one.x + one.w / 2, one.y + one.h / 2);
  const scale = drawnAt().scale;
  return round(middle, at(middle.x + pull$.x * (one.w / 2 + out.x / scale), middle.y + pull$.y * (one.h / 2 + out.y / scale)), one.turn ?? 0);
}

/** On the screen: 1 by 1, 6 by 300, 300 by 6, and 5000 px of a thing looked at eight times its size. */
const SHAPES: readonly [name: string, w: number, height: number, scale: number][] = [['1 × 1 px', 2, 2, 0.5], ['6 × 300 px', 12, 600, 0.5], ['300 × 6 px', 600, 12, 0.5], ['5000 × 5000 px', 625, 625, 8]];
for (const [name, w, height, scale] of SHAPES)
  test(`a box of ${name}, at any turn: its middle moves it, its corners resize it, by a mouse and by a finger`, async () => {
    for (const turn of TURNS)
      for (const finger of [false, true]) {
        const one = box(960 - w / 2, 540 - height / 2, w, height, turn);
        const corner = round(at(960, 540), at(960 + w / 2, 540 + height / 2), turn);
        const mounted = (looked: Point): Picture =>
          mountPicture('E', { selected: ['a'], turn: true }, { things: [{ id: 'a', box: one }], view: { zoom: scale / FITTED, x: looked.x / FRAME.width, y: looked.y / FRAME.height }, ...(finger ? { wrap: inTouch } : {}) });
        const what = `${turn}°, ${finger ? 'a finger' : 'a mouse'}`;
        const how = finger ? FINGER : {};
        let p = mounted(at(960, 540));
        await pull(p, [at(960, 540), at(1000, 560)], how);
        assert.deepEqual([p.commits.length, p.commits[0]?.label], [1, 'Move'], `${what}: the middle`);
        assert.deepEqual([p.commits[0]!.value.dx, p.commits[0]!.value.dy], [40, 20], what);
        cleanup();
        p = mounted(corner);
        // The squares of a small box stand a little out of it.
        const least = (finger ? 37 : 14) / 2;
        const stands = { x: Math.max(0, least - (w * scale) / 2), y: Math.max(0, least - (height * scale) / 2) };
        await pull(p, [spot(one, 'se', stands), spot(one, 'se', at(stands.x + 20, stands.y + 20))], how);
        assert.deepEqual([p.commits.length, p.commits[0]?.label], [1, 'Resize'], `${what}: its corner`);
        assert.ok(p.commits[0]!.value.sx > 1 && p.commits[0]!.value.sy > 1);
        cleanup();
      }
  });

test('a long thin box can be taken anywhere along it but at its ends; one that has the room has its sides', async () => {
  const thin = box(960, 240, 12, 600);
  for (const y of [260, 300, 400, 540, 700, 800, 820]) {
    const p = mountPicture('E', { selected: ['a'], turn: true }, { things: [{ id: 'a', box: thin }] });
    await pull(p, [at(966, y), at(1006, y)]);
    assert.equal(p.commits[0]?.label, 'Move', `at ${y}`);
    cleanup();
  }
  const wide = box(960, 240, 48, 600);
  for (const [x, label] of [[960, 'Resize'], [984, 'Move'], [1008, 'Resize']] as const) {
    const p = mountPicture('E', { selected: ['a'] }, { things: [{ id: 'a', box: wide }] });
    await pull(p, [at(x, 540), at(x + 40, 540)]);
    assert.equal(p.commits[0]?.label, label, `at ${x}`);
    cleanup();
  }
});

test('the cursor over a handle and a zone is the turn\'s own, on the whole page while it is dragged', async () => {
  const p = mountPicture('E', { ...PHOTO, turn: true });
  const over = async (one: Point): Promise<string | null> => (await rest(onPage(one)), cursor());
  assert.deepEqual([await over(at(1200, 500)), await over(at(1200, 200)), await over(at(1200, 350)), await over(at(1000, 200)), await over(at(1000, 350))], ['resize-nwse', 'resize-nesw', 'resize-ew', 'resize-ns', 'arrow']);
  assert.deepEqual([await over(at(1221, 179)), await over(at(1221, 521)), await over(at(779, 521)), await over(at(779, 179))], ['turn-ne', 'turn-se', 'turn-sw', 'turn-nw']);
  assert.ok(group().querySelector('[data-over]') === null, 'over a zone no handle is marked');
  await rest(onPage(at(1200, 500)));
  assert.equal(group().querySelector('[data-over]')?.getAttribute('data-handle'), 'se');
  act(() => p.probe.set({ ...p.probe.value(), photo: box(800, 200, 400, 300, 45) }));
  await frame();
  const turned = box(800, 200, 400, 300, 45);
  assert.deepEqual([await over(spot(turned, 'se')), await over(spot(turned, 'e')), await over(spot(turned, 'ne', at(10.6, 10.6)))], ['resize-ns', 'resize-nwse', 'turn-e']);
  // Dragged, it is the page's, and turns as the box does.
  await down(onPage(spot(turned, 'ne', at(10.6, 10.6))));
  assert.equal(root.getAttribute('data-pu-gesture'), null, 'not before it is dragged');
  const middle = at(1000, 350);
  await move(onPage(round(middle, spot(turned, 'ne', at(10.6, 10.6)), 46)));
  assert.equal(root.getAttribute('data-pu-gesture'), 'turn-se');
  await esc();
  assert.equal(root.getAttribute('data-pu-gesture'), null);
  await up(onPage(middle));
  // What is moved keeps the arrow: no hand.
  await down(onPage(middle));
  await move(onPage(at(1040, 350)));
  assert.deepEqual([root.getAttribute('data-pu-gesture'), group().getAttribute('data-gesture')], ['carry', 'move']);
  await up(onPage(at(1040, 350)));
  assert.deepEqual([root.getAttribute('data-pu-gesture'), group().getAttribute('data-gesture')], [null, null]);
});

test('a handle fills as it is pressed, until it is pulled', async () => {
  const p = mountPicture('E', PHOTO);
  const from = onPage(at(1200, 500));
  const pressed = (): string | undefined => group().querySelector('[data-pressed]')?.getAttribute('data-handle') ?? undefined;
  await down(from);
  assert.equal(pressed(), 'se');
  await move(at(from.x + 20, from.y));
  assert.equal(pressed(), undefined);
  await up(at(from.x + 20, from.y));
  await down(at(from.x + 20, from.y));
  await up(at(from.x + 20, from.y));
  assert.equal(pressed(), undefined, 'and as it is let go of');
  // The badge lies under it: a mouse is on what it sees.
  assert.deepEqual([p.selected(), p.chosen.length], [['photo'], 0]);
});

test('under a finger: the corners by a target of 44 px that leaves the thing its middle, and what lies under one is a tap away', async () => {
  const p = mountPicture('E', TITLE, { wrap: inTouch });
  assert.deepEqual(handlesSeen(), ['ne', 'se', 'sw', 'nw']);
  // 30 px out of the corner of a box 50 px high: a mouse would be on the ground.
  await pull(p, [at(640, 330), at(700, 360)], FINGER);
  assert.deepEqual([p.commits[0]?.label, ends(p)], ['Resize', box(200, 200, 460, 130)]);
  cleanup();
  const q = mountPicture('E', TITLE, { wrap: inTouch, things: [...BOXES, { id: 'near', box: box(610, 310, 60, 60) }] });
  await click(onPage(at(630, 330)), FINGER);
  assert.deepEqual(q.selected(), ['near']);
});

test('under a finger what is chosen goes from anywhere in its box, whatever lies over it there; a tap chooses that', async () => {
  const p = mountPicture('E', PHOTO, { wrap: inTouch });
  await pull(p, [at(1120, 420), at(1170, 440)], FINGER);
  assert.deepEqual([p.chosen.length, p.commits.map(({ label }) => label), p.boxOf('photo'), p.boxOf('badge')], [0, ['Move'], box(850, 220, 400, 300), box(1100, 400, 200, 200)]);
  // Beside the box, what is not chosen stays where it is.
  await pull(p, [at(1180, 580), at(1230, 600)], FINGER);
  assert.deepEqual([p.chosen.length, p.commits.length], [0, 1]);
  await click(onPage(at(1130, 420)), FINGER);
  assert.deepEqual(p.selected(), ['badge']);
});

// ------------------------------------------------------------------------------------------------ turned

const MIDDLE = at(1000, 350);
const ZONE = at(1221, 521);
test('turned round its middle: whole degrees, tenths with ⌥, steps of fifteen with ⇧, as often round as the hand goes', async () => {
  const p = mountPicture('E', { ...PHOTO, turn: true });
  const to = async (degrees: number, more: object = {}): Promise<number> => (await move(onPage(round(MIDDLE, ZONE, degrees)), more), p.probe.value().photo!.turn ?? 0);
  await down(onPage(ZONE));
  assert.equal(await to(-8), -8);
  assert.equal(readout(), '−8°');
  assert.equal(await to(-8.34, { altKey: true }), -8.3);
  assert.equal(readout(), '−8.3°');
  assert.equal(await to(38, { shiftKey: true }), 45);
  for (const degrees of [120, 240, 350]) await to(degrees);
  assert.equal(await to(370), 370, 'and past a whole turn');
  await up(onPage(round(MIDDLE, ZONE, 370)));
  const { value, from, label } = p.commits[0]!;
  assert.deepEqual([p.commits.length, value.turn, value.pivot, value.boxes!.photo, from.boxes!.photo, label], [1, 370, MIDDLE, box(800, 200, 400, 300, 370), box(800, 200, 400, 300), 'Turn']);
  await wait(60);
  assert.equal(said(), 'Turned to 370 degrees');
});

test('outside a corner, where it turns: a click takes the thing that lies there, and changes nothing on the ground; a drag turns', async () => {
  const p = mountPicture('E', { ...PHOTO, turn: true });
  await click(onPage(at(1221, 179)));
  assert.deepEqual([p.selected(), p.chosen.length], [['photo'], 0]);
  // The badge lies under this one.
  await pull(p, [ZONE, round(MIDDLE, ZONE, 30)]);
  assert.deepEqual([p.selected(), p.commits[0]!.value.turn], [['photo'], 30]);
  act(() => p.probe.set({ ...p.probe.value(), photo: box(800, 200, 400, 300) }));
  await click(onPage(ZONE));
  assert.deepEqual([p.selected(), p.commits.length], [['badge'], 1]);
});

test('turned about a point the application names, by steps of its own', async () => {
  const p = mountPicture('E', { ...PHOTO, turn: { step: 45, pivot: at(800, 200) } });
  await pull(p, [ZONE, round(at(800, 200), ZONE, 60), round(at(800, 200), ZONE, 100)], { shiftKey: true });
  assert.deepEqual([p.commits[0]!.value.pivot, ends(p, 'photo')], [at(800, 200), box(450, 250, 400, 300, 90)]);
  await press(group(), 'ArrowDown', { altKey: true, metaKey: true, shiftKey: true });
  assert.equal(p.commits[1]!.value.turn, -45);
});

test('several turn as one, from upright; the box goes round with the hand and stands upright again after it', async () => {
  const p = mountPicture('E', { selected: ['title', 'photo'], turn: true });
  const middle = at(700, 350);
  await pull(p, [at(1221, 521), round(middle, at(1221, 521), 15), round(middle, at(1221, 521), 30)], { release: false });
  assert.equal(boxSeen()!.turn, 30);
  assert.equal(readout(), '30°');
  await up(onPage(round(middle, at(1221, 521), 30)));
  assert.equal(boxSeen()!.turn, undefined);
  assert.deepEqual([p.commits[0]!.value.boxes!.title!.turn, p.commits[0]!.value.boxes!.photo!.turn], [30, 30]);
});

test('a group whose box is only what is round its things turns as one too; one with a turn of its own is drawn as it is given', async () => {
  const things: BoxThing[] = [{ id: 'one', box: box(200, 200), parent: 'pair' }, { id: 'other', box: box(500, 200), parent: 'pair' }];
  const [middle, zone] = [at(450, 250), at(721, 321)];
  for (const consumer of ['E', 'C'] as const) {
    const p = mountPicture(consumer, { selected: ['pair'], turn: true }, { things });
    const { x, y, w, h: height } = boxSeen()!;
    for (const degrees of [15, 30]) {
      await (degrees === 15 ? pull(p, [zone, round(middle, zone, degrees)], { release: false }) : move(onPage(round(middle, zone, degrees))));
      assert.deepEqual([boxSeen(), readout()], [{ x, y, w, h: height, turn: degrees }, `${degrees}°`], consumer);
    }
    await up(onPage(round(middle, zone, 30)));
    assert.deepEqual([boxSeen()!.turn, p.commits.map((c) => c.value.turn)], [undefined, [30]], consumer);
    cleanup();
  }
  // Its own turn, and an application that keeps it to 40°.
  const p = mountPicture('T', { selected: ['page'], turn: true }, { things: NEST });
  p.probe.shape = (boxes) => Object.fromEntries(Object.entries(boxes).map(([id, one]) => [id, id === 'page' ? { ...one, turn: Math.min(40, one.turn!) } : one]));
  for (const repeat of [false, true, true]) await act(async () => key(group(), 'keydown', 'ArrowUp', { altKey: true, metaKey: true, shiftKey: true, repeat }));
  assert.deepEqual([boxSeen()!.turn, readout()], [40, '40°']);
});

test('without `turn` nothing turns it: no zones, no knob, no keys', async () => {
  const p = mountPicture('E', PHOTO);
  await rest(onPage(ZONE));
  assert.equal(cursor(), 'arrow');
  await press(group(), 'ArrowUp', { altKey: true, metaKey: true });
  await pull(p, [at(1221, 179), round(MIDDLE, at(1221, 179), 30)]);
  assert.equal(p.commits.length, 0);
});

test('under a finger a knob on a stalk turns it, and is a slider of its own for the keys', async () => {
  const p = mountPicture('E', { ...PHOTO, turn: true }, { wrap: inTouch });
  const knob = group().querySelector<HTMLElement>('[role="slider"]')!;
  assert.deepEqual(['aria-label', 'aria-valuenow', 'aria-valuemin', 'aria-valuemax', 'aria-valuetext'].map((name) => knob.getAttribute(name)), ['Turn', '0', '-180', '180', '0°']);
  // 24 px above the top's middle.
  const on = at(1000, 200 - 48);
  await pull(p, [on, round(MIDDLE, on, 20), round(MIDDLE, on, 40)], FINGER);
  assert.deepEqual([p.commits[0]?.label, p.commits[0]?.value.turn], ['Turn', 40]);
  assert.equal(knob.getAttribute('aria-valuetext'), '40°');
  for (const [name, turn] of [['ArrowUp', 41], ['ArrowRight', 42], ['ArrowDown', 41], ['ArrowLeft', 40]] as const) {
    await press(knob, name);
    assert.equal(ends(p, 'photo').turn, turn, name);
  }
  await wait(60);
  assert.equal(said(), 'Turned to 40 degrees', 'what the finger did');
  // A slider with the keyboard says its own number: it is not said twice.
  await act(async () => knob.focus());
  await press(knob, 'ArrowUp', { shiftKey: true });
  assert.equal(ends(p, 'photo').turn, 55);
  await wait(60);
  assert.equal(said(), 'Turned to 40 degrees');
  assert.equal(p.inputs.every((one) => one.dx === 0), true, 'the box does not move by them');
  // Where a finger finds no zone, none is.
  await pull(p, [spot(p.probe.value().photo!, 'se', at(30, 30)), at(1600, 700)], FINGER);
  assert.equal(p.commits.length, 6);
});

// ------------------------------------------------------------------------------------------------ what is held changes or goes

type Leaves = { what: string; begin?: (p: Picture) => Promise<void>; happens(p: Picture): void | Promise<void>; back: Readonly<Record<string, Box>> };
const PAIR = { title: box(200, 200, 400), photo: box(800, 200, 400, 300) };
const LEAVES: readonly Leaves[] = [
  { what: 'one of them is deleted', happens: (p) => p.change('photo', null), back: { title: PAIR.title } },
  { what: 'one of them is locked', happens: (p) => p.change('photo', { locked: true }), back: PAIR },
  { what: 'one of them is hidden', happens: (p) => p.change('photo', { hidden: true }), back: PAIR },
  { what: 'somebody else moves one of them', happens: (p) => act(() => p.probe.set({ ...p.probe.value(), photo: box(40, 700, 400, 300) })), back: { title: PAIR.title } },
  { what: 'the application chooses something else', happens: (p) => p.select(['dot']), back: PAIR },
  { what: 'nothing is chosen any more', happens: (p) => p.select([]), back: PAIR },
];
for (const by of ['a mouse', 'the keys'] as const)
  for (const { what, happens, back } of LEAVES)
    for (const consumer of ['E', 'C'] as const)
      test(`in the middle of a move by ${by}, ${what} (${consumer}): it ends there, once, as a cancel, and says nothing`, async () => {
        const p = mountPicture(consumer, { selected: ['title', 'photo'] });
        if (by === 'a mouse') await pull(p, [at(300, 220), at(340, 220), at(380, 220)], { release: false });
        else for (const repeat of [false, true]) await act(async () => key(group(), 'keydown', 'ArrowRight', { repeat }));
        assert.equal(p.cancels.length, 0);
        await happens(p);
        assert.equal(p.cancels.length, 1);
        assert.deepEqual(p.cancels[0]![1].boxes, back, 'what is still its own to give is given back');
        assert.deepEqual(p.cancels[0]![1].ids, Object.keys(back));
        if (by === 'a mouse') {
          await move(onPage(at(500, 220)));
          await up(onPage(at(500, 220)));
        } else {
          await act(async () => key(group(), 'keydown', 'ArrowRight', { repeat: true }));
          await act(async () => key(group(), 'keyup', 'ArrowRight'));
        }
        await wait(60);
        assert.deepEqual([p.commits.length, p.cancels.length, said(), root.getAttribute('data-pu-gesture')], [0, 1, '', null]);
      });

test('the hit test is asked what is there once a press, and nothing while the hand moves', async () => {
  const asked: string[] = [];
  const counting = (things: readonly BoxThing[]): HitTest => {
    const real = createBoxHitTest(things);
    return Object.fromEntries(Object.entries(real).map(([name, answer]) => [name, (...given: unknown[]) => (asked.push(name), (answer as (...all: unknown[]) => unknown)(...given))])) as unknown as HitTest;
  };
  const p = mountPicture('C', {}, { hit: counting });
  asked.length = 0;
  await down(onPage(at(300, 220)));
  assert.deepEqual([p.selected(), asked.filter((name) => ['at', 'under', 'within'].includes(name))], [['title'], ['at']]);
  await move(onPage(at(310, 220)));
  asked.length = 0;
  for (let i = 0; i < 30; i += 1) await move(onPage(at(312 + 2 * i, 220)));
  assert.deepEqual([asked, p.inputs.length], [[], 31]);
  await up(onPage(at(370, 220)));
  assert.deepEqual([p.commits.length, asked.includes('at')], [1, false]);
});

test('a thing that goes with the very release is not committed: the hit test is asked as the gesture ends', async () => {
  const gone = new Set<string>();
  // Answers from the application's own model, which changes before React has drawn it.
  const hit = (now: readonly BoxThing[]): HitTest => {
    const boxes = createBoxHitTest(now);
    return { ...boxes, boxOf: (id) => (gone.has(id) ? null : boxes.boxOf(id)) };
  };
  const p = mountPicture('E', { selected: ['title', 'photo'] }, { hit });
  await pull(p, [at(300, 220), at(340, 220)], { release: false });
  gone.add('photo');
  await up(onPage(at(340, 220)));
  assert.deepEqual([p.commits.length, p.cancels.map(([, back]) => Object.keys(back.boxes!))], [0, [['title']]]);
});

test('a thing gone from inside a group that is moved ends it too, and the group is not given back over it', async () => {
  const p = mountPicture('E', { selected: ['card'] }, { things: NEST, entered: 'page' });
  await press(group(), 'ArrowRight', {}, false);
  p.change('ring', null);
  assert.equal(p.cancels.length, 1);
  assert.deepEqual(Object.keys(p.cancels[0]![1].boxes!).sort(), ['badge', 'card', 'dot', 'photo']);
});

test('one that was hidden when it was taken hold of is no reason to end', async () => {
  const p = mountPicture('E', { selected: ['title'] }, { things: BOXES.map((one) => (one.id === 'title' ? { ...one, hidden: true } : one)) });
  await press(group(), 'ArrowRight');
  assert.deepEqual([p.commits.length, p.cancels.length], [1, 0]);
});

/** A group that is not locked and has no box of its own; one of its two things is locked. */
const HALF_LOCKED: readonly BoxThing[] = [
  { id: 'free', box: box(200, 200), parent: 'pair' },
  { id: 'fixed', box: box(500, 200), parent: 'pair', locked: true },
];
test('what is locked in a group that is not goes with it, by the hand and by the keys; what is locked in the hand ends that', async () => {
  for (const consumer of ['E', 'C'] as const) {
    const p = mountPicture(consumer, { selected: ['pair'], turn: true }, { things: HALF_LOCKED });
    await pull(p, [at(300, 250), at(320, 250), at(340, 260)]);
    assert.deepEqual(p.commits.at(-1)?.value.boxes, { pair: box(240, 210, 500), free: box(240, 210), fixed: box(540, 210) }, consumer);
    await pull(p, [at(740, 310), at(760, 310), at(790, 310)]);
    assert.deepEqual(p.commits.at(-1)?.value.boxes?.fixed, box(570, 210, 220), consumer);
    await press(group(), 'ArrowRight');
    await press(group(), 'ArrowUp', { altKey: true, metaKey: true });
    assert.deepEqual([p.commits.map((c) => c.label), p.cancels.length], [['Move', 'Resize', 'Move', 'Turn'], 0], consumer);
    await press(group(), 'ArrowRight', {}, false);
    p.change('free', { locked: true });
    assert.deepEqual([p.commits.length, p.cancels.length], [4, 1], consumer);
    cleanup();
  }
});

test('a second finger gives the thing back and takes the picture with it, with no jump, and the first moves nothing after it', async () => {
  const p = mountPicture('E', TITLE);
  const [a, b] = [onPage(at(300, 240)), onPage(at(1000, 800))];
  await down(a, FINGER);
  await move(at(a.x + 30, a.y), FINGER);
  assert.equal(p.probe.value().title!.x, 260);
  const before = drawnAt();
  await down(b, { ...FINGER, pointerId: 8 });
  assert.deepEqual([p.cancels.length, p.probe.value().title!.x], [1, 200]);
  await frame();
  assert.deepEqual(drawnAt(), before, 'nothing jumps as it lands');
  await act(async () => {
    pointer(areaOf(), 'pointermove', a.x + 60, { y: a.y + 40, ...FINGER });
    pointer(areaOf(), 'pointermove', b.x + 30, { y: b.y + 40, ...FINGER, pointerId: 8 });
  });
  await frame();
  assert.notDeepEqual(drawnAt(), before, 'two fingers are the view\'s');
  await up(at(b.x + 30, b.y + 40), { ...FINGER, pointerId: 8 });
  await move(at(a.x + 100, a.y + 40), FINGER);
  await up(at(a.x + 100, a.y + 40), FINGER);
  assert.deepEqual([p.commits.length, p.cancels.length, p.probe.value().title!.x], [0, 1, 200]);
});

test('mounted twice, as React\'s strict mode does, a press is heard once', async () => {
  const p = mountPicture('C', { ...TITLE, turn: true }, { wrap: (node) => h(StrictMode, null, node) });
  await pull(p, [at(300, 220), at(340, 220), at(380, 240)]);
  assert.deepEqual([p.inputs.length, p.commits.length, p.chosen.length], [2, 1, 0]);
  await press(group(), 'ArrowUp', { altKey: true, metaKey: true });
  assert.deepEqual([p.commits.length, ends(p).turn], [2, 1]);
  await click(onPage(at(1000, 350)));
  assert.equal(p.chosen.length, 1);
});

test('a box that is taken away with a gesture in hand gives it back, and leaves nothing listening', async () => {
  const listeners = attachedListeners();
  for (const by of ['a mouse', 'the keys'] as const) {
    const p = mountPicture('E', TITLE);
    if (by === 'a mouse') await pull(p, [at(300, 220), at(340, 220)], { release: false });
    else await press(group(), 'ArrowRight', {}, false);
    cleanup();
    assert.deepEqual([p.commits.length, p.cancels.length], [0, 1], by);
  }
  assert.deepEqual(Object.values(listeners.byType()).reduce((a, b) => a + b, 0), 0, JSON.stringify(listeners.byType()));
  listeners.stop();
});

test('a box that is gone from a view that stays hears no press and shows nothing', async () => {
  let leave = (): void => {};
  function Gate({ children }: { children?: ReactNode }): ReactNode {
    const [gone, setGone] = useState(false);
    leave = () => act(() => setGone(true));
    return gone ? null : children;
  }
  const p = mountPicture('C', { ...TITLE, turn: true }, { round: (node) => h(Gate, null, node) });
  leave();
  await click(onPage(at(1000, 350)));
  await pull(p, [at(300, 220), at(340, 220)]);
  const from = drawnAt();
  await press(areaOf(), '@', { shiftKey: true, code: 'Digit2' });
  await wait(300);
  assert.deepEqual([p.chosen.length, p.inputs.length, p.commits.length], [0, 0, 0]);
  assert.deepEqual(drawnAt(), from, 'nor is it what the view zooms to');
});

// ------------------------------------------------------------------------------------------------ what it costs

test('while a hand moves React draws nothing here and nothing is measured: thirty moves are two drawings at most', async () => {
  for (const [what, from, more] of [['moved', at(300, 220), {}], ['resized', at(600, 300), {}], ['turned', at(621, 179), { turn: true }]] as const) {
    let drawn = 0;
    // `readout` is called at every painting, `handles` only as React draws the part.
    const p = mountPicture('C', { ...TITLE, ...more, handles: () => ((drawn += 1), ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw']) });
    const on = onPage(from);
    await down(on);
    await move(at(on.x + 4, on.y + 1));
    const [before, page, asked] = [drawn, p.drawn.page, laid.asked];
    for (let i = 1; i <= 30; i += 1) await move(at(on.x + 4 + i, on.y + i));
    assert.deepEqual([drawn - before, p.drawn.page - page, laid.asked - asked], [0, 0, 0], what);
    await up(at(on.x + 34, on.y + 30));
    // A turn is told by whole degrees, so not at every one of them.
    assert.ok(p.inputs.length >= (what === 'turned' ? 8 : 30) && p.commits.length === 1, `${what}: ${p.inputs.length} inputs`);
    assert.ok(drawn - before <= 2, `${what}: ${drawn - before} drawings with the commit`);
    cleanup();
  }
});

test('a move of several writes no line again: they go along with the box', async () => {
  const p = mountPicture('E', { selected: ['title', 'photo', 'dot'] });
  await pull(p, [at(300, 220), at(320, 220)], { release: false });
  const path = group().querySelector('path')!;
  let written = 0;
  const set = path.setAttribute.bind(path);
  path.setAttribute = (name: string, value: string) => ((written += 1), set(name, value));
  const line = path.getAttribute('d');
  for (const x of [340, 360, 380]) await move(onPage(at(x, 240)));
  assert.deepEqual([written, path.getAttribute('d') === line], [0, true]);
  await up(onPage(at(380, 240)));
});

// ------------------------------------------------------------------------------------------------ where snapping comes in

test('a snapper round it is asked at every step, answers before the application hears, and is told when it is over', async () => {
  const asked: { box: Box; moving: readonly string[]; edges: SnapEdges; free: boolean }[] = [];
  let cleared = 0;
  const snapper: Snapper = {
    snap(one, moving, edges, free) {
      asked.push({ box: one, moving, edges, free });
      // To a line at 300, by the left edge or the right.
      if (free) return one;
      if (edges.x.includes('start') && Math.abs(one.x - 300) < 10) return { ...one, x: 300 };
      if (edges.x.includes('end') && Math.abs(one.x + one.w - 700) < 10) return edges.x.length === 1 ? { ...one, w: 700 - one.x } : { ...one, x: 700 - one.w };
      return one;
    },
    clear: () => void (cleared += 1),
  };
  const p = mountPicture('E', TITLE, { round: (node) => h(SnapContext.Provider, { value: snapper }, node) });
  await pull(p, [at(300, 220), at(360, 220), at(394, 220)]);
  assert.deepEqual([ends(p), cleared], [box(300, 200, 400), 1]);
  assert.deepEqual(asked.at(-1), { box: box(294, 200, 400), moving: ['title'], edges: { x: ['start', 'middle', 'end'], y: ['start', 'middle', 'end'] }, free: false });
  assert.ok(asked.every((one) => one.moving === asked[0]!.moving), 'the same array through the gesture');
  // Resized, only the side that is pulled.
  await pull(p, [at(700, 250), at(650, 250), at(696, 250)]);
  assert.deepEqual(asked.at(-1)!.edges, { x: ['end'], y: [] });
  assert.equal(ends(p).w, 400);
  // ⌃ in the middle frees it. The arrows are never lined up.
  const n = asked.length;
  await down(onPage(at(400, 220)));
  await move(onPage(at(380, 220)));
  await move(onPage(at(395, 220)), { ctrlKey: true });
  assert.deepEqual([asked.at(-1)!.free, p.probe.value().title!.x], [true, 295]);
  await esc();
  assert.equal(cleared, 3);
  const m = asked.length;
  assert.ok(m > n);
  await press(group(), 'ArrowRight');
  assert.equal(asked.length, m);
});

// ------------------------------------------------------------------------------------------------ what is said

test('said once, after the end: where it is, its size, its turn; nothing for what is taken back', async () => {
  const p = mountPicture('E', { ...TITLE, turn: true });
  await pull(p, [at(300, 220), at(400, 220)], { release: false });
  await esc();
  await up(onPage(at(400, 220)));
  await wait(60);
  assert.equal(said(), '');
  await pull(p, [at(300, 220), at(140, 172)]);
  await wait(60);
  assert.equal(said(), 'Title, 40, 152');
  act(() => p.probe.set({ ...p.probe.value(), title: box(60, 152, 400) }));
  await wait(60);
  assert.equal(said(), 'Title, 40, 152', 'what the application does by itself is its own to say');
  act(() => p.probe.set({ ...p.probe.value(), title: box(40, 152, 400) }));
  await pull(p, [at(440, 252), at(581, 558)]);
  await wait(60);
  assert.equal(said(), '541 by 406');
  await press(group(), 'ArrowDown', { altKey: true, metaKey: true });
  await wait(60);
  assert.equal(said(), 'Turned to −1 degree');
  // An application that takes its time is said as it answers; a step of the keys too.
  cleanup();
  dom.document.querySelector('[data-pop-ui-announcer]')?.remove();
  const q = mountPicture('CL', TITLE);
  await press(group(), 'ArrowUp', { shiftKey: true });
  await wait(60);
  assert.equal(said(), '');
  await act(async () => q.probe.tick());
  await act(async () => q.probe.tick());
  await wait(60);
  assert.equal(said(), 'Title, 200, 190');
});

test('an application that draws its inputs late is said when it has come to the end, and nothing of its way there; one with a limit where it stands', async () => {
  const p = mountPicture('L', TITLE);
  for (const x of [300, 340, 380, 420]) await (x === 300 ? down(onPage(at(x, 220))) : move(onPage(at(x, 220))));
  await act(async () => p.probe.tick());
  await act(async () => p.probe.tick());
  await move(onPage(at(440, 220)));
  await move(onPage(at(460, 220)));
  await up(onPage(at(460, 220)));
  const heard: string[] = [];
  for (let i = 0; i < 4; i += 1) {
    await act(async () => p.probe.tick());
    await wait(60);
    heard.push(`${p.boxOf('title').x} ${said()}`);
  }
  assert.deepEqual(heard.at(-1), '360 Title, 360, 200');
  assert.ok(heard.every((one) => one.startsWith('360') || one.endsWith(' ')), heard.join(' | '));
  // Kept to a limit it was on its way past: that is where it stands.
  cleanup();
  dom.document.querySelector('[data-pop-ui-announcer]')?.remove();
  const q = mountPicture('T', TITLE);
  q.probe.shape = (boxes) => ({ ...boxes, title: { ...boxes.title!, x: Math.min(boxes.title!.x, 240) } });
  await pull(q, [at(300, 220), at(320, 220), at(340, 220), at(380, 220)]);
  await wait(60);
  assert.equal(said(), 'Title, 240, 200');
});
