// The Timeline over a small DOM: its rows and parts, the grid's names and roles, a key drag as inputs and one commit
// (Esc cancels, a drag back commits nothing, a key landing on another replaces it), snapping, ⌥ stretching, a scrub
// with no React render between the press and the release, the keys of the key table, the popover, the menus, virtual
// rows, and nothing left behind at rest or after unmounting mid-gesture.
import { dom, frame, implicitCapture, key, pointer, wheel } from './dom.test-helper.ts';
import { cleanup, mount, watchListeners } from './render.test-helper.ts';
import { withTimers } from './scenes.test-helper.ts';
import { withoutAWord } from './server.test-helper.ts';
import { afterEach, test } from 'node:test';
import { readFileSync } from 'node:fs';
import { context, resolve, SCOPES } from '../../scripts/styles/contrast.ts';
import { loadSheets } from '../../scripts/styles/css.ts';
import assert from 'node:assert/strict';
import { act, createElement as h, Profiler, useState, type ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { applyMoves } from '../time/moves.ts';
import type { KeyMove } from '../time/types.ts';
import { Timeline, type TimelineProps, type TimelineRow } from './timeline.ts';
import { typeInto } from './consumers.test-helper.ts';
import { useHistory } from './use-history.ts';
import { MessagesProvider } from './messages-provider.ts';
import { Popover } from './popover.ts';
import { useTimeline, type BarSpan, type TimelineShared, type TrackRow } from './timeline-context.ts';
import type { Commit } from './types.ts';

afterEach(cleanup);

const LENGTH = 4;
const FPS = 24;
/** The lanes in this small DOM: the column of names is 200 px, the lanes 760 px wide, 12 px kept at each end. */
const PPS = (760 - 24) / LENGTH;
const xAt = (t: number): number => 200 + 12 + t * PPS;
const onFrame = (t: number): number => Math.round(t * FPS) / FPS;

export const ROWS: TimelineRow[] = [
  { kind: 'bar', id: 'title', name: 'Title', hue: 1, from: 0.5, to: 3, open: true },
  {
    kind: 'track',
    id: 'opacity',
    name: 'Opacity',
    depth: 1,
    unit: '%',
    keys: [
      { id: 'a', t: 0.5, v: 0, ease: 'linear' },
      { id: 'b', t: 1, v: 100, ease: 'out' },
      { id: 'c', t: 2, v: 50, ease: 'hold' },
    ],
  },
  { kind: 'track', id: 'size', name: 'Size', depth: 1, keys: [{ id: 'd', t: 1.5, v: 10, ease: 'spring(0.6, 0.3)' }, { id: 'e', t: 3, v: 20, ease: 'wobble(2)' }] },
  { kind: 'bar', id: 'shape', name: 'Shape', hue: 3, from: 1, to: 2, locked: true },
];

type Log = { inputs: KeyMove[][]; commits: Commit<readonly KeyMove[]>[]; cancels: number; bars: Commit<BarSpan>[]; times: [number, string][]; renders: number; selected: string[][] };

function harness(extra: Partial<TimelineProps> = {}, children?: ReactNode, rows0: TimelineRow[] = ROWS) {
  const log: Log = { inputs: [], commits: [], cancels: 0, bars: [], times: [], renders: 0, selected: [] };
  let n = 0;
  function Harness() {
    const [rows, setRows] = useState<readonly TimelineRow[]>(rows0);
    const [selected, setSelected] = useState<string[]>([]);
    const [time, setTime] = useState(0);
    const props: TimelineProps = {
      length: LENGTH,
      fps: FPS,
      time,
      onTime: (t, how) => {
        log.times.push([t, how]);
        setTime(t);
      },
      rows,
      selected,
      onSelect: (ids) => {
        log.selected.push(ids);
        setSelected(ids);
      },
      onKeysInput: (moves) => void log.inputs.push([...moves]),
      onKeysCommit: (c) => {
        log.commits.push(c);
        setRows((now) => applyMoves(now, c.value));
      },
      onKeysCancel: () => void (log.cancels += 1),
      onBarCommit: (c) => {
        log.bars.push(c);
        setRows((now) => now.map((r) => (r.id === c.value.row && r.kind === 'bar' ? { ...r, from: c.value.from, to: c.value.to } : r)));
      },
      newId: () => `new${(n += 1)}`,
      ...extra,
    };
    return h(Profiler, { id: 'timeline', onRender: () => void (log.renders += 1) }, h(Timeline, props, children ?? [h(Timeline.Ruler, { key: 'r' }), h(Timeline.Playhead, { key: 'p' })]));
  }
  const m = mount(h(Harness));
  return { m, log };
}

type M = ReturnType<typeof mount>;
const keyEl = (m: M, id: string): HTMLElement => m.all<HTMLElement>('[data-pu-key]').find((el) => el.getAttribute('data-pu-key') === id || (el.getAttribute('data-pu-run') ?? '').split(' ').includes(id))!;

async function click(el: Element, x: number, keys: { shiftKey?: boolean; pointerType?: string } = {}): Promise<void> {
  await act(async () => pointer(el, 'pointerdown', x, keys));
  await act(async () => pointer(dom, 'pointerup', x, keys));
}

async function drag(el: Element, from: number, to: number, keys: { altKey?: boolean; shiftKey?: boolean; ctrlKey?: boolean; pointerType?: string } = {}, steps = 4): Promise<void> {
  // ⌃ is read once the drag has started (at the press it would be a right click on a Mac).
  const { ctrlKey: _ctrl, ...atPress } = keys;
  await act(async () => pointer(el, 'pointerdown', from, atPress));
  for (let i = 1; i <= steps; i += 1) {
    await act(async () => {
      pointer(dom, 'pointermove', from + ((to - from) * i) / steps, keys);
      await Promise.resolve();
      await frame();
    });
  }
  await act(async () => pointer(dom, 'pointerup', to, keys));
}

const dragKey = (m: M, id: string, from: number, to: number, keys: { altKey?: boolean; shiftKey?: boolean; ctrlKey?: boolean } = {}) => drag(keyEl(m, id), xAt(from), xAt(to), keys);

test('the grid: rows, names, keys as items that are never buttons, with their names and shapes', () => {
  const { m } = harness();
  const grid = m.find('[role="treegrid"]')!;
  assert.equal(grid.getAttribute('aria-label'), 'Timeline');
  assert.equal(grid.getAttribute('aria-rowcount'), '4');
  assert.equal(m.all('[role="row"]').length, 4);
  assert.equal(m.all('[role="rowheader"]').length, 4);
  const b = keyEl(m, 'b');
  assert.equal(b.tagName, 'DIV');
  assert.equal(b.getAttribute('role'), 'gridcell');
  assert.equal(b.getAttribute('aria-roledescription'), 'keyframe');
  assert.equal(b.getAttribute('aria-label'), 'Opacity, keyframe at 1.00 seconds, 100%, eased');
  assert.equal(b.getAttribute('data-shape'), 'diamond');
  assert.equal(keyEl(m, 'a').getAttribute('data-shape'), 'circle');
  assert.equal(keyEl(m, 'c').getAttribute('data-shape'), 'square');
  assert.equal(keyEl(m, 'd').getAttribute('data-kind'), 'spring');
  const cannot = keyEl(m, 'e');
  assert.equal(cannot.hasAttribute('data-cannot'), true);
  assert.match(cannot.getAttribute('aria-label') ?? '', /cannot be followed/);
  assert.equal(m.all('[role="treegrid"] [tabindex="0"]:not(button)').length, 1, 'one tab stop into the grid, beside the diamonds’ own');
  const bar = m.find('[data-pu-bar="title"]')!;
  assert.equal(bar.getAttribute('aria-roledescription'), 'bar');
  assert.equal(bar.getAttribute('data-pu-kind-hue'), '1');
  assert.equal(dom.document.getElementById(bar.getAttribute('aria-describedby')!)?.textContent, 'from 0.50 to 3.00 seconds');
  assert.equal(bar.querySelectorAll('[data-edge]').length, 2);
  const locked = m.find('[data-pu-bar="shape"]')!;
  assert.equal(locked.hasAttribute('data-locked'), true);
  assert.equal(locked.querySelectorAll('[data-edge]').length, 0);
  const ruler = m.find('[data-pu-ruler][role="slider"]')!;
  assert.equal(ruler.getAttribute('aria-label'), 'Time at the playhead');
  assert.equal(ruler.getAttribute('aria-valuetext'), '0.00 seconds, frame 0');
});

test('the ruler of a short piece in narrow lanes has its second number: it goes by the length', (t) => {
  // 240 px of lanes for 4 seconds, as on a phone.
  const html = dom.HTMLElement.prototype;
  const had = Object.getOwnPropertyDescriptor(html, 'clientWidth');
  Object.defineProperty(html, 'clientWidth', { configurable: true, get: () => 440 });
  t.after(() => void (had ? Object.defineProperty(html, 'clientWidth', had) : delete (html as unknown as Record<string, unknown>).clientWidth));
  const { m } = harness();
  assert.deepEqual(m.all('.pu-timeline__count').map((el) => el.textContent), ['0s', '2s', '4s']);
});

test('until the page is measured the stylesheet says where things stand, in any density and at any width; then they are in pixels, on the same places', () => {
  const sheets = loadSheets();
  /** Where the rows, a bar, a key, the playhead and the ruler's ticks stand in a page's timeline, in pixels. */
  const places = (page: Element, density: (typeof SCOPES)[number], wide: number, own: Record<string, string> = {}) => {
    const el = (part: string): Element => page.querySelector(`.pu-timeline__${part}`)!;
    // As it is written: this small DOM keeps no sum within a sum.
    const written = (at: Element, name: string): string => new RegExp(`(?:^|; ?)${name}: ?([^;]+)`).exec(at.getAttribute('style') ?? '')?.[1] ?? '';
    const tokens = context(sheets, 'dark', density);
    for (const [name, value] of Object.entries(own)) tokens.set(name, value);
    for (const name of ['--pu-timeline-pps', '--pu-timeline-at']) tokens.set(name, written(el('playhead'), name) || written(el('sheet'), name));
    const given = written(page.querySelector('.pu-timeline')!, '--pu-timeline-names');
    if (given) tokens.set('--pu-timeline-names', given);
    const px = (css: string): number => {
      const sum = resolve(tokens, css).replaceAll('100cqi', String(wide)).replace(/([\d.])px/g, '$1').replaceAll('calc(', '(');
      assert.match(sum, /^[-+*/(),.\d\smaxin]+$/, css);
      return Math.round(new Function('max', 'min', `return ${sum}`)(Math.max, Math.min) * 1000) / 1000;
    };
    return {
      rows: [...page.querySelectorAll('.pu-timeline__row')].map((row) => [px(written(row, 'top')), px(written(row, 'height'))]),
      tall: px(written(el('rows'), 'height')),
      names: px('var(--pu-timeline-names)'),
      lanes: px(written(el('sheet'), 'width')),
      bar: px(written(el('bar'), 'left')),
      key: px(written(el('key'), 'left')),
      playhead: px('var(--pu-timeline-at)'),
      tick: 1 + px(/^1px (.+)$/.exec(written(page.querySelector('.pu-timeline__ticks > line:last-child')!, 'stroke-dasharray'))![1]!),
    };
  };
  for (const look of ['bars', 'blocks', 'dope'] as const) {
    const tree = h(Timeline, { length: LENGTH, fps: FPS, time: 1, rows: ROWS, look, onTime: () => {} }, h(Timeline.Ruler), h(Timeline.Playhead));
    const drawn = dom.document.createElement('div');
    drawn.innerHTML = renderToString(tree);
    const m = mount(tree);
    // What stands in for a page that is measured here is a desk's.
    const now = places(m.host, 'compact', 0);
    assert.deepEqual(places(drawn, 'compact', 960), now, look);
    assert.deepEqual([now.lanes, now.playhead, now.tick], [960, 12 + PPS, Math.round((PPS / FPS) * 1000) / 1000]);
    // A phone: rows a finger's target each, and the length in the room its names leave.
    const phone = places(drawn, 'touch', 390);
    assert.deepEqual([phone.rows, phone.tall], [now.rows.map((_, i) => [44 * i, 44]), 44 * now.rows.length], look);
    assert.deepEqual([phone.lanes, phone.playhead], [390, 12 + (390 - 128 - 24) / LENGTH]);
    cleanup();
  }
  // Rows that say their own height: from the first drawing, and under a finger none lower than its target.
  const tall = [{ ...ROWS[0]!, height: 56 }, { ...ROWS[1]!, height: 8 }, ROWS[2]!, { ...ROWS[3]!, height: 400 }];
  const tree = h(Timeline, { length: LENGTH, fps: FPS, time: 1, rows: tall, onTime: () => {} }, h(Timeline.Ruler), h(Timeline.Playhead));
  const drawn = dom.document.createElement('div');
  drawn.innerHTML = renderToString(tree);
  const now = places(mount(tree).host, 'compact', 0);
  assert.deepEqual(places(drawn, 'compact', 960), now);
  assert.deepEqual([now.rows, now.tall], [[[0, 56], [56, 16], [72, 20], [92, 160]], 252]);
  assert.deepEqual(places(drawn, 'touch', 390).rows, [[0, 56], [56, 44], [100, 44], [144, 160]]);
  // (A page's own heights are its word on a phone as well.)
  const own = { '--pu-timeline-row': '30px', '--pu-timeline-sub': '24px' };
  assert.deepEqual([places(drawn, 'compact', 960, own).rows[2], places(drawn, 'touch', 390, own).rows], [[72, 24], [[0, 56], [56, 44], [100, 44], [144, 160]]]);
  cleanup();
  // The names in a width that is given: at a desk from the first drawing, held to what they may be; under a finger as the
  // stylesheet has them.
  for (const [names, wide] of [[240, 240], [90, 160], [900, 360]] as const) {
    const tree = h(Timeline, { length: LENGTH, fps: FPS, time: 1, rows: ROWS, namesWidth: names, onTime: () => {} }, h(Timeline.Ruler), h(Timeline.Playhead));
    const drawn = dom.document.createElement('div');
    drawn.innerHTML = renderToString(tree);
    const now = places(mount(tree).host, 'compact', 0);
    assert.deepEqual(places(drawn, 'compact', 960), now, `${names} px`);
    assert.deepEqual([now.names, now.lanes, now.playhead], [wide, 960, 12 + (960 - wide - 24) / LENGTH]);
    assert.equal(drawn.querySelector('.pu-timeline__grip')!.getAttribute('aria-valuenow'), String(wide));
    const phone = places(drawn, 'touch', 390);
    assert.deepEqual([phone.names, phone.lanes, phone.playhead], [128, 390, 12 + (390 - 128 - 24) / LENGTH]);
    cleanup();
  }
});

test('a width given for the names stands before any size is told, and another in the drawing that gives it; under a finger it gives way, and the edge keeps to what the page takes', async () => {
  const { fakeResize } = await import('./frame.test-helper.ts');
  // No size is told here but by hand: what stands is what the drawing itself has made.
  const resize = fakeResize();
  const own = Object.getOwnPropertyDescriptor(dom.HTMLElement.prototype, 'clientWidth');
  let wide = 960;
  Object.defineProperty(dom.HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => wide });
  const told: number[] = [];
  const page = (names: number | undefined, onNames: (px: number) => void = (px) => void told.push(px)): ReactNode =>
    h(Timeline, { length: LENGTH, fps: FPS, time: 0, rows: ROWS, onTime: () => {}, onNamesWidth: onNames, ...(names === undefined ? {} : { namesWidth: names }) }, h(Timeline.Ruler, { key: 'r' }));
  try {
    const m = mount(page(240));
    const root = m.find('.pu-timeline')!;
    const stands = (): [string, string, string] => [root.style.getPropertyValue('--pu-timeline-names'), /[\d.]+px\)$/.exec(m.find('.pu-timeline__sheet')!.style.width)![0].slice(0, -1), m.find('.pu-timeline__grip')!.getAttribute('aria-valuenow')!];
    assert.deepEqual(stands(), ['240px', '720px', '240'], 'the names and the lanes beside them');
    m.render(page(300));
    assert.deepEqual(stands(), ['300px', '660px', '300'], 'another width, in one drawing');
    // Dragged by its edge, told once; the page keeps the width it gives, and the names go back to it.
    const grip = m.find('.pu-timeline__grip')!;
    await act(async () => pointer(grip, 'pointerdown', 300));
    await act(async () => {
      pointer(dom, 'pointermove', 340);
      await frame();
    });
    assert.equal(root.style.getPropertyValue('--pu-timeline-names'), '340px', 'under the pointer');
    // The room changes in the middle of it: heard once the edge is let go.
    wide = 860;
    resize.fire();
    assert.deepEqual(stands(), ['340px', '660px', '300']);
    await act(async () => pointer(dom, 'pointerup', 340));
    assert.deepEqual([told, stands()], [[340], ['300px', '560px', '300']]);
    wide = 960;
    // Taken, they stay where they were let go, and no further than the stylesheet lets them be made.
    let taken = 300;
    const takes = (px: number): void => m.render(page((taken = px), takes));
    root.style.setProperty('--pu-timeline-names-most', '320px');
    m.render(page(300, takes));
    resize.fire();
    assert.equal(grip.getAttribute('aria-valuemax'), '320');
    await act(async () => key(grip, 'keydown', 'End'));
    assert.deepEqual([taken, ...stands()], [320, '320px', '640px', '320']);
    // A finger: the stylesheet's own (this small DOM has no sheet: 200 px), and the width given again at a desk.
    root.style.setProperty('--pu-touch-only', 'block');
    resize.fire();
    assert.deepEqual(stands(), ['', '760px', '200']);
    root.style.setProperty('--pu-touch-only', 'none');
    resize.fire();
    assert.deepEqual(stands(), ['320px', '640px', '320']);
  } finally {
    resize.undo();
    if (own) Object.defineProperty(dom.HTMLElement.prototype, 'clientWidth', own);
    else delete (dom.HTMLElement.prototype as unknown as Record<string, unknown>).clientWidth;
  }
});

