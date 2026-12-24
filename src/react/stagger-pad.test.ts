// StaggerPad: its bars stand where the time model starts the pieces, whatever is dragged; a bar bends the pace through
// its piece's start; the order, its seed, the gap, the curves of the strip; one gesture at a time over the whole stagger.
import { dom, drawAt, key, pointer } from './dom.test-helper.ts';
import { frame, useTestClock } from './clock.test-helper.ts';
import { afterEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, type ReactNode } from 'react';
import { easeAt } from '../time/ease.ts';
import { PRESETS } from '../time/presets.ts';
import { staggerPlan, staggerRanks, staggerStarts, type Stagger } from '../time/stagger.ts';
import type { Ease } from '../time/types.ts';
import { typeInto, within } from './consumers.test-helper.ts';
import { drag, press } from './numbers.test-helper.ts';
import { same } from './safe-assert.test-helper.ts';
import { GAP } from './stagger-draw.ts';
import { cleanup, fire, rightClick } from './render.test-helper.ts';
import { holdsWait, mountStagger, PLACES, readBars, readTicks } from './motion.test-helper.ts';
import { Value } from './value.ts';

useTestClock();
afterEach(() => {
  cleanup();
  dom.document.documentElement.removeAttribute('data-density');
});
/** What the page's clipboard holds, as the menu's lines and a handle's own keys read and write it. */
const clip = { text: '' };
Object.defineProperty(dom.navigator, 'clipboard', { configurable: true, value: { readText: async () => clip.text, writeText: async (t: string) => void (clip.text = t) } });

const START: Stagger = { gap: 0.05, order: 'forward', pace: 'in' };
type Pad = ReturnType<typeof mountStagger>;
const said = (): string => dom.document.querySelector('[data-pop-ui-announcer]')?.textContent ?? '';
const line = (name: string): HTMLElement => [...dom.document.querySelectorAll<HTMLElement>('[role="menuitem"], [role="menuitemcheckbox"]')].find((el) => el.textContent!.startsWith(name))!;
const near = (a: number, b: number, by: number, what = ''): void => assert.ok(Math.abs(a - b) <= by, `${what} ${a} is not ${b}`);

/** The shares of the width the model's own starts and spread stand at, for a piece that takes `each`. */
function model(stagger: Stagger, count: number, each = 0.6): { starts: number[]; spread: number; width: number } {
  const starts = staggerStarts(stagger, count);
  const { spread } = staggerPlan(stagger, count);
  const total = Math.max(spread, ...starts) + each;
  return { starts: starts.map((s) => s / total), spread: spread / total, width: each / total };
}
/** What is drawn is the model's, to a hundredth of a thousandth of the width. */
function drawnIs(s: Pad, stagger: Stagger, count: number, each?: number): void {
  const drawn = readBars(s.root());
  const is = model(stagger, count, each);
  assert.equal(drawn.starts.length, count);
  drawn.starts.forEach((start, i) => near(start, is.starts[i]!, 1.1e-5, `piece ${i} of ${JSON.stringify(stagger)}`));
  for (const width of drawn.widths) near(width, is.width, 1.1e-5);
  near(drawn.spread, is.spread, 1.1e-5);
}

test('the bars stand where the model starts the pieces, in every order and pace, for two pieces and for forty', () => {
  for (const order of ['forward', 'backward', 'middle', 'ends', 'random'] as const)
    for (const pace of ['linear', 'in', 'cubic-bezier(0.16, 1, 0.3, 1)', 'spring(0.6, 0.6)'])
      for (const count of [2, 5, 13, 40]) {
        const stagger: Stagger = { gap: 0.04, order, pace, seed: 6 };
        const s = mountStagger('C', stagger, { count, each: 0.4 });
        drawnIs(s, stagger, count, 0.4);
        assert.equal(s.root().dataset.order, order);
        assert.ok(s.t.host.querySelector('.pu-staggerpad__ticks') === null);
        cleanup();
      }
});

test('past forty pieces each is a tick on one line, where the model starts it', () => {
  for (const [count, gap] of [[41, 0.02], [60, 0.02], [400, 0.003]] as const) {
    const stagger: Stagger = { gap, order: 'ends', pace: 'out' };
    const s = mountStagger('C', stagger, { count });
    assert.equal(s.t.q('.pu-staggerpad__starts').dataset.form, 'ticks');
    const ticks = readTicks(s.root());
    const places = model(stagger, count).starts.map((x) => x * 300);
    for (const at of ticks) assert.ok(places.some((x) => Math.abs(x - at) <= 0.006), `a tick at ${at} starts nothing`);
    // Pieces of one rank start together, so their ticks lie over one another; none is left out where there is room for it.
    for (const x of places) assert.ok(ticks.some((at) => Math.abs(x - at) < 1), `nothing is drawn within a pixel of ${x}`);
    assert.equal(s.options().length, 1, 'a reader is given the piece in hand, and how many there are');
    assert.equal(s.options()[0]!.getAttribute('aria-setsize'), String(count));
    cleanup();
  }
});

test('a bar dragged so that its piece starts at 0.3 of the spread, halfway through the order: one commit, and the pace is 0.3 there', async () => {
  const s = mountStagger('C', { ...START, pace: 'linear' });
  // 0.2 s of spread over 0.8 s of 300 px: the middle one of five stands at half of it, 37.5 px; 0.3 of it is 22.5.
  await drag(s.bars(), [[100, 15], [95, 15], [85, 15]]);
  assert.equal(s.probe.commits.length, 1);
  const c = s.probe.commits[0]!;
  near(easeAt(c.value.pace, 0.5), 0.3, 0.001, c.value.pace);
  assert.deepEqual([c.from, c.label, c.value.gap, c.value.order], [{ ...START, pace: 'linear' }, 'Stagger', 0.05, 'forward']);
  assert.ok(s.probe.inputs.length >= 2 && s.probe.cancels.length === 0);
  assert.deepEqual(s.probe.inputs.at(-1), c.value);
  drawnIs(s, c.value, 5);
});

test('a bar taken later than even by one drag comes back through it, and earlier, by the next', async () => {
  const s = mountStagger('C', { ...START, pace: 'linear', gap: 0.1 });
  const at = (): number => readBars(s.root()).starts[2]!;
  await drag(s.bars(), [[100, 15], [110, 15], [118, 15]]);
  near(at(), 0.2 + 18 / 300, 0.001);
  await drag(s.bars(), [[100, 15], [82, 15], [60, 15]]);
  near(at(), 0.2 - 22 / 300, 0.001);
  assert.equal(s.probe.commits.length, 2);
});

test('a bar follows the hand from where it is pressed, with no jump, and every other bar follows it at every frame', async () => {
  for (const consumer of ['C', 'E'] as const) {
    const s = mountStagger(consumer, { ...START, pace: 'linear', gap: 0.1 }, { count: 7 });
    const at = (): number => readBars(s.root()).starts[2]! * 300;
    const began = at();
    // Pressed far from the bar's own start, in the middle of its row.
    await act(async () => pointer(s.bars(), 'pointerdown', 180, { y: 14 }));
    assert.equal(at(), began);
    for (const x of [184, 190, 199, 210, 200, 187]) {
      await act(async () => {
        pointer(s.bars(), 'pointermove', x, { y: 14 });
        await frame();
      });
      near(at(), began + (x - 180), 0.35, `under the pointer at ${x}, ${consumer}`);
      const reached = s.probe.inputs.at(-1)!;
      drawnIs(s, reached, 7);
      assert.equal(s.read(), 'Spread 0.60 s · 7 pieces');
    }
    await act(async () => pointer(s.bars(), 'pointerup', 187, { y: 14 }));
    assert.equal(s.probe.commits.length, 1);
    cleanup();
  }
});

test('the seconds the bars are drawn over stand still under the hand, and fit again when it lets go', async () => {
  const s = mountStagger('C', { gap: 0.1, order: 'forward', pace: 'spring(0.6, 0.3)' }, { count: 7 });
  const was = readBars(s.root()).widths[0]!;
  await drag(s.bars(), [[100, 8], [110, 8], [130, 8]], { release: false });
  near(readBars(s.root()).widths[0]!, was, 1e-9);
  await act(async () => pointer(s.bars(), 'pointerup', 130, { y: 8 }));
  const c = s.probe.commits[0]!;
  assert.match(c.value.pace, /^spring/);
  assert.notEqual(readBars(s.root()).widths[0]!, was);
  drawnIs(s, c.value, 7);
});

test('the first and the last to start cannot be moved by the pace: nothing is told, the bar shows its start', async () => {
  const s = mountStagger('C', START);
  for (const row of [2, 27]) {
    await drag(s.bars(), [[100, row], [130, row], [160, row]], { release: false });
    assert.equal(s.tag()!.textContent, row === 2 ? '0.00 s' : '0.20 s');
    await act(async () => pointer(s.bars(), 'pointerup', 160, { y: row }));
    assert.ok(s.tag() === null);
  }
  assert.equal(s.probe.inputs.length + s.probe.commits.length + s.probe.cancels.length, 0);
});

