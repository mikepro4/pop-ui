// Layers: the tree pattern counted whole, one tab stop; choosing by a press, ⇧, the command key, the arrows and a
// typed name; groups by the arrows across a fold; rename in place (one commit, Esc and an empty name put it back,
// focus back on the row); hide, lock and solo; a drag that moves before, after and into, refuses its own children,
// opens a folded group after a rest, scrolls near the ends and is one commit (Esc: none); ⌥ ↑ ↓; find; a long list
// drawn in part; the menu by a right click (the row chosen first), by ⇧ F10, and inside a registry's provider.
import { dom, key, pointer } from './dom.test-helper.ts';
import { cleanup, fire, mount, readings, rightClick, wait as waitReal } from './render.test-helper.ts';
import { frame, runFrame, useTestClock, wait } from './clock.test-helper.ts';
import { typeInto } from './consumers.test-helper.ts';
import { browserResize, fakeResize } from './frame.test-helper.ts';
import { same } from './safe-assert.test-helper.ts';
import { underPointer, watchSettling } from './settling.test-helper.ts';
import { afterEach, beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, StrictMode, useState, type ReactNode } from 'react';
import { Layers, type LayersProps } from './layer-tree.ts';
import { LayerRow } from './layer-row.ts';
import { LayersRail } from './layers-rail.ts';
import { PanelGroup } from './panel-group.ts';
import { Panel } from './panel.ts';
import { ContextMenuProvider, defineMenus } from './context-menu.ts';
import { middleCut } from './middle-cut.ts';
import { moveLayers, stepLayers, flattenTree, indexTree, placesOf, type LayerFlag, type LayerNode, type LayerPlace } from './layer-tree-model.ts';
import { useHistory, type History } from './use-history.ts';
import { TextIcon, ImageIcon, GroupIcon } from '../icons/icons.ts';
import type { Commit } from './types.ts';

useTestClock();
let undoLayout: (() => void) | null = null;
// ⌘ is pressed here: the page is a Mac's.
beforeEach(() => dom.document.documentElement.setAttribute('data-os', 'mac'));
afterEach(() => {
  cleanup();
  undoLayout?.();
  undoLayout = null;
});

const KINDS = {
  text: { name: 'Text', icon: TextIcon, hue: 1 as const },
  picture: { name: 'Picture', icon: ImageIcon, hue: 4 as const },
  group: { name: 'Group', icon: GroupIcon, hue: 'group' as const },
};

/** Rows of `row` px, a scroller `tall` px tall at the window's top; the tree starts at the scroller's top. */
function layout(row = 28, tall: number | (() => number) = 540): void {
  const view = typeof tall === 'number' ? () => tall : tall;
  const proto = dom.HTMLElement.prototype as unknown as Record<string, unknown>;
  const kept = new Map<string, PropertyDescriptor | undefined>();
  const tops = new WeakMap<HTMLElement, number>();
  const find = (name: string): PropertyDescriptor | undefined => {
    let owner: object | null = dom.HTMLElement.prototype;
    while (owner && !Object.getOwnPropertyDescriptor(owner, name)) owner = Object.getPrototypeOf(owner);
    return owner ? Object.getOwnPropertyDescriptor(owner, name) : undefined;
  };
  const isScroller = (el: HTMLElement) => el.classList?.contains('pu-layers__scroller');
  const isRow = (el: HTMLElement) => el.classList?.contains('pu-layerrow');
  const isTree = (el: HTMLElement) => el.classList?.contains('pu-layers__tree');
  const treeHeight = (el: HTMLElement) => parseFloat(el.style.height) || el.querySelectorAll('.pu-layerrow[role="treeitem"]').length * row;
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
  own('offsetHeight', (el) => (isRow(el) ? row : isScroller(el) ? view() : isTree(el) ? treeHeight(el) : undefined));
  own('clientHeight', (el) => (isScroller(el) ? view() : undefined));
  own('clientTop', (el) => (isScroller(el) ? 0 : undefined));
  own('scrollHeight', (el) => (isScroller(el) ? Math.max(view(), treeHeight(el.querySelector('.pu-layers__tree') as HTMLElement)) : undefined));
  own('scrollTop', (el) => (isScroller(el) ? (tops.get(el) ?? 0) : undefined), (el, v) => {
    if (!isScroller(el)) return false;
    const max = Math.max(0, treeHeight(el.querySelector('.pu-layers__tree') as HTMLElement) - view());
    const was = tops.get(el) ?? 0;
    tops.set(el, Math.min(max, Math.max(0, v)));
    // A browser tells a scroll by a scroll event, at the next frame.
    if (tops.get(el) !== was) dom.requestAnimationFrame(() => el.dispatchEvent(new dom.Event('scroll')));
    return true;
  });
  const rect = proto.getBoundingClientRect as () => DOMRect;
  proto.getBoundingClientRect = function (this: HTMLElement) {
    const box = (top: number, height: number) => ({ left: 0, x: 0, top, y: top, width: 240, height, right: 240, bottom: top + height, toJSON() {} }) as DOMRect;
    if (isScroller(this)) return box(0, view());
    if (isTree(this)) {
      const sc = this.closest('.pu-layers__scroller') as HTMLElement;
      return box(-(tops.get(sc) ?? 0), treeHeight(this));
    }
    if (isRow(this) && this.dataset.index !== undefined) return box(Number(this.dataset.index) * row - (tops.get(this.closest('.pu-layers__scroller') as HTMLElement) ?? 0), row);
    return rect.call(this);
  };
  undoLayout = () => {
    proto.getBoundingClientRect = rect;
    for (const [name, had] of kept) {
      if (had) Object.defineProperty(dom.HTMLElement.prototype, name, had);
      else delete proto[name];
    }
  };
}

const leaf = (id: string, name = id, kind = 'text', more: Partial<LayerNode> = {}): LayerNode => ({ id, kind, name, ...more });
/** a, b, G (c, d, H (e)), f */
const TREE: LayerNode[] = [leaf('a', 'Alpha'), leaf('b', 'Bravo', 'picture'), { id: 'G', kind: 'group', name: 'Group', children: [leaf('c', 'Charlie'), leaf('d', 'Delta'), { id: 'H', kind: 'group', name: 'Inner', children: [leaf('e', 'Echo')] }] }, leaf('f', 'Foxtrot')];

type Heard = { select: [string[], string][]; move: Commit<readonly LayerPlace[]>[]; rename: [string, Commit<string>][]; hide: Commit<readonly LayerFlag[]>[]; lock: Commit<readonly LayerFlag[]>[]; solo: (string | null)[]; remove: (readonly string[])[]; open: string[][]; hover: (string | null)[]; renders: number };
const heard = (): Heard => ({ select: [], move: [], rename: [], hide: [], lock: [], solo: [], remove: [], open: [], hover: [], renders: 0 });

/** A host that keeps the selection and applies nothing else (unless `apply`), so what Layers sends is what we read. */
function Host(props: { nodes?: LayerNode[]; selected?: string[]; got: Heard; more?: Partial<LayersProps> }) {
  const [selected, setSelected] = useState<string[]>(props.selected ?? []);
  props.got.renders += 1;
  return h(Layers, {
    nodes: props.nodes ?? TREE,
    kinds: KINDS,
    selected,
    onSelect: (ids, how) => {
      props.got.select.push([ids, how]);
      setSelected(ids);
    },
    onOpenChange: (open) => props.got.open.push(open),
    onMove: (c) => props.got.move.push(c),
    onRename: (id, c) => props.got.rename.push([id, c]),
    onHide: (c) => props.got.hide.push(c),
    onLock: (c) => props.got.lock.push(c),
    onSolo: (id) => props.got.solo.push(id),
    onDelete: (ids) => props.got.remove.push(ids),
    onHover: (id) => props.got.hover.push(id),
    ...props.more,
  });
}

const rowEl = (id: string) => dom.document.querySelector<HTMLElement>(`.pu-layerrow[role="treeitem"][data-id="${id}"]`);
const ids = () => Array.from(dom.document.querySelectorAll<HTMLElement>('.pu-layerrow[role="treeitem"]')).map((r) => r.dataset.id);
const click = (el: Element, more: { shiftKey?: boolean; metaKey?: boolean; altKey?: boolean } = {}) => fire(el, new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, ...more }));
const press = (el: Element, name: string, more: { shiftKey?: boolean; altKey?: boolean; metaKey?: boolean; repeat?: boolean } = {}, code?: string) =>
  act(() => {
    el.dispatchEvent(new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: name, ...(code ? { code } : {}), ...more }));
  });
const focusRow = (id: string) => act(() => rowEl(id)!.focus());
const active = () => (dom.document.activeElement as HTMLElement | null)?.dataset?.id ?? dom.document.activeElement?.className ?? null;

// ------------------------------------------------------------------------------------------------- the model

test('the model: rows of open groups with their level, size and place; a move refused into its own children', () => {
  const rows = flattenTree(TREE, (id) => id === 'G');
  assert.deepEqual(rows.map((r) => `${r.node.id}:${r.level}:${r.posInSet}/${r.setSize}`), ['a:1:1/4', 'b:1:2/4', 'G:1:3/4', 'c:2:1/3', 'd:2:2/3', 'H:2:3/3', 'f:1:4/4']);
  assert.equal(moveLayers(TREE, ['G'], { target: 'e', where: 'before' }), null, 'a group into its own child');
  assert.equal(moveLayers(TREE, ['G'], { target: 'H', where: 'into' }), null);
  const moved = moveLayers(TREE, ['a'], { target: 'H', where: 'into' })!;
  assert.deepEqual(placesOf(indexTree(moved), ['a']), [{ id: 'a', parent: 'H', index: 0 }]);
  const out = moveLayers(TREE, ['e'], { target: 'f', where: 'after' })!;
  assert.deepEqual(placesOf(indexTree(out), ['e']), [{ id: 'e', parent: null, index: 4 }]);
});

/** A tree as text: "a b G(c d)". */
const drawn = (nodes: readonly LayerNode[]): string => nodes.map((n) => (n.children ? `${n.id}(${drawn(n.children)})` : n.id)).join(' ');

test('the model: ⌥ ↓ walks a layer through the open groups to the foot, ⌥ ↑ back up the same way, one place a press', () => {
  const walk = (start: readonly LayerNode[], by: -1 | 1): string[] => {
    const seen = [drawn(start)];
    for (let now: readonly LayerNode[] | null = start; (now = stepLayers(now, ['a'], by, () => true)); ) seen.push(drawn(now));
    return seen;
  };
  const down = walk(TREE, 1);
  assert.deepEqual(down, [
    'a b G(c d H(e)) f',
    'b a G(c d H(e)) f',
    'b G(a c d H(e)) f',
    'b G(c a d H(e)) f',
    'b G(c d a H(e)) f',
    'b G(c d H(a e)) f',
    'b G(c d H(e a)) f',
    'b G(c d H(e) a) f',
    'b G(c d H(e)) a f',
    'b G(c d H(e)) f a',
  ]);
  const foot = moveLayers(TREE, ['a'], { target: 'f', where: 'after' })!;
  assert.deepEqual(walk(foot, -1), [...down].reverse());
});

test('the model: a folded group is stepped over whole; each run moves as a block in its own group; a group never enters itself; the ends hold', () => {
  const step = (ids: string[], by: -1 | 1, open: string[] = []) => {
    const next = stepLayers(TREE, ids, by, (id) => open.includes(id));
    return next && drawn(next);
  };
  assert.equal(step(['b'], 1), 'a G(c d H(e)) b f', 'over a folded group');
  assert.equal(step(['f'], -1), 'a b f G(c d H(e))');
  assert.equal(step(['b', 'G'], -1, ['G', 'H']), 'b G(c d H(e)) a f', 'a run with an open group in it');
  assert.equal(step(['a', 'b'], 1, ['G', 'H']), 'G(a b c d H(e)) f', 'a run enters in its order');
  assert.equal(step(['f'], -1, ['G']), 'a b G(c d H(e) f)', 'up into its last place, not into the folded group there');
  assert.equal(step(['d', 'H'], 1, ['G', 'H']), 'a b G(c) d H(e) f', 'a run leaves in its order');
  assert.equal(step(['c'], -1, ['G', 'H']), 'a b c G(d H(e)) f');
  assert.equal(step(['a', 'c', 'f'], 1, ['G', 'H']), 'b a G(d c H(e)) f', 'runs of different groups, each its own; the last stays');
  assert.equal(step(['e'], 1, ['G', 'H']), 'a b G(c d H() e) f', 'the last of a group leaves it empty');
  assert.equal(step(['G', 'c', 'H'], 1, ['G', 'H']), 'a b f G(c d H(e))', 'what a chosen group holds moves with it');
  // Each run meets the tree as it was drawn: an open group whose one layer leaves it by the same press is still entered.
  const small: LayerNode[] = [leaf('a'), { id: 'G', kind: 'group', name: 'Group', children: [leaf('c')] }, leaf('f')];
  assert.equal(drawn(stepLayers(small, ['a', 'c'], 1, () => true)!), 'G(a) c f');
  assert.equal(drawn(stepLayers(small, ['c', 'f'], -1, () => true)!), 'a c G(f)');
  assert.equal(step(['a'], -1), null);
  assert.equal(step(['a', 'b'], -1), null);
  assert.equal(step(['f'], 1), null);
  assert.equal(step(['gone'], 1), null);
});

test('the model: a group of one is left and entered again by the keys, from both sides; emptied and folded, or never open, it is stepped over', () => {
  const one: LayerNode[] = [leaf('a'), { id: 'G', kind: 'group', name: 'Group', children: [leaf('c')] }, leaf('f')];
  const walk = (start: readonly LayerNode[], steps: (-1 | 1)[], open = true): string[] => {
    const seen: string[] = [];
    let now = start;
    for (const by of steps) seen.push(drawn((now = stepLayers(now, ['c'], by, () => open) ?? now)));
    return seen;
  };
  assert.deepEqual(walk(one, [1, -1, -1, 1]), ['a G() c f', 'a G(c) f', 'a c G() f', 'a G(c) f']);
  assert.deepEqual(walk(one, [1, 1, 1, -1, -1, -1, -1, -1]), ['a G() c f', 'a G() f c', 'a G() f c', 'a G() c f', 'a G(c) f', 'a c G() f', 'c a G() f', 'c a G() f']);
  const emptied = [leaf('a'), { id: 'G', kind: 'group', name: 'Group', children: [] }, leaf('c')];
  assert.deepEqual(walk(emptied, [-1, 1], false), ['a c G()', 'a G() c']);
});

test('the model: a long name cut in the middle keeps its last 11 letters, or from a word near there; 16 letters stand whole', () => {
  assert.equal(middleCut('Sixteen letters!'), null);
  const cut = middleCut('A very long layer name, thirty')!;
  assert.equal(cut.head + cut.tail, 'A very long layer name, thirty');
  assert.ok(cut.tail.length >= 8 && cut.tail.length <= 14, cut.tail);
  assert.equal(middleCut('Price line of the year 2024')!.tail.endsWith('2024'), true);
  assert.equal(middleCut('abcdefghijklmnopqrstuvwxyz')!.tail, 'pqrstuvwxyz', 'no space: the last 11');
});

// --------------------------------------------------------------------------------------------- the pattern

test('a tree of treeitems, each with its level, its group’s size, its place and its kind in its name; one tab stop', () => {
  layout();
  const got = heard();
  const m = mount(h(Host, { got }));
  const tree = m.find('[role="tree"]')!;
  assert.equal(tree.getAttribute('aria-label'), 'Layers');
  assert.equal(tree.getAttribute('aria-multiselectable'), 'true');
  const c = rowEl('c')!;
  assert.equal(c.getAttribute('aria-label'), 'Charlie, text layer');
  assert.equal(c.getAttribute('aria-level'), '2');
  assert.equal(c.getAttribute('aria-setsize'), '3');
  assert.equal(c.getAttribute('aria-posinset'), '1');
  assert.equal(c.getAttribute('aria-selected'), 'false');
  assert.equal(rowEl('G')!.getAttribute('aria-expanded'), 'true');
  assert.ok(rowEl('a')!.getAttribute('aria-expanded') === null);
  assert.equal(m.all('.pu-layers [tabindex="0"]').length, 1, 'one tab stop');
  assert.equal(m.all('.pu-layerrow__act[tabindex], .pu-layerrow button').length, 0, 'the actions are not tab stops');
  assert.ok(m.all('.pu-layerrow__act').every((a) => a.getAttribute('aria-hidden') === 'true'), 'hidden from readers');
});

