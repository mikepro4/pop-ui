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
//                does not. So what is read is noted here in every browser, and put back wherever it was not held.
//
// A person's own hand goes first. A scroll up (the wheel, a finger, the keys, the bar) lets the end go at once, in the
// middle of a word or of a glide, and what comes meanwhile does not pull them back: the end is followed again when they
// come down to it, or ask for it. While a press is held on what is said nothing moves under it, so a press lands where
// it was aimed and a selection being drawn keeps to its words; nor while a menu is open beside some of it (`hold`). What
// comes meanwhile is caught up with, or is something missed, if they go up instead.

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
  /** Whether something is open beside what is said (a menu of it): nothing is written until it is gone. */
  hold(open: boolean): void;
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
/** The keys that scroll up; Space does with ⇧. */
const UP = new Set(['ArrowUp', 'PageUp', 'Home']);

/** The first thing inside `box` that is not wholly above `line`: the outermost that begins below it, or the deepest
 *  that it crosses. */
function firstBelow(box: Element, line: number): Element {
  for (let at = box; ; ) {
    const inside = at.children;
    let low = 0;
    let high = inside.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (inside[middle]!.getBoundingClientRect().bottom > line) high = middle;
      else low = middle + 1;
    }
    const next = inside[low];
    if (!next) return at;
    if (next.getBoundingClientRect().top >= line) return next;
    at = next;
  }
}

/** A thing in the list, and how far below the view's top it stood when that was last noted. */
type Mark = { element: Element; below: number };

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
  /** Away from the end: what is read (the first thing in view), and the turn after the one it is in. */
  let read: Mark | null = null;
  let next: Mark | null = null;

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
    if (!following || held()) return;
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
  const mark = (element: Element | null | undefined): Mark | null => (element ? { element, below: element.getBoundingClientRect().top - edge() } : null);
  /** How far it has moved in the window since it was noted. */
  const drift = ({ element, below }: Mark): number => element.getBoundingClientRect().top - edge() - below;
  /** Whether it stands anywhere: not taken away, nor folded into something. */
  const stands = (one: Mark | null): one is Mark => Boolean(one?.element.isConnected && one.element.getClientRects().length);
  /** The turn that a thing in the list is in, which may be that very thing. */
  const turnOf = (element: Element): Element | null => {
    let at: Element | null = element;
    while (at && at.parentElement !== content) at = at.parentElement;
    return at;
  };
  /** Notes what is read now. `kept`: it has just been put back, and is not sought again. A browser rounds how far a thing
   *  is scrolled, and the fractions would add up. */
  const remember = (kept = false): void => {
    gap = following ? 0 : away();
    // It is where it was, held by the browser: not sought again either.
    if (!following && (kept || (stands(read) && Math.abs(drift(read)) < 1))) return;
    read = following ? null : mark(firstBelow(content, edge()));
    next = read && mark(turnOf(read.element)?.nextElementSibling);
  };
  /** Whether turns have come between the first of all and the one after it, with both in view: older ones, under a row that
   *  stays at the very top ("Reading older ones…"). It is what follows the row that is read then. */
  const cameUnder = (first: Element, after: Mark): boolean =>
    first === content.firstElementChild && first.nextElementSibling !== after.element && after.below < scroller.getBoundingClientRect().height;
  /** Puts what is read back where it was noted, and says whether it is there still. Where it is not, the turn after it is
   *  held. */
  const keepRead = (): boolean => {
    const turn = stands(read) ? turnOf(read.element) : null;
    const one = stands(next) && (!turn || cameUnder(turn, next)) ? next : turn && read;
    const by = one ? drift(one) / scale() : 0;
    if (Math.abs(by) >= 0.5) write(scroller.scrollTop + by);
    return one !== null && one === read;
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
    if (following && at > 0) release();
    goesOn();
    tell();
  };

  const onScroll = (): void => {
    const top = scroller.scrollTop;
    if (Math.abs(top - at) < 1) return;
    const up = top < at;
    at = top;
    const left = away();
    // At the end with it: the browser's own, as what is above got shorter.
    if (following && !left) return;
    goesOn();
    moved = true;
    // It says itself when this has ended, also after a hand that rests on the way.
    if (saysEnd) clearTimeout(quiet);
    if (up) {
      if (following) release();
    } else if (!following && left <= near()) {
      following = true;
      missed = false;
      if (owed && !held()) settle(near());
    }
    remember();
    tell();
  };
  const onScrollEnd = (): void => {
    // The end of a scroll written here comes too, and may come as the person's begins.
    if (moved) ended();
  };
  const onWheel = (event: WheelEvent): void => {
    if (event.deltaY < 0 && !event.ctrlKey && !event.shiftKey) goingUp();
  };
  const onKeyDown = (event: KeyboardEvent): void => {
    if (!event.defaultPrevented && (UP.has(event.key) || (event.key === ' ' && event.shiftKey))) goingUp();
  };

  /** Held no more: in the next frame, when the click that a press makes has been heard. */
  const catchUp = (): void => {
    if (!following || !owed || held()) return;
    seen();
    reach = near();
    glide();
  };
  const letUp = (event: Event): void => {
    pressed = false;
    unhold();
    // A finger that began to scroll: the scroll says the rest.
    if (event.type === 'pointercancel') goesOn();
    else catchUp();
  };
  const unhold = (): void => {
    view.removeEventListener('pointerup', letUp, true);
    view.removeEventListener('pointercancel', letUp, true);
    view.removeEventListener('blur', letUp);
  };
  const onPointerDown = (event: PointerEvent): void => {
    // The scroller's own bar is not what is said.
    if (event.button !== 0 || !content.contains(event.target as Node)) return;
    pressed = true;
    if (frame) owed = true;
    halt();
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
    let kept = false;
    if (!following) {
      // Scrolled to another place than was last heard of: the browser has held what is read by itself, or the page has just
      // gone somewhere. (Not where all of it is too short now for the place it was at.) Else it is held here.
      const by = scroller.scrollTop - at;
      if (Math.abs(by) < 1 || (by < 0 && !away())) kept = keepRead();
      at = scroller.scrollTop;
    }
    const left = away();
    if (left) owed = true;
    // What was below got shorter, or the window longer: they are at the end now, and nothing moved.
    if (!following && !theirs && left <= near() && left < gap) {
      following = true;
      missed = false;
      owed = false;
    }
    remember(kept);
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
    covered = false;
    unhold();
  };
  const atRest = (then: () => void): void => {
    if (theirs) setTimeout(() => atRest(then), QUIET);
    else then();
  };
  const holding = (element: Element, change: () => void): void => {
    const stood = element.getBoundingClientRect().top;
    change();
    const by = (element.getBoundingClientRect().top - stood) / scale();
    if (by) write(scroller.scrollTop + by);
    remember();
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
      release();
      remember();
      gap = Infinity;
      tell();
    },
    hold(open) {
      // (Told of whatever opens and closes on the page.)
      if (open === covered) return;
      covered = open;
      if (!open) return catchUp();
      if (frame) owed = true;
      halt();
    },
    holding,
    unseen: (change) => holding(firstBelow(content, edge()), change),
    atRest,
    stop() {
      halt();
      theirs = false;
      clearTimeout(quiet);
      sizes?.disconnect();
      unhold();
      scroller.removeEventListener('scroll', onScroll);
      scroller.removeEventListener('scrollend', onScrollEnd);
      scroller.removeEventListener('wheel', onWheel);
      scroller.removeEventListener('keydown', onKeyDown);
      scroller.removeEventListener('pointerdown', onPointerDown);
    },
  };
}
