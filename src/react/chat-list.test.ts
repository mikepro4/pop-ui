// ChatList: the application's chats as one listbox under a search. What is drawn, and what a reader hears of each; one opened
// by a press or a key, once; the search, and the chat in hand, which the keyboard moves from the search without leaving it;
// a name typed over its row and kept once; a chat pinned or taken away, and which one is in hand then; every chat's menu; what
// a finger has; two thousand of them; and where the keyboard is when what it was on has gone.
import { dom } from './dom.test-helper.ts';
import { cleanup, fingerScreen, fire, hover, mount, rightClick, watchListeners, type Mounted } from './render.test-helper.ts';
import { frame, useTestClock } from './clock.test-helper.ts';
import { typeInto } from './consumers.test-helper.ts';
import { same } from './safe-assert.test-helper.ts';
import { type, type Press } from './typist.test-helper.ts';
import { afterEach, beforeEach, describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, StrictMode, useState, type ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { ChatList, type ChatListProps, type ChatSummary } from './chat-list.ts';
import { CHAT_MESSAGES as WORDS } from './chat-messages.ts';
import { ChatListContext } from './composer-housing.ts';

const GROUPS = [{ id: 'pinned', label: 'Pinned' }, { id: 'today', label: 'Today' }, { id: 'none', label: 'Nothing in it' }, { id: 'week', label: 'This week' }];
const CHATS: readonly ChatSummary[] = [
  { id: '1', title: 'Calmer opening', about: 'Scene 1', when: 'Now', group: 'today' },
  { id: '2', title: 'Square cut', about: 'Four cuts', when: '2 h', group: 'today', unread: true },
  { id: '3', title: 'Words for the end', when: 'Tue', group: 'week', working: true },
  { id: '4', title: 'Warmer light', about: 'Scene 5', group: 'pinned', pinned: true },
];

/** What a browser lays out and this DOM does not: rows of 40 under labels of 26, in a box 400 tall, under the search. */
const VIEW = 400;
const SEARCH = 44;
let undoLayout: () => void = () => undefined;
function lay(): void {
  const proto = dom.HTMLElement.prototype;
  const names = ['offsetTop', 'offsetHeight', 'clientHeight'] as const;
  const had = names.map((name) => {
    let on: object | null = proto;
    while (on && !Object.getOwnPropertyDescriptor(on, name)) on = Object.getPrototypeOf(on);
    return [name, Object.getOwnPropertyDescriptor(proto, name), on ? Object.getOwnPropertyDescriptor(on, name) : undefined] as const;
  });
  const rect = proto.getBoundingClientRect;
  const is = (el: Element, name: string): boolean => el.classList.contains(`pu-chatlist__${name}`);
  const high = (box: Element): number => Number.parseFloat((box as HTMLElement).style.height) || box.children.length * 40;
  /** Where it is from the top of all the rows, and how tall. */
  const laid = (el: Element): { top: number; height: number } | null => {
    if (is(el, 'body')) return { top: 0, height: VIEW };
    const group = el.closest('.pu-chatlist__group');
    if (!group) return null;
    let top = 0;
    for (const one of dom.document.querySelectorAll('.pu-chatlist__group')) {
      if (one === group) break;
      top += (one.querySelector('.pu-chatlist__label') ? 26 : 0) + high(one.lastElementChild!);
    }
    const label = group.querySelector('.pu-chatlist__label') ? 26 : 0;
    const rows = group.lastElementChild!;
    if (el === group) return { top, height: label + high(rows) };
    if (el === rows) return { top: top + label, height: high(rows) };
    const row = el.closest('.pu-chatlist__row') as HTMLElement | null;
    return row ? { top: top + label + (row.style.top ? Number.parseFloat(row.style.top) : [...rows.children].indexOf(row) * 40), height: 40 } : null;
  };
  const of: Record<(typeof names)[number], (el: Element) => number | undefined> = {
    offsetTop: (el) => laid(el)?.top,
    offsetHeight: (el) => laid(el)?.height,
    clientHeight: (el) => (is(el, 'body') ? VIEW : undefined),
  };
  for (const [name, , found] of had) Object.defineProperty(proto, name, { configurable: true, get(this: HTMLElement) { return of[name](this) ?? found?.get?.call(this) ?? 0; } });
  proto.getBoundingClientRect = function (this: HTMLElement) {
    const at = (top: number, height: number): DOMRect => ({ left: 0, x: 0, top, y: top, width: 280, height, right: 280, bottom: top + height, toJSON() {} }) as DOMRect;
    if (is(this, 'top')) return at(100 - SEARCH, SEARCH);
    if (is(this, 'body')) return at(100, VIEW);
    const own = laid(this);
    return own ? at(100 + own.top - body().scrollTop, own.height) : rect.call(this);
  };
  undoLayout = () => {
    proto.getBoundingClientRect = rect;
    for (const [name, own] of had) {
      if (own) Object.defineProperty(proto, name, own);
      else delete (proto as unknown as Record<string, unknown>)[name];
    }
  };
}

let undoFinger: (() => void) | undefined;
useTestClock();
beforeEach(() => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  dom.document.documentElement.setAttribute('data-os', 'mac');
  lay();
});
afterEach(() => {
  cleanup();
  undoLayout();
  undoFinger?.();
  undoFinger = undefined;
  // The guards of a test's last press rest: a timer left over would be taken from the next test's clock.
  mock.timers.tick(10_000);
  mock.timers.reset();
  const region = dom.document.querySelector('[data-pop-ui-announcer]');
  if (region) region.textContent = '';
  heard.length = 0;
});

