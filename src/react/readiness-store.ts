// What a large piece still waits for: everything it needs, each thing in one of five states, told by whatever loads it
// and read by whatever shows it. The store loads nothing and puts nothing in order. It keeps three promises to those that
// read it: a load that ends at once is never shown, what is counted never goes back while a load lasts but by what is taken
// out or could not load, and however much is told to it in a second it tells on at most six times. What fills is written on
// the page once a frame, outside React.
//
// A load is over once nothing more was asked for in the time that one telling waits for the next: a loader that asks for
// one thing after another makes one load, shown all along, and not one for each thing.
//
// Nothing runs in it while nobody listens: the moments at which it changes by itself (a load has lasted long enough to be
// shown, or is over) are looked at as it is read. So one made on a server costs a server nothing.

/** Where one thing a piece needs stands. */
export type NeedState = 'waiting' | 'loading' | 'preparing' | 'ready' | 'failed';

export type Need = {
  id: string;
  /** A picture's file name, a font's family. */
  name: string;
  /** The consumer's kind, a key of the list's kinds: "font", "picture". */
  kind: string;
  state: NeedState;
  /** How many bytes there are to come, and how many have come. */
  bytes?: number;
  got?: number;
  /** Seconds it took, once ready. Left out, the store's own measure, from the word that it was loading. */
  took?: number;
  /** It was on the device already: ready at once, and said as here. */
  cached?: boolean;
  /** Needed soon: the part looked at and what follows it. Mark what the first seconds need: Play waits for that alone. */
  soon?: boolean;
  /** Where it is used, in the consumer's words: "Scenes 3, 4". */
  usedIn?: string;
  /** Why it could not load, in plain words. */
  reason?: string;
};

/** What a store knows at a moment. A `Transport` takes it as its `ready`, as it is. */
export type ReadinessSnapshot = {
  /** In the order they were first told of. */
  needs: readonly Need[];
  total: number;
  /**
   * How many are here. While a load lasts one asked for again is counted still, so that it goes back only by what is taken
   * out or could not load; but never all of them while one is on its way. Once nothing was on its way it is counted anew.
   */
  ready: number;
  failed: number;
  /**
   * 0 to 1, weighed by bytes where they are known, else by count. While a load lasts, what is added or asked for again does
   * not lower it; as something is taken out it becomes what has come of the rest, which may be less by more than that one.
   * Once nothing was on its way it is filled anew by what is asked for next.
   */
  share: number;
  /**
   * Nothing needed soon is still on its way: what could not load is left out, and keeps nobody waiting. With nothing marked
   * `soon` it is true from the start, and Play waits for nothing.
   */
  soonReady: boolean;
  /** Seconds left at the pace seen so far, or null while there is none. */
  left: number | null;
  /** Something is to be shown: a load that has lasted longer than `showAfter`, or a thing that could not load. */
  shown: boolean;
  /** Everything is ready or could not load; and where a load was shown, it has been for `hold`, and nothing more was asked for. */
  done: boolean;
  offline: boolean;
};

export type Readiness = {
  /** One call for each event of a loader: a new need, or a change to one. A change to one that it does not have is let go. */
  set(need: Need | (Partial<Need> & { id: string })): void;
  remove(id: string): void;
  get(): ReadinessSnapshot;
  /** Told of changes, at most six times a second. */
  subscribe(listener: (snapshot: ReadinessSnapshot) => void): () => void;
  /**
   * Writes `--pu-ready-share` on the element, and on whatever inside it carries a need's id as `data-need` that need's own
   * share as `--pu-ready-p`: now, and once a frame as they change, outside React.
   */
  paint(element: HTMLElement): () => void;
  setOffline(offline: boolean): void;
};

export type ReadinessOptions = {
  /** How long a load lasts before anything of it is shown, in milliseconds. Default 400. */
  showAfter?: number;
  /** How long it is shown once it is, in milliseconds. Default 600. */
  hold?: number;
};

/** The least time between two tellings, in milliseconds: six in a second, and never a seventh. */
const EVERY = 170;
/** How long the seconds left are good for, in milliseconds: where nothing comes they grow, and are told anew. */
const STALE = 1000;

