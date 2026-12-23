// Keys bound by useKeys, from the press of any of the world's keyboards to the one handler that hears it: the matcher in a page,
// who hears a press and in what order, what a text and a control keep, layers and quiets, keys held and let go, and what it
// costs: one listener a document, one look-up a press, and nothing drawn.
import { dom } from './dom.test-helper.ts';
import { BOARDS } from './keyboards.test-helper.ts';
import { typeInto } from './consumers.test-helper.ts';
import { attachedListeners } from './listeners.test-helper.ts';
import { cleanup, fire, mount, press } from './render.test-helper.ts';
import { type, type Press } from './typist.test-helper.ts';
import { afterEach, beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, StrictMode, useRef, useState, type ReactNode } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { renderToString } from 'react-dom/server';
import { Button } from './button.ts';
import { registerField } from './fields.ts';
import { useLayer } from './layers.ts';
import { isKept, type KeyPress } from './match-keys.ts';
import { Menu } from './menu.ts';
import { Popover } from './popover.ts';
import { Select } from './select.ts';
import { TextField } from './text-field.ts';
import { useHistory } from './use-history.ts';
import { useKeys, useQuietKeys, type KeyBinding, type UseKeysOptions } from './use-keys.ts';

const doc = dom.document;
const on = (os: string): void => doc.documentElement.setAttribute('data-os', os);
const find = (selector: string): HTMLElement => doc.querySelector<HTMLElement>(selector)!;
/** Puts the keyboard on an element, and gives it back. */
const at = (selector: string): HTMLElement => {
  const element = find(selector);
  act(() => element.focus());
  return element;
};

let ran: string[] = [];
/** What a developer is told, kept from the tests' own words. */
let told: string[] = [];
const { warn } = console;
beforeEach(() => {
  ran = [];
  told = [];
  on('mac');
  console.warn = (...words: unknown[]) => void told.push(words.join(' '));
});
afterEach(() => {
  cleanup();
  // What a test left down is let go.
  fire(dom, new dom.Event('blur'));
  mock.timers.reset();
  console.warn = warn;
});
/** What has run since the last time of asking. */
const heard = (): string[] => ran.splice(0);

/** A binding that says it ran. */
const says = (keys: string | readonly string[], name: string, more: Partial<KeyBinding> = {}): KeyBinding => ({ keys, run: () => void ran.push(name), ...more }) as KeyBinding;
/** One that had nothing to act on. */
const passes = (keys: string, name: string): KeyBinding => ({ keys, run: () => (ran.push(name), false) });

function Keys({ bind, ...options }: { bind: readonly KeyBinding[] } & UseKeysOptions): null {
  useKeys(bind, options);
  return null;
}
/** A panel with keys of its own. */
function Panel({ id, bind = [], children, ...options }: { id: string; bind?: readonly KeyBinding[]; children?: ReactNode } & UseKeysOptions): ReactNode {
  const place = useRef<HTMLDivElement>(null);
  useKeys(bind, { place, ...options });
  return h('div', { ref: place, id, tabIndex: -1 }, children);
}
const button = (id: string, more: Record<string, unknown> = {}): ReactNode => h('button', { key: id, id, type: 'button', ...more }, id);

// ------------------------------------------------------------------------------------------------ the matcher, in a page

const EVERY = [...new Set(BOARDS.flatMap(({ rows }) => rows.flatMap(([, , , is]) => is.split('  ').filter(Boolean))))];

for (const { board, on: os, rows } of BOARDS) {
  test(`${board}: a press runs what is bound to it, and nothing else`, () => {
    on(os);
    // Off a Mac ⌃ is Ctrl as ⌘ is: a table writes such a key with ⌘.
    mount(h(Keys, { bind: EVERY.filter((keys) => os === 'mac' || !keys.includes('⌃')).map((keys) => passes(keys, keys)) }));
    press(doc.body); // ⇥ is a key like any other once the page was pressed
    for (const [held, key, code, is, keyCode] of rows) {
      type(doc.body, [held, key, code, keyCode]);
      const bound = is.split('  ').filter((keys) => keys && !isKept(keys, os));
      assert.deepEqual(heard().sort(), bound.sort(), `${held} ${key} (${code})`);
    }
  });
}

test('⌘ Z is ⌘ on a Mac and Ctrl elsewhere, with nothing else held', () => {
  mount(h(Keys, { bind: [says('⌘ Z', 'undo'), says('⇧ ⌘ Z', 'redo')] }));
  type(doc.body, ['⌘', 'z', 'KeyZ', 90]);
  type(doc.body, ['⌃', 'z', 'KeyZ', 90]);
  type(doc.body, ['⇧⌘', 'z', 'KeyZ', 90]);
  assert.deepEqual(heard(), ['undo', 'redo']);
  on('windows');
  type(doc.body, ['Ctrl', 'z', 'KeyZ', 90]);
  type(doc.body, ['Win', 'z', 'KeyZ', 90]);
  type(doc.body, ['Ctrl Shift', 'Z', 'KeyZ', 90]);
  assert.deepEqual(heard(), ['undo', 'redo'], 'the page is another system’s from one press to the next');
});

test('the surest reading of a press is asked first, whichever was bound last', () => {
  // On a US Mac ⇧ ⌘ and the key of / types "/": ⇧ ⌘ / before ⌘ ?.
  mount([h(Keys, { key: 'a', bind: [says('⇧ ⌘ /', 'slash')] }), h(Keys, { key: 'b', bind: [says('⌘ ?', 'help')] })]);
  type(doc.body, ['⇧⌘', '/', 'Slash']);
  assert.deepEqual(heard(), ['slash']);
});

test('what AltGr writes: a sign is that sign, in no text; a letter is nobody’s; and nothing is a chord of Ctrl and Alt', () => {
  on('windows');
  mount([h('input', { key: 'i', id: 'i' }), h(Keys, { key: 'k', bind: ['Q', '⌥ ⌘ Q', '@', '⌥ ⌘ @', 'L', '⌥ ⌘ L'].map((keys) => says(keys, keys)) })]);
  // Browsers say AltGraph alone; older ones say that Ctrl and Alt are held as well, as Windows tells them.
  for (const held of ['AltGr', 'Ctrl Alt AltGr']) {
    assert.ok(type(doc.body, [held, '@', 'KeyQ', 81]).defaultPrevented);
    assert.deepEqual(heard(), ['@'], held);
    assert.ok(!type(doc.body, [held, 'ł', 'KeyL', 76]).defaultPrevented);
    assert.ok(!type(doc.body, [held, 'Dead', 'KeyL', 76]).defaultPrevented);
    assert.ok(!type(at('#i'), [held, '@', 'KeyQ', 81]).defaultPrevented);
    act(() => find('#i').blur());
    assert.deepEqual(heard(), [], held);
  }
  type(doc.body, ['Ctrl Alt', 'q', 'KeyQ', 81]);
  assert.deepEqual(heard(), ['⌥ ⌘ Q'], 'Ctrl and Alt by hand are the chord');
});

test('what an input method is given is its own, and a keydown that says nothing is nobody’s', () => {
  mount(h(Keys, { bind: [says('↵', 'enter'), says('Esc', 'escape', { inFields: true }), says('A', 'letter')] }));
  const send = (key: string, more: object): void => fire(doc.body, new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key, ...more }));
  send('Enter', { isComposing: true });
  send('a', { isComposing: true });
  send('Process', { code: 'KeyA' });
  send('Escape', { keyCode: 229 });
  // Chrome, as it fills in a form.
  fire(doc.body, new dom.Event('keydown', { bubbles: true, cancelable: true }));
  fire(doc.body, new dom.Event('keyup', { bubbles: true, cancelable: true }));
  assert.deepEqual(heard(), []);
  send('Enter', {});
  assert.deepEqual(heard(), ['enter']);
});

// ----------------------------------------------------------------------------------------------- who hears a press

test('a press is taken by one: the browser does nothing with it; a handler that says false passes it on, to the browser at last', () => {
  mount([h(Keys, { key: 'a', bind: [passes('K', 'first drawn')] }), h(Keys, { key: 'b', bind: [says('K', 'then')] }), h(Keys, { key: 'c', bind: [passes('K', 'last drawn')] })]);
  assert.ok(type(doc.body, ['', 'k', 'KeyK', 75]).defaultPrevented);
  assert.deepEqual(heard(), ['last drawn', 'then']);
  cleanup();
  mount(h(Keys, { bind: [passes('K', 'one'), passes('K', 'two')] }));
  assert.ok(!type(doc.body, ['', 'k', 'KeyK', 75]).defaultPrevented);
  assert.deepEqual(heard(), ['one', 'two'], 'in one list, in its order');
});

test('a press that is two of a binding’s keys asks it once', () => {
  mount(h(Keys, { bind: [{ keys: ['?', '⇧ ?', '⇧ /'], run: () => (ran.push('help'), false) }] }));
  type(doc.body, ['⇧', '?', 'Slash']);
  assert.deepEqual(heard(), ['help']);
  assert.deepEqual(told, [], 'nor is it two bindings');
});

test('what is drawn inside another is asked before it: a child’s keys are nearer than its parent’s', () => {
  function Parent({ children }: { children?: ReactNode }): ReactNode {
    useKeys([says('K', 'parent')]);
    return children;
  }
  mount(h(Parent, null, h(Keys, { bind: [passes('K', 'child')] })));
  type(doc.body, ['', 'k', 'KeyK', 75]);
  assert.deepEqual(heard(), ['child', 'parent']);
});

