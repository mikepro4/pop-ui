'use client';
// The editor's one bar. At its start the main menu's button (the consumer's mark and a chevron), where the piece
// lives and its title with its state; in its middle the adding (one filled Add… and the kinds added all day beside
// it); at its end the zoom, the consumer's mode and its actions. No tools, no Play.
//
// As the bar narrows its parts leave in a fixed order (the place, the kinds, the zoom, the actions not kept, Add…'s
// word), measured on the bar's own width, each becoming a line at the top of the main menu. Nothing that stays moves:
// the start is anchored at the start; Add… stands in the middle of the bar and the kinds hang off its end, so it stays
// where it was when they leave; at the end, what can leave stands furthest from the end, the mode and the kept
// actions at it. Its form comes from the room, never the pointer (an EditorShell's form, or its own box): in the phone's
// form it is the phone's bar: back, the title with its state, More, the first kept
// action.
import {
  createElement as h,
  Fragment,
  useContext,
  useId,
  useRef,
  useState,
  type FocusEvent as ReactFocusEvent,
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
  type Ref,
} from 'react';
import { flushSync } from 'react-dom';
import { isComposed } from './composed.ts';
import { useMenuProvider } from './context-menu.ts';
import { densityAt } from './density.ts';
import { PHONE_UNDER } from './dock-room.ts';
import { ShellFormContext } from './dock-slot.ts';
import { isRtl } from './float.ts';
import { focusables } from './focus.ts';
import { useFrameMessages } from './frame-messages.ts';
import { nextGesture } from './gesture.ts';
import { IconButton } from './icon-button.ts';
import { Menu, type MenuEntry } from './menu.ts';
import { neverTheBrowsers } from './menu-host.ts';
import { useMessages } from './messages-provider.ts';
import { overIt, useUnderMenu } from './over-menu.ts';
import { cx, drawIcon, joinProps, useBrowserLayoutEffect, warnOnce, type IconLike } from './parts.ts';
import { isMenuKey, menuNamed, partMenu, placeAt, type MenuPlace } from './part-menu.ts';
import { Tooltip } from './tooltip.ts';
import type { Commit } from './types.ts';
import { useTyping } from './typing.ts';
import { ArrowLeftIcon, ChevronDownIcon, MoreIcon, PlusIcon } from '../icons/icons.ts';
import { Button, describe, pressKeys } from './button.ts';

/** A kind added all day, beside Add…: one press adds it. */
export type TopBarAdd = {
  id: string;
  label: string;
  icon: IconLike;
  /** As the key table writes it: "T". */
  keys?: string;
  more?: string;
  onAdd(): void;
  /** true, or the reason (a frame that takes nothing). */
  disabled?: boolean | string;
  /** Its own button and flyout instead: drawn in its place. */
  render?: ReactNode;
};

/** A button at the end (Share, Export). keep: it never leaves the bar. */
export type TopBarAction = {
  id: string;
  node: ReactNode;
  keep?: boolean;
  /** Its line in the main menu once it has left the bar. */
  menuLine?: MenuEntry;
};

/** Which parts leave, under which bar widths. */
export type TopBarShed = Partial<Record<'place' | 'adds' | 'zoom' | 'actions' | 'addWord', number>>;

