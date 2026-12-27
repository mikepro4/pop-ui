// Palette: the consumer's named colours as one listbox, and what a reader hears of each; one in hand by a press and by the
// keys; renamed in place, recoloured in a picker, put in order by a drag or the keys, added and deleted, each act one
// commit of the whole palette and one undo, whatever the application's store does with it; the question before a colour in
// use goes; what follows a colour is redrawn by the palette's commit alone; and where the keyboard is when what it was on
// has gone.
import { dom, implicitCapture, pointer } from './dom.test-helper.ts';
import { cleanup, fire, hover, mount, press, rightClick, type Mounted } from './render.test-helper.ts';
import { frame, runFrame, useTestClock } from './clock.test-helper.ts';
import { CONSUMERS, equalData, holds, inHold, judge, judgeTwo, newProbe, settle, typeInto, useConsumer, within, type Consumer, type Probe } from './consumers.test-helper.ts';
import { same } from './safe-assert.test-helper.ts';
import { watchSettling } from './settling.test-helper.ts';
import { afterEach, beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, Fragment, StrictMode, useState, type ReactNode } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { resolveStops, stopsToCSS, type ColourStop } from '../colour/stops.ts';
import { ColourValue } from './colour-value.ts';
import { HOLD_MOST, HoldCommits } from './commit-hold.ts';
import { ContextMenuProvider, defineMenus } from './context-menu.ts';
import { rememberOpener, returnFocus } from './focus.ts';
import type { MenuEntry } from './menu-lines.ts';
import { MessagesProvider } from './messages-provider.ts';
import { Palette, type PaletteProps } from './palette.ts';
import { letGo, PaletteProvider, resolveColour, usePalette, type LinkedColour, type PaletteColour } from './palette-context.ts';
import { PALETTE_MESSAGES as WORDS } from './palette-messages.ts';
import { Stops } from './stops.ts';
import { Swatch } from './swatch.ts';
import type { Commit } from './types.ts';
import { CLICK_WAIT } from './typing.ts';
import { useHistory, type History } from './use-history.ts';
import { useLongPress } from './use-long-press.ts';

type Colours = readonly PaletteColour[];
const COLOURS: Colours = [
  { id: 'a', name: 'Sky', value: '#3cb4c8' },
  { id: 'b', name: 'Wheat', value: '#e8d5b0' },
  { id: 'c', name: 'Navy', value: '#1a1a2e' },
  { id: 'd', name: 'Brick', value: '#ff6f5e' },
];
const GROUPS = [{ id: 'x', name: 'Grounds' }, { id: 'y', name: 'Accents' }, { id: 'z', name: 'Spare' }];
const GROUPED: Colours = COLOURS.map((colour, i) => ({ ...colour, group: i === 0 || i === 3 ? 'y' : 'x' }));

/** What is drawn in the list, one under the other from its top, which stands 100 px down the window and `across` from its
 *  left: a head is 24 px tall, all else 28. A page drawn at `scale` of its size has the same rows at another place. */
const TOP = 100;
let scale = 1;
let across = 0;
/** What scrolls the list, where it is given one: 240 px wide and as tall as is asked, from the list's own top. */
let scroller: HTMLElement | null = null;
const scrolled = (tall: number, box = root().parentElement!): HTMLElement => {
  Object.defineProperties(box, { clientHeight: { configurable: true, value: tall }, scrollHeight: { configurable: true, get: () => rows().length * 28 } });
  box.style.overflowY = 'auto';
  box.getBoundingClientRect = () => ({ left: 0, x: 0, top: TOP, y: TOP, width: 240 * scale, height: tall * scale, right: 240 * scale, bottom: TOP + tall * scale, toJSON() {} }) as DOMRect;
  return (scroller = box);
};
let undoLayout: () => void = () => undefined;
function layRows(): void {
  const proto = dom.HTMLElement.prototype;
  const had = ['offsetTop', 'offsetHeight', 'getBoundingClientRect'].map((name) => [name, Object.getOwnPropertyDescriptor(proto, name)] as const);
  const rect = proto.getBoundingClientRect;
  const tall = (el: Element): number => (el.classList.contains('pu-palette__head') ? 24 : 28);
  const laid = (el: Element): { top: number; height: number } | null => {
    const parts = [...dom.document.querySelectorAll('.pu-palette__head, .pu-palette__row, .pu-palette__none')];
    const high = (some: readonly Element[]): number => some.reduce((sum, one) => sum + tall(one), 0);
    if (el.classList.contains('pu-palette__list')) return { top: 0, height: high(parts) };
    const at = parts.indexOf(el);
    return at < 0 ? null : { top: high(parts.slice(0, at)), height: tall(el) };
  };
  Object.defineProperty(proto, 'offsetTop', { configurable: true, get(this: HTMLElement) { return laid(this)?.top ?? 0; } });
  Object.defineProperty(proto, 'offsetHeight', { configurable: true, get(this: HTMLElement) { return laid(this)?.height ?? 0; } });
  proto.getBoundingClientRect = function (this: HTMLElement) {
    const own = laid(this);
    if (!own) return rect.call(this);
    const [top, height] = [TOP + (own.top - (scroller?.scrollTop ?? 0)) * scale, own.height * scale];
    return { left: across, x: across, top, y: top, width: 240 * scale, height, right: across + 240 * scale, bottom: top + height, toJSON() {} } as DOMRect;
  };
  undoLayout = () => {
    for (const [name, own] of had) {
      if (own) Object.defineProperty(proto, name, own);
      else delete (proto as unknown as Record<string, unknown>)[name];
    }
  };
}

useTestClock();
beforeEach(() => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  layRows();
});
afterEach(() => {
  cleanup();
  undoLayout();
  scale = 1;
  across = 0;
  scroller = null;
  within.held = false;
  // The guards of a test's last press rest: a timer left over would be taken from the next test's clock.
  mock.timers.tick(10_000);
  mock.timers.reset();
});

type AppProps = Omit<Partial<PaletteProps>, 'label' | 'defaultValue'> & { label?: string | undefined; beside?: ReactNode };
let app: Probe<Colours>;
function App(props: AppProps) {
  const { beside, ...more } = props;
  const store = useConsumer(app, (colours) => colours.map((colour) => ({ ...colour })));
  const palette = h(Palette, { label: 'Brand', editable: true, ...more, ...store } as PaletteProps);
  return h(PaletteProvider, { colours: store.value, ...(more.groups ? { groups: more.groups } : {}), children: h(Fragment, null, inHold(palette), beside) });
}
type Around = { start?: Colours; consumer?: Consumer; touch?: boolean };
const show = (props: AppProps = {}, { start = COLOURS, consumer = 'E', touch = false }: Around = {}): Mounted => {
  app = newProbe(consumer, start);
  return mount(h(App, props), (host) => touch && host.setAttribute('data-density', 'touch'));
};

const q = <E extends Element = HTMLElement>(selector: string) => dom.document.querySelector<E>(selector) as E;
const all = (selector: string) => [...dom.document.querySelectorAll<HTMLElement>(selector)];
const there = (selector: string): boolean => dom.document.querySelector(selector) !== null;
const root = () => q('.pu-palette');
const list = () => q('.pu-palette__list');
const rows = () => all('.pu-palette__list [role="option"]');
const nameOf = (el: Element | null | undefined): string | null => el?.getAttribute('aria-label')?.split(',')[0] ?? null;
const names = () => rows().map(nameOf).join(' ');
const row = (name: string) => rows().find((el) => nameOf(el) === name)!;
const inHand = () => nameOf(dom.document.getElementById(list().getAttribute('aria-activedescendant') ?? ''));
const plus = () => q<HTMLButtonElement>('.pu-palette__foot button');
const field = () => q<HTMLInputElement>('.pu-palette__naming input');
const picker = () => q('.pu-popover');
const code = () => q<HTMLInputElement>('.pu-colourpicker__code input');
const question = () => q('[role="alertdialog"][data-state="open"]');
const answers = () => all('[role="alertdialog"] .pu-dialog__actions button');
const lines = () => all('[role="menu"] > *, .pu-sheetmenu__line').map((el) => (el.getAttribute('role') === 'separator' ? '—' : el.querySelector('.pu-menu__word, .pu-sheetmenu__word')?.textContent));
const menuLine = (name: string) => all('[role="menuitem"], .pu-sheetmenu__line').find((el) => el.querySelector('.pu-menu__word, .pu-sheetmenu__word')?.textContent === name)!;
const drop = () => q('.pu-palette__drop');
const lifted = () => rows().filter((el) => el.hasAttribute('data-dragging')).map(nameOf).join(' ');
const active = () => dom.document.activeElement as HTMLElement;
const said = () => dom.document.querySelector('[data-pop-ui-announcer]')?.textContent ?? '';
/** What a reader hears of a colour once something was done to it. */
const announced = (name: string, act: 'add' | 'rename' | 'move' | 'delete', at?: number, all?: number, group?: string) => WORDS.acted(WORDS[`${act}Colour`], name, at, all, group);

const pass = (ms: number) => act(async () => mock.timers.tick(ms));
/** What closes goes: its timers and its frames run out. */
const rest = async () => {
  await pass(1);
  await frame();
  await pass(1000);
  await frame();
};
type Keys = { shiftKey?: boolean; altKey?: boolean; metaKey?: boolean; ctrlKey?: boolean; repeat?: boolean; isComposing?: boolean };
const hit = (key: string, more: Keys = {}, el: Element = active()): KeyboardEvent => {
  const event = new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key, ...more });
  fire(el, event);
  return event;
};
const toList = () => act(() => list().focus());
const typeName = async (name: string, end = 'Enter') => {
  await typeInto(field(), name);
  hit(end);
};
type By = { pointerType?: string; pointerId?: number; y?: number };
const send = (el: Element | Window, type: string, more: By = {}) => act(async () => pointer(el, type, 40, { y: TOP + 10, pointerId: more.pointerType === 'touch' ? 3 : 1, ...more }));
/** The pointer goes to `y`, in the list's own pixels from its top. */
const carry = async (y: number, more: By = {}) => {
  await send(dom, 'pointermove', { y: TOP + y * scale, ...more });
  await frame();
};
const middle = (el: HTMLElement): number => TOP + (el.offsetTop + el.offsetHeight / 2) * scale;
const grab = (name: string, more: By = {}) => send(row(name).querySelector('.pu-palette__name') ?? row(name), 'pointerdown', { y: middle(row(name)), ...more });
const release = (y: number, more: By = {}) => send(dom, 'pointerup', { y: TOP + y * scale, ...more });
/** A whole press: down, up, and the click a browser makes of them. */
const pressed = async (el: Element, more: By = {}) => {
  await send(el, 'pointerdown', more);
  await send(el, 'pointerup', more);
  click(el);
};
const click = (el: Element, detail = 1) => fire(el, new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail, clientX: 5, clientY: TOP + 5 }));
const twice = (el: Element) => fire(el, new dom.MouseEvent('dblclick', { bubbles: true, cancelable: true, detail: 2 }));
const plain = (colours: Colours) => colours.map((colour) => ({ ...colour }));
const ids = (colours: Colours) => colours.map((colour) => colour.id).join('');

/** One act has run: one commit of the whole palette under this name, from what it was, one step of history, and nothing
 *  of a gesture besides. */
async function one(label: string, end: Colours, start: Colours = app.start): Promise<void> {
  assert.deepEqual(app.commits.map((commit) => commit.label), [label]);
  const [commit] = app.commits as [Commit<Colours>];
  assert.deepEqual([plain(commit.from), plain(commit.value)], [plain(start), plain(end)]);
  assert.deepEqual([app.cancels.length, app.history().steps.length], [0, 1]);
  assert.deepEqual(plain(app.value()), plain(end));
  await act(async () => void app.history().undo());
  assert.deepEqual(plain(app.value()), plain(start), 'one undo');
  await act(async () => void app.history().redo());
}

// ------------------------------------------------------------------------------------------------- what is there

test('one listbox named by its label with one tab stop; each colour is said with its code and how many values follow it', () => {
  const uses: Record<string, number> = { a: 4, b: 1, d: 133_417 };
  show({ usedBy: (id) => uses[id] ?? 0 });
  assert.deepEqual([list().getAttribute('role'), list().getAttribute('aria-label'), list().tabIndex, root().dataset.layout], ['listbox', 'Brand', 0, 'list']);
  assert.deepEqual(rows().map((el) => el.getAttribute('aria-label')), ['Sky, #3CB4C8, 4 uses', 'Wheat, #E8D5B0, 1 use', 'Navy, #1A1A2E', 'Brick, #FF6F5E, 133,417 uses']);
  assert.deepEqual(rows().map((el) => `${el.getAttribute('aria-posinset')}/${el.getAttribute('aria-setsize')}`), ['1/4', '2/4', '3/4', '4/4']);
  assert.deepEqual(rows().map((el) => el.querySelector('.pu-palette__uses')?.textContent), ['4 uses', '1 use', '', '133k uses'], 'short to the eye, whole to the ear');
  assert.deepEqual(rows().map((el) => el.hasAttribute('data-used')), [true, true, false, true]);
  assert.deepEqual(rows().map((el) => el.querySelector('.pu-palette__code')?.textContent), ['#3CB4C8', '#E8D5B0', '#1A1A2E', '#FF6F5E']);
  assert.ok(rows().every((el) => el.querySelector('.pu-palette__code')!.getAttribute('dir') === 'ltr'), 'read one way in a page of either');
  assert.equal(list().querySelectorAll('button, input, [tabindex]').length, 0, 'the colours are no tab stops of their own');
  assert.equal(plus().textContent, 'Add a colour');
});

