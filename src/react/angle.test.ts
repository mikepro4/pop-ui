// Angle: the dial turns by how far the hand turns, the range it stays in, ⇧ and ⌥, what is typed, Esc, what a reader
// hears, its states, and how it stands in a row and under a finger.
import { dom, drawAt, hearEsc, implicitCapture, key, pointer, watchWindowListeners } from './dom.test-helper.ts';
import { frame, useTestClock } from './clock.test-helper.ts';
import { cleanup, mountTree } from './render.test-helper.ts';
import { afterEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h } from 'react';
import { Angle, type AngleProps } from './angle.ts';
import { typeInto } from './consumers.test-helper.ts';
import { dialOf, dotFrom, drag, escape, mountPart, press, round, twice, type Tree } from './numbers.test-helper.ts';
import { ValueRow } from './value-row.ts';

useTestClock();
afterEach(() => {
  cleanup();
  dom.document.documentElement.removeAttribute('data-density');
  mock.timers.reset();
});

const TURN = { label: 'Turn', resetValue: 0 } as const;
const needle = (t: Tree): string => t.q('.pu-angle__needle').style.transform;
const field = (t: Tree): HTMLInputElement => t.q<HTMLInputElement>('input');
const turned = (from: number, to: number): [number, number][] => Array.from({ length: 6 }, (_, i) => round(from + ((to - from) * (i + 1)) / 6) as [number, number]);

test('a press on the dial without travel changes nothing, wherever it lands', async () => {
  const { probe, t } = mountPart<number, AngleProps>(Angle, 'E', 30, TURN);
  await drag(dialOf(t), [round(200, 8)]);
  assert.deepEqual([probe.inputs.length, probe.commits.length, probe.cancels.length], [0, 0, 0]);
});

test('a quarter turn of the hand is +90 exactly: inputs, then one commit, and nothing jumps to the press', async () => {
  const { probe, t } = mountPart<number, AngleProps>(Angle, 'E', 10, TURN);
  await drag(dialOf(t), [round(200), ...turned(200, 290)]);
  assert.ok(probe.inputs[0]! < 30, `the first input is a small turn, not the press's place (${probe.inputs[0]})`);
  assert.equal(probe.commits.length, 1);
  const c = probe.commits[0]!;
  assert.deepEqual([c.value, c.from, c.label], [100, 10, 'Turn']);
  assert.match(c.gesture, /^drag:\d+$/);
  assert.equal(probe.inputs.at(-1), 100);
  assert.equal(needle(t), 'rotate(100deg)');
});

test('a whole circle of the hand is 360, and twice round 720, in free; back again is a cancel', async () => {
  const { probe, t } = mountPart<number, AngleProps>(Angle, 'C', 0, { ...TURN, range: 'free' });
  const circle = Array.from({ length: 24 }, (_, i) => round((i + 1) * 30));
  await drag(dialOf(t), [round(0), ...circle]);
  assert.equal(probe.commits[0]!.value, 720);
  await drag(dialOf(t), [round(0), round(40), round(0)]);
  assert.deepEqual([probe.commits.length, probe.cancels], [1, [720]]);
});

test('moves that come faster than the frames are all followed: a circle within one frame is a circle', async () => {
  const { probe, t } = mountPart<number, AngleProps>(Angle, 'C', 0, { ...TURN, range: 'free' });
  const dial = dialOf(t);
  await act(async () => pointer(dial, 'pointerdown', round(0)[0], { y: round(0)[1] }));
  await act(async () => {
    pointer(dial, 'pointermove', round(10)[0], { y: round(10)[1] });
    await frame();
  });
  await act(async () => {
    for (let a = 40; a <= 360; a += 40) pointer(dial, 'pointermove', round(a)[0], { y: round(a)[1] });
    await frame();
  });
  await act(async () => pointer(dial, 'pointerup', round(360)[0], { y: round(360)[1] }));
  assert.equal(probe.commits[0]!.value, 360);
});

