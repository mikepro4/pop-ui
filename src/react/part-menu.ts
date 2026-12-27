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
import { neverTheBrowsers, typedFieldAt, useHostedMenu, type MenuHost, type MenuHow } from './menu-host.ts';
import { useMessages } from './messages-provider.ts';
import { useLongPress, type LongPressAt, type LongPressHandlers } from './use-long-press.ts';

/** Where a part's own menu opens, and how: a right click (pointer), a finger or a pen held still (hold), ⇧ F10 or the
 *  Menu key (keyboard). */
export type MenuPlace = { x: number; y: number; how: MenuHow };

/** The place of a right click or a long press. */
export function placeOf(at: LongPressAt): MenuPlace {
  return { x: at.x, y: at.y, how: at.pointerType === 'mouse' ? 'pointer' : 'hold' };
}

/** A menu's two names: what a reader hears ("Glow menu"), and what heads its sheet under a finger, the thing's own. */
export type MenuNames = { label: string; title: string };
export const menuNamed = ({ menuOf }: { menuOf(name: string): string }, name: string): MenuNames => ({ label: menuOf(name), title: name });

/**
 * A part's own menu at a place: the overlays' Menu, opened at a point taken on `from` (whose theme, density and
 * direction it takes, and where focus goes back), closed by its own lines, Esc, ⇥ or a press outside.
 */
export function partMenu(items: readonly MenuEntry[], place: MenuPlace, name: string | MenuNames, from: HTMLElement | null, onClose: () => void): ReactElement {
  return h(Menu, {
    items,
    ...(typeof name === 'string' ? { label: name } : name),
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

/** The name of an element in words, as a reader would say where it stands: its own aria-label, or its landmark's. */
export function nameOf(element: Element | null): string {
  return element?.closest('[aria-label]')?.getAttribute('aria-label') ?? '';
}

export type OwnMenuOptions = {
  /** The thing's name: the caption of the provider's menu, and the menu's name ("Glow menu"). */
  name?: string;
  /** The own Menu's accessible name outside a provider. Default: messages.menuOf(name). */
  label?: string;
  /** Whether the part has no menu at `target` as things are now: the press is then for what is round it, a finger's hold too. */
  none?(target: Element): boolean;
  /** Whether a press on `target` is the part's (a panel takes a finger's hold only on its ground). Default: always. */
  accepts?(target: Element, how: MenuHow): boolean;
  /** As its menu opens, before the lines are worked out: a hold ends what the press under it began (a scrub). */
  before?(how: MenuHow): void;
  /** Where the focus goes back when the menu closes, and whose theme, density and direction it takes. Default: the part. */
  from?(): HTMLElement | null;
  /** Its own text field (a value's number) being typed in: the field's menu, then the part's lines after it. */
  fields?: boolean;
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
   * Whether asking for it at `target` (default the part's element) opens something: its own lines, or, inside a provider,
   * what that has for the place. Where it does not, the press is for what is round the part: a hold is let go by with no
   * tick, and a right click and the menu keys go on. For a part that times a hold of its own.
   */
  opens(how: MenuHow, target?: Element | null): boolean;
  /**
   * Opens the part's menu at a place: outside a provider its own Menu; inside one, the provider's menu of `target`
   * (default the part's element), which is the part's own lines and the registry's for its kind, unless something
   * inside the part that the registry names is deeper.
   */
  show(place: MenuPlace, target?: Element | null): void;
  /**
   * For the part's element. With lines, data-menu-own: it has a menu, and a right click on it is not the browser's (the audit
   * holds it to that). Inside a provider, with `false` for lines, its kind as data-menu and its name as data-menu-name.
   */
  attributes: { 'data-menu-own'?: ''; 'data-menu'?: string; 'data-menu-name'?: string };
};

/**
 * How a part with lines of its own joins. Inside a provider its lines are the own tier (and the registry's `extend`
 * lines for its kind follow them after a separator); with none (`false`) it writes its kind as data-menu, so the
 * registry's menu of that name answers. Outside one, the part opens its own Menu by a right click, a finger or a pen
 * held still, ⇧ F10 or the Menu key.
 *
 * With `false` or no lines it has no menu there, and each of the three goes on to what is round it (a row's menu, a
 * panel's); where nothing answers, a right click still opens nothing of the browser's, but in text being typed.
 */
export function useOwnMenu(element: RefObject<HTMLElement | null>, lines: readonly MenuEntry[] | false, kind?: string, options: OwnMenuOptions = {}): OwnMenu {
  const has = lines !== false && lines.length > 0;
  const latest = useRef<{ has: boolean; host: MenuHost | null; options: OwnMenuOptions }>({ has, host: null, options });
  const host = useHostedMenu(element, lines, kind, options.name ?? '', {
    none: (target) => latest.current.options.none?.(target) ?? false,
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

  const opens = useCallback(
    (how: MenuHow, target?: Element | null): boolean => {
      const el = element.current;
      const asked = target ?? el;
      const ways = latest.current.options;
      if (!asked || ways.none?.(asked) || ways.accepts?.(asked, how) === false) return false;
      // Read only now: asked whether it takes the press, a part may have drawn its lines anew.
      const { has: now, host: provider, options: o } = latest.current;
      return provider ? provider.answers(o.ownFields && el ? el : asked, how) : now;
    },
    [element],
  );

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
        else provider.open(at, { x: place.x, y: place.y }, place.how);
        return;
      }
      if (!now) return;
      o.before?.(place.how);
      setShown({ place, from: o.from?.() ?? el });
    },
    [element],
  );

  const { handlers: press } = useLongPress(
    (at) => {
      if (opens(at.pointerType === 'mouse' ? 'pointer' : 'hold', at.target)) show(placeOf(at), at.target);
    },
    {
      disabled: !!options.disabled,
      // One hold, one answer: what a part inside has answered (its own menu, its name) is not also the menu of what is
      // round it, whatever the two parts are and however deep.
      yieldInside: true,
      // A hold that is not the part's (nothing would open, or the hold is not on what it takes) is left unanswered (no
      // tick, no swallowed click), so what is round it may answer.
      accept: (at: LongPressAt) => opens('hold', at.target),
    },
  );
  const handlers = useMemo<OwnMenu['handlers']>(
    () => ({
      ...press,
      onContextMenu: (event) => {
        const target = event.target as Element;
        const { fields, ownFields } = latest.current.options;
        // What a part inside has answered is left alone, and so is text being typed: it is the field's (the browser's own
        // menu, or a provider's for text). A value and a row tell a number that is typed in from one at rest themselves.
        if (event.defaultPrevented || (!(fields ?? ownFields) && typedFieldAt(target))) return;
        if (opens('pointer', target)) press.onContextMenu(event);
        else neverTheBrowsers(event);
      },
      onKeyDown: (event: ReactKeyboardEvent<HTMLElement>) => {
        if (event.target !== event.currentTarget || event.defaultPrevented || !isMenuKey(event) || !opens('keyboard', event.currentTarget)) return;
        event.preventDefault();
        show(placeAt(event.currentTarget), event.currentTarget);
      },
    }),
    [press, opens, show],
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
      ? partMenu(asOpened(shown.opened ?? lines, lines), shown.place, options.label ?? menuNamed(messages, options.name || nameOf(el) || ''), shown.from, () => setShown(null))
      : null;
  return {
    handlers,
    open: joined ? shownHere : menu !== null,
    menu,
    joined,
    opens,
    show,
    attributes: has ? { 'data-menu-own': '' } : joined && lines === false && kind ? { 'data-menu': kind, ...(options.name ? { 'data-menu-name': options.name } : {}) } : {},
  };
}
