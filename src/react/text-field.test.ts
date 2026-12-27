// TextField and Textarea: typing is one gesture, its inputs as the text changes, one commit at ↵ (⌘ ↵ in a Textarea),
// ⇥ or leaving, Esc its cancel; an input method's word is never cut; the keys a text needs stay the field's; undo is the
// field's first; the text's own menu; the larger field beside the panel, one session with the row's; the area that grows.
import { dom, contextMenu } from './dom.test-helper.ts';
import { cleanup, fire, focusByKeys, mount, placeAt, press } from './render.test-helper.ts';
import { afterEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useState } from 'react';
import { typeInto } from './consumers.test-helper.ts';
import { ContextMenuProvider, defineMenus } from './context-menu.ts';
import { same } from './safe-assert.test-helper.ts';
import { editedLine, TextField, Textarea, type TextareaProps, type TextFieldProps } from './text-field.ts';
import type { Commit } from './types.ts';
import { useHistory, type History } from './use-history.ts';
import { ValueRow, type CustomRowProps } from './value-row.ts';

afterEach(() => cleanup());

type Heard = { inputs: [string, string][]; commits: Commit<string>[]; cancels: [string, string][] };
const heard = (): Heard => ({ inputs: [], commits: [], cancels: [] });
type Props = Partial<TextFieldProps & TextareaProps> & { heard: Heard; start?: string; area?: boolean; row?: Partial<CustomRowProps>; history?: (h: History) => void };
function One(props: Props) {
  const { heard: to, start = 'Frame 1', area = false, row, history, ...more } = props;
  const [value, setValue] = useState(start);
  const own = useHistory({ keys: true });
  history?.(own);
  const all = {
    label: 'Name',
    ...more,
    value,
    defaultValue: undefined,
    onInput: (v: string, g: string) => {
      to.inputs.push([v, g]);
      setValue(v);
    },
    onCommit: (c: Commit<string>) => {
      to.commits.push(c);
      setValue(c.value);
      if (history) own.record(c, setValue);
    },
    onCancel: (v: string, g: string) => {
      to.cancels.push([v, g]);
      setValue(v);
    },
  };
  const part = area ? h(Textarea, all as TextareaProps) : h(TextField, all as TextFieldProps);
  return row ? h(ValueRow.Custom, { label: 'Name', onReset: () => setValue('Frame'), ...row, children: part }) : part;
}
const input = () => dom.document.querySelector<HTMLInputElement>('.pu-textfield__input, .pu-textarea > .pu-textarea__well > .pu-textarea__input')!;
const large = () => dom.document.querySelector<HTMLTextAreaElement>('.pu-textfield__large .pu-textarea__input');
const area = () => dom.document.querySelector<HTMLTextAreaElement>('.pu-textarea__input')!;
const key = (name: string, more: KeyboardEventInit = {}): KeyboardEvent => {
  const event = new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: name, ...more });
  fire(dom.document.activeElement!, event);
  return event;
};
/** Each letter as a person types it, after what is there. */
async function type(el: HTMLInputElement | HTMLTextAreaElement, letters: string): Promise<void> {
  for (const letter of letters) {
    key(letter);
    await typeInto(el as HTMLInputElement, el.value + letter);
  }
}
/** What hears keys of the application's while `run` runs. */
async function appKeys(run: () => Promise<void> | void): Promise<string[]> {
  const names: string[] = [];
  const listen = (event: KeyboardEvent) => names.push(event.key);
  dom.addEventListener('keydown', listen);
  await run();
  dom.removeEventListener('keydown', listen);
  return names;
}

test('typing “abc” then ↵: three inputs of one gesture, one commit from the old text; it stays focused', async () => {
  const to = heard();
  mount(h(One, { heard: to }));
  focusByKeys(input());
  await type(input(), 'abc');
  assert.deepEqual(to.inputs.map(([v]) => v), ['Frame 1a', 'Frame 1ab', 'Frame 1abc']);
  assert.equal(to.commits.length, 0);
  key('Enter');
  assert.equal(to.commits.length, 1);
  const c = to.commits[0]!;
  assert.deepEqual([c.from, c.value, c.label, c.gesture], ['Frame 1', 'Frame 1abc', 'Name', to.inputs[0]![1]]);
  assert.match(c.gesture, /^type:/);
  assert.ok(to.inputs.every(([, g]) => g === c.gesture));
  same(dom.document.activeElement, input());
  act(() => input().blur());
  assert.deepEqual([to.commits.length, to.cancels.length], [1, 0], 'leaving after it is nothing');
});

test('Esc puts the text back: one cancel, no commit; in a row it leaves the field, in a form it stays', async () => {
  const to = heard();
  const m = mount(h(One, { heard: to }));
  focusByKeys(input());
  await type(input(), 'ab');
  const used = key('Escape');
  assert.deepEqual([to.cancels, to.commits.length, input().value, used.defaultPrevented], [[['Frame 1', to.inputs[0]![1]]], 0, 'Frame 1', true]);
  same(dom.document.activeElement, input());
  assert.equal(key('Escape').defaultPrevented, false, 'with nothing to put back, Esc is the surface’s round it');
  m.unmount();
  const again = heard();
  mount(h(One, { heard: again, row: {} }));
  focusByKeys(input());
  await type(input(), 'ab');
  key('Escape');
  assert.deepEqual([again.cancels.length, again.commits.length], [1, 0]);
  assert.ok(dom.document.activeElement !== input());
});

