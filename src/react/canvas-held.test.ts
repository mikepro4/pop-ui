// Whose change is it: what an application gives back while a gesture holds its things, and what somebody else does to them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clean, intoGroup, outOfGroup, type Box } from './canvas-math.ts';
import { boxRound, isSameBox, takeHold, watchHeld, type Boxes, type Watch } from './canvas-held.ts';
import { moveOf, resizeOf, pulledBox, turnOf, type Held } from './canvas-transform.ts';
import { createBoxHitTest, type BoxThing } from './hit-test.ts';

const box = (x: number, y: number, w = 100, h = 50, turn?: number): Box => ({ x, y, w, h, ...(turn === undefined ? {} : { turn }) });
const AT: Boxes = { a: box(130, 40), b: box(300, 200, 20, 20, 30) };
const HELD: Held = { ids: ['a', 'b'], box: boxRound(['a', 'b'], AT)!, boxes: AT };
const moved = (dx: number, dy = 0): Boxes => moveOf(HELD, dx, dy).boxes!;
const each = (boxes: Boxes, change: (one: Box) => Box): Boxes => Object.fromEntries(Object.entries(boxes).map(([id, one]) => [id, change(one)]));

const watching = (...before: Boxes[]): Watch => {
  const watch = watchHeld();
  watch.begin(before.length ? before : [AT]);
  return watch;
};
/** An application by what it gives for what it is told; at once, or so many tellings late. */
function gesture(answer: (told: Boxes) => Boxes, late = 0) {
  const watch = watching();
  const told: Boxes[] = [];
  return {
    watch,
    /** Each travel told, and what comes back for it: whether all of it was taken for its own. */
    run(travels: readonly (readonly [number, number])[]): boolean {
      return travels.every(([dx, dy]) => {
        const boxes = moved(dx, dy);
        told.push(boxes);
        watch.told(boxes);
        if (!late) return watch.read(answer(boxes), true) !== null && watch.read(answer(boxes), false) !== null;
        const due = told.at(-1 - late);
        return !due || watch.read(answer(due), false) !== null;
      });
    },
  };
}
const WAY = Array.from({ length: 60 }, (_, i) => [i * 7, -i * 3] as const);
const BACK = [...WAY, ...[...WAY].reverse()];

test('an application may give nothing, or what it is told: at once, late, in copies, with the dust of its own units', () => {
  const silent = watching();
  for (const [dx, dy] of BACK) {
    silent.told(moved(dx, dy));
    assert.deepEqual([silent.read(AT, false), silent.read(each(AT, (one) => ({ ...one })), true)], ['before', 'before']);
  }
  assert.ok(gesture((told) => told).run(BACK));
  assert.ok(gesture((told) => told, 5).run(BACK));
  assert.ok(gesture((told) => each(told, (one) => ({ ...one, x: (one.x / 1920) * 1920 * (1 + 1e-15) })), 3).run(BACK));
  const group = box(3, 9, 400, 300, 25);
  assert.ok(gesture((told) => each(told, (one) => outOfGroup(intoGroup(one, group), group)), 3).run(BACK), 'kept in the axes of a turned group');
});

test('an application may answer with something of its own: a limit, a grid, wherever the thing began', () => {
  const grid = (step: number) => (told: Boxes): Boxes => each(told, (one) => ({ ...one, x: Math.round(one.x / step) * step, y: Math.round(one.y / step) * step }));
  const kept = (told: Boxes): Boxes => each(told, (one) => ({ ...one, x: Math.min(200, Math.max(150, one.x)), y: Math.max(0, one.y) }));
  for (const answer of [grid(100), grid(1000), kept]) assert.ok(gesture(answer).run(BACK), 'told to it, it is its answer whatever it is');
  assert.ok(gesture((told) => each(told, (one) => ({ ...one, x: Math.min(one.x, 400) })), 4).run(BACK), 'late: a limit lies on the way');
  assert.ok(gesture((told) => each(told, (one) => ({ ...one, turn: ((one.turn ?? 0) + 720) % 360 })), 2).run(BACK), 'a turn told round');
  const late = gesture((told) => told, 2);
  assert.ok(late.run([[50, 0], [100, 0], [140, 0], [153, 0]]));
  assert.equal(late.watch.read({ ...moved(153), a: box(290, 40) }, false), 'answer', 'late, a grid of tens: told 283, the last it is told, it gives 290');
});

test('late, it is on its way while it gives what it was told before the last; where it has come to, or has stopped, it is not', () => {
  const late = gesture((told) => told, 2);
  assert.ok(late.run([[10, 0], [20, 0], [30, 0], [40, 0]]));
  assert.deepEqual([20, 40, 35].map((dx) => late.watch.isPassing(moved(dx))), [true, false, false]);
  const prompt = gesture((told) => told);
  assert.ok(prompt.run([[10, 0], [20, 0]]));
  assert.equal(prompt.watch.isPassing(moved(10)), false, 'one that answers at once is never on its way');
});

