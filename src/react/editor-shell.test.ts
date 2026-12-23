// EditorShell: its form and folds by its own box (the fold table worked out from the panels it holds), the foot's
// fold by height, the bar form and the phone's, its keys, F6, only the picture, its landmarks, and a server render that
// the browser takes over without a difference.
import { dom } from './dom.test-helper.ts';
import { cleanup, mount, wait } from './render.test-helper.ts';
import { same } from './safe-assert.test-helper.ts';
import { fakeResize, measure } from './frame.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, Profiler, useEffect, useState, type ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { hydrateRoot } from 'react-dom/client';
import { EditorShell, useEditorShell, type EditorShellProps } from './editor-shell.ts';
import { Panel } from './panel.ts';
import { Layers, type LayersProps } from './layer-tree.ts';
import { TextIcon } from '../icons/icons.ts';
import { STORE_PREFIX } from './panel-group.ts';

let undo: (() => void)[] = [];
afterEach(() => {
  cleanup();
  for (const fn of undo.reverse()) fn();
  undo = [];
  dom.localStorage.clear();
  dom.document.documentElement.removeAttribute('data-os');
});

/** The shell's box, and its two groups' boxes as the shell's padding (8 a side), its bar (40) and a gap (8) leave them. */
function boxAt(width: number, height = 900): void {
  undo.push(measure('pu-shell', width, height));
  undo.push(measure('pu-shell__middle', width - 16, height - 64));
  undo.push(measure('pu-shell__body', width - 16, height - 64));
}

let pictures = 0;
function Picture(): ReactNode {
  pictures += 1;
  return h('div', { id: 'art' }, h('button', { type: 'button', id: 'in-picture' }, 'art'));
}

function Bar(): ReactNode {
  const shell = useEditorShell();
  return h(
    'div',
    { role: 'toolbar', 'aria-label': 'Tools', 'data-form': shell.form },
    h('button', { type: 'button', id: 'bar-button' }, 'Menu'),
    h('button', { type: 'button', id: 'show-layers', onClick: () => shell.fold('layers', !shell.folded('layers')) }, 'Layers'),
  );
}

const panels = {
  start: h(Panel, { id: 'layers', title: 'Layers', dock: { side: 'start', min: 200, max: 360, rest: 240 }, children: h('button', { type: 'button', id: 'layer-row' }, 'Title') }),
  end: h(Panel, { id: 'inspector', title: 'Inspector', dock: { side: 'end', min: 240, max: 400, rest: 264 }, children: h('input', { id: 'field', 'aria-label': 'Name' }) }),
  bottom: h(Panel, { id: 'timeline', title: 'Timeline', dock: { side: 'end', min: 136, max: 600, rest: 256 }, children: h('button', { type: 'button', id: 'play' }, 'Play') }),
};

function shell(width: number, height = 900, props: Partial<EditorShellProps> = {}) {
  boxAt(width, height);
  let commits = 0;
  const m = mount(
    h(Profiler, { id: 's', onRender: () => (commits += 1) }, h(EditorShell, { bar: h(Bar), ...panels, ...props, children: h(Picture) })),
  );
  return { m, commits: () => commits };
}

const root = () => dom.document.querySelector<HTMLElement>('.pu-shell')!;
const dock = (id: string) => dom.document.getElementById(id)?.closest<HTMLElement>('.pu-dock') ?? null;
const state = (id: string): string => {
  const d = dock(id);
  if (!d) return 'gone';
  return d.hasAttribute('data-folded') ? 'rail' : d.style.getPropertyValue('--pu-dock-size');
};
const row = () => [root().dataset.form, state('layers'), state('inspector'), state('timeline')].join(' ');

