// The sheet of keys: opened and closed by “?” on any keyboard, found by a word or by the key itself, narrowed to a place, the
// keys of the row in hand lit, no row cut, and the editor under it deaf only while the keyboard is in the sheet.
import { dom } from './dom.test-helper.ts';
import { typeInto } from './consumers.test-helper.ts';
import { fakeResize } from './frame.test-helper.ts';
import { BOARDS } from './keyboards.test-helper.ts';
import { attachedListeners, TouchProbe } from './listeners.test-helper.ts';
import { cleanup, fire, mount, press, rightClick, type Mounted } from './render.test-helper.ts';
import { type } from './typist.test-helper.ts';
import { afterEach, beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, StrictMode, useRef, useState, type ReactNode } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { ContextMenuProvider, defineMenus } from './context-menu.ts';
import { defineKeys, type KeyRow } from './key-table.ts';
import { KeysProvider } from './keys-provider.ts';
import { KeysSheet, type KeysSheetProps } from './keys-sheet.ts';
import type { Messages } from './messages.ts';
import { MessagesProvider } from './messages-provider.ts';
import { useKeys } from './use-keys.ts';

const doc = dom.document;
const on = (os: string): void => doc.documentElement.setAttribute('data-os', os);
const row = (keys: string, does: string, group: string, where = 'Everywhere', more: Partial<KeyRow> = {}): KeyRow => ({ keys, does, where, group, ...more });
/** Written out of the order of its groups, which is the table's. */
const TABLE = defineKeys({
  places: ['Everywhere', 'Picture', 'Timeline', 'Projects'],
  everywhere: 'Everywhere',
  groups: ['Edit', 'View', 'Keyframes', 'Open'],
  rows: [
    row('⌘ +', 'Zoom in', 'View'),
    row('⌘ D', 'Duplicate', 'Edit'),
    row('⌘ −', 'Zoom out', 'View'),
    row('⌫', 'Delete', 'Edit'),
    row('← →', 'Move by 1 px', 'Edit', 'Picture'),
    row('K', 'Add a keyframe', 'Keyframes', 'Timeline'),
    row('⌃ ⌘ C', 'Copy the look', 'Edit', 'Everywhere', { other: 'Ctrl Alt C' }),
    row('⌘ O', 'Open it', 'Open', 'Projects'),
  ],
});

let clip: string | null = null;
Object.defineProperty(dom.navigator, 'clipboard', { configurable: true, value: { writeText: async (words: string) => void (clip = words) } });
beforeEach(() => {
  on('mac');
  clip = null;
  // What the last test said.
  doc.querySelector('[data-pop-ui-announcer]')?.replaceChildren();
});
afterEach(() => {
  cleanup();
  doc.documentElement.removeAttribute('data-density');
  mock.timers.reset();
});

type Page = Partial<KeysSheetProps> & {
  letters?: boolean;
  start?: boolean;
  /** What the application says to a wish to open or close. */
  allows?: (open: boolean) => boolean;
  heard?: string[];
  messages?: Partial<Messages>;
};

/** An editor with a button that opens the sheet, a field, and keys of its own. */
function Editor({ allows = () => true, start = false, heard = [], ...props }: Omit<Page, 'letters' | 'messages'>): ReactNode {
  const [open, setOpen] = useState(start);
  useKeys([
    { keys: '⌘ D', run: () => void heard.push('⌘ D') },
    { keys: 'K', run: () => void heard.push('K') },
    { keys: 'Esc', run: () => void heard.push('Esc') },
  ]);
  return h(
    'div',
    null,
    h('button', { id: 'opener', type: 'button', onClick: () => setOpen(!open) }, 'Keys'),
    h('input', { id: 'text' }),
    h(KeysSheet, { open, onOpenChange: (next) => allows(next) && setOpen(next), ...props }),
  );
}
const page = ({ table = TABLE, letters = true, messages, ...editor }: Page = {}): ReactNode => {
  const app = h(KeysProvider, { table, letters, children: h(Editor, editor) });
  return messages ? h(MessagesProvider, { messages, children: app }) : app;
};

