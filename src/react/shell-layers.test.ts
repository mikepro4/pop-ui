// The shell's parts among other layers: a press or a key in a part drawn elsewhere (a sheet, a popover, a menu) is
// not heard by the part that holds it in the tree; the modal sheets' one step of history; the scope a sheet's children
// read from their first render; every layer above the ones opened before it; a turned phone; a sheet's height when
// focus moves in; a dial with no value; minus and plus onto the step's grid.
import { dom, frame, pointer } from './dom.test-helper.ts';
import { cleanup, fire, mount, rightClick, typeKey, wait } from './render.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, StrictMode, useState } from 'react';
import { Dial, stepAlong } from './dial.ts';
import { Panel } from './panel.ts';
import { Popover } from './popover.ts';
import { Section } from './section.ts';
import { Sheet, type Detent } from './sheet.ts';
import type { Commit } from './types.ts';
import { ValueRow } from './value-row.ts';

afterEach(() => {
  cleanup();
  dom.localStorage.clear();
});

const menus = () => Array.from(dom.document.querySelectorAll<HTMLElement>('[role="menu"]')).map((m) => m.textContent ?? '');
const click = (el: Element) => fire(el, new dom.MouseEvent('click', { bubbles: true, cancelable: true }));
async function hold(el: Element, x = 300) {
  await act(async () => pointer(el, 'pointerdown', x, { pointerType: 'touch', pointerId: 21 }));
  await wait(500);
  await act(async () => pointer(el, 'pointerup', x, { pointerType: 'touch', pointerId: 21, buttons: 0 }));
}

// ------------------------------------------------------------------------------- A press inside a part drawn elsewhere

test('a hold or a right click on the dial a row opened is never the panel’s ground', async () => {
  function Inspector() {
    const [glow, setGlow] = useState(0.64);
    return h(Panel, {
      id: 'inspector',
      title: 'Light',
      menu: [{ id: 'fold', label: 'Fold every section' }],
      sheet: false,
      children: h(ValueRow, { label: 'Glow', value: glow, min: 0, max: 2, step: 0.01, resetValue: 0, menu: false, onCommit: (c: Commit<number>) => setGlow(c.value) }),
    });
  }
  mount(h('div', { 'data-density': 'touch' }, h(Inspector)));
  click(dom.document.querySelector('.pu-value-row__name')!);
  const ruler = dom.document.querySelector<HTMLElement>('.pu-sheet .pu-dial__ruler')!;
  assert.ok(ruler, 'the dial is open');
  await hold(ruler);
  assert.ok(!menus().some((m) => m.includes('Fold every section')), 'a rest on the ruler opens nothing of the panel’s');
  rightClick(ruler);
  assert.ok(!menus().some((m) => m.includes('Fold every section')), 'nor does a right click');
  rightClick(dom.document.querySelector('#inspector .pu-panel__title')!);
  assert.ok(menus().some((m) => m.includes('Fold every section')), 'its own ground still opens it');
});

test('a hold or a right click in a popover opened from a section’s head is not the section’s', async () => {
  mount(
    h(Section, {
      title: 'Glow',
      menu: [{ id: 'reset', label: 'Reset the section' }],
      actions: h(Popover, { label: 'Colour', open: true, trigger: h('button', { type: 'button', id: 'colour' }, 'C'), children: h('p', { id: 'inside' }, 'hue') }),
      children: 'x',
    }),
  );
  const inside = dom.document.getElementById('inside')!;
  await hold(inside);
  rightClick(inside);
  assert.ok(!menus().some((m) => m.includes('Reset the section')));
  rightClick(dom.document.querySelector('.pu-section__toggle')!);
  assert.ok(menus().some((m) => m.includes('Reset the section')), 'its head still opens it');
});