test('the fold table, by the shell’s own width, worked out from the panels it holds', () => {
  const at = (width: number) => {
    cleanup();
    for (const fn of undo.reverse()) fn();
    undo = [];
    shell(width);
    return row();
  };
  assert.equal(at(1440), 'desk 240px 264px 256px');
  assert.equal(at(1096), 'desk 240px 264px 256px');
  assert.equal(at(1095), 'desk 200px 240px 256px');
  assert.equal(at(1032), 'desk 200px 240px 256px');
  assert.equal(at(1031), 'desk rail 264px 256px');
  assert.equal(at(896), 'desk rail 264px 256px');
  assert.equal(at(895), 'desk rail rail rail');
  assert.equal(at(760), 'desk rail rail rail');
  assert.equal(at(672), 'desk rail rail rail');
  assert.equal(at(671), 'bar gone rail rail');
  assert.equal(at(640), 'bar gone rail rail');
  assert.equal(at(639), 'phone gone gone gone');
});

test('the dock folds under 552 px tall, and is at its least from there', () => {
  shell(1440, 553);
  assert.equal(state('timeline'), '136px');
  cleanup();
  shell(1440, 552);
  assert.equal(state('timeline'), '136px');
  cleanup();
  shell(1440, 551);
  assert.equal(state('timeline'), 'rail');
});

test('it measures its box as laid out: drawn at half its size in a page, it folds as at its own width', () => {
  shell(1440);
  cleanup();
  boxAt(1440);
  const rect = dom.HTMLElement.prototype.getBoundingClientRect;
  dom.HTMLElement.prototype.getBoundingClientRect = function (this: HTMLElement) {
    const r = rect.call(this);
    return this.classList.contains('pu-shell') ? ({ ...r, width: r.width / 2, height: r.height / 2 } as DOMRect) : r;
  };
  try {
    mount(h(EditorShell, { bar: h(Bar), ...panels, children: h(Picture) }));
    assert.equal(row(), 'desk 240px 264px 256px');
  } finally {
    dom.HTMLElement.prototype.getBoundingClientRect = rect;
  }
});

test('a resize inside a state renders nothing; the picture stays mounted whatever the form', () => {
  const resize = fakeResize();
  undo.push(resize.undo);
  const { commits } = shell(1300);
  const art = dom.document.getElementById('art');
  const before = commits();
  pictures = 0;
  boxAt(1299);
  resize.fire();
  boxAt(1200);
  resize.fire();
  assert.equal(commits(), before);
  boxAt(600);
  resize.fire();
  assert.equal(root().dataset.form, 'phone');
  same(dom.document.getElementById('art'), art, 'the same picture, not a new one');
  boxAt(1300);
  resize.fire();
  same(dom.document.getElementById('art'), art);
  assert.equal(pictures, 0, 'and it never rendered again');
});

test('landmarks: the shell, its bar, the picture and each panel are named regions; a region left out is not drawn', () => {
  shell(1440, 900, { label: 'Spring launch' });
  assert.equal(root().getAttribute('role'), 'region');
  assert.equal(root().getAttribute('aria-label'), 'Spring launch');
  assert.equal(dom.document.querySelector('.pu-shell__bar')?.getAttribute('aria-label'), 'Bar');
  const picture = dom.document.querySelector('.pu-shell__picture')!;
  assert.equal(picture.getAttribute('role'), 'region');
  assert.equal(picture.getAttribute('aria-label'), 'Picture');
  for (const id of ['layers', 'inspector', 'timeline']) assert.equal(dom.document.getElementById(id)?.tagName, 'SECTION');
  cleanup();
  shell(1440, 900, { bar: undefined, start: null, bottom: null });
  assert.ok(dom.document.querySelector('.pu-shell__bar') === null);
  assert.ok(dock('layers') === null && dock('timeline') === null);
  assert.ok(dock('inspector'));
  assert.equal(root().getAttribute('aria-label'), 'Editor');
});

function press(key: string, more: { altKey?: boolean; metaKey?: boolean; shiftKey?: boolean; code?: string } = {}, target: Element = dom.document.body): KeyboardEvent {
  const event = new dom.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...more });
  act(() => {
    target.dispatchEvent(event);
  });
  return event;
}