test('a handler gets the press in plain facts, and what had the keyboard', () => {
  let got: KeyPress | undefined;
  mount([button('b'), h(Keys, { key: 'k', bind: [{ keys: '⇧ ⌘ 1', run: (one) => void (got = one) }] })]);
  type(at('#b'), ['⇧⌘', '1', 'Digit1']);
  assert.ok(got?.target === find('#b'));
  assert.deepEqual({ ...got, target: null }, { key: '1', code: 'Digit1', altKey: false, ctrlKey: false, metaKey: true, shiftKey: true, repeat: false, target: null });
  type(doc.body, ['⇧⌘', '1', 'Digit1']);
  assert.ok(got?.target === null, 'the page itself is nothing in particular');
});

test('a part that took the press ends it; one that stops it is not gone round', () => {
  mount([button('takes', { onKeyDown: (e: Event) => e.preventDefault() }), button('stops', { onKeyDown: (e: Event) => e.stopPropagation() }), h(Keys, { key: 'k', bind: [says('K', 'window')] })]);
  type(at('#takes'), ['', 'k', 'KeyK', 75]);
  type(at('#stops'), ['', 'k', 'KeyK', 75]);
  assert.deepEqual(heard(), []);
});

test('capture hears a press before the page does, and only while something asks is there a listener for it', () => {
  const count = attachedListeners();
  const parts = (early: boolean): ReactNode => [button('takes', { onKeyDown: (e: Event) => (ran.push('part'), e.preventDefault()) }), h(Keys, { key: 'k', bind: [passes('K', 'early')], capture: early }), h(Keys, { key: 'l', bind: [says('K', 'after')] })];
  const m = mount(parts(true));
  assert.equal(count.byType()['document keydown'], 2);
  type(at('#takes'), ['', 'k', 'KeyK', 75]);
  assert.deepEqual(heard(), ['early', 'part'], 'let by, the press is the part’s, and ends there');
  m.render(parts(false));
  assert.equal(count.byType()['document keydown'], 1);
  type(at('#takes'), ['', 'k', 'KeyK', 75]);
  assert.deepEqual(heard(), ['part']);
  count.stop();
});

test('the panel that has the keyboard before the window, the innermost first', () => {
  mount(h(Panel, { id: 'outer', bind: [passes('K', 'outer')] }, h(Panel, { id: 'inner', bind: [passes('K', 'inner')] }, button('b')), h(Panel, { id: 'other', bind: [says('K', 'other')] }), h(Keys, { bind: [says('K', 'window')] })));
  type(at('#b'), ['', 'k', 'KeyK', 75]);
  assert.deepEqual(heard(), ['inner', 'outer', 'window']);
});

test('with the keyboard on the page itself, the panel that was pressed last; anywhere else, only where the keyboard is', () => {
  mount([h(Panel, { key: 'a', id: 'layers', bind: [says('⌘ A', 'layers')] }, h('p', { id: 'ground' })), h(Panel, { key: 'b', id: 'keys', bind: [says('⌘ A', 'keys')] }, button('b')), h(Keys, { key: 'c', bind: [says('⌘ A', 'window')] })]);
  const all = (from: Element): string[] => (type(from, ['⌘', 'a', 'KeyA', 65]), heard());
  assert.deepEqual(all(doc.body), ['window']);
  press(find('#ground'));
  assert.deepEqual(all(doc.body), ['layers']);
  assert.deepEqual(all(at('#b')), ['keys'], 'the keyboard is in another panel');
  act(() => (doc.activeElement as HTMLElement).blur());
  assert.deepEqual(all(doc.body), ['layers']);
  press(doc.body);
  assert.deepEqual(all(doc.body), ['window']);
  // A finger is a pointer like another.
  press(find('#ground'), { pointerType: 'touch' });
  assert.deepEqual(all(doc.body), ['layers']);
  find('#layers').hidden = true;
  assert.deepEqual(all(doc.body), ['window'], 'a panel folded away is not where the person is');
});

test('a panel folded away after it was pressed hears no more; the one round it does', () => {
  mount(h(Panel, { id: 'outer', bind: [says('K', 'outer')] }, h(Panel, { id: 'inner', bind: [says('K', 'inner')] }, h('p', { id: 'word' }, 'Glow'))));
  press(find('#word'));
  type(doc.body, ['', 'k', 'KeyK', 75]);
  find('#inner').hidden = true;
  type(doc.body, ['', 'k', 'KeyK', 75]);
  assert.deepEqual(heard(), ['inner', 'outer']);
  // Nor one that is drawn and out of reach.
  find('#inner').hidden = false;
  find('#inner').setAttribute('inert', '');
  type(doc.body, ['', 'k', 'KeyK', 75]);
  assert.deepEqual(heard(), ['outer']);
});

test('a press that gives the keyboard to what stands round a panel (a sheet, a popover, a <main>) is a press in the panel', () => {
  function Bare({ folded }: { folded: boolean }): ReactNode {
    const place = useRef<HTMLDivElement>(null);
    useKeys([says('K', 'panel')], { place });
    return h('div', { ref: place, hidden: folded }, h('p', { id: 'word' }, 'Glow'));
  }
  const page = (folded = false): ReactNode => [h('main', { key: 'm', id: 'round', tabIndex: -1 }, h(Bare, { folded })), button('b'), h(Keys, { key: 'k', bind: [says('K', 'window')] })];
  const K = (from: Element): string[] => (type(from, ['', 'k', 'KeyK', 75]), heard());
  const m = mount(page());
  assert.deepEqual(K(at('#round')), ['window'], 'nothing was pressed yet');
  press(find('#word'));
  assert.deepEqual(K(at('#round')), ['panel']);
  assert.deepEqual(K(at('#b')), ['window'], 'the keyboard has gone on');
  m.render(page(true));
  assert.deepEqual(K(at('#round')), ['window'], 'folded away since');
});

test('a panel drawn in another window takes its keys along, and leaves nothing behind', () => {
  const other = doc.implementation.createHTMLDocument('');
  const { addEventListener, removeEventListener } = other;
  /** How many hear a key there. */
  let there = 0;
  Object.assign(other, {
    addEventListener: (...args: Parameters<Document['addEventListener']>) => ((there += Number(args[0] === 'keydown')), addEventListener.apply(other, args)),
    removeEventListener: (...args: Parameters<Document['removeEventListener']>) => ((there -= Number(args[0] === 'keydown')), removeEventListener.apply(other, args)),
  });
  function Panels({ where, keys = 'K' }: { where: Document; keys?: string }): ReactNode {
    const place = useRef<HTMLDivElement>(null);
    useKeys([says(keys, 'here')], { place });
    return createPortal(h('div', { ref: place }, button('b')), where.body);
  }
  const count = attachedListeners();
  const m = mount(h(Panels, { where: doc }));
  m.render(h(Panels, { where: other }));
  assert.deepEqual(count.byType(), {});
  const taps = (inside: Element, ...press: Press): void => void [false, true].forEach((up) => type(inside, press, { up }));
  taps(other.querySelector('#b')!, '', 'k', 'KeyK', 75);
  assert.deepEqual(heard(), ['here']);
  m.render(h(Panels, { where: other, keys: 'A' }));
  taps(other.querySelector('#b')!, '', 'k', 'KeyK', 75);
  taps(other.querySelector('#b')!, '', 'a', 'KeyA', 65);
  assert.deepEqual(heard(), ['here']);
  // And back, with another key at once.
  m.render(h(Panels, { where: doc, keys: 'B' }));
  taps(find('#b'), '', 'b', 'KeyB', 66);
  assert.deepEqual(heard(), ['here']);
  assert.equal(there, 0);
  m.render(h(Panels, { where: other, keys: 'B' }));
  assert.equal(there, 1);
  m.render(null);
  assert.equal(there, 0);
  count.stop();
});

test('given another panel for its place, its keys answer there', () => {
  function Moves({ second }: { second: boolean }): ReactNode {
    const [one, two] = [useRef<HTMLDivElement>(null), useRef<HTMLDivElement>(null)];
    useKeys([says('K', 'here')], { place: second ? two : one });
    return [h('div', { key: 1, ref: one }, button('first')), h('div', { key: 2, ref: two }, button('second'))];
  }
  const m = mount(h(Moves, { second: false }));
  const both = (): string[] => ['#first', '#second'].map((id) => (type(at(id), ['', 'k', 'KeyK', 75]), heard().join()));
  assert.deepEqual(both(), ['here', '']);
  m.render(h(Moves, { second: true }));
  assert.deepEqual(both(), ['', 'here']);
});

test('a popover stands in what opened it, though it is drawn at the end of the page', () => {
  mount([h(Panel, { key: 'p', id: 'line', bind: [says('K', 'panel')] }, h(Popover, { label: 'Key', trigger: button('open') as never, children: [button('in'), h('p', { key: 't', id: 'words' }, 'Words')] })), h(Keys, { key: 'k', bind: [says('K', 'window')] })]);
  press(find('#open'));
  assert.ok(!find('#line').contains(find('#in')));
  type(at('#in'), ['', 'k', 'KeyK', 75]);
  assert.deepEqual(heard(), ['panel']);
});

