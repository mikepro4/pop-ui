// The colour parts under every kind of consumer (consumers.test-helper.ts): one gesture is one commit and one step of
// history, its end the same as under a consumer of commits only, undo back exactly to where it began, its link too; a
// cancel leaves nothing. And for a store that applies commits late, inside <HoldCommits>, a second gesture begins where
// the first ended.
import { dom, pointer } from './dom.test-helper.ts';
import { cleanup, mountTree, placeAt, press } from './render.test-helper.ts';
import { frame, useTestClock } from './clock.test-helper.ts';
import { afterEach, beforeEach, test } from 'node:test';
import { act, createElement as h, type ReactElement } from 'react';
import { CONSUMERS, holds, inHold, judge, judgeTwo, newProbe, settle, typeInto, useConsumer, within, type Consumer, type Probe } from './consumers.test-helper.ts';
import { ColourPicker } from './colour-picker.ts';
import { ColourValue } from './colour-value.ts';
import type { LinkedColour } from './palette-context.ts';
import type { Commit } from './types.ts';

afterEach(cleanup);
useTestClock();
beforeEach((t) => {
  within.held = /inside <HoldCommits>/.test(t.name);
});

type Events = { value: LinkedColour; onInput(v: LinkedColour): void; onCommit(c: Commit<LinkedColour>): void; onCancel(v: LinkedColour): void };
const START: LinkedColour = { value: '#3cb4c8', link: 'lagoon' };
const PALETTE = [{ id: 'lagoon', name: 'Lagoon', value: '#3cb4c8' }, { id: 'coral', name: 'Coral', value: '#ff6f4e' }];
const PARTS = {
  ColourPicker: (e: Events) => h(ColourPicker, { inline: true, open: true, onOpenChange() {}, palette: PALETTE, ...e }),
  ColourValue: (e: Events) => h(ColourValue, { label: 'Ground', palette: PALETTE, ...e }),
  'ColourPicker under a finger': (e: Events) => h('div', { 'data-density': 'touch' }, h(ColourPicker, { inline: true, open: true, onOpenChange() {}, palette: PALETTE, ...e })),
};
type Part = keyof typeof PARTS;

function show(part: Part, consumer: Consumer): Probe<LinkedColour> {
  const probe = newProbe<LinkedColour>(consumer, START);
  const draw = PARTS[part] as (e: Events) => ReactElement;
  function Page() {
    const c = useConsumer(probe, (v) => ({ ...v }));
    return draw({ value: c.value, onInput: c.onInput, onCommit: c.onCommit as Events['onCommit'], onCancel: c.onCancel });
  }
  mountTree(inHold(h(Page)));
  if (part === 'ColourValue') press(at('.pu-colourvalue__field'));
  const field = at('.pu-colourpicker__field');
  placeAt(field, { left: 0, top: 0, width: 224, height: 132 });
  for (const [prop, value] of Object.entries({ offsetLeft: 8, offsetTop: 8, offsetWidth: 208, offsetHeight: 116 })) Object.defineProperty(field.querySelector('.pu-colourpicker__area')!, prop, { configurable: true, value });
  return probe;
}
const at = (selector: string, n = 0) => dom.document.querySelectorAll<HTMLElement>(selector)[n]!;
const key = (type: 'keydown' | 'keyup', name: string, more: KeyboardEventInit = {}) => act(async () => void dom.document.activeElement!.dispatchEvent(new dom.KeyboardEvent(type, { bubbles: true, cancelable: true, key: name, ...more })));
const focus = (el: HTMLElement) => act(async () => el.focus());
async function drag(probe: Probe<LinkedColour>, points: [number, number][], end: 'up' | 'esc' = 'up'): Promise<void> {
  const field = at('.pu-colourpicker__field');
  for (const [i, [x, y]] of points.entries()) {
    await act(async () => pointer(field, i ? 'pointermove' : 'pointerdown', x, { y }));
    await frame();
    await act(async () => probe.tick());
  }
  if (end === 'esc') await key('keydown', 'Escape');
  await act(async () => pointer(field, 'pointerup', points.at(-1)![0], { y: points.at(-1)![1] }));
}
async function type(selector: string, text: string, n = 0): Promise<void> {
  await focus(at(selector, n));
  await typeInto(at(selector, n) as HTMLInputElement, text);
  await key('keydown', 'Enter');
}

