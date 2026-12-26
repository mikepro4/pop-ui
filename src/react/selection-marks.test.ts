// Where a selection is drawn, from the frame's units to styles: on whole pixels of the screen, its read-out in sight, and
// nothing written twice.
import { dom } from './dom.test-helper.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DESK_SIZES, TOUCH_SIZES } from './canvas-grips.ts';
import { toPage, type Box } from './canvas-math.ts';
import type { CanvasDrawn } from './canvas-surface.ts';
import { createMarks, drawnBox, lineRound, reachOf, type MarkDrawing } from './selection-marks.ts';

const drawn = (scale: number, x: number, y: number, more: Partial<CanvasDrawn['area']> = {}): CanvasDrawn => ({
  place: { scale, x, y },
  area: { left: 40, top: 20, scaleX: 1, scaleY: 1, width: 1000, height: 600, ...more },
  frame: { width: 1920, height: 1080 },
});
const BOX: Box = { x: 200, y: 200, w: 401, h: 99 };

test('upright, its four edges are whole pixels of the screen at any zoom and density; it is never half a pixel away', () => {
  for (const [scale, density, more] of [[0.37, 1, {}], [0.37, 2, {}], [1.913, 1.25, {}], [0.6, 1, { scaleX: 0.5, scaleY: 0.5, left: 13.25 }]] as const) {
    const now = drawn(scale, 17, -33, more);
    const seen = drawnBox(BOX, now, density);
    for (const [at, was] of [[toPage(seen, now.area), { x: BOX.x * scale + 17, y: BOX.y * scale - 33 }], [toPage({ x: seen.x + seen.w, y: seen.y + seen.h }, now.area), { x: (BOX.x + BOX.w) * scale + 17, y: (BOX.y + BOX.h) * scale - 33 }]] as const)
      for (const side of ['x', 'y'] as const) {
        assert.ok(Math.abs(at[side] * density - Math.round(at[side] * density)) < 1e-6);
        assert.ok(Math.abs(at[side] - toPage(was, now.area)[side]) <= 0.5 / density + 1e-9);
      }
  }
});

test('a turned one has no pixel to be on: its line lies half over the edge of the thing, however thin that is', () => {
  const turned = { ...BOX, turn: 12 };
  assert.deepEqual(drawnBox(turned, drawn(0.5, 0, 0), 1), { x: 100.5, y: 100.5, w: 199.5, h: 48.5, turn: 12 });
  assert.equal(lineRound(drawnBox({ x: 0, y: 0, w: 20, h: 20, turn: 90 }, drawn(0.5, 0, 0), 1)), 'M10 0L10 10L0 10L0 0Z', 'the middle of the line is the edge');
  assert.deepEqual(drawnBox({ x: 10, y: 10, w: 40, h: 0.6, turn: 30 }, drawn(1, 0, 0), 2), { x: 10.5, y: 10.3, w: 39, h: 0, turn: 30 }, 'and it is never less than nothing');
});

test('a line round a box lies wholly out of it, however wide, turned with it', () => {
  assert.equal(lineRound({ x: 10, y: 20, w: 30, h: 40 }), 'M9.5 19.5L40.5 19.5L40.5 60.5L9.5 60.5Z');
  assert.equal(lineRound({ x: 10, y: 20, w: 30, h: 40 }, 2), 'M9 19L41 19L41 61L9 61Z');
  assert.equal(lineRound({ x: 0, y: 0, w: 10, h: 10, turn: 90 }), 'M10.5 -0.5L10.5 10.5L-0.5 10.5L-0.5 -0.5Z');
});

test('what stands lowest on a box: its edge, the squares round a small one, a knob that hangs under one turned over', () => {
  assert.equal(reachOf({ x: 100, y: 100, w: 200, h: 50 }, DESK_SIZES, false).bottom, 150);
  assert.equal(reachOf({ x: 100, y: 100, w: 2, h: 2 }, DESK_SIZES, false).bottom, 108, 'the middle of the squares of a box of 2 px');
  assert.equal(reachOf({ x: 100, y: 100, w: 200, h: 50, turn: 180 }, TOUCH_SIZES, true).bottom, 150 + 24 + 6.5);
  assert.equal(reachOf({ x: 100, y: 100, w: 200, h: 50 }, TOUCH_SIZES, true).bottom, 150);
});

