'use client';
// The small formatter that writes keys as the platform writes them. Keys are given once, in a Mac's order and signs,
// separated by spaces ("⇧ ⌘ Z"); a Mac or an iPad shows them so, and every other system gets its own words in its
// own order ("Ctrl Shift Z"). The same formatter makes aria-keyshortcuts ("Meta+Shift+Z", "Control+Shift+Z").
// Carried before its release: KeyHint is exported in 0.2; menus and tooltips use the formatter from 0.1.
import { useSyncExternalStore } from 'react';

/** Whether keys are written with a Mac's signs. */
export type KeyPlatform = 'mac' | 'other';

const MODIFIERS: Readonly<Record<string, { word: string; aria: string; order: number }>> = {
  '⌃': { word: 'Ctrl', aria: 'Control', order: 0 },
  '⌥': { word: 'Alt', aria: 'Alt', order: 1 },
  '⇧': { word: 'Shift', aria: 'Shift', order: 2 },
  '⌘': { word: 'Ctrl', aria: 'Meta', order: 3 },
};

const WORD_ORDER = ['Ctrl', 'Alt', 'Shift'];
const ARIA_ORDER = ['Control', 'Alt', 'Shift'];

const NAMED: Readonly<Record<string, { word: string; aria: string }>> = {
  '⌫': { word: 'Backspace', aria: 'Backspace' },
  '⌦': { word: 'Delete', aria: 'Delete' },
  '↵': { word: 'Enter', aria: 'Enter' },
  '⏎': { word: 'Enter', aria: 'Enter' },
  '⎋': { word: 'Esc', aria: 'Escape' },
  Esc: { word: 'Esc', aria: 'Escape' },
  '⇥': { word: 'Tab', aria: 'Tab' },
  Space: { word: 'Space', aria: 'Space' },
  '←': { word: '←', aria: 'ArrowLeft' },
  '→': { word: '→', aria: 'ArrowRight' },
  '↑': { word: '↑', aria: 'ArrowUp' },
  '↓': { word: '↓', aria: 'ArrowDown' },
  PgUp: { word: 'PgUp', aria: 'PageUp' },
  PgDn: { word: 'PgDn', aria: 'PageDown' },
};

/** The tiles of a key combination as `platform` writes them: ["⇧", "⌘", "Z"] or ["Ctrl", "Shift", "Z"]. */
export function keyTiles(keys: string, platform: KeyPlatform): string[] {
  const parts = keys.trim().split(/\s+/).filter(Boolean);
  if (platform === 'mac') return parts;
  const rest = parts.filter((p) => !(p in MODIFIERS)).map((p) => NAMED[p]?.word ?? p);
  // ⌃ and ⌘ both become Ctrl elsewhere: written once, first.
  const words = [...new Set(parts.filter((p) => p in MODIFIERS).map((m) => MODIFIERS[m]?.word ?? m))].sort((a, b) => WORD_ORDER.indexOf(a) - WORD_ORDER.indexOf(b));
  return [...words, ...rest];
}

/** The keys as one line of text: "⇧ ⌘ Z" or "Ctrl Shift Z". */
export function writeKeys(keys: string, platform: KeyPlatform): string {
  return keyTiles(keys, platform).join(platform === 'mac' ? ' ' : '+');
}

/** The value of aria-keyshortcuts for `keys` on `platform`. */
export function ariaKeys(keys: string, platform: KeyPlatform): string {
  const parts = keys.trim().split(/\s+/).filter(Boolean);
  const mods = parts.filter((p) => p in MODIFIERS).sort((a, b) => (MODIFIERS[a]?.order ?? 0) - (MODIFIERS[b]?.order ?? 0));
  let names = mods.map((m) => (m === '⌘' && platform !== 'mac' ? 'Control' : (MODIFIERS[m]?.aria ?? m)));
  if (platform !== 'mac') names = names.sort((a, b) => ARIA_ORDER.indexOf(a) - ARIA_ORDER.indexOf(b));
  const rest = parts.filter((p) => !(p in MODIFIERS)).map((p) => NAMED[p]?.aria ?? p);
  return [...new Set(names), ...rest].join('+');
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

/**
 * The platform keys are written for. A server and the browser's first render both write a Mac's signs, so the markup
 * agrees; the browser's own platform follows at once.
 */
export function useKeyPlatform(): KeyPlatform {
  return useSyncExternalStore(
    subscribe,
    () => platformOf(typeof document === 'undefined' ? undefined : document),
    () => 'mac',
  );
}
