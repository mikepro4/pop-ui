// useWhole by itself: one value changed from several controls, a gesture at a time. What the pads built on it promise
// together is in undo-spring.test.ts and undo-stagger.test.ts; here are the moments between two gestures, told by hand:
// one that ends another, one that still speaks after its end, two before the page has been drawn again.
import { dom } from './dom.test-helper.ts';
import { useTestClock } from './clock.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, type ReactNode } from 'react';
import { HoldCommits } from './commit-hold.ts';
import { newProbe, useConsumer, type Consumer } from './consumers.test-helper.ts';
import { cleanup, mountTree } from './render.test-helper.ts';
import { useWhole, type WholeSource, type WholeValue } from './whole-value.ts';

useTestClock();
afterEach(cleanup);

type Two = { a: number; b: number };
const START: Two = { a: 0, b: 0 };

function mountWhole(consumer: Consumer, more: Partial<Pick<WholeSource<Two>, 'mixed' | 'off'>> = {}, held = false) {
  const probe = newProbe<Two>(consumer, START);
  const painted: Two[] = [];
  const said: Two[] = [];
  let whole!: WholeValue<Two>;
  function Page(): ReactNode {
    const c = useConsumer(probe);
    whole = useWhole<Two>({
      value: c.value,
      events: { onInput: c.onInput, onCommit: c.onCommit as (c: unknown) => void, onCancel: c.onCancel },
      label: (from, next) => (from.a === next.a ? 'B' : 'A'),
      off: false,
      paint: (next) => void painted.push(next),
      say: (value) => void said.push(value),
      view: () => dom as unknown as Window,
      ...more,
    });
    return h('output', null, JSON.stringify(whole.reached.current ?? whole.value));
  }
  const page = h(Page);
  const t = mountTree(held ? h(HoldCommits, { ms: 600_000 }, page) : page);
  return { probe, painted, said, run: () => whole.run, drawn: () => JSON.parse(t.q('output').textContent!) as Two };
}
const commits = (w: ReturnType<typeof mountWhole>): [Two, Two, string][] => w.probe.commits.map((c) => [c.from, c.value, c.label]);

test('a gesture is many inputs and one commit of the whole; brought back to where it began, one cancel', async () => {
  const w = mountWhole('C');
  act(() => {
    assert.deepEqual(w.run().take('drag:1'), START);
    w.run().input({ a: 1, b: 0 }, 'drag:1');
    w.run().input({ a: 2, b: 0 }, 'drag:1');
  });
  assert.deepEqual([w.painted, w.run().begun()], [[{ a: 1, b: 0 }, { a: 2, b: 0 }], START]);
  await act(async () => void w.run().commit({ a: 2, b: 0 }, 'drag:1'));
  assert.deepEqual([commits(w), w.probe.cancels, w.said, w.drawn()], [[[START, { a: 2, b: 0 }, 'A']], [], [{ a: 2, b: 0 }], { a: 2, b: 0 }]);
  act(() => {
    w.run().input({ a: 2, b: 7 }, 'drag:2');
    w.run().commit({ a: 2, b: 0 }, 'drag:2');
  });
  assert.deepEqual([w.probe.commits.length, w.probe.cancels], [1, [{ a: 2, b: 0 }]]);
  // One that never moved is told of not at all.
  act(() => void w.run().commit({ a: 2, b: 0 }, 'drag:3'));
  assert.deepEqual([w.probe.commits.length, w.probe.cancels.length], [1, 1]);
});

test('another gesture ends the one in hand as its own, and is made to what that one left', () => {
  const w = mountWhole('C');
  let stopped = 0;
  act(() => {
    w.run().take('dial:1', () => (stopped += 1));
    w.run().input({ a: 5, b: 0 }, 'dial:1');
    // The second reads where it begins as it takes the value, before its first input.
    const from = w.run().take('drag:2')!;
    assert.deepEqual(from, { a: 5, b: 0 });
    assert.equal(stopped, 1, 'and what made the first is stopped');
    w.run().input({ ...from, b: 3 }, 'drag:2');
    w.run().commit({ ...from, b: 3 }, 'drag:2');
  });
  assert.deepEqual(commits(w), [[START, { a: 5, b: 0 }, 'A'], [{ a: 5, b: 0 }, { a: 5, b: 3 }, 'B']]);
  assert.deepEqual(w.drawn(), { a: 5, b: 3 });
});

