// ListItem and its list: a list of items, each a group named by its label with one tab stop for all of them; choosing by
// a press, ⇧, the command key and the arrows, never a commit; the grip's drag, one commit of the whole order whose drop
// lands where the line last showed, redrawn when the items change under it, Esc none; ⌥ ↑ ↓ one commit a press; a
// finger's hold that lifts, then carries or opens the menu; the ⋯ menu with Remove last; ⌫; what leaves the items' ids
// to the consumer; an item that is off; the controls of the other items out of the tab order.
import { dom, implicitCapture, pointer } from './dom.test-helper.ts';
import { cleanup, fire, mount, rightClick } from './render.test-helper.ts';
import { frame, useTestClock, wait } from './clock.test-helper.ts';
import { HOLD_MOST } from './commit-hold.ts';
import { same } from './safe-assert.test-helper.ts';
import { afterEach, beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useState, type ReactNode } from 'react';
import { ListItem, type ListItemProps, type ListItemsProps } from './list-item.ts';
import { ContextMenuProvider, defineMenus } from './context-menu.ts';
import { IconButton } from './icon-button.ts';
import { Value } from './value.ts';
import { MessagesProvider } from './messages-provider.ts';
import { Select } from './select.ts';
import { Switch } from './toggle.ts';
import type { Commit } from './types.ts';
import { EyeIcon } from '../icons/icons.ts';

useTestClock();

/** Items 28 px tall, one under the other from the window's top, in the order they are drawn; the list as tall as them. */
let undoLayout: () => void = () => undefined;
beforeEach(() => {
  const proto = dom.HTMLElement.prototype;
  const rect = proto.getBoundingClientRect;
  proto.getBoundingClientRect = function (this: HTMLElement) {
    const box = (top: number, height: number): DOMRect => ({ left: 0, x: 0, top, y: top, width: 300, height, right: 300, bottom: top + height, toJSON() {} }) as DOMRect;
    if (this.classList.contains('pu-listitem__row')) return box([...dom.document.querySelectorAll('.pu-listitem__row')].indexOf(this) * 28, 28);
    if (this.classList.contains('pu-listitems')) return box(0, 28 * this.querySelectorAll('.pu-listitem__row').length);
    return rect.call(this);
  };
  undoLayout = () => {
    proto.getBoundingClientRect = rect;
  };
});
afterEach(() => {
  cleanup();
  undoLayout();
});

type Got = { moves: Commit<readonly string[]>[]; selects: [string[], string][]; removes: (readonly string[])[]; ones: string[] };
const got = (): Got => ({ moves: [], selects: [], removes: [], ones: [] });
const IDS = ['a', 'b', 'c', 'd', 'e'];
const NAMES: Record<string, string> = { a: 'Alpha', b: 'Bravo', c: 'Charlie', d: 'Delta', e: 'Echo', f: 'Foxtrot' };
let put: (order: string[]) => void = () => undefined;

function List(props: { got: Got; ids?: string[]; selected?: string[]; list?: Partial<ListItemsProps>; item?: (id: string) => Partial<ListItemProps>; ignore?: boolean; child?: (id: string) => ReactNode }) {
  const [order, setOrder] = useState<readonly string[]>(props.ids ?? IDS);
  const [selected, setSelected] = useState<string[]>(props.selected ?? []);
  put = setOrder;
  return h(
    ListItem.List,
    {
      label: 'Lights',
      order,
      selected,
      onSelect: (ids, how) => {
        props.got.selects.push([ids, how]);
        setSelected(ids);
      },
      onMove: (c) => {
        props.got.moves.push(c);
        if (!props.ignore) setOrder(c.value);
      },
      onRemove: (ids) => {
        props.got.removes.push(ids);
        setOrder((now) => now.filter((id) => !ids.includes(id)));
      },
      ...props.list,
    },
    order.map((id) => h(ListItem, { key: id, id, label: NAMES[id]!, ...props.item?.(id) }, props.child?.(id))),
  );
}

const row = (id: string) => dom.document.querySelector<HTMLElement>(`.pu-listitem[data-id="${id}"] > .pu-listitem__row`)!;
const grip = (id: string) => row(id).querySelector<HTMLElement>('.pu-listitem__grip')!;
const more = (id: string) => row(id).querySelector<HTMLElement>('[aria-haspopup="menu"]')!;
const line = () => dom.document.querySelector<HTMLElement>('.pu-listitems__drop')!;
const drawn = () => [...dom.document.querySelectorAll('.pu-listitem')].map((i) => (i as HTMLElement).dataset.id).join('');
const chosen = () => [...dom.document.querySelectorAll('.pu-listitem__row[data-chosen]')].map((r) => r.getAttribute('aria-label'));
const lifted = () => [...dom.document.querySelectorAll('.pu-listitem__row[data-dragging]')].map((r) => r.getAttribute('aria-label'));
const click = (el: Element, more: { shiftKey?: boolean; metaKey?: boolean; clientX?: number } = {}) => fire(el, new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, clientY: 10, ...more }));
const press = (name: string, more: { shiftKey?: boolean; altKey?: boolean; repeat?: boolean } = {}, el: Element = dom.document.activeElement!): KeyboardEvent => {
  const event = new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: name, ...more });
  act(() => void el.dispatchEvent(event));
  return event;
};
const down = (el: Element, y: number, pointerType = 'mouse') => act(async () => pointer(el, 'pointerdown', 40, { y, pointerType, pointerId: pointerType === 'mouse' ? 1 : 3 }));
const to = async (y: number, pointerType = 'mouse', run = true) => {
  await act(async () => pointer(dom, 'pointermove', 40, { y, pointerType, pointerId: pointerType === 'mouse' ? 1 : 3 }));
  if (run) await frame();
};
const up = (y: number, pointerType = 'mouse') => act(async () => pointer(dom, 'pointerup', 40, { y, pointerType, pointerId: pointerType === 'mouse' ? 1 : 3 }));
const said = () => dom.document.querySelector('[data-pop-ui-announcer]')?.textContent;
const lines = () => [...dom.document.querySelectorAll('[role="menu"] > *, .pu-sheetmenu__line')].map((l) => (l.getAttribute('role') === 'separator' ? '—' : l.querySelector('.pu-menu__word, .pu-sheetmenu__word')?.textContent));

