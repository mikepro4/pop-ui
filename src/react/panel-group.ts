'use client';
// Panels side by side (or one over another) around one part that takes the rest. Each Panel with a `dock` resizes by
// its edge, folds to a rail that still works, and goes back to rest on a double-click of its edge; the group folds
// them by its own room (dock-room.ts) and keeps a person's sizes and folds until the room crosses into another step.
//
// An edge sits in the gap between two surfaces. Dragged, it writes the panel's size to a CSS variable on the panel's
// slot at most once a frame (usePointerDrag joins the moves), the fill following in the same frame; React hears the
// start and the end. Released under 120 px the panel folds; Esc or a lost pointer puts the size back and calls
// nothing. The edge is a separator for the keyboard: arrows, Home, End, ↵ to fold and open.
import {
  createContext,
  createElement as h,
  isValidElement,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactElement,
  type ReactNode,
  type Ref,
} from 'react';
import { announce } from './announce.ts';
import { useOwnMenu } from './context-menu.ts';
import { densityAt } from './density.ts';
import { heldTo, lastStep, shapeAt, stepFor, type DockShape, type RoomOf } from './dock-room.ts';
import { DockSlotContext, type DockSlot } from './dock-slot.ts';
import { isRtl, watchSize } from './float.ts';
import { useFrameMessages, type FrameMessages } from './frame-messages.ts';
import { IconButton } from './icon-button.ts';
import type { MenuEntry } from './menu.ts';
import type { PanelDock, PanelProps } from './panel.ts';
import { cx, joinRefs, useBrowserLayoutEffect, warnOnce } from './parts.ts';
import { Tooltip } from './tooltip.ts';
import { usePointerDrag } from './use-pointer-drag.ts';
import { PanelBottomIcon, PanelLeftIcon, PanelRightIcon } from '../icons/icons.ts';

/** Each docked panel's size and fold, by its id. */
export type PanelLayout = Readonly<Record<string, { size: number; folded: boolean }>>;

/** person: an edge or a fold; room: the group folded by its size; restore: kept choices applied. */
export type LayoutWhy = 'person' | 'room' | 'restore';

export type PanelGroupProps = {
  /** row (default): start and end are the sides. column: start is the top, end the foot. */
  direction?: 'row' | 'column';
  children: ReactNode;
  layout?: PanelLayout;
  defaultLayout?: PanelLayout;
  onLayout?(layout: PanelLayout, why: LayoutWhy): void;
  /** Fold by room. Default true. */
  auto?: boolean;
  /** The least the Fill may be along the direction, its air included. Default 560 in a row, 344 in a column. */
  least?: number;
  /** Which panels fold first when room runs out. Default: start side first. */
  foldOrder?: readonly string[];
  /** Remember a person's sizes and folds on this device, under this name. */
  storageKey?: string;
  label?: string;
  className?: string;
  ref?: Ref<HTMLDivElement>;
};

/** Released under this many pixels, a panel folds. */
export const FOLDING_SIZE = 120;
/** Where a group's sizes and folds are kept on this device: under this prefix and its storageKey. */
export const STORE_PREFIX = 'pop-ui:panels:';
const LEAST = { row: 560, column: 344 } as const;
const KEY_STEP = 8;
const KEY_STEP_BIG = 40;

/** What the editor's shell tells the groups it holds: the foot's fold by width, the keys of each fold, and how to
 *  reach a panel's fold from outside. */
export type GroupLink = {
  /** The column group stands on its last step whatever its height (the shell is short of width too). */
  tight: boolean;
  /** Each panel's fold key, shown in its fold button's and its edge's tooltips. */
  keys: Readonly<Record<string, string>>;
  /** Every change of the folds and sizes a group draws. */
  shapes(layout: PanelLayout): void;
  /** A group registers how to fold each of its panels, so a key of the shell can. */
  folders: Map<string, (folded: boolean) => void>;
};

export const GroupLinkContext = createContext<GroupLink | null>(null);

