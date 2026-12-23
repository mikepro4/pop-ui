// TurnHandle: a box of the application's own turned about a point, by the zones outside its corners, a finger's knob and the
// keys, under every kind of consumer.
import { dom, key, pointer } from './dom.test-helper.ts';
import { afterEach, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useState, type ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { frame, useTestClock, wait } from './clock.test-helper.ts';
import { fakeResize } from './frame.test-helper.ts';
import { areaOf, composed, down, FITTED, FRAME, layArea, move, onPage, press, rest, said, up } from './canvas.test-helper.ts';
import type { Box, Point } from './canvas-math.ts';
import { CanvasView } from './canvas-view.ts';
import { holds, inHold, judge, judgeTwo, newProbe, PLAIN_CONSUMERS, settle, useConsumer, within, type Consumer, type Probe } from './consumers.test-helper.ts';
import { at, box, boxSeen, FINGER, pull, readout, round } from './selection.test-helper.ts';
import { cleanup, mount } from './render.test-helper.ts';
import { TurnHandle, type TurnHandleProps } from './turn-handle.ts';

// What the stylesheet says of the turning arrow, until it is drawn.
const root = dom.document.documentElement;
root.style.setProperty('--pu-cursor-turn-se', 'alias');

useTestClock();
let laid: ReturnType<typeof layArea>;
let resize: ReturnType<typeof fakeResize>;
beforeEach(() => {
  resize = fakeResize();
  laid = layArea();
  dom.document.documentElement.setAttribute('data-os', 'mac');
});
afterEach(() => {
  cleanup();
  within.held = false;
  laid.undo();
  resize.undo();
  dom.document.querySelector('[data-pop-ui-announcer]')?.remove();
});

type Shown = Partial<TurnHandleProps>;
type Turned = { probe: Probe<number>; cancels: [gesture: string, back: number][]; labels: (string | undefined)[]; drawn: number; show(props: Shown): void };
const BOX = box(800, 200, 400, 300);
const MIDDLE = at(1000, 350);
/** Just outside its bottom right corner, and the same place so far round it. */
const ZONE = at(1221, 521);
const gone = (degrees: number, about: Point = MIDDLE): Point => round(about, ZONE, degrees);

function mountTurn(consumer: Consumer, start = 0, props: Shown = {}, more: { touch?: boolean; beside?: ReactNode } = {}): Turned {
  dom.document.documentElement.setAttribute('data-os', 'mac');
  const probe = newProbe<number>(consumer, start);
  const out: Turned = { probe, cancels: [], labels: [], drawn: 0, show: () => {} };
  function Page(): ReactNode {
    out.drawn += 1;
    const c = useConsumer(probe);
    const [own, setOwn] = useState(props);
    out.show = (next) => act(() => setOwn((was) => ({ ...was, ...next })));
    const shown: Box = { ...BOX, turn: c.value };
    const handle = h(TurnHandle, {
      box: shown,
      ...own,
      onInput: c.onInput,
      onCommit(commit) {
        out.labels.push(commit.label);
        return c.onCommit(commit) as void;
      },
      onCancel(gesture, back) {
        out.cancels.push([gesture, back]);
        c.onCancel(back);
      },
    });
    return h('div', more.touch ? { 'data-density': 'touch' } : {}, inHold(h(CanvasView, { frame: FRAME, view: { zoom: 0.5 / FITTED, x: 0.5, y: 0.5 }, children: [h('div', { key: 1 }, handle), h('div', { key: 2 }, more.beside)] })));
  }
  mount(h(Page));
  return out;
}
const its = (): Box => boxSeen(dom.document.querySelector<HTMLElement>('.pu-turn')!)!;
const knob = (): HTMLElement => dom.document.querySelector<HTMLElement>('[role="slider"]')!;
const cursor = (): string | null => areaOf().getAttribute('data-pu-cursor');
const TURN_KEYS = { altKey: true, metaKey: true };
const twice = (place: Point): Promise<void> => {
  const { x, y } = onPage(place);
  return act(async () => void areaOf().dispatchEvent(new dom.MouseEvent('dblclick', { clientX: x, clientY: y, bubbles: true } as never) as unknown as Event));
};

type Case = { gesture: string; start?: number; touch?: boolean; cancelled?: boolean; reference?: number; run(t: Turned): Promise<void> };
const CASES: Case[] = [
  { gesture: 'a quarter of a turn', reference: 90, run: (t) => pull(t, [ZONE, gone(30), gone(60), gone(90)]) },
  { gesture: 'the other way, in steps of 15', start: 20, reference: -30, run: (t) => pull(t, [round(MIDDLE, ZONE, 20), gone(-10), gone(-28)], { shiftKey: true }) },
  { gesture: 'more than a whole turn', start: 350, reference: 380, run: (t) => pull(t, [gone(350), gone(365), gone(380)]) },
  { gesture: 'by the knob', touch: true, reference: 40, run: (t) => pull(t, [at(1000, 152), round(MIDDLE, at(1000, 152), 20), round(MIDDLE, at(1000, 152), 40)], FINGER) },
  { gesture: '⌥ ⌘ ↑ on the picture', reference: 1, run: () => press(areaOf(), 'ArrowUp', TURN_KEYS) },
  { gesture: '⌥ ⇧ ⌘ ↓ on the picture', start: 10, reference: -5, run: () => press(areaOf(), 'ArrowDown', { ...TURN_KEYS, shiftKey: true }) },
  { gesture: 'a zone pressed twice', start: 47.5, reference: 0, run: () => twice(gone(47.5)) },
  {
    gesture: 'then Esc',
    cancelled: true,
    async run(t) {
      await pull(t, [ZONE, gone(30), gone(60)], { release: false });
      await act(async () => key(dom.document.body, 'keydown', 'Escape'));
      await up(onPage(gone(60)));
    },
  },
];
for (const held of [false, true])
  for (const c of CASES)
    for (const consumer of PLAIN_CONSUMERS)
      test(`TurnHandle${held ? ', inside <HoldCommits>' : ''}, ${c.gesture}, under ${consumer}`, async () => {
        within.held = held;
        const t = mountTurn(consumer, c.start ?? 0, {}, { touch: c.touch ?? false });
        await c.run(t);
        await settle(t.probe);
        assert.equal(t.cancels.length, c.cancelled ? 1 : 0);
        holds(await judge(t.probe, { cancelled: Boolean(c.cancelled), reference: c.reference }), c.gesture);
        assert.deepEqual(t.labels, c.cancelled ? [] : ['Turn']);
        assert.equal(readout(), '', 'the angle is seen only while it turns');
      });

for (const consumer of ['CL', 'L'] as const)
  test(`TurnHandle, inside <HoldCommits>, under ${consumer} (late): turned, then at once again: the second begins where the first ended`, async () => {
    within.held = true;
    const t = mountTurn(consumer);
    await pull(t, [ZONE, gone(30)]);
    await pull(t, [gone(30), gone(50)]);
    holds(await judgeTwo(t.probe), consumer);
    assert.deepEqual(t.probe.commits.map((c) => c.value), [30, 50]);
  });

test('TurnHandle, inside <HoldCommits>, under CL (late): turned once round, 370° is not the 10° still given: a second turn goes on from it', async () => {
  within.held = true;
  const t = mountTurn('CL', 10);
  await pull(t, [gone(10), gone(130), gone(250), gone(370)]);
  await pull(t, [gone(10), gone(30)]);
  holds(await judgeTwo(t.probe), 'CL');
  assert.deepEqual(t.probe.commits.map((c) => c.value), [370, 390]);
});

test('the turning arrow is over its four zones only, and faces as they do once the box is turned', async () => {
  const t = mountTurn('E');
  const over = async (place: Point): Promise<string | null> => (await rest(onPage(place)), cursor());
  assert.deepEqual([await over(ZONE), await over(at(1221, 179)), await over(at(779, 179)), await over(at(779, 521))], ['turn-se', 'turn-ne', 'turn-nw', 'turn-sw']);
  assert.deepEqual([await over(at(1200, 500)), await over(MIDDLE), await over(at(1260, 560))], ['arrow', 'arrow', 'arrow'], 'not at the corner itself, on the box, or farther out');
  act(() => t.probe.set(45));
  await frame();
  assert.equal(await over(round(MIDDLE, at(1221, 179), 45)), 'turn-e');
  assert.match(root.style.getPropertyValue('--pu-cursor-turn-se'), /^url\("blob:.*, alias$/, 'and it is drawn by now');
});

test('the angle is under the box while it turns, with a minus that is seen, and said once at its end', async () => {
  const t = mountTurn('E');
  await down(onPage(ZONE));
  assert.equal(readout(), '');
  await move(onPage(gone(-8)));
  assert.equal(readout(), '−8°');
  await move(onPage(gone(-8.3)), { altKey: true });
  assert.equal(readout(), '−8.3°');
  await up(onPage(gone(-8.3)));
  await wait(60);
  assert.deepEqual([readout(), said(), t.probe.commits.length], ['', 'Turned to −8.3 degrees', 1]);
});

test('about a point of the application\'s the box goes round it, before the application answers and after', async () => {
  const pivot = at(800, 200);
  const t = mountTurn('C', 0, { pivot });
  await pull(t, [ZONE, gone(45, pivot), gone(90, pivot)], { release: false });
  // 400 by 300 turned about its top left corner: its middle goes from (1000, 350) to (650, 400).
  assert.deepEqual(its(), { x: 20 + 450 / 2, y: 30 + 250 / 2, w: 200, h: 150, turn: 90 });
  await up(onPage(gone(90, pivot)));
  assert.equal(t.probe.value(), 90);
  // The place is the application's: it gives the box where it has it.
  assert.deepEqual(its(), { x: 420, y: 130, w: 200, h: 150, turn: 90 });
});

test('the knob is a slider: its number and its limits as far as it has gone, its keys the plain arrows', async () => {
  const t = mountTurn('E', 200, {}, { touch: true });
  const says = (): (string | null)[] => ['aria-label', 'aria-valuenow', 'aria-valuemin', 'aria-valuemax', 'aria-valuetext'].map((name) => knob().getAttribute(name));
  assert.deepEqual(says(), ['Turn', '200', '-180', '200', '200°']);
  await act(async () => knob().focus());
  await press(knob(), 'ArrowRight');
  await press(knob(), 'ArrowDown', { shiftKey: true });
  assert.deepEqual([t.probe.value(), t.probe.commits.length], [186, 2]);
  await wait(60);
  assert.equal(said(), '', 'a slider says its own number');
  await press(knob(), 'ArrowUp', {}, false);
  await press(knob(), 'Escape');
  assert.deepEqual([t.probe.value(), t.cancels.length], [186, 1]);
  t.show({ label: 'Tilt' });
  assert.equal(says()[0], 'Tilt');
  await press(knob(), 'ArrowUp', TURN_KEYS);
  assert.equal(t.probe.commits.length, 2, 'with ⌥ ⌘ it is not its key');
});

test('its keys are the picture\'s, not a field\'s in it; ⌘ let go of, the keyboard gone, and any other key end a step', async () => {
  const t = mountTurn('E', 0, {}, { beside: h('input', { className: 'typed' }) });
  await press(dom.document.querySelector('.typed')!, 'ArrowUp', TURN_KEYS);
  assert.equal(t.probe.inputs.length, 0);
  // A Mac says nothing of an arrow let go of under ⌘: the next press is a step of its own.
  await press(areaOf(), 'ArrowUp', TURN_KEYS, false);
  await press(areaOf(), 'ArrowUp', TURN_KEYS, false);
  assert.deepEqual([t.probe.commits.map((c) => c.value), t.probe.value()], [[1], 2]);
  await act(async () => key(areaOf(), 'keyup', 'Meta', { altKey: true }));
  assert.deepEqual(t.probe.commits.map((c) => c.value), [1, 2]);
  await press(areaOf(), 'ArrowUp', TURN_KEYS, false);
  await act(async () => void areaOf().dispatchEvent(new dom.FocusEvent('focusout', { bubbles: true } as never) as unknown as Event));
  assert.equal(t.probe.commits.length, 3);
  // Held down since before, it starts nothing.
  await act(async () => key(areaOf(), 'keydown', 'ArrowUp', { ...TURN_KEYS, repeat: true }));
  assert.equal(t.probe.value(), 3);
  await press(areaOf(), 'ArrowUp', TURN_KEYS, false);
  await press(areaOf(), 'x', {}, false);
  assert.equal(t.probe.commits.length, 4);
});

test('what is still down after Esc turns nothing, and what a hand has the keys leave alone', async () => {
  const t = mountTurn('E');
  await press(areaOf(), 'ArrowUp', TURN_KEYS, false);
  assert.ok(composed(areaOf(), 'Escape') && t.cancels.length === 0, 'an input method has an Esc of its own');
  assert.equal(readout(), '1°');
  await press(areaOf(), 'Escape', {}, false);
  assert.deepEqual([t.probe.value(), t.cancels.length, readout()], [0, 1, '']);
  await act(async () => key(areaOf(), 'keydown', 'ArrowUp', { ...TURN_KEYS, repeat: true }));
  assert.deepEqual([t.probe.value(), readout()], [0, ''], 'nor does it take hold of it');
  await act(async () => key(areaOf(), 'keyup', 'ArrowUp', TURN_KEYS));
  await pull(t, [ZONE, gone(20)], { release: false });
  await press(areaOf(), 'ArrowUp', TURN_KEYS);
  assert.equal(t.probe.value(), 20);
  await move(onPage(gone(40)));
  await up(onPage(gone(40)));
  assert.deepEqual([t.probe.commits.map((c) => [c.from, c.value]), t.cancels.length], [[[0, 40]], 1]);
});

test('a press while the keys still have it: its corners are where they have left them', async () => {
  const t = mountTurn('C');
  await press(areaOf(), 'ArrowUp', { ...TURN_KEYS, shiftKey: true }, false);
  await pull(t, [gone(15), gone(45)]);
  assert.deepEqual(t.probe.commits.map((c) => [c.from, c.value]), [[0, 15], [15, 45]]);
});

test('disabled, or on a server, there is nothing of it; outside a CanvasView it says why', () => {
  const t = mountTurn('E', 0, { disabled: true });
  assert.ok(dom.document.querySelector('.pu-turn') === null);
  t.show({ disabled: false });
  assert.notEqual(dom.document.querySelectorAll('.pu-turn').length, 0);
  const props = { box: BOX, onInput() {}, onCommit() {} };
  assert.ok(!renderToString(h(CanvasView, { frame: FRAME, children: h(TurnHandle, props) })).includes('pu-turn'));
  const warned: string[] = [];
  const before = console.warn;
  console.warn = (...words: unknown[]) => void warned.push(words.join(' '));
  try {
    assert.equal(mount(h(TurnHandle, props)).host.innerHTML, '');
  } finally {
    console.warn = before;
  }
  assert.match(warned.join(), /inside a CanvasView/);
});

test('somebody else turns it, or it is taken away, while a hand has it: given back, once', async () => {
  const t = mountTurn('E');
  await pull(t, [ZONE, gone(20), gone(40)], { release: false });
  act(() => t.probe.set(-90));
  assert.deepEqual(t.cancels.map(([, back]) => back), [-90], 'back is what the other has made of it: nothing is taken from them');
  await move(onPage(gone(60)));
  await up(onPage(gone(60)));
  assert.deepEqual([t.probe.value(), t.probe.commits.length], [-90, 0]);
  await pull(t, [gone(-90), gone(-60)], { release: false });
  t.show({ disabled: true });
  assert.deepEqual([t.cancels.length, t.probe.commits.length, t.probe.value()], [2, 0, -90]);
});

test('thirty moves are two drawings at most, and none while the hand moves', async () => {
  const t = mountTurn('C');
  await pull(t, [ZONE, gone(3)], { release: false });
  const [before, asked] = [t.drawn, laid.asked];
  for (let i = 1; i <= 30; i += 1) await move(onPage(gone(3 + 2 * i)));
  assert.deepEqual([t.drawn - before, laid.asked - asked, t.probe.inputs.length], [0, 0, 31]);
  await act(async () => pointer(areaOf(), 'pointerup', onPage(gone(63)).x, { y: onPage(gone(63)).y }));
  assert.ok(t.drawn - before <= 2);
  assert.equal(t.probe.commits.length, 1);
});
