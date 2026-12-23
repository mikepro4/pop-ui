// Select: a combobox and its listbox. Resting on lines is input under one gesture, at most one a frame; choosing is its
// one commit; leaving the list, Esc, ⇥, a press outside and the part going away its one cancel. The keys, type to find,
// the search past 12 options, groups, what is off, wrong or loading; the list's place; the sheet under a finger.
import { dom, turkishBrowser } from './dom.test-helper.ts';
import { cleanup, fingerScreen, fire, focusByKeys, mount, placeAt, press, rightClick, sizeAll, sizeWindow } from './render.test-helper.ts';
import { frame, useTestClock } from './clock.test-helper.ts';
import { afterEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useState } from 'react';
import { same } from './safe-assert.test-helper.ts';
import { Popover } from './popover.ts';
import { Select, type SelectEntry, type SelectProps } from './select.ts';
import type { Commit } from './types.ts';
import { ValueRow, type CustomRowProps } from './value-row.ts';

afterEach(() => cleanup());
useTestClock();

type Heard = { inputs: [string | null, string][]; commits: Commit<string | null>[]; cancels: [string | null, string][] };
const heard = (): Heard => ({ inputs: [], commits: [], cancels: [] });
const WEIGHTS: SelectEntry[] = [
  { value: '300', label: 'Light' },
  { value: '400', label: 'Regular', hint: 'Default' },
  { value: '500', label: 'Medium' },
  { value: '600', label: 'Semibold', disabled: 'Not in this font' },
  { value: '700', label: 'Bold' },
];
const many = (n: number): SelectEntry[] => Array.from({ length: n }, (_, i) => ({ value: `o${i}`, label: `Option ${i + 1}` }));

