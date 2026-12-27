// PanelGroup and its edges: docked panels in slots, separators for the keyboard, a drag of many inputs and one commit
// (Esc puts it back), folding under 120 px to a rail that still works, folding by the group's own room, a person's
// choices kept until the room crosses into another step, and remembered on this device.
import { dom, frame, implicitCapture, pointer } from './dom.test-helper.ts';
import { cleanup, fire, mount, typeKey, wait } from './render.test-helper.ts';
import { same } from './safe-assert.test-helper.ts';
import { fakeResize, measure } from './frame.test-helper.ts';
import { afterEach, beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, Profiler, useEffect, useState, type ReactNode } from 'react';
import { ContextMenuProvider, defineMenus } from './context-menu.ts';
import { PanelGroup, STORE_PREFIX, type PanelLayout } from './panel-group.ts';
import { Panel } from './panel.ts';

let undo: (() => void)[] = [];
beforeEach(() => {
  dom.document.documentElement.removeAttribute('dir');
});
afterEach(() => {
  cleanup();
  for (const fn of undo.reverse()) fn();
  undo = [];
  dom.localStorage.clear();
  dom.document.documentElement.removeAttribute('data-pu-gesture');
});

let pictureRenders = 0;
function Picture(): ReactNode {
  pictureRenders += 1;
  return h('div', { id: 'picture' }, 'picture');
}

type Calls = { layouts: { layout: PanelLayout; why: string }[]; commits: number };

function group(width = 1440, props: Record<string, unknown> = {}, more: { end?: Record<string, unknown> } = {}) {
  undo.push(measure('pu-group', width, 800));
  const calls: Calls = { layouts: [], commits: 0 };
  const tree = h(
    Profiler,
    { id: 'g', onRender: () => (calls.commits += 1) },
    h(PanelGroup, {
      label: 'Workspace',
      onLayout: (layout: PanelLayout, why: string) => calls.layouts.push({ layout, why }),
      ...props,
      children: [
        h(Panel, { key: 'l', id: 'layers', title: 'Layers', dock: { side: 'start', min: 200, max: 360, rest: 240 }, children: h('p', { id: 'rows' }, h('button', { type: 'button', id: 'row' }, 'Title')) }),
        h(PanelGroup.Fill, { key: 'f', label: 'Picture', children: h(Picture) }),
        h(Panel, { key: 'i', id: 'inspector', title: 'Inspector', dock: { side: 'end', min: 240, max: 400, rest: 264, ...(more.end ?? {}) }, children: h('button', { type: 'button', id: 'inner' }, 'x') }),
      ],
    }),
  );
  const m = mount(tree);
  return { m, calls };
}

const slot = (id: string) => dom.document.getElementById(id)!.closest<HTMLElement>('.pu-dock')!;
const edgeOf = (id: string) => slot(id).querySelector<HTMLElement>('.pu-dock__edge')!;
const sizeOf = (id: string) => slot(id).style.getPropertyValue('--pu-dock-size');
const folded = (id: string) => slot(id).hasAttribute('data-folded');

/** A mouse drag on an edge: press, `steps` moves of `by` px each a frame apart, release (or not). */
async function drag(edge: HTMLElement, steps: number, by: number, release = true, x0 = 100): Promise<number> {
  pointer(edge, 'pointerdown', x0);
  for (let i = 1; i <= steps; i += 1) {
    pointer(edge, 'pointermove', x0 + i * by);
    await act(async () => frame());
  }
  if (release) act(() => pointer(edge, 'pointerup', x0 + steps * by));
  return x0 + steps * by;
}

test('each docked panel stands in a slot with its side; one edge, a named separator joined to its panel; the fill a region', () => {
  group();
  assert.equal(slot('layers').getAttribute('data-side'), 'start');
  assert.equal(dom.document.getElementById('layers')?.getAttribute('data-side'), 'start');
  assert.equal(dom.document.getElementById('layers')?.getAttribute('data-folded'), 'false');
  const edge = edgeOf('layers');
  assert.equal(edge.getAttribute('role'), 'separator');
  assert.equal(edge.getAttribute('aria-orientation'), 'vertical');
  assert.equal(edge.getAttribute('aria-label'), 'Width of the layers');
  assert.equal(edge.getAttribute('aria-controls'), 'layers');
  assert.equal(edge.getAttribute('aria-valuenow'), '240');
  assert.equal(edge.getAttribute('aria-valuemin'), '200');
  assert.equal(edge.getAttribute('aria-valuemax'), '360');
  assert.equal(edge.getAttribute('aria-valuetext'), '240 pixels');
  assert.equal(edge.tabIndex, 0);
  assert.equal(edgeOf('inspector').getAttribute('aria-label'), 'Width of the inspector');
  const fill = dom.document.querySelector('.pu-group__fill')!;
  assert.equal(fill.getAttribute('role'), 'region');
  assert.equal(fill.getAttribute('aria-label'), 'Picture');
  assert.equal(dom.document.querySelector('.pu-group')?.getAttribute('aria-label'), 'Workspace');
  // Its fold button stands at the head's outer edge: first at the start side, last at the end side.
  assert.ok(dom.document.querySelector('#layers .pu-panel__head > .pu-panel__fold:first-child'));
  assert.ok(dom.document.querySelector('#inspector .pu-panel__head > .pu-panel__fold:last-child'));
});

test('a panel whose least is its most has no edge', () => {
  group(1440, {}, { end: { min: 300, max: 300, rest: 300 } });
  assert.ok(slot('inspector').querySelector('.pu-dock__edge') === null);
  assert.ok(edgeOf('layers'));
});

