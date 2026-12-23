// For the parts' tests only (named *.test-helper.ts, so a published build leaves it out): a press as a browser gives it,
// where something stands and not to that thing by name. What is inert is not hit, a press moves the focus, a mouse's
// click goes to what holds both its ends, a finger's to what stands under it once it is lifted.
import { dom } from './dom.test-helper.ts';
import { fire } from './render.test-helper.ts';
import { isFocusable } from './focus.ts';
import { act } from 'react';

/** What a press where `el` stands hits: not what is inert, but what holds it; `over` it, while that is in the page. */
const hit = (el: Element, over?: Element): Element => {
  let at: Element | null = over?.isConnected ? over : el;
  while (at?.closest('[inert]')) at = at.parentElement;
  return at ?? dom.document.body;
};

/** The focus as a browser moves it for a press on `el`: to the nearest thing round it that takes it, else to nothing. */
const takeFocus = (el: Element): void => {
  const down = new dom.MouseEvent('mousedown', { bubbles: true, cancelable: true });
  fire(el, down);
  let to: Element | null = el;
  while (to && !isFocusable(to)) to = to.parentElement;
  if (!down.defaultPrevented) act(() => (to ? (to as HTMLElement).focus() : (dom.document.activeElement as HTMLElement | null)?.blur()));
};

/** A press where `el` stands, or on what is `over` it there: down at once, and what lifts it. */
export function pressDown(el: Element | null, by: 'mouse' | 'touch', over?: Element): { lift(): void } {
  if (!el) throw new Error('nothing stands there to be pressed');
  const event = (type: string) => new dom.PointerEvent(type, { bubbles: true, cancelable: true, pointerType: by, pointerId: 1, button: 0 });
  const down = hit(el, over);
  fire(down, event('pointerdown'));
  if (by === 'mouse') takeFocus(down);
  return {
    lift: () => {
      let up = hit(el, over);
      fire(up, event('pointerup'));
      if (by === 'touch') {
        // The end of a touch goes to what it began on, in the page still or not. Cancelled, it makes no mouse's events;
        // else they go to what stands there by then.
        const end = new dom.Event('touchend', { bubbles: true, cancelable: true });
        fire(down, end);
        if (end.defaultPrevented) return;
        up = hit(el, over);
        takeFocus(up);
      }
      // What a mouse pressed has left the page: there is no click at all.
      let to: Element | null = by === 'touch' ? up : down;
      while (to && !to.contains(up)) to = to.parentElement;
      if (to) fire(to, new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
    },
  };
}

/** The whole press: down, and up again. */
export const pressWhere = (el: Element | null, by: 'mouse' | 'touch', over?: Element): void => pressDown(el, by, over).lift();
