// The shell's parts among other layers: a press or a key in a part drawn elsewhere (a sheet, a popover, a menu) is
// not heard by the part that holds it in the tree; the modal sheets' one step of history; the scope a sheet's children
// read from their first render; every layer above the ones opened before it; a turned phone; a sheet's height when
// focus moves in; a dial with no value; minus and plus onto the step's grid.
import { dom, pointer } from './dom.test-helper.ts';
import { cleanup, fire, mount, rightClick, typeKey, watchListeners } from './render.test-helper.ts';
import { frame, useTestClock, wait } from './clock.test-helper.ts';
import { afterEach, mock, test } from 'node:test';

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

/** A history of its own, as a browser keeps one: pushState, replaceState and back move along a list of entries, each
 *  with its address, its state (stored as a structured clone, and handed back as a new copy each time the page comes
 *  to the entry or sets its state, the same object until then), its scrollRestoration (a new entry takes the current
 *  one's) and the window's scroll as it was when the page left it. Going to an entry sends popstate and THEN, if that
 *  entry's mode is 'auto', puts back its scroll (`restore: 'before'` does it before the event): at once, or, when the
 *  root's computed scroll-behavior is smooth as it starts, gliding there over six frames that nothing else stops (as
 *  Chrome's does). Back as a person
 *  presses it, a jump of several entries, a link to a #part of the page, and a back() that never arrives (`drop`).
 *  The page's address follows (by the small DOM's own replaceState). */
