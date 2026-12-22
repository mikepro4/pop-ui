// StaggerPad's gestures under every kind of consumer (consumers.test-helper.ts): a bar pulled and walked, the pace on
// its square, the order and another random one, the gap, the strip of curves, the menu, a paste, and the gap's Dial
// under a finger. One commit of the whole stagger, one step of history, the end the same as under a consumer of commits
// only, undo back exactly to where it began; Esc cancels.
import { dom, key, pointer } from './dom.test-helper.ts';
import { frame, useTestClock } from './clock.test-helper.ts';
import { cleanup, fire, rightClick } from './render.test-helper.ts';
import { afterEach, test, beforeEach, after, before, mock } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h } from 'react';
import { staggerStarts, type Stagger } from '../time/stagger.ts';
import { CONSUMERS, holds, judge, judgeTwo, pageSets, settle, typeInto, within, type Consumer, type Probe } from './consumers.test-helper.ts';
import { HoldCommits } from './commit-hold.ts';
import { mountStagger, readBars } from './motion.test-helper.ts';
import { drag, press, twice } from './numbers.test-helper.ts';

// The tests of a late store's commits held (CL, a refusal, a false answer) stand inside <HoldCommits>, by their names;
// every other test is outside it, as an application is by default.
beforeEach((t) => {
  within.held = /\(CL\)|under CL|answered false|inside <HoldCommits>/.test(t.name);
});

// Time is the file's own (see undo-ease.test.ts), and so is chance: another random order is the same one every time.
useTestClock();
before(() => {
  mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  mock.method(Math, 'random', () => 0.4242);
});
after(() => {
  mock.timers.reset();
  mock.restoreAll();
});
afterEach(cleanup);

const START: Stagger = { gap: 0.05, order: 'forward', pace: 'cubic-bezier(0.4, 0.1, 0.6, 0.9)', seed: 3 };
type Pad = ReturnType<typeof mountStagger>;
const tick = (p: Probe<Stagger>) => ({ tick: () => p.tick() });
const FINGER = { pointerType: 'touch', pointerId: 2 };
/** The second of five pieces' row. */
const SECOND = 9;
/** Where the first handle of START's pace stands on the square. */
const HANDLE = [12 + 0.4 * 176, 150 - 12 - ((0.1 + 0.35) / 1.7) * 126] as const;
const over = (s: Pad, pick: number, type: 'pointerover' | 'pointerout'): void =>
  fire(s.picks()[pick]!, new dom.PointerEvent(type, { bubbles: true, pointerType: 'mouse', pointerId: 1, relatedTarget: dom.document.body }));
const line = (name: string): HTMLElement => [...dom.document.querySelectorAll<HTMLElement>('[role="menuitem"], [role="menuitemcheckbox"]')].find((el) => el.textContent!.startsWith(name))!;
const dial = (): HTMLElement => dom.document.querySelector('.pu-sheet .pu-dial')!;
const ruler = (): HTMLElement => dial().querySelector('.pu-dial__ruler')!;
const openDial = (s: Pad): Promise<void> => act(async () => s.t.q('.pu-value-row').click());

/** Time passing on the file's clock: a frame every 16 ms, and the timers due in that time. */
async function wait(ms: number): Promise<void> {
  for (let left = ms; left > 0; left -= 16) {
    await frame();
    await act(async () => mock.timers.tick(Math.min(16, left)));
  }
}

/** ↑ in the gap's field, as many times, then ↵ unless told not to. */
async function gapUp(s: Pad, times: number, enter = true): Promise<void> {
  await act(async () => s.gap().focus());
  for (let i = 0; i < times; i += 1) {
    await press(s.gap(), 'ArrowUp');
    await act(async () => s.probe.tick());
  }
  if (enter) await act(async () => key(s.gap(), 'keydown', 'Enter'));
}
const BAR = (s: Pad, more: object = {}): Promise<void> => drag(s.bars(), [[100, SECOND], [106, SECOND], [118, SECOND], [112, SECOND]], { ...tick(s.probe), ...more });

