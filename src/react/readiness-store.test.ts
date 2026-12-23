// The store of what a piece still waits for, on a clock of the test's own: what is never shown and what stays, what a
// share weighs, what never goes back, what a reader of it is told and how often, and what is written on the page.
import { dom, frame } from './dom.test-helper.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cameOf, createReadiness, type Need } from './readiness-store.ts';
import { early, heard, late, moment, need, pass, useLoadClock } from './readiness.test-helper.ts';

useLoadClock();
const near = (a: number | null, b: number, by = 1e-9): void => assert.ok(a !== null && Math.abs(a - b) <= by, `${a} is not ${b}`);

test('a store with nothing in it has nothing to show, and says so with the same object each time', () => {
  const store = createReadiness();
  const { needs, ...rest } = store.get();
  assert.deepEqual([needs.length, rest], [0, { total: 0, ready: 0, failed: 0, share: 1, soonReady: true, left: null, shown: false, done: true, offline: false }]);
  assert.ok(store.get() === store.get());
  store.set(need('a'));
  assert.ok(store.get() === store.get(), 'and while nothing changes in a load');
  assert.equal(store.get().done, false);
  // All of it taken out again while it is shown: nothing is needed, as before.
  pass(500);
  assert.equal(store.get().shown, true);
  store.remove('a');
  pass(800);
  const { needs: left, ...now } = store.get();
  assert.deepEqual([left.length, now], [0, rest]);
});

test('a load that ends within 400 ms is never shown; a longer one is shown at 400, for at least 600, and goes one telling after its last thing', () => {
  const quick = createReadiness();
  const told = heard(quick);
  quick.set(need('a'));
  pass(300);
  quick.set({ id: 'a', state: 'ready' });
  pass(2000);
  assert.ok(told.length > 0 && told.every((t) => !t.now.shown));
  assert.equal(told.at(-1)!.now.done, true);

  // Over at 500: what was shown at 400 stays until 1,000.
  const short = createReadiness();
  const heardShort = heard(short);
  short.set(need('a'));
  pass(500);
  short.set({ id: 'a', state: 'ready' });
  pass(2000);
  const shown = heardShort.find((t) => t.now.shown)!;
  const gone = heardShort.find((t) => t.at > shown.at && !t.now.shown)!;
  assert.ok(shown.at >= 400 && shown.at <= 401, String(shown.at));
  assert.ok(gone.at - shown.at >= 600 && gone.at - shown.at <= 601, String(gone.at - shown.at));
  assert.deepEqual([shown.now.done, gone.now.done], [false, true]);
  const kept = heardShort.filter((t) => t.at > 500 && t.at < gone.at);
  assert.ok(kept.length === 1 && kept[0]!.now.shown && !kept[0]!.now.done && kept[0]!.now.share === 1, 'here, and still shown');

  // Long shown already, it goes one telling after the last is here. Nobody is told meanwhile that all are, not in the
  // very moment that the last one comes.
  const long = createReadiness();
  const heardLong = heard(long);
  long.set(need('a'));
  pass(3000);
  long.set({ id: 'a', state: 'ready' });
  early(1);
  pass(200);
  assert.deepEqual([heardLong.at(-1)!.now.shown, heardLong.at(-1)!.now.done], [false, true]);
  assert.ok(heardLong.at(-1)!.at >= 3170 && heardLong.at(-1)!.at <= 3171, String(heardLong.at(-1)!.at));
  assert.ok(heardLong.every((t) => !t.now.shown || t.now.ready < t.now.total));
  assert.equal(long.get().ready, 1);

  // The two times are the store's to be given.
  const own = createReadiness({ showAfter: 50, hold: 100 });
  const heardOwn = heard(own);
  own.set(need('a'));
  pass(180);
  own.set({ id: 'a', state: 'ready' });
  pass(500);
  const first = heardOwn.find((t) => t.now.shown)!;
  assert.ok(first.at >= 50 && first.at < 180, String(first.at));
  const last = heardOwn.find((t) => t.at > first.at && !t.now.shown)!;
  assert.ok(last.at - first.at >= 100 && last.at - first.at < 600, String(last.at - first.at));
});

