// The film's lengths and its order under every kind of application, with useHistory itself: one gesture, one commit, one
// step, undone and redone exactly; a second gesture inside <HoldCommits> begins where the first ended, however late the
// first is applied; a cancelled one leaves nothing.
import { dom, key, pointer } from './dom.test-helper.ts';
import { cleanup, mountTree } from './render.test-helper.ts';
import { frame, FRAME_MS, useTestClock } from './clock.test-helper.ts';
import { afterEach, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h } from 'react';
import { CONSUMERS, holds, inHold, judge, judgeTwo, newProbe, settle, typeInto, useConsumer, within, type Consumer, type Probe } from './consumers.test-helper.ts';
import { ScenesView } from './scenes-view.ts';
import type { SceneLength } from './scene-places.ts';

useTestClock();
beforeEach((t) => {
  within.held = /inside <HoldCommits>/.test(t.name);
});
afterEach(cleanup);

type Film = readonly { id: string; name: string; seconds: number }[];
const START: Film = [['a', 4], ['b', 6], ['c', 8], ['d', 2]].map(([id, seconds]) => ({ id: id as string, name: `Scene ${id}`, seconds: seconds as number }));
const lasting = (film: Film, { scene, seconds }: SceneLength): Film => film.map((s) => (s.id === scene ? { ...s, seconds } : s));
const put = (film: Film, ids: readonly string[]): Film => ids.map((id) => film.find((s) => s.id === id)!);

/** An application that keeps the film whole, and takes each word of the view as a change of it. */
function mountFilm(consumer: Consumer, chosen: readonly string[] = []): Probe<Film> {
  const probe = newProbe<Film>(consumer, START);
  function Page() {
    const { value, onInput, onCommit, onCancel } = useConsumer(probe, (film) => film.map((s) => ({ ...s })));
    /** What a commit says of one scene, or of the order, as the whole film: before it and after it. */
    const whole = probe.commits.at(-1)?.value ?? value;
    const known = probe.consumer === 'L' || probe.consumer === 'CL' ? whole : value;
    return h(ScenesView, {
      scenes: value,
      open: 'b',
      onOpen: () => {},
      defaultSelected: chosen,
      onLengthInput: (length) => onInput(lasting(known, length)),
      onLengthCommit: (c) => onCommit({ ...c, value: lasting(known, c.value), from: lasting(known, c.from) }) as void,
      onLengthCancel: (from) => onCancel(lasting(known, from)),
      onOrderCommit: (c) => onCommit({ ...c, value: put(known, c.value), from: put(known, c.from) }) as void,
      onOrderCancel: () => onCancel(known),
    });
  }
  mountTree(inHold(h(Page)));
  return probe;
}

