'use client';
// Where a part's own menu opens (a right click, a finger or a pen held still, ⇧ F10 or the Menu key) and the Menu it
// opens there: shared by the values, the diamond, Panel and Section, so a part that has a menu need not take in more.
//
// A part joins a context-menu provider through useOwnMenu: inside one, its lines are the own tier of the provider's
// menu (the registry's `extend` lines for its kind follow them), and a part with no lines names its kind so that the
// registry's menu answers; outside one, the part draws its own Menu, as it always has.
import {
  createElement as h,
  useCallback,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactElement,
  type RefObject,
} from 'react';
import { isItem, type MenuItem } from './menu-lines.ts';
import { Menu, type MenuEntry } from './menu.ts';
import { useHostedMenu, type HostWays, type MenuHost, type MenuHow } from './menu-host.ts';
import { useMessages } from './messages-provider.ts';
import { useLongPress, type LongPressAt, type LongPressHandlers } from './use-long-press.ts';

/** Where a part's own menu opens, and how: a right click (pointer), a finger or a pen held still (hold), ⇧ F10 or the
 *  Menu key (keyboard). */
export type MenuPlace = { x: number; y: number; how: 'keyboard' | 'pointer' | 'hold' };

/** The place of a right click or a long press. */
export function placeOf(at: LongPressAt): MenuPlace {
  return { x: at.x, y: at.y, how: at.pointerType === 'mouse' ? 'pointer' : 'hold' };
}

/**
 * A part's own menu at a place: the overlays' Menu, opened at a point taken on `from` (whose theme, density and
 * direction it takes, and where focus goes back), closed by its own lines, Esc, ⇥ or a press outside.
 */
export function partMenu(items: readonly MenuEntry[], place: MenuPlace, label: string, from: HTMLElement | null, onClose: () => void): ReactElement {
  return h(Menu, {
    items,
    label,
    open: true,
    anchor: { x: place.x, y: place.y, from },
    openedBy: place.how,
    onOpenChange: (open: boolean) => {
      if (!open) onClose();
    },
  });
}

/** ⇧ F10 or the Menu key: the menu, opened at the element by the keyboard. */
export function isMenuKey(event: { key: string; shiftKey: boolean }): boolean {
  return event.key === 'ContextMenu' || (event.key === 'F10' && event.shiftKey);
}

/** ⇧ F10 or the Menu key: the menu at the element, under its start. */
export function placeAt(element: Element): MenuPlace {
  const box = element.getBoundingClientRect();
  return { x: box.left, y: box.bottom + 4, how: 'keyboard' };
}

/**
 * The lines a menu was opened with, each as it is now. One that is there no more is off, and one that has come meanwhile
 * waits for the next opening: put in above, it would take the press that is on its way to another.
 */
function asOpened(opened: readonly MenuEntry[], now: readonly MenuEntry[]): readonly MenuEntry[] {
  const left = now.filter(isItem);
  return opened.map((line) => {
    if (!isItem(line)) return line;
    const at = left.findIndex((one) => one.id === line.id);
    const one: MenuItem = at < 0 ? { ...line, disabled: true } : left.splice(at, 1)[0]!;
    return line.items ? { ...one, items: asOpened(line.items, at < 0 ? [] : (one.items ?? [])) } : one;
  });
}

const noWatch = (): (() => void) => () => undefined;

/** How a menu place was asked for, in the provider's words. */
export const howOf = (place: MenuPlace): MenuHow => (place.how === 'hold' ? 'touch' : place.how);

/** The name of an element in words, as a reader would say where it stands: its own aria-label, or its landmark's. */
export function nameOf(element: Element | null): string {
  return element?.closest('[aria-label]')?.getAttribute('aria-label') ?? '';
}

export type OwnMenuOptions = HostWays & {
  /** The thing's name: the caption of the provider's menu, and the menu's name ("Glow menu"). */
  name?: string;
  /** The own Menu's accessible name outside a provider. Default: messages.menuOf(name). */
  label?: string;
  /** Inside a provider, a press anywhere in it (its own number field too) is its own, not the field's or a thing's
   *  inside it: a value, whose menu copies and pastes its number. */
  ownFields?: boolean;
  /** No long press of its own (while it loads). */
  disabled?: boolean;
};

export type OwnMenu = {
  /** Put these on the part's element: a right click, a finger or a pen held still, ⇧ F10 or the Menu key on it. */
  handlers: LongPressHandlers & { onKeyDown(event: ReactKeyboardEvent<HTMLElement>): void };
  /** Whether the part's menu is open now. */
  open: boolean;
  /** The part's own Menu, drawn outside a provider; null inside one (the provider draws it). */
  menu: ReactElement | null;
  /** Inside a provider: the part's menu is the provider's. */
  joined: boolean;
  /**
   * Opens the part's menu at a place: outside a provider its own Menu; inside one, the provider's menu of `target`
   * (default the part's element), which is the part's own lines and the registry's for its kind, unless something
   * inside the part that the registry names is deeper.
   */
  show(place: MenuPlace, target?: Element | null): void;
  /** For the part's element: inside a provider, with `false` for lines, its kind as data-menu and its name as data-menu-name. */
  attributes: { 'data-menu'?: string; 'data-menu-name'?: string };
};

