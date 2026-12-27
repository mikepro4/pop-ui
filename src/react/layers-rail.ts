'use client';
// The layers panel folded to a rail that still works: its first button opens the panel again (where the panel's fold
// button stood), then Add and Find, then every top-level layer as its kind's tile. A group is one tile with its count;
// a tile is ringed when it or a layer inside it is chosen. A press chooses, a drag orders the top level, resting says
// the name, kind and marks; its menu (a right click, ⇧ F10, a hold) is the layer's. What folding gives up is the names,
// and they come back on rest.
//
// Controlled as Layers is: the nodes and the selection come in, every change goes out, so the rail and the unfolded
// panel always show one selection. The tiles are a listbox with one tab stop; past 40 tiles only those in view are
// drawn (useVirtualRows), the focused and the carried one kept.
import { createElement as h, Fragment, useCallback, useContext, useMemo, useRef, useState, type CSSProperties, type JSX, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type ReactNode, type Ref } from 'react';
import { LayersIcon, PanelLeftIcon, PlusIcon, SearchIcon } from '../icons/icons.ts';
import { announce } from './announce.ts';
import { DockRailContext } from './dock-slot.ts';
import { nextGesture } from './gesture.ts';
import { isDragging, onceLifted } from './hold.ts';
import { IconButton } from './icon-button.ts';
import { countLayers, flagged, indexTree, inTreeOrder, moveLayers, placesOf, type LayerFlag, type LayerKind, type LayerNode, type LayerPlace } from './layer-tree-model.ts';
import { useLayersMessages, type LayersMessages } from './layers-messages.ts';
import type { MenuEntry } from './menu.ts';
import { placeOf, useOwnMenu } from './part-menu.ts';
import { cx, drawIcon, joinRefs, useBrowserLayoutEffect } from './parts.ts';
import { ProgressRing } from './progress-ring.ts';
import { useSettling } from './settling.ts';
import { Spinner } from './spinner.ts';
import { Tooltip } from './tooltip.ts';
import type { Commit } from './types.ts';
import { useLongPress } from './use-long-press.ts';
import { usePointerDrag } from './use-pointer-drag.ts';
import { useVirtualRows } from './use-virtual-rows.ts';

export type LayersRailProps = {
  /** The layers to show as tiles: the top level the consumer chooses (a frame's own layers). */
  nodes: readonly LayerNode[];
  kinds: Readonly<Record<string, LayerKind>>;
  selected: readonly string[];
  onSelect(ids: string[], how: 'replace' | 'add' | 'toggle'): void;
  /** Open the panel: the rail's first button, ↵ on a tile, a double-click on the rail's ground. */
  onOpen(): void;
  /**
   * Whether the rail draws its own button that opens the panel. Default: true, but false in a docked panel's rail
   * (`dock.rail` in a PanelGroup), where the dock draws one already, on the spot of the panel's fold button. The other
   * ways (↵, a double-click) call onOpen either way.
   */
  openButton?: boolean;
  /** Add: the consumer's library beside the rail. Given the button itself, to open the library or a menu at it. */
  onAdd?(button: HTMLElement): void;
  /** The library is open: Add shows pressed. */
  adding?: boolean;
  /** Find a layer: the consumer opens the panel with its find, or the palette on its layers. */
  onFind?(): void;
  /** A tile dragged to another place among the top level: one commit a drop. */
  onMove?(commit: Commit<readonly LayerPlace[]>): void;
  /** Hide or show, lock or unlock from a tile's menu, as Layers does: the chosen layers when the tile is one of them,
   *  else that tile's layer; one commit an act, listing every layer it changes with its state before. */
  onHide?(commit: Commit<readonly LayerFlag[]>): void;
  onLock?(commit: Commit<readonly LayerFlag[]>): void;
  /** The tile under the pointer or the keyboard: outline its layer on the picture. */
  onHover?(id: string | null): void;
  /** The tools' keys, for their tooltips: { open: "⌥ ⌘ 1", add: "A", find: "⌘ F" }. */
  keys?: Partial<Record<'open' | 'add' | 'find', string>>;
  /** The consumer's buttons at the rail's foot. */
  foot?: ReactNode;
  /** false: no lines of the rail's own; inside a context-menu provider the registry's menu for a layer answers. */
  menu?: false;
  /** Default messages.layers.rail. */
  label?: string;
  className?: string;
  ref?: Ref<HTMLDivElement>;
};