/** A store with nothing in it, as a server and a page's first drawing see every store. */
export const NOTHING_NEEDED: ReadinessSnapshot = { needs: [], total: 0, ready: 0, failed: 0, share: 1, soonReady: true, left: null, shown: false, done: true, offline: false };

/** Still on its way. */
export const onItsWay = (state: NeedState): boolean => state === 'waiting' || state === 'loading' || state === 'preparing';

const known = (bytes: number | undefined): bytes is number => bytes !== undefined && Number.isFinite(bytes) && bytes > 0;

/** How much of one thing has come, 0 to 1. What is here and being made ready has come whole. */
export function cameOf(need: Need): number {
  if (need.state === 'waiting' || need.state === 'loading') return known(need.bytes) && known(need.got) ? Math.min(1, need.got / need.bytes) : 0;
  return 1;
}

/** One need as the store keeps it. */
type Kept = {
  need: Need;
  /** When it was first said to be loading, for how long it took. */
  since: number | null;
  /** How much of it had come as the load began: the pace is that of what came after. */
  had: number;
  /** Counted as here: it is, or it was as the load went on and is asked for again. */
  counted: boolean;
};

/** A load: from the first thing asked for until the last is here, nothing more is asked for, and what is shown of it has been. */
type Load = {
  began: number;
  /** When it came to be shown, or null while it is not. */
  shown: number | null;
  /** Since when all of it is here, or could not load. Null while something is on its way. */
  whole: number | null;
  /** The most that has been filled. */
  share: number;
};

/** The page's clock, in milliseconds. */
const clock = (): number => performance.now();

/** What stays of a need as it goes from one state to another: a thing asked for again has no reason, and nothing of it has come. */
function moved(was: Need, given: Partial<Need>): Need {
  const next: Need = { ...was, ...given };
  if (next.state === was.state) return next;
  if (next.state !== 'failed' && given.reason === undefined) delete next.reason;
  if (next.state !== 'ready' && given.took === undefined) delete next.took;
  if (!onItsWay(was.state) && onItsWay(next.state)) {
    if (given.got === undefined) delete next.got;
    if (given.cached === undefined) delete next.cached;
  }
  return next;
}

const FIELDS = ['name', 'kind', 'state', 'bytes', 'got', 'took', 'cached', 'soon', 'usedIn', 'reason'] as const satisfies readonly (keyof Need)[];
const same = (a: Need, b: Need): boolean => FIELDS.every((field) => Object.is(a[field], b[field]));

