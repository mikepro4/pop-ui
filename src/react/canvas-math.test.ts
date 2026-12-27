// The arithmetic between the screen and a picture: there and back gives the number it began from, whatever the page is
// scaled by, whatever the size of the frame and the zoom; what a view may show; boxes that are turned, in groups that are.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  AIR, KEEP, LIMITS, boundsOf, boxFromShares, canPan, boxToShares, clean, cornersOf, distanceTo, fitScale, fromPage, heldView, holdLook, boxHolds, intoBox, intoGroup,
  isFitted, keepView, lookAt, lookBetween, lookOf, middleOf, nextScale, outOfGroup, boxesOverlap, panLook, percentOf, restLook, toPage, toPixels, toUnits, turnPoint, viewOf, zoomLook,
  type Area, type Box, type FramePlace, type Point, type Size,
} from './canvas-math.ts';
import { FIT } from './frame-view.ts';

const near = (a: number, b: number, by = 1e-9): boolean => Math.abs(a - b) <= by;
const close = (a: Point, b: Point, by = 1e-9): boolean => near(a.x, b.x, by) && near(a.y, b.y, by);
const area = (width: number, height: number, more: Partial<Area> = {}): Area => ({ left: 0, top: 0, scaleX: 1, scaleY: 1, width, height, ...more });

const DESK = area(1000, 600);
const HD: Size = { width: 1920, height: 1080 };
const AREAS: readonly (readonly [string, Area])[] = [
  ['a desk', area(1000, 600, { left: 260, top: 44 })],
  ['a page scaled to half', area(1000, 600, { left: 130.5, top: 22, scaleX: 0.5, scaleY: 0.5 })],
  ['a page scaled unevenly', area(733, 611, { left: 13.25, top: -40, scaleX: 1.3, scaleY: 0.8 })],
  ['a window at 125%', area(767.2, 460.8, { left: 208.8, top: 35.2 })],
  ['a phone', area(390, 520, { top: 59 })],
  ['the phone turned', area(844, 260, { left: 0, top: 0 })],
];
const FRAMES: readonly Size[] = [{ width: 40, height: 40 }, HD, { width: 1080, height: 1920 }, { width: 16_000, height: 9000 }];
const SCALES = [0.1, 0.25, 0.3333333, 0.5, 1, 1.5, 3, 8];
/** A row of numbers that is the same at every run. */
function* numbers(seed: number): Generator<number> {
  for (let n = seed; ; ) {
    n = (n * 48_271) % 2_147_483_647;
    yield n / 2_147_483_647;
  }
}

test('there and back: a place on the page is the very unit it stands on, and that unit the very place', () => {
  for (const [what, a] of AREAS)
    for (const frame of FRAMES)
      for (const scale of SCALES)
        for (const middle of [{ x: 0.5, y: 0.5 }, { x: 0.13, y: 0.87 }]) {
          const look = lookOf({ zoom: scale / fitScale(frame, a), ...middle }, frame, a);
          const said = `${what}, ${frame.width} × ${frame.height} at ${scale}`;
          assert.ok(near(look.scale, scale), said);
          for (const [x, y] of [[0, 0], [1, 1], [frame.width, frame.height], [Math.round(frame.width / 3), 7], [-250, 0.25]] as const) {
            const page = toPage(toPixels({ x, y }, look), a);
            const back = toUnits(fromPage(page, a), look);
            // Whole and quarter units are the very numbers they were.
            assert.deepEqual({ x: clean(back.x), y: clean(back.y) }, { x, y }, said);
          }
          for (const at of [{ x: a.left, y: a.top }, { x: a.left + 311.6, y: a.top + 97.2 }]) assert.ok(close(toPage(toPixels(toUnits(fromPage(at, a), look), look), a), at, 1e-7), said);
        }
});

test('a view and the look it gives are one thing told two ways', () => {
  for (const [what, a] of AREAS)
    for (const frame of FRAMES)
      for (const view of [FIT, { zoom: 1.7, x: 0.5, y: 0.31 }, { zoom: 2.25, x: 0.625, y: 0.4 }]) assert.deepEqual(viewOf(lookOf(view, frame, a), frame, a), view, what);
});

test('fitted: the largest that leaves the air round the frame, never above its own size, and in the middle', () => {
  assert.equal(fitScale(HD, DESK), (1000 - 48) / 1920);
  assert.equal(fitScale({ width: 1080, height: 1920 }, DESK), (600 - 56) / 1920);
  assert.equal(fitScale({ width: 400, height: 300 }, DESK), 1);
  const look = lookOf(FIT, HD, DESK);
  assert.deepEqual([look.x, clean(look.y)], [AIR.x, clean((600 - 1080 * look.scale) / 2)]);
  // A small area keeps half of itself for the frame, and one that is not measured yet has a scale all the same.
  assert.equal(fitScale({ width: 100, height: 10 }, area(60, 600)), 0.3);
  assert.equal(fitScale(HD, area(0, 0)), 1);
  assert.equal(fitScale({ width: Number.NaN, height: 10 }, DESK), 1);
});

