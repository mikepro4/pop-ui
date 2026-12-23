// The Dial: its measures; a drag by mouse (⇧ ten times, ⌥ a tenth) and by finger (a flick that runs on, a finger that
// stops the run, a second finger ten times finer); Esc and a lost pointer cancel; minus and plus as one commit a run;
// Reset and a double press; typing in place and on the pad; its keys through useValue; what it says; every state; its
// menu; no render per move and nothing left after it is gone. And the row that opens it under a finger.
import { dom, pointer } from './dom.test-helper.ts';
import { cleanup, fire, mount, placeAt, rightClick, typeKey, watchListeners } from './render.test-helper.ts';
import { frame, useTestClock, wait } from './clock.test-helper.ts';
import { afterEach, mock, test } from 'node:test';

import assert from 'node:assert/strict';
import { act, createElement as h, Profiler, useState } from 'react';
import { buttonStep, Dial, dialSpan, fineFor, STEP_RUN_MS, TYPE_WAIT_MS, type DialProps } from './dial.ts';
import { dotFrom } from './numbers.test-helper.ts';
import type { Commit } from './types.ts';
import { ValueRow } from './value-row.ts';

useTestClock();

afterEach(cleanup);

type Log = { inputs: number[]; gestures: string[]; commits: Commit<number>[]; cancels: number[] };
const newLog = (): Log => ({ inputs: [], gestures: [], commits: [], cancels: [] });

function dial(log: Log, more: Partial<DialProps> = {}, wrap?: Record<string, string>) {
  const props = {
    label: 'Glow',
    about: 'Light',
    unit: 's',
    defaultValue: 0.64,
    min: 0,
    max: 2,
    step: 0.01,
    resetValue: 0,
    onInput: (v: number, g: string) => {
      log.inputs.push(v);
      log.gestures.push(g);
    },
    onCommit: (c: Commit<number>) => log.commits.push(c),
    onCancel: (from: number) => log.cancels.push(from),
    ...more,
  } as DialProps;
  return mount(wrap ? h('div', wrap, h(Dial, props)) : h(Dial, props));
}
const ruler = () => dom.document.querySelector<HTMLElement>('.pu-dial__ruler')!;
const root = () => dom.document.querySelector<HTMLElement>('.pu-dial')!;
const figure = () => dom.document.querySelector<HTMLElement>('.pu-dial__figure')!;
const click = (el: Element, detail = 1) => fire(el, new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail }));

async function move(on: Element, xs: number[], more: { pointerType?: string; pointerId?: number; shiftKey?: boolean; altKey?: boolean } = {}) {
  for (const x of xs) {
    await act(async () => {
      pointer(on, 'pointermove', x, more);
      await frame();
    });
  }
}

test('measures: the span held between 480 and 2,400 px; minus and plus a hundredth of a long range; finer as a finger slows', () => {
  assert.equal(dialSpan({ min: 0, max: 2, step: 0.01, pixelsPerStep: 8 }), 1600);
  assert.equal(dialSpan({ min: 0, max: 1, step: 0.1, pixelsPerStep: 8 }), 480, 'held at 480');
  assert.equal(dialSpan({ min: 0, max: 1000, step: 1, pixelsPerStep: 8 }), 2400, 'held at 2,400');
  assert.equal(dialSpan({ step: 1, pixelsPerStep: 8 }), null, 'no range: no span');
  assert.equal(buttonStep({ min: 0, max: 2, step: 0.01 }), 0.01);
  assert.equal(buttonStep({ min: 0, max: 1000, step: 1 }), 10, 'over 200 steps: a hundredth of the range');
  assert.deepEqual([fineFor(1), fineFor(0.1), fineFor(0.01)], [1, 0.5, 0.2]);
});

test('a mouse drag: the scale slides under the still needle, input on every move, one commit at the release', async () => {
  const log = newLog();
  dial(log);
  await act(async () => pointer(ruler(), 'pointerdown', 400));
  await move(ruler(), [410, 440, 480]);
  // 1,600 px for 2 units: 80 px to the right is 0.1 less (the scale moves right, lower numbers come under the needle).
  assert.equal(log.inputs.at(-1), 0.54);
  assert.equal(root().style.getPropertyValue('--pu-dial-x'), `${0.54 * 800}px`);
  assert.equal(ruler().getAttribute('aria-valuetext'), '0.54 seconds');
  assert.equal(dom.document.querySelector('.pu-dial__number')?.textContent, '0.54');
  assert.equal(log.commits.length, 0, 'nothing kept while it moves');
  await act(async () => pointer(ruler(), 'pointerup', 480, { buttons: 0 }));
  assert.equal(log.commits.length, 1);
  assert.equal(log.commits[0]?.value, 0.54);
  assert.equal(log.commits[0]?.from, 0.64);
  assert.match(log.commits[0]?.gesture ?? '', /^dial:\d+$/);
  assert.ok(log.gestures.every((g) => g === log.commits[0]?.gesture), 'one gesture');
});

