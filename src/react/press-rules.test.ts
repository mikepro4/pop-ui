// The table of the press rules, row by row, by a pointer and by a finger; and what a press is on, through groups.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBoxHitTest, type BoxThing, type HitTest } from './hit-test.ts';
import { areKin, pressedThing, pressRule, thingUnder, type Choice, type Pressed, type PressRule } from './press-rules.ts';

const alone = (id: string): Choice => ({ ids: [id], how: 'replace' });
const now = (...ids: string[]): Choice => ({ ids, how: 'toggle' });
const NOTHING: Choice = { ids: [], how: 'replace' };

/** The table as it stands in the module's head: what the press is on, the keys, and what a pointer and a finger do. */
const TABLE: readonly [says: string, Omit<Pressed, 'touch'>, pointer: PressRule, finger: PressRule][] = [
  ['a thing that is not chosen', { id: 'a', selected: [], shift: false }, { press: alone('a'), tap: null, drag: ['a'] }, { press: null, tap: alone('a'), drag: null }],
  ['a thing that is not chosen, another is', { id: 'a', selected: ['b'], shift: false }, { press: alone('a'), tap: null, drag: ['a'] }, { press: null, tap: alone('a'), drag: null }],
  ['a thing that is not chosen, with ⇧', { id: 'a', selected: ['b'], shift: true }, { press: now('b', 'a'), tap: null, drag: ['b', 'a'] }, { press: null, tap: now('b', 'a'), drag: null }],
  ['a group, with ⇧, where a thing in it is chosen', { id: 'g', selected: ['b', 'in g'], kin: ['in g'], shift: true }, { press: now('b', 'g'), tap: null, drag: ['b', 'g'] }, { press: null, tap: now('b', 'g'), drag: null }],
  ['a thing that is not chosen, over what is', { id: 'a', inside: true, selected: ['b', 'c'], shift: false }, { press: alone('a'), tap: null, drag: ['a'] }, { press: null, tap: alone('a'), drag: ['b', 'c'] }],
  ['a thing over what is chosen, with ⇧', { id: 'a', inside: true, selected: ['b'], shift: true }, { press: now('b', 'a'), tap: null, drag: ['b', 'a'] }, { press: null, tap: now('b', 'a'), drag: ['b'] }],
  ['the one thing chosen', { id: 'a', selected: ['a'], shift: false }, { press: null, tap: null, drag: ['a'] }, { press: null, tap: null, drag: ['a'] }],
  ['one of several chosen', { id: 'a', selected: ['a', 'b'], shift: false }, { press: null, tap: alone('a'), drag: ['a', 'b'] }, { press: null, tap: alone('a'), drag: ['a', 'b'] }],
  ['a chosen thing, with ⇧', { id: 'a', selected: ['a', 'b'], shift: true }, { press: null, tap: now('b'), drag: ['a', 'b'] }, { press: null, tap: now('b'), drag: ['a', 'b'] }],
  ['the only one, with ⇧', { id: 'a', selected: ['a'], shift: true }, { press: null, tap: now(), drag: ['a'] }, { press: null, tap: now(), drag: ['a'] }],
  ['the thing ⌘ chose there, once more', { id: 'a', under: 'b', selected: ['a'], shift: false }, { press: null, tap: alone('b'), drag: ['a'] }, { press: null, tap: alone('b'), drag: ['a'] }],
  ['the ground', { id: null, selected: ['a', 'b'], shift: false }, { press: null, tap: NOTHING, drag: null }, { press: null, tap: NOTHING, drag: null }],
  ['the ground, with ⇧', { id: null, selected: ['a', 'b'], shift: true }, { press: null, tap: null, drag: null }, { press: null, tap: null, drag: null }],
  ['the ground, inside the chosen box', { id: null, inside: true, selected: ['a', 'b'], shift: false }, { press: null, tap: NOTHING, drag: ['a', 'b'] }, { press: null, tap: NOTHING, drag: ['a', 'b'] }],
  ['the ground, inside the chosen box, with ⇧', { id: null, inside: true, selected: ['a', 'b'], shift: true }, { press: null, tap: null, drag: null }, { press: null, tap: null, drag: null }],
];

test('the table, by a pointer and by a finger', () => {
  for (const [says, pressed, pointer, finger] of TABLE) {
    assert.deepEqual(pressRule({ ...pressed, touch: false }), pointer, `${says}, by a pointer`);
    assert.deepEqual(pressRule({ ...pressed, touch: true }), finger, `${says}, by a finger`);
  }
});

