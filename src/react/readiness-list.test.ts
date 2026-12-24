// The list of everything a piece needs: what each row says of itself, its order and how it is held under a hand, the keys,
// what can be done with what could not load, who has the keyboard as rows go, and what a long load costs it.
import { contextMenu, dom, key, pointer } from './dom.test-helper.ts';
import { cleanup, fire, focusByKeys, mount, press, type Mounted } from './render.test-helper.ts';
import { same } from './safe-assert.test-helper.ts';
import { afterEach, test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, Fragment, Profiler, StrictMode, useRef, useState, type JSX } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { MessagesProvider } from './messages-provider.ts';
import { ReadinessBadge } from './readiness-badge.ts';
import { ReadinessList, type ReadinessListProps } from './readiness-list.ts';
import { createReadiness, type Need, type Readiness } from './readiness-store.ts';
import { KINDS, need, pass, useLoadClock } from './readiness.test-helper.ts';
import { SECOND_MS } from './second-press.ts';

useLoadClock();
afterEach(cleanup);

/** Time passing, a drawing for each telling. */
const go = (ms: number): void => {
  for (let i = 0; i < ms; i += 10) act(() => pass(Math.min(10, ms - i)));
};
const tell = (store: Readiness, ...needs: (Partial<Need> & { id: string })[]): void => act(() => needs.forEach((n) => store.set(n)));

type More = Partial<Omit<ReadinessListProps, 'store'>> & { density?: string; start?: boolean };
/** A badge and its list, open unless said. */
function Piece(props: More & { store: Readiness }): JSX.Element {
  const { store, density, start = true, onClose, ...more } = props;
  const [open, setOpen] = useState(start);
  return h(
    'div',
    { 'data-density': density },
    h(ReadinessBadge, { store, open, onOpen: setOpen }),
    h('button', { id: 'after' }, 'Export'),
    h(ReadinessList, {
      store,
      kinds: KINDS,
      ...more,
      open,
      onClose: () => {
        onClose?.();
        setOpen(false);
      },
    }),
  );
}
const list = (m: Mounted): HTMLElement => m.find('.pu-readylist')!;
const rows = (m: Mounted): HTMLElement[] => m.all('.pu-readylist__row');
const idOf = (row: Element): string => row.closest<HTMLElement>('[data-id]')!.dataset.id!;
const order = (m: Mounted): string => rows(m).map(idOf).join(' ');
const row = (m: Mounted, id: string): HTMLElement => rows(m).find((el) => idOf(el) === id)!;
/** The button of a row that could not load, by its word. */
const act2 = (m: Mounted, id: string, word: string): HTMLButtonElement => Array.from(row(m, id).parentElement!.querySelectorAll<HTMLButtonElement>('button')).find((el) => el.textContent === word)!;
/** Who has the keyboard: a row by its id, the list, or anything else by its own. */
const has = (): string => {
  const el = dom.document.activeElement as HTMLElement | null;
  if (!el || el === dom.document.body) return 'nothing';
  const id = el.closest<HTMLElement>('[data-id]')?.dataset.id;
  return id ? `${id}${el.localName === 'button' ? ` ${el.textContent}` : ''}` : el.classList.contains('pu-readylist') ? 'list' : el.id || el.className;
};
const down = (name: string): void => act(() => key(dom.document.activeElement!, 'keydown', name));
/** A key pressed where the keyboard is: whether it was taken, so that the browser does nothing of its own with it. */
const taken = (name: string): boolean => {
  const event = new dom.KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true });
  fire(dom.document.activeElement!, event);
  return event.defaultPrevented;
};
const over = (m: Mounted, is: boolean): void => fire(m.find('.pu-readylist__rows')!, new dom.PointerEvent(is ? 'pointerover' : 'pointerout', { bubbles: true, pointerType: 'mouse', pointerId: 1, relatedTarget: dom.document.body }));
const FAILED = { state: 'failed', reason: 'The server did not answer' } as const;

test('by kind: what could not load first, then what is coming, what waits, what is here; each kind says how much of it is', () => {
  const store = createReadiness();
  tell(
    store,
    need('p1', { state: 'ready' }),
    need('f1', { kind: 'font', state: 'waiting' }),
    need('p2', { state: 'waiting' }),
    need('s1', { kind: 'sound', state: 'ready' }),
    need('p3', { state: 'preparing' }),
    need('p4', FAILED),
    need('x1', { kind: 'cloud shader', state: 'ready' }),
    need('f2', { kind: 'font', state: 'ready' }),
    need('p5'),
  );
  const m = mount(h(Piece, { store }));
  assert.equal(order(m), 'p4 p3 p5 p2 p1 f1 f2 s1 x1');
  assert.deepEqual(m.all('.pu-readylist__head').map((el) => Array.from(el.children, (part) => part.textContent).join(' ')), ['Pictures 1 of 5', 'Fonts 1 of 2', 'Sounds 1 of 1', 'cloud shader 1 of 1']);
  // Each group is called by its kind.
  const called = (within: string): string[] => m.all(within).map((el) => el.getAttribute('aria-labelledby')!.split(' ').map((id) => dom.document.getElementById(id)?.textContent ?? 'nothing').join(' '));
  for (const within of ['.pu-readylist__rows > [role="group"]', '.pu-readylist [role="list"]']) assert.deepEqual(called(within), ['Pictures', 'Fonts', 'Sounds', 'cloud shader']);
  assert.equal(m.all('.pu-readylist [role="list"]').length, 4);
  // How many there are of each, in the title: one is one.
  assert.equal(m.find('.pu-readylist__kinds')!.textContent, '2 Fonts · 5 Pictures · 1 Sound · 1 cloud shader');
  assert.equal(m.find('.pu-readylist__name')!.textContent, 'What this piece needs');
});