test('a page drawn on a server is taken over without a word', () =>
  withoutAWord(Object.fromEntries((['bars', 'blocks', 'dope'] as const).map((look) => [look, h(Timeline, { length: LENGTH, fps: FPS, time: 0, rows: ROWS, look, namesWidth: 240, onTime: () => {} }, h(Timeline.Ruler), h(Timeline.Playhead))]))));

test('a 40 px drag of two chosen keys: an input a frame and one commit whose from restores the rows', async () => {
  const { m, log } = harness();
  await click(keyEl(m, 'a'), xAt(0.5));
  await click(keyEl(m, 'b'), xAt(1), { shiftKey: true });
  assert.deepEqual(log.selected.at(-1), ['a', 'b']);
  await dragKey(m, 'b', 1, 1 + 40 / PPS);
  assert.ok(log.inputs.length >= 2, `inputs: ${log.inputs.length}`);
  assert.equal(log.commits.length, 1);
  const c = log.commits[0]!;
  assert.match(c.gesture, /^drag:\d+$/);
  assert.equal(c.label, 'Move keyframes');
  const dt = onFrame(40 / PPS);
  const moved = Object.fromEntries(c.value.map((mv) => [mv.key, mv.t]));
  assert.equal(moved.a, Math.round((0.5 + dt) * 1e6) / 1e6);
  assert.equal(moved.b, Math.round((1 + dt) * 1e6) / 1e6);
  const start = ROWS.filter((r): r is TrackRow => r.kind === 'track');
  assert.deepEqual(applyMoves(applyMoves(start, c.value), c.from), applyMoves(start, []));
});

test('Esc in the middle of a key drag: a cancel and no commit; a drag back to its start commits nothing', async () => {
  const { m, log } = harness();
  const el = keyEl(m, 'b');
  await act(async () => pointer(el, 'pointerdown', xAt(1)));
  await act(async () => {
    pointer(dom, 'pointermove', xAt(1) + 30);
    await frame();
  });
  await act(async () => key(el, 'keydown', 'Escape'));
  await act(async () => pointer(dom, 'pointerup', xAt(1) + 30));
  assert.equal(log.commits.length, 0);
  assert.equal(log.cancels, 1);
  assert.equal(keyEl(m, 'b').style.getPropertyValue('translate'), '', 'the key is drawn where it was');
  const k = keyEl(m, 'b');
  await act(async () => pointer(k, 'pointerdown', xAt(1)));
  await act(async () => {
    pointer(dom, 'pointermove', xAt(1) + 25);
    await frame();
  });
  await act(async () => {
    pointer(dom, 'pointermove', xAt(1));
    await frame();
  });
  await act(async () => pointer(dom, 'pointerup', xAt(1)));
  assert.equal(log.commits.length, 0, 'a drag that ends where it began commits nothing');
});

test('a press without travel chooses the key alone and moves the playhead to it', async () => {
  const { m, log } = harness();
  await click(keyEl(m, 'c'), xAt(2));
  assert.deepEqual(log.selected.at(-1), ['c']);
  assert.deepEqual(log.times.at(-1), [2, 'key']);
  assert.equal(keyEl(m, 'c').getAttribute('aria-selected'), 'true');
  assert.equal(log.commits.length, 0);
});

test('one of several chosen bars, pressed and let go without a pull, is chosen alone, as a keyframe is; told once, and not where it is so already', async () => {
  const all = ['one', 'two', 'three'];
  const rows: TimelineRow[] = all.map((id, i) => ({ kind: 'bar', id, name: id, from: i, to: i + 1 }));
  const told: (readonly string[])[] = [];
  const two = (): HTMLElement => {
    cleanup();
    told.length = 0;
    const m = mount(h(Timeline, { length: LENGTH, fps: FPS, time: 0, onTime: () => {}, rows, defaultSelected: all, onSelect: (ids) => void told.push(ids), onBarCommit: () => {}, children: h(Timeline.Ruler) }));
    return m.find<HTMLElement>('[data-pu-bar="two"]')!;
  };
  for (const pointerType of ['mouse', 'touch']) {
    const bar = two();
    await drag(bar, xAt(1.5), xAt(2), { pointerType });
    assert.deepEqual(told, [], `${pointerType}: pulled, they stay as chosen`);
    for (const _ of [1, 2]) await click(bar, xAt(1.5), { pointerType });
    assert.deepEqual(told, [['two']], pointerType);
  }
  await click(two(), xAt(1.5), { shiftKey: true });
  assert.deepEqual(told, [['one', 'three']], 'with ⇧ it is taken away, and letting go brings nothing back');
});

test('snapping: to the playhead within 6 px; ⌃ frees it; a key on another’s moment replaces it, and from brings it back', async () => {
  const { m, log } = harness();
  await click(m.find('[data-pu-ruler]')!, xAt(1.25));
  assert.deepEqual(log.times.at(-1), [1.25, 'scrub']);
  await dragKey(m, 'd', 1.5, 1.25 + 5 / PPS);
  assert.equal(log.commits.at(-1)!.value.find((mv) => mv.key === 'd')!.t, 1.25);
  await dragKey(m, 'd', 1.25, 1.25 + 5 / PPS, { ctrlKey: true });
  assert.equal(log.commits.at(-1)!.value.find((mv) => mv.key === 'd')!.t, Math.round(onFrame(1.25 + 5 / PPS) * 1e6) / 1e6);
  await dragKey(m, 'b', 1, 2 + 2 / PPS);
  const c = log.commits.at(-1)!;
  assert.ok(c.value.some((mv) => mv.key === 'c' && mv.deleted), 'the key landed on is deleted');
  assert.ok(c.from.some((mv) => mv.key === 'c' && !mv.deleted), 'and put back by from');
});

test('⌥ drag with three keys chosen stretches their times about the earliest, labelled Stretch keyframes', async () => {
  const { m, log } = harness();
  await click(keyEl(m, 'a'), xAt(0.5));
  await click(keyEl(m, 'b'), xAt(1), { shiftKey: true });
  await click(keyEl(m, 'c'), xAt(2), { shiftKey: true });
  assert.deepEqual(log.selected.at(-1), ['a', 'b', 'c']);
  await dragKey(m, 'c', 2, 3.5, { altKey: true });
  const c = log.commits.at(-1)!;
  assert.equal(c.label, 'Stretch keyframes');
  const t = Object.fromEntries(c.value.map((mv) => [mv.key, mv.t]));
  assert.equal(t.a, 0.5, 'the earliest stays');
  assert.equal(t.c, 3.5);
  assert.equal(t.b, Math.round(onFrame(0.5 + 0.5 * 2) * 1e6) / 1e6);
});

test('a scrub: 90 moves and no React render between the press and the release; onTimeInput each frame; onTime once on a frame', async () => {
  const inputs: number[] = [];
  const { m, log } = harness({ onTimeInput: (t) => void inputs.push(t) });
  const ruler = m.find('[data-pu-ruler]')!;
  const root = m.find('.pu-timeline')!;
  await act(async () => pointer(ruler, 'pointerdown', xAt(0.2)));
  const renders = log.renders;
  for (let i = 1; i <= 90; i += 1) {
    await act(async () => {
      pointer(dom, 'pointermove', xAt(0.2) + i * 5);
      await frame();
    });
  }
  assert.equal(log.renders, renders, 'no render while scrubbing');
  assert.equal(root.hasAttribute('data-scrub'), true);
  assert.ok(inputs.length >= 90);
  const last = (xAt(0.2) + 450 - 212) / PPS;
  assert.equal(m.find('[data-pu-flag]')!.textContent, last.toFixed(2));
  assert.equal(m.find('.pu-timeline__playhead')!.style.getPropertyValue('--pu-timeline-at'), `${12 + last * PPS}px`);
  await act(async () => pointer(dom, 'pointerup', xAt(0.2) + 450));
  assert.equal(log.times.length, 1);
  assert.deepEqual(log.times[0], [onFrame(last), 'scrub']);
  assert.equal(root.hasAttribute('data-scrub'), false);
});

test('Esc mid-scrub returns to the moment of the press and tells nothing', async () => {
  const inputs: number[] = [];
  const { m, log } = harness({ onTimeInput: (t) => void inputs.push(t) });
  const ruler = m.find('[data-pu-ruler]')!;
  await act(async () => pointer(ruler, 'pointerdown', xAt(1)));
  await act(async () => {
    pointer(dom, 'pointermove', xAt(2));
    await frame();
  });
  await act(async () => key(ruler, 'keydown', 'Escape'));
  assert.equal(log.times.length, 0);
  assert.equal(inputs.at(-1), 0);
});

