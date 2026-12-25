// Lights and PlainLights, rendered by React 19 over a small DOM: every gesture many inputs and one commit (labelled,
// its from the value before), Esc and a second finger, the grips of a chosen light and of the whole, a pinch, adding
// by a double press, the tools and the keys, the list and the handles in step, lights named by id, the menus, a drag
// drawn with no render of the control, the canvas drawn after mount and given back at unmount, and the layout's CSS.
import { dom, frame, key, pointer, wheel } from './dom.test-helper.ts';
import { test, afterEach, after, before, beforeEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderToString } from 'react-dom/server';
import { act, createElement as h, Profiler, useEffect, useState } from 'react';
import { Lights, type LightsProps } from './lights.ts';
import { MessagesProvider } from './messages-provider.ts';
import { wholeInLimits } from './lights-edit.ts';
import type { Light, LightsValue } from '../lights/field.ts';
import { PlainLights } from './plain-lights.ts';
import { cleanup, fire, mountTree, sizeAll } from './render.test-helper.ts';
import { same } from './safe-assert.test-helper.ts';
import type { Commit } from './types.ts';
import { useHistory, type History } from './use-history.ts';

type Log = { inputs: LightsValue[]; commits: Commit<LightsValue>[]; cancels: LightsValue[]; renders: number; draws: number; chosen: string[][]; locks: [string, boolean][] };

// The timers are the file's own (mocked): a pinch ends 180 ms after its last step (one test below holds that rest to
// the millisecond), a hold after 450 ms, a timer of the page every 50 ms, each only when the test moves time on, so how
// fast the machine runs cannot end a pinch between two of its steps or open a menu early. Frames are the page's own
// (they come at once).
before(() => mock.timers.enable({ apis: ['setTimeout', 'setInterval'] }));
after(() => mock.timers.reset());
/** Time passing: a frame and 16 ms of the timers, again and again, until `ms` have passed. */
async function wait(ms: number): Promise<void> {
  for (let left = ms; left > 0; left -= 16) {
    await act(async () => {
      await frame();
      mock.timers.tick(Math.min(16, left));
    });
  }
}

let undo: (() => void)[] = [];
// ⌘ is pressed here: the page is a Mac's.
beforeEach(() => dom.document.documentElement.setAttribute('data-os', 'mac'));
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