test('⇧ and ⌥ on a mouse drag: ten times and a tenth; ⌥ shows the fine chip', async () => {
  const log = newLog();
  dial(log);
  await act(async () => pointer(ruler(), 'pointerdown', 400));
  await move(ruler(), [404, 408], { shiftKey: true });
  assert.equal(log.inputs.at(-1), 0.54, '8 px with ⇧: ten steps');
  await act(async () => pointer(ruler(), 'pointerup', 408, { buttons: 0 }));
  log.inputs.length = 0;
  await act(async () => pointer(ruler(), 'pointerdown', 400));
  await move(ruler(), [404, 480], { altKey: true });
  assert.equal(log.inputs.at(-1), 0.53, '80 px with ⌥: a tenth as far');
  assert.equal(root().getAttribute('data-fine'), '0.1');
  assert.equal(dom.document.querySelector('.pu-dial__fine')?.textContent, 'Fine × 0.1');
  await act(async () => pointer(ruler(), 'pointerup', 480, { buttons: 0 }));
  assert.equal(root().hasAttribute('data-fine'), false, 'the chip goes with the drag');
});

test('a flick runs on, slowing, with input each frame and one commit at rest under the same gesture', async () => {
  const log = newLog();
  dial(log, { max: 100 });
  const t = { pointerType: 'touch', pointerId: 2 };
  await act(async () => pointer(ruler(), 'pointerdown', 600, t));
  await move(ruler(), [590, 570, 550, 530], t);
  await act(async () => pointer(ruler(), 'pointerup', 530, { ...t, buttons: 0 }));
  assert.ok(root().hasAttribute('data-running'), 'running on');
  const atLift = log.inputs.length;
  assert.equal(log.commits.length, 0);
  for (let i = 0; i < 40 && root().hasAttribute('data-running'); i += 1) await wait(100);
  assert.ok(!root().hasAttribute('data-running'), 'at rest');
  assert.ok(log.inputs.length > atLift + 3, 'input each frame');
  const steps = log.inputs.slice(atLift).map((v, i, all) => v - (all[i - 1] ?? log.inputs[atLift - 1] ?? v));
  // Frames come late on a loaded machine; with enough of them, the steps shrink.
  if (steps.length >= 6) assert.ok(Math.abs(steps.at(-1) ?? 0) <= Math.abs(steps[1] ?? 0), 'slowing');
  assert.equal(log.commits.length, 1);
  assert.equal(log.commits[0]?.value, log.inputs.at(-1));
  assert.ok(log.gestures.every((g) => g === log.commits[0]?.gesture), 'the run is the drag’s gesture');
});

test('a flick stops at the range’s end', async () => {
  const log = newLog();
  dial(log);
  const t = { pointerType: 'touch', pointerId: 2 };
  await act(async () => pointer(ruler(), 'pointerdown', 600, t));
  // 100 px a frame: 6 px a ms, enough to carry it past the end.
  await move(ruler(), [560, 460, 360, 260], t);
  await act(async () => pointer(ruler(), 'pointerup', 260, { ...t, buttons: 0 }));
  for (let i = 0; i < 40 && root().hasAttribute('data-running'); i += 1) await wait(100);
  assert.equal(log.commits.length, 1);
  assert.equal(log.commits[0]?.value, 2);
});

test('a finger landing on a running ruler stops it: the run commits there, and a new gesture begins', async () => {
  const log = newLog();
  dial(log, { max: 100, step: 0.01 });
  const t = { pointerType: 'touch', pointerId: 2 };
  await act(async () => pointer(ruler(), 'pointerdown', 600, t));
  await move(ruler(), [590, 570, 550], t);
  await act(async () => pointer(ruler(), 'pointerup', 550, { ...t, buttons: 0 }));
  assert.ok(root().hasAttribute('data-running'));
  await wait(50);
  await act(async () => pointer(ruler(), 'pointerdown', 500, { pointerType: 'touch', pointerId: 3 }));
  assert.ok(!root().hasAttribute('data-running'), 'stopped');
  assert.equal(log.commits.length, 1, 'the run committed where it stopped');
  const first = log.commits[0]?.gesture;
  await move(ruler(), [510, 530], { pointerType: 'touch', pointerId: 3 });
  await wait(150);
  await act(async () => pointer(ruler(), 'pointerup', 530, { pointerType: 'touch', pointerId: 3, buttons: 0 }));
  await wait(20);
  assert.equal(log.commits.length, 2);
  assert.ok(log.commits[1]?.gesture !== first, 'a new gesture');
});

