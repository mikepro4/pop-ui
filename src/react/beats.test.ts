// Beats on a timeline: the grid that is two dashed lines however long the film, thinned as there is less room for it, also in
// the middle of a pinch; what is dragged held to the beat or to the bar; each cut on the beat or so many frames off it,
// by its shape and in words; the film's own numbers in every scene; a server's page hydrated in silence.
import { dom, frame, key, pointer, wheel } from './dom.test-helper.ts';
import { cleanup, hover, mount, wait } from './render.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useState } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { applyMoves } from '../time/moves.ts';
import { Beats, type BeatsProps } from './beats.ts';
import { MessagesProvider } from './messages-provider.ts';
import type { TimelineRow } from './timeline-context.ts';
import { onFrame as frameOf } from './timeline-math.ts';
import { Timeline, type TimelineProps } from './timeline.ts';

afterEach(cleanup);

const LENGTH = 4;
const FPS = 24;
const PPS = (760 - 24) / LENGTH;
const xAt = (t: number): number => 200 + 12 + t * PPS;
const ROWS: TimelineRow[] = [{ kind: 'track', id: 'opacity', name: 'Opacity', keys: [{ id: 'a', t: 0.5, v: 0, ease: 'linear' }] }];
const GIVEN: TimelineProps = { length: LENGTH, fps: FPS, time: 0, onTime: () => undefined, rows: ROWS };
/** 128 a minute from 0.12: a beat is 0.46875 s, and falls between frames. */
const TEMPO = { bpm: 128, first: 0.12 };
const BEAT = 60 / 128;
const onFrame = (t: number): number => frameOf(t, FPS);
/** As a key's time is stored: to a millionth. */
const stored = (t: number): number => Math.round(onFrame(t) * 1e6) / 1e6;

const tree = (beats: BeatsProps | null, extra: Partial<TimelineProps> = {}) => h(Timeline, { ...GIVEN, ...extra }, h(Timeline.Ruler), h(Timeline.Playhead), beats && h(Beats, beats));
const grid = (m: ReturnType<typeof mount>): HTMLElement | null => m.find('.pu-beats__grid');

function editor(beats: BeatsProps, extra: Partial<TimelineProps> = {}) {
  const told: { keys: number[]; times: number[]; inputs: number[] } = { keys: [], times: [], inputs: [] };
  const Editor = () => {
    const [rows, setRows] = useState(ROWS);
    const [time, setTime] = useState(0);
    return tree(beats, {
      time,
      rows,
      onTime: (t) => {
        told.times.push(t);
        setTime(t);
      },
      onTimeInput: (t) => void told.inputs.push(t),
      onKeysCommit: (c) => {
        told.keys.push(c.value[0]!.t);
        setRows((now) => applyMoves(now, c.value) as TimelineRow[]);
      },
      ...extra,
    });
  };
  const m = mount(h(Editor));
  const guide = (): string => (m.find('.pu-timeline__guide')!.style.getPropertyValue('--pu-timeline-guide-on') === '1' ? m.find<HTMLElement>('.pu-timeline__guide')!.dataset.to! : 'none');
  const tag = (): string => m.find('[data-held] [data-pu-tag]')!.textContent!;
  return { m, told, guide, tag };
}
const said = (): string => dom.document.querySelector('[data-pop-ui-announcer]')?.textContent ?? '';
const move = (x: number, keys: { ctrlKey?: boolean } = {}): Promise<void> =>
  act(async () => {
    pointer(dom, 'pointermove', x, keys);
    await frame();
  });

test('the grid is two lines, the bars’ over the beats’: a film of ten minutes at 300 a minute draws not one element more than a scene of four seconds', () => {
  const m = mount(tree({ tempo: TEMPO }));
  assert.deepEqual([...grid(m)!.children].map((line) => line.getAttribute('class')), ['pu-beats__line', 'pu-beats__bar']);
  const elements = m.all('.pu-timeline__under *').length;
  assert.equal(elements, 3);
  assert.ok(!grid(m)!.hasAttribute('data-thin'), 'a beat is 86 px wide');
  assert.equal(grid(m)!.style.getPropertyValue('--pu-beats-bars'), '4');
  assert.equal(grid(m)!.style.getPropertyValue('--pu-beats-phase'), '0.12');
  assert.equal(m.find('.pu-timeline__sheet')!.style.getPropertyValue('--pu-beats-step'), String(BEAT));
  // 3,000 beats in 736 px: a quarter of a pixel each. No beat is drawn, and every thirty-second bar.
  m.render(tree({ tempo: { bpm: 300 } }, { length: 600, rows: [] }));
  assert.equal(m.all('.pu-timeline__under *').length, elements);
  assert.ok(grid(m)!.hasAttribute('data-thin'));
  assert.equal(grid(m)!.style.getPropertyValue('--pu-beats-bars'), '128');
  assert.equal(m.all('.pu-timeline__measure').length, 0, 'nor a number for every bar');
  // Turned off, or with no tempo to draw: no grid.
  m.render(tree({ tempo: TEMPO, lanes: false }));
  assert.ok(grid(m) === null);
  assert.ok(m.find('.pu-timeline')!.hasAttribute('data-beats'), 'the ruler keeps them');
  for (const none of [{}, { tempo: { bpm: 0 } }, { tempo: { bpm: NaN } }, { tempo: { bpm: 120, first: NaN } }, { tempo: TEMPO, offset: NaN }]) {
    m.render(tree(none));
    assert.ok(grid(m) === null, JSON.stringify(none));
    assert.ok(!m.find('.pu-timeline')!.hasAttribute('data-beats'));
  }
});

