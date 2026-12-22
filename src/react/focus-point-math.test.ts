// The sums of Focus: the point stays in the crop, the crop in the picture and never under the least; what a corner, the
// body and ⇧ do; what a box of another shape keeps.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { edgesTo, isCropped, keptBox, leastOf, moveSpot, placeNames, pointTo, shapeName, standing, STEP, wellOf, CORNERS, type Crop, type FocusValue, type NamedBox, type Spot } from './focus-point-math.ts';

const LEAST = 0.1;
const CROP: Crop = { left: 0.2, top: 0.2, right: 0.8, bottom: 0.6 };
const near = (a: number, b: number): boolean => Math.abs(a - b) < 2e-6;

test('keptBox: a square of a 16:9 picture has its full height, the point as near its middle as fits', () => {
  const wide = 9 / 16;
  const box = keptBox({ x: 0.62, y: 0.38, crop: null }, 16 / 9, 1);
  assert.deepEqual([box.top, box.bottom], [0, 1]);
  assert.ok(near(box.right - box.left, wide));
  assert.ok(near((box.left + box.right) / 2, 0.62));
  const right = keptBox({ x: 1, y: 0.38 }, 16 / 9, 1);
  assert.ok(near(right.right, 1) && near(right.left, 1 - wide), 'at the far right it stays at the edge');
});

test('keptBox stays inside the crop, whatever the shapes, and as large as fits', () => {
  for (const picture of [0.4, 1, 16 / 9, 4])
    for (const shape of [0.2, 9 / 16, 1, 2, 7])
      for (const [x, y] of [[0, 0], [0.5, 0.3], [1, 1]] as const) {
        const box = keptBox({ x, y, crop: CROP }, picture, shape);
        const what = `${picture} ${shape} ${x}`;
        assert.ok(box.left >= CROP.left - 2e-6 && box.right <= CROP.right + 2e-6 && box.top >= CROP.top - 2e-6 && box.bottom <= CROP.bottom + 2e-6, what);
        const [w, t] = [box.right - box.left, box.bottom - box.top];
        assert.ok(Math.abs((w * picture) / t - shape) < shape * 1e-3, `${what}: its own shape`);
        assert.ok(near(w, 0.6) || near(t, 0.4), `${what}: it fills one side of the crop`);
      }
  assert.deepEqual(keptBox({ x: 0.5, y: 0.5, crop: CROP }, 1, Number.NaN), CROP);
});

test('a crop carried past the point carries the point to its nearest edge', () => {
  const v: FocusValue = { x: 0.3, y: 0.3, crop: CROP };
  assert.deepEqual(moveSpot(v, 'left-top', 0.2, 0.2, LEAST), { x: 0.4, y: 0.4, crop: { ...CROP, left: 0.4, top: 0.4 } });
  assert.deepEqual(moveSpot(v, 'crop', 0.2, 0, LEAST), { x: 0.4, y: 0.3, crop: { left: 0.4, top: 0.2, right: 1, bottom: 0.6 } });
  assert.deepEqual(moveSpot(v, 'crop', 9, 9, LEAST).crop, { left: 0.4, top: 0.6, right: 1, bottom: 1 }, 'held in the picture, its size kept');
});

test('a corner holds the least of each side, and the picture’s edges', () => {
  for (const corner of CORNERS)
    for (const [dx, dy] of [[3, 3], [-3, -3], [3, -3], [-3, 3]] as const)
      for (const shape of [false, true]) {
        const { x, y, crop } = moveSpot({ x: 0.5, y: 0.5, crop: CROP }, corner, dx, dy, LEAST, shape);
        const c = crop ?? { left: 0, top: 0, right: 1, bottom: 1 };
        const what = `${corner} ${dx} ${dy} ${shape}`;
        assert.ok(c.right - c.left >= LEAST - 2e-6 && c.bottom - c.top >= LEAST - 2e-6, what);
        assert.ok(c.left >= 0 && c.top >= 0 && c.right <= 1 && c.bottom <= 1, what);
        assert.ok(x >= c.left && x <= c.right && y >= c.top && y <= c.bottom, `${what}: the point inside`);
        if (shape) assert.ok(Math.abs((c.right - c.left) / (c.bottom - c.top) - 1.5) < 1e-3, `${what}: the shape kept`);
      }
});

test('⇧ keeps the crop’s shape about the corner across, by the way it was pulled further', () => {
  const v: FocusValue = { x: 0.5, y: 0.4, crop: CROP };
  const c = moveSpot(v, 'right-bottom', -0.3, 0.01, LEAST, true).crop!;
  assert.deepEqual([c.left, c.top], [CROP.left, CROP.top]);
  assert.ok(near(c.right, 0.5) && near(c.bottom, 0.4));
});

