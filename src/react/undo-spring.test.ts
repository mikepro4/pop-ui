// SpringPad's gestures under every kind of consumer (consumers.test-helper.ts): its picture dragged, its controls
// dragged, stepped and reset, its button and its menu, and its dials under a finger. One commit, one step of history, the
// end the same as under a consumer of commits only, undo back exactly to where it began; Esc cancels.
import { dom, key, pointer } from './dom.test-helper.ts';
import { frame, useTestClock } from './clock.test-helper.ts';
import { cleanup, rightClick } from './render.test-helper.ts';
import { afterEach, test, beforeEach, after, before, mock } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h } from 'react';
import { springOf } from '../time/spring.ts';
import type { Ease } from '../time/types.ts';
import { within, PLAIN_CONSUMERS, holds, judge, judgeTwo, pageSets, settle, type Consumer, type Probe } from './consumers.test-helper.ts';
import { HoldCommits } from './commit-hold.ts';
import { mountSpring, readPicture } from './motion.test-helper.ts';
import { drag, press, twice } from './numbers.test-helper.ts';

// The tests of a late store's commits held (CL, a refusal, a false answer) stand inside <HoldCommits>, by their names;
// every other test is outside it, as an application is by default.
beforeEach((t) => {
  within.held = /\(CL\)|under CL|answered false|inside <HoldCommits>/.test(t.name);
});

// Time is the file's own (see undo-ease.test.ts): the bound of a held commit is what the test says.
useTestClock();
before(() => mock.timers.enable({ apis: ['setTimeout', 'setInterval'] }));
after(() => mock.timers.reset());
afterEach(cleanup);

const START = 'spring(0.6, 0.3)';
type Pad = ReturnType<typeof mountSpring>;
const tick = (p: Probe<Ease>) => ({ tick: () => p.tick() });
const FINGER = { pointerType: 'touch', pointerId: 2 };
const ruler = (s: Pad, i: number): HTMLElement => s.t.host.querySelectorAll<HTMLElement>('.pu-dial__ruler')[i]!;
const running = (s: Pad): boolean => s.t.host.querySelector('.pu-dial[data-running]') !== null;

async function finger(s: Pad, el: Element, xs: readonly number[]): Promise<void> {
  await act(async () => pointer(el, 'pointerdown', xs[0]!, FINGER));
  for (const x of xs.slice(1)) {
    await act(async () => {
      pointer(el, 'pointermove', x, FINGER);
      await frame();
    });
    await act(async () => s.probe.tick());
  }
  await act(async () => pointer(el, 'pointerup', xs.at(-1)!, { ...FINGER, buttons: 0 }));
}

/** Time passing on the file's clock: a frame every 16 ms, and the timers due in that time. */
async function wait(ms: number): Promise<void> {
  for (let left = ms; left > 0; left -= 16) {
    await frame();
    await act(async () => mock.timers.tick(Math.min(16, left)));
  }
}

type Case = { gesture: string; start?: Ease; touch?: boolean; span?: number; cancel?: boolean; reference?: Ease; run(s: Pad): Promise<void> };

