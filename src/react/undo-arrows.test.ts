// Arrows held together are one gesture, by default (no <HoldCommits>), under every kind of consumer
// (consumers.test-helper.ts): Value, the Dial, EaseRow, BezierPad and the CurveEditor. From the first press, every
// arrow's steps (its repeats, a step with ⇧) move one running value; one commit when the last arrow still down is
// released, from where the first press began; one step of history; undo exactly to the start. Esc cancels all of it.
//
// "The sum" is the value's own arithmetic, whatever the arrows move: the end is the same as the same steps pressed one
// after another, each released before the next, under a consumer that applies commits (for a number, the steps added;
// for an easing, its bend stepped in the order pressed, → along its balance and ↑ along its strength, each from where
// the last left it; for a pad's handle, x and y moved; for keys of a curve, moved in time and in value).
import { dom, drawAt, key } from './dom.test-helper.ts';
import { cleanup, mountTree } from './render.test-helper.ts';
import { afterEach, test } from 'node:test';
import { act, createElement as h, useRef, useState, type ReactNode } from 'react';
import { applyMoves } from '../time/moves.ts';
import type { Ease, KeyMove } from '../time/types.ts';
import { equalData, holds, newProbe, settle, useConsumer, type Consumer, type Probe } from './consumers.test-helper.ts';
import { Value, type ValueProps } from './value.ts';
import { Dial, type DialProps } from './dial.ts';
import { EaseRow } from './ease-row.ts';
import { BezierPad } from './bezier-pad.ts';
import { CurveEditor, type CurveTrack } from './curve-editor.ts';
import type { Commit } from './types.ts';
import { useHistory } from './use-history.ts';

afterEach(cleanup);

const ALL: readonly Consumer[] = ['C', 'E', 'N', 'E′', 'E″', 'L', 'CL', 'T', 'R=', 'R0', 'R≠'];

/** One key event of a script, or Esc. */
type Press = { down?: string; up?: string; repeat?: boolean; shiftKey?: boolean; esc?: true; check?: 'nothing committed yet' };
type Script = { name: string; presses: readonly Press[]; cancel?: boolean };

const SCRIPTS: readonly Script[] = [
  { name: '→ held, ↑ pressed too, both released (→ first)', presses: [{ down: 'ArrowRight' }, { down: 'ArrowUp' }, { up: 'ArrowRight' }, { up: 'ArrowUp' }] },
  {
    name: '→ held, ↑ pressed too, a repeat of each in between, both released',
    presses: [{ down: 'ArrowRight' }, { down: 'ArrowRight', repeat: true }, { down: 'ArrowUp' }, { down: 'ArrowUp', repeat: true }, { up: 'ArrowUp' }, { up: 'ArrowRight' }],
  },
  {
    name: 'three arrows held together (→ ↑ ←), released',
    presses: [{ down: 'ArrowRight' }, { down: 'ArrowUp' }, { down: 'ArrowLeft' }, { up: 'ArrowLeft' }, { up: 'ArrowUp' }, { up: 'ArrowRight' }],
  },
  {
    name: '→ held, ↑ pressed and released while → stays down, then → released: one commit, at the last release',
    presses: [{ down: 'ArrowRight' }, { down: 'ArrowUp' }, { up: 'ArrowUp' }, { check: 'nothing committed yet' }, { up: 'ArrowRight' }],
  },
  { name: '→ held, ⇧↑ pressed too, both released', presses: [{ down: 'ArrowRight' }, { down: 'ArrowUp', shiftKey: true }, { up: 'ArrowUp', shiftKey: true }, { up: 'ArrowRight' }] },
  {
    name: '→ held, ↑ pressed too, a repeat of each, Esc, then both repeat and are released: one cancel',
    cancel: true,
    presses: [
      { down: 'ArrowRight' },
      { down: 'ArrowRight', repeat: true },
      { down: 'ArrowUp' },
      { down: 'ArrowUp', repeat: true },
      { esc: true },
      { down: 'ArrowUp', repeat: true },
      { down: 'ArrowRight', repeat: true },
      { up: 'ArrowUp' },
      { up: 'ArrowRight' },
    ],
  },
];

/** The same steps pressed one after another (each a press and its release): every keydown of the script, in order. */
const oneByOne = (s: Script): Press[] => s.presses.filter((p) => p.down).flatMap((p) => [{ down: p.down!, ...(p.shiftKey ? { shiftKey: true } : {}) }, { up: p.down!, ...(p.shiftKey ? { shiftKey: true } : {}) }]);