const find = <E extends Element = HTMLElement>(selector: string): E => doc.querySelector<E>(selector)!;
const all = (selector: string): HTMLElement[] => Array.from(doc.querySelectorAll<HTMLElement>(selector));
const sheet = (): HTMLElement | null => doc.querySelector<HTMLElement>('.pu-keyssheet');
const search = (): HTMLInputElement => find<HTMLInputElement>('.pu-keyssheet__field');
const focus = (selector: string): HTMLElement => {
  const element = find(selector);
  act(() => element.focus());
  return element;
};
const isOn = (element: Element | null): boolean => doc.activeElement === element;
const QUESTION = ['⇧', '?', 'Slash'] as const;
/** What is listed: each group by its name, with what its rows do. */
const listed = (): string[] => all('.pu-keyssheet__group').map((group) => `${group.querySelector('[role=heading]')!.textContent}: ${Array.from(group.querySelectorAll('.pu-keyssheet__does'), (does) => does.textContent).join(', ')}`);
const marked = (): string => all('.pu-keyssheet__row[data-marked]').map((one) => one.querySelector('.pu-keyssheet__does')!.textContent).join();
const lit = (): string => all('.pu-keyboard__key[data-lit]').map((key) => key.textContent).join(' ');
const rowOf = (does: string): HTMLElement => all('.pu-keyssheet__row').find((one) => one.querySelector('.pu-keyssheet__does')!.textContent === does)!;
const said = (): string => doc.querySelector('[data-pop-ui-announcer]')?.textContent ?? '';
const over = (element: Element, more: PointerEventInit = {}): void => fire(element, new dom.PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse', pointerId: 1, movementX: 1, ...more }));

// ------------------------------------------------------------------------------------------------- opened and closed

test('“?” opens it on an empty search; Esc empties the search, and again closes it and gives the keyboard back', async () => {
  mount(page());
  assert.ok(sheet() === null, 'it does not open by itself');
  const opener = focus('#opener');
  const event = type(opener, QUESTION);
  assert.ok(sheet() !== null && isOn(search()));
  assert.ok(event.defaultPrevented, 'the sign that opened it is not typed in its search');
  assert.equal(search().value, '');

  await typeInto(search(), 'zoom');
  type(search(), ['', 'Escape', 'Escape']);
  assert.ok(sheet() !== null && isOn(search()));
  assert.equal(search().value, '');
  type(search(), ['', 'Escape', 'Escape'], { repeat: true });
  assert.ok(sheet() !== null, 'the same press, held, does not go on to close it');
  type(search(), ['', 'Escape', 'Escape']);
  assert.ok(sheet() === null && isOn(opener));
});

test('“?” closes it from anywhere but a field, where it is typed; ⌃ ⇧ ? closes it even there', () => {
  mount(page({ start: true }));
  assert.ok(!type(search(), QUESTION).defaultPrevented && sheet() !== null, 'typed in the search');
  type(search(), ['⌃⇧', '?', 'Slash']);
  assert.ok(sheet() === null);
  type(doc.body, ['⌃⇧', '/', 'Slash']);
  assert.ok(sheet() !== null, 'as Chrome tells it');
  const close = focus('.pu-keyssheet__close');
  type(close, QUESTION);
  assert.ok(sheet() === null);
});

test('in a field of the page “?” is typed, and ⌃ ⇧ ? opens the sheet; off a Mac that is Ctrl Shift ?', () => {
  for (const [os, held] of [['mac', '⌃⇧'], ['windows', 'Ctrl Shift']] as const) {
    on(os);
    mount(page());
    const text = focus('#text');
    assert.ok(!type(text, QUESTION).defaultPrevented);
    assert.ok(sheet() === null, os);
    type(text, [held, '?', 'Slash']);
    assert.ok(sheet() !== null, os);
    cleanup();
  }
});

test('it is found by what is typed: “?” opens it wherever a keyboard has it', () => {
  let boards = 0;
  for (const { board, on: os, rows } of BOARDS) {
    const asked = rows.find(([, , , is]) => is.split('  ').includes('?'));
    if (!asked) continue;
    boards += 1;
    on(os);
    mount(page());
    type(doc.body, [asked[0], asked[1], asked[2], asked[4]]);
    assert.ok(sheet() !== null, board);
    cleanup();
    doc.documentElement.removeAttribute('data-os');
  }
  assert.ok(boards >= 5, `${boards} keyboards`);
});

test('an Esc that something in it has answered closes nothing, and one that it answers itself is not the page’s too', () => {
  mount(page({ start: true }));
  search().addEventListener('keydown', (event) => event.preventDefault(), { once: true });
  type(search(), ['', 'Escape', 'Escape']);
  assert.ok(sheet() !== null);
  let told = 0;
  const hear = (): void => void (told += 1);
  doc.addEventListener('keydown', hear);
  type(search(), ['', 'Escape', 'Escape']);
  doc.removeEventListener('keydown', hear);
  assert.ok(sheet() === null);
  assert.equal(told, 0);
});

test('its keys may be others, or none; the button that closes it shows the first, or Esc', () => {
  const own = page({ keys: ['F1'] });
  mount(own);
  type(doc.body, QUESTION);
  assert.ok(sheet() === null);
  type(doc.body, ['', 'F1', 'F1']);
  assert.ok(sheet() !== null);
  cleanup();
  mount(page({ keys: false, start: true }));
  assert.equal(find('.pu-keyssheet__close').getAttribute('aria-keyshortcuts'), 'Escape');
  type(focus('.pu-keyssheet__close'), QUESTION);
  assert.ok(sheet() !== null);
  press(find('.pu-keyssheet__close'));
  assert.ok(sheet() === null);
  cleanup();
  mount(page({ start: true }));
  assert.equal(find('.pu-keyssheet__close').getAttribute('aria-keyshortcuts'), '?');
});

test('the application decides: refused, it stays as it is', () => {
  mount(page({ allows: (open) => open, start: true }));
  type(search(), ['', 'Escape', 'Escape']);
  press(find('.pu-keyssheet__close'));
  assert.ok(sheet() !== null);
});

test('closed while the person is elsewhere, the keyboard stays where they put it', () => {
  const m = mount(page());
  type(focus('#opener'), QUESTION);
  const text = focus('#text');
  press(find('.pu-keyssheet__close'));
  // The press itself moves no focus here: the field still has it.
  assert.ok(sheet() === null && isOn(text));
  m.unmount();
});

// --------------------------------------------------------------------------------------------------- what is listed

test('it lists the places offered, in the table’s order of groups and rows; one chosen, its rows and those of everywhere', () => {
  mount(page({ start: true, places: ['Picture', 'Timeline'] }));
  assert.deepEqual(listed(), ['Edit: Duplicate, Delete, Move by 1 px, Copy the look', 'View: Zoom in, Zoom out', 'Keyframes: Add a keyframe'], 'without the projects’');
  const chips = all('.pu-keyssheet__places [role="radio"]');
  assert.deepEqual(chips.map((chip) => chip.textContent), ['Every place', 'Picture', 'Timeline']);
  press(chips[2]!);
  assert.equal(sheet()!.getAttribute('data-place'), 'Timeline');
  assert.deepEqual(listed(), ['Edit: Duplicate, Delete, Copy the look', 'View: Zoom in, Zoom out', 'Keyframes: Add a keyframe']);
  press(chips[0]!);
  assert.ok(!sheet()!.hasAttribute('data-place'));
  assert.equal(listed()[0], 'Edit: Duplicate, Delete, Move by 1 px, Copy the look');
});

test('the places are the table’s but for the one that is everywhere; it opens on the place it is given, each time', () => {
  const m = mount(page({ place: 'Picture' }));
  type(doc.body, QUESTION);
  assert.deepEqual(all('.pu-keyssheet__places [role="radio"]').map((chip) => chip.textContent), ['Every place', 'Picture', 'Timeline', 'Projects']);
  assert.equal(sheet()!.getAttribute('data-place'), 'Picture');
  assert.deepEqual(listed(), ['Edit: Duplicate, Delete, Move by 1 px, Copy the look', 'View: Zoom in, Zoom out']);
  type(search(), ['', 'Escape', 'Escape']);
  m.render(page({ place: 'Timeline' }));
  type(doc.body, QUESTION);
  assert.equal(sheet()!.getAttribute('data-place'), 'Timeline');
  cleanup();
  mount(page({ start: true, place: 'Stage' }));
  assert.ok(!sheet()!.hasAttribute('data-place'), 'a place that is not offered is every place');
});

test('a word finds its rows in any case, and a group with nothing left goes', async () => {
  mount(page({ start: true }));
  await typeInto(search(), 'ZOOM');
  assert.deepEqual(listed(), ['View: Zoom in, Zoom out']);
  await typeInto(search(), 'view');
  assert.deepEqual(listed(), [], 'a group’s name is no key');
});

test('a key finds its rows as this machine writes it, and as a Mac does', async () => {
  for (const [os, asked] of [['windows', 'ctrl d'], ['windows', 'Ctrl+D'], ['linux', 'ctrl d'], ['mac', '⌘ d'], ['mac', '⌘d'], ['mac', 'cmd d'], ['windows', '⌘ D']] as const) {
    on(os);
    mount(page({ start: true }));
    await typeInto(search(), asked);
    assert.deepEqual(listed(), ['Edit: Duplicate'], `${asked} on ${os}`);
    cleanup();
  }
});

test('nothing found says what was looked for; the button in the search empties it and gives it the keyboard', async () => {
  mount(page({ start: true }));
  await typeInto(search(), ' velvet ');
  assert.equal(find('.pu-keyssheet__none').textContent, 'No key for “velvet”');
  assert.equal(lit(), '');
  const clear = find('.pu-keyssheet__find button');
  assert.deepEqual([clear.getAttribute('aria-label'), clear.getAttribute('tabindex')], ['Clear the search', '-1'], 'Esc does the same: it is no stop of ⇥');
  focus('.pu-keyssheet__close');
  press(clear);
  assert.equal(search().value, '');
  assert.ok(isOn(search()) && doc.querySelector('.pu-keyssheet__find button') === null);
  assert.equal(listed().length, 4);
});

test('a place without keys says so by its name', () => {
  const table = defineKeys({ places: ['Everywhere', 'Picture', 'Timeline'], everywhere: 'Everywhere', groups: ['Edit'], rows: [row('K', 'Add a keyframe', 'Edit', 'Timeline')] });
  mount(page({ start: true, table, place: 'Picture' }));
  assert.equal(find('.pu-keyssheet__none').textContent, 'No key for “Picture”');
});

test('what is found is said once typing rests, and not at each letter; opened, it says nothing', async () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  mount(page({ start: true }));
  act(() => mock.timers.tick(600));
  assert.equal(said(), '');
  await typeInto(search(), 'zoo');
  act(() => mock.timers.tick(400));
  await typeInto(search(), 'zoom');
  act(() => mock.timers.tick(400));
  assert.ok(!said().includes('key'));
  act(() => mock.timers.tick(100));
  assert.equal(said(), '2 keys');
  await typeInto(search(), 'zoom i');
  act(() => mock.timers.tick(500));
  assert.equal(said(), '1 key');
  await typeInto(search(), 'velvet');
  act(() => mock.timers.tick(500));
  assert.equal(said(), 'No key for “velvet”');
});

