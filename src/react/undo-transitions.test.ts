// The transitions of a film under every kind of application, with useHistory itself: a length dragged, stepped by held
// keys, typed or taken from the menu, a kind and an easing chosen after others were tried on, and a cut moved are each one
// commit and one step, undone and redone exactly; a second gesture inside <HoldCommits> begins where the first ended,
// however late the first is applied; a cancelled one leaves nothing.
import { dom, drawAt, key, pointer } from './dom.test-helper.ts';
import { cleanup, hover, leave, mountTree, rightClick } from './render.test-helper.ts';
import { frame, FRAME_MS, useTestClock } from './clock.test-helper.ts';
import { afterEach, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h } from 'react';
import { CONSUMERS, holds, inHold, judge, judgeTwo, newProbe, settle, typeInto, useConsumer, within, type Consumer, type Probe } from './consumers.test-helper.ts';
import type { Scene } from './scene-places.ts';
import { ScenesView } from './scenes-view.ts';
import { TransitionLane, type CutMove, type Join, type TransitionLaneProps } from './transition-lane.ts';
import { FPS, JOINS, KINDS, THREE, written } from './transitions.test-helper.ts';

useTestClock();
beforeEach((t) => {
  within.held = /inside <HoldCommits>/.test(t.name);
});
afterEach(cleanup);

type Joins = readonly Join[];
type Film = readonly Scene[];

const strip = (scenes: Film, lane: Partial<TransitionLaneProps>) =>
  h(ScenesView, { scenes, open: 'a', onOpen: () => {}, fps: FPS, children: h(TransitionLane, { joins: JOINS, kinds: KINDS, ...lane }) });

/** An application that keeps the transitions. */
function mountJoins(consumer: Consumer): Probe<Joins> {
  const probe = newProbe<Joins>(consumer, JOINS);
  function Page() {
    const { value, onInput, onCommit, onCancel } = useConsumer(probe, (joins) => joins.map((join) => ({ ...join })));
    return strip(THREE, { joins: value, onJoinsInput: onInput, onJoinsCommit: onCommit as never, onJoinsCancel: onCancel, onPreview: () => {} });
  }
  mountTree(inHold(h(Page)));
  return probe;
}

const moved = (film: Film, { scene, seconds, next, nextSeconds }: CutMove): Film => film.map((s) => (s.id === scene ? { ...s, seconds } : s.id === next ? { ...s, seconds: nextSeconds } : s));

/** One that keeps the film, and takes each word of a cut as a change of it. */
function mountFilm(consumer: Consumer): Probe<Film> {
  const probe = newProbe<Film>(consumer, THREE);
  function Page() {
    const { value, onInput, onCommit, onCancel } = useConsumer(probe, (film) => film.map((s) => ({ ...s })));
    const known = consumer === 'L' || consumer === 'CL' ? (probe.commits.at(-1)?.value ?? value) : value;
    return strip(value, {
      onCutInput: (cut) => onInput(moved(known, cut)),
      onCutCommit: (c) => onCommit({ ...c, value: moved(known, c.value), from: moved(known, c.from) }) as void,
      onCutCancel: (from) => onCancel(moved(known, from)),
    });
  }
  mountTree(inHold(h(Page)));
  return probe;
}

