'use client';
// A press that has the page drawn again as it begins, and what its click lands on.
//
// What a Dial goes on with is kept as a finger lands on anything else (dial.ts), and a page may draw something for that:
// Undo at the head of a line of tools, a bar that says "Not saved". What was pressed then stands elsewhere before the
// finger has lifted, and a browser gives a tap's click to whatever is under the finger by then: a neighbour, which nobody
// pressed. (A mouse's goes to what holds both its ends, never to a neighbour.) So that click is stopped, unless what is
// there is still what was pressed:
//
// - the same control (a label's, for its label) or the same row, wherever in it the finger now is;
// - or, drawn anew, a thing with the same words in the same place;
// - or, where there is no control, neither then nor now, something that has hardly moved.
//
// It is for that one click alone, by the lift guard's rules (lift-guard.ts).
import { swallowNextClick } from './hold.ts';
import { pressedAt } from './menu-host.ts';

/** How far a thing may move and still be in its place (px on the screen): as far as a finger's tap may stray. */
const STRAY = 16;

/** What stands at a point of the window, inside a shadow root too; null where that is not known. */
function standsAt(view: Window, x: number, y: number): Element | null {
  let at: Element | null = view.document.elementFromPoint?.(x, y) ?? null;
  for (;;) {
    const inner: Element | null = at?.shadowRoot?.elementFromPoint?.(x, y) ?? null;
    if (!inner || inner === at) return at;
    at = inner;
  }
}

const wordsOf = (el: Element): string => `${el.getAttribute('aria-label') ?? ''} ${el.textContent ?? ''}`.trim();

/** A finger (or a pen) has landed, and the page is about to be drawn again by that: call it before it is. */
export function stopMovedClick(view: Window, press: PointerEvent): void {
  const on = press.composedPath()[0] as Element;
  if ((press.pointerType !== 'touch' && press.pointerType !== 'pen') || !on.closest) return;
  const control = pressedAt(on);
  const pressed = control ?? on;
  const place = pressed.getBoundingClientRect();
  const { clientX: x, clientY: y } = press;
  const under = standsAt(view, x, y);
  // A finger just beside a thing is given to it by the browser, which alone knows where in it the click will come: its corners
  // may be round, or a link run on into the next line. Then each event says itself what it is on. (A touch's end says what it
  // began on, so the lift goes on, and the mousedown and the click made of it are held.)
  const beside = under !== null && under !== on;
  const moved = (event: Event): boolean => {
    const there = beside ? (event.composedPath()[0] as Element) : standsAt(view, x, y);
    if (!there) return false;
    const other = pressedAt(there);
    const now = other ?? there;
    if (now === pressed) return false;
    const anew = !pressed.isConnected;
    if (!anew && (control || other)) return true;
    const { left, top } = (anew ? now : pressed).getBoundingClientRect();
    if (Math.hypot(left - place.left, top - place.top) > STRAY) return true;
    // What has left the page still has its words.
    return anew && (!wordsOf(now) || wordsOf(now) !== wordsOf(pressed));
  };
  swallowNextClick(view, press.pointerId, { when: moved, on });
}
