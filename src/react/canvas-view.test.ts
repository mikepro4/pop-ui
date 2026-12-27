// CanvasView: where the picture stands, and everything that moves it; how often React draws; what is told, and what is
// said. On the file's own clock; the area is laid out by the helper, since the small DOM lays nothing out.
import { dom, gesture, key, pointer } from './dom.test-helper.ts';
import { frame, runFrame, useTestClock, wait } from './clock.test-helper.ts';
import { fakeResize } from './frame.test-helper.ts';
import { attachedListeners } from './listeners.test-helper.ts';
import { cleanup, mount, rightClick } from './render.test-helper.ts';
import { afterEach, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, StrictMode, useState, type ReactNode } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { AREA, areaOf, click, composed, down, drag, drawnAt, fingers, FITTED, FRAME, layArea, lookFor, move, press, said, turnWheel, up } from './canvas.test-helper.ts';
import { loadSheets, selectors } from '../../scripts/styles/css.ts';
import { keepView, LIMITS } from './canvas-math.ts';
import { CanvasView, CanvasViewProvider, useCanvasView, type CanvasViewNow, type CanvasViewProps, type HowSeen } from './canvas-view.ts';
import { ContextMenuProvider, defineMenus } from './context-menu.ts';
import { HoldCommits } from './commit-hold.ts';
import { FIT, type View } from './frame-view.ts';
import { endKey } from './layers.ts';
import { MessagesProvider } from './messages-provider.ts';
import { Popover } from './popover.ts';
import { useKeys, useQuietKeys } from './use-keys.ts';

useTestClock();
let laid: ReturnType<typeof layArea>;
let resize: ReturnType<typeof fakeResize>;
beforeEach(() => {
  dom.document.documentElement.setAttribute('data-os', 'mac');
  laid = layArea();
  resize = fakeResize();
});
afterEach(() => {
  cleanup();
  laid.undo();
  resize.undo();
  dom.document.querySelector('[data-pop-ui-announcer]')?.remove();
});

const near = (a: number, b: number, by = 0.01): boolean => Math.abs(a - b) <= by;
/** The picture is drawn as this view would draw it (its corner on a whole pixel: at most half of one away). */
const isDrawn = (view: View, words: string, frameSize = FRAME, area = AREA): void => {
  const [now, want] = [drawnAt(), lookFor(view, frameSize, area)];
  assert.ok(near(now.scale, want.scale, 1e-6) && near(now.x, want.x, 0.5) && near(now.y, want.y, 0.5), `${words}: drawn at ${JSON.stringify(now)}, not at ${JSON.stringify(want)}`);
};

type Told = { views: [View, HowSeen][]; draws: number; now(): CanvasViewNow; set(p: Partial<CanvasViewProps>): void };
/** An application that keeps the view, and counts what it is told and how often it draws. */
function stage(more: Partial<CanvasViewProps> & { take?: (next: View) => View | null; wrap?: (node: ReactNode) => ReactNode; beside?: ReactNode } = {}): Told {
  const { take = (next) => next, wrap = (node) => node, beside, view: first = FIT, ...props } = more;
  let now: CanvasViewNow;
  const told: Told = { views: [], draws: 0, now: () => now, set: () => {} };
  function Inside(): ReactNode {
    now = useCanvasView();
    return h('i', { 'data-scale': now.scale });
  }
  function Stage(): ReactNode {
    const [view, setView] = useState(first);
    const [own, setOwn] = useState<Partial<CanvasViewProps>>({});
    told.draws += 1;
    told.set = ({ view: given, ...p }) =>
      act(() => {
        if (given) setView(given);
        setOwn((o) => ({ ...o, ...p }));
      });
    return h(CanvasView, {
      frame: FRAME,
      view,
      onView: (next, how) => {
        told.views.push([next, how]);
        const taken = take(next);
        if (taken) setView(taken);
      },
      ...props,
      ...own,
      children: h('div', null, h(Inside), beside),
    });
  }
  mount(wrap(h(Stage)));
  return told;
}

test('a frame is fitted with air round it, never past its own pixels', () => {
  stage();
  isDrawn(FIT, 'fitted');
  assert.ok(near(drawnAt().scale, (1000 - 48) / 1920, 1e-6), 'the widest that leaves 24 px at each side');
  assert.equal(areaOf().querySelector<HTMLElement>('.pu-canvas__frame')!.style.transform, 'translate(var(--pu-view-x), var(--pu-view-y)) scale(var(--pu-view-zoom))');
  assert.ok(areaOf().hasAttribute('data-fitted') && areaOf().hasAttribute('data-placed') && !areaOf().hasAttribute('data-viewing'));
  cleanup();
  stage({ frame: { width: 400, height: 300 } });
  assert.deepEqual(drawnAt(), { scale: 1, x: 300, y: 150 }, 'a small frame at 100%, in the middle');
});

test('at rest the frame stands on whole pixels of the screen, wherever the area is; under a hand it goes where the hand does', async () => {
  const screen = dom as unknown as { devicePixelRatio: number };
  const before = screen.devicePixelRatio;
  try {
    for (const [density, top] of [[1, 20], [1, 20.4], [2, 20], [2, 20.25]] as const) {
      screen.devicePixelRatio = density;
      laid.now.top = top;
      stage();
      const { x, y } = drawnAt();
      const onScreen = [(AREA.left + x) * density, (top + y) * density];
      assert.ok(onScreen.every((n) => near(n, Math.round(n), 1e-6)), `${density}×, at ${top}: ${onScreen.join(', ')}`);
      isDrawn(FIT, 'and no more than half a pixel away', FRAME, { ...AREA, top });
      cleanup();
    }
    screen.devicePixelRatio = 1;
    laid.now.top = AREA.top;
    stage({ view: { zoom: 3, x: 0.5, y: 0.5 } });
    const from = drawnAt();
    turnWheel({ deltaX: 0.4, deltaY: 1.3 });
    await frame();
    assert.ok(near(drawnAt().x, from.x - 0.4, 1e-3) && near(drawnAt().y, from.y - 1.3, 1e-3));
    await wait(200);
  } finally {
    if (before === undefined) delete (screen as { devicePixelRatio?: number }).devicePixelRatio;
    else screen.devicePixelRatio = before;
  }
});

test('what stands on the picture is told its places in the page, at the moment it asks', async () => {
  const told = stage({ view: { zoom: 2, x: 0.25, y: 0.5 } });
  const { toFrame, toScreen, scale } = told.now();
  assert.ok(near(scale, 2 * FITTED, 1e-9));
  const page = toScreen({ x: 480, y: 540 });
  assert.ok(near(page.x, AREA.left + 500, 0.5) && near(page.y, AREA.top + 300, 0.5), 'the middle shown is in the middle of the area');
  assert.ok(near(toFrame(page).x, 480, 1e-9) && near(toFrame(page).y, 540, 1e-9), 'there and back');
  laid.now.left = 340; // The page has scrolled: known in the next frame, without a word from React.
  await frame();
  assert.ok(near(toScreen({ x: 480, y: 540 }).x, 840, 0.5));
});