test('a bar that no bend of its pace takes the way it is pulled stays, and nothing is told; pulled the other way it goes', async () => {
  const bounce = PRESETS.find((p) => p.name === 'Bounce')!.ease;
  const stagger: Stagger = { gap: 0.08, order: 'forward', pace: bounce };
  const s = mountStagger('C', stagger, { count: 8 });
  // The fourth of eight, three sevenths of the way: later than any plain curve starts it.
  await drag(s.bars(), [[100, 21], [104, 21], [130, 21], [160, 21]], { release: false });
  drawnIs(s, stagger, 8);
  assert.equal(s.tag()!.style.left, s.bar(3).style.left);
  await act(async () => pointer(s.bars(), 'pointerup', 160, { y: 21 }));
  assert.equal(s.probe.inputs.length + s.probe.commits.length + s.probe.cancels.length, 0);
  await drag(s.bars(), [[100, 21], [90, 21], [60, 21]]);
  assert.equal(s.probe.commits.length, 1);
  assert.ok(staggerStarts(s.probe.value(), 8)[3]! < staggerStarts(stagger, 8)[3]!);
});

test('a bar brought back to where it was is one cancel, and the pace is what it was to the letter', async () => {
  const s = mountStagger('E', { ...START, pace: 'cubic-bezier(0.7, 0.1, 0.6, 0.9)', gap: 0.07 });
  await drag(s.bars(), [[100, 9], [110, 9], [121, 9], [100, 9]]);
  assert.equal(s.probe.commits.length, 0);
  assert.equal(s.probe.cancels.length, 1);
  assert.equal(s.probe.value().pace, 'cubic-bezier(0.7, 0.1, 0.6, 0.9)');
  drawnIs(s, s.probe.value(), 5);
});

test('⌥ makes a bar’s travel ten times finer, taken up or let go in the middle of a drag with no jump', async () => {
  const s = mountStagger('C', { ...START, pace: 'linear', gap: 0.1 });
  const at = (): number => readBars(s.root()).starts[1]! * 300;
  const began = at();
  await drag(s.bars(), [[100, 9], [110, 9], [140, 9], [146, 9]], { keys: [{}, { altKey: true }, {}] });
  near(at(), began + 10 + 3 + 6, 0.35);
});

test('the bar in hand is chosen, in ink 1, and carries its start on the accent; so does one walked by the keys', async () => {
  const s = mountStagger('C', { ...START, pace: 'linear' });
  await drag(s.bars(), [[100, 15], [107, 15]], { release: false });
  assert.ok(s.bar(2).hasAttribute('data-chosen'));
  assert.equal(s.tag()!.textContent, `${staggerStarts(s.probe.inputs.at(-1)!, 5)[2]!.toFixed(2)} s`);
  assert.equal(s.tag()!.style.left, s.bar(2).style.left);
  const first = s.tag()!.style.left;
  await act(async () => {
    pointer(s.bars(), 'pointermove', 118, { y: 15 });
    await frame();
  });
  assert.notEqual(s.tag()!.style.left, first, 'and goes with it as the hand goes on');
  assert.equal(s.tag()!.style.left, s.bar(2).style.left);
  assert.equal(s.tag()!.textContent, `${staggerStarts(s.probe.inputs.at(-1)!, 5)[2]!.toFixed(2)} s`);
  await act(async () => pointer(s.bars(), 'pointerup', 118, { y: 15 }));
  assert.ok(s.tag() === null);
  assert.ok(s.bar(2).hasAttribute('data-chosen'), 'it stays the chosen one');
  await press(s.bars(), 'ArrowLeft', 0, {}, false);
  assert.equal(s.tag()!.textContent, `${staggerStarts(s.probe.inputs.at(-1)!, 5)[2]!.toFixed(2)} s`);
  await act(async () => key(s.bars(), 'keyup', 'ArrowLeft'));
  assert.ok(s.tag() === null);
});

test('a press chooses a piece by its row; ↑ ↓ Home End choose, and the bars are one stop that says the piece and its start', async () => {
  const s = mountStagger('C', START, { pieceName: (i) => `the letter ${'abcde'[i]}` });
  const chosen = (): string[] => s.options().flatMap((el) => (el.getAttribute('aria-selected') === 'true' ? [el.getAttribute('aria-label')!] : []));
  assert.deepEqual([s.bars().getAttribute('role'), s.bars().getAttribute('aria-label'), s.bars().tabIndex], ['listbox', 'When each piece starts', 0]);
  assert.deepEqual(chosen(), []);
  await drag(s.bars(), [[280, 20]]);
  assert.deepEqual(chosen(), ['the letter d, starts at 0.12 seconds']);
  assert.equal(s.bars().getAttribute('aria-activedescendant'), s.options()[3]!.id);
  for (const [name, letter] of [['ArrowDown', 'e'], ['ArrowDown', 'e'], ['ArrowUp', 'd'], ['Home', 'a'], ['ArrowUp', 'a'], ['End', 'e']] as const) {
    await press(s.bars(), name);
    assert.ok(chosen()[0]!.startsWith(`the letter ${letter},`), `${name}: ${chosen()[0]}`);
  }
  assert.equal(s.probe.inputs.length + s.probe.commits.length, 0);
  // The keyboard coming to them with none chosen chooses the first.
  cleanup();
  const fresh = mountStagger('C', START);
  await act(async () => fresh.bars().focus());
  assert.equal(fresh.bars().getAttribute('aria-activedescendant'), fresh.options()[0]!.id);
});

test('← → walk a bar’s start by a frame, bending the pace: a held key is one commit, said with the piece; ⇧ by ten, ⌥ by a tenth', async () => {
  const s = mountStagger('C', { gap: 0.2, order: 'forward', pace: 'linear' });
  const start = (stagger: Stagger): number => staggerStarts(stagger, 5)[2]!;
  await drag(s.bars(), [[100, 15]]);
  await press(s.bars(), 'ArrowRight', 2);
  assert.equal(s.probe.commits.length, 1);
  near(start(s.probe.commits[0]!.value), 0.4 + 3 / 30, 0.001);
  near(start(s.probe.inputs[0]!), 0.4 + 1 / 30, 0.001);
  assert.match(s.probe.commits[0]!.gesture, /^key:/);
  assert.equal(said(), 'Piece 3, starts at 0.50 seconds. Stagger, 5 pieces over 0.80 seconds, in reading order, its own curve');
  await press(s.bars(), 'ArrowLeft', 0, { shiftKey: true });
  near(start(s.probe.commits[1]!.value), 0.5 - 10 / 30, 0.002);
  await press(s.bars(), 'ArrowRight', 0, { altKey: true });
  near(start(s.probe.commits[2]!.value), 0.5 - 10 / 30 + 1 / 300, 0.002);
  // There and back is no change; Esc takes a held key back.
  await act(async () => key(s.bars(), 'keydown', 'ArrowRight'));
  await act(async () => key(s.bars(), 'keydown', 'ArrowLeft'));
  await act(async () => key(s.bars(), 'keyup', 'ArrowRight'));
  await act(async () => key(s.bars(), 'keyup', 'ArrowLeft'));
  assert.deepEqual([s.probe.commits.length, s.probe.cancels.length], [3, 1]);
  await press(s.bars(), 'ArrowRight', 3, {}, false);
  await act(async () => key(s.bars(), 'keydown', 'Escape'));
  await act(async () => key(s.bars(), 'keydown', 'ArrowRight', { repeat: true }));
  await act(async () => key(s.bars(), 'keyup', 'ArrowRight'));
  assert.deepEqual([s.probe.commits.length, s.probe.cancels.length], [3, 2]);
  drawnIs(s, s.probe.value(), 5);
  // The first to start stays where it is: no key of it tells anything.
  await press(s.bars(), 'Home');
  const told = s.probe.inputs.length;
  await press(s.bars(), 'ArrowRight', 4);
  assert.deepEqual([s.probe.inputs.length, s.probe.commits.length, s.probe.cancels.length], [told, 3, 2]);
});

test('the pace on its square: a handle dragged moves every bar at once, and is one commit of the whole stagger', async () => {
  const s = mountStagger('C', { ...START, pace: 'cubic-bezier(0.4, 0.1, 0.6, 0.9)', seed: 4, most: 0.15 });
  const curve = s.curve();
  // Its first handle: 0.4 of 176 px from 12 px, 0.1 of the 1.7 the square shows over 126 px.
  const [x, y] = [12 + 0.4 * 176, 150 - 12 - ((0.1 + 0.35) / 1.7) * 126];
  await drag(s.square(), [[x, y], [x + 20, y - 30], [x + 40, y - 45]], { release: false });
  assert.notEqual(s.curve(), curve, 'the pad draws its own gesture');
  const reached = s.probe.inputs.at(-1)!;
  assert.deepEqual({ ...reached, pace: '' }, { gap: 0.05, order: 'forward', pace: '', seed: 4, most: 0.15 });
  drawnIs(s, reached, 5);
  await act(async () => pointer(s.square(), 'pointerup', x + 40, { y: y - 45 }));
  assert.equal(s.probe.commits.length, 1);
  assert.deepEqual([s.probe.commits[0]!.value, s.probe.commits[0]!.label], [reached, 'Stagger']);
  assert.equal(said(), 'Stagger, 5 pieces over 0.15 seconds, in reading order, its own curve');
  // And the keys of a handle.
  await press(s.handle(0), 'ArrowUp', 1);
  assert.equal(s.probe.commits.length, 2);
  drawnIs(s, s.probe.commits[1]!.value, 5);
});

