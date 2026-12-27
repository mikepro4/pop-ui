'use client';
// Where focus goes when a floating part closes. To the element that opened it, when it can still take focus; when it
// cannot (disabled, hidden, inert or gone), to the nearest focusable ancestor of where it was; else into the layer
// that is now on top. Never to the body while a layer is open: a keyboard would lose its place.
import { layersIn, openedFrom } from './layers.ts';

/** What a person can focus by its kind, in groups: links, buttons, fields, then the rest. */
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
  // The rest: text edited in place, a details' own summary, media that shows its controls.
  '[contenteditable]:not([contenteditable="false"])',
  'details > summary:first-of-type',
  'audio[controls]',
  'video[controls]',
].join(', ');

/** Anything else that a tabindex makes focusable. */
const ANY = `${NATIVE}, [tabindex]`;

const CONTROLS = new Set(['button', 'input', 'select', 'textarea']);

/**
 * What holds a document of its own. Once focus is inside one, ⇥ is heard by that document and not by a layer that
 * holds ⇥ inside itself, so it could leave the layer: a frame is never one of the stops listed here.
 */
const FRAMES = new Set(['iframe', 'frame', 'object', 'embed']);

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

type Visible = { checkVisibility?(options?: { visibilityProperty?: boolean }): boolean };

/**
 * Whether it is drawn: not `display: none` (its own or an ancestor's), not `visibility: hidden`, as the computed
 * style says where the environment can tell. An area is drawn when an image that is drawn uses its map.
 */
function drawn(el: Element): boolean {
  if (el.localName === 'area') {
    const name = el.closest('map')?.getAttribute('name');
    if (!name) return false;
    const images = Array.from(el.ownerDocument.querySelectorAll('img[usemap]'));
    return images.some((img) => img.getAttribute('usemap') === `#${name}` && drawn(img));
  }
  const look = el as Element & Visible;
  if (typeof look.checkVisibility === 'function') return look.checkVisibility({ visibilityProperty: true });
  const view = el.ownerDocument.defaultView;
  if (!view?.getComputedStyle) return true;
  if (view.getComputedStyle(el).visibility === 'hidden') return false;
  for (let at: Element | null = el; at; at = at.parentElement) if (view.getComputedStyle(at).display === 'none') return false;
  return true;
}

/** A radio's group: its name within its form, or within its tree when it has no form; none without a name. */
function groupOf(el: Element): string | null {
  if (el.localName !== 'input' || (el as HTMLInputElement).type !== 'radio') return null;
  return (el as HTMLInputElement).name || null;
}

/**
 * Whether an element can take focus from a script, as an opener or the ground around it: a control that is on, or
 * anything with a tabindex (a negative one too).
 */
export function isFocusable(el: Element | null | undefined): el is HTMLElement {
  if (!el || turnedOff(el)) return false;
  return tabindexOf(el) !== null || el.matches(NATIVE);
}

/**
 * The controls of an element that ⇥ reaches, in the order it reaches them: those with a positive tabindex first, by
 * its number, then the rest as they stand in the document. Never one turned off, shut away, not drawn, with a negative
 * tabindex, or a frame; one stop for a group of radios (its checked one, else its first).
 */
export function focusables(root: Element): HTMLElement[] {
  const reached = Array.from(root.querySelectorAll<HTMLElement>(ANY)).filter((el) => {
    if (FRAMES.has(el.localName) || turnedOff(el) || shut(el)) return false;
    const index = tabindexOf(el);
    if (index === null ? !el.matches(NATIVE) : index < 0) return false;
    return drawn(el);
  });
  // The stop of each group of radios, by its name and its form (or its tree, without one).
  const stops = new Map<Node, Map<string, HTMLElement>>();
  for (const el of reached) {
    const name = groupOf(el);
    if (name === null) continue;
    const owner: Node = (el as HTMLInputElement).form ?? el.getRootNode();
    let named = stops.get(owner);
    if (!named) stops.set(owner, (named = new Map()));
    const stop = named.get(name);
    if (!stop || (!(stop as HTMLInputElement).checked && (el as HTMLInputElement).checked)) named.set(name, el);
  }
  const turn = (el: Element): number => {
    const index = tabindexOf(el);
    return index !== null && index > 0 ? index : Number.MAX_SAFE_INTEGER;
  };
  return reached
    .filter((el) => {
      const name = groupOf(el);
      if (name === null) return true;
      return stops.get((el as HTMLInputElement).form ?? el.getRootNode())?.get(name) === el;
    })
    .sort((a, b) => turn(a) - turn(b));
}

