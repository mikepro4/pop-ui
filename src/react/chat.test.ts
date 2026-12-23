// Chat: the same elements in every housing, with what is typed, its caret, its files and the place in the talk; one place
// told for one drag, with nothing drawn on the way; where the keyboard goes as it folds and opens; its menu; what it says
// while it is folded; and what it is under a finger.
import { dom, pointer } from './dom.test-helper.ts';
import { afterEach, beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, StrictMode, useState, type JSX, type ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { inPage, standIn, type ChatStand } from './chat.test-helper.ts';
import { Chat, type ChatProps } from './chat.ts';
import { runFrame, useTestClock } from './clock.test-helper.ts';
import { handIn, pointerOn, pressOn, tidy } from './composer.test-helper.ts';
import { ChatList } from './chat-list.ts';
import { Composer, type ComposerProps } from './composer.ts';
import { IconButton } from './index.ts';
import { PlusIcon } from '../icons/icons.ts';
import { mount, rightClick, typeKey, watchListeners, type Mounted } from './render.test-helper.ts';
import { same } from './safe-assert.test-helper.ts';
import { SECOND_MS } from './second-press.ts';
import { Talk } from './talk.ts';
import type { Turn } from './talk-model.ts';

const TURNS: Turn[] = [
  { kind: 'said', id: 's1', text: 'Slower, please.' },
  { kind: 'answer', id: 'a1', by: 'Ada', state: 'done', text: 'It rests for a second now.' },
];
const PLACE = { x: 300, y: 100, w: 400, h: 500 };

let stand: ChatStand;
const told: [string, unknown][] = [];
const only = (name: string): unknown[] => told.filter(([what]) => what === name).map(([, value]) => value);
let renders = 0;
let set: (next: Partial<ChatProps> & { composerProps?: Partial<ComposerProps>; dir?: string; density?: string }) => void = () => {};

const pass = (ms: number): void =>
  act(() => {
    for (let at = 0; at < ms; at += 16) runFrame();
    mock.timers.tick(ms);
  });
useTestClock();
beforeEach(() => {
  mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 1_000_000 });
});
afterEach(() => {
  tidy();
  pass(2 * SECOND_MS);
  mock.timers.reset();
  stand?.undo();
  told.length = 0;
  renders = 0;
});

type Given = Partial<ChatProps> & { composerProps?: Partial<ComposerProps>; dir?: string; density?: string };

function Typed({ more }: { more: Partial<ComposerProps> | undefined }): JSX.Element {
  const [text, setText] = useState('');
  const [files, setFiles] = useState<string[]>([]);
  return h(Composer, {
    value: text,
    onChange: setText,
    onSend: () => setText(''),
    attachments: files.map((name) => ({ id: name, label: name })),
    onFiles: (all: readonly File[]) => setFiles((was) => [...was, ...all.map((file) => file.name)]),
    ...more,
  } as ComposerProps);
}

/** A chat in a page of an application's that gives back every housing it is asked for. */
function draw(given: Given = {}, options: Parameters<typeof standIn>[0] = {}): Mounted {
  stand = standIn({ drawn: true, ...options });
  dom.document.documentElement.setAttribute('data-os', 'mac');
  function Page(): ReactNode {
    const [now, setNow] = useState<Given>({ housing: 'floating', ...given });
    renders += 1;
    set = (next) => act(() => setNow((was) => ({ ...was, ...next })));
    const { composerProps, dir, density, ...props } = now;
    return h(
      'div',
      { className: 'holder', style: { position: 'relative' }, dir, 'data-density': density },
      h('input', { id: 'other' }),
      h(Chat, {
        title: 'Opening',
        children: h(Talk, { turns: TURNS }),
        composer: h(Typed, { more: composerProps }),
        onHousing: (housing) => {
          told.push(['housing', housing]);
          setNow((was) => ({ ...was, housing }));
        },
        onPlace: (place) => void told.push(['place', place]),
        onDockWidth: (width) => void told.push(['dock', width]),
        onLarge: (large) => void told.push(['large', large]),
        ...props,
      } as ChatProps),
    );
  }
  return mount(h(Page));
}

const q = (selector: string): HTMLElement => dom.document.querySelector<HTMLElement>(selector)!;
const all = (selector: string): HTMLElement[] => Array.from(dom.document.querySelectorAll<HTMLElement>(selector));
const named = (name: string): HTMLElement => all('.pu-chat button').find((el) => el.getAttribute('aria-label') === name)!;
const field = (): HTMLTextAreaElement => q('.pu-composer__input') as HTMLTextAreaElement;
const log = (): HTMLElement => q('.pu-talk__log');
const focused = (): Element | null => dom.document.activeElement;
const key = (keys: KeyboardEventInit = {}, at: Element = focused() ?? dom.document.body): boolean => {
  const event = new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'j', code: 'KeyJ', metaKey: true, ...keys });
  act(() => void at.dispatchEvent(event));
  return event.defaultPrevented;
};
/** A press by the keyboard on a button that has it. */
const byKeys = (el: HTMLElement): void => {
  act(() => el.focus());
  act(() => void el.dispatchEvent(new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail: 0 })));
};
const menuLines = (): string[] => all('[role^="menuitem"]').map((el) => el.querySelector('.pu-menu__label')?.textContent ?? el.textContent ?? '');
const said = (): string => q('[data-pop-ui-announcer]')?.textContent ?? '';

// -------------------------------------------------------------------------------------------- one thing in every form

test('it is the same elements in every housing, with the text, its caret, the files, the keyboard and the place in the talk', () => {
  draw({ composerProps: { attachments: [{ id: 'a', label: 'bay.png' }] }, defaultPlace: PLACE });
  const hand = handIn(field);
  act(() => field().focus());
  hand.type('half a line');
  field().setSelectionRange(5, 9);
  log().scrollTop = 120;
  const held = ['.pu-chat', '.pu-chat__frame', '.pu-chat__head', '.pu-composer__input', '.pu-composer__send', '.pu-talk__log', '.pu-chat__room', '[data-turn="a1"], .pu-talk__text'].map((selector) => ({ selector, el: q(selector) }));
  for (const next of [{ housing: 'docked' }, { housing: 'folded' }, { housing: 'floating' }, { large: true }, { housing: 'folded' }, { housing: 'docked', large: false }, { housing: 'floating' }] as const) {
    set(next);
    const say = JSON.stringify(next);
    for (const { selector, el } of held) same(q(selector), el, `${selector} in ${say}`);
    assert.deepEqual([field().value, field().selectionStart, field().selectionEnd, log().scrollTop], ['half a line', 5, 9, 120], say);
    same(focused(), field(), say);
    assert.equal(all('.pu-chat').length, 1);
    stand.glide()?.finish();
  }
});

