// Value (a track and a field) and ValueRow at a desk, their gestures under every kind of consumer
// (consumers.test-helper.ts): one commit, one step of history, the end the same as under a consumer of commits only,
// undo back exactly to where it began; Esc cancels.
import { dom, drawAt, frame, key, pointer } from './dom.test-helper.ts';
import { cleanup, mountTree } from './render.test-helper.ts';
import { afterEach, test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useState } from 'react';
import { within, inHold, PLAIN_CONSUMERS, holds, judge, judgeTwo, newProbe, pageSets, typeInto, useConsumer, type Consumer, type Probe } from './consumers.test-helper.ts';
import { Value, type ValueProps } from './value.ts';
import { ValueRow, type ValueRowProps } from './value-row.ts';

// The tests of a late store's commits held (CL, a refusal, a false answer) stand inside <HoldCommits>, by their names;
// every other test is outside it, as an application is by default.
beforeEach((t) => {
  within.held = /\(CL\)|under CL|answered false|inside <HoldCommits>/.test(t.name) && !/^As on main/.test(t.name);
});


afterEach(cleanup);

const TRACK = { label: 'Glow', look: 'track', min: 0, max: 2, step: 0.01, resetValue: 0, unit: 's' } as const;
const FIELD = { label: 'Width', look: 'field', prefix: 'W', step: 1, resetValue: 0, unit: 'px', min: -1000, max: 1000 } as const;

function mountValue(consumer: Consumer, start: number, spec: Partial<ValueProps>, row = false) {
  const probe = newProbe<number>(consumer, start);
  function Page() {
    const c = useConsumer(probe);
    const props = { ...spec, value: c.value, onInput: c.onInput, onCommit: c.onCommit, onCancel: c.onCancel } as ValueProps;
    return row ? h(ValueRow, props as unknown as ValueRowProps) : h(Value, props);
  }
  const t = mountTree(inHold(h(Page)));
  return { probe, t };
}

async function drag(probe: Probe<number>, el: Element, from: number, moves: readonly number[], mods: { shiftKey?: boolean; altKey?: boolean }[] = [], release = true) {
  await act(async () => pointer(el, 'pointerdown', from));
  for (const [i, x] of moves.entries()) {
    await act(async () => {
      pointer(el, 'pointermove', x, mods[i] ?? {});
      await frame();
    });
    await act(async () => probe.tick());
  }
  if (release) await act(async () => pointer(el, 'pointerup', moves.at(-1) ?? from, mods.at(-1) ?? {}));
}

async function heldKey(probe: Probe<number>, el: Element, name: string, repeats: number, more: { shiftKey?: boolean; altKey?: boolean } = {}, release = true) {
  await act(async () => key(el, 'keydown', name, more));
  await act(async () => probe.tick());
  for (let i = 0; i < repeats; i += 1) {
    await act(async () => key(el, 'keydown', name, { ...more, repeat: true }));
    await act(async () => probe.tick());
  }
  if (release) await act(async () => key(el, 'keyup', name, more));
}

type Case = { gesture: string; start: number; spec: Partial<ValueProps>; row?: boolean; cancel?: boolean; reference?: number; run(probe: Probe<number>, t: ReturnType<typeof mountTree>): Promise<void> };

const well = (t: ReturnType<typeof mountTree>) => {
  const el = t.q('.pu-value__well');
  drawAt(el, 1, 200, 24);
  return el;
};

