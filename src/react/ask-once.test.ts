// A thing asked for once: whatever presses again, until it has gone, or the application says that it did not do it.
import { dom } from './dom.test-helper.ts';
import { afterEach, beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useState, type ReactNode } from 'react';
import { SENT_MS, useAskOnce, type AskOnce } from './ask-once.ts';
import { unheard } from './composer.test-helper.ts';
import { cleanup, mountTree } from './render.test-helper.ts';
import { SECOND_MS } from './second-press.ts';

beforeEach(() => mock.timers.enable({ apis: ['setTimeout'] }));
afterEach(() => {
  cleanup();
  mock.timers.reset();
});
const pass = (ms: number): void => act(() => mock.timers.tick(ms));

function setup(first: string[], answer: () => unknown = () => undefined) {
  const asked: string[] = [];
  let once: AskOnce;
  let set: (keys: string[]) => void = () => {};
  function Things(): ReactNode {
    const [keys, setKeys] = useState(first);
    set = setKeys;
    once = useAskOnce(keys);
    return h('i', null, keys.map((key) => `${key}:${once.of(key) ?? ''}`).join(' '));
  }
  const t = mountTree(h(Things));
  return {
    asked,
    ask: (key: string) => act(() => once.ask(key, () => (asked.push(key), answer()))),
    set: (keys: string[]) => act(() => set(keys)),
    says: (): string => t.q('i').textContent ?? '',
    unmount: t.unmount,
  };
}

test('asked once while it stands there; ten seconds after it, when the application says nothing, it can be asked again', () => {
  const t = setup(['a', 'b']);
  t.ask('a');
  t.ask('a');
  assert.deepEqual([t.asked, t.says()], [['a'], 'a:asked b:']);
  t.ask('b');
  assert.deepEqual(t.asked, ['a', 'b'], 'another is another');
  pass(SENT_MS - 1);
  t.ask('a');
  assert.equal(t.asked.length, 2);
  pass(1);
  assert.equal(t.says(), 'a: b:');
  t.ask('a');
  assert.deepEqual(t.asked, ['a', 'b', 'a']);
});

test('one that has gone is forgotten: the same thing come back is asked for anew', () => {
  const t = setup(['a']);
  t.ask('a');
  t.set([]);
  t.set(['a']);
  assert.equal(t.says(), 'a:');
  t.ask('a');
  assert.deepEqual(t.asked, ['a', 'a']);
});

test('not done: false says so at once, and a promise by false or by failing; the error stays the application’s to hear of', async () => {
  const no = setup(['a'], () => false);
  no.ask('a');
  no.ask('a');
  assert.deepEqual([no.asked.length, no.says()], [2, 'a:']);
  for (const [name, answer, heard] of [
    ['false', () => Promise.resolve(false), 0],
    ['a failure', () => Promise.reject(new Error('no line')), 1],
  ] as const) {
    const t = setup(['a'], answer);
    const errors = await unheard(() => {
      t.ask('a');
      t.ask('a');
      assert.equal(t.asked.length, 1, name);
    });
    assert.equal(errors.length, heard, name);
    assert.equal(t.says(), 'a:', name);
    t.unmount();
  }
});

test('a promise is waited for, however long; kept, the thing has a moment to go', async () => {
  let done: (value?: unknown) => void = () => {};
  const t = setup(['a'], () => new Promise((resolve) => (done = resolve)));
  t.ask('a');
  assert.equal(t.says(), 'a:waiting');
  pass(SENT_MS * 6);
  t.ask('a');
  assert.deepEqual([t.asked.length, t.says()], [1, 'a:waiting']);
  await act(async () => done());
  assert.equal(t.says(), 'a:asked');
  pass(SECOND_MS);
  assert.equal(t.says(), 'a:');
});

test('what answers after the thing has gone, or the page, changes nothing', async () => {
  let done: (value?: unknown) => void = () => {};
  const t = setup(['a'], () => new Promise((resolve) => (done = resolve)));
  t.ask('a');
  const first = done;
  t.set([]);
  t.set(['a']);
  t.ask('a');
  assert.equal(t.asked.length, 2);
  await act(async () => first(false));
  assert.equal(t.says(), 'a:waiting', 'the answer to the first is not the answer to the second');
  t.unmount();
  await act(async () => done());
});

test('an application that throws was not asked: its error is its own, and the thing can be pressed again', () => {
  let fails = true;
  const t = setup(['a'], () => {
    if (fails) throw new Error('mine');
  });
  assert.throws(() => t.ask('a'), /mine/);
  fails = false;
  t.ask('a');
  assert.deepEqual([t.asked.length, t.says()], [2, 'a:asked']);
  assert.ok(dom.document.body);
});

test('gone, the part leaves no timer running', () => {
  const [begun, ended] = [mock.method(globalThis, 'setTimeout'), mock.method(globalThis, 'clearTimeout')];
  const t = setup(['a', 'b']);
  t.ask('a');
  t.ask('b');
  t.unmount();
  const mine = begun.mock.calls.filter((call) => call.arguments[1] === SENT_MS).map((call) => call.result);
  const cleared: unknown[] = ended.mock.calls.map((call) => call.arguments[0]);
  begun.mock.restore();
  ended.mock.restore();
  assert.equal(mine.length, 2);
  assert.ok(mine.every((timer) => cleared.includes(timer)));
});
