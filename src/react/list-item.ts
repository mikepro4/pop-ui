'use client';
// ListItem: one item of a list of a thing's parts (a paint, a shadow, a light): a grip to put it in order, a lead, its
// name, its one inline control, its toggles and a ⋯ menu that removes it. ListItem.List holds the items: it chooses,
// orders and parts them with straight lines.
//
// The list speaks only in ids, never in places, so whatever a consumer keys or links by an item's id goes with the item
// through any reorder. It keeps no copy of the order: it comes in, every change goes out. A move is one commit of the
// whole new order from the order before; choosing is never a step of history. A drag sends nothing until it ends: the
// lifted rows and the line are drawn as it goes, and the drop lands where that line last showed (the layers' rules).
//
// The list is one tab stop, the item in hand: ⇥ goes from it to its control, then its actions, then out of the list, so
// the controls of every other item are kept out of the tab order while they are not in hand.
import {
  createContext,
  createElement as h,
  Fragment,
  useCallback,
  useContext,
  useEffect,
  useId,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type Ref,
} from 'react';
import { GripIcon, MoreIcon } from '../icons/icons.ts';
import { announce } from './announce.ts';
import { pressKeys } from './button.ts';
import { HOLD_MOST, useCommitHold } from './commit-hold.ts';
import { isComposed } from './composed.ts';
import { isDeleteKey } from './delete-key.ts';
import { scrollByEdge, scrollerRound, showRow } from './drag-scroll.ts';
import { focusIsIn, inItsPlace } from './focus.ts';
import { nextGesture } from './gesture.ts';
import { isDragging, onceLifted } from './hold.ts';
import { IconButton } from './icon-button.ts';
import { ariaKeys, useKeyPlatform } from './key-hint.ts';
import { diamond } from './keyframe.ts';
import { moveLayers, stepLayers, type LayerNode } from './layer-tree-model.ts';
import { byPointer } from './lift-guard.ts';
import { useListsMessages } from './lists-messages.ts';
import { controlAt } from './menu-host.ts';
import type { MenuEntry } from './menu.ts';
import { useMessages } from './messages-provider.ts';
import { isMenuKey, placeAt, placeOf, useOwnMenu } from './part-menu.ts';
import { cx, joinRefs, useBrowserLayoutEffect } from './parts.ts';
import { useSettling } from './settling.ts';
import { tabsOnlyIn } from './tabs-in-hand.ts';
import { Tooltip } from './tooltip.ts';
import type { Commit } from './types.ts';
import { useLongPress } from './use-long-press.ts';
import { usePointerDrag } from './use-pointer-drag.ts';
import type { Keyed } from './value.ts';

export type ListItemProps = {
  /** The item's lasting id: keys, links and menus address the item by it, never by its place. */
  id: string;
  label: string;
  /** Before the name: a swatch, a kind tile. A mark, which takes no press of its own: under a finger the grip's target
   *  reaches over it. */
  lead?: ReactNode;
  /** One inline control (its strength), before the actions, `--pu-listitem-control` wide. A hold on it, or on any button of the item, is its
   *  own and never lifts the item: the grip, the name and the item's bare ground do. */
  children?: ReactNode;
  /** Toggles as IconButtons (hide, lock), in kept space; one that is on (`pressed`) shows at rest. */
  actions?: ReactNode;
  /** For an item alone, or in a list that is not given `selected`. */
  selected?: boolean;
  /** Keys in time somewhere in this item: the key diamond as a mark. */
  keyed?: Keyed;
  /** Switched off (hidden): the name in the disabled ink. */
  off?: boolean;
  /**
   * The ⋯ menu's lines before Remove (Duplicate, Move to top). Inside a context-menu provider the registry's `extend`
   * lines for a `listitem` follow them. false: no lines of the item's own, Remove neither (⌫ still removes); inside a
   * provider the registry's menu for a `listitem` answers. Either way the item is chosen first.
   */
  menu?: readonly MenuEntry[] | false;
  /** Remove: the ⋯ menu's last line, in the danger ink, and ⌫. Left out, no Remove (unless the list's `onRemove` is
   *  given). Return `false` when you keep it, or ask first: the keyboard stays on it, and it can be asked for again
   *  at once. */
  onRemove?(): void;
  /** true, or the reason, shown on rest: not choosable, carried or removed, its control and its actions still. */
  disabled?: boolean | string;
  className?: string;
  ref?: Ref<HTMLDivElement>;
};

export type ListItemsProps = {
  /** Names the list: "Lights". */
  label: string;
  /** The items' ids in their order. */
  order: readonly string[];
  /** One commit per move: value the new order, from the order before. Left out, no grips and no drag. */
  onMove?(commit: Commit<readonly string[]>): void;
  /**
   * Whether these may go there: `value`, the order they would leave, from the order before. true, or why not in words:
   * then nothing moves, and the words are shown where they would have gone and said. Asked as a carry goes on, once for
   * each place it comes to, and once for a move by the keys.
   */
  mayMove?(move: { ids: readonly string[]; value: readonly string[]; from: readonly string[] }): true | string;
  /** Selecting: an item pressed, ⇧ a range, ⌘ one in or out. */
  selected?: readonly string[];
  onSelect?(ids: string[], how: 'replace' | 'add' | 'toggle' | 'range'): void;
  /** Several at once (default true). */
  multiple?: boolean;
  /**
   * One act of removing, however many items it takes out: every id in one call, so that it can be one step of history.
   * Given, it is called in place of the items' own onRemove, which each hear one call. Items asked for and still here
   * are not asked for again for 400 ms (a store that applies it late). Return `false` when you keep them, some of them,
   * or ask first: the keyboard stays on the item it was on, and they can be asked for again at once. Should that item
   * leave after all, the keyboard goes to the one in its place.
   */
  onRemove?(ids: readonly string[]): void;
  /** Whether these may be taken out: true, or why not in words, which are shown by the item and said; then neither onRemove
   *  is called. */
  mayRemove?(ids: readonly string[]): true | string;
  /** Items still coming: drawn as that many still rows. */
  loading?: number;
  children?: ReactNode;
  className?: string;
  ref?: Ref<HTMLDivElement>;
};