/** What the application was told. */
const heard: string[] = [];
const told = (): string[] => heard.splice(0);
let setChats: (to: (was: readonly ChatSummary[]) => readonly ChatSummary[]) => void = () => undefined;

type AppProps = Partial<ChatListProps> & {
  start?: readonly ChatSummary[];
  /** It is told, and draws nothing of it. */
  deaf?: boolean;
  /** What this application does not do at all. */
  without?: readonly ('onNew' | 'onRename' | 'onPin' | 'onDelete')[];
};
/** An application that does as it is told. */
function App({ start = CHATS, deaf = false, without = [], ...more }: AppProps): ReactNode {
  const [chats, set] = useState(start);
  setChats = (to) => act(() => set(to));
  const change = (id: string, to: Partial<ChatSummary>): void => {
    if (!deaf) set((all) => all.map((one) => (one.id === id ? { ...one, ...to } : one)));
  };
  const props: ChatListProps = {
    chats,
    groups: GROUPS,
    current: '1',
    onOpen: (id) => void heard.push(`open ${id}`),
    onNew: () => void heard.push('new'),
    onRename: (id, title) => {
      heard.push(`rename ${id}: ${title}`);
      change(id, { title });
    },
    onDelete: (id) => {
      heard.push(`delete ${id}`);
      if (!deaf) set((all) => all.filter((one) => one.id !== id));
    },
    onPin: (id, pinned) => {
      heard.push(`${pinned ? 'pin' : 'unpin'} ${id}`);
      change(id, { pinned, group: pinned ? 'pinned' : 'today' });
    },
    ...more,
  };
  for (const name of without) delete props[name];
  return h(ChatList, props);
}
const show = (props: AppProps = {}, round: (list: ReactNode) => ReactNode = (list) => list): Mounted => mount(round(h(App, props)));
/** Under a finger. */
const underAFinger = (props: AppProps = {}): Mounted => {
  undoFinger = fingerScreen();
  return mount(h(App, props), (host) => host.setAttribute('data-density', 'touch'));
};

const q = <E extends Element = HTMLElement>(selector: string): E => dom.document.querySelector<E>(selector) as E;
const all = (selector: string): HTMLElement[] => [...dom.document.querySelectorAll<HTMLElement>(selector)];
const there = (selector: string): boolean => dom.document.querySelector(selector) !== null;
const field = (): HTMLInputElement => q<HTMLInputElement>('.pu-chatlist__field');
const body = (): HTMLElement => q('.pu-chatlist__body');
const rows = (): HTMLElement[] => all('.pu-chatlist__row[role="option"]');
const nameOf = (el: Element | null | undefined): string => el?.querySelector('.pu-chatlist__name')?.textContent ?? '';
const names = (): string => rows().map(nameOf).join(', ');
const row = (name: string): HTMLElement => rows().find((el) => nameOf(el) === name)!;
/** The chat in hand, as a reader is told of it: by the search. */
const inHand = (): string => nameOf(dom.document.getElementById(field().getAttribute('aria-activedescendant') ?? ''));
const naming = (): HTMLInputElement => q<HTMLInputElement>('.pu-chatlist__naming input');
const active = (): HTMLElement => dom.document.activeElement as HTMLElement;
const lines = (): (string | null | undefined)[] => all('[role="menu"] > *, .pu-sheetmenu__line').map((el) => (el.getAttribute('role') === 'separator' ? '—' : el.querySelector('.pu-menu__word, .pu-sheetmenu__word')?.textContent));
const line = (name: string): HTMLElement => all('[role="menuitem"], .pu-sheetmenu__line').find((el) => el.querySelector('.pu-menu__word, .pu-sheetmenu__word')?.textContent === name)!;
const said = (): string => dom.document.querySelector('[data-pop-ui-announcer]')?.textContent ?? '';
const tick = (ms: number): void => act(() => mock.timers.tick(ms));

const KEYS: Record<string, Press> = { '↓': ['', 'ArrowDown', 'ArrowDown'], '↑': ['', 'ArrowUp', 'ArrowUp'], '←': ['', 'ArrowLeft', 'ArrowLeft'], '→': ['', 'ArrowRight', 'ArrowRight'], Home: ['', 'Home', 'Home'], End: ['', 'End', 'End'], '↵': ['', 'Enter', 'Enter'], Esc: ['', 'Escape', 'Escape'], F2: ['', 'F2', 'F2'], '⌘ ⌫': ['⌘', 'Backspace', 'Backspace'], '⇧ ⌘ J': ['⇧⌘', 'j', 'KeyJ', 74], '⇧ F10': ['⇧', 'F10', 'F10'] };
/** Presses of keys where the keyboard is; the last of them is given back. */
const keys = (...pressed: string[]): KeyboardEvent => pressed.map((one) => type(active(), KEYS[one] ?? ['', one, `Key${one.toUpperCase()}`])).at(-1)!;
const go = (): void => act(() => field().focus());