// ------------------------------------------------------------------------------------------------- the row in hand

test('at rest the first row’s keys are lit and no row is filled; ↓ and ↑ take the rows in turn, and say each', () => {
  mount(page({ start: true }));
  assert.equal(marked(), '');
  assert.equal(lit(), 'D ⌘ ⌘');
  assert.equal(find('.pu-keyssheet__about').textContent, 'DuplicateWorks anywhere');
  const down = (): void => assert.ok(type(search(), ['', 'ArrowDown', 'ArrowDown']).defaultPrevented);
  down();
  assert.equal(marked(), 'Duplicate');
  assert.equal(said(), 'Duplicate, Command D');
  down();
  assert.equal(marked(), 'Delete');
  assert.equal(lit(), '⌫');
  down();
  assert.equal(said(), 'Move by 1 px, Left Arrow Right Arrow');
  assert.equal(find('.pu-keyssheet__about').textContent, 'Move by 1 pxWorks in Picture');
  // On into the next group, to the last row and no further.
  for (let i = 0; i < 9; i += 1) down();
  assert.equal(marked(), 'Open it');
  for (let i = 0; i < 9; i += 1) type(search(), ['', 'ArrowUp', 'ArrowUp']);
  assert.equal(marked(), 'Duplicate');
  // Held with another key they are the text's own.
  assert.ok(!type(search(), ['⇧', 'ArrowDown', 'ArrowDown']).defaultPrevented);
  assert.equal(marked(), 'Duplicate');
});

test('the first ↑ takes the first row too, and ↓ at the last one says nothing', () => {
  mount(page({ start: true }));
  type(search(), ['', 'ArrowUp', 'ArrowUp']);
  assert.equal(marked(), 'Duplicate');
  over(rowOf('Open it'));
  type(search(), ['', 'ArrowDown', 'ArrowDown']);
  assert.equal(marked(), 'Open it');
  assert.equal(said(), 'Duplicate, Command D');
  // On a button they are the button's.
  assert.ok(!type(focus('.pu-keyssheet__close'), ['', 'ArrowUp', 'ArrowUp']).defaultPrevented);
  assert.equal(marked(), 'Open it');
});

/** Gives every line of the list 24 px, one under another in a box that is `tall` and scrolls, under `over` px of a head that
 *  stays. Returns whether a line is in sight. */
function lined(box: HTMLElement, tall: number, over = 0): (line: Element) => boolean {
  const stand = (element: Element, top: () => number, height: number): void => {
    element.getBoundingClientRect = () => ({ x: 0, y: top(), left: 0, right: 300, width: 300, top: top(), bottom: top() + height, height, toJSON() {} }) as DOMRect;
  };
  stand(box, () => 100, tall);
  stand(find('.pu-keyssheet__head'), () => 100, over);
  all('.pu-keyssheet__name, .pu-keyssheet__row').forEach((line, i) => stand(line, () => 100 + over + 24 * i - box.scrollTop, 24));
  return (line) => line.getBoundingClientRect().top >= 100 + over && line.getBoundingClientRect().bottom <= 100 + tall;
}

