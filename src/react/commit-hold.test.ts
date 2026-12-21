// The hold of a commit the application has not applied yet: each of its rules alone, on a clock of the test's own,
// then the hook drawing the part again at the bound.
import { dom } from './dom.test-helper.ts';
import { frame, useTestClock } from './clock.test-helper.ts';
import { cleanup, mount } from './render.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useState } from 'react';
import { HOLD_MOST, HoldCommits, commitHold, sameData, useCommitHold, type CommitHold } from './commit-hold.ts';

useTestClock();
afterEach(cleanup);

function held<T>() {
  const time = { now: 0 };
  const hold = commitHold<T>({ clock: () => time.now });
  return { hold, time };
}

test('sameData: by content, numbers by value, a missing key and an undefined one alike', () => {
  assert.ok(sameData(0.73, 0.73));
  assert.ok(!sameData(0.73, 0.7300000000000001));
  assert.ok(sameData(Number.NaN, Number.NaN));
  assert.ok(sameData({ x: 0.5, y: [1, 2] }, { y: [1, 2], x: 0.5 }));
  assert.ok(sameData({ x: 1, y: undefined }, { x: 1 }));
  assert.ok(!sameData({ x: 1 }, { x: 1, y: 2 }));
  assert.ok(!sameData([1, 2], { 0: 1, 1: 2 }));
  assert.ok(!sameData([1, 2], [1, 2, 3]));
  assert.ok(!sameData('a', 'b'));
  assert.ok(!sameData(null, {}));
});

test('sameData: anything but plain data by identity (two equal dates, two maps)', () => {
  assert.ok(!sameData(new Date(0), new Date(0)));
  assert.ok(!sameData(new Map([[1, 2]]), new Map([[1, 2]])));
  class Point {
    x: number;
    constructor(x: number) {
      this.x = x;
    }
  }
  assert.ok(!sameData(new Point(1), new Point(1)));
  const d = new Date(0);
  assert.ok(sameData(d, d));
  assert.ok(sameData(Object.create(null) as object, {}));
});

test('nothing held: the value given is read', () => {
  const { hold } = held<number>();
  assert.equal(hold.read(0.64), 0.64);
  assert.equal(hold.until(), null);
});

test('silent through the gesture: the commit is held while the application still gives what it gave as the gesture began', () => {
  const { hold } = held<number>();
  hold.read(0.64);
  hold.keep({ value: 0.73, from: 0.64 });
  assert.equal(hold.read(0.64), 0.73);
  assert.equal(hold.read(0.64), 0.73, 'and again: it holds');
  assert.deepEqual(hold.behind(), [0.64]);
});

test('an application that spoke during the gesture is never held: what it gives at the commit is its answer', () => {
  const { hold } = held<number>();
  hold.read(0.64);
  hold.read(0.7);
  hold.keep({ value: 0.73, from: 0.64 });
  assert.equal(hold.until(), null);
  assert.equal(hold.read(0.7), 0.7);
});

test('the first different value given ends the hold, whatever it is: the commit, a clamp, a rounding, another value', () => {
  for (const answer of [0.73, 0.7, 1, 0.2]) {
    const { hold } = held<number>();
    hold.read(0.64);
    hold.keep({ value: 0.73, from: 0.64 });
    assert.equal(hold.read(answer), answer, `${answer}`);
    assert.equal(hold.until(), null);
    assert.equal(hold.read(0.64), 0.64, 'over for good: the old start given again is read as it is');
  }
});

test('onCommit’s answer: false ends the hold at once; anything else keeps it', () => {
  const { hold } = held<number>();
  hold.read(0.64);
  hold.keep({ value: 0.73, from: 0.64 });
  hold.answer(undefined);
  hold.answer(true);
  assert.equal(hold.read(0.64), 0.73);
  hold.answer(false);
  assert.equal(hold.read(0.64), 0.64);
});

test('the bound: HOLD_MOST after the first commit left unanswered, not restarted by the commits after it', () => {
  const { hold, time } = held<number>();
  hold.read(0.64);
  hold.keep({ value: 0.73, from: 0.64 });
  assert.equal(hold.until(), HOLD_MOST);
  time.now = 300;
  assert.equal(hold.read(0.64), 0.73);
  hold.keep({ value: 0.82, from: 0.73 });
  assert.equal(hold.until(), HOLD_MOST, 'the second commit in the same silence keeps the first one’s time');
  time.now = HOLD_MOST - 1;
  assert.equal(hold.read(0.64), 0.82, 'the latest value');
  time.now = HOLD_MOST;
  assert.equal(hold.read(0.64), 0.64, 'at the bound');
  assert.equal(hold.until(), null);
});

