'use client';
// An application's side: where one is, and everywhere else one can go. At its head a node of the consumer's (who, which
// workspace) and the button that folds it; then a find; then the places in groups, one of which may grow, take the room
// that is left and scroll alone; and a foot. Folded it is a rail of the same places as icons, each with its whole name.
//
// A place is drawn once, whole or folded: in a rail its words are hidden from sight and never taken away, so its name, the
// keyboard on it and a press under way are the same in both. Which of the two it is comes of the room its shell has
// (side-nav-shell.ts) and is the stylesheet's to say, before any script has run; here is what a person does with it.
//
// A place with an address is a link (nav-place.ts). The arrows walk through every place of the side; ⇥ stops once in a group.
import { createElement as h, Fragment, memo, useContext, useEffect, useId, useRef, useState, type FocusEvent as ReactFocusEvent, type JSX, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type ReactNode, type Ref, type TouchEvent as ReactTouchEvent } from 'react';
import { announce } from './announce.ts';
import { Badge } from './badge.ts';
import { keepPressKeys, pressKeys } from './button.ts';
import { writeCount } from './count-words.ts';
import { revealIn, watchSize } from './float.ts';
import { focusables, focusIsIn, inItsPlace, isFocusable } from './focus.ts';
import { nextGesture } from './gesture.ts';
import { IconButton } from './icon-button.ts';
import { ariaKeys, useKeyPlatform } from './key-hint.ts';
import { KeyHint } from './key-tiles.ts';
import { useLanguage } from './language.ts';
import { controlAt, typedFieldAt } from './menu-host.ts';
import type { MenuEntry } from './menu.ts';
import { isMenuKey, placeAt, useOwnMenu } from './part-menu.ts';
import { cx, drawIcon, ownEvents, renderPart, useBrowserLayoutEffect, type IconLike, type RenderProp } from './parts.ts';
import { byKeys, goesHere, openInTab, OVER, placeIdAt, placeIn, useLinksKeepMenu, type PlaceState } from './nav-place.ts';
import { usePlacesMessages } from './places-messages.ts';
import { RenameField } from './rename-field.ts';
import { guardSecondPress } from './second-press.ts';
import { SideNavFitContext, SideNavShell } from './side-nav-shell.ts';
import { Skeleton } from './skeleton.ts';
import { Tooltip } from './tooltip.ts';
import type { Commit } from './types.ts';
import { PanelLeftIcon, PlusIcon, SearchIcon } from '../icons/icons.ts';

export type SideNavItem = {
  /** Its own in the whole side. */
  id: string;
  label: string;
  /** Without one (or a picture) its first letter stands for it in a rail. */
  icon?: IconLike;
  /** In the icon's place: a project's picture, a face. */
  picture?: ReactNode;
  /** Its address. The place is then a link and opens as every link does; without one it is a button. */
  href?: string;
  /** How many it holds, at its end. */
  count?: number;
  /** What is new in it: how many, or a dot. */
  badge?: number | 'dot';
  /** Its own menu. A link's then begins with "Open in a new tab"; a link with no menu here keeps the browser's. */
  menu?: readonly MenuEntry[];
  /** Renamed where it stands, by F2 or its menu: one commit. */
  onRename?(commit: Commit<string>): void;
  /** true, or the reason it cannot be gone to, said and shown on rest. */
  disabled?: boolean | string;
};

export type SideNavGroup = {
  id: string;
  /** Its heading, which names its list too. */
  label?: string;
  items: readonly SideNavItem[];
  /** A + at the end of its heading. */
  add?: { label: string; keys?: string; onAdd(): void };
  /** The one group that takes the room that is left and scrolls alone: a long list of projects. */
  grow?: boolean;
  /** Places still to come: as many quiet rows after its items. */
  loading?: number;
};

