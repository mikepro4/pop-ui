// The Dial's gestures under every kind of consumer (consumers.test-helper.ts): the Dial alone, a ValueRow under touch
// (the Dial in its sheet) and a DialField (its read-out opens the Dial). One commit, one step of history, the end the
// same as under a consumer of commits only, undo back exactly to where it began; Esc cancels, a flick that runs on too.
// Time is the file's own: its frames are the test clock's, and its timers are mocked and moved on with them, so a run of
// steps that commits 500 ms after the last costs no real time.
import { dom, key, pointer } from './dom.test-helper.ts';
import { cleanup, fire, mount } from './render.test-helper.ts';
import { frame, useTestClock } from './clock.test-helper.ts';
import { afterEach, before, after, mock, test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useState } from 'react';
import { within, inHold, PLAIN_CONSUMERS, holds, judge, judgeTwo, newProbe, pageSets, typeInto, useConsumer, type Consumer, type Probe } from './consumers.test-helper.ts';
import { Dial, STEP_RUN_MS, TYPE_WAIT_MS, type DialProps } from './dial.ts';
import { ValueRow, type ValueRowProps } from './value-row.ts';
import { DialField } from './dial-field.ts';

// The tests of a late store's commits held (CL, a refusal, a false answer) stand inside <HoldCommits>, by their names;
// every other test is outside it, as an application is by default.
beforeEach((t) => {
  within.held = /\(CL\)|under CL|answered false|inside <HoldCommits>/.test(t.name) && !/^As on main/.test(t.name);
});


useTestClock();
before(() => mock.timers.enable({ apis: ['setTimeout', 'setInterval'] }));
after(() => mock.timers.reset());
afterEach(cleanup);

/** Time passing on the file's clock: a frame every 16 ms, and the timers due in that time. */
async function wait(ms: number): Promise<void> {
  for (let left = ms; left > 0; left -= 16) {
    await frame();
    await act(async () => mock.timers.tick(Math.min(16, left)));
  }
}

const SPEC = { label: 'Glow', unit: 's', min: 0, max: 2, step: 0.01, resetValue: 0 } as const;
type Where = 'dial' | 'row' | 'field';

function mountDial(consumer: Consumer, start: number, where: Where, more: Partial<DialProps> = {}) {
  const probe = newProbe<number>(consumer, start);
  function Page() {
    const c = useConsumer(probe);
    const props = { ...SPEC, ...more, value: c.value, onInput: c.onInput, onCommit: c.onCommit, onCancel: c.onCancel };
    if (where === 'dial') return h(Dial, props as DialProps);
    if (where === 'row') return h('div', { 'data-density': 'touch' }, h(ValueRow, props as unknown as ValueRowProps));
    return h('div', { 'data-density': 'touch' }, h(DialField, props as never));
  }
  const m = mount(inHold(h(Page)));
  return { probe, m };
}

const ruler = () => dom.document.querySelector<HTMLElement>('.pu-dial__ruler')!;
const root = () => dom.document.querySelector<HTMLElement>('.pu-dial')!;
const figure = () => dom.document.querySelector<HTMLElement>('.pu-dial__figure')!;
const click = (el: Element, detail = 1) => fire(el, new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail }));

async function open(where: Where): Promise<void> {
  if (where === 'row') click(dom.document.querySelector('.pu-value-row__name')!);
  if (where === 'field') click(dom.document.querySelector('.pu-dialfield__readout')!);
  await frame();
}

async function moves(probe: Probe<number>, on: Element, xs: number[], more: Record<string, unknown> = {}) {
  for (const x of xs) {
    await act(async () => pointer(on, 'pointermove', x, more));
    await frame();
    await act(async () => probe.tick());
  }
}

async function runOut(probe: Probe<number>) {
  for (let i = 0; i < 400 && root()?.hasAttribute('data-running'); i += 1) {
    await frame();
    await act(async () => probe.tick());
  }
  await wait(20);
}

type Case = { gesture: string; start?: number; more?: Partial<DialProps>; cancel?: boolean; reference?: number; two?: boolean; run(p: Probe<number>): Promise<void> };
const TOUCH = { pointerType: 'touch', pointerId: 2 };