function setup(more: Partial<LightsProps> & { echo?: boolean; start?: LightsValue; density?: string; wide?: number } = {}) {
  const wide = more.wide ?? 400;
  undo.push(sizeAll('pu-frame__picture', wide, (wide * 9) / 16));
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

test('the ring of a light over a picture as wide as a screen has more points than over a small one; dragged, only the lines of that light are written', async () => {
  const pointsOf = (d: string): number => d.split('L').length;
  const small = setup({ defaultSelected: ['a'] });
  const few = pointsOf(small.q('.pu-lights__outline').getAttribute('d')!);
  cleanup();
  const t = setup({ defaultSelected: ['a'], wide: 1920 });
  const rings = [...t.host.querySelectorAll('.pu-lights__outline')];
  assert.ok(pointsOf(rings[0]!.getAttribute('d')!) > Math.max(64, few), 'the ring');
  assert.ok(pointsOf(t.q('.pu-lights__feather').getAttribute('d')!) > pointsOf(rings[0]!.getAttribute('d')!), 'and the one at two radii, more');
  const written: Element[] = [];
  for (const el of t.host.querySelectorAll('.pu-lights__outline, .pu-lights__under, .pu-lights__feather')) {
    const set = el.setAttribute.bind(el);
    el.setAttribute = (name: string, value: string) => {
      if (name === 'd') written.push(el);
      set(name, value);
    };
  }
  await drag(t.body('a'), { x: 100, y: 50 }, [{ x: 110, y: 50 }, { x: 120, y: 50 }, { x: 130, y: 50 }], { release: false });
  assert.ok(written.includes(rings[0]!), 'the light in the hand');
  assert.ok(!written.includes(rings[1]!) && !written.includes(rings[2]!), 'the others stand');
  await act(async () => pointer(t.body('a'), 'pointerup', 130, { y: 50 }));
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

test('a pinch is one gesture while its steps come within 180 ms of each other; a rest of 180 ms ends it', async () => {
  const t = setup();
  const picture = t.q('.pu-frame__picture');
  const step = () => act(() => void wheel(picture, { ctrlKey: true, deltaY: -5, x: 100, y: 80 }));
  // Steps 100 ms apart, then 179 ms of rest: one gesture, still open.
  for (let i = 0; i < 4; i += 1) {
    await step();
    await wait(100);
  }
  await wait(79);
  assert.deepEqual(t.log.commits.map((c) => c.label), [], 'steps 100 ms apart and 179 ms of rest: not yet ended');
  await wait(1);
  assert.deepEqual(t.log.commits.map((c) => c.label), ['Zoom'], 'at 180 ms of rest: one commit');
  // A step, a rest of 180 ms, a step: two gestures.
  await step();
  await wait(180);
  await step();
  await wait(180);
  assert.deepEqual(t.log.commits.map((c) => c.label), ['Zoom', 'Zoom', 'Zoom'], 'a rest of 180 ms between two steps ends the first');
  assert.equal(new Set(t.log.commits.map((c) => c.gesture)).size, 3, 'each its own gesture');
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

// ------------------------------------------------------------------------------- consumers that answer otherwise

type Kind = 'clone' | 'derive' | 'commit-only' | 'timer';

/** What a consumer that keeps its numbers to two decimals keeps, of every value it is given. */
const rounded = (v: LightsValue): LightsValue => ({ ...v, zoom: Math.round(v.zoom * 100) / 100, lights: v.lights.map((l) => ({ ...l, x: Math.round(l.x * 100) / 100, y: Math.round(l.y * 100) / 100 })) });

/** A consumer of each kind: one that copies what it is sent, one that rounds it, one that waits for the commit, and a
 *  parent that draws the control again every 50 ms with a copy of its value. */
function consumer(kind: Kind) {
  undo.push(sizeAll('pu-frame__picture', 400, 225));
  const log = { inputs: 0, commits: [] as Commit<LightsValue>[], cancels: [] as LightsValue[] };
  let outside: ((v: LightsValue) => void) | null = null;
  let current = START;
  function Probe() {
    const [value, setValue] = useState(START);
    const [, tick] = useState(0);
    current = value;
    outside = setValue;
    useEffect(() => {
      if (kind !== 'timer') return;
      const id = setInterval(() => tick((n) => n + 1), 50);
      return () => clearInterval(id);
    }, []);
    return h(Lights, {
      value: kind === 'timer' ? { ...value } : value,
      onInput: (v: LightsValue) => {
        log.inputs += 1;
        if (kind === 'clone' || kind === 'timer') setValue({ ...v, lights: v.lights.map((l) => ({ ...l })) });
        if (kind === 'derive') setValue(rounded(v));
      },
      onCommit: (c: Commit<LightsValue>) => {
        log.commits.push(c);
        setValue(kind === 'derive' ? rounded(c.value) : c.value);
      },
      onCancel: (from: LightsValue) => {
        log.cancels.push(from);
        setValue(from);
      },
    });
  }
  const t = mountTree(h(Probe));
  return { ...t, log, value: () => current, outside: (v: LightsValue) => outside!(v), body: (id: string) => t.q<HTMLButtonElement>(`.pu-handle[data-light="${id}"]`) };
}

for (const kind of ['clone', 'derive', 'commit-only', 'timer'] as const) {
  test(`a consumer that ${kind === 'clone' ? 'copies what it is sent' : kind === 'derive' ? 'rounds what it is sent' : kind === 'commit-only' ? 'waits for the commit' : 'draws the control again on a timer'}: a drag and a pinch commit once, cancelled by nothing`, async () => {
    const t = consumer(kind);
    await drag(t.body('a'), { x: 100, y: 50 }, [{ x: 110, y: 50 }, { x: 120, y: 55 }, { x: 130, y: 60 }, { x: 140, y: 60 }]);
    if (kind === 'timer') await wait(120);
    assert.equal(t.log.cancels.length, 0, 'not cancelled');
    assert.ok(t.log.inputs >= 3, `${t.log.inputs} inputs`);
    assert.deepEqual(t.log.commits.map((c) => c.label), ['Move']);
    const picture = t.q('.pu-frame__picture');
    for (let i = 0; i < 5; i += 1) {
      await act(async () => void wheel(picture, { ctrlKey: true, deltaY: -10, x: 100, y: 80 }));
      await act(async () => frame());
    }
    await wait(260);
    assert.equal(t.log.cancels.length, 0);
    assert.deepEqual(t.log.commits.map((c) => c.label), ['Move', 'Zoom']);
    assert.ok(t.value().zoom > 1, 'the zoom is what was committed');
    // A true change from outside still cancels: the edge, which the drag does not change.
    await drag(t.body('b'), { x: 100, y: 50 }, [{ x: 120, y: 50 }, { x: 140, y: 50 }], { release: false });
    await act(async () => frame());
    await act(async () => t.outside({ ...t.value(), edge: 7 }));
    assert.equal(t.log.cancels.length, 1);
    assert.equal(t.log.cancels[0]!.edge, 7, 'the value now given');
    await act(async () => pointer(t.body('b'), 'pointerup', 140, { y: 50 }));
    assert.equal(t.log.commits.length, 2);
  });
}

// --------------------------------------------------------------------------- menus read the value when they run

test('a body’s menu after a change from outside: its lines say what is true now, and each runs on the value now', async () => {
  let outside: ((v: LightsValue) => void) | null = null;
  let current = START;
  undo.push(sizeAll('pu-frame__picture', 400, 225));
  const commits: Commit<LightsValue>[] = [];
  function Probe() {
    const [value, setValue] = useState(START);
    outside = setValue;
    current = value;
    return h(Lights, { value, onInput() {}, onCommit: (c: Commit<LightsValue>) => (commits.push(c), setValue(c.value)) });
  }
  const t = mountTree(h(Probe));
  const body = (id: string) => t.q(`.pu-handle[data-light="${id}"]`);
  const open = async (id: string) => {
    await act(async () => void body(id).dispatchEvent(new dom.MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: 50, clientY: 50 })));
    return [...dom.document.querySelectorAll<HTMLElement>('[role="menu"] [role="menuitem"]')];
  };
  // Switched off by its eye in the list (its body draws nothing new for that), then the edge changed from outside.
  const row = [...t.host.querySelectorAll<HTMLElement>('.pu-lights__row')][0]!;
  await act(async () => (row.querySelector('[aria-label="Switch off"]') as HTMLElement).click());
  await act(async () => outside!({ ...current, edge: 6.5 }));
  let lines = await open('a');
  assert.equal(lines[2]!.textContent, 'Switch on', 'the line says what is true now');
  await act(async () => lines[2]!.click());
  assert.deepEqual([current.edge, byId(current, 'a').on], [6.5, true]);
  for (const [i, label] of [[0, 'Duplicate'], [1, 'Mirror'], [3, 'Delete']] as const) {
    await act(async () => outside!({ ...current, edge: 6 + i / 10 }));
    lines = await open('b');
    await act(async () => lines[i]!.click());
    assert.equal(commits.at(-1)!.label, label);
    assert.equal(current.edge, 6 + i / 10, `${label} kept the edge given from outside`);
  }
  // Two lights left from outside, then one: the body's menu knows Delete would leave none.
  await act(async () => outside!({ ...current, lights: current.lights.slice(0, 1) }));
  lines = await open(current.lights[0]!.id);
  assert.equal(lines[3]!.querySelector('.pu-menu__word')!.textContent, 'Delete');
  assert.equal(lines[3]!.getAttribute('aria-disabled'), 'true', 'never the last light');
});

test('a menu opened before a change runs on the value after it', async () => {
  let outside: ((v: LightsValue) => void) | null = null;
  undo.push(sizeAll('pu-frame__picture', 400, 225));
  const commits: Commit<LightsValue>[] = [];
  function Probe() {
    const [value, setValue] = useState(START);
    outside = setValue;
    return h(Lights, { value, onInput() {}, onCommit: (c: Commit<LightsValue>) => (commits.push(c), setValue(c.value)) });
  }
  const t = mountTree(h(Probe));
  await act(async () => void t.q('.pu-handle[data-light="b"]').dispatchEvent(new dom.MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: 50, clientY: 50 })));
  const mirror = [...dom.document.querySelectorAll<HTMLElement>('[role="menuitem"]')][1]!;
  await act(async () => outside!({ ...START, edge: 5 }));
  await act(async () => mirror.click());
  assert.equal(commits.at(-1)!.value.edge, 5);
});

// ------------------------------------------------------------------------------------------- colours as drawn

test('the sequence’s bar and the swatches show the colours the picture is drawn with, read the lights’ way', () => {
  const warn = console.warn;
  console.warn = () => {};
  try {
    const t = setup({ start: { ...START, sequence: [[0, 'hsl(0, 100%, 50%)'], [0.5, 'oklch(0.7 0.1 200)'], [1, 'white']] } });
    const bar = t.q('.pu-lights__bar').style.backgroundImage;
    assert.match(bar, /#ff0000 0%/);
    assert.match(bar, /#ffffff 100%/);
    assert.ok(!/oklch/.test(bar), 'the unread stop is left out of the bar, as out of the picture');
    t.unmount();
    const p = setup({ start: { ...START, reading: 'paint', ground: 'oklch(0.2 0 0)', lights: START.lights.map((l) => ({ ...l, colour: 'rebeccapurple' })) } });
    assert.equal(p.body('a').querySelector<HTMLElement>('.pu-handle__mark')!.style.getPropertyValue('--pu-handle-colour'), '#663399');
    assert.equal(p.row('Light 1').querySelector<HTMLElement>('.pu-lights__swatch')!.style.background, '#663399');
  } finally {
    console.warn = warn;
  }
});

test('a light’s colour changed from outside reaches its body', async () => {
  let outside: ((v: LightsValue) => void) | null = null;
  undo.push(sizeAll('pu-frame__picture', 400, 225));
  const paint = { ...START, reading: 'paint' as const, lights: START.lights.map((l) => ({ ...l, colour: '#ff0000' })) };
  function Probe() {
    const [value, setValue] = useState<LightsValue>(paint);
    outside = setValue;
    return h(Lights, { value, onInput() {}, onCommit() {} });
  }
  const t = mountTree(h(Probe));
  const mark = () => t.q('.pu-handle[data-light="a"] .pu-handle__mark').style.getPropertyValue('--pu-handle-colour');
  assert.equal(mark(), '#ff0000');
  await act(async () => outside!({ ...paint, lights: paint.lights.map((l) => (l.id === 'a' ? { ...l, colour: '#00ff00' } : l)) }));
  assert.equal(mark(), '#00ff00');
});

// ------------------------------------------------------------------------------------------- the grid, mirrored

test('right to left: ← goes on to the next cell of a row and → back, as the row reads', async () => {
  undo.push(sizeAll('pu-frame__picture', 400, 225));
  const t = mountTree(h('div', { dir: 'rtl' }, h(Lights, { value: START, onInput() {}, onCommit() {}, onLock() {} })));
  const row = t.q('.pu-lights__row');
  const lock = row.querySelector<HTMLButtonElement>('[data-cell="lock"] button')!;
  await act(async () => lock.focus());
  await act(async () => key(lock, 'keydown', 'ArrowLeft'));
  same(dom.document.activeElement, row.querySelector('[data-cell="eye"] button'));
  await act(async () => key(dom.document.activeElement!, 'keydown', 'ArrowRight'));
  same(dom.document.activeElement, lock);
});

// ----------------------------------------------------------------------------------------------- PlainLights

test('PlainLights: the full picture after a rough one waits a frame more, never sharing the commit’s frame', () => {
  const log = { draws: 0 };
  countDraws(log);
  // Frames by hand: each step runs the callbacks asked for before it, and those they ask for wait for the next.
  let queue: FrameRequestCallback[] = [];
  const raf = dom.requestAnimationFrame;
  const caf = dom.cancelAnimationFrame;
  dom.requestAnimationFrame = ((fn: FrameRequestCallback) => (queue.push(fn), queue.length)) as typeof raf;
  dom.cancelAnimationFrame = (() => {}) as typeof caf;
  undo.push(() => {
    dom.requestAnimationFrame = raf;
    dom.cancelAnimationFrame = caf;
  });
  const step = () =>
    act(() => {
      const now = queue;
      queue = [];
      for (const fn of now) fn(0);
    });
  const t = mountTree(h(PlainLights, { value: START, ratio: 16 / 9, rough: true }));
  step();
  const canvas = t.q<HTMLCanvasElement>('canvas');
  assert.deepEqual([canvas.width, log.draws], [80, 1]);
  t.render(h(PlainLights, { value: START, ratio: 16 / 9 }));
  step();
  assert.deepEqual([canvas.width, log.draws], [80, 1], 'not yet');
  step();
  assert.deepEqual([canvas.width, log.draws], [160, 2]);
  t.unmount();
});

test('PlainLights inside Lights draws once an input with a consumer that echoes, or copies, what it is sent', async () => {
  for (const kind of ['echo', 'clone'] as const) {
    const log = { draws: 0 };
    countDraws(log);
    undo.push(sizeAll('pu-frame__picture', 400, 225));
    let inputs = 0;
    function Probe() {
      const [value, setValue] = useState(START);
      return h(Lights, {
        value,
        onInput: (v: LightsValue) => {
          inputs += 1;
          // As a consumer does whose state lands a moment later (a store, a frame of its own).
          setTimeout(() => setValue(kind === 'echo' ? v : { ...v, lights: v.lights.map((l) => ({ ...l })) }), 0);
        },
        onCommit: (c: Commit<LightsValue>) => setValue(c.value),
      });
    }
    const t = mountTree(h(Probe));
    await act(async () => frame());
    const before = log.draws;
    const handle = t.q('.pu-handle[data-light="a"]');
    await act(async () => pointer(handle, 'pointerdown', 100, { y: 50 }));
    for (const x of [110, 120, 130, 140, 150])
      await act(async () => {
        pointer(handle, 'pointermove', x, { y: 50 });
        await frame();
        await wait(5);
        await frame();
      });
    assert.ok(log.draws - before <= inputs, `${kind}: ${log.draws - before} draws for ${inputs} inputs`);
    t.unmount();
  }
});

// ------------------------------------------------------------------------- a line does what it says

/** A Lights whose value and locks can be changed from outside, its commits and lock calls kept. */
function outsideProbe() {
  undo.push(sizeAll('pu-frame__picture', 400, 225));
  const log = { commits: [] as Commit<LightsValue>[], locks: [] as [string, boolean][] };
  let setOutside: ((v: LightsValue) => void) | null = null;
  let setLockedOutside: ((ids: string[]) => void) | null = null;
  let current = START;
  function Probe() {
    const [value, setValue] = useState(START);
    const [locked, setLocked] = useState<string[]>([]);
    setOutside = setValue;
    setLockedOutside = setLocked;
    current = value;
    return h(Lights, {
      value,
      locked,
      onInput() {},
      onCommit: (c: Commit<LightsValue>) => (log.commits.push(c), setValue(c.value)),
      onLock: (id: string, on: boolean) => (log.locks.push([id, on]), setLocked((l) => (on ? [...l, id] : l.filter((x) => x !== id)))),
    });
  }
  const t = mountTree(h(Probe));
  const items = () => [...dom.document.querySelectorAll<HTMLElement>('[role="menu"] [role="menuitem"]')];
  const word = (el: HTMLElement) => el.querySelector('.pu-menu__word')!.textContent;
  return {
    ...t,
    log,
    value: () => current,
    outside: (v: LightsValue) => setOutside!(v),
    lockOutside: (ids: string[]) => setLockedOutside!(ids),
    items,
    word,
    bodyMenu: async (id: string) => {
      await act(async () => void t.q(`.pu-handle[data-light="${id}"]`).dispatchEvent(new dom.MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: 50, clientY: 50 })));
      return items();
    },
    rowMenu: async (name: string) => {
      const row = [...t.host.querySelectorAll<HTMLElement>('.pu-lights__row')].find((r) => r.textContent?.includes(name))!;
      await act(async () => key(row.querySelector('.pu-lights__name') ?? row, 'keydown', 'F10', { shiftKey: true }));
      return items();
    },
  };
}

const withOn = (v: LightsValue, id: string, on: boolean): LightsValue => ({ ...v, lights: v.lights.map((l) => (l.id === id ? { ...l, on } : l)) });

test('a menu left open while the light is switched from outside: "Switch off" switches off (here nothing), never on', async () => {
  const t = outsideProbe();
  let lines = await t.bodyMenu('a');
  assert.equal(t.word(lines[2]!), 'Switch off');
  await act(async () => t.outside(withOn(t.value(), 'a', false)));
  await act(async () => lines[2]!.click());
  assert.equal(t.log.commits.length, 0, 'already off: nothing committed');
  assert.equal(byId(t.value(), 'a').on, false);
  // And the other way: opened on "Switch on", switched on from outside, chosen.
  lines = await t.bodyMenu('a');
  assert.equal(t.word(lines[2]!), 'Switch on');
  await act(async () => t.outside(withOn(t.value(), 'a', true)));
  await act(async () => lines[2]!.click());
  assert.equal(t.log.commits.length, 0);
  assert.equal(byId(t.value(), 'a').on, true);
  // Not changed from outside, the line does its work: one commit, labelled as it says.
  lines = await t.bodyMenu('a');
  await act(async () => lines[2]!.click());
  assert.deepEqual(t.log.commits.map((c) => c.label), ['Switch off']);
  assert.equal(byId(t.value(), 'a').on, false);
});

test('a menu left open while the light is locked from outside: "Lock" locks (here nothing), never unlocks', async () => {
  const t = outsideProbe();
  let lines = await t.rowMenu('Light 2');
  assert.equal(t.word(lines[3]!), 'Lock');
  await act(async () => t.lockOutside(['b']));
  await act(async () => lines[3]!.click());
  assert.deepEqual(t.log.locks, [], 'already locked: the consumer is not told');
  lines = await t.rowMenu('Light 2');
  assert.equal(t.word(lines[3]!), 'Unlock');
  await act(async () => t.lockOutside([]));
  await act(async () => lines[3]!.click());
  assert.deepEqual(t.log.locks, [], 'already unlocked');
  lines = await t.rowMenu('Light 2');
  await act(async () => lines[3]!.click());
  assert.deepEqual(t.log.locks, [['b', true]]);
});

test('the list’s eye sets the state its label names, and the reading changes only the reading of the value now', async () => {
  const t = outsideProbe();
  const eye = () => [...t.host.querySelectorAll<HTMLElement>('.pu-lights__row')][0]!.querySelector<HTMLElement>('[data-cell="eye"] button')!;
  assert.equal(eye().getAttribute('aria-label'), 'Switch off');
  await act(async () => eye().click());
  assert.equal(byId(t.value(), 'a').on, false);
  assert.equal(eye().getAttribute('aria-label'), 'Switch on');
  await act(async () => eye().click());
  assert.equal(byId(t.value(), 'a').on, true);
  assert.deepEqual(t.log.commits.map((c) => c.label), ['Switch off', 'Switch on']);
  // The reading: changed from outside first, then Paint chosen: the edge given from outside is kept.
  await act(async () => t.outside({ ...t.value(), edge: 5.5 }));
  const paint = [...t.host.querySelectorAll<HTMLElement>('[role="radio"]')].find((r) => r.textContent === 'Paint')!;
  await act(async () => paint.click());
  assert.equal(t.log.commits.at(-1)!.value.reading, 'paint');
  assert.equal(t.log.commits.at(-1)!.value.edge, 5.5);
});

// ------------------------------------------------------------------- an answer that is not taken for one

test('a consumer that writes in the defaults (on, bend) is answering, not interrupting: the drag goes on', async () => {
  undo.push(sizeAll('pu-frame__picture', 400, 225));
  const log = { commits: [] as Commit<LightsValue>[], cancels: 0 };
  const said: string[] = [];
  const warn = console.warn;
  console.warn = (text: string) => void said.push(text);
  undo.push(() => void (console.warn = warn));
  const filled = (v: LightsValue): LightsValue => ({ ...v, lights: v.lights.map((l) => ({ on: true, bend: 0, sBend: 0, ...l })) });
  function Probe() {
    const [value, setValue] = useState(START);
    return h(Lights, { value, onInput: (v: LightsValue) => setValue(filled(v)), onCommit: (c: Commit<LightsValue>) => (log.commits.push(c), setValue(filled(c.value))), onCancel: () => void (log.cancels += 1) });
  }
  const t = mountTree(h(Probe));
  await drag(t.q('.pu-handle[data-light="a"]'), { x: 100, y: 50 }, [{ x: 110, y: 50 }, { x: 120, y: 55 }, { x: 130, y: 60 }]);
  assert.equal(log.cancels, 0);
  assert.deepEqual(log.commits.map((c) => c.label), ['Move']);
  assert.deepEqual(said.filter((s) => s.includes('came back changed')), []);
});

test('a consumer whose answer changes something else (it reorders): the gesture is cancelled and that is said once a control, by path', async () => {
  undo.push(sizeAll('pu-frame__picture', 400, 225));
  const log = { commits: [] as Commit<LightsValue>[], cancels: 0 };
  const said: string[] = [];
  const warn = console.warn;
  console.warn = (text: string) => void said.push(text);
  undo.push(() => void (console.warn = warn));
  let mode: 'reorder' | 'other' = 'reorder';
  const answer = (v: LightsValue): LightsValue =>
    mode === 'reorder' ? { ...v, lights: [...v.lights].sort((p, q) => p.x - q.x) } : { ...v, lights: v.lights.map((l) => (l.id === 'b' ? { ...l, rx: l.rx + 0.1 } : l)) };
  function Probe() {
    const [value, setValue] = useState(START);
    return h(Lights, { value, onInput: (v: LightsValue) => setValue(answer(v)), onCommit: (c: Commit<LightsValue>) => (log.commits.push(c), setValue(c.value)), onCancel: (from: LightsValue) => (log.cancels += 1, setValue(from)) });
  }
  const t = mountTree(h(Probe));
  // Light a dragged past light c: the consumer's order changes, which the drag does not do.
  await drag(t.q('.pu-handle[data-light="a"]'), { x: 100, y: 50 }, [{ x: 200, y: 50 }, { x: 260, y: 50 }]);
  assert.equal(log.cancels, 1);
  const told = said.filter((s) => s.includes('came back changed'));
  assert.equal(told.length, 1);
  assert.match(told[0]!, /changed at lights \(which lights there are, or their order\)/);
  assert.match(told[0]!, /hand back what you were given/);
  // Said once: another kind of wrong answer is not said again.
  mode = 'other';
  await drag(t.q('.pu-handle[data-light="a"]'), { x: 100, y: 50 }, [{ x: 110, y: 50 }]);
  assert.equal(log.cancels, 2);
  assert.equal(said.filter((s) => s.includes('came back changed')).length, 1);
});

test('the reading chosen during a drag: the drag commits first, and the reading keeps where it left the light', async () => {
  const t = outsideProbe();
  const handle = t.q('.pu-handle[data-light="a"]');
  await drag(handle, { x: 100, y: 50 }, [{ x: 120, y: 50 }, { x: 140, y: 50 }], { release: false });
  await act(async () => frame());
  const paint = [...t.host.querySelectorAll<HTMLElement>('[role="radio"]')].find((r) => r.textContent === 'Paint')!;
  await act(async () => paint.click());
  assert.deepEqual(t.log.commits.map((c) => c.label), ['Move', 'Paint']);
  assert.equal(byId(t.log.commits[1]!.value, 'a').x, byId(t.log.commits[0]!.value, 'a').x, 'the light where the drag left it');
  assert.ok(byId(t.log.commits[1]!.value, 'a').x > START.lights[0]!.x);
  await act(async () => pointer(handle, 'pointerup', 140, { y: 50 }));
});

// ------------------------------------------------------------- the consumer's history through a gesture

test('an undo of the light in hand during a drag: the drag goes on from it, and its commit follows the page’s history', async () => {
  undo.push(sizeAll('pu-frame__picture', 400, 225));
  let history: History | null = null;
  let current = START;
  function Probe() {
    const [value, setValue] = useState(START);
    const steps = useHistory();
    history = steps;
    current = value;
    return h(Lights, {
      value,
      onInput: (v: LightsValue) => setValue(v),
      onCommit: (c: Commit<LightsValue>) => {
        setValue(c.value);
        steps.record(c, setValue);
      },
      onCancel: (from: LightsValue) => setValue(from),
    });
  }
  const t = mountTree(h(Probe));
  const body = () => t.q<HTMLButtonElement>('.pu-handle[data-light="a"]');
  // A first step of history: Light 1 moved by the keys.
  await act(async () => {
    key(body(), 'keydown', 'ArrowRight', { shiftKey: true });
    key(body(), 'keyup', 'ArrowRight', { shiftKey: true });
  });
  assert.equal(byId(current, 'a').x, 0.7);
  // A drag of it, and in the middle of it that step undone: the page holds the value before it.
  await drag(body(), { x: 100, y: 50 }, [{ x: 110, y: 50 }, { x: 120, y: 50 }], { release: false });
  await act(async () => void history!.undo());
  assert.equal(byId(current, 'a').x, 0.6);
  await act(async () => {
    pointer(body(), 'pointermove', 140, { y: 50 });
    await frame();
  });
  await act(async () => pointer(body(), 'pointerup', 140, { y: 50 }));
  assert.equal(history!.steps.length, 1, 'the drag is one step; the undone one is gone, as any new step drops it');
  assert.ok(byId(current, 'a').x > 0.7, 'the hand holding the light won');
  // Undone, the page holds what it held when the drag was committed over it: the value the undo gave.
  await act(async () => void history!.undo());
  assert.equal(byId(current, 'a').x, 0.6);
  assert.equal(history!.canUndo, false);
  await act(async () => void history!.redo());
  assert.ok(byId(current, 'a').x > 0.7);
});

test('an answer that lands late is still an answer: two copies in a row never move the gesture’s from', async () => {
  undo.push(sizeAll('pu-frame__picture', 400, 225));
  const sent: LightsValue[] = [];
  const commits: Commit<LightsValue>[] = [];
  let answer: ((v: LightsValue) => void) | null = null;
  function Probe() {
    const [value, setValue] = useState(START);
    answer = setValue;
    return h(Lights, { value, onInput: (v: LightsValue) => void sent.push(v), onCommit: (c: Commit<LightsValue>) => (commits.push(c), setValue(c.value)) });
  }
  const t = mountTree(h(Probe));
  const body = t.q<HTMLButtonElement>('.pu-handle[data-light="a"]');
  await drag(body, { x: 100, y: 50 }, [{ x: 110, y: 50 }, { x: 120, y: 50 }, { x: 130, y: 50 }], { release: false });
  assert.ok(sent.length >= 3);
  // The answers come only now, one after another: the second comes with no input waiting for it.
  for (const v of sent.slice(0, 3)) await act(async () => answer!({ ...v, lights: v.lights.map((l) => ({ ...l })) }));
  await act(async () => pointer(body, 'pointerup', 130, { y: 50 }));
  assert.equal(commits.length, 1);
  assert.equal(commits[0]!.from, START, 'from is the value before the drag');
});

test('a consumer that reorders the lights: a pinch is cancelled whole, nothing of it applied, and no step begins after', async () => {
  undo.push(sizeAll('pu-frame__picture', 400, 225));
  const log = { inputs: 0, cancels: 0, commits: [] as Commit<LightsValue>[] };
  let current = START;
  // It turns the list over every time it is sent one, so its answer always changes the order.
  const sorted = (v: LightsValue): LightsValue => ({ ...v, lights: [...v.lights].reverse() });
  const warn = console.warn;
  console.warn = () => {};
  undo.push(() => void (console.warn = warn));
  function Probe() {
    const [value, setValue] = useState(START);
    current = value;
    return h(Lights, {
      value,
      onInput: (v: LightsValue) => {
        log.inputs += 1;
        setValue(sorted(v));
      },
      onCommit: (c: Commit<LightsValue>) => (log.commits.push(c), setValue(c.value)),
      onCancel: (from: LightsValue) => ((log.cancels += 1), setValue(from)),
    });
  }
  const t = mountTree(h(Probe));
  const picture = t.q('.pu-frame__picture');
  for (let i = 0; i < 5; i += 1) {
    await act(async () => void wheel(picture, { ctrlKey: true, deltaY: -10, x: 100, y: 80 }));
    await act(async () => frame());
  }
  await wait(260);
  assert.deepEqual([log.inputs, log.cancels, log.commits.length], [1, 1, 0], 'one input, its answer cancels it, and the rest of the pinch is not heard');
  assert.equal(current.zoom, START.zoom, 'nothing of the pinch stays without a step of history');
  assert.deepEqual(current.lights.map((l) => l.id), ['c', 'b', 'a'], 'the order is the consumer’s own');
  // A drag the same: cancelled at its first answer, and its first move is not kept.
  await drag(t.q('.pu-handle[data-light="a"]'), { x: 100, y: 50 }, [{ x: 120, y: 50 }, { x: 140, y: 50 }]);
  assert.deepEqual([log.cancels, log.commits.length], [2, 0]);
  assert.equal(byId(current, 'a').x, 0.6);
  assert.deepEqual(current.lights.map((l) => l.id), ['a', 'b', 'c']);
});

test('a line or a switch naming the state a light is already in commits nothing, and a gesture going on goes on', async () => {
  const t = setup();
  const eye = (name: string) => t.row(name).closest('[role="row"]')!.querySelector<HTMLElement>('[data-cell="eye"] button')!;
  // The eye pressed again before its row is drawn anew, while an arrow held on Light 1 is moving it.
  await act(async () => {
    eye('Light 2').click();
    key(t.body('a'), 'keydown', 'ArrowRight');
    eye('Light 2').click();
    key(t.body('a'), 'keydown', 'ArrowRight');
    key(t.body('a'), 'keyup', 'ArrowRight');
  });
  assert.deepEqual(t.log.commits.map((c) => c.label), ['Switch off', 'Move']);
  assert.equal(byId(t.log.commits[1]!.value, 'a').x, 0.62, 'the held arrow is one gesture, two steps long');
  assert.equal(byId(t.value(), 'b').on, false);
  // The menu's line the same: chosen for a light already so, nothing; chosen for one that is not, it sets that state.
  const lines = async (id: string) => {
    await act(async () => void t.body(id).dispatchEvent(new dom.MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: 50, clientY: 50 })));
    return [...dom.document.querySelectorAll<HTMLElement>('[role="menu"] [role="menuitem"]')];
  };
  const off = (await lines('b'))[2]!;
  assert.equal(off.querySelector('.pu-menu__word')!.textContent, 'Switch on');
  await act(async () => off.click());
  assert.equal(byId(t.value(), 'b').on, true);
  assert.equal(t.log.commits.at(-1)!.label, 'Switch on');
});

