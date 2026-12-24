// A part in place of the Timeline's rows alone, as one that wants to draw in their lanes sees it: under the ruler and
// the playhead, at the lanes' one zoom and scroll, given as a child or wrapped in a part of the consumer's; what
// happens in it is its own to hear, no key acts on rows nobody sees, and it may dock something of its own at the start
// of the lanes without a moment moving on the screen. The rows return as they were left.
import { contextMenu, dom, drawAt, frame, key, pointer, wheel } from './dom.test-helper.ts';
import { cleanup, mount } from './render.test-helper.ts';
import { withTimers } from './scenes.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, cloneElement, createElement as h, isValidElement, useContext, useRef, useState, type JSX, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { renderToString } from 'react-dom/server';
import { ContextMenuProvider, defineMenus } from './context-menu.ts';
import { useBrowserLayoutEffect } from './parts.ts';
import { Timeline, type TimelineProps, type TimelineRow } from './timeline.ts';
import { PlaceContext, useTimeline, type TimelineShared } from './timeline-context.ts';

afterEach(cleanup);

const ROWS: TimelineRow[] = [
  { kind: 'bar', id: 'title', name: 'Title', from: 0, to: 4 },
  { kind: 'track', id: 'size', name: 'Size', depth: 1, keys: [{ id: 'a', t: 1, v: 0, ease: 'linear' }, { id: 'b', t: 2, v: 1, ease: 'linear' }] },
];
/** Eight rooms of 760 px for 4 s, 12 px in at each end: where a moment stands along the lanes. */
const xAt = (t: number, zoom = 8): number => 12 + (t * (760 * zoom - 24)) / 4;

type Log = { keys: string[]; chosen: string[][]; times: [number, string][]; zoom: number[]; tl: TimelineShared | null; places: string[]; heard: number; from: (string | null)[] };
const nothing = (): Log => ({ keys: [], chosen: [], times: [], zoom: [], tl: null, places: [], heard: 0, from: [] });
const log: Log = nothing();

/** The least a part does there: a key that has a tab stop, and a key and a name with every attribute the Timeline's own have. */
function Chart(): JSX.Element {
  const tl = useTimeline()!;
  log.tl = tl;
  const own = useRef<HTMLElement | null>(null);
  log.places.push(String(useContext(PlaceContext)));
  useBrowserLayoutEffect(() => tl.lanes.listen(() => void (log.heard += 1)), [tl.lanes]);
  useBrowserLayoutEffect(
    () =>
      tl.takeKeyboard((key) => {
        log.from.push(key);
        return own.current;
      }),
    [],
  );
  return h(
    'div',
    { className: 'chart' },
    h('i', { ref: own, 'data-pu-key': 'a', className: 'chart-key', tabIndex: 0, 'aria-label': 'Its own' }),
    h('i', { 'data-pu-key': 'b', 'data-row': 'size', className: 'chart-twin', tabIndex: -1, 'aria-label': 'As a row’s' }),
    h('i', { 'data-pu-name': 'title', className: 'chart-name', tabIndex: -1, 'aria-label': 'A name' }),
  );
}
const InRows = Object.assign(Chart, { timelinePlace: 'rows' as const });
/** A part of the consumer's round one: the Timeline is told by the part itself, once it is mounted. */
function Wrapped(): JSX.Element {
  const tl = useTimeline()!;
  const [place, setPlace] = useState<HTMLElement | null>(null);
  useBrowserLayoutEffect(() => tl.takeRows(setPlace), [tl.takeRows]);
  return h('section', { 'data-given': place ? '' : undefined }, place ? createPortal(h(Chart), place) : null);
}