const CASES: Case[] = [
  { gesture: 'track drag (mouse)', start: 0.64, spec: TRACK, run: (p, t) => drag(p, well(t), 10, [20, 40, 60, 80]) },
  { gesture: 'track drag, ⇧ pressed mid-drag', start: 0.64, spec: TRACK, run: (p, t) => drag(p, well(t), 10, [20, 40, 60, 80], [{}, {}, { shiftKey: true }, { shiftKey: true }]) },
  { gesture: 'track drag, ⌥ pressed mid-drag', start: 0.64, spec: TRACK, run: (p, t) => drag(p, well(t), 10, [20, 40, 60, 80], [{}, { altKey: true }, { altKey: true }, { altKey: true }]) },
  { gesture: 'track ↑ one press', start: 0.64, spec: TRACK, reference: 0.65, run: (p, t) => heldKey(p, well(t), 'ArrowUp', 0) },
  { gesture: 'track ↑ held (3 repeats)', start: 0.64, spec: TRACK, reference: 0.68, run: (p, t) => heldKey(p, well(t), 'ArrowUp', 3) },
  { gesture: 'track ⇧↑ held (3 repeats)', start: 0.64, spec: TRACK, reference: 1.04, run: (p, t) => heldKey(p, well(t), 'ArrowUp', 3, { shiftKey: true }) },
  { gesture: 'track PageUp held (2 repeats)', start: 0.64, spec: TRACK, reference: 0.94, run: (p, t) => heldKey(p, well(t), 'PageUp', 2) },
  {
    gesture: 'track ↑ held then Esc',
    start: 0.64,
    spec: TRACK,
    cancel: true,
    run: async (p, t) => {
      await heldKey(p, well(t), 'ArrowUp', 3, {}, false);
      await act(async () => key(dom.document.body, 'keydown', 'Escape'));
      await act(async () => key(well(t), 'keyup', 'ArrowUp'));
    },
  },
  {
    gesture: 'track ↑ held, Esc, then the key’s repeats (still down) and its release',
    start: 0.64,
    spec: TRACK,
    cancel: true,
    run: async (p, t) => {
      await heldKey(p, well(t), 'ArrowUp', 2, {}, false);
      await act(async () => key(dom.document.body, 'keydown', 'Escape'));
      for (let i = 0; i < 3; i += 1) {
        await act(async () => key(well(t), 'keydown', 'ArrowUp', { repeat: true }));
        await act(async () => p.tick());
      }
      await act(async () => key(well(t), 'keyup', 'ArrowUp'));
    },
  },
  {
    gesture: 'track ↑ held, Esc, its repeats, released, then ↑ pressed again',
    start: 0.64,
    spec: TRACK,
    reference: 0.65,
    run: async (p, t) => {
      await heldKey(p, well(t), 'ArrowUp', 2, {}, false);
      await act(async () => key(dom.document.body, 'keydown', 'Escape'));
      await act(async () => key(well(t), 'keydown', 'ArrowUp', { repeat: true }));
      await act(async () => key(well(t), 'keyup', 'ArrowUp'));
      await heldKey(p, well(t), 'ArrowUp', 0);
    },
  },
  {
    gesture: 'track ↑ held, → held too, Esc, then both repeat: only ↑ (ended as → began) commits, inside <HoldCommits> (outside it the second arrow begins from the value before the first one’s commit, as on main)',
    start: 0.64,
    spec: TRACK,
    reference: 0.66,
    run: async (_p, t) => {
      const el = well(t);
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
    gesture: 'track drag then Esc',
    start: 0.64,
    spec: TRACK,
    cancel: true,
    run: async (p, t) => {
      await drag(p, well(t), 10, [20, 40, 60], [], false);
      await act(async () => key(dom.document.body, 'keydown', 'Escape'));
      await act(async () => pointer(well(t), 'pointerup', 60));
    },
  },
  { gesture: 'track double click (reset)', start: 0.64, spec: TRACK, reference: 0, run: async (_p, t) => void (await act(async () => void well(t).dispatchEvent(new dom.MouseEvent('dblclick', { bubbles: true })))) },
  {
    gesture: 'menu Reset',
    start: 0.64,
    spec: TRACK,
    reference: 0,
    run: async (_p, t) => {
      await act(async () => void well(t).dispatchEvent(new dom.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 40, clientY: 30 })));
      await act(async () => (dom.document.querySelector('[data-pu-line="reset"]') as HTMLElement).click());
    },
  },
  {
    gesture: 'menu Paste "+0.5"',
    start: 0.64,
    spec: TRACK,
    reference: 1.14,
    run: async (_p, t) => {
      Object.defineProperty(dom.navigator, 'clipboard', { configurable: true, value: { readText: () => Promise.resolve('+0.5'), writeText: () => Promise.resolve() } });
      await act(async () => void well(t).dispatchEvent(new dom.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 40, clientY: 30 })));
      await act(async () => (dom.document.querySelector('[data-pu-line="paste"]') as HTMLElement).click());
      await act(async () => new Promise((r) => setTimeout(r, 5)));
    },
  },
  // ---- field
  { gesture: 'field prefix scrub', start: 10, spec: FIELD, run: (p, t) => drag(p, t.q('.pu-value__prefix'), 100, [104, 120, 140]) },
  { gesture: 'field prefix scrub, ⇧ mid-drag', start: 10, spec: FIELD, run: (p, t) => drag(p, t.q('.pu-value__prefix'), 100, [104, 120, 140, 160], [{}, {}, { shiftKey: true }, { shiftKey: true }]) },
  { gesture: 'field prefix scrub, ⌥ throughout', start: 10, spec: FIELD, run: (p, t) => drag(p, t.q('.pu-value__prefix'), 100, [104, 120, 140], [{ altKey: true }, { altKey: true }, { altKey: true }]) },
  {
    gesture: 'field typed "42" ↵',
    start: 10,
    spec: FIELD,
    reference: 42,
    run: async (_p, t) => {
      const input = t.q<HTMLInputElement>('input');
      await act(async () => input.focus());
      await typeInto(input, '42');
      await act(async () => key(input, 'keydown', 'Enter'));
    },
  },
  {
    gesture: 'field typed "+10" ↵',
    start: 10,
    spec: FIELD,
    reference: 20,
    run: async (_p, t) => {
      const input = t.q<HTMLInputElement>('input');
      await act(async () => input.focus());
      await typeInto(input, '+10');
      await act(async () => key(input, 'keydown', 'Enter'));
    },
  },
  {
    gesture: 'field typed "*2" ↵',
    start: 10,
    spec: FIELD,
    reference: 20,
    run: async (_p, t) => {
      const input = t.q<HTMLInputElement>('input');
      await act(async () => input.focus());
      await typeInto(input, '*2');
      await act(async () => key(input, 'keydown', 'Enter'));
    },
  },
  {
    gesture: 'field ↑ ↑ ↑ (separate presses) then ↵',
    start: 10,
    spec: FIELD,
    reference: 13,
    run: async (p, t) => {
      const input = t.q<HTMLInputElement>('input');
      await act(async () => input.focus());
      for (let i = 0; i < 3; i += 1) {
        await act(async () => key(input, 'keydown', 'ArrowUp'));
        await act(async () => p.tick());
        await act(async () => key(input, 'keyup', 'ArrowUp'));
      }
      await act(async () => key(input, 'keydown', 'Enter'));
    },
  },
  {
    gesture: 'field ↑ held (3 repeats) then blur',
    start: 10,
    spec: FIELD,
    reference: 14,
    run: async (p, t) => {
      const input = t.q<HTMLInputElement>('input');
      await act(async () => input.focus());
      await heldKey(p, input, 'ArrowUp', 3);
      await act(async () => input.blur());
    },
  },
  {
    gesture: 'field typed "+10" then ↑ then ↵',
    start: 10,
    spec: FIELD,
    reference: 21,
    run: async (p, t) => {
      const input = t.q<HTMLInputElement>('input');
      await act(async () => input.focus());
      await typeInto(input, '+10');
      await act(async () => key(input, 'keydown', 'ArrowUp'));
      await act(async () => p.tick());
      await act(async () => key(input, 'keyup', 'ArrowUp'));
      await act(async () => key(input, 'keydown', 'Enter'));
    },
  },
  {
    gesture: 'field ↑ ↑ then Esc',
    start: 10,
    spec: FIELD,
    cancel: true,
    run: async (p, t) => {
      const input = t.q<HTMLInputElement>('input');
      await act(async () => input.focus());
      for (let i = 0; i < 2; i += 1) {
        await act(async () => key(input, 'keydown', 'ArrowUp'));
        await act(async () => p.tick());
        await act(async () => key(input, 'keyup', 'ArrowUp'));
      }
      await act(async () => key(input, 'keydown', 'Escape'));
    },
  },
  {
    gesture: 'field ↑ ↑ then ⌘Z in the field (puts back)',
    start: 10,
    spec: FIELD,
    cancel: true,
    run: async (p, t) => {
      const input = t.q<HTMLInputElement>('input');
      await act(async () => input.focus());
      for (let i = 0; i < 2; i += 1) {
        await act(async () => key(input, 'keydown', 'ArrowUp'));
        await act(async () => p.tick());
        await act(async () => key(input, 'keyup', 'ArrowUp'));
      }
      await act(async () => key(input, 'keydown', 'z', { metaKey: true }));
      await act(async () => input.blur());
    },
  },
  {
    gesture: 'field ↑ in field then prefix scrub (two gestures)',
    start: 10,
    spec: FIELD,
    run: async (p, t) => {
      const input = t.q<HTMLInputElement>('input');
      await act(async () => input.focus());
      await act(async () => key(input, 'keydown', 'ArrowUp'));
      await act(async () => p.tick());
      await act(async () => key(input, 'keyup', 'ArrowUp'));
      await drag(p, t.q('.pu-value__prefix'), 100, [104, 120]);
    },
  },
  // ---- the row
  { gesture: 'row: name scrub', start: 0.64, spec: TRACK, row: true, run: (p, t) => drag(p, t.q('.pu-value-row__name'), 100, [104, 120, 140]) },
  { gesture: 'row: track drag', start: 0.64, spec: TRACK, row: true, run: (p, t) => drag(p, well(t), 10, [20, 40, 60]) },
  { gesture: 'row: ↑ held on track', start: 0.64, spec: TRACK, row: true, reference: 0.68, run: (p, t) => heldKey(p, well(t), 'ArrowUp', 3) },
  { gesture: 'row: name double click (reset)', start: 0.64, spec: TRACK, row: true, reference: 0, run: async (_p, t) => void (await act(async () => void t.q('.pu-value-row__name').dispatchEvent(new dom.MouseEvent('dblclick', { bubbles: true })))) },
];

