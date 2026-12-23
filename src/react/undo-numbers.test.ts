// Angle, Pair (linked) and ValueRange, their gestures under every kind of consumer (consumers.test-helper.ts), outside
// and inside <HoldCommits>: one commit, one step of history, the end the same as under a consumer of commits only, undo
// back exactly to where it began (both numbers of a pair and of a range); Esc cancels.
import { dom, key } from './dom.test-helper.ts';
import { frame, useTestClock, wait } from './clock.test-helper.ts';
import { cleanup, mountTree } from './render.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, type ComponentType, type ReactNode } from 'react';
import { Angle } from './angle.ts';
import { CONSUMERS, holds, inHold, judge, judgeTwo, pageSets, settle, typeInto, within, type Consumer, type Probe } from './consumers.test-helper.ts';
import { dialOf, drag, escape, laneOf, mountPart, press, round, twice, type Point, type Tree } from './numbers.test-helper.ts';
import { Pair } from './pair.ts';
import type { Two } from './two-numbers.ts';
import type { Commit } from './types.ts';
import { Value } from './value.ts';
import { ValueRange } from './value-range.ts';

useTestClock();
afterEach(() => {
  cleanup();
  within.held = false;
  dom.document.documentElement.removeAttribute('data-density');
});

type Start = number | Two;
type Part = { name: string; part: ComponentType<never>; start: Start; spec: object; fresh: Start; drawn: (t: Tree) => string; expected: RegExp; reset: (t: Tree) => Element };
const ANGLE: Part = {
  name: 'Angle',
  part: Angle as ComponentType<never>,
  start: 20,
  spec: { label: 'Turn', resetValue: 0 },
  fresh: 77,
  drawn: (t) => `${t.q<HTMLInputElement>('input').value} ${t.q('.pu-angle__needle').style.transform}`,
  expected: /^77 rotate\(77deg\)$/,
  reset: (t) => dialOf(t),
};
const letter = (t: Tree, i: number): Element => t.host.querySelectorAll('.pu-value__prefix')[i]!;
const input = (t: Tree, i = 0): HTMLInputElement => t.host.querySelectorAll('input')[i]!;
const PAIR: Part = {
  name: 'Pair',
  part: Pair as ComponentType<never>,
  start: [1080, 1350],
  spec: { label: 'Size', linked: true, onLink: () => {}, sides: [{ label: 'Width', prefix: 'W', step: 1, min: 1, resetValue: 500 }, { label: 'Height', prefix: 'H', step: 1, min: 1, max: 4000, resetValue: 500 }] },
  fresh: [300, 700],
  drawn: (t) => `${input(t, 0).value} ${input(t, 1).value}`,
  expected: /^300 700$/,
  reset: (t) => letter(t, 0),
};
const RANGE: Part = {
  name: 'ValueRange',
  part: ValueRange as ComponentType<never>,
  start: [0.2, 0.5],
  spec: { label: 'Levels', min: 0, max: 1, step: 0.01, resetValue: [0, 1] },
  fresh: [0.4, 0.6],
  drawn: (t) => ['from', 'to'].map((name) => t.q('.pu-range__lane').style.getPropertyValue(`--pu-range-${name}`)).join(' '),
  expected: /^0\.4 0\.6$/,
  reset: (t) => t.q('.pu-range__groove'),
};

const across = (from: number, to: number): Point[] => Array.from({ length: 5 }, (_, i) => [from + ((to - from) * i) / 4, 10] as Point);
const circle = (from: number, to: number): Point[] => Array.from({ length: 6 }, (_, i) => round(from + ((to - from) * i) / 5));
const end = (t: Tree, i: number): Element => {
  laneOf(t);
  return t.host.querySelectorAll('.pu-range__end')[i]!;
};
const span = (t: Tree): Element => {
  laneOf(t);
  return t.q('.pu-range__span');
};