test('a row’s description says its marks in their order: keyed, moves, loading, failed with its reason, hidden, locked, its tags', () => {
  layout();
  const node = leaf('x', 'Title', 'text', { hidden: true, locked: true, marks: { tags: [{ label: 'effects', count: 2 }], failed: 'gone', loading: 0.5, moves: true, keyed: true } });
  const m = mount(h(LayerRow, { node, kind: KINDS.text, depth: 0, level: 1, setSize: 9, posInSet: 2 }));
  const row = m.find('.pu-layerrow')!;
  const said = dom.document.getElementById(row.getAttribute('aria-describedby')!)!.textContent;
  assert.equal(said, 'keyed, moves, loading, 50%, could not be drawn: gone, hidden, locked, effects 2');
  assert.equal(row.getAttribute('aria-label'), 'Title, text layer');
});

test('what only tells gives way to the lock and the eye as they show; not where one of them is on, nor what is waited for or went wrong', () => {
  layout();
  const tags = [{ label: 'effects', count: 2 }];
  const yields = (more: Partial<LayerNode> = {}, row: Partial<Parameters<typeof LayerRow>[0]> = {}): boolean => {
    const m = mount(h(LayerRow, { node: leaf('x', 'Title', 'text', { marks: { tags }, ...more }), kind: KINDS.text, depth: 0, level: 1, setSize: 1, posInSet: 1, ...row }));
    const is = m.find('.pu-layerrow__marks')!.hasAttribute('data-yields');
    m.unmount();
    return is;
  };
  assert.deepEqual([yields(), yields({ marks: { tags, keyed: true, moves: true } }), yields({}, { ordinal: 2 })], [true, true, true]);
  for (const more of [{ hidden: true }, { locked: true }, { marks: { tags, failed: 'gone' } }, { marks: { tags, loading: 0.2 } }] as Partial<LayerNode>[]) assert.equal(yields(more), false, JSON.stringify(more));
  for (const row of [{ hiddenByGroup: true }, { lockedByGroup: true }, { solo: true }, { choosing: true }]) assert.equal(yields({}, row), false, JSON.stringify(row));
});

test('what a layer loads: a spinner while nobody knows how much has come, and the ring of its share in the same place once it is known', () => {
  layout();
  const node = (loading?: number | 'waiting'): LayerNode => leaf('x', 'Title', 'text', loading === undefined ? {} : { marks: { loading } });
  const row = (loading?: number | 'waiting') => h(LayerRow, { node: node(loading), kind: KINDS.text, depth: 0, level: 1, setSize: 1, posInSet: 1 });
  const m = mount(row('waiting'));
  const place = m.find('.pu-layerrow__waiting')!;
  assert.deepEqual([place.children.length, place.querySelector<HTMLElement>('.pu-spinner')?.dataset.size], [1, 'sm']);
  m.render(row(0.25));
  const ring = place.querySelector<HTMLElement>('.pu-ring')!;
  assert.deepEqual([place.children.length, ring.dataset.size, ring.style.getPropertyValue('--pu-ready-share'), ring.getAttribute('aria-hidden')], [1, 'sm', '0.25', 'true']);
  m.render(row());
  assert.ok(m.find('.pu-layerrow__waiting') === null);
});

// ------------------------------------------------------------------------------------------------- choosing

test('a press chooses one; ⇧ a range from the anchor; the command key toggles one', () => {
  layout();
  const got = heard();
  mount(h(Host, { got }));
  click(rowEl('b')!);
  click(rowEl('d')!, { shiftKey: true });
  click(rowEl('f')!, { metaKey: true });
  click(rowEl('c')!, { metaKey: true });
  assert.deepEqual(got.select, [
    [['b'], 'replace'],
    [['b', 'G', 'c', 'd'], 'range'],
    [['b', 'G', 'c', 'd', 'f'], 'toggle'],
    [['b', 'G', 'd', 'f'], 'toggle'],
  ]);
});

test('⇧ ↓ three times from the anchor chooses four rows; ⇧ ↑ shrinks them one at a time; focus follows', () => {
  layout();
  const got = heard();
  mount(h(Host, { got }));
  click(rowEl('a')!);
  focusRow('a');
  for (let i = 0; i < 3; i += 1) press(dom.document.activeElement!, 'ArrowDown', { shiftKey: true });
  assert.deepEqual(got.select.at(-1), [['a', 'b', 'G', 'c'], 'range']);
  assert.equal(active(), 'c');
  press(dom.document.activeElement!, 'ArrowUp', { shiftKey: true });
  assert.deepEqual(got.select.at(-1), [['a', 'b', 'G'], 'range']);
  press(dom.document.activeElement!, 'ArrowDown');
  assert.deepEqual(got.select.at(-1), [['c'], 'replace'], 'a plain arrow chooses one');
});

test('the arrows across a fold: ← folds an open group, ↓ passes over what it holds, → opens it, → again its first row, ← its group', () => {
  layout();
  const got = heard();
  mount(h(Host, { got }));
  click(rowEl('G')!);
  focusRow('G');
  press(rowEl('G')!, 'ArrowLeft');
  assert.equal(rowEl('G')!.getAttribute('aria-expanded'), 'false');
  assert.deepEqual(ids(), ['a', 'b', 'G', 'f']);
  press(rowEl('G')!, 'ArrowDown');
  assert.deepEqual(got.select.at(-1), [['f'], 'replace']);
  press(rowEl('f')!, 'ArrowUp');
  press(rowEl('G')!, 'ArrowRight');
  assert.equal(rowEl('G')!.getAttribute('aria-expanded'), 'true');
  press(rowEl('G')!, 'ArrowRight');
  assert.deepEqual(got.select.at(-1), [['c'], 'replace']);
  assert.equal(active(), 'c');
  press(rowEl('c')!, 'ArrowLeft');
  assert.deepEqual(got.select.at(-1), [['G'], 'replace']);
  // ⌥ → opens every group inside.
  press(rowEl('G')!, 'ArrowLeft');
  act(() => rowEl('G')!.focus());
  press(rowEl('G')!, 'ArrowRight', { altKey: true });
  assert.ok(rowEl('e'), 'the inner group opened too');
});

test('Home, End and typing a name move the choice; ⌘ A chooses every row in view; Esc goes up a group, then to nothing', () => {
  layout();
  const got = heard();
  mount(h(Host, { got }));
  click(rowEl('c')!);
  focusRow('c');
  press(rowEl('c')!, 'End');
  assert.deepEqual(got.select.at(-1), [['f'], 'replace']);
  press(rowEl('f')!, 'Home');
  assert.deepEqual(got.select.at(-1), [['a'], 'replace']);
  press(rowEl('a')!, 'd');
  assert.deepEqual(got.select.at(-1), [['d'], 'replace'], 'typed “d”: Delta');
  press(rowEl('d')!, 'Escape');
  assert.deepEqual(got.select.at(-1), [['G'], 'replace'], 'up one group');
  press(rowEl('G')!, 'Escape');
  assert.deepEqual(got.select.at(-1), [[], 'replace'], 'then nothing');
  press(rowEl('G')!, 'a', { metaKey: true }, 'KeyA');
  assert.deepEqual(got.select.at(-1), [['a', 'b', 'G', 'c', 'd', 'H', 'e', 'f'], 'replace']);
});

test('controlled: a host that ignores a move keeps the rows where they were; the tree keeps no copy', async () => {
  layout();
  const got = heard();
  mount(h(Host, { got }));
  click(rowEl('a')!);
  focusRow('a');
  press(rowEl('a')!, 'ArrowDown', { altKey: true });
  assert.equal(got.move.length, 1);
  assert.deepEqual(ids(), ['a', 'b', 'G', 'c', 'd', 'H', 'e', 'f'], 'not moved: the host did not apply it');
});

// --------------------------------------------------------------------------------------------------- rename

test('rename: F2, ↵ and a double-click open the field on the name; ↵ keeps it trimmed, one commit; focus back on the row', () => {
  layout();
  const got = heard();
  mount(h(Host, { got }));
  click(rowEl('b')!);
  focusRow('b');
  for (const how of ['F2', 'Enter', 'double']) {
    if (how === 'double') fire(rowEl('b')!.querySelector('.pu-layerrow__name')!, new dom.MouseEvent('dblclick', { bubbles: true }));
    else press(rowEl('b')!, how);
    const field = dom.document.querySelector<HTMLInputElement>('.pu-layerrow__field')!;
    assert.ok(field, how);
    same(dom.document.activeElement, field, `${how}: the field has the keyboard`);
    act(() => {
      field.value = `  New ${how}  `;
    });
    press(field, 'Enter');
    assert.ok(dom.document.querySelector('.pu-layerrow__field') === null);
    same(dom.document.activeElement, rowEl('b'), `${how}: focus back on the row`);
  }
  assert.deepEqual(got.rename.map(([id, c]) => [id, c.value, c.from, c.label, c.gesture.split(':')[0]]), [
    ['b', 'New F2', 'Bravo', 'Rename', 'type'],
    ['b', 'New Enter', 'Bravo', 'Rename', 'type'],
    ['b', 'New double', 'Bravo', 'Rename', 'type'],
  ]);
});

test('rename: Esc, an empty name and the same name put it back with no commit; leaving the field keeps it', () => {
  layout();
  const got = heard();
  mount(h(Host, { got }));
  click(rowEl('b')!);
  focusRow('b');
  const open = () => {
    press(rowEl('b')!, 'F2');
    return dom.document.querySelector<HTMLInputElement>('.pu-layerrow__field')!;
  };
  let field = open();
  act(() => void (field.value = 'Gone'));
  press(field, 'Escape');
  field = open();
  act(() => void (field.value = '   '));
  press(field, 'Enter');
  field = open();
  press(field, 'Enter');
  assert.equal(got.rename.length, 0);
  same(dom.document.activeElement, rowEl('b'));
  field = open();
  act(() => void (field.value = 'Kept'));
  act(() => field.blur());
  assert.deepEqual(got.rename.map(([, c]) => c.value), ['Kept']);
});

test('a name’s field left as it was opened writes nothing, whatever the name has become meanwhile: an undo is not written back', () => {
  layout();
  const got = heard();
  const named = (name: string) => TREE.map((n) => (n.id === 'b' ? { ...n, name } : n));
  const m = mount(h(Host, { got, nodes: named(' Bravo  2') }));
  focusRow('b');
  for (const how of ['Enter', 'left', 'gone'] as const) {
    m.render(h(Host, { got, nodes: named(' Bravo  2') }));
    press(rowEl('b')!, 'F2');
    const field = dom.document.querySelector<HTMLInputElement>('.pu-layerrow__field')!;
    // Undone meanwhile, by a button that takes no keyboard.
    m.render(h(Host, { got, nodes: named('Bravo') }));
    if (how === 'Enter') press(field, 'Enter');
    else if (how === 'left') act(() => field.blur());
    else m.render(h(Host, { got, nodes: named('Bravo'), more: { renaming: null } }));
    assert.deepEqual(got.rename, [], how);
    assert.equal(rowEl('b')!.querySelector('.pu-layerrow__name')?.textContent, 'Bravo', how);
    m.render(h(Host, { got, nodes: named('Bravo') }));
  }
});

test('emptyName="commit": an emptied name is one commit of "", by ↵ and by leaving; the row shows what it is given next; Esc still puts it back', () => {
  layout();
  const got = heard();
  const more = { emptyName: 'commit' as const };
  const m = mount(h(Host, { got, more }));
  focusRow('b');
  const empty = (): HTMLInputElement => {
    press(rowEl('b')!, 'F2');
    const field = dom.document.querySelector<HTMLInputElement>('.pu-layerrow__field')!;
    act(() => void (field.value = '  '));
    return field;
  };
  press(empty(), 'Escape');
  assert.equal(got.rename.length, 0, 'Esc: put back');
  press(empty(), 'Enter');
  const field = empty();
  act(() => field.blur());
  assert.deepEqual(got.rename.map(([id, c]) => [id, c.value, c.from]), [['b', '', 'Bravo'], ['b', '', 'Bravo']]);
  // Named by itself again: the consumer gives the automatic name, and a name already empty is no change.
  const named = (name: string) => TREE.map((n) => (n.id === 'b' ? { ...n, name } : n));
  m.render(h(Host, { got, more, nodes: named('Picture 2') }));
  assert.equal(rowEl('b')!.querySelector('.pu-layerrow__name')!.textContent, 'Picture 2');
  m.render(h(Host, { got, more, nodes: named('') }));
  press(empty(), 'Enter');
  assert.equal(got.rename.length, 2);
});

test('LayerRow alone: an emptied name ends as put back (null), and as "" only when an empty name is one', () => {
  for (const emptyName of [undefined, 'cancel', 'commit'] as const) {
    const ends: (string | null)[] = [];
    const m = mount(h(LayerRow, { node: leaf('x', 'Title'), kind: KINDS.text, depth: 0, level: 1, setSize: 1, posInSet: 1, renaming: true, ...(emptyName ? { emptyName } : {}), onRenameEnd: (name) => void ends.push(name) }));
    const field = m.find<HTMLInputElement>('.pu-layerrow__field')!;
    act(() => void (field.value = ''));
    press(field, 'Enter');
    assert.deepEqual(ends, [emptyName === 'commit' ? '' : null]);
    m.unmount();
  }
});

const fieldNow = () => dom.document.querySelector<HTMLInputElement>('.pu-layerrow__field');
const renamedRow = () => fieldNow()?.closest<HTMLElement>('.pu-layerrow')?.dataset.id ?? null;
/** A consumer that keeps the row being renamed and asks for one with `ask`. */
let ask: (id: string | null) => void = () => undefined;
function Renames(props: { got: Heard; told: (string | null)[]; nodes?: LayerNode[]; deaf?: boolean; more?: Partial<LayersProps> }) {
  const [renaming, setRenaming] = useState<string | null>(null);
  ask = setRenaming;
  const more: Partial<LayersProps> = { renaming, onRenamingChange: (id) => { props.told.push(id); if (!props.deaf) setRenaming(id); }, ...props.more };
  return h(Host, { got: props.got, more, ...(props.nodes ? { nodes: props.nodes } : {}) });
}
const names = (got: Heard) => got.rename.map(([id, c]) => `${id}: ${c.from} → ${c.value}`);

test('a rename asked from outside: the field on that row with its name chosen; ↵ commits, tells null, and the keyboard is on the row', async () => {
  layout();
  const got = heard();
  const told: (string | null)[] = [];
  mount(h(Renames, { got, told }));
  await act(async () => ask('d'));
  assert.equal(renamedRow(), 'd');
  same(dom.document.activeElement, fieldNow());
  assert.deepEqual([fieldNow()!.selectionStart, fieldNow()!.selectionEnd], [0, 5], 'the name chosen');
  assert.deepEqual(told, [], 'the consumer’s own asking is not told to it');
  act(() => void (fieldNow()!.value = 'Dune'));
  press(fieldNow()!, 'Enter');
  assert.deepEqual(names(got), ['d: Delta → Dune']);
  assert.deepEqual(told, [null]);
  assert.equal(active(), 'd');
  // The tree's own ways are told too, and a row the tree is not given is not renamed until it is there.
  press(rowEl('d')!, 'F2');
  press(fieldNow()!, 'Escape');
  assert.deepEqual(told, [null, 'd', null]);
  await act(async () => ask('gone'));
  assert.ok(fieldNow() === null);
});

