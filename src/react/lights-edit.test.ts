// What Lights does to its value, worked out without React: the mirror, the tools, the limits, angles kept in
// (−180, 180], a gesture that came back where it began, and the stage the picture shows (its room, its tenths, its
// reach).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { frameToLights, lightAt, lightsToFrame, outlineOf, type Light, type LightsValue } from '../lights/field.ts';
import { addLight, changedPaths, deleteLights, duplicateLights, fourPlaces, fromStage, lightInLimits, mirrorLights, moveLights, OUTLINE_POINTS, outlinePoints, reorderLight, sameValue, shiftSpan, spreadLights, stageOf, toStage, wholeInLimits, wrapDegrees } from './lights-edit.ts';

const value = (more: Partial<LightsValue> = {}): LightsValue => ({
  zoom: 1,
  x: 0,
  y: 0,
  turn: 0,
  edge: 2,
  aspect: 16 / 9,
  reading: 'sequence',
  sequence: [
    [0, '#000000'],
    [1, '#ffffff'],
  ],
  lights: [{ id: 'a', x: 0.8, y: 0.5, rx: 0.4, ry: 0.2, angle: 30, strength: 1 }],
  ...more,
});

test('mirror: the mirror image of each light, so the field at a place is the field at its mirror before', () => {
  const v = value({ lights: [{ id: 'a', x: 0.5, y: 0.4, rx: 0.4, ry: 0.15, angle: 30, strength: 1, bend: 1.2, sBend: 2 }] });
  const m = mirrorLights(v, ['a']);
  const l = m.lights[0]!;
  assert.deepEqual([l.x, l.angle, l.bend, l.sBend], [Math.round((16 / 9 - 0.5) * 1e4) / 1e4, 150, 1.2, -2]);
  for (const p of [{ x: 0.3, y: 0.35 }, { x: 0.7, y: 0.5 }, { x: 0.45, y: 0.55 }]) {
    const before = lightAt(v.lights[0]!, 2, p);
    const after = lightAt(l, 2, { x: v.aspect - p.x, y: p.y });
    assert.ok(Math.abs(before - after) < 1e-3, `${before} ${after}`);
  }
  assert.equal(mirrorLights(v, []).lights[0]!.angle, 30, 'none named: none changed (the control names the free lights)');
});

/** The furthest a chord of the outline lies from its curve, in pixels: read at seven places over each chord. */
function sagOf(light: Light, radii: number, unit: number, points: number): number {
  const ends = outlineOf(light, radii, points);
  const fine = outlineOf(light, radii, points * 8);
  let far = 0;
  fine.forEach((p, i) => {
    const a = ends[Math.floor(i / 8)]!;
    const b = ends[(Math.floor(i / 8) + 1) % points]!;
    const [dx, dy] = [b.x - a.x, b.y - a.y];
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    far = Math.max(far, Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t));
  });
  return far * unit;
}

test('an outline has as many points as its size on the page asks for: no chord a quarter of a pixel from its curve, bent or not', () => {
  const plain: Light = { id: 'a', x: 0.8, y: 0.5, rx: 0.5, ry: 0.5, angle: 0, strength: 1 };
  const shapes: Light[] = [plain, { ...plain, rx: 0.9, ry: 0.1, angle: 30 }, { ...plain, rx: 0.1, ry: 0.4, bend: 1.5 }, { ...plain, rx: 0.2, ry: 0.4, bend: -1, sBend: 3 }];
  for (const unit of [100, 400, 1080, 2160])
    for (const radii of [1, 2])
      for (const light of shapes) {
        const points = outlinePoints(light, radii, unit);
        const said = `${points} points, ${radii} radii, ${unit} px a unit, ${JSON.stringify(light)}`;
        assert.ok(points < OUTLINE_POINTS.most, said);
        // Its ends are written to a tenth of a pixel: up to 0.07 more.
        assert.ok(sagOf(light, radii, unit, points) < 0.25 - 0.07, `${sagOf(light, radii, unit, points).toFixed(3)} px, ${said}`);
      }
  assert.ok(sagOf(plain, 2, 1080, 64) > 1, 'with 64 whatever its size, the corners of a large one were seen');
  assert.ok(outlinePoints(plain, 1, 1080) > outlinePoints(plain, 1, 300));
});

