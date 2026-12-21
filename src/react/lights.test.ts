// Lights and PlainLights, rendered by React 19 over a small DOM: every gesture many inputs and one commit (labelled,
// its from the value before), Esc and a second finger, the grips of a chosen light and of the whole, a pinch, adding
// by a double press, the tools and the keys, the list and the handles in step, lights named by id, the menus, a drag
// drawn with no render of the control, the canvas drawn after mount and given back at unmount, and the layout's CSS.
import { dom, frame, key, pointer, wheel } from './dom.test-helper.ts';
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderToString } from 'react-dom/server';
import { act, createElement as h, Profiler, useState } from 'react';
import { Lights, type LightsProps } from './lights.ts';
import type { Light, LightsValue } from '../lights/field.ts';
import { PlainLights } from './plain-lights.ts';
import { cleanup, fire, mountTree, sizeAll, wait } from './render.test-helper.ts';
import { same } from './safe-assert.test-helper.ts';
import type { Commit } from './types.ts';

type Log = { inputs: LightsValue[]; commits: Commit<LightsValue>[]; cancels: LightsValue[]; renders: number; draws: number; chosen: string[][]; locks: [string, boolean][] };

let undo: (() => void)[] = [];
afterEach(() => {
  cleanup();
  for (const fn of undo) fn();
  undo = [];
});

const START: LightsValue = {
  zoom: 1,
  x: 0,
  y: 0,
  turn: 0,
  edge: 2,
  aspect: 1.78,
  reading: 'sequence',
  sequence: [
    [0, '#000000'],
    [1, '#ffffff'],
  ],
  lights: [
    { id: 'a', x: 0.6, y: 0.33, rx: 0.5, ry: 0.3, angle: 0, strength: 0.8 },
    { id: 'b', x: 1.2, y: 0.67, rx: 0.4, ry: 0.25, angle: 30, strength: 0.7 },
    { id: 'c', x: 0.9, y: 0.9, rx: 0.6, ry: 0.15, angle: 0, strength: -0.3 },
  ],
};

/** Stubs the 2D context (this DOM has none) and counts the pictures PlainLights puts. */
function countDraws(log: { draws: number }): void {
  const proto = (dom as unknown as { HTMLCanvasElement: { prototype: { getContext: unknown } } }).HTMLCanvasElement.prototype;
  const before = proto.getContext;
  proto.getContext = function () {
    return {
      fillStyle: '#000000',
      createImageData: (w: number, hgt: number) => ({ width: w, height: hgt, data: new Uint8ClampedArray(w * hgt * 4) }),
      putImageData: () => void (log.draws += 1),
    };
  };
  undo.push(() => void (proto.getContext = before));
}

function setup(more: Partial<LightsProps> & { echo?: boolean; start?: LightsValue; density?: string } = {}) {
  undo.push(sizeAll('pu-frame__picture', 400, 225));
  const log: Log = { inputs: [], commits: [], cancels: [], renders: 0, draws: 0, chosen: [], locks: [] };
  countDraws(log);
  let current = more.start ?? START;
  let n = 0;
  function Probe() {
    const [value, setValue] = useState<LightsValue>(more.start ?? START);
    const [selected, setSelected] = useState<string[]>([...(more.defaultSelected ?? [])]);
    const [locked, setLocked] = useState<string[]>([]);
    current = value;
    return h(
      Profiler,
      { id: 'lights', onRender: () => void (log.renders += 1) },
      h(Lights, {
        value,
        selected,
        locked,
        onSelect: (ids: string[]) => {
          log.chosen.push(ids);
          setSelected(ids);
        },
        onLock: (id: string, on: boolean) => {
          log.locks.push([id, on]);
          setLocked((l) => (on ? [...l, id] : l.filter((x) => x !== id)));
        },
        newId: () => `new${(n += 1)}`,
        onInput: (v: LightsValue) => {
          log.inputs.push(v);
          if (more.echo) setValue(v);
        },
        onCommit: (c: Commit<LightsValue>) => {
          log.commits.push(c);
          setValue(c.value);
        },
        onCancel: (from: LightsValue) => {
          log.cancels.push(from);
          setValue(from);
        },
        ...more,
      }),
    );
  }
  const t = mountTree(more.density ? h('div', { 'data-density': more.density }, h(Probe)) : h(Probe));
  return {
    ...t,
    log,
    value: () => current,
    body: (id: string) => t.q<HTMLButtonElement>(`.pu-handle[data-light="${id}"]`),
    handle: (label: string) => [...t.host.querySelectorAll<HTMLButtonElement>('.pu-handle')].find((b) => b.getAttribute('aria-label')?.startsWith(`${label},`)) ?? null,
    row: (name: string) => [...t.host.querySelectorAll<HTMLElement>('.pu-lights__name')].find((r) => r.textContent === name)!,
  };
}

async function drag(el: Element, from: { x: number; y: number }, moves: readonly { x: number; y: number }[], more: { pointerType?: string; release?: boolean; shiftKey?: boolean; altKey?: boolean } = {}) {
  const { pointerType = 'mouse', release = true, ...keys } = more;
  await act(async () => pointer(el, 'pointerdown', from.x, { y: from.y, pointerType, ...keys }));
  for (const p of moves)
    await act(async () => {
      pointer(el, 'pointermove', p.x, { y: p.y, pointerType, ...keys });
      await frame();
    });
  if (release) await act(async () => pointer(el, 'pointerup', moves.at(-1)!.x, { y: moves.at(-1)!.y, pointerType, ...keys }));
}

const press = async (el: Element, more: { shiftKey?: boolean } = {}) =>
  act(async () => {
    pointer(el, 'pointerdown', 200, { y: 100, ...more });
    pointer(el, 'pointerup', 200, { y: 100, ...more });
  });

const byId = (v: LightsValue, id: string): Light => v.lights.find((l) => l.id === id)!;