test('focus and leaving without a change is nothing; leaving after one is one commit; typed back to what it was, a cancel', async () => {
  const to = heard();
  mount(h(One, { heard: to }));
  focusByKeys(input());
  act(() => input().blur());
  assert.deepEqual([to.inputs, to.commits, to.cancels], [[], [], []]);
  focusByKeys(input());
  await type(input(), 'a');
  act(() => input().blur());
  assert.deepEqual(to.commits.map((c) => c.value), ['Frame 1a']);
  focusByKeys(input());
  await type(input(), 'b');
  await typeInto(input(), 'Frame 1a');
  act(() => input().blur());
  assert.deepEqual([to.commits.length, to.cancels.length], [1, 1]);
});

test('going away with something typed, or turned off, is one cancel', async () => {
  const to = heard();
  const m = mount(h(One, { heard: to }));
  focusByKeys(input());
  await type(input(), 'a');
  m.render(h(One, { heard: to, disabled: 'Locked' }));
  assert.deepEqual([to.commits.length, to.cancels.length, input().readOnly], [0, 1, true]);
  m.render(h(One, { heard: to }));
  await type(input(), 'a');
  m.unmount();
  assert.deepEqual([to.commits.length, to.cancels.length], [0, 2]);
});

test('an input method’s word is never cut: nothing sent, kept or put back until it ends', async () => {
  const to = heard();
  mount(h(One, { heard: to, start: '' }));
  focusByKeys(input());
  const compose = (text: string) =>
    act(() => {
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input()), 'value')!.set!.call(input(), text);
      const event = new dom.Event('input', { bubbles: true });
      Object.defineProperty(event, 'isComposing', { value: true });
      input().dispatchEvent(event);
    });
  fire(input(), new dom.Event('compositionstart', { bubbles: true }));
  for (const text of ['n', 'ni', 'に']) compose(text);
  assert.deepEqual([to.inputs.length, input().value], [0, 'に'], 'drawn, not told');
  assert.deepEqual(await appKeys(() => void (key('Escape'), key('Enter'))), []);
  assert.deepEqual([to.commits.length, to.cancels.length, input().value], [0, 0, 'に']);
  // Left in the middle of it: kept as it ends, whole.
  fire(input(), new dom.FocusEvent('focusout', { bubbles: true }));
  assert.equal(to.commits.length, 0);
  compose('日本');
  fire(input(), new dom.Event('compositionend', { bubbles: true }));
  assert.deepEqual([to.inputs.map(([v]) => v), to.commits.map((c) => c.value)], [['日本'], ['日本']]);
});

test('Safari’s ↵ that ends a word, sent after the word has ended, is not a ↵', async () => {
  const to = heard();
  mount(h(One, { heard: to }));
  focusByKeys(input());
  await type(input(), 'a');
  key('Enter', { keyCode: 229 } as KeyboardEventInit);
  assert.equal(to.commits.length, 0);
});

test('onEnter: told of ↵ with the text, after its commit, and with nothing typed too; not of one that ends a word, is held down, or has ⌘', async () => {
  const to = heard();
  const told: [string, number][] = [];
  mount(h(One, { heard: to, onEnter: (value: string) => told.push([value, to.commits.length]) }));
  focusByKeys(input());
  key('Enter');
  await type(input(), 'a');
  key('Enter', { keyCode: 229 } as KeyboardEventInit);
  key('Enter', { isComposing: true });
  key('Enter');
  key('Enter', { repeat: true });
  key('Enter', { metaKey: true });
  assert.deepEqual(told, [['Frame 1', 0], ['Frame 1a', 1]]);
});

/** The page's platform, for the keys, until the test ends. */
const on = (os: string) => dom.document.documentElement.setAttribute('data-os', os);

test('the keys and the editing chords a text needs never reach the application, on a Mac and elsewhere; its own do', async () => {
  mount(h(One, { heard: heard() }));
  focusByKeys(input());
  const plain = ['a', 'K', ' ', '7', 'Backspace', 'Delete', 'ArrowLeft', 'ArrowDown', 'Home', 'Enter', 'é'];
  for (const [os, command] of [['mac', { metaKey: true }], ['windows', { ctrlKey: true }]] as const) {
    on(os);
    const names = await appKeys(() => {
      for (const name of plain) key(name);
      for (const name of ['a', 'c', 'x', 'v', 'Backspace', 'ArrowLeft']) key(name, command);
      key('ArrowUp', { ...command, shiftKey: true });
      for (const name of ['s', 'k', 'd']) key(name, command);
      key('F5');
    });
    assert.deepEqual(names, ['s', 'k', 'd', 'F5'], os);
  }
});

test('⌘ Z is the field’s while something is typed, then the application’s history', async () => {
  const to = heard();
  let history: History | null = null;
  mount(h(One, { heard: to, history: (now) => void (history = now) }));
  focusByKeys(input());
  await type(input(), 'a');
  on('mac');
  assert.deepEqual(await appKeys(() => void assert.equal(key('z', { metaKey: true }).defaultPrevented, false)), []);
  assert.equal(input().value, 'Frame 1a', 'left to the browser’s own undo');
  key('Enter');
  assert.equal(history!.steps.length, 1);
  act(() => void history!.undo());
  assert.equal(input().value, 'Frame 1');
  await type(input(), 'z');
  key('Enter');
  assert.equal(to.commits.at(-1)!.from, 'Frame 1', 'the next typing begins from the text undone to');
  // Nothing typed: the undo key passes to the history, which takes it.
  assert.equal(input().value, 'Frame 1z');
  assert.deepEqual(await appKeys(() => void key('z', { metaKey: true })), ['z']);
  assert.deepEqual([input().value, history!.index], ['Frame 1', 0], 'and the history went back');
});

