// ValueRange: the ends drag by the hand's travel and never cross, the span carries both, one commit of both a gesture;
// the keys of each end, resets, its targets, what a reader hears, its states, and two Dials under a finger.
import { dom, key, pointer } from './dom.test-helper.ts';
import { useTestClock } from './clock.test-helper.ts';
import { cleanup, mountTree } from './render.test-helper.ts';
import { afterEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h } from 'react';
import { drag, escape, laneOf, mountPart, press, twice, type Tree } from './numbers.test-helper.ts';
import type { Two } from './two-numbers.ts';
import { ValueRange, partAt, type ValueRangeProps } from './value-range.ts';
import { ValueRow } from './value-row.ts';

useTestClock();
afterEach(() => {
  cleanup();
  mock.timers.reset();
  dom.document.documentElement.removeAttribute('data-density');
});

const LEVELS = { label: 'Levels', min: 0, max: 1, step: 0.01, resetValue: [0, 1] as Two };
const end = (t: Tree, i: number): HTMLElement => t.host.querySelectorAll<HTMLElement>('.pu-range__end')[i]!;
const span = (t: Tree): HTMLElement => t.q('.pu-range__span');
const place = (t: Tree): string[] => ['--pu-range-from', '--pu-range-to'].map((name) => t.q('.pu-range__lane').style.getPropertyValue(name));
const across = (px: number, from = 100): [number, number][] => [[from, 10], ...Array.from({ length: 5 }, (_, i) => [from + (px * (i + 1)) / 5, 10] as [number, number])];
function range(start: Two, more: object = {}, consumer: 'E' | 'C' = 'E') {
  const m = mountPart<Two, ValueRangeProps>(ValueRange, consumer, start, { ...LEVELS, ...more });
  if (!('loading' in more)) laneOf(m.t);
  return m;
}

test('a press on an end changes nothing; 40 px of a 200 px track over 0 to 1 is 0.2, inputs and one commit of both', async () => {
  const { probe, t } = range([0.1, 0.9]);
  await drag(end(t, 0), [[25, 10]]);
  assert.deepEqual([probe.inputs.length, probe.commits.length], [0, 0]);
  await drag(end(t, 0), across(40, 25));
  assert.equal(probe.commits.length, 1);
  const { value, from, label, gesture } = probe.commits[0]!;
  assert.deepEqual([value, from, label], [[0.3, 0.9], [0.1, 0.9], 'Levels']);
  assert.match(gesture, /^drag:/);
  assert.deepEqual(place(t), ['0.3', '0.9']);
});

test('the ends cannot cross: each stops at the other less the gap', async () => {
  const { probe, t } = range([0.1, 0.6], { gap: 0.05 });
  await drag(end(t, 0), across(180));
  assert.deepEqual(probe.value(), [0.55, 0.6]);
  await drag(end(t, 1), across(-180));
  assert.deepEqual([probe.value(), probe.commits.length], [[0.55, 0.6], 1], 'already there: nothing to commit');
  assert.ok(probe.inputs.every(([a, b]) => b - a >= 0.05 - 1e-9));
});

test('the span carries both ends, their distance kept, and stops at both limits; without moveSpan it does not', async () => {
  const { probe, t } = range([0.2, 0.5]);
  await drag(span(t), across(60));
  assert.deepEqual([probe.commits[0]!.value, probe.commits[0]!.from, probe.commits[0]!.label], [[0.5, 0.8], [0.2, 0.5], 'Levels']);
  await drag(span(t), across(190));
  assert.deepEqual(probe.value(), [0.7, 1]);
  await drag(span(t), across(-199));
  assert.deepEqual(probe.value(), [0, 0.3]);
  assert.equal(probe.commits.length, 3);
  cleanup();
  const still = range([0.2, 0.5], { moveSpan: false });
  await drag(span(still.t), across(60));
  assert.equal(still.probe.inputs.length, 0);
});

