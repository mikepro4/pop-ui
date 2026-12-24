// LibraryBrowser's keys are what a person's keyboard types, wherever it stands on it, with the held keys that are written
// and no others. What is not the browser's goes on: to what is bound in it, and to the part of the application's that draws it.
import { dom } from './dom.test-helper.ts';
import { field, got, item, KINDS, Page, q, tile, type Got, type Props } from './library-page.test-helper.ts';
import { cleanup, mount, press } from './render.test-helper.ts';
import { same } from './safe-assert.test-helper.ts';
import { type, type Press } from './typist.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useRef, useState, type ReactNode } from 'react';
import type { LibraryItem } from './library-browser.ts';
import { useKeys } from './use-keys.ts';

afterEach(cleanup);

const THINGS: LibraryItem[] = Array.from({ length: 12 }, (_, i) => ({ ...item(i + 1, 'soft'), own: true }));
const PLACES = ['a tile', 'the details'] as const;
const active = (): Element => dom.document.activeElement!;
const here = (): string | null => active().getAttribute('data-item');
const page = (): HTMLElement | null => q('.pu-librarybrowser__details');
const view = (): string | null | undefined => q('.pu-librarybrowser__grid')?.getAttribute('data-view');

/** The browser on a system, the keyboard on its first tile or on the page of that one's details. What is asked of the
 *  application is written down, beside what is added. */
function show(os: 'mac' | 'windows', on: (typeof PLACES)[number], more: Props = {}): Got & { done: string[] } {
  const g = { ...got(), done: [] as string[] };
  dom.document.documentElement.setAttribute('data-os', os);
  mount(h(Page, { got: g, stays: true, more: { items: THINGS, bookmarks: new Set<string>(), onBookmark: (id) => void g.done.push(`mark ${id}`), ...more } }));
  if (on === 'the details') press(tile('boxes-1').querySelector<HTMLElement>('.pu-librarybrowser__name')!);
  else act(() => tile('boxes-1').focus());
  assert.equal(on === 'the details', page() !== null);
  return g;
}

test('B, and the key of an action, are the letter that is typed (Dvorak) or the place of it where another alphabet is (Russian), over the grid and in the details', () => {
  for (const on of PLACES) {
    const g = show('mac', on, { actions: () => [{ id: 'put', label: 'Put on', keys: 'P', onSelect: () => void g.done.push('put') }] });
    type(active(), ['', 'x', 'KeyB', 88]);
    assert.deepEqual(g.done, [], `${on}: X, where a US keyboard has B`);
    type(active(), ['', 'b', 'KeyN', 66]);
    type(active(), ['', 'и', 'KeyB', 66]);
    type(active(), ['⇧', 'B', 'KeyB', 66]);
    type(active(), ['⌘', 'b', 'KeyB', 66]);
    assert.deepEqual(g.done, ['mark boxes-1', 'mark boxes-1'], `${on}: with ⇧ or ⌘ it is another key`);
    if (on === 'the details') {
      type(active(), ['', 'l', 'KeyP', 76]);
      type(active(), ['', 'p', 'KeyR', 80]);
      type(active(), ['', 'з', 'KeyP', 80]);
      assert.deepEqual(g.done.slice(2), ['put', 'put']);
    }
    cleanup();
    show('mac', on, { onBookmark: undefined } as unknown as Props);
    assert.ok(!type(active(), ['', 'b', 'KeyB', 66]).defaultPrevented, `${on}: with nobody to keep bookmarks it is the application’s`);
    cleanup();
  }
});

test('⌘ ↵ asks for more like it, Ctrl ↵ off a Mac; with nobody to ask it is the application’s, and adds nothing', () => {
  const ENTER = { mac: ['⌘', 'Enter', 'Enter'], windows: ['Ctrl', 'Enter', 'Enter'] } as const satisfies Record<string, Press>;
  for (const on of PLACES) {
    for (const [os, other] of [['mac', 'windows'], ['windows', 'mac']] as const) {
      const g = show(os, on, { onLike: (it) => void g.done.push(`like ${it.id}`) });
      assert.ok(type(active(), ENTER[os]).defaultPrevented);
      assert.ok(!type(active(), ENTER[other]).defaultPrevented, `${on}, ${os}: the other system’s`);
      assert.deepEqual([g.done, g.added], [['like boxes-1'], []]);
      cleanup();
      const own = show(os, on, { actions: () => [{ id: 'swap', label: 'Replace', keys: '⌘ ↵', onSelect: () => void own.done.push('swap') }] });
      const event = type(active(), ENTER[os]);
      assert.deepEqual([own.done, own.added, event.defaultPrevented], on === 'the details' ? [['swap'], [], true] : [[], [], false], `${on}, ${os}`);
      cleanup();
    }
  }
});

