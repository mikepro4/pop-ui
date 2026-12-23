'use client';
// Following the end of a thing that grows: a talk whose last answer still arrives. Apart from any drawing: it is given
// what scrolls and the one box inside it, and all it ever writes is how far that is scrolled.
//
// While the person is at the end (within `near` px of it) the end stays in view, whatever arrives, loads or folds and
// whatever becomes of the window. Away from it nothing is written, so nothing that is being read moves.
//
// Who holds what:
//   the end      no browser keeps it in view as something grows below the view. That is done here, in every browser,
//                after the layout and before the paint (a ResizeObserver): a line of new words rises into view, in a
//                glide that is never farther behind than counts as the end, and all else stands there in that frame.
//   the middle   a thing above the view that changes its height would push what is read. Chrome, Edge and Firefox hold
//                it themselves (scroll anchoring), but not at the very top, nor as a margin changes with it; Safari
//                does not. So what is read is noted here in every browser, and put back wherever it was not held, by
//                whatever hears first that something came: a scroll and a press may be told of before the new layout is.
//
// A person's own hand goes first. A scroll up (the wheel, a finger, the keys, the bar) lets the end go at once, in the
// middle of a word or of a glide, and what comes meanwhile does not pull them back: the end is followed again when they
// come down to it, or ask for it. While a press is held on what is said nothing moves under it, so a press lands where
// it was aimed and a selection being drawn keeps to its words; nor under a menu that is open beside some of it (`hold`).
// What comes meanwhile is caught up with, or is something missed, if they go up instead.

/** Whether the end is followed, and whether something came there that the person, away from it, has not seen. */
export type Followed = { following: boolean; missed: boolean };

export type FollowOptions = {
  /** What scrolls. */
  scroller: HTMLElement;
  /** The one box inside it that holds everything it scrolls. */
  content: HTMLElement;
  /** How near the end counts as being at it (px); asked as it is needed. */
  near(): number;
  /** Called when either of the two changes, never for a scroll that changes neither. */
  onChange?(now: Followed): void;
};

export type Follower = {
  now(): Followed;
  /** Something new has been drawn at the end (a turn, more words). Away from the end, it is something missed. */
  came(): void;
  /** Down to the end, and following again: in a glide, or at once where less motion is asked for. */
  toEnd(): void;
  /** At the end at once, as a thing just opened stands. */
  toEndNow(): void;
  /** The person is about to open something taller than the view: they read on from where they are. */
  letGo(): void;
  /** What a menu is open beside, of what is said: that stays where it is, and the end waits, until nothing is. */
  hold(beside: Element | undefined): void;
  /** Runs a change that is drawn at once, and leaves `element` where it stood in the window. */
  holding(element: Element, change: () => void): void;
  /** The same for a change of something out of view: what is in view stays where it stands. */
  unseen(change: () => void): void;
  /** Calls back once no scroll of the person's goes on, which may be at once. */
  atRest(then: () => void): void;
  stop(): void;
};

/** After this long (ms) a third of a glide is left: a line's worth is over in about a fifth of a second. */
const GLIDE = 55;
/** With nothing more heard of a scroll for this long (ms) it has ended, in a browser that does not say so. */
const QUIET = 150;
/** What has not been heard to begin is a hand's scroll no farther than this (px): a finger moves on after it rested.
 *  Farther, the page has gone somewhere by itself. */
const FIRST = 40;
/** The keys that scroll up, and those that scroll down; Space does either, up with ⇧. */
const UP = new Set(['ArrowUp', 'PageUp', 'Home']);
const DOWN = new Set(['ArrowDown', 'PageDown', 'End', ' ']);

/** The first thing inside `box` that is not wholly above `line`: the outermost that begins below it, or the deepest
 *  that it crosses. A bar that sticks to the view's edge (over code) goes with every scroll: it is what is under it. */
function firstBelow(box: Element, line: number): Element {
  const view = box.ownerDocument.defaultView!;
  for (let at = box; ; ) {
    const inside = at.children;
    let low = 0;
    let high = inside.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (inside[middle]!.getBoundingClientRect().bottom > line) high = middle;
      else low = middle + 1;
    }
    while (inside[low] && view.getComputedStyle(inside[low]!).position === 'sticky') low += 1;
    const next = inside[low];
    if (!next) return at;
    if (next.getBoundingClientRect().top >= line) return next;
    at = next;
  }
}

/** A thing in the list, and how far down the list it stood when that was last noted. */
type Mark = { element: Element; deep: number };

