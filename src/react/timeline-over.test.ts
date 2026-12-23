// A part over the lanes, as one that maps them sees them: it stands over the ruler while there are lanes, and reads
// and moves what is in view outside React, at rest, as they scroll and as they zoom.
import { contextMenu, dom, frame, key, wheel } from './dom.test-helper.ts';
import { cleanup, mount } from './render.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useState, type JSX } from 'react';
import { renderToString } from 'react-dom/server';
import { useBrowserLayoutEffect } from './parts.ts';
import { Timeline, type TimelineProps, type TimelineRow } from './timeline.ts';
import { useTimeline, type TimelineLanes } from './timeline-context.ts';

afterEach(cleanup);

const ROWS: TimelineRow[] = [{ kind: 'bar', id: 'title', name: 'Title', from: 0, to: 4 }];
const log = { heard: 0, drawn: 0, lanes: null as TimelineLanes | null, zoom: [] as number[] };

const Over = Object.assign(
  function Over(): JSX.Element {
    const { lanes } = useTimeline()!;
    log.lanes = lanes;
    log.drawn += 1;
    useBrowserLayoutEffect(() => lanes.listen(() => void (log.heard += 1)), [lanes]);
    return h('div', { className: 'over', tabIndex: 0, 'data-pu-strip': '' });
  },
  { timelinePlace: 'over' as const },
);
const View = Object.assign(() => h('div', { className: 'view' }), { timelinePlace: 'view' as const });

let set: (props: Partial<TimelineProps>) => void;
function open(extra: Partial<TimelineProps> = {}, view = false) {
  Object.assign(log, { heard: 0, drawn: 0, lanes: null, zoom: [] });
  function Page(): JSX.Element {
    const [more, setMore] = useState(extra);
    set = (next) => setMore((was) => ({ ...was, ...next }));
    const props: TimelineProps = { length: 4, fps: 24, time: 0, rows: ROWS, defaultZoom: 2, onTime: () => {}, onZoom: (z) => void log.zoom.push(z), ...more };
    return h(Timeline, props, h(Timeline.Ruler, { key: 'r' }), h(Timeline.Playhead, { key: 'p' }), h(Over, { key: 'o' }), view ? h(View, { key: 'v' }) : null);
  }
  return mount(h(Page));
}
const body = (): HTMLElement => dom.document.querySelector<HTMLElement>('.pu-timeline__body')!;
const scrollTo = (left: number): void => {
  body().scrollLeft = left;
  body().dispatchEvent(new dom.Event('scroll'));
};

test('a part over the lanes stands over the ruler, on a server too, and only while there are lanes', async () => {
  const m = open();
  const over = m.find('.over')!;
  const ruler = m.find('.pu-timeline__ruler')!;
  assert.ok(over.compareDocumentPosition(ruler) & 4, 'before the ruler');
  assert.ok(!over.closest('.pu-timeline__frame'), 'outside what scrolls');
  await act(async () => set({ folded: true }));
  assert.equal(m.all('.over, .pu-timeline__over').length, 0, 'folded, no lanes to map');
  await act(async () => set({ folded: false }));
  assert.equal(m.all('.over').length, 1);
  m.unmount();
  const both = open({}, true);
  assert.equal(both.all('.view').length, 1);
  assert.equal(both.all('.over, .pu-timeline__over').length, 0, 'nor while a view stands in their place');
  assert.match(renderToString(h(Timeline, { length: 4, fps: 24, time: 0, rows: ROWS, onTime: () => {} }, h(Timeline.Ruler, { key: 'r' }), h(Over, { key: 'o' }))), /class="over".*pu-timeline__ruler/);
});

test('it reads the lanes in view and hears each scroll of them, with nothing drawn by React', async () => {
  open();
  const lanes = log.lanes!;
  assert.deepEqual([lanes.start(), lanes.room(), lanes.width()], [0, 760, 1520]);
  Object.assign(log, { heard: 0, drawn: 0 });
  scrollTo(300);
  assert.deepEqual([lanes.start(), log.heard, log.drawn], [300, 1, 0]);
  lanes.go(420);
  assert.equal(body().scrollLeft, 420);
  lanes.go(-5);
  assert.equal(body().scrollLeft, 0);
  await act(async () => set({ zoom: 4 }));
  assert.equal(lanes.width(), 3040);
  assert.ok(log.heard > 1, 'heard where another zoom comes to rest');
});

test('a zoom through it holds a place of the lanes where it is in the view, is heard as it goes and kept once', async () => {
  open();
  const lanes = log.lanes!;
  lanes.go(200);
  const about = 500;
  /** The moment at a place of the lanes. */
  const at = (place: number): number => ((place - 12) * 4) / (lanes.width() - 24);
  const was = at(about);
  Object.assign(log, { heard: 0, drawn: 0 });
  await act(async () => lanes.zoomBy(1.5, about));
  assert.equal(lanes.width(), 2280);
  assert.ok(Math.abs(at(lanes.start() + (about - 200)) - was) < 1e-9, 'the same moment at the same place of the view');
  assert.deepEqual([log.heard, log.drawn, log.zoom.length], [1, 0, 0], 'outside React');
  await act(async () => lanes.rest());
  assert.deepEqual(log.zoom, [3]);
  assert.equal(lanes.width(), 2280);
  assert.equal(log.drawn, 1);
});

test('a pinch over it is the timeline’s; a right click and ⇧ F10 on it open the ruler’s menu', async () => {
  const m = open();
  const over = m.find('.over')!;
  await act(async () => void wheel(over, { deltaY: -20, ctrlKey: true, x: 300, y: 5 }));
  assert.ok(log.lanes!.width() > 1520);
  await act(async () => void contextMenu(over, 300, 5));
  assert.match(m.find('[role="menu"]')!.textContent!, /Timecode/);
  await act(async () => key(m.find('[role="menu"]')!, 'keydown', 'Escape'));
  await act(async () => frame());
  assert.equal(m.all('[role="menu"]').length, 0);
  await act(async () => key(over, 'keydown', 'F10', { shiftKey: true }));
  assert.match(m.find('[role="menu"]')!.textContent!, /Timecode/);
});
