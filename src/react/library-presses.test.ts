// LibraryBrowser, what is pressed in it and over it: a tile that opens something, one still coming, an onAdd that answers
// false; an input method's keys; one add for a double press or a held ↵; Esc with a tooltip showing; lists and overlays
// opened from its foot, modal or not, and the press that closes them.
import { dom } from './dom.test-helper.ts';
import { Page, active, all, chips, field, got, item, key, q, quiet, said, tile, type } from './library-page.test-helper.ts';
import { cleanup, fire, mount, press, rightClick, typeKey } from './render.test-helper.ts';
import { same } from './safe-assert.test-helper.ts';
import { isFocusable } from './focus.ts';
import { afterEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { LibraryItem } from './library-browser.ts';
import { Popover } from './popover.ts';
import { Select } from './select.ts';
import { TextField } from './text-field.ts';
import { useOverlay } from './use-overlay.ts';
import type { PictureState } from './live-limit.ts';

afterEach(() => cleanup());

// ------------------------------------------------------------------------------------------- what is not simply added

test('a tile that opens something says Open, is told as pressed, and nothing is said or shown as added', () => {
  const g = got();
  mount(h(Page, { got: g, stays: true, more: { items: [{ ...item(1), opens: true }, item(2)] } }));
  quiet();
  assert.match(tile('boxes-1').querySelector('.pu-librarybrowser__acts')!.textContent!, /^Open/);
  rightClick(tile('boxes-1'));
  assert.deepEqual(all('[role="menu"] .pu-menu__word').map((w) => w.textContent), ['Open', 'Details']);
  typeKey(active()!, 'Escape');
  press(tile('boxes-1').querySelector('.pu-librarybrowser__name')!);
  assert.deepEqual(g.added, [['boxes-1', false]], 'its name too');
  assert.deepEqual([said(), tile('boxes-1').hasAttribute('data-added')], ['', false]);
  press(tile('boxes-2'));
  assert.deepEqual([said(), tile('boxes-2').hasAttribute('data-added')], ['Item 2 added', true]);
});

test('an onAdd that answers false added nothing: no tick, no words', () => {
  const g = got();
  mount(h(Page, { got: g, stays: true, answer: (it) => it.id !== 'boxes-1' }));
  quiet();
  press(tile('boxes-1'));
  assert.deepEqual([g.added.length, said(), all('[data-added]').length], [1, '', 0]);
  press(tile('boxes-2'));
  assert.deepEqual([said(), all('[data-added]').length], ['Item 2 added', 1]);
});

test('what is coming is drawn as loading, asked for no picture, not pressed by any way, and says why', () => {
  const g = got();
  const asked: string[] = [];
  mount(h(Page, { got: g, more: { items: [{ ...item(1), coming: 'Still being drawn' }, { ...item(2), coming: true }, item(3)], renderPicture: (it: LibraryItem) => (asked.push(it.id), h('i')) } }));
  const [one, two] = [tile('boxes-1'), tile('boxes-2')];
  assert.ok(!asked.includes('boxes-1') && asked.includes('boxes-3'));
  assert.ok(one.querySelector('.pu-librarybrowser__well.pu-skeleton') !== null);
  const why = (el: Element) => (el.getAttribute('aria-describedby') ?? '').split(' ').map((id) => dom.document.getElementById(id)?.textContent);
  assert.deepEqual([one.getAttribute('aria-disabled'), why(one), why(two)], ['true', ['Still being drawn'], ['Loading', 'Box 2']]);
  assert.equal(one.querySelector('.pu-librarybrowser__about')?.textContent, 'Still being drawn', 'seen too');
  press(one);
  press(one.querySelector('.pu-librarybrowser__name')!);
  act(() => one.focus());
  typeKey(one, 'Enter');
  assert.equal(said(), 'Item 1, Still being drawn');
  typeKey(one, ' ');
  rightClick(one);
  assert.deepEqual(all('[role="menu"] [role^="menuitem"]').map((line) => line.getAttribute('aria-disabled')), ['true', 'true', 'true']);
  for (const line of all('[role="menu"] [role^="menuitem"]')) press(line);
  assert.deepEqual([g.added, q('[role="region"]') === null], [[], true]);
});

test('renderDetails is told live, as renderPicture is', () => {
  const states: (PictureState & { large: boolean })[] = [];
  mount(h(Page, { got: got(), more: { renderDetails: (_: LibraryItem, state: PictureState & { large: boolean }) => (states.push(state), h('i')) } }));
  typeKey(field(), 'ArrowDown');
  typeKey(active()!, ' ');
  assert.deepEqual(states.at(-1), { live: true, near: true, large: true });
});

// ----------------------------------------------------------------------------------------------------------- the keys

test('an input method’s ↓, ↵ and Esc are its own, in the window and in the popover', () => {
  for (const form of ['window', 'popover'] as const)
    for (const how of [{ isComposing: true }, { keyCode: 229 }]) {
      const g = got();
      mount(h(Page, { got: g, more: { form, defaultQuery: 'item' } }));
      act(() => field().focus());
      for (const name of ['ArrowDown', 'Enter', 'Escape']) key(field(), name, how);
      same(active(), field());
      assert.equal(field().value, 'item', `${form}: Esc cleared nothing`);
      assert.deepEqual([g.opens, g.added], [[], []]);
      typeKey(field(), 'ArrowDown');
      key(active()!, 'Enter', how);
      assert.deepEqual(g.added, [], '↵ composing adds nothing');
      cleanup();
    }
});

test('Esc with a tooltip of the browser’s showing closes the browser, not the tooltip first', () => {
  for (const [form, at] of [['window', '.pu-librarybrowser__kind'], ['popover', '.pu-popover__head button']] as const) {
    mock.timers.enable({ apis: ['setTimeout'] });
    try {
      const g = got();
      mount(h(Page, { got: g, more: { form, title: 'Pick' } }));
      fire(q(at)!, new dom.PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse', pointerId: 1 }));
      act(() => mock.timers.tick(400));
      assert.ok(q('.pu-tooltip') !== null, `${form}: the tooltip shows`);
      typeKey(field(), 'Escape');
      assert.deepEqual(g.opens, [false], form);
      assert.ok(q('.pu-tooltip') === null);
      cleanup();
    } finally {
      mock.timers.reset();
    }
  }
});

test('Esc sends a tooltip away first in any other surface: the rule is the browser’s alone', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const opens: boolean[] = [];
    mount(h(Popover, { label: 'Light', title: 'Light', modal: true, open: true, onOpenChange: (next: boolean) => void opens.push(next), anchor: { x: 1, y: 1 }, children: h('p', null, 'x') }));
    fire(q('.pu-popover__head button')!, new dom.PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse', pointerId: 1 }));
    act(() => mock.timers.tick(400));
    assert.ok(q('.pu-tooltip') !== null);
    typeKey(dom.document.body, 'Escape');
    assert.deepEqual([q('.pu-tooltip') === null, opens], [true, []]);
    typeKey(dom.document.body, 'Escape');
    assert.deepEqual(opens, [false]);
  } finally {
    mock.timers.reset();
  }
});

// ------------------------------------------------------------------------------------------------- one press, one add

const pressAt = (el: Element, x: number, y: number, detail: number) => {
  for (const type of ['pointerdown', 'pointerup'] as const) fire(el, new dom.PointerEvent(type, { bubbles: true, cancelable: true, pointerType: 'mouse', pointerId: 1, button: 0, clientX: x, clientY: y }));
  fire(el, new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail, clientX: x, clientY: y }));
};

