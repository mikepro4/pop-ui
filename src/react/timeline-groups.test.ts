// The rows by moment: what a group holds and how it moves, worked out; and in a Timeline a scene of 130 layers in a
// handful of rows, unfolded, dragged and nudged as one, and given back whole.
import { dom, frame, key, pointer } from './dom.test-helper.ts';
import { cleanup, mount } from './render.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useState } from 'react';
import { applyMoves } from '../time/moves.ts';
import { Timeline, type GroupMove, type TimelineGroup, type TimelineProps, type TimelineRow } from './timeline.ts';
import { moveGathered, rowsByMoment, spanOf } from './timeline-groups.ts';
import type { Commit } from './types.ts';

afterEach(cleanup);

const bar = (id: string, from: number, to: number, more: object = {}): TimelineRow => ({ kind: 'bar', id, name: id, from, to, ...more });
const track = (id: string, times: readonly number[], more: object = {}): TimelineRow => ({ kind: 'track', id, name: id, keys: times.map((t, i) => ({ id: `${id}${i}`, t, v: i, ease: 'linear' })), ...more });
const group = (id: string, t: number, ids: readonly string[], more: object = {}): TimelineGroup => ({ id, name: id, t, ids, ...more });
const shut = (): boolean => false;
const said = (rows: readonly TimelineRow[]): string[] => rows.map((row) => `${'·'.repeat(row.depth ?? 0)}${row.id}`);

// ------------------------------------------------------------------------------------------------------ worked out

test('the groups stand by their moments, what stood under a layer comes with it, and what is in none stands after them', () => {
  const rows = [
    { kind: 'group', id: 'words', name: 'Words', open: true } as const,
    bar('one', 0, 1, { depth: 1 }),
    track('fade', [0, 0.5], { depth: 2 }),
    bar('two', 2, 3, { depth: 1 }),
    { kind: 'group', id: 'spare', name: 'Spare', open: true } as const,
    bar('left', 1, 2, { depth: 1 }),
  ];
  const { rows: stood, gathered } = rowsByMoment(rows, [group('late', 2, ['two', 'gone']), group('soon', 0, ['one', 'two'])], shut);
  // (A layer that two groups name is the earlier one's; one that is not there is nobody's; the emptied folder goes.)
  assert.deepEqual(said(stood), ['soon', '·one', '··fade', '·two', 'late', 'spare', '·left']);
  assert.deepEqual([gathered.get('soon')!.count, gathered.get('late')!.count], [2, 0]);
  assert.deepEqual([gathered.get('late')!.from, gathered.get('late')!.to], [2, 2], 'an empty one stands at its moment');
});

test('worked out again, as one of the groups unfolds or one row is another, the rows are the objects they were', () => {
  // (The last stands in a folder, as deep as it will in its group.)
  const rows = [bar('one', 0, 1), track('fade', [0, 0.5], { depth: 1 }), { kind: 'group', id: 'words', name: 'Words', open: true } as const, bar('two', 2, 3, { depth: 1 })];
  const groups = [group('soon', 0, ['one']), group('late', 2, ['two'])];
  const layers = (given: readonly TimelineRow[], open: (one: TimelineGroup) => boolean) => rowsByMoment(given, groups, open).rows.filter((row) => row.kind !== 'group');
  const was = layers(rows, shut);
  assert.deepEqual([was.map((row) => row.depth), was[2] === rows[3]], [[1, 2, 1], true]);
  assert.ok(layers(rows, () => true).every((row, i) => row === was[i]));
  const next = layers([rows[0]!, { ...rows[1]!, name: 'Fade' }, rows[2]!, rows[3]!], shut);
  assert.deepEqual(next.map((row, i) => row === was[i]), [true, false, true]);
});