test('the ruler’s value says that the playhead is on the beat, from the first and as the tempo changes under it', () => {
  const m = mount(tree({ tempo: { bpm: 120 } }, { time: 1.5 }));
  const value = (): string | null => m.find('.pu-timeline__ruler')!.getAttribute('aria-valuetext');
  assert.equal(value(), '1.50 seconds, frame 36, on the beat');
  m.render(tree({ tempo: { bpm: 119 } }, { time: 1.5 }));
  assert.equal(value(), '1.50 seconds, frame 36, on the beat', 'half a frame is on it');
  m.render(tree({ tempo: { bpm: 100 } }, { time: 1.5 }));
  assert.equal(value(), '1.50 seconds, frame 36');
  m.render(tree({ tempo: { bpm: 40 } }, { time: 1.5 }));
  assert.equal(value(), '1.50 seconds, frame 36, on the beat');
});

test('in the middle of a pinch the grid fills and thins without a render', async () => {
  let renders = 0;
  const Counted = () => {
    renders += 1;
    return tree({ tempo: { bpm: 300, first: -0.35, perBar: 3 } }, { length: 48, rows: [] });
  };
  const m = mount(h(Counted));
  const el = grid(m)!;
  const drawn = (): [boolean, string, number] => [el.hasAttribute('data-thin'), el.style.getPropertyValue('--pu-beats-bars'), Math.round(Number(el.style.getPropertyValue('--pu-beats-phase')) * 1e9) / 1e9];
  const pinch = (deltaY: number, times: number): Promise<void> =>
    act(async () => {
      for (let i = 0; i < times; i += 1) wheel(m.find('.pu-timeline__body')!, { ctrlKey: true, deltaY });
    });
  // 736 px for 48 s: a beat is 3.07 px, a bar of three 9.2 px. No beat, and every fourth bar, counted from the music's
  // first: it began 0.35 s before this timeline's 0, so the first of those drawn is where the fifth bar begins.
  assert.deepEqual(drawn(), [true, '12', 2.05]);
  const before = renders;
  await pinch(-30, 3);
  assert.deepEqual(drawn(), [false, '3', 0.25], 'two and a half times that: room for every beat');
  await pinch(30, 1);
  assert.deepEqual(drawn(), [true, '6', 0.85], '5.7 px: every second bar, no beat');
  await pinch(30, 2);
  assert.deepEqual(drawn(), [true, '12', 2.05]);
  assert.equal(renders, before);
  // Let go, React draws the same.
  await pinch(-30, 3);
  await wait(200);
  assert.deepEqual(drawn(), [false, '3', 0.25]);
});

