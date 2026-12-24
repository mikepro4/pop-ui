// Undo after every gesture of the timeline, for every kind of consumer: one that applies inputs as they come (a store
// that echoes them), one that applies commits only, and one that applies neither. After the gesture a page's own
// history (useHistory) undoes it in one step exactly to where it began and redoes it exactly to where it ended; for
// the consumer that applies nothing, the commit's value and from do the same over the rows it began from.
import { dom, frame, key, pointer } from './dom.test-helper.ts';
import { cleanup, mount } from './render.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useState, type ReactNode } from 'react';
import { applyMoves } from '../time/moves.ts';
import type { KeyMove } from '../time/types.ts';
import { Timeline, type TimelineProps, type TimelineRow } from './timeline.ts';
import { useHistory } from './use-history.ts';
import type { BarSpan, TrackRow } from './timeline-context.ts';
import type { Commit } from './types.ts';

afterEach(cleanup);

const LENGTH = 4;
const FPS = 24;
const PPS = (760 - 24) / LENGTH;
const xAt = (t: number): number => 200 + 12 + t * PPS;

const ROWS: TimelineRow[] = [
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
  { kind: 'track', id: 'size', name: 'Size', depth: 1, keys: [{ id: 'd', t: 1.5, v: 10, ease: 'in' }, { id: 'e', t: 3, v: 20, ease: 'linear' }] },
];

type Kind = 'echo' | 'commits' | 'neither';
type Out = { rows: readonly TimelineRow[]; steps: number; commits: Commit<readonly KeyMove[]>[]; bars: Commit<BarSpan>[]; history: ReturnType<typeof useHistory> | null; setRows(r: readonly TimelineRow[]): void };

const setBar = (rows: readonly TimelineRow[], span: BarSpan): TimelineRow[] => rows.map((r) => (r.id === span.row && r.kind === 'bar' ? { ...r, from: span.from, to: span.to } : r));

/** A page holding the rows, a history, and a consumer of the given kind. */
function page(kind: Kind, children?: ReactNode, extra: Partial<TimelineProps> = {}) {
  const out: Out = { rows: ROWS, steps: 0, commits: [], bars: [], history: null, setRows: () => undefined };
  function Page() {
    const [rows, setRows] = useState<readonly TimelineRow[]>(ROWS);
    const [selected, setSelected] = useState<string[]>([]);
    const [time, setTime] = useState(0);
    const history = useHistory();
    Object.assign(out, { rows, steps: history.steps.length, history, setRows });
    const keys = (moves: readonly KeyMove[]) => setRows((now) => applyMoves(now, moves));
    const bar = (span: BarSpan) => setRows((now) => setBar(now, span));
    const echo = kind === 'echo';
    const applies = kind !== 'neither';
    return h(
      Timeline,
      {
        length: LENGTH,
        fps: FPS,
        time,
        onTime: setTime,
        rows,
        selected,
        onSelect: setSelected,
        onKeysInput: (moves) => echo && keys(moves),
        onKeysCancel: (from) => echo && keys(from),
        onKeysCommit: (c) => {
          out.commits.push(c);
          if (!applies) return;
          keys(c.value);
          history.record(c, keys);
        },
        onBarInput: (span) => echo && bar(span),
        onBarCancel: (from) => echo && bar(from),
        onBarCommit: (c) => {
          out.bars.push(c);
          if (!applies) return;
          bar(c.value);
          history.record(c, bar);
        },
        newId: (() => {
          let n = 0;
          return () => `new${(n += 1)}`;
        })(),
        ...extra,
      },
      children ?? [h(Timeline.Ruler, { key: 'r' }), h(Timeline.Playhead, { key: 'p' })],
    );
  }
  const m = mount(h(Page));
  return { m, out };
}

type M = ReturnType<typeof mount>;
const keyEl = (m: M, id: string): HTMLElement => m.all<HTMLElement>('[data-pu-key]').find((el) => el.getAttribute('data-pu-key') === id || (el.getAttribute('data-pu-run') ?? '').split(' ').includes(id))!;
const barEl = (m: M, id: string): HTMLElement => m.find<HTMLElement>(`[data-pu-bar="${id}"]`)!;