test('a keyboard put to a tablet, or taken from it, makes it another thing, and what is typed goes on in its field', () => {
  // A field that holds its own text: nobody else could give it back.
  draw({ composerProps: { value: undefined, onChange: undefined } as unknown as Partial<ComposerProps> });
  const hand = handIn(field);
  act(() => field().focus());
  hand.type('half a line');
  set({ density: 'touch' });
  assert.equal(field().value, 'half a line', 'in the sheet');
  set({ density: 'compact' });
  assert.equal(field().value, 'half a line', 'and in the window again');
});

test('nothing is lost by it in a strict tree either, and a place given to it is in the first drawing', () => {
  stand = standIn({ drawn: true });
  const m = mount(h(StrictMode, null, h('div', { className: 'holder', style: { position: 'relative' } }, h(Chat, { housing: 'floating', title: 'Opening', children: null, composer: null, place: PLACE }))));
  assert.deepEqual(stand.seen(), PLACE);
  assert.equal(stand.glides(), 0);
  stand.size(1500, 800);
  assert.deepEqual(stand.seen(), PLACE);
  m.unmount();
});

test('a server says where it stands, and nothing it cannot know', () => {
  const html = (props: Partial<ChatProps>): string => renderToString(h(Chat, { housing: 'floating', title: 'Opening', children: null, composer: null, ...props }));
  assert.match(html({ place: PLACE }), /style="--pu-chat-inset:100px auto auto 300px;--pu-chat-w:400px;--pu-chat-h:500px"/);
  assert.match(html({ housing: 'docked', defaultDockWidth: 360 }), /style="--pu-chat-w:360px"/);
  for (const props of [{}, { place: PLACE, large: true }, { place: PLACE, housing: 'folded' }, { housing: 'docked' }] as const) assert.doesNotMatch(html(props), /--pu-chat-(inset|w|h):/, JSON.stringify(props));
});

test('its root says what it is: its housing, its size and its side, and a landmark with a name', () => {
  draw({ housing: 'docked' });
  const root = q('.pu-chat');
  assert.deepEqual([root.getAttribute('role'), root.getAttribute('aria-label'), root.dataset.housing, root.dataset['large'], root.dataset['side']], ['complementary', 'Chat', 'docked', undefined, undefined]);
  assert.equal(root.hasAttribute('data-fold'), false);
  set({ housing: 'floating', large: true, label: 'Ada', dock: { side: 'start' } });
  assert.deepEqual([root.getAttribute('aria-label'), root.dataset.housing, root.dataset['large'], root.dataset['side']], ['Ada', 'floating', '', 'start']);
  set({ housing: 'docked' });
  assert.equal(root.dataset['large'], undefined, 'a column has one size');
});

test('to another housing, or a place or a width that is given anew, it goes from where it is seen', () => {
  draw({ place: PLACE, dockWidth: 400 });
  const goes = (next: Given): unknown[] => {
    const from = stand.seen();
    const before = stand.glides();
    set(next);
    assert.deepEqual([stand.glides(), stand.seen()], [before + 1, from], JSON.stringify(next));
    stand.glide()!.finish();
    const { x, y, w, h: tall } = stand.seen();
    return [x, y, w, tall];
  };
  assert.deepEqual(goes({ place: { x: 40, y: 60, w: 400, h: 500 } }), [40, 60, 400, 500]);
  assert.deepEqual(goes({ housing: 'docked' }), [800, 0, 400, 800]);
  assert.deepEqual(goes({ dockWidth: 320 }), [880, 0, 320, 800]);
});

test('drawn again for anything else it is not measured: an answer that arrives draws it many times a second', () => {
  draw({ defaultPlace: PLACE });
  const frame = q('.pu-chat__frame');
  let measured = 0;
  const box = frame.getBoundingClientRect.bind(frame);
  frame.getBoundingClientRect = () => ((measured += 1), box());
  for (const last of ['The', 'The end', 'The end rests']) set({ last, title: last });
  assert.equal(measured, 0);
  set({ housing: 'docked' });
  assert.ok(measured > 0);
});

test('its element can be drawn by the application, which is told how it stands', () => {
  const seen: unknown[] = [];
  draw({ render: (props, state) => (seen.push({ ...state }), h('aside', props)) });
  assert.equal(q('.pu-chat').tagName, 'ASIDE');
  set({ large: true });
  set({ housing: 'folded' });
  assert.deepEqual([seen.at(0), seen.at(-1)], [{ housing: 'floating', large: false }, { housing: 'folded', large: false }]);
  assert.ok(seen.some((state) => JSON.stringify(state) === '{"housing":"floating","large":true}'));
});

// ----------------------------------------------------------------------------------------------- folding and opening

test('Fold folds it, and what opens it brings back what it was: by the line, by the field’s Open, by the key', () => {
  for (const housing of ['docked', 'floating'] as const) {
    for (const way of ['line', 'open', 'key'] as const) {
      const m = draw({ housing, last: 'It rests for a second now.' });
      pressOn(named('Fold the chat'));
      assert.deepEqual(only('housing'), ['folded']);
      pass(SECOND_MS);
      if (way === 'line') pressOn(q('.pu-chat__line'));
      else if (way === 'open') pressOn(q('.pu-composer__open'));
      else key();
      assert.deepEqual(only('housing'), ['folded', housing], `${housing} by ${way}`);
      told.length = 0;
      m.unmount();
      pass(SECOND_MS);
      stand.undo();
    }
  }
});

test('folded from the first, it opens to what it is asked to, floating when it is not', () => {
  draw({ housing: 'folded' });
  key();
  set({ housing: 'folded', openTo: 'docked' });
  key();
  assert.deepEqual(only('housing'), ['floating', 'floating'], 'and once opened, to what it was');
  tidy();
  stand.undo();
  told.length = 0;
  draw({ housing: 'folded', openTo: 'docked' });
  key();
  assert.deepEqual(only('housing'), ['docked']);
});

test('the key folds it and opens it from anywhere in the page, and is another one or none as it is asked', () => {
  draw();
  act(() => q('#other').focus());
  assert.equal(key(), true);
  assert.equal(key({ repeat: true }), true);
  assert.equal(key(), true);
  assert.deepEqual(only('housing'), ['folded', 'floating']);
  set({ keys: '⌘ K' });
  assert.equal(key(), false);
  assert.equal(key({ key: 'k', code: 'KeyK' }), true);
  set({ keys: false });
  assert.equal(key({ key: 'k', code: 'KeyK' }), false);
  assert.deepEqual(only('housing'), ['folded', 'floating', 'folded']);
});

test('one that is not asked for another housing neither folds nor hears the key', () => {
  draw({ onHousing: undefined } as unknown as Given);
  assert.equal(named('Fold the chat'), undefined);
  assert.equal(key(), false);
  rightClick(q('.pu-chat__head'));
  assert.ok(!menuLines().includes('Fold the chat'));
});

