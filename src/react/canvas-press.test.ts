// Who a press on the picture is for: the order it is offered in, a tap and a drag, one input a frame wherever the picture
// goes meanwhile, and two hands (a second finger, a pen beside a palm). Through a CanvasView, with takers that only write
// down what they hear.
import { dom, key, pointer } from './dom.test-helper.ts';
import { frame, runFrame, useTestClock, wait } from './clock.test-helper.ts';
import { attachedListeners } from './listeners.test-helper.ts';
import { cleanup, mount, rightClick } from './render.test-helper.ts';
import { afterEach, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useContext, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { AREA, areaOf, click, down, drag, drawnAt, FITTED, FRAME, layArea, lookFor, move, onPage, rest, turnWheel, up } from './canvas.test-helper.ts';
import { CanvasContext, type CanvasKit } from './canvas-context.ts';
import { fromPage, toUnits, type FramePlace, type Point, type Size } from './canvas-math.ts';
import { ORDER, type Grab, type Spot, type Taker } from './canvas-press.ts';
import { CanvasView, type HowSeen } from './canvas-view.ts';
import { typeInto } from './consumers.test-helper.ts';
import { ContextMenuProvider, defineMenus } from './context-menu.ts';
import { FIT, type View } from './frame-view.ts';
import { fakeResize } from './frame.test-helper.ts';
import { Popover } from './popover.ts';
import { TextField } from './text-field.ts';
import { useLongPress } from './use-long-press.ts';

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
/** The place of the frame that is drawn at a place of the page. */
const onUnits = (at: Point, look: FramePlace): Point => toUnits(fromPage(at, AREA), look);
const gestureNow = (): string | null => dom.document.documentElement.getAttribute('data-pu-gesture');
const FINGER = { pointerType: 'touch', pointerId: 5 };
const OTHER = { pointerType: 'touch', pointerId: 6 };
const PEN = { pointerType: 'pen', pointerId: 9 };

type Stage = { kit: CanvasKit; heard: string[]; spots: Spot[]; views: [View, HowSeen][]; take(taker: Partial<Taker>): () => void; show(view: View): void; frame(size: Size): void };
/** A view, and a way to add takers to it. */
function stage(more: { view?: View; children?: ReactNode; wrap?: (node: ReactNode) => ReactNode } = {}): Stage {
  const out: Stage = { kit: null as unknown as CanvasKit, heard: [], spots: [], views: [], take: (taker) => out.kit.presses.take({ order: ORDER.things, ...taker }), show: () => {}, frame: () => {} };
  function Inside(): null {
    out.kit = useContext(CanvasContext)!;
    return null;
  }
  function Stage(): ReactNode {
    const [view, setView] = useState<View>(more.view ?? { zoom: 1 / FITTED, x: 0.5, y: 0.5 });
    const [size, setSize] = useState<Size>(FRAME);
    out.show = (next) => flushSync(() => setView(next));
    out.frame = (next) => flushSync(() => setSize(next));
    return h(CanvasView, { frame: size, view, onView: (next, how) => (out.views.push([next, how]), setView(next)), children: [h(Inside, { key: 'i' }), more.children] });
  }
  mount((more.wrap ?? ((node) => node))(h(Stage)));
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

test('an area that is pushed aside under a press, as large as it was: what is dragged goes as far as the hand, whoever asks where it stands', async () => {
  const list = dom.document.body.appendChild(dom.document.createElement('div'));
  const ASKS: Record<string, (s: Stage) => void> = {
    'the application asks where the pointer is': (s) => void s.kit.surface.toFrame({ x: 300, y: 300 }),
    'a list beside it goes to what was chosen': () => void list.dispatchEvent(new dom.Event('scroll')),
  };
  for (const [who, ask] of Object.entries(ASKS)) {
    const s = stage();
    s.take({ press: () => noted(s, 'thing', { begin: () => void ((laid.now.left -= 150), (laid.now.top += 48)) }) });
    const [was, from] = [drawnAt(), { x: 300, y: 300 }];
    const at = onUnits(from, was);
    await down(from);
    for (const by of [4, 60]) {
      await act(async () => ask(s));
      await move({ x: from.x + by, y: from.y });
      assert.ok(near(s.spots.at(-1)!.at.x, at.x + by) && near(s.spots.at(-1)!.at.y, at.y), `${who}, ${by}`);
    }
    await up({ x: 360, y: 300 });
    await wait(300);
    assert.deepEqual([drawnAt(), s.views.length], [was, 0], 'and it stands in its area as it did');
    cleanup();
    Object.assign(laid.now, AREA);
  }
  list.remove();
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
    assert.deepEqual(s.heard, ['thing done'], `${what}, before it travelled`);
    await up({ x: 300, y: 300 });
    assert.deepEqual(s.heard, ['thing done']);
  }
});

test('a drag the browser takes the pointer of leaves nothing to wait for its release; one given up by Esc does, until it', async () => {
  const s = stage();
  const watch = attachedListeners();
  try {
    s.take({ press: () => noted(s, 'thing') });
    const listening = async (end: () => void): Promise<string[]> => {
      await drag([{ x: 300, y: 300 }, { x: 340, y: 300 }], {}, false);
      await act(async () => end());
      return Object.keys(watch.byType()).filter((one) => one.startsWith('window pointer') || one.endsWith('click'));
    };
    assert.deepEqual(await listening(() => pointer(areaOf(), 'pointercancel', 340, { y: 300 })), []);
    assert.equal((await listening(() => key(areaOf(), 'keydown', 'Escape'))).length, 5);
    await up({ x: 340, y: 300 });
    await wait(400);
    // A press that has not travelled, and one that is let go of.
    await down({ x: 300, y: 300 });
    await up({ x: 300, y: 300 });
    assert.deepEqual(Object.keys(watch.byType()).filter((one) => one.startsWith('window pointer')), []);
  } finally {
    watch.stop();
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

test('a release nobody hears: a press that drags nothing is over as the pointer comes back, or as another begins', async () => {
  const s = stage();
  s.take({ press: () => noted(s, 'thing', { start: null }), over: (spot) => (spot ? 'grab' : undefined) });
  const watch = attachedListeners();
  try {
    for (const next of [rest, down]) {
      s.heard.length = 0;
      await drag([{ x: 300, y: 300 }, { x: 340, y: 300 }], {}, false);
      await next({ x: 400, y: 300 });
      assert.deepEqual(s.heard, ['thing done']);
      if (next === rest) assert.equal(areaOf().getAttribute('data-pu-cursor'), 'grab', 'and the picture answers the pointer again');
    }
    await up({ x: 400, y: 300 });
    assert.deepEqual(watch.byType(), { 'window keydown': 1 }, 'only what waits for a key, to bring the ring');
  } finally {
    watch.stop();
  }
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

test('a third finger beside the two does nothing, nor does a palm while the pen that gave up its drag is still down', async () => {
  const s = stage();
  s.take({ press: () => noted(s, 'thing') });
  await down({ x: 300, y: 300 }, FINGER);
  await down({ x: 500, y: 300 }, OTHER);
  const third = { pointerType: 'touch', pointerId: 7 };
  await drag([{ x: 400, y: 200 }, { x: 440, y: 200 }], third);
  await click({ x: 400, y: 200 }, third);
  await up({ x: 300, y: 300 }, FINGER);
  await up({ x: 500, y: 300 }, OTHER);
  assert.deepEqual(s.heard, ['thing done'], 'the first finger’s, as the second came');
  s.heard.length = 0;
  await drag([{ x: 300, y: 300 }, { x: 340, y: 300 }], PEN, false);
  await act(async () => key(areaOf(), 'keydown', 'Escape'));
  await click({ x: 600, y: 500 }, FINGER);
  await up({ x: 340, y: 300 }, PEN);
  assert.deepEqual(s.heard, ['thing start', 'thing move', 'thing cancel', 'thing done']);
  await click({ x: 600, y: 500 }, FINGER);
  assert.deepEqual(s.heard.slice(4), ['thing tap', 'thing done']);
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
  assert.equal(areaOf().getAttribute('data-pu-cursor'), 'arrow');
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
  assert.equal(areaOf().getAttribute('data-pu-cursor'), 'arrow', 'the picture has gone from under it');
  await act(async () => pointer(areaOf(), 'pointerleave', 0, { y: 0, buttons: 0 }));
  await frame();
  assert.equal(asked.at(-1), null);
  await wait(200);
});

test('what has the keyboard by a press has no ring, until a key is used, wherever it is', async () => {
  const s = stage();
  const ringless = (): boolean => areaOf().hasAttribute('data-by-press');
  const typed = (target: Element, name: string): Promise<void> => act(async () => key(target, 'keydown', name));
  assert.ok(!ringless(), 'nobody has pressed yet');
  for (const more of [{}, FINGER, PEN]) {
    await click({ x: 300, y: 300 }, more);
    assert.ok(ringless());
    for (const name of ['Shift', 'Alt', 'Control', 'Meta']) await typed(areaOf(), name);
    assert.ok(ringless(), 'a key that is held with a press is none');
    await typed(more === FINGER ? areaOf() : dom.document.body, 'Tab');
    assert.ok(!ringless());
  }
  // A menu gives the keyboard back when it closes: to a hand, or to the keys.
  for (const [how, mark] of [['pointer', true], ['hold', true], ['keyboard', false]] as const) {
    await act(async () => void s.kit.presses.menu({ x: 300, y: 300, how }));
    assert.equal(ringless(), mark, how);
    await typed(areaOf(), 'Escape');
    assert.ok(!ringless());
  }
});

/** As a browser tells it, after the release of the second press. */
const twice = (at: { x: number; y: number }, more: object = {}): void => act(() => void areaOf().dispatchEvent(new dom.MouseEvent('dblclick', { bubbles: true, clientX: at.x, clientY: at.y, ...more })));

test('a double press is offered in order; under a finger one that is nobody’s fits the picture', async () => {
  const s = stage();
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

test('a drag that comes quickly after a click is no double press, though a browser says so as it ends', async () => {
  const s = stage();
  let more: Partial<Grab> = {};
  s.take({ press: () => noted(s, 'thing', more), double: () => Boolean(s.heard.push('double')) });
  // One that drags something, one that drags nothing, and one that is given up.
  for (const [start, esc] of [[undefined, false], [null, false], [undefined, true]] as const) {
    more = start === null ? { start } : {};
    await click({ x: 300, y: 300 });
    await drag([{ x: 300, y: 300 }, { x: 340, y: 300 }], {}, false);
    if (esc) await act(async () => key(dom.document.body, 'keydown', 'Escape'));
    await up({ x: 340, y: 300 });
    twice({ x: 340, y: 300 });
    assert.ok(!s.heard.includes('double'), `${start} ${esc}`);
  }
  await click({ x: 300, y: 300 });
  await click({ x: 300, y: 300 });
  twice({ x: 300, y: 300 });
  assert.equal(s.heard.at(-1), 'double');
});

test('a hold that has opened a menu drags nothing as the finger goes on', async () => {
  const registry = defineMenus({ commands: { a: { label: 'Paste here', run: () => {} } }, menus: { canvas: ['a'], window: ['a'] }, window: 'window' });
  const s = stage({ wrap: (node) => h(ContextMenuProvider, { registry, children: node }) });
  s.take({ press: () => noted(s, 'thing'), double: () => Boolean(s.heard.push('double')), menu: () => Boolean(s.heard.push('menu')) });
  await down({ x: 300, y: 300 }, FINGER);
  await wait(480);
  assert.deepEqual(s.heard, ['menu']);
  await move({ x: 340, y: 300 }, FINGER);
  await up({ x: 340, y: 300 }, FINGER);
  assert.deepEqual(s.heard, ['menu', 'thing done']);
  // Nor does a mouse whose other button has opened one, moved or not; and it is no half of a double press.
  s.heard.length = 0;
  for (const to of [340, 300]) {
    await down({ x: 300, y: 300 });
    rightClick(areaOf(), 300, 300);
    await move({ x: to, y: 300 });
    await up({ x: to, y: 300 });
    twice({ x: to, y: 300 });
  }
  assert.deepEqual(s.heard, ['menu', 'thing done', 'menu', 'thing done']);
});

test('a hold that what is round the picture answers is no press on it: nothing is chosen as it lifts, nor dragged as it goes on', async () => {
  const answered: string[] = [];
  /** A row with a menu of its own, whose hold is no provider's. */
  function Row(props: { answers: boolean; children: ReactNode }): ReactNode {
    const { handlers } = useLongPress(() => void answered.push('menu'), { accept: () => props.answers });
    return h('div', { style: { userSelect: 'none' }, ...handlers }, props.children);
  }
  for (const answers of [true, false]) {
    const s = stage({ wrap: (node) => h(Row, { answers, children: node }) });
    s.take({ press: () => noted(s, 'thing') });
    for (const to of [300, 340]) {
      await down({ x: 300, y: 300 }, FINGER);
      await wait(480);
      await move({ x: to, y: 300 }, FINGER);
      await up({ x: to, y: 300 }, FINGER);
    }
    // One that nobody answers is a press as ever, however long it was held.
    assert.deepEqual(s.heard, answers ? ['thing done', 'thing done'] : ['thing tap', 'thing done', 'thing start', 'thing move', 'thing end', 'thing done']);
    cleanup();
  }
  assert.deepEqual(answered, ['menu', 'menu']);
});

test('a travel that drags nothing is refused before anything is done for it: what is typed elsewhere stays as it is', async () => {
  const kept: string[] = [];
  const s = stage({ wrap: (node) => h('div', null, node, h(TextField, { label: 'Name', defaultValue: 'Title', onCommit: (c) => void kept.push(c.value) })) });
  const field = dom.document.querySelector<HTMLInputElement>('.pu-textfield__input')!;
  const type = async (words: string): Promise<void> => {
    await act(async () => field.focus());
    await typeInto(field, words);
  };
  // `null`: the press is this part's, and whoever is asked after it hears nothing of it.
  const leave = s.take({ press: () => noted(s, 'thing', { start: null }) });
  s.take({ order: ORDER.ground, press: () => noted(s, 'ground') });
  await type('Titles');
  await drag([{ x: 300, y: 300 }, { x: 340, y: 300 }], FINGER, false);
  assert.deepEqual([s.heard, kept], [[], []]);
  assert.ok(dom.document.activeElement === field);
  // As it lifts, too: a browser that has no scroll to make of it cancels no pointer.
  await up({ x: 340, y: 300 }, FINGER);
  assert.deepEqual([s.heard, kept], [['thing done'], []]);
  // One that does brings the keyboard, and the field has kept its words before the thing is taken hold of.
  leave();
  s.take({ press: () => noted(s, 'thing', { start: () => void s.heard.push(`with ${kept.at(-1)}`) }) });
  await type('Titles 2');
  await drag([{ x: 300, y: 300 }, { x: 340, y: 300 }], FINGER);
  assert.equal(s.heard[1], 'with Titles 2');
});

/** A view beside a field; `kept` is what the application does as the field keeps what was typed in it. */
async function beside(kept: (s: Stage) => void): Promise<Stage> {
  const s = stage({ wrap: (node) => h('div', null, node, h(TextField, { label: 'Name', defaultValue: 'Title', onCommit: () => (s.heard.push('kept'), kept(s)) })) });
  const field = dom.document.querySelector<HTMLInputElement>('.pu-textfield__input')!;
  await act(async () => field.focus());
  await typeInto(field, 'Titles');
  return s;
}
const WAYS = { 'a mouse, pressed': [{}, 0], 'a mouse, dragged': [{}, 60], 'a finger, pressed': [FINGER, 0], 'a finger, dragged': [FINGER, 60] } as const;

test('a press is on what was seen there; it acts when what was typed is kept, on a picture that stands still: a zoom among that comes as the hand lets go', async () => {
  for (const [name, [how, by]] of Object.entries(WAYS)) {
    const s = await beside(() => s.kit.surface.zoomTo(2));
    const asked: Spot[] = [];
    s.take({ press: (spot) => (s.heard.push('asked'), asked.push(spot), noted(s, 'thing', { begin: () => void s.heard.push(`begins at ${drawnAt().scale}`) })) });
    const [seen, to] = [onPage({ x: 700, y: 400 }), { x: onPage({ x: 700, y: 400 }).x + by, y: 300 }];
    await (by ? drag([seen, to], how) : click(seen, how));
    assert.deepEqual(s.heard.slice(0, 4), ['asked', 'kept', 'begins at 1', by ? 'thing start' : 'thing tap'], name);
    assert.ok(asked.length === 1 && near(asked[0]!.at.x, 700) && near(asked[0]!.at.y, 400), name);
    // What is dragged goes as far as the hand does.
    if (by) assert.ok(near(s.spots.at(-1)!.at.x, 700 + by) && near(s.spots.at(-1)!.at.y, 400 + to.y - seen.y), name);
    await wait(400);
    assert.equal(drawnAt().scale, 2, name);
    cleanup();
  }
});

test('while a hand is on the picture only it moves the picture: a view, or a zoom, that its press has brought waits until it lets go, however it does', async () => {
  const VIEW: View = { zoom: 3 / FITTED, x: 0.3, y: 0.6 };
  const ASKED: Record<string, [ask: (s: Stage) => void, then: View]> = {
    'a view given': [(s) => s.show(VIEW), VIEW],
    'a zoom': [(s) => s.kit.surface.zoomTo(2), { zoom: 2 / FITTED, x: 0.5, y: 0.5 }],
    'a step of the zoom': [(s) => s.kit.surface.step(false), { zoom: 0.75 / FITTED, x: 0.5, y: 0.5 }],
    'the whole picture': [(s) => s.kit.surface.fit(), { zoom: 1, x: 0.5, y: 0.5 }],
    'what is chosen': [(s) => assert.ok(s.kit.surface.zoomToSelection()), { zoom: 8 / FITTED, x: 0.5, y: 0.5 }],
  };
  for (const [what, [ask, then]] of Object.entries(ASKED))
    for (const [name, [how, by]] of Object.entries(WAYS))
      for (const esc of by ? [false, true] : [false]) {
        const words = `${what}, ${name}${esc ? ', Esc' : ''}`;
        const s = stage();
        s.kit.surface.selection(() => ({ x: 950, y: 530, w: 20, h: 20 }));
        s.take({ press: () => noted(s, 'thing', { begin: () => ask(s) }) });
        const [was, from] = [drawnAt(), { x: 500, y: 300 }];
        await down(from, how);
        if (by) await move({ x: from.x + 4 + by, y: from.y }, how);
        await frame();
        assert.deepEqual([drawnAt(), s.views.length], [was, 0], words);
        // As far as the hand, and no further.
        if (by) assert.ok(near(s.spots.at(-1)!.at.x, onUnits(from, was).x + 4 + by), words);
        if (esc) await act(async () => key(areaOf(), 'keydown', 'Escape'));
        else await up({ x: from.x + (by && 4 + by), y: from.y }, how);
        await wait(500);
        const [now, to] = [drawnAt(), lookFor(then)];
        assert.ok(near(now.scale, to.scale, 1e-3) && near(now.x, to.x, 1) && near(now.y, to.y, 1), `${words}: ${JSON.stringify([now, to])}`);
        if (esc) await up(from, how);
        cleanup();
      }
});

test('a view given once something is dragged is the application’s own scrolling: it is there at once, and what was asked for before it is forgotten', async () => {
  const s = stage();
  s.take({ press: () => noted(s, 'thing', { begin: () => s.kit.surface.zoomTo(4) }) });
  await drag([{ x: 300, y: 300 }, { x: 340, y: 300 }], {}, false);
  const [was, before] = [drawnAt(), s.spots.at(-1)!];
  await act(async () => s.show({ zoom: 1 / FITTED, x: 0.55, y: 0.5 }));
  await frame();
  assert.ok(near(drawnAt().x, was.x - 96) && near(s.spots.at(-1)!.at.x, before.at.x + 96), 'what is dragged goes on under the pointer');
  await up({ x: 340, y: 300 });
  await wait(500);
  assert.ok(near(drawnAt().scale, 1) && near(drawnAt().x, was.x - 96), JSON.stringify(drawnAt()));
});

test('what waits for the hand: a zoom, though a wheel moves the picture under it; the last view that was given, and none where the first is given back', async () => {
  const VIEW: View = { zoom: 3 / FITTED, x: 0.3, y: 0.6 };
  const first = lookFor({ zoom: 1 / FITTED, x: 0.5, y: 0.5 });
  for (const [name, [how, by]] of Object.entries(WAYS)) {
    const play = async (begins: (s: Stage) => void, meanwhile: (s: Stage) => unknown): Promise<Stage> => {
      const s = stage();
      s.take({ press: () => noted(s, 'thing', { begin: () => begins(s) }) });
      await down({ x: 500, y: 300 }, how);
      if (by) await move({ x: 504 + by, y: 300 }, how);
      await act(async () => void (await meanwhile(s)));
      await up({ x: 500 + (by && 4 + by), y: 300 }, how);
      await wait(500);
      return s;
    };
    const wheel = async (): Promise<void> => {
      turnWheel({ deltaX: 40, deltaY: 0, x: 500, y: 300 });
      await wait(300);
    };
    const s = await play((s) => s.kit.surface.zoomTo(2), wheel);
    assert.deepEqual(s.views.map(([, by]) => by), ['pan', 'keys'], name);
    assert.ok(near(drawnAt().scale, 2) && near(drawnAt().x, 500 - 2 * (500 - first.x + 40), 1), `${name}: ${JSON.stringify(drawnAt())}`);
    cleanup();
    if (by) continue;
    await play(() => {}, (s) => (s.show(VIEW), s.show({ ...VIEW, zoom: 2 / FITTED })));
    assert.ok(near(drawnAt().scale, 2), `${name}: the last`);
    cleanup();
    await play(() => {}, (s) => (s.show(VIEW), s.show({ zoom: 1 / FITTED, x: 0.5, y: 0.5 })));
    assert.deepEqual(drawnAt(), first, `${name}: none`);
    cleanup();
    await play(() => {}, (s) => (s.kit.surface.zoomTo(4), s.show(VIEW)));
    assert.ok(near(drawnAt().scale, 3), `${name}: a view given after a zoom takes its place`);
    cleanup();
    await play(() => {}, (s) => (s.show(VIEW), s.kit.surface.step(false)));
    assert.ok(near(drawnAt().scale, 2), `${name}: a zoom after a view goes on from it`);
    cleanup();
  }
});

test('a panel that comes while a wheel moves the picture under a drag: it is fitted to what is left as the hand lets go, all the same', async () => {
  const resize = fakeResize();
  const s = stage({ view: { zoom: 3 / FITTED, x: 0.5, y: 0.5 } });
  s.take({ press: () => noted(s, 'thing') });
  await drag([{ x: 300, y: 300 }, { x: 340, y: 300 }], {}, false);
  laid.now.width -= 300;
  resize.fire();
  await frame();
  const was = drawnAt();
  turnWheel({ deltaX: 60, deltaY: 0, x: 340, y: 300 });
  await wait(300);
  assert.ok(near(drawnAt().x, was.x - 60, 1), 'the hand has it');
  await up({ x: 340, y: 300 });
  await wait(500);
  // What was in the middle of the area it was pressed in is in the middle of what is left.
  assert.ok(near(drawnAt().x, was.x - 60 - 150, 1), JSON.stringify([was, drawnAt()]));
  resize.undo();
});

test('a frame that gets another size under a press stands where it did, as large, until the hand lets go', async () => {
  const s = stage({ view: FIT });
  s.take({ press: () => noted(s, 'thing') });
  await down({ x: 500, y: 300 });
  const [was, taller] = [drawnAt(), { width: 1920, height: 4320 }];
  act(() => s.frame(taller));
  assert.deepEqual(drawnAt(), was);
  await up({ x: 500, y: 300 });
  await wait(300);
  assert.ok(near(drawnAt().scale, lookFor(FIT, taller).scale) && drawnAt().scale < was.scale / 2, 'and is fitted by then');
});

test('an area that goes on changing as a press comes is said once, as the hand lets go', async () => {
  const resize = fakeResize();
  const s = stage();
  s.take({ press: () => noted(s, 'thing') });
  const narrower = async (): Promise<void> => {
    laid.now.width -= 100;
    resize.fire();
    await frame();
  };
  await narrower();
  await down({ x: 500, y: 300 });
  await narrower();
  await wait(400);
  assert.equal(s.views.length, 0);
  await up({ x: 500, y: 300 });
  await wait(400);
  assert.deepEqual(s.views.map(([, how]) => how), ['resize']);
  resize.undo();
});

test('a part that goes as what was typed is kept does nothing more with the press', async () => {
  for (const [name, [how, by]] of Object.entries(WAYS)) {
    const s = await beside(() => leave());
    const leave = s.take({ press: () => noted(s, 'thing', { begin: () => void s.heard.push('begins') }) });
    s.take({ order: ORDER.handles, press: () => ({ begin: () => void s.heard.push('box begins'), tap: () => void s.heard.push('box tap') }) });
    await (by ? drag([{ x: 300, y: 300 }, { x: 300 + by, y: 300 }], how) : click({ x: 300, y: 300 }, how));
    assert.deepEqual(s.heard, ['kept', 'thing done'], name);
    cleanup();
  }
});

/** `under` is what the page has at any place; the end of a finger's touch, which comes after its pointer's, on what was
 *  pressed: true where the browser is kept from making a click of it. */
async function overPicture(play: (over: { under: Element | null; asked: number[][]; isStopped(on?: Element): boolean }) => Promise<void>): Promise<void> {
  const over = {
    under: areaOf() as Element | null,
    asked: [] as number[][],
    isStopped(on: Element = areaOf()): boolean {
      const event = new dom.Event('touchend', { bubbles: true, cancelable: true });
      act(() => void on.dispatchEvent(event));
      return event.defaultPrevented;
    },
  };
  // Those of the tests before, which had no such end.
  over.isStopped();
  Object.defineProperty(dom.document, 'elementFromPoint', { configurable: true, value: (...at: number[]) => (over.asked.push(at), over.under) });
  try {
    await play(over);
  } finally {
    delete (dom.document as unknown as Record<string, unknown>).elementFromPoint;
  }
}

test('what a finger’s tap brings under it is not pressed by that same tap', async () => {
  const s = stage();
  await overPicture(async (over) => {
    const leave = s.take({ press: () => ({ tap: () => void (over.under = dom.document.body), start: null }) });
    await click({ x: 300, y: 320 }, FINGER);
    assert.deepEqual([over.isStopped(), over.asked], [true, [[300, 320]]]);
    // A mouse's click is made of its own press and release: nothing waits for it.
    await click({ x: 300, y: 320 });
    assert.equal(over.isStopped(), false);
    leave();
    // Where nothing new is, the browser makes its click as ever.
    over.under = areaOf();
    await click({ x: 500, y: 320 }, FINGER);
    assert.equal(over.isStopped(), false);
    // The view itself goes: the end of the touch comes to what was pressed alone.
    const area = areaOf();
    s.take({ press: () => ({ tap: () => (cleanup(), void (over.under = dom.document.body)) }) });
    await click({ x: 700, y: 320 }, FINGER);
    assert.deepEqual([area.isConnected, over.isStopped(area)], [false, true]);
  });
});

test('what the second tap of two opens under the finger has its click: a field takes the keyboard by it', async () => {
  const s = stage();
  await overPicture(async (over) => {
    s.take({ press: () => noted(s, 'thing'), double: () => ((over.under = dom.document.body), true) });
    for (const _ of [1, 2]) {
      await click({ x: 300, y: 320 }, FINGER);
      assert.equal(over.isStopped(), false);
    }
    assert.ok(over.under === dom.document.body, 'it was opened');
  });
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
    await act(async () => s.kit.surface.zoomTo(2));
    await frame();
    for (const [button, buttons] of [[2, 2], [1, 4]] as const) {
      await down({ x: 300, y: 300 }, { button, buttons });
      await up({ x: 300, y: 300 }, { button });
    }
    assert.deepEqual(s.heard, []);
    assert.ok(drawnAt().scale < 2, 'and what eases goes on');
    await wait(300);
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
    // (The click of that release is waited for a moment.)
    await wait(400);
    assert.deepEqual(watch.byType(), { 'window keydown': 1 }, 'only what waits for a key, to bring the ring');
    s.heard.length = 0;
    s.take({ press: () => noted(s, 'thing') });
    await drag([{ x: 300, y: 300 }, { x: 340, y: 300 }], {}, false);
    const area = areaOf();
    cleanup();
    assert.deepEqual(s.heard, ['thing start', 'thing move', 'thing cancel', 'thing done']);
    assert.deepEqual([watch.byType(), area.hasAttribute('data-by-press')], [{}, false]);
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
