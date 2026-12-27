// Where the discs stand of those who are outside a view: on the way out to them, apart from one another, and never more than
// there is room for.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { atEdges, isInside, type AtEdge } from './presence-edges.ts';

const AREA = { width: 1000, height: 600 };
const ALONG = { inset: 19, step: 32, most: 5 };
const at = (id: string, x: number, y: number): { id: string; x: number; y: number } => ({ id, x, y });
const edges = (out: Parameters<typeof atEdges>[0], area = AREA, along = ALONG): AtEdge[] => atEdges(out, area, along);

test('what is in the area is seen, its edges with it', () => {
  for (const [x, y, seen] of [[0, 0, true], [1000, 600, true], [500, -0.1, false], [1000.1, 300, false], [-5, 700, false]] as const) assert.equal(isInside({ x, y }, AREA), seen, `${x}, ${y}`);
});

test('each stands where the line from the middle to them leaves the view, and says the way', () => {
  const [right] = edges([at('a', 1481, 300)]);
  assert.deepEqual(right, { ids: ['a'], side: 'right', x: 981, y: 300, turn: 0, more: false });
  const [top] = edges([at('a', 500, -900)]);
  assert.deepEqual([top!.side, top!.x, top!.y, top!.turn], ['top', 500, 19, -90]);
  const [bottom] = edges([at('a', 1062, 862)]);
  assert.deepEqual([bottom!.side, bottom!.x, bottom!.y, bottom!.turn], ['bottom', 781, 581, 45]);
  const [left] = edges([at('a', -462, 300)]);
  assert.deepEqual([left!.side, left!.x, left!.turn], ['left', 19, 180]);
});

test('those behind one another stand side by side in their order along the edge, inside it, and none in a corner of two edges', () => {
  const rights = edges([at('c', 2000, 330), at('a', 2000, 290), at('b', 2000, 310)]);
  assert.deepEqual(rights.map(({ ids }) => ids[0]), ['a', 'b', 'c']);
  for (const [i, one] of rights.entries()) if (i) assert.ok(one.y - rights[i - 1]!.y >= 32 - 1e-9);
  // Everybody far off to one corner: nobody past the ends of an edge, and nobody of one edge on somebody of the other.
  const corner = edges(Array.from({ length: 12 }, (_, i) => at(`p${i}`, 1000 + 40 * (i + 1), 600 + 24 * (12 - i))));
  for (const { x, y } of corner) assert.ok(x >= 19 && x <= 981 && y >= 19 && y <= 581, `${x}, ${y}`);
  for (const a of corner) for (const b of corner) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= 32 - 1e-9, `${a.ids} and ${b.ids}`);
});

test('past five along one side the last counts the others; past what there is room for, fewer', () => {
  const crowd = Array.from({ length: 40 }, (_, i) => at(`p${i}`, 3000, 100 + i * 10));
  const five = edges(crowd);
  assert.deepEqual(five.map(({ ids, more }) => [ids.length, more]), [[1, false], [1, false], [1, false], [1, false], [36, true]]);
  assert.equal(new Set(five.flatMap(({ ids }) => ids)).size, 40);
  const low = edges(crowd, { width: 1000, height: 190 });
  assert.deepEqual(low.map(({ ids }) => ids.length), [1, 1, 38]);
  const level = crowd.map(({ id }, i) => at(id, 3000 + i, 30));
  const least = edges(level, { width: 1000, height: 60 });
  assert.deepEqual(least.map(({ ids, more }) => [ids.length, more]), [[40, true]]);
  assert.deepEqual(edges(level, { width: 1000, height: 38 }), [], 'no room for one');
});