test('↵ and ⇧ ↵ add, the arrows walk with ⇧ still down; with ⌥, ⌘ or ⌃ held they go on', () => {
  const g = show('mac', 'a tile');
  type(active(), ['⇧', 'Enter', 'Enter']);
  assert.deepEqual(g.added, [['boxes-1', true]]);
  for (const [key, to] of [['ArrowRight', 'boxes-2'], ['ArrowDown', 'boxes-6'], ['ArrowLeft', 'boxes-5'], ['ArrowUp', 'boxes-1'], ['End', 'boxes-12'], ['Home', 'boxes-1']] as const) {
    assert.ok(type(active(), ['⇧', key, key]).defaultPrevented);
    assert.equal(here(), to, `⇧ ${key}`);
  }
  for (const held of ['⌥', '⌃', '⌘', '⇧⌘']) {
    for (const key of ['ArrowRight', 'ArrowDown', 'End']) assert.ok(!type(active(), [held, key, key]).defaultPrevented, `${held} ${key}`);
  }
  for (const held of ['⌥', '⌃']) assert.ok(!type(active(), [held, 'Enter', 'Enter']).defaultPrevented);
  assert.ok(!type(active(), ['⌥', '\u00a0', 'Space']).defaultPrevented);
  assert.deepEqual([here(), g.added.length, page()], ['boxes-1', 1, null]);
});

test('↓ from the search goes to the tiles; with ⇧ or ⌥ it is the text’s', () => {
  show('mac', 'a tile');
  act(() => field().focus());
  for (const held of ['⇧', '⌥', '⌘']) assert.ok(!type(field(), [held, 'ArrowDown', 'ArrowDown']).defaultPrevented);
  same(active(), field());
  assert.ok(type(field(), ['', 'ArrowDown', 'ArrowDown']).defaultPrevented);
  assert.equal(here(), 'boxes-1');
});

test('the rail’s arrows are its own with nothing held; with ⇧ they go on', () => {
  const g = show('mac', 'a tile', { kinds: [...KINDS, { id: 'third', label: 'Third' }] });
  act(() => q('.pu-librarybrowser__kind')!.focus());
  for (const key of ['ArrowDown', 'End']) assert.ok(!type(active(), ['⇧', key, key]).defaultPrevented);
  assert.deepEqual(g.kinds, []);
  assert.ok(type(active(), ['', 'ArrowDown', 'ArrowDown']).defaultPrevented);
  assert.deepEqual(g.kinds, ['rings']);
});