test('by room: rest, least, the start a rail, both rails, worked out from the panels at the group’s own width', () => {
  const at = (width: number) => {
    cleanup();
    for (const fn of undo.reverse()) fn();
    undo = [];
    group(width);
    return [sizeOf('layers'), folded('layers'), sizeOf('inspector'), folded('inspector')];
  };
  assert.deepEqual(at(1080), ['240px', false, '264px', false]);
  assert.deepEqual(at(1079), ['200px', false, '240px', false]);
  assert.deepEqual(at(1016), ['200px', false, '240px', false]);
  assert.deepEqual(at(1015), ['var(--pu-rail)', true, '264px', false]);
  assert.deepEqual(at(880), ['var(--pu-rail)', true, '264px', false]);
  assert.deepEqual(at(879), ['var(--pu-rail)', true, 'var(--pu-rail)', true]);
});

test('a person’s fold holds while the room stays on its step; when it crosses, the room decides again and says so', () => {
  const resize = fakeResize();
  undo.push(resize.undo);
  const { calls } = group(1440);
  act(() => (dom.document.querySelector('#layers .pu-panel__fold button') as HTMLButtonElement).click());
  assert.ok(folded('layers'));
  assert.equal(calls.layouts.at(-1)?.why, 'person');
  undo.push(measure('pu-group', 1100, 800));
  resize.fire();
  assert.ok(folded('layers'), 'still on the first step: the person’s fold holds');
  undo.push(measure('pu-group', 1050, 800));
  resize.fire();
  assert.equal(folded('layers'), false, 'another step: the room decides');
  assert.equal(sizeOf('layers'), '200px');
  assert.equal(calls.layouts.at(-1)?.why, 'room');
});

test('the first measure only finds where the group stands: a default layout holds, and nothing is told', () => {
  const { calls } = group(1050, { defaultLayout: { layers: { size: 300, folded: false } } });
  assert.equal(sizeOf('layers'), '300px');
  assert.equal(sizeOf('inspector'), '240px', 'the room’s step for the rest');
  assert.equal(calls.layouts.length, 0);
});

test('a resize inside a step renders nothing', () => {
  const resize = fakeResize();
  undo.push(resize.undo);
  const { calls } = group(1440);
  const before = calls.commits;
  undo.push(measure('pu-group', 1439, 800));
  resize.fire();
  undo.push(measure('pu-group', 1300, 800));
  resize.fire();
  assert.equal(calls.commits, before);
});

test('a drag of 30 moves: the size follows outside React, the group commits at most twice, one onLayout, the picture never renders', async () => {
  undo.push(measure('pu-dock__edge', 6, 500));
  const { calls } = group();
  const before = calls.commits;
  pictureRenders = 0;
  const edge = edgeOf('layers');
  pointer(edge, 'pointerdown', 100);
  for (let i = 1; i <= 30; i += 1) {
    pointer(edge, 'pointermove', 100 + (i * 40) / 30);
    await act(async () => frame());
    if (i === 15) {
      assert.equal(sizeOf('layers'), '260px', 'written on the slot as it moves');
      assert.equal(edge.querySelector('.pu-dock__tag')?.textContent, '260', 'the tag says the size');
      assert.ok(dom.document.querySelector('.pu-group')?.hasAttribute('data-dragging'));
      assert.equal(dom.document.documentElement.getAttribute('data-pu-gesture'), 'edge-col');
      assert.equal(calls.layouts.length, 0, 'nothing told while it moves');
    }
  }
  act(() => pointer(edge, 'pointerup', 140));
  assert.equal(sizeOf('layers'), '280px');
  assert.equal(calls.layouts.length, 1);
  assert.equal(calls.layouts[0]?.why, 'person');
  assert.equal(calls.layouts[0]?.layout.layers?.size, 280);
  assert.ok(calls.commits - before <= 2, `${calls.commits - before} commits`);
  assert.equal(pictureRenders, 0);
  assert.ok(!dom.document.documentElement.hasAttribute('data-pu-gesture'));
  assert.ok(!dom.document.querySelector('.pu-group')?.hasAttribute('data-dragging'));
});

test('an edge that is dragged writes the size open as well, and none under 120 px: what it holds stays as it was seen last, and is as wide as before however the drag ends', async () => {
  undo.push(measure('pu-dock__edge', 6, 500));
  group();
  const open = (): string => slot('layers').style.getPropertyValue('--pu-dock-open');
  const edge = edgeOf('layers');
  const to = async (x: number): Promise<void> => {
    pointer(edge, 'pointermove', x);
    await act(async () => frame());
  };
  pointer(edge, 'pointerdown', 100);
  await to(120);
  assert.equal(open(), '260px');
  await to(-10);
  assert.deepEqual([sizeOf('layers'), open()], ['200px', '200px'], 'its least');
  await to(-40);
  assert.deepEqual([slot('layers').hasAttribute('data-folding'), sizeOf('layers'), open()], [true, 'var(--pu-rail)', '200px']);
  await to(-10);
  assert.deepEqual([sizeOf('layers'), open()], ['200px', '200px'], 'nothing in it changes its width as it comes back');
  await to(-40);
  act(() => void dom.document.body.dispatchEvent(new dom.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })));
  assert.deepEqual([sizeOf('layers'), open()], ['240px', '240px']);
  act(() => pointer(edge, 'pointerup', -40));
  // Let go there it folds, and opens at the size it had before.
  await drag(edge, 4, -31);
  assert.deepEqual([folded('layers'), open()], [true, '240px']);
  act(() => slot('layers').querySelector<HTMLElement>('.pu-dock__rail .pu-dock__toggle')!.click());
  assert.deepEqual([sizeOf('layers'), open()], ['240px', '240px']);
});

