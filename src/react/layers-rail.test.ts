// LayersRail: a region holding its tools and a listbox of tiles with one tab stop; a press chooses (⇧ adds, the command
// key toggles); a group is one tile, chosen when a layer inside it is, with its count; a drag orders the top level (one
// commit, Esc none, a locked tile drags nowhere); the keys; the menu (chosen first) with show and lock; past 40 tiles
// drawn in part with the focused tile kept.
import { dom, pointer } from './dom.test-helper.ts';
import { cleanup, fire, mount, rightClick } from './render.test-helper.ts';
import { frame, useTestClock } from './clock.test-helper.ts';
import { same } from './safe-assert.test-helper.ts';
import { afterEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useState } from 'react';
import { LayersRail, type LayersRailProps } from './layers-rail.ts';
import { holdAt } from './hold.ts';
import type { LayerFlag, LayerNode, LayerPlace } from './layer-tree-model.ts';
import type { Commit } from './types.ts';
import { TextIcon, GroupIcon } from '../icons/icons.ts';

useTestClock();
let undo: (() => void) | null = null;
afterEach(() => {
  cleanup();
  undo?.();
  undo = null;
});

/** Tiles 28 px tall, the column 300 px tall at the window's top. */
function layout(tile = 28, view = 300): void {
  const proto = dom.HTMLElement.prototype as unknown as Record<string, unknown>;
  const kept = new Map<string, PropertyDescriptor | undefined>();
  const tops = new WeakMap<HTMLElement, number>();
  const find = (name: string) => {
    let owner: object | null = dom.HTMLElement.prototype;
    while (owner && !Object.getOwnPropertyDescriptor(owner, name)) owner = Object.getPrototypeOf(owner);
    return owner ? Object.getOwnPropertyDescriptor(owner, name) : undefined;
  };
  const is = (el: HTMLElement, c: string) => el.classList?.contains(c);
  const own = (name: string, get: (el: HTMLElement) => number | undefined, set?: (el: HTMLElement, v: number) => boolean) => {
    const had = find(name);
    kept.set(name, Object.getOwnPropertyDescriptor(dom.HTMLElement.prototype, name));
    Object.defineProperty(dom.HTMLElement.prototype, name, {
      configurable: true,
      get(this: HTMLElement) {
        return get(this) ?? (had?.get ? had.get.call(this) : had?.value);
      },
      set(this: HTMLElement, v: number) {
        if (!set?.(this, v)) had?.set?.call(this, v);
      },
    });
  };
  own('offsetHeight', (el) => (is(el, 'pu-layersrail__tile') ? tile : is(el, 'pu-layersrail__scroller') ? view : undefined));
  own('clientHeight', (el) => (is(el, 'pu-layersrail__scroller') ? view : undefined));
  own('clientTop', (el) => (is(el, 'pu-layersrail__scroller') ? 0 : undefined));
  own('scrollTop', (el) => (is(el, 'pu-layersrail__scroller') ? (tops.get(el) ?? 0) : undefined), (el, v) => {
    if (!is(el, 'pu-layersrail__scroller')) return false;
    tops.set(el, Math.max(0, v));
    return true;
  });
  const rect = proto.getBoundingClientRect as () => DOMRect;
  proto.getBoundingClientRect = function (this: HTMLElement) {
    const box = (top: number, height: number) => ({ left: 0, x: 0, top, y: top, width: 40, height, right: 40, bottom: top + height, toJSON() {} }) as DOMRect;
    if (is(this, 'pu-layersrail__scroller')) return box(0, view);
    if (is(this, 'pu-layersrail__tiles')) return box(-(tops.get(this.parentElement as HTMLElement) ?? 0), 1000);
    return rect.call(this);
  };
  undo = () => {
    proto.getBoundingClientRect = rect;
    for (const [name, had] of kept) {
      if (had) Object.defineProperty(dom.HTMLElement.prototype, name, had);
      else delete proto[name];
    }
  };
}