test('with nothing that counts the uses, and with none at all, no room is kept for them; the name falls back to its word', () => {
  const m = show({ label: undefined });
  assert.equal(all('.pu-palette__uses').length, 0);
  assert.equal(list().getAttribute('aria-label'), 'Palette');
  m.unmount();
  show({ usedBy: () => 0 });
  assert.equal(all('.pu-palette__uses').length, 0);
});

test('its groups in their order, each named, those in none first; places are counted through them all', () => {
  show({ groups: GROUPS }, { start: [...GROUPED, { id: 'e', name: 'Loose', value: '#777' }] });
  assert.equal(names(), 'Loose Wheat Navy Sky Brick');
  assert.deepEqual(all('.pu-palette__group').map((el) => [el.getAttribute('role'), el.getAttribute('aria-label')]), [['presentation', null], ['group', 'Grounds'], ['group', 'Accents'], ['group', 'Spare, No colours']]);
  assert.deepEqual(all('.pu-palette__head').map((el) => [el.textContent, el.getAttribute('aria-hidden')]), [['Grounds', 'true'], ['Accents', 'true'], ['Spare', 'true']]);
  assert.deepEqual([row('Sky').getAttribute('aria-posinset'), row('Sky').getAttribute('aria-setsize')], ['4', '5']);
  assert.equal(q('.pu-palette__none').textContent, 'No colours', 'an empty one, for a colour to be put in');
});

test('a group that holds nothing is not drawn where nothing can be put in it', () => {
  show({ groups: GROUPS, editable: false }, { start: GROUPED });
  assert.deepEqual(all('.pu-palette__head').map((el) => el.textContent), ['Grounds', 'Accents']);
});

test('a code POP UI cannot read is shown as it was given; one that is not opaque says how much it covers', () => {
  show({}, { start: [{ id: 'a', name: 'Odd', value: 'no colour' }, { id: 'b', name: 'Mist', value: 'rgb(255 0 0 / 50%)' }] });
  assert.deepEqual(rows().map((el) => el.querySelector('.pu-palette__code')?.textContent), ['no colour', '#FF000080']);
  assert.ok(list().hasAttribute('data-clear'), 'every code has the room of two figures more');
  act(() => app.set(COLOURS));
  assert.ok(!list().hasAttribute('data-clear'));
});

// ------------------------------------------------------------------------------------------------- the one in hand

test('the keyboard finds the first; ↑ ↓ go through every group and stop at the ends, Home and End go to them, a letter to a name', async () => {
  show({ groups: GROUPS }, { start: GROUPED });
  assert.equal(inHand(), null, 'nothing is in hand until it is asked for');
  toList();
  assert.equal(inHand(), 'Wheat');
  const walk = (...keys: string[]) => keys.map((key) => (hit(key), inHand())).join(' ');
  assert.equal(walk('ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown'), 'Wheat Navy Sky Brick Brick');
  assert.equal(walk('Home', 'End', 'n'), 'Wheat Brick Navy');
  await rest();
  assert.equal(walk('s'), 'Sky');
  assert.deepEqual(rows().map((el) => el.getAttribute('aria-selected')), ['false', 'false', 'true', 'false']);
  assert.ok(row('Sky').hasAttribute('data-hand'));
  assert.ok(!there('.pu-palette__row [data-chosen]'), 'its row says it, and its swatch is as the others are');
  same(active(), list());
  assert.ok(hit('ArrowDown').defaultPrevented, 'the page does not scroll');
  assert.equal(app.commits.length, 0, 'choosing changes nothing');
});

test('⌫ straight after letters that seek a name takes back the last of them and never the colour, however often; a moment later it is the colour’s', async () => {
  for (const layout of ['list', 'compact'] as const) {
    const start = ['Sand', 'Slate', 'Sky'].map((name, i) => ({ id: name, name, value: COLOURS[i]!.value }));
    const m = show({ layout }, { start });
    toList();
    for (const letter of 'sl') hit(letter);
    assert.equal(inHand(), 'Slate');
    assert.ok(hit('Backspace').defaultPrevented);
    assert.equal(inHand(), 'Slate', 'what is left of them is its own too');
    hit('k');
    assert.equal(inHand(), 'Sky');
    // All of them taken back, and the key pressed on: a hand going fast, or held on it.
    for (let i = 0; i < 6; i += 1) {
      await pass(80);
      assert.ok(hit('Backspace', { repeat: i > 3 }).defaultPrevented);
    }
    assert.deepEqual([names(), app.commits.length], ['Sand Slate Sky', 0]);
    // The time is the last letter's, and not made longer by a key pressed on after it: 620 ms since that one went.
    await pass(300);
    hit('Backspace');
    assert.deepEqual([names(), app.commits.length], ['Sand Slate', 1]);
    m.unmount();
  }
  // ⌦ takes no letter back, and a space alone seeks nothing.
  show();
  toList();
  for (const letter of 'nav') hit(letter);
  hit('Delete');
  assert.equal(names(), 'Sky Wheat Brick');
  await pass(600);
  hit(' ');
  assert.ok(there('.pu-popover'));
  hit('Escape');
  same(active(), list());
  hit('Backspace');
  assert.equal(names(), 'Sky Wheat');
});

test('each letter taken back begins the wait anew: a hand that takes a word back slowly never deletes the colour', async () => {
  show({}, { start: ['Sand', 'Slate', 'Sky'].map((name, i) => ({ id: name, name, value: COLOURS[i]!.value })) });
  toList();
  for (const letter of 'sla') hit(letter);
  for (let i = 0; i < 3; i += 1) {
    await pass(400);
    assert.ok(hit('Backspace').defaultPrevented);
  }
  assert.deepEqual([names(), app.commits.length], ['Sand Slate Sky', 0]);
});

test('focused by a press on none of them the list has nothing in hand, and an arrow takes the nearest end', () => {
  for (const [key, name] of [['ArrowDown', 'Sky'], ['ArrowUp', 'Brick']] as const) {
    const m = show();
    // A browser shows no ring then.
    const { matches } = list();
    Object.assign(list(), { matches: (selector: string) => selector !== ':focus-visible' && matches.call(list(), selector) });
    toList();
    assert.equal(inHand(), null);
    hit(key);
    assert.equal(inHand(), name);
    m.unmount();
  }
});

test('a key that is not the list’s is left alone, and so is one of an input method’s or one that someone has answered', () => {
  show();
  toList();
  for (const [key, more] of [['Tab', {}], ['q', {}], ['Escape', {}], ['ArrowRight', {}], ['s', { metaKey: true }], ['w', { ctrlKey: true }], ['Backspace', { metaKey: true }], ['Enter', { ctrlKey: true }], ['Backspace', { altKey: true }], ['Enter', { altKey: true }], ['End', { altKey: true }], ['n', { isComposing: true }], ['Enter', { isComposing: true }]] as const) {
    assert.ok(!hit(key, more).defaultPrevented, `${key} ${JSON.stringify(more)}`);
  }
  const answered = (event: Event): void => event.preventDefault();
  dom.document.addEventListener('keydown', answered, true);
  for (const key of ['Backspace', 'Enter', 'ArrowDown', 'n']) hit(key);
  dom.document.removeEventListener('keydown', answered, true);
  assert.deepEqual([inHand(), app.commits.length, there('.pu-palette__naming')], ['Sky', 0, false]);
});

test('a mouse chooses as it presses, a finger as it lifts: it may be scrolling; a reader’s press chooses too', async () => {
  show();
  await send(row('Navy'), 'pointerdown');
  assert.equal(inHand(), 'Navy');
  await send(dom, 'pointerup');
  click(row('Navy'));
  await send(row('Brick'), 'pointerdown', { pointerType: 'touch' });
  assert.equal(inHand(), 'Navy');
  assert.ok(!there('.pu-popover'), 'a press on a name opens nothing');
  await act(async () => pointer(row('Wheat'), 'pointerdown', 40, { y: 0, button: 2, buttons: 2 }));
  assert.equal(inHand(), 'Navy', 'the other button is the menu’s');
  click(row('Brick').querySelector('.pu-palette__name')!, 0);
  assert.equal(inHand(), 'Brick');
  assert.ok(!there('.pu-popover'));
});

test('one in hand that goes hands on to the next in its place, else the one before; another palette, to its first', () => {
  show();
  toList();
  hit('ArrowDown');
  hit('ArrowDown');
  assert.equal(inHand(), 'Navy');
  act(() => app.set(COLOURS.filter((colour) => colour.id !== 'c')));
  assert.equal(inHand(), 'Brick');
  act(() => app.set(COLOURS.slice(0, 2)));
  assert.equal(inHand(), 'Wheat');
  act(() => app.set([{ id: 'q', name: 'New', value: '#123456' }, { id: 'r', name: 'Newer', value: '#123457' }]));
  assert.equal(inHand(), 'New');
  act(() => active().blur());
  act(() => app.set(COLOURS));
  assert.equal(inHand(), null, 'with the keyboard elsewhere nothing is taken in hand');
});

// ------------------------------------------------------------------------------------------------- renamed

test('↵ and F2 rename in place: ↵ keeps the name in one commit, and gives the list the keyboard back', async () => {
  for (const key of ['Enter', 'F2']) {
    const m = show();
    toList();
    Object.defineProperties(row('Sky').querySelector('.pu-palette__name')!, { offsetLeft: { configurable: true, value: 32 }, offsetWidth: { configurable: true, value: 90 } });
    hit(key);
    same(active(), field());
    const { left, top, width, height } = q('.pu-palette__naming').style;
    assert.deepEqual([left, top, width, height], ['32px', '0px', '90px', '28px'], 'over the name, as tall as the row');
    assert.deepEqual([field().value, field().getAttribute('aria-label')], ['Sky', 'Rename colour']);
    assert.ok(!list().contains(field()), 'an option may hold no field: it stands over its row');
    assert.equal(row('Sky').dataset.over, 'name');
    await typeName('Azure');
    assert.ok(!there('.pu-palette__naming'));
    same(active(), list());
    assert.equal(said(), announced('Azure', 'rename'));
    await one('Rename colour', COLOURS.map((colour) => (colour.id === 'a' ? { ...colour, name: 'Azure' } : colour)));
    m.unmount();
  }
});

test('Esc puts the name back; the same name, and none, are not acts; leaving the field keeps what was typed', async () => {
  show();
  toList();
  hit('Enter');
  await typeName('Azure', 'Escape');
  assert.ok(!there('.pu-palette__naming'));
  same(active(), list());
  for (const name of ['Sky', '  ', ' Sky ']) {
    hit('Enter');
    await typeName(name);
  }
  assert.equal(app.commits.length, 0);
  hit('Enter');
  await typeInto(field(), 'Azure');
  const elsewhere = dom.document.createElement('button');
  dom.document.body.append(elsewhere);
  let back = 0;
  list().addEventListener('focus', () => (back += 1));
  act(() => elsewhere.focus());
  same(active(), elsewhere, 'the keyboard is where it went');
  assert.equal(back, 0, 'and was nowhere else on its way');
  elsewhere.remove();
  await one('Rename colour', COLOURS.map((colour) => (colour.id === 'a' ? { ...colour, name: 'Azure' } : colour)));
});

test('a name kept by a press that takes no keyboard keeps its field: the next ⌫ is a letter’s, what is typed on is another name, and leaving it then says nothing more', async () => {
  const ground = () => dom.document.body;
  /** What each commit made of the first one's name; every one of them is a rename. */
  const kept = () => {
    assert.ok(app.commits.every((commit) => commit.label === WORDS.renameColour));
    return app.commits.map(({ from, value }) => `${from[0]!.name} ${value[0]!.name}`);
  };
  for (const pointerType of ['mouse', 'touch']) {
    const m = show();
    const beside = async () => {
      await send(ground(), 'pointerdown', { pointerType });
      await send(ground(), 'pointerup', { pointerType });
      await pass(CLICK_WAIT);
    };
    toList();
    hit('Enter');
    await typeInto(field(), 'Azure');
    await beside();
    assert.deepEqual(kept(), ['Sky Azure'], pointerType);
    assert.equal(names(), 'Azure Wheat Navy Brick');
    same(active(), field(), 'the field goes on with the keyboard');
    hit('Backspace');
    hit('Delete');
    await rest();
    assert.equal(rows().length, 4, 'its keys are the letters’, not the colour’s');
    await typeInto(field(), 'Azur');
    await beside();
    act(() => active().blur());
    assert.ok(!there('.pu-palette__naming'), 'left, it goes');
    assert.deepEqual(kept(), ['Sky Azure', 'Azure Azur']);
    // Esc after it was kept puts back no more than was typed since.
    toList();
    hit('Enter');
    await typeInto(field(), 'Teal');
    await beside();
    hit('Escape');
    same(active(), list());
    assert.deepEqual([names(), app.commits.length, app.history().steps.length], ['Teal Wheat Navy Brick', 3, 3]);
    m.unmount();
  }
});

