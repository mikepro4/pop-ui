// LayersRail: a region holding its tools and a listbox of tiles with one tab stop; a press chooses (⇧ adds, the command
// key toggles); a group is one tile, chosen when a layer inside it is, with its count; a drag orders the top level (one
// commit, Esc none, a locked tile drags nowhere); the keys; the menu (chosen first) with show and lock; past 40 tiles
// drawn in part with the focused tile kept.
import { dom, pointer } from './dom.test-helper.ts';
import { cleanup, fire, mount, rightClick } from './render.test-helper.ts';
import { frame, useTestClock } from './clock.test-helper.ts';
import { same } from './safe-assert.test-helper.ts';
import { underPointer, watchSettling } from './settling.test-helper.ts';
import { afterEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useState } from 'react';
import { LayersRail, type LayersRailProps } from './layers-rail.ts';
import { PanelGroup } from './panel-group.ts';
import { Panel } from './panel.ts';
import { ContextMenuProvider, defineMenus } from './context-menu.ts';
import { holdAt } from './hold.ts';
import type { LayerFlag, LayerNode, LayerPlace } from './layer-tree-model.ts';
import type { Commit } from './types.ts';
import { useHistory, type History } from './use-history.ts';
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
    if (is(this, 'pu-layersrail__tile') && this.dataset.index !== undefined) return box(Number(this.dataset.index) * tile - (tops.get(this.closest('.pu-layersrail__scroller') as HTMLElement) ?? 0), tile);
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
const press = (el: Element, key: string, more: { shiftKey?: boolean; altKey?: boolean; repeat?: boolean } = {}) =>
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

test('Add hands the consumer the button it was pressed on', () => {
  layout();
  const at: HTMLElement[] = [];
  const m = mount(h(Rail, { got: got(), more: { onAdd: (button) => void at.push(button) } }));
  const add = m.all('.pu-layersrail__tools button').find((b) => b.getAttribute('aria-label') === 'Add')!;
  click(add.querySelector('svg')!);
  assert.equal(at.length, 1);
  same(at[0], add, 'the button, not what was pressed inside it');
});

test('menu={false} in a provider: a right click on a tile chooses it alone before the registry’s menu opens', () => {
  layout();
  const g = got();
  const registry = defineMenus({ commands: { dup: { label: 'Duplicate', run: () => undefined } }, menus: { layer: ['dup'] }, window: 'layer' });
  const m = mount(h(ContextMenuProvider, { registry, children: h(Rail, { got: g, selected: ['a'], more: { menu: false } }) }));
  rightClick(tile('b'));
  assert.deepEqual(g.select, [[['b'], 'replace']]);
  assert.deepEqual(m.all('[role="menu"] .pu-menu__word').map((w) => w.textContent), ['Duplicate']);
});

const toolNames = () => Array.from(dom.document.querySelectorAll('.pu-dock__rail button, .pu-layersrail__tools button')).map((b) => b.getAttribute('aria-label'));
const docked = (more: Partial<LayersRailProps> = {}) =>
  h(PanelGroup, {
    label: 'Workspace',
    autoFold: false,
    defaultLayout: { layers: { size: 240, folded: true } },
    children: [
      h(Panel, { key: 'l', id: 'layers', title: 'Layers', dock: { side: 'start', min: 200, max: 360, rest: 240, rail: h(Rail, { got: got(), more }) }, children: 'rows' }),
      h(PanelGroup.Fill, { key: 'f', children: 'picture' }),
    ],
  });

test('in a docked panel’s rail one button opens the layers, the dock’s own; the rail draws its own elsewhere, or as openButton says', () => {
  layout();
  const m = mount(docked());
  assert.deepEqual(toolNames(), ['Open the layers', 'Add', 'Find a layer']);
  assert.ok(m.find('.pu-dock__rail > .pu-dock__toggle'), 'the one left is the dock’s');
  m.unmount();
  const n = mount(docked({ openButton: true }));
  assert.deepEqual(toolNames(), ['Open the layers', 'Open the layers', 'Add', 'Find a layer'], 'asked for: drawn');
  n.unmount();
  const alone = mount(h(Rail, { got: got(), more: { openButton: false } }));
  assert.deepEqual(toolNames(), ['Add', 'Find a layer']);
  alone.unmount();
  // With no tool of its own: no empty toolbar; the rule stays under the dock's button, and goes where there is none.
  const bare = { onAdd: undefined as never, onFind: undefined as never };
  const inside = mount(docked(bare));
  assert.equal(inside.all('.pu-layersrail__tools').length, 0);
  assert.equal(inside.all('.pu-layersrail__rule').length, 1);
  inside.unmount();
  const outside = mount(h(Rail, { got: got(), more: { ...bare, openButton: false } }));
  assert.equal(outside.all('.pu-layersrail__tools, .pu-layersrail__rule').length, 0);
});