test('in a form ↵ keeps the text and sends the form; alone it goes no further', async () => {
  const to = heard();
  const m = mount(h('form', null, h(One, { heard: to, name: 'title' })));
  focusByKeys(input());
  await type(input(), 'a');
  assert.equal(key('Enter').defaultPrevented, false);
  assert.equal(to.commits.length, 1);
  m.render(h(One, { heard: to }));
  focusByKeys(input());
  assert.equal(key('Enter').defaultPrevented, true);
});

test('⌘ ↵ (Ctrl ↵) in one line keeps the text and goes on to the application; in a Textarea it is the text’s alone', async () => {
  for (const command of [{ metaKey: true }, { ctrlKey: true }]) {
    const to = heard();
    const m = mount(h(One, { heard: to, row: {} }));
    focusByKeys(input());
    await type(input(), 'a');
    let prevented = true;
    assert.deepEqual(await appKeys(() => void (prevented = key('Enter', command).defaultPrevented)), ['Enter']);
    assert.deepEqual([to.commits.map((c) => c.value), prevented], [['Frame 1a'], false]);
    same(dom.document.activeElement, input());
    assert.deepEqual(await appKeys(() => void key('Enter', { ...command, shiftKey: true })), ['Enter']);
    assert.ok(large() === null, '⇧ with it opens nothing');
    m.unmount();
    const n = mount(h(One, { heard: heard(), area: true }));
    focusByKeys(input());
    assert.deepEqual(await appKeys(() => void key('Enter', command)), []);
    n.unmount();
  }
});

test('filled while nobody is in it, a text is kept at once', async () => {
  const to = heard();
  mount(h(One, { heard: to }));
  await typeInto(input(), 'Ada');
  assert.deepEqual([to.inputs.length, to.commits.map((c) => [c.from, c.value])], [1, [['Frame 1', 'Ada']]]);
});

test('the clear button empties the field as input; the commit comes with the session’s end', async () => {
  const to = heard();
  const m = mount(h(One, { heard: to, clearable: true }));
  press(m.find('.pu-textfield__end button')!);
  assert.deepEqual([to.inputs.map(([v]) => v), to.commits.length], [[''], 0]);
  same(dom.document.activeElement, input());
  assert.ok(m.find('.pu-textfield__end') === null, 'nothing left to clear');
  act(() => input().blur());
  assert.deepEqual(to.commits.map((c) => [c.from, c.value]), [['Frame 1', '']]);
});

test('mixed: Mixed as the placeholder until typed; the text it was given commits too, and so does an empty one once typed', async () => {
  const to = heard();
  const props = { label: 'Name', value: 'abc', mixed: true, onInput: (v: string, g: string) => void to.inputs.push([v, g]), onCommit: (c: Commit<string>) => void to.commits.push(c), onCancel: (v: string, g: string) => void to.cancels.push([v, g]) };
  mount(h(TextField, props));
  assert.deepEqual([input().value, input().placeholder], ['', 'Mixed']);
  focusByKeys(input());
  await type(input(), 'abc');
  key('Enter');
  assert.deepEqual(to.commits.map((c) => [c.from, c.value]), [['abc', 'abc']]);
  act(() => input().blur());
  assert.equal(to.commits.length, 1, 'focused and left untouched, nothing');
  focusByKeys(input());
  await type(input(), 'x');
  await typeInto(input(), '');
  act(() => input().blur());
  assert.deepEqual([to.commits.map((c) => c.value), to.cancels.length], [['abc', ''], 0]);
  // Emptied by the browser's undo it is back where it began: nothing was meant.
  focusByKeys(input());
  await type(input(), 'x');
  act(() => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input()), 'value')!.set!.call(input(), '');
    const event = new dom.Event('input', { bubbles: true });
    Object.defineProperty(event, 'inputType', { value: 'historyUndo' });
    input().dispatchEvent(event);
  });
  act(() => input().blur());
  assert.deepEqual([to.commits.length, to.cancels.length], [2, 1]);
});

test('an error or a reason that comes while a person types takes neither the focus nor the text', async () => {
  for (const row of [undefined, {}]) {
    const to = heard();
    const m = mount(h(One, { heard: to, ...(row ? { row } : {}) }));
    const field = input();
    focusByKeys(field);
    await type(field, 'a');
    m.render(h(One, { heard: to, error: 'Already taken', ...(row ? { row } : {}) }));
    same(dom.document.activeElement, field);
    assert.deepEqual([input().value, to.cancels.length], ['Frame 1a', 0]);
    m.unmount();
  }
});

test('what the application makes of an input does not move the caret: the field draws what was typed, then what it is given', async () => {
  function Upper() {
    const [value, setValue] = useState('a');
    return h(TextField, { label: 'Code', value, onInput: (v: string) => setValue(v.toUpperCase()), onCommit: (c: Commit<string>) => setValue(c.value.toUpperCase()) });
  }
  mount(h(Upper));
  focusByKeys(input());
  await type(input(), 'b');
  assert.equal(input().value, 'ab');
  key('Enter');
  assert.equal(input().value, 'AB');
});

