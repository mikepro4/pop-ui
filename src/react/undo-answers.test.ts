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
import { act, createElement as h, useState } from 'react';
import { HOLD_MOST } from './commit-hold.ts';
import { within, inHold, newProbe, settle, typeInto, useConsumer, type Consumer, type Probe } from './consumers.test-helper.ts';
import { Value, type ValueProps } from './value.ts';
import { Dial, type DialProps } from './dial.ts';
import { Frame } from './frame.ts';
import { Handle } from './handle.ts';
import { EaseRow } from './ease-row.ts';
import { Focus } from './focus-point.ts';
import { Lights } from './lights.ts';
import { BezierPad } from './bezier-pad.ts';
import { CurveEditor } from './curve-editor.ts';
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

test('inside <HoldCommits>, a number of a part answered false: its field too shows at once what the application holds, and ↑ steps from that', async () => {
  const TRACKS = [{ id: 'o', name: 'Opacity', keys: [{ id: 'a', t: 0, v: 0, ease: 'linear' }, { id: 'b', t: 1, v: 100, ease: 'cubic-bezier(0.2, 0, 0.7, 1)' }] }];
  const LIGHTS = { zoom: 1, x: 0, y: 0, turn: 0, edge: 2, aspect: 1.78, reading: 'sequence', sequence: [[0, '#000000'], [1, '#ffffff']], lights: [{ id: 'a', x: 0.37, y: 0.58, rx: 0.42, ry: 0.23, angle: 15, strength: 0.65 }] };
  let asked = 0;
  const events = { onInput() {}, onCancel() {}, onCommit: () => ((asked += 1), false) };
  const parts = {
    BezierPad: () => h(BezierPad, { ease: 'cubic-bezier(0.2, 0, 0.8, 1)', ...events } as never),
    CurveEditor: () => h(CurveEditor, { tracks: TRACKS, length: 2, fps: 24, defaultSelected: ['b'], ...events } as never),
    Focus: () => h(Focus, { picture: null, ratio: 1.6, value: { x: 0.5, y: 0.5, crop: { left: 0.2, top: 0.2, right: 0.8, bottom: 0.8 } }, ...events } as never),
    Lights: () => h(Lights, { value: LIGHTS, defaultSelected: ['a'], ...events } as never),
  };
  for (const [name, part] of Object.entries(parts))
    for (const at of [0, 2]) {
      asked = 0;
      const t = mountTree(inHold(part()));
      const field = [...t.host.querySelectorAll<HTMLInputElement>('.pu-value__input')].at(at)!;
      const was = field.value;
      const what = `${name}, its ${at ? 'third' : 'first'} number`;
      await act(async () => field.focus());
      await typeInto(field, '0.01');
      await act(async () => key(field, 'keydown', 'Enter'));
      assert.deepEqual([asked, field.value], [1, was], what);
      await act(async () => key(field, 'keydown', 'ArrowUp'));
      const by = Number(field.value) - Number(was);
      assert.ok(by > 0 && by <= 1, `${what}: ${was}, then ${field.value}`);
      cleanup();
    }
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

test('inside <HoldCommits>, CL, a chain: a drag, ↑, the first commit lands, ↑ again; then a drag: every commit begins where the one before ended, and nothing drawn goes back', async () => {
  const v = mountValue('CL', 0.64);
  const shown: number[] = [];
  const look = () => shown.push(Number(v.number()));
  await drag(v.probe, v.well, 10, [40, 70], look);
  await act(async () => v.probe.tick());
  await press(v.well, 'ArrowUp');
  look();
  await act(async () => v.probe.tick());
  look();
  assert.equal(v.probe.value(), v.probe.commits[0]!.value, 'the first commit has landed, the second not yet');
  await press(v.well, 'ArrowUp');
  look();
  await drag(v.probe, v.well, 70, [90, 100], look);
  await settle(v.probe);
  await settle(v.probe);
  look();
  const c = v.probe.commits;
  assert.equal(c.length, 4);
  for (let i = 1; i < c.length; i += 1) assert.equal(c[i]!.from, c[i - 1]!.value, `commit ${i + 1} begins where ${i} ended`);
  assert.ok(shown.every((n, i) => i === 0 || n >= shown[i - 1]!), shown.join(' '));
  assert.equal(v.probe.value(), c.at(-1)!.value);
  for (let i = c.length - 1; i >= 0; i -= 1) {
    await act(async () => void v.probe.history().undo());
    assert.equal(v.probe.value(), c[i]!.from);
  }
});

test('inside <HoldCommits>, CL: Esc on a key run begun from a held commit hands back the value the application gives, never the held one', async () => {
  const v = mountValue('CL', 0.64);
  await drag(v.probe, v.well, 10, [40, 70]);
  await act(async () => key(v.well, 'keydown', 'ArrowUp'));
  await act(async () => key(dom.document.body, 'keydown', 'Escape'));
  assert.deepEqual(v.probe.cancels, [0.64], 'what the application holds');
});

test('outside <HoldCommits> (the default), CL: as on main, a second gesture begins from the value given (the provider is the answer)', async () => {
  const v = mountValue('CL', 0.64);
  await drag(v.probe, v.well, 10, [40, 70]);
  await press(v.well, 'ArrowUp');
  assert.equal(v.probe.commits[1]!.from, 0.64);
});


// ------------------------------------------------------------- outside the provider: ordinary stores, exactly as main
// Pages that answer at once with something of their own, and the outcome main gives for each (measured on main): a
// clamp, also from the clamp itself; a rounding, also back to where it was; refusals. Outside <HoldCommits> a part
// follows what it is given, so each ends as on main. A drag, then ↑, then time.
type Rule = { name: string; start: number; echo: boolean; apply: 'clamp' | 'tenth' | 'leave' | 'from'; ret: false | undefined; main: { atRelease: string; afterKey: string; after: string; page: number; commits: number[][] } };
const RULES: Rule[] = [
  { name: "clamp 1.0, echo, from 0.64", start: 0.64, echo: true, apply: 'clamp', ret: undefined, main: { atRelease: '1.00', afterKey: '1.00', after: '1.00', page: 1, commits: [[0.64, 1.24], [1, 1.01]] } },
  { name: "clamp 1.0, commits only, from 0.64", start: 0.64, echo: false, apply: 'clamp', ret: undefined, main: { atRelease: '1.00', afterKey: '1.00', after: '1.00', page: 1, commits: [[0.64, 1.24], [1, 1.01]] } },
  { name: "clamp 1.0, echo, from AT the clamp", start: 1, echo: true, apply: 'clamp', ret: undefined, main: { atRelease: '1.00', afterKey: '1.00', after: '1.00', page: 1, commits: [[1, 1.6], [1, 1.01]] } },
  { name: "clamp 1.0, commits only, from AT the clamp", start: 1, echo: false, apply: 'clamp', ret: undefined, main: { atRelease: '1.00', afterKey: '1.00', after: '1.00', page: 1, commits: [[1, 1.6], [1, 1.01]] } },
  { name: "round to tenths, echo", start: 0.6, echo: true, apply: 'tenth', ret: undefined, main: { atRelease: '1.20', afterKey: '1.20', after: '1.20', page: 1.2, commits: [[0.6, 1.2], [1.2, 1.21]] } },
  { name: "round to tenths, commits only", start: 0.6, echo: false, apply: 'tenth', ret: undefined, main: { atRelease: '1.20', afterKey: '1.20', after: '1.20', page: 1.2, commits: [[0.6, 1.2], [1.2, 1.21]] } },
  { name: "round to tenths, commits only, the drag ends where it rounds back", start: 0.6, echo: false, apply: 'tenth', ret: undefined, main: { atRelease: '0.60', afterKey: '0.60', after: '0.60', page: 0.6, commits: [[0.6, 0.62], [0.6, 0.61]] } },
  { name: "R= refuses by leaving the value", start: 0.64, echo: false, apply: 'leave', ret: undefined, main: { atRelease: '0.64', afterKey: '0.64', after: '0.64', page: 0.64, commits: [[0.64, 1.24], [0.64, 0.65]] } },
  { name: "R-from refuses by setting from", start: 0.64, echo: false, apply: 'from', ret: undefined, main: { atRelease: '0.64', afterKey: '0.64', after: '0.64', page: 0.64, commits: [[0.64, 1.24], [0.64, 0.65]] } },
  { name: "R0 refuses and returns false", start: 0.64, echo: false, apply: 'leave', ret: false, main: { atRelease: '0.64', afterKey: '0.64', after: '0.64', page: 0.64, commits: [[0.64, 1.24], [0.64, 0.65]] } },
];
async function answered(r: Rule) {
  const commits: { from: number; value: number }[] = [];
  let now = r.start;
  const shape = (v: number) => (r.apply === 'clamp' ? Math.min(v, 1) : Math.round(v * 10) / 10);
  function Page() {
    const [value, setValue] = useState(r.start);
    now = value;
    return h(Value, {
      ...TRACK,
      value,
      onInput: (v: number) => {
        if (r.echo && (r.apply === 'clamp' || r.apply === 'tenth')) setValue(shape(v));
      },
      onCommit: (c: { from: number; value: number }) => {
        commits.push(c);
        if (r.apply === 'clamp' || r.apply === 'tenth') setValue(shape(c.value));
        else if (r.apply === 'from') setValue(c.from);
        return r.ret;
      },
      onCancel: (v: number) => setValue(v),
    } as ValueProps);
  }
  const t = mountTree(inHold(h(Page)));
  const well = t.q('.pu-value__well');
  drawAt(well, 1, 200, 24);
  const moves = r.name.includes('rounds back') ? [14, 16, 12] : [30, 50, 70];
  await act(async () => pointer(well, 'pointerdown', 10));
  for (const x of moves) {
    await act(async () => pointer(well, 'pointermove', x));
    await frame();
  }
  await act(async () => pointer(well, 'pointerup', moves.at(-1)!));
  const atRelease = t.q('.pu-value__number').textContent;
  await press(well, 'ArrowUp');
  const afterKey = t.q('.pu-value__number').textContent;
  await wait(HOLD_MOST + 50);
  return { atRelease, afterKey, after: t.q('.pu-value__number').textContent, page: now, commits: commits.map((c) => [c.from, c.value]) };
}
for (const r of RULES)
  test(`outside <HoldCommits>, as on main: ${r.name}`, async () => {
    const got = await answered(r);
    assert.deepEqual(got, r.main);
  });

test('inside <HoldCommits>: a clamp the value was already at looks like silence: the drag is drawn held until the bound, then the clamp; a page that returns false for it is drawn back at once', async () => {
  const r = RULES.find((x) => x.name === 'clamp 1.0, commits only, from AT the clamp')!;
  const got = await answered(r);
  assert.equal(got.atRelease, '1.60', 'held: the store gave nothing new');
  assert.equal(got.after, '1.00', 'after the bound, what the store gives');
  cleanup();
  const refused = await answered({ ...r, ret: false });
  assert.equal(refused.atRelease, '1.00', 'answered false: at once');
});

test('inside <HoldCommits>: a rounding that lands back where the value was looks like silence until the bound; one that changes it is drawn at once', async () => {
  const back = await answered(RULES.find((x) => x.name.includes('rounds back'))!);
  assert.equal(back.atRelease, '0.62');
  assert.equal(back.after, '0.60');
  cleanup();
  const on = await answered(RULES.find((x) => x.name === 'round to tenths, commits only')!);
  assert.equal(on.atRelease, '1.20');
});