type Props = Partial<SelectProps> & { heard: Heard; start?: string | null; echo?: boolean; row?: Partial<CustomRowProps> };
function Chooser(props: Props) {
  const { heard: to, start = '500', echo = true, row, ...more } = props;
  const [value, setValue] = useState<string | null>(start);
  const part = h(Select, {
    label: 'Weight',
    options: WEIGHTS,
    ...more,
    value,
    defaultValue: undefined,
    onInput: (v: string | null, g: string) => {
      to.inputs.push([v, g]);
      if (echo) setValue(v);
    },
    onCommit: (c: Commit<string | null>) => {
      to.commits.push(c);
      setValue(c.value);
    },
    onCancel: (v: string | null, g: string) => {
      to.cancels.push([v, g]);
      setValue(v);
    },
  });
  return row ? h(ValueRow.Custom, { label: 'Weight', ...row, children: part }) : part;
}
const field = () => dom.document.querySelector<HTMLButtonElement>('.pu-select__field')!;
const isOpen = () => dom.document.querySelector('[role="listbox"]') !== null;
const lines = () => Array.from(dom.document.querySelectorAll<HTMLElement>('[role="option"]'));
const line = (name: string) => lines().find((l) => l.textContent!.startsWith(name))!;
const inHand = () => {
  const at = (dom.document.activeElement as HTMLElement).getAttribute('aria-activedescendant');
  return at ? (dom.document.getElementById(at)?.querySelector('.pu-menu__word')?.textContent ?? '?') : null;
};
const key = (name: string, more: { repeat?: boolean } = {}): KeyboardEvent => {
  const event = new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: name, ...more });
  fire(dom.document.activeElement!, event);
  return event;
};
let x = 0;
/** The pointer moves onto a line, and a frame passes. */
async function rest(on: Element, passes = true): Promise<void> {
  x += 5;
  fire(on, new dom.PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse', pointerId: 1, clientX: x, clientY: 9 }));
  if (passes) await frame();
}
const leaveList = () => fire(dom.document.querySelector('.pu-select__scroll')!, new dom.PointerEvent('pointerout', { bubbles: true, pointerType: 'mouse', pointerId: 1, relatedTarget: dom.document.body }));
const words = () => field().querySelector('.pu-select__words')!.textContent;

test('a combobox named by its label and its words; closed it has no list; a press opens it with the chosen line in hand', () => {
  mount(h(Chooser, { heard: heard() }));
  assert.deepEqual([field().getAttribute('role'), field().getAttribute('aria-expanded'), field().getAttribute('aria-label')], ['combobox', 'false', 'Weight, Medium']);
  assert.equal(isOpen(), false);
  press(field());
  assert.equal(field().getAttribute('aria-expanded'), 'true');
  assert.equal(dom.document.getElementById(field().getAttribute('aria-controls')!)?.getAttribute('role'), 'listbox');
  same(dom.document.activeElement, field(), 'the keyboard stays on the field');
  assert.equal(inHand(), 'Medium');
  assert.deepEqual(lines().map((l) => l.getAttribute('aria-selected')), ['false', 'false', 'true', 'false', 'false']);
  assert.deepEqual([line('Bold').getAttribute('aria-posinset'), line('Bold').getAttribute('aria-setsize')], ['5', '5']);
  press(field());
  assert.equal(isOpen(), false);
});

test('open, rest on two lines: two inputs of one gesture; Esc: one cancel with the value from before, no commit', async () => {
  const to = heard();
  mount(h(Chooser, { heard: to }));
  press(field());
  assert.equal(to.inputs.length, 0, 'opening is no change');
  await rest(line('Light'));
  await rest(line('Bold'));
  assert.deepEqual(to.inputs.map(([v]) => v), ['300', '700']);
  assert.equal(to.inputs[0]![1], to.inputs[1]![1]);
  assert.equal(words(), 'Medium', 'the field says what is chosen, not what is tried');
  assert.equal(line('Medium').getAttribute('aria-selected'), 'true');
  key('Escape');
  assert.equal(isOpen(), false);
  assert.deepEqual([to.cancels, to.commits], [[['500', to.inputs[0]![1]]], []]);
  same(dom.document.activeElement, field());
});

test('choosing a line is the one commit, under the preview’s gesture, from the value before it', async () => {
  const to = heard();
  mount(h(Chooser, { heard: to }));
  press(field());
  await rest(line('Bold'));
  press(line('Bold'));
  assert.equal(to.commits.length, 1);
  const c = to.commits[0]!;
  assert.deepEqual([c.value, c.from, c.label, c.gesture], ['700', '500', 'Weight', to.inputs[0]![1]]);
  assert.match(c.gesture, /^set:/);
  assert.deepEqual([to.cancels.length, isOpen(), words()], [0, false, 'Bold']);
  same(dom.document.activeElement, field());
});

test('the pointer’s previews are at most one a frame, the last line it was on; one waiting as a line is pressed is dropped', async () => {
  const to = heard();
  mount(h(Chooser, { heard: to }));
  press(field());
  await rest(line('Light'), false);
  await rest(line('Regular'), false);
  await rest(line('Bold'), false);
  assert.equal(to.inputs.length, 0);
  await frame();
  assert.deepEqual(to.inputs.map(([v]) => v), ['700']);
  await rest(line('Light'), false);
  press(line('Light'));
  await frame();
  assert.deepEqual([to.inputs.length, to.commits.map((c) => c.value)], [1, ['300']]);
  // Closed before its frame, a rest sends nothing after.
  press(field());
  await rest(line('Bold'), false);
  key('Escape');
  await frame();
  assert.deepEqual([to.inputs.length, to.cancels.length], [1, 0]);
});

test('leaving the list goes back to what was chosen: that gesture’s cancel; coming back begins another', async () => {
  const to = heard();
  mount(h(Chooser, { heard: to }));
  press(field());
  await rest(line('Light'));
  leaveList();
  assert.deepEqual(to.cancels.map(([v]) => v), ['500']);
  assert.equal(inHand(), 'Medium');
  assert.ok(isOpen());
  // The very place it was at before: it is rested on again.
  fire(line('Light'), new dom.PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse', pointerId: 1, clientX: x, clientY: 9 }));
  await frame();
  assert.equal(to.inputs.length, 2);
  assert.notEqual(to.inputs[1]![1], to.inputs[0]![1]);
  key('Escape');
  assert.equal(to.cancels.length, 2);
});

test('a list that opens or scrolls under a pointer that has not moved rests on nothing', async () => {
  const to = heard();
  mount(h(Chooser, { heard: to }));
  press(field(), { clientX: 40, clientY: 9 });
  fire(line('Light'), new dom.PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse', pointerId: 1, clientX: 40, clientY: 9 }));
  await frame();
  assert.equal(to.inputs.length, 0);
});

test('choosing the option already chosen commits nothing, and takes back what was tried first', async () => {
  const to = heard();
  mount(h(Chooser, { heard: to }));
  press(field());
  press(line('Medium'));
  assert.deepEqual([to.commits.length, to.cancels.length, isOpen()], [0, 0, false]);
  press(field());
  await rest(line('Light'));
  await rest(line('Medium'));
  assert.deepEqual(to.inputs.map(([v]) => v), ['300', '500'], 'back on the chosen one the picture shows it');
  press(line('Medium'));
  assert.deepEqual([to.commits.length, to.cancels.length], [0, 1]);
});

test('↑ ↓ ↵ and Space open a closed field and change nothing; the arrows preview, wrap and pass over what is off', () => {
  const to = heard();
  mount(h(Chooser, { heard: to }));
  focusByKeys(field());
  for (const name of ['ArrowUp', 'ArrowDown', 'Enter', ' ']) {
    assert.equal(key(name).defaultPrevented, true);
    assert.ok(isOpen(), name);
    assert.equal(inHand(), 'Medium');
    key('Escape');
  }
  assert.deepEqual([to.inputs, to.commits, to.cancels], [[], [], []]);
  key('Enter');
  key('Enter', { repeat: true });
  assert.ok(isOpen(), 'the key that opened it, still down, chooses nothing');
  key('ArrowDown');
  assert.equal(inHand(), 'Bold');
  key('ArrowDown');
  key('End');
  key('Home');
  assert.deepEqual(to.inputs.map(([v]) => v), ['700', '300', '700', '300']);
  key(' ');
  assert.deepEqual(to.commits.map((c) => [c.from, c.value]), [['500', '300']]);
});

test('letters find a line, one that can be chosen; nothing typed reaches the application', () => {
  const to = heard();
  mount(h(Chooser, { heard: to }));
  let app = 0;
  const listen = () => (app += 1);
  dom.addEventListener('keydown', listen);
  focusByKeys(field());
  key('Enter');
  key('b');
  assert.equal(inHand(), 'Bold');
  key('s');
  assert.equal(inHand(), 'Bold', 'Semibold is off');
  dom.removeEventListener('keydown', listen);
  assert.equal(app, 0);
});

test('on a closed field a letter is the application’s, and K the row’s key', () => {
  let keyed = 0;
  mount(h(Chooser, { heard: heard(), row: { onKey: () => (keyed += 1) } }));
  focusByKeys(field());
  assert.equal(key('x').defaultPrevented, false);
  key('k');
  assert.deepEqual([keyed, isOpen()], [1, false]);
  key('Enter');
  key('k');
  assert.equal(keyed, 1, 'open, a letter looks for a line');
});

test('⇥ closes without choosing and leaves the key to the browser; a press outside closes and leaves focus there', () => {
  const to = heard();
  const m = mount(h('div', null, h(Chooser, { heard: to }), h('button', { id: 'after' })));
  focusByKeys(field());
  key('Enter');
  key('ArrowDown');
  assert.equal(key('Tab').defaultPrevented, false);
  assert.deepEqual([isOpen(), to.cancels.length, to.commits.length], [false, 1, 0]);
  press(field());
  key('ArrowDown');
  fire(m.find('#after')!, new dom.PointerEvent('pointerdown', { bubbles: true, pointerType: 'mouse', pointerId: 1 }));
  assert.deepEqual([isOpen(), to.cancels.length], [false, 2]);
  act(() => m.find('#after')!.focus());
  press(field());
  key('ArrowDown');
  act(() => m.find('#after')!.focus());
  assert.deepEqual([isOpen(), to.cancels.length], [false, 3], 'focus gone elsewhere closes it');
  same(dom.document.activeElement, m.find('#after'));
});

test('going away while a line shows, or turned off, is one cancel', async () => {
  const to = heard();
  const m = mount(h(Chooser, { heard: to }));
  press(field());
  await rest(line('Light'));
  m.unmount();
  assert.deepEqual([to.cancels.map(([v]) => v), to.commits.length], [['500'], 0]);
  const again = heard();
  const n = mount(h(Chooser, { heard: again }));
  press(field());
  await rest(line('Light'));
  n.render(h(Chooser, { heard: again, disabled: 'Locked' }));
  assert.deepEqual([again.cancels.length, again.commits.length, isOpen()], [1, 0, false]);
});

test('without preview a rest sends nothing, and a choice is one commit', async () => {
  const to = heard();
  mount(h(Chooser, { heard: to, preview: false }));
  press(field());
  await rest(line('Light'));
  press(line('Light'));
  assert.deepEqual([to.inputs.length, to.commits.length, to.cancels.length], [0, 1, 0]);
});

test('a line that is off does nothing pressed, and is described by its reason', async () => {
  const to = heard();
  mount(h(Chooser, { heard: to }));
  press(field());
  await rest(line('Semibold'));
  press(line('Semibold'));
  assert.deepEqual([to.inputs.length, to.commits.length, isOpen()], [0, 0, true]);
  assert.equal(dom.document.getElementById(line('Semibold').getAttribute('aria-describedby')!)?.textContent, 'Not in this font');
});

test('mixed: the word Mixed, no line ticked; the value it was given commits too, and an echo that ends it changes nothing', async () => {
  const to = heard();
  function Page() {
    const [mixed, setMixed] = useState(true);
    return h(Select, {
      label: 'Weight',
      options: WEIGHTS,
      value: '500',
      mixed,
      onInput: (v: string | null, g: string) => {
        to.inputs.push([v, g]);
        setMixed(false);
      },
      onCommit: (c: Commit<string | null>) => void to.commits.push(c),
    });
  }
  mount(h(Page));
  assert.equal(words(), 'Mixed');
  press(field());
  assert.equal(lines().filter((l) => l.getAttribute('aria-selected') === 'true').length, 0);
  await rest(line('Medium'));
  assert.deepEqual([to.inputs.length, words()], [1, 'Mixed']);
  press(line('Medium'));
  assert.deepEqual(to.commits.map((c) => [c.from, c.value]), [['500', '500']]);
});

test('nothing chosen: the placeholder; opened by the keys the first option is in hand, and seen', () => {
  const to = heard();
  mount(h(Chooser, { heard: to, start: null, name: 'weight' }));
  assert.equal(words(), 'Choose…');
  assert.equal(dom.document.querySelector<HTMLInputElement>('input[type="hidden"]')!.value, '');
  focusByKeys(field());
  key('ArrowDown');
  assert.equal(inHand(), 'Light');
  key('Enter');
  assert.deepEqual([to.inputs.map(([v]) => v), to.commits.map((c) => [c.from, c.value])], [['300'], [[null, '300']]]);
});

test('a search field past 12 options, not at 12; it takes the keyboard, filters without case or accents, ↵ takes the first', () => {
  const to = heard();
  const m = mount(h(Chooser, { heard: to, options: many(12), start: 'o3' }));
  press(field());
  assert.ok(m.find('.pu-select__query') === null);
  key('Escape');
  m.render(h(Chooser, { heard: to, options: [...many(12), { value: 'e', label: 'Élan' }], start: 'o3' }));
  press(field());
  const query = m.find<HTMLInputElement>('.pu-select__query')!;
  same(dom.document.activeElement, query);
  const type = (text: string) =>
    act(() => {
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(query), 'value')!.set!.call(query, text);
      query.dispatchEvent(new dom.Event('input', { bubbles: true }));
    });
  type('ela');
  assert.deepEqual(lines().map((l) => l.textContent), ['Élan']);
  assert.equal(lines()[0]!.getAttribute('aria-setsize'), '1');
  type('nothing like it');
  assert.equal(m.find('.pu-select__none')!.textContent, 'No match');
  type('option 1');
  assert.equal(key(' ').defaultPrevented, false, 'Space types');
  key('Enter');
  assert.deepEqual(to.commits.map((c) => c.value), ['o0']);
  same(dom.document.activeElement, field(), 'and the keyboard is back on the field');
});

test('whether a list has a search is settled as it opens: options gone or come meanwhile neither take the field, with what is typed and the keyboard, nor bring one', () => {
  const m = mount(h(Chooser, { heard: heard(), options: many(13), start: 'o3' }));
  press(field());
  const query = m.find<HTMLInputElement>('.pu-select__query')!;
  act(() => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(query), 'value')!.set!.call(query, 'option 2');
    query.dispatchEvent(new dom.Event('input', { bubbles: true }));
  });
  m.render(h(Chooser, { heard: heard(), options: many(5), start: 'o3' }));
  same(m.find('.pu-select__query'), query, 'five are left, and the field stands');
  same(dom.document.activeElement, query);
  assert.deepEqual([query.value, lines().map((l) => l.textContent)], ['option 2', ['Option 2']]);
  key('Escape');
  press(field());
  assert.ok(m.find('.pu-select__query') === null, 'opened again with five: none');
  m.render(h(Chooser, { heard: heard(), options: many(13), start: 'o3' }));
  assert.ok(m.find('.pu-select__query') === null);
  key('ArrowDown');
  assert.equal(inHand(), 'Option 5', 'the field still says which line is in hand');
});