test('⌥ ⌘ 1, 2 and 3 fold and open the start, end and foot (⌥ changes the character a Mac types); opening puts the keyboard there', async () => {
  dom.document.documentElement.setAttribute('data-os', 'mac');
  shell(1440);
  const k = (n: string) => press('¡', { altKey: true, metaKey: true, code: `Digit${n}` });
  k('1');
  assert.equal(state('layers'), 'rail');
  assert.equal(dom.document.querySelector('[data-pop-ui-announcer]')?.textContent, 'Layers folded');
  k('1');
  assert.equal(state('layers'), '240px');
  await act(async () => new Promise<void>((r) => dom.requestAnimationFrame(() => r())));
  assert.ok(dom.document.getElementById('layers')?.contains(dom.document.activeElement), 'the keyboard is in the layers');
  k('2');
  k('3');
  assert.equal(state('inspector'), 'rail');
  assert.equal(state('timeline'), 'rail');
  // None fires while a field has focus.
  k('2');
  const field = dom.document.getElementById('field')!;
  act(() => field.focus());
  press('¡', { altKey: true, metaKey: true, code: 'Digit2' }, field);
  assert.equal(state('inspector'), '264px');
});

test('⌘ . leaves only the picture; Esc or ⌘ . brings everything back; keys={false} binds nothing; a key may be spelled anew', () => {
  dom.document.documentElement.setAttribute('data-os', 'mac');
  const { m } = shell(1440);
  press('.', { metaKey: true });
  assert.ok(root().hasAttribute('data-bare'));
  press('Escape');
  assert.ok(!root().hasAttribute('data-bare'));
  press('.', { metaKey: true });
  press('.', { metaKey: true });
  assert.ok(!root().hasAttribute('data-bare'));
  m.unmount();
  shell(1440, 900, { keys: false });
  press('.', { metaKey: true });
  assert.ok(!root().hasAttribute('data-bare'));
  cleanup();
  shell(1440, 900, { keys: { bare: '⇧ B' } });
  press('B', { shiftKey: true });
  assert.ok(root().hasAttribute('data-bare'));
});

test('a controlled bare: the shell asks, the consumer decides', () => {
  dom.document.documentElement.setAttribute('data-os', 'mac');
  const asked: boolean[] = [];
  shell(1440, 900, { bare: false, onBare: (b) => asked.push(b) });
  press('.', { metaKey: true });
  assert.deepEqual(asked, [true]);
  assert.ok(!root().hasAttribute('data-bare'));
});

test('F6 walks the regions in order (bar, start, picture, end, dock) and ⇧ F6 back; a folded panel is reached by its rail', () => {
  shell(1440);
  const where = (): string => {
    const at = dom.document.activeElement as HTMLElement;
    return at.closest('.pu-shell__bar') ? 'bar' : (at.closest('.pu-dock')?.querySelector('[data-pu-panel]')?.id ?? (at.closest('.pu-shell__picture') ? 'picture' : 'none'));
  };
  const seen: string[] = [];
  for (let i = 0; i < 6; i += 1) {
    press('F6');
    seen.push(where());
  }
  assert.deepEqual(seen, ['bar', 'layers', 'picture', 'inspector', 'timeline', 'bar']);
  press('F6', { shiftKey: true });
  assert.equal(where(), 'timeline');
  // Fold the layers: F6 lands on its rail's first button.
  act(() => (dom.document.querySelector('#layers .pu-panel__fold button') as HTMLButtonElement).click());
  act(() => (dom.document.getElementById('bar-button') as HTMLButtonElement).focus());
  press('F6');
  assert.equal(dom.document.activeElement?.getAttribute('aria-label'), 'Open the layers');
});