test('with nobody to tell it runs no timer; what is read is of the moment it is read at, and what nobody was shown does not stay', (t) => {
  const timer = t.mock.method(globalThis, 'setTimeout');
  const store = createReadiness();
  store.set(need('a'));
  assert.equal(store.get().shown, false);
  late(399);
  assert.equal(store.get().shown, false);
  late(1);
  assert.equal(store.get().shown, true);
  store.set({ id: 'a', state: 'ready' });
  late(599);
  assert.deepEqual([store.get().shown, store.get().done], [true, false]);
  late(1);
  assert.deepEqual([store.get().shown, store.get().done], [false, true]);
  store.set({ id: 'a', state: 'loading' });
  late(500);
  store.set({ id: 'a', state: 'ready' });
  assert.deepEqual([store.get().shown, store.get().done], [false, true]);
  assert.equal(timer.mock.callCount(), 0);
  // However long what is shown is held.
  const held = createReadiness({ hold: 1e9 });
  held.set(need('a'));
  held.set({ id: 'a', state: 'ready' });
  assert.equal(held.get().done, true);
  // Read again with nothing changed it is the same object, seconds later too: who reads it is not drawn again.
  const still = createReadiness();
  still.set(need('a', { state: 'waiting' }));
  late(500);
  const was = still.get();
  late(3000);
  assert.ok(still.get() === was);
});

test('a telling that has to wait its turn keeps what it shows for as long as any', () => {
  const store = createReadiness();
  const told = heard(store);
  store.set(need('a'));
  pass(390);
  store.set({ id: 'a', got: 1 });
  pass(110);
  assert.ok(told.every((t) => !t.now.shown), 'told at 390, it has nothing to say before 560');
  pass(100);
  store.set({ id: 'a', state: 'ready' });
  pass(2000);
  const shown = told.find((t) => t.now.shown)!;
  assert.ok(shown.at >= 560 && shown.at <= 562, String(shown.at));
  assert.ok(told.at(-1)!.at - shown.at >= 600 && !told.at(-1)!.now.shown);
});

test('a share weighs bytes: 9 MB half here and 1 MB here is 0.55; with none known each thing is one, and one unknown weighs what the others do', () => {
  const store = createReadiness();
  store.set(need('big', { bytes: 9e6, got: 4.5e6 }));
  store.set(need('small', { bytes: 1e6, state: 'ready' }));
  near(store.get().share, 0.55);
  const counted = createReadiness();
  for (const [i, state] of (['ready', 'loading', 'waiting', 'preparing'] as const).entries()) counted.set(need(`n${i}`, { state }));
  near(counted.get().share, 0.25);
  const both = createReadiness();
  both.set(need('a', { bytes: 3e6, got: 3e6, state: 'preparing' }));
  both.set(need('b', { bytes: 1e6 }));
  both.set(need('c', { state: 'ready', kind: 'font' }));
  near(both.get().share, (3e6 + 2e6) / 6e6, 1e-9);
  // Sizes that say nothing, and more than was promised (a compressed file, counted as it is opened).
  for (const odd of [0, -4, NaN, Infinity]) assert.deepEqual([cameOf(need('x', { bytes: odd, got: 10 })), cameOf(need('x', { bytes: 100, got: odd }))], [0, 0], String(odd));
  assert.equal(cameOf(need('x', { bytes: 100, got: 250 })), 1);
  assert.equal(cameOf(need('x', { state: 'waiting', bytes: 100, got: 25 })), 0.25, 'begun, and waiting for its turn again');
});

