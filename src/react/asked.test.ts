// What the next press begins from: what was asked for last while the application has not answered, for 400 ms; its answer
// at once when it gives one.
import './dom.test-helper.ts';
import { cleanup, mount } from './render.test-helper.ts';
import { askedLayoutOf, askedOf, useAsked, type Asked } from './asked.ts';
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

test('an answer that is something else counts at once, and for good; a size within a pixel is what was asked for', () => {
  const size = askedOf(240, () => 0);
  size.ask(280);
  size.give(260);
  assert.equal(size.now(), 260);
  size.give(240);
  assert.equal(size.now(), 240);
  size.ask(280.4);
  size.ask(300);
  size.give(280);
  assert.equal(size.now(), 300, 'the first, rounded: the second is still to come');
  size.give(299.1);
  size.give(280);
  assert.equal(size.now(), 280);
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

test('each fold and each size of a layout waits for its own answer, whatever is made of the others', () => {
  const shut = { size: 240, folded: true };
  const open = { size: 264, folded: false };
  const a = askedLayoutOf({ layers: { size: 240, folded: false }, inspector: open }, () => 0);
  a.ask({ layers: shut, inspector: open });
  // The layers drawn again as they were, the inspector at another size, and a word of the application's own in each.
  a.give({ layers: { size: 240, folded: false, at: 1 }, inspector: { size: 300, folded: false, at: 2 } } as never);
  assert.deepEqual(a.now(), { layers: { ...shut, at: 1 }, inspector: { size: 300, folded: false, at: 2 } });
  a.give({ layers: { size: 250, folded: true }, inspector: open });
  a.give({ layers: { size: 250, folded: false }, inspector: open });
  assert.deepEqual(a.now(), { layers: { size: 250, folded: false }, inspector: open }, 'answered: what it gives next counts at once');
});

test('and no longer for being told again with another’s', () => {
  let time = 0;
  const shape = (folded: boolean) => ({ size: 240, folded });
  const a = askedLayoutOf({ layers: shape(false), inspector: shape(false) }, () => time);
  a.ask({ layers: shape(true), inspector: shape(false) });
  time = HOLD_MOST - 1;
  a.ask({ ...a.now(), inspector: shape(true) });
  time = HOLD_MOST;
  assert.deepEqual(a.now(), { layers: shape(false), inspector: shape(true) });
});

test('a panel asked to be left out is left out, until the application gives it for good', () => {
  let time = 0;
  const layers = { size: 240, folded: false };
  const a = askedLayoutOf({ layers }, () => time);
  a.ask({ timeline: { size: 200, folded: true } });
  assert.deepEqual(a.now(), { timeline: { size: 200, folded: true } });
  a.give({ layers });
  assert.deepEqual(Object.keys(a.now()), ['timeline'], 'not answered yet');
  time = HOLD_MOST;
  assert.deepEqual(a.now(), { layers });
});

test('a render that React throws away is no answer', async () => {
  let asked!: Asked<number>;
  let give!: (value: number) => void;
  const never = new Promise<void>(() => {});
  function App(): ReactNode {
    const [value, setValue] = useState(1);
    give = setValue;
    asked = useAsked(value, askedOf<number>);
    if (value === 3) use(never);
    return null;
  }
  mount(h(App));
  asked.ask(2);
  await act(async () => startTransition(() => give(3)));
  assert.equal(asked.now(), 2);
  await act(async () => give(4));
  assert.equal(asked.now(), 4);
});