// The two-gesture case is judged on its own below.
const SINGLE = CASES.filter((c) => !c.gesture.includes('two gestures'));

for (const c of SINGLE) {
  const reference: { end?: number | undefined } = { end: c.reference };
  for (const consumer of PLAIN_CONSUMERS)
    test(`${c.row ? 'ValueRow' : 'Value'}, ${c.gesture}, under ${consumer}`, async () => {
      const { probe, t } = mountValue(consumer, c.start, c.spec, c.row);
      await c.run(probe, t);
      if (consumer === 'C' && reference.end === undefined) reference.end = probe.commits.at(-1)?.value;
      holds(await judge(probe, { reference: reference.end, cancelled: Boolean(c.cancel) }), `${c.row ? 'ValueRow' : 'Value'}, ${c.gesture}, ${consumer}`);
      // Then the page sets a value of its own: drawn at once, and the next gesture (a reset) begins from it.
      const field = c.spec.look === 'field';
      const fresh = field ? 77 : 1.5;
      const drawn = () => (field ? t.q<HTMLInputElement>('input').value : t.q('.pu-value__number').textContent ?? '');
      const on = c.row ? t.q('.pu-value-row__name') : field ? t.q('.pu-value__prefix') : well(t);
      const reset = async () => void (await act(async () => void on.dispatchEvent(new dom.MouseEvent('dblclick', { bubbles: true }))));
      holds(await pageSets(probe, fresh, drawn, field ? /^77$/ : /^1\.50$/, reset), `${c.gesture}, ${consumer}, then the page sets a value`);
    });
}

