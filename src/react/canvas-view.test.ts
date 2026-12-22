// CanvasView: where the picture stands, and everything that moves it; how often React draws; what is told, and what is
// said. On the file's own clock; the area is laid out by the helper, since the small DOM lays nothing out.
import { dom, gesture, key, pointer } from './dom.test-helper.ts';
import { frame, runFrame, useTestClock, wait } from './clock.test-helper.ts';
import { fakeResize } from './frame.test-helper.ts';
import { attachedListeners } from './listeners.test-helper.ts';
import { cleanup, mount, rightClick } from './render.test-helper.ts';
import { afterEach, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useState, type ReactNode } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { AREA, areaOf, click, down, drag, drawnAt, fingers, FITTED, FRAME, layArea, lookFor, move, press, said, turnWheel, up } from './canvas.test-helper.ts';
import { CanvasView, CanvasViewProvider, useCanvasView, type CanvasViewNow, type CanvasViewProps, type HowSeen } from './canvas-view.ts';
import { ContextMenuProvider, defineMenus } from './context-menu.ts';
import { HoldCommits } from './commit-hold.ts';
import { FIT, type View } from './frame-view.ts';
import { MessagesProvider } from './messages-provider.ts';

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
  assert.ok(areaOf().hasAttribute('data-fitted') && areaOf().hasAttribute('data-placed') && !areaOf().hasAttribute('data-viewing'));
  cleanup();
  stage({ frame: { width: 400, height: 300 } });
  assert.deepEqual(drawnAt(), { scale: 1, x: 300, y: 150 }, 'a small frame at 100%, in the middle');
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
  told.set({ least: 1, most: 2 });
  assert.ok(near(drawnAt().scale, FITTED, 1e-6), 'other limits hold it at once: the fitted zoom is under 100%');
  told.set({ frame: { width: 24_000, height: 9_000 }, least: 0.1 });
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
  assert.ok(!area.hasAttribute('data-pu-cursor'));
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
  assert.equal(dom.document.querySelector('[role="menu"]'), null);
  cleanup();
  stage({ label: 'Stage', wrap: (node) => h(ContextMenuProvider, { registry, children: node }) });
  assert.ok(rightClick(areaOf(), 300, 300).defaultPrevented);
  assert.match(dom.document.querySelector('[role="menu"]')?.textContent ?? '', /Stage.*Paste here/);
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
  await press(areaOf(), '0', { metaKey: true });
  await wait(300);
  assert.equal(button.textContent, 'Scale, 100%');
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