test('ended by a key, a name’s field gives the keyboard straight to the list: it is never told to have left what the palette stands in', async () => {
  show();
  for (const end of ['Enter', 'Escape']) {
    toList();
    hit('Enter');
    const went: (EventTarget | null)[] = [];
    const left = (event: Event): void => void went.push((event as FocusEvent).relatedTarget);
    root().addEventListener('focusout', left);
    await typeName('Dune', end);
    root().removeEventListener('focusout', left);
    assert.ok(went.length === 1 && went[0] === list(), end);
    same(active(), list());
  }
  assert.equal(names(), 'Dune Wheat Navy Brick');
});

test('a name still being typed, its field left by no blur, is kept as something else is done, and what that opened stays', async () => {
  let own: readonly MenuEntry[] = [];
  show({ usedBy: () => 2, menu: (colour, given) => (colour.id === 'b' ? (own = given) : given) });
  toList();
  hit('Enter');
  await typeInto(field(), 'Azure');
  same(active(), field());
  // A press that takes no keyboard: a finger's, or one on a button in a browser whose buttons take none.
  await pressed(plus());
  await rest();
  const added = WORDS.newColourName(5);
  assert.deepEqual(app.commits.map((commit) => commit.label), ['Rename colour', 'Add colour']);
  assert.deepEqual(rows().map(nameOf), ['Azure', 'Wheat', 'Navy', 'Brick', added]);
  assert.equal(picker().getAttribute('aria-label'), added);
  await act(async () => void app.history().undo());
  await act(async () => void app.history().undo());
  assert.deepEqual(plain(app.value()), plain(COLOURS));
  // Another name's field, opened by a double press that has not taken it either.
  toList();
  hit('Home');
  hit('Enter');
  await typeInto(field(), 'Moss');
  twice(row('Navy').querySelector('.pu-palette__name')!);
  await rest();
  assert.equal(app.commits.length, 3);
  assert.deepEqual([names(), field().value], ['Moss Wheat Navy Brick', 'Navy']);
  hit('Escape');
  // And the lines of a colour's menu, run by buttons of the application's: that colour is the one in hand.
  const run = (line: MenuEntry | undefined) => act(() => (line as { onSelect(): void }).onSelect());
  hit('Home');
  run(own[0]);
  assert.deepEqual([field().value, inHand()], ['Wheat', 'Wheat']);
  await typeInto(field(), 'Straw');
  run(own.at(-1));
  await rest();
  assert.deepEqual([app.commits.length, names()], [4, 'Moss Straw Navy Brick']);
  assert.match(question().textContent ?? '', /^Delete Straw\?/);
  hit('Escape');
  await rest();
  hit('Home');
  run(own.at(-1));
  assert.equal(inHand(), 'Straw');
});

test('a double press on a name renames it, on the rest of the row nothing; under a finger it is no such thing', async () => {
  show();
  await send(row('Navy'), 'pointerdown');
  twice(row('Navy').querySelector('.pu-palette__code')!);
  assert.ok(!there('.pu-palette__naming'));
  twice(row('Navy').querySelector('.pu-palette__name')!);
  assert.equal(field().value, 'Navy');
  hit('Escape');
  await send(row('Navy'), 'pointerdown', { pointerType: 'touch' });
  twice(row('Navy').querySelector('.pu-palette__name')!);
  assert.ok(!there('.pu-palette__naming'));
});

test('a name being typed for a colour that someone takes away goes with it, and is committed for no other', async () => {
  show();
  toList();
  hit('ArrowDown');
  hit('Enter');
  await typeInto(field(), 'Straw');
  act(() => app.set(COLOURS.filter((colour) => colour.id !== 'b')));
  await rest();
  assert.ok(!there('.pu-palette__naming'));
  assert.equal(app.commits.length, 0);
});

test('a colour renamed keeps every link: the one that follows it is drawn the same, and given nothing', async () => {
  const heard: unknown[] = [];
  show({ beside: h(Follower, { heard }) });
  toList();
  hit('Enter');
  await typeName('Azure');
  assert.equal(follower().getAttribute('aria-label'), 'Ground: Azure');
  assert.equal(heard.length, 0);
});

test('what is gone to, renamed, moved or made is brought into view, by what scrolls the list', () => {
  show();
  const box = scrolled(80);
  const from0 = (does: () => unknown): number => {
    box.scrollTop = 0;
    does();
    return box.scrollTop;
  };
  toList();
  // The fourth row ends 112 px down, the third 84, a fifth 140.
  assert.equal(from0(() => hit('End')), 32);
  assert.equal(from0(() => hit('F2')), 32);
  hit('Escape');
  assert.equal(from0(() => hit('ArrowUp', { altKey: true })), 4);
  assert.equal(names(), 'Sky Wheat Brick Navy');
  assert.equal(from0(() => click(plus())), 60);
});

test('with room round its list, by a class of the application’s, a name is typed where it stands; made to scroll by it, it is what scrolls', async () => {
  show({ className: 'mine' });
  assert.ok(root().matches('.pu-palette.mine'));
  Object.defineProperties(list(), { offsetTop: { configurable: true, value: 12 }, offsetLeft: { configurable: true, value: 16 } });
  Object.defineProperty(row('Wheat').querySelector('.pu-palette__name')!, 'offsetLeft', { configurable: true, value: 32 });
  const box = scrolled(80, root());
  toList();
  hit('ArrowDown');
  hit('F2');
  const { left, top } = q('.pu-palette__naming').style;
  assert.deepEqual([left, top], ['48px', '40px']);
  hit('Escape');
  hit('End');
  assert.equal(box.scrollTop, 32, 'the one in hand is shown');
  box.scrollTop = 0;
  await grab('Sky');
  await carry(76);
  await frame();
  assert.ok(box.scrollTop > 0, 'under a carried one too');
});

test('a move the application refuses leaves the list where it is scrolled to, then and later', () => {
  const m = show({}, { consumer: 'R0' });
  const box = scrolled(80);
  toList();
  hit('End');
  box.scrollTop = 0;
  hit('ArrowUp', { altKey: true });
  m.render(h(App, {}));
  assert.deepEqual([app.commits.length, box.scrollTop], [1, 0]);
});

// ------------------------------------------------------------------------------------------------- recoloured

/** A value of the application's that follows the first colour: a ColourValue, a Swatch, and its own drawing. */
function Follower(props: { heard: unknown[]; value?: LinkedColour }) {
  const { value = { value: '#0b1d2a', link: 'a' } } = props;
  const palette = usePalette();
  const heard = (what: unknown): void => void props.heard.push(what);
  return h(
    Fragment,
    null,
    h(ColourValue, { label: 'Ground', value, onInput: heard, onCommit: heard, onCancel: heard }),
    h(Swatch, { value: resolveColour(value, palette), label: 'Of the ground', kind: 'button', onPress: () => undefined }),
    h('output', { id: 'drawn', style: { background: resolveColour(value, palette) } }),
  );
}
const follower = () => q('.pu-colourvalue__field');
const drawnBy = (el: Element) => el.querySelector<HTMLElement>('.pu-swatch__shape')!.style.getPropertyValue('--pu-swatch-colour');

test('Space opens the picker of the one in hand; a code typed there is one commit of the whole palette', async () => {
  show();
  toList();
  hit(' ');
  assert.equal(picker().getAttribute('aria-label'), 'Sky');
  assert.ok(!there('.pu-colourpicker__clear'), 'an opaque colour is offered no opacity');
  assert.ok(!all('.pu-colourpicker [role="radio"]').some((el) => /Sky|Wheat/.test(el.getAttribute('aria-label') ?? '')), 'and no colour of the palette follows another');
  act(() => code().focus());
  await typeInto(code(), '00ff00');
  hit('Enter', {}, code());
  await one('Change colour', COLOURS.map((colour) => (colour.id === 'a' ? { ...colour, value: '#00ff00' } : colour)));
  assert.ok(there('.pu-popover'), 'it stays, for another');
  hit('Escape');
  assert.ok(!there('.pu-popover'));
  same(active(), list());
  assert.equal(inHand(), 'Sky');
});

test('the picker stands beside its row, clear of the panel, the popover or the dialog the list is in, on the side with more of the window', async () => {
  show();
  const lay = (el: Element, left: number, right: number): void => {
    el.getBoundingClientRect = () => ({ left, x: left, right, width: right - left, top: 0, y: 0, height: 700, bottom: 700, toJSON() {} }) as DOMRect;
  };
  const panel = root().parentElement!;
  panel.style.backgroundColor = 'rgba(20, 20, 24, 0.8)';
  assert.equal(dom.innerWidth, 1024);
  // How far the row stands from the left, how far what the list is in ends from it on either side, and where the picker is
  // wanted.
  for (const [left, before, after, want] of [[40, 4, 8, 40 + 240 + 8 + 6], [60, 20, 20, 60 + 240 + 20 + 6], [60, 60, 60, 60 + 240 + 6], [700, 8, 23, 700 - 8 - 6], [392, 8, 8, 392 + 240 + 8 + 6]] as const) {
    across = left;
    lay(root(), left - 2, left + 242);
    lay(panel, left - before, left + 240 + after);
    act(() => list().focus());
    hit('Home');
    hit('ArrowDown');
    hit(' ');
    assert.equal(picker().style.left, `${want}px`, `${left}, in what ends ${before} px before it and ${after} after`);
    assert.equal(picker().style.top, `${TOP + 28}px`, 'from the top of its row');
    hit('Escape');
    await rest();
    assert.ok(!there('.pu-popover'));
  }
});

test('what follows a colour moves with it, from the first input on, with the palette’s one commit and none of its own', async () => {
  const heard: unknown[] = [];
  const tell = (what: unknown): void => void heard.push(what);
  const stops: readonly ColourStop[] = [[0, '#000000'], [0.5, '#0b1d2a', 'a'], [1, '#ffffff']];
  show({ beside: h(Fragment, null, h(Follower, { heard }), h(Stops, { label: 'Dusk', value: stops, onInput: tell, onCommit: tell, onCancel: tell })) });
  const stop = () => drawnBy(all('.pu-stops__stop')[1]!);
  assert.equal(stop(), '#3cb4c8');
  toList();
  hit(' ');
  const hue = () => q('.pu-colourpicker__hues');
  act(() => hue().focus());
  const before = [drawnBy(follower()), q('#drawn').style.background];
  hit('ArrowRight', {}, hue());
  await frame();
  const { value } = app.value()[0]!;
  assert.notEqual(value, '#3cb4c8', 'an input, applied');
  assert.equal(app.commits.length, 0, 'the key is still held');
  assert.deepEqual([drawnBy(follower()), drawnBy(all('.pu-swatch[aria-label="Of the ground"]')[0]!), stop()], [value, value, value]);
  assert.notDeepEqual([drawnBy(follower()), q('#drawn').style.background], before);
  fire(hue(), new dom.KeyboardEvent('keyup', { bubbles: true, key: 'ArrowRight' }));
  assert.equal(app.commits.length, 1);
  assert.equal(heard.length, 0, 'the value that follows is not rewritten');
  await act(async () => void app.history().undo());
  assert.deepEqual([drawnBy(follower()), stop()], ['#3cb4c8', '#3cb4c8']);
});

test('a gesture in the picker is about its colour alone: what else is done to the palette meanwhile is kept, by its commit and by its cancel', async () => {
  for (const end of ['commit', 'cancel']) {
    const m = show();
    toList();
    hit(' ');
    const hue = q('.pu-colourpicker__hues');
    act(() => hue.focus());
    hit('ArrowRight', {}, hue);
    await frame();
    // Someone else renames another colour, and adds one.
    const more: Colours = [...app.value().map((colour) => (colour.id === 'b' ? { ...colour, name: 'Straw' } : colour)), { id: 'e', name: 'Moss', value: '#446644' }];
    await act(async () => app.set(more));
    if (end === 'commit') fire(hue, new dom.KeyboardEvent('keyup', { bubbles: true, key: 'ArrowRight' }));
    else hit('Escape', {}, hue);
    assert.deepEqual([app.commits.length, app.cancels.length], end === 'commit' ? [1, 0] : [0, 1]);
    assert.equal(app.value().map((colour) => colour.name).join(' '), 'Sky Straw Navy Brick Moss', end);
    if (end === 'cancel') assert.equal(app.value()[0]!.value, '#3cb4c8');
    m.unmount();
  }
});

const lead = (name: string) => row(name).querySelector('.pu-palette__lead')!;

