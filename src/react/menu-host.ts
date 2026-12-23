'use client';
// Where a part's own menu lines are given to a context-menu provider, without taking in the menu itself: a part that
// has a menu only when a provider is there (an edge, a rail) joins through this alone. The provider (context-menu.ts)
// gives the host.
import { createContext, useContext, useRef, type MouseEvent as ReactMouseEvent, type RefObject } from 'react';
import type { MenuEntry } from './menu.ts';
import { useBrowserLayoutEffect } from './parts.ts';

/** How a menu was asked for: a right click (pointer), ⇧ F10 or the Menu key (keyboard), a finger or a pen held still (touch). */
export type MenuHow = 'pointer' | 'keyboard' | 'touch';

/** What a part that joined tells the provider, beyond its lines. */
export type HostWays = {
  /** Whether the part has no menu at `target` as things are now: the press is then for what is round it, a finger's hold too. */
  none?: (target: Element) => boolean;
  /** Whether a press on `target` is the part's (a panel takes a finger's hold only on its ground). Default: always. */
  accepts?: (target: Element, how: MenuHow) => boolean;
  /** As its menu opens, before the lines are worked out: a hold ends what the press under it began (a scrub). */
  before?: (how: MenuHow) => void;
  /** Where focus goes back when the menu closes, and whose theme, density and direction it takes. Default: the part. */
  from?: () => HTMLElement | null;
  /** Its own text field (a value's number) being typed in: the field's menu, then the part's lines after it. */
  fields?: boolean | undefined;
};

export type HostEntry = HostWays & {
  lines: () => readonly MenuEntry[];
  kind: string | undefined;
  name: () => string;
  /** No lines of its own (`false`): it names its kind as data-menu, and is here only for the presses it takes. */
  readonly named: boolean;
};

export type MenuHost = {
  /** The parts that joined with lines of their own, by their element. */
  own: Map<Element, HostEntry>;
  /** The element whose menu is open now, if any (read when asked: the host itself never changes while it lives). */
  readonly showing: Element | null;
  /** Hears every change of `showing`, so that only the part whose menu opened or closed draws again. */
  subscribe(listener: () => void): () => void;
  /** Whether it has a menu for `element`, asked for so: a part with none of its own takes no press nothing would answer. */
  answers(element: Element, how: MenuHow): boolean;
  /** Opens the menu of what `element` is: at a point, or as from the keyboard at `placeOn` (default the element). */
  open(element: Element, at?: { x: number; y: number }, how?: MenuHow, placeOn?: Element): void;
};

export const MenuHostContext = createContext<MenuHost | null>(null);

/** Joins the provider above with these lines, while there is one and they are not empty. Returns the host, or null. */
export function useHostedMenu(
  element: RefObject<HTMLElement | null>,
  lines: readonly MenuEntry[] | false,
  kind?: string,
  name = '',
  ways: HostWays = {},
): MenuHost | null {
  const host = useContext(MenuHostContext);
  const latest = useRef({ lines, name, ways, kind });
  latest.current = { lines, name, ways, kind };
  const has = lines !== false && lines.length > 0;
  const entry = useRef<HostEntry | null>(null);
  entry.current ??= {
    lines: () => (latest.current.lines === false ? [] : latest.current.lines),
    get kind() {
      return latest.current.kind;
    },
    name: () => latest.current.name,
    get named() {
      return latest.current.lines === false;
    },
    none: (target) => latest.current.ways.none?.(target) ?? false,
    accepts: (target, how) => latest.current.ways.accepts?.(target, how) ?? true,
    before: (how) => latest.current.ways.before?.(how),
    from: () => latest.current.ways.from?.() ?? null,
    get fields() {
      return latest.current.ways.fields;
    },
  };
  // After every commit, on the element drawn now: a part that draws another element (a panel that became a sheet)
  // is found by the new one.
  useBrowserLayoutEffect(() => {
    const el = element.current;
    const mine = entry.current!;
    if (!host || !el || !(has || latest.current.lines === false)) return;
    host.own.set(el, mine);
    return () => {
      if (host.own.get(el) === mine) host.own.delete(el);
    };
  });
  return host;
}

/**
 * A right click on a part with no menu of its own is left to the row or the surface round it, whose menu opens. When
 * nothing answers it, the browser's menu still never shows: it is prevented as the event leaves the window. A finger's
 * or a pen's hold is the system's, but on a picture (`held`), which has no words to select.
 */
export function neverTheBrowsers(event: ReactMouseEvent<HTMLElement>, held = false): void {
  const native = event.nativeEvent as MouseEvent & { pointerType?: string };
  if (!held && (native.pointerType === 'touch' || native.pointerType === 'pen')) return;
  const view = event.currentTarget.ownerDocument.defaultView;
  if (!view) return;
  const last = (at: Event): void => {
    if (at === native) at.preventDefault();
  };
  view.addEventListener('contextmenu', last);
  setTimeout(() => view.removeEventListener('contextmenu', last), 0);
}

/** What a finger presses rather than holds for a menu: a control, by its element or its role. */
const CONTROLS = [
  'button',
  'a[href]',
  'input',
  'select',
  'textarea',
  'summary',
  '[contenteditable]:not([contenteditable="false"])',
  ...['button', 'link', 'tab', 'slider', 'spinbutton', 'menuitem', 'menuitemcheckbox', 'menuitemradio', 'switch', 'checkbox', 'radio', 'option', 'combobox', 'textbox', 'searchbox', 'treeitem'].map((role) => `[role="${role}"]`),
].join(', ');

/** The control a press on `target` lands in, if any. */
export function controlAt(target: Element): Element | null {
  return target.closest(CONTROLS);
}

/** What a press on `target` is on, for the person: its control, or its label's; else the row it lies in, if any. */
export function pressedAt(target: Element): Element | null {
  const at = target.closest(`label, li, tr, [role="row"], ${CONTROLS}`);
  return (at?.localName === 'label' && (at as HTMLLabelElement).control) || at;
}

/** Whether a press lands on words: the element under the finger holds text of its own (a finger's hold selects it). */
export function onWords(target: Element): boolean {
  for (const node of Array.from(target.childNodes)) if (node.nodeType === 3 && (node.textContent ?? '').trim()) return true;
  return false;
}

/** The text field an element is in: an input of text, a textarea or a contenteditable. */
export function typedFieldAt(element: Element | null): HTMLElement | null {
  const field = element?.closest('input, textarea, [contenteditable]') as HTMLElement | null;
  if (!field) return null;
  if (field.localName === 'input') {
    return /^(text|search|email|url|number|tel|password)$/.test((field as HTMLInputElement).type || 'text') ? field : null;
  }
  if (field.localName === 'textarea') return field;
  return field.isContentEditable ? field : null;
}