const unmapped = (key: string): LayerKind => ({ name: key, icon: LayersIcon, hue: 'group' });

/** What resting on a tile says beside its name: its kind or its group's count, then its marks. */
function tileSays(node: LayerNode, kind: LayerKind, words: LayersMessages): string {
  const inside = node.children ? countLayers(node.children) : 0;
  const parts = [node.children?.length ? words.groupOf(inside) : words.kindLayer(kind.name)];
  const m = node.marks ?? {};
  if (m.keyed) parts.push(words.marks.keyed);
  if (m.loading === 'waiting') parts.push(words.waiting);
  else if (m.loading !== undefined) parts.push(words.loadingShare(m.loading));
  if (m.failed !== undefined) parts.push(words.couldNotDraw(m.failed));
  if (node.hidden) parts.push(words.marks.hidden);
  if (node.locked) parts.push(words.marks.locked);
  return parts.join(', ');
}

type TileProps = {
  node: LayerNode;
  kind: LayerKind;
  words: LayersMessages;
  chosen: boolean;
  focused: boolean;
  lifted: boolean;
  setSize: number;
  posInSet: number;
  lines: readonly MenuEntry[] | false;
  onMenu(): void;
  /** It may be carried: the rail is reordered here, and the tile is not locked. */
  lifts: boolean;
  onLift(): void;
  style: CSSProperties;
  index: number;
  ref?: ((el: HTMLElement | null) => void) | undefined;
};

function RailTile(props: TileProps): JSX.Element {
  const { node, kind, words } = props;
  const self = useRef<HTMLDivElement | null>(null);
  const latest = useRef(props);
  latest.current = props;
  const owned = useOwnMenu(self, props.lines, 'layer', { name: node.name, before: () => latest.current.onMenu() });
  const hold = useLongPress((at) => owned.show(placeOf(at), at.target), {
    ...(props.lifts ? { onLift: () => latest.current.onLift() } : {}),
    // A tile that cannot be carried and has no menu, of its own or a provider's, has nothing to answer a hold with: the
    // hold is let go by.
    accept: (at) => latest.current.lifts || owned.opens('hold', at.target),
  });
  const inside = node.children ? countLayers(node.children) : 0;
  const m = node.marks ?? {};
  const said = tileSays(node, kind, words);
  const tile = h(
    'div',
    {
      ref: joinRefs<HTMLDivElement | null>(self, props.ref),
      role: 'option',
      className: 'pu-layersrail__tile',
      style: props.style,
      'data-index': props.index,
      'data-id': node.id,
      'data-layer-kind': node.kind,
      'data-pu-kind-hue': String(kind.hue),
      'data-chosen': props.chosen || undefined,
      'data-hidden': node.hidden || undefined,
      'data-locked': node.locked || undefined,
      'data-lifted': props.lifted || undefined,
      'aria-selected': props.chosen,
      'aria-setsize': props.setSize,
      'aria-posinset': props.posInSet,
      'aria-label': node.name,
      'aria-description': said,
      tabIndex: props.focused ? 0 : -1,
      ...owned.attributes,
      ...hold.handlers,
      onContextMenu: owned.handlers.onContextMenu,
      onKeyDown: owned.handlers.onKeyDown,
    },
    h('span', { className: 'pu-layersrail__inner', 'aria-hidden': true }, drawIcon(node.icon ?? kind.icon)),
    inside ? h('span', { className: 'pu-layersrail__count', 'data-pu-round': '', 'aria-hidden': true }, inside) : null,
    m.failed !== undefined
      ? h('span', { className: 'pu-layersrail__mark', 'data-mark': 'failed', 'data-pu-round': '', 'aria-hidden': true })
      : m.keyed
        ? h('span', { className: 'pu-layersrail__mark', 'data-mark': 'keyed', 'aria-hidden': true })
        : null,
    // Its share goes round its picture; while none is known, the spinner turns in the middle of it.
    m.loading !== undefined
      ? h('span', { className: 'pu-layersrail__waiting', 'aria-hidden': true }, m.loading === 'waiting' ? h(Spinner, { size: 'sm' }) : h(ProgressRing, { value: m.loading }))
      : null,
  );
  return h(Fragment, null, h(Tooltip, { label: node.name, more: said, side: 'end', kind: 'label', children: tile }), owned.menu);
}