test('what is counted and what is filled never go back while a load lasts, whatever is added or asked for again, until something is taken out', () => {
  const store = createReadiness();
  const see = (): number[] => {
    const { ready, total, share } = store.get();
    return [ready, total, Math.round(share * 1000) / 1000];
  };
  for (let i = 0; i < 4; i += 1) store.set(need(`n${i}`, { state: i < 2 ? 'ready' : 'loading' }));
  assert.deepEqual(see(), [2, 4, 0.5]);
  for (let i = 4; i < 10; i += 1) store.set(need(`n${i}`));
  assert.deepEqual(see(), [2, 10, 0.5]);
  store.set({ id: 'n0', state: 'loading' });
  assert.deepEqual(see(), [2, 10, 0.5], 'one asked for again is counted still');
  store.remove('n1');
  assert.deepEqual(see(), [1, 9, 0], 'and what is filled is what has come of the rest, no longer held where it stood');
  for (let i = 2; i < 10; i += 1) store.set({ id: `n${i}`, state: 'ready' });
  assert.deepEqual(see(), [8, 9, 0.889]);
  store.remove('n0');
  assert.deepEqual(see(), [8, 8, 1]);
  store.set(need('n0', { state: 'ready' }));
  assert.deepEqual(see(), [9, 9, 1]);
  // The next load is counted anew: one of nine asked for again.
  pass(200);
  assert.equal(store.get().done, true);
  store.set({ id: 'n3', state: 'waiting' });
  assert.deepEqual(see(), [8, 9, 0.889]);
  // One that could not load is not here, though it was: asked for again, it is as if for the first time.
  store.set({ id: 'n4', state: 'loading' });
  assert.equal(store.get().ready, 8);
  store.set({ id: 'n4', state: 'failed' });
  assert.equal(store.get().ready, 7);
  store.set({ id: 'n4', state: 'loading' });
  assert.equal(store.get().ready, 7);
  store.set({ id: 'n4', state: 'ready' });
  // Of what is left one is on its way still.
  for (let i = 0; i < 10; i += 1) if (i !== 2 && i !== 3) store.remove(`n${i}`);
  assert.deepEqual(see(), [1, 2, 0.5]);
});

test('what was here and is taken out is counted no longer, and all of them are never here while one is on its way', () => {
  const store = createReadiness();
  for (let i = 0; i < 43; i += 1) store.set(need(`n${i}`, { state: 'waiting' }));
  pass(500);
  for (let i = 0; i < 30; i += 1) store.set({ id: `n${i}`, state: 'ready' });
  assert.deepEqual([store.get().ready, store.get().total], [30, 43]);
  // The scenes that use twenty of them are deleted.
  for (let i = 0; i < 20; i += 1) store.remove(`n${i}`);
  const { ready, total, share } = store.get();
  assert.deepEqual([ready, total], [10, 23]);
  near(share, 10 / 23);
  // One that was here is asked for again, and the others come: it is counted, but not as the last.
  store.set({ id: 'n20', state: 'loading' });
  assert.equal(store.get().ready, 10);
  for (let i = 30; i < 43; i += 1) store.set({ id: `n${i}`, state: 'ready' });
  assert.deepEqual([store.get().ready, store.get().total], [22, 23]);
  store.set({ id: 'n20', state: 'ready' });
  assert.deepEqual([store.get().ready, store.get().total], [23, 23]);
});

test('what is asked for while a load of which all is here is still shown goes on with it: shown on, and counted and filled anew', () => {
  const store = createReadiness();
  const told = heard(store);
  store.set(need('f1', { kind: 'font' }));
  store.set(need('f2', { kind: 'font' }));
  pass(700);
  store.set({ id: 'f1', state: 'ready' });
  store.set({ id: 'f2', state: 'ready' });
  // The fonts here, what they are used in is known: ten pictures.
  pass(60);
  for (let i = 0; i < 10; i += 1) store.set(need(`p${i}`));
  const { ready, total, share, shown } = store.get();
  assert.deepEqual([ready, total, shown], [2, 12, true]);
  near(share, 2 / 12);
  pass(3000);
  store.set({ id: 'p0', state: 'ready' });
  near(store.get().share, 3 / 12);
  for (let i = 1; i < 10; i += 1) store.set({ id: `p${i}`, state: 'ready' });
  pass(200);
  assert.deepEqual(told.map((t) => t.now.shown).filter((is, i, all) => is !== all[i - 1]), [false, true, false], 'it comes once and goes once');
  // Some of the same again, once it could be read that all are here: they were, and are not.
  const again = createReadiness();
  for (const id of ['a', 'b', 'c']) again.set(need(id));
  pass(400);
  assert.equal(again.get().shown, true);
  for (const id of ['a', 'b', 'c']) again.set({ id, state: 'ready' });
  assert.deepEqual([again.get().ready, again.get().share, again.get().shown], [3, 1, true]);
  for (const id of ['a', 'b']) again.set({ id, state: 'loading' });
  assert.deepEqual([again.get().ready, again.get().shown], [1, true]);
  near(again.get().share, 1 / 3);
});