test('at rest: a group named Lights with its tools, a picture of handles, the list and the whole’s numbers', () => {
  const t = setup();
  const root = t.q('.pu-lights');
  assert.equal(root.getAttribute('role'), 'group');
  assert.equal(root.getAttribute('aria-label'), 'Lights');
  assert.equal(root.getAttribute('data-reading'), 'sequence');
  assert.equal(root.getAttribute('data-chosen-count'), '0');
  const tools = [...t.host.querySelectorAll('.pu-lights__tools .pu-iconbutton')].map((b) => b.getAttribute('aria-label'));
  assert.deepEqual(tools, ['Add a light', 'Duplicate', 'Delete', 'Mirror all', 'Spread', 'Bend handles']);
  assert.deepEqual([...t.host.querySelectorAll('.pu-lights__word')].map((w) => w.textContent), ['Light 1', 'Light 2', 'Shadow 3']);
  assert.equal(t.q('.pu-lights__list').getAttribute('role'), 'grid');
  assert.equal(t.q('.pu-lights__list').getAttribute('aria-multiselectable'), 'true');
  assert.equal(t.q('.pu-lights__numbers-head').textContent, 'Arrangement');
  // Nothing chosen: a body for each light, the corner (zoom) and the knob (turn) of the whole.
  assert.equal(t.body('a').getAttribute('aria-label'), 'Light 1, across 0.6, down 0.33');
  assert.ok(t.handle('Zoom') && t.handle('Turn'));
  assert.equal(t.handle('Length'), null);
  assert.equal(t.host.querySelectorAll('.pu-lights__outline').length, 3);
  assert.ok(t.q('.pu-lights__outline[data-shadow]'));
});

test('a body dragged 40 px: inputs and one commit labelled Move, its from the value before; no render of the control', async () => {
  // The picture is drawn by the control's own render: counted here, it shows the control did not render.
  let pictures = 0;
  function Counted(props: { value: LightsValue }) {
    pictures += 1;
    return h(PlainLights, { value: props.value, ratio: 16 / 9 });
  }
  const t = setup({ picture: (v) => h(Counted, { value: v }) });
  const rendersAtRest = t.log.renders;
  const picturesAtRest = pictures;
  const drawsAtRest = t.log.draws;
  const body = t.body('a');
  await drag(body, { x: 100, y: 50 }, [{ x: 110, y: 50 }, { x: 120, y: 50 }, { x: 130, y: 50 }, { x: 140, y: 50 }], { release: false });
  assert.ok(t.log.inputs.length >= 3, `${t.log.inputs.length} inputs`);
  // Chosen at the press (one render of the control), then nothing renders while it moves: the handles, the outlines,
  // the numbers, the amounts and the ticks are written by style and the canvas by its own frame. React commits only
  // as the drag begins: the choosing at the press, and the dragged handle marking itself busy (it and its tooltip).
  assert.ok(pictures - picturesAtRest <= 1, `${pictures - picturesAtRest} renders of the control during the drag`);
  assert.ok(t.log.renders - rendersAtRest <= 3, `${t.log.renders - rendersAtRest} commits of React for ${t.log.inputs.length} inputs`);
  const across = t.host.querySelector<HTMLInputElement>('[data-lights-number="x"] input')!;
  assert.notEqual(across.value, '0.6', 'the number of the light in hand followed by style');
  assert.ok(t.log.draws > drawsAtRest, 'the picture was drawn from the moving copy');
  assert.notEqual(body.style.left, '', 'the body moved by style');
  await act(async () => pointer(body, 'pointerup', 140, { y: 50 }));
  assert.equal(t.log.commits.length, 1);
  const c = t.log.commits[0]!;
  assert.equal(c.label, 'Move');
  assert.match(c.gesture, /^drag:\d+$/);
  assert.equal(c.from, START, 'from is the value before: it restores it');
  assert.ok(byId(c.value, 'a').x > 0.6 && byId(c.value, 'a').y === 0.33);
  assert.equal(byId(c.value, 'b'), byId(START, 'b'), 'the others untouched');
});

test('a consumer that renders on input renders at most once a frame', async () => {
  const t = setup({ echo: true });
  const before = t.log.renders;
  await drag(t.body('a'), { x: 100, y: 50 }, [{ x: 110, y: 50 }, { x: 120, y: 50 }, { x: 130, y: 50 }, { x: 140, y: 50 }]);
  assert.ok(t.log.renders - before <= t.log.inputs.length + 3, `${t.log.renders - before} renders for ${t.log.inputs.length} inputs`);
  assert.equal(t.log.commits.length, 1);
});

test('Esc during a drag cancels it, and so does a second finger: nothing is committed and the value is back', async () => {
  const t = setup();
  await drag(t.body('a'), { x: 100, y: 50 }, [{ x: 120, y: 50 }, { x: 140, y: 50 }], { release: false });
  await act(async () => key(t.body('a'), 'keydown', 'Escape'));
  assert.equal(t.log.cancels.length, 1);
  assert.equal(t.log.cancels[0], START);
  await act(async () => pointer(t.body('a'), 'pointerup', 140, { y: 50 }));
  assert.equal(t.log.commits.length, 0);
  // A finger: chosen first (a tap), then dragged; a second finger cancels.
  await press(t.body('a'));
  await drag(t.body('a'), { x: 100, y: 50 }, [{ x: 120, y: 50 }, { x: 140, y: 50 }], { pointerType: 'touch', release: false });
  await act(async () => pointer(t.body('a'), 'pointerdown', 250, { y: 80, pointerType: 'touch', pointerId: 2 }));
  assert.equal(t.log.cancels.length, 2);
  await act(async () => pointer(t.body('a'), 'pointerup', 140, { y: 50, pointerType: 'touch' }));
  assert.equal(t.log.commits.length, 0);
});