/** A key pressed in a field while an input method's composition is open: by its own flag, or by the old key code. */
const composing = (field: HTMLElement, name: string, by: 'flag' | '229') => {
  const event = new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: name, isComposing: by === 'flag' });
  if (by === '229') Object.defineProperty(event, 'keyCode', { value: 229 });
  fire(field, event);
  return event;
};

test('↵ while a composition is open is the input method’s: the rename goes on, and the ↵ after it commits', () => {
  layout();
  const got = heard();
  mount(h(Host, { got }));
  focusRow('b');
  press(rowEl('b')!, 'F2');
  act(() => void (fieldNow()!.value = 'にほん'));
  for (const by of ['flag', '229'] as const) {
    const event = composing(fieldNow()!, 'Enter', by);
    assert.ok(fieldNow(), `${by}: still open`);
    assert.equal(event.defaultPrevented, false, `${by}: left to it`);
  }
  assert.equal(got.rename.length, 0);
  press(fieldNow()!, 'Enter');
  assert.deepEqual(names(got), ['b: Bravo → にほん']);
});

test('Esc while a composition is open is the input method’s: the name typed stays, in a rename and in the find', () => {
  layout();
  const got = heard();
  const m = mount(h(Host, { got }));
  focusRow('b');
  press(rowEl('b')!, 'F2');
  act(() => void (fieldNow()!.value = 'にほん'));
  for (const by of ['flag', '229'] as const) composing(fieldNow()!, 'Escape', by);
  assert.equal(fieldNow()?.value, 'にほん');
  press(fieldNow()!, 'Escape');
  assert.ok(fieldNow() === null);
  press(rowEl('b')!, 'f', { metaKey: true }, 'KeyF');
  typeFind('ec');
  for (const by of ['flag', '229'] as const) assert.ok(composing(m.find('.pu-layers__input')!, 'Escape', by).defaultPrevented, 'a search field empties itself at Esc');
  assert.equal(m.find<HTMLInputElement>('.pu-layers__input')?.value, 'ec', 'the find is open, with its words');
  press(m.find('.pu-layers__input')!, 'Escape');
  assert.ok(m.find('.pu-layers__find') === null);
});

test('LayerRow alone: its field taken away while a name is typed tells the name, once; Esc before it, none', async () => {
  const ends: (string | null)[] = [];
  const row = (renaming: boolean) => h(LayerRow, { node: leaf('x', 'Title'), kind: KINDS.text, depth: 0, level: 1, setSize: 1, posInSet: 1, renaming, onRenameEnd: (name) => void ends.push(name) });
  const m = mount(row(true));
  act(() => void (fieldNow()!.value = 'Typed'));
  await act(async () => m.render(row(false)));
  assert.deepEqual(ends, ['Typed'], 'renaming set to false');
  await act(async () => m.render(row(true)));
  act(() => void (fieldNow()!.value = 'Again'));
  await act(async () => m.unmount());
  assert.deepEqual(ends, ['Typed', 'Again'], 'the row unmounted');
  const n = mount(row(true));
  act(() => void (fieldNow()!.value = 'Not this'));
  press(fieldNow()!, 'Escape');
  await act(async () => n.render(row(false)));
  assert.deepEqual(ends, ['Typed', 'Again', null]);
});

test('one rename at a time: another one asked for keeps the name typed in the first, and so does null', async () => {
  layout();
  const got = heard();
  const told: (string | null)[] = [];
  mount(h(Renames, { got, told }));
  await act(async () => ask('a'));
  act(() => void (fieldNow()!.value = 'Apple'));
  await act(async () => ask('f'));
  assert.deepEqual(names(got), ['a: Alpha → Apple']);
  assert.equal(renamedRow(), 'f');
  same(dom.document.activeElement, fieldNow());
  assert.deepEqual(told, [], 'the second goes on');
  act(() => void (fieldNow()!.value = 'Fig'));
  await act(async () => ask(null));
  assert.deepEqual(names(got), ['a: Alpha → Apple', 'f: Foxtrot → Fig']);
  assert.ok(fieldNow() === null);
  assert.equal(active(), 'f', 'the keyboard back on its row');
  assert.deepEqual(told, []);
});

test('a rename asked for a row in a folded group opens the groups round it; one far down a long list is scrolled to; one a find leaves out closes the find', async () => {
  layout();
  const got = heard();
  const told: (string | null)[] = [];
  const m = mount(h(Renames, { got, told, more: { defaultOpen: [] } }));
  await act(async () => ask('e'));
  assert.deepEqual(got.open.map((open) => [...open].sort()), [['G', 'H']], 'its groups, told once');
  assert.equal(renamedRow(), 'e');
  same(dom.document.activeElement, fieldNow());
  await act(async () => ask(null));
  press(rowEl('e')!, 'f', { metaKey: true }, 'KeyF');
  typeFind('alph');
  assert.deepEqual(ids(), ['a']);
  await act(async () => ask('d'));
  assert.ok(m.find('.pu-layers__find') === null, 'the find that left it out is closed');
  assert.equal(renamedRow(), 'd');
  same(dom.document.activeElement, fieldNow(), 'the keyboard in the name');
  m.unmount();
  undoLayout?.();

  layout(28, 280);
  const nodes = Array.from({ length: 200 }, (_, i) => leaf(`n${i}`, `Layer ${i}`));
  const n = mount(h(Renames, { got, told, nodes }));
  await frame();
  await act(async () => ask('n150'));
  await frame();
  same(dom.document.activeElement, fieldNow());
  assert.equal(renamedRow(), 'n150');
  const sc = n.find('.pu-layers__scroller')!;
  const y = 150 * 28 - sc.scrollTop;
  assert.ok(y >= 0 && y + 28 <= 280, `in view: ${y}`);
  // A row in view is renamed where it stands: nothing scrolls under the pointer.
  const was = sc.scrollTop;
  const last = Math.floor((was + 280) / 28) - 1;
  await act(async () => ask(`n${last}`));
  assert.equal(renamedRow(), `n${last}`);
  assert.equal(sc.scrollTop, was);
});

test('a rename whose row goes, or whose tree goes, keeps nothing of a layer that is gone and what was typed of one that is not', async () => {
  layout();
  const got = heard();
  const told: (string | null)[] = [];
  const m = mount(h(Renames, { got, told }));
  await act(async () => ask('f'));
  act(() => void (fieldNow()!.value = 'Fig'));
  await act(async () => m.render(h(Renames, { got, told, nodes: TREE.slice(0, 3) })));
  assert.deepEqual(got.rename, []);
  assert.deepEqual(told, [null]);
  await act(async () => ask('b'));
  act(() => void (fieldNow()!.value = 'Berry'));
  await act(async () => m.unmount());
  assert.deepEqual(names(got), ['b: Bravo → Berry']);
});

test('in React’s strict mode a rename asked from outside stays open, and ends once', async () => {
  layout();
  const got = heard();
  const told: (string | null)[] = [];
  mount(h(StrictMode, null, h(Renames, { got, told })));
  await act(async () => ask('b'));
  assert.equal(renamedRow(), 'b');
  assert.deepEqual(told, []);
  act(() => void (fieldNow()!.value = 'Berry'));
  await act(async () => press(fieldNow()!, 'Enter'));
  assert.deepEqual(names(got), ['b: Bravo → Berry']);
  assert.deepEqual(told, [null]);
});

test('a consumer that keeps the rename open after its end: the field can be typed in and ended again', async () => {
  layout();
  const got = heard();
  const told: (string | null)[] = [];
  mount(h(Renames, { got, told, deaf: true }));
  await act(async () => ask('b'));
  act(() => void (fieldNow()!.value = 'One'));
  press(fieldNow()!, 'Enter');
  assert.equal(renamedRow(), 'b', 'it is the consumer’s to close');
  act(() => {
    fieldNow()!.value = 'Two';
    fieldNow()!.dispatchEvent(new dom.Event('input', { bubbles: true }));
  });
  press(fieldNow()!, 'Enter');
  assert.deepEqual(names(got), ['b: Bravo → One', 'b: Bravo → Two']);
});

test('a rename left for another control keeps the name and leaves the keyboard there: a field elsewhere, the find opened from outside; left for nothing, the row has it', async () => {
  layout();
  const got = heard();
  function Page() {
    const [finding, setFinding] = useState(false);
    return h('div', null, h('input', { id: 'elsewhere' }), h('button', { id: 'open', onClick: () => setFinding(true) }), h(Renames, { got, told: [], more: { finding, onFindingChange: setFinding } }));
  }
  const m = mount(h(Page));
  const rename = async (id: string, name: string) => {
    await act(async () => ask(id));
    act(() => void (fieldNow()!.value = name));
  };
  await rename('a', 'Apple');
  act(() => byId('elsewhere').focus());
  same(dom.document.activeElement, byId('elsewhere'));
  // As a browser does it: while the field is being left nothing has the keyboard yet, and a row that took it then would
  // keep it from what was pressed.
  await rename('a', 'Apricot');
  let taken = 0;
  rowEl('a')!.focus = () => void (taken += 1);
  Object.defineProperty(dom.document, 'activeElement', { configurable: true, get: () => dom.document.body });
  try {
    fire(fieldNow()!, new dom.FocusEvent('focusout', { bubbles: true, relatedTarget: byId('elsewhere') }));
  } finally {
    delete (dom.document as { activeElement?: unknown }).activeElement;
  }
  assert.ok(fieldNow() === null, 'ended');
  assert.equal(taken, 0);
  await rename('b', 'Berry');
  click(byId('open'));
  same(dom.document.activeElement, m.find('.pu-layers__input'));
  await rename('f', 'Fig');
  act(() => fieldNow()!.blur());
  assert.equal(active(), 'f');
  await rename('d', 'Dune');
  press(fieldNow()!, 'Enter');
  assert.equal(active(), 'd');
  assert.deepEqual(names(got), ['a: Alpha → Apple', 'a: Alpha → Apricot', 'b: Bravo → Berry', 'f: Foxtrot → Fig', 'd: Delta → Dune']);
});

test('F2 and ↵ right after an application’s ⌘ D or ⌘ G name the one it has chosen, the copy or the group, and the keyboard goes to it', () => {
  layout();
  const renamed: string[] = [];
  const draw = (nodes: LayerNode[], selected: string[], more: Partial<LayersProps> = {}) => h(Layers, { nodes, kinds: KINDS, selected, defaultOpen: ['G', 'H', 'N'], onSelect: () => undefined, onRename: (id, c) => renamed.push(`${id}: ${c.value}`), ...more });
  const [a, b, G, f] = TREE as [LayerNode, LayerNode, LayerNode, LayerNode];
  const m = mount(draw(TREE, ['b']));
  const names = (key: string): string | undefined => {
    press(dom.document.activeElement!, key);
    const field = dom.document.querySelector<HTMLInputElement>('.pu-layerrow__field')!;
    same(dom.document.activeElement, field);
    const id = field.closest<HTMLElement>('[data-id]')!.dataset.id;
    act(() => void (field.value = 'New'));
    press(field, 'Enter');
    same(dom.document.activeElement, rowEl(id!), 'the keyboard stays on what was named');
    return id;
  };
  for (const key of ['F2', 'Enter']) {
    focusRow('b');
    m.render(draw([a, b, { ...b, id: 'b2' }, G, f], ['b2']));
    assert.equal(names(key), 'b2', 'the copy');
    m.render(draw(TREE, ['b']));
    focusRow('b');
    m.render(draw([a, { id: 'N', kind: 'group', name: 'New group', children: [b, f] }, G], ['N']));
    assert.equal(names(key), 'N', 'the group, not the layer in it');
    m.render(draw(TREE, ['b']));
  }
  assert.deepEqual(renamed.splice(0), ['b2: New', 'N: New', 'b2: New', 'N: New']);
  // The row with the keyboard, where it is chosen, where nothing is, and where more than one is.
  for (const selected of [['b', 'f'], [], ['a', 'f']]) {
    focusRow('b');
    m.render(draw(TREE, selected));
    assert.equal(names('F2'), 'b', selected.join() || 'none');
  }
  // And one that a find has kept, where what is chosen is not among what it found.
  m.render(draw(TREE, ['a'], { finding: true, find: 'brav' }));
  focusRow('b');
  assert.equal(names('F2'), 'b', 'what is chosen is not to be seen');
});

test('the registry’s own Rename line puts its row into renaming, and the menu closing does not end it', async () => {
  layout();
  const got = heard();
  const told: (string | null)[] = [];
  const registry = defineMenus({ commands: { rename: { label: 'Rename', keys: 'F2', run: (t) => ask((t.element as HTMLElement).dataset.id!) } }, menus: { layer: ['rename'] }, window: 'layer' });
  const m = mount(h(ContextMenuProvider, { registry, children: h(Renames, { got, told, more: { menu: false } }) }));
  rightClick(rowEl('c')!);
  await act(async () => click(m.find('[role="menu"] [role^="menuitem"]')!));
  await waitReal(5);
  assert.ok(m.find('[role="menu"]') === null);
  assert.equal(renamedRow(), 'c');
  same(dom.document.activeElement, fieldNow());
  assert.deepEqual(told, []);
});

// ------------------------------------------------------------------------------------------ hide, lock, solo

test('the eye and the lock: one commit each, a list of one; ⌥ on the eye is solo (no commit); a press on them chooses nothing', () => {
  layout();
  const got = heard();
  const m = mount(h(Host, { got, selected: ['a', 'b'] }));
  click(rowEl('c')!.querySelector('[data-act="eye"]')!);
  click(rowEl('c')!.querySelector('[data-act="lock"]')!);
  click(rowEl('c')!.querySelector('[data-act="eye"]')!, { altKey: true });
  assert.deepEqual(got.hide.map((c) => [c.value, c.from, c.label]), [[[{ id: 'c', on: true }], [{ id: 'c', on: false }], 'Hide']]);
  assert.deepEqual(got.lock.map((c) => [c.value, c.from, c.label]), [[[{ id: 'c', on: true }], [{ id: 'c', on: false }], 'Lock']]);
  assert.deepEqual(got.solo, ['c']);
  assert.deepEqual(got.select, [], 'a press on an action chooses nothing');
  m.render(h(Host, { got, more: { solo: 'c' } }));
  assert.equal(m.all('.pu-layerrow[data-dimmed]').length, 7, 'every other row dimmed');
});

test('a row in a hidden or a locked group says so, at any depth, and its own eye and lock still act on the row itself', () => {
  layout();
  const got = heard();
  const nodes: LayerNode[] = [
    leaf('a', 'Alpha'),
    { id: 'G', kind: 'group', name: 'Group', hidden: true, children: [leaf('c', 'Charlie', 'text', { hidden: true }), { id: 'H', kind: 'group', name: 'Inner', locked: true, children: [leaf('e', 'Echo', 'text', { marks: { keyed: true } }), leaf('x', 'Xray', 'text', { locked: true })] }] },
  ];
  const m = mount(h(Host, { got, nodes }));
  const about = (id: string) => {
    const row = rowEl(id)!;
    const said = row.getAttribute('aria-describedby');
    const on = ['eye', 'lock'].filter((w) => row.querySelector(`[data-act="${w}"]`)!.hasAttribute('data-on'));
    return [said ? dom.document.getElementById(said)!.textContent : '', ...['data-hidden', 'data-hidden-by-group', 'data-locked', 'data-locked-by-group'].filter((k) => row.hasAttribute(k)), ...on.map((w) => `${w} pressed`)];
  };
  assert.deepEqual(about('a'), ['']);
  assert.deepEqual(about('G'), ['hidden', 'data-hidden', 'eye pressed']);
  assert.deepEqual(about('c'), ['hidden', 'data-hidden', 'eye pressed'], 'hidden itself: its own state alone');
  assert.deepEqual(about('H'), ['hidden by its group, locked', 'data-hidden-by-group', 'data-locked', 'lock pressed']);
  assert.deepEqual(about('e'), ['keyed, hidden by its group, locked by its group', 'data-hidden-by-group', 'data-locked-by-group']);
  assert.deepEqual(about('x'), ['hidden by its group, locked', 'data-hidden-by-group', 'data-locked', 'lock pressed']);
  click(rowEl('e')!.querySelector('[data-act="eye"]')!);
  click(rowEl('e')!.querySelector('[data-act="lock"]')!);
  assert.deepEqual(got.hide[0]!.value, [{ id: 'e', on: true }]);
  assert.deepEqual(got.lock[0]!.value, [{ id: 'e', on: true }]);
  // Shown again, the group's rows are themselves again.
  m.render(h(Host, { got, nodes: [nodes[0]!, { ...nodes[1]!, hidden: false }] }));
  assert.deepEqual(about('e'), ['keyed, locked by its group', 'data-locked-by-group']);
});

