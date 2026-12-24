// What a palette finds for the words typed in it, and in what order: a row by the start of its label, a word's, inside it, its
// initials, then by what stands beside it; and the sections by the best row in each, what comes late under what was there.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { INITIALS, INSIDE, KEY, marksBeside, marksIn, rankRows, scorePaletteItem, standOn, standSections, standTo, STARTS, WORD, WORDS, type Findable, type Part, type Standing } from './command-find.ts';

const row = (label: string, more: Partial<Findable> = {}): Findable => ({ id: label, label, ...more });
const LABELS = ['Bring forward', 'Bring to the front', 'Align left', 'Align right', 'Distribute evenly', 'Italic', 'Duplicate', 'Flip', 'Trim the bar', 'Lock', 'Half'];
const all = LABELS.map((label) => row(label));
const found = (typed: string, items: readonly Findable[] = all, recent?: readonly string[], most?: number): string[] => rankRows(items, typed, recent, most).map(({ label }) => label);

test('a row answers by its start, by a word’s, inside, by its initials, then by the words beside it; and not at all', () => {
  const align = row('Align left', { words: 'to the edge 12', where: 'Arrange' });
  const said: Record<string, number> = { align: STARTS, 'align l': STARTS, left: WORD, lig: INSIDE, al: STARTS, 'al ': STARTS, eft: INSIDE, arr: WORDS, '12': WORDS, z: 0, '': 0, ' ': 0, 'a z': 0 };
  for (const [words, score] of Object.entries(said)) assert.equal(scorePaletteItem(align, words), score, `“${words}”`);
  assert.equal(scorePaletteItem(row('Bring forward'), 'bf'), INITIALS);
  assert.equal(scorePaletteItem(row('Bring to the front'), 'btt'), INITIALS);
  assert.equal(scorePaletteItem(row('Bring to the front'), 'tf'), 0, 'its initials from the first');
  assert.ok(STARTS > WORD && WORD > KEY && KEY > INSIDE && INSIDE > INITIALS && INITIALS > WORDS && WORDS > 0);
});

test('one letter is asked of the name alone: in what stands beside it half of forty layers would have it', () => {
  const logo = row('Logo', { where: 'Shape', words: 'mark 4' });
  for (const [words, score] of Object.entries({ a: 0, ap: WORDS, é: 0, 4: WORDS, 'logo a': WORDS, 'logo ap': WORDS, 'a o': WORDS })) assert.equal(scorePaletteItem(logo, words), score, `“${words}”`);
  const title = row('タイトル', { where: '文字のレイヤー' });
  assert.equal(scorePaletteItem(title, '文'), WORDS, 'a sign that is a word of its own says enough');
  assert.equal(scorePaletteItem(row('Лого', { where: 'Фигура' }), 'г'), INSIDE);
  assert.equal(scorePaletteItem(row('Лого', { where: 'Фигура' }), 'ф'), 0);
});

test('“ali” puts Align left first, “bf” Bring forward', () => {
  assert.equal(found('ali')[0], 'Align left');
  assert.deepEqual(found('bf'), ['Bring forward']);
});

test('by its very key, as people write it: by signs, by names, as a Mac has it and as the others do, in any order, whatever stands between', () => {
  const said: readonly (readonly [Partial<Findable>, ...string[]])[] = [
    [{ keys: '⌘ D' }, '⌘D', '⌘ d', '⌘+D', 'cmd d', 'cmd+d', 'Cmd-D', 'cmdd', 'command d', 'Ctrl D', 'ctrl+d', 'ctrl-d', 'ctrl + d', 'ctrld', 'control d'],
    [{ keys: '⇧ ⌘ Z' }, '⇧⌘Z', '⌘⇧Z', 'cmd+shift+z', 'shift cmd z', 'Ctrl+Shift+Z', 'shift-ctrl-z'],
    [{ keys: '⌘ +' }, '⌘+', '⌘ +', 'cmd++', 'ctrl++', 'ctrl + +', 'cmd plus'],
    [{ keys: '⌘ −' }, '⌘-', 'cmd--', 'ctrl+-', 'cmd minus'],
    [{ keys: '⌥ A' }, '⌥a', 'alt a', 'opt+a', 'option-a'],
    [{ keys: '⌃ ⌘ C', otherKeys: 'Ctrl Alt C' }, 'ctrl+alt+c', 'alt ctrl c', 'ctrl cmd c'],
    [{ keys: '⌘ [ ⌘ ]' }, 'cmd [', 'ctrl ]'],
    [{ keys: '⌘ ↵' }, 'cmd enter', 'cmd+return', 'ctrl enter'],
    [{ keys: '⌫' }, '⌫', 'backspace', 'delete'],
    [{ keys: 'PgDn' }, 'pgdn', 'page down'],
    [{ keys: 'Space' }, 'space'],
    [{ keys: 'F2' }, 'f2'],
    [{ keys: '⌥ ←' }, 'alt left', '⌥←', 'option+left arrow'],
  ];
  for (const [more, ...typed] of said) for (const words of typed) assert.equal(scorePaletteItem(row('Qqq', more), words), KEY, `${more.keys}, “${words}”`);
});