test('a row says what it is, where it is used, how large it is and how it goes, to the eye and to a reader', () => {
  const store = createReadiness();
  tell(
    store,
    need('a', { name: 'Harbour.jpg', usedIn: 'Scenes 3, 4', bytes: 2_400_000, got: 1_000_000 }),
    need('b', { name: 'Söhne', kind: 'font', state: 'ready', cached: true }),
    need('c', { state: 'ready', took: 1.23, bytes: 480_000 }),
    need('d', { state: 'ready' }),
    need('e', { state: 'waiting' }),
    need('f', { state: 'preparing', bytes: 900 }),
    need('g', { ...FAILED, name: 'Chorus.wav', kind: 'sound' }),
  );
  const m = mount(h(Piece, { store }));
  const said = (id: string): string | null => row(m, id).getAttribute('aria-label');
  assert.equal(said('a'), 'Harbour.jpg, Scenes 3, 4, 2.4 MB, Loading');
  assert.equal(said('b'), 'Söhne, On this device');
  assert.equal(said('c'), 'c.jpg, 0.5 MB, 1.2 s');
  assert.equal(said('d'), 'd.jpg, Ready');
  assert.equal(said('e'), 'e.jpg, Waiting');
  assert.equal(said('f'), 'f.jpg, 900 B, Getting ready');
  assert.equal(said('g'), 'Chorus.wav, Could not load');
  // Why, and what that means, under it: read with it.
  assert.equal(dom.document.getElementById(row(m, 'g').getAttribute('aria-describedby')!)!.textContent, 'The server did not answer. Its layer is left out.');
  tell(store, { id: 'g', state: 'failed', reason: 'Gone!' });
  go(200);
  assert.equal(m.find('.pu-readylist__reason')!.textContent, 'Gone! Its layer is left out.');
  tell(store, { id: 'g', reason: undefined as never });
  go(200);
  assert.equal(m.find('.pu-readylist__reason')!.textContent, 'No reason was given. Its layer is left out.');
  // The same is written in the row.
  const parts = (id: string) => ['called', 'used', 'size', 'state'].map((part) => row(m, id).querySelector(`.pu-readylist__${part}`)?.textContent ?? null);
  assert.deepEqual(parts('a'), ['Harbour.jpg', 'Scenes 3, 4', '2.4 MB', 'Loading']);
  assert.deepEqual(parts('b'), ['Söhne', null, '', 'On this device']);
  // A bar for what comes and what is made ready, that one whole; none for the rest.
  assert.deepEqual(m.all('.pu-readylist__bar').map((bar) => [bar.dataset.need, bar.dataset.whole ?? null]).sort(), [['a', null], ['f', 'true']]);
  // With no connection nothing is coming, and it says so instead of a bar that stands still.
  act(() => store.setOffline(true));
  go(200);
  assert.deepEqual([said('a'), said('e'), said('f'), said('g')], ['Harbour.jpg, Scenes 3, 4, 2.4 MB, Offline', 'e.jpg, Offline', 'f.jpg, 900 B, Getting ready', 'Chorus.wav, Could not load']);
  assert.deepEqual(m.all('.pu-readylist__bar').map((bar) => bar.dataset.need), ['f']);
});

test('a need’s own picture stands before it, else its kind’s icon', () => {
  const store = createReadiness();
  tell(store, need('a'), need('b', { kind: 'font' }));
  const Glyph = (): JSX.Element => h('svg', { className: 'glyph' });
  const m = mount(h(Piece, { store, kinds: { font: { name: 'Font', plural: 'Fonts', icon: Glyph, hue: 'text' as never }, picture: { name: 'Picture', plural: 'Pictures' } }, picture: (n) => (n.kind === 'picture' ? h('img', { alt: '' }) : null) }));
  assert.ok(row(m, 'a').querySelector('.pu-readylist__picture > img') !== null);
  assert.ok(row(m, 'b').querySelector('.pu-readylist__picture > .glyph') !== null);
  assert.equal(row(m, 'b').querySelector<HTMLElement>('.pu-readylist__picture')!.dataset.puKindHue, 'text');
});

test('a kind given anew, in another hue or with another icon, is drawn anew', () => {
  const store = createReadiness();
  tell(store, need('b', { kind: 'font' }));
  const icon = (name: string) => () => h('svg', { className: name });
  const [Old, New] = [icon('old'), icon('new')];
  const drawn = (m: Mounted): string => `${m.find('.pu-readylist__picture')!.dataset.puKindHue} ${m.find('.pu-readylist__picture > svg')!.getAttribute('class')}`;
  const tree = (hue: 1 | 2, of: () => JSX.Element) => h(ReadinessList, { store, anchor: { x: 0, y: 0 }, kinds: { font: { name: 'Font', plural: 'Fonts', icon: of, hue } } });
  const m = mount(tree(1, Old));
  assert.equal(drawn(m), '1 old');
  m.render(tree(2, Old));
  assert.equal(drawn(m), '2 old');
  m.render(tree(2, New));
  assert.equal(drawn(m), '2 new');
});

