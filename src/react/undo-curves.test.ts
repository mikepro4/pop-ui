// CurveEditor's gestures under every kind of consumer (consumers.test-helper.ts). Its value is a change (KeyMove[]):
// the page keeps tracks and applies moves to them, as an application does, and its history records each commit with
// applyMoves. One commit, one step, the end the same as under a consumer of commits only, the commit's from putting the
// start back exactly, undo and redo exact; Esc and a hover that leaves cancel.
import { dom, drawAt, frame, key, pointer } from './dom.test-helper.ts';
import { cleanup, hover, leave, mountTree } from './render.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useRef, useState } from 'react';
import { applyMoves } from '../time/moves.ts';
import type { KeyMove } from '../time/types.ts';
import { CurveEditor, type CurveTrack } from './curve-editor.ts';
import type { Commit } from './types.ts';
import { useHistory, type History } from './use-history.ts';
import { CONSUMERS, equalData, holds, typeInto, type Consumer } from './consumers.test-helper.ts';

afterEach(cleanup);

const START: CurveTrack[] = [
  {
    id: 'opacity',
    name: 'Opacity',
    unit: '%',
    clip: [0, 100],
    keys: [
      { id: 'a', t: 0.2, v: 0, ease: 'linear' },
      { id: 'b', t: 0.7, v: 100, ease: 'cubic-bezier(0.25, 0.1, 0.25, 1)' },
      { id: 'c', t: 1.6, v: 40, ease: 'cubic-bezier(0.4, 0, 0.6, 1)' },
    ],
  },
  { id: 'scale', name: 'Scale', unit: '', keys: [{ id: 's1', t: 0, v: 0.5, ease: 'linear' }, { id: 's2', t: 1, v: 1, ease: 'spring(0.6, 0.3)' }] },
];
const TIED = START.map((tr) => (tr.id === 'opacity' ? { ...tr, keys: tr.keys.map((k) => (k.id === 'b' ? { ...k, tie: true } : k)) } : tr));

type CProbe = {
  consumer: Consumer;
  start: readonly CurveTrack[];
  tracks(): readonly CurveTrack[];
  inputs: (readonly KeyMove[])[];
  commits: Commit<readonly KeyMove[]>[];
  cancels: (readonly KeyMove[])[];
  history(): History;
  tick(): void;
};

const deepCopy = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

function mountCurves(consumer: Consumer, start: readonly CurveTrack[], more: Record<string, unknown> = {}, touch = false) {
  const probe: CProbe = { consumer, start, tracks: () => start, inputs: [], commits: [], cancels: [], history: () => null as never, tick: () => {} };
  function Page() {
    const [tracks, setTracks] = useState<readonly CurveTrack[]>(start);
    const now = useRef(tracks);
    now.current = tracks;
    const history = useHistory();
    const late = useRef<{ ready: (() => void)[]; fresh: (() => void)[] }>({ ready: [], fresh: [] });
    probe.tracks = () => now.current;
    probe.history = () => history;
    const apply = (moves: readonly KeyMove[]) => setTracks((t) => (consumer === 'E′' ? deepCopy(applyMoves(t, moves)) : applyMoves(t, moves)));
    probe.tick = () => {
      const q = late.current;
      const ready = q.ready;
      q.ready = q.fresh;
      q.fresh = [];
      for (const run of ready) run();
    };
    return h(CurveEditor, {
      tracks,
      length: 2.4,
      fps: 24,
      defaultSelected: ['b'],
      onInput: (moves: readonly KeyMove[]) => {
        probe.inputs.push(moves);
        if (consumer === 'E' || consumer === 'E′') apply(moves);
        else if (consumer === 'E″' || consumer === 'L') late.current.fresh.push(() => apply(moves));
      },
      onCommit: (c: Commit<readonly KeyMove[]>) => {
        probe.commits.push(c);
        if (consumer === 'N') {
          history.record(c, () => {});
          return;
        }
        const land = () => {
          history.record(c, apply);
          apply(c.value);
        };
        if (consumer === 'L') {
          late.current.fresh.push(land);
          return;
        }
        late.current = { ready: [], fresh: [] };
        land();
      },
      onCancel: (from: readonly KeyMove[]) => {
        probe.cancels.push(from);
        late.current = { ready: [], fresh: [] };
        if (consumer !== 'N') apply(from);
      },
      ...more,
    });
  }
  const t = mountTree(touch ? h('div', { 'data-density': 'touch' }, h(Page)) : h(Page));
  const svg = t.q('.pu-curves__svg');
  drawAt(svg as HTMLElement, 1, 640, 240);
  return { probe, t, svg };
}

