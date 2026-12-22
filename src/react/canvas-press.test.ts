// Who a press on the picture is for: the order it is offered in, a tap and a drag, one input a frame wherever the picture
// goes meanwhile, and two hands (a second finger, a pen beside a palm). Through a CanvasView, with takers that only write
// down what they hear.
import { dom, key, pointer } from './dom.test-helper.ts';
import { frame, runFrame, useTestClock, wait } from './clock.test-helper.ts';
import { attachedListeners } from './listeners.test-helper.ts';
import { cleanup, mount } from './render.test-helper.ts';
import { afterEach, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useContext, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { AREA, areaOf, click, down, drag, drawnAt, FITTED, FRAME, layArea, move, onPage, rest, turnWheel, up } from './canvas.test-helper.ts';
import { CanvasContext, type CanvasKit } from './canvas-context.ts';
import { ORDER, type Grab, type Spot, type Taker } from './canvas-press.ts';
import { CanvasView, type HowSeen } from './canvas-view.ts';
import type { View } from './frame-view.ts';
import { Popover } from './popover.ts';

useTestClock();
let laid: ReturnType<typeof layArea>;
beforeEach(() => {
  dom.document.documentElement.setAttribute('data-os', 'mac');
  laid = layArea();
});
afterEach(() => {
  cleanup();
  laid.undo();
});

const near = (a: number, b: number, by = 1e-6): boolean => Math.abs(a - b) <= by;
const gestureNow = (): string | null => dom.document.documentElement.getAttribute('data-pu-gesture');
const FINGER = { pointerType: 'touch', pointerId: 5 };
const OTHER = { pointerType: 'touch', pointerId: 6 };
const PEN = { pointerType: 'pen', pointerId: 9 };

type Stage = { kit: CanvasKit; heard: string[]; spots: Spot[]; views: [View, HowSeen][]; take(taker: Partial<Taker>): () => void; show(view: View): void };
/** A view, and a way to add takers to it. */
function stage(more: { view?: View; children?: ReactNode } = {}): Stage {
  const out: Stage = { kit: null as unknown as CanvasKit, heard: [], spots: [], views: [], take: (taker) => out.kit.presses.take({ order: ORDER.things, ...taker }), show: () => {} };
  function Inside(): null {
    out.kit = useContext(CanvasContext)!;
    return null;
  }
  function Stage(): ReactNode {
    const [view, setView] = useState<View>(more.view ?? { zoom: 1 / FITTED, x: 0.5, y: 0.5 });
    out.show = (next) => flushSync(() => setView(next));
    return h(CanvasView, { frame: FRAME, view, onView: (next, how) => (out.views.push([next, how]), setView(next)), children: [h(Inside, { key: 'i' }), more.children] });
  }
  mount(h(Stage));
  return out;
}
/** A grab that writes down its life. */
const noted = (s: Stage, name: string, more: Partial<Grab> = {}): Grab => ({
  tap: () => void s.heard.push(`${name} tap`),
  start: () => void s.heard.push(`${name} start`),
  move: (spot) => {
    s.heard.push(`${name} move`);
    s.spots.push(spot);
  },
  end: (spot) => {
    s.heard.push(`${name} end`);
    s.spots.push(spot);
  },
  cancel: () => void s.heard.push(`${name} cancel`),
  done: () => void s.heard.push(`${name} done`),
  ...more,
});

test('a press is offered in order; the tap goes to the first that has one, the drag to the first that can give it', async () => {
  const s = stage();
  s.take({ order: ORDER.things, press: () => noted(s, 'thing') });
  s.take({ order: ORDER.handles, press: () => (s.heard.push('handles asked'), null) });
  const tapOnly = s.take({ order: ORDER.zones, press: () => ({ tap: () => void s.heard.push('zone tap'), done: () => void s.heard.push('zone done') }) });
  s.take({ order: ORDER.ground, press: () => (s.heard.push('never asked'), null) });
  await click({ x: 300, y: 300 });
  assert.deepEqual(s.heard, ['handles asked', 'zone tap', 'zone done', 'thing done']);
  s.heard.length = 0;
  await drag([{ x: 300, y: 300 }, { x: 320, y: 300 }]);
  assert.deepEqual(s.heard, ['handles asked', 'thing start', 'thing move', 'thing end', 'zone done', 'thing done']);
  s.heard.length = 0;
  tapOnly();
  await click({ x: 300, y: 300 });
  assert.deepEqual(s.heard, ['handles asked', 'thing tap', 'thing done']);
});

test('a place is told in the frame’s units, with a slack as wide as the hand: 4 px, 14 under a finger', async () => {
  const s = stage();
  const spots: Spot[] = [];
  s.take({ press: (spot) => (spots.push(spot), noted(s, 'thing')) });
  await click(onPage({ x: 700, y: 400 }), { shiftKey: true });
  await click(onPage({ x: 700, y: 400 }), { ...FINGER, metaKey: true });
  assert.ok(spots.every(({ at }) => near(at.x, 700) && near(at.y, 400)));
  assert.deepEqual(spots.map(({ slack, touch, shift, command }) => [Math.round(slack * 1e6) / 1e6, touch, shift, command]), [[4, false, true, false], [14, true, false, true]]);
  await act(async () => s.kit.surface.zoomTo(4));
  await wait(300);
  spots.length = 0;
  await click({ x: 500, y: 300 });
  assert.ok(near(spots[0]!.slack, 1));
});

test('one input a frame, whatever the pointer sends; nothing is measured while it moves; the last place is the end', async () => {
  const s = stage();
  s.take({ press: () => noted(s, 'thing') });
  await down({ x: 300, y: 300 });
  await move({ x: 310, y: 300 });
  laid.asked = 0;
  for (let i = 1; i <= 20; i += 1) {
    for (const part of [0, 0.3, 0.6]) await act(async () => pointer(areaOf(), 'pointermove', 310 + i * 3 + part, { y: 300 }));
    await frame();
  }
  assert.equal(laid.asked, 0);
  await up({ x: 400, y: 310 });
  assert.equal(s.heard.filter((word) => word === 'thing move').length, 1 + 20 + 1, 'one for each frame, and the release’s own place');
  assert.ok(near(s.spots.at(-1)!.at.x - s.spots[0]!.at.x, 90) && near(s.spots.at(-1)!.at.y - s.spots[0]!.at.y, 10));
});

test('⇧ or ⌥ pressed while the hand rests counts there and then; in a frame the hand moves in too, once', async () => {
  const s = stage();
  s.take({ press: () => noted(s, 'thing') });
  await drag([{ x: 300, y: 300 }, { x: 340, y: 300 }], {}, false);
  s.heard.length = s.spots.length = 0;
  const held = async (type: 'keydown' | 'keyup', name: string, more = {}): Promise<KeyboardEvent> => {
    const event = new dom.KeyboardEvent(type, { bubbles: true, cancelable: true, key: name, ...more });
    await act(async () => void areaOf().dispatchEvent(event));
    return event;
  };
  await held('keydown', 'Shift', { shiftKey: true });
  assert.deepEqual(s.heard, [], 'not before the frame');
  await frame();
  await frame();
  assert.deepEqual(s.heard, ['thing move']);
  assert.ok(s.spots[0]!.shift && near(s.spots[0]!.px.x, 300));
  // The hand moves, and in the same frame, after it, ⌥ is pressed: one telling, with both.
  await act(async () => pointer(areaOf(), 'pointermove', 350, { y: 300, shiftKey: true }));
  assert.ok((await held('keydown', 'Alt', { shiftKey: true, altKey: true })).defaultPrevented, 'the window’s own menu does not open under a drag');
  await frame();
  await frame();
  assert.deepEqual(s.heard, ['thing move', 'thing move']);
  assert.deepEqual([s.spots[1]!.shift, s.spots[1]!.alt, near(s.spots[1]!.px.x, 310)], [true, true, true]);
  await held('keydown', 'a', { shiftKey: true, altKey: true });
  await frame();
  assert.equal(s.heard.length, 2, 'a letter is nobody’s');
  // Let go of just before the release: the end is without it.
  await held('keyup', 'Shift', { altKey: true });
  await up({ x: 350, y: 300 }, { altKey: true });
  assert.deepEqual(s.heard.slice(2), ['thing move', 'thing end', 'thing done']);
  assert.deepEqual(s.spots.slice(2).map(({ shift, alt }) => [shift, alt]), [[false, true], [false, true]]);
  assert.ok(!(await held('keydown', 'Alt', { altKey: true })).defaultPrevented, 'and after it the key is the window’s');
});

test('a view given anew under a drag is told when React has drawn it, not while it does', async () => {
  const s = stage();
  let drawing = false;
  const during: boolean[] = [];
  s.take({ press: () => noted(s, 'thing', { move: () => void during.push(drawing) }) });
  await drag([{ x: 300, y: 300 }, { x: 340, y: 300 }], {}, false);
  during.length = 0;
  await act(async () => {
    drawing = true;
    s.show({ zoom: 2 / FITTED, x: 0.5, y: 0.5 });
    drawing = false;
  });
  assert.deepEqual(during, [false]);
  await up({ x: 340, y: 300 });
});

test('a wheel under a drag moves the picture, and the thing stays under the pointer: told once in that frame', async () => {
  const s = stage();
  s.take({ press: () => noted(s, 'thing') });
  await drag([{ x: 300, y: 300 }, { x: 340, y: 300 }], {}, false);
  const before = s.spots.at(-1)!;
  s.heard.length = 0;
  turnWheel({ deltaX: 50, deltaY: 0 });
  await frame();
  assert.deepEqual(s.heard, ['thing move'], 'the pointer has not moved, the picture has');
  assert.ok(near(s.spots.at(-1)!.at.x, before.at.x + 50) && near(s.spots.at(-1)!.px.x, before.px.x));
  s.heard.length = 0;
  turnWheel({ deltaX: 50, deltaY: 0 });
  // With nothing awaited in between: a timer ends the wheel's run, and on a slow machine it would be over before the frame.
  await act(async () => {
    pointer(areaOf(), 'pointermove', 350, { y: 300 });
    runFrame();
  });
  assert.deepEqual(s.heard, ['thing move'], 'both in one frame: one input, with both in it');
  assert.ok(near(s.spots.at(-1)!.at.x, before.at.x + 110));
  await up({ x: 350, y: 300 });
  await wait(200);
});

test('the page scrolled under a drag: the area is measured once, and the thing is where the pointer is', async () => {
  const s = stage();
  s.take({ press: () => noted(s, 'thing') });
  await drag([{ x: 300, y: 300 }, { x: 340, y: 300 }], {}, false);
  const before = s.spots.at(-1)!;
  laid.now.top -= 60;
  laid.asked = 0;
  await act(async () => void dom.dispatchEvent(new dom.Event('scroll')));
  await move({ x: 341, y: 300 });
  assert.ok(near(s.spots.at(-1)!.at.y, before.at.y + 60));
  await move({ x: 342, y: 300 });
  assert.equal(laid.asked, 1);
  await up({ x: 342, y: 300 });
});

test('Esc, a lost pointer and a window that is left cancel; what is left of the press says nothing', async () => {
  const s = stage();
  s.take({ press: () => noted(s, 'thing', { cursor: 'arrow' }) });
  const ends: [string, () => void][] = [
    ['Esc', () => key(areaOf(), 'keydown', 'Escape')],
    ['pointercancel', () => pointer(areaOf(), 'pointercancel', 340, { y: 300 })],
    ['blur', () => void dom.dispatchEvent(new dom.Event('blur'))],
  ];
  for (const [what, end] of ends) {
    s.heard.length = 0;
    await drag([{ x: 300, y: 300 }, { x: 340, y: 300 }], {}, false);
    assert.equal(gestureNow(), 'arrow');
    await act(async () => end());
    await move({ x: 380, y: 300 });
    await up({ x: 380, y: 300 });
    assert.deepEqual(s.heard, ['thing start', 'thing move', 'thing cancel', 'thing done'], what);
    assert.equal(gestureNow(), null);
  }
  // A press that has not travelled is over without a word, but over.
  for (const [what, end] of ends.slice(1)) {
    s.heard.length = 0;
    await down({ x: 300, y: 300 });
    await act(async () => end());
    await up({ x: 300, y: 300 });
    assert.deepEqual(s.heard, ['thing done'], `${what}, before it travelled`);
  }
});

test('a drag that a part refuses is nobody’s, and leaves no cursor', async () => {
  const s = stage();
  s.take({ press: () => noted(s, 'thing', { start: () => (s.heard.push('refused'), false), cursor: 'arrow' }) });
  await drag([{ x: 300, y: 300 }, { x: 340, y: 300 }]);
  assert.deepEqual(s.heard, ['refused', 'thing done']);
  assert.equal(gestureNow(), null);
  await click({ x: 300, y: 300 });
  assert.deepEqual(s.heard.slice(2), ['thing tap', 'thing done'], 'and the next press is whole');
});

test('a second finger gives back what the first had, and the view goes with the two from where it stands', async () => {
  const s = stage();
  s.take({ press: () => noted(s, 'thing') });
  await drag([{ x: 300, y: 300 }, { x: 340, y: 300 }], FINGER, false);
  const before = drawnAt();
  await down({ x: 500, y: 300 }, OTHER);
  assert.deepEqual(s.heard, ['thing start', 'thing move', 'thing cancel', 'thing done']);
  await frame();
  assert.deepEqual(drawnAt(), before, 'no jump as it lands');
  await act(async () => {
    pointer(areaOf(), 'pointermove', 360, { y: 320, ...FINGER });
    pointer(areaOf(), 'pointermove', 520, { y: 320, ...OTHER });
  });
  await frame();
  const moved = drawnAt();
  assert.ok(near(moved.x, before.x + 20) && near(moved.y, before.y + 20) && near(moved.scale, before.scale));
  await up({ x: 520, y: 320 }, OTHER);
  assert.ok(near(drawnAt().x, moved.x, 0.5) && near(drawnAt().y, moved.y, 0.5), 'nor as it lifts');
  // The finger that stays does nothing until it is lifted and pressed again.
  await move({ x: 420, y: 400 }, FINGER);
  await up({ x: 420, y: 400 }, FINGER);
  assert.equal(s.heard.length, 4);
  assert.deepEqual(s.views.map(([, how]) => how), ['pan']);
  await click({ x: 420, y: 400 }, FINGER);
  assert.deepEqual(s.heard.slice(4), ['thing tap', 'thing done']);
});

test('two fingers before the first has travelled: the press is over, and no tap of it is left', async () => {
  const s = stage();
  s.take({ press: () => noted(s, 'thing') });
  await down({ x: 300, y: 300 }, FINGER);
  await down({ x: 500, y: 300 }, OTHER);
  assert.deepEqual(s.heard, ['thing done']);
  await up({ x: 300, y: 300 }, FINGER);
  await up({ x: 500, y: 300 }, OTHER);
  assert.deepEqual(s.heard, ['thing done']);
  assert.equal(s.views.length, 0, 'and a view held and not moved is not told');
});

test('a pen draws beside a resting palm: the palm chooses nothing, moves nothing, and is no second finger', async () => {
  const s = stage();
  s.take({ press: () => noted(s, 'thing') });
  await down({ x: 600, y: 500 }, FINGER);
  s.heard.length = 0;
  await down({ x: 300, y: 300 }, PEN);
  assert.deepEqual(s.heard, ['thing done'], 'the palm’s press ends as the pen lands');
  s.heard.length = 0;
  await move({ x: 320, y: 300 }, PEN);
  await down({ x: 640, y: 520 }, OTHER);
  const before = drawnAt();
  await act(async () => pointer(areaOf(), 'pointermove', 700, { y: 560, ...OTHER }));
  await move({ x: 340, y: 300 }, PEN);
  assert.deepEqual(drawnAt(), before, 'two parts of a palm are no pinch');
  await up({ x: 700, y: 560 }, OTHER);
  await up({ x: 340, y: 300 }, PEN);
  await up({ x: 600, y: 500 }, FINGER);
  assert.deepEqual(s.heard, ['thing start', 'thing move', 'thing move', 'thing end', 'thing done']);
  await click({ x: 600, y: 500 }, FINGER);
  assert.deepEqual(s.heard.slice(-2), ['thing tap', 'thing done'], 'a finger is a finger again');
  assert.equal(s.views.length, 0);
});

test('a pen that lands while two fingers hold the view ends their hold where it is', async () => {
  const s = stage();
  s.take({ press: () => noted(s, 'thing') });
  await down({ x: 300, y: 300 }, FINGER);
  await down({ x: 500, y: 300 }, OTHER);
  await act(async () => pointer(areaOf(), 'pointermove', 540, { y: 300, ...OTHER }));
  await frame();
  await down({ x: 700, y: 100 }, PEN);
  assert.deepEqual(s.views.map(([, how]) => how), ['pinch'], 'told as far as they had brought it');
  const before = drawnAt();
  await act(async () => pointer(areaOf(), 'pointermove', 620, { y: 300, ...OTHER }));
  await frame();
  assert.deepEqual(drawnAt(), before);
  await up({ x: 700, y: 100 }, PEN);
  assert.deepEqual(s.heard.slice(-2), ['thing tap', 'thing done']);
});

test('the cursor is the first part’s that is under the pointer, asked once a frame, and follows the picture too', async () => {
  const s = stage();
  const asked: (string | null)[] = [];
  s.take({ order: ORDER.handles, over: (spot) => (spot && spot.at.x > 900 ? 'resize-ew' : undefined) });
  s.take({ order: ORDER.things, over: (spot) => void asked.push(spot && 'here') });
  await rest(onPage({ x: 800, y: 500 }));
  assert.equal(areaOf().getAttribute('data-pu-cursor'), null);
  asked.length = 0;
  await act(async () => {
    for (let i = 0; i < 5; i += 1) pointer(areaOf(), 'pointermove', onPage({ x: 901 + i, y: 500 }).x, { y: 300, buttons: 0 });
  });
  assert.equal(asked.length, 0, 'not in the event');
  await frame();
  assert.deepEqual(asked, [null], 'once, and a part after the one that answered hears it is not on its own');
  assert.equal(areaOf().getAttribute('data-pu-cursor'), 'resize-ew');
  turnWheel({ deltaX: -100, deltaY: 0 });
  await frame();
  assert.equal(areaOf().getAttribute('data-pu-cursor'), null, 'the picture has gone from under it');
  await act(async () => pointer(areaOf(), 'pointerleave', 0, { y: 0, buttons: 0 }));
  await frame();
  assert.equal(asked.at(-1), null);
  await wait(200);
});

test('a double press is offered in order; under a finger one that is nobody’s fits the picture', async () => {
  const s = stage();
  const twice = (at: { x: number; y: number }, more: object = {}): void => act(() => void areaOf().dispatchEvent(new dom.MouseEvent('dblclick', { bubbles: true, clientX: at.x, clientY: at.y, ...more })));
  s.take({ press: () => noted(s, 'thing'), double: (spot) => spot.at.x < 960 && Boolean(s.heard.push('double')) });
  await click({ x: 300, y: 300 });
  await click({ x: 300, y: 300 });
  twice({ x: 300, y: 300 });
  assert.deepEqual(s.heard.filter((word) => word === 'double'), ['double']);
  twice({ x: 300, y: 300 }, { shiftKey: true });
  twice({ x: 700, y: 300 });
  assert.equal(s.heard.filter((word) => word === 'double').length, 1);
  assert.equal(s.views.length, 0, 'a mouse’s fits nothing');
  s.heard.length = 0;
  await click({ x: 300, y: 300 }, FINGER);
  await click({ x: 300, y: 300 }, FINGER);
  twice({ x: 300, y: 300 });
  assert.deepEqual(s.heard, ['thing tap', 'thing done', 'thing tap', 'double', 'thing done'], 'the finger’s own is told once, after its tap');
  await click({ x: 700, y: 300 }, FINGER);
  await click({ x: 700, y: 300 }, FINGER);
  assert.deepEqual(s.views.map(([, how]) => how), ['fit']);
  await wait(300);
});

test('a press that closes something over the picture does nothing on it', async () => {
  const s = stage({ children: h(Popover, { key: 'p', defaultOpen: true, label: 'More', trigger: h('button', {}, 'More'), children: 'Words' }) });
  s.take({ press: () => noted(s, 'thing') });
  await act(async () => runFrame());
  await click({ x: 300, y: 300 });
  assert.deepEqual(s.heard, []);
  assert.ok(dom.document.activeElement === areaOf(), 'the keyboard is the picture’s all the same');
  await wait(200);
  await click({ x: 300, y: 300 });
  assert.deepEqual(s.heard, ['thing tap', 'thing done']);
});

test('⌃ with a press on a Mac is a right click, and nobody’s drag; the other buttons are nobody’s', async () => {
  const s = stage();
  const platform = Object.getOwnPropertyDescriptor(dom.navigator, 'platform');
  Object.defineProperty(dom.navigator, 'platform', { configurable: true, value: 'MacIntel' });
  try {
    s.take({ press: () => noted(s, 'thing') });
    await drag([{ x: 300, y: 300 }, { x: 340, y: 300 }], { ctrlKey: true });
    await down({ x: 300, y: 300 }, { button: 2, buttons: 2 });
    await up({ x: 300, y: 300 }, { button: 2 });
    assert.deepEqual(s.heard, []);
  } finally {
    if (platform) Object.defineProperty(dom.navigator, 'platform', platform);
    else delete (dom.navigator as unknown as Record<string, unknown>).platform;
  }
});

test('a part that goes gives back what it has in hand; the view that goes, all of it', async () => {
  const s = stage();
  const watch = attachedListeners();
  try {
    const leave = s.take({ press: () => noted(s, 'thing', { cursor: 'arrow' }) });
    await drag([{ x: 300, y: 300 }, { x: 340, y: 300 }], {}, false);
    act(() => leave());
    assert.deepEqual(s.heard, ['thing start', 'thing move', 'thing cancel', 'thing done']);
    assert.equal(gestureNow(), null);
    await up({ x: 340, y: 300 });
    assert.deepEqual(watch.byType(), {});
    s.heard.length = 0;
    s.take({ press: () => noted(s, 'thing') });
    await drag([{ x: 300, y: 300 }, { x: 340, y: 300 }], {}, false);
    cleanup();
    assert.deepEqual(s.heard, ['thing start', 'thing move', 'thing cancel', 'thing done']);
    assert.deepEqual(watch.byType(), {});
  } finally {
    watch.stop();
  }
});

test('a press on what eases is on the picture as it stands: there at once', async () => {
  const s = stage();
  const spots: Spot[] = [];
  s.take({ press: (spot) => (spots.push(spot), noted(s, 'thing')) });
  await act(async () => s.kit.surface.zoomTo(2));
  await frame();
  assert.ok(drawnAt().scale < 2);
  await click({ x: AREA.left + 500, y: AREA.top + 300 });
  assert.equal(drawnAt().scale, 2);
  assert.ok(near(spots[0]!.at.x, 960) && near(spots[0]!.at.y, 540));
});