test('and not by a part of its key, nor by more than it; nor by one letter or sign, the key of too many things to say anything', () => {
  const said: readonly (readonly [Partial<Findable>, ...string[]])[] = [
    [{ keys: '⌘ D' }, '⌘', 'cmd', 'd', 'cmd shift d', 'cmd dd', 'shift d', 'alt d', 'command', 'commands'],
    [{ keys: '⇧ ⌘ Z' }, 'cmd z', 'shift z', 'cmd shift'],
    [{ keys: '⌘ S' }, 'controls', 'commands', 'cmds away'],
    [{ keys: '⇧ S' }, 'shifts'],
    [{ keys: 'Q' }, 'q'],
    [{ keys: '?' }, '?'],
    [{ keys: '1 … 5' }, '1', '3'],
    [{}, 'cmd', 'shift', ''],
  ];
  for (const [more, ...typed] of said) for (const words of typed) assert.equal(scorePaletteItem(row('Xxx', more), words), 0, `${more.keys}, “${words}”`);
});

test('what is called so is before what is pressed so, and what is pressed so before what only holds the letters', () => {
  const keys = [row('Whitespace'), row('Play', { keys: 'Space' }), row('Even space'), row('Space')];
  assert.deepEqual(found('space', keys), ['Space', 'Even space', 'Play', 'Whitespace']);
  assert.equal(scorePaletteItem(row('Add a keyframe', { keys: 'K' }), 'k'), WORD, 'a word’s start');
});

test('several words answer in any order, in the label or beside it, as well as the worst of them', () => {
  const align = row('Align left', { words: 'arrange' });
  assert.equal(scorePaletteItem(align, 'left align'), WORD);
  assert.equal(scorePaletteItem(align, 'left arrange'), WORDS);
  assert.equal(scorePaletteItem(align, 'left up'), 0);
  assert.equal(scorePaletteItem(row('Layer of text', { where: 'Text layer' }), 'text layer'), WORD, 'the name has both: it is no worse for having them beside it too');
});

test('case and accents are nothing: Écru by ecru, IBM and Işık by ibm and isik', () => {
  for (const [label, words] of [['Écru', 'ecru'], ['Ecru', 'ÉCRU'], ['IBM Plex', 'ibm'], ['Işık', 'ışık'], ['Işık', 'isik']] as const) assert.equal(scorePaletteItem(row(label), words), STARTS, label);
});

test('within a score what was run lately is first, the newest before the rest, then the shorter label, then the order given', () => {
  assert.deepEqual(found('align'), ['Align left', 'Align right']);
  assert.deepEqual(found('align', all, ['Align right']), ['Align right', 'Align left']);
  assert.deepEqual(found('bring', all, ['Bring to the front', 'Bring forward']), ['Bring to the front', 'Bring forward']);
  assert.deepEqual(found('l', [row('Lock the bar'), row('Lock'), row('Loop')]), ['Lock', 'Loop', 'Lock the bar']);
  assert.deepEqual(found('left', all, ['Lock']), ['Align left'], 'and lately alone finds nothing');
  assert.equal(found('l', all, ['Align left'])[0], 'Lock', 'a better answer is before a later one');
});