test('one thing asked for after another, as the last is here or soon after it, is one load: shown all along, however soon each comes', () => {
  for (const [each, gap] of [[1200, 0], [300, 0], [1200, 5], [300, 5], [1200, 12], [300, 12], [1200, 160], [300, 160]] as const) {
    const store = createReadiness();
    const from = moment();
    const told = heard(store);
    for (let i = 0; i < 10; i += 1) {
      store.set(need(`n${i}`));
      pass(each);
      store.set({ id: `n${i}`, state: 'ready' });
      if (gap) pass(gap);
    }
    pass(1000);
    const turns = told.filter((t, i) => t.now.shown !== told[i - 1]?.now.shown);
    assert.deepEqual(turns.map((t) => t.now.shown), [false, true, false], `${each} ms each, ${gap} between: it comes once and goes once`);
    // Once it has been shown for its time; before that all of them can be read to be here.
    if (each > 600) assert.ok(told.every((t) => !t.now.shown || t.now.ready < t.now.total), `${each} ms each, ${gap} between: never all of them`);
    assert.ok(turns[1]!.at - from < 700, 'once it has lasted long enough, whatever was here by then');
  }
  // With nobody left to hear that it is over, what comes long after it is another, and not shown before its time.
  const own = createReadiness();
  const off = own.subscribe(() => {});
  own.set(need('a'));
  pass(1200);
  assert.equal(own.get().shown, true);
  off();
  own.set({ id: 'a', state: 'ready' });
  pass(60_000);
  own.set(need('b'));
  pass(5);
  assert.equal(own.get().shown, false);
});

test('the ring is not full before everything is here', () => {
  const store = createReadiness();
  store.set(need('a', { bytes: 100, got: 100 }));
  store.set(need('b', { bytes: 100, state: 'preparing' }));
  assert.equal(store.get().share, 0.99);
});

test('ready to play as the last thing needed soon is here; one that could not load keeps nobody waiting', () => {
  const store = createReadiness();
  store.set(need('a', { soon: true }));
  store.set(need('b', { soon: true, state: 'waiting' }));
  store.set(need('c'));
  assert.equal(store.get().soonReady, false);
  store.set({ id: 'a', state: 'ready' });
  assert.equal(store.get().soonReady, false);
  store.set({ id: 'b', state: 'preparing' });
  assert.equal(store.get().soonReady, false);
  store.set({ id: 'b', state: 'failed', reason: 'The address did not answer.' });
  assert.equal(store.get().soonReady, true);
  store.set({ id: 'c', soon: true });
  assert.equal(store.get().soonReady, false, 'the person went on to another part');
});

test('what could not load is shown as soon as nothing else is on its way, and stays until it is asked for again or taken out', () => {
  const store = createReadiness();
  const told = heard(store);
  store.set(need('a'));
  store.set(need('b'));
  pass(100);
  store.set({ id: 'a', state: 'failed', reason: 'It is not a picture.' });
  pass(100);
  assert.ok(told.every((t) => !t.now.shown), 'the other may still come within the 400');
  store.set({ id: 'b', state: 'ready' });
  pass(200);
  assert.deepEqual([told.at(-1)!.now.shown, told.at(-1)!.now.failed, told.at(-1)!.now.done], [true, 1, true]);
  pass(60_000);
  assert.equal(store.get().shown, true);
  // Asked for again, it is shown as loading from its first moment: no blink of nothing in between.
  store.set({ id: 'a', state: 'loading' });
  assert.deepEqual([store.get().shown, store.get().failed, store.get().done], [true, 0, false]);
  assert.ok(!('reason' in store.get().needs[0]!), 'and its reason has gone');
  pass(50);
  store.set({ id: 'a', state: 'ready' });
  assert.equal(store.get().shown, true);
  pass(600);
  assert.equal(store.get().shown, false);
  // Taken out instead.
  store.set({ id: 'a', state: 'failed' });
  assert.equal(store.get().shown, true);
  store.remove('a');
  assert.deepEqual([store.get().shown, store.get().total], [false, 1]);
});

test('that the last thing could not load is told at once, and not only as the load is over: it stays', () => {
  const store = createReadiness();
  const told = heard(store);
  store.set(need('a'));
  pass(1200);
  store.set({ id: 'a', state: 'failed' });
  pass(1);
  assert.deepEqual([told.at(-1)!.now.failed, told.at(-1)!.now.done], [1, false]);
  pass(200);
  assert.deepEqual([told.at(-1)!.now.failed, told.at(-1)!.now.done, told.length], [1, true, 4]);
});

