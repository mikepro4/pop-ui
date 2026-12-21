'use client';
// The one guard for a finger's lift. A press that opens something before the finger is up (a sheet opened by a tap
// on its pointerup, a menu opened by a hold) is followed by the mouse events a browser makes for pages that know no
// touch: a mousedown on whatever is under the finger, which takes focus out of what opened, then a click, which a
// sheet's scrim takes as "close" and a line takes as "run". A hold made with a mouse or a pen ends in a click too.
//
// One set of rules, for every part that opens something on a press:
// - The lift is the finger's touchend (and, for a hold whose pointer is known, its pointerup or pointercancel). A
//   touchend that can be cancelled is cancelled, which stops those events at their source, and nothing stays armed.
// - Otherwise the one click a pointer makes after the lift is stopped (everywhere, or only outside the surface that
//   opened, whose own clicks go on), and focus is put back where it belongs.
// - The guard comes off at the first of: that click, the next pointerdown (a new press is the person's own, and so is
//   its click: a browser may make no click after a hold at all), or the time limit after the lift.
// - A click made by the keyboard (↵ or Space on a focused button) is never stopped and leaves the guard on. A browser
//   sends it in the same task as the key (↵ as it goes down, Space as it comes up), with no count and no pointer type
//   (`detail` 0, `pointerType` ""), where a pointer's click, the one made up after a touch too, counts 1 and names its
//   pointer. A click with no count and no key before it (a script's `click()`) is taken as the lift's.
// - A guard armed while the finger is still down waits for the lift as long as it is armed; one armed as a tap lifts
//   waits for the lift no longer than the time limit.

export type LiftGuardOptions = {
  /**
   * Armed while the finger is still down (a hold): the pointer's id, whose pointerup or pointercancel is the lift as
   * well as its touchend, or true when only the touchend can tell it. Left out: the lift is under way (a tap's).
   */
  held?: number | true;
  /** The surface that opened: a click inside it goes on. Left out: the click is stopped wherever it lands. */
  inside?: () => Element | null;
  /**
   * After the click (stopped or let through): put focus back where it belongs. Left out with `inside` given: into
   * that surface (its sheet's title, or the surface itself) when focus is not in it already.
   */
  regain?: () => void;
  /** How long after the lift it waits for the click (and, for a tap, for the lift). Default a second. */
  ms?: number;
};

export type LiftGuard = {
  /** Takes the guard off at once; safe to call again. */
  off(): void;
  /** Whether it is still on. */
  active(): boolean;
};

/** Whether the keyboard made this click: ↵ or Space went down or up in this same task (`keyed`), and the click has
 *  no count and names no pointer. */
export function byKeys(event: MouseEvent, keyed: boolean): boolean {
  const type = (event as MouseEvent & { pointerType?: string }).pointerType;
  return keyed && event.detail === 0 && !type;
}

/** Puts focus back into a surface (its sheet's title, or itself) when it is not there already. */
function focusInto(view: Window, surface: Element | null): void {
  if (!surface || surface.contains(view.document.activeElement)) return;
  const target = surface.querySelector<HTMLElement>('.pu-sheet__title') ?? (surface as HTMLElement);
  target.focus?.({ preventScroll: true });
}

/** Arms the guard for a finger's lift in `view`. */
export function guardLift(view: Window, options: LiftGuardOptions = {}): LiftGuard {
  const { held, inside, ms = 1000 } = options;
  const regain = options.regain ?? (inside ? () => focusInto(view, inside()) : undefined);
  let on = true;
  let lifted = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  // What is listened to now, so each listener is taken off once, and only if it was put on.
  const heard = new Map<string, EventListener>();
  const listen = (type: string, fn: EventListener): void => {
    heard.set(type, fn);
    view.addEventListener(type, fn, type === 'touchend' ? { capture: true, passive: false } : true);
  };
  const forget = (type: string): void => {
    const fn = heard.get(type);
    if (!fn) return;
    heard.delete(type);
    view.removeEventListener(type, fn, true);
  };

  // ↵ or Space went down or up in this task: a click that follows in it may be theirs. Forgotten when the task ends.
  let keyed = false;
  let keyTimer: ReturnType<typeof setTimeout> | undefined;
  const key = (event: KeyboardEvent): void => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    keyed = true;
    clearTimeout(keyTimer);
    keyTimer = setTimeout(() => {
      keyed = false;
    }, 0);
  };
  const click = (event: MouseEvent): void => {
    if (byKeys(event, keyed)) return;
    const surface = inside?.() ?? null;
    if (!surface || !surface.contains(event.target as Node | null)) {
      event.stopPropagation();
      event.preventDefault();
    }
    off();
    regain?.();
  };
  const press = (): void => off();
  /** The lift has come and could not be stopped at its source: wait for its click. */
  const afterLift = (): void => {
    if (lifted) return;
    lifted = true;
    clearTimeout(timer);
    timer = setTimeout(off, ms);
    listen('click', click as EventListener);
    listen('pointerdown', press);
    listen('keydown', key as EventListener);
    listen('keyup', key as EventListener);
  };
  const touchEnd = (event: TouchEvent): void => {
    forget('touchend');
    if (event.cancelable) {
      event.preventDefault();
      off();
      return;
    }
    afterLift();
  };
  const pointerUp = (event: PointerEvent): void => {
    if (event.pointerId !== held) return;
    forget('pointerup');
    forget('pointercancel');
    afterLift();
  };
  const off = (): void => {
    if (!on) return;
    on = false;
    clearTimeout(timer);
    clearTimeout(keyTimer);
    for (const type of [...heard.keys()]) forget(type);
  };

  listen('touchend', touchEnd as EventListener);
  if (typeof held === 'number') {
    listen('pointerup', pointerUp as EventListener);
    listen('pointercancel', pointerUp as EventListener);
  }
  if (held === undefined) timer = setTimeout(off, ms);
  return { off, active: () => on };
}