test('a double press adds once, and its second press reaches nothing under the browser; a press elsewhere or later is a new one', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const g = got();
    mount(h(Page, { got: g }));
    pressAt(tile('boxes-2'), 300, 200, 1);
    assert.ok(q('.pu-librarybrowser') === null, 'closed');
    pressAt(q('#opener')!, 303, 201, 2);
    act(() => mock.timers.tick(400));
    pressAt(q('#opener')!, 300, 200, 3);
    assert.deepEqual([g.added, g.pressed], [[['boxes-2', false]], 0]);
    act(() => mock.timers.tick(499));
    pressAt(q('#opener')!, 300, 200, 1);
    assert.equal(g.pressed, 0, 'still as quick as the last');
    act(() => mock.timers.tick(501));
    pressAt(q('#opener')!, 300, 200, 1);
    assert.equal(g.pressed, 1, 'after a rest it is a press');
    pressAt(tile('boxes-2'), 300, 200, 1);
    pressAt(q('#opener')!, 20, 700, 1);
    assert.equal(g.pressed, 2, 'elsewhere it is a press at once');
  } finally {
    mock.timers.reset();
  }
});

test('a browser that stays open: a double press on a tile still adds once', () => {
  const g = got();
  mount(h(Page, { got: g, stays: true }));
  pressAt(tile('boxes-2'), 300, 200, 1);
  pressAt(tile('boxes-2'), 300, 200, 2);
  assert.equal(g.added.length, 1);
});