let show: (part: ReactNode) => void;
let set: (props: Partial<TimelineProps>) => void;
function open(part: ReactNode, extra: Partial<TimelineProps> = {}, round: (page: JSX.Element) => ReactNode = (page) => page) {
  Object.assign(log, nothing());
  function Page(): JSX.Element {
    const [on, setOn] = useState<ReactNode>(part);
    const [more, setMore] = useState<Partial<TimelineProps>>(extra);
    const [time, setTime] = useState(extra.time ?? 0);
    show = setOn;
    set = (next) => setMore((was) => ({ ...was, ...next }));
    const props: TimelineProps = {
      length: 4,
      fps: 24,
      rows: ROWS,
      defaultZoom: 8,
      defaultSelected: ['b'],
      onSelect: (ids) => void log.chosen.push(ids),
      onZoom: (z) => void log.zoom.push(z),
      onKeysCommit: (c) => void log.keys.push(c.label),
      onKeysCancel: () => void log.keys.push('cancelled'),
      ...more,
      time,
      onTime: (t, how) => {
        log.times.push([t, how]);
        setTime(t);
      },
    };
    return h(Timeline, props, h(Timeline.Ruler, { key: 'r' }), h(Timeline.Playhead, { key: 'p' }), isValidElement(on) ? cloneElement(on, { key: 'v' }) : null);
  }
  return mount(h('div', null, round(h(Page))));
}
const body = (): HTMLElement => dom.document.querySelector<HTMLElement>('.pu-timeline__body')!;
const scrollTo = (x: number, y = 0) =>
  act(async () => {
    Object.assign(body(), { scrollLeft: x, scrollTop: y });
    body().dispatchEvent(new dom.Event('scroll'));
  });
const press = (el: Element, name: string, keys: KeyboardEventInit = {}) => act(async () => key(el, 'keydown', name, keys));
/** Where a moment stands on the screen, from the timeline's left edge: past the names (200 px) and what is docked. */
const screenX = (t: number, zoom = 8): number => 200 + (parseFloat(dom.document.querySelector<HTMLElement>('.pu-timeline')!.style.getPropertyValue('--pu-timeline-dock')) || 0) + xAt(t, zoom) - body().scrollLeft;

test('a part in the rows’ place stands under the ruler and the playhead, given as a child or wrapped; the rows return when it goes', async () => {
  for (const part of [h(InRows), h(Wrapped)]) {
    const m = open(part);
    assert.equal(m.all('.pu-timeline__sheet > .pu-timeline__part .chart').length, 1, 'in the lanes');
    assert.equal(m.all('[role="treegrid"]').length, 0, 'in place of the rows');
    assert.equal(m.all('.pu-timeline__ruler').length, 1);
    assert.equal(m.all('.pu-timeline__overlay .pu-timeline__playhead').length, 1);
    assert.equal(m.all('.pu-timeline__corner').length, 1);
    await act(async () => show(null));
    assert.equal(m.all('.chart, .pu-timeline__part').length, 0);
    assert.equal(m.all('[role="treegrid"]').length, 1);
    m.unmount();
  }
});

test('a part that is a child is known from the first drawing, on a server too, and is told where it is drawn', () => {
  const page = (child: ReactNode): string => renderToString(h(Timeline, { length: 4, fps: 24, time: 0, rows: ROWS, onTime: () => {} }, h(Timeline.Ruler, { key: 'r' }), child));
  assert.match(page(h(InRows, { key: 'v' })), /pu-timeline__ruler.*pu-timeline__part.*class="chart"/);
  assert.doesNotMatch(page(h(InRows, { key: 'v' })), /treegrid/);
  open(h(InRows));
  assert.deepEqual([...new Set(log.places)], ['rows']);
});

test('folded there are no lanes: a part that asked for the place is told it is gone, and is given it again', async () => {
  const m = open(h(Wrapped), { folded: true });
  assert.equal(m.all('.chart, .pu-timeline__part').length, 0);
  assert.equal(m.all('section[data-given]').length, 0);
  await act(async () => set({ folded: false }));
  assert.equal(m.all('.pu-timeline__part .chart').length, 1);
  await act(async () => set({ folded: true }));
  assert.equal(m.all('.chart').length, 0);
});

test('under a finger the rows stay, and the part draws nothing', async () => {
  const m = open(h(InRows));
  m.find('.pu-timeline')!.style.setProperty('--pu-touch-only', 'block');
  await act(async () => set({ look: 'blocks' }));
  assert.equal(m.all('.chart, .pu-timeline__part').length, 0);
  assert.equal(m.all('[role="treegrid"]').length, 1);
});

