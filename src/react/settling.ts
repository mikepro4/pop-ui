'use client';
// Rows on their way. A list whose rows are carried is drawn in its new order the moment a drop is answered, and one that has
// lost a row, or has another, the moment that is so: from then on every row stands, and is read, in its new place, and what
// was taken out is not there. What a person sees is the way to it, by transforms and opacity alone, so nothing has to wait:
// - Let go, each row comes from where it stood, the held ones over the rest, in --pu-duration-fast.
// - Taken out, a row leaves a picture of itself, inert and unheard, that fades where it stood in --pu-duration-close, and the
//   others close up in --pu-duration-open. One that is new, or back by an undo, comes in as such a picture is gone, in
//   --pu-duration-fast, while the others make room.
// The next carry, a key that goes through the rows, or another order ends it, everything in its place at once; another row
// taken out or put in goes on from where the rows are seen. At once, as ever, is any other order (by the keys, by an undo, by
// somebody else), what else is shown of the same rows (a group folded, a find), more than 24 rows at a time, and another list
// altogether. With less motion asked for the times are 0, and so is all of this.
// A row on its way says data-settling ("held" where it was carried): the stylesheet draws the held ones over the rest,
// and lights none of them for passing under a pointer that stands still. Until it is nearly in its place it says data-passing
// too, and is pressed there and not where it is seen: a press that comes at once after a change (⌘ Z, and a click) is of the
// row that ends up under it, as if nothing had moved. What is seen takes no press then, and its ::after, which goes against
// it and so keeps still in its place, takes all. That is the first of its time, for the way is steep: from there on its own
// buttons and its grip are pressed as ever, by a hand that takes out one row after another too.
import { createElement as h, useRef, type ReactNode, type RefObject } from 'react';
import { afterDrawing } from './after-drawing.ts';
import { isDeleteKey } from './delete-key.ts';
import { JustBefore } from './just-before.ts';
import { durationOf, pictureOf, type Picture } from './leaving.ts';
import { useBrowserLayoutEffect } from './parts.ts';

/** As long as an answer to a drop is waited for: the longest a commit is held (HOLD_MOST, commit-hold.ts). */
const ANSWER_MS = 400;
/** More rows than this taken out or put in at a time are not seen to go or to come. */
const MOST = 24;
/** As near to its place as this (px), a row is pressed where it is seen. */
const NEAR = 8;
/** How much of its time a row takes to come so near from `by` px off: along --pu-ease-out (1 - t)⁵ of the way is left at t. */
const untilNear = (by: number): number => Math.max(0, 1 - (NEAR / Math.abs(by)) ** 0.2);

/** What a list shows, in its order, and all that it is of (the folded rows of a tree too), by their ids. The same object for as
 *  long as it says the same. */
export type Shown = { ids: readonly string[]; all: ReadonlySet<string> | ReadonlyMap<string, unknown> };

/** Where a pointer is; null for a finger that has gone, or a pen: it leaves where it was, and is there no more. */
type Place = { clientX: number; clientY: number } | null;

export type Settling = {
  /** Before anyone is told of a drop: where every row stands now. `held`: by its id, whether a row was carried. `at`: where
   *  the pointer let go. What comes to stand under it is said once the rows stand: not every browser says it by itself. */
  drop(held: (id: string) => boolean, at?: Place): void;
  /** What a pointer is over (null: it has left), said at once; or, while rows go by under one that may stand still, when all
   *  of them stand, by what of the list is at its place then. The last word is the one said. */
  tell(target: EventTarget | null, at: Place): void;
  /** A key in the list: what goes through its rows finds each in its place. One after another taken out, or brought back
   *  (⌘ Z), goes on from where the rows are seen. */
  key(event: Parameters<typeof isDeleteKey>[0]): void;
  /** Nothing is on its way any more. */
  stop(): void;
  /** Drawn anywhere in the component, where `shown` is given: it looks where the rows stand before one goes or comes. */
  before: ReactNode;
};

/** A row, its place as laid out, and from how far off it comes. */
type Way = { row: HTMLElement; top: number; by: number; held?: boolean; translate?: string };
type Going = Way & { run: Animation; press: Animation };
/** Rows taken out and put in. */
type News = { gone: ReadonlySet<string>; come: ReadonlySet<string> };
type Change = News & {
  /** Where every row stood; null where a drop has told of it. */
  places: ReadonlyMap<unknown, number> | null;
  /** How far the list was scrolled. */
  scrolled: number;
  pictures: readonly (Picture & { row: HTMLElement; top: number; left: number; width: number; height: number; opacity: string })[];
};

