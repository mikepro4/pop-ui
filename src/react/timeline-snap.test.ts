// The timeline's drags through the one rule of what snaps to what (snap.ts, whose table is in snap.test.ts): what a bar
// carries is never held to, and what stays is.
import { dom, frame, pointer } from './dom.test-helper.ts';
import { cleanup, mount } from './render.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useState } from 'react';
import type { BarSpan, TimelineRow } from './timeline-context.ts';
import { Timeline } from './timeline.ts';
import type { Commit } from './types.ts';

afterEach(cleanup);

const LENGTH = 4;
const FPS = 24;
const PPS = (760 - 24) / LENGTH;
const xAt = (t: number): number => 200 + 12 + t * PPS;

async function drag(el: Element, from: number, to: number, keys: { shiftKey?: boolean; ctrlKey?: boolean } = {}, steps = 4): Promise<void> {
  await act(async () => pointer(el, 'pointerdown', from));
  for (let i = 1; i <= steps; i += 1)
    await act(async () => {
      pointer(dom, 'pointermove', from + ((to - from) * i) / steps, keys);
      await frame();
    });
  await act(async () => pointer(dom, 'pointerup', to, keys));
}

test('a bar whose keys follow it holds to none of them, one whose keys stay does: whether they follow is the consumer’s', async () => {
  const rows0: TimelineRow[] = [
    { kind: 'bar', id: 'title', name: 'Title', from: 0.5, to: 1.5 },
    { kind: 'track', id: 'opacity', name: 'Opacity', depth: 1, keys: [{ id: 'a', t: 0.5, v: 0, ease: 'linear' }, { id: 'b', t: 1.25, v: 1, ease: 'linear' }] },
  ];
  for (const follow of [true, false]) {
    const commits: Commit<BarSpan>[] = [];
    const Editor = () => {
      const [rows, setRows] = useState<readonly TimelineRow[]>(rows0);
      const put = (bar: BarSpan): void =>
        setRows((now) => {
          const was = now.find((r) => r.id === bar.row);
          const by = was?.kind === 'bar' ? bar.from - was.from : 0;
          return now.map((r) => (r.kind === 'bar' ? { ...r, from: bar.from, to: bar.to } : r.kind === 'track' && follow ? { ...r, keys: r.keys.map((k) => ({ ...k, t: k.t + by })) } : r));
        });
      return h(Timeline, { length: LENGTH, fps: FPS, time: 0, onTime: () => undefined, rows, onBarInput: put, onBarCancel: put, onBarCommit: (c) => { commits.push(c); put(c.value); } });
    };
    const m = mount(h(Editor));
    // The bar's start let go 5 px past where its own second key stood at the press.
    await drag(m.find('[data-pu-bar="title"]')!, xAt(0.75), xAt(1.5) + 5);
    assert.equal(commits.length, 1);
    assert.equal(commits[0]!.value.from, follow ? 31 / FPS : 1.25, follow ? 'its keys follow: free, on its frame' : 'its keys stay: held');
    m.unmount();
  }
});

test('what is dragged holds neither to where it stood nor to what goes with it: five pixels on are a frame', async () => {
  // A frame is 7.7 px wide here, so where it stood is nearer than the frame it is brought to.
  const rows: TimelineRow[] = [
    { kind: 'bar', id: 'title', name: 'Title', from: 0.5, to: 1.5 },
    { kind: 'track', id: 'opacity', name: 'Opacity', depth: 1, keys: [{ id: 'a', t: 2, v: 0, ease: 'linear' }, { id: 'b', t: 2.5, v: 1, ease: 'linear' }] },
  ];
  const frames: number[][] = [];
  const m = mount(
    h(Timeline, {
      length: LENGTH,
      fps: FPS,
      time: 0,
      onTime: () => undefined,
      rows,
      selected: ['a', 'b'],
      onKeysCommit: (c) => void frames.push(c.value.map((k) => k.t * FPS)),
      onBarCommit: (c) => void frames.push([c.value.from * FPS, c.value.to * FPS]),
    }),
  );
  const last = (): number[] => frames.at(-1)!.map((f) => Math.round(f * 1000) / 1000);
  await drag(m.find('[data-pu-key="a"]')!, xAt(2), xAt(2) + 5);
  assert.deepEqual(last(), [49, 61]);
  // The first of the two brought near where the second stood, which has gone on with it.
  await drag(m.find('[data-pu-key="a"]')!, xAt(2), xAt(2.5) + 5);
  assert.deepEqual(last(), [61, 73]);
  await drag(m.find('[data-pu-bar="title"]')!, xAt(1), xAt(1) + 5);
  assert.deepEqual(last(), [13, 37], 'the bar whole');
  await drag(m.find('[data-pu-bar="title"] [data-edge="end"]')!, xAt(1.5), xAt(1.5) + 5);
  assert.deepEqual(last(), [12, 37], 'its end');
  // And its end to its own start: that is a limit (it is never under a frame), not a hold.
  await drag(m.find('[data-pu-bar="title"] [data-edge="end"]')!, xAt(1.5), xAt(0.5) + 5);
  assert.deepEqual(last(), [12, 13]);
  assert.equal(frames.length, 5);
});

test('a bar held down while the film plays on holds to the playhead where its drag finds it, not where the press did', async () => {
  const commits: Commit<BarSpan>[] = [];
  let play: (t: number) => void = () => undefined;
  const Editor = () => {
    const [time, setTime] = useState(0);
    play = setTime;
    return h(Timeline, { length: LENGTH, fps: FPS, time, onTime: setTime, rows: [{ kind: 'bar', id: 'title', name: 'Title', from: 0.5, to: 1.5 }], onBarCommit: (c) => void commits.push(c) });
  };
  const m = mount(h(Editor));
  await act(async () => pointer(m.find('[data-pu-bar="title"]')!, 'pointerdown', xAt(1)));
  await act(async () => play(2));
  for (const x of [xAt(1) + 20, xAt(2.5) + 5])
    await act(async () => {
      pointer(dom, 'pointermove', x);
      await frame();
    });
  await act(async () => pointer(dom, 'pointerup', xAt(2.5) + 5));
  assert.deepEqual(commits.map((c) => c.value.from), [2]);
});
