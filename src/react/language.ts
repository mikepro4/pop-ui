'use client';
// The page's own language (<html lang>), by which numbers are written: a point or a comma, figures in threes. It is read
// after hydration, so a server and a browser draw the same first markup, and watched once for all who ask.
import { useSyncExternalStore } from 'react';

const told = new Set<() => void>();
let watch: MutationObserver | undefined;

function subscribe(change: () => void): () => void {
  if (typeof MutationObserver === 'undefined' || typeof document === 'undefined') return () => {};
  told.add(change);
  if (!watch) {
    watch = new MutationObserver(() => told.forEach((tell) => tell()));
    watch.observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  }
  return () => {
    told.delete(change);
    if (told.size) return;
    watch?.disconnect();
    watch = undefined;
  };
}

const now = (): string => document.documentElement.lang || 'en';
const onServer = (): string => 'en';

export const useLanguage = (): string => useSyncExternalStore(subscribe, now, onServer);