type Docked = {
  id: string;
  dock: PanelDock;
  title: string;
  menu: readonly MenuEntry[] | false | undefined;
  element: ReactElement;
};

type Item = { kind: 'dock'; docked: Docked } | { kind: 'fill'; element: ReactElement } | { kind: 'other'; node: ReactNode };

/** Children flattened out of arrays, each element kept as it was given (Children.toArray would copy each one with a
 *  new key, and the fill would then render again with every render of the group). */
function flat(children: ReactNode, out: ReactNode[] = []): ReactNode[] {
  if (Array.isArray(children)) for (const child of children) flat(child, out);
  else if (children !== null && children !== undefined && typeof children !== 'boolean') out.push(children);
  return out;
}

/** The group's parts in order: each Panel with a dock, the fill, and anything else as it is. */
function scan(children: ReactNode): Item[] {
  return flat(children).map((child): Item => {
    if (isValidElement(child)) {
      if (child.type === Fill) return { kind: 'fill', element: child };
      const props = child.props as Partial<PanelProps> & { dock?: PanelDock; id?: string };
      if (props.dock && typeof props.id === 'string') {
        const title = typeof props.title === 'string' ? props.title : (props.label ?? props.id);
        return { kind: 'dock', docked: { id: props.id, dock: props.dock, title, menu: props.menu, element: child } };
      }
    }
    return { kind: 'other', node: child };
  });
}

function readStore(key: string): { step: number; layout: PanelLayout } | null {
  try {
    const text = typeof window === 'undefined' ? null : window.localStorage.getItem(STORE_PREFIX + key);
    if (!text) return null;
    const kept = JSON.parse(text) as { step?: unknown; layout?: unknown };
    if (typeof kept.step !== 'number' || !kept.layout || typeof kept.layout !== 'object') return null;
    const layout: Record<string, { size: number; folded: boolean }> = {};
    for (const [id, one] of Object.entries(kept.layout as Record<string, unknown>)) {
      const shape = one as { size?: unknown; folded?: unknown };
      if (typeof shape.size === 'number' && Number.isFinite(shape.size) && typeof shape.folded === 'boolean') layout[id] = { size: shape.size, folded: shape.folded };
    }
    return { step: kept.step, layout };
  } catch {
    // Storage refused, or what it held was not ours: no memory.
    return null;
  }
}

function writeStore(key: string, step: number, layout: PanelLayout): void {
  try {
    if (typeof window !== 'undefined') window.localStorage.setItem(STORE_PREFIX + key, JSON.stringify({ step, layout }));
  } catch {
    // Storage refused (a private window, a full disk): the choice lasts this visit only.
  }
}

function sameLayout(a: PanelLayout, b: PanelLayout): boolean {
  const ids = Object.keys(a);
  if (ids.length !== Object.keys(b).length) return false;
  return ids.every((id) => a[id]?.size === b[id]?.size && a[id]?.folded === b[id]?.folded);
}

