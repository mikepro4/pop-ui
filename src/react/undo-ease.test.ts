// The easing parts' gestures under every kind of consumer (consumers.test-helper.ts): EaseRow (a bend, the keys, its
// library by hover, keys and a pick, its menu, its popover's pad, its sheet) and BezierPad (the handles, the keys, the
// four numbers typed, stepped, scrubbed and dialled). One commit, one step of history, the end the same as under a
// consumer of commits only, undo back exactly to where it began; Esc and a hover that leaves cancel.
import { dom, drawAt, key, pointer } from './dom.test-helper.ts';
import { frame, useTestClock } from './clock.test-helper.ts';
import { cleanup, hover, leave, mountTree, press, rightClick } from './render.test-helper.ts';
import { afterEach, test, beforeEach, after, before, mock } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useState } from 'react';
import { feel } from '../time/feel.ts';
import { bezierOf, spell } from '../time/ease.ts';
import type { Ease } from '../time/types.ts';
import { within, inHold, PLAIN_CONSUMERS, holds, judge, judgeTwo, newProbe, pageSets, settle, typeInto, useConsumer, type Consumer, type Probe } from './consumers.test-helper.ts';
import { HoldCommits } from './commit-hold.ts';
import { EaseRow } from './ease-row.ts';
import { BezierPad } from './bezier-pad.ts';

// The tests of a late store's commits held (CL, a refusal, a false answer) stand inside <HoldCommits>, by their names;
// every other test is outside it, as an application is by default.
beforeEach((t) => {
  within.held = /\(CL\)|under CL|answered false|inside <HoldCommits>/.test(t.name) && !/^As on main/.test(t.name);
});


// Time is the file's own: frames and performance.now are the test clock's (a frame is 16 ms of it), and the timers
// are mocked, so the 400 ms bound of a held commit (and any timer of a part) is what the test says, however busy the
// machine is: a second gesture begun "at once" is begun at once.
useTestClock();
before(() => mock.timers.enable({ apis: ['setTimeout', 'setInterval'] }));
after(() => mock.timers.reset());

afterEach(cleanup);

