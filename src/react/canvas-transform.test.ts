// What a gesture does to the chosen things: whole units kept, the point across held, never turned over, and undone to the
// very numbers it began from.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cornersOf, intoBox, middleOf, boundsOf, type Box, type Point } from './canvas-math.ts';
import {
  HANDLES, angleFrom, facing, invertTransform, isCorner, isStill, moveOf, pullOf, pulledBox, resizeOf, spotOf, sweepRound, transformBox, turnOf, turnTo, undoing,
  type HandleAt, type Held, type HowSized, type Transform,
} from './canvas-transform.ts';

const near = (a: number, b: number, by = 1e-9): boolean => Math.abs(a - b) <= by;
const close = (a: Point, b: Point, by = 1e-9): boolean => near(a.x, b.x, by) && near(a.y, b.y, by);
const HOW: HowSized = { fromMiddle: false, inShape: false, least: 1 };
const alone = (box: Box): Held => ({ ids: ['one'], box, boxes: { one: box } });
const several = (boxes: Record<string, Box>): Held => ({ ids: Object.keys(boxes), box: boundsOf(Object.values(boxes))!, boxes });

test('a handle pulls its own way, and faces the way it is seen once its box is turned', () => {
  assert.deepEqual(HANDLES.map((at) => [pullOf(at).x, pullOf(at).y]), [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]]);
  assert.deepEqual(HANDLES.filter(isCorner), ['ne', 'se', 'sw', 'nw']);
  assert.deepEqual([0, 22, 23, 40, 45, 90, -45, 359, -400, 1080].map((turn) => facing('n', turn)), ['n', 'n', 'ne', 'ne', 'ne', 'e', 'nw', 'n', 'nw', 'n']);
  assert.equal(facing('nw', 45), 'n');
});

test('a move goes by whole units and leaves a thing the fraction it had', () => {
  const t = moveOf(several({ a: { x: 10.3, y: 0.1, w: 5, h: 5 }, b: { x: -7, y: 3, w: 1, h: 2, turn: 30 } }), 80, 0);
  assert.deepEqual([t.dx, t.dy, t.sx, t.sy, t.turn], [80, 0, 1, 1, 0]);
  assert.deepEqual(t.boxes, { a: { x: 90.3, y: 0.1, w: 5, h: 5 }, b: { x: 73, y: 3, w: 1, h: 2, turn: 30 } });
  assert.ok(isStill(moveOf(alone({ x: 1, y: 2, w: 3, h: 4 }), 0, -0)));
  assert.ok(Object.is(moveOf(alone({ x: 1, y: 2, w: 3, h: 4 }), -0, 0).dx, 0), 'never minus nothing');
});

const SHAPES: readonly Box[] = [{ x: 7, y: 9, w: 1, h: 1 }, { x: 40, y: 10, w: 6, h: 300 }, { x: 0, y: -30, w: 300, h: 6 }, { x: -2500, y: -2500, w: 5000, h: 5000 }, { x: 100, y: 48, w: 541, h: 406 }];
const TURNS = [0, 30, 90, -137, 200, 359];
const PULLS: readonly Point[] = [{ x: 33, y: 21 }, { x: -12.4, y: 7.7 }, { x: 0.2, y: -40 }, { x: 9000, y: 9000 }, { x: -9000, y: 9000 }, { x: 9000, y: -9000 }, { x: -9000, y: -9000 }];

test('every handle, on boxes of every shape at every turn: the point across stays, the sides are whole, none is turned over', () => {
  for (const shape of SHAPES)
    for (const turn of TURNS)
      for (const at of HANDLES)
        for (const travel of PULLS)
          for (const fromMiddle of [false, true]) {
            const box = { ...shape, turn };
            const to = pulledBox(box, at, travel, { ...HOW, fromMiddle });
            const said = `${shape.w} × ${shape.h} at ${turn}, ${at} by ${travel.x}, ${travel.y}${fromMiddle ? ' from the middle' : ''}`;
            assert.ok(Number.isInteger(to.w) && Number.isInteger(to.h) && to.w >= 1 && to.h >= 1, said);
            // Kept to a hundredth of a unit where the box is turned.
            if (fromMiddle) assert.ok(close(middleOf(to), middleOf(box), 0.006), said);
            else assert.ok(close(spotOf(to, at, -1), spotOf(box, at, -1), 0.008), said);
            const pull = pullOf(at);
            if (!pull.x) assert.equal(to.w, box.w, `${said}: a side is one axis`);
            if (!pull.y) assert.equal(to.h, box.h, `${said}: a side is one axis`);
            // The pulled spot is the pointer's, along the way it pulls, unless the least stopped it.
            const own = intoBox({ x: spotOf(box, at).x + travel.x, y: spotOf(box, at).y + travel.y }, { ...box, ...middleOf(box), w: 0, h: 0 });
            const now = intoBox(spotOf(to, at), { ...box, ...middleOf(box), w: 0, h: 0 });
            if (pull.x && to.w > 1) assert.ok(near(own.x, now.x, fromMiddle ? 0.51 : 0.52), `${said}: ${own.x} ${now.x}`);
            if (pull.y && to.h > 1) assert.ok(near(own.y, now.y, fromMiddle ? 0.51 : 0.52), `${said}: ${own.y} ${now.y}`);
          }
});