test('a letter typed in a text runs nothing, but for what is bound for texts too; a chord runs; the text’s own chords never', () => {
  mount([
    h('input', { key: 'i', id: 'i' }),
    h('textarea', { key: 't', id: 't' }),
    h('div', { key: 'c', id: 'c', contentEditable: true, suppressContentEditableWarning: true, tabIndex: 0 }, 'x'),
    h('div', { key: 'r', id: 'r', role: 'textbox', tabIndex: 0 }),
    h('div', { key: 's', id: 's', role: 'searchbox', tabIndex: 0 }),
    h('input', { key: 'o', id: 'o', readOnly: true }),
    h(Keys, { key: 'k', bind: [says('K', 'letter'), says('⇧ 1', 'digit'), says('↵', 'enter'), says('⌥ A', 'alt'), says('⌘ K', 'chord'), says('↓', 'both', { inFields: true }), ...['⌘ A', '⌘ C', '⌘ V', '⌘ X', '⌘ Z', '⇧ ⌘ Z'].map((keys) => says(keys, keys, { inFields: true }))] }),
  ]);
  for (const id of ['#i', '#t', '#c', '#r', '#s', '#o']) {
    const from = at(id);
    type(from, ['', 'k', 'KeyK', 75]);
    type(from, ['⇧', '!', 'Digit1']);
    type(from, ['', 'Enter', 'Enter']);
    type(from, ['⌥', 'å', 'KeyA', 65]);
    assert.deepEqual(heard(), [], id);
    type(from, ['⌘', 'k', 'KeyK', 75]);
    type(from, ['', 'ArrowDown', 'ArrowDown']);
    assert.deepEqual(heard(), ['chord', 'both'], id);
    for (const [key, code] of [['a', 'KeyA'], ['c', 'KeyC'], ['v', 'KeyV'], ['x', 'KeyX']] as const) assert.ok(!type(from, ['⌘', key, code]).defaultPrevented);
    assert.deepEqual(heard(), [], id);
  }
  // Text that is only read has nothing to undo; what is written has.
  for (const id of ['#i', '#t', '#c', '#r']) type(at(id), ['⌘', 'z', 'KeyZ', 90]);
  assert.deepEqual(heard(), []);
  type(at('#o'), ['⌘', 'z', 'KeyZ', 90]);
  assert.deepEqual(heard(), ['⌘ Z']);
  on('windows');
  type(at('#i'), ['Alt', 'a', 'KeyA', 65]);
  assert.deepEqual(heard(), [], 'nor does Alt make a chord of a letter there');
});

test('⌘ Z in a field of POP UI’s is the field’s while something is typed there, and the page’s once it is written', () => {
  mount([h('input', { key: 'i', id: 'i' }), h(Keys, { key: 'k', bind: [says('⌘ Z', 'undo'), says('⇧ ⌘ Z', 'redo')] })]);
  let typing = true;
  registerField(find('#i'), () => typing);
  const both = (): string[] => (type(at('#i'), ['⌘', 'z', 'KeyZ', 90]), type(at('#i'), ['⇧⌘', 'z', 'KeyZ', 90]), heard());
  assert.deepEqual(both(), []);
  typing = false;
  assert.deepEqual(both(), ['undo', 'redo']);
  // Ctrl Y is redo as well where Windows and Linux have it so.
  cleanup();
  on('windows');
  mount([h('input', { key: 'i', id: 'i' }), h(Keys, { key: 'k', bind: [says('⌘ Y', 'redo')] })]);
  registerField(find('#i'), () => typing);
  type(at('#i'), ['Ctrl', 'y', 'KeyY', 89]);
  assert.deepEqual(heard(), ['redo']);
  typing = true;
  type(at('#i'), ['Ctrl', 'y', 'KeyY', 89]);
  assert.deepEqual(heard(), []);
});

test('a text keeps the keys that move its caret, ⌘ and all, unless a binding is for texts too; a number keeps its arrows always', () => {
  mount([h('input', { key: 'i', id: 'i' }), h('input', { key: 'n', id: 'n', type: 'number' }), h('div', { key: 's', id: 's', role: 'spinbutton', tabIndex: 0 }), h(Keys, { key: 'k', bind: [says('⌘ ←', 'home'), says('⌘ →', 'end', { inFields: true }), says('↑', 'up', { inFields: true })] })]);
  type(at('#i'), ['⌘', 'ArrowLeft', 'ArrowLeft']);
  type(at('#i'), ['⌘', 'ArrowRight', 'ArrowRight']);
  type(at('#i'), ['', 'ArrowUp', 'ArrowUp']);
  assert.deepEqual(heard(), ['end', 'up']);
  type(at('#n'), ['', 'ArrowUp', 'ArrowUp']);
  type(at('#s'), ['', 'ArrowUp', 'ArrowUp']);
  assert.deepEqual(heard(), []);
});

test('a text may have keys of its own: bound in it, and for texts', () => {
  function Find(): ReactNode {
    const place = useRef<HTMLInputElement>(null);
    useKeys([says('↵', 'find', { inFields: true }), says('↓', 'no')], { place });
    return h('input', { ref: place, id: 'i' });
  }
  mount([h(Find, { key: 'f' }), h(Keys, { key: 'k', bind: [says('↵', 'window', { inFields: true })] })]);
  type(at('#i'), ['', 'Enter', 'Enter']);
  type(at('#i'), ['', 'ArrowDown', 'ArrowDown']);
  assert.deepEqual(heard(), ['find']);
});

/** A field over the application's text, and keys that say what they read of it. */
function Writing({ bind, refuses = false, quiet = false }: { bind: readonly (readonly [keys: string, name: string, more?: Partial<KeyBinding>])[]; refuses?: boolean; quiet?: boolean }): ReactNode {
  const [text, setText] = useState('Title');
  useKeys(bind.map(([keys, name, more]) => ({ keys, run: () => (ran.push(`${name}: ${text}`), name !== 'passes'), ...more }) as KeyBinding));
  const kept = (value: string): void => {
    ran.push(`kept ${value}`);
    if (refuses) throw new Error('not saved');
    setText(value);
  };
  return h('div', null, h(TextField, { label: 'Name', id: 'i', value: text, onCommit: ({ value }) => kept(value) }), quiet ? h(Quiet, { but: [] }) : null);
}
function Quiet({ but }: { but: readonly string[] }): null {
  useQuietKeys(but);
  return null;
}
const writes = (text: string): Promise<void> => typeInto(at('#i') as HTMLInputElement, text);

test('what is typed is kept before a command’s key is heard, once, whoever takes the press; what nobody hears keeps nothing', async () => {
  mount(h(Writing, { bind: [['⌘ K', 'passes'], ['⌘ K', 'takes'], ['⌘ J', 'passes'], ['⌘ Hold', 'held', { inFields: true }], ['B', 'letter'], ['F2', 'for texts', { inFields: true }]] }));
  await writes('Titles');
  // ⌘ by itself may be the first of the text's own ⌘ Z; the rest of these run nothing in a text, or are bound to nothing.
  type(at('#i'), ['⌘', 'Meta', 'MetaLeft']);
  type(at('#i'), ['', 'b', 'KeyB', 66]);
  type(at('#i'), ['⌘', 'l', 'KeyL', 76]);
  type(at('#i'), ['⌘', 'z', 'KeyZ', 90]);
  assert.deepEqual(heard(), ['held: Title']);
  type(at('#i'), ['⌘', 'k', 'KeyK', 75]);
  assert.deepEqual(heard(), ['kept Titles', 'passes: Titles', 'takes: Titles']);
  await writes('Titles 2');
  type(at('#i'), ['⌘', 'j', 'KeyJ', 74]);
  assert.deepEqual(heard(), ['kept Titles 2', 'passes: Titles 2'], 'nor taken: kept all the same');
  await writes('Titles 3');
  type(at('#i'), ['', 'F2', 'F2']);
  assert.deepEqual(heard(), ['kept Titles 3', 'for texts: Titles 3']);
  cleanup();
  on('mac');
  mount(h(Writing, { quiet: true, bind: [['⌘ K', 'deaf']] }));
  await writes('Titles');
  type(at('#i'), ['⌘', 'k', 'KeyK', 75]);
  assert.deepEqual(heard(), []);
});

test('an application that fails as it is given what was typed is heard of where errors are, and the key’s command still runs', async () => {
  const errors: unknown[] = [];
  const before = dom.reportError;
  dom.reportError = (error: unknown) => void errors.push(error);
  try {
    mount(h(Writing, { refuses: true, bind: [['⌘ S', 'saved']] }));
    await writes('Titles');
    assert.ok(type(at('#i'), ['⌘', 's', 'KeyS', 83]).defaultPrevented);
    assert.deepEqual(heard(), ['kept Titles', 'saved: Title']);
    assert.deepEqual(errors.map((error) => (error as Error).message), ['not saved']);
  } finally {
    dom.reportError = before;
  }
});

test('Space and ↵ press what has the keyboard; the rest of the keys pass a button by', () => {
  mount([
    button('b'),
    h('a', { key: 'a', id: 'a', href: '#x' }, 'link'),
    h('input', { key: 'c', id: 'c', type: 'checkbox' }),
    h('div', { key: 's', id: 's', role: 'switch', 'aria-checked': false, tabIndex: 0 }),
    h('details', { key: 'd' }, h('summary', { id: 'd', tabIndex: 0 }, 'More')),
    h('div', { key: 'p', id: 'p', tabIndex: 0 }),
    h(Button, { key: 'B', id: 'own', children: 'Share' }),
    h(Button, { key: 'L', id: 'own-link', render: h('a', { href: '#x' }), children: 'Projects' }),
    h(Keys, { key: 'k', bind: [says('Space', 'play'), says('↵', 'open'), says('K', 'key'), says('⌘ ↵', 'send')] }),
  ]);
  for (const id of ['#b', '#a', '#c', '#s', '#d', '#own', '#own-link']) {
    type(at(id), ['', ' ', 'Space']);
    type(at(id), ['', 'Enter', 'Enter']);
    assert.deepEqual(heard(), [], id);
    type(at(id), ['', 'k', 'KeyK', 75]);
    type(at(id), ['⌘', 'Enter', 'Enter']);
    // ⌘ ↵ opens a link beside the page.
    assert.deepEqual(heard(), at(id).matches('a') ? ['key'] : ['key', 'send'], id);
  }
  type(at('#p'), ['', ' ', 'Space']);
  type(at('#p'), ['', 'Enter', 'Enter']);
  assert.deepEqual(heard(), ['play', 'open'], 'a ground presses nothing');
});