/** A field whose application gives it what it likes, when it likes: `echoes`, and what is typed at once as well. */
function given(part: typeof TextField | typeof Textarea, echoes = true) {
  const to = heard();
  let set: (text: string) => void = () => {};
  function Field() {
    const [value, setValue] = useState('');
    set = setValue;
    const own = {
      label: 'Message',
      value,
      onInput: (v: string, g: string) => {
        to.inputs.push([v, g]);
        if (echoes) setValue(v);
      },
      onCommit: (c: Commit<string>) => void to.commits.push(c),
      onCancel: (v: string, g: string) => void to.cancels.push([v, g]),
    };
    return h(part as typeof TextField, own);
  }
  const m = mount(h(Field));
  const field = m.find<HTMLInputElement>('input, textarea')!;
  focusByKeys(field);
  return { to, field, set: (text: string) => act(() => set(text)), unmount: m.unmount };
}

test('emptied by its application while it is typed in, a field is empty and the typing over: neither ↵ nor leaving keeps what was typed', async () => {
  for (const part of [TextField, Textarea]) {
    const { to, field, set, unmount } = given(part);
    await type(field, 'hello');
    set('');
    assert.equal(field.value, '');
    key('Enter', { metaKey: part === Textarea });
    assert.ok(dom.document.activeElement === field, 'the keyboard stays');
    assert.deepEqual([to.commits.length, to.cancels.length], [0, 0]);
    // What is typed next is another typing.
    await type(field, 'b');
    act(() => field.blur());
    assert.deepEqual(to.commits.map(({ value, from }) => [value, from]), [['b', '']]);
    assert.equal(new Set(to.inputs.map(([, gesture]) => gesture)).size, 2);
    unmount();
  }
});

test('an empty text that is given back late answers the typing, and what is typed since stays; once all is given back it is the application’s own', async () => {
  const { field, set } = given(TextField, false);
  await type(field, 'a');
  await typeInto(field, '');
  await type(field, 'bc');
  for (const late of ['a', '', 'b', 'bc']) {
    set(late);
    assert.equal(field.value, 'bc', `given “${late}”`);
  }
  set('');
  assert.equal(field.value, '');
});

test('emptied in the middle of an input method’s word, the word is not cut: it is told whole as it ends', async () => {
  const { to, field, set } = given(TextField);
  await type(field, 'a');
  fire(field, new dom.Event('compositionstart', { bubbles: true }));
  set('');
  assert.equal(field.value, 'a');
  await typeInto(field, 'aに');
  assert.equal(field.value, 'aに');
  fire(field, new dom.Event('compositionend', { bubbles: true }));
  assert.equal(to.inputs.at(-1)![0], 'aに');
});

test('a label above, a hint under; an error takes the hint’s place, is the description, and is said once', () => {
  const m = mount(h(One, { heard: heard(), showLabel: true, hint: 'On the canvas', id: 'title' }));
  assert.equal(m.find<HTMLLabelElement>('label')!.htmlFor, 'title');
  assert.equal(input().id, 'title');
  assert.equal(dom.document.getElementById(input().getAttribute('aria-describedby')!)?.textContent, 'On the canvas');
  const region = () => dom.document.querySelector('[data-pop-ui-announcer]')?.textContent ?? '';
  m.render(h(One, { heard: heard(), showLabel: true, hint: 'On the canvas', id: 'title', error: 'Already taken' }));
  assert.equal(region(), 'Already taken');
  assert.equal(input().getAttribute('aria-invalid'), 'true');
  dom.document.querySelector('[data-pop-ui-announcer]')!.textContent = '';
  m.render(h(One, { heard: heard(), showLabel: true, hint: 'On the canvas', id: 'title', error: 'Already taken', placeholder: 'x' }));
  assert.equal(region(), '', 'not again while it stands');
});

test('a right click opens the text’s own menu, the row’s lines after it; Paste goes in at the caret, one session with the typing', async () => {
  const to = heard();
  Object.defineProperty(dom.navigator, 'clipboard', { configurable: true, value: { readText: () => Promise.resolve('XY'), writeText: () => Promise.resolve() } });
  const m = mount(h(One, { heard: to, row: {} }));
  focusByKeys(input());
  await type(input(), 'a');
  let event: MouseEvent | null = null;
  act(() => void (event = contextMenu(input())));
  assert.equal(event!.defaultPrevented, true);
  assert.deepEqual(m.all('[role="menuitem"]').map((l) => l.querySelector('.pu-menu__word')!.textContent), ['Cut', 'Copy', 'Paste', 'Select all', 'Reset to default']);
  assert.equal(to.commits.length, 0, 'the menu over it does not end the typing');
  act(() => input().setSelectionRange(0, 0));
  // As a browser's, it changes the text without the setter React watches.
  input().setRangeText = (text: string) => Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input()), 'value')!.set!.call(input(), text + input().value);
  await act(async () => m.find('[data-pu-line="field.paste"]')!.click());
  assert.deepEqual(to.inputs.map(([v]) => v), ['Frame 1a', 'XYFrame 1a']);
  assert.equal(to.inputs[0]![1], to.inputs[1]![1]);
  act(() => input().blur());
  assert.deepEqual(to.commits.map((c) => [c.from, c.value]), [['Frame 1', 'XYFrame 1a']]);
});

test('the row’s Reset over a text being typed: what was typed is kept first, then the reset begins from it', async () => {
  const to = heard();
  const m = mount(h(One, { heard: to, row: {} }));
  focusByKeys(input());
  await type(input(), 'a');
  key('F10', { shiftKey: true });
  assert.equal(m.all('[role="menuitem"]').length, 5, '⇧ F10 opens the same menu');
  act(() => m.find('[data-pu-line="reset"]')!.click());
  assert.deepEqual([to.commits.map((c) => c.value), input().value], [['Frame 1a'], 'Frame']);
  act(() => input().blur());
  assert.equal(to.commits.length, 1);
});

