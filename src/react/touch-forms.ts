'use client';
// The phone forms of Menu and Popover, drawn under the touch scope in place of their desk forms (loaded on first use
// by touch-forms-load.ts).
//
// A menu is a sheet of lines: a modal sheet fitted to its lines and titled by the menu's name, each line a finger's
// height, its keys left out (they are a keyboard's), a line that cannot act showing why at its end. A submenu is a
// page that slides in, titled by its line, with Back in the head's first place. A tap runs a line once and closes the
// sheet; a tick line flips and stays. Esc and the system's Back go back a page, and close from the first; the scrim,
// a pull down and Done close it. Focus moves into the lines and goes back to what opened the menu.
//
// A popover is a sheet fitted to its content, its title in the sheet's head, modal or not as the popover is; focus
// lands as the popover's rules say, but opening never raises the phone's keyboard by itself.
import {
  createContext,
  createElement as h,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  type Ref,
  type RefObject,
} from 'react';
import { flushSync } from 'react-dom';
import { isRtl } from './float.ts';
import { focusables, type Opener } from './focus.ts';
import { Glyph } from './glyphs.ts';
import { ariaKeys, useKeyPlatform } from './key-hint.ts';
import { isItem, isOff, useTypeahead, type MenuEntry, type MenuItem } from './menu.ts';
import { setRefs, useBrowserLayoutEffect } from './parts.ts';
import { CLOSE_MS, Sheet, SheetSteerContext, useSheetStack, type Detent, type SheetProps, type SheetSteer } from './sheet.ts';

// ------------------------------------------------------------------------------------------------ the sheet of lines

export type MenuSheetProps = {
  items: readonly MenuEntry[];
  /** The first page's title: the menu's name. */
  title: string;
  menuId: string;
  /** Where focus lands as it opens: the first line (opened from the keyboard), the last (↑), or the lines (a press). */
  landing: 'first' | 'last' | 'menu';
  /** Lines still coming, drawn as that many quiet lines. */
  loading?: number | undefined;
  /** What focus goes back to. */
  opener(): Opener;
  /** A line chosen: called once the sheet has closed and given focus back. */
  run(item: MenuItem): void;
  /** The sheet starts going down: the menu reads as closed from now (a press on its trigger opens it afresh). */
  going(): void;
  /** The sheet has gone down (a line ran, or one of the sheet's ways closed it: the scrim, a pull down, Done, Esc or
   *  Back on the first page): the menu is closed. */
  gone(): void;
};

type StackNow = ReturnType<typeof useSheetStack>;

/** What the pages of one sheet of lines share. */
type Pages = {
  items: readonly MenuEntry[];
  menuId: string;
  loading: number;
  run(item: MenuItem): void;
  /** The stack of pages, as the page on top last saw it. */
  stack: { current: StackNow | null };
  /** A page coming back into view gives focus to the line that opened the page above it: by the page's path. Kept
   *  until that page is pushed afresh. */
  cameFrom: Map<string, number>;
  /** Whether the page last pushed was opened from the keyboard: it lands on its first line, else on its lines. */
  byKeys: { current: boolean };
};
const PagesContext = createContext<Pages | null>(null);

/** The lines at a path of submenus. */
function entriesAt(items: readonly MenuEntry[], path: readonly number[]): readonly MenuEntry[] {
  let entries = items;
  for (const index of path) {
    const entry = entries[index];
    entries = entry && isItem(entry) && entry.items ? entry.items : [];
  }
  return entries;
}

const LINE = '[role="menuitem"], [role="menuitemcheckbox"]';
const usableLines = (list: Element): HTMLElement[] => Array.from(list.querySelectorAll<HTMLElement>(LINE)).filter((el) => !el.hasAttribute('aria-disabled'));

