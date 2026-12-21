import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PRESETS, easeAt, kindOf, parseEase, springOf, toCSS } from './index.ts';

/** linear(…) read as CSS reads it: points with places (filled in evenly where missing), straight between them. */
function readLinear(css: string): { points: { v: number; at: number }[]; at: (p: number) => number } {
  const inner = /^linear\((.*)\)$/.exec(css)![1]!;
  const raw = inner.split(',').map((one) => {
    const [v, pct] = one.trim().split(/\s+/);
    return { v: Number(v), at: pct === undefined ? NaN : Number(pct.slice(0, -1)) / 100 };
  });
  if (Number.isNaN(raw[0]!.at)) raw[0]!.at = 0;
  if (Number.isNaN(raw[raw.length - 1]!.at)) raw[raw.length - 1]!.at = 1;
  for (let i = 1; i < raw.length; i++) raw[i]!.at = Math.max(raw[i]!.at, raw[i - 1]!.at);
  for (let i = 1; i < raw.length - 1; i++) {
    if (!Number.isNaN(raw[i]!.at)) continue;
    let j = i;
    while (Number.isNaN(raw[j]!.at)) j++;
    const from = raw[i - 1]!.at;
    for (let k = i; k < j; k++) raw[k]!.at = from + ((raw[j]!.at - from) * (k - i + 1)) / (j - i + 1);
  }
  const at = (p: number): number => {
    // The last pair that holds p; at a place given twice, the later point.
    let i = 0;
    while (i < raw.length - 2 && raw[i + 1]!.at <= p) i++;
    const a = raw[i]!;
    const b = raw[i + 1]!;
    if (b.at === a.at) return b.v;
    return a.v + ((b.v - a.v) * (p - a.at)) / (b.at - a.at);
  };
  return { points: raw, at };
}

test('the words map to CSS’s keywords; cubic-bezier as it is; steps and hold as steps(n, end)', () => {
  assert.equal(toCSS('linear'), 'linear');
  assert.equal(toCSS('in'), 'ease-in');
  assert.equal(toCSS('out'), 'ease-out');
  assert.equal(toCSS('in-out'), 'ease-in-out');
  assert.equal(toCSS('hold'), 'steps(1, end)');
  assert.equal(toCSS('smooth'), 'linear');
  assert.equal(toCSS('nonsense'), 'linear');
  assert.equal(toCSS('steps(4)'), 'steps(4, end)');
  assert.equal(toCSS('cubic-bezier(0.16,1,0.3,1)'), 'cubic-bezier(0.16, 1, 0.3, 1)');
});

test('each preset’s linear() has at most 64 points and stays within 0.002 of it at 1,001 points', () => {
  const linears = PRESETS.filter((p) => kindOf(p.ease) === 'spring' || kindOf(p.ease) === 'points');
  assert.equal(linears.length, 12);
  for (const { id, ease } of linears) {
    const css = toCSS(ease);
    const { points, at } = readLinear(css);
    assert.ok(points.length <= 64, `${id}: ${points.length} points`);
    const span = springOf(ease)?.duration;
    let worst = 0;
    for (let i = 0; i <= 1000; i++) {
      const p = i / 1000;
      worst = Math.max(worst, Math.abs(at(p) - easeAt(ease, p, span)));
    }
    assert.ok(worst <= 0.002, `${id}: ${worst}`);
  }
});

test('a spring is written over the seconds asked for: squeezed into a shorter span', () => {
  const ease = 'spring(0.6, 0.3)';
  const { at } = readLinear(toCSS(ease, 0.3));
  for (let i = 0; i <= 1000; i++) assert.ok(Math.abs(at(i / 1000) - easeAt(ease, i / 1000, 0.3)) <= 0.002);
  // Over twice its duration it settles half-way and rests.
  const long = readLinear(toCSS(ease, 1.2));
  assert.ok(Math.abs(long.at(0.75) - 1) <= 0.002);
});

test('a cut is written as two points at one place', () => {
  const css = toCSS('curve(0.3, 0, 0.42, 0.12, 0.5, 0.3, 0.5, 0.3, 0.5, 0.7, 0.5, 0.7, 0.58, 0.88, 0.7, 1)');
  const { points, at } = readLinear(css);
  const twice = points.filter((pt) => pt.at === 0.5);
  assert.equal(twice.length, 2, css);
  assert.ok(Math.abs(at(0.4999) - 0.3) < 0.002);
  assert.ok(Math.abs(at(0.5) - 0.7) < 0.002);
});

test('at most 64 points even for wild curves; past 0.002 only where 64 cannot follow it', () => {
  // Thirty hops, and the bounciest spring read over three times its duration.
  const handles = (i: number): number[] => {
    const from = (i - 1) / 30;
    return [Math.round((from + 1 / 90) * 1e4) / 1e4, 1.3, Math.round((from + 2 / 90) * 1e4) / 1e4, 1.3];
  };
  const nums = handles(1);
  for (let i = 1; i < 30; i++) nums.push(Math.round((i / 30) * 1e4) / 1e4, i % 2 ? 1 : 0.2, ...handles(i + 1));
  const wild = `curve(${nums.join(', ')})`;
  assert.equal(kindOf(wild), 'points');
  for (const [ease, seconds] of [[wild, undefined], ['spring(0.3, 0.9)', 3], ['spring(10, 0.9)', undefined]] as const) {
    const { points, at } = readLinear(toCSS(ease, seconds));
    assert.ok(points.length <= 64, `${ease}: ${points.length}`);
    let worst = 0;
    for (let i = 0; i <= 1000; i++) worst = Math.max(worst, Math.abs(at(i / 1000) - easeAt(ease, i / 1000, seconds)));
    // A spring of bounce 0.9 stays within 0.008; thirty hops cannot be followed by 64 lines, only drawn roughly.
    assert.ok(worst <= (ease === wild ? 0.2 : 0.008), `${ease}: ${worst}`);
  }
  // The bounciest spring: past 0.002, within 0.008.
  const { at } = readLinear(toCSS('spring(1, 0.9)'));
  let worst = 0;
  for (let i = 0; i <= 1000; i++) worst = Math.max(worst, Math.abs(at(i / 1000) - easeAt('spring(1, 0.9)', i / 1000)));
  assert.ok(worst <= 0.008, String(worst));
});

test('what toCSS writes for a word, a cubic-bezier or steps reads back through parseEase as the same easing', () => {
  for (const ease of ['linear', 'hold', 'in', 'out', 'in-out', 'steps(1)', 'steps(4)', 'cubic-bezier(0.3, 0.1, 0.25, 1)']) {
    const back = parseEase(toCSS(ease));
    // steps(1) and hold are one curve; toCSS writes both as steps(1, end), read back as hold.
    assert.equal(back, ease === 'steps(1)' ? 'hold' : ease, ease);
  }
});
