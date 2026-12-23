// Stops under every kind of consumer (consumers.test-helper.ts): one gesture is one commit and one step of history, its
// end the same as under a consumer of commits only, undo back to the very list it began at; a cancel leaves nothing. And
// for a store that applies commits late, inside <HoldCommits>, a second gesture begins where the first ended.
import { dom, pointer } from './dom.test-helper.ts';
import { cleanup, mountTree, placeAt, press, rightClick } from './render.test-helper.ts';
import { frame, useTestClock } from './clock.test-helper.ts';
import { afterEach, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h } from 'react';
import { CONSUMERS, holds, inHold, judge, judgeTwo, newProbe, pageSets, settle, typeInto, useConsumer, within, type Consumer, type Probe } from './consumers.test-helper.ts';
import type { ColourStop } from '../colour/stops.ts';
import { Popover } from './popover.ts';
import { Stops } from './stops.ts';

afterEach(cleanup);
useTestClock();
beforeEach((t) => {
  within.held = /inside <HoldCommits>/.test(t.name);
});

type Sequence = readonly ColourStop[];
/** Not in order: undo must give this very list back, not the one it is read as. */
const START: Sequence = [[1, '#f0c04a'], [0.4, '#3cb4c8', 'lagoon'], [0, '#101418']];
const PALETTE = [{ id: 'lagoon', name: 'Lagoon', value: '#3cb4c8' }, { id: 'coral', name: 'Coral', value: '#ff6f4e' }];

function show(consumer: Consumer, inPopover = false): Probe<Sequence> {
  const probe = newProbe<Sequence>(consumer, START);
  function Page() {
    const c = useConsumer(probe, (v) => v.map((s) => [...s] as unknown as ColourStop));
    const stops = h(Stops, { label: 'Colours', palette: PALETTE, value: c.value, onInput: c.onInput, onCommit: c.onCommit, onCancel: c.onCancel });
    return inPopover ? h('div', null, h('p', { id: 'page' }), h(Popover, { label: 'Fill', defaultOpen: true, trigger: h('button', { type: 'button' }), children: stops })) : stops;
  }
  mountTree(inHold(h(Page)));
  placeAt(at('.pu-stops__bar'), { left: 90, top: 100, width: 220, height: 20 });
  placeAt(at('.pu-stops__lane'), { left: 100, top: 120, width: 200, height: 18 });
  for (const [prop, n] of [['offsetLeft', 10], ['offsetTop', 20]] as const) Object.defineProperty(at('.pu-stops__lane'), prop, { configurable: true, value: n });
  return probe;
}
const at = (selector: string, n = 0): HTMLElement => dom.document.querySelectorAll<HTMLElement>(selector)[n]!;
const focus = (el: HTMLElement) => act(async () => el.focus());
const key = (type: 'keydown' | 'keyup', name: string, more: KeyboardEventInit = {}) => act(async () => void dom.document.activeElement!.dispatchEvent(new dom.KeyboardEvent(type, { bubbles: true, cancelable: true, key: name, ...more })));
async function drag(probe: Probe<Sequence>, where: 'bar' | 'lane', points: readonly (readonly [x: number, y: number])[], end: 'up' | 'esc' = 'up'): Promise<void> {
  const element = at(`.pu-stops__${where}`);
  for (const [i, [x, y]] of points.entries()) {
    await act(async () => pointer(element, i ? 'pointermove' : 'pointerdown', x, { y }));
    await frame();
    await act(async () => probe.tick());
  }
  if (end === 'esc') await key('keydown', 'Escape');
  await act(async () => pointer(element, 'pointerup', points.at(-1)![0], { y: points.at(-1)![1] }));
}
const step = async (probe: Probe<Sequence>, times: number): Promise<void> => {
  await focus(at('.pu-stops__stop', 1));
  for (let i = 0; i < times; i += 1) {
    await key('keydown', 'ArrowRight', { altKey: true, repeat: i > 0 });
    await act(async () => probe.tick());
  }
  await key('keyup', 'ArrowRight');
};

