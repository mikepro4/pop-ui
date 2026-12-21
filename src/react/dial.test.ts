// The Dial: a drag is inputs and one commit; a flick runs on and commits once at rest; a finger stops a run; a
// second finger is ten times finer; minus and plus commit once a run; reset and a double press; typing after
// 330 ms, in place or on the pad; its keys; Esc cancels; what assistive technology hears; every state.
import { dom, frame, pointer, watchWindowListeners } from './dom.test-helper.ts';
import { cleanup, fire, mount, press, same, typeKey, wait } from './render.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useState } from 'react';
import { buttonStep, Dial, dialSpan, slowFactor } from './dial.ts';
import type { Commit } from './types.ts';

afterEach(cleanup);

type Log = { inputs: [number, string][]; commits: Commit<number>[]; cancels: [number, string][] };

function dial(extra: Record<string, unknown> = {}, wrap?: Record<string, string>) {
  const log: Log = { inputs: [], commits: [], cancels: [] };
  function Host() {
    const [v, setV] = useState(1);
    return h(Dial, {
      label: 'Glow',
      unit: 's',
      value: v,
      min: 0,
      max: 2,
      step: 0.01,
      resetValue: 0,
      onInput: (x: number, g: string) => log.inputs.push([x, g]),
      onCommit: (c: Commit<number>) => {
        log.commits.push(c);
        setV(c.value);
      },
      onCancel: (from: number, g: string) => log.cancels.push([from, g]),
      ...extra,
    });
  }
  const m = mount(wrap ? h('div', wrap, h(Host)) : h(Host));
  const q = (s: string) => m.find(s)!;
  return { m, log, ruler: q('.pu-dial__ruler'), root: q('.pu-dial') };
}

async function drag(el: Element, xs: number[], more: { pointerType?: string; pointerId?: number; release?: boolean; keys?: { shiftKey?: boolean; altKey?: boolean } } = {}) {
  const { pointerType = 'mouse', pointerId = 1, release = true, keys = {} } = more;
  await act(async () => pointer(el, 'pointerdown', xs[0] ?? 0, { pointerType, pointerId, ...keys }));
  for (const x of xs.slice(1)) {
    await act(async () => {
      pointer(el, 'pointermove', x, { pointerType, pointerId, ...keys });
      await frame();
    });
  }
  if (release) await act(async () => pointer(el, 'pointerup', xs[xs.length - 1] ?? 0, { pointerType, pointerId, buttons: 0 }));
}

test('measures: the span held between 480 and 2,400 px; minus and plus a hundredth of a long range; finer when slow', () => {
  assert.equal(dialSpan({ min: 0, max: 2, step: 0.01, pixelsPerStep: 8 }), 1600);
  assert.equal(dialSpan({ min: 0, max: 1, step: 0.1, pixelsPerStep: 8 }), 480);
  assert.equal(dialSpan({ min: 0, max: 100, step: 0.01, pixelsPerStep: 8 }), 2400);
  assert.equal(dialSpan({ step: 1, pixelsPerStep: 8 }), null);
  assert.equal(buttonStep({ min: 0, max: 2, step: 0.01 }), 0.01);
  assert.equal(buttonStep({ min: 0, max: 1000, step: 1 }), 10);
  assert.equal(slowFactor(1), 1);
  assert.equal(slowFactor(0), 0.2);
});

test('a mouse drag: the scale slides under the still needle, inputs on every move, one commit at the release', async () => {
  const { log, ruler } = dial();
  await drag(ruler, [300, 290, 260, 220]);
  assert.ok(log.inputs.length >= 3);
  const gesture = log.inputs[0]![1];
  assert.match(gesture, /^dial:\d+$/);
  assert.ok(log.inputs.every(([, g]) => g === gesture));
  assert.equal(log.commits.length, 1);
  assert.equal(log.commits[0]!.from, 1);
  assert.equal(log.commits[0]!.gesture, gesture);
  assert.equal(log.commits[0]!.value, 1.1, 'moving the scale 80 px to the left brings ten steps under the needle');
});