export type TopBarProps = {
  /** The consumer's mark, in the main menu's button. */
  logo?: ReactNode;
  /** The main menu's lines; what the bar sheds is added at their top. */
  menu: readonly MenuEntry[];
  /** Where the piece lives, before the title: a project's name. */
  place?: string;
  /** A press on the place (its projects, its folder): the place is then a real button, named by its own words. It is
   *  given the button, to open a menu or a list at it. Once the place has left the bar, and in the phone's form, it is
   *  the first line of the main menu, and what is given is that menu's button. */
  onPlace?(button: HTMLElement): void;
  /** What that press opens, for a reader to say of the button (its aria-haspopup). Left out, nothing is said of it. */
  placeOpens?: 'menu' | 'listbox' | 'dialog';
  title: string;
  /** Renamed in place (a press on the title): one commit. */
  onRename?(commit: Commit<string>): void;
  /** In the saved dot's place: the saved dot, a readiness badge. */
  status?: ReactNode;
  /** Opened from somebody's link: Not saved instead of status, and Save to my project at the end. */
  visiting?: { from?: string; onSave(): void };
  /** Add…, the middle's one filled button. Left out: no middle. `onAdd` is given the button itself, to open a library
   *  or a menu at it. `disabled`: true, or the reason (a frame that takes nothing), said in its tooltip. `more`: what it
   *  adds, said in the tooltip in the place of its label while the word itself is in the button; once the word has left
   *  the bar, the tooltip is the label again. */
  add?: { onAdd(button: HTMLElement): void; open?: boolean; keys?: string; label?: string; more?: string; disabled?: boolean | string };
  adds?: readonly TopBarAdd[];
  /** The consumer's choice of mode (a Segmented): it stands at the end and never moves. */
  mode?: ReactNode;
  /** The zoom read-out. */
  zoom?: ReactNode;
  /** The zoom's line in the main menu once it has left the bar. */
  zoomLine?: MenuEntry;
  actions?: readonly TopBarAction[];
  /** The bar's widths under which each part leaves. Default 1100, 980, 880, 800, 700. Where parts would still run into
   *  one another (longer words, a finger's targets), more leave, in the same order. */
  shed?: TopBarShed;
  /** In the phone's form: its back button. */
  onBack?(): void;
  /**
   * Its form: the desk's bar or the phone's. Left out, the room decides, never the pointer: inside an EditorShell the
   * shell's form; alone, its own box (the phone's form under 640 px, as the shell measures). The density sets the sizes
   * either way (a desk's bar under a finger: 56 px with 44 px targets and every part still there).
   */
  form?: 'desk' | 'phone';
  /** Default: the frame's word for a bar. */
  label?: string;
  className?: string;
};

/** The parts that leave, in the order they leave, with the widths they leave under. */
export const SHED_ORDER = ['place', 'adds', 'zoom', 'actions', 'addWord'] as const;
export const SHED_AT: Readonly<Record<(typeof SHED_ORDER)[number], number>> = { place: 1100, adds: 980, zoom: 880, actions: 800, addWord: 700 };

/** How many of the parts have left at a bar width (each part leaves under its own width, in the fixed order). */
export function shedAt(width: number, shed: TopBarShed = {}): number {
  let count = 0;
  for (const part of SHED_ORDER) {
    if (width < (shed[part] ?? SHED_AT[part])) count += 1;
    else break;
  }
  return count;
}

/** How much wider than the width it was seen to need a step must the bar be before it takes back a step it shed for
 *  want of room: 16 px of the bar, 8 px more room on each side of its middle. A step taken back stands only with that
 *  room between its parts; held at one width, the bar never flips. */
export const STEP_BACK = 16;

/** The desk's bar's parts as drawn, by cluster: the start, the middle (Add… and the kinds hung off it), the end. */
function clustersOf(bar: HTMLElement): HTMLElement[][] {
  const all = (selector: string) => Array.from(bar.querySelectorAll<HTMLElement>(selector));
  return [all(':scope > .pu-topbar__start > *'), [...all(':scope > .pu-topbar__adding > *:not(.pu-topbar__kinds)'), ...all('.pu-topbar__kinds > *')], all(':scope > .pu-topbar__end > *')];
}

/** The room the bar's clusters leave each other, in pixels: the least gap between parts of two clusters, below 0 as
 *  they run into one another or as a part stands past an end of the bar; Infinity when nothing can meet. */
