// ChoiceTurn: the options of RestOptions with their sentence; two a row in a column, one row where there is room; and
// Full screen, where the same options speak in the place of those under it: a preview told once and taken back once.
import { dom, wheel } from './dom.test-helper.ts';
import { cleanup, fire, focusByKeys, hover, mount, moveOnto, press, rightClick, typeKey } from './render.test-helper.ts';
import { afterEach, beforeEach, mock, test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useLayoutEffect, useRef, useState, type JSX, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { ChoiceTurn, type ChoiceTurnProps } from './choice-turn.ts';
import type { RestOption } from './rest-options.ts';
import { useHistory, type History } from './use-history.ts';

const doc = dom.document;
beforeEach(() => mock.timers.enable({ apis: ['setTimeout'] }));
afterEach(() => {
  cleanup();
  mock.timers.tick(1000);
  doc.querySelector('[data-pop-ui-announcer]')?.remove();
  mock.timers.reset();
});

const OPTIONS: readonly RestOption[] = [
  { id: 'a', name: 'Violet', why: 'One soft light', picture: h('i') },
  { id: 'b', name: 'Slate', why: 'Nothing but the words', picture: h('i') },
  { id: 'c', name: 'Paper', why: 'Warm, with a grain', picture: h('i') },
];
const TEXT = 'Three grounds in your colours.';

/** A measure every element has, given by `of` until it is undone. */
function sizing(name: string, of: (el: HTMLElement) => number): () => void {
  const own = Object.getOwnPropertyDescriptor(dom.HTMLElement.prototype, name);
  Object.defineProperty(dom.HTMLElement.prototype, name, { configurable: true, get(this: HTMLElement) {
    return of(this);
  } });
  return () => {
    if (own) Object.defineProperty(dom.HTMLElement.prototype, name, own);
    else delete (dom.HTMLElement.prototype as unknown as Record<string, unknown>)[name];
  };
}

/** What the consumer hears, in the order it hears it. */
let heard: string[] = [];
beforeEach(() => void (heard = []));
/** A consumer that keeps what is kept, and says which one it had when a preview is told (as its picture would show). */
function Grounds(props: Partial<ChoiceTurnProps>): JSX.Element {
  const [kept, setKept] = useState<string | null>(props.kept ?? null);
  return h(ChoiceTurn, {
    text: TEXT,
    options: OPTIONS,
    ...props,
    kept,
    onPreview: (option) => void heard.push(option ? `show ${option.id}` : `back to ${kept}`),
    onKeep: (option) => {
      heard.push(`keep ${option.id}`);
      setKept(option.id);
    },
    onUnkeep: () => {
      heard.push('unkeep');
      setKept(null);
    },
  });
}

const turn = (): HTMLElement => doc.querySelector<HTMLElement>('.pu-choice')!;
const over = (): HTMLElement | null => doc.querySelector<HTMLElement>('.pu-choice__window');
const option = (id: string, inside: Element = turn()): HTMLButtonElement => inside.querySelector<HTMLButtonElement>(`[data-option="${id}"]`)!;
const fullscreen = (): HTMLButtonElement => turn().querySelector<HTMLButtonElement>('.pu-choice__fullscreen')!;
const on = (): Element => doc.activeElement!;
/** The pointer over an option, or away from it. */
const rest = (id: string, inside?: Element): void => moveOnto(option(id, inside));
const away = (id: string, inside?: Element): void => fire(option(id, inside), new dom.PointerEvent('pointerout', { bubbles: true, pointerType: 'mouse', pointerId: 1, relatedTarget: doc.body }));
const lines = (): (string | null)[] => Array.from(doc.querySelectorAll('.pu-menu__word')).map((el) => el.textContent);
const choose = (word: string): void => press(Array.from(doc.querySelectorAll('.pu-menu__line')).find((el) => el.querySelector('.pu-menu__word')!.textContent === word)!);

test('its sentence, the note under it, and the options in one group named by the sentence', () => {
  const m = mount(h(Grounds, { note: '8 made, 5 thrown away' }));
  assert.deepEqual(Array.from(turn().querySelectorAll('p')).map((p) => p.textContent), [TEXT, '8 made, 5 thrown away']);
  assert.equal(turn().querySelector('p')!.getAttribute('dir'), 'auto');
  const groups = m.host.querySelectorAll('[role="group"]');
  assert.equal(groups.length, 1);
  assert.equal(groups[0]!.getAttribute('aria-label'), TEXT);
  assert.equal(turn().hasAttribute('data-kept') || turn().hasAttribute('data-full'), false);
  m.render(h(Grounds, { key: 'named', label: 'Grounds' }));
  assert.equal(m.host.querySelector('[role="group"]')!.getAttribute('aria-label'), 'Grounds');
});

test('rest shows, leaving gives back, a press keeps, Undo this takes it back: each told once', () => {
  mount(h(Grounds, { keptExtra: h('button', { type: 'button', id: 'both' }, 'Keep both'), actions: h('button', { type: 'button', id: 'more' }, 'More like these') }));
  assert.ok(!doc.getElementById('both'));
  rest('a');
  away('a');
  rest('b');
  press(option('b'));
  assert.deepEqual(heard, ['show a', 'back to null', 'show b', 'keep b']);
  assert.equal(turn().getAttribute('data-kept'), 'true');
  // The consumer's buttons stand by Full screen, before and after.
  assert.deepEqual(Array.from(turn().querySelectorAll('.pu-restoptions__foot button')).map((el) => el.textContent), ['Undo this', 'Keep both', 'Full screen', 'More like these']);
  press(turn().querySelector('.pu-restoptions__foot button')!);
  assert.deepEqual(heard.slice(4), ['unkeep']);
  assert.equal(turn().hasAttribute('data-kept'), false);
  assert.deepEqual(Array.from(turn().querySelectorAll('.pu-restoptions__foot button')).map((el) => el.textContent), ['Full screen', 'More like these']);
});

test('the keyboard stays on Full screen as one is kept, and goes from Undo this to the options without showing one', () => {
  mount(h(Grounds, {}));
  const button = fullscreen();
  focusByKeys(button);
  press(option('b'));
  assert.ok(fullscreen() === button && on() === button);
  heard = [];
  focusByKeys(turn().querySelector<HTMLElement>('.pu-restoptions__foot button')!);
  fire(on(), new dom.MouseEvent('click', { bubbles: true, cancelable: true }));
  assert.ok(on() === option('a'));
  assert.deepEqual(heard, ['unkeep']);
});

test('two a row under 560 px of the turn itself, one row from there on; folded away it keeps its form', () => {
  let width = 0;
  let changed: () => void = () => undefined;
  const real = (dom as unknown as { ResizeObserver: unknown }).ResizeObserver;
  const undo = sizing('clientWidth', (el) => (el.classList.contains('pu-choice') ? width : 0));
  Object.defineProperty(dom, 'ResizeObserver', { configurable: true, writable: true, value: class {
    constructor(call: () => void) {
      changed = call;
    }
    observe(): void {}
    disconnect(): void {}
  } });
  try {
    const layout = (): string | null => turn().querySelector('.pu-restoptions')!.getAttribute('data-layout');
    const to = (px: number): void => {
      width = px;
      act(() => changed());
    };
    width = 559;
    mount(h(Grounds, {}));
    assert.equal(layout(), 'lead');
    to(560);
    assert.equal(layout(), 'row');
    to(0);
    assert.equal(layout(), 'row');
    to(340);
    assert.equal(layout(), 'lead');
    // The width at which it changes is a token.
    turn().style.setProperty('--pu-choice-wide', '300px');
    to(341);
    assert.equal(layout(), 'row');
  } finally {
    undo();
    Object.defineProperty(dom, 'ResizeObserver', { configurable: true, writable: true, value: real });
  }
});

/** Lays the window's words out as a browser would: what is said over the pictures takes another line in a narrow place,
 *  and the words of an option a line for every so many letters of a picture's width. */
function layOut(t: TestContext, page: { width: number; height: number }): { resize(to: { width: number; height: number }): void; grew(): void; watched(): number } {
  const px = (name: string): number => parseFloat(over()!.style.getPropertyValue(name)) || 0;
  const room = (): number => page.height - (page.width - px('--pu-choice-from') < 700 ? 90 : 60);
  const lines = (words: Element): number => Math.ceil((words.lastElementChild!.textContent!.length * 6) / (px('--pu-choice-picture') || page.width));
  const undo = [
    sizing('clientWidth', (el) => (el === over() || el.classList.contains('pu-choice__room') ? page.width : 0)),
    sizing('clientHeight', (el) => (el === over() ? page.height : el.classList.contains('pu-choice__room') ? room() : 0)),
    sizing('offsetHeight', (el) => (el.classList.contains('pu-restoptions__text') ? 18 + 15 * lines(el) : 0)),
  ];
  const real = (dom as unknown as { ResizeObserver: unknown }).ResizeObserver;
  const all = new Set<() => void>();
  /** Who watches how tall the options are, all of them. */
  const lists = new Set<() => void>();
  Object.defineProperty(dom, 'ResizeObserver', { configurable: true, writable: true, value: class {
    call: () => void;
    constructor(call: () => void) {
      this.call = call;
    }
    observe(el: Element): void {
      if (el.classList.contains('pu-choice__room')) all.add(this.call);
      if (el.classList.contains('pu-restoptions__list')) lists.add(this.call);
    }
    disconnect(): void {
      all.delete(this.call);
      lists.delete(this.call);
    }
  } });
  t.after(() => {
    for (const fn of undo) fn();
    Object.defineProperty(dom, 'ResizeObserver', { configurable: true, writable: true, value: real });
  });
  return {
    watched: () => all.size,
    grew() {
      for (const call of lists) act(call);
    },
    resize(to) {
      Object.assign(page, to);
      for (const call of all) act(call);
    },
  };
}
const written = (): string => ['--pu-choice-columns', '--pu-choice-picture', '--pu-choice-from'].map((name) => over()!.style.getPropertyValue(name)).join(' ');
const many = (count: number, why = 'One soft light'): RestOption[] => Array.from({ length: count }, (_, i) => ({ id: `o${i}`, name: `Way ${i + 1}`, why, picture: h('i') }));

test('Full screen gives every option whole, with the largest pictures there is room for, and follows the window', (t) => {
  const page = layOut(t, { width: 1344, height: 860 });
  // Its words take one line under a wide picture, and two under a narrow one.
  const why = 'The light comes in from the left, and the title waits for it.';
  const m = mount(h(Grounds, { options: many(5, why) }));
  press(fullscreen(), { clientX: 200, clientY: 200 });
  assert.equal(written(), '3 432px 0px', 'three and two');
  page.resize({ width: 604, height: 720 });
  assert.equal(written(), '2 244px 46px', 'two, two and one, as large as its height allows');
  page.resize({ width: 1344, height: 860 });
  assert.equal(written(), '3 432px 0px', 'and back again: nothing is left of the narrow one');
  // One more, and pictures of another shape, are reckoned with at once.
  m.render(h(Grounds, { options: many(4, why) }));
  assert.equal(written(), '2 615px 45px', 'what is said over them begins where they do');
  page.resize({ width: 604, height: 720 });
  page.resize({ width: 1344, height: 860 });
  assert.equal(written(), '2 615px 45px', 'as large as with words of one line');
  m.render(h(Grounds, { options: many(4, why), ratio: 1 }));
  assert.equal(written(), '4 318px 0px');
  typeKey(over()!, 'Escape');
  assert.equal(page.watched(), 0);
});

test('the words of its options arrive while it is open: the pictures give them their room, as if it had been opened with them', (t) => {
  const page = layOut(t, { width: 1344, height: 860 });
  const m = mount(h(Grounds, { options: many(5, 'One') }));
  press(fullscreen(), { clientX: 200, clientY: 200 });
  const short = written();
  const long = many(5, 'word '.repeat(160).trim());
  m.render(h(Grounds, { options: long }));
  page.grew();
  const grown = written();
  m.unmount();
  act(() => mock.timers.tick(600));
  mount(h(Grounds, { options: long }));
  press(fullscreen(), { clientX: 200, clientY: 200 });
  assert.notEqual(grown, short);
  assert.equal(grown, written());
});

test('words that take more lines under narrower pictures, and a sentence that does over them, come to rest', (t) => {
  const size = { width: 0, height: 0 };
  const page = layOut(t, size);
  for (const [width, height] of [[1000, 500], [740, 530]] as const)
    for (const count of [2, 3, 4, 7])
      for (const letters of [10, 60, 90, 150, 400]) {
        page.resize({ width, height });
        const m = mount(h(Grounds, { options: many(count, 'w'.repeat(letters)) }));
        press(fullscreen(), { clientX: 200, clientY: 200 });
        const at = written();
        const says = `${count} of ${letters} letters in ${width} by ${height}`;
        for (let again = 0; again < 2; again += 1) {
          page.resize(size);
          assert.equal(written(), at, says);
        }
        const [columns, picture] = at.split(' ').map(parseFloat) as [number, number];
        assert.ok(picture >= 200 && columns * picture + (columns - 1) * 24 <= width, `${says}: ${at}`);
        m.unmount();
        act(() => mock.timers.tick(600));
      }
});

test('F opens Full screen on the option in hand; the arrows show, ↵ keeps and closes, and the keyboard is on the one kept', () => {
  mount(h(Grounds, { onFull: (full: boolean) => void heard.push(`full ${full}`) }));
  focusByKeys(option('a'));
  assert.deepEqual(heard, ['show a']);
  const f = typeKey(option('a'), 'f');
  assert.equal(f.defaultPrevented, true);
  assert.equal(turn().getAttribute('data-full'), 'true');
  assert.equal(over()!.getAttribute('role'), 'dialog');
  assert.equal(over()!.getAttribute('aria-modal'), 'true');
  assert.equal(over()!.getAttribute('aria-label'), TEXT);
  assert.equal(turn().closest('[inert]') !== null, true, 'the page waits');
  assert.ok(on() === option('a', over()!));
  // The one that was shown is shown still: nothing told twice, and no null between.
  assert.deepEqual(heard, ['show a', 'full true']);
  typeKey(on(), 'ArrowRight');
  typeKey(on(), 'ArrowRight');
  assert.deepEqual(heard.slice(2), ['show b', 'show c']);
  heard = [];
  press(on(), { clientX: 500, clientY: 300 });
  assert.ok(!over());
  // The picture is given back once it is kept, to a consumer that knows of it.
  assert.deepEqual(heard, ['keep c', 'full false', 'back to c']);
  assert.ok(on() === option('c'), 'the keyboard is on the one kept');
  assert.equal(option('c').getAttribute('data-state'), 'kept');
});

test('one Esc gives the picture back and closes; the keyboard is where it was, and nothing is shown for that', () => {
  mount(h(Grounds, { onFull: (full: boolean) => void heard.push(`full ${full}`) }));
  focusByKeys(option('b'));
  typeKey(option('b'), 'f');
  typeKey(on(), 'ArrowRight');
  heard = [];
  typeKey(on(), 'Escape');
  assert.ok(!over());
  assert.deepEqual(heard, ['back to null', 'full false']);
  assert.ok(on() === option('b'));
  assert.equal(option('b').getAttribute('data-state'), 'rest');
  assert.ok(!turn().closest('[inert]'));
  // Opened again, the arrows go on from there.
  typeKey(option('b'), 'f');
  assert.deepEqual(heard.slice(2), ['full true', 'show b']);
  // With nothing shown Esc closes it as well.
  act(() => (on() as HTMLElement).blur());
  act(() => over()!.focus());
  heard = [];
  typeKey(over()!, 'Escape');
  assert.ok(!over());
  assert.deepEqual(heard, ['full false']);
});

test('opened by a press it shows nothing until one is rested on, and a double press keeps nothing', (t) => {
  mount(h(Grounds, {}));
  const button = fullscreen();
  // As a browser has it after a press: the button has the focus and shows no ring, nor does what gets the focus next.
  const matches = dom.Element.prototype.matches;
  dom.Element.prototype.matches = function (this: Element, selector: string) {
    return selector !== ':focus-visible' && matches.call(this, selector);
  } as typeof matches;
  t.after(() => void (dom.Element.prototype.matches = matches));
  act(() => button.focus());
  press(button, { clientX: 200, clientY: 200 });
  assert.ok(over());
  assert.ok(on() === option('a', over()!), 'the arrows begin at the first');
  assert.deepEqual(heard, []);
  // The window has come under a pointer that stays where it pressed.
  hover(option('b', over()!));
  assert.deepEqual(heard, []);
  press(option('b', over()!), { clientX: 202, clientY: 201 });
  assert.deepEqual(heard, [], 'the second press of a double press');
  assert.ok(over());
  rest('b', over()!);
  away('b', over()!);
  assert.deepEqual(heard, ['show b', 'back to null']);
  press(doc.querySelector('.pu-choice__close')!, { clientX: 700, clientY: 30 });
  assert.ok(!over());
  assert.ok(on() === button);
});

test('kept in the window, the picture is the one that was kept: not the option of the turn that lies under the pointer then', () => {
  mount(h(Grounds, {}));
  press(fullscreen(), { clientX: 200, clientY: 200 });
  heard = [];
  rest('b', over()!);
  press(option('b', over()!), { clientX: 400, clientY: 300 });
  assert.ok(!over());
  assert.deepEqual(heard, ['show b', 'keep b', 'back to b']);
  hover(option('c'));
  assert.equal(heard.length, 3);
  // They go to it themselves: that is a rest.
  rest('c');
  assert.equal(heard.at(-1), 'show c');
});

test('while it is open the options under it say nothing', () => {
  mount(h(Grounds, {}));
  rest('a');
  // F with the focus in the turn, the pointer resting on an option all the while.
  focusByKeys(fullscreen());
  typeKey(on(), 'f');
  assert.deepEqual(heard, ['show a']);
  typeKey(on(), 'ArrowRight');
  heard = [];
  // The browser says only now that the pointer has left what is covered.
  away('a');
  assert.deepEqual(heard, []);
  rest('c');
  assert.deepEqual(heard, []);
});

test('a press beside the window closes it; one that closes a menu of it does only that', () => {
  mount(h(Grounds, { onRefer: (one: RestOption) => void heard.push(`refer ${one.id}`) }));
  press(fullscreen(), { clientX: 10, clientY: 10 });
  const layer = doc.querySelector('.pu-choice__layer')!;
  rightClick(option('b', over()!));
  assert.deepEqual(lines(), ['Keep', 'Refer to this']);
  press(layer, { clientX: 900, clientY: 5 });
  assert.deepEqual(lines(), []);
  assert.ok(over());
  press(layer, { clientX: 900, clientY: 5 });
  assert.ok(!over());
  // What it is about goes with the next message, which is written under it.
  press(fullscreen(), { clientX: 10, clientY: 10 });
  mock.timers.tick(600);
  rightClick(option('c', over()!));
  choose('Refer to this');
  assert.deepEqual(heard.filter((one) => one.startsWith('refer')), ['refer c']);
  assert.ok(!over());
});

/** What of a press reaches a thing of the page, by the names of its events. */
function underneath(t: TestContext): string[] {
  const got: string[] = [];
  const thing = doc.createElement('div');
  thing.id = 'under';
  doc.body.append(thing);
  for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) thing.addEventListener(type, () => void got.push(type));
  t.after(() => thing.remove());
  return got;
}
/** A press as a browser makes it, each part of it on what lies there by then; what it answers is whether the focus may go. */
function parts(on: () => Element, at: { clientX: number; clientY: number }, to: () => Element = on): boolean {
  const more = { bubbles: true, cancelable: true, button: 0, ...at };
  fire(on(), new dom.PointerEvent('pointerdown', { ...more, pointerType: 'mouse', pointerId: 1, buttons: 1 }));
  const down = new dom.MouseEvent('mousedown', { ...more, buttons: 1, detail: 1 });
  fire(on(), down);
  const from = on();
  fire(to(), new dom.PointerEvent('pointerup', { ...more, pointerType: 'mouse', pointerId: 1 }));
  fire(to(), new dom.MouseEvent('mouseup', { ...more, detail: 1 }));
  // Where it began on one thing and ends on another, what holds them both hears of the click.
  let both: Element = from;
  while (!both.contains(to())) both = both.parentElement!;
  fire(both, new dom.MouseEvent('click', { ...more, detail: 1 }));
  return !down.defaultPrevented;
}

