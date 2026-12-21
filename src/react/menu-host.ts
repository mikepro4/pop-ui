'use client';
// Where a part's own menu lines are given to a context-menu provider, without taking in the menu itself: a part that
// has a menu only when a provider is there (an edge, a rail) joins through this alone. The provider (context-menu.ts)
// gives the host.
import { createContext, useContext, useRef, type RefObject } from 'react';
import type { MenuEntry } from './menu.ts';
import { useBrowserLayoutEffect } from './parts.ts';

export type HostEntry = { lines: () => readonly MenuEntry[]; kind: string | undefined; name: () => string };

export type MenuHost = {
  /** The parts that joined with lines of their own, by their element. */
  own: Map<Element, HostEntry>;
  /** The element whose menu is open now, if any. */
  showing: Element | null;
};

export const MenuHostContext = createContext<MenuHost | null>(null);

/** Joins the provider above with these lines, while there is one and they are not empty. Returns the host, or null. */
export function useHostedMenu(element: RefObject<HTMLElement | null>, lines: readonly MenuEntry[] | false, kind?: string, name = ''): MenuHost | null {
  const host = useContext(MenuHostContext);
  const latest = useRef({ lines, name });
  latest.current = { lines, name };
  const has = lines !== false && lines.length > 0;
  useBrowserLayoutEffect(() => {
    const el = element.current;
    if (!host || !el || !has) return;
    const entry: HostEntry = { lines: () => (latest.current.lines === false ? [] : latest.current.lines), kind, name: () => latest.current.name };
    host.own.set(el, entry);
    return () => {
      if (host.own.get(el) === entry) host.own.delete(el);
    };
  }, [host, has, kind]);
  return host;
}