test('the arrows bring the row in hand into sight, the first of a group with its name, and under a finger clear of the head', () => {
  for (const [density, box, over] of [['compact', '.pu-keyssheet__body', 0], ['touch', '.pu-sheet__body', 40]] as const) {
    doc.documentElement.setAttribute('data-density', density);
    mount(page({ start: true, showOnTouch: true }));
    const inSight = lined(find(box), 140, over);
    act(() => search().focus());
    const walk = (key: string): void => {
      for (let i = 0; i < 8; i += 1) {
        type(search(), ['', key, key]);
        const now = find('.pu-keyssheet__row[data-marked]');
        assert.ok(inSight(now), `${density}, ${key}: ${now.textContent}`);
        if (!now.previousElementSibling) assert.ok(inSight(now.closest('.pu-keyssheet__group')!.firstElementChild!), `${density}, ${key}: the name of its group`);
      }
    };
    walk('ArrowDown');
    assert.equal(marked(), 'Open it');
    assert.ok(find(box).scrollTop > 0);
    walk('ArrowUp');
    assert.equal(marked(), 'Duplicate');
    cleanup();
    on('mac');
  }
});

test('an input method’s arrows, ↵ and Esc are its own', () => {
  mount(page({ start: true }));
  for (const key of ['ArrowDown', 'Escape', 'Enter']) assert.ok(!type(search(), ['composing', key, key, 229]).defaultPrevented, key);
  assert.ok(sheet() !== null);
  assert.equal(marked(), '');
});

test('the row under the pointer is in hand, and stays so when the pointer leaves; one that scrolls in under it is not taken', () => {
  mount(page({ start: true }));
  over(rowOf('Zoom in').querySelector('kbd')!, { clientX: 40, clientY: 40 });
  assert.equal(marked(), 'Zoom in');
  assert.equal(lit(), '= ⌘ ⌘');
  over(find('.pu-keyssheet__head'));
  assert.equal(marked(), 'Zoom in');
  // The wheel turns: the browser tells of a move that is none.
  over(rowOf('Zoom out'), { clientX: 40, clientY: 40, movementX: 0 });
  assert.equal(marked(), 'Zoom in');
  over(rowOf('Zoom out'), { clientX: 41, clientY: 40, movementX: 0 });
  assert.equal(marked(), 'Zoom out');
  over(rowOf('Delete'), { pointerType: 'touch' });
  assert.equal(marked(), 'Zoom out', 'a finger scrolls');
});

test('looking for another thing, or in another place, no row is in hand, though it is still listed: the first one’s keys are lit', async () => {
  mount(page({ start: true }));
  const body = find('.pu-keyssheet__body');
  over(rowOf('Zoom out'));
  body.scrollTop = 80;
  await typeInto(search(), 'zoom');
  assert.equal(marked(), '');
  assert.equal(lit(), '= ⌘ ⌘');
  assert.equal(body.scrollTop, 0, 'what is found is shown from its beginning');
  type(search(), ['', 'ArrowDown', 'ArrowDown']);
  assert.equal(marked(), 'Zoom in');
  press(all('.pu-keyssheet__places [role="radio"]')[1]!);
  assert.equal(marked(), '');
});

test('another table under a row in hand: the first of its own is lit', () => {
  const m = mount(page({ start: true }));
  type(search(), ['', 'ArrowDown', 'ArrowDown']);
  m.render(page({ start: true, table: defineKeys({ places: ['Everywhere'], everywhere: 'Everywhere', groups: ['Edit'], rows: [row('⌘ B', 'Split', 'Edit')] }) }));
  assert.equal(marked(), '');
  assert.equal(lit(), 'B ⌘ ⌘');
});

test('Windows draws a PC’s keyboard and lights Ctrl for ⌘, and a key with a spelling of its own there by that', () => {
  on('windows');
  mount(page({ start: true }));
  assert.equal(find('.pu-keyboard').getAttribute('data-of'), 'pc');
  assert.equal(lit(), 'D Ctrl Ctrl');
  over(rowOf('Copy the look'));
  assert.equal(lit(), 'C Ctrl Alt Alt Ctrl');
  assert.equal(rowOf('Copy the look').querySelector('.pu-keyhint')!.textContent, ', Control Alt CCtrlAltC');
});

test('letters off: a row of a single letter is struck and one line says so; the others are not', () => {
  const m = mount(page({ start: true, letters: false }));
  assert.deepEqual(all('.pu-keyssheet__row[data-off]').map((one) => one.querySelector('.pu-keyssheet__does')!.textContent), ['Add a keyframe']);
  assert.deepEqual(all('.pu-keyssheet__letters').map((line) => line.textContent), ['Single-letter keys are turned off']);
  assert.equal(find('.pu-keyssheet__close').getAttribute('aria-keyshortcuts'), 'Control+Shift+?', 'nor is "?" what closes it');
  m.render(page({ start: true }));
  assert.equal(all('.pu-keyssheet__row[data-off], .pu-keyssheet__letters').length, 0);
  // One that has a key with ⌘ as well still answers.
  const table = defineKeys({ places: ['Everywhere'], everywhere: 'Everywhere', groups: ['Edit'], rows: [row('L', 'Loop', 'Edit'), row('G ⌘ G', 'Go to a frame', 'Edit')] });
  m.render(page({ start: true, letters: false, table }));
  assert.deepEqual(all('.pu-keyssheet__row[data-off] .pu-keyssheet__does').map((does) => does.textContent), ['Loop']);
});

test('a table that is still to come: rows of its shape, told as busy; the head works, and what was typed is found', async () => {
  const m = mount(h(Editor, { start: true }));
  assert.equal(sheet()!.getAttribute('aria-busy'), 'true');
  assert.equal(find('.pu-keyssheet__columns').getAttribute('aria-hidden'), 'true');
  assert.equal(all('.pu-keyssheet__group').length, 3);
  assert.ok(all('.pu-keyssheet__row .pu-skeleton').length > 20 && doc.querySelector('.pu-keyssheet__places') === null);
  await typeInto(search(), 'zoom');
  type(search(), ['', 'ArrowDown', 'ArrowDown']);
  m.render(h(Editor, { start: true, table: TABLE }));
  assert.ok(!sheet()!.hasAttribute('aria-busy') && doc.querySelector('.pu-skeleton') === null);
  assert.deepEqual(listed(), ['View: Zoom in, Zoom out']);
  m.render(h(Editor, { start: true }));
  press(find('.pu-keyssheet__close'));
  assert.ok(sheet() === null);
});