test('what is off comes last, however well it answers', () => {
  const items = [row('Paste', { disabled: 'Nothing was copied' }), row('Paste the look'), row('Repaste')];
  assert.deepEqual(found('paste', items), ['Paste the look', 'Repaste', 'Paste']);
  assert.deepEqual(found('', items), ['Paste the look', 'Repaste', 'Paste']);
  assert.deepEqual(found('paste', items, [], 2), ['Paste the look', 'Repaste']);
});

test('nothing typed: every row, as they were given, whatever was run lately; and never more than were asked for', () => {
  assert.deepEqual(found('', all, ['Lock']), LABELS);
  assert.deepEqual(found(' ', all, ['Lock'], 3), LABELS.slice(0, 3));
  assert.deepEqual(found('l', all, [], 2), found('l').slice(0, 2));
});

/** A text with each of its runs in brackets. */
const bracketed = (text: string, runs: readonly (readonly [number, number])[]): string => {
  let out = '';
  let at = 0;
  for (const [from, to] of runs) (out += `${text.slice(at, from)}[${text.slice(from, to)}]`), (at = to);
  return out + text.slice(at);
};

test('the letters typed are marked where they answered, in the label as it is written', () => {
  const marked = (label: string, typed: string): string => bracketed(label, marksIn(label, typed));
  const said: readonly (readonly [string, string, string])[] = [
    ['Align left', 'ali', '[Ali]gn left'],
    ['Align left', 'left', 'Align [left]'],
    ['Align left', 'eft', 'Align l[eft]'],
    ['Bring forward', 'bf', '[B]ring [f]orward'],
    ['Bring to the front', 'front bring', '[Bring] to the [front]'],
    ['A bar, a bark', 'bark', 'A bar, a [bark]'],
    ['Half a loaf', 'loaf half', '[Half] a [loaf]'],
    ['Écru', 'e', '[É]cru'],
    ['E\u0301cru', 'ecr', '[E\u0301cr]u'],
    ['Straße', 'ra', 'St[ra]ße'],
    ['Align left', 'arrange', 'Align left'],
    ['Align left', '', 'Align left'],
    ['Align left', 'left arrange', 'Align [left]'],
    ['Abcde', 'bcd ab', '[Abcd]e'],
    ['한글 이름', '하', '[한]글 이름'],
    ['한글 이름', '글 이', '한[글 이]름'],
    ['ΟΔΟΣ ΕΡΜΟΥ', 'οδος', '[ΟΔΟΣ] ΕΡΜΟΥ'],
    ['Οδός Ερμού', 'ΟΔΟΣ', '[Οδός] Ερμού'],
  ];
  for (const [label, typed, is] of said) assert.equal(marked(label, typed), is, `${label}, “${typed}”`);
});

test('and beside the name, where that is why the row answers: only what the name itself does not have', () => {
  const said: readonly (readonly [string, string, string, string, Partial<Findable>?])[] = [
    ['Logo', 'Shape', 'sha', '[Sha]pe'],
    ['Logo', 'Shape', 'ap', 'Sh[ap]e'],
    ['Logo', 'Shape', 'a', 'Shape'],
    ['Logo', 'Shape', '', 'Shape'],
    ['Shadow', 'Shape', 'sha', 'Shape'],
    ['Logo', 'Text layer', 'text layer', '[Text layer]'],
    ['Logo', 'Text layer', 'layer text', '[Text] [layer]'],
    ['Logo', 'Text layer', 'logo layer', 'Text [layer]'],
    ['Text', 'Text layer', 'text layer', 'Text [layer]'],
    ['Title', 'Écran', 'ec', '[Éc]ran'],
    ['Trim layer', 'The tl', 'tl', 'The tl'],
    ['Double', 'By ctrl+d', 'ctrl+d', 'By ctrl+d', { keys: '⌘ D' }],
    ['Logo', 'Text layer', 'tl', 'Text layer', { words: 'tl' }],
    ['Logo', 'Text layer', 'zz', 'Text layer'],
  ];
  for (const [label, where, typed, is, more] of said) assert.equal(bracketed(where, marksBeside(row(label, { where, ...more }), typed)), is, `${label}, ${where}, “${typed}”`);
  assert.deepEqual(marksBeside(row('Logo', { words: 'mark' }), 'mark'), [], 'it lives nowhere');
});

