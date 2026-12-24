// The loupe over a finger: where it stands in the window, what the application is given to paint by, and that it comes with a
// finger's drag alone and goes in the event that ends it. On a SelectionBox, a TurnHandle, a Handle and a point of one's own.
import { dom, pointer } from './dom.test-helper.ts';
import { frame, useTestClock } from './clock.test-helper.ts';
import { cleanup, mount, sizeAll } from './render.test-helper.ts';
import { afterEach, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useRef } from 'react';
import { flushSync } from 'react-dom';
import { AREA, down, FRAME, layArea, lookFor, move, onPage, up } from './canvas.test-helper.ts';
import { CanvasView } from './canvas-view.ts';
import { Frame } from './frame.ts';
import { Handle } from './handle.ts';
import { loupeAt, useLoupe, type Loupe, type LoupePaint, type LoupePlace } from './loupe.ts';
import { at, FINGER, HALF, mountPicture, pull } from './selection.test-helper.ts';
import { TurnHandle } from './turn-handle.ts';

useTestClock();
let laid: ReturnType<typeof layArea>;
let unsize: (() => void) | null = null;
const proto = (dom as unknown as { HTMLCanvasElement: { prototype: { getContext: unknown } } }).HTMLCanvasElement.prototype;
const none = proto.getContext;
let transform: number[] = [];
beforeEach(() => {
  laid = layArea();
  proto.getContext = function (this: HTMLCanvasElement) {
    return { canvas: this, setTransform: (...to: number[]) => void (transform = to), clearRect() {}, save() {}, restore() {} };
  };
});
afterEach(() => {
  cleanup();
  laid.undo();
  unsize?.();
  unsize = null;
  proto.getContext = none;
});

const glass = () => dom.document.querySelector<HTMLElement>('.pu-loupe');
const stands = () => [parseFloat(glass()!.style.left), parseFloat(glass()!.style.top)];
/** Near enough: a view's scale is written to seven places. */
const near = (place: LoupePlace | undefined, x: number, y: number, scale: number): void => {
  assert.ok(place && Math.hypot(place.at.x - x, place.at.y - y) < 1e-3 && Math.abs(place.scale.x - scale) < 1e-3 && place.scale.x === place.scale.y, JSON.stringify(place));
};
/** What was painted, and where the middle of the glass fell in the picture's units by the transform it was painted under. */
function painter() {
  const painted: LoupePlace[] = [];
  const paint: LoupePaint = (_, place) => {
    painted.push(place);
    const middle = { x: (place.size / 2 - transform[4]!) / transform[0]!, y: (place.size / 2 - transform[5]!) / transform[3]! };
    assert.ok(Math.hypot(middle.x - place.at.x, middle.y - place.at.y) < 1e-6);
  };
  return { painted, paint };
}

test('it stands straight over the finger; near the window’s top it goes round it, no nearer, to the side with room; and never past an edge', () => {
  const room = { width: 390, height: 800 };
  const [size, away] = [112, 112 / 2 + 28];
  assert.deepEqual(loupeAt({ x: 200, y: 400 }, size, room), { x: 144, y: 260, side: 0 });
  for (const x of [0, 40, 195, 250, 390])
    for (let y = 0; y <= 800; y += 5) {
      const now = loupeAt({ x, y }, size, room);
      assert.ok(now.x >= 8 && now.x + size <= 382 && now.y >= 8 && now.y + size <= 800, `${x}, ${y}: in the window`);
      const far = Math.hypot(now.x + size / 2 - x, now.y + size / 2 - y);
      assert.ok(far >= away - 1e-6, `${x}, ${y}: ${far} from the finger`);
    }
  assert.ok(loupeAt({ x: 100, y: 20 }, size, room).x > 100);
  assert.ok(loupeAt({ x: 300, y: 20 }, size, room).x + size < 300);
  assert.equal(loupeAt({ x: 210, y: 20 }, size, room, 1).side, 1, 'it keeps to the side it went');
  assert.equal(loupeAt({ x: 200, y: 400 }, size, { ...room, top: 400 }).y, 408, 'a notch is no room');
});

test('SelectionBox: a finger that drags has it, with the place under it in the middle; it goes as the finger lifts, and at Esc', async () => {
  const { painted, paint } = painter();
  const p = mountPicture('C', { selected: ['title'], loupe: paint });
  await pull(p, [at(400, 250), at(440, 250), at(500, 300)], { ...FINGER, release: false });
  const finger = onPage(at(500, 300));
  const over = loupeAt(finger, 112, { width: dom.document.documentElement.clientWidth || dom.innerWidth, height: dom.innerHeight });
  assert.deepEqual(stands(), [Math.round(over.x), Math.round(over.y)]);
  await frame();
  near(painted.at(-1), 500, 300, 2 * HALF);
  assert.equal(glass()!.getAttribute('aria-hidden'), 'true');
  await up(finger, FINGER);
  assert.equal(glass(), null);
  await pull(p, [at(500, 300), at(540, 300), at(600, 300)], { ...FINGER, release: false });
  assert.ok(glass());
  await act(async () => void dom.document.body.dispatchEvent(new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'Escape' })));
  assert.equal(glass(), null);
});