export type SideNavProps = {
  /** Names the navigation: "Studio". Not shown. */
  label: string;
  /**
   * At its head: a workspace's switcher. What of it (or of the foot) belongs to one form alone carries
   * data-pu-side="whole" or data-pu-side="rail", and is right before any script has run.
   */
  head?: ReactNode;
  /** The find: a button that opens the consumer's own, with its key beside it. */
  find?: { label: string; keys?: string; onFind(): void };
  groups: readonly SideNavGroup[];
  /** The place one is at, by its id. */
  current: string | null;
  /**
   * A place was pressed. A link is followed by the browser (or by a router's own link, given as `render`) all the same,
   * unless this prevents the event's default. A press that opens a link elsewhere (⌘, ⇧, the middle button) is not told.
   */
  onNavigate?(id: string, event: ReactMouseEvent<HTMLElement>): void;
  /** Draws a link in the place of <a>: render={<Link href="" />}, or a function of its props. */
  render?: RenderProp<PlaceState>;
  foot?: ReactNode;
  /** Forces the rail (true) or the whole (false). Left out: its shell's width decides, then a person's own fold. */
  folded?: boolean;
  /** A person folded it or opened it. */
  onFold?(folded: boolean): void;
  /** The key the application folds it by, shown with the button: "⌘ \". */
  foldKeys?: string;
  /** The side's own menu: on its ground, and by ⇧ F10 on a control of it that has none (a link keeps the browser's). */
  menu?: readonly MenuEntry[];
  className?: string;
  ref?: Ref<HTMLDivElement>;
};

/** What scrolls in the side: all its groups together, when even the fixed ones have no room, and the one that grows. */
const SCROLLS = '.pu-sidenav__groups, [data-grow] > .pu-sidenav__list';
/** Its widest rail (px): the stylesheet's own bound between the two forms. */
const RAIL_MOST = 120;
/** How long after a list last moved a hand is still scrolling it (ms). */
const STILL_AFTER = 200;
/** The lengths of the words of the rows still to come. */
const COMING = ['64%', '46%', '72%'];

/** Every place of the side, as drawn. */
const placesOf = (nav: Element): HTMLElement[] => Array.from(nav.querySelectorAll<HTMLElement>('[data-place]'));
/** The group a place is drawn in. */
const groupOf = (place: Element): string | null => place.closest('[data-group]')?.getAttribute('data-group') ?? null;
const reached = (item: SideNavItem | undefined): boolean => item !== undefined && item.disabled !== true;
const clock = (): number => performance.now();

/** What a list showed as it last moved, or as its places last changed: its rows then, the first in sight and how much of that
 *  was not (a share of its height), and the last. `wrote` is where the side itself scrolled it to: that is no hand's doing. */
type Mark = { rows: ArrayLike<HTMLElement>; first: HTMLElement; part: number; last: HTMLElement; wrote: number };

/** The rows of a scroller, one under another. (The group whose list scrolls alone is one row of what holds all the groups:
 *  its places are that list's.) */
const rowsOf = (box: HTMLElement): NodeListOf<HTMLElement> =>
  box.querySelectorAll(box.matches('.pu-sidenav__list') ? '.pu-sidenav__row' : '.pu-sidenav__group:not([data-grow]) .pu-sidenav__row, .pu-sidenav__group[data-grow]');

/** The rows of a scroller in sight, found by halves. */
function rowsSeen(box: HTMLElement): Omit<Mark, 'wrote'> | null {
  const rows = rowsOf(box);
  const view = box.getBoundingClientRect();
  /** The first row that `passes`, which every row after it does too. */
  const from = (passes: (row: DOMRect) => boolean): number => {
    let low = 0;
    for (let high = rows.length; low < high; ) {
      const middle = (low + high) >> 1;
      if (passes(rows[middle]!.getBoundingClientRect())) high = middle;
      else low = middle + 1;
    }
    return low;
  };
  const first = rows[from((r) => r.bottom > view.top + 0.5)];
  const last = rows[from((r) => r.top >= view.bottom - 0.5) - 1];
  if (!first || !last) return null;
  const r = first.getBoundingClientRect();
  return { rows, first, part: r.height > 0 ? (view.top - r.top) / r.height : 0, last };
}

let letters: Intl.Segmenter | undefined;
/** The first letter of a name as it is read: with its accents, an emoji whole. */
function letterOf(name: string): string {
  const words = name.trim();
  if (!('Segmenter' in Intl)) return Array.from(words)[0] ?? '';
  letters ??= new Intl.Segmenter(undefined, { granularity: 'grapheme' });
  return letters.segment(words)[Symbol.iterator]().next().value?.segment ?? '';
}