test('rows are text: no button in them, and ↵ runs nothing', () => {
  const heard: string[] = [];
  mount(page({ start: true, heard }));
  type(search(), ['', 'ArrowDown', 'ArrowDown']);
  type(search(), ['', 'Enter', 'Enter']);
  press(rowOf('Duplicate'));
  assert.equal(all('.pu-keyssheet__row :is(button, a, [tabindex], [role="button"])').length, 0);
  assert.deepEqual(heard, []);
  assert.ok(sheet() !== null);
});

// ------------------------------------------------------------------------------------------------------ the editor

test('it is not modal: the editor’s keys are deaf only while the keyboard is in the sheet, and a press on it closes nothing', () => {
  const heard: string[] = [];
  mount(page({ heard }));
  type(focus('#opener'), ['', 'k', 'KeyK', 75]);
  type(doc.activeElement!, QUESTION);
  const close = focus('.pu-keyssheet__close');
  type(close, ['⌘', 'd', 'KeyD', 68]);
  type(close, ['', 'k', 'KeyK', 75]);
  assert.deepEqual(heard, ['K'], 'deaf');
  press(find('#opener').parentElement!);
  const opener = focus('#opener');
  assert.ok(sheet() !== null);
  type(opener, ['⌘', 'd', 'KeyD', 68]);
  assert.deepEqual(heard, ['K', '⌘ D']);
  // Esc is the editor's again, and the sheet's own key still closes it.
  type(opener, ['', 'Escape', 'Escape']);
  assert.deepEqual(heard, ['K', '⌘ D', 'Esc']);
  assert.ok(sheet() !== null);
  type(opener, QUESTION);
  assert.ok(sheet() === null);
  // And closed from inside, nothing is left deaf.
  type(opener, QUESTION);
  type(search(), ['', 'Escape', 'Escape']);
  type(opener, ['', 'k', 'KeyK', 75]);
  assert.equal(heard.at(-1), 'K');
});

test('the editor is deaf from the first key after it opened', () => {
  const heard: string[] = [];
  mount(page({ heard }));
  type(focus('#opener'), QUESTION);
  type(search(), ['⌘', 'd', 'KeyD', 68]);
  assert.deepEqual(heard, []);
});

test('a key pressed in the sheet with the keyboard nowhere in it any more: what was clicked keeps no editor deaf', () => {
  const heard: string[] = [];
  mount(page({ heard, start: true }));
  // A press on a row: the sheet itself has the keyboard.
  const root = sheet()!;
  act(() => root.focus());
  type(root, ['', 'k', 'KeyK', 75]);
  assert.deepEqual(heard, []);
  act(() => root.blur());
  type(doc.body, ['', 'k', 'KeyK', 75]);
  assert.deepEqual(heard, ['K']);
});

// ---------------------------------------------------------------------------------------------------------- its menu

const menuLines = (): string[] => all('.pu-menu [role="menuitem"]').map((line) => line.querySelector('.pu-menu__word')!.textContent!);

test('a right click on a row copies its keys, as this system writes them; the browser’s own menu opens over the search alone', () => {
  for (const [os, does, copied] of [['mac', 'Duplicate', '⌘ D'], ['mac', 'Move by 1 px', '← →'], ['windows', 'Duplicate', 'Ctrl+D'], ['windows', 'Copy the look', 'Ctrl+Alt+C'], ['windows', 'Delete', 'Backspace']] as const) {
    on(os);
    mount(page({ start: true }));
    assert.ok(rightClick(rowOf(does).querySelector('.pu-keyssheet__does')!).defaultPrevented);
    assert.equal(marked(), does);
    assert.deepEqual(menuLines(), ['Copy the keys']);
    press(find('.pu-menu [role="menuitem"]'));
    assert.equal(clip, copied);
    assert.ok(isOn(search()), 'the search has the keyboard again');
    assert.ok(!rightClick(search()).defaultPrevented);
    cleanup();
  }
});

test('the menu key, or ⇧ F10, in the search opens it at the row in hand; with none it is the text’s own', () => {
  mount(page({ start: true }));
  assert.ok(!type(search(), ['⇧', 'F10', 'F10']).defaultPrevented);
  type(search(), ['', 'ArrowDown', 'ArrowDown']);
  for (const key of [['⇧', 'F10', 'F10'], ['', 'ContextMenu', 'ContextMenu']] as const) {
    assert.ok(type(search(), key).defaultPrevented);
    assert.deepEqual(menuLines(), ['Copy the keys']);
    type(doc.activeElement!, ['', 'Escape', 'Escape']);
    assert.ok(sheet() !== null && doc.querySelector('.pu-menu:not([data-closing])') === null, 'Esc closed the menu and no more');
    act(() => search().focus());
  }
});

test('it offers nothing to copy where no row is in hand, nor to a finger held on the search; the browser’s menu does not open', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  const hold = (element: Element): void => {
    fire(element, new dom.PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerType: 'touch', pointerId: 7, button: 0, buttons: 1, clientX: 40, clientY: 40 }));
    act(() => mock.timers.tick(500));
    fire(element, new dom.PointerEvent('pointerup', { bubbles: true, cancelable: true, pointerType: 'touch', pointerId: 7, button: 0, clientX: 40, clientY: 40 }));
  };
  mount(page({ start: true }));
  const head = find('.pu-keyssheet__title');
  assert.ok(rightClick(head).defaultPrevented);
  hold(head);
  assert.equal(menuLines().length, 0);
  type(search(), ['', 'ArrowDown', 'ArrowDown']);
  hold(search());
  assert.equal(menuLines().length, 0);
  hold(rowOf('Delete'));
  assert.deepEqual(menuLines(), ['Copy the keys']);
  press(find('.pu-menu [role="menuitem"]'));
  assert.equal(clip, '⌫');
});