test('under 640 px the phone’s strips with the safe areas; the panels are left to the consumer’s sheets; phone={false} keeps the desk', () => {
  const tabs = h('div', { id: 'tabs' }, 'tabs');
  shell(600, 900, { phone: { bar: h('div', { id: 'phone-bar' }), strip: h('div', { id: 'strip' }), rail: h('div', { id: 'tools' }), tabs, sheet: h('div', { id: 'sheet' }) } });
  assert.equal(root().dataset.form, 'phone');
  assert.ok(dom.document.querySelector('.pu-shell__bar #phone-bar'));
  assert.ok(dom.document.querySelector('.pu-shell__strip #strip'));
  assert.ok(dom.document.querySelector('.pu-shell__rail #tools'));
  assert.ok(dom.document.querySelector('.pu-shell__tabs #tabs'));
  assert.ok(root().hasAttribute('data-sheet'), 'a sheet is open: the tool rail hides under it');
  assert.ok(dock('layers') === null);
  cleanup();
  shell(600, 900, { phone: false });
  assert.equal(root().dataset.form, 'bar');
});

test('under a finger: under 500 px tall the phone’s form too, turned (the tool rail not drawn); an iPad’s width keeps the desk', () => {
  const before = dom.matchMedia;
  Object.defineProperty(dom, 'matchMedia', {
    configurable: true,
    value: (q: string) => ({ matches: q.includes('coarse'), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }),
  });
  try {
    shell(844, 390, { phone: { bar: null, rail: h('div', { id: 'tools' }), tabs: h('div') } });
    assert.equal(root().dataset.form, 'phone');
    assert.ok(root().hasAttribute('data-turned'));
    assert.ok(dom.document.getElementById('tools') === null);
    cleanup();
    shell(1024, 768);
    assert.equal(root().dataset.form, 'desk');
  } finally {
    Object.defineProperty(dom, 'matchMedia', { configurable: true, value: before });
  }
});

test('the bar form: the start panel leaves the row and opens over the picture from the bar; Esc closes it and gives focus back', () => {
  shell(660);
  assert.equal(root().dataset.form, 'bar');
  assert.equal(dom.document.querySelector('[data-form]')?.getAttribute('data-form'), 'bar', 'the bar knows the form');
  const button = dom.document.getElementById('show-layers') as HTMLButtonElement;
  act(() => button.focus());
  act(() => button.click());
  const float = dom.document.querySelector('.pu-shell__float')!;
  assert.ok(float, 'drawn');
  assert.ok(float.querySelector('#layers'), 'the layers in it');
  assert.ok(float.contains(dom.document.activeElement), `focus moves in (${dom.document.activeElement?.outerHTML.slice(0, 80)})`);
  // Focus from the keyboard shows the fold button's tooltip: the first Esc is the tooltip's, the next the panel's.
  press('Escape', {}, dom.document.activeElement!);
  if (dom.document.querySelector('.pu-shell__float')) press('Escape', {}, dom.document.activeElement!);
  assert.ok(dom.document.querySelector('.pu-shell__float') === null);
  same(dom.document.activeElement, button);
});

test('the bar form: a field that takes the keyboard as the panel opens keeps it (a find, a name), else the first control has it; closed, what had it before', async () => {
  dom.document.documentElement.setAttribute('data-os', 'mac');
  boxAt(660);
  /** An application's button opens its layers and asks something of them in the same act. */
  let ask = (): void => undefined;
  const Opens = () => {
    const { fold } = useEditorShell();
    return h('button', { type: 'button', id: 'opens', onClick: () => (ask(), fold('layers', false)) });
  };
  const App = (props: { asks: Partial<LayersProps> }) => {
    const [asked, setAsked] = useState<Partial<LayersProps>>({});
    ask = () => setAsked(props.asks);
    const layers = h(Layers, { nodes: [{ id: 'a', kind: 't', name: 'Shape' }], kinds: { t: { name: 'Text', icon: TextIcon, hue: 1 } }, selected: ['a'], onSelect: () => undefined, onRename: () => undefined, ...asked });
    return h(EditorShell, { bar: h(Bar), ...panels, start: h(Panel, { id: 'layers', title: 'Layers', dock: { side: 'start', min: 200, max: 360, rest: 240 }, children: layers }), children: h(Opens) });
  };
  const float = () => dom.document.querySelector<HTMLElement>('.pu-shell__float');
  for (const [asks, has] of [[{ finding: true }, '.pu-layers__input'], [{ renaming: 'a' }, '.pu-layerrow__field'], [{}, 'button']] as const) {
    const m = mount(h(App, { asks }));
    const button = dom.document.getElementById('opens')!;
    act(() => button.focus());
    for (const by of ['the application', '⌥ ⌘ 1']) {
      if (by === '⌥ ⌘ 1') press('¡', { altKey: true, metaKey: true, code: 'Digit1' }, button);
      else act(() => button.click());
      await act(async () => new Promise<void>((r) => dom.requestAnimationFrame(() => r())));
      const on = dom.document.activeElement!;
      assert.ok(float()?.contains(on) && on.matches(has), `${by}: ${has}, not ${on.outerHTML.slice(0, 80)}`);
      act(() => float()!.querySelector('button')!.focus());
      // The first Esc may be a tooltip's.
      for (let i = 0; i < 2 && float(); i += 1) press('Escape', {}, dom.document.activeElement!);
      assert.ok(float() === null);
      same(dom.document.activeElement, button, `${by}: ${has}`);
    }
    m.unmount();
  }
});