test('Esc in the middle of a drag puts the size back and tells nothing', async () => {
  undo.push(measure('pu-dock__edge', 6, 500));
  const { calls } = group();
  await drag(edgeOf('layers'), 5, 8, false);
  assert.equal(sizeOf('layers'), '280px');
  act(() => {
    dom.document.body.dispatchEvent(new dom.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
  });
  assert.equal(sizeOf('layers'), '240px');
  act(() => pointer(edgeOf('layers'), 'pointerup', 140));
  assert.equal(calls.layouts.length, 0);
});

test('released under 120 px the panel folds (the tag said Fold); between 120 and its least it keeps its least; past its most, its most', async () => {
  undo.push(measure('pu-dock__edge', 6, 500));
  const { calls } = group();
  await drag(edgeOf('layers'), 4, -31, false);
  assert.equal(edgeOf('layers').querySelector('.pu-dock__tag')?.textContent, 'Fold');
  assert.ok(slot('layers').hasAttribute('data-folding'), 'the rail shows while it would fold');
  act(() => pointer(edgeOf('layers'), 'pointerup', -24));
  assert.ok(folded('layers'));
  assert.equal(calls.layouts.at(-1)?.layout.layers?.folded, true);
  cleanup();
  undo.push(measure('pu-dock__edge', 6, 500));
  group();
  await drag(edgeOf('layers'), 4, -20);
  assert.equal(sizeOf('layers'), '200px');
  await drag(edgeOf('layers'), 4, 100);
  assert.equal(sizeOf('layers'), '360px');
});

test('a folded panel’s edge starts from its rail, so the panel follows the pointer out of it', async () => {
  undo.push(measure('pu-dock__edge', 6, 500));
  undo.push(measure('pu-dock', 40, 600));
  group();
  act(() => (dom.document.querySelector('#layers .pu-panel__fold button') as HTMLButtonElement).click());
  assert.ok(folded('layers'));
  // 40 px of rail and 100 px out: 140, held to the least, 200 (from anywhere else it would say more).
  await drag(edgeOf('layers'), 4, 25, false);
  assert.equal(edgeOf('layers').querySelector('.pu-dock__tag')?.textContent, '200');
  act(() => pointer(edgeOf('layers'), 'pointerup', 200));
  assert.equal(folded('layers'), false);
});

test('a touch drag goes on when the child under the finger loses its implicit capture', async () => {
  undo.push(measure('pu-dock__edge', 6, 500));
  const { calls } = group();
  const edge = edgeOf('layers');
  implicitCapture(edge, edge.querySelector('.pu-dock__tag')!);
  pointer(edge, 'pointerdown', 100, { pointerType: 'touch', y: 200 });
  for (let i = 1; i <= 6; i += 1) {
    pointer(edge, 'pointermove', 100 + i * 5, { pointerType: 'touch', y: 200 });
    await act(async () => {
      await Promise.resolve();
      await frame();
    });
  }
  act(() => pointer(edge, 'pointerup', 130, { pointerType: 'touch', y: 200 }));
  assert.equal(calls.layouts.length, 1, 'one commit, not a cancel after one input');
  assert.equal(sizeOf('layers'), '270px');
});

test('a double-click on the edge goes back to rest, and opens a folded panel at rest', () => {
  const { calls } = group();
  const edge = edgeOf('layers');
  act(() => {
    edge.focus();
  });
  typeKey(edge, 'End');
  assert.equal(sizeOf('layers'), '360px');
  fire(edge, new dom.MouseEvent('dblclick', { bubbles: true }));
  assert.equal(sizeOf('layers'), '240px');
  typeKey(edge, 'Enter');
  assert.ok(folded('layers'));
  fire(edgeOf('layers'), new dom.MouseEvent('dblclick', { bubbles: true }));
  assert.equal(folded('layers'), false);
  assert.equal(sizeOf('layers'), '240px');
  assert.ok(calls.layouts.every((c) => c.why === 'person'));
});

test('keys on the edge: → wider by 8, ⇧ by 40, ← narrower, Home and End; ↵ folds and opens with the keyboard kept on the edge', () => {
  group();
  const edge = edgeOf('layers');
  act(() => edge.focus());
  typeKey(edge, 'ArrowRight');
  assert.equal(edge.getAttribute('aria-valuenow'), '248');
  typeKey(edge, 'ArrowRight', { shiftKey: true });
  assert.equal(edge.getAttribute('aria-valuenow'), '288');
  typeKey(edge, 'ArrowLeft');
  assert.equal(edge.getAttribute('aria-valuetext'), '280 pixels');
  typeKey(edge, 'Home');
  assert.equal(edge.getAttribute('aria-valuenow'), '200');
  typeKey(edge, 'End');
  assert.equal(edge.getAttribute('aria-valuenow'), '360');
  typeKey(edge, 'Enter');
  assert.ok(folded('layers'));
  assert.equal(edge.getAttribute('aria-valuetext'), 'Layers folded');
  same(dom.document.activeElement, edge, 'the separator keeps the keyboard');
  typeKey(edge, 'Enter');
  assert.equal(folded('layers'), false);
  // The end panel grows toward the start.
  const end = edgeOf('inspector');
  act(() => end.focus());
  typeKey(end, 'ArrowLeft');
  assert.equal(end.getAttribute('aria-valuenow'), '272');
});

test('right to left: the start panel’s edge grows with ←', () => {
  dom.document.documentElement.setAttribute('dir', 'rtl');
  group();
  const edge = edgeOf('layers');
  act(() => edge.focus());
  typeKey(edge, 'ArrowLeft');
  assert.equal(edge.getAttribute('aria-valuenow'), '248');
  typeKey(edge, 'ArrowRight');
  typeKey(edge, 'ArrowRight');
  assert.equal(edge.getAttribute('aria-valuenow'), '232');
});

test('the fold button folds to a rail whose first button opens it again, focus going to the button on the same spot', () => {
  group();
  const fold = dom.document.querySelector<HTMLButtonElement>('#layers .pu-panel__fold button')!;
  assert.equal(fold.getAttribute('aria-label'), 'Fold the layers');
  act(() => fold.focus());
  act(() => fold.click());
  assert.ok(folded('layers'));
  assert.ok(slot('layers').querySelector('.pu-dock__body')?.hasAttribute('inert'), 'the folded body is inert');
  assert.deepEqual([sizeOf('layers'), slot('layers').style.getPropertyValue('--pu-dock-open')], ['var(--pu-rail)', '240px'], 'what it holds keeps the width it has open');
  const open = slot('layers').querySelector<HTMLButtonElement>('.pu-dock__rail .pu-dock__toggle')!;
  assert.equal(open.getAttribute('aria-label'), 'Open the layers', 'a rail always does something');
  same(dom.document.activeElement, open);
  act(() => open.click());
  assert.equal(folded('layers'), false);
  assert.ok(slot('layers').querySelector('.pu-dock__rail')?.hasAttribute('inert'), 'the rail is inert while open');
  same(dom.document.activeElement, dom.document.querySelector('#layers .pu-panel__fold button'));
  assert.equal(dom.document.querySelector('[data-pop-ui-announcer]')?.textContent, 'Layers open');
});

test('a fold by room moves no focus that was not inside the panel: none from the page’s body, none from elsewhere', () => {
  const resize = fakeResize();
  undo.push(resize.undo);
  group(1440);
  act(() => (dom.document.activeElement as HTMLElement | null)?.blur?.());
  same(dom.document.activeElement, dom.document.body);
  undo.push(measure('pu-group', 1000, 800));
  resize.fire();
  assert.ok(folded('layers'));
  same(dom.document.activeElement, dom.document.body, 'a page just laid out keeps its focus where it was');
  const outside = dom.document.createElement('button');
  dom.document.body.append(outside);
  act(() => outside.focus());
  undo.push(measure('pu-group', 870, 800));
  resize.fire();
  assert.ok(folded('inspector'));
  same(dom.document.activeElement, outside);
  outside.remove();
});

test('folds move only once the group is drawn where its room put it: data-moving comes a frame after the first paint', async () => {
  group(1000);
  const el = dom.document.querySelector('.pu-group')!;
  assert.equal(el.hasAttribute('data-moving'), false);
  await act(async () => {
    await frame();
    await frame();
  });
  assert.ok(el.hasAttribute('data-moving'));
});

test('kept on this device after the first paint; on another step the kept choice is not applied; storage that throws changes nothing', async () => {
  group(1440, { storageKey: 'work' });
  const edge = edgeOf('layers');
  act(() => edge.focus());
  typeKey(edge, 'End');
  assert.match(dom.localStorage.getItem(`${STORE_PREFIX}work`) ?? '', /"layers":\{"size":360/);
  cleanup();
  const { calls } = group(1440, { storageKey: 'work' });
  await wait(0);
  assert.equal(sizeOf('layers'), '360px');
  assert.equal(calls.layouts.at(-1)?.why, 'restore');
  cleanup();
  group(1050, { storageKey: 'work' });
  await wait(0);
  assert.equal(sizeOf('layers'), '200px', 'a choice made on another step is not applied');
  cleanup();
  // Storage that refuses: reading and writing throw (a private window, a full disk).
  const store = dom.localStorage as unknown as Record<string, unknown>;
  const kept = { setItem: store.setItem, getItem: store.getItem };
  const refuse = (): never => {
    throw new Error('refused');
  };
  Object.defineProperty(dom, 'localStorage', { configurable: true, value: { setItem: refuse, getItem: refuse, removeItem: refuse, clear: () => {} } });
  try {
    group(1440, { storageKey: 'work' });
    await wait(0);
    assert.equal(sizeOf('layers'), '240px', 'nothing read');
    typeKey(edgeOf('layers'), 'ArrowRight');
    assert.equal(sizeOf('layers'), '248px', 'the change lasts this visit');
  } finally {
    Object.defineProperty(dom, 'localStorage', { configurable: true, value: store });
    void kept;
  }
});

test('controlled by layout: what it is given is drawn; a panel’s own dock.size and dock.folded win for that panel', () => {
  group(1440, { layout: { layers: { size: 300, folded: false }, inspector: { size: 250, folded: true } } });
  assert.equal(sizeOf('layers'), '300px');
  assert.ok(folded('inspector'));
  typeKey(edgeOf('layers'), 'ArrowRight');
  assert.equal(sizeOf('layers'), '300px', 'controlled: the consumer sets it');
  cleanup();
  group(1440, {}, { end: { size: 333 } });
  assert.equal(sizeOf('inspector'), '333px');
});

/** Counts the listeners the parts add to the window and the document (React DOM's own selectionchange and the small
 *  DOM's media queries, which listen on the window, are not theirs). */
function watchOurs(): { live(): number; stop(): void } {
  let live = 0;
  const theirs = /^(selectionchange|resize)$/;
  const kept = ([dom, dom.document] as unknown as EventTarget[]).map((t) => ({ t, add: t.addEventListener, remove: t.removeEventListener }));
  for (const { t, add, remove } of kept) {
    t.addEventListener = function (this: EventTarget, ...a: Parameters<EventTarget['addEventListener']>) {
      if (!theirs.test(a[0])) live += 1;
      return add.apply(this, a);
    } as EventTarget['addEventListener'];
    t.removeEventListener = function (this: EventTarget, ...a: Parameters<EventTarget['removeEventListener']>) {
      if (!theirs.test(a[0])) live -= 1;
      return remove.apply(this, a);
    } as EventTarget['removeEventListener'];
  }
  return { live: () => live, stop: () => kept.forEach(({ t, add, remove }) => Object.assign(t, { addEventListener: add, removeEventListener: remove })) };
}

test('no listener on the window or the document at rest; unmounted in the middle of a drag, nothing is left', async () => {
  undo.push(measure('pu-dock__edge', 6, 500));
  const watch = watchOurs();
  try {
    const { m } = group();
    await wait(0);
    assert.equal(watch.live(), 0, 'at rest');
    await drag(edgeOf('layers'), 3, 10, false);
    assert.ok(watch.live() > 0);
    m.unmount();
    assert.equal(watch.live(), 0, 'after unmount');
    assert.ok(!dom.document.documentElement.hasAttribute('data-pu-gesture'));
  } finally {
    watch.stop();
  }
});

// ------------------------------------------------------------------------------------------- the review's round

function Wrapped(props: { id: string }): ReactNode {
  // A consumer's own component that draws the Panel: the group cannot read its dock from the element it is given.
  return h('div', { className: 'consumer' }, h(Panel, { id: props.id, title: 'Layers', dock: { side: 'start', min: 200, max: 360, rest: 240 }, children: h('p', null, 'rows') }));
}

test('a Panel drawn by a consumer’s component registers with its region: docked, with its edge and rail, its room counted', () => {
  undo.push(measure('pu-group', 1440, 800));
  const calls: string[] = [];
  mount(h(PanelGroup, { onLayout: (_l: PanelLayout, why: string) => calls.push(why), children: [h(Wrapped, { key: 'w', id: 'layers' }), h(PanelGroup.Fill, { key: 'f', children: h(Picture) })] }));
  assert.equal(sizeOf('layers'), '240px');
  assert.ok(edgeOf('layers'), 'its edge');
  assert.ok(slot('layers').querySelector('.pu-dock__rail .pu-dock__toggle'), 'its rail');
  assert.ok(dom.document.querySelector('#layers .pu-panel__fold'), 'its fold button');
  assert.equal(dom.document.getElementById('layers')?.getAttribute('data-side'), 'start');
  cleanup();
  for (const fn of undo.reverse()) fn();
  undo = [];
  undo.push(measure('pu-group', 700, 800));
  mount(h(PanelGroup, { children: [h(Wrapped, { key: 'w', id: 'layers' }), h(PanelGroup.Fill, { key: 'f', children: h(Picture) })] }));
  assert.ok(folded('layers'), 'the room folds a wrapped panel too');
});

test('PanelGroup.Dock carries the dock itself: a server draws the region docked, as the browser will', async () => {
  const { renderToString } = await import('react-dom/server');
  const tree = h(PanelGroup, {
    children: [
      h(PanelGroup.Dock, { key: 'd', id: 'layers', title: 'Layers', dock: { side: 'start', min: 200, max: 360, rest: 240 }, children: h(Wrapped, { id: 'layers' }) }),
      h(PanelGroup.Fill, { key: 'f', children: h('div', null, 'picture') }),
    ],
  });
  const html = renderToString(tree);
  assert.match(html, /class="pu-dock"[^>]*style="--pu-dock-size:240px;--pu-dock-open:240px"/);
  assert.match(html, /role="separator"[^>]*aria-label="Width of the layers"/);
  assert.ok(!/data-loose/.test(html));
});

test('a child that is neither a docked panel, a PanelGroup.Dock nor the fill is drawn as it is, and said in development', async () => {
  const warn = console.warn;
  const said: string[] = [];
  console.warn = (...args: unknown[]) => void said.push(String(args[0]));
  try {
    mount(h(PanelGroup, { children: [h('aside', { key: 'a', id: 'loose' }, 'side'), h(PanelGroup.Fill, { key: 'f', children: h(Picture) })] }));
    await wait(10);
    assert.ok(dom.document.getElementById('loose')?.closest('.pu-dock')?.hasAttribute('data-loose'));
    assert.ok(said.some((w) => /neither a Panel with a dock/.test(w)));
  } finally {
    console.warn = warn;
  }
});

test('a gap of 0 is a gap of 0: the room counts it so', () => {
  const style = dom.getComputedStyle;
  Object.defineProperty(dom, 'getComputedStyle', {
    configurable: true,
    value: (el: Element) => {
      const real = style(el);
      return el.classList.contains('pu-group') ? new Proxy(real, { get: (t, k) => (k === 'columnGap' ? '0px' : Reflect.get(t, k)) }) : real;
    },
  });
  try {
    // 240 + 264 + 560 with no gaps: at rest exactly (with 8 px gaps it would be the least).
    group(1064);
    assert.equal(sizeOf('layers'), '240px');
  } finally {
    Object.defineProperty(dom, 'getComputedStyle', { configurable: true, value: style });
  }
});

test('an edge has one axis: a drag that sets off more down than across still resizes', async () => {
  undo.push(measure('pu-dock__edge', 6, 500));
  const { calls } = group();
  const edge = edgeOf('layers');
  pointer(edge, 'pointerdown', 100, { y: 100 });
  pointer(edge, 'pointermove', 101, { y: 120 });
  await act(async () => frame());
  pointer(edge, 'pointermove', 140, { y: 130 });
  await act(async () => frame());
  act(() => pointer(edge, 'pointerup', 140, { y: 130 }));
  assert.equal(sizeOf('layers'), '280px');
  assert.equal(calls.layouts.length, 1);
});

test('kept choices wait for a measured step: a box not laid out yet restores nothing; measured on their step, they come back', async () => {
  dom.localStorage.setItem(`${STORE_PREFIX}late`, JSON.stringify({ step: 0, layout: { layers: { size: 300, folded: false } } }));
  const resize = fakeResize();
  undo.push(resize.undo);
  undo.push(measure('pu-group', 0, 0));
  mount(h(PanelGroup, { storageKey: 'late', children: [h(Panel, { key: 'l', id: 'layers', title: 'Layers', dock: { side: 'start', min: 200, max: 360, rest: 240 }, children: 'x' }), h(PanelGroup.Fill, { key: 'f', children: 'p' })] }));
  await wait(0);
  assert.equal(sizeOf('layers'), '240px', 'nothing restored before a measure');
  undo.push(measure('pu-group', 1440, 800));
  resize.fire();
  assert.equal(sizeOf('layers'), '300px', 'restored once measured on its step');
});

test('under the touch scope a docked Panel stays a panel (the group is a desk’s), never a sheet', () => {
  undo.push(measure('pu-group', 1440, 800));
  mount(h('div', { 'data-density': 'touch' }, h(PanelGroup, { children: [h(Panel, { key: 'l', id: 'layers', title: 'Layers', dock: { side: 'start', min: 200, max: 360, rest: 240 }, children: 'x' }), h(PanelGroup.Fill, { key: 'f', children: 'p' })] })));
  assert.ok(dom.document.querySelector('section.pu-panel#layers'));
  assert.ok(dom.document.querySelector('.pu-sheet') === null);
});

test('without a menu provider a right click on an edge or a rail opens nothing, and never the browser’s', () => {
  group();
  const event = new dom.MouseEvent('contextmenu', { bubbles: true, cancelable: true });
  act(() => {
    edgeOf('layers').dispatchEvent(event);
  });
  assert.ok(event.defaultPrevented);
  assert.ok(dom.document.querySelector('[role="menu"]') === null);
});

test('inside a menu provider a finger held on an edge has its menu, and resizes nothing as it goes on or lifts', async () => {
  undo.push(measure('pu-dock__edge', 6, 500));
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const layouts: PanelLayout[] = [];
    const registry = defineMenus({ commands: { fit: { label: 'Fit', run() {} } }, menus: { window: ['fit'] }, window: 'window' });
    undo.push(measure('pu-group', 1440, 800));
    mount(
      h(ContextMenuProvider, {
        registry,
        children: h(PanelGroup, {
          label: 'Workspace',
          onLayout: (layout: PanelLayout) => void layouts.push(layout),
          children: [h(Panel, { key: 'l', id: 'layers', title: 'Layers', dock: { side: 'start', min: 200, max: 360, rest: 240 }, children: null }), h(PanelGroup.Fill, { key: 'f', label: 'Picture', children: null })],
        }),
      }),
    );
    const edge = edgeOf('layers');
    const finger = { pointerType: 'touch', pointerId: 5 };
    await act(async () => pointer(edge, 'pointerdown', 240, finger));
    await act(async () => mock.timers.tick(460));
    assert.deepEqual(Array.from(dom.document.querySelectorAll('[role="menuitem"]')).map((el) => el.textContent?.trim()), ['Fold the layers', 'Back to 240 px'], 'its menu');
    for (const x of [260, 300, 320]) {
      await act(async () => pointer(edge, 'pointermove', x, finger));
      await act(async () => frame());
    }
    assert.equal(dom.document.querySelectorAll('[data-dragging], [data-pu-gesture]').length, 0);
    await act(async () => pointer(edge, 'pointerup', 320, finger));
    assert.deepEqual([sizeOf('layers'), layouts], ['240px', []]);
  } finally {
    mock.timers.reset();
  }
});

test('a wrapped panel’s kept size comes back after a reload: the restore waits for it to register', async () => {
  undo.push(measure('pu-group', 1440, 800));
  dom.localStorage.setItem(`${STORE_PREFIX}wrapped`, JSON.stringify({ step: 0, layout: { layers: { size: 320, folded: false } } }));
  mount(h(PanelGroup, { storageKey: 'wrapped', children: [h(Wrapped, { key: 'w', id: 'layers' }), h(PanelGroup.Fill, { key: 'f', children: h(Picture) })] }));
  await wait(10);
  assert.equal(sizeOf('layers'), '320px');
});

// ------------------------------------------------------------------------------------------- panels that join late

/** A consumer's component that draws its Panel only once its data has come: `land(id)` brings it, however late. */
const arrivals = new Map<string, () => void>();
function land(id: string): void {
  act(() => arrivals.get(id)?.());
}
function Late(props: { id: string; side?: 'start' | 'end' }): ReactNode {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    arrivals.set(props.id, () => setReady(true));
    return () => void arrivals.delete(props.id);
  }, [props.id]);
  if (!ready) return null;
  const dock = props.side === 'end' ? { side: 'end' as const, min: 240, max: 400, rest: 264 } : { side: 'start' as const, min: 200, max: 360, rest: 240 };
  return h(Panel, { id: props.id, title: props.id, dock, children: h('p', null, 'rows') });
}
/** One that comes a task after it mounts (its data in a resolved promise, a timer of 0). */
function AfterATask(props: { id: string }): ReactNode {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setReady(true), 0);
    return () => clearTimeout(timer);
  }, []);
  return ready ? h(Panel, { id: props.id, title: props.id, dock: { side: 'start', min: 200, max: 360, rest: 240 }, children: 'rows' }) : null;
}

