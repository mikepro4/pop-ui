// BezierPad, rendered by React 19 over a small DOM: a handle's drag (inputs, one commit spelled to four decimals, Esc),
// snapping and ⌃, the arrow keys, a spring without handles, a pad drawn at half its size, the numbers, double-click,
// no render per move.
import { dom, drawAt, frame, key, pointer } from './dom.test-helper.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, Profiler, useState } from 'react';
import { bezierOf } from '../time/ease.ts';
import type { Ease } from '../time/types.ts';
import { BezierPad, moveHandle, type BezierPadProps } from './bezier-pad.ts';
import type { Commit } from './types.ts';
import { mountTree } from './render.test-helper.ts';

type Log = { inputs: string[]; commits: Commit<Ease>[]; cancels: string[]; renders: number };

function pad(start: Ease, more: Partial<BezierPadProps> = {}, scale = 1, follow = true) {
  const log: Log = { inputs: [], commits: [], cancels: [], renders: 0 };
  function Probe() {
    const [ease, setEase] = useState<Ease>(start);
    return h(
      Profiler,
      { id: 'pad', onRender: () => void (log.renders += 1) },
      h(BezierPad, {
        ease,
        onInput: (e: Ease) => {
          log.inputs.push(e);
          if (follow) setEase(e);
        },
        onCommit: (c: Commit<Ease>) => {
          log.commits.push(c);
          setEase(c.value);
        },
        onCancel: (from: Ease) => {
          log.cancels.push(from);
          setEase(from);
        },
        ...more,
      }),
    );
  }
  const t = mountTree(h(Probe));
  const box = t.q('.pu-bezierpad__pad');
  // The pad lays itself out at its first measure (200 by 132) and is drawn at `scale` of that.
  drawAt(box, scale, 200, 132);
  return { log, ...t, box, root: t.q('.pu-bezierpad') };
}

const handles = () => [...dom.document.querySelectorAll<SVGGElement & HTMLElement>('.pu-bezierpad__handle')];
const where = (g: Element): [number, number] => {
  const m = /translate\(([-\d.]+) ([-\d.]+)\)/.exec(g.getAttribute('transform') ?? '')!;
  return [Number(m[1]), Number(m[2])];
};

async function drag(box: Element, from: [number, number], moves: readonly [number, number][], more: { ctrlKey?: boolean; release?: boolean } = {}, scale = 1) {
  await act(async () => pointer(box, 'pointerdown', from[0] * scale, { y: from[1] * scale }));
  for (const [x, y] of moves)
    await act(async () => {
      pointer(box, 'pointermove', x * scale, { y: y * scale, ctrlKey: more.ctrlKey ?? false });
      await frame();
    });
  if (more.release !== false) {
    const [x, y] = moves.at(-1)!;
    await act(async () => pointer(box, 'pointerup', x * scale, { y: y * scale }));
  }
}


test('a group with two sliders, each saying both its values; four numbers under it; its kind on the root', () => {
  const t = pad('cubic-bezier(0.16, 1, 0.3, 1)');
  assert.equal(t.root.getAttribute('role'), 'group');
  assert.equal(t.root.getAttribute('aria-label'), 'Curve');
  assert.equal(t.root.getAttribute('data-kind'), 'curve');
  const [a, b] = handles();
  assert.equal(a!.getAttribute('role'), 'slider');
  assert.equal(a!.getAttribute('aria-label'), 'Handle leaving the keyframe before');
  assert.equal(a!.getAttribute('aria-valuetext'), 'time 0.16, value 1.00');
  assert.equal(b!.getAttribute('aria-label'), 'Handle arriving at the keyframe');
  assert.equal(t.host.querySelectorAll('.pu-bezierpad__numbers input').length, 4);
  t.unmount();
});