const find = <E extends HTMLElement>(selector: string): E => dom.document.querySelector(selector) as unknown as E;
const tile = (id: string): HTMLElement => find(`[data-pu-scene="${id}"]`);
const strip = (): HTMLElement => find('.pu-scenes__strip');
const from = (id: string): number => parseFloat(tile(id).style.left) - 1;
const to = (id: string): number => from(id) + parseFloat(tile(id).style.width) + 2;
/** The scenes as the strip draws them. */
const drawn = (): string => [...dom.document.querySelectorAll<HTMLElement>('[role="option"]')].map((el) => el.getAttribute('data-pu-scene')).join('');
const drag = async (on: Element, xs: readonly number[], end: 'up' | 'esc' = 'up'): Promise<void> => {
  await act(async () => pointer(on, 'pointerdown', xs[0]!));
  for (const x of xs.slice(1)) {
    await act(async () => pointer(dom, 'pointermove', x));
    await frame();
  }
  if (end === 'esc') await act(async () => key(strip(), 'keydown', 'Escape'));
  await act(async () => pointer(dom, 'pointerup', xs.at(-1)!));
};
const longer = (end: 'up' | 'esc' = 'up'): Promise<void> => drag(tile('b').querySelector('[data-pu-grip="end"]')!, [to('b') - 2, to('b') + 20, to('b') + 40], end);
const carry = (end: 'up' | 'esc' = 'up'): Promise<void> => drag(tile('a'), [from('a') + 20, from('a') + 200, from('a') + 420], end);
const along = async (): Promise<void> => {
  await act(async () => strip().focus());
  await act(async () => key(strip(), 'keydown', 'ArrowRight', { altKey: true }));
};
/** A length asked for in the scene's menu, typed and entered. */
const typed = (text: string) => async (): Promise<void> => {
  await act(async () => strip().focus());
  await act(async () => key(strip(), 'keydown', 'F10', { shiftKey: true }));
  const line = [...dom.document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((el) => /Change length/.test(el.textContent ?? ''))!;
  await act(async () => line.click());
  const field = find<HTMLInputElement>('[role="dialog"] input');
  await typeInto(field, text);
  await act(async () => key(field, 'keydown', 'Enter'));
  await act(async () => key(field, 'keyup', 'Enter'));
};
/** ↑ held in that field, let go. */
const stepped = async (): Promise<void> => {
  await act(async () => strip().focus());
  await act(async () => key(strip(), 'keydown', 'F10', { shiftKey: true }));
  const line = [...dom.document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((el) => /Change length/.test(el.textContent ?? ''))!;
  await act(async () => line.click());
  const field = find<HTMLInputElement>('[role="dialog"] input');
  for (let n = 0; n < 3; n += 1) await act(async () => key(field, 'keydown', 'ArrowUp', { repeat: n > 0 }));
  await act(async () => key(field, 'keydown', 'Enter'));
  await act(async () => key(field, 'keyup', 'Enter'));
};

const b = (seconds: number): Film => lasting(START, { scene: 'b', seconds });
// 20 s in 736 px are 36.8 a second: 42 px are 1.14 s, and 34 frames of thirty.
const DRAGGED = b(214 / 30);

for (const where of ['outside', 'inside <HoldCommits>'] as const) {
  const run = async (gesture: () => Promise<void>, what: string, end: Film, chosen?: readonly string[]): Promise<void> => {
    for (const consumer of CONSUMERS) {
      const probe = mountFilm(consumer, chosen);
      await gesture();
      await settle(probe);
      holds(await judge(probe, { reference: end }), `${what} under ${consumer}`);
      // An application that never applies it is waited for no longer than a hold lasts.
      if (consumer === 'N' && within.held) for (let ms = 0; ms < 420; ms += FRAME_MS) await frame();
      assert.equal(drawn(), probe.value().map((s) => s.id).join(''), `${what} under ${consumer}: drawn as it stands`);
      cleanup();
    }
  };
  test(`a scene’s end dragged is one commit and one step of undo, ${where}`, () => run(longer, 'an end', DRAGGED));
  test(`a length typed, or stepped to by the arrows, is one step of undo, ${where}`, async () => {
    await run(typed('9.5'), 'typed', b(9.5));
    await run(stepped, 'stepped', b(6.1));
  });
  test(`a scene carried, alone and with the others chosen, and ⌥ → are each one step of undo, of the whole order, ${where}`, async () => {
    await run(() => carry(), 'carried', put(START, ['b', 'c', 'a', 'd']));
    await run(() => carry(), 'two carried', put(START, ['c', 'd', 'a', 'b']), ['a', 'b']);
    await run(along, '⌥ →', put(START, ['a', 'c', 'b', 'd']));
  });
  test(`Esc leaves nothing: an end and a scene in hand, ${where}`, async () => {
    for (const consumer of CONSUMERS) {
      const end = mountFilm(consumer);
      await longer('esc');
      await settle(end);
      holds(await judge(end, { cancelled: true }), `an end escaped under ${consumer}`);
      assert.equal(end.cancels.length, 1);
      cleanup();
      const order = mountFilm(consumer);
      await carry('esc');
      holds(await judge(order, { cancelled: true }), `a scene escaped under ${consumer}`);
      assert.equal(drawn(), 'abcd');
      cleanup();
    }
  });
}

for (const consumer of ['L', 'CL'] as const) {
  test(`a second gesture before the first is applied begins where the first ended, inside <HoldCommits>, under ${consumer}`, async () => {
    const lengths = mountFilm(consumer);
    await longer();
    await longer();
    holds(await judgeTwo(lengths), `an end twice under ${consumer}`);
    cleanup();
    const order = mountFilm(consumer);
    await carry();
    assert.equal(drawn(), 'bcad', 'drawn as it was let go, before the application has it');
    await along();
    assert.deepEqual(order.commits[1]!.value.map((s) => s.id).join(''), 'cbad');
    holds(await judgeTwo(order), `carried, then ⌥ →, under ${consumer}`);
  });
}

test('an application that answers false is drawn as it stands, inside <HoldCommits>: the next gesture begins from what it gives', async () => {
  const no = mountFilm('R0');
  await along();
  await along();
  assert.equal(drawn(), 'abcd');
  await longer();
  await longer();
  assert.deepEqual(no.commits.slice(0, 2).map((c) => [c.from.map((s) => s.id).join(''), c.value.map((s) => s.id).join('')]), [['abcd', 'acbd'], ['abcd', 'acbd']]);
  assert.deepEqual(no.commits.slice(2).map((c) => [c.from[1]!.seconds, Math.round(c.value[1]!.seconds * 30)]), [[6, 214], [6, 214]]);
});
