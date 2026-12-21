// Placement: beside the anchor on the side asked for, flipped when it does not fit, shifted to stay 8 px inside the
// window and outside the safe insets, held to its room when taller than it; start and end read from the right in a
// right-to-left page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { placeBeside, pointEdges, type Edges, type Request } from './place.ts';

const viewport = { width: 1000, height: 800 };
const part = { width: 200, height: 100 };
const at = (left: number, top: number, size = 24): Edges => ({ left, top, right: left + size, bottom: top + size });
const button = at(400, 300);
const ask = (more: Partial<Request> & { anchor: Edges }): ReturnType<typeof placeBeside> => placeBeside({ viewport, ...part, ...more });

test('below its anchor by default, lined up with its start, 6 px away', () => {
  const p = ask({ anchor: button });
  assert.deepEqual([p.box.left, p.box.top, p.side, p.align], [400, 330, 'bottom', 'start']);
});

test('each side, with its gap', () => {
  const top = ask({ anchor: button, side: 'top', gap: 8 });
  assert.deepEqual([top.box, top.side, top.align, top.room], [{ left: 400, top: 192, right: 600, bottom: 292 }, 'top', 'start', 284]);
  const right = ask({ anchor: button, side: 'right', align: 'center', gap: 8 });
  assert.deepEqual([right.box.left, right.box.top, right.side], [432, 262, 'right']);
  const left = ask({ anchor: button, side: 'left', align: 'center', gap: 8 });
  assert.deepEqual([left.box.left, left.box.top, left.side], [192, 262, 'left']);
  assert.equal(ask({ anchor: button, align: 'center' }).box.left, 312);
  assert.equal(ask({ anchor: button, align: 'end' }).box.left, 224);
});

test('flips to the other side when it does not fit and the other side does', () => {
  assert.equal(ask({ anchor: at(400, 740) }).side, 'top');
  const p = ask({ anchor: at(960, 300), side: 'right', gap: 8 });
  assert.equal(p.side, 'left');
  assert.equal(p.box.left, 960 - 8 - 200);
  assert.equal(ask({ anchor: at(10, 300), side: 'left' }).side, 'right');
});

test('a point near the right edge: the menu opens to the point’s left, and stays 8 px inside', () => {
  const p = ask({ anchor: pointEdges({ x: 990, y: 100 }), gap: 2 });
  assert.equal(p.align, 'end');
  assert.equal(p.box.left, 790);
  const q = ask({ anchor: pointEdges({ x: 995, y: 790 }), gap: 2 });
  assert.equal(q.side, 'top');
  assert.ok(q.box.left + part.width <= viewport.width - 8 && q.box.top >= 8);
});

test('shifted along its side to stay 8 px inside the window and outside the insets', () => {
  assert.equal(ask({ anchor: at(2, 300), align: 'center' }).box.left, 8);
  assert.equal(ask({ anchor: at(400, 10), side: 'right', align: 'center', insets: { top: 47 } }).box.top, 55);
  assert.equal(ask({ anchor: at(400, 650), insets: { bottom: 34 } }).side, 'top');
});

test('taller than either room: on the larger side, held to its room', () => {
  const tall = { width: 200, height: 900 };
  const p = placeBeside({ viewport, ...tall, anchor: at(400, 200) });
  assert.equal(p.side, 'bottom');
  assert.equal(p.room, 800 - 8 - 230);
  const q = placeBeside({ viewport, ...tall, anchor: at(400, 600) });
  assert.equal(q.side, 'top');
  assert.equal(q.box.top, 8);
  assert.equal(q.room, 600 - 6 - 8);
});

test('a fallback side, when neither the side asked for nor the one facing it has room', () => {
  const wide = { width: 600, height: 100 };
  const p = placeBeside({ viewport, ...wide, anchor: at(400, 300), side: 'right', fallback: 'bottom', gap: 2 });
  assert.deepEqual([p.side, p.box.top], ['bottom', 326]);
  assert.equal(placeBeside({ viewport, ...wide, anchor: at(400, 750), side: 'right', fallback: 'bottom' }).side, 'top', 'and the side facing it');
  assert.equal(placeBeside({ viewport, ...wide, anchor: at(400, 300), side: 'left' }).side, 'right', 'without one: the side with more room');
});

test('always held inside the window, whatever the anchor: below it, or larger than it', () => {
  const below = placeBeside({ viewport, ...part, anchor: at(400, 2000) });
  assert.equal(below.side, 'top');
  assert.ok(below.room <= 800 - 16, `room ${below.room}`);
  assert.ok(below.box.top >= 8 && below.box.bottom <= 792);
  const huge = placeBeside({ viewport, width: 200, height: 900, anchor: { left: -100, top: -100, right: 1100, bottom: 900 } });
  assert.equal(huge.room, 800 - 16, 'no room beside it: the whole window, over the anchor');
  assert.ok(huge.box.top >= 8 && huge.box.bottom <= 792, `${huge.box.top} to ${huge.box.bottom}`);
});

test('flip false: no side facing the one asked for; the fallback instead (a row’s name: never over its own control)', () => {
  const nearLeft = at(10, 300);
  assert.equal(placeBeside({ viewport, ...part, anchor: nearLeft, side: 'left' }).side, 'right', 'by default it flips');
  const p = placeBeside({ viewport, ...part, anchor: nearLeft, side: 'left', fallback: 'bottom', flip: false });
  assert.equal(p.side, 'bottom');
  assert.equal(placeBeside({ viewport, ...part, anchor: at(400, 300), side: 'left', fallback: 'bottom', flip: false }).side, 'left', 'with room, the side asked for');
});

test('right to left: start is the anchor’s right edge, end its left; turned over as in a left-to-right page', () => {
  assert.equal(ask({ anchor: button, rtl: true }).box.left, 424 - 200);
  assert.equal(ask({ anchor: button, rtl: true, align: 'end' }).box.left, 400);
  const p = ask({ anchor: at(100, 300), rtl: true });
  assert.deepEqual([p.box.left, p.align], [100, 'end'], 'no room to the left of its right edge: it lines up with the left edge');
  assert.equal(ask({ anchor: button, rtl: true, side: 'right' }).box.left, 430, 'sides are not mirrored: right stays right');
});
