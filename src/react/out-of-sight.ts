'use client';
// What stands hidden on the page (the rail of a panel that is open, the panel of one that is folded) is drawn after what
// is seen: once the page has been painted, a little at a time, and the next act comes before it. It is not held still:
// its effects, its keys and whatever it has put out on the page hear of everything, a moment later. (So a key that comes
// before that is heard by the last drawing's handler: it counts on from the state, not from what it was drawn with.)
import { useCallback, useDeferredValue, useState } from 'react';

export type OutOfSight<T> = {
  /** What to draw it from now. */
  drawn: T;
  /** Its element's, heard from what stands elsewhere on the page too (React passes an event up the tree that holds it). */
  onFocus(): void;
  onBlur(): void;
};

/** What a part is drawn from: the newest at once while it is seen, and in the drawing that hides or shows it; while it is
 *  hidden, the newest once the page has been painted. */
export function useOutOfSight<T>(given: T, hidden: boolean): OutOfSight<T> {
  // A dialog or a popover of its own may stay on the page while it is hidden. What has the keyboard is drawn with the act:
  // a field that is drawn a moment after its letters loses them.
  const [typed, setTyped] = useState(false);
  const later = hidden && !typed;
  const late = useDeferredValue(later ? given : null);
  return { drawn: (later ? late : null) ?? given, onFocus: useCallback(() => setTyped(true), []), onBlur: useCallback(() => setTyped(false), []) };
}