const KINDS = { text: { name: 'Text', icon: TextIcon, hue: 1 as const }, group: { name: 'Group', icon: GroupIcon, hue: 'group' as const } };
const NODES: LayerNode[] = [
  { id: 'a', kind: 'text', name: 'Alpha', marks: { keyed: true } },
  { id: 'G', kind: 'group', name: 'Small', children: [{ id: 'c', kind: 'text', name: 'Charlie' }, { id: 'd', kind: 'text', name: 'Delta' }, { id: 'e', kind: 'text', name: 'Echo' }] },
  { id: 'b', kind: 'text', name: 'Bravo', hidden: true },
  { id: 'L', kind: 'text', name: 'Locked', locked: true },
  { id: 'f', kind: 'text', name: 'Foxtrot' },
];
type Got = { select: [string[], string][]; move: Commit<readonly LayerPlace[]>[]; opened: number; hide: Commit<readonly LayerFlag[]>[]; lock: Commit<readonly LayerFlag[]>[] };
const got = (): Got => ({ select: [], move: [], opened: 0, hide: [], lock: [] });

function Rail(props: { got: Got; nodes?: LayerNode[]; selected?: string[]; more?: Partial<LayersRailProps> }) {
  const [selected, setSelected] = useState<string[]>(props.selected ?? []);
  return h(LayersRail, {
    nodes: props.nodes ?? NODES,
    kinds: KINDS,
    selected,
    onSelect: (ids, how) => {
      props.got.select.push([ids, how]);
      setSelected(ids);
    },
    onOpen: () => void (props.got.opened += 1),
    onAdd: () => undefined,
    onFind: () => undefined,
    onMove: (c) => props.got.move.push(c),
    onHide: (c) => props.got.hide.push(c),
    onLock: (c) => props.got.lock.push(c),
    ...props.more,
  });
}

const tile = (id: string) => dom.document.querySelector<HTMLElement>(`.pu-layersrail__tile[data-id="${id}"]`)!;
const click = (el: Element, more: { shiftKey?: boolean; metaKey?: boolean } = {}) => fire(el, new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, ...more }));
const press = (el: Element, key: string, more: { shiftKey?: boolean; altKey?: boolean } = {}) =>
  act(() => {
    el.dispatchEvent(new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key, ...more }));
  });

test('a region named “Layers, folded”: its tools first (Open the layers), then a listbox of tiles with one tab stop', () => {
  layout();
  const g = got();
  const m = mount(h(Rail, { got: g, more: { adding: true } }));
  const rail = m.find('.pu-layersrail')!;
  assert.equal(rail.getAttribute('role'), 'region');
  assert.equal(rail.getAttribute('aria-label'), 'Layers, folded');
  const buttons = m.all('.pu-layersrail__tools button');
  assert.deepEqual(buttons.map((b) => b.getAttribute('aria-label')), ['Open the layers', 'Add', 'Find a layer']);
  assert.equal(buttons[1]!.getAttribute('aria-pressed'), 'true', 'Add shows pressed while the library is open');
  click(buttons[0]!);
  assert.equal(g.opened, 1);
  const list = m.find('[role="listbox"]')!;
  assert.equal(list.getAttribute('aria-multiselectable'), 'true');
  assert.deepEqual(m.all('[role="option"]').map((o) => o.getAttribute('aria-label')), ['Alpha', 'Small', 'Bravo', 'Locked', 'Foxtrot']);
  assert.equal(m.all('[role="listbox"] [tabindex="0"]').length, 1);
  assert.equal(tile('G').getAttribute('aria-setsize'), '5');
  assert.equal(tile('G').getAttribute('aria-posinset'), '2');
});

