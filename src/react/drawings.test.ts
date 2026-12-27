// What is drawn again, counted (never timed). At a play, a pause, a step and a press a timeline draws the rows in which
// something of their own changed, also for a page that makes everything it gives anew; of a docked panel and its rail,
// what is hidden is drawn after what is seen; and a panel asks for no layout as it is drawn.
import { dom, frame, key, pointer } from './dom.test-helper.ts';
import { drawnBy } from './drawings.test-helper.ts';
import { cleanup, mount } from './render.test-helper.ts';
import { fakeResize } from './frame.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useState, type JSX, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { GroupIcon, TextIcon } from '../icons/icons.ts';
import { createClock } from '../time/clock.ts';
import { Beats } from './beats.ts';
import { Layers, type LayerNode, type LayersProps } from './layer-tree.ts';
import { Markers } from './markers.ts';
import { Minimap } from './minimap.ts';
import { Panel, type PanelProps } from './panel.ts';
import { PanelGroup } from './panel-group.ts';
import { Timeline, type TimelineGroup, type TimelineRow } from './timeline.ts';

afterEach(cleanup);

// ------------------------------------------------------------------------------------------------- the timeline

/** Four bars, each with two tracks of three keys, every track a frame of 24 later than the one before: 12 rows, 24 keys. */
const ROWS: readonly TimelineRow[] = [0, 1, 2, 3].flatMap((i): TimelineRow[] => [
  { kind: 'bar', id: `bar${i}`, name: `Layer ${i}`, hue: 1, from: i / 2, to: i / 2 + 2, open: true },
  ...[0, 1].map((j): TimelineRow => ({ kind: 'track', id: `track${i}${j}`, name: j ? 'Size' : 'Opacity', depth: 1, keys: [0, 1, 2].map((k) => ({ id: `key${i}${j}${k}`, t: k + (i * 2 + j) / 24, v: k, ease: 'out' })) })),
]);
const MARKERS = [{ id: 'one', t: 1, name: 'Lands' }, { id: 'two', t: 3, name: 'Ends' }];
const TEMPO = { bpm: 120, first: 0, perBar: 4 };
const nothing = (): void => undefined;
/** The same four layers by moment: two come at 0 s, one at 1 s, one at 1.5 s. */
const GROUPS: readonly TimelineGroup[] = [
  { id: 'opening', name: 'Opening', t: 0, ids: ['bar0', 'bar1'], open: true },
  { id: 'middle', name: 'Middle', t: 1, ids: ['bar2'], open: true },
  { id: 'end', name: 'End', t: 1.5, ids: ['bar3'], open: true },
];

/** A page with a timeline that stands at 0.5 s. `anew`: it keeps nothing from one drawing to the next, as many do not. */
function film(anew: boolean, byMoment = false) {
  const app: { play(on: boolean): void; rows(to: (rows: readonly TimelineRow[]) => readonly TimelineRow[]): void } = { play: nothing, rows: nothing };
  function Page(): JSX.Element {
    const [time, setTime] = useState(0.5);
    const [playing, setPlaying] = useState(false);
    const [rows, setRows] = useState(ROWS);
    const [selected, setSelected] = useState<readonly string[]>([]);
    app.rows = setRows;
    // (Between two keys of every row, where it is paused.)
    app.play = (on) => (setPlaying(on), setTime(on ? time : 1.6));
    const make = () => ({ head: {}, clock: createClock({ length: 4, fps: 24, loop: false }), onTime: (t: number) => setTime(t), onSelect: (ids: readonly string[]) => setSelected(ids), onKeysCommit: nothing });
    const [kept] = useState(make);
    const given = anew ? { ...make(), clock: kept.clock } : kept;
    const copy = (row: TimelineRow): TimelineRow => (row.kind === 'track' ? { ...row, keys: row.keys.map((k) => ({ ...k })) } : { ...row });
    const parts: ReactNode[] = [
      h(Timeline.Ruler, { key: 'r' }),
      h(Timeline.Playhead, { key: 'p' }),
      h(Markers, { key: 'm', markers: MARKERS, onMarkersCommit: nothing }),
      h(Beats, { key: 'b', tempo: TEMPO }),
      h(Minimap, { key: 'i', show: 'always' }),
      h(Timeline.Transport, { key: 't', playing, onPlay: app.play }),
    ];
    const groups = anew ? GROUPS.map((group) => ({ ...group, ids: [...group.ids] })) : GROUPS;
    return h(Timeline, { length: 4, fps: 24, time, rows: anew ? rows.map(copy) : rows, ...(byMoment ? { rowsBy: 'moment' as const, groups } : {}), selected, ...given }, parts);
  }
  const m = mount(h(Page));
  return {
    m,
    app,
    /** A key of the ruler: an arrow is a frame. */
    go: (name: string) => act(async () => key(m.find('.pu-timeline__ruler')!, 'keydown', name)),
    async press(id: string, x: number) {
      await act(async () => pointer(m.find(`[data-pu-key="${id}"]`)!, 'pointerdown', x));
      await act(async () => pointer(dom, 'pointerup', x));
    },
    keyed: () => m.all('.pu-timeline__name[data-keyed="here"]').map((el) => el.getAttribute('data-pu-name')).join(' '),
    chosen: () => m.all('[data-pu-key][data-chosen]').map((el) => el.getAttribute('data-pu-key')).join(' '),
  };
}

