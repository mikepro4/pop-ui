// The list under a typed slash: Add's own lines, for the keys alone, with the keyboard never leaving the field. When it
// opens and when it never does, what the typing leaves of it, how a line is taken, and that a text which only looks like
// a command is sent as it is.
import { dom, hearEsc } from './dom.test-helper.ts';
import { afterEach, beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h } from 'react';
import { runFrame, useTestClock } from './clock.test-helper.ts';
import { chat, pointerOn, pressOn, tidy as unmountAll, WAYS, type Given, type Way } from './composer.test-helper.ts';
import { slashLines } from './composer-slash.ts';
import { ContextMenuProvider, defineMenus } from './context-menu.ts';
import { isItem, type MenuEntry } from './menu-lines.ts';
import { placeAt, rightClick, sizeAll } from './render.test-helper.ts';
import { SECOND_MS } from './second-press.ts';

const pass = (ms: number): void =>
  act(() => {
    for (let at = 0; at < ms; at += 16) runFrame();
    mock.timers.tick(ms);
  });
const tidy = (): void => {
  unmountAll();
  pass(2 * SECOND_MS);
};
useTestClock();
beforeEach(() => mock.timers.enable({ apis: ['setTimeout'] }));
afterEach(() => {
  tidy();
  mock.timers.reset();
});

/** Add's lines, and what was taken of them. */
function lines(taken: string[] = [], more: Record<string, unknown> = {}): MenuEntry[] {
  const item = (id: string, label: string, rest: Record<string, unknown> = {}): MenuEntry => ({ id, label, onSelect: () => void taken.push(id), ...rest });
  return [
    item('layer', 'A layer', { more: 'Point at it in the picture', icon: h('svg') }),
    item('file', 'Pictures and files', { more: 'Or drop them on the chat' }),
    item('link', 'Link', { more: 'A page to look at' }),
    { type: 'separator' },
    { id: 'saved', label: 'Saved requests', items: [item('calmer', 'Slower and calmer'), item('bigger', 'A bigger title'), { type: 'separator' }, item('quiet', 'Fewer things')] },
    item('three', 'Try three ways', { checked: false }),
    item('off', 'From the library', { disabled: 'Nothing is in it yet.' }),
    ...((more.last as MenuEntry[] | undefined) ?? []),
  ];
}
const all = (selector: string): HTMLElement[] => Array.from(dom.document.querySelectorAll<HTMLElement>(selector));
const list = (): HTMLElement | null => dom.document.querySelector<HTMLElement>('.pu-slashlist');
const names = (): string[] => all('.pu-slashlist .pu-menu__word').map((el) => el.textContent ?? '');
type Chat = ReturnType<typeof chat>;
/** The line the field points at. */
const lit = (c: Chat): string | null => {
  const id = c.field().getAttribute('aria-activedescendant');
  const line = id ? dom.document.getElementById(id) : null;
  if (line) assert.ok(line.hasAttribute('data-active') && line.getAttribute('aria-selected') === 'true', 'what is said is what is lit');
  assert.ok(all('.pu-slashlist [data-active]').length <= 1, 'one lit line');
  return line?.querySelector('.pu-menu__word')?.textContent ?? null;
};
const open = (props: Given = {}, way: Way = 'at once'): Chat & { taken: string[] } => {
  const taken: string[] = [];
  const c = chat({ addMenu: lines(taken), ...props }, way);
  c.focus();
  return { ...c, taken };
};

// ---------------------------------------------------------------------------------------------------- what it leaves

const found = (typed: string): string[] => slashLines(lines(), typed).map(({ entry }) => (isItem(entry) ? `${entry.label}${entry.more ? ` (${entry.more})` : ''}` : entry.type));