test('one zoom and one scroll for the rows and for a part in their place: neither moves when one gives way to the other', async () => {
  const m = open(null, { defaultZoom: 4, time: 2 });
  await scrollTo(900);
  const at = screenX(2, 4);
  const lanes = body();
  await act(async () => show(h(InRows)));
  assert.equal(lanes === body(), true, 'the very same lanes');
  assert.equal(screenX(2, 4), at);
  assert.equal(m.find('.pu-timeline__readout')!.textContent, '400%');
  await act(async () => void wheel(m.find('.chart')!, { ctrlKey: true, deltaY: -30, x: 500, y: 60 }));
  await act(async () => m.find<HTMLButtonElement>('button[aria-label="Zoom out"]')!.click());
  await act(async () => m.find<HTMLButtonElement>('.pu-timeline__readout')!.click());
  assert.deepEqual(log.zoom.slice(-1), [1], 'the head’s zoom is the lanes’');
  assert.equal(m.find('.pu-timeline__snap') === null, false, 'and so is its switch for snapping');
  assert.equal(log.tl!.snapping, true);
  await act(async () => log.tl!.setSnapping(false));
  assert.equal(log.tl!.snapping, false);
  assert.equal(m.find('.pu-timeline__snap')!.getAttribute('aria-pressed'), 'false');
});

test('keys that act on rows do nothing while a part stands in their place; the moment’s and the zoom’s do', async () => {
  const m = open(h(InRows));
  const own = m.find('.chart-key')!;
  for (const [name, keys] of [['Backspace', {}], ['k', {}], ['d', { metaKey: true }], ['F9', {}], ['a', { metaKey: true }], ['Escape', {}], ['Enter', {}], ['.', {}]] as const) await press(own, name, keys);
  assert.deepEqual([log.keys, log.chosen, log.times], [[], [], []], 'the chosen key is not deleted, eased or let go unseen');
  await press(own, 'ArrowRight');
  await press(own, 'End');
  await press(own, '!', { shiftKey: true, code: 'Digit1' });
  assert.deepEqual(log.times, [[1 / 24, 'step'], [4, 'jump']]);
  assert.deepEqual(log.zoom, [1]);
});

test('a press, a double press, a right click and a rest on what is the part’s are not the rows’, though a key of theirs has the same name', async () => {
  const m = open(h(InRows));
  const own = m.find('.chart-key')!;
  await act(async () => pointer(own, 'pointerdown', 400));
  for (const x of [430, 470]) {
    await act(async () => {
      pointer(dom, 'pointermove', x);
      await frame();
    });
  }
  await act(async () => pointer(dom, 'pointerup', 470));
  for (const name of ['.chart-key', '.chart-twin', '.chart-name']) {
    await act(async () => void m.find(name)!.dispatchEvent(new dom.MouseEvent('click', { bubbles: true, altKey: true, detail: 1 })));
    await act(async () => void m.find(name)!.dispatchEvent(new dom.MouseEvent('dblclick', { bubbles: true })));
  }
  assert.deepEqual([log.keys, log.chosen], [[], []]);
  assert.equal(dom.document.querySelectorAll('[role="dialog"], [role="menu"]').length, 0);
  let kept = true;
  await act(async () => void (kept = !contextMenu(own).defaultPrevented));
  assert.equal(kept, false, 'never the browser’s menu');
  assert.equal(dom.document.querySelectorAll('[role="menu"]').length, 0, 'nor one of the rows’');
});