test('SelectionBox: a resize has the pulled corner in the middle, however far off it the finger is; a mouse, and a finger with no loupe asked for, have none', async () => {
  const { painted, paint } = painter();
  const p = mountPicture('C', { selected: ['photo'], loupe: paint });
  // The corner is at 1200, 500: held 10 units off.
  await pull(p, [at(1210, 510), at(1250, 550), at(1310, 610)], { ...FINGER, release: false });
  await frame();
  near(painted.at(-1), 1300, 600, 2 * HALF);
  await up(onPage(at(1310, 610)), FINGER);
  const count = painted.length;
  await pull(p, [at(1000, 350), at(1040, 350), at(1100, 350)]);
  assert.equal(painted.length, count, 'a mouse covers nothing');
  p.show({ loupe: undefined } as never);
  await pull(p, [at(1000, 350), at(1040, 350), at(1100, 350)], { ...FINGER, release: false });
  assert.equal(glass(), null);
});

test('SelectionBox: an application that ends the gesture while it is told of a move has no loupe left behind', async () => {
  const { paint } = painter();
  let ends = false;
  let ended = false;
  const p = mountPicture('C', {
    selected: ['title'],
    loupe: paint,
    onInput() {
      if (!ends || ended) return;
      ended = true;
      flushSync(() => p.select([]));
      assert.equal(glass(), null, 'taken away as the gesture ends');
    },
  });
  await pull(p, [at(400, 250), at(440, 250), at(480, 250)], { ...FINGER, release: false });
  assert.ok(glass());
  ends = true;
  await move(onPage(at(520, 260)), FINGER);
  await frame();
  assert.ok(ended);
  assert.equal(glass(), null);
  await up(onPage(at(520, 260)), FINGER);
  assert.equal(glass(), null);
});

test('TurnHandle: a finger on its knob has it; taken away with it in hand, it goes too', async () => {
  const { painted, paint } = painter();
  const root = dom.document.documentElement;
  root.setAttribute('data-density', 'touch');
  const m = mount(h(CanvasView, { frame: FRAME, children: h(TurnHandle, { box: { x: 800, y: 400, w: 400, h: 300 }, onInput() {}, onCommit() {}, loupe: paint }) }));
  const look = lookFor();
  const top = onPage(at(1000, 400), AREA, look);
  const knob = { x: top.x, y: top.y - 24 };
  await down(knob, FINGER);
  await move({ x: knob.x + 20, y: knob.y }, FINGER);
  await move({ x: knob.x + 40, y: knob.y }, FINGER);
  await frame();
  assert.ok(glass() && painted.length > 0);
  assert.ok(Math.abs(painted.at(-1)!.at.x - (1000 + 40 / look.scale)) < 1e-6);
  m.unmount();
  assert.equal(glass(), null);
  root.removeAttribute('data-density');
});

test('Handle: the place it has reached, in shares of the picture', async () => {
  unsize = sizeAll('pu-frame__picture', 400, 200);
  const { painted, paint } = painter();
  mount(h(Frame, { title: 'Glow', children: h(Handle, { kind: 'point', label: 'Light', x: 0.5, y: 0.5, selected: true, onInput() {}, onCommit() {}, loupe: paint }) }));
  const button = dom.document.querySelector('.pu-handle')!;
  const send = (type: string, x: number, pointerType = 'touch') => act(async () => (pointer(button, type, x, { y: 100, pointerType }), await frame()));
  await send('pointerdown', 200);
  await send('pointermove', 220);
  await send('pointermove', 280);
  await frame();
  assert.deepEqual(painted.at(-1), { at: { x: 0.7, y: 0.5 }, scale: { x: 800, y: 400 }, size: 112 });
  await send('pointerup', 280);
  assert.equal(glass(), null);
  const count = painted.length;
  for (const [type, x] of [['pointerdown', 200], ['pointermove', 220], ['pointermove', 280], ['pointerup', 280]] as const) await send(type, x, 'mouse');
  assert.equal(painted.length, count);
});

test('useLoupe: a point of the application’s own shows and hides it; it takes the theme it stands in, and goes with the part', async () => {
  let loupe!: Loupe;
  const { painted, paint } = painter();
  function Own() {
    const ref = useRef<HTMLDivElement | null>(null);
    loupe = useLoupe(ref, paint);
    return h('div', { 'data-theme': 'light' }, h('div', { ref }));
  }
  const m = mount(h(Own));
  loupe.show({ x: 300, y: 400 }, { x: 10, y: 20 }, 3);
  loupe.show({ x: 310, y: 400 }, { x: 12, y: 20 }, 3);
  assert.equal(painted.length, 1, 'painted as it comes, and then once a frame');
  await frame();
  assert.deepEqual([painted.length, painted.at(-1)!.at, painted.at(-1)!.scale], [2, { x: 12, y: 20 }, { x: 6, y: 6 }]);
  assert.equal(glass()!.getAttribute('data-theme'), 'light');
  assert.equal(dom.document.querySelectorAll('.pu-loupe').length, 1);
  m.unmount();
  assert.equal(glass(), null);
});
