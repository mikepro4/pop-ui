'use client';
// Which density scope a part sits in, read from the page after the first render: the nearest data-density, or, where
// none is set, the pointer (coarse means touch), as the stylesheets decide. A server and the browser's first render
// both draw the desk's form, so the markup agrees; a part under touch takes its phone form at once after.
//
// Whether the pointer is coarse, and every change of a data-density anywhere in the page (a scope set on a region
// later, or carried onto a sheet), are watched once for the whole page while any part asks, never by each part: a
// panel of a hundred rows adds no listener of its own.
import { useEffect, useState, useSyncExternalStore } from 'react';
import { useBrowserLayoutEffect } from './parts.ts';
import { loadTouchForms } from './touch-forms-load.ts';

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

// Who to tell when the pointer or a scope changes. Each part then reads its own answer and renders only if it differs,
// so a scope carried onto a new tooltip, menu or sheet renders nothing outside it.
const watch: { listeners: Set<() => void>; stop: (() => void) | null } = { listeners: new Set(), stop: null };

function subscribe(listener: () => void): () => void {
  watch.listeners.add(listener);
  if (!watch.stop && typeof window !== 'undefined') {
    const changed = (): void => {
      for (const heard of watch.listeners) heard();
    };
    const query = window.matchMedia?.(COARSE);
    query?.addEventListener?.('change', changed);
    const Observer = window.MutationObserver;
    const scopes = Observer ? new Observer(changed) : null;
    scopes?.observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ['data-density'] });
    watch.stop = () => {
      query?.removeEventListener?.('change', changed);
      scopes?.disconnect();
    };
  }
  return () => {
    watch.listeners.delete(listener);
    if (watch.listeners.size === 0 && watch.stop) {
      watch.stop();
      watch.stop = null;
    }
  };
}

/**
 * True when the part whose element `find` returns sits under the touch scope: the part's own answer, read when it
 * renders and whenever the pointer or a scope anywhere changes; it renders again only when that answer changes. False
 * on a server and while hydrating, so the markup agrees.
 */
export function useTouchScope(find: () => Element | null): boolean {
  const [, setDrawn] = useState(0);
  const touch = useSyncExternalStore(subscribe, () => find() !== null && densityAt(find()) === 'touch', () => false);
  // The element is there only after the first render: read it then.
  useBrowserLayoutEffect(() => {
    if (find() !== null && (densityAt(find()) === 'touch') !== touch) setDrawn((n) => n + 1);
  }, []);
  // A part under the touch scope: the menus and popovers here will be sheets, whose form is fetched now.
  useEffect(() => {
    if (touch) void loadTouchForms();
  }, [touch]);
  return touch;
}