test('↵ held adds once, and its repeats do not press what the keyboard went back to', () => {
  const g = got();
  mount(h(Page, { got: g, startOpen: false }));
  act(() => q('#opener')!.focus());
  press(q('#opener')!);
  typeKey(field(), 'ArrowDown');
  const target = active()!;
  key(target, 'Enter');
  same(active(), q('#opener'));
  assert.ok(key(active()!, 'Enter', { repeat: true }).defaultPrevented, 'a browser would press the button with it');
  fire(active()!, new dom.KeyboardEvent('keyup', { bubbles: true, key: 'Enter' }));
  assert.ok(!key(active()!, 'Enter').defaultPrevented, 'pressed anew it is the page’s');
  assert.equal(g.added.length, 1);
  cleanup();
  mount(h(Page, { got: g, stays: true }));
  typeKey(field(), 'ArrowDown');
  key(active()!, 'Enter', { shiftKey: true, repeat: true });
  assert.equal(g.added.length, 1, 'a repeat adds nothing');
});

/** ↵ down and held, as a browser presses a button with it: a click for each keydown let through. */
const hold = (times: number) => {
  for (let i = 0; i < times; i += 1) {
    const at = active()!;
    if (!key(at, 'Enter', { repeat: i > 0 }).defaultPrevented && at.tagName === 'BUTTON') fire(at, new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail: 0 }));
  }
  fire(active()!, new dom.KeyboardEvent('keyup', { bubbles: true, key: 'Enter' }));
};

test('↵ held on the details’ Add adds once: kept open, and closed, where its repeats press nothing', () => {
  const toAdd = () => {
    typeKey(field(), 'ArrowDown');
    typeKey(active()!, ' ');
    act(() => all('.pu-librarybrowser__detailsfoot button').at(-1)!.focus());
  };
  const g = got();
  mount(h(Page, { got: g, stays: true }));
  toAdd();
  hold(6);
  assert.deepEqual(g.added, [['boxes-1', false]]);
  cleanup();
  const g2 = got();
  mount(h(Page, { got: g2, startOpen: false }));
  act(() => q('#opener')!.focus());
  press(q('#opener')!);
  toAdd();
  hold(6);
  same(active(), q('#opener'));
  assert.deepEqual([g2.added.length, g2.pressed, q('.pu-librarybrowser') === null], [1, 1, true]);
});

test('↵ held on Close closes the browser once, and does not open it again; held on Back it goes back once and adds nothing, and one held from before does not press it', () => {
  const g = got();
  mount(h(Page, { got: g, startOpen: false }));
  act(() => q('#opener')!.focus());
  press(q('#opener')!);
  act(() => q('.pu-librarybrowser [aria-label="Close"]')!.focus());
  hold(6);
  same(active(), q('#opener'));
  assert.deepEqual([g.opens, g.pressed], [[false], 1]);
  press(q('#opener')!);
  typeKey(field(), 'ArrowDown');
  typeKey(active()!, ' ');
  const back = q('.pu-librarybrowser__detailshead button')!;
  act(() => back.focus());
  assert.ok(key(back, 'Enter', { repeat: true }).defaultPrevented);
  hold(6);
  same(active(), tile('boxes-1'));
  assert.deepEqual([q('[role="region"]') === null, g.added], [true, []]);
});