test('a pinch keeps the point under it, from 50% to 400%, and is told once when it ends', async () => {
  const told = stage({ view: { zoom: 0.5 / FITTED, x: 0.5, y: 0.5 } });
  const at = { x: 700, y: 200 };
  const under = told.now().toFrame(at);
  const drawn = told.draws;
  for (let i = 0; i < 30; i += 1) {
    assert.ok(turnWheel({ ctrlKey: true, deltaY: -7, ...at }).defaultPrevented, 'the page is not zoomed');
    await frame();
    const now = told.now().toScreen(under);
    assert.ok(Math.hypot(now.x - at.x, now.y - at.y) < 0.01, `the point under the pointer stays: ${JSON.stringify(now)}`);
  }
  assert.ok(drawnAt().scale > 4, `it has gone to ${drawnAt().scale}`);
  assert.ok(areaOf().hasAttribute('data-viewing'));
  assert.equal(told.draws, drawn, 'React has drawn nothing meanwhile');
  assert.equal(told.views.length, 0);
  await wait(200);
  assert.deepEqual(told.views.map(([, how]) => how), ['pinch']);
  assert.equal(told.draws, drawn + 1, 'and once at the end');
  assert.ok(!areaOf().hasAttribute('data-viewing'));
  isDrawn(told.views[0]![0], 'at rest where it was left');
  assert.equal(said(), `${Math.round(drawnAt().scale * 100)}%`, 'the zoom is said once, at the end');
});

test('an area of a part of a pixel: a zoom keeps what is under the pointer, and under two fingers, to the end', async () => {
  const half = { view: { zoom: 0.5 / FITTED, x: 0.5, y: 0.5 } };
  for (const width of [1000.4, 1000.5, 999.6]) {
    laid.now.width = width;
    const told = stage(half);
    const at = { x: AREA.left + 950, y: 200 };
    const under = told.now().toFrame(at);
    for (let i = 0; i < 30; i += 1) {
      turnWheel({ ctrlKey: true, deltaY: -7, ...at });
      await frame();
    }
    const now = told.now().toScreen(under);
    assert.ok(Math.hypot(now.x - at.x, now.y - at.y) < 0.05, `${width}: by a wheel it has gone ${now.x - at.x} px`);
    cleanup();

    const other = stage(half);
    const [a, b] = [other.now().toFrame({ x: 950, y: 200 }), other.now().toFrame({ x: 1000, y: 200 })];
    await fingers([[{ x: 950, y: 200 }, { x: 1000, y: 200 }], [{ x: 800, y: 200 }, { x: 1000, y: 200 }], [{ x: 500, y: 200 }, { x: 1000, y: 200 }]]);
    const [nowA, nowB] = [other.now().toScreen(a), other.now().toScreen(b)];
    // At rest the picture's corner is on a whole pixel: half of one at most.
    assert.ok(Math.abs(nowA.x - 500) < 0.6 && Math.abs(nowB.x - 1000) < 0.6, `${width}: by two fingers ${nowA.x - 500} and ${nowB.x - 1000} px`);
    cleanup();
  }
});

test('Safari’s own pinch zooms too, and never the page', async () => {
  const told = stage();
  assert.ok(gesture(areaOf(), 'gesturestart', 1, 540, 320).defaultPrevented);
  assert.ok(gesture(areaOf(), 'gesturechange', 2, 540, 320).defaultPrevented);
  await wait(200);
  assert.ok(near(told.now().scale, 2 * FITTED, 1e-6));
});

test('a plain wheel pans both ways, held to 48 px of the frame; with nowhere to go it is the page’s, but never Back', async () => {
  const told = stage();
  assert.ok(!turnWheel({ deltaY: 40 }).defaultPrevented, 'a fitted picture has nowhere to go: the page scrolls on');
  assert.ok(turnWheel({ deltaX: 40 }).defaultPrevented, 'a sideways swipe is nobody’s');
  await wait(200);
  assert.equal(told.views.length, 0);

  told.set({ view: { zoom: 3, x: 0.5, y: 0.5 } });
  const from = drawnAt();
  assert.ok(turnWheel({ deltaX: 30, deltaY: 12 }).defaultPrevented);
  await frame();
  assert.ok(near(drawnAt().x, from.x - 30) && near(drawnAt().y, from.y - 12), 'the picture goes against the wheel');
  for (let i = 0; i < 40; i += 1) turnWheel({ deltaX: -300, deltaY: -300 });
  await frame();
  assert.ok(near(drawnAt().x, 1000 - 48) && near(drawnAt().y, 600 - 48), 'its corner stops 48 px inside');
  assert.ok(turnWheel({ deltaY: -30 }).defaultPrevented, 'a run that has come to the end stays the picture’s');
  await wait(200);
  assert.deepEqual(told.views.map(([, how]) => how), ['pan'], 'one run, told once');
  assert.ok(!turnWheel({ deltaY: -30 }).defaultPrevented, 'and the next is the page’s');
});

test('⇧ with a wheel goes across; a wheel in lines or pages is as long as they are', async () => {
  stage({ view: { zoom: 3, x: 0.5, y: 0.5 } });
  const from = drawnAt();
  turnWheel({ deltaY: 10, shiftKey: true });
  await frame();
  assert.ok(near(drawnAt().x, from.x - 10) && near(drawnAt().y, from.y));
  turnWheel({ deltaY: 2, deltaMode: 1 });
  await frame();
  assert.ok(near(drawnAt().y, from.y - 32));
});

test('thirty wheels draw React once, 180 ms after the last', async () => {
  const told = stage({ view: { zoom: 2, x: 0.5, y: 0.5 } });
  const before = told.draws;
  for (let i = 0; i < 30; i += 1) {
    turnWheel({ deltaX: 3, deltaY: 2 });
    if (i % 3 === 0) await frame();
  }
  assert.equal(told.draws, before);
  await wait(200);
  assert.equal(told.draws, before + 1);
  assert.equal(told.views.length, 1);
});

test('the keys step through the zooms about the middle, and each is told at once', async () => {
  const told = stage();
  const area = areaOf();
  await press(area, '+', { metaKey: true, shiftKey: true });
  assert.ok(near(told.now().scale, 0.75, 1e-9), 'from fit (49.6%, read as 50) the next is 75%');
  await press(area, '=', { metaKey: true });
  assert.ok(near(told.now().scale, 1, 1e-9));
  await press(area, '-', { metaKey: true });
  await press(area, '-', { metaKey: true });
  assert.equal(told.now().scale, FITTED, 'and back: fit is one of the steps');
  await press(area, ')', { shiftKey: true, code: 'Digit0' });
  assert.ok(near(told.now().scale, 1, 1e-9), '⇧ 0 is 100%, on any keyboard');
  await press(area, '!', { shiftKey: true, code: 'Digit1' });
  assert.equal(told.now().view.zoom, 1, '⇧ 1 fits');
  await press(area, '0', { metaKey: true });
  assert.deepEqual(told.views.map(([, how]) => how), ['keys', 'keys', 'keys', 'keys', 'keys', 'fit', 'keys']);
  await wait(300);
  assert.equal(said(), '100%');
});