/**
 * How a part with lines of its own joins. Inside a provider its lines are the own tier (and the registry's `extend`
 * lines for its kind follow them after a separator); with none (`false`) it writes its kind as data-menu, so the
 * registry's menu of that name answers. Outside one, the part opens its own Menu by a right click, a finger or a pen
 * held still, ⇧ F10 or the Menu key; with `false` a right click on it still opens nothing of the browser's.
 */
export function useOwnMenu(element: RefObject<HTMLElement | null>, lines: readonly MenuEntry[] | false, kind?: string, options: OwnMenuOptions = {}): OwnMenu {
  const has = lines !== false && lines.length > 0;
  const latest = useRef<{ has: boolean; host: MenuHost | null; options: OwnMenuOptions }>({ has, host: null, options });
  const host = useHostedMenu(element, lines, kind, options.name ?? '', {
    accepts: (target, how) => latest.current.options.accepts?.(target, how) ?? true,
    before: (how) => latest.current.options.before?.(how),
    from: () => latest.current.options.from?.() ?? null,
    fields: options.fields ?? options.ownFields,
  });
  const joined = host !== null;
  const messages = useMessages();
  latest.current = { has, host, options };
  const [shown, setShown] = useState<{ place: MenuPlace; from: HTMLElement | null; opened?: readonly MenuEntry[] } | null>(null);
  // Its lines gone while it was open (what it was opened on was taken away), it is closed: lines that come later are
  // another menu's.
  if (shown && !has) setShown(null);
  // The lines it is opened with are those it is first drawn with: what the press itself chose (a row, before its menu)
  // is told in them.
  else if (shown && lines && !shown.opened) setShown({ ...shown, opened: lines });

  const show = useCallback(
    (place: MenuPlace, target?: Element | null) => {
      const { has: now, host: provider, options: o } = latest.current;
      const el = element.current;
      if (provider) {
        // Inside a provider every press of the part is the provider's: with lines, the part's own tier; with none,
        // the registry's menu its data-menu names, else what is round it. A value's own number field is the value.
        const asked = target ?? el;
        const at = o.ownFields ? el : asked;
        if (!at || !asked) return;
        if (place.how === 'keyboard') provider.open(at, undefined, 'keyboard', asked);
        else provider.open(at, { x: place.x, y: place.y }, howOf(place));
        return;
      }
      if (!now) return;
      o.before?.(howOf(place));
      setShown({ place, from: o.from?.() ?? el });
    },
    [element],
  );

  const { handlers: press } = useLongPress(
    (at) => {
      const { has: now, host: provider, options: o } = latest.current;
      if (!now && !provider) return;
      if (o.accepts && !o.accepts(at.target, at.pointerType === 'mouse' ? 'pointer' : 'touch')) return;
      show(placeOf(at), at.target);
    },
    {
      disabled: !!options.disabled,
      // One hold, one answer: what a part inside has answered (its own menu, its name) is not also the menu of what is
      // round it, whatever the two parts are and however deep.
      yieldInside: true,
      // A hold that is not the part's (it has no menu here at all, or the hold is not on what it takes) is left
      // unanswered (no tick, no swallowed click), so a provider may answer it.
      accept: (at: LongPressAt) => {
        const { has: now, host: provider, options: o } = latest.current;
        return (now || provider !== null) && (o.accepts?.(at.target, 'touch') ?? true);
      },
    },
  );
  const handlers = useMemo<OwnMenu['handlers']>(
    () => ({
      ...press,
      onContextMenu: (event) => {
        // A part inside that answered is left alone. (Inside a provider, text being typed gets the field's menu first:
        // the provider reads it from the press's target.)
        if (event.defaultPrevented) return;
        press.onContextMenu(event);
      },
      onKeyDown: (event: ReactKeyboardEvent<HTMLElement>) => {
        const { has: now, host: provider } = latest.current;
        if (event.target !== event.currentTarget || event.defaultPrevented || !isMenuKey(event) || (!now && !provider)) return;
        event.preventDefault();
        show(placeAt(event.currentTarget), event.currentTarget);
      },
    }),
    [press, show],
  );

  // Inside a provider: whether its menu is the one open, heard from the provider (only this part draws again).
  const shownHere = useSyncExternalStore(
    host?.subscribe ?? noWatch,
    () => host !== null && host.showing !== null && host.showing === element.current,
    () => false,
  );
  const el = element.current;
  const menu =
    !joined && shown && has
      ? partMenu(asOpened(shown.opened ?? lines, lines), shown.place, options.label ?? messages.menuOf(options.name || nameOf(el) || ''), shown.from, () => setShown(null))
      : null;
  return {
    handlers,
    open: joined ? shownHere : menu !== null,
    menu,
    joined,
    show,
    attributes: joined && lines === false && kind ? { 'data-menu': kind, ...(options.name ? { 'data-menu-name': options.name } : {}) } : {},
  };
}