test('the row’s Reset over a text being typed begins from the text kept, for a store that applies only commits', async () => {
  const steps: [string, string][] = [];
  function Page() {
    const [value, setValue] = useState('Frame 1');
    const set = (to: string) => {
      steps.push([value, to]);
      setValue(to);
    };
    const menu = [{ id: 'more', label: 'More', items: [{ id: 'plain', label: 'Plain', onSelect: () => set('Plain') }] }];
    return h(ValueRow.Custom, { label: 'Name', onReset: () => set('Frame'), ...(steps.length > 2 ? { menu } : {}), children: h(TextField, { label: 'Name', value, onCommit: (c: Commit<string>) => set(c.value) }) });
  }
  const m = mount(h(Page));
  focusByKeys(input());
  await type(input(), 'a');
  act(() => void contextMenu(input()));
  act(() => m.find('[data-pu-line="reset"]')!.click());
  assert.deepEqual(steps, [['Frame 1', 'Frame 1a'], ['Frame 1a', 'Frame']]);
  await type(input(), 'b');
  key('Enter');
  await type(input(), 'c');
  act(() => void contextMenu(input()));
  act(() => m.find('[data-pu-line="more"]')!.click());
  act(() => m.find('[data-pu-line="plain"]')!.click());
  assert.deepEqual(steps.slice(3), [['Frameb', 'Framebc'], ['Framebc', 'Plain']], 'a line of a submenu too');
});