test('a group moves whole: every bar and key by as much, none past the ends, and a locked layer stays with its keys', () => {
  const rows = [bar('a', 0.5, 1), track('up', [0.5, 1], { depth: 1 }), bar('b', 1, 3), bar('still', 0, 4, { locked: true }), track('held', [2], { depth: 1 })];
  const g = rowsByMoment(rows, [group('all', 0, ['a', 'b', 'still'])], shut).gathered.get('all')!;
  const on = moveGathered(g, 0.5, 24, 4);
  assert.deepEqual(on.bars.map(({ row, from, to }) => [row, from, to]), [['a', 1, 1.5], ['b', 1.5, 3.5]]);
  assert.deepEqual(on.keys.map(({ key: id, t }) => [id, t]), [['up0', 1], ['up1', 1.5]]);
  assert.equal(moveGathered(g, 9, 24, 4).by, 1, 'the last of it reaches the end');
  assert.equal(moveGathered(g, -9, 24, 4).by, -0.5);
  assert.deepEqual(spanOf(g, on), { from: 0, to: 4 }, 'the locked one still holds the ends');
  // It gives back the very moments it had, on a frame or off it.
  const odd = rowsByMoment([bar('x', 0.123, 0.777)], [group('g', 0, ['x'])], shut).gathered.get('g')!;
  assert.deepEqual(moveGathered(odd, 0, 24, 4).bars[0], { row: 'x', from: 0.123, to: 0.777, edge: 'move' });
});

test('layers that last to the scene’s end hold no group back: with their ends pinned it comes later, down to a frame of the shortest', () => {
  const rows = [bar('a', 1, 4, { pinned: 'end' }), track('up', [1, 1.5], { depth: 1 }), bar('b', 2, 4, { pinned: 'end' })];
  const of = (given: readonly TimelineRow[], ids: readonly string[]) => rowsByMoment(given, [group('all', 1, ids)], shut).gathered.get('all')!;
  const g = of(rows, ['a', 'b']);
  const on = moveGathered(g, 0.5, 24, 4);
  assert.deepEqual(on.bars.map(({ row, from, to }) => [row, from, to]), [['a', 1.5, 4], ['b', 2.5, 4]]);
  assert.deepEqual(on.keys.map((one) => one.t), [1.5, 2]);
  assert.deepEqual(spanOf(g, on), { from: 1.5, to: 4 });
  const most = moveGathered(g, 9, 24, 4);
  assert.deepEqual([most.bars[1]!.from, most.bars[1]!.to], [4 - 1 / 24, 4]);
  assert.equal(moveGathered(g, -9, 24, 4).by, -1);
  assert.deepEqual(moveGathered(g, 0, 24, 4).bars.map((one) => [one.from, one.to]), [[1, 4], [2, 4]], 'what takes it back');
  // One that is not pinned still holds them all.
  assert.equal(moveGathered(of([...rows, bar('c', 1, 4)], ['a', 'b', 'c']), 0.5, 24, 4).by, 0);
});

test('what repeats under a layer, pinned at both ends, stays with its keys and is no layer: neither the count, the span nor the way to go knows of it', () => {
  const rows = [bar('a', 1, 4, { pinned: 'end' }), bar('echo', 0, 4, { depth: 1, pinned: 'both' }), track('beat', [0, 2], { depth: 2 }), track('up', [1.5], { depth: 1 })];
  const g = rowsByMoment(rows, [group('all', 1, ['a'])], shut).gathered.get('all')!;
  assert.deepEqual([g.count, g.from, g.to, g.times], [1, 1, 4, [1.5]]);
  const on = moveGathered(g, -0.5, 24, 4);
  assert.deepEqual([on.by, on.bars.map((one) => one.row), on.keys.map((one) => one.t)], [-0.5, ['a'], [1]]);
  assert.deepEqual(spanOf(g, on), { from: 0.5, to: 4 });
});

// ------------------------------------------------------------------------------------------------- in a Timeline

const LENGTH = 4;
const PPS = (760 - 24) / LENGTH;
const xAt = (t: number): number => 200 + 12 + t * PPS;
const MANY: TimelineRow[] = Array.from({ length: 130 }, (_, i) => bar(`l${i}`, Math.floor(i / 26) * 0.5, Math.floor(i / 26) * 0.5 + 1));
const FIVE: TimelineGroup[] = Array.from({ length: 5 }, (_, i) => group(`g${i}`, i * 0.5, MANY.slice(i * 26, (i + 1) * 26).map((row) => row.id)));