// -------------------------------------------------------------------------------------------- what is opened from it

const NAMES = Array.from({ length: 600 }, (_, i) => ({ value: `n${i}`, label: `Name ${i + 1}` }));

test('a Select with its search works from the foot, in every form: live, its Esc its own, a choice leaves the browser open', () => {
  for (const [form, touch] of [['window', false], ['popover', false], ['window', true], ['popover', true]] as const) {
    const g = got();
    const picked: (string | null)[] = [];
    mount(h(Page, { got: g, touch, more: { form, defaultQuery: 'item', foot: h(Select, { label: 'Brand', options: NAMES, defaultValue: 'n0', onCommit: (c) => void picked.push(c.value) }) } }));
    const name = `${form}${touch ? ', a finger' : ''}`;
    press(q('.pu-librarybrowser__foot .pu-select__field')!);
    const list = q('[data-pu-select]')!;
    assert.ok(list.closest('[inert]') === null, `${name}: live`);
    if (!touch) {
      typeKey(active()!, 'Escape');
      assert.ok(q('[data-pu-select]') === null, `${name}: Esc closes the list`);
      assert.deepEqual([field().value, g.opens], ['item', []], `${name}: and nothing else`);
      press(q('.pu-librarybrowser__foot .pu-select__field')!);
    }
    press(q('[data-pu-select] [role="option"]:nth-of-type(3)')!);
    assert.deepEqual([picked.length, g.added.length, g.opens.length], [1, 0, 0], name);
    cleanup();
  }
});

test('a list in the foot with no search: Esc is the list’s, and what is typed in a field there moves no tile', () => {
  const g = got();
  mount(h(Page, { got: g, more: { form: 'popover', defaultQuery: 'item', foot: h('div', null, h(Select, { label: 'How', options: NAMES.slice(0, 3), defaultValue: 'n0', onCommit() {} }), h('input', { id: 'mine' })) } }));
  press(q('.pu-librarybrowser__foot .pu-select__field')!);
  typeKey(active()!, 'Escape');
  assert.deepEqual([q('[data-pu-select]') === null, field().value, g.opens.length], [true, 'item', 0]);
  act(() => q('#mine')!.focus());
  typeKey(q('#mine')!, 'ArrowDown');
  same(active(), q('#mine'));
});

function Own(props: { onClose(how: string): void; opener: { current: HTMLElement | null }; modal?: boolean; children?: ReactNode }): ReactNode {
  const ref = useRef<HTMLDivElement | null>(null);
  useOverlay(true, ref, { onClose: props.onClose, opener: props.opener, modal: props.modal ?? false });
  return createPortal(h('div', { ref, id: 'own' }, h('input', { id: 'ownfield' }), props.children), dom.document.body as unknown as Element);
}
test('an overlay of the consumer’s own, with useOverlay: live over the browser, its scope, ⇥ and digits its own, Esc and a press outside close it alone', () => {
  const closed: string[] = [];
  function Foot(): ReactNode {
    const [on, set] = useState(false);
    const opener = useRef<HTMLButtonElement | null>(null);
    return h('div', { 'data-theme': 'light' }, h('button', { id: 'names', type: 'button', ref: opener, onClick: () => set(true) }, 'Names'), on ? h(Own, { opener, onClose: (how) => { closed.push(how); set(false); } }) : null);
  }
  const g = got();
  mount(h(Page, { got: g, more: { foot: h(Foot) } }));
  press(q('#names')!);
  const own = q('#own')!;
  assert.ok(own.closest('[inert]') === null);
  assert.ok(q('.pu-librarybrowser')!.closest('[inert]') === null, 'the browser under it is not inert either');
  assert.equal(own.getAttribute('data-theme'), 'light');
  assert.ok(Number(own.style.getPropertyValue('--pu-layer')) > Number(q('.pu-librarybrowser')!.style.getPropertyValue('--pu-layer')), 'over it');
  assert.match(own.style.zIndex, /--pu-layer/);
  act(() => q('#ownfield')!.focus());
  assert.ok(!typeKey(q('#ownfield')!, 'Tab').defaultPrevented, 'the browser does not hold its ⇥');
  same(active(), q('#ownfield'));
  typeKey(own, '2');
  assert.deepEqual(g.kinds, []);
  typeKey(q('#ownfield')!, 'Escape');
  assert.deepEqual([closed, g.opens], [['escape'], []]);
  press(q('#names')!);
  press(field());
  assert.deepEqual([closed, g.opens], [['escape', 'outside'], []]);
});

