'use client';
// Which density scope a part sits in, read from the page after the first render: the nearest data-density, or, where
// none is set, the pointer (coarse means touch), as the stylesheets decide. A server and the browser's first render
// both draw the desk's form, so the markup agrees; a part under touch takes its phone form at once after.
//
// Whether the pointer is coarse, and every change of a data-density anywhere in the page (a scope set on a region
// later, or carried onto a sheet), are watched once for the whole page while any part asks, never by each part: a
// panel of a hundred rows adds no listener of its own.
import { useState, useSyncExternalStore } from 'react';
import { useBrowserLayoutEffect } from './parts.ts';

export type Density = 'compact' | 'comfortable' | 'touch';

const COARSE = '(pointer: coarse)';

/** The density in force at `element` (or at the document's root when there is none). */
export function densityAt(element: Element | null, doc?: Document): Density {
  const at = element ?? doc?.documentElement ?? (typeof document === 'undefined' ? null : document.documentElement);
  const scoped = at?.closest('[data-density]')?.getAttribute('data-density');
  if (scoped === 'touch' || scoped === 'comfortable' || scoped === 'compact') return scoped;
  const view = at?.ownerDocument?.defaultView;
  return view?.matchMedia?.(COARSE).matches ? 'touch' : 'compact';
}

const pointerWatch: { version: number; listeners: Set<() => void>; stop: (() => void) | null } = { version: 0, listeners: new Set(), stop: null };

function watchPointer(listener: () => void): () => void {
  pointerWatch.listeners.add(listener);
  if (!pointerWatch.stop && typeof window !== 'undefined') {
    const changed = (): void => {
      pointerWatch.version += 1;
      for (const heard of pointerWatch.listeners) heard();
    };
    const query = window.matchMedia?.(COARSE);
    query?.addEventListener?.('change', changed);
    const Observer = window.MutationObserver;
    const scopes = Observer ? new Observer(changed) : null;
    scopes?.observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ['data-density'] });
    pointerWatch.stop = () => {
      query?.removeEventListener?.('change', changed);
      scopes?.disconnect();
    };
  }
  return () => {
    pointerWatch.listeners.delete(listener);
    if (pointerWatch.listeners.size === 0 && pointerWatch.stop) {
      pointerWatch.stop();
      pointerWatch.stop = null;
    }
  };
}

/**
 * True when the part whose element `find` returns sits under the touch scope. Read after every render (a scope may
 * be set or taken away around it) and when the pointer changes; false on a server and in the first render.
 */
export function useTouchScope(find: () => Element | null): boolean {
  const coarse = useSyncExternalStore(
    watchPointer,
    () => pointerWatch.version,
    () => 0,
  );
  const [touch, setTouch] = useState(false);
  useBrowserLayoutEffect(() => {
    const now = densityAt(find()) === 'touch';
    if (now !== touch) setTouch(now);
  });
  // `coarse` changes with the pointer or a scope anywhere: the part renders again, and the effect above reads anew.
  void coarse;
  return touch;
}