test('Space goes on playing after a press on the picture; a control walked to by ⇥ keeps it until the next press', () => {
  mount([h('div', { key: 's', id: 's', role: 'slider', tabIndex: 0 }), h('div', { key: 'p', id: 'picture' }), h(Keys, { key: 'k', bind: [says('Space', 'play')] })]);
  press(find('#picture'));
  type(at('#s'), ['', ' ', 'Space']);
  assert.deepEqual(heard(), ['play'], 'a slider dragged and left has nothing to do with Space');
  type(at('#s'), ['', 'Tab', 'Tab'], { up: true });
  type(at('#s'), ['', ' ', 'Space']);
  assert.deepEqual(heard(), []);
  press(find('#picture'));
  type(at('#s'), ['', ' ', 'Space']);
  assert.deepEqual(heard(), ['play']);
  // Quick fingers: Space is down before ⇥ is up.
  type(find('#s'), ['', 'Tab', 'Tab']);
  type(at('#s'), ['', ' ', 'Space']);
  assert.deepEqual(heard(), []);
});

test('a slider that is drawn on a button is no button: dragged and left, it leaves Space and ↵ to the page', () => {
  mount([h('button', { key: 's', id: 's', type: 'button', role: 'slider' }), h('div', { key: 'p', id: 'picture' }), h(Keys, { key: 'k', bind: [says('Space', 'play'), says('↵', 'open')] })]);
  press(find('#picture'));
  type(at('#s'), ['', ' ', 'Space']);
  type(at('#s'), ['', 'Enter', 'Enter']);
  assert.deepEqual(heard(), ['play', 'open']);
  // Walked to by ⇥, it keeps Space, as every control does.
  type(at('#s'), ['', 'Tab', 'Tab'], { up: true });
  type(at('#s'), ['', ' ', 'Space']);
  assert.deepEqual(heard(), []);
});

test('a browser’s own controls keep the keys that move them: a slider its arrows, a list its letters', () => {
  mount([
    h('input', { key: 'r', id: 'r', type: 'range' }),
    h('select', { key: 's', id: 's' }, h('option', null, 'One')),
    h('input', { key: 'd', id: 'd', type: 'date' }),
    h(Keys, { key: 'k', bind: ['→', 'Home', 'PgDn', 'K', '1', '⌫', '⌘ K'].map((keys) => says(keys, keys)) }),
  ]);
  const all = (id: string): string[] => {
    for (const [key, code] of [['ArrowRight', 'ArrowRight'], ['Home', 'Home'], ['PageDown', 'PageDown'], ['k', 'KeyK'], ['1', 'Digit1'], ['Backspace', 'Backspace']] as const) type(at(id), ['', key, code]);
    type(at(id), ['⌘', 'k', 'KeyK', 75]);
    return heard();
  };
  assert.deepEqual(all('#r'), ['K', '1', '⌫', '⌘ K']);
  assert.deepEqual(all('#s'), ['⌘ K']);
  assert.deepEqual(all('#d'), ['⌘ K']);
});

test('⇥ goes from control to control whatever is bound to it; after a press on the picture it is heard, and there it stays', () => {
  mount([button('b'), h('div', { key: 'p', id: 'picture', tabIndex: 0 }), h(Keys, { key: 'k', bind: [says('⇥', 'tab')] })]);
  press(find('#picture'));
  for (const from of [at('#picture'), at('#picture'), doc.body]) assert.ok(type(from, ['', 'Tab', 'Tab']).defaultPrevented);
  assert.deepEqual(heard(), ['tab', 'tab', 'tab']);
  assert.ok(!type(at('#b'), ['', 'Tab', 'Tab']).defaultPrevented);
  assert.deepEqual(heard(), []);
});

test('who goes by ⇥ alone is held nowhere: not at the door, not on a cell or a player that is no button', () => {
  mount([h('div', { key: 'r', id: 'cell', role: 'gridcell', tabIndex: 0 }), h('video', { key: 'v', id: 'v', controls: true, tabIndex: 0 }), h(Keys, { key: 'k', bind: [says('⇥', 'tab')] })]);
  for (const from of [doc.body, at('#cell'), at('#v')]) {
    assert.ok(!type(from, ['', 'Tab', 'Tab']).defaultPrevented);
    type(from, ['', 'Tab', 'Tab'], { up: true });
  }
  // From the browser's own bar only the key that comes up is heard.
  press(find('#cell'));
  type(at('#cell'), ['', 'Tab', 'Tab'], { up: true });
  assert.ok(!type(at('#cell'), ['', 'Tab', 'Tab']).defaultPrevented);
  assert.deepEqual(heard(), []);
});

test('a press that took away what had the keyboard has been answered: ⇥ closes a menu, and runs nothing', () => {
  function Closing(): ReactNode {
    const [open, setOpen] = useState(true);
    return open ? h('div', { id: 'menu', role: 'menu', tabIndex: -1, onKeyDown: () => flushSync(() => setOpen(false)) }) : null;
  }
  mount([h(Closing, { key: 'c' }), h(Keys, { key: 'k', bind: [says('⇥', 'tab')] })]);
  press(find('#menu'));
  type(at('#menu'), ['', 'Tab', 'Tab']);
  assert.deepEqual(heard(), []);
});

test('a press inside a shadow root is where it is: a text there is a text, and its panel the one outside', () => {
  mount([h(Panel, { key: 'p', id: 'panel', bind: [says('K', 'panel')] }, h('div', { id: 'host' })), h(Keys, { key: 'k', bind: [says('K', 'window')] })]);
  const root = find('#host').attachShadow({ mode: 'open' });
  root.innerHTML = '<input><button type="button"></button>';
  type(root.querySelector('input')!, ['', 'k', 'KeyK', 75]);
  assert.deepEqual(heard(), []);
  type(root.querySelector('button')!, ['', 'k', 'KeyK', 75]);
  assert.deepEqual(heard(), ['panel']);
});

// --------------------------------------------------------------------------------------------- layers and quiets

function Over({ children, ...layer }: { modal?: boolean; passive?: boolean; escape?: () => void; opener?: () => Element | null; children?: ReactNode }): ReactNode {
  const surface = useRef<HTMLDivElement>(null);
  useLayer(true, { holds: (node) => surface.current!.contains(node), surface: () => surface.current, ...layer });
  return createPortal(h('div', { ref: surface, id: 'over', tabIndex: -1 }, children), doc.body);
}
const under = (children: ReactNode): ReactNode => [
  h(Panel, { key: 'p', id: 'below', bind: ['K', 'Esc', '⇥'].map((keys) => says(keys, `below ${keys}`)) }, button('b')),
  h(Keys, { key: 'k', bind: ['K', 'Esc', '⇥', '⌘ K'].map((keys) => says(keys, `window ${keys}`)) }),
  h('div', { key: 'o' }, children),
];
const inside = (): ReactNode => h(Panel, { id: 'inside', bind: ['K', '⇥'].map((keys) => says(keys, `inside ${keys}`)) }, h('div', { id: 'ground', tabIndex: 0 }));
const all = (from: Element): string[] => {
  for (const [held, key, code] of [['', 'k', 'KeyK'], ['⌘', 'k', 'KeyK'], ['', 'Tab', 'Tab'], ['', 'Escape', 'Escape']] as const) type(from, [held, key, code]);
  return heard();
};

test('under a modal layer everything is deaf, the window too; what is bound inside it is heard, and Esc and ⇥ are the layer’s', () => {
  const m = mount(under(null));
  press(find('#below'));
  assert.deepEqual(all(doc.body), ['below K', 'window ⌘ K', 'below ⇥', 'below Esc']);
  m.render(under(h(Over, { modal: true, escape: () => void ran.push('closed') }, inside())));
  assert.deepEqual(all(at('#ground')), ['inside K', 'closed']);
  assert.deepEqual(all(doc.body), ['closed'], 'with the keyboard nowhere, still nothing under it');
  // One that does not answer Esc leaves it to what is bound inside it, and to nothing under it.
  m.render(under(h(Over, { modal: true }, h(Panel, { id: 'inside', bind: [says('Esc', 'inside Esc')] }, h('div', { id: 'ground', tabIndex: 0 })))));
  assert.deepEqual(all(doc.body), []);
  assert.deepEqual(all(at('#ground')), ['inside Esc']);
  m.render(under([h(Over, { key: 1, escape: () => void ran.push('closed') }), h(Over, { key: 2, modal: true }, h(Panel, { id: 'inside', bind: [says('Esc', 'inside Esc')] }, h('div', { id: 'ground', tabIndex: 0 })))]));
  assert.deepEqual(all(at('#ground')), ['inside Esc'], 'nor does one under it that would answer');
  m.render(under(null));
  assert.deepEqual(all(doc.body), ['below K', 'window ⌘ K', 'below ⇥', 'below Esc']);
});

test('a modal layer opened from a panel stands in it, and still the panel hears nothing', () => {
  mount(under(h(Over, { modal: true, opener: () => find('#b') }, h('div', { id: 'ground', tabIndex: 0 }))));
  assert.deepEqual(all(at('#ground')), []);
});