test('while it is dragged the ends are written by hand, and the tag says the value over what moves', async () => {
  const { probe, t, draws } = range([0.2, 0.5], { unit: 's' }, 'C');
  const before = draws.count;
  await drag(end(t, 1), across(40), { release: false });
  assert.deepEqual(place(t), ['0.2', '0.7']);
  assert.equal(t.q('.pu-range__tag').textContent, '0.70');
  assert.equal(t.q('.pu-range').getAttribute('data-dragging'), 'to');
  assert.equal(end(t, 1).getAttribute('aria-valuetext'), '0.70 seconds');
  assert.ok(draws.count - before <= 1, `${draws.count - before} draws`);
  await escape();
  assert.deepEqual([place(t), probe.cancels, probe.commits.length], [['0.2', '0.5'], [[0.2, 0.5]], 0]);
  assert.ok(t.q('.pu-range__tag') === null);
  await drag(span(t), across(40), { release: false });
  assert.equal(t.q('.pu-range__tag').textContent, '0.40 – 0.70');
  await act(async () => pointer(laneOf(t), 'lostpointercapture', 0));
  assert.deepEqual([probe.cancels.length, probe.commits.length], [2, 0], 'a lost pointer is a cancel');
});

test('the keys of an end: steps, ⇧ ten, ⌥ a tenth, the pages, and Home and End to what the other leaves', async () => {
  const { probe, t } = range([0.2, 0.5], { gap: 0.1 });
  const steps: [string, object, Two][] = [
    ['ArrowRight', {}, [0.21, 0.5]],
    ['ArrowDown', {}, [0.2, 0.5]],
    ['ArrowUp', { shiftKey: true }, [0.3, 0.5]],
    ['ArrowLeft', { altKey: true }, [0.299, 0.5]],
    ['PageDown', {}, [0.199, 0.5]],
    ['End', {}, [0.4, 0.5]],
    ['ArrowUp', {}, [0.4, 0.5]],
    ['Home', {}, [0, 0.5]],
  ];
  for (const [name, keys, to] of steps) {
    await press(end(t, 0), name, 0, keys);
    assert.deepEqual(probe.value(), to, name);
  }
  assert.equal(probe.commits.length, steps.length - 1, 'the press that went nowhere committed nothing');
  await press(end(t, 1), 'Home');
  assert.deepEqual(probe.value(), [0, 0.1]);
  await press(end(t, 1), 'End');
  assert.deepEqual(probe.value(), [0, 1]);
});

test('a held arrow is one commit; one end’s arrow still held as the other is dragged ends first, as its own', async () => {
  const { probe, t } = range([0.2, 0.5], {}, 'C');
  await press(end(t, 0), 'ArrowRight', 9);
  assert.deepEqual([probe.commits.length, probe.commits[0]!.value], [1, [0.3, 0.5]]);
  await press(end(t, 0), 'ArrowRight', 4, {}, false);
  await drag(end(t, 1), across(40), { pointerType: 'touch' });
  await act(async () => key(end(t, 0), 'keyup', 'ArrowRight'));
  assert.deepEqual(probe.commits.slice(1).map((c) => [c.from, c.value]), [
    [[0.3, 0.5], [0.35, 0.5]],
    [[0.35, 0.5], [0.35, 0.7]],
  ]);
});

test('keys on one end while the other is dragged are left alone', async () => {
  const { probe, t } = range([0.2, 0.5]);
  await drag(end(t, 1), across(40), { release: false });
  await press(end(t, 0), 'ArrowRight', 2);
  await act(async () => pointer(end(t, 1), 'pointerup', 140));
  assert.deepEqual([probe.commits.length, probe.value()], [1, [0.2, 0.7]]);
});