test('a press on a swatch opens its picker, on the same one again closes it, and on another goes over to that one; on a name it only chooses', async () => {
  show();
  await pressed(lead('Wheat'));
  assert.equal(picker().getAttribute('aria-label'), 'Wheat');
  assert.equal(row('Wheat').dataset.over, 'picker');
  await pressed(lead('Wheat'));
  assert.ok(!there('.pu-popover'));
  await frame();
  await pressed(lead('Wheat'));
  assert.equal(picker().getAttribute('aria-label'), 'Wheat', 'a press of its own opens it again');
  await pressed(lead('Navy'));
  assert.equal(picker().getAttribute('aria-label'), 'Navy');
  assert.equal(code().value, '#1A1A2E');
  assert.equal(inHand(), 'Navy');
  await pressed(row('Sky').querySelector('.pu-palette__name')!);
  assert.ok(!there('.pu-popover'));
  assert.equal(inHand(), 'Sky');
});

test('a colour with an opacity is offered one in its picker, and keeps the strip as it is made opaque', async () => {
  show({}, { start: [{ id: 'a', name: 'Mist', value: '#dfe6ee80' }] });
  toList();
  hit(' ');
  assert.ok(there('.pu-colourpicker__clear'));
  act(() => code().focus());
  await typeInto(code(), 'dfe6ee');
  hit('Enter', {}, code());
  assert.equal(app.commits.length, 1);
  assert.ok(there('.pu-colourpicker__clear'), 'nothing under the pointer goes while it is open');
});

test('with `alpha` every colour is offered an opacity, and keeps the one typed; left out, an opaque one stays opaque. The codes stand where they stood', async () => {
  for (const alpha of [true, false]) {
    const m = show(alpha ? { alpha } : {});
    toList();
    assert.equal(list().hasAttribute('data-clear'), alpha, 'the room of a longer code is there before there is one');
    hit(' ');
    assert.equal(there('.pu-colourpicker__clear'), alpha);
    act(() => code().focus());
    await typeInto(code(), '3cb4c880');
    hit('Enter', {}, code());
    assert.equal(app.commits.length, alpha ? 1 : 0, 'what is seen has not changed');
    await typeInto(code(), '#ff000080');
    hit('Enter', {}, code());
    assert.equal(app.value()[0]!.value, alpha ? '#ff000080' : '#ff0000');
    assert.equal(list().hasAttribute('data-clear'), alpha);
    m.unmount();
  }
});

test('a space that a name goes on with, typed straight after its letters, is the name’s; any other opens the picker', async () => {
  const start = [COLOURS[0]!, { id: 'e', name: 'Colour 5', value: '#446644' }, { id: 'f', name: 'Colour 7', value: '#664466' }, COLOURS[2]!];
  const m = show({}, { start });
  toList();
  for (const letter of 'colour 7') hit(letter);
  assert.deepEqual([inHand(), there('.pu-popover')], ['Colour 7', false]);
  await pass(1000);
  hit(' ');
  assert.equal(picker().getAttribute('aria-label'), 'Colour 7');
  m.unmount();
  show({}, { start });
  toList();
  for (const letter of 'navy ') hit(letter);
  assert.equal(picker().getAttribute('aria-label'), 'Navy', 'at once, where no name goes on');
});

test('a colour taken away takes its picker along: a gesture there is cancelled, and a code half typed is kept nowhere', async () => {
  for (const touch of [false, true]) {
    const by = touch ? { pointerType: 'touch' } : {};
    const m = show({}, { touch });
    toList();
    hit(' ');
    await send(q('.pu-colourpicker__field'), 'pointerdown', by);
    await frame();
    assert.equal(app.inputs.length, 1);
    await act(async () => app.set(COLOURS.slice(1)));
    assert.deepEqual([app.commits.length, app.cancels.map(ids)], [0, ['bcd']], 'back to the palette as it is now');
    // A phone's sheet goes out as any does, and hears nothing more of the finger.
    assert.equal(there('.pu-sheet .pu-colourpicker'), touch);
    await send(dom, 'pointermove', { ...by, y: TOP + 40 });
    await frame();
    await send(dom, 'pointerup', { ...by, y: TOP + 40 });
    await rest();
    assert.ok(!there('.pu-colourpicker'));
    assert.deepEqual([app.inputs.length, app.commits.length, app.cancels.length, ids(app.value())], [1, 0, 1, 'bcd']);
    same(active(), list());
    hit(' ');
    act(() => code().focus());
    await typeInto(code(), '00ff00');
    await act(async () => app.set(COLOURS.slice(2)));
    await rest();
    assert.deepEqual([app.commits.length, ids(app.value())], [0, 'cd'], touch ? 'under a finger' : 'at a desk');
    same(active(), list());
    m.unmount();
  }
});

test('a gesture in the picker that begins from a commit still held is cancelled back to what the application has', async () => {
  within.held = true;
  show({}, { consumer: 'CL' });
  toList();
  hit(' ');
  act(() => code().focus());
  await typeInto(code(), '00ff00');
  hit('Enter', {}, code());
  const hue = q('.pu-colourpicker__hues');
  act(() => hue.focus());
  hit('ArrowRight', {}, hue);
  await frame();
  hit('Escape', {}, hue);
  assert.deepEqual(app.cancels.map((colours) => colours[0]!.value), ['#3cb4c8']);
});

test('one cancelled while another act is still held gives back the names the application has, not those drawn meanwhile', async () => {
  within.held = true;
  show({}, { consumer: 'CL' });
  toList();
  hit('Enter');
  await typeName('Azure');
  assert.equal(names(), 'Azure Wheat Navy Brick', 'drawn at once');
  hit(' ');
  const hue = q('.pu-colourpicker__hues');
  act(() => hue.focus());
  hit('ArrowRight', {}, hue);
  await frame();
  hit('Escape', {}, hue);
  assert.deepEqual(app.cancels.map((colours) => colours.map((colour) => colour.name).join(' ')), ['Sky Wheat Navy Brick']);
});

// ------------------------------------------------------------------------------------------------- put in order

test('⌥ ↑ ↓ move the one in hand a place, one commit a press: held, it moves once; at the ends not at all', async () => {
  const m = show();
  toList();
  assert.ok(hit('ArrowUp', { altKey: true }).defaultPrevented);
  assert.equal(app.commits.length, 0);
  hit('ArrowDown', { altKey: true });
  hit('ArrowDown', { altKey: true, repeat: true });
  hit('ArrowDown', { altKey: true, repeat: true });
  assert.equal(names(), 'Wheat Sky Navy Brick');
  assert.equal(inHand(), 'Sky');
  assert.equal(said(), announced('Sky', 'move', 2, 4));
  await one('Move colour', ['b', 'a', 'c', 'd'].map((id) => COLOURS.find((colour) => colour.id === id)!));
  m.unmount();
  show();
  toList();
  hit('End');
  hit('ArrowUp', { altKey: true });
  assert.equal(names(), 'Sky Wheat Brick Navy');
  assert.match(app.commits[0]!.gesture, /^key:/);
});

test('past the end of its group a colour goes into the next, also into one that holds nothing', async () => {
  show({ groups: GROUPS }, { start: GROUPED });
  toList();
  hit('ArrowDown');
  const moved = (key: string) => (hit(key, { altKey: true }), app.value().find((colour) => colour.id === 'c')!.group);
  assert.deepEqual([moved('ArrowDown'), names()], ['y', 'Wheat Navy Sky Brick']);
  assert.deepEqual([moved('ArrowDown'), moved('ArrowDown'), names()], ['y', 'y', 'Wheat Sky Brick Navy']);
  assert.equal(said(), announced('Navy', 'move', 4, 4));
  assert.equal(moved('ArrowDown'), 'z');
  assert.equal(said(), announced('Navy', 'move', 4, 4, 'Spare'), 'the group it went over to is said');
  assert.equal(WORDS.acted('Done', 'Wheat', 4, 4, 'Spare'), 'Done: Wheat, Spare, 4 of 4');
  assert.equal(moved('ArrowDown'), 'z', 'there is nothing under the last');
  assert.deepEqual([moved('ArrowUp'), names()], ['y', 'Wheat Sky Brick Navy']);
  assert.equal(app.commits.length, 5);
});

test('a drag puts a colour where the line stands: one commit, and the press that ends it opens nothing', async () => {
  show();
  await grab('Sky');
  await carry(16);
  assert.equal(lifted(), '', 'not before 3 px');
  await carry(18);
  assert.equal(lifted(), 'Sky');
  assert.ok(drop().hidden, 'here a drop would change nothing');
  await carry(75);
  assert.deepEqual([drop().hidden, drop().style.top], [false, '84px']);
  assert.deepEqual(rows().map((el) => el.dataset.aside), [undefined, undefined, 'up', 'down'], 'the two rows either side of it, a little apart');
  await carry(100);
  assert.deepEqual([drop().style.top, rows().map((el) => el.dataset.aside)], ['112px', [undefined, undefined, undefined, 'up']], 'under the last');
  await carry(75);
  await release(75);
  click(row('Navy').querySelector('.pu-palette__lead')!);
  assert.ok(!there('.pu-popover'));
  assert.equal(names(), 'Wheat Navy Sky Brick');
  assert.deepEqual([lifted(), drop().hidden, all('[data-aside]').length, inHand()], ['', true, 0, 'Sky']);
  assert.equal(said(), announced('Sky', 'move', 3, 4));
  assert.match(app.commits[0]!.gesture, /^drag:/);
  await one('Move colour', ['b', 'c', 'a', 'd'].map((id) => COLOURS.find((colour) => colour.id === id)!));
});

test('Esc in a drag, a drop where the colour stood, and the list going away under it, are not acts', async () => {
  const m = show();
  await grab('Sky');
  await carry(75);
  hit('Escape', {}, dom.document.body);
  assert.deepEqual([lifted(), drop().hidden], ['', true]);
  await carry(100);
  await release(100);
  assert.equal(names(), 'Sky Wheat Navy Brick');
  await grab('Navy');
  await carry(100);
  await carry(75);
  assert.ok(drop().hidden);
  await release(75);
  await grab('Sky');
  await carry(75);
  m.unmount();
  await release(75);
  assert.equal(app.commits.length, 0);
});

test('while a colour is carried the keys are not the list’s: one gesture at a time', async () => {
  show();
  toList();
  await grab('Sky');
  await carry(75);
  hit('ArrowDown', { altKey: true }, list());
  hit('Backspace', {}, list());
  hit('Enter', {}, list());
  assert.deepEqual([app.commits.length, there('.pu-palette__naming')], [0, false]);
  await release(75);
  assert.equal(app.commits.length, 1);
});

test('a colour goes over into another group, and into one that holds nothing, by a drag', async () => {
  show({ groups: GROUPS }, { start: GROUPED });
  // Grounds 0, Wheat 24, Navy 52, Accents 80, Sky 104, Brick 132, Spare 160, none 184.
  await grab('Wheat');
  await carry(130);
  assert.equal(drop().style.top, '132px');
  await release(130);
  assert.deepEqual(app.value().map((colour) => colour.id + colour.group).join(' '), 'ay cx by dy');
  // Grounds 0, Navy 24, Accents 52, Sky 76, Wheat 104, Brick 132, Spare 160, none 184.
  await grab('Sky');
  await carry(190);
  assert.deepEqual([drop().hidden, drop().style.top], [false, '184px']);
  await release(190);
  assert.equal(app.value().find((colour) => colour.id === 'a')!.group, 'z');
  assert.equal(names(), 'Navy Wheat Brick Sky');
  assert.equal(app.commits.length, 2);
});

test('let go, a colour is seen on its way to its place, in another group too, whose head moves up with the rows', async () => {
  const settled = watchSettling('.pu-palette__head, .pu-palette__row, .pu-palette__none', null);
  // As its stylesheet has it: the two beside the line make room for it.
  const aside = dom.document.head.appendChild(dom.document.createElement('style'));
  aside.textContent = '[data-aside="up"] { translate: 0 -3px } [data-aside="down"] { translate: 0 3px }';
  try {
    show({ groups: GROUPS }, { start: GROUPED });
    // Grounds 0, Wheat 24, Navy 52, Accents 80, Sky 104, Brick 132, Spare 160, none 184.
    await grab('Wheat');
    await carry(130);
    await release(130);
    assert.deepEqual([names(), settled.going(), settled.held()], ['Navy Sky Wheat Brick', { c: 28, Accents: 28, a: 28, b: -80 }, ['b']]);
    const from = Object.fromEntries(settled.runs.map((run) => [run.on.dataset.id ?? run.on.textContent, run.frames[0]!.translate]));
    assert.deepEqual([from.c, from.a], ['none', '0 -3px'], 'from beside the line, where it was drawn, and not a step the other way');
    toList();
    hit('ArrowDown');
    assert.deepEqual([settled.going(), settled.held()], [{}, []], 'a key acts at once');
    // Grounds 0, Navy 24, Accents 52, Sky 76, Wheat 104, Brick 132, Spare 160, none 184.
    await grab('Brick');
    await carry(20);
    await release(20);
    assert.deepEqual([names(), settled.going()], ['Brick Navy Sky Wheat', { d: 108, c: -28, Accents: -28, a: -28, b: -28 }]);
    await grab('Sky');
    await carry(150);
    assert.deepEqual([settled.going(), lifted()], [{}, 'Sky'], 'nor does the next carry wait');
  } finally {
    aside.remove();
    settled.stop();
  }
});