test('Fold shows its key, and the line and Fold are one press for a double one', () => {
  draw({ last: 'It rests.' });
  assert.equal(named('Fold the chat').getAttribute('aria-keyshortcuts'), 'Meta+J');
  pressOn(named('Fold the chat'));
  assert.equal(q('.pu-chat__line').getAttribute('aria-keyshortcuts'), 'Meta+J');
  // The second press of a double one lands on what has come under it.
  pressOn(q('.pu-chat__line'));
  assert.deepEqual(only('housing'), ['folded']);
  pass(SECOND_MS);
  pressOn(q('.pu-chat__line'));
  assert.deepEqual(only('housing'), ['folded', 'floating']);
});

// ---------------------------------------------------------------------------------------------- where the keyboard goes

test('opened by the person, the field has the keyboard, wherever it was', () => {
  for (const from of ['other', 'body', 'field'] as const) {
    draw({ housing: 'folded', last: 'It rests.' });
    act(() => (from === 'other' ? q('#other') : from === 'field' ? field() : q('#other')).focus());
    if (from === 'body') act(() => (focused() as HTMLElement).blur());
    key();
    same(focused(), field(), from);
    tidy();
    stand.undo();
  }
  draw({ housing: 'folded', last: 'It rests.' });
  byKeys(q('.pu-chat__line'));
  same(focused(), field(), 'by the line, which has gone');
});

test('opened by the application, or after the person has gone on to something else, it leaves the keyboard alone', () => {
  draw({ housing: 'folded' });
  act(() => q('#other').focus());
  set({ housing: 'floating' });
  same(focused(), q('#other'));
  // An application that opens it a moment after it was asked to.
  set({ housing: 'folded', onHousing: () => undefined });
  act(() => (focused() as HTMLElement).blur());
  key();
  act(() => q('#other').focus());
  set({ housing: 'floating' });
  same(focused(), q('#other'));
});

test('folded by the key, the field keeps what had the keyboard in the chat; what had it elsewhere keeps it', () => {
  draw();
  act(() => log().focus());
  key();
  same(focused(), field());
  key();
  act(() => q('#other').focus());
  key();
  same(focused(), q('#other'));
});

test('folded by a button’s own keys, or from its menu, the keyboard is on what brings it back', () => {
  draw();
  byKeys(named('Fold the chat'));
  same(focused(), q('.pu-composer__open'));
  pass(SECOND_MS);
  byKeys(q('.pu-composer__open'));
  same(focused(), field());
  act(() => named('Fold the chat').focus());
  typeKey(focused()!, 'F10', { shiftKey: true });
  act(() => all('[role="menuitem"]').find((el) => el.textContent?.includes('Fold the chat'))!.click());
  same(focused(), q('.pu-composer__open'));
});

test('a press on Fold, Larger or the line takes no keyboard from the field; and folded by the pointer from the talk, the page has it', () => {
  draw({ last: 'It rests.' });
  act(() => field().focus());
  assert.equal(pointerOn(named('Larger'), 'down'), true, 'the field keeps it');
  assert.equal(pressOn(named('Fold the chat')), true);
  same(focused(), field());
  pass(SECOND_MS);
  assert.equal(pointerOn(q('.pu-chat__line'), 'down'), true);
  key();
  act(() => log().focus());
  assert.equal(pressOn(named('Fold the chat')), false);
  same(focused(), dom.document.body);
});

// ------------------------------------------------------------------------------------------------------ by its head

/** A drag of the head from a point of it, by `dx` and `dy` pixels of the page. */
async function dragHead(dx: number, dy: number, { on = q('.pu-chat__head'), scale = 1, end = 'pointerup' }: { on?: Element; scale?: number; end?: string } = {}): Promise<void> {
  const from = inPage(PLACE.x + 60, PLACE.y + 20, scale);
  act(() => pointer(on, 'pointerdown', from.x, { y: from.y }));
  for (let i = 1; i <= 4; i += 1) {
    act(() => pointer(q('.pu-chat__head'), 'pointermove', from.x + (dx * i) / 4, { y: from.y + (dy * i) / 4 }));
    act(() => runFrame());
  }
  if (end) act(() => pointer(q('.pu-chat__head'), end, from.x + dx, { y: from.y + dy }));
}

test('dragged by its head it goes as far as the pointer, at any scale; nothing is drawn on the way, and its place is told once', async () => {
  for (const scale of [1, 0.5]) {
    const steps: unknown[] = [];
    draw({ defaultPlace: PLACE, onPlaceInput: (place) => void steps.push(place) }, { scale });
    const before = renders;
    await dragHead(100, 40, { scale, end: '' });
    assert.equal(renders, before, 'React draws nothing');
    assert.deepEqual(stand.seen(), { ...PLACE, x: 300 + 100 / scale, y: 100 + 40 / scale });
    assert.ok(steps.length >= 3);
    assert.deepEqual(only('place'), []);
    const at = inPage(PLACE.x + 60, PLACE.y + 20, scale);
    act(() => pointer(q('.pu-chat__head'), 'pointerup', at.x + 100, { y: at.y + 40 }));
    assert.deepEqual(only('place'), [{ ...PLACE, x: 300 + 100 / scale, y: 100 + 40 / scale }], `at ${scale}`);
    told.length = 0;
    tidy();
    stand.undo();
  }
});

test('a drag that begins on a button of the head, or on its title when that opens the list, moves nothing', async () => {
  draw({ defaultPlace: PLACE, actions: h(IconButton, { icon: PlusIcon, label: 'New' }), list: h('p', null, 'The others') });
  for (const on of [named('New'), named('Fold the chat').querySelector('svg')!, q('.pu-chat__title'), q('.pu-chat__name')]) {
    await dragHead(100, 40, { on });
    assert.deepEqual(stand.seen(), PLACE);
  }
  set({ list: undefined });
  await dragHead(100, 40, { on: q('.pu-chat__name') });
  assert.deepEqual(stand.seen(), { ...PLACE, x: 400, y: 140 }, 'a title that is only words is the head’s');
});

test('Esc in the middle of a drag puts it back where it was, and is not heard by the page', async () => {
  draw({ defaultPlace: PLACE });
  await dragHead(100, 40, { end: '' });
  const event = typeKey(q('.pu-chat__head'), 'Escape');
  assert.equal(event.defaultPrevented, true);
  stand.glide()!.finish();
  assert.deepEqual(stand.seen(), PLACE);
  assert.deepEqual(only('place'), []);
});

test('the key is deaf while the window is in the hand', async () => {
  draw({ defaultPlace: PLACE });
  await dragHead(100, 40, { end: '' });
  assert.equal(key(), true);
  assert.deepEqual(only('housing'), []);
  assert.equal(q('.pu-chat').dataset['dragging'], 'move');
});

