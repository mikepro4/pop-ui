// Handle's gestures under every kind of consumer (consumers.test-helper.ts): one commit, one step of history, the end
// the same as under a consumer of commits only, undo back exactly to where it began; Esc cancels, the held arrow too.
import { dom, frame, key, pointer } from './dom.test-helper.ts';
import { afterEach, test } from 'node:test';
import { act, createElement as h } from 'react';
import { CONSUMERS, holds, judge, judgeTwo, newProbe, useConsumer, type Consumer, type Probe } from './consumers.test-helper.ts';
import { Frame } from './frame.ts';
import { Handle, type HandleProps } from './handle.ts';
import { cleanup, mountTree, sizeAll } from './render.test-helper.ts';

type Place = { x: number; y: number };
let unsize: (() => void) | null = null;
afterEach(() => {
  cleanup();
  unsize?.();
  unsize = null;
});

function setup(consumer: Consumer, more: Partial<HandleProps> = {}) {
  unsize = sizeAll('pu-frame__picture', 400, 200);
  const probe = newProbe<Place>(consumer, { x: 0.5, y: 0.5 });
  function Page() {
    const c = useConsumer(probe, (v) => ({ ...v }));
    return h(Frame, { title: 'Glow' }, h(Handle, { kind: 'point', label: 'Glow', onInput: (p: Place) => c.onInput(p), onCommit: c.onCommit, onCancel: c.onCancel, ...more, x: c.value.x, y: c.value.y }));
  }
  const t = mountTree(h(Page));
  return { probe, t, button: t.q<HTMLButtonElement>('.pu-handle') };
}

async function drag(p: Probe<Place>, el: Element, from: Place, moves: readonly Place[], release = true) {
  await act(async () => pointer(el, 'pointerdown', from.x, { y: from.y }));
  for (const m of moves) {
    await act(async () => {
      pointer(el, 'pointermove', m.x, { y: m.y });
      await frame();
    });
    await act(async () => p.tick());
  }
  if (release) await act(async () => pointer(el, 'pointerup', moves.at(-1)!.x, { y: moves.at(-1)!.y }));
}

async function held(p: Probe<Place>, el: Element, name: string, repeats: number, more: { shiftKey?: boolean } = {}, release = true) {
  await act(async () => key(el, 'keydown', name, more));
  await act(async () => p.tick());
  for (let i = 0; i < repeats; i += 1) {
    await act(async () => key(el, 'keydown', name, { ...more, repeat: true }));
    await act(async () => p.tick());
  }
  if (release) await act(async () => key(el, 'keyup', name, more));
}

type Case = { gesture: string; more?: Partial<HandleProps>; cancelled?: boolean; reference?: Place; run(p: Probe<Place>, b: HTMLButtonElement): Promise<void> };

const CASES: Case[] = [
  { gesture: 'a drag', reference: { x: 0.6, y: 0.55 }, run: (p, b) => drag(p, b, { x: 10, y: 10 }, [{ x: 20, y: 12 }, { x: 40, y: 16 }, { x: 50, y: 20 }]) },
  { gesture: 'a bar’s drag (across only)', more: { kind: 'bar' }, reference: { x: 0.6, y: 0.5 }, run: (p, b) => drag(p, b, { x: 10, y: 10 }, [{ x: 20, y: 12 }, { x: 40, y: 16 }, { x: 50, y: 20 }]) },
  {
    gesture: 'a drag, then Esc',
    cancelled: true,
    run: async (p, b) => {
      await drag(p, b, { x: 10, y: 10 }, [{ x: 30, y: 10 }, { x: 50, y: 10 }], false);
      await act(async () => key(b, 'keydown', 'Escape'));
      await act(async () => pointer(b, 'pointerup', 50, { y: 10 }));
    },
  },
  { gesture: '→ once', reference: { x: 0.51, y: 0.5 }, run: (p, b) => held(p, b, 'ArrowRight', 0) },
  { gesture: '→ held (3 repeats)', reference: { x: 0.54, y: 0.5 }, run: (p, b) => held(p, b, 'ArrowRight', 3) },
  { gesture: '⇧ ↓ held (2 repeats)', reference: { x: 0.5, y: 0.8 }, run: (p, b) => held(p, b, 'ArrowDown', 2, { shiftKey: true }) },
  {
    gesture: '→ held, then Esc',
    cancelled: true,
    run: async (p, b) => {
      await held(p, b, 'ArrowRight', 2, {}, false);
      await act(async () => key(b, 'keydown', 'Escape'));
      await act(async () => key(b, 'keyup', 'ArrowRight'));
    },
  },
  {
    gesture: 'a bar’s ⇧ → held, then Esc',
    more: { kind: 'bar' },
    cancelled: true,
    run: async (p, b) => {
      await held(p, b, 'ArrowRight', 2, { shiftKey: true }, false);
      await act(async () => key(b, 'keydown', 'Escape', { shiftKey: true }));
      await act(async () => key(b, 'keyup', 'ArrowRight', { shiftKey: true }));
    },
  },
];

for (const c of CASES) {
  const reference: { end?: Place | undefined } = { end: c.reference };
  for (const consumer of CONSUMERS)
    test(`Handle, ${c.gesture}, under ${consumer}`, async () => {
      const s = setup(consumer, c.more);
      await c.run(s.probe, s.button);
      if (consumer === 'C' && !reference.end) reference.end = s.probe.commits.at(-1)?.value;
      holds(await judge(s.probe, { reference: reference.end, cancelled: Boolean(c.cancelled) }), `Handle, ${c.gesture}, ${consumer}`);
    });
}

/** A known gap, kept here so it is seen and turns green when mended: a part that draws the value it is given begins a
 *  second gesture from that value, so before a late consumer has applied the first gesture's commit the second takes a
 *  stale start (and Lights, seeing the commit land under it, cancels it). */
const STALE = 'a second gesture begun before the first commit is applied takes a stale start';

test('Handle: a drag, then at once a held arrow, the drag’s commit not yet come back (L): two steps, each its own', { todo: STALE }, async () => {
  const s = setup('L');
  await drag(s.probe, s.button, { x: 10, y: 10 }, [{ x: 30, y: 10 }, { x: 50, y: 10 }]);
  await held(s.probe, s.button, 'ArrowDown', 1);
  holds(await judgeTwo(s.probe), 'Handle, drag then keys, L');
});

void dom;