test('in a page drawn at another size a colour still lands under the pointer', async () => {
  show();
  scale = 0.5;
  await grab('Sky');
  await carry(75);
  assert.equal(drop().style.top, '84px', 'the line’s place is the list’s own');
  await release(75);
  assert.equal(names(), 'Wheat Navy Sky Brick');
});

test('a colour someone takes away while it is carried is let go of; one that comes meanwhile moves the line', async () => {
  show();
  await grab('Sky');
  await carry(75);
  await act(async () => app.set([{ id: 'e', name: 'Moss', value: '#446644' }, ...COLOURS]));
  assert.equal(drop().style.top, '84px');
  assert.deepEqual(rows().map((el) => el.dataset.aside), [undefined, undefined, 'up', 'down', undefined], 'under Wheat now');
  await act(async () => app.set(COLOURS.slice(1)));
  assert.ok(drop().hidden);
  await carry(20);
  await release(20);
  assert.deepEqual([app.commits.length, ids(app.value())], [0, 'bcd']);
});

test('near the foot of what scrolls the list, the list scrolls under a carried colour and the line goes along, in a page of any size', async () => {
  for (const size of [1, 2]) {
    scale = size;
    const m = show();
    const box = scrolled(80);
    await grab('Sky');
    await carry(76);
    assert.equal(drop().style.top, '84px', `drawn at ${size}`);
    for (let i = 0; i < 10; i += 1) await frame();
    assert.ok(box.scrollTop > 28);
    assert.equal(drop().style.top, '112px');
    hit('Escape', {}, dom.document.body);
    const at = box.scrollTop;
    for (let i = 0; i < 5; i += 1) await frame();
    assert.equal(box.scrollTop, at, 'and stops with it');
    m.unmount();
    scroller = null;
  }
});

test('a wheel turned between the press and the carry, or in the middle of it, leaves the line under the pointer', async () => {
  show();
  const box = scrolled(80);
  await grab('Sky');
  box.scrollTop = 28;
  await carry(40);
  assert.deepEqual([drop().hidden, drop().style.top], [false, '56px']);
  // The hand is still: only what is under it has moved.
  box.scrollTop = 56;
  await frame();
  assert.deepEqual([drop().hidden, drop().style.top], [false, '84px']);
  await release(40);
  assert.equal(names(), 'Wheat Navy Sky Brick');
});

test('a drop lands where the line was last drawn, however far off the hand lets go; the next press is a press of its own', async () => {
  show();
  await grab('Sky');
  await carry(75);
  await release(20);
  assert.equal(names(), 'Wheat Navy Sky Brick');
  // Let go where the browser makes no click of it.
  await pressed(lead('Navy'));
  assert.equal(picker().getAttribute('aria-label'), 'Navy');
});

test('a reader’s press after a drop that made no click chooses, as any other of its presses does', async () => {
  show();
  await grab('Sky');
  await carry(75);
  await release(75);
  assert.equal(names(), 'Wheat Navy Sky Brick');
  click(row('Brick'), 0);
  assert.equal(inHand(), 'Brick');
});

test('a colour that goes between the press and the first move is not carried, and the keys are the list’s', async () => {
  show();
  await grab('Sky');
  act(() => app.set(COLOURS.slice(1)));
  await carry(75);
  assert.deepEqual([drop().hidden, lifted()], [true, '']);
  toList();
  hit('Home');
  hit('ArrowDown');
  assert.equal(inHand(), 'Navy');
  await release(75);
  assert.equal(app.commits.length, 0);
});

// ------------------------------------------------------------------------------------------------- under a finger

const TOUCH: By = { pointerType: 'touch' };
test('a tap opens the colour’s picker as a sheet, and a second tap on it closes it', async () => {
  show({}, { touch: true });
  const tap = async (el: Element) => {
    await send(el, 'pointerdown', TOUCH);
    await send(el, 'pointerup', TOUCH);
    click(el);
  };
  await tap(row('Wheat').querySelector('.pu-palette__name')!);
  assert.equal(inHand(), 'Wheat');
  assert.ok(there('.pu-sheet .pu-colourpicker'));
  act(() => code().focus());
  await typeInto(code(), '00ff00');
  hit('Enter', {}, code());
  assert.ok(there('.pu-colourpicker__before'));
  // The page over the sheet is still at hand: a tap on another colour goes over to it, and the colour before is its own.
  await tap(row('Navy').querySelector('.pu-palette__name')!);
  assert.deepEqual([q('.pu-sheet__title').textContent, code().value, there('.pu-colourpicker__before')], ['Navy', '#1A1A2E', false]);
  await tap(row('Navy').querySelector('.pu-palette__name')!);
  await rest();
  assert.ok(!there('.pu-sheet .pu-colourpicker'));
  assert.deepEqual(app.commits.map((commit) => commit.label), ['Change colour']);
});

test('under a finger’s measures a mouse is a mouse all the same, and a reader’s press opens a colour as a tap does', async () => {
  show({}, { touch: true });
  await pressed(row('Wheat').querySelector('.pu-palette__name')!);
  assert.equal(inHand(), 'Wheat');
  assert.ok(!there('.pu-colourpicker'));
  // A click that no pointer made.
  click(row('Navy'), 0);
  assert.equal(q('.pu-sheet__title').textContent, 'Navy');
});

test('a tap on ⋯ opens the menu and nothing else, and on a colour only shown it chooses', async () => {
  const m = show({}, { touch: true });
  await pressed(row('Wheat').querySelector('.pu-palette__more')!, TOUCH);
  assert.deepEqual([lines(), there('.pu-colourpicker')], [['Rename', 'Copy code', '—', 'Delete'], false]);
  m.unmount();
  await rest();
  show({ editable: false }, { touch: true });
  await pressed(row('Wheat').querySelector('.pu-palette__name')!, TOUCH);
  assert.equal(inHand(), 'Wheat');
  assert.ok(!there('.pu-colourpicker'));
});

test('a hold lifts only what can be carried, and what is lifted and let go still, with no menu to open, is put down', async () => {
  for (const props of [{ layout: 'compact' }, { editable: false }] as const) {
    const m = show(props, { touch: true });
    await send(row('Sky'), 'pointerdown', TOUCH);
    await pass(450);
    assert.equal(lifted(), '', JSON.stringify(props));
    await send(dom, 'pointerup', TOUCH);
    await rest();
    m.unmount();
  }
  show({ menu: () => null }, { touch: true });
  await grab('Sky', TOUCH);
  await pass(450);
  assert.equal(lifted(), 'Sky');
  await release(14, TOUCH);
  assert.equal(lifted(), '');
});

test('a hold that begins at the very side of the window lifts and carries too: the system’s swipe from there is over by then', async () => {
  for (const x of [4, dom.innerWidth - 4]) {
    const m = show({}, { touch: true });
    const name = row('Sky').querySelector('.pu-palette__name')!;
    implicitCapture(list(), name);
    const by = (type: string, y: number, on: Element | Window = dom) => act(async () => pointer(on, type, x, { pointerId: 3, pointerType: 'touch', y: TOP + y }));
    await by('pointerdown', 14, name);
    await pass(450);
    await by('pointermove', 75);
    await frame();
    await by('pointerup', 75);
    assert.equal(names(), 'Wheat Navy Sky Brick', `at ${x}`);
    await rest();
    m.unmount();
  }
});

test('a hold on a colour only shown, with no menu of its own, is what is round it’s; with a menu it is the colour’s', async () => {
  const held: string[] = [];
  const Round = (props: AppProps) => h('div', useLongPress(() => void held.push('round'), { yieldInside: true }).handlers, h(App, props));
  for (const [menu, end] of [[() => null, ['round']], [undefined, []]] as const) {
    held.length = 0;
    app = newProbe<Colours>('E', COLOURS);
    const m = mount(h(Round, { editable: false, ...(menu ? { menu } : {}) }), (host) => host.setAttribute('data-density', 'touch'));
    await grab('Sky', TOUCH);
    await pass(450);
    await release(14, TOUCH);
    await rest();
    assert.deepEqual(held, end);
    assert.equal(lines().length > 0, !menu);
    m.unmount();
  }
});

test('held, a colour is lifted; carried from there it is put in order, one commit; let go still, its menu opens', async () => {
  show({}, { touch: true });
  implicitCapture(list(), row('Sky').querySelector('.pu-palette__name')!);
  await grab('Sky', TOUCH);
  await pass(450);
  assert.equal(lifted(), 'Sky');
  await carry(75, TOUCH);
  assert.equal(drop().style.top, '84px');
  await release(75, TOUCH);
  assert.equal(names(), 'Wheat Navy Sky Brick');
  assert.equal(app.commits.length, 1);
  assert.deepEqual([lifted(), lines().length], ['', 0], 'no menu after a carry');
  await grab('Brick', TOUCH);
  await pass(450);
  assert.equal(lifted(), 'Brick');
  await release(98, TOUCH);
  await rest();
  assert.equal(lifted(), '');
  assert.deepEqual(lines(), ['Rename', 'Copy code', '—', 'Delete']);
  assert.ok(there('.pu-sheet'), 'as a sheet of lines');
  assert.equal(inHand(), 'Brick');
  assert.equal(app.commits.length, 1);
});

test('a swipe before the hold is the page’s: nothing is lifted, moved or opened', async () => {
  show({}, { touch: true });
  await grab('Sky', TOUCH);
  // Until the browser takes the finger for its scroll it is the row's.
  await send(row('Sky'), 'pointermove', { ...TOUCH, y: TOP + 60 });
  await pass(450);
  await carry(100, TOUCH);
  assert.equal(lifted(), '');
  await release(100, TOUCH);
  assert.deepEqual([app.commits.length, lines().length], [0, 0]);
});

// ------------------------------------------------------------------------------------------------- deleted

test('⌫ and Delete take a colour that nothing follows at once: one commit, and the next is in hand', async () => {
  for (const key of ['Backspace', 'Delete']) {
    const m = show({ usedBy: () => 0 });
    toList();
    hit('ArrowDown');
    hit(key);
    hit(key, { repeat: true });
    assert.equal(names(), 'Sky Navy Brick', 'held, it takes one');
    assert.equal(inHand(), 'Navy');
    same(active(), list());
    assert.equal(said(), announced('Wheat', 'delete'));
    await one('Delete colour', COLOURS.filter((colour) => colour.id !== 'b'));
    m.unmount();
  }
});

test('one that values follow is asked about first, with how many follow it and what becomes of them; no keeps it', async () => {
  show({ usedBy: (id) => (id === 'a' ? 2839 : id === 'b' ? 1 : id === 'c' ? 133_417 : 0) });
  toList();
  hit('Backspace');
  assert.equal(app.commits.length, 0);
  assert.equal(question().querySelector('.pu-dialog__title')!.textContent, 'Delete Sky?');
  const told = () => dom.document.getElementById(question().getAttribute('aria-describedby')!)!.textContent;
  assert.equal(told(), '2,839 values follow it. Each goes back to the colour it had when it was linked.');
  assert.deepEqual(answers().map((el) => el.textContent), ['Cancel', 'Delete']);
  same(active(), answers()[0], 'the quiet answer has the keyboard');
  click(answers()[0]!);
  await rest();
  assert.equal(app.commits.length, 0);
  same(active(), list());
  assert.equal(inHand(), 'Sky');
  hit('ArrowDown');
  hit('Backspace');
  assert.equal(told(), '1 value follows it. It goes back to the colour it had when it was linked.');
  hit('Escape');
  await rest();
  hit('ArrowDown');
  hit('Backspace');
  assert.match(told()!, /^133,417 values follow it\. /, 'whole here, short in its row');
});

test('yes deletes it in one commit, and the keyboard is on the list, with the next in hand; what followed draws its own colour until it is undone', async () => {
  const heard: unknown[] = [];
  show({ usedBy: (id) => (id === 'a' ? 1 : 0), beside: h(Follower, { heard }) });
  assert.equal(drawnBy(follower()), '#3cb4c8');
  toList();
  hit('Backspace');
  click(answers()[1]!);
  await rest();
  assert.ok(!there('[role="alertdialog"]'));
  assert.equal(names(), 'Wheat Navy Brick');
  same(active(), list());
  assert.equal(inHand(), 'Wheat');
  assert.equal(drawnBy(follower()), '#0b1d2a');
  await act(async () => void app.history().undo());
  assert.equal(drawnBy(follower()), '#3cb4c8', 'the link was never taken from it');
  await act(async () => void app.history().redo());
  assert.equal(heard.length, 0);
  assert.equal(app.commits.length, 1);
});

/** An application that keeps the palette and what follows it in one document, and lets go of what followed a colour that
 *  went, in one record of both. `late`: how long its store takes to answer (ms). */