test('a second finger held on the Dial makes the next moves ten times finer, and the chip says so', async () => {
  const log = newLog();
  dial(log);
  placeAt(root(), { left: 0, top: 0, width: 800, height: 220 });
  placeAt(ruler(), { left: 0, top: 60, width: 800, height: 52 });
  const t = { pointerType: 'touch', pointerId: 2, y: 80 };
  await act(async () => pointer(ruler(), 'pointerdown', 400, t));
  await move(ruler(), [410, 420], t);
  const before = log.inputs.at(-1) ?? 0;
  await act(async () => pointer(root(), 'pointerdown', 700, { pointerType: 'touch', pointerId: 9, y: 180 }));
  await move(ruler(), [500], t);
  assert.equal(root().getAttribute('data-fine'), '0.1');
  assert.equal(dom.document.querySelector('.pu-dial__fine')?.textContent, 'Fine × 0.1');
  assert.ok(before > 0, 'it moved before');
  assert.ok(Math.abs((log.inputs.at(-1) ?? 0) - (0.64 - (20 + 80 * 0.1) / 800)) < 1e-9, '80 px moved the scale 8 px');
  await act(async () => pointer(dom.document.body, 'pointerup', 700, { pointerType: 'touch', pointerId: 9, buttons: 0 }));
  // The finger rests before it lifts (more than the 100 ms a release's speed is read over), so the lift is never a
  // flick, however slowly a busy machine runs the moves above.
  await wait(150);
  await act(async () => pointer(ruler(), 'pointerup', 500, { ...t, buttons: 0 }));
  assert.equal(log.commits.length, 1, 'still one gesture, one commit');
});

test('Esc during a drag, and a lost pointer, cancel: onCancel with where it began, nothing committed', async () => {
  const log = newLog();
  dial(log);
  await act(async () => pointer(ruler(), 'pointerdown', 400));
  await move(ruler(), [420, 460]);
  typeKey(ruler(), 'Escape');
  assert.deepEqual(log.cancels, [0.64]);
  assert.equal(log.commits.length, 0);
  assert.equal(dom.document.querySelector('.pu-dial__number')?.textContent, '0.64', 'put back');
  await act(async () => pointer(ruler(), 'pointerdown', 400, { pointerType: 'touch', pointerId: 4 }));
  await move(ruler(), [420, 460], { pointerType: 'touch', pointerId: 4 });
  await act(async () => pointer(ruler(), 'pointercancel', 460, { pointerType: 'touch', pointerId: 4 }));
  assert.deepEqual(log.cancels, [0.64, 0.64]);
  assert.equal(log.commits.length, 0);
});

test('minus pressed three times within 500 ms: three inputs and one commit', async () => {
  const log = newLog();
  dial(log);
  const [minus, plus] = Array.from(dom.document.querySelectorAll<HTMLElement>('.pu-dial__step'));
  click(minus!);
  click(minus!);
  click(minus!);
  assert.deepEqual(log.inputs, [0.63, 0.62, 0.61]);
  assert.equal(log.commits.length, 0);
  await wait(STEP_RUN_MS + 40);
  assert.equal(log.commits.length, 1);
  assert.equal(log.commits[0]?.value, 0.61);
  assert.match(log.commits[0]?.gesture ?? '', /^step:/);
  click(plus!);
  await wait(STEP_RUN_MS + 40);
  assert.equal(log.commits[1]?.value, 0.62);
});

test('Reset and a double press on the figure each commit the reset value once; a press types only after 330 ms', async () => {
  const log = newLog();
  dial(log);
  click(dom.document.querySelector('.pu-dial__reset')!);
  assert.equal(log.commits.length, 1);
  assert.equal(log.commits[0]?.value, 0);
  assert.match(log.commits[0]?.gesture ?? '', /^reset:/);
  cleanup();
  const log2 = newLog();
  dial(log2);
  click(figure(), 1);
  click(figure(), 2);
  await wait(TYPE_WAIT_MS + 40);
  assert.equal(log2.commits.length, 1, 'the double press reset');
  assert.equal(log2.commits[0]?.value, 0);
  assert.ok(dom.document.querySelector('.pu-dial__input') === null, 'and did not type');
  click(figure(), 1);
  assert.ok(dom.document.querySelector('.pu-dial__input') === null, 'not at once');
  await wait(TYPE_WAIT_MS + 40);
  assert.ok(dom.document.querySelector('.pu-dial__input'), 'typing after the wait');
});

function typeText(input: HTMLInputElement, text: string) {
  const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), 'value')!.set!;
  setter.call(input, text);
  input.dispatchEvent(new dom.Event('input', { bubbles: true }));
}