type Case = { gesture: string; start?: Stagger; touch?: boolean; cancel?: boolean; reference?: Stagger; run(s: Pad): Promise<void> };

const CASES: Case[] = [
  { gesture: 'a bar pulled', run: (s) => BAR(s) },
  {
    gesture: 'a bar pulled, then Esc',
    cancel: true,
    run: async (s) => {
      await BAR(s, { release: false });
      await act(async () => key(dom.document.body, 'keydown', 'Escape'));
      await act(async () => pointer(s.bars(), 'pointerup', 112, { y: SECOND }));
    },
  },
  { gesture: 'a bar pulled and brought back', cancel: true, run: (s) => drag(s.bars(), [[100, SECOND], [118, SECOND], [100, SECOND]], tick(s.probe)) },
  {
    gesture: 'a bar chosen and walked by ← held (3 repeats)',
    run: async (s) => {
      await drag(s.bars(), [[100, SECOND]]);
      await act(async () => key(s.bars(), 'keydown', 'ArrowRight', { altKey: true }));
      for (let i = 0; i < 3; i += 1) {
        await act(async () => key(s.bars(), 'keydown', 'ArrowRight', { altKey: true, repeat: true }));
        await act(async () => s.probe.tick());
      }
      await act(async () => key(s.bars(), 'keyup', 'ArrowRight'));
    },
  },
  {
    gesture: 'a bar walked, then Esc',
    cancel: true,
    run: async (s) => {
      await drag(s.bars(), [[100, SECOND]]);
      await press(s.bars(), 'ArrowRight', 2, { altKey: true }, false);
      await act(async () => key(s.bars(), 'keydown', 'Escape'));
      await act(async () => key(s.bars(), 'keyup', 'ArrowRight'));
    },
  },
  { gesture: 'a handle of the pace dragged', run: (s) => drag(s.square(), [HANDLE, [HANDLE[0] + 20, HANDLE[1] - 20], [HANDLE[0] + 33, HANDLE[1] - 41]], tick(s.probe)) },
  { gesture: 'a handle of the pace ↑ held (2 repeats)', run: (s) => press(s.handle(1), 'ArrowUp', 2) },
  {
    gesture: 'a number of the pace typed',
    reference: { ...START, pace: 'cubic-bezier(0.4, 0.1, 0.25, 0.9)' },
    run: async (s) => {
      const field = s.numbers()[2]!;
      await act(async () => field.focus());
      await typeInto(field, '0.25');
      await act(async () => key(field, 'keydown', 'Enter'));
    },
  },
  { gesture: 'the order pressed', reference: { ...START, order: 'ends' }, run: (s) => act(async () => s.order('Ends').click()) },
  {
    gesture: 'the order by → held (2 repeats)',
    reference: { ...START, order: 'ends' },
    run: async (s) => {
      await act(async () => key(s.order('Reading'), 'keydown', 'ArrowRight'));
      await act(async () => s.probe.tick());
      await act(async () => key(s.order('Backwards'), 'keydown', 'ArrowRight', { repeat: true }));
      await act(async () => key(s.order('Middle'), 'keydown', 'ArrowRight', { repeat: true }));
      await act(async () => key(s.order('Ends'), 'keyup', 'ArrowRight'));
    },
  },
  { gesture: 'another random order', start: { ...START, order: 'random' }, reference: { ...START, order: 'random', seed: 424200 }, run: (s) => act(async () => s.again()!.click()) },
  { gesture: 'the gap scrubbed', run: (s) => drag(s.gapName(), [[10, 10], [30, 10], [52, 10]], tick(s.probe)) },
  { gesture: 'the gap ↑ three times in its field, then ↵', reference: { ...START, gap: 0.065 }, run: (s) => gapUp(s, 3) },
  { gesture: 'the gap reset by a double click on its name', reference: { ...START, gap: 0.04 }, run: (s) => twice(s.gapName()) },
  {
    gesture: 'a curve of the strip rested on, then another pressed',
    reference: { ...START, pace: 'out' },
    run: async (s) => {
      over(s, 1, 'pointerover');
      await act(async () => s.probe.tick());
      over(s, 1, 'pointerout');
      over(s, 2, 'pointerover');
      await act(async () => s.picks()[2]!.click());
    },
  },
  {
    gesture: 'a curve of the strip rested on and left',
    cancel: true,
    run: async (s) => {
      over(s, 1, 'pointerover');
      await act(async () => s.probe.tick());
      over(s, 1, 'pointerout');
      await wait(200);
    },
  },
  {
    gesture: 'its menu: Slowing',
    reference: { ...START, pace: 'in' },
    run: async (s) => {
      rightClick(s.bars());
      await act(async () => line('Slowing').click());
    },
  },
  {
    gesture: 'its menu: Order, Random',
    reference: { ...START, order: 'random' },
    run: async (s) => {
      rightClick(s.square());
      await act(async () => line('Order').click());
      await act(async () => line('Random').click());
      await act(async () => key(dom.document.activeElement!, 'keydown', 'Escape'));
    },
  },
  {
    gesture: 'another stagger pasted by its keys',
    reference: { gap: 0.02, order: 'middle', pace: 'out' },
    run: async (s) => {
      const event = new dom.Event('paste', { bubbles: true, cancelable: true });
      Object.assign(event, { clipboardData: { getData: () => '{"gap":0.02,"order":"middle","pace":"out"}' } });
      await act(async () => key(s.bars(), 'keydown', 'v', { ctrlKey: true, metaKey: false }));
      fire(dom.document.body, event);
    },
  },
  // ---- under a finger
  { gesture: 'a bar pulled by a finger', touch: true, run: (s) => drag(s.bars(), [[100, SECOND], [112, SECOND], [130, SECOND]], { ...tick(s.probe), pointerType: 'touch' }) },
  { gesture: 'the gap’s Dial, its scale → held (3 repeats)', touch: true, run: async (s) => (await openDial(s), await press(ruler(), 'ArrowRight', 3)) },
  {
    gesture: 'the gap’s Dial, plus three times, then half a second',
    touch: true,
    run: async (s) => {
      await openDial(s);
      for (let i = 0; i < 3; i += 1) await act(async () => dial().querySelectorAll<HTMLButtonElement>('.pu-dial__step')[1]!.click());
      await wait(620);
    },
  },
  {
    gesture: 'a flick of the gap’s Dial, run out',
    touch: true,
    run: async (s) => {
      await openDial(s);
      await act(async () => pointer(ruler(), 'pointerdown', 600, FINGER));
      for (const x of [590, 570, 550, 530]) {
        await act(async () => {
          pointer(ruler(), 'pointermove', x, FINGER);
          await frame();
        });
        await act(async () => s.probe.tick());
      }
      await act(async () => pointer(ruler(), 'pointerup', 530, { ...FINGER, buttons: 0 }));
      for (let i = 0; i < 400 && dial().hasAttribute('data-running'); i += 1) {
        await frame();
        await act(async () => s.probe.tick());
      }
      await wait(20);
    },
  },
];