test('a server render, then the browser takes it over with no difference', async () => {
  const tree = h(EditorShell, { bar: h(Bar), ...panels, storageKey: 'ssr', children: h(Picture) });
  const html = renderToString(tree);
  assert.match(html, /class="pu-shell"/);
  assert.match(html, /data-form="desk"/);
  boxAt(1440);
  const host = dom.document.createElement('div');
  host.innerHTML = html;
  dom.document.body.append(host);
  const errors: unknown[] = [];
  const error = console.error;
  console.error = (...args: unknown[]) => errors.push(args[0]);
  try {
    let r: ReturnType<typeof hydrateRoot> | null = null;
    act(() => {
      r = hydrateRoot(host, tree);
    });
    await wait(0);
    assert.equal(errors.length, 0, String(errors[0] ?? ''));
    act(() => r?.unmount());
  } finally {
    console.error = error;
    host.remove();
  }
});

// ------------------------------------------------------------------------------------------- the review's round

function Wrapped(): ReactNode {
  return h('div', { className: 'consumer' }, h(Panel, { id: 'layers', title: 'Layers', dock: { side: 'start', min: 200, max: 360, rest: 240 }, children: h('button', { type: 'button', id: 'layer-row' }, 'Title') }));
}

test('a wrapped start panel is docked: the fold table counts it, and ⌥ ⌘ 1 folds it', () => {
  dom.document.documentElement.setAttribute('data-os', 'mac');
  shell(1031, 900, { start: h(Wrapped) });
  assert.equal(row(), 'desk rail 264px 256px');
  press('¡', { altKey: true, metaKey: true, code: 'Digit1' });
  assert.equal(state('layers'), '240px');
  cleanup();
  for (const fn of undo.reverse()) fn();
  undo = [];
  shell(660, 900, { start: h(Wrapped) });
  assert.equal(root().dataset.form, 'bar', 'it leaves the row in the bar form');
});

test('the shell’s measure waits for an edge’s release: dragging, a resize decides nothing', () => {
  const resize = fakeResize();
  undo.push(resize.undo);
  shell(1440);
  root().setAttribute('data-dragging', '');
  boxAt(600);
  resize.fire();
  assert.equal(root().dataset.form, 'desk');
  root().removeAttribute('data-dragging');
  resize.fire();
  assert.equal(root().dataset.form, 'phone');
});

test('a padding of 0 is 0: the shell counts its room so', () => {
  const style = dom.getComputedStyle;
  Object.defineProperty(dom, 'getComputedStyle', {
    configurable: true,
    value: (el: Element) => {
      const real = style(el);
      return el.classList.contains('pu-shell') ? new Proxy(real, { get: (t, k) => (k === 'paddingLeft' || k === 'paddingRight' ? '0px' : Reflect.get(t, k)) }) : real;
    },
  });
  try {
    // 656 with both rails: the bar form under 672 with 8 px a side, the desk at 656 with none.
    shell(660);
    assert.equal(root().dataset.form, 'desk');
  } finally {
    Object.defineProperty(dom, 'getComputedStyle', { configurable: true, value: style });
  }
});

