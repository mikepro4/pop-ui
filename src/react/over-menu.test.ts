// A menu over a text that is being typed: it takes the keyboard for a while, and the typing goes on under it. Each field
// that ends as it is left, in a page with a context menu of its own: its Paste goes into the text, which is told once, as
// ever; a press elsewhere while the menu stands leaves it.
import { dom, pointer } from './dom.test-helper.ts';
import { typeInto } from './consumers.test-helper.ts';
import { cleanup, mount, press, rightClick, sizeAll } from './render.test-helper.ts';
import { type } from './typist.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, type ReactNode } from 'react';
import { TextIcon } from '../icons/icons.ts';
import { ContextMenuProvider, defineMenus } from './context-menu.ts';
import { EaseLibrary } from './ease-library.ts';
import { Layers } from './layer-tree.ts';
import { overIt } from './over-menu.ts';
import { TextField } from './text-field.ts';
import { TopBar } from './top-bar.ts';

afterEach(cleanup);

/** The names a part has told its application. */
let told: string[] = [];
const tell = (name: string): void => void told.push(name);
const one = <E extends HTMLElement = HTMLElement>(selector: string): E => dom.document.querySelector<E>(selector)!;
const settled = (): Promise<void> => act(async () => {});

type Line = { of: string; at: string; part: ReactNode; before?(): void };
const LINES: readonly Line[] = [
  {
    of: 'a layer',
    at: '.pu-layerrow__field',
    part: h(Layers, { nodes: [{ id: 'a', kind: 't', name: 'Title' }], kinds: { t: { name: 'Text', icon: TextIcon, hue: 1 } }, selected: ['a'], onSelect() {}, onRename: (_, c) => tell(c.value) }),
    before: () => (act(() => one('.pu-layerrow[tabindex="0"]').focus()), void type(one('.pu-layerrow[tabindex="0"]'), ['', 'F2', 'F2'])),
  },
  { of: 'the title of a bar', at: '.pu-topbar__field', part: h(TopBar, { menu: [], title: 'Title', onRename: (c) => tell(c.value) }), before: () => press(one('.pu-topbar__title')) },
  {
    of: 'an easing',
    at: '.pu-easelibrary__naming',
    part: h(EaseLibrary, { layout: 'dock', value: 'out', first: [{ name: 'Slowing', ease: 'out' }], onPick() {}, onSave: (own) => tell(own.name) }),
    before: () => (press([...dom.document.querySelectorAll<HTMLElement>('.pu-easelibrary__shelf')].at(-1)!), press(one('.pu-easelibrary__keep-as'))),
  },
  { of: 'a text', at: '.pu-textfield__input', part: h(TextField, { label: 'Name', defaultValue: 'Title', onCommit: (c) => tell(c.value) }) },
];

/** What the clipboard holds: null, no text. */
let held: string | null = 'Harbour';
Object.defineProperty(dom.navigator, 'clipboard', { configurable: true, value: { readText: async () => held ?? '', writeText: async () => undefined } });

/** Each field, in a page with a provider and something else to press, its text chosen and its menu open. */
async function each(run: (field: HTMLInputElement, line: Line) => Promise<void>): Promise<void> {
  const undo = sizeAll('pu-topbar', 1400, 40);
  for (const line of LINES) {
    told = [];
    const registry = defineMenus({ commands: {}, menus: { window: [] }, window: 'window' });
    const m = mount(h(ContextMenuProvider, { registry, children: [h('div', { key: 'part' }, line.part), h('button', { key: 'other', id: 'elsewhere' }, 'Elsewhere')] }));
    await settled();
    line.before?.();
    await settled();
    const field = one<HTMLInputElement>(line.at);
    act(() => field.focus());
    await typeInto(field, 'Tile');
    field.setSelectionRange(0, 4);
    // As a browser's, it changes the text without the setter React watches.
    field.setRangeText = (text: string, from: number = 0, to: number = 0) => Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), 'value')!.set!.call(field, field.value.slice(0, from) + text + field.value.slice(to));
    rightClick(field);
    await settled();
    assert.ok(one('[role="menu"]')?.contains(dom.document.activeElement), `${line.of}: the menu has the keyboard`);
    assert.deepEqual([told, field.isConnected], [[], true], `${line.of}: nothing is told, and it is still there`);
    await run(field, line);
    m.unmount();
    // (What is typed in a field that is taken away is kept a moment later.)
    await settled();
  }
  undo();
}

test('Paste from the menu over a name that is being changed goes into it, and it goes on being typed until it is left', async () => {
  held = 'Harbour';
  await each(async (field, { of }) => {
    await act(async () => one('[data-pu-line="field.paste"]').click());
    await settled();
    assert.deepEqual([field.isConnected, field.value, told], [true, 'Harbour', []], of);
    act(() => field.focus());
    type(field, ['', 'Enter', 'Enter']);
    await settled();
    assert.deepEqual(told, ['Harbour'], `${of}: once`);
  });
});

test('with no text on the clipboard, a picture say, the menu’s Paste leaves what is chosen, as the keys do', async () => {
  held = null;
  await each(async (field, { of }) => {
    await act(async () => one('[data-pu-line="field.paste"]').click());
    await settled();
    assert.deepEqual([field.isConnected, field.value, told], [true, 'Tile', []], of);
  });
});

test('in a field with no range to set, a number’s, what is pasted from the menu is told to a page that hears of changes', async () => {
  held = '42';
  const registry = defineMenus({ commands: {}, menus: { window: [] }, window: 'window' });
  mount(h(ContextMenuProvider, { registry, children: h('input', { type: 'number', defaultValue: '7', 'aria-label': 'Count', onChange: (event) => tell((event.target as HTMLInputElement).value) }) }));
  told = [];
  act(() => one('input').focus());
  rightClick(one('input'));
  await settled();
  await act(async () => one('[data-pu-line="field.paste"]').click());
  await settled();
  assert.deepEqual([one<HTMLInputElement>('input').value, told], ['42', ['42']]);
});

test('a press elsewhere while the menu stands leaves the name under it: it is kept, once', async () => {
  await each(async (_, { of }) => {
    const other = one('#elsewhere');
    pointer(other, 'pointerdown', 5);
    act(() => other.focus());
    pointer(other, 'pointerup', 5);
    await settled();
    assert.deepEqual(told, ['Tile'], of);
  });
});

test('what is over a text: the lines of a menu, or the sheet that holds them; not the sheet the text stands in', () => {
  const root = dom.document.createElement('div');
  root.innerHTML = '<div class="pu-sheet-layer"><input id="text"><button id="beside"></button></div><div data-pu-menu><i id="line"></i></div><div class="pu-sheet-layer"><b id="head"></b><div data-pu-menu></div></div><div class="pu-sheet-layer"><u id="other"></u></div>';
  dom.document.body.append(root);
  const [text, beside, line, head, other] = ['text', 'beside', 'line', 'head', 'other'].map((id) => dom.document.getElementById(id)!);
  assert.deepEqual([line, head, beside, other, null].map((at) => overIt(at!, text!)), [true, true, false, false, false]);
  assert.equal(overIt(line!, null), false);
  root.remove();
});