test('a list named by its label, of items each a group named by its own, with one tab stop for all of them', () => {
  const m = mount(h(List, { got: got(), item: (id) => ({ keyed: id === 'b' ? 'here' : id === 'c' ? 'some' : 'none', off: id === 'b' }), selected: ['b'] }));
  assert.equal(m.find('[role="list"]')!.getAttribute('aria-label'), 'Lights');
  assert.deepEqual(m.all('[role="list"] > [role="listitem"] > [role="group"]').map((g) => [g.getAttribute('aria-label'), g.tabIndex]), [['Alpha', -1], ['Bravo', 0], ['Charlie', -1], ['Delta', -1], ['Echo', -1]]);
  const about = (id: string) => dom.document.getElementById(row(id).getAttribute('aria-describedby') ?? '')?.textContent;
  assert.equal(about('b'), 'chosen, off, keyed');
  assert.equal(about('c'), 'Keyframes at other moments');
  assert.equal(about('a'), undefined);
  assert.deepEqual([row('b').dataset.chosen, row('b').dataset.off], ['true', 'true']);
  assert.equal(grip('a').getAttribute('aria-label'), 'Reorder Alpha');
  assert.match(grip('a').getAttribute('aria-keyshortcuts')!, /^Alt\+ArrowUp Alt\+ArrowDown$/);
  assert.equal(grip('a').tabIndex, -1);
});

test('a press chooses one; ⇧ a range from it; the command key one in or out; a press on the one chosen sends nothing', () => {
  const g = got();
  mount(h(List, { got: g }));
  click(row('b'));
  click(row('b'));
  click(row('d'), { shiftKey: true });
  click(row('c'), { metaKey: true });
  click(row('e'), { metaKey: true });
  assert.deepEqual(g.selects, [[['b'], 'replace'], [['b', 'c', 'd'], 'range'], [['b', 'd'], 'toggle'], [['b', 'd', 'e'], 'toggle']]);
  assert.deepEqual(chosen(), ['Bravo', 'Delta', 'Echo']);
  assert.equal(g.moves.length, 0);
});

test('one at a time (multiple false): ⇧ and the command key choose one; the command key on it, none', () => {
  const g = got();
  mount(h(List, { got: g, list: { multiple: false } }));
  click(row('a'));
  click(row('c'), { shiftKey: true });
  click(row('d'), { metaKey: true });
  click(row('d'), { metaKey: true });
  assert.deepEqual(g.selects.map((s) => s[0]), [['a'], ['c'], ['d'], []]);
});

test('↑ ↓ choose the item before or after and take the focus with them at once; ⇧ grows and shrinks a range; Home, End', () => {
  const g = got();
  mount(h(List, { got: g }));
  click(row('b'));
  act(() => row('b').focus());
  press('ArrowDown');
  same(dom.document.activeElement, row('c'));
  assert.deepEqual(chosen(), ['Charlie']);
  press('ArrowDown', { shiftKey: true });
  press('ArrowDown', { shiftKey: true });
  assert.deepEqual(chosen(), ['Charlie', 'Delta', 'Echo']);
  press('ArrowUp', { shiftKey: true });
  assert.deepEqual(chosen(), ['Charlie', 'Delta']);
  press('Home');
  assert.deepEqual(chosen(), ['Alpha']);
  press('ArrowUp');
  assert.deepEqual(chosen(), ['Alpha'], 'the first is the end');
  press('End');
  assert.deepEqual([chosen(), dom.document.activeElement?.getAttribute('aria-label')], [['Echo'], 'Echo']);
});

test('Space chooses the item in hand', () => {
  const g = got();
  mount(h(List, { got: g }));
  act(() => row('a').focus());
  press(' ');
  assert.deepEqual(chosen(), ['Alpha']);
});

test('the grip dragged two places down: a line where it lands, the item lifted, one commit from the old order; React hears no move', async () => {
  const g = got();
  mount(h(List, { got: g }));
  await down(grip('a'), 14);
  await to(20);
  assert.deepEqual(lifted(), ['Alpha']);
  await to(66);
  assert.deepEqual([line().hidden, line().style.top], [false, '56px']);
  await to(78);
  assert.equal(line().style.top, '84px');
  assert.equal(g.moves.length, 0, 'nothing is sent as it goes');
  await up(78);
  assert.deepEqual([g.moves[0]!.value, g.moves[0]!.from], [['b', 'c', 'a', 'd', 'e'], IDS]);
  assert.match(g.moves[0]!.gesture, /^drag:\d+$/);
  assert.equal(g.moves[0]!.label, 'Reorder Alpha');
  assert.equal(g.moves.length, 1);
  assert.deepEqual([drawn(), lifted(), line().hidden], ['bcade', [], true]);
  assert.equal(said(), 'Alpha moved to 3 of 5');
});

