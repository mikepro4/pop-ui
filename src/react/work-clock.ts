'use client';
// The seconds of work going on: one timer for every count on a page, however many there are. Each count changes on its
// own second, as it has passed, and is written straight into the page by whoever asked, so that React draws nothing.
//
// While the page is hidden there is no timer at all; shown again, every count is right at once. A start that lies in
// the future, told by a clock that is off, is 0 until it has come.

type Count = { start: number; shown: number; write(seconds: number): void };
type Page = { counts: Set<Count>; timer: ReturnType<typeof setTimeout> | undefined; look(): void };

const SECOND = 1000;
/** A timer may come a little before the time it was set for, and a clock may be read in steps: never sooner than this. */
const LEAST = 16;

const pages = new WeakMap<Document, Page>();

/**
 * Calls `write` with the whole seconds since `start` (ms since the epoch): now, as each second passes, and at once when
 * a page that was hidden is shown again. Returns the way to stop.
 */
export function countSeconds(doc: Document, start: number, write: (seconds: number) => void): () => void {
  let page = pages.get(doc);
  if (!page) {
    const mine: Page = {
      counts: new Set(),
      timer: undefined,
      look: () => {
        clearTimeout(mine.timer);
        const now = Date.now();
        let next = SECOND;
        for (const count of [...mine.counts]) {
          const passed = now - count.start;
          const seconds = Math.max(0, Math.floor(passed / SECOND));
          if (seconds !== count.shown) {
            count.shown = seconds;
            count.write(seconds);
          }
          next = Math.min(next, SECOND - (((passed % SECOND) + SECOND) % SECOND));
        }
        if (mine.counts.size && !doc.hidden) mine.timer = setTimeout(mine.look, Math.max(LEAST, next));
      },
    };
    page = mine;
    pages.set(doc, page);
  }
  const { counts, look } = page;
  const count: Count = { start, shown: -1, write };
  if (!counts.size) doc.addEventListener('visibilitychange', look);
  counts.add(count);
  look();
  return () => {
    counts.delete(count);
    if (counts.size) return;
    clearTimeout(pages.get(doc)?.timer);
    doc.removeEventListener('visibilitychange', look);
  };
}
