'use client';
// Which density scope a part sits in, read from the page after the first render: the nearest data-density, or, where
// none is set, the pointer (coarse means touch), as the stylesheets decide. A server and the browser's first render
// both draw the desk's form, so the markup agrees; a part under touch takes its phone form at once after.
import { useEffect, useState } from 'react';
import { useBrowserLayoutEffect } from './parts.ts';

export type Density = 'compact' | 'comfortable' | 'touch';

/** The density in force at `element` (or at the document's root when there is none). */
export function densityAt(element: Element | null, doc?: Document): Density {
  const at = element ?? doc?.documentElement ?? (typeof document === 'undefined' ? null : document.documentElement);
  const scoped = at?.closest('[data-density]')?.getAttribute('data-density');
  if (scoped === 'touch' || scoped === 'comfortable' || scoped === 'compact') return scoped;
  const view = at?.ownerDocument?.defaultView;
  return view?.matchMedia?.('(pointer: coarse)').matches ? 'touch' : 'compact';
}

/**
 * True when the part whose element `find` returns sits under the touch scope. Read after every render (a scope may
 * be set or taken away around it) and when the pointer changes; false on a server and in the first render.
 */
export function useTouchScope(find: () => Element | null): boolean {
  const [touch, setTouch] = useState(false);
  useBrowserLayoutEffect(() => {
    const now = densityAt(find()) === 'touch';
    if (now !== touch) setTouch(now);
  });
  useEffect(() => {
    const view = typeof window === 'undefined' ? null : window;
    const query = view?.matchMedia?.('(pointer: coarse)');
    if (!query?.addEventListener) return;
    const change = (): void => setTouch(densityAt(find()) === 'touch');
    query.addEventListener('change', change);
    return () => query.removeEventListener('change', change);
    // `find` reads refs; listening once is enough.
  }, []);
  return touch;
}
