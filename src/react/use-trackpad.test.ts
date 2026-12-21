// The trackpad hook, driven by real wheel, gesture and pointer events in React 19 over a small DOM.
import { dom, drawAt, gesture, pointer, watchWindowListeners, wheel } from './dom.test-helper.ts';
import { mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { useTrackpad, type TrackpadOptions, type TrackpadPoint } from './use-trackpad.ts';

type Heard = { zoom: [number, TrackpadPoint][]; ends: number; renders: number };

function mount(options: TrackpadOptions = {}) {
  const heard: Heard = { zoom: [], ends: 0, renders: 0 };
  function Probe() {
    heard.renders += 1;
    const area = useRef<HTMLDivElement>(null);
    const lanes = useRef<HTMLDivElement>(null);
    useTrackpad(area, lanes, (factor, at) => void heard.zoom.push([factor, at]), [], {
      onEnd: () => void (heard.ends += 1),
      ...options,
    });
    return createElement(
      'div',
      { ref: area, 'data-part': 'area' },
      createElement('div', { 'data-part': 'head' }),
      createElement('div', { ref: lanes, 'data-part': 'lanes', style: { contain: 'inline-size', overflowX: 'auto' } }),
    );
  }
  const host = dom.document.createElement('div');
  dom.document.body.append(host);
  const root = createRoot(host);
  act(() => root.render(createElement(Probe)));
  const area = host.querySelector('[data-part="area"]') as HTMLElement;
  const head = host.querySelector('[data-part="head"]') as HTMLElement;
  const lanes = host.querySelector('[data-part="lanes"]') as HTMLElement;
  return {
    heard,
    area,
    head,
    lanes,
    unmount: () => {
      act(() => root.unmount());
      host.remove();
    },
  };
}

/** Gives the scroller a width of its own, content wider than it, and a scroll position. */
function scrolls(lanes: HTMLElement, at: number, width = 400, content = 1200): void {
  Object.defineProperty(lanes, 'clientWidth', { configurable: true, value: width });
  Object.defineProperty(lanes, 'scrollWidth', { configurable: true, value: content });
  lanes.scrollLeft = at;
}

test('a pinch (a wheel with ctrlKey) zooms by exp(−deltaY × 0.01) and keeps the page from zooming', () => {
  const t = mount();
  drawAt(t.lanes, 1, 400, 100);
  const event = wheel(t.lanes, { ctrlKey: true, deltaY: -10, x: 120, y: 30 });
  assert.equal(event.defaultPrevented, true);
  assert.equal(t.heard.zoom.length, 1);
  const [factor, at] = t.heard.zoom[0]!;
  assert.ok(Math.abs(factor - Math.exp(0.1)) < 1e-12);
  assert.deepEqual(at, { x: 120, y: 30, inside: true });
  t.unmount();
});

test('a mouse notch is held to ±30 a step; ⌘ with a wheel zooms too; line units are 16 px', () => {
  const t = mount();
  wheel(t.area, { ctrlKey: true, deltaY: 300 });
  wheel(t.area, { metaKey: true, deltaY: -300 });
  wheel(t.area, { ctrlKey: true, deltaY: 1, deltaMode: 1 });
  assert.ok(Math.abs(t.heard.zoom[0]![0] - Math.exp(-0.3)) < 1e-12);
  assert.ok(Math.abs(t.heard.zoom[1]![0] - Math.exp(0.3)) < 1e-12);
  assert.ok(Math.abs(t.heard.zoom[2]![0] - Math.exp(-0.16)) < 1e-12);
  t.unmount();
});

test('a pinch in pages is as wide as the scroller; one in another mode is in pixels', () => {
  const t = mount();
  placed(t.lanes, 0, 400, 1200);
  wheel(t.area, { ctrlKey: true, deltaY: 0.05, deltaMode: 2 });
  wheel(t.area, { ctrlKey: true, deltaY: 7, deltaMode: 5 });
  assert.ok(Math.abs(t.heard.zoom[0]![0] - Math.exp(-0.2)) < 1e-12);
  assert.ok(Math.abs(t.heard.zoom[1]![0] - Math.exp(-0.07)) < 1e-12);
  t.unmount();
});

test('the point is in the scroller’s own pixels when it is drawn at another scale, and says when it is outside', () => {
  const t = mount();
  drawAt(t.lanes, 0.5, 400, 100);
  wheel(t.head, { ctrlKey: true, deltaY: -5, x: 60, y: 20 });
  assert.deepEqual(t.heard.zoom[0]![1], { x: 120, y: 40, inside: true });
  wheel(t.head, { ctrlKey: true, deltaY: -5, x: 300, y: 20 });
  assert.equal(t.heard.zoom[1]![1].inside, false);
  t.unmount();
});

test('Safari’s gesturechange with scale 1.1 then 1.21 zooms by 1.1 and 1.1; with a touch pointer down it zooms nothing', () => {
  const t = mount();
  let start: Event | undefined;
  let change: Event | undefined;
  act(() => {
    start = gesture(t.area, 'gesturestart', 1);
    change = gesture(t.area, 'gesturechange', 1.1);
    gesture(t.area, 'gesturechange', 1.21);
    gesture(t.area, 'gestureend', 1.21);
  });
  assert.equal(start!.defaultPrevented, true);
  assert.equal(change!.defaultPrevented, true);
  assert.equal(t.heard.zoom.length, 2);
  assert.ok(Math.abs(t.heard.zoom[0]![0] - 1.1) < 1e-12);
  assert.ok(Math.abs(t.heard.zoom[1]![0] - 1.1) < 1e-12);

  act(() => {
    pointer(t.area, 'pointerdown', 100, { pointerType: 'touch' });
    gesture(t.area, 'gesturestart', 1);
    gesture(t.area, 'gesturechange', 1.5);
  });
  assert.equal(t.heard.zoom.length, 2, 'the touch view takes a pinch on the screen');
  act(() => {
    pointer(dom.document.body, 'pointerup', 100, { pointerType: 'touch' });
    gesture(t.area, 'gesturestart', 1);
    gesture(t.area, 'gesturechange', 1.5);
  });
  assert.equal(t.heard.zoom.length, 3, 'once the finger lifts, wherever it lifts');
  t.unmount();
});

test('a sideways swipe with nowhere to go is swallowed; in the middle it is the browser’s; over the head it is passed on', () => {
  const t = mount();
  scrolls(t.lanes, 0);
  assert.equal(wheel(t.lanes, { deltaX: -20 }).defaultPrevented, true, 'at 0 going left: never the browser’s Back');
  scrolls(t.lanes, 800);
  assert.equal(wheel(t.lanes, { deltaX: 20 }).defaultPrevented, true, 'at its end going right');
  scrolls(t.lanes, 300);
  assert.equal(wheel(t.lanes, { deltaX: 20 }).defaultPrevented, false, 'the scroller scrolls itself, smoothly');
  const over = wheel(t.head, { deltaX: 25 });
  assert.equal(over.defaultPrevented, true);
  assert.equal(t.lanes.scrollLeft, 325, 'passed to the scroller');
  assert.equal(wheel(t.lanes, { deltaY: 40, deltaX: 5 }).defaultPrevented, false, 'up and down are left alone');
  scrolls(t.lanes, 0, 400, 400);
  assert.equal(wheel(t.lanes, { deltaX: 20 }).defaultPrevented, true, 'nothing to scroll');
  assert.equal(t.heard.zoom.length, 0);
  t.unmount();

  const left = mount({ swallowBack: false });
  scrolls(left.lanes, 0);
  assert.equal(wheel(left.lanes, { deltaX: -20 }).defaultPrevented, false, 'swallowBack: false leaves it');
  left.unmount();
});

/** The scroller at a position of either sign, held as written: a right-to-left scroller counts from 0 down to −room. */
function placed(lanes: HTMLElement, at: number, width: number, content: number, rtl = false, writing = ''): void {
  lanes.style.direction = rtl ? 'rtl' : '';
  lanes.style.writingMode = writing;
  Object.defineProperty(lanes, 'clientWidth', { configurable: true, value: width });
  Object.defineProperty(lanes, 'scrollWidth', { configurable: true, value: content });
  Object.defineProperty(lanes, 'scrollLeft', { configurable: true, writable: true, value: at });
}

type SideCase = {
  /** Where the wheel is turned: over the scroller itself, or over the rest of the area. */
  over: 'lanes' | 'head';
  at: number;
  dx: number;
  dy?: number;
  mode?: number;
  /** The scroller's width and its content's (default 400 and 1200: 800 px of room). */
  width?: number;
  content?: number;
  /** The scroller's computed direction is right to left. */
  rtl?: true;
  /** The scroller's writing mode, when it is vertical. */
  writing?: 'vertical-rl' | 'vertical-lr';
  /** left: not prevented and not scrolled; swallowed: prevented, not scrolled; passed: prevented, scrolled to `to`. */
  then: 'left' | 'swallowed' | 'passed';
  to?: number;
};

const SIDE_CASES: readonly SideCase[] = [
  // Which way it goes: more sideways than up or down, a tie being up or down.
  { over: 'head', at: 300, dx: 20, then: 'passed', to: 320 },
  { over: 'head', at: 300, dx: 20, dy: 20, then: 'left' },
  { over: 'head', at: 300, dx: -20, dy: 20, then: 'left' },
  { over: 'head', at: 300, dx: 20, dy: -19, then: 'passed', to: 320 },
  { over: 'head', at: 300, dx: -21, dy: -20, then: 'passed', to: 279 },
  { over: 'head', at: 300, dx: 0, dy: 0, then: 'left' },
  { over: 'head', at: 300, dx: 5, dy: 40, then: 'left' },
  { over: 'lanes', at: 300, dx: 5, dy: 40, then: 'left' },
  { over: 'lanes', at: 300, dx: 20, then: 'left' },
  { over: 'lanes', at: 0, dx: -5, dy: 40, then: 'left' },
  // The units: pixels, lines of 16 px, pages as wide as the scroller; any other mode is pixels.
  { over: 'head', at: 300, dx: 2, mode: 1, then: 'passed', to: 332 },
  { over: 'head', at: 300, dx: 2, dy: -2, mode: 1, then: 'left' },
  { over: 'head', at: 300, dx: 0.25, mode: 2, then: 'passed', to: 400 },
  { over: 'head', at: 300, dx: -0.5, dy: 0.25, mode: 2, then: 'passed', to: 100 },
  { over: 'head', at: 300, dx: 1, mode: 2, width: 0, then: 'left' },
  { over: 'head', at: 300, dx: 3, mode: 7, then: 'passed', to: 303 },
  // At the start and the end, left to right; the end counts from a pixel before it.
  { over: 'lanes', at: 0, dx: -20, then: 'swallowed' },
  { over: 'head', at: 0, dx: -20, then: 'swallowed' },
  { over: 'lanes', at: 0, dx: 20, then: 'left' },
  { over: 'head', at: 0, dx: 20, then: 'passed', to: 20 },
  { over: 'lanes', at: 0.5, dx: -20, then: 'left' },
  { over: 'lanes', at: 800, dx: 20, then: 'swallowed' },
  { over: 'lanes', at: 799, dx: 20, then: 'swallowed' },
  { over: 'head', at: 799, dx: 20, then: 'swallowed' },
  { over: 'lanes', at: 798.5, dx: 20, then: 'left' },
  { over: 'head', at: 798.5, dx: 20, then: 'passed', to: 818.5 },
  { over: 'lanes', at: 800, dx: -20, then: 'left' },
  { over: 'head', at: 800, dx: -20, then: 'passed', to: 780 },
  // No room, or almost none.
  { over: 'lanes', at: 0, dx: 20, content: 400, then: 'swallowed' },
  { over: 'lanes', at: 0, dx: -20, content: 400, then: 'swallowed' },
  { over: 'head', at: 0, dx: 20, content: 300, then: 'swallowed' },
  { over: 'lanes', at: 0, dx: 20, content: 401, then: 'swallowed' },
  { over: 'lanes', at: 0, dx: 20, content: 402, then: 'left' },
  // Right to left: the position runs from 0 at the start (the content's right end in view) down to −800 at its end.
  // Leftward is toward the end, rightward back to the start; the end counts from a pixel before it, as above.
  { over: 'lanes', at: 0, dx: -20, rtl: true, then: 'left' },
  { over: 'head', at: 0, dx: -20, rtl: true, then: 'passed', to: -20 },
  { over: 'lanes', at: -400, dx: -20, rtl: true, then: 'left' },
  { over: 'head', at: -400, dx: -20, rtl: true, then: 'passed', to: -420 },
  { over: 'lanes', at: -798.5, dx: -20, rtl: true, then: 'left' },
  { over: 'head', at: -798.5, dx: -20, rtl: true, then: 'passed', to: -818.5 },
  { over: 'lanes', at: -799, dx: -20, rtl: true, then: 'swallowed' },
  { over: 'head', at: -799, dx: -20, rtl: true, then: 'swallowed' },
  { over: 'lanes', at: -800, dx: -20, rtl: true, then: 'swallowed' },
  { over: 'lanes', at: 0, dx: 20, rtl: true, then: 'swallowed' },
  { over: 'head', at: 0, dx: 20, dy: 4, rtl: true, then: 'swallowed' },
  { over: 'lanes', at: -0.5, dx: 20, rtl: true, then: 'left' },
  { over: 'head', at: -0.5, dx: 20, rtl: true, then: 'passed', to: 19.5 },
  { over: 'head', at: -400, dx: 20, rtl: true, then: 'passed', to: -380 },
  { over: 'lanes', at: -800, dx: 20, rtl: true, then: 'left' },
  { over: 'head', at: -800, dx: 20, rtl: true, then: 'passed', to: -780 },
  { over: 'lanes', at: 0, dx: -20, content: 400, rtl: true, then: 'swallowed' },
  { over: 'lanes', at: 0, dx: 20, content: 400, rtl: true, then: 'swallowed' },
  { over: 'lanes', at: 0, dx: -20, content: 401, rtl: true, then: 'swallowed' },
  { over: 'lanes', at: 0, dx: -20, content: 402, rtl: true, then: 'left' },
  // A vertical writing mode whose lines follow each other leftward starts at the right whatever the direction; one
  // whose lines go rightward starts at the left, even reading right to left.
  { over: 'lanes', at: 0, dx: -20, writing: 'vertical-rl', then: 'left' },
  { over: 'lanes', at: -400, dx: -20, writing: 'vertical-rl', then: 'left' },
  { over: 'head', at: -400, dx: -20, writing: 'vertical-rl', then: 'passed', to: -420 },
  { over: 'lanes', at: -799, dx: -20, writing: 'vertical-rl', then: 'swallowed' },
  { over: 'lanes', at: 0, dx: 20, writing: 'vertical-rl', then: 'swallowed' },
  { over: 'lanes', at: -400, dx: 20, writing: 'vertical-rl', rtl: true, then: 'left' },
  { over: 'lanes', at: 0, dx: 20, writing: 'vertical-rl', rtl: true, then: 'swallowed' },
  { over: 'lanes', at: 0, dx: -20, writing: 'vertical-lr', rtl: true, then: 'swallowed' },
  { over: 'lanes', at: 400, dx: -20, writing: 'vertical-lr', rtl: true, then: 'left' },
  { over: 'lanes', at: 799, dx: 20, writing: 'vertical-lr', rtl: true, then: 'swallowed' },
  { over: 'head', at: 400, dx: 20, writing: 'vertical-lr', then: 'passed', to: 420 },
];

test('a sideways wheel, case by case: whether it is left alone, swallowed or passed on, with swallowBack on and off', () => {
  for (const swallowBack of [true, false]) {
    const t = mount({ swallowBack });
    for (const c of SIDE_CASES) {
      const name = `${JSON.stringify(c)} with swallowBack ${swallowBack}`;
      placed(t.lanes, c.at, c.width ?? 400, c.content ?? 1200, c.rtl, c.writing);
      const event = wheel(c.over === 'lanes' ? t.lanes : t.head, { deltaX: c.dx, deltaY: c.dy ?? 0, deltaMode: c.mode ?? 0 });
      const then = c.then === 'swallowed' && !swallowBack ? 'left' : c.then;
      assert.equal(event.defaultPrevented, then !== 'left', name);
      assert.equal(t.lanes.scrollLeft, then === 'passed' ? c.to : c.at, name);
    }
    assert.equal(t.heard.zoom.length, 0);
    t.unmount();
  }
});

test('onEnd once, 180 ms after the last zoom event; never on unmount', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const t = mount();
    wheel(t.area, { ctrlKey: true, deltaY: -4 });
    mock.timers.tick(100);
    wheel(t.area, { ctrlKey: true, deltaY: -4 });
    mock.timers.tick(179);
    assert.equal(t.heard.ends, 0);
    mock.timers.tick(1);
    assert.equal(t.heard.ends, 1);
    mock.timers.tick(1000);
    assert.equal(t.heard.ends, 1);

    wheel(t.area, { ctrlKey: true, deltaY: -4 });
    t.unmount();
    mock.timers.tick(1000);
    assert.equal(t.heard.ends, 1, 'unmounted mid-pinch: nothing is committed');

    const later = mount({ endAfter: 50 });
    wheel(later.area, { ctrlKey: true, deltaY: -4 });
    mock.timers.tick(50);
    assert.equal(later.heard.ends, 1);
    later.unmount();
  } finally {
    mock.timers.reset();
  }
});