test('under a finger a light not yet chosen is chosen by the press and not moved; two fingers never start a shift', async () => {
  const t = setup();
  await drag(t.body('b'), { x: 100, y: 50 }, [{ x: 120, y: 50 }, { x: 140, y: 60 }], { pointerType: 'touch' });
  assert.deepEqual(t.log.chosen.at(-1), ['b']);
  assert.equal(t.log.inputs.length, 0, 'the tap chooses first');
  // One finger on the chosen light's body, the second on the empty picture: a pinch, and the second finger's own
  // travel is never a shift of the whole.
  const ground = t.q('.pu-lights__ground');
  const picture = t.q('.pu-frame__picture');
  await act(async () => pointer(t.body('b'), 'pointerdown', 100, { y: 80, pointerType: 'touch', pointerId: 1 }));
  await act(async () => pointer(ground, 'pointerdown', 200, { y: 80, pointerType: 'touch', pointerId: 2 }));
  for (let i = 1; i <= 4; i += 1)
    await act(async () => {
      pointer(picture, 'pointermove', 100 - i * 5, { y: 80, pointerType: 'touch', pointerId: 1 });
      pointer(ground, 'pointermove', 200 + i * 5, { y: 80, pointerType: 'touch', pointerId: 2 });
      await frame();
    });
  await act(async () => {
    pointer(picture, 'pointerup', 80, { y: 80, pointerType: 'touch', pointerId: 1 });
    pointer(ground, 'pointerup', 220, { y: 80, pointerType: 'touch', pointerId: 2 });
  });
  assert.deepEqual(t.log.commits.map((c) => c.label), ['Zoom']);
});

test('the chosen light’s grips: length by an end (⌥ about the other), width by a side, angle with ⇧ in 15°, bend; one commit each', async () => {
  const t = setup({ defaultSelected: ['a'] });
  assert.equal(t.q('.pu-lights').getAttribute('data-chosen-count'), '1');
  assert.equal(t.q('.pu-lights__numbers-head').textContent, 'Light 1');
  const ends = [...t.host.querySelectorAll<HTMLButtonElement>('.pu-handle')].filter((b) => b.getAttribute('aria-label')?.startsWith('Length'));
  assert.equal(ends.length, 2);
  await drag(ends[0]!, { x: 100, y: 50 }, [{ x: 110, y: 50 }, { x: 120, y: 50 }]);
  let c = t.log.commits.at(-1)!;
  assert.equal(c.label, 'Length');
  assert.ok(byId(c.value, 'a').rx > 0.5 && byId(c.value, 'a').x === 0.6, 'longer, about its middle');
  await drag(t.handle('Length')!, { x: 100, y: 50 }, [{ x: 110, y: 50 }, { x: 120, y: 50 }], { altKey: true });
  c = t.log.commits.at(-1)!;
  const l = byId(c.value, 'a');
  const before = byId(c.from, 'a');
  assert.ok(Math.abs(l.x - l.rx - (before.x - before.rx)) < 1e-3, 'the other end stays');
  await drag(t.handle('Width')!, { x: 100, y: 50 }, [{ x: 100, y: 60 }, { x: 100, y: 70 }]);
  assert.equal(t.log.commits.at(-1)!.label, 'Width');
  await drag(t.handle('Angle')!, { x: 100, y: 50 }, [{ x: 100, y: 70 }, { x: 95, y: 90 }], { shiftKey: true });
  c = t.log.commits.at(-1)!;
  assert.equal(c.label, 'Angle');
  assert.equal(byId(c.value, 'a').angle % 15, 0);
  // Bend handles: the side handle bends.
  await act(async () => (t.host.querySelector('[aria-label="Bend handles"]') as HTMLElement).click());
  assert.ok(t.q('.pu-lights').hasAttribute('data-bend'));
  await drag(t.handle('Bend')!, { x: 100, y: 50 }, [{ x: 110, y: 50 }, { x: 125, y: 50 }]);
  c = t.log.commits.at(-1)!;
  assert.equal(c.label, 'Bend');
  assert.ok((byId(c.value, 'a').bend ?? 0) !== 0);
  assert.equal(t.log.commits.length, 5);
});

test('nothing chosen: the corner zooms the whole, the knob turns it (⇧ in 15°), and a pinch commits Zoom once', async () => {
  const t = setup();
  await drag(t.handle('Zoom')!, { x: 100, y: 50 }, [{ x: 120, y: 60 }, { x: 140, y: 70 }]);
  let c = t.log.commits.at(-1)!;
  assert.equal(c.label, 'Zoom');
  assert.ok(c.value.zoom > 1 && c.value.zoom <= 3);
  await drag(t.handle('Turn')!, { x: 100, y: 50 }, [{ x: 140, y: 60 }, { x: 180, y: 80 }], { shiftKey: true });
  c = t.log.commits.at(-1)!;
  assert.equal(c.label, 'Turn');
  assert.equal(c.value.turn % 15, 0);
  assert.notEqual(c.value.turn, 0);
  const count = t.log.commits.length;
  const picture = t.q('.pu-frame__picture');
  for (let i = 0; i < 6; i += 1) await act(async () => void wheel(picture, { ctrlKey: true, deltaY: 10, x: 100, y: 80 }));
  assert.equal(t.log.commits.length, count, 'nothing while it goes on');
  await wait(260);
  assert.equal(t.log.commits.length, count + 1);
  c = t.log.commits.at(-1)!;
  assert.equal(c.label, 'Zoom');
  assert.ok(c.value.zoom < c.from.zoom);
  assert.equal(c.value.turn, c.from.turn, 'a pinch never turns');
});

test('a double press on the empty picture adds a light there and chooses it; at most max, and the reason is said', async () => {
  const t = setup({ max: 4 });
  const ground = t.q('.pu-lights__ground');
  await act(async () => void ground.dispatchEvent(new dom.MouseEvent('dblclick', { bubbles: true, clientX: 200, clientY: 112.5 })));
  const c = t.log.commits.at(-1)!;
  assert.equal(c.label, 'Add a light');
  const added = c.value.lights.at(-1)!;
  assert.deepEqual([added.id, added.rx, added.ry, added.strength], ['new1', 0.3, 0.18, 0.6]);
  // The middle of the picture is the middle of the frame here: the middle of the arrangement.
  assert.ok(Math.abs(added.x - 0.89) < 0.02 && Math.abs(added.y - 0.5) < 0.02, `${added.x}, ${added.y}`);
  assert.deepEqual(t.log.chosen.at(-1), ['new1']);
  await act(async () => void ground.dispatchEvent(new dom.MouseEvent('dblclick', { bubbles: true, clientX: 50, clientY: 50 })));
  assert.equal(t.log.commits.length, 1, 'at max nothing is added');
  assert.equal(dom.document.querySelector('[data-pop-ui-announcer]')?.textContent, 'At most 4 lights');
});