function roomOf(bar: HTMLElement, clusters: HTMLElement[][]): number {
  const box = bar.getBoundingClientRect();
  const spans = clusters.map((c) => c.map((p) => p.getBoundingClientRect()).filter((r) => r.width > 0));
  let least = Number.POSITIVE_INFINITY;
  spans.forEach((cluster, i) => {
    for (const a of cluster) {
      const past = Math.max(box.left - a.left, a.right - box.right);
      if (past > 0.5) least = Math.min(least, -past);
      for (const other of spans.slice(i + 1)) for (const b of other) least = Math.min(least, Math.max(a.left, b.left) - Math.min(a.right, b.right));
    }
  });
  return least;
}

/** ← → inside a cluster move focus to the part before or after. */
function onClusterKeys(event: ReactKeyboardEvent<HTMLElement>): void {
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
  const target = event.target as HTMLElement;
  if (target.closest('input, [role="menu"]')) return;
  const all = focusables(event.currentTarget);
  const at = all.indexOf(target);
  if (at < 0) return;
  const forward = (event.key === 'ArrowRight') !== isRtl(event.currentTarget);
  const next = all[at + (forward ? 1 : -1)];
  if (!next) return;
  event.preventDefault();
  next.focus({ preventScroll: true });
}

/** The main menu's button: the consumer's mark and a chevron, with its tooltip. It passes on what Menu gives a trigger
 *  (its handlers, its aria and its ref) to the button itself. */
function MainMenuButton(props: { logo: ReactNode; label: string; more: string | undefined; ref?: Ref<HTMLButtonElement> } & Record<string, unknown>): JSX.Element {
  const { logo, label, more, ref, ...given } = props;
  return h(Tooltip, {
    label,
    ...(more ? { more } : {}),
    side: 'bottom',
    kind: 'label',
    children: h(
      'button',
      { ...joinProps(pressKeys, given), ref, type: 'button', className: 'pu-topbar__menu', 'aria-label': label },
      logo !== undefined ? h('span', { className: 'pu-topbar__logo' }, logo) : null,
      h('span', { className: 'pu-topbar__chevron', 'aria-hidden': true }, h(ChevronDownIcon, {})),
    ),
  });
}