test('a hold in a popover drawn from a dial’s sentence is not the dial’s menu', async () => {
  let menu = 0;
  mount(
    h(Dial, {
      label: 'Glow',
      defaultValue: 0.5,
      min: 0,
      max: 1,
      step: 0.01,
      resetValue: 0,
      onCommit() {},
      onMenu: () => (menu += 1),
      about: h(Popover, { label: 'More', open: true, trigger: h('button', { type: 'button' }, '?'), children: h('p', { id: 'more' }, 'more') }),
    }),
  );
  await hold(dom.document.getElementById('more')!);
  rightClick(dom.document.getElementById('more')!);
  assert.equal(menu, 0);
});

test('a sheet stacked above another: ⇥ goes round its own controls, and a drag on it does not move the one below', async () => {
  mount(
    h(Sheet, {
      modal: true,
      title: 'Below',
      defaultDetent: 'half',
      children: [
        h('button', { key: 'a', id: 'below' }, 'below'),
        h(Sheet, { key: 'b', modal: true, title: 'Above', detents: ['fit'], defaultDetent: 'fit', children: [h('button', { key: '1', id: 'first' }, '1'), h('button', { key: '2', id: 'last' }, '2')] }),
      ],
    }),
  );
  const [lower, upper] = Array.from(dom.document.querySelectorAll<HTMLElement>('.pu-sheet'));
  const height = lower!.style.getPropertyValue('--pu-sheet-h');
  act(() => dom.document.getElementById('last')!.focus());
  typeKey(dom.document.getElementById('last')!, 'Tab');
  assert.ok(upper!.contains(dom.document.activeElement), 'held in the top sheet');
  const grab = upper!.querySelector('.pu-sheet__grab')!;
  await act(async () => pointer(grab, 'pointerdown', 300, { y: 500, pointerType: 'touch', pointerId: 4 }));
  await act(async () => {
    pointer(grab, 'pointermove', 300, { y: 560, pointerType: 'touch', pointerId: 4 });
    await frame();
  });
  assert.equal(lower!.style.getPropertyValue('--pu-sheet-h'), height, 'the lower sheet did not move');
  await act(async () => pointer(grab, 'pointercancel', 300, { pointerType: 'touch', pointerId: 4 }));
});

// ---------------------------------------------------------------- The one step of history, where there is no close watcher

/** A history of its own: pushState and back move along a list; Back as a person presses it. */
function fakeHistory() {
  const h0 = dom.history;
  // The page's own state before any sheet (not whatever the tests before left in this small DOM's history).
  const states: unknown[] = [{ page: 1 }];
  let at = 0;
  const original = { push: h0.pushState, back: h0.back, state: Object.getOwnPropertyDescriptor(h0, 'state') };
  Object.defineProperty(h0, 'state', { configurable: true, get: () => states[at] ?? null });
  h0.pushState = (state: unknown) => {
    states.splice(at + 1, states.length, state);
    at += 1;
  };
  const backOne = () => {
    at = Math.max(0, at - 1);
    dom.dispatchEvent(new dom.PopStateEvent('popstate', { state: states[at] as object | null }));
  };
  h0.back = () => setTimeout(backOne, 1);
  return {
    get at() {
      return at;
    },
    get state() {
      return states[at];
    },
    pressBack: () => act(() => backOne()),
    restore: () => {
      h0.pushState = original.push;
      h0.back = original.back;
      if (original.state) Object.defineProperty(h0, 'state', original.state);
      else delete (h0 as unknown as { state?: unknown }).state;
    },
  };
}

function Two(props: { a: boolean; b: boolean; onA?: (d: Detent | 'closed') => void; onB?: (d: Detent | 'closed') => void }) {
  return h(
    'div',
    null,
    h(Sheet, { modal: true, closable: true, title: 'A', detent: props.a ? 'half' : 'closed', ...(props.onA ? { onDetent: props.onA } : {}), children: h('button', { id: 'in-a' }, 'a') }),
    h(Sheet, { modal: true, closable: true, title: 'B', detent: props.b ? 'fit' : 'closed', detents: ['fit'], ...(props.onB ? { onDetent: props.onB } : {}), children: h('button', { id: 'in-b' }, 'b') }),
  );
}

