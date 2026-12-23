'use client';
// A row of things that come and go (chips, lines that wait, suggestions), each with a button or two. When one leaves with
// the keyboard on it, whoever took it out, the keyboard goes to what has taken its place: the next one, else the one
// before it, and to the same button of it; with none left, to where the row says, else to where it came to the row from.
// (keyboard-place.ts is the same for things of any kind, with one place to land on in each and no place outside them.)
//
// Each thing is an element of the row's with a `data-key`, and the row is told the keys as they stand. A menu opened from
// one that has gone meanwhile asks for its place too, as it closes (`inItsPlace` of focus.ts).
import { useRef, type FocusEvent, type RefObject } from 'react';
import { focusIsIn, inItsPlace, rememberOpener, returnFocus, type Opener } from './focus.ts';
import { useBrowserLayoutEffect } from './parts.ts';

export type InPlace = {
  /** Put these on the row. */
  onFocus(event: FocusEvent<HTMLElement>): void;
  onBlur(event: FocusEvent<HTMLElement>): void;
};

export function useInPlace(row: RefObject<HTMLElement | null>, keys: readonly string[], home?: () => HTMLElement | null): InPlace {
  const now = useRef(keys);
  now.current = keys;
  /** What has the keyboard, or had it last, by its key and by which of its buttons, among the keys as they stood. */
  const on = useRef<{ doc: Document; key: string; which: number; order: readonly string[]; here: boolean } | null>(null);
  const before = useRef<Opener | null>(null);

  const thingOf = (at: Element): Element | null => {
    let thing: Element | null = at;
    while (thing && thing.parentElement !== row.current) thing = thing.parentElement;
    return thing?.hasAttribute('data-key') ? thing : null;
  };
  const buttonsOf = (thing: Element | undefined): HTMLElement[] =>
    !thing ? [] : thing.localName === 'button' ? [thing as HTMLElement] : Array.from(thing.querySelectorAll<HTMLElement>('button'));
  const inPlace = (): HTMLElement | null => {
    const was = on.current;
    if (!was) return null;
    const at = was.order.indexOf(was.key);
    const here = (key: string): boolean => now.current.includes(key);
    const key = was.order.slice(at).find(here) ?? was.order.slice(0, at).findLast(here);
    const all = buttonsOf(Array.from(row.current?.children ?? []).find((el) => el.getAttribute('data-key') === key));
    return all[Math.min(was.which, all.length - 1)] ?? null;
  };

  useBrowserLayoutEffect(() => {
    if (row.current) inItsPlace.set(row.current, () => inPlace() ?? home?.());
  });
  useBrowserLayoutEffect(() => {
    const was = on.current;
    if (!was) return;
    if (keys.includes(was.key)) {
      was.order = keys;
      return;
    }
    // Unless it is in a menu of the thing's, or somebody has given it to something else already.
    if (!was.here || !focusIsIn(was.doc, null)) return;
    const next = inPlace();
    on.current = null;
    if (next) next.focus({ preventScroll: true });
    else if (home) home()?.focus({ preventScroll: true });
    else if (before.current) returnFocus(was.doc, before.current);
  }, [keys.join('\n\n')]);

  return {
    onFocus(event) {
      const thing = thingOf(event.target);
      if (!thing) return;
      const from = event.relatedTarget as HTMLElement | null;
      const key = thing.getAttribute('data-key')!;
      // (Come back from its own menu, it has come from nowhere new.)
      const back = before.current && on.current?.key === key && !on.current.here;
      if (from && !back && !row.current?.contains(from)) before.current = rememberOpener(from);
      on.current = { doc: thing.ownerDocument, key, which: Math.max(0, buttonsOf(thing).indexOf(event.target as HTMLElement)), order: now.current, here: true };
    },
    onBlur(event) {
      // Gone elsewhere. (Nowhere: the window has lost it, or the thing has gone.)
      if (event.relatedTarget && on.current) on.current.here = false;
    },
  };
}