test('a press on the dim closes it as it ends there: nothing of it is the page’s, a second quick one neither, and the keyboard is on what opened it', (t) => {
  const got = underneath(t);
  mount(h(Grounds, {}));
  const button = fullscreen();
  act(() => button.focus());
  press(button, { clientX: 200, clientY: 200 });
  mock.timers.tick(600);
  const layer = doc.querySelector<HTMLElement>('.pu-choice__layer')!;
  fire(layer, new dom.PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerType: 'mouse', pointerId: 1, button: 0, clientX: 9, clientY: 9 }));
  assert.ok(over(), 'it has only begun');
  assert.ok(over()!.contains(on()));
  const there = (): Element => doc.querySelector('.pu-choice__layer') ?? doc.getElementById('under')!;
  assert.equal(parts(there, { clientX: 9, clientY: 9 }), false, 'and the focus stays where it was');
  assert.ok(!over());
  assert.ok(on() === button);
  parts(there, { clientX: 10, clientY: 9 });
  assert.deepEqual(got, []);
  mock.timers.tick(600);
  parts(there, { clientX: 10, clientY: 9 });
  assert.equal(got.length, 5, 'half a second later the page is pressed as ever');
});

test('begun in the window and let go on the dim, as words are selected, or the other way round, a press closes nothing', () => {
  mount(h(Grounds, { note: '8 made' }));
  press(fullscreen(), { clientX: 200, clientY: 200 });
  const layer = (): Element => doc.querySelector('.pu-choice__layer')!;
  const words = (): Element => doc.querySelector('.pu-choice__window .pu-choice__note')!;
  mock.timers.tick(600);
  parts(words, { clientX: 60, clientY: 60 }, layer);
  assert.ok(over());
  parts(layer, { clientX: 5, clientY: 60 }, words);
  assert.ok(over());
  assert.equal(parts(words, { clientX: 60, clientY: 60 }), true, 'its words can be selected');
  assert.ok(over());
});