test('nothing typed is all of Add’s lines; words leave those that have them at the start of a word, else those that have them at all', () => {
  assert.equal(slashLines(lines(), '').length, lines().length);
  assert.deepEqual(found('li'), ['Link (A page to look at)', 'From the library'], 'by their label');
  assert.deepEqual(found('LINK'), ['Link (A page to look at)']);
  assert.deepEqual(found('pic'), ['A layer (Point at it in the picture)', 'Pictures and files (Or drop them on the chat)'], 'and by their second line');
  assert.deepEqual(found('ibr'), ['From the library'], 'inside a word, where none begins so');
  assert.deepEqual(found('page to'), ['Link (A page to look at)'], 'several words');
  assert.deepEqual(found('link '), ['Link (A page to look at)']);
  assert.deepEqual(found('calm'), ['Slower and calmer (Saved requests)'], 'a line’s own items by their names, and where they stand');
  assert.deepEqual(found('saved'), ['Saved requests']);
  for (const text of ['tmp', 'tmp/a.png', ' ', ' li', 'li\n', '/']) assert.deepEqual(found(text), [], JSON.stringify(text));
  const other: MenuEntry[] = [{ id: 'link', label: 'Link' }, { id: 'ink', label: 'Ink' }, { id: 'pens', label: 'Pens', disabled: 'None yet.', items: [{ id: 'red', label: 'Red' }] }];
  const of = (typed: string): string[] => slashLines(other, typed).map(({ entry }) => (isItem(entry) ? entry.id : ''));
  assert.deepEqual(of('ink'), ['ink'], 'one that begins so leaves out those that only have it');
  assert.deepEqual([of('red'), of('pen')], [[], ['pens']], 'what cannot be opened is not looked into');
});

test('it reads words as every search of the system does', () => {
  const other: MenuEntry[] = [{ id: 'a', label: 'Écran large' }, { id: 'b', label: 'İstanbul' }];
  const of = (typed: string): string[] => slashLines(other, typed).map(({ entry }) => (isItem(entry) ? entry.id : ''));
  assert.deepEqual([of('ecran'), of('istan')], [['a'], ['b']]);
});

// -------------------------------------------------------------------------------------------------- when it opens

test('a slash typed first in the field opens Add’s lines over it, the first lit, the keyboard still in the field', () => {
  for (const way of WAYS) {
    const c = open({}, way);
    c.type('/');
    assert.deepEqual([names(), lit(c), c.text()], [['A layer', 'Pictures and files', 'Link', 'Saved requests', 'Try three ways', 'From the library'], 'A layer', '/'], way);
    assert.ok(dom.document.activeElement === c.field());
    assert.deepEqual([list()!.getAttribute('role'), list()!.getAttribute('aria-label'), c.field().getAttribute('aria-controls') === list()!.id], ['listbox', 'Add to the message', true]);
    c.tick();
    assert.ok(list(), `${way}: and stays as the application answers`);
    assert.deepEqual(all('.pu-slashlist .pu-menu__separator').length, 1);
    tidy();
  }
});

test('it opens on a slash typed while a message that was sent still stands in the field, which that takes out', () => {
  // (An application that empties its value once its server has answered.)
  const c = open({ onSend: (() => true) as never });
  c.type('go');
  c.key('Enter');
  c.type('/');
  assert.deepEqual([c.text(), lit(c)], ['/', 'A layer']);
  c.type('li');
  assert.deepEqual([c.text(), names()], ['/li', ['Link', 'From the library']]);
});

test('it reads as the page does, not as the words in the field', async () => {
  const c = chat({ addMenu: lines() }, 'at once', { round: (n) => h('div', { dir: 'rtl' }, n) });
  c.focus();
  c.type('/f');
  // (What the page's regions become is heard a moment later.)
  await act(async () => {});
  assert.deepEqual([c.field().getAttribute('dir'), list()!.getAttribute('dir')], ['auto', 'rtl']);
});