type Hand = { detail?: number; pointerType?: string };
/** A whole press, and what a browser does at one that nobody kept from it: the keyboard goes to what was pressed. */
function pressOn(el: Element, { detail = 1, pointerType = 'mouse' }: Hand = {}): void {
  const at = { bubbles: true, cancelable: true, composed: true, clientX: 40, clientY: 40, button: 0, detail };
  const pointer = { ...at, pointerId: 1, pointerType };
  fire(el, new dom.PointerEvent('pointerdown', { ...pointer, buttons: 1 }));
  const down = new dom.MouseEvent('mousedown', { ...at, buttons: 1 });
  fire(el, down);
  if (!down.defaultPrevented) {
    act(() => {
      const to = el.closest<HTMLElement>('input, button, [tabindex]');
      if (to) to.focus();
      else (dom.document.activeElement as HTMLElement | null)?.blur();
    });
  }
  // (What was pressed may have gone at the press.)
  if (!el.isConnected) return;
  fire(el, new dom.PointerEvent('pointerup', pointer));
  fire(el, new dom.MouseEvent('mouseup', at));
  fire(el, new dom.MouseEvent('click', at));
}
/** Two quick presses of one hand. */
function pressTwice(el: Element): void {
  pressOn(el);
  if (el.isConnected) pressOn(el, { detail: 2 });
  if (el.isConnected) fire(el, new dom.MouseEvent('dblclick', { bubbles: true, cancelable: true, detail: 2 }));
}
const word = (name: string): HTMLElement => row(name).querySelector<HTMLElement>('.pu-chatlist__name')!;
const button = (name: string, what: 'pin' | 'rename' | 'delete'): HTMLElement => row(name).querySelector<HTMLElement>(`[data-act="${what}"]`)!;

describe('what is drawn', () => {
  it('is the groups in their order, each with its label; one without a chat is not', () => {
    show();
    assert.deepEqual(all('.pu-chatlist__group').map((el) => `${el.getAttribute('aria-label')}: ${[...el.querySelectorAll('.pu-chatlist__row')].map(nameOf).join(', ')}`), ['Pinned: Warmer light', 'Today: Calmer opening, Square cut', 'This week: Words for the end']);
    assert.deepEqual(all('.pu-chatlist__label').map((el) => [el.textContent, el.getAttribute('aria-hidden')]), [['Pinned', 'true'], ['Today', 'true'], ['This week', 'true']], 'said by the group itself');
    assert.deepEqual(rows().map((el) => el.dataset['index']), ['0', '0', '1', '0'], 'the first of each has no line above it');
  });

  it('is one listbox for a reader, each chat with its name, what it is about, when, and what it waits for', () => {
    show();
    const list = q('[role="listbox"]');
    assert.equal(list.getAttribute('aria-label'), WORDS.chats);
    assert.equal(field().getAttribute('aria-controls'), list.id);
    assert.deepEqual([field().getAttribute('role'), field().getAttribute('aria-expanded'), field().getAttribute('aria-label')], ['combobox', 'true', WORDS.findChat]);
    assert.deepEqual(rows().map((el) => el.getAttribute('aria-label')), ['Warmer light, Scene 5', 'Calmer opening, Scene 1, Now', 'Square cut, Four cuts, 2 h, new answer', 'Words for the end, Tue, working']);
    assert.deepEqual(rows().map((el) => `${el.getAttribute('aria-posinset')} of ${el.getAttribute('aria-setsize')}`), ['1 of 4', '2 of 4', '3 of 4', '4 of 4']);
    assert.deepEqual(rows().map((el) => [el.getAttribute('aria-current'), el.getAttribute('aria-selected')]), [[null, 'false'], ['true', 'true'], [null, 'false'], [null, 'false']]);
    assert.equal(all('.pu-chatlist [role="option"] :is(button, a, input, [tabindex])').length, 0, 'an option holds nothing the keyboard comes to');
  });

  it('is a dot while an answer waits, and a ring while work goes on, which comes first', () => {
    const m = show({ start: [{ ...CHATS[1]!, working: true }, CHATS[0]!, CHATS[2]!] });
    assert.deepEqual(rows().map((el) => [el.hasAttribute('data-unread'), el.hasAttribute('data-working'), el.querySelectorAll('.pu-chatlist__mark > .pu-spinner').length]), [[true, true, 1], [false, false, 0], [false, true, 1]]);
    assert.equal(all('.pu-chatlist__mark').length, 3, 'their room is there in every row');
    m.unmount();
  });

  it('is what is known of a chat and no more: no line for nothing, no point between a word and nothing, a name for one without', () => {
    show({ start: [{ id: 'a', title: '  ', group: 'today' }, { id: 'b', title: 'B', about: 'About', group: 'today' }, { id: 'c', title: 'C', about: 'About', when: 'Now', group: 'today' }] });
    assert.deepEqual(rows().map((el) => [nameOf(el), el.querySelector('.pu-chatlist__meta')?.textContent]), [[WORDS.newChat, undefined], ['B', 'About'], ['C', 'About·Now']]);
    assert.equal(rows()[0]!.getAttribute('aria-label'), WORDS.newChat);
  });

  it('is two rows for two chats of one id', () => {
    show({ start: [CHATS[1]!, { ...CHATS[1]!, title: 'Its double' }] });
    assert.equal(names(), 'Square cut, Its double');
    assert.equal(new Set(rows().map((el) => el.id)).size, 2);
  });

  it('is the same on a server, where nothing can be measured', () => {
    const page = renderToString(h(App, {}));
    assert.equal(page.match(/role="option"/g)?.length, 4);
    assert.match(page, /New chat/);
  });
});

