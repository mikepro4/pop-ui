// The ready answers for things that are boxes: what a press takes, what is under it, what an area touches, and the groups.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { outOfGroup, type Box } from './canvas-math.ts';
import { createBoxHitTest, outermost, type BoxThing, type HitTest } from './hit-test.ts';

const box = (x: number, y: number, w: number, h: number, turn?: number): Box => ({ x, y, w, h, ...(turn === undefined ? {} : { turn }) });
const at = (hit: HitTest, x: number, y: number, slack = 0, deep = false): string | null => hit.at({ x, y }, deep, slack);

test('the last in the list is on top, and what is hidden is never found', () => {
  const hit = createBoxHitTest([{ id: 'under', box: box(0, 0, 100, 100) }, { id: 'over', box: box(50, 50, 100, 100) }, { id: 'gone', box: box(0, 0, 200, 200), hidden: true }]);
  assert.deepEqual([at(hit, 75, 75), at(hit, 10, 10), at(hit, 140, 140), at(hit, 180, 10)], ['over', 'under', 'over', null]);
  assert.deepEqual(hit.under({ x: 75, y: 75 }), ['over', 'under']);
  assert.deepEqual([hit.boxOf('gone'), hit.boxOf('nobody')], [box(0, 0, 200, 200), null], 'hidden, it has a box all the same: a list chooses it');
});

test('a turned box is found inside its outline and not in the corners of its upright one', () => {
  const hit = createBoxHitTest([{ id: 'one', box: box(0, 0, 200, 20, 45) }]);
  assert.equal(at(hit, 100, 10), 'one');
  assert.equal(at(hit, 160, 70), 'one', 'along its own axis');
  assert.equal(at(hit, 5, 10), null, 'where it lay before it was turned');
});

test('the slack finds a thin line and an edge just missed, and never takes a press from the thing it is on', () => {
  const hit = createBoxHitTest([{ id: 'photo', box: box(0, 0, 100, 100) }, { id: 'line', box: box(20, 50, 60, 1) }, { id: 'next', box: box(103, 0, 50, 100) }]);
  assert.deepEqual([at(hit, 40, 54, 4), at(hit, 40, 54), at(hit, 40, 56, 4)], ['line', 'photo', 'photo'], 'a line over a picture');
  assert.deepEqual([at(hit, 98, 20, 14), at(hit, 104, 20, 14)], ['photo', 'next'], 'by a finger, near the edge of the neighbour');
  assert.deepEqual([at(hit, 101, 20, 4), at(hit, 102, 20, 4)], ['photo', 'next'], 'between the two, the nearer');
  assert.deepEqual([at(hit, 50, 104, 4), at(hit, 50, 105, 4), at(hit, 156, -3, 4)], ['photo', null, null], 'round a corner too, by the distance');
  assert.deepEqual(hit.under({ x: 40, y: 54 }, 4), ['line', 'photo']);
});

test('of small things side by side a press takes the one it is on, or the nearer, never the one that lies on top', () => {
  // Three lines of words on a phone that shows the picture at 18%: a finger's 14 px are 78 units.
  const words = createBoxHitTest([0, 1, 2].map((i) => ({ id: `line ${i}`, box: box(0, 48 * i, 600, 36) })));
  for (const down of [1, 18, 35]) assert.deepEqual([0, 1, 2].map((i) => at(words, 300, 48 * i + down, 78)), ['line 0', 'line 1', 'line 2']);
  assert.deepEqual([at(words, 300, 40, 78), at(words, 300, 44, 78)], ['line 0', 'line 1'], 'and between two');
  // Bars of 3 px with a pixel between them, under a mouse.
  const bars = createBoxHitTest([0, 1, 2].map((i) => ({ id: `bar ${i}`, box: box(4 * i, 0, 3, 200) })));
  assert.deepEqual([0, 1, 2].map((i) => at(bars, 4 * i + 2.5, 100, 4)), ['bar 0', 'bar 1', 'bar 2']);
});