test('the moment, the peek and the guide are written on what stands there alone: nothing the rows would be styled by changes on the root or the sheet', async () => {
  const { m } = harness();
  const ruler = m.find('[data-pu-ruler]')!;
  const [root, sheet] = [m.find('.pu-timeline')!, m.find('.pu-timeline__sheet')!];
  const styles = (): string[] => [root, sheet].map((el) => el.getAttribute('style') ?? '');
  const was = styles();
  await act(async () => void sheet.dispatchEvent(new dom.PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse', pointerId: 1, buttons: 0, clientX: xAt(1), clientY: 60 })));
  assert.deepEqual(styles(), was, 'the peek');
  const set = (part: string, name: string): string => m.find(part)!.style.getPropertyValue(name);
  assert.ok(root.hasAttribute('data-peek'));
  assert.equal(set('.pu-timeline__peek', '--pu-timeline-peek'), set('.pu-timeline__pointer-time', '--pu-timeline-peek'));
  await act(async () => pointer(ruler, 'pointerdown', xAt(0.2)));
  await act(async () => {
    pointer(dom, 'pointermove', xAt(2));
    await frame();
  });
  assert.deepEqual(styles(), was, 'a scrub');
  for (const part of ['.pu-timeline__flag', '.pu-timeline__playhead']) assert.equal(set(part, '--pu-timeline-at'), `${12 + 2 * PPS}px`, part);
  assert.equal(root.style.getPropertyValue('--pu-timeline-guide-on'), '', 'the guide says on itself that it shows');
  await act(async () => pointer(dom, 'pointerup', xAt(2)));
});

test('onPeek tells where the peek line stands: once a frame, a mouse alone, null at once as a press begins, as it leaves and as the timeline is folded; nothing is drawn for it', async () => {
  const told: (number | null)[] = [];
  const says = (expected: readonly (number | null)[], why?: string): void => assert.deepEqual([...told], expected, why);
  const { m, log } = harness({ onPeek: (t) => void told.push(t) });
  const sheet = m.find('.pu-timeline__sheet')!;
  const ruler = m.find('[data-pu-ruler]')!;
  const rest = (x: number, pointerType = 'mouse'): void => void ruler.dispatchEvent(new dom.PointerEvent('pointermove', { bubbles: true, pointerType, pointerId: 1, buttons: 0, clientX: x, clientY: 4 }));
  const renders = log.renders;
  rest(xAt(1));
  rest(xAt(1.5));
  rest(xAt(2));
  says([], 'with the frame, not with each move');
  await frame();
  says([2], 'the last of them');
  rest(xAt(2));
  await frame();
  says([2], 'the same moment is not told again');
  assert.equal(log.renders, renders);
  // It leaves with a moment still waiting for its frame: null is the last word.
  rest(xAt(3));
  sheet.dispatchEvent(new dom.PointerEvent('pointerleave', { pointerType: 'mouse' }));
  await frame();
  says([2, null]);
  // A press on a key that goes nowhere ends it too.
  rest(xAt(1));
  await frame();
  await act(async () => pointer(keyEl(m, 'a'), 'pointerdown', xAt(0.5)));
  says([2, null, 1, null]);
  await act(async () => pointer(dom, 'pointerup', xAt(0.5)));
  // A finger has no peek.
  told.length = 0;
  rest(xAt(3), 'touch');
  await frame();
  says([]);
  // Folded under a mouse that rests there.
  cleanup();
  const again = harness({ onPeek: (t) => void told.push(t) });
  again.m.find('[data-pu-ruler]')!.dispatchEvent(new dom.PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse', pointerId: 1, buttons: 0, clientX: xAt(1), clientY: 4 }));
  await frame();
  act(() => again.m.find<HTMLElement>('[aria-label="Fold the timeline"]')!.click());
  says([1, null]);
});

test('a clock playing moves the playhead with no React render', () => {
  let draw: (t: number) => void = () => undefined;
  const clock = { now: () => 0, listen: (fn: (t: number) => void) => ((draw = fn), () => undefined) };
  const { m, log } = harness({ clock });
  const renders = log.renders;
  for (let i = 1; i <= 60; i += 1) act(() => draw(i / 60));
  assert.equal(log.renders, renders);
  assert.equal(m.find('.pu-timeline__playhead')!.style.getPropertyValue('--pu-timeline-at'), `${12 + PPS}px`);
  assert.equal(m.find('[data-pu-flag]')!.textContent, '1.00');
});

test('bars: the body moves, an end trims, never nearer the other end than a frame; a locked bar moves nothing', async () => {
  const { m, log } = harness();
  await drag(m.find('[data-pu-bar="title"]')!, xAt(1.5), xAt(1.5) + 50);
  assert.equal(log.bars.length, 1);
  const moved = log.bars[0]!;
  assert.equal(moved.label, 'Move bar');
  assert.equal(moved.value.edge, 'move');
  assert.ok(Math.abs(moved.value.to - moved.value.from - 2.5) < 1e-9);
  assert.deepEqual([moved.from.from, moved.from.to], [0.5, 3]);
  await drag(m.find('[data-pu-bar="title"] [data-edge="end"]')!, xAt(moved.value.to), xAt(0));
  const trimmed = log.bars.at(-1)!;
  assert.equal(trimmed.value.edge, 'end');
  assert.ok(Math.abs(trimmed.value.to - (trimmed.value.from + 1 / FPS)) < 1e-9);
  const count = log.bars.length;
  await drag(m.find('[data-pu-bar="shape"]')!, xAt(1.5), xAt(2.5));
  assert.equal(log.bars.length, count);
  assert.deepEqual(log.selected.at(-1), ['shape'], 'a press on a locked bar chooses it');
});

test('under a finger: a tap chooses a key; a drag of a chosen key is many inputs and one commit, through the child’s loss of the capture', async () => {
  const { m, log } = harness();
  const sheet = m.find<HTMLElement>('.pu-timeline__sheet')!;
  await click(keyEl(m, 'b'), xAt(1), { pointerType: 'touch' });
  assert.deepEqual(log.selected.at(-1), ['b']);
  implicitCapture(sheet, keyEl(m, 'b'));
  await drag(keyEl(m, 'b'), xAt(1), xAt(1) + 72, { pointerType: 'touch' }, 6);
  assert.ok(log.inputs.length >= 4, `inputs ${log.inputs.length}`);
  assert.equal(log.commits.length, 1);
});

test('keys: Space plays from a key, ⇧ L loops, , and . go to keys, → steps a frame, K adds and deletes, ⌫ deletes', async () => {
  let playing = false;
  let loop = false;
  const { m, log } = harness({}, [
    h(Timeline.Ruler, { key: 'r' }),
    h(Timeline.Playhead, { key: 'p' }),
    h(Timeline.Transport, { key: 't', playing: false, onPlay: (on: boolean) => void (playing = on), loop: false, onLoop: (on: boolean) => void (loop = on) }),
  ]);
  const b = keyEl(m, 'b');
  await act(async () => key(b, 'keydown', ' '));
  assert.equal(playing, true, 'Space on a key plays');
  await act(async () => key(b, 'keydown', 'L', { shiftKey: true }));
  assert.equal(loop, true);
  await act(async () => key(b, 'keydown', '.'));
  assert.deepEqual(log.times.at(-1), [0.5, 'key']);
  await act(async () => key(keyEl(m, 'a'), 'keydown', '.'));
  assert.deepEqual(log.times.at(-1), [1, 'key']);
  const name = m.find('[data-pu-name="opacity"]')!;
  await act(async () => key(name, 'keydown', 'ArrowRight'));
  assert.deepEqual(log.times.at(-1), [onFrame(1 + 1 / FPS), 'step']);
  await act(async () => key(name, 'keydown', 'k'));
  assert.equal(log.commits.at(-1)!.label, 'Add a keyframe');
  const added = log.commits.at(-1)!.value[0]!;
  assert.equal(added.ease, 'linear');
  await act(async () => key(m.find('[data-pu-name="opacity"]')!, 'keydown', 'k'));
  assert.equal(log.commits.at(-1)!.label, 'Delete the keyframe');
  await click(keyEl(m, 'c'), xAt(2));
  await act(async () => key(keyEl(m, 'c'), 'keydown', 'Backspace'));
  assert.equal(log.commits.at(-1)!.label, 'Delete keyframes');
  assert.equal(m.all('[data-pu-key="c"]').length, 0);
});

test('easing keys: F9, then H and H again back to what it was; each one commit', async () => {
  const { m, log } = harness();
  await click(keyEl(m, 'b'), xAt(1));
  await act(async () => key(keyEl(m, 'b'), 'keydown', 'F9'));
  assert.equal(log.commits.at(-1)!.label, 'Easy ease');
  assert.equal(log.commits.at(-1)!.value.length, 2, 'the key and the side leaving it');
  const eased = log.commits.at(-1)!.value.find((mv) => mv.key === 'b')!.ease;
  await act(async () => key(keyEl(m, 'b'), 'keydown', 'h'));
  assert.equal(log.commits.at(-1)!.value[0]!.ease, 'hold');
  await act(async () => key(keyEl(m, 'b'), 'keydown', 'h'));
  assert.equal(log.commits.at(-1)!.value[0]!.ease, eased, 'H again: back to what it was');
});

test('the popover: a double-click opens it with focus inside, a typed value commits once, Esc gives focus back to the key; 200 opens leave nothing', async () => {
  const { m, log } = harness();
  await click(keyEl(m, 'b'), xAt(1));
  const b = keyEl(m, 'b');
  await act(async () => b.focus());
  await act(async () => b.dispatchEvent(new dom.MouseEvent('dblclick', { bubbles: true, detail: 2 })));
  const dialog = dom.document.querySelector('[role="dialog"]') as HTMLElement | null;
  assert.ok(dialog, 'opened');
  assert.equal(dialog!.getAttribute('aria-label'), 'Keyframe of Opacity at 1.00 seconds');
  assert.ok(dialog!.contains(dom.document.activeElement), 'focus moved in');
  const input = dialog!.querySelector('input') as HTMLInputElement;
  await act(async () => input.focus());
  const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), 'value')!.set!;
  await act(async () => {
    setter.call(input, '42');
    input.dispatchEvent(new dom.Event('input', { bubbles: true }));
  });
  await act(async () => key(input, 'keydown', 'Enter'));
  assert.equal(log.commits.length, 1);
  assert.equal(log.commits[0]!.label, 'Keyframe value');
  assert.equal(log.commits[0]!.value.find((mv) => mv.key === 'b')!.v, 42);
  for (let i = 0; i < 2 && dom.document.querySelector('[role="dialog"]'); i += 1) await act(async () => key(dom.document.activeElement as HTMLElement, 'keydown', 'Escape'));
  assert.ok(dom.document.querySelector('[role="dialog"]') === null, 'none');
  assert.equal((dom.document.activeElement as HTMLElement | null)?.getAttribute('data-pu-key'), 'b', 'focus back on the key');
  const kids = dom.document.body.children.length;
  for (let i = 0; i < 200; i += 1) {
    await act(async () => key(keyEl(m, 'b'), 'keydown', 'Enter'));
    await act(async () => key(dom.document.activeElement as HTMLElement, 'keydown', 'Escape'));
  }
  assert.ok(dom.document.querySelector('[role="dialog"]') === null, 'none');
  assert.equal(dom.document.body.children.length, kids, 'nothing left in body');
});

test('menus: a right click on a key, a lane, a name, the ruler and a bar opens that thing’s menu; ⇧ F10 on a key too', async () => {
  const { m } = harness();
  const cases: [Element, string][] = [
    [keyEl(m, 'b'), 'Easy ease'],
    [m.find('[data-pu-lane="size"]')!, 'Add a keyframe here'],
    [m.find('[data-pu-name="size"]')!, 'Select its keyframes'],
    [m.find('[data-pu-ruler]')!, 'Timecode'],
    [m.find('[data-pu-bar="title"]')!, 'Select its keyframes'],
  ];
  for (const [el, line] of cases) {
    const event = new dom.MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: 400, clientY: 40 });
    await act(async () => el.dispatchEvent(event));
    assert.equal(event.defaultPrevented, true, 'never the browser’s');
    const menu = dom.document.querySelector('[role="menu"]');
    assert.ok(menu, `a menu for ${el.className}`);
    const lines = [...menu!.querySelectorAll('[role^="menuitem"]')].map((x) => x.textContent ?? '');
    assert.ok(lines.some((x) => x.includes(line)), `${line} in ${el.className}: ${lines.join(' | ')}`);
    await act(async () => key(menu as HTMLElement, 'keydown', 'Escape'));
    assert.ok(dom.document.querySelector('[role="menu"]') === null, 'none');
  }
  const b = keyEl(m, 'b');
  await act(async () => b.focus());
  await act(async () => key(b, 'keydown', 'F10', { shiftKey: true }));
  assert.ok(dom.document.querySelector('[role="menu"]'));
});

test('a key rested on: its tooltip says its name, and for a spelling that cannot be followed, the sentence', async () => {
  const { m } = harness();
  const e = keyEl(m, 'e');
  await act(async () => e.dispatchEvent(new dom.PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse', pointerId: 1 })));
  await act(async () => new Promise((done) => setTimeout(done, 420)));
  const tip = dom.document.querySelector('[role="tooltip"]');
  assert.ok(tip, 'a tooltip');
  assert.match(tip!.textContent ?? '', /Size, keyframe at 3.00 seconds, 20, straight/);
  assert.match(tip!.textContent ?? '', /cannot be followed/);
  await act(async () => m.find('.pu-timeline__sheet')!.dispatchEvent(new dom.PointerEvent('pointerleave', { pointerType: 'mouse', pointerId: 1 })));
  assert.ok(dom.document.querySelector('[role="tooltip"]') === null, 'none');
});

test('virtual rows: 133 rows in a 300 px body put at most 30 rows in the DOM', () => {
  const rows: TimelineRow[] = Array.from({ length: 133 }, (_, i) => ({ kind: 'track' as const, id: `r${i}`, name: `Row ${i}`, keys: [{ id: `k${i}`, t: (i % 30) / 10, v: i, ease: 'linear' }] }));
  const { m } = harness({}, undefined, rows);
  const drawn = m.all('[role="row"]').length;
  assert.ok(drawn <= 30, `${drawn} rows drawn`);
  assert.equal(m.find('[role="treegrid"]')!.getAttribute('aria-rowcount'), '133');
});

test('without onKeysCommit the keys only show: no drag, and the menus hold what reads', async () => {
  const { m, log } = harness({ onKeysCommit: undefined as never });
  await dragKey(m, 'b', 1, 2);
  assert.equal(log.inputs.length, 0);
  const event = new dom.MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: 400, clientY: 40 });
  await act(async () => keyEl(m, 'b').dispatchEvent(event));
  const lines = [...dom.document.querySelectorAll('[role^="menuitem"]')].map((x) => x.textContent ?? '');
  assert.ok(lines.some((l) => l.includes('Copy')));
  assert.ok(!lines.some((l) => l.includes('Delete')));
});

test('nothing listens at rest; unmounted mid-drag while a clock plays, nothing stays and nothing is told', async () => {
  let draw: ((t: number) => void) | null = null;
  const clock = { now: () => 0, listen: (fn: (t: number) => void) => ((draw = fn), () => void (draw = null)) };
  const watch = watchListeners();
  const { m, log } = harness({ clock });
  const atRest = watch.live();
  await act(async () => pointer(keyEl(m, 'b'), 'pointerdown', xAt(1)));
  await act(async () => {
    pointer(dom, 'pointermove', xAt(1.5));
    await frame();
  });
  assert.ok(watch.live() > atRest, 'a drag listens on the window while it lasts');
  m.unmount();
  assert.ok(watch.live() <= 0, `listeners left: ${watch.live()}`);
  assert.equal(draw, null, 'the clock is let go');
  assert.equal(log.commits.length, 0);
  assert.equal(log.cancels, 0);
  watch.stop();
});

test('folded: the head alone, the strip where snapping and zoom were, Fold at the end, the transport in the middle', () => {
  const { m } = harness({ folded: true }, [h(Timeline.Transport, { key: 't', playing: false, onPlay() {} })]);
  assert.equal(m.find('.pu-timeline')!.hasAttribute('data-folded'), true);
  assert.ok(m.find('[role="treegrid"]') === null, 'none');
  assert.ok(m.find('.pu-timeline__end [data-pu-strip]'));
  assert.ok(m.find('.pu-timeline__middle [role="toolbar"]'));
  const buttons = m.all('.pu-timeline__end > .pu-iconbutton');
  assert.equal(buttons.at(-1)?.getAttribute('aria-label'), 'Unfold the timeline');
});

// ------------------------------------------------------------------------------------- what the review asked for

/** The timeline with a history of the consumer's own, as an editor would hold one. */
function withHistory(extra: Partial<TimelineProps> = {}, rows0: TimelineRow[] = ROWS) {
  const out = { steps: 0, commits: 0, bars: [] as Commit<BarSpan>[], rows: rows0 as readonly TimelineRow[], history: null as ReturnType<typeof useHistory> | null, setRows: (_r: readonly TimelineRow[]) => undefined as void, time: 0, setTime: (_t: number) => undefined as void };
  function Harness() {
    const [rows, setRows] = useState<readonly TimelineRow[]>(rows0);
    const [selected, setSelected] = useState<string[]>([]);
    const [time, setTime] = useState(0);
    const history = useHistory();
    out.steps = history.steps.length;
    out.rows = rows;
    out.history = history;
    out.setRows = setRows;
    out.setTime = setTime;
    const keys = (moves: readonly KeyMove[]) => setRows((now) => applyMoves(now, moves));
    const bar = (span: BarSpan) => setRows((now) => now.map((r) => (r.id === span.row && r.kind === 'bar' ? { ...r, from: span.from, to: span.to } : r)));
    return h(Timeline, {
      length: LENGTH,
      fps: FPS,
      time,
      onTime: setTime,
      rows,
      selected,
      onSelect: setSelected,
      onKeysCommit: (c) => {
        out.commits += 1;
        keys(c.value);
        history.record(c, keys);
      },
      onBarCommit: (c) => {
        out.bars.push(c);
        bar(c.value);
        history.record(c, bar);
      },
      ...extra,
    });
  }
  const m = mount(h(Harness));
  return { m, out };
}

test('keys typed in the popover or in a menu the timeline opened are theirs, never the timeline’s', async () => {
  const { m, log } = harness();
  await click(keyEl(m, 'b'), xAt(1));
  await act(async () => key(keyEl(m, 'b'), 'keydown', 'Enter'));
  const dialog = dom.document.querySelector('[role="dialog"]')!;
  const pick = dialog.querySelector('.pu-keypopover__pick') as HTMLElement;
  const field = dialog.querySelector('input') as HTMLInputElement;
  const times = log.times.length;
  await act(async () => key(pick, 'keydown', 'Backspace'));
  await act(async () => key(pick, 'keydown', 'h'));
  await act(async () => key(field, 'keydown', 'ArrowLeft'));
  await act(async () => key(pick, 'keydown', 'ArrowRight'));
  assert.equal(log.commits.filter((c) => c.label === 'Delete keyframes' || c.label === 'Hold').length, 0);
  assert.equal(log.times.length, times, 'the playhead did not step');
  await act(async () => key(dom.document.activeElement as HTMLElement, 'keydown', 'Escape'));
  await act(async () => key(dom.document.activeElement as HTMLElement, 'keydown', 'Escape'));
  // A right click's menu: ⌫, H and → on its lines, a right click on a line, a press of a line.
  await act(async () => keyEl(m, 'b').dispatchEvent(new dom.MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: 400, clientY: 40 })));
  const line = dom.document.querySelector('[role="menu"] [role^="menuitem"]') as HTMLElement;
  for (const k of ['Backspace', 'h', 'ArrowRight']) await act(async () => key(line, 'keydown', k));
  await act(async () => line.dispatchEvent(new dom.MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2 })));
  assert.equal(dom.document.querySelectorAll('[role="menu"]').length <= 1, true, 'no second menu from a line');
  await act(async () => line.dispatchEvent(new dom.MouseEvent('dblclick', { bubbles: true, detail: 2 })));
  assert.equal(log.commits.filter((c) => c.label === 'Delete keyframes' || c.label === 'Hold' || c.label === 'Add a keyframe').length, 0);
});

test('focus stays in the timeline when the focused key goes: to the next key of its track, else the one before, else its name', async () => {
  const { m } = harness();
  await click(keyEl(m, 'b'), xAt(1));
  await act(async () => keyEl(m, 'b').focus());
  await act(async () => key(keyEl(m, 'b'), 'keydown', 'Backspace'));
  assert.equal((dom.document.activeElement as HTMLElement).getAttribute('data-pu-key'), 'c', 'the next');
  await click(keyEl(m, 'c'), xAt(2));
  await act(async () => keyEl(m, 'c').focus());
  await act(async () => key(keyEl(m, 'c'), 'keydown', 'Backspace'));
  assert.equal((dom.document.activeElement as HTMLElement).getAttribute('data-pu-key'), 'a', 'the one before');
  await click(keyEl(m, 'a'), xAt(0.5));
  await act(async () => keyEl(m, 'a').focus());
  await act(async () => key(keyEl(m, 'a'), 'keydown', 'Backspace'));
  assert.equal((dom.document.activeElement as HTMLElement).getAttribute('data-pu-name'), 'opacity', 'its name');
  // Space still plays from there.
  assert.ok(m.find('.pu-timeline')!.contains(dom.document.activeElement));
});