/** `follows`: the application draws what the inputs say, as an editor does. */
type More = Partial<Omit<TimelineProps, 'onGroupCommit'>> & { still?: boolean };
function scene({ still = false, ...more }: More = {}, rows0: readonly TimelineRow[] = MANY, follows = true) {
  const log = { inputs: [] as GroupMove[], commits: [] as Commit<GroupMove>[], cancels: [] as GroupMove[], open: [] as [string, boolean][], rows: rows0, times: 0, set: (_: (rows: readonly TimelineRow[]) => readonly TimelineRow[]): void => {}, show: (_: More): void => {} };
  function Scene() {
    const [rows, setRows] = useState(rows0);
    const [selected, setSelected] = useState<string[]>([]);
    const [own, setOwn] = useState<More>({});
    log.rows = rows;
    log.set = (next) => act(() => setRows(next));
    log.show = (next) => act(() => setOwn(next));
    const put = (move: GroupMove): void =>
      setRows((now) => {
        const to = new Map(move.bars.map((one) => [one.row, one]));
        return applyMoves(now.map((row) => (to.has(row.id) ? { ...row, from: to.get(row.id)!.from, to: to.get(row.id)!.to } : row)) as TimelineRow[], move.keys);
      });
    return h(Timeline, {
      length: LENGTH,
      fps: 24,
      time: 0,
      onTime: () => void (log.times += 1),
      snapping: false,
      rows,
      rowsBy: 'moment',
      groups: FIVE,
      selected,
      onSelect: setSelected,
      onOpen: (id, open) => void log.open.push([id, open]),
      onGroupInput: (move) => (log.inputs.push(move), follows && put(move)),
      ...(still ? {} : { onGroupCommit: (c: Commit<GroupMove>) => (log.commits.push(c), put(c.value)) }),
      onGroupCancel: (from) => (log.cancels.push(from), follows && put(from)),
      ...more,
      ...own,
      children: [h(Timeline.Ruler, { key: 'r' }), h(Timeline.Playhead, { key: 'p' })],
    });
  }
  return { m: mount(h(Scene)), log };
}
type M = ReturnType<typeof mount>;
const groupEl = (m: M, id: string): HTMLElement => m.find<HTMLElement>(`[data-pu-group="${id}"]`)!;
const twist = (m: M, id: string): HTMLElement => m.find<HTMLElement>(`[data-pu-name="${id}"] .pu-timeline__twist`)!;
const names = (m: M): string[] => m.all<HTMLElement>('.pu-timeline__title').map((one) => one.getAttribute('aria-label')!);
const fromOf = (rows: readonly TimelineRow[], id: string): number => (rows.find((row) => row.id === id) as { from: number }).from;
async function hold(el: Element, from: number, to: number, more: { pointerType?: string } = {}): Promise<void> {
  await act(async () => pointer(el, 'pointerdown', from, more));
  for (let i = 1; i <= 4; i += 1)
    await act(async () => {
      pointer(dom, 'pointermove', from + ((to - from) * i) / 4, more);
      await Promise.resolve();
      await frame();
    });
}
const letGo = (x: number, more = {}): Promise<void> => act(async () => pointer(dom, 'pointerup', x, more));

test('130 layers stand in five rows, each saying how many it holds; one unfolds to its layers and folds again', async () => {
  const { m, log } = scene();
  assert.deepEqual(names(m), ['g0, 26 layers', 'g1, 26 layers', 'g2, 26 layers', 'g3, 26 layers', 'g4, 26 layers']);
  assert.equal(m.find('[role="treegrid"]')!.getAttribute('aria-rowcount'), '5');
  // A tick for every moment that one of its layers comes at, while it is folded.
  const ticks = (id: string): number => groupEl(m, id).querySelectorAll('.pu-timeline__member').length;
  assert.equal(ticks('g1'), 1);
  await act(async () => twist(m, 'g1').click());
  assert.equal(ticks('g1'), 0);
  assert.deepEqual(names(m).slice(0, 4), ['g0, 26 layers', 'g1, 26 layers', 'l26', 'l27']);
  assert.equal(m.find('[role="treegrid"]')!.getAttribute('aria-rowcount'), '31');
  assert.deepEqual(log.open, [['g1', true]]);
  await act(async () => twist(m, 'g1').click());
  assert.equal(m.all('.pu-timeline__title').length, 5);
  assert.deepEqual(log.open.at(-1), ['g1', false]);
});

