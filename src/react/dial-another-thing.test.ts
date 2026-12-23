// What a Dial goes on with by itself, on a page that gives it another thing meanwhile, in the orders in which the Dial hears
// of that last, or not at all: a listener the page made on the window before the scale was let go, for a press or for a key,
// and the page acting by itself (a timer, somebody else at work, an undo). Such a page asks first (keepEdits), and gives the
// Dial a `key` of the thing it edits: one commit, to the thing it began on, and nothing of it in the other, whichever way the
// page writes what it hears. The two may have the same number, and the page may apply all it hears or commits alone: from a
// number alone a Dial cannot tell that its thing is another, so it does not guess.
// Beside them the pages on which nothing of the kind has happened, though the number given back is not one the Dial has sent:
// there a flick runs on to its own rest.
import { dom, pointer } from './dom.test-helper.ts';
import { frame, useTestClock } from './clock.test-helper.ts';
import { cleanup, mount, typeKey } from './render.test-helper.ts';
import { pressWhere } from './press-where.test-helper.ts';
import { after, afterEach, before, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useEffect, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { Dial, STEP_RUN_MS } from './dial.ts';
import type { Commit } from './types.ts';
import { keepEdits } from './typing.ts';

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
const doc = dom.document;
const $ = <E extends Element = HTMLElement>(selector: string): E => doc.querySelector<E>(selector)!;
const running = (): boolean => doc.querySelector('.pu-dial[data-running]') !== null;
const GLOW = { label: 'Glow', step: 1, min: 0, max: 100, resetValue: 0 } as const;

async function flick(): Promise<void> {
  const by = { pointerType: 'touch', pointerId: 2 };
  const ruler = $('.pu-dial__ruler');
  await act(async () => pointer(ruler, 'pointerdown', 600, by));
  for (const x of [590, 570, 550, 530]) {
    await act(async () => pointer(ruler, 'pointermove', x, by));
    await frame();
  }
  await act(async () => pointer(ruler, 'pointerup', 530, { ...by, buttons: 0 }));
  assert.ok(running(), 'it runs on');
}
const GOES_ON: Readonly<Record<string, () => Promise<void>>> = {
  'a flick': flick,
  'plus pressed twice': async () => {
    for (let i = 0; i < 2; i += 1) pressWhere(doc.querySelectorAll('.pu-dial__step')[1]!, 'touch');
  },
};

// ---------------------------------------------------------------------------------------------------- another thing

type Page = { layers: Record<string, number>; chosen: string; told: string[]; choose(): void };
/** Two layers and one Dial, for the one that is chosen, by its `key`. It listens on the window from the moment it is there. */
function Panel({ page, start, inputs }: { page: Page; start: Record<string, number>; inputs: boolean }): ReactNode {
  const [layers, setLayers] = useState(start);
  const [chosen, choose] = useState('a');
  page.layers = layers;
  page.chosen = chosen;
  page.choose = () => {
    keepEdits(doc);
    flushSync(() => choose('b'));
  };
  const put = (value: number): void => setLayers((all) => ({ ...all, [chosen]: value }));
  useEffect(() => {
    const down = (event: Event): void => {
      if ((event.target as Element).id === 'b') page.choose();
    };
    const key = (event: KeyboardEvent): void => {
      if (event.key === 'b') page.choose();
    };
    dom.addEventListener('pointerdown', down, true);
    dom.addEventListener('keydown', key, true);
    return () => {
      dom.removeEventListener('pointerdown', down, true);
      dom.removeEventListener('keydown', key, true);
    };
  }, []);
  return h(
    'div',
    { 'data-density': 'touch' },
    h('button', { type: 'button', id: 'b' }, 'Layer b, on the canvas'),
    h(Dial, {
      key: chosen,
      ...GLOW,
      value: layers[chosen]!,
      onInput: (v: number) => {
        page.told.push(`${chosen}: input`);
        if (inputs) put(v);
      },
      onCommit: (c: Commit<number>) => {
        page.told.push(`${chosen}: ${c.from} to ${c.value}`);
        put(c.value);
      },
      onCancel: (from: number) => {
        page.told.push(`${chosen}: back`);
        put(from);
      },
    }),
  );
}
const CHOOSE: Readonly<Record<string, (page: Page) => void>> = {
  'by a press the page hears first': () => pressWhere($('#b'), 'touch'),
  'by a key the page hears first': () => void typeKey(doc.body, 'b'),
  'by the page itself': (page) => act(() => page.choose()),
};

for (const [way, choose] of Object.entries(CHOOSE))
  for (const [what, goOn] of Object.entries(GOES_ON))
    test(`${what}, then another thing chosen ${way}: one commit, to the thing it began on, and the other is left alone`, async () => {
      for (const b of [70, 20])
        for (const inputs of [true, false]) {
          const on = `${b === 20 ? 'the same number in both' : 'two numbers'}, ${inputs ? 'all it hears applied' : 'commits alone applied'}`;
          const page: Page = { layers: {}, chosen: '', told: [], choose() {} };
          mount(h(Panel, { page, start: { a: 20, b }, inputs }));
          await wait(32);
          await goOn();
          await wait(48);
          choose(page);
          assert.equal(page.chosen, 'b', on);
          for (let i = 0; i < 200 && running(); i += 1) await wait(16);
          await wait(STEP_RUN_MS + 100);
          const ends = page.told.filter((one) => !one.endsWith('input'));
          assert.equal(ends.length, 1, `${on}: ${ends.join(', ')}`);
          assert.match(ends[0]!, /^a: 20 to \d+$/, on);
          assert.ok(!page.told.includes('b: input'), `${on}: the other hears nothing`);
          assert.deepEqual(page.layers, { a: Number(ends[0]!.split(' ').at(-1)), b }, on);
          assert.equal($('.pu-dial__number').textContent, String(b), `${on}: and its own number is shown`);
          cleanup();
        }
    });

// ------------------------------------------------------------------------------- however the page writes what it hears

type All = { layers: { a?: number; b: number }; chosen: 'a' | 'b' };
type Write = (all: All, set: (next: All | ((was: All) => All)) => void, v: number) => void;
const withGlow = (all: All, id: 'a' | 'b', v: number): All => ({ ...all, layers: { ...all.layers, [id]: v } });
/** `all` is what the page had as the Dial was drawn. */
const WRITES: Readonly<Record<string, Write>> = {
  'to the layer the Dial was drawn with': ({ chosen }, set, v) => set((was) => withGlow(was, chosen, v)),
  'to that layer, if it is still there': ({ chosen }, set, v) => set((was) => (was.layers[chosen] === undefined ? was : withGlow(was, chosen, v))),
  'to that layer, and throws without it': ({ chosen }, set, v) => {
    if (now.layers[chosen] === undefined) throw new Error(`There is no layer ${chosen}`);
    set((was) => withGlow(was, chosen, v));
  },
  'its whole state': (all, set, v) => set(withGlow(all, all.chosen, v)),
  'to whatever is chosen by then': (_, set, v) => set((was) => withGlow(was, was.chosen, v)),
  'and draws at once': ({ chosen }, set, v) => flushSync(() => set((was) => withGlow(was, chosen, v))),
};
let now: All;
let set: (next: All) => void;
let told: string[] = [];
function Writes({ write }: { write: Write }): ReactNode {
  const [all, setAll] = useState<All>({ layers: { a: 20, b: 70 }, chosen: 'a' });
  now = all;
  set = setAll;
  const tell = (what: string, v: number): void => {
    told.push(`${all.chosen} ${what}`);
    write(all, setAll, v);
  };
  return h('div', { 'data-density': 'touch' }, h(Dial, { key: all.chosen, ...GLOW, value: all.layers[all.chosen]!, onInput: (v: number) => tell('input', v), onCommit: (c: Commit<number>) => tell('commit', c.value), onCancel: (v: number) => tell('cancel', v) }));
}
/** What the page does by itself, with what it holds once it has asked. */
const ACTS: Readonly<Record<string, () => void>> = {
  'chooses another layer': () => set({ ...now, chosen: 'b' }),
  'removes the layer': () => set({ layers: { b: now.layers.b }, chosen: 'b' }),
};

for (const [how, write] of Object.entries(WRITES))
  test(`a page that writes what it hears ${how}, asks, and then acts by itself: the number is kept, and what the page did stands`, async () => {
    for (const [what, goOn] of Object.entries(GOES_ON))
      for (const [does, itself] of Object.entries(ACTS)) {
        const on = `${what}, ${does}`;
        told = [];
        mount(h(Writes, { write }));
        await wait(32);
        await goOn();
        await wait(48);
        const { a: stands } = now.layers;
        act(() => {
          keepEdits(doc);
          itself();
        });
        await wait(STEP_RUN_MS + 100);
        assert.ok(stands! > 20, on);
        assert.deepEqual(now, { layers: does === 'removes the layer' ? { b: 70 } : { a: stands, b: 70 }, chosen: 'b' }, on);
        assert.deepEqual(told.filter((one) => one !== 'a input'), ['a commit'], on);
        assert.equal($('.pu-dial__number').textContent, '70', on);
        cleanup();
      }
  });

// ------------------------------------------------------------------------------------------- the same thing after all

/** How a page may give back another number than it was sent, with the same thing in hand. */
const KEEPS: Readonly<Record<string, { applies: 'all' | 'commits'; out(v: number): number; in(v: number, moves: number): number }>> = {
  'as it is': { applies: 'all', out: (v) => v, in: (v) => v },
  'as a share of one (57 % is 0.57, and 0.57 × 100 is 56.99999999999999)': { applies: 'all', out: (v) => v / 100, in: (v) => v * 100 },
  'snapped to tens': { applies: 'all', out: (v) => Math.round(v / 10) * 10, in: (v) => v },
  'held under a limit of its own': { applies: 'all', out: (v) => Math.min(v, 55), in: (v) => v },
  'read at a playhead that moves': { applies: 'commits', out: (v) => v, in: (v, moves) => v + (moves % 5) },
};
function Keeps({ how, told }: { how: (typeof KEEPS)[string]; told: { inputs: number[]; commits: number[][] } }): ReactNode {
  const [kept, keep] = useState(how.out(50));
  const [moves, move] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => move((n) => n + 1), 16);
    return () => clearInterval(timer);
  }, []);
  return h('div', { 'data-density': 'touch' }, h(Dial, {
    ...GLOW,
    // Longer than any flick runs: none is stopped by an end of it.
    max: 400,
    value: how.in(kept, moves),
    onInput: (v: number) => {
      told.inputs.push(v);
      if (how.applies === 'all') keep(how.out(v));
    },
    onCommit: (c: Commit<number>) => {
      told.commits.push([c.from, c.value]);
      keep(how.out(c.value));
    },
  }));
}

test('a page that gives back another number than it was sent, with the same thing in hand: a flick runs on to its own rest', async () => {
  let plain = 0;
  for (const [name, how] of Object.entries(KEEPS)) {
    const told = { inputs: [] as number[], commits: [] as number[][] };
    mount(h(Keeps, { how, told }));
    await wait(32);
    await flick();
    let frames = 0;
    for (; frames < 300 && running(); frames += 1) await wait(16);
    plain ||= frames;
    assert.ok(plain > 40, `a plain page: ${plain} frames`);
    assert.equal(frames, plain, name);
    assert.equal(told.commits.length, 1, name);
    assert.equal(told.commits[0]![1], told.inputs.at(-1), name);
    cleanup();
  }
});