test('⇧ ⌘ H and ⇧ ⌘ L on the chosen rows: ONE commit each, every row in it with its own state before; a mixed choice is hidden whole', () => {
  layout();
  const got = heard();
  const nodes = [leaf('a', 'Alpha'), leaf('b', 'Bravo', 'text', { hidden: true }), leaf('c', 'Charlie')];
  mount(h(Host, { got, nodes, selected: ['a', 'b', 'c'] }));
  focusRow('a');
  press(rowEl('a')!, 'h', { metaKey: true, shiftKey: true }, 'KeyH');
  press(rowEl('a')!, 'l', { metaKey: true, shiftKey: true }, 'KeyL');
  assert.equal(got.hide.length, 1, 'one commit for three rows');
  assert.deepEqual(got.hide[0]!.value, [{ id: 'a', on: true }, { id: 'b', on: true }, { id: 'c', on: true }], 'not all hidden: all hidden');
  assert.deepEqual(got.hide[0]!.from, [{ id: 'a', on: false }, { id: 'b', on: true }, { id: 'c', on: false }], 'each its own before');
  assert.equal(got.hide[0]!.label, 'Hide');
  assert.equal(got.lock.length, 1);
  assert.deepEqual(got.lock[0]!.value.map((f) => f.id), ['a', 'b', 'c']);
});

/** A host that applies every commit and records it with the library's own history. */
let hist: History | null = null;
let nodesNow: readonly LayerNode[] = [];
function Recorded(props: { start: LayerNode[]; selected: string[] }) {
  const [nodes, setNodes] = useState<readonly LayerNode[]>(props.start);
  const [solo, setSolo] = useState<string | null>(null);
  nodesNow = nodes;
  const history = useHistory();
  hist = history;
  const apply = (key: 'hidden' | 'locked') => (flags: readonly LayerFlag[]) =>
    setNodes((now) => now.map((n) => {
      const f = flags.find((x) => x.id === n.id);
      return f ? { ...n, [key]: f.on } : n;
    }));
  return h(Layers, {
    nodes,
    kinds: KINDS,
    selected: props.selected,
    onSelect: () => undefined,
    solo,
    onSolo: setSolo,
    onHide: (c) => {
      apply('hidden')(c.value);
      history.record(c, apply('hidden'));
    },
    onLock: (c) => {
      apply('locked')(c.value);
      history.record(c, apply('locked'));
    },
  });
}
const state = () => nodesNow.map((n) => `${n.id}:${n.hidden ? 'H' : '-'}${n.locked ? 'L' : '-'}`).join(' ');

test('with useHistory: hide many and lock many by the keys, a solo between; each undo puts every row back exactly, each redo forward', async () => {
  layout();
  const start = [leaf('a', 'Alpha'), leaf('b', 'Bravo', 'text', { hidden: true }), leaf('c', 'Charlie')];
  mount(h(Recorded, { start, selected: ['a', 'b', 'c'] }));
  focusRow('a');
  press(rowEl('a')!, 'h', { metaKey: true, shiftKey: true }, 'KeyH');
  assert.equal(state(), 'a:H- b:H- c:H-');
  click(rowEl('a')!.querySelector('[data-act="eye"]')!, { altKey: true });
  press(rowEl('a')!, 'l', { metaKey: true, shiftKey: true }, 'KeyL');
  assert.equal(state(), 'a:HL b:HL c:HL');
  assert.equal(hist!.steps.length, 2, 'two steps: the solo is a way of looking, not one');
  act(() => void hist!.undo());
  assert.equal(state(), 'a:H- b:H- c:H-');
  act(() => void hist!.undo());
  assert.equal(state(), 'a:-- b:H- c:--', 'b was hidden before: it stays hidden');
  act(() => void hist!.redo());
  assert.equal(state(), 'a:H- b:H- c:H-');
  act(() => void hist!.redo());
  assert.equal(state(), 'a:HL b:HL c:HL');
  // Again: every one is hidden now, so ⇧ ⌘ H shows every one; one undo hides them again.
  press(rowEl('a')!, 'h', { metaKey: true, shiftKey: true }, 'KeyH');
  assert.equal(state(), 'a:-L b:-L c:-L');
  act(() => void hist!.undo());
  assert.equal(state(), 'a:HL b:HL c:HL');
});

test('with useHistory: the menu’s Hide and Lock lines on the chosen rows are one step each, undone and redone exactly', async () => {
  layout();
  const start = [leaf('a', 'Alpha', 'text', { locked: true }), leaf('b', 'Bravo'), leaf('c', 'Charlie')];
  const m = mount(h(Recorded, { start, selected: ['a', 'b'] }));
  const line = (word: string) => m.all('[role="menu"] [role^="menuitem"]').find((l) => l.querySelector('.pu-menu__word')?.textContent === word)!;
  rightClick(rowEl('a')!);
  click(line('Hide'));
  await waitReal(5);
  rightClick(rowEl('b')!);
  click(line('Lock'));
  await waitReal(5);
  assert.equal(state(), 'a:HL b:HL c:--');
  assert.equal(hist!.steps.length, 2);
  act(() => void hist!.undo());
  assert.equal(state(), 'a:HL b:H- c:--', 'a was locked before: it stays locked');
  act(() => void hist!.undo());
  assert.equal(state(), 'a:-L b:-- c:--');
  act(() => void hist!.redo());
  act(() => void hist!.redo());
  assert.equal(state(), 'a:HL b:HL c:--');
});

test('⌥ ↑ moves the chosen rows one place, one commit with from; ⌫ is the consumer’s delete', () => {
  layout();
  const got = heard();
  mount(h(Host, { got, selected: ['d'] }));
  focusRow('d');
  press(rowEl('d')!, 'ArrowUp', { altKey: true });
  assert.equal(got.move.length, 1);
  assert.deepEqual(got.move[0]!.value, [{ id: 'd', parent: 'G', index: 0 }]);
  assert.deepEqual(got.move[0]!.from, [{ id: 'd', parent: 'G', index: 1 }]);
  assert.match(got.move[0]!.gesture, /^key:/);
  press(rowEl('d')!, 'Backspace');
  assert.deepEqual(got.remove, [['d']]);
});

/** The tree with layers put where a commit says they stand. */
function placed(nodes: readonly LayerNode[], places: readonly LayerPlace[]): LayerNode[] {
  const index = indexTree(nodes);
  const moving = new Set(places.map((p) => p.id));
  const build = (list: readonly LayerNode[], parent: string | null): LayerNode[] => {
    const out = list.filter((n) => !moving.has(n.id));
    for (const p of places.filter((x) => x.parent === parent).sort((x, y) => x.index - y.index)) out.splice(p.index, 0, index.get(p.id)!.node);
    return out.map((n) => (n.children ? { ...n, children: build(n.children, n.id) } : n));
  };
  return build(nodes, null);
}
let treeNow: readonly LayerNode[] = [];
let treeHistory: History | null = null;
/** A host that applies every move and keeps it in the library's own history. */
function Applied(props: { nodes?: LayerNode[]; selected: string[]; got: Heard; more?: Partial<LayersProps> }) {
  const [nodes, setNodes] = useState<LayerNode[]>(props.nodes ?? TREE);
  treeNow = nodes;
  const history = useHistory();
  treeHistory = history;
  const apply = (places: readonly LayerPlace[]) => setNodes((now) => placed(now, places));
  const onMove = (c: Commit<readonly LayerPlace[]>) => {
    props.got.move.push(c);
    apply(c.value);
    history.record(c, apply);
  };
  return h(Host, { nodes, selected: props.selected, got: props.got, more: { onMove, ...props.more } });
}
const spoken = () => dom.document.querySelector('[data-pop-ui-announcer]')?.textContent ?? '';