test('a double press: on an end that end, on the bare track both, each one commit', async () => {
  const { probe, t } = range([0.2, 0.5]);
  await twice(end(t, 1));
  assert.deepEqual([probe.value(), probe.commits.length, probe.commits[0]!.label], [[0.2, 1], 1, 'Levels reset']);
  await twice(t.q('.pu-range__groove'));
  assert.deepEqual([probe.value(), probe.commits.length], [[0, 1], 2]);
  await twice(t.q('.pu-range__groove'));
  assert.equal(probe.commits.length, 2, 'at its reset already: nothing');
});

test('the bare track moves nothing', async () => {
  const { probe, t } = range([0.4, 0.5]);
  await drag(t.q('.pu-range__groove'), across(80, 10));
  assert.equal(probe.inputs.length, 0);
});

test('the ends’ room is parted in the middle; two ends in one place at a limit: the one that can move has it all', () => {
  assert.equal(partAt(0.2, 0.4), 0.30000000000000004);
  assert.equal(partAt(0.5, 0.5), 0.5);
  assert.ok(partAt(1, 1) > 1, 'at the most, from has the room');
  assert.ok(partAt(0, 0) < 0, 'at the least, to has');
});

test('a reader: a group by its name, each end a slider whose limits are what the other leaves it', async () => {
  const { t } = range([0.1, 0.9], { gap: 0.1 });
  assert.deepEqual([t.q('.pu-range__box').getAttribute('role'), t.q('.pu-range__box').getAttribute('aria-label')], ['group', 'Levels']);
  const said = (i: number): (string | null)[] => ['role', 'aria-label', 'aria-valuemin', 'aria-valuemax', 'aria-valuenow', 'aria-valuetext'].map((name) => end(t, i).getAttribute(name));
  assert.deepEqual(said(0), ['slider', 'Levels, from', '0', '0.8', '0.1', '0.10']);
  assert.deepEqual(said(1), ['slider', 'Levels, to', '0.2', '1', '0.9', '0.90']);
  await press(end(t, 1), 'PageDown');
  assert.equal(end(t, 0).getAttribute('aria-valuemax'), '0.7');
  cleanup();
  assert.equal(end(range([0, 1], { names: ['Darkest', 'Lightest'] }).t, 0).getAttribute('aria-label'), 'Levels, darkest');
});

test('its states: one look each; off, nothing moves; mixed, the first drag begins from the first value', async () => {
  const states: [object, string][] = [
    [{}, 'rest'],
    [{ mixed: true }, 'mixed'],
    [{ keyed: 'here' }, 'keyed'],
    [{ keyed: 'some' }, 'between'],
    [{ error: 'Too narrow' }, 'error'],
    [{ disabled: 'Locked' }, 'disabled'],
    [{ loading: true }, 'loading'],
  ];
  for (const [more, state] of states) {
    const { probe, t } = range([0.2, 0.5], more);
    assert.equal(t.q('.pu-range').getAttribute('data-state'), state);
    if (state === 'loading') assert.ok(t.q('[role="slider"]') === null);
    else {
      await drag(end(t, 0), across(20));
      assert.equal(probe.commits.length, state === 'disabled' ? 0 : 1, state);
      if (state === 'mixed') assert.deepEqual(probe.commits[0]!.from, [0.2, 0.5]);
      if (state === 'disabled') assert.equal(dom.document.getElementById(end(t, 0).getAttribute('aria-describedby')!)?.textContent, 'Locked');
    }
    cleanup();
  }
});

test('its menu resets both; uncontrolled it keeps its own numbers, and gives a form both', async () => {
  const commits: Two[] = [];
  const t = mountTree(h(ValueRange, { ...LEVELS, name: 'levels', defaultValue: [0.2, 0.5], onCommit: (c) => void commits.push(c.value) }));
  laneOf(t);
  await drag(end(t, 0), across(20));
  assert.deepEqual([commits, [...t.host.querySelectorAll<HTMLInputElement>('input[type="hidden"]')].map((i) => [i.name, i.value])], [[[0.3, 0.5]], [['levels', '0.3'], ['levels', '0.5']]]);
  await act(async () => void t.q('.pu-range__groove').dispatchEvent(new dom.MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: 5, clientY: 5 })));
  await act(async () => (dom.document.querySelector('[data-pu-line="reset"]') as HTMLElement).click());
  assert.deepEqual(commits.at(-1), [0, 1]);
});