/** One page of the sheet: the lines of one level. */
function Lines(props: { path: readonly number[]; title: string }): JSX.Element {
  const { path, title } = props;
  const pages = useContext(PagesContext) as Pages;
  const stack = useSheetStack();
  const platform = useKeyPlatform();
  const baseId = useId();
  const list = useRef<HTMLDivElement | null>(null);
  const [active, setActive] = useState(-1);
  const seek = useTypeahead();
  const entries = entriesAt(pages.items, path);
  const key = path.join('/');
  const usable = entries.map((entry, index) => (isItem(entry) && !isOff(entry) ? index : -1)).filter((i) => i >= 0);

  const focusLine = useCallback((index: number) => {
    setActive(index);
    const el = list.current?.querySelector<HTMLElement>(`[data-index="${index}"]`);
    if (!el) return;
    el.focus({ preventScroll: true });
    el.scrollIntoView?.({ block: 'nearest' });
  }, []);

  // The page on top tells the sheet how to go back. A page that comes back into view gives focus to the line that
  // opened the page above it; a page pushed, to its first line. The first page's focus is the sheet's landing.
  useBrowserLayoutEffect(() => {
    pages.stack.current = stack;
  });
  // Read, not taken: React's strict mode runs this twice as the page comes back, and both runs land on the same line.
  useBrowserLayoutEffect(() => {
    const from = pages.cameFrom.get(key);
    if (from !== undefined) focusLine(from);
    else if (path.length > 0) {
      // From the keyboard, its first line in hand; by a finger, the lines themselves, none of them filled.
      const first = usable[0];
      if (pages.byKeys.current && first !== undefined) focusLine(first);
      else list.current?.focus({ preventScroll: true });
    }
  }, []);

  const choose = (index: number, byKeys = false): void => {
    const entry = entries[index];
    if (!entry || !isItem(entry)) return;
    if (isOff(entry)) {
      // A line that cannot act takes focus, so its reason (its description) is heard; it runs nothing.
      focusLine(index);
      return;
    }
    if (entry.items) {
      pages.cameFrom.set(key, index);
      const next = [...path, index];
      // A page pushed afresh starts at its first line, whatever was done in it the last time it showed.
      pages.cameFrom.delete(next.join('/'));
      pages.byKeys.current = byKeys;
      stack.push({ id: next.join('/'), title: entry.label, body: h(Lines, { path: next, title: entry.label }) });
      return;
    }
    if (entry.checked !== undefined) {
      // A tick line flips and the sheet stays.
      setActive(index);
      entry.onSelect?.();
      return;
    }
    pages.run(entry);
  };

  const move = (by: 1 | -1): void => {
    if (!usable.length) return;
    const at = usable.indexOf(active);
    const next = at < 0 ? (by === 1 ? usable[0] : usable[usable.length - 1]) : usable[(at + by + usable.length) % usable.length];
    if (next !== undefined) focusLine(next);
  };

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    const rtl = isRtl(list.current);
    const take = (): void => {
      event.preventDefault();
      event.stopPropagation();
    };
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      take();
      move(event.key === 'ArrowDown' ? 1 : -1);
    } else if (event.key === 'Home' || event.key === 'End') {
      take();
      const to = usable[event.key === 'Home' ? 0 : usable.length - 1];
      if (to !== undefined) focusLine(to);
    } else if (event.key === 'Enter' || event.key === ' ') {
      take();
      if (active >= 0) choose(active, true);
    } else if (event.key === (rtl ? 'ArrowLeft' : 'ArrowRight')) {
      take();
      const entry = entries[active];
      if (entry && isItem(entry) && entry.items && !isOff(entry)) choose(active, true);
    } else if (event.key === (rtl ? 'ArrowRight' : 'ArrowLeft')) {
      take();
      if (stack.depth > 1) stack.pop();
    } else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey && !event.nativeEvent.isComposing) {
      take();
      const found = seek(event.key, entries.map((e) => (isItem(e) ? e.label : null)), active);
      if (found >= 0) focusLine(found);
    }
  };

  const icons = entries.some((e) => isItem(e) && e.icon !== undefined);
  const marks = entries.some((e) => isItem(e) && (e.items || e.checked !== undefined));

  const drawLine = (entry: MenuEntry, index: number): ReactNode => {
    if (!isItem(entry)) {
      if (entry.type === 'separator') return h('div', { key: index, role: 'separator', className: 'pu-sheetmenu__separator' });
      return h('div', { key: index, role: 'presentation', className: 'pu-sheetmenu__group' }, entry.label);
    }
    const off = isOff(entry);
    const reason = typeof entry.disabled === 'string' ? entry.disabled : undefined;
    const reasonId = reason ? `${baseId}-${index}-why` : undefined;
    return h(
      'div',
      {
        key: index,
        'data-index': index,
        role: entry.checked !== undefined ? 'menuitemcheckbox' : 'menuitem',
        tabIndex: -1,
        className: 'pu-sheetmenu__line',
        'aria-checked': entry.checked === undefined ? undefined : entry.checked,
        'aria-haspopup': entry.items ? 'menu' : undefined,
        'aria-disabled': off || undefined,
        'aria-describedby': reasonId,
        'aria-keyshortcuts': entry.keys ? ariaKeys(entry.keys, platform) : undefined,
        'data-danger': entry.danger || undefined,
        'data-active': active === index || undefined,
        'data-pu-line': entry.id,
        onClick: () => choose(index),
        // Focus put on a line from outside (the sheet's landing) puts it in hand too.
        onFocus: () => setActive(index),
        onContextMenu: (event: { preventDefault(): void }) => event.preventDefault(),
        onPointerEnter: (event: { pointerType: string }) => {
          if (event.pointerType === 'mouse' && !off) focusLine(index);
        },
      },
      icons ? h('span', { className: 'pu-sheetmenu__icon', 'aria-hidden': true }, entry.icon ?? null) : null,
      h('span', { className: 'pu-sheetmenu__word' }, entry.label),
      // Keys are a keyboard's: none on a phone. A reason stands where a value would, and is the line's description.
      reason !== undefined
        ? h('span', { id: reasonId, className: 'pu-sheetmenu__why' }, reason)
        : entry.hint !== undefined
          ? h('span', { className: 'pu-sheetmenu__hint' }, entry.hint)
          : null,
      marks
        ? h(
            'span',
            { className: entry.items ? 'pu-sheetmenu__mark pu-sheetmenu__mark--sub' : 'pu-sheetmenu__mark', 'aria-hidden': true },
            entry.items ? h(Glyph, { name: 'chevron-right' }) : entry.checked ? h(Glyph, { name: 'check' }) : null,
          )
        : null,
    );
  };

  const coming = path.length === 0 ? pages.loading : 0;
  return h(
    'div',
    {
      ref: list,
      role: 'menu',
      tabIndex: -1,
      className: 'pu-sheetmenu',
      'aria-label': title,
      'aria-orientation': 'vertical',
      'data-pu-menu': pages.menuId,
      'data-pu-menu-level': path.length,
      'data-icons': icons || undefined,
      'data-marks': marks || undefined,
      onKeyDown,
    },
    entries.map(drawLine),
    Array.from({ length: Math.max(0, coming) }, (_, i) =>
      h('div', { key: `s${i}`, className: 'pu-sheetmenu__line pu-sheetmenu__line--coming', 'aria-hidden': true }, h('span', { className: 'pu-skeleton' })),
    ),
  );
}

