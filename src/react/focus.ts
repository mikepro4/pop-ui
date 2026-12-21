'use client';
// Where focus goes when a floating part closes. To the element that opened it, when it can still take focus; when it
// cannot (disabled, hidden, inert or gone), to the nearest focusable ancestor of where it was; else into the layer
// that is now on top. Never to the body while a layer is open: a keyboard would lose its place.
import { topSurface } from './layers.ts';

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"]), [contenteditable]:not([contenteditable="false"])';

/** Whether an element can take focus: a control, or anything with a tabindex. */
export function isFocusable(el: Element | null | undefined): el is HTMLElement {
  return Boolean(el && (el.hasAttribute('tabindex') || el.matches(FOCUSABLE)));
}

/** The controls of an element that ⇥ reaches, in order. */
export function focusables(root: Element): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => !el.closest('[inert]') && !el.closest('[hidden]'));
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
