'use client';
// Select: one choice of four or more, or of long words. A field that shows the chosen option and opens a list of them
// over itself (the chosen line where the field stands, when there is room; else under it), as wide as its longest
// line. The menu's look and keys, but not a menu: a combobox and its listbox, the keyboard staying on the field and the
// line in hand said as its active descendant.
//
// The value contract: opening is no change. While the list is open, the line the pointer or the arrows are on is an
// input (at most one a frame while the pointer moves), so the picture wears it; choosing a line is that gesture's one
// commit; the pointer leaving the list, Esc, ⇥, a press outside or the part going away is its one cancel.
//
// Under a finger the list is a sheet of the same options (SelectSheet below), where a tap chooses and nothing previews.
import {
  createElement as h,
  Fragment,
  memo,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactElement,
  type ReactNode,
  type Ref,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import { ChevronDownIcon } from '../icons/icons.ts';
import { keepPressKeys } from './button.ts';
import { useChoiceMessages } from './choice-messages.ts';
import { caption, neverTheBrowsers, useChoice, useStanding, whyTip } from './choice.ts';
import { isComposed } from './composed.ts';
import { useTouchScope } from './density.ts';
import { edgesOf, followScope, isRtl, keepScroll, revealIn, standBeside, watchPlace } from './float.ts';
import { rememberOpener } from './focus.ts';
import { foldWords } from './fold-words.ts';
import { nextGesture } from './gesture.ts';
import { Glyph } from './glyphs.ts';
import { useLayer } from './layers.ts';
import { useLeaving } from './leaving.ts';
import { useTypeahead } from './menu-lines.ts';
import { useMessages } from './messages-provider.ts';
import { drawIcon, goesNoFurther, joinRefs, useBrowserLayoutEffect, type Align, type IconLike } from './parts.ts';
import { Sheet, SheetSteerContext, type SheetSteer } from './sheet.ts';
import { Tooltip } from './tooltip.ts';
import type { ValueEvents } from './types.ts';
import type { Controlled } from './value.ts';

export type SelectOption<T extends string = string> = {
  value: T;
  label: string;
  icon?: IconLike;
  /** Quiet words at the line's end: "Default", a value. */
  hint?: ReactNode;
  /** true, or the reason, said and shown on rest. */
  disabled?: boolean | string;
};

export type SelectEntry<T extends string = string> = SelectOption<T> | { type: 'separator' } | { type: 'label'; label: string };

export type SelectProps<T extends string = string> = Controlled<T | null> &
  ValueEvents<T | null> & {
    /** The accessible name and the commit's label. Not shown unless `showLabel`. */
    label: string;
    showLabel?: boolean;
    options: readonly SelectEntry<T>[];
    /** Shown while nothing is chosen. Default messages.choices.choose. */
    placeholder?: string;
    /** A search field at the top: 'auto' (the default) past 12 options. */
    search?: boolean | 'auto';
    /** Resting on an option sends it as input, so the picture shows it before it is chosen. Default true. */
    preview?: boolean;
    align?: Align;
    /** Several things chosen, with different values: no line is ticked, and a choice commits whatever it is. */
    mixed?: boolean;
    /** true, or the reason as words (then it stays focusable, the reason shown on rest). */
    disabled?: boolean | string;
    /** The reason the choice is wrong; draws the error ring. */
    error?: string;
    /** A still well; with the list open, lines still coming. */
    loading?: boolean;
    /** Adds a hidden input to a form. */
    name?: string;
    ref?: Ref<HTMLButtonElement>;
  };

/** Past this many options a list has a search field. */
const SEARCH_PAST = 12;
/** Lines drawn while the options are still coming into an open list. */
const COMING = 5;

const isOption = <T extends string>(entry: SelectEntry<T>): entry is SelectOption<T> => !('type' in entry);

// ------------------------------------------------------------------------------------------------------ the lines

type LineProps = {
  id: string;
  index: number;
  option: SelectOption;
  place: number;
  of: number;
  ticked: boolean;
  inHand: boolean;
  icons: boolean;
  /** The sheet's line: a finger's height, its reason under its word. */
  sheet: boolean;
  tipSide: 'left' | 'right';
};

/** One option. Drawn again only when something of it changes, so moving along a long list draws two lines. */
const Line = memo(function Line(props: LineProps): JSX.Element {
  const { id, index, option, place, of, ticked, inHand, icons, sheet, tipSide } = props;
  const off = !!option.disabled;
  const why = typeof option.disabled === 'string' ? option.disabled : undefined;
  const shared = {
    id,
    role: 'option',
    'data-option': index,
    'aria-selected': ticked,
    'aria-setsize': of,
    'aria-posinset': place,
    'aria-disabled': off || undefined,
    'aria-describedby': why ? `${id}-why` : undefined,
    'data-active': inHand || undefined,
  };
  const tick = ticked ? h(Glyph, { name: 'check' }) : null;
  if (sheet) {
    const word = h('span', { className: 'pu-sheetmenu__word' }, option.label);
    return h(
      'div',
      { ...shared, className: 'pu-sheetmenu__line' },
      icons ? h('span', { className: 'pu-sheetmenu__icon', 'aria-hidden': true }, drawIcon(option.icon)) : null,
      why ? h('span', { className: 'pu-sheetmenu__text' }, word, h('span', { id: `${id}-why`, className: 'pu-sheetmenu__why' }, why)) : word,
      option.hint === undefined ? null : h('span', { className: 'pu-sheetmenu__hint' }, option.hint),
      h('span', { className: 'pu-sheetmenu__mark', 'aria-hidden': true }, tick),
    );
  }
  const line = h(
    'div',
    { ...shared, className: 'pu-menu__line' },
    icons ? h('span', { className: 'pu-menu__icon', 'aria-hidden': true }, drawIcon(option.icon)) : null,
    h('span', { className: 'pu-menu__word pu-select__word' }, option.label),
    option.hint === undefined ? null : h('span', { className: 'pu-menu__hint' }, option.hint),
    h('span', { className: 'pu-menu__mark', 'aria-hidden': true }, tick),
    why ? h('span', { id: `${id}-why`, hidden: true }, why) : null,
  );
  // Round it at all times, quiet without a reason: one put round it later would draw it anew.
  return h(Tooltip, { label: why ?? '', kind: 'label', side: tipSide, ...(why ? {} : { open: false }), children: line });
});

type LinesProps = {
  listId: string;
  label: string;
  entries: readonly SelectEntry[];
  query: string;
  active: number;
  ticked: string | null | undefined;
  coming: boolean;
  noMatch: string;
  sheet: boolean;
  tipSide: 'left' | 'right';
};

const lineId = (listId: string, index: number): string => `${listId}-${index}`;

/** The options a query leaves, by their places in the entries; every option for an empty one. */
function found(entries: readonly SelectEntry[], query: string): number[] {
  const q = foldWords(query.trim());
  return entries.flatMap((entry, i) => (isOption(entry) && (!q || foldWords(entry.label).includes(q)) ? [i] : []));
}

/** The listbox: options, under the label of their group where there is one, parted by lines. */
function Lines(props: LinesProps): JSX.Element {
  const { listId, label, entries, query, active, ticked, coming, noMatch, sheet, tipSide } = props;
  const left = found(entries, query);
  const place = new Map(left.map((index, k) => [index, k + 1]));
  const icons = entries.some((entry) => isOption(entry) && entry.icon !== undefined);
  // The entries as they stand, gathered by the label above them, up to a separator: a reader hears a group by its name.
  const groups: { label: string | undefined; index: number; nodes: ReactNode[] }[] = [{ label: undefined, index: -1, nodes: [] }];
  entries.forEach((entry, index) => {
    if (isOption(entry)) {
      if (!place.has(index)) return;
      groups.at(-1)!.nodes.push(
        h(Line, {
          key: entry.value,
          id: lineId(listId, index),
          index,
          option: entry,
          place: place.get(index)!,
          of: left.length,
          ticked: entry.value === ticked,
          inHand: index === active,
          icons,
          sheet,
          tipSide,
        }),
      );
    } else if (entry.type === 'label') groups.push({ label: entry.label, index, nodes: [] });
    else {
      if (groups.at(-1)!.label !== undefined) groups.push({ label: undefined, index, nodes: [] });
      // Among what a search leaves there are no parts to separate.
      if (!query.trim()) groups.at(-1)!.nodes.push(h('div', { key: `s${index}`, role: 'presentation', className: sheet ? 'pu-sheetmenu__separator' : 'pu-menu__separator' }));
    }
  });
  const drawn = groups.map((group): ReactNode => {
    if (group.label === undefined) return h(Fragment, { key: group.index }, group.nodes);
    if (!group.nodes.length) return null;
    const id = `${lineId(listId, group.index)}-label`;
    return h(
      'div',
      { key: id, role: 'group', className: 'pu-select__group', 'aria-labelledby': id },
      h('div', { id, role: 'presentation', className: sheet ? 'pu-sheetmenu__group' : 'pu-menu__group' }, group.label),
      group.nodes,
    );
  });
  const quiet = Array.from({ length: COMING }, (_, i) =>
    h('div', { key: `c${i}`, className: sheet ? 'pu-sheetmenu__line pu-sheetmenu__line--coming' : 'pu-menu__line pu-menu__line--coming', 'aria-hidden': true }, h('span', { className: 'pu-skeleton' })),
  );
  return h(
    Fragment,
    null,
    h(
      'div',
      {
        id: listId,
        role: 'listbox',
        className: 'pu-select__lines',
        'aria-label': label,
        'aria-busy': coming || undefined,
        // In the sheet the list itself has the keyboard; at a desk the field keeps it.
        ...(sheet ? { tabIndex: -1, 'aria-activedescendant': active >= 0 ? lineId(listId, active) : undefined } : {}),
      },
      coming ? quiet : drawn,
    ),
    !coming && left.length === 0 ? h('div', { role: 'status', className: 'pu-select__none' }, noMatch) : null,
  );
}

// ------------------------------------------------------------------------------------------------------ the list

/** What both forms of the list are given by the part. */
type FormProps = {
  field: RefObject<HTMLButtonElement | null>;
  lines: LinesProps;
  align: Align;
  /** The search field, when the list has one. */
  search: ReactElement | null;
  searchInput: RefObject<HTMLInputElement | null>;
  /** The line to show as the list opens: the chosen one. */
  start: number;
  /** The line the keys have reached, brought into view; -1 while the pointer leads. */
  at: number;
  /** Closes without a choice; the focus goes back to the field unless a press put it elsewhere. */
  close(how: 'field' | 'outside'): void;
  onKeyDown(event: ReactKeyboardEvent<HTMLElement>): void;
  handlers: Record<string, unknown>;
};

/** Above and below the list in the window. */
const MARGIN = 8;

/**
 * Stands the list so that its chosen line lies over the field, as a Mac's pop-up does; false when the window has no room for
 * that (the list then stays beside the field, where standBeside put it).
 */
function standOver(panel: HTMLElement, field: HTMLElement, line: HTMLElement | null, box: HTMLElement): boolean {
  if (!line) return false;
  const view = panel.ownerDocument.defaultView;
  const at = edgesOf(field);
  // Laid out from the panel's own top, untouched by its opening scale: the line's middle over the field's.
  let down = line.offsetHeight / 2 - box.scrollTop;
  for (let el: HTMLElement | null = line; el && el !== panel; el = el.offsetParent as HTMLElement | null) down += el.offsetTop;
  const top = Math.round((at.top + at.bottom) / 2 - down);
  if (top < MARGIN || top + panel.offsetHeight > (view?.innerHeight ?? 0) - MARGIN) return false;
  panel.style.top = `${top}px`;
  panel.setAttribute('data-side', 'over');
  return true;
}

/** The desk's list, drawn while it is open. */
function SelectList(props: FormProps): JSX.Element | null {
  const { field, lines, align, search, searchInput, start, at, close, onKeyDown, handlers } = props;
  const panel = useRef<HTMLDivElement | null>(null);
  const box = useRef<HTMLDivElement | null>(null);
  const doc = (): Document | undefined => field.current?.ownerDocument;
  const lineAt = (index: number): HTMLElement | null => (index < 0 ? null : (box.current?.querySelector<HTMLElement>(`[data-option="${index}"]`) ?? null));

  useLeaving(panel, { part: field });
  useLayer(true, {
    holds: (node) => Boolean(panel.current?.contains(node) || field.current?.contains(node)),
    surface: () => panel.current,
    opener: () => field.current,
    beside: () => field.current,
    keys: true,
    escape: () => close('field'),
    outside: () => close('outside'),
  }, doc);

  // As it opens, and again when lines that were coming arrive: at least the field's width, its chosen line in view,
  // over the field when there is room, else under it. Then the keyboard goes into its search field, if it has one.
  const shape = `${lines.coming}:${lines.entries.length}`;
  const [along, setAlong] = useState(0);
  useBrowserLayoutEffect(() => {
    const el = panel.current;
    const from = field.current;
    const scroll = box.current;
    if (!el || !from || !scroll) return;
    const stop = followScope(() => field.current, el);
    el.style.minWidth = `${Math.ceil(from.getBoundingClientRect().width)}px`;
    standBeside(el, edgesOf(from), { side: 'bottom', align, gap: 4 }, true);
    const line = lineAt(start);
    const centre = (): void => {
      if (line && scroll.scrollHeight > scroll.clientHeight) scroll.scrollTop += line.getBoundingClientRect().top - scroll.getBoundingClientRect().top - (scroll.clientHeight - line.offsetHeight) / 2;
    };
    // Beside the field it may be held to the room there; over it, it has the window's whole height.
    const held = el.style.maxHeight;
    el.style.maxHeight = '';
    centre();
    // A list with a search field stays beside the field: what is typed in is not to lie where the chosen line was.
    if (search || !standOver(el, from, line, scroll)) {
      el.style.maxHeight = held;
      centre();
    }
    return stop;
  }, [shape, align, along]);
  useBrowserLayoutEffect(() => {
    if (search) searchInput.current?.focus({ preventScroll: true });
  }, []);
  useBrowserLayoutEffect(() => {
    const line = lineAt(at);
    if (line && box.current) revealIn(box.current, line);
  }, [at]);

  // The field gone from under it (a scroll of what holds it, a change of the window's size): it closes, as a menu does.
  // A scroll that leaves the field where it was (the picture's own, as it wears a line) is nothing to it.
  useEffect(() => {
    const stopKeep = panel.current ? keepScroll(panel.current) : undefined;
    const stop = watchPlace(doc()?.defaultView, {
      at: () => field.current,
      own: (scrolled) => Boolean(panel.current?.contains(scrolled)),
      gone: () => close('field'),
      along: () => setAlong((n) => n + 1),
    });
    return () => {
      stop();
      stopKeep?.();
    };
  }, []);

  const home = doc()?.body ?? (typeof document === 'undefined' ? null : document.body);
  if (!home) return null;
  return createPortal(
    h(
      'div',
      {
        ref: panel,
        className: 'pu-menu pu-select__list',
        'data-pu-select': '',
        onKeyDown,
        // The keyboard stays where it is (the field, or the search field): a press on the list moves no focus.
        onMouseDown: (event: ReactMouseEvent) => {
          if (!(event.target instanceof Element) || !event.target.closest('input')) event.preventDefault();
        },
        onContextMenu: (event: ReactMouseEvent) => event.preventDefault(),
      },
      search,
      h('div', { ref: box, className: 'pu-select__scroll', ...handlers }, h(Lines, lines)),
    ),
    home,
  );
}

/** The phone's: a modal sheet of the options, fitted to them, titled by the label. Always there while the scope is a
 *  finger's, closed or open, so that it is seen going down. */
function SelectSheet(props: FormProps & { open: boolean; title: string }): JSX.Element {
  const { field, lines, open, title, search, start, at, close, onKeyDown, handlers } = props;
  const box = useRef<HTMLDivElement | null>(null);
  const first = useRef(start);
  first.current = start;
  const steer = useMemo<SheetSteer>(
    () => ({
      // The options themselves, none of them pressed: a keyboard beside the phone moves from the chosen one, and the
      // phone's own is not raised by the search field.
      land: () => {
        const el = box.current;
        el?.querySelector(`[data-option="${first.current}"]`)?.scrollIntoView?.({ block: 'center' });
        return el?.querySelector<HTMLElement>('[role="listbox"]') ?? null;
      },
      giveBack: () => rememberOpener(field.current),
    }),
    [],
  );
  useBrowserLayoutEffect(() => {
    if (open) box.current?.querySelector(`[data-option="${at}"]`)?.scrollIntoView?.({ block: 'nearest' });
  }, [at]);
  return h(
    SheetSteerContext.Provider,
    { value: steer },
    h(Sheet, {
      modal: true,
      closable: true,
      detents: ['fit'],
      detent: open ? 'fit' : 'closed',
      onDetent: (d) => {
        if (d === 'closed') close('field');
      },
      side: 'auto',
      title,
      className: 'pu-sheetmenu-sheet',
      children: h(
        'div',
        { className: 'pu-select__sheet', 'data-pu-select': '', onKeyDown, onContextMenu: (event: ReactMouseEvent) => event.preventDefault() },
        search,
        h(
          'div',
          { ref: box, className: 'pu-select__scroll', ...handlers },
          h(Lines, lines),
        ),
      ),
    }),
  );
}

// ------------------------------------------------------------------------------------------------------ the part

/** What an open list has shown of itself: its gesture, where it began, the option last sent. */
type Run<T> = { gesture: string; from: T | null; back: () => T | null; mixed: boolean; shown: T | null };

export function Select<T extends string = string>(props: SelectProps<T>): JSX.Element {
  const { label, showLabel = false, options, search = 'auto', align = 'start', mixed: givenMixed = false, loading = false, error, name } = props;
  const words = useChoiceMessages();
  const messages = useMessages();
  const id = useId();
  const listId = `${id}-list`;
  const field = useRef<HTMLButtonElement | null>(null);
  const searchInput = useRef<HTMLInputElement | null>(null);
  // One callback for the field's life: let go and taken again at every drawing, it would be missing at the very moment
  // the sheet closes and gives it the focus back.
  const fieldRef = useMemo(() => joinRefs<HTMLButtonElement | null>(field, props.ref), [props.ref]);
  const { value: given, hold, commit } = useChoice<T | null>(props, field);
  const { row, off, reason, native, named, describedBy, keyed } = useStanding(label, props.disabled, field);
  const touch = useTouchScope(() => field.current);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(-1);
  const run = useRef<Run<T> | null>(null);
  // What the application echoes of a preview is not the choice: until it is made, the choice is what it was as the
  // preview began.
  const value = run.current ? run.current.from : given;
  const mixed = run.current ? run.current.mixed : givenMixed;
  const seek = useTypeahead();
  // Settled as the list opens, for as long as it is open: a field that came or went with the options would take the
  // keyboard with it, and leave what was typed in it filtering unseen.
  const [searches, setSearches] = useState(false);
  const left = found(options, query);
  const usable = left.filter((i) => !(options[i] as SelectOption<T>).disabled);
  const ticked = mixed ? undefined : value;
  const chosenAt = options.findIndex((o) => isOption(o) && o.value === ticked);
  const chosen = chosenAt < 0 ? undefined : (options[chosenAt] as SelectOption<T>);

  // -------------------------------------------------------------------------------------- the gesture
  const show = (index: number): void => {
    const p = latest.current.props;
    const option = options[index];
    if (p.preview === false || !p.onInput || !option || !isOption(option) || option.disabled) return;
    const now = run.current;
    if (now ? now.shown === option.value : !mixed && option.value === value) return;
    if (now) now.shown = option.value;
    else run.current = { gesture: nextGesture('set'), from: value, back: hold.start(value), mixed, shown: option.value };
    p.onInput(option.value, run.current!.gesture);
  };
  /** Takes a preview back: the gesture's cancel. */
  const letGo = (): void => {
    stopWaiting();
    const now = run.current;
    run.current = null;
    if (now) latest.current.props.onCancel?.(now.back(), now.gesture);
  };
  // The pointer's previews, at most one a frame: the line it is on as the frame comes.
  const waiting = useRef<{ view: Window; frame: number; index: number } | null>(null);
  const stopWaiting = (): void => {
    waiting.current?.view.cancelAnimationFrame(waiting.current.frame);
    waiting.current = null;
  };
  const latest = useRef({ props, show, letGo });
  latest.current = { props, show, letGo };

  const openList = (byKeys: boolean): void => {
    if (off || loading) return;
    setQuery('');
    setSearches(search === 'auto' ? options.filter(isOption).length > SEARCH_PAST : search);
    setOpen(true);
    leads.current = 'keys';
    // From the keyboard with nothing chosen, the first option is in hand.
    const first = byKeys && chosenAt < 0 ? (usable[0] ?? -1) : chosenAt;
    setActive(first);
    if (byKeys && chosenAt < 0) show(first);
  };
  /** Closes; the focus is put on the field now, not by a later render (its search field, or the sheet, had it). */
  const shut = (how: 'field' | 'outside'): void => {
    letGo();
    if (how === 'field' && !touch) field.current?.focus({ preventScroll: true });
    setOpen(false);
    setActive(-1);
  };
  const choose = (index: number): void => {
    const option = options[index];
    if (!option || !isOption(option) || option.disabled) return;
    const now = run.current;
    if (option.value !== value || mixed) {
      run.current = null;
      commit(option.value, value, now?.gesture ?? nextGesture('set'));
    }
    shut('field');
  };

  // Turned off, or going away, with a preview showing: it is taken back.
  useEffect(() => {
    if (off && open) shut('outside');
  }, [off]);
  useEffect(() => () => latest.current.letGo(), []);

  // -------------------------------------------------------------------------------------- the keys
  const go = (index: number): void => {
    stopWaiting();
    leads.current = 'keys';
    setActive(index);
    show(index);
  };
  const onKeyDown = (event: ReactKeyboardEvent<HTMLElement>): void => {
    const { key } = event;
    const plainKey = !event.metaKey && !event.ctrlKey && !event.altKey;
    if (isComposed(event.nativeEvent)) return;
    const take = (): void => {
      event.preventDefault();
      event.stopPropagation();
    };
    const press = key === 'Enter' || key === ' ';
    if (!open) {
      if (event.metaKey || event.ctrlKey || !(press || key === 'ArrowDown' || key === 'ArrowUp')) return;
      // Off, it takes the key that would press it all the same, as any button does.
      if (off || loading) return keepPressKeys(event);
      take();
      if (!event.repeat) openList(true);
      return;
    }
    const typing = event.target === searchInput.current;
    if (key === 'Tab') {
      // The page under a sheet cannot take the keyboard until it has gone: it goes back to the field, no further.
      if (touch) take();
      // Closed without a choice, and ⇥ goes on from the field.
      shut('field');
    } else if (key === 'ArrowDown' || key === 'ArrowUp') {
      take();
      const by = key === 'ArrowDown' ? 1 : -1;
      const now = usable.indexOf(active);
      const to = now < 0 ? (by > 0 ? 0 : usable.length - 1) : (now + by + usable.length) % usable.length;
      if (usable.length) go(usable[to]!);
    } else if ((key === 'Home' || key === 'End') && plainKey && !event.shiftKey) {
      take();
      const to = key === 'Home' ? usable[0] : usable.at(-1);
      if (to !== undefined) go(to);
    } else if (press && !(typing && key === ' ')) {
      take();
      // The key that opened the list, still down, chooses nothing.
      if (event.repeat) return;
      if (active >= 0) choose(active);
      else if (typing && usable[0] !== undefined) choose(usable[0]);
    } else if (key.length === 1 && plainKey) {
      if (typing) {
        // Typed into the search field, and heard by nothing else.
        goesNoFurther(event);
        return;
      }
      take();
      const at = seek(key, options.map((o, i) => (isOption(o) && usable.includes(i) ? o.label : null)), active);
      if (at >= 0) go(at);
    }
  };

  // -------------------------------------------------------------------------------------- the pointer
  /** What put the line in hand there: the keys (it is brought into view), or the pointer (nothing scrolls under it). */
  const leads = useRef<'keys' | 'pointer'>('keys');
  // Where the pointer was last: lines that open or scroll under a pointer that has not moved are not rested on.
  const pointerAt = useRef<{ x: number; y: number } | null>(null);
  const lineUnder = (target: EventTarget | null): number => Number((target as Element | null)?.closest?.('[data-option]')?.getAttribute('data-option') ?? -1);
  const handlers = {
    onPointerMove: (event: ReactPointerEvent<HTMLElement>) => {
      if (event.pointerType === 'touch') return;
      const was = pointerAt.current;
      pointerAt.current = { x: event.clientX, y: event.clientY };
      if (was && was.x === event.clientX && was.y === event.clientY) return;
      const index = lineUnder(event.target);
      if (!usable.includes(index) || (index === active && leads.current === 'pointer' && !waiting.current)) return;
      leads.current = 'pointer';
      setActive(index);
      const view = event.currentTarget.ownerDocument.defaultView;
      if (waiting.current) waiting.current.index = index;
      else if (view) {
        const next = { view, index, frame: 0 };
        waiting.current = next;
        next.frame = view.requestAnimationFrame(() => {
          waiting.current = null;
          latest.current.show(next.index);
        });
      }
    },
    // The list left: back to what was chosen. What the keys reached is not the pointer's to take back.
    onPointerLeave: (event: ReactPointerEvent<HTMLElement>) => {
      pointerAt.current = null;
      if (event.pointerType === 'touch' || leads.current !== 'pointer') return;
      letGo();
      setActive(query ? -1 : chosenAt);
    },
    onClick: (event: ReactMouseEvent<HTMLElement>) => choose(lineUnder(event.target)),
  };

  // -------------------------------------------------------------------------------------- the search field
  const search$ = searches
    ? h(
        'div',
        { className: 'pu-select__search' },
        h('input', {
          ref: searchInput,
          type: 'text',
          role: 'combobox',
          className: 'pu-select__query',
          'aria-label': words.search,
          'aria-expanded': true,
          'aria-controls': listId,
          'aria-autocomplete': 'list',
          'aria-activedescendant': active >= 0 ? lineId(listId, active) : undefined,
          placeholder: words.search,
          autoComplete: 'off',
          spellCheck: false,
          value: query,
          onChange: (event: { currentTarget: HTMLInputElement }) => {
            // As its lines are filtered the list keeps the room it opened with: nothing moves under the pointer.
            const around = event.currentTarget.closest<HTMLElement>('[data-pu-select]');
            const body = around?.closest('.pu-sheet__body');
            if (around && !query) {
              around.style.minWidth = `${around.offsetWidth}px`;
              around.style.minHeight = `${Math.min(around.offsetHeight, body ? body.clientHeight - 16 : Infinity)}px`;
            }
            // What is found is seen from its first line, wherever the list was scrolled to.
            const scroller = body ?? around?.querySelector('.pu-select__scroll');
            if (scroller) scroller.scrollTop = 0;
            letGo();
            leads.current = 'keys';
            setQuery(event.currentTarget.value);
            setActive(event.currentTarget.value.trim() ? -1 : chosenAt);
          },
          onBlur: (event: { relatedTarget: EventTarget | null; currentTarget: Element }) => leftTo(event.relatedTarget as Node | null, event.currentTarget),
        }),
      )
    : null;
  /** Focus left the field or the search field: anywhere but the other, the list closes without a choice. */
  const leftTo = (to: Node | null, from: Element): void => {
    if (!open || touch) return;
    const around = from.ownerDocument.querySelector('[data-pu-select]');
    if (to && (field.current?.contains(to) || around?.contains(to))) return;
    shut('outside');
  };

  const written = mixed ? messages.mixed : (chosen?.label ?? props.placeholder ?? words.choose);
  const quiet = mixed || !chosen;
  const why = error ?? reason;
  const lines: LinesProps = {
    listId,
    label,
    entries: options,
    query,
    active,
    ticked,
    coming: loading,
    noMatch: words.noMatch,
    sheet: touch,
    tipSide: isRtl(field.current) ? 'left' : 'right',
  };
  const form: FormProps = { field, lines, align, search: search$, searchInput, start: chosenAt, at: leads.current === 'keys' ? active : -1, close: shut, onKeyDown, handlers };

  const button = h(
    'button',
    {
      ref: fieldRef,
      type: 'button',
      tabIndex: 0,
      role: 'combobox',
      className: 'pu-select__field',
      'aria-haspopup': 'listbox',
      'aria-expanded': open,
      'aria-controls': open ? listId : undefined,
      'aria-activedescendant': open && !touch && !searches && active >= 0 ? lineId(listId, active) : undefined,
      // Its name joined to the words it shows: "Weight, Medium".
      ...(row ? { 'aria-labelledby': `${row.nameId} ${id}-words` } : { 'aria-label': `${label}, ${written}` }),
      'aria-describedby': describedBy(why && `${id}-why`),
      'aria-disabled': (off && !native) || undefined,
      'aria-invalid': error ? true : undefined,
      'data-state': open ? 'open' : 'closed',
      disabled: native,
      onClick: (event: ReactMouseEvent<HTMLElement>) => {
        pointerAt.current = { x: event.clientX, y: event.clientY };
        // Safari gives a pressed button no focus: the keys of the open list are heard here.
        field.current?.focus({ preventScroll: true });
        if (open) shut('field');
        else openList(false);
      },
      onKeyDown,
      // Space opens as it goes down; its release is not another press (Firefox).
      onKeyUp: (event: ReactKeyboardEvent<HTMLElement>) => {
        if (event.key === ' ' || event.key === 'Enter') {
          event.preventDefault();
          event.stopPropagation();
        }
      },
      onBlur: (event: { relatedTarget: EventTarget | null; currentTarget: Element }) => leftTo(event.relatedTarget as Node | null, event.currentTarget),
      onContextMenu: neverTheBrowsers,
    },
    chosen?.icon === undefined || mixed ? null : h('span', { className: 'pu-select__icon', 'aria-hidden': true }, drawIcon(chosen.icon)),
    h('span', { id: `${id}-words`, className: 'pu-select__words', 'data-quiet': quiet || undefined }, written),
    h('span', { className: 'pu-select__chevron', 'aria-hidden': true }, h(ChevronDownIcon, null)),
  );
  const still = loading && !open;
  return h(
    Fragment,
    null,
    h(
      'div',
      {
        className: 'pu-field pu-select',
        'data-state': still ? 'loading' : off ? 'disabled' : error ? 'error' : mixed ? 'mixed' : keyed ? 'keyed' : 'rest',
        'data-keyed': keyed,
      },
      // Pressed, it gives the field the keyboard (a label of the browser's would press the field, and open its list).
      showLabel ? h('span', { className: 'pu-field__label', 'aria-hidden': true, onClick: () => field.current?.focus() }, label) : null,
      still
        ? h('div', { className: 'pu-select__still', role: 'status', 'aria-busy': true, ...named, 'aria-description': messages.loading })
        : whyTip(why, button, open),
      caption(why, `${id}-why`, !!error),
      name ? h('input', { type: 'hidden', name, value: mixed ? '' : (value ?? '') }) : null,
    ),
    touch ? h(SelectSheet, { ...form, open, title: label }) : open ? h(SelectList, form) : null,
  );
}