type Doc = { colours: Colours; fills: readonly (LinkedColour & { layer: string })[] };
const DOC: Doc = {
  colours: COLOURS.map((colour) => (colour.id === 'b' ? { ...colour, value: '#e8d5b080' } : colour)),
  fills: [{ layer: 'one', value: '#ff0000', link: 'b' }, { layer: 'two', value: '#00ff00', link: 'a' }, { layer: 'three', value: '#0000ff', link: 'gone before' }, { layer: 'four', value: '#123456' }],
};
const DOC_FACE = { doc: DOC, commits: 0, history: null as unknown as History, drawn: () => DOC_FACE.doc.fills.map((fill) => resolveColour(fill, DOC_FACE.doc.colours)).join(' ') };
function Document({ late, ...more }: { late: number } & Partial<PaletteProps>) {
  const [doc, setDoc] = useState(DOC);
  const history = useHistory();
  Object.assign(DOC_FACE, { doc, history });
  return h(PaletteProvider, {
    colours: doc.colours,
    children: h(Palette, {
      ...more,
      label: 'Brand',
      editable: true,
      value: doc.colours,
      usedBy: (id: string) => doc.fills.filter((fill) => fill.link === id).length,
      onCommit: (commit: Commit<Colours>) => {
        DOC_FACE.commits += 1;
        const from: Doc = { colours: commit.from, fills: doc.fills };
        const value: Doc = { colours: commit.value, fills: doc.fills.map((fill) => letGo(fill, commit)) };
        if (late) setTimeout(() => setDoc(value), late);
        else setDoc(value);
        history.record({ ...commit, from, value }, setDoc);
      },
    } as PaletteProps),
  });
}

for (const [store, late, held] of [['that answers at once', 0, false], ['that answers late', 60, false], ['that answers late, its commits held', 60, true]] as const)
  test(`what followed a deleted colour keeps the one it was drawn with, by letGo: one commit, one step, and one undo gives back the link (a store ${store})`, async () => {
    DOC_FACE.commits = 0;
    const document = h(Document, { late, followersKeep: true });
    mount(held ? h(HoldCommits, null, document) : document);
    const before = DOC_FACE.drawn();
    assert.equal(before, '#e8d5b080 #3cb4c8 #0000ff #123456');
    toList();
    hit('ArrowDown');
    hit('Backspace');
    assert.equal(dom.document.getElementById(question().getAttribute('aria-describedby')!)!.textContent, '1 value follows it. It keeps the colour it has now.');
    click(answers()[1]!);
    await pass(1);
    assert.equal(DOC_FACE.drawn(), before);
    await pass(60);
    await rest();
    assert.equal(names(), 'Sky Navy Brick');
    assert.equal(DOC_FACE.drawn(), before, 'nothing in the picture has changed');
    assert.deepEqual(DOC_FACE.doc.fills, [{ layer: 'one', value: '#e8d5b080' }, ...DOC.fills.slice(1)], 'its link is gone, and all else it holds is there');
    assert.deepEqual([DOC_FACE.commits, DOC_FACE.history.steps.length], [1, 1]);
    await act(async () => void DOC_FACE.history.undo());
    assert.ok(equalData(DOC_FACE.doc, DOC), 'one undo: the colour, its place and the link');
    await act(async () => void DOC_FACE.history.redo());
    assert.equal(DOC_FACE.drawn(), before);
  });

test('letGo hands back the very value it was given where the colour it follows is still there, or was not before', () => {
  const { colours, fills } = DOC;
  const recoloured = colours.map((colour) => ({ ...colour, value: '#000000', name: `${colour.name} 2` }));
  for (const value of [[...colours].reverse(), recoloured, colours.slice(0, 2)]) for (const fill of fills) assert.ok(letGo(fill, { from: colours, value }) === fill, fill.layer);
  assert.deepEqual(letGo({ value: '#ff0000', link: 'b' }, { from: colours, value: [] }), { value: '#e8d5b080' });
});

test('a gradient’s stop is let go in the same way: its place, the colour it was drawn with, and no link', () => {
  const { colours } = DOC;
  const stops: readonly ColourStop[] = [[0, '#000000'], [0.25, '#0b1d2a', 'b'], [0.5, '#0b1d2a', 'a'], [1, '#ffffff', 'gone before']];
  const value = colours.filter(({ id }) => id !== 'b');
  const kept = stops.map((stop) => letGo(stop, { from: colours, value }));
  assert.deepEqual(kept, [stops[0], [0.25, '#e8d5b080'], ...stops.slice(2)]);
  for (const i of [0, 2, 3]) assert.ok(kept[i] === stops[i], 'any other as it is');
  assert.equal(stopsToCSS(resolveStops(kept, value)), stopsToCSS(resolveStops(stops, colours)), 'nothing in the picture has changed');
});

test('what the application opens from the list gives the keyboard to the button too, once the list has gone', () => {
  show({}, { start: COLOURS.slice(0, 1) });
  toList();
  const opener = rememberOpener(active());
  const its = dom.document.createElement('button');
  dom.document.body.append(its);
  act(() => its.focus());
  act(() => app.set([]));
  same(active(), its, 'not before it closes');
  its.remove();
  act(() => returnFocus(dom.document, opener));
  same(active(), plus());
});

test('the question says how many follow the colour now, goes with a colour that goes, and is not asked anew by a held key', async () => {
  let uses = 4;
  const usedBy = (id: string): number => (id === 'a' ? uses : 0);
  const m = show({ usedBy });
  toList();
  hit('Backspace');
  const told = () => dom.document.getElementById(question().getAttribute('aria-describedby')!)!.textContent;
  uses = 0;
  m.render(h(App, { usedBy }));
  assert.equal(told(), 'No value follows it.');
  uses = 5;
  m.render(h(App, { usedBy }));
  assert.match(told()!, /^5 values follow it\. Each /);
  await act(async () => app.set(COLOURS.slice(1)));
  await rest();
  assert.ok(!there('[role="alertdialog"]'));
  same(active(), list());
  assert.equal(app.commits.length, 0);
});

test('the last colour gone, the keyboard is on the button that makes the next; also after the question or a menu, and by an undo it is the list’s', async () => {
  for (const [uses, menu, touch] of [[0, false, false], [3, false, false], [0, true, false], [3, true, false], [0, true, true], [3, true, true]] as const) {
    const m = show({ usedBy: () => uses }, { start: COLOURS.slice(0, 1), touch });
    toList();
    if (menu) {
      hit('ArrowDown');
      hit('F10', { shiftKey: true });
      click(menuLine('Delete'));
      if (uses) await rest();
    } else hit('Backspace');
    if (uses) click(answers()[1]!);
    await rest();
    assert.ok(!there('.pu-palette__list'));
    same(active(), plus(), JSON.stringify([uses, menu, touch]));
    assert.equal(q('.pu-empty__title').textContent, 'No colours yet');
    assert.ok(root().hasAttribute('data-empty'));
    await act(async () => void app.history().undo());
    assert.equal(names(), 'Sky');
    m.unmount();
  }
});

// ------------------------------------------------------------------------------------------------- added

test('a colour is added after the one in hand’s group, like it, named by its number, and its picker opens: one commit', async () => {
  let made = 0;
  show({ groups: GROUPS, newId: () => `new${(made += 1)}` }, { start: GROUPED });
  toList();
  hit('ArrowDown');
  click(plus());
  const added = { id: 'new1', name: WORDS.newColourName(5), value: '#1a1a2e', group: 'x' };
  assert.equal(names(), ['Wheat', 'Navy', added.name, 'Sky', 'Brick'].join(' ').replace(added.name, nameOf(rows()[2])!));
  assert.equal(nameOf(rows()[2]), added.name);
  assert.equal(picker().getAttribute('aria-label'), added.name);
  assert.equal(inHand(), added.name);
  assert.equal(said(), announced(added.name, 'add'));
  await one('Add colour', [GROUPED[0]!, GROUPED[1]!, GROUPED[2]!, added, GROUPED[3]!]);
});

test('with none in hand a colour is added at the foot, over the button: like the last one there, or the first of its group', async () => {
  for (const [groups, group, value] of [[GROUPS.slice(0, 2), 'y', '#ff6f5e'], [GROUPS, 'z', '#808080']] as const) {
    const m = show({ groups, newId: () => 'new' }, { start: GROUPED });
    assert.equal(inHand(), null);
    click(plus());
    assert.deepEqual(app.value().find((colour) => colour.id === 'new'), { id: 'new', name: WORDS.newColourName(5), value, group });
    assert.equal(nameOf(rows().at(-1)), WORDS.newColourName(5));
    m.unmount();
    // The next press is not the second of a double one.
    await rest();
  }
});

test('the first of a palette is a middle grey in no group; an id of the browser’s own making is given to each', async () => {
  show({}, { start: [] });
  assert.equal(q('.pu-empty__text').textContent, WORDS.addTheFirst);
  click(plus());
  const [first] = app.value();
  assert.deepEqual({ ...first, id: '' }, { id: '', name: WORDS.newColourName(1), value: '#808080' });
  assert.match(first!.id, /.{8,}/);
  hit('Escape');
  await rest();
  same(active(), list(), 'the keyboard is on the list with the first one there');
  await frame();
  click(plus());
  assert.notEqual(app.value()[1]!.id, first!.id);
});

test('the button adds one a press: the second of a double press, and ↵ held on it, add no more', () => {
  show();
  click(plus());
  click(plus());
  assert.equal(app.commits.length, 1);
  assert.ok(!hit('Enter', {}, plus()).defaultPrevented);
  assert.ok(hit('Enter', { repeat: true }, plus()).defaultPrevented);
});

test('with no randomUUID, which a page without a certificate is not given, an id is made all the same', () => {
  const own = Object.getOwnPropertyDescriptor(globalThis.crypto, 'randomUUID');
  Object.defineProperty(globalThis.crypto, 'randomUUID', { configurable: true, value: undefined });
  try {
    show({}, { start: [] });
    click(plus());
    assert.match(app.value()[0]!.id, /^[0-9a-z]+(-[0-9a-z]+){3}$/);
  } finally {
    if (own) Object.defineProperty(globalThis.crypto, 'randomUUID', own);
    else delete (globalThis.crypto as unknown as Record<string, unknown>).randomUUID;
  }
});

test('a store that draws the new colour late: its picker opens as it comes, but not once something else was done or a second has gone', async () => {
  const late = async (between: () => unknown): Promise<string | null> => {
    const m = show({}, { consumer: 'CL' });
    // The press before this one is no longer the first of a double one.
    await rest();
    toList();
    click(plus());
    assert.equal(app.commits.length, 1);
    await between();
    await settle(app);
    const open = there('.pu-popover') ? picker().getAttribute('aria-label') : null;
    assert.equal(rows().length, 5);
    m.unmount();
    return open;
  };
  assert.equal(await late(() => undefined), WORDS.newColourName(5));
  assert.equal(await late(() => hit('ArrowDown', {}, list())), null, 'a key of the list');
  assert.equal(await late(() => send(row('Navy'), 'pointerdown')), null, 'a press');
  const elsewhere = dom.document.createElement('button');
  dom.document.body.append(elsewhere);
  assert.equal(await late(() => act(() => elsewhere.focus())), null, 'the keyboard gone elsewhere');
  same(active(), elsewhere, 'it is left there');
  elsewhere.remove();
  assert.equal(await late(async () => {
    for (let i = 0; i < 64; i += 1) await frame();
  }), null, 'a second');
});

// ------------------------------------------------------------------------------------------------- refused

test('an act the application refuses leaves nothing of itself: nothing is said, opened, or drawn', async () => {
  show({}, { consumer: 'R0' });
  dom.document.querySelector('[data-pop-ui-announcer]')?.replaceChildren();
  toList();
  click(plus());
  assert.ok(!there('.pu-popover'));
  toList();
  hit('ArrowDown', { altKey: true });
  hit('Backspace');
  hit('Enter');
  await typeName('Azure');
  await grab('Sky');
  await carry(75);
  await release(75);
  assert.deepEqual(app.commits.map((commit) => commit.label), ['Add colour', 'Move colour', 'Delete colour', 'Rename colour', 'Move colour']);
  assert.equal(names(), 'Sky Wheat Navy Brick');
  assert.equal(said(), '');
  assert.ok(!there('.pu-palette__naming'));
  await settle(app);
  assert.ok(!there('.pu-popover'), 'and nothing is waited for');
});

// ------------------------------------------------------------------------------------------------- copied, and the menu

const clip = { text: '' };
Object.defineProperty(dom.navigator, 'clipboard', { configurable: true, value: { writeText: async (text: string) => void (clip.text = text) } });

test('⌘ C copies the code of the one in hand, through the browser’s own copy, and an application’s Copy does not also run', async () => {
  show({ editable: false });
  let above = 0;
  const heard = (event: Event) => void (above += (event as KeyboardEvent).key === 'c' ? 1 : 0);
  dom.document.addEventListener('keydown', heard);
  toList();
  dom.document.documentElement.setAttribute('data-os', 'mac');
  const copied = (): string => {
    let put = '';
    const copy = new dom.Event('copy', { bubbles: true, cancelable: true });
    Object.assign(copy, { clipboardData: { setData: (_: string, text: string) => (put = text) } });
    fire(dom.document.body, copy);
    return put;
  };
  assert.ok(!hit('c', { metaKey: true }).defaultPrevented, 'the browser makes its copy');
  assert.equal(copied(), '#3CB4C8');
  assert.equal(copied(), '', 'a copy made by something else is not the list’s');
  hit('c', { metaKey: true, repeat: true });
  assert.equal(copied(), '#3CB4C8', 'held, the browser copies again: the colour still, not a text chosen on the page');
  dom.document.removeEventListener('keydown', heard);
  assert.equal(above, 0);
  assert.equal(inHand(), 'Sky', 'and it is not a letter to look for');
});

