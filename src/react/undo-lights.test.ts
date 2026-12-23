// Lights' gestures under every kind of consumer (consumers.test-helper.ts): one commit, one step of history, the end
// the same as under a consumer of commits only (the knob turns as far as the hand under one that applies inputs), undo
// back exactly to where it began; Esc cancels, a held arrow on a body too.
import { dom, key, pointer, wheel } from './dom.test-helper.ts';
import { frame, useTestClock } from './clock.test-helper.ts';
import { afterEach, test, beforeEach, after, before, mock } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useState } from 'react';
import { Lights, type LightsProps } from './lights.ts';
import type { LightsValue } from '../lights/field.ts';
import { sameValue } from './lights-edit.ts';
import type { Commit } from './types.ts';
import { cleanup, fire, mountTree, sizeAll } from './render.test-helper.ts';
import { within, inHold, CONSUMERS, equalData, holds, judge, judgeTwo, newProbe, pageSets, typeInto, useConsumer, type Consumer, type Probe } from './consumers.test-helper.ts';

// The tests of a late store's commits held (CL, a refusal, a false answer) stand inside <HoldCommits>, by their names;
// every other test is outside it, as an application is by default.
beforeEach((t) => {
  within.held = /\(CL\)|under CL|answered false|inside <HoldCommits>/.test(t.name) && !/^As on main/.test(t.name);
});


// Time is the file's own: frames and performance.now are the test clock's (a frame is 16 ms of it), and the timers
// are mocked and moved on with it, so a pinch's rest, a hold's 400 ms bound and a store's delay are what the test
// says, however busy the machine is.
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

let undo: (() => void)[] = [];
// ⌘ is pressed here: the page is a Mac's.
beforeEach(() => dom.document.documentElement.setAttribute('data-os', 'mac'));
afterEach(() => {
  cleanup();
  for (const fn of undo) fn();
  undo = [];
});

const START: LightsValue = {
  zoom: 1,
  x: 0,
  y: 0,
  turn: 0,
  edge: 2,
  aspect: 1.78,
  reading: 'sequence',
  sequence: [
    [0, '#000000'],
    [1, '#ffffff'],
  ],
  lights: [
    { id: 'a', x: 0.6, y: 0.33, rx: 0.5, ry: 0.3, angle: 0, strength: 0.8 },
    { id: 'b', x: 1.2, y: 0.67, rx: 0.4, ry: 0.25, angle: 30, strength: 0.7 },
    { id: 'c', x: 0.9, y: 0.9, rx: 0.6, ry: 0.15, angle: 0, strength: -0.3 },
  ],
};

function stubCanvas(): void {
  const proto = (dom as unknown as { HTMLCanvasElement: { prototype: { getContext: unknown } } }).HTMLCanvasElement.prototype;
  const before = proto.getContext;
  proto.getContext = function () {
    return { fillStyle: '#000000', createImageData: (w: number, hh: number) => ({ width: w, height: hh, data: new Uint8ClampedArray(w * hh * 4) }), putImageData: () => {} };
  };
  undo.push(() => void (proto.getContext = before));
}

const copy = (v: LightsValue): LightsValue => JSON.parse(JSON.stringify(v)) as LightsValue;

function mountLights(consumer: Consumer, more: Partial<LightsProps> & { density?: string } = {}) {
  undo.push(sizeAll('pu-frame__picture', 400, 225));
  stubCanvas();
  const probe = newProbe<LightsValue>(consumer, START);
  let n = 0;
  function Page() {
    const c = useConsumer(probe, copy);
    const [selected, setSelected] = useState<string[]>([...(more.defaultSelected ?? [])]);
    const { density: _d, defaultSelected: _s, ...rest } = more;
    return h(Lights, {
      value: c.value,
      selected,
      onSelect: (ids: string[]) => setSelected(ids),
      newId: () => `new${(n += 1)}`,
      onInput: (v: LightsValue) => c.onInput(v),
      onCommit: c.onCommit,
      onCancel: c.onCancel,
      ...rest,
    });
  }
  const t = mountTree(inHold(more.density ? h('div', { 'data-density': more.density }, h(Page)) : h(Page)));
  return {
    probe,
    t,
    body: (id: string) => t.q<HTMLButtonElement>(`.pu-handle[data-light="${id}"]`),
    handle: (label: string) => [...t.host.querySelectorAll<HTMLButtonElement>('.pu-handle')].find((b) => b.getAttribute('aria-label')?.startsWith(`${label},`)) ?? null,
    row: (name: string) => [...t.host.querySelectorAll<HTMLElement>('.pu-lights__name')].find((r) => r.textContent === name)!,
    number: (word: string) => [...t.host.querySelectorAll<HTMLElement>('.pu-lights__numbers .pu-value-row')].find((r) => r.textContent?.startsWith(word))!,
  };
}
type L = ReturnType<typeof mountLights>;