test('ten thousand rows are read once: each letter after the first asks what was read, and holds no more than it shows', () => {
  const many = Array.from({ length: 10_000 }, (_, i) => row(`${LABELS[i % LABELS.length]} ${i}`, { words: `layer ${i}`, keys: '⌘ D' }));
  const { normalize } = String.prototype;
  let folded = 0;
  String.prototype.normalize = function (this: string, ...form: [string?]) {
    folded += 1;
    return normalize.apply(this, form);
  };
  try {
    assert.equal(rankRows(many, 'l', [], 12).length, 12);
    assert.ok(folded >= 10_000);
    folded = 0;
    assert.deepEqual(rankRows(many, 'lo', [], 3).map(({ label }) => label), ['Lock 9', 'Lock 20', 'Lock 31']);
    assert.equal(folded, 1, 'the words alone');
  } finally {
    String.prototype.normalize = normalize;
  }
});

// ------------------------------------------------------------------------------------------------- the sections

const part = (id: string, labels: readonly string[] | null, more: Partial<Part<Findable>> = {}): Part<Findable> => ({ id, title: id, most: 4, rows: labels?.map((label) => row(label)) ?? null, came: 0, ...more });
type Asked = { typed?: string; within?: string | null; recent?: readonly string[] };
const stood = (parts: readonly Part<Findable>[], { typed = '', within = null, recent = [] }: Asked = {}): string[] =>
  standSections(parts, { typed, within, recent, title: 'Recent' }).map((one) => `${one.title}: ${[...one.rows.map(({ label }) => label), ...Array<string>(one.coming).fill('·'), ...(one.failed ? ['failed'] : [])].join(', ')}`);

test('each section shows its most, and its own alone twelve of it, or more where it says more', () => {
  const pages = part('Pages', Array.from({ length: 30 }, (_, i) => `Page ${i + 10}`));
  const layers = part('Layers', ['Paper', 'Sky'], { most: 20 });
  const [first] = stood([pages, layers], { typed: 'page' });
  assert.equal(first!.split(',').length, 4);
  const shown = (within: string, most: number): number => standSections([{ ...pages, most }, layers], { typed: 'page', within, recent: [], title: '' })[0]?.rows.length ?? 0;
  assert.equal(shown('Pages', 4), 12);
  assert.equal(shown('Pages', 20), 20);
  assert.equal(shown('Layers', 4), 0, 'and no other is there');
});

test('the section with the best row stands first, a row that is off aside; ties stand as they were given', () => {
  const commands = part('Commands', ['Go home', 'Show the heroes']);
  const pages = part('Pages', ['Home', 'About']);
  assert.deepEqual(stood([commands, pages], { typed: 'home' }), ['Pages: Home', 'Commands: Go home']);
  assert.deepEqual(stood([commands, pages], { typed: 'o' }), ['Commands: Go home, Show the heroes', 'Pages: Home, About']);
  const off = { ...pages, rows: [row('Home', { disabled: true })] };
  assert.deepEqual(stood([commands, off], { typed: 'home' }), ['Commands: Go home', 'Pages: Home']);
});

test('a section that comes ranked keeps its order, whatever our own would be; and is held to its most', () => {
  const pages = part('Pages', ['About home', 'Nothing like it', 'Home'], { ranked: true });
  assert.deepEqual(stood([pages], { typed: 'home' }), ['Pages: About home, Nothing like it, Home']);
  assert.deepEqual(stood([{ ...pages, most: 2 }], { typed: 'home' }), ['Pages: About home, Nothing like it']);
});

test('what comes late stands under what was there, in the order it came, however well it answers; what is still coming, last', () => {
  const now = part('Commands', ['Go home']);
  const second = part('Pages', ['Home'], { came: 2 });
  const first = part('Layers', ['A home'], { came: 1 });
  const failed = part('Files', [], { failed: true, came: 3 });
  const coming = part('People', null, { came: Infinity });
  assert.deepEqual(stood([coming, failed, second, first, now], { typed: 'home' }), ['Commands: Go home', 'Layers: A home', 'Pages: Home', 'Files: failed', 'People: ·, ·, ·']);
});

