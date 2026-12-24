// BezierPad, rendered by React 19 over a small DOM: a handle's drag (inputs, one commit spelled to four decimals, Esc),
// snapping and ⌃, the arrow keys, a spring without handles, a pad drawn at half its size, the numbers, double-click,
// no render per move.
import { dom, drawAt, frame, key, pointer } from './dom.test-helper.ts';
import { mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, Profiler, useState } from 'react';
import { bezierOf } from '../time/ease.ts';
import type { Ease } from '../time/types.ts';
import { BezierPad, moveHandle, paintPad, type BezierPadProps } from './bezier-pad.ts';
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

test('the row of its numbers reads left to right in any page by the page’s own attribute, which the fields in it go by', () => {
  // A field asks :dir() where its letter and its room go: a direction set by a style alone is not told to it.
  const t = pad('cubic-bezier(0.16, 1, 0.3, 1)');
  assert.equal(t.q('.pu-bezierpad__numbers').getAttribute('dir'), 'ltr');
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

test('where a handle came to rest is said of a drag that was taken, not of one the application refused', async () => {
  const said = () => dom.document.querySelector('[data-pop-ui-announcer]')?.textContent ?? '';
  dom.document.querySelector('[data-pop-ui-announcer]')?.replaceChildren();
  const refused = pad('cubic-bezier(0.4, 0.2, 0.6, 0.8)', { onCommit: (() => false) as unknown as BezierPadProps['onCommit'] });
  const from = where(handles()[0]!);
  await drag(refused.box, from, [[from[0] + 40, from[1]]], { ctrlKey: true });
  assert.equal(said(), '');
  refused.unmount();
  const taken = pad('cubic-bezier(0.4, 0.2, 0.6, 0.8)');
  await drag(taken.box, from, [[from[0] + 40, from[1]]], { ctrlKey: true });
  assert.match(said(), /^time 0\.6\d, value 0\.20?$/);
  taken.unmount();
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

test('a handle is held from the press, and let go when the press came to nothing: a hold that opened the menu, a second finger, the pointer taken back', async () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  const t = pad('in-out');
  try {
    const drawn = (): number => t.root.parentElement!.querySelectorAll('.pu-bezierpad[data-dragging], .pu-bezierpad__handle[data-held]').length;
    const at = where(handles()[0]!);
    const finger = { pointerType: 'touch', y: at[1] };
    const other = { pointerType: 'touch', pointerId: 2 };
    for (const [what, go] of [
      ['a hold', () => mock.timers.tick(460)],
      ['a second finger', () => pointer(dom.document.body, 'pointerdown', 300, other)],
      ['taken back', () => pointer(t.box, 'pointercancel', at[0], finger)],
    ] as const) {
      await act(async () => pointer(t.box, 'pointerdown', at[0], finger));
      assert.equal(drawn(), 2, `${what}: held`);
      await act(async () => go());
      await act(async () => pointer(t.box, 'pointermove', at[0] + 30, finger));
      await act(async () => frame());
      await act(async () => pointer(t.box, 'pointerup', at[0] + 30, finger));
      await act(async () => pointer(dom.document.body, 'pointerup', 300, other));
      assert.deepEqual([drawn(), dom.document.querySelectorAll('[role="menu"]').length], [0, what === 'a hold' ? 1 : 0], what);
      await act(async () => key(dom.document.activeElement ?? dom.document.body, 'keydown', 'Escape'));
      await act(async () => mock.timers.tick(1000));
    }
    assert.deepEqual([t.log.inputs, t.log.commits, t.log.cancels], [[], [], []], 'and the easing is as it was');
  } finally {
    t.unmount();
    mock.timers.reset();
  }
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

/** Everything the pad draws, as it stands in the page: the square, its thirds, the arms, the handles and the curve. */
const drawn = (host: Element) => {
  const read = (selector: string, ...names: string[]) => [...host.querySelectorAll(selector)].map((el) => names.map((n) => el.getAttribute(n)).join(' '));
  return {
    square: read('.pu-bezierpad__box', 'x', 'y', 'width', 'height'),
    thirds: read('.pu-bezierpad__grid', 'x1', 'y1', 'x2', 'y2'),
    arms: read('.pu-bezierpad__arm', 'x1', 'y1', 'x2', 'y2'),
    handles: read('.pu-bezierpad__handle', 'transform', 'aria-valuetext'),
    curve: read('.pu-bezierpad__curve', 'd'),
  };
};
const numbersOf = (host: Element) => [...host.querySelectorAll<HTMLInputElement>('.pu-bezierpad__numbers input')].map((i) => i.value);

test('mixed: an empty square that says so where the numbers were, no handles, and nothing to copy', async () => {
  const curve = pad('in', { mixed: true });
  assert.deepEqual([drawn(curve.host).curve, handles().length, numbersOf(curve.host).length], [[''], 0, 0]);
  curve.unmount();
  const t = pad('spring(0.6, 0.9)', { mixed: true });
  assert.deepEqual(drawn(t.host).curve, ['']);
  assert.equal(t.root.getAttribute('data-kind'), null);
  assert.ok(t.root.hasAttribute('data-mixed'));
  assert.equal(t.q('.pu-bezierpad__numbers .pu-bezierpad__note').textContent, 'Mixed');
  // The square stands as an even curve's does, whatever the first of the several is.
  const even = pad('linear');
  assert.deepEqual(drawn(t.host).square, drawn(even.host).square);
  const alone = pad('spring(0.6, 0.9)');
  assert.notDeepEqual(drawn(alone.host).square, drawn(even.host).square, 'alone, its own way past 1 makes the square smaller');
  alone.unmount();
  even.unmount();
  await act(async () => void t.root.dispatchEvent(new dom.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 20, clientY: 20 })));
  const line = (words: string) => [...dom.document.querySelectorAll('[role="menuitem"]')].find((el) => el.textContent?.startsWith(words))!;
  assert.equal(line('Copy easing').getAttribute('aria-disabled'), 'true');
  assert.equal(line('Linear').getAttribute('aria-disabled'), null);
  t.unmount();
});

test('a ref given to it is called once as the pad comes and once as it goes, not at its drawings', async () => {
  const calls: string[] = [];
  const ref = (el: HTMLDivElement | null): void => void calls.push(el ? el.className : 'gone');
  const t = pad('cubic-bezier(0.3, 0.2, 0.4, 0.9)', { ref });
  const from = where(handles()[0]!);
  const before = t.log.renders;
  await drag(t.box, from, [[from[0] + 20, from[1] - 20]]);
  assert.ok(t.log.renders > before, 'the pad was drawn again');
  assert.deepEqual(calls, ['pu-bezierpad']);
  t.unmount();
  assert.deepEqual(calls, ['pu-bezierpad', 'gone']);
});

test('a menu given to it opens by a right click and by ⇧ F10 on a handle; with false both are left to what is round it', async () => {
  const items = () => [...dom.document.querySelectorAll('[role="menuitem"]')].map((el) => el.textContent);
  const right = (el: Element) => new Promise<boolean>((done) => {
    const event = new dom.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 20, clientY: 20 });
    void act(async () => void el.dispatchEvent(event)).then(() => done(event.defaultPrevented));
  });
  const f10 = async (el: Element) => {
    const event = new dom.KeyboardEvent('keydown', { key: 'F10', shiftKey: true, bubbles: true, cancelable: true });
    await act(async () => void el.dispatchEvent(event));
    return event.defaultPrevented;
  };
  const t = pad('linear', { menu: [{ id: 'one', label: 'A line of its holder’s' }] });
  assert.equal(await right(t.box), true);
  assert.deepEqual(items(), ['A line of its holder’s']);
  t.unmount();
  const u = pad('linear', { menu: [{ id: 'one', label: 'A line of its holder’s' }] });
  assert.equal(await f10(handles()[0]!), true);
  assert.deepEqual(items(), ['A line of its holder’s']);
  u.unmount();
  const v = pad('linear', { menu: false });
  assert.equal(await right(v.box), false);
  assert.equal(await f10(handles()[0]!), false);
  assert.deepEqual(items(), []);
  v.unmount();
});

test('paintPad draws an easing into the pad with no render, as the pad given it would; null and the next render put it back', async () => {
  for (const [given, painted] of [
    ['cubic-bezier(0.4, 0, 0.6, 1)', 'cubic-bezier(0.34, 1.96, 0.64, 1)'],
    ['in', 'cubic-bezier(0.7, 0, 0.84, 0)'],
    ['spring(0.6, 0.3)', 'spring(0.6, 0.7)'],
  ] as const) {
    const t = pad(given, {}, 1, false);
    const before = { ...drawn(t.host), numbers: numbersOf(t.host) };
    const renders = t.log.renders;
    paintPad(t.root, painted);
    const now = { ...drawn(t.host), numbers: numbersOf(t.host) };
    assert.equal(t.log.renders, renders, 'no render');
    const other = pad(painted);
    assert.deepEqual(now, { ...drawn(other.host), numbers: numbersOf(other.host) }, painted);
    other.unmount();
    paintPad(t.root, null);
    assert.deepEqual({ ...drawn(t.host), numbers: numbersOf(t.host) }, before, `${given} again`);
    paintPad(t.root, painted);
    // A right click's menu draws the pad again.
    await act(async () => void t.root.dispatchEvent(new dom.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 20, clientY: 20 })));
    assert.deepEqual(drawn(t.host).curve, before.curve, `${given} after a render`);
    assert.deepEqual(drawn(t.host).square, before.square);
    t.unmount();
  }
  paintPad(null, 'linear');
});

