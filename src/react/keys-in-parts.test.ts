// The parts hear a key by the matcher and not by hand: a press on another keyboard than a US one is the key it types there,
// and the key at the place of a US letter is not. And a key that a part leaves to the browser ends at that part.
import { dom } from './dom.test-helper.ts';
import { typeInto } from './consumers.test-helper.ts';
import { cleanup, mount, press } from './render.test-helper.ts';
import { type, type Press } from './typist.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, type ReactNode } from 'react';
import { ColourValue } from './colour-value.ts';
import { CanvasView } from './canvas-view.ts';
import { FRAME, layArea } from './canvas.test-helper.ts';
import { CurveEditor } from './curve-editor.ts';
import { EaseRow } from './ease-row.ts';
import { FontPicker } from './font-picker.ts';
import { Frame } from './frame.ts';
import { createBoxHitTest } from './hit-test.ts';
import { Inspector } from './inspector.ts';
import { Layers } from './layer-tree.ts';
import { LibraryBrowser } from './library-browser.ts';
import { Palette } from './palette.ts';
import { Select } from './select.ts';
import { TextField } from './text-field.ts';
import { SelectionBox } from './selection-box.ts';
import { Timeline } from './timeline.ts';
import { ValueRow } from './value-row.ts';

afterEach(cleanup);
const on = (os: string): void => dom.document.documentElement.setAttribute('data-os', os);
const noop = (): void => {};
const Icon = (): ReactNode => h('svg');
const at = (selector: string): HTMLElement => {
  const el = dom.document.querySelector<HTMLElement>(selector)!;
  act(() => el.focus());
  return el;
};
const layers = () => h(Layers, { nodes: [{ id: 'g', kind: 't', name: 'Group', children: [{ id: 'a', kind: 't', name: 'Title' }] }], kinds: { t: { name: 'Text', icon: Icon, hue: 1 } }, selected: ['g'], onSelect: noop, onRename: noop } as never);
const finding = (): boolean => dom.document.querySelector('.pu-layers input') !== null;

test('a list of layers: ⌘ F is the key that types F (Dvorak), not the one where a US keyboard has it', () => {
  on('mac');
  mount(layers());
  type(at('[role="treeitem"]'), ['⌘', 'u', 'KeyF', 85]);
  assert.ok(!finding());
  type(at('[role="treeitem"]'), ['⌘', 'f', 'KeyY', 70]);
  assert.ok(finding());
});

test('a list of layers: ⌥ L where ⌥ writes another sign; Ctrl Alt L typed with AltGr (a Polish ł) folds nothing', () => {
  const open = (): number => dom.document.querySelectorAll('[role="treeitem"]').length;
  on('mac');
  mount(layers());
  const many = open();
  type(at('[role="treeitem"]'), ['⌥', '¬', 'KeyL', 76]);
  assert.notEqual(open(), many, 'folded, or opened');
  cleanup();
  on('windows');
  mount(layers());
  type(at('[role="treeitem"]'), ['AltGr', 'ł', 'KeyL', 76]);
  assert.equal(open(), many);
});

test('a layer’s name being typed keeps what a text keeps; a chord of the application’s goes on, past the tree and its own keys', () => {
  const past: string[] = [];
  const hear = (event: KeyboardEvent): void => void past.push(`${event.ctrlKey ? '⌃' : ''}${event.metaKey ? '⌘' : ''}${event.key}`);
  dom.document.addEventListener('keydown', hear);
  try {
    for (const [os, mod] of [['mac', '⌘'], ['windows', 'Ctrl']] as const) {
      on(os);
      mount(layers());
      type(at('[role="treeitem"]'), ['', 'F2', 'F2']);
      const name = at('.pu-layerrow__field');
      past.length = 0;
      const texts: readonly (readonly [string, string, string, number?])[] = [['', 's', 'KeyS', 83], ['', ' ', 'Space'], ['', 'ArrowDown', 'ArrowDown'], ['', 'Home', 'Home'], ['', 'F5', 'F5'], ['⇧', 'F10', 'F10'], [mod, 'a', 'KeyA', 65], [mod, 'c', 'KeyC', 67], [mod, 'z', 'KeyZ', 90], [`⇧${mod}`, 'z', 'KeyZ', 90], [mod, 'ArrowLeft', 'ArrowLeft'], [mod, 's', 'KeyS', 229], ...(os === 'mac' ? [] : [[mod, 'y', 'KeyY', 89] as const])];
      for (const press of texts) type(name, press);
      assert.deepEqual(past, [], os);
      type(name, [mod, 's', 'KeyS', 83]);
      type(name, [mod, 'f', 'KeyF', 70]);
      assert.deepEqual(past.splice(0), os === 'mac' ? ['⌘s', '⌘f'] : ['⌃s', '⌃f']);
      assert.ok(!dom.document.querySelector('.pu-layers__input'), 'the tree’s own ⌘ F is not for a text');
      for (const key of ['Enter', 'Escape']) {
        type(at('[role="treeitem"]'), ['', 'F2', 'F2']);
        past.length = 0;
        type(at('.pu-layerrow__field'), [mod, key, key]);
        assert.ok(!dom.document.querySelector('.pu-layerrow__field'), `${key} ends it`);
        assert.deepEqual(past, []);
      }
      cleanup();
    }
  } finally {
    dom.document.removeEventListener('keydown', hear);
  }
});

