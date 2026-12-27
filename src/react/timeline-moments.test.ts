// What stands on the timeline's moments, apart from any part that does: where the Timeline draws a part that says so of
// itself, on a server too, that one keeps its state while another comes and goes, and what a part may bring to the
// Timeline's drags: moments to hold to, and words said of a moment.
import { dom, key, pointer } from './dom.test-helper.ts';
import { runFrame, useTestClock, wait } from './clock.test-helper.ts';
import { cleanup, hover, leave, mount, rightClick } from './render.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, isValidElement, useContext, useLayoutEffect, useRef, useState, type ReactElement } from 'react';
import { applyMoves } from '../time/moves.ts';
import { PlaceContext, useTimeline, type TimelineAddition, type TimelineBeats, type TimelinePull, type TimelineRow } from './timeline-context.ts';
import { Timeline, type TimelineProps } from './timeline.ts';
import { createPointerDrag, useLatest } from './use-pointer-drag.ts';

afterEach(cleanup);
// The page's time is the test's own: two taps are as near each other as the test makes them, however slow the machine.
useTestClock();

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
  // One that says another place is, to this, a child like any other.
  const Other = Object.assign(() => h('i', { 'data-at': `other:${useContext(PlaceContext) ?? 'nowhere'}` }), { timelinePlace: 'elsewhere' });
  const seen = (node: Parameters<typeof renderToString>[0]): string[] => [...renderToString(node).matchAll(/data-at="([^"]*)"|class="(?:pu-figures )?(pu-timeline__(?:ruler|flag|rows|overlay|playhead|frame))"|(<\/div><div class="pu-timeline__grip")/g)].map((m) => m[1] ?? m[2]?.replace('pu-timeline__', '') ?? 'edge');
  const parts = [h(Timeline.Playhead, { key: 'p' }), h(Plain, { key: 'plain' }), h(Placed, { key: 'm' })];
  // Whatever the order they are given in: the ruler first, what stands on the moments over it, the playhead's flag on top.
  assert.deepEqual(seen(h(Timeline, GIVEN, h(Timeline.Ruler), parts)), ['frame', 'ruler', 'mark:ruler', 'flag', 'mark:under', 'rows', 'overlay', 'mark:lanes', 'playhead', 'edge', 'plain:nowhere']);
  assert.deepEqual(seen(h(Timeline, GIVEN, parts)), ['frame', 'mark:under', 'rows', 'overlay', 'mark:lanes', 'playhead', 'edge', 'mark:nowhere', 'plain:nowhere'], 'no ruler: one that draws nowhere, for its acts');
  assert.deepEqual(seen(h(Timeline, { ...GIVEN, folded: true }, h(Timeline.Ruler), parts)), ['mark:nowhere', 'plain:nowhere']);
  assert.ok(!renderToString(h(Timeline, GIVEN, h(Timeline.Ruler))).includes('pu-timeline__under'), 'a timeline with none of them carries nothing');
  assert.deepEqual(seen(h(Timeline, GIVEN, h(Timeline.Ruler), h(Other))), ['frame', 'ruler', 'rows', 'overlay', 'edge', 'other:nowhere']);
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