test('the search finds a name with a capital I in a browser whose language is Turkish too', (t) => {
  t.after(turkishBrowser());
  const m = mount(h(Chooser, { heard: heard(), options: [...many(12), { value: 'i', label: 'Inter' }, { value: 'l', label: 'Işık' }], start: 'o3' }));
  press(field());
  const query = m.find<HTMLInputElement>('.pu-select__query')!;
  for (const [asked, name] of [['inter', 'Inter'], ['ışık', 'Işık']] as const) {
    act(() => {
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(query), 'value')!.set!.call(query, asked);
      query.dispatchEvent(new dom.Event('input', { bubbles: true }));
    });
    assert.deepEqual(lines().map((l) => l.textContent), [name]);
  }
});

test('typing in the search takes back what the arrows tried; the arrows move among what is left', () => {
  const to = heard();
  const m = mount(h(Chooser, { heard: to, options: many(14), start: 'o3' }));
  press(field());
  key('ArrowDown');
  const query = m.find<HTMLInputElement>('.pu-select__query')!;
  act(() => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(query), 'value')!.set!.call(query, '1');
    query.dispatchEvent(new dom.Event('input', { bubbles: true }));
  });
  assert.equal(to.cancels.length, 1);
  assert.deepEqual(lines().map((l) => l.textContent), ['Option 1', 'Option 10', 'Option 11', 'Option 12', 'Option 13', 'Option 14']);
  key('ArrowDown');
  key('ArrowDown');
  assert.equal(inHand(), 'Option 10');
  key('Tab');
  assert.deepEqual([isOpen(), to.cancels.length], [false, 2]);
  same(dom.document.activeElement, field(), '⇥ goes on from the field');
});

