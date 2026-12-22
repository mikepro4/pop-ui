// The parts for choosing and typing under every kind of consumer (consumers.test-helper.ts): one gesture is one commit
// and one step of history, its end the same as under a consumer of commits only, undo back exactly to where it began; a
// cancel leaves nothing. And for a store that applies commits late, inside <HoldCommits>, a second gesture begins where
// the first ended.
import { dom } from './dom.test-helper.ts';
import { cleanup, mountTree, press } from './render.test-helper.ts';
import { frame, useTestClock } from './clock.test-helper.ts';
import { afterEach, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, type ReactElement } from 'react';
import { holds, inHold, judge, judgeTwo, newProbe, PLAIN_CONSUMERS, settle, typeInto, useConsumer, within, type Consumer, type Probe } from './consumers.test-helper.ts';
import { Segmented } from './segmented.ts';
import { Select } from './select.ts';
import { TextField, Textarea } from './text-field.ts';
import type { Commit } from './types.ts';
import { Checkbox, Switch } from './toggle.ts';

afterEach(cleanup);
useTestClock();
beforeEach((t) => {
  within.held = /inside <HoldCommits>/.test(t.name);
});

type Events<T> = { value: T; onInput(v: T): void; onCommit(c: Commit<T>): void; onCancel(v: T): void };
const at = (selector: string, n = 0) => dom.document.querySelectorAll<HTMLElement>(selector)[n]!;
const key = (type: 'keydown' | 'keyup', name: string, more: KeyboardEventInit = {}) =>
  act(async () => void dom.document.activeElement!.dispatchEvent(new dom.KeyboardEvent(type, { bubbles: true, cancelable: true, key: name, ...more })));
const focus = (el: HTMLElement) => act(async () => el.focus());

function mountPart<T>(consumer: Consumer, start: T, draw: (events: Events<T>) => ReactElement): Probe<T> {
  const probe = newProbe<T>(consumer, start);
  function Page() {
    const c = useConsumer(probe);
    return draw({ value: c.value, onInput: c.onInput, onCommit: c.onCommit as Events<T>['onCommit'], onCancel: c.onCancel });
  }
  mountTree(inHold(h(Page)));
  return probe;
}

const OPTIONS = ['a', 'b', 'c', 'd'];
const PARTS = {
  Segmented: (e: Events<string>) => h(Segmented, { label: 'Fit', options: OPTIONS, ...e }),
  Select: (e: Events<string>) => h(Select, { label: 'Fit', options: OPTIONS.map((value) => ({ value, label: value })), ...(e as unknown as Events<string | null>) }),
  TextField: (e: Events<string>) => h(TextField, { label: 'Name', ...e }),
  Textarea: (e: Events<string>) => h(Textarea, { label: 'Name', ...e }),
};
const field = () => at('.pu-textfield__input, .pu-textarea__input') as HTMLInputElement;