test('the square draws its own gesture: the handle stays under the hand past its top, and the line it snaps to shows', async () => {
  const s = mountStagger('C', { ...START, pace: 'cubic-bezier(0.4, 0.1, 0.6, 0.9)' });
  const [x, y] = [12 + 0.4 * 176, 150 - 12 - ((0.1 + 0.35) / 1.7) * 126];
  // To a third of the way across, and up past the most the square shows at rest.
  await drag(s.square(), [[x, y], [x - 5, y - 60], [73, 4]], { release: false });
  const [, across1, down] = s.handle(0).getAttribute('transform')!.match(/translate\((-?[\d.]+) (-?[\d.]+)\)/)!.map(Number);
  near(across1!, 12 + 176 / 3, 0.01);
  near(down!, 4, 0.01);
  assert.equal(s.t.q('.pu-bezierpad__snap').hasAttribute('data-off'), false);
  await act(async () => pointer(s.square(), 'pointerup', 73, { y: 4 }));
  assert.ok(s.t.q('.pu-bezierpad__snap').hasAttribute('data-off'));
  assert.equal(s.probe.commits.length, 1);
});

test('a bar dragged draws the curve on the square and its four numbers as it goes', async () => {
  const s = mountStagger('C', { ...START, pace: 'linear', gap: 0.1 });
  const curve = s.curve();
  const numbers = (): string => s.numbers().map((el) => el.value).join(' ');
  const was = numbers();
  await drag(s.bars(), [[100, 15], [90, 15]], { release: false });
  assert.notEqual(s.curve(), curve);
  assert.notEqual(numbers(), was);
  assert.ok(s.tag() !== null);
  await act(async () => key(dom.document.body, 'keydown', 'Escape'));
  assert.ok(s.tag() === null, 'nothing is in hand any more');
  assert.equal(s.curve(), curve);
  assert.equal(numbers(), was);
  assert.deepEqual([s.probe.commits.length, s.probe.cancels.length], [0, 1]);
  drawnIs(s, s.probe.value(), 5);
});

test('the order: a press is one commit that keeps the seed, held arrows one commit, and the bars follow each step', async () => {
  const s = mountStagger('C', { ...START, seed: 9 });
  await act(async () => s.order('Middle').click());
  assert.deepEqual(s.probe.commits.map((c) => c.value), [{ ...START, order: 'middle', seed: 9 }]);
  assert.equal(s.root().dataset.order, 'middle');
  drawnIs(s, s.probe.commits[0]!.value, 5);
  assert.equal(said(), 'Stagger, 5 pieces over 0.10 seconds, from the middle, slowing');
  await act(async () => key(s.order('Middle'), 'keydown', 'ArrowRight'));
  drawnIs(s, { ...START, order: 'ends', seed: 9 }, 5);
  assert.equal(s.root().dataset.order, 'ends');
  await act(async () => key(s.order('Ends'), 'keydown', 'ArrowRight', { repeat: true }));
  drawnIs(s, { ...START, order: 'random', seed: 9 }, 5);
  assert.equal(s.probe.commits.length, 1);
  await act(async () => key(s.order('Random'), 'keyup', 'ArrowRight'));
  assert.deepEqual(s.probe.commits[1]!.value, { ...START, order: 'random', seed: 9 });
  assert.equal(s.probe.commits.length, 2);
});

test('another random order: a button there is only when the order is random, which changes the seed and nothing else', async () => {
  const s = mountStagger('C', { ...START, order: 'random' }, { count: 12 });
  assert.equal(s.again()!.getAttribute('aria-label'), 'New order');
  const drawn = readBars(s.root()).starts;
  await act(async () => s.again()!.click());
  assert.equal(s.probe.commits.length, 1);
  const { seed, ...rest } = s.probe.commits[0]!.value;
  assert.deepEqual(rest, { ...START, order: 'random' });
  assert.ok(Number.isInteger(seed));
  assert.notDeepEqual(readBars(s.root()).starts, drawn);
  drawnIs(s, s.probe.value(), 12);
  // Drawn again and again it is the same one: the seed is in the value.
  const order = staggerRanks(12, 'random', seed);
  s.set({ each: 0.61 });
  assert.deepEqual(staggerRanks(12, 'random', s.probe.value().seed), order);
  drawnIs(s, s.probe.value(), 12, 0.61);
  await act(async () => s.order('Ends').click());
  assert.ok(s.again() === null);
  assert.equal(s.probe.value().seed, seed, 'the seed waits for the next time');
});

test('the gap: scrubbed, the bars and the words beside it follow at once; its reset keeps its own name', async () => {
  const s = mountStagger('C', START);
  assert.equal(s.read(), 'Spread 0.20 s · 5 pieces');
  await drag(s.gapName(), [[10, 10], [30, 10], [50, 10]], { release: false });
  const reached = s.probe.inputs.at(-1)!;
  assert.ok(reached.gap > 0.05);
  drawnIs(s, reached, 5);
  assert.equal(s.read(), `Spread ${(reached.gap * 4).toFixed(2)} s · 5 pieces`);
  await act(async () => pointer(s.gapName(), 'pointerup', 50));
  assert.equal(s.probe.commits.length, 1);
  await act(async () => void s.gapName().dispatchEvent(new dom.MouseEvent('dblclick', { bubbles: true })));
  assert.deepEqual([s.probe.commits[1]!.value, s.probe.commits[1]!.label], [{ ...START, gap: 0.04 }, 'Gap reset']);
  assert.equal(s.read(), 'Spread 0.16 s · 5 pieces');
  // A gap past the row's own end is shown as it is, goes down from there by its steps, and back up to it.
  await act(async () => s.probe.set({ ...START, gap: 0.8 }));
  assert.equal(Number(s.gap().value), 0.8);
  const cancels = s.probe.cancels.length;
  await drag(s.gapName(), [[60, 10], [50, 10], [40, 10], [80, 10]]);
  assert.ok(s.probe.inputs.some((v) => v.gap < 0.79 && v.gap > 0.5));
  assert.deepEqual([s.probe.value().gap, s.probe.commits.length, s.probe.cancels.length], [0.8, 2, cancels + 1]);
  await act(async () => s.gap().focus());
  await press(s.gap(), 'ArrowDown');
  await act(async () => key(s.gap(), 'keydown', 'Enter'));
  assert.equal(s.probe.value().gap, 0.795);
});

test('the strip leads with Even, Slowing and Quickening; resting on one draws it, leaving puts it back, a press keeps it: one gesture', async () => {
  const s = mountStagger('E', { ...START, pace: 'linear' });
  assert.deepEqual(s.picks().map((el) => el.getAttribute('aria-label')), ['Even', 'Slowing', 'Quickening']);
  const over = (pick: number, type: 'pointerover' | 'pointerout', to: Element | null = null): void =>
    fire(s.picks()[pick]!, new dom.PointerEvent(type, { bubbles: true, pointerType: 'mouse', pointerId: 1, relatedTarget: to }));
  over(1, 'pointerover');
  assert.equal(s.probe.inputs.at(-1)!.pace, 'in');
  drawnIs(s, { ...START, pace: 'in' }, 5);
  assert.equal(s.picks()[0]!.getAttribute('aria-pressed'), 'true', 'the pace there is stays the chosen one');
  over(1, 'pointerout', s.picks()[2]!);
  over(2, 'pointerover', s.picks()[1]!);
  drawnIs(s, { ...START, pace: 'out' }, 5);
  over(2, 'pointerout', dom.document.body);
  assert.deepEqual([s.probe.commits.length, s.probe.cancels.length, s.probe.value().pace], [0, 1, 'linear']);
  drawnIs(s, { ...START, pace: 'linear' }, 5);
  over(2, 'pointerover');
  await act(async () => s.picks()[2]!.click());
  assert.deepEqual([s.probe.commits.length, s.probe.cancels.length], [1, 1]);
  assert.equal(s.probe.commits[0]!.value.pace, 'out');
  assert.match(s.probe.commits[0]!.gesture, /^rest:/);
  assert.equal(said(), 'Stagger, 5 pieces over 0.20 seconds, in reading order, quickening');
});