/** Each thing that stands over the browser: how it is opened, and whether it is open. */
const OVER = {
  'the foot’s Select': { open: () => press(q('.pu-librarybrowser__foot .pu-select__field')!), is: () => q('[data-pu-select]') !== null },
  'a tile’s menu': { open: () => void rightClick(tile('boxes-2')), is: () => q('[role="menu"]') !== null },
  'an overlay of the consumer’s': { open: () => press(q('#names')!), is: () => q('#own') !== null },
} as const;
function OverFoot(props: { modal?: boolean; children?: ReactNode }): ReactNode {
  const [on, set] = useState(false);
  const opener = useRef<HTMLButtonElement | null>(null);
  return h('div', null, h(Select, { label: 'Brand', options: NAMES.slice(0, 3), defaultValue: 'n0', onCommit() {} }), h('button', { id: 'names', type: 'button', ref: opener, onClick: () => set((was) => !was) }, 'Names'), on ? h(Own, { opener, onClose: () => set(false), ...props }) : null);
}

test('a press on the page beside the browser closes what stands over it and stops there, the keyboard back in the browser; the next one closes the window', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    for (const form of ['window', 'popover'] as const)
      for (const [name, over] of Object.entries(OVER)) {
        const g = got();
        const where = `${name}, ${form}`;
        mount(h(Page, { got: g, more: { form, foot: h(OverFoot) } }));
        act(() => tile('boxes-2').focus());
        over.open();
        assert.ok(over.is(), where);
        // The dim, and all the page beside a popover, are inert: a browser gives their press to what holds them.
        const beside = form === 'window' ? q('.pu-librarybrowser')! : dom.document.body;
        press(beside);
        act(() => mock.timers.tick(1));
        assert.deepEqual([over.is(), g.opens], [false, []], where);
        assert.ok(active()!.closest('.pu-librarybrowser, .pu-popover') !== null, `${where}: the keyboard on ${active()!.tagName}`);
        const down = new dom.MouseEvent('mousedown', { bubbles: true, cancelable: true });
        fire(beside, down);
        if (form === 'window') assert.ok(down.defaultPrevented, `${where}: the press takes it from nothing`);
        press(beside);
        assert.deepEqual(g.opens, form === 'window' ? [false] : [], `${where}: the next`);
        cleanup();
      }
  } finally {
    mock.timers.reset();
  }
});

test('a press that closes what stands over the browser does nothing in it, whatever it lands on; the next one does', () => {
  for (const [name, over] of Object.entries(OVER))
    for (const form of ['window', 'popover'] as const) {
      const g = got();
      const where = `${name}, ${form}`;
      mount(h(Page, { got: g, stays: true, more: { form, title: 'Pick', foot: h(OverFoot) } }));
      over.open();
      press(tile('boxes-3'));
      assert.deepEqual([over.is(), g.added], [false, []], where);
      over.open();
      press(chips()[1]!);
      assert.deepEqual([over.is(), g.groups], [false, []], `${where}: a chip`);
      over.open();
      press(all('[aria-label="Close"]')[0]!);
      assert.deepEqual([over.is(), g.opens], [false, []], `${where}: its Close`);
      press(tile('boxes-3'));
      assert.deepEqual(g.added, [['boxes-3', false]], where);
      cleanup();
    }
});