const CASES: Case[] = [
  {
    gesture: 'ruler drag (mouse)',
    reference: 0.54,
    run: async (p) => {
      await act(async () => pointer(ruler(), 'pointerdown', 400));
      await moves(p, ruler(), [410, 440, 480]);
      await act(async () => pointer(ruler(), 'pointerup', 480, { buttons: 0 }));
    },
  },
  {
    gesture: 'ruler drag (mouse) ⇧ mid-drag',
    run: async (p) => {
      await act(async () => pointer(ruler(), 'pointerdown', 400));
      await moves(p, ruler(), [410, 420]);
      await moves(p, ruler(), [430, 440], { shiftKey: true });
      await act(async () => pointer(ruler(), 'pointerup', 440, { buttons: 0, shiftKey: true }));
    },
  },
  {
    gesture: 'ruler drag (finger, slow lift)',
    run: async (p) => {
      await act(async () => pointer(ruler(), 'pointerdown', 400, TOUCH));
      await moves(p, ruler(), [404, 408, 412, 416], TOUCH);
      await wait(150);
      await act(async () => pointer(ruler(), 'pointerup', 416, { ...TOUCH, buttons: 0 }));
      await wait(20);
    },
  },
  {
    gesture: 'flick (runs on, commits at rest)',
    more: { max: 100 },
    start: 50,
    run: async (p) => {
      await act(async () => pointer(ruler(), 'pointerdown', 600, TOUCH));
      await moves(p, ruler(), [590, 570, 550, 530], TOUCH);
      const lifted = p.inputs.at(-1);
      await act(async () => pointer(ruler(), 'pointerup', 530, { ...TOUCH, buttons: 0 }));
      // It runs on past the lift, and what it commits is where it came to rest, not where the finger left it.
      assert.ok(root().hasAttribute('data-running'), 'running after the lift');
      await runOut(p);
      assert.ok(p.commits.length === 1 && p.commits[0]!.value !== lifted, `it came to rest at ${p.commits[0]?.value}, the finger left it at ${lifted}`);
    },
  },
  {
    gesture: 'flick then Esc while it runs',
    more: { max: 100 },
    start: 50,
    cancel: true,
    run: async (p) => {
      await act(async () => pointer(ruler(), 'pointerdown', 600, TOUCH));
      await moves(p, ruler(), [590, 570, 550, 530], TOUCH);
      await act(async () => pointer(ruler(), 'pointerup', 530, { ...TOUCH, buttons: 0 }));
      await frame();
      await act(async () => p.tick());
      await frame();
      await act(async () => key(dom.document.body, 'keydown', 'Escape'));
      await wait(50);
    },
  },
  {
    gesture: 'drag then Esc',
    cancel: true,
    run: async (p) => {
      await act(async () => pointer(ruler(), 'pointerdown', 400));
      await moves(p, ruler(), [420, 460]);
      await act(async () => key(ruler(), 'keydown', 'Escape'));
      await act(async () => pointer(ruler(), 'pointerup', 460, { buttons: 0 }));
    },
  },
  {
    gesture: 'minus ×3 within the run (one gesture)',
    reference: 0.61,
    run: async (p) => {
      const minus = dom.document.querySelectorAll<HTMLElement>('.pu-dial__step')[0]!;
      for (let i = 0; i < 3; i += 1) {
        click(minus);
        await frame();
        await act(async () => p.tick());
      }
      await wait(STEP_RUN_MS + 40);
    },
  },
  {
    gesture: 'plus ×3 100 ms apart (one gesture)',
    reference: 0.67,
    run: async (p) => {
      const plus = dom.document.querySelectorAll<HTMLElement>('.pu-dial__step')[1]!;
      for (let i = 0; i < 3; i += 1) {
        click(plus);
        await act(async () => p.tick());
        await wait(100);
        await act(async () => p.tick());
      }
      await wait(STEP_RUN_MS + 40);
    },
  },
  {
    gesture: 'ruler ↑ held (3 repeats)',
    reference: 0.68,
    run: async (p) => {
      await act(async () => key(ruler(), 'keydown', 'ArrowUp'));
      for (let i = 0; i < 3; i += 1) {
        await act(async () => p.tick());
        await act(async () => key(ruler(), 'keydown', 'ArrowUp', { repeat: true }));
      }
      await act(async () => p.tick());
      await act(async () => key(ruler(), 'keyup', 'ArrowUp'));
    },
  },
  {
    gesture: 'ruler ↑ held, Esc, then the key’s repeats (still down) and its release',
    cancel: true,
    run: async (p) => {
      await act(async () => key(ruler(), 'keydown', 'ArrowUp'));
      await act(async () => p.tick());
      await act(async () => key(ruler(), 'keydown', 'ArrowUp', { repeat: true }));
      await act(async () => key(dom.document.body, 'keydown', 'Escape'));
      for (let i = 0; i < 3; i += 1) {
        await act(async () => key(ruler(), 'keydown', 'ArrowUp', { repeat: true }));
        await act(async () => p.tick());
      }
      await act(async () => key(ruler(), 'keyup', 'ArrowUp'));
    },
  },
  {
    gesture: 'ruler ↑ held, → held too, Esc, then both repeat: only ↑ commits, inside <HoldCommits> (outside it the second arrow begins from the value before the first one’s commit, as on main)',
    reference: 0.66,
    run: async () => {
      const el = ruler();
      await act(async () => key(el, 'keydown', 'ArrowUp'));
      await act(async () => key(el, 'keydown', 'ArrowUp', { repeat: true }));
      await act(async () => key(el, 'keydown', 'ArrowRight'));
      await act(async () => key(el, 'keydown', 'ArrowRight', { repeat: true }));
      await act(async () => key(dom.document.body, 'keydown', 'Escape'));
      for (const k of ['ArrowRight', 'ArrowRight', 'ArrowUp']) await act(async () => key(el, 'keydown', k, { repeat: true }));
      await act(async () => key(el, 'keyup', 'ArrowRight'));
      await act(async () => key(el, 'keyup', 'ArrowUp'));
    },
  },
  {
    gesture: 'Reset button',
    reference: 0,
    run: async () => {
      click(dom.document.querySelector('.pu-dial__reset')!);
      await frame();
    },
  },
  {
    gesture: 'double press on the figure (reset)',
    reference: 0,
    run: async () => {
      click(figure(), 1);
      click(figure(), 2);
      await wait(TYPE_WAIT_MS + 40);
    },
  },
  {
    gesture: 'typed in place "*2" ↵',
    more: { typing: 'keyboard' },
    reference: 1.28,
    run: async () => {
      click(figure());
      await wait(TYPE_WAIT_MS + 40);
      const input = dom.document.querySelector<HTMLInputElement>('.pu-dial__input')!;
      await typeInto(input, '*2');
      await act(async () => key(input, 'keydown', 'Enter'));
      await frame();
    },
  },
  {
    gesture: 'typed on the pad "1" "." "5" Done',
    more: { typing: 'pad' },
    reference: 1.5,
    run: async () => {
      click(figure());
      await wait(TYPE_WAIT_MS + 40);
      for (const k of ['1', 'point', '5', 'done']) click(dom.document.querySelector<HTMLElement>(`.pu-pad__key[data-key="${k}"]`)!);
      await wait(50);
    },
  },
  {
    gesture: 'flick, then a finger stops it and drags on (two gestures)',
    more: { max: 100 },
    start: 50,
    two: true,
    run: async (p) => {
      await act(async () => pointer(ruler(), 'pointerdown', 600, TOUCH));
      await moves(p, ruler(), [590, 570, 550], TOUCH);
      await act(async () => pointer(ruler(), 'pointerup', 550, { ...TOUCH, buttons: 0 }));
      for (let i = 0; i < 3; i += 1) {
        await frame();
        await act(async () => p.tick());
      }
      const T3 = { pointerType: 'touch', pointerId: 3 };
      await act(async () => pointer(ruler(), 'pointerdown', 500, T3));
      await moves(p, ruler(), [504, 508, 512], T3);
      await wait(150);
      await act(async () => pointer(ruler(), 'pointerup', 512, { ...T3, buttons: 0 }));
      await wait(20);
    },
  },
];

