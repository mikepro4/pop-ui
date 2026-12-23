'use client';
// The page under a modal surface holds still. What scrolls over it scrolls as ever, by a wheel or by the keys, and stops
// at its ends: a browser hands what is left over, and whatever has nowhere to go, to the page under it, inert or not.
// (A finger's swipe is held by the stylesheets' touch-action.)

const SCROLLS = /^(auto|scroll|overlay)$/;

/** Whether `from`, or something it stands in below `stop`, can still scroll that way. */
function takes(from: Element | null, stop: Element | null, dx: number, dy: number): boolean {
  for (let el = from; el && el !== stop; el = el.parentElement) {
    const look = el.ownerDocument.defaultView?.getComputedStyle(el);
    if (dy && SCROLLS.test(look?.overflowY ?? '') && (dy < 0 ? el.scrollTop > 0 : el.scrollHeight - el.clientHeight - el.scrollTop > 1)) return true;
    // Sideways, whichever way it reads: a strip that scrolls keeps the swipe, at its ends too.
    if (dx && SCROLLS.test(look?.overflowX ?? '') && el.scrollWidth - el.clientWidth > 1) return true;
  }
  return false;
}

/** While a modal surface is open in `doc`: a wheel scrolls what is over the page, never the page. Returns the way to stop. */
export function holdWheel(doc: Document): () => void {
  const wheel = (event: WheelEvent): void => {
    // A pinch on a trackpad is a wheel with ⌃: the browser's own zoom.
    if (event.ctrlKey || event.defaultPrevented || !event.cancelable) return;
    if (!takes(event.target as Element | null, doc.body, event.deltaX, event.deltaY)) event.preventDefault();
  };
  doc.addEventListener('wheel', wheel, { passive: false });
  return () => doc.removeEventListener('wheel', wheel);
}

/** What uses the keys that scroll itself. */
const OWN = 'input, textarea, select, audio, video, [contenteditable]:not([contenteditable="false"])';
/** One press of an arrow, as browsers scroll (px), and the share of a box that a page of it is. */
const LINE = 40;
const PAGE = 0.875;

/**
 * A key that scrolls, pressed inside a modal surface: the browser's where something round what has the focus can take
 * it. Else the page would, so it is kept from it and scrolls the first of `boxes` that can go that way.
 */
export function holdScrollKey(
  event: { key: string; shiftKey: boolean; altKey: boolean; ctrlKey: boolean; metaKey: boolean; defaultPrevented: boolean; target: EventTarget | null; preventDefault(): void },
  boxes: readonly (Element | null)[],
): void {
  const { key } = event;
  const at = event.target as Element;
  const arrow = key === 'ArrowDown' || key === 'ArrowUp';
  if (event.defaultPrevented || (!arrow && !/^( |PageDown|PageUp|Home|End)$/.test(key)) || at.closest(OWN)) return;
  const way = key === 'ArrowDown' || key === 'PageDown' || key === 'End' || (key === ' ' && !event.shiftKey) ? 1 : -1;
  if (takes(at, at.ownerDocument.body, 0, way)) return;
  event.preventDefault();
  const box = boxes.find((el) => el && takes(el, el.parentElement, 0, way));
  if (!box) return;
  const all = key === 'Home' || key === 'End' || (arrow && (event.metaKey || event.ctrlKey));
  box.scrollTop += way * (all ? box.scrollHeight : arrow && !event.altKey ? LINE : box.clientHeight * PAGE);
}
