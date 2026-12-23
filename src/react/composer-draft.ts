'use client';
// A text kept under a name while the page's session lasts, so that a reload, or a chat closed and opened again, finds it as
// it was left. While it changes it is written every 300 ms and no more often; and at once as the field is left, as the
// page is hidden or closed, and as the part goes.
//
// A browser may refuse its storage (a private window, a page inside a frame of another site, no room left). Then the
// text is kept in the page itself, and nothing else is different: only a reload does not find it.
import { useEffect, useState, type RefObject } from 'react';

/** How often a text being typed is written, at most (ms). */
export const DRAFT_MS = 300;

/** What the browser's storage did not take, by its name. */
const refused = new Map<string, string>();

/** The text kept under a name; empty when there is none. */
export function readDraft(view: Window | null | undefined, key: string): string {
  try {
    return refused.get(key) ?? view?.sessionStorage.getItem(key) ?? '';
  } catch {
    return '';
  }
}

/** Keeps a text under a name; an empty one is taken away. */
export function writeDraft(view: Window | null | undefined, key: string, text: string): void {
  refused.delete(key);
  try {
    if (text) view!.sessionStorage.setItem(key, text);
    else view!.sessionStorage.removeItem(key);
  } catch {
    if (text) refused.set(key, text);
  }
}

export type Draft = {
  /** The text as it is now, under its name: written soon. */
  note(key: string | undefined, text: string): void;
  /** Writes at once what is still to be written. */
  flush(): void;
};

/** The writing of a field's text. `home` finds the element whose window's storage it is. */
export function useDraft(home: RefObject<Element | null>, on: boolean): Draft {
  const [kit] = useState(() => {
    let due: { view: Window; key: string; text: string } | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const flush = (): void => {
      clearTimeout(timer);
      timer = undefined;
      const now = due;
      due = null;
      if (now) writeDraft(now.view, now.key, now.text);
    };
    return {
      note(key: string | undefined, text: string): void {
        if (due && due.key !== key) flush();
        const view = home.current?.ownerDocument.defaultView;
        if (key === undefined || !view) return;
        due = { view, key, text };
        // Nothing is left to keep: gone at once, so that no reload finds what has been sent.
        if (!text) flush();
        else timer ??= setTimeout(flush, DRAFT_MS);
      },
      flush,
    };
  });
  useEffect(() => {
    const doc = home.current?.ownerDocument;
    const view = doc?.defaultView;
    if (!on || !doc || !view) return;
    const hidden = (): void => {
      if (doc.visibilityState === 'hidden') kit.flush();
    };
    view.addEventListener('pagehide', kit.flush);
    doc.addEventListener('visibilitychange', hidden);
    return () => {
      view.removeEventListener('pagehide', kit.flush);
      doc.removeEventListener('visibilitychange', hidden);
      kit.flush();
    };
  }, [on]);
  return kit;
}