const PART: Record<Where, string> = { dial: 'Dial', row: 'ValueRow under touch (the Dial in its sheet)', field: 'DialField' };

for (const where of ['dial', 'row', 'field'] as Where[])
  for (const c of CASES) {
    // Under a row's or a field's sheet the Dial is under a finger: it types on its pad only.
    if (where !== 'dial' && c.more?.typing === 'keyboard') continue;
    const reference: { end?: number | undefined } = { end: c.reference };
    for (const consumer of c.two ? (['C', 'E', 'E″', 'L'] as const) : PLAIN_CONSUMERS)
      test(`${PART[where]}, ${c.gesture}, under ${consumer}`, async () => {
        const start = c.start ?? 0.64;
        const { probe } = mountDial(consumer, start, where, c.more ?? {});
        await open(where);
        await c.run(probe);
        if (c.two) {
          holds(await judgeTwo(probe), `${PART[where]}, ${c.gesture}, ${consumer}`);
          return;
        }
        if (consumer === 'C' && reference.end === undefined) reference.end = probe.commits.at(-1)?.value;
        holds(await judge(probe, { reference: reference.end, cancelled: Boolean(c.cancel) }), `${PART[where]}, ${c.gesture}, ${consumer}`);
        // Then the page sets a value of its own: drawn at once, and the next gesture (Reset) begins from it.
        if (where === 'dial') holds(await pageSets(probe, 1.5, () => figure().textContent ?? '', /^1\.50/, async () => void click(dom.document.querySelector('.pu-dial__reset')!)), `${c.gesture}, ${consumer}, then the page sets a value`);
      });
  }

