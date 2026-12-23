'use client';
// The keyboard in a list whose things come and go. What had it leaves (a job is cleared, a message is taken back, a reply
// that was given is a button no more), and it goes to what stands in that place: what is left of the very thing, else the
// next one after it, else the last one before. Never to the top of the page, where a person would begin again.
//
// A thing may leave while the keyboard is in a menu or a dialog opened from it. What closes then asks for the same place
// (`inItsPlace`, focus.ts).
import { useRef, type FocusEvent as ReactFocusEvent, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';
import { focusIsIn, inItsPlace } from './focus.ts';
import { ownEvents, useBrowserLayoutEffect } from './parts.ts';

export type KeyboardPlace = {
  onFocus(event: ReactFocusEvent<HTMLElement>): void;
  onBlur(event: ReactFocusEvent<HTMLElement>): void;
  onPointerDown(event: ReactPointerEvent<HTMLElement>): void;
};

/** An element of the list, by the thing it is in and what stood round that. */
type Spot = { element: Element; key: string; among: readonly string[] };

/**
 * `box` is the element whose children, one for each of `keys` and in their order, are the things; `land` gives what of a
 * thing takes the keyboard, if anything does. The handlers go on the box, or on an element round it.
 */
export function useKeyboardPlace(box: RefObject<HTMLElement | null>, keys: readonly string[], land: (thing: HTMLElement) => HTMLElement | null | undefined): KeyboardPlace {
  /** What has the keyboard now, as far as anybody has heard: an element taken off the page leaves without a word. */
  const has = useRef<Spot | null>(null);
  /** What a menu or a dialog would be opened from: the last thing that had the keyboard, or was pressed. */
  const last = useRef<Spot | null>(null);
  const now = useRef({ keys, land });
  now.current = { keys, land };

  const spotOf = (element: Element): Spot | null => {
    const at = Array.from(box.current?.children ?? []).findIndex((thing) => thing.contains(element));
    const key = now.current.keys[at];
    return key === undefined ? null : { element, key, among: now.current.keys };
  };
  const inPlaceOf = (spot: Spot | null): HTMLElement | null => {
    if (!spot) return null;
    const at = spot.among.indexOf(spot.key);
    for (const key of [...spot.among.slice(at), ...spot.among.slice(0, at).reverse()]) {
      const thing = box.current?.children[now.current.keys.indexOf(key)];
      const to = thing && now.current.land(thing as HTMLElement);
      if (to) return to;
    }
    return null;
  };

  useBrowserLayoutEffect(() => {
    if (box.current) inItsPlace.set(box.current, () => inPlaceOf(last.current));
  }, []);
  useBrowserLayoutEffect(() => {
    for (const spot of [has.current, last.current]) if (spot && keys.includes(spot.key)) spot.among = keys;
    const gone = has.current;
    if (!gone || gone.element.isConnected) return;
    has.current = null;
    if (focusIsIn(gone.element.ownerDocument, null)) inPlaceOf(gone)?.focus({ preventScroll: true });
  });

  return ownEvents({
    onFocus: (event: ReactFocusEvent<HTMLElement>) => {
      has.current = spotOf(event.target);
      last.current = has.current;
    },
    onBlur: () => void (has.current = null),
    onPointerDown: (event: ReactPointerEvent<HTMLElement>) => void (last.current = spotOf(event.target as Element)),
  });
}