test('groups are named by their labels, separators and labels are no options', () => {
  const m = mount(h(Chooser, { heard: heard(), options: [{ value: 'n', label: 'Normal' }, { type: 'separator' }, { type: 'label', label: 'Darker' }, { value: 'd', label: 'Darken' }, { value: 'm', label: 'Multiply' }], start: 'n' }));
  press(field());
  const group = m.find('[role="group"].pu-select__group')!;
  assert.equal(dom.document.getElementById(group.getAttribute('aria-labelledby')!)?.textContent, 'Darker');
  assert.equal(group.querySelectorAll('[role="option"]').length, 2);
  assert.deepEqual([line('Multiply').getAttribute('aria-posinset'), line('Multiply').getAttribute('aria-setsize')], ['3', '3']);
  assert.equal(m.all('[role="separator"]').length, 0);
});

test('a separator ends what a label gathers: the options after it are of no group, while the list is searched too', () => {
  const options: SelectEntry[] = [{ type: 'label', label: 'Darker' }, { value: 'd', label: 'Darken' }, { type: 'separator' }, { value: 'c', label: 'Custom' }, { value: 'o', label: 'Own dark' }];
  mount(h(Chooser, { heard: heard(), options, start: 'd', search: true }));
  press(field());
  const grouped = () => lines().map((l) => [l.querySelector('.pu-menu__word')!.textContent, l.closest('.pu-select__group') !== null]);
  const parted = () => dom.document.querySelectorAll('.pu-menu__separator').length;
  assert.deepEqual([grouped(), parted()], [[['Darken', true], ['Custom', false], ['Own dark', false]], 1]);
  const query = dom.document.querySelector<HTMLInputElement>('.pu-select__query')!;
  act(() => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(query), 'value')!.set!.call(query, 'dark');
    query.dispatchEvent(new dom.Event('input', { bubbles: true }));
  });
  assert.deepEqual([grouped(), parted()], [[['Darken', true], ['Own dark', false]], 0]);
});