test('a zoom by the keys is eased over 200 ms, and jumps where less motion is asked for', async () => {
  const told = stage();
  await press(areaOf(), '0', { metaKey: true });
  assert.ok(near(told.now().scale, 1, 1e-9), 'told at once');
  assert.ok(near(drawnAt().scale, FITTED, 1e-6), 'and still where it was');
  const seen: number[] = [];
  for (let i = 0; i < 15; i += 1) {
    await frame();
    seen.push(drawnAt().scale);
  }
  assert.ok(seen.every((scale, i) => scale >= (seen[i - 1] ?? FITTED) - 1e-9), 'it only grows');
  assert.ok(seen[2]! > FITTED && seen[2]! < 1 && seen.at(-1) === 1, `it is on its way, then there: ${seen}`);
  isDrawn(told.views[0]![0], 'there');

  const { matchMedia } = dom;
  dom.matchMedia = ((query: string) => ({ matches: query.includes('reduce'), addEventListener() {}, removeEventListener() {} })) as unknown as typeof matchMedia;
  try {
    await press(areaOf(), '!', { shiftKey: true, code: 'Digit1' });
    assert.ok(near(drawnAt().scale, FITTED, 1e-6), 'less motion: there at once');
  } finally {
    dom.matchMedia = matchMedia;
  }
});

test('a wheel takes over from the keys where they have brought the picture', async () => {
  const told = stage();
  await press(areaOf(), '0', { metaKey: true });
  await frame();
  await frame();
  const midway = drawnAt();
  assert.ok(midway.scale > FITTED && midway.scale < 1);
  turnWheel({ deltaX: 20, deltaY: 0 });
  await frame();
  assert.ok(near(drawnAt().scale, midway.scale, 1e-6), 'it stops easing');
  await wait(200);
  assert.ok(near(told.now().scale, midway.scale, 1e-6));
});

test('⇧ 2 shows the selection with the same air, and is nobody’s without one', async () => {
  const told = stage({ selection: { x: 100, y: 100, w: 476, h: 200, turn: 0 } });
  await press(areaOf(), '@', { shiftKey: true, code: 'Digit2' });
  await wait(300);
  assert.ok(near(told.now().scale, 2, 1e-9), '952 px of room for 476 units');
  const { toScreen } = told.now();
  assert.ok(near(toScreen({ x: 100, y: 200 }).x, AREA.left + 24, 0.5) && near(toScreen({ x: 100, y: 200 }).y, AREA.top + 300, 0.5));
  told.set({ selection: null });
  const before = told.views.length;
  const event = new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: '@', code: 'Digit2', shiftKey: true });
  act(() => void areaOf().dispatchEvent(event));
  assert.ok(!event.defaultPrevented && told.views.length === before);
});

test('it holds to its limits, but the fitted zoom is always one of them', async () => {
  const told = stage();
  for (let i = 0; i < 40; i += 1) turnWheel({ ctrlKey: true, deltaY: -30, x: 540, y: 320 });
  await frame();
  assert.ok(near(drawnAt().scale, 8, 1e-6));
  for (let i = 0; i < 80; i += 1) turnWheel({ ctrlKey: true, deltaY: 30, x: 540, y: 320 });
  await frame();
  assert.ok(near(drawnAt().scale, 0.1, 1e-6));
  assert.ok(near(drawnAt().x, 500 - 96, 0.5) && near(drawnAt().y, 300 - 54, 0.5), 'smaller than fit it is in the middle');
  await wait(200);
  told.set({ minScale: 1, maxScale: 2 });
  assert.ok(near(drawnAt().scale, FITTED, 1e-6), 'other limits hold it at once: the fitted zoom is under 100%');
  told.set({ frame: { width: 24_000, height: 9_000 }, minScale: 0.1 });
  await press(areaOf(), '1', { shiftKey: true });
  await wait(300);
  assert.ok(near(told.now().scale, 952 / 24_000, 1e-9), 'fit is under 10%');
});

test('Space tapped is the application’s, held with a drag it pans, and it chooses nothing', async () => {
  let played = 0;
  const told = stage({ view: { zoom: 3, x: 0.5, y: 0.5 }, onSpace: () => (played += 1) });
  const area = areaOf();
  await press(area, ' ');
  assert.equal(played, 1);
  await act(async () => key(area, 'keydown', ' '));
  await frame();
  await move({ x: 300, y: 300 }, { buttons: 0 });
  assert.equal(area.getAttribute('data-pu-cursor'), 'grab');
  const from = drawnAt();
  await down({ x: 300, y: 300 });
  await move({ x: 340, y: 290 });
  assert.equal(dom.document.documentElement.getAttribute('data-pu-gesture'), 'pan');
  await move({ x: 350, y: 280 });
  assert.ok(near(drawnAt().x, from.x + 50) && near(drawnAt().y, from.y - 20), 'the picture is under the hand, in the same frame');
  for (let i = 0; i < 3; i += 1) await act(async () => key(area, 'keydown', ' ', { repeat: true }));
  await up({ x: 350, y: 280 });
  assert.ok(!dom.document.documentElement.hasAttribute('data-pu-gesture'));
  assert.deepEqual(told.views.map(([, how]) => how), ['pan']);
  await act(async () => key(area, 'keyup', ' '));
  await frame();
  assert.equal(played, 1, 'a hold that has panned is not a tap');
  assert.equal(area.getAttribute('data-pu-cursor'), 'arrow');
});

test('a list that comes at the left of the picture, or a bar over it, while Space and a hand have it: it stands still in the page, and goes on with the hand', async () => {
  const COMES = { 'a list': { left: 100, width: -100 }, 'a bar': { top: 30, height: -30 } };
  for (const [what, by] of Object.entries(COMES)) {
    stage({ view: { zoom: 3, x: 0.5, y: 0.5 } });
    const inPage = (): [number, number] => [laid.now.left + drawnAt().x, laid.now.top + drawnAt().y];
    await act(async () => key(areaOf(), 'keydown', ' '));
    await down({ x: 500, y: 300 });
    await move({ x: 520, y: 300 });
    let [x, y] = inPage();
    for (const step of [1, 2]) {
      for (const [side, n] of Object.entries(by)) laid.now[side as 'left'] += n;
      resize.fire();
      for (let i = 0; i < 2; i += 1) await frame();
      assert.ok(near(inPage()[0], x) && near(inPage()[1], y), `${what}, ${step}, the hand still: ${x}, ${y} is ${inPage()}`);
      await move({ x: 520 + 10 * step, y: 300 - 5 * step });
      [x, y] = [x + 10, y - 5];
      assert.ok(near(inPage()[0], x) && near(inPage()[1], y), `${what}, ${step}: ${x}, ${y} is ${inPage()}`);
    }
    await up({ x: 540, y: 290 });
    cleanup();
    dom.document.documentElement.setAttribute('data-os', 'mac');
    Object.assign(laid.now, AREA);
  }
});