test('an outline’s points are never fewer than the least nor more than the most, whatever a light holds', () => {
  const light: Light = { id: 'a', x: 0, y: 0, rx: 4, ry: 4, angle: 0, strength: 1, bend: 10, sBend: 30 };
  assert.deepEqual([outlinePoints({ ...light, rx: 0.01, ry: 0.01 }, 1, 200), outlinePoints(light, 2, 4000), outlinePoints({ ...light, rx: Number.NaN }, 1, 400)], [OUTLINE_POINTS.least, OUTLINE_POINTS.most, OUTLINE_POINTS.least]);
});

test('tools: add, duplicate (0.06 down and across, new ids), delete never the last, spread, reorder by id', () => {
  const v = value({ lights: [{ id: 'a', x: 0.2, y: 0.2, rx: 0.3, ry: 0.2, angle: 0, strength: 1 }, { id: 'b', x: 0.9, y: 0.1, rx: 0.3, ry: 0.2, angle: 0, strength: 1 }, { id: 'c', x: 1.6, y: 0.8, rx: 0.3, ry: 0.2, angle: 0, strength: 1 }] });
  const added = addLight(v, { x: 0.5, y: 0.5 }, 'n');
  assert.deepEqual(added.lights.at(-1), { id: 'n', x: 0.5, y: 0.5, rx: 0.3, ry: 0.18, angle: 0, strength: 0.6, colour: '#ffffff' });
  let n = 0;
  const copied = duplicateLights(v, ['a', 'c'], () => `copy${(n += 1)}`);
  assert.deepEqual(copied.ids, ['copy1', 'copy2']);
  assert.deepEqual([copied.value.lights[3]!.x, copied.value.lights[3]!.y], [0.26, 0.26]);
  assert.equal(deleteLights(v, ['a', 'b', 'c']), null, 'never the last');
  assert.deepEqual(deleteLights(v, ['b'])!.lights.map((l) => l.id), ['a', 'c']);
  const spread = spreadLights(v, ['a', 'b', 'c'])!;
  assert.deepEqual([spread.lights[1]!.x, spread.lights[1]!.y], [0.9, 0.5]);
  assert.equal(spreadLights(v, ['a', 'b']), null, 'three or more');
  assert.deepEqual(reorderLight(v, 'c', -1)!.lights.map((l) => l.id), ['a', 'c', 'b']);
  assert.equal(reorderLight(v, 'a', -1), null);
});

test('a light is held inside its limits and its angle in (−180, 180]', () => {
  const l = lightInLimits({ id: 'a', x: 99, y: -99, rx: 0, ry: 9, angle: 540, strength: 7 }, 16 / 9);
  assert.deepEqual([l.x, l.y, l.rx, l.ry, l.angle, l.strength], [Math.round((16 / 9 + 4) * 1e4) / 1e4, -4, 0.01, 4, 180, 2]);
});

test('the picture’s stage holds the frame and every light’s middle with room, on tenths, at the box’s ratio', () => {
  const v = value();
  const plane = stageOf(v, 16 / 9, 16 / 9);
  assert.ok(Math.abs((plane.right - plane.left) / (plane.bottom - plane.top) - 16 / 9) < 1e-9);
  assert.ok(plane.left <= -0.1 && plane.top <= -0.1 && plane.right >= 16 / 9 + 0.1 && plane.bottom >= 1.1);
  const far = value({ lights: [{ id: 'a', x: 2.6, y: 0.5, rx: 0.3, ry: 0.2, angle: 0, strength: 1 }] });
  const wide = stageOf(far, 16 / 9, 16 / 9);
  const s = toStage(far, 16 / 9, wide, { x: 2.6, y: 0.5 });
  assert.ok(s.x > 0 && s.x < 1, 'a light past the frame is still on the picture');
  const back = fromStage(far, 16 / 9, wide, s);
  assert.ok(Math.abs(back.x - 2.6) < 1e-9 && Math.abs(back.y - 0.5) < 1e-9);
  // A small move does not change the plane.
  const nudged = value({ lights: [{ ...v.lights[0]!, x: v.lights[0]!.x + 0.01 }] });
  assert.deepEqual(stageOf(nudged, 16 / 9, 16 / 9), plane);
});


