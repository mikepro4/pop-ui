// The menu of what is said: one for the whole talk, of the turn that was asked, never the browser's, and never in the
// way of words that a finger or a mouse selects.
import { dom, pointer } from './dom.test-helper.ts';
import { cleanup, fire, focusByKeys, mount, press, rightClick, typeKey } from './render.test-helper.ts';
import { afterEach, beforeEach, mock, test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, type ReactNode } from 'react';
import { ContextMenuProvider, defineMenus } from './context-menu.ts';
import type { MenuEntry } from './menu.ts';
import type { Turn } from './talk-model.ts';
import { Talk, type TalkProps } from './talk.ts';

const doc = dom.document;
beforeEach(() => mock.timers.enable({ apis: ['setTimeout'] }));
afterEach(() => {
  cleanup();
  mock.timers.tick(10_000);
  doc.querySelector('[data-pop-ui-announcer]')?.remove();
  doc.getSelection()?.removeAllRanges();
  doc.documentElement.removeAttribute('data-density');
  mock.timers.reset();
});

const TURNS: readonly Turn[] = [
  { kind: 'said', id: 's1', text: 'Let the start breathe.' },
  { kind: 'answer', id: 'a1', by: 'Ada', state: 'done', text: 'It eases in now.', changes: [{ id: 'c1', label: 'Slower title', where: 'Scene 1' }, { id: 'c2', label: 'Softer glow' }], undoable: true },
  { kind: 'question', id: 'q1', by: 'Ada', text: 'Which part next?', replies: ['The title', 'The glow'] },
  { kind: 'jobs', id: 'j1', by: 'Ada', text: 'A cut.', jobs: [{ id: 'j', title: 'Square film', state: 'making' }] },
  { kind: 'steps', id: 'w1', steps: [{ id: '1', label: 'Reads the scene', state: 'now' }] },
  { kind: 'custom', id: 'x1', label: 'Palette', render: () => h('input', { type: 'text' }) },
];

/** What was put on a stand-in for the browser's clipboard. */
function clipboard(t: TestContext): string[] {
  const kept: string[] = [];
  const had = Object.getOwnPropertyDescriptor(dom.navigator, 'clipboard');
  Object.defineProperty(dom.navigator, 'clipboard', { configurable: true, value: { writeText: async (text: string) => void kept.push(text) } });
  t.after(() => (had ? Object.defineProperty(dom.navigator, 'clipboard', had) : delete (dom.navigator as unknown as Record<string, unknown>)['clipboard']));
  return kept;
}

function talk(more: Partial<TalkProps> = {}, wrap: (talk: ReactNode) => ReactNode = (all) => all) {
  const heard: string[] = [];
  const told =
    (name: string) =>
    (...args: unknown[]): void =>
      void heard.push([name, ...args.map((arg) => (typeof arg === 'object' && arg ? (arg as { id: string }).id : String(arg)))].join(' '));
  const ways = Object.fromEntries((['onBackTo', 'onUndo', 'onRedo', 'onReply', 'onGoTo', 'onJobStop'] as const).map((name) => [name, told(name)])) as Partial<TalkProps>;
  const props = (turns: readonly Turn[]): TalkProps => ({ ...ways, ...more, turns });
  const m = mount(wrap(h(Talk, props(TURNS))));
  const at = (selector: string): HTMLElement => {
    const el = m.host.querySelector<HTMLElement>(selector);
    assert.ok(el, selector);
    return el;
  };
  return { ...m, at, turn: (id: number) => m.host.querySelectorAll<HTMLElement>('.pu-talk__turn')[id]!, taken: () => heard.splice(0), give: (turns: readonly Turn[]) => m.render(wrap(h(Talk, props(turns)))) };
}
const menu = (): HTMLElement | null => doc.querySelector('.pu-menu');
/** The open menu's lines, a line of its own for each separator. */
const lines = (): string[] => Array.from(menu()?.querySelectorAll('[role^="menuitem"], [role="separator"]') ?? []).map((line) => line.querySelector('.pu-menu__word')?.textContent ?? '-');
const line = (name: string): HTMLElement => {
  const found = Array.from(menu()?.querySelectorAll<HTMLElement>('[role^="menuitem"]') ?? []).find((one) => one.querySelector('.pu-menu__word')?.textContent === name);
  assert.ok(found, `a line “${name}” among ${lines().join(', ')}`);
  return found;
};
const choose = async (name: string): Promise<void> => {
  press(line(name), { clientX: 200, clientY: 200 });
  await act(async () => undefined);
};
/** A right click as a browser makes it: the press, what it selects by itself, and the menu it asks for. */
const rightPress = (target: Element, selects?: () => void): MouseEvent => {
  act(() => pointer(target, 'pointerdown', 10, { button: 2, buttons: 2 }));
  selects?.();
  return rightClick(target);
};