export function PanelGroup(props: PanelGroupProps): JSX.Element {
  const { direction = 'row', children, layout: given, defaultLayout, onLayout, auto = true, least, foldOrder, storageKey, label, className } = props;
  const row = direction === 'row';
  const link = useContext(GroupLinkContext);
  const words = useFrameMessages();
  const root = useRef<HTMLDivElement | null>(null);
  const items = scan(children);
  const docks = items.flatMap((item) => (item.kind === 'dock' ? [item.docked] : []));
  if (items.filter((item) => item.kind === 'fill').length !== 1) warnOnce('a PanelGroup holds exactly one PanelGroup.Fill: the part that takes the rest.');

  // The room, from the panels' own numbers, in the order they fold.
  const metrics = useRef({ gap: 8, rail: 40 });
  const ordered = useMemo(() => {
    const byOrder = foldOrder ? [...foldOrder] : [];
    const rest = docks.map((d) => d.id).filter((id) => !byOrder.includes(id));
    const sides = [...rest.filter((id) => docks.find((d) => d.id === id)?.dock.side === 'start'), ...rest.filter((id) => docks.find((d) => d.id === id)?.dock.side !== 'start')];
    return [...byOrder.filter((id) => docks.some((d) => d.id === id)), ...sides];
  }, [docks.map((d) => d.id).join(' '), (foldOrder ?? []).join(' ')]);
  const room: RoomOf = {
    docks: ordered.map((id) => {
      const d = docks.find((x) => x.id === id)!.dock;
      return { id, min: d.min, max: d.max, rest: d.rest };
    }),
    gap: metrics.current.gap,
    least: least ?? LEAST[direction],
    rail: metrics.current.rail,
  };
  const roomRef = useRef(room);
  roomRef.current = room;

  const [step, setStep] = useState(0);
  const stepRef = useRef(0);
  const measured = useRef(false);
  const tight = !row && link?.tight === true;
  const tightRef = useRef(tight);
  tightRef.current = tight;
  const standing = tight ? Math.max(step, lastStep(room)) : step;
  const [own, setOwn] = useState<Record<string, DockShape>>(() => ({ ...(defaultLayout ?? {}) }));
  const ownRef = useRef(own);
  ownRef.current = own;

  // The shape each panel is drawn at: its dock's own size and fold, else the layout given, else the person's choice,
  // else what the room makes of it.
  const roomShape = shapeAt(room, standing);
  const shape: Record<string, DockShape> = {};
  for (const d of docks) {
    const from = given ? given[d.id] : own[d.id];
    const fallback = roomShape[d.id] ?? { size: d.dock.rest, folded: false };
    shape[d.id] = {
      size: heldTo(d.dock.size ?? from?.size ?? fallback.size, d.dock),
      folded: d.dock.folded ?? from?.folded ?? fallback.folded,
    };
  }
  const shapeRef = useRef(shape);
  shapeRef.current = shape;
  const latest = useRef({ onLayout, docks, storageKey, given });
  latest.current = { onLayout, docks, storageKey, given };

  /** A person's change of one panel: drawn, told once, kept. */
  const apply = useCallback((id: string, patch: Partial<DockShape>, say = false) => {
    const now = shapeRef.current;
    const was = now[id];
    const docked = latest.current.docks.find((d) => d.id === id);
    if (!was || !docked) return;
    const next: DockShape = { size: heldTo(patch.size ?? was.size, docked.dock), folded: patch.folded ?? was.folded };
    if (next.size === was.size && next.folded === was.folded) return;
    const layout: PanelLayout = { ...now, [id]: next };
    if (!latest.current.given) setOwn((o) => ({ ...o, [id]: next }));
    if (next.size !== was.size) docked.dock.onSize?.(next.size);
    if (next.folded !== was.folded) {
      docked.dock.onFold?.(next.folded);
      const doc = root.current?.ownerDocument;
      if (say) announce(next.folded ? words.folded(docked.title) : words.opened(docked.title), doc);
    }
    latest.current.onLayout?.(layout, 'person');
    if (latest.current.storageKey) writeStore(latest.current.storageKey, tightRef.current ? Math.max(stepRef.current, lastStep(roomRef.current)) : stepRef.current, layout);
  }, [words]);

  // The room crossing into another step: the room decides again (a person's choices were for the step they made them
  // on). The first measure only finds where the group stands. Declared before the measure, so it runs first.
  const seen = useRef<number | null>(null);
  const finding = useRef(false);
  useBrowserLayoutEffect(() => {
    const was = seen.current;
    seen.current = standing;
    if (was === null || was === standing || !measured.current) return;
    if (finding.current) {
      finding.current = false;
      return;
    }
    setOwn({});
    const fresh = shapeAt(roomRef.current, standing);
    const layout: PanelLayout = Object.fromEntries(latest.current.docks.map((d) => [d.id, { folded: fresh[d.id]?.folded ?? false, size: heldTo(fresh[d.id]?.size ?? d.dock.rest, d.dock) }]));
    latest.current.onLayout?.(layout, 'room');
  }, [standing]);

  // Its own box measured (offsetWidth and offsetHeight: as laid out, whatever scale it is drawn at), and state set only
  // when the step changes. A drag under way changes nothing of the group's own size, and is left to end first.
  useBrowserLayoutEffect(() => {
    const el = root.current;
    if (!el || !auto) return;
    const measure = (): void => {
      if (el.hasAttribute('data-dragging')) return;
      const length = row ? el.offsetWidth : el.offsetHeight;
      if (!length) return;
      const view = el.ownerDocument.defaultView;
      const style = view?.getComputedStyle?.(el);
      const gap = parseFloat((row ? style?.columnGap : style?.rowGap) ?? '') || 8;
      const rail = densityAt(el) === 'touch' ? 52 : 40;
      metrics.current = { gap, rail };
      const next = stepFor({ ...roomRef.current, gap, rail }, length);
      // The first measure moving the group off the step it was first drawn on is finding its place, not a crossing.
      if (!measured.current) finding.current = next !== stepRef.current;
      measured.current = true;
      if (next !== stepRef.current) {
        stepRef.current = next;
        setStep(next);
      }
    };
    measure();
    return watchSize([el], measure);
  }, [auto, row]);

  // Folds move only once the group has been drawn where its room put it: never while the page first lays it out.
  useEffect(() => {
    const el = root.current;
    const view = el?.ownerDocument.defaultView;
    if (!el || !view) return;
    const frame = view.requestAnimationFrame(() => el.setAttribute('data-moving', ''));
    return () => view.cancelAnimationFrame(frame);
  }, []);

  // Kept choices come back after the first paint, so the server's markup and the first render agree; only when the
  // group stands on the step they were made on.
  useEffect(() => {
    if (!storageKey) return;
    const kept = readStore(storageKey);
    // Where the group stands now, as measured (this runs before the render the measure asked for).
    const now = tightRef.current ? Math.max(stepRef.current, lastStep(roomRef.current)) : stepRef.current;
    if (!kept || kept.step !== now) return;
    const ids = new Set(latest.current.docks.map((d) => d.id));
    const layout = Object.fromEntries(Object.entries(kept.layout).filter(([id]) => ids.has(id)));
    if (!Object.keys(layout).length) return;
    if (!latest.current.given) setOwn((o) => ({ ...o, ...layout }));
    latest.current.onLayout?.({ ...shapeRef.current, ...layout }, 'restore');
  }, [storageKey]);

  // The shell hears every change of what is drawn, and may fold a panel by its key.
  const told = useRef<PanelLayout | null>(null);
  useEffect(() => {
    if (!link) return;
    if (told.current && sameLayout(told.current, shape)) return;
    told.current = shape;
    link.shapes(shape);
  });
  useBrowserLayoutEffect(() => {
    if (!link) return;
    const ids = docks.map((d) => d.id);
    for (const id of ids) link.folders.set(id, (folded) => apply(id, { folded }, true));
    return () => {
      for (const id of ids) link.folders.delete(id);
    };
  }, [link, apply, docks.map((d) => d.id).join(' ')]);

  const drawn = items.map((item) => {
    if (item.kind === 'fill') return item.element;
    if (item.kind === 'other') return item.node;
    const d = item.docked;
    return h(Dock, {
      key: d.id,
      docked: d,
      shape: shape[d.id]!,
      direction,
      words,
      keys: link?.keys[d.id],
      group: root,
      apply,
    });
  });

  return h(
    'div',
    {
      ref: joinRefs<HTMLDivElement | null>(root, props.ref),
      className: cx('pu-group', className),
      role: label ? 'group' : undefined,
      'aria-label': label,
      'data-direction': direction,
      'data-step': standing,
    },
    ...drawn,
  );
}