test('Esc puts it back with no commit; so does a drop where it stood; the click after a drag chooses nothing', async () => {
  const g = got();
  mount(h(List, { got: g }));
  await down(grip('b'), 42);
  await to(100);
  press('Escape', {}, dom.document.body);
  await up(100);
  assert.deepEqual([g.moves.length, lifted(), line().hidden], [0, [], true]);
  await down(grip('b'), 42);
  await to(100);
  await to(58);
  await up(58);
  click(grip('b'));
  assert.deepEqual([g.moves.length, g.selects.length], [0, 0]);
  click(grip('b'));
  assert.deepEqual(g.selects, [[['b'], 'replace']], 'a press on the grip alone chooses its item');
  same(dom.document.activeElement, row('b'));
});

test('the drop lands where the line last showed: let go far from it, and before any line showed', async () => {
  const g = got();
  mount(h(List, { got: g }));
  await down(grip('a'), 14);
  await to(50);
  assert.equal(line().style.top, '56px');
  await to(130, 'mouse', false);
  await up(130);
  assert.deepEqual(g.moves.map((m) => m.value.join('')), ['bacde']);
  await down(grip('b'), 14);
  await to(120, 'mouse', false);
  await up(120);
  assert.equal(g.moves.length, 1, 'no line had shown: nothing moves');
});

test('items changed from outside under a drag: the line is drawn again where the drop now lands, or goes with what it stood by', async () => {
  const g = got();
  mount(h(List, { got: g }));
  await down(grip('a'), 14);
  await to(78);
  assert.equal(line().style.top, '84px', 'after Charlie, before Delta');
  act(() => put(['a', 'f', 'b', 'c', 'd', 'e']));
  assert.equal(line().style.top, '84px', 'under the pointer now: before Charlie');
  await up(78);
  assert.deepEqual(g.moves[0]!.value.join(''), 'fbacde');
  assert.deepEqual(g.moves[0]!.from.join(''), 'afbcde');
  await down(grip('f'), 14);
  await to(78);
  act(() => put(['f', 'b', 'a', 'd', 'e']));
  assert.equal(line().hidden, true, 'the item it stood by is gone');
  await up(78);
  assert.equal(g.moves.length, 1);
});

test('dragged by the grip of a chosen item, every chosen one is carried, together; by another’s, that one alone', async () => {
  const g = got();
  mount(h(List, { got: g, selected: ['a', 'c'] }));
  await down(grip('c'), 70);
  await to(120);
  assert.deepEqual(lifted(), ['Alpha', 'Charlie']);
  await up(120);
  assert.deepEqual([g.moves[0]!.value.join(''), g.moves[0]!.label], ['bdace', 'Reorder Lights']);
  await down(grip('b'), 14);
  await to(50);
  assert.deepEqual(lifted(), ['Bravo']);
  await up(50);
  assert.equal(g.moves[1]!.value.join(''), 'dbace');
});

test('a mouse drags by the grip alone; a finger’s swipe before the hold carries nothing', async () => {
  const g = got();
  mount(h(List, { got: g }));
  await down(row('a'), 14);
  await to(100);
  await up(100);
  await down(row('a'), 14, 'touch');
  await to(100, 'touch');
  await up(100, 'touch');
  assert.deepEqual([g.moves.length, line().hidden], [0, true]);
});

test('a host that ignores a move sees the items stay; the list keeps no copy', async () => {
  const g = got();
  mount(h(List, { got: g, ignore: true }));
  await down(grip('a'), 14);
  await to(78);
  await up(78);
  assert.deepEqual([g.moves.length, drawn()], [1, 'abcde']);
  await down(grip('a'), 14);
  await to(78);
  await up(78);
  assert.deepEqual(g.moves[1]!.from, IDS);
});

test('⌥ ↓ moves the chosen item one place, one commit a press; two chosen move together; at the end nothing', () => {
  const g = got();
  mount(h(List, { got: g }));
  click(row('b'));
  act(() => row('b').focus());
  press('ArrowDown', { altKey: true });
  assert.deepEqual([g.moves[0]!.value.join(''), g.moves[0]!.from.join('')], ['acbde', 'abcde']);
  assert.match(g.moves[0]!.gesture, /^key:/);
  press('ArrowDown', { altKey: true, repeat: true });
  assert.equal(g.moves.length, 1, 'a held key is one press');
  same(dom.document.activeElement, row('b'));
  click(row('d'), { metaKey: true });
  press('ArrowDown', { altKey: true }, row('d'));
  assert.equal(g.moves[1]!.value.join(''), 'acebd');
  press('ArrowDown', { altKey: true }, row('d'));
  assert.equal(g.moves.length, 2);
  press('ArrowUp', { altKey: true }, row('d'));
  assert.equal(g.moves[2]!.value.join(''), 'acbde');
});

test('⌥ ↓ on a grip moves what a drag of it would carry: its own item when that is not one of the chosen', () => {
  const g = got();
  mount(h(List, { got: g, selected: ['a'] }));
  press('ArrowDown', { altKey: true }, grip('c'));
  assert.equal(g.moves[0]!.value.join(''), 'abdce');
});

test('⌫ takes the chosen out in one act; the keyboard goes at once to the item that takes their place', () => {
  const g = got();
  mount(h(List, { got: g, selected: ['b', 'c'] }));
  act(() => row('b').focus());
  press('Backspace');
  assert.deepEqual([g.removes, g.selects.length], [[['b', 'c']], 0]);
  same(dom.document.activeElement, row('d'));
  press('Backspace', {}, row('d'));
  assert.equal(g.removes.length, 1, 'only what is chosen: Delta has the keyboard and is not');
  click(row('e'));
  act(() => row('e').focus());
  press('Backspace', { repeat: true });
  assert.equal(g.removes.length, 1, 'a key held from before takes nothing out');
  press('Delete');
  assert.deepEqual(g.removes[1], ['e']);
  same(dom.document.activeElement, row('d'));
});