const moveOver = (el: Element) => act(() => void el.dispatchEvent(new dom.PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse', pointerId: 1 })));
const half = spell(feel(0, 0.5));
const BEZ = 'cubic-bezier(0.25, 0.1, 0.25, 1)';

function mountPart(consumer: Consumer, start: Ease, which: 'row' | 'pad', touch = false) {
  const probe = newProbe<Ease>(consumer, start);
  function Page() {
    const c = useConsumer(probe);
    const part =
      which === 'row'
        ? h(EaseRow, { label: 'Arrives', ease: c.value, onInput: c.onInput, onCommit: c.onCommit, onCancel: c.onCancel })
        : h(BezierPad, { ease: c.value, onInput: c.onInput, onCommit: c.onCommit, onCancel: c.onCancel });
    return touch ? h('div', { 'data-density': 'touch' }, part) : part;
  }
  const t = mountTree(inHold(h(Page)));
  if (which === 'row') drawAt(t.q('.pu-easerow__glyph'), 1, 48, 28);
  else drawAt(t.q('.pu-bezierpad__pad'), 1, 200, 132);
  return { probe, t };
}

async function drag(probe: Probe<Ease>, el: Element, from: [number, number], moves: readonly [number, number][], more: { pointerType?: string; release?: boolean } = {}) {
  const pointerType = more.pointerType ?? 'mouse';
  await act(async () => pointer(el, 'pointerdown', from[0], { y: from[1], pointerType }));
  for (const [x, y] of moves) {
    await act(async () => {
      pointer(el, 'pointermove', x, { y, pointerType });
      await frame();
    });
    await act(async () => probe.tick());
  }
  if (more.release !== false) await act(async () => pointer(el, 'pointerup', moves.at(-1)![0], { y: moves.at(-1)![1], pointerType }));
}

async function held(probe: Probe<Ease>, el: Element, name: string, repeats: number, more: { shiftKey?: boolean; altKey?: boolean } = {}, release = true) {
  await act(async () => key(el, 'keydown', name, more));
  await act(async () => probe.tick());
  for (let i = 0; i < repeats; i += 1) {
    await act(async () => key(el, 'keydown', name, { ...more, repeat: true }));
    await act(async () => probe.tick());
  }
  if (release) await act(async () => key(el, 'keyup', name, more));
}

const handles = () => [...dom.document.querySelectorAll<HTMLElement>('.pu-bezierpad__handle')];
const where = (g: Element): [number, number] => {
  const m = /translate\(([-\d.]+) ([-\d.]+)\)/.exec(g.getAttribute('transform') ?? '')!;
  return [Number(m[1]), Number(m[2])];
};
const option = (id: string) => dom.document.querySelector<HTMLElement>(`.pu-easelibrary__option[data-pu-item="${id}"]`)!;

type T = ReturnType<typeof mountTree>;
type Case = { part: 'row' | 'pad'; gesture: string; start: Ease; touch?: boolean; cancel?: boolean; reference?: Ease; run(p: Probe<Ease>, t: T): Promise<void> };

const CASES: Case[] = [
  // ---- EaseRow
  { part: 'row', gesture: 'bend by drag', start: half, run: (p, t) => drag(p, t.q('.pu-easerow__glyph'), [10, 10], [[20, 10], [40, 4], [70, 0]]) },
  {
    part: 'row',
    gesture: 'bend then Esc',
    start: half,
    cancel: true,
    run: async (p, t) => {
      await drag(p, t.q('.pu-easerow__glyph'), [10, 10], [[20, 10], [40, 4]], { release: false });
      await act(async () => key(dom.document.body, 'keydown', 'Escape'));
      await act(async () => pointer(t.q('.pu-easerow__glyph'), 'pointerup', 40, { y: 4 }));
    },
  },
  { part: 'row', gesture: '→ one press', start: half, run: (p, t) => held(p, t.q('.pu-easerow__glyph'), 'ArrowRight', 0) },
  { part: 'row', gesture: '↑ held (4 repeats)', start: half, run: (p, t) => held(p, t.q('.pu-easerow__glyph'), 'ArrowUp', 4) },
  { part: 'row', gesture: '← held (3 repeats)', start: half, run: (p, t) => held(p, t.q('.pu-easerow__glyph'), 'ArrowLeft', 3) },
  {
    part: 'row',
    gesture: '↑ held then Esc',
    start: half,
    cancel: true,
    run: async (p, t) => {
      await held(p, t.q('.pu-easerow__glyph'), 'ArrowUp', 3, {}, false);
      await act(async () => key(t.q('.pu-easerow__glyph'), 'keydown', 'Escape'));
      await act(async () => key(t.q('.pu-easerow__glyph'), 'keyup', 'ArrowUp'));
    },
  },
  {
    part: 'row',
    gesture: '↑ held, Esc, then the key’s repeats (still down) and its release',
    start: half,
    cancel: true,
    run: async (p, t) => {
      const g = t.q('.pu-easerow__glyph');
      await held(p, g, 'ArrowUp', 2, {}, false);
      await act(async () => key(g, 'keydown', 'Escape'));
      for (let i = 0; i < 3; i += 1) {
        await act(async () => key(g, 'keydown', 'ArrowUp', { repeat: true }));
        await act(async () => p.tick());
      }
      await act(async () => key(g, 'keyup', 'ArrowUp'));
    },
  },
  {
    part: 'row',
    gesture: 'library: hover one, click it',
    start: 'out',
    reference: 'cubic-bezier(0.16, 1, 0.3, 1)',
    run: async (p, t) => {
      await act(async () => press(t.q('.pu-easerow__glyph')));
      const o = option('p-out-expo');
      moveOver(o);
      hover(o);
      await act(async () => p.tick());
      await act(async () => p.tick());
      await act(async () => o.click());
    },
  },
  {
    part: 'row',
    gesture: 'library: hover three, click the third',
    start: 'out',
    run: async (p, t) => {
      await act(async () => press(t.q('.pu-easerow__glyph')));
      const all = [...dom.document.querySelectorAll<HTMLElement>('.pu-easelibrary__option')].slice(3, 6);
      for (const o of all) {
        moveOver(o);
        hover(o);
        await act(async () => p.tick());
        leave(o);
      }
      const last = all.at(-1)!;
      moveOver(last);
      hover(last);
      await act(async () => p.tick());
      await act(async () => p.tick());
      await act(async () => last.click());
    },
  },
  {
    part: 'row',
    gesture: 'library: hover, leave without picking',
    start: 'out',
    cancel: true,
    run: async (p, t) => {
      await act(async () => press(t.q('.pu-easerow__glyph')));
      const o = option('p-out-expo');
      moveOver(o);
      hover(o);
      await act(async () => p.tick());
      await act(async () => p.tick());
      leave(o);
      await act(async () => p.tick());
    },
  },
  {
    part: 'row',
    gesture: 'library: keys ↓ ↓ ↓ then ↵',
    start: 'out',
    run: async (p, t) => {
      await act(async () => press(t.q('.pu-easerow__glyph')));
      const find = dom.document.querySelector<HTMLElement>('.pu-easelibrary__find')!;
      await act(async () => find.focus());
      for (let i = 0; i < 3; i += 1) {
        await act(async () => key(find, 'keydown', 'ArrowDown'));
        await act(async () => p.tick());
      }
      await act(async () => p.tick());
      await act(async () => key(find, 'keydown', 'Enter'));
    },
  },
  {
    part: 'row',
    gesture: 'library: keys ↓ ↓ then Esc',
    start: 'out',
    cancel: true,
    run: async (p, t) => {
      await act(async () => press(t.q('.pu-easerow__glyph')));
      const find = dom.document.querySelector<HTMLElement>('.pu-easelibrary__find')!;
      await act(async () => find.focus());
      for (let i = 0; i < 2; i += 1) {
        await act(async () => key(find, 'keydown', 'ArrowDown'));
        await act(async () => p.tick());
      }
      await act(async () => p.tick());
      await act(async () => key(find, 'keydown', 'Escape'));
    },
  },
  {
    part: 'row',
    gesture: 'library popover: the pad’s handle dragged',
    start: BEZ,
    run: async (p, t) => {
      await act(async () => press(t.q('.pu-easerow__glyph')));
      const pad = dom.document.querySelector<HTMLElement>('.pu-popover .pu-bezierpad__pad')!;
      drawAt(pad, 1, 200, 132);
      await act(async () => {});
      const [hx, hy] = where(handles()[0]!);
      await drag(p, pad, [hx, hy], [[hx + 5, hy], [hx + 20, hy - 10], [hx + 30, hy - 20]]);
    },
  },
  {
    part: 'row',
    gesture: 'library popover: hover a preset, then the pad’s handle dragged',
    start: BEZ,
    run: async (p, t) => {
      await act(async () => press(t.q('.pu-easerow__glyph')));
      const o = option('p-out-expo');
      moveOver(o);
      hover(o);
      await act(async () => p.tick());
      await act(async () => p.tick());
      leave(o);
      await act(async () => p.tick());
      const pad = dom.document.querySelector<HTMLElement>('.pu-popover .pu-bezierpad__pad')!;
      drawAt(pad, 1, 200, 132);
      await act(async () => {});
      const [hx, hy] = where(handles()[0]!);
      await drag(p, pad, [hx, hy], [[hx + 5, hy], [hx + 20, hy - 10]]);
    },
  },
  {
    part: 'row',
    gesture: 'menu: Hold',
    start: half,
    reference: 'hold',
    run: async (_p, t) => {
      rightClick(t.q('.pu-easerow__glyph'));
      const line = [...dom.document.querySelectorAll<HTMLElement>('[role="menu"] [role="menuitem"]')].find((l) => l.textContent?.includes('Hold'))!;
      await act(async () => line.click());
    },
  },
  {
    part: 'row',
    gesture: 'sheet (touch): tap a tile',
    start: 'out',
    touch: true,
    reference: 'cubic-bezier(0.16, 1, 0.3, 1)',
    run: async (_p, t) => {
      const g = t.q('.pu-easerow__glyph');
      await act(async () => pointer(g, 'pointerdown', 40, { y: 10, pointerType: 'touch' }));
      await act(async () => pointer(g, 'pointerup', 40, { y: 10, pointerType: 'touch' }));
      const o = dom.document.querySelector<HTMLElement>('.pu-sheet-layer:not([data-closing]) .pu-easelibrary__tile[data-pu-item="p-out-expo"]')!;
      await act(async () => o.click());
      await act(async () => o.click());
    },
  },
  // ---- BezierPad
  {
    part: 'pad',
    gesture: 'handle 1 dragged',
    start: BEZ,
    run: async (p) => {
      const [hx, hy] = where(handles()[0]!);
      await drag(p, dom.document.querySelector('.pu-bezierpad__pad')!, [hx, hy], [[hx + 5, hy], [hx + 20, hy - 10], [hx + 40, hy - 20]]);
    },
  },
  {
    part: 'pad',
    gesture: 'handle 2 dragged then Esc',
    start: BEZ,
    cancel: true,
    run: async (p) => {
      const [hx, hy] = where(handles()[1]!);
      const box = dom.document.querySelector('.pu-bezierpad__pad')!;
      await drag(p, box, [hx, hy], [[hx - 5, hy], [hx - 20, hy + 10]], { release: false });
      await act(async () => key(dom.document.body, 'keydown', 'Escape'));
      await act(async () => pointer(box, 'pointerup', hx - 20, { y: hy + 10 }));
    },
  },
  {
    part: 'pad',
    gesture: 'handle → held, Esc, then the key’s repeats (still down) and its release',
    start: BEZ,
    cancel: true,
    run: async (p) => {
      await held(p, handles()[0]!, 'ArrowRight', 2, {}, false);
      await act(async () => key(handles()[0]!, 'keydown', 'Escape'));
      for (let i = 0; i < 3; i += 1) {
        await act(async () => key(handles()[0]!, 'keydown', 'ArrowRight', { repeat: true }));
        await act(async () => p.tick());
      }
      await act(async () => key(handles()[0]!, 'keyup', 'ArrowRight'));
    },
  },
  { part: 'pad', gesture: 'handle → held (4 repeats)', start: BEZ, reference: 'cubic-bezier(0.3, 0.1, 0.25, 1)', run: (p) => held(p, handles()[0]!, 'ArrowRight', 4) },
  { part: 'pad', gesture: 'handle ⇧↑ held (2 repeats)', start: BEZ, reference: 'cubic-bezier(0.25, 0.1, 0.25, 1.3)', run: (p) => held(p, handles()[1]!, 'ArrowUp', 2, { shiftKey: true }) },
  {
    part: 'pad',
    gesture: 'handle ↑ held then Esc',
    start: BEZ,
    cancel: true,
    run: async (p) => {
      await held(p, handles()[0]!, 'ArrowUp', 3, {}, false);
      await act(async () => key(handles()[0]!, 'keydown', 'Escape'));
      await act(async () => key(handles()[0]!, 'keyup', 'ArrowUp'));
    },
  },
  {
    part: 'pad',
    gesture: 'number x1 typed 0.5 ↵',
    start: BEZ,
    reference: 'cubic-bezier(0.5, 0.1, 0.25, 1)',
    run: async (_p, t) => {
      const input = t.q<HTMLInputElement>('.pu-bezierpad__numbers input');
      await act(async () => input.focus());
      await typeInto(input, '0.5');
      await act(async () => key(input, 'keydown', 'Enter'));
    },
  },
  {
    part: 'pad',
    gesture: 'number x1 ↑ held (3 repeats) in the field, then ↵',
    start: BEZ,
    reference: 'cubic-bezier(0.29, 0.1, 0.25, 1)',
    run: async (p, t) => {
      const input = t.q<HTMLInputElement>('.pu-bezierpad__numbers input');
      await act(async () => input.focus());
      await held(p, input, 'ArrowUp', 3);
      await act(async () => key(input, 'keydown', 'Enter'));
    },
  },
  {
    part: 'pad',
    gesture: 'number y2 ↑ ↑ then Esc',
    start: BEZ,
    cancel: true,
    run: async (p, t) => {
      const input = t.host.querySelectorAll<HTMLInputElement>('.pu-bezierpad__numbers input')[3]!;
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
    part: 'pad',
    gesture: 'number x1 scrubbed by its letter',
    start: BEZ,
    run: async (p, t) => {
      const prefix = t.q('.pu-bezierpad__numbers .pu-value__prefix');
      await drag(p, prefix, [100, 10], [[104, 10], [120, 10], [140, 10]]);
    },
  },
  {
    part: 'pad',
    gesture: 'number x1 dialled (touch): ruler drag',
    start: BEZ,
    touch: true,
    run: async (p, t) => {
      await act(async () => {});
      const readout = t.host.querySelectorAll<HTMLElement>('.pu-dialfield__readout')[0]!;
      await act(async () => readout.click());
      const ruler = dom.document.querySelector<HTMLElement>('.pu-sheet-layer:not([data-closing]) .pu-dial__ruler')!;
      await act(async () => pointer(ruler, 'pointerdown', 400));
      for (const x of [390, 370, 350]) {
        await act(async () => {
          pointer(ruler, 'pointermove', x);
          await frame();
        });
        await act(async () => p.tick());
      }
      await act(async () => pointer(ruler, 'pointerup', 350, { buttons: 0 }));
    },
  },
  {
    part: 'pad',
    gesture: 'number x1 dialled (touch): ruler → held (3 repeats)',
    start: BEZ,
    touch: true,
    reference: 'cubic-bezier(0.29, 0.1, 0.25, 1)',
    run: async (p, t) => {
      await act(async () => {});
      const readout = t.host.querySelectorAll<HTMLElement>('.pu-dialfield__readout')[0]!;
      await act(async () => readout.click());
      const ruler = dom.document.querySelector<HTMLElement>('.pu-sheet-layer:not([data-closing]) .pu-dial__ruler')!;
      await held(p, ruler, 'ArrowRight', 3);
    },
  },
  {
    part: 'pad',
    gesture: 'double click handle 1 (to its corner)',
    start: BEZ,
    reference: 'cubic-bezier(0, 0, 0.25, 1)',
    run: async () => void (await act(async () => void handles()[0]!.dispatchEvent(new dom.MouseEvent('dblclick', { bubbles: true })))),
  },
];

for (const c of CASES) {
  const reference: { end?: Ease | undefined } = { end: c.reference };
  const part = c.part === 'row' ? 'EaseRow' : 'BezierPad';
  for (const consumer of PLAIN_CONSUMERS)
    test(`${part}, ${c.gesture}, under ${consumer}`, async () => {
      const { probe, t } = mountPart(consumer, c.start, c.part, c.touch);
      await c.run(probe, t);
      if (consumer === 'C' && reference.end === undefined) reference.end = probe.commits.at(-1)?.value;
      holds(await judge(probe, { reference: reference.end, cancelled: Boolean(c.cancel) }), `${part}, ${c.gesture}, ${consumer}`);
      // Then the page sets an easing of its own: drawn at once, and the next gesture (a key) begins from it.
      await act(async () => key(dom.document.body, 'keydown', 'Escape'));
      const fresh = 'cubic-bezier(0.1, 0.2, 0.3, 0.4)';
      const drawn = () => (c.part === 'row' ? t.q('.pu-easerow__numbers').textContent ?? '' : handles()[0]?.getAttribute('aria-valuetext') ?? '');
      const on = () => (c.part === 'row' ? t.q('.pu-easerow__glyph') : handles()[0]!);
      const next = async () => {
        await act(async () => key(on(), 'keydown', 'ArrowRight'));
        await act(async () => key(on(), 'keyup', 'ArrowRight'));
      };
      holds(await pageSets(probe, fresh, drawn, c.part === 'row' ? /\.10 \.20 \.30 \.40/ : /0\.10.*0\.20/, next), `${part}, ${c.gesture}, ${consumer}, then the page sets an easing`);
    });
}

// Before a late consumer has applied the first gesture's commit, a second gesture begins where the first ended (the
// part holds its commit until it is applied: commit-hold.ts), not from the value still given, a stale one.

test('EaseRow: a bend, then at once a held arrow, the bend’s commit not yet come back (CL): two steps, each its own', async () => {
  const { probe, t } = mountPart('CL', half, 'row');
  const glyph = t.q('.pu-easerow__glyph');
  await drag(probe, glyph, [10, 10], [[20, 10], [40, 4], [70, 0]]);
  await held(probe, glyph, 'ArrowUp', 1);
  holds(await judgeTwo(probe), 'EaseRow, bend then keys, CL');
});

test('BezierPad: a handle dragged, then at once a held arrow on it, the drag’s commit not yet come back (CL)', async () => {
  const { probe } = mountPart('CL', BEZ, 'pad');
  const [hx, hy] = where(handles()[0]!);
  await drag(probe, dom.document.querySelector('.pu-bezierpad__pad')!, [hx, hy], [[hx + 5, hy], [hx + 20, hy - 10]]);
  await held(probe, handles()[0]!, 'ArrowRight', 1);
  holds(await judgeTwo(probe), 'BezierPad, drag then keys, CL');
});

test('EaseRow: a held arrow, then at once a bend, the keys’ commit not yet come back (CL): two steps, each its own', async () => {
  const { probe, t } = mountPart('CL', half, 'row');
  const glyph = t.q('.pu-easerow__glyph');
  await held(probe, glyph, 'ArrowUp', 2);
  await drag(probe, glyph, [10, 10], [[20, 10], [40, 4], [70, 0]]);
  holds(await judgeTwo(probe), 'EaseRow, keys then bend, CL');
});

test('EaseRow: a bend, then at once its menu’s Hold, the bend’s commit not yet come back (CL): two steps', async () => {
  const { probe, t } = mountPart('CL', half, 'row');
  const glyph = t.q('.pu-easerow__glyph');
  await drag(probe, glyph, [10, 10], [[20, 10], [40, 4], [70, 0]]);
  rightClick(glyph);
  const line = [...dom.document.querySelectorAll<HTMLElement>('[role="menu"] [role="menuitem"]')].find((l) => l.textContent?.includes('Hold'))!;
  await act(async () => line.click());
  holds(await judgeTwo(probe), 'EaseRow, bend then Hold, CL');
});

test('EaseRow under CL: from the bend’s commit until the consumer applies it, the picture and the name drawn are the commit’s', async () => {
  const { probe, t } = mountPart('CL', half, 'row');
  const glyph = t.q('.pu-easerow__glyph');
  await act(async () => pointer(glyph, 'pointerdown', 10, { y: 10 }));
  for (const [i, [x, y]] of ([[20, 10], [70, 0]] as const).entries()) {
    await act(async () => {
      pointer(glyph, 'pointermove', x, { y });
      await frame();
    });
    // One tick after the first move only: that input lands after the commit is sent, before the commit does.
    if (i === 0) await act(async () => probe.tick());
  }
  await act(async () => pointer(glyph, 'pointerup', 70, { y: 0 }));
  const drawn = () => [t.q('.pu-easerow__name').textContent, t.q('.pu-easerow__numbers').textContent, t.q('.pu-easerow__glyph path')?.getAttribute('d') ?? ''].join(' | ');
  const atEnd = drawn();
  for (let i = 0; i < 4; i += 1) {
    await act(async () => probe.tick());
    assert.equal(drawn(), atEnd, `tick ${i + 1}`);
  }
  assert.equal(probe.value(), probe.commits[0]!.value);
});

test('BezierPad: a held arrow on a handle, then at once that handle dragged, the keys’ commit not yet come back (CL)', async () => {
  const { probe } = mountPart('CL', BEZ, 'pad');
  await held(probe, handles()[0]!, 'ArrowRight', 2);
  const [hx, hy] = where(handles()[0]!);
  await drag(probe, dom.document.querySelector('.pu-bezierpad__pad')!, [hx, hy], [[hx + 5, hy], [hx + 20, hy - 10]]);
  holds(await judgeTwo(probe), 'BezierPad, keys then drag, CL');
});

test('BezierPad: a handle dragged, then at once a number typed, the drag’s commit not yet come back (CL)', async () => {
  const { probe, t } = mountPart('CL', BEZ, 'pad');
  const [hx, hy] = where(handles()[1]!);
  await drag(probe, dom.document.querySelector('.pu-bezierpad__pad')!, [hx, hy], [[hx - 5, hy], [hx - 20, hy + 10]]);
  const input = t.q<HTMLInputElement>('.pu-bezierpad__numbers input');
  await act(async () => input.focus());
  await typeInto(input, '0.5');
  await act(async () => key(input, 'keydown', 'Enter'));
  holds(await judgeTwo(probe), 'BezierPad, drag then a number, CL');
});

test('BezierPad: a handle dragged, then at once its double click (to its corner), the drag’s commit not yet come back (CL)', async () => {
  const { probe } = mountPart('CL', BEZ, 'pad');
  const [hx, hy] = where(handles()[0]!);
  await drag(probe, dom.document.querySelector('.pu-bezierpad__pad')!, [hx, hy], [[hx + 5, hy], [hx + 20, hy - 10]]);
  await act(async () => void handles()[1]!.dispatchEvent(new dom.MouseEvent('dblclick', { bubbles: true })));
  holds(await judgeTwo(probe), 'BezierPad, drag then corner, CL');
});

test('BezierPad: a handle dragged, then at once a number stepped by ↑ in its field, the drag’s commit not yet come back (CL)', async () => {
  const { probe, t } = mountPart('CL', BEZ, 'pad');
  const [hx, hy] = where(handles()[0]!);
  await drag(probe, dom.document.querySelector('.pu-bezierpad__pad')!, [hx, hy], [[hx + 5, hy], [hx + 20, hy - 10]]);
  const input = t.host.querySelectorAll<HTMLInputElement>('.pu-bezierpad__numbers input')[3]!;
  await act(async () => input.focus());
  await held(probe, input, 'ArrowUp', 1);
  await act(async () => key(input, 'keydown', 'Enter'));
  holds(await judgeTwo(probe), 'BezierPad, drag then a number stepped, CL');
});


test('As on main, outside <HoldCommits> (the answer to a late store), under CL: EaseRow: a bend, then at once a held arrow begins the second from what the store gives', async () => {
  const { probe, t } = mountPart('CL', half, 'row');
  const glyph = t.q('.pu-easerow__glyph');
  await drag(probe, glyph, [10, 10], [[20, 10], [40, 4], [70, 0]]);
  await held(probe, glyph, 'ArrowUp', 1);
  PIN(await judgeTwo(probe), 'EaseRow, bend then keys, CL outside', 'stale');
});
test('As on main, outside <HoldCommits> (the answer to a late store), under CL: BezierPad: a handle dragged, then at once a held arrow on it begins the second from what the store gives', async () => {
  const { probe } = mountPart('CL', BEZ, 'pad');
  const [hx, hy] = where(handles()[0]!);
  await drag(probe, dom.document.querySelector('.pu-bezierpad__pad')!, [hx, hy], [[hx + 5, hy], [hx + 20, hy - 10]]);
  await held(probe, handles()[0]!, 'ArrowRight', 1);
  PIN(await judgeTwo(probe), 'BezierPad, drag then keys, CL outside', 'stale');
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

test('EaseRow and BezierPad: a drag answered false is drawn back at once; a drag or keys that came back where they began are one cancel, no commit', async () => {
  const r = mountPart('R0', half, 'row');
  const before = r.t.q('.pu-easerow__numbers').textContent;
  await drag(r.probe, r.t.q('.pu-easerow__glyph'), [10, 10], [[30, 10], [60, 0]]);
  assert.equal(r.t.q('.pu-easerow__numbers').textContent, before, 'the row, back at once');
  await held(r.probe, r.t.q('.pu-easerow__glyph'), 'ArrowUp', 1);
  assert.equal(r.t.q('.pu-easerow__numbers').textContent, before, 'its keys’ commit answered false: back at once');
  cleanup();
  const p = mountPart('R0', BEZ, 'pad');
  const was = handles()[0]!.getAttribute('transform');
  const [hx, hy] = where(handles()[0]!);
  await drag(p.probe, dom.document.querySelector('.pu-bezierpad__pad')!, [hx, hy], [[hx + 5, hy], [hx + 20, hy - 10]]);
  assert.equal(handles()[0]!.getAttribute('transform'), was, 'the pad, back at once');
  await act(async () => key(handles()[0]!, 'keydown', 'ArrowRight'));
  await act(async () => key(handles()[0]!, 'keyup', 'ArrowRight'));
  assert.equal(p.probe.commits.length, 2);
  assert.equal(handles()[0]!.getAttribute('transform'), was, 'its keys’ commit answered false: back at once');
  cleanup();
  const q = mountPart('C', BEZ, 'pad');
  const [x0, y0] = where(handles()[0]!);
  await drag(q.probe, dom.document.querySelector('.pu-bezierpad__pad')!, [x0, y0], [[x0 + 20, y0], [x0, y0]]);
  const g = mountPart('C', half, 'row');
  await drag(g.probe, g.t.q('.pu-easerow__glyph'), [10, 10], [[30, 10], [10, 10]]);
  assert.equal(q.probe.commits.length + g.probe.commits.length, 0);
  assert.equal(q.probe.cancels.length, 1, 'the pad: the drag back');
  assert.equal(g.probe.cancels.length, 1, 'the row: the bend back');
});

test('EaseRow: its popover pad’s drag is the row’s commit: held for a silent store (CL), and drawn back at once when answered false (R0)', async () => {
  for (const consumer of ['CL', 'R0'] as const) {
    const { probe, t } = mountPart(consumer, BEZ, 'row');
    const glyph = t.q('.pu-easerow__glyph');
    const before = t.q('.pu-easerow__numbers').textContent;
    await act(async () => press(glyph));
    const pad = dom.document.querySelector<HTMLElement>('.pu-popover .pu-bezierpad__pad')!;
    drawAt(pad, 1, 200, 132);
    await act(async () => {});
    const [hx, hy] = where(dom.document.querySelector('.pu-popover .pu-bezierpad__handle')!);
    await drag(probe, pad, [hx, hy], [[hx + 10, hy], [hx + 30, hy - 15]]);
    await act(async () => key(dom.document.body, 'keydown', 'Escape'));
    const after = t.q('.pu-easerow__numbers').textContent;
    if (consumer === 'R0') assert.equal(after, before, 'R0: the row back at once');
    else {
      assert.notEqual(after, before, 'CL: the row draws the pad’s commit');
      await held(probe, glyph, 'ArrowUp', 0);
      assert.equal(probe.commits[1]!.from, probe.commits[0]!.value, 'CL: the row’s next gesture begins from it');
    }
    cleanup();
  }
});

test('EaseRow and BezierPad, outside <HoldCommits> (the default): a drag, or the pad’s arrows held together, that came back where they began are one cancel each, to the start, no commit', async () => {
  const g = mountPart('C', half, 'row');
  const glyph = g.t.q('.pu-easerow__glyph');
  await drag(g.probe, glyph, [10, 10], [[30, 10], [10, 10]]);
  assert.equal(g.probe.commits.length, 0, 'the row');
  assert.deepEqual(g.probe.cancels, [half], 'the row: the bend back (its arrows bend by its feel, and do not come back exactly)');
  cleanup();
  const q = mountPart('C', BEZ, 'pad');
  const [x0, y0] = where(handles()[0]!);
  await drag(q.probe, dom.document.querySelector('.pu-bezierpad__pad')!, [x0, y0], [[x0 + 20, y0], [x0, y0]]);
  await act(async () => key(handles()[0]!, 'keydown', 'ArrowUp'));
  await act(async () => key(handles()[0]!, 'keydown', 'ArrowDown'));
  await act(async () => key(handles()[0]!, 'keyup', 'ArrowDown'));
  await act(async () => key(handles()[0]!, 'keyup', 'ArrowUp'));
  assert.equal(q.probe.commits.length, 0, 'the pad');
  assert.deepEqual(q.probe.cancels, [BEZ, BEZ], 'the pad: the drag back, the arrows back');
});

// After a gesture the pad draws what it is given, as Value, the Dial and Handle do (on main, outside <HoldCommits>, it
// was painted again only when the easing given changed, so under a store that refuses by staying, R=, or applies
// nothing, N, its handle, arm and curve stayed where the gesture left them). Inside <HoldCommits> the hold's own rules
// stand: a silent store's commit is drawn (the bound is put out of reach here, so the machine's speed cannot end it).
// Every kind of store, both ways: what is drawn is what a pad freshly drawn from that easing draws.
const EVERY: readonly Consumer[] = ['C', 'E', 'N', 'E′', 'E″', 'L', 'CL', 'T', 'R=', 'R0', 'R≠'];
const padDrawing = (): string => {
  const arm = dom.document.querySelector('.pu-bezierpad__arm');
  const curve = dom.document.querySelector('.pu-bezierpad__curve');
  return `${handles()[0]!.getAttribute('transform')} | ${arm?.getAttribute('x2')},${arm?.getAttribute('y2')} | ${curve?.getAttribute('d')}`;
};
/** What a pad draws when it is freshly given `ease` (no gesture, no hold). */
function freshPad(ease: Ease): string {
  const t = mountTree(h(BezierPad, { ease, onCommit: () => {} }));
  drawAt(t.q('.pu-bezierpad__pad'), 1, 200, 132);
  const drawn = padDrawing();
  cleanup();
  return drawn;
}
for (const consumer of EVERY)
  for (const held of [false, true])
    test(`BezierPad under ${consumer}, ${held ? 'in' : 'out'}side a hold of its commits: after a drag and after its keys it draws what it is given`, async () => {
      within.held = false;
      const probe = newProbe<Ease>(consumer, BEZ);
      // T and R≠ answer with a curve of their own: its first handle 0.05 later than the one sent (always another value).
      probe.shape = (v) => {
        const b = bezierOf(v);
        return b ? spell([Math.min(1, Math.round((b[0] + 0.05) * 1e4) / 1e4), b[1], b[2], b[3]]) : v;
      };
      function Page() {
        const c = useConsumer(probe);
        return h(BezierPad, { ease: c.value, onInput: c.onInput, onCommit: c.onCommit, onCancel: c.onCancel });
      }
      const t = mountTree(held ? h(HoldCommits, { ms: 600_000 }, h(Page)) : h(Page));
      drawAt(t.q('.pu-bezierpad__pad'), 1, 200, 132);
      await act(async () => {});
      const silent = held && (consumer === 'R=' || consumer === 'N');
      const [hx, hy] = where(handles()[0]!);
      await drag(probe, dom.document.querySelector('.pu-bezierpad__pad')!, [hx, hy], [[hx + 5, hy], [hx + 20, hy - 10]]);
      await settle(probe);
      await act(async () => frame());
      const afterDrag = { drawn: padDrawing(), want: silent ? probe.commits.at(-1)!.value : probe.value() };
      await act(async () => key(handles()[0]!, 'keydown', 'ArrowDown'));
      await act(async () => key(handles()[0]!, 'keyup', 'ArrowDown'));
      await settle(probe);
      await act(async () => frame());
      const afterKeys = { drawn: padDrawing(), want: silent ? probe.commits.at(-1)!.value : probe.value() };
      assert.equal(probe.commits.length, 2, 'two gestures, two commits');
      if (consumer === 'R=' || consumer === 'N' || consumer === 'R0') assert.equal(probe.value(), BEZ, 'the value given never changed');
      cleanup();
      assert.equal(afterDrag.drawn, freshPad(afterDrag.want), `after the drag: drawn from ${afterDrag.want}`);
      assert.equal(afterKeys.drawn, freshPad(afterKeys.want), `after the keys: drawn from ${afterKeys.want}`);
    });


// The repaint after a gesture waits for its end: while a drag or held arrows go on, the handle stays under the hand
// whatever renders. The page here echoes inputs a tick late (E″) and draws itself again with nothing new given (a
// parent's own state): React then leaves the drawing alone, and only a repaint from the easing given, one input
// behind the hand, would pull the handle back.
function lateEchoPad() {
  const probe = newProbe<Ease>('E″', BEZ);
  const page = { bump: () => {} };
  function Page() {
    const c = useConsumer(probe);
    const [, setN] = useState(0);
    page.bump = () => setN((n) => n + 1);
    return h(BezierPad, { ease: c.value, onInput: c.onInput, onCommit: c.onCommit, onCancel: c.onCancel });
  }
  const t = mountTree(h(Page));
  drawAt(t.q('.pu-bezierpad__pad'), 1, 200, 132);
  return { probe, page };
}

test('BezierPad: during a drag, a render with nothing new given leaves the handle under the hand (the repaint waits for the release)', async () => {
  const { probe, page } = lateEchoPad();
  const pad = dom.document.querySelector('.pu-bezierpad__pad')!;
  const [hx, hy] = where(handles()[0]!);
  await act(async () => pointer(pad, 'pointerdown', hx, { y: hy }));
  // Two moves whose echoes land a tick late, then the last one, still unanswered.
  for (const [x, y] of [[hx + 10, hy], [hx + 20, hy - 6]] as const) {
    await act(async () => {
      pointer(pad, 'pointermove', x, { y });
      await frame();
    });
    await act(async () => probe.tick());
  }
  await act(async () => probe.tick());
  await act(async () => {
    pointer(pad, 'pointermove', hx + 30, { y: hy - 12 });
    await frame();
  });
  const hand = handles()[0]!.getAttribute('transform');
  assert.ok(probe.value() !== probe.inputs.at(-1), 'the store is an input behind');
  await act(async () => page.bump());
  assert.equal(handles()[0]!.getAttribute('transform'), hand, 'still under the hand');
  await act(async () => pointer(pad, 'pointerup', hx + 30, { y: hy - 12 }));
});

test('BezierPad: while an arrow is held, a render with nothing new given leaves the handle where the keys put it', async () => {
  const { probe, page } = lateEchoPad();
  const g = handles()[0]!;
  await act(async () => key(g, 'keydown', 'ArrowUp'));
  for (let i = 0; i < 3; i += 1) await act(async () => key(g, 'keydown', 'ArrowUp', { repeat: true }));
  const keys = g.getAttribute('transform');
  assert.ok(probe.value() !== probe.inputs.at(-1), 'the store is behind the keys');
  await act(async () => page.bump());
  assert.equal(handles()[0]!.getAttribute('transform'), keys, 'still where the keys put it');
  await act(async () => key(g, 'keyup', 'ArrowUp'));
});