test('a press at the very middle has no direction: the turn is measured from where the hand leaves it', async () => {
  const { probe, t } = mountPart<number, AngleProps>(Angle, 'C', 0, TURN);
  await drag(dialOf(t), [[9, 10], [12, 10], [20, 10], [40, 10]]);
  assert.deepEqual([probe.commits.length, probe.inputs.filter((v) => v !== 0).length], [0, 0]);
  await drag(dialOf(t), [[9, 10], [20, 10], round(30), round(60)]);
  assert.equal(probe.commits[0]!.value, 60);
});

test('each range at its ends: signed goes on from −180, full from 0, free counts on', async () => {
  for (const [range, from, by, to] of [
    ['signed', 170, 20, -170],
    ['full', 350, 20, 10],
    ['free', 350, 20, 370],
    ['signed', -170, -20, 170],
    ['full', 10, -20, 350],
  ] as const) {
    const { probe, t } = mountPart<number, AngleProps>(Angle, 'E', from, { ...TURN, range });
    await drag(dialOf(t), [round(0), ...turned(0, by)]);
    assert.equal(probe.commits[0]?.value, to, `${range}: ${from} turned by ${by}`);
    cleanup();
  }
});

test('⇧ during a turn gives multiples of 15 only, ⌥ a tenth of the turn', async () => {
  const { probe, t } = mountPart<number, AngleProps>(Angle, 'E', 7, TURN);
  const path = [round(0), ...turned(0, 80)];
  const dial = dialOf(t);
  await drag(dial, path, { keys: path.slice(1).map(() => ({ shiftKey: true })), release: false });
  assert.ok(dial.hasAttribute('data-snap'), 'the four marks show');
  await act(async () => pointer(dial, 'pointerup', path.at(-1)![0], { y: path.at(-1)![1], shiftKey: true }));
  assert.ok(probe.inputs.length > 2 && probe.inputs.every((v) => v % 15 === 0), String(probe.inputs));
  assert.equal(probe.commits[0]!.value, 90);
  assert.ok(!dial.hasAttribute('data-snap'), 'and go with the turn');
  await drag(dial, path, { keys: path.slice(1).map(() => ({ altKey: true })) });
  assert.equal(probe.commits[1]!.value, 98, 'eighty degrees of the hand are eight');
  await drag(dial, path, { keys: path.slice(1).map(() => ({ shiftKey: true })), release: false });
  await escape();
  assert.ok(!dial.hasAttribute('data-snap'), 'Esc too');
});

test('⌥ pressed in the middle of a turn goes on from where the value is, whichever way the hand has moved across', async () => {
  const { probe, t } = mountPart<number, AngleProps>(Angle, 'E', 0, TURN);
  // From the right, a quarter round to below the middle: the hand has gone 40 px back across, and the turn is 90.
  const path = [round(0), round(45), round(90), round(110), round(130)];
  await drag(dialOf(t), path, { keys: [{}, {}, { altKey: true }, { altKey: true }] });
  assert.deepEqual(probe.inputs, [45, 90, 92, 94]);
  assert.equal(probe.commits[0]!.value, 94);
});

test('⇧ with an arrow goes to the next multiple of 15, on the dial and in the field; ⌥ a tenth', async () => {
  const { probe, t } = mountPart<number, AngleProps>(Angle, 'E', 7, TURN);
  const dial = dialOf(t);
  const steps: [string, object, number][] = [
    ['ArrowUp', { shiftKey: true }, 15],
    ['ArrowUp', { shiftKey: true }, 30],
    ['ArrowRight', {}, 31],
    ['ArrowLeft', { shiftKey: true }, 30],
    ['ArrowDown', { altKey: true }, 29.9],
    ['Home', {}, -180],
    ['End', {}, 180],
    ['ArrowUp', { shiftKey: true }, -165],
  ];
  for (const [name, keys, to] of steps) {
    await press(dial, name, 0, keys);
    assert.equal(probe.value(), to, `${name} ${JSON.stringify(keys)}`);
  }
  assert.equal(probe.commits.length, steps.length, 'each press one commit');
  await act(async () => field(t).focus());
  await press(field(t), 'ArrowUp', 0, { shiftKey: true });
  await press(field(t), 'Enter');
  assert.equal(probe.value(), -150);
});

