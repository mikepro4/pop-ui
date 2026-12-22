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
//                it themselves (scroll anchoring) and are left to it; for a browser that says it does not (Safari) the
//                same is done here, by the first thing in view.
//
// A person's own hand goes first. A scroll up (the wheel, a finger, the keys, the bar) lets the end go at once, in the
// middle of a word or of a glide, and what comes meanwhile does not pull them back: the end is followed again when they
// come down to it, or ask for it. While a press is held on what is said nothing moves under it, so a press lands where
// it was aimed and a selection being drawn keeps to its words.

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
  /** Runs a change that is drawn at once, and leaves `element` where it stood in the window. */
  holding(element: HTMLElement, change: () => void): void;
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

export function followEnd({ scroller, content, near, onChange }: FollowOptions): Follower {
  const view = scroller.ownerDocument.defaultView as Window & typeof globalThis;
  const anchors = Boolean(view.CSS?.supports?.('overflow-anchor', 'auto'));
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
  /** Something grew that the view has not followed: under a press, or while the person was away. */
  let owed = false;
  /** A press is held on what is said. */
  let held = false;
  /** A scroll of the person's own goes on; `moved`, once it has been heard to move. */
  let theirs = false;
  let moved = false;
  let quiet: ReturnType<typeof setTimeout> | undefined;
  /** The farthest from the end that the glide begins: what is farther is covered at once. */
  let reach = 0;
  let frame = 0;
  let last = 0;
  /** Without scroll anchoring: what is read, and how far below the view's top it stands. */
  let mark: { element: Element; below: number } | null = null;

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
  const halt = (): void => {
    view.cancelAnimationFrame(frame);
    frame = 0;
    reach = 0;
  };
  const step = (time: number): void => {
    frame = 0;
    if (!following || held) return;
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
  const pin = (): void => {
    halt();
    owed = false;
    write(scroller.scrollHeight);
  };
  /** Brings the end into view: at once as far as `from` px short of it, and the rest in a glide. */
  const settle = (from: number): void => {
    if (view.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return pin();
    owed = false;
    reach = Math.max(reach, from);
    const left = away();
    if (left > reach) write(scroller.scrollHeight - scroller.clientHeight - reach);
    at = scroller.scrollTop;
    if (left) glide();
  };

  // --------------------------------------------------------------------------------------- what is being read
  /** Notes what is read now. What has just been put back is not sought again: a browser rounds how far a thing is
   *  scrolled, and the fractions would add up. */
  const remember = (back = false): void => {
    gap = following ? 0 : away();
    if (anchors || (back && mark?.element.isConnected)) return;
    if (following) mark = null;
    else {
      const top = scroller.getBoundingClientRect().top;
      const element = firstBelow(content, top);
      mark = { element, below: element.getBoundingClientRect().top - top };
    }
  };
  const keepRead = (): void => {
    if (anchors || !mark?.element.isConnected) return;
    const by = (mark.element.getBoundingClientRect().top - scroller.getBoundingClientRect().top - mark.below) / scale();
    if (Math.abs(by) >= 0.5) write(scroller.scrollTop + by);
  };

  // --------------------------------------------------------------------------------------- the person's hand
  const release = (): void => {
    halt();
    following = false;
    owed = false;
  };
  const ended = (): void => {
    clearTimeout(quiet);
    if (!theirs) return;
    theirs = false;
    moved = false;
    if (following) {
      if (owed && !held) settle(near());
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
      if (owed && !held) settle(near());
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

  const letUp = (event: Event): void => {
    held = false;
    unhold();
    // A finger that began to scroll: the scroll says the rest.
    if (event.type === 'pointercancel') goesOn();
    else if (following && owed) {
      // In the next frame, when the click this press makes has been heard.
      owed = false;
      reach = near();
      glide();
    }
  };
  const unhold = (): void => {
    view.removeEventListener('pointerup', letUp, true);
    view.removeEventListener('pointercancel', letUp, true);
    view.removeEventListener('blur', letUp);
  };
  const onPointerDown = (event: PointerEvent): void => {
    // The scroller's own bar is not what is said.
    if (event.button !== 0 || !content.contains(event.target as Node)) return;
    held = true;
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
    if (following && !held) {
      // Words glide in. All else is held to the window's edge exactly: as that edge moves, as a picture loads.
      if ((arrives || frame) && !entries.some((entry) => entry.target === scroller)) settle(near());
      else pin();
      return;
    }
    if (!following) keepRead();
    const left = away();
    if (left) owed = true;
    // What was below got shorter, or the window longer: they are at the end now, and nothing moved.
    if (!following && !theirs && left <= near() && left < gap) {
      following = true;
      missed = false;
      owed = false;
    }
    remember(!following);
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
    held = false;
    unhold();
  };
  return {
    now: () => said,
    came() {
      fresh = true;
      if (!following) missed = true;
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
    holding(element, change) {
      const top = element.getBoundingClientRect().top;
      change();
      const by = (element.getBoundingClientRect().top - top) / scale();
      if (by) write(scroller.scrollTop + by);
      remember();
    },
    stop() {
      halt();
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
