'use client';
// The lines over the library browser's grid: the kinds as chips where there is no rail, the open kind's groups with the
// list of every one of them where they do not fit their line, the kind's filters, its own controls (the consumer's), and
// the switch of view. Each of ours is one choice among several, drawn by the package's own parts (Chips, Select,
// Segmented) and told by its id; how a count is written is the family's own word (`count`), so all of them write it alike.
import { createElement as h, Fragment, memo, useRef, useState, type JSX, type Ref } from 'react';
import { ChevronDownIcon, GridDenseIcon, GridIcon, ListIcon } from '../icons/icons.ts';
import { Button } from './button.ts';
import { Chips, FindBeside } from './chips.ts';
import { watchSize } from './float.ts';
import { focusables, focusIsIn } from './focus.ts';
import { chosenOf, isOver, type LibraryControls, type LibraryFilter, type LibraryKind, type LibraryKindGroup, type LibraryView } from './library-model.ts';
import type { LookingMessages } from './looking-messages.ts';
import { useBrowserLayoutEffect } from './parts.ts';
import { Popover } from './popover.ts';
import { Segmented } from './segmented.ts';
import { Select, type SelectEntry } from './select.ts';
import { markEnd, useSideScroll } from './side-scroll.ts';
import { Tooltip } from './tooltip.ts';

type LineProps = {
  /** Names the choice for a reader. */
  label: string;
  options: readonly (LibraryKindGroup & { hue?: LibraryKind['hue'] })[];
  chosen: string | null;
  words: LookingMessages;
  onChoose(id: string): void;
};

/** Chips on one line that scrolls sideways, one of them chosen and in view, always; each with its count after its word. */
export const ChipLine = memo(function ChipLine(props: LineProps): JSX.Element {
  const { label, options, chosen, words, onChoose } = props;
  return h(FindBeside.Provider, {
    value: true,
    children: h(Chips<string>, {
      label,
      scroll: true,
      counts: 'inline',
      writeCount: words.count,
      className: 'pu-librarybrowser__chips',
      options: options.map((o) => ({ value: o.id, label: o.label, ...(o.under ? { under: o.under } : {}), ...(o.count === undefined ? {} : { count: o.count }), ...(o.hue ? { hue: o.hue } : {}), ...(o.icon ? { icon: o.icon } : {}) })),
      value: chosen,
      onCommit: (c) => {
        if (c.value !== null) onChoose(c.value);
      },
    }),
  });
});

/** The same choice as a field that opens the list of every option with its count, the chosen one marked. */
function ChoiceList(props: LineProps & { align?: 'start' | 'end'; ref?: Ref<HTMLButtonElement> }): JSX.Element {
  const { label, options, chosen, words, onChoose, align = 'start', ref } = props;
  return h(Select<string>, {
    ...(ref ? { ref } : {}),
    label,
    align,
    // Nothing is shown by resting on one: what is chosen is another place.
    preview: false,
    options: options.flatMap((o, i): SelectEntry[] => [
      ...(!isOver(o, options[i - 1]) ? [] : [o.under ? ({ type: 'label', label: o.under } as const) : ({ type: 'separator' } as const)]),
      { value: o.id, label: o.label, ...(o.icon ? { icon: o.icon } : {}), ...(o.count === undefined ? {} : { hint: words.count(o.count) }) },
    ]),
    value: chosen,
    onCommit: (c) => {
      if (c.value !== null) onChoose(c.value);
    },
  });
}

/** How wide the chips are together, wherever their line is scrolled to. */
function widthOfAll(line: Element): number {
  const first = line.firstElementChild as HTMLElement | null;
  const last = line.lastElementChild as HTMLElement | null;
  if (!first || !last) return 0;
  // The last one stands at the other end where the line reads right to left.
  return Math.max(first.offsetLeft + first.offsetWidth, last.offsetLeft + last.offsetWidth) - Math.min(first.offsetLeft, last.offsetLeft);
}

