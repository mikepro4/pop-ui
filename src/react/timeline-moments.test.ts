// What stands on the timeline's moments, apart from any part that does: where the Timeline draws a part that says so of
// itself, on a server too, that one keeps its state while another comes and goes, and what a part may bring to the
// Timeline's drags: moments to hold to, and words said of a moment.
import { dom, frame, key, pointer } from './dom.test-helper.ts';
import { cleanup, mount } from './render.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useContext, useLayoutEffect, useState } from 'react';
import { applyMoves } from '../time/moves.ts';
import { PlaceContext, useTimeline, type TimelineAddition, type TimelineBeats, type TimelineRow } from './timeline-context.ts';
import { Timeline, type TimelineProps } from './timeline.ts';

afterEach(cleanup);

const LENGTH = 4;
const FPS = 24;
const ROWS: TimelineRow[] = [
  { kind: 'bar', id: 'title', name: 'Title', from: 0.5, to: 1.5 },
  { kind: 'track', id: 'opacity', name: 'Opacity', depth: 1, keys: [{ id: 'a', t: 1, v: 0, ease: 'linear' }] },
];
const GIVEN: TimelineProps = { length: LENGTH, fps: FPS, time: 0, onTime: () => undefined, rows: ROWS };

test('a part on the moments is drawn on the ruler under the playhead’s flag, under the rows and over them; with no ruler, or folded, once more to answer', async () => {
  const { renderToString } = await import('react-dom/server');
  const Placed = Object.assign(({ name = 'mark' }: { name?: string }) => h('i', { 'data-at': `${name}:${useContext(PlaceContext) ?? 'nowhere'}` }), { timelinePlace: 'moments' as const });
  const Plain = () => h('i', { 'data-at': `plain:${useContext(PlaceContext) ?? 'nowhere'}` });
  const seen = (node: Parameters<typeof renderToString>[0]): string[] => [...renderToString(node).matchAll(/data-at="([^"]*)"|class="(pu-timeline__(?:ruler|flag|rows|overlay|playhead|frame))"|(<\/div><div class="pu-timeline__grip")/g)].map((m) => m[1] ?? m[2]?.replace('pu-timeline__', '') ?? 'edge');
  const parts = [h(Timeline.Playhead, { key: 'p' }), h(Plain, { key: 'plain' }), h(Placed, { key: 'm' })];
  // Whatever the order they are given in: the ruler first, what stands on the moments over it, the playhead's flag on top.
  assert.deepEqual(seen(h(Timeline, GIVEN, h(Timeline.Ruler), parts)), ['frame', 'ruler', 'mark:ruler', 'flag', 'mark:under', 'rows', 'overlay', 'mark:lanes', 'playhead', 'edge', 'plain:nowhere']);
  assert.deepEqual(seen(h(Timeline, GIVEN, parts)), ['frame', 'mark:under', 'rows', 'overlay', 'mark:lanes', 'playhead', 'edge', 'mark:nowhere', 'plain:nowhere'], 'no ruler: one that draws nowhere, for its acts');
  assert.deepEqual(seen(h(Timeline, { ...GIVEN, folded: true }, h(Timeline.Ruler), parts)), ['mark:nowhere', 'plain:nowhere']);
  assert.ok(!renderToString(h(Timeline, GIVEN, h(Timeline.Ruler))).includes('pu-timeline__under'), 'a timeline with none of them carries nothing');
});

test('one of two parts on the moments goes, and the other keeps its state', () => {
  const Counter = Object.assign(
    ({ name }: { name: string }) => {
      const [n, setN] = useState(0);
      const place = useContext(PlaceContext);
      return place === 'ruler' ? h('button', { 'data-name': name, onClick: () => setN(n + 1) }, `${name} ${n}`) : null;
    },
    { timelinePlace: 'moments' as const },
  );
  const tree = (first: boolean) => h(Timeline, GIVEN, h(Timeline.Ruler), first && h(Counter, { name: 'first' }), h(Counter, { name: 'second' }));
  const m = mount(tree(true));
  act(() => m.find('[data-name="second"]')!.click());
  assert.equal(m.find('[data-name="second"]')!.textContent, 'second 1');
  m.render(tree(false));
  assert.equal(m.find('[data-name="second"]')!.textContent, 'second 1');
  assert.equal(m.all('[data-name]').length, 1);
});