test('a docked chat, and a large one, are not moved by their heads', async () => {
  draw({ housing: 'docked' });
  assert.equal(q('.pu-chat__head').hasAttribute('data-moves'), false);
  const listeners = watchListeners();
  act(() => pointer(q('.pu-chat__head'), 'pointerdown', 900, { y: 60 }));
  const heard = listeners.live();
  listeners.stop();
  assert.equal(heard, 0, 'a press on one is nothing to it');
  act(() => pointer(q('.pu-chat__head'), 'pointerup', 900, { y: 60 }));
  await dragHead(100, 40);
  assert.deepEqual(stand.seen(), { x: 860, y: 0, w: 340, h: 800 });
  set({ housing: 'floating', large: true });
  assert.equal(q('.pu-chat__head').hasAttribute('data-moves'), false);
  set({ large: false });
  assert.equal(q('.pu-chat__head').hasAttribute('data-moves'), true);
});

test('Larger is a button of the head, a double press on it, and a line of its menu; a column has none of them', () => {
  draw({ defaultPlace: PLACE });
  const twice = (el: Element): void => act(() => void el.dispatchEvent(new dom.MouseEvent('dblclick', { bubbles: true, cancelable: true })));
  pressOn(named('Larger'));
  assert.deepEqual([q('.pu-chat').dataset['large'], only('large')], ['', [true]]);
  pass(SECOND_MS);
  pressOn(named('Smaller'));
  assert.deepEqual([q('.pu-chat').dataset['large'], only('large')], [undefined, [true, false]]);
  twice(q('.pu-chat__head'));
  assert.equal(q('.pu-chat').dataset['large'], '');
  twice(q('.pu-chat__head'));
  twice(named('Fold the chat'));
  assert.equal(q('.pu-chat').dataset['large'], undefined, 'a button pressed twice is only that');
  rightClick(q('.pu-chat__head'));
  assert.equal(menuLines()[0], 'Larger');
  act(() => all('[role="menuitem"]')[0]!.click());
  assert.equal(q('.pu-chat').dataset['large'], '');
  told.length = 0;
  set({ housing: 'docked' });
  assert.equal(named('Smaller') ?? named('Larger'), undefined);
  twice(q('.pu-chat__head'));
  assert.deepEqual(only('large'), []);
});

test('its size is the application’s when that is given', () => {
  draw({ large: false });
  pressOn(named('Larger'));
  assert.deepEqual([only('large'), q('.pu-chat').dataset['large']], [[true], undefined]);
  set({ large: true });
  assert.equal(q('.pu-chat').dataset['large'], '');
});

// ------------------------------------------------------------------------------------------------------- its edges

test('a window has eight edges, two of which take the keyboard; a column has one; folded and large there are none', () => {
  draw({ defaultPlace: PLACE });
  const edges = (): string[] => all('.pu-chat > .pu-chat__edge').map((el) => el.dataset['edge']!);
  const kept = (): (string | null)[][] => all('.pu-chat > [role="separator"]').map((el) => [el.dataset['edge']!, el.getAttribute('aria-label'), el.getAttribute('aria-orientation'), el.getAttribute('aria-valuenow'), el.getAttribute('tabindex')]);
  assert.deepEqual(edges(), ['n', 'e', 's', 'w', 'ne', 'nw', 'se', 'sw']);
  assert.deepEqual(kept(), [['e', 'Resize the chat', 'vertical', '400', '0'], ['s', 'Resize the chat', 'horizontal', '500', '0']]);
  set({ housing: 'docked' });
  assert.deepEqual([edges(), kept()], [['dock'], [['dock', 'Resize the chat', 'vertical', '340', '0']]]);
  set({ housing: 'folded' });
  assert.deepEqual(edges(), []);
  set({ housing: 'floating', large: true });
  assert.deepEqual(edges(), []);
});

test('in a page that reads from the right the end of a window is its left', () => {
  draw({ defaultPlace: PLACE, dir: 'rtl' });
  assert.deepEqual(all('.pu-chat > [role="separator"]').map((el) => [el.dataset['edge'], el.getAttribute('aria-valuenow')]), [['s', '500'], ['w', '400']]);
  rightClick(q('.pu-chat__head'));
  assert.deepEqual(menuLines().slice(2, 4), ['Move to the top right', 'Move to the top left']);
});

test('an edge is pulled by the pointer and moved by its keys, which go no further than it', () => {
  draw({ defaultPlace: PLACE });
  const end = q('[data-edge="e"]');
  const heard: string[] = [];
  const listen = (event: KeyboardEvent): void => void heard.push(event.key);
  dom.document.addEventListener('keydown', listen);
  assert.equal(typeKey(end, 'ArrowRight').defaultPrevented, true);
  assert.equal(typeKey(end, 'ArrowRight', { altKey: true }).defaultPrevented, false);
  assert.equal(typeKey(end, 'a').defaultPrevented, false);
  dom.document.removeEventListener('keydown', listen);
  assert.deepEqual(heard, ['ArrowRight', 'a'], 'what is not its own goes on');
  assert.deepEqual(only('place'), [{ ...PLACE, w: 408 }]);
  act(() => pointer(end, 'pointerdown', 900, { y: 300 }));
  act(() => pointer(end, 'pointermove', 930, { y: 300 }));
  act(() => runFrame());
  assert.equal(end.querySelector('.pu-chat__tag')!.textContent, '438 × 500');
  act(() => pointer(end, 'pointerup', 930, { y: 300 }));
  assert.deepEqual(only('place').at(-1), { ...PLACE, w: 438 });
  act(() => void end.dispatchEvent(new dom.MouseEvent('dblclick', { bubbles: true })));
  assert.deepEqual(only('place').at(-1), { ...PLACE, w: 380 });
});

test('a press on its head or on an edge takes no keyboard from the field', () => {
  draw({ defaultPlace: PLACE });
  const pressed = (): boolean[] => [q('.pu-chat__head'), q('[data-edge="e"]'), q('[data-edge="nw"]'), q('[data-edge="field"]')].map((el) => pointerOn(el, 'down'));
  act(() => field().focus());
  assert.deepEqual(pressed(), [true, true, true, true]);
  same(focused(), field());
  act(() => log().focus());
  assert.deepEqual(pressed(), [false, false, false, false], 'and is a press like any other where the field has none');
  same(focused(), log(), 'nor is one on the edge of the field a press on the field');
});

// ------------------------------------------------------------------------------------------- the top edge of its field