/** Whether something is open from this line: nothing on it moves meanwhile. */
const isOpenFrom = (el: Element): boolean => el.querySelector('[aria-expanded="true"]') !== null;

/** Looks at a line again as one of these changes size, and as what is open from it closes. */
function watchLine(el: HTMLElement, sizes: readonly (Element | null)[], look: () => void): () => void {
  const stop = watchSize(sizes, look);
  const Observer = el.ownerDocument.defaultView?.MutationObserver;
  const closes = Observer ? new Observer(look) : null;
  closes?.observe(el, { subtree: true, attributeFilter: ['aria-expanded'] });
  return () => {
    stop();
    closes?.disconnect();
  };
}

/** Told of the keyboard, wherever it is in the lines or in the list opened from them, which is drawn at the end of the page. */
type Keyed = { onFocus(event: { target: EventTarget }): void; onBlur(): void };

/** The open kind's groups. Where the chips do not all fit, a button at the end of their line opens the list of them. */
export const Groups = memo(function Groups(props: LineProps & Keyed): JSX.Element {
  const { options, words, onFocus, onBlur } = props;
  const place = useRef<HTMLDivElement | null>(null);
  const [crowded, setCrowded] = useState(false);
  // Asked of the room the two have together, so whether the button stands there changes nothing of the answer. While its
  // list is open the button stays, and is asked about as the list closes; going, it leaves the keyboard to the chosen chip.
  useBrowserLayoutEffect(() => {
    const el = place.current;
    const line = el?.querySelector('.pu-chips');
    if (!el || !line) return;
    const look = (): void => {
      if (isOpenFrom(el)) return;
      const list = el.querySelector('[role="combobox"]');
      const fit = widthOfAll(line) <= el.clientWidth;
      if (fit && list && list === el.ownerDocument.activeElement) line.querySelector<HTMLElement>('[tabindex="0"]')?.focus({ preventScroll: true });
      setCrowded(!fit);
    };
    look();
    return watchLine(el, [el, line.firstElementChild, line.lastElementChild], look);
  }, [options, words]);
  return h(
    'div',
    { ref: place, className: 'pu-librarybrowser__groups', onFocus, onBlur },
    h(ChipLine, props),
    crowded ? h('div', { className: 'pu-librarybrowser__every' }, h(Tooltip, { label: words.allGroups, kind: 'label', children: h(ChoiceList, { ...props, label: words.allGroups, align: 'end' }) })) : null,
  );
});

/**
 * The open kind's filters: a row for each, its name and its options as chips on a line of their own, the lines starting
 * under one another. Under a finger they are given one row and no more: with several filters each is then a field that
 * opens its list, and the row's end fades while there is more of it to swipe to.
 */
export const Filters = memo(function Filters(props: { filters: readonly LibraryFilter[]; by: Readonly<Record<string, string>>; touch: boolean; words: LookingMessages; onChoose(filter: string, option: string): void }): JSX.Element {
  const { filters, by, touch, words, onChoose } = props;
  const folded = touch && filters.length > 1;
  const row = useRef<HTMLDivElement | null>(null);
  useSideScroll(row, () => false, [folded, filters]);
  useBrowserLayoutEffect(() => {
    const el = row.current;
    return el ? watchSize([el], () => markEnd(el)) : undefined;
  }, [folded]);
  return h(
    'div',
    { ref: folded ? row : null, className: 'pu-librarybrowser__filters', 'data-folded': folded || undefined },
    filters.map((filter) => {
      const line: LineProps = { label: filter.label, options: filter.options, chosen: chosenOf(filter, by), words, onChoose: (option) => onChoose(filter.id, option) };
      const name = h('span', { className: 'pu-librarybrowser__filtername', 'aria-hidden': true }, filter.label);
      return folded ? h('div', { key: filter.id, className: 'pu-librarybrowser__fold' }, name, h(ChoiceList, line)) : h(Fragment, { key: filter.id }, name, h(ChipLine, line));
    }),
  );
});