test('⇧ and ⌥ on a mouse drag: ten times and a tenth', async () => {
  const a = dial();
  await drag(a.ruler, [300, 296, 292], { keys: { shiftKey: true } });
  assert.ok(Math.abs(a.log.commits[0]!.value - 1.1) < 1e-9);
  cleanup();
  const b = dial();
  await drag(b.ruler, [300, 260, 220], { keys: { altKey: true } });
  assert.ok(Math.abs(b.log.commits[0]!.value - 1.01) < 1e-9);
});

test('a flick runs on, slowing, with inputs each frame and one commit at rest under the same gesture', async () => {
  const { log, ruler, root } = dial({ max: 100 });
  await drag(ruler, [300, 260, 210, 150], { pointerType: 'touch' });
  assert.ok(root.hasAttribute('data-running'), 'still running after the lift');
  assert.equal(log.commits.length, 0, 'nothing committed while it runs');
  const gesture = log.inputs[0]![1];
  const atLift = log.inputs.length;
  await wait(500);
  assert.ok(log.inputs.length > atLift + 3, 'inputs as it runs');
  for (let i = 0; i < 40 && root.hasAttribute('data-running'); i += 1) await wait(100);
  assert.ok(!root.hasAttribute('data-running'));
  assert.equal(log.commits.length, 1);
  assert.equal(log.commits[0]!.gesture, gesture);
  assert.ok(log.commits[0]!.value > log.inputs[atLift - 1]![0], 'it went on past where the finger lifted');
});

test('a finger landing on a running ruler stops it: the run commits there, and a new gesture begins', async () => {
  const { log, ruler, root } = dial({ max: 100 });
  await drag(ruler, [300, 260, 210, 150], { pointerType: 'touch' });
  assert.ok(root.hasAttribute('data-running'));
  await wait(60);
  await act(async () => pointer(ruler, 'pointerdown', 200, { pointerType: 'touch', pointerId: 2 }));
  assert.ok(!root.hasAttribute('data-running'));
  assert.equal(log.commits.length, 1);
  await act(async () => pointer(ruler, 'pointerup', 200, { pointerType: 'touch', pointerId: 2, buttons: 0 }));
  assert.equal(log.commits.length, 1, 'a tap after it commits nothing more');
});

test('a second finger on the Dial makes the next moves ten times finer, and the chip says so', async () => {
  const { log, ruler, root } = dial();
  await act(async () => pointer(ruler, 'pointerdown', 300, { pointerType: 'touch', pointerId: 1 }));
  await act(async () => {
    pointer(ruler, 'pointermove', 280, { pointerType: 'touch', pointerId: 1 });
    await frame();
  });
  await act(async () => pointer(ruler, 'pointerdown', 100, { pointerType: 'touch', pointerId: 2 }));
  const before = log.inputs[log.inputs.length - 1]![0];
  await act(async () => {
    pointer(ruler, 'pointermove', 200, { pointerType: 'touch', pointerId: 1 });
    await frame();
  });
  const after = log.inputs[log.inputs.length - 1]![0];
  assert.ok(Math.abs(after - before - 0.01) < 1e-9, '80 px at a tenth is one step');
  assert.equal(root.getAttribute('data-fine'), '0.1');
  assert.equal(root.querySelector('.pu-dial__fine')!.textContent, 'Fine × 0.1');
  await act(async () => pointer(ruler, 'pointerup', 200, { pointerType: 'touch', pointerId: 1, buttons: 0 }));
  await act(async () => pointer(ruler, 'pointerup', 100, { pointerType: 'touch', pointerId: 2, buttons: 0 }));
  await wait(20);
  assert.equal(log.commits.length, 1);
});

