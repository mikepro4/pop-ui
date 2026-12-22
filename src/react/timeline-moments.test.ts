// What stands on the timeline's moments, apart from any part that does: where the Timeline draws a part that says so of
// itself, on a server too, and that one keeps its state while another comes and goes.
import './dom.test-helper.ts';
import { cleanup, mount } from './render.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useContext, useState } from 'react';
import { PlaceContext, type TimelineRow } from './timeline-context.ts';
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