test('a folded row says how many moments under it have keys, as its marks show it; open, or with none, it says nothing of them', async () => {
  const rows = [bar('title', 0, 2), track('fade', [0, 1], { depth: 1 }), track('size', [1, 1.5], { depth: 1 }), bar('one', 2, 3), track('turn', [2], { depth: 1 }), bar('bare', 2, 3)];
  const tells = (m: M, id: string): string | null => {
    const by = m.find(`[data-pu-name="${id}"]`)!.getAttribute('aria-describedby');
    return by && dom.document.getElementById(by)!.textContent;
  };
  const marks = (m: M, id: string): number => m.all(`[data-row="${id}"] .pu-timeline__dot`).length;
  const { m, log } = scene({ rowsBy: 'layer' }, rows);
  assert.deepEqual(['title', 'fade', 'one'].map((id) => tells(m, id)), [null, null, null]);
  log.set((now) => now.map((row) => (row.kind === 'bar' ? { ...row, open: false } : row)));
  assert.deepEqual(['title', 'one', 'bare'].map((id) => [tells(m, id), marks(m, id)]), [['3 keyframes', 3], ['1 keyframe', 1], [null, 0]]);
  cleanup();
  const by = scene({ groups: [group('g', 0, ['title', 'one'])] }, rows).m;
  assert.deepEqual([names(by)[0], tells(by, 'g'), marks(by, 'g')], ['g, 2 layers', '4 keyframes', 4]);
  await act(async () => twist(by, 'g').click());
  assert.equal(tells(by, 'g'), null);
});

test('a group’s bar pressed and let go without a pull chooses its layers alone; with ⇧ it adds them, or takes them away, and they stay so', async () => {
  const { m } = scene();
  const chosen = (): string[] => ['g0', 'g1', 'g2'].filter((id) => groupEl(m, id).getAttribute('aria-selected') === 'true');
  const tap = async (id: string, more: { shiftKey?: boolean } = {}): Promise<void> => {
    await act(async () => pointer(groupEl(m, id), 'pointerdown', xAt(1), more));
    await letGo(xAt(1), more);
  };
  await tap('g0');
  await tap('g1', { shiftKey: true });
  assert.deepEqual(chosen(), ['g0', 'g1']);
  await tap('g0');
  assert.deepEqual(chosen(), ['g0']);
  await tap('g1', { shiftKey: true });
  await tap('g0', { shiftKey: true });
  assert.deepEqual(chosen(), ['g1']);
});

test('its `open` given, a group shows its layers by it alone; the rows by layer are as they were', async () => {
  const { m, log } = scene({ groups: [{ ...FIVE[0]!, open: false }] });
  await act(async () => twist(m, 'g0').click());
  assert.deepEqual(log.open, [['g0', true]]);
  assert.equal(names(m)[1], 'l26', 'not opened by itself, and the layers of none stand under it');
  cleanup();
  const by = scene({ rowsBy: 'layer' });
  assert.equal(names(by.m)[0], 'l0');
  assert.ok(!by.m.find('[data-pu-group]'));
});

test('what a page writes into its own lists and gives in new ones is drawn from the first time on, by either order', () => {
  const first = (rowsBy: 'layer' | 'moment', write: (rows: TimelineRow[], groups: TimelineGroup[]) => unknown): string[] => {
    const rows = [bar('one', 0, 1), bar('two', 1, 3), bar('three', 2, 3)];
    const groups = [group('soon', 0, ['one', 'two'], { open: true }), group('late', 2, ['three'], { open: true })];
    const { m, log } = scene({ rowsBy, groups }, rows);
    write(rows, groups);
    log.show({ groups: [...groups] });
    log.set(() => [...rows]);
    const said = names(m);
    cleanup();
    return said;
  };
  const renamed = (rows: TimelineRow[]) => (rows[0] = { ...rows[0]!, name: 'First' });
  assert.deepEqual(first('layer', renamed), ['First', 'two', 'three']);
  assert.deepEqual(first('moment', renamed), ['soon, 2 layers', 'First', 'two', 'late, 1 layer', 'three']);
  assert.deepEqual(first('moment', (_, groups) => (groups[0] = { ...groups[0]!, name: 'Early' }))[0], 'Early, 2 layers');
  assert.deepEqual(first('moment', (_, groups) => (groups[0] = { ...groups[0]!, ids: ['one'] })), ['soon, 1 layer', 'one', 'late, 1 layer', 'three', 'two']);
});

