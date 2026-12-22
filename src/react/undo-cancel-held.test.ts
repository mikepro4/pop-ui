// Inside <HoldCommits>: a gesture begun from a commit the application has not taken, and cancelled, hands back what
// the application holds, however long it lasted. The application here answers a commit at once with its own limit:
// already at the limit, its answer is the value it had (it looks like silence, so the part holds its commit for up to
// the bound). A second gesture begun at once from the held commit ends 100 ms later (inside the bound) or 450 ms later
// (past it), by coming back where it began or by Esc: its cancel hands back the limit, and the store stays there.
import { dom, drawAt, key, pointer } from './dom.test-helper.ts';
import { frame, useTestClock } from './clock.test-helper.ts';
import { afterEach, test, after, before, mock } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useState, type ReactNode } from 'react';
import { bezierOf, spell } from '../time/ease.ts';
import type { Ease } from '../time/types.ts';
import { HoldCommits } from './commit-hold.ts';
import { cleanup, mountTree, sizeAll } from './render.test-helper.ts';
import { Value, type ValueProps } from './value.ts';
import { Dial, type DialProps } from './dial.ts';
import { Frame } from './frame.ts';
import { Handle } from './handle.ts';
import { BezierPad } from './bezier-pad.ts';
import type { Commit } from './types.ts';

let unsize: (() => void) | null = null;
// Time is the file's own: frames and performance.now are the test clock's (a frame is 16 ms of it), and the timers
// are mocked and moved on with it, so "100 ms later" is inside the 400 ms bound and "450 ms later" past it, and a
// store's delay is what the test says, however busy the machine is.
useTestClock();
before(() => mock.timers.enable({ apis: ['setTimeout', 'setInterval'] }));
after(() => mock.timers.reset());

/** Time passing on the file's clock: a frame every 16 ms, and the timers due in that time. */
async function wait(ms: number): Promise<void> {
  for (let left = ms; left > 0; left -= 16) {
    await frame();
    await act(async () => mock.timers.tick(Math.min(16, left)));
  }
}

afterEach(() => {
  cleanup();
  unsize?.();
  unsize = null;
});

/** A store that applies a commit at once, through its own limit, and a cancel as it is told. */
function useLimited<T>(start: T, limit: (v: T) => T, out: { now: T; cancels: T[] }) {
  const [value, setValue] = useState<T>(start);
  out.now = value;
  return {
    value,
    onCommit: (c: Commit<T>) => setValue(limit(c.value)),
    onCancel: (from: T) => {
      out.cancels.push(from);
      setValue(from);
    },
  };
}

type Part<T> = {
  start: T;
  mount(out: { now: T; cancels: T[] }): void;
  /** The first gesture, which the store answers with the value it had. */
  first(): Promise<void>;
  /** The second, begun at once: it has sent input and goes on. */
  begin(): Promise<void>;
  /** Its end by coming back where it began. */
  back(): Promise<void>;
  /** Its end by Esc. */
  esc(): Promise<void>;
};

const moved = async (el: Element, xs: readonly (number | [number, number])[]) => {
  for (const x of xs)
    await act(async () => {
      if (typeof x === 'number') pointer(el, 'pointermove', x);
      else pointer(el, 'pointermove', x[0], { y: x[1] });
      await frame();
    });
};
const escape = () => act(async () => key(dom.document.body, 'keydown', 'Escape'));

// Value: a track of 0 to 2, 200 px wide (a pixel is 0.01); the store's limit is 1.
const valuePart = (): Part<number> => {
  const w = () => {
    const el = dom.document.querySelector<HTMLElement>('.pu-value__well')!;
    drawAt(el, 1, 200, 24);
    return el;
  };
  return {
    start: 1,
    mount(out) {
      function Page(): ReactNode {
        const c = useLimited(1, (v: number) => Math.min(v, 1), out);
        return h(Value, { label: 'Glow', look: 'track', min: 0, max: 2, step: 0.01, resetValue: 0, ...c } as ValueProps);
      }
      mountTree(h(HoldCommits, null, h(Page)));
    },
    async first() {
      await act(async () => pointer(w(), 'pointerdown', 10));
      await moved(w(), [30, 40]);
      await act(async () => pointer(w(), 'pointerup', 40));
    },
    async begin() {
      await act(async () => pointer(w(), 'pointerdown', 40));
      await moved(w(), [60, 80]);
    },
    async back() {
      await moved(w(), [40]);
      await act(async () => pointer(w(), 'pointerup', 40));
    },
    async esc() {
      await escape();
      await act(async () => pointer(w(), 'pointerup', 80));
    },
  };
};