test('a hand that drags the picture past what the view allows has it again on its way back', async () => {
  stage({ view: { zoom: 3, x: 0.5, y: 0.5 } });
  const from = drawnAt();
  await act(async () => key(areaOf(), 'keydown', ' '));
  await drag([{ x: 500, y: 300 }, { x: 2500, y: 1500 }], {}, false);
  assert.ok(near(drawnAt().x, 1000 - 48) && near(drawnAt().y, 600 - 48), 'held at its limit');
  await move({ x: 520, y: 310 });
  assert.ok(near(drawnAt().x, from.x + 20) && near(drawnAt().y, from.y + 10), JSON.stringify([from, drawnAt()]));
  await up({ x: 520, y: 310 });
  await act(async () => key(areaOf(), 'keyup', ' '));
});

test('Esc in a pan gives the view back, and tells nothing', async () => {
  const told = stage({ view: { zoom: 3, x: 0.5, y: 0.5 } });
  const from = drawnAt();
  await act(async () => key(areaOf(), 'keydown', ' '));
  await drag([{ x: 300, y: 300 }, { x: 360, y: 300 }], {}, false);
  assert.ok(near(drawnAt().x, from.x + 60));
  await act(async () => key(areaOf(), 'keydown', 'Escape'));
  await up({ x: 360, y: 300 });
  await act(async () => key(areaOf(), 'keyup', ' '));
  assert.deepEqual(drawnAt(), from);
  assert.equal(told.views.length, 0);
});

test('a view given while a hand has the picture: the hand goes on from it, and Esc leaves it as it was given', async () => {
  const told = stage({ view: { zoom: 3, x: 0.5, y: 0.5 } });
  const given = { zoom: 4, x: 0.4, y: 0.6 };
  await act(async () => key(areaOf(), 'keydown', ' '));
  await drag([{ x: 300, y: 300 }, { x: 360, y: 300 }], {}, false);
  told.set({ view: given });
  isDrawn(given, 'as it is given');
  const from = drawnAt();
  await move({ x: 370, y: 295 });
  assert.ok(near(drawnAt().x, from.x + 10) && near(drawnAt().y, from.y - 5), 'and the hand goes on from there');
  await up({ x: 370, y: 295 });
  assert.deepEqual(told.views.map(([{ zoom }, how]) => [zoom, how]), [[4, 'pan']], 'as large as it was given: it has only panned');

  await drag([{ x: 300, y: 300 }, { x: 360, y: 300 }], {}, false);
  told.set({ view: given });
  await move({ x: 380, y: 300 });
  await act(async () => key(areaOf(), 'keydown', 'Escape'));
  isDrawn(given, 'given back');
  await up({ x: 380, y: 300 });
  // The area has another size by then: as large as it was, and its middle in the middle, as with no hand on it.
  const { scale } = drawnAt();
  const narrow = { ...AREA, width: 800 };
  await drag([{ x: 300, y: 300 }, { x: 360, y: 300 }], {}, false);
  Object.assign(laid.now, narrow);
  resize.fire(areaOf());
  await act(async () => key(areaOf(), 'keydown', 'Escape'));
  assert.ok(near(drawnAt().scale, scale, 1e-6), 'given back while the hand is still down');
  await up({ x: 360, y: 300 });
  await act(async () => key(areaOf(), 'keyup', ' '));
  isDrawn(keepView(given, { frame: FRAME, area: AREA }, { frame: FRAME, area: narrow }, LIMITS), 'in the area as it is now', FRAME, narrow);
  assert.ok(near(drawnAt().scale, scale, 1e-6) && near(told.now().scale, scale, 1e-6), 'and read as it is drawn');
  await wait(300);
  assert.deepEqual(told.views.map(([, how]) => how), ['pan', 'resize'], 'the new size is told, and no pan');
});

test('a wheel that still runs as a hand takes the picture ends nothing of the hand\'s', async () => {
  const told = stage({ view: { zoom: 3, x: 0.5, y: 0.5 } });
  turnWheel({ deltaY: 40, x: 300, y: 300 });
  await frame();
  await act(async () => key(areaOf(), 'keydown', ' '));
  await drag([{ x: 300, y: 300 }, { x: 360, y: 300 }], {}, false);
  assert.equal(told.views.length, 1, 'the wheel\'s own way is told as the hand takes over');
  const from = drawnAt();
  turnWheel({ deltaY: 20, x: 360, y: 300 });
  turnWheel({ ctrlKey: true, deltaY: -7, x: 360, y: 300 });
  await wait(300);
  assert.ok(drawnAt().scale > from.scale, 'it moves the picture under the hand');
  assert.equal(told.views.length, 1, 'and does not end what the hand does');
  await move({ x: 380, y: 300 });
  await up({ x: 380, y: 300 });
  await act(async () => key(areaOf(), 'keyup', ' '));
  await wait(300);
  assert.equal(told.views.length, 2);
});

test('Space is let go with the window, and with ⌘, whose keys a Mac never says are up', async () => {
  let played = 0;
  stage({ onSpace: () => (played += 1) });
  const watch = attachedListeners();
  try {
    await act(async () => key(areaOf(), 'keydown', ' '));
    assert.equal(watch.byType()['window keyup'], 1, 'its release is heard wherever it is');
    await act(async () => void dom.dispatchEvent(new dom.Event('blur')));
    assert.deepEqual(watch.byType(), {});
    await act(async () => key(areaOf(), 'keydown', ' '));
    await act(async () => key(areaOf(), 'keydown', 'Meta', { metaKey: true }));
    assert.deepEqual(watch.byType(), {});
    assert.equal(played, 0);
  } finally {
    watch.stop();
  }
});

test('the keys answer inside the view, in the whole window, or nowhere; never while something is typed', async () => {
  const field = h('input', { type: 'text', className: 'typed' });
  const told = stage({ beside: field });
  const press0 = (target: Element): Promise<void> => press(target, '0', { metaKey: true });
  await press0(dom.document.querySelector('.typed')!);
  await press0(dom.document.body);
  assert.equal(told.views.length, 0, 'not from a field, not from elsewhere');
  told.set({ keys: 'window' });
  await press0(dom.document.querySelector('.typed')!);
  assert.equal(told.views.length, 0);
  await press0(dom.document.body);
  assert.equal(told.views.length, 1);
  await press(dom.document.body, '1', { shiftKey: true });
  assert.equal(told.views.length, 2);
  told.set({ keys: false });
  await press0(areaOf());
  await press0(dom.document.body);
  assert.equal(told.views.length, 2);
});