function keep(key: string, step: number, layout: PanelLayout): void {
  dom.localStorage.setItem(`${STORE_PREFIX}${key}`, JSON.stringify({ step, layout }));
}

function lateGroup(key: string, regions: ReactNode[], width = 1440) {
  undo.push(measure('pu-group', width, 800));
  const whys: string[] = [];
  const m = mount(h(PanelGroup, { storageKey: key, onLayout: (_l: PanelLayout, why: string) => whys.push(why), children: [...regions, h(PanelGroup.Fill, { key: 'f', children: h(Picture) })] }));
  return { m, whys };
}

test('a wrapped panel a task late: its kept width comes back as it registers', async () => {
  keep('task', 0, { layers: { size: 300, folded: false } });
  lateGroup('task', [h(AfterATask, { key: 'w', id: 'layers' })]);
  await wait(10);
  assert.equal(sizeOf('layers'), '300px');
});

test('wrapped panels that come long after the group (their data loaded): each one’s kept width and fold are applied as it registers', async () => {
  keep('long', 0, { layers: { size: 300, folded: false }, notes: { size: 280, folded: true } });
  const { whys } = lateGroup('long', [h(Late, { key: 'a', id: 'layers' }), h(Late, { key: 'b', id: 'notes', side: 'end' })]);
  await wait(40);
  assert.ok(dom.document.getElementById('layers') === null, 'not yet');
  assert.deepEqual(whys, [], 'nothing restored for panels not there');
  land('layers');
  assert.equal(sizeOf('layers'), '300px');
  assert.deepEqual(whys, ['restore']);
  await wait(40);
  land('notes');
  assert.ok(folded('notes'), 'its kept fold');
  assert.equal(sizeOf('layers'), '300px', 'the first keeps its own');
  assert.deepEqual(whys, ['restore', 'restore']);
});

