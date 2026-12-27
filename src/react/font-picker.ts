'use client';
// FontPicker: one font from the application's list, each family named in its own face. A field that opens a list drawn
// in part (useVirtualRows), so thousands scroll as lightly as twenty: search as you type, the kinds as chips, filters
// for what a font has, the pinned groups first.
//
// The value contract, as Select's: opening is no change. The row the pointer rests on, or that the arrows reach, is an
// input, so the picture wears it; keeping a row is that gesture's one commit; the pointer leaving the rows, a search or
// a filter, Esc, ⇥, a press outside or the part going away is its one cancel. Under a finger the list is a full sheet:
// a tap shows a family, a second tap on it keeps it.
//
// The families, their faces and what loads them are the application's (font-faces.ts asks for a face, and lets go).
import {
  createElement as h,
  Fragment,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type Ref,
  type RefObject,
} from 'react';
import { ChevronDownIcon, PlusIcon, SearchIcon } from '../icons/icons.ts';
import { announce } from './announce.ts';
import { keepPressKeys, pressKeys } from './button.ts';
import { Chips } from './chips.ts';
import { caption, useChoice, useStanding, whyTip } from './choice.ts';
import { isComposed } from './composed.ts';
import { useTouchScope } from './density.ts';
import { watchSize } from './float.ts';
import { FaceName, SETTLE_MS, type FaceLoad } from './font-faces.ts';
import { fontRows, isNarrowed, nextRow, scriptsOf, shownName, wholeKey, type FontFamily, type FontFilters, type FontGroup } from './font-search.ts';
import { nextGesture } from './gesture.ts';
import { Glyph } from './glyphs.ts';
import type { MenuEntry } from './menu-lines.ts';
import { useMessages } from './messages-provider.ts';
import { isMenuKey, placeAt, useOwnMenu } from './part-menu.ts';
import { goesNoFurther, joinRefs, ownEvents, useBrowserLayoutEffect, type Align, type Side } from './parts.ts';
import { usePicturesMessages } from './pictures-messages.ts';
import { Popover } from './popover.ts';
import { Select } from './select.ts';
import type { Commit, ValueEvents } from './types.ts';
import { useVirtualRows } from './use-virtual-rows.ts';
import type { Controlled } from './value.ts';

export type { FaceLoad } from './font-faces.ts';
export { searchFonts, type FontFamily, type FontFilters, type FontGroup } from './font-search.ts';

export type FontPickerProps = Controlled<string | null> &
  ValueEvents<string | null> & {
    /** The accessible name and the commit's label. */
    label: string;
    /** Every family, the most used first; null while they come. */
    families: readonly FontFamily[] | null;
    /** Groups listed first: the recent ones, your own. */
    pinned?: readonly FontGroup[];
    /** Loads what a family's name is drawn in: asked once a name has stood near the view for 90 ms, cancelled when it
     *  leaves before the face has come. */
    loadFace?(family: string): FaceLoad;
    /** The kinds offered as chips, by category. Default the five common ones, those your families have. */
    kinds?: readonly { value: string; label: string }[];
    /** Resting on a row, or moving to it by the arrows, sends it as input. Default true. */
    preview?: boolean;
    /** A line at the list's foot. It opens nothing itself: yours to answer. */
    onUpload?(): void;
    /** Where its list opens beside the field, if there is room: over it, for a field in a bar at the foot of what it is about.
     *  Default bottom. */
    side?: Side;
    align?: Align;
    /** Several things in different families: a choice sets them all. */
    mixed?: boolean;
    /** true, or the reason as words (then it stays focusable, the reason shown on rest). */
    disabled?: boolean | string;
    /** Why the list could not come, or what is wrong with the family. */
    error?: string;
    /** Adds a hidden input to a form. */
    name?: string;
    ref?: Ref<HTMLButtonElement>;
  };

/** Rows drawn either side of those in view. */
const EITHER_SIDE = 4;
/** Rows standing for the families while they come. */
const COMING = 12;