test('a commit after the application answered the one before holds afresh, from the value it now gives', () => {
  const { hold, time } = held<number>();
  hold.read(0.64);
  hold.keep({ value: 0.73, from: 0.64 });
  time.now = 300;
  assert.equal(hold.read(0.73), 0.73, 'caught up');
  hold.keep({ value: 0.82, from: 0.73 });
  assert.equal(hold.until(), 300 + HOLD_MOST);
  assert.equal(hold.read(0.73), 0.82);
});

test('by content: a copy of what was given keeps the hold; a copy of the commit ends it', () => {
  const { hold } = held<{ x: number; y: number }>();
  hold.read({ x: 0.5, y: 0.5 });
  hold.keep({ value: { x: 0.6, y: 0.5 }, from: { x: 0.5, y: 0.5 } });
  assert.equal(hold.read({ x: 0.5, y: 0.5 }).x, 0.6);
  assert.equal(hold.read({ x: 0.6, y: 0.5 }).x, 0.6);
  assert.equal(hold.until(), null);
});

test('clear ends the hold at once', () => {
  const { hold } = held<number>();
  hold.read(0.64);
  hold.keep({ value: 0.73, from: 0.64 });
  hold.clear();
  assert.equal(hold.read(0.64), 0.64);
  assert.deepEqual(hold.behind(), []);
});

// ------------------------------------------------------------------------------------------------- the hook

function mountHolder(given: { value: number }) {
  const seen: { hold: CommitHold<number> | null; draws: number[]; set: (v: number) => void; poke: () => void } = { hold: null, draws: [], set: () => {}, poke: () => {} };
  function Holder() {
    const [value, setValue] = useState(given.value);
    const [, setPoke] = useState(0);
    seen.set = setValue;
    seen.poke = () => setPoke((n) => n + 1);
    const hold = useCommitHold<number>(() => dom);
    seen.hold = hold;
    const drawn = hold.read(value);
    seen.draws.push(drawn);
    return h('span', { className: 'drawn' }, String(drawn));
  }
  const m = mount(h(HoldCommits, null, h(Holder)));
  return { m, seen, text: () => m.host.querySelector('.drawn')!.textContent };
}

test('the hook: an application that never applies the commit sees it drawn until the bound, then what it gives, drawn once again', async () => {
  const { seen, text } = mountHolder({ value: 0.64 });
  await act(async () => {
    seen.hold!.keep({ value: 0.73, from: 0.64 });
    seen.poke();
  });
  assert.equal(text(), '0.73', 'the commit drawn, its application not come');
  seen.draws.length = 0;
  // A frame is 16 ms of the test's clock: the bound is HOLD_MOST from the commit.
  for (let i = 0; i < Math.ceil(HOLD_MOST / 16) - 1; i += 1) await frame();
  assert.equal(seen.draws.length, 0, 'nothing drawn while it holds');
  await frame();
  await frame();
  assert.equal(text(), '0.64', 'drawn again at the bound, with what is given');
  assert.equal(seen.hold!.until(), null);
});

test('the hook: drawn as the commit while the application is late, then as it applies it', async () => {
  const { seen, text } = mountHolder({ value: 0.64 });
  await act(async () => {
    seen.hold!.keep({ value: 0.73, from: 0.64 });
    seen.poke();
  });
  assert.equal(text(), '0.73');
  await frame();
  await act(async () => seen.set(0.73));
  assert.equal(text(), '0.73');
  assert.equal(seen.hold!.until(), null);
});

test('the hook: unmounted while it holds, no frame is left asking', async () => {
  const { m, seen } = mountHolder({ value: 0.64 });
  const asked: number[] = [];
  const raf = dom.requestAnimationFrame;
  const caf = dom.cancelAnimationFrame;
  const live = new Set<number>();
  dom.requestAnimationFrame = (fn: FrameRequestCallback) => {
    const id = raf(fn);
    asked.push(id);
    live.add(id);
    return id;
  };
  dom.cancelAnimationFrame = (id: number) => {
    live.delete(id);
    caf(id);
  };
  try {
    await act(async () => seen.hold!.keep({ value: 0.73, from: 0.64 }));
    assert.equal(asked.length, 1);
    m.unmount();
    assert.equal(live.size, 0);
  } finally {
    dom.requestAnimationFrame = raf;
    dom.cancelAnimationFrame = caf;
  }
});

test('the hook: at the bound the hold is over even for a part that reads it only when a gesture begins', async () => {
  const seen: { hold: CommitHold<number> | null; renders: number } = { hold: null, renders: 0 };
  function Quiet() {
    const hold = useCommitHold<number>(() => dom);
    // Read once, as it was first drawn; never again.
    if (!seen.hold) hold.read(0.64);
    seen.hold = hold;
    seen.renders += 1;
    return null;
  }
  mount(h(HoldCommits, null, h(Quiet)));
  await act(async () => seen.hold!.keep({ value: 0.73, from: 0.64 }));
  for (let i = 0; i < Math.ceil(HOLD_MOST / 16) + 1; i += 1) await frame();
  assert.equal(seen.hold!.until(), null);
  assert.equal(seen.renders, 2, 'drawn once again at the bound');
});