/** An editor of one key and one bar with a part on its moments, and everything it was told. */
function editor(brought: TimelineAddition | ReactElement | null, extra: Partial<TimelineProps> = {}) {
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
        onBarCommit: (c) => {
          told.bars.push(c.value.from);
          setRows((now) => now.map((row) => (row.kind === 'bar' && row.id === c.value.row ? { ...row, from: c.value.from, to: c.value.to } : row)));
        },
        ...extra,
      },
      h(Timeline.Ruler),
      h(Timeline.Playhead),
      brought && (isValidElement(brought) ? brought : h(Brings, brought)),
    );
  };
  const m = mount(h(Editor));
  const guide = (): string => (m.find('.pu-timeline__guide')!.style.getPropertyValue('--pu-timeline-guide-on') === '1' ? m.find<HTMLElement>('.pu-timeline__guide')!.dataset.to! : 'none');
  return { m, told, guide };
}
const said = (): string => dom.document.querySelector('[data-pop-ui-announcer]')?.textContent ?? '';
const move = (x: number, keys: { ctrlKey?: boolean; shiftKey?: boolean } = {}): Promise<void> =>
  act(async () => {
    pointer(dom, 'pointermove', x, keys);
    runFrame();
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
  await move(xAt(1.3) - 5, { shiftKey: true });
  assert.equal(told.inputs.at(-1), 1.3, '⇧ holds a key to the playhead alone; of the playhead itself it asks nothing');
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

  // Held to a moment a little past the end, it stays in the length.
  const past = editor({ targets: () => [{ kind: 'beat', t: LENGTH + 0.03 }] });
  await act(async () => pointer(past.m.find('.pu-timeline__ruler')!, 'pointerdown', xAt(LENGTH) + 2));
  assert.equal(past.guide(), 'beat');
  assert.equal(past.told.inputs.at(-1), LENGTH);
  await act(async () => pointer(dom, 'pointerup', xAt(LENGTH) + 2));
  past.m.unmount();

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
  // Of several, the one under the keyboard is the one spoken of.
  const two: TimelineRow[] = [{ kind: 'track', id: 'opacity', name: 'Opacity', keys: [{ id: 'a', t: 1.25, v: 0, ease: 'linear' }, { id: 'b', t: 2 - 1 / FPS, v: 0, ease: 'linear' }] }];
  const pair = editor({ says: (t) => (Math.abs(t - half(t)) < 1e-6 ? 'on the half' : null) }, { rows: two, selected: ['a', 'b'] });
  const b = pair.m.find('[data-pu-key="b"]')!;
  await act(async () => b.focus());
  await act(async () => {
    key(b, 'keydown', 'ArrowRight');
    key(b, 'keyup', 'ArrowRight');
  });
  assert.equal(said(), 'Move keyframes, 2.00 seconds, on the half');
  pair.m.unmount();
  const bar = m.find('[data-pu-bar="title"]')!;
  await act(async () => pointer(bar, 'pointerdown', xAt(0.75)));
  await move(xAt(0.75) + 20);
  await move(xAt(0.75) + 0.5 * PPS + 4);
  assert.equal(m.find('[data-held] [data-pu-tag]')!.textContent, '1.00 s · on the half');
  await act(async () => pointer(dom, 'pointerup', xAt(0.75) + 0.5 * PPS + 4));
  assert.deepEqual(told.bars, [1]);
  assert.equal(said(), 'Move bar, 1.00 seconds, on the half', 'a bar says where it has come to as a key does');
  // By the edge that was moved; and where there is nothing to say of a moment, what was done is all that is said.
  const pull = async (on: Element, from: number, to: number): Promise<string> => {
    await act(async () => pointer(on, 'pointerdown', xAt(from)));
    await move(xAt(from) + 20);
    await move(xAt(to));
    await act(async () => pointer(dom, 'pointerup', xAt(to)));
    return said();
  };
  const title = (): Element => m.find('[data-pu-bar="title"]')!;
  assert.equal(await pull(title().querySelector('[data-edge="end"]')!, 2, 2.5), 'Bar end, 2.50 seconds, on the half');
  assert.equal(await pull(title().querySelector('[data-edge="start"]')!, 1, 0.5), 'Bar start, 0.50 seconds, on the half');
  // By the arrows the same. (Each step says other words than the one before: the same are written a moment later.)
  const step = async (name: string): Promise<string> => {
    await act(async () => (title() as HTMLElement).focus());
    await act(async () => {
      key(title(), 'keydown', name);
      key(title(), 'keyup', name);
    });
    return said();
  };
  assert.deepEqual([await step('ArrowRight'), await step('ArrowLeft')], ['Move bar', 'Move bar, 0.50 seconds, on the half']);
  assert.equal(await pull(title(), 0.75, 0.75 + 5 / FPS), 'Move bar');
});

test('the ruler says of the playhead’s moment what there is to say of it, wherever it was brought from', async () => {
  const half = (t: number): number => Math.round(t * 2) / 2;
  const { m } = editor({ targets: (t) => [{ kind: 'beat', t: half(t) }], says: (t) => (Math.abs(t - half(t)) < 1e-9 ? 'on the half' : null) });
  const ruler = m.find('.pu-timeline__ruler')!;
  await act(async () => pointer(ruler, 'pointerdown', xAt(2.5) - 5));
  await act(async () => pointer(dom, 'pointerup', xAt(2.5) - 5));
  assert.equal(ruler.getAttribute('aria-valuetext'), '2.50 seconds, frame 60, on the half');
  await act(async () => key(ruler, 'keydown', 'ArrowRight'));
  assert.equal(ruler.getAttribute('aria-valuetext'), '2.54 seconds, frame 61');
  await act(async () => key(ruler, 'keydown', 'ArrowLeft'));
  assert.equal(ruler.getAttribute('aria-valuetext'), '2.50 seconds, frame 60, on the half');
});