for (const [anew, byMoment] of [[false, false], [true, false], [false, true], [true, true]] as const) {
  const how = `${byMoment ? ', with the rows by moment' : ''}${anew ? ', on a page that makes all it gives anew' : ''}`;

  test(`a play and a pause draw no row, and of the head Play alone${how}`, async () => {
    const { m, app } = film(anew, byMoment);
    for (const on of [true, false]) {
      const { all } = await drawnBy(() => act(async () => app.play(on)));
      assert.equal(m.find('.pu-transport__play')!.getAttribute('data-play'), on ? 'playing' : 'ready');
      assert.deepEqual([all.RowView, all.KeyPart, all.IconButton, all.Play], [undefined, undefined, undefined, 1], JSON.stringify(all));
    }
  });

  test(`a step draws the diamond of the row whose key it comes to, and of the one whose key it leaves${how}`, async () => {
    const { keyed, go } = film(anew, byMoment);
    const between = await drawnBy(() => go('ArrowRight'));
    assert.deepEqual([keyed(), between.all.RowView], ['', undefined], JSON.stringify(between.all));
    assert.deepEqual([between.all.Ruler, between.all.Clock], [1, 1], 'they say the moment');
    await go('Home');
    assert.equal(keyed(), 'track00');
    const { all } = await drawnBy(() => go('ArrowRight'));
    assert.deepEqual([keyed(), all.RowView, all.Keyframe, all.TrackPart, all.KeyPart], ['track01', 2, 2, undefined, undefined], JSON.stringify(all));
  });

  test(`a press on a key draws its row, and the one a key was chosen in before${how}`, async () => {
    const { chosen, press } = film(anew, byMoment);
    await press('key001', 400);
    const { all, commits } = await drawnBy(() => press('key211', 500));
    assert.equal(chosen(), 'key211');
    for (const commit of commits) assert.ok((commit.RowView ?? 0) <= 2, JSON.stringify(commit));
    assert.ok(all.KeyPart! <= 12, `the keys of two rows, not of eight: ${all.KeyPart}`);
  });

  test(`a row that is given something else is drawn ${byMoment ? 'with the one of its group' : 'alone'}${how}`, async () => {
    const { m, app } = film(anew, byMoment);
    const { all } = await drawnBy(() => act(async () => app.rows((rows) => rows.map((row) => (row.id === 'track10' ? { ...row, name: 'Scale' } : row)))));
    assert.equal(m.find('[data-pu-name="track10"]')!.textContent!.includes('Scale'), true);
    assert.deepEqual([all.RowView, all.GatheredBar], byMoment ? [2, 1] : [1, undefined], JSON.stringify(all));
  });
}

test('a row that a step did not draw answers from where the playhead is now: its diamond’s menu, and what its lines do', async () => {
  const { m, go } = film(false);
  const lines = async (): Promise<Record<string, HTMLElement>> => {
    const diamond = m.find('[data-pu-name="track30"] .pu-keyframe')!;
    await act(async () => void diamond.dispatchEvent(new dom.MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: 20, clientY: 20 })));
    return Object.fromEntries(m.all('[role="menu"] [role^="menuitem"]').map((line) => [(/before|after/.exec(line.textContent!) ?? ['other'])[0], line]));
  };
  const off = (line: HTMLElement | undefined): boolean => line!.getAttribute('aria-disabled') === 'true';
  // Its keys stand at 0.25, 1.25 and 2.25.
  const { all } = await drawnBy(() => go('Home'));
  assert.equal(all.RowView, 1, 'the first track’s row alone, whose key is there');
  const start = await lines();
  assert.deepEqual([off(start.before), off(start.after)], [true, false]);
  await act(async () => key(m.find('[role="menu"]')!, 'keydown', 'Escape'));
  await go('End');
  const end = await lines();
  assert.deepEqual([off(end.before), off(end.after)], [false, true]);
  await act(async () => end.before!.click());
  assert.equal(m.find('.pu-timeline__ruler')!.getAttribute('aria-valuenow'), '2.25');
});