/** What a row asks of its side. The same for good, so that a row is drawn again for its own sake only. */
type Kit = {
  /** The place as it is given now, if it still is. */
  now(id: string): SideNavItem | undefined;
  go(id: string, event: ReactMouseEvent<HTMLElement>): void;
  /** Its menu opens: the keyboard comes back to it, or to the one in its place. */
  leave(id: string): void;
};

type PlaceProps = {
  item: SideNavItem;
  current: boolean;
  /** ⇥ stops here in its group. */
  stop: boolean;
  folded: boolean;
  /** Others of its group have an icon: it keeps their room before its words. */
  room: boolean;
  language: string;
  render: RenderProp<PlaceState> | undefined;
  kit: Kit;
};

const Place = memo(function Place(props: PlaceProps): JSX.Element {
  const { item, current, folded, kit } = props;
  const { id, label, href, count, badge } = item;
  const words = usePlacesMessages();
  const self = useRef<HTMLElement | null>(null);
  const off = !reached(item) || typeof item.disabled === 'string';
  const reason = typeof item.disabled === 'string' ? item.disabled : undefined;

  // ---------------------------------------------------------------------------------------- renamed in place
  const [renaming, setRenaming] = useState(false);
  const editing = renaming && !folded;
  useEffect(() => {
    if (folded) setRenaming(false);
  }, [folded]);
  const edited = useRef(false);
  useBrowserLayoutEffect(() => {
    // Its field has ended with the keyboard in it: the place has it again. (Left for another control, it stays there.)
    if (edited.current && !editing && focusIsIn(self.current!.ownerDocument, null)) self.current!.focus({ preventScroll: true });
    edited.current = editing;
  }, [editing]);
  const renamed = (name: string | null, held = false): void => {
    // The place as it is now: one taken away with its field has no name to keep.
    const now = kit.now(id);
    if (name && now && name !== now.label) now.onRename?.({ value: name, from: now.label, gesture: nextGesture('type'), label: words.rename });
    // Kept by a press elsewhere with the keyboard still in it, the field stays until that leaves.
    if (!held) setRenaming(false);
  };

  // ------------------------------------------------------------------------------------------------ its menu
  const theirs = item.menu ?? [];
  const names = item.onRename !== undefined && !folded && !off;
  const lines: MenuEntry[] = [];
  if (names || theirs.length) {
    if (href !== undefined && !off) lines.push({ id: 'pu-open', label: words.openInTab, onSelect: () => openInTab(self.current) });
    if (names) lines.push({ id: 'pu-rename', label: words.rename, keys: 'F2', onSelect: () => setRenaming(true) });
    if (lines.length && theirs.length) lines.push({ type: 'separator' });
    lines.push(...theirs);
  }
  const has = lines.length > 0;
  const owned = useOwnMenu(self, has ? lines : false, 'place', { name: label, before: () => kit.leave(id) });

  // Its words are cut short: found as the pointer or the keyboard comes to it, and its tooltip then says them whole.
  const [cut, setCut] = useState(false);
  const look = (): void => {
    const word = self.current?.querySelector('.pu-sidenav__word');
    setCut(word !== null && word !== undefined && word.scrollWidth > word.clientWidth);
  };

  const news = badge === 'dot' ? words.news : badge ? words.newCount(badge) : '';
  const said = [count === undefined ? label : words.counted(label, count), news].filter(Boolean).join(', ');
  const sign = item.picture || (item.icon === undefined ? null : drawIcon(item.icon));
  const signNode = h(
    'span',
    { className: 'pu-sidenav__sign', 'data-picture': item.picture ? '' : undefined, 'data-letter': sign !== null ? undefined : props.room ? 'room' : '', 'aria-hidden': true },
    sign ?? letterOf(label),
  );
  if (editing)
    return h(
      'div',
      { className: 'pu-sidenav__renaming', 'data-place': id },
      signNode,
      h(RenameField, { className: 'pu-sidenav__field', name: label, label: words.rename, empty: 'cancel', onEnd: renamed }),
    );

  const own: Record<string, unknown> = {
    ...(has ? owned.handlers : {}),
    ...owned.attributes,
    ref: self,
    className: 'pu-sidenav__item',
    ...(href === undefined ? { type: 'button', disabled: item.disabled === true || undefined } : off ? { role: 'link' } : { href }),
    'aria-label': said === label ? undefined : said,
    'aria-current': current ? 'page' : undefined,
    'aria-disabled': (off && (href !== undefined || reason !== undefined)) || undefined,
    // Why it is off, heard with its name: its tooltip is for the eye.
    'aria-description': reason,
    'data-place': id,
    'data-own': has || undefined,
    'data-new': news ? '' : undefined,
    tabIndex: props.stop ? 0 : reached(item) ? -1 : undefined,
    onPointerEnter: look,
    onFocus: look,
    onClick: (event: ReactMouseEvent<HTMLElement>) => {
      if (off) event.preventDefault();
      else if (href === undefined || goesHere(event)) kit.go(id, event);
    },
    onKeyDown: (event: ReactKeyboardEvent<HTMLElement>) => {
      if (has) owned.handlers.onKeyDown(event);
      if (event.key === 'F2' && names && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
        event.preventDefault();
        setRenaming(true);
      }
      keepPressKeys(event);
    },
    onKeyUp: keepPressKeys,
    children: h(
      Fragment,
      null,
      signNode,
      h('span', { className: 'pu-sidenav__word', dir: 'auto' }, label),
      typeof badge === 'number' && badge > 0 ? h('span', { className: 'pu-sidenav__badge', 'aria-hidden': true }, h(Badge, { count: badge })) : null,
      news ? h('span', { className: 'pu-sidenav__dot', 'data-pu-round': '', 'aria-hidden': true }) : null,
      count === undefined ? null : h('span', { className: 'pu-sidenav__count', 'aria-hidden': true }, writeCount(count, props.language)),
    ),
  };
  // Its tooltip: in a rail, all that it says; else words that are cut, or why it is off. Whole words need none.
  return h(
    Fragment,
    null,
    h(Tooltip, {
      label: folded ? said : label,
      ...(reason ? { more: reason } : {}),
      side: 'end',
      kind: 'label',
      ...((folded || cut || reason !== undefined) && !owned.open ? {} : { open: false }),
      children: href !== undefined && !off ? renderPart(props.render, 'a', own, { id, href, current }) : h(href === undefined ? 'button' : 'a', own),
    }),
    owned.menu,
  );
});

