// How a pointer goes on between two tellings of where it is: there in the end, never past it, the same however many frames
// it took.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { walkFrom, walkOn } from './presence-walk.ts';

const near = (a: number, b: number, by = 1e-6): void => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`);

test('it begins at rest, comes nearer in every frame without going past, and says when it is there', () => {
  const walk = walkFrom({ x: 0, y: 100 });
  walk.to = { x: 300, y: 100 };
  let [last, frames, going] = [0, 0, true];
  while (going) {
    going = walkOn(walk, 1 / 60);
    assert.ok(walk.at.x >= last && walk.at.x <= 300, `${walk.at.x} after ${last}`);
    assert.equal(walk.at.y, 100);
    last = walk.at.x;
    frames += 1;
    assert.ok(frames < 60, 'within a second');
  }
  assert.deepEqual(walk, walkFrom({ x: 300, y: 100 }));
  assert.equal(walkOn(walk, 1), false);
});

test('one long frame or many short ones: the same place at the same moment, with the same speed', () => {
  const [one, many] = [0, 1].map(() => {
    const walk = walkFrom({ x: 40, y: -30 });
    walkOn(walk, 0.02);
    walk.to = { x: 900, y: 500 };
    walkOn(walk, 0.05);
    return walk;
  });
  walkOn(one!, 0.12);
  for (let i = 0; i < 12; i += 1) walkOn(many!, 0.01);
  for (const axis of ['x', 'y'] as const) {
    near(one!.at[axis], many!.at[axis]);
    near(one!.speed[axis], many!.speed[axis], 1e-4);
  }
});

test('told of places ten times a second it goes on behind the hand without a halt', () => {
  const walk = walkFrom({ x: 0, y: 0 });
  const steps: number[] = [];
  for (let frame = 0; frame < 60; frame += 1) {
    // A hand that moves 600 a second.
    if (frame % 6 === 0) walk.to = { x: frame * 10, y: 0 };
    const before = walk.at.x;
    walkOn(walk, 1 / 60);
    steps.push(walk.at.x - before);
  }
  const later = steps.slice(24);
  assert.ok(Math.min(...later) > 6 && Math.max(...later) < 14, `${Math.min(...later)} to ${Math.max(...later)} px a frame`);
});

test('how near counts as there goes by how large it is drawn', () => {
  const far = walkFrom({ x: 0, y: 0 });
  far.to = { x: 0.4, y: 0 };
  assert.equal(walkOn(far, 1 / 60, 0.1), false, 'a twentieth of a pixel at a tenth of the size');
  assert.equal(far.at.x, 0.4);
  const close = walkFrom({ x: 0, y: 0 });
  close.to = { x: 0.4, y: 0 };
  assert.equal(walkOn(close, 1 / 60, 8), true);
});
