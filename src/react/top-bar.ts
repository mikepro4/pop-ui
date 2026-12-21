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
  useRef,
  useState,
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
  type Ref,
} from 'react';
import { useMenuProvider } from './context-menu.ts';
import { PHONE_UNDER } from './dock-room.ts';
import { ShellFormContext } from './dock-slot.ts';
import { isRtl, watchSize } from './float.ts';
import { focusables } from './focus.ts';
import { useFrameMessages } from './frame-messages.ts';
import { nextGesture } from './gesture.ts';
import { IconButton } from './icon-button.ts';
import { Menu, type MenuEntry } from './menu.ts';
import { useMessages } from './messages-provider.ts';
import { cx, drawIcon, useBrowserLayoutEffect, warnOnce, type IconLike } from './parts.ts';
import { isMenuKey, partMenu, placeAt, type MenuPlace } from './part-menu.ts';
import { Tooltip } from './tooltip.ts';
import type { Commit } from './types.ts';
import { ArrowLeftIcon, ChevronDownIcon, MoreIcon, PlusIcon } from '../icons/icons.ts';
import { Button } from './button.ts';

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
  title: string;
  /** Renamed in place (a press on the title): one commit. */
  onRename?(commit: Commit<string>): void;
  /** In the saved dot's place: the saved dot, a readiness badge. */
  status?: ReactNode;
  /** Opened from somebody's link: Not saved instead of status, and Save to my project at the end. */
  visiting?: { from?: string; onSave(): void };
  /** Add…, the middle's one filled button. Left out: no middle. */
  add?: { onAdd(): void; open?: boolean; keys?: string; label?: string };
  adds?: readonly TopBarAdd[];
  /** The consumer's choice of mode (a Segmented): it stands at the end and never moves. */
  mode?: ReactNode;
  /** The zoom read-out. */
  zoom?: ReactNode;
  /** The zoom's line in the main menu once it has left the bar. */
  zoomLine?: MenuEntry;
  actions?: readonly TopBarAction[];
  /** The bar's widths under which each part leaves. Default 1100, 980, 880, 800, 700. */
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

/** Whether two parts of the desk's bar overlap, or one stands past the bar's ends: the parts of its three clusters
 *  and the kinds, as drawn. */
function overlaps(bar: HTMLElement): boolean {
  const parts = Array.from(bar.querySelectorAll<HTMLElement>(':scope > .pu-topbar__start > *, :scope > .pu-topbar__adding > *:not(.pu-topbar__kinds), .pu-topbar__kinds > *, :scope > .pu-topbar__end > *'));
  const box = bar.getBoundingClientRect();
  const spans = parts.map((p) => p.getBoundingClientRect()).filter((r) => r.width > 0);
  for (let i = 0; i < spans.length; i += 1) {
    const a = spans[i]!;
    if (a.left < box.left - 0.5 || a.right > box.right + 0.5) return true;
    for (let j = i + 1; j < spans.length; j += 1) {
      const b = spans[j]!;
      if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5) return true;
    }
  }
  return false;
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
      { ...given, ref, type: 'button', className: 'pu-topbar__menu', 'aria-label': label },
      logo !== undefined ? h('span', { className: 'pu-topbar__logo' }, logo) : null,
      h('span', { className: 'pu-topbar__chevron', 'aria-hidden': true }, h(ChevronDownIcon, {})),
    ),
  });
}