// The Dial: its ruler dragged to the left turns the value up; the store's limit is 1.
const dialPart = (): Part<number> => {
  const ruler = () => dom.document.querySelector<HTMLElement>('.pu-dial__ruler')!;
  return {
    start: 1,
    mount(out) {
      function Page(): ReactNode {
        const c = useLimited(1, (v: number) => Math.min(v, 1), out);
        return h(Dial, { label: 'Glow', unit: 's', min: 0, max: 2, step: 0.01, resetValue: 0, ...c } as DialProps);
      }
      mountTree(h(HoldCommits, null, h(Page)));
    },
    async first() {
      await act(async () => pointer(ruler(), 'pointerdown', 400));
      await moved(ruler(), [390, 360, 340]);
      await act(async () => pointer(ruler(), 'pointerup', 340, { buttons: 0 }));
    },
    async begin() {
      await act(async () => pointer(ruler(), 'pointerdown', 400));
      await moved(ruler(), [390, 370]);
    },
    async back() {
      await moved(ruler(), [400]);
      await act(async () => pointer(ruler(), 'pointerup', 400, { buttons: 0 }));
    },
    async esc() {
      await escape();
      await act(async () => pointer(ruler(), 'pointerup', 370, { buttons: 0 }));
    },
  };
};

// A Handle on a picture of 400 by 200 px; the store's limit is x 0.6.
type Place = { x: number; y: number };
const handlePart = (): Part<Place> => {
  const button = () => dom.document.querySelector<HTMLElement>('.pu-handle')!;
  return {
    start: { x: 0.6, y: 0.5 },
    mount(out) {
      unsize = sizeAll('pu-frame__picture', 400, 200);
      function Page(): ReactNode {
        const c = useLimited<Place>({ x: 0.6, y: 0.5 }, (v) => ({ x: Math.min(v.x, 0.6), y: v.y }), out);
        return h(Frame, { title: 'Glow' }, h(Handle, { kind: 'point', label: 'Glow', x: c.value.x, y: c.value.y, onInput: () => {}, onCommit: c.onCommit, onCancel: c.onCancel }));
      }
      mountTree(h(HoldCommits, null, h(Page)));
    },
    async first() {
      await act(async () => pointer(button(), 'pointerdown', 10, { y: 10 }));
      await moved(button(), [[30, 10], [50, 10]]);
      await act(async () => pointer(button(), 'pointerup', 50, { y: 10 }));
    },
    async begin() {
      await act(async () => pointer(button(), 'pointerdown', 10, { y: 10 }));
      await moved(button(), [[30, 10], [50, 10]]);
    },
    async back() {
      await moved(button(), [[10, 10]]);
      await act(async () => pointer(button(), 'pointerup', 10, { y: 10 }));
    },
    async esc() {
      await act(async () => key(button(), 'keydown', 'Escape'));
      await act(async () => pointer(button(), 'pointerup', 50, { y: 10 }));
    },
  };
};

