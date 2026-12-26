// The curves in a Timeline, in place of its rows: a moment where the rows put it at every zoom, one zoom and one
// scroll, the drawing read back against the model, what folds, what is said of a value without keys, the keys that are
// the playhead's and those that are the curves', the library docked in the lanes, and no render while anything moves.
import { contextMenu, dom, drawAt, frame, key, pointer, wheel } from './dom.test-helper.ts';
import { cleanup, hover, mount, sizeAll } from './render.test-helper.ts';
import { withTimers } from './scenes.test-helper.ts';
import { attachedListeners, TouchProbe } from './listeners.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, Fragment, Profiler, StrictMode, useLayoutEffect, useMemo, useState, type JSX, type ReactNode } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { easeAt } from '../time/ease.ts';
import { applyMoves } from '../time/moves.ts';
import { PRESETS } from '../time/presets.ts';
import { springOf } from '../time/spring.ts';
import type { Ease, KeyMove } from '../time/types.ts';
import type { CurveTrack } from './curve-editor.ts';
import { CurvesView, type CurvesViewProps } from './curves-view.ts';
import { Timeline, type TimelineProps, type TimelineRow } from './timeline.ts';
import type { Commit } from './types.ts';

// The small DOM lays nothing out, so a size is told by the test: put in before the first box is watched, since one
// observer serves the whole window.
type Told = (entries: { target: Element }[]) => void;
const watched = new Map<Element, Set<Told>>();
class Sizes {
  told: Told;
  constructor(told: Told) {
    this.told = told;
  }
  observe(el: Element): void {
    watched.set(el, (watched.get(el) ?? new Set()).add(this.told));
  }
  unobserve(el: Element): void {
    watched.get(el)?.delete(this.told);
  }
  disconnect(): void {
    for (const told of watched.values()) told.delete(this.told);
  }
}
Object.defineProperty(dom, 'ResizeObserver', { configurable: true, writable: true, value: Sizes });
/** Every element of a class has this size from now on, and whoever watches one is told. */
const resize = (className: string, width: number, height: number) =>
  act(async () => {
    undoSizes.push(sizeAll(className, width, height));
    for (const target of all(`.${className}`)) for (const told of [...(watched.get(target) ?? [])]) told([{ target }]);
  });

/** The timeline's body is this wide from now on: 200 px of it are the names'. */
const bodyWide = (width: number) =>
  act(async () => {
    const own = Object.getOwnPropertyDescriptor(dom.HTMLElement.prototype, 'clientWidth');
    Object.defineProperty(dom.HTMLElement.prototype, 'clientWidth', { configurable: true, get(this: HTMLElement) { return this.classList.contains('pu-timeline__body') ? width : 0; } });
    undoSizes.push(() => (own ? Object.defineProperty(dom.HTMLElement.prototype, 'clientWidth', own) : void delete (dom.HTMLElement.prototype as unknown as Record<string, unknown>).clientWidth));
    for (const target of all('.pu-timeline, .pu-timeline__body')) for (const told of [...(watched.get(target) ?? [])]) told([{ target }]);
  });

const undoSizes: (() => void)[] = [];
afterEach(() => {
  cleanup();
  for (const undo of undoSizes.splice(0).reverse()) undo();
});

const SMOOTH = 'cubic-bezier(0.25, 0.1, 0.25, 1)' as Ease;
const TRACKS: CurveTrack[] = [
  { id: 'opacity', name: 'Opacity', unit: '%', clip: [0, 100], keys: [{ id: 'a', t: 0.25, v: 0, ease: 'linear' }, { id: 'b', t: 1.25, v: 100, ease: SMOOTH }, { id: 'c', t: 2.5, v: 40, ease: SMOOTH }] },
  { id: 'scale', name: 'Scale', unit: '×', keys: [{ id: 's1', t: 0, v: 0.5, ease: 'linear' }, { id: 's2', t: 1, v: 1, ease: 'spring(0.6, 0.3)' }] },
  { id: 'glow', name: 'Glow', unit: '%', keys: [] },
];
const rowsOf = (tracks: readonly CurveTrack[]): TimelineRow[] => [{ kind: 'bar', id: 'title', name: 'Title', from: 0, to: 4 }, ...tracks.map((t) => ({ kind: 'track' as const, id: t.id, name: t.name, depth: 1 as const, keys: t.keys }))];

type Log = { inputs: (readonly KeyMove[])[]; commits: Commit<readonly KeyMove[]>[]; cancels: number; times: [number, string][]; renders: number; rows: number; tracks: readonly CurveTrack[] };
const log: Log = { inputs: [], commits: [], cancels: 0, times: [], renders: 0, rows: 0, tracks: TRACKS };
let show: (view: 'layers' | 'curves') => void;
let setTime: (t: number) => void;
let fold: (folded: boolean) => void;
let change: (tracks: readonly CurveTrack[]) => void;

type Open = { view?: 'layers' | 'curves'; timeline?: Partial<TimelineProps>; tracks?: readonly CurveTrack[]; wrap?: (view: ReactNode) => ReactNode; strict?: boolean } & Partial<CurvesViewProps>;
function Page({ view: first = 'curves', timeline = {}, tracks: start = TRACKS, wrap = (v) => v, ...more }: Open): JSX.Element {
  const [tracks, setTracks] = useState(start);
  const [view, setView] = useState(first);
  const [time, setNow] = useState(timeline.time ?? 0);
  const [folded, setFolded] = useState(false);
  const rows = useMemo(() => rowsOf(tracks), [tracks]);
  // How many grids of rows there are in the commit that changes the view, before anything answers it.
  useLayoutEffect(() => void (log.rows = all('[role="treegrid"]').length), [view]);
  [show, setTime, fold, change] = [setView, setNow, setFolded, setTracks];
  log.tracks = tracks;
  const apply = (moves: readonly KeyMove[]): void => setTracks((now) => applyMoves(now, moves));
  const curves = h(CurvesView, {
    key: 'v',
    tracks,
    library: false,
    defaultSelected: ['b'],
    onInput: (moves) => void log.inputs.push(moves),
    onCommit: (c) => {
      log.commits.push(c);
      apply(c.value);
    },
    onCancel: () => void (log.cancels += 1),
    ...more,
  });
  const props: TimelineProps = {
    length: 3,
    fps: 24,
    rows,
    folded,
    ...timeline,
    time,
    onTime: (t, how) => {
      log.times.push([t, how]);
      setNow(t);
    },
  };
  return h(Profiler, { id: 'page', onRender: () => void (log.renders += 1) }, h(Timeline, props, h(Timeline.Ruler, { key: 'r' }), h(Timeline.Playhead, { key: 'p' }), view === 'curves' ? wrap(curves) : null));
}
const open = ({ strict = false, ...more }: Open = {}) => {
  Object.assign(log, { inputs: [], commits: [], cancels: 0, times: [], renders: 0, tracks: TRACKS });
  const m = mount(h(strict ? StrictMode : Fragment, null, h(Page, more)));
  const svg = m.find<HTMLElement>('.pu-curves__svg');
  if (svg) drawAt(svg, 1, 5000, 178);
  drawAt(body(), 1, 960, 240);
  return m;
};

const $ = <E extends Element = HTMLElement>(selector: string): E | null => dom.document.querySelector<E>(selector);
const all = (selector: string): Element[] => [...dom.document.querySelectorAll(selector)];
const body = (): HTMLElement => $('.pu-timeline__body')!;
const sheet = (): HTMLElement => $('.pu-timeline__sheet')!;
const pps = (): number => parseFloat(sheet().style.getPropertyValue('--pu-timeline-pps'));
const dock = (): number => parseFloat($('.pu-timeline')!.style.getPropertyValue('--pu-timeline-dock')) || 0;
/** Where the rows' stylesheet puts a key along the lanes: the inset and its moment at the lanes' scale. */
const rowX = (id: string): number => {
  const said = $(`.pu-timeline__key[data-pu-key="${id}"]`)!.style.left;
  const t = /\* ([\d.]+)\)/.exec(said);
  assert.ok(t, said);
  return 12 + pps() * Number(t[1]);
};
const markAt = (el: Element): [number, number] => {
  const m = /translate\(([-\d.]+) ([-\d.]+)\)/.exec(el.getAttribute('transform') ?? '')!;
  return [Number(m[1]), Number(m[2])];
};
const mark = (id: string): Element => $(`.pu-curves__key[data-pu-key="${id}"]`)!;
/** A place along the lanes, on the screen: past the names (200 px) and what is docked. */
const onScreen = (x: number): number => 200 + dock() + x - body().scrollLeft;
const scrollTo = (x: number) =>
  act(async () => {
    body().scrollLeft = x;
    body().dispatchEvent(new dom.Event('scroll'));
  });