test('a ruler that nothing else draws again hears what the parts say: as one comes, as it says another thing, and as it goes', () => {
  // An element kept from one drawing to the next, as a compiler that keeps them does it.
  const RULER = h(Timeline.Ruler);
  const Word = Object.assign(
    ({ word }: { word: string }) => {
      const tl = useTimeline()!;
      const place = useContext(PlaceContext);
      const now = useLatest(word);
      useLayoutEffect(() => (place === 'under' ? tl.add({ says: () => now.current }) : undefined), [tl.add, place]);
      useLayoutEffect(() => tl.resaid());
      return null;
    },
    { timelinePlace: 'moments' as const },
  );
  const tree = (word: string | null) => h(Timeline, { ...GIVEN, time: 1 }, RULER, word !== null && h(Word, { word }));
  const m = mount(tree(null));
  const value = (): string | null => m.find('.pu-timeline__ruler')!.getAttribute('aria-valuetext');
  const plain = '1.00 seconds, frame 24';
  assert.equal(value(), plain);
  for (const word of ['here', 'there', null, 'here again', null]) {
    m.render(tree(word));
    assert.equal(value(), word === null ? plain : `${plain}, ${word}`);
  }
  // Who has gone hears nothing more.
  const heard: string[] = [];
  const Ear = Object.assign(
    () => {
      const tl = useTimeline()!;
      useLayoutEffect(() => {
        const [stop, stay] = [tl.listenResaid(() => heard.push('one')), tl.listenResaid(() => heard.push('two'))];
        stop();
        tl.resaid();
        return stay;
      }, [tl]);
      return null;
    },
    { timelinePlace: 'moments' as const },
  );
  m.render(h(Timeline, { ...GIVEN, time: 1 }, h(Ear)));
  assert.ok(heard.length && !heard.includes('one'), JSON.stringify(heard));
});

/** A part that brings beats of three to a bar, the first of them at `from`, at the Timeline's tempo; `heard` is what it was given back. */
const tempoPart = (heard: (TimelineBeats | null)[] = []) =>
  Object.assign(
    (_props: { from: number }) => {
      heard.push(useTimeline()!.beats);
      return null;
    },
    { timelinePlace: 'moments' as const, timelineBeats: (props: { from: number }, bpm: number | undefined) => (bpm ? { bpm, first: props.from, perBar: 3 } : null) },
  );
const barsOf = (m: ReturnType<typeof mount>): [string, string, boolean][] => m.all('.pu-timeline__measure').map((el) => [el.textContent!, /\* ([-\d.e]+)\)/.exec(el.style.left)![1]!, el.hasAttribute('data-before')]);
const paintOf = (m: ReturnType<typeof mount>): string => m.find<HTMLElement>('.pu-timeline__ruler')!.style.backgroundImage;