/** What a test reads of a part under one consumer. */
type Run<V> = {
  probe: Pick<Probe<V>, 'consumer' | 'start' | 'value' | 'commits' | 'cancels' | 'history' | 'tick' | 'shape'> & { applied?: V | undefined };
  /** The element the keys go to. */
  target(): HTMLElement;
};

/** `endOf` and `fromOf`: for a part whose commits are changes, where a commit ends and where its `from` puts it back. */
type Part<V> = { name: string; mount(consumer: Consumer): Run<V>; endOf?(start: V, c: Commit<unknown>): V; fromOf?(start: V, c: Commit<unknown>): V };

async function play<V>(run: Run<V>, presses: readonly Press[]): Promise<string[]> {
  const faults: string[] = [];
  for (const p of presses) {
    const el = run.target();
    const mods = p.shiftKey ? { shiftKey: true } : {};
    if (p.esc) await act(async () => key(el, 'keydown', 'Escape'));
    else if (p.down) await act(async () => key(el, 'keydown', p.down!, { ...mods, ...(p.repeat ? { repeat: true } : {}) }));
    else if (p.up) await act(async () => key(el, 'keyup', p.up!, mods));
    else if (p.check && run.probe.commits.length) faults.push(`${run.probe.commits.length} commit(s) before the last release`);
    await act(async () => run.probe.tick());
  }
  return faults;
}

const show = (v: unknown): string => {
  const s = JSON.stringify(v) ?? String(v);
  return s.length > 200 ? `${s.slice(0, 200)}…` : s;
};

/** The verdict for one gesture of arrows held together under one consumer. */
async function verdict<V>(part: Part<V>, run: Run<V>, reference: V | undefined, cancel: boolean): Promise<string[]> {
  const { probe } = run;
  const faults: string[] = [];
  await settle(probe);
  const steps = (): number => probe.history().steps.length;
  const endOf = (c: Commit<unknown>): V => (part.endOf ? part.endOf(probe.start, c) : (c.value as V));
  if (cancel) {
    if (probe.commits.length) faults.push(`a cancel committed ${probe.commits.length} time(s)`);
    if (probe.cancels.length !== 1) faults.push(`${probe.cancels.length} cancels`);
    else if (!equalData(probe.cancels[0], probe.start)) faults.push(`the cancel hands back ${show(probe.cancels[0])}, it began ${show(probe.start)}`);
    if (steps()) faults.push(`${steps()} step(s) of history`);
    if (!equalData(probe.value(), probe.start)) faults.push(`after the cancel the value is ${show(probe.value())}, it began ${show(probe.start)}`);
    return faults;
  }
  if (probe.commits.length !== 1) return [`${probe.commits.length} commits: ${probe.commits.map((c) => `${show(c.from)} → ${show(c.value)}`).join(', ')}`];
  const c = probe.commits[0]!;
  const end = endOf(c);
  const from = part.fromOf ? part.fromOf(probe.start, c) : c.from;
  if (!equalData(from, probe.start)) faults.push(`the commit is from ${show(from)}, it began ${show(probe.start)}`);
  if (reference !== undefined && !equalData(end, reference)) faults.push(`it ends at ${show(end)}, the steps one by one at ${show(reference)}`);
  const records = probe.consumer !== 'R=' && probe.consumer !== 'R0';
  if (steps() !== (records ? 1 : 0)) faults.push(`${steps()} steps of history`);
  const keeps = probe.consumer === 'N' || !records;
  const shaped = probe.consumer === 'T' || probe.consumer === 'R≠';
  const expected = keeps ? probe.start : shaped ? probe.shape(end) : end;
  if (!equalData(probe.value(), expected)) faults.push(`the value is ${show(probe.value())}, expected ${show(expected)}`);
  if (!records) return faults;
  await act(async () => void probe.history().undo());
  if (probe.consumer === 'N') {
    if (!equalData(probe.applied, probe.start)) faults.push(`undo puts back ${show(probe.applied)}, it began ${show(probe.start)}`);
  } else if (!equalData(probe.value(), probe.start)) faults.push(`undo gives ${show(probe.value())}, it began ${show(probe.start)}`);
  return faults;
}

// ---------------------------------------------------------------------------------------------------------- the parts