test('typing in place takes sums and units, ↵ keeps it once, and a figure out of range is set to the end and said', async () => {
  const log = newLog();
  dial(log, { typing: 'keyboard' });
  click(figure());
  await wait(TYPE_WAIT_MS + 40);
  const input = dom.document.querySelector<HTMLInputElement>('.pu-dial__input')!;
  assert.equal(dom.document.activeElement?.className, 'pu-dial__input', 'focused');
  await act(async () => typeText(input, '*2'));
  typeKey(input, 'Enter');
  assert.equal(log.commits.length, 1);
  assert.equal(log.commits[0]?.value, 1.28);
  assert.equal(dom.document.activeElement?.className, 'pu-dial__figure', 'back on the figure');
  click(figure());
  await wait(TYPE_WAIT_MS + 40);
  const again = dom.document.querySelector<HTMLInputElement>('.pu-dial__input')!;
  await act(async () => typeText(again, '9'));
  typeKey(again, 'Enter');
  assert.equal(log.commits.at(-1)?.value, 2);
  assert.match(dom.document.querySelector('[data-pop-ui-announcer]')?.textContent ?? '', /Between 0 and 2: set to 2/);
});

test('the pad: “-12” then Done commits −12; past max is set to max with the note; ⌫, point and minus edit the figure', async () => {
  const log = newLog();
  dial(log, { typing: 'pad', min: -50, max: 50, step: 1, defaultValue: 3 });
  const key = (k: string) => dom.document.querySelector<HTMLElement>(`.pu-pad__key[data-key="${k}"]`)!;
  click(figure());
  await wait(TYPE_WAIT_MS + 40);
  assert.ok(dom.document.querySelector('.pu-sheet[data-modal] .pu-pad'), 'a modal sheet');
  assert.equal(dom.document.querySelector('.pu-pad__line')?.textContent, '-50 to 50, was 3');
  click(key('1'));
  click(key('2'));
  click(key('sign'));
  assert.equal(dom.document.querySelector('.pu-pad__number')?.textContent, '−12');
  click(key('done'));
  assert.equal(log.commits.at(-1)?.value, -12);
  assert.match(log.commits.at(-1)?.gesture ?? '', /^pad:/);
  await wait(200);
  click(figure());
  await wait(TYPE_WAIT_MS + 40);
  for (const k of ['9', '9', 'erase', 'point', '5']) click(key(k));
  assert.equal(dom.document.querySelector('.pu-pad__number')?.textContent, '9.5');
  click(key('erase'));
  click(key('erase'));
  click(key('7'));
  click(key('7'));
  assert.ok(dom.document.querySelector('.pu-pad[data-error]'), 'out of range: the line says so');
  assert.equal(dom.document.querySelector('.pu-pad__line')?.textContent, 'Between -50 and 50: set to 50');
  click(key('done'));
  assert.equal(log.commits.at(-1)?.value, 50);
  assert.equal(key('erase')?.getAttribute('aria-label'), 'Erase the last digit');
});

test('its keys through useValue: arrows step (⇧ ten, ⌥ a tenth), Page ten, Home and End the limits; a held key is one commit', () => {
  const log = newLog();
  dial(log, { value: 0.64, defaultValue: undefined });
  const r = ruler();
  for (const [k, more, to] of [
    ['ArrowRight', {}, 0.65],
    ['ArrowLeft', {}, 0.63],
    ['ArrowUp', { shiftKey: true }, 0.74],
    ['ArrowDown', { altKey: true }, 0.639],
    ['PageUp', {}, 0.74],
    ['PageDown', {}, 0.54],
    ['End', {}, 2],
    ['Home', {}, 0],
  ] as const) {
    log.inputs.length = 0;
    typeKey(r, k, more);
    assert.ok(Math.abs((log.inputs.at(-1) ?? NaN) - to) < 1e-9, `${k}: ${log.inputs.at(-1)}`);
    fire(r, new dom.KeyboardEvent('keyup', { bubbles: true, key: k }));
  }
  const commits = log.commits.length;
  fire(r, new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'ArrowUp' }));
  fire(r, new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'ArrowUp', repeat: true }));
  fire(r, new dom.KeyboardEvent('keyup', { bubbles: true, key: 'ArrowUp' }));
  assert.equal(log.commits.length, commits + 1, 'a held key: one commit');
});

test('assistive technology: a slider with the unit’s name; the figure, minus, plus and Reset named', () => {
  dial(newLog());
  const r = ruler();
  assert.equal(r.getAttribute('role'), 'slider');
  assert.equal(r.getAttribute('aria-label'), 'Glow');
  assert.equal(r.getAttribute('aria-valuetext'), '0.64 seconds');
  assert.equal(r.getAttribute('aria-valuemin'), '0');
  assert.equal(r.getAttribute('aria-valuemax'), '2');
  assert.equal(figure().getAttribute('aria-label'), 'Glow: 0.64 seconds. Press to type, press twice to reset.');
  const [minus, plus] = Array.from(dom.document.querySelectorAll<HTMLElement>('.pu-dial__step'));
  assert.equal(minus?.getAttribute('aria-label'), 'Less glow by 0.01');
  assert.equal(plus?.getAttribute('aria-label'), 'More glow by 0.01');
  assert.equal(dom.document.querySelector('.pu-dial__reset')?.textContent, 'Reset');
});

