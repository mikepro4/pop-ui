// The seconds of work: one timer for all of them, on each one's own second, none while the page is hidden.
import { dom } from './dom.test-helper.ts';
import { attachedListeners } from './listeners.test-helper.ts';
import { afterEach, beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { countSeconds } from './work-clock.ts';

const NOW = 1_700_000_000_000;
const off: (() => void)[] = [];
beforeEach(() => mock.timers.enable({ apis: ['setTimeout', 'Date'], now: NOW }));
afterEach(() => {
  for (const fn of off.splice(0)) fn();
  show(true);
  mock.timers.reset();
});

/** The page hidden or shown, as a browser says it. */
function show(shown: boolean): void {
  Object.defineProperty(dom.document, 'hidden', { configurable: true, value: !shown });
  dom.document.dispatchEvent(new dom.Event('visibilitychange'));
}
/** Time as it passes: the clock moves before each timer that is due, not after all of them. */
const pass = (ms: number): void => {
  for (let left = ms; left > 0; left -= 50) mock.timers.tick(Math.min(50, left));
};
function count(start: number): number[] {
  const written: number[] = [];
  off.push(countSeconds(dom.document, start, (n) => written.push(n)));
  return written;
}

test('a count is written at once, and then once a second as its own second passes', () => {
  const a = count(NOW - 38_000);
  const b = count(NOW - 400);
  assert.deepEqual([a, b], [[38], [0]]);
  pass(599);
  assert.deepEqual(b, [0]);
  pass(1);
  assert.deepEqual([a, b], [[38], [0, 1]]);
  pass(400);
  assert.deepEqual([a, b], [[38, 39], [0, 1]]);
  pass(10_000);
  assert.deepEqual(a, [38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49]);
  assert.equal(b.length, 12);
});

test('there is one timer, however many count', () => {
  let live = 0;
  const { setTimeout: set, clearTimeout: clear } = globalThis;
  const waiting = new Set<unknown>();
  globalThis.setTimeout = ((fn: () => void, ms: number) => {
    const id = set(() => {
      waiting.delete(id);
      fn();
    }, ms);
    waiting.add(id);
    live = Math.max(live, waiting.size);
    return id;
  }) as typeof setTimeout;
  globalThis.clearTimeout = ((id: never) => {
    waiting.delete(id);
    clear(id);
  }) as typeof clearTimeout;
  try {
    for (let i = 0; i < 8; i += 1) count(NOW - i * 137);
    pass(5000);
    assert.equal(live, 1);
    for (const fn of off.splice(0)) fn();
    assert.equal(waiting.size, 0, 'and none once nothing counts');
  } finally {
    globalThis.setTimeout = set;
    globalThis.clearTimeout = clear;
  }
});

test('a timer that comes a little before its second is set again, and not over and over until it has passed', () => {
  const asked: number[] = [];
  let due = (): void => undefined;
  const real = globalThis.setTimeout;
  globalThis.setTimeout = ((fn: () => void, ms: number) => ((due = fn), asked.push(ms), 0)) as unknown as typeof setTimeout;
  try {
    const a = count(NOW);
    mock.timers.tick(999);
    due();
    assert.deepEqual([a, asked], [[0], [1000, 16]]);
    mock.timers.tick(16);
    due();
    assert.deepEqual([a, asked], [[0, 1], [1000, 16, 985]]);
  } finally {
    globalThis.setTimeout = real;
  }
});

test('hidden, nothing runs; shown again, it is right at once', () => {
  const a = count(NOW);
  pass(2000);
  show(false);
  pass(60_000);
  assert.deepEqual(a, [0, 1, 2]);
  show(true);
  assert.deepEqual(a, [0, 1, 2, 62]);
  pass(1000);
  assert.equal(a.at(-1), 63);
  // Begun while the page is hidden: written, and counted from when it is seen.
  show(false);
  const b = count(NOW);
  assert.deepEqual(b, [63]);
  pass(3000);
  assert.deepEqual(b, [63]);
  show(true);
  assert.deepEqual(b, [63, 66]);
});

test('a start in the future reads 0, never a minus, until it has come', () => {
  const a = count(NOW + 2500);
  pass(2499);
  assert.deepEqual(a, [0]);
  pass(1001);
  assert.deepEqual(a, [0, 1]);
});

test('nothing is heard on the page while nothing counts', () => {
  const heard = attachedListeners();
  const stop = countSeconds(dom.document, NOW, () => undefined);
  const other = countSeconds(dom.document, NOW, () => undefined);
  assert.deepEqual(heard.byType(), { 'document visibilitychange': 1 });
  stop();
  assert.deepEqual(heard.byType(), { 'document visibilitychange': 1 });
  other();
  assert.deepEqual(heard.byType(), {});
  heard.stop();
});