/** A finger held on something for half a second. */
const hold = (target: Element): void => {
  fire(target, new dom.PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerType: 'touch', pointerId: 7, isPrimary: true, button: 0, buttons: 1, clientX: 40, clientY: 40 }));
  act(() => mock.timers.tick(460));
};
const lift = (target: Element): void => fire(target, new dom.PointerEvent('pointerup', { bubbles: true, cancelable: true, pointerType: 'touch', pointerId: 7, isPrimary: true, button: 0, clientX: 40, clientY: 40 }));
/** The contextmenu a phone sends of its own. */
const phones = (target: Element): boolean => {
  const event = new dom.PointerEvent('contextmenu', { bubbles: true, cancelable: true, pointerType: 'touch', clientX: 40, clientY: 40 });
  fire(target, event);
  return event.defaultPrevented;
};

test('the right button on a turn: the lines are that turn’s, each tells its id, and the browser has nothing to show', async (c) => {
  const kept = clipboard(c);
  const t = talk();
  assert.equal(rightPress(t.at('.pu-talk__said span')).defaultPrevented, true);
  assert.deepEqual(lines(), ['Copy', 'Back to here']);
  assert.equal(menu()!.getAttribute('aria-label'), 'You said', 'called what the turn is');
  await choose('Back to here');
  assert.ok(!menu());
  assert.deepEqual(t.taken(), ['onBackTo s1']);
  assert.equal(rightPress(t.turn(1)).defaultPrevented, true);
  assert.deepEqual(lines(), ['Copy', 'Undo this']);
  await choose('Copy');
  assert.deepEqual(kept, ['It eases in now.']);
  rightPress(t.turn(1));
  await choose('Undo this');
  assert.deepEqual(t.taken(), ['onUndo a1']);
  t.give([TURNS[0]!, { ...TURNS[1]!, undone: true } as Turn]);
  rightPress(t.turn(1));
  assert.deepEqual(lines(), ['Copy', 'Redo this']);
  await choose('Redo this');
  assert.deepEqual(t.taken(), ['onRedo a1']);
});

test('on a change or a reply, that thing’s own line comes first', async () => {
  const t = talk();
  rightPress(t.at('.pu-talk__changes li:nth-child(2) .pu-talk__what'));
  assert.deepEqual(lines(), ['Go to it', '-', 'Copy', 'Undo this']);
  await choose('Go to it');
  assert.deepEqual(t.taken(), ['onGoTo a1 c2']);
  rightPress(t.at('.pu-talk__replies li:nth-child(1) button'));
  assert.deepEqual(lines(), ['Send it', '-', 'Copy']);
  await choose('Send it');
  assert.deepEqual(t.taken(), ['onReply q1 The title']);
  // Answered, there is nothing left to send.
  t.give([{ ...TURNS[2]!, answered: 'The glow' } as Turn]);
  rightPress(t.at('.pu-talk__replies li:nth-child(1)'));
  assert.deepEqual(lines(), ['Copy']);
});

test('the consumer’s lines come after; `false`, and where no turn is, the browser’s menu does not show either', () => {
  const heard: string[] = [];
  const t = talk({ menu: (turn) => (turn.kind === 'answer' ? false : [{ id: 'keep', label: 'Pin it', onSelect: () => heard.push(turn.id) }] satisfies MenuEntry[]) });
  rightPress(t.turn(0));
  assert.deepEqual(lines(), ['Copy', 'Back to here', '-', 'Pin it']);
  press(line('Pin it'));
  assert.deepEqual(heard, ['s1']);
  // Work has no words of its own to copy: only what the consumer adds.
  rightPress(t.turn(4));
  assert.deepEqual(lines(), ['Pin it']);
  press(doc.body, { clientX: 700, clientY: 700 });
  assert.ok(!menu());
  assert.equal(rightPress(t.turn(1)).defaultPrevented, true);
  assert.ok(!menu());
  assert.equal(rightPress(t.at('.pu-talk__turns')).defaultPrevented, true);
  assert.ok(!menu());
});