// --------------------------------------------------------------------------------------- the picture's height

test('the picture is held to the window’s height under a finger only: at a desk it takes its column’s whole width', () => {
  const css = readFileSync(new URL('../styles/components/lights.css', import.meta.url), 'utf8');
  const rule = /\.pu-lights \.pu-frame__picture \{([^}]*)\}/.exec(css)![1]!;
  assert.match(rule, /max-width: max\(calc\(var\(--pu-lights-picture-most\) \* var\(--pu-lights-ratio\)\), calc\(100% \* \(1 - var\(--pu-lights-strip\)\)\)\);/);
  // The switch it reads is the scope's: 0 at a desk, 1 under a finger.
  const scopes = readFileSync(new URL('../styles/scopes.css', import.meta.url), 'utf8');
  const of = (selector: string) => new RegExp(`${selector} \\{[^}]*--pu-lights-strip: (\\d);`).exec(scopes)?.[1];
  assert.deepEqual(
    [of('\\[data-density="compact"\\]'), of('\\[data-density="comfortable"\\]'), of('\\[data-density="touch"\\]'), of('@media \\(pointer: coarse\\) \\{\\s*:root:not\\(\\[data-density\\]\\)')],
    ['0', '0', '1', '1'],
  );
  // What the rule comes to, worked out from the stylesheets as written: a column 600 px wide in a window 500 px tall.
  const tokens = readFileSync(new URL('../styles/tokens.css', import.meta.url), 'utf8');
  const most = /--pu-lights-picture-most: ([^;]+);/.exec(tokens)![1]!;
  const widthAt = (strip: number): number => {
    const max = /max-width: ([^;]+);/.exec(rule)![1]!;
    const sum = max
      .replaceAll('var(--pu-lights-picture-most)', `(${most})`)
      .replaceAll(/([\d.]+)svh/g, (_, share: string) => `(500 * ${share} / 100)`)
      .replaceAll('var(--pu-lights-ratio)', String(16 / 9))
      .replaceAll('var(--pu-lights-strip)', String(strip))
      .replaceAll('100%', '600')
      .replaceAll('calc(', '(')
      .replaceAll('max(', 'Math.max(')
      .replaceAll('min(', 'Math.min(');
    // Not in --pu-viewport-h either, which a keyboard shortens: the picture would be another size under the hand.
    assert.match(sum, /^([\d\s.+\-*/(),]|Math\.max|Math\.min)+$/, sum);
    return Math.round(new Function(`return ${sum};`)() as number);
  };
  assert.equal(widthAt(0), 600, 'at a desk: the whole column');
  assert.equal(widthAt(1), Math.round(500 * 0.6 * (16 / 9)), 'under a finger: held to 60% of the window’s height');
});

