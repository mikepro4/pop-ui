// The shell's parts among other layers: a press or a key in a part drawn elsewhere (a sheet, a popover, a menu) is
// not heard by the part that holds it in the tree; the modal sheets' one step of history; the scope a sheet's children
// read from their first render; every layer above the ones opened before it; a turned phone; a sheet's height when
// focus moves in; a dial with no value; minus and plus onto the step's grid.
import { dom, pointer } from './dom.test-helper.ts';
import { cleanup, fire, mount, rightClick, typeKey, watchListeners } from './render.test-helper.ts';
import { frame, useTestClock, wait } from './clock.test-helper.ts';
import { afterEach, test } from 'node:test';

import assert from 'node:assert/strict';
import { act, createElement as h, Profiler, StrictMode, useState } from 'react';
import { listeningForBack } from './back-step.ts';
import { Dial, nextMark, typedOn } from './dial.ts';
import { Menu } from './menu.ts';
import { Tooltip } from './tooltip.ts';
import { Panel } from './panel.ts';
import { Popover } from './popover.ts';
import { Section } from './section.ts';
import { Sheet, type Detent } from './sheet.ts';
import type { Commit } from './types.ts';
import { ValueRow } from './value-row.ts';

useTestClock();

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
  const lower = dom.document.querySelector<HTMLElement>('.pu-sheet[aria-label="Below"]');
  const upper = dom.document.querySelector<HTMLElement>('.pu-sheet[aria-label="Above"]');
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

/** A history of its own, with addresses: pushState, replaceState and back move along a list; Back as a person presses
 *  it, a link to a #part of the page, and a reload's leftover mark. The page's address follows (by the small DOM's own
 *  replaceState). */