test('tools and keys: ⌘ D duplicates the chosen, ⌫ deletes (never the last), Mirror, Spread; ⌘ A chooses every light; Esc none', async () => {
  const t = setup({ defaultSelected: ['b'] });
  const root = t.q('.pu-lights');
  await act(async () => key(t.body('b'), 'keydown', 'd', { metaKey: true }));
  let c = t.log.commits.at(-1)!;
  assert.equal(c.label, 'Duplicate');
  const copy = c.value.lights.at(-1)!;
  assert.deepEqual([copy.id, copy.x, copy.y], ['new1', 1.26, 0.73]);
  assert.deepEqual(t.log.chosen.at(-1), ['new1']);
  await act(async () => key(t.body('new1'), 'keydown', 'Backspace'));
  assert.equal(t.log.commits.at(-1)!.label, 'Delete');
  assert.equal(t.value().lights.length, 3);
  await act(async () => key(t.body('a'), 'keydown', 'a', { metaKey: true }));
  assert.deepEqual(t.log.chosen.at(-1), ['a', 'b', 'c']);
  await act(async () => key(t.body('a'), 'keydown', 'Backspace'));
  assert.equal(t.value().lights.length, 3, 'never the last light');
  await act(async () => (root.querySelector('[aria-label="Mirror"]') as HTMLElement).click());
  c = t.log.commits.at(-1)!;
  assert.equal(c.label, 'Mirror');
  assert.equal(byId(c.value, 'a').x, 1.18);
  await act(async () => (root.querySelector('[aria-label="Spread"]') as HTMLElement).click());
  assert.equal(t.log.commits.at(-1)!.label, 'Spread');
  await act(async () => key(t.body('a'), 'keydown', 'Escape'));
  assert.deepEqual(t.log.chosen.at(-1), []);
  assert.equal(t.log.commits.length, 4);
});

test('the arrows on a light’s body: 0.01 across, ⇧ 0.1, ⌥ 0.001, every chosen light; one commit a press, labelled Move', async () => {
  const t = setup({ defaultSelected: ['a', 'b'] });
  const press = async (k: string, more: { shiftKey?: boolean; altKey?: boolean } = {}) =>
    act(async () => {
      key(t.body('a'), 'keydown', k, more);
      key(t.body('a'), 'keyup', k, more);
    });
  await press('ArrowRight');
  await press('ArrowDown', { shiftKey: true });
  await press('ArrowLeft', { altKey: true });
  assert.equal(t.log.commits.length, 3);
  assert.ok(t.log.commits.every((c) => c.label === 'Move' && /^key:\d+$/.test(c.gesture)));
  const v = t.value();
  assert.deepEqual([byId(v, 'a').x, byId(v, 'a').y], [0.609, 0.43]);
  assert.deepEqual([byId(v, 'b').x, byId(v, 'b').y], [1.209, 0.77]);
  assert.equal(byId(v, 'c'), byId(START, 'c'));
});

test('the list and the handles in step both ways; ⌥ ↓ orders by id, keeping the choosing; eye and lock', async () => {
  const t = setup();
  await act(async () => t.row('Light 2').click());
  assert.deepEqual(t.log.chosen.at(-1), ['b']);
  assert.ok(t.body('b').hasAttribute('data-chosen'));
  assert.equal(t.row('Light 2').closest('[role="row"]')!.getAttribute('aria-selected'), 'true');
  await press(t.body('a'), { shiftKey: true });
  assert.deepEqual(t.log.chosen.at(-1), ['b', 'a']);
  assert.equal(t.row('Light 1').closest('[role="row"]')!.getAttribute('aria-selected'), 'true');
  // ⌥ ↓ on Light 1: it goes down the list; it is still chosen by its id, and its body is still its own.
  await act(async () => key(t.row('Light 1'), 'keydown', 'ArrowDown', { altKey: true }));
  const c = t.log.commits.at(-1)!;
  assert.equal(c.label, 'Order');
  assert.deepEqual(c.value.lights.map((l) => l.id), ['b', 'a', 'c']);
  assert.ok(t.body('a').hasAttribute('data-chosen'));
  assert.equal(t.body('a').getAttribute('aria-label'), 'Light 2, across 0.6, down 0.33');
  assert.equal(t.row('Light 2').closest('[role="row"]')!.getAttribute('aria-selected'), 'true');
  // The eye switches a light off: one commit; the lock is the consumer's state, never a commit.
  const count = t.log.commits.length;
  const row = t.row('Shadow 3').closest('[role="row"]')!;
  await act(async () => (row.querySelector('[aria-label="Switch off"]') as HTMLElement).click());
  assert.equal(t.log.commits.length, count + 1);
  assert.equal(byId(t.value(), 'c').on, false);
  assert.ok(t.q('.pu-lights__outline[data-off]'));
  await act(async () => (row.querySelector('[aria-label="Lock"]') as HTMLElement).click());
  assert.deepEqual(t.log.locks, [['c', true]]);
  assert.equal(t.log.commits.length, count + 1);
  assert.equal(t.body('c'), null, 'a locked light has no handle');
});

test('keyed paths name a light by its id: "lights:<id>:rx", and the whole’s by name', () => {
  const asked: string[] = [];
  const t = setup({ defaultSelected: ['b'], keyed: (path) => (asked.push(path), path.endsWith(':rx') ? 'here' : 'none'), onKey: () => {} });
  assert.ok(asked.includes('lights:b:rx') && asked.includes('lights:b:x'));
  assert.ok(t.q('.pu-value-row[data-keyed="here"]'));
  t.unmount();
  const asked2: string[] = [];
  setup({ keyed: (path) => (asked2.push(path), 'none'), onKey: () => {} });
  assert.ok(['zoom', 'x', 'y', 'turn', 'edge'].every((p) => asked2.includes(p)));
});

