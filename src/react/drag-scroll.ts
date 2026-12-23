'use client';
// What the lists whose rows are carried share (Layers, ListItem): how far a carry near the scroller's top or foot
// scrolls it in a frame. And, for a list that does not scroll by itself, the box round it that does, and a row brought
// into that box's view by scrolling it alone, never the page.

/** The most a carry near the scroller's top or foot scrolls it in a frame (px). */
const SCROLL_MOST = 12;

/** Scrolls `box` one frame's step for a pointer at `clientY` within `edge` px of its top or foot (faster the nearer it
 *  is, and at full speed past it), and says whether it moved. */
export function scrollByEdge(box: HTMLElement, clientY: number, edge: number): boolean {
  const { top, bottom } = box.getBoundingClientRect();
  const fromTop = clientY - top;
  const fromFoot = bottom - clientY;
  let by = 0;
  if (fromTop < edge) by = -SCROLL_MOST * Math.min(1, (edge - fromTop) / edge);
  else if (fromFoot < edge) by = SCROLL_MOST * Math.min(1, (edge - fromFoot) / edge);
  if (by === 0) return false;
  const before = box.scrollTop;
  box.scrollTop = before + by;
  return box.scrollTop !== before;
}

/** The nearest box round an element that holds more than it shows, from top to foot, and can be scrolled by script (a
 *  sheet at half, whose own pull raises it, hides what is past its foot rather than scroll it). Null when only the page
 *  does: the page is never moved for a row. */
export function scrollerRound(element: HTMLElement | null): HTMLElement | null {
  const doc = element?.ownerDocument;
  const view = doc?.defaultView;
  for (let at = element?.parentElement ?? null; at && view && at !== doc.body && at !== doc.documentElement; at = at.parentElement) {
    if (at.scrollHeight > at.clientHeight + 1 && /^(auto|scroll|hidden)$/.test(view.getComputedStyle(at).overflowY)) return at;
  }
  return null;
}

/** Brings `row` whole into the view of `box`, as little as it takes, with `round` px round it for what is drawn there. */
export function showRow(box: HTMLElement | null, row: HTMLElement, round = 0): void {
  if (!box) return;
  const view = box.getBoundingClientRect();
  const at = row.getBoundingClientRect();
  const [top, bottom] = [at.top - round, at.bottom + round];
  if (top < view.top) box.scrollTop -= view.top - top;
  else if (bottom > view.bottom) box.scrollTop += Math.min(bottom - view.bottom, top - view.top);
}