test('history: A then B open take ONE step; A closed by its owner keeps B’s; B closed by its owner gives it back', async () => {
  await wait(30); // the steps the tests before gave back
  delete (dom as unknown as { CloseWatcher?: unknown }).CloseWatcher;
  const hist = fakeHistory();
  const start = { at: hist.at, state: JSON.stringify(hist.state) };
  const m = mount(h(Two, { a: true, b: false }));
  m.render(h(Two, { a: true, b: true }));
  assert.equal(hist.at, start.at + 1, 'one step for both');
  m.render(h(Two, { a: false, b: true }));
  await wait(20);
  assert.equal(hist.at, start.at + 1, 'B still has its step');
  assert.ok(dom.document.querySelector('.pu-sheet[data-modal]'), 'B is open');
  m.render(h(Two, { a: false, b: false }));
  await wait(20);
  assert.deepEqual({ at: hist.at, state: JSON.stringify(hist.state) }, start, 'as before');
  m.unmount();
  hist.restore();
});

test('history: Back closes the top sheet only and keeps a step for the other; then both by their owner, either order', async () => {
  await wait(30);
  const hist = fakeHistory();
  const start = { at: hist.at, state: JSON.stringify(hist.state) };
  const told: string[] = [];
  function Owner() {
    const [a, setA] = useState(true);
    const [b, setB] = useState(true);
    return h(Two, { a, b, onA: (d) => (told.push(`a ${d}`), setA(d !== 'closed')), onB: (d) => (told.push(`b ${d}`), setB(d !== 'closed')) });
  }
  const m = mount(h(Owner));
  hist.pressBack();
  await wait(20);
  assert.deepEqual(told, ['b closed'], 'Back closed B');
  assert.equal(hist.at, start.at + 1, 'A keeps a step');
  hist.pressBack();
  await wait(20);
  assert.deepEqual(told, ['b closed', 'a closed']);
  assert.deepEqual({ at: hist.at, state: JSON.stringify(hist.state) }, start);
  m.unmount();
  for (const order of [['b', 'a'], ['a', 'b']] as const) {
    const n = mount(h(Two, { a: true, b: true }));
    n.render(h(Two, { a: order[0] !== 'a', b: order[0] !== 'b' }));
    n.render(h(Two, { a: false, b: false }));
    await wait(20);
    assert.deepEqual({ at: hist.at, state: JSON.stringify(hist.state) }, start, order.join(' then '));
    n.unmount();
  }
  hist.restore();
});

test('history: unmounting the whole tree, and strict mode, leave it as it was', async () => {
  await wait(30);
  const hist = fakeHistory();
  const start = { at: hist.at, state: JSON.stringify(hist.state) };
  const m = mount(h(Two, { a: true, b: true }));
  m.unmount();
  await wait(20);
  assert.deepEqual({ at: hist.at, state: JSON.stringify(hist.state) }, start, 'unmounted');
  const s = mount(h(StrictMode, null, h(Two, { a: true, b: false })));
  await wait(20);
  assert.equal(hist.at, start.at + 1, 'strict mode: one step');
  s.render(h(StrictMode, null, h(Two, { a: false, b: false })));
  await wait(20);
  assert.deepEqual({ at: hist.at, state: JSON.stringify(hist.state) }, start, 'strict mode: given back');
  s.unmount();
  hist.restore();
});

