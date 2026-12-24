// A table of keys: what it refuses as it is defined and what a settlement lets through, its lists and its search; then the
// provider that gives it to an application: a command bound by its row, single letters turned off, and a button that runs what
// the key runs.
import { dom } from './dom.test-helper.ts';
import { cleanup, mount } from './render.test-helper.ts';
import { type } from './typist.test-helper.ts';
import { afterEach, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement as h, StrictMode, useRef, type ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { SPOKEN_KEYS } from './key-format.ts';
import { defineKeys, findRows, isSettled, keyClashes, respelled, type KeyRow, type KeyTableDefinition } from './key-table.ts';
import { KeysProvider, useKeyTable, useRunCommand } from './keys-provider.ts';
import type { KeyPress } from './match-keys.ts';
import { useKeys, useQuietKeys, type KeyBinding, type UseKeysOptions } from './use-keys.ts';

const places = ['Everywhere', 'Picture', 'Layers'];
const groups = ['Edit', 'View'];
const table = (rows: readonly KeyRow[], more: Partial<KeyTableDefinition> = {}): KeyTableDefinition => ({ places, everywhere: 'Everywhere', groups, rows, ...more });
const row = (keys: string, does: string, where = 'Everywhere', more: Partial<KeyRow> = {}): KeyRow => ({ keys, does, where, group: 'Edit', ...more });
const clashes = (...rows: KeyRow[]): string[] => keyClashes(table(rows)).map(({ why, keys, where }) => `${why}: ${keys} in ${where}`);
/** What defineKeys says as it refuses. */
const refusal = (definition: KeyTableDefinition): string => {
  try {
    defineKeys(definition);
  } catch (error) {
    return (error as Error).message;
  }
  return '';
};

// ------------------------------------------------------------------------------------------------------ what is refused

test('one key twice in one place is refused, and named; settled, it passes; a third row of it is refused again', () => {
  const two = [row('⌘ D', 'Duplicate'), row('⌘ D', 'Put away')];
  const said = refusal(table(two));
  assert.match(said, /“⌘ D” in Everywhere is there twice: “Duplicate” and “Put away”/);
  const settled = [{ keys: '⌘ D', decision: 'A key in hand is put away; else the layer is doubled.', by: 'picked' }] as const;
  assert.equal(refusal(table(two, { settled })), '');
  assert.match(refusal(table([...two, row('⌘ D', 'Draw')], { settled })), /twice: “Duplicate” and “Put away” and “Draw”/);
  assert.equal(refusal(table([...two, row('⌘ D', 'Draw')], { settled: [{ ...settled[0], rows: 3 }] })), '');
  // It settles the places it names, and no other.
  assert.equal(refusal(table(two, { settled: [{ ...settled[0], where: ['Everywhere'] }] })), '');
  assert.match(refusal(table(two, { settled: [{ ...settled[0], where: ['Layers'] }] })), /twice/);
});

test('a place’s key that answers everywhere too is refused, unless it is settled; in two places it is no clash', () => {
  const both = [row('⌘ A', 'Choose all'), row('⌘ A', 'Choose every layer', 'Layers')];
  assert.match(refusal(table(both)), /“⌘ A” in Layers also answers everywhere: “Choose every layer” and “Choose all” \(Everywhere\)/);
  assert.equal(refusal(table(both, { settled: [{ keys: '⌘ A', decision: 'The inner place first.', by: 'place' }] })), '');
  assert.deepEqual(clashes(row('← →', 'Move it', 'Picture'), row('← →', 'Fold', 'Layers')), []);
  assert.deepEqual(clashes(...both), ['also everywhere: ⌘ A in Layers'], 'told once');
  // Settled for two in one place, and there is one for everywhere besides: the inner place still goes first, and a third is one too many.
  const settled = [{ keys: '⌘ A', decision: 'By what is picked, the inner place first.', by: 'picked' }] as const;
  const three = [row('⌘ A', 'Choose this lot', 'Layers'), ...both];
  assert.equal(refusal(table(three, { settled })), '');
  assert.match(refusal(table([row('⌘ A', 'Choose none', 'Layers'), ...three], { settled })), /^[^-]*- “⌘ A” in Layers is there twice: “Choose none” and “Choose this lot” and “Choose every layer”[^-]*$/);
});

test('spaces and case do not make another key', () => {
  assert.deepEqual(clashes(row('⌥ ⌘ 1', 'One'), row('⌥⌘1', 'Two')), ['written out of order: ⌥⌘1 in Everywhere', 'twice in one place: ⌥ ⌘ 1 in Everywhere']);
  assert.deepEqual(clashes(row('⌘ d', 'One'), row('⌘ D', 'Two')), ['twice in one place: ⌘ d in Everywhere']);
  // A gesture is one as it is written; keys that are many are told of once.
  assert.deepEqual(clashes(row('⇧ Click', 'One'), row('⇧ Click', 'Two')), ['twice in one place: ⇧ Click in Everywhere']);
  assert.deepEqual(clashes(row('1 … 9', 'One'), row('1 … 9', 'Two')), ['twice in one place: 1 … 9 in Everywhere']);
});

test('what the browser keeps is refused: on a Mac, and what becomes it elsewhere', () => {
  for (const keys of ['⌘ N', '⇧ ⌘ N', '⌘ T', '⌘ W', '⇧ ⌘ W', '⌘ Q', '⇧ ⌘ T', '⌃ ⇥', '⌃ ⇧ ⇥']) assert.match(refusal(table([row(keys, 'It')])), /is kept by the browser, which never gives it to a page\./, keys);
  assert.match(refusal(table([row('⌃ ⇧ T', 'Test')])), /kept by the browser, which never gives it to a page; off a Mac give it its own spelling/);
  assert.deepEqual(clashes(row('⌃ ⇧ T', 'Test', 'Everywhere', { other: 'Alt Shift T' })), []);
  assert.deepEqual(clashes(row('⇧ ⌘ Q', 'One'), row('⌥ ⌘ N', 'Two'), row('T', 'Three')), []);
  assert.deepEqual(clashes(row('⌘ T', 'Text', 'Everywhere', { other: 'Alt T' })), ['kept by the browser: ⌘ T in Everywhere'], 'a spelling elsewhere does not free it on a Mac');
});

test('⌃ and ⌘ together have no form off a Mac: the row says one', () => {
  assert.match(refusal(table([row('⌃ ⌘ M', 'Mirror')])), /“⌃ ⌘ M” in Everywhere \(“Mirror”\) has no form off a Mac/);
  assert.deepEqual(clashes(row('⌃ ⌘ M', 'Mirror', 'Everywhere', { other: 'Ctrl Shift M' })), []);
});

test('keys out of order, or without their spaces, are refused with the right spelling', () => {
  assert.match(refusal(table([row('⌘⇧Z', 'Redo')])), /“⌘⇧Z” in Everywhere \(“Redo”\) is written “⇧ ⌘ Z”/);
  assert.equal(respelled('⌘ ⇧ Z'), '⇧ ⌘ Z');
  assert.equal(respelled('⌘⌥1…5'), '⌥ ⌘ 1 … 5');
  for (const keys of ['⌥ ⇧ ⌘ V', '← → ↑ ↓', '⌘ [ ⌘ ]', '1 … 9 0', '? Hold', '⌘ Hold', '⇧ Click', 'Space Drag', '⌘ +', '⌥ ← →', 'F9', '⌃ ⇧ ⌘ Space']) assert.equal(respelled(keys), keys);
});

test('two rows that Ctrl makes one key off a Mac are refused, unless one has a spelling of its own there', () => {
  assert.match(refusal(table([row('⌃ D', 'Down a line'), row('⌘ D', 'Double')])), /“⌃ D” and “⌘ D” are one key off a Mac: “Down a line” and “Double”/);
  assert.deepEqual(clashes(row('⌃ D', 'Down a line', 'Everywhere', { other: 'Alt D' }), row('⌘ D', 'Double')), []);
  assert.deepEqual(clashes(row('⌃ D', 'Down a line', 'Layers'), row('⌘ D', 'Double')), ['one key off a Mac: ⌃ D in Layers']);
  // Told once, by its signs, when it is one key on a Mac already.
  assert.deepEqual(clashes(row('⌘ D', 'One'), row('⌘ D', 'Two')), ['twice in one place: ⌘ D in Everywhere']);
  // Settled on a Mac, and a third comes to it off one.
  const settled = [{ keys: '⌘ D', decision: 'By what is picked.', by: 'picked' }] as const;
  assert.match(refusal(table([row('⌘ D', 'One'), row('⌘ D', 'Two'), row('⌃ D', 'Three')], { settled })), /^The table of keys does not hold together:\n- “⌘ D” and “⌃ D” are one key off a Mac: “One” and “Two” and “Three”/);
  // One command there is no clash of keys, whatever else it is.
  assert.deepEqual(clashes(row('⌃ D', 'One', 'Layers', { command: 'go' }), row('⌘ D', 'One', 'Layers', { command: 'go' })), ['one command, two rows: ⌃ D in Layers']);
});

test('two spellings of one press are refused as that: on the keyboard the table is written for, ? is ⇧ /', () => {
  assert.match(refusal(table([row('?', 'Show every key'), row('⇧ /', 'Search')])), /“\?” and “⇧ \/” in Everywhere are one press: “Show every key” and “Search”\. Say in settled how they are told apart, or give one another key\./);
  for (const [one, two] of [['⌘ +', '⌘ ='], ['⇧ ⌘ =', '⌘ +'], ['⇧ 1', '!'], ['⌃ ⇧ /', '⌃ ?'], ['⌥ ⇧ [', '⌥ {'], ['⌫', 'Backspace'], ['⌘ −', '⌘ -'], ['1 … 9', '3'], ['← →', '→'], ['Space', 'Space Drag']] as const)
    assert.deepEqual(clashes(row(one, 'One'), row(two, 'Two')), [`two spellings of one press: ${one} in Everywhere`], `${one} and ${two}`);
  for (const [one, two] of [['/', '?'], ['⌘ =', '⇧ ⌘ ='], ['1', '⇧ 1'], ['1', '⌥ 1'], ['⌥ 1', '⌥ !'], ['⌫', '⌦'], ['A', '⇧ A'], ['1 … 3', '4'], ['⌥ Click', '⌥ Drag']] as const) assert.deepEqual(clashes(row(one, 'One'), row(two, 'Two')), [], `${one} and ${two}`);
  assert.match(refusal(table([row('?', 'Show every key'), row('⇧ /', 'Search', 'Layers')])), /“⇧ \/” and “\?” in Layers are one press: “Search” and “Show every key” \(Everywhere\)/);
  assert.deepEqual(clashes(row('⇧ /', 'One', 'Picture'), row('?', 'Two', 'Layers')), [], 'in two places it is none');
  // Each lot of rows once, however many presses they share, with the one that has most of them.
  assert.deepEqual(clashes(row('1 … 9', 'One'), row('3 … 5', 'Two'), row('4', 'Three'), row('8', 'Four')), ['two spellings of one press: 1 … 9 in Everywhere', 'two spellings of one press: 1 … 9 in Everywhere']);
});

test('one command written both ways is no clash, nor are two rows of it; settled by either spelling, two commands pass and a third does not', () => {
  const both = (where: string, more: Partial<KeyRow> = {}): KeyRow[] => [row('⌘ +', 'Zoom in', 'Picture', { command: 'in' }), row('⌘ =', 'Zoom in', where, { command: 'in', ...more })];
  assert.deepEqual(clashes(...both('Picture')), []);
  assert.deepEqual(clashes(...both('Everywhere')), []);
  assert.deepEqual(clashes(...both('Picture', { command: 'other' })), ['two spellings of one press: ⌘ + in Picture']);
  assert.deepEqual(clashes(...both('Picture'), row('F5', 'Zoom in', 'Picture', { command: 'in' })), ['one command, two rows: ⌘ + in Picture'], 'another key of it is another row');
  assert.deepEqual(clashes(row('⌘ D', 'One', 'Layers', { command: 'go' }), row('⌘ D', 'One', 'Layers', { command: 'go' })), ['twice in one place: ⌘ D in Layers']);

  const two = [row('?', 'Show every key'), row('⇧ /', 'Search')];
  for (const keys of ['?', '⇧ /']) {
    const settled = [{ keys, decision: 'The search, while the list has the keyboard.', by: 'focus' }] as const;
    assert.equal(refusal(table(two, { settled })), '', keys);
    assert.match(refusal(table([...two, row('⇧ ?', 'Help')], { settled })), /“\?” and “⇧ \/” and “⇧ \?” in Everywhere are one press/, keys);
  }
});

test('a place or a group nobody declared, and a command with two rows in one place', () => {
  assert.deepEqual(clashes(row('A', 'One', 'Stage'), { ...row('B', 'Two'), group: 'Other' }), ['place not declared: A in Stage', 'group not declared: B in Everywhere']);
  assert.deepEqual(clashes(row('A', 'One', 'Layers', { command: 'go' }), row('B', 'Two', 'Layers', { command: 'go' })), ['one command, two rows: A in Layers']);
  assert.deepEqual(clashes(row('A', 'One', 'Layers', { command: 'go' }), row('B', 'Two', 'Picture', { command: 'go' })), []);
});

test('in production a table that clashes is given all the same: the application stands up', () => {
  const was = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  try {
    assert.equal(defineKeys(table([row('K', 'One'), row('K', 'Two')])).rows.length, 2);
  } finally {
    if (was === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = was;
  }
  assert.match(refusal(table([row('K', 'One'), row('K', 'Two')])), /twice/);
});

test('one error names every clash', () => {
  const said = refusal(table([row('⌘ N', 'New'), row('⌘⇧Z', 'Redo'), row('K', 'One'), row('K', 'Two')]));
  assert.equal(said.split('\n- ').length, 4);
});

// ------------------------------------------------------------------------------------------------------- its lists

const whole = defineKeys(
  table([
    row('⌘ D', 'Duplicate', 'Everywhere', { command: 'double' }),
    row('⇧ 1', 'Zoom to fit', 'Picture', { group: 'View', command: 'fit' }),
    row('⌘ +', 'Zoom in', 'Picture', { group: 'View' }),
    row('K', 'Add a keyframe', 'Layers', { command: 'key' }),
    row('⌃ ⇧ ⌘ [', 'Send to the back', 'Picture', { other: 'Ctrl Shift [', command: 'back' }),
    row('Esc', 'Put it down'),
    row('? Hold', 'Say every key'),
    row('PgDn', 'A page of layers down', 'Layers'),
  ]),
);
const found = (words: string, platform: 'mac' | 'windows' = 'mac'): string[] => whole.find(words, platform).map(({ does }) => does);

test('a place lists its own rows, then the ones that answer anywhere; a command, its first row', () => {
  assert.deepEqual(whole.inPlace('Layers').map(({ keys }) => keys), ['K', 'PgDn', '⌘ D', 'Esc', '? Hold']);
  assert.deepEqual(whole.inPlace('Everywhere').map(({ keys }) => keys), ['⌘ D', 'Esc', '? Hold']);
  assert.equal(whole.row('fit')?.keys, '⇧ 1');
  assert.ok(whole.row('nothing') === undefined);
});

test('found by its words in any case and order, and whole when nothing is typed', () => {
  assert.deepEqual(found('ZOOM'), ['Zoom to fit', 'Zoom in']);
  assert.deepEqual(found('fit zo'), ['Zoom to fit']);
  assert.equal(found('  ').length, whole.rows.length);
  assert.deepEqual(found('zoom away'), []);
});

test('found by its keys: as signs, by their names, and as this system writes them', () => {
  for (const words of ['⌘ D', '⌘d', '⌘+D', 'cmd d', 'command D', 'Cmd+D', 'cmd-d', 'cmdd']) assert.deepEqual(found(words), ['Duplicate'], words);
  for (const words of ['ctrl d', 'Ctrl+D', 'control d', '⌘ d']) assert.deepEqual(found(words, 'windows'), ['Duplicate'], words);
  assert.deepEqual(found('ctrl d'), [], 'on a Mac it is ⌘');
  assert.deepEqual(found('ctrl [', 'windows'), ['Send to the back']);
  assert.deepEqual(found('shift 1'), ['Zoom to fit']);
  for (const words of ['cmd +', 'cmd++', '⌘+', '+']) assert.deepEqual(found(words), ['Zoom in'], words);
  assert.deepEqual(found('cmd+shift+'), ['Send to the back'], 'as it is being typed');
  assert.deepEqual(found('escape'), ['Put it down']);
  assert.deepEqual(found('?'), ['Say every key']);
  assert.deepEqual(found('page down'), ['A page of layers down']);
});

test('one character is a whole key, more of them the beginning of its name; each figure of a range is found', () => {
  const rows = defineKeys(table([row('⌫', 'Take it away'), row('B', 'Bold'), row('1 … 9 0', 'How much of it shows')]));
  const by = (words: string): string[] => rows.find(words, 'mac').map(({ does }) => does);
  assert.deepEqual(by('b'), ['Bold'], 'and not Backspace');
  assert.deepEqual(by('backsp'), ['Take it away']);
  assert.deepEqual(by('5'), ['How much of it shows']);
});

test('found by the names its keys are given, and with nothing typed the rows are the very same', () => {
  assert.deepEqual(findRows(whole.rows, 'befehl d', 'mac').length, 0);
  const german = { ...SPOKEN_KEYS, mac: { ...SPOKEN_KEYS.mac, '⌘': 'Befehl' } };
  assert.deepEqual(findRows(whole.rows, 'befehl d', 'mac', german).map(({ does }) => does), ['Duplicate']);
  assert.ok(findRows(whole.rows, ' ', 'mac') === whole.rows);
});

// ------------------------------------------------------------------------------------------------------ in an application

let ran: string[] = [];
let told: string[] = [];
const { warn } = console;
const doc = dom.document;
beforeEach(() => {
  ran = [];
  told = [];
  doc.documentElement.setAttribute('data-os', 'mac');
  console.warn = (...words: unknown[]) => void told.push(words.join(' '));
});
afterEach(() => {
  cleanup();
  console.warn = warn;
});
const heard = (): string[] => ran.splice(0);
function Keys({ bind, ...options }: { bind: readonly KeyBinding[] } & UseKeysOptions): null {
  useKeys(bind, options);
  return null;
}
const says = (command: string, more: Partial<KeyBinding> = {}): KeyBinding => ({ command, run: () => void ran.push(command), ...more }) as KeyBinding;
const app = (children: ReactNode, more: { letters?: boolean } = {}): ReactNode => h(KeysProvider, { table: whole, ...more, children });
let run: (command: string) => boolean;
function Button(): null {
  run = useRunCommand();
  return null;
}

test('a command is bound by the keys of its row, with the spelling it has off a Mac', () => {
  mount(app([h(Keys, { key: 1, bind: [says('double'), says('back')] })]));
  type(doc.body, ['⌘', 'd', 'KeyD', 68]);
  type(doc.body, ['⌃⇧⌘', '[', 'BracketLeft']);
  assert.deepEqual(heard(), ['double', 'back']);
  doc.documentElement.setAttribute('data-os', 'windows');
  type(doc.body, ['Ctrl', 'd', 'KeyD', 68]);
  type(doc.body, ['Ctrl Shift', '{', 'BracketLeft']);
  assert.deepEqual(heard(), ['double', 'back']);
});

test('a key of the table written out where it is bound has that spelling too', () => {
  doc.documentElement.setAttribute('data-os', 'windows');
  mount(app(h(Keys, { bind: [{ keys: '⌃⇧⌘[', run: () => void ran.push('back') }] })));
  type(doc.body, ['Ctrl Shift', '{', 'BracketLeft']);
  assert.deepEqual(heard(), ['back']);
});

test('given another table, its keys are the ones that run', () => {
  const other = defineKeys(table([row('⌘ U', 'Duplicate', 'Everywhere', { command: 'double' })]));
  const both = (): string[] => (type(doc.body, ['⌘', 'd', 'KeyD', 68]), type(doc.body, ['⌘', 'u', 'KeyU', 85]), heard());
  const bind = [says('double')];
  const m = mount(h(KeysProvider, { table: whole, children: h(Keys, { bind }) }));
  assert.deepEqual(both(), ['double']);
  m.render(h(KeysProvider, { table: other, children: h(Keys, { bind }) }));
  assert.ok(!type(doc.body, ['⌘', 'd', 'KeyD', 68]).defaultPrevented);
  assert.deepEqual(both(), ['double']);
});

test('a quiet lets a command through by its name', () => {
  function Quiet(): null {
    useQuietKeys(['double']);
    return null;
  }
  mount(app([h(Quiet, { key: 'q' }), h(Keys, { key: 1, bind: [says('double'), { keys: '⌘ U', run: () => void ran.push('no') }] })]));
  type(doc.body, ['⌘', 'd', 'KeyD', 68]);
  type(doc.body, ['⌘', 'u', 'KeyU', 85]);
  assert.deepEqual(heard(), ['double']);
});

test('without letters a letter, a figure or a sign is no key; with ⌘ or ⌃ it is, and so are the keys that type nothing', () => {
  const bind = ['K', '⇧ 1', '?', '⌥ A', '⌘ K', '⌃ A', 'Space', '↵', '→', 'F2'].map((keys): KeyBinding => ({ keys, run: () => void ran.push(keys) }));
  const all = (): string[] => {
    for (const [held, key, code] of [['', 'k', 'KeyK'], ['⇧', '!', 'Digit1'], ['⇧', '?', 'Slash'], ['⌥', 'å', 'KeyA'], ['⌘', 'k', 'KeyK'], ['⌃', 'a', 'KeyA'], ['', ' ', 'Space'], ['', 'Enter', 'Enter'], ['', 'ArrowRight', 'ArrowRight'], ['', 'F2', 'F2']] as const) type(doc.body, [held, key, code]);
    return heard();
  };
  const m = mount(app(h(Keys, { bind }), { letters: false }));
  assert.deepEqual(all(), ['⌘ K', '⌃ A', 'Space', '↵', '→', 'F2']);
  m.render(app(h(Keys, { bind })));
  assert.equal(all().length, bind.length);
});

test('a command no table has, or no provider above, binds nothing and says so', () => {
  mount(h(Keys, { bind: [says('double')] }));
  assert.match(told[0]!, /“double” with no KeysProvider above it/);
  cleanup();
  told = [];
  mount(app(h(Keys, { bind: [says('fly')] })));
  assert.match(told[0]!, /“fly”, which the table of keys does not have/);
  type(doc.body, ['⌘', 'd', 'KeyD', 68]);
  assert.deepEqual(heard(), []);
});

test('a command whose keys are no key, here or off a Mac, is told of where it is bound: written everywhere, heard nowhere', () => {
  for (const [keys, other, said] of [['Cmd K', undefined, /“Cmd K” \(go\) in the table of keys is not a key/], ['⌘ K', 'Ctrl+K', /“Ctrl\+K” \(go\), a spelling off a Mac/]] as const) {
    told = [];
    const mine = defineKeys(table([row(keys, 'Go', 'Everywhere', { command: 'go', ...(other ? { other } : {}) })]));
    mount(h(KeysProvider, { table: mine, children: h(Keys, { bind: [says('go')] }) }));
    assert.equal(told.length, 1);
    assert.match(told[0]!, said);
    cleanup();
  }
});

test('a row of one place bound at the window is told of: there it answers everywhere', () => {
  mount(app(h(Keys, { bind: [says('fit')] })));
  assert.match(told[0]!, /“⇧ 1” \(fit\) in Picture, and it is bound at the window/);
  cleanup();
  told = [];
  const half = defineKeys(table([row('⇧ 2', 'Half as large', 'Picture', { command: 'half' })]));
  function Picture(): ReactNode {
    const place = useRef<HTMLDivElement>(null);
    useKeys([says('half')], { place });
    return h('div', { ref: place });
  }
  mount(h(KeysProvider, { table: half, children: h(Picture) }));
  assert.deepEqual(told, [], 'in its panel it is where it belongs');
});

test('a command with a key for everywhere and another in one place: at the window the first alone, in its panel both', () => {
  const zoom = defineKeys(table([row('⌘ +', 'Zoom in', 'Everywhere', { command: 'in' }), row('+', 'Zoom in', 'Picture', { command: 'in' })]));
  function Picture(): ReactNode {
    const place = useRef<HTMLDivElement>(null);
    useKeys([says('in', { run: () => void ran.push('picture') })], { place });
    return h('div', { ref: place, id: 'picture', tabIndex: -1 });
  }
  const parts = (more: ReactNode): ReactNode => h(KeysProvider, { table: zoom, children: [h(Keys, { key: 1, bind: [says('in', { run: () => void ran.push('window') })] }), more] });
  const both = (from: Element): string[] => (type(from, ['⌘', '=', 'Equal']), type(from, ['⇧', '+', 'Equal']), heard());
  const m = mount(parts(null));
  assert.deepEqual(both(doc.body), ['window']);
  m.render(parts(h(Picture, { key: 2 })));
  assert.deepEqual(both(doc.querySelector('#picture')!), ['picture', 'picture']);
  assert.deepEqual(told, []);
});

test('two bindings of a key that the table settles are told of by nobody', () => {
  const settled = defineKeys(table([row('⌘ J', 'Join'), row('⌘ J', 'Jump')], { settled: [{ keys: '⌘J', decision: 'By what is picked.', by: 'picked' }] }));
  assert.ok(isSettled(settled, '⌘ J') && !isSettled(settled, '⌘ D'));
  const two = [{ keys: '⌘ J', run: () => {} }, { keys: '⌘ J', run: () => {} }];
  mount(h(KeysProvider, { table: settled, children: h(Keys, { bind: two }) }));
  assert.deepEqual(told, []);
  cleanup();
  mount(h(Keys, { bind: two }));
  assert.equal(told.length, 1);
  cleanup();
  told = [];
  // By either spelling of the press, whichever is bound first.
  const help = defineKeys(table([row('?', 'Every key'), row('⇧ /', 'Search')], { settled: [{ keys: '⇧ /', decision: 'By where the keyboard is.', by: 'focus' }] }));
  const spelled = [{ keys: '?', run: () => {} }, { keys: '⇧ /', run: () => {} }];
  for (const bind of [spelled, [...spelled].reverse()]) {
    mount(h(KeysProvider, { table: help, children: h(Keys, { bind }) }));
    assert.deepEqual(told, []);
    cleanup();
  }
});

test('a button runs what the key runs: the same handler, the newest, once; false when nothing did', () => {
  let got: KeyPress | undefined;
  const m = mount(app([h(Button, { key: 'b' }), h(Keys, { key: 1, bind: [says('double', { run: (press: KeyPress) => void ((got = press), ran.push('old')), release: () => void ran.push('let go') } as never)] })]));
  assert.equal(run('double'), true);
  assert.deepEqual(heard(), ['old', 'let go'], 'a button is pressed and let go');
  assert.deepEqual(got, { key: 'd', code: '', ctrlKey: false, altKey: false, shiftKey: false, metaKey: true, repeat: false, target: null }, 'the press its key would be');
  m.render(app([h(Button, { key: 'b' }), h(Keys, { key: 1, bind: [says('double', { run: () => void ran.push('new') })] })]));
  assert.equal(run('double'), true);
  assert.deepEqual(heard(), ['new']);
  assert.equal(run('key'), false, 'a command nothing is bound to');
  m.render(app([h(Button, { key: 'b' }), h(Keys, { key: 1, bind: [says('double', { enabled: false })] }), h(Keys, { key: 2, bind: [says('key')], enabled: false })]));
  assert.equal(run('double'), false);
  assert.equal(run('key'), false);
  assert.deepEqual(heard(), []);
  m.render(app([h(Button, { key: 'b' }), h(Keys, { key: 1, bind: [says('double')] })]));
  m.render(app(h(Button, { key: 'b' })));
  assert.equal(run('double'), false, 'nor one that is gone');
  assert.deepEqual(heard(), []);
  assert.equal(run('fly'), false);
  assert.match(told.at(-1)!, /has no command “fly”/);
});

test('off a Mac a button’s press is the key as that system has it', () => {
  doc.documentElement.setAttribute('data-os', 'windows');
  let got: KeyPress | undefined;
  mount(app([h(Button, { key: 'b' }), h(Keys, { key: 1, bind: [says('back', { run: (press: KeyPress) => void (got = press) } as never)] })]));
  assert.equal(run('back'), true);
  assert.deepEqual([got!.key, got!.ctrlKey, got!.shiftKey, got!.altKey, got!.metaKey], ['[', true, true, false, false]);
});

test('a command bound twice: the one drawn last, and one that says false passes it on, as by the key', () => {
  mount(app([h(Button, { key: 'b' }), h(Keys, { key: 1, bind: [says('double', { run: () => void ran.push('first') })] }), h(Keys, { key: 2, bind: [says('double', { run: () => (ran.push('last'), false) })] })]));
  assert.equal(run('double'), true);
  assert.deepEqual(heard(), ['last', 'first']);
  type(doc.body, ['⌘', 'd', 'KeyD', 68]);
  assert.deepEqual(heard(), ['last', 'first']);
});

test('without letters a button still runs its command: only the key is off', () => {
  mount(app([h(Button, { key: 'b' }), h(Keys, { key: 1, bind: [says('key')] })], { letters: false }));
  type(doc.body, ['', 'k', 'KeyK', 75]);
  assert.deepEqual(heard(), []);
  assert.equal(run('key'), true);
  assert.deepEqual(heard(), ['key']);
});

test('the table is read anywhere under its provider, null outside, on a server and under StrictMode', () => {
  let got: unknown;
  function Reads(): null {
    got = useKeyTable();
    return null;
  }
  renderToString(app(h(Reads)));
  assert.ok(got === whole);
  renderToString(h(Reads));
  assert.ok(got === null);
  mount(h(StrictMode, null, app([h(Button, { key: 'b' }), h(Keys, { key: 1, bind: [says('double')] })])));
  assert.equal(run('double'), true);
  assert.deepEqual(heard(), ['double']);
});