const PPS = (760 - 24) / LENGTH;
const xAt = (t: number): number => 200 + 12 + t * PPS;

/** A part that only brings something: once, from the place under the rows. */
const Brings = Object.assign(
  (props: TimelineAddition) => {
    const tl = useTimeline();
    const place = useContext(PlaceContext);
    useLayoutEffect(() => (place === 'under' ? tl!.add(props) : undefined));
    return null;
  },
  { timelinePlace: 'moments' as const },
);

/** An editor of one key and one bar, and everything it was told. */
function editor(brought: TimelineAddition | null, extra: Partial<TimelineProps> = {}) {
  const told: { times: [number, string][]; inputs: number[]; keys: number[]; bars: number[]; renders: number } = { times: [], inputs: [], keys: [], bars: [], renders: 0 };
  const Editor = () => {
    const [rows, setRows] = useState(ROWS);
    const [time, setTime] = useState(0);
    told.renders += 1;
    return h(
      Timeline,
      {
        length: LENGTH,
        fps: FPS,
        time,
        rows,
        onTime: (t, how) => {
          told.times.push([t, how]);
          setTime(t);
        },
        onTimeInput: (t) => void told.inputs.push(t),
        onKeysCommit: (c) => {
          told.keys.push(c.value[0]!.t);
          setRows((now) => applyMoves(now, c.value) as TimelineRow[]);
        },
        onBarCommit: (c) => void told.bars.push(c.value.from),
        ...extra,
      },
      h(Timeline.Ruler),
      h(Timeline.Playhead),
      brought && h(Brings, brought),
    );
  };
  const m = mount(h(Editor));
  const guide = (): string => (m.find('.pu-timeline')!.style.getPropertyValue('--pu-timeline-guide-on') === '1' ? m.find<HTMLElement>('.pu-timeline__guide')!.dataset.to! : 'none');
  return { m, told, guide };
}
const said = (): string => dom.document.querySelector('[data-pop-ui-announcer]')?.textContent ?? '';
const move = (x: number, keys: { ctrlKey?: boolean } = {}): Promise<void> =>
  act(async () => {
    pointer(dom, 'pointermove', x, keys);
    await frame();
  });