test('a part brings the ruler its beats: its first beat, its bars, the numbers the music gives them; without one the tempo’s own, as ever', () => {
  const heard: (TimelineBeats | null)[] = [];
  const Tempo = tempoPart(heard);
  const tree = (props: Partial<TimelineProps>, from: number | null) => h(Timeline, { ...GIVEN, ...props }, h(Timeline.Ruler), from !== null && h(Tempo, { from }));

  // 120 a minute, three to a bar, the first beat 1 s before this timeline's 0: bars at -1, 0.5, 2 and 3.5.
  const m = mount(tree({ tempo: 120 }, -1));
  assert.ok(m.find('.pu-timeline')!.hasAttribute('data-beats'));
  const sheet = m.find<HTMLElement>('.pu-timeline__sheet')!;
  assert.equal(sheet.style.getPropertyValue('--pu-beats-step'), '0.5');
  assert.equal(sheet.style.getPropertyValue('--pu-beats-phase'), '0.5');
  assert.deepEqual(barsOf(m), [['bar 2', '0.5', true], ['bar 3', '2', true], ['bar 4', '3.5', true]]);
  // A pixel every so many, the first so far in: the frames', the beats' and the bars'.
  const ticks = (ink: string, every: number, first?: number): string =>
    `repeating-linear-gradient(to right, var(--pu-${ink}) ${first === undefined ? '0 1px, transparent 1px' : `${first}px ${first + 1}px, transparent ${first + 1}px`} ${every}px)`;
  const beat = PPS / 2;
  assert.equal(paintOf(m), [ticks('ink-off', PPS / FPS), ticks('beats-tick', beat), ticks('beats-tick-bar', 3 * beat + beat, beat)].join(', '));
  // The numbers the same, the object is the same: nothing inside draws again for it.
  const was = heard.at(-1);
  m.render(tree({ tempo: 120, length: LENGTH }, -1));
  assert.ok(heard.length > 1 && heard.at(-1) === was);
  // The first beat after nought: no bar is counted before it, and the first of them has no room before its tick.
  m.render(tree({ tempo: 120 }, 0.1));
  assert.deepEqual(barsOf(m), [['bar 1', '0.1', false], ['bar 2', '1.6', true], ['bar 3', '3.1', true]]);
  // No tempo, no beats of its own to give.
  m.render(tree({}, 0.1));
  assert.ok(!m.find('.pu-timeline')!.hasAttribute('data-beats'));
  assert.equal(sheet.style.getPropertyValue('--pu-beats-step'), '');
  assert.deepEqual(barsOf(m), []);

  // The part gone, the ruler draws the tempo as it did before there was one.
  m.render(tree({ tempo: 120 }, null));
  assert.ok(!m.find('.pu-timeline')!.hasAttribute('data-beats'));
  assert.deepEqual(barsOf(m), [['bar 1', '0', false], ['bar 2', '2', false], ['bar 3', '4', false]]);
  assert.equal(paintOf(m), [
    `repeating-linear-gradient(to right, var(--pu-ink-off) 0 1px, transparent 1px ${PPS / FPS}px)`,
    `repeating-linear-gradient(to right, var(--pu-timeline-beat) 0 1px, transparent 1px ${0.5 * PPS}px)`,
    `repeating-linear-gradient(to right, var(--pu-timeline-beat) 0 1px, transparent 1px ${2 * PPS}px)`,
  ].join(', '));
});

test('the ruler thins its beats as the scale does: no number where bars stand near, no tick where beats do; and it can be told to draw none', () => {
  const Tempo = tempoPart();
  const tree = (props: Partial<TimelineProps>, from: number | null, beats?: boolean) => h(Timeline, { ...GIVEN, rows: [], ...props }, h(Timeline.Ruler, beats === undefined ? {} : { beats }), from !== null && h(Tempo, { from }));
  const near = (n: number): number => Math.round(n * 1000) / 1000;
  /** The ruler's ticks over the frames': their colour, where the first stands and how far apart they are, in pixels. */
  const ticks = (m: ReturnType<typeof mount>): [string, number, number][] =>
    [...paintOf(m).matchAll(/var\((--[\w-]+)\) ([\d.]+)(?:px)? [\d.]+px, transparent [\d.]+px ([\d.]+)px/g)].map(([, colour, from, to]): [string, number, number] => [colour!, near(Number(from)), near(Number(to) - Number(from))]).slice(1);

  // 46 px a second. At 180 a minute a bar of four is 61 px: its ticks and no number. At 120 it is 92 px.
  const m = mount(tree({ length: 16, tempo: 180 }, null));
  assert.deepEqual(barsOf(m), []);
  assert.deepEqual(ticks(m), [['--pu-timeline-beat', 0, near(46 / 3)], ['--pu-timeline-beat', 0, near((46 * 4) / 3)]]);
  m.render(tree({ length: 16, tempo: 120 }, null));
  assert.equal(barsOf(m).length, 9);
  m.render(tree({ length: 16, tempo: 120 }, null, false));
  assert.deepEqual([barsOf(m).length, ticks(m).length, m.find('.pu-timeline__ruler')!.hasAttribute('data-beats')], [0, 0, false]);

  // 15.3 px a second. At 300 a beat is 3 px: the tempo's own are not drawn, and a part's keep the bars there is room for,
  // every fourth of them, from the music's first.
  const pps = 736 / 48;
  m.render(tree({ length: 48, tempo: 300 }, null));
  assert.deepEqual(ticks(m), []);
  m.render(tree({ length: 48, tempo: 300 }, -0.35));
  assert.deepEqual(ticks(m), [['--pu-beats-tick-bar', near(2.05 * pps), near(2.4 * pps)]]);

  // The beats' ticks begin where the music's first beat is; and a first bar well inside the lanes is the first counted.
  m.render(tree({ tempo: 120 }, 0.1));
  assert.deepEqual(ticks(m), [['--pu-beats-tick', near(0.1 * PPS), near(0.5 * PPS)], ['--pu-beats-tick-bar', near(0.1 * PPS), near(1.5 * PPS)]]);
  m.render(tree({ tempo: 120 }, 1.75));
  assert.deepEqual(barsOf(m), [['bar 1', '1.75', true], ['bar 2', '3.25', true]]);
  assert.deepEqual(ticks(m)[1], ['--pu-beats-tick-bar', near(0.25 * PPS), near(1.5 * PPS)]);
});

