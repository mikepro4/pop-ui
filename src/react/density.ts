'use client';
// Which density scope a part sits in, read from the page after the first render: the nearest data-density, or, where
// none is set, the pointer (coarse means touch), as the stylesheets decide. A server and the browser's first render
// both draw the desk's form, so the markup agrees; a part under touch takes its phone form at once after.
//
// Whether the pointer is coarse is watched once for the whole page (one media query, while any part asks), never by
// each part: a panel of a hundred rows adds no listener of its own.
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

const pointerWatch: { coarse: boolean; listeners: Set<() => void>; stop: (() => void) | null } = { coarse: false, listeners: new Set(), stop: null };

function watchPointer(listener: () => void): () => void {
  pointerWatch.listeners.add(listener);
  if (!pointerWatch.stop && typeof window !== 'undefined') {
    const query = window.matchMedia?.(COARSE);
    if (query?.addEventListener) {
      pointerWatch.coarse = query.matches;
      const changed = (): void => {
        pointerWatch.coarse = query.matches;
        for (const heard of pointerWatch.listeners) heard();
      };
      query.addEventListener('change', changed);
      pointerWatch.stop = () => query.removeEventListener('change', changed);
    }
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
    () => pointerWatch.coarse,
    () => false,
  );
  const [touch, setTouch] = useState(false);
  useBrowserLayoutEffect(() => {
    const now = densityAt(find()) === 'touch';
    if (now !== touch) setTouch(now);
  });
  // `coarse` is read so that a change of pointer renders the part again, and the effect above reads the scope anew.
  void coarse;
  return touch;
}
