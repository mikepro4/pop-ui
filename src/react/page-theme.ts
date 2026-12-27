'use client';
// Which theme the page is in, where it does not say. The styles hear `data-theme` on any element and the class `dark`; a page
// whose root has neither is looked at by the parts that stand in it: by its `color-scheme`, and with none by the words round
// them, since a dark page is written in light. A dark one has `data-pu-theme="dark"` put on its root, for the styles alone.
//
// It is looked at before the first part is seen, and again as the root or the body changes, as the system turns dark or
// light, and as other parts come: once for the whole page however many ask, and for as long as one is there. A page that
// says its theme has only its two elements watched: nobody asks the system there.
import { useBrowserLayoutEffect } from './parts.ts';

const SAID = '[data-theme="dark"], [data-theme="light"], .dark';
const MARK = 'data-pu-theme';
const system = (): MediaQueryList | undefined => window.matchMedia?.('(prefers-color-scheme: dark)');

let heard: MediaQueryList | undefined;
function hear(query?: MediaQueryList): void {
  heard?.removeEventListener?.('change', soon);
  heard = query;
  heard?.addEventListener?.('change', soon);
}

/** Whether a colour, as `getComputedStyle` writes it, is nearer to white than to black. */
export function isLight(colour: string): boolean {
  const [, kind = '', list = ''] = /^(\w+)\((?:[a-z][\w-]* )?(.+)\)$/.exec(colour) ?? [];
  const [a = 0, b = 0, c = 0] = list.split(/[\s,/]+/).map(parseFloat);
  if (kind.startsWith('ok')) return a > 0.6;
  if (kind.startsWith('l')) return a > 54;
  return 0.2126 * a + 0.7152 * b + 0.0722 * c > (kind === 'color' ? 0.5 : 127.5);
}

function isDark(root: HTMLElement): boolean {
  const scheme = getComputedStyle(root).colorScheme ?? '';
  if (/light|dark/.test(scheme)) return scheme.includes('dark') && (!scheme.includes('light') || system()?.matches === true);
  // The first in the page is inside no other: what stands round it is the page's own.
  const place = document.querySelector('[class^="pu-"], [class*=" pu-"]')?.parentElement ?? document.body;
  return isLight(getComputedStyle(place).color);
}

function look(): void {
  const root = document.documentElement;
  const says = root.matches(SAID);
  if (!says && isDark(root)) root.setAttribute(MARK, 'dark');
  else root.removeAttribute(MARK);
  if (says) return hear();
  if (!heard) hear(system());
  // Words that change their colour slowly are what they will be only then.
  for (const element of [root, document.body]) for (const one of element.getAnimations?.() ?? []) if ('transitionProperty' in one) one.finished.then(soon, () => {});
}

let asked = 0;
function soon(): void {
  asked ||= requestAnimationFrame(() => {
    asked = 0;
    look();
  });
}

function watch(): () => void {
  // What the parts write there themselves, as a drag begins, says nothing of the page.
  const changes = new MutationObserver((all) => void (all.some((one) => !one.attributeName?.startsWith('data-pu-')) && soon()));
  for (const element of [document.documentElement, document.body]) changes.observe(element, { attributes: true });
  return () => {
    changes.disconnect();
    hear();
    cancelAnimationFrame(asked);
    asked = 0;
  };
}

let parts = 0;
let stop = (): void => {};
function leave(): void {
  parts -= 1;
  if (!parts) stop();
}
function stand(): () => void {
  parts += 1;
  if (parts > 1) soon();
  else {
    look();
    stop = watch();
  }
  return leave;
}

/** For every part that draws in the theme's colours. (`useMessages` asks it, so a part with words need not.) */
export const usePageTheme = (): void => useBrowserLayoutEffect(stand, []);