test('off, wrong, loading: off natively; focusable with its reason; the error said; a still well; lines still coming', () => {
  const m = mount(h(Chooser, { heard: heard(), disabled: true }));
  assert.equal(field().disabled, true);
  m.render(h(Chooser, { heard: heard(), disabled: 'No other weight' }));
  assert.equal(field().disabled, false);
  assert.equal(dom.document.getElementById(field().getAttribute('aria-describedby')!)?.textContent, 'No other weight');
  press(field());
  focusByKeys(field());
  key('ArrowDown');
  assert.equal(isOpen(), false);
  m.render(h(Chooser, { heard: heard(), error: 'The font has gone' }));
  assert.equal(field().getAttribute('aria-invalid'), 'true');
  assert.equal(m.find('.pu-select')!.getAttribute('data-state'), 'error');
  press(field());
  m.render(h(Chooser, { heard: heard(), loading: true }));
  assert.deepEqual([m.find('[role="listbox"]')!.getAttribute('aria-busy'), lines().length], ['true', 0]);
  key('Escape');
  assert.ok(field() === null);
  assert.equal(m.find('.pu-select__still')!.getAttribute('aria-busy'), 'true');
});

test('the chosen line lies over the field where the window has room, else the list stands under it, 4 px away', () => {
  const undo = [sizeAll('pu-select__list', 160, 138), sizeAll('pu-menu__line', 152, 26)];
  try {
    const m = mount(h(Chooser, { heard: heard() }));
    placeAt(field(), { left: 100, top: 300, width: 136, height: 24 });
    Object.defineProperty(dom.HTMLElement.prototype, 'offsetTop', { configurable: true, get(this: HTMLElement) { return this.hasAttribute?.('data-option') ? 4 + 26 * Number(this.getAttribute('data-option')) : 0; } });
    press(field());
    const list = m.find('.pu-select__list')!;
    // The third line's middle (4 + 52 + 13) at the field's (312).
    assert.deepEqual([list.style.top, list.style.left, list.getAttribute('data-side'), list.style.minWidth], ['243px', '100px', 'over', '136px']);
    key('Escape');
    placeAt(field(), { left: 100, top: 20, width: 136, height: 24 });
    press(field());
    assert.deepEqual([m.find('.pu-select__list')!.style.top, m.find('.pu-select__list')!.getAttribute('data-side')], ['48px', 'bottom']);
  } finally {
    delete (dom.HTMLElement.prototype as unknown as Record<string, unknown>).offsetTop;
    for (const fn of undo) fn();
  }
});