async function drag(p: Probe<LightsValue>, el: Element, from: { x: number; y: number }, moves: readonly { x: number; y: number }[], more: { pointerType?: string; release?: boolean; shiftKey?: boolean; altKey?: boolean; perFrame?: number } = {}) {
  const { pointerType = 'mouse', release = true, perFrame = 1, ...keys } = more;
  await act(async () => pointer(el, 'pointerdown', from.x, { y: from.y, pointerType, ...keys }));
  for (let i = 0; i < moves.length; i += perFrame) {
    await act(async () => {
      for (const m of moves.slice(i, i + perFrame)) pointer(el, 'pointermove', m.x, { y: m.y, pointerType, ...keys });
      await frame();
    });
    await act(async () => p.tick());
  }
  if (release) await act(async () => pointer(el, 'pointerup', moves.at(-1)!.x, { y: moves.at(-1)!.y, pointerType, ...keys }));
}
async function held(p: Probe<LightsValue>, el: Element, name: string, repeats: number, more: { shiftKey?: boolean; altKey?: boolean } = {}, release = true) {
  await act(async () => key(el, 'keydown', name, more));
  await act(async () => p.tick());
  for (let i = 0; i < repeats; i += 1) {
    await act(async () => key(el, 'keydown', name, { ...more, repeat: true }));
    await act(async () => p.tick());
  }
  if (release) await act(async () => key(el, 'keyup', name, more));
}
const W = (n: number) => Array.from({ length: n }, (_, i) => ({ x: 100 + (i + 1) * 10, y: 50 + (i + 1) * 3 }));

type Case = { gesture: string; selected?: string[]; density?: string; cancel?: boolean; check?: (end: LightsValue) => string | null; run(p: Probe<LightsValue>, l: L): Promise<void> };