test('⌥ ↓ and ⌥ ↑ walk the chosen rows into an open group and out of it: one commit a press, undone exactly, said where they went', () => {
  layout();
  const got = heard();
  mount(h(Applied, { got, selected: ['a', 'b'] }));
  focusRow('a');
  const steps: string[] = [];
  const said: string[] = [];
  for (const name of ['ArrowDown', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown']) {
    press(rowEl('a')!, name, { altKey: true });
    steps.push(drawn(treeNow));
    said.push(spoken());
    same(dom.document.activeElement, rowEl('a'), 'the keyboard stays on the row');
  }
  assert.deepEqual(steps, [
    'G(a b c d H(e)) f',
    'a b G(c d H(e)) f',
    'G(a b c d H(e)) f',
    'G(c a b d H(e)) f',
    'G(c d a b H(e)) f',
    'G(c d H(a b e)) f',
    'G(c d H(e a b)) f',
    'G(c d H(e) a b) f',
  ]);
  assert.equal(got.move.length, 8, 'one commit a press');
  assert.equal(new Set(got.move.map((c) => c.gesture)).size, 8);
  assert.deepEqual([said[0], said[1], said[3], said[5], said[7]], [
    'Alpha moved into Group, 1 of 5',
    'Alpha moved out of Group, 1 of 4',
    'Alpha moved to Group, 2 of 5',
    'Alpha moved into Inner, 1 of 3',
    'Alpha moved out of Inner, 4 of 5',
  ]);
  for (let i = steps.length - 2; i >= 0; i -= 1) {
    act(() => void treeHistory!.undo());
    assert.equal(drawn(treeNow), steps[i]);
  }
  act(() => void treeHistory!.undo());
  assert.equal(drawn(treeNow), drawn(TREE));
});

test('⌥ ↓ steps over a folded group whole, and at the foot of the list commits nothing and says nothing', () => {
  layout();
  const got = heard();
  mount(h(Applied, { got, selected: ['b'], more: { defaultOpen: [] } }));
  focusRow('b');
  for (let i = 0; i < 4; i += 1) press(rowEl('b')!, 'ArrowDown', { altKey: true });
  assert.equal(drawn(treeNow), 'a G(c d H(e)) f b');
  assert.equal(got.move.length, 2);
});

test('⌥ ↓ held moves one place: its repeats move nothing more; the arrows alone go on while they are held', () => {
  layout();
  const got = heard();
  mount(h(Applied, { got, selected: ['a'] }));
  focusRow('a');
  press(rowEl('a')!, 'ArrowDown', { altKey: true });
  for (let i = 0; i < 5; i += 1) press(rowEl('a')!, 'ArrowDown', { altKey: true, repeat: true });
  assert.equal(got.move.length, 1);
  press(rowEl('a')!, 'ArrowDown', { altKey: true });
  assert.equal(got.move.length, 2);
  const at = active();
  press(rowEl('a')!, 'ArrowDown', { repeat: true });
  assert.notEqual(active(), at, 'a held ↓ walks on');
});

test('a row the keys walk past the foot of a long list is followed by it', async () => {
  layout(28, 280);
  const got = heard();
  const nodes = Array.from({ length: 60 }, (_, i) => leaf(`n${i}`, `Layer ${i}`));
  const m = mount(h(Applied, { got, nodes, selected: ['n0'] }));
  await frame();
  focusRow('n0');
  const sc = m.find('.pu-layers__scroller')!;
  for (let i = 0; i < 20; i += 1) press(rowEl('n0')!, 'ArrowDown', { altKey: true });
  const y = Number(rowEl('n0')!.dataset.index) * 28 - sc.scrollTop;
  assert.equal(rowEl('n0')!.dataset.index, '20');
  assert.ok(y >= 0 && y + 28 <= 280, `in view: ${y}`);
});

const ONE: LayerNode[] = [leaf('a', 'Alpha'), { id: 'G', kind: 'group', name: 'Group', children: [leaf('c', 'Charlie')] }, leaf('f', 'Foxtrot')];

test('a group whose one layer leaves it by the keys is still open: the next press the other way puts it back, from either side', () => {
  layout();
  const got = heard();
  mount(h(Applied, { got, nodes: ONE, selected: ['c'] }));
  focusRow('c');
  const steps: string[] = [];
  for (const name of ['ArrowDown', 'ArrowUp', 'ArrowUp', 'ArrowDown']) {
    press(rowEl('c')!, name, { altKey: true });
    steps.push(drawn(treeNow));
  }
  assert.deepEqual(steps, ['a G() c f', 'a G(c) f', 'a c G() f', 'a G(c) f']);
  assert.equal(spoken(), 'Charlie moved into Group, 1 of 1');
});

test('a group that was never open and holds nothing is stepped over by the keys', () => {
  layout();
  const got = heard();
  mount(h(Applied, { got, nodes: [leaf('a'), { id: 'G', kind: 'group', name: 'Group', children: [] }, leaf('f')], selected: ['a'] }));
  focusRow('a');
  press(rowEl('a')!, 'ArrowDown', { altKey: true });
  assert.equal(drawn(treeNow), 'G() a f');
});

test('a move the consumer refuses is not followed later: a layer added from outside does not make the list jump', async () => {
  for (const how of ['scrolled after the key', 'scrolled before the key']) {
    layout(28, 280);
    const got = heard();
    const nodes = Array.from({ length: 60 }, (_, i) => leaf(`n${i}`, `Layer ${i}`));
    const m = mount(h(Host, { got, nodes, selected: ['n5'] }));
    await frame();
    focusRow('n5');
    const sc = m.find('.pu-layers__scroller')!;
    const away = async () => {
      act(() => void (sc.scrollTop = 1000));
      await frame();
      await frame();
    };
    if (how === 'scrolled before the key') await away();
    press(rowEl('n5')!, 'ArrowDown', { altKey: true });
    if (how === 'scrolled after the key') await away();
    m.render(h(Host, { got, nodes: [leaf('new'), ...nodes], selected: ['n5'] }));
    await frame();
    assert.equal(sc.scrollTop, 1000, how);
    m.unmount();
    undoLayout?.();
    undoLayout = null;
  }
});

test('a move that lands late is followed, unless the person has scrolled the list since', async () => {
  for (const scrolled of [false, true]) {
    layout(28, 280);
    const got = heard();
    const nodes = Array.from({ length: 60 }, (_, i) => leaf(`n${i}`, `Layer ${i}`));
    const m = mount(h(Host, { got, nodes, selected: ['n9'] }));
    await frame();
    focusRow('n9');
    const sc = m.find('.pu-layers__scroller')!;
    act(() => void (sc.scrollTop = 0));
    await frame();
    press(rowEl('n9')!, 'ArrowDown', { altKey: true });
    assert.equal(sc.scrollTop, 0);
    if (scrolled) act(() => void (sc.scrollTop = 1000));
    await frame();
    // Drawn again by something else first: still to come.
    m.render(h(Host, { got, nodes, selected: ['n9'] }));
    m.render(h(Host, { got, nodes: placed(nodes, got.move[0]!.value), selected: ['n9'] }));
    if (scrolled) assert.equal(sc.scrollTop, 1000);
    else assert.ok(sc.scrollTop > 0, 'brought into view');
    m.unmount();
    undoLayout?.();
    undoLayout = null;
  }
});

// ---------------------------------------------------------------------------------------------------- drag

/** A mouse drag on the tree from row `from` to the point `y` (in the tree's pixels), a frame between moves. */
async function drag(from: string, ys: number[], end = true): Promise<void> {
  const tree = dom.document.querySelector('.pu-layers__tree')!;
  const row = rowEl(from)!;
  const y0 = Number(row.dataset.index) * 28 + 14;
  act(() => pointer(row, 'pointerdown', 20, { y: y0 }));
  for (const y of ys) {
    act(() => pointer(tree, 'pointermove', 20, { y }));
    await frame();
  }
  if (end) {
    act(() => pointer(tree, 'pointerup', 20, { y: ys[ys.length - 1]! }));
    await frame();
  }
}

test('a drag: before and after a row, into a group by its middle half; one commit with from, its gesture a drag', async () => {
  layout();
  const got = heard();
  mount(h(Host, { got }));
  // a (row 0) to the foot of f (row 7): after f.
  await drag('a', [20, 60, 7 * 28 + 24]);
  assert.equal(got.move.length, 1);
  assert.deepEqual(got.move[0]!.value, [{ id: 'a', parent: null, index: 3 }]);
  assert.deepEqual(got.move[0]!.from, [{ id: 'a', parent: null, index: 0 }]);
  assert.match(got.move[0]!.gesture, /^drag:/);
  // b into H (row 5): its middle.
  await drag('b', [60, 5 * 28 + 14]);
  assert.deepEqual(got.move[1]!.value, [{ id: 'b', parent: 'H', index: 0 }]);
  // f before c (row 3): the top quarter of c.
  await drag('f', [150, 3 * 28 + 3]);
  assert.deepEqual(got.move[2]!.value, [{ id: 'f', parent: 'G', index: 0 }]);
  assert.equal(got.select.length, 0, 'a drag chooses nothing');
});

test('a name typed, then another row dragged: the name is kept first, its field stays with the keyboard, and that row is carried; the one being renamed is not', async () => {
  layout();
  const got = heard();
  const order: string[] = [];
  mount(h(Host, { got, more: { onRename: (id, c) => void order.push(`${id} ${c.from} → ${c.value}`), onMove: (c) => void order.push(`${c.value[0]!.id} moved`) } }));
  focusRow('b');
  press(rowEl('b')!, 'F2');
  const field = dom.document.querySelector<HTMLInputElement>('.pu-layerrow__field')!;
  await typeInto(field, 'Bold');
  await drag('a', [20, 60, 7 * 28 + 24]);
  assert.deepEqual(order, ['b Bravo → Bold', 'a moved']);
  same(dom.document.activeElement, field);
  await drag('b', [60, 5 * 28 + 14]);
  assert.equal(order.length, 2);
});

test('a drag of a chosen row carries every chosen row; into its own child is refused (no line, no commit)', async () => {
  layout();
  const got = heard();
  mount(h(Host, { got, selected: ['a', 'f'] }));
  await drag('a', [20, 2 * 28 + 2], false);
  assert.equal(dom.document.querySelectorAll('.pu-layerrow[data-lifted]').length, 2, 'both chosen rows lifted');
  act(() => pointer(dom.document.querySelector('.pu-layers__tree')!, 'pointerup', 20, { y: 2 * 28 + 2 }));
  await frame();
  assert.deepEqual(got.move.at(-1)!.value, [{ id: 'a', parent: null, index: 1 }, { id: 'f', parent: null, index: 2 }]);
  // G into H, its own child.
  await drag('G', [100, 5 * 28 + 14], false);
  assert.equal(dom.document.querySelector<HTMLElement>('.pu-layers__drop')!.hidden, true, 'no line');
  assert.equal(rowEl('H')!.hasAttribute('data-into'), false, 'no ring');
  act(() => pointer(dom.document.querySelector('.pu-layers__tree')!, 'pointerup', 20, { y: 5 * 28 + 14 }));
  await frame();
  assert.equal(got.move.length, 1, 'nothing more committed');
});

test('a drag: Esc puts the rows back with no commit; React draws its start, a change of target and its end, never each move', async () => {
  layout();
  const got = heard();
  mount(h(Host, { got }));
  const before = got.renders;
  await drag('a', [10, 40, 41, 42, 43, 44, 45, 46, 47, 48], false);
  const during = got.renders - before;
  assert.ok(during <= 1, `the host drew ${during} times for ten moves`);
  act(() => {
    dom.dispatchEvent(new dom.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
  });
  await frame();
  assert.equal(dom.document.querySelectorAll('.pu-layerrow[data-lifted]').length, 0);
  assert.equal(dom.document.querySelector<HTMLElement>('.pu-layers__drop')!.hidden, true);
  act(() => pointer(dom.document.querySelector('.pu-layers__tree')!, 'pointerup', 20, { y: 48 }));
  await frame();
  assert.equal(got.move.length, 0);
});

test('let go, a row is seen on its way and those between close up, a group with all it holds; the next drag, a key and an undo find every row in its place', async () => {
  layout();
  const settled = watchSettling('.pu-layerrow[role="treeitem"]');
  let put: (nodes: LayerNode[]) => void = () => undefined;
  let next: LayerNode[] = [];
  function Kept() {
    const [nodes, setNodes] = useState(TREE);
    put = (to) => act(() => setNodes(to));
    return h(Host, { got: heard(), nodes, more: { onMove: () => setNodes(next) } });
  }
  try {
    mount(h(Kept));
    next = moveLayers(TREE, ['a'], { target: 'b', where: 'after' })!;
    await drag('a', [20, 1 * 28 + 20]);
    assert.deepEqual([ids().join(''), settled.going(), settled.held()], ['baGcdHef', { b: 28, a: -28 }, ['a']]);
    assert.equal(dom.document.querySelectorAll('[data-lifted]').length, 0, 'held no more');
    settled.finish();
    assert.deepEqual(settled.held(), []);
    next = moveLayers(next, ['G'], { target: 'b', where: 'before' })!;
    await drag('G', [60, 3]);
    assert.deepEqual(settled.going(), { G: 56, c: 56, d: 56, H: 56, e: 56, b: -140, a: -140 });
    assert.deepEqual(settled.held(), ['G', 'c', 'd', 'H', 'e']);
    // A second drag, begun before they are there.
    await drag('f', [180], false);
    assert.deepEqual([settled.going(), settled.held()], [{}, []]);
    assert.ok(rowEl('f')!.hasAttribute('data-lifted'));
    next = moveLayers(next, ['f'], { target: 'G', where: 'before' })!;
    act(() => pointer(dom.document.querySelector('.pu-layers__tree')!, 'pointermove', 20, { y: 3 }));
    await frame();
    act(() => pointer(dom.document.querySelector('.pu-layers__tree')!, 'pointerup', 20, { y: 3 }));
    assert.deepEqual([settled.going().f, settled.going().a, settled.held()], [196, -28, ['f']]);
    focusRow('f');
    press(rowEl('f')!, 'ArrowDown');
    assert.deepEqual([settled.going(), active()], [{}, 'G'], 'a key acts at once');
    next = moveLayers(next, ['f'], { target: 'a', where: 'after' })!;
    await drag('f', [20, 7 * 28 + 20]);
    assert.equal(settled.held().join(), 'f');
    put(TREE);
    assert.deepEqual([ids().join(''), settled.going()], ['abGcdHef', {}], 'an undo is there at once');
    // By the keys nothing is on its way at all.
    next = moveLayers(TREE, ['a'], { target: 'b', where: 'after' })!;
    focusRow('a');
    const runs = settled.runs.length;
    press(rowEl('a')!, 'ArrowDown', { altKey: true });
    assert.deepEqual([ids().join(''), settled.runs.length], ['baGcdHef', runs]);
  } finally {
    settled.stop();
  }
});

test('a layer taken out fades where it stood with all it holds, as those under it close up; ⌫ again goes on from there; back by an undo, it comes in', async () => {
  layout();
  const settled = watchSettling('.pu-layerrow[role="treeitem"]');
  settled.takes(140, 200, 100);
  const got = heard();
  let put: (nodes: LayerNode[]) => Promise<void> = async () => undefined;
  function Kept() {
    const [nodes, setNodes] = useState(TREE);
    put = (to) => act(async () => setNodes(to));
    return h(Host, { got, nodes, selected: ['b'], more: { onDelete: (all) => setNodes((now) => now.filter(({ id }) => !all.includes(id))) } });
  }
  const pictures = (): string[] => [...dom.document.querySelectorAll('[data-pu-leaving]')].map((row) => row.querySelector('.pu-layerrow__name')!.textContent!);
  try {
    mount(h(Kept));
    focusRow('b');
    press(rowEl('b')!, 'Delete');
    await frame();
    assert.deepEqual([ids().join(''), pictures()], ['aGcdHef', ['Bravo']]);
    assert.deepEqual(settled.going(), { G: 28, c: 28, d: 28, H: 28, e: 28, f: 28 });
    assert.deepEqual(Object.values(settled.fades()), ['out, after 0, in 100']);
    assert.equal(dom.document.querySelectorAll('[role="treeitem"]').length, 7, 'a reader hears nothing of the picture');
    // Half of the way, and the key again, on the row that has the keyboard now.
    for (const run of settled.runs) run.gone = 0.5;
    focusRow('G');
    press(rowEl('G')!, 'Backspace');
    assert.deepEqual(Object.keys(settled.going()).length, 6, 'the key itself ends nothing');
    await put(TREE.filter(({ id }) => id === 'a' || id === 'f'));
    assert.deepEqual([ids().join(''), settled.going()], ['af', { f: 5 * 28 + 14 }]);
    assert.deepEqual(pictures(), ['Bravo', 'Group', 'Charlie', 'Delta', 'Inner', 'Echo']);
    settled.finish();
    assert.deepEqual([settled.going(), pictures()], [{}, []]);
    await put(TREE);
    assert.deepEqual([ids().join(''), settled.going()], ['abGcdHef', { f: -6 * 28 }]);
    assert.deepEqual([...new Set(Object.values(settled.fades()))], ['in, after 100, in 140']);
    // What a fold and a find leave out was not taken out.
    const runs = settled.runs.length;
    focusRow('G');
    press(rowEl('G')!, 'ArrowLeft');
    await frame();
    assert.deepEqual([ids().join(''), settled.going(), settled.fades(), settled.runs.length], ['abGf', {}, {}, runs]);
    press(rowEl('G')!, 'f', { metaKey: true });
    await typeInto(dom.document.querySelector<HTMLInputElement>('.pu-layers__input')!, 'Al');
    await frame();
    assert.deepEqual([ids().join(''), settled.runs.length], ['a', runs]);
  } finally {
    settled.stop();
  }
});

test('of a long tree only the rows in view are seen to close up, those come into it as well', async () => {
  layout(28, 280);
  const settled = watchSettling('.pu-layerrow[role="treeitem"]');
  settled.takes(140, 200, 100);
  const many = Array.from({ length: 100 }, (_, i) => leaf(`n${i}`));
  let put: (nodes: LayerNode[]) => Promise<void> = async () => undefined;
  function Kept() {
    const [nodes, setNodes] = useState(many);
    put = (to) => act(async () => setNodes(to));
    return h(Host, { got: heard(), nodes });
  }
  try {
    mount(h(Kept));
    dom.document.querySelector<HTMLElement>('.pu-layers__scroller')!.style.overflowY = 'auto';
    await frame();
    assert.equal(ids().at(-1), 'n15');
    // The first eight of the ten in view: the last of those in view now were not drawn before.
    await put(many.slice(8));
    assert.deepEqual(settled.going(), Object.fromEntries([8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18].map((i) => [`n${i}`, 8 * 28])));
    assert.equal(Object.keys(settled.fades()).length, 8);
  } finally {
    settled.stop();
  }
});

test('rows that go by under the pointer after a drop are not told as hovered: what it is over then is told once all of them stand', async (t) => {
  layout();
  const rows = '.pu-layerrow[role="treeitem"]';
  const settled = watchSettling(rows);
  t.after(settled.stop);
  t.after(underPointer(rows));
  const hovered: (string | null)[] = [];
  function Kept() {
    const [nodes, setNodes] = useState(TREE);
    return h(Host, { got: heard(), nodes, more: { onHover: (id) => void hovered.push(id), onMove: (c) => setNodes(moveLayers(TREE, [c.value[0]!.id], { target: 'f', where: 'before' })!) } });
  }
  /** The pointer is over a row, at `y` in the window: that row's own place, or where another goes by under it. */
  const over = (id: string, y: number, on: Element = rowEl(id)!): void => act(() => void on.dispatchEvent(new dom.PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse', clientX: 20, clientY: y })));
  mount(h(Kept));
  over('a', 14);
  assert.deepEqual(hovered, ['a']);
  // From the first place to that of f, 7 rows down: b G c d H e a f. The pointer rests over e's foot, now a's head.
  const y = 6 * 28 + 6;
  await drag('a', [20, y + 28 - 2, y]);
  assert.equal(ids().join(''), 'bGcdHeaf');
  over('e', y);
  over('f', y);
  assert.deepEqual(hovered, ['a']);
  over('e', y - 28);
  assert.deepEqual(hovered, ['a'], 'nothing while they are on their way');
  settled.finish();
  assert.deepEqual(hovered, ['a', 'e'], 'the row that stands there, whichever went by last');
  over('c', 2 * 28 + 6);
  assert.deepEqual(hovered, ['a', 'e', 'c'], 'and at once from then on');
  // Gone from the list before they stand: nothing is under it.
  await drag('b', [6, 14 + 28 * 2]);
  over('G', 14 + 28 * 2);
  const leave = (pointerType: string, clientY: number): void => act(() => void dom.document.querySelector('.pu-layers__tree')!.dispatchEvent(new dom.PointerEvent('pointerout', { bubbles: true, pointerType, relatedTarget: dom.document.body, clientX: 20, clientY })));
  leave('mouse', 5000);
  settled.finish();
  assert.equal(hovered.at(-1), null);
  // A pen that is lifted leaves where it was, over a row, and is over none: nor is a finger.
  for (const kind of ['pen', 'touch']) {
    over('c', 2 * 28 + 6);
    await drag(ids()[0]!, [6, 14 + 28 * 2]);
    leave(kind, 14 + 28 * 2);
    settled.finish();
    assert.equal(hovered.at(-1), null, kind);
  }
});

test('a drag that lands where the row already stands commits nothing', async () => {
  layout();
  const got = heard();
  mount(h(Host, { got }));
  // b (row 1) to the lower half of a (row 0): after a, which is where b is.
  await drag('b', [40, 20]);
  assert.equal(got.move.length, 0);
});

test('a release far from the last move lands where the line showed, never where nothing was drawn; with nothing shown, nothing moves', async () => {
  layout();
  const got = heard();
  mount(h(Host, { got }));
  const tree = dom.document.querySelector('.pu-layers__tree')!;
  const line = dom.document.querySelector<HTMLElement>('.pu-layers__drop')!;
  // The line stands after b; the release comes at the foot of the list, with no move between.
  await drag('a', [20, 1 * 28 + 20], false);
  assert.equal(line.hidden, false);
  assert.equal(line.style.top, `${2 * 28}px`, 'the line, after b');
  act(() => pointer(tree, 'pointerup', 20, { y: 7 * 28 + 24 }));
  await frame();
  assert.deepEqual(got.move.map((c) => c.value), [[{ id: 'a', parent: null, index: 1 }]], 'after b, not after f');
  // A move whose frame never came was not drawn either.
  await drag('a', [20, 1 * 28 + 20], false);
  act(() => pointer(tree, 'pointermove', 20, { y: 7 * 28 + 24 }));
  act(() => pointer(tree, 'pointerup', 20, { y: 7 * 28 + 24 }));
  await frame();
  assert.deepEqual(got.move[1]!.value, [{ id: 'a', parent: null, index: 1 }]);
  // The ring round a group: into it, wherever the release is.
  await drag('a', [20, 5 * 28 + 14], false);
  assert.ok(rowEl('H')!.hasAttribute('data-into'));
  act(() => pointer(tree, 'pointerup', 20, { y: 2 }));
  await frame();
  assert.deepEqual(got.move[2]!.value, [{ id: 'a', parent: 'H', index: 0 }]);
  // Over its own children the line is hidden: nothing is shown, and a release elsewhere moves nothing.
  await drag('G', [100, 5 * 28 + 14], false);
  assert.equal(line.hidden, true);
  act(() => pointer(tree, 'pointerup', 20, { y: 2 }));
  // Pressed, moved and released inside one frame: nothing was ever shown.
  await drag('a', [], false);
  act(() => pointer(tree, 'pointermove', 20, { y: 100 }));
  act(() => pointer(tree, 'pointerup', 20, { y: 7 * 28 + 24 }));
  await frame();
  assert.equal(got.move.length, 3, 'nothing more');
  assert.equal(got.select.length, 0, 'and it chose nothing');
});

test('a drag onto the middle of an emptied group that is still open goes into it; onto one never open, before or after it', async () => {
  layout();
  const got = heard();
  const m = mount(h(Applied, { got, nodes: ONE, selected: ['c'] }));
  focusRow('c');
  press(rowEl('c')!, 'ArrowDown', { altKey: true });
  assert.equal(drawn(treeNow), 'a G() c f');
  await drag('c', [80, 1 * 28 + 14], false);
  assert.ok(rowEl('G')!.hasAttribute('data-into'), 'the ring');
  act(() => pointer(dom.document.querySelector('.pu-layers__tree')!, 'pointerup', 20, { y: 1 * 28 + 14 }));
  await frame();
  assert.equal(drawn(treeNow), 'a G(c) f');
  m.unmount();
  mount(h(Applied, { got, nodes: [leaf('a'), { id: 'G', kind: 'group', name: 'Group', children: [] }, leaf('f')], selected: [] }));
  await drag('f', [70, 1 * 28 + 12]);
  assert.equal(drawn(treeNow), 'a f G()');
});

test('rows changed from outside under a drag: the line is drawn again where the drop lands; what it aimed at gone, or what is carried, no line and no move', async () => {
  const line = () => dom.document.querySelector<HTMLElement>('.pu-layers__drop')!;
  const release = async (y: number) => {
    act(() => pointer(dom.document.querySelector('.pu-layers__tree')!, 'pointerup', 20, { y }));
    await frame();
  };
  layout();
  const got = heard();
  const m = mount(h(Host, { got }));
  // The line after b; two layers come in above it.
  await drag('a', [20, 1 * 28 + 20], false);
  assert.equal(line().style.top, `${2 * 28}px`);
  m.render(h(Host, { got, nodes: [TREE[0]!, leaf('new'), leaf('new2'), ...TREE.slice(1)] }));
  assert.deepEqual([line().hidden, line().style.top], [false, `${2 * 28}px`], 'under new, the row there now');
  await release(1 * 28 + 20);
  assert.deepEqual(got.move.map((c) => c.value), [[{ id: 'a', parent: null, index: 1 }]], 'after new, where the line is');
  // Aimed between two rows; one goes above them, and the pointer is over a group's middle now: its ring, no line.
  m.render(h(Host, { got }));
  await drag('f', [150, 1 * 28 + 12], false);
  assert.equal(line().style.top, `${1 * 28}px`);
  m.render(h(Host, { got, nodes: [TREE[1]!, TREE[2]!, TREE[3]!] }));
  assert.deepEqual([line().hidden, rowEl('G')!.hasAttribute('data-into')], [true, true]);
  await release(1 * 28 + 12);
  assert.deepEqual(got.move.at(-1)!.value, [{ id: 'f', parent: 'G', index: 0 }]);
  for (const gone of ['b', 'a']) {
    m.render(h(Host, { got }));
    const sent = got.move.length;
    await drag('a', [20, 1 * 28 + 20], false);
    m.render(h(Host, { got, nodes: TREE.filter((n) => n.id !== gone) }));
    assert.equal(line().hidden, true, `${gone} gone: no line`);
    assert.ok(dom.document.querySelector('.pu-layerrow[data-into]') === null, `${gone} gone: no ring`);
    if (gone === 'a') {
      act(() => pointer(dom.document.querySelector('.pu-layers__tree')!, 'pointermove', 20, { y: 1 * 28 + 24 }));
      await frame();
      assert.equal(line().hidden, true, 'nothing carried is left: no line comes back on the next move');
    }
    await release(1 * 28 + 20);
    assert.equal(got.move.length, sent, `${gone} gone: nothing moves`);
  }
});

test('the ring round a group is drawn in the frame that takes the line away, never a frame after it', async () => {
  layout();
  mount(h(Host, { got: heard() }));
  await drag('a', [20], false);
  const line = dom.document.querySelector<HTMLElement>('.pu-layers__drop')!;
  const seen: boolean[] = [];
  act(() => pointer(dom.document.querySelector('.pu-layers__tree')!, 'pointermove', 20, { y: 5 * 28 + 14 }));
  await act(async () => {
    // The frame itself: read before React's own queue has a turn.
    runFrame();
    seen.push(Boolean(line.hidden), rowEl('H')!.hasAttribute('data-into'));
  });
  assert.deepEqual(seen, [true, true]);
  act(() => pointer(dom.document.querySelector('.pu-layers__tree')!, 'pointerup', 20, { y: 5 * 28 + 14 }));
});

test('a drag resting 600 ms over a folded group opens it', async () => {
  // The 600 ms run on the test's own timers, never on the machine's speed.
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    layout();
    const got = heard();
    mount(h(Host, { got, more: { defaultOpen: [] } }));
    assert.deepEqual(ids(), ['a', 'b', 'G', 'f']);
    await drag('a', [20, 2 * 28 + 14], false);
    assert.ok(rowEl('G')!.hasAttribute('data-into'));
    act(() => mock.timers.tick(599));
    assert.ok(rowEl('c') === null, 'not yet');
    act(() => mock.timers.tick(1));
    assert.ok(rowEl('c'), 'open after a rest');
    act(() => pointer(dom.document.querySelector('.pu-layers__tree')!, 'pointerup', 20, { y: 2 * 28 + 14 }));
    await frame();
  } finally {
    mock.timers.reset();
  }
});

test('a drag near the foot of the list scrolls it, up to 12 px a frame, and lands where the pointer is then', async () => {
  layout(28, 280);
  const many = Array.from({ length: 30 }, (_, i) => leaf(`n${i}`, `Layer ${i}`));
  const got = heard();
  mount(h(Host, { got, nodes: many }));
  const sc = dom.document.querySelector<HTMLElement>('.pu-layers__scroller')!;
  await drag('n0', [30, 279], false);
  for (let i = 0; i < 10; i += 1) await frame();
  assert.ok(sc.scrollTop > 0 && sc.scrollTop <= 12 * 12, String(sc.scrollTop));
  const scrolled = sc.scrollTop;
  act(() => pointer(dom.document.querySelector('.pu-layers__tree')!, 'pointerup', 20, { y: 279 }));
  await frame();
  // The row under the pointer then, in the list's own pixels: before it in its top half (it was below n0: one less).
  const y = 279 + scrolled;
  const at = Math.floor(y / 28);
  const expected = y - at * 28 < 14 ? at - 1 : at;
  assert.equal(got.move.length, 1);
  assert.equal(got.move[0]!.value[0]!.index, expected, `landed at ${got.move[0]!.value[0]!.index} for ${scrolled} px scrolled`);
});

// ---------------------------------------------------------------------------------------------------- find

test('find: ⌘ F opens the field; a name holding the words is kept with its groups open, the words marked; kind chips; Esc clears', () => {
  layout();
  const got = heard();
  const m = mount(h(Host, { got, more: { defaultOpen: [] } }));
  click(rowEl('a')!);
  focusRow('a');
  press(rowEl('a')!, 'f', { metaKey: true }, 'KeyF');
  const field = m.find<HTMLInputElement>('.pu-layers__input')!;
  assert.ok(field);
  act(() => {
    const set = Object.getOwnPropertyDescriptor(dom.HTMLInputElement.prototype, 'value')!.set!;
    set.call(field, 'ECH');
    field.dispatchEvent(new dom.Event('input', { bubbles: true }));
  });
  assert.deepEqual(ids(), ['G', 'H', 'e'], 'kept with the groups on its way, open');
  assert.equal(m.find('.pu-layers__count')!.textContent, '1 found');
  assert.equal(m.find('.pu-layerrow__found')!.textContent, 'Ech');
  assert.equal(m.find('.pu-layers')!.hasAttribute('data-finding'), true);
  click(m.find('.pu-layers__all')!);
  assert.deepEqual(got.select.at(-1), [['e'], 'replace']);
  press(field, 'Escape');
  assert.ok(m.find('.pu-layers__find') === null);
  assert.deepEqual(ids(), ['a', 'b', 'G', 'f']);
  // Kind chips: only pictures.
  press(rowEl('a')!, 'f', { metaKey: true }, 'KeyF');
  click(m.all('.pu-layers__chip').find((c) => c.getAttribute('aria-label') === 'Picture')!);
  assert.deepEqual(ids(), ['b']);
  assert.equal(m.find('.pu-layers__count')!.textContent, '1 found');
});

test('⌘ A while something is looked for chooses what was found, as Select all found does, and not the groups on the way to it: ⌫ then takes no more', () => {
  layout();
  const got = heard();
  const m = mount(h(Host, { got, more: { defaultOpen: [], finding: true } }));
  focusRow('a');
  press(rowEl('a')!, 'a', { metaKey: true });
  assert.deepEqual(got.select.at(-1), [['a', 'b', 'G', 'f'], 'replace'], 'the find is open, and nothing looked for: every row');
  typeFind('ech');
  assert.deepEqual(ids(), ['G', 'H', 'e']);
  focusRow('G');
  press(rowEl('G')!, 'a', { metaKey: true });
  assert.deepEqual(got.select.at(-1), [['e'], 'replace']);
  press(rowEl('G')!, 'Backspace');
  assert.deepEqual(got.remove, [['e']]);
  typeFind('');
  click(m.all('.pu-layers__chip').find((c) => c.getAttribute('aria-label') === 'Group')!);
  focusRow('G');
  press(rowEl('G')!, 'a', { metaKey: true });
  assert.deepEqual(got.select.at(-1), [['G', 'H'], 'replace'], 'by a kind too');
  click(m.find('.pu-layers__all')!);
  assert.deepEqual(got.select.at(-1), got.select.at(-2), 'the button does the same');
});

test('⌫ while something is looked for takes nothing that is not to be seen: of the chosen those shown, and with none of them shown the row with the keyboard', () => {
  layout();
  for (const [selected, gone] of [[['a', 'd'], ['b']], [['a', 'f'], ['f']], [['b', 'c'], ['b', 'c']]]) {
    const got = heard();
    const m = mount(h(Host, { got, selected: selected!, more: { finding: true, find: 'r' } }));
    assert.deepEqual(ids(), ['b', 'G', 'c', 'H', 'f'], 'Alpha and Delta are left out');
    focusRow('b');
    press(rowEl('b')!, 'Backspace');
    assert.deepEqual(got.remove, [gone]);
    m.unmount();
  }
});

/** The keyboard of a consumer: a button that opens and closes the tree's find from outside. */
function Asked(props: { got: Heard; told: boolean[]; deaf?: boolean; more?: Partial<LayersProps> }) {
  const [finding, setFinding] = useState(false);
  return h(
    'div',
    null,
    h('button', { id: 'open', onClick: () => setFinding(true) }),
    h('button', { id: 'close', onClick: () => setFinding(false) }),
    h(Host, { got: props.got, more: { defaultOpen: [], finding, onFindingChange: (next) => { props.told.push(next); if (!props.deaf) setFinding(next); }, ...props.more } }),
  );
}
const typeFind = (words: string) => {
  const field = dom.document.querySelector<HTMLInputElement>('.pu-layers__input')!;
  act(() => {
    Object.getOwnPropertyDescriptor(dom.HTMLInputElement.prototype, 'value')!.set!.call(field, words);
    field.dispatchEvent(new dom.Event('input', { bubbles: true }));
  });
};
const byId = (id: string) => dom.document.getElementById(id)!;

test('find asked from outside: the field opens with the keyboard in it; closed from outside it clears; ⌘ F and Esc are told', () => {
  layout();
  const got = heard();
  const told: boolean[] = [];
  const find: string[] = [];
  const m = mount(h(Asked, { got, told, more: { onFind: (q) => void find.push(q) } }));
  act(() => byId('open').focus());
  click(byId('open'));
  same(dom.document.activeElement, m.find('.pu-layers__input'), 'the field has the keyboard');
  typeFind('ech');
  assert.deepEqual(ids(), ['G', 'H', 'e']);
  // Closed by the consumer while the keyboard is in the field: cleared, and the keyboard on a row.
  click(byId('close'));
  assert.ok(m.find('.pu-layers__find') === null);
  assert.deepEqual(ids(), ['a', 'b', 'G', 'f'], 'nothing is looked for any more');
  assert.deepEqual(find, ['ech', '']);
  assert.equal(active(), 'a');
  assert.deepEqual(told, [], 'the consumer’s own changes are not told to it');
  // Closed with the keyboard elsewhere: it stays there. The kind chips are cleared too.
  click(byId('open'));
  click(m.all('.pu-layers__chip').find((c) => c.getAttribute('aria-label') === 'Picture')!);
  assert.deepEqual(ids(), ['b']);
  act(() => byId('close').focus());
  click(byId('close'));
  assert.deepEqual(ids(), ['a', 'b', 'G', 'f']);
  same(dom.document.activeElement, byId('close'));
  // The tree's own ways.
  focusRow('b');
  press(rowEl('b')!, 'f', { metaKey: true }, 'KeyF');
  press(m.find('.pu-layers__input')!, 'Escape');
  assert.deepEqual(told, [true, false]);
  assert.equal(active(), 'b');
});

test('find: a consumer that does not apply the change keeps it closed; left out, the tree keeps it and still tells it', () => {
  layout();
  const told: boolean[] = [];
  const m = mount(h(Asked, { got: heard(), told, deaf: true }));
  focusRow('b');
  press(rowEl('b')!, 'f', { metaKey: true }, 'KeyF');
  assert.deepEqual(told, [true]);
  assert.ok(m.find('.pu-layers__find') === null);
  m.unmount();
  const own: boolean[] = [];
  const n = mount(h(Host, { got: heard(), more: { onFindingChange: (next) => void own.push(next) } }));
  focusRow('b');
  press(rowEl('b')!, 'f', { metaKey: true }, 'KeyF');
  same(dom.document.activeElement, n.find('.pu-layers__input'));
  focusRow('b');
  press(rowEl('b')!, 'f', { metaKey: true }, 'KeyF');
  same(dom.document.activeElement, n.find('.pu-layers__input'), 'open already: ⌘ F goes back to it');
  press(n.find('.pu-layers__input')!, 'Escape');
  assert.deepEqual(own, [true, false]);
});

test('find asked from outside where the box round the tree scrolls it (a sheet): the field is brought back into view', () => {
  // The tree as tall as its rows in a box scrolled by 300 px; the find stands at the tree's top.
  const m = mount(h('div', { id: 'box', style: { overflowY: 'auto' } }, h(Asked, { got: heard(), told: [] })));
  const box = byId('box');
  let top = 300;
  Object.defineProperty(box, 'scrollTop', { configurable: true, get: () => top, set: (v: number) => void (top = v) });
  const rect = dom.HTMLElement.prototype.getBoundingClientRect;
  dom.HTMLElement.prototype.getBoundingClientRect = function (this: HTMLElement) {
    const y = this === box ? 50 : 50 - top;
    return { left: 0, x: 0, top: y, y, width: 200, height: 40, right: 200, bottom: y + 40, toJSON() {} } as DOMRect;
  };
  try {
    click(byId('open'));
  } finally {
    dom.HTMLElement.prototype.getBoundingClientRect = rect;
  }
  same(dom.document.activeElement, m.find('.pu-layers__input'));
  assert.equal(top, 0);
});

test('other rows are drawn without a word asked of the page, however many; what scrolls them is looked for when a size has changed, not at every drawing', async (t) => {
  const sizes = fakeResize();
  t.after(sizes.undo);
  layout();
  const rows = (from: number, count: number): LayerNode[] => Array.from({ length: count }, (_, i) => leaf(`r${from + i}`, `Row ${from + i}`));
  const got = heard();
  const page = (nodes: LayerNode[]) => h('div', { id: 'box', style: { overflowY: 'auto' } }, h(Host, { nodes, got }));
  const m = mount(page(rows(0, 4)));
  const own = m.find('.pu-layers__scroller')!;
  assert.ok(!own.hasAttribute('data-scrolls'), 'as tall as its rows: the box round it scrolls them');
  const reads = readings();
  t.after(reads.stop);
  m.render(page(rows(0, 300)));
  await act(async () => undefined);
  reads.take();
  for (const next of [rows(100, 300), rows(500, 60), rows(0, 300)]) {
    m.render(page(next));
    assert.deepEqual(reads.take(), [], `${next.length} rows`);
    // Once they stand: a row's height, and the window over them.
    await act(async () => undefined);
    const after = reads.take();
    assert.ok(after.includes('offsetHeight of pu-layerrow') && !after.some((line) => line.startsWith('scrollHeight')), after.join(', '));
  }
  // They have long grown past the height their own box is held to, which a browser says once they are laid out.
  assert.ok(!own.hasAttribute('data-scrolls'));
  sizes.fire(m.find('.pu-layers__tree')!);
  assert.ok(own.hasAttribute('data-scrolls'));
  m.render(page(rows(0, 4)));
  assert.ok(own.hasAttribute('data-scrolls'));
  sizes.fire(own);
  assert.ok(!own.hasAttribute('data-scrolls'), 'and the box round it again');
});

test('a docked rail’s Find opens the panel with its find: the field has the keyboard, not the panel’s fold button', () => {
  layout();
  function Docked() {
    const [folded, setFolded] = useState(true);
    const [finding, setFinding] = useState(false);
    const nodes = TREE;
    const common = { nodes, kinds: KINDS, selected: [], onSelect: () => undefined };
    const rail = h(LayersRail, { ...common, onOpen: () => setFolded(false), onFind: () => { setFolded(false); setFinding(true); } });
    return h(PanelGroup, {
      autoFold: false,
      children: [
        h(Panel, { key: 'l', id: 'layers', title: 'Layers', dock: { side: 'start', min: 200, max: 360, rest: 240, folded, onFold: setFolded, rail }, children: h(Layers, { ...common, finding, onFindingChange: setFinding }) }),
        h(PanelGroup.Fill, { key: 'f', children: 'picture' }),
      ],
    });
  }
  const m = mount(h(Docked));
  const find = m.all('.pu-layersrail__tools button').find((b) => b.getAttribute('aria-label') === 'Find a layer')!;
  act(() => find.focus());
  click(find);
  assert.equal(m.find('.pu-dock__body')!.hasAttribute('inert'), false, 'open');
  same(dom.document.activeElement, m.find('.pu-layers__input'));
});

// ----------------------------------------------------------------------------------------------- long lists

function scene(n: number): LayerNode[] {
  // Groups of 10 at the top level: n layers in all.
  const out: LayerNode[] = [];
  let made = 0;
  while (made < n) {
    const g = `g${made}`;
    made += 1;
    const children: LayerNode[] = [];
    for (let i = 0; i < 9 && made < n; i += 1) children.push(leaf(`x${made++}`, `Layer ${made}`));
    out.push({ id: g, kind: 'group', name: `Group ${out.length + 1}`, children });
  }
  return out;
}

test('past 40 rows: drawn in part, its groups folded but the way to the selection, the first chosen a third of the way down', async () => {
  layout(28, 540);
  const got = heard();
  const nodes = scene(1200);
  const m = mount(h(Host, { got, nodes, selected: ['x605'] }));
  await frame();
  await frame();
  assert.ok(m.find('.pu-layers__tree')!.hasAttribute('data-virtual'));
  const open = m.all('.pu-layerrow[aria-expanded="true"]').map((r) => r.dataset.id);
  assert.deepEqual(open, ['g600'], 'only the way to the selection');
  const sc = m.find('.pu-layers__scroller')!;
  const at = Number(rowEl('x605')!.dataset.index);
  assert.equal(sc.scrollTop, Math.round(at * 28 - 180));
  assert.ok(ids().length <= 33, String(ids().length));
  same(m.find('.pu-layers__path'), m.find('.pu-layers__foot nav'), 'the path in the foot');
  assert.deepEqual(m.all('.pu-layers__crumb').map((b) => b.textContent), ['Group 61', 'Layer 606']);
});

/** The rows a list draws once they stand. */
const stand = (): Promise<void> => act(async () => undefined);
/** A list in a box that would scroll it while its rows fit their own (a panel's body, a sheet's). */
const boxed = (part: ReactNode): ReactNode => h('div', { id: 'box', style: { overflowY: 'auto' } }, part);
const plain = (count: number): LayerNode[] => Array.from({ length: count }, (_, i) => leaf(`r${i}`, `Row ${i}`));

test('rows that have just outgrown their own box are brought into view by it, before the browser tells its size, and never by the box round it', async (t) => {
  const sizes = fakeResize();
  t.after(sizes.undo);
  layout(28, 540);
  const own = (): HTMLElement => dom.document.querySelector<HTMLElement>('.pu-layers__scroller')!;
  const third = 300 * 28 - 540 / 3;
  // It opens at its chosen row; the first rows it draws, by which the others are placed, fit their box.
  const m = mount(boxed(h(Host, { nodes: plain(500), got: heard(), selected: ['r300'] })));
  assert.equal(own().scrollTop, third);
  await stand();
  assert.ok(ids().includes('r300') && ids().length < 40, ids().join(' '));
  m.unmount();
  // Ten rows, or none, and then five hundred: opened to the selection there and then.
  for (const few of [10, 0]) {
    const n = mount(boxed(h(Host, { nodes: plain(few), got: heard(), selected: ['r300'], more: { path: true } })));
    await stand();
    n.render(boxed(h(Host, { nodes: plain(500), got: heard(), selected: ['r300'], more: { path: true } })));
    click(n.find('[aria-label="Open to the selection"]')!);
    await frame();
    assert.equal(own().scrollTop, third, `${few} rows before`);
    await frame();
    assert.ok(ids().includes('r300'), `${few} rows before`);
    n.unmount();
  }
  // A row more than fits, and its name asked for in the same act.
  const told: (string | null)[] = [];
  const n = mount(boxed(h(Renames, { nodes: plain(19), got: heard(), told })));
  await stand();
  await act(async () => {
    n.render(boxed(h(Renames, { nodes: plain(20), got: heard(), told })));
    ask('r19');
  });
  assert.equal(renamedRow(), 'r19');
  assert.equal(own().scrollTop, 20 * 28 - 540);
  assert.equal(byId('box').scrollTop, 0);
});

test('a list that is shown again is drawn where it was scrolled to by the time its size has been told', async (t) => {
  const sizes = fakeResize();
  t.after(sizes.undo);
  layout(28, 540);
  const m = mount(boxed(h(Host, { nodes: plain(500), got: heard() })));
  await stand();
  const own = m.find('.pu-layers__scroller')!;
  // Its first size, which a browser tells of whatever is watched.
  sizes.fire(own);
  act(() => {
    own.scrollTop = 6000;
    own.dispatchEvent(new dom.Event('scroll'));
  });
  await frame();
  assert.ok(ids().includes('r220'));
  // Something round it is not drawn: it has no size and no scroll until it is again.
  let hidden = true;
  for (const name of ['clientHeight', 'scrollHeight', 'offsetHeight', 'scrollTop'] as const) {
    const laid = Object.getOwnPropertyDescriptor(dom.HTMLElement.prototype, name)!;
    Object.defineProperty(own, name, { configurable: true, get: () => (hidden ? 0 : laid.get!.call(own)), set: (v: number) => void laid.set?.call(own, v) });
  }
  sizes.fire(own);
  await stand();
  assert.ok(!own.hasAttribute('data-scrolls'));
  hidden = false;
  // What is drawn as the tellers of sizes have been heard is what the browser paints.
  const painted: boolean[] = [];
  const Observer = (dom as unknown as { ResizeObserver: typeof ResizeObserver }).ResizeObserver;
  new Observer(() => painted.push(own.hasAttribute('data-scrolls'))).observe(own);
  sizes.fire(own);
  assert.deepEqual(painted, [true]);
  await stand();
  assert.ok(ids().includes('r220') && !ids().includes('r5'), ids().join(' '));
});

test('a tree that the box round it scrolls, held by a stylesheet to a height of its own, and let go again: painted with the rows in view in the very frame', async (t) => {
  const sizes = fakeResize();
  t.after(sizes.undo);
  // As tall as its five hundred rows: the box round it scrolls them, 600 px at a time.
  let held = 500 * 28;
  layout(28, () => held);
  const m = mount(boxed(h(Host, { nodes: plain(500), got: heard() })));
  const [box, own, tree] = [byId('box'), m.find('.pu-layers__scroller')!, m.find('.pu-layers__tree')!];
  Object.defineProperty(box, 'clientHeight', { value: 600 });
  const laid = tree.getBoundingClientRect.bind(tree);
  tree.getBoundingClientRect = () => Object.assign(laid(), { top: -box.scrollTop - own.scrollTop });
  await stand();
  // Its first size, which a browser tells of whatever is watched.
  sizes.fire(own);
  await frame();
  const scrollTo = async (el: HTMLElement, px: number): Promise<void> => {
    act(() => {
      el.scrollTop = px;
      el.dispatchEvent(new dom.Event('scroll'));
    });
    await frame();
  };
  await scrollTo(box, 6000);
  assert.ok(ids().includes('r220') && !ids().includes('r5') && !own.hasAttribute('data-scrolls'), ids().join(' '));
  // What is drawn as the tellers of sizes have been heard is what the browser paints. The size of the box round it is what
  // it was, so nobody tells of that one.
  const painted: string[] = [];
  const Observer = (dom as unknown as { ResizeObserver: typeof ResizeObserver }).ResizeObserver;
  new Observer(() => painted.push(`${own.hasAttribute('data-scrolls') ? 'its own' : 'the box round it'}: ${ids().filter((id) => ['r0', 'r14', 'r21'].includes(id!)).join(' ')}`)).observe(own);
  // Held to 400 px it scrolls by itself, from its top; what is round it has nothing left to scroll.
  held = 400;
  box.scrollTop = 0;
  sizes.fire(own);
  assert.deepEqual(painted, ['its own: r0 r14']);
  await stand();
  await frame();
  await scrollTo(own, 3000);
  assert.ok(ids().includes('r110') && !ids().includes('r14'), ids().join(' '));
  // Let go, at a height that shows all of them again.
  held = 500 * 28;
  own.scrollTop = 0;
  sizes.fire(own);
  assert.deepEqual(painted.slice(1), ['the box round it: r0 r14 r21']);
});

test('a tree in a box whose height is its page’s own state: as it comes to scroll by itself and no longer does, and hidden and shown, no size is changed while sizes are being told', async (t) => {
  const box = { set: (_: number): void => undefined };
  function Page({ count }: { count: number }) {
    const [height, setHeight] = useState(300);
    box.set = setHeight;
    return h('div', { className: 'tall', style: { height, overflowY: 'hidden' } }, h(Host, { nodes: plain(count), got: heard() }));
  }
  layout(28, () => parseFloat(dom.document.querySelector<HTMLElement>('.tall')!.style.height));
  const sizes = browserResize((el) => (el as HTMLElement).offsetHeight);
  const errors: string[] = [];
  const failed = (event: Event): void => void errors.push((event as ErrorEvent).message);
  dom.addEventListener('error', failed);
  t.after(() => {
    dom.removeEventListener('error', failed);
    sizes.undo();
  });
  /** A frame: the page asks for its next height, which React draws once the frame is over, and the browser tells what the
   *  last one has made of the sizes. */
  const next = (height: number): Promise<void> =>
    act(async () => {
      box.set(height);
      sizes.tell();
    });
  // Twelve rows are 336 px: past that the box round them is what would scroll.
  const m = mount(h(Page, { count: 12 }));
  await frame();
  for (const height of [300, 320, 340, 360, 340, 320, 300]) await next(height);
  assert.deepEqual(errors, [], 'made taller than its rows, and lower again');
  m.render(h(Page, { count: 500 }));
  await stand();
  for (const height of [300, 0, 300, 300]) await next(height);
  assert.deepEqual(errors, [], 'hidden, and shown in the next frame');
});

test('the 133 layers of a scene: about 27 rows in the page, each counting the whole group (aria-setsize 133)', () => {
  layout(28, 540);
  const got = heard();
  const nodes = Array.from({ length: 133 }, (_, i) => leaf(`s${i}`, `Layer ${i}`));
  mount(h(Host, { got, nodes }));
  assert.ok(ids().length >= 25 && ids().length <= 29, String(ids().length));
  assert.equal(rowEl('s3')!.getAttribute('aria-setsize'), '133');
  assert.equal(rowEl('s3')!.getAttribute('aria-posinset'), '4');
});

test('the focused row survives scrolling far away, and an arrow brings the list back to it', async () => {
  layout(28, 540);
  const got = heard();
  const nodes = Array.from({ length: 500 }, (_, i) => leaf(`s${i}`, `Layer ${i}`));
  const m = mount(h(Host, { got, nodes }));
  click(rowEl('s2')!);
  focusRow('s2');
  const sc = m.find('.pu-layers__scroller')!;
  act(() => {
    sc.scrollTop = 400 * 28;
    sc.dispatchEvent(new dom.Event('scroll'));
  });
  await frame();
  same(dom.document.activeElement, rowEl('s2'), 'still in the page, still focused');
  assert.ok(ids().includes('s400'));
  press(rowEl('s2')!, 'ArrowDown');
  assert.equal(active(), 's3');
  assert.ok(sc.scrollTop <= 3 * 28, `scrolled back to it: ${sc.scrollTop}`);
});

test('scrolling a long list draws the tree only when the rows drawn change, never the host', async () => {
  layout(28, 540);
  const got = heard();
  const nodes = Array.from({ length: 500 }, (_, i) => leaf(`s${i}`, `Layer ${i}`));
  const m = mount(h(Host, { got, nodes }));
  const sc = m.find('.pu-layers__scroller')!;
  const before = got.renders;
  for (const px of [5, 10, 15, 20, 200, 400]) {
    act(() => {
      sc.scrollTop = px;
      sc.dispatchEvent(new dom.Event('scroll'));
    });
    await frame();
  }
  assert.equal(got.renders, before, 'the host never');
  assert.ok(ids().includes('s20'));
});

// ---------------------------------------------------------------------------------------------------- menus

const words = (m: { all(s: string): HTMLElement[] }) => m.all('[role="menu"] [role^="menuitem"] .pu-menu__word').map((w) => w.textContent);

test('a right click chooses the row first, then opens its menu of the tree’s lines; ⇧ F10 on the focused row opens it too', async () => {
  layout();
  const got = heard();
  const m = mount(h(Host, { got, selected: ['a'] }));
  rightClick(rowEl('c')!);
  assert.deepEqual(got.select.at(-1), [['c'], 'replace'], 'chosen first');
  const menu = m.find('[role="menu"]')!;
  assert.ok(menu);
  assert.equal(menu.getAttribute('aria-label'), 'Charlie menu');
  assert.deepEqual(words(m), ['Rename', 'Hide', 'Lock', 'Solo', 'Delete']);
  press(dom.document.activeElement!, 'Escape');
  await waitReal(10);
  focusRow('c');
  press(rowEl('c')!, 'F10', { shiftKey: true });
  assert.ok(m.find('[role="menu"]'), 'by the keyboard');
  // A right click on a chosen row keeps the selection and speaks for all of it.
  press(dom.document.activeElement!, 'Escape');
  m.render(h(Host, { got, selected: ['c', 'd'] }));
});

test('inside a context-menu provider the row’s menu is the provider’s: the tree’s lines, then the registry’s for a layer; menu={false} gives the registry’s menu', async () => {
  layout();
  const ran: string[] = [];
  const registry = defineMenus({
    commands: { dup: { label: 'Duplicate', run: (t) => ran.push(`dup:${t.name}:${t.tier}`) }, paste: { label: 'Paste', run: () => ran.push('paste') } },
    menus: { layer: ['dup'], window: ['paste'] },
    window: 'window',
    extend: { layer: ['dup'] },
    nouns: { layer: 'Layer' },
  });
  const got = heard();
  const m = mount(h(ContextMenuProvider, { registry, children: h(Host, { got }) }));
  rightClick(rowEl('b')!);
  await waitReal(5);
  assert.deepEqual(words(m), ['Rename', 'Hide', 'Lock', 'Solo', 'Delete', 'Duplicate'], 'one menu: its own, then extend');
  assert.equal(m.all('[role="menu"]').length, 1);
  press(dom.document.activeElement!, 'Escape');
  await waitReal(5);
  m.unmount();
  const n = mount(h(ContextMenuProvider, { registry, children: h(Host, { got, more: { menu: false } }) }));
  assert.equal(rowEl('b')!.getAttribute('data-menu'), 'layer');
  assert.equal(rowEl('b')!.getAttribute('data-menu-name'), 'Bravo');
  assert.equal(rowEl('b')!.getAttribute('data-layer-kind'), 'picture');
  rightClick(rowEl('b')!);
  await waitReal(5);
  assert.deepEqual(words(n), ['Duplicate'], 'the registry’s menu for a layer');
  assert.ok(n.all('[role="menu"] *').some((e) => e.textContent === 'Layer · Bravo'), 'its caption');
});

/** A provider whose registry has a menu for a layer that says which rows were chosen when it opened. */
function InRegistry(props: { got: Heard; selected?: string[]; opened: string[] }) {
  const registry = defineMenus({ commands: { dup: { label: 'Duplicate', run: () => undefined } }, menus: { layer: ['dup'], window: [] }, window: 'window' });
  const beforeOpen = () => props.opened.push(props.got.select.map(([chosen]) => chosen.join('+')).join(' '));
  return h(ContextMenuProvider, { registry, beforeOpen, children: h(Host, { got: props.got, selected: props.selected ?? [], more: { menu: false } }) });
}
/** A finger held still on a row for 450 ms of the test's own timers, then lifted. */
const holdRow = (id: string, pointerId: number) => {
  const el = rowEl(id)!.querySelector('.pu-layerrow__name')!;
  act(() => pointer(el, 'pointerdown', 20, { y: 14, pointerType: 'touch', pointerId }));
  act(() => mock.timers.tick(450));
  act(() => pointer(el, 'pointerup', 20, { y: 14, pointerType: 'touch', pointerId }));
};

test('menu={false} in a provider: a right click, ⇧ F10 and a hold choose the row alone before the registry’s menu opens, once; on one of several chosen the choice stays', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    for (const how of ['right', 'key', 'hold']) {
      layout();
      const ask = (id: string) => {
        if (how === 'right') rightClick(rowEl(id)!);
        else if (how === 'key') {
          focusRow(id);
          press(rowEl(id)!, 'F10', { shiftKey: true });
        } else holdRow(id, 70);
      };
      const got = heard();
      const opened: string[] = [];
      const m = mount(h(InRegistry, { got, opened, selected: ['a'] }));
      ask('c');
      assert.deepEqual(got.select, [[['c'], 'replace']], `${how}: chosen alone, once`);
      assert.deepEqual(opened, ['c'], `${how}: before the menu`);
      assert.deepEqual(words(m), ['Duplicate'], `${how}: the registry’s menu`);
      m.unmount();
      undoLayout?.();
      layout();
      const kept = heard();
      const n = mount(h(InRegistry, { got: kept, opened, selected: ['c', 'd'] }));
      ask('d');
      assert.deepEqual(kept.select, [], `${how}: one of several chosen: the choice stays`);
      assert.deepEqual(words(n), ['Duplicate']);
      n.unmount();
      undoLayout?.();
    }
  } finally {
    undoLayout = null;
    mock.timers.reset();
  }
});

test('menu={false} and a registry with no menu for a layer: the row pressed is still chosen before the menu round it opens', () => {
  layout();
  const got = heard();
  const registry = defineMenus({ commands: { paste: { label: 'Paste', run: () => undefined } }, menus: { window: ['paste'] }, window: 'window' });
  const m = mount(h(ContextMenuProvider, { registry, children: h(Host, { got, more: { menu: false } }) }));
  rightClick(rowEl('c')!.querySelector('.pu-layerrow__name')!);
  assert.deepEqual(got.select, [[['c'], 'replace']]);
  assert.deepEqual(words(m), ['Paste']);
});

test('LayerRow alone with no menu and no provider: a right click opens nothing and never the browser’s', () => {
  const m = mount(h(LayerRow, { node: leaf('x', 'Title'), kind: KINDS.text, depth: 0, level: 1, setSize: 1, posInSet: 1 }));
  const event = rightClick(m.find('.pu-layerrow')!);
  assert.equal(event.defaultPrevented, true);
  assert.ok(m.find('[role="menu"]') === null);
});

// ------------------------------------------------------------------------------------------- under a finger

test('a press on the one row that is chosen already is told of by itself, once for a double one, and is no choice', () => {
  layout();
  const got = heard();
  const again: string[] = [];
  mount(h(Host, { got, selected: ['b'], more: { onReselect: (id) => void again.push(id) } }));
  const twice = (el: Element) => fire(el, new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail: 2 }));
  click(rowEl('b')!);
  assert.deepEqual([again, got.select], [['b'], []]);
  twice(rowEl('b')!);
  assert.deepEqual([again, got.select], [['b'], []], 'the second press of a double one');
  // Another row, by a double press: chosen by the first of the two.
  click(rowEl('a')!);
  twice(rowEl('a')!);
  assert.deepEqual([again, got.select], [['b'], [[['a'], 'replace']]]);
  // One of two that are chosen: a choice, as ever; and with the command key held as well.
  click(rowEl('b')!, { shiftKey: true });
  click(rowEl('b')!);
  click(rowEl('b')!, { metaKey: true });
  assert.deepEqual([again, got.select.length], [['b'], 4]);
});