test('a removal the application refuses can be asked for again: at once when it answers false, else after the 400 ms a commit is held', async () => {
  const g = got();
  const refuse: { answer: unknown } = { answer: undefined };
  mount(h(List, { got: g, selected: ['b'], list: { onRemove: (ids) => (g.removes.push(ids), refuse.answer) as void } }));
  act(() => row('b').focus());
  press('Backspace');
  same(dom.document.activeElement, row('c'), 'asked: the keyboard goes to what takes its place');
  press('Backspace');
  assert.equal(g.removes.length, 1, 'a store that has not answered yet is not asked twice');
  await wait(HOLD_MOST - 20);
  press('Backspace');
  assert.equal(g.removes.length, 1);
  await wait(40);
  press('Backspace');
  assert.equal(g.removes.length, 2, 'kept past the hold: asked again, with the item not reached anew');
  await wait(HOLD_MOST + 10);
  refuse.answer = false;
  act(() => row('b').focus());
  press('Backspace');
  same(dom.document.activeElement, row('b'), 'refused outright: the keyboard is where it was');
  press('Backspace');
  assert.equal(g.removes.length, 4);
});

test('an item’s own onRemove that answers false keeps its place, and can be asked again at once', () => {
  const g = got();
  mount(h(ListItem.List, { label: 'Lights', order: IDS, selected: ['a', 'b'] }, IDS.map((id) => h(ListItem, { key: id, id, label: NAMES[id]!, onRemove: () => (g.ones.push(id), id !== 'a') as unknown as void }))));
  press('Backspace', {}, row('c'));
  press('Backspace', {}, row('c'));
  assert.deepEqual(g.ones, ['a', 'b', 'a'], 'a, refused, is asked again; b, not answered yet, is not');
});

test('with no onRemove of the list’s, one call of onRemove for each chosen item that has one', () => {
  const g = got();
  function Own() {
    return h(ListItem.List, { label: 'Lights', order: IDS, selected: ['a', 'b', 'c'] }, IDS.map((id) => h(ListItem, { key: id, id, label: NAMES[id]!, ...(id === 'b' ? {} : { onRemove: () => void g.ones.push(id) }) })));
  }
  mount(h(Own));
  press('Backspace', {}, row('a'));
  assert.deepEqual(g.ones, ['a', 'c']);
  assert.ok(row('b').querySelector('[aria-haspopup]') === null, 'an item with nothing in its menu has no ⋯');
});

test('⋯: the item is chosen first; its lines, a separator, Remove last in the danger ink; Remove takes out every chosen one', () => {
  const g = got();
  mount(h(List, { got: g, selected: ['a'], item: (id) => ({ menu: [{ id: 'dup', label: 'Duplicate', onSelect: () => void g.ones.push(id) }] }) }));
  act(() => pointer(more('b'), 'pointerdown', 10));
  click(more('b'));
  assert.deepEqual(g.selects, [[['b'], 'replace']]);
  assert.deepEqual(lines(), ['Duplicate', '—', 'Remove']);
  const remove = dom.document.querySelector<HTMLElement>('[data-pu-line="remove"]')!;
  assert.ok(remove.hasAttribute('data-danger'));
  assert.equal(more('b').getAttribute('aria-expanded'), 'true');
  click(remove);
  assert.deepEqual([g.removes, g.ones], [[['b']], []]);
  same(dom.document.activeElement, row('c'), 'the keyboard to the next item, not lost with the row');
  assert.equal(g.selects.length, 1, 'a press in the menu presses nothing of the item');
});

test('⋯ of an item among the chosen keeps them all; a press on it while its menu is open closes it', async () => {
  const g = got();
  mount(h(List, { got: g, selected: ['a', 'b'] }));
  click(more('b'));
  assert.equal(g.selects.length, 0);
  act(() => pointer(more('b'), 'pointerdown', 10));
  click(more('b'));
  assert.deepEqual(lines(), []);
  await frame();
  act(() => pointer(more('b'), 'pointerdown', 10));
  click(more('b'));
  assert.deepEqual(lines(), ['Remove'], 'and the next opens it');
  click(dom.document.querySelector('[data-pu-line="remove"]')!);
  assert.deepEqual(g.removes, [['a', 'b']]);
});

test('a right click and ⇧ F10 open the same menu, the item chosen first; never the browser’s', () => {
  const g = got();
  mount(h(List, { got: g }));
  assert.equal(rightClick(row('c')).defaultPrevented, true);
  assert.deepEqual([g.selects, lines()], [[[['c'], 'replace']], ['Remove']]);
  press('Escape');
  act(() => row('d').focus());
  press('F10', { shiftKey: true });
  assert.deepEqual([g.selects[1], lines()], [[['d'], 'replace'], ['Remove']]);
  press('ArrowDown');
  assert.equal(g.selects.length, 2, 'a key in the menu moves nothing in the list');
});

test('inside a provider: the registry’s extend lines follow the item’s; with menu={false} the item is chosen first and the registry’s menu answers', () => {
  const g = got();
  const registry = defineMenus({ commands: { dup: { label: 'Duplicate', run: () => undefined } }, menus: { listitem: ['dup'] }, window: 'listitem' });
  const m = mount(h(ContextMenuProvider, { registry, children: h(List, { got: g, item: () => ({ menu: false as const }) }) }));
  assert.equal(row('b').dataset.menu, 'listitem');
  rightClick(row('b'));
  assert.deepEqual([g.selects, lines().filter(Boolean)], [[[['b'], 'replace']], ['Duplicate']]);
  m.unmount();
  const extended = defineMenus({ commands: { dup: { label: 'Duplicate', run: () => undefined } }, menus: { page: ['dup'] }, extend: { listitem: ['dup'] }, window: 'page' });
  mount(h(ContextMenuProvider, { registry: extended, children: h(List, { got: got() }) }));
  rightClick(row('b'));
  assert.deepEqual(lines(), ['Remove', '—', 'Duplicate']);
});

