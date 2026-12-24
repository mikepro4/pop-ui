// The transitions over a film's strip: each chip as wide as its frames and its end on the cut, plain cuts and those with
// no room for a chip, an edge and a cut taken by a hand and by the keys, in whole frames and never past their room, what
// is told of each gesture and what is said of it, the beat, and what a finger does otherwise.
import { contextMenu, dom, frame, key, pointer } from './dom.test-helper.ts';
import { cleanup, mount, rightClick } from './render.test-helper.ts';
import { typeInto } from './consumers.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, Fragment, StrictMode } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { Minimap } from './minimap.ts';
import type { Scene } from './scene-places.ts';
import { withTimers } from './scenes.test-helper.ts';
import { ScenesView } from './scenes-view.ts';
import { joinHands } from './transition-hands.ts';
import { TransitionLane } from './transition-lane.ts';
import { filmOf, FPS, joinOf, JOINS, KINDS, NARROW, openLane, PX, THREE, written, type LaneApp, type LaneOptions } from './transitions.test-helper.ts';

afterEach(cleanup);

const attr = (el: Element, name: string): string | null => el.getAttribute(name);
/** How long the tiles say their scenes are. */
const lengths = (app: ReturnType<typeof openLane>, ...ids: string[]): (string | null | undefined)[] => ids.map((id) => app.tile(id).querySelector('.pu-scenes__length')?.textContent);
const escape = (): Promise<void> => act(async () => void dom.document.body.dispatchEvent(new dom.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })));

test('a chip is as wide as its frames, its end on the cut; a plain cut has a small one in its middle, a narrow scene none', () => {
  const app = openLane({ scenes: NARROW, joins: [joinOf('a', 12), joinOf('b', 2)] });
  assert.deepEqual(['a', 'b', 'c'].map((scene) => app.at(scene)), [{ x: 204, width: 48 }, { x: 444, width: 0 }, { x: 476, width: 0 }]);
  assert.deepEqual(['a', 'b', 'c'].map((scene) => [app.chip(scene).hasAttribute('data-plain'), app.chip(scene).hasAttribute('data-seam')]), [[false, false], [false, true], [true, true]]);
  // 48 px are room for one: twelve frames.
  app.change({ scenes: filmOf(48, 60, 12, 64), joins: [joinOf('c', 6)] });
  assert.deepEqual(['b', 'c'].map((scene) => [app.at(scene).width, app.chip(scene).hasAttribute('data-seam')]), [[0, false], [24, false]]);
  app.change({ scenes: THREE, joins: [joinOf('b', 1)] });
  assert.deepEqual(['a', 'b'].map((scene) => [app.at(scene).width, app.chip(scene).hasAttribute('data-plain'), app.chip(scene).hasAttribute('data-seam')]), [[0, true, false], [4, false, false]]);
});

test('a grid of one row, each cut a cell with its kind, its scenes and its length; one stop for Tab; its edge a slider', () => {
  const app = openLane();
  const grid = app.m.find('.pu-transitions')!;
  assert.deepEqual([attr(grid, 'role'), attr(grid, 'aria-label'), attr(grid, 'aria-colcount')], ['grid', 'Transitions', '2']);
  assert.deepEqual([...grid.querySelectorAll('[role="row"] > [role="gridcell"]')].map((el) => attr(el, 'data-pu-join')), ['a', 'b']);
  const [a, b] = [app.chip('a'), app.chip('b')];
  assert.equal(attr(a, 'aria-label'), 'Dissolve from scene 1 to scene 2, 12 frames');
  assert.equal(attr(b, 'aria-label'), 'Cut from scene 2 to scene 3');
  assert.deepEqual([a, b].map((el) => [attr(el, 'aria-roledescription'), attr(el, 'aria-haspopup'), attr(el, 'aria-colindex'), attr(el, 'tabindex'), attr(el, 'aria-selected')]), [['transition', 'dialog', '1', '0', 'false'], ['transition', 'dialog', '2', '-1', 'false']]);
  const edge = app.edge('a');
  assert.deepEqual(['role', 'aria-label', 'aria-valuemin', 'aria-valuemax', 'aria-valuenow', 'aria-valuetext'].map((name) => attr(edge, name)), ['slider', 'Lengthen the transition', '0', '24', '12', '12 frames']);
  app.change({ chosen: 'b' });
  assert.deepEqual([a, b].map((el) => [attr(el, 'tabindex'), attr(el, 'aria-selected')]), [['-1', 'false'], ['0', 'true']]);
});

test('the edge dragged: a frame every 4 px, told as it goes, the frames both scenes are seen hatched, one commit', async () => {
  const app = openLane();
  const edge = app.edge('a');
  await app.down(edge, 150);
  assert.deepEqual(app.news(), ['chosen a']);
  await app.move(146);
  assert.deepEqual([app.tag(), app.at('a').width, attr(app.chip('a'), 'data-dragging')], ['13 frames', 52, 'edge']);
  const band = app.m.find<HTMLElement>('.pu-transitions__band')!;
  assert.deepEqual([band.hidden, band.style.left, band.style.width], [false, '152px', '52px']);
  assert.equal(attr(edge, 'aria-valuenow'), '13');
  await app.move(145, 138);
  await app.up(138);
  const [g] = /drag:\d+/.exec(app.told.at(-1)!)!;
  assert.deepEqual(app.news(), [`input a dissolve 13 in-out [${g}]`, `input a dissolve 15 in-out [${g}]`, `Lengthen the transition: a dissolve 15 in-out [${g}]`]);
  assert.deepEqual([app.tag(), app.at('a').width, band.hidden, attr(app.chip('a'), 'data-dragging')], [null, 60, true, null]);
  assert.equal(app.said(), 'Lengthen the transition, 15 frames, the film 7.04 seconds');
  assert.equal(attr(app.chip('a'), 'aria-label'), 'Dissolve from scene 1 to scene 2, 15 frames');
});

test('drawn far to the left it stops at half the shorter scene and says so; the film is then a second shorter', async () => {
  const app = openLane({ joins: [], scenes: filmOf(48, 60, 76) });
  assert.equal(attr(app.edge('a'), 'aria-valuemax'), '24', 'half of 48 frames');
  await app.down(app.edge('a'), 190);
  await app.move(180, 20);
  assert.equal(app.tag(), 'At most 24 frames');
  assert.equal(app.said(), 'At most 24 frames');
  await app.move(17);
  await app.up(17);
  assert.equal(written(app.joins()), 'a dissolve 24 in-out');
  assert.equal(app.news().filter((line) => line.startsWith('input')).length, 2, 'nothing more is told where it stops');
  // 184 frames are 7.67 s; a second of them is seen twice.
  assert.equal(app.said(), 'Lengthen the transition, 24 frames, the film 6.67 seconds');
});