/** What the list knows of an item, by its id: told by the item as it is drawn. */
type Entry = { label: string; selected: boolean; disabled: boolean | string; remove: (() => unknown) | undefined; row: HTMLElement | null };

/** What an item reads of the list it stands in. */
type InList = {
  entries: Map<string, Entry>;
  /** The chosen ids, when the list is given them. */
  chosen: ReadonlySet<string> | null;
  /** The item in hand: the list's one tab stop. */
  stop: string | null;
  /** The ids a drag or a finger's hold has lifted. */
  lifted: ReadonlySet<string>;
  movable: boolean;
  removable: boolean;
  /** Its menu opens: it is chosen first, unless it is one of the chosen. */
  menuOpens(id: string): void;
  lift(id: string): void;
  /** The menu's Remove: every chosen item when this is one of them, else it alone. */
  remove(id: string): void;
};
const ListContext = createContext<InList | null>(null);

const NOTHING: ReadonlySet<string> = new Set();
const ROW = '.pu-listitem__row';
/** What a press inside an item's control presses, rather than the item. */
const PRESSED = 'label, button, a[href], select, summary, input:is([type="checkbox"], [type="radio"]), [role="button"], [role="switch"], [role="checkbox"], [role="radio"], [role="tab"], [role="option"]';
/** What takes the keyboard for a while, and gives it back. */
const OVER = 'dialog, [role="dialog"], [role="alertdialog"], [role="menu"], .pu-sheet';
/** How long (ms) the words of what was refused stay. */
const WHY_MS = 3000;
/** Travel (px) past which a press on an item's control was a scrub, not a press. */
const STILL = 3;

/** The order as the layers' model reads it, so that a move and a step are worked out once for both. */
const asNodes = (order: readonly string[]): LayerNode[] => order.map((id) => ({ id, kind: '', name: '' }));
const never = (): boolean => false;

type Drop = { target: string; where: 'before' | 'after' };
type Press = {
  /** The list's own window, whose frames a carry asks for. */
  view: Window;
  pointerId: number;
  id: string;
  grip: boolean;
  /** How high on the screen the pointer is now; the list's top and scale as the press began. */
  clientY: number;
  top: number;
  scale: number;
  ids: string[];
  drop: Drop | null;
  /** Why it may not go there, and the place that was asked of. */
  why: string | null;
  asked: string;
  edge: number;
  frame: number;
};