type Case = { of: Part; gesture: string; cancel?: boolean; reference?: Start; run: (p: Probe<Start>, t: Tree) => Promise<void> };
const tick = (p: Probe<Start>) => ({ tick: () => p.tick() });
const CASES: Case[] = [
  { of: ANGLE, gesture: 'a quarter turn', reference: 110, run: (p, t) => drag(dialOf(t), circle(0, 90), tick(p)) },
  { of: ANGLE, gesture: 'a turn past 180', reference: -140, run: (p, t) => drag(dialOf(t), circle(0, 200), tick(p)) },
  { of: ANGLE, gesture: 'a turn, ⇧ pressed in the middle', run: (p, t) => drag(dialOf(t), circle(0, 90), { ...tick(p), keys: [{}, {}, { shiftKey: true }, { shiftKey: true }, { shiftKey: true }] }) },
  { of: ANGLE, gesture: 'a turn, ⌥ pressed in the middle', run: (p, t) => drag(dialOf(t), circle(0, 90), { ...tick(p), keys: [{}, {}, { altKey: true }, { altKey: true }, { altKey: true }] }) },
  { of: ANGLE, gesture: '↑ held on the dial', reference: 24, run: (_p, t) => press(dialOf(t), 'ArrowUp', 3) },
  {
    of: ANGLE,
    gesture: 'typed 0.25turn ↵',
    reference: 90,
    run: async (_p, t) => {
      await act(async () => input(t).focus());
      await typeInto(input(t), '0.25turn');
      await press(input(t), 'Enter');
    },
  },
  {
    of: ANGLE,
    gesture: 'a turn, then Esc',
    cancel: true,
    run: async (p, t) => {
      await drag(dialOf(t), circle(0, 90), { ...tick(p), release: false });
      await escape();
    },
  },
  { of: ANGLE, gesture: 'a double press (reset)', reference: 0, run: (_p, t) => twice(dialOf(t)) },
  { of: PAIR, gesture: 'the width scrubbed', reference: [980, 1225], run: (p, t) => drag(letter(t, 0), across(500, 300), tick(p)) },
  { of: PAIR, gesture: 'the height scrubbed', reference: [960, 1200], run: (p, t) => drag(letter(t, 1), across(500, 200), tick(p)) },
  { of: PAIR, gesture: 'the width scrubbed, ⇧ in the middle', run: (p, t) => drag(letter(t, 0), across(500, 560), { ...tick(p), keys: [{}, { shiftKey: true }, { shiftKey: true }, { shiftKey: true }] }) },
  {
    of: PAIR,
    gesture: 'the width typed ↵',
    reference: [540, 675],
    run: async (_p, t) => {
      await act(async () => input(t).focus());
      await typeInto(input(t), '/2');
      await press(input(t), 'Enter');
    },
  },
  {
    of: PAIR,
    gesture: 'the height stepped by ↑ held, then left',
    run: async (_p, t) => {
      await act(async () => input(t, 1).focus());
      await press(input(t, 1), 'ArrowUp', 5);
      await act(async () => input(t, 1).blur());
    },
  },
  {
    of: PAIR,
    gesture: 'the height scrubbed, then Esc',
    cancel: true,
    run: async (p, t) => {
      await drag(letter(t, 1), across(500, 300), { ...tick(p), release: false });
      await escape();
    },
  },
  { of: PAIR, gesture: 'a double press on W (reset)', reference: [500, 625], run: (_p, t) => twice(letter(t, 0)) },
  { of: RANGE, gesture: 'from dragged', reference: [0.3, 0.5], run: (p, t) => drag(end(t, 0), across(100, 120), tick(p)) },
  { of: RANGE, gesture: 'to dragged past from', reference: [0.2, 0.2], run: (p, t) => drag(end(t, 1), across(180, 60), tick(p)) },
  { of: RANGE, gesture: 'the span dragged', reference: [0.4, 0.7], run: (p, t) => drag(span(t), across(100, 140), tick(p)) },
  { of: RANGE, gesture: 'the span dragged, ⌥ in the middle', run: (p, t) => drag(span(t), across(100, 140), { ...tick(p), keys: [{}, { altKey: true }, { altKey: true }, { altKey: true }] }) },
  { of: RANGE, gesture: '→ held on to', reference: [0.2, 0.54], run: (_p, t) => press(end(t, 1), 'ArrowRight', 3) },
  {
    of: RANGE,
    gesture: 'the span dragged, then Esc',
    cancel: true,
    run: async (p, t) => {
      await drag(span(t), across(100, 140), { ...tick(p), release: false });
      await escape();
    },
  },
  { of: RANGE, gesture: 'a double press on the track (reset)', reference: [0, 1], run: (_p, t) => twice(t.q('.pu-range__groove')) },
];

