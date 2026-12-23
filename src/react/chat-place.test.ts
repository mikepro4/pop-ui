// The arithmetic of a chat's window. Nothing here needs a page: a room, a place, and what becomes of it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CORNERS,
  carried,
  caughtAt,
  cornerCalled,
  cornerNear,
  dockTrack,
  dockWidthIn,
  firstPlace,
  foldedPlace,
  groundOf,
  inCorner,
  keep,
  largePlace,
  placeIn,
  resized,
  restingPlace,
  sizeByKey,
  stand,
  stretched,
  type ChatPlace,
  type Ground,
  type Pull,
  type Room,
} from './chat-place.ts';

const desk: Room = { w: 1440, h: 900, top: 8 };
const ground = groundOf(desk);
const PULLS: readonly Pull[] = ['n', 'e', 's', 'w', 'ne', 'nw', 'se', 'sw'];

/** Whole pixels, no less than nothing, and inside: 8 px from the edges, and under what is kept free at the top. */
function assertInside(place: ChatPlace, room: Room, why: string): void {
  for (const key of ['x', 'y', 'w', 'h'] as const) assert.ok(Number.isInteger(place[key]) && place[key] >= 0, `${why}: ${key} is ${place[key]}`);
  assert.ok(place.x + place.w <= Math.max(0, room.w - 8), `${why}: past the right (${JSON.stringify(place)})`);
  assert.ok(place.y + place.h <= Math.max(0, room.h - 8), `${why}: past the foot (${JSON.stringify(place)})`);
  if (room.w >= 16) assert.ok(place.x >= 8, `${why}: past the left (${JSON.stringify(place)})`);
  if (room.h >= room.top + 8) assert.ok(place.y >= room.top, `${why}: past the top (${JSON.stringify(place)})`);
}

/** Rooms of every kind, from none at all to a wall of screens. */
function* rooms(): Generator<Room> {
  for (const w of [0, 7, 16, 200, 335, 336, 337, 640, 1023.5, 1440, 3840]) {
    for (const h of [0, 9, 120, 415, 416, 480, 900.25, 2160]) for (const top of [0, 8, 56]) yield { w, h, top };
  }
}

test('the bounds: 320 × 400 to 640 × 85 % of the height, unless the application says otherwise', () => {
  assert.deepEqual(groundOf({ w: 1440, h: 901, top: 8 }), {
    across: { whole: 1440, from: 8, to: 1432, least: 320, most: 640 },
    down: { whole: 901, from: 8, to: 893, least: 400, most: 765 },
  });
  const own = groundOf(desk, { minW: 200.2, maxW: 500.9, minH: 100, maxH: 300 });
  assert.deepEqual([own.across.least, own.across.most, own.down.least, own.down.most], [201, 500, 100, 300], 'a least up, a greatest down');
});

test('the bounds in a room too small for them: the room wins, and a least wins over a greatest', () => {
  const small = groundOf({ w: 300, h: 420, top: 8 });
  assert.deepEqual([small.across.least, small.across.most], [284, 284], 'narrower than the least: all there is');
  assert.deepEqual([small.down.least, small.down.most], [400, 400], '85 % of 420 is under the least: the least');
  const crossed = groundOf(desk, { minW: 500, maxW: 400 });
  assert.deepEqual([crossed.across.least, crossed.across.most], [500, 500]);
});

test('bounds that are no sizes are as if nobody had given them; no limit is a limit too', () => {
  const odd = groundOf(desk, { minW: Number.NaN, minH: -40, maxW: Number.NaN, maxH: -1 });
  assert.deepEqual(odd, ground);
  const free = groundOf(desk, { maxW: Infinity, maxH: Infinity });
  assert.deepEqual([free.across.most, free.down.most], [1424, 884], 'as large as the room');
  assert.deepEqual(groundOf({ w: Number.NaN, h: Number.NaN, top: Number.NaN }), groundOf({ w: 0, h: 0, top: 8 }));
});

test('a window that was never placed: 380 × 560 in the corner at the end of the foot', () => {
  assert.deepEqual(firstPlace(ground), { x: 1052, y: 332, w: 380, h: 560 });
  assert.deepEqual(firstPlace(ground, true), { x: 8, y: 332, w: 380, h: 560 }, 'read from the right, the end is the left');
});