const fieldEdge = (): HTMLElement => q('[data-edge="field"]');
/** The least that the field was made. */
const least = (): string => q('.pu-composer').style.getPropertyValue('--pu-composer-least');
const pull = (by: number, end = 'pointerup'): void => {
  act(() => pointer(fieldEdge(), 'pointerdown', 500, { y: 400 }));
  act(() => pointer(fieldEdge(), 'pointermove', 500, { y: 400 - by }));
  act(() => runFrame());
  if (end) act(() => pointer(fieldEdge(), end, 500, { y: 400 - by }));
};

test('pulled by its top edge the field is as tall as it was made, with nothing drawn anew, up to half of the window', () => {
  draw({ defaultPlace: PLACE });
  const page = dom.document.documentElement;
  const before = renders;
  assert.equal(least(), '0px');
  pull(60, '');
  assert.deepEqual([least(), page.getAttribute('data-pu-gesture')], ['80px', 'edge-row']);
  act(() => pointer(fieldEdge(), 'pointerup', 500, { y: 340 }));
  assert.deepEqual([least(), page.hasAttribute('data-pu-gesture')], ['80px', false]);
  pull(900);
  assert.equal(least(), '250px');
  pull(-200);
  assert.equal(least(), '50px');
  pull(-200);
  assert.equal(least(), '0px', 'one line, or less, is as tall as its text');
  act(() => field().focus());
  handIn(field).type('one\ntwo\nthree');
  pull(20);
  assert.equal(least(), '80px', 'from where its text has it');
  act(() => void fieldEdge().dispatchEvent(new dom.MouseEvent('dblclick', { bubbles: true })));
  assert.deepEqual([least(), renders], ['0px', before]);
});

test('Esc while it is pulled puts it back, and so does whatever takes the pointer', () => {
  draw({ defaultPlace: PLACE });
  pull(60);
  pull(40, '');
  assert.equal(least(), '120px');
  assert.equal(typeKey(fieldEdge(), 'Escape').defaultPrevented, true);
  assert.deepEqual([least(), dom.document.documentElement.hasAttribute('data-pu-gesture')], ['80px', false]);
  pull(40, 'pointercancel');
  assert.equal(least(), '80px');
  // Gone in the middle of it, it leaves the page its cursor.
  pull(40, '');
  set({ housing: 'folded' });
  assert.equal(dom.document.documentElement.hasAttribute('data-pu-gesture'), false);
});

test('its keys make it a line taller and shorter, and say how tall it is', () => {
  draw({ defaultPlace: PLACE });
  const says = (): (string | null)[] => {
    stand.look();
    return ['valuenow', 'valuemin', 'valuemax', 'valuetext'].map((name) => fieldEdge().getAttribute(`aria-${name}`));
  };
  assert.deepEqual([fieldEdge().getAttribute('role'), fieldEdge().getAttribute('aria-label'), fieldEdge().getAttribute('aria-orientation'), fieldEdge().tabIndex], ['separator', 'Resize the field', 'horizontal', 0]);
  assert.deepEqual(says(), ['20', '20', '250', '20 px']);
  const by = (name: string, more: KeyboardEventInit = {}): string => (assert.equal(typeKey(fieldEdge(), name, more).defaultPrevented, true, name), least());
  assert.deepEqual([by('ArrowUp'), by('ArrowUp', { shiftKey: true }), by('ArrowDown'), by('End'), by('ArrowUp')], ['40px', '140px', '120px', '240px', '240px']);
  assert.deepEqual(says(), ['240', '20', '250', '240 px']);
  assert.deepEqual([by('Home'), by('ArrowUp'), by('Enter'), by('ArrowDown')], ['0px', '40px', '0px', '0px']);
  for (const other of ['ArrowLeft', 'a', 'Tab']) assert.equal(typeKey(fieldEdge(), other).defaultPrevented, false, other);
});

test('folded there is no such edge; opened again, or with another chat’s field in it, the field is as tall as it was made', () => {
  draw({ defaultPlace: PLACE, composer: h(Typed, { key: 'one', more: undefined }) });
  pull(60);
  set({ housing: 'folded' });
  assert.equal(fieldEdge(), null);
  set({ housing: 'docked' });
  assert.equal(least(), '80px');
  set({ composer: h(Typed, { key: 'two', more: undefined }) });
  assert.equal(least(), '80px');
});

// -------------------------------------------------------------------------------------------------------- its menu

test('a right click on it opens its own menu, whose corners are of a window and tell where it stands', () => {
  draw({ defaultPlace: PLACE, menu: [{ id: 'clear', label: 'Clear the talk' }] });
  rightClick(q('.pu-chat__head'));
  assert.deepEqual(menuLines(), ['Larger', 'Fold the chat⌘J', 'Move to the top left', 'Move to the top right', 'Move to the bottom left', 'Move to the bottom right', 'Clear the talk']);
  act(() => all('[role="menuitem"]')[4]!.click());
  assert.deepEqual(only('place'), [{ x: 8, y: 292, w: 400, h: 500 }]);
  rightClick(q('.pu-chat__head'));
  assert.deepEqual(all('[role="menuitem"]').map((el) => el.getAttribute('aria-disabled') === 'true'), [false, false, false, false, true, false, false]);
  for (const [next, lines] of [[{ housing: 'docked' }, ['Fold the chat⌘J', 'Clear the talk']], [{ housing: 'folded' }, ['Open the chat⌘J', 'Clear the talk']], [{ housing: 'floating', large: true }, ['Smaller', 'Fold the chat⌘J', 'Clear the talk']]] as const) {
    act(() => typeKey(focused()!, 'Escape'));
    set({ last: 'It rests.', ...next });
    rightClick(next.housing === 'folded' ? q('.pu-chat__line') : q('.pu-chat__head'));
    assert.deepEqual(menuLines(), lines);
  }
});

test('⇧ F10 opens it from anything in the chat that has no menu of its own, and in the field it is the field’s', () => {
  draw({ defaultPlace: PLACE });
  act(() => named('Fold the chat').focus());
  assert.equal(typeKey(focused()!, 'F10', { shiftKey: true }).defaultPrevented, true);
  assert.equal(menuLines()[0], 'Larger');
  act(() => typeKey(focused()!, 'Escape'));
  act(() => field().focus());
  typeKey(field(), 'F10', { shiftKey: true });
  assert.ok(!menuLines().includes('Larger'));
});

test('a right click in the talk where no turn answers is the window’s, and one in the field is not', () => {
  draw({ defaultPlace: PLACE });
  assert.equal(rightClick(log()).defaultPrevented, true);
  assert.equal(menuLines()[0], 'Larger');
  act(() => typeKey(focused()!, 'Escape'));
  rightClick(field());
  assert.ok(!menuLines().includes('Larger'));
});

