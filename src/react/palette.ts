'use client';
// The consumer's named colours in a list, each with its swatch, its name, its code and how many values follow it. Here
// they are added, renamed, recoloured, put in order and deleted: each act is one commit of the whole palette, and the only
// one. A value that follows a colour holds its id and is drawn from the palette, so nothing else is rewritten.
//
// The list is one listbox that keeps the keyboard and names the colour in hand (aria-activedescendant). So whatever opens
// from a colour (its picker, its menu, the question before one in use goes) gives the keyboard back to the list, whether
// that colour is still there or not. The field a name is typed in may not stand inside an option: it is laid over its row.
//
// What is open is about one colour, by its id: with that colour gone, whoever took it away, it goes too.
import {
  createElement as h,
  Fragment,
  useCallback,
  useId,
  useRef,
  useState,
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type Ref,
} from 'react';
import { parseColour, toHex } from '../colour/colour.ts';
import { MoreIcon, PlusIcon } from '../icons/icons.ts';
import { announce } from './announce.ts';
import { Button } from './button.ts';
import { neverTheBrowsers, useChoice, type Choice } from './choice.ts';
import { onClipboardKey } from './clipboard-keys.ts';
import { codeOf } from './colour-panel.ts';
import { PickerView } from './colour-picker.ts';
import { isComposed } from './composed.ts';
import { Confirm } from './confirm.ts';
import { wholeCount, writeCount } from './count-words.ts';
import { isDeleteKey } from './delete-key.ts';
import { useTouchScope } from './density.ts';
import { scrollByEdge, scrollerRound, showRow } from './drag-scroll.ts';
import { EmptyState } from './empty-state.ts';
import { isRtl } from './float.ts';
import { inItsPlace } from './focus.ts';
import { nextGesture } from './gesture.ts';
import { isDragging, onceLifted } from './hold.ts';
import { IconButton } from './icon-button.ts';
import { ariaKeys, useKeyPlatform } from './key-hint.ts';
import { useLanguage } from './language.ts';
import { byPointer } from './lift-guard.ts';
import { keyboardOf, matchKeys } from './match-keys.ts';
import { typedFieldAt } from './menu-host.ts';
import { useTypeahead, type MenuEntry } from './menu-lines.ts';
import type { LinkedColour, PaletteColour, PaletteGroup } from './palette-context.ts';
import { usePaletteMessages } from './palette-messages.ts';
import { freeName, moveColour, placeBeside, sectionsOf, type Place } from './palette-model.ts';
import { isMenuKey, placeAt, placeOf, useOwnMenu, type MenuPlace } from './part-menu.ts';
import { cx, goesNoFurther, joinRefs, useBrowserLayoutEffect } from './parts.ts';
import { RenameField } from './rename-field.ts';
import { guardSecondPress, pressOnce } from './second-press.ts';
import { useSettling } from './settling.ts';
import { Swatch } from './swatch.ts';
import { Tooltip } from './tooltip.ts';
import type { ValueEvents } from './types.ts';
import { useLongPress } from './use-long-press.ts';
import { usePointerDrag } from './use-pointer-drag.ts';
import type { Controlled } from './value.ts';

export type PaletteProps = Controlled<readonly PaletteColour[]> &
  ValueEvents<readonly PaletteColour[]> & {
    /** Its name: "Brand". Default messages.colour.palette. */
    label?: string;
    /** The groups in their order. A colour's `group` is the id of one; a colour of no group stands before them all. Give
     *  them to the PaletteProvider too, and a picker's headings say the same. */
    groups?: readonly PaletteGroup[];
    /** How many values follow a colour: drawn in its row, and said before it is deleted. Asked of every colour at each move
     *  of a picker, so it must be cheap: a count kept, not a walk through the document. */
    usedBy?(id: string): number;
    /** What follows a deleted colour keeps the one it was drawn with: your onCommit gives each value and each stop through
     *  letGo. The question then says so; left out, it says that each goes back to the colour it had when it was linked. */
    followersKeep?: boolean;
    /** Opacity offered and kept, for every colour. Default false: only one that has an opacity is offered it, until it is made
     *  opaque, and a code typed for any other is kept without. */
    alpha?: boolean;
    /** Colours can be added, renamed, recoloured, put in order and deleted. Left out: shown and chosen only. */
    editable?: boolean;
    /** Ids for new colours. Default crypto.randomUUID. Never one that was used before: a value may still follow it. */
    newId?(): string;
    /** compact: a row of swatches, each named in its tooltip, for a place with no room for a list. A colour is renamed and
     *  carried in the list only. */
    layout?: 'list' | 'compact';
    /** The colours are still coming. */
    loading?: boolean;
    /** A colour's own menu, made from the lines it has; null for none. Asked of every colour at each move of a picker too. */
    menu?(colour: PaletteColour, lines: readonly MenuEntry[]): readonly MenuEntry[] | null;
    className?: string;
    ref?: Ref<HTMLDivElement>;
  };

/** What stands over a colour now: the field for its name, its picker (which shows an opacity where the colour had one as it
 *  opened), or the question before it goes. */
type Over = { on: 'name' | 'picker' | 'question'; id: string; alpha?: boolean };