for (const provided of [false, true]) {
  test(`a finger held still lifts the item, then opens its menu as a sheet; moved, it is carried and no menu opens${provided ? ' (inside a provider)' : ''}`, async () => {
    mock.timers.enable({ apis: ['setTimeout'] });
    try {
      const g = got();
      const list = h('div', { 'data-density': 'touch' }, h(List, { got: g }));
      const registry = defineMenus({ commands: { paste: { label: 'Paste', run: () => undefined } }, menus: { page: ['paste'] }, window: 'page' });
      const m = mount(provided ? h(ContextMenuProvider, { registry, children: list }) : list);
      implicitCapture(m.find('.pu-listitems')!, row('b'));
      await down(row('b'), 42, 'touch');
      act(() => mock.timers.tick(440));
      assert.deepEqual(lifted(), []);
      act(() => mock.timers.tick(20));
      assert.deepEqual(lifted(), ['Bravo']);
      await to(48, 'touch');
      assert.equal(line().hidden, true, 'within 8 px it is still held');
      await up(48, 'touch');
      act(() => mock.timers.tick(100));
      assert.deepEqual([lifted(), lines(), g.selects], [[], ['Remove'], [[['b'], 'replace']]]);
      click(dom.document.querySelector('.pu-sheet__done') ?? dom.document.body);
      act(() => mock.timers.tick(2000));

      await down(row('b'), 42, 'touch');
      act(() => mock.timers.tick(460));
      await to(52, 'touch');
      await to(100, 'touch');
      assert.equal(line().style.top, '112px');
      await up(100, 'touch');
      act(() => mock.timers.tick(2000));
      assert.deepEqual([g.moves.map((c) => c.value.join('')), lines(), lifted()], [['acdbe'], [], []]);
    } finally {
      cleanup();
      mock.timers.reset();
    }
  });
}

test('a list with no onMove has no grip and no drag; a finger’s hold opens the menu at once', async () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const g = got();
    mount(h(ListItem.List, { label: 'Lights', order: IDS }, IDS.map((id) => h(ListItem, { key: id, id, label: NAMES[id]!, onRemove: () => void g.ones.push(id) }))));
    assert.ok(grip('a') === null);
    await down(row('a'), 14, 'touch');
    act(() => mock.timers.tick(460));
    assert.deepEqual(lines(), ['Remove']);
    await up(14, 'touch');
  } finally {
    cleanup();
    mock.timers.reset();
  }
});

test('a plain press on the control’s well chooses the item; a scrub, a press with a key and one on a button of it do not', () => {
  const g = got();
  mount(h(List, { got: g, child: (id) => h('span', null, h('i', { id: `well-${id}` }), h('button', { id: `push-${id}` }, 'x')) }));
  const well = dom.document.getElementById('well-c')!;
  act(() => pointer(well, 'pointerdown', 10));
  click(well, { clientX: 40 });
  click(well, { clientX: 10, metaKey: true });
  click(dom.document.getElementById('push-c')!, { clientX: 10 });
  assert.equal(g.selects.length, 0);
  click(well, { clientX: 11 });
  assert.deepEqual(g.selects, [[['c'], 'replace']]);
});

test('the keys of a control are its own: ↓, ⌥ ↓ and ⌫ in a value move, order and remove nothing', () => {
  const g = got();
  mount(h(List, { got: g, selected: ['b'], child: () => h(Value, { label: 'Strength', value: 1, step: 0.1, resetValue: 0, onCommit() {} }) }));
  const field = row('b').querySelector('input')!;
  act(() => field.focus());
  press('ArrowDown', {}, field);
  press('ArrowDown', { altKey: true }, field);
  press('Backspace', {}, field);
  assert.deepEqual([g.selects.length, g.moves.length, g.removes.length], [0, 0, 0]);
});

test('⇥ goes from the item in hand to its control, its actions, its ⋯ and out: every other item’s are out of the tab order, and back in it when in hand', async () => {
  const m = mount(
    h(List, { got: got(), item: () => ({ actions: h(IconButton, { icon: EyeIcon, label: 'Hide' }) }), child: (id) => h('input', { id: `in-${id}`, tabIndex: id === 'c' ? 5 : undefined }) }),
  );
  const tabbable = () => m.all<HTMLElement>('.pu-listitems button, .pu-listitems input, .pu-listitem__row').filter((el) => el.tabIndex >= 0).map((el) => el.id || el.getAttribute('aria-label'));
  assert.deepEqual(tabbable(), ['Alpha', 'in-a', 'Hide', 'More for Alpha']);
  act(() => row('c').focus());
  assert.deepEqual(tabbable(), ['Charlie', 'in-c', 'Hide', 'More for Charlie']);
  assert.equal(dom.document.getElementById('in-c')!.getAttribute('tabindex'), '5', 'what its consumer gave it');
  assert.equal(dom.document.getElementById('in-b')!.getAttribute('tabindex'), '-1');
  act(() => row('b').focus());
  assert.ok(!dom.document.getElementById('in-b')!.hasAttribute('tabindex'));
  // A control its own part puts back in the order while its item is not in hand, and one that comes later.
  dom.document.getElementById('in-e')!.setAttribute('tabindex', '0');
  const late = dom.document.createElement('button');
  late.id = 'late';
  row('e').querySelector('.pu-listitem__control')!.append(late);
  await act(async () => new Promise((done) => setTimeout(done, 0)));
  assert.deepEqual(tabbable(), ['Bravo', 'in-b', 'Hide', 'More for Bravo']);
  act(() => row('e').focus());
  assert.deepEqual(tabbable(), ['Echo', 'in-e', 'late', 'Hide', 'More for Echo']);
});