test('a panel that arrives is drawn at its size at once: its slot is marked for two frames, so the fold’s transition does not grow it', async () => {
  keep('arrive', 0, { layers: { size: 300, folded: false } });
  lateGroup('arrive', [h(Late, { key: 'a', id: 'layers' })]);
  await act(async () => {
    await frame();
    await frame();
  });
  land('layers');
  assert.ok(slot('layers').hasAttribute('data-arriving'));
  assert.equal(sizeOf('layers'), '300px');
  await act(async () => {
    await frame();
    await frame();
    await frame();
  });
  assert.ok(!slot('layers').hasAttribute('data-arriving'), 'then folds move again');
});

test('a panel put into a group that stands already begins as it is there: folded from the start, it is not seen folding', async () => {
  undo.push(measure('pu-group', 1440, 800));
  keep('joins', 0, { kept: { size: 280, folded: true } });
  let join: () => void = () => undefined;
  const panel = (id: string, more: object = {}): ReactNode => h(Panel, { key: id, id, title: id, dock: { side: 'end', min: 200, max: 360, rest: 240, ...more }, children: 'rows' });
  function Shell(): ReactNode {
    const [all, setAll] = useState(false);
    join = () => setAll(true);
    return h(PanelGroup, { storageKey: 'joins', children: [panel('layers'), h(PanelGroup.Fill, { key: 'f', children: h(Picture) }), ...(all ? [panel('given', { folded: true }), panel('kept')] : [])] });
  }
  mount(h(Shell));
  await act(async () => {
    for (let i = 0; i < 4; i += 1) await frame();
  });
  const marked = (id: string): boolean => slot(id).hasAttribute('data-arriving');
  assert.deepEqual([dom.document.querySelector('.pu-group')!.hasAttribute('data-moving'), marked('layers')], [true, false]);
  act(() => join());
  // The transition of a fold is off by that mark (shell.css), whatever the first of its drawings had it at.
  assert.deepEqual(['layers', 'given', 'kept'].map((id) => [folded(id), marked(id)]), [[false, false], [true, true], [true, true]]);
  await act(async () => {
    for (let i = 0; i < 3; i += 1) await frame();
  });
  assert.deepEqual(['given', 'kept'].map(marked), [false, false]);
});

