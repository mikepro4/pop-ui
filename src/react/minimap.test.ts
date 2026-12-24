// The map of a whole length as its reader meets it: over a timeline's lanes, by a film's strip, and alone. The window
// is the part in view and moves it, by a drag, a press, a pinch and the keys, never the moment; under a finger it is
// the moment that is held.
import { contextMenu, dom, drawAt, frame, gesture, key, pointer, wheel } from './dom.test-helper.ts';
import { cleanup, mount } from './render.test-helper.ts';
import { hiding, openFilm } from './scenes.test-helper.ts';
import { afterEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useState, type JSX } from 'react';
import { renderToString } from 'react-dom/server';
import { createClock } from '../time/clock.ts';
import { FILM, FILM_SECONDS } from './film.test-helper.ts';
import { Minimap, type MinimapProps } from './minimap.ts';
import { Timeline, type TimelineProps, type TimelineRow } from './timeline.ts';

afterEach(cleanup);

const ROWS: TimelineRow[] = [
  { kind: 'bar', id: 'title', name: 'Title', from: 0, to: 4, hue: 1 },
  { kind: 'track', id: 'size', name: 'Size', depth: 1, keys: [] },
  { kind: 'bar', id: 'light', name: 'Light', from: 3, to: 12, hue: 3, hidden: true },
];
const log = { times: [] as string[], live: [] as number[], zooms: [] as number[], drawn: 0 };
let set: (props: Partial<TimelineProps>) => void;
function lanes(more: Partial<TimelineProps> = {}, map: MinimapProps = {}) {
  Object.assign(log, { times: [], live: [], zooms: [], drawn: 0 });
  function Page(): JSX.Element {
    const [own, setOwn] = useState(more);
    const [time, setTime] = useState(6);
    set = (next) => act(() => setOwn((was) => ({ ...was, ...next })));
    const props: TimelineProps = {
      length: 12,
      fps: 24,
      time,
      rows: ROWS,
      defaultZoom: 4,
      onTime: (t, how) => {
        log.times.push(`${Math.round(t * 1000) / 1000} ${how}`);
        setTime(t);
      },
      onTimeInput: (t) => void log.live.push(t),
      onZoom: (z) => void log.zooms.push(z),
      ...own,
    };
    log.drawn += 1;
    return h(Timeline, props, h(Timeline.Ruler, { key: 'r' }), h(Timeline.Playhead, { key: 'p' }), h(Minimap, { key: 'm', ...map }));
  }
  return mount(h(Page));
}
const map = (): HTMLElement => dom.document.querySelector<HTMLElement>('.pu-minimap')!;
const isShown = (): boolean => map() !== null;
const body = (): HTMLElement => dom.document.querySelector<HTMLElement>('.pu-timeline__body')!;
/** The window over the map, in px of its 760. */
const seen = (): { from: number; wide: number } => {
  const share = (name: string): number => (parseFloat(map().style.getPropertyValue(name)) / 100) * 760;
  return { from: share('--pu-minimap-from'), wide: share('--pu-minimap-width') };
};
const near = (a: number, b: number, by = 0.2): void => assert.ok(Math.abs(a - b) <= by, `${a} for ${b}`);
const scrollTo = async (el: HTMLElement, left: number): Promise<void> => {
  el.scrollLeft = left;
  el.dispatchEvent(new dom.Event('scroll'));
  await frame();
};
const press = (name: string, keys: KeyboardEventInit = {}) => act(async () => key(map(), 'keydown', name, keys));
/** A press at a place of the map, moves to others, and the release at the last. */
async function drag(xs: readonly number[], more: { pointerType?: string } = {}, let_go = true): Promise<void> {
  await act(async () => pointer(map(), 'pointerdown', xs[0]!, more));
  for (const x of xs.slice(1)) {
    await act(async () => {
      pointer(dom, 'pointermove', x, more);
      await frame();
    });
  }
  if (let_go) await act(async () => pointer(dom, 'pointerup', xs.at(-1)!, more));
}