test('a key 4 px from a beat lands on its frame and says so; ⌃ lets it go; with `bars` only a bar holds; with snap off nothing does', async () => {
  const beat = 0.12 + 5 * BEAT;
  const bar = 0.12 + 4 * BEAT;
  const e = editor({ tempo: TEMPO });
  const a = (): Element => e.m.find('[data-pu-key="a"]')!;
  const drag = async (from: number, to: number, keys: { ctrlKey?: boolean } = {}): Promise<void> => {
    await act(async () => pointer(a(), 'pointerdown', xAt(from)));
    await move(xAt(from) + 8, keys);
    await move(to, keys);
  };
  const drop = (x: number): Promise<void> => act(async () => pointer(dom, 'pointerup', x));
  await drag(0.5, xAt(beat) + 4);
  assert.equal(e.guide(), 'beat');
  assert.equal(e.tag(), `${onFrame(beat).toFixed(2)} s · on the beat`);
  await drop(xAt(beat) + 4);
  assert.deepEqual(e.told.keys, [stored(beat)]);
  assert.equal(said(), `Move keyframes, ${onFrame(beat).toFixed(2)} seconds, on the beat`);
  await drag(onFrame(beat), xAt(beat) - 5 - 0.5 * PPS, {});
  await move(xAt(beat) + 5, { ctrlKey: true });
  assert.equal(e.guide(), 'none');
  assert.doesNotMatch(e.tag(), /beat/, 'a frame off it');
  await act(async () => key(dom.document.body, 'keydown', 'Escape'));
  e.m.unmount();

  const bars = editor({ tempo: TEMPO, snap: 'bars' });
  await act(async () => pointer(a(), 'pointerdown', xAt(0.5)));
  await move(xAt(1));
  await move(xAt(beat) + 4);
  assert.equal(bars.guide(), 'none');
  await move(xAt(bar) + 4);
  assert.equal(bars.guide(), 'beat');
  await act(async () => pointer(dom, 'pointerup', xAt(bar) + 4));
  assert.deepEqual(bars.told.keys, [stored(bar)]);
  bars.m.unmount();

  const off = editor({ tempo: TEMPO, snap: false, cuts: [{ t: 1, label: 'A cut' }] });
  await act(async () => pointer(a(), 'pointerdown', xAt(0.5)));
  await move(xAt(1));
  await move(xAt(beat) + 5);
  assert.equal(off.guide(), 'none');
  // On its frame all the same: it is said, though nothing held it there.
  await move(xAt(onFrame(beat)) + 1);
  assert.equal(off.guide(), 'none');
  assert.match(off.tag(), /on the beat$/);
  await act(async () => pointer(dom, 'pointerup', xAt(onFrame(beat)) + 1));
});

test('the playhead scrubbed holds to the beats and the cuts; a beat past the end of the length holds nothing', async () => {
  const e = editor({ tempo: { bpm: 60, first: 0.98 }, cuts: [{ t: 1.5, label: 'A cut' }, { t: 9, label: 'Past the end' }] }, { length: LENGTH - 0.05 });
  const p = (760 - 24) / (LENGTH - 0.05);
  const x = (t: number): number => 200 + 12 + t * p;
  await act(async () => pointer(e.m.find('.pu-timeline__ruler')!, 'pointerdown', x(0.98) + 4));
  assert.equal(e.guide(), 'beat');
  assert.equal(e.told.inputs.at(-1), onFrame(0.98));
  await move(x(1.5) - 5);
  assert.equal(e.guide(), 'cut');
  assert.equal(e.told.inputs.at(-1), 1.5);
  await move(x(LENGTH - 0.05));
  assert.equal(e.guide(), 'none', 'the fourth beat is at 3.98, near and past the end');
  await act(async () => pointer(dom, 'pointerup', x(LENGTH - 0.05)));
});

test('only a line that is drawn holds: beats with no room to be drawn take nothing from what stands among them', async () => {
  // Three minutes at 128 a minute: a beat is under 2 px, a bar under 8, and every fourth bar is drawn, 7.5 s apart.
  const length = 180;
  const x = (t: number): number => 200 + 12 + (t * (760 - 24)) / length;
  const cut = 63.75;
  for (const snap of [true, 'bars'] as const) {
    const e = editor({ tempo: { bpm: 128 }, snap, cuts: [{ t: cut, label: 'A cut' }] }, { length });
    assert.deepEqual([grid(e.m)!.hasAttribute('data-thin'), grid(e.m)!.style.getPropertyValue('--pu-beats-bars')], [true, '16']);
    await act(async () => pointer(e.m.find('.pu-timeline__ruler')!, 'pointerdown', x(cut) - 6));
    for (let off = -6; off <= 6; off += 1) {
      await move(x(cut) + off);
      assert.deepEqual([e.guide(), e.told.inputs.at(-1)], ['cut', cut], `${off} px from the cut, snap ${snap}`);
    }
    await move(x(60) - 4);
    assert.deepEqual([e.guide(), e.told.inputs.at(-1)], ['beat', 60], 'a bar that is drawn');
    await move(x(cut) + 8);
    assert.equal(e.guide(), 'none', 'nor one that is not');
    await act(async () => pointer(dom, 'pointerup', x(cut) + 8));
    e.m.unmount();
  }
  // Zoomed until each beat has its line, each of them holds.
  const near = editor({ tempo: { bpm: 128 } }, { length, defaultZoom: 5 });
  assert.ok(!grid(near.m)!.hasAttribute('data-thin'));
  const second = 200 + 12 + (BEAT * 5 * (760 - 24)) / length;
  await act(async () => pointer(near.m.find('.pu-timeline__ruler')!, 'pointerdown', second + 3));
  assert.deepEqual([near.guide(), near.told.inputs.at(-1)], ['beat', onFrame(BEAT)]);
  await act(async () => pointer(dom, 'pointerup', second + 3));
});