test('two wrapped panels registering in either order each get their own kept shape', async () => {
  for (const order of [['layers', 'notes'], ['notes', 'layers']]) {
    keep('two', 0, { layers: { size: 320, folded: false }, notes: { size: 300, folded: false } });
    lateGroup('two', [h(Late, { key: 'a', id: 'layers' }), h(Late, { key: 'b', id: 'notes', side: 'end' })]);
    for (const id of order) {
      await wait(5);
      land(id);
    }
    assert.equal(sizeOf('layers'), '320px', order.join(' then '));
    assert.equal(sizeOf('notes'), '300px', order.join(' then '));
    cleanup();
    for (const fn of undo.reverse()) fn();
    undo = [];
  }
});

test('a panel that joins later brings back its own kept shape only: a person’s change to another since stands', async () => {
  keep('own', 0, { layers: { size: 300, folded: false }, notes: { size: 300, folded: false } });
  lateGroup('own', [h(Late, { key: 'a', id: 'layers' }), h(Late, { key: 'b', id: 'notes', side: 'end' })]);
  await wait(5);
  land('layers');
  assert.equal(sizeOf('layers'), '300px');
  typeKey(edgeOf('layers'), 'End');
  assert.equal(sizeOf('layers'), '360px');
  land('notes');
  assert.equal(sizeOf('notes'), '300px');
  assert.equal(sizeOf('layers'), '360px', 'the person’s width stands');
});