const find = <E extends HTMLElement>(selector: string): E => dom.document.querySelector(selector) as unknown as E;
const chip = (scene: string): HTMLElement => find(`[data-pu-join="${scene}"]`);
const words = (scene: string): string | null => chip(scene).getAttribute('aria-label');
const drag = async (on: Element, xs: readonly number[], end: 'up' | 'esc' = 'up'): Promise<void> => {
  await act(async () => pointer(on, 'pointerdown', xs[0]!));
  for (const x of xs.slice(1)) {
    await act(async () => pointer(dom, 'pointermove', x));
    await frame();
  }
  if (end === 'esc') await act(async () => key(dom.document.body, 'keydown', 'Escape'));
  await act(async () => pointer(dom, 'pointerup', xs.at(-1)!));
};
const pressed = async (name: string, more: { altKey?: boolean; shiftKey?: boolean } = {}, repeats = 0, end: 'up' | 'esc' = 'up'): Promise<void> => {
  await act(async () => chip('a').focus());
  for (let n = 0; n <= repeats; n += 1) await act(async () => key(chip('a'), 'keydown', name, { ...more, repeat: n > 0 }));
  if (end === 'esc') await act(async () => key(chip('a'), 'keydown', 'Escape'));
  await act(async () => key(chip('a'), 'keyup', name));
};
/** A line of the menu, by the words on its way to it. */
const chosen = async (...way: readonly string[]): Promise<void> => {
  await act(async () => void rightClick(chip('a')));
  for (const word of way) {
    const menu = [...dom.document.querySelectorAll('[role="menu"]')].at(-1)!;
    const line = [...menu.querySelectorAll<HTMLElement>('[role^="menuitem"]')].find((el) => el.querySelector('.pu-menu__word')?.textContent === word);
    assert.ok(line, `${word} is in the menu`);
    await act(async () => line!.click());
  }
};
const open = (): Promise<void> => pressed('Enter');
const rest = async (el: Element): Promise<void> => {
  await act(async () => void el.dispatchEvent(new dom.PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse', pointerId: 1 })));
  hover(el);
  await frame();
};

const edge = (end: 'up' | 'esc' = 'up'): Promise<void> => drag(find('[data-pu-join="a"] [data-pu-edge]'), [150, 142, 138], end);
const typed = async (): Promise<void> => {
  await open();
  const field = find<HTMLInputElement>('.pu-transitions__card [role="spinbutton"], .pu-transitions__card input');
  await act(async () => field.focus());
  await typeInto(field, '20');
  await act(async () => key(field, 'keydown', 'Enter'));
  await act(async () => key(field, 'keyup', 'Enter'));
};
/** Its kind from the card's list, another rested on before it. */
const kind = async (): Promise<void> => {
  await open();
  await act(async () => find('.pu-transitions__card [role="combobox"]').click());
  const option = (name: string): HTMLElement => [...dom.document.querySelectorAll<HTMLElement>('[role="option"]')].find((el) => el.textContent?.startsWith(name))!;
  await rest(option('Wipe'));
  await rest(option('Push'));
  await act(async () => option('Push').click());
};
/** An easing of the library, another rested on before it. */
const easing = async (): Promise<void> => {
  await pressed('e');
  const option = (name: string): HTMLElement => [...dom.document.querySelectorAll<HTMLElement>('.pu-easelibrary [role="option"]')].find((el) => el.getAttribute('aria-label')?.startsWith(name))!;
  await rest(option('Linear'));
  leave(option('Linear'));
  await rest(option('Out, expo'));
  await act(async () => option('Out, expo').click());
};
/** The easing bent on the card's own row. */
const bent = async (end: 'up' | 'esc' = 'up'): Promise<void> => {
  await open();
  const glyph = find('.pu-transitions__card .pu-easerow__glyph');
  drawAt(glyph, 1, 48, 28);
  await act(async () => pointer(glyph, 'pointerdown', 10));
  for (const x of [20, 30]) {
    await act(async () => pointer(dom, 'pointermove', x));
    await frame();
  }
  if (end === 'esc') await act(async () => key(dom.document.body, 'keydown', 'Escape'));
  await act(async () => pointer(dom, 'pointerup', 30));
};
const cut = (end: 'up' | 'esc' = 'up'): Promise<void> => drag(chip('a'), [190, 198, 202], end);

const as = (more: Partial<Join>): Joins => [{ ...JOINS[0]!, ...more }];
const filmWith = (a: number, b: number): Film => [{ ...THREE[0]!, seconds: a / FPS }, { ...THREE[1]!, seconds: b / FPS }, THREE[2]!];

for (const where of ['outside', 'inside <HoldCommits>'] as const) {
  const run = async <T>(mount: (consumer: Consumer) => Probe<T>, gesture: () => Promise<void>, what: string, end?: T): Promise<void> => {
    let reference = end;
    for (const consumer of CONSUMERS) {
      const probe = mount(consumer);
      await gesture();
      await settle(probe);
      reference ??= probe.commits[0]?.value;
      const faults = await judge(probe, { reference });
      holds(faults, `${what} under ${consumer}`);
      // An application that never applies it is waited for no longer than a hold lasts.
      if (consumer === 'N' && within.held) for (let ms = 0; ms < 420; ms += FRAME_MS) await frame();
      cleanup();
    }
  };
  test(`a length dragged, stepped by a key held down, typed and taken from the menu is each one commit and one step of undo, ${where}`, async () => {
    await run(mountJoins, edge, 'an edge', as({ frames: 15 }));
    await run(mountJoins, () => pressed('ArrowLeft', { altKey: true }, 4), '⌥ ← held', as({ frames: 17 }));
    await run(mountJoins, typed, 'typed', as({ frames: 20 }));
    await run(mountJoins, () => chosen('Longer by a frame'), 'from the menu', as({ frames: 13 }));
    await run(mountJoins, () => pressed('Backspace'), '⌫', as({ frames: 0 }));
  });
  test(`a kind and an easing kept after others were tried on, and an easing bent, are each one, ${where}`, async () => {
    await run(mountJoins, kind, 'a kind', as({ kind: 'push' }));
    await run(mountJoins, () => chosen('Choose a transition…', 'Wipe'), 'a kind from the menu', as({ kind: 'wipe' }));
    await run(mountJoins, easing, 'an easing', as({ ease: 'cubic-bezier(0.16, 1, 0.3, 1)' }));
    await run(mountJoins, () => bent(), 'a bend');
  });
  test(`a cut dragged, stepped and taken from the menu is each one step, of its two scenes together, ${where}`, async () => {
    await run(mountFilm, () => cut(), 'a cut', filmWith(51, 57));
    await run(mountFilm, () => pressed('ArrowLeft', { shiftKey: true }, 2), '⇧ ← held', filmWith(45, 63));
    await run(mountFilm, () => chosen('Cut a frame later'), 'from the menu', filmWith(49, 59));
  });
  test(`Esc leaves nothing: an edge, a held key, a bend and a cut in hand, ${where}`, async () => {
    for (const consumer of CONSUMERS) {
      for (const [what, gesture] of [['an edge', () => edge('esc')], ['a key', () => pressed('ArrowLeft', { altKey: true }, 2, 'esc')], ['a bend', () => bent('esc')]] as const) {
        const probe = mountJoins(consumer);
        await gesture();
        await settle(probe);
        holds(await judge(probe, { cancelled: true }), `${what} escaped under ${consumer}`);
        assert.equal(probe.cancels.length, 1, what);
        assert.equal(words('a'), 'Dissolve from scene 1 to scene 2, 12 frames');
        cleanup();
      }
      const film = mountFilm(consumer);
      await cut('esc');
      await settle(film);
      holds(await judge(film, { cancelled: true }), `a cut escaped under ${consumer}`);
      assert.equal(chip('a').style.left, '204px');
      cleanup();
    }
  });
}

for (const consumer of ['L', 'CL'] as const) {
  test(`a second gesture before the first is applied begins where the first ended, inside <HoldCommits>, under ${consumer}`, async () => {
    const joins = mountJoins(consumer);
    await edge();
    assert.equal(words('a'), 'Dissolve from scene 1 to scene 2, 15 frames', 'said as it was let go, before the application has it');
    await pressed('ArrowLeft', { altKey: true }, 1);
    assert.deepEqual(joins.commits.map((c) => written(c.value)), ['a dissolve 15 in-out', 'a dissolve 17 in-out']);
    holds(await judgeTwo(joins), `an edge, then ⌥ ←, under ${consumer}`);
    cleanup();
    const film = mountFilm(consumer);
    await cut();
    assert.equal(chip('a').style.left, '216px');
    await pressed('ArrowRight', { shiftKey: true });
    assert.deepEqual(film.commits[1]!.value.map((s) => Math.round(s.seconds * FPS)), [52, 56, 76]);
    holds(await judgeTwo(film), `a cut, then ⇧ →, under ${consumer}`);
  });
}

test('a cut given up before the application has the last one is put back to what it has, and drawn where that one left it, inside <HoldCommits>', async () => {
  const film = mountFilm('N');
  await cut();
  assert.equal(chip('a').style.left, '216px');
  await cut('esc');
  assert.deepEqual(film.cancels.map((from) => from.map((s) => Math.round(s.seconds * FPS))), [[48, 60, 76]]);
  assert.equal(chip('a').style.left, '216px');
});

test('an application that answers false is drawn as it stands, inside <HoldCommits>: the next gesture begins from what it gives', async () => {
  const joins = mountJoins('R0');
  await edge();
  await edge();
  assert.deepEqual(joins.commits.map((c) => [written(c.from), written(c.value)]), [['a dissolve 12 in-out', 'a dissolve 15 in-out'], ['a dissolve 12 in-out', 'a dissolve 15 in-out']]);
  assert.equal(chip('a').style.width, '48px');
  cleanup();
  const film = mountFilm('R0');
  await cut();
  await cut();
  assert.deepEqual(film.commits.map((c) => c.from[0]!.seconds), [2, 2]);
  assert.equal(chip('a').style.left, '204px');
});