test('⌘ D right after a press lands a frame on, never on its source', async () => {
  const { m, log } = harness();
  await click(keyEl(m, 'b'), xAt(1));
  const meta = dom.navigator.platform.toLowerCase().includes('mac') ? { metaKey: true } : { ctrlKey: true };
  await act(async () => key(keyEl(m, 'b'), 'keydown', 'd', meta));
  const c = log.commits.at(-1)!;
  assert.equal(c.label, 'Duplicate keyframes');
  assert.ok(!c.value.some((mv) => mv.key === 'b' && mv.deleted), 'the source stays');
  assert.equal(c.value.find((mv) => mv.key.startsWith('new'))!.t, Math.round((1 + 1 / FPS) * 1e6) / 1e6);
});

test('a held arrow is one gesture: inputs while held, one commit on its release, one step of history; two bars share it', async () => {
  const { m, out } = withHistory({}, ROWS.map((r) => (r.id === 'shape' ? { ...r, locked: false } : r)));
  await act(async () => pointer(keyEl(m, 'b'), 'pointerdown', xAt(1)));
  await act(async () => pointer(dom, 'pointerup', xAt(1)));
  const b = keyEl(m, 'b');
  await act(async () => key(b, 'keydown', 'ArrowRight'));
  for (let i = 0; i < 3; i += 1) await act(async () => key(keyEl(m, 'b'), 'keydown', 'ArrowRight', { repeat: true }));
  assert.equal(out.commits, 0, 'nothing committed while held');
  await act(async () => key(keyEl(m, 'b'), 'keyup', 'ArrowRight'));
  assert.equal(out.commits, 1);
  assert.equal(out.steps, 1);
  assert.equal(keyEl(m, 'b').getAttribute('data-t'), String(Math.round((1 + 4 / FPS) * 1e6) / 1e6));
  // On a bar, → moves that bar: one gesture, one commit, one step, undone whole.
  const bar = m.find('[data-pu-bar="title"]')!;
  await act(async () => pointer(bar, 'pointerdown', xAt(1.5)));
  await act(async () => pointer(dom, 'pointerup', xAt(1.5)));
  await act(async () => key(m.find('[data-pu-bar="title"]')!, 'keydown', 'ArrowLeft'));
  await act(async () => key(m.find('[data-pu-bar="title"]')!, 'keydown', 'ArrowLeft', { repeat: true }));
  await act(async () => key(m.find('[data-pu-bar="title"]')!, 'keyup', 'ArrowLeft'));
  assert.equal(out.bars.length, 1);
  assert.equal(out.steps, 2);
});

test('read-only: → on a chosen key moves the playhead a frame', async () => {
  const { m, log } = harness({ onKeysCommit: undefined as never });
  await click(keyEl(m, 'b'), xAt(1));
  await act(async () => key(keyEl(m, 'b'), 'keydown', 'ArrowRight'));
  assert.deepEqual(log.times.at(-1), [Math.round((1 + 1 / FPS) * FPS) / FPS, 'step']);
});

test('the root keeps one ref callback: the popover is placed (and so can take focus) in the commit that opens it', async () => {
  const { m } = harness();
  await click(keyEl(m, 'b'), xAt(1));
  await act(async () => key(keyEl(m, 'b'), 'keydown', 'Enter'));
  const dialog = dom.document.querySelector('[role="dialog"]')!;
  assert.equal(dialog.hasAttribute('data-placed'), true);
});

test('Space on a focused button of the head presses it and does not also play', async () => {
  let plays = 0;
  const { m } = harness({}, [h(Timeline.Ruler, { key: 'r' }), h(Timeline.Transport, { key: 't', playing: false, onPlay: () => void (plays += 1) })]);
  const fold = m.find<HTMLButtonElement>('.pu-timeline__fold')!;
  await act(async () => fold.focus());
  await act(async () => key(fold, 'keydown', ' '));
  assert.equal(plays, 0);
  await act(async () => key(keyEl(m, 'b'), 'keydown', ' '));
  assert.equal(plays, 1);
});

test('under a finger only chosen keys move', async () => {
  const { m, log } = harness();
  await drag(keyEl(m, 'b'), xAt(1), xAt(1) + 60, { pointerType: 'touch' }, 4);
  assert.equal(log.inputs.length, 0);
  assert.equal(log.commits.length, 0);
});

test('a dragged key stops at 0 and at the length', async () => {
  const { m, log } = harness();
  await dragKey(m, 'a', 0.5, -2);
  assert.equal(log.commits.at(-1)!.value.find((mv) => mv.key === 'a')!.t, 0);
  await dragKey(m, 'c', 2, 9);
  assert.equal(log.commits.at(-1)!.value.find((mv) => mv.key === 'c')!.t, LENGTH);
});

test('the marquee reaches 5 px past its edge, and no farther', async () => {
  for (const [short, chosen] of [[4, true], [7, false]] as const) {
    const { m, log } = harness();
    const lane = m.find('[data-pu-lane="opacity"]')!;
    const y0 = 30;
    await act(async () => pointer(lane, 'pointerdown', 300, { y: y0 }));
    await act(async () => {
      pointer(dom, 'pointermove', xAt(1) - short, { y: 38 });
      await frame();
    });
    await act(async () => pointer(dom, 'pointerup', xAt(1) - short, { y: 38 }));
    assert.equal((log.selected.at(-1) ?? []).includes('b'), chosen, `${short} px short`);
    m.unmount();
  }
});

test('the focused row stays drawn while it is scrolled out of view', async () => {
  const rows: TimelineRow[] = Array.from({ length: 133 }, (_, i) => ({ kind: 'track' as const, id: `r${i}`, name: `Row ${i}`, keys: [] }));
  const { m } = harness({}, undefined, rows);
  const name = m.find<HTMLElement>('[data-pu-name="r1"]')!;
  await act(async () => name.dispatchEvent(new dom.MouseEvent('click', { bubbles: true })));
  const body = m.find<HTMLElement>('.pu-timeline__body')!;
  Object.defineProperty(body, 'clientHeight', { configurable: true, value: 300 });
  await act(async () => {
    body.scrollTop = 2400;
    body.dispatchEvent(new dom.Event('scroll'));
  });
  assert.ok(!m.find('[data-pu-name="r2"]'), 'rows out of view are not drawn');
  assert.ok(m.find('[data-pu-name="r1"]'), 'the focused one is');
});

test('under a finger a tap on a chosen key opens its popover', async () => {
  const { m } = harness();
  await click(keyEl(m, 'b'), xAt(1), { pointerType: 'touch' });
  assert.ok(dom.document.querySelector('[role="dialog"]') === null, 'none');
  await click(keyEl(m, 'b'), xAt(1), { pointerType: 'touch' });
  assert.ok(dom.document.querySelector('[role="dialog"]'));
});

test('a length or a rate that is not a number is the empty state: no NaN is written', () => {
  const { m } = harness({ length: NaN, fps: Infinity });
  const html = m.find('.pu-timeline')!.outerHTML;
  assert.ok(!html.includes('NaN') && !html.includes('Infinity'));
  assert.equal(m.find('.pu-timeline')!.hasAttribute('data-empty'), true);
});

test('the treegrid’s keys: ← on a nested row goes to its parent, ← folds an open row; the name column’s edge and the top edge by keys', async () => {
  const opened: [string, boolean][] = [];
  const names: number[] = [];
  const heights: number[] = [];
  const { m } = harness({ onOpen: (row, open) => void opened.push([row, open]), onNamesWidth: (px) => void names.push(px), resizable: true, height: 300, onHeight: (px) => void heights.push(px) });
  const child = m.find<HTMLElement>('[data-pu-name="opacity"]')!;
  await act(async () => key(child, 'keydown', 'ArrowLeft'));
  await new Promise((done) => dom.requestAnimationFrame(() => done(undefined)));
  assert.equal((dom.document.activeElement as HTMLElement | null)?.getAttribute('data-pu-name'), 'title', 'to the parent');
  await act(async () => key(m.find<HTMLElement>('[data-pu-name="title"]')!, 'keydown', 'ArrowLeft'));
  assert.deepEqual(opened, [['title', false]]);
  const grip = m.find<HTMLElement>('.pu-timeline__grip')!;
  assert.equal(grip.getAttribute('role'), 'separator');
  await act(async () => key(grip, 'keydown', 'ArrowRight'));
  assert.deepEqual(names, [208]);
  const edge = m.find<HTMLElement>('.pu-timeline__edge')!;
  assert.equal(edge.getAttribute('aria-orientation'), 'horizontal');
  await act(async () => key(edge, 'keydown', 'ArrowUp'));
  await act(async () => key(edge, 'keydown', 'Enter'));
  assert.deepEqual(heights, [316, 280]);
  assert.equal(m.find('.pu-timeline')!.style.height, '300px');
});

// ------------------------------------------------------------------------------- the second review's asks

const keysOf = (rows: readonly TimelineRow[]) => JSON.stringify(rows.map((r) => (r.kind === 'track' ? [r.id, [...r.keys].sort((a, b) => a.t - b.t || (a.id < b.id ? -1 : 1))] : r.kind === 'bar' ? [r.id, r.from, r.to] : r.id)));

/** Each gesture that can move several things: one step; undo gives back the start whole, redo the end whole. */
test('every gesture that moves several things is one step: undone whole, redone whole', async () => {
  const meta = dom.navigator.platform.toLowerCase().includes('mac') ? { metaKey: true } : { ctrlKey: true };
  const gestures: [string, (m: M) => Promise<void>][] = [
    ['a drag of two keys', async (m) => {
      await click(keyEl(m, 'a'), xAt(0.5));
      await click(keyEl(m, 'b'), xAt(1), { shiftKey: true });
      await dragKey(m, 'b', 1, 1.5);
    }],
    ['a stretch of three keys', async (m) => {
      await click(keyEl(m, 'a'), xAt(0.5));
      await click(keyEl(m, 'b'), xAt(1), { shiftKey: true });
      await click(keyEl(m, 'c'), xAt(2), { shiftKey: true });
      await dragKey(m, 'c', 2, 3, { altKey: true });
    }],
    ['a held arrow on two keys', async (m) => {
      await click(keyEl(m, 'a'), xAt(0.5));
      await click(keyEl(m, 'd'), xAt(1.5), { shiftKey: true });
      await act(async () => key(keyEl(m, 'd'), 'keydown', 'ArrowRight'));
      await act(async () => key(keyEl(m, 'd'), 'keydown', 'ArrowRight', { repeat: true }));
      await act(async () => key(keyEl(m, 'd'), 'keyup', 'ArrowRight'));
    }],
    ['a held arrow on a bar', async (m) => {
      await click(m.find('[data-pu-bar="title"]')!, xAt(1.5));
      await act(async () => key(m.find('[data-pu-bar="title"]')!, 'keydown', 'ArrowRight'));
      await act(async () => key(m.find('[data-pu-bar="title"]')!, 'keyup', 'ArrowRight'));
    }],
    ['a paste of two keys', async (m) => {
      await click(keyEl(m, 'a'), xAt(0.5));
      await click(keyEl(m, 'd'), xAt(1.5), { shiftKey: true });
      await act(async () => key(keyEl(m, 'd'), 'keydown', 'c', meta));
      for (let i = 0; i < 2; i += 1) await act(async () => key(m.find('[data-pu-name="opacity"]')!, 'keydown', 'PageDown'));
      await act(async () => key(keyEl(m, 'd'), 'keydown', 'v', meta));
    }],
    ['a duplicate', async (m) => {
      await click(keyEl(m, 'b'), xAt(1));
      await act(async () => key(keyEl(m, 'b'), 'keydown', 'd', meta));
    }],
    ['a delete of two keys', async (m) => {
      await click(keyEl(m, 'a'), xAt(0.5));
      await click(keyEl(m, 'e'), xAt(3), { shiftKey: true });
      await act(async () => key(keyEl(m, 'e'), 'keydown', 'Backspace'));
    }],
  ];
  for (const [name, run] of gestures) {
    const { m, out } = withHistory();
    const start = keysOf(out.rows);
    await run(m);
    const end = keysOf(out.rows);
    assert.notEqual(end, start, `${name} changed something`);
    assert.equal(out.steps, 1, `${name}: one step`);
    await act(async () => void out.history!.undo());
    assert.equal(keysOf(out.rows), start, `${name}: undone whole`);
    await act(async () => void out.history!.redo());
    assert.equal(keysOf(out.rows), end, `${name}: redone whole`);
    m.unmount();
  }
});

test('⌫ while an arrow is held: the nudge is committed first, the key stays deleted; undo twice gives it back moved, then where it was', async () => {
  const { m, out } = withHistory();
  await click(keyEl(m, 'b'), xAt(1));
  await act(async () => key(keyEl(m, 'b'), 'keydown', 'ArrowRight'));
  await act(async () => key(keyEl(m, 'b'), 'keydown', 'ArrowRight', { repeat: true }));
  await act(async () => key(keyEl(m, 'b'), 'keydown', 'Backspace'));
  await act(async () => key(m.find('[data-pu-name="opacity"]')!, 'keyup', 'ArrowRight'));
  const opacity = () => (out.rows.find((r) => r.id === 'opacity') as TrackRow).keys;
  assert.equal(opacity().find((k) => k.id === 'b'), undefined, 'stays deleted');
  assert.equal(out.steps, 2);
  await act(async () => void out.history!.undo());
  assert.equal(opacity().find((k) => k.id === 'b')?.t, Math.round((1 + 2 / FPS) * 1e6) / 1e6, 'back, moved');
  await act(async () => void out.history!.undo());
  assert.equal(opacity().find((k) => k.id === 'b')?.t, 1, 'back where it began');
});

test('a held arrow draws its keys where they will land while held, and blur ends it with its one commit', async () => {
  const inputs: string[] = [];
  const commits: string[] = [];
  const { m } = harness({ onKeysInput: (_m, g) => void inputs.push(g), onKeysCommit: (c) => void commits.push(c.gesture) });
  await click(keyEl(m, 'b'), xAt(1));
  await act(async () => key(keyEl(m, 'b'), 'keydown', 'ArrowRight'));
  await act(async () => key(keyEl(m, 'b'), 'keydown', 'ArrowRight', { repeat: true }));
  assert.ok(Math.abs(parseFloat(keyEl(m, 'b').style.getPropertyValue('translate')) - 2 * (PPS / FPS)) < 1e-6);
  assert.equal(commits.length, 0);
  await act(async () => m.find('.pu-timeline')!.dispatchEvent(new dom.FocusEvent('focusout', { bubbles: true, relatedTarget: dom.document.body })));
  assert.equal(commits.length, 1, 'focus gone: committed');
  assert.ok(inputs.length === 2 && inputs.every((g) => g === commits[0]), 'one gesture id for its inputs and its commit');
  assert.equal(keyEl(m, 'b').style.getPropertyValue('translate'), '');
});

test('focus: a copy landing beside the focused key joins them in a run, which takes the focus; a removed track gives it to the nearest name', async () => {
  const { m, out } = withHistory();
  const meta = dom.navigator.platform.toLowerCase().includes('mac') ? { metaKey: true } : { ctrlKey: true };
  await click(keyEl(m, 'b'), xAt(1));
  await act(async () => keyEl(m, 'b').focus());
  await act(async () => key(keyEl(m, 'b'), 'keydown', 'd', meta));
  const active = dom.document.activeElement as HTMLElement;
  assert.ok((active.getAttribute('data-pu-run') ?? '').split(' ').includes('b'), `the run has it: ${active.getAttribute('data-pu-run')}`);
  await act(async () => keyEl(m, 'e').focus());
  await act(async () => out.setRows(out.rows.filter((r) => r.id !== 'size')));
  assert.equal((dom.document.activeElement as HTMLElement).getAttribute('data-pu-name'), 'shape', 'the nearest row’s name');
});