test('a spring worn from the library is said on the square, whose handles come back as it is left', async () => {
  const s = mountStagger('C', START);
  await act(async () => s.t.q<HTMLButtonElement>('.pu-easelibrary__all').click());
  const row = [...dom.document.querySelectorAll<HTMLElement>('.pu-easelibrary__option')].find((el) => el.textContent!.includes('Spring, bouncy'))!;
  fire(row, new dom.PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse', pointerId: 1 }));
  assert.match(s.probe.inputs.at(-1)!.pace, /^spring/);
  assert.equal(s.t.host.querySelectorAll('.pu-bezierpad__handle').length, 0);
  assert.equal(s.t.q('.pu-bezierpad__note').textContent, 'A spring: set it by its feel');
  drawnIs(s, s.probe.inputs.at(-1)!, 5);
  await act(async () => row.click());
  assert.match(s.probe.commits[0]!.value.pace, /^spring/);
  // What was kept last stands in the strip after the three it leads with.
  assert.equal(s.picks().length, 4);
  assert.equal(s.picks()[3]!.getAttribute('aria-label'), 'Spring, bouncy');
  // Two others kept by turns, four times each: every one is kept once, so the first is still among the last eight.
  for (let i = 0; i < 4; i += 1) for (const name of ['Out, expo', 'Out, quint']) await act(async () => [...dom.document.querySelectorAll<HTMLElement>('.pu-easelibrary__option')].find((el) => el.textContent!.includes(name))!.click());
  assert.equal(s.probe.commits.length, 9);
  assert.deepEqual(s.picks().slice(3).map((el) => el.getAttribute('aria-label')), ['Out, quint', 'Out, expo', 'Spring, bouncy']);
});

test('a curve of the library the application does not take is not one of those kept last', async () => {
  const s = mountStagger('C', START, { onCommit: () => false as unknown as void });
  await act(async () => s.t.q<HTMLButtonElement>('.pu-easelibrary__all').click());
  const row = [...dom.document.querySelectorAll<HTMLElement>('.pu-easelibrary__option')].find((el) => el.textContent!.includes('Spring, bouncy'))!;
  await act(async () => row.click());
  assert.equal(s.picks().length, 3);
});

test('a curve tried on with the pointer is put back by Esc, wherever the keyboard is, and is not what ⌘ C copies', async () => {
  for (const consumer of ['C', 'E'] as const) {
    dom.document.documentElement.setAttribute('data-os', 'mac');
    const s = mountStagger(consumer, START);
    fire(s.picks()[2]!, new dom.PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse', pointerId: 1 }));
    assert.equal(s.probe.inputs.at(-1)!.pace, 'out');
    await act(async () => key(s.bars(), 'keydown', 'c', { metaKey: true }));
    assert.equal(JSON.parse(clipboardEvent('copy').copied()).pace, 'in');
    const heard: boolean[] = [];
    const page = (event: Event): void => void heard.push(event.defaultPrevented);
    dom.document.addEventListener('keydown', page);
    await press(s.bars(), 'Escape');
    dom.document.removeEventListener('keydown', page);
    assert.deepEqual([s.probe.commits.length, s.probe.cancels.length, s.probe.value().pace, heard], [0, 1, 'in', [true]]);
    drawnIs(s, START, 5);
    cleanup();
  }
});

test('its menu, by a right click on the bars or on the square and by ⇧ F10: the three paces, the library, the order, copy and paste', async () => {
  const s = mountStagger('C', { ...START, pace: 'out' });
  const names = (): string[] => [...dom.document.querySelectorAll<HTMLElement>('[role="menu"] [role^="menuitem"]')].map((el) => el.querySelector('.pu-menu__word')!.textContent!);
  const all = ['Even', 'Slowing', 'Quickening', 'Library…', 'Order', 'Copy the stagger', 'Paste the stagger'];
  for (const open of [() => rightClick(s.bars()), () => rightClick(s.square()), () => key(s.bars(), 'keydown', 'F10', { shiftKey: true }), () => key(s.handle(0), 'keydown', 'F10', { shiftKey: true })]) {
    await act(async () => open());
    assert.equal(dom.document.querySelectorAll('[role="menu"]').length, 1);
    assert.deepEqual(names(), all);
    await act(async () => key(dom.document.activeElement!, 'keydown', 'Escape'));
    assert.equal(dom.document.querySelectorAll('[role="menu"]').length, 0);
  }
  rightClick(s.bars());
  await act(async () => line('Slowing').click());
  assert.deepEqual(s.probe.commits.map((c) => c.value), [{ ...START, pace: 'in' }]);
  rightClick(s.bars());
  assert.ok(line('Order').textContent!.includes('Reading'), 'the order there is stands beside its line');
  await act(async () => line('Order').click());
  assert.deepEqual([...dom.document.querySelectorAll('[role="menuitemcheckbox"]')].map((el) => [el.textContent, el.getAttribute('aria-checked')]), [['Reading', 'true'], ['Backwards', 'false'], ['Middle', 'false'], ['Ends', 'false'], ['Random', 'false']]);
  await act(async () => line('Ends').click());
  assert.deepEqual(s.probe.commits[1]!.value, { ...START, pace: 'in', order: 'ends' });
});

test('E opens the whole library, from the bars and from a handle, but not from the number being typed', async () => {
  const s = mountStagger('C', START);
  const open = (): boolean => dom.document.querySelector('.pu-popover .pu-easelibrary__find') !== null;
  await act(async () => key(s.gap(), 'keydown', 'e'));
  assert.equal(open(), false);
  await act(async () => key(s.bars(), 'keydown', 'e', { repeat: true }));
  assert.equal(open(), false, 'nor by one still held');
  await act(async () => key(s.bars(), 'keydown', 'e'));
  assert.equal(open(), true);
});

/** The browser's own copy or paste, after its key. */
function clipboardEvent(type: 'copy' | 'paste', text = ''): { event: Event; copied(): string } {
  const event = new dom.Event(type, { bubbles: true, cancelable: true });
  let put = '';
  Object.assign(event, { clipboardData: { getData: () => text, setData: (_: string, t: string) => (put = t) } });
  fire(dom.document.body, event);
  return { event, copied: () => put };
}

test('⌘ C and ⌘ V copy and paste the whole stagger, from the bars and from a handle, one commit; the gap’s number keeps its own', async () => {
  dom.document.documentElement.setAttribute('data-os', 'mac');
  const s = mountStagger('C', { ...START, order: 'ends', seed: 3 });
  const press1 = (el: Element, letter: string): Promise<void> => act(async () => key(el, 'keydown', letter, { metaKey: true }));
  await press1(s.handle(0), 'c');
  const copied = clipboardEvent('copy');
  assert.deepEqual(JSON.parse(copied.copied()), { ...START, order: 'ends', seed: 3 });
  assert.ok(copied.event.defaultPrevented);
  assert.equal(said(), 'Copied');
  await press1(s.bars(), 'v');
  clipboardEvent('paste', '{"gap":0.02,"order":"middle","pace":"out"}');
  assert.deepEqual(s.probe.commits.map((c) => c.value), [{ gap: 0.02, order: 'middle', pace: 'out' }]);
  // An easing alone is a pace; anything else changes nothing, and is said.
  await press1(s.bars(), 'v');
  clipboardEvent('paste', 'spring(0.6, 0.3)');
  assert.deepEqual(s.probe.commits[1]!.value, { gap: 0.02, order: 'middle', pace: 'spring(0.6, 0.3)' });
  await press1(s.bars(), 'v');
  clipboardEvent('paste', 'a word');
  assert.equal(s.probe.commits.length, 2);
  assert.equal(said(), 'No stagger to paste');
  // One press, one paste: the next one the browser makes is not the stagger's.
  assert.equal(clipboardEvent('paste', 'in').event.defaultPrevented, false);
  await press1(s.gap(), 'c');
  assert.equal(clipboardEvent('copy').copied(), '');
  assert.equal(s.probe.commits.length, 2);
});

test('off a Mac the keys are Ctrl C and Ctrl V: from a handle they are the stagger’s, not its curve’s; under a finger the gap’s row has them too', async () => {
  dom.document.documentElement.setAttribute('data-os', 'windows');
  const s = mountStagger('C', START);
  clip.text = '';
  await act(async () => key(s.handle(0), 'keydown', 'c', { ctrlKey: true }));
  assert.deepEqual(JSON.parse(clipboardEvent('copy').copied()), START);
  assert.equal(clip.text, '');
  cleanup();
  const touched = mountStagger('C', START, { touch: true });
  await act(async () => key(touched.t.q('.pu-value-row button'), 'keydown', 'c', { ctrlKey: true }));
  assert.deepEqual(JSON.parse(clipboardEvent('copy').copied()), START);
});

test('the menu copies the stagger as text, and pastes one or an easing for its pace; a clipboard with neither changes nothing', async () => {
  const s = mountStagger('C', { ...START, order: 'middle', most: 0.3 });
  const choose = async (name: string): Promise<void> => {
    rightClick(s.bars());
    await act(async () => line(name).click());
  };
  await choose('Copy the stagger');
  assert.deepEqual(JSON.parse(clip.text), { ...START, order: 'middle', most: 0.3 });
  assert.equal(said(), 'Copied');
  clip.text = '{"gap":0.02,"order":"ends","pace":"out"}';
  await choose('Paste the stagger');
  assert.deepEqual(s.probe.commits.map((c) => c.value), [{ gap: 0.02, order: 'ends', pace: 'out' }]);
  assert.match(s.probe.commits[0]!.gesture, /^menu:/);
  clip.text = 'linear';
  await choose('Paste the stagger');
  assert.equal(s.probe.value().pace, 'linear');
  clip.text = '{"gap":"a word"}';
  await choose('Paste the stagger');
  assert.deepEqual([s.probe.commits.length, said()], [2, 'No stagger to paste']);
});

test('copied right after a change the application has not applied yet, held for it, it is the change', async () => {
  within.held = true;
  try {
    const s = mountStagger('CL', START);
    await act(async () => s.order('Ends').click());
    assert.equal(s.probe.value().order, 'forward', 'not applied');
    rightClick(s.bars());
    await act(async () => line('Copy the stagger').click());
    assert.deepEqual(JSON.parse(clip.text), { ...START, order: 'ends' });
  } finally {
    within.held = false;
  }
});

test('a finger held on a control is that control’s: one menu on the square, on the bars and on the gap, none on the strip, the order and the button', async () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const s = mountStagger('C', { ...START, order: 'random' }, { touch: true });
    const menus = (): string[] => [...dom.document.querySelectorAll('[role="menu"]')].map((el) => el.getAttribute('aria-label')!);
    const held: [Element, string[]][] = [
      [s.bars(), ['Stagger menu']],
      [s.square(), ['Start over the pieces menu']],
      [s.t.q('.pu-value-row__name'), ['Gap menu']],
      [s.picks()[1]!, []],
      [s.t.q('.pu-easelibrary__all'), []],
      [s.order('Ends'), []],
      [s.again()!, []],
      [s.t.q('.pu-staggerpad__read'), ['Stagger menu']],
    ];
    for (const [el, names] of held) {
      await act(async () => pointer(el, 'pointerdown', 60, { y: 60, pointerType: 'touch' }));
      await act(async () => mock.timers.tick(600));
      assert.deepEqual(menus(), names, el.className as string);
      await act(async () => pointer(el, 'pointerup', 60, { y: 60, pointerType: 'touch' }));
      if (names.length) await act(async () => key(dom.document.activeElement!, 'keydown', 'Escape'));
      await act(async () => mock.timers.tick(600));
      assert.deepEqual(menus(), []);
    }
    assert.equal(s.probe.inputs.length + s.probe.commits.length, 0);
  } finally {
    mock.timers.reset();
  }
});