// ------------------------------------------------------------------------------------------- a body's number

test('each body carries its light’s number, as the list names it: lights of one colour are told apart, and say nothing more', async () => {
  const same = { ...START, lights: START.lights.map((l) => ({ ...l, strength: 0.7 })) };
  const t = setup({ start: same });
  const tags = () => ['a', 'b', 'c'].map((id) => t.body(id).querySelector('.pu-handle__tag')?.textContent);
  assert.deepEqual(tags(), ['1', '2', '3']);
  const colours = ['a', 'b', 'c'].map((id) => t.body(id).querySelector<HTMLElement>('.pu-handle__mark')!.style.getPropertyValue('--pu-handle-colour'));
  assert.equal(new Set(colours).size, 1, 'one colour: the number is what tells them apart');
  assert.equal(t.body('a').querySelector('.pu-handle__tag')!.getAttribute('aria-hidden'), 'true');
  assert.equal(t.body('a').getAttribute('aria-label'), 'Light 1, across 0.6, down 0.33', 'its name already says it');
  // Moved down the list, it takes its new number, and so does the light it passed.
  await act(async () => key(t.row('Light 1'), 'keydown', 'ArrowDown', { altKey: true }));
  assert.deepEqual(tags(), ['2', '1', '3']);
});

test('cancelled from outside: what the gesture changed is put back, what the outside changed is kept, even in the light in hand', async () => {
  undo.push(sizeAll('pu-frame__picture', 400, 225));
  const cancels: LightsValue[] = [];
  let outside: ((v: LightsValue) => void) | null = null;
  let current = START;
  function Probe() {
    const [value, setValue] = useState(START);
    outside = setValue;
    current = value;
    return h(Lights, { value, onInput: (v: LightsValue) => setValue(v), onCommit: (c: Commit<LightsValue>) => setValue(c.value), onCancel: (from: LightsValue) => (cancels.push(from), setValue(from)) });
  }
  const t = mountTree(h(Probe));
  const body = t.q<HTMLButtonElement>('.pu-handle[data-light="a"]');
  await drag(body, { x: 100, y: 50 }, [{ x: 120, y: 60 }, { x: 140, y: 70 }], { release: false });
  const moved = byId(current, 'a');
  assert.ok(moved.x > 0.6 && moved.y > 0.33, 'the page holds the drag’s inputs');
  // From outside: the edge, and Light 1's across (not its down), over the page's value of now.
  await act(async () => outside!({ ...current, edge: 7, lights: current.lights.map((l) => (l.id === 'a' ? { ...l, x: 0.25 } : l)) }));
  assert.equal(cancels.length, 1);
  assert.deepEqual([cancels[0]!.edge, byId(cancels[0]!, 'a').x, byId(cancels[0]!, 'a').y], [7, 0.25, 0.33]);
  await act(async () => pointer(body, 'pointerup', 140, { y: 70 }));
  assert.deepEqual([current.edge, byId(current, 'a').x, byId(current, 'a').y], [7, 0.25, 0.33]);
});