// ------------------------------------------------------------------------------------------------ a timeline's lanes

test('at a zoom of four the window is a quarter of the map, and follows a scroll within the frame, outside React', async () => {
  lanes();
  assert.ok(map().closest('.pu-timeline__over'), 'over the lanes');
  near(seen().wide, 190);
  near(seen().from, 0);
  const drawn = log.drawn;
  await scrollTo(body(), 1000);
  near(seen().from, 250);
  near(seen().wide, 190);
  await scrollTo(body(), 2280);
  near(seen().from + seen().wide, 760);
  assert.equal(log.drawn, drawn, 'nothing drawn by React');
  assert.deepEqual(log.times, []);
});

test('it is drawn only while the lanes are zoomed, unless it is asked for always; then there is nowhere to move', async () => {
  lanes({ defaultZoom: 1 });
  assert.equal(isShown(), false);
  set({ zoom: 2 });
  assert.equal(isShown(), true);
  cleanup();
  lanes({ defaultZoom: 1 }, { show: 'always' });
  near(seen().wide, 760);
  assert.equal(map().getAttribute('aria-disabled'), 'true');
  assert.equal(map().tabIndex, -1);
  await drag([700, 300]);
  await press('End');
  assert.equal(body().scrollLeft, 0);
  assert.equal(map().hasAttribute('data-dragging'), false);
});

test('a drag inside the window moves the lanes by its travel, at any scale it is drawn at', async () => {
  for (const scale of [1, 0.5]) {
    const m = lanes();
    drawAt(map(), scale, 760, 20);
    await scrollTo(body(), 400);
    // The window stands from 100 to 290 px; 30 px of the map are 120 of the lanes.
    await act(async () => pointer(map(), 'pointerdown', 120 * scale));
    assert.equal(body().scrollLeft, 400, 'nothing jumps');
    assert.equal(map().hasAttribute('data-dragging'), true);
    await act(async () => {
      pointer(dom, 'pointermove', 150 * scale);
      await frame();
    });
    near(body().scrollLeft, 520);
    near(seen().from, 130);
    await act(async () => pointer(dom, 'pointerup', 150 * scale));
    assert.equal(map().hasAttribute('data-dragging'), false);
    assert.deepEqual([log.times, log.live], [[], []], 'the moment is not moved');
    m.unmount();
  }
});

test('a press outside the window brings the middle of the view under the pointer, and drags it from there', async () => {
  lanes();
  await act(async () => pointer(map(), 'pointerdown', 500));
  near(body().scrollLeft + 380, 2000);
  await act(async () => {
    pointer(dom, 'pointermove', 510);
    await frame();
  });
  near(body().scrollLeft + 380, 2040);
  await act(async () => {
    pointer(dom, 'pointermove', 5000);
    await frame();
  });
  near(body().scrollLeft, 2660, 1);
  await act(async () => pointer(dom, 'pointerup', 510));
  near(body().scrollLeft + 380, 2040);
  assert.deepEqual(log.times, [], 'no moment, nothing for the history');
});

test('Esc and a second finger put the view back; so does the map going away in the middle of a drag', async () => {
  const m = lanes();
  await scrollTo(body(), 400);
  await drag([120, 300], {}, false);
  assert.ok(body().scrollLeft > 1000);
  await act(async () => key(dom.document.body, 'keydown', 'Escape'));
  assert.equal(body().scrollLeft, 400);
  await act(async () => {
    pointer(dom, 'pointermove', 500);
    await frame();
  });
  assert.equal(body().scrollLeft, 400, 'what has ended hears nothing more');
  await act(async () => pointer(dom, 'pointerup', 500));
  await drag([120, 300], {}, false);
  const lanesBody = body();
  set({ zoom: 1 });
  assert.equal(isShown(), false);
  assert.equal(lanesBody.scrollLeft, 400);
  m.unmount();
});