test('Try again and Replace: each once, told of its need; the row stays, drawn at once, and has the keyboard its button had', () => {
  const store = createReadiness();
  tell(store, need('a', FAILED), need('b', FAILED), need('c', { state: 'ready' }));
  const did: string[] = [];
  const m = mount(
    h(Piece, {
      store,
      onRetry: (id) => {
        did.push(`again ${id}`);
        store.set({ id, state: 'loading' });
      },
      onReplace: (id) => void did.push(`replace ${id}`),
    }),
  );
  assert.deepEqual([act2(m, 'a', 'Try again').getAttribute('aria-label'), act2(m, 'b', 'Replace…').getAttribute('aria-label')], ['Try again: a.jpg', 'Replace…: b.jpg']);
  const replace = act2(m, 'b', 'Replace…');
  focusByKeys(replace);
  press(replace);
  assert.deepEqual(did, ['replace b']);
  assert.equal(has(), 'b Replace…', 'it is still there, and keeps the keyboard');
  const again = act2(m, 'b', 'Try again');
  focusByKeys(again);
  press(again);
  assert.deepEqual(did, ['replace b', 'again b']);
  // With no time gone by: the row loads, its button has gone, and nothing has moved under the hand.
  assert.match(row(m, 'b').getAttribute('aria-label')!, /Loading/);
  assert.equal(has(), 'b');
  assert.equal(order(m), 'a b c');
});

test('a double press on Try again presses nothing that comes in its place, and a held ↵ asks once', () => {
  const store = createReadiness();
  tell(store, need('a', FAILED), need('b', FAILED));
  const did: string[] = [];
  const m = mount(h(Piece, { store, onPick: (id) => void did.push(`pick ${id}`), onRetry: (id) => void did.push(`again ${id}`) }));
  const click = (el: Element, detail: number): void => fire(el, new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail, clientX: 300, clientY: 80 }));
  click(act2(m, 'a', 'Try again'), 1);
  store.set({ id: 'a', state: 'loading' });
  click(row(m, 'b'), 2);
  assert.deepEqual(did, ['again a']);
  go(1000);
  click(row(m, 'b'), 1);
  assert.deepEqual(did, ['again a', 'pick b']);
  const again = act2(m, 'b', 'Try again');
  focusByKeys(again);
  for (const repeat of [false, true, true]) {
    const event = new dom.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true, repeat });
    fire(again, event);
    if (!event.defaultPrevented) act(() => again.click());
  }
  assert.deepEqual(did, ['again a', 'pick b', 'again b']);
});

test('one menu for what could not load, by a right click, by the keyboard and by a finger held: try again, replace, copy the reason', async () => {
  const store = createReadiness();
  tell(store, need('a', FAILED), need('b', { state: 'ready' }));
  const did: string[] = [];
  const m = mount(h(Piece, { store, onRetry: (id) => void did.push(`again ${id}`), onReplace: (id) => void did.push(`replace ${id}`) }));
  const lines = (): string[] => m.all('[role="menu"] [role="menuitem"]').map((el) => el.textContent ?? '');
  const line = (word: string): HTMLElement => m.all('[role="menu"] [role="menuitem"]').find((el) => el.textContent === word)!;
  const shut = (): void => {
    act(() => key(dom.document.activeElement!, 'keydown', 'Escape'));
    assert.deepEqual(lines(), []);
  };
  act(() => void contextMenu(row(m, 'a')));
  assert.deepEqual(lines(), ['Try again', 'Replace…', 'Copy the reason']);
  assert.equal(m.all('[role="menu"] [role="separator"]').length, 1);
  press(line('Try again'));
  assert.deepEqual([did, lines()], [['again a'], []]);
  focusByKeys(row(m, 'a'));
  act(() => key(row(m, 'a'), 'keydown', 'F10', { shiftKey: true }));
  assert.deepEqual(lines(), ['Try again', 'Replace…', 'Copy the reason']);
  press(line('Replace…'));
  assert.deepEqual(did, ['again a', 'replace a']);
  act(() => key(row(m, 'a'), 'keydown', 'ContextMenu'));
  assert.equal(lines().length, 3);
  shut();
  assert.equal(has(), 'a');
  // Held by a finger, on what is written under it as well.
  const why = m.find('.pu-readylist__reason')!;
  act(() => pointer(why, 'pointerdown', 40, { pointerType: 'touch' }));
  go(700);
  assert.deepEqual(lines(), ['Try again', 'Replace…', 'Copy the reason']);
  act(() => pointer(why, 'pointerup', 40, { pointerType: 'touch', buttons: 0 }));
  shut();
  // What it cannot do has no line; what is here has no menu, nor the browser's.
  m.unmount();
  const read = mount(h(Piece, { store }));
  act(() => void contextMenu(row(read, 'a')));
  assert.deepEqual([lines(), read.all('[role="menu"] [role="separator"]').length], [['Copy the reason'], 0]);
  shut();
  const native = contextMenuOf(row(read, 'b'));
  assert.deepEqual([lines(), native.defaultPrevented], [[], true]);
});
const contextMenuOf = (el: Element): MouseEvent => {
  let event: MouseEvent;
  act(() => void (event = contextMenu(el)));
  return event!;
};