test('a scroll that moves the field closes the list; one that leaves it where it was does not', () => {
  const to = heard();
  mount(h(Chooser, { heard: to }));
  placeAt(field(), { left: 100, top: 300, width: 136, height: 24 });
  press(field());
  fire(dom.document.body, new dom.Event('scroll'));
  assert.ok(isOpen());
  placeAt(field(), { left: 100, top: 260, width: 136, height: 24 });
  // (Moved by something else than a scroll: its own lines can still be scrolled through.)
  fire(dom.document.querySelector('.pu-select__scroll')!, new dom.Event('scroll'));
  assert.ok(isOpen());
  fire(dom.document.body, new dom.Event('scroll'));
  assert.equal(isOpen(), false);
});

test('on a tablet with the desk’s density the keyboard that comes for its search field does not close the list, which goes with its field', () => {
  const to = heard();
  const off = fingerScreen();
  const sized = sizeAll('pu-select__list', 200, 120);
  const list = () => dom.document.querySelector<HTMLElement>('.pu-select__list');
  const { innerWidth, innerHeight } = dom;
  try {
    mount(h(Chooser, { heard: to, options: many(13), start: 'o0' }));
    placeAt(field(), { left: 100, top: 300, width: 136, height: 24 });
    press(field());
    assert.equal(list()!.style.top, '328px');
    placeAt(field(), { left: 100, top: 210, width: 136, height: 24 });
    fire(dom.document, new dom.Event('scroll'));
    assert.equal(list()?.style.top, '238px', 'the page scrolled to show the field');
    placeAt(field(), { left: 100, top: 160, width: 136, height: 24 });
    sizeWindow(innerWidth, innerHeight - 300);
    assert.equal(list()?.style.top, '188px');
    assert.equal(to.cancels.length, 0);
    same(dom.document.activeElement, list()!.querySelector('input'));
    sizeWindow(innerWidth - 200, innerHeight);
    assert.equal(isOpen(), false, 'turned');
  } finally {
    sized();
    off();
  }
});