test('the keys: a tenth of the view, a whole one with ⇧, both ends, and ↵ to the playhead', async () => {
  lanes();
  await press('ArrowRight');
  assert.equal(body().scrollLeft, 76);
  await press('ArrowRight', { shiftKey: true });
  assert.equal(body().scrollLeft, 836);
  await press('ArrowLeft');
  assert.equal(body().scrollLeft, 760);
  await press('End');
  assert.equal(body().scrollLeft, 2280);
  await press('ArrowRight');
  assert.equal(body().scrollLeft, 2280);
  await press('Home');
  assert.equal(body().scrollLeft, 0);
  await press('Enter');
  near(body().scrollLeft + 380, 1520, 1);
  assert.deepEqual(log.times, [], 'the timeline round it does not take them as well');
  await press('PageDown');
  assert.deepEqual(log.times, ['7 step'], 'any other key is the timeline’s');
});

test('it says what it shows when a move ends, never as it goes', async () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    lanes();
    const said = (): (string | null)[] => ['aria-valuemin', 'aria-valuenow', 'aria-valuemax', 'aria-valuetext'].map((name) => map().getAttribute(name));
    assert.equal(map().getAttribute('role'), 'slider');
    assert.equal(map().getAttribute('aria-label'), 'The whole length: press or drag to move the view');
    assert.deepEqual(said(), ['0', '0', '9.024', 'Showing 0 s to 3 s of 12 s']);
    await press('End');
    assert.deepEqual(said(), ['0', '9.024', '9.024', 'Showing 9 s to 12 s of 12 s']);
    await scrollTo(body(), 1000);
    assert.equal(said()[3], 'Showing 9 s to 12 s of 12 s');
    mock.timers.tick(179);
    assert.equal(said()[3], 'Showing 9 s to 12 s of 12 s');
    mock.timers.tick(1);
    assert.equal(said()[3], 'Showing 3.9 s to 7 s of 12 s');
    await drag([260, 300], {}, false);
    assert.equal(said()[3], 'Showing 3.9 s to 7 s of 12 s');
    await act(async () => pointer(dom, 'pointerup', 300));
    assert.equal(said()[3], 'Showing 4.6 s to 7.6 s of 12 s');
  } finally {
    mock.timers.reset();
  }
});

test('a pinch over it zooms about what is under the fingers on the map, once, and comes to rest once', async () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    lanes();
    /** The moment at a place of the lanes. */
    const at = (place: number, zoom: number): number => ((place - 12) * 12) / (760 * zoom - 24);
    // Inside the window: 40 px of the map are 160 px of the lanes, and of the view, whose middle is at 380.
    await act(async () => void wheel(map(), { deltaY: -10, ctrlKey: true, x: 40 }));
    // The lanes' own part of the sheet's width: the names, and what is docked beside them, are variables in it.
    const zoom = parseFloat(/[\d.]+(?=px\)$)/.exec(body().querySelector<HTMLElement>('.pu-timeline__sheet')!.style.width)![0]);
    near(zoom, 3040 * Math.exp(0.1), 1);
    near(at(body().scrollLeft + 160, 4 * Math.exp(0.1)), at(160, 4), 0.001);
    assert.deepEqual(log.zooms, []);
    await act(async () => mock.timers.tick(180));
    assert.equal(log.zooms.length, 1);
    // Outside it: the place is brought to the middle of the view first.
    await act(async () => void wheel(map(), { deltaY: -10, ctrlKey: true, x: 570 }));
    near(at(body().scrollLeft + 380, 4 * Math.exp(0.2)), at(570 * 4 * Math.exp(0.1), 4 * Math.exp(0.1)), 0.001);
    // Safari's own events for the same.
    const was = log.zooms.length;
    await act(async () => {
      gesture(map(), 'gesturestart', 1, 100);
      gesture(map(), 'gesturechange', 0.5, 100);
      gesture(map(), 'gestureend', 0.5, 100);
    });
    await act(async () => mock.timers.tick(180));
    assert.equal(log.zooms.length, was + 1);
    near(log.zooms.at(-1)!, 2 * Math.exp(0.2), 0.01);
    assert.deepEqual(log.times, []);
  } finally {
    mock.timers.reset();
  }
});