test('a toast or a tooltip, which takes no press, keeps no ⇥ either', () => {
  mount(under(h(Over, { passive: true }, h('div', { id: 'ground', tabIndex: 0 }))));
  press(find('#ground'));
  type(at('#ground'), ['', 'Tab', 'Tab']);
  assert.deepEqual(heard(), ['window ⇥']);
});

test('over a layer that is not modal the page’s keys go on; Esc is its own, and so is ⇥ in it', () => {
  mount(under(h(Over, { escape: () => void ran.push('closed') }, inside())));
  assert.deepEqual(all(at('#ground')), ['inside K', 'window ⌘ K', 'closed']);
  press(find('#b'));
  assert.deepEqual(all(doc.body), ['below K', 'window ⌘ K', 'below ⇥', 'closed']);
  press(doc.body);
  assert.deepEqual(all(doc.body), ['window K', 'window ⌘ K', 'window ⇥', 'closed']);
  cleanup();
  on('mac');
  mount(under(h(Over, { opener: () => find('#b') }, h('div', { id: 'ground', tabIndex: 0 }))));
  assert.deepEqual(all(at('#ground')), ['below K', 'window ⌘ K', 'below Esc'], 'and none of it to the panel that opened it');
});

test('an open menu has the keyboard, and an open list: nothing bound under them is heard', () => {
  mount(under([
    h(Menu, { key: 'm', label: 'Glow', items: [{ id: 'a', label: 'Reset', onSelect: () => {} }], trigger: button('more') as never }),
    h(Select, { key: 's', label: 'Blend', value: 'a', options: [{ value: 'a', label: 'Normal' }, { value: 'b', label: 'Screen' }], onCommit: () => {} } as never),
  ]));
  press(find('#more'));
  assert.ok(find('[role="menu"]'));
  assert.deepEqual(all(doc.activeElement!), []);
  assert.ok(doc.querySelector('[role="menu"]') === null, 'Esc closed it');
  type(at('[role="combobox"], .pu-select button, button.pu-select'), ['', 'ArrowDown', 'ArrowDown']);
  assert.ok(find('[role="listbox"]'));
  type(doc.activeElement!, ['⌘', 'k', 'KeyK', 75]);
  type(doc.activeElement!, ['', 'k', 'KeyK', 75]);
  type(doc.activeElement!, ['', 'Escape', 'Escape']);
  assert.ok(doc.querySelector('[role="listbox"]') === null);
  assert.deepEqual(heard(), []);
});

test('a quiet: at the window only what it lists; what is bound in a panel inside the quiet surface goes on', () => {
  function Quiet({ but }: { but?: readonly string[] }): ReactNode {
    useQuietKeys(but);
    return inside();
  }
  const m = mount(under(null));
  press(find('#below'));
  m.render(under(h(Quiet, null)));
  assert.deepEqual(all(doc.body), [], 'what was pressed before the quiet is under it');
  assert.deepEqual(all(at('#ground')), ['inside K', 'inside ⇥']);
  act(() => (doc.activeElement as HTMLElement).blur());
  press(find('#ground'));
  assert.deepEqual(all(doc.body), ['inside K', 'inside ⇥'], 'a press in the quiet surface counts');
  m.render(under(h(Quiet, { but: ['⌘K', 'Esc'] })));
  assert.deepEqual(all(at('#ground')), ['inside K', 'window ⌘ K', 'inside ⇥', 'window Esc'], 'a key is listed however its spaces are written');
  m.render(under(null));
  assert.deepEqual(all(doc.body), ['below K', 'window ⌘ K', 'below ⇥', 'below Esc'], 'and closed, it gives the place back to what was pressed before it');
});

/** A surface with keys of its own, and a panel in it. */
function Player({ id, children }: { id: string; children?: ReactNode }): ReactNode {
  useQuietKeys();
  return h(Panel, { id, bind: [says('K', id)] }, h('div', { id: `${id}-ground` }), children);
}
const K = (from: Element = doc.body): string[] => (type(from, ['', 'k', 'KeyK', 75]), heard());

test('what stood over the page and was pressed has closed: the place is where the person was before, through as many as there were', () => {
  const page = (...over: ReactNode[]): ReactNode => under(over);
  const dialog = h(Over, { key: 'd', modal: true, opener: () => null }, h('p', { id: 'words' }, 'Words'));
  const m = mount(page());
  press(find('#below'));
  // A dialog opened by a key: it has no opener to stand in.
  m.render(page(dialog));
  press(find('#words'));
  press(find('#words'));
  assert.deepEqual(K(), []);
  m.render(page());
  assert.deepEqual(K(), ['below K']);

  m.render(page(h(Player, { key: 'p', id: 'player' })));
  assert.deepEqual(K(), [], 'not yet pressed');
  press(find('#player-ground'));
  press(find('#player'));
  assert.deepEqual(K(), ['player']);
  m.render(page(h(Player, { key: 'p', id: 'player' }), dialog));
  press(find('#words'));
  assert.deepEqual(K(), []);
  m.render(page(h(Player, { key: 'p', id: 'player' })));
  assert.deepEqual(K(), ['player'], 'under the dialog is the player, and not yet the page');
  m.render(page());
  assert.deepEqual(K(), ['below K']);
});

test('a press on a toast, or in the popover of a panel, leaves the person where they were when that has gone', () => {
  const page = (...over: ReactNode[]): ReactNode => under(over);
  const m = mount(page());
  press(find('#below'));
  m.render(page(h(Over, { key: 't', passive: true }, button('undo'))));
  press(find('#undo'));
  assert.deepEqual(K(), ['window K'], 'while it stands it is where the last press was');
  m.render(page());
  assert.deepEqual(K(), ['below K']);
  // A popover stands in the panel that opened it: pressed, and gone, it is still a press in that panel.
  press(doc.body);
  m.render(page(h(Over, { key: 'p', opener: () => find('#b') }, h('p', { id: 'words' }, 'Words'))));
  press(find('#words'));
  m.render(page());
  assert.deepEqual(K(), ['below K']);
});

test('a popover opened from another stands in it: pressed, and closed, it leaves the person in the first', () => {
  function Two({ second }: { second: boolean }): ReactNode {
    return [h(Over, { key: 1 }, button('more')), second ? h(Over, { key: 2, opener: () => find('#more') }, h('p', { id: 'words' }, 'Words')) : null];
  }
  const m = mount(under(null));
  press(find('#below'));
  m.render(under(h(Two, { second: false })));
  assert.deepEqual(K(), ['below K'], 'opened by a key, and not pressed: the page goes on');
  m.render(under(h(Two, { second: true })));
  press(find('#words'));
  m.render(under(h(Two, { second: false })));
  assert.deepEqual(K(), ['window K']);
  m.render(under(null));
  assert.deepEqual(K(), ['below K']);
});

test('a panel pressed beside a quiet surface is where the person is, and stays so when that has closed', () => {
  const page = (quiet: boolean): ReactNode => [h(Panel, { key: 'a', id: 'a', bind: [says('K', 'a')] }), h(Panel, { key: 'b', id: 'b', bind: [says('K', 'b')] }, h('p', { id: 'line' })), quiet ? h(Player, { key: 'p', id: 'player' }) : null];
  const m = mount(page(false));
  press(find('#a'));
  m.render(page(true));
  press(find('#line'));
  assert.deepEqual(K(), ['b']);
  m.render(page(false));
  find('#line').remove();
  assert.deepEqual(K(), ['b'], 'whatever became of the very thing pressed');
});

test('a panel of the page that was pressed and has gone leaves nobody: no other panel acts for it', () => {
  const page = (second: boolean): ReactNode => [h(Panel, { key: 'a', id: 'a', bind: [says('K', 'a')] }), second ? h(Panel, { key: 'b', id: 'b', bind: [says('K', 'b')] }) : null, h(Keys, { key: 'k', bind: [says('K', 'window')] })];
  const m = mount(page(true));
  press(find('#a'));
  press(find('#b'));
  m.render(page(false));
  assert.deepEqual(K(), ['window']);
});

test('two quiets at once: a key is heard only when both list it', () => {
  function Quiet({ but }: { but: readonly string[] }): null {
    useQuietKeys(but);
    return null;
  }
  mount([h(Quiet, { key: 1, but: ['K', '⌘ K'] }), h(Quiet, { key: 2, but: ['⌘ K'] }), h(Keys, { key: 'k', bind: [says('K', 'k'), says('⌘ K', 'chord')] })]);
  type(doc.body, ['', 'k', 'KeyK', 75]);
  type(doc.body, ['⌘', 'k', 'KeyK', 75]);
  assert.deepEqual(heard(), ['chord']);
});

test('a history that hears its own ⌘ Z is quiet too; one with a place of its own is not', () => {
  function Undoing({ quiet, but = [], placed = false }: { quiet: boolean; but?: readonly string[]; placed?: boolean }): ReactNode {
    const place = useRef<HTMLDivElement>(null);
    const history = useHistory({ keys: placed ? place : true });
    return [h('div', { key: 'd', ref: place, id: 'own', tabIndex: -1 }), button('push', { onClick: () => history.push({ label: 'Glow', undo: () => void ran.push('undo'), redo: () => void ran.push('redo') }) }), quiet ? h(Hush, { key: 'q', but }) : null];
  }
  function Hush({ but }: { but: readonly string[] }): null {
    useQuietKeys(but);
    return null;
  }
  const m = mount(h(Undoing, { quiet: false }));
  press(find('#push'));
  const both = (): string[] => (type(doc.body, ['⌘', 'z', 'KeyZ', 90]), type(doc.body, ['⇧⌘', 'z', 'KeyZ', 90]), heard());
  assert.deepEqual(both(), ['undo', 'redo']);
  m.render(h(Undoing, { quiet: true }));
  assert.deepEqual(both(), []);
  m.render(h(Undoing, { quiet: true, but: ['⌘ Z', '⇧ ⌘ Z'] }));
  assert.deepEqual(both(), ['undo', 'redo']);
  m.render(h(Undoing, { quiet: true, but: ['⌘ Z'] }));
  assert.deepEqual(both(), ['undo']);
  m.render(h(Undoing, { quiet: true, but: ['⇧ ⌘ Z'] }));
  assert.deepEqual(both(), ['redo'], 'each by its own name');
  m.render(h(Undoing, { quiet: true, placed: true }));
  type(at('#own'), ['⌘', 'z', 'KeyZ', 90]);
  assert.deepEqual(heard(), ['undo']);
});