test('its menu closed, what had the keyboard in the sheet has it again', () => {
  mount(page({ start: true }));
  const chip = focus('.pu-keyssheet__places [aria-checked="true"]');
  rightClick(rowOf('Delete'));
  type(doc.activeElement!, ['', 'Escape', 'Escape']);
  assert.ok(sheet() !== null && isOn(chip));
});

test('inside a ContextMenuProvider its line is the provider’s', () => {
  const registry = defineMenus({ commands: { more: { label: 'More about keys', run: () => undefined } }, menus: { page: ['more'] }, extend: { keys: ['more'] }, window: 'page' });
  mount(h(ContextMenuProvider, { registry, children: page({ start: true }) }));
  assert.ok(rightClick(rowOf('Delete')).defaultPrevented);
  assert.deepEqual(menuLines(), ['Copy the keys', 'More about keys']);
  press(find('.pu-menu [role="menuitem"]'));
  assert.equal(clip, '⌫');
});

// ------------------------------------------------------------------------------------------------- under a finger

test('under a finger it is not offered: nothing is drawn and “?” opens nothing', () => {
  doc.documentElement.setAttribute('data-density', 'touch');
  const asked: boolean[] = [];
  mount(page({ allows: (open) => asked.push(open) > 0 }));
  assert.ok(!type(doc.body, QUESTION).defaultPrevented, 'it is the page’s');
  assert.ok(sheet() === null);
  assert.deepEqual(asked, []);
  cleanup();
  mount(page({ start: true }));
  assert.ok(sheet() === null);
});

test('where it is asked for it is a full sheet: its name, the search and the places, no keyboard; “?” and Esc close it', async () => {
  doc.documentElement.setAttribute('data-density', 'touch');
  mount(page({ showOnTouch: true }));
  type(focus('#opener'), QUESTION);
  assert.equal(sheet()!.getAttribute('data-form'), 'sheet');
  assert.deepEqual([find('.pu-sheet').getAttribute('data-detent'), find('.pu-sheet').getAttribute('aria-modal')], ['full', 'true']);
  assert.equal(find('.pu-sheet__title').textContent, 'Keys');
  assert.ok(doc.querySelector('.pu-keyboard, .pu-keyssheet__title, .pu-keyssheet__close') === null);
  assert.equal(all('.pu-keyssheet__places [role="radio"]').length, 4);
  // There is a keyboard, since its key was pressed: the search has it.
  assert.ok(isOn(search()));
  type(search(), ['', 'ArrowDown', 'ArrowDown']);
  assert.equal(marked(), 'Duplicate');
  await typeInto(search(), 'zoom');
  type(search(), ['', 'Escape', 'Escape']);
  assert.equal(search().value, '');
  assert.equal(find('.pu-sheet').getAttribute('data-detent'), 'full');
  type(focus('.pu-keyssheet__places [aria-checked="true"]'), QUESTION);
  assert.ok(sheet() === null && isOn(find('#opener')));
  type(find('#opener'), QUESTION);
  type(search(), ['', 'Escape', 'Escape']);
  assert.ok(sheet() === null);
  // Dragged down, or by its grabber's keys.
  type(find('#opener'), QUESTION);
  type(focus('.pu-sheet__grab'), ['', 'ArrowDown', 'ArrowDown']);
  assert.ok(sheet() === null);
});

test('opened by a finger, no keyboard is raised over it: its name has the focus', () => {
  doc.documentElement.setAttribute('data-density', 'touch');
  mount(page({ showOnTouch: true }));
  press(find('#opener'), { pointerType: 'touch' });
  assert.ok(sheet() !== null && isOn(find('.pu-sheet__title')));
});

// ---------------------------------------------------------------------------------------------------- how it is laid out

/** Gives the elements of a class a size as laid out. A group is as wide as `rows` says. */
function laidOut(sizes: Record<string, (element: HTMLElement) => readonly [width: number, height: number]>): () => void {
  const proto = dom.HTMLElement.prototype;
  const names = ['offsetWidth', 'offsetHeight', 'clientWidth', 'clientHeight'] as const;
  const had = names.map((name) => Object.getOwnPropertyDescriptor(proto, name));
  names.forEach((name, i) =>
    Object.defineProperty(proto, name, {
      configurable: true,
      get(this: HTMLElement) {
        const of = Object.keys(sizes).find((one) => this.classList?.contains(one));
        return of ? sizes[of]!(this)[i % 2] : 0;
      },
    }),
  );
  return () => names.forEach((name, i) => (had[i] ? Object.defineProperty(proto, name, had[i]) : delete (proto as unknown as Record<string, unknown>)[name]));
}
const drawn = (m: Mounted): string => (m.find('.pu-keyboard') ? 'keyboard' : 'none');

test('the keyboard is beside the keys from 960 px on, while two columns stand beside it; a page may say either', () => {
  let width = 1424;
  let longest = 240;
  const undo = laidOut({ 'pu-keyssheet': () => [width, 392], 'pu-keyssheet__side': () => [470, 392], 'pu-keyssheet__body': () => [width, 348], 'pu-keyssheet__group': () => [longest, 100] });
  const resize = fakeResize();
  try {
    const m = mount(page({ start: true }));
    const now = (w: number, row: number): string => {
      width = w;
      longest = row;
      resize.fire();
      return drawn(m);
    };
    assert.equal(now(1424, 240), 'keyboard');
    assert.equal(now(959, 240), 'none');
    assert.equal(now(960, 240), 'keyboard', 'it comes back with the room');
    assert.equal(now(961, 245), 'keyboard');
    assert.equal(now(960, 246), 'none', 'two rows of 246 have no line each beside it');
    assert.equal(now(962, 246), 'keyboard');
    find('.pu-keyssheet__columns').style.columnGap = '24px';
    assert.equal(now(963, 246), 'none', 'nor what stands between them');
    assert.equal(now(986, 246), 'keyboard');
    m.unmount();
    width = 1008;
    longest = 560;
    assert.equal(drawn(mount(page({ start: true, keyboard: true }))), 'keyboard');
    cleanup();
    width = 1424;
    longest = 240;
    assert.equal(drawn(mount(page({ start: true, keyboard: false }))), 'none');
    cleanup();
    // With a single group there is one column, however wide the sheet.
    width = 1008;
    longest = 538;
    const one = defineKeys({ places: ['Everywhere'], everywhere: 'Everywhere', groups: ['Edit'], rows: [row('⌘ D', 'Duplicate', 'Edit')] });
    assert.equal(drawn(mount(page({ start: true, table: one }))), 'keyboard');
    cleanup();
    longest = 539;
    assert.equal(drawn(mount(page({ start: true, table: one }))), 'none');
  } finally {
    resize.undo();
    undo();
  }
});