// ---------------------------------------------------------------------------------------------------- the layers

const KINDS = { text: { name: 'Text', icon: TextIcon, hue: 3 }, group: { name: 'Group', icon: GroupIcon, hue: 'group' } } as const;
const LAYERS: readonly LayerNode[] = [
  { id: 'group', kind: 'group', name: 'Title', children: [{ id: 'a', kind: 'text', name: 'Headline' }, { id: 'b', kind: 'text', name: 'Subhead' }] },
  ...['c', 'd', 'e', 'f'].map((id): LayerNode => ({ id, kind: 'text', name: `Line ${id}` })),
];

for (const anew of [false, true]) {
  test(`a press on a layer draws the rows whose look it changes${anew ? ', on a page that makes all it gives anew' : ''}`, async () => {
    const hidden: string[][] = [];
    function Page(): JSX.Element {
      const [selected, setSelected] = useState<readonly string[]>(['c']);
      const copy = (nodes: readonly LayerNode[]): LayerNode[] => nodes.map((node) => ({ ...node, ...(node.children && { children: copy(node.children) }) }));
      const [kept] = useState(() => ({ onHide: ((c) => void hidden.push(c.value.map((flag) => flag.id))) as NonNullable<LayersProps['onHide']> }));
      return h(Layers, { nodes: anew ? copy(LAYERS) : LAYERS, kinds: anew ? { text: { ...KINDS.text }, group: { ...KINDS.group } } : KINDS, selected, onSelect: (ids) => setSelected(ids), onHide: anew ? (c) => kept.onHide(c) : kept.onHide });
    }
    const m = mount(h(Page));
    const row = (id: string): HTMLElement => m.find(`.pu-layerrow[data-id="${id}"]`)!;
    const press = (id: string, more = {}): Promise<void> => act(async () => (row(id).focus(), void row(id).dispatchEvent(new dom.MouseEvent('click', { bubbles: true, cancelable: true, ...more }))));
    await press('d');
    const { all } = await drawnBy(() => press('e'));
    assert.deepEqual([row('d'), row('e')].map((el) => el.getAttribute('aria-selected')), ['false', 'true']);
    assert.equal(all.LayerRow, 2, JSON.stringify(all));
    // One more is chosen with it: the menu of the one that was not drawn as chosen again is of both.
    await press('b', { metaKey: true });
    await act(async () => void row('e').dispatchEvent(new dom.MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: 20, clientY: 20 })));
    await act(async () => m.find('[role="menu"] [role^="menuitem"]')!.click());
    assert.deepEqual(hidden, [['b', 'e']]);
  });
}

// -------------------------------------------------------------------------------------- a docked panel and its rail

function Tiles({ n }: { n: number }): JSX.Element {
  return h('i', { id: 'tiles' }, n);
}
function Rows({ n, dialog, typed }: { n: number; dialog: boolean; typed: { value: string; onChange(event: { target: HTMLInputElement }): void } }): JSX.Element {
  return h('b', { id: 'rows' }, n, dialog ? createPortal(h('input', { id: 'typed', ...typed }), dom.document.body) : null);
}
/** A component of the page's own that draws the panel: the group knows of it once it has registered. */
const Own = (props: PanelProps): JSX.Element => h(Panel, props);