/** Moves focus to `el` when it can take it, and says whether it did. */
function take(el: Element | null | undefined): boolean {
  if (!el || !el.isConnected || !('focus' in el)) return false;
  const html = el as HTMLElement;
  if (html.closest('[inert], [hidden]') || (html as HTMLButtonElement).disabled === true) return false;
  html.focus({ preventScroll: true });
  return html.ownerDocument.activeElement === html;
}

/**
 * What has the keyboard as a part opens, for it to go back to; null where nothing has.
 *
 * Safari gives a button no keyboard as it is pressed, unless it has a tabindex of its own (all that the library draws do).
 * What a page's own plain button opens is opened from its `click`, with the keyboard on the page or on what stands round the
 * button: then it is the button whose click is being heard, as it is in every other browser.
 */
export function hadKeyboard(doc: Document): HTMLElement | null {
  const at = doc.activeElement;
  const had = at && at !== doc.body && 'focus' in at ? (at as HTMLElement) : null;
  const heard = doc.defaultView?.event;
  const pressed = heard?.type === 'click' ? (heard.target as Partial<Element> | null)?.closest?.(ANY) : null;
  return isFocusable(pressed) && (!had || had.contains(pressed)) ? pressed : had;
}

/** What to remember of an opener as a part opens: the opener and the elements it sat in. */
export type Opener = { element: HTMLElement | null; around: Element[] };

export function rememberOpener(element: HTMLElement | null): Opener {
  const around: Element[] = [];
  for (let el = element?.parentElement ?? null; el && el !== el.ownerDocument.body; el = el.parentElement) around.push(el);
  return { element, around };
}

/** What a list says of an opener that has left it: the row that has the keyboard in its place. */
export const inItsPlace = new WeakMap<Element, () => HTMLElement | null | undefined>();

let giving = false;
/** Whether the focus that comes now is being given back, and has not been moved there by a person. */
export const isGivenBack = (): boolean => giving;

/** Gives focus back to an opener, or to the best place near it. */
export function returnFocus(doc: Document, opener: Opener): void {
  giving = true;
  try {
    giveBack(doc, opener);
  } finally {
    giving = false;
  }
}

function giveBack(doc: Document, opener: Opener): void {
  if (take(opener.element)) return;
  for (const el of opener.around) if (el.isConnected && (take(inItsPlace.get(el)?.()) || (isFocusable(el) && take(el)))) return;
  // The surface on top, under any tooltip: that is no place for a keyboard.
  const below = layersIn(doc).findLast(({ surface }) => surface.isConnected)?.surface;
  if (below && (take(focusables(below)[0]) || take(below))) return;
}

/**
 * Leaves what has the focus inside a surface, as a press elsewhere in a page does, before that press takes the surface
 * away: a field hears that it is left while it is still there, and keeps what was typed. (Taken away with the focus in
 * it, it would hear nothing, and typing cut short is taken back.) The focus may be in something opened from inside the
 * surface, which goes with it: a sheet's field, or the menu of a text, which waits meanwhile and hears that the focus
 * has gone elsewhere.
 *
 * It is left for nothing, as such a press leaves it, and then the surface itself takes the focus: where it goes as the
 * surface closes is decided as ever, and an application that keeps the surface open keeps the keyboard in it.
 */
export function leaveFocus(surface: HTMLElement | null | undefined): void {
  const focused = surface?.ownerDocument.activeElement as HTMLElement | null | undefined;
  if (!surface || !focused || focused === surface || !openedFrom(surface, focused)) return;
  focused.blur();
  surface.focus({ preventScroll: true });
}

/** ⇥ pressed inside `root`, a modal surface: after its last stop comes its first, and before its first its last. */
export function holdTab(event: { key: string; shiftKey: boolean; defaultPrevented: boolean; preventDefault(): void }, root: HTMLElement): void {
  if (event.key !== 'Tab' || event.defaultPrevented) return;
  const stops = focusables(root);
  const at = root.ownerDocument.activeElement;
  const k = stops.findIndex((stop) => stop === at);
  // What has the focus may be no stop itself (the surface, a list's option): then what stands after it, or before it.
  const side = event.shiftKey ? 2 /* DOCUMENT_POSITION_PRECEDING */ : 4; /* DOCUMENT_POSITION_FOLLOWING */
  const more = k < 0 ? Boolean(at && root.contains(at) && stops.some((stop) => at.compareDocumentPosition(stop) & side)) : event.shiftKey ? k > 0 : k < stops.length - 1;
  if (more) return;
  event.preventDefault();
  stops[event.shiftKey ? stops.length - 1 : 0]?.focus();
}

/** Whether focus is in `el`, or was lost with it (on the body or nowhere). */
export function focusIsIn(doc: Document, el: Element | null): boolean {
  const at = doc.activeElement;
  return !at || at === doc.body || !at.isConnected || Boolean(el?.contains(at));
}