test('a handle dragged 40 px commits once a curve spelled to four decimals; Esc cancels', async () => {
  const t = pad('cubic-bezier(0.25, 0.25, 0.75, 0.75)');
  const start = where(handles()[0]!);
  await drag(t.box, start, [[start[0] + 10, start[1]], [start[0] + 25, start[1] - 7], [start[0] + 40, start[1] - 13]]);
  assert.ok(t.log.inputs.length >= 2);
  assert.equal(t.log.commits.length, 1);
  const c = t.log.commits[0]!;
  assert.match(c.gesture, /^drag:\d+$/);
  assert.equal(c.label, 'Curve');
  assert.match(c.value, /^cubic-bezier\((-?\d+(\.\d{1,4})?, ){3}-?\d+(\.\d{1,4})?\)$/);
  assert.ok(bezierOf(c.value)![0] > 0.25);
  const next = where(handles()[0]!);
  await drag(t.box, next, [[next[0] + 10, next[1]], [next[0] + 20, next[1]]], { release: false });
  await act(async () => key(t.box, 'keydown', 'Escape'));
  await act(async () => pointer(t.box, 'pointerup', next[0] + 20, { y: next[1] }));
  assert.equal(t.log.commits.length, 1);
  assert.deepEqual(t.log.cancels, [c.value]);
  t.unmount();
});

test('within 6 px of a third x snaps, and with ⌃ it does not; y snaps to level at its key', async () => {
  const t = pad('cubic-bezier(0.2, 0.4, 0.8, 0.6)');
  const s = where(handles()[0]!);
  // A third of the time is at 12 + 176 / 3 = 70.67 px.
  await drag(t.box, s, [[s[0] + 10, s[1]], [72, s[1]]]);
  assert.equal(bezierOf(t.log.commits[0]!.value)![0], 0.3333);
  const s2 = where(handles()[0]!);
  await drag(t.box, s2, [[s2[0] - 10, s2[1]], [73, s2[1]]], { ctrlKey: true });
  assert.notEqual(bezierOf(t.log.commits[1]!.value)![0], 0.3333);
  t.unmount();
  const u = pad('cubic-bezier(0.2, 0.4, 0.8, 0.9)');
  const h2 = where(handles()[1]!);
  // y of 1 in this pad's range: find the y of the line through the top of the square.
  const box = dom.document.querySelector('.pu-bezierpad__box')!;
  const top = Number(box.getAttribute('y'));
  await drag(u.box, h2, [[h2[0], h2[1] - 10], [h2[0] + 4, top + 3]]);
  assert.equal(bezierOf(u.log.commits[0]!.value)![3], 1);
  u.unmount();
});

test('drawn at scale 0.5, a handle stays under the pointer', async () => {
  const t = pad('cubic-bezier(0.25, 0.25, 0.75, 0.75)', {}, 0.5);
  const s = where(handles()[0]!);
  await drag(t.box, s, [[s[0] + 10, s[1]], [s[0] + 30, s[1] - 20]], {}, 0.5);
  const after = where(handles()[0]!);
  assert.ok(Math.abs(after[0] - (s[0] + 30)) < 0.6 && Math.abs(after[1] - (s[1] - 20)) < 0.6, `${after} vs ${[s[0] + 30, s[1] - 20]}`);
  t.unmount();
});

test('arrow keys: 0.01, ⇧ 0.1, ⌥ 0.001 on each axis, one commit a press; x held within 0 and 1', async () => {
  const t = pad('cubic-bezier(0.5, 0.5, 0.5, 0.5)');
  const press = async (name: string, more: { shiftKey?: boolean; altKey?: boolean } = {}) =>
    act(async () => {
      key(handles()[0]!, 'keydown', name, more);
      key(handles()[0]!, 'keyup', name, more);
    });
  await press('ArrowRight');
  await press('ArrowUp', { shiftKey: true });
  await press('ArrowLeft', { altKey: true });
  assert.deepEqual(t.log.commits.map((c) => bezierOf(c.value)!.slice(0, 2)), [[0.51, 0.5], [0.51, 0.6], [0.509, 0.6]]);
  assert.ok(t.log.commits.every((c) => /^key:\d+$/.test(c.gesture)));
  for (let i = 0; i < 8; i++) await press('ArrowRight', { shiftKey: true });
  assert.equal(bezierOf(t.log.commits.at(-1)!.value)![0], 1);
  t.unmount();
});