/** What the pad draws, whole. */
const whole = (s: Pad): string => {
  const bars = readBars(s.root());
  return [
    s.curve(),
    ...s.numbers().map((el) => el.value),
    ...bars.starts,
    bars.spread,
    s.root().dataset.order,
    s.t.host.querySelector('.pu-segmented__segment[aria-checked="true"]')?.textContent,
    s.t.host.querySelector<HTMLInputElement>('.pu-value-row input')?.value ?? s.t.host.querySelector('.pu-value-row__figure')?.textContent,
    s.read(),
    s.t.host.querySelector('.pu-easelibrary__pick[aria-pressed="true"]')?.getAttribute('aria-label'),
    Boolean(s.again()),
  ].join(' | ');
};

const OTHER: Stagger = { gap: 0.02, order: 'middle', pace: 'in' };
for (const c of CASES) {
  const reference: { end?: Stagger | undefined } = { end: c.reference };
  for (const consumer of CONSUMERS)
    test(`StaggerPad, ${c.gesture}, under ${consumer}`, async () => {
      dom.document.documentElement.setAttribute('data-os', 'other');
      const s = mountStagger(consumer, c.start ?? START, c.touch ? { touch: true } : {});
      await c.run(s);
      if (consumer === 'C' && reference.end === undefined) reference.end = s.probe.commits.at(-1)?.value;
      holds(await judge(s.probe, { reference: reference.end, cancelled: Boolean(c.cancel) }), `${c.gesture}, ${consumer}`);
      // Then the page sets a stagger of its own: drawn at once, and the next gesture begins from it.
      await act(async () => key(dom.document.body, 'keydown', 'Escape'));
      const third = `${(((staggerStarts(OTHER, 5)[2] ?? 0) / (0.04 + 0.6)) * 100).toFixed(3).replace(/\.?0+$/, '')}%`;
      const drawn = (): string => `${s.root().dataset.order} ${s.read()} ${s.bar(2).style.left} ${s.t.host.querySelector('.pu-easelibrary__pick[aria-pressed="true"]')?.getAttribute('aria-label')}`;
      holds(await pageSets(s.probe, OTHER, drawn, new RegExp(`^middle Spread 0\\.04 s · 5 pieces ${third} Slowing$`), () => drag(s.bars(), [[100, SECOND], [92, SECOND]], tick(s.probe))), `${c.gesture}, ${consumer}, then the page sets a stagger`);
    });
}