export function followEnd({ scroller, content, near, onChange }: FollowOptions): Follower {
  const view = scroller.ownerDocument.defaultView as Window & typeof globalThis;
  const saysEnd = view.onscrollend !== undefined;

  let following = true;
  let missed = false;
  let said: Followed = { following, missed };
  /** How far it is scrolled, as last written here or heard: a scroll that finds it there tells nothing new. */
  let at = 0;
  /** How far the end was below the view when that was last known, while it is not followed. */
  let gap = 0;
  /** Something has been drawn at the end that is not laid out yet. */
  let fresh = false;
  /** Something grew that the view has not followed: while it was held, or the person away. */
  let owed = false;
  /** A press is held on what is said. */
  let pressed = false;
  /** Something is open beside what is said. */
  let covered = false;
  /** A scroll of the person's own goes on; `moved`, once it has been heard to move. */
  let theirs = false;
  let moved = false;
  let quiet: ReturnType<typeof setTimeout> | undefined;
  /** The farthest from the end that the glide begins: what is farther is covered at once. */
  let reach = 0;
  let frame = 0;
  let last = 0;
  /** Away from the end or held: what is read (the first thing in view), and the turn after the one it is in. */
  let read: Mark | null = null;
  let next: Mark | null = null;
  /** Held: what is pressed, or has a menu open beside it. */
  let kept: Mark | null = null;

  /** How far the end is below the view. A pixel is none: a browser rounds the heights and not the scroll. */
  const away = (): number => {
    const left = scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop;
    return left > 1 ? left : 0;
  };
  /** The window's pixels to one of the scroller's own (it may stand in something drawn at a scale). */
  const scale = (): number => scroller.getBoundingClientRect().height / scroller.offsetHeight || 1;
  const write = (top: number): void => {
    scroller.scrollTop = top;
    at = scroller.scrollTop;
  };
  const tell = (): void => {
    const now = { following, missed: missed && !following && away() > near() };
    if (now.following === said.following && now.missed === said.missed) return;
    said = now;
    onChange?.(now);
  };

  // -------------------------------------------------------------------------------------------------- the end
  const held = (): boolean => pressed || covered;
  const halt = (): void => {
    view.cancelAnimationFrame(frame);
    frame = 0;
    reach = 0;
  };
  const step = (time: number): void => {
    frame = 0;
    if (!following) return;
    const left = Math.min(away(), reach) * Math.exp(-(last ? time - last : 16) / GLIDE);
    last = time;
    if (left < 0.5) {
      reach = 0;
      // Past the end, which the browser takes as the very end.
      write(scroller.scrollHeight);
      return;
    }
    write(scroller.scrollHeight - scroller.clientHeight - left);
    frame = view.requestAnimationFrame(step);
  };
  const glide = (): void => {
    if (frame) return;
    last = 0;
    frame = view.requestAnimationFrame(step);
  };
  /** The end comes into view: nothing is owed, and nothing missed. */
  const seen = (): void => {
    owed = false;
    missed = false;
  };
  const pin = (): void => {
    halt();
    seen();
    write(scroller.scrollHeight);
  };
  /** Brings the end into view: at once as far as `from` px short of it, and the rest in a glide. */
  const settle = (from: number): void => {
    if (view.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return pin();
    seen();
    reach = Math.max(reach, from);
    const left = away();
    if (left > reach) write(scroller.scrollHeight - scroller.clientHeight - reach);
    at = scroller.scrollTop;
    if (left) glide();
  };

  // --------------------------------------------------------------------------------------- what is being read
  /** The view's top, in the window. */
  const edge = (): number => scroller.getBoundingClientRect().top;
  /** How far down the list a thing stands, however far that is scrolled. */
  const depth = (element: Element): number => (element.getBoundingClientRect().top - content.getBoundingClientRect().top) / scale();
  const mark = (element: Element | null | undefined): Mark | null => (element ? { element, deep: depth(element) } : null);
  /** Whether it stands anywhere: not taken away, nor folded into something. */
  const stands = (one: Mark | null): one is Mark => Boolean(one?.element.isConnected && one.element.getClientRects().length);
  /** The turn that a thing in the list is in, which may be that very thing. */
  const turnOf = (element: Element): Element | null => {
    let at: Element | null = element;
    while (at && at.parentElement !== content) at = at.parentElement;
    return at;
  };
  /** Notes what is read now. (Nothing at the end, which is held by itself.) */
  const note = (): void => {
    read = following && !held() ? null : mark(firstBelow(content, edge()));
    next = read && mark(turnOf(read.element)?.nextElementSibling);
    gap = away();
  };
  /** The same after a change that nobody has scrolled by: what stands noted is not sought again. */
  const remember = (): void => {
    if (!stands(read) || (following && !held())) return note();
    if (!stands(next)) next = mark(turnOf(read.element)?.nextElementSibling);
    gap = away();
  };
  /** Whether turns have come between the first of all and the one after it, with both in view: older ones, under a row that
   *  stays at the very top ("Reading older ones…"). It is what follows the row that is read then. */
  const cameUnder = (first: Element, after: Mark): boolean =>
    first === content.firstElementChild && first.nextElementSibling !== after.element && after.deep - at < scroller.clientHeight;
  /** How far down the list it has been pushed since it was noted, by what came above it. */
  const pushed = (one: Mark | null): number => (one ? depth(one.element) - one.deep : 0);
  /**
   * What came has pushed what is noted down the list: it is put back where it stood in the view, but for as far as they have
   * scrolled by hand since then, which is what this returns. What is held is put back, else what is read, or the turn after
   * that where it is gone.
   */
  const putBack = (): number => {
    const by = scroller.scrollTop - at;
    const turn = stands(read) ? turnOf(read.element) : null;
    const above = pushed(stands(next) && (!turn || cameUnder(turn, next)) ? next : turn && read);
    // Not by hand: all of it is too short now for the place it was at; or somebody went along with what came above the view,
    // the browser or the page, and it is scrolled by about as much. (That may be wrong by twice what a hand does in one
    // frame, and no more.)
    const own = by < -2 && !away() ? 0 : Math.abs(by - above) < Math.abs(by) ? by - above : by;
    const to = at + own + (stands(kept) ? pushed(kept) : above);
    // Nor is what the page has gone to by itself put back: it went by what it saw there.
    if (Math.abs(to - scroller.scrollTop) >= 0.5 && (theirs || Math.abs(own) < FIRST)) write(to);
    // A browser rounds how far a thing is scrolled, and the fractions would add up.
    const rest = to - scroller.scrollTop;
    for (const one of [read, next, kept]) if (stands(one)) one.deep = depth(one.element) - (Math.abs(rest) < 1 ? rest : 0);
    return own;
  };

  // --------------------------------------------------------------------------------------- the person's hand
  const release = (): void => {
    halt();
    // What came while it was held has not been seen, if it made the talk any longer.
    if (following) missed = missed && owed;
    following = false;
    owed = false;
  };
  const ended = (): void => {
    clearTimeout(quiet);
    if (!theirs) return;
    putBack();
    theirs = false;
    moved = false;
    if (following) {
      if (owed && !held()) settle(near());
    } else if (!owed && away() <= near()) {
      // At the end still. (Had something come meanwhile, they went up to stop it, and it stays stopped.)
      following = true;
      missed = false;
    }
    remember();
    tell();
  };
  const goesOn = (): void => {
    theirs = true;
    clearTimeout(quiet);
    quiet = setTimeout(ended, QUIET);
  };
  /** A hand that goes up, before the scroll it makes is heard: a glide must not write over it. */
  const goingUp = (): void => {
    if (following && at > 0) {
      release();
      note();
    }
    goesOn();
    tell();
  };

  const onScroll = (): void => {
    if (Math.abs(scroller.scrollTop - at) < 1 && !covered) return;
    const own = putBack();
    at = scroller.scrollTop;
    const left = away();
    // The browser's own: it went along with what came above, or what is above the end got shorter.
    if (Math.abs(own) < 1 || (following && !left)) return;
    goesOn();
    moved = true;
    // It says itself when this has ended, also after a hand that rests on the way.
    if (saysEnd) clearTimeout(quiet);
    if (own < 0) {
      if (following) release();
    } else if (!following && left <= near()) {
      following = true;
      missed = false;
      if (owed && !held()) settle(near());
    }
    kept = null;
    note();
    tell();
  };
  const onScrollEnd = (): void => {
    // The end of a scroll written here comes too, and may come as the person's begins.
    if (moved) ended();
  };
  const onWheel = (event: WheelEvent): void => {
    if (event.ctrlKey || event.shiftKey) return;
    if (event.deltaY < 0) goingUp();
    // (A long first step, not known to be a hand's, would be taken for the page's own.)
    else if (event.deltaY > 0) goesOn();
  };
  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.defaultPrevented) return;
    if (UP.has(event.key) || (event.key === ' ' && event.shiftKey)) goingUp();
    else if (DOWN.has(event.key)) goesOn();
  };

  /** Whether a menu is open beside something. It closes if that has moved when a scroll is heard, so for as long a scroll is
   *  heard here before it is there, and what has come since the last frame is put back by then. */
  const cover = (on: boolean): void => {
    covered = on;
    if (on) view.addEventListener('scroll', onScroll, true);
    else view.removeEventListener('scroll', onScroll, true);
  };
  /** What stands at `line` of the window, pressed or with a menu open beside it, stays there from now on: the end waits. */
  const holdAt = (line: number): void => {
    if (frame) owed = true;
    halt();
    putBack();
    note();
    kept = mark(firstBelow(content, Math.max(line, edge())));
  };
  /** Held no more. `glides`: the end comes back in the next frame, when the click that a press makes has been heard. */
  const catchUp = (glides = true): void => {
    if (held()) return;
    putBack();
    kept = null;
    note();
    if (!glides || !following || !owed) return;
    seen();
    reach = near();
    glide();
  };
  const letUp = (event: Event): void => {
    const scrolls = event.type === 'pointercancel';
    pressed = false;
    unhold();
    // A finger that began to scroll: the scroll says the rest.
    if (scrolls) goesOn();
    catchUp(!scrolls);
  };
  const unhold = (): void => {
    view.removeEventListener('pointerup', letUp, true);
    view.removeEventListener('pointercancel', letUp, true);
    view.removeEventListener('blur', letUp);
  };
  const onPointerDown = (event: PointerEvent): void => {
    if (event.button !== 0) return;
    // The scroller's own bar is not what is said: a press on it scrolls, by a whole view in one step where it lands beside the thumb.
    if (!content.contains(event.target as Node)) return goesOn();
    pressed = true;
    holdAt(event.clientY);
    view.addEventListener('pointerup', letUp, true);
    view.addEventListener('pointercancel', letUp, true);
    view.addEventListener('blur', letUp);
  };

  // ----------------------------------------------------------------------------------------- what changes size
  const resized = (entries: readonly ResizeObserverEntry[]): void => {
    // Folded away: nothing is seen, and nothing can be scrolled.
    if (!scroller.clientHeight) return;
    const arrives = fresh;
    fresh = false;
    if (following && !held()) {
      // Words glide in. All else is held to the window's edge exactly: as that edge moves, as a picture loads.
      if ((arrives || frame) && !entries.some((entry) => entry.target === scroller)) settle(near());
      else pin();
      return;
    }
    // (Scrolled meanwhile, it is another thing that is read.)
    if (Math.abs(putBack()) >= 1) read = kept = null;
    at = scroller.scrollTop;
    const left = away();
    if (left) owed = true;
    // What was below got shorter, or the window longer: they are at the end now, and nothing moved.
    if (!following && !theirs && left <= near() && left < gap) {
      following = true;
      missed = false;
      owed = false;
    }
    remember();
    tell();
  };
  const sizes = view.ResizeObserver ? new view.ResizeObserver(resized) : undefined;

  pin();
  scroller.addEventListener('scroll', onScroll, { passive: true });
  scroller.addEventListener('scrollend', onScrollEnd);
  scroller.addEventListener('wheel', onWheel, { passive: true });
  scroller.addEventListener('keydown', onKeyDown);
  scroller.addEventListener('pointerdown', onPointerDown);
  sizes?.observe(scroller);
  sizes?.observe(content);

  /** At the end again, whatever the hand was doing. */
  const back = (): void => {
    following = true;
    missed = false;
    theirs = false;
    moved = false;
    pressed = false;
    kept = null;
    cover(false);
    unhold();
    note();
  };
  const atRest = (then: () => void): void => {
    if (theirs) setTimeout(() => atRest(then), QUIET);
    else then();
  };
  const holding = (pick: () => Element, change: () => void): void => {
    putBack();
    const element = pick();
    const stood = element.getBoundingClientRect().top;
    change();
    const by = (element.getBoundingClientRect().top - stood) / scale();
    if (by) write(scroller.scrollTop + by);
    note();
    kept = stands(kept) ? mark(kept.element) : null;
  };
  return {
    now: () => said,
    came() {
      fresh = true;
      if (!following || held()) missed = true;
      tell();
    },
    toEnd() {
      back();
      settle(Math.max(near(), scroller.clientHeight / 2));
      tell();
    },
    toEndNow() {
      back();
      pin();
      tell();
    },
    letGo() {
      putBack();
      release();
      note();
      gap = Infinity;
      tell();
    },
    hold(beside) {
      // (Told of whatever opens and closes on the page.)
      if (Boolean(beside) === covered) return;
      cover(!covered);
      if (beside) holdAt(beside.getBoundingClientRect().top);
      else catchUp();
    },
    holding: (element, change) => holding(() => element, change),
    unseen: (change) => holding(() => firstBelow(content, edge()), change),
    atRest,
    stop() {
      halt();
      theirs = false;
      clearTimeout(quiet);
      sizes?.disconnect();
      cover(false);
      unhold();
      scroller.removeEventListener('scroll', onScroll);
      scroller.removeEventListener('scrollend', onScrollEnd);
      scroller.removeEventListener('wheel', onWheel);
      scroller.removeEventListener('keydown', onKeyDown);
      scroller.removeEventListener('pointerdown', onPointerDown);
    },
  };
}