test('Home and End do nothing in free; a held arrow is one commit, and Esc takes it back', async () => {
  const { probe, t } = mountPart<number, AngleProps>(Angle, 'E', 400, { ...TURN, range: 'free' });
  const dial = dialOf(t);
  await press(dial, 'Home');
  await press(dial, 'End');
  assert.equal(probe.commits.length, 0);
  await press(dial, 'ArrowUp', 4);
  assert.deepEqual([probe.commits.length, probe.value()], [1, 405]);
  await press(dial, 'ArrowUp', 4, {}, false);
  await escape();
  assert.deepEqual([probe.commits.length, probe.cancels, probe.value()], [1, [405], 405]);
});

test('typed: turns and radians are turned into degrees, and a value outside goes round into the range', async () => {
  for (const [range, text, to] of [
    ['signed', '0.25turn', 90],
    ['signed', '1rad', 57.3],
    ['full', '370', 10],
    ['full', '-90', 270],
    ['signed', '270', -90],
    ['free', '450', 450],
    ['signed', '45deg', 45],
  ] as const) {
    const { probe, t } = mountPart<number, AngleProps>(Angle, 'E', 5, { ...TURN, range });
    await act(async () => field(t).focus());
    await typeInto(field(t), text);
    await press(field(t), 'Enter');
    assert.equal(probe.commits[0]?.value, to, `${text} in ${range}`);
    cleanup();
  }
});

test('Esc during a turn: one cancel with where it began, no commit, and the page does not hear the Esc', async () => {
  const { probe, t } = mountPart<number, AngleProps>(Angle, 'E', 20, TURN);
  await drag(dialOf(t), [round(0), ...turned(0, 90)], { release: false });
  const heard = hearEsc();
  await escape();
  heard.stop();
  await act(async () => pointer(dialOf(t), 'pointerup', 10, { y: 50 }));
  assert.deepEqual([heard.count(), probe.commits.length, probe.cancels, probe.value()], [0, 0, [20], 20]);
  assert.equal(needle(t), 'rotate(20deg)');
});

test('a turn of thirty moves draws the part at most twice, and the needle and the number follow by hand', async () => {
  const { t, draws, probe } = mountPart<number, AngleProps>(Angle, 'C', 0, TURN);
  const dial = dialOf(t);
  await act(async () => pointer(dial, 'pointerdown', round(0)[0], { y: round(0)[1] }));
  const before = draws.count;
  for (let i = 1; i <= 30; i += 1) {
    await act(async () => {
      pointer(dial, 'pointermove', round(i * 3)[0], { y: round(i * 3)[1] });
      await frame();
    });
  }
  assert.equal(needle(t), 'rotate(90deg)');
  assert.equal(field(t).value, '90');
  assert.ok(draws.count - before <= 1, `${draws.count - before} draws during the turn`);
  await act(async () => pointer(dial, 'pointerup', round(90)[0], { y: round(90)[1] }));
  assert.ok(draws.count - before <= 3, 'and at its end');
  assert.equal(probe.commits.length, 1);
});

test('what a reader hears: the dial a slider by its name, its value said once, at the end of a turn', async () => {
  const { t } = mountPart<number, AngleProps>(Angle, 'E', 45, TURN);
  const dial = dialOf(t);
  const said = (): (string | null)[] => ['role', 'aria-label', 'aria-valuemin', 'aria-valuemax', 'aria-valuenow', 'aria-valuetext'].map((name) => dial.getAttribute(name));
  assert.deepEqual(said(), ['slider', 'Turn, dial', '-180', '180', '45', '45 degrees']);
  assert.equal(field(t).getAttribute('role'), 'spinbutton');
  assert.equal(field(t).getAttribute('aria-label'), 'Turn');
  await drag(dial, [round(0), ...turned(0, 30)], { release: false });
  assert.equal(dial.getAttribute('aria-valuetext'), '45 degrees', 'not every degree');
  await act(async () => pointer(dial, 'pointerup', round(30)[0], { y: round(30)[1] }));
  assert.deepEqual(said().slice(4), ['75', '75 degrees']);
  await press(dial, 'ArrowUp', 2, {}, false);
  assert.equal(dial.getAttribute('aria-valuetext'), '78 degrees', 'each step of a key is said');
  await act(async () => key(dial, 'keyup', 'ArrowUp'));
});