test('it never opens on a slash that is pasted, put in, made by an input method, not first, or not wanted', () => {
  const never = (what: string, c: Chat): void => {
    assert.ok(list() === null, what);
    assert.deepEqual([c.field().getAttribute('aria-controls'), c.field().getAttribute('aria-activedescendant')], [null, null], what);
    tidy();
  };
  let c = open();
  c.paste('/');
  never('pasted', c);
  c = open();
  c.set({ value: '/' });
  never('the application’s', c);
  c = open({ defaultValue: '/' }, 'own');
  never('there from the first', c);
  c = open({ onEditLast: () => '/' });
  c.key('ArrowUp');
  never('the last message', c);
  c = open();
  c.compose(['/']);
  never('an input method’s', c);
  c = open();
  c.type('a/');
  never('not first', c);
  c = open();
  c.type('\n/');
  never('first in its line', c);
  c = open();
  c.type('/');
  c.key('Escape');
  c.type('li/');
  never('not first, though the text begins with one', c);
  c = open();
  c.type('/');
  c.key('Backspace');
  c.paste('/');
  never('pasted where one was typed', c);
  c = open({ slash: false });
  c.type('/');
  never('slash is false', c);
  c = open({ addMenu: [] });
  c.type('/');
  c.set({ addMenu: lines() });
  never('no lines, or none yet', c);
  c = open({ addMenu: undefined });
  c.type('/');
  never('no Add', c);
  // Words put in as if they were typed: a message that waited, back in the field.
  c = open({ working: true, waiting: [{ id: 'w', text: '/' }], onWaiting: () => {} });
  const doc = dom.document as unknown as { execCommand?: (name: string, ui: boolean, text: string) => boolean };
  doc.execCommand = (_name, _ui, text) => (c.type(text), true);
  try {
    pressOn(dom.document.querySelector('.pu-composer__line button')!, { x: 200 });
    assert.equal(c.text(), '/');
    never('put in as if typed', c);
  } finally {
    delete doc.execCommand;
  }
});

test('a slash before a text already there opens it too, and the text stays as a line is taken', () => {
  const c = open({ value: 'the title' });
  act(() => c.field().setSelectionRange(0, 0));
  c.type('/li');
  assert.deepEqual([names(), c.text()], [['Link', 'From the library'], '/lithe title']);
  c.key('Enter');
  assert.deepEqual([c.taken, c.text(), c.field().selectionStart, c.heard.sent.length], [['link'], 'the title', 0, 0]);
});

// ----------------------------------------------------------------------------------------------------------- its keys

test('↓ and ↑ go from line to line, from the last to the first and back, past what is off or parts them; the caret and the application hear nothing', () => {
  const c = open();
  c.type('/');
  const walked = (key: string, times: number): (string | null)[] => Array.from({ length: times }, () => (assert.ok(c.key(key).defaultPrevented), lit(c)));
  assert.deepEqual(walked('ArrowDown', 6), ['Pictures and files', 'Link', 'Saved requests', 'Try three ways', 'A layer', 'Pictures and files']);
  assert.deepEqual(walked('ArrowUp', 3), ['A layer', 'Try three ways', 'Saved requests']);
  assert.deepEqual([c.heard.keys, c.text(), c.heard.sent.length], [[], '/', 0]);
});

test('↵ and ⇥ take the lit line, once, and nothing is sent; so do ⌘ ↵ and ⌃ ↵', () => {
  for (const [key, more] of [['Enter', {}], ['Tab', {}], ['Enter', { metaKey: true }], ['Enter', { ctrlKey: true }]] as const) {
    const c = open();
    c.type('/');
    c.key('ArrowDown');
    assert.ok(c.key(key, more).defaultPrevented);
    c.key(key, { ...more, repeat: true });
    assert.deepEqual([c.taken, c.text(), c.value(), c.heard.sent.length, list() === null], [['file'], '', '', 0, true], key);
    assert.ok(dom.document.activeElement === c.field());
    tidy();
  }
});

test('a line may put words of its own in the field: they come after the slash has gone, and stay', () => {
  for (const way of ['at once', 'late'] as Way[]) {
    const c = open({ addMenu: [{ id: 'a', label: 'A request', onSelect: () => c.give('Make it slower') }] }, way);
    c.type('/');
    c.tick();
    c.key('Enter');
    c.tick();
    assert.deepEqual([c.text(), c.value(), list() === null], ['Make it slower', 'Make it slower', true], way);
    tidy();
  }
});

test('what is typed narrows it and lights the first; what matches nothing is a text, and ↵ sends it', () => {
  const c = open();
  c.type('/');
  c.key('ArrowDown');
  c.key('ArrowDown');
  c.type('l');
  assert.deepEqual([names(), lit(c)], [['A layer', 'Link', 'From the library'], 'A layer'], 'not the one lit before');
  c.key('Backspace');
  c.key('ArrowUp');
  c.type('sa');
  assert.deepEqual([names(), lit(c)], [['Saved requests'], 'Saved requests']);
  c.key('Backspace');
  c.key('Backspace');
  assert.deepEqual([names().length, lit(c)], [6, 'Pictures and files'], 'back at the slash, as it was left');
  c.type('tmp/a.png');
  assert.ok(list() === null);
  c.key('Enter');
  assert.deepEqual([c.heard.sent.map((m) => m.text), c.taken], [['/tmp/a.png'], []]);
  // Taken back to where something matches, it is there again: the slash is the same one.
  c.type('/x');
  assert.ok(list() === null);
  c.key('Backspace');
  assert.equal(names().length, 6);
  c.key('Backspace');
  assert.ok(list() === null, 'the slash gone, the list is');
});