test('the second press of a double press on its Close, or on the option that is kept, is not one on the page that comes there', (t) => {
  const got = underneath(t);
  mount(h(Grounds, {}));
  for (const what of [() => doc.querySelector('.pu-choice__close')!, () => option('b', over()!)]) {
    press(fullscreen(), { clientX: 200, clientY: 200 });
    mock.timers.tick(600);
    parts(() => (over() ? what() : doc.getElementById('under')!), { clientX: 700, clientY: 40 });
    assert.ok(!over());
    parts(() => doc.getElementById('under')!, { clientX: 701, clientY: 40 });
    assert.deepEqual(got, []);
    mock.timers.tick(600);
  }
});

test('the options are made anew while it is open: it closes, the keyboard is on their group, and it does not open by itself as others come', () => {
  for (const [density, keys] of [['compact', true], ['compact', false], ['touch', false]] as const) {
    heard = [];
    const page = (more: Partial<ChoiceTurnProps>): JSX.Element => h('div', { 'data-density': density }, h(Grounds, { onFull: (full: boolean) => void heard.push(`full ${full}`), ...more }));
    const m = mount(page({}));
    if (keys) {
      focusByKeys(option('b'));
      typeKey(option('b'), 'f');
    } else {
      act(() => fullscreen().focus());
      press(fullscreen(), { clientX: 200, clientY: 200 });
    }
    assert.equal(turn().getAttribute('data-full'), 'true');
    heard = [];
    m.render(page({ options: [], loading: 3 }));
    act(() => mock.timers.tick(600));
    assert.ok(!over() && !doc.querySelector('.pu-choice__sheet'));
    assert.deepEqual(heard.filter((one) => one.startsWith('full')), ['full false'], 'told once');
    assert.ok(on() === turn().querySelector('.pu-restoptions'), `${density}: ${on().className}`);
    assert.equal(on().getAttribute('aria-label'), TEXT);
    m.render(page({}));
    assert.ok(!turn().hasAttribute('data-full'));
    m.unmount();
  }
});