test('angles are kept in (−180, 180] and numbers to four decimals, never −0', () => {
  assert.deepEqual([540, -180, 181, -181, 0, 359.99999].map(wrapDegrees), [180, 180, -179, 179, 0, 0]);
  assert.deepEqual([fourPlaces(0.123456), fourPlaces(-0.00001)], [0.1235, 0]);
  assert.ok(!Object.is(fourPlaces(-0.00001), -0));
});

test('a value that came back where it began is the same value; one number changed is not', () => {
  const v = value();
  assert.ok(sameValue(v, { ...v, lights: v.lights.map((l) => ({ ...l })) }));
  assert.ok(!sameValue(v, { ...v, lights: [{ ...v.lights[0]!, x: 0.81 }] }));
  assert.ok(!sameValue(v, { ...v, zoom: 1.1 }));
});

test('the stage reaches at most half a frame past each edge: a light further out is not given more room', () => {
  const far = value({ lights: [{ id: 'a', x: 10, y: 0.5, rx: 0.3, ry: 0.2, angle: 0, strength: 1 }] });
  const stage = stageOf(far, 16 / 9, 16 / 9);
  assert.ok(stage.right <= (16 / 9) * 1.5 + 0.1 + 1e-9, `right ${stage.right}`);
  assert.ok(toStage(far, 16 / 9, stage, far.lights[0]!).x > 1, 'drawn at the edge as a ring');
});

/** Whether the rule holds: the frame's middle inside the arrangement, or the arrangement's middle inside the frame. */
function ruleHolds(v: LightsValue, ratio: number, slack = 2e-3): boolean {
  const m = frameToLights(v, ratio, { x: 0.5, y: 0.5 });
  const inside = m.x >= -slack && m.x <= v.aspect + slack && m.y >= -slack && m.y <= 1 + slack;
  return inside || (Math.abs(v.x) <= 0.5 + slack && Math.abs(v.y) <= 0.5 + slack);
}

/** How many of 41 × 41 places spread over the frame fall inside the arrangement. */
function covered(v: LightsValue, ratio: number): number {
  let n = 0;
  for (let i = 0; i <= 40; i += 1)
    for (let j = 0; j <= 40; j += 1) {
      const p = frameToLights(v, ratio, { x: i / 40, y: j / 40 });
      if (p.x >= 0 && p.x <= v.aspect && p.y >= 0 && p.y <= 1) n += 1;
    }
  return n;
}

test('the shift’s limit follows the zoom: at every zoom, turn and aspect part of the arrangement stays in the frame', () => {
  // A steady stream of numbers, the same on every run.
  let seed = 7;
  const next = (): number => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  for (let k = 0; k < 400; k += 1) {
    const ratio = [16 / 9, 1, 9 / 16, 2.4][k % 4]!;
    const asked = value({
      aspect: 0.25 + next() * 3.75,
      zoom: 0.3 + next() * 2.7,
      turn: next() * 360 - 180,
      x: (next() - 0.5) * 12,
      y: (next() - 0.5) * 12,
    });
    const held = wholeInLimits(asked, ratio);
    assert.ok(ruleHolds(held, ratio), `${k}: ${JSON.stringify([ratio, held.aspect, held.zoom, held.turn, held.x, held.y])}`);
    assert.ok(covered(held, ratio) > 0, `${k}: the frame is not empty`);
    // Held again, it stays where it is: the limit is a place, not a pull.
    const again = wholeInLimits(held, ratio);
    assert.deepEqual([again.x, again.y], [held.x, held.y]);
  }
  // A shift inside the limit is never moved.
  const small = value({ zoom: 0.5, turn: 30, x: 0.2, y: -0.3 });
  assert.deepEqual([wholeInLimits(small, 16 / 9).x, wholeInLimits(small, 16 / 9).y], [0.2, -0.3]);
});