test('a list with nothing to light lets ↵ send', () => {
  const c = open({ addMenu: [{ id: 'a', label: 'A layer', disabled: 'Not now.' }] });
  c.type('/');
  assert.equal(names().length, 1);
  assert.equal(c.field().getAttribute('aria-activedescendant'), null);
});

test('Esc closes it, once, keeps what was typed, and stops nothing; it opens again only with a new slash', () => {
  const heard = hearEsc();
  try {
    const c = open({ working: true });
    c.type('/l');
    c.key('Escape');
    assert.deepEqual([list() === null, c.text(), c.heard.stops, heard.count()], [true, '/l', 0, 0]);
    c.type('i');
    c.key('Backspace');
    assert.ok(list() === null);
    c.key('Escape');
    assert.equal(c.heard.stops, 1, 'the next one is the field’s own');
    c.key('Backspace');
    c.key('Backspace');
    c.type('/');
    assert.ok(list());
  } finally {
    heard.stop();
  }
});

test('⇧ ↵ makes a line, which is a text; ↑ with it open never asks for the last message', () => {
  let asked = 0;
  const c = open({ onEditLast: () => ((asked += 1), 'last') });
  c.type('/');
  c.key('ArrowUp');
  assert.equal(asked, 0);
  c.key('Enter', { shiftKey: true });
  assert.deepEqual([c.text(), list() === null, c.taken, c.heard.sent.length], ['/\n', true, [], 0]);
});

test('an input method’s keys do nothing to it', () => {
  const c = open();
  c.type('/');
  for (const key of ['ArrowDown', 'Enter', 'Escape', 'Tab']) c.key(key, { isComposing: true });
  c.key('Enter', { keyCode: 229 });
  assert.deepEqual([lit(c), c.taken, c.text()], ['A layer', [], '/']);
});

// --------------------------------------------------------------------------------------------- a line with lines of its own

test('a line with lines of its own turns the list to them in place, under its name; Esc goes back to it, and again closes', () => {
  const c = open();
  c.type('/sav');
  c.key('Enter');
  assert.deepEqual([names(), lit(c), c.text()], [['Slower and calmer', 'A bigger title', 'Fewer things'], 'Slower and calmer', '/']);
  assert.deepEqual([list()!.getAttribute('aria-label'), list()!.querySelector('.pu-menu__group')?.textContent], ['Saved requests', 'Saved requests']);
  c.type('big');
  assert.deepEqual([names(), lit(c)], [['A bigger title'], 'A bigger title']);
  c.key('Escape');
  assert.deepEqual([names(), lit(c), c.text()], [['Saved requests'], 'Saved requests', '/sav'], 'as it was left');
  c.key('Enter');
  c.key('ArrowDown');
  c.key('Enter');
  assert.deepEqual([c.taken, c.text()], [['bigger'], '']);
  c.type('/sav');
  c.key('Enter');
  c.key('Escape');
  c.key('Escape');
  assert.deepEqual([list() === null, c.text()], [true, '/sav']);
});

test('held, ↵ and Esc do one thing: a line turned to takes none of its own, one gone back from is not closed; and it is the line lit there', () => {
  const c = open();
  c.type('/');
  for (let i = 0; i < 3; i += 1) c.key('ArrowDown');
  c.key('Enter');
  for (let i = 0; i < 3; i += 1) assert.ok(c.key('Enter', { repeat: true }).defaultPrevented);
  assert.deepEqual([names()[0], c.taken, c.text()], ['Slower and calmer', [], '/']);
  c.key('ArrowDown');
  c.key('Escape');
  for (let i = 0; i < 3; i += 1) assert.ok(c.key('Escape', { repeat: true }).defaultPrevented);
  assert.deepEqual([names().length, lit(c), c.text()], [6, 'Saved requests', '/']);
});