test('to be open from the first, it opens once its options are here', () => {
  const m = mount(h(Grounds, { options: [], loading: 3, defaultFull: true }));
  assert.ok(!over());
  m.render(h(Grounds, { defaultFull: true }));
  assert.ok(over());
});

test('Full screen has the theme, the density and the direction of the turn it is the larger form of', () => {
  mount(h('div', { 'data-theme': 'light', 'data-density': 'comfortable', dir: 'rtl' }, h(Grounds, {})));
  press(fullscreen(), { clientX: 10, clientY: 10 });
  const layer = doc.querySelector('.pu-choice__layer')!;
  assert.deepEqual(['data-theme', 'data-density', 'dir'].map((name) => layer.getAttribute(name)), ['light', 'comfortable', 'rtl']);
});

test('opened once more and left by Esc, the keyboard is on what opened it, not on what was kept the time before', () => {
  mount(h(Grounds, {}));
  focusByKeys(option('a'));
  typeKey(option('a'), 'f');
  typeKey(on(), 'ArrowRight');
  press(on(), { clientX: 500, clientY: 300 });
  assert.ok(on() === option('b'));
  mock.timers.tick(600);
  focusByKeys(fullscreen());
  typeKey(fullscreen(), 'f');
  assert.ok(over());
  typeKey(on(), 'Escape');
  assert.ok(on() === fullscreen());
});