/** A colour being carried, from where in the window it was pressed (`from`), and where a drop would put it. */
type Carry = { id: string; view: Window; pointerId: number; from: number; clientY: number; scale: number; edge: number; frame: number; to: Place | null };

/** What a press began on. `again`: it closed that colour's own picker. */
type Press = { id: string | null; pointerId: number; clientY: number; touch: boolean; again: boolean };

const GREY = '#808080';
/** How far a picker stands from the edge of what its list is in, and how near the rows that edge is, at most (px). */
const PICKER_GAP = 6;
const NEAR = 32;
/** How long a colour just made is waited for, to open its picker (ms). */
const WANTED_MS = 1000;
const COMING = 3;

/** A colour's code as it is read and copied, with its opacity; as it was given, when it is one POP UI cannot read. */
function written(value: string): string {
  const read = parseColour(value);
  return read ? codeOf(toHex(read)) : value;
}

/** The side of a row that has more of the window, and how far from the row a picker is clear, there, of the panel, the
 *  popover or the dialog the list is in: the nearest thing round it with a ground of its own. */
function besideRow(row: Element): { side: 'left' | 'right'; offset: number } {
  const view = row.ownerDocument.defaultView!;
  const { left, right } = row.getBoundingClientRect();
  const side = left > view.innerWidth - right ? 'left' : 'right';
  const bare = (el: Element): boolean => {
    const ground = view.getComputedStyle(el).backgroundColor;
    return !ground || parseColour(ground)?.a === 0;
  };
  let round = row.parentElement;
  while (round && bare(round)) round = round.parentElement;
  const box = round?.getBoundingClientRect();
  const past = !box ? 0 : side === 'left' ? left - box.left : box.right - right;
  return { side, offset: PICKER_GAP + (past > 0 && past <= NEAR ? past : 0) };
}

/** An id of the browser's own making. A page served without a certificate is given no randomUUID. */
function anId(): string {
  const made = globalThis.crypto?.randomUUID?.();
  return made ?? Array.from(globalThis.crypto.getRandomValues(new Uint32Array(4)), (n) => n.toString(36)).join('-');
}