test('a change on one step does not carry what was kept on another to a panel that joins later', async () => {
  keep('steps', 2, { notes: { size: 280, folded: false } });
  lateGroup('steps', [h(Late, { key: 'a', id: 'layers' }), h(Late, { key: 'b', id: 'notes', side: 'end' })]);
  await wait(5);
  land('layers');
  typeKey(edgeOf('layers'), 'End');
  land('notes');
  assert.equal(sizeOf('notes'), '264px', 'its rest: what was kept for it was kept on another step');
});

test('another storage name: the kept choices under it are read', async () => {
  keep('first', 0, { layers: { size: 300, folded: false } });
  keep('second', 0, { layers: { size: 340, folded: false } });
  undo.push(measure('pu-group', 1440, 800));
  const tree = (key: string) => h(PanelGroup, { storageKey: key, children: [h(Wrapped, { key: 'w', id: 'layers' }), h(PanelGroup.Fill, { key: 'f', children: h(Picture) })] });
  const m = mount(tree('first'));
  await wait(5);
  assert.equal(sizeOf('layers'), '300px');
  m.render(tree('second'));
  await wait(5);
  assert.equal(sizeOf('layers'), '340px');
});

test('a kept choice made on another step is not applied to a panel that registers late', async () => {
  keep('other', 2, { layers: { size: 300, folded: false } });
  const { whys } = lateGroup('other', [h(Late, { key: 'a', id: 'layers' })]);
  await wait(10);
  land('layers');
  assert.equal(sizeOf('layers'), '240px');
  assert.deepEqual(whys, []);
});