test('what could not load and is asked for again as soon as it is shown stays shown', () => {
  const store = createReadiness();
  const told = heard(store);
  store.set(need('a'));
  store.set(need('b'));
  pass(200);
  store.set({ id: 'a', state: 'failed' });
  store.set({ id: 'b', state: 'ready' });
  pass(20);
  assert.equal(store.get().shown, true);
  store.set({ id: 'a', state: 'loading' });
  assert.deepEqual([store.get().shown, store.get().done], [true, false]);
  pass(100);
  store.set({ id: 'a', state: 'ready' });
  pass(2000);
  assert.deepEqual(told.map((t) => t.now.shown).filter((is, i, all) => is !== all[i - 1]), [false, true, false]);
  assert.ok(told.at(-1)!.at - told.find((t) => t.now.shown)!.at >= 600);
});

test('a load that ends with something missing is done once it has been shown for its time, and has no seconds left meanwhile', () => {
  const store = createReadiness();
  store.set(need('a', { bytes: 100, got: 0 }));
  store.set(need('b', { bytes: 100 }));
  pass(400);
  assert.equal(store.get().shown, true);
  store.set({ id: 'a', state: 'ready' });
  store.set({ id: 'b', state: 'failed' });
  assert.deepEqual([store.get().shown, store.get().done, store.get().left], [true, false, null]);
  pass(599);
  assert.equal(store.get().done, false);
  pass(1);
  assert.deepEqual([store.get().shown, store.get().done, store.get().failed], [true, true, 1]);
});

test('a timer that comes a hair before its time tells nothing, and is waited for again', () => {
  const store = createReadiness();
  const told = heard(store);
  store.set(need('a'));
  pass(398);
  const was = told.length;
  early(3);
  assert.equal(told.length, was);
  pass(4);
  assert.deepEqual([told.length, told.at(-1)!.now.shown], [was + 1, true]);
});

test('1,289 things told of in a second tell a listener six times at most, the last of them all', (t) => {
  const timers = t.mock.method(globalThis, 'setTimeout');
  const store = createReadiness();
  const told = heard(store);
  const began = moment();
  for (let i = 0; i < 1289; i += 1) {
    store.set(need(`n${i}`, { state: 'ready' }));
    if (i % 2) pass(1);
  }
  assert.ok(moment() - began < 1000);
  assert.ok(told.length >= 3 && told.length <= 6, String(told.length));
  // One timer waits for the next telling, and not one for each thing.
  assert.ok(timers.mock.callCount() <= 2 * told.length + 2, `${timers.mock.callCount()} timers`);
  pass(200);
  assert.equal(told.at(-1)!.now.total, 1289);
  for (let i = 1; i < told.length; i += 1) assert.ok(told[i]!.at - told[i - 1]!.at >= 1000 / 6);
  // The same again is no change.
  const was = told.length;
  for (let i = 0; i < 1289; i += 1) store.set(need(`n${i}`, { state: 'ready' }));
  store.set({ id: 'nobody', state: 'failed' });
  store.remove('nobody');
  store.setOffline(false);
  pass(500);
  assert.equal(told.length, was);
});

test('one that listens anew as it is told, or stops, is told once, and keeps nobody from being told', () => {
  const store = createReadiness();
  const told = [0, 0, 0];
  let off = (): void => {};
  const again = (): void => {
    off();
    off = store.subscribe(() => {
      told[0]! += 1;
      if (told[0]! < 50) again();
    });
  };
  again();
  const once = store.subscribe(() => {
    told[1]! += 1;
    once();
  });
  store.subscribe(() => void (told[2]! += 1));
  store.set(need('a'));
  pass(1);
  assert.deepEqual(told, [1, 1, 1]);
});

test('a listener that throws is heard for itself: it keeps nobody else from being told, nor what is shown from going', (t) => {
  const store = createReadiness();
  const heardOf: string[] = [];
  t.mock.method(globalThis, 'queueMicrotask', (run: () => void) => {
    try {
      run();
    } catch (error) {
      heardOf.push(String(error));
    }
  });
  store.subscribe(() => {
    throw new Error('of the application');
  });
  const told = heard(store);
  store.set(need('a'));
  pass(1200);
  store.set({ id: 'a', state: 'ready' });
  pass(400);
  assert.deepEqual(told.map((t) => t.now.shown).filter((is, i, all) => is !== all[i - 1]), [false, true, false]);
  assert.deepEqual([...new Set(heardOf)], ['Error: of the application']);
  assert.equal(heardOf.length, told.length);
});