/** One store for a piece. It fetches nothing: each loader tells it what comes of its own work. */
export function createReadiness(options: ReadinessOptions = {}): Readiness {
  const showAfter = options.showAfter ?? 400;
  const hold = options.hold ?? 600;
  const kept = new Map<string, Kept>();
  /** How many stand in each state. */
  const count: Record<NeedState, number> = { waiting: 0, loading: 0, preparing: 0, ready: 0, failed: 0 };
  let offline = false;
  let load: Load | null = null;
  /** As it was last looked at: whether something is shown. */
  let shown = false;
  /** The snapshot now, or null once something has changed; and when it was made. */
  let now: ReadinessSnapshot | null = NOTHING_NEEDED;
  let built = 0;
  const listeners = new Set<(snapshot: ReadinessSnapshot) => void>();
  let told: ReadinessSnapshot | null = null;
  let toldAt = -Infinity;
  let telling: ReturnType<typeof setTimeout> | undefined;
  /** The moment at which it next changes by itself, and the timer that waits for it. */
  let due = Infinity;
  let waking: ReturnType<typeof setTimeout> | undefined;
  /** The elements painted, and what was last written on each thing in them. */
  const painted = new Map<HTMLElement, WeakMap<Element, string>>();
  let frame: { view: Window; id: number } | null = null;

  const busy = (): boolean => count.waiting + count.loading + count.preparing > 0;

  /** When a load of which all is here is over: a telling's time after the last came, and what was shown has been for `hold`. */
  const end = ({ whole, shown: since }: Load): number => (whole === null ? Infinity : Math.max(whole + EVERY, since === null ? 0 : since + hold));

  /**
   * What is shown is about to go, sooner than another telling could follow: until then it stands as it is. So it says that
   * all are here only where it can be read, and never between two things of one load.
   */
  const going = (at: number): boolean => load !== null && load.shown !== null && !count.failed && end(load) <= at + EVERY;

  /** What nobody was shown need not stay. */
  const done = (): boolean => load === null || (load.whole !== null && load.shown === null);

  /**
   * What a need weighs beside the others: its bytes. One whose bytes nobody knows weighs as much as the others do between
   * them, and where nobody knows any, each weighs one.
   */
  const weights = (): ((need: Need) => number) => {
    let all = 0;
    let n = 0;
    for (const { need } of kept.values()) {
      if (!known(need.bytes)) continue;
      all += need.bytes;
      n += 1;
    }
    const usual = n ? all / n : 1;
    return (need) => (known(need.bytes) ? need.bytes : usual);
  };

  /** How much has come, of how much, by weight; and what was fetched of it since the load began. */
  const measure = (): { came: number; all: number; since: number } => {
    const weigh = weights();
    let came = 0;
    let all = 0;
    let since = 0;
    for (const { need, had } of kept.values()) {
      const w = weigh(need);
      // Of a thing without bytes nothing is known between nothing and here.
      const p = need.state === 'preparing' && !known(need.bytes) ? 0 : cameOf(need);
      all += w;
      came += w * p;
      if (!need.cached && need.state !== 'failed') since += w * Math.max(0, p - had);
    }
    return { came, all, since };
  };

  /** The share filled: never back while a load lasts, until something is taken out, and not full before everything is here. */
  const shareOf = ({ came, all }: { came: number; all: number }): number => {
    const share = all > 0 ? came / all : 1;
    if (!load) return share;
    load.share = Math.max(load.share, busy() ? Math.min(share, 0.99) : 1);
    return load.share;
  };

  /**
   * Moves the store on to a moment: a load begins, is shown, goes on with more, and is over. It comes to be shown as it is
   * read or told, so that it stays for `hold` from when somebody could see it.
   */
  const look = (at: number, read = false): void => {
    const was = shown;
    if (!busy()) {
      if (load) load.whole ??= at;
      if (load && end(load) <= at) load = null;
    } else if (!load || load.whole !== null) {
      for (const k of kept.values()) {
        if (!load) k.had = cameOf(k.need);
        k.counted = false;
      }
      // What follows on something shown (what could not load, asked for again) is shown from its first moment.
      load = { began: load?.began ?? at, shown: load?.shown ?? (was ? at : null), whole: null, share: 0 };
    }
    if (read && load && load.whole === null && load.shown === null && at - load.began >= showAfter) load.shown = at;
    shown = done() ? count.failed > 0 : load!.shown !== null;
    // It may be shown, or over, with nothing else changed; and where nothing comes the time left grows.
    if (now && (now.shown !== shown || now.done !== done() || (now.left !== null && at - built >= STALE))) now = null;
  };

  const build = (at: number): ReadinessSnapshot => {
    const sums = measure();
    const share = shareOf(sums);
    let ready = 0;
    for (const k of kept.values()) {
      k.counted = k.need.state === 'ready' || (k.counted && k.need.state !== 'failed');
      if (k.counted) ready += 1;
    }
    if (busy()) ready = Math.min(ready, kept.size - 1);
    const needs = Array.from(kept.values(), (k) => k.need);
    const pace = load && at > load.began ? sums.since / (at - load.began) : 0;
    return {
      needs,
      total: kept.size,
      ready,
      failed: count.failed,
      share,
      soonReady: !needs.some((need) => need.soon && onItsWay(need.state)),
      left: busy() && !offline && pace > 0 ? (sums.all - sums.came) / pace / 1000 : null,
      shown,
      done: done(),
      offline,
    };
  };

  const get = (): ReadinessSnapshot => {
    const at = clock();
    look(at, true);
    if (!now) {
      now = build(at);
      built = at;
    }
    return now;
  };

  /** Tells the listeners, no sooner than EVERY after the last time. */
  const tell = (): void => {
    if (!listeners.size || telling !== undefined) return;
    telling = setTimeout(
      () => {
        telling = undefined;
        const next = get();
        if (next !== told && !going(clock())) {
          told = next;
          toldAt = clock();
          for (const listener of [...listeners]) {
            try {
              listener(next);
            } catch (error) {
              // Its own to hear: it keeps nobody else from being told, nor what is shown from going.
              queueMicrotask(() => {
                throw error;
              });
            }
          }
        }
        wake();
      },
      Math.max(0, toldAt + EVERY - clock()),
    );
  };

  /** Wakes at the moment at which it changes by itself, if somebody listens and there is one. */
  const wake = (): void => {
    let next = Infinity;
    if (listeners.size && load) {
      if (load.shown !== null) next = told?.left && load.whole === null ? built + STALE : end(load);
      else if (load.whole === null) next = load.began + showAfter;
    }
    if (next === due) return;
    due = next;
    clearTimeout(waking);
    if (due === Infinity) return;
    waking = setTimeout(
      () => {
        // Timers may come a hair early: looked at again as it is told, and waited for again if it is not yet time.
        due = Infinity;
        tell();
      },
      Math.max(0, due - clock()),
    );
  };

  /** Writes the shares on an element and in it: the whole one left as it stands while `share` is null. */
  const write = (element: HTMLElement, last: WeakMap<Element, string>, share: number | null): void => {
    const put = (el: HTMLElement, name: string, value: string): void => {
      if (last.get(el) === value) return;
      last.set(el, value);
      el.style.setProperty(name, value);
    };
    if (share !== null) put(element, '--pu-ready-share', share.toFixed(4));
    for (const el of element.querySelectorAll<HTMLElement>('[data-need]')) {
      const k = kept.get(el.dataset.need!);
      if (k) put(el, '--pu-ready-p', cameOf(k.need).toFixed(3));
    }
  };
  const paintAll = (): void => {
    frame = null;
    const at = clock();
    look(at);
    const share = going(at) ? null : shareOf(measure());
    for (const [element, last] of painted) write(element, last, share);
    if (share === null) paintSoon();
  };
  const paintSoon = (): void => {
    const view = painted.keys().next().value?.ownerDocument.defaultView;
    if (frame || !view) return;
    frame = { view, id: view.requestAnimationFrame(paintAll) };
  };

  /** One change: the store is moved on to this moment as it was, then changed, then moved on again. */
  const change = (make: () => void): void => {
    const at = clock();
    look(at);
    make();
    now = null;
    look(at);
    tell();
    wake();
    paintSoon();
  };

  return {
    set(given) {
      const k = kept.get(given.id);
      if (!k) {
        const { name, kind, state } = given;
        if (name === undefined || kind === undefined || state === undefined) return;
        change(() => {
          const at = clock();
          kept.set(given.id, { need: { ...given, name, kind, state }, since: state === 'loading' || state === 'preparing' ? at : null, had: 0, counted: false });
          count[state] += 1;
        });
        return;
      }
      const next = moved(k.need, given);
      if (same(next, k.need)) return;
      change(() => {
        const at = clock();
        if (next.state !== k.need.state) {
          count[k.need.state] -= 1;
          count[next.state] += 1;
          if (next.state === 'waiting') k.since = null;
          else if (onItsWay(next.state) && (k.since === null || !onItsWay(k.need.state))) k.since = at;
          else if (next.state === 'ready' && next.took === undefined && !next.cached && k.since !== null) next.took = (at - k.since) / 1000;
        }
        k.need = next;
      });
    },
    remove(id) {
      const k = kept.get(id);
      if (!k) return;
      change(() => {
        count[k.need.state] -= 1;
        kept.delete(id);
        // What had come of it goes with it: what is filled is of what is needed still.
        if (load) load.share = 0;
      });
    },
    get,
    subscribe(listener) {
      // Its own function, so that one listener given twice is two.
      const heard = (snapshot: ReadinessSnapshot): void => listener(snapshot);
      if (!listeners.size) told = get();
      listeners.add(heard);
      wake();
      return () => {
        listeners.delete(heard);
        if (listeners.size) return;
        clearTimeout(telling);
        telling = undefined;
        wake();
      };
    },
    paint(element) {
      const last = new WeakMap<Element, string>();
      painted.set(element, last);
      look(clock());
      write(element, last, shareOf(measure()));
      return () => {
        if (painted.get(element) !== last) return;
        painted.delete(element);
        if (painted.size || !frame) return;
        frame.view.cancelAnimationFrame(frame.id);
        frame = null;
      };
    },
    setOffline(next) {
      if (next === offline) return;
      change(() => {
        offline = next;
      });
    },
  };
}