test('the shift’s limit at zoom 1 is where the arrangement’s edge meets the frame’s middle; it grows with the zoom', () => {
  const ratio = 16 / 9;
  // The review's case: at zoom 1 a shift of 1.5 left the frame empty. It now stops at 0.5.
  const one = wholeInLimits(value({ zoom: 1, x: 1.5 }), ratio);
  assert.equal(one.x, 0.5);
  assert.ok(covered(one, ratio) > 0);
  assert.ok(covered(value({ zoom: 1, x: 1.5 }), ratio) === 0, 'where it was allowed to go before: nothing in the frame');
  // Zoomed in, the arrangement's far edge can be brought to the frame's middle: three times as far at zoom 3.
  assert.equal(wholeInLimits(value({ zoom: 3, x: 9 }), ratio).x, 1.5);
  assert.equal(wholeInLimits(value({ zoom: 2, y: -9 }), ratio).y, -1);
  // Zoomed out under the frame, its middle may still go to the frame's edge, never past it.
  assert.deepEqual([wholeInLimits(value({ zoom: 0.3, x: 9, y: 9 }), ratio).x, wholeInLimits(value({ zoom: 0.3, x: 9, y: 9 }), ratio).y], [0.5, 0.5]);
  // The rows' spans say the same.
  assert.deepEqual(shiftSpan(value({ zoom: 1 }), ratio, 'x'), [-0.5, 0.5]);
  assert.deepEqual(shiftSpan(value({ zoom: 3 }), ratio, 'x').map((n) => Math.round(n * 1e9) / 1e9), [-1.5, 1.5]);
  assert.deepEqual(shiftSpan(value({ zoom: 0.3 }), ratio, 'y'), [-0.5, 0.5]);
  // At either end of a span, turned, the rule holds and nothing is moved.
  for (const turn of [0, 30, 90, -135]) {
    const v = value({ zoom: 2.2, turn, y: 0.4, aspect: 1.2 });
    const [lo, hi] = shiftSpan(v, ratio, 'x');
    for (const x of [lo, hi]) {
      const held = wholeInLimits({ ...v, x }, ratio);
      assert.ok(Math.abs(held.x - x) < 1e-3, `${turn}°: ${x} held to ${held.x}`);
      assert.ok(ruleHolds(held, ratio));
    }
    assert.ok(!ruleHolds({ ...v, x: hi + 0.05 }, ratio) && !ruleHolds({ ...v, x: lo - 0.05 }, ratio), `${turn}°: past the span the rule breaks`);
  }
});

test('a shift already past its limit is kept, drawn and brought back, never thrown away; it only goes no further out', () => {
  const ratio = 16 / 9;
  const stored = value({ zoom: 1, x: 1.5, y: -0.2 });
  // A change of something else keeps it where it is.
  assert.equal(wholeInLimits({ ...stored, edge: 5 }, ratio, stored).x, 1.5);
  assert.equal(wholeInLimits({ ...stored, turn: 20 }, ratio, stored).x, 1.5);
  // Brought back by any amount, or held where it was; never further out.
  assert.equal(wholeInLimits({ ...stored, x: 1.2 }, ratio, stored).x, 1.2);
  assert.equal(wholeInLimits({ ...stored, x: 0.1 }, ratio, stored).x, 0.1);
  assert.equal(wholeInLimits({ ...stored, x: 2.5 }, ratio, stored).x, 1.5);
  // Its row moves from the limit on the other side to where it is.
  assert.deepEqual(shiftSpan(stored, ratio, 'x'), [-0.5, 1.5]);
  // Once brought in, the limit holds again.
  const back = wholeInLimits({ ...stored, x: 0.3 }, ratio, stored);
  assert.equal(wholeInLimits({ ...back, x: 1.5 }, ratio, back).x, 0.5);
});

test('values read by content: the lights reordered is a change ("lights"), the sequence copied is none, a stop changed is', () => {
  const two = value({ lights: [value().lights[0]!, { id: 'b', x: 0.2, y: 0.3, rx: 0.3, ry: 0.2, angle: 0, strength: 0.5 }] });
  const reordered = { ...two, lights: [two.lights[1]!, two.lights[0]!] };
  assert.deepEqual(changedPaths(two, reordered), ['lights'], 'the same lights in another order');
  assert.deepEqual(changedPaths(two, { ...two, lights: two.lights.map((l) => ({ ...l })) }), [], 'copies of each light');
  const copied = { ...two, sequence: two.sequence.map(([at, colour]) => [at, colour] as const) };
  assert.ok(copied.sequence !== two.sequence && copied.sequence[0] !== two.sequence[0]);
  assert.deepEqual(changedPaths(two, copied), [], 'a sequence copied, stop by stop');
  assert.deepEqual(changedPaths(two, { ...two, sequence: [[0, '#000000'], [1, '#fffffe']] }), ['sequence']);
  assert.deepEqual(changedPaths(two, { ...two, sequence: [[0, '#000000'], [0.9, '#ffffff']] }), ['sequence']);
  assert.deepEqual(changedPaths(two, { ...two, sequence: [[0, '#000000']] }), ['sequence']);
});