test('a place is whole and inside, whatever was given and whatever it stands in', () => {
  const given: Partial<ChatPlace>[] = [
    {},
    { x: -400, y: -400, w: 380, h: 560 },
    { x: 9000, y: 9000, w: 9000, h: 9000 },
    { x: 100.4, y: 99.6, w: 380.5, h: 559.5 },
    { x: Number.NaN, y: Infinity, w: Number.NaN, h: -3 },
    { x: 0, y: 0, w: 0, h: 0 },
  ];
  for (const room of rooms()) {
    const here = groundOf(room);
    for (const one of given) assertInside(placeIn(one, here), room, `${JSON.stringify(one)} in ${JSON.stringify(room)}`);
    assertInside(largePlace(here), room, `the large window in ${JSON.stringify(room)}`);
  }
});

test('what is no number in a place is as in the first place', () => {
  assert.deepEqual(placeIn({ x: Number.NaN, y: 40, w: -1, h: Number.NaN }, ground), { x: 1052, y: 40, w: 380, h: 560 });
  assert.deepEqual(placeIn({ x: 40, y: 40, w: 400, h: -1 }, ground), { x: 40, y: 40, w: 400, h: 560 }, 'and a size under nothing is none');
  assert.deepEqual(placeIn({ x: 40, y: 40, w: 100, h: 100 }, ground), { x: 40, y: 40, w: 320, h: 400 }, 'too small is made the least');
});

test('a place saved on a larger screen opens inside a smaller one', () => {
  const saved: ChatPlace = { x: 2452, y: 832, w: 600, h: 1100 };
  assert.deepEqual(placeIn(saved, ground), { x: 832, y: 127, w: 600, h: 765 });
  assert.deepEqual(placeIn(saved, groundOf({ w: 400, h: 500, top: 56 })), { x: 8, y: 67, w: 384, h: 425 });
});

test('a window keeps its distance from the corner it is nearest to: at the right, it stays at the right', () => {
  const wider = groundOf({ w: 1920, h: 1080, top: 8 });
  const at = (place: ChatPlace) => stand(keep(place, ground), wider);
  assert.deepEqual(at({ x: 1052, y: 332, w: 380, h: 560 }), { x: 1532, y: 512, w: 380, h: 560 }, 'the right and the foot');
  assert.deepEqual(at({ x: 20, y: 30, w: 380, h: 560 }), { x: 20, y: 30, w: 380, h: 560 }, 'the left and the top');
  assert.deepEqual(at({ x: 1000, y: 30, w: 380, h: 560 }), { x: 1480, y: 30, w: 380, h: 560 }, 'the right and the top');
  assert.deepEqual(at({ x: 530, y: 170, w: 380, h: 560 }), { x: 1010, y: 350, w: 380, h: 560 }, 'in the very middle: the right and the foot');
});

test('a page that gets smaller and larger again gives a window back as it was', () => {
  const places: ChatPlace[] = [
    { x: 1052, y: 332, w: 380, h: 560 },
    { x: 700, y: 60, w: 640, h: 765 },
    { x: 8, y: 8, w: 320, h: 400 },
    { x: 333, y: 217, w: 401, h: 503 },
  ];
  for (const place of places) {
    const kept = keep(place, ground);
    assert.deepEqual(stand(kept, ground), place, 'kept and put back at once');
    for (const room of rooms()) assertInside(stand(kept, groundOf(room)), room, `${JSON.stringify(place)} in ${JSON.stringify(room)}`);
    assert.deepEqual(stand(kept, ground), place, 'after every other room');
  }
});

test('a window that has to be smaller is still as far from the sides it hangs on', () => {
  const kept = keep({ x: 780, y: 100, w: 640, h: 760 }, ground);
  assert.deepEqual(stand(kept, groundOf({ w: 640, h: 700, top: 8 })), { x: 8, y: 65, w: 624, h: 595 });
  assert.deepEqual(stand(keep({ x: 40, y: 20, w: 600, h: 700 }, ground), groundOf({ w: 700, h: 600, top: 8 })), { x: 40, y: 20, w: 600, h: 510 });
});