const sameIds = (a: Shown, b: Shown): boolean => a === b || (a.ids.length === b.ids.length && a.ids.every((id, i) => id === b.ids[i]));

/** What has been taken out of a list and put into it, when that is to be seen. */
function newsOf(was: Shown, now: Shown): News | null {
  if (was.all === now.all) return null;
  let others = was.all.size !== now.all.size;
  for (const id of now.all.keys()) {
    if (others) break;
    others = !was.all.has(id);
  }
  if (!others) return null;
  const [before, after] = [new Set(was.ids), new Set(now.ids)];
  const gone = was.ids.filter((id) => !after.has(id));
  const come = now.ids.filter((id) => !before.has(id));
  const many = gone.length + come.length;
  // With nothing left of what was shown it is another list, or the first of this one.
  const another = come.length > 0 && gone.length === was.ids.length;
  return another || !many || many > MOST ? null : { gone: new Set(gone), come: new Set(come) };
}

/** What is written on a box round a list while its rows are on their way. */
const HELD = { overflowAnchor: 'none', overflowY: 'hidden' } as const;
type HeldWord = keyof typeof HELD;
/** The boxes it is written on: what each had there itself, and how many lists hold it so. Several may stand in one box, and the
 *  first of them that is done neither gives it back over the others nor takes their word for the box's own. */
const held = new WeakMap<HTMLElement, Partial<Record<HeldWord, { had: string; by: number }>>>();

/** Writes it, and gives back the way to be done with it. */
function holdBox(box: HTMLElement, word: HeldWord): () => void {
  const words = held.get(box) ?? {};
  held.set(box, words);
  const one = (words[word] ??= { had: box.style[word], by: 0 });
  // (What the page has written there since the first of them began is its own word now.)
  if (one.by && box.style[word] !== HELD[word]) one.had = box.style[word];
  one.by += 1;
  box.style[word] = HELD[word];
  return () => {
    one.by -= 1;
    if (one.by) return;
    delete words[word];
    // (What the page has written there meanwhile stays.)
    if (box.style[word] === HELD[word]) box.style[word] = one.had;
  };
}

type Cut = { box: HTMLElement; how: string };

/** The boxes that cut a list's height, the list itself the first, and how each does by its own word. (The one with nothing to
 *  scroll that is held here is one that scrolls by itself.) */
function cutsOf(list: HTMLElement): Cut[] {
  const { defaultView: view, body } = list.ownerDocument;
  const cuts: Cut[] = [];
  for (let box: HTMLElement | null = list; box && box !== body; box = box.parentElement) {
    const how = held.get(box)?.overflowY ? 'auto' : view!.getComputedStyle(box).overflowY;
    if (/auto|scroll|hidden|clip/.test(how)) cuts.push({ box, how });
  }
  return cuts;
}

/** What is seen of a list, from the top of the window: the window's height, within every box round it that cuts its own. */
function seenOf(list: HTMLElement, cuts: readonly Cut[] = cutsOf(list)): { top: number; bottom: number } {
  let [top, bottom] = [0, list.ownerDocument.defaultView!.innerHeight];
  for (const { box } of cuts) {
    const at = box.getBoundingClientRect();
    [top, bottom] = [Math.max(top, at.top), Math.min(bottom, at.bottom)];
  }
  return { top, bottom };
}

/** How far a list is scrolled, by every box round it. (One at its end scrolls back as it loses a row.) */
function scrolledIn(list: HTMLElement): number {
  let by = 0;
  for (let at: HTMLElement | null = list; at; at = at.parentElement) by += at.scrollTop;
  return by;
}

/** How much of its way a row still has to go. */
const leftOf = ({ by, run }: Going): number => by * (1 - (run.effect?.getComputedTiming().progress ?? 1));

/** `rows`: a selector of what stands one under another in the list, each with its id in `data-id` (one with none, a
 *  heading, is known by its element). `shown`: what they are, for a list whose rows are seen to go and to come. `say` hears
 *  what of the list a pointer is over; `pressed`: what in a row hears its presses, where that is not the row itself. */