test('an upright box keeps the numbers of the sides that stay, to the bit', () => {
  const box: Box = { x: 1 / 3, y: 0.1 + 0.2, w: 100, h: 50 };
  const to = pulledBox(box, 'se', { x: 20.4, y: 5.6 }, HOW);
  assert.deepEqual([to.x === box.x, to.y === box.y, to.w, to.h], [true, true, 120, 56]);
  const up = pulledBox({ x: 10, y: 20, w: 100, h: 50 }, 'nw', { x: -3, y: 4 }, HOW);
  assert.deepEqual(up, { x: 7, y: 24, w: 103, h: 46 });
  assert.ok(pulledBox(box, 'se', { x: 0, y: 0 }, HOW) === box, 'pulled nowhere it is the very box');
  // From the middle both ends go by whole units: no half of one.
  assert.deepEqual(pulledBox({ x: 10, y: 20, w: 101, h: 50 }, 'e', { x: 3.3, y: 0 }, { ...HOW, fromMiddle: true }), { x: 7, y: 20, w: 107, h: 50 });
});

test('through zero it stops at the least and stays on its side', () => {
  const box: Box = { x: 100, y: 100, w: 40, h: 30 };
  assert.deepEqual(pulledBox(box, 'se', { x: -500, y: -500 }, HOW), { x: 100, y: 100, w: 1, h: 1 });
  assert.deepEqual(pulledBox(box, 'nw', { x: 500, y: 500 }, HOW), { x: 139, y: 129, w: 1, h: 1 });
  assert.deepEqual(pulledBox(box, 'e', { x: -500, y: 0 }, { ...HOW, least: 12.5 }), { x: 100, y: 100, w: 12.5, h: 30 }, 'a least off the units is reached');
  // One smaller than the least already may stay as it is, and a side of nothing stays nothing.
  assert.deepEqual(pulledBox({ x: 0, y: 0, w: 0.5, h: 0 }, 'se', { x: -9, y: 9 }, HOW), { x: 0, y: 0, w: 0.5, h: 0 });
});

test('in proportion: a corner goes along its diagonal, both sides whole, and a side is still one axis', () => {
  for (const shape of SHAPES.slice(1))
    for (const turn of TURNS)
      for (const at of HANDLES)
        for (const fromMiddle of [false, true])
          for (const travel of PULLS) {
            const box = { ...shape, turn };
            const to = pulledBox(box, at, travel, { fromMiddle, inShape: true, least: 1 });
            const said = `${shape.w} × ${shape.h} at ${turn}, ${at} by ${travel.x}, ${travel.y}`;
            assert.ok(Number.isInteger(to.w) && Number.isInteger(to.h) && to.w >= 1 && to.h >= 1, said);
            if (!isCorner(at)) assert.deepEqual(to, pulledBox(box, at, travel, { ...HOW, fromMiddle }), said);
            else {
              // The shorter side is within its rounding of the proportion (one unit when both ends go by whole ones).
              const [long, short, was] = box.w >= box.h ? [to.w, to.h, box.h / box.w] : [to.h, to.w, box.w / box.h];
              assert.ok(near(short, long * was, fromMiddle ? 1.001 : 0.501) || short === 1, `${said}: ${to.w} × ${to.h}`);
            }
          }
  assert.deepEqual(pulledBox({ x: 0, y: 0, w: 400, h: 300 }, 'se', { x: 40, y: 30 }, { ...HOW, inShape: true }), { x: 0, y: 0, w: 440, h: 330 });
  // The longer side is a whole number first, and the shorter follows it.
  assert.deepEqual(pulledBox({ x: 0, y: 0, w: 300, h: 900 }, 'se', { x: 0, y: 41 }, { ...HOW, inShape: true }), { x: 0, y: 0, w: 312, h: 937 });
  assert.deepEqual(pulledBox({ x: 0, y: 0, w: 900, h: 300 }, 'se', { x: 41, y: 0 }, { ...HOW, inShape: true }), { x: 0, y: 0, w: 937, h: 312 });
});