test('a panel that never registers costs nothing: the others come back at once, and the group leaves no timer behind', async () => {
  const live = new Set<unknown>();
  const set = dom.setTimeout;
  const clear = dom.clearTimeout;
  Object.assign(dom, {
    setTimeout: (fn: () => void, ms?: number) => {
      const id: unknown = set(() => {
        live.delete(id);
        fn();
      }, ms);
      live.add(id);
      return id;
    },
    clearTimeout: (id: unknown) => {
      live.delete(id);
      clear(id as number);
    },
  });
  try {
    keep('never', 0, { layers: { size: 300, folded: false }, inspector: { size: 300, folded: false } });
    const { m, whys } = lateGroup('never', [h(Late, { key: 'a', id: 'layers' }), h(Panel, { key: 'i', id: 'inspector', title: 'Inspector', dock: { side: 'end', min: 240, max: 400, rest: 264 }, children: 'x' })]);
    await wait(20);
    assert.equal(sizeOf('inspector'), '300px', 'restored at once, without the one still to come');
    assert.deepEqual(whys, ['restore']);
    assert.equal(live.size, 0, 'no timer waiting');
    m.unmount();
    await wait(20);
    assert.equal(live.size, 0);
    assert.deepEqual(whys, ['restore'], 'nothing after');
  } finally {
    Object.assign(dom, { setTimeout: set, clearTimeout: clear });
  }
});

test('unmounted and mounted again with another kept width: the late panel takes the new one', async () => {
  keep('again', 0, { layers: { size: 300, folded: false } });
  const { m } = lateGroup('again', [h(Late, { key: 'a', id: 'layers' })]);
  await wait(5);
  land('layers');
  assert.equal(sizeOf('layers'), '300px');
  m.unmount();
  keep('again', 0, { layers: { size: 320, folded: false } });
  lateGroup('again', [h(Late, { key: 'a', id: 'layers' })]);
  await wait(5);
  land('layers');
  assert.equal(sizeOf('layers'), '320px');
});

test('in development, a panel known only once it registers says to wrap it in PanelGroupDock for a server; one in a PanelGroupDock says nothing', async () => {
  const warn = console.warn;
  const said: string[] = [];
  console.warn = (...args: unknown[]) => void said.push(String(args[0]));
  try {
    undo.push(measure('pu-group', 1440, 800));
    mount(h(PanelGroup, { children: [h(Wrapped, { key: 'w', id: 'hinted' }), h(PanelGroup.Fill, { key: 'f', children: h(Picture) })] }));
    await wait(5);
    assert.equal(said.filter((w) => w.includes('"hinted"') && w.includes('PanelGroupDock')).length, 1);
    cleanup();
    mount(h(PanelGroup, { children: [h(PanelGroup.Dock, { key: 'd', id: 'carried', title: 'Layers', dock: { side: 'start', min: 200, max: 360, rest: 240 }, children: h(Wrapped, { id: 'carried' }) }), h(PanelGroup.Fill, { key: 'f', children: h(Picture) })] }));
    await wait(5);
    assert.ok(!said.some((w) => w.includes('"carried"')));
  } finally {
    console.warn = warn;
  }
});

test('a panel that arrives while an edge is held takes its kept shape at the release, and the release writes nothing over it', async () => {
  undo.push(measure('pu-dock__edge', 6, 500));
  keep('held', 0, { layers: { size: 240, folded: false }, notes: { size: 300, folded: false } });
  lateGroup('held', [h(Panel, { key: 'l', id: 'layers', title: 'Layers', dock: { side: 'start', min: 200, max: 360, rest: 240 }, children: 'x' }), h(Late, { key: 'b', id: 'notes', side: 'end' })]);
  await wait(5);
  await drag(edgeOf('layers'), 3, 10, false);
  land('notes');
  assert.equal(sizeOf('notes'), '264px', 'while the edge is held, nothing but the drag');
  act(() => pointer(edgeOf('layers'), 'pointerup', 130));
  assert.equal(sizeOf('notes'), '300px', 'its kept width at the release');
  assert.equal(sizeOf('layers'), '270px');
  assert.match(dom.localStorage.getItem(`${STORE_PREFIX}held`) ?? '', /"notes":\{"size":300/);
  // An Esc instead of a release: the same.
  cleanup();
  for (const fn of undo.reverse()) fn();
  undo = [];
  undo.push(measure('pu-dock__edge', 6, 500));
  keep('esc', 0, { notes: { size: 300, folded: false } });
  lateGroup('esc', [h(Panel, { key: 'l', id: 'layers', title: 'Layers', dock: { side: 'start', min: 200, max: 360, rest: 240 }, children: 'x' }), h(Late, { key: 'b', id: 'notes', side: 'end' })]);
  await wait(5);
  await drag(edgeOf('layers'), 3, 10, false);
  land('notes');
  act(() => {
    dom.document.body.dispatchEvent(new dom.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
  });
  assert.equal(sizeOf('notes'), '300px');
});