test('a change to a thing it does not have is let go: an event that comes after the thing was taken out brings it back not', () => {
  const store = createReadiness();
  store.set(need('a'));
  store.remove('a');
  store.set({ id: 'a', got: 400 });
  store.set({ id: 'a', state: 'ready', name: 'a.jpg' });
  assert.deepEqual([store.get().total, store.get().share, store.get().left], [0, 1, null]);
  // In the order they were first told of, whatever changes in them.
  for (const id of ['c', 'a', 'b']) store.set(need(id));
  store.set({ id: 'c', state: 'ready' });
  assert.deepEqual(store.get().needs.map((n) => n.id), ['c', 'a', 'b']);
});

test('how long a thing took is the loader’s word, else the store’s measure; what was on the device took nothing', () => {
  const store = createReadiness();
  store.set(need('a', { state: 'waiting' }));
  pass(1000);
  store.set({ id: 'a', state: 'loading' });
  pass(300);
  store.set({ id: 'a', state: 'preparing' });
  pass(100);
  store.set({ id: 'a', state: 'ready' });
  store.set(need('b'));
  pass(50);
  store.set({ id: 'b', state: 'ready', took: 7 });
  store.set(need('c'));
  store.set({ id: 'c', state: 'ready', cached: true });
  store.set(need('d', { state: 'waiting' }));
  store.set({ id: 'd', state: 'ready' });
  const took = (): (number | undefined)[] => store.get().needs.map((n) => n.took);
  assert.deepEqual(took(), [0.4, 7, undefined, undefined]);
  // Back in the queue, its turn is timed and not its wait.
  store.set(need('e'));
  pass(100);
  store.set({ id: 'e', state: 'waiting' });
  pass(1000);
  store.set({ id: 'e', state: 'loading' });
  pass(200);
  store.set({ id: 'e', state: 'ready' });
  assert.equal(took()[4], 0.2);
  // Asked for again, it is timed again, and nothing of what had come is kept.
  store.set({ id: 'a', got: 5 });
  store.set({ id: 'a', state: 'loading' });
  assert.ok(!('took' in store.get().needs[0]!) && !('got' in store.get().needs[0]!));
  pass(200);
  store.set({ id: 'a', state: 'ready' });
  assert.equal(took()[0], 0.2);
  store.set({ id: 'c', state: 'loading' });
  assert.ok(!('cached' in store.get().needs[2]!));
  // One that waits for its turn again and goes on is not asked for anew: what had come of it is kept.
  store.set({ id: 'c', got: 30 });
  store.set({ id: 'c', state: 'waiting' });
  store.set({ id: 'c', state: 'loading' });
  assert.equal(store.get().needs[2]!.got, 30);
});

test('the seconds left are at the pace of what was fetched since the load began, and there are none without a pace, or offline', () => {
  const store = createReadiness();
  store.set(need('had', { bytes: 50, state: 'ready' }));
  store.set(need('here', { bytes: 40, state: 'ready', cached: true }));
  store.set(need('a', { bytes: 100, got: 0 }));
  assert.equal(store.get().left, null);
  pass(1000);
  store.set({ id: 'a', got: 25 });
  near(store.get().left, 3, 1e-6);
  store.set(need('late', { bytes: 100, state: 'ready', cached: true }));
  near(store.get().left, 3, 1e-6);
  store.set(need('b', { bytes: 50, state: 'failed' }));
  near(store.get().left, 3, 1e-6);
  pass(1000);
  store.set({ id: 'a', got: 50 });
  near(store.get().left, 2, 1e-6);
  store.setOffline(true);
  assert.deepEqual([store.get().left, store.get().offline], [null, true]);
  store.setOffline(false);
  store.set({ id: 'a', state: 'ready' });
  assert.equal(store.get().left, null);
  // Of things asked for one after another, which are one load, the pace is that of all that has come.
  const chain = createReadiness();
  chain.set(need('a', { bytes: 100, got: 0 }));
  pass(1000);
  chain.set({ id: 'a', state: 'ready' });
  pass(100);
  chain.set(need('b', { bytes: 100, got: 0 }));
  pass(900);
  chain.set({ id: 'b', got: 50 });
  near(chain.get().left, 50 / (150 / 2), 1e-6);
});