test('in a field of the application’s that stands in it, both are the browser’s', () => {
  draw({ defaultPlace: PLACE, children: h('input', { id: 'inside' }) });
  assert.equal(rightClick(q('#inside')).defaultPrevented, false);
  act(() => q('#inside').focus());
  assert.equal(typeKey(q('#inside'), 'F10', { shiftKey: true }).defaultPrevented, false);
  assert.deepEqual(menuLines(), []);
});

// ------------------------------------------------------------------------------------------------ while it is folded

const LINE = 'The last scene now rests for a second and a half.';

test('folded, the last answer is one line over the field, whatever it was written on; with nothing to say there is none', () => {
  draw({ housing: 'folded', last: `  The last scene now\n\nrests for a second\n and a half.  ` });
  const line = q('.pu-chat__line');
  assert.deepEqual([line.querySelector('.pu-chat__said')!.textContent, line.getAttribute('aria-label')], [LINE, `Open the chat: ${LINE}`]);
  assert.equal(line.querySelector('.pu-chat__said')!.getAttribute('dir'), 'auto');
  assert.equal(line.querySelector('.pu-spinner'), null);
  set({ last: ' \n ' });
  assert.equal(q('.pu-chat__line'), null);
  set({ last: 'a'.repeat(5000) });
  assert.equal(q('.pu-chat__said').textContent!.length, 300, 'no more of it than a line can hold');
  set({ housing: 'floating' });
  assert.equal(q('.pu-chat__line'), null, 'open, what was said is in the talk');
});

test('while work goes on the line says its step and counts its seconds, with nothing drawn anew', () => {
  draw({ housing: 'folded', last: LINE, working: { step: 'Easing its entrance', startedAt: 1_000_000 - 12_000 } });
  const line = q('.pu-chat__line');
  assert.ok(line.querySelector('.pu-spinner'));
  assert.deepEqual([line.querySelector('.pu-chat__said')!.textContent, line.querySelector('.pu-chat__seconds')!.textContent], ['Easing its entrance', '12 s']);
  const before = renders;
  pass(3000);
  assert.deepEqual([line.querySelector('.pu-chat__seconds')!.textContent, renders], ['15 s', before]);
  set({ working: { step: '' } });
  assert.deepEqual([q('.pu-chat__said').textContent, q('.pu-chat__seconds')], ['Working', null]);
  set({ working: { step: 'Easing', startedAt: Number.NaN } });
  assert.equal(q('.pu-chat__seconds'), null, 'a time that is none is not counted from');
  set({ working: null });
  assert.equal(q('.pu-chat__said').textContent, LINE);
});

test('an answer that comes while it is folded is said once, as a whole, when it has stood still for a second', () => {
  draw({ last: 'The first answer.' });
  set({ last: 'The first answer, and more.' });
  set({ housing: 'folded' });
  pass(3000);
  assert.equal(said(), '', 'what was there when it was folded was heard in the talk');
  for (const words of ['The', 'The end', 'The end rests', 'The end rests now.']) {
    set({ last: words });
    pass(400);
  }
  assert.equal(said(), '');
  pass(1000);
  assert.equal(said(), 'The end rests now.');
  q('[data-pop-ui-announcer]').textContent = '';
  set({ last: ' The end  rests now.' });
  pass(3000);
  assert.equal(said(), '', 'the same words are no news');
  set({ last: 'It is work that goes on.', working: { step: 'Easing' } });
  pass(3000);
  assert.equal(said(), '', 'nothing while it works');
  set({ working: null });
  pass(1000);
  assert.equal(said(), 'It is work that goes on.');
  q('[data-pop-ui-announcer]').textContent = '';
  set({ last: 'Another.' });
  set({ housing: 'floating' });
  pass(3000);
  assert.equal(said(), '', 'open, it is the talk’s to say');
});

// ------------------------------------------------------------------------------------------------- folded to a button

const round = (): HTMLElement => q('.pu-chatbutton');

test('folded to a button it is only that: no landmark, no line, and its field as it was, though not to be seen', () => {
  draw({ foldTo: 'button', last: LINE, defaultPlace: PLACE });
  const hand = handIn(field);
  act(() => field().focus());
  hand.type('half a line');
  field().setSelectionRange(5, 9);
  log().scrollTop = 120;
  const held = ['.pu-chat', '.pu-chat__frame', '.pu-composer__input', '.pu-talk__log', '[data-edge="field"]'].map((selector) => ({ selector, el: q(selector) }));
  set({ housing: 'folded' });
  const root = q('.pu-chat');
  assert.deepEqual([root.getAttribute('role'), root.getAttribute('aria-label'), root.dataset['fold'], q('.pu-chat__line')], [null, null, 'button', null]);
  assert.equal(q('.pu-composer').hasAttribute('data-housing'), false, 'its field is not told that it is folded: nobody sees it');
  set({ housing: 'docked' });
  for (const { selector, el } of held) if (selector !== '[data-edge="field"]') same(q(selector), el, selector);
  assert.deepEqual([field().value, field().selectionStart, field().selectionEnd, log().scrollTop], ['half a line', 5, 9, 120]);
  assert.deepEqual([root.getAttribute('role'), root.dataset['fold'], round()], ['complementary', undefined, null]);
  set({ housing: 'folded', foldTo: 'field' });
  assert.deepEqual([root.dataset['fold'], Boolean(q('.pu-chat__line')), q('.pu-composer').dataset['housing']], ['field', true, 'folded']);
});

test('the button opens what was folded, and shows the chat’s key where it has one', () => {
  draw({ foldTo: 'button', housing: 'docked' });
  pressOn(named('Fold the chat'));
  assert.equal(round().getAttribute('aria-keyshortcuts'), 'Meta+J');
  pressOn(round());
  assert.deepEqual(only('housing'), ['folded'], 'the second press of a double one opens nothing');
  pass(SECOND_MS);
  pressOn(round());
  assert.deepEqual(only('housing'), ['folded', 'docked']);
  same(focused(), field());
  set({ housing: 'folded', keys: false });
  assert.equal(round().hasAttribute('aria-keyshortcuts'), false);
});

test('folded to it, the keyboard is on it when the chat had it, but not by the pointer', () => {
  draw({ foldTo: 'button' });
  act(() => field().focus());
  key();
  same(focused(), round(), 'by the key');
  key();
  same(focused(), field());
  byKeys(named('Fold the chat'));
  same(focused(), round(), 'by Fold’s own keys');
  pass(SECOND_MS);
  key();
  pressOn(named('Fold the chat'));
  same(focused(), dom.document.body, 'by the pointer it is the page’s');
  set({ housing: 'floating' });
  act(() => field().focus());
  set({ housing: 'folded' });
  same(focused(), round(), 'by the application, out of a field that is gone from sight');
  set({ housing: 'floating' });
  act(() => q('#other').focus());
  key();
  same(focused(), q('#other'));
});