test('Dial: ↑ held on the ruler, then at once ↓ pressed, the first one’s commit not yet come back (CL): two steps', async () => {
  const { probe } = mountDial('CL', 0.64, 'dial');
  const r = ruler();
  await act(async () => key(r, 'keydown', 'ArrowUp'));
  await act(async () => key(r, 'keydown', 'ArrowUp', { repeat: true }));
  await act(async () => key(r, 'keyup', 'ArrowUp'));
  await act(async () => key(r, 'keydown', 'ArrowDown', { shiftKey: true }));
  await act(async () => key(r, 'keyup', 'ArrowDown', { shiftKey: true }));
  holds(await judgeTwo(probe), 'Dial, keys then keys, CL');
});

// Before a late consumer has applied the first gesture's commit, a second gesture begins where the first ended (the
// Dial holds its commit until it is applied: commit-hold.ts), not from the value still given, a stale one.
test('Dial: two mouse drags, the first one’s commit not yet come back (CL): the second begins where the first ended', async () => {
  const { probe } = mountDial('CL', 0.64, 'dial');
  // No tick between the first release and the second press: the first commit has not been applied yet.
  for (let g = 0; g < 2; g += 1) {
    await act(async () => pointer(ruler(), 'pointerdown', 400));
    for (const x of [410, 440, 460]) {
      await act(async () => pointer(ruler(), 'pointermove', x));
      await frame();
    }
    await act(async () => pointer(ruler(), 'pointerup', 460, { buttons: 0 }));
  }
  holds(await judgeTwo(probe), 'Dial, two mouse drags, CL');
});

test('Dial: a drag, then at once plus pressed, the drag’s commit not yet come back (CL): two steps', async () => {
  const { probe } = mountDial('CL', 0.64, 'dial');
  await act(async () => pointer(ruler(), 'pointerdown', 400));
  for (const x of [410, 440, 460]) {
    await act(async () => pointer(ruler(), 'pointermove', x));
    await frame();
  }
  await act(async () => pointer(ruler(), 'pointerup', 460, { buttons: 0 }));
  const plus = dom.document.querySelectorAll<HTMLElement>('.pu-dial__step')[1]!;
  await act(async () => plus.click());
  await wait(STEP_RUN_MS + 40);
  holds(await judgeTwo(probe), 'Dial, drag then plus, CL');
});

test('ValueRow under touch: two drags of the Dial in its sheet, the first one’s commit not yet come back (CL)', async () => {
  const { probe } = mountDial('CL', 0.64, 'row');
  await open('row');
  for (let g = 0; g < 2; g += 1) {
    const T = { pointerType: 'touch', pointerId: 2 + g };
    await act(async () => pointer(ruler(), 'pointerdown', 400, T));
    for (const x of [404, 420, 440]) {
      await act(async () => pointer(ruler(), 'pointermove', x, T));
      await frame();
    }
    // Held still before the lift: no flick.
    await wait(150);
    await act(async () => pointer(ruler(), 'pointerup', 440, { ...T, buttons: 0 }));
  }
  holds(await judgeTwo(probe), 'ValueRow under touch, two Dial drags, CL');
});

