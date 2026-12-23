'use client';
// A place of an application, wherever it is drawn (a row of the side, an item of the tab bar). With an address it is a
// link, and whatever a person can do with a link holds here too: ⌘, ⇧ and the middle button open it elsewhere, a right
// click opens the browser's own menu, and a router draws it through the part's `render`.
import { useCallback, useRef, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent } from 'react';
import { leftToBrowser, useContextMenu } from './context-menu.ts';
import { goesNoFurther } from './parts.ts';

/** What `render` draws a place's link from. */
export type PlaceState = { id: string; href: string; current: boolean };

/** Whether a press on a link goes there in this very page: the first button or ↵, with no key held. Any other is the
 *  browser's: a new tab, a new window, a download, a link that opens elsewhere by its own target. */
export function goesHere(event: ReactMouseEvent<HTMLElement>): boolean {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return false;
  const target = event.currentTarget.getAttribute('target');
  return !target || target === '_self';
}

/** Opens a link in a new tab, as the browser's own menu does. */
export function openInTab(link: HTMLElement | null): void {
  const { href } = (link ?? {}) as Partial<HTMLAnchorElement>;
  if (link && href) link.ownerDocument.defaultView?.open(href, '_blank', 'noopener');
}

/** Whether what has the keyboard got it from a key or from a script, and not from a press. */
export function byKeys(el: Element): boolean {
  try {
    return el.matches(':focus-visible');
  } catch {
    return false;
  }
}

/** The place an element is in, by its id. */
export const placeIdAt = (el: EventTarget | null): string | null => (el as Element | null)?.closest?.('[data-place]')?.getAttribute('data-place') ?? null;

/** The element that draws a place inside `root`, if one does. */
export function placeIn(root: Element | null, id: string): HTMLElement | null {
  for (const el of root?.querySelectorAll<HTMLElement>('[data-place]') ?? []) if (el.getAttribute('data-place') === id) return el;
  return null;
}

/** What is opened over a place and gives the keyboard back as it closes. */
export const OVER = 'dialog, [role="dialog"], [role="alertdialog"], [role="menu"], .pu-sheet';

/** Asks the page's registry whether it has a menu for `part` itself, or for something in it that was pressed (`at`). */
export function useRegistered(): (at: Element, part: Element) => boolean {
  const { registry } = useContextMenu();
  const latest = useRef(registry);
  latest.current = registry;
  return useCallback((at, part) => {
    const found = latest.current?.resolve(at);
    return Boolean(found && (found.tier === 'thing' || found.tier === 'field') && part.contains(found.element));
  }, []);
}

/**
 * A right click, or the menu key, on a link that has no menu of its own is left to the browser, whose menu knows more of a
 * link than any of ours. Asked as the event leaves the part, so that whatever is in the link, or round it in the part, has
 * heard it (a link of the consumer's in its head or its foot may open a menu of its own); true, it is the browser's: the
 * part does nothing more with it, nobody round the part hears a right click, and a context-menu provider opens nothing.
 * False where the link has answered by then (a place with a menu of its own has), and where the registry has a menu for
 * that very link, or for something in it.
 */
export function useLinksKeepMenu(): (event: ReactMouseEvent<HTMLElement> | ReactKeyboardEvent<HTMLElement>) => boolean {
  const registered = useRegistered();
  return (event) => {
    const at = event.target as Element;
    const link = at.closest('a[href]');
    if (!link || event.defaultPrevented || registered(at, link)) return false;
    leftToBrowser.add(event.nativeEvent);
    if (event.type === 'contextmenu') goesNoFurther(event);
    return true;
  };
}