test('while a section is asked anew, what it said before stands, in its place, as far as it answers these words too', () => {
  const commands = part('Commands', ['Go home']);
  const pages = part('Pages', null, { before: { rows: [row('Hotel'), row('A home'), row('Home')], words: 'ho' }, came: 1 });
  const people = part('People', ['Homer'], { came: 2 });
  assert.deepEqual(stood([people, pages, commands], { typed: 'hom' }), ['Commands: Go home', 'Pages: Home, A home, ·', 'People: Homer'], 'and a place is held for the one that does not');
  assert.deepEqual(stood([{ ...pages, ranked: true }], { typed: 'hom' }), ['Pages: A home, Home, ·'], 'in the order it came in');
  assert.deepEqual(stood([{ ...pages, ranked: true, most: 1 }], { typed: 'hom' }), ['Pages: A home']);
  assert.deepEqual(stood([pages, commands], { typed: 'hot' }), ['Pages: Hotel, ·, ·']);
  assert.deepEqual(stood([pages]), ['Pages: ·, ·, ·'], 'with the words gone, it is not what stands there before any');
  assert.deepEqual(stood([{ ...pages, rows: [row('Homes')] }], { typed: 'hom' }), ['Pages: Homes'], 'and once it has answered it is gone');
});

test('a section that had nothing for the words before holds no place for these: it would come and go at each letter', () => {
  const commands = part('Commands', ['Go home']);
  const pages = part('Pages', null, { before: { rows: [], words: 'ho' }, came: 1 });
  const layers = part('Layers', null, { before: { rows: [row('Glow')], words: 'ho' }, came: 2 });
  assert.deepEqual(stood([commands, pages, layers], { typed: 'hom' }), ['Commands: Go home']);
  assert.deepEqual(stood([commands, pages, layers], { typed: 'x' }), ['Pages: ·'], 'but the list is not left empty while one is still coming');
  assert.deepEqual(stood([pages, layers], { typed: 'hom', within: 'Layers' }), ['Layers: ·']);
  const first = part('Files', null, { came: Infinity });
  assert.deepEqual(stood([commands, pages, first], { typed: 'x' }), ['Files: ·, ·, ·']);
  assert.deepEqual(stood([{ ...pages, failed: true }], { typed: 'x' }), ['Pages: failed']);
  assert.deepEqual(stood([part('Commands', ['Lock'], { commands: true }), pages], { recent: ['Lock'] }), ['Recent: Lock'], 'what was run lately is something');
});

test('nothing typed: what was run lately, the newest first, in place of the commands; then each source, without what stands above', () => {
  const commands = part('Commands', ['Duplicate', 'Group', 'Lock'], { commands: true });
  const pages = part('Pages', ['Home', 'About', 'Contact']);
  assert.deepEqual(stood([commands, pages], { recent: ['About', 'gone', 'Lock'] }), ['Recent: About, Lock', 'Pages: Home, Contact']);
  assert.deepEqual(stood([commands, pages]), ['Commands: Duplicate, Group, Lock', 'Pages: Home, About, Contact'], 'with nothing lately, the first commands');
  assert.deepEqual(stood([commands, pages], { recent: ['gone'] }), ['Commands: Duplicate, Group, Lock', 'Pages: Home, About, Contact']);
  assert.deepEqual(stood([commands, pages], { recent: ['Lock'], typed: 'lock' }), ['Commands: Lock'], 'words are asked of every row');
  assert.deepEqual(stood([commands, pages], { recent: ['Lock'], within: 'Commands' }), ['Commands: Duplicate, Group, Lock'], 'and one section alone has no other over it');
});

test('what stands there is left out below by what it is, and not by its id: a page that is called as a command is stands in its section', () => {
  const [command, page] = [row('home', { id: 'home' }), row('Home', { id: 'home' })];
  const parts = [{ id: 'c', title: 'Commands', rows: [command], most: 6, came: 0, commands: true }, { id: 'p', title: 'Pages', rows: [page], most: 4, came: 0 }];
  const sections = standSections(parts, { typed: '', within: null, recent: ['home'], title: 'Recent' });
  assert.deepEqual(sections.map(({ title, rows }) => [title, ...rows.map(({ label }) => label)]), [['Recent', 'home'], ['Pages', 'Home']]);
});