type DockProps = {
  docked: Docked;
  shape: DockShape;
  direction: 'row' | 'column';
  words: FrameMessages;
  keys: string | undefined;
  group: { current: HTMLDivElement | null };
  apply(id: string, patch: Partial<DockShape>, say?: boolean): void;
};

/** One docked panel: its slot (whose size the edge writes), the panel, its rail and its edge. */
function Dock(props: DockProps): JSX.Element {
  const { docked, shape, direction, words, keys, group, apply } = props;
  const { id, dock, title } = docked;
  const row = direction === 'row';
  const slot = useRef<HTMLDivElement | null>(null);
  const fold = (folded: boolean): void => apply(id, { folded }, true);
  const icon = !row ? PanelBottomIcon : dock.side === 'start' ? PanelLeftIcon : PanelRightIcon;

  // After a person folds or opens the panel with focus inside it, focus goes to the button that stands where the
  // other one was (the rail's first button, or the head's fold button): a second press on one spot undoes the first.
  const was = useRef(shape.folded);
  useBrowserLayoutEffect(() => {
    if (was.current === shape.folded) return;
    was.current = shape.folded;
    const el = slot.current;
    const at = el?.ownerDocument.activeElement;
    // Only focus that was inside the panel or its rail: a fold by room with focus elsewhere (or nowhere) moves
    // nothing, and the edge keeps the keyboard that folded the panel from it (the separator pattern).
    if (!el || !at || !el.contains(at) || at.closest('.pu-dock__edge')) return;
    const next = el.querySelector<HTMLElement>(shape.folded ? '.pu-dock__rail .pu-dock__toggle' : '.pu-panel__fold .pu-dock__toggle');
    next?.focus({ preventScroll: true });
  }, [shape.folded]);

  const foldButton = h(
    'span',
    { className: 'pu-panel__fold' },
    h(IconButton, { icon, label: words.fold(title), ...(keys ? { keys } : {}), side: 'bottom', className: 'pu-dock__toggle', onClick: () => fold(true) }),
  );
  const slotValue = useMemo<DockSlot>(() => ({ id, side: dock.side, direction, folded: shape.folded, foldButton }), [id, dock.side, direction, shape.folded, words, keys]);

  const railLines: readonly MenuEntry[] = Array.isArray(docked.menu) ? docked.menu : edgeLines(words, title, dock.rest, true, () => fold(false), () => apply(id, { size: dock.rest, folded: false }), keys);
  const railRef = useRef<HTMLDivElement | null>(null);
  const railMenu = useOwnMenu(railRef, railLines, 'panel', { name: title });
  const rail = h(
    'div',
    {
      ref: railRef,
      className: 'pu-dock__rail',
      inert: !shape.folded || undefined,
      'data-pu-surface': '',
      onContextMenu: railMenu.handlers.onContextMenu,
      onPointerDown: railMenu.handlers.onPointerDown,
      onPointerMove: railMenu.handlers.onPointerMove,
      onPointerUp: railMenu.handlers.onPointerUp,
      onPointerCancel: railMenu.handlers.onPointerCancel,
      onPointerLeave: railMenu.handlers.onPointerLeave,
    },
    h(IconButton, { icon, label: words.open(title), ...(keys ? { keys } : {}), side: 'bottom', className: 'pu-dock__toggle', onClick: () => fold(false) }),
    dock.rail ? h('div', { className: 'pu-dock__rail-body' }, dock.rail) : null,
  );

  const resizable = dock.min < dock.max;
  return h(
    DockSlotContext.Provider,
    { value: slotValue },
    h(
      'div',
      {
        ref: slot,
        className: 'pu-dock',
        'data-side': dock.side,
        'data-direction': direction,
        'data-folded': shape.folded || undefined,
        style: { '--pu-dock-size': shape.folded ? 'var(--pu-rail)' : `${shape.size}px` } as Record<string, string>,
      },
      h('div', { className: 'pu-dock__body', inert: shape.folded || undefined }, docked.element),
      rail,
      railMenu.menu,
      resizable ? h(Edge, { docked, shape, row, words, keys, slot, group, apply }) : null,
    ),
  );
}