test('an item that is off with a reason: not chosen, carried or removed; the arrows land on it and leave the choice; its reason is said', async () => {
  const g = got();
  mount(h(List, { got: g, item: (id) => (id === 'c' ? { disabled: 'Turned off by the scene' } : {}), child: (id) => h('input', { id: `in-${id}` }) }));
  click(row('c'));
  click(row('b'));
  click(row('d'), { shiftKey: true });
  assert.deepEqual(g.selects, [[['b'], 'replace'], [['b', 'd'], 'range']]);
  click(row('b'));
  act(() => row('b').focus());
  press('ArrowDown');
  same(dom.document.activeElement, row('c'));
  assert.deepEqual(chosen(), ['Bravo']);
  assert.equal(dom.document.getElementById(row('c').getAttribute('aria-describedby')!)!.textContent, 'Turned off by the scene');
  assert.equal(row('c').getAttribute('aria-disabled'), 'true');
  assert.ok(row('c').querySelector('.pu-listitem__control')!.hasAttribute('inert'));
  press('ArrowDown');
  assert.deepEqual(chosen(), ['Delta']);
  await down(row('c').querySelector('.pu-listitem__grip')!, 70);
  await to(120);
  await up(120);
  assert.equal(g.moves.length, 0);
  assert.equal(rightClick(row('c')).defaultPrevented, true);
  assert.deepEqual(lines(), []);
});

test('an item off with no reason is stepped over', () => {
  const g = got();
  mount(h(List, { got: g, item: (id) => (id === 'c' ? { disabled: true } : {}) }));
  click(row('b'));
  act(() => row('b').focus());
  press('ArrowDown');
  assert.deepEqual(chosen(), ['Delta']);
});

test('an item keyed by its id keeps its keys through a reorder: a value keyed “light-7:strength” still reads its own', async () => {
  type Light = { id: string; name: string; strength: number };
  const keys: Record<string, number[]> = { 'light-7:strength': [0.2, 0.9], 'light-5:strength': [0.5] };
  let now: readonly Light[] = [];
  function Lights() {
    const [lights, setLights] = useState<readonly Light[]>([
      { id: 'light-5', name: 'Five', strength: 1 },
      { id: 'light-6', name: 'Six', strength: 2 },
      { id: 'light-7', name: 'Seven', strength: 3 },
    ]);
    now = lights;
    return h(
      ListItem.List,
      { label: 'Lights', order: lights.map((l) => l.id), onMove: (c) => setLights(c.value.map((id) => lights.find((l) => l.id === id)!)) },
      lights.map((l) => h(ListItem, { key: l.id, id: l.id, label: l.name, keyed: keys[`${l.id}:strength`] ? 'some' : 'none' })),
    );
  }
  const m = mount(h(Lights));
  await down(grip('light-7'), 70);
  await to(4);
  await up(4);
  assert.deepEqual(now.map((l) => l.id), ['light-7', 'light-5', 'light-6']);
  assert.deepEqual(m.all('.pu-listitem').map((i) => [i.dataset.id, Boolean(i.querySelector('.pu-listitem__keyed'))]), [['light-7', true], ['light-5', true], ['light-6', false]]);
  assert.deepEqual(keys[`${now[0]!.id}:strength`], [0.2, 0.9]);
});

test('a list inside an item keeps to itself: its presses, its keys and its order are not the outer list’s', async () => {
  const g = got();
  const inner = got();
  mount(h(List, { got: g, ids: ['a', 'b'], child: (id) => (id === 'a' ? h(ListItem.List, { label: 'Parts', order: ['x', 'y'], selected: [], onMove: (c) => void inner.moves.push(c), onSelect: (ids, how) => void inner.selects.push([ids, how]) }, ['x', 'y'].map((p) => h(ListItem, { key: p, id: p, label: p }))) : null) }));
  act(() => pointer(row('y'), 'pointerdown', 0));
  act(() => pointer(row('y'), 'pointerup', 0));
  click(row('y'));
  press('ArrowUp', {}, row('y'));
  assert.deepEqual([g.selects.length, inner.selects], [0, [[['y'], 'replace'], [['x'], 'replace']]]);
  // Its item held and carried under a finger, whose moves the outer list hears too.
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    await down(row('y'), 70, 'touch');
    act(() => mock.timers.tick(460));
    await to(60, 'touch');
    await to(30, 'touch');
    assert.deepEqual(lifted(), ['y']);
    await up(30, 'touch');
    assert.deepEqual([g.moves.length, inner.moves.map((c) => c.value.join(''))], [0, ['yx']]);
  } finally {
    cleanup();
    mock.timers.reset();
  }
});

test('still coming: that many still rows; its words are the messages’', () => {
  const m = mount(h(List, { got: got(), list: { loading: 3 } }));
  assert.equal(m.all('.pu-listitem__row--coming').length, 3);
  assert.equal(m.find('.pu-listitems')!.getAttribute('aria-busy'), 'true');
  m.unmount();
  mount(h(MessagesProvider, { messages: { lists: { reorder: (n) => `${n} ordnen`, marks: { chosen: 'gewählt', off: 'aus', keyed: 'k' } } }, children: h(List, { got: got(), selected: ['a'] }) }));
  assert.equal(grip('a').getAttribute('aria-label'), 'Alpha ordnen');
  assert.equal(dom.document.getElementById(row('a').getAttribute('aria-describedby')!)!.textContent, 'gewählt');
});