// ------------------------------------------------------------------------------------------- a start panel that comes late

/** The consumer's start panel, drawn once its data has come (`land()`); mounted anew, it waits again. */
let landing: (() => void) | null = null;
function LateLayers(): ReactNode {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    landing = () => setReady(true);
    return () => void (landing = null);
  }, []);
  return ready ? h(Panel, { id: 'layers', title: 'Layers', dock: { side: 'start', min: 200, max: 360, rest: 240 }, children: h('button', { type: 'button', id: 'layer-row' }, 'Title') }) : null;
}
const land = (): void => act(() => landing?.());

test('a late start panel keeps its kept width and fold across the bar form and back, waiting again for its data each time', async () => {
  for (const kept of [{ size: 300, folded: false }, { size: 300, folded: true }]) {
    dom.localStorage.setItem(`${STORE_PREFIX}cross:middle`, JSON.stringify({ step: 0, layout: { layers: kept } }));
    const resize = fakeResize();
    undo.push(resize.undo);
    shell(1440, 900, { start: h(LateLayers), storageKey: 'cross' });
    await wait(20);
    land();
    const was = kept.folded ? 'rail' : '300px';
    assert.equal(state('layers'), was, 'late, and kept');
    boxAt(660);
    resize.fire();
    assert.equal(root().dataset.form, 'bar');
    boxAt(1440);
    resize.fire();
    assert.equal(root().dataset.form, 'desk');
    await wait(20);
    land();
    assert.equal(state('layers'), was, 'back from the bar form, late again, and kept');
    cleanup();
    for (const fn of undo.reverse()) fn();
    undo = [];
    dom.localStorage.clear();
  }
});

test('two panels docked at one side are named in development', async () => {
  const warn = console.warn;
  const said: string[] = [];
  console.warn = (...args: unknown[]) => void said.push(String(args[0]));
  try {
    shell(1440, 900, { end: h(Panel, { id: 'second', title: 'Second', dock: { side: 'start', min: 200, max: 300, rest: 220 }, children: 'x' }) });
    await wait(5);
    assert.ok(said.some((w) => w.includes('"layers" and "second" both dock at the start side')), said.join(' / '));
  } finally {
    console.warn = warn;
  }
});

test('a change of form is drawn in the frame that made it: settled inside the observer’s report, watching the border box', () => {
  // A ResizeObserver that keeps what each observer watches, and how.
  const before = (dom as unknown as { ResizeObserver: unknown }).ResizeObserver;
  const all: { callback: () => void; watched: Map<Element, unknown> }[] = [];
  class Recording {
    entry: { callback: () => void; watched: Map<Element, unknown> };
    constructor(callback: () => void) {
      this.entry = { callback, watched: new Map() };
      all.push(this.entry);
    }
    observe(target: Element, options?: unknown): void {
      this.entry.watched.set(target, options);
    }
    unobserve(target: Element): void {
      this.entry.watched.delete(target);
    }
    disconnect(): void {
      this.entry.watched.clear();
    }
  }
  Object.defineProperty(dom, 'ResizeObserver', { configurable: true, writable: true, value: Recording });
  undo.push(() => Object.defineProperty(dom, 'ResizeObserver', { configurable: true, writable: true, value: before }));
  const { m } = shell(1000);
  const root = m.find('.pu-shell')!;
  assert.equal(root.getAttribute('data-form'), 'desk');
  const own = all.find((e) => [...e.watched.keys()].some((el) => el === root));
  assert.ok(own, 'the shell watches its own box');
  // The phone's form drops the shell's padding: its content box changes with its form, its border box does not.
  assert.equal((own!.watched.get(root) as { box?: string } | undefined)?.box, 'border-box');
  boxAt(600);
  let drawn: string | null = null;
  act(() => {
    own!.callback();
    // Read as the report ends, before anything else runs: the form the frame is painted with.
    drawn = root.getAttribute('data-form');
  });
  assert.equal(drawn, 'phone');
});