test('a colour’s menu: by a right click, by ⇧ F10, by its ⋯, which closes it again; each line is an act', async () => {
  show();
  assert.ok(rightClick(row('Wheat')).defaultPrevented, 'never the browser’s');
  assert.deepEqual(lines(), ['Rename', 'Copy code', '—', 'Delete']);
  assert.equal(inHand(), 'Wheat');
  click(menuLine('Copy code'));
  await rest();
  assert.equal(clip.text, '#E8D5B0');
  same(active(), list());
  hit('ArrowDown');
  assert.ok(hit('F10', { shiftKey: true }).defaultPrevented);
  assert.equal(q('[role="menu"]').getAttribute('aria-label'), 'Navy menu');
  click(menuLine('Rename'));
  await rest();
  same(active(), field());
  assert.equal(field().value, 'Navy');
  hit('Escape');
  const dots = () => row('Brick').querySelector('.pu-palette__more')!;
  await pressed(dots());
  assert.equal(inHand(), 'Brick');
  assert.ok(dots().hasAttribute('data-open'));
  await pressed(dots());
  assert.equal(lines().length, 0, 'pressed again it closes, and does not open again');
  await frame();
  await pressed(dots());
  assert.equal(lines().length, 4);
  // Drawn closed by the time the press that closes it is heard here, it is still that press.
  hit('Escape');
  await pressed(dots());
  assert.equal(lines().length, 0);
  await frame();
  await pressed(dots());
  click(menuLine('Delete'));
  await rest();
  assert.equal(names(), 'Sky Wheat Navy');
  assert.deepEqual(app.commits.map((commit) => commit.label), ['Delete colour']);
});

test('a key pressed in a colour’s menu is the menu’s, and does nothing to the list it was opened from', () => {
  show();
  rightClick(row('Wheat'));
  assert.ok(active().closest('[role="menu"]'));
  for (const key of ['F2', 'Backspace', 'Delete']) hit(key);
  assert.deepEqual([there('.pu-palette__naming'), app.commits.length, lines().length], [false, 0, 4]);
});

test('a name that is cut is whole in its tooltip', async () => {
  show();
  const name = (one: string) => row(one).querySelector('.pu-palette__name')!;
  Object.defineProperties(name('Wheat'), { scrollWidth: { configurable: true, value: 160 }, clientWidth: { configurable: true, value: 90 } });
  for (const [one, tip] of [['Sky', undefined], ['Wheat', 'Wheat']] as const) {
    hover(row(one));
    hover(name(one));
    await pass(1000);
    assert.equal(all('.pu-tooltip').find((el) => !/colour/.test(el.textContent ?? ''))?.textContent, tip);
  }
});

test('the application makes a colour’s menu from the lines it has, or gives it none', async () => {
  const m = show({ menu: (colour, own) => (colour.id === 'a' ? null : [...own.slice(0, 1), { id: 'mine', label: `Use ${colour.name}`, onSelect: () => undefined }]) });
  rightClick(row('Sky'));
  assert.equal(lines().length, 0);
  assert.ok(row('Sky').querySelector('.pu-palette__more') === null);
  rightClick(row('Wheat'));
  assert.deepEqual(lines(), ['Rename', 'Use Wheat']);
  m.unmount();
});

test('inside a page’s own menus a colour’s lines come first, and what the page adds for a colour after them', async () => {
  const ran: string[] = [];
  const registry = defineMenus({
    commands: { find: { label: 'Find where it is used', run: (target) => void ran.push(`${target.menu}: ${target.name}`) }, paste: { label: 'Paste', run() {} } },
    menus: { window: ['paste'] },
    extend: { colour: ['find'] },
    window: 'window',
  });
  app = newProbe<Colours>('E', COLOURS);
  mount(h(ContextMenuProvider, { registry, children: h(App) }));
  rightClick(row('Wheat'));
  assert.deepEqual(lines().slice(0, 4), ['Rename', 'Copy code', '—', 'Delete']);
  assert.equal(inHand(), 'Wheat');
  click(menuLine('Find where it is used'));
  await rest();
  assert.equal(ran.length, 1);
  assert.match(ran[0]!, /Wheat$/, 'of the very one it was asked on');
  rightClick(row('Wheat'));
  click(menuLine('Delete'));
  await rest();
  assert.equal(names(), 'Sky Navy Brick');
  same(active(), list());
});

// ------------------------------------------------------------------------------------------------- shown only, coming, none

test('not editable, its colours are shown and chosen, and nothing changes them', async () => {
  const m = show({ editable: false });
  toList();
  for (const key of ['Enter', 'F2', ' ', 'Backspace', 'Delete']) assert.ok(!hit(key).defaultPrevented, `${key} is left to what the palette is in`);
  hit('ArrowDown', { altKey: true });
  assert.equal(inHand(), 'Sky');
  hit('ArrowDown');
  assert.equal(inHand(), 'Wheat');
  await send(row('Navy').querySelector('.pu-palette__lead')!, 'pointerdown');
  await send(dom, 'pointerup');
  click(row('Navy').querySelector('.pu-palette__lead')!);
  fire(row('Navy').querySelector('.pu-palette__name')!, new dom.MouseEvent('dblclick', { bubbles: true, detail: 2 }));
  assert.equal(inHand(), 'Navy');
  await grab('Sky');
  await carry(75);
  assert.equal(lifted(), '');
  await release(75);
  assert.ok(!there('.pu-palette__foot') && !there('.pu-popover') && !there('.pu-palette__naming') && !there('[role="alertdialog"]'));
  assert.equal(list().getAttribute('aria-keyshortcuts'), null);
  rightClick(row('Sky'));
  assert.deepEqual(lines(), ['Copy code']);
  hit('Escape');
  assert.equal(app.commits.length, 0);
  // And nothing was asked for that would open as it comes to be edited.
  for (const does of [() => hit('Enter', {}, list()), () => hit(' ', {}, list()), () => hit('Backspace', {}, list()), () => pressed(lead('Navy')), () => twice(row('Navy').querySelector('.pu-palette__name')!)]) {
    m.render(h(App, { editable: false, usedBy: () => 2 }));
    toList();
    await does();
    m.render(h(App, { editable: true, usedBy: () => 2 }));
    assert.ok(!there('.pu-popover') && !there('.pu-palette__naming') && !there('[role="alertdialog"]'), String(does));
  }
});

test('what was open over a palette goes when it is no longer to be edited', async () => {
  const m = show();
  toList();
  hit(' ');
  m.render(h(App, { editable: false }));
  await rest();
  assert.ok(!there('.pu-popover'));
  m.render(h(App, { editable: true, usedBy: () => 1 }));
  assert.ok(!there('.pu-popover'), 'nor does it come back');
  toList();
  hit('Backspace');
  assert.ok(there('[role="alertdialog"][data-state="open"]'));
  m.render(h(App, { editable: false, usedBy: () => 1 }));
  await rest();
  assert.ok(!there('[role="alertdialog"]'));
  for (const other of [{ editable: false }, { layout: 'compact' }] as const) {
    m.render(h(App, {}));
    toList();
    hit('Enter');
    assert.ok(there('.pu-palette__naming'));
    m.render(h(App, other));
    assert.ok(!there('.pu-palette__naming'), JSON.stringify(other));
    await rest();
  }
  assert.equal(app.commits.length, 0);
});

test('while its colours come it is busy, with three rows in their place, and its button keeps its place, off', () => {
  const m = show({ loading: true, groups: GROUPS });
  assert.equal(list().getAttribute('aria-busy'), 'true');
  assert.deepEqual(all('.pu-palette__row').map((el) => el.getAttribute('aria-hidden')), ['true', 'true', 'true']);
  assert.ok(!there('.pu-empty') && !there('[role="option"]'));
  assert.ok(plus().disabled || plus().getAttribute('aria-disabled') === 'true');
  toList();
  for (const key of ['ArrowDown', 'Backspace', 'Enter']) hit(key);
  assert.deepEqual([list().getAttribute('aria-activedescendant'), list().getAttribute('aria-keyshortcuts'), app.commits.length], [null, null, 0], 'with colours given already or not');
  m.render(h(App, { groups: GROUPS }));
  assert.equal(list().getAttribute('aria-busy'), null);
  assert.equal(rows().length, 4);
});

test('a palette with no colours says so; one that is shown only offers nothing to do about it', () => {
  show({ editable: false }, { start: [] });
  assert.equal(q('.pu-empty__title').textContent, 'No colours yet');
  assert.ok(!there('.pu-empty__text') && !there('.pu-palette__foot') && !there('.pu-palette__list'));
});

// ------------------------------------------------------------------------------------------------- a row of swatches