test('what a reader hears is the number shown: a binary fraction’s dust is rounded away, on the server and in the page', async () => {
  const { renderToString } = await import('react-dom/server');
  const noisy = { label: 'Width', min: 0, max: 5000, step: 1, resetValue: 0, unit: 'px', value: 1250.0000000000002 } as DialProps;
  assert.match(renderToString(h(Dial, noisy)), /aria-valuenow="1250"/, 'the server’s markup');
  const fine = { label: 'Glow', min: 0, max: 2, step: 0.01, resetValue: 0, unit: 's' };
  assert.match(renderToString(h(Dial, { ...fine, value: 0.1 + 0.2 } as DialProps)), /aria-valuenow="0.3"/, 'the server’s markup keeps the decimals');
  assert.match(renderToString(h(Dial, { ...fine, value: 0.645 } as DialProps)), /aria-valuenow="0.645"/, 'and the one more than the step');
  dial(newLog(), { ...noisy, defaultValue: undefined } as Partial<DialProps>);
  assert.equal(ruler().getAttribute('aria-valuenow'), '1250', 'drawn in the page');
  assert.equal(ruler().getAttribute('aria-valuetext'), '1250 pixels');
  assert.equal(dom.document.querySelector('.pu-dial__number')?.textContent, '1250');
  cleanup();
  // A finer step keeps one decimal more than it, as the figure does: 0.1 + 0.2 is heard as 0.3, 0.645 as 0.645.
  dial(newLog(), { value: 0.1 + 0.2, defaultValue: undefined } as Partial<DialProps>);
  assert.equal(ruler().getAttribute('aria-valuenow'), '0.3');
  cleanup();
  dial(newLog(), { value: 0.645, defaultValue: undefined } as Partial<DialProps>);
  assert.equal(ruler().getAttribute('aria-valuenow'), '0.645');
  assert.equal(dom.document.querySelector('.pu-dial__number')?.textContent, '0.645');
});

test('render: rest, keyed, between, mixed, disabled with its reason, compact, at the reset value', () => {
  dial(newLog(), { keyed: 'here', onKey: () => {} });
  assert.equal(root().getAttribute('data-keyed'), 'here');
  assert.equal(dom.document.querySelector('.pu-dial__key .pu-keyframe')?.getAttribute('aria-label'), 'Delete the keyframe: Glow');
  cleanup();
  dial(newLog(), { keyed: 'some', onKey: () => {} });
  assert.equal(dom.document.querySelector('.pu-dial__key .pu-keyframe')?.getAttribute('data-state'), 'some');
  cleanup();
  dial(newLog(), { mixed: true });
  assert.equal(dom.document.querySelector('.pu-dial__number')?.textContent, 'Mixed');
  assert.equal(ruler().getAttribute('aria-valuetext'), 'Mixed');
  assert.ok(root().hasAttribute('data-mixed'));
  cleanup();
  dial(newLog(), { disabled: 'Locked while it plays' });
  assert.ok(root().hasAttribute('data-disabled'));
  assert.equal(dom.document.querySelector('.pu-dial__reason')?.textContent, 'Locked while it plays');
  assert.match(ruler().getAttribute('aria-describedby') ?? '', new RegExp(dom.document.querySelector('.pu-dial__reason')?.id ?? 'none'));
  cleanup();
  dial(newLog(), { compact: true, defaultValue: 0 });
  assert.ok(dom.document.querySelector('.pu-dial__foot') === null, 'compact: the head and the ruler');
  assert.ok(root().hasAttribute('data-at-reset'), 'at its reset value: the dot grows');
});

test('several at once: Reset sets them all, also where the one given stands at it; one that is refused is not said', async () => {
  const said = (): string => dom.document.querySelector('[data-pop-ui-announcer]')?.textContent ?? '';
  const log = newLog();
  dial(log, { label: 'Haze', mixed: true, value: 0, onCommit: (c) => (log.commits.push(c), false) as unknown as void });
  await click(dom.document.querySelector('.pu-dial__reset')!);
  assert.deepEqual(log.commits.map((c) => [c.value, c.from, c.label]), [[0, 0, 'Haze reset']]);
  assert.notEqual(said(), 'Haze reset');
  cleanup();
  dial(newLog(), { label: 'Haze', mixed: true, value: 0 });
  await click(dom.document.querySelector('.pu-dial__reset')!);
  assert.equal(said(), 'Haze reset');
});