// ------------------------------------------------------------------------------------------------ held, and let go

const holds = (keys: string, name: string, more: Partial<KeyBinding> = {}): KeyBinding => says(keys, name, { release: () => void ran.push(`${name} let go`), ...more });

test('one press, one run: its repeats are taken and run nothing, or run it again; let go, once', () => {
  mount(h(Keys, { bind: [holds('K', 'once'), holds('→', 'step', { repeat: true })] }));
  const K = ['', 'k', 'KeyK', 75] as const;
  type(doc.body, K);
  assert.ok(type(doc.body, K, { repeat: true }).defaultPrevented, 'the browser does nothing with them either');
  assert.deepEqual(heard(), ['once']);
  type(doc.body, K, { up: true });
  type(doc.body, K, { up: true });
  assert.deepEqual(heard(), ['once let go']);
  const step = ['', 'ArrowRight', 'ArrowRight'] as const;
  type(doc.body, step);
  type(doc.body, step, { repeat: true });
  type(doc.body, step, { repeat: true });
  type(doc.body, step, { up: true });
  assert.deepEqual(heard(), ['step', 'step', 'step', 'step let go']);
});

test('a repeat is heard once, and after the page, though something else is heard on the way down', () => {
  mount([button('takes', { onKeyDown: (e: Event) => e.preventDefault() }), h(Keys, { key: 'a', bind: [says('A', 'early')], capture: true }), h(Keys, { key: 'b', bind: [says('→', 'step', { repeat: true })] })]);
  type(doc.body, ['', 'ArrowRight', 'ArrowRight']);
  type(doc.body, ['', 'ArrowRight', 'ArrowRight'], { repeat: true });
  assert.deepEqual(heard(), ['step', 'step']);
  type(at('#takes'), ['', 'ArrowRight', 'ArrowRight'], { repeat: true });
  assert.deepEqual(heard(), [], 'a part that takes it now has it');
});

test('the repeats of a press that nobody here took are nobody’s: one begun before the binding was there', () => {
  const m = mount(null);
  type(doc.body, ['', 'k', 'KeyK', 75]);
  m.render(h(Keys, { bind: [holds('K', 'late', { repeat: true })] }));
  assert.ok(!type(doc.body, ['', 'k', 'KeyK', 75], { repeat: true }).defaultPrevented);
  type(doc.body, ['', 'k', 'KeyK', 75], { up: true });
  assert.deepEqual(heard(), []);
});

test('a repeat stops where the press could not have gone: a menu opened by the key itself', () => {
  function Opening(): ReactNode {
    const [open, setOpen] = useState(false);
    useKeys([says('K', 'run', { repeat: true, run: () => (ran.push('run'), setOpen(true)) } as never)]);
    return open ? h(Over, { modal: true }) : null;
  }
  mount(h(Opening));
  type(doc.body, ['', 'k', 'KeyK', 75]);
  type(doc.body, ['', 'k', 'KeyK', 75], { repeat: true });
  assert.deepEqual(heard(), ['run']);
});

test('no key is left down: ⌘ let go first, the window left, the same key pressed anew, a part that stops the keyup', () => {
  mount([button('stops', { onKeyUp: (e: Event) => e.stopPropagation() }), h(Keys, { key: 'k', bind: [holds('⌘ K', 'chord'), holds('Space', 'hand')] })]);
  // A Mac says nothing of a key that comes up while ⌘ is held.
  type(doc.body, ['⌘', 'k', 'KeyK', 75]);
  type(doc.body, ['', 'Meta', 'MetaLeft'], { up: true });
  assert.deepEqual(heard(), ['chord', 'chord let go']);
  type(doc.body, ['', 'k', 'KeyK', 75], { up: true });
  assert.deepEqual(heard(), [], 'and once only, if it does');

  type(doc.body, ['', ' ', 'Space']);
  fire(dom, new dom.Event('blur'));
  assert.deepEqual(heard(), ['hand', 'hand let go']);
  type(doc.body, ['', ' ', 'Space'], { repeat: true });
  assert.deepEqual(heard(), [], 'back in the window with the key still held: nothing begins');

  type(doc.body, ['⌘', 'k', 'KeyK', 75]);
  type(doc.body, ['⌘', 'k', 'KeyK', 75]);
  assert.deepEqual(heard(), ['chord', 'chord let go', 'chord']);
  type(doc.body, ['', 'Meta', 'MetaLeft'], { up: true });
  heard();

  type(doc.body, ['', ' ', 'Space']);
  const stops = at('#stops');
  type(stops, ['', ' ', 'Space'], { up: true });
  assert.deepEqual(heard(), ['hand', 'hand let go']);
});

test('⌘ let go lets go every key: a Mac says nothing of one that came up under it, whenever it went down', () => {
  mount(h(Keys, { bind: [holds('Space', 'hand'), holds('⌘ K', 'chord'), holds('⌘ Hold', 'labels')] }));
  type(doc.body, ['', ' ', 'Space']);
  type(doc.body, ['⌘', 'Meta', 'MetaLeft']);
  type(doc.body, ['⌘', 'k', 'KeyK', 75]);
  assert.deepEqual(heard(), ['hand', 'labels', 'chord']);
  type(doc.body, ['', 'Meta', 'MetaLeft'], { up: true });
  assert.deepEqual(heard().sort(), ['chord let go', 'hand let go', 'labels let go']);
  // Down still after all: its repeats are not the browser's, and it does not end twice.
  assert.ok(type(doc.body, ['', ' ', 'Space'], { repeat: true }).defaultPrevented);
  type(doc.body, ['', ' ', 'Space'], { up: true });
  assert.deepEqual(heard(), []);
  type(doc.body, ['', ' ', 'Space']);
  type(doc.body, ['', ' ', 'Space'], { up: true });
  assert.deepEqual(heard(), ['hand', 'hand let go']);
  // Two of them held, and one let go.
  type(doc.body, ['⌘', 'k', 'KeyK', 75]);
  type(doc.body, ['⌘', 'Meta', 'MetaRight'], { up: true });
  assert.deepEqual(heard(), ['chord']);
  type(doc.body, ['', 'Meta', 'MetaLeft'], { up: true });
  assert.deepEqual(heard(), ['chord let go']);
});

const CTRL = ['Ctrl', 'Control', 'ControlLeft'] as const;
const NO_CTRL = ['', 'Control', 'ControlLeft'] as const;
const later = (ms: number): void => act(() => mock.timers.tick(ms));

test('⌘ Hold on a PC: Windows sends the left Ctrl before AltGr, and that one is never heard', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  on('windows');
  mount(h(Keys, { bind: [holds('⌘ Hold', 'labels'), says('@', 'sign'), holds('Space', 'hand')] }));
  type(doc.body, CTRL);
  type(doc.body, ['Ctrl Alt AltGr', 'AltGraph', 'AltRight']);
  type(doc.body, ['AltGr', '@', 'KeyQ', 81]);
  later(1000);
  assert.deepEqual(heard(), ['sign']);
  type(doc.body, NO_CTRL, { up: true });
  type(doc.body, ['', 'AltGraph', 'AltRight'], { up: true });
  later(1000);
  assert.deepEqual(heard(), []);
  // A machine so slow that the Ctrl was heard before AltGr came: it is over at once, and what else is held is not.
  type(doc.body, ['', ' ', 'Space']);
  type(doc.body, CTRL);
  later(50);
  type(doc.body, ['Ctrl Alt AltGr', 'AltGraph', 'AltRight']);
  assert.deepEqual(heard(), ['hand', 'labels', 'labels let go']);
});

test('a Ctrl by itself is heard a moment later, or with whatever comes first: a key, its own way up, a press; never once the page is left', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  on('windows');
  const m = mount(h(Keys, { bind: [holds('⌘ Hold', 'labels'), says('⌘ Z', 'undo'), says('⇧ ⌘ Hold', 'both')] }));
  type(doc.body, CTRL);
  later(49);
  assert.deepEqual(heard(), []);
  later(1);
  assert.deepEqual(heard(), ['labels']);
  type(doc.body, CTRL, { repeat: true });
  later(1000);
  type(doc.body, NO_CTRL, { up: true });
  assert.deepEqual(heard(), ['labels let go'], 'once');

  type(doc.body, CTRL);
  type(doc.body, ['Ctrl', 'z', 'KeyZ', 90]);
  assert.deepEqual(heard(), ['labels', 'undo'], 'in the order they were pressed');
  type(doc.body, NO_CTRL, { up: true });
  type(doc.body, CTRL);
  type(doc.body, NO_CTRL, { up: true });
  assert.deepEqual(heard(), ['labels let go', 'labels', 'labels let go']);
  // Pressed again at once, it waits its own time.
  later(20);
  type(doc.body, CTRL);
  later(49);
  assert.deepEqual(heard(), []);
  later(1);
  type(doc.body, NO_CTRL, { up: true });
  assert.deepEqual(heard(), ['labels', 'labels let go']);
  type(doc.body, CTRL);
  press(doc.body);
  assert.deepEqual(heard(), ['labels']);
  later(1000);
  type(doc.body, NO_CTRL, { up: true });
  type(doc.body, ['Ctrl Shift', 'Control', 'ControlLeft']);
  later(50);
  assert.deepEqual(heard(), ['labels let go', 'both']);
  type(doc.body, NO_CTRL, { up: true });

  type(doc.body, CTRL);
  fire(dom, new dom.Event('blur'));
  later(1000);
  type(doc.body, CTRL);
  m.render(null);
  later(1000);
  assert.deepEqual(heard(), []);

  // The right one is no AltGr's, and a Mac has none.
  m.render(h(Keys, { bind: [says('⌘ Hold', 'command'), says('⌃ Hold', 'control')] }));
  type(doc.body, ['Ctrl', 'Control', 'ControlRight']);
  assert.deepEqual(heard(), ['command']);
  on('mac');
  type(doc.body, ['⌃', 'Control', 'ControlLeft']);
  assert.deepEqual(heard(), ['control']);
});