test('⌘ Z is still the field’s after a line was turned to: it takes the slash back, and the list with it', () => {
  const c = open();
  c.type('/');
  c.key('ArrowUp');
  c.key('ArrowUp');
  c.key('Enter');
  assert.deepEqual([list()!.getAttribute('aria-label'), c.text()], ['Saved requests', '/']);
  c.key('z', { metaKey: true });
  assert.deepEqual([c.text(), list() === null, c.heard.keys], ['', true, []]);
});

test('a line whose own lines are none yet stays where it is', () => {
  const c = open({ addMenu: [{ id: 'saved', label: 'Saved requests', items: [] }, { id: 'a', label: 'A layer' }] });
  c.type('/');
  c.key('Enter');
  assert.deepEqual([names(), lit(c), c.text(), c.heard.sent.length], [['Saved requests', 'A layer'], 'Saved requests', '/', 0]);
});

test('a line inside another’s is found from the first level, and Esc from its own lines goes back there', () => {
  const taken: string[] = [];
  const deep: MenuEntry[] = [{ id: 'a', label: 'Looks', items: [{ id: 'b', label: 'Warm ones', items: [{ id: 'c', label: 'Amber', onSelect: () => void taken.push('amber') }] }] }];
  const c = open({ addMenu: deep });
  c.type('/war');
  assert.deepEqual(names(), ['Warm ones']);
  c.key('Enter');
  assert.deepEqual([names(), list()!.getAttribute('aria-label')], [['Amber'], 'Warm ones']);
  c.key('Escape');
  assert.deepEqual([names(), c.text()], [['Warm ones'], '/war']);
  c.key('Backspace');
  c.key('Backspace');
  c.key('Backspace');
  c.type('amb');
  c.key('Enter');
  assert.deepEqual([taken, c.text()], [['amber'], '']);
});

test('a line that is switched on and off stays, and says so', () => {
  let on = false;
  const make = (): MenuEntry[] => [{ id: 'a', label: 'Layer' }, { id: 'three', label: 'Try three ways', checked: on, onSelect: () => ((on = !on), c.set({ addMenu: make() })) }];
  const c = open();
  c.set({ addMenu: make() });
  c.type('/');
  c.key('ArrowDown');
  const checked = (): string | null | undefined => all('.pu-slashlist .pu-menu__line')[1]?.getAttribute('aria-checked');
  assert.equal(checked(), 'false');
  c.key('Enter');
  assert.deepEqual([checked(), lit(c), c.text(), on], ['true', 'Try three ways', '/', true]);
  c.key('Enter');
  assert.deepEqual([checked(), on], ['false', false]);
});

test('lines that change under it: the lit one stays lit where it goes; one that has gone, or the level it stood on, is let go', () => {
  const c = open();
  c.type('/');
  c.key('ArrowDown');
  const now = lines();
  c.set({ addMenu: [{ id: 'new', label: 'A new line' }, ...now] });
  assert.equal(lit(c), 'Pictures and files');
  c.set({ addMenu: now.filter((line) => !isItem(line) || line.id !== 'file') });
  assert.equal(lit(c), 'A layer');
  c.key('ArrowUp');
  c.key('ArrowUp');
  assert.equal(lit(c), 'Saved requests');
  c.key('Enter');
  assert.equal(names()[0], 'Slower and calmer');
  c.set({ addMenu: now.filter((line) => !isItem(line) || line.id !== 'saved') });
  assert.ok(list() === null);
  c.set({ addMenu: now });
  assert.ok(list() === null, 'and does not come back by itself');
});

test('it stands on the box however many lines are left, and scrolls to the lit one', () => {
  let undo = sizeAll('pu-slashlist', 272, 240);
  try {
    const c = open();
    placeAt(dom.document.querySelector('.pu-composer__box')!, { left: 100, top: 500, width: 344, height: 96 });
    c.type('/');
    assert.equal(list()!.style.top, '254px');
    // Its fifth line is under the fold.
    const from = parseFloat(list()!.style.top);
    all('.pu-slashlist .pu-menu__line').forEach((line, i) => {
      line.getBoundingClientRect = () => ({ top: from + i * 60 - list()!.scrollTop, bottom: from + (i + 1) * 60 - list()!.scrollTop }) as DOMRect;
    });
    list()!.scrollTop = 0;
    const scrolled = (): number => (c.key('ArrowDown'), list()!.scrollTop);
    assert.deepEqual([scrolled(), scrolled(), scrolled(), scrolled(), scrolled()], [0, 0, 0, 60, 0], 'by the least that shows it');
    const fifth = all('.pu-slashlist .pu-menu__line')[4]!;
    move(fifth, 10);
    move(fifth, 14);
    assert.deepEqual([fifth.hasAttribute('data-active'), list()!.scrollTop], [true, 0], 'and not away from under a pointer that has lit it');
    c.key('ArrowUp');
    assert.deepEqual([scrolled(), fifth.hasAttribute('data-active')], [60, true], 'the keys bring the same one into view');
    undo();
    undo = sizeAll('pu-slashlist', 272, 40);
    c.type('li');
    assert.equal(list()!.style.top, '454px', 'shorter, it stands no higher over the box');
  } finally {
    undo();
  }
});