test('drawn past the cut it is a plain cut, said so over it; the kind and the easing it had are kept', async () => {
  const app = openLane({ joins: [joinOf('a', 12, { kind: 'wipe', ease: 'out' })] });
  await app.down(app.edge('a'), 150);
  await app.move(160, 230);
  assert.deepEqual([app.tag(), app.chip('a').hasAttribute('data-plain')], ['Cut', true]);
  await app.up(230);
  assert.match(app.told.at(-1)!, /^Cut, no transition: a wipe 0 out \[drag:/);
  assert.equal(app.said(), 'Cut, no transition, the film 7.67 seconds');
});

test('the cut dragged three frames on: an eighth of a second to the one scene, off the other; nothing after them moves', async () => {
  const app = openLane();
  const after = app.tile('c').style.left;
  await app.down(app.chip('a'), 190);
  await app.move(194);
  assert.deepEqual([app.at('a').x, app.tag(), attr(app.chip('a'), 'data-dragging')], [208, '+1 f · 2.04 s | 2.46 s', 'cut']);
  await app.move(202);
  assert.deepEqual([app.at('a').x, app.at('b').x, app.tile('c').style.left], [216, 444, after]);
  assert.deepEqual(lengths(app, 'a', 'b'), ['2.13 s', '2.38 s']);
  await app.up(202);
  const [g] = /drag:\d+/.exec(app.told.at(-1)!)!;
  assert.deepEqual(app.news(), ['chosen a', `cut input a 2.0417 b 2.4583 [${g}]`, `cut input a 2.125 b 2.375 [${g}]`, `Move the cut: a 2.125 b 2.375 from a 2 b 2.5 [${g}]`]);
  const [a, b] = app.film();
  assert.deepEqual([a!.seconds, b!.seconds, a!.seconds + b!.seconds], [2.125, 2.375, 4.5]);
  assert.equal(app.said(), 'Move the cut, scene 1 2.13 seconds, scene 2 2.38 seconds');
  assert.deepEqual([app.tag(), app.at('a').x], [null, 216]);
});

test('a cut stops where a scene beside it would be shorter than its transitions let it, and the tag says which', async () => {
  const app = openLane({ joins: [joinOf('a', 12), joinOf('b', 24)] });
  // The second scene has 60 frames and keeps 48 of them for the transition at its end.
  await app.down(app.chip('a'), 190);
  await app.move(200, 400);
  assert.equal(app.tag(), '+12 f · 2.5 s | at least 2 s');
  await app.move(20);
  assert.equal(app.tag(), '−24 f · at least 1 s | 3.5 s');
  await app.up(20);
  assert.deepEqual(app.film().map(({ seconds }) => seconds * FPS), [24, 84, 76]);
});

test('a chip in hand stands where it was taken, whatever room it has: at the strip’s foot, or up from it, once it is let go', async () => {
  for (const takes of ['all', 'commits'] as const) {
    // A chip has no room beside a scene of less than 48 px.
    const app = openLane({ joins: [joinOf('a', 4)], takes });
    const now = (): [number, boolean] => [app.at('a').x, app.chip('a').hasAttribute('data-seam')];
    await app.down(app.chip('a'), 200);
    await app.move(100, 48);
    assert.deepEqual(now(), [52, false], `${takes}: 40 px left`);
    await app.up(48);
    assert.deepEqual(now(), [52, true]);
    await app.down(app.chip('a'), 52);
    await app.move(90, 92);
    assert.deepEqual(now(), [92, true], `${takes}: 80 px left`);
    await app.up(92);
    assert.deepEqual(now(), [92, false]);
    // And by a key held down.
    await app.focus('a');
    await app.hold('ArrowLeft', 9, { shiftKey: true });
    assert.deepEqual(now(), [52, false], `${takes}: held`);
    await app.release('ArrowLeft');
    assert.deepEqual(now(), [52, true]);
    app.m.unmount();
  }
});

for (const what of ['edge', 'cut'] as const) {
  const on = (app: ReturnType<typeof openLane>): HTMLElement => (what === 'edge' ? app.edge('a') : app.chip('a'));
  const cancel = what === 'edge' ? /^back to a dissolve 12 in-out/ : /^cut back to a 2 b 2.5/;
  const from = what === 'edge' ? 150 : 190;

  test(`Esc, a second finger, the lane going, and a hand back where it began: the ${what} is put back, told once`, async () => {
    const ways: [string, (app: ReturnType<typeof openLane>) => Promise<void>][] = [
      ['Esc', escape],
      ['a second pointer', async () => act(async () => void dom.document.body.dispatchEvent(new dom.PointerEvent('pointerdown', { bubbles: true, pointerId: 2, pointerType: 'mouse', button: 0, buttons: 1 })))],
      ['unmount', async (app) => app.change({ lane: false })],
      ['back', async (app) => (await app.move(from), await app.up(from))],
    ];
    for (const [name, end] of ways) {
      const app = openLane();
      await app.down(on(app), from);
      await app.move(from + 10, from + 20);
      assert.ok(app.news().some((line) => /input/.test(line)), name);
      await end(app);
      const news = app.news();
      if (name === 'a second pointer' && news.length === 0) {
        // A mouse has no second finger: only a touch is ended by one.
        await app.up(from + 20);
        app.m.unmount();
        continue;
      }
      assert.equal(news.filter((line) => cancel.test(line)).length, 1, `${name}: ${news.join(' / ')}`);
      assert.equal(news.filter((line) => /^(Lengthen|Shorten|Move)/.test(line)).length, 0, name);
      assert.deepEqual([app.film().map(({ seconds }) => seconds), written(app.joins())], [[2, 2.5, 76 / 24], 'a dissolve 12 in-out'], name);
      app.m.unmount();
    }
  });

  test(`a commit of the ${what} answered false leaves everything as it was`, async () => {
    const app = openLane({ refuses: true, takes: 'commits' });
    await app.drag(on(app), [from, from + 10, from + 20]);
    assert.equal(app.told.filter((line) => /^(Shorten|Move)/.test(line)).length, 1);
    assert.deepEqual([app.at('a'), app.chip('a').getAttribute('aria-label')], [{ x: 204, width: 48 }, 'Dissolve from scene 1 to scene 2, 12 frames']);
    assert.equal(app.tile('a').style.width, `${48 * PX - 2}px`);
    assert.deepEqual(lengths(app, 'a', 'b'), ['2 s', '2.5 s']);
    assert.equal(app.said(), '');
  });

  test(`a store that answers late: the ${what} is drawn by the hand all the while, and stays where it was let go`, async () => {
    const app = openLane({ takes: 'commits' });
    await app.down(on(app), from);
    await app.move(from + 10, from + 20);
    const during = app.at('a');
    assert.deepEqual(during, what === 'edge' ? { x: 204, width: 28 } : { x: 224, width: 48 });
    await app.up(from + 20);
    assert.deepEqual(app.at('a'), during);
  });
}

test('a hand that comes to no other frame tells nothing, let go or given up', async () => {
  for (const on of ['edge', 'chip'] as const) {
    // 46 frames in 736 px: 16 px each.
    const app = openLane({ scenes: filmOf(12, 10, 24), joins: [joinOf('a', 4)], chosen: 'a' });
    await app.drag(app[on]('a'), [190, 195]);
    await app.down(app[on]('a'), 190);
    await app.move(195);
    assert.equal(app.tag(), on === 'edge' ? '4 frames' : '0 f · 0.5 s | 0.42 s');
    await escape();
    await app.up(195);
    assert.deepEqual([app.news(), app.tag(), app.at('a')], [[], null, { x: 204, width: 64 }]);
    app.m.unmount();
  }
});

test('a mouse drags what it presses, whatever the application makes of its choice', async () => {
  const app = openLane({ lane: { selected: null, onSelect: () => {} } });
  await app.drag(app.chip('a'), [190, 202]);
  assert.match(app.told.at(-1)!, /^Move the cut: a 2.125 b 2.375/);
  await app.drag(app.edge('a'), [160, 152]);
  assert.match(app.told.at(-1)!, /^Lengthen the transition: a dissolve 14 in-out/);
});

test('a hand that takes a cut while a key is held down on it ends the key’s gesture first, in the key’s own word', async () => {
  for (const [on, last] of [['edge', 'Shorten the transition: a dissolve 13 in-out'], ['chip', 'Move the cut: a 2.0833 b 2.4167 from a 2 b 2.5']] as const) {
    const app = openLane();
    await app.focus('a');
    await app.hold('ArrowLeft', 2, { altKey: true });
    app.news();
    await app.drag(app[on]('a'), [140, 148]);
    const news = app.news().map((line) => line.replace(/ \[.*/, ''));
    assert.deepEqual([news[0], news.at(-1)], ['chosen a', last]);
    assert.equal(news[1], 'Lengthen the transition: a dissolve 15 in-out');
    await app.release('ArrowLeft');
    assert.deepEqual(app.news(), [], 'the key let go later has had its word');
    app.m.unmount();
  }
});

test('a scene drawn wider than it lasts: its transition goes by the frames it shows', async () => {
  // Eight frames in 60 px, and the 176 after them in the 676 that are left.
  const app = openLane({ scenes: filmOf(8, 90, 86), joins: [joinOf('a', 1)], view: { least: 60 } });
  assert.deepEqual(app.at('a'), { x: 72, width: 7.5 });
  await app.drag(app.edge('a'), [66, 60, 51]);
  assert.equal(written(app.joins()), 'a dissolve 3 in-out');
  assert.equal(app.at('a').width, 22.5);
});

test('near a side of the view the strip runs on under the hand while what it holds can go on, and stands when it cannot', async () => {
  const app = openLane({ scenes: filmOf(60, 24, 100), joins: [joinOf('a', 4)], timeline: {} });
  const nearer = app.m.find<HTMLElement>('[aria-label="Zoom in"]')!;
  for (let n = 0; n < 3; n += 1) await act(async () => nearer.click());
  const wide = app.at('a').width / 4;
  assert.ok(wide > 8, `${wide} px a frame`);
  // The cut, 52 px from the end of the view and taken past it: the scene after it can give 16 frames more, and gives them.
  await app.scrolled(app.at('a').x + app.scroller.scrollLeft - 700);
  let from = app.scroller.scrollLeft;
  await app.down(app.chip('a'), 700);
  await app.move(720);
  assert.equal(app.scroller.scrollLeft, from);
  await app.move(752, 752, 752, 752);
  assert.ok(app.scroller.scrollLeft > from + 10, `${app.scroller.scrollLeft - from} px in four frames`);
  assert.ok(Math.abs(app.at('a').x - 752) <= wide / 2 + 0.01, 'the cut stays under the hand');
  await app.move(...Array.from({ length: 40 }, () => 752));
  assert.match(app.tag()!, /^\+16 f · 3.17 s \| at least 0.33 s$/);
  from = app.scroller.scrollLeft;
  await app.move(753, 752, 753);
  assert.equal(app.scroller.scrollLeft, from, 'nothing is left to give: it stands');
  await app.up(752);
  assert.match(app.told.at(-1)!, /^Move the cut: a 3.1667 b 0.3333/);
  await app.scrolled();
  assert.equal(app.scroller.scrollLeft, from);

  // The transition, the other way: at the start of the view it grows as the strip comes back, as far as it goes.
  app.change({ scenes: filmOf(60, 60, 64), joins: [joinOf('a', 20)] });
  await app.scrolled(app.at('a').x + app.scroller.scrollLeft - 20 * wide - 40);
  from = app.scroller.scrollLeft;
  await app.down(app.edge('a'), 40);
  await app.move(...Array.from({ length: 30 }, () => 10));
  assert.equal(app.tag(), 'At most 30 frames');
  assert.ok(app.scroller.scrollLeft < from - 10);
  from = app.scroller.scrollLeft;
  await app.move(9, 10, 9);
  assert.equal(app.scroller.scrollLeft, from);
  await app.up(10);
  assert.equal(written(app.joins()), 'a dissolve 30 in-out');
});

test('a strip that goes by under a hand that is still takes the cut along: it is where the hand is', async () => {
  const app = openLane({ scenes: filmOf(60, 60, 64), timeline: {} });
  for (let n = 0; n < 2; n += 1) await act(async () => app.m.find<HTMLElement>('[aria-label="Zoom in"]')!.click());
  const wide = app.at('a').width / 12;
  await app.scrolled(app.at('a').x + app.scroller.scrollLeft - 400);
  await app.down(app.chip('a'), 400);
  await app.move(400 + 2 * wide);
  assert.match(app.tag()!, /^\+2 f/);
  await app.scrolled(app.scroller.scrollLeft + 5 * wide);
  assert.match(app.tag()!, /^\+7 f/);
  await app.up(400 + 2 * wide);
  assert.match(app.told.at(-1)!, /^Move the cut: a 2.7917 b 2.2083/);
});

test('while another pointer has the moment, on the ruler or on the map, no cut is taken: one hand on the film at a time', async () => {
  const app = openLane({ chosen: 'a', wrap: (lane) => h(Fragment, null, lane, h(Minimap, { show: 'always' })) });
  const send = (on: Element, more: { pointerId: number; pointerType: string }, ...steps: [string, number][]): Promise<void> =>
    act(async () => {
      for (const [type, x] of steps) pointer(on, type, x, more);
    });
  const mouse = { pointerId: 1, pointerType: 'mouse' };
  const finger = { pointerId: 2, pointerType: 'touch' };
  const cuts = (): string[] => app.news().filter((line) => /cut|Cut/.test(line));

  const ruler = app.m.find<HTMLElement>('.pu-scenes__ruler')!;
  await send(ruler, mouse, ['pointerdown', 100], ['pointermove', 120]);
  await send(app.chip('a'), finger, ['pointerdown', 190], ['pointermove', 205], ['pointermove', 230], ['pointerup', 230]);
  await send(ruler, mouse, ['pointerup', 120]);
  assert.deepEqual([cuts(), app.at('a').x], [[], 204]);

  const map = app.m.find<HTMLElement>('.pu-minimap')!;
  await send(app.chip('a'), mouse, ['pointerdown', 190]);
  await send(map, finger, ['pointerdown', 300], ['pointermove', 320]);
  await send(app.chip('a'), mouse, ['pointermove', 200], ['pointermove', 214]);
  await send(map, finger, ['pointerup', 320]);
  await send(app.chip('a'), mouse, ['pointerup', 214]);
  assert.deepEqual([cuts(), app.at('a').x], [[], 204]);

  await app.drag(app.chip('a'), [190, 205, 214], finger);
  assert.match(app.told.at(-1)!, /^Move the cut: a 2.25 /);
});

test('a finger feels each frame it takes a transition over; a mouse does not', async () => {
  const { vibrate } = dom.window.navigator;
  let ticks = 0;
  Object.defineProperty(dom.window.navigator, 'vibrate', { configurable: true, value: () => (ticks += 1) > 0 });
  try {
    const app = openLane({ chosen: 'a' });
    await app.drag(app.edge('a'), [160, 148, 144]);
    assert.equal(ticks, 0);
    await app.drag(app.edge('a'), [150, 138, 134, 133], { pointerType: 'touch' });
    assert.equal(ticks, 2);
  } finally {
    Object.defineProperty(dom.window.navigator, 'vibrate', { configurable: true, value: vibrate });
  }
});

test('a press without travel chooses, and a press on a scene chooses none; a double click opens its card', async () => {
  const app = openLane();
  await app.press(app.chip('b'), 444);
  assert.deepEqual([app.news(), app.chip('b').hasAttribute('data-chosen')], [['chosen b'], true]);
  await app.press(app.tile('a'), 60);
  assert.equal(app.news()[0], 'chosen null');
  await app.press(app.chip('a'), 190);
  await act(async () => void app.chip('a').dispatchEvent(new dom.MouseEvent('dblclick', { bubbles: true, detail: 2 })));
  assert.equal(app.m.all('.pu-transitions__card').length, 1);
});

test('a second press of the mouse on a chip opens its card, as a double click and Enter do; one that is dragged does not, and one that closes the card leaves it closed', async () => {
  const app = openLane();
  const cards = (): number => app.m.all('.pu-transitions__card').length;
  await app.press(app.chip('a'), 190);
  assert.deepEqual([app.news(), cards()], [['chosen a'], 0]);
  await app.drag(app.chip('a'), [190, 200, 210]);
  assert.equal(cards(), 0, 'a drag of a chosen chip');
  assert.match(app.news().at(-1)!, /^Move the cut: /);
  await app.press(app.chip('a'), 190, { button: 2 });
  assert.equal(cards(), 0, 'the other button is the menu’s');
  await app.press(app.chip('a'), 190);
  assert.deepEqual([app.news(), cards()], [[], 1]);
  await act(async () => new Promise<void>((done) => setTimeout(done, 0)));
  // The next one is beside the card, and closes it: it does not open it again.
  await app.press(app.chip('a'), 190);
  assert.equal(cards(), 0);
  await act(async () => new Promise<void>((done) => setTimeout(done, 0)));
  await app.press(app.chip('a'), 190);
  assert.equal(cards(), 1);
  app.m.unmount();
  // Where nothing can be changed it is a look at it: one, though the double click comes after the second press.
  const plays: string[] = [];
  const shown = openLane({ lane: { onJoinsCommit: undefined, onPlay: (scene: string) => void plays.push(scene) } as never });
  await shown.press(shown.chip('b'), 444);
  await shown.press(shown.chip('b'), 444);
  await act(async () => void shown.chip('b').dispatchEvent(new dom.MouseEvent('dblclick', { bubbles: true, detail: 2 })));
  assert.deepEqual(plays, ['b']);
});

test('a press of a chosen chip that puts a menu away does that alone; the next one opens its card', async () => {
  const app = openLane({ chosen: 'a' });
  const open = (): number[] => ['[role="menu"]', '.pu-transitions__card'].map((what) => dom.document.querySelectorAll(what).length);
  for (const scene of ['a', 'b']) {
    // Its own menu, and another chip's that chose that one: pressed there it is only chosen.
    await act(async () => void contextMenu(app.chip(scene)));
    assert.deepEqual(open(), [1, 0]);
    await app.press(app.chip('a'), 190);
    assert.deepEqual(open(), [0, 0], `the menu of ${scene}`);
  }
  await app.press(app.chip('a'), 190);
  assert.deepEqual(open(), [0, 1]);
});

test('only a press of the first button chooses: no other, nor ⌃ and a press on a Mac, which is its right click', async () => {
  const page = dom.document.documentElement;
  page.setAttribute('data-os', 'mac');
  try {
    const app = openLane({ lane: { menu: () => [] } });
    for (const more of [{ button: 1 }, { button: 2 }, { ctrlKey: true }]) await app.press(app.chip('b'), 444, more);
    assert.deepEqual(app.news(), []);
    page.setAttribute('data-os', 'windows');
    await app.press(app.chip('b'), 444, { ctrlKey: true });
    assert.deepEqual(app.news(), ['chosen b']);
  } finally {
    page.removeAttribute('data-os');
  }
});

test('chosen by the lane itself where the application leaves it out, and told all the same', async () => {
  const chosen: (string | null)[] = [];
  const app = openLane({ lane: { selected: undefined, onSelect: (scene: string | null) => void chosen.push(scene) } as never });
  await app.press(app.chip('b'), 444);
  assert.deepEqual([chosen, app.chip('b').hasAttribute('data-chosen')], [['b'], true]);
});

test('⌥ ← a frame longer, ⌥ → a frame shorter, one commit each, held between none and the most', async () => {
  const app = openLane({ joins: [joinOf('a', 23)] });
  await app.focus('a');
  await app.key('ArrowLeft', { altKey: true });
  assert.match(app.told.at(-1)!, /^Lengthen the transition: a dissolve 24 in-out \[key:/);
  const told = app.told.length;
  await app.key('ArrowLeft', { altKey: true });
  assert.deepEqual([app.told.length, app.said()], [told, 'At most 24 frames'], 'nothing begins where it cannot go');
  await app.key('ArrowRight', { altKey: true });
  assert.match(app.told.at(-1)!, /^Shorten the transition: a dissolve 23 in-out/);
  // Held down it is one gesture.
  app.news();
  await app.hold('ArrowRight', 30, { altKey: true });
  assert.deepEqual([app.at('a').width, app.chip('a').hasAttribute('data-plain')], [0, true]);
  await app.release('ArrowRight');
  const news = app.news();
  assert.deepEqual([news.filter((line) => line.startsWith('input')).length, news.at(-1)!.replace(/ \[.*/, '')], [23, 'Cut, no transition: a dissolve 0 in-out']);
});

test('⇧ ← and ⇧ →: the cut a frame earlier or later, one commit a press, one for a key held down', async () => {
  const app = openLane();
  await app.focus('a');
  await app.key('ArrowRight', { shiftKey: true });
  assert.match(app.told.at(-1)!, /^Move the cut: a 2.0417 b 2.4583 from a 2 b 2.5 \[key:/);
  await app.hold('ArrowLeft', 3, { shiftKey: true });
  assert.equal(app.tag(), '−4 f · 1.88 s | 2.63 s');
  await app.release('ArrowLeft');
  assert.match(app.told.at(-1)!, /^Move the cut: a 1.875 b 2.625 from a 2.0417 b 2.4583/);
  assert.equal(app.told.filter((line) => line.startsWith('Move')).length, 2);
});

test('Esc with a key held down puts back what it stepped; so does the keyboard going elsewhere keep it', async () => {
  const app = openLane();
  await app.focus('a');
  await app.hold('ArrowLeft', 2, { altKey: true });
  app.news();
  await app.key('Escape');
  assert.match(app.news().join(), /^back to a dissolve 12 in-out/);
  assert.equal(app.chip('a').hasAttribute('data-chosen'), false, 'that Esc chose nothing else');
  await app.hold('ArrowLeft', 2, { altKey: true });
  app.news();
  await app.focus('b');
  assert.match(app.news().join(), /^Lengthen the transition: a dissolve 15 in-out/);
});

test('← → Home and End walk the cuts and choose them; Esc chooses none; ↵ and Space are its card and its play', async () => {
  const plays: string[] = [];
  const app = openLane({ scenes: filmOf(40, 40, 40, 64), lane: { onPlay: (scene) => void plays.push(scene) } });
  await app.focus('a');
  for (const [name, scene] of [['ArrowRight', 'b'], ['ArrowRight', 'c'], ['ArrowRight', 'c'], ['Home', 'a'], ['ArrowLeft', 'a'], ['End', 'c']] as const) {
    await app.key(name);
    assert.equal(attr(dom.document.activeElement!, 'data-pu-join'), scene, name);
  }
  assert.deepEqual(app.news(), ['chosen b', 'chosen c', 'chosen a', 'chosen c']);
  await app.key(' ');
  assert.deepEqual(plays, ['c']);
  await app.key('Enter');
  assert.equal(app.m.all('.pu-transitions__card').length, 1);
  await app.key('Escape');
  assert.equal(app.m.all('.pu-transitions__card').length, 0);
  assert.equal(app.chip('c').hasAttribute('data-chosen'), true, 'its card closes first');
  await app.focus('c');
  await app.key('Escape');
  assert.equal(app.news().at(-1), 'chosen null');
});

test('F2 takes the keyboard to its edge, a slider: ← and ↑ longer, → and ↓ shorter, Home none, End the most; Esc comes back', async () => {
  const app = openLane();
  await app.focus('a');
  await app.key('F2');
  const edge = app.edge('a');
  assert.ok(dom.document.activeElement === (edge as unknown));
  for (const [name, frames] of [['ArrowLeft', 13], ['ArrowUp', 14], ['ArrowRight', 13], ['ArrowDown', 12], ['End', 24], ['Home', 0]] as const) {
    await app.key(name);
    assert.deepEqual([written(app.joins()), attr(app.edge('a'), 'aria-valuenow')], [`a dissolve ${frames} in-out`, String(frames)], name);
  }
  await app.key('Escape');
  assert.equal(attr(dom.document.activeElement!, 'data-pu-join'), 'a');
});

test('⌫ and Delete leave a plain cut, one commit, and nothing on one that is plain', async () => {
  for (const name of ['Backspace', 'Delete']) {
    const app = openLane();
    await app.focus('a');
    await app.key(name);
    assert.match(app.news().join('\n'), /^Cut, no transition: a dissolve 0 in-out \[set:\d+\]$/);
    assert.equal(app.said(), 'Cut, no transition, the film 7.67 seconds');
    await app.key(name);
    assert.deepEqual(app.news(), []);
    app.m.unmount();
  }
});

test('a cut 4 px from a beat of the film lands on its frame, a place of the application’s before it; ⌃ frees it', async () => {
  // 120 beats a minute: one every 12 frames, 48 px; the cut stands at the 48th frame.
  const app = openLane({ joins: [], view: { tempo: { bpm: 120 } } });
  assert.equal(attr(app.chip('a'), 'data-beat'), 'on');
  await app.down(app.chip('a'), 204);
  await app.move(224);
  assert.deepEqual([app.at('a').x, attr(app.chip('a'), 'data-beat')], [224, 'off']);
  await app.move(248);
  assert.deepEqual([app.at('a').x, attr(app.chip('a'), 'data-beat')], [252, 'on'], 'four pixels short of the next beat');
  await act(async () => {
    app.chip('a').dispatchEvent(new dom.PointerEvent('pointermove', { bubbles: true, pointerId: 1, pointerType: 'mouse', buttons: 1, clientX: 247, clientY: 10, ctrlKey: true }));
    await new Promise((done) => dom.requestAnimationFrame(done));
  });
  assert.equal(app.at('a').x, 248, 'freed, it is on the frame the hand is nearest');
  await app.up(248);
  // The application's own places come first.
  app.setView({ snap: (seconds, { what, px }) => (what === 'cut' && px(53 / FPS) < 6 ? 53 / FPS : seconds) });
  app.news();
  const from = app.at('a').x;
  await app.drag(app.chip('a'), [from, from - 20, 12 + 53 * PX - 4]);
  assert.match(app.told.at(-1)!, /^Move the cut: a 2.2083 /);
});

test('each cut against its beat as the film plays: what a transition before it takes off is counted', () => {
  // Cuts at the 48th and the 104th frame; with 8 frames of transition before it the second falls at the 96th.
  const app = openLane({ scenes: filmOf(48, 56, 80), joins: [joinOf('a', 8)], view: { tempo: { bpm: 60 } } });
  assert.deepEqual(['a', 'b'].map((scene) => [attr(app.chip(scene), 'data-beat'), attr(app.chip(scene), 'aria-description')]), [['on', 'On the beat'], ['on', 'On the beat']]);
  app.change({ joins: [] });
  assert.deepEqual(['a', 'b'].map((scene) => [attr(app.chip(scene), 'data-beat'), attr(app.chip(scene), 'aria-description')]), [['on', 'On the beat'], ['off', '8 frames after the beat']]);
  app.setView({ tempo: undefined as never });
  assert.deepEqual([attr(app.chip('b'), 'data-beat'), app.m.all('.pu-transitions__beat').length], [null, 0]);
});

test('a cut in hand lands on the beat of the film as it plays, and is said to be on it', async () => {
  // The second cut stands at the 104th frame and plays at the 96th; the next beat, the 108th, is 12 frames on.
  const app = openLane({ scenes: filmOf(48, 56, 80), joins: [joinOf('a', 8)], view: { tempo: { bpm: 120 } } });
  await app.drag(app.chip('b'), [428, 440, 472]);
  assert.match(app.told.at(-1)!, /^Move the cut: b 2.8333 c 2.8333 from b 2.3333 c 3.3333/);
  assert.deepEqual([attr(app.chip('b'), 'data-beat'), app.said()], ['on', 'Move the cut, scene 2 2.83 seconds, scene 3 2.83 seconds. On the beat']);
});

test('a scene’s own end is held by its transitions, and lands on the beat a cut does', async () => {
  const app = openLane({ joins: [joinOf('a', 24)], view: { tempo: { bpm: 120 } } });
  const grip = app.tile('a').querySelector<HTMLElement>('[data-pu-grip="end"]')!;
  await app.drag(grip, [200, 150, 60]);
  assert.deepEqual(app.news().filter((line) => line.startsWith('length')), [], 'a scene of 48 frames gives none with 24 on its cut');
  app.change({ joins: [] });
  await app.drag(app.tile('a').querySelector<HTMLElement>('[data-pu-grip="end"]')!, [200, 220, 245]);
  assert.deepEqual(app.news().filter((line) => line.startsWith('length')), ['length a 2.5'], 'the 60th frame is on a beat');
  // The lane gone, its scenes are the film's alone again.
  app.change({ scenes: THREE, joins: [joinOf('a', 24)], lane: false });
  await app.drag(app.tile('a').querySelector<HTMLElement>('[data-pu-grip="end"]')!, [200, 180, 101]);
  assert.deepEqual(app.news().filter((line) => line.startsWith('length')), ['length a 0.9583'], 'shorter than twice the transition, and a frame from the beat');
});

test('a scene’s own end goes first where your own snapping says, and to the beat only where that leaves it alone', async () => {
  // From the 48th frame to 2.5 px before the 59th; the beat is at the 60th, a place of the application’s at the 57th.
  const app = openLane({ joins: [], view: { tempo: { bpm: 120 }, snap: (seconds, { what }) => (what === 'cut' && Math.abs(seconds * FPS - 58.4) < 0.1 ? 57 / FPS : seconds) } });
  const end = (): HTMLElement => app.tile('a').querySelector<HTMLElement>('[data-pu-grip="end"]')!;
  await app.drag(end(), [200, 220, 200 + 10.4 * PX]);
  assert.deepEqual(app.news().filter((line) => line.startsWith('length')), ['length a 2.375']);
  app.change({ scenes: THREE });
  await app.drag(end(), [200, 220, 200 + 11.4 * PX]);
  assert.deepEqual(app.news().filter((line) => line.startsWith('length')), ['length a 2.5']);
});

test('a scene’s length typed is held by its transitions too, and the card says no less', async () => {
  const app = openLane({ joins: [joinOf('a', 24)] });
  await act(async () => void rightClick(app.tile('a')));
  const line = [...dom.document.querySelectorAll<HTMLElement>('[role^="menuitem"]')].find((el) => el.textContent?.startsWith('Change length'))!;
  await act(async () => line.click());
  const field = dom.document.querySelector<HTMLInputElement>('.pu-popover input, .pu-popover [role="spinbutton"]')!;
  assert.equal(field.getAttribute('aria-valuemin'), '2', 'twice its transition');
  await act(async () => field.focus());
  await typeInto(field, '0.5');
  await act(async () => key(field, 'keydown', 'Enter'));
  assert.deepEqual([app.film()[0]!.seconds, app.news().filter((line) => line.startsWith('length'))], [2, []]);
});

test('without commits the chips are only shown: nothing drags, nothing is changed by a key, and ↵ plays', async () => {
  const plays: string[] = [];
  const none = { onJoinsInput: undefined, onJoinsCommit: undefined, onJoinsCancel: undefined, onCutInput: undefined, onCutCommit: undefined, onCutCancel: undefined };
  const app = openLane({ lane: { ...none, onPlay: (scene: string) => void plays.push(scene) } as never });
  assert.deepEqual([app.m.all('[data-pu-edge]').length, attr(app.chip('a'), 'data-moves'), attr(app.chip('a'), 'aria-haspopup')], [0, null, null]);
  await app.drag(app.chip('a'), [190, 210, 250]);
  await app.focus('a');
  for (const more of [{ altKey: true }, { shiftKey: true }]) await app.key('ArrowLeft', more);
  for (const name of ['Backspace', 'F2', 'e']) await app.key(name);
  assert.deepEqual([app.at('a'), app.news(), app.m.all('.pu-transitions__card').length], [{ x: 204, width: 48 }, ['chosen a'], 0]);
  await app.hold('Enter', 3);
  assert.deepEqual([plays, app.m.all('.pu-transitions__card').length], [['a'], 0], 'held down it plays once');
  await app.release('Enter');
  await app.hold(' ', 3);
  assert.deepEqual(plays, ['a', 'a']);
});

test('under a finger: a tap chooses, a drag on what is not chosen scrubs the strip, on what is chosen moves it', async () => {
  const touch = { pointerType: 'touch' };
  const app = openLane();
  await app.drag(app.chip('a'), [190, 215, 240], touch);
  assert.deepEqual(app.news().map((line) => line.replace(/[\d.]+/, 't')), ['open b', 'time t scrub'], 'on its way along the strip it takes the moment with it, and no cut');
  assert.equal(app.at('a').x, 204);
  await app.press(app.chip('a'), 190, touch);
  assert.deepEqual(app.news(), ['chosen a'], 'and a tap is the chip’s: the moment stays');
  await app.drag(app.chip('a'), [190, 200, 202], touch);
  assert.match(app.told.at(-1)!, /^Move the cut: a 2.125 b 2.375/);
  await app.drag(app.edge('a'), [150, 140, 138], touch);
  assert.match(app.told.at(-1)!, /^Lengthen the transition: a dissolve 15 in-out/);
});

test('two fingers are the view’s wherever they land: neither chooses, moves a cut or the moment, nor asks for a menu held still', () =>
  withTimers(async (tick) => {
    const app = openLane({ chosen: 'a', timeline: {} });
    const wide = (): number => parseFloat(app.m.find('.pu-scenes__sheet')!.style.width);
    const lands: Record<string, [HTMLElement, number]> = { 'the chosen chip': [app.chip('a'), 190], 'another chip': [app.chip('b'), 444], 'a scene': [app.tile('c'), 600] };
    for (const first of Object.keys(lands))
      for (const second of Object.keys(lands))
        for (const how of first === second ? [] : ['apart', 'still']) {
          const near = wide();
          const fingers = [lands[first]!, lands[second]!].map(([on, x], n) => (type: 'pointerdown' | 'pointermove' | 'pointerup', out = 0) => pointer(on, type, x + (x > lands[n ? first : second]![1] ? out : -out), { pointerType: 'touch', pointerId: n + 1 }));
          for (const finger of fingers) await act(async () => finger('pointerdown'));
          if (how === 'still') await tick(600);
          else
            for (const out of [6, 12, 24])
              await act(async () => {
                for (const finger of fingers) finger('pointermove', out);
                await frame();
              });
          for (const finger of fingers) await act(async () => finger('pointerup', how === 'still' ? 0 : 24));
          const what = `${first}, then ${second}, ${how}`;
          assert.deepEqual(app.news(), [], what);
          assert.equal(app.m.all('[role="menu"], [role="dialog"]').length, 0, what);
          assert.equal(wide() > near, how === 'apart', `${what}: ${near} px, then ${wide()}`);
        }
    // One alone presses again, once they have lifted, and where the strip was folded away from under them.
    for (const folds of [false, true]) {
      if (folds) {
        for (const [on, x, pointerId] of [[app.chip('b'), 444, 1], [app.tile('c'), 600, 2]] as const) await act(async () => pointer(on, 'pointerdown', x, { pointerType: 'touch', pointerId }));
        app.setTimeline({ folded: true });
        app.setTimeline({ folded: false });
      }
      await app.press(app.chip('b'), 444, { pointerType: 'touch' });
      assert.deepEqual(app.news(), ['chosen b'], folds ? 'folded' : 'lifted');
      app.change({ chosen: 'a' });
    }
  }));

test('two taps on a chip are its own, and the strip stays as near as it is; two taps beside it show the whole film', async () => {
  const touch = { pointerType: 'touch' };
  const app = openLane({ timeline: {}, lane: { onChooseKind: () => {} } });
  await act(async () => app.m.find<HTMLElement>('[aria-label="Zoom in"]')!.click());
  const wide = (): number => parseFloat(app.m.find('.pu-scenes__sheet')!.style.width);
  const near = wide();
  // An event is as old as this clock says: the two taps are a tenth of a second apart on a busy machine too.
  const real = performance.now;
  let clock = real.call(performance);
  performance.now = () => clock;
  const twice = async (on: HTMLElement, x: number): Promise<void> => {
    clock += 1000;
    await app.press(on, x, touch);
    clock += 100;
    await app.press(on, x, touch);
  };
  try {
    await twice(app.chip('a'), 190);
    assert.equal(wide(), near);
    await twice(app.tile('a'), 60);
    assert.ok(wide() < near, 'the chip pressed before them is not in their way');
  } finally {
    performance.now = real;
  }
});

test('the hands themselves refuse a finger’s drag on what is not chosen, whoever else might take it', () => {
  const chip = dom.document.createElement('div');
  const strip = dom.document.createElement('div');
  strip.append(chip);
  dom.document.body.append(strip);
  let begun = 0;
  let chosen: string | null = null;
  const hands = joinHands(() => ({ lane: { busy: () => false, stage: { scroller: strip } }, cuts: [], chosen, lengthens: true, moves: true, onBegin: () => void (begun += 1) }) as never);
  const drag = (pointerType: string): void => {
    const down = new dom.PointerEvent('pointerdown', { bubbles: true, pointerId: 3, pointerType, buttons: 1, clientX: 190 });
    Object.defineProperty(down, 'target', { value: chip });
    hands.press(down, chip, 'a', false);
    for (const x of [205, 220]) pointer(chip, 'pointermove', x, { pointerId: 3, pointerType });
    pointer(chip, 'pointerup', 220, { pointerId: 3, pointerType });
  };
  drag('touch');
  assert.equal(begun, 0);
  chosen = 'a';
  drag('touch');
  assert.equal(begun, 1);
  chosen = null;
  drag('mouse');
  assert.equal(begun, 2);
  hands.dispose();
  strip.remove();
});

test('a second tap asks for the kinds: the application’s own picker, or the card where there is none', async () => {
  const touch = { pointerType: 'touch' };
  const asked: string[] = [];
  const app = openLane({ chosen: 'a', lane: { onChooseKind: (scene) => void asked.push(scene) } });
  await app.press(app.chip('a'), 190, touch);
  assert.deepEqual([asked, app.m.all('.pu-transitions__card').length], [['a'], 0]);
  app.set({ onChooseKind: undefined as never });
  await app.press(app.chip('a'), 190, touch);
  assert.deepEqual([asked, app.m.all('.pu-transitions__card').length], [['a'], 1]);
});

test('scenes that come, leave or change places under a hand that holds a cut end the gesture; what was open goes with its cut', async () => {
  const app = openLane();
  await app.down(app.chip('a'), 190);
  await app.move(200, 206);
  app.news();
  const [a, b, c] = app.film();
  app.change({ scenes: [a!, c!, b!] });
  assert.equal(app.news().filter((line) => line.startsWith('cut back to')).length, 1);
  await app.up(206);
  assert.deepEqual(app.news(), []);
  await app.focus('a');
  await app.key('Enter');
  assert.equal(app.m.all('.pu-transitions__card').length, 1);
  app.change({ scenes: [c!, b!], joins: [] });
  assert.equal(app.m.all('.pu-transitions__card').length, 0);
});

test('scenes in another order while a key is held down: every chip says the frames it has among them, not those of the film as the strip had it', async () => {
  const [a, b, c, d, e] = filmOf(48, 60, 14, 76, 48) as [Scene, Scene, Scene, Scene, Scene];
  // A store that hears only what is kept: what React has said of a chip is the same before and after.
  const app = openLane({ scenes: [a, b, c, d, e], takes: 'commits' });
  await app.focus('a');
  await app.hold('ArrowLeft', 2, { altKey: true });
  assert.equal(app.edge('a').getAttribute('aria-valuenow'), '15');
  app.change({ scenes: [c, d, a, b, e] });
  assert.deepEqual([app.edge('a').getAttribute('aria-valuenow'), app.edge('a').getAttribute('aria-valuetext')], ['12', '12 frames']);
  assert.equal(written(app.joins()), 'a dissolve 12 in-out');
});

test('drawn by a server and taken over without a word, with every state on it', () => {
  const errors: unknown[] = [];
  const page = (): ReturnType<typeof h> =>
    h(StrictMode, null, h(ScenesView, {
      scenes: NARROW,
      open: 'a',
      onOpen: () => {},
      fps: FPS,
      tempo: { bpm: 100 },
      children: h(TransitionLane, { joins: [joinOf('a', 12), joinOf('b', 2)], kinds: KINDS, selected: 'a', onJoinsCommit: () => {}, onCutCommit: () => {}, onPlay: () => {} }),
    }));
  const said = console.error;
  console.error = (...args: unknown[]) => void errors.push(args);
  const host = dom.document.createElement('div');
  try {
    host.innerHTML = renderToString(page());
    assert.equal(host.querySelectorAll('[data-pu-join]').length, 3);
    dom.document.body.append(host);
    let root!: ReturnType<typeof hydrateRoot>;
    act(() => void (root = hydrateRoot(host, page(), { onRecoverableError: (error) => void errors.push(error) })));
    assert.equal(host.querySelectorAll('[data-pu-join]').length, 3);
    act(() => root.unmount());
  } finally {
    console.error = said;
    host.remove();
  }
  assert.equal(errors.length, 0, String(errors[0]));
});

test('it is nothing outside a Scenes view, nor in a film of one scene; inside a wrapper it is drawn over the strip all the same', () => {
  const app = openLane({ scenes: filmOf(48) });
  assert.equal(app.m.all('.pu-transitions').length, 0);
  app.m.unmount();
  const wrapped = openLane({ wrap: (lane) => h('section', null, lane) });
  assert.equal(wrapped.m.all('.pu-scenes__over .pu-transitions [data-pu-join]').length, 2);
  assert.equal(wrapped.m.all('section .pu-transitions').length, 0);
});

test('a scene made shorter from outside while an edge is in hand: the transition is held to the most there is now, in the hand and let go', async () => {
  for (const takes of ['all', 'commits'] as const) {
    const app = openLane({ takes, joins: [joinOf('a', 12)] });
    await app.down(app.edge('a'), 156);
    await app.move(130, 116);
    assert.match(app.news().at(-1)!, /^input a dissolve 22 /);
    app.change({ scenes: filmOf(48, 10, 76) });
    await app.up(116);
    assert.match(app.news().join(), /^Shorten the transition: a dissolve 5 in-out \[drag:\d+\]$/, 'let go where it stood');
    app.change({ scenes: THREE, joins: [joinOf('a', 12)] });
    await app.down(app.edge('a'), 156);
    await app.move(130);
    app.change({ scenes: filmOf(48, 10, 76) });
    await app.move(100);
    assert.match(app.news().at(-1)!, /^input a dissolve 5 /);
    assert.match(app.tag()!, /5/);
    await app.up(100);
    assert.match(app.news().join(), /: a dissolve 5 in-out/);
    app.m.unmount();
  }
});

test('a transition beside the cut in hand made longer from outside: the cut goes no farther than that leaves it', async () => {
  const app = openLane();
  await app.down(app.chip('a'), 190);
  await app.move(230, 270);
  assert.match(app.news().at(-1)!, /^cut input a 2\.8333 b 1\.6667 /);
  // Twenty four frames after the second scene: it lasts forty eight at the least.
  app.change({ joins: [joinOf('a', 12), joinOf('b', 20)] });
  await app.up(270);
  assert.match(app.news().join(), /^Move the cut: a 2\.8333 b 1\.6667 /, 'forty frames are enough for twenty');
  app.change({ scenes: THREE, joins: JOINS });
  await app.down(app.chip('a'), 190);
  await app.move(230, 270);
  app.news();
  app.change({ joins: [joinOf('a', 12), joinOf('b', 24)] });
  await app.up(270);
  assert.match(app.news().join(), /^Move the cut: a 2\.5 b 2 /);
});

test('a transition changed from outside while another is in hand keeps its change: let go, given up, come back, or ended by another gesture', async () => {
  const start = [joinOf('a', 12), joinOf('b', 8)];
  const outside = joinOf('b', 20, { kind: 'push' });
  for (const takes of ['all', 'commits'] as const) {
    const app = openLane({ takes, joins: start });
    /** Another's change, over what the application has by now. */
    const changed = (): void => app.change({ joins: app.joins().map((join) => (join.scene === 'b' ? outside : join)) });
    const again = (): void => {
      app.change({ joins: start });
      app.news();
    };
    await app.down(app.edge('a'), 156);
    await app.move(140, 136);
    changed();
    await app.up(136);
    assert.match(app.news().at(-1)!, /^Lengthen the transition: a dissolve 17 in-out \+ b push 20 in-out/);
    again();

    await app.down(app.edge('a'), 156);
    await app.move(136);
    changed();
    await app.move(132);
    assert.match(app.news().at(-1)!, /^input a dissolve 18 in-out \+ b push 20 in-out/);
    await escape();
    assert.match(app.news().join(), /^back to a dissolve 12 in-out \+ b push 20 in-out/);
    await app.up(132);
    again();

    await app.down(app.edge('a'), 156);
    await app.move(136);
    changed();
    await app.move(156);
    await app.up(156);
    const told = app.news();
    assert.match(told.at(-1)!, /^back to a dissolve 12 in-out \+ b push 20 in-out/, 'it came back to where it began, whatever else is new');
    assert.equal(told.filter((line) => !line.startsWith('input')).length, 1 + told.filter((line) => line.startsWith('chosen')).length);
    again();

    // Held keys, ended by the hand.
    await app.focus('a');
    await app.hold('ArrowLeft', 2, { altKey: true });
    changed();
    await app.down(app.chip('b'), 440);
    await app.move(450);
    assert.match(app.news().find((line) => line.startsWith('Lengthen'))!, /: a dissolve 15 in-out \+ b push 20 in-out/);
    await escape();
    await app.up(450);
    app.m.unmount();
  }
});

test('the first length of a cut that had none, taken while another is changed: both are in the list, and given up it has none again', async () => {
  const app = openLane();
  await app.focus('b');
  await app.hold('ArrowLeft', 1, { altKey: true });
  app.change({ joins: app.joins().map((join) => (join.scene === 'a' ? { ...join, ease: 'linear' as const } : join)) });
  await app.release('ArrowLeft');
  assert.match(app.news().at(-1)!, /: a dissolve 12 linear \+ b dissolve 2 /);
  app.change({ joins: JOINS });
  await app.focus('b');
  await app.hold('ArrowLeft', 1, { altKey: true });
  app.change({ joins: app.joins().map((join) => (join.scene === 'a' ? { ...join, ease: 'linear' as const } : join)) });
  await app.key('Escape');
  assert.match(app.news().at(-1)!, /^back to a dissolve 12 linear \[/);
});

test('an application that no longer takes what is in hand has it put back once: a transition and a cut, by the hand and by a key held down', async () => {
  const none = { onJoinsCommit: undefined, onCutCommit: undefined } as unknown as Parameters<ReturnType<typeof openLane>['set']>[0];
  for (const [what, back] of [['edge', /^back to a dissolve 12 in-out/], ['cut', /^cut back to a 2 b 2\.5 /]] as const) {
    let app = openLane();
    await app.down(what === 'edge' ? app.edge('a') : app.chip('a'), what === 'edge' ? 156 : 190);
    await app.move(...(what === 'edge' ? [140, 132] : [200, 210]));
    app.news();
    app.set(none);
    const told = app.news();
    assert.equal(told.length, 1);
    assert.match(told[0]!, back);
    assert.equal(app.tag(), null);
    await app.move(100);
    await app.up(100);
    assert.deepEqual(app.news(), []);
    app.m.unmount();

    app = openLane();
    await app.focus('a');
    await app.hold('ArrowLeft', 2, what === 'edge' ? { altKey: true } : { shiftKey: true });
    app.news();
    app.set(none);
    assert.deepEqual(app.news().map((line) => back.test(line)), [true]);
    await app.release('ArrowLeft');
    assert.deepEqual(app.news(), []);
    app.m.unmount();
  }
});

// ------------------------------------------------------------------------------- over scenes that overlap
/** Told that its scenes overlap, a film of 91, 96 and 40 frames with 43 of them seen twice is 184 long: a frame is 4 px, as in the others. */
const RUN_IN: LaneOptions = { scenes: filmOf(91, 96, 40), joins: [joinOf('a', 43)], view: { overlap: true } };
/** Where the near edge of a chip stands: its far end less its width. */
const nearEdge = (app: LaneApp, scene: string): number => app.at(scene).x - app.at(scene).width;

test('where the scenes overlap, a long transition is as wide as it lasts, from where the next scene comes in to where its own ends', () => {
  const app = openLane(RUN_IN);
  // The second scene comes in after 48 frames; the first ends 43 after that.
  assert.deepEqual([app.at('a'), nearEdge(app, 'a')], [{ x: 12 + 91 * PX, width: 43 * PX }, 12 + 48 * PX]);
  assert.deepEqual(app.at('b'), { x: 12 + 144 * PX, width: 0 });
  // A film whose scenes stand one after the other has it over its own scene's last frames, as ever.
  app.setView({ overlap: false });
  const { x, width } = app.at('a');
  assert.ok(Math.abs(width / (x - 12) - 43 / 91) < 1e-3);
});

test('where the scenes overlap, a transition longer than half its shorter neighbour is as long on the strip as on its chip', () => {
  for (const lengths of [[49, 96, 40], [96, 49, 40]]) {
    const app = openLane({ scenes: filmOf(...lengths), joins: [joinOf('a', 60)], view: { overlap: true } });
    const start = parseFloat(app.m.find('[data-pu-scene="b"]')!.style.left) - 1;
    // Half of 49 frames is 24 in whole ones; the film is that much shorter than its 185, and as wide as the view.
    const px = 736 / 161;
    for (const [is, asked] of [[app.at('a').width, 24 * px], [nearEdge(app, 'a'), start]] as const) assert.ok(Math.abs(is - asked) < 1e-3, `${is} for ${asked}`);
    app.m.unmount();
  }
});

test('where the scenes overlap, the edge of a transition stays under the hand and its far end where it is, whatever the application takes', async () => {
  for (const takes of ['all', 'commits', 'nothing'] as const) {
    const app = openLane({ ...RUN_IN, takes });
    const [near, far] = [nearEdge(app, 'a'), app.at('a').x];
    await app.down(app.edge('a'), near);
    for (const by of [8, 24, 80, 140, 60, -4]) {
      await app.move(near + by);
      assert.deepEqual([nearEdge(app, 'a'), app.at('a').x], [near + by, far], `${takes}: ${by} px`);
    }
    await app.move(near + 80);
    await app.up(near + 80);
    assert.match(app.told.at(-1)!, /^Shorten the transition: a dissolve 23 in-out/);
    app.m.unmount();
  }
});

test('where the scenes overlap, a cut lands where the film plays it on a beat: the scene before it ends there, and its mark says so', async () => {
  // Twelve frames to a beat. The first scene ends at 91, the second at 144.
  const app = openLane({ ...RUN_IN, view: { overlap: true, tempo: { bpm: 120 } } });
  const beats = (): (string | null)[] => ['a', 'b'].map((scene) => app.chip(scene).getAttribute('data-beat'));
  assert.deepEqual(beats(), ['off', 'on']);
  // Eleven frames on is a frame from a beat, which is within reach of it.
  await app.drag(app.chip('b'), [588, 600, 588 + 11 * PX]);
  assert.match(app.told.at(-1)!, /^Move the cut: b 4\.5 c 1\.1667 from b 4 c 1\.6667/);
  assert.deepEqual(beats(), ['off', 'on']);
  app.m.unmount();
  // One with a transition of its own: 91 and 6 is 97, and the beat is at 96.
  const own = openLane({ ...RUN_IN, view: { overlap: true, tempo: { bpm: 120 } } });
  await own.drag(own.chip('a'), [300, 312, 300 + 6 * PX]);
  assert.match(own.told.at(-1)!, /^Move the cut: a 4 b /);
  assert.equal(own.chip('a').getAttribute('data-beat'), 'on');
});

test('the strip is told that chips stand on its cuts, for as long as they do', () => {
  const cuts = (m: { find(of: string): Element | null }): boolean => m.find('.pu-scenes__sheet')!.hasAttribute('data-cuts');
  const film = (lane: boolean) => h(ScenesView, { scenes: THREE, open: 'a', onOpen: () => undefined, fps: FPS, ...(lane ? { children: h(TransitionLane, { joins: JOINS, kinds: KINDS }) } : {}) });
  const m = mount(film(false));
  assert.equal(cuts(m), false);
  m.render(film(true));
  assert.equal(cuts(m), true);
  m.render(film(false));
  assert.equal(cuts(m), false);
});