// Two gestures in a row: two steps, each undone exactly; under L the second begins before the first's commit is back.
for (const consumer of ['C', 'E', 'E″', 'L'] as const)
  test(`Value: ↑ in the field, then its letter scrubbed: two steps, each undone exactly, under ${consumer}`, async () => {
    const { probe, t } = mountValue(consumer, 10, FIELD);
    const input = t.q<HTMLInputElement>('input');
    await act(async () => input.focus());
    await act(async () => key(input, 'keydown', 'ArrowUp'));
    await act(async () => probe.tick());
    await act(async () => key(input, 'keyup', 'ArrowUp'));
    await drag(probe, t.q('.pu-value__prefix'), 100, [104, 120]);
    holds(await judgeTwo(probe), `Value, two gestures, ${consumer}`);
  });

// Before a late consumer has applied the first gesture's commit, a second gesture begins where the first ended (the
// part holds its commit until it is applied: commit-hold.ts), not from the value still given, a stale one.
test('Value: two track drags, the first one’s commit not yet come back (CL): the second begins where the first ended', async () => {
  const { probe, t } = mountValue('CL', 0.64, TRACK);
  const w = well(t);
  // No tick between the first release and the second press: the first commit has not been applied yet.
  for (const [a, z] of [[10, 40], [40, 70]] as const) {
    await act(async () => pointer(w, 'pointerdown', a));
    for (const x of [a + 10, a + 20, z])
      await act(async () => {
        pointer(w, 'pointermove', x);
        await frame();
      });
    await act(async () => pointer(w, 'pointerup', z));
  }
  holds(await judgeTwo(probe), 'Value, two track drags, CL');
});