test('a light’s fields left out are the same as their defaults written in: on, no bend, no S-bend; anything else is not', () => {
  const v = value();
  const filled = { ...v, lights: v.lights.map((l) => ({ ...l, on: true, bend: 0, sBend: 0 })) };
  assert.deepEqual(changedPaths(v, filled), []);
  assert.deepEqual(changedPaths(filled, v), []);
  assert.deepEqual(changedPaths(v, { ...v, lights: v.lights.map((l) => ({ ...l, on: false })) }), ['lights:a:on']);
  assert.deepEqual(changedPaths(v, { ...v, lights: v.lights.map((l) => ({ ...l, bend: 0.5 })) }), ['lights:a:bend']);
});

test('a small arrangement reaches every corner of the frame with its middle, and no further', () => {
  const ratio = 16 / 9;
  for (const [x, y] of [[0.5, 0.5], [-0.5, 0.5], [0.5, -0.5], [-0.5, -0.5]] as const) {
    const v = value({ zoom: 0.3, x, y });
    const held = wholeInLimits(v, ratio);
    assert.deepEqual([held.x, held.y], [x, y], `the corner ${x}, ${y}`);
    // Its middle stands on that corner of the frame.
    const middle = lightsToFrame(held, ratio, { x: held.aspect / 2, y: 0.5 });
    assert.ok(Math.abs(middle.x - (x + 0.5)) < 1e-9 && Math.abs(middle.y - (y + 0.5)) < 1e-9);
    assert.deepEqual([wholeInLimits({ ...v, x: x * 3, y: y * 3 }, ratio).x, wholeInLimits({ ...v, x: x * 3, y: y * 3 }, ratio).y], [x, y], 'past it: held there');
  }
});

test('a shift past its limit is kept along the arrangement too: brought back across, it may go further down within it', () => {
  // Zoomed to 3 and shifted twice the frame across, past its limit: the frame's middle lies past the arrangement's end.
  const ratio = 16 / 9;
  const stored = value({ zoom: 3, x: 2, y: 0 });
  // A little way back across, and well down, where the arrangement (three frames tall) still reaches: the frame's
  // middle no further out across than it was, and inside the arrangement down. Kept as asked.
  const asked = { ...stored, x: 1.9, y: 0.8 };
  const held = wholeInLimits(asked, ratio, stored);
  assert.deepEqual([held.x, held.y], [1.9, 0.8]);
});

test('a zoom out from the limit pulls the shift in with it: the frame never empties', () => {
  const ratio = 16 / 9;
  const atLimit = wholeInLimits(value({ zoom: 3, x: 9 }), ratio);
  assert.equal(atLimit.x, 1.5);
  const out = wholeInLimits({ ...atLimit, zoom: 1 }, ratio, atLimit);
  assert.equal(out.x, 0.5);
  const smaller = wholeInLimits({ ...atLimit, zoom: 0.3 }, ratio, atLimit);
  assert.equal(smaller.x, 0.5);
});

test('a change holds and rounds only its own numbers: a stored 16 / 9 or a length between four decimals is kept', () => {
  const stored = value({ aspect: 16 / 9, edge: 2.123456, lights: [{ id: 'a', x: 0.8, y: 0.5, rx: 0.123456, ry: 0.2, angle: 30.00001, strength: 1 }] });
  const shifted = wholeInLimits({ ...stored, x: 0.2 }, 16 / 9, stored);
  assert.deepEqual([shifted.aspect, shifted.edge, shifted.x], [16 / 9, 2.123456, 0.2]);
  const moved = moveLights(stored, ['a'], 0.1, 0);
  assert.deepEqual([moved.lights[0]!.rx, moved.lights[0]!.angle, moved.lights[0]!.x], [0.123456, 30.00001, 0.9]);
  // A stored shift past its limit, between four decimals, pushed further out: it stays that very number.
  const far = value({ x: 1.234567, y: 0.1 });
  const pushed = wholeInLimits({ ...far, x: 2 }, 16 / 9, far);
  assert.equal(pushed.x, 1.234567);
  assert.ok(sameValue(pushed, far), 'the same value: a gesture that ends so commits nothing');
  // With no value it began from, everything is held, as before.
  assert.equal(wholeInLimits(stored, 16 / 9).aspect, 1.7778);
});