test('⇧ holds a dragged key to the playhead alone', async () => {
  const { m, log } = harness();
  await click(m.find('[data-pu-ruler]')!, xAt(2.5));
  // d dragged 5 px past c (2): with ⇧ it does not hold to c, and lands on the frame after; near the playhead it holds.
  await dragKey(m, 'd', 1.5, 2 + 5 / PPS, { shiftKey: true });
  assert.equal(log.commits.at(-1)!.value.find((mv) => mv.key === 'd')!.t, Math.round((2 + 1 / FPS) * 1e6) / 1e6);
  await dragKey(m, 'e', 3, 2.5 + 4 / PPS, { shiftKey: true });
  assert.equal(log.commits.at(-1)!.value.find((mv) => mv.key === 'e')!.t, 2.5);
});

test('several keys dragged together stop at 0 and at the length as one', async () => {
  const { m, log } = harness();
  await click(keyEl(m, 'a'), xAt(0.5));
  await click(keyEl(m, 'b'), xAt(1), { shiftKey: true });
  await dragKey(m, 'b', 1, -3);
  let t = Object.fromEntries(log.commits.at(-1)!.value.map((mv) => [mv.key, mv.t]));
  assert.deepEqual([t.a, t.b], [0, 0.5]);
  await dragKey(m, 'b', 0.5, 9);
  t = Object.fromEntries(log.commits.at(-1)!.value.map((mv) => [mv.key, mv.t]));
  assert.deepEqual([t.a, t.b], [LENGTH - 0.5, LENGTH]);
});

test('under a finger the loupe stands 112 px above the finger, or beside it where there is no room', async () => {
  const { m } = harness();
  await click(keyEl(m, 'b'), xAt(1), { pointerType: 'touch' });
  const loupe = m.find<HTMLElement>('.pu-timeline__loupe')!;
  for (const [y, beside, top] of [[300, false, 188], [60, true, 60]] as const) {
    await act(async () => pointer(keyEl(m, 'b'), 'pointerdown', xAt(1), { pointerType: 'touch', y }));
    await act(async () => {
      pointer(dom, 'pointermove', xAt(1) + 20, { pointerType: 'touch', y });
      await frame();
    });
    assert.equal(loupe.hidden, false);
    assert.equal(loupe.hasAttribute('data-beside'), beside, `at ${y}`);
    assert.equal(loupe.style.top, `${top}px`);
    await act(async () => pointer(dom, 'pointerup', xAt(1) + 20, { pointerType: 'touch', y }));
  }
});

test('the loupe is whole inside the timeline: beside a finger near its end it stands before it', async () => {
  const { m } = harness();
  await click(keyEl(m, 'b'), xAt(1), { pointerType: 'touch' });
  const loupe = m.find<HTMLElement>('.pu-timeline__loupe')!;
  const size = (el: HTMLElement, width: number, height: number): void => {
    Object.defineProperty(el, 'offsetWidth', { configurable: true, value: width });
    Object.defineProperty(el, 'offsetHeight', { configurable: true, value: height });
  };
  size(loupe, 160, 30);
  const [right, bottom] = [640, 400];
  m.find<HTMLElement>('.pu-timeline')!.getBoundingClientRect = () => ({ left: 0, top: 0, x: 0, y: 0, width: right, height: bottom, right, bottom, toJSON() {} }) as DOMRect;
  await act(async () => pointer(keyEl(m, 'b'), 'pointerdown', xAt(1), { pointerType: 'touch', y: 60 }));
  /** Where it is seen from and to, whichever way it is laid from its place. */
  const at = async (x: number, y: number): Promise<{ from: number; to: number; top: number; bottom: number; beside: boolean }> => {
    await act(async () => {
      pointer(dom, 'pointermove', x, { pointerType: 'touch', y });
      await frame();
    });
    const beside = loupe.hasAttribute('data-beside');
    const wide = loupe.offsetWidth;
    const from = parseFloat(loupe.style.left) - (beside ? 0 : wide / 2);
    const middle = parseFloat(loupe.style.top);
    return { from, to: from + wide, top: middle - 15, bottom: middle + 15, beside };
  };
  assert.deepEqual(await at(300, 60), { from: 356, to: 516, top: 45, bottom: 75, beside: true });
  // After the finger there is just room, and then no more: it stands before it, as far away.
  assert.deepEqual(await at(420, 60), { from: 476, to: 636, top: 45, bottom: 75, beside: true });
  assert.deepEqual(await at(421, 60), { from: 205, to: 365, top: 45, bottom: 75, beside: true });
  assert.deepEqual(await at(right, 60), { from: 424, to: 584, top: 45, bottom: 75, beside: true });
  // Over the finger it goes with it as far as the edge. (4 px are left between.)
  assert.deepEqual(await at(620, 300), { from: 476, to: 636, top: 173, bottom: 203, beside: false });
  assert.deepEqual(await at(30, 300), { from: 4, to: 164, top: 173, bottom: 203, beside: false });
  // A finger that has gone out over the top still sees the whole of it.
  assert.deepEqual(await at(300, -20), { from: 356, to: 516, top: 4, bottom: 34, beside: true });
  // With less room than it is wide it begins at the edge, beside the finger or over it.
  size(loupe, 700, 30);
  assert.equal((await at(300, 60)).from, 4);
  assert.equal((await at(400, 300)).from, 4);
  await act(async () => pointer(dom, 'pointerup', 300, { pointerType: 'touch', y: 60 }));
});

test('the top edge: ⇧ ↑ steps 80, held to the most its tokens give', async () => {
  const heights: number[] = [];
  const { m } = harness({ resizable: true, height: 600, onHeight: (px) => void heights.push(px) });
  const edge = m.find<HTMLElement>('.pu-timeline__edge')!;
  assert.equal(edge.getAttribute('aria-valuemin'), '120');
  assert.equal(edge.getAttribute('aria-valuemax'), '720');
  assert.ok(Number(edge.getAttribute('aria-valuenow')) > 0);
  await act(async () => key(edge, 'keydown', 'ArrowUp', { shiftKey: true }));
  await act(async () => key(edge, 'keydown', 'End'));
  await act(async () => key(edge, 'keydown', 'ArrowDown', { shiftKey: true }));
  assert.deepEqual(heights, [680, 720, 520]);
  const { m: m2 } = harness({ resizable: true, height: 700, onHeight: (px) => void heights.push(px) });
  await act(async () => key(m2.host.querySelector<HTMLElement>('.pu-timeline__edge')!, 'keydown', 'ArrowUp', { shiftKey: true }));
  assert.equal(heights.at(-1), 720, 'held to the most');
});

test('a read-only popover: its fields and quick picks are off, and a rest on one sends nothing', async () => {
  const inputs: number[] = [];
  const { m } = harness({ onKeysCommit: undefined as never, onKeysInput: () => void inputs.push(1) });
  await click(keyEl(m, 'b'), xAt(1));
  await act(async () => key(keyEl(m, 'b'), 'keydown', 'Enter'));
  const dialog = dom.document.querySelector('[role="dialog"]')!;
  const pick = dialog.querySelector('.pu-keypopover__pick') as HTMLButtonElement;
  assert.equal(pick.disabled, true);
  assert.ok([...dialog.querySelectorAll('input')].every((i) => (i as HTMLInputElement).disabled || i.getAttribute('aria-disabled') === 'true'));
  await act(async () => pick.dispatchEvent(new dom.PointerEvent('pointerenter', { pointerType: 'mouse' })));
  assert.equal(inputs.length, 0);
});

test('a MessagesProvider’s timeline words reach the parts', () => {
  const m = mount(h(MessagesProvider, { messages: { timeline: { play: 'Lecture', timeline: 'Montage' } }, children: h(Timeline, { length: 2, fps: 24, time: 0, onTime() {}, rows: ROWS }, h(Timeline.Transport, { playing: false, onPlay() {} })) }));
  assert.equal(m.find('[data-pu-play]')!.getAttribute('aria-label'), 'Lecture');
  assert.equal(m.find('[role="treegrid"]')!.getAttribute('aria-label'), 'Montage');
  assert.equal(m.find('[data-pu-ruler]') === null, true);
});

test('Space on a plain button of the head (the zoom’s read-out) presses it and does not play', async () => {
  let plays = 0;
  const { m } = harness({}, [h(Timeline.Transport, { key: 't', playing: false, onPlay: () => void (plays += 1) })]);
  const readout = m.find<HTMLButtonElement>('.pu-timeline__readout')!;
  await act(async () => readout.focus());
  await act(async () => key(readout, 'keydown', ' '));
  assert.equal(plays, 0);
});

test('a row is named by its name alone', () => {
  const { m } = harness();
  const row = m.find('[role="row"][data-row="opacity"]')!;
  const name = dom.document.getElementById(row.getAttribute('aria-labelledby')!)!;
  assert.equal(name.textContent, 'Opacity');
  assert.equal(m.find('[data-pu-name="opacity"]')!.getAttribute('aria-labelledby'), row.getAttribute('aria-labelledby'));
});

test('rows of one name are told apart by the number each is given: after the name, and said with it wherever the row is said', async () => {
  const rows: TimelineRow[] = [
    { kind: 'bar', id: 'a', name: 'Title', ordinal: 1, from: 0, to: 2, open: true },
    { kind: 'track', id: 'blur', name: 'Blur', ordinal: 2, depth: 1, keys: [{ id: 'k', t: 1, v: 1, ease: 'linear' }] },
    { kind: 'bar', id: 'b', name: 'Title', ordinal: 2, from: 1, to: 3 },
    { kind: 'bar', id: 'c', name: 'Shape', from: 1, to: 3 },
  ];
  const { m } = harness({}, undefined, rows);
  const nameOf = (id: string): HTMLElement => m.find<HTMLElement>(`[data-pu-name="${id}"]`)!;
  const said = (id: string): string | null => dom.document.getElementById(nameOf(id).getAttribute('aria-labelledby')!)!.getAttribute('aria-label');
  const drawn = (id: string): (string | null)[] => [...nameOf(id).querySelectorAll('.pu-timeline__title, .pu-timeline__ordinal')].map((el) => el.textContent);
  assert.deepEqual(['a', 'blur', 'b', 'c'].map(said), ['Title #1', 'Blur #2', 'Title #2', 'Shape']);
  assert.deepEqual(['a', 'blur', 'b', 'c'].map(drawn), [['Title', '#1'], ['Blur', '#2'], ['Title', '#2'], ['Shape']]);
  assert.equal(nameOf('b').querySelector('.pu-timeline__ordinal')!.getAttribute('aria-hidden'), 'true', 'said once, with the name');
  assert.deepEqual(m.all('[data-pu-bar]').map((el) => [el.getAttribute('aria-label'), el.querySelector('.pu-timeline__label')!.textContent]), [['Title #1', 'Title #1'], ['Title #2', 'Title #2'], ['Shape', 'Shape']]);
  assert.match(keyEl(m, 'k').getAttribute('aria-label')!, /^Blur #2, keyframe at 1\.00/);
  assert.equal(nameOf('a').querySelector('.pu-timeline__twist')!.getAttribute('aria-label'), 'Fold: Title #1');
  await act(async () => keyEl(m, 'k').dispatchEvent(new dom.MouseEvent('dblclick', { bubbles: true, detail: 2 })));
  const dialog = dom.document.querySelector('[role="dialog"]')!;
  assert.equal(dialog.getAttribute('aria-label'), 'Keyframe of Blur #2 at 1.00 seconds');
  assert.equal(dialog.querySelector('.pu-keypopover__row')!.textContent, 'Blur #2');
});

test('a group of the rows by moment has its number too, and the word of it is one of the timeline’s', () => {
  const page = h(Timeline, { length: 4, fps: 24, time: 0, onTime() {}, rows: ROWS, rowsBy: 'moment', groups: [{ id: 'one', name: 'Comes in', ordinal: 1, t: 0, ids: ['title'] }, { id: 'two', name: 'Comes in', ordinal: 2, t: 1, ids: ['shape'] }] });
  const m = mount(h(MessagesProvider, { messages: { timeline: { ordinal: (n) => `no. ${n}` } }, children: page }));
  assert.deepEqual(m.all('.pu-timeline__ordinal').map((el) => el.textContent), ['no. 1', 'no. 2']);
  assert.deepEqual(m.all('[data-pu-group]').map((el) => el.getAttribute('aria-label')), ['Comes in no. 1', 'Comes in no. 2']);
});

// ------------------------------------------------------------------------------------- the third review's asks

test('a word of the easing parts translated once reads the same in the timeline: its menus and its quick picks', async () => {
  const ease = { easyEase: 'Aisé', easeNames: { out: 'Sortie' } };
  const m = mount(h(MessagesProvider, { messages: { ease }, children: h(Timeline, { length: LENGTH, fps: FPS, time: 0, onTime() {}, rows: ROWS, onKeysCommit() {} }) }));
  const b = keyEl(m, 'b');
  await act(async () => b.dispatchEvent(new dom.MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: 400, clientY: 40 })));
  const lines = [...dom.document.querySelectorAll('[role^="menuitem"]')].map((x) => x.textContent ?? '');
  assert.ok(lines.some((l) => l.startsWith('Aisé')), lines.join(' | '));
  await act(async () => key(dom.document.querySelector('[role="menu"]') as HTMLElement, 'keydown', 'Escape'));
  await act(async () => key(keyEl(m, 'b'), 'keydown', 'Enter'));
  const picks = [...dom.document.querySelectorAll('.pu-keypopover__pick')].map((x) => x.getAttribute('aria-label'));
  assert.ok(picks.includes('Sortie'), picks.join(' | '));
  // And its pictures are theirs: each quick pick draws the easing parts' glyph, not one of the timeline's own.
  const drawn = [...dom.document.querySelectorAll('.pu-keypopover__pick')].map((x) => x.querySelectorAll(':scope > .pu-easeglyph').length);
  assert.ok(drawn.length > 0 && drawn.every((n) => n === 1), drawn.join(' '));
});

/** A task's end: what the timeline decides about focus that went away is decided then. */
const tick = () => act(async () => new Promise((done) => setTimeout(done, 0)));
/** Where focus is, said shortly. */
const focusNow = (): string => {
  const a = dom.document.activeElement as HTMLElement | null;
  if (!a || a === dom.document.body) return 'body';
  return a.getAttribute('data-pu-run') ? `run:${a.getAttribute('data-pu-run')}` : (a.getAttribute('data-pu-key') ?? a.getAttribute('data-pu-name') ?? a.id ?? a.tagName);
};
/** The opacity track's rows with key b moved, or taken away. */
const withB = (rows: readonly TimelineRow[], t: number | null): TimelineRow[] =>
  rows.map((r) => (r.id === 'opacity' && r.kind === 'track' ? { ...r, keys: t === null ? r.keys.filter((k) => k.id !== 'b') : r.keys.map((k) => (k.id === 'b' ? { ...k, t } : k)) } : r));