test('at least 48 pixels of the frame stay in view, and at fit or smaller it is in the middle', () => {
  const fit = fitScale(HD, DESK);
  for (const zoom of [1.5, 2, 5, 8 / fit])
    for (const [x, y] of [[-9, -9], [9, 9], [-9, 9]] as const) {
      const look = holdLook(lookOf({ zoom, x, y }, HD, DESK), HD, DESK, LIMITS);
      const [w, h] = [HD.width * look.scale, HD.height * look.scale];
      const seen = { x: Math.min(1000, look.x + w) - Math.max(0, look.x), y: Math.min(600, look.y + h) - Math.max(0, look.y) };
      assert.ok(seen.x >= KEEP - 1e-6 && seen.y >= KEEP - 1e-6, `${zoom} ${x} ${y}: ${seen.x} ${seen.y}`);
      if (zoom >= 2) assert.ok(near(seen.x, KEEP, 1e-6) && near(seen.y, KEEP, 1e-6), 'and no more is asked');
    }
  assert.deepEqual(heldView({ zoom: 1, x: 0.1, y: 0.9 }, HD, DESK, LIMITS), FIT);
  const small = heldView({ zoom: 0.5, x: 0.1, y: 0.9 }, HD, DESK, LIMITS);
  assert.deepEqual([small.x, small.y], [0.5, 0.5]);
  // A frame smaller than what is kept stays whole in view.
  const dot = holdLook(lookOf({ zoom: 1.0001, x: 99, y: 99 }, { width: 20, height: 20 }, DESK), { width: 20, height: 20 }, DESK, LIMITS);
  assert.ok(dot.x >= 0 && dot.y >= 0);
});

test('the limits: 10% to 800%, and a fit outside them is still allowed', () => {
  const at = (scale: number, frame = HD): number => zoomLook(lookOf(FIT, frame, DESK), scale, { x: 500, y: 300 }, frame, DESK, LIMITS).scale;
  assert.deepEqual([at(0.01), at(99)], [0.1, 8]);
  const vast: Size = { width: 16_000, height: 9000 };
  assert.equal(at(0.001, vast), fitScale(vast, DESK));
  assert.deepEqual(heldView({ zoom: Number.NaN, x: Number.NaN, y: 0.5 }, HD, DESK, LIMITS), FIT);
  assert.deepEqual(heldView({ zoom: -3, x: 0.5, y: 0.5 }, HD, DESK, LIMITS), FIT);
  assert.deepEqual(heldView({ zoom: 3, x: Number.NaN, y: Infinity }, HD, DESK, LIMITS), { zoom: 3, x: 0.5, y: 0.5 }, 'a middle that is no number is the middle');
  assert.deepEqual(heldView({ zoom: Infinity, x: 0.5, y: 0.5 }, HD, DESK, LIMITS), FIT);
});

test('zooming keeps the unit under the pointer under it, wherever on the frame it is', () => {
  for (const [what, a] of AREAS)
    for (const frame of FRAMES) {
      const fit = fitScale(frame, a);
      for (const [across, down] of [[0.5, 0.5], [0, 1], [0.97, 0.03]] as const) {
        let look = lookOf(FIT, frame, a);
        const under: Point = { x: frame.width * across, y: frame.height * down };
        const about = toPixels(under, look);
        for (let scale = fit; scale < 8; scale *= 1.07) {
          look = zoomLook(look, scale, about, frame, a, LIMITS);
          assert.ok(close(toPixels(under, look), about, 1e-6), `${what} ${frame.width} at ${scale}`);
        }
      }
    }
});

test('zooming out brings the frame home to the middle with no jump', () => {
  for (const about of [{ x: 40, y: 560 }, { x: 990, y: 5 }]) {
    let look: FramePlace = holdLook(lookOf({ zoom: 6, x: 0.02, y: 0.98 }, HD, DESK), HD, DESK, LIMITS);
    let most = 0;
    for (let n = 0; n < 400; n += 1) {
      const next = zoomLook(look, look.scale * 0.99, about, HD, DESK, LIMITS);
      const moved = Math.hypot(next.x + 960 * next.scale - look.x - 960 * look.scale, next.y + 540 * next.scale - look.y - 540 * look.scale);
      most = Math.max(most, moved);
      look = next;
    }
    assert.ok(most < 70, `the middle never moves ${most} px in one step of a hundredth`);
    assert.ok(near(look.x + 960 * look.scale, 500) && near(look.y + 540 * look.scale, 300));
  }
});

