// Focus's gestures under every kind of consumer (consumers.test-helper.ts), outside and inside <HoldCommits>: the point,
// a corner, the crop's body, the keys, the numbers under it. One commit of the whole value, one step of history, the end
// the same as under a consumer of commits only, undo back exactly to where it began; Esc cancels.
import { dom, key, pointer } from './dom.test-helper.ts';
import { frame, useTestClock } from './clock.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, type ReactNode } from 'react';
import { CONSUMERS, holds, inHold, judge, judgeTwo, newProbe, pageSets, typeInto, useConsumer, within, type Probe } from './consumers.test-helper.ts';
import { down, drag, lay, mountFocus, move, press, RATIO, START, up } from './focus.test-helper.ts';
import type { FocusValue } from './focus-point-math.ts';
import { Focus } from './focus-point.ts';
import { Popover } from './popover.ts';
import { cleanup, mount } from './render.test-helper.ts';

useTestClock();
let unlay = lay();
afterEach(() => {
  cleanup();
  within.held = false;
  unlay();
  unlay = lay();
});

type Mounted = ReturnType<typeof mountFocus>;
type Case = { gesture: string; cancelled?: boolean; reference?: FocusValue; run: (p: Probe<FocusValue>, s: Mounted) => Promise<void> };
const tick = (p: Probe<FocusValue>) => ({ tick: () => p.tick() });
const C = START.crop!;
const CASES: Case[] = [
  { gesture: 'the point dragged', reference: { ...START, x: 0.6, y: 0.54 }, run: (p, s) => drag(s.point(), [[10, 10], [30, 14], [50, 20]], tick(p)) },
  { gesture: 'the point dragged out of the crop', reference: { ...START, x: 0.8, y: 0.2 }, run: (p, s) => drag(s.point(), [[10, 10], [100, -40], [390, -240]], tick(p)) },
  { gesture: 'a corner dragged', reference: { ...START, crop: { ...C, left: 0.3, top: 0.24 } }, run: (p, s) => drag(s.corner(0), [[10, 10], [30, 14], [50, 20]], tick(p)) },
  { gesture: 'a corner dragged past the point', reference: { x: 0.7, y: 0.5, crop: { ...C, left: 0.7 } }, run: (p, s) => drag(s.corner(0), [[10, 10], [110, 10], [310, 10]], tick(p)) },
  { gesture: 'the crop dragged whole', reference: { x: 0.5, y: 0.5, crop: { left: 0.3, top: 0.24, right: 0.9, bottom: 0.84 } }, run: (p, s) => drag(s.body(), [[100, 100], [120, 104], [140, 110]], tick(p)) },
  { gesture: '→ held on the point', reference: { ...START, x: 0.54 }, run: (_p, s) => press(s.point(), 'ArrowRight', 3) },
  { gesture: '⌥ ↓ on a corner', reference: { ...START, crop: { ...C, bottom: 0.801 } }, run: (_p, s) => press(s.corner(2), 'ArrowDown', 0, { altKey: true }) },
  { gesture: '⇧ → on the body', reference: { ...START, crop: { ...C, left: 0.3, right: 0.9 } }, run: (_p, s) => press(s.body(), 'ArrowRight', 0, { shiftKey: true }) },
  {
    gesture: 'a number typed',
    reference: { ...START, x: 0.7 },
    run: async (_p, s) => {
      await act(async () => s.field(0).focus());
      await typeInto(s.field(0), '70');
      await act(async () => key(s.field(0), 'keydown', 'Enter'));
    },
  },
  { gesture: 'a number scrubbed', reference: { ...START, crop: { ...C, left: 0.3 } }, run: (p, s) => drag(s.letter(2), [[10, 10], [20, 10], [30, 10]], tick(p)) },
  {
    gesture: 'a number stepped by ↑ until its field is left',
    reference: { ...START, crop: { ...C, bottom: 0.82 } },
    run: async (_p, s) => {
      await act(async () => s.field(5).focus());
      await press(s.field(5), 'ArrowUp', 1);
      await act(async () => s.field(5).blur());
    },
  },
  { gesture: 'a number reset by a double click on its letter', reference: { ...START, crop: { ...C, left: 0 } }, run: async (_p, s) => act(async () => void s.letter(2).dispatchEvent(new dom.MouseEvent('dblclick', { bubbles: true }))) },
  ...(['point', 'body', 'corner'] as const).map(
    (what): Case => ({
      gesture: `the ${what} dragged, then Esc`,
      cancelled: true,
      run: async (p, s) => {
        const el = what === 'corner' ? s.corner(2) : s[what]();
        await drag(el, [[10, 10], [30, 10], [50, 10]], { ...tick(p), release: false });
        await act(async () => key(dom.document.body, 'keydown', 'Escape'));
      },
    }),
  ),
  {
    gesture: '→ held on the body, then Esc, its repeats, its release',
    cancelled: true,
    run: async (_p, s) => {
      await press(s.body(), 'ArrowRight', 2, {}, false);
      await act(async () => key(s.body(), 'keydown', 'Escape'));
      await act(async () => key(s.body(), 'keydown', 'ArrowRight', { repeat: true }));
      await act(async () => key(s.body(), 'keyup', 'ArrowRight'));
    },
  },
];

