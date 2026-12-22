// Handle's gestures under every kind of consumer (consumers.test-helper.ts): one commit, one step of history, the end
// the same as under a consumer of commits only, undo back exactly to where it began; Esc cancels, the held arrow too.
import { dom, key, pointer } from './dom.test-helper.ts';
import { frame, useTestClock } from './clock.test-helper.ts';
import { afterEach, test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h } from 'react';
import { within, inHold, CONSUMERS, holds, judge, judgeTwo, newProbe, pageSets, useConsumer, type Consumer, type Probe } from './consumers.test-helper.ts';
import { Frame } from './frame.ts';
import { Handle, type HandleProps } from './handle.ts';
import { cleanup, mountTree, sizeAll } from './render.test-helper.ts';

// The tests of a late store's commits held (CL, a refusal, a false answer) stand inside <HoldCommits>, by their names;
// every other test is outside it, as an application is by default.
beforeEach((t) => {
  within.held = /\(CL\)|under CL|answered false|inside <HoldCommits>/.test(t.name) && !/^As on main/.test(t.name);
});


type Place = { x: number; y: number };
let unsize: (() => void) | null = null;
// The clock is the file's own: frames and performance.now are the test clock's (a frame is 16 ms of it), so the
// 400 ms bound of a held commit is what the test says, however busy the machine is: a second gesture begun "at once"
// is begun at once.
useTestClock();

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
  const t = mountTree(inHold(h(Page)));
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
    gesture: '→ held, Esc, then the key’s repeats (still down) and its release',
    cancelled: true,
    run: async (p, b) => {
      await held(p, b, 'ArrowRight', 2, {}, false);
      await act(async () => key(b, 'keydown', 'Escape'));
      for (let i = 0; i < 3; i += 1) {
        await act(async () => key(b, 'keydown', 'ArrowRight', { repeat: true }));
        await act(async () => p.tick());
      }
      await act(async () => key(b, 'keyup', 'ArrowRight'));
    },
  },
  {
    gesture: '→ held, Esc, its repeats, released, then → pressed again',
    reference: { x: 0.51, y: 0.5 },
    run: async (p, b) => {
      await held(p, b, 'ArrowRight', 2, {}, false);
      await act(async () => key(b, 'keydown', 'Escape'));
      await act(async () => key(b, 'keydown', 'ArrowRight', { repeat: true }));
      await act(async () => key(b, 'keyup', 'ArrowRight'));
      await held(p, b, 'ArrowRight', 0);
    },
  },
  {
    gesture: '→ held, ↓ held too (one gesture), Esc, then both repeat: nothing committed',
    cancelled: true,
    run: async (_p, b) => {
      const el = b;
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
      // Then the page sets a place of its own: drawn at once, and the next gesture (→) begins from it.
      const next = async () => {
        await act(async () => key(s.button, 'keydown', 'ArrowRight'));
        await act(async () => key(s.button, 'keyup', 'ArrowRight'));
      };
      holds(await pageSets(s.probe, { x: 0.2, y: 0.3 }, () => `${s.button.style.left} ${s.button.style.top}`, /^20% 30%$/, next), `Handle, ${c.gesture}, ${consumer}, then the page sets a place`);
    });
}

// Before a late consumer has applied the first gesture's commit, a second gesture begins where the first ended (the
// handle holds its commit until it is applied: commit-hold.ts), not from the place still given, a stale one.

test('Handle: a drag, then at once a held arrow, the drag’s commit not yet come back (CL): two steps, each its own', async () => {
  const s = setup('CL');
  await drag(s.probe, s.button, { x: 10, y: 10 }, [{ x: 30, y: 10 }, { x: 50, y: 10 }]);
  await held(s.probe, s.button, 'ArrowDown', 1);
  holds(await judgeTwo(s.probe), 'Handle, drag then keys, CL');
});

void dom;

test('Handle: two drags, the first one’s commit not yet come back (CL): the second begins where the first ended', async () => {
  const s = setup('CL');
  for (const [a, z] of [[10, 50], [50, 90]] as const) {
    await act(async () => pointer(s.button, 'pointerdown', a, { y: 10 }));
    for (const x of [a + 10, z])
      await act(async () => {
        pointer(s.button, 'pointermove', x, { y: 10 });
        await frame();
      });
    await act(async () => pointer(s.button, 'pointerup', z, { y: 10 }));
  }
  holds(await judgeTwo(s.probe), 'Handle, two drags, CL');
});

