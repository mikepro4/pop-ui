// Applications that answer a gesture with something of their own, on the test file's clock: one that transforms what
// it is given (rounds, clamps), one that refuses (stays, or returns false), one that answers with another value, one
// that applies commits late and is silent meanwhile (CL), one that never applies (N). A part draws what the
// application gives as soon as it gives anything; it holds its commit only through silence, and for at most 400 ms
// from the first commit left unanswered. After every gesture the page sets a value of its own: it is drawn at once and
// the next gesture begins from it (also after a nested control's gesture that ended where it began).
import { dom, drawAt, key, pointer } from './dom.test-helper.ts';
import { frame, useTestClock } from './clock.test-helper.ts';
import { cleanup, mountTree, sizeAll } from './render.test-helper.ts';
import { afterEach, test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h } from 'react';
import { HOLD_MOST } from './commit-hold.ts';
import { within, inHold, newProbe, settle, useConsumer, type Consumer, type Probe } from './consumers.test-helper.ts';
import { Value, type ValueProps } from './value.ts';
import { Dial, type DialProps } from './dial.ts';
import { Frame } from './frame.ts';
import { Handle } from './handle.ts';
import { EaseRow } from './ease-row.ts';
import { BezierPad } from './bezier-pad.ts';
import type { Ease } from '../time/types.ts';

// The tests of a late store's commits held (CL, a refusal, a false answer) stand inside <HoldCommits>, by their names;
// every other test is outside it, as an application is by default.
beforeEach((t) => {
  within.held = /\(CL\)|under CL|answered false|inside <HoldCommits>/.test(t.name) && !/^As on main/.test(t.name);
});


useTestClock();
let unsize: (() => void) | null = null;
afterEach(() => {
  cleanup();
  unsize?.();
  unsize = null;
});

const TRACK = { label: 'Glow', look: 'track', min: 0, max: 2, step: 0.01, resetValue: 0, unit: 's' } as const;

function mountValue(consumer: Consumer, start: number, shape?: (v: number) => number) {
  const probe = newProbe<number>(consumer, start);
  if (shape) probe.shape = shape;
  function Page() {
    const c = useConsumer(probe);
    return h(Value, { ...TRACK, value: c.value, onInput: c.onInput, onCommit: c.onCommit, onCancel: c.onCancel } as ValueProps);
  }
  const t = mountTree(inHold(h(Page)));
  const well = t.q('.pu-value__well');
  drawAt(well, 1, 200, 24);
  return { probe, t, well, number: () => t.q('.pu-value__number').textContent ?? '' };
}

/** Time passing on the file's clock, a frame at a time. */
async function wait(ms: number): Promise<void> {
  for (let left = ms; left > 0; left -= 16) await frame();
}

async function drag(probe: unknown, el: Element, from: number, to: readonly number[], seen?: () => void) {
  await act(async () => pointer(el, 'pointerdown', from));
  for (const x of to) {
    await act(async () => pointer(el, 'pointermove', x));
    await frame();
    seen?.();
  }
  await act(async () => pointer(el, 'pointerup', to.at(-1)!));
  seen?.();
  void probe;
}

async function press(el: Element, name: string): Promise<void> {
  await act(async () => key(el, 'keydown', name));
  await act(async () => key(el, 'keyup', name));
}

// ------------------------------------------------------------------------------------------- transforms and answers

test('T clamping at 1: from the release on, the drawn number never passes 1.00, not for a frame', async () => {
  // During the drag the part draws its own input whenever the store gives nothing new (a clamp that stays at 1.00
  // gives the same value again), as on main; once the gesture ends, what the store gives is drawn, never the commit.
  const v = mountValue('T', 0.64, (n) => Math.min(1, n));
  const shown: string[] = [];
  await drag(v.probe, v.well, 10, [40, 80, 120, 160]);
  shown.push(v.number());
  for (let i = 0; i < 30; i += 1) {
    await frame();
    shown.push(v.number());
  }
  assert.ok(shown.every((n) => Number(n) <= 1), shown.join(' '));
  assert.equal(v.number(), '1.00');
});

test('T rounding to a tenth: what is drawn after each step and after the drag is the store’s rounded value', async () => {
  const v = mountValue('T', 0.6, (n) => Math.round(n * 10) / 10);
  const shown: string[] = [];
  await drag(v.probe, v.well, 10, [33, 61, 87], () => shown.push(v.number()));
  for (let i = 0; i < 30; i += 1) await frame();
  shown.push(v.number());
  assert.ok(shown.every((n) => /0$/.test(n)), shown.join(' '));
  assert.equal(Number(v.number()), v.probe.value());
});