test('Dial under CL: from the commit until the consumer applies it, the number and the scale drawn are the commit’s', async () => {
  const { probe } = mountDial('CL', 0.64, 'dial');
  await act(async () => pointer(ruler(), 'pointerdown', 400));
  for (const [i, x] of [410, 460].entries()) {
    await act(async () => pointer(ruler(), 'pointermove', x));
    await frame();
    // One tick after the first move only: that input lands after the commit is sent, before the commit does.
    if (i === 0) await act(async () => probe.tick());
  }
  await act(async () => pointer(ruler(), 'pointerup', 460, { buttons: 0 }));
  const end = probe.commits[0]!.value;
  const drawn = () => [figure().textContent, root().style.getPropertyValue('--pu-dial-x'), ruler().getAttribute('aria-valuenow')].join(' ');
  await frame();
  const atEnd = drawn();
  assert.ok(atEnd.includes(String(end)), `${atEnd} (the commit is ${end})`);
  for (let i = 0; i < 4; i += 1) {
    await act(async () => probe.tick());
    await frame();
    assert.equal(drawn(), atEnd, `tick ${i + 1}: given ${probe.value()}`);
  }
  assert.equal(probe.value(), end);
});

test('Dial: a drag that comes back where it began commits nothing, and what is drawn after it is what is given (a change from outside made during it)', async () => {
  let set: (v: number) => void = () => {};
  const commits: unknown[] = [];
  function Page() {
    const [value, setValue] = useState(0.64);
    set = setValue;
    return h(Dial, { ...SPEC, value, onCommit: (c: unknown) => void commits.push(c) } as DialProps);
  }
  mount(inHold(h(Page)));
  await act(async () => pointer(ruler(), 'pointerdown', 400));
  for (const x of [440, 400]) {
    await act(async () => pointer(ruler(), 'pointermove', x));
    await frame();
    if (x === 440) await act(async () => set(1.5));
  }
  await act(async () => pointer(ruler(), 'pointerup', 400, { buttons: 0 }));
  await frame();
  assert.equal(commits.length, 0);
  assert.equal(figure().textContent, '1.50s');
});

test('As on main, outside <HoldCommits> (the answer to a late store), under CL: Dial: two mouse drags begins the second from what the store gives', async () => {
  const { probe } = mountDial('CL', 0.64, 'dial');
  // No tick between the first release and the second press: the first commit has not been applied yet.
  for (let g = 0; g < 2; g += 1) {
    await act(async () => pointer(ruler(), 'pointerdown', 400));
    for (const x of [410, 440, 460]) {
      await act(async () => pointer(ruler(), 'pointermove', x));
      await frame();
    }
    await act(async () => pointer(ruler(), 'pointerup', 460, { buttons: 0 }));
  }
  PIN(await judgeTwo(probe), 'Dial, two mouse drags, CL outside', 'stale');
});
/**
 * Under L a part follows what the store gives, as on main: the store speaks during the gesture (late), so nothing is
 * held. Pinned, so that a change of it is deliberate: with no tick during the gestures the store is silent and the
 * second begins where the first ended ('holds'); with ticks, the second begins at a stale start ('stale'), or (Lights)
 * the first commit landing under the second is a change from outside and cancels it ('cancelled').
 */
function PIN(faults: readonly string[], what: string, kind: 'holds' | 'stale' | 'cancelled'): void {
  const got = faults.length === 0 ? 'holds' : faults.some((f) => /^the second begins/.test(f)) ? 'stale' : faults.some((f) => /^1 commits/.test(f)) ? 'cancelled' : faults.join('; ');
  assert.equal(got, kind, `${what}: ${faults.join('; ')}`);
}

test('Dial: a drag answered false is drawn back at once; a drag that came back where it began is one cancel, no commit', async () => {
  const { probe } = mountDial('R0', 0.64, 'dial');
  await act(async () => pointer(ruler(), 'pointerdown', 400));
  for (const x of [410, 460]) {
    await act(async () => pointer(ruler(), 'pointermove', x));
    await frame();
  }
  await act(async () => pointer(ruler(), 'pointerup', 460, { buttons: 0 }));
  await frame();
  assert.equal(figure().textContent, '0.64s', 'back at once');
  assert.equal(probe.commits.length, 1);
  cleanup();
  const c = mountDial('C', 0.64, 'dial');
  await act(async () => pointer(ruler(), 'pointerdown', 400));
  for (const x of [440, 400]) {
    await act(async () => pointer(ruler(), 'pointermove', x));
    await frame();
  }
  await act(async () => pointer(ruler(), 'pointerup', 400, { buttons: 0 }));
  assert.equal(c.probe.commits.length, 0);
  assert.equal(c.probe.cancels.length, 1);
});