test('a double press on the dial resets it, one commit; zero="up" draws the needle a quarter back', async () => {
  const { probe, t } = mountPart<number, AngleProps>(Angle, 'E', 45, { ...TURN, resetValue: 10, zero: 'up' });
  assert.equal(needle(t), 'rotate(-45deg)');
  await twice(dialOf(t));
  assert.deepEqual([probe.commits.length, probe.commits[0]!.value, probe.commits[0]!.label], [1, 10, 'Turn reset']);
  assert.match(probe.commits[0]!.gesture, /^reset:/);
});

test('its states: one look each, by data-state; off, it is not turned', async () => {
  const states: [object, string][] = [
    [{}, 'rest'],
    [{ mixed: true }, 'mixed'],
    [{ keyed: 'here' }, 'keyed'],
    [{ keyed: 'some' }, 'between'],
    [{ error: 'Too far' }, 'error'],
    [{ disabled: true }, 'disabled'],
    [{ disabled: 'Locked' }, 'disabled'],
    [{ loading: true }, 'loading'],
  ];
  for (const [more, state] of states) {
    const { probe, t } = mountPart<number, AngleProps>(Angle, 'E', 45, { ...TURN, ...more });
    assert.equal(t.q('.pu-angle').getAttribute('data-state'), state);
    if (state === 'disabled' || state === 'loading') {
      await drag(dialOf(t), [round(0), round(90)]);
      assert.equal(probe.inputs.length, 0, state);
    }
    if (state === 'loading') assert.ok(t.q('[role="slider"]') === null, 'a still well');
    if (more && 'disabled' in more) assert.equal(t.q('.pu-angle__dial').tabIndex, more.disabled === true ? -1 : 0, 'focusable only with a reason');
    cleanup();
  }
  const { probe, t } = mountPart<number, AngleProps>(Angle, 'C', 45, { ...TURN, mixed: true });
  await drag(dialOf(t), [round(0), ...turned(0, 30)], { release: false });
  assert.equal(t.q('.pu-angle').getAttribute('data-state'), 'dragging', 'the needle is back while it is turned');
  await act(async () => pointer(dialOf(t), 'pointerup', round(30)[0], { y: round(30)[1] }));
  assert.deepEqual([probe.commits[0]!.from, probe.commits[0]!.value], [45, 75], 'from the first value');
});

test('uncontrolled, it keeps its own number; the part going away mid-turn is one cancel, and leaves no listener', async () => {
  const commits: number[] = [];
  const cancels: number[] = [];
  const listeners = watchWindowListeners();
  const t = mountTree(h(Angle, { ...TURN, defaultValue: 10, onCommit: (c) => void commits.push(c.value), onCancel: (from) => void cancels.push(from) }));
  await drag(dialOf(t), [round(0), ...turned(0, 90)]);
  assert.deepEqual([commits, field(t).value], [[100], '100']);
  await drag(dialOf(t), [round(0), ...turned(0, 30)], { release: false });
  t.unmount();
  assert.deepEqual([commits.length, cancels], [1, [100]]);
  assert.equal(listeners.live(), 0);
  listeners.stop();
});