test('the keyboard does not come and go as a search finds longer rows and shorter ones, one group of them or none', async () => {
  // Two of 260 have room beside it, but not with what stands between them.
  const undo = laidOut({ 'pu-keyssheet': () => [1008, 392], 'pu-keyssheet__side': () => [470, 392], 'pu-keyssheet__body': () => [1008, 348], 'pu-keyssheet__group': (group) => [group.textContent!.includes('Zoom') ? 260 : 200, 100] });
  try {
    const m = mount([h('style', { key: 's' }, '.pu-keyssheet__columns { column-gap: 24px }'), h('div', { key: 'p' }, page({ start: true }))]);
    assert.equal(drawn(m), 'none');
    for (const words of ['dup', 'zoom', 'nothing at all', '']) {
      await typeInto(search(), words);
      assert.equal(drawn(m), 'none', words);
    }
  } finally {
    undo();
  }
});

test('the columns: as short as lets every group in, as wide as the room; a search does not widen them', async () => {
  // A group that was stretched to its column is as wide as that until it is let go.
  const undo = laidOut({ 'pu-keyssheet': () => [900, 392], 'pu-keyssheet__body': () => [900, 200], 'pu-keyssheet__group': (group) => [parseFloat(group.style.minWidth) || 260, 150] });
  const resize = fakeResize();
  try {
    mount(page({ start: true }));
    const columns = find('.pu-keyssheet__columns');
    const wide = (): string => [...new Set(all('.pu-keyssheet__group').map((group) => group.style.minWidth))].join();
    const body = find('.pu-keyssheet__body');
    // Four groups of 150: three columns fit in 900, so two of them share one. That is more than the sheet shows: the arrows
    // scroll it, once ⇥ has reached it.
    assert.equal(columns.style.height, '301px');
    assert.equal(wide(), '300px');
    assert.ok(!columns.hasAttribute('data-measure') && !columns.hasAttribute('data-long'));
    assert.equal(body.getAttribute('tabindex'), '0');
    await typeInto(search(), 'zoom');
    assert.equal(wide(), '300px');
    assert.equal(columns.style.height, '200px', 'as tall as the sheet');
    assert.ok(!body.hasAttribute('tabindex'), 'with nothing to scroll it is no stop');
    await typeInto(search(), '');
    assert.equal(body.getAttribute('tabindex'), '0');
    // Four columns would need 1040 px of room: had the stretched width been measured, three would no longer fit.
    undo();
    const narrower = laidOut({ 'pu-keyssheet': () => [810, 392], 'pu-keyssheet__body': () => [810, 200], 'pu-keyssheet__group': (group) => [parseFloat(group.style.minWidth) || 260, 150] });
    resize.fire();
    assert.equal(wide(), '270px');
    assert.equal(columns.style.height, '301px');
    assert.ok(!columns.hasAttribute('data-measure'));
    narrower();
  } finally {
    resize.undo();
    undo();
  }
});

test('a search neither widens the columns nor lets in more of them than fit as wide as they are', async () => {
  const undo = laidOut({ 'pu-keyssheet': () => [900, 392], 'pu-keyssheet__body': () => [900, 200], 'pu-keyssheet__group': (group) => [parseFloat(group.style.minWidth) || (group.textContent!.includes('Open it') ? 420 : 220), 150] });
  try {
    mount(page({ start: true }));
    const columns = (): readonly unknown[] => [all('.pu-keyssheet__group').length, find('.pu-keyssheet__columns').style.height, ...new Set(all('.pu-keyssheet__group').map((group) => group.style.minWidth))];
    assert.deepEqual(columns(), [4, '301px', '450px']);
    // What is left is narrow, and three columns of it would stand side by side.
    await typeInto(search(), 'm');
    assert.deepEqual(columns(), [3, '301px', '450px']);
  } finally {
    undo();
  }
});

test('under a finger nothing is measured: one column, as wide as the sheet', () => {
  doc.documentElement.setAttribute('data-density', 'touch');
  const undo = laidOut({ 'pu-keyssheet': () => [900, 392], 'pu-keyssheet__body': () => [900, 200], 'pu-keyssheet__group': () => [260, 150] });
  try {
    mount(page({ start: true, showOnTouch: true }));
    assert.equal(find('.pu-keyssheet__columns').style.height, '');
    assert.ok(all('.pu-keyssheet__group').every((group) => group.style.minWidth === ''));
  } finally {
    undo();
  }
});

test('hundreds of rows are laid out twice as it opens, measured and then in their columns: nothing is read once they stand', () => {
  const late: string[] = [];
  let stands = false;
  const read = (size: readonly [number, number]) => (element: HTMLElement): readonly [number, number] => {
    if (doc.querySelector<HTMLElement>('.pu-keyssheet__columns')?.style.height) late.push(element.className);
    else stands = true;
    return size;
  };
  const undo = laidOut({ 'pu-keyssheet': read([1424, 392]), 'pu-keyssheet__side': read([470, 392]), 'pu-keyssheet__body': read([954, 348]), 'pu-keyssheet__group': read([260, 150]) });
  try {
    mount(page());
    press(find('#opener'));
    assert.ok(stands && find('.pu-keyssheet__columns').style.height !== '');
    assert.deepEqual(late, []);
  } finally {
    undo();
  }
});

test('a row longer than the whole sheet goes on to a second line rather than be cut', () => {
  const undo = laidOut({ 'pu-keyssheet': () => [700, 392], 'pu-keyssheet__body': () => [700, 348], 'pu-keyssheet__group': () => [820, 100] });
  try {
    mount(page({ start: true }));
    const columns = find('.pu-keyssheet__columns');
    assert.ok(columns.hasAttribute('data-long'));
    assert.equal(columns.style.height, '');
  } finally {
    undo();
  }
});

