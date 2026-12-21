// What Lights does to its value, worked out without React: the mirror, the tools, the limits, angles kept in
// (−180, 180], a gesture that came back where it began, and the stage the picture shows (its room, its tenths, its
// reach).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lightAt, lightsToFrame, type Light, type LightsValue } from '../lights/field.ts';
import { LIMITS, addLight, changedPaths, deleteLights, duplicateLights, fourPlaces, fromStage, lightInLimits, mirrorLights, reorderLight, sameValue, spreadLights, stageOf, toStage, wrapDegrees } from './lights-edit.ts';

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

test('the shift’s limit: at the most zoom it brings the arrangement’s edge, on the side it covers the frame by, to the frame’s middle, at any aspect', () => {
  assert.equal(LIMITS.shift[1], LIMITS.zoom[1] / 2);
  for (const [aspect, ratio] of [[16 / 9, 16 / 9], [1, 16 / 9], [3, 16 / 9], [9 / 16, 1], [2, 0.5]] as const) {
    const most = LIMITS.zoom[1];
    const acrossCovers = ratio / aspect >= 1;
    const v = value({ aspect, zoom: most, x: acrossCovers ? -LIMITS.shift[1] : 0, y: acrossCovers ? 0 : -LIMITS.shift[1] });
    const edge = lightsToFrame(v, ratio, acrossCovers ? { x: aspect, y: 0.5 } : { x: aspect / 2, y: 1 });
    const along = acrossCovers ? edge.x : edge.y;
    assert.ok(Math.abs(along - 0.5) < 1e-9, `${aspect} on ${ratio}: ${along}`);
  }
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
