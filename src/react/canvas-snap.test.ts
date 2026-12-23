// Where snapping comes in: what of a box may be lined up in a gesture, and what an answer makes of the rest of it. A part
// that snaps is not here yet: a line at 300 across and one at 500 down stand for it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { middleOf, type Box, type Point } from './canvas-math.ts';
import { snapMove, snapSize, type SnapEdges, type Snapper } from './canvas-snap.ts';
import { pulledBox, type HandleAt, type Held, type HowSized } from './canvas-transform.ts';

const BOX: Box = { x: 100, y: 200, w: 400, h: 200 };
const heldOf = (box: Box): Held => ({ ids: ['a'], box, boxes: { a: box } });
/** Brings the first edge it may to its line, from `near` units away, and remembers what it was asked. */
function lines(at: { x?: number; y?: number }, near = 12): Snapper & { asked: { edges: SnapEdges; free: boolean; box: Box }[] } {
  const asked: { edges: SnapEdges; free: boolean; box: Box }[] = [];
  return {
    asked,
    snap(box, _, edges, free) {
      asked.push({ edges, free, box });
      const to = { ...box };
      if (free) return to;
      for (const [axis, side] of [['x', 'w'], ['y', 'h']] as const) {
        const line = at[axis];
        if (line === undefined) continue;
        for (const edge of edges[axis]) {
          const place = box[axis] + (edge === 'start' ? 0 : edge === 'end' ? box[side] : box[side] / 2);
          if (Math.abs(place - line) > near) continue;
          // Moved, the box goes there whole; resized, only that edge of it does.
          if (edges[axis].length > 1) to[axis] = box[axis] + line - place;
          else if (edge === 'start') [to[axis], to[side]] = [line, box[side] + place - line];
          else to[side] = line - box[axis];
          break;
        }
      }
      return to;
    },
    clear() {},
  };
}

test('a move is lined up by its near edge, its middle or its far edge, on the ways it may go', () => {
  const held = heldOf(BOX);
  const both = { x: true, y: true };
  assert.deepEqual(snapMove(lines({ x: 300 }), held, { x: 195, y: 7 }, both, false), { x: 200, y: 7 }, 'its left edge');
  assert.deepEqual(snapMove(lines({ x: 300 }), held, { x: 5, y: 7 }, both, false), { x: 0, y: 7 }, 'its middle');
  assert.deepEqual(snapMove(lines({ x: 300 }), held, { x: -195, y: 7 }, both, false), { x: -200, y: 7 }, 'its right edge');
  assert.deepEqual(snapMove(lines({ x: 300, y: 500 }), held, { x: 196, y: 95 }, both, false), { x: 200, y: 100 }, 'both ways at once');
  // ⇧ keeps it to one way: the other is not lined up, and is not asked for.
  const one = lines({ x: 300, y: 500 });
  assert.deepEqual(snapMove(one, held, { x: 196, y: 0 }, { x: true, y: false }, false), { x: 200, y: 0 });
  assert.deepEqual(one.asked[0]!.edges, { x: ['start', 'middle', 'end'], y: [] });
  assert.deepEqual(snapMove(lines({ x: 300 }), held, { x: 195, y: 7 }, both, true), { x: 195, y: 7 }, 'free');
});

test('a snapped place is taken as it is, and is not rounded to whole units again', () => {
  assert.deepEqual(snapMove(lines({ x: 300.25 }), heldOf(BOX), { x: 195, y: 0 }, { x: true, y: true }, false), { x: 200.25, y: 0 });
  assert.equal(pulled(BOX, 'e', { x: -195, y: 0 }, {}, { x: 300.25 }).w, 200.25);
});

test('a turned box that is moved is lined up by the upright one round it', () => {
  const turned = { x: 100, y: 200, w: 400, h: 200, turn: 90 };
  // Upright it stands from 200 to 400 across.
  const snapper = lines({ x: 300 });
  assert.deepEqual(snapMove(snapper, heldOf(turned), { x: 96, y: 0 }, { x: true, y: true }, false), { x: 100, y: 0 });
  assert.deepEqual(snapper.asked[0]!.box, { x: 296, y: 100, w: 200, h: 400 });
});

function pulled(box: Box, at: HandleAt, travel: Point, how: Partial<HowSized>, to: { x?: number; y?: number }, free = false, snapper = lines(to)): Box {
  const sized: HowSized = { fromMiddle: false, inShape: false, least: 1, ...how };
  return snapSize(snapper, heldOf(box), pulledBox(box, at, travel, sized), at, sized, free);
}

test('a resize is lined up by the side or the corner that is pulled, and the side across stays', () => {
  assert.deepEqual(pulled(BOX, 'e', { x: -195, y: 40 }, {}, { x: 300 }), { x: 100, y: 200, w: 200, h: 200 });
  assert.deepEqual(pulled(BOX, 'w', { x: 195, y: 40 }, {}, { x: 300 }), { x: 300, y: 200, w: 200, h: 200 });
  assert.deepEqual(pulled(BOX, 'se', { x: -195, y: 104 }, {}, { x: 300, y: 500 }), { x: 100, y: 200, w: 200, h: 300 });
  assert.deepEqual(pulled(BOX, 'nw', { x: 195, y: 0 }, {}, { x: 300, y: 500 }), { x: 300, y: 200, w: 200, h: 200 });
  const asked = lines({ x: 300 });
  pulled(BOX, 'n', { x: 0, y: 20 }, {}, {}, false, asked);
  assert.deepEqual(asked.asked[0]!.edges, { x: [], y: ['start'] });
  assert.deepEqual(pulled(BOX, 'e', { x: -195, y: 0 }, {}, { x: 300 }, true), { x: 100, y: 200, w: 205, h: 200 }, 'free');
});

test('from the middle the other end goes as far the other way; in proportion the shorter side follows', () => {
  const middle = pulled(BOX, 'e', { x: -46, y: 0 }, { fromMiddle: true }, { x: 460 });
  assert.deepEqual([middle, middleOf(middle)], [{ x: 140, y: 200, w: 320, h: 200 }, { x: 300, y: 300 }]);
  const asked = lines({ x: 700 });
  assert.deepEqual(pulled(BOX, 'se', { x: 195, y: 98 }, { inShape: true }, {}, false, asked), { x: 100, y: 200, w: 600, h: 300 });
  assert.deepEqual(asked.asked[0]!.edges, { x: ['end'], y: [] }, 'by its longer side alone');
  const tall: Box = { x: 100, y: 200, w: 100, h: 200 };
  assert.deepEqual(pulled(tall, 'se', { x: 52, y: 104 }, { inShape: true }, { y: 500 }), { x: 100, y: 200, w: 150, h: 300 });
  const both = pulled(BOX, 'se', { x: 45, y: 24 }, { inShape: true, fromMiddle: true }, { x: 550 });
  assert.deepEqual([both, middleOf(both)], [{ x: 50, y: 175, w: 500, h: 250 }, { x: 300, y: 300 }]);
});

test('nothing lines a side up under the least it may be, and a turned box has no side to line up', () => {
  assert.equal(pulled(BOX, 'e', { x: -340, y: 0 }, { least: 60 }, { x: 155 }).w, 60);
  const turned = { ...BOX, turn: 30 };
  const asked = lines({ x: 300 });
  const to = pulled(turned, 'e', { x: -195, y: 0 }, {}, {}, false, asked);
  assert.deepEqual([asked.asked.length, to], [0, pulledBox(turned, 'e', { x: -195, y: 0 }, { fromMiddle: false, inShape: false, least: 1 })]);
});