test('it says that work goes on, and that an answer waits: one that has come since it was folded, until it is opened', () => {
  draw({ foldTo: 'button', last: 'The first answer.' });
  const state = (next?: Given): string => {
    if (next) set(next);
    return round().dataset['state']!;
  };
  assert.equal(state({ housing: 'folded' }), 'idle', 'what was there has been read');
  assert.equal(state({ last: ' The first  answer.' }), 'idle');
  assert.equal(state({ last: 'The second.' }), 'unread');
  assert.equal(state({ working: { step: 'Easing' } }), 'working');
  set({ housing: 'floating' });
  set({ working: null });
  assert.equal(state({ housing: 'folded' }), 'idle', 'opened, it has been read');
  // Work that ends has made something, whatever the line says; also work that went on as it was folded.
  assert.equal(state({ working: { step: 'Easing' } }), 'working');
  assert.equal(state({ working: null }), 'unread');
  set({ housing: 'floating', working: { step: 'Easing' } });
  assert.equal(state({ housing: 'folded' }), 'working');
  assert.equal(state({ working: null }), 'unread');
  set({ housing: 'floating', last: '' });
  assert.equal(state({ housing: 'folded' }), 'idle');
});

test('a right click on it is the chat’s own menu', () => {
  draw({ foldTo: 'button', housing: 'folded' });
  rightClick(round());
  assert.deepEqual(menuLines(), ['Open the chat⌘J']);
});

test('under a finger the sheet has no height and the button stands in it; what is typed comes back with the sheet', () => {
  draw({ foldTo: 'button', housing: 'floating', density: 'touch', last: LINE });
  act(() => field().focus());
  handIn(field).type('half a line');
  set({ housing: 'folded' });
  const sheet = q('.pu-sheet');
  assert.deepEqual([sheet.dataset['detent'], sheet.style.getPropertyValue('--pu-sheet-h'), q('.pu-chat').dataset['fold']], ['peek', '0px', 'button']);
  assert.ok(sheet.contains(round()));
  same(focused(), dom.document.body, 'the screen’s keyboard goes');
  pressOn(round());
  assert.deepEqual([only('housing'), q('.pu-sheet').dataset['detent'], field().value, round()], [['floating'], 'half', 'half a line', null]);
  assert.notEqual(q('.pu-sheet').style.getPropertyValue('--pu-sheet-h'), '0px');
});

// ------------------------------------------------------------------------------------------------------- the files