test('the window\'s keys: a layer that has the keyboard to itself leaves none to a picture under it, and all to one in it; any other keeps nothing', async () => {
  const layer = (modal: boolean, children: ReactNode): ReactNode => h(Popover, { key: 'p', defaultOpen: true, modal, label: 'More', trigger: h('button', {}, 'More'), children });
  for (const modal of [true, false]) {
    const told = stage({ keys: 'window', beside: layer(modal, h('i', { className: 'in' }, 'Words')) });
    for (const from of [dom.document.body, dom.document.querySelector('.in')!]) await press(from, '=', { metaKey: true });
    assert.equal(told.views.length, modal ? 0 : 2, `modal: ${modal}`);
    await press(dom.document.body, 'Escape');
    await wait(200);
    await press(dom.document.body, '-', { metaKey: true });
    assert.equal(told.views.length, modal ? 1 : 3, 'it is gone');
    cleanup();
    dom.document.documentElement.setAttribute('data-os', 'mac');
  }
  const told = stage({ keys: 'window', wrap: (node) => layer(true, [h('i', { key: 'i', className: 'in' }, 'Words'), h('div', { key: 'v' }, node)]) });
  await press(dom.document.querySelector('.in')!, '0', { metaKey: true });
  assert.equal(told.views.length, 1, 'in the layer itself');
  cleanup();
  dom.document.documentElement.setAttribute('data-os', 'mac');
  // Where React's root is the document, so is the edge at which a layer keeps a key from the page: it goes no further.
  const edge = (event: Event): void => endKey({ nativeEvent: event as KeyboardEvent, stopPropagation: () => {} });
  dom.document.addEventListener('keydown', edge as never);
  try {
    const inDocument = stage({ keys: 'window' });
    await press(dom.document.body, '0', { metaKey: true });
    assert.equal(inDocument.views.length, 1, 'once');
  } finally {
    dom.document.removeEventListener('keydown', edge as never);
  }
});

test('the window\'s keys: one bound with useKeys is the binding\'s, whenever it was bound; the first of two pictures has them all; a field on one has its own', async () => {
  const played: string[] = [];
  const Bound = ({ keys }: { keys: string }): ReactNode => (useKeys([{ keys, run: () => void played.push(keys) }]), null);
  /** Whether what came of a press is the picture's: the browser is held off by either. */
  const typed = (at: Element, name: string, more: KeyboardEventInit = {}): boolean => {
    const event = new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: name, ...more } as never);
    act(() => void at.dispatchEvent(event as never));
    act(() => key(at, 'keyup', name));
    return event.defaultPrevented;
  };
  for (const late of [false, true]) {
    let draw = (): void => {};
    const Page = ({ node }: { node: ReactNode }): ReactNode => {
      const [isDrawn, set] = useState(!late);
      draw = () => act(() => set(true));
      return [h('div', { key: 'v' }, node), isDrawn ? h(Bound, { key: 'b', keys: 'Space' }) : null];
    };
    const told = stage({ keys: 'window', onSpace: () => void played.push('onSpace'), wrap: (node) => h(Page, { node }) });
    draw();
    for (const at of [dom.document.body, areaOf()]) assert.deepEqual([typed(at, ' '), played.splice(0)], [true, ['Space']], `late: ${late}`);
    assert.ok(typed(dom.document.body, '0', { metaKey: true }) && told.views.length === 1, 'and what is not bound is the picture\'s');
    cleanup();
    dom.document.documentElement.setAttribute('data-os', 'mac');
  }
  const heard: string[] = [];
  const one = (name: string, beside?: ReactNode): ReactNode => h(CanvasView, { key: name, label: name, frame: FRAME, keys: 'window', onView: () => void heard.push(name), onSpace: () => void heard.push(`${name} plays`), children: beside });
  mount(h('div', null, one('first'), one('second', h('input', { type: 'text', className: 'typed' }))));
  const second = dom.document.querySelector('[aria-label="second"]')!;
  assert.ok(typed(second, '0', { metaKey: true }) && typed(second, ' '));
  assert.deepEqual(heard, ['first', 'first plays']);
  const field = dom.document.querySelector('.typed')!;
  assert.deepEqual([typed(field, '0', { metaKey: true }), typed(field, '=', { metaKey: true }), typed(field, ' '), heard.length], [false, false, false, 2], 'the browser\'s own there');
});

test('the window\'s keys are quiet with all that is bound there, but for those that are let through; the keys within the picture are not', async () => {
  const Quiet = ({ but }: { but: string[] }): ReactNode => (useQuietKeys(but), h('div', { className: 'player', tabIndex: 0 }));
  for (const [keys, but, views, plays] of [['window', [], 0, 0], ['window', ['⌘ 0', 'Space'], 1, 1], ['within', [], 2, 1]] as const) {
    let played = 0;
    const told = stage({ keys, onSpace: () => void (played += 1), beside: h(Quiet, { but: [...but] }) });
    const at = keys === 'window' ? dom.document.querySelector('.player')! : areaOf();
    await press(at, '0', { metaKey: true });
    await press(at, '1', { shiftKey: true });
    await press(at, ' ');
    assert.deepEqual([told.views.length, played], [views, plays], `${keys}, ${but}`);
    cleanup();
    dom.document.documentElement.setAttribute('data-os', 'mac');
  }
});

test('an input method keeps its keys, and a drag is not zoomed away', async () => {
  const told = stage({ keys: 'window' });
  assert.ok(composed(dom.document.body, '0', { metaKey: true }) && composed(dom.document.body, ' '));
  assert.equal(told.views.length, 0);
  await press(dom.document.body, '0', { metaKey: true });
  await wait(300);
  assert.equal(told.views.length, 1);
  // Its own while the hand pans, or the browser would zoom the page: and it does nothing.
  await act(async () => key(areaOf(), 'keydown', ' '));
  await drag([{ x: 300, y: 300 }, { x: 360, y: 300 }], {}, false);
  const [from, event] = [drawnAt(), new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: '-', metaKey: true })];
  act(() => void areaOf().dispatchEvent(event));
  await frame();
  assert.deepEqual([event.defaultPrevented, told.views.length, drawnAt()], [true, 1, from]);
  await up({ x: 360, y: 300 });
  await act(async () => key(areaOf(), 'keyup', ' '));
});

test('two fingers zoom and pan at once; what is under each stays under it', async () => {
  const told = stage();
  const a = told.now().toFrame({ x: 400, y: 300 });
  const b = told.now().toFrame({ x: 600, y: 300 });
  await fingers([[{ x: 400, y: 300 }, { x: 600, y: 300 }], [{ x: 350, y: 330 }, { x: 640, y: 320 }], [{ x: 300, y: 350 }, { x: 800, y: 350 }]]);
  const [nowA, nowB] = [told.now().toScreen(a), told.now().toScreen(b)];
  assert.ok(Math.hypot(nowA.x - 300, nowA.y - 350) < 1 && Math.hypot(nowB.x - 800, nowB.y - 350) < 1, `${JSON.stringify([nowA, nowB])}`);
  assert.deepEqual(told.views.map(([, how]) => how), ['pinch'], 'told once, as they lift');
  assert.ok(near(told.now().scale, 2.5 * FITTED, 1e-6));
});