const mount = (of: Part, consumer: Consumer) => mountPart<Start, object>(of.part as unknown as ComponentType<object>, consumer, of.start, of.spec);

for (const held of [false, true])
  for (const c of CASES) {
    const reference: { end: Start | undefined } = { end: c.reference };
    for (const consumer of CONSUMERS)
      test(`${c.of.name}, ${c.gesture}, under ${consumer}${held ? ', inside <HoldCommits>' : ''}`, async () => {
        within.held = held;
        const { probe, t } = mount(c.of, consumer);
        await c.run(probe, t);
        if (consumer === 'C' && reference.end === undefined) reference.end = probe.commits.at(-1)?.value;
        holds(await judge(probe, { ...(reference.end === undefined ? {} : { reference: reference.end }), cancelled: Boolean(c.cancel) }), `${c.of.name}, ${c.gesture}, ${consumer}`);
        const faults = await pageSets(probe, c.of.fresh, () => c.of.drawn(t), c.of.expected, () => twice(c.of.reset(t)));
        holds(faults, `${c.of.name}, ${c.gesture}, ${consumer}, then the page sets a value`);
      });
  }

// The same with two gestures in a row; inside <HoldCommits> the second begins before the first's commit has come back.
const TWICE: [Part, string, (t: Tree) => Promise<void>, (t: Tree) => Promise<void>][] = [
  [ANGLE, 'a turn, then ↑ on the dial', (t) => drag(dialOf(t), circle(0, 90)), (t) => press(dialOf(t), 'ArrowUp', 1)],
  [ANGLE, 'two turns', (t) => drag(dialOf(t), circle(0, 90)), (t) => drag(dialOf(t), circle(0, -30))],
  [PAIR, 'the width, then the height', (t) => drag(letter(t, 0), across(500, 300)), (t) => drag(letter(t, 1), across(500, 440))],
  [RANGE, 'from, then to', (t) => drag(end(t, 0), across(100, 120)), (t) => drag(end(t, 1), across(100, 140))],
  [RANGE, 'to, then the span', (t) => drag(end(t, 1), across(100, 140)), (t) => drag(span(t), across(100, 120))],
];
for (const consumer of ['C', 'E', 'CL'] as const)
  for (const [which, what, first, second] of TWICE)
    test(`${which.name}, ${what}, under ${consumer}${consumer === 'CL' ? ' inside <HoldCommits>' : ''}: two steps, each undone exactly`, async () => {
      within.held = consumer === 'CL';
      const { probe, t } = mount(which, consumer);
      await first(t);
      await second(t);
      holds(await judgeTwo(probe), `${which.name}, ${what}, ${consumer}`);
    });

test('inside <HoldCommits>, a second gesture cancelled hands back what the application has, not the commit it has not taken', async () => {
  for (const which of [PAIR, RANGE]) {
    within.held = true;
    const { probe, t } = mount(which, 'CL');
    const on = which === PAIR ? letter(t, 0) : end(t, 0);
    await drag(on, across(100, 120));
    await drag(on, across(100, 110), { release: false });
    await escape();
    assert.deepEqual([probe.commits.length, probe.cancels], [1, [which.start]], which.name);
    await settle(probe);
    cleanup();
  }
});