test('a spring shows no handles; the numbers give their room to the line that says what it is', () => {
  const t = pad('spring(0.6, 0.3)');
  assert.equal(handles().length, 0);
  assert.equal(t.root.getAttribute('data-kind'), 'spring');
  const row = t.q('.pu-bezierpad__numbers');
  assert.ok(row !== null && row.hasAttribute('data-note'), 'the numbers’ room is kept');
  assert.equal(row.querySelectorAll('input').length, 0);
  assert.equal(row.querySelector('.pu-bezierpad__note')!.textContent, 'A spring: set it by its feel');
  t.unmount();
});

test('a number typed is one commit of the whole curve, to four decimals', async () => {
  const t = pad('cubic-bezier(0.25, 0.1, 0.25, 1)');
  const input = t.host.querySelector<HTMLInputElement>('.pu-bezierpad__numbers input')!;
  await act(async () => input.focus());
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(dom.HTMLInputElement.prototype, 'value')!.set!;
    setter.call(input, '0.1234');
    input.dispatchEvent(new dom.Event('input', { bubbles: true }));
  });
  await act(async () => key(input, 'keydown', 'Enter'));
  assert.equal(t.log.commits.length, 1);
  assert.equal(t.log.commits[0]!.value, 'cubic-bezier(0.1234, 0.1, 0.25, 1)');
  assert.equal(t.log.commits[0]!.from, 'cubic-bezier(0.25, 0.1, 0.25, 1)');
  t.unmount();
});

test('double-click a handle: back to its corner, one commit; no render per move of a drag', async () => {
  const t = pad('cubic-bezier(0.3, 0.2, 0.6, 0.9)', {}, 1, false);
  await act(async () => void handles()[1]!.dispatchEvent(new dom.MouseEvent('dblclick', { bubbles: true })));
  assert.equal(t.log.commits[0]!.value, 'cubic-bezier(0.3, 0.2, 1, 1)');
  const s = where(handles()[0]!);
  await act(async () => pointer(t.box, 'pointerdown', s[0], { y: s[1] }));
  await act(async () => {
    pointer(t.box, 'pointermove', s[0] + 10, { y: s[1] });
    await frame();
  });
  const at = t.log.renders;
  for (let i = 1; i < 30; i++)
    await act(async () => {
      pointer(t.box, 'pointermove', s[0] + 10 + i, { y: s[1] - i / 2 });
      await frame();
    });
  assert.equal(t.log.renders, at);
  await act(async () => pointer(t.box, 'pointerup', s[0] + 40, { y: s[1] - 15 }));
  assert.equal(t.log.commits.length, 2);
  t.unmount();
});

test('a handle is held within 0 and 1 in time and ±4 in value, to four decimals', () => {
  assert.deepEqual(moveHandle([0.2, 0.3, 0.7, 0.9], 0, 1.5, 9), [1, 4, 0.7, 0.9]);
  assert.deepEqual(moveHandle([0.2, 0.3, 0.7, 0.9], 1, -0.5, -9.123456), [0.2, 0.3, 0, -4]);
  assert.deepEqual(moveHandle([0.2, 0.3, 0.7, 0.9], 1, 0.123456, 1.000049), [0.2, 0.3, 0.1235, 1]);
});