/** The menu's phone form: a modal sheet of lines, fitted to them, with its submenus as pages. */
export function MenuSheet(props: MenuSheetProps): JSX.Element {
  const { items, title, menuId, landing, loading } = props;
  const latest = useRef(props);
  latest.current = props;
  // Going down: the sheet closes at once (its layer gone, focus given back) and is drawn through its close; the menu
  // is told closed after it, so the sheet slides away even when its owner stops drawing the menu as it hears it.
  const [going, setGoing] = useState(false);
  const home = useRef<HTMLSpanElement | null>(null);
  useEffect(() => {
    if (!going) return;
    const view = home.current?.ownerDocument.defaultView;
    const timer = setTimeout(() => latest.current.gone(), view?.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 0 : CLOSE_MS);
    return () => clearTimeout(timer);
  }, [going]);
  const goDown = (): void => {
    // Drawn closed now, so focus is back where it belongs before anything runs.
    flushSync(() => {
      setGoing(true);
      latest.current.going();
    });
  };
  const stack = useRef<StackNow | null>(null);
  const [cameFrom] = useState(() => new Map<string, number>());
  const byKeys = useRef(false);
  const pages = useMemo<Pages>(
    () => ({
      items,
      menuId,
      loading: loading ?? 0,
      run: (item) => {
        goDown();
        latest.current.run(item);
      },
      stack,
      cameFrom,
      byKeys,
    }),
    [items, menuId, loading, cameFrom],
  );
  const steer = useMemo<SheetSteer>(
    () => ({
      land: (sheet) => {
        const list = sheet.querySelector<HTMLElement>('[role="menu"]');
        if (!list) return null;
        const lines = usableLines(list);
        if (landing === 'first' && lines.length) return lines[0] ?? list;
        if (landing === 'last' && lines.length) return lines[lines.length - 1] ?? list;
        return list;
      },
      giveBack: () => latest.current.opener(),
      // Esc and the system's Back go back a page; on the first, they close.
      back: () => {
        const s = stack.current;
        if (!s || s.depth <= 1) return false;
        s.pop();
        return true;
      },
    }),
    [landing],
  );
  const root = useMemo(() => ({ id: 'menu', title, body: h(Lines, { path: [], title }) }), [title]);
  // The trigger's aria-controls names the sheet, whichever page it shows.
  const named = useCallback(
    (el: HTMLDivElement | null) => {
      if (el && el.id !== menuId) el.id = menuId;
    },
    [menuId],
  );
  return h(
    SheetSteerContext.Provider,
    { value: steer },
    h('span', { ref: home, hidden: true }),
    h(Sheet, {
      modal: true,
      closable: true,
      detents: ['fit'],
      detent: going ? 'closed' : 'fit',
      onDetent: (d) => {
        if (d === 'closed') {
          setGoing(true);
          latest.current.going();
        }
      },
      side: 'auto',
      className: 'pu-sheetmenu-sheet',
      ref: named,
      children: h(PagesContext.Provider, { value: pages }, h(Sheet.Stack, { root })),
    }),
  );
}