test('no crop is the whole picture: a corner pulled in makes one, pulled back out there is none again', () => {
  const none: FocusValue = { x: 0.5, y: 0.5, crop: null };
  const made = moveSpot(none, 'right-bottom', -0.25, 0, LEAST);
  assert.deepEqual(made.crop, { left: 0, top: 0, right: 0.75, bottom: 1 });
  assert.equal(moveSpot(made, 'right-bottom', 0.5, 0, LEAST).crop, null);
  assert.ok(moveSpot(none, 'right-bottom', 0.5, 0.5, LEAST) === none, 'what moves nothing is the very value');
  assert.ok(moveSpot(none, 'crop', 0.5, 0.5, LEAST) === none);
});

test('what is not touched keeps its writing: the crop as given while the point moves, and other fields', () => {
  const v = { x: 0.5, y: 0.123456789, crop: { left: 0.1234567, top: 0, right: 1, bottom: 1 }, note: 'kept' } as FocusValue & { note: string };
  const next = pointTo(v, 0.7, v.y, LEAST) as typeof v;
  assert.ok(next.crop === v.crop);
  assert.equal(next.note, 'kept');
  // One that cannot be drawn as it was written is written as it is drawn, with the first thing that moves.
  const swapped = pointTo({ x: 0.45, y: 0.55, crop: { left: 0.83, top: 0, right: 0.27, bottom: 1 } }, 0.65, 0.55, LEAST);
  assert.deepEqual(swapped, { x: 0.65, y: 0.55, crop: { left: 0.27, top: 0, right: 0.83, bottom: 1 } });
  assert.equal(pointTo({ x: 0.45, y: 0.55, crop: { left: Number.NaN, top: 0, right: 1, bottom: 1 } }, 0.65, 0.55, LEAST).crop, null);
  assert.ok(!('crop' in pointTo({ x: 0.1, y: 0.1 }, 0.2, 0.1, LEAST)));
});

test('a value given out of order is drawn in it: ends swapped, too narrow, out of the picture, not a number', () => {
  const s = standing({ x: 4, y: Number.NaN, crop: { left: 0.9, top: -1, right: 0.3, bottom: 0.02 } }, LEAST);
  assert.deepEqual(s, { x: 0.9, y: 0.1, crop: { left: 0.3, top: 0, right: 0.9, bottom: 0.1 } });
  assert.deepEqual(standing({ x: 0.5, y: 0.5, crop: { left: 0.99, top: 0, right: 1, bottom: 1 } }, LEAST).crop.left, 0.9);
});

test('an edge set by its number stops where the least is left', () => {
  const v: FocusValue = { x: 0.5, y: 0.5, crop: CROP };
  assert.equal(edgesTo(v, { left: 0.95 }, LEAST).crop!.left, 0.7);
  assert.equal(edgesTo(v, { bottom: 0 }, LEAST).crop!.bottom, 0.3);
});

test('a shape’s name, as people write it', () => {
  for (const [ratio, name] of [[1, '1:1'], [16 / 9, '16:9'], [9 / 16, '9:16'], [4 / 5, '4:5'], [1.5, '3:2'], [1.91, '1.91:1'], [2.35, '2.35:1'], [0.47, '1:2.13']] as const) assert.equal(shapeName(ratio), name);
});

test('a picture wider than 16:9 stands across the middle of a 16:9 well; any other fills a well of its own shape', () => {
  assert.deepEqual(wellOf(0.5), { ratio: 0.5, top: 0, height: 1 });
  const wide = wellOf(32 / 9);
  assert.deepEqual([wide.ratio, wide.top, wide.height], [16 / 9, 0.25, 0.5]);
  assert.equal(wellOf(0).ratio, 16 / 9);
});

test('the least a crop keeps is never under one step, however little is asked for, nor over the whole', () => {
  assert.deepEqual([undefined, 0.3, 0, -1, 0.001, 5, Number.NaN, Infinity].map(leastOf), [0.1, 0.3, STEP, STEP, STEP, 1, 0.1, 0.1]);
  const nothing = moveSpot({ x: 0.5, y: 0.5, crop: CROP }, 'right-bottom', -1, -1, 0);
  const { left, top, right, bottom } = nothing.crop!;
  assert.ok(near(right - left, STEP) && near(bottom - top, STEP), 'a corner pulled over the one across');
  const grown = moveSpot(nothing, 'right-bottom', 0.3, 0.1, 0, true).crop!;
  assert.ok(near(grown.right - grown.left, 0.31) && near(grown.bottom - grown.top, 0.31), 'and with ⇧ out again, in its shape');
  assert.equal(edgesTo({ x: 0.5, y: 0.5, crop: CROP }, { left: 0.8 }, 0).crop!.left, 0.79);
  // A crop given as nothing is one step wide in what is drawn, and in what a box of another shape keeps of it.
  const given: FocusValue = { x: 0.4, y: 0.4, crop: { left: 0.4, top: 0.4, right: 0.4, bottom: 0.4 } };
  const kept = keptBox(given, 1, 1);
  assert.ok(near(kept.right - kept.left, STEP) && near(kept.bottom - kept.top, STEP));
});