test('asked the same words again the sections stand as they stood, whatever has come on or gone off; one that was not there stands under them', () => {
  const off = (id: string): Part<Findable> => ({ ...part(id, []), rows: [row(`Row ${id}`, { disabled: true })] });
  const on = (id: string, more?: Partial<Part<Findable>>): Part<Findable> => part(id, [`Row ${id}`], more);
  const order = (parts: readonly Part<Findable>[], were: readonly string[], typed = ''): string => standSections(parts, { typed, within: null, recent: [], title: '', were: were.map((id) => ({ id, rows: [] })) }).map(({ id }) => id).join('');
  for (const typed of ['', 'row']) {
    assert.equal(order([off('A'), on('B'), on('C')], [], typed), 'BCA');
    assert.equal(order([on('A'), off('B'), on('C')], ['B', 'C', 'A'], typed), 'BCA');
    assert.equal(order([on('N'), on('A'), on('B'), on('C')], ['B', 'C', 'A'], typed), 'BCAN');
    assert.equal(order([on('N'), on('A', { came: 2 }), on('B', { came: 1 }), part('W', null, { came: Infinity })], ['B', 'A'], typed), 'BANW');
  }
});

test('and so do its rows: one that has gone off stays where it was, also of more than are shown; what was run lately too', () => {
  const labels = ['Row a', 'Row b', 'Row c', 'Row d', 'Row e', 'Row f'];
  const list = (off: readonly string[]): Part<Findable> => ({ ...part('A', []), commands: true, rows: labels.map((label) => row(label, { disabled: off.includes(label) })) });
  const shown = (off: readonly string[], typed: string, recent: readonly string[], were?: readonly Standing<Findable>[]): readonly Standing<Findable>[] => standSections([list(off)], { typed, within: null, recent, title: '', ...(were ? { were } : {}) });
  const names = (of: readonly Standing<Findable>[]): string => of[0]!.rows.map(({ label }) => label.at(-1)).join('');
  for (const [typed, recent] of [['', []], ['row', []], ['', ['Row b', 'Row a', 'Row c']]] as const) {
    const first = shown(['Row a'], typed, recent);
    assert.equal(names(first), recent.length ? 'bca' : 'bcde');
    assert.equal(names(shown(['Row b'], typed, recent, first)), names(first), 'a on, b off');
    assert.equal(names(shown(['Row b'], typed, recent)), recent.length ? 'acb' : 'acde', 'asked anew');
  }
});

test('what was run lately is held to six, off ones last; and is not moved by a source that comes late', () => {
  const commands = part('Commands', ['One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven'], { commands: true });
  const off = { ...commands, rows: commands.rows!.map((one) => (one.label === 'One' ? { ...one, disabled: true } : one)) };
  const recent = ['One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven'];
  assert.deepEqual(stood([off], { recent }), ['Recent: Two, Three, Four, Five, Six, Seven']);
  assert.deepEqual(stood([off], { recent: ['One', 'Two'] }), ['Recent: Two, One']);
  const late = part('Pages', ['Home'], { came: 1 });
  assert.deepEqual(stood([commands, late], { recent: ['Home', 'Two'] }), ['Recent: Two', 'Pages: Home']);
});