test('a cut is on the beat or so many frames off it: by its mark’s shape and in words; one outside the length is not drawn', async () => {
  const cuts = [
    { t: 0.12 + 2 * BEAT, label: 'The cut into this scene' },
    { t: 0.12 + 2 * BEAT + 2 / FPS, label: 'Late' },
    { t: 0.12 + 3 * BEAT - 1 / FPS, label: 'Early' },
    { t: LENGTH, label: 'The cut out of it' },
    { t: -0.5, label: 'Before' },
    { t: 4.2, label: 'After' },
    { t: NaN, label: 'Nowhere' },
  ];
  const m = mount(tree({ tempo: TEMPO, cuts }));
  const marks = (): [string, boolean][] => m.all('.pu-beats__cut').map((el) => [el.getAttribute('aria-label')!, el.hasAttribute('data-on')]);
  assert.deepEqual(marks(), [
    ['The cut into this scene, on the beat', true],
    ['Late, 2 frames after the beat', false],
    ['Early, 1 frame before the beat', false],
    // 4 s is 0.13 s after beat 9, at 3.87.
    ['The cut out of it, 3 frames after the beat', false],
  ]);
  assert.ok(m.all('.pu-beats__cut').every((el) => el.getAttribute('role') === 'img'));
  // Rested on: the same words.
  hover(m.all('.pu-beats__cut')[1]!);
  await wait(380);
  assert.equal(m.find('.pu-tooltip')?.textContent, 'Late, 2 frames after the beat');
  // No tempo: nothing to be set against.
  m.render(tree({ cuts }));
  assert.equal(marks().length, 0);
  // The words are the page's.
  m.render(h(MessagesProvider, { messages: { moments: { offTheBeat: (n) => `${n} Bilder`, onTheBeat: 'auf dem Schlag' } }, children: tree({ tempo: TEMPO, cuts: cuts.slice(0, 2) }) }));
  assert.deepEqual(marks().map(([words]) => words), ['The cut into this scene, auf dem Schlag', 'Late, 2 Bilder']);
});

test('a press on a cut’s mark is the ruler’s: the playhead goes there, held to the cut', async () => {
  const e = editor({ tempo: TEMPO, cuts: [{ t: 1.5, label: 'A cut' }] });
  const mark = e.m.find('.pu-beats__cut')!;
  await act(async () => pointer(mark, 'pointerdown', xAt(1.5) + 2));
  assert.equal(e.told.inputs.at(-1), 1.5);
  await act(async () => pointer(dom, 'pointerup', xAt(1.5) + 2));
  assert.deepEqual(e.told.times, [1.5]);
});

test('a scene in the middle of a film keeps the film’s numbers; the Timeline’s own tempo is taken when none is given', () => {
  // The scene begins 12.4 s into the film: at 120, bar 7 begins at 12 and bar 8 at 14.
  const m = mount(tree({ tempo: { bpm: 120 }, offset: 12.4 }));
  const bars = (): [string, number][] => m.all('.pu-timeline__measure').map((el) => [el.textContent!, Math.round(Number(/\* ([-\d.e]+)\)/.exec(el.style.left)![1]!) * 1e6) / 1e6]);
  assert.deepEqual(bars(), [['bar 8', 1.6], ['bar 9', 3.6]]);
  m.render(tree({ offset: 0.5 }, { tempo: 60 }));
  assert.deepEqual(bars(), [['bar 2', 3.5]]);
  m.render(tree({ tempo: { bpm: 60, perBar: 2 }, offset: 0.5 }, { tempo: 240 }));
  assert.deepEqual(bars(), [['bar 2', 1.5], ['bar 3', 3.5]], 'its own before the Timeline’s');
});

test('from a server: the same page, hydrated in silence; outside a Timeline, nothing', async () => {
  const page = tree({ tempo: TEMPO, offset: 3, cuts: [{ t: 0, label: 'The cut into this scene' }, { t: 1.5, label: 'A cut' }] }, { tempo: 128 });
  const html = renderToString(page);
  assert.match(html, /class="pu-beats__grid"/);
  assert.equal([...html.matchAll(/class="pu-beats__cut"/g)].length, 2);
  const host = dom.document.createElement('div');
  host.innerHTML = html;
  dom.document.body.append(host);
  const errors: string[] = [];
  const error = console.error;
  console.error = (...parts: unknown[]) => void errors.push(parts.map(String).join(' ').slice(0, 300));
  let root: ReturnType<typeof hydrateRoot> | null = null;
  try {
    await act(async () => {
      root = hydrateRoot(host, page, { onRecoverableError: (e) => void errors.push(String(e)) });
    });
  } finally {
    console.error = error;
  }
  assert.deepEqual(errors, []);
  act(() => root!.unmount());
  host.remove();
  assert.equal(renderToString(h(Beats, { tempo: TEMPO })), '');
});