/** A part with a thing of its own at 1 s, 'own', beside another at 2.2 s that stays: a mouse drags it, a finger scrubs. */
const Own = Object.assign(
  ({ told }: { told: { lands: number[]; ends: string[] } }) => {
    const tl = useTimeline()!;
    const place = useContext(PlaceContext);
    const el = useRef<HTMLDivElement | null>(null);
    useLayoutEffect(() => {
      const box = el.current;
      if (!box) return;
      let pull: TimelinePull | null = null;
      let pressed: PointerEvent | null = null;
      const over = (how: string): void => {
        pull?.end();
        pull = null;
        told.ends.push(how);
      };
      const drag = createPointerDrag(() => ({
        touchAction: 'auto',
        onStart(at) {
          if (at.pointerType === 'touch' && !at.shiftKey) {
            tl.scrub(pressed!);
            return false;
          }
          pull = tl.pull('marker', new Set(['own']), box);
          return;
        },
        onMove(at) {
          const landing = pull!.land(1 + pull!.by(at), at);
          told.lands.push(landing.t);
          pull!.show(landing.t, landing, at);
        },
        onEnd: (_at, moved) => over(moved ? 'let go' : 'pressed'),
        onCancel: () => over('given up'),
      }));
      const press = (event: PointerEvent): void => {
        pressed = event;
        drag.press(event, box);
      };
      box.addEventListener('pointerdown', press);
      const off = tl.add({ targets: () => [{ kind: 'marker', t: 1, id: 'own' }, { kind: 'marker', t: 2.2, id: 'other' }], says: (t) => (t === 2.2 ? 'on the other' : null), giveUp: () => drag.cancel() });
      return () => {
        off();
        drag.dispose();
        box.removeEventListener('pointerdown', press);
      };
    }, []);
    return place === 'ruler' ? h('div', { ref: el, className: 'own' }, h('button', { type: 'button' })) : null;
  },
  { timelinePlace: 'moments' as const },
);