const near = (a: number, b: number) => Math.abs(a - b) < 1e-9;
const CASES: Case[] = [
  { gesture: 'body dragged (mouse)', run: (p, l) => drag(p, l.body('a'), { x: 100, y: 50 }, W(4)) },
  { gesture: 'body dragged, two moves a frame', run: (p, l) => drag(p, l.body('a'), { x: 100, y: 50 }, W(6), { perFrame: 2 }) },
  { gesture: 'two chosen bodies dragged', selected: ['a', 'b'], run: (p, l) => drag(p, l.body('a'), { x: 100, y: 50 }, W(4)) },
  {
    gesture: 'body dragged then Esc',
    cancel: true,
    run: async (p, l) => {
      await drag(p, l.body('a'), { x: 100, y: 50 }, W(3), { release: false });
      await act(async () => key(dom.document.body, 'keydown', 'Escape'));
      await act(async () => pointer(l.body('a'), 'pointerup', 130, { y: 59 }));
    },
  },
  { gesture: 'an end dragged (length)', selected: ['a'], run: (p, l) => drag(p, l.handle('Length')!, { x: 100, y: 50 }, [{ x: 110, y: 50 }, { x: 120, y: 50 }, { x: 130, y: 50 }]) },
  { gesture: 'an end dragged ⌥ (about the other)', selected: ['a'], run: (p, l) => drag(p, l.handle('Length')!, { x: 100, y: 50 }, [{ x: 110, y: 50 }, { x: 120, y: 50 }], { altKey: true }) },
  { gesture: 'a side dragged (width)', selected: ['a'], run: (p, l) => drag(p, l.handle('Width')!, { x: 100, y: 50 }, [{ x: 100, y: 60 }, { x: 100, y: 70 }]) },
  { gesture: 'the knob dragged ⇧ (angle)', selected: ['a'], run: (p, l) => drag(p, l.handle('Angle')!, { x: 100, y: 50 }, [{ x: 100, y: 70 }, { x: 95, y: 90 }], { shiftKey: true }) },
  {
    gesture: 'bend handle dragged',
    selected: ['a'],
    run: async (p, l) => {
      await act(async () => (l.t.host.querySelector('[aria-label="Bend handles"]') as HTMLElement).click());
      await drag(p, l.handle('Bend')!, { x: 100, y: 50 }, [{ x: 110, y: 50 }, { x: 125, y: 50 }]);
    },
  },
  { gesture: 'the corner dragged (zoom)', run: (p, l) => drag(p, l.handle('Zoom')!, { x: 100, y: 50 }, [{ x: 120, y: 60 }, { x: 140, y: 70 }]) },
  { gesture: 'the ring knob dragged (turn)', run: (p, l) => drag(p, l.handle('Turn')!, { x: 100, y: 50 }, [{ x: 140, y: 60 }, { x: 180, y: 80 }]) },
  { gesture: 'the ring knob dragged (turn), 6 moves', run: (p, l) => drag(p, l.handle('Turn')!, { x: 100, y: 50 }, [{ x: 110, y: 52 }, { x: 120, y: 55 }, { x: 130, y: 60 }, { x: 140, y: 65 }, { x: 150, y: 70 }, { x: 160, y: 75 }]) },
  { gesture: 'the ring knob dragged ⇧ (turn in 15°)', run: (p, l) => drag(p, l.handle('Turn')!, { x: 100, y: 50 }, [{ x: 140, y: 60 }, { x: 180, y: 80 }], { shiftKey: true }) },
  { gesture: 'the empty picture dragged (shift)', run: (p, l) => drag(p, l.t.q('.pu-lights__ground'), { x: 100, y: 100 }, [{ x: 120, y: 100 }, { x: 140, y: 110 }, { x: 150, y: 115 }]) },
  { gesture: 'body → one press', check: (e) => (near(e.lights[0]!.x, 0.61) ? null : `x ${e.lights[0]!.x} ≠ 0.61`), run: (p, l) => held(p, l.body('a'), 'ArrowRight', 0) },
  { gesture: 'body → held (3 repeats)', check: (e) => (near(e.lights[0]!.x, 0.64) ? null : `x ${e.lights[0]!.x} ≠ 0.64`), run: (p, l) => held(p, l.body('a'), 'ArrowRight', 3) },
  { gesture: 'two chosen, ⇧↓ held (2 repeats)', selected: ['a', 'b'], check: (e) => (near(e.lights[0]!.y, 0.63) && near(e.lights[1]!.y, 0.97) ? null : `y ${e.lights[0]!.y}, ${e.lights[1]!.y}`), run: (p, l) => held(p, l.body('a'), 'ArrowDown', 2, { shiftKey: true }) },
  {
    gesture: 'body → held then Esc (key gesture)',
    cancel: true,
    run: async (p, l) => {
      await held(p, l.body('a'), 'ArrowRight', 2, {}, false);
      await act(async () => key(l.body('a'), 'keydown', 'Escape'));
      await act(async () => key(l.body('a'), 'keyup', 'ArrowRight'));
    },
  },
  {
    gesture: 'body → held, Esc, then the key’s repeats (still down) and its release',
    cancel: true,
    run: async (p, l) => {
      await held(p, l.body('a'), 'ArrowRight', 2, {}, false);
      await act(async () => key(l.body('a'), 'keydown', 'Escape'));
      for (let i = 0; i < 3; i += 1) {
        await act(async () => key(l.body('a'), 'keydown', 'ArrowRight', { repeat: true }));
        await act(async () => p.tick());
      }
      await act(async () => key(l.body('a'), 'keyup', 'ArrowRight'));
    },
  },
  {
    gesture: 'an end’s → held, Esc, then the key’s repeats (still down) and its release',
    selected: ['a'],
    cancel: true,
    run: async (p, l) => {
      await held(p, l.handle('Length')!, 'ArrowRight', 2, {}, false);
      await act(async () => key(l.handle('Length')!, 'keydown', 'Escape'));
      for (let i = 0; i < 3; i += 1) {
        await act(async () => key(l.handle('Length')!, 'keydown', 'ArrowRight', { repeat: true }));
        await act(async () => p.tick());
      }
      await act(async () => key(l.handle('Length')!, 'keyup', 'ArrowRight'));
    },
  },
  {
    gesture: 'body → held, ↓ held too (one gesture), Esc, then both repeat: nothing committed',
    cancel: true,
    run: async (_p, l) => {
      const el = l.body('a');
      await act(async () => key(el, 'keydown', 'ArrowRight'));
      await act(async () => key(el, 'keydown', 'ArrowRight', { repeat: true }));
      await act(async () => key(el, 'keydown', 'ArrowDown'));
      await act(async () => key(el, 'keydown', 'ArrowDown', { repeat: true }));
      await act(async () => key(el, 'keydown', 'Escape'));
      for (const k of ['ArrowDown', 'ArrowDown', 'ArrowRight']) await act(async () => key(el, 'keydown', k, { repeat: true }));
      await act(async () => key(el, 'keyup', 'ArrowDown'));
      await act(async () => key(el, 'keyup', 'ArrowRight'));
    },
  },
  {
    gesture: 'two chosen, ⇧ ↓ held then Esc',
    selected: ['a', 'b'],
    cancel: true,
    run: async (p, l) => {
      await held(p, l.body('a'), 'ArrowDown', 2, { shiftKey: true }, false);
      await act(async () => key(l.body('a'), 'keydown', 'Escape', { shiftKey: true }));
      await act(async () => key(l.body('a'), 'keyup', 'ArrowDown', { shiftKey: true }));
    },
  },
  {
    gesture: 'an end’s → held then Esc (its length by the keys)',
    selected: ['a'],
    cancel: true,
    run: async (p, l) => {
      await held(p, l.handle('Length')!, 'ArrowRight', 2, {}, false);
      await act(async () => key(l.handle('Length')!, 'keydown', 'Escape'));
      await act(async () => key(l.handle('Length')!, 'keyup', 'ArrowRight'));
    },
  },
  {
    gesture: 'the knob’s ⇧ → held (turn by the keys)',
    run: async (p, l) => held(p, l.handle('Turn')!, 'ArrowRight', 2, { shiftKey: true }),
  },
  {
    gesture: '⌘ wheel (pinch on a trackpad)',
    run: async (p, l) => {
      const picture = l.t.q('.pu-frame__picture');
      for (let i = 0; i < 6; i += 1) {
        await act(async () => void wheel(picture, { ctrlKey: true, deltaY: 10, x: 100, y: 80 }));
        await act(async () => frame());
        await act(async () => p.tick());
      }
      await wait(260);
    },
  },
  {
    gesture: 'two-finger pinch (touch)',
    run: async (p, l) => {
      const picture = l.t.q('.pu-frame__picture');
      const f = (id: number) => ({ pointerType: 'touch', pointerId: id, y: 100 });
      await act(async () => {
        pointer(picture, 'pointerdown', 150, f(1));
        pointer(picture, 'pointerdown', 250, f(2));
      });
      for (let step = 1; step <= 5; step += 1) {
        await act(async () => {
          pointer(picture, 'pointermove', 150 - step * 8, f(1));
          pointer(picture, 'pointermove', 250 + step * 8, f(2));
          await frame();
        });
        await act(async () => p.tick());
      }
      await act(async () => {
        pointer(picture, 'pointerup', 110, f(1));
        pointer(picture, 'pointerup', 290, f(2));
      });
      await wait(20);
    },
  },
  {
    gesture: 'two-finger pan (touch)',
    run: async (p, l) => {
      const picture = l.t.q('.pu-frame__picture');
      const f = (id: number) => ({ pointerType: 'touch', pointerId: id, y: 100 });
      await act(async () => {
        pointer(picture, 'pointerdown', 150, f(1));
        pointer(picture, 'pointerdown', 250, f(2));
      });
      for (let step = 1; step <= 4; step += 1) {
        await act(async () => {
          pointer(picture, 'pointermove', 150 + step * 10, f(1));
          pointer(picture, 'pointermove', 250 + step * 10, f(2));
          await frame();
        });
        await act(async () => p.tick());
      }
      await act(async () => {
        pointer(picture, 'pointerup', 190, f(1));
        pointer(picture, 'pointerup', 290, f(2));
      });
      await wait(20);
    },
  },
  { gesture: 'double click: add a light', run: async (_p, l) => void (await act(async () => void l.t.q('.pu-lights__ground').dispatchEvent(new dom.MouseEvent('dblclick', { bubbles: true, clientX: 200, clientY: 112.5 })))) },
  { gesture: '⌘ D: duplicate', selected: ['b'], run: async (_p, l) => void (await act(async () => key(l.body('b'), 'keydown', 'd', { metaKey: true }))) },
  { gesture: '⌫: delete', selected: ['b'], run: async (_p, l) => void (await act(async () => key(l.body('b'), 'keydown', 'Backspace'))) },
  { gesture: 'Mirror', selected: ['a'], run: async (_p, l) => void (await act(async () => (l.t.q('.pu-lights').querySelector('[aria-label="Mirror"]') as HTMLElement).click())) },
  { gesture: 'Spread', run: async (_p, l) => void (await act(async () => (l.t.q('.pu-lights').querySelector('[aria-label="Spread"]') as HTMLElement).click())) },
  { gesture: 'the list’s eye (switch off)', run: async (_p, l) => void (await act(async () => (l.row('Shadow 3').closest('[role="row"]')!.querySelector('[aria-label="Switch off"]') as HTMLElement).click())) },
  { gesture: 'the list: ⌥ ↓ reorder', run: async (_p, l) => void (await act(async () => key(l.row('Light 1'), 'keydown', 'ArrowDown', { altKey: true }))) },
  { gesture: 'the reading (Paint)', run: async (_p, l) => void (await act(async () => [...l.t.host.querySelectorAll<HTMLElement>('[role="radio"]')][1]!.click())) },
  {
    gesture: 'the list’s strength dragged (track)',
    run: async (p, l) => {
      const well = l.row('Light 1').closest('[role="row"]')!.querySelector<HTMLElement>('.pu-value__well')!;
      Object.defineProperty(well, 'offsetWidth', { configurable: true, value: 120 });
      well.getBoundingClientRect = () => ({ left: 0, top: 0, x: 0, y: 0, width: 120, height: 20, right: 120, bottom: 20, toJSON() {} }) as DOMRect;
      await drag(p, well, { x: 10, y: 10 }, [{ x: 20, y: 10 }, { x: 30, y: 10 }, { x: 40, y: 10 }]);
    },
  },
  {
    gesture: 'the list’s strength ↑ held (3 repeats)',
    check: (e) => (near(e.lights[0]!.strength, 0.84) ? null : `strength ${e.lights[0]!.strength} ≠ 0.84`),
    run: async (p, l) => {
      const well = l.row('Light 1').closest('[role="row"]')!.querySelector<HTMLElement>('.pu-value__well')!;
      await held(p, well, 'ArrowUp', 3);
    },
  },
  {
    gesture: 'panel number Across typed 0.5 ↵',
    selected: ['a'],
    run: async (_p, l) => {
      const input = l.number('Across').querySelector('input')!;
      await act(async () => input.focus());
      await typeInto(input, '0.5');
      await act(async () => key(input, 'keydown', 'Enter'));
    },
  },
  {
    gesture: 'panel number Across scrubbed by its name',
    selected: ['a'],
    run: async (p, l) => drag(p, l.number('Across').querySelector('.pu-value-row__name')!, { x: 100, y: 10 }, [{ x: 104, y: 10 }, { x: 120, y: 10 }, { x: 140, y: 10 }]),
  },
  {
    gesture: 'panel Zoom (whole, a track) ↑ held (3 repeats)',
    check: (e) => (near(e.zoom, 1.04) ? null : `zoom ${e.zoom} ≠ 1.04`),
    run: async (p, l) => held(p, l.number('Zoom').querySelector('.pu-value__well')!, 'ArrowUp', 3),
  },
  {
    gesture: 'panel Turn (whole) ↑ held in the field (3 repeats), ↵',
    check: (e) => (e.turn === 4 ? null : `turn ${e.turn} ≠ 4`),
    run: async (p, l) => {
      const input = l.number('Turn').querySelector('input')!;
      await act(async () => input.focus());
      await held(p, input, 'ArrowUp', 3);
      await act(async () => key(input, 'keydown', 'Enter'));
    },
  },
  {
    gesture: 'panel Shift across scrubbed by its name',
    run: async (p, l) => drag(p, l.number('Shift across').querySelector('.pu-value-row__name')!, { x: 100, y: 10 }, [{ x: 104, y: 10 }, { x: 110, y: 10 }, { x: 116, y: 10 }]),
  },
  {
    gesture: 'panel number Across ↑ ↑ then Esc',
    selected: ['a'],
    cancel: true,
    run: async (p, l) => {
      const input = l.number('Across').querySelector('input')!;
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
    gesture: 'touch: Strength dialled in its sheet',
    selected: ['a'],
    density: 'touch',
    run: async (p, l) => {
      const row = [...l.t.host.querySelectorAll<HTMLElement>('.pu-value-row')].find((r) => r.querySelector('.pu-value-row__word')?.textContent === 'Strength')!;
      fire(row.querySelector('.pu-value-row__name')!, new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
      const ruler = dom.document.querySelector<HTMLElement>('.pu-sheet[data-modal] .pu-dial__ruler')!;
      await drag(p, ruler, { x: 400, y: 10 }, [{ x: 420, y: 10 }, { x: 440, y: 10 }, { x: 480, y: 10 }]);
    },
  },
];

for (const c of CASES) {
  const reference: { end?: LightsValue | undefined } = {};
  for (const consumer of CONSUMERS)
    test(`Lights, ${c.gesture}, under ${consumer}`, async () => {
      const l = mountLights(consumer, { ...(c.selected ? { defaultSelected: c.selected } : {}), ...(c.density ? { density: c.density } : {}) });
      await c.run(l.probe, l);
      if (consumer === 'C') reference.end = l.probe.commits.at(-1)?.value;
      const faults = await judge(l.probe, { reference: consumer === 'C' ? undefined : reference.end, cancelled: Boolean(c.cancel) });
      const end = l.probe.commits.at(-1)?.value;
      const own = !c.cancel && c.check && end ? c.check(end) : null;
      holds(own ? [...faults, own] : faults, `Lights, ${c.gesture}, ${consumer}`);
      // Then the page sets a value of its own (light 1 elsewhere): drawn at once, and the next gesture begins from it.
      const now = l.probe.value();
      const fresh = { ...now, lights: now.lights.map((x) => (x.id === 'a' ? { ...x, x: 0.3, y: 0.7 } : x)) };
      const at = () => l.t.host.querySelector<HTMLElement>('.pu-handle[data-light="a"]');
      const next = async () => {
        await act(async () => key(at()!, 'keydown', 'ArrowRight'));
        await act(async () => key(at()!, 'keyup', 'ArrowRight'));
      };
      const before = `${at()?.style.left} ${at()?.style.top}`;
      const moved = { test: (drawn: string) => drawn !== before } as RegExp;
      holds(await pageSets(l.probe, fresh, () => `${at()?.style.left} ${at()?.style.top}`, moved, next), `Lights, ${c.gesture}, ${consumer}, then the page sets a value`);
    });
}

test('Lights: a number typed or stepped, answered false as its name is scrubbed, inside <HoldCommits> and outside: the scrub begins where the light stands', async () => {
  const scrub = (l: L): Promise<void> => drag(l.probe, l.number('Across').querySelector('.pu-value-row__name')!, { x: 100, y: 10 }, [{ x: 104, y: 10 }, { x: 120, y: 10 }, { x: 140, y: 10 }]);
  const alone = mountLights('C', { defaultSelected: ['a'] });
  await scrub(alone);
  const to = alone.probe.commits[0]!.value.lights[0]!.x;
  cleanup();
  for (const held of [false, true])
    for (const how of ['typed', 'stepped'] as const) {
      within.held = held;
      const l = mountLights('R0', { defaultSelected: ['a'] });
      const input = l.number('Across').querySelector('input')!;
      await act(async () => input.focus());
      if (how === 'typed') await typeInto(input, '0.5');
      else await act(async () => key(input, 'keydown', 'ArrowUp'));
      await scrub(l);
      assert.deepEqual(l.probe.commits.map((c) => [c.from.lights[0]!.x, c.value.lights[0]!.x]), [[0.6, how === 'typed' ? 0.5 : 0.61], [0.6, to]], `${how}${held ? ', held' : ''}`);
      cleanup();
    }
});

// Before a late consumer has applied the first gesture's commit, a second gesture begins where the first ended (Lights
// holds its commit until it is applied: commit-hold.ts), and the commit landing under it is not taken for a change.

test('Lights: a body dragged, then at once a held arrow, the drag’s commit not yet come back (CL): two steps, each its own', async () => {
  const l = mountLights('CL');
  await drag(l.probe, l.body('a'), { x: 100, y: 50 }, W(3));
  await held(l.probe, l.body('a'), 'ArrowDown', 1);
  holds(await judgeTwo(l.probe), 'Lights, drag then keys, CL');
});

test('Lights: the knob turned, then at once the corner dragged, the turn’s commit not yet come back (CL)', async () => {
  const l = mountLights('CL');
  await drag(l.probe, l.handle('Turn')!, { x: 100, y: 50 }, [{ x: 140, y: 60 }, { x: 180, y: 80 }]);
  await drag(l.probe, l.handle('Zoom')!, { x: 100, y: 50 }, [{ x: 120, y: 60 }, { x: 140, y: 70 }]);
  holds(await judgeTwo(l.probe), 'Lights, turn then zoom, CL');
});

test('Lights: a body dragged, then at once another dragged, the first one’s commit not yet come back (CL): two steps', async () => {
  const l = mountLights('CL');
  await drag(l.probe, l.body('a'), { x: 100, y: 50 }, W(3));
  await drag(l.probe, l.body('b'), { x: 100, y: 50 }, W(2));
  holds(await judgeTwo(l.probe), 'Lights, drag then another drag, CL');
  if (l.probe.cancels.length) throw new Error(`${l.probe.cancels.length} cancel(s): the commit landing was taken for a change from outside`);
});

test('Lights: a tool (Spread), then at once a body dragged, the tool’s commit not yet come back (CL): two steps', async () => {
  const l = mountLights('CL');
  await act(async () => (l.t.q('.pu-lights').querySelector('[aria-label="Spread"]') as HTMLElement).click());
  await drag(l.probe, l.body('a'), { x: 100, y: 50 }, W(3));
  holds(await judgeTwo(l.probe), 'Lights, Spread then a drag, CL');
});

test('Lights under CL: from a drag’s commit until the consumer applies it, the handles are drawn where the drag put them', async () => {
  const l = mountLights('CL');
  const a = l.body('a');
  await act(async () => pointer(a, 'pointerdown', 100, { y: 50 }));
  for (const [i, x] of [110, 150].entries()) {
    await act(async () => {
      pointer(a, 'pointermove', x, { y: 50 });
      await frame();
    });
    // One tick after the first move only: that input lands after the commit is sent, before the commit does.
    if (i === 0) await act(async () => l.probe.tick());
  }
  await act(async () => pointer(a, 'pointerup', 150, { y: 50 }));
  const drawn = () => [...l.t.host.querySelectorAll<HTMLElement>('.pu-handle')].map((b) => `${b.style.left},${b.style.top}`).join(' ');
  const atEnd = drawn();
  for (let i = 0; i < 4; i += 1) {
    await act(async () => l.probe.tick());
    await frame();
    assert.equal(drawn(), atEnd, `tick ${i + 1}`);
  }
  assert.ok(sameValue(l.probe.value(), l.probe.commits[0]!.value));
});

test('Lights: five ⌘-wheel events in one frame (−20, 30, −20, 30, 30) from zoom 1.5 and a shift of 0.9 end at the shift of 0.9', async () => {
  undo.push(sizeAll('pu-frame__picture', 400, 225));
  stubCanvas();
  const commits: Commit<LightsValue>[] = [];
  function Page() {
    const [value, setValue] = useState<LightsValue>({ ...START, zoom: 1.5, x: 0.9 });
    return h(Lights, { value, onInput: (v: LightsValue) => setValue(v), onCommit: (c: Commit<LightsValue>) => (commits.push(c), setValue(c.value)) });
  }
  const t = mountTree(inHold(h(Page)));
  const pic = t.q('.pu-frame__picture');
  await act(async () => {
    for (const d of [-20, 30, -20, 30, 30]) wheel(pic, { ctrlKey: true, deltaY: d, x: 100, y: 80 });
    await frame();
  });
  await wait(260);
  assert.equal(commits.length, 1);
  assert.equal(commits[0]!.value.x, 0.9);
});


test('As on main, outside <HoldCommits> (the answer to a late store), under CL: Lights: a body dragged, then at once a held arrow begins the second from what the store gives', async () => {
  const l = mountLights('CL');
  await drag(l.probe, l.body('a'), { x: 100, y: 50 }, W(3));
  await held(l.probe, l.body('a'), 'ArrowDown', 1);
  PIN(await judgeTwo(l.probe), 'Lights, drag then keys, CL outside', 'cancelled');
});
test('As on main, outside <HoldCommits> (the answer to a late store), under CL: Lights: the knob turned, then at once the corner dragged begins the second from what the store gives', async () => {
  const l = mountLights('CL');
  await drag(l.probe, l.handle('Turn')!, { x: 100, y: 50 }, [{ x: 140, y: 60 }, { x: 180, y: 80 }]);
  await drag(l.probe, l.handle('Zoom')!, { x: 100, y: 50 }, [{ x: 120, y: 60 }, { x: 140, y: 70 }]);
  PIN(await judgeTwo(l.probe), 'Lights, turn then zoom, CL outside', 'cancelled');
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

test('Lights: a drag answered false is drawn back at once; a drag that came back where it began is one cancel, no commit', async () => {
  const r = mountLights('R0');
  const was = r.body('a').style.left;
  await drag(r.probe, r.body('a'), { x: 100, y: 50 }, W(3));
  await frame();
  assert.equal(r.body('a').style.left, was, 'back at once');
  cleanup();
  const l = mountLights('C');
  await drag(l.probe, l.body('a'), { x: 100, y: 50 }, [{ x: 130, y: 50 }, { x: 100, y: 50 }]);
  assert.equal(l.probe.commits.length, 0);
  assert.equal(l.probe.cancels.length, 1);
});

test('Lights under CL: a copy of the old value given again during the next gesture (the store still silent) is not a change from outside', async () => {
  const l = mountLights('CL');
  await drag(l.probe, l.body('a'), { x: 100, y: 50 }, W(3));
  await act(async () => key(l.body('a'), 'keydown', 'ArrowDown'));
  await act(async () => l.probe.set(copy(l.probe.value())));
  await act(async () => key(l.body('a'), 'keyup', 'ArrowDown'));
  assert.equal(l.probe.cancels.length, 0, 'no cancel');
  holds(await judgeTwo(l.probe), 'Lights, a copy given again, CL');
});

test('Lights, outside <HoldCommits> (the default): a drag that came back where it began is one cancel, to the start, no commit', async () => {
  const l = mountLights('C');
  const start = l.probe.start;
  await drag(l.probe, l.body('a'), { x: 100, y: 50 }, [{ x: 130, y: 50 }, { x: 100, y: 50 }]);
  assert.equal(l.probe.commits.length, 0);
  assert.equal(l.probe.cancels.length, 1);
  assert.ok(equalData(l.probe.cancels[0], start), JSON.stringify(l.probe.cancels[0]));
});