test('Handle: a held arrow released, then at once a drag, the keys’ commit not yet come back (CL): two steps', async () => {
  const s = setup('CL');
  await held(s.probe, s.button, 'ArrowRight', 2);
  await drag(s.probe, s.button, { x: 10, y: 10 }, [{ x: 30, y: 10 }, { x: 50, y: 20 }]);
  holds(await judgeTwo(s.probe), 'Handle, keys then drag, CL');
});

test('Handle under CL: from the drag’s commit until the consumer applies it, it is drawn where the drag put it', async () => {
  const s = setup('CL');
  await act(async () => pointer(s.button, 'pointerdown', 10, { y: 10 }));
  for (const [i, x] of [30, 70].entries()) {
    await act(async () => {
      pointer(s.button, 'pointermove', x, { y: 10 });
      await frame();
    });
    // One tick after the first move only: that input lands after the commit is sent, before the commit does.
    if (i === 0) await act(async () => s.probe.tick());
  }
  await act(async () => pointer(s.button, 'pointerup', 70, { y: 10 }));
  const drawn = () => [s.button.style.left, s.button.style.top, s.button.getAttribute('aria-valuenow')].join(' ');
  const atEnd = drawn();
  assert.equal(atEnd, '65% 50% 0.65');
  for (let i = 0; i < 4; i += 1) {
    await act(async () => s.probe.tick());
    assert.equal(drawn(), atEnd, `tick ${i + 1}`);
  }
  assert.equal(s.probe.value().x, 0.65);
});

test('Handle under CL: a press while an arrow is held begins its drag where the keys left it (the keys’ commit not yet come back)', async () => {
  const s = setup('CL');
  await held(s.probe, s.button, 'ArrowRight', 2, {}, false);
  await drag(s.probe, s.button, { x: 10, y: 10 }, [{ x: 30, y: 10 }, { x: 50, y: 20 }]);
  await act(async () => key(s.button, 'keyup', 'ArrowRight'));
  holds(await judgeTwo(s.probe), 'Handle, a press while keys held, CL');
});

test('As on main, outside <HoldCommits> (the answer to a late store), under CL: Handle: a drag, then at once a held arrow begins the second from what the store gives', async () => {
  const s = setup('CL');
  await drag(s.probe, s.button, { x: 10, y: 10 }, [{ x: 30, y: 10 }, { x: 50, y: 10 }]);
  await held(s.probe, s.button, 'ArrowDown', 1);
  PIN(await judgeTwo(s.probe), 'Handle, drag then keys, CL outside', 'stale');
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

test('Handle: a drag answered false is drawn back at once; a drag or keys that came back where they began are one cancel, no commit', async () => {
  const r = setup('R0');
  await drag(r.probe, r.button, { x: 10, y: 10 }, [{ x: 30, y: 10 }, { x: 50, y: 10 }]);
  assert.equal(r.button.style.left, '50%', 'back at once');
  cleanup();
  unsize?.();
  const s = setup('C');
  await drag(s.probe, s.button, { x: 10, y: 10 }, [{ x: 30, y: 10 }, { x: 10, y: 10 }]);
  await act(async () => key(s.button, 'keydown', 'ArrowRight'));
  await act(async () => key(s.button, 'keydown', 'ArrowLeft'));
  await act(async () => key(s.button, 'keyup', 'ArrowLeft'));
  assert.equal(s.probe.commits.length, 0);
  assert.equal(s.probe.cancels.length, 2);
});

test('Handle, outside <HoldCommits> (the default): a drag, or arrows held together, that came back where they began are one cancel each, to the start, no commit', async () => {
  const s = setup('C');
  await drag(s.probe, s.button, { x: 10, y: 10 }, [{ x: 30, y: 10 }, { x: 10, y: 10 }]);
  await act(async () => key(s.button, 'keydown', 'ArrowRight'));
  await act(async () => key(s.button, 'keydown', 'ArrowLeft'));
  await act(async () => key(s.button, 'keyup', 'ArrowLeft'));
  await act(async () => key(s.button, 'keyup', 'ArrowRight'));
  assert.equal(s.probe.commits.length, 0);
  assert.deepEqual(s.probe.cancels, [{ x: 0.5, y: 0.5 }, { x: 0.5, y: 0.5 }]);
});
