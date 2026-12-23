// What a press takes hold of on a chosen box: the thing itself always, whatever its size and turn; its handles, where they
// are drawn; the zones outside its corners; and a finger's knob.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { intoBox, middleOf, turnPoint, type Box, type Point } from './canvas-math.ts';
import { cursorOf, DESK_SIZES, gripAt, gripSizes, isSmall, knobOf, standsAt, TOUCH_SIZES, type Grip, type Gripped } from './canvas-grips.ts';
import { HANDLES, isCorner, pullOf, type HandleAt } from './canvas-transform.ts';

const CORNERS = HANDLES.filter(isCorner);
const MOUSE: Gripped = { sizes: DESK_SIZES, handles: HANDLES, finger: false };
const FINGER: Gripped = { sizes: TOUCH_SIZES, handles: CORNERS, finger: true };
const SIDES: readonly [number, number][] = [[0, 0], [1, 1], [6, 300], [300, 6], [23, 23], [24, 24], [30, 200], [44, 44], [100, 60], [5000, 5000]];
const TURNS = [0, 12, 45, 90, -137, 200, 359];
const boxes = function* (): Generator<Box> {
  for (const [w, h] of SIDES) for (const turn of TURNS) yield { x: 311, y: -57, w, h, turn };
};
/** A place told from the middle of a box along its own axes. */
const on = (box: Box, x: number, y: number): Point => turnPoint({ x: middleOf(box).x + x, y: middleOf(box).y + y }, middleOf(box), box.turn ?? 0);
const said = (box: Box): string => `${box.w} × ${box.h} at ${box.turn}`;
const name = (grip: Grip | null): string => (grip ? `${grip.kind} ${grip.at}` : 'the thing');

test('the thing itself can always be taken: half of it by a pointer, and 6 px if it is less; 24 px of it by a finger', () => {
  for (const box of boxes())
    for (const [how, least] of [[{ ...MOUSE, turns: 'zones' }, 3], [{ ...FINGER, turns: 'knob' }, 12], [{ ...MOUSE, finger: true }, 12]] as const) {
      const [x, y] = [Math.max(least, how.finger ? 0 : box.w / 4) - 0.01, Math.max(least, how.finger ? 0 : box.h / 4) - 0.01];
      for (const [dx, dy] of [[0, 0], [1, 1], [-1, 1], [1, -1], [-1, -1], [1, 0], [0, -1]] as const) {
        // At a desk's density the squares of a small box stand nearer than a finger is wide: then the box itself is free.
        if (how.finger && how.sizes === DESK_SIZES && Math.min(box.w, box.h) < 24) continue;
        assert.equal(name(gripAt(on(box, dx * x, dy * y), box, how)), 'the thing', `${said(box)}, ${how.finger ? 'a finger' : 'a pointer'} at ${dx}, ${dy}`);
      }
    }
});

test('every handle that is drawn is taken where it is drawn; a small box has its corners only', () => {
  for (const box of boxes())
    for (const how of [MOUSE, FINGER]) {
      const stands = standsAt(box, how.sizes);
      const small = Math.min(box.w, box.h) < 24;
      assert.equal(isSmall(box, how.sizes), small);
      for (const at of how.handles) {
        const pull = pullOf(at);
        const grip = gripAt(on(box, pull.x * stands.x, pull.y * stands.y), box, how);
        if (small && !isCorner(at)) assert.ok(!grip || isCorner(grip.at), `${said(box)}: no handle at a side`);
        else assert.deepEqual(grip, { kind: 'handle', at }, `${said(box)}, ${at}`);
      }
    }
});

test('a side of 24 px has its handles, by a hair of dust under it too', () => {
  const wide = (h: number): boolean => isSmall({ x: 0, y: 0, w: 300, h }, DESK_SIZES);
  assert.deepEqual([wide(24), wide(23.9999), wide(23.98), wide(6)], [false, false, true, true]);
});

test('a target is 44 px across under a finger, however small the box: it grows outwards', () => {
  for (const box of boxes()) {
    const stands = standsAt(box, TOUCH_SIZES);
    const across = (y: number): number => {
      let found = 0;
      for (let x = 0; x < stands.x + 60; x += 0.5) if (gripAt(on(box, x, y), box, FINGER)?.at === 'se') found += 0.5;
      return found;
    };
    assert.ok(Math.abs(across(stands.y) - 44) <= 1, `${said(box)}: ${across(stands.y)}`);
  }
});

test('by a pointer a target is 20 px, less where a quarter of the side is less than its half', () => {
  const box = { x: 0, y: 0, w: 200, h: 100 };
  const taken = (x: number, y: number): string => name(gripAt({ x, y }, box, MOUSE));
  assert.deepEqual([taken(210, 100), taken(210.1, 100), taken(190, 100), taken(189.9, 100), taken(200, 90), taken(200, 89.9)], ['handle se', 'the thing', 'handle se', 'the thing', 'handle se', 'the thing']);
  assert.deepEqual([taken(200, 50), taken(200, 61), taken(100, 0), taken(100, -10.1)], ['handle e', 'the thing', 'handle n', 'the thing']);
  // 24 px square: three in a row stand 12 px apart, and each place is the nearest one's.
  const tight = { x: 0, y: 0, w: 24, h: 24 };
  assert.deepEqual([[24, 5], [24, 7], [24, 12], [19, 12], [17, 12]].map(([x, y]) => name(gripAt({ x: x!, y: y! }, tight, MOUSE))), ['handle ne', 'handle e', 'handle e', 'handle e', 'the thing']);
});