test('a part’s own drag lands by the Timeline’s rule, and is drawn and said as its drags are', async () => {
  const told = { lands: [] as number[], ends: [] as string[] };
  const { m, guide, told: heard } = editor(h(Own, { told }));
  const root = m.find('.pu-timeline')!;
  const tag = m.find('.pu-timeline__moment')!;
  const button = m.find('.own button')!;
  assert.ok(tag.hidden);
  await act(async () => pointer(m.find('.pu-timeline__ruler')!, 'pointermove', xAt(3), { buttons: 0 }));
  assert.ok(root.hasAttribute('data-peek'));
  await act(async () => pointer(button, 'pointerdown', xAt(1)));
  assert.equal(heard.inputs.length, 0, 'a control’s press moves no playhead');
  await move(xAt(1) + 2);
  assert.ok(!root.hasAttribute('data-drag'));
  // Held to the bar's end, with its guide and its time over the ruler.
  await move(xAt(1.5) + 5);
  assert.equal(told.lands.at(-1), 1.5);
  assert.equal(guide(), 'edge');
  assert.equal(root.getAttribute('data-drag'), 'marker');
  assert.ok(!root.hasAttribute('data-peek'), 'the peek goes as it begins');
  assert.ok(!tag.hidden);
  assert.equal(tag.textContent, '1.50 s');
  assert.equal(tag.style.left, `${xAt(1.5)}px`);
  // To the other of its kind, never to itself; what is said of the moment stands after its time.
  await move(xAt(2.2) - 4);
  assert.equal(told.lands.at(-1), 2.2);
  assert.equal(tag.textContent, '2.20 s · on the other');
  await move(xAt(2.2) - 4, { ctrlKey: true });
  assert.equal(guide(), 'none');
  // The lanes scrolled, the tag is over its moment as it is seen, and whole in the timeline at either side.
  const scroller = m.find('.pu-timeline__body')!;
  scroller.scrollLeft = 100;
  await move(xAt(1.5) + 5);
  assert.equal(tag.style.left, `${xAt(1.5) - 100}px`);
  Object.defineProperty(tag, 'offsetWidth', { configurable: true, value: 60 });
  Object.defineProperty(tag, 'offsetParent', { configurable: true, value: { clientWidth: 960 } });
  scroller.scrollLeft = 0;
  await move(xAt(LENGTH));
  assert.equal(tag.style.left, `${960 - 34}px`);
  scroller.scrollLeft = 200;
  await move(xAt(0));
  assert.equal(tag.style.left, '34px');
  scroller.scrollLeft = 0;
  await move(xAt(2.2) - 4);
  assert.equal(guide(), 'marker');
  await act(async () => pointer(dom, 'pointerup', xAt(2.2) - 4));
  assert.deepEqual(told.ends, ['let go']);
  assert.ok(tag.hidden && !root.hasAttribute('data-drag'));
  assert.equal(guide(), 'none');
  // Under a finger the time is in the loupe; a second finger gives the drag up.
  const touch = (type: string, x: number, more: { pointerId?: number; shiftKey?: boolean } = {}): Promise<void> =>
    act(async () => {
      pointer(type === 'pointerdown' ? (more.pointerId === 2 ? m.find('[data-pu-lane]')! : button) : dom, type, x, { pointerType: 'touch', ...more });
      runFrame();
    });
  // Its points are measured in the part's own box, which begins where the names end.
  const box = m.find('.own')!;
  box.getBoundingClientRect = () => ({ left: 200, top: 0, x: 200, y: 0, width: 760, height: 30, right: 960, bottom: 30, toJSON() {} }) as DOMRect;
  Object.defineProperty(box, 'offsetWidth', { configurable: true, value: 760 });
  await touch('pointerdown', xAt(1));
  await touch('pointermove', xAt(1.5), { shiftKey: true });
  assert.ok(tag.hidden);
  assert.ok(!m.find('.pu-timeline__loupe')!.hidden);
  assert.ok(parseFloat(m.find('.pu-timeline__loupe')!.style.left) >= xAt(1.5), 'the loupe is at the finger');
  assert.match(m.find('.pu-timeline__loupe')!.textContent!, /^1\.\d\d s$/);
  await touch('pointerdown', xAt(3), { pointerId: 2 });
  assert.deepEqual(told.ends, ['let go', 'given up']);
  assert.ok(m.find('.pu-timeline__loupe')!.hidden && !root.hasAttribute('data-drag'));
  await touch('pointerup', xAt(3), { pointerId: 2 });
  await touch('pointerup', xAt(1.5));
  // And its travel can be handed on: the playhead goes with the finger from where it was put down.
  await touch('pointerdown', xAt(1));
  assert.equal(heard.inputs.length, 0);
  await touch('pointermove', xAt(3) + 9);
  await touch('pointermove', xAt(3));
  assert.ok(Math.abs(heard.inputs.at(-1)! - 3) < 1e-9);
  await touch('pointerup', xAt(3));
  assert.deepEqual(heard.times, [[3, 'scrub']]);
  assert.deepEqual(told.ends, ['let go', 'given up'], 'its own drag never began');
});

/** A part with a flag of its own on the ruler, `there` while it says so. */
const Flagged = Object.assign(
  ({ there = true, heard }: { there?: boolean; heard: string[] }) => {
    const tl = useTimeline()!;
    const place = useContext(PlaceContext);
    const now = useRef(there);
    useLayoutEffect(() => {
      now.current = there;
    });
    useLayoutEffect(() => {
      if (place !== 'ruler') return;
      return tl.add({
        target: (el) => (el.closest('[data-mine]') ? { on: 'marker', marker: 'mine', t: 2 } : null),
        lines: (target) =>
          target.on === 'marker' && now.current
            ? [{ id: 'rename', label: 'Rename', onSelect: () => void heard.push('rename') }]
            : target.on === 'ruler'
              ? [{ id: 'here', label: 'Add a marker here', onSelect: () => void heard.push(`add at ${target.t}`) }]
              : [],
        title: (target) => (target.on === 'marker' ? 'Lands' : null),
        onKey: (event, is) => {
          if (!is('M') && !is('K')) return false;
          heard.push(event.key);
          return true;
        },
      });
    }, []);
    return place === 'ruler' && there ? h('button', { type: 'button', id: 'mine', 'data-mine': '', 'data-pu-tip': 'Lands\nAt 2.00 s\nLong 0.50 s' }, 'Lands') : null;
  },
  { timelinePlace: 'moments' as const },
);
const words = (): string[] => [...dom.document.querySelectorAll('[role^="menuitem"]')].map((el) => el.querySelector('.pu-menu__label')?.textContent ?? el.textContent!);

