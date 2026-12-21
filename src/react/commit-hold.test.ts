// The hold of a commit the application has not applied yet: each of its rules alone, on a clock of the test's own,
// then the hook drawing the part again at the bound.
import { dom } from './dom.test-helper.ts';
import { frame, useTestClock } from './clock.test-helper.ts';
import { cleanup, mount } from './render.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useState } from 'react';
import { HOLD_MOST, commitHold, sameData, useCommitHold, type CommitHold } from './commit-hold.ts';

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

test('nothing held: the value given is read', () => {
  const { hold } = held<number>();
  assert.equal(hold.read(0.64), 0.64);
  assert.equal(hold.until(), null);
});

test('after a commit, the value given still at its from is read as the commit (not caught up yet)', () => {
  const { hold } = held<number>();
  hold.keep({ value: 0.73, from: 0.64 });
  assert.equal(hold.read(0.64), 0.73);
  assert.equal(hold.read(0.64), 0.73, 'and again: it holds');
});

test('a value given that is one of the gesture’s own inputs on its way back is read as the commit', () => {
  const { hold } = held<number>();
  for (const v of [0.66, 0.7, 0.73]) hold.input(v);
  hold.keep({ value: 0.73, from: 0.64 });
  assert.equal(hold.read(0.66), 0.73);
  assert.equal(hold.read(0.7), 0.73);
});

test('caught up: the value given is the commit’s, and the hold is over (its from read again is the from)', () => {
  const { hold } = held<number>();
  // The last input is most often the commit's value itself: caught up all the same.
  hold.input(0.73);
  hold.keep({ value: 0.73, from: 0.64 });
  assert.equal(hold.read(0.73), 0.73);
  assert.equal(hold.until(), null);
  assert.equal(hold.read(0.64), 0.64, 'an undo after it is read as it is');
});

test('a change from outside ends the hold at once, and is read', () => {
  const { hold } = held<number>();
  hold.input(0.7);
  hold.keep({ value: 0.73, from: 0.64 });
  assert.equal(hold.read(0.2), 0.2);
  assert.equal(hold.until(), null);
  assert.equal(hold.read(0.64), 0.64, 'over for good: the old start is not taken for the commit after it');
});

test('the bound: HOLD_MOST after the commit the value given is read, whatever it is (an application that refuses)', () => {
  const { hold, time } = held<number>();
  hold.keep({ value: 0.73, from: 0.64 });
  assert.equal(hold.until(), HOLD_MOST);
  time.now = HOLD_MOST - 1;
  assert.equal(hold.read(0.64), 0.73, 'before the bound');
  time.now = HOLD_MOST;
  assert.equal(hold.read(0.64), 0.64, 'at the bound');
  assert.equal(hold.until(), null);
});

test('the next commit holds in its turn, and what the first waited for is still on the way (a third gesture too)', () => {
  const { hold, time } = held<number>();
  hold.input(0.7);
  hold.keep({ value: 0.73, from: 0.64 });
  assert.equal(hold.read(0.64), 0.73);
  time.now = 300;
  hold.input(0.8);
  hold.keep({ value: 0.82, from: 0.73 });
  assert.equal(hold.read(0.64), 0.82, 'the first one’s from');
  assert.equal(hold.read(0.7), 0.82, 'the first one’s input');
  assert.equal(hold.read(0.73), 0.82, 'the first one applied');
  hold.keep({ value: 0.9, from: 0.82 });
  assert.equal(hold.read(0.8), 0.9, 'the second one’s input');
  time.now = 300 + HOLD_MOST - 1;
  assert.equal(hold.read(0.64), 0.9, 'the bound runs from the last commit');
  assert.equal(hold.read(0.9), 0.9);
  assert.equal(hold.until(), null, 'caught up with the last');
});

test('a gesture in hand is read as its last input, whatever is given; a cancel forgets its inputs, and the hold before it stays', () => {
  const { hold } = held<number>();
  hold.keep({ value: 0.73, from: 0.64 });
  hold.input(0.75);
  hold.input(0.78);
  assert.equal(hold.read(0.64), 0.78, 'the start given, late');
  assert.equal(hold.read(0.75), 0.78, 'an input of its own coming back late');
  assert.equal(hold.until() !== null, true, 'neither ends the hold before it');
  hold.forget();
  assert.equal(hold.read(0.64), 0.73, 'the hold stays after a cancel');
  assert.equal(hold.read(0.75), 0.75, 'a forgotten input is from outside');
});

test('a gesture in hand with nothing held: its last input, then (forgotten) what is given', () => {
  const { hold } = held<number>();
  hold.input(0.7);
  assert.equal(hold.read(0.64), 0.7);
  assert.equal(hold.read(0.2), 0.7, 'a value from outside during a gesture: the gesture owns what is drawn');
  hold.forget();
  assert.equal(hold.read(0.2), 0.2);
});

test('a gesture’s inputs are kept with its commit only: the next commit does not wait for them twice', () => {
  const { hold } = held<number>();
  hold.input(0.5);
  hold.forget();
  hold.keep({ value: 0.73, from: 0.64 });
  assert.equal(hold.read(0.5), 0.5, 'an input of a cancelled gesture is not waited for');
  hold.input(0.7);
  hold.keep({ value: 0.73, from: 0.64 });
  assert.equal(hold.read(0.73), 0.73, 'caught up');
  hold.keep({ value: 0.9, from: 0.73 });
  assert.equal(hold.read(0.7), 0.7, 'an input of a gesture whose commit was applied is not waited for again');
});

test('by content: a copy of the from or of an input holds, a copy of the value catches up', () => {
  const { hold } = held<{ x: number; y: number }>();
  hold.input({ x: 0.55, y: 0.5 });
  hold.keep({ value: { x: 0.6, y: 0.5 }, from: { x: 0.5, y: 0.5 } });
  const a = hold.read({ x: 0.5, y: 0.5 });
  assert.equal(a.x, 0.6);
  assert.equal(hold.read({ x: 0.55, y: 0.5 }).x, 0.6);
  assert.equal(hold.read({ x: 0.6, y: 0.5 }).x, 0.6);
  assert.equal(hold.until(), null);
});

test('trail: the commit’s value first, then all it waits for; nothing when nothing is held', () => {
  const { hold } = held<number>();
  assert.deepEqual(hold.trail(), []);
  hold.input(0.7);
  hold.keep({ value: 0.73, from: 0.64 });
  hold.input(0.8);
  hold.keep({ value: 0.82, from: 0.73 });
  assert.deepEqual(hold.trail(), [0.82, 0.64, 0.7, 0.73, 0.73, 0.8]);
  hold.read(0.82);
  assert.deepEqual(hold.trail(), []);
});

test('clear ends the hold at once; a gesture in hand goes on', () => {
  const { hold } = held<number>();
  hold.input(0.7);
  hold.keep({ value: 0.73, from: 0.64 });
  hold.input(0.8);
  hold.clear();
  assert.equal(hold.until(), null);
  assert.equal(hold.read(0.64), 0.8, 'the gesture in hand');
  hold.forget();
  assert.equal(hold.read(0.64), 0.64);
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
  const m = mount(h(Holder));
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
    seen.hold = useCommitHold<number>(() => dom);
    seen.renders += 1;
    return null;
  }
  mount(h(Quiet));
  await act(async () => seen.hold!.keep({ value: 0.73, from: 0.64 }));
  for (let i = 0; i < Math.ceil(HOLD_MOST / 16) + 1; i += 1) await frame();
  assert.equal(seen.hold!.until(), null);
  assert.equal(seen.renders, 2, 'drawn once again at the bound');
});