/** The list that orders, chooses and parts the items with lines: ListItem.List. */
export function ListItems(props: ListItemsProps): JSX.Element {
  const { label, order, multiple = true, loading = 0 } = props;
  const words = useListsMessages();
  const latest = useRef(props);
  latest.current = props;
  const root = useRef<HTMLDivElement | null>(null);
  const line = useRef<HTMLElement | null>(null);
  const entries = useRef(new Map<string, Entry>()).current;

  // A move begins from the order in force: the one given, or inside <HoldCommits> a move the application has not
  // applied yet (commit-hold.ts).
  const hold = useCommitHold<readonly string[]>(() => root.current?.ownerDocument.defaultView);
  hold.read(order);
  const orderNow = (): readonly string[] => hold.read(latest.current.order);

  const chosen = useMemo(() => (props.selected ? new Set(props.selected) : null), [props.selected]);
  /** The chosen ids, in the list's order: only those that can be. */
  const chosenNow = (): string[] => {
    const given = latest.current.selected;
    return latest.current.order.filter((id) => (given ? given.includes(id) : entries.get(id)?.selected) && !entries.get(id)?.disabled);
  };

  const [focused, setFocused] = useState<string | null>(null);
  // The tab stop: the item last in hand, else the first chosen, else the first.
  const stopOf = (): string | null => {
    if (focused !== null && order.includes(focused)) return focused;
    return order.find((id) => (chosen ? chosen.has(id) : entries.get(id)?.selected)) ?? order[0] ?? null;
  };
  const stop = stopOf();
  const [, redraw] = useState(0);
  useBrowserLayoutEffect(() => {
    // The items' own `selected` is known once they are drawn.
    if (stopOf() !== stop) redraw((n) => n + 1);
  });
  const anchor = useRef<string | null>(null);

  const itemOf = (row: Element | null): HTMLElement | null => (row?.parentElement?.parentElement === root.current ? (row.parentElement as HTMLElement) : null);
  /** The item of this list an element of the page stands in, and in which part of it; null for anything drawn elsewhere
   *  (a menu's line, a sheet), whose events React passes up through the item. `inner`: it stands in an item of a list
   *  inside this one, whose presses are that list's. */
  const at = (target: EventTarget | null): { id: string; part: 'row' | 'grip' | 'control' | 'acts'; inner: boolean } | null => {
    const el = target as Element | null;
    const nearest = el?.closest?.<HTMLElement>(ROW) ?? null;
    for (let row = nearest; row; row = row.parentElement?.closest<HTMLElement>(ROW) ?? null) {
      const id = itemOf(row)?.dataset.id;
      if (id === undefined) continue;
      const within = (part: string): boolean => Array.from(row.children).some((c) => c.classList.contains(part) && c.contains(el));
      return { id, inner: row !== nearest, part: within('pu-listitem__grip') ? 'grip' : within('pu-listitem__control') ? 'control' : within('pu-listitem__acts') ? 'acts' : 'row' };
    }
    return null;
  };
  /** The item that has the keyboard, on itself, its grip or its buttons, and the order it stands in; `over`, what has
   *  taken the keyboard from it for a while (a menu, a dialog). Nothing for its control: what is typed there is never
   *  heard by another item. */
  const keyboardOn = useRef<{ id: string; order: readonly string[]; over?: Element } | null>(null);
  // Whether that item, or what took it from there, has the keyboard still: read before the drawing changes the page. (A
  // menu closed by a press on the page has given it to nothing, and an item taken away with the keyboard on it was never
  // left: the list has no more to say of either.)
  const isOurs = (): boolean => {
    const { id, over } = keyboardOn.current ?? {};
    return [over, entries.get(id!)?.row].some((el) => el?.contains(el.ownerDocument.activeElement));
  };
  const ours = isOurs();
  /** Takes note of the item that has the keyboard, the list's tab stop from now on; gives its row. */
  const hasIt = (id: string): HTMLElement | null | undefined => {
    setFocused(id);
    keyboardOn.current = { id, order: latest.current.order };
    return entries.get(id)?.row;
  };
  /** Gives an item the keyboard now; `show`, and brings it into view by scrolling the list alone. */
  const focusRow = (id: string, show = true): void => {
    if (!entries.get(id)?.row) return;
    const row = hasIt(id)!;
    row.focus({ preventScroll: true });
    if (show) showRow(scrollerRound(root.current), row);
  };

  /** The item in the place of that one: itself if it stays, else the next after it that does, else the last before it.
   *  (One still drawn, on its way out, stays no more.) */
  const inPlaceOf = (id: string, order: readonly string[]): string | undefined => {
    const stays = (x: string): boolean => latest.current.order.includes(x) && entries.has(x) && entries.get(x)!.disabled !== true && !isAsked(x);
    const at = order.indexOf(id);
    return order.slice(at).find(stays) ?? order.slice(0, at).findLast(stays);
  };
  /** The item in the place of the one that had the keyboard last. */
  const inPlace = (): string | undefined => keyboardOn.current ? inPlaceOf(keyboardOn.current.id, keyboardOn.current.order) : undefined;

  // -------------------------------------------------------------------------------------------- choosing
  const select = (ids: string[], how: 'replace' | 'add' | 'toggle' | 'range'): void => latest.current.onSelect?.(ids, how);
  const rangeTo = (id: string): string[] => {
    const all = latest.current.order;
    const a = all.indexOf(anchor.current ?? id);
    const b = all.indexOf(id);
    return all.slice(Math.min(a < 0 ? b : a, b), Math.max(a, b) + 1).filter((x) => !entries.get(x)?.disabled);
  };
  const choose = (id: string, event: { shiftKey?: boolean; metaKey?: boolean; ctrlKey?: boolean } = {}): void => {
    askAnew(id);
    if (entries.get(id)?.disabled) return;
    const now = chosenNow();
    if (multiple && event.shiftKey && anchor.current !== null && order.includes(anchor.current)) {
      select(rangeTo(id), 'range');
      return;
    }
    anchor.current = id;
    if (event.metaKey || event.ctrlKey) {
      const next = now.includes(id) ? now.filter((x) => x !== id) : multiple ? [...now, id] : [id];
      select(next, 'toggle');
      // A press on the one chosen item changes nothing: no choice is sent again.
    } else if (now.length !== 1 || now[0] !== id) select([id], 'replace');
  };

  // -------------------------------------------------------------------------------------------- the moves
  /** What an act on an item carries: every chosen item when it is one of them, else it alone. */
  const carriedWith = (id: string): string[] => {
    const now = chosenNow();
    return now.includes(id) ? now : entries.get(id)?.disabled ? [] : [id];
  };
  /** Why a move is refused, in the application's words; null when it may be made. */
  const whyNot = (next: readonly LayerNode[] | null, ids: readonly string[]): string | null => {
    const from = orderNow();
    const value = next?.map((n) => n.id);
    if (!latest.current.mayMove || !value || value.every((id, i) => id === from[i])) return null;
    const answer = latest.current.mayMove({ ids, value, from });
    return answer === true ? null : answer;
  };
  const note = useRef<HTMLElement | null>(null);
  const noteEnds = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(noteEnds.current), []);
  /** Shows why at a height of the list, inside it; null: no more. */
  const placeNote = (why: string | null, y = 0): void => {
    clearTimeout(noteEnds.current);
    const el = note.current;
    if (!el) return;
    el.hidden = why === null;
    el.textContent = why;
    if (why !== null) el.style.top = `${Math.max(0, Math.min(root.current!.offsetHeight - el.offsetHeight, y - el.offsetHeight / 2))}px`;
  };
  /** A move or a removing that was refused: said, and its words stay a while. */
  const refuse = (why: string): void => {
    announce(why, root.current?.ownerDocument);
    noteEnds.current = setTimeout(() => placeNote(null), WHY_MS);
  };
  /** Sends a move, if anything moved, and says where the first of them stands now. */
  const commitMove = (next: readonly LayerNode[] | null, ids: readonly string[], gesture: string): boolean => {
    const { onMove, label: name } = latest.current;
    const from = orderNow();
    const value = next?.map((n) => n.id);
    if (!onMove || !value || value.every((id, i) => id === from[i])) return false;
    const first = ids[0]!;
    hold.keep({ value, from });
    const answer: unknown = onMove({ value, from, gesture, label: words.reorder(ids.length === 1 ? (entries.get(first)?.label ?? name) : name) });
    hold.answer(answer);
    // Refused outright: nothing moved, and nothing is said.
    if (answer !== false) announce(words.movedTo(entries.get(first)?.label ?? '', value.indexOf(first) + 1, value.length), root.current?.ownerDocument);
    return true;
  };
  // Items moved by the keys are followed: once the order asked for has come, the item in hand is brought into view.
  const follow = useRef<{ id: string; order: string } | null>(null);
  const said = order.join('\n');
  useBrowserLayoutEffect(() => {
    const f = follow.current;
    follow.current = null;
    const row = f && f.order === said ? entries.get(f.id)?.row : null;
    if (row) showRow(scrollerRound(root.current), row);
  }, [said]);
  const nudge = (id: string, ids: readonly string[], by: -1 | 1): void => {
    const next = stepLayers(asNodes(orderNow()), ids, by, never);
    const why = whyNot(next, ids);
    const row = entries.get(id)?.row;
    placeNote(why, row ? row.parentElement!.offsetTop + (by > 0 ? row.offsetHeight : 0) : 0);
    if (why !== null) return refuse(why);
    if (commitMove(next, ids, nextGesture('key'))) follow.current = { id, order: next!.map((n) => n.id).join('\n') };
  };

  // --------------------------------------------------------------------------------------------- removing
  /** Asked to be taken out, and when: a store that has not answered yet is not asked again. Until a slow one would have
   *  answered, the application says it keeps the item, the item is pressed, reached or its menu opened anew, or it has
   *  left (and may come back by an undo). */
  const asked = useRef(new Map<string, number>()).current;
  const isAsked = (id: string): boolean => performance.now() - (asked.get(id) ?? -Infinity) < HOLD_MOST;
  const askAnew = (id: string): void => {
    if (asked.has(id)) asked.clear();
  };
  const removes = (id: string): boolean => {
    const e = entries.get(id);
    return Boolean(e && !e.disabled && (latest.current.onRemove || e.remove));
  };
  /** One act. The keyboard, if one that goes has it still, is given to the item in its place at once, so that a store
   *  that is slow to take it out loses no key: never from an item that is kept, nor from where the application put it. */
  const remove = (ids: readonly string[]): void => {
    const all = latest.current.order;
    const going = all.filter((id) => ids.includes(id) && removes(id) && !isAsked(id));
    if (!going.length) return;
    const why = latest.current.mayRemove?.(going) ?? true;
    if (why !== true) {
      const row = entries.get(going[0]!)?.row;
      placeNote(why, row ? row.parentElement!.offsetTop + row.offsetHeight / 2 : 0);
      return refuse(why);
    }
    for (const id of going) asked.set(id, performance.now());
    const asOne: ((ids: readonly string[]) => unknown) | undefined = latest.current.onRemove;
    const acts = going.map((id) => [id, entries.get(id)?.remove] as const);
    const kept = asOne ? (asOne(going) === false ? going : []) : acts.filter(([, act]) => act?.() === false).map(([id]) => id);
    for (const id of kept) asked.delete(id);
    const active = root.current?.ownerDocument.activeElement ?? null;
    const held = going.find((id) => !kept.includes(id) && entries.get(id)?.row?.contains(active));
    const next = held === undefined ? undefined : inPlaceOf(held, all);
    if (next !== undefined) focusRow(next);
  };

  // --------------------------------------------------------------------------------------------- the drag
  const pressed = useRef<Press | null>(null);
  const [lifted, setLifted] = useState<ReadonlySet<string>>(NOTHING);
  const liftedNow = useRef(lifted);
  liftedNow.current = lifted;
  const swallowClick = useRef(false);
  const placeLine = (y: number | null): void => {
    const el = line.current;
    if (!el) return;
    el.hidden = y === null;
    if (y !== null) el.style.top = `${y}px`;
  };
  /** Aims the drop at the boundary nearest the pointer, and draws the line there. */
  const aim = (): void => {
    const p = pressed.current;
    const list = root.current;
    if (!p || !list) return;
    // Nothing carried is left: no line.
    if (!p.ids.length) {
      p.drop = null;
      p.why = null;
      placeLine(null);
      placeNote(null);
      return;
    }
    const rows = latest.current.order.flatMap((id) => {
      const row = entries.get(id)?.row;
      return row ? [{ id, box: row.getBoundingClientRect() }] : [];
    });
    if (!rows.length) return;
    const under = rows.findIndex((r) => p.clientY < r.box.top + r.box.height / 2);
    const i = under < 0 ? rows.length : under;
    const stays = (r: { id: string }): boolean => !p.ids.includes(r.id);
    const next = rows.slice(i).find(stays);
    const last = rows.slice(0, i).findLast(stays);
    p.drop = next ? { target: next.id, where: 'before' } : last ? { target: last.id, where: 'after' } : null;
    const y = i < rows.length ? rows[i]!.box.top : rows[i - 1]!.box.bottom;
    const height = (y - list.getBoundingClientRect().top) / p.scale;
    // A place it may not go to has no line: the reason stands there.
    const place = p.drop ? `${p.drop.where} ${p.drop.target}\n${latest.current.order.join('\n')}` : '';
    if (place !== p.asked) p.why = p.drop && whyNot(moveLayers(asNodes(orderNow()), p.ids, p.drop), p.ids);
    p.asked = place;
    placeLine(p.drop && p.why === null ? height : null);
    placeNote(p.why, height);
  };
  // Items changed from outside under a drag: aimed again at what is under the pointer now, the line drawn there in the
  // same frame, so it still says where the drop lands. What it aimed at gone, or what is carried: the line goes.
  useBrowserLayoutEffect(() => {
    for (const id of asked.keys()) if (!order.includes(id)) asked.delete(id);
    const was = keyboardOn.current;
    if (was && order.includes(was.id)) was.order = order;
    else if (was) {
      // Taken out with the keyboard on it, whoever did it; or the one in its place is drawn by the very element that has it
      // (items keyed by their place), which nobody told the list. Nobody pressed a key: it stays where it is scrolled to.
      const doc = root.current!.ownerDocument;
      const next = inPlace();
      if (next !== undefined && ((ours && focusIsIn(doc, entries.get(was.id)?.row ?? null)) || entries.get(next)!.row === doc.activeElement)) focusRow(next, false);
    }
    const p = pressed.current;
    if (!p) return;
    p.ids = p.ids.filter((id) => order.includes(id));
    if (!p.drop) return;
    if (p.ids.length && order.includes(p.drop.target)) {
      aim();
      return;
    }
    p.drop = null;
    p.why = null;
    placeLine(null);
    placeNote(null);
  }, [said]);
  const carrying = useRef(false);
  const endDrag = (): void => {
    const p = pressed.current;
    if (p?.frame) p.view.cancelAnimationFrame(p.frame);
    pressed.current = null;
    carrying.current = false;
    placeLine(null);
    setLifted(NOTHING);
  };
  // Near the top or the foot of the box that scrolls the list, it scrolls under a held item.
  const autoscroll = (): void => {
    const p = pressed.current;
    // Ended, or the list taken away under it: no further frame is asked for.
    if (!p || !root.current) return;
    const box = scrollerRound(root.current);
    if (box && scrollByEdge(box, p.clientY, p.edge)) aim();
    p.frame = p.view.requestAnimationFrame(autoscroll);
  };
  const settling = useSettling(root, ':scope > .pu-listitem', useMemo(() => ({ ids: order, all: new Set(order) }), [said]), { pressed: '.pu-listitem__row' });
  const dragging = usePointerDrag<HTMLDivElement>({
    afterHold: true,
    // A finger's carry comes after its hold, when the system's swipe from the side of the screen is over.
    edge: 0,
    onPress: () => {
      swallowClick.current = false;
    },
    onStart: (point) => {
      const p = pressed.current;
      const list = root.current;
      if (!p || !list || !latest.current.onMove) return false;
      // A mouse or a pen carries by the grip; what a hold has lifted is carried from anywhere on it.
      if (!p.grip && point.pointerType !== 'touch' && !liftedNow.current.has(p.id)) return false;
      p.ids = carriedWith(p.id);
      if (!p.ids.length) return false;
      settling.stop();
      p.edge = parseFloat(getComputedStyle(list).getPropertyValue('--pu-listitem-scroll-edge')) || 24;
      carrying.current = true;
      setLifted(new Set(p.ids));
      p.frame = p.view.requestAnimationFrame(autoscroll);
      return true;
    },
    onMove: (point) => {
      const p = pressed.current;
      // The point of the release itself (the pointer's drag is over by then), or a move that never had its frame: no
      // line was drawn there, so it aims at nothing new. The drop lands where the line last showed.
      if (!p || !isDragging(p.pointerId)) return;
      p.clientY = p.top + point.y * p.scale;
      aim();
    },
    onEnd: (point, moved) => {
      const p = pressed.current;
      if (moved && p) {
        swallowClick.current = true;
        if (p.why !== null) refuse(p.why);
        else if (p.drop && p.ids.length) {
          settling.drop((id) => p.ids.includes(id));
          if (!commitMove(moveLayers(asNodes(orderNow()), p.ids, p.drop), p.ids, point.gesture)) settling.stop();
        }
      }
      endDrag();
    },
    onCancel: () => {
      endDrag();
      placeNote(null);
    },
  });
  // The list's element, and the drag's listeners on it: bound once (a ref made anew each render would bind them again).
  const bindDrag = dragging.ref;
  const rootRef = useCallback(
    (el: HTMLDivElement | null) => {
      root.current = el;
      bindDrag(el);
      // Asked by a menu or a dialog opened from an item, as it closes and finds that item gone. It gives the keyboard in the
      // middle of a drawing, when the list hears nothing: noted here.
      if (el) {
        inItsPlace.set(el, () => {
          const next = inPlace();
          return next === undefined ? null : hasIt(next);
        });
      }
    },
    [bindDrag],
  );
  useImperativeHandle(props.ref, () => root.current!);
  /** A press on a control that travelled was its own (a scrub), not a press on the item. */
  const began = useRef({ x: 0, y: 0 });
  const onPointerDownCapture = (event: ReactPointerEvent<HTMLDivElement>): void => {
    began.current = { x: event.clientX, y: event.clientY };
    const list = root.current;
    if (event.button !== 0) return;
    // A press before this one that ended as a swipe told nobody.
    pressed.current = null;
    const hit = at(event.target);
    if (!list || !hit || hit.inner) return;
    const view = list.ownerDocument.defaultView;
    if (!view) return;
    const box = list.getBoundingClientRect();
    pressed.current = {
      view,
      pointerId: event.pointerId,
      id: hit.id,
      grip: hit.part === 'grip',
      clientY: event.clientY,
      top: box.top,
      scale: list.offsetHeight > 0 && box.height > 0 ? box.height / list.offsetHeight : 1,
      ids: [],
      drop: null,
      why: null,
      asked: '',
      edge: 24,
      frame: 0,
    };
  };

  // ------------------------------------------------------------------------------------------- the presses
  const onClick = (event: ReactMouseEvent<HTMLDivElement>): void => {
    if (swallowClick.current) {
      swallowClick.current = false;
      // The click a pointer makes as it lets go of a carry; one by the keyboard or a reader is a press of its own.
      if (byPointer(event.nativeEvent)) return;
    }
    const hit = at(event.target);
    if (!hit || hit.inner || hit.part === 'acts') return;
    if (hit.part === 'control') {
      // A plain press on the control's well chooses the item; a scrub, a press with a key held and a press on a button
      // of it are the control's own.
      const travel = Math.hypot(event.clientX - began.current.x, event.clientY - began.current.y);
      if (travel > STILL || event.shiftKey || event.metaKey || event.ctrlKey || event.altKey || (event.target as Element).closest(PRESSED)) return;
      choose(hit.id);
      return;
    }
    // The grip is a button; the keys that move the item are heard from the item too.
    if (hit.part === 'grip') focusRow(hit.id);
    choose(hit.id, event);
  };
  const onFocus = (event: { target: EventTarget }): void => {
    const hit = at(event.target);
    if (!hit) return;
    askAnew(hit.id);
    if (hit.id !== focused) setFocused(hit.id);
    keyboardOn.current = hit.part === 'control' ? null : { id: hit.id, order: latest.current.order };
  };
  /** The browser's own dialog has closed: it finds nobody to give the keyboard back to when the item it was opened from has
   *  left meanwhile. (One function for good: an element is given it once, however often the keyboard goes there.) */
  const dialogClosed = useRef((event: Event): void => {
    const over = event.currentTarget as Element;
    const next = inPlace();
    if (next !== undefined && focusIsIn(over.ownerDocument, over)) focusRow(next);
  }).current;
  const onBlur = (event: { target: EventTarget; relatedTarget: EventTarget | null }): void => {
    const was = keyboardOn.current;
    const over = (event.relatedTarget as Element | null)?.closest(OVER);
    // To a dialog or a menu, which gives it back.
    if (over && !over.contains(root.current)) {
      if (!was || was.over === over) return;
      keyboardOn.current = { ...was, over };
      over.addEventListener('close', dialogClosed, { once: true });
      // To something else of the page, or to nothing by a press on it: no longer the list's to give on. (A window left for
      // another keeps it.)
    } else if (at(event.target) && root.current?.ownerDocument.activeElement === root.current?.ownerDocument.body) keyboardOn.current = null;
  };

  // ---------------------------------------------------------------------------------------------- the keys
  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    const hit = at(event.target);
    // The keys are the item's and its grip's; its control and its buttons keep their own.
    if (event.defaultPrevented || !hit || (hit.part !== 'row' && hit.part !== 'grip') || isComposed(event.nativeEvent)) return;
    settling.key(event);
    const { key } = event;
    const { id } = hit;
    if (event.metaKey || event.ctrlKey) return;
    const all = order.filter((x) => entries.has(x) && (entries.get(x)?.disabled !== true || x === id));
    const here = all.indexOf(id);
    let to: string | undefined;
    if (key === 'ArrowDown' || key === 'ArrowUp') {
      const by = key === 'ArrowDown' ? 1 : -1;
      if (event.altKey) {
        event.preventDefault();
        event.stopPropagation();
        // One commit a press: a held key's repeats move nothing more. From a grip, what a drag of it would carry.
        if (event.repeat || !props.onMove) return;
        const now = chosenNow();
        nudge(id, hit.part === 'row' && now.length ? now : carriedWith(id), by);
        return;
      }
      to = all[here + by];
    } else if (event.altKey) return;
    else if (key === 'Home') to = all[0];
    else if (key === 'End') to = all[all.length - 1];
    else if (isDeleteKey(event)) {
      const now = chosenNow();
      // With a choice to make, only what is chosen; in a list that does not choose, the item in hand.
      const ids = now.length || props.onSelect ? now : [id];
      if (!ids.some(removes)) return;
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) remove(ids);
      return;
    } else if (key === ' ' && hit.part === 'row') {
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) choose(id);
      return;
    } else return;
    event.preventDefault();
    event.stopPropagation();
    if (to === undefined || to === id) return;
    if (event.shiftKey && multiple) {
      if (anchor.current === null || !order.includes(anchor.current)) anchor.current = id;
      focusRow(to);
      select(rangeTo(to), 'range');
      return;
    }
    focusRow(to);
    // An item that is off and says why takes the keyboard, so that the reason is heard; the choice stays.
    choose(to);
  };

  // The controls of the items not in hand are out of the tab order.
  const inHand = useRef<string | null>(stop);
  inHand.current = stop;
  const tabs = useRef<ReturnType<typeof tabsOnlyIn> | null>(null);
  useBrowserLayoutEffect(() => {
    if (!root.current) return;
    tabs.current = tabsOnlyIn(root.current, '.pu-listitem__control, .pu-listitem__acts', (el) => at(el)?.id === inHand.current);
    return () => {
      tabs.current?.stop();
      tabs.current = null;
    };
  }, []);
  useBrowserLayoutEffect(() => tabs.current?.again(), [stop]);

  const context: InList = {
    entries,
    chosen,
    stop,
    lifted,
    movable: Boolean(props.onMove),
    removable: Boolean(props.onRemove),
    menuOpens: (id) => {
      askAnew(id);
      setFocused(id);
      if (!carrying.current) setLifted(NOTHING);
      if (!chosenNow().includes(id)) choose(id);
    },
    lift: (id) => {
      setLifted(new Set(carriedWith(id)));
      onceLifted(root.current?.ownerDocument.defaultView, () => {
        if (!carrying.current) setLifted(NOTHING);
      });
    },
    remove: (id) => remove(carriedWith(id)),
  };
  return h(
    ListContext.Provider,
    { value: context },
    settling.before,
    h(
      'div',
      {
        ref: rootRef,
        role: 'list',
        'aria-label': label,
        'aria-busy': loading > 0 || undefined,
        className: cx('pu-listitems', props.className),
        onPointerDownCapture,
        onClick,
        onFocus,
        onBlur,
        onKeyDown,
      },
      loading > 0
        ? Array.from({ length: loading }, (_, i) =>
            h('div', { key: i, className: 'pu-listitem', 'aria-hidden': true }, h('div', { className: 'pu-listitem__row pu-listitem__row--coming' }, h('span', { className: 'pu-skeleton' }))),
          )
        : props.children,
      h('i', { ref: line, className: 'pu-listitems__drop', hidden: true, 'aria-hidden': true }),
      props.mayMove || props.mayRemove ? h('span', { ref: note, className: 'pu-listitems__why', hidden: true, 'aria-hidden': true }) : null,
    ),
  );
}