test('a part’s own thing has its menu, by the pointer, by ⇧ F10 and held; its lines stand over the ruler’s; the menu goes with the thing', async () => {
  const heard: string[] = [];
  const e = editor(h(Flagged, { heard }));
  const mine = (): HTMLElement => e.m.find('[data-mine]')!;
  rightClick(mine());
  assert.deepEqual(words(), ['Rename']);
  assert.equal(e.m.find('[role="menu"]')!.getAttribute('aria-label'), 'Lands');
  await act(async () => e.m.find('[role="menuitem"]')!.click());
  assert.deepEqual(heard, ['rename']);
  act(() => mine().focus());
  act(() => key(mine(), 'keydown', 'F10', { shiftKey: true }));
  assert.deepEqual(words(), ['Rename']);
  act(() => key(dom.document.activeElement!, 'keydown', 'Escape'));
  assert.deepEqual(words(), []);
  // On the ruler: the part's lines, a line between, then the ruler's own.
  rightClick(e.m.find('.pu-timeline__ruler')!, xAt(1.5));
  assert.equal(words()[0], 'Add a marker here');
  assert.ok(words().length > 2);
  assert.deepEqual([...e.m.find('[role="menu"]')!.querySelectorAll('[role^="menuitem"], [role="separator"]')].slice(0, 2).map((el) => el.getAttribute('role')), ['menuitem', 'separator']);
  await act(async () => e.m.find('[role="menuitem"]')!.click());
  assert.equal(heard.at(-1), 'add at 1.5');
  await act(async () => pointer(mine(), 'pointerdown', xAt(2), { pointerType: 'touch' }));
  await wait(480);
  assert.deepEqual(words(), ['Rename']);
  await act(async () => pointer(dom, 'pointerup', xAt(2), { pointerType: 'touch' }));
  e.m.unmount();

  // An application's `menu` is given all of them, the part's first, and has the last word.
  const given: string[][] = [];
  const own = editor(h(Flagged, { heard }), {
    menu: (target, lines) => {
      given.push([target.on, ...lines.map((line) => ('label' in line ? String(line.label) : '-'))]);
      return target.on === 'marker' ? [] : lines.slice(0, 1);
    },
  });
  rightClick(own.m.find('.pu-timeline__ruler')!, xAt(1.5));
  assert.deepEqual(given.at(-1)!.slice(0, 3), ['ruler', 'Add a marker here', '-']);
  assert.deepEqual(words(), ['Add a marker here']);
  act(() => key(dom.document.activeElement!, 'keydown', 'Escape'));
  rightClick(own.m.find('[data-mine]')!);
  assert.deepEqual(words(), [], 'no line, no menu');
  own.m.unmount();

  // Taken out while its menu is open: nothing is left to say of it, and the menu goes.
  const m = mount(h(Timeline, GIVEN, h(Timeline.Ruler), h(Flagged, { heard })));
  rightClick(m.find('[data-mine]')!);
  assert.deepEqual(words(), ['Rename']);
  m.render(h(Timeline, GIVEN, h(Timeline.Ruler), h(Flagged, { heard, there: false })));
  assert.deepEqual(words(), []);
});

test('a part hears the Timeline’s keys before the Timeline; its thing says its lines when it is rested on', async () => {
  const heard: string[] = [];
  const e = editor(h(Flagged, { heard }));
  const row = e.m.find('[data-pu-name="opacity"]')!;
  act(() => row.focus());
  let on = 0;
  const count = (): void => void (on += 1);
  dom.document.addEventListener('keydown', count);
  act(() => key(row, 'keydown', 'm'));
  act(() => key(row, 'keydown', 'k'));
  assert.deepEqual(heard, ['m', 'k']);
  assert.deepEqual(e.told.keys, [], 'K was the part’s: no key is made');
  assert.equal(on, 0, 'and neither goes on to the page');
  act(() => key(row, 'keydown', 'End'));
  dom.document.removeEventListener('keydown', count);
  assert.deepEqual(e.told.times, [[LENGTH, 'jump']], 'what it does not answer is the Timeline’s');

  const mine = e.m.find('[data-mine]')!;
  hover(mine);
  await wait(380);
  assert.deepEqual([...e.m.find('.pu-tooltip')!.querySelectorAll('.pu-tooltip__name, .pu-tooltip__more')].map((el) => el.textContent), ['Lands', 'At 2.00 s', 'Long 0.50 s']);
  leave(mine);
  hover(e.m.find('.pu-timeline__rows')!);
  assert.ok(e.m.find('.pu-tooltip') === null);
});