test('a locked thing is found only where nothing else is, and says so', () => {
  const hit = createBoxHitTest([{ id: 'ground', box: box(0, 0, 500, 500), locked: true }, { id: 'one', box: box(10, 10, 50, 50) }, { id: 'veil', box: box(0, 0, 100, 100), locked: true }]);
  assert.deepEqual([at(hit, 20, 20), at(hit, 80, 80), at(hit, 300, 300), at(hit, 62, 30, 4)], ['one', 'veil', 'ground', 'one']);
  assert.deepEqual([hit.locked('veil'), hit.locked('one')], [true, false]);
});

test('⇥ goes to a group whose own box is left out of the list, and on from it, where the first thing in it lies', () => {
  const hit = createBoxHitTest([{ id: 'one', box: box(0, 0, 50, 50) }, { id: 'left', box: box(100, 0, 50, 50), parent: 'pair' }, { id: 'right', box: box(200, 0, 50, 50), parent: 'pair' }, { id: 'last', box: box(300, 0, 50, 50) }]);
  assert.deepEqual([hit.nextOf('one', false), hit.nextOf('pair', false), hit.nextOf('pair', true), hit.nextOf('last', true), hit.nextOf('last', false)], ['pair', 'last', 'one', 'pair', null]);
  assert.deepEqual([hit.nextOf('left', false), hit.nextOf('right', false)], ['right', null], 'and among those in it');
});

test('a locked thing in a group that is not locked is the ground too: the group is not taken by it', () => {
  const hit = createBoxHitTest([{ id: 'one', box: box(0, 0, 100, 100), parent: 'pair' }, { id: 'other', box: box(200, 0, 100, 100), parent: 'pair', locked: true }]);
  assert.deepEqual([at(hit, 50, 50), at(hit, 250, 50), at(hit, 250, 50, 0, true)], ['pair', 'other', 'other']);
  assert.deepEqual([hit.locked('pair'), hit.locked('other')], [false, true]);
});

const NEST: readonly BoxThing[] = (() => {
  const page = box(100, 100, 600, 400, 20);
  const card = outOfGroup(box(50, 60, 300, 200, -35), page);
  const badge = outOfGroup(box(30, 40, 80, 80, 90), card);
  return [
    { id: 'back', box: box(0, 0, 900, 700), locked: true, name: 'Background' },
    { id: 'page', box: page, name: 'Page' },
    { id: 'title', box: outOfGroup(box(360, 40, 200, 40), page), parent: 'page', name: 'Title' },
    { id: 'card', box: card, parent: 'page', name: 'Card' },
    { id: 'photo', box: outOfGroup(box(120, 20, 160, 150), card), parent: 'card' },
    { id: 'badge', box: badge, parent: 'card' },
    { id: 'dot', box: outOfGroup(box(10, 10, 20, 20), badge), parent: 'badge' },
    { id: 'ring', box: outOfGroup(box(40, 40, 30, 30, 12), badge), parent: 'badge' },
    { id: 'lone', box: box(740, 20, 60, 60) },
  ];
})();
const spot = (id: string): { x: number; y: number } => {
  const { x, y, w, h } = NEST.find((one) => one.id === id)!.box;
  return { x: x + w / 2, y: y + h / 2 };
};

test('groups three deep: a press takes the outermost, deep the thing itself, and going in moves the rule inwards', () => {
  const hit = createBoxHitTest(NEST);
  assert.deepEqual([hit.at(spot('dot'), false, 0), hit.at(spot('dot'), true, 0), hit.at(spot('lone'), false, 0)], ['page', 'dot', 'lone']);
  assert.deepEqual([hit.parentOf('dot'), hit.parentOf('badge'), hit.parentOf('card'), hit.parentOf('page')], ['badge', 'card', 'page', null]);
  const inPage = createBoxHitTest(NEST, { entered: 'page' });
  assert.deepEqual([inPage.at(spot('dot'), false, 0), inPage.at(spot('title'), false, 0), inPage.at(spot('lone'), false, 0)], ['card', 'title', 'lone']);
  const inCard = createBoxHitTest(NEST, { entered: 'card' });
  assert.deepEqual([inCard.at(spot('dot'), false, 0), inCard.at(spot('photo'), false, 0), inCard.at(spot('title'), false, 0)], ['badge', 'photo', 'title'], 'the groups round the one gone into have been gone into too');
  assert.equal(outermost(hit, 'ring'), 'page');
  // Between its members a group is not there: it is found through what it holds.
  const { x, y } = spot('page');
  assert.equal(createBoxHitTest(NEST.filter((one) => one.id !== 'back')).at({ x: x + 180, y: y + 90 }, false, 0), null);
});