test('under a finger too: a tap that closes the consumer’s overlay adds, opens and closes nothing, on a tile or on the scrim', () => {
  const g = got();
  mount(h(Page, { got: g, touch: true, more: { foot: h(OverFoot) } }));
  const over = OVER['an overlay of the consumer’s'];
  const tap = (el: Element) => press(el, { pointerType: 'touch' });
  over.open();
  tap(tile('boxes-3'));
  assert.deepEqual([over.is(), q('[role="region"]') === null], [false, true]);
  over.open();
  tap(q('.pu-sheet__scrim')!);
  assert.deepEqual([over.is(), g.opens], [false, []]);
  tap(q('.pu-sheet__scrim')!);
  assert.deepEqual(g.opens, [false]);
});

/** What a press where `el` stands hits: not what is inert, but what holds it. */
const hit = (el: Element): Element => {
  let at: Element | null = el;
  while (at?.closest('[inert]')) at = at.parentElement;
  return at ?? dom.document.body;
};
/** The focus as a browser moves it for a press on `el`: to the nearest thing round it that takes it, else to nothing. */
const takeFocus = (el: Element): void => {
  const down = new dom.MouseEvent('mousedown', { bubbles: true, cancelable: true });
  fire(el, down);
  let to: Element | null = el;
  while (to && !isFocusable(to)) to = to.parentElement;
  if (!down.defaultPrevented) act(() => (to ? (to as HTMLElement).focus() : (active() as HTMLElement | null)?.blur()));
};
/** A press where `el` stands, as a browser gives it: a mouse's click goes to what holds both its ends, a finger's to what
 *  stands there once it is lifted. */
const pressWhere = (el: Element, by: 'mouse' | 'touch'): void => {
  const event = (type: string) => new dom.PointerEvent(type, { bubbles: true, cancelable: true, pointerType: by, pointerId: 1, button: 0 });
  const down = hit(el);
  fire(down, event('pointerdown'));
  if (by === 'mouse') takeFocus(down);
  const up = hit(el);
  fire(up, event('pointerup'));
  if (by === 'touch') takeFocus(up);
  let on = by === 'touch' ? up : down;
  while (!on.contains(up)) on = on.parentElement!;
  fire(on, new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
};
const inBrowser = (): boolean => active()!.closest('.pu-librarybrowser, .pu-popover, .pu-sheet') !== null;

test('a modal overlay of the consumer’s: a press beside it closes it alone, by a mouse and by a finger, in every form, and what it uncovers is not pressed; the next press acts', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    for (const form of ['window', 'popover'] as const)
      for (const by of ['mouse', 'touch'] as const) {
        const g = got();
        const where = `${form}, ${by}`;
        mount(h(Page, { got: g, stays: true, touch: by === 'touch', more: { form, foot: h(OverFoot, { modal: true }) } }));
        act(() => q('#names')!.focus());
        press(q('#names')!);
        act(() => q('#ownfield')!.focus());
        assert.ok(tile('boxes-3').closest('[inert]') !== null, `${where}: the browser is inert under it`);
        pressWhere(tile('boxes-3'), by);
        act(() => mock.timers.tick(1));
        assert.deepEqual([q('#own') === null, g.added, q('[role="region"]') === null, g.opens], [true, [], true, []], where);
        assert.ok(inBrowser(), `${where}: the keyboard on ${active()!.tagName}`);
        act(() => mock.timers.tick(200));
        pressWhere(tile('boxes-3'), by);
        assert.deepEqual([g.added.length, q('[role="region"]') === null], by === 'mouse' ? [1, true] : [0, false], `${where}: the next one`);
        cleanup();
      }
  } finally {
    mock.timers.reset();
  }
});

test('Esc on an overlay of the consumer’s, modal or not, gives the keyboard back to what opened it in the browser', async () => {
  for (const modal of [false, true]) {
    const g = got();
    mount(h(Page, { got: g, more: { foot: h(OverFoot, { modal }) } }));
    act(() => q('#names')!.focus());
    press(q('#names')!);
    act(() => q('#ownfield')!.focus());
    typeKey(q('#ownfield')!, 'Escape');
    await act(async () => void (await Promise.resolve()));
    assert.deepEqual([q('#own') === null, g.opens], [true, []]);
    same(active(), q('#names'), modal ? 'modal' : 'not modal');
    cleanup();
  }
});