test('two fingers sideways move the view, once; up and down are the page’s', async () => {
  lanes();
  await act(async () => void wheel(map(), { deltaX: 40, x: 100 }));
  near(body().scrollLeft, 40);
  await act(async () => void wheel(map(), { deltaX: 3, deltaMode: 1, x: 100 }));
  near(body().scrollLeft, 88);
  // A little sideways with it, as a trackpad gives, is still up and down.
  for (const deltaX of [0, 12]) {
    let down!: WheelEvent;
    await act(async () => void (down = wheel(map(), { deltaX, deltaY: 40, x: 100 })));
    assert.equal(down.defaultPrevented, false);
    near(body().scrollLeft, 88);
  }
});

test('under a finger it holds the moment, the view with it, and goes there on a frame when let go', async () => {
  lanes();
  await drag([400], { pointerType: 'touch' }, false);
  const at = (x: number): number => ((x * 4 - 12) * 12) / 3016;
  near(log.live.at(-1)!, at(400), 0.001);
  near(body().scrollLeft + 380, 1600);
  assert.deepEqual(log.times, []);
  await act(async () => {
    pointer(dom, 'pointermove', 420, { pointerType: 'touch' });
    await frame();
  });
  near(log.live.at(-1)!, at(420), 0.001);
  await act(async () => pointer(dom, 'pointerup', 420, { pointerType: 'touch' }));
  assert.deepEqual(log.times, [`${Math.round((Math.round(at(420) * 24) / 24) * 1000) / 1000} scrub`]);
  // A second finger: two are the view, and the moment and the view are where they were.
  const [left, moment] = [body().scrollLeft, log.times.length];
  await drag([600, 640], { pointerType: 'touch' }, false);
  assert.notEqual(body().scrollLeft, left);
  await act(async () => pointer(map(), 'pointerdown', 100, { pointerType: 'touch', pointerId: 2 }));
  assert.equal(body().scrollLeft, left);
  near(log.live.at(-1)!, Math.round(at(420) * 24) / 24, 0.001);
  assert.equal(log.times.length, moment);
});

test('given up, the moment is where it began, or where the application has moved it meanwhile', async () => {
  lanes({ time: 6 });
  for (const [time, back] of [[6, 6], [9, 9]] as const) {
    await drag([400, 200], { pointerType: 'touch' }, false);
    set({ time });
    await act(async () => key(dom.document.body, 'keydown', 'Escape'));
    near(log.live.at(-1)!, back, 1e-6);
    near(parseFloat(map().querySelector<HTMLElement>('.pu-minimap__playhead')!.style.getPropertyValue('--pu-minimap-at')), ((12 + (back / 12) * 3016) / 3040) * 100, 0.01);
    assert.deepEqual(log.times, []);
  }
});

test('the bars are threads on their rows in their hues, a hidden one dimmed, and the moment a line over them', async () => {
  const m = lanes();
  const threads = m.all('.pu-minimap__spans > path');
  assert.deepEqual(threads.map((el) => [el.getAttribute('data-pu-kind-hue'), el.hasAttribute('data-dim')]), [['1', false], ['3', true]]);
  assert.equal(m.find('.pu-minimap__spans')!.closest('[aria-hidden="true"]') !== null, true);
  const line = (): number => parseFloat(m.find('.pu-minimap__playhead')!.style.getPropertyValue('--pu-minimap-at'));
  near(line(), 50, 0.01);
  await act(async () => key(m.find('.pu-timeline__ruler')!, 'keydown', 'End'));
  near(line(), 100 - (12 / 3040) * 100, 0.01);
});

