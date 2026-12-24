// What brings a part into the view of the box that scrolls round it: as little as shows it whole, and of one that is
// taller than the box its start.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { revealIn } from './float.ts';

/** How far a box that stands from 100 to 400 in the window is scrolled to show a part that stands from `top` to `bottom`. */
function scrolled(top: number, bottom: number, scale = 1): number {
  const at = (from: number, to: number) => ({ getBoundingClientRect: () => ({ top: from, bottom: to, height: to - from }) });
  const box = { scrollTop: 500, offsetHeight: 300 / scale, ...at(100, 400) };
  revealIn(box as unknown as HTMLElement, at(top, bottom) as unknown as HTMLElement);
  return box.scrollTop - 500;
}

test('a part is shown whole by the least that does it, in a surface that is drawn smaller as it opens too', () => {
  assert.deepEqual([scrolled(100, 400), scrolled(80, 120), scrolled(390, 430)], [0, -20, 30]);
  assert.equal(scrolled(120, 420), 20, 'one exactly as tall as the box');
  assert.equal(scrolled(390, 430, 0.5), 60);
});

test('one that is taller than the box is shown from its start, and left as it stands where its start is in sight', () => {
  assert.deepEqual([scrolled(108, 900), scrolled(40, 900), scrolled(600, 1200)], [0, -60, 500]);
});