test('the reason is copied with the name of what it is of', async () => {
  const store = createReadiness();
  tell(store, need('a', { ...FAILED, name: 'Chorus.wav' }));
  const copied: string[] = [];
  const board = Object.getOwnPropertyDescriptor(dom.navigator, 'clipboard');
  Object.defineProperty(dom.navigator, 'clipboard', { configurable: true, value: { writeText: (words: string) => (copied.push(words), Promise.resolve()) } });
  try {
    const m = mount(h(Piece, { store }));
    act(() => void contextMenu(row(m, 'a')));
    await act(async () => press(m.all('[role="menuitem"]').at(-1)!));
    assert.deepEqual(copied, ['Chorus.wav: The server did not answer']);
  } finally {
    if (board) Object.defineProperty(dom.navigator, 'clipboard', board);
  }
});

test('one tab stop: ↑ and ↓ go from row to row through every kind, Home and End to the ends, and stop there', () => {
  const store = createReadiness();
  tell(store, need('a', FAILED), need('b', { state: 'ready' }), need('c', { kind: 'font', state: 'ready' }));
  const m = mount(h(Piece, { store, onRetry: () => {} }));
  const stops = (): string => rows(m).filter((el) => el.tabIndex === 0).map(idOf).join();
  assert.equal(has(), 'list', 'it has the keyboard as it opens, and no row does');
  assert.equal(stops(), 'a');
  assert.equal(act2(m, 'a', 'Try again').tabIndex, 0);
  down('ArrowDown');
  assert.equal(has(), 'a');
  down('ArrowDown');
  assert.equal(has(), 'b');
  assert.deepEqual([stops(), act2(m, 'a', 'Try again').tabIndex], ['b', -1], 'the buttons of a row not in hand are passed over');
  down('ArrowDown');
  assert.deepEqual([taken('ArrowDown'), has()], [true, 'c'], 'at the end it stays, and nothing behind it scrolls');
  assert.equal(taken('PageDown'), false, 'what is no key of its own is the browser’s');
  down('Home');
  assert.equal(has(), 'a');
  assert.deepEqual([taken('ArrowUp'), has()], [true, 'a']);
  down('End');
  assert.equal(has(), 'c');
  // From a row's button as from the row.
  focusByKeys(act2(m, 'a', 'Try again'));
  down('ArrowDown');
  assert.equal(has(), 'b');
  // From the list itself ↑ goes to the last.
  focusByKeys(list(m));
  down('ArrowUp');
  assert.equal(has(), 'c');
  // Keys held with others are not its own.
  act(() => key(row(m, 'c'), 'keydown', 'ArrowUp', { metaKey: true }));
  assert.equal(has(), 'c');
});

test('a row pressed, by the hand or by ↵ and Space, is chosen; without onPick it is only read', () => {
  const store = createReadiness();
  tell(store, need('a', { state: 'ready' }));
  const picked: string[] = [];
  const m = mount(h(Piece, { store, onPick: (id) => void picked.push(id) }));
  assert.equal(row(m, 'a').getAttribute('role'), 'button');
  press(row(m, 'a'));
  focusByKeys(row(m, 'a'));
  const outside: string[] = [];
  const hear = (event: KeyboardEvent): void => void outside.push(event.key);
  dom.addEventListener('keydown', hear);
  assert.deepEqual([taken('Enter'), taken(' ')], [true, true]);
  act(() => key(row(m, 'a'), 'keydown', 'Enter', { repeat: true }));
  assert.deepEqual([picked, outside], [['a', 'a', 'a'], []]);
  m.unmount();
  // Only read, it has no keys to take: Space scrolls the list as a browser does, and the application may hear it.
  const read = mount(h(Piece, { store }));
  assert.deepEqual([row(read, 'a').getAttribute('role'), row(read, 'a').dataset.picks ?? null], ['group', null]);
  press(row(read, 'a'));
  focusByKeys(row(read, 'a'));
  assert.deepEqual([taken('Enter'), taken(' ')], [false, false]);
  dom.removeEventListener('keydown', hear);
  assert.deepEqual([picked.length, outside], [3, ['Enter', ' ']]);
});

test('nothing moves under a hand: the order is held while the pointer is over the rows or the keyboard on one, and made anew after', () => {
  const store = createReadiness();
  tell(store, need('a'), need('b', { state: 'waiting' }), need('c', { state: 'waiting' }));
  const m = mount(h(Piece, { store }));
  assert.equal(order(m), 'a b c');
  over(m, true);
  tell(store, { id: 'a', state: 'ready' }, { id: 'c', state: 'failed' }, need('d', { state: 'failed' }));
  go(200);
  assert.equal(order(m), 'a b c d', 'what is new comes last');
  over(m, false);
  assert.equal(order(m), 'c d b a');
  focusByKeys(row(m, 'b'));
  tell(store, { id: 'b', state: 'ready' }, { id: 'a', state: 'loading' });
  go(200);
  assert.equal(order(m), 'c d b a');
  act(() => m.find('#after')!.focus());
  assert.equal(order(m), 'c d a b');
});

