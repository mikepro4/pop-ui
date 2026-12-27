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
  Fragment,
  createElement as h,
  isValidElement,
  memo,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type ReactElement,
  type ReactNode,
  type Ref,
} from 'react';
import { announce } from './announce.ts';
import { askedLayoutOf, useAsked } from './asked.ts';
import { densityAt } from './density.ts';
import { heldTo, lastStep, shapeAt, stepFor, type DockShape, type RoomOf } from './dock-room.ts';
import { DockRailContext, DockRegisterContext, DockSlotContext, PANEL_MENU, type DockInfo, type DockSlot } from './dock-slot.ts';
import { isRtl, watchSize } from './float.ts';
import { useFrameMessages, type FrameMessages } from './frame-messages.ts';
import { IconButton } from './icon-button.ts';
import type { MenuEntry } from './menu.ts';
import type { PanelDock, PanelProps } from './panel.ts';
import { neverTheBrowsers, typedFieldAt, useHostedMenu } from './menu-host.ts';
import { useOutOfSight } from './out-of-sight.ts';
import { cx, joinRefs, useBrowserLayoutEffect, warnOnce } from './parts.ts';
import { sameFields } from './same.ts';
import { Tooltip } from './tooltip.ts';
import { usePointerDrag, type DragEngineOptions } from './use-pointer-drag.ts';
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
  autoFold?: boolean;
  /** The least the Fill may be along the direction, its air included. Default 560 in a row, 344 in a column. */
  minFill?: number;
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
  /** A group registers each of its panels, so a key of the shell can fold it: what it was asked to be last, and the way
   *  to ask. */
  folders: Map<string, { asked(): DockShape; fold(folded: boolean): void }>;
  /** Which panels a group holds, said whenever that changes (a wrapped panel is known once it has registered). */
  report(direction: 'row' | 'column', docks: readonly DockInfo[]): void;
};

export const GroupLinkContext = createContext<GroupLink | null>(null);

/** The fill, or a region: anything else the group holds, docked when it carries a dock (a Panel with `dock`, a
 *  PanelGroup.Dock) or when a Panel with a dock inside it, at any depth, registers. */
type Item = { kind: 'fill'; element: ReactElement } | { kind: 'region'; key: string; hint: DockInfo | null; node: ReactNode };

/** Children flattened out of arrays, each element kept as it was given (Children.toArray would copy each one with a
 *  new key, and the fill would then render again with every render of the group). */
function flat(children: ReactNode, out: ReactNode[] = []): ReactNode[] {
  if (Array.isArray(children)) for (const child of children) flat(child, out);
  else if (children !== null && children !== undefined && typeof children !== 'boolean') out.push(children);
  return out;
}

/** What an element says of its dock by its own props (a Panel, a PanelGroup.Dock): known before anything mounts, so a
 *  server draws it as the browser will. */
export function dockHint(node: ReactNode): DockInfo | null {
  if (!isValidElement(node)) return null;
  const props = node.props as Partial<PanelProps> & { dock?: PanelDock; id?: string };
  if (!props.dock || typeof props.id !== 'string') return null;
  const title = typeof props.title === 'string' ? props.title : (props.label ?? props.id);
  const menuProp = (node.type as { [PANEL_MENU]?: string })[PANEL_MENU] ?? 'menu';
  return { id: props.id, dock: props.dock, title, menu: (props as Record<string, unknown>)[menuProp] as DockInfo['menu'] };
}

/** The group's parts in order: the fill, and the regions. */
function scan(children: ReactNode): Item[] {
  return flat(children).map((child, index): Item => {
    if (isValidElement(child) && child.type === PanelGroupFill) return { kind: 'fill', element: child };
    const key = isValidElement(child) && child.key !== null ? `k${child.key}` : `i${index}`;
    return { kind: 'region', key, hint: dockHint(child), node: child };
  });
}

