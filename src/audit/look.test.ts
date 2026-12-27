// What the pictures say of a word's place in its pill: where its own ink lies, and that of no other word.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inkOf } from './look.ts';

/** A picture of 40 × 32 pixels, two to one of the page's, white but where `ink` has a rectangle of black. */
function drawn(...ink: readonly (readonly [left: number, top: number, right: number, bottom: number])[]) {
  const [width, height, step] = [40, 32, 3];
  const row = 1 + width * step;
  const bytes = new Uint8Array(row * height).fill(255);
  for (const [left, top, right, bottom] of ink) for (let y = top * 2; y < bottom * 2; y += 1) bytes.fill(0, y * row + 1 + left * 2 * step, y * row + 1 + right * 2 * step);
  return { width, height, step, row, bytes, scale: 2 };
}
const box = { left: 0, top: 0, right: 20, bottom: 16 };
const all = [{ x: 0, y: 0, width: 20, height: 16 }];

test('the ink of a word is where the two pictures differ', () => {
  assert.deepEqual(inkOf({ as: drawn([5, 4, 15, 11]), bare: drawn() }, all, box, 8), { left: 5, top: 4, right: 15, bottom: 11 });
  assert.equal(inkOf({ as: drawn(), bare: drawn() }, all, box, 8), null, 'and where they do not, there is none');
});

test('a word of what is under the pill, which shows beside its round corners, is not counted', () => {
  const pair = { as: drawn([5, 4, 15, 11], [0, 0, 2, 1], [18, 15, 20, 16]), bare: drawn() };
  assert.deepEqual(inkOf(pair, all, box, 8), { left: 5, top: 4, right: 15, bottom: 11 });
  assert.deepEqual(inkOf(pair, all, box, 0), { left: 0, top: 0, right: 20, bottom: 16 }, 'one with square corners covers it all: what shows there is its own');
});
