'use client';
// The page under a modal surface holds still. What scrolls over it scrolls as ever, by a wheel or by the keys, and stops
// at its ends: a browser hands what is left over, and whatever has nowhere to go, to the page under it, inert or not.
// (A finger's swipe is held by the stylesheets' touch-action.)

const SCROLLS = /^(auto|scroll|overlay)$/;

/** Whether an element can still scroll that way. */
function gives(el: Element, dx: number, dy: number): boolean {
  const look = el.ownerDocument.defaultView?.getComputedStyle(el);
  if (dy && SCROLLS.test(look?.overflowY ?? '') && (dy < 0 ? el.scrollTop > 0 : el.scrollHeight - el.clientHeight - el.scrollTop > 1)) return true;
  // Sideways, whichever way it reads: a strip that scrolls keeps the swipe, at its ends too.
  return dx !== 0 && SCROLLS.test(look?.overflowX ?? '') && el.scrollWidth - el.clientWidth > 1;
}

/** Whether what an event is made on, inside a shadow root too, or something that is in, short of the page, can still scroll that way. */
function takes(event: Event, dx: number, dy: number): boolean {
  for (const el of event.composedPath() as Element[]) {
    if (el.localName === 'body') return false;
    // A shadow root is on the way too, and has no name.
    if (el.localName && gives(el, dx, dy)) return true;
  }
  return false;
}

/** While a modal surface is open in `doc`: a wheel scrolls what is over the page, never the page. Returns the way to stop. */
export function holdWheel(doc: Document): () => void {
  const wheel = (event: WheelEvent): void => {
    // A pinch on a trackpad is a wheel with ⌃: the browser's own zoom.
    if (event.ctrlKey || event.defaultPrevented || !event.cancelable) return;
    if (!takes(event, event.deltaX, event.deltaY)) event.preventDefault();
  };
  doc.addEventListener('wheel', wheel, { passive: false });
  return () => doc.removeEventListener('wheel', wheel);
}

/** Typed in, chosen from or played: each uses every key that scrolls, in its own way. */
const OWN = 'textarea, select, audio[controls], video[controls], [contenteditable]:not([contenteditable="false"])';
/** The inputs that are pressed: to the others such a key is a caret's or a step's. */
const PRESSED = /^(button|checkbox|color|file|image|radio|reset|submit)$/;

/** Whether a key that scrolls does something else in what has the focus. */
function uses(at: Element, key: string): boolean {
  const space = key === ' ';
  if (at.localName === 'input') {
    const { type } = at as HTMLInputElement;
    if (type === 'range') return !space;
    return space || !PRESSED.test(type) || (type === 'radio' && key.startsWith('Arrow'));
  }
  if ((space && at.matches('button, summary')) || at.closest(OWN)) return true;
  // Text typed with no field at all; and what cannot be looked into (a closed shadow root), where there may be one.
  return Boolean((at as { editContext?: unknown }).editContext) || (at.localName.includes('-') && !at.shadowRoot);
}

/** One press of an arrow, as browsers scroll (px), and the share of a box that a page of it is. */
const LINE = 40;
const PAGE = 0.875;

/**
 * A key that scrolls, pressed inside a modal surface: its keydown, and Space's keypress, for a browser scrolls by that one
 * and presses a button from its keydown to its keyup. It is left to what has the focus where that uses it, and to the
 * browser where something round it can scroll. Else the page would: so it is kept from it, and scrolls the first of
 * `boxes` that can go that way.
 */
export function holdScrollKey(event: KeyboardEvent, boxes: readonly (Element | null)[]): void {
  const { key } = event;
  const at = event.composedPath()[0] as Element;
  const arrow = key === 'ArrowDown' || key === 'ArrowUp';
  const scrolls = event.type === 'keypress' ? key === ' ' : arrow || /^(PageDown|PageUp|Home|End)$/.test(key);
  if (event.defaultPrevented || !scrolls || uses(at, key)) return;
  const way = key === 'ArrowDown' || key === 'PageDown' || key === 'End' || (key === ' ' && !event.shiftKey) ? 1 : -1;
  if (takes(event, 0, way)) return;
  event.preventDefault();
  const box = boxes.find((el) => el && gives(el, 0, way));
  // Space on what has a role of its own (a link that is a button) is a press of it, made by the application.
  if (!box || (key === ' ' && at.hasAttribute('role') && !boxes.includes(at))) return;
  const all = key === 'Home' || key === 'End' || (arrow && (event.metaKey || event.ctrlKey));
  box.scrollTop += way * (all ? box.scrollHeight : arrow && !event.altKey ? LINE : box.clientHeight * PAGE);
}