test('a right click on it opens the menu of the timeline’s ruler; the zoom back at one hands the keyboard to the ruler', async () => {
  const m = lanes();
  await act(async () => void contextMenu(map(), 200, 5));
  assert.match(m.find('[role="menu"]')!.textContent!, /Timecode/);
  await act(async () => key(m.find('[role="menu"]')!, 'keydown', 'Escape'));
  await act(async () => map().focus());
  await press('!', { shiftKey: true, code: 'Digit1' });
  assert.equal(isShown(), false, '⇧ 1: the whole is in view');
  assert.ok(dom.document.activeElement === m.find('.pu-timeline__ruler'), 'never to the page’s body');
});

// ----------------------------------------------------------------------------------------------------- a film's strip

const inFilm = (options: Parameters<typeof openFilm>[0] = {}, props: MinimapProps = {}) => openFilm({ ...options, view: { ...options.view, children: h(Minimap, props) } });

test('in a ScenesView it maps the film: for one of more than twelve scenes, or while only a part is in view', () => {
  inFilm({ scenes: FILM.slice(0, 6) });
  assert.equal(isShown(), false);
  cleanup();
  inFilm({ scenes: FILM.slice(0, 13) });
  assert.equal(isShown(), true);
  cleanup();
  // Under a finger a scene is 44 px at least: twenty of them are not all in view in 760 px.
  inFilm({ scenes: FILM.slice(0, 6), view: { least: 200 } });
  assert.equal(isShown(), true);
  assert.equal(map().getAttribute('aria-disabled'), null);
});

test('the film is at its true scale, its open scene in the accent, what Find leaves out dimmed', async () => {
  const film = inFilm({ open: 'scene-10' });
  const open = film.m.find('.pu-minimap__spans > [data-tone="open"]')!;
  const [, x, w] = /^M([\d.]+) 0h([\d.]+)/.exec(open.getAttribute('d')!)!;
  const starts = FILM.slice(0, 9).reduce((sum, s) => sum + s.seconds, 0);
  near(Number(x), (starts / FILM_SECONDS) * 760, 0.5);
  near(Number(w) + 1, (FILM[9]!.seconds / FILM_SECONDS) * 760, 1);
  assert.equal(film.m.all('.pu-minimap__spans > [data-dim]').length, 0);
  const field = film.m.find<HTMLInputElement>('.pu-scenes__field')!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(dom.HTMLInputElement.prototype, 'value')!.set!.call(field, '10');
    field.dispatchEvent(new dom.Event('input', { bubbles: true }));
  });
  assert.ok(film.m.all('.pu-minimap__spans > [data-dim]').length > 0);
  assert.equal(open.hasAttribute('data-dim') || film.m.find('.pu-minimap__spans > [data-tone="open"]')!.hasAttribute('data-dim'), false);
  assert.equal(film.m.all('.pu-minimap__playhead').length, 1);
  film.change({ scenes: film.film().filter(({ id }) => id !== 'scene-10') });
  assert.equal(film.m.all('.pu-minimap__playhead').length, 0, 'the open scene is gone, and the moment with it');
});

test('its window is the scenes in view: dragged and pressed it moves the strip, what is under the pointer kept there', async () => {
  const film = inFilm({ view: { least: 100 } });
  const { scroller } = film;
  // 45 scenes of 100 px and more: about seven in view.
  near(seen().from, 0);
  assert.ok(seen().wide < 760 / 4);
  const starts = [0];
  for (const { seconds } of FILM) starts.push(starts.at(-1)! + seconds);
  const middleOf = (n: number): number => ((starts[n - 1]! + starts[n]!) / 2 / FILM_SECONDS) * 760;
  /** What a browser does after a scroll: says so, and the scenes there are drawn. */
  const told = () => act(async () => void scroller.dispatchEvent(new dom.Event('scroll')));
  await act(async () => pointer(map(), 'pointerdown', middleOf(30)));
  await told();
  near(film.at(30).middle, 380, 0.5);
  await act(async () => {
    pointer(dom, 'pointermove', middleOf(12));
    await frame();
  });
  await told();
  near(film.at(12).middle, 380, 0.5);
  await act(async () => pointer(dom, 'pointerup', middleOf(12)));
  assert.deepEqual(film.told, [], 'nothing opened, no moment, nothing for the history');
  // Inside the window: relative.
  const at = film.at(11).middle;
  await act(async () => pointer(map(), 'pointerdown', middleOf(11)));
  near(film.at(11).middle, at, 0.5);
  await act(async () => {
    pointer(dom, 'pointermove', middleOf(20));
    await frame();
  });
  await told();
  near(film.at(20).middle, at, 0.5);
  await act(async () => key(dom.document.body, 'keydown', 'Escape'));
  await told();
  near(film.at(11).middle, at, 0.5);
  await act(async () => pointer(dom, 'pointerup', 0));
  await act(async () => map().focus());
  await press('End');
  near(scroller.scrollLeft, parseFloat(film.m.find('.pu-scenes__sheet')!.style.width) - 760, 0.5);
  near(seen().from + seen().wide, 760);
});