test('carried: its size as it was, stopped at the margins and under what is kept free', () => {
  const place: ChatPlace = { x: 500, y: 200, w: 380, h: 560 };
  assert.deepEqual(carried(place, 100, 40, ground), { x: 600, y: 240, w: 380, h: 560 });
  assert.deepEqual(carried(place, 0.4, -0.6, ground), { x: 500, y: 199, w: 380, h: 560 }, 'whole pixels');
  assert.deepEqual(carried(place, -9999, -9999, ground), { x: 8, y: 8, w: 380, h: 560 });
  assert.deepEqual(carried(place, 9999, 9999, ground), { x: 1052, y: 332, w: 380, h: 560 });
  assert.equal(carried(place, 0, -9999, groundOf({ ...desk, top: 56 })).y, 56);
});

test('stretched: each edge and each corner, and what is opposite does not move', () => {
  const place: ChatPlace = { x: 500, y: 150, w: 400, h: 500 };
  const right = place.x + place.w;
  const foot = place.y + place.h;
  for (const pull of PULLS) {
    for (const [dx, dy] of [[24, 16], [-24, -16], [9999, 9999], [-9999, -9999], [0.5, 0.5]] as const) {
      const after = stretched(pull, place, dx, dy, ground);
      const why = `${pull} by ${dx}, ${dy}`;
      assertInside(after, desk, why);
      assert.ok(after.w >= 320 && after.w <= 640 && after.h >= 400 && after.h <= 765, `${why}: ${JSON.stringify(after)}`);
      if (pull.endsWith('w')) assert.equal(after.x + after.w, right, `${why}: the right`);
      else assert.equal(after.x, place.x, `${why}: the left`);
      if (pull.startsWith('n')) assert.equal(after.y + after.h, foot, `${why}: the foot`);
      else assert.equal(after.y, place.y, `${why}: the top`);
      if (!/[ew]/.test(pull)) assert.equal(after.w, place.w, `${why}: its width`);
      if (!/[ns]/.test(pull)) assert.equal(after.h, place.h, `${why}: its height`);
    }
  }
  assert.deepEqual(stretched('se', place, 24, 16, ground), { x: 500, y: 150, w: 424, h: 516 });
  assert.deepEqual(stretched('nw', place, 24, 16, ground), { x: 524, y: 166, w: 376, h: 484 });
});

test('stretched: the margin stops the edge that is pulled, and moves nothing else', () => {
  const place: ChatPlace = { x: 1000, y: 300, w: 400, h: 500 };
  assert.deepEqual(stretched('e', place, 500, 0, ground), { x: 1000, y: 300, w: 432, h: 500 });
  assert.deepEqual(stretched('s', place, 0, 500, ground), { x: 1000, y: 300, w: 400, h: 592 });
  const near: ChatPlace = { x: 30, y: 60, w: 400, h: 500 };
  assert.deepEqual(stretched('w', near, -500, 0, ground), { x: 8, y: 60, w: 422, h: 500 });
  assert.deepEqual(stretched('n', near, 0, -500, groundOf({ ...desk, top: 56 })), { x: 30, y: 56, w: 400, h: 504 });
});

test('a drag goes on in a room that got smaller under it: still whole and inside', () => {
  const place: ChatPlace = { x: 900, y: 300, w: 500, h: 560 };
  for (const room of rooms()) {
    const here = groundOf(room);
    for (const by of [-300, 0, 41, 300]) {
      assertInside(carried(place, by, -by, here), room, `carried in ${JSON.stringify(room)}`);
      for (const pull of PULLS) assertInside(stretched(pull, place, by, by, here), room, `${pull} in ${JSON.stringify(room)}`);
    }
  }
  const tall: ChatPlace = { x: 900, y: 8, w: 400, h: 765 };
  assert.deepEqual(stretched('e', tall, 10, 0, groundOf({ ...desk, h: 800 })), { x: 900, y: 8, w: 410, h: 680 }, 'shorter, and its top where it was');
});

test('resized outright: the opposite edge still while there is room, and then in from the margin', () => {
  const place: ChatPlace = { x: 500, y: 150, w: 400, h: 500 };
  assert.deepEqual(resized('e', place, { w: 408 }, ground), { x: 500, y: 150, w: 408, h: 500 });
  assert.deepEqual(resized('w', place, { w: 380 }, ground), { x: 520, y: 150, w: 380, h: 500 });
  assert.deepEqual(resized('s', place, { h: 9999 }, ground), { x: 500, y: 127, w: 400, h: 765 });
  assert.deepEqual(resized('w', place, { w: 9999 }, ground), { x: 260, y: 150, w: 640, h: 500 }, 'held to the widest, and its right where it was');
  const cornered = firstPlace(ground);
  assert.deepEqual(resized('e', cornered, { w: 420 }, ground), { x: 1012, y: 332, w: 420, h: 560 }, 'a window in the corner can be made larger');
  assert.deepEqual(resized('nw', cornered, { w: 600, h: 700 }, ground), { x: 832, y: 192, w: 600, h: 700 });
  for (const pull of PULLS) assertInside(resized(pull, cornered, { w: 9999, h: 9999 }, ground), desk, pull);
});