test('a Ctrl that waited goes the way of any press: on its way down first, once taken no further, and where it was pressed', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  on('windows');
  let from: Element | null | undefined;
  const early = (takes: boolean): ReactNode => h(Keys, { key: 'e', capture: true, bind: [{ keys: '⌘ Hold', run: ({ target }) => (ran.push('early'), (from = target), takes) }] });
  const m = mount([button('b'), early(false), h(Keys, { key: 'k', bind: [says('⌘ Hold', 'after')] })]);
  type(at('#b'), CTRL);
  act(() => find('#b').blur());
  later(50);
  assert.deepEqual(heard(), ['early', 'after']);
  assert.ok(from === find('#b'));
  type(doc.body, NO_CTRL, { up: true });
  m.render([button('b'), early(true), h(Keys, { key: 'k', bind: [says('⌘ Hold', 'after')] })]);
  type(doc.body, CTRL);
  later(50);
  assert.deepEqual(heard(), ['early']);
});

test('a key held through a drawing is held by the same binding, wherever it stands now; turned off or taken away, it is let go', () => {
  const one = holds('Space', 'hand');
  const m = mount(h(Keys, { bind: [one, says('K', 'k')] }));
  type(doc.body, ['', ' ', 'Space']);
  m.render(h(Keys, { bind: [says('A', 'a'), says('K', 'k'), holds('Space', 'newer hand')] }));
  assert.deepEqual(heard(), ['hand']);
  type(doc.body, ['', ' ', 'Space'], { up: true });
  assert.deepEqual(heard(), ['newer hand let go'], 'the newest handler of that key');

  type(doc.body, ['', ' ', 'Space']);
  m.render(h(Keys, { bind: [holds('Space', 'hand', { enabled: false })] }));
  assert.deepEqual(heard(), ['newer hand', 'hand let go']);
  type(doc.body, ['', ' ', 'Space'], { up: true });
  m.render(h(Keys, { bind: [one], enabled: true }));
  type(doc.body, ['', ' ', 'Space']);
  m.render(h(Keys, { bind: [one], enabled: false }));
  assert.deepEqual(heard(), ['hand', 'hand let go']);
  m.render(h(Keys, { bind: [one] }));
  type(doc.body, ['', ' ', 'Space'], { up: true });
  type(doc.body, ['', ' ', 'Space']);
  m.render(null);
  assert.deepEqual(heard(), ['hand', 'hand let go']);
  type(doc.body, ['', ' ', 'Space'], { up: true });
  assert.deepEqual(heard(), []);

  // Another's keys bound anew are no end of it.
  const [hand, others] = [h(Keys, { key: 'h', bind: [one] }), (keys: string): ReactNode => h(Keys, { key: 'o', bind: [says(keys, keys)] })];
  m.render([hand, others('A')]);
  type(doc.body, ['', ' ', 'Space']);
  m.render([hand, others('B')]);
  assert.deepEqual(heard(), ['hand']);
  type(doc.body, ['', ' ', 'Space'], { up: true });
  assert.deepEqual(heard(), ['hand let go']);

  // Turned off with the key still down: its repeats run nothing, and are not the browser's either.
  const step = (enabled: boolean): KeyBinding => holds('→', 'step', { repeat: true, enabled });
  m.render(h(Keys, { bind: [step(true)] }));
  type(doc.body, ['', 'ArrowRight', 'ArrowRight']);
  m.render(h(Keys, { bind: [step(false)] }));
  assert.ok(type(doc.body, ['', 'ArrowRight', 'ArrowRight'], { repeat: true }).defaultPrevented);
  assert.deepEqual(heard(), ['step', 'step let go']);
});

test('the last binding of a page gone with its key still down: the repeats are not the browser’s until it comes up, and then nothing is listened to', () => {
  const count = attachedListeners();
  for (const capture of [false, true]) {
    const m = mount(h(Keys, { bind: [holds('Space', 'hand')], capture }));
    type(doc.body, ['', ' ', 'Space']);
    m.render(null);
    assert.deepEqual(heard(), ['hand', 'hand let go']);
    assert.ok(type(doc.body, ['', ' ', 'Space'], { repeat: true }).defaultPrevented);
    type(doc.body, ['', ' ', 'Space'], { up: true });
    assert.deepEqual(count.byType(), {});
    assert.ok(!type(doc.body, ['', ' ', 'Space'], { repeat: true }).defaultPrevented);
    assert.deepEqual(heard(), []);
  }
  count.stop();
});

test('a binding that goes away as it runs ends quietly: it has taken the press, and is let go at once', () => {
  function Once(): ReactNode {
    const [here, setHere] = useState(true);
    return here ? h(Keys, { bind: [holds('K', 'once', { run: () => (ran.push('once'), flushSync(() => setHere(false))) } as never)] }) : null;
  }
  mount([h(Keys, { key: 'w', bind: [says('K', 'under')] }), h(Once, { key: 'o' })]);
  type(doc.body, ['', 'k', 'KeyK', 75]);
  assert.deepEqual(heard(), ['once', 'once let go']);
  type(doc.body, ['', 'k', 'KeyK', 75], { up: true });
  type(doc.body, ['', 'k', 'KeyK', 75]);
  assert.deepEqual(heard(), ['under']);
});

test('one that gives the keyboard away as it runs (to a frame of the page, to another window) is let go at once', () => {
  mount(h(Keys, { bind: [holds('Z', 'zoom', { run: () => (ran.push('zoom'), void dom.dispatchEvent(new dom.Event('blur'))) })] }));
  type(doc.body, ['', 'z', 'KeyZ', 90]);
  assert.deepEqual(heard(), ['zoom', 'zoom let go']);
});

test('one asked before it takes another away: the one that is gone is not asked', () => {
  function Two(): ReactNode {
    const [both, setBoth] = useState(true);
    return [h(Keys, { key: 'w', bind: [says('K', 'last')] }), both ? h(Keys, { key: 'a', bind: [says('K', 'gone')] }) : null, h(Keys, { key: 'b', bind: [{ keys: 'K', run: () => (ran.push('first'), flushSync(() => setBoth(false)), false) }] })];
  }
  mount(h(Two));
  type(doc.body, ['', 'k', 'KeyK', 75]);
  assert.deepEqual(heard(), ['first', 'last']);
});

test('a handler that throws is heard of where errors are, and deafens nothing: not the key, not the next', () => {
  const errors: unknown[] = [];
  const before = dom.reportError;
  dom.reportError = (error: unknown) => void errors.push(error);
  try {
    mount(h(Keys, { bind: [holds('K', 'bad', { run: () => { throw new Error('no picture'); } } as never), says('A', 'good'), says('B', 'worse', { release: () => { throw new Error('nor end'); } })] }));
    assert.ok(type(doc.body, ['', 'k', 'KeyK', 75]).defaultPrevented, 'it had begun to do something');
    type(doc.body, ['', 'k', 'KeyK', 75], { up: true });
    type(doc.body, ['', 'b', 'KeyB', 66]);
    type(doc.body, ['', 'b', 'KeyB', 66], { up: true });
    type(doc.body, ['', 'a', 'KeyA', 65]);
    assert.deepEqual(heard(), ['bad let go', 'worse', 'good']);
    assert.deepEqual(errors.map((error) => (error as Error).message), ['no picture', 'nor end']);
  } finally {
    dom.reportError = before;
  }
});

// ------------------------------------------------------------------------------------------------ what it costs

/** Keys as a big editor binds them: a letter, a figure, a sign or a key by name, with each set of held keys. */
const MANY = ['', '⌥', '⇧', '⌥ ⇧', '⌥ ⌘', '⇧ ⌘', '⌃', '⌃ ⌥'].flatMap((held) => [...'ABCDEFGHIJKLMNOPQRSUVXYZ0123456789', '←', '→', '↑', '↓', 'Home', 'End', '⌫', '↵', 'F2', 'F3'].map((key) => `${held} ${key}`.trim()));