const at = (selector: string): [number, number] => {
  const g = dom.document.querySelector(selector)!;
  const m = /translate\(([-\d.]+) ([-\d.]+)\)/.exec(g.getAttribute('transform') ?? '')!;
  return [Number(m[1]), Number(m[2])];
};

async function drag(p: CProbe, el: Element, from: [number, number], moves: readonly [number, number][], more: { shiftKey?: boolean; altKey?: boolean; release?: boolean } = {}) {
  await act(async () => pointer(el, 'pointerdown', from[0], { y: from[1], altKey: more.altKey ?? false }));
  for (const [x, y] of moves) {
    await act(async () => {
      pointer(el, 'pointermove', x, { y, shiftKey: more.shiftKey ?? false, altKey: more.altKey ?? false });
      await frame();
    });
    await act(async () => p.tick());
  }
  if (more.release !== false) await act(async () => pointer(el, 'pointerup', moves.at(-1)![0], { y: moves.at(-1)![1] }));
}
async function held(p: CProbe, el: Element, name: string, repeats: number, more: { shiftKey?: boolean; altKey?: boolean } = {}, release = true) {
  await act(async () => key(el, 'keydown', name, more));
  await act(async () => p.tick());
  for (let i = 0; i < repeats; i += 1) {
    await act(async () => key(el, 'keydown', name, { ...more, repeat: true }));
    await act(async () => p.tick());
  }
  if (release) await act(async () => key(el, 'keyup', name, more));
}
const keyEl = (id: string) => dom.document.querySelector<HTMLElement>(`.pu-curves__key[data-pu-key="${id}"]`)!;
const handleEl = (i: number) => dom.document.querySelector<HTMLElement>(`.pu-curves__handle[data-pu-handle="${i}"]`)!;
const moveOver = (el: Element) => act(() => void el.dispatchEvent(new dom.PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse', pointerId: 1 })));

type T = ReturnType<typeof mountTree>;
type Case = { gesture: string; start?: readonly CurveTrack[]; more?: Record<string, unknown>; touch?: boolean; cancel?: boolean; run(p: CProbe, t: T, svg: Element): Promise<void> };

const CASES: Case[] = [
  { gesture: 'key dragged in time and value', run: async (p, _t, svg) => { const b = at('.pu-curves__key[data-pu-key="b"]'); await drag(p, svg, b, [[b[0] + 10, b[1]], [b[0] + 25, b[1] + 5], [b[0] + 40, b[1] + 10]]); } },
  { gesture: 'two keys dragged (b chosen, c added by ⇧ press)', more: { defaultSelected: ['b', 'c'] }, run: async (p, _t, svg) => { const b = at('.pu-curves__key[data-pu-key="b"]'); await drag(p, svg, b, [[b[0] + 10, b[1]], [b[0] + 30, b[1] + 8]]); } },
  { gesture: 'key dragged ⇧ (value only)', run: async (p, _t, svg) => { const b = at('.pu-curves__key[data-pu-key="b"]'); await drag(p, svg, b, [[b[0] + 10, b[1] + 6], [b[0] + 20, b[1] + 20]], { shiftKey: true }); } },
  {
    gesture: 'key dragged then Esc',
    cancel: true,
    run: async (p, _t, svg) => {
      const b = at('.pu-curves__key[data-pu-key="b"]');
      await drag(p, svg, b, [[b[0] + 10, b[1]], [b[0] + 30, b[1] + 6]], { release: false });
      await act(async () => key(svg, 'keydown', 'Escape'));
      await act(async () => pointer(svg, 'pointerup', b[0] + 30, { y: b[1] + 6 }));
    },
  },
  { gesture: 'handle 1 dragged', run: async (p, _t, svg) => { const s = at('.pu-curves__handle[data-pu-handle="0"]'); await drag(p, svg, s, [[s[0] + 5, s[1]], [s[0] + 15, s[1] - 20], [s[0] + 25, s[1] - 30]]); } },
  { gesture: 'handle across a joined key', start: TIED, run: async (p, _t, svg) => { const s = at('.pu-curves__handle[data-pu-handle="1"]'); await drag(p, svg, s, [[s[0] - 10, s[1]], [s[0] - 20, s[1] + 30]]); } },
  { gesture: 'handle across a joined key, ⌥ (breaks it)', start: TIED, run: async (p, _t, svg) => { const s = at('.pu-curves__handle[data-pu-handle="1"]'); await drag(p, svg, s, [[s[0] - 10, s[1]], [s[0] - 20, s[1] + 30]], { altKey: true }); } },
  { gesture: 'speed graph: handle dragged', more: { defaultMode: 'speed' }, run: async (p, _t, svg) => { const s = at('.pu-curves__handle[data-pu-handle="0"]'); await drag(p, svg, s, [[s[0], s[1] - 10], [s[0], s[1] - 30], [s[0] + 5, s[1] - 40]]); } },
  { gesture: 'key → held (3 repeats)', run: (p) => held(p, keyEl('b'), 'ArrowRight', 3) },
  { gesture: 'key ⇧↑ held (2 repeats)', run: (p) => held(p, keyEl('b'), 'ArrowUp', 2, { shiftKey: true }) },
  {
    gesture: 'key → held then Esc',
    cancel: true,
    run: async (p) => {
      await held(p, keyEl('b'), 'ArrowRight', 2, {}, false);
      await act(async () => key(keyEl('b'), 'keydown', 'Escape'));
      await act(async () => key(keyEl('b'), 'keyup', 'ArrowRight'));
    },
  },
  {
    gesture: 'key → held, Esc, then the key’s repeats (still down) and its release',
    cancel: true,
    run: async (p) => {
      await held(p, keyEl('b'), 'ArrowRight', 2, {}, false);
      await act(async () => key(keyEl('b'), 'keydown', 'Escape'));
      for (let i = 0; i < 3; i += 1) {
        await act(async () => key(keyEl('b'), 'keydown', 'ArrowRight', { repeat: true }));
        await act(async () => p.tick());
      }
      await act(async () => key(keyEl('b'), 'keyup', 'ArrowRight'));
    },
  },
  { gesture: 'handle ↑ held (3 repeats)', run: (p) => held(p, handleEl(0), 'ArrowUp', 3) },
  { gesture: 'F9 (easy ease)', run: async () => void (await act(async () => key(keyEl('b'), 'keydown', 'F9'))) },
  { gesture: 'H (hold)', run: async () => void (await act(async () => key(keyEl('b'), 'keydown', 'h'))) },
  { gesture: '⌥ click a key (join)', run: async (_p, _t, svg) => { const b = at('.pu-curves__key[data-pu-key="b"]'); await act(async () => pointer(svg, 'pointerdown', b[0], { y: b[1], altKey: true })); await act(async () => pointer(svg, 'pointerup', b[0], { y: b[1], altKey: true })); } },
  {
    gesture: 'library: hover then click a preset',
    run: async (p) => {
      const option = dom.document.querySelector<HTMLElement>('.pu-easelibrary__option[data-pu-item="p-snap"]')!;
      moveOver(option);
      hover(option);
      await act(async () => p.tick());
      await act(async () => option.click());
    },
  },
  {
    gesture: 'library: hover then leave',
    cancel: true,
    run: async () => {
      const option = dom.document.querySelector<HTMLElement>('.pu-easelibrary__option[data-pu-item="p-snap"]')!;
      moveOver(option);
      hover(option);
      leave(option);
    },
  },
  {
    gesture: 'number x1 typed ↵',
    run: async (_p, t) => {
      const input = t.host.querySelector<HTMLInputElement>('.pu-curves__numbers input')!;
      await act(async () => input.focus());
      await typeInto(input, '0.1234');
      await act(async () => key(input, 'keydown', 'Enter'));
    },
  },
  {
    gesture: 'number x1 ↑ held (3 repeats) then ↵',
    run: async (p, t) => {
      const input = t.host.querySelector<HTMLInputElement>('.pu-curves__numbers input')!;
      await act(async () => input.focus());
      await held(p, input, 'ArrowUp', 3);
      await act(async () => key(input, 'keydown', 'Enter'));
    },
  },
  {
    gesture: 'number x1 scrubbed by its letter',
    run: async (p, t) => {
      const prefix = t.host.querySelector<HTMLElement>('.pu-curves__numbers .pu-value__prefix');
      if (!prefix) throw new Error('no prefix to scrub');
      await drag(p, prefix, [100, 10], [[104, 10], [120, 10], [140, 10]]);
    },
  },
  {
    gesture: 'speed field (out speed) ↑ held (2 repeats) then ↵',
    more: { defaultMode: 'speed' },
    run: async (p, t) => {
      const inputs = [...t.host.querySelectorAll<HTMLInputElement>('.pu-curves__numbers input')];
      const input = inputs[inputs.length - 2] ?? inputs[0]!;
      await act(async () => input.focus());
      await held(p, input, 'ArrowUp', 2);
      await act(async () => key(input, 'keydown', 'Enter'));
    },
  },
  {
    gesture: 'number y2 ↑ ↑ then Esc',
    cancel: true,
    run: async (p, t) => {
      const input = t.host.querySelectorAll<HTMLInputElement>('.pu-curves__numbers input')[3]!;
      await act(async () => input.focus());
      for (let i = 0; i < 2; i += 1) {
        await act(async () => key(input, 'keydown', 'ArrowUp'));
        await act(async () => p.tick());
        await act(async () => key(input, 'keyup', 'ArrowUp'));
      }
      await act(async () => key(input, 'keydown', 'Escape'));
    },
  },
];

for (const c of CASES) {
  const reference: { end?: readonly CurveTrack[] | undefined } = {};
  for (const consumer of CONSUMERS)
    test(`CurveEditor, ${c.gesture}, under ${consumer}`, async () => {
      const start = c.start ?? START;
      const { probe, t, svg } = mountCurves(consumer, start, c.more ?? {}, c.touch);
      await c.run(probe, t, svg);
      const faults: string[] = [];
      const show = (v: unknown) => JSON.stringify(v).slice(0, 300);
      if (c.cancel) {
        if (probe.commits.length) faults.push(`a cancel committed ${probe.commits.length} time(s)`);
        if (consumer !== 'N' && !equalData(probe.tracks(), start)) faults.push(`after the cancel the tracks are ${show(probe.tracks())}`);
      } else {
        if (probe.commits.length !== 1) faults.push(`${probe.commits.length} commits`);
        if (probe.history().steps.length !== 1) faults.push(`${probe.history().steps.length} steps of history`);
        const commit = probe.commits.at(-1);
        if (commit) {
          const end = applyMoves(start, commit.value);
          if (consumer === 'C') reference.end = end;
          else if (reference.end && !equalData(end, reference.end)) faults.push(`it ends at ${show(end)}, under C at ${show(reference.end)}`);
          if (!equalData(applyMoves(end, commit.from), start)) faults.push('the commit’s from does not put the start back');
          if (consumer !== 'N') {
            if (!equalData(probe.tracks(), end)) faults.push(`after the commit the tracks are ${show(probe.tracks())}`);
            await act(async () => void probe.history().undo());
            if (!equalData(probe.tracks(), start)) faults.push(`undo gives ${show(probe.tracks())}`);
            await act(async () => void probe.history().redo());
            if (!equalData(probe.tracks(), end)) faults.push(`redo gives ${show(probe.tracks())}`);
          }
        }
      }
      holds(faults, `CurveEditor, ${c.gesture}, ${consumer}`);
    });
}

// Before a late consumer has applied the first gesture's commit, a second gesture begins where the first ended (the
// editor holds its commit, as the tracks it leaves, until it is applied: commit-hold.ts), not from stale tracks.

test('CurveEditor: a key dragged, then at once a held arrow on it, the drag’s commit not yet come back (L): two steps', async () => {
  const { probe, svg } = mountCurves('L', START);
  const b = at('.pu-curves__key[data-pu-key="b"]');
  await drag(probe, svg, b, [[b[0] + 10, b[1]], [b[0] + 25, b[1] + 5]]);
  await held(probe, keyEl('b'), 'ArrowRight', 1);
  for (let i = 0; i < 2; i += 1) await act(async () => probe.tick());
  const faults: string[] = [];
  const [first, second] = probe.commits;
  if (probe.commits.length !== 2 || !first || !second) faults.push(`${probe.commits.length} commits`);
  else {
    const mid = applyMoves(START, first.value);
    const end = applyMoves(mid, second.value);
    if (!equalData(applyMoves(end, second.from), mid)) faults.push('the second begins where the first did not end (a stale start)');
    if (!equalData(probe.tracks(), end)) faults.push('the tracks are not where the second ended');
    await act(async () => void probe.history().undo());
    if (!equalData(probe.tracks(), mid)) faults.push('one undo does not give where the first ended');
    await act(async () => void probe.history().undo());
    if (!equalData(probe.tracks(), START)) faults.push('two undos do not give the start');
  }
  holds(faults, 'CurveEditor, drag then keys, L');
});

/** Two gestures under L: two commits, the second from where the first ended, two undos back to the start. */
async function judgeTwoCurves(probe: CProbe): Promise<string[]> {
  for (let i = 0; i < 2; i += 1) await act(async () => probe.tick());
  const faults: string[] = [];
  const [first, second] = probe.commits;
  if (probe.commits.length !== 2 || !first || !second) return [`${probe.commits.length} commits`];
  const mid = applyMoves(START, first.value);
  const end = applyMoves(mid, second.value);
  if (!equalData(applyMoves(end, second.from), mid)) faults.push('the second begins where the first did not end (a stale start)');
  if (!equalData(probe.tracks(), end)) faults.push('the tracks are not where the second ended');
  await act(async () => void probe.history().undo());
  if (!equalData(probe.tracks(), mid)) faults.push('one undo does not give where the first ended');
  await act(async () => void probe.history().undo());
  if (!equalData(probe.tracks(), START)) faults.push('two undos do not give the start');
  return faults;
}

test('CurveEditor: a held arrow on a key, then at once that key dragged, the keys’ commit not yet come back (L): two steps', async () => {
  const { probe, svg } = mountCurves('L', START);
  await held(probe, keyEl('b'), 'ArrowRight', 2);
  const b = at('.pu-curves__key[data-pu-key="b"]');
  await drag(probe, svg, b, [[b[0] + 10, b[1]], [b[0] + 25, b[1] + 5]]);
  holds(await judgeTwoCurves(probe), 'CurveEditor, keys then drag, L');
});

test('CurveEditor: a key dragged, then at once a number typed, the drag’s commit not yet come back (L): two steps', async () => {
  const { probe, t, svg } = mountCurves('L', START);
  const b = at('.pu-curves__key[data-pu-key="b"]');
  await drag(probe, svg, b, [[b[0] + 10, b[1]], [b[0] + 25, b[1] + 5]]);
  const input = t.host.querySelector<HTMLInputElement>('.pu-curves__numbers input')!;
  await act(async () => input.focus());
  await typeInto(input, '0.5');
  await act(async () => key(input, 'keydown', 'Enter'));
  holds(await judgeTwoCurves(probe), 'CurveEditor, drag then a number, L');
});

test('CurveEditor under L: from the drag’s commit until the consumer applies it, the curve and the key drawn are the commit’s', async () => {
  const { probe, svg } = mountCurves('L', START);
  const b = at('.pu-curves__key[data-pu-key="b"]');
  await act(async () => pointer(svg, 'pointerdown', b[0], { y: b[1] }));
  for (const [i, [x, y]] of ([[b[0] + 10, b[1]], [b[0] + 40, b[1] + 10]] as const).entries()) {
    await act(async () => {
      pointer(svg, 'pointermove', x, { y });
      await frame();
    });
    // One tick after the first move only: that input lands after the commit is sent, before the commit does.
    if (i === 0) await act(async () => probe.tick());
  }
  await act(async () => pointer(svg, 'pointerup', b[0] + 40, { y: b[1] + 10 }));
  const drawn = () => [dom.document.querySelector('.pu-curves__curve')?.getAttribute('d'), keyEl('b').getAttribute('transform')].join(' | ');
  const atEnd = drawn();
  for (let i = 0; i < 4; i += 1) {
    await act(async () => probe.tick());
    assert.equal(drawn(), atEnd, `tick ${i + 1}`);
  }
  assert.ok(equalData(probe.tracks(), applyMoves(START, probe.commits[0]!.value)));
});

test('CurveEditor under E″ (inputs answered late): during a drag, the key drawn is where the drag put it at every tick', async () => {
  const { probe, svg } = mountCurves('E″', START);
  const b = at('.pu-curves__key[data-pu-key="b"]');
  await act(async () => pointer(svg, 'pointerdown', b[0], { y: b[1] }));
  for (const d of [10, 20, 30, 40]) {
    await act(async () => {
      pointer(svg, 'pointermove', b[0] + d, { y: b[1] + d / 2 });
      await frame();
    });
    const now = keyEl('b').getAttribute('transform');
    await act(async () => probe.tick());
    assert.equal(keyEl('b').getAttribute('transform'), now, `at ${d}: a late input landing draws nothing back`);
  }
  await act(async () => pointer(svg, 'pointerup', b[0] + 40, { y: b[1] + 20 }));
});