test('nothing to go back to: Reset is off, a double press on the figure sets nothing, and the scale is counted from the value it first showed', async () => {
  const log = newLog();
  dial(log, { value: 37, resetValue: NaN, step: 5, min: undefined, max: undefined } as unknown as Partial<DialProps>);
  assert.equal(dom.document.querySelector<HTMLButtonElement>('.pu-dial__reset')!.disabled, true);
  assert.equal(root().style.getPropertyValue('--pu-dial-x'), '0px');
  assert.equal(root().style.getPropertyValue('--pu-dial-reset'), '0px');
  await click(figure());
  await click(figure(), 2);
  assert.deepEqual([log.inputs.length, log.commits.length], [0, 0]);
  await click(dom.document.querySelectorAll('.pu-dial__step')[1]!);
  await wait(STEP_RUN_MS);
  assert.deepEqual(log.commits.map((c) => [c.value, c.from]), [[40, 37]]);
});

test('its reset value is marked on the scale by a dot; with nothing to go back to there is none', async () => {
  const { renderToString } = await import('react-dom/server');
  for (const [resetValue, dots] of [[37, 1], [NaN, 0]] as const) {
    assert.equal(renderToString(h(Dial, { label: 'Glow', value: 37, resetValue, min: 0, max: 100, step: 1, onCommit() {} })).includes('pu-dial__dot'), dots === 1, `${resetValue}, the server’s markup`);
    dial(newLog(), { value: 37, resetValue, min: 0, max: 100 });
    assert.equal(dom.document.querySelectorAll('.pu-dial__dot').length, dots, `${resetValue}`);
    cleanup();
  }
});

test('disabled: no gesture starts, and minus and plus do nothing', async () => {
  const log = newLog();
  dial(log, { disabled: true });
  await act(async () => pointer(ruler(), 'pointerdown', 400));
  await move(ruler(), [440, 480]);
  await act(async () => pointer(ruler(), 'pointerup', 480, { buttons: 0 }));
  click(dom.document.querySelector('.pu-dial__step')!);
  await wait(STEP_RUN_MS + 20);
  assert.deepEqual([log.inputs.length, log.commits.length], [0, 0]);
});

test('a long press or a right click on the name or the figure opens its menu', async () => {
  let menus = 0;
  dial(newLog(), { onMenu: () => (menus += 1) });
  const event = rightClick(dom.document.querySelector('.pu-dial__name')!);
  assert.ok(event.defaultPrevented);
  assert.equal(menus, 1);
  await act(async () => pointer(figure(), 'pointerdown', 300, { pointerType: 'touch', pointerId: 6 }));
  await wait(480);
  await act(async () => pointer(figure(), 'pointerup', 300, { pointerType: 'touch', pointerId: 6, buttons: 0 }));
  assert.equal(menus, 2);
});

test('no render per move; unmounted while running, nothing is left listening and nothing more is said', async () => {
  const log = newLog();
  let renders = 0;
  const watch = watchListeners();
  const m = mount(
    h(
      Profiler,
      { id: 'dial', onRender: () => (renders += 1) },
      h(Dial, { label: 'Glow', defaultValue: 0.64, min: 0, max: 2, step: 0.01, resetValue: 0, onInput: (v: number) => log.inputs.push(v), onCommit: (c: Commit<number>) => log.commits.push(c) }),
    ),
  );
  const atRest = watch.live();
  assert.ok(atRest <= 1, 'at rest: at most the page’s one watch of the pointer, shared by every part');
  const other = mount(h(Dial, { label: 'Size', defaultValue: 1, step: 1, resetValue: 1, onCommit() {} }));
  assert.equal(watch.live(), atRest, 'a second part adds none');
  other.unmount();
  const t = { pointerType: 'touch', pointerId: 2 };
  await act(async () => pointer(ruler(), 'pointerdown', 600, t));
  const atStart = renders;
  await move(ruler(), [590, 560, 520, 480, 440], t);
  assert.equal(renders, atStart, 'moves draw by ref');
  await act(async () => pointer(ruler(), 'pointerup', 440, { ...t, buttons: 0 }));
  assert.ok(root().hasAttribute('data-running'));
  m.unmount();
  const inputs = log.inputs.length;
  await wait(200);
  assert.equal(log.inputs.length, inputs, 'the run stopped with it');
  assert.equal(log.commits.length, 0, 'nothing committed for a dial that is gone');
  assert.equal(watch.live(), 0);
  watch.stop();
});

// ------------------------------------------------------------------------------------------ the row that opens it