/** Lays the rows out as a browser would, from 100 px down: 31 px each, and 32 more under one that could not load. */
function laid(t: TestContext, m: Mounted, room: number): { box: HTMLElement; top(id: string): number; at(y: number): HTMLElement } {
  const box = m.find('.pu-readylist__rows')!;
  box.style.overflowY = 'auto';
  const items = (): HTMLElement[] => m.all('.pu-readylist__item');
  const tall = (some: HTMLElement[]): number => some.reduce((sum, el) => sum + (el.querySelector('.pu-readylist__why') ? 63 : 31), 0);
  let scrolled = 0;
  const within = (to: number): number => Math.max(0, Math.min(to, tall(items()) - room));
  Object.defineProperties(box, {
    clientHeight: { get: () => room },
    scrollHeight: { get: () => tall(items()) },
    scrollTop: { get: () => (scrolled = within(scrolled)), set: (to: number) => void (scrolled = within(to)) },
  });
  const had = dom.HTMLElement.prototype.getBoundingClientRect;
  t.mock.method(dom.HTMLElement.prototype, 'getBoundingClientRect', function (this: HTMLElement) {
    if (!this.classList.contains('pu-readylist__item')) return had.call(this as never);
    const top = 100 - box.scrollTop + tall(items().slice(0, items().indexOf(this)));
    return { top, bottom: top + tall([this]), height: tall([this]) } as DOMRect;
  });
  const stands = (el: HTMLElement): DOMRect => el.getBoundingClientRect();
  return {
    box,
    top: (id) => stands(row(m, id).parentElement!).top,
    // What a press at a height of the page lands on: a row, or the first button under one that could not load.
    at: (y) => {
      const item = items().find((el) => y >= stands(el).top && y < stands(el).bottom)!;
      return (y >= stands(item).top + 31 && item.querySelector<HTMLElement>('button')) || item.querySelector<HTMLElement>('.pu-readylist__row')!;
    },
  };
}

test('a finger that scrolls the rows is a hand over them until a moment after it lifts, whatever becomes of the row it came down on', () => {
  const store = createReadiness();
  tell(store, need('a'), need('b'), need('c'));
  const m = mount(h(Piece, { store, density: 'touch' }));
  const touch = (at: EventTarget, type: string): void => fire(at as Element, Object.assign(new dom.Event(type, { bubbles: true, cancelable: true }), { targetTouches: [] }));
  const on = row(m, 'a');
  touch(on, 'touchstart');
  // The browser scrolls by it from here on, and its pointer has left.
  for (const type of ['pointercancel', 'pointerout']) fire(on, new dom.PointerEvent(type, { bubbles: true, pointerType: 'touch', pointerId: 2, relatedTarget: dom.document.body }));
  tell(store, { id: 'a', state: 'ready' });
  go(200);
  assert.equal(order(m), 'a b c');
  touch(on, 'touchend');
  go(300);
  assert.equal(order(m), 'a b c', 'what a browser presses as a finger lifts is what stood under it');
  go(100);
  assert.equal(order(m), 'b c a');
  // The row it came down on fails meanwhile, and is drawn as another part.
  const gone = row(m, 'b');
  touch(gone, 'touchstart');
  tell(store, { id: 'b', ...FAILED });
  go(200);
  assert.ok(!gone.isConnected);
  tell(store, { id: 'b', state: 'waiting' });
  go(200);
  assert.equal(order(m), 'b c a');
  touch(gone, 'touchend');
  go(400);
  assert.equal(order(m), 'c b a');
});

test('the row under the pointer stays where it is as one over it could not load and says why, comes, or is taken out', (t) => {
  const store = createReadiness();
  tell(store, ...Array.from({ length: 20 }, (_, i) => need(`n${i}`)), need('f', { kind: 'font' }));
  const m = mount(h(Piece, { store }));
  const { box, top } = laid(t, m, 400);
  box.scrollTop = 40;
  const at = top('n8');
  act(() => pointer(row(m, 'n8'), 'pointerover', 50, { y: at + 5, buttons: 0 }));
  const after = (...needs: (Partial<Need> & { id: string })[]): number[] => {
    tell(store, ...needs);
    go(200);
    return [top('n8'), box.scrollTop];
  };
  assert.deepEqual(after({ id: 'n2', ...FAILED }), [at, 72]);
  act(() => store.remove('n3'));
  assert.deepEqual(after(), [at, 41]);
  // It stands in the second kind: what comes to the first is over it.
  assert.equal(order(m).startsWith('f n0'), true);
  assert.deepEqual(after(need('g', { kind: 'font' })), [at, 72]);
  assert.deepEqual(after({ id: 'n12', ...FAILED }), [at, 72], 'what is under it moves nothing');
  over(m, false);
  assert.equal(order(m).startsWith('n2 n12 n0'), true, 'and all are in order once it has gone');
});

test('a tap or a click takes the row, and the button, that it began on: none that has come under it since', (t) => {
  for (const pointerType of ['touch', 'mouse']) {
    const store = createReadiness();
    tell(store, need('g', { kind: 'font', ...FAILED }), need('h', { kind: 'font' }), need('f0', FAILED), need('f1', FAILED), need('f2', FAILED), need('f3'), need('f4'));
    const did: string[] = [];
    const m = mount(h(Piece, { store, onPick: (id) => void did.push(id), onRetry: (id) => void did.push(`again ${id}`) }));
    const { at, top } = laid(t, m, 1000);
    const press = (y: number, meanwhile: () => void): string => {
      did.length = 0;
      act(() => pointer(at(y), 'pointerdown', 50, { y, pointerType }));
      act(meanwhile);
      go(200);
      fire(at(y), new dom.PointerEvent('click', { bubbles: true, cancelable: true, detail: 1, pointerType, clientX: 50, clientY: y }));
      return did.join();
    };
    // On the second's Try again, as the one over it begins to load: under the hand there is the third's.
    const again = top('f1') + 40;
    assert.equal(at(again).getAttribute('aria-label'), 'Try again: f1.jpg');
    assert.equal(press(again, () => store.set({ id: 'f0', state: 'loading' })), '');
    assert.equal(at(again).getAttribute('aria-label'), 'Try again: f2.jpg');
    // On what is written under the second, as it begins to load itself, and has nothing under it.
    assert.equal(press(top('f1') + 40, () => store.set({ id: 'f1', state: 'loading' })), '');
    // With nothing that changes, what it is on.
    const on = top('f3') + 5;
    assert.equal(press(on, () => {}), 'f3');
    const third = top('f2') + 40;
    assert.equal(press(third, () => {}), 'again f2');
    // The same, and no double press, as one over it comes to say why it could not load: under the hand is the line of its own row.
    go(SECOND_MS);
    assert.equal(press(third, () => store.set({ id: 'h', ...FAILED })), '');
    assert.ok(at(third) === row(m, 'f2'));
    m.unmount();
    t.mock.restoreAll();
  }
});