// ----------------------------------------------------------------------------------------------- how it is told, and where

test('it is a region with a search and lists, each named by its heading; a row says its words, then its keys', () => {
  mount(page({ start: true, label: 'Shortcuts' }));
  const root = sheet()!;
  assert.equal(root.tagName, 'SECTION');
  assert.ok(!root.hasAttribute('role') && !root.hasAttribute('aria-modal'));
  assert.equal(doc.getElementById(root.getAttribute('aria-labelledby')!)!.textContent, 'Shortcuts');
  assert.deepEqual([search().getAttribute('role'), search().getAttribute('aria-label')], ['searchbox', 'Find by word or key']);
  assert.ok(doc.getElementById(search().getAttribute('aria-controls')!)!.contains(find('.pu-keyssheet__rows')));
  for (const list of all('.pu-keyssheet__rows')) {
    assert.equal(list.getAttribute('role'), 'list');
    assert.equal(doc.getElementById(list.getAttribute('aria-labelledby')!)!.getAttribute('aria-level'), '3');
  }
  assert.equal(rowOf('Duplicate').querySelector('.pu-keyhint__said')!.textContent, ', Command D');
  assert.ok(rowOf('Duplicate').querySelector('kbd')!.closest('[aria-hidden="true"]') !== null, 'the tiles are for the eye');
  assert.equal(find('.pu-keyssheet__places').getAttribute('aria-label') ?? find('.pu-keyssheet__places [aria-label]').getAttribute('aria-label'), 'Places');
});

test('its words are the page’s to give, and so are the keys’ names', async () => {
  mount(page({ start: true, messages: { keys: { keys: 'Tasten', everyPlace: 'Überall', worksEverywhere: 'Gilt überall', noKey: (words) => `Nichts zu ${words}`, mac: { Meta: 'Befehl' } } } }));
  assert.equal(find('.pu-keyssheet__title').textContent, 'Tasten');
  assert.equal(find('.pu-keyssheet__places [role="radio"]').textContent, 'Überall');
  assert.equal(find('.pu-keyssheet__about').textContent, 'DuplicateGilt überall');
  assert.equal(search().placeholder, 'Find by word or key', 'what is not given stays');
  await typeInto(search(), 'velvet');
  assert.equal(find('.pu-keyssheet__none').textContent, 'Nichts zu velvet');
});

test('a press in it does not change where a person was: once it is closed, the panel pressed before it has its keys', () => {
  const heard: string[] = [];
  function Layers(): ReactNode {
    const place = useRef<HTMLDivElement>(null);
    useKeys([{ keys: 'B', run: () => void heard.push('layers') }], { place });
    return h('div', { ref: place, id: 'layers' });
  }
  mount([h(Layers, { key: 'l' }), h('div', { key: 'p' }, page())]);
  press(find('#layers'));
  type(doc.body, QUESTION);
  press(rowOf('Duplicate'));
  type(doc.activeElement!, ['', 'Escape', 'Escape']);
  assert.ok(sheet() === null);
  type(doc.body, ['', 'b', 'KeyB', 66]);
  assert.deepEqual(heard, ['layers']);
});

test('it stands at the end of the body, in the theme and the density of where it was put', () => {
  mount(h('div', { 'data-theme': 'light', 'data-density': 'comfortable' }, page({ start: true })));
  const root = sheet()!;
  assert.ok(root.parentElement === doc.body);
  assert.deepEqual([root.getAttribute('data-theme'), root.getAttribute('data-density')], ['light', 'comfortable']);
});

test('it is drawn in them from the start, and takes them on again as they change under it', async () => {
  const m = mount(h('div', { id: 'region', 'data-theme': 'light', dir: 'rtl', lang: 'he' }, page()));
  const writes = new (dom as unknown as typeof globalThis).MutationObserver(() => {});
  writes.observe(doc.body, { subtree: true, attributes: true, attributeFilter: ['data-theme', 'data-density', 'dir', 'lang'] });
  press(find('#opener'));
  const root = sheet()!;
  assert.deepEqual([root.getAttribute('data-theme'), root.getAttribute('dir'), root.getAttribute('lang'), root.getAttribute('data-density')], ['light', 'rtl', 'he', null]);
  assert.equal(writes.takeRecords().filter(({ target }) => target === root).length, 0, 'given them later, all its rows would be styled again');
  writes.disconnect();
  await act(async () => {
    find('#region').setAttribute('data-theme', 'dark');
    find('#region').removeAttribute('lang');
    await Promise.resolve();
  });
  assert.deepEqual([root.getAttribute('data-theme'), root.getAttribute('lang')], ['dark', null]);
  m.unmount();
});

test('drawn on a server there is only its place; it opens once it is on a page, and hydrates without a word', () => {
  const app = page({ start: true });
  const markup = renderToString(app);
  assert.match(markup, /data-pu-keys-home/);
  assert.ok(!markup.includes('pu-keyssheet'));
  const host = doc.createElement('div');
  host.innerHTML = markup;
  doc.body.append(host);
  const told: unknown[] = [];
  const { error } = console;
  console.error = (...words: unknown[]) => void told.push(words[0]);
  let root: ReturnType<typeof hydrateRoot>;
  act(() => void (root = hydrateRoot(host, app, { onRecoverableError: (fault) => void told.push(fault) })));
  console.error = error;
  assert.equal(told.length, 0);
  assert.ok(sheet() !== null);
  act(() => root.unmount());
  host.remove();
  assert.ok(sheet() === null);
});

test('twice mounted by StrictMode it opens once, and closed it leaves no listener and nobody deaf', () => {
  const heard: string[] = [];
  mount(h(TouchProbe));
  const m = mount(h(StrictMode, null, page({ heard })));
  const listeners = attachedListeners();
  try {
    type(focus('#opener'), QUESTION);
    assert.equal(all('.pu-keyssheet').length, 1);
    assert.ok(isOn(search()));
    type(search(), ['', 'Escape', 'Escape']);
    assert.ok(isOn(find('#opener')));
    type(find('#opener'), ['', 'k', 'KeyK', 75]);
    assert.deepEqual(heard, ['K']);
    assert.deepEqual(listeners.byType(), {});
  } finally {
    listeners.stop();
  }
  m.unmount();
});