describe('opening one', () => {
  it('is a press on its row, once however fast the hand', () => {
    show();
    pressOn(row('Square cut'));
    assert.deepEqual(told(), ['open 2']);
    tick(1000);
    pressTwice(row('Square cut'));
    assert.deepEqual(told(), ['open 2']);
  });

  it('is ↵ on the one in hand; held, it is one', () => {
    show();
    go();
    keys('↓', '↓', '↵');
    type(active(), KEYS['↵']!, { repeat: true });
    assert.deepEqual(told(), ['open 1']);
  });

  it('leaves the keyboard where it is', () => {
    show();
    go();
    pressOn(row('Square cut'));
    same(active(), field());
  });

  it('is ↵ in the search for the first it finds; with nothing typed and none in hand it is nothing', async () => {
    show();
    go();
    assert.equal(keys('↵').defaultPrevented, true, 'a form round the list is not sent');
    assert.deepEqual(told(), []);
    await typeInto(field(), 'cut');
    keys('↵');
    assert.deepEqual(told(), ['open 2']);
    await typeInto(field(), 'nothing like it');
    keys('↵');
    assert.deepEqual(told(), []);
  });

  it('is done with the list where a chat’s title has opened it, before the next key is heard', () => {
    let done = 0;
    show({}, (list) => h(ChatListContext.Provider, { value: { done: () => void (done += 1) } }, list));
    pressOn(row('Square cut'));
    assert.equal(done, 1);
    // What stands there next, once the list has gone, is not pressed by the same hand's second press.
    pressOn(q('.pu-chatlist__new'), { detail: 2 });
    assert.equal(done, 1);
    tick(1000);
    go();
    keys('↓', '↵');
    assert.equal(done, 2);
    pressOn(q('.pu-chatlist__new'));
    assert.equal(done, 3);
    assert.deepEqual(told(), ['open 2', 'open 4', 'new']);
  });
});

describe('a new chat', () => {
  it('is asked for by its row and by ⇧ ⌘ J wherever the keyboard is in the list, once a press', () => {
    show();
    pressOn(q('.pu-chatlist__new'));
    assert.deepEqual(told(), ['new']);
    tick(1000);
    go();
    assert.equal(keys('⇧ ⌘ J').defaultPrevented, true);
    type(active(), KEYS['⇧ ⌘ J']!, { repeat: true });
    assert.deepEqual(told(), ['new']);
    const row = q('.pu-chatlist__new');
    assert.equal(row.getAttribute('aria-keyshortcuts'), 'Shift+Meta+J');
    assert.equal(row.textContent!.startsWith(WORDS.newChat), true);
  });

  it('is not there, and its key is the page’s, where the application makes none', () => {
    show({ without: ['onNew'] });
    assert.ok(!there('.pu-chatlist__new'));
    go();
    assert.equal(keys('⇧ ⌘ J').defaultPrevented, false);
  });
});

describe('the search', () => {
  it('leaves the chats that have every word, as it is typed; the groups stay, those with none go', async () => {
    show();
    go();
    await typeInto(field(), 'scene');
    assert.equal(names(), 'Warmer light, Calmer opening');
    assert.deepEqual(rows().map((el) => `${el.getAttribute('aria-posinset')} of ${el.getAttribute('aria-setsize')}`), ['1 of 2', '2 of 2']);
    await typeInto(field(), 'scene OPÉNING');
    assert.equal(names(), 'Calmer opening');
    assert.deepEqual(all('.pu-chatlist__label').map((el) => el.textContent), ['Today']);
  });

  it('says so when it finds none, and how many it finds once the typing rests', async () => {
    show();
    go();
    await typeInto(field(), 'e');
    tick(400);
    await typeInto(field(), 'ca');
    tick(499);
    assert.equal(said(), '');
    tick(200);
    assert.equal(said(), WORDS.chatsCount(1));
    await typeInto(field(), 'café');
    assert.equal(q('.pu-chatlist__none').textContent, WORDS.noneFound('café'));
    assert.ok(!there('[role="listbox"]'));
    assert.deepEqual([field().getAttribute('aria-expanded'), field().getAttribute('aria-controls')], ['false', null]);
    tick(700);
    assert.equal(said(), WORDS.noneFound('café'));
  });

  it('is cleared by Esc; the next Esc is for what the list stands in', async () => {
    show();
    go();
    await typeInto(field(), 'cut');
    assert.equal(keys('Esc').defaultPrevented, true);
    assert.deepEqual([field().value, rows().length], ['', 4]);
    assert.equal(keys('Esc').defaultPrevented, false);
  });

  it('is cleared by its button, which no key comes to and which leaves the keyboard where it is', async () => {
    show();
    assert.ok(!there('.pu-chatlist__search button'));
    go();
    await typeInto(field(), 'cut');
    const clear = q('.pu-chatlist__search button');
    assert.deepEqual([clear.getAttribute('aria-label'), clear.tabIndex], [WORDS.clearFind, -1]);
    pressOn(clear);
    assert.equal(field().value, '');
    same(active(), field());
  });

  it('is the application’s where it is given, and told of either way', async () => {
    const asked: string[] = [];
    const m = show({ query: 'cut', onQuery: (query) => void asked.push(query) });
    assert.equal(names(), 'Square cut');
    go();
    await typeInto(field(), 'cuts');
    assert.deepEqual([asked, field().value], [['cuts'], 'cut'], 'it draws what it is given');
    m.unmount();
    show({ defaultQuery: 'scene', onQuery: (query) => void asked.push(query) });
    assert.equal(rows().length, 2);
    go();
    keys('Esc');
    assert.deepEqual([asked.at(-1), rows().length], ['', 4]);
  });

  it('is the application’s to answer', async () => {
    show({ filter: (chat, query) => chat.id === query });
    go();
    await typeInto(field(), '3');
    assert.equal(names(), 'Words for the end');
  });

  it('keeps the rows’ room while it is typed, so that nothing under the list jumps', async () => {
    show();
    go();
    assert.equal(body().style.flexBasis, '');
    await typeInto(field(), 'cut');
    assert.equal(body().style.flexBasis, `${VIEW}px`);
    await typeInto(field(), 'cuts');
    assert.equal(body().style.flexBasis, `${VIEW}px`);
    keys('Esc');
    assert.equal(body().style.flexBasis, '');
  });

  it('begins at the top of what it finds', async () => {
    show();
    go();
    body().scrollTop = 60;
    await typeInto(field(), 'e');
    assert.equal(body().scrollTop, 0);
  });
});