test('the menu of an option keeps it, refers to it and shows it larger; with no `onRefer` the second line is not there', () => {
  const m = mount(h(Grounds, { onRefer: (one: RestOption) => void heard.push(`refer ${one.id}`) }));
  assert.equal(rightClick(option('b')).defaultPrevented, true);
  assert.deepEqual(lines(), ['Keep', 'Refer to this', 'Full screen']);
  choose('Refer to this');
  assert.deepEqual(heard.filter((one) => one.startsWith('refer')), ['refer b']);
  rightClick(option('b'));
  choose('Full screen');
  assert.ok(over());
  m.render(h(Grounds, { key: 'other' }));
  rightClick(option('b'));
  assert.deepEqual(lines(), ['Keep', 'Full screen']);
});

test('the one that is kept, pressed there again, closes it and keeps nothing twice', () => {
  mount(h(Grounds, { kept: 'b' }));
  focusByKeys(option('b'));
  typeKey(option('b'), 'f');
  assert.ok(on() === option('b', over()!));
  heard = [];
  press(on(), { clientX: 400, clientY: 300 });
  assert.ok(!over());
  assert.deepEqual(heard, ['back to b']);
  assert.ok(on() === option('b'));
});

test('the turn taken away, or Full screen closed from outside, gives the picture back once', () => {
  const m = mount(h('div', null, h(Grounds, {})));
  focusByKeys(option('a'));
  typeKey(option('a'), 'f');
  typeKey(on(), 'ArrowRight');
  heard = [];
  m.render(h('div', null));
  assert.deepEqual(heard, ['back to null']);
  assert.ok(!over());
  assert.ok(!doc.querySelector('[inert]'));

  // Held by the consumer: it asks, and stays until it is closed.
  m.render(h(Grounds, { full: true, onFull: (full: boolean) => void heard.push(`full ${full}`) }));
  rest('c', over()!);
  heard = [];
  typeKey(on(), 'Escape');
  assert.deepEqual(heard, ['back to null', 'full false']);
  assert.ok(over());
  rest('c', over()!);
  away('c', over()!);
  rest('c', over()!);
  heard = [];
  m.render(h(Grounds, { full: false }));
  assert.ok(!over());
  assert.deepEqual(heard, ['back to null']);
});