test('panning moves by the very pixels, and stops where the frame would leave', () => {
  const look = lookOf({ zoom: 4, x: 0.5, y: 0.5 }, HD, DESK);
  const moved = panLook(look, 30, -12, HD, DESK, LIMITS);
  assert.deepEqual([clean(moved.x - look.x), clean(moved.y - look.y), moved.scale], [30, -12, look.scale]);
  assert.equal(panLook(look, 1e6, 0, HD, DESK, LIMITS).x, 1000 - KEEP);
  assert.deepEqual(panLook(lookOf(FIT, HD, DESK), 90, 90, HD, DESK, LIMITS), holdLook(lookOf(FIT, HD, DESK), HD, DESK, LIMITS));
});

test('nowhere to go: a fitted frame, and one at the end of its way, which is drawn on a whole pixel', () => {
  const can = (look: FramePlace, dx: number, dy: number): boolean => canPan(look, dx, dy, HD, DESK, LIMITS);
  const fitted = lookOf(FIT, HD, DESK);
  assert.ok(!can(fitted, 1, 1) && !can(restLook(fitted, DESK, 1), -1, 1));
  const large = { scale: 0.777, x: -10, y: -10 };
  assert.ok(can(large, 0.01, 0) && can(large, 0, -0.01), 'the least wheel begins it');
  const end = panLook(large, -1e6, 0, HD, DESK, LIMITS);
  assert.ok(!Number.isInteger(end.x) && !can(end, -5, 0) && !can(restLook(end, DESK, 1), -5, 0), 'on either side of its end');
  assert.ok(can(end, 5, 0) && can(end, -5, 3), 'the other way there is, and down');
});

test('the steps: the next number up or down, fit and the ends among them', () => {
  const walk = (from: number, up: boolean, fit: number, limits = LIMITS): number[] => {
    const steps: number[] = [];
    for (let now = from; ; ) {
      const next = nextScale(now, up, fit, limits);
      if (next === now) return steps;
      steps.push(next);
      now = next;
    }
  };
  assert.deepEqual(walk(0.1, true, 0.31), [0.25, 0.31, 0.5, 0.75, 1, 1.5, 2, 3, 4, 6, 8]);
  assert.deepEqual(walk(8, false, 0.31), [6, 4, 3, 2, 1.5, 1, 0.75, 0.5, 0.31, 0.25, 0.1]);
  // Fitted at 49.6% is read as 50%: it stands for that step, and the press after it says another number.
  const fit = fitScale(HD, DESK);
  assert.equal(percentOf(fit), 50);
  assert.deepEqual([nextScale(fit, true, fit, LIMITS), nextScale(0.75, false, fit, LIMITS), nextScale(fit, false, fit, LIMITS)], [0.75, fit, 0.25]);
  // Between two steps, the one on the side asked for.
  assert.deepEqual([nextScale(1.2, true, fit, LIMITS), nextScale(1.2, false, fit, LIMITS)], [1.5, 1]);
  // A fit under the least is where stepping down ends; limits off the steps are reached.
  assert.deepEqual(walk(0.25, false, 0.06), [0.1, 0.06]);
  assert.deepEqual(walk(0.5, true, 1, { least: 0.2, most: 1.8 }), [0.75, 1, 1.5, 1.8]);
});

test('to the selection: as large as fits with the same air, in the middle, and never past the most', () => {
  const box: Box = { x: 1200, y: 100, w: 400, h: 100 };
  const look = lookAt(box, HD, DESK, LIMITS);
  assert.equal(look.scale, 952 / 400);
  assert.ok(close(toPixels(middleOf(box), look), { x: 500, y: 300 }));
  assert.equal(lookAt({ x: 5, y: 5, w: 1, h: 1 }, HD, DESK, LIMITS).scale, 8);
  assert.equal(lookAt({ x: 900, y: 500, w: 0, h: 0 }, HD, DESK, LIMITS).scale, 8);
  // A turned one by its outline.
  assert.equal(clean(lookAt({ ...box, turn: 90 }, HD, DESK, LIMITS).scale), clean(544 / 400));
  assert.ok(isFitted(lookAt({ x: 0, y: 0, w: 1920, h: 1080 }, HD, DESK, LIMITS), HD, DESK));
});