test('in a chat’s window a press where no turn answers is left to the window', () => {
  const t = talk({}, (all) => h('div', { className: 'pu-chat' }, all));
  assert.equal(rightPress(t.at('.pu-talk__turns')).defaultPrevented, false);
  assert.equal(rightPress(t.turn(4)).defaultPrevented, false);
  assert.equal(rightPress(t.turn(0)).defaultPrevented, true);
});

test('a row of work has the menu of the turn it stands in; a field in a turn of the consumer’s keeps the browser’s', () => {
  const t = talk();
  assert.equal(rightPress(t.at('.pu-jobs__title')).defaultPrevented, true);
  assert.deepEqual(lines(), ['Copy']);
  typeKey(menu()!, 'Escape');
  const field = t.at('input');
  assert.equal(rightPress(field).defaultPrevented, false);
  assert.ok(!menu());
  assert.equal(typeKey(field, 'ContextMenu').defaultPrevented, false);
  assert.ok(!menu());
  hold(field);
  assert.equal(phones(field), false);
  assert.ok(!menu());
  lift(field);
});

test('on a link in a turn the browser shows its own menu, by the mouse, the key or a finger; beside the link it is the turn’s', () => {
  const page: string[] = [];
  const link = (text: string): ReactNode => h('p', null, text, ' ', h('a', { href: 'https://example.org/a' }, h('b', null, 'the page')), h('a', { id: 'no-address' }, ' without'));
  const t = talk({ renderText: link }, (all) => h('div', { onContextMenu: () => page.push('menu'), onKeyDown: () => page.push('key') }, all));
  // (What listens on the root, once it is drawn, is the page where the root is the document itself.)
  t.host.addEventListener('contextmenu', () => page.push('menu, at the root'));
  const words = t.at('.pu-talk__text a b');
  assert.equal(rightPress(words).defaultPrevented, false);
  assert.ok(!menu());
  assert.deepEqual(page, [], 'nor does the page round it hear of one');
  const at = t.at('.pu-talk__text a');
  focusByKeys(at);
  assert.equal(typeKey(at, 'ContextMenu').defaultPrevented, false);
  assert.ok(!menu());
  hold(words);
  assert.equal(phones(words), false);
  assert.ok(!menu());
  lift(words);
  assert.equal(rightPress(t.at('#no-address')).defaultPrevented, true, 'one that leads nowhere is words');
  assert.deepEqual(lines(), ['Copy', 'Undo this']);
});

const select = (from: Element, to: Element = from): void => {
  const range = doc.createRange();
  range.setStart(from.firstChild!, 0);
  range.setEnd(to.firstChild!, to.firstChild!.textContent!.length);
  doc.getSelection()!.removeAllRanges();
  doc.getSelection()!.addRange(range);
};

test('Copy takes the words a person had selected; a word the browser selects by itself is not theirs', async (c) => {
  const kept = clipboard(c);
  const t = talk();
  const [mine, answer] = [t.at('.pu-talk__said span'), t.turn(1).querySelector('.pu-talk__text span')!];
  select(mine, answer);
  const all = doc.getSelection()!.toString();
  assert.ok(all.includes('breathe.') && all.includes('eases'));
  rightPress(answer);
  await choose('Copy');
  assert.deepEqual(kept.splice(0), [all]);
  assert.equal(doc.getSelection()!.toString(), all, 'and leaves them selected');
  // Nothing was selected: a Mac's browser selects the word under a right click.
  doc.getSelection()!.removeAllRanges();
  rightPress(answer, () => select(answer));
  assert.equal(doc.getSelection()!.isCollapsed, true);
  await choose('Copy');
  assert.deepEqual(kept.splice(0), ['It eases in now.']);
  // Something else was: it is gone by the browser's own hand, and the word in its place goes too.
  select(mine);
  rightPress(answer, () => select(answer));
  assert.equal(doc.getSelection()!.isCollapsed, true);
  await choose('Copy');
  assert.deepEqual(kept.splice(0), ['It eases in now.']);
});