/** Opens b's popover, types a time into it, and closes it by Esc: where is focus then? */
async function editTimeAndClose(m: M, typed: string): Promise<string | null> {
  await click(keyEl(m, 'b'), xAt(1));
  await act(async () => keyEl(m, 'b').focus());
  await act(async () => key(keyEl(m, 'b'), 'keydown', 'Enter'));
  const dialog = dom.document.querySelector('[role="dialog"]')!;
  const time = dialog.querySelectorAll('input')[1] as HTMLInputElement;
  await act(async () => time.focus());
  const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(time), 'value')!.set!;
  await act(async () => {
    setter.call(time, typed);
    time.dispatchEvent(new dom.Event('input', { bubbles: true }));
  });
  await act(async () => key(time, 'keydown', 'Enter'));
  // The commit changed the rows: the field typed in keeps the keyboard.
  assert.ok(dom.document.activeElement === time, `still in the Time field: ${focusNow()}`);
  // A task between the presses, as a person's hand leaves: the field's own Esc puts its focus down (on the body) and
  // the popover's closes it.
  for (let i = 0; i < 3 && dom.document.querySelector('[role="dialog"]'); i += 1) {
    await act(async () => key(dom.document.activeElement as HTMLElement, 'keydown', 'Escape'));
    await tick();
  }
  const a = dom.document.activeElement as HTMLElement | null;
  return a === dom.document.body ? 'body' : (a?.getAttribute('data-pu-run') ? `run:${a.getAttribute('data-pu-run')}` : (a?.getAttribute('data-pu-key') ?? a?.getAttribute('data-pu-name') ?? a?.tagName ?? null));
}

test('the popover closed after its time was typed: focus on the key, on the run it joined, or on from there when it is gone', async () => {
  const still = withHistory();
  assert.equal(await editTimeAndClose(still.m, '1.25'), 'b', 'still a key');
  still.m.unmount();
  // 2 s less a frame is 7.7 px from c at fit: one run.
  const joined = withHistory();
  const where = await editTimeAndClose(joined.m, String(2 - 1 / FPS));
  assert.ok(where?.startsWith('run:') && where.includes('b'), `in the run: ${where}`);
  joined.m.unmount();
  // Backwards: a frame after a, the run is "a b"; on from b's old moment would be c.
  const back = withHistory();
  const behind = await editTimeAndClose(back.m, String(0.5 + 1 / FPS));
  assert.ok(behind?.startsWith('run:') && behind.includes('b'), `in the run behind it: ${behind}`);
  back.m.unmount();
  // Gone: the consumer takes it away while the popover is open.
  const gone = withHistory();
  await click(keyEl(gone.m, 'b'), xAt(1));
  await act(async () => keyEl(gone.m, 'b').focus());
  await act(async () => key(keyEl(gone.m, 'b'), 'keydown', 'Enter'));
  await act(async () => gone.out.setRows(gone.out.rows.map((r) => (r.id === 'opacity' && r.kind === 'track' ? { ...r, keys: r.keys.filter((k) => k.id !== 'b') } : r))));
  for (let i = 0; i < 3 && dom.document.querySelector('[role="dialog"]'); i += 1) await act(async () => key(dom.document.activeElement as HTMLElement, 'keydown', 'Escape'));
  await act(async () => new Promise((done) => setTimeout(done, 0)));
  assert.equal((dom.document.activeElement as HTMLElement).getAttribute('data-pu-key'), 'c', 'on to the next key of its track');
});

test('an undo that takes the focused key away leaves focus in the timeline', async () => {
  const { m, out } = withHistory();
  const meta = dom.navigator.platform.toLowerCase().includes('mac') ? { metaKey: true } : { ctrlKey: true };
  await click(m.find('[data-pu-name="opacity"]')!, 210);
  // K adds a key at the playhead (0): focus it, then undo the add.
  await act(async () => key(m.find('[data-pu-name="opacity"]')!, 'keydown', 'k'));
  const added = (out.rows.find((r) => r.id === 'opacity') as TrackRow).keys.find((k) => !['a', 'b', 'c'].includes(k.id))!;
  await act(async () => keyEl(m, added.id).focus());
  await act(async () => void out.history!.undo());
  assert.ok(keyEl(m, added.id) === undefined, 'gone');
  assert.equal((dom.document.activeElement as HTMLElement).getAttribute('data-pu-key'), 'a', 'the next key of its track');
  void meta;
});

test('focus the user took away is never taken back: put down on the page, a rows change, an undo of the page', async () => {
  const { m, out } = withHistory();
  const b = keyEl(m, 'b');
  await click(b, xAt(1));
  await act(async () => b.focus());
  // A held → commits one move of b; then a press on the page where nothing takes focus puts it on the body.
  await act(async () => key(b, 'keydown', 'ArrowRight'));
  await act(async () => key(keyEl(m, 'b'), 'keyup', 'ArrowRight'));
  assert.equal(out.commits, 1);
  const blank = dom.document.createElement('div');
  dom.document.body.append(blank);
  await act(async () => blank.dispatchEvent(new dom.PointerEvent('pointerdown', { bubbles: true, pointerId: 1 })));
  await act(async () => (dom.document.activeElement as HTMLElement).blur());
  await tick();
  assert.equal(focusNow(), 'body');
  // The page's own history undoes the move: the rows change and b's element with them.
  await act(async () => void out.history!.undo());
  assert.equal(focusNow(), 'body', 'not back on the key');
  await act(async () => out.setRows(withB(out.rows, null)));
  assert.equal(focusNow(), 'body', 'nor on from it when it goes');
  blank.remove();
});

test('focus taken into another part’s popover: when that popover goes and the rows change, the timeline takes none', async () => {
  const { m, out } = withHistory();
  const other = dom.document.createElement('div');
  other.setAttribute('data-pu-popover', '');
  const field = dom.document.createElement('input');
  other.append(field);
  dom.document.body.append(other);
  await act(async () => keyEl(m, 'b').focus());
  await act(async () => field.focus());
  await tick();
  other.remove();
  await act(async () => out.setRows(withB(out.rows, 1.5)));
  assert.equal(focusNow(), 'body');
  await act(async () => out.setRows(withB(out.rows, null)));
  assert.equal(focusNow(), 'body');
});

test('focus in a field elsewhere on the page stays there through a rows change that takes its key away', async () => {
  const { m, out } = withHistory();
  const field = dom.document.createElement('input');
  field.id = 'elsewhere';
  dom.document.body.append(field);
  await act(async () => keyEl(m, 'b').focus());
  // In the very task focus moved (the page answering its focus): the rows change before the timeline has forgotten.
  await act(async () => {
    field.focus();
    out.setRows(withB(out.rows, 1.5));
  });
  assert.equal(focusNow(), 'elsewhere', 'in the same task');
  await tick();
  await act(async () => out.setRows(withB(out.rows, null)));
  assert.equal(focusNow(), 'elsewhere');
  field.remove();
});

test('another part’s popover open over the timeline is not the timeline’s: leaving for it is leaving', async () => {
  const out = { setRows: (_r: readonly TimelineRow[]) => undefined as void, rows: ROWS as readonly TimelineRow[], setOther: (_o: boolean) => undefined as void };
  function Page() {
    const [rows, setRows] = useState<readonly TimelineRow[]>(ROWS);
    const [other, setOther] = useState(false);
    out.setRows = setRows;
    out.rows = rows;
    out.setOther = setOther;
    return h(
      'div',
      null,
      h(Timeline, { length: LENGTH, fps: FPS, time: 0, onTime() {}, rows, onKeysCommit() {} }),
      // A sibling of the timeline in the same React tree, standing over its lanes.
      h(Popover, { label: 'Other', open: other, onOpenChange: setOther, anchor: { x: 400, y: 40 }, children: h('input', { id: 'theirs' }) }),
    );
  }
  const m = mount(h(Page));
  await act(async () => keyEl(m, 'b').focus());
  await act(async () => out.setOther(true));
  await tick();
  assert.equal(focusNow(), 'theirs', 'their popover took focus');
  await act(async () => out.setOther(false));
  await tick();
  // Their popover gave focus back to what had it, the key: that is theirs to do. Now away again, for nothing.
  await act(async () => (dom.document.activeElement as HTMLElement).blur());
  await tick();
  await act(async () => out.setRows(withB(out.rows, null)));
  assert.equal(focusNow(), 'body');
});

test('a key deleted from the menu the timeline opened for it: focus goes on to the next key of its track', async () => {
  const { m } = withHistory();
  const b = keyEl(m, 'b');
  await click(b, xAt(1));
  await act(async () => b.focus());
  await act(async () => key(b, 'keydown', 'F10', { shiftKey: true }));
  const line = [...dom.document.querySelectorAll<HTMLElement>('[role^="menuitem"]')].find((x) => (x.textContent ?? '').startsWith('Delete'))!;
  assert.ok(line, 'a Delete line');
  await act(async () => line.focus());
  await tick();
  await act(async () => line.click());
  await tick();
  assert.ok(keyEl(m, 'b') === undefined, 'deleted');
  assert.equal(focusNow(), 'c');
});

test('two timelines on a page: one never takes focus for the other, and each keeps its own', async () => {
  const one = withHistory();
  const two = withHistory();
  const keyIn = (host: HTMLElement, id: string) => host.querySelector<HTMLElement>(`[data-pu-key="${id}"]`)!;
  await act(async () => keyIn(one.m.host, 'b').focus());
  await act(async () => keyIn(two.m.host, 'b').focus());
  await tick();
  await act(async () => one.out.setRows(withB(one.out.rows, null)));
  assert.ok(two.m.host.contains(dom.document.activeElement), 'still in the second');
  assert.equal(focusNow(), 'b');
  // The second's own key goes while it has focus: it lands in the second, on c.
  await act(async () => two.out.setRows(withB(two.out.rows, null)));
  assert.ok(two.m.host.contains(dom.document.activeElement), 'in the second');
  assert.equal(focusNow(), 'c');
});

// ------------------------------------------------------------------------------------- the fourth review's asks

const translateOf = (el: HTMLElement | undefined): number => parseFloat(el?.style.getPropertyValue('translate') || '0');

test('a time stepped in the key’s popover is drawn on the timeline as it changes, for a consumer that applies commits only: one commit under its inputs’ gesture; Esc puts it back', async () => {
  const gestures: string[] = [];
  const { m, log } = harness({ onKeysInput: (moves, g) => void (log.inputs.push([...moves]), gestures.push(g)) });
  await click(keyEl(m, 'b'), xAt(1));
  await act(async () => key(keyEl(m, 'b'), 'keydown', 'Enter'));
  const time = dom.document.querySelectorAll<HTMLInputElement>('[role="dialog"] input')[1]!;
  await act(async () => time.focus());
  await act(async () => key(time, 'keydown', 'ArrowUp'));
  for (let i = 0; i < 2; i += 1) await act(async () => key(time, 'keydown', 'ArrowUp', { repeat: true }));
  assert.equal(log.inputs.length, 3);
  assert.equal(log.commits.length, 0);
  assert.equal(keyEl(m, 'b').getAttribute('data-t'), '1', 'the rows are as they were');
  assert.ok(Math.abs(translateOf(keyEl(m, 'b')) - 3 * (PPS / FPS)) < 1e-6, `drawn 3 frames on: ${keyEl(m, 'b').style.getPropertyValue('translate')}`);
  assert.equal(translateOf(keyEl(m, 'c')), 0, 'its neighbour stays');
  await act(async () => key(time, 'keydown', 'Enter'));
  assert.equal(log.commits.length, 1, 'one commit');
  assert.equal(log.cancels, 0, 'and no cancel before it');
  assert.ok(gestures.every((g) => g === log.commits[0]!.gesture), 'its inputs’ gesture');
  assert.equal(keyEl(m, 'b').getAttribute('data-t'), String(Math.round((1 + 3 / FPS) * 1e6) / 1e6));
  assert.equal(keyEl(m, 'b').style.getPropertyValue('translate'), '', 'drawn where the rows now put it, once');
  // Esc in the middle: put back, told as a cancel, nothing committed.
  await act(async () => key(time, 'keydown', 'ArrowDown'));
  assert.ok(translateOf(keyEl(m, 'b')) < 0);
  await act(async () => key(time, 'keydown', 'Escape'));
  assert.equal(log.cancels, 1);
  assert.equal(log.commits.length, 1);
  assert.equal(keyEl(m, 'b').style.getPropertyValue('translate'), '');
});

test('a run of which the popover moves one key is drawn as its keys while it moves, and as a run again at rest', async () => {
  const rows = ROWS.map((r) => (r.id === 'opacity' && r.kind === 'track' ? { ...r, keys: r.keys.map((k) => (k.id === 'b' ? { ...k, t: 0.5 + 1 / FPS } : k)) } : r));
  const popover = h(Timeline.KeyPopover, { key: 'kp', row: 'opacity', keys: ['b'], open: true, onOpenChange() {} });
  const { m, log } = harness({}, [h(Timeline.Ruler, { key: 'r' }), popover], rows);
  assert.equal(keyEl(m, 'b').getAttribute('data-pu-run'), 'a b', 'a run at rest');
  const time = dom.document.querySelectorAll<HTMLInputElement>('[role="dialog"] input')[1]!;
  await act(async () => time.focus());
  await act(async () => key(time, 'keydown', 'ArrowUp'));
  const b = keyEl(m, 'b');
  assert.ok(!b.hasAttribute('data-pu-run'), 'b drawn on its own');
  assert.ok(Math.abs(translateOf(b) - PPS / FPS) < 1e-6, `b drawn a frame on: ${b.style.getPropertyValue('translate')}`);
  assert.equal(translateOf(keyEl(m, 'a')), 0, 'a stays');
  assert.ok(!keyEl(m, 'a').hasAttribute('data-pu-run'));
  // Put back by Esc: the run is one again.
  await act(async () => key(time, 'keydown', 'Escape'));
  assert.equal(log.cancels, 1);
  assert.equal(log.commits.length, 0);
  assert.equal(keyEl(m, 'b').getAttribute('data-pu-run'), 'a b', 'the run again at rest');
  assert.equal(keyEl(m, 'b').style.getPropertyValue('translate'), '');
});

test('the card of several keys that differ: a value typed is theirs all, also the first one’s; a reset sets nothing, for a keyframe has none', async () => {
  const card = [h(Timeline.Ruler, { key: 'r' }), h(Timeline.KeyPopover, { key: 'kp', row: 'opacity', keys: ['a', 'b', 'c'], open: true, onOpenChange() {} })];
  const { log } = harness({}, card);
  await act(async () => void dom.document.querySelector('.pu-keypopover .pu-value-row__name')!.dispatchEvent(new dom.MouseEvent('dblclick', { bubbles: true })));
  assert.equal(log.commits.length, 0);
  const value = dom.document.querySelector<HTMLInputElement>('.pu-keypopover input')!;
  await act(async () => value.focus());
  await typeInto(value, '0');
  await act(async () => key(value, 'keydown', 'Enter'));
  assert.deepEqual(log.commits.map((c) => c.value.map((move) => [move.key, move.v])), [[['a', 0], ['b', 0], ['c', 0]]]);
  cleanup();
  dom.document.documentElement.setAttribute('data-density', 'touch');
  try {
    const touched = harness({}, card);
    await act(async () => dom.document.querySelector<HTMLElement>('.pu-keypopover .pu-value-row__readout')!.click());
    const reset = dom.document.querySelector<HTMLButtonElement>('.pu-dial__reset')!;
    assert.equal(reset.disabled, true);
    const figure = dom.document.querySelector<HTMLElement>('.pu-dial__figure')!;
    await act(async () => {
      figure.click();
      figure.click();
    });
    assert.equal(touched.log.commits.length, 0);
  } finally {
    dom.document.documentElement.removeAttribute('data-density');
  }
});

