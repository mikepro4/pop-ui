// Which keys a layer that has the keyboard to itself lets through, in the real ones, at a desk and under a finger: what is
// bound in it hears a press, once; what waits under it does not, whoever listens there and however; Esc and ⇥ are its own;
// and a key held beside others, and every release, is still the page's.
import { dom } from './dom.test-helper.ts';
import { cleanup, fire, hover, leave, mount, press } from './render.test-helper.ts';
import { type, type Press } from './typist.test-helper.ts';
import { afterEach, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useEffect, useRef, type ReactNode, type RefObject } from 'react';
import { Button } from './button.ts';
import { Dialog } from './dialog.ts';
import { LibraryBrowser } from './library-browser.ts';
import { Menu } from './menu.ts';
import { Popover } from './popover.ts';
import { Sheet } from './sheet.ts';
import { TextField } from './text-field.ts';
import { useHistory, type History } from './use-history.ts';
import { useKeys, type KeyBinding, type UseKeysOptions } from './use-keys.ts';
import { Value } from './value.ts';
import { ValueRow } from './value-row.ts';

const doc = dom.document;
let ran: string[] = [];
/** What has run or been heard since the last time of asking. */
const heard = (): string[] => ran.splice(0);
const says = (keys: string, name: string): KeyBinding => ({ keys, run: () => void ran.push(name) });

beforeEach(() => {
  ran = [];
  doc.documentElement.setAttribute('data-os', 'mac');
});
afterEach(() => {
  cleanup();
  fire(dom, new dom.Event('blur'));
});

const K: Press = ['', 'k', 'KeyK', 75];
const undo: Press = ['⌘', 'z', 'KeyZ', 90];
const redo: Press = ['⇧⌘', 'z', 'KeyZ', 90];

/** Bound in the layer and under it alike. */
const KEYS: readonly (readonly [keys: string, press: Press])[] = [
  ['K', K],
  ['⌫', ['', 'Backspace', 'Backspace']],
  ['⌘ D', ['⌘', 'd', 'KeyD', 68]],
  ['⌘ ↵', ['⌘', 'Enter', 'Enter']],
  ['↵', ['', 'Enter', 'Enter']],
  // These scroll a page where nothing takes them.
  ['Space', ['', ' ', 'Space']],
  ['↓', ['', 'ArrowDown', 'ArrowDown']],
  ['PgDn', ['', 'PageDown', 'PageDown']],
];
/** Bound there too, and the layer's. */
const ITS_OWN: typeof KEYS = [
  ['⇥', ['', 'Tab', 'Tab']],
  ['Esc', ['', 'Escape', 'Escape']],
];
const ALL = [...KEYS, ...ITS_OWN];

function Panel({ id, bind = ALL.map(([keys]) => says(keys, `${id} ${keys}`)), children, ...options }: { id: string; bind?: readonly KeyBinding[]; children?: ReactNode } & UseKeysOptions): ReactNode {
  const place = useRef<HTMLDivElement>(null);
  useKeys(bind, { place, ...options });
  return h('div', { ref: place, id }, h('div', { id: `${id}-ground`, tabIndex: 0 }), children);
}

/** The page that waits: a panel pressed last, keys at the window, and listeners of its own beside the package's. */
function Page({ children }: { children?: ReactNode }): ReactNode {
  useKeys(ALL.map(([keys]) => says(keys, `window ${keys}`)));
  useEffect(() => {
    const listen = (event: Event): void => void ran.push(`${event.type === 'keyup' ? '-' : ''}${(event as KeyboardEvent).key}`);
    for (const type of ['keydown', 'keyup']) dom.addEventListener(type, listen);
    return () => {
      for (const type of ['keydown', 'keyup']) dom.removeEventListener(type, listen);
    };
  }, []);
  return [h(Panel, { key: 'p', id: 'under' }), h('div', { key: 'o' }, children)];
}

type Layer = readonly [name: string, density: 'compact' | 'touch', draw: (children: ReactNode) => ReactNode];
const left = (): void => void ran.push('left');
const dialog = (children: ReactNode): ReactNode => h(Dialog, { open: true, title: 'Rename', onClose: left, children });
const popover = (children: ReactNode): ReactNode => h(Popover, { open: true, modal: true, label: 'Colour', trigger: h('button', { type: 'button' }, 'Colour'), onOpenChange: left, children });
const library = (form: 'window' | 'popover') => (children: ReactNode): ReactNode =>
  h(LibraryBrowser, { open: true, onOpenChange: left, form, kinds: [{ id: 'boxes', label: 'Boxes' }], kind: 'boxes', onKind: () => {}, items: [], renderPicture: () => null, onAdd: () => {}, foot: children });