export function Palette(props: PaletteProps): JSX.Element {
  const { groups, usedBy, layout = 'list', loading = false, alpha = false, followersKeep = false } = props;
  const editable = Boolean(props.editable) && !loading;
  const compact = layout === 'compact';
  const words = usePaletteMessages();
  const label = props.label ?? words.palette;
  const language = useLanguage();
  const platform = useKeyPlatform();
  const id = useId();
  const root = useRef<HTMLDivElement | null>(null);
  const list = useRef<HTMLDivElement | null>(null);
  const plus = useRef<HTMLButtonElement | null>(null);
  const line = useRef<HTMLElement | null>(null);
  const touchScope = useTouchScope(() => root.current);
  const choice = useChoice<readonly PaletteColour[]>({ ...props, label }, root);
  const colours = loading ? [] : choice.value;
  const sections = sectionsOf(colours, groups, editable && !compact);
  const drawn = sections.flatMap((section) => section.colours);
  const order = drawn.map((colour) => colour.id);

  // Whether the list has the keyboard: read before the drawing changes the page.
  const ours = list.current !== null && list.current === list.current.ownerDocument.activeElement;
  // The same of the field a name is typed in, which goes with its colour.
  const typing = Boolean(root.current?.querySelector('.pu-palette__naming :focus'));
  // The colour in hand: the one chosen, where the keys are. When it goes, the next one is, else the one before; in another
  // palette altogether, the first, while the list has the keyboard.
  const [hand, setHand] = useState<string | null>(null);
  const was = useRef<readonly string[]>([]);
  const after = (gone: string): string | null => {
    const at = Math.max(0, was.current.indexOf(gone));
    const stays = (one: string): boolean => order.includes(one);
    return was.current.slice(at).find(stays) ?? was.current.slice(0, at).findLast(stays) ?? (ours ? (order[0] ?? null) : null);
  };
  const inHand = hand === null || order.includes(hand) ? hand : after(hand);
  const [over, setOver] = useState<Over | null>(null);
  const about = over ? colours.find((colour) => colour.id === over.id) : undefined;
  // It goes with its colour, and there is none over a palette only shown; nor does it come back by itself with either.
  if (over && (!about || !editable || (compact && over.on === 'name'))) setOver(null);
  const [lifted, setLifted] = useState<string | null>(null);
  /** The last move of the colour in hand was by the keys: a compact one's name shows without a pointer. */
  const [byKeys, setByKeys] = useState(false);

  const latest = useRef({ props, colours, sections, order, inHand, over });
  latest.current = { props, colours, sections, order, inHand, over };
  const find = (one: string): PaletteColour | undefined => latest.current.colours.find((colour) => colour.id === one);
  const page = (): Document => root.current?.ownerDocument ?? document;
  const rowOf = (one: string): HTMLElement | null => Array.from(list.current?.querySelectorAll<HTMLElement>('[role="option"]') ?? []).find((row) => row.dataset.id === one) ?? null;
  const show = (one: string): boolean => {
    const row = rowOf(one);
    const box = scrollerRound(list.current);
    const from = box?.scrollTop;
    // A swatch's ring is wider than what is pressed of it.
    if (row) showRow(box, row, compact ? 3 : 0);
    return box?.scrollTop !== from;
  };
  const toList = (): void => list.current?.focus({ preventScroll: true });

  // ---------------------------------------------------------------------------------------------- the acts
  /** One act, one commit of the whole palette. False when the application refused it: nothing is said, and nothing opens. */
  const keep = (value: readonly PaletteColour[], gesture: string, act: string, name: string, moved?: PaletteColour): boolean => {
    if (choice.commit(value, latest.current.colours, gesture, act) === false) return false;
    const held = moved ? sectionsOf(value, latest.current.props.groups) : [];
    const to = held.find((section) => section.colours.some((colour) => colour.id === moved?.id));
    const place = held.flatMap((section) => section.colours).findIndex((colour) => colour.id === moved?.id) + 1;
    announce(to ? words.acted(act, name, place, value.length, to.group === (moved?.group || undefined) ? undefined : to.name) : words.acted(act, name), page());
    return true;
  };
  /** The colour just made, until it is drawn and its picker opens: for a moment, and until anything else is done here or the
   *  keyboard moves, from where a store that answers late does not take it. */
  const wanted = useRef<{ id: string; until: number; from: Element | null } | null>(null);
  const add = (): void => {
    const { colours: now, sections: held, inHand: here } = latest.current;
    const like = (here === null ? undefined : find(here)) ?? held.at(-1)?.colours.at(-1);
    const group = like ? like.group : held.at(-1)?.group;
    const made: PaletteColour = { id: (latest.current.props.newId ?? anId)(), name: freeName(now, words.newColourName), value: like?.value ?? GREY, ...(group ? { group } : {}) };
    const at = now.findLastIndex((colour) => (colour.group || undefined) === (group || undefined)) + 1 || now.length;
    // Before the commit, which an application may draw at once.
    wanted.current = { id: made.id, until: performance.now() + WANTED_MS, from: page().activeElement };
    keep([...now.slice(0, at), made, ...now.slice(at)], nextGesture('set'), words.addColour, made.name);
  };
  const rename = (one: string): void => {
    setHand(one);
    show(one);
    setOver({ on: 'name', id: one });
  };
  const renamed = (one: string, name: string | null, held = false): void => {
    const { over: now } = latest.current;
    // Kept by a press elsewhere, the keyboard still in its field, it stays until that is left: the next ⌫ is a letter's.
    // And another may have been opened from under this one.
    if (!held && now?.on === 'name' && now.id === one) {
      // Ended by a key, with the keyboard still in the field: the list has it before the field goes, which a browser would
      // tell as a keyboard that has left the page.
      if (root.current?.contains(page().activeElement) && page().activeElement?.localName === 'input') toList();
      setOver(null);
    }
    const colour = find(one);
    if (!colour || !name || name === colour.name) return;
    keep(latest.current.colours.map((other) => (other === colour ? { ...colour, name } : other)), nextGesture('type'), words.renameColour, name);
  };
  const pick = (one: string): void => {
    const colour = find(one);
    if (!colour) return;
    const read = parseColour(colour.value);
    const row = rowOf(one);
    if (row) beside.current = besideRow(row);
    setHand(one);
    toList();
    setOver({ on: 'picker', id: one, alpha: read !== null && read.a < 1 });
  };
  const move = (one: string, to: Place | null, gesture: string): boolean => {
    const next = to && moveColour(latest.current.colours, one, to);
    const moved = find(one);
    return Boolean(next && moved && keep(next, gesture, words.moveColour, moved.name, moved));
  };
  const uses = (one: string): number => usedBy?.(one) ?? 0;
  const take = (one: string): void => {
    const colour = find(one);
    if (colour) keep(latest.current.colours.filter((other) => other !== colour), nextGesture('set'), words.deleteColour, colour.name);
  };
  const remove = (one: string): void => {
    setHand(one);
    if (uses(one) > 0) setOver({ on: 'question', id: one });
    else take(one);
  };
  const copy = (one: string): void => void page().defaultView?.navigator.clipboard?.writeText(written(find(one)?.value ?? '')).catch(() => undefined);

  const linesOf = (colour: PaletteColour): readonly MenuEntry[] | false => {
    const own: MenuEntry[] = [
      ...(editable && !compact ? [{ id: 'rename', label: words.rename, keys: 'F2', onSelect: () => rename(colour.id) }] : []),
      { id: 'copy', label: words.copyCode, keys: '⌘ C', onSelect: () => copy(colour.id) },
      ...(editable ? [{ type: 'separator' } as const, { id: 'delete', label: words.delete, keys: '⌫', danger: true, onSelect: () => remove(colour.id) }] : []),
    ];
    return props.menu ? (props.menu(colour, own) ?? false) : own;
  };

  // ---------------------------------------------------------------------------------------------- after a drawing
  const follow = useRef<string | null>(null);
  // A question asked of the last colour, or a menu of it, gives the keyboard back when the list has gone.
  useBrowserLayoutEffect(() => void inItsPlace.set(root.current!, () => list.current ?? plus.current), []);
  useBrowserLayoutEffect(() => {
    if (inHand !== hand) setHand(inHand);
    was.current = order;
    // The last colour has gone with the list: the keyboard goes to what makes the next.
    if (ours && !list.current) plus.current?.focus({ preventScroll: true });
    if (typing && page().activeElement === page().body) (list.current ?? plus.current)?.focus({ preventScroll: true });
    const made = wanted.current;
    if (made && order.includes(made.id)) {
      wanted.current = null;
      const at = page().activeElement;
      if (performance.now() <= made.until && at === made.from) pick(made.id);
      show(made.id);
    }
    const moved = follow.current;
    follow.current = null;
    if (moved !== null) show(moved);
    aim();
  });

  // ---------------------------------------------------------------------------------------------- the drag
  const carry = useRef<Carry | null>(null);
  const pressed = useRef<Press>({ id: null, pointerId: 0, clientY: 0, touch: false, again: false });
  const swallow = useRef(false);
  const aside = useRef<readonly (Element | null)[]>([]);
  /** Draws the line where a drop would land, the two rows either side of it a little apart: outside React. */
  const aimAt = (c: Carry, to: Place | null, y = 0, above: Element | null = null, below: Element | null = null): void => {
    c.to = to;
    if (line.current) {
      line.current.hidden = to === null;
      line.current.style.top = `${y}px`;
    }
    const next = to ? [above, below] : [];
    for (const row of aside.current) if (!next.includes(row)) row?.removeAttribute('data-aside');
    next.forEach((row, i) => row?.setAttribute('data-aside', i ? 'down' : 'up'));
    aside.current = next;
  };
  /** Aims at the place nearest the pointer: before a colour, at the end of a group, or in one that holds none. None where a
   *  drop would change nothing. */
  const aim = (): void => {
    const c = carry.current;
    const el = list.current;
    if (!c || !el) return;
    const y = (c.clientY - el.getBoundingClientRect().top) / c.scale;
    let near: { y: number; to: Place; above: HTMLElement | null; below: HTMLElement | null } | undefined;
    latest.current.sections.forEach(({ group, colours: held }, i) => {
      const rows = Array.from(el.children[i]?.querySelectorAll<HTMLElement>('[role="option"], .pu-palette__none') ?? []);
      for (let k = 0; k <= rows.length; k += 1) {
        const above = rows[k - 1] ?? null;
        const below = rows[k] ?? null;
        const at = below ? below.offsetTop : above ? above.offsetTop + above.offsetHeight : 0;
        if (rows.length && (!near || Math.abs(at - y) < Math.abs(near.y - y))) near = { y: at, to: { group, before: held[k]?.id }, above, below };
      }
    });
    aimAt(c, near && moveColour(latest.current.colours, c.id, near.to) ? near.to : null, near?.y, near?.above, near?.below);
  };
  const endCarry = (): void => {
    const c = carry.current;
    if (!c) return;
    c.view.cancelAnimationFrame(c.frame);
    aimAt(c, null);
    carry.current = null;
    setLifted(null);
  };
  /** Near the top or the foot of what scrolls the list, it scrolls under a carried colour. Aimed anew each frame: a wheel
   *  moves what is under a hand that is still. */
  const autoscroll = (): void => {
    const c = carry.current;
    if (!c) return;
    const box = scrollerRound(list.current);
    if (box) scrollByEdge(box, c.clientY, c.edge);
    aim();
    c.frame = c.view.requestAnimationFrame(autoscroll);
  };
  // The heads and the word of an empty group go with the rows.
  const settling = useSettling(list, '.pu-palette__row, .pu-palette__head, .pu-palette__none');
  const drag = usePointerDrag<HTMLDivElement>({
    afterHold: true,
    // Not from a swatch: a swipe that begins on one is that of what they stand in.
    disabled: compact,
    // A finger's carry comes after its hold, when the system's swipe from the side of the screen is over.
    edge: 0,
    onPress: () => {
      swallow.current = false;
    },
    onStart: () => {
      const { id: one, pointerId, clientY } = pressed.current;
      const el = list.current;
      const view = el?.ownerDocument.defaultView;
      if (!el || !view || !editable || one === null || !find(one)) return false;
      settling.stop();
      const { height } = el.getBoundingClientRect();
      const scale = el.offsetHeight > 0 && height > 0 ? height / el.offsetHeight : 1;
      const edge = parseFloat(view.getComputedStyle(el).getPropertyValue('--pu-listitem-scroll-edge')) || 24;
      setLifted(one);
      carry.current = { id: one, view, pointerId, from: clientY, clientY, scale, edge, frame: view.requestAnimationFrame(autoscroll), to: null };
      return true;
    },
    onMove: (point) => {
      const c = carry.current;
      // The point of the release itself was never drawn: the drop lands where the line last showed.
      if (!c || !isDragging(c.pointerId)) return;
      c.clientY = c.from + point.dy * c.scale;
      aim();
    },
    onEnd: (point, moved) => {
      const c = carry.current;
      if (!c || !moved) return;
      swallow.current = true;
      const { id: one, to } = c;
      if (to) settling.drop((id) => id === one);
      endCarry();
      move(one, to, point.gesture);
    },
    onCancel: endCarry,
  });
  const bindDrag = drag.ref;
  // The list goes with its last colour, a carry in it too, whose drag hears no more of its pointer.
  const listRef = useCallback(
    (el: HTMLDivElement | null) => {
      list.current = el;
      const unbind: unknown = bindDrag(el);
      return () => {
        list.current = null;
        if (typeof unbind === 'function') unbind();
        endCarry();
      };
    },
    [bindDrag],
  );

  // ---------------------------------------------------------------------------------------------- the presses
  /** The colour a press landed on, and whether on its swatch. */
  const at = (target: EventTarget): { id: string; swatch: boolean } | null => {
    const el = target as Element;
    const row = el.closest<HTMLElement>('[role="option"]');
    return row && list.current?.contains(row) && row.dataset.id !== undefined ? { id: row.dataset.id, swatch: compact || el.closest('.pu-palette__lead') !== null } : null;
  };
  // A press on the swatch whose picker is open is outside that picker: it has closed it by now, and does not open it again.
  const shut = useRef({ id: '', at: Number.NEGATIVE_INFINITY });
  const onPointerDownCapture = (event: ReactPointerEvent<HTMLElement>): void => {
    const hit = at(event.target);
    const touch = event.pointerType === 'touch';
    pressed.current = { id: hit?.id ?? null, pointerId: event.pointerId, clientY: event.clientY, touch, again: hit?.id === shut.current.id && event.timeStamp <= shut.current.at };
    wanted.current = null;
    setByKeys(false);
    // Chosen on the press; under a finger, which may be scrolling, on the tap.
    if (hit && event.button === 0 && !touch) setHand(hit.id);
  };
  const onClick = (event: ReactMouseEvent<HTMLElement>): void => {
    const pointer = byPointer(event.nativeEvent);
    if (swallow.current) {
      swallow.current = false;
      if (pointer) return;
    }
    const hit = at(event.target);
    if (!hit) return;
    const tap = pointer ? pressed.current.touch : touchScope;
    setHand(hit.id);
    if (!tap && !hit.swatch) return;
    if (tap && over?.on === 'picker' && over.id === hit.id) setOver(null);
    else if (tap || !pressed.current.again) pick(hit.id);
  };
  const onDoubleClick = (event: ReactMouseEvent<HTMLElement>): void => {
    const hit = at(event.target);
    if (hit && !pressed.current.touch && (event.target as Element).closest('.pu-palette__name')) rename(hit.id);
  };

  // ---------------------------------------------------------------------------------------------- the keys
  const menus = useRef(new Map<string, (place: MenuPlace, target?: Element | null) => void>()).current;
  const seek = useTypeahead();
  const go = (to: string | undefined): void => {
    if (to === undefined) return;
    setHand(to);
    show(to);
  };
  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    // One gesture at a time: while a colour is carried the keys are not the list's.
    if (event.defaultPrevented || event.target !== event.currentTarget || isComposed(event.nativeEvent) || carry.current) return;
    settling.stop();
    const { key, altKey: alt, repeat } = event;
    const here = inHand;
    const stop = (): void => {
      event.preventDefault();
      event.stopPropagation();
    };
    wanted.current = null;
    setByKeys(true);
    if (isMenuKey(event)) {
      if (here === null || !menus.has(here)) return;
      event.preventDefault();
      const opens = (): void => {
        const row = rowOf(here);
        if (row) menus.get(here)?.(placeAt(row), row);
      };
      // A menu shuts as what is round it scrolls: over a row brought into sight it opens once that scroll has been told.
      if (show(here)) page().defaultView!.requestAnimationFrame(opens);
      else opens();
      return;
    }
    if (matchKeys(event.nativeEvent, '⌘ C', keyboardOf(page()))) {
      // Left to the browser, which makes a copy of it; an application's own Copy does not also run.
      if (here === null) return;
      goesNoFurther(event);
      onClipboardKey(page(), 'copy', (clipboard) => clipboard.setData('text/plain', written(find(here)?.value ?? '')));
      return;
    }
    if (event.metaKey || event.ctrlKey) return;
    const across = key === (isRtl(event.currentTarget) ? 'ArrowLeft' : 'ArrowRight') ? 1 : -1;
    const by = key === 'ArrowDown' ? 1 : key === 'ArrowUp' ? -1 : compact && /^Arrow/.test(key) ? across : 0;
    const from = here === null ? -1 : order.indexOf(here);
    if (by) {
      if (alt && !editable) return;
      stop();
      if (!alt) go(here === null ? order.at(by > 0 ? 0 : -1) : order[from + by]);
      // One place, and one commit, a press: a held key's repeats move nothing more.
      else if (!repeat && here !== null) {
        follow.current = here;
        if (!move(here, placeBeside(sections, here, by > 0 ? 1 : -1), nextGesture('key'))) follow.current = null;
      }
    } else if (alt) return;
    else if (key === 'Home' || key === 'End') {
      stop();
      go(order.at(key === 'Home' ? 0 : -1));
    } else {
      // ⌫ straight after letters that seek a name takes back the last of them, never the colour.
      if (key === 'Backspace' && seek.back()) return stop();
      // A letter seeks a name; so does a space straight after some, where a name goes on with it ("Colour 7").
      const found = key.length === 1 ? seek(key, drawn.map((colour) => colour.name), from) : -1;
      if (found >= 0) {
        stop();
        go(order[found]);
      } else if (editable && here !== null && (key === 'Enter' || key === 'F2' || key === ' ' || isDeleteKey(event))) {
        // Swatches have no room for a name to be typed in: ↵ opens the colour there, as Space does.
        if (key === 'F2' && compact) return;
        stop();
        if (repeat) return;
        // Brought into sight, as what is renamed is: its picker stands beside it.
        if (key === ' ' || (compact && key === 'Enter')) {
          show(here);
          pick(here);
        } else if (key === 'Enter' || key === 'F2') rename(here);
        else remove(here);
      }
    }
  };
  const onFocus = (event: { currentTarget: HTMLElement }): void => {
    // Not over one taken in hand a moment ago, by what gave the list the keyboard.
    if (event.currentTarget.matches(':focus-visible')) setHand((now) => now ?? latest.current.order[0] ?? null);
  };

  // ---------------------------------------------------------------------------------------------- what stands over it
  // The colour last asked for stays drawn in its picker's sheet and in the question while they go.
  const shown = useRef<{ picker: PaletteColour | undefined; question: PaletteColour | undefined; count: number }>({ picker: undefined, question: undefined, count: 0 }).current;
  if (about && over?.on === 'picker') shown.picker = about;
  if (about && over?.on === 'question') Object.assign(shown, { question: about, count: uses(about.id) });
  /** The palette with the picked colour as `value`: what the application gives now, whatever else in it has changed. */
  const withPicked = (value: string, base: readonly PaletteColour[]): readonly PaletteColour[] => base.map((colour) => (colour.id === shown.picker?.id ? { ...colour, value } : colour));
  const valueIn = (base: readonly PaletteColour[], other: string): string => base.find((colour) => colour.id === shown.picker?.id)?.value ?? other;
  const picked: Choice<LinkedColour> = {
    value: { value: shown.picker?.value ?? GREY },
    hold: {
      ...(choice.hold as unknown as Choice<LinkedColour>['hold']),
      start: (from) => {
        const back = choice.hold.start(latest.current.colours);
        return () => ({ value: valueIn(back(), from.value) });
      },
    },
    apply: () => undefined,
    commit: (to, from, gesture) => choice.commit(withPicked(to.value, latest.current.colours), withPicked(from.value, latest.current.colours), gesture, words.changeColour),
  };
  // Beside its row, so that no other is under it, and the next one's swatch is at hand; under a swatch alone.
  const beside = useRef<{ side: 'left' | 'right'; offset: number }>({ side: 'right', offset: PICKER_GAP });
  /** Its row as the page has it now; with that gone the palette, whose measures the sheet still has as it goes. */
  const pickAt = useRef({
    get current(): HTMLElement | null {
      return (shown.picker ? rowOf(shown.picker.id) : null) ?? root.current;
    },
  }).current;
  const picker = h(PickerView, {
    choice: picked,
    // With its colour gone it begins anew: what was in hand there is given up, once, before its sheet has gone.
    subject: find(shown.picker?.id ?? '')?.id,
    label: shown.picker?.name ?? words.colour,
    open: over?.on === 'picker',
    onOpenChange: (next) => {
      if (next) return;
      shut.current = { id: shown.picker?.id ?? '', at: performance.now() };
      setOver(null);
    },
    anchor: pickAt,
    ...(compact ? {} : { ...beside.current, align: 'start' }),
    palette: [],
    alpha: alpha || over?.alpha === true,
    onInput: (to, gesture) => latest.current.props.onInput?.(withPicked(to.value, latest.current.colours), gesture),
    onCancel: (from, gesture) => latest.current.props.onCancel?.(withPicked(from.value, latest.current.props.value ?? latest.current.colours), gesture),
  });
  const question = h(Confirm, {
    open: over?.on === 'question',
    title: words.askDelete(shown.question?.name ?? ''),
    text: words.usedBy(shown.count, wholeCount(shown.count, language), followersKeep),
    confirm: words.delete,
    danger: true,
    onAnswer: (yes) => {
      setOver(null);
      if (yes && shown.question) take(shown.question.id);
    },
  });

  // ---------------------------------------------------------------------------------------------- drawing
  const counts = drawn.map((colour) => uses(colour.id));
  const said = counts.map((count) => (count > 0 ? words.uses(count, writeCount(count, language)) : ''));
  const anyUsed = said.some(Boolean);
  const ways: RowWays = {
    menus,
    list: () => list.current,
    take: (one) => {
      setHand(one);
      if (!carry.current) setLifted(null);
    },
    lift: (one) => {
      setHand(one);
      setLifted(one);
      onceLifted(page().defaultView, () => {
        if (!carry.current) setLifted(null);
      });
    },
  };
  const optionId = (one: string): string => `${id}${encodeURIComponent(one)}`;
  const row = (colour: PaletteColour): JSX.Element => {
    const i = order.indexOf(colour.id);
    return h(Row, {
      key: colour.id,
      colour,
      option: optionId(colour.id),
      name: [colour.name, written(colour.value), counts[i]! > 0 && words.uses(counts[i]!, wholeCount(counts[i]!, language))].filter(Boolean).join(', '),
      place: [i + 1, order.length],
      uses: anyUsed ? said[i]! : null,
      used: counts[i]! > 0,
      hand: colour.id === inHand,
      lifted: colour.id === lifted,
      over: over?.id === colour.id ? over.on : null,
      tip: compact && byKeys && colour.id === inHand,
      compact,
      touch: touchScope,
      editable,
      lines: linesOf(colour),
      words: { more: words.more(colour.name), change: words.changeColour },
      ways,
    });
  };
  const listed = h(
    'div',
    {
      ref: listRef,
      role: 'listbox',
      'aria-label': label,
      'aria-busy': loading || undefined,
      'aria-orientation': compact ? 'horizontal' : undefined,
      'aria-activedescendant': inHand === null ? undefined : optionId(inHand),
      'aria-keyshortcuts': editable ? ['Space', '⌥ ↑', '⌥ ↓'].map((keys) => ariaKeys(keys, platform)).join(' ') : undefined,
      className: 'pu-palette__list',
      // One that is not opaque, or may be made so: every code has the room of two figures more.
      'data-clear': alpha || over?.alpha || drawn.some((colour) => parseColour(colour.value)?.a !== 1) || undefined,
      tabIndex: 0,
      onPointerDownCapture,
      onClick,
      onDoubleClick,
      onKeyDown,
      onFocus,
      onBlur: () => setByKeys(false),
    },
    loading
      ? Array.from({ length: COMING }, (_, i) => h('div', { key: i, className: compact ? 'pu-palette__swatch' : 'pu-palette__row', 'data-coming': touchScope && compact ? 'circle' : true, 'aria-hidden': true }, h('span', { className: 'pu-skeleton' }), compact ? null : h('span', { className: 'pu-skeleton' })))
      : sections.map(({ group, name, colours: held }, i) =>
          h(
            'div',
            { key: group ?? '', className: 'pu-palette__group', role: name === undefined ? 'presentation' : 'group', 'aria-label': name && (held.length ? name : `${name}, ${words.emptyGroup}`) },
            name === undefined || compact ? null : h('span', { className: 'pu-palette__head', 'aria-hidden': true, dir: 'auto' }, name),
            held.length ? held.map(row) : h('span', { className: 'pu-palette__none', 'aria-hidden': true }, words.emptyGroup),
          ),
        ),
    h('i', { ref: line, className: 'pu-palette__drop', hidden: true, 'aria-hidden': true }),
  );
  const nothing = !loading && colours.length === 0;
  const naming = over?.on === 'name' ? about : undefined;
  return h(
    'div',
    {
      ref: joinRefs<HTMLDivElement | null>(root, props.ref),
      className: cx('pu-palette', props.className),
      'data-layout': layout,
      'data-empty': nothing || undefined,
      onContextMenu: (event: ReactMouseEvent<HTMLElement>) => {
        if (!typedFieldAt(event.target as Element)) neverTheBrowsers(event);
      },
    },
    // With no room for a list there is none for a sentence.
    !nothing ? listed : compact ? h('span', { className: 'pu-palette__none' }, words.noColoursYet) : h(EmptyState, { title: words.noColoursYet, ...(editable ? { text: words.addTheFirst } : {}) }),
    naming ? h(Naming, { key: naming.id, name: naming.name, label: words.renameColour, row: () => rowOf(naming.id), onEnd: (name, held) => renamed(naming.id, name, held) }) : null,
    props.editable
      ? h(
          'div',
          { className: 'pu-palette__foot', onKeyDownCapture: pressOnce },
          compact
            ? h(IconButton, { ref: plus, icon: PlusIcon, label: words.addAColour, disabled: loading, onClick: pressAdd })
            : h(Button, { ref: plus, tone: nothing ? 'plain' : 'quiet', icon: PlusIcon, disabled: loading, onClick: pressAdd, children: words.addAColour }),
        )
      : null,
    picker,
    question,
  );

  function pressAdd(event: ReactMouseEvent<HTMLElement>): void {
    guardSecondPress(event.nativeEvent);
    add();
  }
}