// The same under L for each way a second gesture begins: a key, a reset, typing, and a scrub after typing.
for (const [what, second, field] of [
  ['a held arrow', async (p: Probe<number>, t: ReturnType<typeof mountTree>) => heldKey(p, well(t), 'ArrowUp', 1), false],
  ['a double click (reset)', async (_p: Probe<number>, t: ReturnType<typeof mountTree>) => void (await act(async () => void well(t).dispatchEvent(new dom.MouseEvent('dblclick', { bubbles: true })))), false],
  [
    'menu Paste "+0.5"',
    async (_p: Probe<number>, t: ReturnType<typeof mountTree>) => {
      Object.defineProperty(dom.navigator, 'clipboard', { configurable: true, value: { readText: () => Promise.resolve('+0.5'), writeText: () => Promise.resolve() } });
      await act(async () => void well(t).dispatchEvent(new dom.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 40, clientY: 30 })));
      await act(async () => (dom.document.querySelector('[data-pu-line="paste"]') as HTMLElement).click());
      await act(async () => new Promise((r) => setTimeout(r, 5)));
    },
    false,
  ],
  [
    'typed "+1" ↵',
    async (_p: Probe<number>, t: ReturnType<typeof mountTree>) => {
      const input = t.q<HTMLInputElement>('input');
      await act(async () => input.focus());
      await typeInto(input, '+1');
      await act(async () => key(input, 'keydown', 'Enter'));
    },
    true,
  ],
] as const)
  test(`Value: a drag, then at once ${what}, the drag’s commit not yet come back (CL): two steps, each its own`, async () => {
    const { probe, t } = mountValue('CL', field ? 10 : 0.64, field ? FIELD : TRACK);
    const on = field ? t.q('.pu-value__prefix') : well(t);
    await act(async () => pointer(on, 'pointerdown', 10));
    for (const x of [20, 40, 60])
      await act(async () => {
        pointer(on, 'pointermove', x);
        await frame();
      });
    await act(async () => pointer(on, 'pointerup', 60));
    await second(probe, t);
    holds(await judgeTwo(probe), `Value, a drag then ${what}, CL`);
  });

test('Value under CL: from the commit until the consumer applies it, the number and the fill drawn are the commit’s, never an older one', async () => {
  const { probe, t } = mountValue('CL', 0.64, TRACK);
  const w = well(t);
  await act(async () => pointer(w, 'pointerdown', 10));
  // One tick after the first move only: that input lands after the commit is sent, before the commit does.
  for (const [i, x] of [20, 60].entries()) {
    await act(async () => {
      pointer(w, 'pointermove', x);
      await frame();
    });
    if (i === 0) await act(async () => probe.tick());
  }
  await act(async () => pointer(w, 'pointerup', 60));
  const end = probe.commits[0]!.value;
  const drawn = () => [t.q('.pu-value__number').textContent, t.q<HTMLElement>('.pu-value__fill').style.width, w.getAttribute('aria-valuenow')].join(' ');
  const atEnd = drawn();
  assert.ok(atEnd.startsWith(String(end.toFixed(2))), atEnd);
  // Its inputs, then its commit, land one tick at a time.
  for (let i = 0; i < 6; i += 1) {
    await act(async () => probe.tick());
    assert.equal(drawn(), atEnd, `tick ${i + 1}: given ${probe.value()}`);
  }
  assert.equal(probe.value(), end);
});