function SideNavPart(props: SideNavProps): JSX.Element {
  const { label, head, find, groups, current, foot, foldKeys } = props;
  const words = usePlacesMessages();
  const platform = useKeyPlatform();
  const language = useLanguage();
  const made = useId();
  const nav = useRef<HTMLElement | null>(null);
  const inner = useRef<HTMLDivElement | null>(null);
  const latest = useRef(props);
  latest.current = props;

  // ------------------------------------------------------------------------------------------ whole or a rail
  // Forced by the consumer, folded by a person (the shell keeps that, or the side itself where it has none), or neither:
  // the shell's width then says, and the stylesheet knows it before this does.
  const fit = useContext(SideNavFitContext);
  const [ownFold, setOwnFold] = useState(false);
  const held = props.folded ?? (fit ? fit.held : ownFold);
  const folded = held ?? (fit !== null && fit.range !== null && fit.range !== 'whole');
  const asked = useRef<boolean | null>(null);
  const fold = (event: ReactMouseEvent<HTMLElement>): void => {
    // The second press of a double press would land on what has come there: the find, a place, or something of the page.
    guardSecondPress(event.nativeEvent);
    asked.current = !folded;
    if (props.folded === undefined) (fit ? fit.fold : setOwnFold)(!folded);
    props.onFold?.(!folded);
  };
  useEffect(() => {
    if (asked.current !== folded) return;
    asked.current = null;
    announce(folded ? words.sideFolded : words.sideOpened, nav.current?.ownerDocument);
  }, [folded]);

  // ------------------------------------------------------------------------------------------ what scrolls
  const marks = useRef(new WeakMap<Element, Mark>()).current;
  /** When a hand last moved a list, and whether a finger is on the side. */
  const hand = useRef({ at: Number.NEGATIVE_INFINITY, down: false }).current;
  const scrollers = (): HTMLElement[] => Array.from(nav.current!.querySelectorAll<HTMLElement>(SCROLLS));
  const note = (box: HTMLElement): void => {
    const seen = rowsSeen(box);
    if (seen) marks.set(box, { ...seen, wrote: Number.NaN });
  };
  /** Scrolls what holds a place, and never the page, by the least that shows it whole; `room` rows of air beyond it. */
  const show = (place: HTMLElement, room = 0): void => {
    // The one that grows first, then all the groups round it.
    for (const box of scrollers().reverse()) {
      if (!box.contains(place)) continue;
      const before = box.scrollTop;
      revealIn(box, place);
      if (room && box.scrollTop !== before) box.scrollTop += Math.sign(box.scrollTop - before) * room * place.offsetHeight;
      if (box.scrollTop === before) continue;
      note(box);
      const mark = marks.get(box);
      if (mark) mark.wrote = box.scrollTop;
    }
  };

  // The place one has come to is brought into view once: as the side is first drawn, and when it is another by anything
  // but a press here (which was on it). A side that is hidden, or a place not drawn yet, waits; a hand on the list has
  // already chosen what to look at.
  const arriving = useRef(current);
  const known = useRef(current);
  const pressed = useRef<string | null>(null);
  const bringIn = (): void => {
    const place = arriving.current === null ? null : placeIn(nav.current, arriving.current);
    if (!place || inner.current!.offsetWidth < 2) return;
    arriving.current = null;
    if (!hand.down && clock() - hand.at > STILL_AFTER) show(place, 1);
  };
  useBrowserLayoutEffect(() => {
    if (known.current !== current) {
      known.current = current;
      arriving.current = pressed.current === current ? null : current;
      pressed.current = null;
    }
    bringIn();
  });

  // Folding changes every row's height: a list goes on from the row it stood at, and what was in sight with the keyboard
  // on it (else where one is) stays so. Heard from the box whose width says the form, before the frame is painted.
  const drawn = useRef<'none' | 'rail' | 'whole' | null>(null);
  const formNow = (): 'none' | 'rail' | 'whole' => {
    const width = inner.current!.offsetWidth;
    return width < 2 ? 'none' : width > RAIL_MOST ? 'whole' : 'rail';
  };
  // Its places are others, or stand in another order, and nothing was scrolled: what a list shows is what it shows now, or a
  // fold would go on from a row that has gone elsewhere. (Where the form changes with them, from what it showed before.)
  useBrowserLayoutEffect(() => {
    if (drawn.current === null || drawn.current === 'none') return;
    for (const box of scrollers()) {
      const was = marks.get(box);
      const rows = rowsOf(box);
      if (was && rows.length === was.rows.length && Array.from(rows).every((row, i) => row === was.rows[i])) continue;
      if (formNow() !== drawn.current) return;
      note(box);
      if (was) marks.get(box)!.wrote = was.wrote;
    }
  }, [groups]);
  const settle = useRef(() => {});
  settle.current = () => {
    const was = drawn.current;
    drawn.current = formNow();
    if (drawn.current === 'none') return;
    if (was === null || was === drawn.current) scrollers().forEach(note);
    else {
      const doc = nav.current!.ownerDocument;
      const place = placesOf(nav.current!).find((one) => one === doc.activeElement) ?? (current === null ? null : placeIn(nav.current, current));
      const its = place?.closest('.pu-sidenav__row');
      /** `b` stands after row `a`, and not in it (the group that grows is a row round its places). */
      const after = (a: Element, b: Element): boolean => !a.contains(b) && (a.compareDocumentPosition(b) & 4) !== 0;
      let seen = true;
      for (const box of scrollers()) {
        const mark = marks.get(box);
        if (!mark?.first.isConnected) continue;
        const row = mark.first.getBoundingClientRect();
        box.scrollTop += row.top - box.getBoundingClientRect().top + mark.part * row.height;
        mark.wrote = box.scrollTop;
        // In sight is what every list round it showed.
        if (its && box.contains(its) && (after(its, mark.first) || after(mark.last, its))) seen = false;
        // Where it stood is kept as it was, for the way back; what it shows is another number of rows.
        mark.last = rowsSeen(box)?.last ?? mark.last;
      }
      if (place && seen) show(place);
    }
    bringIn();
  };
  useBrowserLayoutEffect(() => {
    const el = nav.current!;
    const scrolled = (event: Event): void => {
      const box = event.target as HTMLElement;
      const mark = marks.get(box);
      if (mark && Math.abs(mark.wrote - box.scrollTop) < 1) return;
      hand.at = clock();
      arriving.current = null;
      note(box);
    };
    // From here on the lists are this script's to scroll, and no longer the stylesheet's.
    el.setAttribute('data-live', '');
    // A scroll is heard only on its way in; no list of the side hears it by itself.
    el.addEventListener('scroll', scrolled, { capture: true, passive: true });
    const stop = watchSize([inner.current], () => settle.current());
    return () => {
      el.removeEventListener('scroll', scrolled, { capture: true });
      stop();
    };
  }, []);

  // ------------------------------------------------------------------------------------------ the keyboard
  /** The place ⇥ stops at in its group while the keyboard is in the side: the one it was last on. */
  const [inHand, setInHand] = useState<{ group: string | null; id: string } | null>(null);
  /** The place that has the keyboard (`on`), or had it as something was opened over it, and where it stood. */
  const last = useRef<{ id: string; group: string | null; index: number; rank: number; on: boolean } | null>(null);
  const noted = (id: string, on: boolean): void => {
    const all = placesOf(nav.current!);
    const rank = all.findIndex((place) => place.getAttribute('data-place') === id);
    if (rank < 0) return;
    const group = groupOf(all[rank]!);
    last.current = { id, group, index: rank - all.findIndex((place) => groupOf(place) === group), rank, on };
  };
  /** The place it was on, or, taken away, the one that stands where it stood: in its group, else in the side. */
  const inStead = (): HTMLElement | null => {
    const was = last.current;
    const el = nav.current;
    if (!was || !el) return null;
    const same = placeIn(el, was.id);
    if (same?.matches('.pu-sidenav__renaming') || isFocusable(same)) return same;
    const all = placesOf(el);
    const its = all.filter((place) => groupOf(place) === was.group);
    const list = its.length ? its : all;
    const from = Math.min(its.length ? was.index : was.rank, list.length - 1);
    return [...list.slice(Math.max(0, from)), ...list.slice(0, Math.max(0, from)).reverse()].find(isFocusable) ?? focusables(el)[0] ?? null;
  };
  const give = (): void => inStead()?.focus({ preventScroll: true });
  useBrowserLayoutEffect(() => {
    const was = last.current;
    if (!was) return;
    const { activeElement: at } = nav.current!.ownerDocument;
    const place = placeIn(nav.current, was.id);
    // Taken away with the keyboard on it, drawn anew in another group, or turned off: whoever did it.
    if (was.on && (focusIsIn(nav.current!.ownerDocument, null) || (at === place && !isFocusable(place)))) give();
    // Still here, perhaps elsewhere: where it stands now.
    else if (place) noted(was.id, was.on);
  }, [groups]);
  useBrowserLayoutEffect(() => {
    // Asked by a menu or a dialog opened from a place, as it closes and finds the place gone (or its name's field there).
    // It gives the keyboard in the middle of a drawing, when the side hears nothing: given here, and noted. A side that is
    // hidden takes none, and does not have it.
    inItsPlace.set(nav.current!, () => {
      const place = nav.current?.querySelector<HTMLElement>('.pu-sidenav__field') ?? inStead();
      place?.focus({ preventScroll: true });
      if (!place || place.ownerDocument.activeElement !== place) return null;
      const id = placeIdAt(place);
      if (id !== null) noted(id, true);
      return place;
    });
  }, []);

  const [kit] = useState<Kit>(() => ({
    now: (id) => {
      for (const group of latest.current.groups) for (const item of group.items) if (item.id === id) return item;
      return undefined;
    },
    go: (id, event) => {
      pressed.current = id;
      latest.current.onNavigate?.(id, event);
    },
    leave: (id) => noted(id, false),
  }));

  const onFocus = (event: ReactFocusEvent<HTMLElement>): void => {
    const id = placeIdAt(event.target);
    last.current = null;
    if (id === null) return;
    noted(id, true);
    // Reached by a key, or given it by the shell or by what has closed over it, it is brought into sight. (A press was on
    // it already, and what moved under a press would lose it.)
    if (byKeys(event.target)) show(event.target);
    const group = groupOf(event.target);
    setInHand((was) => (was?.id === id && was.group === group ? was : { group, id }));
  };
  /** The browser's own dialog has closed, and the place it was opened from has left meanwhile: nobody was given the
   *  keyboard back. (One function for good: an element is given it once, however often the keyboard goes there.) */
  const closed = useRef((event: Event): void => {
    const over = event.currentTarget as Element;
    if (last.current && focusIsIn(over.ownerDocument, over)) give();
  }).current;
  const onBlur = (event: ReactFocusEvent<HTMLElement>): void => {
    const to = event.relatedTarget as Element | null;
    if (to && event.currentTarget.contains(to)) return;
    setInHand(null);
    // What was opened over it gives the keyboard back; a window left for another comes back to it.
    const over = to?.closest(OVER);
    if (over) {
      if (last.current) last.current.on = false;
      over.addEventListener('close', closed, { once: true });
    } else if (to || event.target.ownerDocument.activeElement !== event.target) last.current = null;
  };
  const onKeyDown = (event: ReactKeyboardEvent<HTMLElement>): void => {
    const on = event.target as HTMLElement;
    // The side's own menu by a key, wherever a right click opens it: on whatever has none, but a link and a field.
    if (isMenuKey(event) && linksKeep(event)) return;
    if (props.menu?.length && isMenuKey(event) && !event.defaultPrevented && !on.closest('a[href]') && !typedFieldAt(on)) {
      event.preventDefault();
      ground.show(placeAt(on), on);
      return;
    }
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || !/^(Arrow(Up|Down)|Home|End)$/.test(event.key)) return;
    const all = placesOf(event.currentTarget);
    const at = all.indexOf(on);
    if (at < 0) return;
    event.preventDefault();
    const step = event.key === 'ArrowDown' || event.key === 'Home' ? 1 : -1;
    let to = event.key === 'Home' ? 0 : event.key === 'End' ? all.length - 1 : at + step;
    while (all[to] && !isFocusable(all[to])) to += step;
    all[to]?.focus({ preventScroll: true });
  };

  // ------------------------------------------------------------------------------------- the side's own menu
  const linksKeep = useLinksKeepMenu();
  const ground = useOwnMenu(nav, props.menu?.length ? props.menu : false, 'side', { name: label, accepts: (target, how) => how !== 'touch' || !controlAt(target) });
  const onContextMenu = (event: ReactMouseEvent<HTMLElement>): void => {
    if (!linksKeep(event) && !typedFieldAt(event.target as Element)) ground.handlers.onContextMenu(event);
  };
  const { onPointerDown, onPointerMove, onPointerUp, onPointerCancel, onPointerLeave } = ground.handlers;
  const touched = (event: ReactTouchEvent): void => {
    hand.down = event.touches.length > 0;
  };

  // --------------------------------------------------------------------------------------------- the drawing
  // One place is where one is, even where a side lists it twice.
  const home = groups.find((group) => group.items.some((item) => item.id === current));
  const toggle =
    props.folded === undefined || props.onFold
      ? h(IconButton, { icon: PanelLeftIcon, label: folded ? words.openSide : words.foldSide, ...(foldKeys ? { keys: foldKeys } : {}), side: folded ? 'right' : 'bottom', className: 'pu-sidenav__fold', onClick: fold })
      : null;
  const hasHead = head !== undefined && head !== null;
  return h(
    'div',
    {
      ref: props.ref,
      className: cx('pu-sidenav', props.className),
      'data-fit': fit ? '' : undefined,
      'data-held': held === null ? undefined : held ? 'rail' : 'whole',
      'data-folded': folded || undefined,
    },
    h(
      'div',
      { ref: inner, className: 'pu-sidenav__box' },
      h(
        'nav',
        {
          ref: nav,
          className: 'pu-sidenav__nav',
          'aria-label': label,
          ...ground.attributes,
          ...ownEvents({ onFocus, onBlur, onKeyDown, onContextMenu, onPointerDown, onPointerMove, onPointerUp, onPointerCancel, onPointerLeave, onTouchStart: touched, onTouchEnd: touched, onTouchCancel: touched }),
        },
        hasHead || toggle ? h('div', { className: 'pu-sidenav__head' }, hasHead ? h('div', { className: 'pu-sidenav__who' }, head) : null, toggle) : null,
        find
          ? h(Tooltip, {
              label: find.label,
              ...(find.keys ? { keys: find.keys } : {}),
              side: 'end',
              kind: 'label',
              ...(folded ? {} : { open: false }),
              children: h(
                'button',
                { type: 'button', className: 'pu-sidenav__find', ...pressKeys, 'aria-keyshortcuts': find.keys ? ariaKeys(find.keys, platform) : undefined, onClick: () => find.onFind() },
                h('span', { className: 'pu-sidenav__sign', 'aria-hidden': true }, h(SearchIcon, {})),
                h('span', { className: 'pu-sidenav__word' }, find.label),
                find.keys ? h('span', { className: 'pu-sidenav__keys', 'aria-hidden': true }, h(KeyHint, { keys: find.keys, look: 'text' })) : null,
              ),
            })
          : null,
        h(
          'div',
          { className: 'pu-sidenav__groups' },
          groups.map((group, index) => {
            const { items, add, loading = 0 } = group;
            const here = group === home ? current : null;
            const stop = [inHand?.group === group.id ? inHand.id : null, here].map((id) => items.find((item) => item.id === id)).find(reached) ?? items.find(reached);
            const room = items.some((item) => item.icon !== undefined || Boolean(item.picture));
            const heading = `${made}-${index}`;
            return h(
              'div',
              { key: group.id, className: 'pu-sidenav__group', 'data-group': group.id, 'data-grow': group.grow || undefined },
              group.label || add
                ? h(
                    'div',
                    { className: 'pu-sidenav__heading' },
                    group.label ? h('span', { id: heading, className: 'pu-sidenav__label' }, group.label) : null,
                    add ? h(IconButton, { icon: PlusIcon, label: add.label, ...(add.keys ? { keys: add.keys } : {}), side: folded ? 'right' : 'top', className: 'pu-sidenav__add', onClick: () => add.onAdd() }) : null,
                  )
                : null,
              h(
                'ul',
                { role: 'list', className: 'pu-sidenav__list', 'aria-labelledby': group.label ? heading : undefined, 'aria-busy': loading > 0 || undefined },
                items.map((item) =>
                  h('li', { key: item.id, className: 'pu-sidenav__row' }, h(Place, { item, current: item.id === here, stop: item === stop, folded, room, language, render: props.render, kit })),
                ),
                Array.from({ length: loading }, (_, i) =>
                  h(
                    'li',
                    { key: i, className: 'pu-sidenav__row pu-sidenav__coming', 'aria-hidden': true },
                    room ? h('span', { className: 'pu-sidenav__sign' }, h(Skeleton, { shape: 'block', width: '100%', height: '100%' })) : null,
                    h('span', { className: 'pu-sidenav__word' }, h(Skeleton, { width: COMING[i % COMING.length]! })),
                  ),
                ),
              ),
            );
          }),
        ),
        foot === undefined || foot === null ? null : h('div', { className: 'pu-sidenav__foot' }, foot),
      ),
    ),
    ground.menu,
  );
}

/** The side, and SideNav.Shell (also the named export SideNavShell: a server component reaches a client component's parts
 *  only by their own names). */
export const SideNav = Object.assign(SideNavPart, { Shell: SideNavShell });