function plainPart<V>(name: string, start: V, shape: (v: V) => V, draw: (c: ReturnType<typeof useConsumer<V>>) => ReactNode, target: () => HTMLElement, after?: () => void): Part<V> {
  return {
    name,
    mount(consumer) {
      const probe = newProbe<V>(consumer, start);
      probe.shape = shape;
      function Page(): ReactNode {
        return draw(useConsumer(probe));
      }
      mountTree(h(Page));
      after?.();
      return { probe, target };
    },
  };
}

const well = () => {
  const el = dom.document.querySelector<HTMLElement>('.pu-value__well')!;
  drawAt(el, 1, 200, 24);
  return el;
};
const round1 = (v: number): number => Math.round(v * 10) / 10;
const roundAll = (v: Ease): Ease => v.replace(/-?\d*\.?\d+/g, (n) => String(Math.round(Number(n) * 10) / 10));
const SPEC = { label: 'Glow', min: 0, max: 2, step: 0.01, resetValue: 0, unit: 's' } as const;

const VALUE = plainPart<number>('Value (its track)', 0.64, round1, (c) => h(Value, { ...SPEC, look: 'track', value: c.value, onInput: c.onInput, onCommit: c.onCommit, onCancel: c.onCancel } as ValueProps), well);
const DIAL = plainPart<number>(
  'the Dial (its ruler)',
  0.64,
  round1,
  (c) => h(Dial, { ...SPEC, value: c.value, onInput: c.onInput, onCommit: c.onCommit, onCancel: c.onCancel } as DialProps),
  () => dom.document.querySelector<HTMLElement>('.pu-dial__ruler')!,
);
const EASE = plainPart<Ease>(
  'EaseRow (its picture)',
  'cubic-bezier(0.5, 0, 0.5, 1)',
  roundAll,
  (c) => h(EaseRow, { label: 'Arrives', ease: c.value, onInput: c.onInput, onCommit: c.onCommit, onCancel: c.onCancel }),
  () => dom.document.querySelector<HTMLElement>('.pu-easerow__glyph')!,
  () => drawAt(dom.document.querySelector<HTMLElement>('.pu-easerow__glyph')!, 1, 48, 28),
);
const PAD = plainPart<Ease>(
  'BezierPad (a handle)',
  'cubic-bezier(0.25, 0.1, 0.25, 1)',
  roundAll,
  (c) => h(BezierPad, { ease: c.value, onInput: c.onInput, onCommit: c.onCommit, onCancel: c.onCancel }),
  () => dom.document.querySelectorAll<HTMLElement>('.pu-bezierpad__handle')[0]!,
  () => drawAt(dom.document.querySelector<HTMLElement>('.pu-bezierpad__pad')!, 1, 200, 132),
);