const LAYERS: readonly Layer[] = [
  ['a dialog', 'compact', dialog],
  ['a dialog under a finger', 'touch', dialog],
  ['a modal sheet', 'touch', (children) => h(Sheet, { modal: true, closable: true, label: 'Layers', detents: ['full'], detent: 'full', onDetent: left, children })],
  ['a modal popover', 'compact', popover],
  ['a modal popover under a finger', 'touch', popover],
  ['the library over the window', 'compact', library('window')],
  ['the library beside its button', 'compact', library('popover')],
  ['the library under a finger', 'touch', library('window')],
];
const at = (selector: string): HTMLElement => {
  const element = doc.querySelector<HTMLElement>(selector)!;
  act(() => element.focus());
  return element;
};

for (const [name, density, draw] of LAYERS) {
  test(`${name}: a panel in it hears its keys, each press once, and nothing under it hears one`, () => {
    const page = (children?: ReactNode): ReactNode => h('div', { 'data-density': density }, h(Page, null, children));
    const m = mount(page());
    press(doc.querySelector('#under')!);
    for (const [keys, pressed] of KEYS) {
      type(doc.body, pressed);
      assert.deepEqual(heard(), [`under ${keys}`, pressed[1]], 'the page is alive');
    }
    m.render(page(draw(h(Panel, { id: 'inside' }))));
    const ground = at('#inside-ground');
    for (const [keys, pressed] of KEYS) {
      const { defaultPrevented } = type(ground, pressed);
      type(ground, pressed, { up: true });
      assert.deepEqual([heard(), defaultPrevented], [[`inside ${keys}`, `-${pressed[1]}`], true], keys);
    }
    m.render(page());
    type(doc.body, KEYS[0]![1]);
    assert.deepEqual(heard(), ['under K', 'k'], 'and with it gone the page hears again');
  });

  test(`${name}: what a panel in it took is asked of no part that draws the layer`, () => {
    const parent = (event: { key: string; defaultPrevented: boolean }): void => {
      if (!event.defaultPrevented) ran.push(`parent ${event.key}`);
    };
    mount(h('div', { 'data-density': density, onKeyDown: parent }, draw(h(Panel, { id: 'inside', bind: [says('K', 'inside K')] }))));
    type(at('#inside-ground'), K);
    assert.deepEqual(heard(), ['inside K']);
  });

  test(`${name}: Esc and ⇥ are its own, whatever is bound to them in it, and ↵ a button’s that has the keyboard; a key nothing is bound to stays in it`, () => {
    mount(h('div', { 'data-density': density }, h(Page, null, draw(h(Panel, { id: 'inside' }, h('button', { type: 'button', id: 'go' }))))));
    assert.ok(!type(at('#go'), ['', 'Enter', 'Enter']).defaultPrevented);
    const ground = at('#inside-ground');
    type(ground, ['', 'Tab', 'Tab']);
    type(ground, ['', 'j', 'KeyJ', 74]);
    assert.deepEqual(heard(), []);
    // The keyboard on the page itself, its panel pressed last: the page's own listeners are all that hears them.
    press(ground);
    type(doc.body, ['', 'Tab', 'Tab']);
    assert.deepEqual(heard(), ['Tab']);
    type(at('#inside-ground'), ['', 'Escape', 'Escape']);
    assert.deepEqual(heard(), ['left']);
  });

  test(`${name}: off a Mac ⌘ ↵ is Ctrl ↵, and goes to what is bound in it, from a button too`, () => {
    doc.documentElement.setAttribute('data-os', 'windows');
    mount(h('div', { 'data-density': density }, h(Page, null, draw(h(Panel, { id: 'inside' }, h(Button, { id: 'go', children: 'Go' }))))));
    for (const from of ['#inside-ground', '#go']) {
      type(at(from), ['Ctrl', 'Enter', 'Enter']);
      assert.deepEqual(heard(), ['inside ⌘ ↵'], from);
    }
  });

  test(`${name}: a key held beside others goes through it, and so does every release`, () => {
    mount(h('div', { 'data-density': density }, h(Page, null, draw(h(Panel, { id: 'inside' })))));
    const ground = at('#inside-ground');
    for (const [key, code] of [['Shift', 'ShiftLeft'], ['Control', 'ControlLeft'], ['Alt', 'AltLeft'], ['Meta', 'MetaLeft']] as const) type(ground, ['', key, code]);
    type(ground, ['', 'j', 'KeyJ', 74], { up: true });
    assert.deepEqual(heard(), ['Shift', 'Control', 'Alt', 'Meta', '-j']);
  });

  test(`${name}: ⌘ Z in it takes back what was done since it opened, ⇧ ⌘ Z brings it again, and what was done before it waits`, () => {
    let history!: History;
    const step = (label: string): void => act(() => void history.push({ label, undo: () => void ran.push(`-${label}`), redo: () => void ran.push(`+${label}`) }));
    function Editor({ children }: { children?: ReactNode }): ReactNode {
      history = useHistory({ keys: true });
      return h('div', { 'data-density': density }, children);
    }
    const m = mount(h(Editor));
    step('before');
    step('undone');
    type(doc.body, undo);
    m.render(h(Editor, null, draw(h(Panel, { id: 'inside' }))));
    const ground = at('#inside-ground');
    heard();
    for (const keys of [undo, redo]) assert.ok(!type(ground, keys).defaultPrevented);
    assert.deepEqual(heard(), []);
    step('in it');
    for (const keys of [undo, undo, redo, redo]) type(ground, keys);
    assert.deepEqual(heard(), ['-in it', '+in it']);
    m.render(h(Editor));
    for (const keys of [undo, undo]) type(doc.body, keys);
    assert.deepEqual(heard(), ['-in it', '-before']);
  });

  test(`${name}: K with the pointer over a row is that row’s in it, and never one’s that waits under it`, () => {
    const row = (id: string): ReactNode => h('div', { id }, h('div', { id: `${id}-ground`, tabIndex: 0 }), h(ValueRow, { label: 'Glow', value: 1, step: 0.1, resetValue: 1, onCommit: () => {}, onKey: () => void ran.push(id) }));
    const page = (children?: ReactNode): ReactNode => h('div', { 'data-density': density }, row('under'), h('div', null, children));
    const m = mount(page());
    hover(doc.querySelector('#under .pu-value-row')!);
    type(doc.body, K);
    m.render(page(draw(row('inside'))));
    const ground = at('#inside-ground');
    // The pointer has not moved since, and the row under it has not heard it leave.
    type(ground, K);
    assert.deepEqual(heard(), ['under']);
    hover(doc.querySelector('#inside .pu-value-row')!);
    type(ground, K);
    leave(doc.querySelector('#inside .pu-value-row')!);
    type(ground, K);
    assert.deepEqual(heard(), ['inside']);
  });
}