/** A drag of the system's over an element, or let go on it. */
function carry(el: Element, type: 'dragenter' | 'dragover' | 'drop' | 'dragleave', names: string[] = ['bay.png']): Event {
  const event = new dom.Event(type, { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'dataTransfer', { value: { types: ['Files'], files: names.map((name) => new dom.File(['x'], name)), items: [], dropEffect: 'none', getData: () => '' } });
  Object.defineProperty(event, 'relatedTarget', { value: null });
  act(() => void el.dispatchEvent(event));
  return event;
}
const chips = (): string[] => all('.pu-composer__chip').map((el) => el.textContent ?? '');

test('files let go anywhere on it go with the message, once, and the field shows where they go while they are held over it', () => {
  draw({ last: LINE });
  for (const housing of ['floating', 'docked', 'folded'] as const) {
    set({ housing });
    for (const over of [log(), q('.pu-chat__head'), q('.pu-composer__box'), field()]) {
      carry(over, 'dragenter');
      assert.equal(q('.pu-composer').hasAttribute('data-over'), true, housing);
      const before = chips().length;
      assert.equal(carry(over, 'drop', ['bay.png', 'dune.png']).defaultPrevented, true);
      assert.equal(chips().length, before + 2, 'once, though both the field and the window hear of it');
      assert.equal(q('.pu-composer').hasAttribute('data-over'), false);
    }
  }
});

test('a field that takes no files takes none that are let go on the talk; and the browser does not open them', () => {
  draw({ composerProps: { onFiles: undefined } as unknown as Partial<ComposerProps> });
  const event = carry(log(), 'dragover');
  assert.deepEqual([event.defaultPrevented, (event as DragEvent).dataTransfer!.dropEffect, q('.pu-composer').hasAttribute('data-over')], [true, 'none', false]);
  assert.equal(carry(log(), 'drop').defaultPrevented, true);
  assert.deepEqual(chips(), []);
});

// ---------------------------------------------------------------------------------------------------- the other chats

test('its title opens the other chats under the head, and says so; with none of them it is words', () => {
  draw({ list: h('button', { id: 'second' }, 'The second'), onListOpen: (open) => void told.push(['list', open]) });
  const title = (): HTMLElement => q('.pu-chat__title');
  assert.deepEqual([title().tagName, title().getAttribute('aria-expanded')], ['BUTTON', 'false']);
  act(() => title().click());
  assert.equal(title().getAttribute('aria-expanded'), 'true');
  assert.ok(q('.pu-chat__list #second'));
  assert.equal(q('.pu-popover').getAttribute('aria-label'), 'Chats');
  act(() => title().click());
  assert.equal(q('.pu-chat__list'), null);
  assert.deepEqual(only('list'), [true, false]);
  set({ list: undefined });
  assert.equal(title().tagName, 'DIV');
});

test('its list closes as it folds, stays shut while it is folded, and is the application’s to open where that says so', () => {
  draw({ list: h('p', null, 'The others'), onListOpen: (open) => void told.push(['list', open]) });
  key();
  key();
  assert.deepEqual([only('housing').length, only('list')], [2, []], 'nothing is told of a list that was not open');
  told.length = 0;
  act(() => q('.pu-chat__title').click());
  key({}, q('.pu-chat__title'));
  assert.deepEqual([only('housing'), only('list'), q('.pu-chat__list')], [['folded'], [true, false], null]);
  told.length = 0;
  set({ housing: 'floating', listOpen: true });
  assert.ok(q('.pu-chat__list'));
  typeKey(q('.pu-popover'), 'Escape');
  assert.deepEqual([only('list'), Boolean(q('.pu-chat__list'))], [[false], true], 'asked for, and given by the application');
  set({ housing: 'folded' });
  assert.equal(q('.pu-chat__list'), null);
});

test('a chat opened from its list, or a new one, closes that; what is typed next goes into the field, and under a finger no keyboard comes up', () => {
  for (const density of ['compact', 'touch'])
    for (const what of ['.pu-chatlist__row', '.pu-chatlist__new']) {
      const chosen: string[] = [];
      const list = h(ChatList, { chats: [{ id: 'second', title: 'The second', group: 'today' }], groups: [], onOpen: (id: string) => void chosen.push(id), onNew: () => void chosen.push('new') });
      const page = draw({ density, list });
      act(() => q('.pu-chat__title').click());
      act(() => q(what).click());
      assert.deepEqual([chosen.length, q('.pu-chat__title').getAttribute('aria-expanded')], [1, 'false'], `${density}, ${what}`);
      assert.equal(focused() === field(), density === 'compact', `${density}, ${what}: the keyboard`);
      page.unmount();
      stand.undo();
    }
});

test('a title too long for the head is read whole, in the head’s own words', () => {
  draw({ title: 'A name so long that it has no room to stand on one line of the window’s head' });
  assert.equal(q('.pu-chat__name').getAttribute('dir'), 'auto');
  set({ list: h('p', null, 'The others') });
  assert.equal(q('.pu-chat__title').textContent, 'A name so long that it has no room to stand on one line of the window’s head');
});

// ------------------------------------------------------------------------------------------------------ under a finger

test('under a finger it is a sheet: folded at its lowest, open at half and at full, with nothing to move it or size it by', () => {
  draw({ housing: 'folded', density: 'touch', last: LINE });
  const sheet = (): HTMLElement => q('.pu-sheet');
  assert.deepEqual([sheet().dataset['detent'], q('.pu-chat').dataset['form'], sheet().getAttribute('aria-label')], ['peek', 'sheet', 'Chat']);
  assert.equal(sheet().getAttribute('role'), 'complementary');
  assert.ok(sheet().contains(q('.pu-chat')));
  pressOn(q('.pu-chat__line'));
  assert.deepEqual([only('housing'), sheet().dataset['detent']], [['floating'], 'half']);
  same(focused(), log(), 'the talk has the keyboard: the field would bring up a keyboard over it');
  assert.equal(all('.pu-chat__edge').length, 0);
  assert.equal(named('Larger'), undefined);
  assert.equal(q('.pu-chat__head').hasAttribute('data-moves'), false);
  pass(SECOND_MS);
  pressOn(named('Fold the chat'));
  assert.deepEqual([only('housing').at(-1), sheet().dataset['detent']], ['folded', 'peek']);
});

test('the sheet is folded and opened by its own heights, and comes back to the one it was at', () => {
  draw({ housing: 'floating', density: 'touch', sheet: { onDetent: (to) => void told.push(['detent', to]) } });
  const grab = q('.pu-sheet__grab');
  const tap = (): void => {
    act(() => pointer(grab, 'pointerdown', 100, { y: 400, pointerType: 'touch' }));
    act(() => pointer(grab, 'pointerup', 100, { y: 400, pointerType: 'touch' }));
  };
  tap();
  assert.equal(q('.pu-sheet').dataset['detent'], 'full');
  set({ housing: 'folded' });
  assert.equal(q('.pu-sheet').dataset['detent'], 'peek');
  set({ housing: 'docked' });
  assert.equal(q('.pu-sheet').dataset['detent'], 'full');
  set({ housing: 'folded' });
  tap();
  assert.deepEqual([only('detent'), only('housing')], [['full', 'half'], ['docked']], 'by its grabber, to what it was folded from');
  assert.equal(q('.pu-sheet').dataset['detent'], 'half');
});

test('pulled down by its head to its lowest the sheet is folded, once', () => {
  draw({ housing: 'floating', density: 'touch' });
  const head = q('.pu-chat__head');
  const tall = Number.parseFloat(q('.pu-sheet').style.getPropertyValue('--pu-sheet-h'));
  const down = (by: number): void => {
    act(() => pointer(head, 'pointerdown', 100, { y: 400, pointerType: 'touch' }));
    for (let i = 1; i <= 4; i += 1) act(() => (pointer(head, 'pointermove', 100, { y: 400 + (by * i) / 4, pointerType: 'touch' }), runFrame()));
    act(() => pointer(head, 'pointerup', 100, { y: 400 + by, pointerType: 'touch' }));
  };
  down(20);
  assert.deepEqual([only('housing'), q('.pu-sheet').dataset['detent']], [[], 'half']);
  down(tall);
  assert.deepEqual([only('housing'), q('.pu-sheet').dataset['detent']], [['folded'], 'peek']);
});

test('open at its half, the sheet leaves room for the last words over the field, however small the screen', () => {
  draw({ housing: 'floating', density: 'touch' });
  const tall = (): string => q('.pu-sheet').style.getPropertyValue('--pu-sheet-h');
  const foot = (height: number): void => {
    Object.defineProperty(q('.pu-chat__foot'), 'offsetHeight', { configurable: true, value: height });
    stand.look();
  };
  foot(100);
  assert.equal(tall(), `${(dom.innerHeight - 44) / 2}px`, 'there is room enough');
  foot(380);
  assert.equal(tall(), `${16 + 40 + 160 + 380}px`, 'the grabber, the head, the words and the field');
  set({ sheet: { heights: { half: 300 } } });
  assert.equal(tall(), '300px', 'the application’s own is kept');
  set({ housing: 'folded' });
  foot(600);
  set({ sheet: {}, housing: 'floating' });
  assert.equal(tall(), `${dom.innerHeight - 44 - 120}px`, 'measured as it opens, and never more than a full one');
});

test('Esc neither folds the sheet nor is kept from the page', () => {
  draw({ housing: 'floating', density: 'touch', sheet: { defaultDetent: 'full' } });
  assert.equal(q('.pu-sheet').dataset['detent'], 'full');
  act(() => log().focus());
  assert.equal(typeKey(log(), 'Escape').defaultPrevented, false);
  assert.deepEqual([q('.pu-sheet').dataset['detent'], only('housing')], ['full', []]);
});

test('a finger held on its head opens its menu; held in the talk it does not', () => {
  draw({ housing: 'floating', density: 'touch', menu: [{ id: 'clear', label: 'Clear the talk' }] });
  const hold = (el: Element): void => {
    act(() => pointer(el, 'pointerdown', 100, { y: 400, pointerType: 'touch' }));
    pass(1000);
    act(() => pointer(el, 'pointerup', 100, { y: 400, pointerType: 'touch' }));
  };
  hold(log());
  assert.equal(q('.pu-sheetmenu'), null);
  hold(q('.pu-chat__head'));
  const lines = all('.pu-sheetmenu [role^="menuitem"], .pu-sheetmenu__row').map((el) => el.textContent);
  assert.ok(lines.some((line) => line?.includes('Fold the chat')) && lines.some((line) => line?.includes('Clear the talk')), JSON.stringify(lines));
  assert.ok(!lines.some((line) => line?.includes('Larger')), 'a sheet has no larger size than its own');
});

test('with no sheet there is nothing of it under a finger, and at a desk it is as it was', () => {
  draw({ sheet: false, density: 'touch', defaultPlace: PLACE });
  assert.equal(q('.pu-chat'), null);
  assert.equal(q('.pu-sheet'), null);
  assert.equal(key(), false, 'nor is its key heard');
  set({ density: 'compact' });
  assert.deepEqual(stand.seen(), PLACE);
});