test('what a layer loads goes round its picture: a spinner in the middle while nobody knows how much, then the ring of its share', () => {
  layout();
  const g = got();
  const nodes: LayerNode[] = [
    { id: 'w', kind: 'text', name: 'Waits', marks: { loading: 'waiting' } },
    { id: 's', kind: 'text', name: 'Comes', marks: { loading: 0.4 } },
    { id: 'n', kind: 'text', name: 'Here' },
  ];
  mount(h(Rail, { got: g, nodes }));
  const at = (id: string): HTMLElement | null => tile(id).querySelector<HTMLElement>('.pu-layersrail__waiting');
  assert.deepEqual([at('w')!.children.length, at('w')!.querySelector('.pu-spinner') !== null], [1, true]);
  assert.deepEqual([at('s')!.children.length, at('s')!.querySelector<HTMLElement>('.pu-ring')!.style.getPropertyValue('--pu-ready-share')], [1, '0.4']);
  assert.ok(at('n') === null);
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

test('a tile let go is seen on its way, and those between close up; the next drag and a key find every tile in its place', async () => {
  layout();
  const settled = watchSettling('.pu-layersrail__tile', 29);
  const pointerGone = underPointer('.pu-layersrail__tile');
  const hovered: (string | null)[] = [];
  function Kept() {
    const [order, setOrder] = useState(['a', 'b', 'c', 'd']);
    return h(LayersRail, { nodes: order.map((id) => ({ id, kind: 'text', name: id })), kinds: KINDS, selected: [], onSelect() {}, onOpen() {}, onHover: (id) => void hovered.push(id), onMove: (c) => setOrder((now) => {
      const next = now.filter((id) => id !== c.value[0]!.id);
      next.splice(c.value[0]!.index, 0, c.value[0]!.id);
      return next;
    }) });
  }
  try {
    mount(h(Kept));
    const over = (id: string, y: number): void => act(() => void tile(id).dispatchEvent(new dom.PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse', clientX: 20, clientY: y })));
    await drag('a', [20, 40, 3 * 28]);
    assert.deepEqual([settled.going(), settled.held()], [{ b: 29, c: 29, a: -58 }, ['a']]);
    // What goes by under the pointer, which rests where the tile was let go, is not told.
    over('b', 3 * 28 - 10);
    over('c', 3 * 28 - 10);
    assert.deepEqual(hovered, []);
    await drag('d', [80], false);
    assert.deepEqual([settled.going(), settled.held()], [{}, []]);
    assert.deepEqual(hovered, ['a'], 'the tile that stands there, once every tile does');
    act(() => pointer(dom.document.querySelector('.pu-layersrail__tiles')!, 'pointermove', 20, { y: 0 }));
    await frame();
    act(() => pointer(dom.document.querySelector('.pu-layersrail__tiles')!, 'pointerup', 20, { y: 0 }));
    assert.deepEqual(settled.going(), { d: 87, b: -29, c: -29, a: -29 });
    act(() => void tile('d').dispatchEvent(new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'ArrowDown' })));
    assert.deepEqual(settled.going(), {});
    // A pen that is lifted leaves where it was, over a tile, and is over none.
    hovered.length = 0;
    await drag('d', [20, 40, 3 * 28]);
    act(() => void dom.document.querySelector('.pu-layersrail__tiles')!.dispatchEvent(new dom.PointerEvent('pointerout', { bubbles: true, pointerType: 'pen', relatedTarget: dom.document.body, clientX: 20, clientY: 3 * 28 - 10 })));
    settled.finish();
    assert.deepEqual(hovered, [null]);
  } finally {
    pointerGone();
    settled.stop();
  }
});

test('a tile of a layer taken out fades where it stood as those under it close up; back by an undo, it comes in', async () => {
  layout();
  const settled = watchSettling('.pu-layersrail__tile', 29);
  settled.takes(140, 200, 100);
  let put: (ids: string) => Promise<void> = async () => undefined;
  function Kept() {
    const [ids, setIds] = useState('abcd');
    put = (to) => act(async () => setIds(to));
    return h(LayersRail, { nodes: [...ids].map((id) => ({ id, kind: 'text', name: id })), kinds: KINDS, selected: [], onSelect() {}, onOpen() {} });
  }
  try {
    mount(h(Kept));
    await put('acd');
    assert.deepEqual([settled.going(), Object.values(settled.fades())], [{ c: 29, d: 29 }, ['out, after 0, in 100']]);
    assert.equal(dom.document.querySelectorAll('[role="option"]').length, 3);
    settled.finish();
    await put('abcd');
    assert.deepEqual([settled.going(), Object.values(settled.fades())], [{ c: -29, d: -29 }, ['in, after 100, in 140']]);
  } finally {
    settled.stop();
  }
});

test('the tile carried taken away: its line goes, and none comes back on the next move', async () => {
  layout();
  const g = got();
  const m = mount(h(Rail, { got: g }));
  const line = () => dom.document.querySelector<HTMLElement>('.pu-layersrail__drop')!;
  await drag('a', [20, 2 * 28 + 2], false);
  assert.equal(line().hidden, false);
  m.render(h(Rail, { got: g, nodes: NODES.slice(1) }));
  assert.equal(line().hidden, true);
  const list = dom.document.querySelector('.pu-layersrail__tiles')!;
  act(() => pointer(list, 'pointermove', 20, { y: 80 }));
  await frame();
  assert.equal(line().hidden, true);
  act(() => pointer(list, 'pointerup', 20, { y: 80 }));
  await frame();
  assert.equal(g.move.length, 0);
});

test('a release far from the last move lands where the line showed; with no line shown, nothing moves', async () => {
  layout();
  const g = got();
  mount(h(Rail, { got: g }));
  const list = dom.document.querySelector('.pu-layersrail__tiles')!;
  await drag('a', [20, 2 * 28 + 2], false);
  assert.equal(dom.document.querySelector<HTMLElement>('.pu-layersrail__drop')!.style.top, `${2 * 28}px`);
  act(() => pointer(list, 'pointerup', 20, { y: 5 * 28 }));
  await frame();
  assert.deepEqual(g.move.map((c) => c.value), [[{ id: 'a', parent: null, index: 1 }]], 'under the group, not at the foot');
  await drag('a', [], false);
  act(() => pointer(list, 'pointermove', 20, { y: 60 }));
  act(() => pointer(list, 'pointerup', 20, { y: 5 * 28 }));
  await frame();
  assert.equal(g.move.length, 1);
  assert.deepEqual(g.select, []);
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
  press(tile('a'), 'ArrowDown', { altKey: true, repeat: true });
  assert.equal(g.move.length, 1, 'held, it moves nothing more');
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

/** A rail that applies every hide and lock and records it with the library's own history. */
let hist: History | null = null;
let nodesNow: readonly LayerNode[] = [];
function Recorded(props: { start: LayerNode[]; selected: string[]; got?: Got }) {
  const [nodes, setNodes] = useState<readonly LayerNode[]>(props.start);
  const [selected, setSelected] = useState<string[]>(props.selected);
  nodesNow = nodes;
  const history = useHistory();
  hist = history;
  const apply = (key: 'hidden' | 'locked') => (flags: readonly LayerFlag[]) =>
    setNodes((now) => now.map((n) => {
      const f = flags.find((x) => x.id === n.id);
      return f ? { ...n, [key]: f.on } : n;
    }));
  return h(LayersRail, {
    nodes,
    kinds: KINDS,
    selected,
    onSelect: (ids) => setSelected(ids),
    onOpen: () => undefined,
    onHide: (c) => {
      props.got?.hide.push(c);
      apply('hidden')(c.value);
      history.record(c, apply('hidden'));
    },
    onLock: (c) => {
      props.got?.lock.push(c);
      apply('locked')(c.value);
      history.record(c, apply('locked'));
    },
  });
}
const state = () => nodesNow.map((n) => `${n.id}:${n.hidden ? 'H' : '-'}${n.locked ? 'L' : '-'}`).join(' ');
const lineOf = (word: string) => Array.from(dom.document.querySelectorAll<HTMLElement>('[role="menu"] [role^="menuitem"]')).find((l) => l.querySelector('.pu-menu__word')?.textContent === word);
const words = () => Array.from(dom.document.querySelectorAll('[role="menu"] [role^="menuitem"] .pu-menu__word')).map((w) => w.textContent);

test('with useHistory: the menu’s Hide and Lock on a tile among the chosen act on every chosen layer, one step each, undone and redone exactly', () => {
  layout();
  const g = got();
  const start: LayerNode[] = [{ id: 'a', kind: 'text', name: 'Alpha', locked: true }, { id: 'b', kind: 'text', name: 'Bravo' }, { id: 'c', kind: 'text', name: 'Charlie' }];
  mount(h(Recorded, { start, selected: ['a', 'b'], got: g }));
  rightClick(tile('b'));
  click(lineOf('Hide')!);
  assert.equal(g.hide.length, 1, 'one commit for the two tiles');
  assert.deepEqual(g.hide[0]!.value, [{ id: 'a', on: true }, { id: 'b', on: true }], 'every chosen layer, in the tree’s order');
  assert.deepEqual(g.hide[0]!.from, [{ id: 'a', on: false }, { id: 'b', on: false }]);
  assert.equal(g.hide[0]!.label, 'Hide');
  rightClick(tile('a'));
  assert.deepEqual(words(), ['Show', 'Lock'], 'both hidden: Show; one of them locked: Lock, as the tree says it');
  click(lineOf('Lock')!);
  assert.deepEqual(g.lock[0]!.value, [{ id: 'a', on: true }, { id: 'b', on: true }]);
  assert.deepEqual(g.lock[0]!.from, [{ id: 'a', on: true }, { id: 'b', on: false }], 'each its own state before');
  assert.equal(state(), 'a:HL b:HL c:--');
  assert.equal(hist!.steps.length, 2);
  act(() => void hist!.undo());
  assert.equal(state(), 'a:HL b:H- c:--', 'a was locked before: it stays locked');
  act(() => void hist!.undo());
  assert.equal(state(), 'a:-L b:-- c:--', 'back exactly');
  act(() => void hist!.redo());
  assert.equal(state(), 'a:HL b:H- c:--');
  act(() => void hist!.redo());
  assert.equal(state(), 'a:HL b:HL c:--', 'forward exactly');
});

test('the menu of a tile that is not chosen acts on that tile alone (it becomes the choice), and its words are its own', () => {
  layout();
  const g = got();
  const start: LayerNode[] = [{ id: 'a', kind: 'text', name: 'Alpha', hidden: true }, { id: 'b', kind: 'text', name: 'Bravo', hidden: true }, { id: 'c', kind: 'text', name: 'Charlie' }];
  mount(h(Recorded, { start, selected: ['a', 'b'], got: g }));
  rightClick(tile('c'));
  assert.deepEqual(words(), ['Hide', 'Lock']);
  click(lineOf('Hide')!);
  assert.deepEqual(g.hide.map((c) => [c.value, c.from]), [[[{ id: 'c', on: true }], [{ id: 'c', on: false }]]]);
  assert.equal(state(), 'a:H- b:H- c:H-');
  // A chosen set with one hidden and one shown: Hide hides both; the one hidden already is listed as it was.
  cleanup();
  const h2 = got();
  mount(h(Recorded, { start: [{ id: 'a', kind: 'text', name: 'Alpha', hidden: true }, { id: 'b', kind: 'text', name: 'Bravo' }], selected: ['b', 'a'], got: h2 }));
  rightClick(tile('a'));
  assert.deepEqual(words(), ['Hide', 'Lock'], 'mixed: Hide');
  click(lineOf('Hide')!);
  assert.deepEqual(h2.hide[0]!.value, [{ id: 'a', on: true }, { id: 'b', on: true }]);
  assert.deepEqual(h2.hide[0]!.from, [{ id: 'a', on: true }, { id: 'b', on: false }]);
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

test('a layer’s own icon stands on its tile in the place of its kind’s', () => {
  layout();
  const star = h('svg', { 'data-star': '' });
  mount(h(Rail, { got: got(), nodes: [{ id: 'a', kind: 'text', name: 'Alpha' }, { id: 'b', kind: 'text', name: 'Bravo', icon: star }, { id: 'G', kind: 'group', name: 'Sky', icon: star, children: [{ id: 'c', kind: 'text', name: 'Charlie' }] }] }));
  assert.deepEqual(['a', 'b', 'G'].map((id) => tile(id).querySelectorAll('.pu-layersrail__inner [data-star]').length), [0, 1, 1]);
  assert.equal(tile('b').querySelectorAll('.pu-layersrail__inner svg').length, 1, 'its kind’s is not there too');
});
