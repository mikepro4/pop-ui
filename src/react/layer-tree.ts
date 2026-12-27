'use client';
// The layers tree: what a picture is made of, as rows. Groups that open and fold; one or many chosen (a press, ⇧, the
// command key, the arrows, typing a name); a row renamed in place; hide and lock; a drag that reorders and moves into
// and out of groups with a line that says where it lands; find by name and by kind; the path of the selection; past
// `foldPast` rows the list is drawn in part (useVirtualRows) and its groups start folded but the way to the selection.
//
// Controlled: the nodes, the selection and (when given) the open groups, the row being renamed and whether the find is
// open come in; every change goes out. The tree never
// keeps a copy of the nodes, so a host that ignores a move sees the rows go back. A move, a rename, a hide and a lock
// are each one commit; choosing is never a step of history. A drag sends nothing until it ends (its line and the lifted
// rows are drawn as it goes): React hears its start, each change of the group it would drop into, and its end.
//
// The tree is one tab stop (the focused row, which is kept in the page wherever the list is scrolled); a row's actions
// are reached by its keys and its menu, never by ⇥. Every row says its level, its group's size and its place, so a
// list drawn in part is counted whole.
import { createElement as h, memo, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type FocusEvent as ReactFocusEvent, type JSX, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type ReactNode, type Ref, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import { ChevronRightIcon, CollapseIcon, LayersIcon, SearchIcon, TargetIcon } from '../icons/icons.ts';
import { announce } from './announce.ts';
import { Button, pressKeys } from './button.ts';
import { sameData } from './commit-hold.ts';
import { isComposed } from './composed.ts';
import { isDeleteKey } from './delete-key.ts';
import { scrollByEdge } from './drag-scroll.ts';
import { nextGesture } from './gesture.ts';
import { isDragging, onceLifted } from './hold.ts';
import { IconButton } from './icon-button.ts';
import { LayerRow, type LayerRowProps } from './layer-row.ts';
import {
  allGroups,
  countLayers,
  findKeep,
  findWords,
  flattenTree,
  groupsHolding,
  indexTree,
  inTreeOrder,
  moveLayers,
  placesOf,
  flagged,
  standing,
  stepLayers,
  within,
  type DropAt,
  type LayerFlag,
  type LayerKind,
  type LayerNode,
  type LayerPlace,
  type TreeRow,
} from './layer-tree-model.ts';
import { useLayersMessages, type LayersMessages } from './layers-messages.ts';
import { askKeys } from './match-keys.ts';
import type { MenuEntry } from './menu.ts';
import { useTypeahead } from './menu-lines.ts';
import { cx, drawIcon, joinRefs, useBrowserLayoutEffect } from './parts.ts';
import { sameFields, sameIcon } from './same.ts';
import { useSettling } from './settling.ts';
import { useSteady } from './steady.ts';
import type { Commit } from './types.ts';
import { usePointerDrag } from './use-pointer-drag.ts';
import { useRowsInView } from './use-virtual-rows.ts';

export type { KindHue, LayerFlag, LayerKind, LayerMarks, LayerNode, LayerPlace, LayerTag } from './layer-tree-model.ts';

export type LayersProps = {
  nodes: readonly LayerNode[];
  kinds: Readonly<Record<string, LayerKind>>;
  selected: readonly string[];
  onSelect(ids: string[], how: 'replace' | 'add' | 'toggle' | 'range'): void;
  /** A press on the one row that is chosen already, of which `onSelect` says nothing: bring its layer into view again. Told
   *  once of a double press. */
  onReselect?(id: string): void;
  /**
   * Draft, and may still change. Whether several rows are being chosen, each by a press of its own: every row then shows
   * whether it is chosen, a press adds it or takes it away (onSelect with 'toggle'), and a bar at the foot says how many and
   * has Done. Left out, the tree keeps it (see `holdChooses`). Given, it is yours, so a button of your own begins it by
   * setting true. Done and Esc end it and leave what is chosen; so does taking the last one away.
   */
  choosing?: boolean;
  /** Draft, and may still change. Choosing began or ended, or asked to when `choosing` is given. */
  onChoosingChange?(choosing: boolean): void;
  /**
   * Draft, and may still change. A finger or a pen held still on a row begins choosing with that row, where it would have
   * opened the row's menu; while choosing goes on, a hold opens the menu, for all that are chosen. A hold that goes on to a
   * carry moves the row as before; one of several chosen carries them all. Default false.
   */
  holdChooses?: boolean;
  /** Draft, and may still change. What to do with the chosen rows, in the bar while choosing: icon buttons, one to three. */
  renderChoosing?(ids: readonly string[]): ReactNode;
  /** Open groups, by id. Past foldPast rows, the default is the way to the selection only. */
  open?: readonly string[];
  defaultOpen?: readonly string[];
  onOpenChange?(open: string[]): void;
  onRename?(id: string, commit: Commit<string>): void;
  /**
   * The row being renamed, by id, or null. Left out, the tree keeps it (F2, ↵, a double-click, the menu's Rename).
   * Given, it is yours, so a menu line, a key or a button of your own renames a row by setting its id: the row is
   * brought into view first (a find that leaves it out is closed, the groups round it opened, the list scrolled).
   * Another id, or null, while a name is being typed keeps what was typed, as leaving the field does, and so does the
   * tree being taken away; only Esc puts the name back. Needs onRename.
   */
  renaming?: string | null;
  /** A rename begun by the tree's own ways, or ended (null): told, or asked for when `renaming` is given. */
  onRenamingChange?(id: string | null): void;
  /**
   * What an emptied name is. 'cancel' (default): the name is put back, nothing is told. 'commit': a rename to nothing,
   * onRename(id, { value: '', from, … }), for layers that are named by themselves until a person names them: the row
   * then shows whatever name you give it next.
   */
  emptyName?: 'cancel' | 'commit';
  /**
   * A drop, or a press of ⌥ ↑ ↓: value, where the moved layers stand now; from, where they stood. A drop lands where its
   * line (or the ring round a group) last showed. The keys walk the tree as it is drawn: down from just above an open
   * group the rows become its first, down from a group's last place they leave it, and up the other way round; a folded
   * group is stepped over whole.
   */
  onMove?(commit: Commit<readonly LayerPlace[]>): void;
  /**
   * Hidden or shown: one commit for each act, however many layers it changes (the eye: its row; ⇧ ⌘ H or the menu:
   * every chosen row). `value` lists each layer with its state after, `from` with its own state before, in one order: a
   * list of one for one row. Every one is hidden unless every one is hidden already, then every one is shown.
   */
  onHide?(commit: Commit<readonly LayerFlag[]>): void;
  /** Locked or unlocked, as onHide: one commit for each act, a list of every layer it changes. */
  onLock?(commit: Commit<readonly LayerFlag[]>): void;
  /** Solo is a way of looking, not a change: not a commit. */
  solo?: string | null;
  onSolo?(id: string | null): void;
  /** ⌫ or ⌦ by itself on chosen rows: the consumer's delete. With ⌘, ⌃, ⌥ or ⇧ held it is the application's own key. */
  onDelete?(ids: readonly string[]): void;
  /** The row under the pointer or the keyboard: outline it on the picture. */
  onHover?(id: string | null): void;
  /** The words looked for: a name is kept when it holds them. */
  find?: string;
  onFind?(query: string): void;
  /**
   * Whether the find's field is open. Left out, the tree keeps it (⌘ F opens it, Esc clears and closes). Given, it is
   * yours, so a button of your own or a LayersRail's Find opens it by setting true: the field takes the keyboard as it
   * opens. Set to false, it closes with what it looked for cleared, and the keyboard goes back to the row if it was in
   * the find.
   */
  finding?: boolean;
  /** The find's field opened or closed, or asked to when `finding` is given. */
  onFindingChange?(finding: boolean): void;
  /** The path of the selection in the foot. Default: once past foldPast. */
  path?: boolean;
  /** Default 40. */
  foldPast?: number;
  nameCut?: 'middle' | 'end';
  /**
   * The rows' menu. Left out: the tree's own lines (rename, hide, lock, solo, delete, as you handle them), and inside a
   * context-menu provider the registry's `extend` lines for a layer after them. false: no lines of the tree's own; inside
   * a provider the registry's menu for a layer answers (each row writes data-menu="layer", and data-layer-kind for a
   * rule by kind).
   */
  menu?: false;
  /** Draw a row of your own (it must keep LayerRow's props and roles). */
  renderRow?(node: LayerNode, props: LayerRowProps): ReactNode;
  label?: string;
  className?: string;
  ref?: Ref<HTMLDivElement>;
};

/** The box that scrolls an element's rows: itself when its content overflows it, else the nearest box round it that
 *  clips its height, else itself. */
function scrollingBox(own: HTMLElement | null): HTMLElement | null {
  if (!own || own.scrollHeight > own.clientHeight + 1) return own;
  const view = own.ownerDocument.defaultView;
  for (let at = own.parentElement; at && view; at = at.parentElement) {
    const y = view.getComputedStyle(at).overflowY;
    if (y === 'auto' || y === 'scroll' || y === 'hidden') return at;
  }
  return own;
}

type ScrollingBox = {
  readonly current: HTMLElement | null;
  /** Looks for it again, and draws the tree for another one: whether it is one. */
  look(): boolean;
};

/** That box, found once and kept: which it is can only change with a size, `own`'s or its rows', and a change of those is
 *  told after the layout. To look for it as the rows are drawn would lay the page out in the middle of every change. What
 *  cannot wait to be told (a row brought into view as the rows are drawn) has it looked for. `onOther` hears that a size
 *  has made it another. */
function useScrollingBox(own: RefObject<HTMLElement | null>, rows: RefObject<HTMLElement | null>, onOther: () => void): ScrollingBox {
  const other = useRef(onOther);
  other.current = onOther;
  const found = useRef<{ own: HTMLElement | null; box: HTMLElement | null } | null>(null);
  const [, drawFor] = useState<HTMLElement | null>(null);
  const box = useMemo<ScrollingBox>(
    () => ({
      get current(): HTMLElement | null {
        if (!found.current || found.current.own !== own.current) found.current = { own: own.current, box: scrollingBox(own.current) };
        return found.current.box;
      },
      look() {
        const was = found.current?.box;
        found.current = null;
        if (box.current === was) return false;
        drawFor(box.current);
        return true;
      },
    }),
    [],
  );
  const watch = useRef<{ observer: ResizeObserver; of: (HTMLElement | null)[] } | null>(null);
  const hidden = useRef(true);
  useBrowserLayoutEffect(() => {
    const of = [own.current, rows.current];
    const Observer = (of[0]?.ownerDocument.defaultView as (Window & { ResizeObserver?: typeof ResizeObserver }) | null | undefined)?.ResizeObserver;
    if (!Observer) {
      // Nothing tells of a size here: it is looked for after every drawing.
      found.current = null;
      return;
    }
    const had = watch.current;
    if (had?.of[0] === of[0] && had?.of[1] === of[1]) return;
    // A tree that is shown again is drawn in the frame whose size it is, or it would be painted with the rows of another
    // box first. Any other change waits its turn, as in useVirtualRows, and for the same reason; there as here not if a
    // row in view, of the other box now, is not drawn yet.
    const told = (): void => {
      const was = hidden.current;
      hidden.current = !own.current?.offsetHeight;
      if (was && !hidden.current) flushSync(box.look);
      else if (box.look()) other.current();
    };
    const observer = had?.observer ?? new Observer(told);
    for (const el of had?.of ?? []) if (el) observer.unobserve(el);
    for (const el of of) if (el) observer.observe(el);
    watch.current = { observer, of };
  });
  useEffect(
    () => () => {
      watch.current?.observer.disconnect();
      watch.current = null;
    },
    [],
  );
  return box;
}

/** A kind the consumer did not map: its own key as its name, a plain icon, the group's hue. */
const unmapped = (key: string): LayerKind => ({ name: key, icon: LayersIcon, hue: 'group' });

// A row is drawn again when it looks another way. What it does is asked of the tree as the press comes, so of its
// callbacks only whether it has them counts; and its menu's lines are the same ones while they say and do the same.
const both = (a: unknown, b: unknown): boolean => Boolean(a) === Boolean(b);
const sameNode = (a: LayerNode, b: LayerNode): boolean => sameFields(a, b, { children: () => true, icon: sameIcon, marks: sameData });
const Row = memo(LayerRow, (was, now) =>
  sameFields(was, now, { node: sameNode, kind: (a: LayerKind, b: LayerKind) => sameFields(a, b, { icon: sameIcon }), style: sameData, onToggle: both, onRenameEnd: both, onEye: both, onLock: both, onMenu: both, onLift: both, onHold: both }),
);

/** Two taps on a name this close (ms) are a double tap: under a finger, a rename. */
const DOUBLE_TAP = 350;
/** How long a drag rests over a folded group before it opens. */
const OPEN_AFTER = 600;

type Drag = { ids: string[]; into: string | null };

export function Layers(props: LayersProps): JSX.Element {
  const { nodes, kinds, selected, foldPast = 40, nameCut = 'middle', emptyName = 'cancel', solo = null } = props;
  const words = useLayersMessages();
  const latest = useRef(props);
  latest.current = props;

  const index = useMemo(() => indexTree(nodes), [nodes]);
  const total = useMemo(() => countLayers(nodes), [nodes]);
  const long = total > foldPast;

  // ------------------------------------------------------------------------------------------- open groups
  const [openOwn, setOpenOwn] = useState<readonly string[]>(() => props.defaultOpen ?? (long ? [...groupsHolding(index, selected)] : allGroups(nodes)));
  const open = props.open ?? openOwn;
  const openSet = useMemo(() => new Set(open), [open]);
  const setOpen = useCallback((next: string[]): void => {
    if (latest.current.open === undefined) setOpenOwn(next);
    latest.current.onOpenChange?.(next);
  }, []);

  // ------------------------------------------------------------------------------------------------- find
  const [findingOwn, setFindingOwn] = useState(false);
  const finding = props.finding ?? findingOwn;
  const setFinding = (next: boolean): void => {
    if (props.finding === undefined) setFindingOwn(next);
    if (next !== finding) latest.current.onFindingChange?.(next);
  };
  const [queryOwn, setQueryOwn] = useState('');
  const query = props.find ?? queryOwn;
  const [kindsOn, setKindsOn] = useState<ReadonlySet<string>>(() => new Set());
  const words$ = useMemo(() => findWords(query), [query]);
  const found = useMemo(() => (words$.length || kindsOn.size ? findKeep(nodes, words$, kindsOn) : null), [nodes, words$, kindsOn]);
  const setQuery = (next: string): void => {
    if (latest.current.find === undefined) setQueryOwn(next);
    latest.current.onFind?.(next);
  };

  // --------------------------------------------------------------------------------------------- the rows
  const rows = useMemo(() => flattenTree(nodes, (id) => openSet.has(id), found?.keep), [nodes, openSet, found]);
  const rowAt = useMemo(() => new Map(rows.map((r, i) => [r.node.id, i])), [rows]);
  const chosen = useMemo(() => new Set(selected), [selected]);
  const holds = useMemo(() => groupsHolding(index, selected), [index, selected]);
  const ordered = useMemo(() => inTreeOrder(nodes, selected), [nodes, selected]);

  const [focusedOwn, setFocused] = useState<string | null>(null);
  // The tab stop: the row last focused if it is still shown, else the first chosen row shown, else the first row.
  const focusedId = focusedOwn !== null && rowAt.has(focusedOwn) ? focusedOwn : (ordered.find((id) => rowAt.has(id)) ?? rows[0]?.node.id ?? null);
  const focusIndex = focusedId === null ? -1 : (rowAt.get(focusedId) ?? -1);
  const anchor = useRef<string | null>(null);
  const [renamingOwn, setRenamingOwn] = useState<string | null>(null);
  const renamingAsked = props.renaming === undefined ? renamingOwn : props.renaming;
  const askedNow = useRef(renamingAsked);
  askedNow.current = renamingAsked;
  const renaming = renamingAsked !== null && props.onRename && index.has(renamingAsked) ? renamingAsked : null;
  const setRenaming = (next: string | null): void => {
    if (latest.current.renaming === undefined) setRenamingOwn(next);
    if (next !== askedNow.current) latest.current.onRenamingChange?.(next);
  };
  const [choosingOwn, setChoosingOwn] = useState(false);
  const choosing = props.choosing ?? choosingOwn;
  const setChoosing = (next: boolean): void => {
    if (props.choosing === undefined) setChoosingOwn(next);
    if (next !== choosing) latest.current.onChoosingChange?.(next);
  };
  const [drag, setDrag] = useState<Drag | null>(null);
  const [lifting, setLifting] = useState<string | null>(null);

  const root = useRef<HTMLDivElement | null>(null);
  const ownScroller = useRef<HTMLDivElement | null>(null);
  // What scrolls the rows: the tree's own scroller when its height is held (a panel's body), else the nearest box
  // round it that clips its height (a sheet's body, where the tree grows as tall as its rows).
  const tree = useRef<HTMLDivElement | null>(null);
  const scroller = useScrollingBox(ownScroller, tree, () => vr.look());
  const line = useRef<HTMLElement | null>(null);
  const findField = useRef<HTMLInputElement | null>(null);

  const pinned = useMemo(() => {
    const out = focusIndex >= 0 ? [focusIndex] : [];
    for (const id of [...(renaming === null ? [] : [renaming]), ...(drag?.ids ?? [])]) {
      const i = rowAt.get(id);
      if (i !== undefined) out.push(i);
    }
    return out;
  }, [focusIndex, renaming, drag, rowAt]);
  const stickyFor = useCallback(
    (first: number): number | null => {
      const parent = rows[first]?.parent ?? null;
      const at = parent === null ? undefined : rowAt.get(parent);
      return at !== undefined && at < first ? at : null;
    },
    [rows, rowAt],
  );
  const vr = useRowsInView({ count: rows.length, scroller, list: tree, threshold: foldPast, pinned, stickyFor });
  /** A row brought into view in what scrolls the rows now: those just drawn may have made it another box than it was. */
  const bringIn = (index: number, how: 'nearest' | 'third'): void => {
    scroller.look();
    vr.scrollToIndex(index, how);
  };
  const settling = useSettling(tree, '.pu-layerrow[role="treeitem"]', useMemo(() => ({ ids: rows.map((r) => r.node.id), all: index }), [rows, index]), { say: (target) => hover(rowOf(target)) });
  // Its own scroller keeps its scroll to itself only when it is the one that scrolls: grown as tall as its rows (in a
  // sheet), a swipe it cannot take must carry on to the box round it.
  useBrowserLayoutEffect(() => {
    const own = ownScroller.current;
    if (own) own.toggleAttribute('data-scrolls', scroller.current === own);
  });

  // A long list opens with its first chosen row a third of the way down, once its rows are placed.
  const opened = useRef(false);
  useBrowserLayoutEffect(() => {
    if (opened.current || !vr.virtual || vr.listProps.style.height === undefined) return;
    opened.current = true;
    const at = ordered.map((id) => rowAt.get(id)).find((i) => i !== undefined);
    if (at !== undefined && at > 0) bringIn(at, 'third');
  });

  // The find opened, by whatever opened it: its field takes the keyboard (a frame later too, for a panel that is only
  // being shown by the same act). Closed, by whatever closed it: nothing is looked for any more, and the keyboard goes
  // back to the row if it was in the find.
  const wantFocus = useRef(false);
  const inFind = useRef(false);
  const wasFinding = useRef(false);
  /** The rows drawn now are still the find's: the keyboard goes to a row of the next ones. */
  const rowsToCome = useRef(false);
  useBrowserLayoutEffect(() => {
    if (wasFinding.current === finding) return;
    wasFinding.current = finding;
    if (!finding) {
      if (query) setQuery('');
      if (kindsOn.size) setKindsOn(new Set());
      rowsToCome.current = Boolean(query || kindsOn.size);
      if (inFind.current) wantFocus.current = true;
      inFind.current = false;
      return;
    }
    const field = findField.current;
    field?.focus({ preventScroll: true });
    // In a sheet the find scrolls away with the rows: brought back under the sheet's head.
    const box = scroller.current;
    const above = field && box?.contains(field) ? box.getBoundingClientRect().top - field.closest('.pu-layers__find')!.getBoundingClientRect().top : 0;
    if (box && above > 0) box.scrollTop -= above;
    if (!field || field.ownerDocument.activeElement === field) return;
    const again = requestAnimationFrame(() => field.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(again);
  }, [finding]);

  // Choosing, by whatever began or ended it: said to a reader, for whom the marks are the rows' own being selected. Its end
  // gives the keyboard back to the row if it was in the bar, and the last row taken away is an end.
  const inBar = useRef(false);
  const wasChoosing = useRef(choosing);
  const hadChosen = useRef(false);
  useBrowserLayoutEffect(() => {
    if (wasChoosing.current !== choosing) {
      wasChoosing.current = choosing;
      announce(choosing ? `${words.choosing}, ${chosenSaid(words, ordered, index, kinds)}` : words.choosingOver, root.current?.ownerDocument);
      if (!choosing && inBar.current) wantFocus.current = true;
      inBar.current = false;
    }
    const had = hadChosen.current;
    hadChosen.current = choosing && ordered.length > 0;
    if (choosing && had && !ordered.length) setChoosing(false);
  });

  const closeFind = (): void => {
    setQuery('');
    setKindsOn(new Set());
    setFinding(false);
  };

  // A row asked to be renamed is brought into view, once: the find that leaves it out closed, then the groups round it
  // opened, then the list scrolled to it. (Its field is drawn with it, and takes the keyboard.)
  const broughtIn = useRef<{ id: string; how: 'find' | 'groups' | 'seen' } | null>(null);
  useBrowserLayoutEffect(() => {
    if (renaming === null) {
      // Ended from outside with the keyboard in its field, which is gone: it goes back to the row, as at any end.
      const doc = tree.current?.ownerDocument;
      if (broughtIn.current && doc && doc.activeElement === doc.body) wantFocus.current = true;
      broughtIn.current = null;
      return;
    }
    const was = broughtIn.current?.id === renaming ? broughtIn.current.how : null;
    if (was === 'seen') return;
    const i = rowAt.get(renaming);
    if (i !== undefined) {
      broughtIn.current = { id: renaming, how: 'seen' };
      setFocused(renaming);
      wantFocus.current = false;
      const row = rowElement(renaming)?.getBoundingClientRect();
      scroller.look();
      const view = scroller.current?.getBoundingClientRect();
      // Under the sticky head is not in view.
      if (row && view && (row.top < view.top + (vr.sticky === null ? 0 : row.height) || row.bottom > view.bottom)) bringIn(i, 'nearest');
    } else if (found && !found.keep.has(renaming)) {
      if (was === null) {
        broughtIn.current = { id: renaming, how: 'find' };
        closeFind();
      }
    } else if (was !== 'groups') {
      broughtIn.current = { id: renaming, how: 'groups' };
      setOpen([...new Set([...openSet, ...groupsHolding(index, [renaming])])]);
    }
  });

  // Focus asked for by a key (or given back after a rename): put on the row once it is drawn, and the row brought in.
  useBrowserLayoutEffect(() => {
    if (rowsToCome.current) {
      rowsToCome.current = false;
      return;
    }
    if (!wantFocus.current || focusedId === null) return;
    wantFocus.current = false;
    const i = rowAt.get(focusedId);
    if (i !== undefined) bringIn(i, 'nearest');
    rowElement(focusedId)?.focus({ preventScroll: true });
  });
  const rowElement = (id: string): HTMLElement | null => {
    for (const el of Array.from(tree.current?.querySelectorAll<HTMLElement>('.pu-layerrow[role="treeitem"]') ?? [])) if (el.dataset.id === id) return el;
    return null;
  };

  // -------------------------------------------------------------------------------------------- choosing
  const select = (ids: string[], how: 'replace' | 'add' | 'toggle' | 'range'): void => latest.current.onSelect(ids, how);
  const rangeTo = (id: string): string[] => {
    const a = rowAt.get(anchor.current ?? id) ?? rowAt.get(id)!;
    const b = rowAt.get(id)!;
    return rows.slice(Math.min(a, b), Math.max(a, b) + 1).map((r) => r.node.id);
  };
  /** Every row; while something is looked for, what was found, and not the groups that are only on the way to it. */
  const chooseAll = (): void => select(found ? [...found.hits] : rows.map((r) => r.node.id), 'replace');
  /** One more, or one less. */
  const flip = (id: string): void => {
    anchor.current = id;
    select(chosen.has(id) ? selected.filter((x) => x !== id) : [...selected, id], 'toggle');
  };
  const beginChoosing = (id: string): void => {
    setLifting(null);
    setFocused(id);
    if (!chosen.has(id)) {
      anchor.current = id;
      select([id], 'replace');
    }
    setChoosing(true);
  };
  const choose = (id: string, event: { shiftKey: boolean; metaKey: boolean; ctrlKey: boolean }): void => {
    if (event.shiftKey && anchor.current !== null && rowAt.has(anchor.current)) select(rangeTo(id), 'range');
    else if (choosing || event.metaKey || event.ctrlKey) flip(id);
    else {
      anchor.current = id;
      select([id], 'replace');
    }
  };
  const moveFocus = (to: number, range: boolean): void => {
    const row = rows[Math.max(0, Math.min(rows.length - 1, to))];
    if (!row) return;
    const id = row.node.id;
    wantFocus.current = true;
    setFocused(id);
    latest.current.onHover?.(id);
    if (range) {
      if (anchor.current === null || !rowAt.has(anchor.current)) anchor.current = focusedId ?? id;
      select(rangeTo(id), 'range');
    } else if (!choosing) {
      anchor.current = id;
      select([id], 'replace');
    }
  };

  // ------------------------------------------------------------------------------------------------ groups
  const toggle = (id: string, all: boolean): void => {
    const to = !openSet.has(id);
    const next = new Set(openSet);
    const node = index.get(id)?.node;
    const ids = all && node ? [id, ...allGroups(node.children ?? [])] : [id];
    for (const g of ids) {
      if (to) next.add(g);
      else next.delete(g);
    }
    setOpen([...next]);
  };
  const anyOpen = rows.some((r) => r.open);
  const foldEvery = (): void => setOpen(anyOpen ? [] : allGroups(nodes));
  const openToSelection = (ids: readonly string[] = ordered): void => {
    setOpen([...groupsHolding(index, ids)]);
    const first = ids[0];
    if (first === undefined) return;
    // Once the rows are drawn anew: the first chosen a third of the way down.
    const after = flattenTree(nodes, (id) => groupsHolding(index, ids).has(id));
    const at = after.findIndex((r) => r.node.id === first);
    if (at >= 0) requestAnimationFrame(() => bringIn(at, 'third'));
  };

  // ------------------------------------------------------------------------------------------- the changes
  // One act, one commit, every layer it changes in it (each with its own state before), so one undo puts all back.
  const hideAll = (ids: readonly string[]): void => {
    const onHide = latest.current.onHide;
    if (!onHide || !ids.length) return;
    const { value, from, on } = flagged(ids, (id) => Boolean(index.get(id)?.node.hidden));
    onHide({ value, from, gesture: nextGesture('set'), label: on ? words.hide : words.show });
  };
  const lockAll = (ids: readonly string[]): void => {
    const onLock = latest.current.onLock;
    if (!onLock || !ids.length) return;
    const { value, from, on } = flagged(ids, (id) => Boolean(index.get(id)?.node.locked));
    onLock({ value, from, gesture: nextGesture('set'), label: on ? words.lock : words.unlock });
  };
  /** Says where a layer stands now; `walked` (by the keys): into the group it entered, or out of the one it left. */
  const saidMove = (next: readonly LayerNode[], id: string, walked: boolean): void => {
    const nextIndex = indexTree(next);
    const before = index.get(id);
    const after = nextIndex.get(id);
    if (!before || !after) return;
    const nameOf = (group: string | null): string => (group === null ? words.topLevel : (nextIndex.get(group)?.node.name ?? ''));
    const size = after.parent === null ? next.length : (nextIndex.get(after.parent)?.node.children?.length ?? 0);
    const parentOf = (group: string | null): string | null | undefined => (group === null ? undefined : nextIndex.get(group)?.parent);
    const say =
      walked && parentOf(after.parent) === before.parent
        ? words.movedInto(before.node.name, nameOf(after.parent), after.index + 1, size)
        : walked && parentOf(before.parent) === after.parent
          ? words.movedOutOf(before.node.name, nameOf(before.parent), after.index + 1, size)
          : words.movedTo(before.node.name, nameOf(after.parent), after.index + 1, size);
    announce(say, root.current?.ownerDocument);
  };
  /** Sends a move, and says whether there was one. */
  const commitMove = (next: LayerNode[] | null, ids: readonly string[], gesture: string, walked = false): boolean => {
    const onMove = latest.current.onMove;
    if (!next || !onMove) return false;
    const from = placesOf(index, ids);
    const value = placesOf(indexTree(next), ids);
    if (from.every((p, i) => p.parent === value[i]?.parent && p.index === value[i]?.index)) return false;
    onMove({ value, from, gesture, label: words.move });
    if (ids[0] !== undefined) saidMove(next, ids[0], walked);
    return true;
  };
  // Rows moved by the keys are followed: once the first of them stands where the move put it, the row that has the
  // keyboard is brought into view. Not when the nodes come without it (a move refused), nor once the list has been
  // scrolled since.
  const follow = useRef<{ id: string; at: string; nodes: readonly LayerNode[]; top: number } | null>(null);
  useBrowserLayoutEffect(() => {
    const f = follow.current;
    if (!f || f.nodes === nodes) return;
    follow.current = null;
    if (standing(nodes, f.id) === f.at && (scroller.current?.scrollTop ?? 0) === f.top && focusIndex >= 0) bringIn(focusIndex, 'nearest');
  });
  /** Whether a group is open; one emptied while it was open still is, though it draws nothing that says so. */
  const isOpen = (node: LayerNode): boolean => (found && node.children?.length ? found.keep.has(node.id) : openSet.has(node.id));
  /** ⌥ ↑ ↓: the chosen rows one place along the tree as it is drawn, into an open group they meet and out of their own. */
  const nudge = (by: -1 | 1): void => {
    const next = stepLayers(nodes, ordered, by, (id) => isOpen(index.get(id)!.node));
    const id = ordered[0];
    if (commitMove(next, ordered, nextGesture('key'), true) && id !== undefined) follow.current = { id, at: standing(next!, id), nodes, top: scroller.current?.scrollTop ?? 0 };
  };
  /** While the keyboard leaves something in the tree: what it goes to, if anything. */
  const wentTo = useRef<EventTarget | null>(null);
  const renameEnd = (id: string, name: string | null, held = false): void => {
    // The nodes as they are now: a field that went with its row ends after the tree has drawn again.
    const node = indexNow.current.get(id)?.node;
    if (name !== null && node && name !== node.name && (name !== '' || emptyName === 'commit')) {
      latest.current.onRename?.(id, { value: name, from: node.name, gesture: nextGesture('type'), label: words.rename });
      announce(name, root.current?.ownerDocument);
    }
    // Kept by a press elsewhere, the keyboard still in its field: it stays until that is left.
    if (held) return;
    // Another row is being renamed already: this one only gives up its name.
    if (askedNow.current !== id) return;
    broughtIn.current = null;
    setRenaming(null);
    // Left for another control (a field elsewhere, the find): the keyboard stays where it went.
    if (!wentTo.current) wantFocus.current = true;
  };
  const startRename = (id: string): void => {
    if (!latest.current.onRename || index.get(id) === undefined) return;
    setFocused(id);
    setRenaming(id);
  };

  /** What the rows do, by the tree as it is when they do it: they are kept from drawing to drawing. */
  const does = useSteady({
    toggle,
    renameEnd,
    rename: startRename,
    hide: hideAll,
    lock: lockAll,
    solo: (id: string) => latest.current.onSolo?.(solo === id ? null : id),
    remove: (ids: readonly string[]) => latest.current.onDelete?.(ids),
    // A right click chooses first.
    menuOpens(id: string) {
      setLifting(null);
      if (!chosen.has(id)) {
        if (choosing) flip(id);
        else {
          anchor.current = id;
          select([id], 'replace');
        }
      }
      setFocused(id);
    },
    lift(id: string) {
      setLifting(id);
      onceLifted(root.current?.ownerDocument.defaultView, () => {
        if (!dragNow.current) setLifting(null);
      });
    },
    choosing: beginChoosing,
  });
  /** The tree's own lines for a row's menu: for the chosen rows when the row is one of them, else for it alone. */
  const makeLines = (id: string, ids: readonly string[], hidden: boolean, locked: boolean): readonly MenuEntry[] => {
    const one = ids.length === 1;
    const out: MenuEntry[] = [];
    if (props.onRename && one) out.push({ id: 'rename', label: words.rename, keys: 'F2', onSelect: () => does.rename(id) });
    if (props.onHide || props.onLock || (props.onSolo && one)) out.push({ type: 'separator' });
    if (props.onHide) out.push({ id: 'hide', label: hidden ? words.show : words.hide, keys: '⇧ ⌘ H', onSelect: () => does.hide(ids) });
    if (props.onLock) out.push({ id: 'lock', label: locked ? words.unlock : words.lock, keys: '⇧ ⌘ L', onSelect: () => does.lock(ids) });
    if (props.onSolo && one) out.push({ id: 'solo', label: words.solo, checked: solo === id, onSelect: () => does.solo(id) });
    if (props.onDelete) out.push({ type: 'separator' }, { id: 'delete', label: words.delete, keys: '⌫', danger: true, onSelect: () => does.remove(ids) });
    while (out.length && 'type' in out[0]!) out.shift();
    return out;
  };
  // Every chosen row has the same ones; and they are those of the last drawing while they would say and do the same.
  type Lines = { key: string; lines: readonly MenuEntry[] };
  const drawnLines = useMemo(() => ({ of: new Map<string, Lines>() }), [words]);
  const linesWere = drawnLines.of;
  const linesNow = (drawnLines.of = new Map<string, Lines>());
  const linesFor = (id: string): readonly MenuEntry[] | false => {
    if (props.menu === false) return false;
    const who = chosen.has(id) ? '' : id;
    let own = linesNow.get(who);
    if (!own) {
      const ids = chosen.has(id) ? ordered : choosing ? inTreeOrder(nodes, [...selected, id]) : [id];
      const [hidden, locked] = [ids.every((x) => index.get(x)?.node.hidden), ids.every((x) => index.get(x)?.node.locked)];
      const key = JSON.stringify([ids, hidden, locked, solo === id, ...[props.onRename, props.onHide, props.onLock, props.onSolo, props.onDelete].map(Boolean)]);
      const was = linesWere.get(who);
      own = was?.key === key ? was : { key, lines: index.has(ids[0] ?? id) ? makeLines(id, ids, hidden, locked) : [] };
      linesNow.set(who, own);
    }
    return own.lines;
  };

  // ----------------------------------------------------------------------------------------------- the drag
  const pressed = useRef<{ pointerId: number; id: string | null; refused: boolean; top: number; left: number; scale: number; pitch: number; clientY: number; drop: DropAt | null; timer: ReturnType<typeof setTimeout> | undefined; frame: number; edge: number } | null>(null);
  const swallowClick = useRef(false);
  const lastPointer = useRef<string>('mouse');
  const placeLine = (drop: DropAt | null, at: number, depth: number): void => {
    const el = line.current;
    if (!el) return;
    if (!drop || drop.where === 'into') {
      el.hidden = true;
      return;
    }
    el.hidden = false;
    el.style.top = `${at}px`;
    el.style.setProperty('--pu-layers-drop-depth', String(depth));
  };
  /** The row the pointer is over, from where it stands now: where the rows would land, drawn by style.
   *  `drawing`: asked from a layout effect, whose own redraw is in the same frame already. */
  const retarget = (drawing = false): void => {
    const p = pressed.current;
    const el = tree.current;
    const d = dragNow.current;
    if (!p || !el || !d || p.pitch <= 0 || !rowsNow.current.length) return;
    // Nothing carried is left in the tree: no line comes back.
    if (!d.ids.some((id) => indexNow.current.has(id))) return;
    const all = rowsNow.current;
    const box = el.getBoundingClientRect();
    const y = (p.clientY - box.top) / p.scale;
    const i = Math.max(0, Math.min(all.length - 1, Math.floor(y / p.pitch)));
    const row = all[i]!;
    const share = (y - i * p.pitch) / p.pitch;
    let drop: DropAt;
    let at = i * p.pitch;
    let depth = row.depth;
    // An emptied group that is still open takes a drop, as it takes a step of the keys.
    const takes = row.hasChildren || Boolean(row.node.children && openNow.current.has(row.node.id));
    if (takes && share > 0.25 && share < 0.75) drop = { target: row.node.id, where: 'into' };
    else if (share < 0.5 || y < 0) drop = { target: row.node.id, where: 'before' };
    else if (row.open && row.node.children?.length) {
      drop = { target: row.node.children[0]!.id, where: 'before' };
      at = (i + 1) * p.pitch;
      depth = row.depth + 1;
    } else {
      drop = { target: row.node.id, where: 'after' };
      at = (i + 1) * p.pitch;
    }
    const refused = within(indexNow.current, drop.target, new Set(d.ids));
    const next = refused ? null : drop;
    placeLine(next, at, depth);
    const was = p.drop;
    p.drop = next;
    const into = next?.where === 'into' ? next.target : null;
    // The ring round a group is drawn at once, in the frame that hides the line: what a release commits (p.drop) is
    // what the page shows.
    if ((was?.where === 'into' ? was.target : null) !== into) {
      const ring = (): void => setDrag((now) => (now ? { ...now, into } : now));
      if (drawing) ring();
      else flushSync(ring);
    }
    // Resting over a folded group opens it.
    if (was?.target !== next?.target || was?.where !== next?.where) {
      clearTimeout(p.timer);
      p.timer = undefined;
      if (into !== null && !openNow.current.has(into)) {
        p.timer = setTimeout(() => {
          if (pressed.current === p && p.drop?.target === into) setOpen([...openNow.current, into]);
        }, OPEN_AFTER);
      }
    }
  };
  // What the drag reads between renders.
  const dragNow = useRef<Drag | null>(null);
  dragNow.current = drag;
  const rowsNow = useRef<TreeRow[]>(rows);
  rowsNow.current = rows;
  const indexNow = useRef(index);
  indexNow.current = index;
  const openNow = useRef(openSet);
  openNow.current = openSet;

  // Rows changed from outside under a drag: aimed again at what is under the pointer now, the line drawn there in the
  // same frame, so it still says where the drop lands. What it aimed at gone, or what is carried: the line goes.
  useBrowserLayoutEffect(() => {
    const p = pressed.current;
    if (!p?.drop || !dragNow.current) return;
    if (index.has(p.drop.target) && dragNow.current.ids.some((id) => index.has(id))) {
      retarget(true);
      return;
    }
    clearTimeout(p.timer);
    p.drop = null;
    placeLine(null, 0, 0);
    setDrag((now) => (now?.into ? { ...now, into: null } : now));
  }, [rows]);

  const endDrag = (): void => {
    const p = pressed.current;
    if (p) {
      clearTimeout(p.timer);
      if (p.frame) cancelAnimationFrame(p.frame);
    }
    pressed.current = null;
    placeLine(null, 0, 0);
    setDrag(null);
    setLifting(null);
  };
  // Near the top or the foot of the scroller, the list scrolls under a held row, by up to 12 px a frame.
  const autoscroll = (): void => {
    const p = pressed.current;
    const sc = scroller.current;
    if (!p || !sc) return;
    if (scrollByEdge(sc, p.clientY, p.edge)) retarget();
    p.frame = requestAnimationFrame(autoscroll);
  };
  const dragging = usePointerDrag<HTMLDivElement>({
    afterHold: true,
    onPress: () => {
      swallowClick.current = false;
    },
    onStart: () => {
      const p = pressed.current;
      if (!p || p.refused || p.id === null || !latest.current.onMove || renamingNow.current === p.id) return false;
      settling.stop();
      const ids = chosen.has(p.id) ? inTreeOrder(nodes, selected) : [p.id];
      const first = tree.current?.querySelector<HTMLElement>('.pu-layerrow[role="treeitem"]');
      p.pitch = first?.offsetHeight ?? 0;
      const style = root.current ? getComputedStyle(root.current) : null;
      p.edge = parseFloat(style?.getPropertyValue('--pu-layers-scroll-edge') ?? '') || 24;
      dragNow.current = { ids, into: null };
      setDrag({ ids, into: null });
      setLifting(null);
      p.frame = requestAnimationFrame(autoscroll);
      return true;
    },
    onMove: (at) => {
      // Where the pointer is on the screen, from the drag's own point (the tree's box at the press, in its pixels): a
      // sheet round the tree may keep the moves themselves from reaching the page.
      const p = pressed.current;
      // The point of the release itself (the pointer's drag is over by then), or a move that never had its frame: no
      // line was drawn there, so it aims at nothing new. The drop lands where the line last showed.
      if (!p || !isDragging(p.pointerId)) return;
      p.clientY = p.top + at.y * p.scale;
      retarget();
    },
    onEnd: (at, moved) => {
      const p = pressed.current;
      const d = dragNow.current;
      if (moved && p && d) {
        swallowClick.current = true;
        if (p.drop) {
          const held = new Set(d.ids);
          // A group goes with all it holds.
          settling.drop((id) => within(index, id, held), at.pointerType === 'touch' ? null : { clientX: p.left + at.x * p.scale, clientY: p.top + at.y * p.scale });
          if (!commitMove(moveLayers(nodes, d.ids, p.drop), d.ids, at.gesture)) settling.stop();
        }
      }
      endDrag();
    },
    onCancel: () => endDrag(),
  });
  // The tree's element, and the drag's listeners on it: bound once (a new callback each render would bind them again).
  const bindDrag = dragging.ref;
  const treeRef = useCallback(
    (el: HTMLDivElement | null) => {
      tree.current = el;
      bindDrag(el);
    },
    [bindDrag],
  );
  // Where the press began, and on what: a press on the twist, an action or the name being typed never drags.
  const onPointerDownCapture = (event: ReactPointerEvent<HTMLDivElement>): void => {
    lastPointer.current = event.pointerType;
    const target = event.target as Element;
    const row = target.closest<HTMLElement>('.pu-layerrow[role="treeitem"]');
    const el = tree.current;
    if (!el || event.button !== 0) return;
    const box = el.getBoundingClientRect();
    const scale = el.offsetHeight > 0 && box.height > 0 ? box.height / el.offsetHeight : 1;
    const old = pressed.current;
    if (old) clearTimeout(old.timer);
    pressed.current = {
      pointerId: event.pointerId,
      id: row?.dataset.id ?? null,
      refused: Boolean(target.closest('.pu-layerrow__twist, .pu-layerrow__act, input')),
      top: box.top,
      left: box.left,
      scale,
      pitch: 0,
      clientY: event.clientY,
      drop: null,
      timer: undefined,
      frame: 0,
      edge: 24,
    };
  };
  const renamingNow = useRef<string | null>(renaming);
  renamingNow.current = renaming;

  // ------------------------------------------------------------------------------------------------ the keys
  const typeahead = useTypeahead();
  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    const target = event.target as Element;
    if (event.defaultPrevented || target.closest('input') || !target.closest('.pu-layerrow[role="treeitem"]')) return;
    settling.key(event);
    const at = focusIndex;
    const row = rows[at];
    const is = askKeys(event.nativeEvent, event.currentTarget.ownerDocument);
    const meta = event.metaKey || event.ctrlKey;
    const stop = (): void => {
      event.preventDefault();
      event.stopPropagation();
    };
    if (is('⌘ F')) {
      stop();
      // Open already: only the keyboard goes to it. Opening, it takes the keyboard by itself (above).
      if (finding) findField.current?.focus();
      else setFinding(true);
      return;
    }
    if (is('⌘ A')) {
      stop();
      chooseAll();
      return;
    }
    if (is('⇧ ⌘ H')) {
      stop();
      hideAll(ordered);
      return;
    }
    if (is('⇧ ⌘ L')) {
      stop();
      lockAll(ordered);
      return;
    }
    if (is('⌥ L') || is('⌥ ⇧ L')) {
      stop();
      if (event.shiftKey) openToSelection();
      else foldEvery();
      return;
    }
    if (!row) return;
    const id = row.node.id;
    switch (event.key) {
      case 'ArrowDown':
      case 'ArrowUp': {
        stop();
        const by = event.key === 'ArrowDown' ? 1 : -1;
        // One place, and one commit, a press: a held key's repeats move nothing more.
        if (!event.altKey) moveFocus(at + by, event.shiftKey);
        else if (!event.repeat) nudge(by);
        return;
      }
      case 'ArrowRight':
      case 'ArrowLeft': {
        stop();
        const rtl = getComputedStyle(event.currentTarget).direction === 'rtl';
        const inward = (event.key === 'ArrowRight') !== rtl;
        if (inward) {
          if (!row.hasChildren) return;
          if (!row.open) toggle(id, event.altKey);
          else moveFocus(at + 1, false);
        } else if (row.open) toggle(id, false);
        else if (row.parent !== null && rowAt.has(row.parent)) moveFocus(rowAt.get(row.parent)!, false);
        return;
      }
      case 'Home':
        stop();
        moveFocus(0, event.shiftKey);
        return;
      case 'End':
        stop();
        moveFocus(rows.length - 1, event.shiftKey);
        return;
      case 'PageUp':
      case 'PageDown': {
        stop();
        const sc = scroller.current;
        const pitch = (rowElement(id)?.offsetHeight ?? 0) || 1;
        const page = Math.max(1, Math.floor((sc?.clientHeight ?? pitch * 10) / pitch) - 1);
        moveFocus(at + (event.key === 'PageDown' ? page : -page), event.shiftKey);
        return;
      }
      case 'Enter':
      case 'F2': {
        if (event.shiftKey || meta || event.altKey) return;
        stop();
        // The one chosen is named, though the keyboard is on another row: an application's ⌘ D or ⌘ G chooses what it has
        // made. Not one that a find leaves out: there the row with the keyboard is the one found.
        const one = !chosen.has(id) && ordered.length === 1 && !(found && !rowAt.has(ordered[0]!)) ? ordered[0]! : id;
        startRename(one);
        return;
      }
      case 'Backspace':
      case 'Delete': {
        if (!isDeleteKey(event) || !latest.current.onDelete || !ordered.length) return;
        stop();
        // Never what a find leaves out: with none of the chosen to be seen it is the row with the keyboard.
        const seen = found ? ordered.filter((one) => rowAt.has(one)) : ordered;
        latest.current.onDelete(seen.length ? seen : [id]);
        return;
      }
      case ' ': {
        if (!choosing || meta || event.altKey || event.shiftKey) return;
        stop();
        if (!event.repeat) flip(id);
        return;
      }
      case 'Escape': {
        if (choosing) {
          stop();
          setChoosing(false);
          return;
        }
        if (!selected.length) return;
        stop();
        const up = index.get(ordered[0] ?? '')?.parent ?? null;
        if (up !== null && ordered.length === 1) {
          const i = rowAt.get(up);
          if (i !== undefined) moveFocus(i, false);
          else select([up], 'replace');
        } else select([], 'replace');
        return;
      }
    }
    // Typing a name: the next row whose name starts with the letters typed.
    if (event.key.length === 1 && event.key !== ' ' && !meta && !event.altKey) {
      const found = typeahead(event.key, rows.map((r) => r.node.name), at);
      if (found >= 0) {
        stop();
        moveFocus(found, false);
      }
    }
  };

  // -------------------------------------------------------------------------------------- presses and hover
  const rowOf = (target: EventTarget | null): string | null => {
    const el = (target as Element | null)?.closest?.<HTMLElement>('.pu-layerrow[role="treeitem"]');
    return el && tree.current?.contains(el) ? (el.dataset.id ?? null) : null;
  };
  // Under a finger a rename is a double tap on the name (two taps on one row's name within DOUBLE_TAP ms); a second
  // single tap does nothing, so a tap to check a row or the start of a scroll never raises the keyboard.
  const lastTap = useRef<{ id: string; at: number } | null>(null);
  const onClick = (event: ReactMouseEvent<HTMLDivElement>): void => {
    if (swallowClick.current) {
      swallowClick.current = false;
      return;
    }
    const id = rowOf(event.target);
    if (id === null || renaming === id) return;
    const plain = !event.shiftKey && !event.metaKey && !event.ctrlKey;
    if (lastPointer.current === 'touch' && !choosing) {
      const onName = Boolean((event.target as Element).closest('.pu-layerrow__name'));
      const was = lastTap.current;
      const now = performance.now();
      lastTap.current = onName ? { id, at: now } : null;
      if (plain && onName && was && was.id === id && now - was.at <= DOUBLE_TAP) {
        lastTap.current = null;
        startRename(id);
        return;
      }
    }
    setFocused(id);
    // A press on the one chosen row changes nothing: no choice is sent again, only that it was pressed.
    if (plain && !choosing && selected.length === 1 && selected[0] === id) {
      anchor.current = id;
      // (The second press of a double one is the first's: that one chose the row, or was told already.)
      if (event.detail < 2) latest.current.onReselect?.(id);
      return;
    }
    choose(id, event);
  };
  const onDoubleClick = (event: ReactMouseEvent<HTMLDivElement>): void => {
    // A finger's double tap is heard by its taps, on the name only (above).
    if (lastPointer.current === 'touch' || choosing) return;
    const id = rowOf(event.target);
    if (id !== null && !(event.target as Element).closest('.pu-layerrow__twist, .pu-layerrow__act')) startRename(id);
  };
  const hovered = useRef<string | null>(null);
  const hover = (id: string | null): void => {
    if (hovered.current === id) return;
    hovered.current = id;
    latest.current.onHover?.(id);
  };
  const onFocus = (event: ReactFocusEvent<HTMLDivElement>): void => {
    const id = rowOf(event.target);
    if (id !== null && id !== focusedOwn) setFocused(id);
  };

  // ------------------------------------------------------------------------------------------------ drawing
  const draw = (i: number): ReactNode => {
    const r = rows[i]!;
    const node = r.node;
    const id = node.id;
    const rowProps: LayerRowProps = {
      ...vr.rowProps(i),
      node,
      kind: kinds[node.kind] ?? unmapped(node.kind),
      depth: r.depth,
      level: r.level,
      setSize: r.setSize,
      posInSet: r.posInSet,
      hasChildren: r.hasChildren,
      open: r.open,
      selected: chosen.has(id),
      holdsSelected: holds.has(id),
      focused: id === focusedId,
      renaming: renaming === id,
      emptyName,
      lifted: Boolean(drag?.ids.includes(id)) || lifting === id,
      dropInto: drag?.into === id,
      dimmed: solo !== null && solo !== id,
      solo: solo === id,
      nameCut,
      onToggle: (all) => does.toggle(id, all),
      onRenameEnd: (name, held) => does.renameEnd(id, name, held),
      onEye: (alt) => (alt ? does.solo(id) : does.hide([id])),
      onLock: () => does.lock([id]),
      menu: linesFor(id),
      onMenu: () => does.menuOpens(id),
    };
    // A hold lifts a row where the rows are carried. Where they are not it is the menu's at once, and goes by with no menu.
    if (props.onMove) rowProps.onLift = () => does.lift(id);
    if (choosing) rowProps.choosing = true;
    else if (props.holdChooses) rowProps.onHold = () => does.choosing(id);
    if (query) rowProps.query = query;
    if (r.ordinal !== undefined) rowProps.ordinal = r.ordinal;
    if (r.hiddenAbove) rowProps.hiddenByGroup = true;
    if (r.lockedAbove) rowProps.lockedByGroup = true;
    const own = props.renderRow?.(node, rowProps);
    return own === undefined ? h(Row, { key: id, ...rowProps }) : h('div', { key: id, style: { display: 'contents' } }, own);
  };

  const label = props.label ?? words.layers;
  const showPath = props.path ?? long;
  const sticky = vr.sticky === null ? null : rows[vr.sticky];

  return h(
    'div',
    {
      ref: joinRefs<HTMLDivElement | null>(root, props.ref),
      className: cx('pu-layers', props.className),
      'data-finding': words$.length || kindsOn.size ? '' : undefined,
      'data-dragging': drag ? '' : undefined,
    },
    settling.before,
    finding ? h(FindBar, { key: 'find', words, query, setQuery, field: findField, nodes, kinds, kindsOn, setKindsOn, hits: found?.hits ?? null, onAll: chooseAll, close: closeFind, onHeld: (held) => (inFind.current = held) }) : null,
    h(
      'div',
      { key: 'scroll', ref: ownScroller, className: 'pu-layers__scroller' },
      sticky
        ? h(StickyHead, {
            row: sticky,
            kind: kinds[sticky.node.kind] ?? unmapped(sticky.node.kind),
            onPress: () => bringIn(vr.sticky ?? 0, 'nearest'),
          })
        : null,
      rows.length === 0 && (words$.length || kindsOn.size)
        ? h('p', { className: 'pu-layers__none' }, words.noneFound(query))
        : h(
            'div',
            {
              ref: treeRef,
              role: 'tree',
              className: 'pu-layers__tree',
              'aria-label': label,
              'aria-multiselectable': true,
              ...vr.listProps,
              onKeyDown,
              onClick,
              onDoubleClick,
              onFocus,
              onBlurCapture: (event: ReactFocusEvent) => void (wentTo.current = event.relatedTarget),
              onBlur: () => void (wentTo.current = null),
              onPointerDownCapture,
              onPointerOver: (event: ReactPointerEvent) => settling.tell(event.target, event),
              onPointerLeave: (event: ReactPointerEvent) => settling.tell(null, event.pointerType === 'mouse' ? event : null),
            },
            vr.indices.map(draw),
            h('i', { key: 'drop', ref: line, className: 'pu-layers__drop', hidden: true, 'aria-hidden': true }),
          ),
    ),
    choosing
      ? h(
          'div',
          {
            key: 'choosing',
            className: 'pu-layers__bar',
            role: 'group',
            'aria-label': words.choosing,
            onFocus: () => void (inBar.current = true),
            onBlur: (event: ReactFocusEvent<HTMLElement>) => void (inBar.current = event.currentTarget.contains(event.relatedTarget as Node | null)),
            onKeyDown: (event: ReactKeyboardEvent<HTMLElement>) => {
              // Not that of a menu opened from it, which is drawn elsewhere.
              if (event.key !== 'Escape' || event.defaultPrevented || !event.currentTarget.contains(event.target as Node)) return;
              event.preventDefault();
              event.stopPropagation();
              setChoosing(false);
            },
          },
          h('span', { className: 'pu-layers__many', 'aria-live': 'polite' }, chosenSaid(words, ordered, index, kinds)),
          h('div', { className: 'pu-layers__do' }, props.renderChoosing?.(ordered)),
          h(Button, { tone: 'quiet', onClick: () => setChoosing(false), children: words.done }),
        )
      : showPath ? h(PathFoot, { key: 'path', words, ordered, index, kinds, anyOpen, onCrumb: (id: string) => {
      anchor.current = id;
      select([id], 'replace');
      openToSelection([id]);
    }, onOpenTo: () => openToSelection(), onFoldEvery: foldEvery }) : null,
  );
}

/** The group of the first row in view, drawn at the tree's top; a press scrolls to it. A copy for the eye alone. */
function StickyHead(props: { row: TreeRow; kind: LayerKind; onPress(): void }): JSX.Element {
  const { row, kind } = props;
  return h(
    'div',
    { className: 'pu-layers__sticky', 'aria-hidden': true, onClick: props.onPress },
    h(
      'div',
      { className: 'pu-layerrow', 'data-sticky': '', 'data-pu-kind-hue': String(kind.hue), style: { '--pu-layerrow-depth': row.depth } as CSSProperties },
      h('span', { className: 'pu-layerrow__twist', 'data-open': '' }, h(ChevronRightIcon, { size: 'sm', className: 'pu-layerrow__chevron' })),
      h('span', { className: 'pu-layerrow__kind' }, drawIcon(row.node.icon ?? kind.icon)),
      h('span', { className: 'pu-layerrow__name', dir: 'auto' }, row.node.name),
    ),
  );
}

type FindBarProps = {
  words: LayersMessages;
  query: string;
  setQuery(q: string): void;
  field: { current: HTMLInputElement | null };
  nodes: readonly LayerNode[];
  kinds: Readonly<Record<string, LayerKind>>;
  kindsOn: ReadonlySet<string>;
  setKindsOn(next: ReadonlySet<string>): void;
  hits: readonly string[] | null;
  onAll(): void;
  close(): void;
  /** Whether the keyboard is in the bar. */
  onHeld(held: boolean): void;
};

/** ⌘ F: the field across the head, "N found" at its end, a chip per kind present (⇧ adds), and Select all found. */
function FindBar(props: FindBarProps): JSX.Element {
  const { words, query, kinds, kindsOn, hits } = props;
  const present = useMemo(() => {
    const seen = new Set<string>();
    const visit = (list: readonly LayerNode[]): void => {
      for (const n of list) {
        seen.add(n.kind);
        if (n.children) visit(n.children);
      }
    };
    visit(props.nodes);
    return [...seen];
  }, [props.nodes]);
  return h(
    'div',
    {
      className: 'pu-layers__find',
      onFocus: () => props.onHeld(true),
      onBlur: (event: ReactFocusEvent<HTMLElement>) => props.onHeld(event.currentTarget.contains(event.relatedTarget as Node | null)),
    },
    h(
      'label',
      { className: 'pu-layers__field' },
      h(SearchIcon, { size: 'sm' }),
      h('input', {
        ref: props.field,
        type: 'search',
        className: 'pu-layers__input',
        value: query,
        'aria-label': words.find,
        placeholder: words.find,
        spellCheck: false,
        onChange: (event: { currentTarget: HTMLInputElement }) => props.setQuery(event.currentTarget.value),
        onKeyDown: (event: ReactKeyboardEvent<HTMLInputElement>) => {
          if (event.key !== 'Escape') return;
          // Prevented either way: a browser empties a search field by itself at Esc, also during a composition, whose
          // Esc is the input method's.
          event.preventDefault();
          if (isComposed(event.nativeEvent)) return;
          event.stopPropagation();
          props.close();
        },
      }),
      hits ? h('span', { className: 'pu-layers__count', 'aria-live': 'polite' }, words.found(hits.length)) : null,
    ),
    h(
      'div',
      { className: 'pu-layers__chips', role: 'group', 'aria-label': words.kinds },
      present.map((key) => {
        const kind = kinds[key] ?? unmapped(key);
        const on = kindsOn.has(key);
        return h(IconButton, {
          key,
          icon: kind.icon,
          label: kind.name,
          pressed: on,
          className: 'pu-layers__chip',
          'data-pu-kind-hue': String(kind.hue),
          onClick: (event: ReactMouseEvent) => {
            const next = new Set(event.shiftKey ? kindsOn : []);
            if (on) next.delete(key);
            else next.add(key);
            props.setKindsOn(next);
          },
        } as Parameters<typeof IconButton>[0]);
      }),
      h(
        'button',
        { type: 'button', className: 'pu-layers__all', ...pressKeys, disabled: !hits || hits.length === 0, onClick: props.onAll },
        words.selectFound,
      ),
    ),
  );
}

type PathFootProps = {
  words: LayersMessages;
  ordered: readonly string[];
  index: ReturnType<typeof indexTree>;
  kinds: Readonly<Record<string, LayerKind>>;
  anyOpen: boolean;
  onCrumb(id: string): void;
  onOpenTo(): void;
  onFoldEvery(): void;
};

/** How many are chosen, and of what kinds. */
function chosenSaid(words: LayersMessages, ordered: readonly string[], index: ReturnType<typeof indexTree>, kinds: Readonly<Record<string, LayerKind>>): string {
  if (!ordered.length) return words.nothingSelected;
  const keys = [...new Set(ordered.map((id) => index.get(id)?.node.kind ?? ''))];
  return words.selectedCount(ordered.length, keys.length === 1 ? words.allKind((kinds[keys[0]!] ?? unmapped(keys[0]!)).name) : words.kindsCount(keys.length));
}

/** The foot: the selection's groups as buttons (past three, "…" and the last two), then two tools. */
function PathFoot(props: PathFootProps): JSX.Element {
  const { words, ordered, index, kinds } = props;
  let body: ReactNode;
  if (ordered.length === 1) {
    const chain: string[] = [];
    for (let at: string | null = ordered[0]!; at !== null; at = index.get(at)?.parent ?? null) chain.unshift(at);
    const shown: (string | null)[] = chain.length > 3 ? [null, ...chain.slice(-2)] : chain;
    const nameOf = (id: string): string => index.get(id)?.node.name ?? id;
    body = shown.map((id, i) =>
      h(
        'span',
        { key: id ?? '…', className: 'pu-layers__part' },
        i ? h(ChevronRightIcon, { size: 'sm', className: 'pu-layers__sep' }) : null,
        h(
          'button',
          {
            type: 'button',
            className: 'pu-layers__crumb',
            ...pressKeys,
            'data-last': i === shown.length - 1 || undefined,
            'aria-current': i === shown.length - 1 ? 'location' : undefined,
            'aria-label': id === null ? chain.slice(0, -2).map(nameOf).join(', ') : undefined,
            onClick: () => props.onCrumb(id ?? chain[0]!),
          },
          id === null ? '…' : nameOf(id),
        ),
      ),
    );
  } else body = h('span', { className: 'pu-layers__many' }, chosenSaid(words, ordered, index, kinds));
  return h(
    'div',
    { className: 'pu-layers__foot' },
    h('nav', { className: 'pu-layers__path', 'aria-label': words.path }, body),
    h(IconButton, { icon: TargetIcon, label: words.openToSelection, keys: '⌥ ⇧ L', onClick: props.onOpenTo }),
    h(IconButton, { icon: CollapseIcon, label: props.anyOpen ? words.foldAll : words.openAll, keys: '⌥ L', onClick: props.onFoldEvery }),
  );
}