test('⇧ F10 or the Menu key on what has the focus in a turn opens it there, and Esc goes back; on the list nothing opens', () => {
  const t = talk();
  const change = t.at('.pu-talk__changes button');
  focusByKeys(change);
  assert.equal(typeKey(change, 'F10', { shiftKey: true }).defaultPrevented, true);
  assert.deepEqual(lines(), ['Go to it', '-', 'Copy', 'Undo this']);
  assert.equal(doc.activeElement?.textContent, 'Go to it', 'the keyboard is on its first line');
  typeKey(doc.activeElement!, 'Escape');
  assert.ok(!menu());
  assert.ok(doc.activeElement === change);
  act(() => t.turn(0).focus());
  assert.equal(typeKey(t.turn(0), 'ContextMenu').defaultPrevented, true);
  assert.deepEqual(lines(), ['Copy', 'Back to here']);
  typeKey(doc.activeElement!, 'Escape');
  assert.ok(doc.activeElement === t.turn(0));
  const log = t.at('.pu-talk__log');
  act(() => log.focus());
  // The key is for what the talk stands in; the menu a browser makes of it does not show.
  assert.equal(typeKey(log, 'ContextMenu').defaultPrevented, false);
  assert.equal(rightClick(log).defaultPrevented, true);
  assert.ok(!menu());
});

test('a turn taken away takes its menu with it, and the next one has a menu of its own', () => {
  const t = talk();
  rightPress(t.turn(1));
  assert.ok(menu());
  t.give([TURNS[0]!, TURNS[2]!]);
  assert.ok(!menu());
  assert.ok(doc.activeElement === t.turn(1), 'the keyboard, which was in the menu, is on the turn in its place');
  rightPress(t.turn(0));
  assert.deepEqual(lines(), ['Copy', 'Back to here']);
});

test('a turn that changes while its menu is open is told as it is now', async (c) => {
  const kept = clipboard(c);
  const t = talk();
  t.give([{ kind: 'answer', id: 'z', by: 'Ada', state: 'arriving', text: 'One' }]);
  rightPress(t.turn(0));
  assert.deepEqual(lines(), ['Copy']);
  t.give([{ kind: 'answer', id: 'z', by: 'Ada', state: 'done', text: 'One and two', undoable: true }]);
  assert.deepEqual(lines(), ['Copy']);
  await choose('Copy');
  assert.deepEqual(kept, ['One and two']);
  rightPress(t.turn(0));
  assert.deepEqual(lines(), ['Copy', 'Undo this']);
});

test('no line comes under a press that was aimed at another: a menu keeps the lines it was opened with, each as it is now', async () => {
  const pinned: string[] = [];
  const t = talk({ menu: (turn) => [{ id: 'pin', label: turn.id === 'z' ? 'Pin it' : 'Pin', onSelect: () => pinned.push('state' in turn ? `${turn.id} ${turn.state}` : turn.id) }] });
  const answer = (more: Partial<Turn & { kind: 'answer' }>): Turn => ({ kind: 'answer', id: 'z', by: 'Ada', state: 'done', text: '', ...more });
  // One that has no words yet: Copy, then Undo this, would each have come in above.
  t.give([answer({ state: 'arriving' })]);
  rightPress(t.turn(0));
  assert.deepEqual(lines(), ['Pin it']);
  t.give([answer({ state: 'arriving', text: 'One' })]);
  t.give([answer({ text: 'One and two', undoable: true })]);
  assert.deepEqual(lines(), ['Pin it']);
  await choose('Pin it');
  assert.deepEqual(pinned, ['z done']);

  // And what can be done no more keeps its place, and does nothing.
  rightPress(t.turn(0));
  assert.deepEqual(lines(), ['Copy', 'Undo this', '-', 'Pin it']);
  t.give([answer({ text: 'One and two', undoable: true, undone: true })]);
  assert.deepEqual(lines(), ['Copy', 'Undo this', '-', 'Pin it']);
  assert.equal(line('Undo this').getAttribute('aria-disabled'), 'true');
  await choose('Undo this');
  assert.deepEqual(t.taken(), []);
  assert.ok(menu());
  typeKey(doc.activeElement!, 'Escape');
  rightPress(t.turn(0));
  assert.deepEqual(lines(), ['Copy', 'Redo this', '-', 'Pin it']);
});

// ------------------------------------------------------------------------------------------------------ a finger