for (const held of [false, true])
  for (const c of CASES)
    for (const consumer of CONSUMERS)
      test(`Focus${held ? ', inside <HoldCommits>' : ''}, ${c.gesture}, under ${consumer}`, async () => {
        within.held = held;
        const s = mountFocus(consumer);
        await c.run(s.probe, s);
        const what = `Focus, ${c.gesture}, ${consumer}`;
        holds(await judge(s.probe, { cancelled: Boolean(c.cancelled), reference: c.reference }), what);
        // Then the page sets a value of its own: drawn at once, and the next gesture (→ on the point) begins from it.
        holds(await pageSets(s.probe, { x: 0.25, y: 0.75, crop: null }, () => `${s.point().style.left} ${s.point().style.top} ${s.body().hidden} ${s.field(0).value}`, /^25% 75% true 25$/, () => press(s.point(), 'ArrowRight')), `${what}, then the page sets a value`);
      });

const TWO: { first: string; second: string; run: ((s: Mounted) => Promise<void>)[] }[] = [
  { first: 'the point dragged', second: 'the point dragged again', run: [(s) => drag(s.point(), [[10, 10], [30, 10], [50, 10]]), (s) => drag(s.point(), [[50, 10], [70, 10], [90, 20]])] },
  { first: 'the crop dragged', second: '↓ on a corner', run: [(s) => drag(s.body(), [[10, 10], [30, 10], [50, 10]]), (s) => press(s.corner(1), 'ArrowDown', 1)] },
  { first: '→ on the body', second: 'the point dragged', run: [(s) => press(s.body(), 'ArrowRight', 2), (s) => drag(s.point(), [[10, 10], [30, 10], [50, 10]])] },
  { first: 'a number scrubbed', second: 'its corner dragged', run: [(s) => drag(s.letter(2), [[10, 10], [20, 10], [30, 10]]), (s) => drag(s.corner(0), [[10, 10], [30, 10], [50, 10]])] },
  { first: 'a corner dragged', second: 'its number scrubbed', run: [(s) => drag(s.corner(0), [[10, 10], [30, 10], [50, 10]]), (s) => drag(s.letter(2), [[10, 10], [20, 10], [30, 10]])] },
];
for (const two of TWO)
  test(`Focus, inside <HoldCommits>, a store of commits late: ${two.first}, then at once ${two.second}: each begins where the last ended`, async () => {
    within.held = true;
    const s = mountFocus('CL');
    for (const run of two.run) await run(s);
    holds(await judgeTwo(s.probe), `${two.first}, ${two.second}`);
  });

test('Focus: an application that refuses a commit is drawn as it stands, at once, the numbers too', async () => {
  for (const consumer of ['R0', 'R='] as const) {
    const s = mountFocus(consumer);
    await drag(s.point(), [[10, 10], [30, 10], [50, 10]]);
    await drag(s.letter(2), [[10, 10], [20, 10], [30, 10]]);
    const drawn = [s.point().style.left, s.corner(0).style.left, s.field(0).value, s.field(2).value].join(' ');
    if (drawn !== '50% 20% 50 20') throw new Error(`${consumer}: ${drawn}`);
    cleanup();
  }
});

test('Focus, inside <HoldCommits>: a drag answered false, then at once another: it begins where the point stands', async () => {
  within.held = true;
  const s = mountFocus('R0');
  await drag(s.point(), [[10, 10], [30, 10], [50, 10]]);
  await drag(s.point(), [[10, 10], [30, 10], [50, 10]]);
  assert.deepEqual(s.probe.commits.map((c) => [c.from.x, c.value.x]), [[0.5, 0.6], [0.5, 0.6]]);
});