test('a press chooses (replace), ⇧ adds, the command key toggles; a group is chosen when a layer inside it is, and says its count', () => {
  layout();
  const g = got();
  const m = mount(h(Rail, { got: g }));
  click(tile('a'));
  click(tile('f'), { shiftKey: true });
  click(tile('a'), { metaKey: true });
  assert.deepEqual(g.select, [
    [['a'], 'replace'],
    [['a', 'f'], 'add'],
    [['f'], 'toggle'],
  ]);
  m.render(h(Rail, { got: g, selected: ['d'] }));
  m.unmount();
  const n = mount(h(Rail, { got: g, selected: ['d'] }));
  assert.equal(tile('G').getAttribute('aria-selected'), 'true', 'its layer is chosen in the panel');
  assert.equal(tile('G').hasAttribute('data-chosen'), true);
  assert.equal(n.find('.pu-layersrail__count')!.textContent, '3');
  assert.equal(tile('G').getAttribute('aria-description'), 'group of 3 layers');
  assert.equal(tile('b').getAttribute('aria-description'), 'text layer, hidden');
  assert.equal(tile('a').getAttribute('aria-description'), 'text layer, keyed');
  assert.ok(n.find(`.pu-layersrail__tile[data-id="a"] .pu-layersrail__mark[data-mark="keyed"]`));
});

async function drag(from: string, ys: number[], lift = true): Promise<void> {
  const list = dom.document.querySelector('.pu-layersrail__tiles')!;
  const y0 = Number(tile(from).dataset.index) * 28 + 14;
  act(() => pointer(tile(from), 'pointerdown', 20, { y: y0 }));
  for (const y of ys) {
    act(() => pointer(list, 'pointermove', 20, { y }));
    await frame();
  }
  if (lift) {
    act(() => pointer(list, 'pointerup', 20, { y: ys[ys.length - 1]! }));
    await frame();
  }
}

test('a drag two places down commits once with from; Esc puts it back; a locked tile drags nowhere', async () => {
  layout();
  const g = got();
  mount(h(Rail, { got: g }));
  await drag('a', [20, 40, 3 * 28]);
  assert.equal(g.move.length, 1);
  assert.deepEqual(g.move[0]!.value, [{ id: 'a', parent: null, index: 2 }]);
  assert.deepEqual(g.move[0]!.from, [{ id: 'a', parent: null, index: 0 }]);
  assert.match(g.move[0]!.gesture, /^drag:/);
  assert.deepEqual(g.select, [], 'a drag chooses nothing');
  await drag('a', [20, 40, 3 * 28], false);
  act(() => {
    dom.dispatchEvent(new dom.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
  });
  act(() => pointer(dom.document.querySelector('.pu-layersrail__tiles')!, 'pointerup', 20, { y: 84 }));
  await frame();
  assert.equal(g.move.length, 1, 'Esc: none');
  await drag('L', [3 * 28, 20]);
  assert.equal(g.move.length, 1, 'a locked tile drags nowhere');
});

test('the keys: ↑ ↓ choose, ⇧ adds, Home and End, ⌥ ↓ moves one place (one commit), ↵ chooses and opens the panel', () => {
  layout();
  const g = got();
  mount(h(Rail, { got: g }));
  click(tile('a'));
  act(() => tile('a').focus());
  press(tile('a'), 'ArrowDown');
  assert.deepEqual(g.select.at(-1), [['G'], 'replace']);
  same(dom.document.activeElement, tile('G'));
  press(tile('G'), 'ArrowDown', { shiftKey: true });
  assert.deepEqual(g.select.at(-1), [['G', 'b'], 'add']);
  press(tile('b'), 'End');
  assert.deepEqual(g.select.at(-1), [['f'], 'replace']);
  press(tile('f'), 'Home');
  assert.deepEqual(g.select.at(-1), [['a'], 'replace']);
  press(tile('a'), 'ArrowDown', { altKey: true });
  assert.equal(g.move.length, 1);
  assert.deepEqual(g.move[0]!.value, [{ id: 'a', parent: null, index: 1 }]);
  assert.match(g.move[0]!.gesture, /^key:/);
  press(tile('a'), 'Enter');
  assert.deepEqual(g.select.at(-1), [['a'], 'replace']);
  assert.equal(g.opened, 1);
});

test('a locked tile is not moved from the rail by the keys either, nor lifted by a finger’s hold', async () => {
  // A hold's 450 ms run on the test's own timers, never on the machine's speed.
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    layout();
    const g = got();
    mount(h(Rail, { got: g }));
    click(tile('L'));
    act(() => tile('L').focus());
    press(tile('L'), 'ArrowUp', { altKey: true });
    press(tile('L'), 'ArrowDown', { altKey: true });
    assert.equal(g.move.length, 0, '⌥ ↑ ↓ moves nothing');
    act(() => pointer(tile('L'), 'pointerdown', 20, { y: 3 * 28 + 14, pointerType: 'touch', pointerId: 5 }));
    act(() => mock.timers.tick(450));
    assert.equal(tile('L').hasAttribute('data-lifted'), false, 'not drawn lifted');
    act(() => pointer(dom, 'pointerup', 20, { y: 3 * 28 + 14, pointerType: 'touch', pointerId: 5 }));
    // An unlocked one is.
    act(() => pointer(tile('f'), 'pointerdown', 20, { y: 4 * 28 + 14, pointerType: 'touch', pointerId: 6 }));
    act(() => mock.timers.tick(450));
    assert.equal(tile('f').hasAttribute('data-lifted'), true);
    act(() => pointer(dom, 'pointerup', 20, { y: 4 * 28 + 14, pointerType: 'touch', pointerId: 6 }));
    assert.equal(holdAt(6, 20, 4 * 28 + 14), 'none', 'the lift is let go with the finger');
  } finally {
    mock.timers.reset();
  }
});