// ------------------------------------------------------------------------------------------------------ the list

type ListProps = {
  listId: string;
  label: string;
  families: readonly FontFamily[] | null;
  pinned: readonly FontGroup[];
  kinds: FontPickerProps['kinds'];
  loadFace: FontPickerProps['loadFace'];
  onUpload: FontPickerProps['onUpload'];
  /** The family chosen before anything was shown; none when several differ. */
  chosen: string | null;
  /** What the search begins with: the letter typed on the closed field. */
  begun: string;
  touch: boolean;
  search: RefObject<HTMLInputElement | null>;
  /** Shows a family as input, or (null) takes the preview back. */
  show(family: string | null): void;
  /** A finger's tap: shows it, or keeps what it shows already. */
  tap(family: string): void;
  keep(family: string): void;
};

/** What stands in an open list: made as it opens, gone as it closes. */
function FontList(props: ListProps): JSX.Element {
  const { listId, label, families, pinned, loadFace, onUpload, chosen, touch, search, show, tap, keep } = props;
  const words = usePicturesMessages();
  const [query, setQuery] = useState(props.begun);
  const [filters, setFilters] = useState<FontFilters>({});
  const panel = useRef<HTMLDivElement | null>(null);
  const box = useRef<HTMLDivElement | null>(null);
  const list = useRef<HTMLDivElement | null>(null);
  // What scrolls: the list's own box; in a sheet the sheet's body, whose pull at the top is the sheet's.
  const scroller = useRef<HTMLElement | null>(null);
  useBrowserLayoutEffect(() => {
    scroller.current = panel.current?.closest<HTMLElement>('.pu-sheet__body') ?? box.current;
  });

  const rows = useMemo(() => (families ? fontRows(families, query, filters, pinned, words.allFonts) : []), [families, query, filters, pinned, words]);
  const found = useMemo(() => rows.reduce((n, row) => n + (row.key.startsWith('all\n') ? 1 : 0), 0), [rows]);
  const options = rows.findLast((row) => row.heading === undefined)?.place ?? 0;
  const at = useMemo(() => new Map(rows.map((row, i) => [row.key, i])), [rows]);
  const chosenAt = chosen === null ? -1 : (at.get(wholeKey(chosen)) ?? -1);
  // The row in hand, by its key, so that it is the same family when the list changes. With none, the chosen one, else
  // the first: the best answer to what is typed.
  const [inHand, setInHand] = useState<string | null>(null);
  const narrowed = isNarrowed(query, filters);
  const rest = !narrowed && chosenAt >= 0 ? chosenAt : nextRow(rows, -1, 1);
  const active = (inHand === null ? undefined : at.get(inHand)) ?? rest;

  // As it opens, once its rows are placed: the chosen family in the middle. Before the hook under it reads the scroll,
  // so that the rows there are drawn before anything is painted.
  const opened = useRef(false);
  useBrowserLayoutEffect(() => {
    const sc = scroller.current;
    const el = list.current;
    const pitch = pitchOf();
    if (opened.current || !pitch || !sc || !el) return;
    opened.current = true;
    if (props.begun || chosenAt < 0) return;
    // How far down the rows begin, read once, before anything is scrolled: the popover is drawn a little smaller while it
    // opens, and thousands of rows of scroll measured so would be a screen out.
    const above = el.getBoundingClientRect().top - sc.getBoundingClientRect().top + sc.scrollTop;
    const middle = (): void => {
      sc.scrollTop = Math.max(0, Math.round(above + (chosenAt + 0.5) * pitch - sc.clientHeight / 2));
    };
    middle();
    // A sheet grows to its height as it opens: the family stays in the middle of it until the person does something.
    placing.current = watchSize([sc], middle);
  });
  const placing = useRef<(() => void) | null>(null);
  const placed = (): void => {
    placing.current?.();
    placing.current = null;
  };
  useEffect(() => placed, []);
  const kept = useMemo(() => [active, chosenAt].filter((i) => i >= 0), [active, chosenAt]);
  const vr = useVirtualRows({ count: rows.length, scroller, list, overscan: EITHER_SIDE, threshold: 0, pinned: kept });
  /** A row's height, 0 until one has been measured. */
  const pitchOf = (): number => (rows.length ? Number(vr.listProps.style.height ?? 0) / rows.length : 0);

  // The caret after the letter that opened it.
  useBrowserLayoutEffect(() => {
    const field = search.current;
    if (field) field.setSelectionRange(field.value.length, field.value.length);
  }, []);
  const settle = useRef(SETTLE_MS);
  useBrowserLayoutEffect(() => {
    const el = panel.current;
    const ms = el ? parseFloat(el.ownerDocument.defaultView?.getComputedStyle(el).getPropertyValue('--pu-fontpicker-settle') ?? '') : Number.NaN;
    if (ms >= 0) settle.current = ms;
  }, []);

  /** A search or a filter: from the top, on the best answer, nothing shown. The list keeps the room it had. */
  const narrow = (change: () => void): void => {
    placed();
    show(null);
    if (panel.current && !touch) panel.current.style.minHeight = `${panel.current.offsetHeight}px`;
    if (scroller.current) scroller.current.scrollTop = 0;
    leads.current = 'keys';
    setInHand(null);
    change();
  };
  const filter = (next: FontFilters): void => narrow(() => setFilters(next));

  // ------------------------------------------------------------------------------------------------------ the keys
  const go = (index: number): void => {
    const row = rows[index];
    if (!row || row.heading !== undefined) return;
    leads.current = 'keys';
    placed();
    stopWaiting();
    setInHand(row.key);
    vr.scrollToIndex(index);
    show(row.font.family);
  };
  const onKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>): void => {
    if (isComposed(event.nativeEvent)) return;
    const { key } = event;
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const pitch = pitchOf();
    const screen = pitch ? Math.max(1, Math.floor((box.current?.clientHeight || pitch * 8) / pitch) - 1) : 8;
    const by = { ArrowDown: 1, ArrowUp: -1, PageDown: screen, PageUp: -screen }[key];
    if (by !== undefined) {
      event.preventDefault();
      go(nextRow(rows, active, by));
    } else if (key === 'Enter') {
      event.preventDefault();
      const row = rows[active];
      // The key that opened the list, still down, keeps nothing.
      if (!event.repeat && row && row.heading === undefined) keep(row.font.family);
    }
    // What is typed here is the search's, and no shortcut of the application's.
    if (key.length === 1 || key === 'Enter') goesNoFurther(event);
  };

  // --------------------------------------------------------------------------------------------------- the pointer
  const leads = useRef<'keys' | 'pointer'>('keys');
  /** Where the pointer was last: rows that open or scroll under one that has not moved are not rested on. As the list
   *  opens that is not known: the first move only says where it is. */
  const pointerAt = useRef<{ x: number; y: number } | null>(null);
  /** The pointer's previews, at most one a frame. */
  const waiting = useRef<{ view: Window; frame: number; index: number } | null>(null);
  const stopWaiting = (): void => {
    waiting.current?.view.cancelAnimationFrame(waiting.current.frame);
    waiting.current = null;
  };
  const latest = useRef({ rows, show });
  latest.current = { rows, show };
  useEffect(() => stopWaiting, []);
  const rowUnder = (target: EventTarget | null): number => Number((target as Element | null)?.closest?.('[role="option"]')?.getAttribute('data-index') ?? -1);
  const handlers = {
    onPointerMove: (event: ReactPointerEvent<HTMLElement>) => {
      if (event.pointerType === 'touch') return;
      const was = pointerAt.current;
      pointerAt.current = { x: event.clientX, y: event.clientY };
      if (!was || (was.x === event.clientX && was.y === event.clientY)) return;
      const index = rowUnder(event.target);
      const row = rows[index];
      if (!row || (index === active && leads.current === 'pointer' && !waiting.current)) return;
      leads.current = 'pointer';
      setInHand(row.key);
      const view = event.currentTarget.ownerDocument.defaultView;
      if (waiting.current) waiting.current.index = index;
      else if (view) {
        const next = { view, index, frame: 0 };
        waiting.current = next;
        next.frame = view.requestAnimationFrame(() => {
          waiting.current = null;
          const now = latest.current.rows[next.index];
          if (now && now.heading === undefined) latest.current.show(now.font.family);
        });
      }
    },
    // The rows left: back to what was chosen. What the keys reached is not the pointer's to take back.
    onPointerLeave: (event: ReactPointerEvent<HTMLElement>) => {
      pointerAt.current = { x: Number.NaN, y: Number.NaN };
      if (event.pointerType === 'touch' || leads.current !== 'pointer') return;
      stopWaiting();
      show(null);
      setInHand(null);
    },
    onClick: (event: ReactMouseEvent<HTMLElement>) => {
      const row = rows[rowUnder(event.target)];
      if (!row || row.heading !== undefined) return;
      stopWaiting();
      if (!touch) {
        keep(row.font.family);
        return;
      }
      setInHand(row.key);
      tap(row.font.family);
    },
  };

  // --------------------------------------------------------------------------------------------- what narrows the list
  const offered = useMemo(() => {
    const all = families ?? [];
    const categories = new Set(all.map((font) => font.category));
    const kinds = props.kinds ?? Object.entries(words.kinds).flatMap(([value, name]) => (categories.has(value) ? [{ value, label: name }] : []));
    const having = [
      ...(all.some((font) => font.variable) ? [{ value: 'variable' as const, label: words.variable }] : []),
      ...(all.some((font) => font.axes?.includes('wdth')) ? [{ value: 'width' as const, label: words.widthAxis }] : []),
      ...(all.some((font) => font.italic) ? [{ value: 'italic' as const, label: words.italics }] : []),
    ];
    return { kinds, having, scripts: scriptsOf(all) };
  }, [families, props.kinds, words]);
  const { kinds, having, scripts } = offered;
  const on = (['variable', 'width', 'italic'] as const).filter((what) => filters[what]);

  const said = families === null ? words.fetchingFonts : words.fonts(found);
  const rowId = (index: number): string => `${listId}-${index}`;
  // Words that begin with a number ("2,000 fonts", "2 axes") are read by their own direction: in a right-to-left page the
  // number would otherwise stand after its word.
  const count = h('div', { className: 'pu-fontpicker__count', role: 'status', 'aria-live': 'polite' }, h('span', { dir: 'auto' }, said));
  return h(
    'div',
    // The keyboard stays in the search: a press on the rows moves no focus.
    { ref: panel, className: 'pu-fontpicker__panel', 'data-touch': touch || undefined, onPointerDownCapture: placed, onWheelCapture: placed, onMouseDown: (event: ReactMouseEvent) => void (list.current?.contains(event.target as Node) && event.preventDefault()), onContextMenu: (event: ReactMouseEvent) => event.preventDefault() },
    h(
      'div',
      { className: 'pu-fontpicker__search' },
      h('span', { className: 'pu-fontpicker__glass', 'aria-hidden': true }, h(SearchIcon, null)),
      h('input', {
        ref: search,
        type: 'text',
        role: 'combobox',
        className: 'pu-fontpicker__query',
        'aria-label': words.searchFonts,
        'aria-expanded': true,
        'aria-controls': listId,
        'aria-autocomplete': 'list',
        'aria-activedescendant': active >= 0 ? rowId(active) : undefined,
        placeholder: words.searchFonts,
        autoComplete: 'off',
        autoCapitalize: 'off',
        spellCheck: false,
        enterKeyHint: 'done',
        value: query,
        onChange: (event: { currentTarget: HTMLInputElement }) => {
          const { value } = event.currentTarget;
          narrow(() => setQuery(value));
        },
        onKeyDown,
      }),
    ),
    kinds.length
      ? h(Chips, {
          label: words.kindsOfFont,
          scroll: true,
          clearable: true,
          className: 'pu-fontpicker__kinds',
          options: kinds,
          value: filters.category ?? null,
          onCommit: (c: Commit<string | null>) => {
            const { category: _was, ...left } = filters;
            filter(c.value === null ? left : { ...left, category: c.value });
          },
        })
      : null,
    having.length || scripts.length > 1
      ? h(
          'div',
          { className: 'pu-fontpicker__filters' },
          having.length
            ? h(Chips, {
                label: words.onlyFonts,
                multiple: true,
                options: having,
                value: on,
                onCommit: (c: Commit<readonly string[]>) => filter({ ...filters, variable: c.value.includes('variable'), width: c.value.includes('width'), italic: c.value.includes('italic') }),
              })
            : null,
          scripts.length > 1
            ? h(
                'div',
                { className: 'pu-fontpicker__script' },
                h(Select, {
                  label: words.script,
                  options: [{ value: '', label: words.anyScript }, ...scripts.map((script) => ({ value: script, label: words.scripts[script] ?? script }))],
                  value: filters.script ?? '',
                  preview: false,
                  onCommit: (c: Commit<string | null>) => {
                    const { script: _was, ...left } = filters;
                    filter(c.value ? { ...left, script: c.value } : left);
                  },
                }),
              )
            : null,
        )
      : null,
    count,
    h(
      'div',
      // No stop of the keyboard's of its own: the search moves through it.
      { ref: box, className: 'pu-fontpicker__scroll', tabIndex: -1 },
      h(
        'div',
        { ref: list, id: listId, role: 'listbox', className: 'pu-fontpicker__rows', 'aria-label': label, 'aria-busy': families === null || undefined, ...vr.listProps, ...handlers },
        families === null
          ? Array.from({ length: COMING }, (_, i) => h('div', { key: i, className: 'pu-fontpicker__row', 'aria-hidden': true }, h('span', { className: 'pu-skeleton' })))
          : vr.indices.map((index) => {
              const row = rows[index]!;
              const place = vr.rowProps(index);
              if (row.heading !== undefined) return h('div', { key: row.key, ...place, role: 'presentation', className: 'pu-fontpicker__heading' }, row.heading);
              const { font } = row;
              const name = shownName(font);
              const hint = font.axes && font.axes.length > 1 ? words.axes(font.axes.length) : font.variable ? words.variable : undefined;
              const ticked = font.family === chosen;
              return h(
                'div',
                {
                  key: row.key,
                  ...place,
                  id: rowId(index),
                  role: 'option',
                  className: 'pu-fontpicker__row',
                  'aria-label': hint ? `${name}, ${hint}` : name,
                  'aria-selected': ticked,
                  'aria-setsize': options,
                  'aria-posinset': row.place,
                  'data-active': index === active || undefined,
                  'data-first': index === 0 || rows[index - 1]?.heading !== undefined || undefined,
                },
                h(FaceName, { family: font.family, name, near: index >= vr.first && index <= vr.last, loadFace, settle: settle.current, className: 'pu-fontpicker__name' }),
                hint ? h('span', { className: 'pu-fontpicker__hint', dir: 'auto' }, hint) : null,
                h('span', { className: 'pu-fontpicker__tick', 'aria-hidden': true }, ticked ? h(Glyph, { name: 'check' }) : null),
              );
            }),
      ),
      families !== null && found === 0 ? h('div', { className: 'pu-fontpicker__none' }, h('span', { dir: 'auto' }, words.noFont(query.trim()))) : null,
    ),
    onUpload
      ? h(
          'button',
          {
            type: 'button',
            className: 'pu-fontpicker__upload',
            ...pressKeys,
            onClick: () => {
              show(null);
              onUpload();
            },
          },
          h('span', { className: 'pu-fontpicker__plus', 'aria-hidden': true }, h(PlusIcon, null)),
          words.uploadFont,
        )
      : null,
  );
}