test('let go within 48 px of a corner it goes into it, 8 px from both sides; near one side alone it stays', () => {
  const size = { w: 380, h: 560 };
  const nearRight = 1440 - 380;
  const nearFoot = 900 - 560;
  assert.deepEqual(restingPlace({ x: 30, y: 30, ...size }, ground), { x: 8, y: 8, ...size });
  assert.deepEqual(restingPlace({ x: nearRight - 30, y: 30, ...size }, ground), { x: 1052, y: 8, ...size });
  assert.deepEqual(restingPlace({ x: 30, y: nearFoot - 30, ...size }, ground), { x: 8, y: 332, ...size });
  assert.deepEqual(restingPlace({ x: nearRight - 30, y: nearFoot - 30, ...size }, ground), { x: 1052, y: 332, ...size });
  assert.deepEqual(cornerNear({ x: 56, y: 56, ...size }, ground), { right: false, foot: false }, '48 px is near');
  for (const [x, y] of [[57, 8], [8, 57], [500, 8], [1052, 150]] as const) {
    assert.ok(cornerNear({ x, y, ...size }, ground) === null, `${x}, ${y}`);
    assert.deepEqual(restingPlace({ x, y, ...size }, ground), { x, y, ...size });
  }
  const wide = groundOf({ w: 440, h: 900, top: 8 });
  assert.deepEqual(cornerNear({ x: 20, y: 8, w: 380, h: 560 }, wide), { right: false, foot: false }, 'near both sides: the nearer');
  assert.deepEqual(cornerNear({ x: 40, y: 8, w: 380, h: 560 }, wide), { right: true, foot: false });
});

test('the corners by name: the start is the left, and the right where the page is read from the right', () => {
  const named = (mirrored: boolean) => CORNERS.map((name) => { const at = cornerCalled(name, mirrored); return `${at.foot ? 'foot' : 'top'} ${at.right ? 'right' : 'left'}`; });
  assert.deepEqual(named(false), ['top left', 'top right', 'foot left', 'foot right']);
  assert.deepEqual(named(true), ['top right', 'top left', 'foot right', 'foot left']);
  assert.deepEqual(inCorner({ right: true, foot: false }, { w: 400, h: 500 }, groundOf({ ...desk, top: 56 })), { x: 1032, y: 56, w: 400, h: 500 });
});

test('the large window: up to 960 wide, as tall as the room, in the middle', () => {
  assert.deepEqual(largePlace(ground), { x: 240, y: 8, w: 960, h: 884 });
  assert.deepEqual(largePlace(groundOf({ w: 900, h: 700, top: 56 })), { x: 8, y: 56, w: 884, h: 636 });
});

test('caught on its way: the point it was taken at stays under the pointer while its size goes on', () => {
  const going: ChatPlace = { x: 400, y: 200, w: 400, h: 500 };
  // Seen half as wide as it will be; taken a quarter of the way along its head.
  const caught = caughtAt(650, { x: 600, y: 120, w: 200, h: 300 }, going, ground);
  assert.deepEqual(caught, { x: 550, y: 120, w: 400, h: 500 });
  assert.equal(caught.x + 0.25 * caught.w, 650);
  assert.deepEqual(caughtAt(700, { x: 530, y: 260, w: 400, h: 500 }, going, ground), { x: 530, y: 260, w: 400, h: 500 }, 'of its last size already: just where it is seen');
  assert.deepEqual(caughtAt(20, { x: 8, y: 8, w: 0, h: 0 }, going, ground), { x: 20, y: 8, w: 400, h: 500 }, 'of no size yet: from where it was taken');
});