test(`${MANY.length} keys: one listener of each kind, one look-up a press, nothing drawn, and nothing left at the end`, () => {
  assert.ok(MANY.length >= 344 && new Set(MANY).size === MANY.length);
  const count = attachedListeners();
  let drawn = 0;
  let read = 0;
  function Twenty({ keys }: { keys: readonly string[] }): null {
    drawn += 1;
    // A binding read is a binding tried: the press must read its own and no other.
    useKeys(keys.map((one) => ({ get keys() { return (read += 1), one; }, run: () => void ran.push(one) })));
    return null;
  }
  const parts = (many: readonly string[]): ReactNode => Array.from({ length: Math.ceil(many.length / 20) }, (_, i) => h(Twenty, { key: i, keys: many.slice(i * 20, i * 20 + 20) }));
  const mine = (): Record<string, number> => Object.fromEntries(Object.entries(count.byType()).filter(([type]) => /key|pointer|blur|focus/.test(type)));
  const m = mount(parts(MANY.slice(0, 1)));
  const one = mine();
  assert.deepEqual(one, { 'document keydown': 1, 'document keyup': 1, 'document pointerdown': 1, 'window blur': 1 });
  m.render(parts(MANY));
  assert.deepEqual(mine(), one);
  drawn = read = 0;
  type(doc.body, ['', 'k', 'KeyK', 75]);
  assert.deepEqual(heard(), ['K']);
  assert.ok(read <= 4, `it read ${read} of ${MANY.length}`);
  read = 0;
  type(doc.body, ['', 'k', 'KeyK', 75], { up: true });
  type(doc.body, ['', ';', 'Semicolon']);
  assert.ok(read <= 1, `a key bound to nothing read ${read}`);
  assert.equal(drawn, 0);
  m.render(null);
  assert.deepEqual(mine(), {});
  count.stop();
});

test('drawn again with new handlers nothing is bound anew; the newest handler runs', () => {
  const m = mount(h(Keys, { bind: [says('K', 'old')] }));
  const count = attachedListeners();
  m.render(h(Keys, { bind: [says('K', 'new')] }));
  type(doc.body, ['', 'k', 'KeyK', 75]);
  assert.deepEqual(heard(), ['new']);
  m.render(h(Keys, { bind: [says('A', 'other key')] }));
  type(doc.body, ['', 'k', 'KeyK', 75]);
  type(doc.body, ['', 'a', 'KeyA', 65]);
  assert.deepEqual(heard(), ['other key']);
  assert.deepEqual(count.byType(), {});
  count.stop();
});

test('with no key to bind the page is not listened to: an empty list, a binding with no keys; one that is off has a key, and what is typed may turn it on', () => {
  const count = attachedListeners();
  const m = mount([[], [says([], 'no keys')]].map((bind, key) => h(Keys, { key, bind })));
  assert.deepEqual(count.byType(), {});
  for (const [bind, options] of [[[says('K', 'off', { enabled: false })]], [[says('K', 'all off')], { enabled: false }]] as const) {
    m.render(h(Keys, { bind, ...options }));
    assert.equal(count.byType()['document keydown'], 1);
    assert.ok(!type(doc.body, ['', 'k', 'KeyK', 75]).defaultPrevented);
    assert.deepEqual(heard(), []);
    // And no more once it is gone.
    m.render(h(Keys, { bind: [] }));
    assert.deepEqual(count.byType(), {});
  }
  count.stop();
});

test('under StrictMode a press runs once, and drawn by a server it is nothing', () => {
  mount(h(StrictMode, null, h(Keys, { bind: [says('K', 'once')] })));
  type(doc.body, ['', 'k', 'KeyK', 75]);
  assert.deepEqual(heard(), ['once']);
  assert.equal(renderToString(h(Panel, { id: 'p', bind: [says('K', 'k')] })), '<div id="p" tabindex="-1"></div>');
});

// ------------------------------------------------------------------------------------------- what a developer is told

test('two bindings of a key in one place are told of once, by name; in two panels, or in one and at the window, they are no mistake', () => {
  const parts = (): ReactNode => [h(Keys, { key: 'a', bind: [says('⌘ D', 'x', { name: 'Duplicate' })] }), h(Keys, { key: 'b', bind: [says('⌘ D', 'y', { name: 'Remove from a selection' })] })];
  const m = mount(parts());
  m.render(null);
  m.render(parts());
  assert.equal(told.length, 1);
  assert.match(told[0]!, /“⌘ D” is bound twice at the window: Duplicate and Remove from a selection/);
  cleanup();
  told = [];
  mount([h(Panel, { key: 'a', id: 'a', bind: [says('⌘ E', 'x')] }), h(Panel, { key: 'b', id: 'b', bind: [says('⌘ E', 'y')] }), h(Keys, { key: 'c', bind: [says('⌘ E', 'z')] })]);
  assert.deepEqual(told, []);
  cleanup();
  // One panel, by two refs.
  function Twice(): ReactNode {
    const [one, two] = [useRef<HTMLElement | null>(null), useRef<HTMLElement | null>(null)];
    useKeys([says('⌘ E', 'x', { name: 'Export' })], { place: one });
    useKeys([says('⌘ E', 'y', { name: 'Edit' })], { place: two });
    return h('div', { ref: (el: HTMLElement | null) => void (one.current = two.current = el) });
  }
  mount(h(Twice));
  assert.equal(told.length, 1);
  assert.match(told[0]!, /“⌘ E” is bound twice in one panel: Export and Edit\. The one drawn last is asked first\./);
});

test('one that is off meets nobody in its key; it is told of once it is on', () => {
  const [on1, on2] = [says('⌘ D', 'x', { name: 'Double' }), says('⌘ D', 'y', { name: 'Delete' })];
  const by = {
    'by itself': { bind: [{ ...on2, name: 'Drop', enabled: false }] },
    'with all of its hook': { bind: [on2], enabled: false },
  };
  for (const [how, off] of Object.entries(by))
    for (const first of [true, false]) {
      const drawn = (second: { bind: readonly KeyBinding[]; enabled?: boolean }): ReactNode => {
        const parts = [h(Keys, { key: 'a', bind: [on1] }), h(Keys, { key: 'b', ...second })];
        return first ? parts : parts.reverse();
      };
      const m = mount(drawn(off));
      assert.deepEqual(told, [], `${how}, ${first ? 'after' : 'before'} the one that is on`);
      m.render(drawn({ bind: [{ ...on2, name: `${how} ${first}` }] }));
      assert.equal(told.length, 1);
      assert.match(told[0]!, /“⌘ D” is bound twice at the window/);
      cleanup();
      told = [];
    }
});

test('two spellings of one press are told of too, unless they are one act', () => {
  mount(h(Keys, { bind: [says('⇧ ⌘ ?', 'x', { name: 'Help' }), says('⌘ ?', 'y', { name: 'Keys' })] }));
  assert.equal(told.length, 1);
  assert.match(told[0]!, /“⇧ ⌘ \?” and “⌘ \?” are one press here, and are bound at the window: Help and Keys\. The first in the list is asked first\./);
  cleanup();
  told = [];
  on('windows');
  mount(h(Keys, { bind: [says('⌃ D', 'x', { name: 'Delete a line' }), says('⌘ D', 'y', { name: 'Double' })] }));
  assert.match(told[0]!, /“⌃ D” and “⌘ D” are one press here/);
  cleanup();
  told = [];
  on('mac');
  // On the keyboard that keys are written for.
  mount(h(Keys, { bind: [says('?', 'x', { name: 'Every key' }), says('⇧ /', 'y', { name: 'Search' })] }));
  assert.match(told[0]!, /“\?” and “⇧ \/” are one press here, and are bound at the window: Every key and Search\./);
  cleanup();
  told = [];
  const run = (): void => void ran.push('in');
  mount(h(Keys, { bind: [{ keys: '⌘ +', run }, { keys: '⌘ =', run }, says('/', 'z'), says('⇧ 7', 'z')] }));
  assert.deepEqual(told, []);
});

test('a key the browser keeps is told of and not bound; so is one off a Mac that is Ctrl there', () => {
  mount(h(Keys, { bind: [says('⌘ N', 'new')] }));
  assert.equal(told.length, 1);
  assert.match(told[0]!, /“⌘ N” is kept by the browser/);
  assert.ok(!type(doc.body, ['⌘', 'n', 'KeyN', 78]).defaultPrevented);
  assert.deepEqual(heard(), []);
  cleanup();
  told = [];
  on('windows');
  mount(h(Keys, { bind: [says('⌃ T', 'tab')] }));
  type(doc.body, ['Ctrl', 't', 'KeyT', 84]);
  assert.deepEqual(heard(), []);
  assert.match(told[0]!, /“⌃ T” is kept by the browser/);
});

test('keys written another way than the table writes them are told of, with how; keys that are none, too', () => {
  mount(h(Keys, { bind: [says('⌘⇧Z', 'redo')] }));
  assert.match(told[0]!, /“⌘⇧Z” is written “⇧ ⌘ Z”/);
  cleanup();
  told = [];
  mount(h(Keys, { bind: [says('⇧ Double-click', 'off', { enabled: false })] }));
  mount(h(Keys, { bind: [says('⇧ Double-click', 'all off')], enabled: false }));
  assert.deepEqual(told, [], 'one that is off is no matter');
  mount(h(Keys, { bind: [says('⇧ Click', 'more')] }));
  assert.match(told[0]!, /“⇧ Click” is not a key: nothing is bound/);
  cleanup();
  told = [];
  mount(h(Keys, { bind: [says('⌃ ⌘ M', 'mirror')] }));
  assert.match(told[0]!, /“⌃ ⌘ M” answers on a Mac only/);
});

test('in production nothing is told, and what is bound is the same', () => {
  const mode = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  try {
    mount(h(Keys, { bind: [says('⌘ N', 'new'), says('⌘ J', 'one'), says('⌘ J', 'two')] }));
    type(doc.body, ['⌘', 'n', 'KeyN', 78]);
    type(doc.body, ['⌘', 'j', 'KeyJ', 74]);
    assert.deepEqual(heard(), ['one']);
    assert.deepEqual(told, []);
  } finally {
    if (mode === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = mode;
  }
});