type Case = { gesture: string; cancel?: boolean; run(probe: Probe<Sequence>): Promise<void> };
const CASES: Case[] = [
  { gesture: 'a press on the bar, dragged on', run: (p) => drag(p, 'bar', [[240, 110], [250, 110], [260, 110]]) },
  { gesture: 'a press on the bar, then Esc', cancel: true, run: (p) => drag(p, 'bar', [[240, 110], [250, 110]], 'esc') },
  { gesture: 'a stop dragged', run: (p) => drag(p, 'lane', [[180, 129], [200, 129], [220, 129]]) },
  { gesture: 'a stop dragged and back', cancel: true, run: (p) => drag(p, 'lane', [[180, 129], [220, 129], [180, 129]]) },
  { gesture: 'a stop dragged off', run: (p) => drag(p, 'lane', [[180, 129], [180, 160], [180, 220]]) },
  { gesture: '⌥ → held', run: (p) => step(p, 4) },
  { gesture: '⌥ → held, then Esc', cancel: true, run: async (p) => {
    await focus(at('.pu-stops__stop', 1));
    await key('keydown', 'ArrowRight', { altKey: true });
    await act(async () => p.tick());
    await key('keydown', 'Escape');
    await key('keyup', 'ArrowRight');
  } },
  { gesture: '⌫', run: async () => {
    await focus(at('.pu-stops__stop', 1));
    await key('keydown', 'Backspace');
    await key('keyup', 'Backspace');
  } },
  { gesture: 'one of the palette', run: async () => {
    await focus(at('.pu-stops__stop', 1));
    await key('keydown', 'Enter');
    press(at('.pu-colourpicker__swatches [aria-label="Coral"]'));
  } },
  { gesture: 'a place stepped twice, then kept', run: async (p) => {
    await focus(at('.pu-stops__stop', 1));
    await focus(at('.pu-stops__edit .pu-value input'));
    for (let i = 0; i < 2; i += 1) {
      await key('keydown', 'ArrowUp');
      await act(async () => p.tick());
    }
    await key('keydown', 'Enter');
  } },
  { gesture: 'a place typed', run: async () => {
    await focus(at('.pu-stops__stop', 1));
    await focus(at('.pu-stops__edit .pu-value input'));
    await typeInto(at('.pu-stops__edit .pu-value input') as HTMLInputElement, '25');
    await key('keydown', 'Enter');
  } },
  { gesture: 'reversed from the menu', run: async () => {
    rightClick(at('.pu-stops__bar'));
    press([...dom.document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((el) => el.textContent === 'Reverse the order')!);
  } },
];

const ends = new Map<string, Sequence>();
for (const c of CASES)
  for (const consumer of CONSUMERS)
    test(`Stops: ${c.gesture}, under ${consumer}`, async () => {
      const probe = show(consumer);
      await c.run(probe);
      await settle(probe);
      // C runs first: its end is the one the others are held to.
      if (consumer === 'C' && !c.cancel && probe.commits[0]) ends.set(c.gesture, probe.commits[0].value);
      holds(await judge(probe, c.cancel ? { cancelled: true } : { reference: ends.get(c.gesture) }), `${c.gesture}, ${consumer}`);
    });

const TWICE: Record<string, (p: Probe<Sequence>) => Promise<void>> = {
  'two stops added': async (p) => (await drag(p, 'bar', [[240, 110], [250, 110]]), await drag(p, 'bar', [[130, 110], [140, 110]])),
  'one dragged twice': async (p) => (await drag(p, 'lane', [[180, 129], [220, 129]]), await drag(p, 'lane', [[220, 129], [140, 129]])),
  'one stepped, then taken away': async (p) => (await step(p, 1), await key('keydown', 'Backspace')),
  'dragged, then its place stepped': async (p) => {
    await drag(p, 'lane', [[180, 129], [220, 129]]);
    await focus(at('.pu-stops__edit .pu-value input'));
    await key('keydown', 'ArrowUp');
    await key('keydown', 'Enter');
  },
};
for (const [gesture, run] of Object.entries(TWICE))
  test(`Stops: ${gesture} before a late store applies the first (CL), inside <HoldCommits>`, async () => {
    const probe = show('CL');
    await run(probe);
    holds(await judgeTwo(probe), `${gesture}, CL`);
  });

test('Stops: an application that refuses is drawn as it stays, and its own value is drawn at once', async () => {
  for (const consumer of ['R=', 'R0'] as const) {
    const probe = show(consumer);
    await drag(probe, 'lane', [[180, 129], [220, 129]]);
    assert.deepEqual([probe.commits.length, at('.pu-stops__stop', 1).style.getPropertyValue('--pu-stops-at')], [1, '0.4'], consumer);
    cleanup();
  }
  const probe = show('E');
  await drag(probe, 'lane', [[180, 129], [220, 129]]);
  holds(await pageSets(probe, [[0, '#000000'], [0.4, '#111111'], [1, '#ffffff']], () => at('.pu-stops__stop', 1).getAttribute('aria-label')!, /#111111, at 40%/, () => step(probe, 1)), 'the page sets its own');
});

// What it stands in is closed by a press outside while something in it is typed: the field is left first, so it is kept,
// once; and Esc takes it back.
const TYPED: Record<string, (p: Probe<Sequence>) => Promise<Sequence>> = {
  'its place typed': async () => {
    await focus(at('.pu-stops__stop', 1));
    await focus(at('.pu-stops__edit .pu-value input'));
    await typeInto(at('.pu-stops__edit .pu-value input') as HTMLInputElement, '25');
    return [[0, '#101418'], [0.25, '#3cb4c8', 'lagoon'], [1, '#f0c04a']];
  },
  'its place stepped': async (p) => {
    await focus(at('.pu-stops__stop', 1));
    await focus(at('.pu-stops__edit .pu-value input'));
    await key('keydown', 'ArrowUp');
    await act(async () => p.tick());
    return [[0, '#101418'], [0.41, '#3cb4c8', 'lagoon'], [1, '#f0c04a']];
  },
  'a code typed in its picker': async () => {
    await focus(at('.pu-stops__stop', 1));
    await key('keydown', 'Enter');
    await focus(at('.pu-colourpicker__code input'));
    await typeInto(at('.pu-colourpicker__code input') as HTMLInputElement, '#00aa00');
    return [[0, '#101418'], [0.4, '#00aa00'], [1, '#f0c04a']];
  },
};
for (const [what, type] of Object.entries(TYPED))
  test(`Stops in a popover, ${what}, then a press outside: one commit, whatever the application does`, async () => {
    for (const consumer of CONSUMERS) {
      const probe = show(consumer, true);
      const end = await type(probe);
      await act(async () => void dom.document.getElementById('page')!.dispatchEvent(new dom.PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'mouse', button: 0, buttons: 1 })));
      await frame();
      await settle(probe);
      assert.ok(dom.document.querySelector('.pu-popover') === null, 'it closes');
      assert.equal(probe.cancels.length, 0, consumer);
      holds(await judge(probe, { reference: end }), `${what}, ${consumer}`);
      cleanup();
    }
  });

test('Stops: any run of gestures, whether each is ended or the next one ends it, is undone to the very start', async () => {
  // The same numbers every time (a small generator of its own, no clock and no chance).
  let seed = 7;
  const random = (): number => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const x = (): number => 100 + Math.round(random() * 200);
  for (const consumer of ['E', 'C'] as const) {
    const probe = show(consumer);
    for (let i = 0; i < 60; i += 1) {
      const count = dom.document.querySelectorAll('.pu-stops__stop').length;
      const one = (): number => Math.floor(random() * count);
      const placeOf = (n: number): number => 100 + 200 * Number(at('.pu-stops__stop', n).style.getPropertyValue('--pu-stops-at'));
      const acts: (() => Promise<void>)[] = [
        () => drag(probe, 'bar', [[x(), 110], [x(), 110]], random() < 0.2 ? 'esc' : 'up'),
        () => drag(probe, 'lane', [[placeOf(one()), 129], [x(), 129], [x(), random() < 0.3 ? 220 : 129]], random() < 0.2 ? 'esc' : 'up'),
        async () => {
          await focus(at('.pu-stops__stop', one()));
          await key('keydown', random() < 0.5 ? 'ArrowLeft' : 'ArrowRight', { altKey: true, shiftKey: random() < 0.5 });
          // Not let go: whatever comes next ends it.
        },
        async () => {
          await focus(at('.pu-stops__stop', one()));
          await key('keydown', 'Backspace');
        },
        async () => {
          await focus(at('.pu-stops__stop', one()));
          await key('keydown', 'Enter');
          press(at('.pu-colourpicker__swatches [aria-label="Coral"]'));
        },
      ];
      await acts[Math.floor(random() * acts.length)]!();
    }
    await focus(at('.pu-stops__head .pu-iconbutton'));
    const { steps } = probe.history();
    assert.ok(steps.length > 25 && steps.length === probe.commits.length, `${steps.length} steps of ${probe.commits.length} commits`);
    probe.commits.forEach((c, i) => assert.deepEqual(c.from, probe.commits[i - 1]?.value ?? START, `${consumer}, commit ${i}`));
    for (const c of probe.commits) assert.ok(c.value.length >= 2 && c.value[0]![0] === 0 && c.value.at(-1)![0] === 1 && c.value.every((s, i) => i === 0 || s[0] - c.value[i - 1]![0] > 0.0009));
    for (let i = steps.length; i > 0; i -= 1) await act(async () => void probe.history().undo());
    assert.ok(probe.value() === START, 'the very list it was given');
    cleanup();
  }
});
