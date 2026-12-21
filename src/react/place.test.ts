// Placement: beside the anchor on the side asked for, flipped when it does not fit, shifted to stay 8 px inside the
// window and outside the safe insets, held to its room when taller than it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { place, pointBox } from './place.ts';

const view = { width: 1000, height: 800 };
const size = { width: 200, height: 100 };
const button = { left: 400, top: 300, width: 24, height: 24 };

test('below its anchor by default, lined up with its start, 6 px away', () => {
  const p = place({ anchor: button, size, view });
  assert.deepEqual([p.left, p.top, p.side, p.align], [400, 330, 'bottom', 'start']);
});

test('each side, with its offset', () => {
  assert.deepEqual(place({ anchor: button, size, view, side: 'top', offset: 8 }), { left: 400, top: 192, side: 'top', align: 'start', room: 284 });
  const right = place({ anchor: button, size, view, side: 'right', align: 'center', offset: 8 });
  assert.deepEqual([right.left, right.top, right.side], [432, 262, 'right']);
  const left = place({ anchor: button, size, view, side: 'left', align: 'center', offset: 8 });
  assert.deepEqual([left.left, left.top, left.side], [192, 262, 'left']);
  const centred = place({ anchor: button, size, view, side: 'bottom', align: 'center' });
  assert.equal(centred.left, 312);
  const end = place({ anchor: button, size, view, side: 'bottom', align: 'end' });
  assert.equal(end.left, 224);
});

test('flips to the other side when it does not fit and the other side does', () => {
  const low = { left: 400, top: 740, width: 24, height: 24 };
  assert.equal(place({ anchor: low, size, view }).side, 'top');
  const nearRight = { left: 960, top: 300, width: 24, height: 24 };
  const p = place({ anchor: nearRight, size, view, side: 'right', offset: 8 });
  assert.equal(p.side, 'left');
  assert.equal(p.left, 960 - 8 - 200);
  const nearLeft = { left: 10, top: 300, width: 24, height: 24 };
  assert.equal(place({ anchor: nearLeft, size, view, side: 'left' }).side, 'right');
});

test('a point near the right edge: the menu opens to the point’s left, and stays 8 px inside', () => {
  const p = place({ anchor: pointBox({ x: 990, y: 100 }), size, view, offset: 2 });
  assert.equal(p.align, 'end');
  assert.equal(p.left, 790);
  const q = place({ anchor: pointBox({ x: 995, y: 790 }), size, view, offset: 2 });
  assert.equal(q.side, 'top');
  assert.ok(q.left + size.width <= view.width - 8 && q.top >= 8);
});

test('shifted along its side to stay 8 px inside the window and outside the insets', () => {
  const p = place({ anchor: { left: 2, top: 300, width: 24, height: 24 }, size, view, align: 'center' });
  assert.equal(p.left, 8);
  const q = place({ anchor: { left: 400, top: 10, width: 24, height: 24 }, size, view, side: 'right', align: 'center', insets: { top: 47 } });
  assert.equal(q.top, 55);
  const r = place({ anchor: { left: 400, top: 650, width: 24, height: 24 }, size, view, insets: { bottom: 34 } });
  assert.equal(r.side, 'top');
});

test('taller than either room: on the larger side, held to its room', () => {
  const tall = { width: 200, height: 900 };
  const p = place({ anchor: { left: 400, top: 200, width: 24, height: 24 }, size: tall, view });
  assert.equal(p.side, 'bottom');
  assert.equal(p.room, 800 - 8 - 230);
  const q = place({ anchor: { left: 400, top: 600, width: 24, height: 24 }, size: tall, view });
  assert.equal(q.side, 'top');
  assert.equal(q.top, 8);
  assert.equal(q.room, 600 - 6 - 8);
});