test('a finger on it scrubs the film: the scene it is let go in opens, then the moment in it', async () => {
  const film = inFilm({ view: { least: 100 }, open: 'scene-1' });
  const second = (x: number): number => (x / 760) * FILM_SECONDS;
  await drag([400, 500], { pointerType: 'touch' }, false);
  const inputs = film.told.filter((words) => words.startsWith('film'));
  assert.equal(inputs.length, film.told.length, 'nothing is opened as it goes');
  near(parseFloat(inputs.at(-1)!.split(' ')[1]!), second(500), 0.01);
  const flag = film.m.find('.pu-scenes__flag')!;
  assert.match(flag.textContent!, /^2:00/);
  film.told.length = 0;
  await act(async () => pointer(dom, 'pointerup', 500, { pointerType: 'touch' }));
  assert.equal(film.told.length, 2);
  assert.match(film.told[0]!, /^open scene-/);
  assert.match(film.told[1]!, /^time [\d.]+ scrub$/);
  assert.match(flag.textContent!, /^2:00/, 'and it stays there');
  // Taken back, the moment is where it was.
  await drag([100, 120], { pointerType: 'touch' }, false);
  assert.match(flag.textContent!, /^2[48]\./);
  await act(async () => pointer(dom, 'pointercancel', 120, { pointerType: 'touch' }));
  assert.match(flag.textContent!, /^2:00/);
  assert.equal(film.told.filter((words) => words.startsWith('open')).length, 1);
});

test('the scenes fitting again, the keyboard goes from it to the strip; folded, there is no map', async () => {
  const film = inFilm({ scenes: FILM.slice(0, 8) });
  film.set({ least: 200 });
  await act(async () => map().focus());
  film.set({ least: 24 });
  assert.equal(isShown(), false);
  assert.ok(dom.document.activeElement === film.strip);
  film.setTimeline({ folded: true });
  assert.equal(isShown(), false);
});

// -------------------------------------------------------------------------------------------------------------- alone

test('outside both it maps what it is given, and asks for the view it is moved to', async () => {
  const asked: number[] = [];
  function Page(): JSX.Element {
    const [from, setFrom] = useState(30);
    return h(Minimap, { length: 100, spans: [{ id: 'a', from: 0, to: 40 }, { id: 'b', from: 40, to: 100 }], open: 'b', dim: ['a'], view: { from, to: from + 20 }, time: 50, onView: (next) => (asked.push(Math.round(next * 100) / 100), setFrom(next)), label: 'The year' });
  }
  const m = mount(h(Page));
  assert.equal(map().getAttribute('aria-label'), 'The year');
  near(seen().from, 228);
  near(seen().wide, 152);
  assert.deepEqual(m.all('.pu-minimap__spans > path').map((el) => [el.getAttribute('data-tone'), el.hasAttribute('data-dim')]), [['a', true], ['b', false], ['open', false]]);
  await drag([300, 376]);
  assert.deepEqual(asked, [40]);
  near(seen().from, 304);
  await press('ArrowLeft', { shiftKey: true });
  await press('End');
  await press('Enter');
  assert.deepEqual(asked, [40, 20, 80, 40]);
  await act(async () => void wheel(map(), { deltaX: 76, x: 100 }));
  near(asked.at(-1)!, 42);
  assert.equal(wheel(map(), { deltaY: 10, ctrlKey: true }).defaultPrevented, true, 'a pinch over it never zooms the page');
  // A finger has no moment to hold: it moves the view.
  await drag([700], { pointerType: 'touch' });
  near(asked.at(-1)!, 80);
  assert.equal(contextMenu(map()).defaultPrevented, true);
});