test('R≠ (the commit answered with another value): that value is drawn at once, and the next gesture begins from it', async () => {
  const v = mountValue('R≠', 0.64, () => 0.3);
  await drag(v.probe, v.well, 10, [40, 80]);
  assert.equal(v.number(), '0.30');
  await press(v.well, 'ArrowUp');
  assert.equal(v.probe.commits.at(-1)!.from, 0.3);
});

test('inside <HoldCommits>, R0 (onCommit returns false): back at once to the value given, no bound', async () => {
  const v = mountValue('R0', 0.64);
  await drag(v.probe, v.well, 10, [40, 80]);
  assert.equal(v.number(), '0.64');
  await press(v.well, 'ArrowUp');
  assert.equal(v.probe.commits.at(-1)!.from, 0.64);
});

test('inside <HoldCommits>, R= (refuses, the value stays): the commit shows until the bound, then the value given, once; a second gesture inside the bound begins from the commit, and refused too, the part ends at what the application holds', async () => {
  const v = mountValue('R=', 0.64);
  const shown: string[] = [];
  await drag(v.probe, v.well, 10, [40, 70]);
  const first = v.probe.commits[0]!;
  assert.equal(v.number(), first.value.toFixed(2), 'held');
  await wait(100);
  await press(v.well, 'ArrowUp');
  const second = v.probe.commits[1]!;
  assert.equal(second.from, first.value, 'the second begins where the first ended');
  for (let i = 0; i < Math.ceil(HOLD_MOST / 16) + 4; i += 1) {
    await frame();
    shown.push(v.number());
  }
  assert.equal(v.number(), '0.64', 'what the application holds, never a value it refused');
  const back = shown.indexOf('0.64');
  assert.ok(back > 0 && shown.slice(back).every((n) => n === '0.64'), `once: ${shown.join(' ')}`);
});

test('inside <HoldCommits>, N, gestures every 300 ms: the bound is 400 ms from the FIRST commit left unanswered, not restarted by the next', async () => {
  const v = mountValue('N', 0.64);
  await press(v.well, 'ArrowUp');
  await wait(300);
  await press(v.well, 'ArrowUp');
  assert.equal(v.number(), '0.66', 'the second, held');
  await wait(HOLD_MOST - 300 + 32);
  assert.equal(v.number(), '0.64', 'back at 400 ms from the first');
});

test('inside <HoldCommits>, CL (commits applied late, silent meanwhile): two quick gestures are two exact steps, and nothing drawn goes back', async () => {
  const v = mountValue('CL', 0.64);
  const shown: string[] = [];
  await drag(v.probe, v.well, 10, [40, 70], () => shown.push(v.number()));
  await drag(v.probe, v.well, 70, [100, 130], () => shown.push(v.number()));
  await settle(v.probe);
  shown.push(v.number());
  const [a, b] = v.probe.commits;
  assert.equal(b!.from, a!.value);
  assert.equal(v.probe.value(), b!.value);
  const nums = shown.map(Number);
  assert.ok(nums.every((n, i) => i === 0 || n >= nums[i - 1]!), shown.join(' '));
  await act(async () => void v.probe.history().undo());
  assert.equal(v.probe.value(), a!.value);
  await act(async () => void v.probe.history().undo());
  assert.equal(v.probe.value(), 0.64);
});

test('a page whose value changes during the gesture (an echo of the inputs) is followed at the commit: nothing held', async () => {
  const v = mountValue('E', 0.64);
  await drag(v.probe, v.well, 10, [40, 80]);
  await act(async () => v.probe.set(0.2));
  assert.equal(v.number(), '0.20');
});

// ------------------------------------------------------------------- a nested control's gesture that ended where it began

function mountDial(consumer: Consumer, start: number) {
  const probe = newProbe<number>(consumer, start);
  function Page() {
    const c = useConsumer(probe);
    return h(Dial, { label: 'Glow', unit: 's', min: 0, max: 2, step: 0.01, resetValue: 0, value: c.value, onInput: c.onInput, onCommit: c.onCommit, onCancel: c.onCancel } as DialProps);
  }
  mountTree(inHold(h(Page)));
  return { probe, ruler: dom.document.querySelector<HTMLElement>('.pu-dial__ruler')!, figure: () => dom.document.querySelector('.pu-dial__figure')!.textContent ?? '' };
}

test('Dial at its max, ↑ once (nothing moves): a cancel, not a commit; the page sets 0.5, drawn at once; ↓ begins from 0.5', async () => {
  const d = mountDial('C', 2);
  await press(d.ruler, 'ArrowUp');
  assert.equal(d.probe.commits.length, 0);
  await act(async () => d.probe.set(0.5));
  await wait(32);
  assert.equal(d.figure(), '0.50s');
  await press(d.ruler, 'ArrowDown');
  assert.equal(d.probe.commits.at(-1)!.from, 0.5);
  assert.equal(d.probe.commits.at(-1)!.value, 0.49);
});