test('a group’s members and its box: the one it was given, or the bounds of what it holds', () => {
  const hit = createBoxHitTest(NEST);
  assert.deepEqual(hit.membersOf('page'), ['title', 'card', 'photo', 'badge', 'dot', 'ring']);
  assert.deepEqual([hit.membersOf('badge'), hit.membersOf('dot')], [['dot', 'ring'], []]);
  assert.ok(hit.boxOf('card') === NEST[3]!.box);
  const loose = createBoxHitTest([{ id: 'a', box: box(0, 0, 10, 10), parent: 'g' }, { id: 'b', box: box(30, 5, 10, 10), parent: 'h' }, { id: 'h', box: box(-900, 0, 1, 1), parent: 'g' }]);
  assert.deepEqual(loose.boxOf('g'), box(0, 0, 40, 15));
  assert.equal(at(loose, 32, 7), 'g');
});

test('locked and hidden are so for all a group holds', () => {
  const hit = createBoxHitTest(NEST.map((one) => (one.id === 'card' ? { ...one, locked: true } : one.id === 'badge' ? { ...one, hidden: true } : one)));
  assert.deepEqual([hit.locked('photo'), hit.locked('title')], [true, false]);
  assert.equal(hit.at(spot('dot'), true, 0), 'back', 'hidden with its badge');
  assert.deepEqual(hit.within(box(0, 0, 900, 700), 'contain'), ['back', 'title', 'photo', 'lone']);
});

test('what an area touches, and what it holds, by the turned outlines', () => {
  const hit = createBoxHitTest([{ id: 'turned', box: box(0, 0, 100, 100, 45) }, { id: 'upright', box: box(200, 0, 50, 50) }]);
  assert.deepEqual(hit.within(box(-30, -30, 40, 40), 'touch'), [], 'a corner of its bounds is not it');
  assert.deepEqual(hit.within(box(40, -30, 170, 40), 'touch'), ['turned', 'upright']);
  assert.deepEqual(hit.within(box(-21, -21, 142, 142), 'contain'), ['turned']);
  assert.deepEqual(hit.within(box(0, 0, 100, 100), 'contain'), []);
});

test('⇥ goes to the next neighbour in the same group, past what cannot be chosen, and leaves after the last', () => {
  const hit = createBoxHitTest(NEST);
  assert.deepEqual([hit.nextOf('page', false), hit.nextOf('lone', false), hit.nextOf('lone', true), hit.nextOf('page', true)], ['lone', null, 'page', null]);
  assert.deepEqual([hit.nextOf('title', false), hit.nextOf('ring', true), hit.nextOf('back', false)], ['card', 'dot', 'page']);
  assert.equal(hit.nameOf('title'), 'Title');
});

test('a list that is wrong hangs nothing: a group in itself, two in each other, one whose parent is not there', () => {
  const hit = createBoxHitTest([{ id: 'self', box: box(0, 0, 9, 9), parent: 'self' }, { id: 'a', box: box(20, 0, 9, 9), parent: 'b' }, { id: 'b', box: box(40, 0, 9, 9), parent: 'a' }, { id: 'c', box: box(60, 0, 9, 9), parent: 'lost' }]);
  assert.deepEqual([hit.at({ x: 62, y: 2 }, false, 0), hit.locked('a'), hit.membersOf('a'), hit.membersOf('self')], ['lost', false, ['b'], []]);
  assert.ok(['a', 'b'].includes(outermost(hit, 'a')));
});