test('several chosen: their numbers say Mixed where they differ, and a typed number sets them all', async () => {
  const t = setup({ defaultSelected: ['a', 'b'] });
  assert.equal(t.q('.pu-lights__numbers-head').textContent, '2 lights');
  const across = [...t.host.querySelectorAll('.pu-lights__numbers .pu-value-row')].find((r) => r.textContent?.startsWith('Across'))!;
  assert.equal(across.getAttribute('data-state'), 'mixed');
  const input = across.querySelector('input')!;
  await act(async () => input.focus());
  const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), 'value')!.set!;
  await act(async () => {
    setter.call(input, '0.5');
    input.dispatchEvent(new dom.Event('input', { bubbles: true }));
  });
  await act(async () => key(input, 'keydown', 'Enter'));
  const c = t.log.commits.at(-1)!;
  assert.equal(c.label, 'Across');
  assert.deepEqual([byId(c.value, 'a').x, byId(c.value, 'b').x], [0.5, 0.5]);
});

test('menus: a light’s by a right click on its body and by ⇧ F10 on its row; the picture’s on the empty picture', async () => {
  const t = setup();
  const lines = () => [...dom.document.querySelectorAll('[role="menu"] [role="menuitem"] .pu-menu__word')].map((w) => w.textContent);
  await act(async () => void t.body('b').dispatchEvent(new dom.MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: 50, clientY: 50 })));
  assert.deepEqual(lines(), ['Duplicate', 'Mirror', 'Switch off', 'Lock', 'Delete']);
  await act(async () => key(dom.document.querySelector('[role="menu"]')!, 'keydown', 'Escape'));
  await act(async () => key(t.row('Light 1'), 'keydown', 'F10', { shiftKey: true }));
  assert.deepEqual(lines(), ['Duplicate', 'Mirror', 'Switch off', 'Lock', 'Delete']);
  await act(async () => key(dom.document.querySelector('[role="menu"]')!, 'keydown', 'Escape'));
  await act(async () => void t.q('.pu-lights__ground').dispatchEvent(new dom.MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: 60, clientY: 60 })));
  assert.deepEqual(lines(), ['Add a light here', 'Choose every light', 'Mirror all']);
  const add = [...dom.document.querySelectorAll<HTMLElement>('[role="menuitem"]')][0]!;
  await act(async () => add.click());
  assert.equal(t.log.commits.at(-1)!.label, 'Add a light');
  assert.equal(dom.document.querySelectorAll('[role="menu"]').length, 0);
});

test('drag the empty picture: the whole shifts with the pointer, one commit labelled Shift', async () => {
  const t = setup();
  await drag(t.q('.pu-lights__ground'), { x: 100, y: 100 }, [{ x: 120, y: 100 }, { x: 140, y: 110 }]);
  const c = t.log.commits.at(-1)!;
  assert.equal(c.label, 'Shift');
  assert.ok(c.value.x > 0 && c.value.y > 0);
  assert.equal(c.value.lights, START.lights);
});

test('the reading: Sequence or Paint, as radios; a change is one commit', async () => {
  const t = setup();
  const radios = [...t.host.querySelectorAll<HTMLElement>('[role="radio"]')];
  assert.deepEqual(radios.map((r) => `${r.textContent} ${r.getAttribute('aria-checked')}`), ['Sequence true', 'Paint false']);
  await act(async () => radios[1]!.click());
  assert.equal(t.log.commits.at(-1)!.value.reading, 'paint');
  assert.equal(t.q('.pu-lights').getAttribute('data-reading'), 'paint');
});

test('unmounted mid-drag: nothing is left listening, no frame waits, and the canvas gives its pixels back', async () => {
  const t = setup();
  await drag(t.body('a'), { x: 100, y: 50 }, [{ x: 120, y: 50 }, { x: 140, y: 50 }], { release: false });
  const canvas = t.q<HTMLCanvasElement>('canvas');
  assert.ok(canvas.width > 0, `drawn: ${canvas.width}`);
  t.unmount();
  assert.equal(canvas.width, 0);
  await wait(30);
  await act(async () => pointer(dom.document.body, 'pointermove', 200, { y: 50 }));
  assert.equal(t.log.commits.length, 0);
});

test('PlainLights: an empty canvas from the server, drawn after mount, once a frame at most; rough halves the cells', async () => {
  const html = renderToString(h(PlainLights, { value: START, ratio: 16 / 9 }));
  assert.match(html, /^<canvas class="pu-plain-lights" role="img" aria-label="Combined gradient of 3 lights, through a sequence" width="0" height="0"><\/canvas>$/);
  const log = { draws: 0 };
  countDraws(log);
  const t = mountTree(h(PlainLights, { value: START, ratio: 16 / 9, label: 'The ground' }));
  const canvas = t.q<HTMLCanvasElement>('canvas');
  assert.equal(canvas.getAttribute('aria-label'), 'The ground');
  assert.equal(log.draws, 0, 'not during the render');
  await act(async () => frame());
  assert.equal(log.draws, 1);
  assert.deepEqual([canvas.width, canvas.height], [160, 90]);
  for (let i = 0; i < 5; i += 1) t.render(h(PlainLights, { value: { ...START, zoom: 1 + i / 10 }, ratio: 16 / 9 }));
  await act(async () => frame());
  assert.equal(log.draws, 2, 'five changes in one frame: one draw');
  t.render(h(PlainLights, { value: START, ratio: 16 / 9, rough: true }));
  await act(async () => frame());
  assert.deepEqual([canvas.width, canvas.height], [80, 45]);
});