test('a press in an overlay over the browser is that one’s, though it closes a list there: its button acts, and the keyboard is not taken into the browser; on what opened the overlay it closes the list alone', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    for (const modal of [false, true]) {
      let went = 0;
      const where = modal ? 'modal' : 'not modal';
      mount(h(Page, { got: got(), more: { foot: h(OverFoot, { modal }, h(Select, { label: 'Which', options: NAMES.slice(0, 3), defaultValue: 'n0', onCommit() {} }), h('button', { id: 'go', type: 'button', onClick: () => (went += 1) }), h('p', { id: 'plain' }, 'Names')) } }));
      const list = () => {
        press(q('#own .pu-select__field')!);
        assert.ok(q('[data-pu-select]') !== null, where);
      };
      act(() => q('#names')!.focus());
      press(q('#names')!);
      list();
      pressWhere(q('#go')!, 'mouse');
      assert.deepEqual([q('[data-pu-select]') === null, went, q('#own') !== null], [true, 1, true], where);
      list();
      pressWhere(q('#plain')!, 'mouse');
      act(() => mock.timers.tick(1));
      assert.deepEqual([q('[data-pu-select]') === null, q('#own') !== null, inBrowser()], [true, true, false], `${where}: on what takes no focus`);
      if (!modal) {
        list();
        pressWhere(q('#names')!, 'mouse');
        assert.deepEqual([q('[data-pu-select]') === null, q('#own') !== null], [true, true], 'on what opened it');
      }
      act(() => mock.timers.tick(200));
      cleanup();
    }
  } finally {
    mock.timers.reset();
  }
});

test('a press that closes what stands over the browser acts on what is live beside both, as a message with a button is', () => {
  const said = dom.document.createElement('div');
  said.setAttribute('aria-live', 'polite');
  const undo = dom.document.createElement('button');
  let undone = 0;
  undo.addEventListener('click', () => (undone += 1));
  said.append(undo);
  dom.document.body.append(said);
  try {
    mount(h(Page, { got: got() }));
    rightClick(tile('boxes-2'));
    assert.ok(q('[role="menu"]') !== null);
    pressWhere(undo, 'mouse');
    assert.deepEqual([q('[role="menu"]') === null, undone], [true, 1]);
  } finally {
    said.remove();
  }
});

test('a tooltip that a press sends away is nothing closed: the press acts at once', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const g = got();
    mount(h(Page, { got: g, stays: true }));
    fire(q('.pu-librarybrowser__kind')!, new dom.PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse', pointerId: 1 }));
    act(() => mock.timers.tick(400));
    assert.ok(q('.pu-tooltip') !== null);
    press(tile('boxes-3'));
    assert.deepEqual([q('.pu-tooltip') === null, g.added], [true, [['boxes-3', false]]]);
  } finally {
    mock.timers.reset();
  }
});

test('a press beside the browser keeps what is being typed in its foot, by one commit, then closes it; Esc puts it back', () => {
  for (const how of ['press', 'Esc'] as const) {
    const g = got();
    const kept: string[] = [];
    const Foot = (): ReactNode => {
      const [name, setName] = useState('Title');
      return h(TextField, { label: 'Name', value: name, onCommit: (c) => { kept.push(c.value); setName(c.value); } });
    };
    mount(h(Page, { got: g, more: { foot: h(Foot) } }));
    const text = q<HTMLInputElement>('.pu-librarybrowser__foot input')!;
    act(() => text.focus());
    type(text, 'Titles');
    if (how === 'press') press(q('.pu-librarybrowser')!);
    else typeKey(text, 'Escape');
    assert.deepEqual([kept, g.opens], how === 'press' ? [['Titles'], [false]] : [[], []], how);
    cleanup();
  }
});