/** The lines of an edge's own menu (and of a rail's, when its panel has none): fold or open, back to rest. */
function edgeLines(words: FrameMessages, title: string, rest: number, folded: boolean, toggle: () => void, toRest: () => void, keys: string | undefined): readonly MenuEntry[] {
  return [
    { id: folded ? 'open' : 'fold', label: folded ? words.open(title) : words.fold(title), ...(keys ? { keys } : {}), onSelect: toggle },
    { id: 'rest', label: words.toRest(rest), onSelect: toRest },
  ];
}

type EdgeProps = {
  docked: Docked;
  shape: DockShape;
  row: boolean;
  words: FrameMessages;
  keys: string | undefined;
  slot: { current: HTMLDivElement | null };
  group: { current: HTMLDivElement | null };
  apply(id: string, patch: Partial<DockShape>, say?: boolean): void;
};

/** The edge: a separator in the gap, dragged, double-clicked, keyed. */
function Edge(props: EdgeProps): JSX.Element {
  const { docked, shape, row, words, keys, slot, group, apply } = props;
  const { id, dock, title } = docked;
  const edge = useRef<HTMLDivElement | null>(null);
  const tag = useRef<HTMLSpanElement | null>(null);
  // What the slot showed when the drag began, put back on Esc; the drag's sign along its axis; the size it shows now.
  const drag = useRef<{ size: string; from: number; sign: number; now: number; folding: boolean; marked: Element[] } | null>(null);

  const show = (raw: number): void => {
    const s = drag.current;
    const el = slot.current;
    if (!s || !el) return;
    const folding = raw < FOLDING_SIZE;
    const size = heldTo(Math.round(raw), dock);
    s.now = folding ? -1 : size;
    if (folding !== s.folding) {
      s.folding = folding;
      if (folding) el.setAttribute('data-folding', '');
      else el.removeAttribute('data-folding');
    }
    el.style.setProperty('--pu-dock-size', folding ? 'var(--pu-rail)' : `${size}px`);
    if (tag.current) tag.current.textContent = folding ? words.foldTag : String(size);
  };

  const unmark = (): void => {
    const s = drag.current;
    if (!s) return;
    for (const el of s.marked) el.removeAttribute(el === el.ownerDocument.documentElement ? 'data-pu-gesture' : 'data-dragging');
    slot.current?.removeAttribute('data-folding');
    drag.current = null;
  };
  const putBack = (): void => {
    const s = drag.current;
    const el = slot.current;
    if (s && el) el.style.setProperty('--pu-dock-size', s.size);
    unmark();
  };

  const { ref: dragRef } = usePointerDrag<HTMLDivElement>({
    axis: row ? 'x' : 'y',
    onStart: () => {
      const el = slot.current;
      const at = edge.current;
      if (!el || !at) return false;
      const rtl = isRtl(at);
      const sign = row ? (dock.side === 'start' ? 1 : -1) * (rtl ? -1 : 1) : dock.side === 'start' ? 1 : -1;
      const marked: Element[] = [];
      const doc = el.ownerDocument;
      for (const target of [group.current, group.current?.closest('.pu-shell')]) {
        if (target && !target.hasAttribute('data-dragging')) {
          target.setAttribute('data-dragging', '');
          marked.push(target);
        }
      }
      if (!doc.documentElement.hasAttribute('data-pu-gesture')) {
        doc.documentElement.setAttribute('data-pu-gesture', row ? 'edge-col' : 'edge-row');
        marked.push(doc.documentElement);
      }
      drag.current = {
        size: el.style.getPropertyValue('--pu-dock-size'),
        // A folded panel's edge starts from the rail it stands at, so the panel follows the pointer out of it.
        from: shape.folded ? (row ? el.offsetWidth : el.offsetHeight) : shape.size,
        sign,
        now: shape.folded ? -1 : shape.size,
        folding: false,
        marked,
      };
      return true;
    },
    onMove: (at) => {
      const s = drag.current;
      if (!s) return;
      show(s.from + (row ? at.dx : at.dy) * s.sign);
      // The tag stands at the pointer, along the edge.
      if (tag.current) tag.current.style.setProperty(row ? 'top' : 'left', `${Math.round(row ? at.y : at.x)}px`);
    },
    onEnd: (_at, moved) => {
      const s = drag.current;
      if (!s || !moved) {
        unmark();
        return;
      }
      const folding = s.now < 0;
      const changed = folding ? !shape.folded : shape.folded || s.now !== shape.size;
      if (!changed) {
        putBack();
        return;
      }
      unmark();
      apply(id, folding ? { folded: true } : { size: s.now, folded: false });
    },
    onCancel: () => putBack(),
  });

  // Unmounted in the middle of a drag: the marks it left on the page go with it.
  useEffect(() => () => unmark(), []);

  const lines = edgeLines(words, title, dock.rest, shape.folded, () => apply(id, { folded: !shape.folded }, true), () => apply(id, { size: dock.rest, folded: false }), keys);
  const menu = useOwnMenu(edge, lines, 'edge', { name: title });

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    menu.handlers.onKeyDown(event);
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    const rtl = isRtl(event.currentTarget);
    const by = event.shiftKey ? KEY_STEP_BIG : KEY_STEP;
    // Toward the panel's own side is narrower; away from it, wider.
    let grow = 0;
    if (row && (event.key === 'ArrowRight' || event.key === 'ArrowLeft')) {
      const right = event.key === 'ArrowRight' ? 1 : -1;
      grow = right * (dock.side === 'start' ? 1 : -1) * (rtl ? -1 : 1);
    } else if (!row && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
      const up = event.key === 'ArrowUp' ? 1 : -1;
      grow = up * (dock.side === 'end' ? 1 : -1);
    }
    if (grow !== 0) {
      event.preventDefault();
      if (!shape.folded) apply(id, { size: shape.size + grow * by });
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      apply(id, { size: event.key === 'Home' ? dock.min : dock.max, folded: false });
    } else if (event.key === 'Enter') {
      event.preventDefault();
      apply(id, { folded: !shape.folded }, true);
    }
  };

  const said = shape.folded ? words.folded(title) : words.pixels(shape.size);
  const element = h(
    'div',
    {
      ref: joinRefs<HTMLDivElement | null>(edge, dragRef),
      className: 'pu-dock__edge',
      role: 'separator',
      tabIndex: 0,
      'aria-orientation': row ? 'vertical' : 'horizontal',
      'aria-label': row ? words.widthOf(title) : words.heightOf(title),
      'aria-controls': id,
      'aria-valuenow': shape.folded ? dock.min : shape.size,
      'aria-valuemin': dock.min,
      'aria-valuemax': dock.max,
      'aria-valuetext': said,
      onKeyDown,
      onDoubleClick: () => apply(id, { size: dock.rest, folded: false }),
      onContextMenu: menu.handlers.onContextMenu,
      onPointerDown: menu.handlers.onPointerDown,
      onPointerUp: menu.handlers.onPointerUp,
      onPointerCancel: menu.handlers.onPointerCancel,
      onPointerLeave: menu.handlers.onPointerLeave,
    },
    h('span', { ref: tag, className: 'pu-dock__tag', 'aria-hidden': true }),
  );
  return h(
    'div',
    { className: 'pu-dock__edge-at' },
    h(Tooltip, {
      label: title,
      more: [shape.folded ? words.folded(title) : words.pixels(shape.size), words.edgeHint(dock.rest), { words: shape.folded ? words.open(title) : words.fold(title), ...(keys ? { keys } : {}) }],
      side: row ? (dock.side === 'start' ? 'end' : 'start') : 'top',
      kind: 'label',
      children: element,
    }),
    menu.menu,
  );
}

/** The part that takes the rest: the picture. */
function Fill(props: { children: ReactNode; label?: string; className?: string }): JSX.Element {
  return h('div', { className: cx('pu-group__fill', props.className), role: props.label ? 'region' : undefined, 'aria-label': props.label }, props.children);
}

PanelGroup.Fill = Fill;

