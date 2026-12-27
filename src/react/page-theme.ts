'use client';
// Which theme the page is in, where it does not say. The styles hear `data-theme` on any element and the class `dark`; a page
// whose root has neither is looked at by the parts that stand in it: by its `color-scheme`, and with none by the words round
// them, since a dark page is written in light. A dark one has `data-pu-theme="dark"` put on its root, for the styles alone.
//
// Whose words: those round the first part that stands on the page's own ground. What a region says that has a theme of its
// own, or a button or a link of the page's, it says of itself; and words in our own ink say what our styles are in, so what is
// round those is looked at.
//
// It is looked at before the first part is seen, and again as anything changes that this one stands in, as the system turns
// dark or light, and as other parts come and go: once for the whole page however many ask, and for as long as one is there. A
// page that says its theme has only its two elements watched: nobody asks the system there.
import { useBrowserLayoutEffect } from './parts.ts';

const SAID = '[data-theme="dark"], [data-theme="light"], .dark';
const MARK = 'data-pu-theme';
const PARTS = ':is([class^="pu-"], [class*=" pu-"]):not(.pu-icon, [class*="pu-type-"])';
const system = (): MediaQueryList | undefined => window.matchMedia?.('(prefers-color-scheme: dark)');

let heard: MediaQueryList | undefined;
function hear(query?: MediaQueryList): void {
  heard?.removeEventListener?.('change', soon);
  heard = query;
  heard?.addEventListener?.('change', soon);
}

/** How light a colour is, as `getComputedStyle` writes it: from 0 to 1, 0.5 as near to white as to black. */
function lightness(colour: string): number {
  const [, kind = '', list = ''] = /^(\w+)\((?:[a-z][\w-]* )?(.+)\)$/.exec(colour) ?? [];
  const [a = 0, b = 0, c = 0] = list.split(/[\s,/]+/).map(parseFloat);
  if (kind.startsWith('ok')) return a - 0.1;
  if (kind.startsWith('l')) return a / 100 - 0.04;
  return (0.2126 * a + 0.7152 * b + 0.0722 * c) / (kind === 'color' ? 1 : 255);
}
export const isLight = (colour: string): boolean => lightness(colour) > 0.5;

/** Where the words stand that tell of the page. */
function placeOf(): Element {
  // (Said on the body, it is said for every part: none need be asked.)
  if (document.body.matches(SAID)) return document.body;
  // (Of parts inside each other the outermost comes first: what stands round it is the page's.)
  for (const { parentElement: at } of document.body.querySelectorAll(PARTS)) if (!at!.closest(`${SAID}, button, a`)) return at!;
  return document.body;
}

/** An element and all it stands in. */
function* upFrom(at: Element | null): Generator<Element> {
  for (; at; at = at.parentElement) yield at;
}

/** The first part's place, and of that and all round it the nearest whose words are the page's own. */
let place: Element | undefined;
let speaks: Element | undefined;
let changes: MutationObserver | undefined;

/** Whether the page is dark. Nothing while its words are changing their colour: they are looked at once they have. (They may be
 *  written in our own roles, and a page marked by what they are on the way would keep them that way for good.) */
function isDark(root: Element): boolean | undefined {
  const { colorScheme: scheme = '' } = getComputedStyle(root);
  if (/light|dark/.test(scheme)) return scheme.includes('dark') && (!scheme.includes('light') || system()?.matches === true);
  let moves = false;
  for (const element of upFrom(place!))
    for (const one of element.getAnimations?.() ?? []) {
      if (!/^(color$|--)/.test((one as CSSTransition).transitionProperty ?? '')) continue;
      moves = true;
      one.finished.then(soon, soon);
    }
  if (moves) return undefined;
  const ours = (at: Element): boolean => words(at) === getComputedStyle(root).getPropertyValue('--pu-ink-rgb').trim();
  // A marked page is looked at with its mark on, which taken off and put back is two style passes of the whole page. Words that
  // are not in the ink in force are the page's own; round any others stands, as a rule, what told before.
  let at = !root.hasAttribute(MARK) ? undefined : !ours(place!) ? place : speaks?.contains(place!) && words(speaks) === told ? speaks : undefined;
  if (!at) {
    root.removeAttribute(MARK);
    at = place!;
    while (at.parentElement && ours(at)) at = at.parentElement;
    // (The outermost of these words is kept: it stays as lists come and go.)
    told = words((speaks = at));
    while (speaks.parentElement && words(speaks.parentElement) === told) speaks = speaks.parentElement;
  }
  const { color } = getComputedStyle(at);
  // A middle grey is written on either: the ground under it tells.
  const ground = Math.abs(lightness(color) - 0.5) < 0.2 ? groundOf(at) : undefined;
  return ground ? !isLight(ground) : isLight(color);
}

/** An element's words, as our ink is written. */
const words = (at: Element): string | undefined => getComputedStyle(at).color.match(/[\d.]+/g)?.slice(0, 3).join(' ');
let told: string | undefined;

/** The nearest ground under an element that is more than half there. */
function groundOf(at: Element): string | undefined {
  for (const element of upFrom(at)) {
    const { backgroundColor: ground } = getComputedStyle(element);
    if (!/^(transparent|rgba\(.*, 0(\.[0-4]\d*)?\)|.*\/ 0(\.[0-4]\d*)?\))$/.test(ground)) return ground;
  }
  return undefined;
}

function look(): void {
  const root = document.documentElement;
  const says = root.matches(`${SAID}, .light`);
  const at = says ? document.body : placeOf();
  if (at !== place) {
    place = at;
    changes!.disconnect();
    for (const element of upFrom(at)) changes!.observe(element, { attributes: true });
  }
  const dark = says ? false : isDark(root);
  if (dark) root.setAttribute(MARK, 'dark');
  else if (dark === false) root.removeAttribute(MARK);
  if (says) hear();
  else if (!heard) hear(system());
}

let parts = 0;
let asked = 0;
function soon(): void {
  if (parts)
    asked ||= requestAnimationFrame(() => {
      asked = 0;
      look();
    });
}

function leave(): void {
  parts -= 1;
  if (parts) return soon();
  changes!.disconnect();
  place = undefined;
  hear();
  cancelAnimationFrame(asked);
  asked = 0;
}
function stand(): () => void {
  parts += 1;
  // What the parts write there themselves, as a drag begins, says nothing of the page.
  changes ??= new MutationObserver((all) => void (all.some((one) => !one.attributeName?.startsWith('data-pu-')) && soon()));
  if (parts > 1) soon();
  else look();
  return leave;
}

/** For every part that draws in the theme's colours. (`useMessages` asks it, so a part with words need not.) */
export const usePageTheme = (): void => useBrowserLayoutEffect(stand, []);