test('the card’s dial, dragged on a page that applies every input: it follows the pointer, step by step', async () => {
  dom.document.documentElement.setAttribute('data-density', 'touch');
  try {
    const told: number[] = [];
    const rowsOf = (v: number): TimelineRow[] => ROWS.map((r) => (r.kind === 'track' ? { ...r, keys: r.keys.map((k) => (k.id === 'a' ? { ...k, v } : k)) } : r));
    function Page() {
      const [v, setV] = useState(20);
      const onKeysInput = (moves: readonly KeyMove[]): void => {
        told.push(moves[0]!.v!);
        setV(moves[0]!.v!);
      };
      return h(Timeline, { length: LENGTH, fps: FPS, time: 0, onTime() {}, rows: rowsOf(v), selected: ['a'], onSelect() {}, onKeysInput, onKeysCommit() {} }, [h(Timeline.Ruler, { key: 'r' }), h(Timeline.KeyPopover, { key: 'kp', row: 'opacity', keys: ['a'], open: true, onOpenChange() {} })]);
    }
    mount(h(Page));
    await act(async () => dom.document.querySelector<HTMLElement>('.pu-keypopover .pu-value-row__readout')!.click());
    const ruler = dom.document.querySelector<HTMLElement>('.pu-dial__ruler')!;
    await act(async () => pointer(ruler, 'pointerdown', 150));
    for (const x of [142, 134, 126, 118]) {
      await act(async () => {
        pointer(ruler, 'pointermove', x);
        await frame();
      });
    }
    assert.deepEqual(told, [21, 22, 23, 24]);
  } finally {
    dom.document.documentElement.removeAttribute('data-density');
  }
});

test('a part’s preview and its commit: under one gesture one commit and no cancel; a commit that changes nothing is that gesture’s cancel', async () => {
  let tl: TimelineShared | null = null;
  function Probe() {
    tl = useTimeline();
    return null;
  }
  const { m, log } = harness({}, [h(Timeline.Ruler, { key: 'r' }), h(Probe, { key: 'p' })]);
  const later: KeyMove[] = [{ row: 'opacity', key: 'b', t: 1.5 }];
  await act(async () => tl!.previewKeys(later, 'scrub:9001'));
  assert.ok(translateOf(keyEl(m, 'b')) > 0);
  await act(async () => tl!.commitKeys(later, 'Keyframe time', 'type', undefined, 'scrub:9001'));
  assert.deepEqual([log.commits.length, log.cancels, log.commits[0]!.gesture], [1, 0, 'scrub:9001']);
  // Moved there and dialled back: nothing changes, so nothing is committed and the inputs are cancelled.
  const here: KeyMove[] = [{ row: 'opacity', key: 'b', t: 1.5 }];
  await act(async () => tl!.previewKeys([{ row: 'opacity', key: 'b', t: 2.5 }], 'scrub:9002'));
  await act(async () => tl!.commitKeys(here, 'Keyframe time', 'type', undefined, 'scrub:9002'));
  assert.deepEqual([log.commits.length, log.cancels], [1, 1]);
  assert.equal(keyEl(m, 'b').style.getPropertyValue('translate'), '');
  // Another gesture's commit while one is previewed: the preview is cancelled first.
  await act(async () => tl!.previewKeys([{ row: 'opacity', key: 'b', t: 2.5 }], 'scrub:9003'));
  await act(async () => tl!.commitKeys([{ row: 'opacity', key: 'b', t: 1.5, ease: 'in' }], 'Easing', 'menu'));
  assert.deepEqual([log.commits.length, log.cancels], [2, 2]);
  assert.notEqual(log.commits[1]!.gesture, 'scrub:9003');
});

test('a held arrow whose key is taken away before its release commits the keys that are left, and never brings the gone one back', async () => {
  const { m, out } = withHistory();
  await click(keyEl(m, 'b'), xAt(1));
  await click(keyEl(m, 'd'), xAt(1.5), { shiftKey: true });
  await act(async () => key(keyEl(m, 'd'), 'keydown', 'ArrowRight'));
  await act(async () => out.setRows(withB(out.rows, null)));
  await act(async () => key(keyEl(m, 'd'), 'keyup', 'ArrowRight'));
  assert.equal(out.commits, 1);
  const opacity = out.rows.find((r) => r.id === 'opacity') as TrackRow;
  assert.ok(!opacity.keys.some((k) => k.id === 'b'), 'b stays gone');
  const size = out.rows.find((r) => r.id === 'size') as TrackRow;
  assert.equal(size.keys.find((k) => k.id === 'd')?.t, Math.round((1.5 + 1 / FPS) * 1e6) / 1e6);
});

test('H while an arrow is held: the nudge is committed first and the easing is given where the key now stands', async () => {
  const { m, out } = withHistory();
  await click(keyEl(m, 'b'), xAt(1));
  await act(async () => key(keyEl(m, 'b'), 'keydown', 'ArrowRight'));
  await act(async () => key(keyEl(m, 'b'), 'keydown', 'ArrowRight', { repeat: true }));
  await act(async () => key(keyEl(m, 'b'), 'keydown', 'h'));
  const b = (out.rows.find((r) => r.id === 'opacity') as TrackRow).keys.find((k) => k.id === 'b')!;
  assert.equal(b.ease, 'hold');
  assert.equal(b.t, Math.round((1 + 2 / FPS) * 1e6) / 1e6, 'not taken back to where it was');
  assert.equal(out.steps, 2);
});

test('two fingers zoom while it plays: a moment given anew leaves the lanes as near as the fingers have them, and it is their zoom that is told', () =>
  withTimers(async (tick) => {
    const told: number[] = [];
    const page = (time: number): ReactNode => h(Timeline, { length: LENGTH, fps: FPS, rows: ROWS, time, onTime: () => {}, onZoom: (zoom: number) => void told.push(zoom) }, h(Timeline.Ruler), h(Timeline.Playhead));
    const m = mount(page(0));
    const [flag, sheet, body] = ['.pu-timeline__flag', '.pu-timeline__sheet', '.pu-timeline__body'].map((part) => m.find<HTMLElement>(part)!) as [HTMLElement, HTMLElement, HTMLElement];
    let near = 1;
    for (const n of [1, 2, 3]) {
      await act(async () => void wheel(body, { ctrlKey: true, deltaY: -20, x: 500, y: 60 }));
      near *= Math.exp(0.2);
      m.render(page(n / FPS));
      const pps = (760 * near - 24) / LENGTH;
      const drawn = [sheet.style.getPropertyValue('--pu-timeline-pps'), flag.style.getPropertyValue('--pu-timeline-at')].map(parseFloat) as [number, number];
      assert.ok(Math.abs(drawn[0] - pps) < 1e-6, `${drawn[0]} px a second for ${pps}`);
      assert.ok(Math.abs(drawn[1] - (12 + (n / FPS) * pps)) < 1e-6, `the playhead at ${drawn[1]}`);
    }
    await tick(200);
    assert.deepEqual(told.map((zoom) => zoom.toFixed(6)), [near.toFixed(6)]);
  }));

test('folded in the middle of a pinch, the lanes are back as near as it left them, or as near as the application keeps them', () =>
  withTimers(async (tick) => {
    for (const kept of [false, true]) {
      const told: number[] = [];
      const page = (folded: boolean, time = 0): ReactNode =>
        h(Timeline, { length: LENGTH, fps: FPS, rows: ROWS, time, onTime: () => {}, folded, ...(kept ? { zoom: 1 } : {}), onZoom: (zoom: number) => void told.push(zoom) }, h(Timeline.Ruler), h(Timeline.Playhead));
      const m = mount(page(false));
      const body = (): HTMLElement => m.find<HTMLElement>('.pu-timeline__body')!;
      const pinch = () => act(async () => void wheel(body(), { ctrlKey: true, deltaY: -20 }));
      await pinch();
      m.render(page(true));
      m.render(page(false));
      m.render(page(false, 1));
      const pps = (760 * (kept ? 1 : Math.exp(0.2)) - 24) / LENGTH;
      const drawn = [m.find<HTMLElement>('.pu-timeline__sheet')!.style.getPropertyValue('--pu-timeline-pps'), m.find<HTMLElement>('.pu-timeline__flag')!.style.getPropertyValue('--pu-timeline-at')].map(parseFloat) as [number, number];
      assert.ok(Math.abs(drawn[0] - pps) < 1e-6, `${drawn[0]} px a second for ${pps}`);
      assert.ok(Math.abs(drawn[1] - (12 + pps)) < 1e-6, `the playhead at ${drawn[1]}`);
      await tick(200);
      assert.deepEqual(told.map((zoom) => zoom.toFixed(6)), [Math.exp(0.2).toFixed(6)]);
      // The next begins anew: about the playhead where it stands by then, a second on.
      await pinch();
      const next = (760 * (kept ? 1 : Math.exp(0.2)) * Math.exp(0.2) - 24) / LENGTH;
      assert.ok(Math.abs(body().scrollLeft - (next - pps)) < 0.01, `scrolled to ${body().scrollLeft}`);
      m.unmount();
    }
  }));

test('an application that refuses a zoom, holds it to a limit or takes it late: the lanes are drawn as near as they are given once the pinch ends', () =>
  withTimers(async (tick) => {
    const answers: Record<string, (asked: number) => number> = { refused: () => 1, capped: (asked) => Math.min(asked, 1.5), late: () => 1 };
    for (const [how, answer] of Object.entries(answers)) {
      let give: (zoom: number) => void = () => {};
      let asked = 0;
      const App = (): ReactNode => {
        const [zoom, setZoom] = useState(1);
        give = setZoom;
        return h(Timeline, { length: LENGTH, fps: FPS, rows: ROWS, time: 1, onTime: () => {}, zoom, onZoom: (next: number) => (asked = next, setZoom(answer(next))) }, h(Timeline.Ruler), h(Timeline.Playhead));
      };
      const m = mount(h(App));
      const [flag, sheet, body] = ['.pu-timeline__flag', '.pu-timeline__sheet', '.pu-timeline__body'].map((part) => m.find<HTMLElement>(part)!) as [HTMLElement, HTMLElement, HTMLElement];
      const before = sheet.style.width;
      const stands = (zoom: number, why: string): void => {
        const wide = 760 * zoom;
        const drawn = [sheet.style.getPropertyValue('--pu-timeline-pps'), flag.style.getPropertyValue('--pu-timeline-at')].map(parseFloat) as [number, number];
        assert.ok(Math.abs(drawn[0] - (wide - 24) / LENGTH) < 1e-6 && Math.abs(drawn[1] - (12 + (wide - 24) / LENGTH)) < 1e-6, `${how}, ${why}: ${drawn}`);
        assert.ok(sheet.style.width.includes(`${wide}px`), `${how}, ${why}: ${sheet.style.width} for ${wide}`);
      };
      for (let n = 0; n < 4; n += 1) await act(async () => void wheel(body, { ctrlKey: true, deltaY: -20, x: 500, y: 60 }));
      stands(asked || Math.exp(0.8), 'under the fingers');
      await tick(200);
      assert.ok(Math.abs(asked - Math.exp(0.8)) < 1e-9);
      stands(answer(asked), 'answered');
      if (answer(asked) === 1) assert.equal(sheet.style.width, before);
      // What the pinch was about stays where it was, here the playhead: the lanes go by as much as it is farther along them.
      const pps = (760 * answer(asked) - 24) / LENGTH;
      assert.ok(Math.abs(body.scrollLeft - (pps - 736 / LENGTH)) < 0.5, `${how}: scrolled to ${body.scrollLeft}`);
      if (how === 'late') {
        act(() => give(asked));
        stands(asked, 'taken');
        assert.ok(Math.abs(body.scrollLeft - (760 * (asked - 1)) / LENGTH) < 0.5, `scrolled to ${body.scrollLeft}`);
        // A zoom of the application's own is about nothing.
        const at = body.scrollLeft;
        act(() => give(3));
        stands(3, 'its own');
        assert.equal(body.scrollLeft, at);
      }
      // The next pinch goes on from what is drawn.
      const from = how === 'late' ? 3 : answer(asked);
      await act(async () => void wheel(body, { ctrlKey: true, deltaY: -5, x: 500, y: 60 }));
      stands(from * Math.exp(0.05), 'the next');
      await tick(200);
      m.unmount();
    }
  }));

test('a run keeps the key of it that has the keyboard: a zoom that joins it and parts it again leaves focus on that key', async () => {
  const rows = ROWS.map((r) => (r.id === 'opacity' && r.kind === 'track' ? { ...r, keys: r.keys.map((k) => (k.id === 'b' ? { ...k, t: 0.5 + 1 / FPS } : k)) } : r));
  const { m } = withHistory({ defaultZoom: 1.5 }, rows);
  assert.ok(!keyEl(m, 'b').hasAttribute('data-pu-run'), 'apart at 1.5');
  await act(async () => keyEl(m, 'b').focus());
  await act(async () => key(keyEl(m, 'b'), 'keydown', '-'));
  assert.equal(focusNow(), 'run:a b', 'the run they joined');
  await act(async () => key(dom.document.activeElement as HTMLElement, 'keydown', '+'));
  assert.equal(focusNow(), 'b', 'parted: back on b, not on the run’s first');
});

test('a held arrow on keys, then on a bar: the keys’ nudge is committed before the bar’s begins, each its own gesture', async () => {
  const { m, log } = harness();
  await click(keyEl(m, 'b'), xAt(1));
  await act(async () => key(keyEl(m, 'b'), 'keydown', 'ArrowRight'));
  const bar = m.find<HTMLElement>('[data-pu-bar="title"]')!;
  await act(async () => key(bar, 'keydown', 'ArrowRight'));
  assert.equal(log.commits.length, 1, 'the keys committed when the bar’s nudge began');
  await act(async () => key(m.find<HTMLElement>('[data-pu-bar="title"]')!, 'keyup', 'ArrowRight'));
  assert.equal(log.bars.length, 1);
  assert.equal(log.bars[0]!.value.from, Math.round((0.5 + 1 / FPS) * FPS) / FPS, 'the bar one frame on, not two');
  assert.notEqual(log.bars[0]!.gesture, log.commits[0]!.gesture);
});

test('focus put down on the page while the rows change in that very task is not taken back', async () => {
  const { m, out } = withHistory();
  await act(async () => keyEl(m, 'b').focus());
  await act(async () => {
    (dom.document.activeElement as HTMLElement).blur();
    out.setRows(withB(out.rows, 1.5));
  });
  assert.equal(focusNow(), 'body', 'in the task');
  await tick();
  await act(async () => out.setRows(withB(out.rows, 1.25)));
  assert.equal(focusNow(), 'body', 'after it');
});

test('a focused key that goes with a blur of its own (as a browser may tell its removal): focus goes on to the next key once the task is over', async () => {
  const { m, out } = withHistory();
  const b = keyEl(m, 'b');
  await act(async () => b.focus());
  await act(async () => {
    b.dispatchEvent(new dom.FocusEvent('focusout', { bubbles: true, relatedTarget: null }));
    out.setRows(withB(out.rows, null));
  });
  await tick();
  assert.equal(focusNow(), 'c');
});

test('focus moved from key to key, then that key going with a blur of its own in the same task (a menu’s line given back, then run): the move is no loss', async () => {
  const { m, out } = withHistory();
  await act(async () => keyEl(m, 'b').focus());
  await act(async () => {
    const c = keyEl(m, 'c');
    c.focus();
    c.dispatchEvent(new dom.FocusEvent('focusout', { bubbles: true, relatedTarget: null }));
    out.setRows(out.rows.map((r) => (r.id === 'opacity' && r.kind === 'track' ? { ...r, keys: r.keys.filter((k) => k.id !== 'c') } : r)));
  });
  await tick();
  assert.equal(focusNow(), 'b', 'on from where c stood: the key before it');
});