// ------------------------------------------------------------------------- a gesture named by what it changed

test('two fingers moved together, with no pinch, commit a Shift; the zoom is untouched', async () => {
  const t = setup({ echo: true });
  const area = t.q('.pu-lights__frame-area');
  const finger = (id: number) => ({ y: 100, pointerType: 'touch', pointerId: id });
  await act(async () => {
    pointer(area, 'pointerdown', 150, finger(1));
    pointer(area, 'pointerdown', 250, finger(2));
  });
  for (let i = 1; i <= 8; i += 1)
    await act(async () => {
      pointer(area, 'pointermove', 150 + i * 5, finger(1));
      pointer(area, 'pointermove', 250 + i * 5, finger(2));
      await frame();
    });
  await act(async () => {
    pointer(area, 'pointerup', 190, finger(1));
    pointer(area, 'pointerup', 290, finger(2));
  });
  await wait(260);
  assert.deepEqual(t.log.commits.map((c) => c.label), ['Shift']);
  const c = t.log.commits[0]!;
  assert.equal(c.value.zoom, START.zoom);
  assert.ok(c.value.x > START.x, `${c.value.x}`);
});

test('⌘ with the wheel out and back in to the zoom it began at gives the shift back: nothing changed, nothing committed', async () => {
  const t = setup({ start: { ...START, zoom: 3, x: 1.5 } });
  const picture = t.q('.pu-frame__picture');
  // Out, then in past the most: the zoom comes back to 3, and the shift the limit pulled in on the way comes back too.
  for (const deltaY of [40, 40, 40, -40, -40, -40, -40, -40, -40])
    await act(async () => {
      wheel(picture, { ctrlKey: true, deltaY, x: 100, y: 80 });
      await frame();
    });
  await wait(260);
  assert.deepEqual(t.log.commits.map((c) => c.label), []);
  assert.deepEqual([t.value().zoom, t.value().x], [3, 1.5]);
  // Out, and only part of the way back: the shift is the limit's at the zoom it ends at, not the least it reached.
  for (const deltaY of [40, 40, 40, -40])
    await act(async () => {
      wheel(picture, { ctrlKey: true, deltaY, x: 100, y: 80 });
      await frame();
    });
  await wait(260);
  const c = t.log.commits.at(-1)!;
  assert.equal(c.label, 'Zoom');
  const once = wholeInLimits({ ...c.from, zoom: c.value.zoom }, 16 / 9, c.from);
  assert.equal(c.value.x, once.x, 'limited once, from where it began');
});