test('its menu while several are shown: Reset is on also where the one given stands at it, and sets them all', async () => {
  for (const mixed of [false, true]) {
    const { probe, t } = range([0, 1], { mixed });
    await act(async () => void t.q('.pu-range__groove').dispatchEvent(new dom.MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: 5, clientY: 5 })));
    const reset = dom.document.querySelector<HTMLElement>('[data-pu-line="reset"]')!;
    assert.equal(reset.getAttribute('aria-disabled') === 'true', !mixed);
    await act(async () => reset.click());
    assert.deepEqual(probe.commits.map((c) => [c.value, c.from]), mixed ? [[[0, 1], [0, 1]]] : []);
    cleanup();
  }
});

test('a reset value that is no number: nothing to go back to, by the menu, the track or that end; the other end goes back to its own', async () => {
  for (const mixed of [false, true]) {
    const { probe, t } = range([0.2, 0.5], { mixed, resetValue: [NaN, 1] });
    await act(async () => void t.q('.pu-range__groove').dispatchEvent(new dom.MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: 5, clientY: 5 })));
    const reset = dom.document.querySelector<HTMLElement>('[data-pu-line="reset"]')!;
    assert.equal(reset.getAttribute('aria-disabled'), 'true');
    await act(async () => reset.click());
    await twice(t.q('.pu-range__groove'));
    await twice(end(t, 0));
    assert.equal(probe.commits.length, 0);
    await twice(end(t, 1));
    assert.deepEqual(probe.commits.map((c) => c.value), [[0.2, 1]]);
    cleanup();
  }
});

test('the part going away mid-drag is one cancel', async () => {
  const { probe, t } = range([0.2, 0.5]);
  await drag(end(t, 0), across(20), { release: false });
  t.unmount();
  assert.deepEqual([probe.commits.length, probe.cancels], [0, [[0.2, 0.5]]]);
});

test('in a row under a finger: a tap opens a sheet with the track whole and two Dials, each a commit of both', async () => {
  dom.document.documentElement.setAttribute('data-density', 'touch');
  const { probe, t } = mountPart<Two, ValueRangeProps>(ValueRange, 'E', [0.2, 0.5], LEVELS, (part) => h(ValueRow.Custom, { label: 'Levels', children: part }));
  assert.equal(t.q('button').getAttribute('aria-label'), 'Levels: 0.20 – 0.50');
  await act(async () => t.q('.pu-value-row__name').click());
  const sheet = dom.document.querySelector<HTMLElement>('[role="dialog"]')!;
  assert.equal(sheet.querySelectorAll('.pu-range__lane').length, 1);
  const rulers = [...sheet.querySelectorAll<HTMLElement>('.pu-dial__ruler')];
  assert.deepEqual(rulers.map((r) => r.getAttribute('aria-label')), ['Levels, from', 'Levels, to']);
  await press(rulers[0]!, 'ArrowUp', 1);
  await press(rulers[1]!, 'ArrowUp', 0);
  assert.deepEqual(probe.commits.map((c) => c.value), [[0.22, 0.5], [0.22, 0.51]]);
  assert.equal(rulers[0]!.getAttribute('aria-valuemax'), '0.51');
  const lane = sheet.querySelector<HTMLElement>('.pu-range__lane')!;
  assert.equal(lane.style.getPropertyValue('--pu-range-to'), '0.51', 'the track at the top moves with them');
  const plus = [...sheet.querySelectorAll<HTMLElement>('.pu-dial__step')];
  await act(async () => plus[1]!.click());
  await act(async () => plus[3]!.click());
  await escape();
  assert.deepEqual(probe.commits.slice(2).map((c) => c.value), [[0.23, 0.51], [0.23, 0.52]], 'a run on one, then on the other: a commit each');
});