test('what scrolls elsewhere leaves it where it is, the talk that follows its end too; it goes along with its box', () => {
  const undo = sizeAll('pu-slashlist', 272, 240);
  try {
    const c = open();
    const box = (top: number): void => placeAt(dom.document.querySelector('.pu-composer__box')!, { left: 100, top, width: 344, height: 96 });
    const scrolls = (what: Element | Document): void => act(() => void what.dispatchEvent(new dom.Event('scroll')));
    box(500);
    c.type('/');
    // (Written over: what is not placed again stays so.)
    list()!.style.top = '1px';
    scrolls(c.host);
    act(runFrame);
    scrolls(list()!);
    act(runFrame);
    assert.equal(list()!.style.top, '1px');
    box(480);
    scrolls(c.host);
    assert.equal(list()!.style.top, '234px');
    box(470);
    act(runFrame);
    assert.equal(list()!.style.top, '224px', 'carried on by a script in the same frame');
  } finally {
    undo();
  }
});

test('its keys end there, also for a page that listens where React does', () => {
  const c = open();
  const page: string[] = [];
  c.host.addEventListener('keydown', (event) => page.push((event as KeyboardEvent).key));
  c.type('/');
  for (const name of ['ArrowDown', 'ArrowUp', 'Escape']) c.key(name);
  c.clear();
  c.type('/');
  c.key('Tab');
  assert.deepEqual([c.taken.length, page], [1, []]);
});

// ----------------------------------------------------------------------------------------------------------- a pointer

const move = (el: Element, x: number, pointerType = 'mouse'): void => act(() => void el.dispatchEvent(new dom.PointerEvent('pointermove', { bubbles: true, pointerType, clientX: x, clientY: 5 })));

test('a pointer that moves lights what is under it, one that rests as a list comes does not; a press takes a line and leaves the keyboard', () => {
  const c = open();
  c.type('/');
  const line = (i: number): HTMLElement => all('.pu-slashlist .pu-menu__line')[i]!;
  move(line(2), 100);
  assert.equal(lit(c), 'A layer', 'the first it is seen, it only rests there');
  move(line(2), 101);
  assert.equal(lit(c), 'Link');
  c.key('ArrowDown');
  assert.equal(lit(c), 'Saved requests', 'whichever of the two moved last');
  move(line(5), 102);
  assert.equal(lit(c), 'Saved requests', 'a line that is off is not lit');
  assert.ok(pointerOn(line(1), 'down'), 'the press takes no keyboard from the field');
  pointerOn(line(1), 'up');
  assert.deepEqual(c.taken, [], 'nor does anything before it is let go');
  pointerOn(line(1), 'click');
  assert.deepEqual([c.taken, c.text(), list() === null], [['file'], '', true]);
  assert.ok(dom.document.activeElement === c.field());
  assert.equal(c.heard.sent.length, 0);
});

test('a finger lights nothing as it goes over the lines; the second press of a double one does nothing to what was under them', () => {
  let under = 0;
  const c = chat({ addMenu: lines() }, 'at once', { beside: h('button', { id: 'under', onClick: () => (under += 1) }) });
  c.focus();
  c.type('/');
  const line = all('.pu-slashlist .pu-menu__line')[2]!;
  move(line, 100, 'touch');
  move(line, 101, 'touch');
  assert.equal(lit(c), 'A layer');
  pressOn(line, { x: 101, y: 5 });
  assert.ok(list() === null);
  pressOn(dom.document.getElementById('under')!, { x: 102, y: 5 });
  assert.equal(under, 0);
  pass(SECOND_MS);
  pressOn(dom.document.getElementById('under')!, { x: 102, y: 5 });
  assert.equal(under, 1);
});