test('ValueRow: its name scrubbed, then at once its track dragged, the scrub’s commit not yet come back (CL): two steps', async () => {
  const { probe, t } = mountValue('CL', 0.64, TRACK, true);
  const name = t.q('.pu-value-row__name');
  await act(async () => pointer(name, 'pointerdown', 100));
  for (const x of [104, 120, 140])
    await act(async () => {
      pointer(name, 'pointermove', x);
      await frame();
    });
  await act(async () => pointer(name, 'pointerup', 140));
  const w = well(t);
  await act(async () => pointer(w, 'pointerdown', 10));
  for (const x of [20, 40])
    await act(async () => {
      pointer(w, 'pointermove', x);
      await frame();
    });
  await act(async () => pointer(w, 'pointerup', 40));
  holds(await judgeTwo(probe), 'ValueRow, scrub then track, CL');
});

test('Value: a drag that comes back where it began commits nothing, and what is drawn after it is what is given (here a change from outside made during it)', async () => {
  let set: (v: number) => void = () => {};
  const commits: unknown[] = [];
  function Page() {
    const [value, setValue] = useState(0.64);
    set = setValue;
    return h(Value, { ...TRACK, value, onCommit: (c: unknown) => void commits.push(c) } as ValueProps);
  }
  const t = mountTree(inHold(h(Page)));
  const w = well(t);
  await act(async () => pointer(w, 'pointerdown', 10));
  for (const x of [40, 10]) {
    await act(async () => {
      pointer(w, 'pointermove', x);
      await frame();
    });
    if (x === 40) await act(async () => set(1.5));
  }
  await act(async () => pointer(w, 'pointerup', 10));
  assert.equal(commits.length, 0);
  assert.equal(t.q('.pu-value__number').textContent, '1.50');
});

test('As on main, outside <HoldCommits> (the answer to a late store), under CL: Value: two track drags begins the second from what the store gives', async () => {
  const { probe, t } = mountValue('CL', 0.64, TRACK);
  const w = well(t);
  // No tick between the first release and the second press: the first commit has not been applied yet.
  for (const [a, z] of [[10, 40], [40, 70]] as const) {
    await act(async () => pointer(w, 'pointerdown', a));
    for (const x of [a + 10, a + 20, z])
      await act(async () => {
        pointer(w, 'pointermove', x);
        await frame();
      });
    await act(async () => pointer(w, 'pointerup', z));
  }
  PIN(await judgeTwo(probe), 'Value, two track drags, CL outside', 'stale');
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

test('Value: a drag, held keys and typing that came back where they began are each one cancel, no commit', async () => {
  const { probe, t } = mountValue('C', 10, FIELD);
  await drag(probe, t.q('.pu-value__prefix'), 100, [120, 100]);
  const input = t.q<HTMLInputElement>('input');
  await act(async () => input.focus());
  await act(async () => key(input, 'keydown', 'ArrowUp'));
  await act(async () => key(input, 'keydown', 'ArrowDown'));
  await act(async () => key(input, 'keydown', 'Enter'));
  // At its max, ↑ held moves nothing: one cancel.
  const w = mountValue('C', 2, TRACK);
  await act(async () => key(well(w.t), 'keydown', 'ArrowUp'));
  await act(async () => key(well(w.t), 'keydown', 'ArrowUp', { repeat: true }));
  await act(async () => key(well(w.t), 'keyup', 'ArrowUp'));
  assert.equal(probe.commits.length + w.probe.commits.length, 0);
  assert.equal(probe.cancels.length, 2, 'the scrub back, and ↑ ↓ ↵ in the field');
  assert.equal(w.probe.cancels.length, 1, '↑ held at the max');
});