test('Esc during a drag cancels: onCancel with where it began, nothing committed', async () => {
  const { log, ruler } = dial();
  await drag(ruler, [300, 280, 260], { release: false });
  fire(dom, new dom.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
  assert.deepEqual(log.cancels.map(([v]) => v), [1]);
  assert.equal(log.commits.length, 0);
  await act(async () => pointer(ruler, 'pointerup', 260, { buttons: 0 }));
  assert.equal(log.commits.length, 0);
});

test('minus pressed three times within 500 ms: three inputs and one commit', async () => {
  const { m, log } = dial();
  const [minus] = m.all('.pu-dial__step');
  press(minus!);
  press(minus!);
  press(minus!);
  assert.equal(log.inputs.length, 3);
  assert.equal(log.commits.length, 0);
  await wait(560);
  assert.equal(log.commits.length, 1);
  assert.ok(Math.abs(log.commits[0]!.value - 0.97) < 1e-9);
  assert.match(log.commits[0]!.gesture, /^step:/);
});

test('Reset and a double press on the figure each commit the reset value once; a press types only after 330 ms', async () => {
  const { m, log } = dial();
  press(m.find('.pu-dial__reset')!);
  assert.equal(log.commits.length, 1);
  assert.equal(log.commits[0]!.value, 0);
  assert.equal(log.commits[0]!.label, 'Glow reset');
  cleanup();
  const b = dial();
  const figure = b.m.find('.pu-dial__figure')!;
  fire(figure, new dom.MouseEvent('click', { bubbles: true, detail: 1 }));
  fire(figure, new dom.MouseEvent('click', { bubbles: true, detail: 2 }));
  assert.equal(b.log.commits.length, 1);
  assert.equal(b.log.commits[0]!.value, 0);
  await wait(360);
  same(b.m.find('.pu-dial__input'), null, 'a double press never types');
  press(b.m.find('.pu-dial__figure')!);
  same(b.m.find('.pu-dial__input'), null);
  await wait(360);
  const input = b.m.find<HTMLInputElement>('.pu-dial__input')!;
  assert.ok(input);
  input.value = '+0.5';
  typeKey(input, 'Enter');
  assert.equal(b.log.commits.length, 2, 'a change typed in place commits once');
  assert.equal(b.log.commits[1]!.value, 0.5);
});

test('typing in place takes sums and units, and says a figure out of range', async () => {
  const { m, log } = dial();
  press(m.find('.pu-dial__figure')!);
  await wait(360);
  const input = m.find<HTMLInputElement>('.pu-dial__input')!;
  input.value = '500ms';
  typeKey(input, 'Enter');
  assert.equal(log.commits[0]!.value, 0.5);
  assert.match(log.commits[0]!.gesture, /^type:/);
  press(m.find('.pu-dial__figure')!);
  await wait(360);
  const again = m.find<HTMLInputElement>('.pu-dial__input')!;
  again.value = '9';
  typeKey(again, 'Enter');
  assert.equal(log.commits[1]!.value, 2);
  assert.equal(dom.document.querySelector('[data-pop-ui-announcer]')!.textContent, 'Between 0 and 2: set to 2');
});

test('the pad: “-12” then Done commits −12; past max is set to max with the note; ⌫, point and minus edit it', async () => {
  const { m, log } = dial({ min: -100, max: 100, typing: 'pad' });
  press(m.find('.pu-dial__figure')!);
  await wait(360);
  const key = (k: string) => dom.document.querySelector<HTMLElement>(`.pu-pad__key[data-key="${k}"]`)!;
  assert.ok(dom.document.querySelector('.pu-sheet[data-modal]'), 'a modal sheet');
  for (const k of ['1', '2', 'minus']) press(key(k));
  assert.equal(dom.document.querySelector('.pu-pad__number')!.textContent, '-12');
  press(key('done'));
  assert.equal(log.commits[0]!.value, -12);
  assert.match(log.commits[0]!.gesture, /^pad:/);
  press(m.find('.pu-dial__figure')!);
  await wait(360);
  for (const k of ['5', '0', '0', 'delete', 'point', '5']) press(key(k));
  assert.equal(dom.document.querySelector('.pu-pad__number')!.textContent, '50.5');
  for (const k of ['delete', 'delete', 'delete', 'delete', '9', '9', '9']) press(key(k));
  assert.ok(dom.document.querySelector('.pu-pad[data-error]'), 'the line turns the danger colour');
  assert.equal(dom.document.querySelector('.pu-pad__line')!.textContent, 'Between -100 and 100: set to 100');
  press(key('done'));
  assert.equal(log.commits[1]!.value, 100);
  same(dom.document.querySelector('.pu-pad'), null);
});

test('its keys: arrows step (⇧ ten, ⌥ a tenth), Page ten, Home and End the limits; a held key commits on key up', () => {
  const { log, ruler } = dial();
  const k = (name: string, more: { shiftKey?: boolean; altKey?: boolean } = {}) => {
    typeKey(ruler, name, more);
    fire(ruler, new dom.KeyboardEvent('keyup', { key: name, bubbles: true }));
    return log.commits[log.commits.length - 1]!.value;
  };
  assert.equal(k('ArrowRight'), 1.01);
  assert.equal(k('ArrowUp', { shiftKey: true }), 1.11);
  assert.equal(k('ArrowDown', { altKey: true }), 1.109);
  assert.equal(k('PageDown'), 1.009);
  assert.equal(k('Home'), 0);
  assert.equal(k('End'), 2);
  assert.ok(log.commits.every((c) => /^key:/.test(c.gesture)));
});

test('assistive technology: a slider with the unit’s name; the figure and the steps named', () => {
  const { m, ruler } = dial();
  assert.equal(ruler.getAttribute('role'), 'slider');
  assert.equal(ruler.getAttribute('aria-label'), 'Glow');
  assert.equal(ruler.getAttribute('aria-valuetext'), '1.00 seconds');
  assert.equal(ruler.getAttribute('aria-valuemin'), '0');
  assert.equal(m.find('.pu-dial__figure')!.getAttribute('aria-label'), 'Glow: 1.00 seconds. Press to type, press twice to reset.');
  const [minus, plus] = m.all('.pu-dial__step');
  assert.equal(minus!.getAttribute('aria-label'), 'Less glow by 0.01');
  assert.equal(plus!.getAttribute('aria-label'), 'More glow by 0.01');
});

test('render: rest, keyed, between, mixed, disabled with its reason, compact', () => {
  let keyed = 0;
  const a = dial({ keyed: 'here', onKey: () => (keyed += 1) });
  assert.equal(a.root.getAttribute('data-keyed'), 'here');
  assert.equal(a.m.find('.pu-dial__key')!.getAttribute('aria-pressed'), 'true');
  press(a.m.find('.pu-dial__key')!);
  assert.equal(keyed, 1);
  cleanup();
  const b = dial({ keyed: 'some', onKey: () => {} });
  assert.equal(b.m.find('.pu-dial__key')!.getAttribute('data-keyed'), 'some');
  cleanup();
  const c = dial({ mixed: true });
  assert.equal(c.root.getAttribute('data-mixed'), 'true');
  assert.equal(c.m.find('.pu-dial__number')!.textContent, 'Mixed');
  assert.equal(c.ruler.getAttribute('aria-valuetext'), 'Mixed');
  cleanup();
  const d = dial({ disabled: 'Locked by the layer' });
  assert.equal(d.root.getAttribute('data-disabled'), 'true');
  assert.equal(d.m.find('.pu-dial__reason')!.textContent, 'Locked by the layer');
  assert.equal(d.ruler.getAttribute('aria-disabled'), 'true');
  cleanup();
  const e = dial({ compact: true }, { 'data-density': 'touch' });
  same(e.m.find('.pu-dial__foot'), null);
  assert.ok(e.ruler);
});

test('disabled: no gesture starts', async () => {
  const { log, ruler } = dial({ disabled: true });
  await drag(ruler, [300, 260, 220]);
  typeKey(ruler, 'ArrowUp');
  assert.equal(log.inputs.length, 0);
  assert.equal(log.commits.length, 0);
});

test('a long press or a right click on the name or the figure opens its menu', async () => {
  let menus = 0;
  const { m } = dial({ onMenu: () => (menus += 1) });
  const right = new dom.MouseEvent('contextmenu', { bubbles: true, cancelable: true });
  fire(m.find('.pu-dial__name')!, right);
  assert.equal(menus, 1);
  assert.ok(right.defaultPrevented);
  fire(m.find('.pu-dial__figure')!, new dom.PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch', pointerId: 5, clientX: 100, clientY: 100 }));
  await wait(480);
  assert.equal(menus, 2);
});

test('unmounted while running: no listener left, nothing more said', async () => {
  const watch = watchWindowListeners();
  const { m, log, ruler } = dial({ max: 100 });
  await drag(ruler, [300, 260, 210, 150], { pointerType: 'touch' });
  const said = log.inputs.length;
  m.unmount();
  await wait(100);
  assert.equal(log.inputs.length, said);
  assert.equal(log.commits.length, 0);
  assert.equal(watch.live(), 0);
  watch.stop();
});