/** The parts, and how often each of their styles and attributes was written. */
function stage(): { mark(now: CanvasDrawn, more: Partial<MarkDrawing>): void; box: HTMLElement; readout: HTMLElement; path: SVGPathElement; written(): number } {
  const [box, readout] = [dom.document.createElement('div'), dom.document.createElement('div')] as unknown as HTMLElement[];
  const path = dom.document.createElementNS('http://www.w3.org/2000/svg', 'path') as unknown as SVGPathElement;
  let written = 0;
  const count = <T extends object>(of: T): T => new Proxy(of, { get: (target, name) => { const it = Reflect.get(target, name, target) as unknown; return typeof it === 'function' ? it.bind(target) : it; }, set: (target, name, value) => ((written += 1), Reflect.set(target, name, value, target)) });
  for (const el of [box!, readout!]) {
    const style = count(el.style);
    Object.defineProperty(el, 'style', { value: style });
  }
  const set = path.setAttribute.bind(path);
  path.setAttribute = (name: string, value: string) => ((written += 1), set(name, value));
  const mark = createMarks(() => ({ box: box!, readout: readout!, each: path }));
  return { mark: (now, more) => mark(now, { box: BOX, sizes: DESK_SIZES, words: '401 × 99', knob: false, ...more }), box: box!, readout: readout!, path, written: () => written };
}

test('it is placed, sized and turned; a side under 24 px says so, by its true size', () => {
  const s = stage();
  s.mark(drawn(0.5, 20, 30), {});
  assert.deepEqual([s.box.style.transform, s.box.style.width, s.box.style.height, s.box.hasAttribute('data-small')], ['translate(120px, 130px)', '201px', '50px', false]);
  s.mark(drawn(0.5, 20, 30), { box: { ...BOX, turn: -8 } });
  assert.equal(s.box.style.transform, 'translate(120.5px, 130.5px) rotate(-8deg)');
  // 23.6 px are drawn on 24, and a press takes them for 23.6.
  s.mark(drawn(0.5, 20, 30), { box: { x: 0, y: 0, w: 47.2, h: 100 } });
  assert.deepEqual([s.box.style.width, s.box.hasAttribute('data-small')], ['24px', true]);
  s.mark(drawn(0.49999999, 20, 30), { box: { x: 0, y: 0, w: 48, h: 100 } });
  assert.equal(s.box.hasAttribute('data-small'), false, 'a hair of dust under is not');
});

test('nothing is written that is there already, and the lines of several only as they change', () => {
  const s = stage();
  const each = { ids: ['a', 'b'], boxes: { a: { ...BOX, w: 100 }, b: { ...BOX, x: 400, w: 201 } }, of: BOX };
  const now = drawn(0.5, 20, 30);
  s.mark(now, { each });
  const d = s.path.getAttribute('d')!;
  assert.equal(d.match(/M/g)!.length, 2);
  assert.ok(d.startsWith('M-0.5 -0.5L50.5 -0.5'), 'in the box\'s own pixels');
  const before = s.written();
  s.mark(now, { each });
  assert.equal(s.written(), before);
  // Moved: the place of the box and of the read-out, and no line.
  s.mark(now, { each, box: { ...BOX, x: 300 } });
  assert.equal(s.written(), before + 2);
  assert.equal(s.path.getAttribute('d'), d);
  s.mark(drawn(1, 20, 30), { each });
  assert.notEqual(s.path.getAttribute('d'), d, 'zoomed');
});

test('the read-out stands under the box, in the area whatever the box does, and goes when the box is out of sight', () => {
  const s = stage();
  const under = (now: CanvasDrawn, more: Partial<MarkDrawing> = {}): string => (s.mark(now, more), s.readout.hidden ? 'none' : s.readout.style.transform);
  assert.equal(under(drawn(0.5, 20, 30)), 'translate(clamp(4px, calc(220.5px - 50%), calc(1000px - 100% - 4px)), min(calc(180px + var(--pu-selection-readout-gap)), calc(600px - 100% - 4px)))');
  assert.equal(s.readout.textContent, '401 × 99');
  assert.equal(under(drawn(0.5, 20, 30), { words: '' }), 'none');
  assert.equal(under(drawn(0.5, 20, 900)), 'none', 'below the area');
  assert.equal(under(drawn(0.5, -400, 30)), 'none', 'to its left');
  assert.notEqual(under(drawn(0.5, -290, 30)), 'none', 'a part of it is seen');
});
