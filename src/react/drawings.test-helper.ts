// For the tests only: what React draws, counted. It hears every commit as React's own developer tools do, so it is put
// where they are before React DOM is loaded: import it right after the DOM, before any part.
type Fiber = { tag: number; flags: number; type: unknown; child: Fiber | null; sibling: Fiber | null; alternate: Fiber | null };

/** A component's kinds of fiber: a function, a class, one through forwardRef, one through memo. (A memo with a comparator
 *  of its own is a fiber round its function's, which is the one counted.) */
const PARTS = new Set([0, 1, 11, 15]);
/** React writes it on what it has called to draw. */
const DRAWN = 1;

type Named = { displayName?: string; name?: string; render?: Named };
const nameOf = ({ type }: Fiber): string => {
  const named = type as Named | null;
  return named?.displayName || named?.name || named?.render?.name || 'a part without a name';
};

export type Drawn = Record<string, number>;
let commits: Drawn[] = [];
const count = (drawn: Drawn, name: string): void => void (drawn[name] = (drawn[name] ?? 0) + 1);
/** One tree against the one it takes the place of: what stands in both and was not drawn is passed over with all in it. */
function walk(now: Fiber, was: Fiber | null, drawn: Drawn): void {
  if (PARTS.has(now.tag) && (!was || now.flags & DRAWN)) count(drawn, nameOf(now));
  if (was && now.child === was.child) return;
  for (let child = now.child; child; child = child.sibling) walk(child, child.alternate, drawn);
}
(globalThis as { __REACT_DEVTOOLS_GLOBAL_HOOK__?: unknown }).__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
  supportsFiber: true,
  inject: () => 1,
  onCommitFiberUnmount: () => undefined,
  onCommitFiberRoot(_renderer: number, { current }: { current: Fiber }) {
    const drawn: Drawn = {};
    walk(current, current.alternate, drawn);
    commits.push(drawn);
  },
};

/**
 * What is drawn while `run` goes on: how many times each part, by the name of its component, in all of it and in each
 * commit by itself. A part that is put on the page counts as one that is drawn again does.
 */
export async function drawnBy(run: () => unknown): Promise<{ all: Drawn; total: number; commits: readonly Drawn[] }> {
  commits = [];
  await run();
  const all: Drawn = {};
  for (const commit of commits) for (const [name, n] of Object.entries(commit)) all[name] = (all[name] ?? 0) + n;
  return { all, total: Object.values(all).reduce((sum, n) => sum + n, 0), commits };
}