function Row(props: { log: Log; dial?: boolean; keyed?: boolean }) {
  const [value, setValue] = useState(0.64);
  return h(ValueRow, {
    label: 'Glow',
    about: 'Light',
    unit: 's',
    value,
    min: 0,
    max: 2,
    step: 0.01,
    resetValue: 0,
    ...(props.dial === false ? { dial: false } : {}),
    ...(props.keyed ? { keyed: 'none' as const, onKey: () => props.log.gestures.push('key') } : {}),
    onInput: (v: number) => props.log.inputs.push(v),
    onCommit: (c: Commit<number>) => {
      props.log.commits.push(c);
      setValue(c.value);
    },
  });
}

test('a row under touch: one line whose tap opens the Dial in a modal sheet; the Dial’s commit is the row’s, once', async () => {
  const log = newLog();
  const m = mount(h('div', { 'data-density': 'touch' }, h(Row, { log, keyed: true })));
  const row = m.host.querySelector<HTMLElement>('.pu-value-row')!;
  assert.ok(row.hasAttribute('data-dial'), 'its touch form with the dial');
  const readout = row.querySelector<HTMLElement>('.pu-value-row__readout')!;
  assert.equal(readout.getAttribute('aria-label'), 'Glow: 0.64 seconds');
  assert.equal(readout.getAttribute('aria-haspopup'), 'dialog');
  click(row.querySelector('.pu-value-row__name')!);
  const sheet = dom.document.querySelector<HTMLElement>('.pu-sheet[data-modal]');
  assert.ok(sheet?.contains(dom.document.activeElement), 'focus moved into the sheet');
  assert.ok(sheet?.querySelector('.pu-dial'), 'the Dial in a modal sheet');
  assert.equal(sheet?.getAttribute('data-detent'), 'fit');
  assert.equal(sheet?.querySelector('.pu-sheet__title')?.textContent, 'Glow');
  await act(async () => pointer(ruler(), 'pointerdown', 400));
  await move(ruler(), [440, 480]);
  await act(async () => pointer(ruler(), 'pointerup', 480, { buttons: 0 }));
  assert.equal(log.commits.length, 1);
  assert.equal(log.commits[0]?.value, 0.54);
  assert.match(log.commits[0]?.gesture ?? '', /^dial:/);
  assert.equal(readout.textContent, '0.54s', 'the row shows the kept value');
  assert.ok(log.inputs.length >= 1, 'the Dial’s inputs are the row’s');
  typeKey(dom.document.activeElement!, 'Escape');
  await wait(220);
  assert.ok(dom.document.querySelector('.pu-sheet') === null, 'Esc closed it');
  assert.equal(dom.document.activeElement?.className, 'pu-value-row__readout', 'focus back on the row’s readout');
});

test('a row under touch: the key slot keeps its own press; dial={false} keeps the stacked form', () => {
  const log = newLog();
  const m = mount(h('div', { 'data-density': 'touch' }, h(Row, { log, keyed: true })));
  click(m.host.querySelector('.pu-value-row__key .pu-keyframe')!);
  assert.deepEqual(log.gestures, ['key']);
  assert.ok(dom.document.querySelector('.pu-sheet') === null, 'the slot does not open the Dial');
  m.unmount();
  const n = mount(h('div', { 'data-density': 'touch' }, h(Row, { log, dial: false })));
  assert.ok(!n.host.querySelector('.pu-value-row')?.hasAttribute('data-dial'));
  assert.ok(n.host.querySelector('.pu-value-row__control .pu-value'), 'its Value, stacked under the name');
  n.unmount();
  const desk = mount(h(Row, { log }));
  assert.ok(!desk.host.querySelector('.pu-value-row')?.hasAttribute('data-dial'), 'at a desk: the row as it was');
});

test('minus pressed three times 100 ms apart: one commit, 500 ms after the last press and not before', async () => {
  // The run's timer is the test's own (mocked), so the "not yet" window is exact however busy the machine is.
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const log = newLog();
    dial(log);
    const minus = dom.document.querySelector<HTMLElement>('.pu-dial__step')!;
    const tick = (ms: number) => act(() => mock.timers.tick(ms));
    click(minus);
    tick(100);
    click(minus);
    tick(100);
    click(minus);
    assert.deepEqual(log.inputs, [0.63, 0.62, 0.61]);
    tick(STEP_RUN_MS - 1);
    assert.equal(log.commits.length, 0, 'not before 500 ms after the last press');
    tick(1);
    assert.equal(log.commits.length, 1, 'at 500 ms after the last press');
    assert.equal(log.commits[0]?.value, 0.61);
    tick(STEP_RUN_MS);
    assert.equal(log.commits.length, 1, 'and only once');
  } finally {
    mock.timers.reset();
  }
});

