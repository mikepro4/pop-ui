'use client';
// A store's snapshot, read by a part: drawn again only as the store tells of a change, at most six times a second.
// Where that store's list stands is kept here too: under the badge that shows it.
import { useMemo, useSyncExternalStore } from 'react';
import { NOTHING_NEEDED, type Readiness, type ReadinessSnapshot } from './readiness-store.ts';

export function useReadiness(store: Readiness): ReadinessSnapshot {
  const [subscribe, get] = useMemo(() => [(changed: () => void) => store.subscribe(changed), () => store.get()] as const, [store]);
  return useSyncExternalStore(subscribe, get, () => NOTHING_NEEDED);
}

/**
 * The snapshot as the store last told of it, for what is counted before a person's eyes. Drawn again because its parent is,
 * it says nothing that the store has not said: it counts no faster, and never says that all are here just as they go.
 */
export function useTold(store: Readiness): ReadinessSnapshot {
  const [subscribe, get] = useMemo(() => {
    let told: ReadinessSnapshot | null = null;
    return [
      (changed: () => void) => {
        const off = store.subscribe((now) => {
          told = now;
          changed();
        });
        // What has changed since it was first drawn, nobody tells of any more.
        told = store.get();
        return off;
      },
      () => (told ??= store.get()),
    ] as const;
  }, [store]);
  return useSyncExternalStore(subscribe, get, () => NOTHING_NEEDED);
}

/** The badges on the page, by the store each one shows. */
const badges = new WeakMap<Readiness, Set<HTMLElement>>();

/** Takes note of a badge for as long as it is drawn. */
export function noteBadge(store: Readiness, badge: HTMLElement): () => void {
  let all = badges.get(store);
  if (!all) badges.set(store, (all = new Set()));
  all.add(badge);
  return () => void all.delete(badge);
}

/** The badge a store's list stands under: the one that says its list is open, else any. */
export function badgeOf(store: Readiness): HTMLElement | null {
  const all = [...(badges.get(store) ?? [])];
  return all.find((badge) => badge.querySelector('[aria-expanded="true"]')) ?? all[0] ?? null;
}