test('fingers that go past what the view allows find the picture under them again on their way back', async () => {
  const told = stage({ view: { zoom: 3, x: 0.5, y: 0.5 } });
  const from = drawnAt();
  const [a, b] = [{ x: 400, y: 300 }, { x: 600, y: 300 }];
  const by = (dx: number, dy: number): [typeof a, typeof b] => [{ x: a.x + dx, y: a.y + dy }, { x: b.x + dx, y: b.y + dy }];
  await fingers([[a, b], by(2000, 1500)], { lift: false });
  assert.ok(near(drawnAt().x, 1000 - 48) && near(drawnAt().y, 600 - 48), 'held at its limit');
  await act(async () => {
    for (const [i, one] of by(-100, 40).entries()) pointer(areaOf(), 'pointermove', one.x, { y: one.y, pointerId: 11 + i, pointerType: 'touch' });
  });
  await frame();
  assert.ok(near(drawnAt().x, from.x - 100) && near(drawnAt().y, from.y + 40), JSON.stringify([from, drawnAt()]));
  // Closer than it goes, and apart again.
  await act(async () => {
    for (const [i, x] of [495, 505].entries()) pointer(areaOf(), 'pointermove', x, { y: 300, pointerId: 11 + i, pointerType: 'touch' });
  });
  await frame();
  assert.ok(near(drawnAt().scale, 0.1, 1e-6));
  await act(async () => {
    for (const [i, one] of [a, b].entries()) pointer(areaOf(), 'pointermove', one.x, { y: one.y, pointerId: 11 + i, pointerType: 'touch' });
  });
  await frame();
  assert.ok(near(drawnAt().scale, from.scale, 1e-6) && near(drawnAt().x, from.x) && near(drawnAt().y, from.y));
  for (const [i, one] of [a, b].entries()) await up(one, { pointerId: 11 + i, pointerType: 'touch' });
  assert.equal(told.views.length, 0, 'and there it is where it was');
});

test('two fingers that rest on the picture and lift tell nothing, though its corner stands between two pixels', async () => {
  const told = stage({ view: { zoom: 0.7305 / FITTED, x: 0.5, y: 0.5 } });
  const from = drawnAt();
  assert.ok(Math.abs(lookFor({ zoom: 0.7305 / FITTED, x: 0.5, y: 0.5 }).x - from.x) > 0.1, 'it is drawn a part of a pixel away');
  await fingers([[{ x: 400, y: 300 }, { x: 600, y: 300 }]]);
  assert.deepEqual([told.views.length, drawnAt()], [0, from]);
});

test('its place in the page is measured once a frame, however often it is asked', async () => {
  const told = stage();
  await frame();
  const before = laid.asked;
  for (let i = 0; i < 5; i += 1) told.now().toFrame({ x: 100 + i, y: 100 });
  assert.equal(laid.asked - before, 1);
  laid.now.left += 100;
  await frame();
  assert.ok(near(told.now().toFrame({ x: AREA.left + 100 + 500, y: 320 }).x, 960, 1.1), 'and anew in the next');
  assert.equal(laid.asked - before, 2);
});

test('a double tap on the ground fits; one tap does not, nor two taps of a finger that has pinched', async () => {
  const told = stage({ view: { zoom: 3, x: 0.4, y: 0.5 } });
  const touch = { pointerType: 'touch', pointerId: 21 };
  await click({ x: 500, y: 300 }, touch);
  assert.equal(told.views.length, 0);
  await click({ x: 505, y: 303 }, touch);
  assert.deepEqual(told.views, [[FIT, 'fit']]);
  await wait(300);
  isDrawn(FIT, 'fitted');
});

test('nothing starts at the sides of the screen, which are the system’s', async () => {
  const told = stage({ view: { zoom: 3, x: 0.5, y: 0.5 } });
  await fingers([[{ x: 10, y: 300 }, { x: 600, y: 300 }], [{ x: 10, y: 300 }, { x: 800, y: 300 }]]);
  assert.equal(told.views.length, 0);
});

test('resized, a fitted view stays fitted and any other keeps its scale and its middle; told once, as it settles', async () => {
  const told = stage();
  Object.assign(laid.now, { width: 800, height: 600 });
  resize.fire(areaOf());
  isDrawn(FIT, 'fitted to the new size before it is seen', FRAME, { ...AREA, width: 800 });
  await wait(200);
  assert.equal(told.views.length, 0, 'the view is what it was');
  assert.ok(near(told.now().scale, 752 / 1920, 1e-9), 'and its scale is known');
  // It read 50% before, and 39% since: 50% is news.
  await press(areaOf(), '=', { metaKey: true });
  await wait(300);
  assert.equal(said(), '50%');
  await press(areaOf(), '1', { shiftKey: true });
  await wait(300);
  assert.equal(said(), '39%');

  Object.assign(laid.now, { width: 1000 });
  resize.fire(areaOf());
  await press(areaOf(), '0', { metaKey: true });
  await press(areaOf(), '=', { metaKey: true });
  await press(areaOf(), '=', { metaKey: true });
  await wait(300);
  assert.ok(near(told.now().scale, 2, 1e-9));
  told.views.length = 0;
  for (const width of [900, 800, 700]) {
    Object.assign(laid.now, { width });
    resize.fire(areaOf());
    assert.ok(near(drawnAt().scale, 2, 1e-6), 'at 200% it stays at 200%');
    assert.ok(near(drawnAt().x, width / 2 - 1920, 0.5), 'its middle in the middle');
  }
  assert.equal(told.views.length, 0);
  await wait(200);
  assert.deepEqual(told.views.map(([, how]) => how), ['resize']);
  assert.ok(near(drawnAt().scale, 2, 1e-6), 'and it stands where it stood when the application has taken it');
});

test('a frame of another size is kept as another area is', async () => {
  const told = stage();
  told.set({ frame: { width: 1080, height: 1920 } });
  isDrawn(FIT, 'fitted', { width: 1080, height: 1920 });
  assert.ok(near(told.now().scale, (600 - 56) / 1920, 1e-9), 'at once: React is drawing it anyway');
  await wait(200);
  assert.equal(told.views.length, 0);
});

test('a zoom taken back before it is over says nothing: it reads what it read', async () => {
  const told = stage();
  for (let i = 0; i < 5; i += 1) turnWheel({ ctrlKey: true, deltaY: -7, x: 500, y: 300 });
  await press(areaOf(), '!', { shiftKey: true, code: 'Digit1' });
  await wait(300);
  assert.deepEqual([told.views.map(([, how]) => how), said()], [['pinch', 'fit'], '']);
});

test('a view the application does not take goes back, and nothing false is said', async () => {
  const told = stage({ take: () => null });
  await press(areaOf(), '0', { metaKey: true });
  assert.equal(told.views.length, 1);
  await wait(300);
  isDrawn(FIT, 'as the application holds it');
  assert.equal(said(), '');
  turnWheel({ ctrlKey: true, deltaY: -20, x: 500, y: 300 });
  await wait(200);
  isDrawn(FIT, 'after a pinch too');
});