test('inside <HoldCommits>, the first commit landing while a second gesture goes on: its cancel hands back that commit', async () => {
  for (const which of [ANGLE, PAIR, RANGE]) {
    within.held = true;
    const { probe, t } = mount(which, 'CL');
    const go = (release: boolean): Promise<void> =>
      which === ANGLE ? drag(dialOf(t), circle(0, 90), { release }) : drag(which === PAIR ? letter(t, 0) : end(t, 0), across(100, 120), { release });
    await go(true);
    await go(false);
    await settle(probe);
    await escape();
    assert.deepEqual([probe.commits.length, probe.cancels], [1, [probe.commits[0]!.value]], which.name);
    cleanup();
  }
});

test('an application that refuses: the part goes back to what it is given, both numbers of it', async () => {
  for (const which of [ANGLE, PAIR, RANGE])
    for (const [consumer, held] of [['R=', false], ['R0', true], ['R=', true]] as const) {
      within.held = held;
      const { probe, t } = mount(which, consumer);
      const before = which.drawn(t);
      await (which === ANGLE ? drag(dialOf(t), circle(0, 90)) : drag(which === PAIR ? letter(t, 0) : end(t, 0), across(100, 140)));
      assert.equal(probe.commits.length, 1);
      // A silent refusal looks like a late store until the hold's bound; `false` is an answer at once.
      if (consumer === 'R=' && held) await wait(420);
      assert.equal(which.drawn(t), before, `${which.name} under ${consumer}${held ? ', held' : ''}`);
      cleanup();
    }
});

test('a step by the keys refused is taken back too: the ends stand where they are given', async () => {
  const { probe, t } = mount(RANGE, 'R=');
  await press(end(t, 1), 'ArrowRight', 5);
  assert.deepEqual([probe.commits.length, RANGE.drawn(t)], [1, '0.2 0.5']);
});

test('an application that rounds what it is given is drawn as it gives, and the next gesture begins there', async () => {
  const shape = (v: Start): Start => (typeof v === 'number' ? Math.round(v / 10) * 10 : ([Math.round(v[0] * 10) / 10, Math.round(v[1] * 10) / 10] as Two));
  for (const which of [ANGLE, RANGE]) {
    const { probe, t } = mount(which, 'T');
    probe.shape = shape;
    await (which === ANGLE ? drag(dialOf(t), circle(0, 57)) : drag(end(t, 0), across(100, 123)));
    assert.equal(probe.commits.length, 1);
    const given = probe.value();
    assert.equal(which.drawn(t), which === ANGLE ? `${given} rotate(${given}deg)` : (given as Two).join(' '));
    await (which === ANGLE ? press(dialOf(t), 'ArrowUp') : press(end(t, 1), 'ArrowUp'));
    assert.deepEqual(probe.commits[1]!.from, given);
    cleanup();
  }
});

test('one gesture, one end: a drag that comes back where it began is a cancel, a held key at its limit too', async () => {
  const angle = mount(ANGLE, 'C');
  await drag(dialOf(angle.t), [round(0), round(40), round(0)]);
  const range = mount(RANGE, 'C');
  await drag(range.t.host.querySelectorAll('.pu-range__end')[0]!, [[100, 10], [120, 10], [100, 10]]);
  await press(end(range.t, 0), 'Home');
  await act(async () => key(end(range.t, 0), 'keydown', 'ArrowLeft'));
  await act(async () => key(end(range.t, 0), 'keyup', 'ArrowLeft'));
  assert.deepEqual([angle.probe.commits.length, angle.probe.cancels.length], [0, 1]);
  assert.deepEqual([range.probe.commits.length, range.probe.cancels.length], [1, 2]);
});

// --------------------------------------------------------------------------- a commit refused, the next gesture begun