test('where nothing more comes the seconds left grow, and are told anew once a second; with none to say, or nobody to hear, nothing runs', (t) => {
  const store = createReadiness();
  const told = heard(store);
  store.set(need('a', { bytes: 100, got: 0 }));
  pass(1000);
  store.set({ id: 'a', got: 50 });
  pass(200);
  const said = (): number[] => told.map((t) => t.now.left).filter((left) => left !== null).map((left) => Math.round(left * 10) / 10);
  assert.deepEqual(said(), [1]);
  pass(3100);
  assert.deepEqual(said(), [1, 2, 3, 4]);
  // Read by another meanwhile it is told all the same, and no sooner than the second after that.
  pass(1500);
  store.get();
  assert.deepEqual(said(), [1, 2, 3, 4, 5]);
  const timers = t.mock.method(globalThis, 'setTimeout');
  store.setOffline(true);
  pass(5000);
  assert.deepEqual([said().length, told.at(-1)!.now.left, timers.mock.callCount()], [5, null, 1]);
  store.setOffline(false);
  store.set({ id: 'a', state: 'ready' });
  pass(200);
  timers.mock.resetCalls();
  pass(5000);
  assert.deepEqual([told.at(-1)!.now.done, timers.mock.callCount()], [true, 0]);
  // One that listens to a load long begun does not ask for it over and over.
  const old = createReadiness();
  old.set(need('a', { bytes: 100, got: 0 }));
  late(1000);
  old.set({ id: 'a', got: 50 });
  assert.ok(old.get().shown && old.get().left !== null);
  timers.mock.resetCalls();
  const off = old.subscribe(() => {});
  pass(3000);
  assert.ok(timers.mock.callCount() <= 8, `${timers.mock.callCount()} timers in three seconds`);
  off();
  timers.mock.resetCalls();
  pass(3000);
  assert.equal(timers.mock.callCount(), 0);
});

test('its shares are written on the page as it is asked, and once a frame as they change', async (t) => {
  const store = createReadiness();
  store.set(need('a', { bytes: 100, got: 25 }));
  store.set(need('b', { bytes: 100, state: 'waiting' }));
  const box = dom.document.createElement('div');
  box.innerHTML = '<i data-need="a"></i><i data-need="nobody"></i><b><i data-need="b"></i></b>';
  dom.document.body.append(box);
  const [a, nobody, b] = [...box.querySelectorAll<HTMLElement>('i')] as [HTMLElement, HTMLElement, HTMLElement];
  const shares = (): string[] => [box.style.getPropertyValue('--pu-ready-share'), a.style.getPropertyValue('--pu-ready-p'), b.style.getPropertyValue('--pu-ready-p'), nobody.style.getPropertyValue('--pu-ready-p')];
  let writes = 0;
  const put = box.style.setProperty.bind(box.style);
  box.style.setProperty = (...given: Parameters<typeof put>) => {
    writes += 1;
    put(...given);
  };
  const off = store.paint(box as unknown as HTMLElement);
  assert.deepEqual(shares(), ['0.1250', '0.250', '0.000', '']);
  const frames = t.mock.method(dom, 'requestAnimationFrame');
  for (let got = 26; got <= 75; got += 1) store.set({ id: 'a', got });
  assert.deepEqual(shares(), ['0.1250', '0.250', '0.000', ''], 'not yet');
  assert.equal(frames.mock.callCount(), 1, 'one frame for all of them');
  await frame();
  assert.deepEqual(shares(), ['0.3750', '0.750', '0.000', '']);
  assert.equal(writes, 2);
  store.set({ id: 'a', name: 'Another.jpg' });
  await frame();
  assert.equal(writes, 2, 'what has not changed is not written again');
  store.set({ id: 'b', state: 'preparing' });
  store.set({ id: 'a', state: 'ready' });
  await frame();
  assert.deepEqual(shares(), ['0.9900', '1.000', '1.000', '']);
  // Asked for a second time, as it is drawn anew, the first asking’s end ends nothing.
  const again = store.paint(box as unknown as HTMLElement);
  off();
  store.set({ id: 'b', state: 'ready' });
  await frame();
  assert.equal(shares()[0], '1.0000');
  again();
  store.set({ id: 'b', state: 'loading' });
  await frame();
  assert.equal(shares()[0], '1.0000', 'and let go of, nothing is written');
  // Let go of with a frame to come, that frame is given back.
  const last = store.paint(box as unknown as HTMLElement);
  store.set({ id: 'b', state: 'ready' });
  const back = t.mock.method(dom, 'cancelAnimationFrame');
  last();
  assert.equal(back.mock.callCount(), 1);
  await frame();
  assert.equal(shares()[0], '0.5000', 'as it was asked, and nothing after');
  box.remove();
});