test('wherever the pad stands, a finger held on its bars or its words opens the stagger’s menu', async () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const lines = ['Even', 'Slowing', 'Quickening', 'Library…', 'Order', 'Copy the stagger', 'Paste the stagger'];
    for (const [place, round] of Object.entries(PLACES))
      for (const part of ['.pu-staggerpad__bars', '.pu-staggerpad__title', '.pu-staggerpad__read']) {
        const s = mountStagger('C', START, { round });
        await act(async () => pointer(s.t.q(part), 'pointerdown', 60, { y: 15, pointerType: 'touch' }));
        await act(async () => mock.timers.tick(600));
        const heard = [...dom.document.querySelectorAll('[role="menu"] .pu-menu__word')].map((el) => el.textContent!);
        assert.deepEqual(place === 'in a row' ? heard.filter((word) => lines.includes(word)) : heard, place.includes('provider') ? [...lines, 'Pin it'] : lines, `${place}, ${part}`);
        assert.equal(s.probe.inputs.length + s.probe.commits.length, 0);
        cleanup();
      }
  } finally {
    mock.timers.reset();
  }
});

test('several staggers at once: nothing of the one given is drawn, the order and the gap say so, and a change sets them all', async () => {
  const s = mountStagger('C', { ...START, order: 'random', seed: 2 }, { mixed: true, count: 12 });
  assert.equal(s.options().length, 0);
  assert.ok(s.t.q('.pu-staggerpad__starts').hidden, 'no bars, and no room for them');
  // In their place the word, over the order it is said of: a reader hears it of the order.
  const [word, order] = [s.t.q('.pu-staggerpad__mixed'), s.t.q('.pu-segmented__track')];
  assert.deepEqual([word.textContent, word.getAttribute('aria-hidden'), dom.document.getElementById(order.getAttribute('aria-describedby')!)!.textContent], ['Mixed', 'true', 'Mixed']);
  assert.ok(word.nextElementSibling!.contains(order));
  assert.equal(s.curve(), '');
  assert.equal(s.read(), '12 pieces');
  assert.ok(s.again() === null);
  assert.deepEqual([s.gap().value, s.gap().placeholder], ['', 'Mixed']);
  assert.equal(s.t.host.querySelectorAll('.pu-segmented__segment[aria-checked="true"], .pu-easelibrary__pick[aria-pressed="true"]').length, 0);
  assert.deepEqual([s.root().hasAttribute('data-mixed'), s.root().hasAttribute('data-order')], [true, false]);
  // A curve tried on is the application's to draw: which of them would it begin from?
  fire(s.picks()[1]!, new dom.PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse', pointerId: 1 }));
  assert.equal(s.probe.inputs.length, 1);
  assert.deepEqual([s.curve(), s.root().hasAttribute('data-order'), s.read()], ['', false, '12 pieces']);
  fire(s.picks()[1]!, new dom.PointerEvent('pointerout', { bubbles: true, pointerType: 'mouse', pointerId: 1, relatedTarget: dom.document.body }));
  // Its menu ticks none, says so beside Order, and has nothing to copy; nor have the keys.
  rightClick(s.t.q('.pu-staggerpad__read'));
  assert.ok(line('Order').textContent!.includes('Mixed'));
  assert.equal(line('Copy the stagger').getAttribute('aria-disabled'), 'true');
  await act(async () => line('Order').click());
  assert.equal(dom.document.querySelectorAll('[role="menuitemcheckbox"][aria-checked="true"]').length, 0);
  await act(async () => key(dom.document.activeElement!, 'keydown', 'Escape'));
  await act(async () => key(dom.document.activeElement!, 'keydown', 'Escape'));
  dom.document.documentElement.setAttribute('data-os', 'mac');
  await act(async () => key(s.order('Random'), 'keydown', 'c', { metaKey: true }));
  assert.equal(clipboardEvent('copy').copied(), '');
  // Also to the order the one given has already.
  await act(async () => s.order('Random').click());
  assert.deepEqual(s.probe.commits.map((c) => c.value), [{ ...START, order: 'random', seed: 2 }]);
  await drag(s.bars(), [[100, 20], [130, 20]]);
  await press(s.bars(), 'ArrowRight');
  assert.equal(s.probe.commits.length, 1);
  assert.equal(s.bars().tabIndex, -1, 'with nothing to choose in them the bars are no stop of the keyboard’s');
  assert.equal(mountStagger('C', START).t.host.querySelectorAll('.pu-staggerpad__mixed').length, 0, 'one alone has no such word');
});

test('a gap still being typed is kept once, before the bars tell anything: as a tick is pulled, which then begins from it, and by a press on one; not by a finger’s drag that takes no tick', async (t) => {
  holdsWait(t);
  const s = mountStagger('C', { ...START, gap: 0.01, pace: 'linear' }, { count: 60, each: 0.6 });
  await act(async () => s.gap().focus());
  await typeInto(s.gap(), '0.02');
  // Past the last start there is no tick in reach.
  const finger = { pointerType: 'touch', pointerId: 2 };
  await drag(s.bars(), [[290, 40], [270, 40], [240, 40]], { ...finger, release: false });
  await act(async () => pointer(s.bars(), 'pointercancel', 240, { y: 40, ...finger }));
  assert.deepEqual([s.probe.commits.length, s.gap().value], [0, '0.02'], 'the letters are still in hand');
  await drag(s.bars(), [[70, 40], [76, 40]]);
  assert.deepEqual(s.probe.commits.map((c) => [c.value.gap, c.value.pace === 'linear', c.from.gap]), [[0.02, true, 0.01], [0.02, false, 0.02]]);
  await typeInto(s.gap(), '0.03');
  await drag(s.bars(), [[70, 40]]);
  assert.deepEqual(s.probe.commits.slice(2).map((c) => [c.value.gap, c.value.pace === c.from.pace]), [[0.03, true]], 'a press that pulls nothing keeps it too');
});

test('a number still being typed elsewhere is kept once as a bar is pulled, before the pad tells anything', async () => {
  const kept: [number, number][] = [];
  const beside = (page: ReactNode): ReactNode => h('div', null, h(Value, { label: 'Width', value: 10, step: 1, resetValue: 10, onCommit: (c) => void kept.push([c.value, s.probe.inputs.length]) }), page);
  const s = mountStagger('C', START, { round: beside });
  const field = s.t.q<HTMLInputElement>('.pu-value__input');
  await act(async () => field.focus());
  await typeInto(field, '24');
  await drag(s.bars(), [[100, 15], [110, 15], [118, 15]]);
  assert.deepEqual([kept, s.probe.commits.length, s.probe.inputs.length > 0], [[[24, 0]], 1, true]);
});

test('several staggers at once: a gap typed or put back sets them all, also to the one the given one has', async () => {
  const given = { ...START, gap: 0.04 };
  const s = mountStagger('C', given, { mixed: true });
  await act(async () => s.gap().focus());
  await act(async () => s.gap().blur());
  assert.equal(s.probe.commits.length, 0, 'nothing typed');
  await act(async () => s.gap().focus());
  await typeInto(s.gap(), '0.04');
  await act(async () => key(s.gap(), 'keydown', 'Enter'));
  await act(async () => void s.gapName().dispatchEvent(new dom.MouseEvent('dblclick', { bubbles: true })));
  assert.deepEqual(s.probe.commits.map((c) => [c.value, c.from, c.label]), [[given, given, 'Stagger'], [given, given, 'Gap reset']]);
  cleanup();
  const touched = mountStagger('C', given, { mixed: true, touch: true });
  await act(async () => touched.t.q('.pu-value-row').click());
  await act(async () => dom.document.querySelector<HTMLElement>('.pu-dial__reset')!.click());
  assert.deepEqual(touched.probe.commits.map((c) => [c.value, c.label]), [[given, 'Gap reset']]);
});

test('a stagger that becomes several while a bar of it is in hand: with no bars to measure by, the hand moves it no farther', async () => {
  const s = mountStagger('C', START);
  await drag(s.bars(), [[100, 15], [110, 15]], { release: false });
  const reached = s.probe.inputs.at(-1)!;
  s.set({ mixed: true });
  drawAt(s.bars(), 1, 0, 0);
  const told = s.probe.inputs.length;
  await act(async () => pointer(s.bars(), 'pointermove', 200, { y: 15 }));
  await act(async () => pointer(s.bars(), 'pointerup', 200, { y: 15 }));
  assert.equal(s.probe.inputs.length, told);
  assert.deepEqual(s.probe.commits.map((c) => c.value), [reached]);
});

test('disabled: no gesture anywhere, and why is said of the whole and shown once', async () => {
  const s = mountStagger('C', { ...START, order: 'random' }, { disabled: 'The layer is locked' });
  const told = (): number => s.probe.inputs.length + s.probe.commits.length + s.probe.cancels.length;
  assert.equal(dom.document.getElementById(s.root().getAttribute('aria-describedby')!)!.textContent, 'The layer is locked');
  await drag(s.bars(), [[100, 15], [140, 15]]);
  await press(s.bars(), 'ArrowRight');
  await drag(s.square(), [[86, 100], [120, 60]]);
  await act(async () => s.order('Ends').click());
  assert.ok(s.again()!.disabled || s.again()!.getAttribute('aria-disabled') === 'true');
  await act(async () => s.again()!.click());
  await drag(s.gapName(), [[10, 10], [60, 10]]);
  assert.ok(s.t.q('.pu-staggerpad__paces').hasAttribute('inert'));
  rightClick(s.bars());
  assert.equal(dom.document.querySelectorAll('[role="menu"]').length, 0);
  assert.equal(told(), 0);
  drawnIs(s, { ...START, order: 'random' }, 5);
  assert.deepEqual([s.bars().tabIndex, s.bars().getAttribute('aria-disabled'), s.bars().getAttribute('aria-describedby')], [0, 'true', s.root().getAttribute('aria-describedby')], 'reached, to hear why');
  cleanup();
  assert.equal(mountStagger('C', START, { disabled: true }).bars().tabIndex, -1, 'with no reason to hear, passed over');
});

test('two gestures at once: another control’s ends the one in hand as its own commit, and a curve only tried on is put back', async () => {
  const s = mountStagger('E', { ...START, pace: 'linear', gap: 0.1 });
  // Arrows held in the order, then a bar pressed and dragged.
  await act(async () => key(s.order('Reading'), 'keydown', 'ArrowRight'));
  await drag(s.bars(), [[100, 15], [90, 15], [84, 15]]);
  await act(async () => key(s.order('Backwards'), 'keyup', 'ArrowRight'));
  assert.equal(s.probe.commits.length, 2);
  assert.deepEqual([s.probe.commits[0]!.value.order, s.probe.commits[0]!.value.pace], ['backward', 'linear']);
  assert.deepEqual([s.probe.commits[1]!.from, s.probe.commits[1]!.value.order], [s.probe.commits[0]!.value, 'backward']);
  assert.equal(s.probe.cancels.length, 0);
  // A pace worn by the keyboard on the strip, then the gap scrubbed: the pace goes back first.
  const before = s.probe.value();
  await act(async () => s.picks()[2]!.focus());
  assert.equal(s.probe.value().pace, 'out');
  await drag(s.gapName(), [[10, 10], [40, 10]]);
  assert.equal(s.probe.cancels.length, 1);
  assert.equal(s.probe.commits.length, 3);
  assert.deepEqual(s.probe.commits[2]!.from, before);
  assert.equal(s.probe.commits[2]!.value.pace, before.pace);
});

test('keys pressed while a pointer has hold of a bar are left alone; the page going away in a drag is one cancel', async () => {
  const s = mountStagger('E', { ...START, pace: 'linear', gap: 0.1 });
  await drag(s.bars(), [[100, 15], [90, 15]], { release: false });
  const reached = s.probe.value();
  await press(s.bars(), 'ArrowRight', 2);
  await press(s.order('Reading'), 'ArrowRight');
  assert.deepEqual(s.probe.value(), reached);
  assert.equal(s.probe.commits.length, 0);
  s.t.unmount();
  assert.deepEqual([s.probe.commits.length, s.probe.cancels.length], [0, 1]);
});

test('a bar rested on says its piece and its start after 350 ms, not at a finger’s touch, and not once it is pressed', async () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const s = mountStagger('C', START);
    const tip = (): string | null => dom.document.querySelector('.pu-tooltip')?.textContent ?? null;
    const move = (y: number, pointerType = 'mouse', on = s): void => fire(on.bars(), new dom.PointerEvent('pointermove', { bubbles: true, pointerType, pointerId: 1, clientX: 60, clientY: y }));
    move(15);
    assert.ok(s.bar(2).hasAttribute('data-over'));
    act(() => mock.timers.tick(340));
    assert.equal(tip(), null);
    act(() => mock.timers.tick(20));
    assert.equal(tip(), 'Piece 3Starts at 0.06 s');
    // On along the bars it says the next one at once.
    move(21);
    assert.equal(tip(), 'Piece 4Starts at 0.12 s');
    await drag(s.bars(), [[60, 21]]);
    assert.equal(tip(), null);
    move(15);
    act(() => mock.timers.tick(400));
    assert.equal(tip(), null, 'nor again until the pointer has left');
    fire(s.bars(), new dom.PointerEvent('pointerout', { bubbles: true, pointerType: 'mouse', pointerId: 1, relatedTarget: dom.document.body }));
    assert.equal(s.t.host.querySelectorAll('[data-over]').length, 0);
    move(15, 'touch');
    act(() => mock.timers.tick(400));
    assert.equal(tip(), null);
    move(15);
    act(() => mock.timers.tick(400));
    assert.equal(tip(), 'Piece 3Starts at 0.06 s');
    cleanup();
    const off = mountStagger('C', START, { disabled: true });
    move(15, 'mouse', off);
    act(() => mock.timers.tick(400));
    assert.deepEqual([tip(), off.t.host.querySelectorAll('[data-over]').length], [null, 0], 'and off, none is named');
  } finally {
    mock.timers.reset();
  }
});