test('a question over a panel in a sheet: the sheet’s panel waits as the page does, and has its keys again as the question goes', () => {
  const page = (question?: ReactNode): ReactNode => h(Page, null, h(Sheet, { modal: true, label: 'Layers', detents: ['full'], detent: 'full', onDetent: left, children: [h(Panel, { key: 'p', id: 'sheet' }), h('div', { key: 'q' }, question)] }));
  const m = mount(page());
  const under = at('#sheet-ground');
  press(under);
  type(under, K);
  m.render(page(dialog(h(Panel, { id: 'question', bind: [says('K', 'question K')] }))));
  const over = at('#question-ground');
  type(over, K);
  assert.deepEqual(heard(), ['sheet K', 'question K']);
  // Bound in the sheet alone, where the last press was: not with the keyboard in the question, nor on the page itself.
  type(over, ['⌘', 'd', 'KeyD', 68]);
  act(() => over.blur());
  type(doc.body, ['⌘', 'd', 'KeyD', 68]);
  assert.deepEqual(heard(), ['d'], 'the page’s own listener');
  m.render(page());
  type(under, K);
  assert.deepEqual(heard(), ['sheet K']);
});

test('a popover that has the keyboard to itself in a sheet that has it too: a key passes two edges, and is asked for once', () => {
  const passes: KeyBinding = { keys: 'K', run: () => (ran.push('popover K'), false) };
  const inner = h(Popover, { open: true, modal: true, label: 'Colour', trigger: h('button', { type: 'button' }, 'Colour'), onOpenChange: left, children: h(Panel, { id: 'popover', bind: [passes] }) });
  mount(h(Page, null, h(Sheet, { modal: true, label: 'Layers', detents: ['full'], detent: 'full', onDetent: left, children: inner })));
  type(at('#popover-ground'), K);
  assert.deepEqual(heard(), ['popover K']);
});