/** Numbers that go round the same way every time. */
function numbers(seed: number): () => number {
  let n = seed;
  return () => {
    n = (n * 1103515245 + 12345) % 2147483648;
    return n / 2147483648;
  };
}

test('whatever is given and however it is moved, no number that comes out is missing, and the crop and the point stay in their places', () => {
  const next = numbers(7);
  const pick = <T,>(from: readonly T[]): T => from[Math.floor(next() * from.length)]!;
  const odd = (): number => pick([0, 1, 0.5, -1, 2, Number.NaN, Infinity, -Infinity, undefined as unknown as number, next(), next(), next()]);
  const spots: readonly Spot[] = ['point', 'crop', ...CORNERS];
  for (let i = 0; i < 20000; i += 1) {
    const least = pick([0, 0, -1, STEP, 0.1, 0.5, 1, 3, Number.NaN]);
    const start: FocusValue = { x: odd(), y: odd(), crop: pick([null, undefined, {} as Crop, { left: odd(), top: odd(), right: odd(), bottom: odd() }]) as Crop | null };
    let value = start;
    for (let step = 0; step < 3; step += 1) value = moveSpot(value, pick(spots), (next() - 0.5) * 3, (next() - 0.5) * 3, least, next() < 0.5);
    value = pick([value, pointTo(value, odd(), odd(), least), edgesTo(value, { left: next(), bottom: next() }, least)]);
    const box = keptBox(value, pick([1, 16 / 9, 0.2, 0, Number.NaN, Infinity]), pick([1, 9 / 16, 30, 0, Number.NaN]));
    const what = JSON.stringify([start, least, value, box]);
    const { x, y, crop } = standing(value, least);
    assert.ok([x, y, ...Object.values(crop), ...Object.values(box)].every(Number.isFinite), what);
    if (value === start) continue;
    assert.ok([value.x, value.y, ...Object.values(value.crop ?? {})].every(Number.isFinite), what);
    if (!isCropped(value, least)) continue;
    const c = value.crop!;
    const room = leastOf(least) - 2e-6;
    assert.ok(c.left >= 0 && c.top >= 0 && c.right <= 1 && c.bottom <= 1 && c.right - c.left >= room && c.bottom - c.top >= room, what);
    assert.ok(value.x >= c.left && value.x <= c.right && value.y >= c.top && value.y <= c.bottom, what);
  }
});

const NAME = { width: 30, height: 14 };
const boxAt = (left: number, top: number, right: number): NamedBox => ({ left, top, right, ...NAME });

test('the names of the kept boxes stand just inside them; of two that would lie on each other the lower one steps aside, along its box or under', () => {
  assert.deepEqual(placeNames([]), []);
  assert.deepEqual(placeNames([boxAt(0, 0, 200), boxAt(60, 0, 140)]), [{ along: 3, down: 3 }, { along: 3, down: 3 }], 'clear of each other, neither moves');
  assert.deepEqual(placeNames([boxAt(10, 8, 200), boxAt(0, 0, 220)]), [{ along: 25, down: 3 }, { along: 3, down: 3 }], 'the one lower down, whichever comes first');
  assert.deepEqual(placeNames([boxAt(0, 0, 200), boxAt(10, 0, 190)]), [{ along: 3, down: 3 }, { along: 25, down: 3 }], 'as high: the later');
  assert.deepEqual(placeNames([boxAt(0, 0, 200), boxAt(10, 0, 60)]), [{ along: 3, down: 3 }, { along: 3, down: 19 }], 'with no room beside it in its box, under it');
  // The page read from the right: from the box's other side, and away the other way.
  assert.deepEqual(placeNames([boxAt(0, 0, 200), boxAt(10, 0, 190)], true), [{ along: 3, down: 3 }, { along: 25, down: 3 }]);
});

test('however many boxes start close, in either direction no two names lie on each other', () => {
  const next = numbers(3);
  for (let i = 0; i < 3000; i += 1) {
    const rtl = next() < 0.5;
    const boxes = Array.from({ length: 1 + Math.floor(next() * 6) }, () => {
      const left = next() * 40;
      return { left, top: next() * 30, right: left + 20 + next() * 260, width: 18 + next() * 30, height: 14 };
    });
    const rects = placeNames(boxes, rtl).map(({ along, down }, n) => {
      const box = boxes[n]!;
      const left = rtl ? box.right - along - box.width : box.left + along;
      return { left, top: box.top + down, right: left + box.width, bottom: box.top + down + box.height };
    });
    rects.forEach((a, n) => rects.slice(n + 1).forEach((b) => assert.ok(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top, JSON.stringify([boxes, rects]))));
  }
});