const VALUE: Part = {
  name: 'Value',
  part: Value as ComponentType<never>,
  start: 4,
  spec: { label: 'Width', prefix: 'W', step: 1, resetValue: 0, min: 0, max: 999 },
  fresh: 77,
  drawn: (t) => input(t).value,
  expected: /^77$/,
  reset: (t) => letter(t, 0),
};
const LOOSE: Part = { ...PAIR, name: 'Pair, not linked', spec: { ...PAIR.spec, linked: false } };
const held = (el: Element, name: string): Promise<void> => press(el, name, 2, {}, false);
const stepped = async (t: Tree, i = 0): Promise<void> => {
  await act(async () => input(t, i).focus());
  await held(input(t, i), 'ArrowUp');
};
/** ↑ until the application has drawn it, then as many ↓ while it has not. */
const upAndDown = async (t: Tree, tick: () => void): Promise<void> => {
  await held(dialOf(t), 'ArrowUp');
  for (let i = 0; i < 2; i += 1) await act(async () => tick());
  await held(dialOf(t), 'ArrowDown');
};
const typedIn = async (t: Tree, text: string): Promise<void> => {
  await act(async () => input(t).focus());
  await typeInto(input(t), text);
};
type Handover = { of: Part; what: string; first: (t: Tree, tick: () => void) => Promise<void>; second: (t: Tree, tick: () => void) => Promise<void>; /** The first is over with no commit. */ cancelled?: true };
const scrubbed = (i: number) => (t: Tree, tick: () => void): Promise<void> => drag(letter(t, i), across(500, 440), { pointerId: 2, tick });
const dragged = (i: number) => (t: Tree, tick: () => void): Promise<void> => drag(end(t, i), across(100, 60), { pointerId: 2, tick });
const HANDOVERS: Handover[] = [
  ...[PAIR, LOOSE].flatMap((of): Handover[] => [
    { of, what: '↑ held on the width, then the height scrubbed', first: (t) => stepped(t), second: scrubbed(1) },
    { of, what: '↑ held on the height, then the width scrubbed', first: (t) => stepped(t, 1), second: scrubbed(0) },
    { of, what: 'the width typed, then the height scrubbed', first: (t) => typedIn(t, '/2'), second: scrubbed(1) },
    { of, what: '↑ held on the width, then its own letter scrubbed', first: (t) => stepped(t), second: scrubbed(0) },
    { of, what: 'the width scrubbed by one pointer, the height by another', first: (t) => drag(letter(t, 0), across(500, 540), { release: false }), second: scrubbed(1), cancelled: true },
  ]),
  { of: RANGE, what: '→ held on to, then from dragged', first: (t) => held(end(t, 1), 'ArrowRight'), second: dragged(0) },
  { of: RANGE, what: '→ held on from, then to dragged', first: (t) => held(end(t, 0), 'ArrowRight'), second: dragged(1) },
  { of: RANGE, what: '→ held on to, then the span dragged', first: (t) => held(end(t, 1), 'ArrowRight'), second: (t, tick) => drag(span(t), across(100, 120), { pointerId: 2, tick }) },
  { of: RANGE, what: '→ held on to, then to dragged', first: (t) => held(end(t, 1), 'ArrowRight'), second: dragged(1) },
  { of: RANGE, what: 'from dragged by one pointer, to by another', first: (t) => drag(end(t, 0), across(100, 120), { release: false }), second: dragged(1), cancelled: true },
  { of: ANGLE, what: '↑ held on the dial, then the dial turned', first: (t) => held(dialOf(t), 'ArrowUp'), second: (t, tick) => drag(dialOf(t), circle(0, 90), { pointerId: 2, tick }) },
  { of: ANGLE, what: '↑ and ↓ held on the dial, back where they began, then the dial turned', first: upAndDown, second: (t, tick) => drag(dialOf(t), circle(0, 90), { pointerId: 2, tick }), cancelled: true },
  { of: ANGLE, what: 'typed, then the dial turned', first: (t) => typedIn(t, '55'), second: (t, tick) => drag(dialOf(t), circle(0, 90), { pointerId: 2, tick }) },
  { of: VALUE, what: '↑ held, then its letter scrubbed', first: (t) => stepped(t), second: (t, tick) => drag(letter(t, 0), across(500, 540), { pointerId: 2, tick }) },
  { of: VALUE, what: 'typed, then its letter scrubbed', first: (t) => typedIn(t, '55'), second: (t, tick) => drag(letter(t, 0), across(500, 540), { pointerId: 2, tick }) },
  { of: VALUE, what: 'typed, ↵, then ↑', first: async (t) => (await typedIn(t, '55'), press(input(t), 'Enter')), second: async (t) => (await stepped(t), act(async () => input(t).blur())) },
];
/** The part in an application that answers `false` to the first commit, and puts back what its inputs had drawn. */
function refusing(of: Part): { part: Part; refused: Commit<Start>[] } {
  const refused: Commit<Start>[] = [];
  type Events = { onInput(v: Start, gesture: string): void; onCommit(c: Commit<Start>): unknown };
  const part = (props: Events): ReactNode => {
    const onCommit = (c: Commit<Start>): unknown => {
      if (refused.length) return props.onCommit(c);
      refused.push(c);
      props.onInput(c.from, c.gesture);
      return false;
    };
    return h(of.part, { ...props, onCommit } as never);
  };
  return { part: { ...of, part: part as unknown as ComponentType<never> }, refused };
}