test('from a name being typed, ⌘ F goes to the search and ⌘ 2 to the next view, and what was typed is not lost; what a text keeps, and ⌘ ⌫, are the text’s', async () => {
  const names: string[] = [];
  const done: string[] = [];
  /** The keys that go on past the browser, to the part that draws it. */
  const past: string[] = [];
  const hear = (event: { key: string }): void => void past.push(event.key);
  const Editor = (): ReactNode => {
    const [named, setNamed] = useState<Readonly<Record<string, string>>>({});
    const rename = (id: string, commit: { value: string }): void => {
      names.push(commit.value);
      setNamed((was) => ({ ...was, [id]: commit.value }));
    };
    return h(Page, { got: got(), more: { items: THINGS.map((x) => ({ ...x, name: named[x.id] ?? x.name })), onRename: rename, onDelete: () => void done.push('delete'), bookmarks: new Set<string>(), onBookmark: () => void done.push('mark') } });
  };
  const naming = (): HTMLInputElement | null => q<HTMLInputElement>('.pu-librarybrowser__naming');
  /** F2, and a name typed over it. */
  const name = (to: string): HTMLInputElement => {
    type(active(), ['', 'F2', 'F2']);
    const input = naming()!;
    same(active(), input);
    act(() => {
      input.value = to;
    });
    return input;
  };
  for (const [os, mod] of [['mac', '⌘'], ['windows', 'Ctrl']] as const) {
    for (const on of PLACES) {
      names.length = past.length = 0;
      dom.document.documentElement.setAttribute('data-os', os);
      mount(h('div', { onKeyDown: hear }, h(Editor)));
      if (on === 'the details') press(tile('boxes-1').querySelector<HTMLElement>('.pu-librarybrowser__name')!);
      else act(() => tile('boxes-1').focus());
      const input = name('Night');
      for (const [key, code] of [['a', 'KeyA'], ['c', 'KeyC'], ['z', 'KeyZ'], ['Backspace', 'Backspace'], ['ArrowLeft', 'ArrowLeft']] as const) type(input, [mod, key, code]);
      type(input, ['', 'b', 'KeyB', 66]);
      same(active(), input);
      assert.deepEqual([names, done, past], [[], [], ['F2']], `${os}, ${on}: still being typed`);
      type(input, [mod, 's', 'KeyS', 83]);
      assert.deepEqual([past.splice(0), naming()?.value], [['F2', 's'], 'Night'], 'what no text keeps is the application’s');
      type(input, [mod, 'f', 'KeyF', 70]);
      same(active(), field());
      assert.deepEqual([names, naming()], [['Night'], null], `${os}, ${on}`);
      cleanup();
    }
    // In another view a tile may stand in another row, drawn anew, and its field with it: what was typed there goes on.
    names.length = past.length = 0;
    dom.document.documentElement.setAttribute('data-os', os);
    mount(h('div', { onKeyDown: hear }, h(Editor)));
    act(() => tile('boxes-1').focus());
    const first = name('Dawn');
    type(first, [mod, '2', 'Digit2']);
    await act(async () => {});
    same(naming(), first, 'in the same row it goes on');
    assert.deepEqual([view(), first.value, names], ['dense', 'Dawn', []]);
    type(first, ['', 'Enter', 'Enter']);
    act(() => tile('boxes-7').focus());
    type(name('Dusk'), [mod, '1', 'Digit1']);
    await act(async () => {});
    same(active(), naming(), 'and so in another');
    assert.deepEqual([view(), names, naming()!.value], ['large', ['Dawn'], 'Dusk']);
    type(naming()!, ['', 'Enter', 'Enter']);
    assert.deepEqual([names, naming(), here()], [['Dawn', 'Dusk'], null, 'boxes-7']);
    assert.equal(tile('boxes-7').querySelector('.pu-librarybrowser__word')!.textContent, 'Dusk');
    // ⌘ ↵ and ⌘ Esc end the name as ↵ and Esc do, and are nobody else's.
    past.length = 0;
    type(name('Day'), [mod, 'Enter', 'Enter']);
    type(name('Noon'), [mod, 'Escape', 'Escape']);
    assert.deepEqual([names.slice(2), naming(), past], [['Day'], null, ['F2', 'F2']]);
    cleanup();
  }
});

test('a key bound in a part of the application’s own is heard there, under the details, over the grid and in the foot: once, and after the browser’s own', () => {
  const heard: string[] = [];
  const bound = ['K', 'B', '⌘ S'];
  const Own = ({ id }: { id: string }): ReactNode => {
    const place = useRef<HTMLDivElement>(null);
    useKeys(bound.map((keys) => ({ keys, run: () => void heard.push(`${id} ${keys}`) })), { place });
    return h('div', { ref: place }, h('button', { type: 'button', id }, id));
  };
  const parts = { foot: h(Own, { id: 'foot' }), controls: { label: 'Its own', items: [{ id: 'own', label: 'Own', control: h(Own, { id: 'controls' }) }] }, renderMore: () => h(Own, { id: 'more' }) };
  for (const [id, on] of [['more', 'the details'], ['controls', 'a tile'], ['foot', 'a tile']] as const) {
    const g = show('mac', on, parts as unknown as Props);
    act(() => q(`#${id}`)!.focus());
    type(active(), ['', 'k', 'KeyK', 75]);
    type(active(), ['⌘', 's', 'KeyS', 83]);
    assert.deepEqual([heard.splice(0), g.done], [[`${id} K`, `${id} ⌘ S`], []]);
    type(active(), ['', 'b', 'KeyB', 66]);
    assert.deepEqual([heard.splice(0), g.done], id === 'more' ? [[], ['mark boxes-1']] : [[`${id} B`], []], `${id}: in the details B is the bookmark of what they are of`);
    cleanup();
  }
});