test('several resized as one: each keeps its place in the box, and a turned one its turn', () => {
  const held = several({ a: { x: 0, y: 0, w: 100, h: 100 }, b: { x: 150, y: 50, w: 50, h: 20 }, line: { x: 20, y: 200, w: 60, h: 0 } });
  assert.deepEqual(held.box, { x: 0, y: 0, w: 200, h: 200 });
  const t = resizeOf(held, { x: 0, y: 0, w: 300, h: 200 }, 'e', false);
  assert.deepEqual([t.sx, t.sy, t.pivot, t.handle], [1.5, 1, { x: 0, y: 100 }, 'e']);
  assert.deepEqual(t.boxes, { a: { x: 0, y: 0, w: 150, h: 100 }, b: { x: 225, y: 50, w: 75, h: 20 }, line: { x: 30, y: 200, w: 90, h: 0 } });
  // One turned by a right angle among them takes the other side's scale.
  const turned = several({ a: { x: 0, y: 0, w: 200, h: 200 }, b: { x: 50, y: 90, w: 100, h: 20, turn: 90 } });
  assert.deepEqual(resizeOf(turned, { x: 0, y: 0, w: 400, h: 200 }, 'e', false).boxes!.b, { x: 150, y: 80, w: 100, h: 40, turn: 90 });
  // Two of the same turn, evenly: the very picture, larger.
  const even = several({ a: { x: 0, y: 0, w: 40, h: 10, turn: 30 }, b: { x: 60, y: 20, w: 40, h: 10, turn: 30 } });
  const twice = resizeOf(even, { ...even.box, w: even.box.w * 2, h: even.box.h * 2 }, 'se', false);
  assert.deepEqual([twice.boxes!.a!.w, twice.boxes!.a!.h, twice.boxes!.a!.turn], [80, 20, 30]);
  assert.ok(near(boundsOf(Object.values(twice.boxes!))!.w, even.box.w * 2, 0.02));
  // A hair among things made very small is still something, and grows with them again.
  const small = resizeOf(several({ a: { x: 0, y: 0, w: 1000, h: 100 }, hair: { x: 400, y: 0, w: 1, h: 100 } }), { x: 0, y: 0, w: 1, h: 100 }, 'e', false).boxes!;
  assert.deepEqual([small.a!.w, small.hair!.w], [1, 0.01]);
  assert.equal(resizeOf(several(small), { x: 0, y: 0, w: 1000, h: 100 }, 'e', false).boxes!.hair!.w, 10);
});

test('one alone gets the very box it was pulled to, along its own axes', () => {
  const box: Box = { x: 100, y: 100, w: 200, h: 80, turn: 30 };
  const to = pulledBox(box, 'e', { x: 50, y: 0 }, HOW);
  const t = resizeOf(alone(box), to, 'e', false);
  assert.deepEqual(t.boxes!.one, to);
  assert.deepEqual([to.w, to.h, to.turn, t.along], [243, 80, 30, 30]);
  // With the fraction its place had, where the arithmetic keeps hundredths.
  const upright: Box = { x: 10.123456, y: 20.654321, w: 200, h: 80 };
  assert.deepEqual(resizeOf(alone(upright), pulledBox(upright, 'nw', { x: -40, y: 7 }, HOW), 'nw', false).boxes!.one, { x: -29.876544, y: 27.654321, w: 240, h: 73 });
  // What it holds goes with it, along those axes.
  const inside: Box = { x: 180, y: 130, w: 40, h: 20, turn: 30 };
  const group = resizeOf({ ids: ['one'], box, boxes: { one: box, inside } }, { ...pulledBox(box, 'e', { x: 0, y: 0 }, HOW), w: 400, x: 86.6, y: 150 }, 'e', false);
  assert.deepEqual([group.boxes!.inside!.w, group.boxes!.inside!.h, group.boxes!.inside!.turn], [80, 20, 30]);
});

