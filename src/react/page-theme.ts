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

/** Whether a colour, as `getComputedStyle` writes it, is nearer to white than to black. */
export function isLight(colour: string): boolean {
  const [, kind = '', list = ''] = /^(\w+)\((?:[a-z][\w-]* )?(.+)\)$/.exec(colour) ?? [];
  const [a = 0, b = 0, c = 0] = list.split(/[\s,/]+/).map(parseFloat);
  if (kind.startsWith('ok')) return a > 0.6;
  if (kind.startsWith('l')) return a > 54;
  return 0.2126 * a + 0.7152 * b + 0.0722 * c > (kind === 'color' ? 0.5 : 127.5);
}

/** Where the words stand that tell of the page. */
function placeOf(): Element {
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
      if ((one as CSSTransition).transitionProperty !== 'color') continue;
      moves = true;
      one.finished.then(soon, soon);
    }
  if (moves) return undefined;
  // Which words are ours is seen while the page is not marked: no page has the light theme's ink by chance, and many a white.
  if (!speaks || !root.hasAttribute(MARK)) {
    root.removeAttribute(MARK);
    const ink = getComputedStyle(root).getPropertyValue('--pu-ink-rgb').trim();
    speaks = place!;
    while (speaks.parentElement && getComputedStyle(speaks).color.match(/[\d.]+/g)?.slice(0, 3).join(' ') === ink) speaks = speaks.parentElement;
  }
  return isLight(getComputedStyle(speaks).color);
}

function look(): void {
  const root = document.documentElement;
  const says = root.matches(`${SAID}, .light`);
  const at = says ? document.body : placeOf();
  if (at !== place) {
    place = at;
    speaks = undefined;
    changes!.disconnect();
    for (const element of upFrom(at)) changes!.observe(element, { attributes: true });
    // Another page may have come, and the mark is of the one before.
    root.removeAttribute(MARK);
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