test('a finger held on a turn opens its lines as a sheet; on words it is left to select them, on a button to press it', () => {
  doc.documentElement.setAttribute('data-density', 'touch');
  const t = talk();
  const words = t.at('.pu-talk__text span');
  hold(words);
  assert.ok(!doc.querySelector('.pu-sheet'));
  assert.equal(phones(words), false, 'the system selects them');
  lift(words);
  const undo = Array.from(t.host.querySelectorAll('button')).find((b) => b.textContent === 'Undo this')!;
  hold(undo.querySelector('.pu-button__word')!);
  assert.ok(!doc.querySelector('.pu-sheet'));
  lift(undo);
  // A change is a thing with a menu, though it is a button full of words.
  hold(t.at('.pu-talk__what'));
  const sheet = doc.querySelector('.pu-sheet');
  assert.ok(sheet);
  assert.ok(sheet.textContent!.includes('Go to it'));
  assert.equal(phones(t.at('.pu-talk__what')), true);
});

test('held on the ground of a turn, or on words of it that cannot be selected, it opens the turn’s', () => {
  doc.documentElement.setAttribute('data-density', 'touch');
  const t = talk();
  hold(t.at('.pu-talk__text p'));
  assert.ok(doc.querySelector('.pu-sheet')?.textContent!.includes('Undo this'));
  lift(t.at('.pu-talk__text p'));
  typeKey(doc.activeElement!, 'Escape');
  act(() => mock.timers.tick(1000));
  assert.ok(!doc.querySelector('.pu-sheet'));
  // How many changes there were: a label, as the stylesheet has it.
  const count = t.at('.pu-talk__undo > span');
  assert.equal(count.textContent, '2 changes, one step');
  count.style.setProperty('user-select', 'none');
  hold(count);
  assert.ok(doc.querySelector('.pu-sheet')?.textContent!.includes('Undo this'));
});

// ---------------------------------------------------------------------------------------------- inside a registry

test('inside a provider its lines are its own tier: the registry’s for a turn follow them, and what no turn answers is the registry’s', () => {
  const heard: string[] = [];
  const registry = defineMenus({
    commands: { report: { label: 'Report it', run: (target) => heard.push(target.element.className) }, panels: { label: 'Reset the panels', run: () => undefined } },
    menus: { window: ['panels'] },
    window: 'window',
    extend: { turn: ['report'] },
  });
  const t = talk({}, (all) => h(ContextMenuProvider, { registry, children: all }));
  const called = (): string | null | undefined => menu()?.getAttribute('aria-label');
  assert.equal(rightPress(t.at('.pu-talk__changes li:nth-child(1) button')).defaultPrevented, true);
  assert.deepEqual(lines(), ['Go to it', '-', 'Copy', 'Undo this', '-', 'Report it']);
  assert.equal(called(), 'Ada said menu');
  press(line('Go to it'));
  assert.deepEqual(t.taken(), ['onGoTo a1 c1']);
  mock.timers.tick(1000);
  rightPress(t.turn(0));
  assert.deepEqual(lines(), ['Copy', 'Back to here', '-', 'Report it'], 'the turn asked now, not the one before');
  assert.equal(called(), 'You said menu', 'and called after it');
  press(doc.body, { clientX: 700, clientY: 700 });
  rightPress(t.at('.pu-talk__turns'));
  assert.deepEqual(lines(), ['Reset the panels']);
  press(doc.body, { clientX: 700, clientY: 700 });
  const change = t.at('.pu-talk__changes button');
  focusByKeys(change);
  typeKey(change, 'ContextMenu');
  assert.deepEqual(lines(), ['Go to it', '-', 'Copy', 'Undo this', '-', 'Report it']);
  typeKey(doc.activeElement!, 'Escape');
  assert.ok(doc.activeElement === change);
});

test('nor does a registry open one over the browser’s on a link; the key opens the turn’s there, for that one is the page’s', () => {
  const registry = defineMenus({ commands: { panels: { label: 'Reset the panels', run: () => undefined } }, menus: { window: ['panels'] }, window: 'window' });
  const t = talk({ renderText: (text) => h('p', null, h('a', { href: '#a' }, text)) }, (all) => h(ContextMenuProvider, { registry, children: all }));
  const link = t.at('.pu-talk__text a');
  assert.equal(rightPress(link).defaultPrevented, false);
  act(() => mock.timers.tick(1000));
  assert.ok(!menu());
  focusByKeys(link);
  assert.equal(typeKey(link, 'ContextMenu').defaultPrevented, true);
  assert.deepEqual(lines(), ['Copy', 'Undo this']);
});