test('folded, the field stands in the window’s own corner, as far from the sides as the window was', () => {
  const field = { w: 340, h: 74 };
  assert.deepEqual(foldedPlace(keep({ x: 1052, y: 332, w: 380, h: 560 }, ground), field, ground), { corner: { right: true, foot: true }, x: 8, y: 8, w: 340 });
  assert.deepEqual(foldedPlace(keep({ x: 100, y: 60, w: 380, h: 560 }, ground), field, ground), { corner: { right: false, foot: false }, x: 100, y: 60, w: 340 });
  assert.deepEqual(foldedPlace(null, field, ground), { corner: { right: true, foot: true }, x: 16, y: 16, w: 340 }, 'from a column: the end of the foot, 16 px in');
  assert.deepEqual(foldedPlace(null, field, ground, true).corner, { right: false, foot: true });
  const atTop = keep({ x: 100, y: 8, w: 380, h: 560 }, ground);
  assert.equal(foldedPlace(atTop, field, groundOf({ ...desk, top: 56 })).y, 56, 'under what is kept free by now');
  assert.deepEqual(foldedPlace(null, field, groundOf({ w: 1440, h: 60, top: 8 })), { corner: { right: true, foot: true }, x: 16, y: 8, w: 340 }, 'in a room lower than the field: at its corner');
});

test('the folded field is inside whatever it stands in, and as narrow as it has to be', () => {
  const kepts = [null, keep({ x: 700, y: 60, w: 380, h: 560 }, ground), keep({ x: 200, y: 330, w: 380, h: 560 }, ground)];
  for (const room of rooms()) {
    // A container the field does not fit into at all is nothing the arithmetic can mend.
    if (room.w < 16 || room.h < room.top + 8 + 74) continue;
    const here: Ground = groundOf(room);
    for (const kept of kepts) {
      const { corner, x, y, w } = foldedPlace(kept, { w: 340, h: 74 }, here);
      const left = corner.right ? Math.floor(room.w) - x - w : x;
      const top = corner.foot ? Math.floor(room.h) - y - 74 : y;
      assertInside({ x: left, y: top, w, h: 74 }, room, `folded in ${JSON.stringify(room)}`);
    }
  }
});

test('the docked column: 300 to 480, 340 at rest; the application’s own numbers put in order', () => {
  assert.deepEqual(dockTrack(), { least: 300, most: 480, rest: 340 });
  assert.deepEqual(dockTrack({ min: 360, max: 320, rest: 100 }), { least: 360, most: 360, rest: 360 });
  assert.deepEqual(dockTrack({ min: Number.NaN, max: -1, rest: Number.NaN }), { least: 300, most: 480, rest: 340 });
  assert.deepEqual([undefined, Number.NaN, 200, 333.4, 900].map((width) => dockWidthIn(width, dockTrack())), [340, 340, 300, 333, 480]);
  assert.deepEqual(dockTrack({ max: Infinity }, 1200), { least: 300, most: 1200, rest: 340 }, 'no limit: what it stands in');
  assert.deepEqual(dockTrack({}, 280), { least: 280, most: 280, rest: 280 }, 'never wider than what it stands in');
});

test('a key on an edge: 8 px, 40 with ⇧, its ends by Home and End, its rest by ↵, and no other key', () => {
  const limits = { least: 300, most: 480, rest: 340 };
  const keys = { more: 'ArrowLeft', less: 'ArrowRight' };
  const by = (key: string, shiftKey = false, size = 400) => sizeByKey({ key, shiftKey }, size, limits, keys);
  assert.deepEqual([by('ArrowLeft'), by('ArrowRight'), by('ArrowLeft', true), by('ArrowRight', true)], [408, 392, 440, 360]);
  assert.deepEqual([by('Home'), by('End'), by('Enter')], [300, 480, 340]);
  assert.deepEqual([by('ArrowLeft', true, 470), by('ArrowRight', true, 310)], [480, 300], 'held to its ends');
  for (const key of ['ArrowUp', 'ArrowDown', ' ', 'Tab', 'Escape', 'a']) assert.equal(by(key), null, key);
  assert.deepEqual([sizeByKey({ key: 'ArrowLeft', shiftKey: false }, 3, { least: 1, most: 20, rest: 1 }, keys, 1), sizeByKey({ key: 'ArrowLeft', shiftKey: true }, 3, { least: 1, most: 20, rest: 1 }, keys, 1)], [4, 8], 'or by lines');
});