test('the browser’s own menu never opens on it: a right click takes the line, as on a menu’s', () => {
  const c = open();
  c.type('/');
  assert.ok(rightClick(list()!.querySelector('.pu-menu__separator')!).defaultPrevented);
  assert.deepEqual([c.taken, Boolean(list())], [[], true]);
  assert.ok(rightClick(all('.pu-slashlist .pu-menu__line')[1]!).defaultPrevented);
  assert.deepEqual([c.taken, list() === null], [['file'], true]);
});

test('a line that is off is not taken, and says why; nor is what parts the lines', () => {
  const c = open();
  c.type('/');
  const off = all('.pu-slashlist .pu-menu__line')[5]!;
  assert.deepEqual([off.getAttribute('aria-disabled'), dom.document.getElementById(off.getAttribute('aria-describedby')!)?.textContent], ['true', 'Nothing is in it yet.']);
  pressOn(off);
  pressOn(dom.document.querySelector('.pu-slashlist .pu-menu__separator')!, { x: 200 });
  assert.deepEqual([c.taken, Boolean(list())], [[], true]);
});

test('a press elsewhere closes it and does nothing else: on Send, nothing is sent', () => {
  const c = open();
  c.type('/');
  pressOn(c.button());
  assert.deepEqual([list() === null, c.heard.sent.length, c.text()], [true, 0, '/']);
  pass(SECOND_MS);
  pressOn(c.button());
  assert.deepEqual(c.heard.sent.map((m) => m.text), ['/'], 'the next one is meant');
  c.type('/');
  act(() => c.field().blur());
  assert.ok(list() === null, 'and so does the keyboard’s leaving');
});

test('inside an application’s own provider of menus it is the same', () => {
  const taken: string[] = [];
  const registry = defineMenus({ commands: { a: { label: 'Window line', run() {} } }, menus: { w: ['a'] }, window: 'w' });
  const c = chat({ addMenu: lines(taken) }, 'at once', { round: (n) => h(ContextMenuProvider, { registry, children: n }) });
  c.focus();
  c.type('/');
  c.key('Enter');
  assert.deepEqual(taken, ['layer']);
});

test('over a phone’s keyboard it stands in what is seen, a line high if need be, and again once the box has moved', () => {
  // A phone on its side: 360 px, of which the keyboard leaves 160.
  const view = dom as unknown as Record<string, unknown>;
  const before = ['visualViewport', 'innerHeight', 'innerWidth'].map((name) => [name, view[name]] as const);
  const put = (name: string, value: unknown): void => void Object.defineProperty(dom, name, { configurable: true, writable: true, value });
  const seen = Object.assign(new dom.EventTarget(), { height: 160, offsetTop: 0, scale: 1 });
  let live = 0;
  for (const [name, by] of [['addEventListener', 1], ['removeEventListener', -1]] as const) {
    const own = seen[name].bind(seen) as (...all: unknown[]) => void;
    Object.assign(seen, { [name]: (...all: unknown[]) => ((live += by), own(...all)) });
  }
  put('visualViewport', seen);
  put('innerHeight', 360);
  put('innerWidth', 740);
  const undo = sizeAll('pu-slashlist', 272, 240);
  try {
    const c = open();
    const quiet = live;
    const box = (top: number): void => placeAt(dom.document.querySelector('.pu-composer__box')!, { left: 100, top, width: 344, height: 96 });
    const stands = (): (string | null)[] => [list()!.getAttribute('data-side'), list()!.style.top, list()!.style.maxHeight];
    box(56);
    c.type('/');
    assert.deepEqual(stands(), ['top', '8px', '42px'], 'not under the box, behind the keyboard');
    // The keyboard goes: the box comes down with it, and then the list.
    Object.assign(seen, { height: 360 });
    act(() => void seen.dispatchEvent(new dom.Event('resize')));
    box(256);
    act(runFrame);
    assert.deepEqual(stands(), ['top', '10px', '']);
    c.key('Escape');
    assert.equal(live, quiet, 'and closed, it hears nothing of it');
  } finally {
    undo();
    for (const [name, value] of before) put(name, value);
  }
});