test('turned: a thing about its own middle keeps its place; several go round theirs, and no turn is wrapped', () => {
  const box: Box = { x: 10, y: 20, w: 30, h: 41 };
  const t = turnOf(alone(box), 90);
  assert.deepEqual(t.boxes, { one: { ...box, turn: 90 } });
  assert.deepEqual([t.turn, t.pivot], [90, { x: 25, y: 40.5 }]);
  const fine: Box = { x: 10.123456, y: 20.654321, w: 30, h: 41 };
  assert.deepEqual(turnOf(alone(fine), 33).boxes, { one: { ...fine, turn: 33 } }, 'to the last digit');
  const pair = several({ a: { x: 0, y: 0, w: 10, h: 10 }, b: { x: 90, y: 0, w: 10, h: 10, turn: 270 } });
  assert.deepEqual(turnOf(pair, 90).boxes, { a: { x: 45, y: -45, w: 10, h: 10, turn: 90 }, b: { x: 45, y: 45, w: 10, h: 10, turn: 360 } });
  assert.deepEqual(turnOf(alone({ x: 0, y: 0, w: 10, h: 10, turn: 7.3 }), 0.7000000000000002, { x: 5, y: 5 }).boxes!.one!.turn, 8);
  assert.deepEqual(turnOf(alone({ x: 0, y: 0, w: 10, h: 10 }), 180, { x: 0, y: 0 }).boxes!.one, { x: -10, y: -10, w: 10, h: 10, turn: 180 });
  assert.deepEqual([angleFrom({ x: 0, y: 0 }, { x: 5, y: 0 }), angleFrom({ x: 1, y: 1 }, { x: 1, y: 9 })], [0, 90]);
});

test('a box goes where its points go', () => {
  for (const t of [moveOf(alone(SHAPES[4]!), 12, -7), resizeOf(alone(SHAPES[4]!), { x: 100, y: 48, w: 700, h: 203 }, 'se', false), resizeOf(several({ a: SHAPES[4]!, b: SHAPES[1]! }), { x: 0, y: 0, w: 100, h: 90 }, 'nw', true)])
    for (const box of [SHAPES[4]!, SHAPES[1]!]) {
      const to = cornersOf(transformBox(t, box));
      for (const [i, p] of cornersOf(box).entries()) assert.ok(close(to[i]!, { x: t.pivot.x + (p.x - t.pivot.x) * t.sx + t.dx, y: t.pivot.y + (p.y - t.pivot.y) * t.sy + t.dy }, 0.011));
    }
});

test('undone by its inverse; the first numbers come back bit for bit', () => {
  const ugly: Record<string, Box> = { a: { x: 1 / 3, y: 0.1 + 0.2, w: 541, h: 406 }, b: { x: 700.125, y: -90, w: 33.3, h: 7, turn: 12.5 } };
  const held = several(ugly);
  const gestures: Transform[] = [moveOf(held, 31, -7), resizeOf(held, pulledBox(held.box, 'se', { x: 77, y: 31 }, HOW), 'se', false), turnOf(held, -8)];
  for (const t of gestures) {
    const back = undoing(t, held);
    assert.ok(back.boxes!.a === ugly.a && back.boxes!.b === ugly.b, 'the very boxes');
    for (const id of ['a', 'b']) {
      const by = transformBox(back, t.boxes![id]!);
      const was = ugly[id]!;
      assert.ok(near(by.x, was.x, 0.02) && near(by.y, was.y, 0.02) && near(by.w, was.w, 0.02) && near(by.h, was.h, 0.02) && near(by.turn ?? 0, was.turn ?? 0), `${id}: by the arithmetic, to its rounding`);
    }
  }
  const whole = alone({ x: 120, y: 48, w: 541, h: 406 });
  const t = moveOf(whole, 80, -40);
  assert.deepEqual(undoing(t, whole), invertTransform(t), 'on whole units the inverse is that by itself');
  assert.deepEqual([invertTransform(t).dx, invertTransform(t).dy, invertTransform(t).sx], [-80, 40, 1]);
  // Scaled by two and moved by ten: back is moved by five the other way, then half.
  const both: Transform = { ids: ['one'], dx: 10, dy: 0, sx: 2, sy: 4, turn: 0, pivot: { x: 0, y: 0 } };
  assert.deepEqual(invertTransform(both), { ...both, dx: -5, dy: 0, sx: 0.5, sy: 0.25 });
  assert.deepEqual(invertTransform({ ...both, sx: 1, sy: 1, dx: 0, turn: 30 }), { ...both, sx: 1, sy: 1, dx: 0, turn: -30 });
});