test('past forty pieces the tick nearest across is the one, if it is near: pressed, dragged and walked as a bar is', async (t) => {
  holdsWait(t);
  const stagger: Stagger = { gap: 0.02, order: 'forward', pace: 'linear' };
  const s = mountStagger('C', stagger, { count: 61, each: 0.3 });
  // 1.2 s of spread over 1.5 s of 300 px: 4 px a piece.
  await drag(s.bars(), [[121, 8]]);
  assert.ok(s.options()[0]!.getAttribute('aria-label')!.startsWith('Piece 31,'));
  assert.ok(s.bar(30).hasAttribute('data-chosen'));
  await drag(s.bars(), [[121, 8], [115, 8], [101, 8]]);
  const c = s.probe.commits[0]!;
  near(staggerStarts(c.value, 61)[30]!, 0.6 - 20 / 200, 0.003);
  for (const x of model(c.value, 61, 0.3).starts) assert.ok(readTicks(s.root()).some((at) => Math.abs(at - x * 300) < 1));
  await press(s.bars(), 'ArrowDown');
  assert.ok(s.options()[0]!.getAttribute('aria-label')!.startsWith('Piece 32,'));
  assert.equal(s.options()[0]!.getAttribute('aria-posinset'), '32');
  // Far to the right of the last tick, at 240 px, there is none to take: a drag there is nobody's, and a press lets the
  // chosen one go. Eighteen pixels are near enough for a finger, and not for a mouse.
  await drag(s.bars(), [[290, 8], [270, 8]]);
  assert.equal(s.probe.commits.length, 1);
  assert.ok(s.options()[0]!.getAttribute('aria-label')!.startsWith('Piece 32,'));
  const chosen = (): number => s.t.host.querySelectorAll('.pu-staggerpad__bar[data-chosen]').length;
  await drag(s.bars(), [[290, 8]]);
  assert.deepEqual([chosen(), s.bars().getAttribute('aria-activedescendant')], [0, null]);
  await drag(s.bars(), [[258, 8]]);
  assert.equal(chosen(), 0);
  await drag(s.bars(), [[258, 8]], { pointerType: 'touch' });
  assert.ok(s.options()[0]!.getAttribute('aria-label')!.startsWith('Piece 61,'));
  assert.equal(chosen(), 1);
  // Nor is it near enough for a finger at 44.
  await drag(s.bars(), [[284, 8]], { pointerType: 'touch' });
  assert.equal(chosen(), 0);
});

test('every number is written in the page’s own figures: the line of words, each piece’s start, and the tag on the one in hand', async () => {
  dom.document.documentElement.setAttribute('lang', 'de');
  try {
    const s = mountStagger('C', { ...START, pace: 'linear' });
    assert.equal(s.read(), 'Spread 0,20 s · 5 pieces');
    assert.equal(s.options()[1]!.getAttribute('aria-label'), 'Piece 2, starts at 0,05 seconds');
    await press(s.bars(), 'ArrowDown', 1);
    await act(async () => key(s.bars(), 'keydown', 'ArrowRight'));
    assert.equal(s.t.q('.pu-staggerpad__tag').textContent, '0,08 s');
    await act(async () => key(s.bars(), 'keyup', 'ArrowRight'));
    assert.match(said(), /^Piece 2, starts at 0,08 seconds\. Stagger, 5 pieces over 0,20 seconds/);
  } finally {
    cleanup();
    dom.document.documentElement.removeAttribute('lang');
  }
});

test('a ref given is called as the pad comes and as it goes, not at its drawings', async () => {
  const calls: boolean[] = [];
  const s = mountStagger('C', START, { ref: (el: HTMLDivElement | null) => void calls.push(el !== null) });
  await act(async () => s.order('Ends').click());
  s.set({ count: 7 });
  assert.deepEqual(calls, [true]);
  s.t.unmount();
  assert.deepEqual(calls, [true, false]);
});

test('no pieces, one piece, no gap, and a count that is no number: drawn, and nothing to drag', async () => {
  for (const [count, words] of [[0, '0 pieces'], [1, '1 piece'], [Number.NaN, '0 pieces'], [2.9, '2 pieces']] as const) {
    const s = mountStagger('C', START, { count });
    assert.ok(s.read()!.endsWith(words), s.read()!);
    assert.equal(s.options().length, Math.floor(count) || 0);
    await drag(s.bars(), [[100, 3], [130, 3]]);
    assert.equal(s.probe.inputs.length, 0);
    cleanup();
  }
  const s = mountStagger('C', { ...START, gap: 0 });
  assert.deepEqual(readBars(s.root()).starts, [0, 0, 0, 0, 0]);
  await drag(s.bars(), [[100, 15], [130, 15]]);
  await press(s.bars(), 'ArrowRight');
  assert.equal(s.probe.inputs.length + s.probe.commits.length, 0);
});