describe('the chat in hand', () => {
  it('goes by the arrows, with the keyboard in the search all the while', () => {
    show();
    go();
    assert.equal(inHand(), '');
    const went = ['↓', '↓', 'End', '↓', '↑', 'Home', '↑', '↑'].map((key) => (keys(key), inHand()));
    assert.deepEqual(went, ['Warmer light', 'Calmer opening', 'Words for the end', 'Words for the end', 'Square cut', 'Warmer light', '', '']);
    same(active(), field());
    assert.equal(q('.pu-chatlist').hasAttribute('data-in-hand'), false);
  });

  it('is shown on its row, and only there', () => {
    show();
    go();
    keys('↓', '↓');
    assert.deepEqual(rows().map((el) => el.hasAttribute('data-hand')), [false, true, false, false]);
    assert.equal(q('.pu-chatlist').hasAttribute('data-in-hand'), true);
  });

  it('is let go by another word of the search, and by the caret’s own keys once there is a word', async () => {
    show();
    go();
    keys('↓');
    keys('→');
    assert.equal(inHand(), 'Warmer light', 'there is nothing for the caret to go through');
    await typeInto(field(), 'e');
    assert.equal(inHand(), '');
    keys('↓');
    assert.equal(keys('←').defaultPrevented, false);
    assert.equal(inHand(), '');
    assert.equal(keys('Home').defaultPrevented, false, 'with none in hand it is the text’s');
    assert.equal(inHand(), '');
  });

  it('is brought into view, whole, with its group’s label over the first of a group', () => {
    show({ start: Array.from({ length: 30 }, (_, i) => ({ id: `${i}`, title: `Chat ${i}`, group: i < 10 ? 'today' : 'week' })) });
    go();
    // Rows of 40 in a box of 400, the first under a label of 26.
    for (let i = 0; i < 9; i += 1) keys('↓');
    assert.equal(body().scrollTop, 0);
    keys('↓');
    assert.equal(body().scrollTop, 26, 'the tenth ends 26 px under the box');
    keys('↓');
    assert.equal(body().scrollTop, 92);
    body().scrollTop = 460;
    keys('↑', '↓');
    assert.equal(body().scrollTop, 386, 'the first of the second group, with its label');
    keys('Home');
    assert.equal(body().scrollTop, 0);
  });

  it('is not scrolled back to by anything but the keyboard’s move', () => {
    show({ start: Array.from({ length: 30 }, (_, i) => ({ id: `${i}`, title: `Chat ${i}`, group: 'today' })) });
    go();
    keys('↓');
    body().scrollTop = 500;
    setChats((was) => was.map((chat) => (chat.id === '3' ? { ...chat, unread: true } : chat)));
    assert.equal(body().scrollTop, 500);
  });

  it('is followed by the next when it goes, and the last by the one before', () => {
    show();
    go();
    keys('↓', '↓');
    setChats((was) => was.filter((chat) => chat.id !== '1'));
    assert.equal(inHand(), 'Square cut');
    setChats((was) => was.filter((chat) => chat.id !== '2' && chat.id !== '3'));
    assert.equal(inHand(), 'Warmer light');
    setChats(() => []);
    assert.equal(inHand(), '');
    assert.equal(q('.pu-chatlist__none').textContent, WORDS.noChats);
  });

  it('draws two rows as it goes from one to the other, and not all of them', () => {
    const reads = new Map<string, number>();
    const start = CHATS.map((chat) => Object.defineProperty({ ...chat }, 'title', { enumerable: true, get: () => (reads.set(chat.id, (reads.get(chat.id) ?? 0) + 1), chat.title) }));
    show({ start });
    go();
    keys('↓');
    reads.clear();
    keys('↓');
    assert.deepEqual([...reads.keys()].sort(), ['1', '4']);
  });
});

