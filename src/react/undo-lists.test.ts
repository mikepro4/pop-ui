// Chips and a list's order under every kind of application, with useHistory itself: one gesture, one commit, one step,
// undone and redone exactly; a second gesture inside <HoldCommits> begins where the first ended, however late the first
// is applied; a cancelled one leaves nothing.
import { dom, key, pointer } from './dom.test-helper.ts';
import { cleanup, mountTree } from './render.test-helper.ts';
import { frame, useTestClock } from './clock.test-helper.ts';
import { afterEach, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h } from 'react';
import { CONSUMERS, PLAIN_CONSUMERS, holds, inHold, judge, judgeTwo, newProbe, settle, useConsumer, within, type Consumer, type Probe } from './consumers.test-helper.ts';
import { Chips, type ChipsProps } from './chips.ts';
import { ListItem } from './list-item.ts';

useTestClock();
beforeEach((t) => {
  within.held = /inside <HoldCommits>/.test(t.name);
});
const rect = dom.HTMLElement.prototype.getBoundingClientRect;
beforeEach(() => {
  dom.HTMLElement.prototype.getBoundingClientRect = function (this: HTMLElement) {
    const box = (top: number, height: number): DOMRect => ({ left: 0, x: 0, top, y: top, width: 300, height, right: 300, bottom: top + height, toJSON() {} }) as DOMRect;
    if (this.classList.contains('pu-listitem__row')) return box([...dom.document.querySelectorAll('.pu-listitem__row')].indexOf(this) * 28, 28);
    if (this.classList.contains('pu-listitems')) return box(0, 112);
    return rect.call(this);
  };
});
afterEach(() => {
  cleanup();
  dom.HTMLElement.prototype.getBoundingClientRect = rect;
});

const OPTIONS = ['a', 'b', 'c', 'd'].map((value) => ({ value, label: value.toUpperCase() }));
function mountOne(consumer: Consumer, start: string | null): Probe<string | null> {
  const probe = newProbe<string | null>(consumer, start);
  function Page() {
    const c = useConsumer(probe);
    return h(Chips, { label: 'Kinds', options: OPTIONS, clearable: true, ...c } as unknown as ChipsProps);
  }
  mountTree(inHold(h(Page)));
  return probe;
}
function mountMany(consumer: Consumer, start: readonly string[]): Probe<readonly string[]> {
  const probe = newProbe<readonly string[]>(consumer, start);
  function Page() {
    const { value, onCommit } = useConsumer(probe, (v) => [...v]);
    return h(Chips, { label: 'Kinds', multiple: true, options: OPTIONS, value, onCommit });
  }
  mountTree(inHold(h(Page)));
  return probe;
}
function mountList(consumer: Consumer, start: readonly string[]): Probe<readonly string[]> {
  const probe = newProbe<readonly string[]>(consumer, start);
  function Page() {
    const { value, onCommit } = useConsumer(probe, (v) => [...v]);
    return h(ListItem.List, { label: 'Lights', order: value, onMove: onCommit }, value.map((id) => h(ListItem, { key: id, id, label: id })));
  }
  mountTree(inHold(h(Page)));
  return probe;
}

const chip = (word: string) => [...dom.document.querySelectorAll<HTMLElement>('.pu-chips__chip')].find((c) => c.textContent === word)!;
const row = (id: string) => dom.document.querySelector<HTMLElement>(`.pu-listitem[data-id="${id}"] > .pu-listitem__row`)!;
const click = (el: Element) => act(async () => void el.dispatchEvent(new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })));
const press = async (el: Element, name: string, altKey = false) => {
  await act(async () => key(el, 'keydown', name, { altKey }));
  await act(async () => key(dom.document.activeElement ?? el, 'keyup', name));
};
const held = async (steps: number) => {
  await act(async () => chip('A').focus());
  for (let i = 0; i < steps; i += 1) await act(async () => key(dom.document.activeElement!, 'keydown', 'ArrowRight', { repeat: i > 0 }));
};
const drag = async (id: string, y: number[], end: 'up' | 'esc' = 'up') => {
  const at = row(id).getBoundingClientRect().top + 14;
  await act(async () => pointer(row(id).querySelector('.pu-listitem__grip')!, 'pointerdown', 10, { y: at }));
  for (const to of y) {
    await act(async () => pointer(dom, 'pointermove', 10, { y: to }));
    await frame();
  }
  if (end === 'esc') await act(async () => key(dom.document.body, 'keydown', 'Escape'));
  await act(async () => pointer(dom, 'pointerup', 10, { y: y.at(-1)! }));
};