test('Esc during a running flick cancels it: back to where it began, nothing committed', async () => {
  const log = newLog();
  dial(log, { max: 100 });
  const t = { pointerType: 'touch', pointerId: 2 };
  await act(async () => pointer(ruler(), 'pointerdown', 600, t));
  for (const x of [560, 520, 480, 440]) {
    await act(async () => pointer(ruler(), 'pointermove', x, t));
    await wait(16);
  }
  await act(async () => pointer(ruler(), 'pointerup', 440, { ...t, buttons: 0 }));
  await wait(20);
  assert.ok(root().hasAttribute('data-running'), 'still running when Esc comes');
  typeKey(dom.document.body, 'Escape');
  assert.ok(!root().hasAttribute('data-running'), 'stopped');
  assert.deepEqual(log.cancels, [0.64]);
  await wait(100);
  assert.equal(log.commits.length, 0);
  assert.equal(dom.document.querySelector('.pu-dial__number')?.textContent, '0.64');
});

test('a late frame of a flick moves the scale at most 32 ms’ worth', async () => {
  // Frames and time by hand: each frame runs when the test says, at the time it says.
  const queued: FrameRequestCallback[] = [];
  const raf = dom.requestAnimationFrame;
  const caf = dom.cancelAnimationFrame;
  const now = performance.now;
  let clockAt = 1000;
  dom.requestAnimationFrame = (fn: FrameRequestCallback) => (queued.push(fn), queued.length);
  dom.cancelAnimationFrame = () => {};
  performance.now = () => clockAt;
  const step = (ms: number) => {
    clockAt += ms;
    const run = queued.splice(0, queued.length);
    act(() => run.forEach((fn) => fn(clockAt)));
  };
  try {
    const log = newLog();
    dial(log, { max: 100 });
    const t = { pointerType: 'touch', pointerId: 2 };
    act(() => pointer(ruler(), 'pointerdown', 600, t));
    for (const x of [560, 520, 480, 440]) {
      act(() => pointer(ruler(), 'pointermove', x, t));
      step(16);
    }
    act(() => pointer(ruler(), 'pointerup', 440, { ...t, buttons: 0 }));
    assert.ok(root().hasAttribute('data-running'), 'a flick of 2.5 px a ms');
    const before = log.inputs.at(-1) ?? 0;
    step(500);
    const moved = Math.abs((log.inputs.at(-1) ?? 0) - before) * 24;
    // 2,400 px for 100 units: 24 px a unit. Uncapped, 500 ms at 2.5 px a ms would be hundreds of px.
    assert.ok(moved <= 2.5 * 32 + 24, `moved ${moved} px in one late frame`);
    assert.ok(moved > 0, 'it moved');
  } finally {
    dom.requestAnimationFrame = raf;
    dom.cancelAnimationFrame = caf;
    performance.now = now;
  }
});

test('the ruler is handed to its drag once: drawing the Dial again adds no listener to it', () => {
  const log = newLog();
  const m = dial(log);
  const el = ruler();
  let added = 0;
  const add = el.addEventListener.bind(el);
  el.addEventListener = ((...args: Parameters<HTMLElement['addEventListener']>) => {
    added += 1;
    return add(...args);
  }) as HTMLElement['addEventListener'];
  const props = { label: 'Glow', min: 0, max: 2, step: 0.01, resetValue: 0, onCommit() {} };
  for (const value of [0.13, 0.27, 0.46, 0.58, 0.71]) m.render(h(Dial, { ...props, value } as DialProps));
  assert.equal(root().querySelector('.pu-dial__number')?.textContent, '0.71', 'it drew again');
  assert.equal(added, 0, 'no listener added to the ruler');
});

test('the reset dot stands where the reset value is on the scale: under the needle there, and nowhere else', async () => {
  for (const [value, more, px] of [
    [7, {}, 0],
    [10, {}, -24],
    [4, {}, 24],
    [7, { min: 0, max: 100 }, 0],
    [10, { min: 0, max: 100 }, -24],
  ] as const) {
    const m = dial(newLog(), { value, defaultValue: undefined, min: undefined, max: undefined, step: 1, resetValue: 7, ...more } as unknown as Partial<DialProps>);
    assert.equal(dotFrom(root()), px, `at ${value}, ${JSON.stringify(more)}`);
    m.unmount();
  }
  const m = dial(newLog(), { value: 7, defaultValue: undefined, min: undefined, max: undefined, step: 1, resetValue: 7 } as unknown as Partial<DialProps>);
  placeAt(ruler(), { left: 0, top: 0, width: 340, height: 52 });
  await act(async () => pointer(ruler(), 'pointerdown', 200));
  await move(ruler(), [192, 176]);
  assert.equal(dotFrom(root()), -24, 'and it moves with the scale while it is dragged');
  await act(async () => pointer(ruler(), 'pointerup', 176));
  m.unmount();
});