test('a row that leaves with the keyboard on it gives it to the one in its place, the next, else the one before, else the list', () => {
  const store = createReadiness();
  tell(store, need('a', { state: 'ready' }), need('b', { state: 'ready' }), need('c', FAILED), need('d', { kind: 'font', state: 'ready' }));
  const m = mount(h(Piece, { store, onReplace: () => {} }));
  assert.equal(order(m), 'c a b d');
  const drop = (id: string): void => {
    act(() => store.remove(id));
    go(200);
  };
  focusByKeys(act2(m, 'c', 'Replace…'));
  drop('c');
  assert.equal(has(), 'a');
  drop('b');
  assert.equal(has(), 'a', 'another one that leaves takes nothing');
  drop('a');
  assert.equal(has(), 'd', 'on into the next kind');
  tell(store, need('e', { kind: 'font', state: 'waiting' }));
  go(200);
  assert.equal(order(m), 'd e', 'held under the keyboard');
  focusByKeys(row(m, 'e'));
  drop('e');
  assert.equal(has(), 'd');
  drop('d');
  assert.equal(has(), 'list');
  assert.equal(m.find('.pu-readylist__foot')!.textContent, 'Everything is here');
  // The last of three gives it to the one before it, not to the first.
  tell(store, need('x', { state: 'ready' }), need('y', { state: 'ready' }), need('z', { state: 'ready' }));
  go(200);
  focusByKeys(row(m, 'z'));
  drop('z');
  assert.equal(has(), 'y');
  // One that leaves when the keyboard has gone elsewhere takes nothing, and ⇥ still comes to a row.
  act(() => m.find('#after')!.focus());
  drop('y');
  assert.deepEqual([has(), rows(m).filter((el) => el.tabIndex === 0).map(idOf)], ['after', ['x']]);
});

test('a menu whose row has gone gives the keyboard to the row in its place', () => {
  const store = createReadiness();
  tell(store, need('a', FAILED), need('b', FAILED), need('c', FAILED));
  const m = mount(h(Piece, { store, onReplace: () => {} }));
  focusByKeys(row(m, 'b'));
  act(() => key(row(m, 'b'), 'keydown', 'F10', { shiftKey: true }));
  assert.equal(m.all('[role="menu"]').length, 1);
  act(() => store.remove('b'));
  go(400);
  assert.equal(m.all('[role="menu"]').length, 0);
  assert.equal(has(), 'c');
  // In its place as the rows stand when it leaves, not as they stood when its menu was opened.
  tell(store, need('d', FAILED), need('e', FAILED));
  go(200);
  assert.equal(order(m), 'a c d e');
  act(() => key(row(m, 'c'), 'keydown', 'F10', { shiftKey: true }));
  tell(store, { id: 'd', state: 'ready' });
  go(200);
  assert.equal(order(m), 'a c e d');
  act(() => store.remove('c'));
  go(400);
  assert.equal(has(), 'e');
  tell(store, need('c', FAILED), { id: 'd', state: 'failed' });
  act(() => m.find('#after')!.focus());
  go(200);
  focusByKeys(row(m, 'c'));
  // One that loads again keeps its row, and has the keyboard itself.
  act(() => key(row(m, 'c'), 'keydown', 'F10', { shiftKey: true }));
  tell(store, { id: 'c', state: 'loading' });
  go(400);
  assert.deepEqual([m.all('[role="menu"]').length, has()], [0, 'c']);
});

test('narrowed to the consumer’s part, it lists and counts that alone', () => {
  const store = createReadiness();
  tell(store, need('a', { bytes: 1_000_000, got: 500_000 }), need('b', { bytes: 3_000_000, state: 'ready' }), need('c', { bytes: 2_000_000, state: 'waiting' }));
  const m = mount(h(Piece, { store, part: { label: 'This scene', ids: ['b', 'a'] } }));
  go(1000);
  const foot = (): string => m.find('.pu-readylist__foot')!.textContent!;
  const choices = m.all('.pu-readylist__part [role="radio"]');
  assert.deepEqual(choices.map((el) => el.textContent), ['Everything', 'This scene']);
  assert.equal(order(m), 'a c b');
  assert.match(foot(), /^3\.5 MB of 6\.0 MB/);
  press(choices[1]!);
  assert.equal(order(m), 'a b');
  assert.equal(foot(), '3.5 MB of 4.0 MB', 'the time left is of everything, and is not said here');
  press(m.all('.pu-readylist__part [role="radio"]')[0]!);
  assert.equal(order(m), 'a c b');
  // The arrows of the choice are its own.
  focusByKeys(m.all('.pu-readylist__part [role="radio"]')[0]!);
  down('ArrowDown');
  assert.ok(m.find('.pu-readylist__part')!.contains(dom.document.activeElement));
});

