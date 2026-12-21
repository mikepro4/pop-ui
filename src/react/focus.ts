'use client';
// Where focus goes when a floating part closes. To the element that opened it, when it can still take focus; when it
// cannot (disabled, hidden, inert or gone), to the nearest focusable ancestor of where it was; else into the layer
// that is now on top. Never to the body while a layer is open: a keyboard would lose its place.
import { topSurface } from './layers.ts';

/** What a person can focus by its kind, in groups: where it goes, what it does, what is typed or chosen, the rest. */
const NATIVE = [
  // Links.
  'a[href]',
  'area[href]',
  // Buttons.
  'button',
  // Fields.
  'input:not([type="hidden"])',
  'select',
  'textarea',
  // The rest: text edited in place, a details' own summary, a frame, media that shows its controls.
  '[contenteditable]:not([contenteditable="false"])',
  'details > summary:first-of-type',
  'iframe',
  'audio[controls]',
  'video[controls]',
].join(', ');

/** Anything else that a tabindex makes focusable. */
const ANY = `${NATIVE}, [tabindex]`;

const CONTROLS = new Set(['button', 'input', 'select', 'textarea']);

/** A tabindex as the browser reads it: a whole number, or null when there is none or it is not one. */
function tabindexOf(el: Element): number | null {
  const raw = el.getAttribute('tabindex');
  if (raw === null || !/^\s*[+-]?\d+/.test(raw)) return null;
  return Number.parseInt(raw, 10);
}

/** A control turned off by its own disabled, or by a disabled fieldset around it (outside that fieldset's legend). */
function turnedOff(el: Element): boolean {
  if (!CONTROLS.has(el.localName)) return false;
  if (el.hasAttribute('disabled')) return true;
  for (let set = el.parentElement?.closest('fieldset[disabled]'); set; set = set.parentElement?.closest('fieldset[disabled]')) {
    const legend = Array.from(set.children).find((child) => child.localName === 'legend');
    if (!legend?.contains(el)) return true;
  }
  return false;
}

/** Shut away from a person: hidden, inert, or inside either, or folded in a closed details (its summary aside). */
function shut(el: Element): boolean {
  if (el.closest('[hidden], [inert]')) return true;
  for (let fold = el.parentElement?.closest('details:not([open])'); fold; fold = fold.parentElement?.closest('details:not([open])')) {
    const summary = Array.from(fold.children).find((child) => child.localName === 'summary');
    if (!summary?.contains(el)) return true;
  }
  return false;
}

/** Whether an element can take focus at all (⇥ or a script): a control that is on, or anything with a tabindex. */
export function isFocusable(el: Element | null | undefined): el is HTMLElement {
  if (!el || turnedOff(el)) return false;
  return tabindexOf(el) !== null || el.matches(NATIVE);
}

/**
 * The controls of an element that ⇥ reaches, in the order it reaches them: those with a positive tabindex first, by
 * its number, then the rest as they stand in the document. Never one turned off, shut away or with a negative tabindex.
 */
export function focusables(root: Element): HTMLElement[] {
  const reached = Array.from(root.querySelectorAll<HTMLElement>(ANY)).filter((el) => {
    if (turnedOff(el) || shut(el)) return false;
    const index = tabindexOf(el);
    return index === null ? el.matches(NATIVE) : index >= 0;
  });
  const turn = (el: Element): number => {
    const index = tabindexOf(el);
    return index !== null && index > 0 ? index : Number.MAX_SAFE_INTEGER;
  };
  return reached.sort((a, b) => turn(a) - turn(b));
}

/** Moves focus to `el` when it can take it, and says whether it did. */
function take(el: Element | null | undefined): boolean {
  if (!el || !el.isConnected || !('focus' in el)) return false;
  const html = el as HTMLElement;
  if (html.closest('[inert], [hidden]') || (html as HTMLButtonElement).disabled === true) return false;
  html.focus({ preventScroll: true });
  return html.ownerDocument.activeElement === html;
}

/** What to remember of an opener as a part opens: the opener and the elements it sat in. */
export type Opener = { element: HTMLElement | null; around: Element[] };

export function rememberOpener(element: HTMLElement | null): Opener {
  const around: Element[] = [];
  for (let el = element?.parentElement ?? null; el && el !== el.ownerDocument.body; el = el.parentElement) around.push(el);
  return { element, around };
}

/** Gives focus back to an opener, or to the best place near it. */
export function returnFocus(doc: Document, opener: Opener): void {
  if (take(opener.element)) return;
  for (const el of opener.around) if (el.isConnected && isFocusable(el) && take(el)) return;
  const below = topSurface(doc);
  if (below && (take(focusables(below)[0]) || take(below))) return;
}

/** Whether focus is in `el`, or was lost with it (on the body or nowhere). */
export function focusIsIn(doc: Document, el: Element | null): boolean {
  const at = doc.activeElement;
  return !at || at === doc.body || !at.isConnected || Boolean(el?.contains(at));
}