// BezierPad, by its keys (one of the parts that step by keys) and a drag: the store's limit is the first handle's x at
// 0.5, where it stands.
const padPart = (): Part<Ease> => {
  const start = spell([0.5, 0.1, 0.25, 1]);
  const knob = () => dom.document.querySelectorAll<HTMLElement>('.pu-bezierpad__handle')[0]!;
  const pad = () => dom.document.querySelector<HTMLElement>('.pu-bezierpad__pad')!;
  const at = (): [number, number] => {
    const m = /translate\(([-\d.]+) ([-\d.]+)\)/.exec(knob().getAttribute('transform') ?? '')!;
    return [Number(m[1]), Number(m[2])];
  };
  let grabbed: [number, number] = [0, 0];
  return {
    start,
    mount(out) {
      function Page(): ReactNode {
        const c = useLimited<Ease>(start, (v) => {
          const b = bezierOf(v)!;
          return spell([Math.min(b[0], 0.5), b[1], b[2], b[3]]);
        }, out);
        return h(BezierPad, { ease: c.value, onCommit: c.onCommit, onCancel: c.onCancel });
      }
      mountTree(h(HoldCommits, null, h(Page)));
      drawAt(pad(), 1, 200, 132);
    },
    async first() {
      await act(async () => key(knob(), 'keydown', 'ArrowRight'));
      await act(async () => key(knob(), 'keyup', 'ArrowRight'));
    },
    async begin() {
      grabbed = at();
      await act(async () => pointer(pad(), 'pointerdown', grabbed[0], { y: grabbed[1] }));
      await moved(pad(), [[grabbed[0] + 5, grabbed[1]], [grabbed[0] + 20, grabbed[1] - 10]]);
    },
    async back() {
      await moved(pad(), [grabbed]);
      await act(async () => pointer(pad(), 'pointerup', grabbed[0], { y: grabbed[1] }));
    },
    async esc() {
      await escape();
      await act(async () => pointer(pad(), 'pointerup', grabbed[0] + 20, { y: grabbed[1] - 10 }));
    },
  };
};

// The same pad, its second gesture by the keys: ↑ held; then ↓ pressed too (back where it began) and both released, or
// Esc.
const padKeysPart = (): Part<Ease> => {
  const p = padPart();
  const knob = () => dom.document.querySelectorAll<HTMLElement>('.pu-bezierpad__handle')[0]!;
  return {
    ...p,
    async begin() {
      await act(async () => key(knob(), 'keydown', 'ArrowUp'));
    },
    async back() {
      await act(async () => key(knob(), 'keydown', 'ArrowDown'));
      await act(async () => key(knob(), 'keyup', 'ArrowUp'));
      await act(async () => key(knob(), 'keyup', 'ArrowDown'));
    },
    async esc() {
      await act(async () => key(knob(), 'keydown', 'Escape'));
      await act(async () => key(knob(), 'keyup', 'ArrowUp'));
    },
  };
};

// The Dial, its second gesture by its keys (useValue's, under the Dial's hold): ↑ held on the ruler; then ↓ pressed too
// and both released, or Esc.
const dialKeysPart = (): Part<number> => {
  const p = dialPart();
  const ruler = () => dom.document.querySelector<HTMLElement>('.pu-dial__ruler')!;
  return {
    ...p,
    async begin() {
      await act(async () => key(ruler(), 'keydown', 'ArrowUp'));
    },
    async back() {
      await act(async () => key(ruler(), 'keydown', 'ArrowDown'));
      await act(async () => key(ruler(), 'keyup', 'ArrowUp'));
      await act(async () => key(ruler(), 'keyup', 'ArrowDown'));
    },
    async esc() {
      await escape();
      await act(async () => key(ruler(), 'keyup', 'ArrowUp'));
    },
  };
};

const PARTS: [string, () => Part<unknown>][] = [
  ['Value', valuePart as () => Part<unknown>],
  ['the Dial', dialPart as () => Part<unknown>],
  ['the Dial (its keys)', dialKeysPart as () => Part<unknown>],
  ['a Handle', handlePart as () => Part<unknown>],
  ['BezierPad (a drag)', padPart as () => Part<unknown>],
  ['BezierPad (its keys)', padKeysPart as () => Part<unknown>],
];

for (const [name, make] of PARTS)
  for (const ends of ['back', 'esc'] as const)
    for (const late of [100, 450]) {
      test(`inside <HoldCommits>, ${name}: a store at its limit, a second gesture begun from the held commit and ended ${late} ms later by ${ends === 'back' ? 'coming back where it began' : 'Esc'}: its cancel hands back the limit`, async () => {
        const part = make();
        const out = { now: part.start, cancels: [] as unknown[] };
        part.mount(out);
        await part.first();
        assert.ok(JSON.stringify(out.now) === JSON.stringify(part.start), `the store stays at its limit: ${JSON.stringify(out.now)}`);
        await part.begin();
        await wait(late);
        await part[ends]();
        await wait(50);
        assert.equal(JSON.stringify(out.cancels), JSON.stringify([part.start]), 'one cancel, to the limit');
        assert.equal(JSON.stringify(out.now), JSON.stringify(part.start), 'the store ends at its limit');
      });
    }