export function LayersRail(props: LayersRailProps): JSX.Element {
  const { nodes, kinds, selected } = props;
  const words = useLayersMessages();
  const latest = useRef(props);
  latest.current = props;
  const index = useMemo(() => indexTree(nodes), [nodes]);
  const chosen = useMemo(() => new Set(selected), [selected]);
  // A group is ringed when it or a layer inside it is chosen.
  const ringed = (node: LayerNode): boolean => {
    if (chosen.has(node.id)) return true;
    for (const id of selected) for (let at = index.get(id)?.parent ?? null; at !== null; at = index.get(at)?.parent ?? null) if (at === node.id) return true;
    return false;
  };

  const [focusedOwn, setFocused] = useState<string | null>(null);
  const focusedAt = focusedOwn === null ? -1 : nodes.findIndex((n) => n.id === focusedOwn);
  const focusIndex = focusedAt >= 0 ? focusedAt : Math.max(0, nodes.findIndex((n) => ringed(n)));
  const [carried, setCarried] = useState<string | null>(null);
  // A tile a finger's hold has lifted: drawn lifted until the finger lifts or a carry begins.
  const [lifting, setLifting] = useState<string | null>(null);
  const lift = (id: string): void => {
    if (!latest.current.onMove || index.get(id)?.node.locked) return;
    setLifting(id);
    onceLifted(scroller.current?.ownerDocument.defaultView, () => setLifting(null));
  };
  const scroller = useRef<HTMLDivElement | null>(null);
  const list = useRef<HTMLDivElement | null>(null);
  const line = useRef<HTMLElement | null>(null);
  // The room between tiles is the scope's (1 px at a desk, 8 under a finger): read from the list as laid out.
  const [gap, setGap] = useState(0);
  useBrowserLayoutEffect(() => {
    const el = list.current;
    if (!el || typeof getComputedStyle !== 'function') return;
    const g = parseFloat(getComputedStyle(el).getPropertyValue('--pu-layersrail-gap')) || 0;
    if (g !== gap) setGap(g);
  });
  const carriedAt = carried === null ? -1 : nodes.findIndex((n) => n.id === carried);
  const vr = useVirtualRows({ count: nodes.length, scroller, list, gap, pinned: carriedAt >= 0 ? [focusIndex, carriedAt] : [focusIndex] });
  const hovered = useRef<string | null>(null);
  const hover = (id: string | null): void => {
    if (hovered.current === id) return;
    hovered.current = id;
    latest.current.onHover?.(id);
  };
  const shown = useMemo(() => {
    const ids = nodes.map((n) => n.id);
    return { ids, all: new Set(ids) };
  }, [nodes]);
  const settling = useSettling(list, '[role="option"]', shown, { say: (target) => hover(tileOf(target)) });

  const wantFocus = useRef(false);
  useBrowserLayoutEffect(() => {
    if (!wantFocus.current) return;
    wantFocus.current = false;
    vr.scrollToIndex(focusIndex, 'nearest');
    for (const el of Array.from(list.current?.querySelectorAll<HTMLElement>('[role="option"]') ?? [])) if (Number(el.dataset.index) === focusIndex) el.focus({ preventScroll: true });
  });
  const focusAt = (i: number): string | null => {
    const node = nodes[Math.max(0, Math.min(nodes.length - 1, i))];
    if (!node) return null;
    wantFocus.current = true;
    setFocused(node.id);
    hover(node.id);
    return node.id;
  };

  const commitMove = (id: string, to: number, gesture: string): void => {
    const onMove = latest.current.onMove;
    const from = nodes.findIndex((n) => n.id === id);
    // A locked layer is not moved from the rail, by a drag or by the keys: that needs the panel.
    if (!onMove || from < 0 || index.get(id)?.node.locked) return;
    const target = to >= nodes.length ? nodes[nodes.length - 1] : nodes[to];
    if (!target || target.id === id) return;
    const next = moveLayers(nodes, [id], { target: target.id, where: to >= nodes.length || to > from ? 'after' : 'before' });
    if (!next) return;
    const before = placesOf(index, [id]);
    const after = placesOf(indexTree(next), [id]);
    if (before[0]?.index === after[0]?.index) return;
    onMove({ value: after, from: before, gesture, label: words.move });
    const node = index.get(id)!.node;
    announce(words.movedTo(node.name, words.topLevel, (after[0]?.index ?? 0) + 1, nodes.length), scroller.current?.ownerDocument);
  };

  // A drag of a tile along the column; the line between tiles says where it lands.
  const pressed = useRef<{ pointerId: number; id: string | null; locked: boolean; clientY: number; top: number; left: number; to: number; pitch: number; scale: number } | null>(null);
  const swallowClick = useRef(false);
  const placeTo = (): void => {
    const p = pressed.current;
    const el = list.current;
    // The tile carried has left the rail: no line comes back.
    if (!p || !el || p.pitch <= 0 || !nodes.some((n) => n.id === p.id)) return;
    const box = el.getBoundingClientRect();
    const y = (p.clientY - box.top) / p.scale;
    p.to = Math.max(0, Math.min(nodes.length, Math.round(y / p.pitch)));
    const l = line.current;
    if (l) {
      l.hidden = false;
      l.style.top = `${p.to * p.pitch - gap / 2}px`;
    }
  };
  useBrowserLayoutEffect(() => {
    if (carried !== null && !nodes.some((n) => n.id === carried) && line.current) line.current.hidden = true;
  }, [nodes, carried]);
  const dragging = usePointerDrag<HTMLDivElement>({
    axis: 'y',
    afterHold: true,
    onStart: () => {
      const p = pressed.current;
      if (!p || p.id === null || p.locked || !latest.current.onMove) return false;
      settling.stop();
      const tile = list.current?.querySelector<HTMLElement>('[role="option"]');
      p.pitch = (tile?.offsetHeight ?? 0) + gap;
      setCarried(p.id);
      return true;
    },
    onMove: (at) => {
      const p = pressed.current;
      // The point of the release itself, or a move that never had its frame: no line was drawn there (as in Layers).
      if (!p || !isDragging(p.pointerId)) return;
      p.clientY = p.top + at.y * p.scale;
      placeTo();
    },
    onEnd: (at, moved) => {
      const p = pressed.current;
      if (moved && p && p.id !== null) {
        swallowClick.current = true;
        const from = nodes.findIndex((n) => n.id === p.id);
        const to = p.to > from ? p.to - 1 : p.to;
        if (to !== from) {
          settling.drop((id) => id === p.id, at.pointerType === 'touch' ? null : { clientX: p.left + at.x * p.scale, clientY: p.top + at.y * p.scale });
          commitMove(p.id, to, at.gesture);
        }
      }
      endCarry();
    },
    onCancel: () => endCarry(),
  });
  const bindDrag = dragging.ref;
  const listRef = useCallback(
    (el: HTMLDivElement | null) => {
      list.current = el;
      bindDrag(el);
    },
    [bindDrag],
  );
  const endCarry = (): void => {
    pressed.current = null;
    if (line.current) line.current.hidden = true;
    setCarried(null);
  };

  const tileOf = (target: EventTarget | null): string | null => (target as Element | null)?.closest?.<HTMLElement>('[role="option"]')?.dataset.id ?? null;
  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    if (event.defaultPrevented) return;
    settling.key(event);
    const at = focusIndex;
    const node = nodes[at];
    if (!node) return;
    const stop = (): void => {
      event.preventDefault();
      event.stopPropagation();
    };
    switch (event.key) {
      case 'ArrowDown':
      case 'ArrowUp': {
        stop();
        const by = event.key === 'ArrowDown' ? 1 : -1;
        if (event.altKey) {
          // One place, and one commit, a press: a held key's repeats move nothing more.
          if (!event.repeat) commitMove(node.id, at + by, nextGesture('key'));
          return;
        }
        const id = focusAt(at + by);
        if (id !== null) latest.current.onSelect(event.shiftKey ? [...selected.filter((x) => x !== id), id] : [id], event.shiftKey ? 'add' : 'replace');
        return;
      }
      case 'Home':
      case 'End': {
        stop();
        const id = focusAt(event.key === 'Home' ? 0 : nodes.length - 1);
        if (id !== null) latest.current.onSelect([id], 'replace');
        return;
      }
      case 'Enter':
        stop();
        latest.current.onSelect([node.id], 'replace');
        latest.current.onOpen();
        return;
    }
  };
  const onClick = (event: ReactMouseEvent<HTMLDivElement>): void => {
    if (swallowClick.current) {
      swallowClick.current = false;
      return;
    }
    const id = tileOf(event.target);
    if (id === null) return;
    setFocused(id);
    if (event.metaKey || event.ctrlKey) latest.current.onSelect(chosen.has(id) ? selected.filter((x) => x !== id) : [...selected, id], 'toggle');
    else if (event.shiftKey) latest.current.onSelect(chosen.has(id) ? [...selected] : [...selected, id], 'add');
    else latest.current.onSelect([id], 'replace');
  };
  // The tree's rule: a tile's menu acts on every chosen layer when the tile is one of them, else on that tile alone;
  // one act is one commit listing every layer it changes, each with its own state before (flagged).
  const ordered = useMemo(() => inTreeOrder(nodes, selected), [nodes, selected]);
  const flagAll = (key: 'hidden' | 'locked', ids: readonly string[]): void => {
    const send = key === 'hidden' ? latest.current.onHide : latest.current.onLock;
    if (!send || !ids.length) return;
    const { value, from, on } = flagged(ids, (id) => Boolean(index.get(id)?.node[key]));
    const label = key === 'hidden' ? (on ? words.hide : words.show) : on ? words.lock : words.unlock;
    send({ value, from, gesture: nextGesture('menu'), label });
  };
  const linesFor = (node: LayerNode): readonly MenuEntry[] | false => {
    if (props.menu === false) return false;
    const out: MenuEntry[] = [];
    const ids = chosen.has(node.id) ? ordered : [node.id];
    const all = (key: 'hidden' | 'locked'): boolean => ids.every((id) => Boolean(index.get(id)?.node[key]));
    if (props.onHide) out.push({ id: 'hide', label: all('hidden') ? words.show : words.hide, keys: '⇧ ⌘ H', onSelect: () => flagAll('hidden', ids) });
    if (props.onLock) out.push({ id: 'lock', label: all('locked') ? words.unlock : words.lock, keys: '⇧ ⌘ L', onSelect: () => flagAll('locked', ids) });
    return out;
  };

  const label = props.label ?? words.rail;
  const keys = props.keys ?? {};
  const inDock = useContext(DockRailContext);
  const openButton = props.openButton ?? !inDock;
  const tools = openButton || Boolean(props.onAdd) || Boolean(props.onFind);
  return h(
    'div',
    {
      ref: props.ref,
      role: 'region',
      'aria-label': label,
      className: cx('pu-layersrail', props.className),
      'data-dragging': carried !== null ? '' : undefined,
      onDoubleClick: (event: ReactMouseEvent<HTMLDivElement>) => {
        // The rail's own ground (not a tile, a tool or the foot's buttons): open the panel.
        if (!(event.target as Element).closest('button, [role="option"], .pu-layersrail__foot')) latest.current.onOpen();
      },
    },
    settling.before,
    tools ? h(
      'div',
      { className: 'pu-layersrail__tools', role: 'toolbar', 'aria-orientation': 'vertical', 'aria-label': label },
      openButton ? h(IconButton, { icon: PanelLeftIcon, label: words.openLayers, side: 'right', ...(keys.open ? { keys: keys.open } : {}), onClick: () => latest.current.onOpen() }) : null,
      props.onAdd ? h(IconButton, { icon: PlusIcon, label: words.addLayer, side: 'right', pressed: Boolean(props.adding), ...(keys.add ? { keys: keys.add } : {}), onClick: (event: ReactMouseEvent<HTMLButtonElement>) => latest.current.onAdd?.(event.currentTarget) }) : null,
      props.onFind ? h(IconButton, { icon: SearchIcon, label: words.find, side: 'right', ...(keys.find ? { keys: keys.find } : {}), onClick: () => latest.current.onFind?.() }) : null,
    ) : null,
    // Between the tools (the dock's button is one) and the tiles.
    tools || inDock ? h('i', { className: 'pu-layersrail__rule', 'aria-hidden': true }) : null,
    h(
      'div',
      { ref: scroller, className: 'pu-layersrail__scroller' },
      h(
        'div',
        {
          ref: listRef,
          role: 'listbox',
          'aria-label': words.layers,
          'aria-multiselectable': true,
          'aria-orientation': 'vertical',
          className: 'pu-layersrail__tiles',
          ...vr.listProps,
          onKeyDown,
          onClick,
          onFocus: (event: { target: EventTarget }) => {
            const id = tileOf(event.target);
            if (id !== null && id !== focusedOwn) setFocused(id);
          },
          onPointerDownCapture: (event: { target: EventTarget; clientY: number; button: number; pointerId: number }) => {
            const el = list.current;
            if (!el || event.button !== 0) return;
            const box = el.getBoundingClientRect();
            const id = tileOf(event.target);
            pressed.current = {
              pointerId: event.pointerId,
              id,
              locked: Boolean(id !== null && index.get(id)?.node.locked),
              clientY: event.clientY,
              top: box.top,
              left: box.left,
              to: -1,
              pitch: 0,
              scale: el.offsetHeight > 0 && box.height > 0 ? box.height / el.offsetHeight : 1,
            };
          },
          onPointerOver: (event: ReactPointerEvent) => settling.tell(event.target, event),
          onPointerLeave: (event: ReactPointerEvent) => settling.tell(null, event.pointerType === 'mouse' ? event : null),
        },
        vr.indices.map((i) => {
          const node = nodes[i]!;
          const { ref, style } = vr.rowProps(i);
          return h(RailTile, {
            key: node.id,
            node,
            kind: kinds[node.kind] ?? unmapped(node.kind),
            words,
            chosen: ringed(node),
            focused: i === focusIndex,
            lifted: carried === node.id || lifting === node.id,
            setSize: nodes.length,
            posInSet: i + 1,
            lines: linesFor(node),
            onMenu: () => {
              setLifting(null);
              setFocused(node.id);
              if (!chosen.has(node.id)) latest.current.onSelect([node.id], 'replace');
            },
            lifts: Boolean(props.onMove) && !node.locked,
            onLift: () => lift(node.id),
            style,
            index: i,
            ref,
          });
        }),
        h('i', { key: 'drop', ref: line, className: 'pu-layersrail__drop', hidden: true, 'aria-hidden': true }),
      ),
    ),
    props.foot ? h('div', { className: 'pu-layersrail__foot' }, props.foot) : null,
  );
}