test('its foot: how much has come and how long is left, then that everything is here', () => {
  const store = createReadiness();
  const m = mount(h(Piece, { store }));
  const foot = (): string => m.find('.pu-readylist__foot')!.textContent!;
  tell(store, need('a', { bytes: 10_000_000, got: 0 }));
  go(1000);
  tell(store, { id: 'a', got: 1_000_000 });
  go(200);
  assert.match(foot(), /^1\.0 MB of 10\.0 MB · about (9|10|11) s left$/);
  act(() => store.setOffline(true));
  go(200);
  assert.equal(foot(), '1.0 MB of 10.0 MB · Offline');
  act(() => store.setOffline(false));
  tell(store, { id: 'a', state: 'ready' });
  go(800);
  assert.equal(foot(), 'Everything is here · 10.0 MB');
});

test('Esc closes it and the badge has the keyboard; a press outside closes it and leaves the keyboard where it went', () => {
  const store = createReadiness();
  tell(store, need('a', FAILED));
  let closed = 0;
  const m = mount(h(Piece, { store, start: false, onClose: () => void (closed += 1) }));
  press(m.find('.pu-readybadge__button')!);
  down('Escape');
  assert.deepEqual([m.find('.pu-readylist') === null, closed], [true, 1]);
  same(dom.document.activeElement, m.find('.pu-readybadge__button'));
  go(500);
  press(m.find('.pu-readybadge__button')!);
  assert.ok(m.find('.pu-readylist') !== null);
  act(() => m.find('#after')!.focus());
  press(m.find('#after')!);
  assert.deepEqual([m.find('.pu-readylist') === null, closed], [true, 2]);
  assert.equal(has(), 'after');
});

test('under a finger it is a sheet, with its title in the sheet’s head', () => {
  const store = createReadiness();
  tell(store, need('a', FAILED));
  const m = mount(h(Piece, { store, density: 'touch' }));
  assert.ok(m.find('.pu-sheet .pu-readylist') !== null);
  assert.ok(m.find('.pu-popover') === null);
  assert.match(m.find('.pu-sheet')!.textContent!, /What this piece needs/);
});

test('in its sheet, whose foot stands over the rows, the row that the keyboard goes to is brought clear of it', () => {
  const store = createReadiness();
  tell(store, ...Array.from({ length: 20 }, (_, i) => need(`n${i}`)));
  const m = mount(h(Piece, { store, density: 'touch' }));
  // As a browser lays it out: a body of 500 px that scrolls, rows of 50 from 40 down, and a foot over its last 60.
  const body = m.find('.pu-sheet__body')!;
  body.style.overflowY = 'auto';
  Object.defineProperties(body, { clientHeight: { value: 500 }, scrollHeight: { value: 1100 } });
  const from = 100;
  const stand = (el: Element, at: () => number, tall: number): void => void Object.assign(el, { getBoundingClientRect: () => ({ top: at(), bottom: at() + tall, height: tall }) });
  stand(body, () => from, 500);
  rows(m).forEach((el, i) => stand(el, () => from + 40 + i * 50 - body.scrollTop, 50));
  stand(m.find('.pu-readylist__foot')!, () => from + 440, 60);
  const scrolled = (name: string): number => {
    down(name);
    return body.scrollTop;
  };
  const went = Array.from({ length: 10 }, () => scrolled('ArrowDown'));
  // The eighth ends at the foot's top, and each one after it a row further down.
  assert.deepEqual(went, [0, 0, 0, 0, 0, 0, 0, 0, 50, 100]);
  assert.equal(scrolled('End'), 40 + 20 * 50 - 440);
  // Going up nothing is over the rows.
  assert.equal(scrolled('ArrowUp'), 600);
  assert.equal(scrolled('Home'), 40);
});

test('without a badge it stands under what it is given; with neither, that is said, once', () => {
  const store = createReadiness();
  tell(store, need('a'));
  const warned: string[] = [];
  const said = console.warn;
  const error = console.error;
  console.warn = (...words: unknown[]) => void warned.push(words.join(' '));
  console.error = (...words: unknown[]) => void warned.push(words.join(' '));
  try {
    const Own = (): JSX.Element => {
      const at = useRef<HTMLButtonElement | null>(null);
      return h(Fragment, null, h('button', { ref: at, id: 'own' }), h(ReadinessList, { store, kinds: KINDS, anchor: at }));
    };
    const own = mount(h(Own));
    assert.ok(list(own) !== null);
    assert.deepEqual(warned, []);
    own.unmount();
    // Given one, it stands there and not under its badge: here where a finger is, so it is a sheet.
    const Both = (): JSX.Element => {
      const at = useRef<HTMLButtonElement | null>(null);
      return h(Fragment, null, h(ReadinessBadge, { store, open: true, onOpen: () => {} }), h('p', { 'data-density': 'touch' }, h('button', { ref: at })), h(ReadinessList, { store, kinds: KINDS, anchor: at }));
    };
    const both = mount(h(Both));
    assert.ok(both.find('.pu-sheet .pu-readylist') !== null);
    both.unmount();
    // Of two badges of one store, the one in a phone's bar is the one that opened it.
    const Two = (): JSX.Element => h(Fragment, null, h(ReadinessBadge, { store, open: false, onOpen: () => {} }), h('p', { 'data-density': 'touch' }, h(ReadinessBadge, { store, open: true, onOpen: () => {} })), h(ReadinessList, { store, kinds: KINDS }));
    const two = mount(h(Two));
    assert.ok(two.find('.pu-sheet .pu-readylist') !== null);
    two.unmount();
    const none = mount(h(ReadinessList, { store, kinds: KINDS }));
    none.render(h(ReadinessList, { store, kinds: KINDS, label: 'Needs' }));
    assert.equal(warned.length, 1);
    assert.match(warned[0]!, /ReadinessBadge/);
  } finally {
    console.warn = said;
    console.error = error;
  }
});