test('a drag of a group is inputs and one commit, for all its layers; `from` puts every one of them back', async () => {
  for (const follows of [true, false]) {
    const { m, log } = scene({}, MANY, follows);
    const box = groupEl(m, 'g1');
    await hold(box, xAt(1), xAt(1.5));
    assert.ok(log.inputs.length > 1 && log.commits.length === 0);
    assert.match(box.style.left, /\* 1\)/, 'drawn where it is held');
    assert.equal(new Set(log.inputs.map((one) => one.by)).size, log.inputs.length, 'each is read from where the press found it');
    await letGo(xAt(1.5));
    assert.equal(log.commits.length, 1);
    const { value, from, label } = log.commits[0]!;
    assert.deepEqual([value.group, value.by, value.bars.length, label], ['g1', 0.5, 26, 'Move group']);
    assert.deepEqual([fromOf(log.rows, 'l26'), fromOf(log.rows, 'l0')], [1, 0]);
    assert.ok(from.bars.every((one) => one.from === 0.5 && one.to === 1.5) && from.by === 0);
    assert.equal(m.all('[data-pu-group][data-chosen]').length, 1);
    cleanup();
  }
});

test('a group whose layers all run to the end is dragged later, and one commit has every one of them there', async () => {
  const { m, log } = scene({}, MANY.map((row) => ({ ...row, to: LENGTH, pinned: 'end' }) as TimelineRow));
  await hold(groupEl(m, 'g1'), xAt(1), xAt(2));
  await letGo(xAt(2));
  assert.equal(log.commits.length, 1);
  assert.ok(log.commits[0]!.value.bars.every((one) => one.from === 1.5 && one.to === LENGTH) && log.commits[0]!.from.bars.every((one) => one.from === 0.5 && one.to === LENGTH));
});

test('Esc gives a held group up, and one brought back to where it was commits nothing', async () => {
  const { m, log } = scene();
  await hold(groupEl(m, 'g1'), xAt(1), xAt(1.5));
  await act(async () => key(dom.document.body, 'keydown', 'Escape'));
  await letGo(xAt(1.5));
  assert.deepEqual([log.commits.length, log.cancels.length, fromOf(log.rows, 'l26')], [0, 1, 0.5]);
  assert.match(groupEl(m, 'g1').style.left, /\* 0\.5\)/);
  await hold(groupEl(m, 'g1'), xAt(1), xAt(1.5));
  await act(async () => {
    pointer(dom, 'pointermove', xAt(1));
    await Promise.resolve();
    await frame();
  });
  await letGo(xAt(1));
  assert.deepEqual([log.commits.length, log.cancels.length], [0, 2]);
});

test('↵ on a group’s name takes it in hand; an arrow held moves it a frame a press, one commit as it is let go', async () => {
  const { m, log } = scene();
  const name = m.find<HTMLElement>('[data-pu-name="g1"]')!;
  await act(async () => name.focus());
  await act(async () => key(name, 'keydown', 'Enter'));
  const box = groupEl(m, 'g1');
  assert.ok(dom.document.activeElement === box);
  for (let i = 0; i < 3; i += 1) await act(async () => key(box, 'keydown', 'ArrowRight', { repeat: i > 0 }));
  assert.equal(log.commits.length, 0);
  await act(async () => key(box, 'keyup', 'ArrowRight'));
  assert.equal(log.commits.length, 1);
  assert.ok(Math.abs(log.commits[0]!.value.by - 3 / 24) < 1e-9 && log.times === 0, 'the playhead stays');
  assert.equal(log.commits[0]!.from.bars[0]!.from, 0.5);
});

test('a finger chooses a group with a tap and moves it after that; without onGroupCommit it stays, and is chosen', async () => {
  const touch = { pointerType: 'touch' };
  const { m, log } = scene();
  await hold(groupEl(m, 'g1'), xAt(1), xAt(1.5), touch);
  await letGo(xAt(1.5), touch);
  assert.equal(log.commits.length, 0, 'a drag over what is not chosen scrolls');
  await act(async () => pointer(groupEl(m, 'g1'), 'pointerdown', xAt(1), touch));
  await letGo(xAt(1), touch);
  assert.ok(groupEl(m, 'g1').hasAttribute('data-chosen'));
  await hold(groupEl(m, 'g1'), xAt(1), xAt(1.5), touch);
  await letGo(xAt(1.5), touch);
  assert.equal(log.commits.length, 1);
  cleanup();
  const still = scene({ still: true });
  await hold(groupEl(still.m, 'g1'), xAt(1), xAt(1.5));
  await letGo(xAt(1.5));
  assert.deepEqual([still.log.inputs.length, groupEl(still.m, 'g1').hasAttribute('data-chosen')], [0, true]);
});

