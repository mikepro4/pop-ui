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
// - Only a pointer's click is stopped: one that names its pointer (`pointerType` not empty) or counts at least 1, as the
//   click a browser makes up after a touch does ("touch", 1). A click with neither (the keyboard's ↵ or Space, a
//   screen reader's or a switch's activation, a script's `click()`) always goes on, and leaves the guard on.
// - A guard armed while the finger is still down waits for the lift as long as it is armed, or until the same pointer goes
//   down again: its lift never came. One armed as a tap lifts waits for the lift no longer than the time limit.
// - One armed for what a press may have done asks at the lift, and again at the mousedown and the click, whether it has
//   (`when`): it may be done between them, or be known by them alone. What was pressed may have left the page by then: a
//   touch ends where it began, so it is heard there too (`on`).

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
  /** Asked of the finger's lift, and again of the mousedown and the click made of it: answered false, that one goes on. */
  when?: (event: Event) => boolean;
  /** What the finger went down on, where that may leave the page before it lifts: its touchend comes to it alone then. */
  on?: EventTarget | null;
  /** How long after the lift it waits for the click (and, for a tap, for the lift). Default a second. */
  ms?: number;
  /** Armed by a hold that was answered: what the phone says of that same hold (sameHold) is stopped too. */
  hold?: boolean;
};

export type LiftGuard = {
  /** Takes the guard off at once; safe to call again. */
  off(): void;
  /** Whether it is still on. */
  active(): boolean;
};

/** Whether a pointer made this click: it names its pointer or counts at least 1. The keyboard's, assistive
 *  technology's and a script's clicks do neither. */
export function byPointer(event: MouseEvent): boolean {
  const type = (event as MouseEvent & { pointerType?: string }).pointerType;
  return Boolean(type) || event.detail >= 1;
}

/**
 * A contextmenu that is a hold already answered, or a drag's: a phone sends one of its own for a finger held still. It goes
 * no further than the window, so neither the browser nor any part answers the same press again. A mouse's is a right click.
 */
export function sameHold(event: Event): void {
  if ((event as PointerEvent).pointerType === 'mouse') return;
  event.preventDefault();
  event.stopPropagation();
}

/** Puts focus back into a surface (its sheet's title, or itself) when it is not there already. */
function focusInto(view: Window, surface: Element | null): void {
  if (!surface || surface.contains(view.document.activeElement)) return;
  const target = surface.querySelector<HTMLElement>('.pu-sheet__title') ?? (surface as HTMLElement);
  target.focus?.({ preventScroll: true });
}

/** Arms the guard for a finger's lift in `view`. */
export function guardLift(view: Window, options: LiftGuardOptions = {}): LiftGuard {
  const { held, inside, when, on: pressed, ms = 1000 } = options;
  const regain = options.regain ?? (inside ? () => focusInto(view, inside()) : undefined);
  let on = true;
  let lifted = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  // What is listened to now, so each listener is taken off once, and only if it was put on. One of a type at a time.
  const heard = new Map<string, EventListener>();
  const listen = (type: string, fn: EventListener): void => {
    forget(type);
    heard.set(type, fn);
    view.addEventListener(type, fn, { capture: true, passive: false });
    if (type === 'touchend') pressed?.addEventListener(type, fn, { passive: false });
  };
  const forget = (type: string): void => {
    const fn = heard.get(type);
    if (!fn) return;
    heard.delete(type);
    view.removeEventListener(type, fn, true);
    pressed?.removeEventListener(type, fn);
  };

  const stop = (event: Event): void => {
    event.stopPropagation();
    event.preventDefault();
  };
  const click = (event: MouseEvent): void => {
    if (!byPointer(event)) return;
    if (when && !when(event)) return off();
    const surface = inside?.() ?? null;
    if (!surface || !surface.contains(event.target as Node | null)) stop(event);
    off();
    regain?.();
  };
  const pressAgain = (event: PointerEvent): void => {
    if (event.pointerId === held) off();
  };
  /** The lift has come and could not be stopped at its source: wait for its click. */
  const afterLift = (): void => {
    if (lifted) return;
    lifted = true;
    clearTimeout(timer);
    timer = setTimeout(off, ms);
    // It gives focus to what is there (a field, and a phone's keyboard with it), so it is held to the same.
    if (when) listen('mousedown', (event) => when(event) && stop(event));
    listen('click', click as EventListener);
    listen('pointerdown', () => off());
  };
  const touchEnd = (event: TouchEvent): void => {
    // Another finger's: a touch ends where it began.
    if (pressed && !event.composedPath().includes(pressed)) return;
    forget('touchend');
    if (event.cancelable && (!when || when(event))) {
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
    for (const type of [...heard.keys()]) forget(type);
  };

  listen('touchend', touchEnd as EventListener);
  if (typeof held === 'number') {
    listen('pointerup', pointerUp as EventListener);
    listen('pointercancel', pointerUp as EventListener);
    listen('pointerdown', pressAgain as EventListener);
  }
  if (options.hold) listen('contextmenu', sameHold);
  if (held === undefined) timer = setTimeout(off, ms);
  return { off, active: () => on };
}