test('as what is shown ends, the ring stays as it stands until it goes, and is full only then; a thing’s own bar is not kept from filling', async () => {
  const store = createReadiness();
  const told = heard(store);
  const box = dom.document.createElement('div');
  box.innerHTML = '<i data-need="b"></i>';
  const off = store.paint(box as unknown as HTMLElement);
  const share = async (): Promise<string> => {
    await frame();
    return box.style.getPropertyValue('--pu-ready-share');
  };
  const bar = (): string => box.querySelector<HTMLElement>('i')!.style.getPropertyValue('--pu-ready-p');
  store.set(need('a'));
  store.set(need('b'));
  pass(1500);
  store.set({ id: 'a', state: 'ready' });
  pass(1);
  assert.equal(await share(), '0.5000');
  store.set({ id: 'b', state: 'ready' });
  pass(100);
  assert.deepEqual([await share(), bar()], ['0.5000', '1.000']);
  assert.deepEqual([told.at(-1)!.now.ready, told.at(-1)!.now.shown], [1, true]);
  // One more is asked for meanwhile: it goes on, and was never full.
  store.set(need('c'));
  assert.equal(await share(), '0.6667');
  store.set({ id: 'c', state: 'ready' });
  pass(169);
  assert.equal(await share(), '0.6667');
  pass(2);
  assert.equal(await share(), '1.0000');
  assert.deepEqual([told.at(-1)!.now.ready, told.at(-1)!.now.shown, told.at(-1)!.now.done], [3, false, true]);
  off();
});

test('a load that nobody saw leaves nothing to wait for, once all of it is here', (t) => {
  const store = createReadiness();
  const told = heard(store);
  store.set(need('a'));
  pass(100);
  store.set({ id: 'a', state: 'ready' });
  pass(1);
  const timers = t.mock.method(globalThis, 'setTimeout');
  pass(170);
  assert.equal(told.at(-1)!.now.done, true);
  timers.mock.resetCalls();
  pass(2000);
  assert.deepEqual([timers.mock.callCount(), told.some(({ now }) => now.shown)], [0, false]);
});

test('the last listener gone, no timer is left; the next hears of what changes from then on', (t) => {
  // Every timer it sets, until it has gone off or is given back.
  const [set, clear] = [globalThis.setTimeout, globalThis.clearTimeout];
  const waits = new Set<unknown>();
  t.mock.method(globalThis, 'setTimeout', (run: () => void, ms: number) => {
    const id = set(() => (waits.delete(id), run()), ms);
    waits.add(id);
    return id;
  });
  t.mock.method(globalThis, 'clearTimeout', (id: ReturnType<typeof setTimeout> | undefined) => (waits.delete(id), clear(id)));
  const store = createReadiness();
  const first: boolean[] = [];
  const off = store.subscribe((now) => void first.push(now.shown));
  store.set(need('a'));
  assert.equal(waits.size, 2, 'one to tell of it, one for the moment it is shown');
  off();
  assert.equal(waits.size, 0);
  const clock = t.mock.method(performance, 'now');
  pass(1000);
  assert.deepEqual([first, clock.mock.callCount()], [[], 0], 'and nothing is looked at');
  clock.mock.restore();
  const second: boolean[] = [];
  store.subscribe((now) => void second.push(now.shown));
  pass(1000);
  assert.deepEqual(second, [], 'it was shown before it asked');
  assert.equal(store.get().shown, true);
  store.set({ id: 'a', state: 'ready' });
  pass(1000);
  assert.deepEqual(second, [false]);
});

test('one function that listens twice is two listeners, and one that leaves takes nobody’s news with it', () => {
  const store = createReadiness();
  let told = 0;
  const listen = (): void => void (told += 1);
  const off = store.subscribe(listen);
  store.subscribe(listen);
  store.set(need('a'));
  off();
  pass(1);
  assert.equal(told, 1, 'what was to be told as one left is told to the other');
  // One that leaves after the last telling, and is not the last: the rest go on hearing.
  const other = store.subscribe(listen);
  other();
  pass(400);
  assert.equal(told, 2);
});