/** The room between two controls of a line, as the stylesheet has it. */
const APART = 8;

/**
 * The open kind's own controls, on one line that never wraps: as many as it has room for, in their order, and at its end a
 * button that opens the others, each beside its name. One is drawn in one place at a time, and how wide it was when it was
 * last on the line says when it can come back.
 */
export const Controls = memo(function Controls({ own: { label, items } }: { own: LibraryControls }): JSX.Element {
  const line = useRef<HTMLDivElement | null>(null);
  const [most, setMost] = useState(items.length);
  /** Each by its id, the button by none; one that has never been there counts for nothing, so it is drawn and measured. */
  const widths = useRef(new Map<string | null, number>()).current;
  /** The keyboard is on one of them, or in what one opened. */
  const inside = useRef(false);
  const look = useRef(() => {});
  look.current = () => {
    const el = line.current;
    if (!el || isOpenFrom(el)) return;
    // (Beside its button a popover may keep a hidden mark of its own, which is no button.)
    for (const one of el.children as HTMLCollectionOf<HTMLElement>) if (!one.hidden) widths.set(one.getAttribute('data-control'), one.offsetWidth + APART);
    const wide = (n: number, end = 0): number => items.slice(0, n).reduce((sum, { id }) => sum + (widths.get(id) ?? 0), end) - APART;
    let n = items.length;
    if (wide(n) > el.clientWidth) do n -= 1; while (n > 0 && wide(n, widths.get(null)) > el.clientWidth);
    setMost(n);
  };
  useBrowserLayoutEffect(() => {
    look.current();
    // The one with the keyboard has gone behind the button, or the button has gone: the last of the line has it.
    const el = line.current!;
    if (inside.current && focusIsIn(el.ownerDocument, null)) focusables(el).at(-1)?.focus({ preventScroll: true });
  });
  useBrowserLayoutEffect(() => watchLine(line.current!, [line.current], () => look.current()), []);
  const others = items.slice(most);
  return h(
    'div',
    {
      ref: line,
      role: 'group',
      'aria-label': label,
      className: 'pu-librarybrowser__controls',
      onFocus: () => {
        inside.current = true;
      },
      onBlur: () => {
        inside.current = false;
      },
    },
    items.slice(0, most).map(({ id, control }) => h('div', { key: id, 'data-control': id, className: 'pu-librarybrowser__control' }, control)),
    others.length > 0
      ? h(Popover, {
          label,
          trigger: h(Button, { iconEnd: ChevronDownIcon, children: label }),
          children: h(
            'div',
            { className: 'pu-librarybrowser__others' },
            others.map(({ id, label: name, control }) => h(Fragment, { key: id }, h('span', { className: 'pu-librarybrowser__filtername', 'aria-hidden': true }, name), h('div', { className: 'pu-librarybrowser__control' }, control))),
          ),
        })
      : null,
  );
});

const VIEWS: readonly { view: LibraryView; icon: typeof GridIcon }[] = [
  { view: 'large', icon: GridIcon },
  { view: 'dense', icon: GridDenseIcon },
  { view: 'list', icon: ListIcon },
];

/** The switch of view: three signs in one well, ⌘ 1 to ⌘ 3. */
export const ViewSwitch = memo(function ViewSwitch(props: { view: LibraryView; words: LookingMessages; onView(view: LibraryView): void }): JSX.Element {
  const { view, words, onView } = props;
  return h(
    'div',
    { className: 'pu-librarybrowser__views' },
    h(Segmented<LibraryView>, {
      label: words.view,
      options: VIEWS.map((v, i) => ({ value: v.view, icon: v.icon, name: words.views[v.view], keys: `⌘ ${i + 1}` })),
      value: view,
      onCommit: (c) => onView(c.value),
    }),
  );
});