test('a view of its own needs no application; and one given follows what is given', async () => {
  let views = 0;
  const m = mount(h(CanvasView, { frame: FRAME, defaultView: { zoom: 2, x: 0.5, y: 0.5 }, onView: () => (views += 1) }));
  isDrawn({ zoom: 2, x: 0.5, y: 0.5 }, 'where it begins');
  await press(areaOf(), '1', { shiftKey: true });
  await wait(300);
  isDrawn(FIT, 'where it was put');
  assert.equal(views, 1);
  m.unmount();
  const told = stage();
  told.set({ view: { zoom: 4, x: 0.2, y: 0.8 } });
  isDrawn({ zoom: 4, x: 0.2, y: 0.8 }, 'given');
  told.set({ view: { zoom: Number.NaN, x: 7, y: Number.POSITIVE_INFINITY } });
  assert.ok(Object.values(drawnAt()).every(Number.isFinite), 'whatever is given');
});

test('in <HoldCommits> a view is held for a store that takes it late', async () => {
  const late: (() => void)[] = [];
  let given: View = FIT;
  function Late(): ReactNode {
    const [view, setView] = useState(FIT);
    given = view;
    return h(CanvasView, { frame: FRAME, view, onView: (next) => void late.push(() => setView(next)) });
  }
  mount(h(HoldCommits, null, h(Late)));
  await press(areaOf(), '0', { metaKey: true });
  await wait(240);
  assert.ok(near(drawnAt().scale, 1, 1e-6), 'the application has not taken it yet');
  assert.equal(given, FIT);
  act(() => late.forEach((take) => take()));
  assert.ok(near(drawnAt().scale, 1, 1e-6));
  assert.notEqual(given, FIT);
});

const registry = defineMenus({ commands: { a: { label: 'Paste here', run: () => {} }, b: { label: 'Other', run: () => {} } }, menus: { canvas: ['a'], window: ['b'] }, window: 'window' });

test('a right click on the ground opens the picture’s menu, never the browser’s', () => {
  stage();
  assert.ok(rightClick(areaOf(), 300, 300).defaultPrevented, 'without a registry nothing opens');
  assert.ok(dom.document.querySelector('[role="menu"]') === null);
  cleanup();
  stage({ label: 'Stage', wrap: (node) => h(ContextMenuProvider, { registry, children: node }) });
  assert.ok(rightClick(areaOf(), 300, 300).defaultPrevented);
  assert.match(dom.document.querySelector('[role="menu"]')?.textContent ?? '', /Stage.*Paste here/);
});

test('while the hand has the picture, a right click opens nothing', async () => {
  stage({ view: { zoom: 3, x: 0.5, y: 0.5 }, wrap: (node) => h(ContextMenuProvider, { registry, children: node }) });
  await act(async () => key(areaOf(), 'keydown', ' '));
  await drag([{ x: 300, y: 300 }, { x: 360, y: 300 }], {}, false);
  assert.ok(rightClick(areaOf(), 360, 300).defaultPrevented);
  assert.ok(dom.document.querySelector('[role="menu"]') === null);
  await up({ x: 360, y: 300 });
  await act(async () => key(areaOf(), 'keyup', ' '));
  rightClick(areaOf(), 360, 300);
  assert.ok(dom.document.querySelector('[role="menu"]') !== null);
});

test('a finger held on the ground opens it too', async () => {
  stage({ wrap: (node) => h(ContextMenuProvider, { registry, children: node }) });
  const touch = { pointerType: 'touch', pointerId: 31 };
  await down({ x: 300, y: 300 }, touch);
  await wait(480);
  assert.match(dom.document.querySelector('[role="menu"]')?.textContent ?? '', /Paste here/);
  await up({ x: 300, y: 300 }, touch);
});

test('a press brings the keyboard to the view, so a field keeps what is typed in it; a control over the picture keeps its own', async () => {
  const order: string[] = [];
  stage({
    beside: [
      h('input', { key: 'i', className: 'typed', onBlur: () => order.push('kept') }),
      h('button', { key: 'b', className: 'over', onPointerDown: () => order.push('button') }),
    ],
  });
  const field = dom.document.querySelector<HTMLElement>('.typed')!;
  act(() => field.focus());
  const button = dom.document.querySelector('.over')!;
  await act(async () => pointer(button, 'pointerdown', 300, { y: 300 }));
  await act(async () => pointer(button, 'pointerup', 300, { y: 300 }));
  assert.deepEqual(order, ['button'], 'not the picture’s press');
  await click({ x: 300, y: 300 });
  assert.deepEqual(order, ['button', 'kept']);
  assert.ok(dom.document.activeElement === areaOf());
  const pressed = new dom.MouseEvent('mousedown', { bubbles: true, cancelable: true });
  act(() => void areaOf().dispatchEvent(pressed));
  assert.ok(pressed.defaultPrevented, 'and the browser selects nothing');
});

test('the read-out says the zoom as it goes, and its menu does what the keys do', async () => {
  const told = stage({ beside: h(CanvasView.Zoom, { key: 'zoom' }) });
  const button = (): HTMLElement => dom.document.querySelector<HTMLElement>('.pu-zoom')!;
  assert.ok(button().closest('.pu-canvas__over'), 'over the picture, unscaled');
  assert.equal(button().textContent, 'Zoom, 50%');
  const draws = told.draws;
  turnWheel({ ctrlKey: true, deltaY: -30, x: 540, y: 320 });
  await frame();
  assert.equal(button().textContent, 'Zoom, 67%', 'by a write, as the picture goes');
  assert.equal(told.draws, draws);
  await wait(200);
  await act(async () => button().click());
  const lines = Array.from(dom.document.querySelectorAll<HTMLElement>('[role="menuitem"]'));
  assert.deepEqual(lines.map((line) => line.textContent!.replace(/\s/g, '')).map((text) => text.replace(/[⌘⇧+−\d]+$/, '')), ['Zoomin', 'Zoomout', 'Fit', '100%', 'Zoomtotheselection']);
  assert.equal(lines[4]!.getAttribute('aria-disabled'), 'true', 'nothing is chosen');
  await act(async () => lines[3]!.click());
  assert.ok(near(told.now().scale, 1, 1e-9));
  await act(async () => runFrame());
  assert.notEqual(button().textContent, 'Zoom, 100%', 'on its way it says where it is');
  await wait(300);
  assert.equal(button().textContent, 'Zoom, 100%');
});

test('a read-out stands outside the view, in a bar, through a provider round both', async () => {
  function Bar(): ReactNode {
    return h('div', { className: 'bar' }, h(CanvasView.Zoom, { label: 'Scale' }));
  }
  mount(h(CanvasViewProvider, null, h(Bar), h(CanvasView, { frame: FRAME }), null));
  const button = dom.document.querySelector<HTMLElement>('.bar .pu-zoom')!;
  assert.equal(button.textContent, 'Scale, 50%');
  assert.equal(groundOf(button), 'transparent', 'a quiet button of the bar');
  await press(areaOf(), '0', { metaKey: true });
  await wait(300);
  assert.equal(button.textContent, 'Scale, 100%');
});