test('a right click chooses the tile first and opens its layer’s menu: show and lock, each one commit', () => {
  layout();
  const g = got();
  const m = mount(h(Rail, { got: g, selected: ['a'] }));
  rightClick(tile('b'));
  assert.deepEqual(g.select.at(-1), [['b'], 'replace']);
  const lines = m.all('[role="menu"] [role^="menuitem"]');
  assert.deepEqual(lines.map((l) => l.querySelector('.pu-menu__word')?.textContent), ['Show', 'Lock']);
  click(lines[0]!);
  assert.deepEqual(g.hide.map((c) => [c.value, c.from, c.label]), [[[{ id: 'b', on: false }], [{ id: 'b', on: true }], 'Show']], 'one commit in the tree’s shape: a list of one');
  m.unmount();
  const n = mount(h(Rail, { got: g, more: { menu: false } }));
  assert.ok(tile('a').getAttribute('data-menu') === null, 'outside a provider it names no kind');
  n.unmount();
});

test('past 40 tiles: drawn in part; the focused tile stays in the page wherever the column is scrolled', async () => {
  layout(28, 300);
  const g = got();
  const nodes = Array.from({ length: 200 }, (_, i) => ({ id: `t${i}`, kind: 'text', name: `Layer ${i}` }));
  const m = mount(h(Rail, { got: g, nodes }));
  const count = () => m.all('[role="option"]').length;
  assert.ok(count() <= 30, String(count()));
  click(tile('t1'));
  act(() => tile('t1').focus());
  const sc = m.find('.pu-layersrail__scroller')!;
  act(() => {
    sc.scrollTop = 150 * 28;
    sc.dispatchEvent(new dom.Event('scroll'));
  });
  await frame();
  same(dom.document.activeElement, tile('t1'));
  assert.ok(tile('t150'));
  assert.equal(tile('t150').getAttribute('aria-posinset'), '151');
  assert.equal(tile('t150').getAttribute('aria-setsize'), '200');
});

test('a double-click on the rail’s ground opens the panel; on a tile it does not', () => {
  layout();
  const g = got();
  const m = mount(h(Rail, { got: g }));
  fire(m.find('.pu-layersrail__rule')!, new dom.MouseEvent('dblclick', { bubbles: true }));
  assert.equal(g.opened, 1);
  fire(tile('a'), new dom.MouseEvent('dblclick', { bubbles: true }));
  assert.equal(g.opened, 1);
});