test('only the handles asked for are there: words have no corner of a picture, a picture no side', () => {
  const box = { x: 0, y: 0, w: 200, h: 100 };
  assert.equal(gripAt({ x: 200, y: 100 }, box, { ...MOUSE, handles: ['e', 'w'] }), null);
  assert.deepEqual(gripAt({ x: 200, y: 50 }, box, { ...MOUSE, handles: ['e', 'w'] }), { kind: 'handle', at: 'e' });
  assert.equal(gripAt({ x: 200, y: 50 }, box, { ...MOUSE, handles: CORNERS }), null);
});

test('the zones: 20 px square, 15 px out of each corner, turned with the box; never in it, never over a handle', () => {
  const turning: Gripped = { ...MOUSE, turns: 'zones' };
  for (const box of boxes()) {
    const stands = standsAt(box, DESK_SIZES);
    for (const at of CORNERS) {
      const pull = pullOf(at);
      const out = 15 * Math.SQRT1_2;
      assert.deepEqual(gripAt(on(box, pull.x * (stands.x + out), pull.y * (stands.y + out)), box, turning), { kind: 'zone', at }, `${said(box)}, ${at}`);
    }
    for (let x = -stands.x - 40; x <= stands.x + 40; x += Math.max(3.7, box.w / 60))
      for (let y = -stands.y - 40; y <= stands.y + 40; y += Math.max(3.7, box.h / 60)) {
        const place = on(box, x, y);
        const grip = gripAt(place, box, turning);
        if (grip?.kind !== 'zone') continue;
        const own = intoBox(place, box);
        assert.ok(Math.abs(own.x) > box.w / 2 && Math.abs(own.y) > box.h / 2, `${said(box)}: outside of it, past a corner`);
        assert.equal(gripAt(place, box, MOUSE), null, `${said(box)}: a handle comes first`);
      }
  }
  assert.equal(gripAt({ x: 212, y: 112 }, { x: 0, y: 0, w: 200, h: 100 }, MOUSE), null, 'not where nothing turns');
  assert.equal(gripAt({ x: 212, y: 112 }, { x: 0, y: 0, w: 200, h: 100 }, { ...turning, finger: true })?.kind, 'handle', 'a finger finds the handle there, not a zone it cannot see');
  for (const turns of ['zones', 'knob'] as const) assert.equal(gripAt({ x: 212, y: 112 }, { x: 0, y: 0, w: 200, h: 100 }, { ...FINGER, handles: ['e', 'w'], turns }), null, 'nor where a corner has no handle');
});

test('the knob: 24 px above the middle of the top, turned with the box; between it and a corner, the nearer', () => {
  const turning: Gripped = { ...FINGER, turns: 'knob' };
  for (const box of boxes()) {
    const at = knobOf(box, TOUCH_SIZES);
    assert.deepEqual(gripAt(at, box, turning), { kind: 'knob', at: 'n' }, said(box));
    const own = intoBox(at, box);
    assert.ok(Math.abs(own.x) < 1e-9 && Math.abs(own.y + standsAt(box, TOUCH_SIZES).y + 24) < 1e-9, said(box));
  }
  const thin = { x: 0, y: 0, w: 30, h: 200 };
  assert.deepEqual([[15, -24], [2, -20], [-1, -4], [-3, -2]].map(([x, y]) => name(gripAt({ x: x!, y: y! }, thin, turning))), ['knob n', 'knob n', 'handle nw', 'handle nw']);
  assert.equal(gripAt(knobOf(thin, TOUCH_SIZES), thin, FINGER), null, 'not where nothing turns');
});

test('the cursor is the one of the way a handle pulls on the screen: turned with its box', () => {
  const at = (kind: Grip['kind'], turn: number): string[] => HANDLES.map((way: HandleAt) => cursorOf({ kind, at: way }, turn));
  assert.deepEqual(at('handle', 0), ['resize-ns', 'resize-nesw', 'resize-ew', 'resize-nwse', 'resize-ns', 'resize-nesw', 'resize-ew', 'resize-nwse']);
  assert.deepEqual(at('handle', 40), ['resize-nesw', 'resize-ew', 'resize-nwse', 'resize-ns', 'resize-nesw', 'resize-ew', 'resize-nwse', 'resize-ns']);
  assert.deepEqual(at('handle', 20), at('handle', 0));
  assert.deepEqual(at('handle', -90), at('handle', 90));
  assert.deepEqual([cursorOf({ kind: 'zone', at: 'ne' }), cursorOf({ kind: 'zone', at: 'ne' }, 45), cursorOf({ kind: 'zone', at: 'ne' }, -400), cursorOf({ kind: 'knob', at: 'n' }, 180)], ['turn-ne', 'turn-e', 'turn-n', 'turn-s']);
});

test('the sizes are the stylesheet’s where it says one: a page may have its own; else those it would have said', () => {
  const said: Record<string, string> = { '--pu-selection-handle': ' 10px', '--pu-turn-stalk': '0px', '--pu-turn-zone': 'none' };
  const of = (token: string): string => said[token] ?? '';
  assert.deepEqual(gripSizes(false, of), { ...DESK_SIZES, mark: 10, stalk: 0 });
  assert.deepEqual(gripSizes(true, of), { ...TOUCH_SIZES, mark: 10, stalk: 0 });
  assert.deepEqual([gripSizes(false, () => ''), gripSizes(true, () => '')], [DESK_SIZES, TOUCH_SIZES]);
});
