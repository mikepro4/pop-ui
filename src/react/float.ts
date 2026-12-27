'use client';
// What every floating part does to its own element: take on the scope of the place it was opened from (and keep it,
// should that place change while it is open), measure itself as laid out (not as an opening animation happens to
// scale it), stand where placement says, and hear the window scroll or change size while it is open. Floating parts
// are drawn at the end of the body, outside the region that opened them, so a theme, a density, a direction or a
// language set on that region would otherwise not reach them.
import { COARSE } from './density.ts';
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
  // A region may be dark by its class alone. On the root it reaches everything by itself.
  const dark = from?.closest('[data-theme], .dark:not(html)');
  if (dark && !dark.hasAttribute('data-theme')) scope['data-theme'] = 'dark';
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
 * Carries the scope now, and again whenever a theme (by the class `dark` too), a density, a direction or a language changes
 * anywhere in the document while the part is open (a region turning light under an open menu). Returns the way to stop.
 */
export function followScope(from: () => Element | null | undefined, part: Element): () => void {
  carryScope(from(), part);
  const Observer = part.ownerDocument.defaultView?.MutationObserver;
  if (!Observer) return () => {};
  const watch = new Observer(() => carryScope(from(), part));
  watch.observe(part.ownerDocument.documentElement, { subtree: true, attributes: true, attributeFilter: [...SCOPE, 'class'] });
  return () => watch.disconnect();
}

/** Whether an element reads right to left: its nearest dir, else the computed direction. */
export function isRtl(element: Element | null | undefined): boolean {
  if (!element) return false;
  const dir = element.closest('[dir]')?.getAttribute('dir');
  if (dir === 'rtl' || dir === 'ltr') return dir === 'rtl';
  return element.ownerDocument.defaultView?.getComputedStyle?.(element).direction === 'rtl';
}

/**
 * Scrolls `box` (never the page) by the least that shows an element inside it whole, with so many px clear over and under it.
 * One that is taller than the room there is shown from its start, and left as it stands where its start is in sight.
 * `foot`: how much of the box something stands over at its foot.
 */
export function revealIn(box: HTMLElement, element: HTMLElement, clear = 0, foot = 0): void {
  const b = box.getBoundingClientRect();
  const l = element.getBoundingClientRect();
  const scale = box.offsetHeight > 0 && b.height > 0 ? b.height / box.offsetHeight : 1;
  const over = (b.top - l.top) / scale + clear;
  const under = (l.bottom - b.bottom) / scale + clear + foot;
  const end = b.bottom - foot * scale;
  const tall = l.height > end - b.top;
  if (over > 0 || (tall && l.top >= end)) box.scrollTop -= over;
  else if (!tall && under > 0) box.scrollTop += under;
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

/** What an open part stands at, and what becomes of the part as that goes. */
export type Standing = {
  /** The thing it stands beside, asked anew each time: it may have been drawn again meanwhile. */
  at(): Element | null | undefined;
  /** Where it stands on that thing, when it was opened at a point and not beside the whole of it. */
  point?: { x: number; y: number } | null;
  /** Whether what scrolled is the part itself. */
  own?(scrolled: Element): boolean;
  /** It stands at nothing any more. */
  gone(): void;
  /** The browser has moved the page a little by itself: the part goes along with what it stands at (at a point it stays there). */
  along?(): void;
};

/**
 * What a scroll is to a part that stands beside something: nothing, unless it carried that thing off (or went on inside it,
 * under the part's own point). So a list that keeps to its end and a panel that goes to its top by themselves leave alone
 * what stands elsewhere. Another size of the window always counts.
 *
 * On a touch screen the browser itself moves the page a little, or changes the window's height, as its bar or the keyboard
 * comes and goes. The part stays open then, for as long as what it stands at is in sight, and goes along with it.
 */
export function watchPlace(view: Window | null | undefined, { at, point, own, gone, along = gone }: Standing): () => void {
  if (!view) return () => {};
  const finger = view.matchMedia?.(COARSE).matches;
  const wide = view.innerWidth;
  const stands = (): Edges | null => {
    const el = at();
    return el ? edgesOf(el) : null;
  };
  let stood = stands();
  let frame = 0;
  /** Tells what becomes of the part, if what it stands at has moved. `page`: the browser may have done it by itself. */
  const ask = (moved: boolean, page: boolean | undefined): void => {
    const now = stands();
    if (!moved && stood && now && Math.abs(now.top - stood.top) < 1 && Math.abs(now.left - stood.left) < 1) return;
    stood = now;
    if (page && now && now.bottom > 0 && now.top < view.innerHeight) along();
    else gone();
  };
  const stop = watchViewport(view, (event) => {
    const inner = (event.target as Node).nodeType === 1 ? (event.target as Element) : null;
    if (inner && own?.(inner)) return;
    const sized = event.type === 'resize';
    const page = finger && (sized ? view.innerWidth === wide : !inner);
    ask(sized || Boolean(inner && point && at()?.contains(inner) && holds(edgesOf(inner), point)), page);
    // And once more in the frame: it may stand on something that a script moves along a moment later.
    frame ||= view.requestAnimationFrame(() => {
      frame = 0;
      ask(false, page);
    });
  });
  return () => {
    view.cancelAnimationFrame(frame);
    stop();
  };
}

/**
 * Calls `moved` when a thing has come to stand elsewhere, or is no longer drawn, until the returned function is called. The
 * browser looks: the thing is given a frame that it just fills, and any step out of it is told. So nothing runs while it
 * stands still, and nothing at all where the browser cannot look.
 */
export function watchMove(at: () => Element | null, moved: () => void): () => void {
  let eye: IntersectionObserver | undefined;
  /** `part`: how much of the thing is seen, where something round it cuts it. */
  const frame = (part: number): void => {
    eye?.disconnect();
    const el = at();
    const Observer = el?.ownerDocument.defaultView?.IntersectionObserver;
    if (!el || !Observer) return;
    const { clientWidth, clientHeight } = el.ownerDocument.documentElement;
    const stood = edgesOf(el);
    const rooms = [stood.top, clientWidth - stood.right, clientHeight - stood.bottom, stood.left];
    eye = new Observer(
      ([seen]) => {
        const now = edgesOf(el);
        if (Math.abs(now.top - stood.top) >= 1 || Math.abs(now.left - stood.left) >= 1) {
          moved();
          frame(1);
        } else if (seen && seen.intersectionRatio < part) frame(seen.intersectionRatio);
      },
      { root: el.ownerDocument, rootMargin: rooms.map((room) => `${-Math.floor(room)}px`).join(' '), threshold: part },
    );
    eye.observe(el);
  };
  frame(1);
  return () => eye?.disconnect();
}

const holds = (edges: Edges, { x, y }: { x: number; y: number }): boolean => x >= edges.left && x <= edges.right && y >= edges.top && y <= edges.bottom;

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
