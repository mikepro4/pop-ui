'use client';
// What every floating part does to its own element: take on the scope of the place it was opened from (and keep it,
// should that place change while it is open), measure itself as laid out (not as an opening animation happens to
// scale it), stand where placement says, and hear the window scroll or change size while it is open. Floating parts
// are drawn at the end of the body, outside the region that opened them, so a theme, a density, a direction or a
// language set on that region would otherwise not reach them.
import { placeBeside, type Edges, type Placement, type Request } from './place.ts';

/** The attributes a region sets for everything inside it, carried onto a floating part. */
const SCOPE = ['data-theme', 'data-density', 'dir', 'lang'] as const;

/** The nearest theme, density, direction and language in force at `from`, by their attributes. A part of many elements is
 *  drawn with them from the start: given them once it stands, all of it is styled a second time. */
export function scopeAt(from: Element | null | undefined): Record<string, string> {
  const scope: Record<string, string> = {};
  for (const name of SCOPE) {
    const value = from?.closest(`[${name}]`)?.getAttribute(name);
    if (value != null) scope[name] = value;
  }
  return scope;
}

/** Gives `part` the nearest theme, density, direction and language in force at `from`. */
export function carryScope(from: Element | null | undefined, part: Element): void {
  const scope = scopeAt(from);
  for (const name of SCOPE) {
    const value = scope[name];
    if (value === undefined) {
      if (part.hasAttribute(name)) part.removeAttribute(name);
    } else if (part.getAttribute(name) !== value) part.setAttribute(name, value);
  }
}

/**
 * Carries the scope now, and again whenever a theme, a density, a direction or a language changes anywhere in the
 * document while the part is open (a region turning light under an open menu). Returns the way to stop.
 */
export function followScope(from: () => Element | null | undefined, part: Element): () => void {
  carryScope(from(), part);
  const Observer = part.ownerDocument.defaultView?.MutationObserver;
  if (!Observer) return () => {};
  const watch = new Observer(() => carryScope(from(), part));
  watch.observe(part.ownerDocument.documentElement, { subtree: true, attributes: true, attributeFilter: [...SCOPE] });
  return () => watch.disconnect();
}

/** Whether an element reads right to left: its nearest dir, else the computed direction. */
export function isRtl(element: Element | null | undefined): boolean {
  if (!element) return false;
  const dir = element.closest('[dir]')?.getAttribute('dir');
  if (dir === 'rtl' || dir === 'ltr') return dir === 'rtl';
  return element.ownerDocument.defaultView?.getComputedStyle?.(element).direction === 'rtl';
}

/** Scrolls `box` (never the page) by the least that shows an element inside it whole. */
export function revealIn(box: HTMLElement, element: HTMLElement): void {
  const b = box.getBoundingClientRect();
  const l = element.getBoundingClientRect();
  const scale = box.offsetHeight > 0 && b.height > 0 ? b.height / box.offsetHeight : 1;
  if (l.top < b.top) box.scrollTop -= (b.top - l.top) / scale;
  else if (l.bottom > b.bottom) box.scrollTop += (l.bottom - b.bottom) / scale;
}

/** An element's edges in the window. */
export function edgesOf(element: Element): Edges {
  const r = element.getBoundingClientRect();
  return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
}

/**
 * Measures `part` as laid out, places it beside `anchor` and writes the result to it, in whole pixels: its corner, its
 * side, a height it may not pass (when `hold` is set: a list taller than its room scrolls) and data-placed, which
 * shows it.
 */
export function standBeside(part: HTMLElement, anchor: Edges, ask: Omit<Request, 'anchor' | 'width' | 'height' | 'viewport'>, hold = false): Placement {
  const view = part.ownerDocument.defaultView;
  // Its own height is measured with the held height let go, which scrolls back to the top whatever scrolls inside it:
  // each is put back where keepScroll saw it last, so nothing is read here.
  const scrolled = hold ? Array.from(scrolledIn.get(part) ?? []) : [];
  if (hold) part.style.maxHeight = '';
  const placed = placeBeside({
    ...ask,
    anchor,
    width: part.offsetWidth,
    height: part.offsetHeight,
    viewport: { width: view?.innerWidth ?? 0, height: view?.innerHeight ?? 0 },
    rtl: ask.rtl ?? isRtl(part),
  });
  part.style.left = `${Math.round(placed.box.left)}px`;
  part.style.top = `${Math.round(placed.box.top)}px`;
  if (hold && part.offsetHeight > placed.room) part.style.maxHeight = `${Math.floor(placed.room)}px`;
  for (const [el, [top, left]] of scrolled) {
    el.scrollTop = top;
    el.scrollLeft = left;
  }
  part.setAttribute('data-side', placed.side);
  part.setAttribute('data-placed', '');
  return placed;
}

/** For each open part, what inside it is scrolled, and where: written as it scrolls, read by standBeside. */
const scrolledIn = new WeakMap<Element, Map<Element, readonly [number, number]>>();

/**
 * While a part is open, notes every element inside it (itself too) that a person scrolls, with one listener on the
 * part in the capture phase; a placement then puts exactly those back. Returns the way to stop, which forgets them.
 */
export function keepScroll(part: HTMLElement): () => void {
  const seen = new Map<Element, readonly [number, number]>();
  scrolledIn.set(part, seen);
  const heard = (event: Event): void => {
    const el = event.target;
    if (!(el instanceof Element)) return;
    if (el.scrollTop || el.scrollLeft) seen.set(el, [el.scrollTop, el.scrollLeft]);
    else seen.delete(el);
  };
  part.addEventListener('scroll', heard, true);
  return () => {
    part.removeEventListener('scroll', heard, true);
    scrolledIn.delete(part);
  };
}

/**
 * Hears the window scroll (anything in it, in the capture phase) and change size, until the returned function is
 * called. A floating part calls it only while it is open: none of these listeners stay at rest.
 */
export function watchViewport(view: Window | null | undefined, heard: (event: Event) => void): () => void {
  if (!view) return () => {};
  view.addEventListener('scroll', heard, true);
  view.addEventListener('resize', heard);
  return () => {
    view.removeEventListener('scroll', heard, true);
    view.removeEventListener('resize', heard);
  };
}

/** Calls `changed` when any of the elements changes size, until the returned function is called. */
export function watchSize(elements: readonly (Element | null | undefined)[], changed: () => void): () => void {
  const first = elements.find((el) => el);
  const Observer = first?.ownerDocument.defaultView?.ResizeObserver;
  if (!first || !Observer) return () => {};
  // It also reports each element once as it starts: one more placement, harmless.
  const watch = new Observer(() => changed());
  for (const el of elements) if (el) watch.observe(el);
  return () => watch.disconnect();
}