test('a gesture that has had its end is not heard again: it neither moves the value nor ends the one now in hand', () => {
  const w = mountWhole('C');
  act(() => {
    w.run().input({ a: 5, b: 0 }, 'drag:1');
    w.run().input({ a: 5, b: 3 }, 'drag:2');
    // The first finger is still down, and still speaks.
    assert.equal(w.run().take('drag:1'), null);
    w.run().input({ a: 9, b: 0 }, 'drag:1');
    assert.ok(w.run().dragged());
    w.run().cancel('drag:1');
    assert.ok(w.run().dragged(), 'the second is in hand all the while');
    assert.equal(w.run().commit({ a: 9, b: 0 }, 'drag:1'), false, 'and what it says at its end came to nothing');
    w.run().input({ a: 5, b: 4 }, 'drag:2');
    w.run().commit({ a: 5, b: 4 }, 'drag:2');
  });
  assert.deepEqual(commits(w), [[START, { a: 5, b: 0 }, 'A'], [{ a: 5, b: 0 }, { a: 5, b: 4 }, 'B']]);
  assert.deepEqual([w.probe.cancels, w.painted.at(-1)], [[], { a: 5, b: 4 }]);
});

test('nor is it heard after many others have had theirs: a finger that has stayed down all the while', () => {
  const w = mountWhole('C');
  act(() => {
    w.run().input({ a: 1, b: 0 }, 'drag:1');
    for (let i = 2; i <= 9; i += 1) w.run().input({ a: i, b: 0 }, `drag:${i}`);
    w.run().commit({ a: 9, b: 0 }, 'drag:9');
    w.run().input({ a: 0, b: 7 }, 'drag:1');
    w.run().commit({ a: 0, b: 7 }, 'drag:1');
  });
  assert.deepEqual([w.probe.commits.length, w.probe.commits.at(-1)!.value, w.painted.at(-1)], [9, { a: 9, b: 0 }, { a: 9, b: 0 }]);
});

test('a change with no gesture (a line of a menu, a button) ends what is in hand first, and is made to what that left', () => {
  const w = mountWhole('C');
  act(() => {
    w.run().input({ a: 5, b: 0 }, 'dial:1');
    assert.equal(w.run().set((now) => ({ ...now, b: 1 }), 'menu'), true);
  });
  assert.deepEqual(commits(w), [[START, { a: 5, b: 0 }, 'A'], [{ a: 5, b: 0 }, { a: 5, b: 1 }, 'B']]);
  act(() => void assert.equal(w.run().set({ a: 5, b: 1 }, 'menu'), false, 'one to what is there already is none'));
  assert.equal(w.probe.commits.length, 2);
});

test('two changes before the page is drawn again: the second is made to what the first left, a commit or a cancel', () => {
  const w = mountWhole('C');
  act(() => {
    w.run().set({ a: 1, b: 0 }, 'menu');
    assert.deepEqual(w.run().now(), { a: 1, b: 0 });
    w.run().set((now) => ({ ...now, b: 1 }), 'menu');
  });
  assert.deepEqual([commits(w).at(-1), w.drawn()], [[{ a: 1, b: 0 }, { a: 1, b: 1 }, 'B'], { a: 1, b: 1 }]);
  // The application applies every input: at the cancel it still gives the last of them.
  const e = mountWhole('E');
  act(() => e.run().input({ a: 7, b: 0 }, 'drag:1'));
  assert.deepEqual(e.drawn(), { a: 7, b: 0 });
  act(() => {
    e.run().cancel('drag:1');
    assert.deepEqual(e.run().now(), START);
    e.run().set((now) => ({ ...now, b: 1 }), 'menu');
  });
  assert.deepEqual([e.probe.cancels, commits(e), e.drawn()], [[START], [[START, { a: 0, b: 1 }, 'B']], { a: 0, b: 1 }]);
});