for (const inside of [false, true])
  for (const { of, what, first, second, cancelled } of HANDOVERS)
    test(`${of.name}, ${what}: refused, the first is not carried on: the second begins where the value stands, and is undone exactly${inside ? ', inside <HoldCommits>' : ''}`, async () => {
      within.held = inside;
      // What the second does by itself.
      const alone = mount(of, 'C');
      await second(alone.t, () => {});
      const end = alone.probe.commits[0]!.value;
      cleanup();
      for (const consumer of [...CONSUMERS, ...(inside ? (['CL'] as const) : [])]) {
        const { part, refused } = refusing(of);
        const { probe, t } = mount(part, consumer);
        await first(t, () => probe.tick());
        // Refused by the second's first act; one that a drag cancels is refused nothing.
        if (cancelled) refused.push({} as never);
        await second(t, () => probe.tick());
        await settle(probe);
        if (!cancelled) assert.deepEqual([refused.length, refused[0]!.from], [1, of.start], consumer);
        assert.equal(JSON.stringify(probe.commits.map((c) => [c.from, c.value])), JSON.stringify([[of.start, end]]), consumer);
        holds(await judge(probe, { reference: end }), consumer);
        cleanup();
      }
    });

test('a number the part keeps itself has moved, whatever the application answers: the next gesture begins where it stands', async () => {
  for (const inside of [false, true])
    for (const { of, what, first, second, cancelled } of HANDOVERS) {
      if (cancelled) continue;
      within.held = inside;
      const commits: Commit<Start>[] = [];
      const t = mountTree(inHold(h(of.part, { ...of.spec, defaultValue: of.start, onCommit: (c: Commit<Start>) => (commits.push(c), false) } as never)));
      await first(t, () => {});
      await second(t, () => {});
      assert.deepEqual([commits.length, commits[0]!.from, commits[1]!.from], [2, of.start, commits[0]!.value], `${of.name}, ${what}`);
      cleanup();
    }
});

test('a linked number that followed is said once it has moved, and not when the application refused it', async () => {
  const said = (): string => dom.document.querySelector('[data-pop-ui-announcer]')?.textContent ?? '';
  for (const consumer of ['R0', 'C'] as const) {
    const { t } = mount(PAIR, consumer);
    await typedIn(t, '/2');
    await press(input(t), 'Enter');
    await frame();
    assert.equal(/675/.test(said()), consumer === 'C', `${consumer}: ${said()}`);
    cleanup();
  }
});