const press = (el: Element, name: string, keys: KeyboardEventInit = {}) => act(async () => key(el, 'keydown', name, keys));
/** A line of the graph's menu, pressed. */
const line = async (name: string): Promise<void> => {
  await act(async () => void contextMenu($('.pu-curves__svg')!, 740, 170));
  await act(async () => (all('[role^="menuitem"]').find((el) => el.textContent?.startsWith(name)) as HTMLElement).click());
  await act(async () => key(dom.document.activeElement!, 'keydown', 'Escape'));
};
const release = (el: Element, name: string) => act(async () => key(el, 'keyup', name));
/** The points of a path of straight strokes. */
const points = (d: string): [number, number][] => [...d.matchAll(/([-\d.]+)[ ,]([-\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);

test('a key at 1.25 s stands where the rows put it, at one time, two and a half and eight', async () => {
  for (const zoom of [1, 2.5, 8]) {
    const m = open({ view: 'layers', timeline: { defaultZoom: zoom } });
    const at = rowX('b');
    await act(async () => show('curves'));
    assert.ok(Math.abs(markAt(mark('b'))[0] - at) < 0.5, `${zoom}: ${markAt(mark('b'))[0]} and ${at}`);
    const [svg, lanes] = [$('.pu-curves__svg')!, 760 * zoom];
    assert.deepEqual([svg.getAttribute('width'), svg.getAttribute('viewBox')], [String(lanes), `0 0 ${lanes} 178`]);
    m.unmount();
  }
});

test('changing views at four times leaves the playhead where it was on the screen, with the library docked too', async () => {
  for (const library of [false, true]) {
    const m = open({ view: 'layers', library, timeline: { defaultZoom: 4, time: 1.25 } });
    await scrollTo(700);
    const at = onScreen(rowX('b'));
    await act(async () => show('curves'));
    assert.equal(dock(), library ? 236 : 0);
    assert.ok(Math.abs(onScreen(markAt(mark('b'))[0]) - at) < 1, `${onScreen(markAt(mark('b'))[0])} and ${at}`);
    await act(async () => show('layers'));
    assert.equal(dock(), 0);
    assert.ok(Math.abs(onScreen(rowX('b')) - at) < 1);
    m.unmount();
  }
});

test('a pinch over the graph zooms the lanes about the fingers, at once and without a render, and never the page', async () => {
  open({ timeline: { defaultZoom: 2, time: 0 } });
  await scrollTo(300);
  // A key under the fingers: it stays there.
  const at = onScreen(markAt(mark('b'))[0]);
  const renders = log.renders;
  let kept = 0;
  for (let i = 0; i < 6; i += 1) {
    const event = wheel($('.pu-curves__svg')!, { ctrlKey: true, deltaY: -20, x: at, y: 100 });
    kept += event.defaultPrevented ? 1 : 0;
    assert.ok(Math.abs(onScreen(markAt(mark('b'))[0]) - at) < 1, `step ${i}: ${onScreen(markAt(mark('b'))[0])} and ${at}`);
  }
  assert.equal(kept, 6, 'the page is not zoomed');
  assert.equal(log.renders, renders, 'nothing is rendered while the fingers move');
  const width = Number($('.pu-curves__svg')!.getAttribute('width'));
  assert.ok(Math.abs(width - 1520 * Math.exp(1.2)) < 0.01, `${width}`);
  assert.ok(body().scrollLeft > 760, 'past the lanes’ first width');
  assert.ok(Math.abs(Number(/^0 0 ([\d.]+) /.exec($('.pu-curves__svg')!.getAttribute('viewBox')!)![1]) - width) < 1e-9);
});

test('the named curves and springs are drawn within half a pixel of the model at every read, wherever the lanes stand', async () => {
  const named = PRESETS.filter((p) => p.ease.startsWith('cubic-bezier') || springOf(p.ease));
  assert.ok(named.filter((p) => p.ease.startsWith('cubic-bezier')).length >= 17, `${named.length}`);
  for (const p of named) {
    const m = open({ tracks: [{ id: 'one', name: p.id, unit: '', keys: [{ id: 'x', t: 0.5, v: 0, ease: 'linear' }, { id: 'y', t: 2.5, v: 1, ease: p.ease }] }], defaultSelected: [], timeline: { defaultZoom: 6 } });
    const [x0, y0] = markAt(mark('x'));
    const [x1, y1] = markAt(mark('y'));
    for (const x of [600, 2200]) {
      await scrollTo(x);
      const read = points($('.pu-curves__curve')!.getAttribute('d')!).filter((at) => at[0] >= x && at[0] <= x + 760 && at[0] > x0 && at[0] < x1);
      const [first, last] = [Math.max(x, x0), Math.min(x + 760, x1)];
      assert.ok(read.length >= (last - first) / 1.5 - 2, `${p.id}: ${read.length} reads over ${last - first} px`);
      for (const [px, py] of read) {
        const share = (px - x0) / (x1 - x0);
        const y = y0 + (y1 - y0) * easeAt(p.ease, share, 2);
        assert.ok(Math.abs(py - y) <= 0.5, `${p.id} at ${share}: ${py} and ${y}`);
      }
    }
    m.unmount();
  }
});

test('while the lanes scroll and zoom only what is near the view is read, and it always covers the view', async () => {
  open({ timeline: { length: 600, defaultZoom: 16 }, tracks: [{ id: 'long', name: 'Long', unit: '', keys: Array.from({ length: 200 }, (_, i) => ({ id: `k${i}`, t: i * 3, v: i % 2, ease: SMOOTH })) }], defaultSelected: [] });
  const d = (): [number, number][] => points($('.pu-curves__curve')!.getAttribute('d')!);
  for (const x of [0, 380, 381, 5000, 11000]) {
    await scrollTo(x);
    const read = d();
    assert.ok(read.length < 2200, `${read.length} points for a lane of ${760 * 16} px`);
    const inView = read.filter(([px]) => px >= x && px <= x + 760).map(([px]) => px);
    const gaps = inView.slice(1).map((px, i) => px - inView[i]!);
    assert.ok(Math.max(...gaps) <= 1.6, `at ${x} the reads are ${Math.max(...gaps)} px apart`);
  }
});

test('a scroll within what is drawn draws nothing; past it, once', async () => {
  open({ timeline: { defaultZoom: 8 } });
  await scrollTo(2000);
  const path = $('.pu-curves__curve')!;
  let drawn = 0;
  const set = path.setAttribute;
  path.setAttribute = function (this: Element, ...given: [string, string]): void {
    drawn += 1;
    set.apply(this, given);
  };
  for (const x of [2010, 2100, 1900, 2379, 1621]) await scrollTo(x);
  assert.equal(drawn, 0, 'half the view is drawn on either side of it');
  await scrollTo(2381);
  assert.equal(drawn, 1);
  await scrollTo(2700);
  assert.equal(drawn, 1);
  await scrollTo(2000);
  assert.equal(drawn, 2, 'and on the way back');
});

test('all that stands by the lanes’ scale and the graph’s height follows both at once, without a render', () =>
  withTimers(async (tick) => {
    const spring: CurveTrack[] = [
      { id: 'one', name: 'One', unit: '%', clip: [0, 100], keys: [{ id: 'x', t: 0.5, v: 0, ease: 'linear' }, { id: 'y', t: 0.6, v: 80, ease: 'spring(0.6, 0.4)' }] },
      { id: 'two', name: 'Two', unit: '', keys: [{ id: 'p', t: 1, v: 0, ease: 'linear' }, { id: 'q', t: 2, v: 1, ease: SMOOTH }] },
    ];
    open({ tracks: spring, defaultSelected: ['y'], timeline: { defaultZoom: 2 } });
    const at = (name: string, el: string): number => Number($(el)!.getAttribute(name));
    const clip = (): number[] => all('.pu-curves__clip rect').flatMap((r) => [Number(r.getAttribute('y')), Number(r.getAttribute('height'))]);
    /** The graph's own height, and where the clip's two ends stand in it: 18 px in from the ends of what it shows. */
    const follows = (tall: number): void => {
      const width = Number($('.pu-curves__svg')!.getAttribute('width'));
      assert.equal(width, pps() * 3 + 24);
      assert.equal(at('height', '.pu-curves__svg'), tall);
      assert.equal(clip()[2]! + clip()[3]!, tall, 'the lower hatch ends at the foot of the graph');
      assert.ok(Math.abs(markAt(mark('x'))[1] - clip()[2]!) < 1e-6, 'and begins at 0%, where the key stands');
      const other = points($('.pu-curves__other')!.getAttribute('d')!);
      const [left, right] = [12 + pps(), 12 + 2 * pps()];
      assert.ok(other.some(([x, y]) => Math.abs(x - left) < 0.01 && y > tall / 2), 'the other value leaves its first key');
      assert.ok(other.some(([x, y]) => Math.abs(x - right) < 0.01 && y < tall / 2), 'and comes to its second');
      assert.ok(Math.abs(at('x', '.pu-curves__band') - markAt(mark('x'))[0]) < 1e-6);
      assert.ok(Math.abs(at('width', '.pu-curves__band') - 0.1 * pps()) < 1e-6);
      assert.ok(Math.abs(at('x', '.pu-curves__squeezed') - (12 + 0.55 * pps())) < 1e-6);
      const strong = points(all('.pu-curves__lines path')[1]!.getAttribute('d')!.replaceAll(/ 0V(\d+)/g, ' $1'));
      const near = [0, 1, 2, 3].map((t) => 12 + t * pps()).filter((x) => x >= body().scrollLeft - 380 && x <= body().scrollLeft + 1140);
      assert.deepEqual(strong, near.map((x) => [Math.round(x) + 0.5, tall]));
      assert.ok(strong.length >= 2);
    };
    follows(178);
    let renders = log.renders;
    const pinch = (deltaY: number): void => void wheel($('.pu-curves__svg')!, { ctrlKey: true, deltaY, x: 400, y: 100 });
    pinch(30);
    follows(178);
    assert.equal(log.renders, renders);
    // The fingers at rest, the zoom is told; then the timeline is dragged taller.
    await tick(200);
    renders = log.renders;
    await resize('pu-curves__graph', 760, 260);
    follows(260);
    assert.equal(log.renders, renders);
    pinch(-60);
    follows(260);
    // In the speed graph the line of no speed too.
    await press(mark('y'), '#', { shiftKey: true, code: 'Digit3' });
    const still = (): number => points($('.pu-curves__curve')!.getAttribute('d')!)[0]![1];
    assert.ok(Math.abs(at('y1', '.pu-curves__zero') - still()) < 0.01);
    await resize('pu-curves__graph', 760, 140);
    assert.ok(at('y1', '.pu-curves__zero') < 140 && Math.abs(at('y1', '.pu-curves__zero') - still()) < 0.01 && at('y2', '.pu-curves__zero') === at('y1', '.pu-curves__zero'));
  }));

test('an easing rested on in the docked library stays on the graph while the lanes scroll and zoom, with the one before it', async () => {
  open({ library: true, timeline: { defaultZoom: 4 } });
  const snap = PRESETS.find((p) => p.id === 'snap')!.ease;
  const option = $('.pu-easelibrary__option[data-pu-item="p-snap"]')!;
  await act(async () => {
    pointer(option, 'pointermove', 5);
    hover(option);
  });
  const handle = (): [number, number] => markAt($('[data-pu-handle="1"]')!);
  const wears = (): void => {
    const [[x0, y0], [x1, y1]] = [markAt(mark('a')), markAt(mark('b'))];
    for (const [path, ease] of [['.pu-curves__curve', snap], ['.pu-curves__before', SMOOTH]] as const) {
      const read = points($(path)!.getAttribute('d')!).filter(([x]) => x > x0 && x < x1);
      assert.ok(read.length > 50, path);
      for (const [x, y] of read) assert.ok(Math.abs(y - (y0 + (y1 - y0) * easeAt(ease, (x - x0) / (x1 - x0), 1))) <= 0.5, `${path} at ${x}`);
    }
    const [, , x2, y2] = snap.match(/-?[\d.]+/g)!.map(Number);
    const [hx, hy] = handle();
    assert.ok(Math.abs(hx - (x0 + x2! * (x1 - x0))) < 0.01 && Math.abs(hy - (y0 + y2! * (y1 - y0))) < 0.01, 'its handle too');
  };
  wears();
  await scrollTo(900);
  wears();
  await act(async () => void wheel($('.pu-curves__svg')!, { ctrlKey: true, deltaY: -30, x: 700, y: 60 }));
  wears();
  assert.equal(log.commits.length, 0);
});

test('a key stepped to out of the view, or at its very edge, is brought to its middle; one in view moves nothing', async () => {
  open({ timeline: { defaultZoom: 2 }, defaultSelected: ['a'] });
  const inView = (id: string): number => markAt(mark(id))[0] - body().scrollLeft;
  await act(async () => (mark('a') as HTMLElement).focus());
  await press(mark('a'), '.');
  assert.ok(dom.document.activeElement === mark('b'));
  assert.equal(body().scrollLeft, 0, `${inView('b')} is in view`);
  await press(mark('b'), '.');
  assert.ok(Math.abs(inView('c') - 380) < 1, `${inView('c')}`);
  await press(mark('c'), ',');
  assert.ok(Math.abs(inView('b') - 380) < 1, `${inView('b')}`);
  // Half of its mark in view is not in view.
  await scrollTo(markAt(mark('c'))[0] - 755);
  await press(mark('b'), '.');
  assert.ok(Math.abs(inView('c') - 380) < 1, `${inView('c')}`);
});

test('a key moved by the arrows, or in hand, stays where it was put while the lanes scroll and zoom under it', async () => {
  open({ timeline: { defaultZoom: 8 } });
  await scrollTo(2000);
  await act(async () => (mark('b') as HTMLElement).focus());
  await press(mark('b'), 'ArrowRight');
  const t = 1.25 + 1 / 24;
  const stands = (): void => assert.ok(Math.abs(markAt(mark('b'))[0] - (12 + t * pps())) < 0.01, `${markAt(mark('b'))[0]} for ${12 + t * pps()}`);
  stands();
  await scrollTo(2900);
  stands();
  await act(async () => void wheel($('.pu-curves__svg')!, { ctrlKey: true, deltaY: 40, x: 500, y: 60 }));
  stands();
  await release(mark('b'), 'ArrowRight');
  assert.equal(log.commits.length, 1);
  assert.ok(Math.abs(log.commits[0]!.value[0]!.t - t) < 1e-6);
});

test('a mouse drawn over the empty graph takes nothing in hand: what the arrows then move is drawn where it was put', async () => {
  open();
  const svg = $('.pu-curves__svg')!;
  await act(async () => pointer(svg, 'pointerdown', 480, { y: 20 }));
  await act(async () => {
    pointer(svg, 'pointermove', 540, { y: 60 });
    await frame();
  });
  await act(async () => pointer(svg, 'pointerup', 540, { y: 60 }));
  await press(mark('b'), 'ArrowRight');
  await release(mark('b'), 'ArrowRight');
  assert.equal(log.commits.length, 1);
  assert.ok(Math.abs(markAt(mark('b'))[0] - (12 + (1.25 + 1 / 24) * pps())) < 0.01, `${markAt(mark('b'))[0]}`);
});

test('a key in hand stands at its moment as the lanes are zoomed under it, and goes on from there', async () => {
  open({ timeline: { defaultZoom: 4 } });
  await scrollTo(900);
  const svg = $('.pu-curves__svg')!;
  const [x, y] = markAt(mark('b'));
  await act(async () => pointer(svg, 'pointerdown', x, { y }));
  // Nearer before the hand has moved, too: the first move goes by the scale the lanes are drawn at now.
  wheel(svg, { ctrlKey: true, deltaY: -20, x: 500, y: 60 });
  await act(async () => {
    pointer(svg, 'pointermove', x + 200, { y });
    await frame();
  });
  assert.ok(Math.abs(log.inputs[0]![0]!.t - (1.25 + 200 / pps())) < 0.5 / 24, `${log.inputs[0]![0]!.t} for ${1.25 + 200 / pps()}`);
  const stands = (): void => {
    const t = log.inputs.at(-1)![0]!.t;
    assert.ok(Math.abs(markAt(mark('b'))[0] - (12 + t * pps())) < 0.01, `${markAt(mark('b'))[0]} for ${12 + t * pps()}`);
  };
  stands();
  wheel(svg, { ctrlKey: true, deltaY: 30, x: 500, y: 60 });
  stands();
  await act(async () => {
    pointer(svg, 'pointermove', x + 220, { y });
    await frame();
  });
  stands();
  await act(async () => pointer(svg, 'pointerup', x + 220, { y }));
  assert.equal(log.commits.length, 1);
});

test('while the hand has a key no key does anything, neither the view’s own nor the timeline’s', async () => {
  open({ timeline: { time: 0.5 } });
  const svg = $('.pu-curves__svg')!;
  const [x, y] = markAt(mark('b'));
  const near = pps();
  await act(async () => (mark('b') as unknown as HTMLElement).focus());
  await act(async () => pointer(svg, 'pointerdown', x, { y }));
  await act(async () => {
    pointer(svg, 'pointermove', x + 60, { y });
    await frame();
  });
  const [inputs, keys] = [log.inputs.length, all('.pu-curves__key[data-pu-key]').length];
  for (const name of ['k', 'Backspace', 'ArrowLeft', 'Home', '+', 'Escape'] as const) {
    if (name === 'Escape') assert.deepEqual([log.inputs.length, log.commits.length, log.times.length, all('.pu-curves__key[data-pu-key]').length, pps()], [inputs, 0, 0, keys, near]);
    for (const type of ['keydown', 'keyup'] as const) await act(async () => key(mark('b'), type, name));
  }
  assert.equal(log.cancels, 1, 'Esc is the hand’s own');
  await act(async () => pointer(svg, 'pointerup', x + 60, { y }));
  assert.equal(log.commits.length, 0);
});

test('a change of the tracks given while two fingers are on the trackpad is drawn at the scale they are at', async () => {
  open({ timeline: { defaultZoom: 2 } });
  const at = pps();
  wheel($('.pu-curves__svg')!, { ctrlKey: true, deltaY: -20, x: 300, y: 60 });
  await act(async () => change(log.tracks.map((t) => (t.id === 'scale' ? { ...t, keys: t.keys.map((k) => ({ ...k, t: k.t + 0.5 })) } : t))));
  assert.ok(Math.abs(pps() - (at * Math.exp(0.2) + (8 * (Math.exp(0.2) - 1)))) < 0.01, `the fingers have not come to rest: ${pps()} from ${at}`);
  const other = points($('.pu-curves__other')!.getAttribute('d')!);
  for (const t of [0.5, 1.5]) assert.ok(other.some(([x]) => Math.abs(x - (12 + t * pps())) < 0.01), `the other value’s key at ${t} s`);
  assert.ok(Math.abs(Number($('.pu-curves__svg')!.getAttribute('width')) - (pps() * 3 + 24)) < 0.01);
});

test('zoomed under two fingers of a trackpad, a press finds the key and the handle where they are drawn now', async () => {
  open({ timeline: { defaultZoom: 2 } });
  const svg = $('.pu-curves__svg')!;
  wheel(svg, { ctrlKey: true, deltaY: -60, x: 700, y: 60 });
  const [x, y] = markAt(mark('c'));
  await act(async () => pointer(svg, 'pointerdown', x + 2, { y: y + 2 }));
  await act(async () => pointer(svg, 'pointerup', x + 2, { y: y + 2 }));
  assert.ok(mark('c').getAttribute('aria-pressed') === 'true', 'the key');
  wheel(svg, { ctrlKey: true, deltaY: -60, x: 700, y: 60 });
  const [hx, hy] = markAt($('[data-pu-handle="1"]')!);
  await act(async () => pointer(svg, 'pointerdown', hx + 2, { y: hy + 2 }));
  await act(async () => {
    pointer(svg, 'pointermove', hx + 32, { y: hy + 12 });
    await frame();
  });
  assert.equal($('.pu-curves')!.getAttribute('data-dragging'), 'handle');
  const [now, high] = markAt($('[data-pu-handle="1"]')!);
  assert.ok(Math.abs(now - (hx + 30)) < 0.6 && Math.abs(high - (hy + 10)) < 0.6, `${now} ${high} for ${hx + 30} ${hy + 10}`);
  await act(async () => pointer(svg, 'pointerup', hx + 32, { y: hy + 12 }));
  assert.equal(log.commits.length, 1);
});

test('too low for them, the list, the foot and the library fold, a line says so, and the graph keeps the room', async () => {
  undoSizes.push(sizeAll('pu-curves', 960, 180), sizeAll('pu-curves__graph', 760, 180));
  const m = open({ library: true, timeline: { resizable: true } });
  assert.ok($('.pu-curves')!.hasAttribute('data-folded'));
  assert.equal(all('.pu-curves__list, .pu-curves__foot, .pu-easelibrary').length, 0);
  assert.equal(dock(), 0, 'the lanes have the library’s room');
  assert.match($('.pu-curves__folded')!.textContent!, /drag the top edge/i);
  assert.equal($('.pu-curves__svg')!.getAttribute('height'), '180', 'the graph is as tall as the part');
  assert.ok(all('.pu-curves__key').length > 0);
  m.unmount();
  open({ library: true });
  assert.doesNotMatch($('.pu-curves__folded')!.textContent!, /drag/i, 'a timeline with no edge to drag says nothing of one');
  cleanup();
  open({ library: true, foldBelow: 120 });
  assert.equal(all('.pu-curves__list, .pu-curves__foot, .pu-easelibrary').length, 3, 'the consumer’s own height for it');
  cleanup();
  const sheet = dom.document.head.appendChild(dom.document.createElement('style'));
  undoSizes.push(() => sheet.remove());
  sheet.textContent = '.pu-curves { --pu-curvesview-fold: 150px }';
  open({ library: true });
  assert.equal(all('.pu-curves__foot').length, 1, 'or the stylesheet’s');
});

test('a value without keys: the words that say so and how to add one, and no curve of anything else', async () => {
  open({ active: 'glow', timeline: { time: 0.5 } });
  assert.match($('.pu-curves__empty')!.textContent!, /press K on Glow/);
  assert.equal($('.pu-curves__curve')!.getAttribute('d'), '');
  assert.equal(all('.pu-curves__key, .pu-curves__handle, .pu-curves__band').length, 0);
  assert.equal($('[role="option"][aria-selected="true"]')!.hasAttribute('data-empty'), true);
  // The words are right: K puts one at the playhead.
  await press($('[role="option"][aria-selected="true"]')!, 'k');
  assert.equal(log.commits.length, 1);
  assert.deepEqual(log.commits[0]!.value.map((made) => [made.row, made.t, 'v' in made ? made.v : null]), [['glow', 0.5, 0]]);
  assert.equal(all('.pu-curves__empty').length, 0);
  assert.equal(all('.pu-curves__key').length, 1);
  assert.deepEqual(applyMoves(log.tracks, log.commits[0]!.from), TRACKS, 'its from takes it away');
});

test('the consumer’s own words for a value without keys', () => {
  open({ active: 'glow', empty: h('b', null, 'Nothing yet') });
  assert.equal($('.pu-curves__empty b')!.textContent, 'Nothing yet');
});

test('K keys the value in hand at the playhead’s frame as it stands there, and takes away the key that is there', async () => {
  open({ defaultSelected: [], timeline: { time: 0.76, newKeyEase: SMOOTH } });
  const list = $('[role="option"][aria-selected="true"]')!;
  await press(list, 'k');
  const [made] = log.commits[0]!.value;
  assert.deepEqual([made!.row, made!.t, made!.ease, log.commits[0]!.label], ['opacity', 0.75, SMOOTH, 'Add a keyframe']);
  assert.ok(Math.abs((made as { v: number }).v - easeAt(SMOOTH, 0.5) * 100) < 1e-9, 'the value it has there, as K in the rows');
  assert.equal(log.tracks[0]!.keys.length, 4);
  await press(list, 'k');
  assert.equal(log.tracks[0]!.keys.length, 3);
  assert.deepEqual(log.commits[1]!.value, [{ row: 'opacity', key: made!.key, t: 0.75, deleted: true }]);
  assert.deepEqual(log.tracks, TRACKS);
  // The one made is the key in hand, whichever was.
  await act(async () => setTime(2));
  await press(list, 'k');
  assert.equal(mark(log.commits[2]!.value[0]!.key).getAttribute('tabindex'), '0');
  // A key that stands between two frames is the key of the nearest.
  cleanup();
  const between: CurveTrack[] = [{ id: 'one', name: 'One', unit: '', keys: [{ id: 'x', t: 0.51, v: 3, ease: 'linear' }] }];
  open({ tracks: between, defaultSelected: [], timeline: { time: 0.5 } });
  await press($('[role="option"][aria-selected="true"]')!, 'k');
  assert.deepEqual(log.commits[0]!.value, [{ row: 'one', key: 'x', t: 0.51, deleted: true }]);
  // The first key of a value that cannot be 0 is as near to it as it goes; while the values are awaited there is none.
  cleanup();
  const gain: CurveTrack[] = [{ id: 'one', name: 'One', unit: '', clip: [20, 80], keys: [] }];
  open({ tracks: gain, defaultSelected: [] });
  await press($('[role="option"][aria-selected="true"]')!, 'k');
  assert.equal((log.commits[0]!.value[0] as { v: number }).v, 20);
  cleanup();
  open({ loading: true, defaultSelected: [] });
  await press($('.pu-curves')!, 'k');
  assert.equal(log.commits.length, 0);
});

test('⌫ deletes the chosen keys as one commit, and the keyboard goes on from the key after them', async () => {
  const told: string[][] = [];
  open({ defaultSelected: ['b'], onSelect: (ids) => void told.push(ids) });
  await act(async () => (mark('b') as HTMLElement).focus());
  await press(mark('b'), 'Backspace');
  assert.deepEqual(log.commits.map((c) => c.value.map((m) => [m.key, 'deleted' in m])), [[['b', true]]]);
  assert.deepEqual(told, [[]], 'none is chosen now');
  assert.equal(dom.document.activeElement?.getAttribute('data-pu-key'), 'c');
  await press(mark('c'), 'Backspace');
  assert.equal(log.commits.length, 1, 'a key that is only focused is not deleted');
  await press(mark('c'), 'Enter');
  await press(mark('c'), 'Delete');
  assert.equal(log.commits.length, 2);
  assert.equal(dom.document.activeElement?.getAttribute('data-pu-key'), 'a', 'the last one gone, the one before it');
  await press(mark('a'), 'Enter');
  await press(mark('a'), 'Delete');
  assert.equal(dom.document.activeElement?.getAttribute('role'), 'option', 'with none left, the list has it');
  cleanup();
  open({ defaultSelected: ['a', 'b'] });
  await press(mark('a'), 'Delete');
  assert.deepEqual(log.commits.map((c) => c.value.map((m) => m.key)), [['a', 'b']]);
});

test('the arrows are the playhead’s until a key is chosen or has the keyboard; then they move it, one commit a press', async () => {
  open({ defaultSelected: [], timeline: { time: 1 } });
  const list = $('[role="option"][aria-selected="true"]')!;
  await press(list, 'ArrowRight');
  assert.deepEqual(log.times, [[25 / 24, 'step']]);
  assert.equal(log.commits.length, 0);
  await press(mark('b'), 'Enter');
  await press(list, 'ArrowRight');
  await release(list, 'ArrowRight');
  assert.deepEqual(log.commits.map((c) => c.value.map((m) => [m.key, Math.round(m.t * 24)])), [[['b', 31]]]);
  assert.equal(log.times.length, 1);
  // The key that has the keyboard, chosen or not, and a handle.
  await press(mark('b'), '.');
  await press(mark('c'), 'Escape');
  assert.equal(all('.pu-curves__key[aria-pressed="true"]').length, 0);
  await press(mark('c'), 'ArrowUp');
  await release(mark('c'), 'ArrowUp');
  const handle = $('[data-pu-handle="1"]')!;
  await press(handle, 'ArrowDown');
  await release(handle, 'ArrowDown');
  assert.deepEqual(log.commits.slice(1).map((c) => c.value.map((m) => [m.key, (m as { v: number }).v !== TRACKS[0]!.keys[2]!.v, m.ease !== SMOOTH])), [[['c', true, false]], [['c', true, true]]]);
  assert.equal(log.times.length, 1);
  // The Timeline's own keys are heard from the graph as from its rows.
  await press(mark('b'), 'End');
  assert.deepEqual(log.times.at(-1), [3, 'jump']);
});

test('⇧ 1 fits the lanes, ⇧ 3 is the speed graph and back, and what holds is the Timeline’s one switch', async () => {
  const m = open({ timeline: { defaultZoom: 8 } });
  await press(mark('b'), '!', { shiftKey: true, code: 'Digit1' });
  assert.equal($('.pu-timeline__readout')!.textContent, 'Fit');
  assert.equal($('.pu-curves__svg')!.getAttribute('width'), '760');
  await press(mark('b'), '#', { shiftKey: true, code: 'Digit3' });
  assert.equal($('.pu-curves')!.getAttribute('data-mode'), 'speed');
  await press(mark('b'), '#', { shiftKey: true, code: 'Digit3' });
  assert.equal($('.pu-curves')!.getAttribute('data-mode'), 'value');
  // 33.3 px on: near the playhead it holds to it, and with snapping off it lands on its nearest frame.
  await act(async () => setTime(1.4));
  const [x] = markAt(mark('b'));
  const lands = async (by: number): Promise<number> => {
    await hold('b', by).then((h$) => h$.drop());
    return log.tracks[0]!.keys.find((k) => k.id === 'b')!.t;
  };
  const near = 0.15 * pps() + 3;
  assert.ok(Math.abs((await lands(near)) - 34 / 24) < 1e-6, 'held to the playhead, on the frame it is in');
  await act(async () => change(TRACKS));
  assert.equal(markAt(mark('b'))[0], x);
  await act(async () => m.find<HTMLButtonElement>('.pu-timeline__snap')!.click());
  const free = (await lands(near)) * 24;
  assert.ok(Math.abs(free - Math.round(free)) < 1e-4, `on a frame: ${free}`);
});

/** A key in the hand, moved so far across and down: what the guide and the tag say, and its end. */
const hold = async (id: string, dx: number, { dy = 0, ...keys }: { dy?: number; ctrlKey?: boolean; shiftKey?: boolean } = {}) => {
  const [x, y] = markAt(mark(id));
  const svg = $('.pu-curves__svg')!;
  await act(async () => pointer(svg, 'pointerdown', x, { y }));
  for (const part of [0.5, 1])
    await act(async () => {
      pointer(svg, 'pointermove', x + dx * part, { y: y + dy * part, ...keys });
      await frame();
    });
  return { drop: () => act(async () => pointer(svg, 'pointerup', x + dx, { y: y + dy, ...keys })) };
};
/** What holds it, by the guide that is drawn: '' while there is none. */
const heldBy = (): string => ($('.pu-timeline__guide')!.style.getPropertyValue('--pu-timeline-guide-on') === '1' ? $('.pu-timeline__guide')!.dataset.to! : '');
const nowAt = (id: string): number => log.tracks.flatMap((t) => t.keys).find((k) => k.id === id)!.t;

test('a key dragged in the curves lands by the timeline’s one rule, and the guide says on what', async () => {
  // Of the title's bar (it ends at 2), of the glow's one key, which has no row, of the playhead and of nothing.
  const tracks: CurveTrack[] = [...TRACKS.slice(0, 2), { id: 'glow', name: 'Glow', unit: '%', keys: [{ id: 'g', t: 1.77, v: 1, ease: 'linear' }] }];
  const rows: TimelineRow[] = [{ kind: 'bar', id: 'title', name: 'Title', from: 0, to: 2.01 }, { kind: 'track', id: 'opacity', name: 'Opacity', keys: TRACKS[0]!.keys }];
  for (const [to, kind, keys] of [[1.77, 'key', {}], [2.01, 'edge', {}], [1.51, 'playhead', {}], [1.77, '', { ctrlKey: true }], [1.6667, '', {}]] as const) {
    const m = open({ tracks, timeline: { rows, time: 1.51, defaultZoom: 4 } });
    const h$ = await hold('b', (to - 1.25) * pps() + (kind ? 2 : 0), keys);
    assert.equal(heldBy(), kind, `${to}`);
    assert.equal($<HTMLElement>('.pu-timeline__moment')!.hidden, false, 'its moment stands over the ruler');
    await h$.drop();
    assert.ok(Math.abs(nowAt('b') - (kind === '' ? Math.round(to * 24) / 24 : to)) <= 1 / 48, `${to}: ${nowAt('b')}`);
    assert.equal(heldBy(), '', 'gone with the hand');
    assert.equal($<HTMLElement>('.pu-timeline__moment')!.hidden, true);
    assert.equal($('.pu-timeline')!.hasAttribute('data-drag'), false);
    m.unmount();
  }
});

test('a side of the box round several keys lands by the timeline’s one rule, with its guide, its moment and what the stretch comes to; ⌥ ⇧ → is a frame, and no arrow of the playhead’s', async () => {
  open({ defaultSelected: ['a', 'b'], timeline: { time: 1.51, defaultZoom: 4 } });
  await scrollTo(200);
  const side = (): [number, number] => markAt($('[data-pu-pull="e"]')!);
  const [x, y] = side();
  assert.ok(Math.abs(x - markAt(mark('b'))[0] - 12) < 0.01);
  const svg = $('.pu-curves__svg')!;
  const dx = 0.26 * pps() + 2;
  await act(async () => pointer(svg, 'pointerdown', x, { y }));
  for (const part of [0.5, 1])
    await act(async () => {
      pointer(svg, 'pointermove', x + dx * part, { y });
      await frame();
    });
  assert.equal(heldBy(), 'playhead');
  assert.equal($<HTMLElement>('.pu-timeline__moment')!.hidden, false);
  assert.equal($('.pu-curves__read')!.textContent, '1.25 s, 125%');
  // The lanes zoomed meanwhile: the box stays round its keys.
  wheel(svg, { ctrlKey: true, deltaY: -20, x: 400, y: 60 });
  assert.ok(Math.abs(side()[0] - markAt(mark('b'))[0] - 12) < 0.01);
  await act(async () => pointer(svg, 'pointerup', x + dx, { y }));
  assert.deepEqual([nowAt('a'), nowAt('b'), nowAt('c'), log.commits.length, heldBy()], [0.25, 1.5, 2.5, 1, '']);
  assert.equal($<HTMLElement>('.pu-curves__read')!.hidden, true);
  await press(mark('b'), 'ArrowRight', { altKey: true, shiftKey: true });
  await release(mark('b'), 'ArrowRight');
  assert.deepEqual([nowAt('a'), Math.round(nowAt('b') * 24), log.commits[1]!.label, log.times.length], [0.25, 37, 'Stretch keyframes', 0]);
});

test('the guide goes by Esc and with the part, one cancel; a key dragged straight up keeps a moment between frames', async () => {
  const between = TRACKS.map((t) => (t.id === 'opacity' ? { ...t, keys: t.keys.map((k) => (k.id === 'b' ? { ...k, t: 1.26 } : k)) } : t));
  open({ tracks: between, timeline: { time: 1.5, defaultZoom: 4 } });
  await hold('b', 0.24 * pps());
  assert.equal(heldBy(), 'playhead');
  await press(mark('b'), 'Escape');
  assert.deepEqual([heldBy(), log.cancels, log.commits.length, nowAt('b')], ['', 1, 0, 1.26]);
  await (await hold('b', 1, { dy: 40 })).drop();
  assert.equal(nowAt('b'), 1.26);
  assert.equal(log.commits.length, 1);
  await hold('b', 0.24 * pps());
  await act(async () => show('layers'));
  assert.deepEqual([heldBy(), log.cancels, $('.pu-timeline')!.hasAttribute('data-drag')], ['', 2, false]);
});

test('a drag in lanes that are zoomed and scrolled keeps the key under the hand, one commit, no render a move', async () => {
  open({ timeline: { defaultZoom: 8 } });
  await scrollTo(2000);
  const [x, y] = markAt(mark('b'));
  const svg = $('.pu-curves__svg')!;
  await act(async () => pointer(svg, 'pointerdown', x + 3, { y: y + 2 }));
  await act(async () => {
    pointer(svg, 'pointermove', x + 20, { y: y + 20 });
    await frame();
  });
  const renders = log.renders;
  for (const [dx, dy] of [[60, 30], [120, 50], [203, 70]] as const) {
    await act(async () => {
      pointer(svg, 'pointermove', x + dx, { y: y + dy });
      await frame();
    });
    const [kx, ky] = markAt(mark('b'));
    const frameWide = (760 * 8 - 24) / 3 / 24;
    assert.ok(Math.abs(kx - (x + dx - 3)) <= frameWide / 2 + 0.01, `${kx} and ${x + dx - 3}`);
    assert.ok(Math.abs(ky - (y + dy - 2)) <= 1, `${ky} and ${y + dy - 2}`);
  }
  assert.equal(log.renders, renders);
  await act(async () => pointer(svg, 'pointerup', x + 203, { y: y + 70 }));
  assert.equal(log.commits.length, 1);
  assert.equal(log.cancels, 0);
});

test('each value says what it is at the playhead, as it moves, without a render', async () => {
  const clock = { at: 0, heard: new Set<(t: number) => void>() };
  const given = { now: () => clock.at, listen: (f: (t: number) => void) => (clock.heard.add(f), () => void clock.heard.delete(f)) };
  open({ timeline: { clock: given } });
  const said = (): string[] => all('.pu-curves__value-now').map((el) => el.textContent!);
  assert.deepEqual(said().map((s) => s.replace(/\s/g, '')), ['0%', '0.5×', '']);
  const renders = log.renders;
  await act(async () => {
    clock.at = 1.25;
    for (const f of clock.heard) f(1.25);
  });
  assert.deepEqual(said().map((s) => s.replace(/\s/g, '')), ['100%', '1×', '']);
  assert.equal(log.renders, renders);
  // The tracks changed while the clock stands there: said at once where it stands, not where the last render was.
  await act(async () => change(log.tracks.map((t) => (t.id === 'opacity' ? { ...t, keys: t.keys.map((k) => ({ ...k, v: k.v / 2 + 10 })) } : t))));
  assert.equal(said()[0]!.replace(/\s/g, ''), '60%');
  // And from the new keys as it goes on.
  await act(async () => {
    clock.at = 2.5;
    for (const f of clock.heard) f(2.5);
  });
  assert.equal(said()[0]!.replace(/\s/g, ''), '30%');
});

test('the easings a team keeps are on a shelf of the docked library, by the team’s name, and are called by their names', async () => {
  open({ library: true, house: [{ name: 'Gentle stop', ease: SMOOTH }], houseName: 'Studio' });
  assert.equal($('.pu-curves__ease-name')!.textContent, 'Gentle stop');
  const shelf = all('.pu-easelibrary__shelf').find((one) => one.textContent === 'Studio') as HTMLElement;
  await act(async () => shelf.click());
  assert.deepEqual(all('.pu-easelibrary__option .pu-easelibrary__name').map((one) => one.textContent), ['Gentle stop']);
});

test('the library is docked in the lanes: they give it its room and keep their scale; where they have none it is not drawn', async () => {
  open({ library: true, timeline: { defaultZoom: 3 } });
  const width = $('.pu-curves__svg')!.getAttribute('width');
  assert.equal(all('.pu-easelibrary').length, 1);
  assert.equal(dock(), 236);
  await press(mark('b'), 'e');
  assert.equal(all('.pu-easelibrary').length, 0);
  assert.equal(dock(), 0);
  assert.equal($('.pu-curves__svg')!.getAttribute('width'), width, 'the same scale');
  await press(mark('b'), 'e');
  assert.equal(dock(), 236);
  assert.ok(dom.document.activeElement?.closest('.pu-easelibrary'), 'the keyboard is in its find field');
});

test('the library is docked while it leaves the graph 280 px of the lanes, by its own width; it goes and returns with the room, and the keyboard in it stays in the view', async () => {
  const library = (): number[] => [all('.pu-easelibrary').length, dock()];
  await bodyWide(715);
  open({ library: true });
  assert.deepEqual(library(), [0, 0], 'lanes of 515 px keep them to the graph');
  await bodyWide(716);
  assert.deepEqual(library(), [1, 236], 'of 516 they do not');
  // Once docked it is not undocked by the room it takes.
  await scrollTo(1);
  assert.deepEqual(library(), [1, 236]);
  await act(async () => $<HTMLInputElement>('.pu-easelibrary__find')!.focus());
  await bodyWide(700);
  assert.deepEqual(library(), [0, 0]);
  assert.equal(dom.document.activeElement?.getAttribute('role'), 'option', 'the value in hand in the list');
  await bodyWide(960);
  assert.deepEqual(library(), [1, 236]);
  // Seen in the rows first, the room is as narrow when the view comes.
  cleanup();
  await bodyWide(700);
  open({ library: true, view: 'layers' });
  await act(async () => show('curves'));
  assert.deepEqual(library(), [0, 0]);
  // A library drawn wider than usual (--pu-easelibrary-dock).
  cleanup();
  undoSizes.push(sizeAll('pu-curves__library', 300, 180));
  await bodyWide(779);
  open({ library: true });
  assert.deepEqual(library(), [0, 0], 'known once it has been drawn');
  await bodyWide(780);
  assert.deepEqual(library(), [1, 300]);
});

test('E in the library’s list closes it, and the keyboard is on the value in hand', async () => {
  open({ library: true });
  const option = $('.pu-easelibrary__option')!;
  await act(async () => option.focus());
  await press(option, 'e');
  assert.equal(all('.pu-easelibrary').length, 0);
  assert.equal(dom.document.activeElement?.className, 'pu-curves__value');
});

test('what was in hand, shown, hidden and open waits for the view’s return', async () => {
  open({ library: true });
  await act(async () => $<HTMLElement>('.pu-curves__value:nth-child(2)')!.click());
  await act(async () => all('.pu-curves__mode')[1]!.dispatchEvent(new dom.MouseEvent('click', { bubbles: true })));
  await press($('[role="option"][aria-selected="true"]')!, 'e');
  assert.equal(all('.pu-curves__other').length, 1);
  await act(async () => $<HTMLElement>('.pu-curves__value:nth-child(1) .pu-curves__eye')!.click());
  assert.equal(all('.pu-curves__other').length, 0);
  const back = async (): Promise<void> => {
    await act(async () => show('layers'));
    assert.equal(all('.pu-curves').length, 0);
    await act(async () => show('curves'));
  };
  await back();
  assert.equal($('[role="option"][aria-selected="true"] .pu-curves__value-name')!.textContent, 'Scale');
  assert.equal($('.pu-curves')!.getAttribute('data-mode'), 'speed');
  assert.equal(all('.pu-easelibrary').length, 0);
  assert.equal(all('.pu-curves__other').length, 0, 'the hidden value');
  await act(async () => $<HTMLElement>('.pu-curves__value:nth-child(1) .pu-curves__eye')!.click());
  assert.equal(all('.pu-curves__other').length, 1);
  // Every other value at once, by the graph's menu.
  await line('Every value');
  assert.equal(all('.pu-curves__other').length, 0);
  await back();
  assert.equal(all('.pu-curves__other').length, 0);
});

test('the graph’s menu: snapping is the Timeline’s own; and a key’s, folded, keeps no easing under a name there is no foot to type in', async () => {
  open({ onSave: () => {} });
  const pressed = (): string | null => $('.pu-timeline__snap')!.getAttribute('aria-pressed');
  assert.equal(pressed(), 'true');
  await line('Snapping');
  assert.equal(pressed(), 'false');
  const lines = async (): Promise<string[]> => {
    const [x, y] = markAt(mark('b'));
    await act(async () => void contextMenu($('.pu-curves__svg')!, x, y));
    return all('[role^="menuitem"]').map((el) => el.textContent ?? '');
  };
  assert.ok((await lines()).some((l) => l.startsWith('Keep as')));
  cleanup();
  undoSizes.push(sizeAll('pu-curves', 960, 180));
  open({ onSave: () => {} });
  const folded = await lines();
  assert.ok(folded.length > 8 && !folded.some((l) => l.startsWith('Keep as')), folded.join(', '));
});

test('what was done is said in the foot, and folded in the line that is there', async () => {
  open();
  await press(mark('b'), 'F9');
  assert.equal($('.pu-curves__foot .pu-curves__note')!.textContent, 'Easy ease');
  cleanup();
  undoSizes.push(sizeAll('pu-curves', 960, 180));
  open();
  assert.match($('.pu-curves__folded')!.textContent!, /timeline is too low|Too low|fold/i);
  await press(mark('b'), 'F9');
  assert.equal($('.pu-curves__folded')!.textContent, 'Easy ease');
});

test('the keyboard comes with the view to the same key, and goes back to it in the rows', async () => {
  open({ view: 'layers' });
  await act(async () => $('.pu-timeline__key[data-pu-key="c"]')!.focus());
  await act(async () => show('curves'));
  assert.ok(dom.document.activeElement === mark('c'));
  await press(mark('c'), ',');
  await act(async () => {
    show('layers');
    await frame();
  });
  assert.ok(dom.document.activeElement === $('.pu-timeline__key[data-pu-key="b"]'));
});

test('the keyboard that was on a row’s name, or on a key of a value that is not in hand, comes to the list; one that was elsewhere stays there', async () => {
  for (const from of ['.pu-timeline__name', '.pu-timeline__key[data-pu-key="s2"]']) {
    open({ view: 'layers' });
    await act(async () => $(from)!.focus());
    await act(async () => show('curves'));
    assert.equal(dom.document.activeElement?.getAttribute('role'), 'option', from);
    assert.equal(dom.document.activeElement?.getAttribute('aria-selected'), 'true');
    cleanup();
  }
  undoSizes.push(sizeAll('pu-curves', 960, 180));
  open({ view: 'layers' });
  await act(async () => $('.pu-timeline__key[data-pu-key="s2"]')!.focus());
  await act(async () => show('curves'));
  assert.equal(dom.document.activeElement?.getAttribute('data-pu-key'), 'b', 'folded there is no list: the key in hand');
  cleanup();
  open({ view: 'layers' });
  const zoomIn = $('button[aria-label="Zoom in"]')!;
  await act(async () => zoomIn.focus());
  await act(async () => show('curves'));
  assert.ok(dom.document.activeElement === zoomIn);
});

test('a group with a name in the timeline’s own, its keys buttons, its handles sliders, its values a listbox', () => {
  open();
  const view = $('.pu-timeline [role="group"].pu-curves')!;
  assert.equal(view.getAttribute('aria-label'), 'Curves');
  assert.equal(view.querySelectorAll('[role="listbox"] [role="option"]').length, 3);
  assert.equal(view.querySelectorAll('g[role="button"][aria-label]').length, 3);
  assert.deepEqual([...view.querySelectorAll('[role="slider"][aria-valuetext]')].map((s) => s.getAttribute('aria-label')?.length! > 0), [true, true]);
  assert.equal(view.querySelectorAll('.pu-curves__playhead, .pu-curves__zoom, .pu-curves__title').length, 0, 'the timeline’s own serve');
  assert.equal(all('.pu-timeline__overlay .pu-timeline__playhead').length, 1);
});

test('loading: the lines and a still curve, and nothing to press; the timeline’s head works', async () => {
  const m = open({ loading: true, tracks: [] });
  assert.equal(all('.pu-curves__waiting').length, 1);
  assert.equal(all('.pu-curves__key').length, 0);
  assert.equal($('.pu-curves')!.getAttribute('aria-busy'), 'true');
  const still = (): string => $('.pu-curves__waiting')!.getAttribute('d')!;
  let was = still();
  await act(async () => m.find<HTMLButtonElement>('button[aria-label="Zoom in"]')!.click());
  assert.notEqual(still(), was, 'drawn at the lanes’ new scale');
  was = still();
  const renders = log.renders;
  wheel($('.pu-curves__svg')!, { ctrlKey: true, deltaY: -20, x: 400, y: 60 });
  assert.notEqual(still(), was, 'and while the fingers move');
  assert.equal(log.renders, renders);
});

test('under a finger the rows stay and nothing of the view is drawn; outside a timeline nothing is either', async () => {
  const m = open();
  $('.pu-timeline')!.style.setProperty('--pu-touch-only', 'block');
  await act(async () => m.render(h(Page, { timeline: { look: 'blocks' } })));
  assert.equal(all('.pu-curves').length, 0);
  assert.equal(all('[role="treegrid"]').length, 1);
  cleanup();
  mount(h(CurvesView, { tracks: TRACKS, onCommit: () => {} }));
  assert.equal(all('.pu-curves').length, 0);
});

test('given to the Timeline itself it takes the rows’ place in the very commit that brings it, and they are back in the one that takes it away', async () => {
  open({ view: 'layers' });
  assert.equal(log.rows, 1);
  await act(async () => show('curves'));
  assert.equal(log.rows, 0);
  await act(async () => show('layers'));
  assert.equal(log.rows, 1);
});

test('inside a part of the consumer’s it stands in the same place, and leaves it when it goes', async () => {
  const Framed = ({ children }: { children?: ReactNode }): JSX.Element => h(Fragment, null, children);
  open({ wrap: (view) => h(Framed, { key: 'v' }, view) });
  assert.equal(all('.pu-timeline__part .pu-curves').length, 1);
  assert.equal(all('[role="treegrid"]').length, 0);
  await act(async () => show('layers'));
  assert.equal(all('.pu-curves').length, 0);
  assert.equal(all('[role="treegrid"]').length, 1);
});

test('in strict mode, where each effect is undone and run again: it takes the rows’ place and gives it back, wrapped too, with one library docked and one commit a drag', async () => {
  const Framed = ({ children }: { children?: ReactNode }): JSX.Element => h(Fragment, null, children);
  for (const wrap of [(view: ReactNode) => view, (view: ReactNode) => h(Framed, { key: 'v' }, view)]) {
    const m = open({ strict: true, view: 'layers', library: true, wrap });
    for (const times of [1, 2]) {
      await act(async () => show('curves'));
      assert.deepEqual([all('.pu-timeline__part .pu-curves').length, all('.pu-curves__library').length, dock(), all('[role="treegrid"]').length], [1, 1, 236, 0]);
      const svg = $<HTMLElement>('.pu-curves__svg')!;
      drawAt(svg, 1, 760, 178);
      const [x, y] = markAt(mark('b'));
      await act(async () => pointer(svg, 'pointerdown', x, { y }));
      await act(async () => {
        pointer(svg, 'pointermove', x + 20, { y });
        await frame();
      });
      await act(async () => pointer(dom, 'pointerup', x + 20, { y }));
      assert.deepEqual([log.commits.length, log.cancels], [times, 0]);
      await act(async () => show('layers'));
      assert.deepEqual([all('.pu-curves').length, dock(), all('[role="treegrid"]').length], [0, 0, 1]);
    }
    m.unmount();
  }
});

test('drawn on a server as it will be on the page, and taken over there without a word', async () => {
  const page = h(Page, { library: true });
  const html = renderToString(page);
  assert.match(html, /pu-timeline__part.*pu-curves__svg/);
  assert.match(html, /class="pu-curves__key"/);
  const host = dom.document.body.appendChild(dom.document.createElement('div'));
  host.innerHTML = html;
  const said: unknown[] = [];
  const error = console.error;
  console.error = (...words: unknown[]) => void said.push(words[0]);
  try {
    let root: { unmount(): void };
    await act(async () => void (root = hydrateRoot(host, page, { onRecoverableError: (e) => void said.push(String(e)) })));
    assert.deepEqual(said, []);
    assert.equal(all('.pu-timeline__part .pu-curves').length, 1);
    await act(async () => root.unmount());
  } finally {
    console.error = error;
    host.remove();
  }
});

test('a timeline folded with a menu of the graph open, or with a key in hand: the menu goes with it, the drag is one cancel, and both are over when it opens again', async () => {
  open();
  const menus = (): number => all('[role="menu"]').length;
  const graph = (): HTMLElement => $('.pu-curves__svg')!;
  drawAt(graph(), 1, 760, 178);
  const [x, y] = markAt(mark('b'));
  await act(async () => void contextMenu(graph(), x, y));
  assert.equal(menus(), 1);
  await act(async () => fold(true));
  assert.deepEqual([menus(), all('.pu-curves__svg').length], [0, 0]);
  await act(async () => fold(false));
  assert.equal(menus(), 0);
  drawAt(graph(), 1, 760, 178);
  await act(async () => pointer(graph(), 'pointerdown', x, { y }));
  await act(async () => {
    pointer(graph(), 'pointermove', x + 30, { y });
    await frame();
  });
  assert.equal(log.inputs.length > 0, true);
  await act(async () => fold(true));
  assert.deepEqual([log.commits.length, log.cancels], [0, 1]);
  await act(async () => fold(false));
  assert.deepEqual([all('.pu-curves [data-dragging]').length, log.commits.length, log.cancels], [0, 0, 1]);
});

test('no listener of the window or the document is left when the view goes', async () => {
  const probe = mount(h(TouchProbe));
  const m = open({ view: 'layers' });
  const watch = attachedListeners();
  try {
    const rest = watch.byType();
    await act(async () => show('curves'));
    const [x, y] = markAt(mark('b'));
    const svg = $<HTMLElement>('.pu-curves__svg')!;
    drawAt(svg, 1, 760, 178);
    await act(async () => pointer(svg, 'pointerdown', x, { y }));
    await act(async () => {
      pointer(svg, 'pointermove', x + 20, { y });
      await frame();
    });
    await act(async () => show('layers'));
    assert.equal(log.commits.length, 0);
    assert.equal(log.cancels, 1, 'a drag the view takes away with it is a cancel');
    assert.deepEqual(watch.byType(), rest);
  } finally {
    watch.stop();
    m.unmount();
    probe.unmount();
  }
});

test('the application’s line under the rows stays under the curves: the same line, with the keyboard it had, and no key and no press in it is the timeline’s or the curves’', async () => {
  const heard: string[] = [];
  const chosen: string[] = [];
  const foot = { name: 'Voice', lane: h('button', { id: 'line', onKeyDown: (event: { key: string }) => void heard.push(event.key) }, 'Hello') };
  const m = open({ view: 'layers', timeline: { foot, time: 1, onSelect: () => void chosen.push('row') }, onSelect: () => void chosen.push('curve') });
  const line = $('#line')!;
  act(() => line.focus());
  await act(async () => show('curves'));
  const part = $('.pu-timeline__part')!;
  assert.ok(part.nextElementSibling === $('.pu-timeline__foot') && $('#line') === line && dom.document.activeElement === line);
  assert.equal(all('.pu-curves .pu-timeline__foot').length, 0);
  const keys = ['k', 'Backspace', 'Delete', 'ArrowRight', 'ArrowUp', 'Home', 'F9', 'h', 'e', ',', '+', 'Escape', 'Enter', ' '];
  const kept: string[] = [];
  for (const name of keys) {
    const event = new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: name });
    await act(async () => void line.dispatchEvent(event));
    await act(async () => key(line, 'keyup', name));
    if (event.defaultPrevented) kept.push(name);
  }
  const lane = $('.pu-timeline__foot .pu-timeline__lane')!;
  await act(async () => pointer(lane, 'pointerdown', onScreen(200)));
  await act(async () => (pointer(dom, 'pointermove', onScreen(300)), frame()));
  await act(async () => pointer(dom, 'pointerup', onScreen(300)));
  assert.deepEqual([heard, kept, chosen, log.commits, log.inputs, log.times], [keys, [], [], [], [], []]);
  // The curves' own keys are theirs still.
  act(() => $<HTMLElement>('.pu-curves__key[data-pu-key="b"]')!.focus());
  await act(async () => key(dom.document.activeElement!, 'keydown', 'Backspace'));
  assert.equal(log.commits.length, 1);
  m.unmount();
});

test('the application’s line under the rows with the library open and folded: the same line either way, its name as wide as the names and what is docked (styles/curves-view.test.ts), its lane at the ruler’s own', async () => {
  const foot = { name: 'Voice', lane: h('i', { id: 'line' }) };
  const m = open({ library: true, timeline: { foot } });
  const line = $('#line')!;
  assert.deepEqual([dock(), all('.pu-easelibrary').length], [236, 1]);
  assert.ok($('.pu-timeline__part')!.nextElementSibling === $('.pu-timeline__foot') && $('.pu-timeline__foot')!.contains(line));
  assert.ok(sheet().contains($('.pu-timeline__foot')) && sheet().contains($('.pu-timeline__ruler-lane')), 'in one sheet with the ruler, so one scroll takes both');
  await resize('pu-curves__graph', 760, 180);
  await resize('pu-curves', 960, 180);
  assert.ok($('.pu-curves')!.hasAttribute('data-folded'));
  assert.deepEqual([dock(), all('.pu-easelibrary').length, all('.pu-timeline__foot').length], [0, 0, 1]);
  assert.ok($('#line') === line);
  m.unmount();
});

test('loading, the keys that change the tracks do nothing, whatever is chosen; and an arrow held as it begins is put back once', async () => {
  let m = open({ loading: true });
  const on = m.find<HTMLElement>('.pu-curves [role="option"][tabindex="0"]')!;
  act(() => on.focus());
  for (const name of ['Backspace', 'Delete', 'h', 'F9', '[', ']', 'k', 'ArrowLeft', 'ArrowRight', 'ArrowDown']) {
    await press($('.pu-curves__foot') ?? on, name);
    await release($('.pu-curves__foot') ?? on, name);
  }
  assert.deepEqual([log.inputs, log.commits, log.cancels, log.tracks], [[], [], 0, TRACKS]);
  m.unmount();
  let wait!: (loading: boolean) => void;
  const Waits = (props: { children: ReactNode }): ReactNode => {
    const [loading, set] = useState(false);
    wait = set;
    const { props: own } = props.children as { props: CurvesViewProps };
    return h(CurvesView, { ...own, loading });
  };
  m = open({ wrap: (view) => h(Waits, null, view) });
  act(() => (mark('b') as unknown as HTMLElement).focus());
  await press(mark('b'), 'ArrowRight');
  assert.equal(log.inputs.length, 1);
  await act(async () => wait(true));
  assert.deepEqual([log.cancels, log.commits.length], [1, 0]);
  await release($('.pu-curves')!, 'ArrowRight');
  assert.deepEqual([log.cancels, log.commits.length, log.tracks.find((t) => t.id === 'opacity')!.keys[1]!.t], [1, 0, 1.25]);
  m.unmount();
});

test('a handle in hand is under the pointer however the lanes are zoomed and scrolled meanwhile, before the hand has moved too', async () => {
  for (const early of [false, true]) {
    const m = open({ timeline: { defaultZoom: 2 } });
    const svg = $('.pu-curves__svg')!;
    const handle = (): [number, number] => markAt($('[data-pu-handle="1"]')!);
    const [x, y] = handle();
    const from = body().scrollLeft;
    const move = (to: number) =>
      act(async () => {
        pointer(svg, 'pointermove', to, { y });
        await frame();
      });
    /** The pointer took it 2 px beside its middle. */
    const under = (at: number): void => assert.ok(Math.abs(handle()[0] - (at - 2 + body().scrollLeft - from)) < 0.6, `${handle()[0]} for ${at - 2 + body().scrollLeft - from}`);
    await act(async () => pointer(svg, 'pointerdown', x + 2, { y }));
    if (!early) await move(x - 28);
    wheel(svg, { ctrlKey: true, deltaY: -20, x: 200 + x - 28, y: 60 });
    await move(x - 30);
    under(x - 30);
    wheel(svg, { ctrlKey: true, deltaY: 12, x: 200 + x - 30, y: 60 });
    await move(x - 32);
    under(x - 32);
    await act(async () => pointer(svg, 'pointerup', x - 32, { y }));
    assert.equal(log.commits.length, 1);
    m.unmount();
  }
});

test('an easing rested on in the docked library is an input here too, left a cancel, pressed the commit of the same gesture', async () => {
  const gestures: string[] = [];
  const m = open({ library: true, onInput: (moves, gesture) => void (log.inputs.push(moves), gestures.push(gesture)) });
  const option = $('.pu-easelibrary__option[data-pu-item="p-snap"]')!;
  const over = () => act(async () => void option.dispatchEvent(new dom.PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse', pointerId: 1 })));
  await over();
  hover(option);
  assert.deepEqual(log.inputs.map((moves) => moves.map((move) => [move.key, move.ease])), [[['b', 'cubic-bezier(0.9, 0, 0.1, 1)']]]);
  await act(async () => (option as unknown as HTMLElement).click());
  assert.deepEqual([log.commits.length, log.commits[0]!.gesture, log.cancels], [1, gestures[0], 0]);
  // The timeline goes to its rows with one rested on: put back once.
  const other = $('.pu-easelibrary__option:not([data-pu-item="p-snap"])')!;
  await act(async () => void other.dispatchEvent(new dom.PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse', pointerId: 1 })));
  hover(other);
  await act(async () => show('layers'));
  assert.deepEqual([log.commits.length, log.cancels], [1, 1]);
  m.unmount();
});