const CASES: Case[] = [
  { gesture: 'its picture dragged', run: (s) => drag(s.graph(), [[200, 100], [210, 96], [230, 80], [250, 70]], tick(s.probe)) },
  {
    gesture: 'its picture dragged, then Esc',
    cancel: true,
    run: async (s) => {
      await drag(s.graph(), [[200, 100], [230, 80], [250, 70]], { ...tick(s.probe), release: false });
      await act(async () => key(dom.document.body, 'keydown', 'Escape'));
      await act(async () => pointer(s.graph(), 'pointerup', 250, { y: 70 }));
    },
  },
  { gesture: 'its picture dragged and brought back', cancel: true, run: (s) => drag(s.graph(), [[200, 100], [230, 80], [200, 100]], tick(s.probe)) },
  { gesture: 'Bounce dragged', run: (s) => drag(s.bounce(), [[100, 10], [110, 10], [140, 10]], tick(s.probe)) },
  { gesture: 'Feels dragged', run: (s) => drag(s.feels(), [[100, 10], [110, 10], [140, 10]], tick(s.probe)) },
  { gesture: 'Feels ↑ held (3 repeats)', run: (s) => press(s.feels(), 'ArrowUp', 3) },
  { gesture: 'Bounce ⇧→ once', run: (s) => press(s.bounce(), 'ArrowRight', 0, { shiftKey: true }) },
  {
    gesture: 'Bounce ↑ held, then Esc',
    cancel: true,
    run: async (s) => {
      await press(s.bounce(), 'ArrowUp', 3, {}, false);
      await act(async () => key(s.bounce(), 'keydown', 'Escape'));
      await act(async () => key(s.bounce(), 'keyup', 'ArrowUp'));
    },
  },
  { gesture: 'Bounce reset by a double click on its name', start: 'spring(1, 0.6)', run: (s) => twice(s.t.host.querySelectorAll('.pu-value-row__name')[1]!) },
  { gesture: 'Settle on the key', span: 0.3, reference: 'spring(0.3, 0.3)', run: (s) => act(async () => s.settle()!.click()) },
  {
    gesture: 'its menu: Hold',
    reference: 'hold',
    run: async (s) => {
      rightClick(s.graph());
      const line = [...dom.document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((el) => el.textContent?.includes('Hold'))!;
      await act(async () => line.click());
    },
  },
  { gesture: 'Bounce dragged from an easing that is no spring', start: 'cubic-bezier(0.25, 0.1, 0.25, 1)', run: (s) => drag(s.bounce(), [[10, 10], [30, 10], [60, 10]], tick(s.probe)) },
  // ---- under a finger
  {
    gesture: 'the Bounce dial’s scale (a slow lift)',
    touch: true,
    run: async (s) => {
      const el = ruler(s, 1);
      await act(async () => pointer(el, 'pointerdown', 400, FINGER));
      for (const x of [390, 380, 370]) {
        await act(async () => {
          pointer(el, 'pointermove', x, FINGER);
          await frame();
        });
        await act(async () => s.probe.tick());
      }
      await wait(160);
      await act(async () => pointer(el, 'pointerup', 370, { ...FINGER, buttons: 0 }));
    },
  },
  {
    gesture: 'a flick of the Feels dial, run out',
    touch: true,
    run: async (s) => {
      await finger(s, ruler(s, 0), [600, 590, 570, 550, 530]);
      for (let i = 0; i < 400 && running(s); i += 1) {
        await frame();
        await act(async () => s.probe.tick());
      }
      await wait(20);
    },
  },
  {
    gesture: 'a flick of the Feels dial, Esc while it runs',
    touch: true,
    cancel: true,
    run: async (s) => {
      await finger(s, ruler(s, 0), [600, 590, 570, 550, 530]);
      await frame();
      await act(async () => key(dom.document.body, 'keydown', 'Escape'));
    },
  },
  { gesture: 'the Bounce dial’s scale → held (3 repeats)', touch: true, run: (s) => press(ruler(s, 1), 'ArrowRight', 3) },
  {
    gesture: 'the Bounce dial’s plus, three times, then half a second',
    touch: true,
    run: async (s) => {
      const plus = [...s.t.host.querySelectorAll<HTMLButtonElement>('.pu-dial')][1]!.querySelectorAll<HTMLButtonElement>('.pu-dial__step')[1]!;
      for (let i = 0; i < 3; i += 1) await act(async () => plus.click());
      await wait(620);
    },
  },
];

for (const c of CASES) {
  const reference: { end?: Ease | undefined } = { end: c.reference };
  for (const consumer of PLAIN_CONSUMERS)
    test(`SpringPad, ${c.gesture}, under ${consumer}`, async () => {
      const s = mountSpring(consumer, c.start ?? START, { ...(c.touch ? { touch: true } : {}), ...(c.span ? { span: c.span } : {}) });
      await c.run(s);
      if (consumer === 'C' && reference.end === undefined) reference.end = s.probe.commits.at(-1)?.value;
      holds(await judge(s.probe, { reference: reference.end, cancelled: Boolean(c.cancel) }), `${c.gesture}, ${consumer}`);
      // Then the page sets an easing of its own: drawn at once, and the next gesture begins from it.
      await act(async () => key(dom.document.body, 'keydown', 'Escape'));
      const next = () => drag(s.graph(), [[200, 100], [200, 84]], tick(s.probe));
      holds(await pageSets(s.probe, 'spring(0.9, 0.12)', () => `${s.stored()} ${s.facts()[1]}`, /^spring\(0\.9, 0\.12\) Settles 0\.90 s$/, next), `${c.gesture}, ${consumer}, then the page sets an easing`);
    });
}

// Before a late store has applied the first gesture's commit, a second gesture begins where the first ended.

const PICTURE = (s: Pad) => drag(s.graph(), [[200, 100], [210, 96], [240, 80]], tick(s.probe));
const TWO: [string, { touch?: boolean; span?: number }, (s: Pad) => Promise<void>][] = [
  ['the picture dragged, then at once Bounce ↑ held', {}, async (s) => (await PICTURE(s), await press(s.bounce(), 'ArrowUp', 1))],
  ['Feels ↑ held, then at once the picture dragged', {}, async (s) => (await press(s.feels(), 'ArrowUp', 2), await PICTURE(s))],
  ['Bounce dragged, then at once Feels dragged', {}, async (s) => (await drag(s.bounce(), [[100, 10], [130, 10]], tick(s.probe)), await drag(s.feels(), [[100, 10], [130, 10]], tick(s.probe)))],
  ['the picture dragged, then at once Settle on the key', { span: 0.3 }, async (s) => (await PICTURE(s), await act(async () => s.settle()!.click()))],
  [
    'a flick still running, then the picture dragged',
    { touch: true },
    async (s) => {
      await finger(s, ruler(s, 1), [600, 590, 570, 550, 530]);
      assert.ok(running(s));
      await drag(s.graph(), [[200, 100], [220, 100], [240, 130]], { ...tick(s.probe), pointerType: 'touch' });
    },
  ],
];
for (const [what, more, run] of TWO)
  test(`SpringPad: ${what}, the first commit not yet come back (CL): two steps, each its own`, async () => {
    const s = mountSpring('CL', START, more);
    await run(s);
    holds(await judgeTwo(s.probe), `${what}, CL`);
  });

test('SpringPad under CL: from a commit until the store applies it, the picture, the line and the numbers drawn are the commit’s', async () => {
  const s = mountSpring('CL', START);
  await act(async () => pointer(s.graph(), 'pointerdown', 200, { y: 100 }));
  await act(async () => {
    pointer(s.graph(), 'pointermove', 230, { y: 80 });
    await frame();
  });
  await act(async () => pointer(s.graph(), 'pointerup', 230, { y: 80 }));
  const drawn = (): string => [readPicture(s.root()).points.join(' '), s.stored(), ...s.facts(), s.feels().getAttribute('aria-valuenow'), s.bounce().getAttribute('aria-valuenow')].join(' | ');
  const atEnd = drawn();
  assert.ok(atEnd.includes(s.probe.commits[0]!.value));
  for (let i = 0; i < 4; i += 1) {
    await act(async () => s.probe.tick());
    assert.equal(drawn(), atEnd, `tick ${i + 1}`);
  }
  assert.equal(s.probe.value(), s.probe.commits[0]!.value);
});

test('SpringPad: a gesture answered false is drawn back at once, and leaves nothing of itself', async () => {
  dom.document.querySelector('[data-pop-ui-announcer]')?.replaceChildren();
  const s = mountSpring('R0', START, { span: 0.3 });
  const before = [s.stored(), ...s.facts(), s.feels().getAttribute('aria-valuenow'), s.bounce().getAttribute('aria-valuenow'), readPicture(s.root()).points.join(' ')];
  const now = (): unknown[] => [s.stored(), ...s.facts(), s.feels().getAttribute('aria-valuenow'), s.bounce().getAttribute('aria-valuenow'), readPicture(s.root()).points.join(' ')];
  await PICTURE(s);
  assert.deepEqual(now(), before, 'the picture');
  await drag(s.bounce(), [[100, 10], [150, 10]]);
  assert.deepEqual(now(), before, 'a control');
  await press(s.feels(), 'ArrowUp', 2);
  assert.deepEqual(now(), before, 'its keys');
  await act(async () => s.settle()!.focus());
  await act(async () => s.settle()!.click());
  assert.deepEqual(now(), before, 'the button');
  assert.ok(s.settle(), 'which stays, with the keyboard on it');
  assert.ok(dom.document.activeElement === s.settle());
  assert.equal(s.probe.commits.length, 4);
  assert.equal(dom.document.querySelector('[data-pop-ui-announcer]')?.textContent ?? '', '', 'and nothing is said of it');
});

test('SpringPad inside a hold of its commits: a number put back by a double click, answered false, is drawn as it was', async () => {
  const s = mountSpring('R0', 'spring(1, 0.5)', { round: (page) => h(HoldCommits, { ms: 600_000 }, page) });
  const before = whole(s);
  const names = s.t.host.querySelectorAll<HTMLElement>('.pu-value-row__name');
  for (const [i, name] of [...names].entries()) {
    await twice(name);
    assert.equal(s.probe.commits.length, i + 1);
    assert.equal(whole(s), before);
  }
});

// After a gesture the pad draws what it is given, whatever the store did with it; inside <HoldCommits> a silent store's
// commit is drawn (the bound is put out of reach here). What is drawn is what a pad freshly given that easing draws.
const EVERY: readonly Consumer[] = ['C', 'E', 'N', 'E′', 'E″', 'L', 'CL', 'T', 'R=', 'R0', 'R≠'];
const whole = (s: Pad): string => [s.root().querySelector('.pu-springpad__curve')!.getAttribute('d'), s.stored(), ...s.facts(), s.feels().getAttribute('aria-valuenow'), s.bounce().getAttribute('aria-valuenow'), Boolean(s.settle())].join(' | ');
for (const consumer of EVERY)
  for (const held of [false, true])
    test(`SpringPad under ${consumer}, ${held ? 'in' : 'out'}side a hold of its commits: after a drag and after its keys it draws what it is given`, async () => {
      within.held = false;
      const s = mountSpring(consumer, START, { span: 0.5, ...(held ? { round: (page) => h(HoldCommits, { ms: 600_000 }, page) } : {}) });
      s.probe.shape = (v) => `spring(${springOf(v)?.duration ?? 1}, 0.77)`;
      const silent = held && (consumer === 'R=' || consumer === 'N');
      const seen: [string, Ease][] = [];
      for (const gesture of [() => PICTURE(s), () => press(s.feels(), 'ArrowDown', 1)]) {
        await gesture();
        await settle(s.probe);
        await frame();
        seen.push([whole(s), silent ? s.probe.commits.at(-1)!.value : s.probe.value()]);
      }
      assert.equal(s.probe.commits.length, 2, 'two gestures, two commits');
      cleanup();
      for (const [drawn, ease] of seen) {
        assert.equal(drawn, whole(mountSpring('C', ease, { span: 0.5 })), `drawn from ${ease}`);
        cleanup();
      }
    });