function docked(wrapped: boolean) {
  const app: { act(): void; fold(to: boolean): void; dialog(): void } = { act: nothing, fold: nothing, dialog: nothing };
  function Shell(): JSX.Element {
    const [n, setN] = useState(0);
    const [folded, setFolded] = useState(false);
    const [dialog, setDialog] = useState(false);
    const [value, setValue] = useState('');
    app.act = () => setN((now) => now + 1);
    app.fold = setFolded;
    app.dialog = () => setDialog(true);
    return h(PanelGroup, {
      autoFold: false,
      children: [
        h(wrapped ? Own : Panel, {
          key: 'p',
          id: 'layers',
          title: 'Layers',
          dock: { side: 'start', min: 200, max: 400, rest: 280, folded, rail: h(Tiles, { n }) },
          children: h(Rows, { n, dialog, typed: { value, onChange: (event) => setValue(event.target.value) } }),
        }),
        h(PanelGroup.Fill, { key: 'f', children: 'the picture' }),
      ],
    });
  }
  const m = mount(h(Shell));
  return { m, app, both: () => ['#rows', '#tiles'].map((part) => m.find(part)!.textContent) };
}

for (const wrapped of [false, true]) {
  const how = wrapped ? ', where a component of the page’s own draws the panel' : '';
  test(`of a panel and its rail the hidden one is drawn after the act, and in the drawing that shows it${how}`, async () => {
    const { app, both } = docked(wrapped);
    const open = await drawnBy(() => act(async () => app.act()));
    assert.deepEqual([open.commits[0]!.Rows, open.commits[0]!.Tiles], [1, undefined], JSON.stringify(open.commits));
    assert.deepEqual([open.all.Rows, open.all.Tiles], [1, 1], 'and once, by itself');
    assert.deepEqual(both(), ['1', '1'], 'it is not held still');
    // Folded and changed by one act: what comes into view is the newest at once.
    const fold = await drawnBy(() => act(async () => (app.act(), app.fold(true))));
    assert.ok(fold.commits.findIndex((commit) => commit.Tiles) <= (wrapped ? 1 : 0), JSON.stringify(fold.commits));
    assert.deepEqual(both(), ['2', '2']);
    const away = await drawnBy(() => act(async () => app.act()));
    const at = (part: string): number => away.commits.findIndex((commit) => commit[part]);
    assert.ok(at('Tiles') >= 0 && at('Tiles') < at('Rows'), `the rail first: ${JSON.stringify(away.commits)}`);
    assert.deepEqual([away.all.Tiles, away.all.Rows, both().join(' ')], [1, 1, '3 3']);
  });
}

test('a field that a folded panel has put out on the page is drawn with each letter, so none is lost', async () => {
  const { m, app } = docked(false);
  await act(async () => app.fold(true));
  await act(async () => app.dialog());
  const field = m.find<HTMLInputElement>('#typed')!;
  await act(async () => field.focus());
  const { commits } = await drawnBy(() => act(async () => app.act()));
  assert.equal(commits[0]!.Rows, 1, JSON.stringify(commits));
  await act(async () => field.blur());
  const after = await drawnBy(() => act(async () => app.act()));
  assert.equal(after.commits[0]!.Rows, undefined, JSON.stringify(after.commits));
});

// --------------------------------------------------------------------------------------------- what a panel reads

test('a panel asks for no layout as it is drawn: whether its body scrolls is read as its size changes, or as it holds something else', async () => {
  const sizes = fakeResize();
  try {
    let set: (n: number) => void = nothing;
    function Page(): JSX.Element {
      const [n, setN] = useState(0);
      set = setN;
      return h(Panel, { id: 'one', title: `Panel ${n}`, children: h('p', { id: 'held' }, n > 1 ? 'many lines' : 'a line') });
    }
    const m = mount(h(Page));
    const body = m.find('.pu-panel__body')!;
    let reads = 0;
    let tall = 50;
    Object.defineProperty(body, 'clientHeight', { configurable: true, value: 100 });
    Object.defineProperty(body, 'scrollHeight', { configurable: true, get: () => ((reads += 1), tall) });
    await act(async () => set(1));
    assert.deepEqual([reads, m.find('#one .pu-panel__title')!.textContent, body.getAttribute('tabindex')], [0, 'Panel 1', null]);
    await frame();
    assert.equal(reads, 0);
    tall = 300;
    sizes.fire(m.find('#held')!);
    assert.equal(body.getAttribute('tabindex'), '0', 'the arrows scroll it');
    // Something comes into it that nobody has drawn the panel for.
    const more = dom.document.createElement('p');
    await act(async () => {
      body.append(more);
      await frame();
      await frame();
    });
    tall = 100;
    sizes.fire(more);
    assert.equal(body.getAttribute('tabindex'), null);
    more.remove();
    m.unmount();
    assert.equal(sizes.watching(), 0);
  } finally {
    sizes.undo();
  }
});