test('moved, scaled and turned in one: its inverse takes back the turn, then the travel, then the scale', () => {
  const pivot = { x: 40, y: -10 };
  const all: Transform = { ids: ['one'], dx: 70, dy: -30, sx: 2, sy: 3, turn: 25, pivot };
  const turned: Transform = { ...all, along: 40 };
  for (const [t, box] of [[all, { x: 100, y: 60, w: 80, h: 30 }], [turned, { x: 100, y: 60, w: 80, h: 30, turn: 40 }], [{ ...all, sx: 2, sy: 2 }, { x: 100, y: 60, w: 80, h: 30, turn: 11 }]] as const) {
    const to = transformBox(t, box);
    const back = transformBox(invertTransform(t), to);
    assert.ok(near(back.x, box.x, 0.02) && near(back.y, box.y, 0.02) && near(back.w, box.w, 0.02) && near(back.h, box.h, 0.02) && near(back.turn ?? 0, ('turn' in box && box.turn) || 0), JSON.stringify(back));
  }
});

test('a hundred moves, resizes and turns undone one by one give back the first numbers, bit for bit', () => {
  const first: Record<string, Box> = { a: { x: 0.1, y: 0.7, w: 541, h: 406 }, b: { x: 1 / 7, y: 2e-7, w: 33.3, h: 7.77, turn: 12.5 }, c: { x: 900, y: 12, w: 1, h: 300 } };
  let now = first;
  const steps: Transform[] = [];
  for (let n = 0; n < 100; n += 1) {
    const held = several(now);
    const at = HANDLES[n % 8] as HandleAt;
    const t = n % 3 === 0 ? moveOf(held, (n * 7) % 23, -n) : n % 3 === 1 ? resizeOf(held, pulledBox(held.box, at, { x: n - 40, y: 11.3 }, HOW), at, false) : turnOf(held, (n % 40) - 20);
    steps.push(undoing(t, held));
    now = { ...now, ...t.boxes };
  }
  assert.notDeepEqual(now, first);
  for (const back of steps.reverse()) now = { ...now, ...back.boxes };
  assert.deepEqual(now, first);
});

test('a hand round a point: added up past half a turn and past many, and back again; at the point itself it turns nothing', () => {
  const about = { x: 100, y: 50 };
  const from = { x: 180, y: 50 };
  const at = (degrees: number, far = 80): Point => ({ x: about.x + far * Math.cos((degrees * Math.PI) / 180), y: about.y + far * Math.sin((degrees * Math.PI) / 180) });
  const sweep = sweepRound(about, from);
  for (let angle = 0; angle <= 1000; angle += 25) assert.ok(near(sweep(at(angle), 3), angle, 1e-6), `clockwise, ${angle}`);
  for (let angle = 1000; angle >= -500; angle -= 25) assert.ok(near(sweep(at(angle, 20 + Math.abs(angle) / 9), 3), angle, 1e-6), `and back, ${angle}`);
  // Across the middle, where a pixel is half a turn: what lies on the other side is where it goes on from.
  assert.ok(near(sweep(at(-500, 1), 3), -500, 1e-6) && near(sweep(at(-320, 40), 3), -500, 1e-6) && near(sweep(at(-310, 40), 3), -490, 1e-6));
});

test('a turn stands on whole degrees, tenths when it is fine, the steps from nothing with ⇧; hardly turned, it is where it began', () => {
  const plain = { step: null, fine: false };
  assert.deepEqual([turnTo(0, 29.6, plain), turnTo(12.3, 0.4, plain), turnTo(12.3, 0.6, plain), turnTo(12.3, -0.6, plain), turnTo(350, 20, plain)], [30, 12.3, 13, 12, 370]);
  assert.deepEqual([turnTo(0, 29.64, { step: null, fine: true }), turnTo(0.1, 0.2, { step: null, fine: true }), turnTo(7, 0.04, { step: null, fine: true })], [29.6, 0.3, 7]);
  assert.deepEqual([turnTo(12, 0, { step: 15, fine: false }), turnTo(12, 12, { step: 15, fine: false }), turnTo(-4, -4, { step: 15, fine: true }), turnTo(0, -100, { step: 45, fine: false })], [15, 30, -15, -90]);
  assert.ok(Object.is(turnTo(3, -3.2, plain), 0) && Object.is(turnTo(0, -4, { step: 15, fine: false }), 0), 'never minus nothing');
});