test('what is carried taken away under a drag: the line goes and none comes back; the first of several, the rest are carried and named', async () => {
  const g = got();
  const m = mount(h(List, { got: g }));
  await down(grip('a'), 14);
  await to(78);
  act(() => put(['b', 'c', 'd', 'e']));
  assert.equal(line().hidden, true);
  await to(60);
  assert.equal(line().hidden, true);
  await up(60);
  assert.equal(g.moves.length, 0);
  m.unmount();
  mount(h(List, { got: g, selected: ['a', 'b'] }));
  await down(grip('a'), 14);
  await to(20, 'mouse', false);
  act(() => put(['b', 'c', 'd', 'e']));
  await to(78);
  await up(78);
  assert.deepEqual([g.moves.map((c) => c.value.join('')), said()], [['cdbe'], 'Bravo moved to 3 of 4']);
});

test('a chosen item that has been turned off is not carried with the others', async () => {
  const g = got();
  mount(h(List, { got: g, selected: ['a', 'b', 'c'], item: (id) => (id === 'b' ? { disabled: true } : {}) }));
  await down(grip('a'), 14);
  await to(120);
  assert.deepEqual(lifted(), ['Alpha', 'Charlie']);
  await up(120);
  assert.equal(g.moves[0]!.value.join(''), 'bdace');
});

test('a move the application refuses with false is not said', () => {
  const g = got();
  mount(h(List, { got: g, selected: ['b'], list: { onMove: (c) => (g.moves.push(c), false) as unknown as void } }));
  const before = said();
  press('ArrowDown', { altKey: true }, row('b'));
  assert.deepEqual([g.moves.length, said()], [1, before]);
});

test('an item moved by the keys is followed: brought into view by scrolling its box, once it stands where it was put', () => {
  const g = got();
  const m = mount(h('div', { id: 'box', style: { overflowY: 'auto' } }, h(List, { got: g })));
  const box = m.find('#box')!;
  let top = 0;
  Object.defineProperties(box, {
    scrollHeight: { configurable: true, value: 140 },
    clientHeight: { configurable: true, value: 56 },
    scrollTop: { configurable: true, get: () => top, set: (v: number) => void (top = v) },
  });
  box.getBoundingClientRect = () => ({ left: 0, x: 0, top: 0, y: 0, width: 300, height: 56, right: 300, bottom: 56, toJSON() {} }) as DOMRect;
  press('ArrowDown', { altKey: true }, row('b'));
  assert.deepEqual([drawn(), top], ['acbde', 28]);
});

test('⌫ again before a store has answered asks for nothing twice; pressed anew, or back by an undo, the item is asked for again', () => {
  const removes: string[] = [];
  let show: (ids: string[]) => void = () => undefined;
  function Slow() {
    const [order, setOrder] = useState(IDS);
    const [selected, setSelected] = useState(['b']);
    show = setOrder;
    return h(ListItem.List, { label: 'Lights', order, selected, onSelect: setSelected, onRemove: (ids) => void removes.push(ids.join('')) }, order.map((id) => h(ListItem, { key: id, id, label: NAMES[id]! })));
  }
  mount(h(Slow));
  act(() => row('b').focus());
  press('Backspace');
  same(dom.document.activeElement, row('c'));
  const again = press('Backspace');
  assert.deepEqual([removes, again.defaultPrevented], [['b'], true], 'and the key is still the list’s');
  click(row('b'));
  press('Backspace', {}, row('b'));
  assert.deepEqual(removes, ['b', 'b'], 'the application had kept it: asked for anew');
  act(() => show(['a', 'c', 'd', 'e']));
  act(() => show(IDS));
  press('Backspace', {}, row('c'));
  assert.deepEqual(removes, ['b', 'b', 'b'], 'gone and back');
});

test('a removal the application refuses with false: the keyboard goes back to the item, which can be asked for again at once', () => {
  const g = got();
  // The list's own act, of every item chosen; the one the keyboard is on is the last of them.
  let m = mount(h(List, { got: g, selected: ['b', 'c'], list: { onRemove: (ids) => (g.removes.push(ids), false) as unknown as void } }));
  act(() => row('c').focus());
  press('Backspace');
  same(dom.document.activeElement, row('c'), 'not left on the item after it, which nothing was chosen of');
  press('Backspace');
  assert.deepEqual(g.removes, [['b', 'c'], ['b', 'c']]);
  assert.deepEqual([drawn(), chosen()], ['abcde', ['Bravo', 'Charlie']]);
  m.unmount();
  // Each item's own: the one it is on refuses, or another of them.
  for (const [keeps, stands] of [['c', 'c'], ['b', 'd']] as const) {
    g.ones.length = 0;
    m = mount(h(ListItem.List, { label: 'Lights', order: IDS, selected: ['b', 'c'] }, IDS.map((id) => h(ListItem, { key: id, id, label: NAMES[id]!, onRemove: () => (g.ones.push(id), id === keeps ? false : undefined) as unknown as void }))));
    act(() => row('c').focus());
    press('Backspace');
    assert.deepEqual(g.ones, ['b', 'c'], 'each is asked, whatever another answered');
    same(dom.document.activeElement, row(stands), `${keeps} kept`);
    press('Backspace');
    assert.deepEqual(g.ones, ['b', 'c', keeps], 'it alone is asked again: the other may be on its way');
    m.unmount();
  }
});

test('↵ and Space on a grip go no further than it: an application’s Play on Space does not run', () => {
  let heard = 0;
  mount(h('div', { onKeyDown: () => void (heard += 1) }, h(List, { got: got() })));
  const space = press(' ', {}, grip('b'));
  press('Enter', {}, grip('b'));
  assert.deepEqual([heard, space.defaultPrevented], [0, false], 'the browser presses the button by it');
});