test('⌘ with the wheel in past the most zoom and one step back out: the way back zooms out at once', async () => {
  const t = setup({ echo: true, start: { ...START, zoom: 3 } });
  const picture = t.q('.pu-frame__picture');
  for (const deltaY of [-40, -40, -40, 40])
    await act(async () => {
      wheel(picture, { ctrlKey: true, deltaY, x: 100, y: 80 });
      await frame();
    });
  assert.ok(t.value().zoom < 3, `${t.value().zoom}: out from the most by the step back, not after the steps asked past it`);
  await wait(260);
});

test('two fingers carried past the shift’s limit and back: the way back moves at once', async () => {
  const t = setup({ echo: true });
  const area = t.q('.pu-lights__frame-area');
  const finger = (id: number) => ({ y: 100, pointerType: 'touch', pointerId: id });
  await act(async () => {
    pointer(area, 'pointerdown', 150, finger(1));
    pointer(area, 'pointerdown', 250, finger(2));
  });
  const to = async (dx: number) =>
    act(async () => {
      pointer(area, 'pointermove', 150 + dx, finger(1));
      pointer(area, 'pointermove', 250 + dx, finger(2));
      await frame();
    });
  // Far past the limit (the arrangement's middle at the frame's edge), 10 px a frame as fingers go, then back 40 px.
  for (let dx = 10; dx <= 600; dx += 10) await to(dx);
  const most = t.value().x;
  assert.deepEqual([most, t.value().zoom], [0.5, 1], 'held at the limit, and no zoom');
  for (let dx = 590; dx >= 560; dx -= 10) await to(dx);
  assert.ok(t.value().x < most, `${t.value().x}: back by the way back, not after the 400 px asked past the limit`);
  await act(async () => {
    pointer(area, 'pointerup', 710, finger(1));
    pointer(area, 'pointerup', 810, finger(2));
  });
  await wait(260);
});

test('a pinch reads where it began once: a stored shift past its limit, zoomed in and back, is where it was', async () => {
  const t = setup({ start: { ...START, zoom: 1, x: 1.5 } });
  const picture = t.q('.pu-frame__picture');
  // In a long way, then out part of the way: the zoom ends above 1, where the stored shift is no further out.
  for (const deltaY of [-40, -40, -40, -40, 40, 40])
    await act(async () => {
      wheel(picture, { ctrlKey: true, deltaY, x: 100, y: 80 });
      await frame();
    });
  await wait(260);
  const c = t.log.commits.at(-1)!;
  assert.equal(c.label, 'Zoom');
  assert.ok(c.value.zoom > 1);
  assert.equal(c.value.x, 1.5, 'the shift it began with, kept');
});