// Before a late store has applied the first gesture's commit, a second gesture begins where the first ended.

const SCRUB = (s: Pad): Promise<void> => drag(s.gapName(), [[10, 10], [40, 10]], tick(s.probe));
const TWO: [string, { touch?: boolean }, (s: Pad) => Promise<void>][] = [
  ['a bar pulled, then at once the gap scrubbed', {}, async (s) => (await BAR(s), await SCRUB(s))],
  ['the order pressed, then at once a bar pulled', {}, async (s) => (await act(async () => s.order('Backwards').click()), await BAR(s))],
  ['the gap ↑ twice in its field, then at once a handle dragged', {}, async (s) => (await gapUp(s, 2, false), await drag(s.square(), [HANDLE, [HANDLE[0] + 20, HANDLE[1] - 20]], tick(s.probe)))],
  [
    'a curve pressed in the strip, then at once a bar walked',
    {},
    async (s) => {
      await act(async () => s.picks()[1]!.click());
      await drag(s.bars(), [[100, SECOND]]);
      await press(s.bars(), 'ArrowRight', 1, { altKey: true });
    },
  ],
  ['a bar pulled, then at once another order', {}, async (s) => (await BAR(s), await act(async () => s.order('Ends').click()))],
];
for (const [what, more, run] of TWO)
  test(`StaggerPad: ${what}, the first commit not yet come back (CL): two steps, each its own`, async () => {
    const s = mountStagger('CL', START, more);
    await run(s);
    holds(await judgeTwo(s.probe), `${what}, CL`);
  });

test('StaggerPad under CL: from a commit until the store applies it, all that is drawn is the commit’s', async () => {
  for (const gesture of [BAR, SCRUB, (s: Pad) => act(async () => s.order('Middle').click())]) {
    const s = mountStagger('CL', START);
    const before = whole(s);
    await gesture(s);
    const atEnd = whole(s);
    assert.notEqual(atEnd, before);
    for (let i = 0; i < 4; i += 1) {
      await act(async () => s.probe.tick());
      assert.equal(whole(s), atEnd, `tick ${i + 1}`);
    }
    assert.deepEqual(s.probe.value(), s.probe.commits[0]!.value);
    cleanup();
  }
});

