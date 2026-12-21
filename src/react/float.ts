'use client';
// What every floating part does to its own element: take on the scope of the place it was opened from, measure
// itself as laid out (not as an opening animation happens to scale it), stand where placement says, and hear the
// window scroll or change size while it is open. Floating parts are drawn at the end of the body, outside the
// region that opened them, so a theme, a density, a direction or a language set on that region would otherwise not
// reach them.
import { placeBeside, type Edges, type Request, type Spot } from './place.ts';

/** The attributes a region sets for everything inside it, carried onto a floating part. */
const SCOPE = ['data-theme', 'data-density', 'dir', 'lang'] as const;

/** Gives `part` the nearest theme, density, direction and language in force at `from`. */
export function carryScope(from: Element | null | undefined, part: Element): void {
  for (const name of SCOPE) {
    const value = from?.closest(`[${name}]`)?.getAttribute(name) ?? null;
    if (value === null) part.removeAttribute(name);
    else if (part.getAttribute(name) !== value) part.setAttribute(name, value);
  }
}

/** Whether an element reads right to left: its nearest dir, else the computed direction. */
export function isRtl(element: Element | null | undefined): boolean {
  if (!element) return false;
  const dir = element.closest('[dir]')?.getAttribute('dir');
  if (dir === 'rtl' || dir === 'ltr') return dir === 'rtl';
  return element.ownerDocument.defaultView?.getComputedStyle?.(element).direction === 'rtl';
}

/** An element's edges in the window. */
export function edgesOf(element: Element): Edges {
  const r = element.getBoundingClientRect();
  return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
}

/**
 * Measures `part` as laid out, places it beside `anchor` and writes the result to it: its corner, its side, a height
 * it may not pass (when `hold` is set) and data-placed, which shows it.
 */
export function standBeside(part: HTMLElement, anchor: Edges, ask: Omit<Request, 'anchor' | 'width' | 'height' | 'viewport'>, hold = false): Spot {
  const view = part.ownerDocument.defaultView;
  if (hold) part.style.maxHeight = '';
  const spot = placeBeside({
    ...ask,
    anchor,
    width: part.offsetWidth,
    height: part.offsetHeight,
    viewport: { width: view?.innerWidth ?? 0, height: view?.innerHeight ?? 0 },
    rtl: ask.rtl ?? isRtl(part),
  });
  part.style.left = `${spot.x}px`;
  part.style.top = `${spot.y}px`;
  if (hold && spot.maxHeight > 0 && part.offsetHeight > spot.maxHeight) part.style.maxHeight = `${spot.maxHeight}px`;
  part.setAttribute('data-side', spot.side);
  part.setAttribute('data-placed', '');
  return spot;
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