test('under a finger the gap’s row says the spread, its Dial too, and the Dial’s menu has the pace and the order', async () => {
  const s = mountStagger('C', START, { touch: true });
  const row = s.t.q('.pu-value-row');
  assert.ok(row.hasAttribute('data-dial'));
  assert.equal(row.querySelector('.pu-value-row__about')!.textContent, 'Spread 0.20 s · 5 pieces');
  await act(async () => row.click());
  const sheet = dom.document.querySelector('.pu-sheet')!;
  assert.ok(sheet.textContent!.includes('Spread 0.20 s · 5 pieces'));
  const ruler = sheet.querySelector('.pu-dial__ruler')!;
  await act(async () => key(ruler, 'keydown', 'ArrowRight'));
  assert.ok(sheet.textContent!.includes('Spread 0.22 s · 5 pieces'), 'it follows the Dial');
  drawnIs(s, s.probe.inputs.at(-1)!, 5);
  await act(async () => key(ruler, 'keyup', 'ArrowRight'));
  assert.equal(s.probe.commits.length, 1);
  // The Dial's menu, held for on its number, carries what the row has no room for.
  rightClick(sheet.querySelector('.pu-dial__figure')!);
  assert.ok(line('Order') !== undefined && line('Slowing') !== undefined);
  await act(async () => line('Quickening').click());
  assert.equal(s.probe.commits[1]!.value.pace, 'out');
});

test('a finger on the bars: its tag stands clear of it, and held still it opens the menu and lets the bar go', async () => {
  const s = mountStagger('C', { ...START, pace: 'linear' }, { touch: true });
  await drag(s.bars(), [[100, 15], [120, 15], [130, 15]], { release: false, pointerType: 'touch' });
  assert.ok(s.tag()!.hasAttribute('data-finger'));
  await act(async () => pointer(s.bars(), 'pointerup', 130, { y: 15, pointerType: 'touch' }));
  assert.equal(s.probe.commits.length, 1);
  await drag(s.bars(), [[100, 15], [120, 15]], { release: false });
  assert.equal(s.tag()!.hasAttribute('data-finger'), false);
  await act(async () => pointer(s.bars(), 'pointerup', 120, { y: 15 }));
  const told = s.probe.inputs.length;
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    await act(async () => pointer(s.bars(), 'pointerdown', 100, { y: 15, pointerType: 'touch' }));
    await act(async () => mock.timers.tick(600));
    assert.equal(dom.document.querySelectorAll('[role="menu"]').length, 1);
    for (const x of [85, 70, 50]) await act(async () => pointer(s.bars(), 'pointermove', x, { y: 15, pointerType: 'touch' }));
    await frame();
    await act(async () => pointer(s.bars(), 'pointerup', 50, { y: 15, pointerType: 'touch' }));
  } finally {
    mock.timers.reset();
  }
  assert.ok(s.tag() === null);
  assert.deepEqual([s.probe.inputs.length, s.probe.commits.length, s.probe.cancels.length], [told, 2, 0]);
});

test('a bar’s commit the application refuses is not said, nor its piece with the change after it', async () => {
  let takes = false;
  const s = mountStagger('C', { ...START, pace: 'linear' }, { onCommit: () => (takes ? undefined : false) as unknown as void });
  const before = said();
  await drag(s.bars(), [[100, 15], [106, 15]]);
  assert.equal(said(), before);
  takes = true;
  await act(async () => s.order('Ends').click());
  assert.equal(said(), 'Stagger, 5 pieces over 0.10 seconds, from the ends, even');
  // A piece is said with its own commit, and with that one only.
  await drag(s.bars(), [[100, 9], [106, 9]]);
  assert.match(said(), /^Piece 2, starts at/);
  await act(async () => s.order('Backwards').click());
  assert.match(said(), /^Stagger, 5 pieces/);
});

test('an arrow still held as a curve is tried on, and let go after: its piece is not said with the change that follows', async () => {
  const s = mountStagger('C', { gap: 0.2, order: 'forward', pace: 'linear' });
  const pick = (type: 'pointerover' | 'pointerout'): Promise<void> =>
    act(async () => void s.picks()[1]!.dispatchEvent(new dom.PointerEvent(type, { bubbles: true, pointerType: 'mouse', pointerId: 1, relatedTarget: dom.document.body })));
  await press(s.bars(), 'ArrowDown', 1);
  await press(s.bars(), 'ArrowRight', 0, {}, false);
  await pick('pointerover');
  assert.equal(s.probe.commits.length, 1, 'the arrow’s own, ended by the curve');
  await act(async () => key(s.bars(), 'keyup', 'ArrowRight'));
  await pick('pointerout');
  await act(async () => s.order('Middle').click());
  assert.equal(s.probe.commits.length, 2);
  assert.match(said(), /^Stagger, 5 pieces/);
});

test('a finger that lands on another bar changes nothing of the one a mouse has: that one is moved, chosen and said', async (t) => {
  holdsWait(t);
  const s = mountStagger('C', { ...START, pace: 'linear' });
  const mouse = (type: string, x: number): Promise<void> =>
    act(async () => {
      pointer(s.bars(), type, x, { y: 9 });
      await frame();
    });
  const tap = async (): Promise<void> => {
    for (const type of ['pointerdown', 'pointerup']) await act(async () => pointer(s.bars(), type, 200, { y: 21, pointerType: 'touch', pointerId: 9 }));
  };
  // On the fourth piece, before the mouse has moved the second and while it does.
  await mouse('pointerdown', 100);
  await tap();
  await mouse('pointermove', 106);
  await tap();
  await mouse('pointermove', 112);
  const reached = s.probe.inputs.at(-1)!;
  near(staggerStarts(reached, 5)[1]!, 0.05 + 12 * (0.8 / 300), 0.001);
  await mouse('pointerup', 112);
  assert.deepEqual([s.probe.commits.map((c) => c.value), s.probe.cancels.length], [[reached], 0]);
  assert.match(said(), /^Piece 2, starts at 0.08 seconds/);
  assert.deepEqual([s.bar(1).hasAttribute('data-chosen'), s.bar(3).hasAttribute('data-chosen')], [true, false]);
});

test('a held arrow is one commit as soon as another piece is chosen, or the focus goes; the keys begin from what was left', async () => {
  const s = mountStagger('C', { gap: 0.2, order: 'forward', pace: 'linear' });
  const start = (stagger: Stagger, piece: number): number => staggerStarts(stagger, 5)[piece]!;
  const down = (name: string, more: object = {}): Promise<void> => act(async () => key(s.bars(), 'keydown', name, more));
  await act(async () => s.bars().focus());
  await press(s.bars(), 'ArrowDown');
  await down('ArrowRight');
  await down('ArrowDown');
  assert.equal(s.probe.commits.length, 1);
  assert.match(said(), /^Piece 2, starts at 0.23 seconds/);
  assert.ok(s.tag() === null);
  assert.ok(s.bar(2).hasAttribute('data-chosen'));
  // The arrow still down belongs to the piece before.
  await down('ArrowRight', { repeat: true });
  await act(async () => key(s.bars(), 'keyup', 'ArrowRight'));
  assert.deepEqual([s.probe.inputs.length, s.probe.commits.length], [1, 1]);
  await down('ArrowRight');
  await act(async () => s.bars().blur());
  assert.equal(s.probe.commits.length, 2);
  await act(async () => key(s.bars(), 'keyup', 'ArrowRight'));
  assert.equal(s.probe.commits.length, 2);
  // Two presses before the page has drawn the first.
  const from = start(s.probe.value(), 2);
  await act(async () => {
    for (let i = 0; i < 2; i += 1) {
      key(s.bars(), 'keydown', 'ArrowRight');
      key(s.bars(), 'keyup', 'ArrowRight');
    }
  });
  assert.equal(s.probe.commits.length, 4);
  near(start(s.probe.value(), 2), from + 2 / 30, 0.002);
  // An arrow with ⌘ or ⌃ is the page's.
  const told = s.probe.inputs.length;
  for (const more of [{ metaKey: true }, { ctrlKey: true }]) {
    const heard: boolean[] = [];
    const page = (event: Event): void => void heard.push(event.defaultPrevented);
    dom.document.addEventListener('keydown', page);
    await down('ArrowRight', more);
    dom.document.removeEventListener('keydown', page);
    assert.deepEqual(heard, [false]);
  }
  assert.equal(s.probe.inputs.length, told);
});

test('the name of the chosen piece is shown at once to the keyboard, and Esc puts it away before anything else hears it', async () => {
  const s = mountStagger('C', START);
  const tip = (): string | null => dom.document.querySelector('.pu-tooltip')?.textContent ?? null;
  await act(async () => s.bars().focus());
  assert.equal(tip(), 'Piece 1Starts at 0.00 s');
  await press(s.bars(), 'ArrowDown');
  assert.match(tip()!, /^Piece 2/);
  const heard: boolean[] = [];
  const page = (event: Event): void => void heard.push(event.defaultPrevented);
  dom.document.addEventListener('keydown', page);
  await press(s.bars(), 'Escape');
  assert.equal(tip(), null);
  await press(s.bars(), 'Escape');
  dom.document.removeEventListener('keydown', page);
  assert.deepEqual(heard, [true, false], 'the next Esc is the page’s');
  assert.ok(s.bar(1).hasAttribute('data-chosen'));
});