test('under a finger a tap chooses; a second tap on the chosen row is told of and changes nothing; a double tap on its name renames', async () => {
  layout();
  const got = heard();
  const again: string[] = [];
  mount(h(Host, { got, more: { onReselect: (id) => void again.push(id) } }));
  const tap = (el: Element) => {
    act(() => pointer(el, 'pointerdown', 20, { y: 14, pointerType: 'touch' }));
    act(() => pointer(el, 'pointerup', 20, { y: 14, pointerType: 'touch' }));
    click(el);
  };
  const name = () => rowEl('b')!.querySelector('.pu-layerrow__name')!;
  tap(name());
  assert.deepEqual(got.select, [[['b'], 'replace']]);
  assert.ok(dom.document.querySelector('.pu-layerrow__field') === null);
  await wait(400);
  tap(name());
  assert.ok(dom.document.querySelector('.pu-layerrow__field') === null, 'a second single tap opens no field (no keyboard)');
  assert.deepEqual([got.select.length, again], [1, ['b']], 'and is told of as such');
  // A double tap off the name (its kind tile) renames nothing either.
  await wait(400);
  tap(rowEl('b')!.querySelector('.pu-layerrow__kind')!);
  tap(rowEl('b')!.querySelector('.pu-layerrow__kind')!);
  assert.ok(dom.document.querySelector('.pu-layerrow__field') === null);
  await wait(400);
  tap(name());
  tap(name());
  const field = dom.document.querySelector<HTMLInputElement>('.pu-layerrow__field');
  assert.ok(field, 'a double tap on the name renames');
  same(dom.document.activeElement, field);
});