test('anything else is somebody else’s: however little, and also between two answers', () => {
  const nudged = (dx: number, dy = 0): Boxes => ({ ...AT, a: { ...AT.a!, x: AT.a!.x + dx, y: AT.a!.y + dy } });
  const silent = watching();
  silent.told(moved(40));
  for (const given of [nudged(1), nudged(0, 300), { ...AT, b: { ...AT.b!, w: 21 } }, { ...AT, b: { ...AT.b!, turn: 31 } }]) assert.equal(silent.read(given, false), null);
  assert.deepEqual(silent.others({ ...AT, b: { ...AT.b!, w: 21 } }), ['b'], 'and which of them');
  assert.equal(silent.read(nudged(40), false), 'answer', 'one of two there already');
  const prompt = gesture((told) => told);
  assert.ok(prompt.run([[10, 0], [20, 0], [30, 0]]));
  assert.equal(prompt.watch.read({ ...moved(30), a: box(165, 40) }, false), null, '5 units on, from an application that has answered to the unit');
  const late = gesture((told) => told, 2);
  assert.ok(late.run([[10, 0], [20, 0], [30, 0], [40, 0]]));
  assert.equal(late.watch.read({ ...moved(20), a: box(150, 90) }, false), null, 'off the way it goes');
  assert.equal(late.watch.read({ ...moved(20), a: box(130 + 40 + 41, 40) }, false), null, 'farther along it than it has gone again');
});

test('two seconds late it may still come; after that it is not remembered', () => {
  const watch = watching();
  for (let i = 1; i <= 130; i += 1) watch.told(moved(i, i));
  assert.equal(watch.read(AT, false), 'before', 'where it began is, always');
  assert.equal(watch.read(moved(11, 11), false), 'answer');
  const again = watching();
  for (let i = 1; i <= 130; i += 1) again.told(moved(i, i));
  assert.equal(again.read(moved(10, 10), false), null);
});

test('what the gesture before was told may land in the next one: it is what was, and no answer to this one', () => {
  const watch = watching();
  for (let i = 1; i <= 30; i += 1) watch.told(moved(i));
  // The next begins where that one ended, and the application still gives what it gave before it.
  watch.begin([moved(30), AT]);
  watch.told(moved(30, 5));
  for (const late of [AT, moved(25), moved(29), moved(30)]) assert.equal(watch.read(late, false), 'before');
  assert.equal(watch.read(moved(3), false), null, 'long before its end, it is another’s');
  assert.equal(watch.read(moved(30, 5), false), 'answer');
});

const PILE: readonly BoxThing[] = [
  { id: 'group', box: box(0, 0, 400, 300) },
  { id: 'inner', box: box(10, 10, 200, 100), parent: 'group' },
  { id: 'one', box: box(10, 10), parent: 'inner' },
  { id: 'two', box: box(110, 60, 100, 50, 10), parent: 'inner' },
  { id: 'three', box: box(300, 200), parent: 'group' },
  { id: 'alone', box: box(500, 0, 60, 60, 45) },
  { id: 'fast', box: box(600, 0), locked: true },
];
test('taking hold: what is there and not locked, once each, with everything in it', () => {
  const hit = createBoxHitTest(PILE);
  const hold = takeHold(hit, ['one', 'group', 'fast', 'nobody', 'alone'], hit.boxOf)!;
  assert.deepEqual(hold.held.ids, ['group', 'alone'], 'one goes with its group, and nothing is moved twice');
  assert.deepEqual(Object.keys(hold.held.boxes).sort(), ['alone', 'group', 'inner', 'one', 'three', 'two']);
  assert.deepEqual([...hold.leaves].sort(), ['alone', 'one', 'three', 'two']);
  assert.equal(takeHold(hit, ['fast', 'nobody'], hit.boxOf), null);
  assert.deepEqual(takeHold(hit, ['alone'], hit.boxOf)!.held.box, box(500, 0, 60, 60, 45), 'one thing alone: its own box, turned as it is');
  const { membersOf: _, ...silent } = hit;
  assert.deepEqual(takeHold(silent, ['group'], hit.boxOf)!.leaves, ['group'], 'an application that does not say what is in it');
});

test('a hundred of any gestures, undone one by one, are the first numbers bit for bit', () => {
  let things = PILE.map((one) => ({ ...one, box: { ...one.box, x: one.box.x + 0.1, y: one.box.y + 1 / 3 } }));
  const first = things.map((one) => one.box);
  const back: Boxes[] = [];
  const apply = (boxes: Boxes): void => void (things = things.map((one) => ({ ...one, box: boxes[one.id] ?? one.box })));
  for (let i = 0; i < 100; i += 1) {
    const hit = createBoxHitTest(things);
    const { held } = takeHold(hit, [['group'], ['alone'], ['alone', 'three'], ['two', 'one']][i % 4]!, hit.boxOf)!;
    const t = [() => moveOf(held, i * 3 - 7, 11 - i), () => turnOf(held, i / 10 - 3), () => resizeOf(held, pulledBox(held.box, 'se', { x: i - 40, y: 20.3 }, { fromMiddle: false, inShape: false, least: 1 }), 'se', false)][i % 3]!();
    back.push(held.boxes);
    apply(t.boxes!);
  }
  assert.ok(things.every((one, i) => i > 5 || clean(one.box.x) !== clean(first[i]!.x)));
  for (const boxes of back.reverse()) apply(boxes);
  assert.ok(things.every((one, i) => (['x', 'y', 'w', 'h', 'turn'] as const).every((side) => Object.is(one.box[side], first[i]![side]))));
});

test('two boxes are one when only dust or whole turns are between them', () => {
  assert.ok(isSameBox(box(0.1 + 0.2, 0, 1, 1, 370), box(0.3, 0, 1, 1, 10)) && isSameBox(box(0, 0, 1, 1), box(0, 0, 1, 1, -360)) && isSameBox(box(0, 0, 1, 1, 180), box(0, 0, 1, 1, -180)));
  assert.ok(!isSameBox(box(0, 0, 1, 1, 10), box(0, 0, 1, 1, 11)) && !isSameBox(box(0, 0, 1, 1), box(0, 0.001, 1, 1)));
});