test('focus: a sheet opened from a sheet that has gone gives focus to what opened the first', async () => {
  const restore = (() => {
    const before = dom.matchMedia;
    (dom as unknown as { matchMedia: unknown }).matchMedia = (q: string) => ({ matches: q.includes('reduce'), addEventListener() {}, removeEventListener() {} });
    return () => ((dom as unknown as { matchMedia: unknown }).matchMedia = before);
  })();
  function Page(props: { a: boolean; b: boolean }) {
    return h(
      'div',
      null,
      h('button', { id: 'opener' }, 'open'),
      h(Sheet, { modal: true, closable: true, title: 'A', detent: props.a ? 'half' : 'closed', children: h('button', { id: 'in-a' }, 'a') }),
      h(Sheet, { modal: true, closable: true, title: 'B', detent: props.b ? 'fit' : 'closed', detents: ['fit'], children: h('button', { id: 'in-b' }, 'b') }),
    );
  }
  const m = mount(h(Page, { a: false, b: false }));
  act(() => dom.document.getElementById('opener')!.focus());
  m.render(h(Page, { a: true, b: false }));
  assert.equal(dom.document.activeElement?.id, 'in-a');
  m.render(h(Page, { a: true, b: true }));
  assert.equal(dom.document.activeElement?.id, 'in-b');
  m.render(h(Page, { a: false, b: true }));
  await wait(10);
  m.render(h(Page, { a: false, b: false }));
  await wait(10);
  assert.equal(dom.document.activeElement?.id, 'opener', 'not the body');
  restore();
});

// -------------------------------------------------------------------------------- The scope a sheet's children read

test('a panel under a touch scope set on a region (not the page): its rows are in their dial form from the start', async () => {
  const rows = () => Array.from(dom.document.querySelectorAll('.pu-sheet .pu-value-row'));
  mount(
    h(
      'div',
      { 'data-density': 'touch' },
      h(Panel, { id: 'p', title: 'Light', children: ['A', 'B', 'C'].map((label) => h(ValueRow, { key: label, label, defaultValue: 1, step: 1, resetValue: 0, onCommit() {} })) }),
    ),
  );
  assert.equal(rows().length, 3);
  assert.equal(rows().filter((r) => r.hasAttribute('data-dial')).length, 3);
});

test('a scope set later on a region reaches the parts inside it', async () => {
  const m = mount(h('div', { id: 'region' }, h(ValueRow, { label: 'Glow', defaultValue: 1, step: 1, resetValue: 0, onCommit() {} })));
  assert.ok(!m.host.querySelector('.pu-value-row')?.hasAttribute('data-dial'));
  act(() => dom.document.getElementById('region')!.setAttribute('data-density', 'touch'));
  await wait(10);
  assert.ok(m.host.querySelector('.pu-value-row')?.hasAttribute('data-dial'), 'heard the new scope');
});

// ---------------------------------------------------------------------------------------- Every layer above the last

const layerOf = (el: Element | null | undefined) => Number((el as HTMLElement | null)?.style.getPropertyValue('--pu-layer') || NaN);

test('a layer opened later stands above every layer opened before it, whatever its kind', () => {
  function Stack(props: { sheet: boolean; menu: boolean }) {
    return h(Popover, {
      label: 'Colour',
      open: true,
      anchor: { x: 200, y: 200 },
      children: h(Sheet, {
        modal: true,
        title: 'Sheet',
        detent: props.sheet ? 'half' : 'closed',
        children: props.sheet ? h(Popover, { label: 'Inner', open: props.menu, anchor: { x: 210, y: 210 }, children: h('p', null, 'inner') }) : null,
      }),
    });
  }
  const m = mount(h(Stack, { sheet: false, menu: false }));
  const popover = dom.document.querySelector('.pu-popover');
  assert.equal(layerOf(popover), 0);
  m.render(h(Stack, { sheet: true, menu: false }));
  const layer = dom.document.querySelector('.pu-sheet-layer');
  assert.equal(layerOf(layer), 1, 'a sheet from a popover is above it');
  m.render(h(Stack, { sheet: true, menu: true }));
  const inner = Array.from(dom.document.querySelectorAll('.pu-popover')).at(-1);
  assert.equal(layerOf(inner), 2, 'a popover from that sheet is above both');
  m.render(h(Stack, { sheet: false, menu: false }));
  assert.equal(layerOf(dom.document.querySelector('.pu-popover')), 0);
});

// ------------------------------------------------------------------------------------------------- A turned phone