test('under a finger the four numbers are readouts whose tap opens the Dial in a sheet: one commit of the whole curve; what happens inside it is not the pad’s', async () => {
  const commits: Commit<Ease>[] = [];
  function Touch() {
    const [ease, setEase] = useState<Ease>('cubic-bezier(0.25, 0.1, 0.25, 1)');
    return h('div', { 'data-density': 'touch' }, h(BezierPad, { ease, onCommit: (c: Commit<Ease>) => { commits.push(c); setEase(c.value); } }));
  }
  const t = mountTree(h(Touch));
  await act(async () => {});
  const readouts = t.host.querySelectorAll<HTMLElement>('.pu-dialfield__readout');
  assert.equal(readouts.length, 4);
  assert.equal(t.host.querySelectorAll('.pu-bezierpad__numbers input').length, 0);
  await act(async () => readouts[0]!.click());
  const ruler = dom.document.querySelector<HTMLElement>('.pu-sheet-layer:not([data-closing]) .pu-dial__ruler')!;
  assert.ok(ruler, 'the Dial in a sheet');
  // A right click and a press inside the Dial's sheet: no menu of the pad's.
  await act(async () => void ruler.dispatchEvent(new dom.MouseEvent('contextmenu', { bubbles: true, cancelable: true })));
  assert.ok(dom.document.querySelector('[role="menu"][aria-label="Curve menu"]') === null, 'not the pad’s menu');
  await act(async () => {
    key(ruler, 'keydown', 'ArrowRight');
    key(ruler, 'keyup', 'ArrowRight');
  });
  assert.equal(commits.length, 1);
  assert.match(commits[0]!.value, /^cubic-bezier\(0\.26, 0\.1, 0\.25, 1\)$/);
  t.unmount();
});

test('a number of the pad opens one menu, the number’s, by a right click and by a hold; the pad’s own ground still opens the pad’s', async () => {
  const t = pad('cubic-bezier(0.3, 0.12, 0.62, 0.9)');
  const menus = () => Array.from(dom.document.querySelectorAll('[role="menu"]')).map((m) => m.getAttribute('aria-label'));
  const number = t.root.querySelector<HTMLElement>('.pu-value')!;
  const field = number.querySelector('input')!;
  await act(async () => void field.dispatchEvent(new dom.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 10, clientY: 10 })));
  assert.equal(menus().length, 1, `one menu: ${menus().join(', ')}`);
  assert.notEqual(menus()[0], 'Curve menu', 'the number’s');
  await act(async () => key(dom.document.querySelector('[role="menu"]')!, 'keydown', 'Escape'));
  await act(async () => pointer(number.querySelector('.pu-value__prefix') ?? field, 'pointerdown', 20, { pointerType: 'touch', pointerId: 501 }));
  await act(async () => new Promise((done) => setTimeout(done, 520)));
  assert.equal(menus().length, 1, `one menu after a hold: ${menus().join(', ')}`);
  assert.notEqual(menus()[0], 'Curve menu');
  await act(async () => pointer(number, 'pointerup', 20, { pointerType: 'touch', pointerId: 501 }));
  await act(async () => key(dom.document.querySelector('[role="menu"]')!, 'keydown', 'Escape'));
  await act(async () => new Promise((done) => setTimeout(done, 100)));
  await act(async () => void t.box.dispatchEvent(new dom.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 10, clientY: 10 })));
  assert.deepEqual(menus(), ['Curve menu'], 'its ground: its own');
  t.unmount();
});

test('the pad that holds the long press keeps a held finger from selecting its words or showing the callout; its numbers stay text', async () => {
  const { readFileSync } = await import('node:fs');
  const css = readFileSync(new URL('../styles/components/bezier-pad.css', import.meta.url), 'utf8');
  const rule = (selector: string) => new RegExp(`\\n  ${selector.replace(/[.[\]"():,]/g, '\\$&')} \\{\\n([\\s\\S]*?)\\n  \\}\\n`).exec(css)?.[1] ?? '';
  const root = rule('.pu-bezierpad');
  assert.match(root, /^ {4}user-select: none;$/m);
  assert.match(root, /^ {4}-webkit-user-select: none;$/m);
  assert.match(root, /^ {4}-webkit-touch-callout: none;$/m);
  const fields = rule('.pu-bezierpad :is(input, textarea, [contenteditable])');
  assert.match(fields, /^ {4}user-select: text;$/m);
  assert.match(fields, /^ {4}-webkit-user-select: text;$/m);
});