test('the numbers keep the page’s own figures while a handle is dragged, as they are written at rest', async () => {
  dom.document.documentElement.setAttribute('lang', 'de');
  try {
    const t = mountTree(h(BezierPad, { ease: 'cubic-bezier(0.4, 0.2, 0.3, 1)', onCommit: () => {} }));
    const numbers = (): string => [...t.host.querySelectorAll('input')].map((el) => el.value).join(' ');
    assert.equal(numbers(), '0,40 0,20 0,30 1,00');
    act(() => paintPad(t.q('.pu-bezierpad'), 'cubic-bezier(0.55, 0.2, 0.3, 1)'));
    assert.equal(numbers(), '0,55 0,20 0,30 1,00');
    t.unmount();
  } finally {
    dom.document.documentElement.removeAttribute('lang');
  }
});

test('a key held that takes a handle past the pad: the square, the arms and the curve stay on one scale', async () => {
  const t = pad('cubic-bezier(0.3, 1.3, 0.7, 1)', {}, 1, false);
  await act(async () => {
    key(handles()[0]!, 'keydown', 'ArrowUp', { shiftKey: true });
    key(handles()[0]!, 'keydown', 'ArrowUp', { shiftKey: true, repeat: true });
    key(handles()[0]!, 'keydown', 'ArrowUp', { shiftKey: true, repeat: true });
  });
  const reached = t.log.inputs.at(-1)!;
  assert.equal(reached, 'cubic-bezier(0.3, 1.6, 0.7, 1)');
  const other = pad(reached);
  assert.deepEqual(drawn(t.host), drawn(other.host));
  other.unmount();
  t.unmount();
});
