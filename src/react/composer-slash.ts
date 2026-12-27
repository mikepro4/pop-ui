'use client';
// A typed slash brings up what Add's menu holds, as a list that stands on the chat's box and is walked with the keys. The
// keyboard is in the field throughout, and the caret where it was: the field only names the line that is lit
// (aria-activedescendant), which is how a screen reader comes to say it.
//
// The slash has to be typed, at the very start: one that is pasted, that the application puts in or that an input method
// makes opens nothing. The words after it narrow the lines. Where they fit none there is no list any more, and they are
// words like any others: so a path at the head of a message is sent as it was typed. Closed by Esc, a press elsewhere or
// the keyboard's leaving, it stays closed until another slash is typed. What stood in the field before the slash was
// typed there is not part of any of this, and stays when a line is taken.
import {
  createElement as h,
  useId,
  useRef,
  useState,
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import { unseen } from './above-keyboard.ts';
import type { MessageText } from './composer-text.ts';
import { edgesOf, followScope, isRtl, keepScroll, revealIn, standBeside, watchPlace, watchSize } from './float.ts';
import { foldWords } from './fold-words.ts';
import { useLayer } from './layers.ts';
import { LineInside } from './menu-line.ts';
import { isItem, isOff, saysMore, type MenuEntry, type MenuItem } from './menu-lines.ts';
import { goesNoFurther, useBrowserLayoutEffect } from './parts.ts';
import { guardSecondPress } from './second-press.ts';
import { Tooltip } from './tooltip.ts';

/** Its distance from the box it stands over. */
const GAP = 6;

/** Whether `words` stand in a text at the start of one of its own. (Both as a search reads them.) */
function startsAWord(text: string, words: string): boolean {
  for (let at = text.indexOf(words); at >= 0; at = text.indexOf(words, at + 1)) if (!/[\p{L}\p{N}]$/u.test(text.slice(0, at))) return true;
  return false;
}

/** A line of the list, and the lines it stands inside, from the level that is shown. */
export type SlashLine = { entry: MenuEntry; within: readonly MenuItem[] };

/**
 * The lines that what was typed leaves, in the menu's own order: all of them for nothing; else those whose label or second
 * line has it at the start of a word, or, where there is none, anywhere. What stands inside another line is found too, by
 * its own name, and says under that which line it belongs to.
 */
export function slashLines(entries: readonly MenuEntry[], typed: string): readonly SlashLine[] {
  if (!typed) return entries.map((entry) => ({ entry, within: [] }));
  // A slash and a space, or a second line: a text.
  if (/^\s|\n/.test(typed)) return [];
  const words = foldWords(typed.trimEnd());
  const every = (from: readonly MenuEntry[], within: readonly MenuItem[]): (SlashLine & { entry: MenuItem })[] =>
    from.filter(isItem).flatMap((entry) => [{ entry, within }, ...(entry.items && !isOff(entry) ? every(entry.items, [...within, entry]) : [])]);
  const all = every(entries, []).map((line) => ({ line, says: [line.entry.label, line.entry.more ?? ''].map(foldWords) }));
  const first = all.filter(({ says }) => says.some((text) => startsAWord(text, words)));
  return (first.length ? first : all.filter(({ says }) => says.some((text) => text.includes(words)))).map(({ line }) => {
    const over = line.within.at(-1);
    return over && line.entry.more === undefined ? { ...line, entry: { ...line.entry, more: over.label } } : line;
  });
}

/** A line the list has turned to: the ids that lead to it from the level before, and what was typed there. */
type Turn = { ids: readonly string[]; typed: string };

/** The line the turns lead to; none once the application has taken it away. */
function lineAt(entries: readonly MenuEntry[], way: readonly Turn[]): MenuItem | undefined {
  let found: MenuItem | undefined;
  for (const id of way.flatMap((turn) => turn.ids)) {
    found = (found ? (found.items ?? []) : entries).filter(isItem).find((item) => item.id === id);
    if (!found) return undefined;
  }
  return found;
}

type SlashOptions = {
  /** Add's lines; none, and nothing opens. */
  entries: readonly MenuEntry[];
  message: MessageText;
  field: RefObject<HTMLTextAreaElement | null>;
  /** What it stands over. */
  box: RefObject<HTMLElement | null>;
  label: string;
};

export type Slash = {
  /** A key of the field's, before the field's own: true when it was the list's. */
  key(event: ReactKeyboardEvent<HTMLTextAreaElement>): boolean;
  /** The hand has changed the text. */
  typed(event: InputEvent): void;
  /** The keyboard has left the field. */
  close(): void;
  /** Whether a press closed it: such a press does nothing else. */
  closedBy(press: Event): boolean;
  /** On the field, while it is open. */
  aria: { 'aria-controls'?: string; 'aria-activedescendant'?: string | undefined };
  list: ReactNode;
};

export function useSlash(options: SlashOptions): Slash {
  const { entries, message, field, box, label } = options;
  const listId = useId();
  // Open: what stood in the field before the slash, and the lines it has turned to. And the line that is lit, with what
  // was typed when it was: other words light the first of their own.
  const [open, setOpen] = useState<{ rest: string; way: readonly Turn[] } | null>(null);
  const [lit, setLit] = useState<{ index: number; id: string; among: string } | null>(null);
  const text = message.text;
  const { rest, way } = open ?? { rest: '', way: [] };
  const typed = open && text.startsWith('/') && text.length > rest.length && text.endsWith(rest) ? text.slice(1, text.length - rest.length) : null;
  const turned = lineAt(entries, way);
  const lines = typed === null || (way.length && !turned) ? [] : slashLines(turned?.items ?? entries, typed);
  const itemAt = (index: number): MenuItem | undefined => {
    const entry = lines[index]?.entry;
    return entry && isItem(entry) && !isOff(entry) ? entry : undefined;
  };
  const usable = lines.flatMap((_, i) => (itemAt(i) ? [i] : []));
  const shown = lines.some(({ entry }) => isItem(entry));
  const among = `${way.length} ${typed}`;
  // The same line, wherever the application has moved it meanwhile.
  const same = lit?.among !== among ? undefined : itemAt(lit.index)?.id === lit.id ? lit.index : usable.find((i) => itemAt(i)!.id === lit.id);
  const at = same ?? usable[0] ?? -1;
  const light = (index: number): void => {
    const item = itemAt(index);
    if (item) setLit({ index, id: item.id, among });
  };
  const closer = useRef<Event | null>(null);

  const close = (): void => {
    if (open) setOpen(null);
  };
  // The slash has gone, or the line it had turned to: there is nothing to come back to.
  const over = open !== null && (typed === null || (way.length > 0 && !turned));
  useBrowserLayoutEffect(() => {
    if (over) setOpen(null);
  }, [over]);

  const put = (words: string): void => message.put(`/${words}${rest}`, words.length + 1);
  const back = (): void => {
    const last = way.at(-1);
    if (!last) {
      close();
      return;
    }
    put(last.typed);
    setOpen({ rest, way: way.slice(0, -1) });
    setLit({ index: -1, id: last.ids.at(-1)!, among: `${way.length - 1} ${last.typed}` });
  };
  const take = (index: number): void => {
    const item = itemAt(index);
    if (!item) return;
    if (item.items) {
      if (!item.items.some(isItem)) return;
      setOpen({ rest, way: [...way, { ids: [...lines[index]!.within, item].map((line) => line.id), typed: typed ?? '' }] });
      put('');
    } else if (item.checked !== undefined) item.onSelect?.();
    else {
      setOpen(null);
      message.put(rest, 0);
      item.onSelect?.();
    }
  };

  const doc = (): Document | null | undefined => field.current?.ownerDocument;
  const panel = useRef<HTMLDivElement | null>(null);
  useLayer(
    shown,
    {
      holds: (node) => Boolean(panel.current?.contains(node) || field.current?.contains(node)),
      surface: () => panel.current,
      opener: () => field.current,
      keys: true,
      escape: back,
      outside: (event) => {
        closer.current = event;
        close();
      },
    },
    doc,
  );

  return {
    key(event) {
      const { key } = event;
      // (⌘ ↵, which sends in every scope, takes the lit line too: what is typed here is no message.)
      if (!shown || event.altKey || event.shiftKey || ((event.metaKey || event.ctrlKey) && key !== 'Enter')) return false;
      if (key === 'ArrowDown' || key === 'ArrowUp') {
        light(usable[(usable.indexOf(at) + (key === 'ArrowDown' ? 1 : -1) + usable.length) % usable.length] ?? -1);
      } else if (key === 'Enter' || key === 'Tab') {
        if (!event.repeat) take(at);
      } else if (key === 'Escape') {
        if (!event.repeat) back();
      } else return false;
      event.preventDefault();
      goesNoFurther(event);
      return true;
    },
    typed(event) {
      const el = field.current;
      const words = message.now();
      // (A message that was sent and stood there has just left before it, and the field is drawn after this.)
      const caret = el?.value === words ? el.selectionStart : words.length;
      // A slash the hand has typed, at the very start: a paste, an input method and the browser's undo tell of themselves by
      // another name. (Words let go on the field, or put back in it, come as typing does.)
      if (!entries.some(isItem) || message.isAdding() || event.inputType !== 'insertText' || caret !== 1 || !words.startsWith('/')) return;
      setOpen({ rest: words.slice(1), way: [] });
      setLit(null);
    },
    close,
    closedBy: (press) => closer.current === press,
    aria: shown ? { 'aria-controls': listId, 'aria-activedescendant': at < 0 ? undefined : `${listId}-${at}` } : {},
    list: shown
      ? h(SlashList, {
          id: listId,
          label: turned?.label ?? label,
          under: turned?.label,
          lines: lines.map(({ entry }) => entry),
          at,
          panel,
          field,
          box,
          light,
          take,
        })
      : null,
  };
}

type ListProps = {
  id: string;
  label: string;
  /** The line it has turned to: its name stands over its own lines. */
  under: string | undefined;
  lines: readonly MenuEntry[];
  at: number;
  panel: RefObject<HTMLDivElement | null>;
  field: RefObject<HTMLElement | null>;
  box: RefObject<HTMLElement | null>;
  light(index: number): void;
  take(index: number): void;
};

function SlashList(props: ListProps): JSX.Element | null {
  const { id, label, under, lines, at, panel, field, box, light, take } = props;
  /** Where the pointer was last seen over the list, and the line it has lit there: nothing scrolls away from under it. */
  const pointer = useRef<{ x: number; y: number } | null>(null);
  const pointed = useRef(-1);
  const marks = lines.some((line) => isItem(line) && (line.items || line.checked !== undefined));
  const icons = lines.some((line) => isItem(line) && line.icon !== undefined);

  // It stands on the box, its foot always as far from it, whatever is typed, however many lines are left and wherever the
  // box goes meanwhile; and never behind a phone's keyboard.
  const shape = [under, ...lines.map((line) => (isItem(line) ? `${line.label}\t${line.more ?? ''}` : line.type))].join('\n');
  const stand = (): void => {
    if (panel.current && box.current) standBeside(panel.current, edgesOf(box.current), { side: 'top', align: 'start', gap: GAP, insets: unseen(panel.current.ownerDocument.defaultView) }, true);
  };
  useBrowserLayoutEffect(() => {
    const el = panel.current;
    if (!el) return;
    const view = el.ownerDocument.defaultView;
    // (What scrolls elsewhere, a talk that follows its end, leaves the box where it is, and this too.)
    const place = watchPlace(view, { at: () => box.current, gone: stand });
    const stops = [followScope(() => box.current, el), keepScroll(el), watchSize([box.current], stand), place];
    // (As a keyboard grows or goes, the box moves first.)
    const after = (): void => void view?.requestAnimationFrame(stand);
    view?.visualViewport?.addEventListener('resize', after);
    return () => {
      view?.visualViewport?.removeEventListener('resize', after);
      stops.forEach((stop) => stop());
    };
  }, []);
  useBrowserLayoutEffect(stand, [shape]);
  useBrowserLayoutEffect(() => {
    const line = panel.current?.querySelector<HTMLElement>('[data-active]');
    if (line && panel.current && at !== pointed.current) revealIn(panel.current, line);
    pointed.current = -1;
  }, [at, shape]);

  const lineUnder = (event: { target: EventTarget | null }): number => Number((event.target as Element | null)?.closest?.('[data-line]')?.getAttribute('data-line') ?? -1);
  const drawn = lines.map((line, index): ReactNode => {
    if (!isItem(line)) return h('div', { key: index, role: 'presentation', className: line.type === 'separator' ? 'pu-menu__separator' : 'pu-menu__group' }, line.type === 'separator' ? null : line.label);
    const lineId = `${id}-${index}`;
    const why = typeof line.disabled === 'string' ? line.disabled : undefined;
    const row = h(
      'div',
      {
        key: index,
        id: lineId,
        role: 'option',
        className: 'pu-menu__line',
        'data-line': index,
        'data-pu-line': line.id,
        'data-active': index === at || undefined,
        'data-danger': line.danger || undefined,
        'aria-selected': index === at,
        'aria-checked': line.checked,
        'aria-disabled': isOff(line) || undefined,
        ...saysMore(line, lineId, why && `${lineId}-why`),
      },
      h(LineInside, { item: line, id: lineId, icons, marks }),
      why ? h('span', { id: `${lineId}-why`, hidden: true }, why) : null,
    );
    return why ? h(Tooltip, { key: index, label: why, kind: 'label', side: isRtl(box.current) ? 'left' : 'right', children: row }) : row;
  });
  const list = h(
    'div',
    {
      ref: panel,
      id,
      role: 'listbox',
      'aria-label': label,
      className: 'pu-menu pu-slashlist',
      'data-icons': icons || undefined,
      'data-marks': marks || undefined,
      'data-state': 'open',
      // A press takes no keyboard from the field.
      onMouseDown: (event: ReactMouseEvent) => event.preventDefault(),
      // Lit by a pointer that moves; not by a list that comes, or is made shorter, under one that rests.
      onPointerMove: (event: ReactPointerEvent) => {
        const { clientX: x, clientY: y } = event;
        const was = pointer.current;
        pointer.current = { x, y };
        if (!was || (was.x === x && was.y === y) || event.pointerType === 'touch') return;
        pointed.current = lineUnder(event);
        light(pointed.current);
      },
      onClick: (event: ReactMouseEvent) => {
        guardSecondPress(event.nativeEvent);
        take(lineUnder(event));
      },
      // (Menu's own lines do the same.)
      onContextMenu: (event: ReactMouseEvent) => {
        event.preventDefault();
        take(lineUnder(event));
      },
    },
    under === undefined ? null : h('div', { role: 'presentation', className: 'pu-menu__group' }, under),
    drawn,
  );
  return typeof document === 'undefined' ? null : createPortal(list, (field.current?.ownerDocument ?? document).body);
}