// The CurveEditor's value is a change (KeyMove[]): the page keeps tracks and applies moves to them, as an application
// does. Its probe reads the tracks; a commit's end is its moves applied to the start.
const TRACKS: CurveTrack[] = [
  {
    id: 'opacity',
    name: 'Opacity',
    unit: '%',
    clip: [0, 100],
    keys: [
      { id: 'a', t: 0.2, v: 0, ease: 'linear' },
      { id: 'b', t: 0.7, v: 60, ease: 'cubic-bezier(0.25, 0.1, 0.25, 1)' },
      { id: 'c', t: 1.6, v: 40, ease: 'cubic-bezier(0.4, 0, 0.6, 1)' },
    ],
  },
];
const deepCopy = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const CURVES: Part<readonly CurveTrack[]> = {
  name: 'CurveEditor (a key)',
  endOf: (start, c) => applyMoves(start, c.value as readonly KeyMove[]),
  fromOf: (start, c) => applyMoves(applyMoves(start, c.value as readonly KeyMove[]), c.from as readonly KeyMove[]),
  mount(consumer) {
    const probe = {
      consumer,
      start: TRACKS as readonly CurveTrack[],
      value: () => TRACKS as readonly CurveTrack[],
      commits: [] as Commit<readonly CurveTrack[]>[],
      cancels: [] as (readonly CurveTrack[])[],
      history: (() => null) as unknown as Probe<readonly CurveTrack[]>['history'],
      tick: () => {},
      shape: (v: readonly CurveTrack[]) => v,
      applied: undefined as readonly CurveTrack[] | undefined,
    };
    function Page(): ReactNode {
      const [tracks, setTracks] = useState<readonly CurveTrack[]>(TRACKS);
      const now = useRef(tracks);
      now.current = tracks;
      const history = useHistory();
      const late = useRef<{ ready: (() => void)[]; fresh: (() => void)[] }>({ ready: [], fresh: [] });
      probe.value = () => now.current;
      probe.history = () => history;
      const apply = (moves: readonly KeyMove[]) => setTracks((t) => (consumer === 'E′' ? deepCopy(applyMoves(t, moves)) : applyMoves(t, moves)));
      probe.tick = () => {
        const q = late.current;
        const ready = q.ready;
        q.ready = q.fresh;
        q.fresh = [];
        for (const r of ready) r();
      };
      return h(CurveEditor, {
        tracks,
        length: 2.4,
        fps: 24,
        defaultSelected: ['b'],
        onInput: (moves: readonly KeyMove[]) => {
          if (consumer === 'E' || consumer === 'E′' || consumer === 'T') apply(moves);
          else if (consumer === 'E″' || consumer === 'L') late.current.fresh.push(() => apply(moves));
        },
        onCommit: (c: Commit<readonly KeyMove[]>) => {
          probe.commits.push(c as unknown as Commit<readonly CurveTrack[]>);
          if (consumer === 'R=') return;
          if (consumer === 'R0') return false;
          if (consumer === 'N') {
            history.record(c, (moves) => void (probe.applied = applyMoves(TRACKS, moves)));
            return;
          }
          const land = () => {
            history.record(c, apply);
            apply(c.value);
          };
          if (consumer === 'L' || consumer === 'CL') {
            late.current.fresh.push(land);
            return;
          }
          late.current = { ready: [], fresh: [] };
          land();
        },
        onCancel: (from: readonly KeyMove[]) => {
          probe.cancels.push(applyMoves(TRACKS, from));
          late.current = { ready: [], fresh: [] };
          if (consumer !== 'N' && consumer !== 'R=' && consumer !== 'R0') apply(from);
        },
      });
    }
    mountTree(h(Page));
    drawAt(dom.document.querySelector<HTMLElement>('.pu-curves__svg')!, 1, 640, 240);
    return { probe, target: () => dom.document.querySelector<HTMLElement>('.pu-curves__key[data-pu-key="b"]')! };
  },
};

const PARTS = [VALUE, DIAL, EASE, PAD, CURVES] as Part<unknown>[];

for (const part of PARTS)
  for (const script of SCRIPTS) {
    // The end of the same steps pressed one after another, under C.
    const reference: { end?: unknown } = {};
    const one = async (): Promise<unknown> => {
      if ('end' in reference) return reference.end;
      const run = part.mount('C');
      await play(run, oneByOne(script));
      await settle(run.probe);
      reference.end = run.probe.value();
      cleanup();
      return reference.end;
    };
    for (const consumer of part === CURVES ? ALL.filter((c) => c !== 'T' && c !== 'R≠') : ALL)
      test(`${part.name}, ${script.name}: one gesture, under ${consumer}`, async () => {
        const end = script.cancel ? undefined : await one();
        const run = part.mount(consumer);
        const faults = await play(run, script.presses);
        faults.push(...(await verdict(part, run, end, Boolean(script.cancel))));
        holds(faults, `${part.name}, ${script.name}, ${consumer}`);
      });
  }

// Page Up and Page Down step from where the value is, as the arrows do: held with them, one gesture. Home and End are
// steps of their own: pressed while an arrow is down, they end its gesture (its commit) and begin theirs, as before.
for (const part of [VALUE, DIAL] as Part<number>[])
  for (const consumer of ['C', 'E'] as const) {
    test(`${part.name}, → held, Page Up pressed too, both released: one gesture, under ${consumer}`, async () => {
      const run = part.mount(consumer);
      await play(run, [{ down: 'ArrowRight' }, { down: 'PageUp' }, { up: 'PageUp' }, { up: 'ArrowRight' }]);
      holds(await verdict(part, run, 0.75, false), `${part.name}, → and Page Up, ${consumer}`);
    });
    test(`${part.name}, → held, then Home: → commits, and Home is a gesture of its own, under ${consumer}`, async () => {
      const run = part.mount(consumer);
      await play(run, [{ down: 'ArrowRight' }, { down: 'Home' }, { up: 'Home' }, { up: 'ArrowRight' }]);
      const commits = run.probe.commits.map((c) => [c.from, c.value]);
      holds(commits.length === 2 && equalData(commits[0], [0.64, 0.65]) && commits[1]![1] === 0 && run.probe.value() === 0 ? [] : [`commits ${show(commits)}, the value ${run.probe.value()}`], `${part.name}, → then Home, ${consumer}`);
    });
  }