test('StaggerPad: a gesture answered false is drawn back at once, and leaves nothing of itself', async () => {
  dom.document.querySelector('[data-pop-ui-announcer]')?.replaceChildren();
  const s = mountStagger('R0', START);
  const before = whole(s);
  const GESTURES: [string, () => Promise<void>][] = [
    ['a bar', () => BAR(s)],
    ['its keys', async () => (await drag(s.bars(), [[100, SECOND]]), await press(s.bars(), 'ArrowRight', 1, { altKey: true }))],
    ['a handle', () => drag(s.square(), [HANDLE, [HANDLE[0] + 20, HANDLE[1] - 20]])],
    ['the order', () => act(async () => s.order('Ends').click())],
    ['the gap', () => SCRUB(s)],
    ['a curve of the strip', () => act(async () => s.picks()[1]!.click())],
  ];
  for (const [i, [what, gesture]] of GESTURES.entries()) {
    await gesture();
    assert.equal(whole(s), before, what);
    assert.equal(s.probe.commits.length, i + 1, what);
  }
  cleanup();
  const random = mountStagger('R0', { ...START, order: 'random' });
  const drawn = whole(random);
  await act(async () => random.again()!.click());
  assert.equal(random.probe.commits.length, 1);
  assert.equal(whole(random), drawn, 'another random order');
  assert.equal(dom.document.querySelector('[data-pop-ui-announcer]')?.textContent ?? '', '', 'and nothing is said of it');
});

test('StaggerPad inside a hold of its commits: what is changed with no input before it, answered false, is drawn as it was', async () => {
  const s = mountStagger('R0', START, { round: (page) => h(HoldCommits, { ms: 600_000 }, page) });
  const before = whole(s);
  const AT_ONCE: [string, () => Promise<void>][] = [
    ['the gap reset', () => twice(s.t.host.querySelector<HTMLElement>('.pu-value-row__name')!)],
    ['the order', () => act(async () => s.order('Ends').click())],
    ['a handle reset', () => twice(s.t.host.querySelector<HTMLElement>('.pu-bezierpad__handle')!)],
    ['a curve of the strip', () => act(async () => s.picks()[1]!.click())],
  ];
  for (const [i, [what, change]] of AT_ONCE.entries()) {
    await change();
    assert.equal(s.probe.commits.length, i + 1, what);
    assert.equal(whole(s), before, what);
  }
});

// After a gesture the pad draws what it is given, whatever the store did with it; inside <HoldCommits> a silent store's
// commit is drawn (the bound is put out of reach here). What is drawn is what a pad freshly given that stagger draws.
const EVERY: readonly Consumer[] = ['C', 'E', 'N', 'E′', 'E″', 'L', 'CL', 'T', 'R=', 'R0', 'R≠'];
for (const consumer of EVERY)
  for (const held of [false, true])
    test(`StaggerPad under ${consumer}, ${held ? 'in' : 'out'}side a hold of its commits: after each gesture it draws what it is given`, async () => {
      within.held = false;
      const s = mountStagger(consumer, START, held ? { round: (page) => h(HoldCommits, { ms: 600_000 }, page) } : {});
      s.probe.shape = (v) => ({ ...v, most: 0.11 });
      const silent = held && (consumer === 'R=' || consumer === 'N');
      const seen: [string, Stagger][] = [];
      const GESTURES = [() => BAR(s), () => gapUp(s, 2), () => act(async () => s.order('Middle').click()), () => act(async () => s.picks()[2]!.click())];
      for (const gesture of GESTURES) {
        await gesture();
        await settle(s.probe);
        await frame();
        seen.push([whole(s), silent ? s.probe.commits.at(-1)!.value : s.probe.value()]);
      }
      assert.equal(s.probe.commits.length, GESTURES.length, 'one commit a gesture');
      cleanup();
      for (const [drawn, stagger] of seen) {
        assert.equal(drawn, whole(mountStagger('C', stagger)), `drawn from ${JSON.stringify(stagger)}`);
        cleanup();
      }
    });