for (const where of ['outside', 'inside <HoldCommits>'] as const) {
  const run = async <T>(kinds: readonly Consumer[], mount: (c: Consumer) => Probe<T>, gesture: () => Promise<void>, what: string, end: T): Promise<void> => {
    for (const consumer of kinds) {
      const probe = mount(consumer);
      await gesture();
      await settle(probe);
      holds(await judge(probe, { reference: end }), `${what} under ${consumer}`);
      cleanup();
    }
  };
  test(`a press, a cleared choice and a held arrow are each one commit and one step of undo, ${where}`, async () => {
    await run(PLAIN_CONSUMERS, (c) => mountOne(c, 'a'), () => click(chip('C')), 'a press', 'c');
    await run(PLAIN_CONSUMERS, (c) => mountOne(c, 'a'), () => click(chip('A')), 'a clear', null);
    await run(PLAIN_CONSUMERS, (c) => mountOne(c, 'a'), async () => {
      await held(3);
      await act(async () => key(dom.document.activeElement!, 'keyup', 'ArrowRight'));
    }, 'a held arrow', 'd');
  });
  test(`several: a press adds or takes out in one step of undo, ${where}`, async () => {
    await run(CONSUMERS, (c) => mountMany(c, ['b', 'a']), () => click(chip('C')), 'added', ['b', 'a', 'c']);
    await run(CONSUMERS, (c) => mountMany(c, ['b', 'a']), () => click(chip('B')), 'taken out', ['a']);
  });
  test(`a drag and ⌥ ↓ are each one step of undo, of the whole order, ${where}`, async () => {
    await run(CONSUMERS, (c) => mountList(c, ['a', 'b', 'c', 'd']), () => drag('a', [40, 60, 78]), 'a drag', ['b', 'c', 'a', 'd']);
    await run(CONSUMERS, (c) => mountList(c, ['a', 'b', 'c', 'd']), () => press(row('b'), 'ArrowDown', true), '⌥ ↓', ['a', 'c', 'b', 'd']);
  });
  test(`Esc leaves nothing: a held arrow and a drag, ${where}`, async () => {
    for (const consumer of PLAIN_CONSUMERS) {
      const one = mountOne(consumer, 'a');
      await held(3);
      await act(async () => key(dom.document.activeElement!, 'keydown', 'Escape'));
      await settle(one);
      holds(await judge(one, { cancelled: true }), `a held arrow escaped under ${consumer}`);
      assert.equal(one.cancels.length, 1);
      cleanup();
      const list = mountList(consumer, ['a', 'b', 'c', 'd']);
      await drag('a', [40, 78], 'esc');
      holds(await judge(list, { cancelled: true }), `a drag escaped under ${consumer}`);
      cleanup();
    }
  });
}

for (const consumer of ['L', 'CL'] as const) {
  test(`a second gesture before the first is applied begins where the first ended, inside <HoldCommits>, under ${consumer}`, async () => {
    const one = mountOne(consumer, 'a');
    await click(chip('C'));
    await click(chip('B'));
    holds(await judgeTwo(one), `two presses, one choice, under ${consumer}`);
    cleanup();
    const many = mountMany(consumer, []);
    await click(chip('A'));
    await click(chip('B'));
    assert.deepEqual(many.commits[1]!.value, ['a', 'b'], 'the second does not lose the first');
    holds(await judgeTwo(many), `two presses, several, under ${consumer}`);
    cleanup();
    const list = mountList(consumer, ['a', 'b', 'c', 'd']);
    await press(row('a'), 'ArrowDown', true);
    await press(row('a'), 'ArrowDown', true);
    assert.deepEqual(list.commits[1]!.value, ['b', 'c', 'a', 'd']);
    holds(await judgeTwo(list), `⌥ ↓ twice under ${consumer}`);
  });
}

test('an application that answers false is drawn as it stands, inside <HoldCommits>: the next move begins from what it gives', async () => {
  const list = mountList('R0', ['a', 'b', 'c', 'd']);
  await press(row('a'), 'ArrowDown', true);
  await press(row('a'), 'ArrowDown', true);
  assert.deepEqual(list.commits.map((c) => [c.from.join(''), c.value.join('')]), [['abcd', 'bacd'], ['abcd', 'bacd']]);
});