export function TopBar(props: TopBarProps): JSX.Element {
  const { logo, menu, place, onPlace, placeOpens, title, onRename, status, visiting, add, adds = [], mode, zoom, zoomLine, actions = [], shed, onBack, label, className, form } = props;
  const words = useFrameMessages();
  const messages = useMessages();
  const provider = useMenuProvider();
  const id = useId();
  const root = useRef<HTMLDivElement | null>(null);
  const titleButton = useRef<HTMLButtonElement | null>(null);
  const shellForm = useContext(ShellFormContext);
  // What its own box says: how many steps are shed (past the last, the phone's form begins there because even every
  // step shed cannot stand), and whether it is under the phone's bound.
  const [room, setRoom] = useState<{ level: number; small: boolean }>({ level: 0, small: false });
  const roomRef = useRef(room);
  roomRef.current = room;
  const [renaming, setRenaming] = useState(false);
  const [surface, setSurface] = useState<MenuPlace | null>(null);
  const cramped = form !== 'desk' && room.level > SHED_ORDER.length;
  const phone = form ? form === 'phone' : (shellForm ? shellForm === 'phone' : room.small) || cramped;
  const gone = Math.min(SHED_ORDER.length, room.level);

  // The step the bar stands on, worked out whenever its box or any of its parts changes size (each report of its
  // observer, either way: a resize, a font swapped in, a word translated, a count grown) and after a render that draws
  // other parts, other words or another step, never after one that draws the same (a letter typed in the page): the
  // step its width sheds by `shed`, then as many more as its parts need so that none runs into another or past an end.
  // Each step drawn tells the width it needs (the width now, less twice the room its clusters leave, since the middle
  // stands in the middle); a step is taken back only once the bar is STEP_BACK wider than that, and stands only with
  // STEP_BACK / 2 of room, else the bar goes back to where it was. What was learnt is forgotten when the parts, their
  // own widths or the density change. State only when the step or the bound changes.
  const needs = useRef<number[]>([]);
  const needsFor = useRef('');
  const widths = useRef<{ level: number; of: Map<Element, number> }>({ level: -1, of: new Map() });
  const back = useRef<{ from: number; to: number } | null>(null);
  const drawnFrom = [
    title,
    place ?? '',
    Boolean(onPlace),
    renaming,
    Boolean(visiting),
    status !== undefined,
    zoom !== undefined,
    mode !== undefined,
    add ? (add.label ?? '+') : '',
    adds.map((a) => a.id).join(' '),
    actions.map((a) => `${a.id}${a.keep ? '*' : ''}`).join(' '),
    SHED_ORDER.map((p) => shed?.[p] ?? SHED_AT[p]).join(' '),
  ].join('|');
  // Whether the bar decides its form by its own box (alone, with no form given): its bound may be crossed.
  const ownBound = useRef(false);
  ownBound.current = !form && !shellForm;
  const settle = useRef(() => {});
  settle.current = () => {
    const el = root.current;
    if (!el || form === 'phone' || shellForm === 'phone') return;
    const w = el.offsetWidth;
    if (!w) return;
    const now = roomRef.current;
    const small = !form && !shellForm && w < PHONE_UNDER;
    if (small) {
      if (!now.small) setRoom({ ...now, small });
      return;
    }
    const desk = !el.hasAttribute('data-phone');
    const clusters = desk ? clustersOf(el) : [];
    // The parts' own widths, cut or not (a field's is the room it is given): one that changed on the same step (a step
    // changes some itself: Add… without its word) makes what was learnt of the steps wrong.
    const own = new Map<Element, number>();
    let changed = false;
    for (const part of clusters.flat()) {
      if (part.matches('.pu-topbar__field')) continue;
      const width = part.scrollWidth;
      const was = widths.current.level === now.level ? widths.current.of.get(part) : undefined;
      if (was !== undefined && Math.abs(was - width) > 0.5) changed = true;
      own.set(part, width);
    }
    if (desk) widths.current = { level: now.level, of: own };
    const sizes = `${densityAt(el)}|${drawnFrom}`;
    if (changed || sizes !== needsFor.current) {
      needsFor.current = sizes;
      needs.current = [];
    }
    // A step back is judged once it is drawn (a measure before its render leaves it waiting).
    const came = back.current;
    if (came && came.from !== now.level) back.current = null;
    if (desk) {
      const free = roomOf(el, clusters);
      needs.current[now.level] = Number.isFinite(free) ? Math.ceil(w - 2 * free) : 0;
      // A step just taken back without the room it needs to stand: back to where it was.
      if (came && came.to === now.level && free < STEP_BACK / 2) {
        setRoom({ level: came.from, small });
        return;
      }
    }
    const top = form === 'desk' ? SHED_ORDER.length : SHED_ORDER.length + 1;
    let level = shedAt(w, shed);
    while (level < top && w < (needs.current[level] ?? 0) + (level < now.level ? STEP_BACK : 0)) level += 1;
    if (level === now.level && small === now.small) return;
    if (level < now.level) back.current = { from: now.level, to: level };
    setRoom({ level, small });
  };
  // One observer for the box and every part drawn (the parts change with the step: each is watched while it is there).
  // While `paused`, nothing is watched (see the crossing of the bound below); the frame after, all is watched again.
  const watching = useRef<{ observer: ResizeObserver | null; watched: Set<Element>; paused: boolean }>({ observer: null, watched: new Set(), paused: false });
  /** Watches the parts drawn now; whether they are others than it watched. */
  const watchParts = (): boolean => {
    const el = root.current;
    const w = watching.current;
    if (!el || !w.observer || w.paused) return false;
    const parts = new Set<Element>([el, ...clustersOf(el).flat()]);
    for (const part of w.watched) if (!parts.has(part)) w.observer.unobserve(part);
    let others = parts.size !== w.watched.size;
    for (const part of parts) {
      if (w.watched.has(part)) continue;
      w.observer.observe(part);
      others = true;
    }
    w.watched = parts;
    return others;
  };
  useBrowserLayoutEffect(() => {
    const view = root.current?.ownerDocument.defaultView;
    const Observer = view?.ResizeObserver;
    if (!view || !Observer) return;
    let again = 0;
    // Settled before the frame is painted: a jump of the box (1440 to 700 in one step) never shows parts on parts.
    const observer = new Observer(() => {
      const el = root.current;
      // The box crossing its phone bound changes the bar's form, and with it the size of the box and of the parts the
      // observer watches, inside its own report: the browser would leave those reports undelivered and say so by an
      // error event on the window. So for that one change nothing is watched: the form is settled now, before the
      // frame is painted, and the box and its parts are watched again the frame after (their first reports settle
      // anything that moved in between).
      if (el && ownBound.current && el.offsetWidth < PHONE_UNDER !== roomRef.current.small) {
        for (const part of watching.current.watched) observer.unobserve(part);
        watching.current = { observer, watched: new Set(), paused: true };
        flushSync(() => settle.current());
        view.cancelAnimationFrame(again);
        again = view.requestAnimationFrame(() => {
          watching.current.paused = false;
          watchParts();
        });
        return;
      }
      flushSync(() => settle.current());
    });
    watching.current = { observer, watched: new Set(), paused: false };
    return () => {
      view.cancelAnimationFrame(again);
      observer.disconnect();
      watching.current = { observer: null, watched: new Set(), paused: false };
    };
  }, []);
  // Measuring reads the page's layout, so it is done only where the observer would not say it: another step or form,
  // other parts or words. With no observer it is done each time.
  const drawn = `${room.level} ${room.small} ${phone} ${drawnFrom}`;
  const settled = useRef<string | null>(null);
  useBrowserLayoutEffect(() => {
    const others = watchParts();
    if (!others && settled.current === drawn && watching.current.observer) return;
    settled.current = drawn;
    settle.current();
  });

  const left = (part: (typeof SHED_ORDER)[number]): boolean => !phone && gone > SHED_ORDER.indexOf(part);
  const touch = phone;
  const kept = actions.filter((a) => a.keep);
  const unkept = actions.filter((a) => !a.keep);

  // What has left the bar, at the main menu's top; then the consumer's lines.
  const shedLines: MenuEntry[] = [];
  const shedNames: string[] = [];
  if (place && (left('place') || (touch && onPlace))) {
    // The menu's own button is found at the press: the menu that held the line is gone by then.
    const button = (): HTMLElement | null | undefined => root.current?.querySelector<HTMLElement>('.pu-topbar__menu, :scope[data-phone] > [aria-haspopup]');
    shedLines.push(
      onPlace
        ? {
            id: 'pu-place',
            label: place,
            onSelect: () => {
              const at = button();
              if (at) onPlace(at);
            },
          }
        : { type: 'label', label: place },
    );
    if (!touch) shedNames.push(place);
  }
  if (left('adds') || touch) {
    for (const a of adds) {
      shedLines.push({
        id: `add-${a.id}`,
        label: a.label,
        icon: drawIcon(a.icon),
        ...(a.keys ? { keys: a.keys } : {}),
        ...(a.disabled !== undefined && a.disabled !== false ? { disabled: a.disabled } : {}),
        onSelect: a.onAdd,
      });
      if (!touch) shedNames.push(a.label);
    }
  }
  if (zoom !== undefined && left('zoom') && zoomLine) {
    shedLines.push(zoomLine);
    if ('label' in zoomLine) shedNames.push(zoomLine.label);
  }
  if (left('actions') || touch) {
    for (const a of touch ? actions.filter((x) => x !== kept[0]) : unkept) {
      if (a.menuLine) {
        shedLines.push(a.menuLine);
        if ('label' in a.menuLine && !touch) shedNames.push(a.menuLine.label);
      } else {
        // The mode read at the call (see developing()), so a production bundle leaves the sentence out.
        try {
          if (process.env.NODE_ENV !== 'production') warnOnce(`TopBar: the action "${a.id}" has no menuLine, so it cannot be reached once it leaves the bar.`);
        } catch {}
      }
    }
  }
  const mainLines: readonly MenuEntry[] = shedLines.length && menu.length ? [...shedLines, { type: 'separator' }, ...menu] : [...shedLines, ...menu];

  const barLabel = label ?? words.bar;
  // Which menu a provider opens here; without one nothing is named, for nothing would answer.
  const itsMenu = { 'data-menu': 'bar', 'data-menu-name': barLabel };
  // A right click on the bar's ground: its surface menu through the registry; without one, the main menu there.
  const onContextMenu = (event: ReactMouseEvent<HTMLElement>): void => {
    if (provider || event.defaultPrevented) return;
    if ((event.target as Element).closest('button, a[href], input, [role="menu"]')) return;
    // With no line in the main menu there is none here: what is round the bar answers.
    if (!mainLines.length) return neverTheBrowsers(event);
    event.preventDefault();
    setSurface({ x: event.clientX, y: event.clientY, how: 'pointer' });
  };
  const onKeyDown = (event: ReactKeyboardEvent<HTMLElement>): void => {
    if (provider || !mainLines.length || event.target !== event.currentTarget || !isMenuKey(event)) return;
    event.preventDefault();
    setSurface(placeAt(event.currentTarget));
  };
  const surfaceMenu = surface && mainLines.length ? partMenu(mainLines, surface, menuNamed(messages, barLabel), root.current, () => setSurface(null)) : null;

  // Renaming ends with one commit, or none: Esc, the same words, or no words at all (an empty title is not a title).
  // Ended by ↵ or Esc, the keyboard goes back to the title; ended by a press elsewhere, it stays where it went.
  const backToTitle = useRef(false);
  const rename = (commit: boolean, value: string, giveBack = false): void => {
    backToTitle.current = giveBack;
    setRenaming(false);
    listed.end();
    if (commit) tell(value);
    told.current = null;
  };
  const renameNow = useRef(rename);
  renameNow.current = rename;
  // A press elsewhere keeps the words as leaving the field does, and the field goes on with the keyboard: left with the
  // same ones, it tells nothing more.
  const told = useRef<string | null>(null);
  const tell = (value: string): void => {
    const next = value.trim();
    if (!onRename || !next || next === title || next === told.current) return;
    told.current = next;
    onRename({ value: next, from: title, gesture: nextGesture('type'), label: words.rename(title) });
  };
  const titleInput = useRef<HTMLInputElement | null>(null);
  const under = useUnderMenu();
  const listed = useTyping({
    keep: () => {
      listed.end();
      tell(titleInput.current!.value);
    },
    holds: (at) => at === titleInput.current || overIt(at, titleInput.current),
  });
  useBrowserLayoutEffect(() => {
    if (renaming || !backToTitle.current) return;
    backToTitle.current = false;
    titleButton.current?.focus({ preventScroll: true });
  }, [renaming]);
  const titleField = renaming
    ? h('input', {
        ref: titleInput,
        className: 'pu-topbar__field',
        defaultValue: title,
        'aria-label': words.rename(title),
        autoFocus: true,
        onFocus: (event: { currentTarget: HTMLInputElement }) => event.currentTarget.select(),
        onInput: (event: { currentTarget: HTMLInputElement; nativeEvent: Event }) => listed.begin(event.currentTarget, (event.nativeEvent as InputEvent).isComposing),
        onKeyDown: (event: ReactKeyboardEvent<HTMLInputElement>) => {
          if (isComposed(event.nativeEvent)) return;
          if (event.key === 'Enter') {
            event.preventDefault();
            rename(true, event.currentTarget.value, true);
          } else if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            rename(false, '', true);
          }
        },
        onBlur: (event: ReactFocusEvent<HTMLInputElement>) => {
          const el = event.currentTarget;
          under.leave(el, event.relatedTarget as Element | null, () => renameNow.current(true, el.value));
        },
      })
    : null;
  const state = visiting ? words.notSaved : '';
  const titleName = words.inPlace(title, place ?? '', state);
  const titleNode =
    titleField ??
    (onRename
      ? h(Tooltip, {
          label: title,
          more: words.rename(title),
          side: 'bottom',
          children: h('button', { type: 'button', className: 'pu-topbar__title', ...pressKeys, 'aria-label': titleName, ref: titleButton, onClick: () => setRenaming(true) }, title),
        })
      : h('span', { className: 'pu-topbar__title', 'aria-label': titleName, role: 'heading', 'aria-level': 1 }, title));
  const statusNode = visiting ? h('span', { className: 'pu-topbar__unsaved' }, words.notSaved) : status !== undefined ? h('span', { className: 'pu-topbar__status' }, status) : null;
  const saveNode = visiting ? h(Button, { key: 'save', tone: 'chosen', keys: '⌘ S', onClick: visiting.onSave, children: words.saveToProject }) : null;

  // With no line in it there is no main menu: the consumer's mark alone, and nothing to press.
  const mainMenu = mainLines.length
    ? h(Menu, {
        label: words.mainMenu,
        items: mainLines,
        trigger: h(MainMenuButton, { logo, label: words.mainMenu, more: shedNames.length ? words.holds(shedNames.join(', ')) : undefined }),
      })
    : logo !== undefined
      ? h('span', { className: 'pu-topbar__logo' }, logo)
      : null;

  if (touch) {
    // The phone's bar: back, the title with its state under it, More (the adds, what is not in the bar, the main
    // menu), the first kept action (or Save to my project when visiting). 44 px targets.
    const more = mainLines.length
      ? h(Menu, {
          label: words.more,
          items: mainLines,
          trigger: h(IconButton, { icon: MoreIcon, label: words.more, side: 'bottom' }),
        })
      : null;
    // The title and its state under it are one target (a press renames), 44 px tall. The state is drawn over that button
    // and not in it: a control of its own there (a badge that opens a list) takes its own presses.
    const under = visiting ? words.notSaved : status;
    const underNode = under !== undefined && under !== null ? h('span', { className: 'pu-topbar__under' }, under) : null;
    const line = h('span', { className: 'pu-topbar__line' }, title);
    const name =
      titleField ??
      h(
        'div',
        { className: 'pu-topbar__named', 'data-under': underNode ? '' : undefined },
        onRename
          ? h('button', { type: 'button', className: 'pu-topbar__title', ...pressKeys, 'aria-label': titleName, ref: titleButton, onClick: () => setRenaming(true) }, line)
          : h('div', { className: 'pu-topbar__title', role: 'heading', 'aria-level': 1, 'aria-label': titleName }, line),
        underNode,
      );
    return h(
      'div',
      { ref: root, className: cx('pu-topbar', className), role: 'region', 'aria-label': barLabel, 'data-phone': '', 'data-visiting': visiting ? '' : undefined, ...(provider ? itsMenu : {}) },
      onBack ? h(IconButton, { icon: ArrowLeftIcon, label: words.back, side: 'bottom', onClick: onBack }) : null,
      name,
      more,
      saveNode ?? (kept[0] ? h('div', { className: 'pu-topbar__kept' }, kept[0].node) : null),
    );
  }

  const addWord = !left('addWord');
  // Off with a reason, it keeps the keyboard and says why, as a Button does.
  const addOff = add?.disabled ?? false;
  const why = typeof addOff === 'string' ? addOff : undefined;
  const said = describe(`${id}-add`, undefined, why);
  const addButton = add
    ? h(Tooltip, {
        label: why ?? (addWord ? add.more : undefined) ?? add.label ?? words.add,
        ...(add.keys && !why ? { keys: add.keys } : {}),
        side: 'bottom',
        kind: addWord && !why ? 'description' : 'label',
        children: h(
          'button',
          {
            type: 'button',
            className: 'pu-topbar__add',
            ...pressKeys,
            'aria-haspopup': 'dialog',
            'aria-expanded': add.open ?? false,
            'aria-label': addWord ? undefined : (add.label ?? words.add),
            'aria-describedby': said.describedBy,
            'aria-disabled': why === undefined ? undefined : true,
            disabled: addOff === true,
            'data-disabled': addOff !== false || undefined,
            'data-word': addWord || undefined,
            'data-pu-focus': 'on-accent',
            onClick: (event: ReactMouseEvent<HTMLButtonElement>) => {
              if (addOff === false) add.onAdd(event.currentTarget);
            },
          },
          h('span', { className: 'pu-topbar__plus', 'aria-hidden': true }, h(PlusIcon, {})),
          addWord ? h('span', { className: 'pu-topbar__word' }, add.label ? `${add.label}…` : words.addMore) : null,
          said.node,
        ),
      })
    : null;
  const kinds = adds.length && !left('adds')
    ? h(
        'div',
        { className: 'pu-topbar__kinds' },
        adds.map((a) =>
          a.render !== undefined
            ? h(Fragment, { key: a.id }, a.render)
            : h(IconButton, {
                key: a.id,
                icon: a.icon,
                label: a.label,
                ...(a.keys ? { keys: a.keys } : {}),
                ...(a.more ? { more: a.more } : {}),
                ...(a.disabled !== undefined ? { disabled: a.disabled } : {}),
                side: 'bottom',
                onClick: a.onAdd,
              }),
        ),
      )
    : null;

  return h(
    Fragment,
    null,
    h(
      'div',
      {
        ref: root,
        className: cx('pu-topbar', className),
        role: 'region',
        'aria-label': barLabel,
        'data-shed': gone,
        'data-visiting': visiting ? '' : undefined,
        ...(provider ? itsMenu : { 'data-menu-own': mainLines.length ? '' : undefined }),
        tabIndex: -1,
        onContextMenu,
        onKeyDown,
      },
      h(
        'div',
        { className: 'pu-topbar__start', role: 'toolbar', 'aria-label': barLabel, onKeyDown: onClusterKeys },
        mainMenu,
        place && !left('place')
          ? h(
              Fragment,
              null,
              onPlace
                ? h('button', { type: 'button', className: 'pu-topbar__place', ...pressKeys, 'aria-haspopup': placeOpens, onClick: (event: ReactMouseEvent<HTMLButtonElement>) => onPlace(event.currentTarget) }, place)
                : h('span', { className: 'pu-topbar__place' }, place),
              h('span', { className: 'pu-topbar__slash', 'aria-hidden': true }, '/'),
            )
          : null,
        titleNode,
        statusNode,
      ),
      add || adds.length
        ? h('div', { className: 'pu-topbar__adding', role: 'toolbar', 'aria-label': words.add, onKeyDown: onClusterKeys }, addButton, kinds)
        : h('span', { className: 'pu-topbar__adding' }),
      h(
        'div',
        { className: 'pu-topbar__end', role: 'toolbar', 'aria-label': barLabel, onKeyDown: onClusterKeys },
        zoom !== undefined && !left('zoom') ? h('div', { className: 'pu-topbar__zoom' }, zoom) : null,
        !left('actions') ? unkept.map((a) => h(Fragment, { key: a.id }, a.node)) : null,
        mode !== undefined ? h('div', { className: 'pu-topbar__mode' }, mode) : null,
        saveNode ?? kept.map((a) => h(Fragment, { key: a.id }, a.node)),
      ),
    ),
    surfaceMenu,
  );
}