test('with no view it is the whole, with no moment no line; a length that is none is not drawn', () => {
  const clock = createClock({ length: 10, fps: 24 });
  const m = mount(h('div', null, h(Minimap, { key: 'a', length: 10 }), h(Minimap, { key: 'b', length: 0 }), h(Minimap, { key: 'c', length: NaN }), h(Minimap, { key: 'd', length: 10, clock, show: 'long' }), h(Minimap, { key: 'e', length: 10, view: { from: 2, to: 4 }, show: 'zoomed' })));
  assert.equal(m.all('.pu-minimap').length, 2);
  assert.equal(m.all('.pu-minimap__playhead').length, 0);
  assert.equal(map().getAttribute('aria-disabled'), 'true');
});

test('hidden by the page the map is not drawn again, for a width that nobody sees', async () => {
  const page = hiding('pu-minimap', 900);
  try {
    const m = mount(h(Minimap, { length: 10, spans: [{ id: 'a', from: 0, to: 4 }, { id: 'b', from: 4, to: 10 }] }));
    const drawn = (): string => m.find('.pu-minimap__spans')!.getAttribute('viewBox')!;
    assert.equal(drawn(), '0 0 900 8');
    await page.to(0);
    assert.equal(drawn(), '0 0 900 8');
    await page.to(600);
    assert.equal(drawn(), '0 0 600 8');
  } finally {
    page.stop();
  }
});

test('a clock moves the line outside React; one of another clock stops being heard', async () => {
  const [a, b] = [createClock({ length: 10, fps: 25 }), createClock({ length: 10, fps: 25, at: 5 })];
  let drawn = 0;
  const Page = ({ clock }: { clock: typeof a }): JSX.Element => {
    drawn += 1;
    return h(Minimap, { length: 10, clock });
  };
  const m = mount(h(Page, { clock: a }));
  const line = (): string => m.find('.pu-minimap__playhead')!.style.getPropertyValue('--pu-minimap-at');
  assert.equal(line(), '0%');
  a.seek(2);
  assert.equal(line(), '20%');
  assert.equal(drawn, 1);
  m.render(h(Page, { clock: b }));
  assert.equal(line(), '50%');
  a.seek(4);
  assert.equal(line(), '50%');
});

test('a server draws it in place; the browser takes it over without a word', async () => {
  const page = h(Minimap, { length: 100, spans: [{ id: 'a', from: 0, to: 100 }], view: { from: 25, to: 50 }, time: 50 });
  const html = renderToString(page);
  assert.match(html, /--pu-minimap-from:25%/);
  assert.match(html, /--pu-minimap-width:25%/);
  assert.match(html, /aria-valuetext="Showing 25 s to 50 s of 1:40"/);
  assert.match(html, /--pu-minimap-at:50%/);
  const { hydrateRoot } = await import('react-dom/client');
  const host = dom.document.createElement('div');
  host.innerHTML = html;
  dom.document.body.append(host);
  const errors: unknown[] = [];
  const was = console.error;
  console.error = (...words: unknown[]) => void errors.push(words[0]);
  try {
    const root = await act(async () => hydrateRoot(host, page, { onRecoverableError: (error) => void errors.push(String(error)) }));
    assert.deepEqual(errors, []);
    await act(async () => root.unmount());
  } finally {
    console.error = was;
    host.remove();
  }
});