test('what is opened from a dialog stands in it: a key pressed in a popover there is its panel’s, then the dialog’s, and never the page’s; in a menu it is nobody’s', () => {
  const page = (opened: ReactNode): ReactNode => h(Page, null, dialog(h(Panel, { id: 'dialog' }, opened)));
  const m = mount(page(h(Popover, { open: true, label: 'Colour', trigger: h('button', { type: 'button' }, 'Colour'), children: h(Panel, { id: 'popover', bind: [says('K', 'popover K')] }) })));
  const ground = at('#popover-ground');
  type(ground, K);
  type(ground, ['⌘', 'd', 'KeyD', 68]);
  type(ground, ['', 'j', 'KeyJ', 74]);
  assert.deepEqual(heard(), ['popover K', 'dialog ⌘ D']);
  m.render(page(h(Menu, { label: 'More', items: [{ id: 'a', label: 'Reset', onSelect: () => {} }], trigger: h('button', { type: 'button', id: 'more' }, 'More') as never })));
  press(doc.querySelector('#more')!);
  for (const keys of [K, ['⌘', 'd', 'KeyD', 68]] as const) type(doc.querySelector('[role="menu"]')!, keys);
  assert.deepEqual(heard(), []);
});

test('a sheet or a popover that is not modal keeps nothing: the page goes on hearing its keys in it', () => {
  const m = mount(h(Page, null, h(Sheet, { label: 'Layers', detents: ['full'], detent: 'full', children: h(Panel, { id: 'inside', bind: [] }) })));
  type(at('#inside-ground'), K);
  assert.deepEqual(heard(), ['window K', 'k']);
  m.render(h(Page, null, h(Popover, { open: true, label: 'Colour', trigger: h('button', { type: 'button' }, 'Colour'), children: h(Panel, { id: 'inside', bind: [] }) })));
  type(at('#inside-ground'), K);
  assert.deepEqual(heard(), ['window K', 'k']);
});

test('⌘ Z waits under an open menu too; a history bound to an element in a layer has all its steps there', () => {
  let history!: History;
  function Editor({ keys, children }: { keys: true | RefObject<HTMLElement | null>; children?: ReactNode }): ReactNode {
    history = useHistory({ keys });
    return h('div', null, children);
  }
  const step = (): void => act(() => void history.push({ label: 'Glow', undo: () => void ran.push('undone'), redo: () => {} }));
  const m = mount(h(Editor, { keys: true }));
  step();
  const items = [{ id: 'a', label: 'Reset', onSelect: () => {} }];
  m.render(h(Editor, { keys: true }, h(Menu, { label: 'More', items, trigger: h('button', { type: 'button', id: 'more' }, 'More') as never })));
  press(doc.querySelector('#more')!);
  type(doc.querySelector('[role="menu"]')!, undo);
  assert.deepEqual(heard(), []);
  // The step was done before the dialog opened: the page's keys leave it alone there, and those of the element do not.
  const place: RefObject<HTMLElement | null> = { current: null };
  for (const keys of [true, place] as const) {
    m.render(h(Editor, { keys }, dialog(h('div', { ref: place as RefObject<HTMLDivElement | null>, id: 'form', tabIndex: 0 }))));
    type(at('#form'), undo);
    assert.deepEqual(heard(), keys === true ? [] : ['undone']);
  }
});

test('⌘ Z in a question over a dialog leaves what was done in the dialog, which takes it back as the question goes', () => {
  let history!: History;
  function Editor({ children }: { children?: ReactNode }): ReactNode {
    history = useHistory({ keys: true });
    return children;
  }
  const page = (question?: ReactNode): ReactNode => h(Editor, null, dialog([h(Panel, { key: 'p', id: 'dialog' }), h('div', { key: 'q' }, question)]));
  const m = mount(page());
  act(() => void history.push({ label: 'Glow', undo: () => void ran.push('undone'), redo: () => {} }));
  m.render(page(dialog(h(Panel, { id: 'question' }))));
  type(at('#question-ground'), undo);
  assert.deepEqual(heard(), []);
  m.render(page());
  type(at('#dialog-ground'), undo);
  assert.deepEqual(heard(), ['undone']);
});