test('once a row is taken by hand what stood down to it stays: what a source says later fills the places it held there, and stands whole under that row alone', () => {
  const stand = (id: string, labels: readonly string[], more: Partial<Standing<Findable>> = {}): Standing<Findable> => ({ id, title: id, rows: labels.map((label) => row(label)), coming: 0, failed: false, late: true, ...more });
  const told = (all: readonly Standing<Findable>[]): string[] => all.map((one) => `${one.id}: ${[...(one.slots ?? one.rows).map((each) => (one.rows.includes(each) ? each.label : '_')), ...Array<string>(one.coming).fill(one.over ? '_' : '·'), ...(one.failed ? ['failed'] : [])].join(' ')}`);
  const were = [stand('a', ['One', 'Two'], { late: false }), stand('b', ['Red', 'Green'], { coming: 2 }), stand('c', ['Oak', 'Elm', 'Ash'], { coming: 1 })];
  const kept = standTo(were, 'c', were[2]!.rows[1]);
  assert.deepEqual(told(kept), ['a: One Two', 'b: Red Green · ·', 'c: Oak Elm'], 'of its own section what is over it, and itself');
  assert.ok(standTo(were, undefined, undefined) === were, 'the line that is always last is under them all');
  const after = (...now: readonly Standing<Findable>[]): string[] => told(standOn(kept, now, (id) => id !== 'gone'));
  assert.deepEqual(after(...were), told(were), 'nothing has come');
  assert.deepEqual(after(were[0]!, stand('b', ['Blue', 'Green', 'Grey', 'Black']), stand('c', ['Fir', 'Elm'])), ['a: One Two', 'b: Red Green Blue Grey', 'c: Oak Elm Fir']);
  assert.deepEqual(after(were[0]!, stand('b', ['Green', 'Blue'])), ['a: One Two', 'b: Red Green Blue _', 'c: Oak Elm'], 'one that has nothing for these words');
  assert.deepEqual(after(were[0]!, stand('d', ['Tin']), were[1]!, were[2]!), [...told(were), 'd: Tin'], 'one that was not there');
  assert.deepEqual(after(stand('a', ['Two', 'Three'], { late: false }), were[1]!, were[2]!)[0], 'a: _ Two', 'of one that answers at once: what has gone leaves its place, and what comes waits, for the hand is under it');
  assert.deepEqual(after(were[0]!, stand('b', [], { failed: true }), were[2]!)[1], 'b: Red Green _ _', 'one that fails is heard of at the next letter');
  assert.deepEqual(told(standOn([stand('gone', ['Red']), stand('b', [], { failed: true })], [stand('b', ['Blue'])], (id) => id !== 'gone')), ['b: failed'], 'one taken away; and one that had failed, until it is asked again');
  const again = row('Red', { disabled: true });
  assert.ok(standOn(kept, [stand('b', [], { rows: [again] })], () => true)[1]!.rows[0] === again, 'a row that is there still is as it is now');
  assert.deepEqual(told(standOn(were, [...were, stand('d', ['Tin'])], () => true)), told(were), 'over the line that is always last nothing comes that was not there');
  assert.ok(standOn([], were, () => true) === were);
});

test('a section with nothing in it is not there', () => {
  assert.deepEqual(stood([part('Commands', ['Lock']), part('Pages', ['Home'])], { typed: 'zz' }), []);
  assert.deepEqual(stood([part('Pages', [])]), []);
});

test('a section in which nothing can be done stands after those in which something can, in the order it came among its like; what comes late is under it still', () => {
  const off = (one: Part<Findable>): Part<Findable> => ({ ...one, rows: one.rows!.map((r) => ({ ...r, disabled: 'Choose a layer first' })) });
  const [edit, arrange, view, file] = [part('Edit', ['Duplicate', 'Delete']), part('Arrange', ['Bring forward']), part('View', ['Grid']), part('File', ['Export'])];
  assert.deepEqual(stood([off(edit), off(arrange), view, file]), ['View: Grid', 'File: Export', 'Edit: Duplicate, Delete', 'Arrange: Bring forward']);
  const some = { ...edit, rows: edit.rows!.map((r, i) => (i ? r : { ...r, disabled: true })) };
  assert.deepEqual(stood([some, view]), ['Edit: Delete, Duplicate', 'View: Grid'], 'one row that can be run is enough');
  assert.deepEqual(stood([off(edit), off(arrange)]), ['Edit: Duplicate, Delete', 'Arrange: Bring forward']);
  assert.deepEqual(stood([off(view), part('Pages', ['Grids'])], { typed: 'grid' }), ['Pages: Grids', 'View: Grid'], 'with words too');
  assert.deepEqual(stood([off(edit), part('Pages', ['Home'], { came: 1 })]), ['Edit: Duplicate, Delete', 'Pages: Home'], 'nothing that stands is moved by what comes late');
});