test('on the way from one view to another a point of the picture stands still, and the end is the very end', () => {
  const from = lookOf(FIT, HD, DESK);
  const about = { x: 700, y: 250 };
  const to = zoomLook(from, 3, about, HD, DESK, LIMITS);
  const still = toUnits(about, from);
  for (const part of [0, 0.2, 0.5, 0.93]) assert.ok(close(toPixels(still, lookBetween(from, to, part)), about, 1e-6), `${part}`);
  assert.equal(clean(lookBetween(from, to, 0.5).scale), clean(Math.sqrt(from.scale * 3)));
  assert.ok(lookBetween(from, to, 1) === to);
  // With no zoom in it, it goes straight.
  assert.deepEqual(lookBetween({ scale: 2, x: 0, y: 10 }, { scale: 2, x: 100, y: -10 }, 0.25), { scale: 2, x: 25, y: 5 });
});

test('another size of the area, or of the frame: fitted stays fitted, any other keeps its true scale and its middle', () => {
  const phone = area(390, 520);
  assert.deepEqual(keepView(FIT, { frame: HD, area: DESK }, { frame: HD, area: phone }, LIMITS), FIT);
  const view = { zoom: 2 / fitScale(HD, DESK), x: 0.4, y: 0.6 };
  const turned = keepView(view, { frame: HD, area: DESK }, { frame: HD, area: area(520, 390) }, LIMITS);
  assert.ok(near(lookOf(turned, HD, area(520, 390)).scale, 2));
  assert.deepEqual([turned.x, turned.y], [0.4, 0.6]);
  const tall: Size = { width: 1080, height: 1920 };
  assert.ok(near(lookOf(keepView(view, { frame: HD, area: DESK }, { frame: tall, area: DESK }, LIMITS), tall, DESK).scale, 2));
});

test('at rest the frame stands on whole pixels of the screen, at any density and in a scaled page', () => {
  for (const [what, a] of AREAS)
    for (const density of [1, 1.25, 1.5, 2, 3]) {
      const look = lookOf({ zoom: 1.37, x: 0.41, y: 0.57 }, HD, a);
      const rest = restLook(look, a, density);
      const corner = toPage(rest, a);
      for (const [at, was, side] of [[corner.x, look.x - rest.x, a.scaleX], [corner.y, look.y - rest.y, a.scaleY]] as const) {
        assert.ok(near(at * density, Math.round(at * density), 1e-6), `${what} at ${density}`);
        assert.ok(Math.abs(was * side) <= 0.5 / density + 1e-9, 'half a pixel at most');
      }
      assert.equal(rest.scale, look.scale);
    }
});

test('a box’s corners, its bounds and a point in its own axes, exact at every right angle', () => {
  const box: Box = { x: 100, y: 200, w: 300, h: 10 };
  assert.deepEqual(cornersOf({ ...box, turn: 90 }), [{ x: 255, y: 55 }, { x: 255, y: 355 }, { x: 245, y: 355 }, { x: 245, y: 55 }]);
  for (const turn of [90, -90, 270, 450]) assert.deepEqual(boundsOf([{ ...box, turn }]), { x: 245, y: 55, w: 10, h: 300 }, `${turn}`);
  for (const turn of [0, 180, -180, 360, 720]) assert.deepEqual(boundsOf([{ ...box, turn }]), { x: 100, y: 200, w: 300, h: 10 }, `${turn}`);
  assert.equal(boundsOf([]), null);
  assert.deepEqual(boundsOf([{ x: 0.1, y: 0.2, w: 0.2, h: 0.1 }, { x: 5, y: -5, w: 0, h: 0 }]), { x: 0.1, y: -5, w: 4.9, h: 5.3 });
  for (let turn = -400; turn <= 400; turn += 7.5) {
    const own = intoBox(turnPoint({ x: 390, y: 202 }, middleOf(box), turn), { ...box, turn });
    assert.ok(close(own, { x: 140, y: -3 }), `${turn}`);
  }
});

test('how far a point is from a box, turned with it', () => {
  const thin: Box = { x: 0, y: 0, w: 100, h: 1, turn: 90 };
  assert.equal(distanceTo({ x: 50, y: 40 }, thin), 0);
  assert.equal(clean(distanceTo({ x: 54.5, y: 40 }, thin)), 4);
  assert.equal(distanceTo({ x: 13, y: 14 }, { x: 0, y: 0, w: 10, h: 10 }), 5);
});