function fakeHistory() {
  const h0 = dom.history;
  const real = { push: h0.pushState, replace: h0.replaceState, back: h0.back, state: Object.getOwnPropertyDescriptor(h0, 'state') };
  const base = 'http://localhost/page';
  real.replace.call(h0, null, '', base);
  const entries: { state: unknown; url: string }[] = [{ state: { page: 1 }, url: base }];
  let at = 0;
  let backs = 0;
  const go = (url: string) => real.replace.call(h0, null, '', url);
  const resolve = (url?: string | URL | null) => (url ? new URL(String(url), dom.location.href).href : dom.location.href);
  Object.defineProperty(h0, 'state', { configurable: true, get: () => entries[at]?.state ?? null });
  h0.pushState = (state: unknown, _t: string, url?: string | URL | null) => {
    entries.splice(at + 1, entries.length, { state, url: resolve(url) });
    at += 1;
    go(entries[at]!.url);
  };
  h0.replaceState = (state: unknown, _t: string, url?: string | URL | null) => {
    entries[at] = { state, url: resolve(url) };
    go(entries[at]!.url);
  };
  const backOne = () => {
    at = Math.max(0, at - 1);
    go(entries[at]!.url);
    dom.dispatchEvent(new dom.PopStateEvent('popstate', { state: entries[at]!.state as object | null }));
  };
  h0.back = () => {
    backs += 1;
    setTimeout(backOne, 40);
  };
  return {
    get at() {
      return at;
    },
    get state() {
      return entries[at]?.state;
    },
    get url() {
      return dom.location.href;
    },
    get backs() {
      return backs;
    },
    get length() {
      return entries.length;
    },
    pressBack: () => act(() => backOne()),
    /** A jump of more than one entry (history.go(-n)): one popstate, where it lands. */
    go: (by: number) =>
      act(() => {
        at = Math.max(0, Math.min(entries.length - 1, at + by));
        go(entries[at]!.url);
        dom.dispatchEvent(new dom.PopStateEvent('popstate', { state: entries[at]!.state as object | null }));
      }),
    /** A link to a #part of the page: a new entry, and a popstate, as a browser does. */
    hash: (part: string) =>
      act(() => {
        entries.splice(at + 1, entries.length, { state: null, url: `${dom.location.href.split('#')[0]}#${part}` });
        at += 1;
        go(entries[at]!.url);
        dom.dispatchEvent(new dom.PopStateEvent('popstate', { state: null }));
      }),
    restore: () => {
      h0.pushState = real.push;
      h0.replaceState = real.replace;
      h0.back = real.back;
      if (real.state) Object.defineProperty(h0, 'state', real.state);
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
  await settled(); // the steps the tests before gave back
  delete (dom as unknown as { CloseWatcher?: unknown }).CloseWatcher;
  const hist = fakeHistory();
  const start = { at: hist.at, state: JSON.stringify(hist.state) };
  const m = mount(h(Two, { a: true, b: false }));
  m.render(h(Two, { a: true, b: true }));
  assert.equal(hist.at, start.at + 1, 'one step for both');
  m.render(h(Two, { a: false, b: true }));
  await settled();
  assert.equal(hist.at, start.at + 1, 'B still has its step');
  assert.ok(dom.document.querySelector('.pu-sheet[data-modal]'), 'B is open');
  m.render(h(Two, { a: false, b: false }));
  await settled();
  assert.deepEqual({ at: hist.at, state: JSON.stringify(hist.state) }, start, 'as before');
  m.unmount();
  hist.restore();
});

test('history: Back closes the top sheet only and keeps a step for the other; then both by their owner, either order', async () => {
  await settled();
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
  await settled();
  assert.deepEqual(told, ['b closed'], 'Back closed B');
  assert.equal(hist.at, start.at + 1, 'A keeps a step');
  hist.pressBack();
  await settled();
  assert.deepEqual(told, ['b closed', 'a closed']);
  assert.deepEqual({ at: hist.at, state: JSON.stringify(hist.state) }, start);
  m.unmount();
  for (const order of [['b', 'a'], ['a', 'b']] as const) {
    const n = mount(h(Two, { a: true, b: true }));
    n.render(h(Two, { a: order[0] !== 'a', b: order[0] !== 'b' }));
    n.render(h(Two, { a: false, b: false }));
    await settled();
    assert.deepEqual({ at: hist.at, state: JSON.stringify(hist.state) }, start, order.join(' then '));
    n.unmount();
  }
  hist.restore();
});

test('history: unmounting the whole tree, and strict mode, leave it as it was', async () => {
  await settled();
  const hist = fakeHistory();
  const start = { at: hist.at, state: JSON.stringify(hist.state) };
  const m = mount(h(Two, { a: true, b: true }));
  m.unmount();
  await settled();
  assert.deepEqual({ at: hist.at, state: JSON.stringify(hist.state) }, start, 'unmounted');
  const s = mount(h(StrictMode, null, h(Two, { a: true, b: false })));
  await settled();
  assert.equal(hist.at, start.at + 1, 'strict mode: one step');
  s.render(h(StrictMode, null, h(Two, { a: false, b: false })));
  await settled();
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

test('minus and plus go to the next mark of the scale: a whole step from a mark, the mark on that side from between two', () => {
  const near = (a: number, b: number) => Math.abs(a - b) < 1e-9;
  for (const [value, direction, spacing, first, to] of [
    [3.37, -1, 1, 0, 3],
    [3.37, 1, 1, 0, 4],
    [3, -1, 1, 0, 2],
    [3, 1, 1, 0, 4],
    [2.3, 1, 0.5, 0, 2.5],
    [2.5, 1, 0.5, 0, 3],
    [0.37, -1, 0.1, 0, 0.3],
    [0.3, -1, 0.1, 0, 0.2],
    [12, 1, 5, 0, 15],
    [15, -1, 5, 0, 10],
    [-3.37, -1, 1, 0, -4],
    [-3.37, 1, 1, 0, -3],
    [-3, -1, 1, 0, -4],
    [2, -1, 1, 0.3, 1.3],
    [1.3, 1, 1, 0.3, 2.3],
    [2.9999999, 1, 1, 0, 4],
  ] as const) {
    const got = nextMark(value, direction, spacing, first);
    assert.ok(near(got, to), `${value} ${direction > 0 ? '+' : '−'} ${spacing} from ${first}: ${got}`);
  }
  const inputs: number[] = [];
  mount(h(Dial, { label: 'Size', defaultValue: 3.37, step: 1, resetValue: 0, onInput: (v: number) => inputs.push(v), onCommit() {} }));
  click(dom.document.querySelector('.pu-dial__step')!);
  assert.deepEqual(inputs, [3]);
});

// --------------------------------------------------------------- The app's own history while a sheet is open

function One(props: { open: boolean; onDetent?: (d: Detent | 'closed') => void }) {
  return h(Sheet, { modal: true, closable: true, title: 'One', detent: props.open ? 'half' : 'closed', ...(props.onDetent ? { onDetent: props.onDetent } : {}), children: h('button', { id: 'in-one' }, '1') });
}
const settled = () => wait(80);

test('history: the app navigates from inside the sheet (a push), then the sheet closes: nothing is taken back', async () => {
  await settled();
  const hist = fakeHistory();
  const m = mount(h(One, { open: true }));
  dom.history.pushState({ app: 'next' }, '', '/page?page=2');
  m.render(h(One, { open: false }));
  await settled();
  assert.equal(hist.backs, 0);
  assert.equal(hist.url, 'http://localhost/page?page=2');
  assert.deepEqual(hist.state, { app: 'next' });
  m.unmount();
  hist.restore();
});

test('history: the app replaces the entry while the sheet is open, then Esc: its address and state stay, our mark goes', async () => {
  await settled();
  const hist = fakeHistory();
  mount(h(Sheet, { modal: true, closable: true, title: 'One', defaultDetent: 'half', children: h('button', { id: 'in-one' }, '1') }));
  dom.history.replaceState({ ...(dom.history.state as object), q: 1 }, '', '/page?q=1');
  typeKey(dom.document.activeElement ?? dom.document.body, 'Escape');
  await settled();
  assert.equal(hist.backs, 0);
  assert.equal(hist.url, 'http://localhost/page?q=1');
  assert.deepEqual(hist.state, { page: 1, q: 1 }, 'the app’s state, without our mark');
  hist.restore();
});

test('history: two entries of the app while open, then a close: both kept; the app going back itself closes the sheet only', async () => {
  await settled();
  const hist = fakeHistory();
  const m = mount(h(One, { open: true }));
  dom.history.pushState({ app: 1 }, '', '/page?a');
  dom.history.pushState({ app: 2 }, '', '/page?b');
  m.render(h(One, { open: false }));
  await settled();
  assert.equal(hist.backs, 0);
  assert.equal(hist.url, 'http://localhost/page?b');
  m.unmount();
  hist.restore();
  await settled();
  const again = fakeHistory();
  let closed = 0;
  mount(h(One, { open: true, onDetent: (d) => (closed += d === 'closed' ? 1 : 0) }));
  again.pressBack();
  await settled();
  assert.equal(closed, 1, 'the sheet closed');
  assert.equal(again.url, 'http://localhost/page');
  assert.equal(again.backs, 0, 'and nothing else moved');
  again.restore();
});

test('history: a link to a #part of the page inside the sheet leaves it open, and its close takes nothing back', async () => {
  await settled();
  const hist = fakeHistory();
  let closed = 0;
  const m = mount(h(One, { open: true, onDetent: (d) => (closed += d === 'closed' ? 1 : 0) }));
  hist.hash('sec');
  await settled();
  assert.equal(closed, 0, 'still open');
  m.render(h(One, { open: false }));
  await settled();
  assert.equal(hist.backs, 0);
  assert.equal(hist.url, 'http://localhost/page#sec');
  hist.restore();
});

test('history: a mark left by an earlier load (a reload with a sheet open) is not ours: Back still closes the sheet', async () => {
  await settled();
  const hist = fakeHistory();
  dom.history.replaceState({ page: 1, puSheetStep: 'an-earlier-load' }, '', '/page');
  let closed = 0;
  mount(h(One, { open: true, onDetent: (d) => (closed += d === 'closed' ? 1 : 0) }));
  hist.pressBack();
  await settled();
  assert.equal(closed, 1);
  assert.deepEqual(hist.state, { page: 1 }, 'the old mark is cleaned off');
  hist.restore();
});

test('history: one step back of ours at a time; a sheet reopened in the same moment keeps its step', async () => {
  await settled();
  const hist = fakeHistory();
  const m = mount(h(One, { open: true }));
  m.render(h(One, { open: false }));
  m.render(h(One, { open: true }));
  await settled();
  assert.equal(hist.backs, 0, 'reopened at once: no step back');
  assert.equal(hist.at, 1);
  m.render(h(One, { open: false }));
  await wait(5); // our step back has started and not landed (the fake history lands it 40 ms later)
  m.render(h(One, { open: true }));
  m.render(h(One, { open: false }));
  await wait(80);
  assert.equal(hist.backs, 1, 'never a second step back while ours is on its way');
  assert.equal(hist.at, 0);
  m.unmount();
  hist.restore();
});

test('history: closed, no popstate listener is left', async () => {
  await settled();
  const hist = fakeHistory();
  const watch = watchListeners();
  const m = mount(h(One, { open: true }));
  assert.equal(listeningForBack(dom), true, 'open: it listens');
  m.render(h(One, { open: false }));
  await wait(300); // its close, and our step back landing
  assert.equal(listeningForBack(dom), false, 'closed: it does not');
  assert.equal(watch.live(), 0);
  watch.stop();
  m.unmount();
  hist.restore();
});

// ------------------------------------------------------------------------------------ Scopes render only their parts

test('showing a tooltip, a menu or a popover renders no row; a wrapper’s scope renders exactly the rows inside it', async () => {
  const renders = { inside: 0, outside: 0 };
  const rows = (where: 'inside' | 'outside') =>
    h(Profiler, { id: where, onRender: () => (renders[where] += 1) }, ['A', 'B'].map((label) => h(ValueRow, { key: label, label, defaultValue: 1, step: 1, resetValue: 0, onCommit() {} })));
  function Page(props: { tip: boolean; pop: boolean }) {
    return h(
      'div',
      null,
      h('div', { id: 'wrap' }, rows('inside')),
      rows('outside'),
      h(Tooltip, { label: 'Name', open: props.tip, children: h('button', { id: 'named' }, 'n') }),
      h(Popover, { label: 'P', open: props.pop, anchor: { x: 10, y: 10 }, children: 'p' }),
      h(Menu, { items: [{ id: 'a', label: 'A' }], open: props.pop, anchor: { x: 20, y: 20 } }),
    );
  }
  const m = mount(h('div', { 'data-density': 'compact' }, h(Page, { tip: false, pop: false })));
  await wait(10);
  renders.inside = renders.outside = 0;
  m.render(h('div', { 'data-density': 'compact' }, h(Page, { tip: true, pop: true })));
  await wait(10);
  m.render(h('div', { 'data-density': 'compact' }, h(Page, { tip: false, pop: false })));
  await wait(10);
  // The page itself rendered twice; the rows' own renders are what the Profiler counts beyond those.
  const afterLayers = { ...renders };
  act(() => dom.document.getElementById('wrap')!.setAttribute('data-density', 'touch'));
  await wait(10);
  assert.equal(renders.outside - afterLayers.outside, 0, 'a scope set on the wrapper renders nothing outside it');
  assert.ok(renders.inside - afterLayers.inside >= 1, 'and the rows inside it render');
  assert.equal(afterLayers.inside, afterLayers.outside, 'the layers rendered the rows only as often as their page did');
  assert.ok(m.host.querySelector('#wrap .pu-value-row[data-dial]'));
});

// ------------------------------------------------------------------------------------------- Same-commit order

test('nested popovers open at mount stand outer below inner', () => {
  const inner = h(Popover, { label: 'Inner', defaultOpen: true, trigger: h('button', { id: 'inner-trigger' }, 'i'), children: 'inner' });
  mount(h(Popover, { label: 'Outer', defaultOpen: true, trigger: h('button', { id: 'outer-trigger' }, 'o'), children: inner }));
  const [outer, innerEl] = [dom.document.querySelector('[aria-label="Outer"]'), dom.document.querySelector('[aria-label="Inner"]')];
  assert.ok(layerOf(outer) < layerOf(innerEl), `${layerOf(outer)} < ${layerOf(innerEl)}`);
});

// ------------------------------------------------------------------------- No hold while the ruler is dragged

test('a finger held on the dial’s name during a drag opens no menu', async () => {
  let menu = 0;
  mount(h(Dial, { label: 'Glow', defaultValue: 0.5, min: 0, max: 1, step: 0.01, resetValue: 0, onCommit() {}, onMenu: () => (menu += 1) }));
  const ruler = dom.document.querySelector<HTMLElement>('.pu-dial__ruler')!;
  const t = { pointerType: 'touch', pointerId: 31 };
  await act(async () => pointer(ruler, 'pointerdown', 400, t));
  await act(async () => {
    pointer(ruler, 'pointermove', 380, t);
    await frame();
  });
  await act(async () => pointer(dom.document.querySelector('.pu-dial__name')!, 'pointerdown', 100, { pointerType: 'touch', pointerId: 32 }));
  await wait(800);
  assert.equal(menu, 0);
  await act(async () => pointer(ruler, 'pointerup', 380, { ...t, buttons: 0 }));
});

// ---------------------------------------------------------------------------------- A turned phone, exactly

test('wider than tall but 640 px tall or more is not a turned phone: the panel’s sheet stays at the foot', () => {
  const tall = Object.getOwnPropertyDescriptor(dom, 'innerHeight');
  const wide = Object.getOwnPropertyDescriptor(dom, 'innerWidth');
  Object.defineProperty(dom, 'innerHeight', { configurable: true, value: 640 });
  Object.defineProperty(dom, 'innerWidth', { configurable: true, value: 1000 });
  mount(h('div', { 'data-density': 'touch' }, h(Panel, { id: 'p', title: 'Light', children: 'x' })));
  assert.equal(dom.document.querySelector('.pu-sheet')?.getAttribute('data-side'), null);
  cleanup();
  Object.defineProperty(dom, 'innerHeight', { configurable: true, value: 639 });
  mount(h('div', { 'data-density': 'touch' }, h(Panel, { id: 'p', title: 'Light', children: 'x' })));
  assert.equal(dom.document.querySelector('.pu-sheet')?.getAttribute('data-side'), 'end');
  if (tall) Object.defineProperty(dom, 'innerHeight', tall);
  if (wide) Object.defineProperty(dom, 'innerWidth', wide);
});

test('the pad’s sign key turns the sign each time it is pressed', () => {
  let f = typedOn({ negative: false, digits: '' }, '1');
  f = typedOn(f, '2');
  f = typedOn(f, 'sign');
  assert.deepEqual(f, { negative: true, digits: '12' });
  f = typedOn(f, 'sign');
  assert.deepEqual(f, { negative: false, digits: '12' });
});

test('history: the app replaces the state at the same address, keeping our mark: nothing is taken back, its state stays', async () => {
  await settled();
  const hist = fakeHistory();
  const m = mount(h(One, { open: true }));
  dom.history.replaceState({ ...(dom.history.state as object), app: 'x' }, '', dom.location.href);
  m.render(h(One, { open: false }));
  await settled();
  assert.equal(hist.backs, 0);
  assert.deepEqual(hist.state, { page: 1, app: 'x' }, 'the app’s state, without our mark');
  m.unmount();
  hist.restore();
});

test('history: our own step back leaves the page’s scroll handling as it was', async () => {
  await settled();
  const hist = fakeHistory();
  dom.history.scrollRestoration = 'auto';
  const m = mount(h(One, { open: true }));
  m.render(h(One, { open: false }));
  await wait(5);
  assert.equal(dom.history.scrollRestoration, 'manual', 'held while our step back is on its way');
  await settled();
  assert.equal(hist.backs, 1);
  assert.equal(dom.history.scrollRestoration, 'auto', 'and put back');
  m.unmount();
  hist.restore();
});

test('history: a step of ours left behind by a #part link never stands for a later sheet’s step', async () => {
  await settled();
  const hist = fakeHistory();
  const m = mount(h(One, { open: true }));
  hist.hash('x');
  m.render(h(One, { open: false }));
  await settled();
  hist.pressBack(); // back to the step left behind, at the page's own address
  await settled();
  let closed = 0;
  const n = mount(h(Sheet, { modal: true, closable: true, title: 'Two', defaultDetent: 'half', onDetent: (d: Detent | 'closed') => (closed += d === 'closed' ? 1 : 0), children: 'two' }));
  hist.pressBack();
  await settled();
  assert.equal(closed, 1, 'Back closed the new sheet');
  n.unmount();
  m.unmount();
  hist.restore();
});

test('a sheet open from its first render inside a touch region, with nothing else on the page reading scopes: its row is in its touch form', async () => {
  mount(h('div', { 'data-density': 'touch' }, h(Sheet, { defaultDetent: 'half', title: 'Glow', children: h(ValueRow, { label: 'Glow', defaultValue: 1, step: 1, resetValue: 0, onCommit() {} }) })));
  await wait(20);
  assert.ok(dom.document.querySelector('.pu-sheet .pu-value-row[data-dial]'));
});

test('history: a jump back onto an entry marked by an earlier load closes the sheet, and the old mark is cleaned off', async () => {
  await settled();
  const hist = fakeHistory();
  dom.history.replaceState({ page: 1, puSheetStep: 'an-earlier-load:1' }, '', '/page');
  dom.history.pushState({ page: 2 }, '', '/page');
  let closed = 0;
  mount(h(Sheet, { modal: true, closable: true, title: 'One', defaultDetent: 'half', onDetent: (d: Detent | 'closed') => (closed += d === 'closed' ? 1 : 0), children: 'one' }));
  hist.go(-2);
  await settled();
  assert.equal(closed, 1, 'not taken for our step');
  assert.deepEqual(hist.state, { page: 1 }, 'cleaned');
  hist.restore();
});