describe('the keys that are not the list’s', () => {
  it('are the text’s: what a text keeps goes no further, a chord of the application’s does', () => {
    const past: string[] = [];
    const listen = (event: KeyboardEvent): void => void past.push(`${event.metaKey ? '⌘' : ''}${event.key}`);
    dom.document.addEventListener('keydown', listen);
    try {
      show();
      go();
      for (const press of [['⌘', 'a', 'KeyA', 65], ['⌘', 'z', 'KeyZ', 90], ['', 'e', 'KeyE', 69], ['', ' ', 'Space']] as Press[]) assert.equal(type(field(), press).defaultPrevented, false);
      assert.deepEqual(past, []);
      type(field(), ['⌘', 's', 'KeyS', 83]);
      type(field(), ['⌘', 'f', 'KeyF', 70]);
      assert.deepEqual(past, ['⌘s', '⌘f']);
    } finally {
      dom.document.removeEventListener('keydown', listen);
    }
  });

  it('are an input method’s while it makes a word', () => {
    show();
    go();
    keys('↓', '↓');
    for (const [key, code] of [['ArrowDown', 'ArrowDown'], ['Enter', 'Enter'], ['Escape', 'Escape']] as const) type(field(), ['', key, code, 229]);
    assert.equal(inHand(), 'Calmer opening');
    assert.deepEqual(told(), []);
  });

  it('are the search’s when a letter is typed on a button of the list: it goes on there', () => {
    show();
    act(() => q('.pu-chatlist__new').focus());
    assert.equal(keys(' ').defaultPrevented, false);
    same(active(), q('.pu-chatlist__new'), 'Space presses it');
    assert.equal(keys('c').defaultPrevented, false, 'and the browser types it');
    same(active(), field());
  });

  it('with something else held are left alone', () => {
    show();
    go();
    keys('↓');
    for (const held of ['⇧', '⌥', '⌘']) assert.equal(type(field(), [held, 'ArrowDown', 'ArrowDown']).defaultPrevented, false, held);
    assert.equal(inHand(), 'Warmer light');
  });
});

describe('a name', () => {
  const begin = (name = 'Square cut'): void => {
    go();
    keys('↓', 'Home');
    for (let i = 0; i < 9 && inHand() !== name; i += 1) keys('↓');
    assert.equal(inHand(), name);
    keys('F2');
  };

  it('is typed over its row, and kept by ↵ without the room round it; the keyboard is back in the search, on that chat', async () => {
    show();
    begin();
    assert.deepEqual([naming().value, naming().getAttribute('aria-label')], ['Square cut', WORDS.rename]);
    same(active(), naming());
    assert.ok(!naming().closest('[role="listbox"]'), 'no field stands inside the list');
    assert.ok(row('Square cut').hasAttribute('data-renaming'));
    await typeInto(naming(), '  Wide cut ');
    keys('↵');
    assert.deepEqual(told(), ['rename 2: Wide cut']);
    assert.ok(!there('.pu-chatlist__naming'));
    same(active(), field());
    assert.equal(inHand(), 'Wide cut');
  });

  it('is put back by Esc; an empty one, and the one it had, are nothing', async () => {
    show();
    begin();
    await typeInto(naming(), 'Wide cut');
    keys('Esc');
    same(active(), field());
    keys('F2');
    await typeInto(naming(), '   ');
    keys('↵');
    keys('F2', '↵');
    assert.deepEqual(told(), []);
    assert.equal(names(), 'Warmer light, Calmer opening, Square cut, Words for the end');
  });

  it('begins by its button, by a double press on it, and by its menu; not by a double press beside it', async () => {
    show();
    pressOn(button('Square cut', 'rename'));
    assert.equal(naming().value, 'Square cut');
    keys('Esc');
    tick(1000);
    pressTwice(row('Square cut').querySelector('.pu-chatlist__meta')!);
    assert.ok(!there('.pu-chatlist__naming'));
    tick(1000);
    pressTwice(word('Square cut'));
    assert.equal(naming().value, 'Square cut');
    assert.deepEqual(told(), ['open 2', 'open 2'], 'its first press opened it, where the list stays');
    keys('Esc');
    rightClick(row('Square cut'));
    act(() => line(WORDS.rename).click());
    act(() => mock.timers.tick(50));
    assert.equal(naming().value, 'Square cut');
  });

  it('is kept by a press on another chat, which opens after it; a press on its own row only keeps it', async () => {
    show();
    begin();
    await typeInto(naming(), 'Wide cut');
    pressOn(row('Calmer opening'));
    assert.deepEqual(told(), ['rename 2: Wide cut', 'open 1']);
    tick(1000);
    begin('Wide cut');
    await typeInto(naming(), 'Square cut');
    pressOn(row('Wide cut'));
    assert.deepEqual(told(), ['rename 2: Square cut']);
    assert.ok(!there('.pu-chatlist__naming'));
  });

  it('is kept, once, by whatever else takes the keyboard', async () => {
    show({}, (list) => h('div', null, h('input', { id: 'other' }), list));
    begin();
    await typeInto(naming(), 'Wide cut');
    act(() => q('#other').focus());
    tick(100);
    assert.deepEqual(told(), ['rename 2: Wide cut']);
    same(active(), q('#other'), 'which keeps it');
  });

  it('goes with its chat: nothing is told of one that is there no more, and the keyboard is in the search', async () => {
    show();
    begin();
    await typeInto(naming(), 'Wide cut');
    setChats((was) => was.filter((chat) => chat.id !== '2'));
    await act(async () => undefined);
    assert.ok(!there('.pu-chatlist__naming'));
    assert.deepEqual(told(), []);
  });

  it('is not typed where the application keeps none', () => {
    show({ without: ['onRename'] });
    go();
    keys('↓');
    assert.equal(keys('F2').defaultPrevented, false);
    pressTwice(word('Square cut'));
    assert.ok(!there('.pu-chatlist__naming'));
    assert.ok(!there('[data-act="rename"]'));
  });
});