test('alone, its menu is a value’s: Reset, Copy, Paste, by a right click and by ⇧ F10 on the dial', async () => {
  const { probe, t } = mountPart<number, AngleProps>(Angle, 'E', 45, TURN);
  await act(async () => key(dialOf(t), 'keydown', 'F10', { shiftKey: true }));
  const lines = (): string[] => [...dom.document.querySelectorAll('[role="menuitem"]')].map((line) => line.textContent ?? '');
  assert.deepEqual(lines(), ['Reset to default', 'Copy the value', 'Paste the value']);
  await act(async () => (dom.document.querySelector('[data-pu-line="reset"]') as HTMLElement).click());
  assert.equal(probe.value(), 0);
});

const inRow = (more: object = {}) => (part: unknown) => h(ValueRow.Custom, { label: 'Turn', about: 'Which way it faces', ...more, children: part as never });

test('in a row, the row’s menu answers a right click on the dial and on the number, and K on the dial keys the row', async () => {
  let keys = 0;
  let resets = 0;
  const { t } = mountPart<number, AngleProps>(Angle, 'E', 45, TURN, inRow({ onKey: () => (keys += 1), onReset: () => (resets += 1) }));
  for (const where of ['.pu-angle__dial', 'input']) {
    const event = new dom.MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: 5, clientY: 5 });
    await act(async () => void t.q(where).dispatchEvent(event));
    assert.ok(event.defaultPrevented, `never the browser's menu (${where})`);
    const menus = dom.document.querySelectorAll('[role="menu"]');
    assert.equal(menus.length, 1, where);
    assert.match(menus[0]!.textContent ?? '', /Reset to default.*Add a keyframe/);
    await act(async () => (dom.document.querySelector('[data-pu-line="reset"]') as HTMLElement).click());
  }
  assert.equal(resets, 2);
  await press(t.q('.pu-angle__dial'), 'k');
  assert.equal(keys, 1);
  const about = (el: Element): string => (el.getAttribute('aria-describedby') ?? '').split(' ').map((id) => dom.document.getElementById(id)?.textContent ?? '').join(' ');
  assert.match(about(t.q('.pu-angle__dial')), /Which way it faces/);
  assert.match(about(t.q('input')), /Which way it faces/);
});

test('in a row under a finger: a tap anywhere on the row opens the Dial in degrees; its commit reaches the part once', async () => {
  dom.document.documentElement.setAttribute('data-density', 'touch');
  const { probe, t } = mountPart<number, AngleProps>(Angle, 'E', 45, TURN, inRow());
  assert.ok(t.q('.pu-value-row').hasAttribute('data-dial'), 'one line');
  assert.equal(t.q('button').getAttribute('aria-label'), 'Turn: 45 degrees');
  await act(async () => t.q('.pu-value-row__name').click());
  const ruler = dom.document.querySelector<HTMLElement>('[role="dialog"] .pu-dial__ruler')!;
  assert.equal(ruler.getAttribute('aria-valuetext'), '45 degrees');
  await press(ruler, 'ArrowUp', 2);
  assert.deepEqual([probe.commits.length, probe.commits[0]!.value, probe.commits[0]!.from], [1, 48, 45]);
  const dial = dom.document.querySelector<HTMLElement>('.pu-dial')!;
  assert.equal(dial.style.getPropertyValue('--pu-dial-long'), '15', 'a long tick every 15°');
});

test('the sheet let down while plus is still running: what it reached is committed, once', async () => {
  // The run of presses waits on a timer: the test's own.
  mock.timers.enable({ apis: ['setTimeout'] });
  dom.document.documentElement.setAttribute('data-density', 'touch');
  const { probe, t } = mountPart<number, AngleProps>(Angle, 'E', 45, TURN, inRow());
  await act(async () => t.q('button').click());
  const plus = dom.document.querySelectorAll<HTMLElement>('.pu-dial__step')[1]!;
  await act(async () => plus.click());
  await act(async () => plus.click());
  assert.equal(probe.commits.length, 0, 'a run of presses commits after its last');
  await escape();
  assert.deepEqual([probe.commits.length, probe.commits[0]?.value, probe.cancels.length], [1, 47, 0]);
  await act(async () => mock.timers.tick(600));
  assert.deepEqual([probe.commits.length, probe.cancels.length], [1, 0], 'the run’s own end, coming after, is not a second one');
  t.unmount();
  mock.timers.reset();
  assert.deepEqual([probe.commits.length, probe.cancels.length], [1, 0], 'and nothing more');
});