test('with a commit the store has not applied yet, a gesture cancelled leaves that commit, drawn and begun from', () => {
  const w = mountWhole('N', {}, true);
  act(() => void w.run().set({ a: 1, b: 0 }, 'menu'));
  assert.deepEqual(w.drawn(), { a: 1, b: 0 }, 'held');
  act(() => w.run().input({ a: 1, b: 9 }, 'drag:1'));
  act(() => {
    w.run().cancel('drag:1');
    assert.deepEqual(w.run().now(), { a: 1, b: 0 });
  });
  assert.deepEqual([w.drawn(), w.probe.cancels], [{ a: 1, b: 0 }, [START]], 'the application is told to put back what it gives');
});

test('a commit answered false leaves nothing: the next begins from what there was, and nothing is said', async () => {
  const w = mountWhole('R0');
  await act(async () => {
    w.run().input({ a: 4, b: 0 }, 'drag:1');
    assert.equal(w.run().commit({ a: 4, b: 0 }, 'drag:1'), false);
    assert.deepEqual(w.run().now(), START);
    assert.equal(w.run().set((now) => ({ ...now, b: 2 }), 'menu'), false);
  });
  assert.deepEqual([w.probe.commits.map((c) => c.from), w.said, w.drawn()], [[START, START], [], START]);
});

test('what the application gives in the middle of a gesture is drawn, and the gesture goes on from where it began', () => {
  const w = mountWhole('C');
  act(() => w.run().input({ a: 3, b: 0 }, 'drag:1'));
  act(() => w.probe.set({ a: 0, b: 8 }));
  assert.deepEqual(w.drawn(), { a: 0, b: 8 });
  act(() => void w.run().commit({ a: 4, b: 0 }, 'drag:1'));
  assert.deepEqual(commits(w), [[START, { a: 4, b: 0 }, 'A']]);
});

test('one only tried on is put back by the next gesture, and kept by a commit of its own', () => {
  const w = mountWhole('C');
  act(() => {
    w.run().input({ a: 1, b: 0 }, 'rest:1');
    w.run().input({ a: 0, b: 5 }, 'drag:2');
    w.run().commit({ a: 0, b: 5 }, 'drag:2');
  });
  assert.deepEqual([commits(w), w.probe.cancels], [[[START, { a: 0, b: 5 }, 'B']], [START]]);
  act(() => {
    w.run().input({ a: 1, b: 5 }, 'rest:3');
    w.run().commit({ a: 1, b: 5 }, 'rest:3');
  });
  assert.deepEqual([w.probe.commits.length, w.probe.cancels.length], [2, 1]);
});

test('a hand has hold of the value from a pointer’s first input to its end; the keys never have', () => {
  const w = mountWhole('C');
  act(() => void w.run().take('drag:1'));
  assert.ok(!w.run().dragged(), 'pressed, not moved');
  for (const [gesture, yes] of [['drag:1', true], ['scrub:2', true], ['dial:3', true], ['key:4', false], ['rest:5', false]] as const) {
    act(() => w.run().input({ a: Number(gesture.split(':')[1]), b: 0 }, gesture));
    assert.equal(w.run().dragged(), yes, gesture);
  }
  act(() => w.run().settle());
  assert.ok(!w.run().dragged());
});

test('several values at once: a change is told also when it is to the one given; off, none is', () => {
  const mixed = mountWhole('C', { mixed: true });
  act(() => void assert.equal(mixed.run().set(START, 'menu'), true));
  act(() => {
    mixed.run().take('drag:1');
    mixed.run().commit(START, 'drag:1');
  });
  assert.deepEqual(commits(mixed).map(([from, to]) => [from, to]), [[START, START], [START, START]]);
  const off = mountWhole('C', { off: true });
  act(() => void assert.equal(off.run().set({ a: 1, b: 1 }, 'menu'), false));
  assert.equal(off.probe.commits.length, 0);
});