test('inside <HoldCommits>, Value: a store that applies a commit 100 ms late; a second drag begun at once, the first commit landing while it goes on, then Esc: its cancel hands back that commit', async () => {
  const out = { now: 0.64, cancels: [] as number[] };
  function Page(): ReactNode {
    const [value, setValue] = useState(0.64);
    out.now = value;
    return h(Value, {
      label: 'Glow',
      look: 'track',
      min: 0,
      max: 2,
      step: 0.01,
      resetValue: 0,
      value,
      onCommit: (c: Commit<number>) => void setTimeout(() => setValue(c.value), 100),
      onCancel: (from: number) => {
        out.cancels.push(from);
        setValue(from);
      },
    } as ValueProps);
  }
  mountTree(h(HoldCommits, null, h(Page)));
  const w = dom.document.querySelector<HTMLElement>('.pu-value__well')!;
  drawAt(w, 1, 200, 24);
  await act(async () => pointer(w, 'pointerdown', 10));
  await moved(w, [30, 40]);
  await act(async () => pointer(w, 'pointerup', 40));
  await act(async () => pointer(w, 'pointerdown', 40));
  await moved(w, [60, 80]);
  await wait(200);
  assert.equal(out.now, 0.94, 'the first commit has landed');
  await escape();
  await act(async () => pointer(w, 'pointerup', 80));
  await wait(50);
  assert.deepEqual(out.cancels, [0.94]);
  assert.equal(out.now, 0.94);
});