/** A track whose most and whose ends are off the step. */
const ODD = { label: 'Odd', min: 0, max: 12.3456, step: 0.1, resetValue: [0, 12.3456] as Two };
const held = (at: Two, gap = 0): boolean => at[0] >= 0 && at[1] <= 12.3456 && at[1] - at[0] >= gap - 1e-9;

test('off the step, the ends never cross nor pass the range: by the keys, with a gap and without', async () => {
  const { probe, t } = range([3.3333, 12.3456], ODD);
  await press(end(t, 0), 'End');
  assert.deepEqual(probe.value(), [12.3456, 12.3456]);
  await press(end(t, 0), 'ArrowUp');
  assert.deepEqual(probe.value(), [12.3456, 12.3456]);
  await press(end(t, 0), 'Home');
  await press(end(t, 1), 'Home');
  assert.deepEqual(probe.value(), [0, 0]);
  await press(end(t, 1), 'End');
  assert.deepEqual(probe.value(), [0, 12.3456]);
  assert.ok(probe.inputs.every((at) => held(at)));
  cleanup();
  const gapped = range([3.3333, 12.3456], { ...ODD, gap: 0.55 });
  await press(end(gapped.t, 0), 'End');
  assert.deepEqual(gapped.probe.value(), [11.7956, 12.3456]);
  assert.equal(end(gapped.t, 1).getAttribute('aria-valuemin'), '12.3456');
  await press(end(gapped.t, 0), 'PageDown', 3);
  await press(end(gapped.t, 1), 'Home');
  assert.ok(gapped.probe.inputs.every((at) => held(at, 0.55)), JSON.stringify(gapped.probe.inputs));
});

test('off the step, dragged: an end to the other and past, the span to both limits with its width whole', async () => {
  const { probe, t } = range([3.3333, 9.1234], { ...ODD, gap: 0.25 });
  await drag(end(t, 0), across(180));
  assert.deepEqual(probe.value(), [8.8734, 9.1234]);
  await drag(end(t, 1), across(180));
  assert.deepEqual(probe.value(), [8.8734, 12.3456]);
  await drag(end(t, 1), across(-180));
  assert.deepEqual(probe.value(), [8.8734, 9.1234]);
  assert.ok(probe.inputs.every((at) => held(at, 0.25)));
  cleanup();
  const moved = range([0.1, 5.6], ODD);
  await drag(span(moved.t), across(190));
  assert.deepEqual(moved.probe.value(), [6.8456, 12.3456]);
  await drag(span(moved.t), across(-190));
  assert.deepEqual(moved.probe.value(), [0, 5.5]);
  assert.ok(moved.probe.inputs.every((at) => held(at) && Math.abs(at[1] - at[0] - 5.5) < 1e-9), JSON.stringify(moved.probe.inputs));
  assert.ok(moved.probe.inputs.every((at) => at.every((n) => String(n).length < 9)), 'and none carries the dust of a sum');
});

test('steps are the track’s own, not counted from where the other end leaves an end', async () => {
  const { probe, t } = range([0.123, 0.5], { step: 0.1, precision: 3, gap: 0.05 });
  await drag(end(t, 1), across(20));
  assert.deepEqual(probe.value(), [0.123, 0.6]);
});