test('nothing is ever chosen both at the press and at the release', () => {
  for (const id of ['a', 'b', null])
    for (const selected of [[], ['a'], ['a', 'b'], ['c', 'd']])
      for (const shift of [false, true])
        for (const touch of [false, true])
          for (const inside of [false, true]) {
            const rule = pressRule({ id, selected, shift, touch, inside });
            assert.ok(!(rule.press && rule.tap));
            // What a press has just chosen is what its drag moves.
            if (rule.press) assert.deepEqual(rule.drag, rule.press.ids);
            if (touch) assert.ok(!rule.press);
          }
});

const box = (x: number, y: number, w = 100, h = 100) => ({ x, y, w, h });
/** A page holding a card of two, a title over both, a locked ground under all, and one that is hidden on top. */
const THINGS: readonly BoxThing[] = [
  { id: 'ground', box: box(0, 0, 1000, 1000), locked: true },
  { id: 'page', box: box(0, 0, 400, 400) },
  { id: 'card', box: box(0, 0, 200, 200), parent: 'page' },
  { id: 'photo', box: box(0, 0, 200, 200), parent: 'card' },
  { id: 'badge', box: box(20, 20), parent: 'card' },
  { id: 'title', box: box(50, 50, 300, 40), parent: 'page' },
  { id: 'lone', box: box(60, 60, 20, 20) },
  { id: 'gone', box: box(0, 0, 1000, 1000), hidden: true },
];
const counted = (hit: HitTest): { hit: HitTest; asked: { at: number; under: number } } => {
  const asked = { at: 0, under: 0 };
  return {
    asked,
    hit: {
      ...hit,
      at: (...args) => ((asked.at += 1), hit.at(...args)),
      under: (...args) => ((asked.under += 1), hit.under!(...args)),
    },
  };
};
const press = (x: number, y: number, command = false, slack = 4) => ({ at: { x, y }, slack, command });

test('what a press is on: the outermost group, the thing itself with ⌘, never one that is locked or hidden', () => {
  const { hit, asked } = counted(createBoxHitTest(THINGS));
  assert.equal(pressedThing(hit, press(10, 10), []), 'page');
  assert.equal(pressedThing(hit, press(10, 10, true), []), 'photo');
  assert.equal(pressedThing(hit, press(30, 30, true), []), 'badge');
  assert.equal(pressedThing(hit, press(900, 900), []), null, 'only the locked ground is there');
  assert.equal(pressedThing(hit, press(900, 900, true), ['ground']), null, 'chosen in a list, it is the ground to a press all the same');
  assert.equal(asked.at, 5, 'asked once a press');
  assert.equal(pressedThing(createBoxHitTest(THINGS, { entered: 'page' }), press(10, 10), []), 'card', 'gone into, the group is there no more');
});

test('a chosen thing inside a group is pressed itself, where it lies; elsewhere the group is', () => {
  const hit = createBoxHitTest(THINGS);
  assert.equal(pressedThing(hit, press(30, 30), ['badge']), 'badge');
  assert.equal(pressedThing(hit, press(10, 10), ['badge']), 'page');
  assert.equal(pressedThing(hit, press(18, 30), ['badge']), 'badge', 'within the slack too');
  assert.equal(pressedThing(hit, press(70, 70), ['badge']), 'lone', 'what is over it by itself is what is pressed');
  assert.equal(pressedThing(hit, press(10, 10), ['page']), 'page');
});

test('⌘ goes down through what is there, press by press, and from the lowest to the top again', () => {
  const { hit, asked } = counted(createBoxHitTest(THINGS));
  const there = press(70, 70, true);
  const pile: (string | null)[] = [pressedThing(hit, there, [])];
  for (let i = 0; i < 4; i += 1) pile.push(thingUnder(hit, there, pile.at(-1)!));
  assert.deepEqual(pile, ['lone', 'title', 'badge', 'photo', 'lone'], 'neither the locked nor the hidden one');
  assert.equal(asked.at, 1);
  assert.equal(thingUnder(hit, press(300, 70), 'title'), null, 'nothing else is there');
  assert.equal(thingUnder(hit, there, 'nobody'), null);
  const { under: _, ...silent } = hit;
  assert.equal(thingUnder(silent, there, 'lone'), null, 'an application that does not say');
});

test('kin: a group and what is in it, however deep; with only the way outwards told, too', () => {
  const hit = createBoxHitTest(THINGS);
  const { membersOf: _, ...outwards } = hit;
  for (const one of [hit, outwards]) {
    assert.ok(areKin(one, 'page', 'badge') && areKin(one, 'badge', 'page') && areKin(one, 'card', 'photo'));
    assert.ok(!areKin(one, 'photo', 'badge') && !areKin(one, 'page', 'lone') && !areKin(one, 'page', 'page'));
  }
  const round: HitTest = { ...outwards, parentOf: (id) => ({ a: 'b', b: 'a' })[id] ?? null };
  assert.ok(areKin(round, 'a', 'b') && !areKin(round, 'a', 'lone'), 'two groups in each other end the walk');
});