/** How heavy a selector is: its classes, attributes and states, and of what `:is()` and `:not()` hold the heaviest. */
function weigh(selector: string): number {
  const flat = selector.replace(/:(?:is|not)\(([^()]*)\)/g, (_, list: string) => '.'.repeat(Math.max(...list.split(',').map(weigh))));
  return flat === selector ? (selector.match(/[.[:]/g) ?? []).length : weigh(flat);
}

/** The ground an element comes to in these states, by every sheet: the heavier selector wins, of two as heavy the later. */
function groundOf(el: Element, ...states: string[]): string | undefined {
  let won: { weight: number; ground: string } | undefined;
  for (const { path, decls } of loadSheets().flatMap((sheet) => sheet.blocks)) {
    const ground = decls.find((d) => d.prop === 'background')?.value;
    const [layer, ...within] = path;
    if (!ground || layer !== '@layer pop-ui.components' || within.some((one) => one.startsWith('@'))) continue;
    for (const selector of selectors(within.reduce((outer, inner) => inner.replaceAll('&', selectors(outer).length > 1 ? `:is(${outer})` : outer)))) {
      const now = selector.replace(/:(hover|active|focus-visible)/g, (_, state: string) => (states.includes(state) ? ':is(*)' : ':not(*)'));
      if (!selector.includes('::') && el.matches(now) && weigh(selector) >= (won?.weight ?? 0)) won = { weight: weigh(selector), ground };
    }
  }
  return won?.ground;
}

test('over the picture the read-out keeps a dark ground under its white number, whatever is done to it: a quiet button’s own does not win', async () => {
  stage({ beside: h(CanvasView.Zoom, { key: 'zoom' }) });
  const button = dom.document.querySelector<HTMLElement>('.pu-canvas__corner > .pu-zoom')!;
  for (const open of [false, true]) {
    if (open) await act(async () => button.click());
    assert.equal(button.getAttribute('aria-expanded'), String(open));
    for (const states of [[], ['hover'], ['active'], ['hover', 'active'], ['focus-visible']])
      assert.match(groundOf(button, ...states) ?? 'none', /var\(--pu-over-ground\)$/, `${open ? 'open' : 'closed'}, ${states.join(' and ') || 'at rest'}`);
  }
});

test('a provider goes round one view: with two in it, it is said while developing', () => {
  const warned: string[] = [];
  const before = console.warn;
  console.warn = (...words: unknown[]) => void warned.push(words.join(' '));
  const view = (key: string): ReactNode => h(CanvasView, { frame: FRAME, key });
  try {
    const m = mount(h(StrictMode, null, h(CanvasViewProvider, null, view('a'))));
    m.render(h(StrictMode, null, h(CanvasViewProvider, null, view('b'))));
    assert.deepEqual(warned, [], 'one, and one after another');
    m.render(h(StrictMode, null, h(CanvasViewProvider, null, view('b'), view('c'))));
    assert.match(warned.join(), /goes round one view/);
  } finally {
    console.warn = before;
  }
});

test('its words are the application’s', () => {
  stage({ beside: h(CanvasView.Zoom, { key: 'z' }), wrap: (node) => h(MessagesProvider, { messages: { canvas: { canvas: 'Bild', zoom: 'Zoom', zoomOf: (n) => `${n} %` } }, children: node }) });
  assert.equal(areaOf().getAttribute('aria-label'), 'Bild');
  assert.equal(dom.document.querySelector('.pu-zoom')!.textContent, 'Zoom, 50 %');
});

test('while the picture is on its way a still well stands in its place', () => {
  const told = stage({ loading: true });
  assert.equal(areaOf().getAttribute('aria-busy'), 'true');
  assert.ok(areaOf().querySelector('.pu-canvas__frame .pu-skeleton-shape'));
  told.set({ loading: false });
  assert.ok(!areaOf().hasAttribute('aria-busy') && !areaOf().querySelector('.pu-skeleton-shape'));
});

test('a picture whose size is not known yet: what is done meanwhile moves no view, and it comes fitted', async () => {
  for (const nothing of [{ width: 0, height: 0 }, { width: 0, height: 1080 }]) {
    const { views, set, now } = stage({ frame: nothing, loading: true });
    turnWheel({ ctrlKey: true, deltaY: -50, x: 400, y: 200 });
    turnWheel({ deltaX: 40, deltaY: 50, x: 400, y: 200 });
    await wait(600);
    await press(areaOf(), '=', { metaKey: true, code: 'Equal' });
    await wait(600);
    assert.ok(views.every(([view]) => view.zoom === 1 && view.x === 0.5 && view.y === 0.5), JSON.stringify(views));
    set({ frame: FRAME, loading: false });
    await wait(600);
    isDrawn(FIT, 'it has come');
    assert.deepEqual(now().view, FIT);
    cleanup();
  }
});

test('a scaled page and a width of half a pixel: the pointer is still where it is', async () => {
  Object.assign(laid.now, { scaleX: 0.5, scaleY: 0.5 });
  const told = stage();
  assert.ok(near(told.now().toFrame({ x: AREA.left + 250, y: AREA.top + 150 }).x, 960, 1.1), 'drawn at half its size');
  cleanup();
  Object.assign(laid.now, { scaleX: 1, scaleY: 1, width: 1000.5 });
  const other = stage();
  assert.ok(near(other.now().scale, (1000.5 - 48) / 1920, 1e-9), 'the half pixel is kept, and is no scale');
});

test('drawn on a server it says what it is, and a browser takes it as it is', async () => {
  const tree = h(CanvasView, { frame: FRAME, label: 'Stage', children: [h('i', { key: 'p' }, 'picture'), h(CanvasView.Zoom, { key: 'z' })] });
  const html = renderToString(tree);
  assert.match(html, /role="region"/);
  assert.match(html, /aria-label="Stage"/);
  assert.match(html, /data-pu-cursor="arrow"/);
  assert.match(html, /<i>picture<\/i>/);
  const host = dom.document.createElement('div');
  host.innerHTML = html;
  dom.document.body.append(host);
  const errors: unknown[] = [];
  let root: ReturnType<typeof hydrateRoot>;
  await act(async () => void (root = hydrateRoot(host, tree, { onRecoverableError: (e) => errors.push(String(e)) })));
  assert.deepEqual(errors, []);
  assert.ok(areaOf(host).hasAttribute('data-placed') && host.querySelector('.pu-zoom'));
  await act(async () => root.unmount());
  host.remove();
});

test('gone, it leaves nothing behind: no listener, no frame, no timer', async () => {
  const watch = attachedListeners();
  try {
    const m = mount(h(CanvasView, { frame: FRAME, keys: 'window' }));
    turnWheel({ ctrlKey: true, deltaY: -30, x: 540, y: 320 });
    await act(async () => key(areaOf(), 'keydown', ' '));
    await down({ x: 300, y: 300 });
    await move({ x: 340, y: 300 });
    m.unmount();
    assert.deepEqual(watch.byType(), {});
    assert.equal(resize.watching(), 0);
    assert.ok(!dom.document.documentElement.hasAttribute('data-pu-gesture'));
    await wait(200);
  } finally {
    watch.stop();
  }
});