test('no render per event, no window listener at rest, none left after unmount', () => {
  const watch = watchWindowListeners();
  try {
    const t = mount();
    const renders = t.heard.renders;
    for (let i = 0; i < 20; i += 1) wheel(t.area, { ctrlKey: true, deltaY: -2 });
    assert.equal(t.heard.zoom.length, 20);
    assert.equal(t.heard.renders, renders);
    assert.equal(watch.live(), 0, 'nothing on the window at rest');
    pointer(t.area, 'pointerdown', 100, { pointerType: 'touch' });
    assert.ok(watch.live() > 0, 'a finger down is heard lifting on the window');
    t.unmount();
    assert.equal(watch.live(), 0);
  } finally {
    watch.stop();
  }
});

test('two fingers down add the window’s lift listeners once', () => {
  const watch = watchWindowListeners();
  try {
    const t = mount();
    pointer(t.area, 'pointerdown', 100, { pointerType: 'touch', pointerId: 1 });
    const one = watch.live();
    pointer(t.area, 'pointerdown', 200, { pointerType: 'touch', pointerId: 2 });
    assert.equal(watch.live(), one, 'the second finger adds nothing');
    pointer(dom.document.body, 'pointerup', 100, { pointerType: 'touch', pointerId: 1 });
    assert.equal(watch.live(), one, 'still a finger down');
    pointer(dom.document.body, 'pointerup', 200, { pointerType: 'touch', pointerId: 2 });
    assert.equal(watch.live(), 0);
    t.unmount();
  } finally {
    watch.stop();
  }
});

test('the area and the scroller stop overscroll from reaching the page, and get their own values back', () => {
  const t = mount();
  assert.equal(t.area.style.getPropertyValue('overscroll-behavior-x'), 'none');
  assert.equal(t.lanes.style.getPropertyValue('overscroll-behavior-x'), 'none');
  const { lanes, area } = t;
  t.unmount();
  assert.equal(area.style.getPropertyValue('overscroll-behavior-x'), '');
  assert.equal(lanes.style.getPropertyValue('overscroll-behavior-x'), '');

  const left = mount({ swallowBack: false });
  assert.equal(left.area.style.getPropertyValue('overscroll-behavior-x'), '');
  left.unmount();
});