// ------------------------------------------------------------------------------------------------ one colour of the list

type RowWays = {
  /** How each colour's menu is opened, for the keys, which are the list's. */
  menus: Map<string, (place: MenuPlace, target?: Element | null) => void>;
  list(): HTMLElement | null;
  /** Its menu opens: it is the one in hand. */
  take(id: string): void;
  /** A finger's hold has lifted it. */
  lift(id: string): void;
};

type RowProps = {
  colour: PaletteColour;
  option: string;
  /** What a reader hears of it: its name, its code, its uses. */
  name: string;
  place: [at: number, all: number];
  /** Its uses as they are drawn; null where no colour of the palette has any. */
  uses: string | null;
  used: boolean;
  hand: boolean;
  lifted: boolean;
  over: Over['on'] | null;
  /** Its tooltip shows without a pointer. */
  tip: boolean;
  compact: boolean;
  /** Under a finger, where a compact one is a circle. */
  touch: boolean;
  editable: boolean;
  lines: readonly MenuEntry[] | false;
  words: { more: string; change: string };
  ways: RowWays;
};

function Row(props: RowProps): JSX.Element {
  const { colour, compact, editable, lines, ways, hand, words } = props;
  const row = useRef<HTMLDivElement | null>(null);
  const [cut, setCut] = useState(false);
  const own = useOwnMenu(row, lines, 'colour', { name: colour.name, before: () => ways.take(colour.id), from: () => ways.list() });
  const hasMenu = lines === false ? own.joined : lines.length > 0;
  const movable = editable && !compact;
  const hold = useLongPress((at) => own.show(placeOf(at), at.target), {
    ...(movable ? { onLift: () => ways.lift(colour.id) } : {}),
    accept: (at) => movable || own.opens('touch', at.target),
  }).handlers;
  useBrowserLayoutEffect(() => {
    if (!hasMenu) return;
    ways.menus.set(colour.id, own.show);
    return () => void ways.menus.delete(colour.id);
  }, [ways.menus, colour.id, own.show, hasMenu]);

  // A press on the ⋯ of an open menu closes it and does not open it again.
  const shutAt = useRef(-1);
  useBrowserLayoutEffect(() => {
    if (!own.open) return;
    return () => {
      shutAt.current = performance.now();
    };
  }, [own.open]);
  const closes = useRef(false);

  const code = written(colour.value);
  const swatch = h(Swatch, { value: colour.value, label: colour.name, chosen: compact && hand, shape: compact && props.touch ? 'circle' : 'squircle' });
  const option = h(
    'div',
    {
      ref: row,
      id: props.option,
      role: 'option',
      'aria-label': props.name,
      'aria-selected': hand,
      'aria-setsize': props.place[1],
      'aria-posinset': props.place[0],
      className: compact ? 'pu-palette__swatch' : 'pu-palette__row',
      'data-id': colour.id,
      'data-hand': hand || undefined,
      'data-used': props.used || undefined,
      'data-dragging': props.lifted || undefined,
      'data-over': props.over ?? undefined,
      ...own.attributes,
      ...hold,
      onContextMenu: own.handlers.onContextMenu,
      onPointerEnter: () => {
        const name = row.current?.querySelector('.pu-palette__name');
        setCut(Boolean(name && name.scrollWidth > name.clientWidth));
      },
    },
    compact
      ? swatch
      : [
          h(Tooltip, { key: 'lead', label: words.change, keys: 'Space', kind: 'label', ...(editable && !props.over && !own.open ? {} : { open: false }), children: h('span', { className: 'pu-palette__lead' }, swatch) }),
          h(
            'span',
            { key: 'words', className: 'pu-palette__words' },
            h(Tooltip, { label: colour.name, kind: 'label', ...(cut && !props.over && !own.open ? {} : { open: false }), children: h('span', { className: 'pu-palette__name', dir: 'auto' }, colour.name) }),
            h('span', { className: 'pu-palette__code', dir: 'ltr' }, code),
          ),
          props.uses === null ? null : h('span', { key: 'uses', className: 'pu-palette__uses' }, h('bdi', null, props.uses)),
          hasMenu
            ? h(Tooltip, {
                key: 'more',
                label: words.more,
                kind: 'label',
                ...(own.open ? { open: false } : {}),
                children: h(
                  'span',
                  {
                    className: 'pu-palette__more',
                    'data-open': own.open || undefined,
                    onPointerDown: (event: ReactPointerEvent) => {
                      closes.current = own.open || shutAt.current >= event.timeStamp;
                    },
                    onClick: (event: ReactMouseEvent<HTMLElement>) => {
                      event.stopPropagation();
                      if (!closes.current) own.show({ ...placeAt(event.currentTarget), how: 'pointer' }, row.current);
                      closes.current = false;
                    },
                  },
                  h(MoreIcon, { size: 'sm' }),
                ),
              })
            : null,
        ],
  );
  return h(
    Fragment,
    null,
    compact ? h(Tooltip, { label: colour.name, more: [code, props.uses].filter((text): text is string => Boolean(text)), kind: 'label', ...(props.over || own.open ? { open: false } : props.tip ? { open: true } : {}), children: option }) : option,
    own.menu,
  );
}

/** The field a colour is renamed in, over its name: beside the list, whose options may hold no field, and which a class of
 *  the application's may have set in from the palette's own edge. */
function Naming(props: { name: string; label: string; row(): HTMLElement | null; onEnd(name: string | null, held?: boolean): void }): JSX.Element {
  const field = useRef<HTMLDivElement | null>(null);
  useBrowserLayoutEffect(() => {
    const row = props.row();
    const name = row?.querySelector<HTMLElement>('.pu-palette__name');
    const list = row?.closest<HTMLElement>('.pu-palette__list');
    if (!field.current || !row || !name || !list) return;
    Object.assign(field.current.style, { top: `${list.offsetTop + row.offsetTop}px`, left: `${list.offsetLeft + name.offsetLeft}px`, width: `${name.offsetWidth}px`, height: `${row.offsetHeight}px` });
  });
  return h('div', { ref: field, className: 'pu-palette__naming' }, h(RenameField, { className: 'pu-layerrow__field', name: props.name, label: props.label, onEnd: props.onEnd }));
}