test('closed, it takes no focus from what the consumer has given it to: the field where the next message is written', () => {
  function Page(): JSX.Element {
    const field = useRef<HTMLInputElement | null>(null);
    const [full, setFull] = useState(false);
    const was = useRef(full);
    useLayoutEffect(() => {
      if (was.current && !full) field.current!.focus();
      was.current = full;
    }, [full]);
    return h('div', null, h('input', { ref: field, id: 'next' }), h(Grounds, { full, onFull: setFull, onRefer: () => undefined }));
  }
  mount(h(Page));
  act(() => option('a').focus());
  typeKey(on(), 'f');
  assert.ok(over());
  rightClick(option('b', over()!));
  choose('Refer to this');
  assert.ok(!over());
  assert.ok(on() === doc.getElementById('next'));
});

test('⇥ goes round inside the window, from an option reached by the arrows too; its keys are not the page’s', () => {
  mount(h(Grounds, {}));
  focusByKeys(option('a'));
  typeKey(option('a'), 'f');
  const close = doc.querySelector<HTMLElement>('.pu-choice__close')!;
  typeKey(on(), 'ArrowRight');
  typeKey(on(), 'ArrowRight');
  assert.equal(on().getAttribute('tabindex'), '-1');
  assert.equal(typeKey(on(), 'Tab').defaultPrevented, true);
  assert.ok(on() === close);
  assert.equal(typeKey(close, 'Tab').defaultPrevented, false, 'on to the options by the browser itself');
  assert.equal(typeKey(close, 'Tab', { shiftKey: true }).defaultPrevented, true);
  assert.ok(on() === option('a', over()!));
  act(() => over()!.focus());
  assert.equal(typeKey(over()!, 'Tab', { shiftKey: true }).defaultPrevented, true);
  assert.ok(on() === option('a', over()!));

  const page: string[] = [];
  const listen = (event: KeyboardEvent): void => void page.push(event.key);
  dom.addEventListener('keydown', listen as never);
  typeKey(on(), 'Backspace');
  typeKey(on(), 'f');
  dom.removeEventListener('keydown', listen as never);
  assert.deepEqual(page, []);
});

test('a key pressed there, or in a menu opened there, ends at its edge: neither the page nor what the turn stands in hears it, but for one held beside others and a release; ⌘ Z takes back what was done since it opened', () => {
  const told: string[] = [];
  const page = (event: KeyboardEvent): void => void told.push(`page ${event.type === 'keyup' ? 'up ' : ''}${event.key}`);
  let history!: History;
  function Editor(): JSX.Element {
    history = useHistory({ keys: true });
    return h('div', { onKeyDown: (event: ReactKeyboardEvent) => void told.push(`round ${event.key}`) }, h(Grounds, { onRefer() {} }));
  }
  const step = (label: string): void => act(() => void history.push({ label, undo: () => void told.push(`undone ${label}`), redo() {} }));
  doc.documentElement.setAttribute('data-os', 'mac');
  for (const type of ['keydown', 'keyup']) dom.addEventListener(type, page as never);
  try {
    mount(h(Editor));
    typeKey(option('a'), 'j');
    assert.deepEqual(told.splice(0), ['round j', 'page j']);
    step('before');
    act(() => option('a').focus());
    typeKey(on(), 'f');
    typeKey(on(), 'j');
    typeKey(on(), 'z', { metaKey: true });
    assert.deepEqual(told, []);
    step('since');
    typeKey(on(), 'z', { metaKey: true });
    assert.deepEqual(told.splice(0), ['undone since']);
    rightClick(option('b', over()!));
    assert.deepEqual(lines(), ['Keep', 'Refer to this']);
    typeKey(on(), 'Backspace');
    assert.deepEqual(told, []);
    typeKey(on(), 'Escape');
    typeKey(on(), 'Shift');
    fire(on(), new dom.KeyboardEvent('keyup', { bubbles: true, key: 'j' }));
    assert.deepEqual(told, ['page Shift', 'page up j']);
  } finally {
    for (const type of ['keydown', 'keyup']) dom.removeEventListener(type, page as never);
    doc.documentElement.removeAttribute('data-os');
  }
});