test('compact, it is a row of swatches: the arrows go along it as it is read, and a name shows for the one the keys are on', async () => {
  const m = show({ layout: 'compact', usedBy: (id) => (id === 'a' ? 4 : 0) });
  assert.deepEqual([root().dataset.layout, list().getAttribute('aria-orientation')], ['compact', 'horizontal']);
  assert.deepEqual(rows().map((el) => el.getAttribute('aria-label')), ['Sky, #3CB4C8, 4 uses', 'Wheat, #E8D5B0', 'Navy, #1A1A2E', 'Brick, #FF6F5E']);
  assert.ok(!there('.pu-palette__name') && !there('.pu-palette__more'));
  toList();
  assert.equal(all('.pu-tooltip').length, 0);
  hit('ArrowRight');
  assert.equal(inHand(), 'Wheat');
  assert.deepEqual(rows().map((el) => el.querySelector('.pu-swatch')!.hasAttribute('data-chosen')), [false, true, false, false], 'the swatch itself shows it');
  assert.match(q('.pu-tooltip').textContent!, /Wheat.*#E8D5B0/);
  hit('ArrowLeft');
  assert.match(q('.pu-tooltip').textContent!, /Sky.*#3CB4C8.*4 uses/);
  m.host.setAttribute('dir', 'rtl');
  hit('ArrowLeft');
  assert.equal(inHand(), 'Wheat', 'to the left is onward in a page read that way');
  await send(row('Wheat'), 'pointerdown');
  assert.equal(all('.pu-tooltip').length, 0, 'a press puts it away');
  hit('ArrowRight');
  assert.equal(all('.pu-tooltip').length, 1);
  act(() => active().blur());
  assert.equal(all('.pu-tooltip').length, 0);
  m.unmount();
  show({ layout: 'compact', groups: GROUPS }, { start: GROUPED });
  assert.ok(!there('.pu-palette__head'), 'its groups are named to a reader only');
  assert.deepEqual(all('[role="group"]').map((el) => el.getAttribute('aria-label')), ['Grounds', 'Accents']);
});

test('compact, a colour is recoloured, moved by the keys and deleted, but not renamed or carried: there is no room for it', async () => {
  show({ layout: 'compact' });
  toList();
  assert.ok(!hit('F2').defaultPrevented);
  assert.ok(!there('.pu-palette__naming'));
  row('Sky').getBoundingClientRect = () => ({ left: 300, x: 300, top: 200, y: 200, width: 16, height: 16, right: 316, bottom: 216, toJSON() {} }) as DOMRect;
  hit('Enter');
  assert.equal(picker().getAttribute('aria-label'), 'Sky');
  assert.deepEqual([picker().style.left, picker().style.top], ['300px', '222px'], 'under its swatch: the others stand beside it');
  hit('Escape');
  await rest();
  hit('ArrowRight', { altKey: true });
  assert.equal(names(), 'Wheat Sky Navy Brick');
  hit('Backspace');
  assert.equal(names(), 'Wheat Navy Brick');
  rightClick(row('Navy'));
  assert.deepEqual(lines(), ['Copy code', '—', 'Delete']);
  hit('Escape');
  await rest();
  await grab('Wheat');
  await carry(75);
  assert.equal(lifted(), '');
  await release(75);
  assert.equal(app.commits.length, 2);
  // Any part of it is its swatch.
  await send(row('Brick'), 'pointerdown');
  await send(row('Brick'), 'pointerup');
  click(row('Brick'));
  assert.equal(picker().getAttribute('aria-label'), 'Brick');
});

test('compact and empty: a word and the button, on which the keyboard stays', () => {
  show({ layout: 'compact' }, { start: COLOURS.slice(0, 1) });
  toList();
  hit('Backspace');
  assert.equal(q('.pu-palette__none').textContent, 'No colours yet');
  same(active(), plus());
  assert.equal(plus().getAttribute('aria-label'), 'Add a colour');
});

test('under a finger a compact one is a circle, of a size to press', () => {
  const m = show({ layout: 'compact' }, { touch: true });
  assert.deepEqual(all('.pu-palette__swatch .pu-swatch').map((el) => el.dataset.shape), ['circle', 'circle', 'circle', 'circle']);
  m.unmount();
  show({ layout: 'compact', loading: true }, { touch: true, start: [] });
  assert.deepEqual(all('[data-coming]').map((el) => el.dataset.coming), ['circle', 'circle', 'circle']);
});

// ------------------------------------------------------------------------------------------------- every kind of store

const ACTS: Record<string, (probe: Probe<Colours>) => Promise<void>> = {
  async rename() {
    toList();
    hit('Enter');
    await typeName('Azure');
  },
  async recolour() {
    toList();
    hit(' ');
    const hue = q('.pu-colourpicker__hues');
    act(() => hue.focus());
    for (let i = 0; i < 4; i += 1) {
      hit('ArrowRight', { repeat: i > 0 }, hue);
      await frame();
      await act(async () => app.tick());
    }
    await act(async () => void hue.dispatchEvent(new dom.KeyboardEvent('keyup', { bubbles: true, key: 'ArrowRight' })));
  },
  async 'move by the keys'() {
    toList();
    hit('ArrowDown', { altKey: true });
  },
  async drag() {
    await grab('Sky');
    await carry(75);
    await act(async () => app.tick());
    await release(75);
  },
  async delete() {
    toList();
    hit('Backspace');
  },
  async add() {
    click(plus());
  },
};

for (const held of [false, true])
  test(`each act is one commit and one undo, back exactly to where it began, under every kind of store${held ? ', a late one’s commits held' : ''}`, async () => {
    for (const [name, run] of Object.entries(ACTS)) {
      let reference: Colours | undefined;
      for (const consumer of CONSUMERS) {
        within.held = held;
        const m = show({ newId: () => 'new' }, { consumer });
        await run(app);
        await settle(app);
        await rest();
        if (consumer === 'C') reference = app.commits[0]?.value;
        holds(await judge(app, { reference }), `${name}, ${consumer}`);
        m.unmount();
      }
    }
  });

test('two acts, the second before the first has come back from a late store: each begins where the one before it ended', async () => {
  within.held = true;
  show({}, { consumer: 'CL' });
  toList();
  hit('ArrowDown', { altKey: true });
  assert.equal(names(), 'Wheat Sky Navy Brick', 'drawn at once');
  hit('ArrowDown', { altKey: true });
  holds(await judgeTwo(app), 'moved twice');
});

test('a store that says nothing at all: the act is drawn for a moment, and then what the application has', async () => {
  within.held = true;
  show({}, { consumer: 'N' });
  toList();
  hit('ArrowDown', { altKey: true });
  assert.equal(names(), 'Wheat Sky Navy Brick');
  for (let i = 0; i <= HOLD_MOST / 16 + 1; i += 1) await frame();
  assert.equal(names(), 'Sky Wheat Navy Brick');
});

test('with no value it keeps its own, and says each act', async () => {
  const commits: Commit<Colours>[] = [];
  mount(h(Palette, { label: 'Brand', editable: true, defaultValue: COLOURS, onCommit: (commit) => void commits.push(commit) }));
  toList();
  hit('ArrowDown', { altKey: true });
  hit('Backspace');
  assert.equal(names(), 'Wheat Navy Brick');
  assert.deepEqual(commits.map((commit) => ids(commit.value)), ['bacd', 'bcd']);
  assert.ok(equalData(commits[1]!.from, commits[0]!.value));
});

// ------------------------------------------------------------------------------------------------- its words, a server

test('its words are the application’s, with those it shares with the other colour parts', () => {
  app = newProbe<Colours>('E', COLOURS.slice(0, 1));
  mount(h(MessagesProvider, { messages: { colour: { addAColour: 'Ajouter', uses: (n: number) => `${n} fois`, palette: 'Nuancier' } }, children: h(App, { label: undefined, usedBy: () => 2 }) }));
  assert.deepEqual([plus().textContent, rows()[0]!.getAttribute('aria-label'), list().getAttribute('aria-label')], ['Ajouter', 'Sky, #3CB4C8, 2 fois', 'Nuancier']);
});

test('what the question says is the words’ whole, their stops with them: nothing is put between or after two sentences', () => {
  const usedBy = (count: number, written: string, kept: boolean) => `${written}個の値が使っています。${kept ? '今の色を保ちます。' : '元の色に戻ります。'}`;
  for (const [followersKeep, want] of [[true, '2個の値が使っています。今の色を保ちます。'], [false, '2個の値が使っています。元の色に戻ります。']] as const) {
    app = newProbe<Colours>('E', COLOURS);
    const m = mount(h(MessagesProvider, { messages: { colour: { usedBy } }, children: h(App, { usedBy: () => 2, followersKeep }) }));
    toList();
    hit('Backspace');
    assert.equal(dom.document.getElementById(question().getAttribute('aria-describedby')!)!.textContent, want);
    m.unmount();
  }
});

test('a server draws the same, and the browser takes it over without a word', () => {
  const states: Partial<PaletteProps>[] = [
    { editable: true, usedBy: () => 2839 },
    { editable: true, groups: GROUPS },
    { editable: false },
    { editable: true, loading: true },
    { editable: true, value: [] },
    { editable: true, layout: 'compact' },
    { editable: true, layout: 'compact', loading: true },
  ];
  for (const state of states) {
    const tree = h(StrictMode, null, h(Palette, { label: 'Brand', value: COLOURS, onCommit: () => undefined, ...state } as PaletteProps));
    const html = renderToString(tree);
    const host = dom.document.createElement('div');
    host.innerHTML = html;
    dom.document.body.append(host);
    const wrong: unknown[] = [];
    const { error } = console;
    console.error = (...args: unknown[]) => wrong.push(args[0]);
    let drawn: ReturnType<typeof hydrateRoot> | null = null;
    act(() => {
      drawn = hydrateRoot(host, tree, { onRecoverableError: (e) => wrong.push(e) });
    });
    console.error = error;
    assert.equal(wrong.length, 0, `${JSON.stringify(state)}: ${String(wrong[0] ?? '')}`);
    assert.ok(host.querySelector('.pu-palette') !== null);
    act(() => drawn!.unmount());
    host.remove();
  }
});

/** The frames asked for and not yet run or taken back, while `does` runs. */
async function framesOf(does: (waiting: ReadonlySet<number>) => Promise<void>): Promise<void> {
  const waiting = new Set<number>();
  const { requestAnimationFrame: ask, cancelAnimationFrame: forget } = dom;
  dom.requestAnimationFrame = (run: FrameRequestCallback) => {
    const id: number = ask.call(dom, (now) => {
      waiting.delete(id);
      run(now);
    });
    waiting.add(id);
    return id;
  };
  dom.cancelAnimationFrame = (id: number) => {
    waiting.delete(id);
    forget.call(dom, id);
  };
  try {
    await does(waiting);
  } finally {
    dom.requestAnimationFrame = ask;
    dom.cancelAnimationFrame = forget;
  }
}

test('nothing of it is left when it goes, or its list with the last colour: no frame asked for, no line, no menu', () =>
  framesOf(async (waiting) => {
    const m = show();
    await grab('Sky');
    await carry(75);
    assert.ok(waiting.size > 0, 'a carry looks each frame whether to scroll');
    await act(async () => app.set([]));
    assert.equal(waiting.size, 0);
    assert.ok(!hit('Escape', {}, plus()).defaultPrevented, 'an Esc is no longer the drag’s');
    await act(async () => app.set(COLOURS));
    assert.deepEqual([lifted(), drop().hidden], ['', true]);
    toList();
    hit('ArrowDown');
    assert.equal(inHand(), 'Wheat', 'the keys are the list’s, with the pointer still down');
    await release(75);
    assert.equal(app.commits.length, 0);
    await grab('Sky');
    await carry(75);
    m.unmount();
    assert.equal(waiting.size, 0);
    assert.ok(!there('.pu-palette') && !there('[role="menu"]') && !there('.pu-popover'));
  }));

// ------------------------------------------------------------------------------------------------- the small mends

test('⇧ F10 of a colour scrolled out of sight: it is brought back, and its menu opens once that scroll has been told', async () => {
  show();
  const box = scrolled(56);
  // As a browser has it: a scroll is told as the next frame begins.
  let top = 0;
  const set = (to: number): void => {
    if (to !== top) dom.requestAnimationFrame(() => void box.dispatchEvent(new dom.Event('scroll')));
    top = to;
  };
  Object.defineProperty(box, 'scrollTop', { configurable: true, get: () => top, set });
  toList();
  box.scrollTop = 56;
  await frame();
  assert.equal(inHand(), 'Sky');
  assert.ok(hit('F10', { shiftKey: true }).defaultPrevented);
  await frame();
  await frame();
  assert.deepEqual([box.scrollTop, lines()], [0, ['Rename', 'Copy code', '—', 'Delete']]);
  assert.equal(q('[role="menu"]').getAttribute('aria-label'), 'Sky menu');
});

test('the field of a name gone from under who types in it, the keyboard is the list’s, or with that gone the button’s', async () => {
  const ways: [string, (m: Mounted) => void][] = [
    ['taken away', () => act(() => app.set(COLOURS.filter((colour) => colour.id !== 'b')))],
    ['no longer to be edited', (m) => m.render(h(App, { editable: false }))],
    ['swatches', (m) => m.render(h(App, { layout: 'compact' }))],
    ['coming again', (m) => m.render(h(App, { loading: true }))],
  ];
  for (const [why, go] of ways) {
    const m = show();
    toList();
    hit('ArrowDown');
    hit('Enter');
    same(active(), field());
    go(m);
    await rest();
    same(active(), list(), why);
    m.unmount();
  }
  show({}, { start: COLOURS.slice(0, 1) });
  toList();
  hit('Enter');
  act(() => app.set([]));
  await rest();
  same(active(), plus());
});

test('left by its field for something else, the keyboard is not taken back', async () => {
  show({ beside: h('input', { id: 'else' }) });
  toList();
  hit('ArrowDown');
  hit('Enter');
  act(() => q('#else').focus());
  await rest();
  same(active(), q('#else'));
  act(() => app.set(COLOURS.slice(0, 1)));
  await rest();
  same(active(), q('#else'));
});

test('a right click on what has no menu, a head, an empty group, the button, is never the browser’s; in a name’s field it is', async () => {
  let kept: boolean | undefined;
  const heard = (event: Event): void => void (kept = event.defaultPrevented);
  // The last to hear it is the window, after all that is in the page.
  const right = (el: Element): boolean | undefined => {
    kept = undefined;
    const event = rightClick(el);
    heard(event);
    return kept;
  };
  show({ groups: GROUPS }, { start: GROUPED });
  for (const part of ['.pu-palette__head', '.pu-palette__none', '.pu-palette__foot button']) assert.equal(right(q(part)), true, part);
  toList();
  hit('Enter');
  assert.equal(right(field()), false);
});

test('the codes keep their place while the opacity of the only one that has one is drawn away', async () => {
  show({}, { start: [...COLOURS, { id: 'e', name: 'Mist', value: '#dfe6ee80' }] });
  toList();
  hit('End');
  hit(' ');
  assert.ok(list().hasAttribute('data-clear'));
  act(() => app.set([...COLOURS, { id: 'e', name: 'Mist', value: '#dfe6ee' }]));
  assert.ok(list().hasAttribute('data-clear'), 'while its picker is open');
  hit('Escape', {}, picker());
  await rest();
  assert.ok(!there('.pu-popover'));
  assert.ok(!list().hasAttribute('data-clear'));
});

test('Space on a colour scrolled out of sight brings it back, and its picker stands beside it', async () => {
  show();
  const box = scrolled(56);
  toList();
  box.scrollTop = 56;
  hit(' ');
  await rest();
  assert.deepEqual([box.scrollTop, there('.pu-popover')], [0, true]);
});

test('a swatch brought into sight has its ring in sight too, which is wider than what is pressed of it', () => {
  show({ layout: 'compact' });
  const box = scrolled(56);
  rows().forEach((el, i) => (el.getBoundingClientRect = () => ({ top: TOP + 8 + i * 28 - box.scrollTop, bottom: TOP + 28 + i * 28 - box.scrollTop }) as DOMRect));
  toList();
  hit('End');
  assert.equal(box.scrollTop, 28 + 3 * 28 + 3 - 56);
  hit('Home');
  assert.equal(box.scrollTop, 8 - 3);
});

test('while a colour’s menu is open no tooltip of its row comes up over it: Esc closes the menu', async () => {
  show();
  toList();
  const name = row('Sky').querySelector('.pu-palette__name')!;
  Object.defineProperties(name, { scrollWidth: { configurable: true, value: 160 }, clientWidth: { configurable: true, value: 90 } });
  hit('F10', { shiftKey: true });
  for (const part of [row('Sky').querySelector('.pu-palette__lead')!, name]) {
    hover(row('Sky'));
    hover(part);
    await pass(1000);
    await frame();
    assert.ok(!there('.pu-tooltip'));
  }
  hit('Escape');
  assert.equal(lines().length, 0);
});