test('a line of the row’s menu is the one pressed, where two submenus, or two lines of one level, share an id', async () => {
  const ran: string[] = [];
  const line = (id: string, label: string) => ({ id, label, onSelect: () => void ran.push(label) });
  const menu = [
    { id: 'width', label: 'Width', items: [line('auto', 'Width auto')] },
    { id: 'height', label: 'Height', items: [line('fill', 'Height fill'), line('auto', 'Height auto')] },
    line('twin', 'First twin'),
    { type: 'separator' as const },
    line('twin', 'Second twin'),
  ];
  const m = mount(h(One, { heard: heard(), row: { menu } }));
  const at = (label: string) => m.all('[role="menuitem"]').find((l) => l.querySelector('.pu-menu__word')!.textContent === label)!;
  const open = () => act(() => void contextMenu(m.find('.pu-value-row__name')!));
  for (const [parent, child] of [['Width', 'Width auto'], ['Height', 'Height auto'], ['', 'First twin'], ['', 'Second twin']] as const) {
    open();
    if (parent) act(() => at(parent).click());
    act(() => at(child).click());
    assert.equal(ran.at(-1), child, 'by a press');
    open();
    act(() => at(parent || child).focus());
    fire(at(parent || child), new dom.PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse', pointerId: 1 }));
    if (parent) {
      key('ArrowRight');
      if (parent === 'Height') key('ArrowDown');
    }
    key('Enter');
    assert.equal(ran.at(-1), child, 'by the keys');
  }
  assert.equal(ran.length, 8);
});

test('the newest line of the same place runs; one the commit turned off does not; one that is gone runs as it was pressed', async () => {
  const ran: string[] = [];
  function Page(props: { after: 'same' | 'off' | 'fewer' }) {
    const [value, setValue] = useState('a');
    const kept = value !== 'a';
    const line = (label: string, more = {}) => ({ id: 'auto', label, onSelect: () => void ran.push(`${label}, ${value}`), ...more });
    const lines = [line('One', kept && props.after === 'off' ? { disabled: true } : {}), line('Two')];
    const menu = [{ id: 'size', label: 'Size', items: kept && props.after === 'fewer' ? lines.slice(1) : lines }];
    return h(ValueRow.Custom, { label: 'Name', menu, children: h(TextField, { label: 'Name', value, onCommit: (c: Commit<string>) => setValue(c.value) }) });
  }
  for (const [after, line, expected] of [['same', 'Two', ['Two, ab']], ['off', 'One', []], ['fewer', 'One', ['One, a']]] as const) {
    ran.length = 0;
    const m = mount(h(Page, { after }));
    focusByKeys(input());
    await type(input(), 'b');
    act(() => void contextMenu(input()));
    act(() => m.find('[data-pu-line="size"]')!.click());
    act(() => m.all('[data-pu-line="auto"]').find((l) => l.textContent!.startsWith(line))!.click());
    assert.deepEqual([ran, input().value], [expected, 'ab'], after);
    m.unmount();
  }
});

test('menu={false}: the row’s lines are not in the text’s menu', () => {
  const m = mount(h(One, { heard: heard(), row: { menu: false } }));
  act(() => void contextMenu(input()));
  assert.equal(m.all('[role="menuitem"]').length, 4);
});

test('a press elsewhere while the menu is open leaves the text: kept then', async () => {
  const to = heard();
  const m = mount(h('div', null, h(One, { heard: to }), h('p', { id: 'ground' })));
  focusByKeys(input());
  await type(input(), 'a');
  act(() => void contextMenu(input()));
  assert.equal(to.commits.length, 0);
  fire(m.find('#ground')!, new dom.PointerEvent('pointerdown', { bubbles: true, pointerType: 'mouse', pointerId: 1 }));
  assert.deepEqual(to.commits.map((c) => c.value), ['Frame 1a']);
});

test('under a finger its menu is a sheet: the keyboard on the sheet’s own grabber or button is in the menu still, and the typing goes on', async () => {
  const to = heard();
  const m = mount(h(One, { heard: to, start: 'Long' }), (host) => host.setAttribute('data-density', 'touch'));
  focusByKeys(input());
  await typeInto(input(), 'Longer');
  act(() => void contextMenu(input()));
  const menu = m.find('[data-pu-menu]')!;
  const sheet = menu.closest('.pu-sheet-layer')!;
  const beside = Array.from(sheet.querySelectorAll<HTMLElement>('button, [tabindex]')).filter((el) => !menu.contains(el) && !el.contains(menu));
  assert.ok(beside.length > 0, 'the sheet has something of its own');
  for (const el of beside) {
    act(() => el.focus());
    if (dom.document.activeElement !== el) continue;
    assert.deepEqual([to.commits.length, to.cancels.length], [0, 0], el.className);
  }
  assert.ok(beside.includes(dom.document.activeElement as HTMLElement));
  key('Escape');
  await typeInto(input(), 'Longest');
  focusByKeys(input());
  key('Enter');
  assert.deepEqual([to.commits.map((c) => [c.from, c.value]), to.cancels.length], [[['Long', 'Longest']], 0]);
});

test('inside a context-menu provider its menu is the provider’s, and the typing goes on under it', async () => {
  const to = heard();
  const registry = defineMenus({ commands: { a: { label: 'Window line', run() {} } }, menus: { w: ['a'] }, window: 'w' });
  const m = mount(h(ContextMenuProvider, { registry, children: h(One, { heard: to, row: {} }) }));
  focusByKeys(input());
  await type(input(), 'a');
  act(() => void contextMenu(input()));
  assert.equal(m.all('[role="menu"]').length, 1);
  assert.deepEqual(m.all('[role="menuitem"]').map((l) => l.querySelector('.pu-menu__word')!.textContent), ['Cut', 'Copy', 'Paste', 'Select all', 'Reset to default']);
  assert.equal(to.commits.length, 0);
  act(() => m.find('[data-pu-line="reset"]')!.click());
  assert.deepEqual([to.commits.map((c) => c.value), input().value], [['Frame 1a'], 'Frame']);
});

test('a finger’s hold in a text is the system’s', () => {
  const m = mount(h(One, { heard: heard() }));
  const event = new dom.PointerEvent('contextmenu', { bubbles: true, cancelable: true, pointerType: 'touch' });
  fire(input(), event);
  assert.deepEqual([event.defaultPrevented, m.all('[role="menu"]').length], [false, 0]);
});

test('⇧ ↵ opens the larger field: typing there is the row’s, its breaks kept; Esc closes it first, leaving commits once', async () => {
  const to = heard();
  const m = mount(h(One, { heard: to, row: {} }));
  placeAt(input(), { left: 800, top: 200, width: 136, height: 24 });
  focusByKeys(input());
  await type(input(), 'a');
  key('Enter', { shiftKey: true });
  same(dom.document.activeElement, large());
  assert.equal(large()!.value, 'Frame 1a');
  assert.equal(m.find('.pu-textfield')!.getAttribute('data-expanded'), 'true');
  assert.equal(key('Enter').defaultPrevented, false, 'a new line');
  await typeInto(large() as unknown as HTMLInputElement, 'Frame 1a\nand');
  assert.equal(input().value, 'Frame 1a and');
  key('Escape');
  assert.ok(large() === null);
  assert.deepEqual([to.commits.length, to.cancels.length], [0, 0]);
  same(dom.document.activeElement, input());
  await typeInto(input(), 'Frame 1a and x');
  act(() => input().blur());
  assert.deepEqual(to.commits.map((c) => [c.from, c.value]), [['Frame 1', 'Frame 1a\nand x']]);
  assert.ok(to.inputs.every(([, g]) => g === to.commits[0]!.gesture));
});

test('the larger field closed by ⌘ ↵ or a press outside keeps the text, once; Esc twice puts it back', async () => {
  const to = heard();
  mount(h(One, { heard: to, row: {} }));
  focusByKeys(input());
  key('Enter', { shiftKey: true });
  await typeInto(large() as unknown as HTMLInputElement, 'One');
  key('Enter', { metaKey: true });
  assert.ok(large() === null);
  assert.deepEqual(to.commits.map((c) => c.value), ['One']);
  key('Enter', { shiftKey: true });
  await typeInto(large() as unknown as HTMLInputElement, 'Two');
  fire(dom.document.body, new dom.PointerEvent('pointerdown', { bubbles: true, pointerType: 'mouse', pointerId: 1 }));
  assert.ok(large() === null);
  assert.deepEqual(to.commits.map((c) => c.value), ['One', 'Two']);
  focusByKeys(input());
  key('Enter', { shiftKey: true });
  await typeInto(large() as unknown as HTMLInputElement, 'Three');
  key('Escape');
  key('Escape');
  assert.deepEqual([to.commits.length, to.cancels.map(([v]) => v), input().value], [2, ['Two'], 'Two']);
});

test('the button of the larger field is there only where the text is cut; outside a row ⇧ ↵ is ↵', () => {
  const cut = (yes: boolean) => {
    Object.defineProperty(input(), 'scrollWidth', { configurable: true, value: yes ? 300 : 100 });
    Object.defineProperty(input(), 'clientWidth', { configurable: true, value: 100 });
  };
  const m = mount(h(One, { heard: heard(), row: {} }));
  assert.ok(m.find('.pu-textfield__end--expand') === null);
  cut(true);
  focusByKeys(input());
  assert.equal(m.find('.pu-textfield__end--expand button')!.getAttribute('aria-label'), 'Edit in a larger field');
  press(m.find('.pu-textfield__end--expand button')!);
  same(dom.document.activeElement, large());
  m.render(h(One, { heard: heard() }));
  assert.ok(m.find('.pu-textfield__end--expand') === null);
  focusByKeys(input());
  key('Enter', { shiftKey: true });
  assert.ok(large() === null);
});

test('the button of the larger field closes it as it opened it, and keeps the text', async () => {
  const to = heard();
  const m = mount(h(One, { heard: to, row: {} }));
  Object.defineProperty(input(), 'scrollWidth', { configurable: true, value: 300 });
  Object.defineProperty(input(), 'clientWidth', { configurable: true, value: 100 });
  focusByKeys(input());
  const button = () => m.find('.pu-textfield__end--expand button')!;
  press(button());
  await typeInto(large() as unknown as HTMLInputElement, 'One');
  assert.equal(button().getAttribute('aria-expanded'), 'true');
  press(button());
  assert.ok(large() === null, 'the press closed it, and its click did not open it again');
  assert.equal(button().getAttribute('aria-expanded'), 'false');
  assert.deepEqual(to.commits.map((c) => c.value), ['One']);
  same(dom.document.activeElement, input());
  press(button());
  assert.ok(large() !== null);
  await typeInto(large() as unknown as HTMLInputElement, 'Two');
  act(() => button().click());
  assert.ok(large() === null, 'pressed with no pointer, the same');
  // A press that closed it and slid off made no click: the keyboard's next press is its own.
  act(() => button().click());
  fire(button(), new dom.PointerEvent('pointerdown', { bubbles: true, pointerType: 'mouse', pointerId: 1 }));
  assert.ok(large() === null);
  act(() => button().click());
  assert.ok(large() !== null);
  assert.deepEqual(to.commits.map((c) => c.value), ['One', 'Two']);
});

test('a password never opens in a larger field, and its text is nowhere on the page but in the field', async () => {
  const secret = 'hunter-22-and-more';
  const m = mount(h(One, { heard: heard(), row: { about: 'For the account' }, type: 'password', expand: true, start: secret, error: 'Too short' }));
  Object.defineProperty(input(), 'scrollWidth', { configurable: true, value: 300 });
  Object.defineProperty(input(), 'clientWidth', { configurable: true, value: 100 });
  focusByKeys(input());
  await type(input(), 'x');
  assert.ok(m.find('.pu-textfield__end--expand') === null);
  assert.equal(input().getAttribute('aria-keyshortcuts'), null);
  key('Enter', { shiftKey: true });
  assert.ok(large() === null);
  fire(input(), new dom.PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse', pointerId: 1 }));
  act(() => input().setSelectionRange(0, 6));
  act(() => void contextMenu(input()));
  const off = (id: string) => m.find(`[data-pu-line="field.${id}"]`)!.getAttribute('aria-disabled');
  assert.deepEqual([off('cut'), off('copy'), off('paste')], ['true', 'true', null]);
  // Every word and every attribute drawn, the menu and the live region with them, but the field's own value.
  const page = dom.document.documentElement.cloneNode(true) as HTMLElement;
  page.querySelector('.pu-textfield__input')!.removeAttribute('value');
  assert.equal(page.outerHTML.includes('hunter'), false);
});

test('a text shown plainly in its larger field and made a password meanwhile is kept, and the larger field goes', async () => {
  const to = heard();
  const m = mount(h(One, { heard: to, row: {} }));
  focusByKeys(input());
  key('Enter', { shiftKey: true });
  await typeInto(large() as unknown as HTMLInputElement, 'One');
  m.render(h(One, { heard: to, row: {}, type: 'password' }));
  assert.ok(large() === null);
  assert.deepEqual([to.commits.map((c) => c.value), to.cancels.length], [['One'], 0]);
  m.render(h(One, { heard: to, row: {} }));
  focusByKeys(input());
  key('Enter', { shiftKey: true });
  await typeInto(large() as unknown as HTMLInputElement, 'Two');
  m.render(h(One, { heard: to, row: {}, disabled: 'Locked' }));
  assert.ok(large() === null);
  assert.deepEqual([to.commits.length, to.cancels.length], [1, 1], 'turned off, it is put back');
});

test('under a finger the larger field is a modal sheet at full; Done keeps the text', async () => {
  const to = heard();
  const m = mount(h(One, { heard: to, row: {}, start: 'Long' }), (host) => host.setAttribute('data-density', 'touch'));
  Object.defineProperty(input(), 'scrollWidth', { configurable: true, value: 300 });
  Object.defineProperty(input(), 'clientWidth', { configurable: true, value: 100 });
  focusByKeys(input());
  act(() => input().blur());
  press(m.find('.pu-textfield__end--expand button')!, { pointerType: 'touch' });
  const sheet = m.find('.pu-sheet[data-modal]')!;
  assert.equal(sheet.getAttribute('data-detent'), 'full');
  same(dom.document.activeElement, large());
  await typeInto(large() as unknown as HTMLInputElement, 'Longer');
  press(m.find('.pu-sheet__done')!, { pointerType: 'touch' });
  assert.deepEqual(to.commits.map((c) => [c.from, c.value]), [['Long', 'Longer']]);
  same(dom.document.activeElement, m.find('.pu-textfield__end--expand button'), 'not the field: no keyboard comes up again');
  // Esc from a keyboard beside the phone: the field's leaving will not come, so the text is kept as it closes.
  press(m.find('.pu-textfield__end--expand button')!, { pointerType: 'touch' });
  await typeInto(large() as unknown as HTMLInputElement, 'Longest');
  key('Escape');
  assert.deepEqual(to.commits.map((c) => c.value), ['Longer', 'Longest']);
});

test('under a finger, typed in the row and then on in the larger field: one session, one commit', async () => {
  const to = heard();
  const m = mount(h(One, { heard: to, row: {}, start: 'Long' }), (host) => host.setAttribute('data-density', 'touch'));
  Object.defineProperty(input(), 'scrollWidth', { configurable: true, value: 300 });
  Object.defineProperty(input(), 'clientWidth', { configurable: true, value: 100 });
  focusByKeys(input());
  await typeInto(input(), 'Longer');
  act(() => m.find('.pu-textfield__end--expand button')!.click());
  same(dom.document.activeElement, large());
  assert.equal(to.commits.length, 0, 'the field was left for its own larger one');
  await typeInto(large() as unknown as HTMLInputElement, 'Longest');
  press(m.find('.pu-sheet__done')!, { pointerType: 'touch' });
  assert.deepEqual([to.commits.map((c) => [c.from, c.value]), to.cancels.length], [[['Long', 'Longest']], 0]);
});

test('an edit of the one line keeps the breaks it did not reach', () => {
  const text = 'one\ntwo\r\nthree';
  const shown = 'one two  three';
  assert.equal(editedLine(text, shown, 'one two  three!'), 'one\ntwo\r\nthree!');
  assert.equal(editedLine(text, shown, 'one 2  three'), 'one\n2\r\nthree');
  assert.equal(editedLine(text, shown, 'onetwo  three'), 'onetwo\r\nthree');
  assert.equal(editedLine(text, shown, ''), '');
  assert.equal(editedLine('aa', 'aa', 'aaa'), 'aaa');
});

test('Textarea: ↵ is a new line and stays in the field; ⌘ ↵ keeps, focus staying', async () => {
  const to = heard();
  mount(h(One, { heard: to, area: true }));
  focusByKeys(input());
  await appKeys(async () => {
    assert.equal(key('Enter').defaultPrevented, false);
  }).then((names) => assert.deepEqual(names, []));
  await typeInto(input(), 'Frame 1\n2');
  assert.equal(to.commits.length, 0);
  key('Enter', { metaKey: true });
  assert.deepEqual(to.commits.map((c) => c.value), ['Frame 1\n2']);
  same(dom.document.activeElement, input());
});

test('Textarea: where the browser does not size a field by its text, it is measured after each change', async () => {
  let tall = 68;
  Object.defineProperty(dom, 'CSS', { configurable: true, value: { supports: () => false } });
  const own = Object.getOwnPropertyDescriptor(dom.Element.prototype, 'scrollHeight');
  Object.defineProperty(dom.Element.prototype, 'scrollHeight', { configurable: true, get: () => tall });
  try {
    const m = mount(h(One, { heard: heard(), area: true, rows: 3 }));
    assert.equal(area().style.height, '68px');
    tall = 104;
    await typeInto(input(), 'a\nb\nc\nd');
    assert.equal(area().style.height, '104px');
    assert.equal(area().style.getPropertyValue('--pu-field-lines'), '12');
    m.render(h(One, { heard: heard(), area: true, rows: 2, grow: 0 }));
    assert.equal(area().hasAttribute('data-grow'), false, 'grow 0 keeps its rows, with a grip');
  } finally {
    delete (dom as unknown as Record<string, unknown>).CSS;
    if (own) Object.defineProperty(dom.Element.prototype, 'scrollHeight', own);
    else delete (dom.Element.prototype as unknown as Record<string, unknown>).scrollHeight;
  }
});

test('Textarea: how many characters are left is shown, and said once the typing pauses near the end', async () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const m = mount(h(One, { heard: heard(), area: true, start: '', maxLength: 30 }));
    const region = () => dom.document.querySelector('[data-pop-ui-announcer]')?.textContent ?? '';
    await typeInto(input(), '12345');
    assert.equal(m.find('.pu-textarea__count')!.textContent, '25');
    await act(async () => mock.timers.tick(1000));
    assert.doesNotMatch(region(), /left/, 'far from the end nothing is said');
    await typeInto(input(), '12345678901');
    await typeInto(input(), '123456789012');
    assert.doesNotMatch(region(), /left/);
    await act(async () => mock.timers.tick(1000));
    assert.equal(region(), '18 characters left');
  } finally {
    mock.timers.reset();
  }
});

test('off, loading and keyed: natively off; readable with its reason; a still well; tinted in a keyed row', () => {
  const m = mount(h(One, { heard: heard(), disabled: true }));
  assert.equal(input().disabled, true);
  m.render(h(One, { heard: heard(), disabled: 'Locked' }));
  assert.deepEqual([input().disabled, input().readOnly, input().getAttribute('aria-disabled')], [false, true, 'true']);
  assert.equal(dom.document.getElementById(input().getAttribute('aria-describedby')!)?.textContent, 'Locked');
  m.render(h(One, { heard: heard(), loading: true }));
  assert.ok(m.find('.pu-textfield__input') === null);
  assert.equal(m.find('.pu-textfield__well')!.getAttribute('aria-busy'), 'true');
  m.render(h(One, { heard: heard(), row: { keyed: 'some' } }));
  assert.equal(m.find('.pu-textfield')!.getAttribute('data-keyed'), 'some');
});