test('the page under the window does not scroll: not by a wheel beside it, nor by one over pictures that have room', () => {
  mount(h(Grounds, {}));
  const kept = (at: Element): boolean => wheel(at, { deltaY: 40 }).defaultPrevented;
  assert.equal(kept(turn()), false);
  act(() => option('a').focus());
  typeKey(on(), 'f');
  const room = over()!.querySelector<HTMLElement>('.pu-choice__room')!;
  assert.deepEqual([kept(doc.querySelector('.pu-choice__layer')!), kept(option('a', room))], [true, true]);
  // Pictures that do not fit scroll by it.
  room.style.overflowY = 'auto';
  Object.defineProperties(room, { scrollHeight: { value: 900 }, clientHeight: { value: 500 } });
  assert.equal(kept(option('a', room)), false);
  typeKey(on(), 'Escape');
  assert.ok(!over());
  assert.equal(kept(turn()), false, 'and it is the page’s again');
});

test('F typed in a field, held with ⌘ or going on from another press is not Full screen', () => {
  mount(h(Grounds, { actions: h('input', { id: 'field' }) }));
  typeKey(doc.getElementById('field')!, 'f');
  for (const more of [{ metaKey: true }, { ctrlKey: true }, { altKey: true }, { repeat: true }, { isComposing: true }]) {
    fire(option('a'), new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'f', code: 'KeyF', ...more }));
  }
  assert.ok(!over());
  // The same key where it types another letter.
  fire(option('a'), new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'а', code: 'KeyF' }));
  assert.ok(over());
});

test('while they are being made: still options, the foot stands and Full screen waits; with none there is only the sentence', () => {
  const m = mount(h(Grounds, { loading: 3, options: [] }));
  assert.equal(turn().querySelector('.pu-restoptions')!.getAttribute('aria-busy'), 'true');
  assert.equal(turn().querySelectorAll('.pu-restoptions__cell--coming').length, 3);
  assert.equal(turn().querySelector('p')!.textContent, TEXT);
  assert.equal(fullscreen().disabled, true);
  fire(turn(), new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'f', code: 'KeyF' }));
  assert.ok(!over());
  m.render(h(Grounds, { options: [], full: true }));
  assert.equal(turn().textContent, TEXT);
  assert.ok(!over());
});

test('under a finger Full screen is a sheet: it opens on its name, a tap shows, a second one keeps and closes', () => {
  mount(h('div', { 'data-density': 'touch' }, h(Grounds, {})));
  const sheet = (): HTMLElement | null => doc.querySelector<HTMLElement>('.pu-choice__sheet');
  press(fullscreen(), { pointerType: 'touch', clientX: 60, clientY: 500 });
  assert.ok(!over());
  assert.ok(sheet());
  assert.equal(on().className, 'pu-sheet__title');
  assert.equal(on().textContent, TEXT);
  assert.equal(sheet()!.getAttribute('aria-label'), TEXT);
  assert.deepEqual(heard, []);
  mock.timers.tick(600);
  press(option('b', sheet()!), { pointerType: 'touch', clientX: 60, clientY: 300 });
  assert.deepEqual(heard, ['show b']);
  press(option('b', sheet()!), { pointerType: 'touch', clientX: 60, clientY: 300 });
  assert.deepEqual(heard, ['show b', 'keep b', 'back to b']);
  // It goes down with its pictures in it, and says nothing more as it leaves.
  assert.ok(sheet()!.hasAttribute('data-closing'));
  assert.equal(sheet()!.querySelectorAll('.pu-restoptions__option').length, 3);
  act(() => mock.timers.tick(600));
  assert.ok(!sheet());
  assert.deepEqual(heard, ['show b', 'keep b', 'back to b']);
  // The one that is kept: its first tap shows it there, its second closes.
  press(fullscreen(), { pointerType: 'touch', clientX: 60, clientY: 500 });
  mock.timers.tick(600);
  heard = [];
  press(option('b', sheet()!), { pointerType: 'touch', clientX: 60, clientY: 300 });
  assert.deepEqual(heard, ['show b']);
  assert.equal(turn().getAttribute('data-full'), 'true');
  press(option('b', sheet()!), { pointerType: 'touch', clientX: 60, clientY: 300 });
  assert.equal(turn().hasAttribute('data-full'), false);
  assert.deepEqual(heard, ['show b', 'back to b']);
});