test('pieces that take no time have a bar each: what its least width takes after the last start is kept at the right, as the gap changes too', async () => {
  const room = (s: Pad): string => s.t.q('.pu-staggerpad__starts').style.paddingInlineEnd;
  assert.equal(room(mountStagger('C', START, { each: 0 })), 'max(0px, 4px - 0%)');
  assert.equal(room(mountStagger('C', START, { each: 0, count: 60 })), 'max(0px, 1px - 0%)', 'a tick is a pixel');
  // Longer than the least, a bar ends at the edge by itself: START is spread over 0.4 s, and a piece takes 0.6.
  const s = mountStagger('C', START, { each: 0.6 });
  assert.equal(room(s), `max(0px, 4px - ${s.bar(4).style.width})`);
  const before = s.bar(4).style.width;
  await drag(s.gapName(), [[10, 10], [60, 10]], { release: false });
  assert.notEqual(s.bar(4).style.width, before);
  assert.equal(room(s), `max(0px, 4px - ${s.bar(4).style.width})`, 'while the hand is on the gap');
  await act(async () => pointer(s.gapName(), 'pointerup', 60, { y: 10 }));
  assert.equal(room(s), `max(0px, 4px - ${s.bar(4).style.width})`);
});

test('the line beside the gap has the room of the widest it can say, whatever the gap, the order and the count are', () => {
  for (const count of [0, 2, 12, 400, 3000]) {
    const rooms = new Set<string>();
    for (const gap of [0, 0.001, 0.085, 0.333, 0.5, 7.5])
      for (const order of ['forward', 'ends'] as const) {
        const s = mountStagger('C', { ...START, gap, order, seed: 1 }, { count });
        const line = s.t.q('.pu-staggerpad__read');
        const [says, room] = [line.textContent!, line.dataset.room!];
        assert.ok(says.length <= room.length, `${count} pieces ${gap} apart: "${says}" in the room of "${room}"`);
        // As exact as the gap up to ten seconds, and to the tenth from there.
        assert.match(says, /^Spread (\d\.\d{2,3}|\d{2,}\.\d) s · \d+ pieces?$/);
        if (gap <= GAP.max) rooms.add(room);
        cleanup();
      }
    assert.equal(rooms.size, 1, `one room for ${count} pieces, however far apart the row can set them`);
  }
  const several = mountStagger('C', START, { count: 12, mixed: true });
  assert.equal(several.t.q('.pu-staggerpad__read').dataset.room, '12 pieces');
});

test('a start is written to the hundredth of a second, and to the thousandth where a hundredth would say nothing of it', () => {
  const s = mountStagger('C', { gap: 0.004, order: 'forward', pace: 'linear' }, { count: 4 });
  assert.deepEqual(s.options().map((o) => o.getAttribute('aria-label')), ['Piece 1, starts at 0.00 seconds', 'Piece 2, starts at 0.004 seconds', 'Piece 3, starts at 0.008 seconds', 'Piece 4, starts at 0.01 seconds']);
});

test('fewer pieces than before: one that is none any more is not the chosen one', async () => {
  const s = mountStagger('C', START);
  await drag(s.bars(), [[100, 27]]);
  assert.equal(s.bars().getAttribute('aria-activedescendant'), s.options()[4]!.id);
  s.set({ count: 3 });
  assert.equal(s.bars().getAttribute('aria-activedescendant'), null);
  assert.equal(s.t.host.querySelectorAll('[aria-selected="true"]').length, 0);
  await press(s.bars(), 'ArrowDown');
  assert.equal(s.bars().getAttribute('aria-activedescendant'), s.options()[0]!.id);
});

test('a stagger the page sets is drawn at once, in the middle of a gesture too, which goes on from its own', async () => {
  const s = mountStagger('C', { ...START, pace: 'linear' });
  await act(async () => s.probe.set({ gap: 0.1, order: 'backward', pace: 'out' }));
  drawnIs(s, { gap: 0.1, order: 'backward', pace: 'out' }, 5);
  assert.equal(s.read(), 'Spread 0.40 s · 5 pieces');
  assert.equal(s.order('Backwards').getAttribute('aria-checked'), 'true');
  assert.equal(Number(s.gap().value), 0.1);
  await drag(s.bars(), [[100, 9], [90, 9]], { release: false });
  await act(async () => s.probe.set({ gap: 0.02, order: 'ends', pace: 'in' }));
  // Over the second the bars stood on as the one in hand was taken: 0.4 of spread and 0.6 of the last piece.
  const given = staggerStarts({ gap: 0.02, order: 'ends', pace: 'in' }, 5);
  readBars(s.root()).starts.forEach((at, i) => near(at, given[i]!, 1.1e-5));
  await act(async () => pointer(s.bars(), 'pointerup', 90, { y: 9 }));
  assert.equal(s.probe.commits.length, 1);
  same(s.probe.commits[0]!.from.order, 'backward');
});

test('server: every state is drawn whole without a page, and the browser takes it over without a word', async () => {
  const { renderToString } = await import('react-dom/server');
  const { hydrateRoot } = await import('react-dom/client');
  const { StaggerPad } = await import('./stagger-pad.ts');
  const errors: unknown[] = [];
  const had = console.error;
  console.error = (...a: unknown[]) => void errors.push(a);
  try {
    for (const more of [{}, { count: 60 }, { count: 0 }, { mixed: true }, { mixed: true, count: 400 }, { disabled: 'Locked' }, { disabled: true }, { each: 0.6 }, { value: { gap: 0.02, order: 'random', pace: 'spring(0.6, 0.3)', seed: 4 } as Stagger }]) {
      const part = h(StaggerPad, { value: START, count: 5, onCommit: () => {}, ...more });
      const html = renderToString(part);
      assert.ok(html.includes('padding-inline-end:max('), 'the room of the last bar’s least width too');
      const host = dom.document.createElement('div');
      host.innerHTML = html;
      dom.document.body.append(host);
      if (!('mixed' in more) && (more.count ?? 5) === 5) drawnIs({ root: () => host.querySelector('.pu-staggerpad')! } as unknown as Pad, more.value ?? START, 5);
      const root = await act(async () => hydrateRoot(host, part, { onRecoverableError: (e) => errors.push(e) }));
      act(() => root.unmount());
      host.remove();
    }
  } finally {
    console.error = had;
  }
  assert.deepEqual(errors, []);
});

test('the easings a team keeps are on a shelf of its whole library, by the team’s name, and a pace of theirs is called by its name', async () => {
  const brand = 'cubic-bezier(0.3, 0, 0.1, 1)';
  const s = mountStagger('C', { ...START, pace: 'out' }, { house: [{ name: 'Brand', ease: brand }], houseName: 'Studio' });
  await act(async () => s.t.q<HTMLButtonElement>('.pu-easelibrary__all').click());
  await act(async () => [...dom.document.querySelectorAll<HTMLElement>('.pu-easelibrary__shelf')].find((one) => one.textContent === 'Studio')!.click());
  await act(async () => dom.document.querySelector<HTMLElement>('.pu-easelibrary__option')!.click());
  assert.equal(s.probe.commits.at(-1)!.value.pace, brand);
  assert.match(said(), /, brand$/);
  const all = (more: { ownInAll?: boolean }): string | null => {
    cleanup();
    return mountStagger('C', START, { house: [{ name: 'Brand', ease: brand }], ...more }).t.q('.pu-easelibrary__all').textContent;
  };
  assert.deepEqual([all({}), all({ ownInAll: true })], ['All 58', 'All 59']);
});

test('an application’s own paces and the ones it allows: on their shelf and called by their names, and nothing else is offered', async () => {
  const own = [{ name: 'Brand', ease: 'cubic-bezier(0.3, 0, 0.1, 1)' }];
  const allows = (ease: Ease): boolean => ease !== 'in' && !ease.startsWith('steps');
  const s = mountStagger('C', { ...START, pace: 'out' }, { own, allows });
  assert.deepEqual(s.picks().map((el) => el.getAttribute('aria-label')), ['Even', 'Quickening']);
  assert.equal(s.t.q('.pu-easelibrary__all').textContent, 'All 53');
  rightClick(s.square());
  assert.deepEqual([line('Slowing'), line('Even').textContent], [undefined, 'Even']);
  await act(async () => key(dom.document.activeElement!, 'keydown', 'Escape'));
  await act(async () => s.t.q<HTMLButtonElement>('.pu-easelibrary__all').click());
  await act(async () => [...dom.document.querySelectorAll<HTMLElement>('.pu-easelibrary__shelf')].at(-1)!.click());
  const rows = [...dom.document.querySelectorAll<HTMLElement>('.pu-easelibrary__option')];
  assert.deepEqual(rows.map((el) => el.querySelector('.pu-easelibrary__name')!.textContent), ['Brand']);
  await act(async () => rows[0]!.click());
  assert.equal(s.probe.commits.at(-1)!.value.pace, own[0]!.ease);
  assert.match(said(), /, brand$/);
  // Kept last, it stands in the strip under its own name.
  assert.deepEqual(s.picks().map((el) => el.getAttribute('aria-label')), ['Even', 'Quickening', 'Brand']);
  const had = s.probe.commits.length;
  clip.text = '{"gap":0.02,"order":"middle","pace":"in"}';
  rightClick(s.square());
  await act(async () => line('Paste the stagger').click());
  assert.deepEqual([s.probe.commits.length, said()], [had, 'No stagger to paste']);
});
