'use client';
// The menu's form under the touch scope: a modal sheet of lines, fitted to them and titled by the menu's name, each
// line a finger's height, its submenus pages of the sheet. Menu (menu.ts) draws it with the same props as the desk's
// list; what both forms share is menu-lines.ts.
import {
  createContext,
  createElement,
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
} from 'react';
import { flushSync } from 'react-dom';
import { isComposed } from './composed.ts';
import { isRtl } from './float.ts';
import { focusables, type Opener } from './focus.ts';
import { Glyph } from './glyphs.ts';
import { ariaKeys, useKeyPlatform } from './key-hint.ts';
import { isItem, isOff, moreId, saysMore, useTypeahead, type MenuEntry, type MenuItem } from './menu-lines.ts';
import { useBrowserLayoutEffect } from './parts.ts';
import { CLOSE_MS, Sheet, SheetSteerContext, useSheetStack, type SheetSteer } from './sheet.ts';

// The menu's form under the touch scope. A modal sheet fitted to its lines and titled by the menu's name, each line a
// finger's height, its keys left out (they are a keyboard's), a line that cannot act saying why under its word. A
// submenu is a page that slides in, titled by its line, with Back in the head's first place. A tap runs a line once
// and closes the sheet; a tick line flips and stays. Esc and the system's Back go back a page, and close from the
// first; the scrim, a pull down and Done close it; ⇥ closes it as at a desk. Focus moves into the lines and goes back
// to what opened the menu.
export type MenuSheetProps = {
  items: readonly MenuEntry[];
  /** The menu's name, said to a reader. */
  label: string;
  /** The first page's title: the name of the thing it is the menu of, else the menu's. */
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
  /** ⇥ or ⇧ ⇥: the sheet closes and gives focus back at once, running nothing. */
  leave(): void;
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

  /** `pointed`: the line is under a pointer, which nothing scrolls away from. */
  const focusLine = useCallback((index: number, pointed = false) => {
    setActive(index);
    const el = list.current?.querySelector<HTMLElement>(`[data-index="${index}"]`);
    if (!el) return;
    el.focus({ preventScroll: true });
    if (!pointed) el.scrollIntoView?.({ block: 'nearest' });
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
      stack.push({ id: next.join('/'), title: entry.label, body: createElement(Lines, { path: next, title: entry.label }) });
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
    } else if (event.key === 'Tab') {
      // As at a desk: ⇥ and ⇧ ⇥ close the menu, and focus moves on from what opened it. The sheet's own hold on ⇥
      // is not asked (closed, it holds nothing), and the browser's move starts from where focus is now back.
      event.stopPropagation();
      pages.leave();
      // Back inside a sheet that holds focus (a dial's, under its menu): ⇥ goes round inside it, never out of it.
      const at = list.current?.ownerDocument.activeElement;
      const holder = at?.closest('[aria-modal="true"]');
      const around = holder ? focusables(holder) : [];
      const first = around[0];
      const last = around[around.length - 1];
      if (!first || !last) return;
      if (!event.shiftKey && at === last) {
        event.preventDefault();
        first.focus();
      } else if (event.shiftKey && at === first) {
        event.preventDefault();
        last.focus();
      }
    } else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey && !isComposed(event.nativeEvent)) {
      take();
      const found = seek(event.key, entries.map((e) => (isItem(e) ? e.label : null)), active);
      if (found >= 0) focusLine(found);
    }
  };

  const icons = entries.some((e) => isItem(e) && e.icon !== undefined);
  const marks = entries.some((e) => isItem(e) && (e.items || e.checked !== undefined));

  const drawLine = (entry: MenuEntry, index: number): ReactNode => {
    if (!isItem(entry)) {
      if (entry.type === 'separator') return createElement('div', { key: index, role: 'separator', className: 'pu-sheetmenu__separator' });
      return createElement('div', { key: index, role: 'presentation', className: 'pu-sheetmenu__group' }, entry.label);
    }
    const off = isOff(entry);
    const reason = typeof entry.disabled === 'string' ? entry.disabled : undefined;
    const reasonId = reason ? `${baseId}-${index}-why` : undefined;
    return createElement(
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
        ...saysMore(entry, `${baseId}-${index}`, reasonId),
        'aria-keyshortcuts': entry.keys ? ariaKeys(entry.keys, platform, entry.otherKeys) : undefined,
        'data-danger': entry.danger || undefined,
        'data-active': active === index || undefined,
        'data-pu-line': entry.id,
        onClick: () => choose(index),
        // Focus put on a line from outside (the sheet's landing) puts it in hand too.
        onFocus: () => setActive(index),
        onContextMenu: (event: { preventDefault(): void }) => event.preventDefault(),
        onPointerEnter: (event: { pointerType: string }) => {
          if (event.pointerType === 'mouse' && !off) focusLine(index, true);
        },
      },
      icons ? createElement('span', { className: 'pu-sheetmenu__icon', 'aria-hidden': true }, entry.icon ?? null) : null,
      // A reason stands whole under the word, on as many lines as it needs (a finger cannot rest on a line to read
      // what is cut), and is the line's description. The word stays on one line.
      reason !== undefined || entry.more !== undefined
        ? createElement(
            'span',
            { className: 'pu-sheetmenu__text' },
            createElement('span', { className: 'pu-sheetmenu__word' }, entry.label),
            entry.more !== undefined ? createElement('span', { id: moreId(`${baseId}-${index}`), className: 'pu-sheetmenu__more' }, entry.more) : null,
            reason !== undefined ? createElement('span', { id: reasonId, className: 'pu-sheetmenu__why' }, reason) : null,
          )
        : createElement('span', { className: 'pu-sheetmenu__word' }, entry.label),
      // Keys are a keyboard's: none on a phone. A value stands at the end.
      entry.hint !== undefined ? createElement('span', { className: 'pu-sheetmenu__hint' }, entry.hint) : null,
      marks
        ? createElement(
            'span',
            { className: entry.items ? 'pu-sheetmenu__mark pu-sheetmenu__mark--sub' : 'pu-sheetmenu__mark', 'aria-hidden': true },
            entry.items ? createElement(Glyph, { name: 'chevron-right' }) : entry.checked ? createElement(Glyph, { name: 'check' }) : null,
          )
        : null,
    );
  };

  const coming = path.length === 0 ? pages.loading : 0;
  return createElement(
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
      createElement('div', { key: `s${i}`, className: 'pu-sheetmenu__line pu-sheetmenu__line--coming', 'aria-hidden': true }, createElement('span', { className: 'pu-skeleton' })),
    ),
  );
}

/** The menu's phone form: a modal sheet of lines, fitted to them, with its submenus as pages. */
export function MenuSheet(props: MenuSheetProps): JSX.Element {
  const { label, title, menuId, landing, loading } = props;
  // Its first line may be the words that head it here: they are not written twice.
  const [first] = props.items;
  const said = first !== undefined && !isItem(first) && first.type === 'label' && first.label === title;
  const items = useMemo(() => (said ? props.items.slice(1) : props.items), [props.items, said]);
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
      leave: goDown,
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
  const root = useMemo(() => ({ id: 'menu', title, body: createElement(Lines, { path: [], title: label }) }), [title, label]);
  // The trigger's aria-controls names the sheet, whichever page it shows.
  const named = useCallback(
    (el: HTMLDivElement | null) => {
      if (el && el.id !== menuId) el.id = menuId;
    },
    [menuId],
  );
  return createElement(
    SheetSteerContext.Provider,
    { value: steer },
    createElement('span', { ref: home, hidden: true }),
    createElement(Sheet, {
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
      children: createElement(PagesContext.Provider, { value: pages }, createElement(Sheet.Stack, { root })),
    }),
  );
}