function mountEase(which: 'row' | 'pad', start: Ease) {
  const probe = newProbe<Ease>('C', start);
  function Page() {
    const c = useConsumer(probe);
    return which === 'row'
      ? h(EaseRow, { label: 'Arrives', ease: c.value, onInput: c.onInput, onCommit: c.onCommit, onCancel: c.onCancel })
      : h(BezierPad, { ease: c.value, onInput: c.onInput, onCommit: c.onCommit, onCancel: c.onCancel });
  }
  const t = mountTree(inHold(h(Page)));
  return { probe, t };
}
const BEZ = 'cubic-bezier(0.25, 0.1, 0.25, 1)';
const OTHER = 'cubic-bezier(0.1, 0.2, 0.3, 0.4)';

test('BezierPad: a number field ↑ ↓ ↵ (back where it began): the page sets another curve, drawn at once, and a handle’s ↑ begins from it', async () => {
  const p = mountEase('pad', BEZ);
  const input = p.t.q<HTMLInputElement>('.pu-bezierpad__numbers input');
  await act(async () => input.focus());
  await press(input, 'ArrowUp');
  await press(input, 'ArrowDown');
  await act(async () => key(input, 'keydown', 'Enter'));
  await act(async () => input.blur());
  assert.equal(p.probe.commits.length, 0);
  await act(async () => p.probe.set(OTHER));
  await wait(32);
  const knob = dom.document.querySelector<HTMLElement>('.pu-bezierpad__handle')!;
  assert.match(knob.getAttribute('aria-valuetext') ?? '', /0\.10.*0\.20/);
  await press(knob, 'ArrowUp');
  assert.equal(p.probe.commits.at(-1)!.from, OTHER);
});

test('EaseRow: its popover pad’s handle dragged back where it began: the page sets another curve, drawn at once, and ↑ on the row begins from it', async () => {
  const r = mountEase('row', BEZ);
  const glyph = r.t.q('.pu-easerow__glyph');
  await act(async () => (glyph as HTMLElement).click());
  const pad = dom.document.querySelector<HTMLElement>('.pu-popover .pu-bezierpad__pad')!;
  drawAt(pad, 1, 200, 132);
  await act(async () => {});
  const g = dom.document.querySelector('.pu-popover .pu-bezierpad__handle')!;
  const [hx, hy] = /translate\(([-\d.]+) ([-\d.]+)\)/.exec(g.getAttribute('transform')!)!.slice(1).map(Number) as [number, number];
  await act(async () => pointer(pad, 'pointerdown', hx, { y: hy }));
  for (const [x, y] of [[hx + 20, hy], [hx, hy]] as const) {
    await act(async () => pointer(pad, 'pointermove', x, { y }));
    await frame();
  }
  await act(async () => pointer(pad, 'pointerup', hx, { y: hy }));
  assert.equal(r.probe.commits.length, 0);
  await act(async () => r.probe.set(OTHER));
  await wait(32);
  assert.match(r.t.q('.pu-easerow__numbers').textContent ?? '', /\.10 \.20 \.30 \.40/);
  await act(async () => key(dom.document.body, 'keydown', 'Escape'));
  await press(glyph, 'ArrowUp');
  assert.equal(r.probe.commits.at(-1)!.from, OTHER);
});

// --------------------------------------------------------------------------------------------- Handle, its numbers

test('Handle under T clamping across at 0.55: it is never drawn past 55%, and after the drag stands at 55%', async () => {
  unsize = sizeAll('pu-frame__picture', 400, 200);
  const probe = newProbe<{ x: number; y: number }>('T', { x: 0.5, y: 0.5 });
  probe.shape = (v) => ({ x: Math.min(0.55, v.x), y: v.y });
  function Page() {
    const c = useConsumer(probe, (v) => ({ ...v }));
    return h(Frame, { title: 'Glow' }, h(Handle, { kind: 'point', label: 'Glow', x: c.value.x, y: c.value.y, onInput: (p: { x: number; y: number }) => c.onInput(p), onCommit: c.onCommit, onCancel: c.onCancel }));
  }
  const t = mountTree(inHold(h(Page)));
  const b = t.q<HTMLElement>('.pu-handle');
  const lefts: number[] = [];
  await drag(probe, b, 10, [30, 60, 90], () => lefts.push(parseFloat(b.style.left)));
  for (let i = 0; i < 30; i += 1) {
    await frame();
    lefts.push(parseFloat(b.style.left));
  }
  assert.ok(lefts.every((l) => l <= 55), lefts.join(' '));
  assert.equal(b.style.left, '55%');
});