test('the hook: onCommit answering false draws the part again at once, with what it is given', async () => {
  const { seen, text } = mountHolder({ value: 0.64 });
  await act(async () => {
    seen.hold!.keep({ value: 0.73, from: 0.64 });
    seen.poke();
  });
  assert.equal(text(), '0.73');
  await act(async () => seen.hold!.answer(false));
  assert.equal(text(), '0.64');
  assert.equal(seen.hold!.until(), null);
});

test('outside <HoldCommits> the hook is inert: nothing is held, whatever is kept', async () => {
  let hold: CommitHold<number> | null = null;
  function Bare() {
    hold = useCommitHold<number>(() => dom);
    return null;
  }
  mount(h(Bare));
  hold!.read(0.64);
  hold!.keep({ value: 0.73, from: 0.64 });
  assert.equal(hold!.read(0.64), 0.64);
  assert.equal(hold!.until(), null);
  assert.equal(hold!.inside, false);
});

test('chain: an earlier commit of the chain landing is the store catching up: the latest stays held, and the next commit chains on', () => {
  const { hold } = held<number>();
  hold.read(0.64);
  hold.keep({ value: 0.94, from: 0.64 });
  hold.keep({ value: 0.95, from: 0.94 });
  assert.equal(hold.read(0.94), 0.95, 'the first commit lands: the second is still held');
  hold.keep({ value: 0.96, from: 0.95 });
  assert.equal(hold.read(0.94), 0.96, 'a third, from the second’s end, chained on');
  assert.deepEqual(hold.behind(), [0.64, 0.94, 0.95]);
  assert.equal(hold.read(0.95), 0.96);
  assert.equal(hold.read(0.96), 0.96, 'the latest lands: caught up');
  assert.equal(hold.until(), null);
});

test('start: a gesture begun while nothing is held is cancelled back to its own from', () => {
  const { hold } = held<number>();
  hold.read(0.64);
  const back = hold.start(0.64);
  hold.keep({ value: 0.94, from: 0.64 });
  assert.equal(back(), 0.64);
});

test('start: a gesture begun from a held commit is cancelled back to what the application gave as it began, before the bound and past it', () => {
  const { hold, time } = held<number>();
  hold.read(0.64);
  hold.keep({ value: 0.94, from: 0.64 });
  const from = hold.read(0.64);
  assert.equal(from, 0.94, 'it begins from the held commit');
  const back = hold.start(from);
  time.now = 100;
  hold.read(0.64);
  assert.equal(back(), 0.64, 'at 100 ms');
  time.now = HOLD_MOST + 50;
  assert.equal(hold.read(0.64), 0.64, 'the bound: the hold is over');
  assert.equal(back(), 0.64, 'past the bound: still what the application gave, never the held value');
});

test('start: begun from a held commit, then that commit lands while it goes on: it is cancelled back to the commit', () => {
  const { hold } = held<number>();
  hold.read(0.64);
  hold.keep({ value: 0.94, from: 0.64 });
  const back = hold.start(hold.read(0.64));
  hold.read(0.94);
  assert.equal(back(), 0.94);
});

test('start: begun from a held commit, then the application gives a value of its own while it goes on: still what it gave as it began (that value may answer the gesture’s own inputs)', () => {
  const { hold } = held<number>();
  hold.read(0.64);
  hold.keep({ value: 0.94, from: 0.64 });
  const back = hold.start(hold.read(0.64));
  hold.read(0.9);
  hold.read(0.5);
  assert.equal(back(), 0.64);
});

test('start: begun from a held commit, then onCommit answered false: cancelled back to what the application gave', () => {
  const { hold } = held<number>();
  hold.read(0.64);
  hold.keep({ value: 0.94, from: 0.64 });
  const back = hold.start(hold.read(0.64));
  hold.answer(false);
  assert.equal(back(), 0.64);
});

test('start: begun from a held commit that lands only past the bound: cancelled back to the commit once it has landed', () => {
  const { hold, time } = held<number>();
  hold.read(0.64);
  hold.keep({ value: 0.94, from: 0.64 });
  const back = hold.start(hold.read(0.64));
  time.now = HOLD_MOST + 200;
  hold.read(0.64);
  assert.equal(back(), 0.64, 'not landed yet');
  hold.read(0.94);
  assert.equal(back(), 0.94, 'landed, late');
});

test('start: begun from a held commit that lands, and then the application gives another value (an echo of the gesture’s inputs): cancelled back to the commit it took', () => {
  const { hold } = held<number>();
  hold.read(0.64);
  hold.keep({ value: 0.94, from: 0.64 });
  const back = hold.start(hold.read(0.64));
  hold.read(0.94);
  hold.read(0.8);
  assert.equal(back(), 0.94);
});