export function useSettling(list: RefObject<HTMLElement | null>, rows: string, shown?: Shown, { say, pressed }: { say?: (target: Element | null) => void; pressed?: string } = {}): Settling {
  const stood = useRef<{ places: Map<unknown, { top: number; translate: string }>; held(id: string): boolean; until: number } | null>(null);
  const change = useRef<Change | null>(null);
  const going = useRef<Going[]>([]);
  /** What fades, in or out: each by a call that ends it. */
  const fading = useRef(new Set<() => void>());
  /** The boxes round the list that are held (`hold`), each by the call that is done with it: those that keep what is seen where it
   *  is, and the one with nothing to scroll. */
  const holds = useRef<{ anchor: Map<HTMLElement, () => void>; short: (() => void) | null }>({ anchor: new Map(), short: null });
  const waits = useRef<{ at: Place; or: Element | null | undefined } | null>(null);
  const said = useRef(say);
  said.current = say;
  const drawn = useRef(shown);
  // (A picture of one that goes is none of them.)
  const all = (): HTMLElement[] => Array.from(list.current?.querySelectorAll<HTMLElement>(rows) ?? []).filter((row) => !row.hasAttribute('data-pu-leaving'));
  const idOf = (row: HTMLElement): string => row.dataset.id ?? '';
  const keyOf = (row: HTMLElement): unknown => row.dataset.id ?? row;
  /** What each row on its way still has to go. */
  const leftNow = (): Map<HTMLElement, number> => new Map(going.current.map((one) => [one.row, leftOf(one)]));
  const halt = (): void => {
    for (const { row, run, press } of going.current) {
      run.onfinish = null;
      press.onfinish = null;
      run.cancel();
      press.cancel();
      row.removeAttribute('data-settling');
      row.removeAttribute('data-passing');
    }
    going.current = [];
  };
  const rest = (): void => {
    if (going.current.length || fading.current.size) return;
    const { anchor, short } = holds.current;
    for (const done of anchor.values()) done();
    anchor.clear();
    holds.current.short = null;
    short?.();
  };
  /** While rows are on their way no box round them scrolls by itself: a browser that keeps what is seen where it is takes the
   *  way of a row for its place. And one with nothing to scroll (`short`) shows no scrollbar for those that come up from under
   *  its foot. It is asked at every change, as more of them may come before the last stand: once there is something to scroll
   *  (null) a hand can. */
  const hold = (el: HTMLElement, cuts: readonly Cut[], short?: HTMLElement | null): void => {
    const now = holds.current;
    for (const box of [...cuts.map((cut) => cut.box), el.ownerDocument.scrollingElement as HTMLElement | null]) if (box?.scrollTop && !now.anchor.has(box)) now.anchor.set(box, holdBox(box, 'overflowAnchor'));
    if (short) now.short ??= holdBox(short, 'overflowY');
    else if (short === null) {
      now.short?.();
      now.short = null;
    }
  };
  /** Reads what is under the pointer that waits, and gives back its saying. */
  const under = (): (() => void) | undefined => {
    const wait = waits.current;
    waits.current = null;
    const el = list.current;
    if (!wait || !el) return undefined;
    const there = wait.at && (el.getRootNode() as Partial<Document>).elementFromPoint?.(wait.at.clientX, wait.at.clientY);
    const target = there ? (el.contains(there) ? there : null) : wait.or;
    return target === undefined ? undefined : () => said.current?.(target);
  };
  /** The same, once all that is being drawn stands: for the drop that waits now, and no later one. */
  const soon = (): void => {
    const wait = waits.current;
    if (wait) afterDrawing(waits, () => (waits.current === wait ? under() : undefined));
  };
  /** Every row in its place. */
  const stand = (): void => {
    halt();
    under()?.();
    rest();
  };
  const stop = (): void => {
    stood.current = null;
    change.current = null;
    for (const end of fading.current) end();
    stand();
  };
  /** Of the rows that have moved those that are seen on some part of their way. Only reads. */
  const inSight = (el: HTMLElement, moved: readonly Way[], cuts: readonly Cut[]): Way[] => {
    if (!moved.length) return [];
    const seen = seenOf(el, cuts);
    const most = el.ownerDocument.defaultView!.innerHeight;
    const left = leftNow();
    return moved.flatMap((one) => {
      // From no farther than the window is tall: what was carried across a long list is seen coming in, not flying by.
      const by = Math.max(-most, Math.min(most, one.by));
      const box = one.row.getBoundingClientRect();
      const [top, bottom] = [box.top, box.bottom].map((at) => at - (left.get(one.row) ?? 0)) as [number, number];
      return Math.max(bottom, bottom + by) < seen.top || Math.min(top, top + by) > seen.bottom ? [] : [{ ...one, by }];
    });
  };
  const send = (el: HTMLElement, ways: readonly Way[], duration: number): void => {
    const easing = el.ownerDocument.defaultView!.getComputedStyle(el).getPropertyValue('--pu-ease-out').trim() || 'ease-out';
    halt();
    going.current = ways.map((way) => {
      const { row, by, held, translate } = way;
      row.setAttribute('data-settling', held ? 'held' : '');
      row.setAttribute('data-passing', '');
      const [from, to] = translate === undefined ? [{}, {}] : [{ translate }, { translate: 'none' }];
      const run = row.animate([{ transform: `translateY(${by}px)`, ...from }, { transform: 'none', ...to }], { duration, easing });
      const hears = (pressed && row.querySelector<HTMLElement>(pressed)) || row;
      const press = hears.animate([{ transform: `translateY(${-by}px)` }, { transform: 'none' }], { duration, easing, iterations: untilNear(by), pseudoElement: '::after' });
      press.onfinish = () => row.removeAttribute('data-passing');
      return { ...way, run, press };
    });
    if (going.current[0]) going.current[0].run.onfinish = stand;
    else {
      soon();
      rest();
    }
  };
  const fade = (el: HTMLElement, frames: Keyframe[], options: KeyframeAnimationOptions, after?: () => void): void => {
    const run = el.animate(frames, { easing: 'ease', ...options });
    const end = (): void => {
      run.onfinish = null;
      run.cancel();
      fading.current.delete(end);
      after?.();
      rest();
    };
    run.onfinish = end;
    fading.current.add(end);
  };

  const news = shown && drawn.current && shown !== drawn.current ? newsOf(drawn.current, shown) : null;
  /** The page is about to change: how it stands. */
  const look = (): void => {
    const el = list.current;
    const hidden = (el as { checkVisibility?(how: { visibilityProperty: boolean }): boolean } | null)?.checkVisibility?.({ visibilityProperty: true }) === false;
    // In a page nobody has before them no animation comes to its end, and what fades would stay there until they are back.
    if (!news || !el || hidden || el.ownerDocument.hidden || typeof el.animate !== 'function' || !(durationOf(el, '--pu-duration-open') > 0)) return;
    const seen = seenOf(el);
    const left = leftNow();
    const there = all();
    const told = stood.current !== null && performance.now() <= stood.current.until;
    change.current = {
      ...news,
      places: told ? null : new Map(there.map((row) => [keyOf(row), row.offsetTop])),
      scrolled: scrolledIn(el),
      pictures: there.flatMap((row) => {
        if (!news.gone.has(idOf(row))) return [];
        const box = row.getBoundingClientRect();
        if (box.bottom < seen.top || box.top > seen.bottom) return [];
        const { offsetTop, offsetLeft, offsetWidth, offsetHeight } = row;
        const { opacity } = el.ownerDocument.defaultView!.getComputedStyle(row);
        return [{ ...pictureOf(row), row, top: offsetTop + (left.get(row) ?? 0), left: offsetLeft, width: offsetWidth, height: offsetHeight, opacity: opacity || '1' }];
      }),
    };
  };
  /** The page has changed, and stands: from where they were seen the rows go to where they are. */
  const close = ({ come, places, scrolled, pictures }: Change): (() => void) | undefined => {
    const el = list.current;
    if (!el) return undefined;
    const now = all();
    const by = scrolledIn(el) - scrolled;
    const left = leftNow();
    const stay = places ? now.filter((row) => !come.has(idOf(row))).map((row) => ({ row, top: row.offsetTop, from: places.get(keyOf(row)) })) : [];
    // One that was there and not drawn (of a long list, what is not in view) goes as the row beside it does.
    let beside = stay.find(({ from }) => from !== undefined);
    const cuts = cutsOf(el);
    const ways = inSight(el, stay.flatMap((one) => {
      if (one.from !== undefined) beside = one;
      const far = (beside ? beside.from! - beside.top + by : 0) + (left.get(one.row) ?? 0);
      return Math.abs(far) < 0.5 ? [] : [{ row: one.row, top: one.top, by: far }];
    }), cuts);
    const short = cuts[0]?.how === 'auto' && cuts[0].box.scrollHeight <= cuts[0].box.clientHeight ? cuts[0].box : null;
    const [move, enter, leave] = ['--pu-duration-open', '--pu-duration-fast', '--pu-duration-close'].map((token) => durationOf(el, token)) as [number, number, number];
    return () => {
      hold(el, cuts, short);
      for (const row of now) if (come.has(idOf(row))) fade(row, [{ opacity: 0, offset: 0 }], { duration: enter, delay: leave, fill: 'backwards' });
      for (const one of pictures) {
        const { copy, row } = one;
        // (An element that has another row now is still there.)
        if (row.isConnected && idOf(row) === copy.dataset.id) continue;
        copy.removeAttribute('data-id');
        Object.assign(copy.style, { position: 'absolute', inset: 'auto', top: `${one.top + by}px`, left: `${one.left}px`, boxSizing: 'border-box', width: `${one.width}px`, height: `${one.height}px`, margin: '0' });
        el.appendChild(copy);
        one.shown();
        fade(copy, [{ opacity: one.opacity }, { opacity: 0 }], { duration: leave, fill: 'forwards' }, () => copy.remove());
      }
      if (places) send(el, ways, move);
      else rest();
    };
  };

  // Its place as laid out (offsetTop): no transform counts, its own or one round the list.
  useBrowserLayoutEffect(() => {
    const before = drawn.current;
    drawn.current = shown;
    const changed = change.current;
    if (changed) {
      change.current = null;
      // A long list draws the rows that have come into view once these stand: read when they do.
      afterDrawing(going, () => () => afterDrawing(going, () => close(changed)));
    } else if (shown && before ? !sameIds(before, shown) : going.current.some(({ row, top }) => row.offsetTop !== top)) {
      if (going.current.length || fading.current.size) stop();
    }
    const was = stood.current;
    const el = list.current;
    if (!was || !el) return;
    const moved = all().flatMap((row) => {
      const from = was.places.get(keyOf(row));
      return from && from.top !== row.offsetTop ? [{ row, top: row.offsetTop, by: from.top - row.offsetTop, translate: from.translate, held: was.held(idOf(row)) }] : [];
    });
    const late = performance.now() > was.until;
    if (!moved.length && !late) {
      // Not answered yet: the next drawing may be the answer. What was carried stands in its old place until then, not beside it.
      for (const place of was.places.values()) place.translate = 'none';
      return;
    }
    stood.current = null;
    if (late) waits.current = null;
    const duration = durationOf(el, '--pu-duration-fast');
    if (late || !(duration > 0) || typeof el.animate !== 'function') return soon();
    const cuts = cutsOf(el);
    const ways = inSight(el, moved, cuts);
    hold(el, cuts);
    send(el, ways, duration);
  });
  useBrowserLayoutEffect(
    () => () => {
      waits.current = null;
      stop();
    },
    [],
  );
  return {
    drop(held, at = null) {
      stop();
      waits.current = at && { at, or: undefined };
      const seen = list.current && seenOf(list.current);
      const places = new Map(
        all().map((row) => {
          // Beside its place is what was carried, and what makes room for it. Of what nobody sees it is not asked: in a
          // long list that is nearly every row.
          const box = row.getBoundingClientRect();
          const asked = held(idOf(row)) || (box.bottom >= seen!.top && box.top <= seen!.bottom);
          return [keyOf(row), { top: row.offsetTop, translate: (asked && getComputedStyle(row).translate) || 'none' }];
        }),
      );
      stood.current = { places, held, until: performance.now() + ANSWER_MS };
    },
    tell(target, at) {
      const over = target as Element | null;
      // (Between a drop and its answer it is said now, and once more when the rows stand.)
      waits.current = going.current.length || stood.current ? { at, or: over } : null;
      if (!going.current.length) said.current?.(over);
    },
    key(event) {
      if (!event.metaKey && !event.ctrlKey && !isDeleteKey(event)) stop();
    },
    stop,
    before: h(JustBefore, { key: 'before', of: news, tell: look }),
  };
}
