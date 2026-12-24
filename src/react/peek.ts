// Telling an application where the mouse rests over time: a moment with the next frame, the last of those between, and only
// as it changes; that it has gone, at once.

/** `hear`: the application's own, read anew each time; none, and no frame is asked for. */
export function peekTeller(hear: () => ((t: number | null) => void) | undefined): (view: Window | null | undefined, t: number | null) => void {
  let [told, next] = [null as number | null, 0];
  let stop: (() => void) | null = null;
  const tell = (to: number | null): void => {
    if (to === told) return;
    told = to;
    hear()?.(to);
  };
  return (view, t) => {
    if (t === null) {
      stop?.();
      stop = null;
      tell(null);
      return;
    }
    next = t;
    if (stop || !view || !hear()) return;
    const id = view.requestAnimationFrame(() => {
      stop = null;
      tell(next);
    });
    stop = () => view.cancelAnimationFrame(id);
  };
}