/** The rows said shortly: every key of every track, every bar's span. */
const said = (rows: readonly TimelineRow[]): string =>
  JSON.stringify(rows.map((r) => (r.kind === 'track' ? [r.id, [...r.keys].sort((a, b) => a.t - b.t || (a.id < b.id ? -1 : 1)).map((k) => [k.id, Math.round(k.t * 1e6) / 1e6, k.v, k.ease])] : r.kind === 'bar' ? [r.id, r.from, r.to] : r.id)));

async function click(el: Element, x: number, keys: { shiftKey?: boolean; altKey?: boolean } = {}): Promise<void> {
  await act(async () => pointer(el, 'pointerdown', x, keys));
  await act(async () => pointer(dom, 'pointerup', x, keys));
}

async function drag(el: Element, from: number, to: number, keys: { altKey?: boolean; y?: number; y1?: number } = {}, steps = 6): Promise<void> {
  const { y = 10, y1 = y, ...mods } = keys;
  await act(async () => pointer(el, 'pointerdown', from, { ...mods, y }));
  for (let i = 1; i <= steps; i += 1) {
    await act(async () => {
      pointer(dom, 'pointermove', from + ((to - from) * i) / steps, { ...mods, y: y + ((y1 - y) * i) / steps });
      await Promise.resolve();
      await frame();
    });
  }
  await act(async () => pointer(dom, 'pointerup', to, { ...mods, y: y1 }));
}

const meta = () => (dom.navigator.platform.toLowerCase().includes('mac') ? { metaKey: true } : { ctrlKey: true });

/** Types a step into the popover's field n times (↑ or ↓, a held key's repeats), then ↵. */
async function stepField(field: HTMLInputElement, keyName: 'ArrowUp' | 'ArrowDown', n: number): Promise<void> {
  await act(async () => field.focus());
  for (let i = 0; i < n; i += 1) await act(async () => key(field, 'keydown', keyName, { repeat: i > 0 }));
  await act(async () => key(field, 'keydown', 'Enter'));
}