test('a layer’s own icon stands in the place of its kind’s: on its row, on the head that stays over a group’s rows, and new when it changes; the find’s chips are the kinds’', async () => {
  layout(28, 280);
  const star = h('svg', { 'data-star': '' });
  const nodes = (icon?: LayerNode['icon']): LayerNode[] => [leaf('a', 'Alpha'), { id: 'G', kind: 'group', name: 'Sky', ...(icon ? { icon } : {}), children: Array.from({ length: 60 }, (_, i) => leaf(`s${i}`, `Star ${i}`, 'text', i === 0 ? { icon: star } : {})) }];
  const m = mount(h(Host, { got: heard(), nodes: nodes(star), more: { defaultOpen: ['G'] } }));
  const sign = (el: Element | null | undefined) => el?.querySelector('.pu-layerrow__kind')?.querySelector('[data-star]') !== null;
  assert.deepEqual([sign(rowEl('a')), sign(rowEl('G')), sign(rowEl('s0')), sign(rowEl('s1'))], [false, true, true, false]);
  const sc = m.find('.pu-layers__scroller')!;
  const down = async (): Promise<Element | null> => {
    act(() => {
      sc.scrollTop = 30 * 28;
      sc.dispatchEvent(new dom.Event('scroll'));
    });
    await frame();
    return m.find('.pu-layers__sticky');
  };
  assert.equal(sign(await down()), true);
  cleanup();
  dom.document.documentElement.setAttribute('data-os', 'mac');
  mount(h(Host, { got: heard(), nodes: nodes(), more: { defaultOpen: ['G'] } }));
  assert.equal(sign(rowEl('G')), false);
  press(rowEl('a')!, 'f', { metaKey: true }, 'KeyF');
  const chips = [...dom.document.querySelectorAll('.pu-layers__chip')];
  assert.ok(chips.length === 2 && chips.every((c) => c.querySelector('[data-star]') === null));
});