type Case = { part: Part; gesture: string; cancel?: boolean; run(probe: Probe<LinkedColour>): Promise<void> };
const CASES: Case[] = [
  ...(['ColourPicker', 'ColourValue'] as const).flatMap((part): Case[] => [
    { part, gesture: 'a drag on the field', run: (p) => drag(p, [[20, 20], [120, 40], [200, 60]]) },
    { part, gesture: 'a drag, then Esc', cancel: true, run: (p) => drag(p, [[20, 20], [120, 40]], 'esc') },
    { part, gesture: 'one of the palette', run: async () => press(at('.pu-swatch[aria-label="Coral"]')) },
    { part, gesture: 'a code typed', run: () => type('.pu-colourpicker__code input', 'rgb(1 2 3)') },
  ]),
  {
    part: 'ColourPicker',
    gesture: '← held',
    run: async (p) => {
      await focus(at('.pu-colourpicker__field'));
      for (let i = 0; i < 4; i += 1) {
        await key('keydown', 'ArrowLeft', { repeat: i > 0 });
        await act(async () => p.tick());
      }
      await key('keyup', 'ArrowLeft');
    },
  },
  {
    part: 'ColourPicker',
    gesture: 'a number stepped twice, then kept',
    run: async (p) => {
      await focus(at('.pu-colourpicker__numbers input'));
      for (let i = 0; i < 2; i += 1) {
        await key('keydown', 'ArrowUp');
        await act(async () => p.tick());
      }
      await key('keydown', 'Enter');
    },
  },
  {
    part: 'ColourPicker under a finger',
    gesture: 'a dial stepped',
    run: async (p) => {
      await focus(at('.pu-dial__ruler', 2));
      await key('keydown', 'ArrowUp', { shiftKey: true });
      await act(async () => p.tick());
      await key('keyup', 'ArrowUp');
    },
  },
];

const ends = new Map<string, LinkedColour>();
for (const c of CASES)
  for (const consumer of CONSUMERS)
    test(`${c.part}: ${c.gesture}, under ${consumer}`, async () => {
      const probe = show(c.part, consumer);
      await c.run(probe);
      await settle(probe);
      // C runs first: its end is the one the others are held to.
      const name = `${c.part}, ${c.gesture}`;
      if (consumer === 'C' && !c.cancel && probe.commits[0]) ends.set(name, probe.commits[0].value);
      holds(await judge(probe, c.cancel ? { cancelled: true } : { reference: ends.get(name) }), `${name}, ${consumer}`);
    });

const TWICE: Record<string, [Part, (p: Probe<LinkedColour>) => Promise<void>]> = {
  'two drags': ['ColourPicker', async (p) => (await drag(p, [[20, 20], [100, 40]]), await drag(p, [[200, 60], [60, 90]]))],
  'two drags in its popover': ['ColourValue', async (p) => (await drag(p, [[20, 20], [100, 40]]), await drag(p, [[200, 60], [60, 90]]))],
  'two named colours': ['ColourPicker', async () => (press(at('.pu-swatch[aria-label="Coral"]')), press(at('.pu-swatch[aria-label="Lagoon"]')))],
  'two arrows': [
    'ColourPicker',
    async () => {
      await focus(at('.pu-colourpicker__field'));
      for (let i = 0; i < 2; i += 1) {
        await key('keydown', 'ArrowLeft');
        await key('keyup', 'ArrowLeft');
      }
    },
  ],
};
for (const [gesture, [part, run]] of Object.entries(TWICE))
  test(`${part}: ${gesture} before a late store applies the first (CL), inside <HoldCommits>`, async () => {
    const probe = show(part, 'CL');
    await run(probe);
    holds(await judgeTwo(probe), `${part}, ${gesture}, CL`);
  });