// A page that echoes inputs: clamped at its limit (so the first gesture's commit, clamped to what the page had, is
// held), or a frame late with no clamp. A second gesture begun at once from the held commit, then Esc: its cancel never
// hands back what the page gave in answer to that gesture's own inputs. Clamped: back to the limit; late: back to the
// first commit, which the page took.
type Echo = 'clamp' | 'late';
function useEchoing<T>(start: T, clamp: (v: T) => T, echo: Echo, out: { now: T; cancels: T[]; commits: Commit<T>[] }) {
  const [value, setValue] = useState<T>(start);
  out.now = value;
  return {
    value,
    onInput: (v: T) => (echo === 'clamp' ? setValue(clamp(v)) : void requestAnimationFrame(() => setValue(v))),
    onCommit: (c: Commit<T>) => {
      out.commits.push(c);
      setValue(echo === 'clamp' ? clamp(c.value) : c.value);
    },
    onCancel: (from: T) => {
      out.cancels.push(from);
      setValue(from);
    },
  };
}
type EchoCase<T> = { start: Record<Echo, T>; clamp: (v: T) => T; draw(c: ReturnType<typeof useEchoing<T>>): ReactNode; first: Record<Echo, () => Promise<void>>; second(): Promise<void> };
const knob = () => dom.document.querySelector<HTMLElement>('.pu-handle')!;
const track = () => {
  const el = dom.document.querySelector<HTMLElement>('.pu-value__well')!;
  drawAt(el, 1, 200, 24);
  return el;
};
const dialRuler = () => dom.document.querySelector<HTMLElement>('.pu-dial__ruler')!;
const ECHOES: [string, EchoCase<unknown>][] = [
  [
    'a Handle (its limit x 0.6)',
    {
      start: { clamp: { x: 0.6, y: 0.5 }, late: { x: 0.6, y: 0.5 } },
      clamp: (v) => ({ x: Math.min((v as Place).x, 0.6), y: (v as Place).y }),
      draw: (c) => h(Frame, { title: 'Glow' }, h(Handle, { kind: 'point', label: 'Glow', x: (c.value as Place).x, y: (c.value as Place).y, onInput: (p: Place) => c.onInput(p), onCommit: c.onCommit, onCancel: c.onCancel })),
      first: {
        clamp: async () => {
          await act(async () => key(knob(), 'keydown', 'ArrowRight'));
          await act(async () => key(knob(), 'keyup', 'ArrowRight'));
        },
        late: async () => {
          await act(async () => pointer(knob(), 'pointerdown', 10, { y: 10 }));
          await moved(knob(), [[30, 10], [50, 10]]);
          await act(async () => pointer(knob(), 'pointerup', 50, { y: 10 }));
        },
      },
      second: async () => {
        await act(async () => pointer(knob(), 'pointerdown', 10, { y: 10 }));
        await moved(knob(), [[10, 30], [10, 50], [10, 70]]);
        await act(async () => key(knob(), 'keydown', 'Escape'));
        await act(async () => pointer(knob(), 'pointerup', 10, { y: 70 }));
      },
    } as EchoCase<unknown>,
  ],
  [
    'Value (its limit 1)',
    {
      start: { clamp: 1, late: 0.64 },
      clamp: (v) => Math.min(v as number, 1),
      draw: (c) => h(Value, { label: 'Glow', look: 'track', min: 0, max: 2, step: 0.01, resetValue: 0, value: c.value as number, onInput: c.onInput, onCommit: c.onCommit, onCancel: c.onCancel } as ValueProps),
      first: {
        clamp: async () => {
          await act(async () => key(track(), 'keydown', 'ArrowUp'));
          await act(async () => key(track(), 'keyup', 'ArrowUp'));
        },
        late: async () => {
          await act(async () => pointer(track(), 'pointerdown', 10));
          await moved(track(), [30, 40]);
          await act(async () => pointer(track(), 'pointerup', 40));
        },
      },
      second: async () => {
        await act(async () => pointer(track(), 'pointerdown', 40));
        await moved(track(), [30, 20]);
        await escape();
        await act(async () => pointer(track(), 'pointerup', 20));
      },
    } as EchoCase<unknown>,
  ],
  [
    'the Dial (its limit 1)',
    {
      start: { clamp: 1, late: 0.64 },
      clamp: (v) => Math.min(v as number, 1),
      draw: (c) => h(Dial, { label: 'Glow', unit: 's', min: 0, max: 2, step: 0.01, resetValue: 0, value: c.value as number, onInput: c.onInput, onCommit: c.onCommit, onCancel: c.onCancel } as DialProps),
      first: {
        clamp: async () => {
          await act(async () => key(dialRuler(), 'keydown', 'ArrowUp'));
          await act(async () => key(dialRuler(), 'keyup', 'ArrowUp'));
        },
        late: async () => {
          await act(async () => pointer(dialRuler(), 'pointerdown', 400));
          await moved(dialRuler(), [390, 360, 340]);
          await act(async () => pointer(dialRuler(), 'pointerup', 340, { buttons: 0 }));
        },
      },
      second: async () => {
        await act(async () => pointer(dialRuler(), 'pointerdown', 400));
        await moved(dialRuler(), [410, 430]);
        await escape();
        await act(async () => pointer(dialRuler(), 'pointerup', 430, { buttons: 0 }));
      },
    } as EchoCase<unknown>,
  ],
];
for (const [name, c] of ECHOES)
  for (const echo of ['clamp', 'late'] as const)
    test(`inside <HoldCommits>, ${name}, a page that echoes inputs ${echo === 'clamp' ? 'clamped at its limit' : 'a frame late'}: a second gesture begun at once, then Esc: its cancel never hands back the page’s answer to that gesture’s own inputs`, async () => {
      if (name.startsWith('a Handle')) unsize = sizeAll('pu-frame__picture', 400, 200);
      const out = { now: c.start[echo], cancels: [] as unknown[], commits: [] as Commit<unknown>[] };
      function Page(): ReactNode {
        return c.draw(useEchoing(c.start[echo], c.clamp, echo, out));
      }
      mountTree(h(HoldCommits, null, h(Page)));
      await c.first[echo]();
      await wait(30);
      assert.equal(out.commits.length, 1, 'the first gesture committed');
      await c.second();
      await wait(450);
      const expected = echo === 'clamp' ? c.start.clamp : out.commits[0]!.value;
      assert.equal(JSON.stringify(out.cancels), JSON.stringify([expected]), 'one cancel');
      assert.equal(JSON.stringify(out.now), JSON.stringify(expected), 'the page ends there');
    });