test('two boxes overlap when a part is shared, turned or not: against points of one looked for in the other', () => {
  const next = numbers(7);
  const n = (from: number, to: number): number => from + (to - from) * (next.next().value as number);
  const box = (): Box => ({ x: n(-60, 60), y: n(-60, 60), w: n(1, 70), h: n(1, 70), turn: n(-180, 180) });
  const seen = [0, 0];
  for (let i = 0; i < 400; i += 1) {
    const [a, b] = [box(), box()];
    let shared = false;
    for (let across = 0; across <= 40; across += 1)
      for (let down = 0; down <= 40 && !shared; down += 1) shared = distanceTo(turnPoint({ x: a.x + (a.w * across) / 40, y: a.y + (a.h * down) / 40 }, middleOf(a), a.turn!), b) === 0;
    // A grid of points can miss a sliver of a corner; it can never find what is not there.
    if (shared) assert.ok(boxesOverlap(a, b) && boxesOverlap(b, a), JSON.stringify([a, b]));
    else if (boxesOverlap(a, b)) assert.ok(boxesOverlap(b, a) && !boxHolds(a, b) && !boxHolds(b, a), JSON.stringify([a, b]));
    seen[shared ? 1 : 0]! += 1;
  }
  assert.ok(seen[0]! > 60 && seen[1]! > 60, 'both were met');
  assert.equal(boxesOverlap({ x: 0, y: 0, w: 10, h: 10 }, { x: 10, y: 0, w: 5, h: 5 }), false, 'two that meet at an edge share nothing');
  assert.equal(boxesOverlap({ x: 0, y: 0, w: 10, h: 10 }, { x: 5, y: -5, w: 0, h: 90 }), true, 'a line through it');
  // Upright bounds that meet while the outlines do not.
  assert.equal(boxesOverlap({ x: 0, y: 0, w: 100, h: 100, turn: 45 }, { x: -20, y: -20, w: 30, h: 30 }), false);
});

test('a box holds another when every corner of it is inside', () => {
  const frame: Box = { x: 0, y: 0, w: 100, h: 100 };
  assert.equal(boxHolds(frame, { x: 0, y: 0, w: 100, h: 100 }), true, 'one as large as itself');
  assert.equal(boxHolds(frame, { x: 0, y: 0, w: 100, h: 100, turn: 1 }), false);
  assert.equal(boxHolds(frame, { x: 25, y: 25, w: 50, h: 50, turn: 45 }), true);
  assert.equal(boxHolds({ ...frame, turn: 45 }, { x: 0, y: 0, w: 20, h: 20 }), false);
});

test('a thing in a turned group, three deep: out into the frame and back into the group it came from', () => {
  const groups: readonly Box[] = [{ x: 300, y: 120, w: 800, h: 600, turn: 30 }, { x: 40, y: 60, w: 400, h: 300, turn: -75 }, { x: 10, y: 20, w: 200, h: 90, turn: 200 }];
  const own: Box = { x: 12, y: 34, w: 56, h: 7, turn: 15 };
  let box = own;
  for (const group of [...groups].reverse()) box = outOfGroup(box, group);
  assert.equal(box.turn, 170);
  // The very spot a point of it is at, turned about each group in its own time.
  let corner = turnPoint({ x: own.x, y: own.y }, middleOf(own), own.turn!);
  for (const group of [...groups].reverse()) corner = turnPoint({ x: group.x + corner.x, y: group.y + corner.y }, middleOf(group), group.turn!);
  assert.ok(close(cornersOf(box)[0], corner, 1e-7));
  for (const group of groups) box = intoGroup(box, group);
  const back = Object.fromEntries(Object.entries(box).map(([key, value]) => [key, Math.round(value * 1e7) / 1e7]));
  assert.deepEqual(back, own);
  // One that is not turned says nothing of a turn.
  assert.deepEqual(outOfGroup({ x: 1, y: 2, w: 3, h: 4 }, { x: 10, y: 20, w: 100, h: 100 }), { x: 11, y: 22, w: 3, h: 4 });
  assert.ok(!('turn' in intoGroup({ x: 1, y: 2, w: 3, h: 4, turn: 30 }, { x: 0, y: 0, w: 9, h: 9, turn: 30 })));
});

test('a selection told in shares of the frame is the same box in a frame of any size', () => {
  const box: Box = { x: 123, y: 45.25, w: 541, h: 406, turn: -8 };
  assert.deepEqual(boxFromShares(boxToShares(box, HD), HD), box);
  assert.deepEqual(boxFromShares(JSON.parse(JSON.stringify(boxToShares(box, HD))) as Box, { width: 960, height: 540 }), { x: 61.5, y: 22.625, w: 270.5, h: 203, turn: -8 });
  assert.deepEqual(boxToShares({ x: 0, y: 0, w: 1920, h: 1080 }, HD), { x: 0, y: 0, w: 1, h: 1 });
});