test('over the page the sentence stands whole, with its note: in the window and in the sheet', () => {
  for (const density of ['compact', 'touch']) {
    const m = mount(h('div', { 'data-density': density }, h(Grounds, { note: '8 made, 5 thrown away' })));
    press(fullscreen(), { clientX: 60, clientY: 500 });
    const head = doc.querySelector('.pu-choice__title, .pu-choice__sheet .pu-sheet__title')!;
    assert.deepEqual(Array.from(head.querySelectorAll('span')).map((el) => [el.className, el.textContent, el.getAttribute('dir')]), [['pu-choice__name', TEXT, 'auto'], ['pu-choice__note', '8 made, 5 thrown away', 'auto']], density);
    assert.equal(doc.querySelector('[role="dialog"]')!.getAttribute('aria-label'), TEXT);
    m.unmount();
    act(() => mock.timers.tick(600));
  }
});

test('no option is left while it is open: the keyboard is on the sentence, which says what it was about', () => {
  const m = mount(h(Grounds, {}));
  focusByKeys(option('b'));
  typeKey(option('b'), 'f');
  m.render(h(Grounds, { options: [] }));
  assert.ok(!over());
  assert.ok(on() === turn().querySelector('.pu-choice__text'));
  m.unmount();
  // Where the options themselves had it, it goes there as well.
  const n = mount(h(Grounds, {}));
  focusByKeys(option('b'));
  n.render(h(Grounds, { options: [] }));
  assert.ok(on() === turn().querySelector('.pu-choice__text'));
});

test('a turn taken away while its sheet is open takes the sheet with it, and its preview', () => {
  const m = mount(h('div', { 'data-density': 'touch' }, h('button', { type: 'button', id: 'before' }, 'Before'), h(Grounds, {})));
  press(fullscreen(), { pointerType: 'touch', clientX: 60, clientY: 500 });
  mock.timers.tick(600);
  press(option('b', doc.querySelector('.pu-choice__sheet')!), { pointerType: 'touch', clientX: 60, clientY: 300 });
  assert.deepEqual(heard, ['show b']);
  m.render(h('div', { 'data-density': 'touch' }, h('button', { type: 'button', id: 'before' }, 'Before')));
  assert.deepEqual(heard, ['show b', 'back to null']);
  assert.ok(!doc.querySelector('.pu-choice__sheet'));
  assert.ok(on() === null || on() === doc.body || on().isConnected);
});

test('the sheet opens with the one that is kept in view: its strip is moved, and not the page', () => {
  const proto = dom.HTMLElement.prototype;
  const at: Record<string, number> = { a: 18, b: 348, c: 678 };
  const inStrip = (el: HTMLElement): HTMLElement | null => el.closest<HTMLElement>('.pu-choice__sheet .pu-restoptions__list');
  proto.getBoundingClientRect = function (this: HTMLElement) {
    const id = this.getAttribute('data-option');
    const left = id ? at[id]! - (inStrip(this)?.scrollLeft ?? 0) : 0;
    const width = id ? 314 : 390;
    return { left, top: 0, right: left + width, bottom: 100, width, height: 100, x: left, y: 0, toJSON() {} } as DOMRect;
  };
  Object.defineProperties(proto, {
    clientWidth: { configurable: true, get: () => 390 },
    scrollWidth: { configurable: true, get(this: HTMLElement) { return this === inStrip(this) ? 1010 : 390; } },
  });
  try {
    for (const [kept, moved] of [['a', false], ['c', true]] as const) {
      const m = mount(h('div', { 'data-density': 'touch' }, h(Grounds, { kept })));
      press(fullscreen(), { pointerType: 'touch', clientX: 60, clientY: 500 });
      const strip = doc.querySelector<HTMLElement>('.pu-choice__sheet .pu-restoptions__list')!;
      assert.equal(strip.scrollLeft > 0, moved, kept);
      const { left, right } = option(kept, strip).getBoundingClientRect();
      assert.ok(left >= 0 && right <= 390, kept);
      assert.equal(on().className, 'pu-sheet__title');
      m.unmount();
      act(() => mock.timers.tick(600));
    }
  } finally {
    for (const name of ['getBoundingClientRect', 'clientWidth', 'scrollWidth']) delete (proto as unknown as Record<string, unknown>)[name];
  }
});

test('drawn on a server and taken over without a word; opened at first, the window comes with the page', async () => {
  const errors: unknown[] = [];
  const real = console.error;
  console.error = (...all: unknown[]) => void errors.push(all[0]);
  try {
    const tree = h(Grounds, { defaultFull: true, kept: 'b' });
    const host = doc.createElement('div');
    host.innerHTML = renderToString(tree);
    assert.equal(host.querySelector('.pu-restoptions')!.getAttribute('data-layout'), 'lead');
    assert.ok(!host.innerHTML.includes('pu-choice__window'));
    doc.body.append(host);
    let root!: ReturnType<typeof hydrateRoot>;
    await act(async () => {
      root = hydrateRoot(host, tree);
    });
    assert.ok(over());
    assert.deepEqual(errors, []);
    act(() => root.unmount());
    host.remove();
    // The same drawn by the page alone.
    mount(tree);
    assert.ok(over());
  } finally {
    console.error = real;
  }
});