// ------------------------------------------------------------------------------------------------------- the sheet

export type PopoverSheetProps = {
  /** The id the trigger's aria-controls names: given to the sheet. */
  id: string;
  open: boolean;
  label: string;
  title?: ReactNode;
  modal: boolean;
  initialFocus: RefObject<HTMLElement | null> | 'first' | 'none';
  sheet: Omit<SheetProps, 'children'> | undefined;
  /** What focus goes back to. */
  opener(): Opener;
  /** Besides the sheet, what a press may land on without closing it (the trigger). */
  holds(node: Node): boolean;
  /** Closed by the sheet's ways ('keys'), by a press outside a sheet that is not modal, or by ⇥ past its last control. */
  close(how: 'keys' | 'outside' | 'tab'): void;
  children: ReactNode;
  ref?: Ref<HTMLDivElement> | undefined;
};

/** Fields that raise a phone's keyboard when they take focus. */
const TYPED = new Set(['text', 'search', 'email', 'url', 'tel', 'password', 'number']);
function raisesKeyboard(el: Element): boolean {
  const view = el.ownerDocument.defaultView;
  if (view && el instanceof view.HTMLTextAreaElement) return !el.readOnly;
  if (view && el instanceof view.HTMLInputElement) return TYPED.has(el.type) && !el.readOnly;
  return (el as HTMLElement).isContentEditable === true;
}

/** The popover's phone form: a sheet fitted to its content, modal or not as the popover is. */
export function PopoverSheet(props: PopoverSheetProps): JSX.Element {
  const { open, label, title, modal, sheet = {} } = props;
  const latest = useRef(props);
  latest.current = props;
  const allowed = sheet.detents ?? ['fit'];
  const first: Detent = sheet.defaultDetent && sheet.defaultDetent !== 'closed' ? sheet.defaultDetent : allowed.includes('fit') ? 'fit' : (allowed[0] ?? 'fit');
  const [at, setAt] = useState<Detent>(first);
  // A press outside put focus where it landed: closing gives nothing back. Forgotten when it opens again.
  const pressedOutside = useRef(false);
  useBrowserLayoutEffect(() => {
    if (open) pressedOutside.current = false;
  }, [open]);

  const steer = useMemo<SheetSteer>(
    () => ({
      land: (el) => {
        const p = latest.current;
        const head = el.querySelector<HTMLElement>('.pu-sheet__title');
        if (p.initialFocus === 'none') return p.modal ? head : null;
        // Given by the consumer: taken as it is, a field too.
        if (p.initialFocus !== 'first') return p.initialFocus.current ?? head ?? el;
        // Its first control, unless that would raise the keyboard: then the title, and the field is one ⇥ away.
        const control = focusables(el.querySelector('.pu-sheet__body') ?? el)[0];
        if (control && !raisesKeyboard(control)) return control;
        return head ?? el;
      },
      giveBack: () => (pressedOutside.current ? null : latest.current.opener()),
      holds: (node) => latest.current.holds(node),
      outside: () => {
        pressedOutside.current = true;
        latest.current.close('outside');
      },
    }),
    [],
  );

  const theirRef = props.ref;
  const named = useCallback(
    (el: HTMLDivElement | null) => {
      if (el && el.id !== props.id) el.id = props.id;
      setRefs(el, theirRef);
    },
    [props.id, theirRef],
  );

  // Not modal, ⇥ past its last control closes it and focus goes on from what opened it, as the popover's does.
  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    if (modal || event.key !== 'Tab' || event.shiftKey) return;
    const surface = event.currentTarget.closest('.pu-sheet');
    const list = surface ? focusables(surface) : [];
    if (list[list.length - 1] === event.currentTarget.ownerDocument.activeElement) latest.current.close('tab');
  };

  const { detent: _detent, defaultDetent: _default, onDetent, ...rest } = sheet;
  return h(
    SheetSteerContext.Provider,
    { value: steer },
    h(Sheet, {
      closable: true,
      side: 'auto',
      detents: allowed,
      title: title ?? label,
      label,
      ...rest,
      modal,
      ref: named,
      detent: open ? at : 'closed',
      onDetent: (d) => {
        onDetent?.(d);
        if (d === 'closed') latest.current.close('keys');
        else setAt(d);
      },
      children: h('div', { className: 'pu-popover-sheet', 'data-pu-popover': '', onKeyDown }, props.children),
    }),
  );
}