test('the layout follows the container: one column under 560 px, 1.45 to 1 from it; amounts dropped at 260 px', () => {
  const css = readFileSync(new URL('../styles/components/lights.css', import.meta.url), 'utf8');
  assert.match(css, /@container \(min-width: 560px\) \{\s*\.pu-lights__layout \{\s*grid-template-columns: minmax\(0, 1\.45fr\) minmax\(0, 1fr\);/);
  assert.match(css, /@container \(max-width: 260px\) \{\s*\.pu-lights__amount \{\s*display: none;/);
  assert.match(css, /\.pu-lights \{[^}]*container-type: inline-size;/);
  const frameCss = readFileSync(new URL('../styles/components/frame.css', import.meta.url), 'utf8');
  assert.match(frameCss, /touch-action: none/, 'a pinch on the picture never zooms the page');
});

// ------------------------------------------------------------------------------------------------ locked lights

const LOCKED: LightsValue = { ...START, lights: [...START.lights] };

function lockedSetup(more: Partial<LightsProps> = {}) {
  const t = setup({ defaultSelected: ['a', 'b', 'c'], ...more });
  return t;
}

test('a locked light is never moved, turned, mirrored, duplicated or deleted by a gesture, a key or a tool; every free chosen light moves', async () => {
  const t = lockedSetup();
  const row = t.row('Shadow 3').closest('[role="row"]')!;
  await act(async () => (row.querySelector('[aria-label="Lock"]') as HTMLElement).click());
  assert.equal(t.body('c'), null);
  await drag(t.body('a'), { x: 100, y: 50 }, [{ x: 120, y: 50 }, { x: 140, y: 60 }]);
  let v = t.value();
  assert.ok(byId(v, 'a').x > 0.6 && byId(v, 'b').x > 1.2, 'both free chosen lights moved');
  assert.equal(byId(v, 'c'), byId(LOCKED, 'c'), 'the locked one did not');
  await act(async () => {
    key(t.body('a'), 'keydown', 'ArrowRight');
    key(t.body('a'), 'keyup', 'ArrowRight');
  });
  v = t.value();
  assert.equal(byId(v, 'c'), byId(LOCKED, 'c'));
  const root = t.q('.pu-lights');
  await act(async () => (root.querySelector('[aria-label="Mirror"]') as HTMLElement).click());
  assert.equal(byId(t.value(), 'c'), byId(LOCKED, 'c'));
  await act(async () => key(t.body('a'), 'keydown', 'd', { metaKey: true }));
  assert.equal(t.value().lights.length, 5, 'two free lights copied, the locked one not');
  await act(async () => key(t.body('a'), 'keydown', 'a', { metaKey: true }));
  await act(async () => key(t.body('a'), 'keydown', 'Backspace'));
  assert.deepEqual(t.value().lights.map((l) => l.id), ['c'], 'every free light deleted; the locked one stays');
});

test('a locked light’s menu says why its tools do nothing; its numbers still edit', async () => {
  const t = setup({ defaultSelected: ['c'] });
  const row = t.row('Shadow 3').closest('[role="row"]')!;
  await act(async () => (row.querySelector('[aria-label="Lock"]') as HTMLElement).click());
  await act(async () => key(t.row('Shadow 3'), 'keydown', 'F10', { shiftKey: true }));
  const off = [...dom.document.querySelectorAll('[role="menuitem"][aria-disabled="true"] .pu-menu__word')].map((w) => w.textContent);
  assert.deepEqual(off, ['Duplicate', 'Mirror', 'Delete']);
  await act(async () => key(dom.document.querySelector('[role="menu"]')!, 'keydown', 'Escape'));
  const input = t.host.querySelector<HTMLInputElement>('[data-lights-number="x"] input')!;
  await act(async () => input.focus());
  const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), 'value')!.set!;
  await act(async () => {
    setter.call(input, '0.5');
    input.dispatchEvent(new dom.Event('input', { bubbles: true }));
  });
  await act(async () => key(input, 'keydown', 'Enter'));
  assert.equal(byId(t.value(), 'c').x, 0.5);
});

// -------------------------------------------------------------------------------------- the wheel and the pinch

test('a plain wheel over the picture is the page’s: not taken, nothing committed', async () => {
  const t = setup();
  const picture = t.q('.pu-frame__picture');
  for (let i = 0; i < 6; i += 1) {
    const event = wheel(picture, { deltaY: 40, x: 100, y: 80 });
    assert.equal(event.defaultPrevented, false);
  }
  await wait(260);
  assert.equal(t.log.inputs.length + t.log.commits.length, 0);
});

test('a pinch sends at most one input a frame, however many events come in it', async () => {
  const t = setup();
  const picture = t.q('.pu-frame__picture');
  act(() => {
    for (let i = 0; i < 6; i += 1) wheel(picture, { ctrlKey: true, deltaY: -5, x: 100, y: 80 });
  });
  assert.equal(t.log.inputs.length, 0, 'gathered, not yet sent');
  await act(async () => frame());
  assert.equal(t.log.inputs.length, 1);
  await wait(260);
  assert.deepEqual(t.log.commits.map((c) => c.label), ['Zoom']);
});

test('a value changed from outside during a drag or a pinch’s settle cancels the gesture and is drawn', async () => {
  let outside: ((v: LightsValue) => void) | null = null;
  undo.push(sizeAll('pu-frame__picture', 400, 225));
  const cancels: LightsValue[] = [];
  const commits: Commit<LightsValue>[] = [];
  function Probe() {
    const [value, setValue] = useState(START);
    outside = setValue;
    return h(Lights, { value, onInput: (v: LightsValue) => setValue(v), onCommit: (c: Commit<LightsValue>) => (commits.push(c), setValue(c.value)), onCancel: (from: LightsValue) => (cancels.push(from), setValue(from)) });
  }
  const t = mountTree(h(Probe));
  const body = t.q<HTMLButtonElement>('.pu-handle[data-light="a"]');
  await drag(body, { x: 100, y: 50 }, [{ x: 120, y: 50 }, { x: 140, y: 50 }], { release: false });
  const theirs = { ...START, edge: 7 };
  await act(async () => outside!(theirs));
  assert.equal(cancels.length, 1);
  assert.equal(cancels[0], theirs, 'the cancel carries the value drawn now: theirs');
  await act(async () => pointer(body, 'pointermove', 160, { y: 50 }));
  await act(async () => frame());
  await act(async () => pointer(body, 'pointerup', 160, { y: 50 }));
  assert.equal(commits.length, 0, 'what the cancelled drag still sends is not heard');
  assert.equal(t.q('.pu-lights').getAttribute('data-reading'), 'sequence');
  // During a pinch's settle.
  const picture = t.q('.pu-frame__picture');
  await act(async () => void wheel(picture, { ctrlKey: true, deltaY: -10, x: 100, y: 80 }));
  await act(async () => frame());
  const later = { ...theirs, edge: 6 };
  await act(async () => outside!(later));
  await wait(260);
  assert.equal(cancels.length, 2);
  assert.equal(commits.length, 0);
});

test('unmounted during a drag or a pinch: the gesture is cancelled, never left open', async () => {
  const t = setup();
  await drag(t.body('a'), { x: 100, y: 50 }, [{ x: 120, y: 50 }, { x: 140, y: 50 }], { release: false });
  assert.ok(t.log.inputs.length > 0);
  t.unmount();
  assert.equal(t.log.cancels.length, 1);
  assert.equal(t.log.commits.length, 0);
});

// ------------------------------------------------------------------------------------------- keys and the grid

test('Space and ↵ on a light’s body choose it (⇧ adds); ← → move through a row’s cells, ↑ ↓ through a column', async () => {
  const t = setup();
  await act(async () => key(t.body('b'), 'keydown', ' '));
  assert.deepEqual(t.log.chosen.at(-1), ['b']);
  await act(async () => key(t.body('a'), 'keydown', 'Enter', { shiftKey: true }));
  assert.deepEqual(t.log.chosen.at(-1), ['b', 'a']);
  const name = t.row('Light 1');
  await act(async () => name.focus());
  await act(async () => key(name, 'keydown', 'ArrowRight'));
  assert.equal(dom.document.activeElement?.getAttribute('role'), 'slider', 'the strength');
  const row1 = name.closest('[role="row"]')!;
  const lock = row1.querySelector<HTMLButtonElement>('[data-cell="lock"] button')!;
  await act(async () => lock.focus());
  await act(async () => key(lock, 'keydown', 'ArrowRight'));
  same(dom.document.activeElement, row1.querySelector('[data-cell="eye"] button'));
  await act(async () => key(dom.document.activeElement!, 'keydown', 'ArrowDown'));
  same(dom.document.activeElement, t.row('Light 2').closest('[role="row"]')!.querySelector('[data-cell="eye"] button'));
  await act(async () => key(dom.document.activeElement!, 'keydown', 'End'));
  same(dom.document.activeElement, t.row('Shadow 3').closest('[role="row"]')!.querySelector('[data-cell="eye"] button'));
  await act(async () => key(dom.document.activeElement!, 'keydown', 'ArrowLeft'));
  same(dom.document.activeElement, t.row('Shadow 3').closest('[role="row"]')!.querySelector('[data-cell="lock"] button'));
});

test('a gesture that comes back where it began commits nothing: a held → then ←', async () => {
  const t = setup({ defaultSelected: ['a'] });
  await act(async () => {
    key(t.body('a'), 'keydown', 'ArrowRight');
    key(t.body('a'), 'keydown', 'ArrowLeft');
    key(t.body('a'), 'keyup', 'ArrowLeft');
  });
  assert.equal(t.log.inputs.length, 2);
  assert.equal(t.log.commits.length, 0);
});

// ------------------------------------------------------------------------------------- what the picture says

test('a body is a slider whose number is the one its words say, with its range; its colour is the light’s own', async () => {
  const t = setup({ start: { ...START, reading: 'paint', lights: START.lights.map((l, i) => ({ ...l, colour: ['#ff8800', '#00aaff', '#ffffff'][i]! })) } });
  const body = t.body('a');
  assert.equal(body.getAttribute('aria-valuenow'), '0.6');
  assert.equal(body.getAttribute('aria-valuetext'), 'across 0.6, down 0.33');
  assert.equal(body.getAttribute('aria-valuemin'), '-4');
  assert.equal(body.getAttribute('aria-valuemax'), '5.78');
  assert.equal(body.querySelector<HTMLElement>('.pu-handle__mark')!.style.getPropertyValue('--pu-handle-colour'), '#ff8800');
  assert.equal(t.row('Light 1').querySelector<HTMLElement>('.pu-lights__swatch')!.style.background, '#ff8800');
  assert.equal(t.q('canvas').getAttribute('aria-label'), 'Combined gradient of 3 lights, as paint');
  assert.ok([...t.host.querySelectorAll('.pu-value-row__word')].some((w) => w.textContent === 'Ground'), 'the ground as paint');
  t.unmount();
  const s = setup();
  assert.ok(![...s.host.querySelectorAll('.pu-value-row__word')].some((w) => w.textContent === 'Ground'), 'no ground through a sequence');
});

test('lights are keyed by id: deleting the first keeps every other body and row the same element', async () => {
  const t = setup({ defaultSelected: ['a'] });
  const bodyB = t.body('b');
  const rowB = t.row('Light 2');
  await act(async () => key(t.body('a'), 'keydown', 'Backspace'));
  same(t.body('b'), bodyB);
  same(t.row('Light 1'), rowB);
  assert.equal(bodyB.getAttribute('aria-label'), 'Light 1, across 1.2, down 0.67');
});

test('the knob stands 30 px past the end it turns; a handle nearer the body than 24 px is not drawn', () => {
  const t = setup({ defaultSelected: ['a'] });
  const px = (el: HTMLElement) => ({ x: (parseFloat(el.style.left) / 100) * 400, y: (parseFloat(el.style.top) / 100) * 225 });
  const ends = [...t.host.querySelectorAll<HTMLElement>('.pu-handle[aria-label^="Length"]')].map(px);
  const knob = px(t.handle('Angle')!);
  const near = Math.min(...ends.map((e) => Math.hypot(e.x - knob.x, e.y - knob.y)));
  assert.ok(Math.abs(near - 30) < 0.01, `${near}`);
  t.unmount();
  const tiny = setup({ defaultSelected: ['a'], start: { ...START, lights: [{ ...START.lights[0]!, rx: 0.02, ry: 0.02 }, ...START.lights.slice(1)] } });
  assert.equal(tiny.handle('Length'), null);
  assert.equal(tiny.handle('Width'), null);
  assert.ok(tiny.handle('Angle'), 'the knob still turns it');
});

test('an end and a side are told apart at a glance: a square and a ring; the bend a dot', async () => {
  const t = setup({ defaultSelected: ['a'] });
  assert.equal(t.handle('Length')!.getAttribute('data-kind'), 'shape');
  assert.equal(t.handle('Width')!.getAttribute('data-kind'), 'ring');
  await act(async () => (t.host.querySelector('[aria-label="Bend handles"]') as HTMLElement).click());
  assert.equal(t.handle('Bend')!.getAttribute('data-kind'), 'path');
  // Every outline has a dark line under it.
  assert.equal(t.host.querySelectorAll('.pu-lights__under').length, t.host.querySelectorAll('.pu-lights__outline').length + 1);
});

test('PlainLights: a frame waiting when it is unmounted is cancelled, and nothing is drawn after', async () => {
  const log = { draws: 0 };
  countDraws(log);
  const asked: number[] = [];
  const cancelled: number[] = [];
  const raf = dom.requestAnimationFrame;
  const caf = dom.cancelAnimationFrame;
  dom.requestAnimationFrame = ((fn: FrameRequestCallback) => {
    const id = raf.call(dom, fn);
    asked.push(id);
    return id;
  }) as typeof raf;
  dom.cancelAnimationFrame = ((id: number) => {
    cancelled.push(id);
    caf.call(dom, id);
  }) as typeof caf;
  undo.push(() => {
    dom.requestAnimationFrame = raf;
    dom.cancelAnimationFrame = caf;
  });
  const t = mountTree(h(PlainLights, { value: START, ratio: 16 / 9 }));
  assert.equal(asked.length, 1);
  t.unmount();
  assert.deepEqual(cancelled, asked);
  await act(async () => frame());
  assert.equal(log.draws, 0);
});

// ----------------------------------------------------------------------------------------- under a finger: the dial

test('under a finger a light’s number opens the Dial in a sheet: its drag moves the light and commits once', async () => {
  const t = setup({ defaultSelected: ['a'], density: 'touch' });
  const row = [...t.host.querySelectorAll<HTMLElement>('.pu-value-row')].find((r) => r.querySelector('.pu-value-row__word')?.textContent === 'Strength')!;
  assert.ok(row.hasAttribute('data-dial'), 'the row in its dial form');
  fire(row.querySelector('.pu-value-row__name')!, new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
  const sheet = dom.document.querySelector<HTMLElement>('.pu-sheet[data-modal]')!;
  assert.ok(sheet.querySelector('.pu-dial'));
  const ruler = sheet.querySelector<HTMLElement>('.pu-dial__ruler')!;
  await act(async () => pointer(ruler, 'pointerdown', 400));
  for (const x of [440, 480]) await act(async () => (pointer(ruler, 'pointermove', x), await frame()));
  await act(async () => pointer(ruler, 'pointerup', 480, { buttons: 0 }));
  assert.ok(t.log.inputs.length >= 1);
  assert.equal(t.log.commits.length, 1);
  assert.equal(t.log.commits[0]!.label, 'Strength');
  assert.notEqual(byId(t.value(), 'a').strength, 0.8);
  assert.deepEqual(byId(t.value(), 'b'), byId(START, 'b'));
});

test('a key, a press, a right click and a hold in a light’s menu or in the dial’s sheet never reach the picture or the list', async () => {
  const t = setup({ defaultSelected: ['a'], density: 'touch' });
  const quiet = async (inside: Element) => {
    await act(async () => key(inside, 'keydown', 'Backspace'));
    await act(async () => key(inside, 'keydown', 'a', { metaKey: true }));
    await act(async () => key(inside, 'keydown', 'd', { metaKey: true }));
    await act(async () => key(inside, 'keydown', 'ArrowRight'));
    await act(async () => {
      pointer(inside, 'pointerdown', 200, { y: 100 });
      pointer(inside, 'pointerup', 200, { y: 100 });
    });
    await act(async () => void inside.dispatchEvent(new dom.MouseEvent('dblclick', { bubbles: true, clientX: 200, clientY: 100 })));
    await act(async () => void inside.dispatchEvent(new dom.MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: 200, clientY: 100 })));
    await act(async () => pointer(inside, 'pointerdown', 200, { y: 100, pointerType: 'touch', pointerId: 7 }));
    await wait(520);
    await act(async () => pointer(inside, 'pointerup', 200, { y: 100, pointerType: 'touch', pointerId: 7, buttons: 0 }));
  };
  // Inside the dial's sheet.
  const row = [...t.host.querySelectorAll<HTMLElement>('.pu-value-row')].find((r) => r.querySelector('.pu-value-row__word')?.textContent === 'Across')!;
  fire(row.querySelector('.pu-value-row__name')!, new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
  const sheet = dom.document.querySelector<HTMLElement>('.pu-sheet[data-modal]')!;
  await quiet(sheet.querySelector('.pu-sheet__title') ?? sheet);
  assert.equal(t.log.commits.length, 0, 'nothing deleted, copied, moved or added');
  assert.equal(t.log.chosen.length, 0, 'nothing chosen or let go');
  assert.equal(dom.document.querySelectorAll('[role="menu"]').length, 0, 'no picture menu');
  await act(async () => key(dom.document.activeElement!, 'keydown', 'Escape'));
  await wait(220);
  // Inside a light's menu: on its separator, which runs nothing of its own.
  await act(async () => void t.body('b').dispatchEvent(new dom.MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: 50, clientY: 50 })));
  const separator = dom.document.querySelector<HTMLElement>('[role="menu"] [role="separator"]')!;
  await quiet(separator);
  assert.equal(t.log.commits.length, 0);
  assert.equal(t.log.chosen.length, 0);
  assert.deepEqual(t.value().lights.map((l) => l.id), ['a', 'b', 'c']);
});