test('its words are the consumer’s where they are given', () => {
  const store = createReadiness();
  tell(store, need('a', { state: 'failed' }));
  const m = mount(h(MessagesProvider, { messages: { feedback: { tryAgain: 'Encore', couldNotLoad: 'Absente' } } } as never, h(Piece, { store, onRetry: () => {}, label: 'Médias' })));
  assert.equal(row(m, 'a').getAttribute('aria-label'), 'a.jpg, Absente');
  assert.ok(act2(m, 'a', 'Encore') !== undefined);
  assert.equal(m.find('.pu-readylist__name')!.textContent, 'Médias');
  assert.equal(list(m).getAttribute('aria-label'), 'Médias');
});

test('1,289 things told of in a second are a few drawings, each of the rows that have changed; the bars fill on the page', async () => {
  const store = createReadiness();
  const all = 1289;
  // Half of them of a kind the list was not given, which is called by its key.
  tell(store, ...Array.from({ length: all }, (_, i) => need(`n${i}`, { state: 'waiting', bytes: 1000, ...(i % 2 && { kind: 'shader' }) })));
  let lists = 0;
  let pictures = 0;
  const m = mount(
    h(
      Profiler,
      { id: 'list', onRender: () => void (lists += 1) },
      h(ReadinessList, { store, kinds: KINDS, anchor: { x: 0, y: 0 }, picture: count }),
    ),
  );
  function count(): null {
    pictures += 1;
    return null;
  }
  assert.equal(rows(m).length, all);
  lists = 0;
  pictures = 0;
  for (let i = 0; i < 500; i += 1) {
    tell(store, { id: `n${i}`, state: 'ready' });
    act(() => pass(2));
  }
  go(200);
  assert.ok(lists >= 4 && lists <= 9, `${lists} drawings`);
  // Beside those, at each drawing the row that ⇥ comes to and the one it came to before.
  assert.ok(pictures <= 500 + 2 * lists, `${pictures} rows drawn for 500 that changed`);
  tell(store, { id: 'n600', state: 'loading' });
  go(200);
  lists = 0;
  const bar = m.find('.pu-readylist__bar')!;
  assert.equal(bar.style.getPropertyValue('--pu-ready-p'), '0.000');
  tell(store, { id: 'n600', got: 250 });
  await act(async () => void (await new Promise((done) => dom.requestAnimationFrame(done))));
  assert.deepEqual([bar.style.getPropertyValue('--pu-ready-p'), lists], ['0.250', 0]);
  // Told of, the row whose bar alone has moved is not drawn again.
  pictures = 0;
  go(200);
  assert.equal(pictures, 0);
});

test('two things of one name, and ids that are no names, are two rows', () => {
  const store = createReadiness();
  tell(store, need('a"]', { name: 'Same.jpg', state: 'ready' }), need('a b', { name: 'Same.jpg', state: 'ready' }), need('', { name: 'Same.jpg', state: 'ready' }));
  const m = mount(h(Piece, { store }));
  down('ArrowDown');
  down('ArrowDown');
  assert.equal(has(), 'a b');
  down('ArrowDown');
  same(dom.document.activeElement, rows(m)[2]!);
});

test('closed, a server draws the page with it, and the page takes it over and opens it with nothing said', async () => {
  const store = createReadiness();
  tell(store, need('a', FAILED), need('b'), need('c', { state: 'ready' }));
  const tree = (open: boolean) => h(StrictMode, null, h(ReadinessBadge, { store, open, onOpen: () => {} }), h(ReadinessList, { store, kinds: KINDS, open }));
  const host = dom.document.createElement('div');
  host.innerHTML = renderToString(tree(false));
  dom.document.body.append(host);
  const faults: string[] = [];
  const said = console.error;
  console.error = (...words: unknown[]) => void faults.push(words.map(String).join(' '));
  try {
    let root: ReturnType<typeof hydrateRoot> | undefined;
    await act(async () => {
      root = hydrateRoot(host, tree(false), { onRecoverableError: (e) => faults.push(String(e)) });
    });
    act(() => root!.render(tree(true)));
    assert.deepEqual(faults, []);
    assert.equal(dom.document.querySelectorAll('.pu-readylist__row').length, 3);
    act(() => root!.unmount());
    assert.equal(dom.document.querySelectorAll('.pu-readylist').length, 0);
  } finally {
    console.error = said;
    host.remove();
  }
});

test('what is left out is said in its kind’s own words', () => {
  const store = createReadiness();
  tell(store, need('s', { kind: 'sound', state: 'failed', reason: 'Gone!' }), need('f', { kind: 'font', state: 'failed', reason: 'Gone!' }));
  const m = mount(h(Piece, { store, kinds: { ...KINDS, sound: { ...KINDS['sound']!, leftOut: 'The film plays without it.' } } }));
  assert.deepEqual(m.all('.pu-readylist__reason').map((one) => one.textContent).sort(), ['Gone! Its layer is left out.', 'Gone! The film plays without it.']);
});