/** Every gesture of the timeline and its parts that changes keys or bars, as a person makes it. */
const GESTURES: [string, (m: M) => Promise<void>, ReactNode?][] = [
  ['a key drag', async (m) => drag(keyEl(m, 'b'), xAt(1), xAt(1.5))],
  ['a key drag across a neighbour (its moment passed on the way)', async (m) => drag(keyEl(m, 'b'), xAt(1), xAt(2.5))],
  ['a key drag landing on a neighbour, which it replaces', async (m) => drag(keyEl(m, 'b'), xAt(1), xAt(2) + 2)],
  ['a marquee, then a drag of what it chose', async (m) => {
    const lane = m.find('[data-pu-lane="opacity"]')!;
    await drag(lane, xAt(0.3), xAt(1.2), { y: 30, y1: 38 }, 2);
    await drag(keyEl(m, 'b'), xAt(1), xAt(1.4));
  }],
  ['a stretch (⌥) of three keys', async (m) => {
    await click(keyEl(m, 'a'), xAt(0.5));
    await click(keyEl(m, 'b'), xAt(1), { shiftKey: true });
    await click(keyEl(m, 'c'), xAt(2), { shiftKey: true });
    await drag(keyEl(m, 'c'), xAt(2), xAt(3), { altKey: true });
  }],
  ['a bar dragged by its body', async (m) => drag(barEl(m, 'title'), xAt(1.5), xAt(2))],
  ['a bar’s start trimmed', async (m) => drag(barEl(m, 'title').querySelector('[data-edge="start"]')!, xAt(0.5), xAt(0.9))],
  ['a held arrow on two keys', async (m) => {
    await click(keyEl(m, 'a'), xAt(0.5));
    await click(keyEl(m, 'd'), xAt(1.5), { shiftKey: true });
    await act(async () => key(keyEl(m, 'd'), 'keydown', 'ArrowRight'));
    for (let i = 0; i < 3; i += 1) await act(async () => key(keyEl(m, 'd'), 'keydown', 'ArrowRight', { repeat: true }));
    await act(async () => key(keyEl(m, 'd'), 'keyup', 'ArrowRight'));
  }],
  ['a held arrow on a bar', async (m) => {
    await click(barEl(m, 'title'), xAt(1.5));
    await act(async () => key(barEl(m, 'title'), 'keydown', 'ArrowRight'));
    for (let i = 0; i < 3; i += 1) await act(async () => key(barEl(m, 'title'), 'keydown', 'ArrowRight', { repeat: true }));
    await act(async () => key(barEl(m, 'title'), 'keyup', 'ArrowRight'));
  }],
  ['the popover’s Value stepped', async (m) => {
    await click(keyEl(m, 'b'), xAt(1));
    await act(async () => key(keyEl(m, 'b'), 'keydown', 'Enter'));
    await stepField(dom.document.querySelectorAll<HTMLInputElement>('[role="dialog"] input')[0]!, 'ArrowUp', 3);
  }],
  ['the popover’s Time stepped', async (m) => {
    await click(keyEl(m, 'b'), xAt(1));
    await act(async () => key(keyEl(m, 'b'), 'keydown', 'Enter'));
    await stepField(dom.document.querySelectorAll<HTMLInputElement>('[role="dialog"] input')[1]!, 'ArrowUp', 2);
  }],
  ['the popover’s Time scrubbed by its name', async (m) => {
    await click(keyEl(m, 'b'), xAt(1));
    await act(async () => key(keyEl(m, 'b'), 'keydown', 'Enter'));
    const name = dom.document.querySelectorAll<HTMLElement>('[role="dialog"] .pu-value-row__name')[1]!;
    await drag(name, 20, 60);
  }],
  ['an easing rested on in the popover, then pressed', async (m) => {
    await click(keyEl(m, 'b'), xAt(1));
    await act(async () => key(keyEl(m, 'b'), 'keydown', 'Enter'));
    const picks = dom.document.querySelectorAll<HTMLButtonElement>('[role="dialog"] .pu-keypopover__pick');
    // React hears a pointer entering by pointerover and pointerout, as a browser sends them.
    const enter = (el: Element, from: Element | null) => el.dispatchEvent(new dom.PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse', relatedTarget: from }));
    const leave = (el: Element, to: Element | null) => el.dispatchEvent(new dom.PointerEvent('pointerout', { bubbles: true, pointerType: 'mouse', relatedTarget: to }));
    await act(async () => enter(picks[3]!, null));
    await act(async () => {
      leave(picks[3]!, picks[2]!);
      enter(picks[2]!, picks[3]!);
    });
    await act(async () => picks[2]!.click());
  }],
  ['a paste', async (m) => {
    await click(keyEl(m, 'a'), xAt(0.5));
    await click(keyEl(m, 'd'), xAt(1.5), { shiftKey: true });
    await act(async () => key(keyEl(m, 'd'), 'keydown', 'c', meta()));
    for (let i = 0; i < 2; i += 1) await act(async () => key(m.find('[data-pu-name="opacity"]')!, 'keydown', 'PageDown'));
    await act(async () => key(keyEl(m, 'd'), 'keydown', 'v', meta()));
  }],
  ['a duplicate', async (m) => {
    await click(keyEl(m, 'b'), xAt(1));
    await act(async () => key(keyEl(m, 'b'), 'keydown', 'd', meta()));
  }],
  ['a delete', async (m) => {
    await click(keyEl(m, 'a'), xAt(0.5));
    await click(keyEl(m, 'e'), xAt(3), { shiftKey: true });
    await act(async () => key(keyEl(m, 'e'), 'keydown', 'Backspace'));
  }],
];

const closeDialogs = async (): Promise<void> => {
  for (let i = 0; i < 3 && dom.document.querySelector('[role="dialog"]'); i += 1) await act(async () => key(dom.document.activeElement as HTMLElement, 'keydown', 'Escape'));
};

/** The gesture made on a page of a consumer of this kind: where the rows began and where they ended. */
async function made(kind: Kind, run: (m: M) => Promise<void>) {
  const { m, out } = page(kind);
  const start = said(out.rows);
  await run(m);
  await closeDialogs();
  return { m, out, start, end: said(out.rows) };
}

for (const [name, run] of GESTURES) {
  for (const kind of ['echo', 'commits'] as const) {
    test(`${name}, for a consumer that applies ${kind === 'echo' ? 'inputs as they come' : 'commits only'}: one step, undone exactly to its start, redone exactly to its end`, async () => {
      const { m, out, start, end } = await made(kind, run);
      assert.notEqual(end, start, 'changed something');
      assert.equal(out.steps, 1, 'one step');
      await act(async () => void out.history!.undo());
      assert.equal(said(out.rows), start, 'undone to its start');
      await act(async () => void out.history!.redo());
      assert.equal(said(out.rows), end, 'redone to its end');
      if (kind === 'echo') {
        m.unmount();
        // It ends where it ends for a consumer that applies commits only.
        const other = await made('commits', run);
        assert.equal(end, other.end, 'the same end for both kinds of consumer');
        other.m.unmount();
      }
    });
  }
  test(`${name}, for a consumer that applies neither inputs nor commits: its commit’s value gives the end and its from gives back the start`, async () => {
    const ref = await made('commits', run);
    ref.m.unmount();
    const { out } = await made('neither', run);
    const commits = [...out.commits.map((c) => ({ kind: 'keys' as const, c })), ...out.bars.map((c) => ({ kind: 'bar' as const, c }))];
    assert.equal(commits.length, 1, 'one commit');
    const one = commits[0]!;
    const forward = one.kind === 'keys' ? applyMoves(ROWS, one.c.value) : setBar(ROWS, one.c.value);
    assert.equal(said(forward), ref.end, 'value gives the end');
    const back = one.kind === 'keys' ? applyMoves(forward, one.c.from) : setBar(forward, one.c.from);
    assert.equal(said(back), said(ROWS), 'from gives back the start');
  });
}

test('a change from outside during a drag, to a key the drag does not reach, stands: the commit neither undoes it nor is undone onto it', async () => {
  const { m, out } = page('echo');
  await act(async () => pointer(keyEl(m, 'b'), 'pointerdown', xAt(1)));
  for (let i = 1; i <= 3; i += 1) {
    await act(async () => {
      pointer(dom, 'pointermove', xAt(1) + i * 20);
      await frame();
    });
    // Another person moves d on the other track in the middle of the drag.
    if (i === 2) await act(async () => out.setRows(applyMoves(out.rows, [{ row: 'size', key: 'd', t: 1.25 }])));
  }
  await act(async () => pointer(dom, 'pointerup', xAt(1) + 60));
  const d = () => (out.rows.find((r) => r.id === 'size') as TrackRow).keys.find((k) => k.id === 'd')!.t;
  const b = () => (out.rows.find((r) => r.id === 'opacity') as TrackRow).keys.find((k) => k.id === 'b')!.t;
  assert.equal(d(), 1.25, 'the outside change stands after the commit');
  assert.ok(b() > 1);
  await act(async () => void out.history!.undo());
  assert.equal(b(), 1, 'b back where the drag began');
  assert.equal(d(), 1.25, 'd as the outside change left it');
});

test('a drag cancelled by Esc for a consumer that applies inputs: every key it reached is put back, the one it passed over too', async () => {
  const { m, out } = page('echo');
  const start = said(out.rows);
  await act(async () => pointer(keyEl(m, 'b'), 'pointerdown', xAt(1)));
  for (const t of [1.5, 2, 2.5]) {
    await act(async () => {
      pointer(dom, 'pointermove', xAt(t));
      await frame();
    });
  }
  await act(async () => key(keyEl(m, 'b'), 'keydown', 'Escape'));
  await act(async () => pointer(dom, 'pointerup', xAt(2.5)));
  assert.equal(out.commits.length, 0);
  assert.equal(said(out.rows), start);
});

test('for a consumer that applies inputs, a bar dragged or nudged is drawn where it ended, not where the gesture began', async () => {
  const { m, out } = page('echo');
  await drag(barEl(m, 'title'), xAt(1.5), xAt(2));
  const span = () => out.rows.find((r) => r.id === 'title') as { from: number; to: number };
  const drawnAt = () => barEl(m, 'title').style.left;
  assert.ok(span().from > 0.5);
  assert.ok(drawnAt().includes(`* ${span().from}`), `drawn at ${drawnAt()}, the rows say ${span().from}`);
  await click(barEl(m, 'title'), xAt(2));
  await act(async () => key(barEl(m, 'title'), 'keydown', 'ArrowRight'));
  await act(async () => key(barEl(m, 'title'), 'keydown', 'ArrowRight', { repeat: true }));
  await act(async () => key(barEl(m, 'title'), 'keyup', 'ArrowRight'));
  assert.ok(drawnAt().includes(`* ${span().from}`), `nudged: drawn at ${drawnAt()}, the rows say ${span().from}`);
});

test('a key in a drag is drawn once where it goes: by a translate for a consumer that applies commits only, by the rows alone for one that applies inputs', async () => {
  for (const kind of ['commits', 'echo'] as const) {
    const { m } = page(kind);
    await act(async () => pointer(keyEl(m, 'b'), 'pointerdown', xAt(1)));
    for (let i = 1; i <= 3; i += 1) {
      await act(async () => {
        pointer(dom, 'pointermove', xAt(1) + i * 20);
        await frame();
      });
    }
    const b = keyEl(m, 'b');
    const t = Number(b.getAttribute('data-t'));
    const shift = parseFloat(b.style.getPropertyValue('translate') || '0') / PPS;
    const drawn = t + shift;
    assert.ok(Math.abs(drawn - (1 + 60 / PPS)) < 1 / FPS, `${kind}: drawn at ${drawn} (rows ${t}, translate ${shift})`);
    if (kind === "echo") assert.ok(Math.abs(shift) < 1e-6, `the rows carry it: no translate on top (rows ${t}, translate ${shift})`);
    else assert.equal(t, 1, 'the rows as they were');
    await act(async () => pointer(dom, 'pointerup', xAt(1) + 60));
    m.unmount();
  }
});

// ------------------------------------------------------------------- a key taken away from outside during a gesture

const gone = (out: Out, id: string) => out.setRows(applyMoves(out.rows, [{ row: id === 'd' || id === 'e' ? 'size' : 'opacity', key: id, t: 0, deleted: true }]));
const has = (out: Out, id: string): boolean => out.rows.some((r) => r.kind === 'track' && r.keys.some((k) => k.id === id));
const tOf = (out: Out, id: string): number | undefined => {
  for (const r of out.rows) if (r.kind === 'track') for (const k of r.keys) if (k.id === id) return k.t;
  return undefined;
};

/** A drag of `id` from `from`, with `between` done after its second move, and two moves more. */
async function dragWith(m: M, id: string, from: number, between: () => void, mods: { altKey?: boolean } = {}): Promise<void> {
  await act(async () => pointer(keyEl(m, id), 'pointerdown', xAt(from), mods));
  for (let i = 1; i <= 4; i += 1) {
    await act(async () => {
      pointer(dom, 'pointermove', xAt(from) + i * 15, mods);
      await frame();
    });
    if (i === 2) await act(async () => between());
  }
  await act(async () => pointer(dom, 'pointerup', xAt(from) + 60, mods));
}

test('a key taken away from outside while it is dragged stays gone for a consumer that applies inputs: no more inputs for it, no commit', async () => {
  const { m, out } = page('echo');
  await dragWith(m, 'b', 1, () => gone(out, 'b'));
  assert.equal(has(out, 'b'), false, 'b stays gone');
  assert.equal(out.commits.length, 0, 'nothing committed');
  assert.equal(out.steps, 0);
});

test('with others in hand (a marquee’s keys, a stretch): the gone key stays gone, the others are committed, and undo brings back only them', async () => {
  for (const how of ['marquee', 'stretch'] as const) {
    const { m, out } = page('echo');
    if (how === 'marquee') await drag(m.find('[data-pu-lane="opacity"]')!, xAt(0.3), xAt(1.2), { y: 30, y1: 38 }, 2);
    else {
      await click(keyEl(m, 'a'), xAt(0.5));
      await click(keyEl(m, 'b'), xAt(1), { shiftKey: true });
      await click(keyEl(m, 'c'), xAt(2), { shiftKey: true });
    }
    await dragWith(m, how === 'marquee' ? 'a' : 'c', how === 'marquee' ? 0.5 : 2, () => gone(out, 'b'), how === 'stretch' ? { altKey: true } : {});
    assert.equal(has(out, 'b'), false, `${how}: b stays gone`);
    assert.equal(out.commits.length, 1, `${how}: one commit`);
    assert.ok(!out.commits[0]!.value.some((mv) => mv.key === 'b'), `${how}: the commit does not name b`);
    const moved = how === 'marquee' ? 'a' : 'c';
    const was = how === 'marquee' ? 0.5 : 2;
    assert.notEqual(tOf(out, moved), was);
    await act(async () => void out.history!.undo());
    assert.equal(tOf(out, moved), was, `${how}: undone`);
    assert.equal(has(out, 'b'), false, `${how}: b still gone after the undo`);
    m.unmount();
  }
});

test('a held arrow whose key is taken away from outside: no more inputs for it; alone, nothing is committed and the playhead does not step', async () => {
  const { m, out } = page('echo');
  // b chosen, the keyboard on c: → moves what is chosen.
  await click(keyEl(m, 'b'), xAt(1));
  const c = keyEl(m, 'c');
  await act(async () => c.focus());
  const holder = m.find<HTMLElement>('.pu-timeline')!;
  const at = () => holder.querySelector<HTMLElement>('.pu-timeline__playhead')!.style.getPropertyValue('--pu-timeline-at');
  await act(async () => key(c, 'keydown', 'ArrowRight'));
  assert.notEqual(tOf(out, 'b'), 1, 'b moving');
  await act(async () => gone(out, 'b'));
  const playhead = at();
  for (let i = 0; i < 2; i += 1) await act(async () => key(keyEl(m, 'c'), 'keydown', 'ArrowRight', { repeat: true }));
  await act(async () => key(keyEl(m, 'c'), 'keyup', 'ArrowRight'));
  assert.equal(has(out, 'b'), false, 'b stays gone');
  assert.equal(out.commits.length, 0);
  assert.equal(at(), playhead, 'the playhead did not step for the held arrow');
});

test('a key taken away from outside while its popover steps its time or its value: the popover closes, nothing is committed, the key stays gone', async () => {
  for (const field of [1, 0]) {
    const { m, out } = page('echo');
    await click(keyEl(m, 'b'), xAt(1));
    await act(async () => key(keyEl(m, 'b'), 'keydown', 'Enter'));
    const input = dom.document.querySelectorAll<HTMLInputElement>('[role="dialog"] input')[field]!;
    await act(async () => input.focus());
    await act(async () => key(input, 'keydown', 'ArrowUp'));
    assert.equal(has(out, 'b'), true);
    await act(async () => gone(out, 'b'));
    await act(async () => key(input, 'keydown', 'ArrowUp', { repeat: true }));
    await act(async () => key(input, 'keydown', 'Enter'));
    assert.ok(dom.document.querySelector('[role="dialog"]') === null, 'closed');
    assert.equal(has(out, 'b'), false, `${field ? 'time' : 'value'}: b stays gone`);
    assert.equal(out.commits.length, 0);
    // Brought back from outside (another person's undo): the popover stays closed, and nothing is drawn moved.
    await act(async () => out.setRows(ROWS));
    assert.ok(dom.document.querySelector('[role="dialog"]') === null, 'still closed');
    assert.equal(keyEl(m, 'b').style.getPropertyValue('translate'), '', 'drawn where the rows put it');
    m.unmount();
  }
});

// ------------------------------------------------------------- the hand wins on what the gesture changes, no more

test('a drag owns the key’s time only: a value given from outside during it survives the drag, its undo and its redo', async () => {
  for (const kind of ['echo', 'commits'] as const) {
    const { m, out } = page(kind);
    const vOf = () => (out.rows.find((r) => r.id === 'opacity') as TrackRow).keys.find((k) => k.id === 'b')!.v;
    await dragWith(m, 'b', 1, () => out.setRows(applyMoves(out.rows, [{ row: 'opacity', key: 'b', t: tOf(out, 'b')!, v: 77 }])));
    assert.equal(vOf(), 77, `${kind}: the outside value after the drag`);
    const moved = tOf(out, 'b');
    assert.notEqual(moved, 1);
    await act(async () => void out.history!.undo());
    assert.deepEqual([tOf(out, 'b'), vOf()], [1, 77], `${kind}: undo takes the time back, not the value`);
    await act(async () => void out.history!.redo());
    assert.deepEqual([tOf(out, 'b'), vOf()], [moved, 77], `${kind}: redo`);
    m.unmount();
  }
});

test('a value typed owns the key’s value only: its time moved from outside meanwhile stands through the commit, its undo and its redo', async () => {
  const { m, out } = page('echo');
  const vOf = () => (out.rows.find((r) => r.id === 'opacity') as TrackRow).keys.find((k) => k.id === 'b')!.v;
  await click(keyEl(m, 'b'), xAt(1));
  await act(async () => key(keyEl(m, 'b'), 'keydown', 'Enter'));
  const value = dom.document.querySelectorAll<HTMLInputElement>('[role="dialog"] input')[0]!;
  await act(async () => value.focus());
  await act(async () => key(value, 'keydown', 'ArrowUp'));
  await act(async () => out.setRows(applyMoves(out.rows, [{ row: 'opacity', key: 'b', t: 1.25 }])));
  await act(async () => key(value, 'keydown', 'ArrowUp', { repeat: true }));
  await act(async () => key(value, 'keydown', 'Enter'));
  assert.deepEqual([tOf(out, 'b'), vOf()], [1.25, 102]);
  await act(async () => void out.history!.undo());
  assert.deepEqual([tOf(out, 'b'), vOf()], [1.25, 100], 'undo takes the value back, not the time');
  await act(async () => void out.history!.redo());
  assert.deepEqual([tOf(out, 'b'), vOf()], [1.25, 102]);
});

test('a tied key dragged keeps its tie through the drag, its undo and its redo, and an outside untie meanwhile stands', async () => {
  const tied = ROWS.map((r) => (r.id === 'opacity' && r.kind === 'track' ? { ...r, keys: r.keys.map((k) => (k.id === 'b' ? { ...k, tie: true } : k)) } : r));
  for (const untie of [false, true]) {
    const { m, out } = page('echo');
    await act(async () => out.setRows(tied));
    const tieOf = () => (out.rows.find((r) => r.id === 'opacity') as TrackRow).keys.find((k) => k.id === 'b')!.tie === true;
    await dragWith(m, 'b', 1, () => untie && out.setRows(applyMoves(out.rows, [{ row: 'opacity', key: 'b', t: tOf(out, 'b')!, tie: false }])));
    assert.equal(out.steps, 1);
    const moved = tOf(out, 'b');
    assert.equal(tieOf(), !untie, `untie ${untie}: after the drag`);
    await act(async () => void out.history!.undo());
    assert.deepEqual([tOf(out, 'b'), tieOf()], [1, !untie], `untie ${untie}: undone`);
    await act(async () => void out.history!.redo());
    assert.deepEqual([tOf(out, 'b'), tieOf()], [moved, !untie], `untie ${untie}: redone`);
    m.unmount();
  }
});