type Case = { part: keyof typeof PARTS; gesture: string; reference?: string; cancel?: boolean; run(probe: Probe<string>): Promise<void> };
const steps = async (probe: Probe<string>, ...names: string[]) => {
  for (const name of names) {
    await key('keydown', name);
    await act(async () => probe.tick());
  }
};
const rest = async (probe: Probe<string>, n: number) => {
  await act(async () => void at('[role="option"]', n).dispatchEvent(new dom.PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse', pointerId: 1, clientX: 10 + n, clientY: 5 })));
  await frame();
  await act(async () => probe.tick());
};
const write = async (probe: Probe<string>, ...texts: string[]) => {
  for (const text of texts) {
    await typeInto(field(), text);
    await act(async () => probe.tick());
  }
};

const CASES: Case[] = [
  { part: 'Segmented', gesture: 'a press', reference: 'c', run: async () => press(at('[role="radio"]', 2)) },
  {
    part: 'Segmented',
    gesture: '→ held to the end',
    reference: 'd',
    run: async (p) => {
      await focus(at('[role="radio"]'));
      await steps(p, 'ArrowRight');
      for (let i = 0; i < 4; i += 1) await key('keydown', 'ArrowRight', { repeat: true });
      await key('keyup', 'ArrowRight');
    },
  },
  {
    part: 'Segmented',
    gesture: '→ held, then Esc',
    cancel: true,
    run: async (p) => {
      await focus(at('[role="radio"]'));
      await steps(p, 'ArrowRight', 'Escape');
      await key('keyup', 'ArrowRight');
    },
  },
  {
    part: 'Select',
    gesture: 'two lines rested on, the second pressed',
    reference: 'c',
    run: async (p) => {
      press(at('.pu-select__field'));
      await rest(p, 1);
      await rest(p, 2);
      press(at('[role="option"]', 2));
    },
  },
  {
    part: 'Select',
    gesture: '↓ ↓ ↵',
    reference: 'c',
    run: async (p) => {
      await focus(at('.pu-select__field'));
      await steps(p, 'Enter', 'ArrowDown', 'ArrowDown', 'Enter');
    },
  },
  {
    part: 'Select',
    gesture: 'a line rested on, then Esc',
    cancel: true,
    run: async (p) => {
      press(at('.pu-select__field'));
      await rest(p, 1);
      await steps(p, 'Escape');
    },
  },
  ...(['TextField', 'Textarea'] as const).flatMap((part): Case[] => [
    {
      part,
      gesture: 'typed and kept',
      reference: 'abc',
      run: async (p) => {
        await focus(field());
        await write(p, 'ab', 'abc');
        await key('keydown', 'Enter', { metaKey: true });
      },
    },
    {
      part,
      gesture: 'typed and left',
      reference: 'ab',
      run: async (p) => {
        await focus(field());
        await write(p, 'ab');
        await act(async () => field().blur());
      },
    },
    {
      part,
      gesture: 'typed, then Esc',
      cancel: true,
      run: async (p) => {
        await focus(field());
        await write(p, 'ab', 'abc');
        await steps(p, 'Escape');
      },
    },
  ]),
];

for (const c of CASES)
  for (const consumer of PLAIN_CONSUMERS)
    test(`${c.part}: ${c.gesture}, under ${consumer}`, async () => {
      const probe = mountPart<string>(consumer, 'a', PARTS[c.part]);
      await c.run(probe);
      await settle(probe);
      holds(await judge(probe, c.cancel ? { cancelled: true } : { reference: c.reference }), `${c.part}, ${c.gesture}, ${consumer}`);
    });

for (const [name, part] of [['Switch', Switch], ['Checkbox', Checkbox]] as const)
  for (const consumer of PLAIN_CONSUMERS)
    test(`${name}: a press, under ${consumer}`, async () => {
      const probe = mountPart<boolean>(consumer, false, ({ value, onCommit }) => h(part, { label: 'Loop', value, onCommit }));
      await act(async () => at('.pu-toggle__input').click());
      await settle(probe);
      holds(await judge(probe, { reference: true }), `${name}, ${consumer}`);
    });

// A store that is silent, then applies the commit: the second gesture begins where the first ended.
const TWICE: Record<string, [keyof typeof PARTS, (p: Probe<string>) => Promise<void>]> = {
  'two presses': ['Segmented', async () => (press(at('[role="radio"]', 2)), press(at('[role="radio"]', 1)))],
  'two arrows': [
    'Segmented',
    async () => {
      await focus(at('[role="radio"]'));
      for (let i = 0; i < 2; i += 1) {
        await key('keydown', 'ArrowRight');
        await key('keyup', 'ArrowRight');
      }
    },
  ],
  'two choices': [
    'Select',
    async () => {
      for (const n of [2, 1]) {
        press(at('.pu-select__field'));
        press(at('[role="option"]', n));
      }
    },
  ],
  'two texts': [
    'TextField',
    async () => {
      await focus(field());
      for (const text of ['ab', 'abc']) {
        await typeInto(field(), text);
        await key('keydown', 'Enter');
      }
    },
  ],
};
for (const [gesture, [part, run]] of Object.entries(TWICE))
  test(`${part}: ${gesture} before a late store applies the first (CL), inside <HoldCommits>`, async () => {
    const probe = mountPart<string>('CL', 'a', PARTS[part]);
    await run(probe);
    holds(await judgeTwo(probe), `${part}, ${gesture}, CL`);
  });

test('Switch: two presses before a late store applies the first (CL), inside <HoldCommits>', async () => {
  const probe = mountPart<boolean>('CL', false, ({ value, onCommit }) => h(Switch, { label: 'Loop', value, onCommit }));
  await act(async () => at('.pu-toggle__input').click());
  await act(async () => at('.pu-toggle__input').click());
  holds(await judgeTwo(probe), 'Switch, CL');
});

for (const consumer of ['R=', 'R0'] as const)
  test(`a choice the application refuses is drawn as it was, under ${consumer}, inside <HoldCommits>`, async () => {
    const probe = mountPart<string>(consumer, 'a', PARTS.Segmented);
    press(at('[role="radio"]', 2));
    for (let i = 0; i < 40; i += 1) await frame();
    assert.equal(probe.commits.length, 1);
    assert.equal(at('[data-chosen]').textContent, 'a');
  });
