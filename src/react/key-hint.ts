'use client';
// Which platform keys are written for, read from the page, and the short names the parts use for the one formatter
// (key-format.ts): a Mac or an iPad shows a key's signs ("⇧ ⌘ Z"), every other system its own words in its own order
// ("Ctrl Shift Z"). KeyHint (key-tiles.ts) is the part that shows a key by itself.
import { useSyncExternalStore } from 'react';
import { ariaKeys, formatKeys, hasOtherForm } from './key-format.ts';
import { platformOf as pageOf, type Platform } from './match-keys.ts';

export { ariaKeys };

/** Whether keys are written with a Mac's signs. */
export type KeyPlatform = 'mac' | 'other';

/** The tiles of a key combination as `platform` writes them: ["⇧", "⌘", "Z"] or ["Ctrl", "Shift", "Z"]. None for a key
 *  with no form there: nobody can press it, so a menu and a tooltip do not write it. (KeyHint, asked for it, does.) */
export function keyTiles(keys: string, platform: KeyPlatform, other?: string): readonly string[] {
  return platform === 'mac' || other !== undefined || hasOtherForm(keys) ? formatKeys(keys, platform, other) : [];
}

/** The keys as one line of text: "⇧ ⌘ Z" or "Ctrl+Shift+Z". */
export function writeKeys(keys: string, platform: KeyPlatform): string {
  return keyTiles(keys, platform).join(platform === 'mac' ? ' ' : '+');
}

/** The platform of a document: its <html data-os> when set, else what the browser says. */
export function platformOf(doc: Document | undefined): KeyPlatform {
  if (!doc) return 'mac';
  const os = doc.documentElement.getAttribute('data-os');
  if (os) return os === 'mac' || os === 'ios' ? 'mac' : 'other';
  const nav = doc.defaultView?.navigator;
  return /mac|iphone|ipad|ipod/i.test(nav?.platform || nav?.userAgent || '') ? 'mac' : 'other';
}

const subscribe = (): (() => void) => () => {};
const page = (): Document | undefined => (typeof document === 'undefined' ? undefined : document);

/**
 * The platform keys are written for. A server and the browser's first render both write a Mac's signs, so the markup
 * agrees; the browser's own platform follows at once.
 */
export function useKeyPlatform(): KeyPlatform {
  return useSyncExternalStore(
    subscribe,
    () => platformOf(page()),
    () => 'mac',
  );
}

/** The page's platform by its name (data-os on <html>, else what the browser says); a Mac's on a server and in the
 *  browser's first render. */
export function usePlatform(): Platform {
  return useSyncExternalStore<Platform>(
    subscribe,
    () => pageOf(page()),
    () => 'mac',
  );
}

/** The page's platform where <html> does not name one: known only in a browser. Undefined where it does, and before. */
export function useUnmarkedPlatform(): Platform | undefined {
  return useSyncExternalStore<Platform | undefined>(
    subscribe,
    () => (page()?.documentElement.hasAttribute('data-os') ? undefined : pageOf(page())),
    () => undefined,
  );
}