test('a key that something in a sheet answered by itself is still heard by a part that draws the sheet, and said to be answered', () => {
  const parent = (event: { key: string; defaultPrevented: boolean }): void => void ran.push(`parent ${event.key}${event.defaultPrevented ? ', answered' : ''}`);
  const part = h('div', { id: 'part', tabIndex: 0, onKeyDown: (event: { key: string; preventDefault(): void }) => event.key === 'k' && event.preventDefault() });
  mount(h('div', { onKeyDown: parent }, h(Sheet, { modal: true, label: 'Layers', detents: ['full'], detent: 'full', onDetent: left, children: part })));
  for (const keys of [K, ['', 'j', 'KeyJ', 74]] as const) type(at('#part'), keys);
  assert.deepEqual(heard(), ['parent k, answered', 'parent j']);
});

test('in a dialog as on the page: what has the keyboard answers first, a text keeps its letters, and a key held is one press until it comes up', () => {
  const bind: KeyBinding[] = [says('→', 'panel →'), says('K', 'panel K'), says('⌘ K', 'panel ⌘ K'), { keys: 'P', run: () => void ran.push('panel P'), release: () => void ran.push('panel P up') }];
  mount(h(Page, null, dialog(h(Panel, { id: 'dialog', bind }, [
    h(Value, { key: 'v', look: 'track', label: 'Glow', value: 1, min: 0, max: 2, step: 0.1, resetValue: 1, onInput: () => void ran.push('value →'), onCommit: () => {} }),
    h(TextField, { key: 't', label: 'Name', value: 'Spring', onCommit: () => {} }),
  ]))));
  type(at('[role="slider"]'), ['', 'ArrowRight', 'ArrowRight']);
  assert.deepEqual(heard(), ['value →']);
  const field = at('input[type="text"], input:not([type])');
  assert.ok(!type(field, K).defaultPrevented);
  type(field, ['⌘', 'k', 'KeyK', 75]);
  assert.deepEqual(heard(), ['panel ⌘ K']);
  const ground = at('#dialog-ground');
  const P: Press = ['', 'p', 'KeyP', 80];
  type(ground, P);
  assert.ok(type(ground, P, { repeat: true }).defaultPrevented);
  type(ground, P, { up: true });
  assert.deepEqual(heard(), ['panel P', 'panel P up', '-p']);
});

test('a key heard on its way down is heard once in a dialog too, and by nothing under it', () => {
  mount([h(Panel, { key: 'u', id: 'under', bind: [says('K', 'under K')], capture: true }), h('div', { key: 'd' }, dialog(h(Panel, { id: 'dialog', bind: [says('K', 'dialog K')], capture: true })))]);
  type(at('#dialog-ground'), K);
  assert.deepEqual(heard(), ['dialog K']);
});

test('a dialog’s body scrolls by Space and the arrows where nothing in it is bound to them, and not where a panel in it takes them', () => {
  const page = (bind: readonly KeyBinding[]): ReactNode => dialog(h(Panel, { id: 'dialog', bind }));
  const m = mount(page([]));
  const box = doc.querySelector<HTMLElement>('.pu-dialog__body')!;
  box.style.overflowY = 'auto';
  for (const [name, value] of [['scrollHeight', 900], ['clientHeight', 400]] as const) Object.defineProperty(box, name, { configurable: true, value });
  // The dialog itself has the keyboard, so the browser would scroll the page: the dialog scrolls instead.
  const surface = at('[data-pu-dialog]');
  type(surface, ['', 'ArrowDown', 'ArrowDown']);
  assert.equal(box.scrollTop, 40);
  m.render(page([says('↓', 'panel ↓')]));
  press(doc.querySelector('#dialog-ground')!);
  type(surface, ['', 'ArrowDown', 'ArrowDown']);
  assert.deepEqual([box.scrollTop, heard()], [40, ['panel ↓']]);
});