test('the playhead scrubbed holds to what a part brings, and to nothing else; ⌃ and snapping off let it go', async () => {
  const marker = { kind: 'marker', t: 1.3, id: 'marker:m' } as const;
  const { m, told, guide } = editor({ targets: () => [marker] });
  const ruler = m.find('.pu-timeline__ruler')!;
  await act(async () => pointer(ruler, 'pointerdown', xAt(1.3) + 5));
  assert.equal(told.inputs.at(-1), 1.3, 'held from the press');
  assert.equal(guide(), 'marker');
  const renders = told.renders;
  await move(xAt(1.3) + 5, { ctrlKey: true });
  assert.ok(Math.abs(told.inputs.at(-1)! - (1.3 + 5 / PPS)) < 1e-9, '⌃: where the pointer is');
  assert.equal(guide(), 'none');
  await move(xAt(1.3) - 5);
  assert.equal(told.inputs.at(-1), 1.3);
  // The key and the bar's ends it runs over never hold it, nor does the length's end.
  for (const [t, by] of [[1, 3], [1.5, -3], [LENGTH, -3]] as const) {
    await move(xAt(t) + by);
    assert.ok(Math.abs(told.inputs.at(-1)! - (t + by / PPS)) < 1e-9, `free at ${t}`);
    assert.equal(guide(), 'none');
  }
  await move(xAt(1.3) + 2);
  assert.equal(guide(), 'marker');
  await act(async () => pointer(dom, 'pointerup', xAt(1.3) + 2));
  assert.equal(told.renders, renders + 1, 'one render, at the release');
  assert.deepEqual(told.times, [[Math.round(1.3 * FPS) / FPS, 'scrub']], 'let go on it, it comes to rest on its frame');
  assert.equal(guide(), 'none');
  // Given up: no guide is left behind.
  await act(async () => pointer(ruler, 'pointerdown', xAt(2)));
  await move(xAt(1.3));
  assert.equal(guide(), 'marker');
  await act(async () => key(dom.document.body, 'keydown', 'Escape'));
  assert.equal(guide(), 'none');
  assert.equal(told.times.length, 1);
  m.unmount();

  const off = editor({ targets: () => [marker] }, { snapping: false });
  await act(async () => pointer(off.m.find('.pu-timeline__ruler')!, 'pointerdown', xAt(1.3) + 5));
  assert.ok(Math.abs(off.told.inputs.at(-1)! - (1.3 + 5 / PPS)) < 1e-9);
  await act(async () => pointer(dom, 'pointerup', xAt(1.3) + 5));
  off.m.unmount();

  const bare = editor(null);
  await act(async () => pointer(bare.m.find('.pu-timeline__ruler')!, 'pointerdown', xAt(1.3) + 5));
  assert.ok(Math.abs(bare.told.inputs.at(-1)! - (1.3 + 5 / PPS)) < 1e-9, 'a timeline with no such part scrubs as it did');
  await act(async () => pointer(dom, 'pointerup', xAt(1.3) + 5));
});

test('a key and a bar hold to what a part brings beside their own; what it says of a moment is in the tag and aloud', async () => {
  // It brings the nearest half second, and says so of any moment on one.
  const half = (t: number): number => Math.round(t * 2) / 2;
  const { m, told, guide } = editor({ targets: (t) => [{ kind: 'beat', t: half(t) }], says: (t) => (Math.abs(t - half(t)) < 1e-9 ? 'on the half' : null) });
  const a = m.find('[data-pu-key="a"]')!;
  await act(async () => pointer(a, 'pointerdown', xAt(1)));
  await move(xAt(2));
  await move(xAt(2.5) - 4);
  assert.equal(guide(), 'beat');
  assert.equal(m.find('[data-held] [data-pu-tag]')!.textContent, '2.50 s · on the half');
  await move(xAt(2.5) - 20);
  assert.doesNotMatch(m.find('[data-held] [data-pu-tag]')!.textContent!, /half/);
  await move(xAt(2.5) - 4);
  await act(async () => pointer(dom, 'pointerup', xAt(2.5) - 4));
  assert.deepEqual(told.keys, [2.5]);
  assert.equal(said(), 'Move keyframes, 2.50 seconds, on the half');
  // By the keys as well: a frame on, and it is said only when it is so.
  const at = (): Element => m.find('[data-pu-key="a"]')!;
  await act(async () => (at() as HTMLElement).focus());
  await act(async () => {
    key(at(), 'keydown', 'ArrowRight');
    key(at(), 'keyup', 'ArrowRight');
  });
  assert.equal(said(), 'Move keyframes');
  await act(async () => {
    key(at(), 'keydown', 'ArrowLeft');
    key(at(), 'keyup', 'ArrowLeft');
  });
  assert.equal(said(), 'Move keyframes, 2.50 seconds, on the half');
  const bar = m.find('[data-pu-bar="title"]')!;
  await act(async () => pointer(bar, 'pointerdown', xAt(0.75)));
  await move(xAt(0.75) + 20);
  await move(xAt(0.75) + 0.5 * PPS + 4);
  assert.equal(m.find('[data-held] [data-pu-tag]')!.textContent, '1.00 s · on the half');
  await act(async () => pointer(dom, 'pointerup', xAt(0.75) + 0.5 * PPS + 4));
  assert.deepEqual(told.bars, [1]);
});

