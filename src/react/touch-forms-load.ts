'use client';
// The phone forms of Menu and Popover (a sheet of lines, a sheet) live in a module of their own, fetched the first
// time a menu or a popover may need them, so a page used only at a desk never loads the sheet for them. Only Menu and
// Popover know this module: at once where the pointer is coarse (a phone, a tablet) as they load, as soon as one
// finds itself under the touch scope, and at a finger's press on the trigger that opens one.
//
// Until the forms have come, a menu or a popover under the touch scope draws nothing (never its desk form first).
// Should fetching them fail, the failure is said once in the console, the opening that wanted them draws the desk form
// (it works under a finger, only less fitted), and the next opening asks for them again.
import { useEffect, useSyncExternalStore } from 'react';

type Forms = typeof import('./touch-forms.ts');

/** Where the phone forms stand: not asked for, on their way, here, or the last asking failed; and how many askings
 *  have failed so far (an opening falls back to the desk form only for a failure that came after it began). */
export type FormsState = ({ status: 'idle' | 'loading' | 'failed'; forms: null } | { status: 'ready'; forms: Forms }) & { failures: number };

let state: FormsState = { status: 'idle', forms: null, failures: 0 };
let coming: Promise<Forms | null> | null = null;
const waiting = new Set<() => void>();

const set = (next: FormsState): void => {
  state = next;
  for (const heard of [...waiting]) heard();
};

/** How the forms are fetched: replaced by a test to make the fetch fail or wait. */
export const formsSource: { fetch(): Promise<Forms> } = { fetch: () => import('./touch-forms.ts') };

/**
 * Asks for the phone forms, once at a time; resolves to them, or to null when fetching them failed (said once in the
 * console). A failed asking is forgotten, so the next one tries again.
 */
export function loadTouchForms(): Promise<Forms | null> {
  if (state.status === 'ready') return Promise.resolve(state.forms);
  coming ??= (() => {
    set({ status: 'loading', forms: null, failures: state.failures });
    return formsSource.fetch().then(
      (forms) => {
        set({ status: 'ready', forms, failures: state.failures });
        return forms;
      },
      (error: unknown) => {
        coming = null;
        console.error('POP UI: the phone forms of Menu and Popover (touch-forms) could not be fetched; this opening is drawn in its desk form.', error);
        set({ status: 'failed', forms: null, failures: state.failures + 1 });
        return null;
      },
    );
  })();
  return coming;
}

const hear = (heard: () => void): (() => void) => {
  waiting.add(heard);
  return () => {
    waiting.delete(heard);
  };
};
const now = (): FormsState => state;
const serverState: FormsState = { status: 'idle', forms: null, failures: 0 };

/**
 * Where the phone forms stand, for a part that may want them: asked for when `want` turns true, and again at each new
 * `round` (a new opening) after a failure.
 */
export function useTouchForms(want: boolean, round = 0): FormsState {
  const seen = useSyncExternalStore(hear, now, () => serverState);
  useEffect(() => {
    if (want && (state.status === 'idle' || state.status === 'failed')) void loadTouchForms();
  }, [want, round]);
  return seen;
}

/** For tests: forget the forms and any asking, as at a page's first load. */
export function forgetTouchForms(): void {
  coming = null;
  set({ status: 'idle', forms: null, failures: 0 });
}

// A coarse pointer: the phone forms will be wanted; fetched now, while the page settles.
if (typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches) void loadTouchForms();