// ------------------------------------------------------------------------------------------------------ the field

/** The field, as the popover opens from it: what the popover gives its trigger goes on the button, the reason round it. */
function FontField(props: { why: string | undefined; quiet: boolean; button: Record<string, unknown>; [given: string]: unknown }): JSX.Element {
  const { why, quiet, button, ...given } = props;
  return whyTip(why, h('button', { ...given, ...button, ref: given['ref'] as Ref<HTMLButtonElement> }), quiet);
}

/** What an open list has shown of itself: its gesture, where it began, the family last sent. */
type Run = { gesture: string; from: string | null; back: () => string | null; mixed: boolean; shown: string | null };

type Opening = { begun: string; n: number };

export function FontPicker(props: FontPickerProps): JSX.Element {
  const { label, families, pinned = NONE, side = 'bottom', align = 'start', mixed: givenMixed = false, error, name } = props;
  const words = usePicturesMessages();
  const messages = useMessages();
  const id = useId();
  const root = useRef<HTMLDivElement | null>(null);
  const field = useRef<HTMLButtonElement | null>(null);
  const search = useRef<HTMLInputElement | null>(null);
  const fieldRef = useMemo(() => joinRefs<HTMLButtonElement | null>(field, props.ref), [props.ref]);
  const { value: given, hold, commit } = useChoice<string | null>(props, field);
  const { row, off, reason, native, describedBy, keyed } = useStanding(label, props.disabled, field);
  const touch = useTouchScope(() => field.current);
  // Open, and with what its search begins; a count, so that each opening is a list of its own.
  const [open, setOpen] = useState<Opening | null>(null);
  const last = useRef<Opening>({ begun: '', n: 0 });
  if (open) last.current = open;
  const shownList = last.current;
  const run = useRef<Run | null>(null);
  // What the application echoes of a preview is not the choice.
  const value = run.current ? run.current.from : given;
  const mixed = run.current ? run.current.mixed : givenMixed;

  const nameOf = (family: string): string => {
    const font = families?.find((one) => one.family === family);
    return font ? shownName(font) : family;
  };

  // ------------------------------------------------------------------------------------------------- the gesture
  const letGo = (): void => {
    const now = run.current;
    run.current = null;
    if (now) latest.current.props.onCancel?.(now.back(), now.gesture);
  };
  const show = (family: string | null): void => {
    const p = latest.current.props;
    if (family === null) {
      letGo();
      return;
    }
    if (p.preview === false || !p.onInput) return;
    const now = run.current;
    if (now ? now.shown === family : !mixed && family === value) return;
    if (now) now.shown = family;
    else run.current = { gesture: nextGesture('rest'), from: value, back: hold.start(value), mixed, shown: family };
    p.onInput(family, run.current!.gesture);
  };
  const latest = useRef({ props, letGo });
  latest.current = { props, letGo };
  useEffect(() => () => latest.current.letGo(), []);

  /** Closes; the popover gives the keyboard back to the field. */
  const shut = (): void => {
    letGo();
    setOpen(null);
  };
  const keep = (family: string): void => {
    const now = run.current;
    if (family !== value || mixed) {
      run.current = null;
      // What the application refused is not said.
      if (commit(family, value, now?.gesture ?? nextGesture('set')) !== false) announce(words.fontIs(label, nameOf(family)), field.current?.ownerDocument);
    }
    shut();
  };
  const tap = (family: string): void => {
    const p = latest.current.props;
    const shown = run.current ? run.current.shown : mixed ? null : value;
    if (p.preview === false || !p.onInput || shown === family) keep(family);
    else show(family);
  };
  // Turned off with its list open: taken back.
  useEffect(() => {
    if (off && open) shut();
  }, [off]);

  const openWith = (begun: string): void => {
    if (off || open) return;
    setOpen({ begun, n: last.current.n + 1 });
  };

  // ------------------------------------------------------------------------------------------------- its menu
  const copy = (): void => void field.current?.ownerDocument.defaultView?.navigator.clipboard?.writeText(nameOf(value ?? '')).catch(() => undefined);
  const rowLines = row?.lines() ?? [];
  const lines: MenuEntry[] = [{ id: 'copy', label: words.copyFamilyName, disabled: mixed || value === null, onSelect: copy }, ...(rowLines.length ? [{ type: 'separator' as const }, ...rowLines] : [])];
  const owned = useOwnMenu(root, lines, 'font', { name: label, from: () => field.current });

  // ------------------------------------------------------------------------------------------------- the field
  const onKeyDown = (event: ReactKeyboardEvent<HTMLElement>): void => {
    if (event.defaultPrevented) return;
    keepPressKeys(event);
    if (isMenuKey(event)) {
      event.preventDefault();
      owned.show(placeAt(event.currentTarget), event.currentTarget);
      return;
    }
    if (open || off || event.metaKey || event.ctrlKey || event.altKey || isComposed(event.nativeEvent)) return;
    const { key } = event;
    const letter = key.length === 1 && key !== ' ';
    if (key !== 'ArrowDown' && key !== 'ArrowUp' && !letter) return;
    event.preventDefault();
    event.stopPropagation();
    if (!event.repeat) openWith(letter ? key : '');
  };
  const quiet = mixed || value === null;
  const written = mixed ? messages.mixed : value === null ? words.chooseFont : nameOf(value);
  const why = error ?? reason;
  const trigger = h(FontField, {
    ref: fieldRef,
    why: reason,
    quiet: open !== null,
    button: {
      type: 'button',
      tabIndex: 0,
      role: 'combobox',
      className: 'pu-select__field',
      ...(row ? { 'aria-labelledby': `${row.nameId} ${id}-words` } : { 'aria-label': `${label}, ${written}` }),
      'aria-describedby': describedBy(why && `${id}-why`),
      'aria-disabled': (off && !native) || undefined,
      'aria-invalid': error ? true : undefined,
      'data-mixed': mixed || undefined,
      disabled: native,
      onKeyDown,
      onKeyUp: keepPressKeys,
    },
  },
    h('span', { id: `${id}-words`, className: 'pu-select__words', 'data-quiet': quiet || undefined }, quiet ? written : h(FaceName, { key: value, family: value, name: written, near: true, loadFace: props.loadFace, className: 'pu-fontpicker__own' })),
    h('span', { className: 'pu-select__chevron', 'aria-hidden': true }, h(ChevronDownIcon, null)),
  );
  return h(
    Fragment,
    null,
    h(
      'div',
      {
        ref: root,
        className: 'pu-field pu-select pu-fontpicker',
        'data-state': off ? 'disabled' : error ? 'error' : mixed ? 'mixed' : keyed ? 'keyed' : 'rest',
        'data-keyed': keyed,
        ...owned.attributes,
        // Its list is drawn elsewhere in the page: what happens in it is not the field's.
        ...ownEvents({ ...owned.handlers, onKeyDown: undefined }),
      },
      h(Popover, {
        label,
        trigger,
        open: open !== null,
        onOpenChange: (next: boolean) => (next ? openWith('') : shut()),
        side,
        align,
        modal: touch,
        // A phone's own keyboard waits until the search is tapped.
        initialFocus: touch ? 'first' : search,
        sheet: { detents: ['full'], defaultDetent: 'full' },
        // Drawn only while it is open; as it closes, the list that was open goes down with its sheet.
        children: h(FontList, {
          key: shownList.n,
          listId: `${id}-list`,
          label,
          families,
          pinned,
          kinds: props.kinds,
          loadFace: props.loadFace,
          onUpload: props.onUpload,
          chosen: mixed ? null : value,
          begun: shownList.begun,
          touch,
          search,
          show,
          tap,
          keep,
        }),
      }),
      error ? h('span', { id: `${id}-why`, className: 'pu-field__hint', 'data-wrong': true }, error) : caption(reason, `${id}-why`),
      name ? h('input', { type: 'hidden', name, value: mixed ? '' : (value ?? '') }) : null,
    ),
    owned.menu,
  );
}

const NONE: readonly FontGroup[] = [];