/** A number read from the page: what it says, even 0; `fallback` only when it says nothing. */
function pixels(text: string | undefined, fallback: number): number {
  const n = parseFloat(text ?? '');
  return Number.isFinite(n) ? n : fallback;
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

/** One docked panel as it was. (Its callbacks are the group's to ask for, which has the last ones.) */
const kept = (): boolean => true;
const sameInfo = (a: DockInfo | null, b: DockInfo | null): boolean => a === b || (a !== null && b !== null && sameFields(a, b, { dock: (x: PanelDock, y: PanelDock) => sameFields(x, y, { onSize: kept, onFold: kept }) }));

function sameLayout(a: PanelLayout, b: PanelLayout): boolean {
  const ids = Object.keys(a);
  if (ids.length !== Object.keys(b).length) return false;
  return ids.every((id) => a[id]?.size === b[id]?.size && a[id]?.folded === b[id]?.folded);
}

export function PanelGroup(props: PanelGroupProps): JSX.Element {
  const { direction = 'row', children, layout: given, defaultLayout, onLayout, autoFold: auto = true, minFill: least, foldOrder, storageKey, label, className } = props;
  const row = direction === 'row';
  const link = useContext(GroupLinkContext);
  const words = useFrameMessages();
  const root = useRef<HTMLDivElement | null>(null);
  const items = scan(children);
  // Each warning reads the mode at its call (see developing()), so a production bundle leaves its sentence out.
  try {
    if (process.env.NODE_ENV !== 'production' && items.filter((item) => item.kind === 'fill').length !== 1)
      warnOnce('a PanelGroup holds exactly one PanelGroup.Fill: the part that takes the rest.');
  } catch {}
  // What a Panel inside a region said of itself, by the region's key; and the way each region hears it (one function
  // a region, so a Panel's effect does not run again with each render of the group).
  const [registered, setRegistered] = useState<Readonly<Record<string, DockInfo>>>({});
  const registers = useRef(new Map<string, (info: DockInfo | null) => void>()).current;
  const registerFor = (key: string): ((info: DockInfo | null) => void) => {
    let fn = registers.get(key);
    if (!fn) {
      fn = (info) => {
        // Known only once it registers, after the first render: a server drew the region as it is (loose), and the page
        // moves when the browser takes over.
        try {
          if (info && process.env.NODE_ENV !== 'production')
            warnOnce(
              `the Panel "${info.id}" is docked in a PanelGroup from inside another component, so it is known only once it has rendered. If the page is rendered on a server, wrap that component in a PanelGroupDock (PanelGroup.Dock) with the same id and dock, so the server draws it docked too and nothing moves as the page starts.`,
            );
        } catch {}
        setRegistered((now) => {
          const was = now[key];
          if (info === null) {
            if (!was) return now;
            const { [key]: _gone, ...rest } = now;
            return rest;
          }
          if (sameInfo(was ?? null, info)) return now;
          return { ...now, [key]: info };
        });
      };
      registers.set(key, fn);
    }
    return fn;
  };
  const regions = items.flatMap((item) => (item.kind === 'region' ? [{ key: item.key, info: item.hint ?? registered[item.key] ?? null }] : []));
  const docks = regions.flatMap((r) => (r.info ? [r.info] : []));
  const docksKey = docks.map((d) => `${d.id}:${d.title}:${d.dock.side}:${d.dock.min}:${d.dock.rest}:${d.dock.max}`).join(' ');
  const docksKeyRef = useRef(docksKey);
  docksKeyRef.current = docksKey;
  const measuredFor = useRef<string | null>(null);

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
  /** The shapes a person asked for last, else those drawn. */
  const asked = useAsked<PanelLayout>(shape, askedLayoutOf);
  const latest = useRef({ onLayout, docks, storageKey, given });
  latest.current = { onLayout, docks, storageKey, given };

  /** A person's change of one panel, from what was asked for last: drawn, told once, kept. */
  const apply = useCallback<Apply>((id, change, say = false) => {
    // A panel that joined while an edge was held (the measure waits for the release) takes its kept shape first.
    const now = { ...asked.now(), ...restore.current() };
    const was = now[id];
    const docked = latest.current.docks.find((d) => d.id === id);
    if (!was || !docked) return;
    const patch = typeof change === 'function' ? change(was) : change;
    const next: DockShape = { size: heldTo(patch.size ?? was.size, docked.dock), folded: patch.folded ?? was.folded };
    if (next.size === was.size && next.folded === was.folded) return;
    const layout: PanelLayout = { ...now, [id]: next };
    asked.ask(layout);
    if (!latest.current.given) setOwn((o) => ({ ...o, [id]: next }));
    if (next.size !== was.size) docked.dock.onSize?.(next.size);
    if (next.folded !== was.folded) {
      docked.dock.onFold?.(next.folded);
      const doc = root.current?.ownerDocument;
      if (say) announce(next.folded ? words.folded(docked.title) : words.opened(docked.title), doc);
    }
    latest.current.onLayout?.(layout, 'person');
    const key = latest.current.storageKey;
    if (key) {
      // What is kept for a panel not in the group now (one still to come, one gone with the shell's bar form) stays,
      // when it was kept on this step.
      const step = tightRef.current ? Math.max(stepRef.current, lastStep(roomRef.current)) : stepRef.current;
      // and a panel whose kept shape has not been applied yet writes nothing over it.
      const kept = readStore(key);
      const base: PanelLayout = kept && kept.step === step ? kept.layout : {};
      const ours = Object.fromEntries(Object.entries(layout).filter(([one]) => joined.current.has(one) || !(one in base)));
      writeStore(key, step, { ...base, ...ours });
    }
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
      const gap = pixels(row ? style?.columnGap : style?.rowGap, 8);
      const rail = densityAt(el) === 'touch' ? 52 : 40;
      metrics.current = { gap, rail };
      const next = stepFor({ ...roomRef.current, gap, rail }, length);
      // The first measure, and the first after a panel came or went (a wrapped one registering), moving the group off
      // its step is finding its place, not a crossing of the room.
      if (!measured.current || measuredFor.current !== docksKeyRef.current) finding.current = next !== stepRef.current;
      measuredFor.current = docksKeyRef.current;
      measured.current = true;
      if (next !== stepRef.current) {
        stepRef.current = next;
        setStep(next);
      }
      restore.current();
    };
    measure();
    return watchSize([el], measure);
  }, [auto, row, docksKey]);

  // Folds move only once the group has been drawn where its room put it: never while the page first lays it out.
  useEffect(() => {
    const el = root.current;
    const view = el?.ownerDocument.defaultView;
    if (!el || !view) return;
    const frame = view.requestAnimationFrame(() => el.setAttribute('data-moving', ''));
    return () => view.cancelAnimationFrame(frame);
  }, []);

  // Kept choices come back after the first paint, so the server's markup and the first render agree; only once the
  // group has measured where it stands (a box not laid out yet says nothing), and only on the step they were made on.
  // Each panel's comes back when it joins the group, however late (a wrapped one registering once its data has
  // loaded), and again each time it joins anew (a start panel back in the row from the shell's bar form). Nothing waits
  // for a panel that never comes: no timer, nothing kept but the ids that have joined.
  const painted = useRef(false);
  const joined = useRef(new Set<string>());
  const restore = useRef((): PanelLayout => ({}));
  restore.current = () => {
    if (!painted.current || (auto && !measured.current)) return {};
    const ids = latest.current.docks.map((d) => d.id);
    const fresh = ids.filter((id) => !joined.current.has(id));
    joined.current = new Set(ids);
    const key = latest.current.storageKey;
    if (!fresh.length || !key) return {};
    const kept = readStore(key);
    const now = tightRef.current ? Math.max(stepRef.current, lastStep(roomRef.current)) : stepRef.current;
    if (!kept || kept.step !== now) return {};
    const layout = Object.fromEntries(Object.entries(kept.layout).filter(([id]) => fresh.includes(id)));
    if (!Object.keys(layout).length) return {};
    if (!latest.current.given) setOwn((o) => ({ ...o, ...layout }));
    latest.current.onLayout?.({ ...asked.now(), ...layout }, 'restore');
    return layout;
  };
  useEffect(() => {
    // A new name: every panel's kept choice is read from it.
    painted.current = true;
    joined.current = new Set();
    restore.current();
  }, [storageKey]);
  // A panel that joins without a measure (a group that does not fold by room) is heard here.
  useBrowserLayoutEffect(() => {
    if (!auto) restore.current();
  }, [auto, docksKey]);

  // The shell hears which panels the group holds (a wrapped one once it has registered).
  useBrowserLayoutEffect(() => {
    link?.report(direction, latest.current.docks);
  }, [link, direction, docksKey]);

  // A region that is neither a docked panel nor a PanelGroup.Dock is drawn as it is, its own size: said in development,
  // for a region that has drawn something that is not a panel (one still empty may yet draw its panel, late).
  useEffect(() => {
    const timer = setTimeout(() => {
      const loose = root.current?.querySelectorAll(':scope > .pu-dock[data-loose] > .pu-dock__body') ?? [];
      try {
        if (process.env.NODE_ENV !== 'production' && Array.from(loose).some((body) => body.childNodes.length > 0))
          warnOnce('a PanelGroup holds a child that is neither a Panel with a dock (registered, at any depth), a PanelGroup.Dock, nor the PanelGroup.Fill: it is drawn as it is.');
      } catch {}
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  // The shell hears every change of what is drawn before it is painted, so its bar is drawn with its panels; and may fold
  // a panel by its key.
  const told = useRef<PanelLayout | null>(null);
  useBrowserLayoutEffect(() => {
    if (!link) return;
    if (told.current && sameLayout(told.current, shape)) return;
    told.current = shape;
    link.shapes(shape);
  });
  useBrowserLayoutEffect(() => {
    if (!link) return;
    const ids = docks.map((d) => d.id);
    for (const id of ids) link.folders.set(id, { asked: () => asked.now()[id]!, fold: (folded) => apply(id, { folded }, true) });
    return () => {
      for (const id of ids) link.folders.delete(id);
    };
  }, [link, apply, docks.map((d) => d.id).join(' ')]);

  const drawn = items.map((item) => {
    if (item.kind === 'fill') return item.element;
    const info = item.hint ?? registered[item.key] ?? null;
    return h(Dock, {
      key: item.key,
      info,
      node: item.node,
      register: item.hint ? null : registerFor(item.key),
      shape: info ? (shape[info.id] ?? { size: info.dock.rest, folded: false }) : { size: 0, folded: false },
      direction,
      words,
      keys: info ? link?.keys[info.id] : undefined,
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

/** Asks for a change of one panel; as a function, of what it was asked to be last. */
type Apply = (id: string, change: Partial<DockShape> | ((was: DockShape) => Partial<DockShape>), say?: boolean) => void;

type DockProps = {
  info: DockInfo | null;
  node: ReactNode;
  register: ((info: DockInfo | null) => void) | null;
  shape: DockShape;
  direction: 'row' | 'column';
  words: FrameMessages;
  keys: string | undefined;
  group: { current: HTMLDivElement | null };
  apply: Apply;
};

const LOOSE: DockInfo = { id: '', title: '', dock: { side: 'start', min: 0, max: 0, rest: 0 } };
const sameDock = (was: DockProps, now: DockProps): boolean => sameFields(was, now, { info: sameInfo, shape: sameFields });

/** One region: a docked panel's slot (whose size the edge writes), the panel, its rail and its edge; or, while nothing
 *  in it has said it is a docked panel, the same elements holding it as it is (so it is not mounted again when it
 *  registers). Of the panel and its rail one is seen: the other is drawn after it (out-of-sight.ts). */
const Dock = memo(function Dock(props: DockProps): JSX.Element {
  const { info, node, register, shape, direction, words, keys, group, apply } = props;
  const docked = info ?? LOOSE;
  const { id, dock, title } = docked;
  const loose = info === null;
  const row = direction === 'row';
  const slot = useRef<HTMLDivElement | null>(null);
  const fold = useCallback((folded: boolean): void => apply(id, { folded }, true), [apply, id]);
  const away = useOutOfSight(dock.rail, !shape.folded);
  const icon = !row ? PanelBottomIcon : dock.side === 'start' ? PanelLeftIcon : PanelRightIcon;

  // After a person folds or opens the panel with focus inside it, focus goes to the button that stands where the
  // other one was (the rail's first button, or the head's fold button): a second press on one spot undoes the first.
  const was = useRef(shape.folded);
  useBrowserLayoutEffect(() => {
    if (was.current === shape.folded) return;
    was.current = shape.folded;
    const el = slot.current;
    const at = el?.ownerDocument.activeElement;
    // Only focus that was in what has just gone (the panel, or its rail): a fold by room with focus elsewhere (or
    // nowhere) moves nothing, the edge keeps the keyboard that folded the panel from it (the separator pattern), and
    // what has just come keeps the keyboard it took by the same act (a find opened with its panel, from the rail).
    if (!el || !at || !el.contains(at) || at.closest('.pu-dock__edge') || !at.closest(shape.folded ? '.pu-dock__body' : '.pu-dock__rail')) return;
    const next = el.querySelector<HTMLElement>(shape.folded ? '.pu-dock__rail .pu-dock__toggle' : '.pu-panel__fold .pu-dock__toggle');
    next?.focus({ preventScroll: true });
  }, [shape.folded]);

  // A region stands at its own size at once as it comes: with the group, or into one that stands already; docked from its
  // first drawing, or once its panel has said it is (a wrapped one registering, however late). What the room and a kept
  // choice make of it in that turn is where it begins, not a fold to be seen: no transition for two frames.
  useBrowserLayoutEffect(() => {
    const el = slot.current;
    const view = el?.ownerDocument.defaultView;
    if (loose || !el || !view) return;
    el.setAttribute('data-arriving', '');
    let frame = view.requestAnimationFrame(() => {
      frame = view.requestAnimationFrame(() => el.removeAttribute('data-arriving'));
    });
    return () => {
      view.cancelAnimationFrame(frame);
      el.removeAttribute('data-arriving');
    };
  }, [loose]);

  const [foldButton, openButton] = useMemo(() => {
    const button = (folded: boolean): JSX.Element =>
      h(IconButton, { icon, label: folded ? words.fold(title) : words.open(title), ...(keys ? { keys } : {}), side: 'bottom', className: 'pu-dock__toggle', onClick: () => fold(folded) });
    return [h('span', { className: 'pu-panel__fold' }, button(true)), button(false)];
  }, [icon, words, title, keys, fold]);
  const slotValue = useMemo<DockSlot>(() => ({ id, side: dock.side, direction, folded: shape.folded, foldButton }), [id, dock.side, direction, shape.folded, foldButton]);

  // The rail's menu (the panel's own, or fold and rest) is given to a context-menu provider when there is one; with
  // none, a right click on the rail is for what is round the group, and never opens the browser's.
  const railLines: readonly MenuEntry[] = loose ? [] : Array.isArray(docked.menu) && docked.menu.length ? docked.menu : edgeLines(words, title, dock.rest, true, () => fold(false), () => apply(id, { size: dock.rest, folded: false }), keys);
  const railRef = useRef<HTMLDivElement | null>(null);
  const railHost = useHostedMenu(railRef, railLines, 'panel', title);
  const rail = h(
    'div',
    {
      ref: railRef,
      className: 'pu-dock__rail',
      inert: !shape.folded || undefined,
      'data-pu-surface': '',
      onFocus: away.onFocus,
      onBlur: away.onBlur,
      onContextMenu: (event: ReactMouseEvent<HTMLElement>) => {
        if (!railHost && !typedFieldAt(event.target as Element)) neverTheBrowsers(event, true);
      },
    },
    openButton,
    away.drawn ? h('div', { className: 'pu-dock__rail-body' }, h(DockRailContext.Provider, { value: true }, away.drawn)) : null,
  );

  const resizable = dock.min < dock.max;
  return h(
    DockRegisterContext.Provider,
    { value: register },
    h(
      DockSlotContext.Provider,
      { value: loose ? null : slotValue },
      h(
        'div',
        {
          ref: slot,
          className: 'pu-dock',
          'data-loose': loose || undefined,
          'data-side': loose ? undefined : dock.side,
          'data-direction': direction,
          'data-folded': (!loose && shape.folded) || undefined,
          style: loose ? undefined : ({ '--pu-dock-size': shape.folded ? 'var(--pu-rail)' : `${shape.size}px`, '--pu-dock-open': `${shape.size}px` } as Record<string, string>),
        },
        h('div', { className: 'pu-dock__body', inert: (!loose && shape.folded) || undefined }, node),
        loose ? null : rail,
        !loose && resizable ? h(Edge, { id, title, side: dock.side, min: dock.min, max: dock.max, rest: dock.rest, ...shape, row, words, keys, slot, group, apply }) : null,
      ),
    ),
  );
}, sameDock);

/** The lines of an edge's own menu (and of a rail's, when its panel has none): fold or open, back to rest. */
function edgeLines(words: FrameMessages, title: string, rest: number, folded: boolean, toggle: () => void, toRest: () => void, keys: string | undefined): readonly MenuEntry[] {
  return [
    { id: folded ? 'open' : 'fold', label: folded ? words.open(title) : words.fold(title), ...(keys ? { keys } : {}), onSelect: toggle },
    { id: 'rest', label: words.toRest(rest), onSelect: toRest },
  ];
}

type EdgeProps = DockShape & {
  id: string;
  title: string;
  side: 'start' | 'end';
  min: number;
  max: number;
  rest: number;
  row: boolean;
  words: FrameMessages;
  keys: string | undefined;
  slot: { current: HTMLDivElement | null };
  group: { current: HTMLDivElement | null };
  apply: Apply;
};

/**
 * The edge: a separator in the gap, dragged, double-clicked, keyed. Its menu (fold or open, back to rest) and the rail's
 * are given to a context-menu provider when there is one. Without one, an edge or a rail has no menu (a right click is
 * for what is round the group) and still keeps the browser's away, by decision: what it would hold is one gesture away
 * (the fold button, ↵ on the edge and a double click do the same things), and the browser's own menu has nothing for
 * an edge.
 */
const Edge = memo(function Edge(props: EdgeProps): JSX.Element {
  const { id, title, side, min, max, rest, size, folded, row, words, keys, slot, group, apply } = props;
  const [dock, shape] = [{ side, min, max, rest }, { size, folded }];
  const edge = useRef<HTMLDivElement | null>(null);
  const tag = useRef<HTMLSpanElement | null>(null);
  // What the slot showed when the drag began, put back on Esc; its size open then, put back however it ends (what is kept is
  // written by the group); the drag's sign along its axis; the size it shows now.
  const drag = useRef<{ size: string; open: string; from: number; sign: number; now: number; folding: boolean; marked: Element[] } | null>(null);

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
    // Under the rail's size what it holds stays as it was seen last.
    if (!folding) el.style.setProperty('--pu-dock-open', `${size}px`);
    if (tag.current) tag.current.textContent = folding ? words.foldTag : String(size);
  };

  const unmark = (): void => {
    const s = drag.current;
    if (!s) return;
    for (const el of s.marked) el.removeAttribute(el === el.ownerDocument.documentElement ? 'data-pu-gesture' : 'data-dragging');
    slot.current?.removeAttribute('data-folding');
    slot.current?.style.setProperty('--pu-dock-open', s.open);
    drag.current = null;
  };
  const putBack = (): void => {
    const s = drag.current;
    const el = slot.current;
    if (s && el) el.style.setProperty('--pu-dock-size', s.size);
    unmark();
  };

  const resizing: DragEngineOptions = {
    // An edge has one axis: a drag on it resizes along that axis however it starts (a press that sets off more down
    // than across still drags), so no lock to the axis at the start.
    axis: 'both',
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
        open: el.style.getPropertyValue('--pu-dock-open'),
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
    // However it ends, the group hears it (a patch of nothing changes nothing), so a panel that joined while the edge
    // was held takes its kept shape then.
    onEnd: (_at, moved) => {
      const s = drag.current;
      if (!s || !moved) {
        unmark();
        apply(id, {});
        return;
      }
      const folding = s.now < 0;
      const changed = folding ? !shape.folded : shape.folded || s.now !== shape.size;
      if (!changed) {
        putBack();
        apply(id, {});
        return;
      }
      unmark();
      apply(id, folding ? { folded: true } : { size: s.now, folded: false });
    },
    onCancel: () => {
      putBack();
      apply(id, {});
    },
    // The same for a press that came to nothing: a hold that opened its menu resizes nothing as the finger goes on.
    onLapse: () => apply(id, {}),
  };
  const { ref: dragRef } = usePointerDrag<HTMLDivElement>(resizing);

  // Unmounted in the middle of a drag: the marks it left on the page go with it.
  useEffect(() => () => unmark(), []);

  const lines = edgeLines(words, title, dock.rest, shape.folded, () => apply(id, { folded: !shape.folded }, true), () => apply(id, { size: dock.rest, folded: false }), keys);
  // Its menu (fold or open, back to rest) is given to a context-menu provider when there is one; with none it has none,
  // and never the browser's: the fold button and a double-click do the same.
  const host = useHostedMenu(edge, lines, 'edge', title);

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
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
      // Held, it is one press.
      if (!event.repeat) apply(id, (was) => ({ folded: !was.folded }), true);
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
      onContextMenu: (event: ReactMouseEvent<HTMLElement>) => {
        if (!host) neverTheBrowsers(event, true);
      },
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
  );
});

/** The part that takes the rest: the picture. */
export function PanelGroupFill(props: { children: ReactNode; label?: string; className?: string }): JSX.Element {
  return h('div', { className: cx('pu-group__fill', props.className), role: props.label ? 'region' : undefined, 'aria-label': props.label }, props.children);
}

export type PanelGroupDockProps = {
  /** The docked panel's id: the Panel inside takes the same id (the edge controls it). */
  id: string;
  dock: PanelDock;
  /** Its name in words (the edge's name, the rail's button, what is said when it folds). */
  title?: string;
  label?: string;
  /** The menu of its rail. */
  menu?: readonly MenuEntry[] | false;
  /** The consumer's own component, which draws the Panel. */
  children: ReactNode;
};

/**
 * A region of a group that carries its panel's dock itself, its content anything (a component of the consumer's that
 * draws the Panel): known before anything mounts, so a server draws the region docked as the browser will. A Panel
 * with a dock inside any region also registers itself, at any depth; this is for when the first paint matters.
 */
export function PanelGroupDock(props: PanelGroupDockProps): JSX.Element {
  return h(Fragment, null, props.children);
}

/** The part that takes the rest (PanelGroupFill), and a region that carries its dock (PanelGroupDock). Both are named
 *  exports too: a server component reaches a client component's parts only by their own names. */
PanelGroup.Fill = PanelGroupFill;
PanelGroup.Dock = PanelGroupDock;