test('a library: a French keyboard types its digits with ⇧; 2 is that key, with ⇧ and without', () => {
  on('windows');
  const kinds: string[] = [];
  mount(h(LibraryBrowser, { open: true, onOpenChange: noop, kinds: [{ id: 'one', label: 'Boxes' }, { id: 'two', label: 'Rings' }], kind: 'one', onKind: (k: string) => kinds.push(k), items: [{ id: 'i', kind: 'one', name: 'Box' }], renderPicture: () => null, onAdd: noop } as never));
  type(at('[data-item]'), ['', 'é', 'Digit2']);
  type(at('[data-item]'), ['Shift', '2', 'Digit2']);
  assert.deepEqual(kinds, ['two', 'two']);
  type(at('[data-item]'), ['', 'à', 'Digit0']);
  assert.equal(kinds.length, 2, 'there is no tenth kind');
});

test('an inspector: / is ⇧ and 7 on a German keyboard, and opens the search', () => {
  on('windows');
  mount(h(Inspector, { subject: { kind: 'one', name: 'T' }, tabs: [{ id: 'a', label: 'A' }], tab: 'a', onTab: noop, search: { query: '', onQuery: noop }, children: h('button', { id: 'row', type: 'button' }) }));
  assert.ok(type(at('#row'), ['Shift', '/', 'Digit7']).defaultPrevented);
});

test('a row: K is the letter K, also under Caps Lock, and where a Russian keyboard has л; ⇧ K is another key', () => {
  on('mac');
  let added = 0;
  mount(h(ValueRow, { label: 'Glow', look: 'track', value: 1, min: 0, max: 2, step: 1, resetValue: 0, keyed: 'none', onKey: () => void (added += 1), onCommit: noop }));
  const slider = at('[role="slider"]');
  type(slider, ['⇪', 'K', 'KeyK', 75]);
  type(slider, ['', 'л', 'KeyK', 75]);
  assert.equal(added, 2);
  type(slider, ['⇧', 'K', 'KeyK', 75]);
  type(slider, ['', 'k', 'KeyV', 75], { repeat: true });
  assert.equal(added, 2);
});

test('a frame: ⌘ + and ⌘ − with ⇧ or without, on the keyboard that types them, and Ctrl off a Mac', () => {
  const zooms: string[] = [];
  mount(h(Frame, { ratio: 2, label: 'Picture', onView: ({ zoom }: { zoom: number }) => void zooms.push(zoom.toFixed(2)) } as never));
  const typed = (...presses: Parameters<typeof type>[1][]): string[] => {
    for (const press of presses) type(at('.pu-frame__picture'), press);
    return zooms.splice(0);
  };
  on('mac');
  assert.deepEqual(typed(['⌘', '=', 'Equal'], ['⇧⌘', '+', 'Equal'], ['⇧⌘', '_', 'Minus'], ['⌘', '-', 'Minus']), ['1.25', '1.56', '1.25', '1.00']);
  // German: + is a key of its own, and − is where a US keyboard has /.
  assert.deepEqual(typed(['⌘', '+', 'BracketRight'], ['⌘', '-', 'Slash']), ['1.25', '1.00']);
  // With ⇧ still down from + it is _ there, and on a French one, where + needs ⇧.
  assert.deepEqual(typed(['⌘', '+', 'BracketRight'], ['⇧⌘', '_', 'Slash'], ['⇧⌘', '+', 'Slash'], ['⇧⌘', '_', 'Equal']), ['1.25', '1.00', '1.25', '1.00']);
  assert.deepEqual(typed(['⌃', '=', 'Equal']), []);
  on('windows');
  assert.deepEqual(typed(['Ctrl', '=', 'Equal'], ['Ctrl Shift', '_', 'Minus'], ['Win', '=', 'Equal'], ['', '=', 'Equal']), ['1.25', '1.00']);
});