// --------------------------------------------------------------------------- a change of nothing to the eye

test('a stored shift past its limit dragged further out changes nothing, and commits nothing; numbers not touched are not rounded', async () => {
  const stored: LightsValue = { ...START, aspect: 16 / 9, zoom: 1, x: 1.5, lights: START.lights.map((l) => (l.id === 'a' ? { ...l, rx: 0.123456 } : l)) };
  const t = setup({ start: stored });
  await drag(t.q('.pu-lights__ground'), { x: 100, y: 100 }, [{ x: 160, y: 100 }, { x: 220, y: 100 }]);
  assert.deepEqual(t.log.commits.map((c) => c.label), [], 'held where it was: nothing to undo');
  // The corner's zoom: the aspect, 16 / 9 as stored, is not the gesture's and stays as it was.
  await drag(t.handle('Zoom')!, { x: 100, y: 50 }, [{ x: 110, y: 55 }, { x: 120, y: 60 }]);
  let c = t.log.commits.at(-1)!;
  assert.equal(c.label, 'Zoom');
  assert.equal(c.value.aspect, 16 / 9);
  // A light moved: its length, 0.123456, is not the move's and stays as it was.
  await drag(t.body('a'), { x: 100, y: 50 }, [{ x: 120, y: 50 }, { x: 140, y: 50 }]);
  c = t.log.commits.at(-1)!;
  assert.equal(c.label, 'Move');
  assert.equal(byId(c.value, 'a').rx, 0.123456);
});

test('the shift rows’ range is written as their figures are, never as float noise', () => {
  const t = setup();
  const row = (field: string) => t.q(`[data-lights-number="${field}"] input`);
  for (const field of ['x', 'y']) {
    assert.equal(row(field).getAttribute('aria-valuemin'), '-0.5', field);
    assert.equal(row(field).getAttribute('aria-valuemax'), '0.5', field);
  }
  t.unmount();
  const zoomed = setup({ start: { ...START, zoom: 2.37, turn: 23 } });
  for (const field of ['x', 'y'])
    for (const end of ['aria-valuemin', 'aria-valuemax']) {
      const n = zoomed.q(`[data-lights-number="${field}"] input`).getAttribute(end)!;
      assert.match(n, /^-?\d+(\.\d{1,2})?$/, `${field} ${end} ${n}`);
    }
});

// ------------------------------------------------------------------------------------- a body's number, placed

test('the chosen body’s number stands at the corner facing away from its knob; the others at the upper right', async () => {
  const tilted: LightsValue = { ...START, lights: START.lights.map((l) => (l.id === 'c' ? { ...l, angle: -60 } : l)) };
  const t = setup({ start: tilted, defaultSelected: ['a'] });
  const at = (id: string) => t.body(id).querySelector('.pu-handle__tag')!.getAttribute('data-at');
  assert.deepEqual([at('a'), at('b'), at('c')], ['top-left', 'top-right', 'top-right'], 'Light 1 points right: its knob is there');
  t.unmount();
  const u = setup({ start: tilted, defaultSelected: ['c'] });
  assert.equal(u.body('c').querySelector('.pu-handle__tag')!.getAttribute('data-at'), 'bottom-left', 'pointing up and right');
  // Turned by its knob while it is held, the number goes round with it, drawn by style.
  const knob = u.handle('Angle')!;
  const body = u.body('c');
  const px = (el: HTMLElement, side: 'left' | 'top') => (parseFloat(el.style[side]) / 100) * (side === 'left' ? 400 : 225);
  // The knob brought to 60 px straight under the body.
  const dx = px(body, 'left') - px(knob, 'left');
  const dy = px(body, 'top') - px(knob, 'top') + 60;
  await drag(knob, { x: 0, y: 0 }, [{ x: dx / 2, y: dy / 2 }, { x: dx, y: dy }], { release: false });
  assert.equal(body.querySelector('.pu-handle__tag')!.getAttribute('data-at'), 'top-right', 'pointing down: away is up');
  await act(async () => pointer(knob, 'pointerup', dx, { y: dy }));
});

test('lights named without numbers: ⌥ ↓ still renumbers the bodies, though their names stay the same', async () => {
  undo.push(sizeAll('pu-frame__picture', 400, 225));
  function Probe() {
    const [value, setValue] = useState(START);
    return h(MessagesProvider, {
      messages: { picture: { light: () => 'Glow', shadow: () => 'Shade' } },
      children: h(Lights, { value, onInput() {}, onCommit: (c: Commit<LightsValue>) => setValue(c.value) }),
    });
  }
  const t = mountTree(h(Probe));
  const tags = () => ['a', 'b', 'c'].map((id) => t.q(`.pu-handle[data-light="${id}"] .pu-handle__tag`).textContent);
  assert.deepEqual(tags(), ['1', '2', '3']);
  const first = t.q('.pu-lights__name');
  await act(async () => key(first, 'keydown', 'ArrowDown', { altKey: true }));
  assert.equal(t.q('.pu-handle[data-light="a"]').getAttribute('aria-label')?.startsWith('Glow,'), true);
  assert.deepEqual(tags(), ['2', '1', '3']);
});

test('the chosen body’s number keeps its corner while the light wavers about a tie; a real turn moves it', async () => {
  undo.push(sizeAll('pu-frame__picture', 400, 225));
  let outside: ((v: LightsValue) => void) | null = null;
  function Probe() {
    const [value, setValue] = useState(START);
    outside = setValue;
    return h(Lights, { value, selected: ['a'], onInput() {}, onCommit: (c: Commit<LightsValue>) => setValue(c.value) });
  }
  const t = mountTree(h(Probe));
  const corner = () => t.q('.pu-handle[data-light="a"] .pu-handle__tag').getAttribute('data-at');
  const turned = (angle: number) => ({ ...START, lights: START.lights.map((l) => (l.id === 'a' ? { ...l, angle } : l)) });
  // Light 1 lies flat: its knob points right, and the two left corners face as far from it. A wobble of 0.6° either
  // way would hand the number from one to the other at every move.
  const seen: (string | null)[] = [];
  for (let i = 0; i < 40; i += 1) {
    await act(async () => outside!(turned(i % 2 ? 0.6 : -0.6)));
    seen.push(corner());
  }
  assert.equal(new Set(seen).size, 1, seen.join(' '));
  // Turned well down and right, the knob points there: the number goes to the upper left and stays when it wavers.
  await act(async () => outside!(turned(45)));
  assert.equal(corner(), 'top-left');
  await act(async () => outside!(turned(-60)));
  assert.equal(corner(), 'bottom-left', 'a turn of more than ten degrees past the tie moves it');
});

test('Esc on a held arrow on a body: the move is cancelled and the choice stays; a second Esc chooses none', async () => {
  const t = setup({ defaultSelected: ['a'], echo: true });
  const body = t.body('a');
  await act(async () => key(body, 'keydown', 'ArrowRight'));
  await act(async () => key(body, 'keydown', 'ArrowRight', { repeat: true }));
  await act(async () => key(body, 'keydown', 'Escape'));
  assert.deepEqual([t.log.commits.length, t.log.cancels.length], [0, 1]);
  assert.equal(byId(t.value(), 'a').x, 0.6);
  assert.ok(t.body('a').hasAttribute('data-chosen'), 'the first Esc is the move’s: the choice stays');
  await act(async () => key(body, 'keyup', 'ArrowRight'));
  assert.equal(t.log.commits.length, 0, 'the release after Esc does nothing');
  await act(async () => key(body, 'keydown', 'Escape'));
  assert.deepEqual(t.log.chosen.at(-1), [], 'the second chooses none');
});

