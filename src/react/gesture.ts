// Gesture ids: the kind, a colon and a count that only grows ("scrub:12"), so a commit can be told apart from
// every other one and a history can join the commits of one gesture.
import type { GestureKind } from './types.ts';

let count = 0;

export function nextGesture(kind: GestureKind): string {
  count += 1;
  return `${kind}:${count}`;
}

/** Shows a gesture's cursor over the whole page while it goes on (base.css), unless the page has another's. Returns what
 *  takes it away. */
export function showCursor(doc: Document, gesture: string): () => void {
  const page = doc.documentElement;
  if (page.hasAttribute('data-pu-gesture')) return () => {};
  page.setAttribute('data-pu-gesture', gesture);
  return () => page.removeAttribute('data-pu-gesture');
}