test('a picture: its zooms by the signs a keyboard types and by the place of its digits; the turn by ⌥ ⌘ ↑; none of it by AltGr or an input method', async () => {
  const laid = layArea();
  const told: string[] = [];
  const hit = createBoxHitTest([{ id: 'a', box: { x: 100, y: 100, w: 400, h: 300 } }]);
  const turned = ({ value, gesture }: { value: { turn: number }; gesture: string }): void => void told.push(`${gesture.split(':')[0]} ${value.turn}`);
  const box = h(SelectionBox, { hit, selected: ['a'], turn: true, onSelect: noop, onInput: noop, onCommit: turned } as never);
  mount(h(CanvasView, { frame: FRAME, onView: (_, how) => void told.push(how), children: box }));
  const typed = async (selector: string, ...presses: Parameters<typeof type>[1][]): Promise<string[]> => {
    for (const press of presses) {
      type(at(selector), press);
      type(at(selector), press, { up: true });
    }
    await act(async () => undefined);
    return told.splice(0);
  };
  const zooms = (...presses: Parameters<typeof type>[1][]): Promise<string[]> => typed('.pu-canvas', ...presses);
  on('mac');
  assert.deepEqual(await zooms(['⌘', '=', 'Equal'], ['⇧⌘', '=', 'Equal'], ['⇧⌘', '_', 'Minus'], ['⌘', '-', 'Minus']), ['keys', 'keys', 'keys', 'keys']);
  // German: + and − are keys of their own. French: a digit is typed with ⇧, and without it the key says à.
  assert.deepEqual(await zooms(['⌘', '+', 'BracketRight'], ['⌘', '-', 'Slash'], ['⇧', '0', 'Digit0'], ['⇧', '1', 'Digit1'], ['⌘', 'à', 'Digit0'], ['⇧', '!', 'Digit1']), ['keys', 'keys', 'keys', 'fit', 'keys', 'fit']);
  assert.deepEqual(await zooms(['⌃', '=', 'Equal'], ['⌥⌘', '≠', 'Equal'], ['', '1', 'Digit1'], ['⌘', '0', 'Digit0', 229]), []);
  assert.deepEqual(await typed('.pu-selection', ['⌥⌘', 'ArrowUp', 'ArrowUp'], ['⌥⇧⌘', 'ArrowDown', 'ArrowDown']), ['key 1', 'key -15']);
  assert.deepEqual(await typed('.pu-selection', ['⌥⌘', 'ArrowUp', 'ArrowUp', 229], ['⌃⌥⌘', 'ArrowUp', 'ArrowUp']), []);
  on('windows');
  assert.deepEqual(await zooms(['Ctrl', '=', 'Equal'], ['Ctrl Shift', '_', 'Minus'], ['Win', '=', 'Equal'], ['Ctrl Alt AltGr', '0', 'Digit0']), ['keys', 'keys']);
  assert.deepEqual(await typed('.pu-selection', ['Ctrl Alt', 'ArrowUp', 'ArrowUp'], ['Ctrl Alt AltGr', 'ArrowUp', 'ArrowUp']), ['key 1']);
  laid.undo();
});

test('an easing: ⌃ ⌘ C on a Mac, Ctrl C off one, and not the other way round', async () => {
  const copied: string[] = [];
  Object.defineProperty(dom.navigator, 'clipboard', { configurable: true, value: { writeText: async (text: string) => void copied.push(text) } });
  for (const [os, held, heard] of [['mac', '⌃⌘', 1], ['mac', '⌃', 0], ['mac', '⌘', 0], ['windows', 'Ctrl', 1], ['windows', 'Ctrl Win', 0]] as const) {
    on(os);
    copied.length = 0;
    mount(h(EaseRow, { ease: 'out', onCommit: noop }));
    type(at('.pu-easerow__glyph'), [held, 'c', 'KeyC', 67]);
    await act(async () => undefined);
    assert.equal(copied.length, heard, `${os}: ${held} C`);
    cleanup();
  }
});