test('while the rows scroll nothing in them fades (a pointer resting over them would start a hover’s fade on each row passing); still again once the scroll rests', async (t) => {
  const rows: TimelineRow[] = Array.from({ length: 133 }, (_, i) => ({ kind: 'track' as const, id: `r${i}`, name: `Row ${i}`, keys: [{ id: `k${i}`, t: (i % 30) / 10, v: i, ease: 'linear' }] }));
  const { m } = harness({}, undefined, rows);
  const body = m.find<HTMLElement>('.pu-timeline__body')!;
  const grid = m.find<HTMLElement>('[role="treegrid"]')!;
  assert.equal(grid.hasAttribute('data-scrolling'), false, 'still at rest');
  // The rest is a timer of the window's own, held here: a busy computer would be past its 120 ms before the look.
  const timers = new Map<number, () => void>();
  let last = 0;
  t.mock.method(dom.document.defaultView!, 'setTimeout', (run: () => void, ms: number) => {
    if (ms === 120) timers.set(++last, run);
    return last;
  });
  t.mock.method(dom.document.defaultView!, 'clearTimeout', (id: number) => void timers.delete(id));
  for (const top of [200, 400]) {
    await act(async () => {
      body.scrollTop = top;
      body.dispatchEvent(new dom.Event('scroll'));
    });
    assert.equal(m.find<HTMLElement>('[role="treegrid"]')!.hasAttribute('data-scrolling'), true, `scrolling at ${top}`);
    assert.equal(timers.size, 1, 'one rest to come, begun anew by each scroll');
  }
  await act(async () => timers.get(last)!());
  assert.equal(m.find<HTMLElement>('[role="treegrid"]')!.hasAttribute('data-scrolling'), false, 'still again');
  const sheet = readFileSync(new URL('../styles/components/timeline.css', import.meta.url), 'utf8');
  const rule = /\.pu-timeline__rows\[data-scrolling\] \* \{([^}]*)\}/.exec(sheet);
  assert.ok(rule && /transition:\s*none/.test(rule[1]!), 'the stylesheet takes every fade away from the rows while they scroll');
  m.unmount();
  assert.equal(grid.hasAttribute('data-scrolling'), false);
});

test('the top edge under a finger is a strip of 44 px in the flow, in both touch scopes (in a browser every point of it takes a press)', () => {
  const blocks = loadSheets().flatMap((s) => s.blocks).filter((b) => b.file === 'scopes.css');
  const touch = blocks.filter((b) => b.prelude === '[data-density="touch"]' || (b.prelude === ':root:not([data-density])' && b.path.some((p) => p === '@media (pointer: coarse)')));
  const value = (b: (typeof blocks)[number], prop: string) => b.decls.filter((d) => d.prop === prop).at(-1)?.value;
  const edges = touch.filter((b) => value(b, '--pu-timeline-edge') !== undefined);
  assert.equal(edges.length, 2, 'the touch scope and the coarse pointer’s default');
  for (const b of edges) assert.deepEqual([value(b, '--pu-timeline-edge'), value(b, '--pu-timeline-edge-place')], ['44px', 'relative'], b.path.join(' > '));
});

test('a run’s key moved by the popover and stepped back to its place joins its run again while the popover stays open', async () => {
  const rows = ROWS.map((r) => (r.id === 'opacity' && r.kind === 'track' ? { ...r, keys: r.keys.map((k) => (k.id === 'b' ? { ...k, t: 0.5 + 1 / FPS } : k)) } : r));
  const popover = h(Timeline.KeyPopover, { key: 'kp', row: 'opacity', keys: ['b'], open: true, onOpenChange() {} });
  const { m } = harness({}, [h(Timeline.Ruler, { key: 'r' }), popover], rows);
  const time = dom.document.querySelectorAll<HTMLInputElement>('[role="dialog"] input')[1]!;
  await act(async () => time.focus());
  await act(async () => key(time, 'keydown', 'ArrowUp'));
  assert.ok(!keyEl(m, 'b').hasAttribute('data-pu-run'), 'apart while away');
  await act(async () => key(time, 'keydown', 'ArrowDown'));
  assert.equal(keyEl(m, 'b').getAttribute('data-pu-run'), 'a b', 'a run again, back in its place');
  assert.equal(keyEl(m, 'b').style.getPropertyValue('translate'), '');
});

test('under a finger the top edge shows a grabber, as the sheet’s: a pill of 36 × 5 in the middle of its strip, never at a desk, and in a contrast theme', () => {
  const blocks = loadSheets().flatMap((s) => s.blocks).filter((b) => b.file === 'components/timeline.css');
  const grab = blocks.filter((b) => b.prelude === '.pu-timeline__edge::before');
  const plain = grab.find((b) => !b.path.some((p) => p.startsWith('@media')))!;
  const value = (b: (typeof blocks)[number], prop: string) => b.decls.find((d) => d.prop === prop)?.value;
  assert.deepEqual([value(plain, 'display'), value(plain, 'width'), value(plain, 'height'), value(plain, 'content')], ['var(--pu-touch-only)', '36px', '5px', '""']);
  const forced = grab.find((b) => b.path.some((p) => p.includes('forced-colors')));
  assert.equal(forced && value(forced, 'background'), 'CanvasText');
});

test('a key’s menu is named by its key (its sheet’s title under a finger), and Paste easing says why it is off', async () => {
  const { m } = harness();
  const open = async (id: string) => {
    await act(async () => keyEl(m, id).dispatchEvent(new dom.MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: 400, clientY: 40 })));
    return dom.document.querySelector<HTMLElement>('[role="menu"]')!;
  };
  const close = async (menu: HTMLElement) => act(async () => key(menu, 'keydown', 'Escape'));
  let menu = await open('b');
  assert.equal(menu.getAttribute('aria-label'), 'Opacity · 1.00 s', 'the key’s name, not the timeline’s');
  const paste = menu.querySelector<HTMLElement>('[data-pu-line="paste-easing"]')!;
  assert.equal(paste.getAttribute('aria-disabled'), 'true');
  const why = paste.getAttribute('aria-describedby');
  assert.ok(why, 'off, with its reason as its description');
  assert.equal(dom.document.getElementById(why!)?.textContent, 'No easing copied yet');
  // Copied: on, and no reason.
  await act(async () => (menu.querySelector('[data-pu-line="copy-easing"]') as HTMLElement).click());
  menu = await open('c');
  assert.equal(menu.getAttribute('aria-label'), 'Opacity · 2.00 s');
  const pasteNow = menu.querySelector<HTMLElement>('[data-pu-line="paste-easing"]')!;
  assert.equal(pasteNow.getAttribute('aria-disabled'), null);
  assert.equal(pasteNow.getAttribute('aria-describedby'), null);
  await close(menu);
  // Anything else keeps the timeline's name.
  await act(async () => m.find('[data-pu-ruler]')!.dispatchEvent(new dom.MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: 400, clientY: 40 })));
  menu = dom.document.querySelector<HTMLElement>('[role="menu"]')!;
  assert.match(menu.getAttribute('aria-label') ?? '', / menu$/);
  await close(menu);
});

test('under a finger, a head under 780 px keeps Add a keyframe, Delete and Easing in its row of tools and puts the keys before and after in More', async () => {
  const { fakeResize } = await import('./frame.test-helper.ts');
  const resize = fakeResize();
  const own = Object.getOwnPropertyDescriptor(dom.HTMLElement.prototype, 'clientWidth');
  Object.defineProperty(dom.HTMLElement.prototype, 'clientWidth', {
    configurable: true,
    get(this: HTMLElement) {
      return this.classList.contains('pu-timeline') ? 390 : 0;
    },
  });
  try {
    const { m } = harness();
    const tools = () => m.all<HTMLElement>('.pu-timeline__toolrow button').map((b) => b.getAttribute('aria-label'));
    // At a desk's scope, narrow: all five, and More without them.
    resize.fire();
    assert.deepEqual(tools(), ['Add a keyframe', 'Delete keyframes', 'Easing', 'Keyframe before', 'Keyframe after']);
    // The touch scope, as the sheet of scopes sets it, read by the timeline as it measures.
    m.find('.pu-timeline')!.style.setProperty('--pu-touch-only', 'block');
    resize.fire();
    assert.deepEqual(tools(), ['Add a keyframe', 'Delete keyframes', 'Easing']);
    await act(async () => m.find<HTMLElement>('.pu-timeline__more')!.click());
    const lines = [...dom.document.querySelectorAll('[role^="menuitem"]')].map((x) => x.getAttribute('data-pu-line'));
    assert.deepEqual(lines.slice(0, 2), ['key-before', 'key-after'], lines.join(' '));
  } finally {
    resize.undo();
    if (own) Object.defineProperty(dom.HTMLElement.prototype, 'clientWidth', own);
    else delete (dom.HTMLElement.prototype as unknown as Record<string, unknown>).clientWidth;
  }
});

test('in a contrast theme the play strip’s track has an edge; under a finger the folded tail draws no second strip', () => {
  const css = readFileSync(new URL('../styles/components/timeline.css', import.meta.url), 'utf8');
  const forced = css.slice(css.indexOf('@media (forced-colors: active)'));
  assert.match(forced, /\.pu-foldstrip__track \{[^}]*outline: 1px solid CanvasText;/);
  assert.match(forced, /\.pu-foldstrip__span:not\(\[data-open\]\) \{[^}]*outline: 1px solid GrayText;/);
  assert.match(css, /\n  \.pu-timeline__strip \{\n    display: var\(--pu-desk-only\);/);
});

test('what it stands in folds it and says its length: the fold button with its hairline, and the corner’s length, are left out', () => {
  const page = (extra: Partial<TimelineProps>) => mount(h(Timeline, { length: 4, fps: FPS, time: 0, rows: ROWS, onTime() {}, ...extra }, h(Timeline.Ruler)));
  const parts = (m: ReturnType<typeof mount>): number[] => ['.pu-timeline__fold', '.pu-timeline__end > .pu-timeline__divider', '.pu-timeline__length', '.pu-timeline__corner .pu-timeline__label'].map((one) => m.all(one).length);
  assert.deepEqual(parts(page({})), [1, 1, 1, 1]);
  cleanup();
  assert.deepEqual(parts(page({ foldButton: false, cornerLength: false })), [0, 0, 0, 1]);
});

test('a group’s row has its icon as a bar’s has', () => {
  const m = mount(h(Timeline, { length: 4, fps: FPS, time: 0, onTime() {}, rows: [{ kind: 'group', id: 'g', name: 'Words', icon: h('svg', { id: 'sign' }), open: true }, ...ROWS] }));
  assert.equal(m.find('[data-pu-name="g"] .pu-timeline__icon #sign') !== null, true);
});

test('a line of your own under the rows: its name in the names’ column, its lane yours, and no press on it the timeline’s', async () => {
  const log: string[] = [];
  const foot = { name: 'Voice', lane: h('button', { id: 'line', onClick: () => void log.push('pressed') }, 'Hello') };
  const m = mount(h(Timeline, { length: 4, fps: FPS, time: 0, rows: ROWS, defaultSelected: ['a'], onTime: () => void log.push('time'), onSelect: () => void log.push('select'), foot }));
  const line = m.find('.pu-timeline__foot')!;
  assert.deepEqual([line.getAttribute('role'), line.getAttribute('aria-label'), line.querySelector('.pu-timeline__title')!.textContent], ['group', 'Voice', 'Voice']);
  assert.equal(m.all('[role="treegrid"] .pu-timeline__foot').length, 0, 'the grid has only rows');
  const lane = line.querySelector('.pu-timeline__lane')!;
  await act(async () => pointer(lane, 'pointerdown', xAt(1)));
  await act(async () => (pointer(dom, 'pointermove', xAt(3)), frame()));
  assert.equal(m.find('.pu-timeline__marquee')!.hidden, true, 'nothing is drawn round');
  await act(async () => pointer(dom, 'pointerup', xAt(3)));
  await act(async () => m.find<HTMLButtonElement>('#line')!.click());
  assert.deepEqual(log, ['pressed']);
});

test('a key pressed in the line of your own is yours: it deletes, moves and lets go of nothing of the timeline’s', async () => {
  const log: string[] = [];
  const heard: string[] = [];
  const foot = { name: 'Voice', lane: h('button', { id: 'line', onKeyDown: (event: { key: string }) => void heard.push(event.key) }, 'Hello') };
  const m = mount(h(Timeline, { length: 4, fps: FPS, time: 1, rows: ROWS, defaultSelected: ['a'], onTime: () => void log.push('time'), onSelect: () => void log.push('select'), onKeysCommit: () => void log.push('keys'), foot }));
  const line = m.find('#line')!;
  await act(async () => line.focus());
  const keys = ['Delete', 'Backspace', 'Escape', 'ArrowRight', 'ArrowDown', 'Home'];
  const kept = [];
  for (const name of keys) {
    const event = new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: name });
    await act(async () => void line.dispatchEvent(event));
    await act(async () => key(line, 'keyup', name));
    kept.push(event.defaultPrevented);
  }
  assert.deepEqual([log, heard, kept], [[], keys, keys.map(() => false)]);
  await act(async () => key(m.find('[data-pu-name="opacity"]')!, 'keydown', 'Delete'));
  assert.deepEqual(log, ['keys'], 'anywhere else in it Delete is the timeline’s');
});

test('the sign that opens a row is a finger’s target of its own, from the row’s start on, and the sign stays as small as it is', () => {
  const blocks = loadSheets().flatMap((s) => s.blocks).filter((b) => b.file === 'components/timeline.css');
  const value = (prelude: string, prop: string) => blocks.find((b) => b.prelude === prelude)?.decls.find((d) => d.prop === prop)?.value;
  assert.deepEqual(['display', 'width', 'height'].map((side) => value('.pu-timeline__twist::before', side)), ['var(--pu-touch-only)', 'var(--pu-target)', 'var(--pu-target)']);
  assert.deepEqual(['width', 'height'].map((side) => value('.pu-timeline__twist', side)), ['20px', '20px']);
});

test('a folded row draws one mark for a moment, however many of its keys stand there; every one of them still goes with its bar and is there when it is unfolded', async () => {
  const track = (i: number, times: readonly number[]): TrackRow => ({ kind: 'track', id: `t${i}`, name: `Track ${i}`, depth: 1, keys: times.map((t, n) => ({ id: `t${i}k${n}`, t, v: n, ease: 'out' })) });
  const many: TimelineRow[] = [{ kind: 'bar', id: 'one', name: 'One', from: 0.5, to: 2.5, open: false }, ...Array.from({ length: 20 }, (_, i) => track(i, i === 7 ? [2, 0.5, 1] : [0.5, 2])), { kind: 'group', id: 'all', name: 'All', open: false }, track(20, [1, 3]), track(21, [3, 1])];
  function App() {
    const [rows, setRows] = useState<readonly TimelineRow[]>(many);
    // An application whose keys go with their bar.
    const put = ({ row, from, to }: BarSpan): void => {
      const by = from - 0.5;
      setRows(many.map((r) => (r.id === row && r.kind === 'bar' ? { ...r, from, to } : r.kind === 'track' && r.keys.length && Number(r.id.slice(1)) < 20 ? { ...r, keys: r.keys.map((k) => ({ ...k, t: k.t + by })) } : r)));
    };
    const twist = (id: string, open: boolean): void => setRows((now) => now.map((r) => (r.id === id && r.kind !== 'track' ? { ...r, open } : r)));
    return h(Timeline, { length: LENGTH, fps: FPS, time: 0, onTime: () => undefined, rows, snapping: false, onOpen: twist, onBarInput: put, onBarCommit: (c) => put(c.value) });
  }
  const m = mount(h(App));
  const marks = (row: string): number[] => [...m.find(`[data-pu-lane="${row}"]`)!.querySelectorAll<HTMLElement>('.pu-timeline__dot')].map((el) => Number(/\* ([\d.]+)\)/.exec(el.style.left)![1])).sort((a, b) => a - b);
  assert.deepEqual([marks('one'), marks('all')], [[0.5, 1, 2], [1, 3]]);
  await drag(m.find('[data-pu-bar="one"]')!, xAt(1), xAt(1.5));
  assert.deepEqual(marks('one'), [1, 1.5, 2.5]);
  await act(async () => m.find<HTMLElement>('[data-pu-twist="one"]')!.click());
  assert.equal(marks('one').length, 0);
  assert.equal(new Set(m.all('[data-pu-key]').map((el) => el.getAttribute('data-pu-key'))).size, 41, 'each key a key again');
  assert.equal(keyEl(m, 't13k0').getAttribute('data-t'), '1');
});