test('off the step, on the Dials: dragged, stepped and typed, neither passes the other nor the range', async () => {
  dom.document.documentElement.setAttribute('data-density', 'touch');
  const { probe, t } = mountPart<Two, ValueRangeProps>(ValueRange, 'E', [3.3333, 12.3456], ODD, (part) => h(ValueRow.Custom, { label: 'Odd', children: part }));
  await act(async () => t.q('button').click());
  const all = (selector: string): HTMLElement[] => [...dom.document.querySelectorAll<HTMLElement>(`[role="dialog"] ${selector}`)];
  const ruler = (i: number): HTMLElement => all('.pu-dial__ruler')[i]!;
  await drag(ruler(0), across(-900, 950));
  assert.deepEqual(probe.value(), [12.3, 12.3456], 'the last step of the ruler before the other end');
  await press(ruler(0), 'End');
  assert.deepEqual(probe.value(), [12.3456, 12.3456]);
  await press(ruler(0), 'Home');
  await press(ruler(1), 'PageDown', 2);
  mock.timers.enable({ apis: ['setTimeout'] });
  const before = probe.value()[1];
  await act(async () => all('.pu-dial__step')[1]!.click());
  await act(async () => mock.timers.tick(600));
  assert.deepEqual(probe.value(), [0.1, before], 'plus is a step of the track');
  await act(async () => all('.pu-dial__figure')[0]!.click());
  await act(async () => mock.timers.tick(400));
  for (const digit of ['9', '9']) await act(async () => dom.document.querySelector<HTMLElement>(`.pu-pad__key[data-key="${digit}"]`)!.click());
  await act(async () => dom.document.querySelector<HTMLElement>('.pu-pad__key[data-key="done"]')!.click());
  assert.deepEqual(probe.value(), [before, before], 'typed past the other, it stops there');
  assert.ok(probe.inputs.every((at) => held(at)) && probe.commits.every((c) => held(c.value)));
});

test('on the Dials too a step is the track’s own, wherever the other end stands', async () => {
  dom.document.documentElement.setAttribute('data-density', 'touch');
  const spec = { ...LEVELS, step: 0.1, precision: 3, gap: 0.05 };
  const { probe, t } = mountPart<Two, ValueRangeProps>(ValueRange, 'E', [0.123, 0.5], spec, (part) => h(ValueRow.Custom, { label: 'Levels', children: part }));
  await act(async () => t.q('button').click());
  mock.timers.enable({ apis: ['setTimeout'] });
  await act(async () => dom.document.querySelectorAll<HTMLElement>('[role="dialog"] .pu-dial__step')[3]!.click());
  await act(async () => mock.timers.tick(600));
  assert.deepEqual(probe.value(), [0.123, 0.6]);
  await drag(dom.document.querySelectorAll('[role="dialog"] .pu-dial__ruler')[1]!, across(-150, 300));
  const tenths = probe.value()[1] * 10;
  assert.ok(tenths > 6 && Math.abs(tenths - Math.round(tenths)) < 1e-9, `a whole number of steps: ${probe.value()}`);
});

test('a limit with more decimals than the step keeps is reached by End as by a drag', async () => {
  const most = { ...ODD, max: 12.0126 };
  const { probe, t } = range([3, 12.0126], most);
  await press(end(t, 0), 'End');
  assert.deepEqual(probe.value(), [12.0126, 12.0126]);
  await press(end(t, 0), 'Home');
  await drag(end(t, 0), across(199));
  await drag(end(t, 0), across(199));
  assert.deepEqual(probe.value(), [12.0126, 12.0126]);
});

test('the second Dial’s ticks are counted from the track’s least, as its steps are', async () => {
  dom.document.documentElement.setAttribute('data-density', 'touch');
  for (const [from, px] of [[0.123, -98.4], [0, null]] as const) {
    const { t } = mountPart<Two, ValueRangeProps>(ValueRange, 'E', [from, 0.9], LEVELS, (part) => h(ValueRow.Custom, { label: 'Levels', children: part }));
    await act(async () => t.q('button').click());
    const second = dom.document.querySelectorAll<HTMLElement>('[role="dialog"] .pu-dial')[1]!;
    assert.equal(second.querySelector('.pu-dial__ruler')!.hasAttribute('data-counted'), px !== null);
    assert.equal(second.style.getPropertyValue('--pu-dial-from'), px === null ? '' : `${px}px`);
    cleanup();
  }
});