function Item(props: ListItemProps): JSX.Element {
  const { id, label, lead, children, actions, keyed = 'none', off = false, menu, onRemove, disabled = false } = props;
  const list = useContext(ListContext);
  const words = useListsMessages();
  const messages = useMessages();
  const platform = useKeyPlatform();
  const said = useId();
  const row = useRef<HTMLDivElement | null>(null);
  const latest = useRef({ props, list });
  latest.current = { props, list };
  const chosen = list?.chosen ? list.chosen.has(id) : Boolean(props.selected);
  const reason = typeof disabled === 'string' ? disabled : undefined;
  const stands = disabled !== false;

  // What the list knows of it, as drawn now; known without a gap until it leaves, for what asks in the middle of a
  // drawing (a sheet that closes, and gives the keyboard back).
  const entries = list?.entries;
  useBrowserLayoutEffect(() => {
    entries?.set(id, { label, selected: Boolean(props.selected), disabled, remove: onRemove && (() => latest.current.props.onRemove?.()), row: row.current });
  });
  useBrowserLayoutEffect(() => {
    const mine = row.current;
    return () => {
      if (entries?.get(id)?.row === mine) entries?.delete(id);
    };
  }, [entries, id]);

  // --------------------------------------------------------------------------------------------- the menu
  const removable = !stands && (Boolean(onRemove) || Boolean(list?.removable));
  const lines: readonly MenuEntry[] | false =
    menu === false
      ? false
      : stands
        ? []
        : [
            ...(menu ?? []),
            ...(removable && menu?.length ? [{ type: 'separator' } as const] : []),
            ...(removable ? [{ id: 'remove', label: words.remove, keys: '⌫', danger: true, onSelect: () => (list ? list.remove(id) : onRemove?.()) }] : []),
          ];
  /** A press lands on a control of the item: all of its control's place, or a button, a field or a link elsewhere in it
   *  but the grip. A finger's hold there is that control's. */
  const ofControl = (target: Element): boolean => {
    const mine = (el: Element | null): boolean => Boolean(el && el !== row.current && row.current?.contains(el));
    const control = controlAt(target);
    return mine(target.closest('.pu-listitem__control')) || (mine(control) && !control!.classList.contains('pu-listitem__grip'));
  };
  // Focus goes back to the ⋯ when that opened it, else to the item.
  const from = useRef<HTMLElement | null>(null);
  const owned = useOwnMenu(row, lines, 'listitem', {
    name: label,
    before: () => latest.current.list?.menuOpens(id),
    from: () => from.current,
    accepts: (target, how) => how !== 'hold' || !ofControl(target),
  });
  const hasMenu = lines === false ? owned.joined : lines.length > 0;
  // An item that is off keeps the room of its ⋯, so that every item's control and toggles stand in one column.
  const keepsMore = stands && menu !== false && Boolean(menu?.length || onRemove || list?.removable);
  const movable = Boolean(list?.movable) && !stands;
  // A finger or a pen held still on the grip, the name or the item's ground: the item lifts, a carry may follow, and a
  // still release opens the menu. On a control inside it the hold is that control's, whether it answers it or not.
  const hold = useLongPress((at) => owned.show(placeOf(at), at.target), {
    ...(movable ? { onLift: () => latest.current.list?.lift(id) } : {}),
    accept: (at) => !ofControl(at.target) && (movable || owned.opens('hold', at.target)),
    yieldInside: true,
  });
  // A press on the ⋯ of an open menu closes it (the menu's own press outside does) and does not open it again.
  const shutAt = useRef(-1);
  useBrowserLayoutEffect(() => {
    if (!owned.open) return;
    return () => {
      shutAt.current = performance.now();
    };
  }, [owned.open]);
  const closes = useRef(false);
  const openMore = (event: ReactMouseEvent<HTMLButtonElement>): void => {
    if (closes.current) {
      closes.current = false;
      return;
    }
    const button = event.currentTarget;
    from.current = button;
    owned.show({ ...placeAt(button), how: event.detail === 0 ? 'keyboard' : 'pointer' }, row.current);
    from.current = null;
  };

  // --------------------------------------------------------------------------------------------- drawing
  // Its name is cut: found as the pointer or the keyboard comes to it, and then its whole name is its tooltip.
  const [cut, setCut] = useState(false);
  const look = (): void => {
    const name = row.current?.querySelector('.pu-listitem__name');
    setCut(Boolean(name && name.scrollWidth > name.clientWidth));
  };
  const about = [chosen && words.marks.chosen, off && words.marks.off, keyed === 'here' && words.marks.keyed, keyed === 'some' && messages.keysElsewhere, reason].filter(Boolean).join(', ');
  const tab = list ? (list.stop === id ? 0 : -1) : 0;
  const drawn = h(
    'div',
    {
      ref: joinRefs<HTMLDivElement | null>(row, props.ref),
      role: 'group',
      'aria-label': label,
      'aria-describedby': about ? said : undefined,
      'aria-disabled': stands || undefined,
      className: cx('pu-listitem__row', props.className),
      tabIndex: tab,
      'data-chosen': chosen || undefined,
      'data-off': off || undefined,
      'data-disabled': stands || undefined,
      'data-dragging': list?.lifted.has(id) || undefined,
      ...owned.attributes,
      onPointerDown: hold.handlers.onPointerDown,
      onPointerMove: hold.handlers.onPointerMove,
      onPointerUp: hold.handlers.onPointerUp,
      onPointerCancel: hold.handlers.onPointerCancel,
      onPointerLeave: hold.handlers.onPointerLeave,
      onPointerEnter: look,
      onFocus: look,
      onContextMenu: (event: ReactMouseEvent<HTMLDivElement>) => {
        // What is pressed in a menu drawn elsewhere is not the item's.
        if (row.current?.contains(event.target as Node)) owned.handlers.onContextMenu(event);
      },
      onKeyDown: (event: ReactKeyboardEvent<HTMLDivElement>) => {
        // From the item or any button of it (a provider answers by itself); a control keeps its own.
        if (event.defaultPrevented || owned.joined || !hasMenu || !isMenuKey(event) || !row.current?.contains(event.target as Node)) return;
        if ((event.target as Element).closest('.pu-listitem__control')) return;
        event.preventDefault();
        owned.show(placeAt(row.current), row.current);
      },
    },
    list?.movable
      ? stands
        ? h('span', { className: 'pu-listitem__grip', 'aria-hidden': true })
        : h(Tooltip, {
            label: words.reorder(label),
            keys: '⌥ ↑ ↓',
            kind: 'label',
            children: h(
              'button',
              { type: 'button', className: 'pu-listitem__grip', ...pressKeys, tabIndex: -1, 'aria-label': words.reorder(label), 'aria-keyshortcuts': `${ariaKeys('⌥ ↑', platform)} ${ariaKeys('⌥ ↓', platform)}` },
              h(GripIcon, { size: 'sm' }),
            ),
          })
      : null,
    lead === undefined || lead === null ? null : h('span', { className: 'pu-listitem__lead' }, lead),
    h(Tooltip, { label, kind: 'label', ...(cut && !reason ? {} : { open: false }), children: h('span', { className: 'pu-listitem__name', dir: 'auto' }, label) }),
    keyed === 'none' ? null : h('span', { className: 'pu-listitem__keyed', 'data-state': keyed, 'aria-hidden': true }, diamond(keyed)),
    children === undefined || children === null ? null : h('div', { className: 'pu-listitem__control', inert: stands || undefined }, children),
    actions || hasMenu || keepsMore
      ? h(
          'div',
          { className: 'pu-listitem__acts', inert: stands || undefined },
          actions,
          hasMenu
            ? h(IconButton, {
                icon: MoreIcon,
                label: words.more(label),
                tabIndex: tab,
                'aria-haspopup': 'menu',
                'aria-expanded': owned.open,
                onPointerDown: (event: ReactPointerEvent) => {
                  closes.current = owned.open || shutAt.current >= event.timeStamp;
                },
                onClick: openMore,
              })
            : keepsMore
              ? h(IconButton, { icon: MoreIcon, label: words.more(label), tabIndex: -1, disabled: true })
              : null,
        )
      : null,
    about ? h('span', { id: said, hidden: true }, about) : null,
  );
  return h(
    'div',
    { role: list ? 'listitem' : undefined, className: 'pu-listitem', 'data-id': id },
    h(Tooltip, { label: reason ?? '', kind: 'label', ...(reason ? {} : { open: false }), children: drawn }),
    // Beside the item, so the menu's events never pass through it.
    h(Fragment, null, owned.menu),
  );
}

/** One item, and ListItem.List (also the named export ListItems: a server component reaches a client component's parts
 *  only by their own names). */
export const ListItem: ((props: ListItemProps) => JSX.Element) & { List: (props: ListItemsProps) => JSX.Element } = Object.assign(Item, { List: ListItems });