test('an arrow held on one body, then a drag of another: the drag ends the keys, and Esc after it does what it does at rest', async () => {
  const t = setup({ defaultSelected: ['a'] });
  await act(async () => key(t.body('a'), 'keydown', 'ArrowRight'));
  await act(async () => key(t.body('a'), 'keydown', 'ArrowRight', { repeat: true }));
  await drag(t.body('b'), { x: 100, y: 50 }, [{ x: 110, y: 50 }, { x: 120, y: 50 }, { x: 130, y: 50 }]);
  assert.deepEqual(t.log.commits.map((c) => c.label), ['Move', 'Move'], 'the keys, then the drag (not cancelled by the keys’ commit as it lands)');
  assert.deepEqual(t.log.chosen.at(-1), ['b']);
  const esc = new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'Escape' });
  await act(async () => void t.body('a').dispatchEvent(esc));
  assert.deepEqual(t.log.chosen.at(-1), [], 'Esc chooses none, as at rest: a key run that has ended does not take it');
  assert.equal(t.log.cancels.length, 0);
});

test('Esc on an arrow held on a chosen light’s end: the keys are cancelled and the light stays chosen', async () => {
  const t = setup({ defaultSelected: ['a'] });
  const end = t.handle('Length')!;
  await act(async () => key(end, 'keydown', 'ArrowRight'));
  await act(async () => key(end, 'keydown', 'ArrowRight', { repeat: true }));
  await act(async () => key(end, 'keydown', 'Escape'));
  await act(async () => key(end, 'keyup', 'ArrowRight'));
  assert.deepEqual([t.log.commits.length, t.log.cancels.length], [0, 1]);
  assert.ok(t.body('a').hasAttribute('data-chosen'), 'the Esc was the keys’, not the picture’s');
});

test('after Esc cancels a held arrow on a body, the next arrow is a gesture of its own', async () => {
  const cancelled: string[] = [];
  const t = setup({ defaultSelected: ['a'], onCancel: (_from: LightsValue, gesture: string) => void cancelled.push(gesture) });
  const body = t.body('a');
  await act(async () => key(body, 'keydown', 'ArrowRight'));
  await act(async () => key(body, 'keydown', 'Escape'));
  // ← pressed while → is still down: a new run, not the cancelled one's.
  await act(async () => key(body, 'keydown', 'ArrowLeft'));
  await act(async () => key(body, 'keyup', 'ArrowLeft'));
  await act(async () => key(body, 'keyup', 'ArrowRight'));
  assert.equal(cancelled.length, 1);
  assert.equal(t.log.commits.length, 1);
  assert.notEqual(t.log.commits[0]!.gesture, cancelled[0], 'not the cancelled run’s gesture taken up again');
});

// ------------------------------------------------------------------------------- a pinch, limited from its start

/** Lights under a page that applies inputs, with a setter from outside (an undo, another person). */
function echoed(start: LightsValue) {
  undo.push(sizeAll('pu-frame__picture', 400, 225));
  let outside: ((v: LightsValue) => void) | null = null;
  let current = start;
  const commits: Commit<LightsValue>[] = [];
  function Page() {
    const [value, setValue] = useState(start);
    outside = setValue;
    current = value;
    return h(Lights, { value, onInput: (v: LightsValue) => setValue(v), onCommit: (c: Commit<LightsValue>) => (commits.push(c), setValue(c.value)), onCancel: (v: LightsValue) => setValue(v) });
  }
  const t = mountTree(h(Page));
  return { t, commits, value: () => current, outside: (v: LightsValue) => outside!(v), picture: t.q('.pu-frame__picture') };
}

test('a pinch’s zoom undone from outside in the middle of it: it goes on from the zoom given, not from what it asked before', async () => {
  const e = echoed(START);
  for (let i = 0; i < 2; i += 1)
    await act(async () => {
      wheel(e.picture, { ctrlKey: true, deltaY: -40, x: 100, y: 80 });
      await frame();
    });
  const asked = e.value().zoom;
  assert.ok(asked > 1);
  await act(async () => e.outside({ ...e.value(), zoom: 1 }));
  await act(async () => {
    wheel(e.picture, { ctrlKey: true, deltaY: -40, x: 100, y: 80 });
    await frame();
  });
  assert.ok(e.value().zoom < asked, `${e.value().zoom}: one step in from 1, not from ${asked}`);
  await wait(260);
});

test('a pinch is limited from where it began, also between its zoom and its pan of one frame: a stored shift goes as far out as it began', async () => {
  // Kept past its limit at zoom 1. Two fingers spread and carry it outward together: as it grows, the shift may go
  // further, as long as the frame's middle stands no further outside the arrangement than at the start.
  const e = echoed({ ...START, zoom: 1, x: 1.5 });
  const area = e.t.q('.pu-lights__frame-area');
  const finger = (id: number) => ({ y: 100, pointerType: 'touch', pointerId: id });
  await act(async () => {
    pointer(area, 'pointerdown', 150, finger(1));
    pointer(area, 'pointerdown', 250, finger(2));
  });
  for (let i = 1; i <= 10; i += 1)
    await act(async () => {
      pointer(area, 'pointermove', 150 + i * 2, finger(1));
      pointer(area, 'pointermove', 250 + i * 6, finger(2));
      await frame();
    });
  await act(async () => {
    pointer(area, 'pointerup', 170, finger(1));
    pointer(area, 'pointerup', 310, finger(2));
  });
  await wait(260);
  const c = e.commits.at(-1)!;
  assert.ok(c.value.zoom > 1.2, `${c.value.zoom}`);
  assert.ok(c.value.x > 1.5, `${c.value.x}: the pan in the same frame as the zoom is held by the start, not by the zoom's step`);
});

test('two fingers: out, a pan, and back in to the zoom they began at: the shift the zoom pulled in comes back, with the pan', async () => {
  const e = echoed({ ...START, zoom: 3, x: 1.5 });
  const area = e.t.q('.pu-lights__frame-area');
  const finger = (id: number) => ({ y: 100, pointerType: 'touch', pointerId: id });
  let a = 150;
  let b = 250;
  await act(async () => {
    pointer(area, 'pointerdown', a, finger(1));
    pointer(area, 'pointerdown', b, finger(2));
  });
  const to = async (na: number, nb: number) => {
    // A few pixels at a time, a finger after the other, as a hand's two fingers are read.
    while (a !== na || b !== nb) {
      a += Math.sign(na - a) * Math.min(4, Math.abs(na - a));
      b += Math.sign(nb - b) * Math.min(4, Math.abs(nb - b));
      await act(async () => {
        pointer(area, 'pointermove', a, finger(1));
        pointer(area, 'pointermove', b, finger(2));
        await frame();
      });
    }
  };
  await to(176, 224); // together: out
  const pulled = e.value().x;
  assert.ok(pulled < 1.5, `${pulled}: the limit pulled the shift in`);
  await to(160, 208); // both 16 px to the left: a pan
  await to(134, 234); // apart again to 100 px: back in
  await act(async () => {
    pointer(area, 'pointerup', a, finger(1));
    pointer(area, 'pointerup', b, finger(2));
  });
  await wait(260);
  const c = e.commits.at(-1)!;
  assert.ok(Math.abs(c.value.zoom - 3) < 0.05, `${c.value.zoom}`);
  assert.ok(c.value.x > 1.2, `${c.value.x}: the shift owed by the zoom is given back (less the pan), not left at ${pulled}`);
});