test('what is taken away while a group is moved is in no input, commit or `from` after that; the group gone, it is a cancel', async () => {
  const LAYERS: readonly TimelineRow[] = [bar('a', 1, 2), track('fade', [1, 1.5], { depth: 1 }), bar('b', 1, 2), track('rise', [1, 1.5], { depth: 1 })];
  const those = { groups: [group('g', 1, ['a', 'b'])] };
  const less = (rows: readonly TimelineRow[]): TimelineRow[] =>
    rows.filter((row) => row.id !== 'b' && row.id !== 'rise').map((row) => (row.kind === 'track' ? { ...row, keys: row.keys.filter((one) => one.id !== 'fade0') } : row));
  const says = (move: GroupMove): unknown => [move.bars.map((one) => one.row), move.keys.map((one) => one.key)];
  for (const last of [true, false]) {
    const { m, log } = scene(those, LAYERS);
    await hold(groupEl(m, 'g'), xAt(1), xAt(1.5));
    log.set(less);
    const told = log.inputs.length;
    if (last) await hold(dom.document.body, xAt(1.5), xAt(2));
    await letGo(xAt(last ? 2 : 1.5));
    for (const move of [...log.inputs.slice(told), log.commits[0]!.value, log.commits[0]!.from]) assert.deepEqual(says(move), [['a'], ['fade1']]);
    assert.deepEqual(log.rows.map((row) => row.id), ['a', 'fade']);
    cleanup();
  }
  // By the arrows.
  const { m, log } = scene(those, LAYERS);
  await act(async () => groupEl(m, 'g').focus());
  await act(async () => key(groupEl(m, 'g'), 'keydown', 'ArrowRight'));
  log.set(less);
  await act(async () => key(groupEl(m, 'g'), 'keydown', 'ArrowRight', { repeat: true }));
  await act(async () => key(groupEl(m, 'g'), 'keyup', 'ArrowRight'));
  assert.deepEqual([says(log.commits[0]!.value), says(log.commits[0]!.from)], [[['a'], ['fade1']], [['a'], ['fade1']]]);
  cleanup();

  const gone = scene(those, LAYERS);
  await hold(groupEl(gone.m, 'g'), xAt(1), xAt(1.5));
  gone.log.show({ groups: [] });
  await letGo(xAt(1.5));
  assert.deepEqual([gone.log.commits.length, gone.log.cancels.length], [0, 1]);
});

test('Tab still comes to the rows when what had the keyboard is folded away: into its group, or into a folder', async () => {
  const stops = (m: M): (string | null)[] => m.all<HTMLElement>('.pu-timeline__rows [tabindex="0"], [role="treegrid"] [tabindex="0"]').map((one) => one.getAttribute('data-pu-name') ?? one.getAttribute('data-pu-bar'));
  const { m, log } = scene({ rowsBy: 'layer' });
  const on = m.find<HTMLElement>('[data-pu-bar="l3"]')!;
  await act(async () => pointer(on, 'pointerdown', xAt(0.5)));
  await letGo(xAt(0.5));
  assert.deepEqual([...new Set(stops(m))], ['l3']);
  log.show({ rowsBy: 'moment' });
  assert.deepEqual([...new Set(stops(m))], ['g0']);
  // Unfolded it is the layer's again; folded, the group's.
  await act(async () => twist(m, 'g0').click());
  assert.deepEqual([...new Set(stops(m))], ['l3']);
  await act(async () => twist(m, 'g0').click());
  assert.deepEqual([...new Set(stops(m))], ['g0']);
  cleanup();
  const inFolder = (open: boolean): TimelineRow[] => [bar('first', 0, 1), { kind: 'group', id: 'words', name: 'Words', open }, bar('one', 0, 1, { depth: 1 })];
  const f = scene({ rowsBy: 'layer' }, inFolder(true));
  await act(async () => f.m.find<HTMLElement>('[data-pu-name="one"]')!.focus());
  await act(async () => pointer(f.m.find('[data-pu-bar="one"]')!, 'pointerdown', xAt(0.5)));
  await letGo(xAt(0.5));
  f.log.set(() => inFolder(false));
  assert.deepEqual([...new Set(stops(f.m))], ['words']);
});