export function TopBar(props: TopBarProps): JSX.Element {
  const { logo, menu, place, title, onRename, status, visiting, add, adds = [], mode, zoom, zoomLine, actions = [], shed, onBack, label, className, form } = props;
  const words = useFrameMessages();
  const messages = useMessages();
  const provider = useMenuProvider();
  const root = useRef<HTMLDivElement | null>(null);
  const titleButton = useRef<HTMLButtonElement | null>(null);
  const shellForm = useContext(ShellFormContext);
  // What its own box says: the steps its width has shed, more steps shed because parts would overlap (bigger targets
  // under a finger, longer words), the phone's form under the shell's bound or where even all shed cannot stand.
  const [room, setRoom] = useState<{ base: number; extra: number; small: boolean; cramped: number }>({ base: 0, extra: 0, small: false, cramped: 0 });
  const roomRef = useRef(room);
  roomRef.current = room;
  const width = useRef(0);
  const extraAt = useRef(Number.POSITIVE_INFINITY);
  const [renaming, setRenaming] = useState(false);
  const [surface, setSurface] = useState<MenuPlace | null>(null);
  const phone = form ? form === 'phone' : (shellForm ? shellForm === 'phone' : room.small) || width.current < room.cramped;
  const gone = Math.min(SHED_ORDER.length, room.base + room.extra);

  // Its own width, measured; state only when a step is crossed.
  const shedKey = SHED_ORDER.map((p) => shed?.[p] ?? SHED_AT[p]).join(' ');
  useBrowserLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const measure = (): void => {
      const w = el.offsetWidth;
      if (!w) return;
      width.current = w;
      const base = shedAt(w, shed);
      const small = w < PHONE_UNDER;
      const now = roomRef.current;
      // Wider than where more had to be shed: try with fewer again.
      const extra = w > extraAt.current ? 0 : now.extra;
      if (extra !== now.extra) extraAt.current = Number.POSITIVE_INFINITY;
      // Wider than where the desk's bar could not stand: the desk's bar is tried again.
      const cramped = now.cramped && w >= now.cramped ? 0 : now.cramped;
      // State only when it changes (a same-value update can still render once).
      if (now.base === base && now.small === small && now.extra === extra && now.cramped === cramped) return;
      setRoom({ base, small, extra, cramped });
    };
    measure();
    return watchSize([el], measure);
  }, [shedKey]);

  // Nothing overlaps at any width: while two parts of the desk's bar would, one more step is shed; when every step is
  // shed and they still would, the phone's form begins here (until the bar is wider again).
  useBrowserLayoutEffect(() => {
    const el = root.current;
    if (!el || phone || form) return;
    if (!overlaps(el)) {
      if (room.cramped && width.current >= room.cramped) setRoom((now) => ({ ...now, cramped: 0 }));
      return;
    }
    extraAt.current = width.current;
    if (gone < SHED_ORDER.length) setRoom((now) => ({ ...now, extra: now.extra + 1 }));
    else setRoom((now) => ({ ...now, cramped: width.current + 1 }));
  });

  const left = (part: (typeof SHED_ORDER)[number]): boolean => !phone && gone > SHED_ORDER.indexOf(part);
  const touch = phone;
  const kept = actions.filter((a) => a.keep);
  const unkept = actions.filter((a) => !a.keep);

  // What has left the bar, at the main menu's top; then the consumer's lines.
  const shedLines: MenuEntry[] = [];
  const shedNames: string[] = [];
  if (place && left('place')) {
    shedLines.push({ type: 'label', label: place });
    shedNames.push(place);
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
      } else warnOnce(`TopBar: the action "${a.id}" has no menuLine, so it cannot be reached once it leaves the bar.`);
    }
  }
  const mainLines: readonly MenuEntry[] = shedLines.length && menu.length ? [...shedLines, { type: 'separator' }, ...menu] : [...shedLines, ...menu];

  const barLabel = label ?? words.bar;
  // A right click on the bar's ground: its surface menu through the registry; without one, the main menu there.
  const onContextMenu = (event: ReactMouseEvent<HTMLElement>): void => {
    if (provider || event.defaultPrevented) return;
    if ((event.target as Element).closest('button, a[href], input, [role="menu"]')) return;
    event.preventDefault();
    setSurface({ x: event.clientX, y: event.clientY, how: 'pointer' });
  };
  const onKeyDown = (event: ReactKeyboardEvent<HTMLElement>): void => {
    if (provider || event.target !== event.currentTarget || !isMenuKey(event)) return;
    event.preventDefault();
    setSurface(placeAt(event.currentTarget));
  };
  const surfaceMenu = surface ? partMenu(mainLines, surface, messages.menuOf(barLabel), root.current, () => setSurface(null)) : null;

  // Renaming ends with one commit, or none: Esc, the same words, or no words at all (an empty title is not a title).
  // Ended by ↵ or Esc, the keyboard goes back to the title; ended by a press elsewhere, it stays where it went.
  const backToTitle = useRef(false);
  const rename = (commit: boolean, value: string, giveBack = false): void => {
    backToTitle.current = giveBack;
    setRenaming(false);
    const next = value.trim();
    if (!commit || !onRename || !next || next === title) return;
    onRename({ value: next, from: title, gesture: nextGesture('type'), label: words.rename(title) });
  };
  useBrowserLayoutEffect(() => {
    if (renaming || !backToTitle.current) return;
    backToTitle.current = false;
    titleButton.current?.focus({ preventScroll: true });
  }, [renaming]);
  const titleField = renaming
    ? h('input', {
        className: 'pu-topbar__field',
        defaultValue: title,
        'aria-label': words.rename(title),
        autoFocus: true,
        onFocus: (event: { currentTarget: HTMLInputElement }) => event.currentTarget.select(),
        onKeyDown: (event: ReactKeyboardEvent<HTMLInputElement>) => {
          // The ↵ that confirms a composition (Japanese, Chinese, Korean input) is the input method's, not a rename.
          if (event.nativeEvent.isComposing || event.keyCode === 229) return;
          if (event.key === 'Enter') {
            event.preventDefault();
            rename(true, event.currentTarget.value, true);
          } else if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            rename(false, '', true);
          }
        },
        onBlur: (event: { currentTarget: HTMLInputElement }) => rename(true, event.currentTarget.value),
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
          children: h('button', { type: 'button', className: 'pu-topbar__title', 'aria-label': titleName, ref: titleButton, onClick: () => setRenaming(true) }, title),
        })
      : h('span', { className: 'pu-topbar__title', 'aria-label': titleName, role: 'heading', 'aria-level': 1 }, title));
  const statusNode = visiting ? h('span', { className: 'pu-topbar__unsaved' }, words.notSaved) : status !== undefined ? h('span', { className: 'pu-topbar__status' }, status) : null;
  const saveNode = visiting ? h(Button, { key: 'save', tone: 'chosen', keys: '⌘ S', onClick: visiting.onSave, children: words.saveToProject }) : null;

  const mainMenu = h(Menu, {
    label: words.mainMenu,
    items: mainLines,
    trigger: h(MainMenuButton, { logo, label: words.mainMenu, more: shedNames.length ? words.holds(shedNames.join(', ')) : undefined }),
  });

  if (touch) {
    // The phone's bar: back, the title with its state under it, More (the adds, what is not in the bar, the main
    // menu), the first kept action (or Save to my project when visiting). 44 px targets.
    const more = h(Menu, {
      label: words.more,
      items: mainLines,
      trigger: h(IconButton, { icon: MoreIcon, label: words.more, side: 'bottom' }),
    });
    // The title and its state under it are one target (a press renames), 44 px tall.
    const under = visiting ? words.notSaved : status;
    const underNode = under !== undefined && under !== null ? h('span', { className: 'pu-topbar__under' }, under) : null;
    const name =
      titleField ??
      (onRename
        ? h('button', { type: 'button', className: 'pu-topbar__title', 'aria-label': titleName, ref: titleButton, onClick: () => setRenaming(true) }, h('span', { className: 'pu-topbar__line' }, title), underNode)
        : h('div', { className: 'pu-topbar__title', role: 'heading', 'aria-level': 1, 'aria-label': titleName }, h('span', { className: 'pu-topbar__line' }, title), underNode));
    return h(
      'div',
      { ref: root, className: cx('pu-topbar', className), role: 'region', 'aria-label': barLabel, 'data-phone': '', 'data-visiting': visiting ? '' : undefined, 'data-menu': 'bar', 'data-menu-name': barLabel },
      onBack ? h(IconButton, { icon: ArrowLeftIcon, label: words.back, side: 'bottom', onClick: onBack }) : null,
      name,
      more,
      saveNode ?? (kept[0] ? h('div', { className: 'pu-topbar__kept' }, kept[0].node) : null),
    );
  }

  const addWord = !left('addWord');
  const addButton = add
    ? h(Tooltip, {
        label: add.label ?? words.add,
        ...(add.keys ? { keys: add.keys } : {}),
        side: 'bottom',
        kind: addWord ? 'description' : 'label',
        children: h(
          'button',
          {
            type: 'button',
            className: 'pu-topbar__add',
            'aria-haspopup': 'dialog',
            'aria-expanded': add.open ?? false,
            'aria-label': addWord ? undefined : (add.label ?? words.add),
            'data-word': addWord || undefined,
            'data-pu-focus': 'on-accent',
            onClick: add.onAdd,
          },
          h('span', { className: 'pu-topbar__plus', 'aria-hidden': true }, h(PlusIcon, {})),
          addWord ? h('span', { className: 'pu-topbar__word' }, add.label ? `${add.label}…` : words.addMore) : null,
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
        'data-menu': 'bar',
        'data-menu-name': barLabel,
        tabIndex: -1,
        onContextMenu,
        onKeyDown,
      },
      h(
        'div',
        { className: 'pu-topbar__start', role: 'toolbar', 'aria-label': barLabel, onKeyDown: onClusterKeys },
        mainMenu,
        place && !left('place') ? h(Fragment, null, h('span', { className: 'pu-topbar__place' }, place), h('span', { className: 'pu-topbar__slash', 'aria-hidden': true }, '/')) : null,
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