test('a part brings the ruler its beats: its first beat, its bars, the numbers the music gives them; without one the tempo’s own, as ever', () => {
  const heard: (TimelineBeats | null)[] = [];
  const Tempo = Object.assign(
    (_props: { from: number }) => {
      heard.push(useTimeline()!.beats);
      return null;
    },
    { timelinePlace: 'moments' as const, timelineBeats: (props: { from: number }, bpm: number | undefined) => (bpm ? { bpm, first: props.from, perBar: 3 } : null) },
  );
  const bars = (m: ReturnType<typeof mount>): [string, string, boolean][] => m.all('.pu-timeline__measure').map((el) => [el.textContent!, /\* ([-\d.e]+)\)/.exec(el.style.left)![1]!, el.hasAttribute('data-before')]);
  const paint = (m: ReturnType<typeof mount>): string => m.find<HTMLElement>('.pu-timeline__ruler')!.style.backgroundImage;
  const tree = (props: Partial<TimelineProps>, from: number | null) => h(Timeline, { ...GIVEN, ...props }, h(Timeline.Ruler), from !== null && h(Tempo, { from }));

  // 120 a minute, three to a bar, the first beat 1 s before this timeline's 0: bars at -1, 0.5, 2 and 3.5.
  const m = mount(tree({ tempo: 120 }, -1));
  assert.ok(m.find('.pu-timeline')!.hasAttribute('data-beats'));
  const sheet = m.find<HTMLElement>('.pu-timeline__sheet')!;
  assert.equal(sheet.style.getPropertyValue('--pu-beats-step'), '0.5');
  assert.equal(sheet.style.getPropertyValue('--pu-beats-phase'), '0.5');
  assert.deepEqual(bars(m), [['bar 2', '0.5', true], ['bar 3', '2', true], ['bar 4', '3.5', true]]);
  assert.equal(paint(m), [
    `repeating-linear-gradient(to right, var(--pu-ink-off) 0 1px, transparent 1px ${PPS / FPS}px)`,
    `repeating-linear-gradient(to right, var(--pu-beats-tick) 0 1px, transparent 1px ${0.5 * PPS}px)`,
    `repeating-linear-gradient(to right, var(--pu-beats-tick-bar) ${0.5 * PPS}px ${0.5 * PPS + 1}px, transparent ${0.5 * PPS + 1}px ${2 * PPS}px)`,
  ].join(', '));
  // The numbers the same, the object is the same: nothing inside draws again for it.
  const was = heard.at(-1);
  m.render(tree({ tempo: 120, length: LENGTH }, -1));
  assert.ok(heard.length > 1 && heard.at(-1) === was);
  // The first beat after nought: no bar is counted before it, and the first of them has no room before its tick.
  m.render(tree({ tempo: 120 }, 0.1));
  assert.deepEqual(bars(m), [['bar 1', '0.1', false], ['bar 2', '1.6', true], ['bar 3', '3.1', true]]);
  // No tempo, no beats of its own to give.
  m.render(tree({}, 0.1));
  assert.ok(!m.find('.pu-timeline')!.hasAttribute('data-beats'));
  assert.equal(sheet.style.getPropertyValue('--pu-beats-step'), '');
  assert.deepEqual(bars(m), []);

  // The part gone, the ruler draws the tempo as it did before there was one.
  m.render(tree({ tempo: 120 }, null));
  assert.ok(!m.find('.pu-timeline')!.hasAttribute('data-beats'));
  assert.deepEqual(bars(m), [['bar 1', '0', false], ['bar 2', '2', false], ['bar 3', '4', false]]);
  assert.equal(paint(m), [
    `repeating-linear-gradient(to right, var(--pu-ink-off) 0 1px, transparent 1px ${PPS / FPS}px)`,
    `repeating-linear-gradient(to right, var(--pu-timeline-beat) 0 1px, transparent 1px ${0.5 * PPS}px)`,
    `repeating-linear-gradient(to right, var(--pu-timeline-beat) 0 1px, transparent 1px ${2 * PPS}px)`,
  ].join(', '));
});