function fakeHistory(options: { restore?: 'before' | 'after'; drop?: boolean } = {}) {
  const h0 = dom.history;
  const real = { push: h0.pushState, replace: h0.replaceState, back: h0.back };
  const base = 'http://localhost/page';
  real.replace.call(h0, null, '', base);
  type Entry = { stored: unknown; url: string; mode: ScrollRestoration; scroll: { x: number; y: number } };
  const entries: Entry[] = [{ stored: { page: 1 }, url: base, mode: 'auto', scroll: { x: 0, y: 0 } }];
  let at = 0;
  let current: unknown = structuredClone(entries[0]!.stored);
  let backs = 0;
  let modeWrites = 0;
  const page = { x: 0, y: 0 };
  /** Every place the page's scroll was moved to, in order ('restored' when the browser did it). */
  const scrolls: string[] = [];
  const go = (url: string) => real.replace.call(h0, null, '', url);
  const resolve = (url?: string | URL | null) => (url ? new URL(String(url), dom.location.href).href : dom.location.href);
  Object.defineProperty(h0, 'state', { configurable: true, get: () => current });
  Object.defineProperty(h0, 'scrollRestoration', {
    configurable: true,
    get: () => entries[at]!.mode,
    set: (mode: ScrollRestoration) => {
      modeWrites += 1;
      entries[at]!.mode = mode;
    },
  });
  Object.defineProperty(dom, 'scrollX', { configurable: true, get: () => page.x });
  Object.defineProperty(dom, 'scrollY', { configurable: true, get: () => page.y });
  Object.defineProperty(dom, 'scrollTo', {
    configurable: true,
    writable: true,
    value: (x: number | ScrollToOptions, y?: number) => {
      page.x = typeof x === 'number' ? x : (x.left ?? page.x);
      page.y = typeof x === 'number' ? (y ?? page.y) : (x.top ?? page.y);
      scrolls.push(`${page.x},${page.y}`);
    },
  });
  const leave = () => (entries[at]!.scroll = { ...page });
  const enter = (to: number) => {
    leave();
    at = to;
    go(entries[at]!.url);
    current = structuredClone(entries[at]!.stored);
    const restore = () => {
      if (entries[at]!.mode !== 'auto') return;
      const to = { ...entries[at]!.scroll };
      if (dom.getComputedStyle(dom.document.documentElement).scrollBehavior === 'smooth') {
        const from = { ...page };
        const glide = (n: number) => {
          page.x = Math.round(from.x + ((to.x - from.x) * n) / 6);
          page.y = Math.round(from.y + ((to.y - from.y) * n) / 6);
          scrolls.push(`glided ${page.x},${page.y}`);
          if (n < 6) dom.requestAnimationFrame(() => glide(n + 1));
        };
        dom.requestAnimationFrame(() => glide(1));
        return;
      }
      page.x = to.x;
      page.y = to.y;
      scrolls.push(`restored ${page.x},${page.y}`);
    };
    if (options.restore === 'before') restore();
    dom.dispatchEvent(new dom.PopStateEvent('popstate', { state: current as object | null }));
    if (options.restore !== 'before') restore();
  };
  h0.pushState = (state: unknown, _t: string, url?: string | URL | null) => {
    leave();
    entries.splice(at + 1, entries.length, { stored: structuredClone(state), url: resolve(url), mode: entries[at]!.mode, scroll: { ...page } });
    at += 1;
    current = structuredClone(entries[at]!.stored);
    go(entries[at]!.url);
  };
  h0.replaceState = (state: unknown, _t: string, url?: string | URL | null) => {
    entries[at] = { ...entries[at]!, stored: structuredClone(state), url: resolve(url) };
    current = structuredClone(entries[at]!.stored);
    go(entries[at]!.url);
  };
  const backOne = () => enter(Math.max(0, at - 1));
  h0.back = () => {
    backs += 1;
    if (!options.drop) setTimeout(backOne, 40);
  };
  return {
    get at() {
      return at;
    },
    get state() {
      return current;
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
    /** How many times scrollRestoration was set, by anyone. */
    get modeWrites() {
      return modeWrites;
    },
    scrolls,
    /** Back is answered from now on (after `drop`). */
    answer: () => {
      options.drop = false;
    },
    pressBack: () => act(() => backOne()),
    /** A jump of more than one entry (history.go(-n)): one popstate, where it lands. */
    go: (by: number) => act(() => enter(Math.max(0, Math.min(entries.length - 1, at + by)))),
    /** A link to a #part of the page: a new entry, and a popstate, as a browser does. */
    hash: (part: string) =>
      act(() => {
        leave();
        entries.splice(at + 1, entries.length, { stored: null, url: `${dom.location.href.split('#')[0]}#${part}`, mode: entries[at]!.mode, scroll: { ...page } });
        at += 1;
        current = null;
        go(entries[at]!.url);
        dom.dispatchEvent(new dom.PopStateEvent('popstate', { state: null }));
      }),
    restore: () => {
      h0.pushState = real.push;
      h0.replaceState = real.replace;
      h0.back = real.back;
      for (const key of ['state', 'scrollRestoration'] as const) delete (h0 as unknown as Record<string, unknown>)[key];
      for (const key of ['scrollX', 'scrollY', 'scrollTo'] as const) delete (dom as unknown as Record<string, unknown>)[key];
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

// ------------------------------------------------- The app's state, whatever it holds, and the page's scroll over a step back

/** States of every kind a structured clone keeps, each with a change the app might make while a sheet is open, and how
 *  to read it back. */
const KINDS: Record<string, { initial: () => object; changed: (now: Record<string, unknown>) => object; read: (state: unknown) => string }> = {
  Map: { initial: () => ({ m: new Map([['a', 1]]) }), changed: (now) => ({ ...now, m: new Map([['a', 2]]) }), read: (st) => String((st as { m?: Map<string, number> } | null)?.m?.get('a')) },
  Set: { initial: () => ({ s: new Set([1]) }), changed: (now) => ({ ...now, s: new Set([2]) }), read: (st) => [...((st as { s?: Set<number> } | null)?.s ?? [])].join() },
  Date: { initial: () => ({ d: new Date(1000) }), changed: (now) => ({ ...now, d: new Date(2000) }), read: (st) => String((st as { d?: Date } | null)?.d?.getTime()) },
  BigInt: { initial: () => ({ n: 1n }), changed: (now) => ({ ...now, n: 2n }), read: (st) => String((st as { n?: bigint } | null)?.n) },
  cycle: {
    initial: () => {
      const o: Record<string, unknown> = { k: 1 };
      o.self = o;
      return o;
    },
    changed: (now) => {
      const o: Record<string, unknown> = { ...now, k: 2 };
      o.self = o;
      return o;
    },
    read: (st) => `${String((st as { k?: number } | null)?.k)}/${String((st as { self?: unknown } | null)?.self === st)}`,
  },
};
const markOn = (state: unknown) => typeof state === 'object' && state !== null && 'puSheetStep' in state;

test('history: whatever the app’s state holds (a BigInt, a cycle, a Map, a Set, a Date), the sheet opens with its step, and closed untouched the step is taken back', async () => {
  await settled();
  for (const [kind, k] of Object.entries(KINDS)) {
    const hist = fakeHistory();
    dom.history.replaceState(k.initial(), '', '/page');
    const before = k.read(hist.state);
    const mine = dom.history.state; // the object the app was handed
    const m = mount(h(One, { open: true }));
    assert.ok(dom.document.querySelector('.pu-sheet[data-modal]'), `${kind}: the sheet opened`);
    assert.equal(hist.at, 1, `${kind}: its step`);
    assert.ok(markOn(hist.state), `${kind}: marked`);
    assert.equal(markOn(mine), false, `${kind}: the object the app holds is left as it was`);
    m.render(h(One, { open: false }));
    await settled();
    assert.equal(hist.backs, 1, `${kind}: taken back`);
    assert.equal(hist.at, 0, kind);
    assert.equal(k.read(hist.state), before, `${kind}: the app’s state as it was`);
    assert.equal(markOn(hist.state), false, kind);
    m.unmount();
    hist.restore();
  }
});

test('history: the app changes its state while the sheet is open (a BigInt, a cycle, a Map, a Set, a Date): nothing is taken back and the change stays', async () => {
  await settled();
  for (const [kind, k] of Object.entries(KINDS)) {
    const hist = fakeHistory();
    dom.history.replaceState(k.initial(), '', '/page');
    const m = mount(h(One, { open: true }));
    dom.history.replaceState(k.changed(dom.history.state as Record<string, unknown>), '', dom.location.href);
    const changed = k.read(hist.state);
    m.render(h(One, { open: false }));
    await settled();
    assert.equal(hist.backs, 0, `${kind}: nothing taken back`);
    assert.equal(k.read(hist.state), changed, `${kind}: the app’s change stays`);
    assert.equal(markOn(hist.state), false, `${kind}: our mark goes`);
    m.unmount();
    hist.restore();
  }
});

test('history: the app sets an equal copy of its state, or goes away and back onto our step: plain data is compared and the step is taken back', async () => {
  await settled();
  const hist = fakeHistory();
  dom.history.replaceState({ page: 1, list: [1, { z: 2 }] }, '', '/page');
  const m = mount(h(One, { open: true }));
  dom.history.replaceState({ ...(dom.history.state as object) }, '', dom.location.href);
  m.render(h(One, { open: false }));
  await settled();
  assert.equal(hist.backs, 1, 'an equal copy: taken back');
  assert.equal(JSON.stringify(hist.state), '{"page":1,"list":[1,{"z":2}]}');
  m.unmount();
  hist.restore();
  await settled();
  const trip = fakeHistory();
  const n = mount(h(One, { open: true }));
  dom.history.pushState({ app: 'tmp' }, '', '/page?tmp');
  trip.go(-1); // back onto our step: the browser hands back a new copy of its state
  await settled();
  assert.ok(dom.document.querySelector('.pu-sheet[data-modal]'), 'still open on our step');
  n.render(h(One, { open: false }));
  await settled();
  assert.equal(trip.backs, 1, 'after a trip: taken back');
  assert.equal(trip.at, 0);
  n.unmount();
  trip.restore();
});

test('history: after a trip away and back, a state that cannot be compared (a cycle, a Map) counts as touched: nothing is taken back, nothing throws', async () => {
  await settled();
  for (const kind of ['cycle', 'Map'] as const) {
    const hist = fakeHistory();
    dom.history.replaceState(KINDS[kind]!.initial(), '', '/page');
    const m = mount(h(One, { open: true }));
    dom.history.pushState({ app: 'tmp' }, '', '/page?tmp');
    hist.go(-1);
    await settled();
    m.render(h(One, { open: false }));
    await settled();
    assert.equal(hist.backs, 0, `${kind}: not taken back`);
    assert.equal(markOn(hist.state), false, `${kind}: our mark goes`);
    assert.equal(KINDS[kind]!.read(hist.state), KINDS[kind]!.read(KINDS[kind]!.initial()), `${kind}: the app’s state stays`);
    m.unmount();
    hist.restore();
  }
});

/** Opens a sheet (its own owner) on a page scrolled to the top, scrolls the page to (40, 600) while it is open, closes
 *  it by `close`, and says where the page ended. */
async function scrollOver(mode: ScrollRestoration, close: (hist: ReturnType<typeof fakeHistory>) => unknown, options: { restore?: 'before' } = {}) {
  await settled();
  const hist = fakeHistory(options);
  dom.history.scrollRestoration = mode;
  const m = mount(h(Sheet, { modal: true, closable: true, title: 'One', defaultDetent: 'half', children: h('button', { id: 'in-one' }, '1') }));
  dom.scrollTo(40, 600);
  await close(hist);
  await settled();
  await frame(); // frames go on after the popstate, as in a browser
  await frame();
  const out = { at: `${dom.scrollX},${dom.scrollY}`, mode: dom.history.scrollRestoration, writes: hist.modeWrites, backs: hist.backs, step: hist.at, open: openSheets() > 0 };
  m.unmount();
  hist.restore();
  return out;
}
const esc = () => typeKey(dom.document.activeElement ?? dom.document.body, 'Escape');
/** Modal sheets open, not closing. */
const openSheets = () => dom.document.querySelectorAll('.pu-sheet-layer:not([data-closing]) .pu-sheet[data-modal]').length;

test('history: our own step back leaves the page where it stands, and its scroll handling as the app set it', async () => {
  for (const mode of ['auto', 'manual'] as const) {
    const out = await scrollOver(mode, esc);
    assert.equal(out.open, false, `${mode}: Esc closed it`);
    assert.equal(out.backs, 1, mode);
    assert.equal(out.step, 0, mode);
    assert.equal(out.at, '40,600', `${mode}: the page stays where it was`);
    assert.equal(out.mode, mode, `${mode}: the app’s scroll handling`);
    assert.equal(out.writes, 1, `${mode}: only the app ever set it`);
  }
  const early = await scrollOver('auto', esc, { restore: 'before' });
  assert.equal(early.at, '40,600', 'a browser that restores before popstate: put back too');
});

test('history: where the app keeps its scroll itself (manual), a move it makes on popstate is its own and stays', async () => {
  const out = await scrollOver('manual', () => {
    dom.addEventListener('popstate', () => dom.scrollTo(0, 100), { once: true });
    esc();
  });
  assert.equal(out.backs, 1);
  assert.equal(out.at, '0,100');
});

test('history: the page is put back once the popstate’s task is over, without waiting for a frame', async () => {
  await settled();
  // The timers are the test's own (mocked) and move a millisecond at a time, in the order a browser runs them: the
  // step back is taken, its popstate comes 40 ms later, and the put-back's timeout after that task. No frame runs.
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const hist = fakeHistory();
    const m = mount(h(One, { open: true }));
    dom.scrollTo(40, 600);
    m.render(h(One, { open: false }));
    for (let ms = 0; ms < 80; ms += 1) act(() => mock.timers.tick(1));
    assert.equal(hist.backs, 1);
    assert.equal(`${dom.scrollX},${dom.scrollY}`, '40,600');
    m.unmount();
    hist.restore();
  } finally {
    mock.timers.reset();
  }
});

test('history: a frame that comes before the timeout already finds the page put back: it is never painted at the old place', async () => {
  await settled();
  const hist = fakeHistory();
  const m = mount(h(Sheet, { modal: true, closable: true, title: 'One', defaultDetent: 'half', children: 'one' }));
  dom.scrollTo(40, 600);
  hist.pressBack(); // popstate, then the browser puts back the old scroll, in one task
  let painted = '';
  dom.requestAnimationFrame(() => (painted = `${dom.scrollX},${dom.scrollY}`)); // in the same frame, after ours
  await frame();
  assert.equal(painted, '40,600');
  m.unmount();
  hist.restore();
});

/** A page whose root scrolls smoothly by its stylesheet; returns the way to take it away. */
function smoothPage() {
  const sheet = dom.document.createElement('style');
  sheet.textContent = 'html { scroll-behavior: smooth }';
  dom.document.head.append(sheet);
  return () => sheet.remove();
}
const rootStyle = () => {
  const root = dom.document.documentElement;
  return `${root.style.getPropertyValue('scroll-behavior')}|${root.style.getPropertyPriority('scroll-behavior')}|${(root.getAttribute('style') ?? '').includes('scroll-behavior') ? 'in the attribute' : 'not in the attribute'}`;
};

test('history: on a page that scrolls smoothly, our step back and the system’s Back keep the page where it stands, and the root’s style is put back as it was', async () => {
  const plain = smoothPage();
  for (const [way, close] of [['Esc', esc], ['the system’s Back', (hist: ReturnType<typeof fakeHistory>) => hist.pressBack()]] as const) {
    const out = await scrollOver('auto', close);
    assert.equal(out.open, false, way);
    assert.equal(out.at, '40,600', `${way}: no glide back to the old place`);
    assert.equal(rootStyle(), '||not in the attribute', `${way}: the root has no inline style, as before`);
    assert.equal(dom.getComputedStyle(dom.document.documentElement).scrollBehavior, 'smooth', way);
  }
  plain();
});

test('history: on a smooth page the root’s inline scroll-behavior is ‘auto’ only from the popstate to two frames later, and put back exactly', async () => {
  const plain = smoothPage();
  const root = dom.document.documentElement;
  for (const [value, priority] of [['', ''], ['smooth', ''], ['smooth', 'important']] as const) {
    await settled();
    if (value) root.style.setProperty('scroll-behavior', value, priority);
    const before = rootStyle();
    const hist = fakeHistory();
    const m = mount(h(Sheet, { modal: true, closable: true, title: 'One', defaultDetent: 'half', children: 'one' }));
    dom.scrollTo(40, 600);
    hist.pressBack();
    assert.equal(root.style.getPropertyValue('scroll-behavior'), 'auto', `${value || 'none'}: ours while the browser puts back`);
    await frame();
    await frame();
    assert.equal(rootStyle(), before, `${value || 'none'} ${priority}: put back exactly`);
    assert.equal(`${dom.scrollX},${dom.scrollY}`, '40,600');
    m.unmount();
    hist.restore();
    root.removeAttribute('style');
  }
  plain();
});

test('history: a scroll-behavior the application writes on the root while ours stands there is its own, and stays', async () => {
  const plain = smoothPage();
  const root = dom.document.documentElement;
  try {
    for (const [value, priority] of [['smooth', ''], ['auto', ''], ['smooth', 'important']] as const) {
      await settled();
      const hist = fakeHistory();
      const m = mount(h(Sheet, { modal: true, closable: true, title: 'One', defaultDetent: 'half', children: 'one' }));
      try {
        dom.scrollTo(40, 600);
        hist.pressBack();
        assert.equal(rootStyle(), 'auto|important|in the attribute', 'ours while the browser puts back');
        root.style.setProperty('scroll-behavior', value, priority); // the application's, within the two frames
        await frame();
        await frame();
        await wait(1100);
        assert.equal(rootStyle(), `${value}|${priority}|in the attribute`, `${value} ${priority || 'plain'}: the application’s, not overwritten`);
      } finally {
        m.unmount();
        hist.restore();
        root.removeAttribute('style');
      }
    }
  } finally {
    plain();
  }
});

test('history: the root’s style is never left behind: two put-backs at once, an unmount before the popstate, a popstate that never comes, a page that keeps its scroll itself', async () => {
  const plain = smoothPage();
  const root = dom.document.documentElement;
  await settled();
  // Two sheets: the system's Back twice before a frame.
  let hist = fakeHistory();
  function Owner() {
    const [a, setA] = useState(true);
    const [b, setB] = useState(true);
    return h(Two, { a, b, onA: (d) => setA(d !== 'closed'), onB: (d) => setB(d !== 'closed') });
  }
  const m = mount(h(Owner));
  dom.scrollTo(40, 600);
  hist.pressBack();
  hist.pressBack();
  assert.equal(openSheets(), 0, 'both closed');
  await settled();
  await frame();
  await frame();
  assert.equal(rootStyle(), '||not in the attribute', 'two at once: put back');
  assert.equal(`${dom.scrollX},${dom.scrollY}`, '40,600');
  m.unmount();
  hist.restore();
  await settled();
  // Unmounted while our step back is on its way.
  hist = fakeHistory();
  const n = mount(h(Sheet, { modal: true, closable: true, title: 'One', defaultDetent: 'half', children: 'one' }));
  dom.scrollTo(40, 600);
  esc();
  await wait(5);
  n.unmount();
  await settled();
  await frame();
  await frame();
  assert.equal(hist.backs, 1);
  assert.equal(rootStyle(), '||not in the attribute', 'unmounted: put back');
  assert.equal(`${dom.scrollX},${dom.scrollY}`, '40,600');
  hist.restore();
  await settled();
  // A popstate that never comes: the style is never taken.
  hist = fakeHistory({ drop: true });
  const k = mount(h(Sheet, { modal: true, closable: true, title: 'One', defaultDetent: 'half', children: 'one' }));
  esc();
  await wait(5);
  assert.equal(rootStyle(), '||not in the attribute', 'no popstate: untouched');
  await wait(1100);
  assert.equal(rootStyle(), '||not in the attribute', 'the wait over: untouched');
  k.unmount();
  hist.restore();
  // The page keeps its scroll itself (manual): the browser glides nowhere, the style is not touched.
  const out = await scrollOver('manual', (hb) => {
    hb.pressBack();
    assert.equal(rootStyle(), '||not in the attribute', 'manual: untouched');
  });
  assert.equal(out.at, '40,600');
  plain();
  // A page that does not scroll smoothly: the style is not touched either.
  const still = await scrollOver('auto', (hb) => {
    hb.pressBack();
    assert.equal(rootStyle(), '||not in the attribute', 'not smooth: untouched');
  });
  assert.equal(still.at, '40,600');
});

test('history: Back pressed by the system keeps the page where it stands; with two sheets open, and then Esc on the other', async () => {
  for (const mode of ['auto', 'manual'] as const) {
    const one = await scrollOver(mode, (hist) => hist.pressBack());
    assert.equal(one.open, false, `${mode}: Back closed it`);
    assert.equal(one.backs, 0, mode);
    assert.equal(one.at, '40,600', mode);
    assert.equal(one.mode, mode);
    assert.equal(one.writes, 1);
  }
  await settled();
  const hist = fakeHistory();
  function Owner() {
    const [a, setA] = useState(true);
    const [b, setB] = useState(true);
    return h(Two, { a, b, onA: (d) => setA(d !== 'closed'), onB: (d) => setB(d !== 'closed') });
  }
  const m = mount(h(Owner));
  dom.scrollTo(40, 600);
  hist.pressBack();
  await settled();
  assert.equal(openSheets(), 1, 'Back closed B');
  assert.equal(hist.at, 1, 'A keeps a step');
  assert.equal(`${dom.scrollX},${dom.scrollY}`, '40,600', 'two sheets: the page stays');
  esc();
  await settled();
  assert.equal(openSheets(), 0, 'Esc closed A');
  assert.equal(hist.at, 0);
  assert.equal(`${dom.scrollX},${dom.scrollY}`, '40,600', 'then the other closed: the page stays');
  assert.equal(dom.history.scrollRestoration, 'auto');
  assert.equal(hist.modeWrites, 0);
  m.unmount();
  hist.restore();
});

test('history: a sheet opened while our step back waits for a popstate that never comes takes its step when the wait ends', async () => {
  await settled();
  const hist = fakeHistory({ drop: true });
  let closed = 0;
  const one = (open: boolean) => h(One, { open, onDetent: (d) => (closed += d === 'closed' ? 1 : 0) });
  const m = mount(one(true));
  m.render(one(false));
  await wait(5); // our step back has begun, and its popstate will not come
  assert.equal(hist.backs, 1);
  m.render(one(true));
  assert.equal(hist.at, 1, 'no second step while ours is on its way');
  await wait(1100);
  assert.equal(hist.at, 2, 'the wait over: the open sheet has its step');
  assert.ok(markOn(hist.state));
  hist.answer();
  hist.pressBack();
  await settled();
  assert.equal(closed, 1, 'Back closes it');
  m.unmount();
  hist.restore();
});

test('history: two steps of one load are not taken for each other: Back onto the first, at the same address, closes the sheet of the second', async () => {
  await settled();
  const hist = fakeHistory();
  const m = mount(h(One, { open: true }));
  dom.history.pushState({ page: 2 }, '', '/page'); // the app's own entry, at the same address
  m.render(h(One, { open: false }));
  await settled();
  assert.equal(hist.backs, 0, 'the app moved on: nothing taken back');
  let closed = 0;
  const n = mount(h(Sheet, { modal: true, closable: true, title: 'Two', defaultDetent: 'half', onDetent: (d: Detent | 'closed') => (closed += d === 'closed' ? 1 : 0), children: 'two' }));
  assert.equal(hist.at, 3);
  hist.go(-2); // onto the first sheet's step, left behind, at the same address
  await settled();
  assert.equal(closed, 1, 'not taken for the step we stand on: Back closed the sheet');
  assert.equal(markOn(hist.state), false, 'and the old step is cleaned');
  n.unmount();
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