test('turned (wider than tall, and short), a panel’s sheet stands at the side', () => {
  const tall = Object.getOwnPropertyDescriptor(dom, 'innerHeight');
  const wide = Object.getOwnPropertyDescriptor(dom, 'innerWidth');
  Object.defineProperty(dom, 'innerHeight', { configurable: true, value: 390 });
  Object.defineProperty(dom, 'innerWidth', { configurable: true, value: 844 });
  mount(h('div', { 'data-density': 'touch' }, h(Panel, { id: 'p', title: 'Light', children: 'x' })));
  assert.equal(dom.document.querySelector('.pu-sheet')?.getAttribute('data-side'), 'end');
  cleanup();
  Object.defineProperty(dom, 'innerHeight', { configurable: true, value: 844 });
  Object.defineProperty(dom, 'innerWidth', { configurable: true, value: 390 });
  mount(h('div', { 'data-density': 'touch' }, h(Panel, { id: 'p', title: 'Light', children: 'x' })));
  assert.equal(dom.document.querySelector('.pu-sheet')?.getAttribute('data-side'), null, 'upright: from the foot');
  if (tall) Object.defineProperty(dom, 'innerHeight', tall);
  if (wide) Object.defineProperty(dom, 'innerWidth', wide);
});

// ---------------------------------------------------------------------------- Focus moves in once the sheet stands

test('a modal sheet has its height when focus moves into it', () => {
  const before = dom.HTMLElement.prototype.focus;
  let heightAtFocus = '';
  dom.HTMLElement.prototype.focus = function (this: HTMLElement, options?: FocusOptions) {
    if (this.id === 'first') heightAtFocus = this.closest<HTMLElement>('.pu-sheet')?.style.getPropertyValue('--pu-sheet-h') ?? '';
    return before.call(this, options);
  };
  mount(h(Sheet, { modal: true, title: 'Glow', defaultDetent: 'half', children: h('button', { id: 'first' }, 'x') }));
  dom.HTMLElement.prototype.focus = before;
  assert.ok(heightAtFocus !== '' && heightAtFocus !== '0px', heightAtFocus);
  assert.equal(heightAtFocus, dom.document.querySelector<HTMLElement>('.pu-sheet')?.style.getPropertyValue('--pu-sheet-h'));
});

// ------------------------------------------------------------------------------------------ The dial: no value; the grid

test('a dial with no value: the scale at the middle of its range, a dash, said as no value', () => {
  mount(h(Dial, { label: 'Glow', value: Number.NaN, min: 0, max: 2, step: 0.01, resetValue: 0, onCommit() {} }));
  const root = dom.document.querySelector<HTMLElement>('.pu-dial')!;
  assert.equal(root.style.getPropertyValue('--pu-dial-x'), '800px', 'half of a 1,600 px range');
  assert.equal(dom.document.querySelector('.pu-dial__number')?.textContent, '–');
  assert.equal(dom.document.querySelector('.pu-dial__ruler')?.getAttribute('aria-valuetext'), 'No value');
});

test('minus and plus go to the next mark of the step’s grid: a whole step on it, the nearer mark ahead between', () => {
  const near = (a: number, b: number) => Math.abs(a - b) < 1e-9;
  for (const [value, sign, by, to] of [
    [3.37, -1, 1, 3],
    [3.37, 1, 1, 4],
    [3, -1, 1, 2],
    [2.3, 1, 0.5, 2.5],
    [2.5, 1, 0.5, 3],
    [0.37, -1, 0.1, 0.3],
    [0.3, -1, 0.1, 0.2],
    [12, 1, 5, 15],
    [15, -1, 5, 10],
  ] as const) {
    assert.ok(near(stepAlong(value, sign, by), to), `${value} ${sign > 0 ? '+' : '−'} ${by}: ${stepAlong(value, sign, by)}`);
  }
  const inputs: number[] = [];
  mount(h(Dial, { label: 'Size', defaultValue: 3.37, step: 1, resetValue: 0, onInput: (v: number) => inputs.push(v), onCommit() {} }));
  click(dom.document.querySelector('.pu-dial__step')!);
  assert.deepEqual(inputs, [3]);
});