test('the peek, with its time, follows the pointer over the ruler; over a part’s own thing, which says its moment itself, there is none', async () => {
  const e = editor(h(Flagged, { heard: [] }));
  const over = (el: Element, x: number): Promise<void> => act(async () => pointer(el, 'pointermove', x, { buttons: 0 }));
  const peek = (): boolean => e.m.find('.pu-timeline')!.hasAttribute('data-peek');
  await over(e.m.find('.pu-timeline__ruler')!, xAt(1.5));
  assert.ok(peek());
  await over(e.m.find('[data-mine]')!, xAt(2));
  assert.ok(!peek());
  await over(e.m.find('.pu-timeline__ruler')!, xAt(2.5));
  assert.ok(peek());
});

test('a part hears every press before the Timeline, and what it takes is left alone; it speaks as the Timeline does', async () => {
  const heard: string[] = [];
  let tl: ReturnType<typeof useTimeline> = null;
  const Taker = Object.assign(
    () => {
      tl = useTimeline();
      const place = useContext(PlaceContext);
      useLayoutEffect(
        () =>
          place === 'ruler'
            ? tl!.add({
                press: (event) => {
                  const on = (event.target as Element).closest('[data-pu-key], [data-pu-bar], [data-pu-ruler]');
                  heard.push(`${on?.className.split(' ')[0]} ${event.button}`);
                  return event.button === 0 && event.clientX > xAt(2);
                },
                says: (t) => (t === 3 ? 'on the three' : null),
              })
            : undefined,
        [],
      );
      return null;
    },
    { timelinePlace: 'moments' as const },
  );
  const e = editor(h(Taker));
  const ruler = e.m.find('.pu-timeline__ruler')!;
  await act(async () => pointer(ruler, 'pointerdown', xAt(3)));
  assert.equal(e.m.find('.pu-timeline')!.hasAttribute('data-scrub'), false, 'taken: no scrub');
  await act(async () => pointer(dom, 'pointerup', xAt(3)));
  assert.deepEqual(e.told.times, []);
  await act(async () => pointer(ruler, 'pointerdown', xAt(1)));
  await act(async () => pointer(dom, 'pointerup', xAt(1)));
  assert.deepEqual(e.told.times, [[1, 'scrub']], 'not taken: the Timeline’s, as ever');
  await act(async () => pointer(e.m.find('[data-pu-key="a"]')!, 'pointerdown', xAt(1), { button: 2 }));
  assert.deepEqual(heard, ['pu-timeline__ruler 0', 'pu-timeline__ruler 0', 'pu-timeline__key 2']);
  tl!.say('Move marker', 1.375);
  assert.equal(said(), 'Move marker, 1.38 seconds');
  tl!.say('Move marker', 3);
  assert.equal(said(), 'Move marker, 3.00 seconds, on the three');
  e.m.unmount();

  // Two quick taps on what the part takes are the part's.
  const zooms: number[] = [];
  const z = editor(h(Taker), { defaultZoom: 4, onZoom: (to) => void zooms.push(to) });
  for (const x of [xAt(3), xAt(1)]) {
    for (let i = 0; i < 2; i += 1) {
      act(() => pointer(z.m.find('.pu-timeline__ruler')!, 'pointerdown', x, { pointerType: 'touch' }));
      act(() => pointer(dom, 'pointerup', x, { pointerType: 'touch' }));
    }
    assert.deepEqual(zooms, x === xAt(1) ? [1] : []);
    await wait(320);
  }
});

test('two quick taps on a key or a control are that thing’s, and zoom nothing; on a bare lane they fit', async () => {
  for (const [on, x, fits] of [['[data-pu-key="a"]', xAt(1), false], ['[data-mine]', xAt(2), false], ['[data-pu-lane="opacity"]', xAt(3), true]] as const) {
    const zooms: number[] = [];
    const e = editor(h(Flagged, { heard: [] }), { defaultZoom: 4, onZoom: (z) => void zooms.push(z) });
    for (let i = 0; i < 2; i += 1) {
      act(() => pointer(e.m.find(on)!, 'pointerdown', x, { pointerType: 'touch' }));
      act(() => pointer(dom, 'pointerup', x, { pointerType: 'touch' }));
    }
    assert.deepEqual(zooms, fits ? [1] : [], on);
    e.m.unmount();
  }
});
