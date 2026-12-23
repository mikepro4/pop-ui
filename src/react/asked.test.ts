// What the next press begins from: what was asked for last while the application has not answered, for 400 ms; its answer
// at once when it gives one.
import './dom.test-helper.ts';
import { cleanup, mount } from './render.test-helper.ts';
import { askedOf, useAsked, type Asked } from './asked.ts';
import { HOLD_MOST } from './commit-hold.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, startTransition, use, useState, type ReactNode } from 'react';

afterEach(cleanup);

/** A panel, open at first, that each press turns over, with a clock of its own: true is folded. */
function panel() {
  let time = 0;
  const asked = askedOf(false, () => time);
  const press = (): boolean => {
    const next = !asked.now();
    asked.ask(next);
    return next;
  };
  return { ...asked, press, pass: (ms: number) => void (time += ms) };
}

test('with nothing asked for it is what is given, each time', () => {
  const p = panel();
  assert.equal(p.now(), false);
  p.give(true);
  assert.equal(p.now(), true);
});

test('each press turns over the one before it, however late the application is and wherever its answers fall', () => {
  const p = panel();
  assert.deepEqual([p.press(), p.press(), p.press()], [true, false, true]);
  // What it gave before drawn again, the first, the first again, the second, the third.
  for (const value of [false, true, true, false, true]) {
    p.give(value);
    assert.equal(p.now(), true, `given ${value}`);
  }
  p.give(false);
  assert.equal(p.now(), false, 'all are given: a change of its own counts at once');
});

test('a press between two answers goes on from the last one asked for', () => {
  const p = panel();
  p.press();
  p.press();
  p.give(true);
  assert.equal(p.press(), true);
  p.give(false);
  assert.equal(p.now(), true);
});

test('an answer that is something else counts at once, and for good', () => {
  const a = askedOf('a', () => 0);
  a.ask('b');
  a.give('c');
  assert.equal(a.now(), 'c');
  a.give('a');
  assert.equal(a.now(), 'a');
});

test('nothing new for 400 ms from the last press is a refusal: what is drawn counts again', () => {
  const p = panel();
  p.press();
  p.pass(HOLD_MOST - 1);
  p.press();
  p.press();
  p.pass(HOLD_MOST - 1);
  assert.equal(p.now(), true);
  p.pass(1);
  assert.equal(p.now(), false);
  assert.deepEqual([p.press(), p.press()], [true, false], 'asked for anew');
  p.give(true);
  assert.equal(p.now(), false);
  p.give(false);
  p.give(true);
  assert.equal(p.now(), true, 'both are given, and nothing refused is waited for');
});

test('layouts are compared by what is in them', () => {
  const at = (folded: boolean) => ({ layers: { size: 240, folded } });
  const a = askedOf(at(false), () => 0);
  a.ask(at(true));
  a.give(at(false));
  assert.deepEqual(a.now(), at(true));
  a.give(at(true));
  a.give(at(false));
  assert.deepEqual(a.now(), at(false));
});

test('a render that React throws away is no answer', async () => {
  let asked!: Asked<string>;
  let give!: (value: string) => void;
  const never = new Promise<void>(() => {});
  function App(): ReactNode {
    const [value, setValue] = useState('a');
    give = setValue;
    asked = useAsked(value);
    if (value === 'c') use(never);
    return null;
  }
  mount(h(App));
  asked.ask('b');
  await act(async () => startTransition(() => give('c')));
  assert.equal(asked.now(), 'b');
  await act(async () => give('d'));
  assert.equal(asked.now(), 'd');
});