test('inside a popover, Esc closes the list alone, and a press on a line does not close the popover', async () => {
  const to = heard();
  const m = mount(h(Popover, { label: 'More', defaultOpen: true, trigger: h('button', null, 'More'), children: h(Chooser, { heard: to }) }));
  press(field());
  await rest(line('Light'));
  key('Escape');
  assert.deepEqual([isOpen(), m.find('.pu-popover') !== null, to.cancels.length], [false, true, 1]);
  press(field());
  fire(line('Bold'), new dom.PointerEvent('pointerdown', { bubbles: true, pointerType: 'mouse', pointerId: 1 }));
  press(line('Bold'));
  assert.deepEqual([to.commits.length, m.find('.pu-popover') !== null], [1, true]);
});

test('a press in the list does not reach the row it was opened from; a right click there opens nothing', () => {
  const m = mount(h(Chooser, { heard: heard(), row: {} }));
  assert.equal(field().getAttribute('aria-labelledby')!.split(' ').map((id) => dom.document.getElementById(id)?.textContent).join(' '), 'Weight Medium');
  press(field());
  assert.equal(rightClick(line('Bold')).defaultPrevented, true);
  assert.equal(m.all('[role="menu"]').length, 0);
  key('Escape');
  rightClick(field());
  assert.equal(m.find('[role="menuitem"]')?.textContent, 'Reset to default');
});

test('under a finger: a sheet titled by the label, its lines a tap chooses, nothing previewed; focus back on the field', async () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const to = heard();
    const m = mount(h(Chooser, { heard: to }), (host) => host.setAttribute('data-density', 'touch'));
    press(field(), { pointerType: 'touch' });
    assert.equal(m.find('.pu-sheet__title')!.textContent, 'Weight');
    same(dom.document.activeElement, m.find('[role="listbox"]'));
    assert.equal(m.all('.pu-sheet .pu-sheetmenu__line').length, 5);
    assert.equal(m.find('.pu-sheet .pu-sheetmenu__why')!.textContent, 'Not in this font');
    fire(line('Bold'), new dom.PointerEvent('pointermove', { bubbles: true, pointerType: 'touch', pointerId: 2, clientX: 5, clientY: 5 }));
    await frame();
    assert.equal(to.inputs.length, 0);
    press(line('Bold'), { pointerType: 'touch' });
    assert.deepEqual([to.commits.map((c) => c.value), field().getAttribute('aria-expanded')], [['700'], 'false']);
    same(dom.document.activeElement, field());
    await act(async () => mock.timers.tick(400));
    assert.ok(m.find('.pu-sheet') === null);
    press(field(), { pointerType: 'touch' });
    press(m.find('.pu-sheet__scrim')!, { pointerType: 'touch' });
    assert.deepEqual([field().getAttribute('aria-expanded'), to.commits.length], ['false', 1]);
  } finally {
    mock.timers.reset();
  }
});

test('its visible label, pressed, gives the field the keyboard and opens nothing', () => {
  const m = mount(h(Chooser, { heard: heard(), showLabel: true }));
  press(m.find('.pu-field__label')!);
  same(dom.document.activeElement, field());
  assert.equal(isOpen(), false);
});

test('its words are the messages’, replaced through the provider', async () => {
  const { MessagesProvider } = await import('./messages-provider.ts');
  mount(h(MessagesProvider, { messages: { choices: { choose: 'Choisir' } }, children: h(Chooser, { heard: heard(), start: null }) }));
  assert.equal(words(), 'Choisir');
});