test('a timeline and a curve editor: [ and ] on a German and a French PC, which write them with AltGr', () => {
  on('windows');
  const keys = [{ id: 'a', t: 0, v: 0, ease: 'linear' }, { id: 'b', t: 1, v: 100, ease: 'cubic-bezier(0.25, 0.1, 0.25, 1)' }];
  const said: string[] = [];
  const told = ({ label }: { label: string }): void => void said.push(label);
  const parts: readonly (readonly [ReactNode, string])[] = [
    [h(Timeline, { length: 2, fps: 24, time: 0, onTime: noop, rows: [{ kind: 'track', id: 'o', name: 'Opacity', keys }], selected: ['b'], onSelect: noop, onKeysInput: noop, onKeysCommit: told, onKeysCancel: noop, newId: () => 'n' } as never, h(Timeline.Ruler)), '[data-pu-key]'],
    [h(CurveEditor, { tracks: [{ id: 'o', name: 'Opacity', unit: '%', keys }], length: 2, fps: 24, defaultSelected: ['b'], onInput: noop, onCommit: told, onCancel: noop } as never), '.pu-curves__svg'],
  ];
  for (const [part, selector] of parts) {
    mount(part);
    for (const [held, key, code] of [['AltGr', ']', 'Digit9'], ['AltGr', '[', 'Digit8'], ['Ctrl Alt AltGr', ']', 'Minus'], ['AltGr', '[', 'Digit5'], ['Ctrl AltGr', ']', 'Digit9']] as const) type(at(selector), [held, key, code]);
    assert.deepEqual(said.splice(0), ['Stronger', 'Softer', 'Stronger', 'Softer'], selector);
    cleanup();
  }
});

test('a key that a part leaves to the browser ends there, for a page that listens where React does too: on the document, where that is its root', async () => {
  on('mac');
  const space: Press = ['', ' ', 'Space', 32];
  const enter: Press = ['', 'Enter', 'Enter', 13];
  const letter: Press = ['', 's', 'KeyS', 83];
  const copy: Press = ['⌘', 'c', 'KeyC', 67];
  const paste: Press = ['⌘', 'v', 'KeyV', 86];
  const save: Press = ['⌘', 's', 'KeyS', 83];
  const undo: Press = ['⌘', 'z', 'KeyZ', 90];
  /** A key of an input method's, in the middle of a word. */
  const composing: Press = ['', 'Process', 'KeyS', 229];
  const opened = (): void => press(at('.pu-select__field'));
  const colour = { value: '#3cb4c8' };
  const text = h(TextField, { label: 'Name', defaultValue: 'Frame', onCommit: noop });
  // (What ↵ and Space press has a table of its own: press-keys.test.ts.)
  const parts: readonly { part: ReactNode; at: string; its: readonly Press[]; before?(): unknown }[] = [
    // (↵ in a form sends it, which is the browser's.)
    { part: h('form', null, text), at: 'input', its: [letter, space, copy, paste, composing, enter] },
    { part: text, at: 'input', its: [undo], before: () => typeInto(at('input') as HTMLInputElement, 'Frames') },
    { part: layers(), at: '.pu-layerrow__field', its: [letter, space, copy, paste, composing], before: () => type(at('[role="treeitem"]'), ['', 'F2', 'F2']) },
    { part: h(Select, { label: 'Size', search: true, defaultValue: 'a', options: [{ value: 'a', label: 'Small' }], onCommit: noop }), at: '.pu-select__query', its: [letter, space], before: opened },
    { part: h(FontPicker, { label: 'Font', families: [{ family: 'Inter' }], defaultValue: 'Inter', onCommit: noop } as never), at: '.pu-fontpicker__query', its: [letter, space], before: opened },
    { part: h(ColourValue, { label: 'Ground', defaultValue: colour, onCommit: noop }), at: 'button', its: [copy, paste] },
    { part: h(Palette, { label: 'Brand', defaultValue: [{ id: 'a', name: 'Sky', ...colour }], onCommit: noop }), at: '.pu-palette__list', its: [copy] },
  ];
  for (const { part, at: selector, its, before } of parts) {
    const page: string[] = [];
    const hear = ({ type: kind, key }: { type: string; key?: string }): void => void page.push(`${kind} ${key}`);
    const m = mount(h('div', { onKeyDown: hear, onKeyUp: hear }, part));
    await before?.();
    const target = at(selector);
    page.length = 0;
    // (React listens on the box it was given, and on the body for what is drawn there: a list, a sheet.)
    const places = [m.host, dom.document.body];
    const all = (does: 'addEventListener' | 'removeEventListener'): void => places.forEach((place) => ['keydown', 'keyup'].forEach((kind) => place[does](kind, hear)));
    all('addEventListener');
    try {
      for (const one of its) assert.ok(!type(target, one).defaultPrevented, `${selector}: ${one[1]} is the browser’s`);
      assert.equal(page.join(', '), '', selector);
      type(target, save);
      assert.ok(page.length > 1 && page.every((heard) => heard === 'keydown s'), `${selector}: any other goes on, to what is round it and to the page`);
    } finally {
      all('removeEventListener');
    }
    cleanup();
    on('mac');
  }
});