test('alone under a finger the dial turns, after 8 px, with the child’s capture handed over', async () => {
  dom.document.documentElement.setAttribute('data-density', 'touch');
  const { probe, t } = mountPart<number, AngleProps>(Angle, 'E', 0, TURN);
  const dial = t.q('.pu-angle__dial');
  drawAt(dial, 1, 36, 36);
  dial.getBoundingClientRect = () => ({ left: 100, top: 100, x: 100, y: 100, width: 36, height: 36, right: 136, bottom: 136, toJSON() {} }) as DOMRect;
  implicitCapture(dial, t.q('.pu-angle__needle'));
  const at = (a: number): [number, number] => [118 + Math.cos((a * Math.PI) / 180) * 40, 118 + Math.sin((a * Math.PI) / 180) * 40];
  await drag(dial, [at(0), at(8)], { pointerType: 'touch' });
  assert.equal(probe.inputs.length, 0, 'under 8 px is a tap');
  await drag(dial, [at(0), at(30), at(60), at(90)], { pointerType: 'touch' });
  assert.deepEqual([probe.commits.length, probe.commits[0]!.value], [1, 90]);
});

test('on the phone a number past the range comes round into it, as at a desk: typed on the pad and in place, and by plus', async () => {
  dom.document.documentElement.setAttribute('data-density', 'touch');
  const { probe, t } = mountPart<number, AngleProps>(Angle, 'E', 350, { ...TURN, range: 'full' }, inRow());
  await act(async () => t.q('button').click());
  const find = (selector: string): HTMLElement => dom.document.querySelector<HTMLElement>(selector)!;
  mock.timers.enable({ apis: ['setTimeout'] });
  await act(async () => find('.pu-dial__figure').click());
  await act(async () => mock.timers.tick(400));
  for (const digit of ['3', '7', '0']) await act(async () => find(`.pu-pad__key[data-key="${digit}"]`).click());
  assert.ok(!/Between|set to/.test(find('.pu-pad__line').textContent ?? ''), 'it is not said to be out of range');
  await act(async () => find('.pu-pad__key[data-key="done"]').click());
  assert.deepEqual(probe.commits.map((c) => c.value), [10]);
  await press(find('.pu-dial__ruler'), 'ArrowDown', 14);
  assert.equal(probe.value(), 355, 'the keys of the ruler go round too');
  const plus = dom.document.querySelectorAll<HTMLElement>('.pu-dial__step')[1]!;
  for (let i = 0; i < 6; i += 1) await act(async () => plus.click());
  await act(async () => mock.timers.tick(600));
  assert.equal(probe.value(), 1, 'and minus and plus');
});

test('the Dial of an angle dragged past an end goes on from the other, and back; free has no end', async () => {
  dom.document.documentElement.setAttribute('data-density', 'touch');
  for (const [range, from, by, to] of [
    ['signed', 170, 20, -170],
    ['full', 10, -20, 350],
    ['free', 350, 20, 370],
  ] as const) {
    const { probe, t } = mountPart<number, AngleProps>(Angle, 'E', from, { ...TURN, range }, inRow());
    await act(async () => t.q('button').click());
    const ruler = dom.document.querySelector<HTMLElement>('.pu-dial__ruler')!;
    drawAt(ruler, 1, 340, 52);
    // The scale slides with the hand: 8 px to the left is a degree more.
    await drag(ruler, Array.from({ length: 11 }, (_, i) => [200 - (by * 8 * i) / 10, 10] as [number, number]));
    assert.deepEqual([probe.commits.length, probe.commits[0]?.value], [1, to], range);
    assert.ok(probe.inputs.every((v) => range === 'free' || (range === 'full' ? v >= 0 && v <= 360 : v >= -180 && v <= 180)));
    cleanup();
  }
});