// ------------------------------------------------------------------------------------- choosing several by a finger

/** A tap of a finger on a row's name. */
const tapRow = (id: string): void => {
  const el = rowEl(id)!.querySelector('.pu-layerrow__name')!;
  act(() => pointer(el, 'pointerdown', 20, { y: 14, pointerType: 'touch' }));
  act(() => pointer(el, 'pointerup', 20, { y: 14, pointerType: 'touch' }));
  click(el);
};
const bar = () => dom.document.querySelector<HTMLElement>('.pu-layers__bar');
const chosenRows = () => ids().filter((id) => rowEl(id!)!.getAttribute('aria-selected') === 'true');
const marksDrawn = () => dom.document.querySelectorAll('.pu-layerrow__pick').length;
const saidNow = () => dom.document.querySelector('[data-pop-ui-announcer]')?.textContent ?? '';

test('holdChooses: a held press begins choosing with its row, a tap adds or takes away, and the last one taken away ends it', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    layout();
    const got = heard();
    const told: boolean[] = [];
    mount(h(Host, { got, selected: ['a'], more: { holdChooses: true, onChoosingChange: (on) => void told.push(on), renderChoosing: (of) => h('button', { id: 'all' }, of.join('+')) } }));
    assert.deepEqual([bar(), marksDrawn()], [null, 0], 'at rest there is nothing of it');
    holdRow('b', 71);
    assert.deepEqual([got.select, told], [[[['b'], 'replace']], [true]]);
    assert.equal(dom.document.querySelector('[role="menu"]'), null, 'in place of the menu');
    assert.equal(marksDrawn(), ids().length);
    assert.equal(rowEl('b')!.querySelectorAll('.pu-layerrow__act').length, 1, 'the mark stands where the eye was');
    act(() => mock.timers.tick(200));
    assert.equal(saidNow(), 'Choosing layers, 1 chosen · all picture');
    tapRow('f');
    tapRow('a');
    assert.deepEqual(got.select.slice(1), [[['b', 'f'], 'toggle'], [['b', 'f', 'a'], 'toggle']]);
    assert.equal(dom.document.querySelector('#all')!.textContent, 'a+b+f', 'told in the order of the tree');
    assert.equal(bar()!.querySelector('[aria-live]')!.textContent, '3 chosen · 2 kinds');
    // Two quick taps on one name are off and on, never a rename.
    tapRow('f');
    tapRow('f');
    assert.deepEqual([dom.document.querySelector('.pu-layerrow__field'), chosenRows()], [null, ['a', 'b', 'f']]);
    for (const id of ['a', 'b', 'f']) tapRow(id);
    assert.deepEqual([chosenRows(), bar(), marksDrawn(), told], [[], null, 0, [true, false]]);
    act(() => mock.timers.tick(200));
    assert.equal(saidNow(), 'Done choosing');
    tapRow('b');
    assert.deepEqual(got.select.at(-1), [['b'], 'replace'], 'and a tap chooses one again');
  } finally {
    mock.timers.reset();
  }
});

test('while choosing, a hold opens the menu for all that are chosen; Done and Esc end it, leave the choice, and Done gives the keyboard back to the row', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    layout();
    const got = heard();
    const m = mount(h(Host, { got, more: { holdChooses: true } }));
    holdRow('a', 72);
    holdRow('b', 73);
    assert.deepEqual(got.select, [[['a'], 'replace'], [['a', 'b'], 'toggle']], 'held, one that is not chosen is added');
    assert.ok(words(m).includes('Hide') && !words(m).includes('Rename'), 'for two');
    act(() => mock.timers.tick(1000));
    click(m.all('[role="menu"] [role^="menuitem"]').find((el) => el.querySelector('.pu-menu__word')?.textContent === 'Hide')!);
    act(() => mock.timers.tick(1000));
    assert.deepEqual(got.hide[0]!.value.map((flag) => flag.id), ['a', 'b']);
    const done = [...bar()!.querySelectorAll('button')].at(-1)!;
    act(() => done.focus());
    click(done);
    assert.deepEqual([bar(), chosenRows()], [null, ['a', 'b']]);
    assert.equal((dom.document.activeElement as HTMLElement).dataset.id, 'b');
    holdRow('b', 74);
    assert.equal(got.select.length, 2, 'one of several chosen: the choice stays');
    press(rowEl('b')!, 'Escape');
    assert.deepEqual([bar(), chosenRows()], [null, ['a', 'b']]);
  } finally {
    mock.timers.reset();
  }
});

test('while choosing, the arrows only go along the rows, Space adds or takes away, and a hold that goes on to a carry takes every chosen row', async () => {
  layout();
  const got = heard();
  mount(h(Host, { got, selected: ['a'], more: { choosing: true } }));
  focusRow('a');
  press(rowEl('a')!, 'ArrowDown');
  assert.deepEqual(got.select, []);
  press(rowEl('b')!, ' ');
  press(rowEl('b')!, ' ', { repeat: true });
  assert.deepEqual(got.select, [[['a', 'b'], 'toggle']]);
  const el = rowEl('b')!.querySelector('.pu-layerrow__name')!;
  act(() => pointer(el, 'pointerdown', 20, { y: 42, pointerType: 'touch', pointerId: 75 }));
  await act(async () => wait(460));
  for (const y of [80, 160, 208]) {
    act(() => pointer(el, 'pointermove', 20, { y, pointerType: 'touch', pointerId: 75 }));
    await frame();
  }
  act(() => pointer(el, 'pointerup', 20, { y: 208, pointerType: 'touch', pointerId: 75 }));
  assert.deepEqual(got.move.map((c) => c.value.map((place) => place.id)), [['a', 'b']]);
  assert.equal(got.select.length, 1, 'a carry chooses nothing');
});

test('choosing given is the application’s: a button of its own begins it with nothing chosen, and its end is asked for', () => {
  layout();
  const got = heard();
  const asked: boolean[] = [];
  const m = mount(h(Host, { got, more: { choosing: true, onChoosingChange: (on) => void asked.push(on) } }));
  assert.equal(bar()!.querySelector('.pu-layers__many')!.textContent, 'Nothing chosen');
  assert.deepEqual(asked, [], 'an empty choice that was never more is no end');
  click(rowEl('a')!);
  click(rowEl('a')!);
  assert.deepEqual([got.select.map(([, how]) => how), asked], [['toggle', 'toggle'], [false]]);
  assert.ok(bar() !== null, 'asked for, not taken');
  m.render(h(Host, { got, more: { choosing: false } }));
  assert.equal(bar(), null);
});
