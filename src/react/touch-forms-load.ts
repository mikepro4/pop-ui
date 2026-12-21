'use client';
// The phone forms of Menu and Popover (a sheet of lines, a sheet) live in a module of their own, fetched the first
// time anything may need them, so a page used only at a desk never loads the sheet for them. It is asked for early:
// at once where the pointer is coarse (a phone, a tablet), at a finger's or a pen's press on any part that has a hold
// (useLongPress: the hold that opens a menu comes 450 ms later), and as soon as a Menu or a Popover finds itself under
// the touch scope. Until it has come, a menu or a popover under the touch scope draws nothing (never its desk form)
// and appears the moment it arrives.
import { useEffect, useSyncExternalStore } from 'react';

type Forms = typeof import('./touch-forms.ts');

let forms: Forms | null = null;
let coming: Promise<Forms> | null = null;
const waiting = new Set<() => void>();

/** Starts fetching the phone forms (once) and says when they are here. */
export function loadTouchForms(): Promise<Forms> {
  coming ??= import('./touch-forms.ts').then((module) => {
    forms = module;
    for (const heard of [...waiting]) heard();
    return module;
  });
  return coming;
}

/** The phone forms, when they have come. */
export function touchForms(): Forms | null {
  return forms;
}

const hear = (heard: () => void): (() => void) => {
  waiting.add(heard);
  return () => {
    waiting.delete(heard);
  };
};
const now = (): Forms | null => forms;
const onServer = (): null => null;

/** The phone forms for a part that wants them now (`want`): asked for at once, the part drawn again when they come. */
export function useTouchForms(want: boolean): Forms | null {
  const came = useSyncExternalStore(hear, now, onServer);
  useEffect(() => {
    if (want) void loadTouchForms();
  }, [want]);
  return want ? came : null;
}

// A coarse pointer: the phone forms will be wanted; fetched now, while the page settles.
if (typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches) void loadTouchForms();