test('on the Dial of an angle the reset dot is where 0° is, the nearer way round, as it is dragged across the seam too', async () => {
  dom.document.documentElement.setAttribute('data-density', 'touch');
  const sheetDial = (): HTMLElement => dom.document.querySelector<HTMLElement>('[role="dialog"] .pu-dial')!;
  for (const [range, value, px] of [
    ['full', 355, 40],
    ['full', 5, -40],
    ['full', 0, 0],
    ['full', 360, 0],
    ['signed', 45, -360],
    ['signed', -170, 1360],
    ['free', 10, -80],
    ['free', 450, -3600],
  ] as const) {
    const { t } = mountPart<number, AngleProps>(Angle, 'E', value, { ...TURN, range }, inRow());
    await act(async () => t.q('button').click());
    assert.equal(dotFrom(sheetDial()), px, `${range} at ${value}`);
    cleanup();
  }
  const { t } = mountPart<number, AngleProps>(Angle, 'C', 355, { ...TURN, range: 'full' }, inRow());
  await act(async () => t.q('button').click());
  const ruler = dom.document.querySelector<HTMLElement>('.pu-dial__ruler')!;
  drawAt(ruler, 1, 340, 52);
  const places: number[] = [];
  await act(async () => pointer(ruler, 'pointerdown', 200));
  for (const x of [184, 168, 152, 136]) {
    await act(async () => {
      pointer(ruler, 'pointermove', x);
      await frame();
    });
    places.push(dotFrom(sheetDial()));
  }
  assert.deepEqual(places, [24, 8, -8, -24], 'it slides under the needle as the seam passes, with no jump');
  await act(async () => pointer(ruler, 'pointerup', 136));
});

test('snap={0}: a turn with ⇧ is free, and ⇧ with an arrow is ten steps', async () => {
  const { probe, t } = mountPart<number, AngleProps>(Angle, 'E', 0, { ...TURN, snap: 0 });
  const dial = dialOf(t);
  await drag(dial, [round(0), ...turned(0, 37)], { keys: turned(0, 37).map(() => ({ shiftKey: true })), release: false });
  assert.ok(!dial.hasAttribute('data-snap'), 'no marks: it is held to nothing');
  assert.deepEqual([field(t).value, needle(t)], ['37', 'rotate(37deg)']);
  await act(async () => pointer(dial, 'pointerup', round(37)[0], { y: round(37)[1], shiftKey: true }));
  assert.equal(probe.commits[0]?.value, 37);
  await press(dial, 'ArrowUp', 0, { shiftKey: true });
  assert.equal(probe.value(), 47);
});

test('alone, a reason is named once by the dial and once by the field', () => {
  for (const more of [{ error: 'Too far' }, { disabled: 'Locked' }]) {
    const { t } = mountPart<number, AngleProps>(Angle, 'E', 45, { ...TURN, ...more });
    for (const el of [t.q('.pu-angle__dial'), t.q('input')]) {
      const ids = (el.getAttribute('aria-describedby') ?? '').split(' ');
      assert.equal(ids.length, 1);
      assert.match(dom.document.getElementById(ids[0]!)?.textContent ?? '', /Too far|Locked/);
    }
    cleanup();
  }
});

test('on a page drawn at twice its size, the turn is about the dial’s own middle', async () => {
  const { probe, t } = mountPart<number, AngleProps>(Angle, 'C', 0, TURN);
  const dial = t.q('.pu-angle__dial');
  drawAt(dial, 2, 20, 20);
  const at = (a: number): [number, number] => [20 + Math.cos((a * Math.PI) / 180) * 30, 20 + Math.sin((a * Math.PI) / 180) * 30];
  await drag(dial, [0, 15, 30, 45, 60, 75, 90].map(at));
  assert.deepEqual([probe.commits.length, probe.commits[0]?.value], [1, 90]);
  assert.deepEqual(probe.inputs, [15, 30, 45, 60, 75, 90]);
});
