'use client';
// Where the keyboard goes back to when a surface over the page closes: to what had it or, with that gone (a row its
// question deleted, a popover that closed with the press), to the nearest thing left that can take it. What stood round
// it is read as the surface opens, while all of it is still there.
import { focusables, inItsPlace, isFocusable, rememberOpener, returnFocus } from './focus.ts';
import { openedBy } from './layers.ts';
import { typedFieldAt } from './menu-host.ts';
import { openers } from './sheet.ts';

/** What had the keyboard or held that, and what stood on either side of it. */
type Place = { at: Element; after: Element | null; before: Element | null };
/** The nearest first: what had it, what held that, and so on out; then the same from what opened the layer it stood in. */
export type WayBack = readonly Place[];

const ways = new WeakMap<Element, WayBack>();

/** What a surface keeps of its way, by its element: what opens another over it goes back along both. */
export function keepWay(surface: Element, way: WayBack): void {
  ways.set(surface, way);
}

/** The way back to `had`, what has the keyboard as a surface opens (null for none). */
export function wayBack(had: Element | null): WayBack {
  const way: Place[] = [];
  let at = had;
  // Through the layers it stands in (a popover in a sheet over a dialog), each passed once.
  for (let n = 0; at && n < 8; n += 1) {
    const { body } = at.ownerDocument;
    for (let el: Element | null = at; el && el !== body; el = el.parentElement) {
      // What stands beside a whole tree in the body has nothing to do with it.
      const top = el.parentElement === body;
      way.push({ at: el, after: top ? null : el.nextElementSibling, before: top ? null : el.previousElementSibling });
    }
    const dialog = at.closest('[data-pu-dialog]');
    const further = dialog && ways.get(dialog);
    if (further) return [...way, ...further];
    const sheet = at.closest('.pu-sheet');
    at = (sheet && openers.get(sheet)?.element) ?? openedBy(at);
  }
  return way;
}

/** Whether `el` took the focus. */
export function take(el: Element | null | undefined): boolean {
  if (!isFocusable(el) || !el.isConnected || el.closest('[inert], [hidden]')) return false;
  el.focus({ preventScroll: true });
  return el.ownerDocument.activeElement === el;
}

/** What stands in `other` where `mine` stands in `row`. */
function across(mine: Element, row: Element, other: Element): Element | null | undefined {
  if (mine === row) return other;
  const holds = mine.parentElement;
  return holds && across(holds, row, other)?.children[Array.from(holds.children).indexOf(mine)];
}

/** The first control in `el`. Never one that is typed in: a phone's keyboard would come up with nobody asking. */
const firstIn = (el: Element): boolean => el.isConnected && take(focusables(el).find((stop) => !typedFieldAt(stop)));

/** Gives the keyboard back along `way`, or to the surface on top when nothing of it is left. */
export function goBack(doc: Document, way: WayBack): void {
  const mine = way[0]?.at;
  if (!mine) return returnFocus(doc, rememberOpener(null));
  if (take(mine)) return;
  // A list it has left says which of its items has the keyboard in its place.
  for (const { at } of way) if (at.isConnected && take(inItsPlace.get(at)?.())) return;
  const beside = (el: Element, at: Element): boolean => {
    // The same control of the row beside comes first: "Delete", pressed and answered, is under the keyboard again.
    const twin = across(mine, at, el);
    return (twin?.localName === mine.localName && take(twin)) || (!typedFieldAt(el) && take(el)) || firstIn(el);
  };
  for (const { at, after, before } of way) {
    if (at !== mine && (take(at) || (at.parentElement !== doc.body && firstIn(at)))) return;
    for (let el = after; el; el = el.nextElementSibling) if (beside(el, at)) return;
    for (let el = before; el; el = el.previousElementSibling) if (beside(el, at)) return;
  }
  returnFocus(doc, rememberOpener(null));
}