test('Focus, inside <HoldCommits> and outside: a gesture the application refused, ended by another: that one begins from what the application holds, not from what it refused', async () => {
  for (const held of [false, true])
    for (const consumer of ['R0', 'C'] as const) {
      within.held = held;
      const s = mountFocus(consumer);
      const what = `${consumer}${held ? ', held' : ''}`;
      await down(s.point(), [10, 10], { pointerId: 1 });
      await move(s.point(), [50, 10], { pointerId: 1 });
      // The scrub's first input ends the drag, whose commit is answered there and then.
      await drag(s.letter(2), [[10, 10], [20, 10], [30, 10]], { pointerId: 2 });
      await up(s.point(), [50, 10], { pointerId: 1 });
      const [first, second] = s.probe.commits;
      assert.equal(s.probe.commits.length, 2, what);
      assert.equal(first!.value.x, 0.6, what);
      const from = consumer === 'R0' ? START : first!.value;
      assert.deepEqual(second!.from, from, what);
      assert.deepEqual(second!.value, { ...from, crop: { ...C, left: 0.3 } }, what);
      cleanup();
    }
});

test('Focus: a number stepped or typed, then at once another gesture: it begins where the number was left, or where the application has it when it answered false', async () => {
  const stepped = (i: number) => async (s: Mounted): Promise<void> => (await act(async () => s.field(i).focus()), press(s.field(i), 'ArrowUp', 0, {}, false));
  const typed = (i: number, text: string) => async (s: Mounted): Promise<void> => (await act(async () => s.field(i).focus()), typeInto(s.field(i), text));
  const by20 = { pointerId: 2 };
  const along = [[10, 10], [20, 10], [30, 10]] as const;
  const scrubbed = (i: number) => (s: Mounted): Promise<void> => drag(s.letter(i), along, { ...by20, ...tick(s.probe) });
  const CASES: { what: string; first: (s: Mounted) => Promise<void>; second: (s: Mounted) => Promise<void>; left: FocusValue; then: (from: FocusValue) => FocusValue }[] = [
    { what: '↑ held in X, then Y scrubbed', first: stepped(0), second: scrubbed(1), left: { ...START, x: 0.51 }, then: (v) => ({ ...v, y: 0.6 }) },
    { what: 'X typed, then Y scrubbed', first: typed(0, '70'), second: scrubbed(1), left: { ...START, x: 0.7 }, then: (v) => ({ ...v, y: 0.6 }) },
    { what: 'X typed, then the crop’s left scrubbed', first: typed(0, '70'), second: scrubbed(2), left: { ...START, x: 0.7 }, then: (v) => ({ ...v, crop: { ...C, left: 0.3 } }) },
    { what: 'Y typed, then the point dragged', first: typed(1, '70'), second: (s) => drag(s.point(), [[10, 10], [30, 10], [50, 10]], { ...by20, ...tick(s.probe) }), left: { ...START, y: 0.7 }, then: (v) => ({ ...v, x: 0.6 }) },
    { what: 'the crop’s left typed, then its right corner dragged', first: typed(2, '30'), second: (s) => drag(s.corner(2), [[10, 10], [20, 10], [30, 10]], { ...by20, ...tick(s.probe) }), left: { ...START, crop: { ...C, left: 0.3 } }, then: (v) => ({ ...v, crop: { ...v.crop!, right: 0.85 } }) },
  ];
  for (const held of [false, true])
    for (const { what, first, second, left, then } of CASES)
      for (const consumer of ['C', 'E', 'E″', 'R0', ...(held ? (['N'] as const) : [])] as const) {
        within.held = held;
        const s = mountFocus(consumer);
        await first(s);
        await second(s);
        const from = consumer === 'R0' ? START : left;
        assert.deepEqual(s.probe.commits.map((c) => [c.from, c.value]), [[START, left], [from, then(from)]], `${what}, ${consumer}${held ? ', held' : ''}`);
        cleanup();
      }
});

test('Focus in a popover, inside <HoldCommits> and outside: a number typed or stepped, then a press outside: one commit, as the field is left', async () => {
  function InPopover({ probe }: { probe: Probe<FocusValue> }): ReactNode {
    const c = useConsumer(probe);
    return h(Popover, { label: 'Picture', defaultOpen: true, trigger: h('button', { type: 'button' }), children: h(Focus, { picture: null, ratio: RATIO, ...c }) });
  }
  for (const held of [false, true])
    for (const how of ['typed', 'stepped'] as const)
      for (const consumer of CONSUMERS) {
        within.held = held;
        const probe = newProbe<FocusValue>(consumer, START);
        mount(inHold(h(InPopover, { probe })));
        const field = dom.document.querySelectorAll<HTMLInputElement>('.pu-popover input')[2]!;
        await act(async () => field.focus());
        if (how === 'typed') await typeInto(field, '21');
        else await press(field, 'ArrowUp');
        await act(async () => pointer(dom.document.body, 'pointerdown', 5));
        await frame();
        assert.ok(dom.document.querySelector('.pu-popover') === null, 'it closes');
        holds(await judge(probe, { reference: { ...START, crop: { ...C, left: 0.21 } } }), `${how}, ${consumer}${held ? ', held' : ''}`);
        cleanup();
      }
});