describe('a chat pinned, or taken away', () => {
  it('is told by its button, which leaves the chat closed and the keyboard where it is', () => {
    show();
    go();
    pressOn(button('Square cut', 'pin'));
    assert.deepEqual(told(), ['pin 2']);
    assert.equal(names(), 'Square cut, Warmer light, Calmer opening, Words for the end');
    tick(1000);
    pressOn(button('Square cut', 'pin'));
    assert.deepEqual(told(), ['unpin 2']);
    tick(1000);
    pressOn(button('Square cut', 'delete'));
    assert.deepEqual(told(), ['delete 2']);
    same(active(), field());
  });

  it('is one chat for a quick second press of the same hand, though another has come under it', () => {
    show();
    pressOn(button('Calmer opening', 'delete'));
    assert.equal(names(), 'Warmer light, Square cut, Words for the end');
    pressOn(button('Square cut', 'delete'));
    assert.deepEqual(told(), ['delete 1']);
    tick(1000);
    pressOn(button('Square cut', 'delete'));
    assert.deepEqual(told(), ['delete 2']);
  });

  it('is taken away by ⌘ ⌫, one a press, and the next is in hand', () => {
    show();
    go();
    keys('↓', '↓', '⌘ ⌫');
    type(active(), KEYS['⌘ ⌫']!, { repeat: true });
    assert.deepEqual(told(), ['delete 1']);
    assert.equal(inHand(), 'Square cut');
    keys('End', '⌘ ⌫');
    assert.deepEqual(told(), ['delete 3']);
    assert.equal(inHand(), 'Square cut');
  });

  it('stays, in hand, where the application asks first', () => {
    show({ deaf: true });
    go();
    keys('↓', '↓', '⌘ ⌫');
    assert.deepEqual(told(), ['delete 1']);
    assert.equal(inHand(), 'Calmer opening');
  });

  it('is not by a press that began elsewhere on the row', () => {
    show();
    const at = button('Square cut', 'delete');
    fire(row('Square cut'), new dom.PointerEvent('pointerdown', { bubbles: true, pointerId: 1, pointerType: 'mouse', button: 0, buttons: 1 }));
    fire(at, new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
    assert.deepEqual(told(), ['open 2']);
  });

  it('with words in the search, ⌘ ⌫ is the text’s, whatever is in hand', async () => {
    show();
    go();
    await typeInto(field(), 'cut');
    keys('↓');
    assert.equal(keys('⌘ ⌫').defaultPrevented, false);
    assert.deepEqual(told(), []);
  });

  it('with none in hand, ⌘ ⌫ is the text’s', async () => {
    show();
    go();
    await typeInto(field(), 'cut');
    assert.equal(keys('⌘ ⌫').defaultPrevented, false);
    assert.deepEqual(told(), []);
  });

  it('has a button for what the application does and no other, each with its words and its key', async () => {
    const m = show({ without: ['onPin'] });
    assert.deepEqual([...row('Square cut').querySelectorAll<HTMLElement>('[data-act]')].map((el) => el.dataset['act']), ['rename', 'delete']);
    hover(button('Square cut', 'delete'));
    tick(1000);
    assert.match(q('[role="tooltip"], .pu-tooltip').textContent!, /^Delete/);
    m.unmount();
    show({ without: ['onPin', 'onRename', 'onDelete'] });
    assert.ok(!there('.pu-chatlist__acts'));
  });
});

describe('a chat’s menu', () => {
  it('has what can be done to it, one line each, then the application’s own', () => {
    show({ menu: (chat) => [{ id: 'copy', label: `Copy ${chat.id}`, onSelect: () => void heard.push(`copy ${chat.id}`) }] });
    assert.equal(rightClick(row('Square cut')).defaultPrevented, true);
    assert.deepEqual(lines(), [WORDS.rename, WORDS.pin, WORDS.delete, '—', 'Copy 2']);
    assert.ok(row('Square cut').hasAttribute('data-open'));
    act(() => line('Copy 2').click());
    act(() => mock.timers.tick(50));
    assert.deepEqual(told(), ['copy 2']);
    rightClick(row('Warmer light'));
    assert.equal(lines()[1], WORDS.unpin);
  });

  it('is opened by the keys on the one in hand, which is in hand when it closes', () => {
    show();
    go();
    keys('↓', '↓');
    assert.equal(keys('⇧ F10').defaultPrevented, true);
    assert.deepEqual(lines(), [WORDS.rename, WORDS.pin, WORDS.delete]);
    keys('Esc');
    act(() => mock.timers.tick(200));
    assert.equal(inHand(), 'Calmer opening');
    same(active(), field());
  });

  it('is never the browser’s, but in the search; with no chat in hand the keys are the search’s too', () => {
    show();
    for (const el of ['.pu-chatlist__label', '.pu-chatlist__new', '.pu-chatlist__body']) assert.equal(rightClick(q(el)).defaultPrevented, true, el);
    assert.equal(rightClick(field()).defaultPrevented, false);
    go();
    assert.equal(keys('⇧ F10').defaultPrevented, false);
    assert.deepEqual(lines(), []);
  });

  it('with nothing in it does not open, and neither does the browser’s', () => {
    show({ without: ['onPin', 'onRename', 'onDelete'] });
    assert.equal(rightClick(row('Square cut')).defaultPrevented, true);
    assert.deepEqual(lines(), []);
  });
});

describe('while they are still coming', () => {
  it('six still rows stand where they will be, and none is a chat', () => {
    show({ start: [], loading: true });
    assert.equal(all('.pu-chatlist__row[data-coming]').length, 6);
    assert.equal(rows().length, 0);
    assert.equal(q('[role="listbox"]').getAttribute('aria-busy'), 'true');
    assert.ok(!there('.pu-chatlist__none'));
    go();
    keys('↓', '↵');
    assert.deepEqual(told(), []);
  });

  it('those that are here already stay', () => {
    show({ loading: true });
    assert.equal(rows().length, 4);
    assert.ok(!there('[data-coming]'));
  });
});

describe('under a finger', () => {
  const tap = (el: Element): void => pressOn(el, { pointerType: 'touch' });

  it('a row has no buttons, and a tap opens it and raises no keyboard', () => {
    underAFinger();
    assert.ok(!there('.pu-chatlist__acts'));
    assert.ok(!there('.pu-chatlist__key'));
    tap(row('Square cut'));
    assert.deepEqual(told(), ['open 2']);
    assert.ok(active() !== field());
  });

  it('two quick taps on a name open it once and rename nothing', () => {
    underAFinger();
    const at = word('Square cut');
    tap(at);
    pressOn(at, { detail: 2, pointerType: 'touch' });
    fire(at, new dom.MouseEvent('dblclick', { bubbles: true, cancelable: true, detail: 2 }));
    assert.deepEqual(told(), ['open 2']);
    assert.ok(!there('.pu-chatlist__naming'));
  });

  it('a name kept leaves the keyboard down: it goes to the list and not to the search', async () => {
    underAFinger();
    go();
    keys('↓', 'F2');
    await typeInto(naming(), 'Cooler light');
    keys('↵');
    assert.deepEqual(told(), ['rename 4: Cooler light']);
    same(active(), body());
    // A keyboard of its own goes on from there.
    keys('↓');
    same(active(), field());
    assert.equal(inHand(), 'Calmer opening');
  });
});

describe('two thousand of them', () => {
  const MANY = Array.from({ length: 2000 }, (_, i): ChatSummary => ({ id: `${i}`, title: `Chat ${i}`, about: i % 7 ? 'Some' : 'Every seventh', group: i < 3 ? 'pinned' : i < 60 ? 'today' : 'week' }));

  it('are drawn in part, those in view and a few on either side, in their places among all', async () => {
    show({ start: MANY });
    await frame();
    // Ten rows of 40 in a box of 400, five more, and one of each group that is out of sight.
    assert.ok(rows().length <= 22, `${rows().length} rows`);
    const last = rows().at(-1)!;
    assert.deepEqual([last.getAttribute('aria-posinset'), last.getAttribute('aria-setsize')], ['61', '2000'], 'the group under them has the one that is measured');
    body().scrollTop = 40_000;
    fire(body(), new dom.Event('scroll'));
    await frame();
    assert.ok(rows().length <= 24, `${rows().length} rows`);
    assert.ok(there('.pu-chatlist__row[aria-posinset="1000"]'));
  });

  it('the one in hand is there wherever the list is scrolled, and End is the last of them all', async () => {
    show({ start: MANY });
    go();
    keys('↓', '↓', 'End');
    await frame();
    assert.equal(inHand(), 'Chat 1999');
    assert.equal(body().scrollTop, 3 * 26 + 2000 * 40 - VIEW);
    body().scrollTop = 0;
    fire(body(), new dom.Event('scroll'));
    await frame();
    assert.equal(inHand(), 'Chat 1999', 'a reader is told of a row that is there');
    keys('↑');
    await frame();
    assert.equal(inHand(), 'Chat 1998');
  });

  it('a group that has come up by a search has its rows', async () => {
    show({ start: MANY });
    go();
    await typeInto(field(), 'every seventh');
    await frame();
    assert.equal(rows()[0]!.getAttribute('aria-setsize'), String(MANY.filter((_, i) => i % 7 === 0).length));
    // One of the first group and nine of the second are over the third.
    assert.ok(there('.pu-chatlist__row[aria-posinset="11"]'), names());
    await typeInto(field(), 'chat 1999');
    await frame();
    assert.equal(names(), 'Chat 1999');
  });
});

describe('a page', () => {
  it('drawn in strict mode has one of everything, and nothing is left when it goes', async () => {
    const listening = watchListeners();
    const m = mount(h(StrictMode, null, h(App, {})));
    go();
    keys('↓', '↓', 'F2');
    await typeInto(naming(), 'Opening');
    keys('↵');
    keys('⌘ ⌫');
    assert.deepEqual(told(), ['rename 1: Opening', 'delete 1']);
    m.unmount();
    tick(2000);
    assert.equal(listening.live(), 0);
    listening.stop();
    assert.equal(said(), '');
  });
});