test('a rest on a key of the part’s says nothing of the row’s that has its name', () =>
  withTimers(async (tick) => {
    const rest = async (el: Element): Promise<number> => {
      await act(async () => void el.dispatchEvent(new dom.PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse', pointerId: 1 })));
      await tick(500);
      return dom.document.querySelectorAll('[role="tooltip"]').length;
    };
    const m = open(null);
    assert.equal(await rest(m.find('[data-pu-key="b"]')!), 1);
    m.unmount();
    const part = open(h(InRows));
    for (const name of ['.chart-key', '.chart-twin']) assert.equal(await rest(part.find(name)!), 0, name);
  }));

test('a hold on the part, and ⇧ F10, go by to what is round the Timeline where the part has no menu', () =>
  withTimers(async (tick) => {
    const registry = defineMenus({ commands: { page: { label: 'Of the page', run: () => {} } }, menus: { window: ['page'] }, window: 'window' });
    const menus = (): (string | null)[] => [...dom.document.querySelectorAll('[role^="menuitem"]')].map((el) => el.textContent);
    for (const name of ['.chart-key', '.chart-twin']) {
      const m = open(h(InRows), {}, (page) => h(ContextMenuProvider, { registry, children: page }));
      const on = m.find<HTMLElement>(name)!;
      await act(async () => pointer(on, 'pointerdown', 400, { pointerType: 'touch', pointerId: 5 }));
      await tick(460);
      await act(async () => pointer(on, 'pointerup', 400, { pointerType: 'touch', pointerId: 5 }));
      assert.deepEqual(menus(), ['Of the page'], name);
      await act(async () => key(dom.document.activeElement!, 'keydown', 'Escape'));
      m.unmount();
    }
    const m = open(h(InRows));
    const twin = m.find<HTMLElement>('.chart-twin')!;
    let taken = true;
    const heard = (event: KeyboardEvent): void => void (taken = event.defaultPrevented);
    dom.addEventListener('keydown', heard);
    await act(async () => twin.focus());
    await press(twin, 'F10', { shiftKey: true });
    dom.removeEventListener('keydown', heard);
    assert.equal(taken, false);
  }));

test('an arrow on a name in the part moves the playhead, as anywhere: it opens and closes no row', async () => {
  const opened: string[] = [];
  const m = open(h(InRows), { time: 1, onOpen: (id) => void opened.push(id) });
  const name = m.find<HTMLElement>('.chart-name')!;
  await act(async () => name.focus());
  await press(name, 'ArrowLeft');
  await press(name, 'ArrowRight');
  assert.deepEqual([opened, log.times.map(([t]) => Math.round(t * 24))], [[], [23, 24]]);
});

test('rows that are back are marked while they scroll, as they were before', async () => {
  const m = open(h(InRows));
  await act(async () => show(null));
  await scrollTo(0, 10);
  assert.equal(m.find('.pu-timeline__rows')!.hasAttribute('data-scrolling'), true);
});

test('the head’s tools act on rows: they go with them, and the switches of the lanes stay', async () => {
  const m = open(null);
  const tools = () => m.all('.pu-timeline__toolrow button').length;
  assert.ok(tools() >= 3);
  await act(async () => show(h(InRows)));
  assert.equal(tools(), 0);
  assert.equal(m.all('.pu-timeline__snap').length, 1);
  assert.equal(m.all('.pu-timeline__zoom').length, 2);
});

test('a key dragged as a part takes the rows’ place: the drag is cancelled; the playhead’s own goes on', async () => {
  const m = open(null, { defaultZoom: 1 });
  await act(async () => pointer(m.find('[data-pu-key="b"]')!, 'pointerdown', 400));
  for (const x of [420, 460]) {
    await act(async () => {
      pointer(dom, 'pointermove', x);
      await frame();
    });
  }
  await act(async () => show(h(InRows)));
  await act(async () => pointer(dom, 'pointerup', 460));
  assert.deepEqual(log.keys, ['cancelled']);
  await act(async () => show(null));
  await act(async () => pointer(m.find('[data-pu-ruler]')!, 'pointerdown', 212 + 184));
  await act(async () => show(h(InRows)));
  await act(async () => {
    pointer(dom, 'pointermove', 212 + 368);
    await frame();
  });
  await act(async () => pointer(dom, 'pointerup', 212 + 368));
  assert.deepEqual(log.times.at(-1), [2, 'scrub'], 'the ruler has not gone: neither has what holds it');
});

test('a key held down on a keyframe as a part takes the rows’ place: what it has stepped is one commit, there and then', async () => {
  const m = open(null);
  const own = m.find<HTMLElement>('[data-pu-key="b"]')!;
  await act(async () => own.focus());
  await press(own, 'ArrowRight');
  await press(own, 'ArrowRight', { repeat: true });
  assert.deepEqual(log.keys, []);
  await act(async () => show(h(InRows)));
  assert.equal(log.keys.length, 1);
  await act(async () => key(dom.document.activeElement!, 'keyup', 'ArrowRight'));
  assert.equal(log.keys.length, 1);
});

test('the keyboard goes with what is in the lanes: from a row to the part, and back to the key it was on there', async () => {
  for (const part of [h(InRows), h(Wrapped)]) {
    const m = open(null);
    await act(async () => m.find<HTMLElement>('[data-pu-key="b"]')!.focus());
    await act(async () => show(part));
    assert.deepEqual(log.from, ['b'], 'the part is told which key it was on');
    assert.ok(m.find('.chart-key') === dom.document.activeElement);
    await act(async () => {
      show(null);
      await frame();
    });
    assert.equal(dom.document.activeElement?.getAttribute('data-pu-key'), 'a', 'the part’s own key is a row’s too');
    assert.equal(dom.document.activeElement?.closest('[role="treegrid"]') !== null, true);
    m.unmount();
  }
});

test('a keyboard that is elsewhere on the page stays there when a part takes the rows’ place, and when they return', async () => {
  const m = open(null);
  const outside = dom.document.body.appendChild(dom.document.createElement('button'));
  try {
    await act(async () => m.find<HTMLElement>('[data-pu-key="b"]')!.focus());
    await act(async () => outside.focus());
    await act(async () => show(h(InRows)));
    assert.deepEqual(log.from, []);
    await act(async () => {
      show(null);
      await frame();
    });
    assert.ok(dom.document.activeElement === outside);
  } finally {
    outside.remove();
  }
});

test('the rows return as far down as they were, and the lanes where the part left them', async () => {
  open(null);
  await scrollTo(300, 14);
  await act(async () => show(h(InRows)));
  // What a browser does with nothing to scroll down to.
  await scrollTo(700, 0);
  await act(async () => show(null));
  assert.deepEqual([body().scrollLeft, body().scrollTop], [700, 14]);
  // By way of a view of its own too.
  const View = Object.assign(() => h('div', { className: 'view' }), { timelinePlace: 'view' as const });
  await act(async () => show(h(InRows)));
  await scrollTo(700, 0);
  await act(async () => show(h(View)));
  await act(async () => show(null));
  assert.equal(body().scrollTop, 14);
});

test('what a part docks at the start of the lanes moves no moment on the screen, and is no part of what they show', async () => {
  const m = open(h(InRows), { time: 1 });
  const root = m.find('.pu-timeline')!;
  drawAt(body(), 1, 960, 240);
  await scrollTo(1000);
  const [at, room, width, heard] = [screenX(1), log.tl!.lanes.room(), log.tl!.lanes.width(), log.heard];
  await act(async () => log.tl!.lanes.dock(236));
  assert.equal(root.style.getPropertyValue('--pu-timeline-dock'), '236px');
  assert.equal(screenX(1), at, 'the moment stands where it was');
  assert.deepEqual([log.tl!.lanes.room(), log.tl!.lanes.width(), log.tl!.lanes.start()], [room - 236, width, 1236], 'the same scale, that much less of it in view');
  assert.ok(log.heard > heard, 'whoever maps the lanes hears of it');
  // A pinch over the lanes is still about the fingers: 700 px into the timeline, 264 px past what is docked.
  const under = (1236 + 700 - 436 - 12) / (xAt(1) - 12);
  await act(async () => void wheel(m.find('.chart')!, { ctrlKey: true, deltaY: 30, x: 700, y: 60 }));
  const zoom = 8 * Math.exp(-0.3);
  assert.ok(Math.abs(screenX(under, zoom) - 700) < 0.5, `${screenX(under, zoom)}`);
  await act(async () => log.tl!.lanes.fit());
  await act(async () => log.tl!.lanes.dock(0));
  assert.equal(body().scrollLeft, 0);
});

test('a pinch over what is docked is about the playhead, as over the names; whoever zooms by a place of the lanes keeps that place', async () => {
  const m = open(h(InRows), { time: 1 });
  drawAt(body(), 1, 960, 240);
  await act(async () => log.tl!.lanes.dock(236));
  await scrollTo(1236);
  const playhead = screenX(1);
  await act(async () => void wheel(m.find('.chart')!, { ctrlKey: true, deltaY: 30, x: 300, y: 60 }));
  const zoom = 8 * Math.exp(-0.3);
  assert.ok(Math.abs(screenX(1, zoom) - playhead) < 0.5, `${screenX(1, zoom)} for ${playhead}`);
  // 300 px into what is seen of the lanes, as a map of them asks.
  const place = log.tl!.lanes.start() + 300;
  const moment = ((place - 12) * 4) / (760 * zoom - 24);
  await act(async () => log.tl!.lanes.zoomBy(1.25, place));
  assert.ok(Math.abs(screenX(moment, zoom * 1.25) - (200 + 236 + 300)) < 0.5, `${screenX(moment, zoom * 1.25)}`);
});

test('with something docked the ruler and a mouse at rest read the moment that stands there, and none over what is docked, over the names, or in a drag', async () => {
  const m = open(h(InRows), { defaultZoom: 2 });
  const root = m.find<HTMLElement>('.pu-timeline')!;
  const sheet = m.find<HTMLElement>('.pu-timeline__sheet')!;
  await act(async () => log.tl!.lanes.dock(236));
  await scrollTo(500);
  // The sheet stands as far back as the lanes have scrolled.
  sheet.getBoundingClientRect = () => ({ left: -body().scrollLeft, top: 0, right: 0, bottom: 0, width: 0, height: 0, x: 0, y: 0, toJSON() {} }) as DOMRect;
  const peek = async (x: number, buttons = 0): Promise<number | null> => {
    await act(async () => void sheet.dispatchEvent(new dom.PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse', pointerId: 1, buttons, clientX: x, clientY: 60 })));
    return root.hasAttribute('data-peek') ? parseFloat(root.querySelector<HTMLElement>('.pu-timeline__peek')!.style.getPropertyValue('--pu-timeline-peek')) : null;
  };
  assert.deepEqual([await peek(100), await peek(300), await peek(436 + 100)], [null, null, 600]);
  assert.equal(await peek(436 + 140, 1), null, 'nor under one that drags something of the part');
  assert.equal(await peek(436 + 140), 640);
  await act(async () => pointer(m.find('[data-pu-ruler]')!, 'pointerdown', 436 + 12 + xAt(2, 2) - 12 - 500));
  await act(async () => pointer(dom, 'pointerup', 436 + xAt(2, 2) - 500));
  assert.equal(log.times.at(-1)![0], 2);
});

test('a playhead the docked part would cover comes out beside it; one that was out of view stays out', async () => {
  open(h(InRows), { time: 0 });
  await act(async () => log.tl!.lanes.dock(236));
  assert.equal(body().scrollLeft, 0, 'the whole start beside it');
  assert.equal(screenX(0), 200 + 236 + 12);
  await act(async () => log.tl!.lanes.dock(0));
  await scrollTo(500);
  await act(async () => log.tl!.lanes.dock(236));
  assert.equal(body().scrollLeft, 736);
  await act(async () => log.tl!.lanes.dock(0));
  assert.equal(body().scrollLeft, 500);
});

test('lanes that stood at their beginning stand there still beside what is docked, wherever the playhead is', async () => {
  open(h(InRows), { time: 2 });
  await act(async () => log.tl!.lanes.dock(236));
  assert.equal(body().scrollLeft, 0);
  assert.equal(screenX(0), 200 + 236 + 12);
  await act(async () => log.tl!.lanes.dock(300));
  assert.equal(body().scrollLeft, 0, 'the part grown wider');
  await act(async () => log.tl!.lanes.dock(0));
  assert.equal(body().scrollLeft, 0);
});

test('lanes left with something docked stand at the same moment when another view has stood in their place', async () => {
  const View = Object.assign(() => h('div', { className: 'view' }), { timelinePlace: 'view' as const });
  const Docked = Object.assign(
    function Docked(): JSX.Element {
      const tl = useTimeline()!;
      useBrowserLayoutEffect(() => {
        tl.lanes.dock(236);
        return () => tl.lanes.dock(0);
      }, [tl.lanes]);
      return h('div', { className: 'docked' });
    },
    { timelinePlace: 'rows' as const },
  );
  open(h(Docked), { time: 1 });
  await scrollTo(1100);
  const at = screenX(1);
  await act(async () => show(h(View)));
  await act(async () => show(null));
  assert.equal(screenX(1), at, 'the rows, with nothing docked');
  await act(async () => show(h(View)));
  await act(async () => show(h(Docked)));
  assert.equal(screenX(1), at, 'and the part again');
});