test('a press on the words of a switch in an item chooses nothing', () => {
  const g = got();
  const m = mount(h(List, { got: g, child: () => h(Switch, { label: 'On', showLabel: true, defaultValue: false, onCommit() {} }) }));
  const word = m.find('.pu-listitem[data-id="b"] label')!;
  act(() => pointer(word, 'pointerdown', 0));
  click(word);
  assert.equal(g.selects.length, 0);
});

for (const provided of [false, true]) {
  test(`a finger’s hold on a control of an item is that control’s: a switch, a select and a plain button lift nothing and open no menu; the lead’s place does${provided ? ' (inside a provider)' : ''}`, async () => {
    mock.timers.enable({ apis: ['setTimeout'] });
    try {
      const g = got();
      const child = (id: string): ReactNode =>
        id === 'a'
          ? h(Switch, { label: 'On', defaultValue: false, onCommit() {} })
          : id === 'b'
            ? h(Select, { label: 'Kind', defaultValue: 'x', options: [{ value: 'x', label: 'X' }], onCommit() {} })
            : h('span', { className: 'plain' }, 'words');
      const list = h('div', { 'data-density': 'touch' }, h(List, { got: g, child, item: (id) => ({ lead: h('i', { className: 'swatch' }), ...(id === 'd' ? { actions: h('button', { className: 'push' }, 'x') } : {}) }) }));
      const registry = defineMenus({ commands: { paste: { label: 'Paste', run: () => undefined } }, menus: { page: ['paste'] }, window: 'page' });
      const m = mount(provided ? h(ContextMenuProvider, { registry, children: list }) : list);
      const targets = [row('a').querySelector('input')!, row('b').querySelector('[role="combobox"]')!, row('c').querySelector('.plain')!, row('d').querySelector('.push')!];
      for (const el of targets) {
        await down(el, 42, 'touch');
        act(() => mock.timers.tick(460));
        assert.deepEqual(lifted(), [], el.className);
        await up(42, 'touch');
        act(() => mock.timers.tick(100));
        assert.ok(!lines().includes('Remove'), el.className);
        act(() => mock.timers.tick(2000));
      }
      assert.equal(g.selects.length, 0);
      await down(m.find('.pu-listitem[data-id="e"] .swatch')!, 126, 'touch');
      act(() => mock.timers.tick(460));
      assert.deepEqual(lifted(), ['Echo']);
      await up(126, 'touch');
    } finally {
      cleanup();
      mock.timers.reset();
    }
  });
}

test('taken away under a drag: nothing committed, and nothing asks for another frame', async () => {
  const g = got();
  const m = mount(h(List, { got: g }));
  await down(grip('a'), 14);
  await to(78);
  m.unmount();
  let asked = 0;
  const raf = dom.requestAnimationFrame;
  dom.requestAnimationFrame = ((fn: FrameRequestCallback) => {
    asked += 1;
    return raf(fn);
  }) as typeof raf;
  await frame();
  await frame();
  await up(78);
  dom.requestAnimationFrame = raf;
  assert.deepEqual([g.moves.length, asked], [0, 0]);
});

for (const overflowY of ['auto', 'hidden'] as const) test(`carried near the top or the foot of the box round it that ${overflowY === 'auto' ? 'scrolls it' : 'hides what is past its foot (a sheet at half)'}, the list scrolls under the item, the line with it`, async () => {
  const g = got();
  const m = mount(h('div', { id: 'box', style: { overflowY } }, h(List, { got: g })));
  const box = m.find('#box')!;
  let top = 0;
  Object.defineProperties(box, {
    scrollHeight: { configurable: true, value: 140 },
    clientHeight: { configurable: true, value: 84 },
    scrollTop: { configurable: true, get: () => top, set: (v: number) => void (top = Math.max(0, Math.min(56, v))) },
  });
  box.getBoundingClientRect = () => ({ left: 0, x: 0, top: 0, y: 0, width: 300, height: 84, right: 300, bottom: 84, toJSON() {} }) as DOMRect;
  await down(grip('a'), 14);
  await to(50);
  assert.equal(top, 0);
  await to(84);
  await frame();
  await frame();
  assert.ok(top >= 24, `scrolled by ${top}`);
  await up(84);
  assert.equal(g.moves.length, 1);
});

test('drawn again and again, the drag’s listeners are bound once; its ref is its element', () => {
  const g = got();
  const ref: { current: HTMLDivElement | null } = { current: null };
  const m = mount(h(List, { got: g, list: { ref } }));
  const list = m.find('.pu-listitems')!;
  same(ref.current, list);
  let added = 0;
  const add = list.addEventListener.bind(list);
  list.addEventListener = ((...args: Parameters<typeof add>) => {
    added += 1;
    add(...args);
  }) as typeof add;
  click(row('b'));
  click(row('c'));
  m.render(h(List, { got: g, list: { ref } }));
  assert.equal(added, 0);
});

test('after a finger’s carry, whose click never comes, a press of the grip by the keyboard still chooses its item', async () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const g = got();
    mount(h(List, { got: g }));
    await down(row('b'), 42, 'touch');
    act(() => mock.timers.tick(460));
    await to(52, 'touch');
    await to(100, 'touch');
    await up(100, 'touch');
    act(() => mock.timers.tick(1000));
    assert.equal(g.moves.length, 1);
    fire(grip('d'), new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail: 0 }));
    assert.deepEqual(g.selects, [[['d'], 'replace']]);
  } finally {
    cleanup();
    mock.timers.reset();
  }
});
